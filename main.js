'use strict';
// Free Audio Transcription — Obsidian plugin. Plain CommonJS, no build step.
const { Plugin, Notice, PluginSettingTab, Setting, TFile, FuzzySuggestModal, requestUrl } = require('obsidian');

const API = 'https://voice2text.kraiw.workers.dev/api/transcribe';
const AUDIO = ['webm', 'm4a', 'mp3', 'wav', 'ogg', 'oga', 'opus', 'flac', 'aac', 'mp4', '3gp', 'm4b'];
const MAX_BYTES = 10 * 1024 * 1024;
const LANGS = {
  auto: 'Auto-detect', en: 'English', es: 'Spanish', de: 'German', fr: 'French', it: 'Italian', pt: 'Portuguese',
  nl: 'Dutch', pl: 'Polish', uk: 'Ukrainian', ru: 'Russian', tr: 'Turkish', cs: 'Czech', sv: 'Swedish', ja: 'Japanese',
  ko: 'Korean', zh: 'Chinese', hi: 'Hindi', ar: 'Arabic', id: 'Indonesian', vi: 'Vietnamese', he: 'Hebrew',
};
const DEFAULTS = { language: 'auto', format: 'callout', calloutType: 'quote', folder: '' };
const EMBED_RE = new RegExp(`!\\[\\[([^\\]|#]+\\.(?:${AUDIO.join('|')}))(?:[|#][^\\]]*)?\\]\\]|!\\[[^\\]]*\\]\\(([^)\\s]+\\.(?:${AUDIO.join('|')}))\\)`, 'gi');

const isAudio = (f) => f instanceof TFile && AUDIO.includes(f.extension.toLowerCase());

class AudioPicker extends FuzzySuggestModal {
  constructor(app, items, label, onPick) { super(app); this.items = items; this.label = label; this.onPick = onPick; this.setPlaceholder('Pick an audio file to transcribe'); }
  getItems() { return this.items; }
  getItemText(it) { return this.label(it); }
  onChooseItem(it) { this.onPick(it); }
}

module.exports = class FreeAudioTranscription extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULTS, await this.loadData());
    this.addSettingTab(new SettingsTab(this.app, this));

    this.addCommand({
      id: 'transcribe-in-note',
      name: 'Transcribe audio embedded in current note',
      editorCallback: (editor, view) => this.transcribeInNote(editor, view),
    });
    this.addCommand({
      id: 'transcribe-file',
      name: 'Transcribe an audio file to a new note',
      callback: () => {
        const files = this.app.vault.getFiles().filter(isAudio).sort((a, b) => b.stat.mtime - a.stat.mtime);
        if (!files.length) { new Notice('No audio files in this vault.'); return; }
        new AudioPicker(this.app, files, (f) => f.path, (f) => this.toNewNote(f)).open();
      },
    });
    this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
      if (!isAudio(file)) return;
      menu.addItem((i) => i.setTitle('Transcribe to new note').setIcon('audio-file').onClick(() => this.toNewNote(file)));
    }));
  }

  async saveSettings() { await this.saveData(this.settings); }

  embedsIn(text, sourcePath) {
    const out = [];
    for (const m of text.matchAll(EMBED_RE)) {
      let link = m[1] || m[2];
      try { link = decodeURIComponent(link); } catch (e) { /* keep raw */ }
      const file = this.app.metadataCache.getFirstLinkpathDest(link, sourcePath);
      if (isAudio(file)) out.push({ raw: m[0], file });
    }
    return out;
  }

  async transcribeInNote(editor, view) {
    const sourcePath = view.file ? view.file.path : '';
    const onLine = this.embedsIn(editor.getLine(editor.getCursor().line), sourcePath);
    const all = this.embedsIn(editor.getValue(), sourcePath);
    const run = async (emb) => {
      const text = await this.transcribe(emb.file);
      if (text === null) return;
      const lines = editor.getValue().split('\n');
      let idx = lines.findIndex((l) => l.includes(emb.raw));
      if (idx < 0) idx = editor.getCursor().line;
      editor.replaceRange('\n\n' + this.format(text) + '\n', { line: idx, ch: editor.getLine(idx).length });
    };
    if (onLine.length) return run(onLine[0]);
    if (all.length === 1) return run(all[0]);
    if (!all.length) { new Notice('No embedded audio in this note. Use "Transcribe an audio file to a new note" instead.'); return; }
    new AudioPicker(this.app, all, (e) => e.file.path, run).open();
  }

  async toNewNote(file) {
    const text = await this.transcribe(file);
    if (text === null) return;
    const folder = this.settings.folder.trim().replace(/\/+$/, '') || (file.parent ? file.parent.path : '');
    const base = `${folder && folder !== '/' ? folder + '/' : ''}${file.basename} (transcript)`;
    let path = `${base}.md`;
    for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = `${base} ${n}.md`;
    if (folder && folder !== '/' && !this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
    const note = await this.app.vault.create(path, `![[${file.path}]]\n\n${this.format(text)}\n`);
    await this.app.workspace.getLeaf(false).openFile(note);
  }

  format(text) {
    if (this.settings.format === 'plain') return text;
    const body = text.split('\n').map((l) => '> ' + l).join('\n');
    return `> [!${this.settings.calloutType || 'quote'}] Transcript\n${body}`;
  }

  // Returns transcript text, or null on failure (a Notice is shown).
  async transcribe(file) {
    if (file.stat.size > MAX_BYTES) { new Notice(`"${file.name}" is larger than 10 MB. Split or compress it first.`); return null; }
    const notice = new Notice(`Transcribing "${file.name}"…`, 0);
    try {
      const data = await this.app.vault.readBinary(file);
      const res = await requestUrl({
        url: `${API}?src=obsidian&lang=${encodeURIComponent(this.settings.language)}`,
        method: 'POST', body: data, contentType: 'application/octet-stream', throw: false,
      });
      let j = {};
      try { j = res.json || {}; } catch (e) { /* non-JSON */ }
      if (res.status === 429) { new Notice('Free daily limit reached (5 minutes of audio per day). Try again tomorrow.', 8000); return null; }
      if (res.status === 413) { new Notice('File is too large (max 10 MB).'); return null; }
      if (res.status === 422) { new Notice('Could not decode this audio file. Try converting it to mp3 or m4a.', 8000); return null; }
      if (res.status !== 200) { new Notice(`Transcription failed (HTTP ${res.status}). Try again later.`); return null; }
      if (!j.text) { new Notice('No speech detected in this recording.'); return null; }
      new Notice(`Done: ${j.duration}s transcribed. Free audio left today: ${Math.floor((j.left || 0) / 60)} min ${(j.left || 0) % 60} s.`, 6000);
      return j.text;
    } catch (e) {
      console.error('free-audio-transcription', e);
      new Notice('Transcription failed: network error.');
      return null;
    } finally {
      notice.hide();
    }
  }
};

class SettingsTab extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl } = this; const s = this.plugin.settings;
    containerEl.empty();
    new Setting(containerEl).setName('Language').setDesc('Spoken language. Auto-detect works well for most recordings; pick one if short clips come out in the wrong language.')
      .addDropdown((d) => { for (const [k, v] of Object.entries(LANGS)) d.addOption(k, v); d.setValue(s.language).onChange(async (v) => { s.language = v; await this.plugin.saveSettings(); }); });
    new Setting(containerEl).setName('Transcript format')
      .addDropdown((d) => d.addOption('callout', 'Callout').addOption('plain', 'Plain text').setValue(s.format).onChange(async (v) => { s.format = v; await this.plugin.saveSettings(); }));
    new Setting(containerEl).setName('Callout type').setDesc('For example quote, note, abstract, info.')
      .addText((t) => t.setValue(s.calloutType).onChange(async (v) => { s.calloutType = v.trim() || 'quote'; await this.plugin.saveSettings(); }));
    new Setting(containerEl).setName('Folder for transcript notes').setDesc('Empty = same folder as the audio file.')
      .addText((t) => t.setPlaceholder('Transcripts').setValue(s.folder).onChange(async (v) => { s.folder = v; await this.plugin.saveSettings(); }));
    containerEl.createEl('p', { cls: 'setting-item-description', text:
      'Privacy: the selected audio file is sent over HTTPS to voice2text.kraiw.workers.dev, transcribed with the open Whisper model on Cloudflare Workers AI and discarded. Audio and text are not stored; only an anonymous (hashed IP) counter for the daily limit. Free limit: 5 minutes of audio per day, files up to 10 MB.' });
  }
}

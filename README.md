# Free Audio Transcription

Turn voice recordings and audio files in your vault into text — **no API key, no account, works on desktop and mobile.**

Record a voice memo with Obsidian's built-in *Audio recorder* (or drop in any `m4a`, `mp3`, `webm`, `wav`, `ogg`, `opus`, `flac` file), run one command, and the transcript appears right under the recording.

## Features

- **Transcribe audio embedded in current note** — puts the transcript (as a callout or plain text) right below the `![[recording.webm]]` embed. If the note has several recordings, put the cursor on the line or pick from a list.
- **Transcribe an audio file to a new note** — from the command palette, or right-click any audio file → *Transcribe to new note*. The note contains the embed and the transcript.
- ~100 languages via the open-source **Whisper large-v3-turbo** model: auto-detect, or force a language in settings (English, Spanish, German, French, Ukrainian, Polish, Japanese, Chinese and more).
- Works on **iOS and Android**, where local Whisper plugins cannot run.
- Settings: language, callout or plain text, callout type, folder for transcript notes.

## Limits

- **5 minutes of audio per day for free** (per network/IP), files up to **10 MB** (≈ 20+ minutes of a typical voice memo, more than the daily free limit).
- There is also a shared daily cap for all free users, so on very busy days you may see "limit reached" — try again later.

## Network use and privacy (please read)

This plugin **sends the audio file you choose to transcribe** over HTTPS to `https://voice2text.kraiw.workers.dev/api/transcribe` — a small open service run by the plugin author on Cloudflare Workers. The audio is transcribed with the Whisper model on Cloudflare Workers AI and **discarded right away; neither the audio nor the text is stored**. The only thing kept is an anonymous counter (a hash of your IP address + seconds used today) to enforce the free daily limit. Nothing else from your vault is ever sent, there is no telemetry and no account.

If you need fully offline transcription, use a local Whisper plugin instead.

**Vault access.** The plugin reads the list of files in your vault in exactly one place: the command *Transcribe an audio file to a new note*, which shows a picker of **audio files only** (`.mp3 .m4a .wav .ogg .webm .flac` etc., newest first). Non-audio files are filtered out immediately and never read. It writes only one thing: the new note with the transcript (or the transcript inserted into the note you are editing).

## Install

Until the plugin appears in *Community plugins*, install it with [BRAT](https://github.com/TfTHacker/obsidian42-brat): *BRAT → Add beta plugin →* `kraiwen23/obsidian-free-audio-transcription`.

Manual: download `main.js` and `manifest.json` from the [latest release](https://github.com/kraiwen23/obsidian-free-audio-transcription/releases/latest) into `<vault>/.obsidian/plugins/free-audio-transcription/` and enable the plugin.

## Support

The service runs on free tiers; if it saves you time, donations keep it free for everyone:

- **USDT (TRC20):** `TUaV9by8aqzkKTSCvcwB59j6DYpBqSWpyU`
- **TON / USDT on TON:** `UQDDxOmsHzVft5R2TIFsYdFqJgW3t17zoI6G9VZYoudHHQaM`

Need more than 5 minutes a day? Open an issue — a paid higher limit is planned if there is demand.

Prefer Telegram? The same engine powers a free bot for voice messages: [@golosovi_do_tekstu_bot](https://t.me/golosovi_do_tekstu_bot).

## License

MIT — see [LICENSE](LICENSE).

# Meta Voice Helper

A lightweight Chrome extension that adds **voice message recording** to Meta Business Suite's desktop web inbox — a feature Meta ships on mobile but not on the web dashboard.

Record directly from your browser, and the extension pastes the audio clip into the active conversation and sends it automatically.

> **Status:** v1.0.0 — Works on `business.facebook.com` chat inbox.

---

## Features

- 🎙️ One-click record / stop with a live timer
- ⚡ Auto-send toggle — recording flies out the moment you hit Stop
- 🐢🐇 Three send speeds (Fast / Normal / Slow) to match your connection
- ✋ Manual send mode — queue the clip and send on your own terms
- ↻ Reset button to release the mic and clear stale state
- 💾 Your toggle + speed preferences persist across sessions
- 🪶 Zero tracking, zero analytics, zero backend — 100% local

The extension injects a small persistent panel in the bottom-right of Business Suite (like Meta Pixel Helper). It never touches any page besides `business.facebook.com`.

---

## How it works

Meta Business Suite accepts audio files as chat attachments but doesn't expose a recording UI on the web. This extension:

1. Captures audio via the browser's `MediaRecorder` API (WebM / Opus).
2. Packages the clip as a `File` object in memory.
3. Dispatches a synthetic `paste` event with the file attached onto the active chat composer.
4. Waits for Meta's UI to register the attachment preview, then clicks the Submit button.

Nothing is uploaded anywhere except through Meta's own chat interface, the same way a manually dragged-and-dropped file would be.

---

## Install (unpacked, from source)

1. Download this repo as a ZIP or clone it:
   ```
   git clone https://github.com/murshed61/meta-voice-helper.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Toggle **Developer mode** on (top right).
4. Click **Load unpacked** and select the `meta-voice-helper` folder.
5. Open `business.facebook.com`, navigate to a conversation in the Inbox.
6. The **Voice Helper** panel appears in the bottom-right corner.

The first time you hit Record, Chrome will ask for microphone permission. Allow it once and you're done.

---

## Usage

**Auto-send mode (default):**
Record → Stop → clip is pasted and sent automatically.

**Manual mode:**
Toggle **Auto-send** off. Record → Stop → the clip is queued. Click **Send** when you're ready.

**Speed setting:**
If you ever see "Submit not ready" in the status line, bump the speed from Normal to Slow. If you're on a fast machine and want instant sends, use Fast.

**Reset (↻):**
Clears the current recording, releases the mic, and resets the timer. Use this if anything ever feels stuck.

---

## File structure

```
meta-voice-helper/
├── manifest.json      Manifest V3 config
├── content.js         Main logic (injected into business.facebook.com)
├── panel.css          Light-theme panel styling
├── icons/             16/48/128 px extension icons
├── LICENSE
└── README.md
```

No build step. No dependencies. No bundler. Just plain JS + CSS.

---

## Privacy

- The extension requests only two permissions: `activeTab` and `storage`.
- Host permissions are scoped to `https://business.facebook.com/*` only.
- Audio never leaves your browser until Meta's own chat UI uploads it.
- Settings (auto-send toggle, speed) are saved with `chrome.storage.local` — local to your machine.
- No analytics, no telemetry, no remote config.

---

## Known limitations

- Voice clips are sent as **audio file attachments**, not as native voice-bubble messages with the waveform UI. Meta's native voice-bubble format is not exposed through any public or browser-accessible API.
- Works only on `business.facebook.com`. Not on `facebook.com` or `messenger.com`.
- If Meta ships a major DOM change to their chat composer, selectors may need updating — open an issue if sends stop working.

---

## Contributing

Issues and PRs welcome. If Meta changes their composer DOM and sends break, the relevant selectors are in `content.js`:

- `findComposer()` — locates the chat text input.
- `findSubmitButton()` — locates the send button.

---

## License

MIT — see [LICENSE](LICENSE).

---

## Credits

Built by [@murshed61](https://github.com/murshed61).
Not affiliated with, endorsed by, or connected to Meta Platforms, Inc.

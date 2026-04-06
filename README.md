# ✝ AnchorCast v1.1.0

**AI-powered worship presentation, live sermon transcription, and Bible verse display for churches.**

AnchorCast listens to your preacher in real time, automatically detects Bible verses being referenced, and displays them beautifully on a projection screen for the congregation. It also manages songs, media, presentations, and service planning — everything a church tech operator needs in one app.

Runs as an **Electron desktop app** (Windows, macOS) or as a **web server** accessible from any browser.

---

## ✨ Features

### Core
- **🎙 Live Transcription** — Real-time speech-to-text from microphone or audio interface (local Whisper AI or cloud API)
- **🤖 AI Verse Detection** — Automatically identifies Bible references as the preacher speaks (Claude AI online, rule-based offline)
- **📖 Full Bible Database** — KJV bundled; supports NKJV, NIV, NLT, ESV, NASB, ASV, and any custom translation
- **📺 Live Projection** — Push verses, songs, media, and presentations to a second screen or projector
- **📡 External Output** — NDI output for OBS/vMix/Wirecast + MJPEG stream fallback
- **📱 Phone Remote** — Control the entire service from any phone or tablet on the same WiFi

### Worship Tools
- **🎵 Song Manager** — Full song library with lyrics editor, slide formatting, and Genius lyrics search
- **🎨 Theme Designer** — Custom backgrounds, fonts, colors, image/video backgrounds, per-category themes (Scripture, Songs, Presentations)
- **🖼 Presentation Editor** — Canvas-based slide designer (1920x1080) with text, images, shapes, and backgrounds
- **📋 Service Queue** — Drag-and-drop service planner to stage verses, songs, and media in advance

### Intelligence
- **🧠 Adaptive Memory** — Learns speaker vocabulary, accents, and correction patterns to improve transcription over time
- **🔍 Verse Detection Review** — Approve, reject, or correct detected scriptures; teach trigger phrases for future detection
- **📊 Sermon Intelligence** — AI-driven title suggestions, keywords, recurring verses, sermon structure analysis
- **💡 Live Smart Suggestions** — Real-time scripture and song suggestions based on current transcript context
- **📈 Analytics Dashboard** — Historical stats across services: most-used books, quoted verses, speaker patterns, keyword trends

### Service Management
- **🎛 Operator Command Center** — Compact real-time control panel during service (live status, next queue item, quick actions)
- **📝 Post-Service Report** — Auto-generated summary with transcript lines, detection counts, and verse lists
- **⏱ Service Replay Timeline** — Replayable timeline of transcript, detection, and presentation events with scrubber and autoplay
- **📚 Service Archive** — Save, search, and browse past services by title, speaker, verses, or transcript content
- **🗓 Auto Service Builder** — Suggests songs, scriptures, and service moments based on archived history
- **🎬 Clip Generator** — Build clip packages from sermon highlights for downstream media and social workflows

### General
- **🔒 Offline-First** — Works entirely offline with local AI models and local Bible data
- **↔ Resizable Panels** — Drag to resize any panel in the three-column layout
- **💾 Auto Song Backup** — Automatic Sunday backups of the song library (full app backup is manual)
- **🔑 PIN-Based Remote Auth** — Role-based access control in Electron mode (admin, scripture, songs, media, monitor)

---

## 🚀 Quick Start

### Desktop (Electron)

```bash
npm install
npm start
```

Or on Windows, double-click `start.bat`.

### Web Server

```bash
npm install
npm run web
```

Opens on `http://localhost:5000`. Access from any browser on your network.

---

## 📖 Bible Setup

Go to **Settings → Bible Versions** and upload a Bible JSON file.
Or run the download script:

```bash
# Windows
data\download-bible.bat

# Mac / Linux
./data/download-bible.sh
```

KJV is bundled by default. Additional versions (NKJV, NIV, ESV, NLT, NASB, ASV) can be downloaded or imported as JSON.

---

## 🎵 Song Manager

- Create, edit, import, and export songs with title, artist, and key metadata
- Lyrics editor with auto-slide formatting (2 lines = 1 slide) and rich text support
- **Genius Lyrics Search** — search and import songs directly from Genius (requires `GENIUS_API_KEY`)
- Import/export songs as JSON

---

## 📡 NDI Output

AnchorCast appears as an NDI source in OBS, vMix, Wirecast, and any NDI-capable software on the same network.

### Windows

1. Install the **NDI 6 SDK** from [ndi.video/for-developers](https://ndi.video/for-developers/ndi-sdk/) (installs to `C:\Program Files\NDI\NDI 6 SDK\`)
2. Install **Visual Studio Build Tools** with the C++ workload
3. Build the addon:

```bash
cd ndi-addon
npm install --ignore-scripts
node-gyp rebuild --target=31.0.0 --arch=x64 --dist-url=https://electronjs.org/headers
```

Or run `build-ndi.bat` — it auto-detects your Electron version.

### macOS

1. Install the **NDI SDK for Apple** from [ndi.video/for-developers](https://ndi.video/for-developers/ndi-sdk/) (installs to `/Library/NDI SDK for Apple/`)
2. Install **Xcode Command Line Tools**: `xcode-select --install`
3. Build the addon:

```bash
cd ndi-addon
bash build-ndi.sh
```

The script auto-detects your Electron version and builds for the correct architecture (Intel or Apple Silicon).

### Automated Build

When running `npm run build:win` or `npm run build:mac`, the pre-build script automatically attempts to compile the NDI addon with the correct Electron headers. Set `SKIP_NDI_BUILD=1` to skip.

### MJPEG Fallback

Without the NDI addon, AnchorCast streams via MJPEG:
- **OBS**: Add Source → Browser Source → `http://localhost:49876/stream`
- **vMix**: Add Input → Web Browser → `http://[PC-IP]:49876/stream`

---

## 🧠 Adaptive Intelligence

AnchorCast learns from each service to improve transcription and verse detection over time.

- **Speaker Profiles** — Per-speaker vocabulary and accent correction
- **Custom Vocabulary** — Domain-specific terms (church names, recurring phrases)
- **Correction Rules** — Direct text replacement rules learned from operator corrections
- **Learning Suggestions** — Review and approve AI-generated correction candidates
- **Import/Export** — Share adaptive data between AnchorCast installations

Manage from **Settings → Audio & AI → Adaptive Intelligence Suite → Open Adaptive Management Window**.

Data stored in `Data/adaptive/` and `Data/detection_review/` as portable JSON.

---

## 📱 Remote Control

Access at `http://[your-ip]:5000/remote` from any phone or tablet on the same network.

- Live projection screen preview
- Mode tabs for Scripture, Songs, and Media
- Search and quick-verse lookup
- Prev/Next/Clear/Go Live controls
- PIN-based authentication with role-based access

---

## ⌨ Keyboard Shortcuts

| Action | Shortcut |
|---|---|
| Toggle Go Live | `Ctrl+L` |
| Send Preview → Live | `Enter` |
| Next / Prev verse | `↓ / ↑` |
| Clear display | `Ctrl+Backspace` |
| Open Projection | `Ctrl+P` |
| Open Settings | `Ctrl+,` |
| Help | `F1` |

---

## 🔨 Build Distributable

```bash
npm run build:win    # → dist/AnchorCast Setup 1.1.0.exe
npm run build:mac    # → dist/AnchorCast-1.1.0.dmg
npm run build:linux  # → dist/AnchorCast-1.1.0.AppImage
```

---

## 🗂 Project Structure

```
src/
├── main.js              # Electron main process
├── preload.js           # Electron preload (IPC bridge)
└── renderer/
    ├── index.html       # Main operator dashboard
    ├── projection.html  # Projection output window
    ├── song-manager.html
    ├── bible-manager.html
    ├── presentation-editor.html
    ├── theme-designer.html
    └── js/
        ├── app.js           # Main app logic
        ├── ai-detection.js  # Bible verse detection engine
        ├── bible.js         # Bible database + n-gram indexes
        └── electron-shim.js # Web-mode compatibility layer

server.js                # Express web server (web mode)
data/kjv.json            # Bundled KJV Bible
ndi-addon/               # Native NDI SDK integration
assets/                  # App icons, splash screen
```

---

## 💻 Desktop vs Web Mode

AnchorCast runs in two modes. Most features work in both, but some are desktop-only:

| Feature | Desktop (Electron) | Web Server |
|---|---|---|
| Bible display + projection | Yes | Yes |
| Song management + Genius search | Yes | Yes |
| Theme designer | Yes | Yes |
| Presentation editor | Yes | Yes |
| Service queue | Yes | Yes |
| Remote control | Yes (PIN auth + roles) | Yes (open access) |
| NDI output | Yes | No |
| Local Whisper transcription | Yes | No |
| PPTX import | Yes | No |
| Multiple display management | Yes | No |
| Adaptive memory management | Yes | Limited |
| Full app backup/restore | Yes | No |

Web mode uses `server.js` with REST API endpoints that mirror the Electron IPC interface. The compatibility layer (`electron-shim.js`) maps `window.electronAPI` calls to fetch requests automatically.

---

## 📋 Requirements

- **Node.js** 18+
- **Electron** 31+ (desktop mode)
- **Python 3.10+** (optional, for local Whisper transcription and PPTX import)
- **NDI 6 SDK** (optional, for NDI output)

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `GENIUS_API_KEY` | Optional | Genius API key for song lyrics search ([genius.com/api-clients](https://genius.com/api-clients)) |
| `SKIP_NDI_BUILD` | Optional | Set to `1` to skip NDI addon compilation during build |

AI verse detection uses Claude API keys configured in the app's Settings UI, not via environment variables.

---

## 📄 License

MIT

---

*Built with love for churches everywhere.*

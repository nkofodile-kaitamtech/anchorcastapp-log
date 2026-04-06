# ✝ AnchorCast v1.1.0

**AI-powered live sermon transcript & Bible verse display for churches.**

AnchorCast listens to your preacher in real time, automatically detects Bible verses being referenced, and displays them beautifully on a projection screen for the congregation.

---

## ✨ Features

- **🎙 Live Transcription** — Real-time speech-to-text from microphone or audio interface
- **🤖 AI Verse Detection** — Claude AI identifies Bible references as the preacher speaks
- **📖 Full Bible Database** — KJV, NKJV, NIV, NLT, ESV, NASB, ASV + any custom translation
- **📺 Live Projection** — Push verses to a second screen/projector instantly
- **📡 External Output** — NDI output for OBS/vMix/Wirecast + MJPEG stream fallback
- **🎨 Theme Designer** — Custom backgrounds, fonts, colors, image backgrounds, capitalisation
- **📱 Phone Remote** — Control from any phone/tablet on the same WiFi
- **📋 Queue** — Stage multiple verses in advance
- **📝 Sermon History** — Auto-saves all sessions
- **🔍 Context Search** — Find verses by topic using AI
- **↔ Resizable Panels** — Drag to resize any panel

---

## 🚀 Quick Start

```bash
# Windows
double-click start.bat

# Mac / Linux
npm install
npm start
```

## 📖 Bible Setup

Go to **⚙ Settings → 📖 Bible Versions** and upload a Bible JSON file.  
Or run `data/download-bible.bat` (Windows) / `./data/download-bible.sh` (Mac/Linux).

## 📡 NDI Output

AnchorCast appears as an NDI source in OBS, vMix, Wirecast and any NDI-capable software on the same network.

### Windows

1. Install the **NDI 6 SDK** from [ndi.video/for-developers](https://ndi.video/for-developers/ndi-sdk/) (installs to `C:\Program Files\NDI\NDI 6 SDK\`)
2. Install **Visual Studio Build Tools** with the C++ workload
3. Build the addon:

```bash
cd ndi-addon
npm install --ignore-scripts
node-gyp rebuild --target=31.0.0 --arch=x64 --dist-url=https://electronjs.org/headers
```

Or simply run `build-ndi.bat` — it auto-detects your Electron version.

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

## 🔨 Build Distributable

```bash
npm run build:win    # → dist/AnchorCast Setup 1.1.0.exe
npm run build:mac    # → dist/AnchorCast-1.1.0.dmg
```

---

*Built with ❤ for churches everywhere.*


## Offline-first tuning

AnchorCast now includes stronger offline behavior for local users:
- better local Whisper chunking with overlap + silence gating
- transcript stitching to reduce repeated phrases
- stronger offline verse detection with direct, verbal, and keyword matching
- more Bible-book normalization for transcript text

Recommended local models:
- `base.en` for the best CPU balance
- `tiny.en` for older low-power PCs
- `small.en` for stronger accuracy on faster machines


## Adaptive transcript memory

This build adopts the richer adaptive transcript-memory workflow:

- speaker profiles
- custom vocabulary
- direct correction rules
- session/chunk persistence
- correction event logging
- review-and-approve learning suggestions

Runtime storage lives under `Data/adaptive/` as JSON for portability in packaged builds.
Reference SQL schema is included in `adaptive_schema.sql` for future SQLite migration.


## Verse Detection Review panel

This build adds a review workflow for detected scriptures:
- approve detection
- reject detection
- replace with correct verse
- teach source phrase for future offline detection

Learned trigger phrases are stored locally under `Data/detection_review/`.


## Adaptive Intelligence Suite

This stage adds:
- adaptive import / export
- backup inclusion through the normal full-data backup path
- learning dashboard
- detection confidence controls
- upgraded speaker profiles
- adaptive testing mode
- inline transcript suggestions

Adaptive data:
- `Data/adaptive/adaptive_memory.json`
- `Data/adaptive/exports/*.json`
- `Data/detection_review/learned_phrases.json`
- `Data/detection_review/review_events.json`


## Adaptive Management window

A dedicated Adaptive Management window is available to manage:
- speaker profiles
- correction rules
- vocabulary
- learning suggestions
- adaptive import / export tools

Open it from Settings → Audio & AI → Adaptive Intelligence Suite → Open Adaptive Management Window.


## Operator Command Center

Adds a real-time control panel during service:
- live item status
- next queue item
- transcript state
- detection activity
- remote connection status

Includes quick actions:
- Go Live
- Stop
- Clear detections


## Post-Service Report

Automatically generated after transcript stops:
- total transcript lines
- corrected lines
- detections summary
- approved/rejected detections
- list of detected verses

Triggered automatically or can be opened manually.


## Service Replay Timeline

Adds a replayable service timeline:
- transcript-line events
- verse detection events
- present-verse events

Includes:
- timeline scrubber
- next/previous stepping
- autoplay replay
- event list
- transcript/live content snapshot per event


## Service Archive + Search Center

Adds an archive and search layer for services:
- save current service as an archive record
- search archived services by title, speaker, phrases, verses, and transcript content
- preview archived transcript and detected verses
- load archived replay timelines into the Service Replay Timeline

Archive files:
- `Data/service_archive/index.json`
- `Data/service_archive/<service_id>.json`


## Auto Service Builder

Adds an automatic service planning layer based on archived services:
- opening song suggestions
- scripture suggestions
- likely service moment suggestions
- one-click auto service schedule builder

Uses:
- service archive history
- speaker hint weighting
- replay timeline summaries
- detected scripture frequency


## Live Smart Suggestions

Adds a real-time smart suggestion engine during service:
- scripture suggestions based on current transcript context
- song suggestions based on service history
- likely service moment suggestions based on archived patterns

Features:
- uses archive history plus current transcript seed
- can weight suggestions by speaker and current Bible book
- one-click scripture apply from the suggestion panel


## Sermon Intelligence Engine

Adds a sermon analysis layer for the current service:
- title suggestions
- top keywords
- recurring verses
- key sermon points
- sermon structure:
  - intro
  - body
  - closing
- archive theme links

Uses:
- current transcript lines
- current detected verses
- archived service verse overlap


## Analytics Dashboard

Adds a historical analytics layer across archived services:
- most used Bible books
- most quoted verses
- most used songs
- speaker patterns
- keyword frequency
- recent service length trends

Uses:
- archived service transcripts
- archived detections
- replay timeline summaries


## Clip Generator

Adds a clip-package workflow for sermon highlights:
- builds clip candidates from:
  - detected verses
  - transcript snippets
  - replay events
- previews selected clip content
- saves clip packages as JSON for downstream media/social workflows

Storage:
- `Data/clip_exports/<clip_title>.json`


## Patch 57 — Reviewed stabilization for changelogs 44 to 56

This package consolidates the reviewed and stabilized fixes across patches 44 to 56, including:
- Adaptive Management Window support
- Detection review IPC restoration
- Runtime startup fix
- Operator Command Center accuracy and control fixes


## Patch 58 — Default canvas startup fix

Restores the required default first-launch canvas:
- Bible tab active
- Program Preview visible
- Genesis 1 loaded by default
- empty schedule on normal launch
- projection/live off by default

Also restores the normal **Clear** labels on the Bible and Songs search bars.


## Patch 59 — Live Transcript footer layout

Reworks the Live Transcript bottom controls so they stay visible on the default startup canvas:
- Start Transcript button on its own row
- utility buttons arranged in two rows of five
- Export button on a separate row
- tighter button spacing for smaller widths

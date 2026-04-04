# AnchorCast

## Overview
AnchorCast is an AI-powered worship presentation and sermon transcription web application for churches. It listens to live audio, transcribes sermons in real-time using AI (Whisper), detects Bible verse references, and displays them on a projection screen.

## Architecture

This project was originally an Electron desktop app that has been adapted to run as a web application in the Replit environment.

### Stack
- **Frontend**: Vanilla HTML/CSS/JavaScript (in `src/renderer/`)
- **Backend**: Node.js + Express (`server.js`)
- **Bible Data**: KJV JSON (`data/kjv.json`, 31k verses)
- **Storage**: JSON flat files in `~/.anchorcast/`

### AI Detection Engine (`src/renderer/js/ai-detection.js`)
Multi-layer Bible verse detection from live sermon transcript:
- **Direct**: Regex-based citation matching (e.g., "John 3:16") via BibleDB.detectReferences — runs on new line only
- **Verbal**: Spoken cues ("turn to", "go to", "bible says in", "written in", "according to") with word-to-number support — runs on window only when content changes
- **Keyword signatures**: ~45 regex patterns for famous verse phrases (tightened to require more context) — runs on new line only (not full window) to avoid stale matches
- **Content search**: Fuzzy n-gram matching against BibleDB (offline fallback when Claude unavailable), debounced 3s, score threshold ≥18, min 8 words, max confidence 0.75
- **Learned phrases**: User-reviewed phrases stored locally — runs on window only when content changes
- **Claude AI**: Online-only, debounced 2s, detects paraphrases/quotes/mentions
- Rolling window: 6 lines (~18s context); emit cooldowns: 10s direct, 45s others; minimum confidence gate: 0.55
- **Cross-method dedup**: cooldown keyed on ref only (not type), so the same verse can't fire from multiple methods within the cooldown window
- Content search runs as offline fallback only when Claude is unavailable
- Biblical word corrections in app.js fix common Whisper mishearings before detection

### Key Files
- `server.js` — Express web server, serves static frontend + REST API
- `src/renderer/` — Frontend HTML/CSS/JS files
- `src/renderer/js/electron-shim.js` — Browser compatibility shim that maps `window.electronAPI` calls to REST API endpoints
- `src/renderer/index.html` — Main operator dashboard
- `src/renderer/projection.html` — Projection output window
- `src/preload.js` — Original Electron preload (reference only, not used in web mode)
- `src/main.js` — Original Electron main process (not used in web mode)
- `data/kjv.json` — Bundled KJV Bible
- `whisper_server.py` — Python Whisper transcription server (desktop only, with extensive post-processing for church domain)
- `src/renderer/js/ai-detection.js` — Bible verse detection engine (direct refs, keyword signatures, content search, Claude AI)
- `src/renderer/js/bible.js` — Bible database with pre-computed n-gram indexes for efficient verse search

### Web Adaptation
The original app used Electron IPC (`ipcRenderer`/`ipcMain`). The web version:
1. `src/renderer/js/electron-shim.js` provides a `window.electronAPI` compatible interface
2. `server.js` implements REST API endpoints that back the shim
3. Server-Sent Events (`/api/events`) replace Electron IPC events
4. Data is persisted as JSON files in `~/.anchorcast/`

**Important**: `electron-shim.js` has a guard at the top that detects the real Electron preload API (`window.electronAPI` without `isWeb` property) and skips shim installation. This prevents the shim from overwriting real IPC-based functions (`projectSong`, `projectMedia`, `openProjection`, etc.) with web fetch/noop implementations when running in the actual Electron app.

### Manager Pages (Tools menu)
All four manager pages include `electron-shim.js` and have full web-mode support with consistent "← Back" navigation buttons and toast notifications (no `alert()` calls). Back buttons use `window.electronAPI?.isWeb` guard to route correctly (popup → `window.close()`, direct nav → `window.location.href='/'`, Electron → `window.close()`).
- `song-manager.html` — Create/edit/import/export songs. Web export uses Blob downloads; web import uses file input for JSON/TXT. Save checks `r?.ok || r?.success`. Has `showToast()`.
- `bible-manager.html` — Manage Bible translations. Close/Done/Back buttons use `closeManager()`. Settings save/load includes all form fields (scriptureRefLocation, showCopyright, ccliNumber, presTransition, presAutoAdvance, presAutoInterval). Has `toast()`. Dedicated mode sidebar width: 100px.
- `presentation-editor.html` — Slide editor. Web save uses `/api/created-presentations`; shows toast on save success/failure before closing. Web import uses file input for JSON. Has `showToast()`.
- `theme-designer.html` — Theme editor. `pickBgImage()`/`pickBgVideo()` use file input fallbacks in web mode. Video uses `URL.createObjectURL()` when `file.path` unavailable. Has `toast()` with static `#toast` element.

### Remote Control (Web Mode)
The remote control page is served at `/remote` from `server.js`. Architecture:
- **`/api/control`** — Accepts `{action, data}` POSTs with validated actions. Each command gets a unique sequential ID. Broadcasts via SSE `remote-control` event + stores in server-side queue (max 50).
- **`/api/control/pending?after=ID`** — Polling endpoint returns commands with ID > given value. Used as fallback when SSE is unreliable.
- **`/api/status`** — GET returns current live state; POST updates it. The main app syncs live state here via `_syncRemoteLiveState()`.
- **`/api/bootstrap`** — Returns role/capabilities for remote UI initialization.
- **`/api/library?type=songs|media`** — Returns song/media library for remote browsing.
- **Dual delivery**: Commands are delivered via SSE (instant) AND polling (800ms fallback). ID-based deduplication in `electron-shim.js` prevents double execution.
- **Two-step flow** (matches Electron): Song/media chip tap → `present-song`/`present-media` just selects (sets State). PRESENT SONG/MEDIA button → `present-current` with mode triggers actual projection via `sendPreviewToLive()`.
- **`_remoteStep(dir, mode)`** — Routes next/prev by `State.liveContentType` (not UI tab state) to correctly advance the live content.

### Electron Security Hardening
- `sanitizeBibleTranslation()` strips all non-alphanumeric chars from translation names before file paths in `save-bible-version`, `delete-bible-version`, `import-translation`, `delete-translation`, and `pres-bible-search`
- Renderer static server (`startRendererServer`) uses `decodeURIComponent` + `path.resolve` + strict `startsWith` check to prevent path traversal
- `delete-schedule` uses `path.basename` + resolved path check to prevent directory traversal
- `pres-bible-search` uses `getBibleSearchDirs()` to find translations in all search dirs (not just hardcoded legacy path)

### Desktop-only features (unavailable in web mode)
- NDI video output (requires native C++ addon)
- Local Whisper transcription (requires Python + GPU)
- PPTX import (requires Python)
- Multiple display management

## Running
```bash
npm run web    # starts web server on port 5000
```

## Workflow
- **Start application**: `npm run web` on port 5000 (webview)

## Deployment
- Target: autoscale
- Run: `node server.js`

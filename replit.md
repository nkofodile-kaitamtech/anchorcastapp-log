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

### Desktop-only features (unavailable in web mode)
- NDI video output (requires native C++ addon)
- Local Whisper transcription (requires Python + GPU)
- File system dialogs (import/export)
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

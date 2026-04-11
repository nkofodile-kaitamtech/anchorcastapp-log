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
Multi-layer Bible verse detection from live sermon transcript. Two distinct modes:

**ONLINE mode** (API key + online): Lean detection — only high-precision methods run:
- **Direct**: Regex citation matching (e.g., "John 3:16") — always runs, high precision
- **Learned phrases**: User-curated phrase→verse mappings — always runs, low false-positive risk
- **Claude AI**: Debounced 2s, contextual understanding of quotes/paraphrases/mentions — replaces keyword/verbal/content search in online mode

**OFFLINE mode** (no API key or offline): Full rule-based fallback:
- **Direct** + **Learned phrases** (same as online)
- **Verbal**: Spoken cues ("turn to", "go to", "bible says in", "written in", "according to", "the psalmist said", "as david said", "jesus said/says", "the lord says")
- **Keyword signatures**: ~80 regex patterns for famous verse phrases, tightened to require multi-word co-occurrence to avoid false positives. Ambiguous short phrases use lower confidence (0.82–0.85).
- **Content search**: Fuzzy n-gram matching against BibleDB, debounced 3s, score ≥18, min 8 words

**Both modes** — Triggered content search:
- Bible-introduction phrases ("the bible says", "the scripture tells me", "according to", "it is written", "the book of", "jesus said", "paul wrote in", etc.) trigger a content search on the text that follows
- Lower threshold (score ≥12) since the trigger phrase signals high likelihood of a Bible quote
- Runs alongside Claude (online) or content search (offline)

**Sequential navigation** — "next verse" / "previous verse" detection:
- Tracks `lastEmittedVerse` (book, chapter, verse, timestamp) across all detection types
- When preacher says "next verse", "the following verse", "read on", "continue reading", etc., emits the next verse from the last detected one
- Also supports "previous verse", "go back a verse", "the verse before"
- 90s TTL — context expires if no verse was detected recently
- Updates `lastBookChapter` context so orphan "verse N" references continue to work

Rolling window: 6 lines (~18s context); emit cooldowns: 10s direct, 45s others; min confidence: 0.55
Cross-method dedup: cooldown keyed on ref only (not type)
Biblical word corrections in app.js (`_BIBLICAL_FIXES`) fix common Whisper mishearings before detection, including: "resolutions/revolution" → "Revelation" (only when followed by chapter/number), "releasing" → "risen", "green" → "grave", KJV archaic forms, "Holy Ghost" variants, "Lamb of God" variants

### Remote Control App
- Accessible at `/remote` — mobile-optimized controller for projecting verses, songs, media, and slides
- Features: live projection screen preview, mode tabs, search/quick verse, song/media browsing, prev/next/clear/go-live controls
- Responsive layout: portrait (single column, max 430px) + landscape (two-column with projection preview pinned left, controls right)
- Auth: PIN-based with role-based access (admin, scripture, songs, media, monitor); rate-limit lockout at 15 failures / 15min window
- Polls `/api/status` every 2.5s for live state + projection preview data; `/api/bootstrap` every 15s for auth/role refresh

### Song Manager — Lyrics Search
- "Search Lyrics" button in the Song Manager header opens a search overlay
- Uses **Genius API** for search (returns song title, artist, album art thumbnails) and **lyrics.ovh** for lyrics fetching (free, reliable)
- Server-side proxy endpoints: `/api/genius/search?q=...` and `/api/genius/lyrics?artist=...&title=...`
- **Genius API Key**: Configurable in Settings → Audio & AI → "Genius API Key" field. Also reads from `process.env.GENIUS_API_KEY` as a higher-priority fallback. Saved as `geniusApiKey` in settings.json.
- Flow: search → click result to preview lyrics → click "Add to Library" to import with auto-parsed slides
- Race condition protection via token-based async guards; 10s/15s fetch timeouts; sanitized error responses
- Requires `GENIUS_API_KEY` environment variable (free from genius.com/api-clients)

### Key Files
- `server.js` — Express web server, serves static frontend + REST API
- `src/renderer/` — Frontend HTML/CSS/JS files
- `src/renderer/js/electron-shim.js` — Browser compatibility shim that maps `window.electronAPI` calls to REST API endpoints
- `src/renderer/index.html` — Main operator dashboard
- `src/renderer/projection.html` — Projection output window (Electron: IPC events; Web: SSE from `/api/events` + initial state from `/api/render-state`)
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
- `theme-designer.html` — Theme editor. `pickBgImage()`/`pickBgVideo()` use file input fallbacks in web mode. Video uses `URL.createObjectURL()` when `file.path` unavailable. Has `toast()` with static `#toast` element. Scripture themes use single-box approach: one `main` box with inline reference rendered at top using `refFontFamily/refFontSize/refColor/refBold/refLineSpacing` properties. Text inspector shows a "Reference Style" section for scripture `main` boxes. Inline text editing via double-click on canvas text boxes with `contentEditable`; Escape/blur commits.

### Background (formerly "Logo")
- **BG Button**: "BG" button in the Live Display panel header — renamed from the old "LOGO" button
- **Setting a background**: Right-click any image or video in the Media tab → "Set as Background" (saves `logoMediaId` in settings)
- **Toggling**: Click BG button to show the designated media on projection; click again to clear. Button shows gold active state when background is displayed.
- **Auto-deactivation**: Background state clears automatically when other content goes live (verses, songs, media, presentations) or when Clear is pressed.
- Works with both images and looping videos.
- **Backward compat**: `toggleLogo()`, `setCurrentMediaAsLogo()`, `_updateLogoBtnState()` are aliases that forward to the renamed functions.

### Logo Overlay (new)
- **LOGO Button**: "LOGO" button in the Live Display panel header, between Alerts and BG buttons
- **Purpose**: Draggable, resizable logo watermark that overlays on top of all projection content (z-index 10)
- **Controls** (inline popup, like Timer/Alerts):
  - Choose File: Pick any image or video to use as the logo overlay
  - Size slider: 5%–80% of projection width
  - Opacity slider: 10%–100%
  - Position presets: TL, TR, BL, BR, Center, or Drag (custom)
  - Show/Hide buttons
- **Drag & Resize**: When position is set to "Drag" (custom), the logo can be dragged freely on the projection window and resized via a corner handle
- **State sync**: Drag/resize updates from projection are sent back to the controller via `logo-overlay-drag-update` IPC channel; controller UI (sliders, position buttons) updates accordingly
- **Persistence**: Logo overlay state is stored in main process (`currentLogoOverlayState`) and replayed when projection window opens/reloads
- **Independence**: Logo overlay is an independent layer — does not interfere with `currentRenderState`. Clearing live content does not remove the logo overlay.
- **IPC**: `send-logo-overlay` (controller→projection), `logo-overlay-drag-update` (projection→controller)
- **Web mode**: Uses SSE events `logo-overlay` and `logo-overlay-drag-update`; POST to `/api/render-state` with module `logo-overlay` does not overwrite main render state

### Preset System
- **Purpose**: Save and load named configurations of Background + Logo Overlay settings
- **Storage**: `~/.anchorcast/presets.json` (JSON array); logo overlay image files copied to `~/AnchorCastData/PresetAssets/`
- **UI entry points**:
  - ☆ button in Live Display panel header → inline preset popup (list + Save Current)
  - File menu → Save Preset / Load Preset / Manage Presets
  - Manage Presets modal (load/delete with inline confirmation)
- **Preset data**: `{ id, name, createdAt, bgMediaId, logoOverlay: { fileName, savedPath, position, sizePct, opacity, visible, xPct, yPct }, schedule: { name, items }, settings: { ...allPreferences }, theme, songTheme, presTheme }`
- **Settings safety**: API key is never saved in presets; on load, the current API key is preserved
- **IPC**: `get-presets`, `save-preset`, `delete-preset` (Electron); `/api/presets` GET/POST, `/api/presets/delete` POST (web)
- **Security**: Preset IDs sanitized (alphanumeric + underscore/hyphen only); file write/delete constrained to PRESETS_ASSETS directory; client-provided `savedPath` is stripped and never trusted
- **Logo file persistence**: On save, logo overlay image is read as base64, sent to backend, written to `PresetAssets/preset_logo_{id}.{ext}`. On load, Electron uses `file://` path; web mode uses `/preset-assets/` static route

### Schedule Panel
- **Drag-to-schedule**: Bible verses, songs, and media can be dragged from their content panels and dropped onto any queue item or section header in the schedule. Items are inserted after the drop target. Dropping on empty space in the queue body appends to the end.
- **Drag reorder**: Existing queue items can be dragged by their handle to reorder within the schedule. Uses `_dragSrcIdx` global for reorder tracking; external content drops use `application/anchorcast-item` MIME type to distinguish from reorder.
- **Auto-play**: "Auto" button cycles through all schedule items automatically (images 5s, verses 8s, songs 10s, videos/audio wait for `ended` event). Button turns red "Stop" when active.
- **Section headers**: Divider rows with editable labels for organizing schedule items into groups.

### Remote Control (Web Mode)
The remote control page is served at `/remote` from `server.js`. Architecture:
- **`/api/control`** — Accepts `{action, data}` POSTs with validated actions. Each command gets a unique sequential ID. Broadcasts via SSE `remote-control` event + stores in server-side queue (max 50).
- **`/api/control/pending?after=ID`** — Polling endpoint returns commands with ID > given value. Used as fallback when SSE is unreliable.
- **`/api/status`** — GET returns current live state; POST updates it. The main app syncs live state here via `_syncRemoteLiveState()`. Server also updates liveState immediately on `present`/`present-verse` (scripture), `present-song`, `present-media`, and `clear` actions to prevent stale status between command dispatch and renderer ack.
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
- Genius API key read from `process.env.GENIUS_API_KEY` (not hardcoded); `genius-search` handler returns clear error if key is missing

### Code Quality (main.js)
- All IPC handlers are top-level peers (no nested/interleaved handlers inside for-loops)
- Shared helpers: `nodeToWeb()` (Node→Web ReadableStream), `STOPWORDS` set — defined once at module level
- Top-level `require`: `https`, `crypto`, `os`, `fs`, `path`, `http`, `child_process` — no inline requires in hot paths

### Song Settings (EasyWorship-style)
- Settings → Songs has four tabs: General, Font, Labels, Format
- Font tab has sections: Font, Alignment (text + vertical), Outline, Shadow, Margins
- Font: family (`songFontFamily`, default Calibri), size (`songFontSize`, default 64), color (`songFontColor`), style (`songFontStyle`: normal/bold/italic/bold-italic), underline (`songUnderline`), opacity (`songFontOpacity`)
- Alignment: text align (`songTextAlign`), vertical align (`songVerticalAlign`: top/center/bottom or '' for theme default), line spacing (`songLineSpacing`)
- Vertical alignment synced between Song Layout dropdown and Font Settings dropdown; empty = "Use Theme Default" falls back to theme box `valign` or center
- Outline: style (`songOutlineStyle`: none/outer/inner), color, join (`songOutlineJoin`: round/bevel/miter), width (default 11), opacity — uses `-webkit-text-stroke` with rgba
- Shadow: enable toggle (`songShadowEnabled`), color/blur/X/Y/opacity — full RGBA shadow with configurable offset
- Margins: top/bottom/left/right (`songMarginTop/Bottom/Left/Right`) — controls projection padding
- Applied in: `renderSongLiveDisplay()` (app.js live preview), `sendSongToProjection()` → `showSong()` (projection.html)
- Margins: left/top/right/bottom (defaults: 38/22/38/22 matching EasyWorship)
- `resetSongFontDefaults()` restores EasyWorship-matching factory values
- Default font: Calibri (loaded in projection.html Google Fonts import alongside DM Sans, Crimson Pro, Cinzel)
- Cinzel override: both live preview and projection force Cinzel → Crimson Pro for song lyrics
- Labels tab: configurable section labels (Verse, Chorus, Bridge, Pre-Chorus, Ending, Intro, Interlude, Tag, Misc) with background/text colors and keyboard shortcuts
- Labels saved as `songSectionLabels` array in settings.json, `showVerseChorusLabel` toggle
- `_getSectionLabelStyle(label)` in app.js matches section label to configured colors for song slide list and card views
- Format tab: Auto Sizing (none/resize + normalize across slides), Formatting (word wrap, capitalize all/first, auto-capitalize word list)
- Format settings saved as `songAutoSize`, `songNormalizeSize`, `songWordWrap`, `songCapitalizeAll`, `songCapitalizeFirst`, `songAutoCapitalizeWords`, `songCapitalizeWordList` (array of words)

### Scripture Settings (EasyWorship-style)
- Settings → Scripture has three tabs: General, Font, Format
- General tab: Scripture Layout (capitalization), Reference (show verse numbers, show reference, position, location), Display Options (show complete passage, reference indent, abbreviate book names, additional line spacing, show ref only, break on new verse), Flow (auto flow scripture, minimum font size before breaking)
- Font tab: Font (Calibri 80 Bold), Alignment (center, vertical bottom), Outline (outer, black, round, size 12, opacity 100%), Shadow, Margins (L/R=200, T/B=22)
- Format tab: Auto Sizing (resize + normalize), Formatting (word wrap, capitalize options, sacred word list)
- Scripture font settings keys: `scriptureFontFamily`, `scriptureFontSize` (80), `scriptureFontColor`, `scriptureFontStyle`, `scriptureUnderline`, `scriptureFontOpacity`, `scriptureLineSpacing`, `scriptureTextAlign`, `scriptureVerticalAlign` (bottom)
- Outline: `scriptureOutlineStyle` (outer), `scriptureOutlineColor`, `scriptureOutlineJoin` (round), `scriptureOutlineWidth` (12), `scriptureOutlineOpacity`
- Shadow: `scriptureShadowEnabled`, color/blur/X/Y/opacity
- Margins: `scriptureMarginTop/Bottom/Left/Right` (22/22/200/200)
- Applied in: `updateLiveDisplay()` (app.js live preview with scaled font-size/outline/shadow/margins), `syncProjection()` → `showVerse()` (projection.html with full cssText override)
- Live display scaling: font-size, outline width, shadow offset/blur, margins all scaled by `ldScale = min(1, panelWidth / 1920)` for proportional preview
- Projection rendering: `showVerse()` and `showSong()` use `verseEl.style.cssText` to fully override `applyTheme()` theme defaults with user font settings; for box-based (custom) themes, `_buildBoxFontOverrides()` applies user font settings to the "main" role box via `data-role` attribute
- Box-based themes: `applyTheme()` sets `data-role` on inner divs; `showVerse`/`showSong` find main box via `inner.dataset.role` and append font overrides; `renderBoxThemeToElement()` accepts `fontOverrides` in payload for live display
- `resetScriptureFontDefaults()` restores EasyWorship-matching factory values
- Web mode: `electron-shim.js` passes save options (themeOnly, changedKeys) through to server SSE events for consistent behavior with Electron mode

### Verse Range Support
- Typing a range like "Gen 1:1-4" or "John 3:16-18" (supports `-`, `–`, `—` dashes) in the search bar displays all verses in that range with inline superscript verse numbers
- **Gated on "Show Complete Passage"** (`scriptureShowCompletePassage` setting) — when unticked, ranges fall back to showing only the start verse; all paths enforce this: `handleSearchInput`, `smartSearch`, `sendPreviewToLive`, `refreshCanvases`, `_syncCurrentProjection`
- `parseReference()` in `bible.js` returns `{book, chapter, verse, endVerse}` for ranges; single-verse ranges (e.g. "Gen 1:1-1") fall back to normal single-verse behavior
- `buildVerseRangeText()` fetches array of `{verse, text}` objects; `buildVerseRangeHTML()` renders preview with `<span class="verse-sup">` superscript numbers
- `presentVerseRange()` updates preview, live display, and projection; `_updateLiveDisplayRange()` handles live panel; `_syncProjectionRange()` sends `rangeVerses` array to projection
- Projection `showVerse()` and `getBoxContent()` both handle `data.rangeVerses` for inline superscript verse number rendering in both standard and box-based themes
- Verse numbers use `color: inherit` and relative `font-size: 0.55em` to match the scripture font color in both projection (`.verse-num`) and live display (`.verse-sup`)
- Box-based themes: `renderBoxThemeToElement` computes range content before calling `_fitBoxFontSize` so font auto-sizing accounts for the full range text length; user margins subtracted from box dimensions before fitting
- Box-based themes use `innerHTML` with `getBoxContentHTML()` (projection) / `contentHTML` (app.js) for main box to render `<span class="verse-num">` / `<span class="verse-sup">` superscript verse numbers; non-main boxes and songs continue using `textContent`
- Font size in `_buildBoxFontOverrides` / `_buildLiveBoxFontOverrides` no longer emits `font-size` or `line-height` — the fitted size from `fitProjectionBoxFontSize` / `_fitBoxFontSize` is authoritative; user fontSize/lineSpacing are fed into the fitter and base CSS instead
- `State.previewVerse` and `State.liveVerse` store `endVerse` when a range is active; `rangeVerses` array stored in `State.liveVerse`
- **Display options** (Options → Scripture → General → Display Options) are fully wired:
  - `scriptureAbbreviateBooks`: replaces full book names with abbreviations (Gen, Ex, Lev…) via `_abbreviateRef()` / `_formatRef()` in all rendering paths (preview, live, projection standard/box)
  - `scriptureAdditionalLineSpacing`: adds 0.4 to line-height (capped at 2.4) in preview, live display, projection standard/box, and renderBoxThemeToElement
  - `scriptureShowRefOnly`: hides the verse body text, showing only the reference line in all rendering paths
  - `scriptureBreakOnNewVerse`: in ranges, inserts `<br>` (HTML) or `\n` (plain) between each verse instead of inline double-space

### Alerts System (EasyWorship-style)
- Settings → Alerts: configures Nursery Alert and Message Alert appearance and behavior
- **Nursery Alert**: static notification overlay; position: bottom-left/bottom-right/top-left/top-right; auto-remove timer; red background by default (Tahoma 48px white)
- **Message Alert**: scrolling text overlay; position: top/bottom of screen; configurable scroll speed and repeat count; black background by default (Calibri 48px wheat)
- Settings keys: `nurseryAlertEnabled`, `nurseryAlertBgColor`, `nurseryAlertBgOpacity`, `nurseryAlertPosition`, `nurseryAlertFontSize`, `nurseryAlertFontColor`, `nurseryAlertFontFamily`, `nurseryAlertAutoRemove`, `nurseryAlertAutoRemoveTime`, `messageAlertEnabled`, `messageAlertBgColor`, `messageAlertBgOpacity`, `messageAlertPosition`, `messageAlertScrollSpeed`, `messageAlertFontSize`, `messageAlertFontColor`, `messageAlertFontFamily`, `messageAlertRepeatCount`
- Live Display toolbar: bell icon opens Alerts popup with Nursery Alert + Message Alert inputs (Send/Hide buttons)
- IPC: `showAlert` in preload.js → `show-alert` IPC handler in main.js → projection window; web mode uses `electron-shim.js` → `module: 'alert'` render state (SSE); alerts are overlays that don't replace the main projection state
- Projection: `nursery-alert-layer` (static, positioned) + `message-alert-layer` (scrolling via CSS animation `alertScroll`); z-index above caption/timer layers
- Auto-remove: nursery alerts auto-dismiss after configured seconds via `setTimeout` in app.js
- Live Caption UI removed (replaced by Alert system); server-side caption handler still exists for backward compat
- `showVerseChorusLabel` checkbox (Settings → Songs → Labels): controls metadata display in built-in themes AND custom/box themes; for box themes without ref/title/subtitle role boxes, an auto-injected metadata label is rendered above the main content box (both app.js `renderBoxThemeToElement` and projection.html box loop)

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

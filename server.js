const express = require('express');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const { EventEmitter } = require('events');

const app = express();
const PORT = 5000;

const emitter = new EventEmitter();

const DATA_DIR = path.join(os.homedir(), '.anchorcast');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const TRANSCRIPTS_FILE = path.join(DATA_DIR, 'transcripts.json');
const THEMES_FILE = path.join(DATA_DIR, 'themes.json');
const SONGS_FILE = path.join(DATA_DIR, 'songs.json');
const MEDIA_FILE = path.join(DATA_DIR, 'media.json');
const BIBLE_VERSIONS_DIR = path.join(DATA_DIR, 'bible');
if (!fs.existsSync(BIBLE_VERSIONS_DIR)) fs.mkdirSync(BIBLE_VERSIONS_DIR, { recursive: true });

function readJSON(file, def = {}) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {}
  return def;
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

let currentRenderState = { module: 'clear', payload: null, updatedAt: 0, backgroundMedia: null };

app.use(express.json({ limit: '50mb' }));

app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use('/data', express.static(path.join(__dirname, 'data')));

app.use(express.static(path.join(__dirname, 'src', 'renderer')));

app.get('/api/settings', (req, res) => {
  const defaults = {
    whisperSource: 'local',
    onlineMode: false,
    translation: 'KJV',
    theme: 'sanctuary',
    remoteEnabled: false,
    overlayTextOnMedia: false,
    songTheme: null,
    presTheme: null,
    claudeApiKey: '',
    deepgramApiKey: '',
  };
  const settings = Object.assign({}, defaults, readJSON(SETTINGS_FILE));
  res.json(settings);
});

app.post('/api/settings', (req, res) => {
  const current = readJSON(SETTINGS_FILE, {});
  const updated = Object.assign({}, current, req.body);
  writeJSON(SETTINGS_FILE, updated);
  emitter.emit('settings-saved', updated);
  res.json({ ok: true });
});

app.get('/api/transcripts', (req, res) => {
  res.json(readJSON(TRANSCRIPTS_FILE, []));
});

app.post('/api/transcripts', (req, res) => {
  const transcripts = readJSON(TRANSCRIPTS_FILE, []);
  const transcript = { ...req.body, id: req.body.id || Date.now().toString() };
  const idx = transcripts.findIndex(t => t.id === transcript.id);
  if (idx >= 0) transcripts[idx] = transcript;
  else transcripts.unshift(transcript);
  writeJSON(TRANSCRIPTS_FILE, transcripts);
  res.json({ ok: true });
});

app.delete('/api/transcripts/:id', (req, res) => {
  let transcripts = readJSON(TRANSCRIPTS_FILE, []);
  transcripts = transcripts.filter(t => t.id !== req.params.id);
  writeJSON(TRANSCRIPTS_FILE, transcripts);
  res.json({ ok: true });
});

app.get('/api/themes', (req, res) => {
  res.json(readJSON(THEMES_FILE, []));
});

app.post('/api/themes', (req, res) => {
  writeJSON(THEMES_FILE, req.body);
  emitter.emit('themes-updated', req.body);
  res.json({ ok: true });
});

app.get('/api/songs', (req, res) => {
  res.json(readJSON(SONGS_FILE, []));
});

app.post('/api/songs', (req, res) => {
  writeJSON(SONGS_FILE, req.body);
  emitter.emit('songs-saved', req.body);
  res.json({ ok: true });
});

app.get('/api/media', (req, res) => {
  res.json(readJSON(MEDIA_FILE, []));
});

app.post('/api/media', (req, res) => {
  writeJSON(MEDIA_FILE, req.body);
  res.json({ ok: true });
});

app.get('/api/bible/installed', (req, res) => {
  const versions = {};
  try {
    const files = fs.readdirSync(BIBLE_VERSIONS_DIR);
    files.forEach(f => {
      if (f.endsWith('.json')) {
        versions[f.replace('.json', '')] = true;
      }
    });
  } catch (e) {}
  versions['KJV'] = true;
  res.json(versions);
});

app.get('/api/bible/load', (req, res) => {
  const kjvPath = path.join(__dirname, 'data', 'kjv.json');
  if (fs.existsSync(kjvPath)) {
    const data = JSON.parse(fs.readFileSync(kjvPath, 'utf8'));
    res.json({ KJV: data });
  } else {
    res.json({});
  }
});

app.post('/api/bible/save', (req, res) => {
  const { translation, data } = req.body;
  if (!translation || !data) return res.status(400).json({ error: 'Missing translation or data' });
  writeJSON(path.join(BIBLE_VERSIONS_DIR, `${translation}.json`), data);
  emitter.emit('bible-versions-updated');
  res.json({ ok: true });
});

app.delete('/api/bible/:translation', (req, res) => {
  const file = path.join(BIBLE_VERSIONS_DIR, `${req.params.translation}.json`);
  if (fs.existsSync(file)) fs.unlinkSync(file);
  emitter.emit('bible-versions-updated');
  res.json({ ok: true });
});

app.get('/api/render-state', (req, res) => {
  res.json(currentRenderState);
});

app.post('/api/render-state', (req, res) => {
  currentRenderState = req.body;
  emitter.emit('render-state', currentRenderState);
  res.json({ ok: true });
});

app.get('/api/app-info', (req, res) => {
  res.json({
    version: '1.1.0',
    platform: process.platform,
    isElectron: false,
    isWeb: true,
  });
});

app.get('/api/remote-info', (req, res) => {
  res.json({ port: PORT, enabled: false, url: null });
});

app.get('/api/network-adapters', (req, res) => {
  const ifaces = os.networkInterfaces();
  const adapters = Object.keys(ifaces);
  res.json(adapters);
});

app.get('/api/whisper/status', (req, res) => {
  res.json({ ready: false, status: 'Web mode — local Whisper not available' });
});

app.get('/api/ndi/status', (req, res) => {
  res.json({ active: false, status: 'NDI not available in web mode' });
});

app.get('/api/schedules', (req, res) => {
  res.json([]);
});

app.get('/api/adaptive/dashboard', (req, res) => {
  res.json({ speakerProfiles: [], rules: [], vocab: [], suggestions: [] });
});

const PRESENTATIONS_FILE = path.join(DATA_DIR, 'presentations.json');
const CREATED_PRES_FILE = path.join(DATA_DIR, 'created_presentations.json');

app.get('/api/presentations', (req, res) => {
  res.json(readJSON(PRESENTATIONS_FILE, []));
});

app.get('/api/created-presentations', (req, res) => {
  res.json(readJSON(CREATED_PRES_FILE, []));
});

app.post('/api/created-presentations', (req, res) => {
  writeJSON(CREATED_PRES_FILE, req.body);
  res.json({ ok: true });
});

app.get('/api/displays', (req, res) => {
  res.json([{ id: 1, label: 'Display 1', bounds: { x: 0, y: 0, width: 1920, height: 1080 } }]);
});

const clients = new Set();

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  const send = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  clients.add(send);

  const handlers = {
    'settings-saved': (d) => send('settings-saved', d),
    'themes-updated': (d) => send('themes-updated', d),
    'songs-saved': (d) => send('songs-saved', d),
    'bible-versions-updated': () => send('bible-versions-updated', {}),
    'render-state': (d) => send('render-state', d),
  };

  Object.entries(handlers).forEach(([ev, fn]) => emitter.on(ev, fn));

  req.on('close', () => {
    clients.delete(send);
    Object.entries(handlers).forEach(([ev, fn]) => emitter.off(ev, fn));
  });
});

app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, 'src', 'renderer', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`AnchorCast web server running on http://0.0.0.0:${PORT}`);
});

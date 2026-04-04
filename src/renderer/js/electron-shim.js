(function() {
  'use strict';

  const BASE = '';

  async function api(method, path, body) {
    const opts = { method, headers: { 'Content-Type': 'application/json' } };
    if (body !== undefined) opts.body = JSON.stringify(body);
    const r = await fetch(BASE + path, opts);
    if (!r.ok) throw new Error(`API ${path} => ${r.status}`);
    return r.json();
  }

  const _listeners = {};

  let _sseInstance = null;
  function setupSSE() {
    if (_sseInstance) { try { _sseInstance.close(); } catch(_){} }
    const es = new EventSource('/api/events');
    _sseInstance = es;
    const events = [
      'settings-saved','themes-updated','songs-saved','bible-versions-updated',
      'render-state','projection-opened','projection-closed',
      'shortcut-go-live','shortcut-next','shortcut-prev','shortcut-clear',
      'show-verse','show-song','show-media','clear-verse',
      'show-timer','stop-timer','show-caption','http-server-started',
      'remote-present','remote-queue-add','remote-set-translation',
      'remote-present-song','remote-present-media','remote-control',
      'open-settings-modal','ndi-status','open-ndi-panel',
      'transcript-result','transcript-no-key','whisper-status',
      'menu-schedule-new','menu-schedule-save','menu-schedule-save-as',
      'menu-schedule-open','menu-schedule-export','menu-schedule-import',
      'menu-schedule-load-file','show-created-slide',
      'pres-editor-load','pres-editor-saved','show-presentation-slide',
      'theme-designer-open','song-manager-new-song','song-manager-open-song',
    ];
    events.forEach(ev => {
      es.addEventListener(ev, (e) => {
        let data;
        try { data = JSON.parse(e.data); } catch(_) { data = e.data; }
        if (ev === 'remote-control' && data && data.id) {
          _dispatchRemoteCmd(data);
        } else {
          const cbs = _listeners[ev] || [];
          cbs.forEach(cb => cb(data));
        }
      });
    });
    es.onopen = () => { _sseConnected = true; _stopPolling(); };
    es.onerror = () => {
      _sseConnected = false;
      _startPolling();
      try { es.close(); } catch(_){}
      _sseInstance = null;
      setTimeout(setupSSE, 3000);
    };
  }

  setupSSE();

  let _lastCmdId = 0;
  const _processedIds = new Set();
  let _sseConnected = false;
  let _pollTimer = null;

  function _dispatchRemoteCmd(cmd) {
    if (!cmd || !cmd.id) return;
    if (_processedIds.has(cmd.id)) return;
    _processedIds.add(cmd.id);
    if (_processedIds.size > 100) {
      const arr = Array.from(_processedIds).sort((a,b) => a - b);
      arr.splice(0, arr.length - 50);
      _processedIds.clear();
      arr.forEach(k => _processedIds.add(k));
    }
    if (cmd.id > _lastCmdId) _lastCmdId = cmd.id;
    const cbs = _listeners['remote-control'] || [];
    cbs.forEach(cb => cb(cmd));
  }

  function _startPolling() {
    if (_pollTimer) return;
    _pollTimer = setInterval(() => {
      fetch('/api/control/pending?after=' + _lastCmdId)
        .then(r => r.json())
        .then(data => {
          if (data.commands && data.commands.length) {
            data.commands.forEach(cmd => _dispatchRemoteCmd(cmd));
          }
        })
        .catch(() => {});
    }, 400);
  }

  function _stopPolling() {
    if (_pollTimer) { clearInterval(_pollTimer); _pollTimer = null; }
  }

  const noop = () => Promise.resolve(null);
  const noopFalse = () => Promise.resolve(false);

  window.electronAPI = {
    platform: navigator.platform || 'web',
    isElectron: false,
    isWeb: true,

    getSettings: () => api('GET', '/api/settings'),
    saveSettings: (s) => api('POST', '/api/settings', s),
    openSettings: noop,
    getSettingsOpenParams: () => Promise.resolve({}),

    getThemes: () => api('GET', '/api/themes'),
    saveThemes: (t) => api('POST', '/api/themes', t),
    openThemeDesigner: noop,
    getThemeDesignerParams: () => Promise.resolve({}),
    pickBgMedia: noop,

    getTranscripts: () => api('GET', '/api/transcripts'),
    saveTranscript: (d) => api('POST', '/api/transcripts', d),
    deleteTranscript: (id) => api('DELETE', `/api/transcripts/${id}`),
    openHistory: noop,
    loadDetectionReviewData: () => Promise.resolve({ detections: [], transcripts: [] }),
    saveDetectionFeedback: noop,
    saveDetectionPhrase: noop,

    getSongs: () => api('GET', '/api/songs'),
    saveSongs: (songs) => api('POST', '/api/songs', songs),
    openSongManager: noop,
    importSongsFile: noop,
    exportSongs: noop,
    getSongLibraryInfo: () => Promise.resolve({ count: 0 }),
    backupSongLibrary: noop,
    importEasyworshipDataFolder: noop,
    importSmartSongSource: noop,

    getMedia: () => api('GET', '/api/media'),
    saveMedia: (d) => api('POST', '/api/media', d),
    importMediaFiles: noop,
    getMediaIntegrity: () => Promise.resolve({ ok: true }),
    repairMediaLinks: noop,
    clearMediaCache: noop,
    openFileLocation: noop,
    showUnsupportedDialog: noop,

    getPresentations: () => api('GET', '/api/presentations'),
    getPresentationSlides: noop,
    deletePresentation: noop,
    importPresentation: noop,
    projectPresentationSlide: noop,
    projectCreatedSlide: noop,
    openPresEditor: noop,
    presEditorSaved: noop,
    pickPresFile: noop,
    presentationEditorImportToLibrary: noop,
    addPresentationToScheduleFromEditor: noop,
    presBibleSearch: (q) => Promise.resolve([]),
    getCreatedPresentations: () => api('GET', '/api/created-presentations'),
    saveCreatedPresentations: (d) => api('POST', '/api/created-presentations', d),

    loadBibleData: () => api('GET', '/api/bible/load'),
    getInstalledVersions: () => api('GET', '/api/bible/installed'),
    saveBibleVersion: (trans, data) => api('POST', '/api/bible/save', { translation: trans, data }),
    deleteBibleVersion: (trans) => api('DELETE', `/api/bible/${trans}`),
    importTranslation: ({ abbrev, data }) => api('POST', '/api/bible/save', { translation: abbrev, data }),
    deleteTranslation: (trans) => api('DELETE', `/api/bible/${trans}`),

    openProjection: noop,
    closeProjection: noop,
    projectVerse: (d) => api('POST', '/api/render-state', { module: 'verse', payload: d, updatedAt: Date.now() }),
    projectSong: (d) => api('POST', '/api/render-state', { module: 'song', payload: d, updatedAt: Date.now() }),
    projectMedia: (d) => api('POST', '/api/render-state', { module: 'media', payload: d, updatedAt: Date.now() }),
    showTimer: (d) => api('POST', '/api/render-state', { module: 'timer', payload: d, updatedAt: Date.now() }),
    stopTimer: () => api('POST', '/api/render-state', { module: 'clear', payload: null, updatedAt: Date.now() }),
    showCaption: (d) => api('POST', '/api/render-state', { module: 'caption', payload: d, updatedAt: Date.now() }),
    clearProjection: () => api('POST', '/api/render-state', { module: 'clear', payload: null, updatedAt: Date.now() }),
    getDisplays: () => api('GET', '/api/displays'),
    getCurrentRenderState: () => api('GET', '/api/render-state'),

    whisperStatus: () => api('GET', '/api/whisper/status'),
    whisperStart: noop,
    whisperStop: noop,
    reinforceWhisper: noop,
    setWhisperSource: noop,
    pushAudioPcm: noop,
    onTranscript: (cb) => {
      if (!_listeners['transcript-result']) _listeners['transcript-result'] = [];
      _listeners['transcript-result'].push(cb);
      return () => {
        _listeners['transcript-result'] = (_listeners['transcript-result'] || []).filter(f => f !== cb);
      };
    },

    ndiStart: noopFalse,
    ndiStop: noop,
    ndiStatus: () => Promise.resolve({ active: false }),

    getRemoteInfo: () => api('GET', '/api/remote-info'),
    getRemoteStatus: () => Promise.resolve({ enabled: false }),
    getNetworkAdapters: () => api('GET', '/api/network-adapters'),
    setNetworkAdapter: noop,
    toggleRemote: noop,
    startRemote: noop,
    stopRemote: noop,
    showRemoteUrl: noop,

    getAppInfo: () => api('GET', '/api/app-info'),
    openExternal: (url) => { window.open(url, '_blank'); return Promise.resolve(); },
    copyToClipboard: (text) => navigator.clipboard.writeText(text).catch(() => {}),

    exportFile: noop,
    exportTranscript: noop,

    saveSchedule: noop,
    saveScheduleAs: noop,
    openScheduleDialog: noop,
    loadScheduleFile: noop,
    consumePendingScheduleOpen: () => Promise.resolve(null),
    loadSchedules: () => Promise.resolve([]),
    deleteSchedule: noop,

    getAdaptiveDashboard: () => api('GET', '/api/adaptive/dashboard'),
    exportAdaptiveData: noop,
    importAdaptiveData: noop,
    openAdaptiveManagement: noop,
    upsertAdaptiveSpeakerProfile: noop,
    deleteAdaptiveSpeakerProfile: noop,
    upsertAdaptiveRule: noop,
    deleteAdaptiveRule: noop,
    upsertAdaptiveVocab: noop,
    deleteAdaptiveVocab: noop,
    approveAdaptiveSuggestion: noop,
    rejectAdaptiveSuggestion: noop,
    resetAdaptiveLearningData: noop,
    loadAdaptiveMemory: () => Promise.resolve(null),
    saveAdaptiveMemory: noop,
    persistTranscriptSession: noop,
    persistTranscriptSessionEnd: noop,
    persistTranscriptChunk: noop,
    persistCorrectionEvents: noop,
    loadLearningData: () => Promise.resolve(null),

    backupFullAppData: noop,
    restoreFullAppData: noop,

    on: (channel, cb) => {
      if (!_listeners[channel]) _listeners[channel] = [];
      _listeners[channel].push(cb);
      return () => {
        _listeners[channel] = (_listeners[channel] || []).filter(f => f !== cb);
      };
    },
  };

  console.log('[AnchorCast] Web mode: electronAPI shim installed');
})();

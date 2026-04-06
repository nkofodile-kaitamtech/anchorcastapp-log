/**
 * SermonCast NDI Sender — JS wrapper
 * Works in both development (npm start) and packaged Electron app.
 */

const path = require('path');
const fs   = require('fs');

let _addon     = null;
let _available = false;
let _error     = null;

function ensureDylibPath() {
  if (process.platform !== 'darwin') return;
  const dylibCandidates = [
    path.join(__dirname, 'build', 'Release'),
    process.resourcesPath || '',
    '/Library/NDI SDK for Apple/lib/macOS',
  ];
  for (const dir of dylibCandidates) {
    const dylib = path.join(dir, 'libndi.dylib');
    try {
      if (fs.existsSync(dylib)) {
        const current = process.env.DYLD_LIBRARY_PATH || '';
        if (!current.includes(dir)) {
          process.env.DYLD_LIBRARY_PATH = dir + (current ? ':' + current : '');
        }
        return;
      }
    } catch (_) {}
  }
}

function tryLoad() {
  ensureDylibPath();
  const candidates = [
    path.join(__dirname, 'build', 'Release', 'ndi_sender.node'),
    path.join(process.resourcesPath || '', 'ndi_sender.node'),
    path.join(__dirname, 'ndi_sender.node'),
  ];

  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        return require(p);
      }
    } catch (e) {
      _error = e.message;
    }
  }
  return null;
}

try {
  _addon     = tryLoad();
  _available = _addon !== null;
} catch (e) {
  _error = e.message;
}

module.exports = {
  isAvailable()              { return _available; },
  loadError()                { return _error; },
  createSender(n,w,h,fn,fd) { return _addon ? _addon.createSender(n,w,h,fn,fd) : false; },
  sendBGRA(buf)              { return _addon ? _addon.sendBGRA(buf) : false; },
  destroySender()            { if (_addon) _addon.destroySender(); },
  isReady()                  { return _addon ? _addon.isReady() : false; },
};

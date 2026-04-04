#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32' || process.argv.includes('--win');

function run(cmd, args, opts = {}) {
  const pretty = `${cmd} ${args.join(' ')}`;
  console.log(`[prepare-build] ${pretty}`);
  const res = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: false,
    windowsHide: false,
    env: { ...process.env, ANCHORCAST_NONINTERACTIVE: '1', ...(opts.env || {}) },
    ...opts,
  });
  if (res.error) return { ok: false, code: 1, error: res.error };
  return { ok: (res.status || 0) === 0, code: res.status || 0 };
}
function exists(p){ try { return fs.existsSync(p); } catch(_) { return false; } }

function ensureWhisperPrepared() {
  if (!isWin || process.env.SKIP_WHISPER_SETUP === '1') return true;
  const pyExe = path.join(root, 'python', 'python.exe');
  const setupBat = path.join(root, 'setup_whisper.bat');
  if (exists(pyExe)) {
    console.log('[prepare-build] Whisper portable Python already present.');
    return true;
  }
  if (!exists(setupBat)) {
    console.warn('[prepare-build] setup_whisper.bat not found, skipping Whisper prep.');
    return true;
  }
  console.log('[prepare-build] Running Whisper local setup for packaged build...');
  const res = run('cmd.exe', ['/c', setupBat]);
  if (!res.ok) {
    console.warn('[prepare-build] Whisper setup failed. Build will continue, but packaged local Whisper may not be ready.');
    return false;
  }
  return true;
}

function ensureNdiBuilt() {
  if (!isWin || process.env.SKIP_NDI_BUILD === '1') return true;
  const nodeFile = path.join(root, 'ndi-addon', 'build', 'Release', 'ndi_sender.node');
  const dllFile  = path.join(root, 'ndi-addon', 'build', 'Release', 'Processing.NDI.Lib.x64.dll');
  if (exists(nodeFile) && exists(dllFile)) {
    console.log('[prepare-build] NDI addon already built.');
    return true;
  }
  const buildBat = path.join(root, 'ndi-addon', 'build-ndi.bat');
  if (!exists(buildBat)) {
    console.warn('[prepare-build] build-ndi.bat not found, skipping NDI prep.');
    return true;
  }
  console.log('[prepare-build] Running official NDI addon build...');
  const res = run('cmd.exe', ['/c', buildBat], { cwd: path.join(root, 'ndi-addon') });
  if (!res.ok) {
    console.warn('[prepare-build] NDI addon build failed. Build will continue with MJPEG fallback only.');
    return false;
  }
  return true;
}

ensureWhisperPrepared();
ensureNdiBuilt();
console.log('[prepare-build] Done.');

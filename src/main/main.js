import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, shell, powerSaveBlocker } from 'electron';
import { Worker } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from '../brand.js';
import { sanitizeBrief } from '../music/plan.js';
import { compose } from '../brains/index.js';
import { status as toolStatus, TOOLS } from '../brains/cli.js';
import { probe } from '../engines/neural.js';
import * as settings from './settings.js';
import * as library from './library.js';

const SRC = fileURLToPath(new URL('../', import.meta.url)), ROOT = path.join(SRC, '..');
const BANK = path.join(app.isPackaged ? process.resourcesPath : path.join(ROOT, 'assets'), 'sound', 'GeneralUser-GS.sf2');
const LINKS = { maker: BRAND.makerUrl, claudeKey: 'https://platform.claude.com/settings/keys', openaiKey: 'https://platform.openai.com/api-keys', neural: 'https://github.com/ServeurpersoCom/acestep.cpp', claudeCode: 'https://code.claude.com/docs/en/setup', codex: 'https://learn.chatgpt.com/docs/codex/cli' };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; media-src reel:; connect-src 'none'; base-uri 'none'; form-action 'none'";

app.setName(BRAND.name);
app.commandLine.appendSwitch('disable-component-update'); // Chromium should not phone home from a music app
app.commandLine.appendSwitch('disable-background-networking');
if (process.env.ANOMALODY_PROFILE) app.setPath('userData', process.env.ANOMALODY_PROFILE);
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'reel', privileges: { standard: true, secure: true, stream: true } },
]);
if (!app.requestSingleInstanceLock()) app.quit();

let win = null, session = null;
const tell = (e) => win && !win.isDestroyed() && win.webContents.send('studio', e);

function serve(req) {
  const p = decodeURIComponent(new URL(req.url).pathname);
  const file = path.normalize(path.join(SRC, p));
  if (!file.startsWith(SRC) || !TYPES[path.extname(file)] || !fs.existsSync(file)) return new Response('Not found', { status: 404 });
  return new Response(fs.readFileSync(file), { headers: { 'content-type': TYPES[path.extname(file)], 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' } });
}

async function make(rawBrief) {
  if (session) throw new Error('A set is already being made.');
  const s = settings.load(), brief = sanitizeBrief(rawBrief), ac = new AbortController();
  if (s.engine !== 'neural') brief.vocals = false;
  const me = (session = { stop: () => ac.abort() }), awake = powerSaveBlocker.start('prevent-app-suspension');
  try {
    if (s.engine === 'neural') { const p = await probe(s.neuralUrl); if (!p.ok) throw new Error(`The neural engine is not ready. ${p.reason}`); }
    tell({ type: 'composing', brain: s.brain });
    const who = s.brain.split('-')[0];
    const plan = await compose(brief, s.brain, { apiKey: s.brain.endsWith('-key') ? settings.getKey(who) : null, model: s.models[who] }, ac.signal);
    if (ac.signal.aborted) throw new Error('Stopped');
    tell({ type: 'plan', plan, brief });
    return await new Promise((ok, no) => {
      const w = new Worker(new URL('../studio/conductor.worker.js', import.meta.url), { workerData: { plan, brief, dir: s.folder, format: s.format, engine: s.engine, neuralUrl: s.neuralUrl, bank: BANK, composer: s.brain } });
      me.stop = () => w.postMessage('stop');
      w.on('message', (m) => { if (m.type === 'done') ok({ id: path.basename(m.record.path).replace(/\.[^.]+$/, '') }); else if (m.type === 'failed') no(new Error(m.message)); else tell(m); });
      w.on('error', no); w.on('exit', () => no(new Error('The studio closed unexpectedly.')));
    });
  } finally { session = null; powerSaveBlocker.stop(awake); }
}

// Errors come back as values so the window can show the sentence without Electron's prefix.
const handle = (name, fn) => ipcMain.handle(name, async (e, ...a) => { if (e.senderFrame?.origin !== 'app://studio') return { error: 'Refused' }; try { return { value: await fn(...a) }; } catch (err) { return { error: err.message }; } });
handle('start', () => ({ settings: settings.view(), version: app.getVersion(), library: library.list(settings.load().folder) }));
handle('settings', (p) => { const { folder, ...rest } = p ?? {}; void folder; return settings.patch(rest); });
handle('key', (who, key) => settings.setKey(who, key));
handle('folder', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], defaultPath: settings.load().folder }); return r.canceled ? settings.view() : settings.patch({ folder: r.filePaths[0] }); });
handle('tool', (id) => { if (!Object.hasOwn(TOOLS, id)) throw new Error('Unknown tool'); return toolStatus(id); });
handle('probe', () => probe(settings.load().neuralUrl));
handle('make', make);
handle('stop', () => session?.stop());
handle('library', () => library.list(settings.load().folder));
handle('reveal', (id) => { const f = library.audioPath(settings.load().folder, id); if (f) shell.showItemInFolder(f); });
handle('trash', async (id) => { const d = settings.load().folder, f = library.audioPath(d, id); if (f) { await shell.trashItem(f); await shell.trashItem(path.join(d, id + '.json')); } return library.list(d); });
handle('open', (k) => { if (Object.hasOwn(LINKS, k)) return shell.openExternal(LINKS[k]); });

app.on('web-contents-created', (_e, c) => { c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-navigate', (e) => e.preventDefault()); c.session.setPermissionRequestHandler((_w, _p, cb) => cb(false)); });
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());

app.whenReady().then(() => {
  protocol.handle('app', serve);
  protocol.handle('reel', (req) => { const f = library.audioPath(settings.load().folder, decodeURIComponent(new URL(req.url).pathname.slice(1))); return f ? library.stream(f, req.headers.get('range')) : new Response('Not found', { status: 404 }); });
  if (app.isPackaged) Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1240, height: 860, minWidth: 900, minHeight: 680, show: false, backgroundColor: '#d3ddd8', title: BRAND.name, icon: path.join(SRC, 'renderer', 'icon.png'),
    webPreferences: { preload: path.join(SRC, 'main', 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  win.on('close', (e) => { if (session && dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Keep recording', 'Close and discard'], defaultId: 0, cancelId: 0, message: 'A set is still being recorded.', detail: 'Closing now throws away the unfinished recording.' }) === 0) e.preventDefault(); });
  win.once('ready-to-show', () => win.show());
  win.loadURL('app://studio/renderer/index.html');
});

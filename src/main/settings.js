import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { BRAINS } from '../brains/index.js';
import { DEFAULT_URL } from '../engines/neural.js';
import { BRAND } from '../brand.js';

const file = () => path.join(app.getPath('userData'), 'settings.json');
const defaults = () => ({ brain: 'house', engine: 'house', format: 'mp3', neuralUrl: DEFAULT_URL, models: { claude: '', chatgpt: '' }, folder: path.join(app.getPath('music'), BRAND.name), keys: {} });
const session = {}; // keys held only until the app closes, when the system has nowhere safe to put them
let data;

export function load() {
  if (data) return data;
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { /* first run */ }
  data = { ...defaults(), ...saved, models: { ...defaults().models, ...saved.models }, keys: saved.keys ?? {} };
  return data;
}
function save() { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file() + '.tmp', JSON.stringify(data, null, 1), { mode: 0o600 }); fs.renameSync(file() + '.tmp', file()); }

// On Linux without a keyring Electron would "encrypt" with a hard-coded password. That is not storage.
const vault = () => safeStorage.isEncryptionAvailable() && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');

export function patch(p = {}) {
  const s = load();
  if (BRAINS.includes(p.brain)) s.brain = p.brain;
  if (['house', 'neural'].includes(p.engine)) s.engine = p.engine;
  if (['mp3', 'wav'].includes(p.format)) s.format = p.format;
  if (typeof p.neuralUrl === 'string') s.neuralUrl = p.neuralUrl.trim().slice(0, 200) || DEFAULT_URL;
  for (const w of ['claude', 'chatgpt']) if (typeof p.models?.[w] === 'string') s.models[w] = p.models[w].trim().slice(0, 80);
  if (typeof p.folder === 'string') s.folder = p.folder; // only main calls this, after a folder dialog
  save(); return view();
}
export function setKey(who, key) {
  if (!['claude', 'chatgpt'].includes(who)) return view();
  const s = load(), k = String(key ?? '').trim();
  delete session[who]; delete s.keys[who];
  if (k) { if (vault()) s.keys[who] = safeStorage.encryptString(k).toString('base64'); else session[who] = k; }
  save(); return view();
}
export function getKey(who) {
  if (session[who]) return session[who];
  const k = load().keys[who]; if (!k) return null;
  try { return safeStorage.decryptString(Buffer.from(k, 'base64')); } catch { return null; }
}
/** What the window is allowed to know. Keys never cross over. */
export function view() { const { keys, ...s } = load(); return { ...s, hasKey: { claude: !!(keys.claude || session.claude), chatgpt: !!(keys.chatgpt || session.chatgpt) }, canStoreKeys: vault() }; }

const { contextBridge, ipcRenderer } = require('electron');
const call = (name) => async (...a) => { const r = await ipcRenderer.invoke(name, ...a); if (r.error) throw new Error(r.error); return r.value; };
contextBridge.exposeInMainWorld('studio', {
  ...Object.fromEntries(['start', 'settings', 'key', 'folder', 'tool', 'probe', 'make', 'stop', 'library', 'reveal', 'trash', 'open'].map((n) => [n, call(n)])),
  listen: (fn) => { ipcRenderer.on('studio', (_e, m) => fn(m)); },
});

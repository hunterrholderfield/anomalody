// Draws the app icon with Electron itself, so there is no image tool to install. Run: npx electron scripts/icon.mjs
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 512, height: 512, show: false, frame: false, transparent: true, useContentSize: true, webPreferences: { offscreen: true } });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect x="16" y="16" width="480" height="480" rx="104" fill="#f8fbf6"/><g stroke="#b0cdbe" stroke-width="4"><path d="M16 136H496M16 256H496M16 376H496M136 16V496M256 16V496M376 16V496"/></g><path d="M16 256H112C132 256 134 210 152 210S176 300 196 300 214 92 246 92 276 428 306 428 330 214 350 214 372 256 392 256H496" fill="none" stroke="#c4161c" stroke-width="30" stroke-linejoin="round"/><rect x="16" y="16" width="480" height="480" rx="104" fill="none" stroke="#18212f" stroke-width="16"/></svg>`;
  await w.loadURL('data:text/html,' + encodeURIComponent(`<body style="margin:0;background:transparent">${svg}`));
  await new Promise((r) => setTimeout(r, 400));
  const img = (await w.webContents.capturePage()).resize({ width: 512, height: 512 });
  fs.writeFileSync('build/icon.png', img.toPNG()); fs.writeFileSync('src/renderer/icon.png', img.resize({ width: 256, height: 256 }).toPNG()); app.quit();
});

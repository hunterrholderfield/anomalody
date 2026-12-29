// Opens a built copy of the app, records a one minute set through the window, plays it, and closes it.
// node scripts/smoke.mjs <path to the app> [extra arguments for the app]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [exe, ...extra] = process.argv.slice(2), port = 9333;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'smoke-')), folder = path.join(home, 'Music');
fs.writeFileSync(path.join(home, 'settings.json'), JSON.stringify({ folder }));
const env = { ...process.env, ANOMALODY_PROFILE: home };
delete env.ELECTRON_RUN_AS_NODE;
const app = spawn(exe, [...extra, `--remote-debugging-port=${port}`, '--autoplay-policy=no-user-gesture-required'], { env, stdio: 'inherit' });
app.on('error', (e) => { console.error(e.message); process.exit(1); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, ms) { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`Timed out: ${what}`); await wait(300); } }

let code = 0, ws;
try {
  const page = await until('the window opens', async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page' && t.url.startsWith('app://')), 90000);
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let n = 0; const open = new Map();
  ws.onmessage = (m) => { const r = JSON.parse(m.data); open.get(r.id)?.(r); open.delete(r.id); };
  const run = async (expression) => { const r = await new Promise((ok) => { open.set(++n, ok); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: true } })); }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'Script error'); return r.result?.result?.value; };
  const version = await until('the page is ready', () => run("document.querySelector('#version').textContent"), 30000);
  await run("const m = document.querySelector('#minutes'); m.value = '1'; m.dispatchEvent(new Event('input', { bubbles: true })); m.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('#make').click()");
  await until('the set is recorded', () => run("!document.querySelector('#transport').hidden"), 180000);
  await run("document.querySelector('#play').click()");
  const length = await until('the set plays', () => run("(() => { const a = document.querySelector('audio'); return a.currentTime > 0.5 && a.duration; })()"), 20000);
  if (Math.abs(length - 60) > 0.5) throw new Error(`Expected 60 seconds, got ${length}`);
  const file = fs.readdirSync(folder).find((f) => f.endsWith('.mp3'));
  console.log(`OK: ${version}, "${file}", ${length.toFixed(2)} seconds, ${fs.statSync(path.join(folder, file)).size} bytes`);
  await run('window.close()').catch(() => {});
} catch (e) { console.error(e.message ?? e); code = 1; }
await Promise.race([new Promise((r) => app.on('exit', r)), wait(5000)]);
app.kill();
process.exit(code);

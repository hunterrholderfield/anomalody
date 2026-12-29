// Plan access. This app never shows a Claude or ChatGPT sign-in, and never reads or stores
// their tokens. It runs the official command line tool that the user installed and signed in to.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SYSTEM, brief2prompt, JSON_RULES, parseReply } from './prompt.js';

const win = process.platform === 'win32';
// Leave keys out so usage goes to the plan the user picked, not to an API key set in their shell.
const DROP_ENV = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'OPENAI_API_KEY', 'CODEX_API_KEY'];

export const TOOLS = {
  claude: {
    label: 'Claude Code', bin: 'claude', signIn: 'claude auth login', install: 'npm install -g @anthropic-ai/claude-code',
    status: ['auth', 'status'],
    signedIn: (code, out) => { try { return JSON.parse(out).loggedIn === true; } catch { return code === 0; } },
    // No tools, no MCP servers, nothing saved: it is only being asked to write a score.
    run: () => ['-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--no-session-persistence'],
    read: (out) => { const j = JSON.parse(out.trim().split('\n').pop()); const r = Array.isArray(j) ? j.findLast((x) => x.type === 'result') : j; if (r.is_error) throw new Error(`Claude Code: ${r.result ?? r.subtype}`); return r.result; },
  },
  codex: {
    label: 'Codex', bin: 'codex', signIn: 'codex login', install: 'npm install -g @openai/codex',
    status: ['login', 'status'], signedIn: (code, out) => code === 0 && !/not logged in/i.test(out),
    run: () => ['exec', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '--sandbox', 'read-only', '--color', 'never', '-'],
    read: (out) => out,
  },
};

/** Desktop launchers often start with a short PATH, so look where installers really put things. */
export function searchPath(env = process.env, home = os.homedir()) {
  const extra = win
    ? [path.join(env.APPDATA ?? '', 'npm'), path.join(home, '.local', 'bin'), path.join(env.LOCALAPPDATA ?? '', 'Programs')]
    : [path.join(home, '.local/bin'), path.join(home, '.claude/local'), path.join(home, '.npm-global/bin'), path.join(home, '.bun/bin'), path.join(home, '.volta/bin'), '/usr/local/bin', '/usr/bin', '/snap/bin', '/home/linuxbrew/.linuxbrew/bin'];
  const nvm = path.join(home, '.nvm/versions/node');
  if (!win && fs.existsSync(nvm)) extra.push(...fs.readdirSync(nvm).sort().reverse().map((v) => path.join(nvm, v, 'bin')));
  return [...new Set([...(env.PATH ?? env.Path ?? '').split(path.delimiter), ...extra])].filter((p) => p && path.isAbsolute(p));
}

export function find(bin, dirs = searchPath()) {
  for (const d of dirs) for (const ext of win ? ['.exe', '.cmd'] : ['']) {
    const f = path.join(d, bin + ext);
    try { if (fs.statSync(f).isFile()) { if (!win) fs.accessSync(f, fs.constants.X_OK); return f; } } catch { /* keep looking */ }
  }
  return null;
}

function run(tool, args, input, signal, ms) {
  const file = find(tool.bin);
  if (!file) return Promise.reject(Object.assign(new Error(`${tool.label} is not installed on this computer.`), { missing: true }));
  const env = { ...process.env, PATH: searchPath().join(path.delimiter), NO_COLOR: '1' };
  for (const k of DROP_ENV) delete env[k];
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'compose-')); // an empty folder, so the tool sees none of the user's files
  return new Promise((ok, no) => {
    // npm installs .cmd shims on Windows and those need a shell. Every argument here is a fixed string; the brief travels on stdin.
    const shell = win && file.endsWith('.cmd');
    const p = spawn(shell ? `"${file}"` : file, shell ? args.map((a) => (a === '' ? '""' : a)) : args, { cwd, env, shell, windowsHide: true, detached: !win });
    let out = '', err = '', why = null;
    const kill = (reason) => { why ??= reason; try { win ? spawn('taskkill', ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true }) : process.kill(-p.pid, 'SIGTERM'); } catch { p.kill(); } };
    const timer = setTimeout(() => kill(`${tool.label} took too long to answer.`), ms), onAbort = () => kill('Stopped');
    signal?.addEventListener('abort', onAbort, { once: true });
    p.stdout.setEncoding('utf8').on('data', (d) => (out += d)); p.stderr.setEncoding('utf8').on('data', (d) => (err += d));
    const end = () => { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); fs.rmSync(cwd, { recursive: true, force: true }); };
    p.on('error', (e) => { end(); no(e); });
    p.on('close', (code) => { end(); why ? no(new Error(why)) : ok({ code, out, err }); });
    p.stdin.on('error', () => {}); p.stdin.end(input ?? '');
  });
}

export async function status(id) {
  const t = TOOLS[id], how = { install: t.install, signIn: t.signIn, label: t.label };
  try { const r = await run(t, t.status, '', null, 15000); return { installed: true, signedIn: t.signedIn(r.code, r.out + r.err), ...how }; }
  catch (e) { return { installed: !e.missing, signedIn: false, ...how }; }
}

export async function compose(brief, { tool }, signal) {
  const t = TOOLS[tool];
  const r = await run(t, t.run(), `${SYSTEM}\n\n${brief2prompt(brief)}\n\n${JSON_RULES}`, signal, 15 * 60 * 1000);
  const tail = (r.err || r.out).trim().split('\n').slice(-2).join(' ').slice(0, 300);
  let text;
  try { text = t.read(r.out); } catch (e) { if (r.code === 0 || /^Claude Code:/.test(e.message)) throw /^Claude Code:/.test(e.message) ? e : new Error(`${t.label} answered in a format this app does not understand. Updating ${t.label} usually fixes that.`); }
  if (r.code !== 0) throw new Error(`${t.label} could not compose: ${tail || `exit code ${r.code}`}`);
  return parseReply(text ?? '');
}

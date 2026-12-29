// Client for acestep.cpp's ace-server (MIT), which runs the open ACE-Step 1.5 model locally.
// API reference: https://github.com/ServeurpersoCom/acestep.cpp/blob/master/docs/ARCHITECTURE.md
import { readWav } from '../studio/encode.js';
import { SR, level } from '../music/render.js';
import { isMinorish } from '../music/theory.js';

export const DEFAULT_URL = 'http://127.0.0.1:8085';
const sleep = (ms, signal) => new Promise((ok, no) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); no(new Error('Stopped')); }, { once: true }); });

function base(url) {
  const u = new URL(url || DEFAULT_URL);
  if (!/^https?:$/.test(u.protocol)) throw new Error('The neural engine address must start with http:// or https://');
  return u.origin;
}

export async function probe(url) {
  try {
    const r = await fetch(base(url) + '/props', { signal: AbortSignal.timeout(2500) });
    if (!r.ok) return { ok: false, reason: `It answered with an error (${r.status}).` };
    const p = await r.json();
    const missing = ['lm', 'embedding', 'dit', 'vae'].filter((k) => !p.models?.[k]?.length);
    return missing.length ? { ok: false, reason: `It is running but these models are missing: ${missing.join(', ')}.` } : { ok: true, model: p.models.dit[0] };
  } catch { return { ok: false, reason: 'Nothing is answering at that address.' }; }
}

async function job(root, path, body, signal) {
  const r = await fetch(root + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error(`The neural engine refused the job: ${j.error ?? r.status}`);
  const id = encodeURIComponent(j.id);
  try {
    for (let wait = 400; ; wait = Math.min(3000, wait * 1.3)) {
      await sleep(wait, signal);
      const s = await (await fetch(`${root}/job?id=${id}`, { signal })).json();
      if (s.status === 'done') return await fetch(`${root}/job?id=${id}&result=1`, { signal });
      if (s.status === 'failed' || s.status === 'cancelled') throw new Error(`The neural engine ${s.status} the job. ${s.error ?? ''}`.trim());
    }
  } catch (e) { if (signal?.aborted) fetch(`${root}/job?id=${id}&cancel=1`, { method: 'POST' }).catch(() => {}); throw e; }
}

/** Pull the first audio part out of a multipart/mixed response. */
export function audioPart(buf, type) {
  const b = /boundary="?([^";]+)/.exec(type)?.[1];
  if (!b) return buf;
  const mark = Buffer.from('--' + b);
  for (let p = buf.indexOf(mark); p >= 0;) {
    const next = buf.indexOf(mark, p + mark.length); if (next < 0) break;
    const head = buf.indexOf('\r\n\r\n', p);
    if (head > 0 && head < next && /content-type:\s*audio\//i.test(buf.toString('latin1', p, head))) return buf.subarray(head + 4, next - 2);
    p = next;
  }
  throw new Error('The neural engine sent no audio.');
}

export function toRequest(m, brief) {
  return {
    caption: m.caption, lyrics: brief.vocals ? m.lyrics : '[Instrumental]', bpm: Math.round(m.bpm), duration: Math.min(600, Math.ceil(m.length) + 1),
    keyscale: `${m.key} ${isMinorish(m.mode) ? 'minor' : 'major'}`, timesignature: '4', vocal_language: brief.vocals ? 'en' : 'unknown', seed: (Number(brief.seed) || 1) + m.index, output_format: 'wav16',
  };
}

export async function renderNeural(m, brief, url, signal) {
  const root = base(url);
  const plans = await (await job(root, '/lm', toRequest(m, brief), signal)).json();
  const res = await job(root, '/synth', { ...(Array.isArray(plans) ? plans[0] : plans), output_format: 'wav16' }, signal);
  const wav = readWav(audioPart(Buffer.from(await res.arrayBuffer()), res.headers.get('content-type') ?? ''));
  const n = Math.round(m.length * SR), L = new Float32Array(n), R = new Float32Array(n), k = wav.sr / SR;
  for (let i = 0; i < n; i++) { const p = i * k, j = Math.floor(p), f = p - j; if (j + 1 >= wav.L.length) break; L[i] = wav.L[j] * (1 - f) + wav.L[j + 1] * f; R[i] = wav.R[j] * (1 - f) + wav.R[j + 1] * f; }
  level(L, R, -14.5);
  return { L, R, anomalies: [], bpm: m.bpm };
}

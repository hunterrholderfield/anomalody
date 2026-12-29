// Runs a whole set: renders movements in parallel, joins them in order, streams the result to disk.
import { Worker } from 'node:worker_threads';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SR } from '../music/render.js';
import { schedule, CROSSFADE } from '../music/arrange.js';
import { WavWriter, Mp3Writer } from './encode.js';
import { renderNeural } from '../engines/neural.js';
import { BRAND } from '../brand.js';

export const PEAKS = 1600;
export const safeName = (s) => (s.normalize('NFKD').replace(/[^\w .&'-]+/g, '').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 70) || 'Untitled set').replace(/^(con|prn|aux|nul|com\d|lpt\d)$/i, '$1 set');

function freshPath(dir, name, ext) {
  for (let i = 1; ; i++) { const f = path.join(dir, `${name}${i > 1 ? ` ${i}` : ''}`); if (!fs.existsSync(f + ext) && !fs.existsSync(f + '.json')) return f; }
}

export async function runSession({ plan, brief, dir, format = 'mp3', engine = 'house', neuralUrl, bank, composer = 'house', workers = Math.max(1, Math.min(4, os.cpus().length - 1)) }, emit = () => {}, signal) {
  fs.mkdirSync(dir, { recursive: true });
  const movements = schedule(plan, brief), total = Math.round(brief.minutes * 60 * SR), xf = Math.round(CROSSFADE * SR);
  const ext = format === 'wav' ? '.wav' : '.mp3', stem = freshPath(dir, safeName(plan.title), ext), file = stem + ext, part = file + '.part';
  const out = format === 'wav' ? new WavWriter(part, SR) : await Mp3Writer.open(part, SR, { TIT2: plan.title, TPE1: BRAND.name, TENC: `${BRAND.name} by ${BRAND.maker}` });
  const peaks = new Float32Array(PEAKS), anomalies = [], n = movements.length;
  let written = 0, tail = null, next = 0, asked = 0;
  const ready = new Map(), pool = [], idle = [];

  const push = (l, r) => {
    const room = total - written; if (l.length > room) { l = l.subarray(0, room); r = r.subarray(0, room); }
    const fadeOut = Math.min(total * 0.1, 7 * SR);
    for (let i = 0; i < l.length; i++) {
      const at = written + i, g = Math.min(1, at / 2400, (total - at) / fadeOut);
      if (g < 1) { l[i] *= g * g; r[i] *= g * g; }
      const b = Math.min(PEAKS - 1, Math.floor((at / total) * PEAKS)), v = Math.abs(l[i]); if (v > peaks[b]) peaks[b] = v;
    }
    const from = Math.floor((written / total) * PEAKS); out.write(l, r); written += l.length;
    emit({ type: 'ink', from, peaks: Array.from(peaks.subarray(from, Math.ceil((written / total) * PEAKS))), done: written / total });
  };
  const join = (m, { L, R, anomalies: a, bpm }) => {
    const last = m.index === n - 1;
    if (tail) for (let i = 0; i < xf; i++) { const x = (i / xf) * (Math.PI / 2), c = Math.cos(x), s = Math.sin(x); L[i] = L[i] * s + tail.L[i] * c; R[i] = R[i] * s + tail.R[i] * c; }
    const body = last ? L.length : L.length - xf;
    if (last && written + body < total) { const pad = total - written; const l = new Float32Array(pad), r = new Float32Array(pad); l.set(L); r.set(R); L = l; R = r; push(L, R); } else push(L.subarray(0, body), R.subarray(0, body));
    tail = last ? null : { L: L.slice(body), R: R.slice(body) };
    const marks = a.map((x) => ({ t: m.start + x.t, label: x.label })); anomalies.push(...marks);
    emit({ type: 'movement', index: m.index, anomalies: marks, bpm });
  };

  try {
    await new Promise((resolve, reject) => {
      const settle = (i, res) => {
        ready.set(i, res);
        while (ready.has(next)) { const r = ready.get(next); ready.delete(next); join(movements[next], r); next++; }
        next === n ? resolve() : feed();
      };
      const stop = () => reject(new Error('Stopped'));
      if (signal?.aborted) return stop();
      signal?.addEventListener('abort', stop, { once: true });
      // Never render far ahead of the mixdown: finished audio waiting its turn is what uses memory.
      const feed = () => { while (idle.length && asked < n && asked < next + pool.length + 1) { const w = idle.shift(); w.postMessage({ movement: movements[asked++], brief }); } };
      if (engine === 'neural') {
        (async () => { for (const m of movements) { emit({ type: 'playing', index: m.index, progress: 0 }); const r = await renderNeural(m, brief, neuralUrl, signal); try { settle(m.index, r); } catch (e) { return reject(e); } } })().catch(reject);
        return;
      }
      for (let i = 0; i < Math.min(workers, n); i++) {
        const w = new Worker(fileURLToPath(new URL('./player.worker.js', import.meta.url)), { workerData: { bank } });
        w.on('error', reject);
        w.on('message', (msg) => {
          if (msg.error) return reject(new Error(msg.error));
          if (msg.progress !== undefined) return emit({ type: 'playing', index: msg.index, progress: msg.progress });
          idle.push(w); try { settle(msg.index, msg); } catch (e) { reject(e); }
        });
        pool.push(w); idle.push(w);
      }
      feed();
    });
    out.close();
  } catch (e) { out.abort(); fs.rmSync(part, { force: true }); throw e; } finally { await Promise.all(pool.map((w) => w.terminate())); }

  fs.renameSync(part, file);
  const record = {
    app: BRAND.name, version: 1, title: plan.title, concept: plan.concept, file: path.basename(file), created: new Date().toISOString(), composer, engine, brief,
    seconds: brief.minutes * 60, plan, anomalies, peaks: Array.from(peaks, (v) => +v.toFixed(3)),
    movements: movements.map(({ title, note, genre, graft, bpm, key, mode, start, length }) => ({ title, note, genre, graft, bpm, key, mode, start, length })),
  };
  fs.writeFileSync(stem + '.json', JSON.stringify(record, null, 1));
  return { ...record, path: file };
}

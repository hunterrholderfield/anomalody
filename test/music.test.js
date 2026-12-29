import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GENRES, GENRE_IDS } from '../src/music/genres.js';
import { INSTRUMENTS, BASSES, KITS } from '../src/music/instruments.js';
import { LOUDNESS } from '../src/music/loudness.js';
import { MODES, keyIndex, chord, mod } from '../src/music/theory.js';
import { sanitizeBrief, sanitizePlan, housePlan, movementCount, paceToBpm } from '../src/music/plan.js';
import { schedule, arrange, CH, CROSSFADE } from '../src/music/arrange.js';
import { openStage, render, SR } from '../src/music/render.js';
import { runSession, safeName } from '../src/studio/session.js';
import { WavWriter, readWav } from '../src/studio/encode.js';

const bank = new URL('../assets/sound/GeneralUser-GS.sf2', import.meta.url);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anomalody-test-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('every genre only names instruments, basses and kits that exist and are calibrated', () => {
  for (const [id, g] of Object.entries(GENRES)) {
    for (const i of [...g.comp, ...g.pad, ...g.lead, ...g.color]) { assert.ok(INSTRUMENTS[i], `${id}: ${i}`); assert.ok(LOUDNESS.instruments[i], i); }
    assert.ok(g.bass in BASSES, id); assert.ok(g.kit in KITS, id);
    for (const d of g.drums) for (const [lane, p] of Object.entries(d)) if (lane !== 'roll') assert.equal(p.length, 16, `${id} ${lane}`);
  }
});

test('roman numerals', () => {
  assert.deepEqual(chord('V', 0, 'major'), { symbol: 'V', root: 7, tones: [0, 4, 7] });
  assert.equal(chord('bVII', 0, 'major').root, 10);
  assert.equal(chord('bVI', 0, 'minor').root, chord('VI', 0, 'minor').root);
  assert.deepEqual(chord('I', 0, 'major', 7).tones, [0, 4, 7, 11]);
  assert.deepEqual(chord('V', 0, 'major', 7).tones, [0, 4, 7, 10]);
  assert.deepEqual(chord('ii', 0, 'major', 7).tones, [0, 3, 7, 10]);
  assert.deepEqual(chord('ii', 0, 'minor').tones, [0, 3, 6]);
});

test('movements add up to exactly the requested time', () => {
  for (const minutes of [1, 7, 10, 30, 60, 180]) {
    const b = sanitizeBrief({ minutes, genres: ['rock'], seed: 's' }), s = schedule(housePlan(b), b), last = s.at(-1);
    assert.equal(s.length, movementCount(minutes)); assert.ok(Math.abs(last.start + last.length - minutes * 60) < 1e-6);
    for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i - 1].start + s[i - 1].length - CROSSFADE - s[i].start) < 1e-6);
  }
});

test('with anomaly at zero the melody stays in key and nothing goes wrong on purpose', () => {
  for (const g of GENRE_IDS) for (const seed of ['a', 'b', 'c']) {
    const b = sanitizeBrief({ minutes: 3, genres: [g], anomaly: 0, seed }), m = schedule(housePlan(b), b)[0], s = arrange(m, b);
    const allowed = new Set(MODES[m.mode].map((x) => (x + keyIndex(m.key)) % 12));
    for (const c of [...m.progressionA, ...m.progressionB]) { const k = chord(c, keyIndex(m.key), m.mode); k.tones.forEach((t) => allowed.add(mod(k.root + t, 12))); }
    const tune = s.events.filter((e) => e.on && e.ch === CH.lead); assert.ok(tune.length > 8, `${g} has a melody`);
    assert.deepEqual(tune.filter((e) => !allowed.has(e.n % 12)), [], g); assert.equal(s.anomalies.length, 0); assert.equal(s.fx.filter((f) => f.kind !== 'riser').length, 0);
    assert.ok(s.events.every((e) => e.t >= 0 && e.t <= m.length && e.n >= 0 && e.n < 128));
  }
});

test('anomaly level changes how many surprises there are; pace changes tempo', () => {
  const n = (anomaly) => { const b = sanitizeBrief({ minutes: 10, genres: ['jazz'], anomaly, seed: 'z' }); return schedule(housePlan(b), b).reduce((a, m) => a + arrange(m, b).anomalies.length, 0); };
  assert.ok(n(1) > n(0.3) && n(0.3) > 0);
  for (const g of GENRE_IDS) assert.ok(paceToBpm(g, 0) < paceToBpm(g, 0.5) && paceToBpm(g, 0.5) < paceToBpm(g, 1));
});

test('hostile or sloppy plans are repaired, never trusted', () => {
  const b = sanitizeBrief({ minutes: 10, genres: ['lofi'], seed: 'q' });
  const p = sanitizePlan({ title: '../../etc/passwd', movements: [{ title: 5, genre: 'polka', bpm: 9e9, key: 'H', mode: 'x', comp: '__proto__', lead: 'constructor', progressionA: ['rm -rf', 'I'], motif: [{ degree: NaN, beats: -4 }], energy: 'loud' }, null] }, b);
  assert.equal(p.movements.length, movementCount(10)); const m = p.movements[0];
  assert.equal(m.genre, 'lofi'); assert.ok(m.bpm <= GENRES.lofi.bpm[2]); assert.ok(Object.hasOwn(INSTRUMENTS, m.comp) && Object.hasOwn(INSTRUMENTS, m.lead)); assert.ok(m.motif.length > 1); assert.equal(m.lyrics, '');
  assert.doesNotMatch(safeName(p.title), /[\\/]/); assert.equal(safeName('CON'), 'CON set'); assert.equal(safeName('...'), 'Untitled set');
  assert.throws(() => sanitizePlan({}, b), /no movements/);
  assert.equal(sanitizeBrief({ minutes: 'x', genres: 'rock', arc: [1] }).minutes, 10);
});

test('every genre renders clean audio, and one synth can be reused', async () => {
  const stage = await openStage(fs.readFileSync(bank));
  for (const g of GENRE_IDS) {
    const b = sanitizeBrief({ minutes: 1, genres: [g], anomaly: 1, seed: 'r', arc: [0.8, 0.8] }), m = { ...schedule(housePlan(b), b)[0], length: 14 }, { L, R } = render(arrange(m, b), 14, 'r', stage);
    let peak = 0, sum = 0; for (let i = 0; i < L.length; i++) { assert.ok(Number.isFinite(L[i]) && Number.isFinite(R[i])); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sum += L[i] ** 2; }
    assert.equal(L.length, 14 * SR); assert.ok(peak > 0.1 && peak <= 0.8901, `${g} peak ${peak}`); assert.ok(Math.sqrt(sum / L.length) > 0.01, g);
  }
});

test('a session writes a file of exactly the right length, and stopping leaves nothing behind', async () => {
  const b = sanitizeBrief({ minutes: 1, genres: ['house'], seed: 'w' }), plan = housePlan(b), dir = path.join(tmp, 'a');
  const r = await runSession({ plan, brief: b, dir, format: 'wav', bank: fileURLToPath(bank), workers: 1 });
  assert.equal(readWav(fs.readFileSync(r.path)).L.length, 60 * SR); assert.equal(JSON.parse(fs.readFileSync(r.path.replace('.wav', '.json'))).title, plan.title);
  const ac = new AbortController(), d2 = path.join(tmp, 'b'); setTimeout(() => ac.abort(), 300);
  await assert.rejects(runSession({ plan, brief: b, dir: d2, bank: fileURLToPath(bank), workers: 1 }, undefined, ac.signal), /Stopped/); assert.deepEqual(fs.readdirSync(d2), []);
});

test('neural engine: follows the documented ace-server job API', async () => {
  const wav = path.join(tmp, 'n.wav'), w = new WavWriter(wav, 48000), n = 48000 * 61, tone = Float32Array.from({ length: n }, (_, i) => Math.sin(i / 20) * 0.3); w.write(tone, tone); w.close();
  const calls = [], s = http.createServer((q, r) => {
    let body = ''; q.on('data', (d) => (body += d)); q.on('end', () => {
      calls.push([q.method, q.url, body && JSON.parse(body)]); const json = (o) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
      if (q.url === '/lm') return json({ id: '1' }); if (q.url === '/synth') return json({ id: '2' });
      if (q.url === '/job?id=1&result=1') return json([{ ...calls.find((c) => c[1] === '/lm')[2], audio_codes: '1,2' }]);
      if (q.url === '/job?id=2&result=1') { r.writeHead(200, { 'content-type': 'multipart/mixed; boundary=xx' }); r.write('--xx\r\nContent-Type: audio/wav\r\n\r\n'); r.write(fs.readFileSync(wav)); return r.end('\r\n--xx\r\nContent-Type: application/octet-stream\r\n\r\nabc\r\n--xx--\r\n'); }
      json({ status: 'done' });
    });
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  try {
    const b = sanitizeBrief({ minutes: 1, genres: ['rap'], seed: '5', vocals: true }), plan = housePlan(b); plan.movements[0].lyrics = '[verse]\nhello';
    const r = await runSession({ plan, brief: b, dir: path.join(tmp, 'n'), engine: 'neural', neuralUrl: `http://127.0.0.1:${s.address().port}` });
    assert.equal(r.seconds, 60); assert.ok(r.peaks.some((p) => p > 0.1)); assert.equal(calls[0][2].lyrics, '[verse]\nhello'); assert.equal(calls.find((c) => c[1] === '/synth')[2].audio_codes, '1,2');
  } finally { s.close(); s.closeAllConnections(); }
});

// Timed notes -> stereo audio for one movement.
import { SpessaSynthProcessor, SoundBankLoader } from 'spessasynth_core';
import { INSTRUMENTS, BASSES, KITS } from './instruments.js';
import { LOUDNESS } from './loudness.js';
import { CH, CROSSFADE } from './arrange.js';
import { Biquad, Reverb, PingPong, Wow, Limiter } from './dsp.js';
import { rng } from './rng.js';

export const SR = 48000;
const N = 128, STEMS = [CH.bass, CH.comp, CH.pad, CH.lead, CH.color, CH.guest, CH.drums];
// Per stem: level, high-pass Hz, reverb send, delay send, how hard the kick ducks it
const STRIP = {
  [CH.bass]: { g: 1.05, hp: 32, rv: 0, dl: 0, dk: 0.7 }, [CH.comp]: { g: 1.25, hp: 130, rv: 0.6, dl: 0, dk: 0.8 },
  [CH.pad]: { g: 0.8, hp: 180, rv: 1, dl: 0, dk: 1 }, [CH.lead]: { g: 1.4, hp: 180, rv: 0.9, dl: 1, dk: 0.25 },
  [CH.color]: { g: 0.95, hp: 220, rv: 0.9, dl: 0.6, dk: 0.6 }, [CH.guest]: { g: 1.1, hp: 180, rv: 1, dl: 1, dk: 0.2 },
  [CH.drums]: { g: 1.35, hp: 0, rv: 0.22, dl: 0, dk: 0 },
};

/** Load the sound bank once and reuse it. Destroying a synth would take its bank down with it. */
export async function openStage(file) {
  const synth = new SpessaSynthProcessor(SR, { effectsEnabled: false, eventsEnabled: false });
  synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)), 'main');
  await synth.ready;
  return synth;
}

export function render(score, length, seed, synth, onProgress = () => {}, meters = null) {
  const total = Math.round(length * SR), L = new Float32Array(total), R = new Float32Array(total);
  synth.stopAll(true); synth.reset();
  const { programs, mix } = score, r = rng('render' + seed);
  const STEMGAIN = { [CH.drums]: LOUDNESS.kits[score.kit] * (mix.drums ?? 1) };
  const patch = (ch, b, p, pan, vol = 1) => { synth.controllerChange(ch, 0, b); synth.programChange(ch, p); synth.controllerChange(ch, 10, pan); synth.controllerChange(ch, 7, 100); STEMGAIN[ch] = vol; };
  if (BASSES[score.bass]) patch(CH.bass, ...BASSES[score.bass], 64, LOUDNESS.basses[score.bass]);
  for (const [k, pan] of [['comp', 44], ['pad', 64], ['lead', 70], ['color', 92], ['guest', 40]]) if (programs[k]) { const [b, p, , g] = INSTRUMENTS[programs[k]]; patch(CH[k], b, p, pan, g * LOUDNESS.instruments[programs[k]]); }
  synth.programChange(CH.drums, KITS[score.kit]);

  const outs = Array.from({ length: 16 }, () => [new Float32Array(N), new Float32Array(N)]);
  const trash = [new Float32Array(N), new Float32Array(N)];
  const strips = STEMS.map((ch) => ({ ch, o: outs[ch], ...STRIP[ch], g: STRIP[ch].g * (STEMGAIN[ch] ?? 1), f: STRIP[ch].hp ? new Biquad('hp', STRIP[ch].hp, SR) : null }));
  const wide = mix.width ? { b: new Float32Array(2048), i: 0, d: Math.round(SR * 0.013) } : null;
  const rv = [new Float32Array(N), new Float32Array(N)], dl = [new Float32Array(N), new Float32Array(N)], bus = [new Float32Array(N), new Float32Array(N)];
  const reverb = new Reverb(SR, mix.reverb > 0.4 ? 0.93 : 0.82, 0.3), delay = new PingPong(SR, (score.bar / 16) * 3, mix.delay ? 0.5 : 0.34);
  const wow = mix.wow ? new Wow(SR) : null, lp = mix.lowpass ? new Biquad('lp', mix.lowpass, SR, 0.6) : null;
  const low = new Biquad('ls', 90, SR, 0.7, 1.5), air = new Biquad('hs', 7500, SR, 0.7, mix.lowpass ? 0 : 3.5);
  const drive = 1 + (mix.drive ?? 0) * 1.6, comp = 1 / Math.tanh(drive * 0.8) * 0.8;

  // Synthesised voices the sound bank cannot do well: the 808 and a modern kick.
  const live = [];
  const cues = [
    ...score.subs.map((s) => ({ ...s, kind: 'sub' })), ...(mix.kickLayer ? score.kicks.map((s) => ({ ...s, kind: 'kick', dur: 0.32 })) : []),
    ...score.fx.filter((f) => f.kind === 'riser'),
  ].sort((a, b) => a.t - b.t);
  const subMono = new Float32Array(N);
  let ci = 0, ei = 0, ki = 0, duckT = 9, pop = 0, popV = 0, hiss = 0, prevSub = null, hp = 0;
  const ev = score.events, duckAmt = mix.duck ?? 0.12;

  for (let pos = 0; pos < total; pos += N) {
    const n = Math.min(N, total - pos), tEnd = (pos + n) / SR;
    while (ei < ev.length && ev[ei].t < tEnd) { const e = ev[ei++]; e.on ? synth.noteOn(e.ch, e.n, e.v) : synth.noteOff(e.ch, e.n); }
    for (const [a, b] of outs) { a.fill(0); b.fill(0); }
    trash[0].fill(0); trash[1].fill(0);
    synth.process(trash[0], trash[1], 0, N, outs);
    for (const b of [...rv, ...dl, ...bus, subMono]) b.fill(0);

    while (ci < cues.length && cues[ci].t < tEnd) {
      const c = cues[ci++];
      if (c.kind === 'sub') { for (const v of live) if (v.kind === 'sub') v.off = Math.min(v.off, c.t); live.push({ ...c, ph: 0, off: c.t + c.dur, from: prevSub ?? c.n, f: 0 }); prevSub = c.n; }
      else live.push({ ...c, ph: 0, z: 0 });
    }
    for (let q = live.length - 1; q >= 0; q--) {
      const v = live[q]; let done = false;
      for (let i = 0; i < n; i++) {
        const t = (pos + i) / SR - v.t; if (t < 0) continue;
        if (v.kind === 'kick') {
          if (t > v.dur) { done = true; break; }
          v.ph += (46 + 150 * Math.exp(-t * 42)) / SR;
          subMono[i] += Math.tanh(1.7 * Math.sin(2 * Math.PI * v.ph)) * Math.exp(-t * 11) * v.v * mix.kickLayer * 0.42 * Math.min(1, (v.dur - t) * 40);
        } else if (v.kind === 'sub') {
          const rel = (pos + i) / SR - v.off; if (rel > 0.06) { done = true; break; }
          const glide = v.from + (v.n - v.from) * Math.min(1, t / 0.07), f = 440 * 2 ** ((glide - 69) / 12) * (1 + 1.6 * Math.exp(-t * 60));
          v.ph += f / SR;
          subMono[i] += Math.tanh(2.1 * Math.sin(2 * Math.PI * v.ph)) * Math.min(1, t * 400) * Math.exp(-t * 0.9) * (rel > 0 ? 1 - rel / 0.06 : 1) * v.v * 0.21;
        } else {
          if (t > v.dur) { done = true; break; }
          const x = t / v.dur, w = r() * 2 - 1; v.z += (w - v.z) * (0.02 + 0.5 * x * x);
          const s = (w - v.z) * x * x * 0.05 * v.gain; bus[0][i] += s; rv[0][i] += s; rv[1][i] -= s; bus[1][i] += s * 0.8;
        }
      }
      if (done) live.splice(q, 1);
    }

    for (const s of strips) {
      const [a, b] = s.o; s.f?.run(a, b, N);
      if (wide && s.ch === CH.comp) for (let i = 0; i < n; i++) { wide.b[wide.i] = b[i]; const late = wide.b[(wide.i - wide.d + 2048) % 2048]; wide.i = (wide.i + 1) % 2048; const m = a[i] + b[i]; a[i] = m * 0.62; b[i] = late * 1.24; }
    }
    for (let i = 0; i < n; i++) {
      const t = (pos + i) / SR;
      while (ki < score.kicks.length && score.kicks[ki].t <= t) { duckT = 0; ki++; }
      const duck = duckAmt * Math.exp(-duckT * 9) * Math.min(1, duckT * 250); duckT += 1 / SR;
      for (const s of strips) {
        const g = s.g * (1 - duck * s.dk), a = s.o[0][i] * g, b = s.o[1][i] * g;
        if (meters) meters[s.ch] = (meters[s.ch] ?? 0) + a * a + b * b;
        bus[0][i] += a; bus[1][i] += b; rv[0][i] += a * s.rv; rv[1][i] += b * s.rv; dl[0][i] += a * s.dl; dl[1][i] += b * s.dl;
      }
      bus[0][i] += subMono[i]; bus[1][i] += subMono[i];
      if (meters) meters.sub = (meters.sub ?? 0) + 2 * subMono[i] ** 2;
    }
    delay.run(dl[0], dl[1], n);
    const dg = 0.16 * (mix.delay ?? 1);
    for (let i = 0; i < n; i++) { rv[0][i] += dl[0][i] * dg; rv[1][i] += dl[1][i] * dg; }
    reverb.run(rv[0], rv[1], n);
    for (let i = 0; i < n; i++) {
      let a = bus[0][i] + dl[0][i] * dg + rv[0][i] * mix.reverb * 2.4, b = bus[1][i] + dl[1][i] * dg + rv[1][i] * mix.reverb * 2.4;
      a = Math.tanh(a * drive) * comp; b = Math.tanh(b * drive) * comp;
      bus[0][i] = a; bus[1][i] = b;
    }
    wow?.run(bus[0], bus[1], n);
    if (mix.crackle) for (let i = 0; i < n; i++) {
      if (r() < 0.00012 * mix.crackle) { pop = 1; popV = (r() - 0.5) * 0.16 * mix.crackle; }
      const w = r() * 2 - 1; hiss += (w - hiss) * 0.3; hp += (hiss - hp) * 0.05;
      const c = popV * pop + (hiss - hp) * 0.0035 * mix.crackle; pop *= 0.86; bus[0][i] += c; bus[1][i] += c * 0.8;
    }
    lp?.run(bus[0], bus[1], n); low.run(bus[0], bus[1], n); air.run(bus[0], bus[1], n);
    L.set(n === N ? bus[0] : bus[0].subarray(0, n), pos); R.set(n === N ? bus[1] : bus[1].subarray(0, n), pos);
    if (pos % (N * 1024) === 0) onProgress(pos / total);
  }
  synth.stopAll(true);
  tapeTricks(L, R, score.fx);
  level(L, R, (mix.reverb > 0.4 ? -17.5 : mix.lowpass || score.kit === 'jazz' ? -16.5 : -14.5) + Math.min(0, (score.energy - 0.7) * 9));
  return { L, R };
}

/** Edits made to the finished recording, the way you would with a razor blade. */
export function tapeTricks(L, R, fx) {
  for (const f of fx) {
    const a = Math.round(f.t * SR), n = Math.min(Math.round((f.dur ?? 0) * SR), L.length - a);
    if (n < 64 || a < 0) continue;
    for (const x of [L, R]) {
      const src = x.slice(a, a + n), edge = 160;
      if (f.kind === 'stutter') { const w = Math.max(400, Math.round(f.slice * SR)); for (let i = 0; i < n; i++) { const k = i % w, e = Math.min(1, k / edge, (w - k) / edge); x[a + i] = src[k] * e; } }
      else if (f.kind === 'hush') for (let i = 0; i < n; i++) x[a + i] *= i < n - edge ? Math.max(0, 1 - i / 900) : 0;
      else if (f.kind === 'reverse') for (let i = 0; i < n; i++) x[a + i] = src[n - 1 - i] * Math.min(1, i / edge, (n - i) / edge);
      else if (f.kind === 'dive') { let p = 0; for (let i = 0; i < n; i++) { const j = Math.floor(p), q = p - j; x[a + i] = ((src[j] ?? 0) * (1 - q) + (src[j + 1] ?? 0) * q) * Math.min(1, i / edge + 0.5, (n - i) / 2000); p += Math.max(0.12, 1 - (i / n) ** 1.6); } }
    }
  }
}

/** Match loud passages to a target level so neighbouring movements sit together. */
export function level(L, R, targetDb) {
  const w = Math.round(SR * 0.4), e = [];
  for (let i = 0; i + w <= L.length; i += w) { let s = 0; for (let k = i; k < i + w; k += 2) s += L[k] * L[k] + R[k] * R[k]; e.push(s / w); }
  if (!e.length) return;
  e.sort((a, b) => a - b);
  const loud = Math.sqrt(e[Math.floor(e.length * 0.85)]), g = loud > 1e-5 ? Math.min(12, 10 ** (targetDb / 20) / loud) : 1;
  for (let i = 0; i < L.length; i++) { L[i] *= g; R[i] *= g; }
  new Limiter(SR).run(L, R);
}
export { CROSSFADE };

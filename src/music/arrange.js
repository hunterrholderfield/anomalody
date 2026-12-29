// Plan -> timed notes. One call arranges one movement.
import { GENRES } from './genres.js';
import { INSTRUMENTS } from './instruments.js';
import { chord, voice, degreeToMidi, snapToChord, keyIndex, mod, isMinorish } from './theory.js';
import { arcAt } from './plan.js';
import { rng } from './rng.js';

export const CROSSFADE = 6; // seconds shared by neighbouring movements
export const CH = { bass: 0, comp: 1, pad: 2, lead: 3, color: 4, guest: 5, drums: 9 };
const DRUM = { kick: 36, rim: 37, snare: 38, clap: 39, hat: 42, pedal: 44, open: 46, tom: 45, crash: 49, ride: 51, tamb: 54, cow: 56, conga: 63, shaker: 70 };
const HIT = { X: 1, x: 0.76, '-': 0.36, 1: 0.76 };

/** Split the set into movements whose lengths add up to exactly the requested time. */
export function schedule(plan, brief) {
  const total = brief.minutes * 60, n = plan.movements.length;
  const weight = plan.movements.reduce((a, m) => a + m.weight, 0);
  const pool = total + CROSSFADE * (n - 1);
  let t = 0;
  return plan.movements.map((m, index) => {
    const length = (pool * m.weight) / weight;
    const start = t;
    t += length - CROSSFADE;
    return { ...m, index, start, length };
  });
}

function sections(bars, r) {
  const intro = bars >= 40 ? 8 : bars >= 16 ? 4 : 2, outro = intro;
  let left = bars - intro - outro;
  const out = [{ kind: 'intro', bars: intro }];
  const cycle = ['A', 'B', 'A', 'break', 'B', 'A', 'solo', 'break', 'B'];
  for (let i = 0; left > 0; i++) {
    const kind = cycle[i % cycle.length];
    const len = Math.min(left, kind === 'A' && bars > 90 ? 16 : left < 12 ? left : 8);
    out.push({ kind, bars: len }); left -= len;
  }
  out.push({ kind: 'outro', bars: outro });
  let b = 0;
  for (const s of out) { s.bar = b; b += s.bars; }
  return out;
}

export function arrange(m, brief) {
  const r = rng(`${brief.seed}/${m.index}`);
  const G = GENRES[m.genre], H = m.graft !== 'none' ? GENRES[m.graft] : G; // H lends harmony instruments, G keeps the beat
  // Fit a whole number of bars, then nudge the tempo so the last bar lands on time.
  let bars = Math.max(4, Math.round((m.length * m.bpm) / 240));
  if (bars > 12) bars = Math.round(bars / 4) * 4;
  const bpm = (bars * 240) / m.length, spb = 60 / bpm, bar = spb * 4, step = bar / 16;
  let tonic = keyIndex(m.key);
  const ev = [], kicks = [], subs = [], fx = [], anomalies = [];
  const secs = sections(bars, r);
  const programs = {
    comp: m.comp, pad: H.pad.length ? r.pick(H.pad) : G.pad[0] ?? null, lead: m.lead, color: m.color,
    guest: r.pick(Object.keys(INSTRUMENTS).filter((i) => !G.lead.includes(i) && !H.lead.includes(i) && INSTRUMENTS[i][2] >= 60)),
  };
  const swing = (s) => (G.swing8 ? (s % 4 === 2 ? G.swing * step * 2 : s % 2 ? G.swing * step : 0) : s % 2 ? G.swing * step : 0);
  const human = () => r.gauss() * 0.005;
  const note = (ch, t, dur, n, vel) => {
    if (t < 0) t = 0;
    if (t >= m.length || dur <= 0) return;
    ev.push({ t, on: true, ch, n: Math.round(n), v: Math.max(1, Math.min(127, Math.round(vel))) });
    ev.push({ t: Math.min(m.length, t + dur), on: false, ch, n: Math.round(n) });
  };
  const inst = (id, n) => { const c = INSTRUMENTS[id][2]; while (n > c + 13) n -= 12; while (n < c - 13) n += 12; return n; };

  // Anomalies: the deliberate wrong turns. Roughly one a minute at full strength.
  const mishaps = [];
  if (brief.anomaly > 0.01) {
    const count = Math.max(brief.anomaly > 0.12 && m.length > 45 ? 1 : 0, Math.round((m.length / 60) * brief.anomaly * r.range(0.7, 1.3)));
    const kinds = ['guest', 'borrowed', 'stutter', 'hush', 'lift', 'halftime', 'reverse', 'dive'];
    const spots = secs.filter((s) => s.kind !== 'intro' && s.kind !== 'outro' && s.bars >= 4);
    let bag = [];
    for (let i = 0; i < count && spots.length; i++) {
      if (!bag.length) bag = [...kinds].sort(() => r() - 0.5);
      const s = r.pick(spots);
      const at = s.bar + r.int(1, s.bars - 1);
      if (mishaps.some((x) => Math.abs(x.bar - at) < 3)) continue;
      mishaps.push({ kind: bag.pop(), bar: at, sec: s });
    }
    mishaps.sort((a, b) => a.bar - b.bar);
  }
  const say = (id) => INSTRUMENTS[id][4];
  const log = (b, beat, label) => anomalies.push({ t: b * bar + beat * spb, label });
  const has = (kind, b) => mishaps.find((x) => x.kind === kind && x.bar === b);

  const layback = G.layback ?? 0;
  const motifLen = m.motif.reduce((a, n) => a + n.beats, 0);
  const centre = 60;
  let hands = null, prevLead = null, half = 0, guestUntil = -1;

  for (const s of secs) {
    const pos = (m.start + (s.bar + s.bars / 2) * bar) / (brief.minutes * 60);
    const bias = { intro: -0.3, A: 0, B: 0.14, break: -0.28, solo: 0.05, outro: -0.34 }[s.kind];
    const e = Math.min(1, Math.max(0, (arcAt(brief.arc, pos) + m.energy) / 2 + bias));
    s.energy = e;
    const gain = 0.72 + e * 0.38;
    const prog = s.kind === 'B' || s.kind === 'solo' ? m.progressionB : m.progressionA;
    const level = e < 0.3 ? 0 : e < 0.66 ? 1 : 2;
    const drums = s.kind === 'break' && !G.swing8 ? {} : G.drums[s.kind === 'intro' || s.kind === 'outro' ? 0 : Math.max(level, G.sparse ? 0 : 1) - (level === 0 && e < 0.12 ? 1 : 0)];
    const play = {
      bass: s.kind !== 'intro' || e > 0.35 || G.swing8, comp: true, pad: !!programs.pad && (e < 0.75 || s.kind === 'B' || s.kind === 'break' || G.sparse),
      lead: s.kind === 'A' || s.kind === 'B' || s.kind === 'solo' || (s.kind === 'break' && r.chance(0.4)),
      color: e > 0.5 || s.kind === 'break' || s.kind === 'intro' || (s.kind === 'B' && e > 0.35),
    };
    if (e > 0.5 && (s.kind === 'A' || s.kind === 'B') && !G.sparse) note(CH.drums, s.bar * bar, 1, DRUM.crash, 88 * gain);
    if (G.mix.riser && s.kind === 'break') fx.push({ kind: 'riser', t: (s.bar + s.bars - Math.min(4, s.bars)) * bar, dur: Math.min(4, s.bars) * bar, gain: 0.5 + e / 2 });

    for (let i = 0; i < s.bars; i++) {
      const b = s.bar + i, t0 = b * bar, last = i === s.bars - 1;
      if (has('lift', b)) { const up = r.pick([1, 2, 2, 3]); tonic = (tonic + up) % 12; log(b, 0, `Everything stepped up ${up === 1 ? 'a half step' : up === 2 ? 'a whole step' : 'a minor third'}`); }
      if (has('halftime', b) && drums.kick) { half = 4; log(b, 0, 'The drums forgot half of the beat'); }
      if (has('guest', b)) { guestUntil = b + 4; log(b, 0, `${/^[aeiou]/.test(say(programs.guest)) ? 'An' : 'A'} ${say(programs.guest).replace(/s$/, '')} wandered in`); }
      const cell = G.slowHarmony ? Math.floor(i / 2) : i;
      let ch = chord(prog[cell % prog.length], tonic, m.mode, H.ext);
      if (has('borrowed', b)) {
        const swap = isMinorish(m.mode) ? r.pick(['bII', 'IV', 'I']) : r.pick(['iv', 'bVI', 'bII']);
        ch = chord(swap, tonic, m.mode, H.ext); log(b, 0, `Took a chord from somewhere else: ${swap}`);
      }
      const nextCh = chord(prog[(G.slowHarmony ? Math.floor((i + 1) / 2) : i + 1) % prog.length], tonic, m.mode, H.ext);
      hands = voice(ch, hands, centre + 2);

      // -- drums
      const fill = last && s.kind !== 'outro' && !G.sparse && level > 0;
      const steps = half > 0 ? { ...drums, snare: null, clap: null, [drums.clap ? 'clap' : 'snare']: '........X.......', kick: 'X.........x.....' } : drums;
      if (half > 0) half--;
      for (const [lane, pat] of Object.entries(steps)) {
        if (!pat || lane === 'roll' || !DRUM[lane]) continue;
        for (let k = 0; k < 16; k++) {
          const h = HIT[pat[k]]; if (!h) continue;
          if (fill && k >= 12 && ['hat', 'snare', 'clap', 'rim', 'open', 'ride'].includes(lane)) continue;
          if (h < 0.5 && r.chance(0.3)) continue;
          const late = lane === 'snare' || lane === 'clap' || lane === 'rim' ? layback : 0;
          const t = t0 + k * step + swing(k) + late + human() * 0.6;
          const v = 122 * h * gain * (lane === 'hat' ? (k % 4 === 0 ? 0.72 : k % 2 ? 0.5 : 0.62) : lane === 'ride' || lane === 'shaker' ? 0.62 : 1) + r.gauss() * 6;
          if (lane === 'kick') { kicks.push({ t: Math.max(0, t), v: h * gain }); }
          if (lane === 'hat' && steps.roll && r.chance(0.09 + e * 0.08)) { const div = r.pick([2, 3, 4]); for (let q = 0; q < div; q++) note(CH.drums, t + (q * step) / div, 0.05, DRUM.hat, v * (0.6 + (0.5 * q) / div)); continue; }
          note(CH.drums, t, 0.12, DRUM[lane], v);
        }
      }
      if (fill) {
        const toms = G.kit === 'tr808' || G.kit === 'dance' || G.kit === 'electronic' ? [38, 38, 39, 38] : G.kit === 'orchestral' ? [47, 45, 43, 41] : r.pick([[50, 47, 45, 43], [38, 38, 47, 43], [38, 50, 38, 45]]);
        const busy = r.pick([[12, 13, 14, 15], [12, 14, 15], [13, 14, 15], [12, 12.67, 13.33, 14, 14.67, 15.33]]);
        busy.forEach((k, q) => note(CH.drums, t0 + k * step, 0.1, toms[Math.min(3, Math.floor((q / busy.length) * 4))], (78 + q * 7) * gain));
      }

      // -- bass
      if (play.bass && !(s.kind === 'break' && i < s.bars / 2 && !G.sparse)) {
        const low = 28 + mod(ch.root - 28, 12), five = low + ch.tones[2], oct = low + 12, third = low + ch.tones[1];
        const nl = 28 + mod(nextCh.root - 28, 12);
        const B = (k, n, len, v = 1) => {
          const t = t0 + k * step + swing(Math.round(k)) + human();
          if (G.bass === 'sub808') subs.push({ t: Math.max(0, t), dur: len * step, n: n < 30 ? n + 12 : n, v: v * gain });
          else note(CH.bass, t, len * step * 0.94, n, 104 * v * gain);
        };
        switch (G.bassStyle) {
          case 'rootfive': B(0, low, 7); B(8, five - 12 < 28 ? five : five - 12, last ? 3 : 7, 0.92); if (last || r.chance(0.25)) { const dir = Math.sign(nl - low) || 1; B(12, third, 2, 0.8); B(14, nl - dir, 2, 0.84); } break;
          case 'eighths': for (let k = 0; k < 16; k += 2) B(k, k === 14 && r.chance(0.35) ? (nl > low ? nl - 1 : nl + 2) : low, 2, k % 4 ? 0.82 : 1); break;
          case 'chug': for (const k of [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]) B(k, low, 1, k % 4 ? 0.8 : 1); break;
          case 'syncop': B(0, low, 5); B(6, low, 2, 0.75); B(10, r.chance(0.5) ? five : low, 3, 0.9); if (r.chance(0.55)) B(14, r.chance(0.5) ? oct : nl + 2, 2, 0.75); break;
          case 'trap': B(0, low, 6); if (r.chance(0.75)) B(7, low, 3, 0.85); B(10, r.chance(0.3) ? oct : low, last ? 3 : 5, 0.95); if (last) B(14, five, 2, 0.8); break;
          case 'octave': for (let k = 0; k < 16; k += 2) B(k, k % 4 === 2 ? oct : low, 1.4, k % 4 ? 0.8 : 1); if (r.chance(0.4)) B(15, oct + ch.tones[1], 1, 0.7); break;
          case 'offbeat': for (const k of [2, 6, 10, 14]) B(k, k === 14 && r.chance(0.4) ? five : low, 1.8); if (r.chance(0.35)) B(11, oct, 1, 0.7); break;
          case 'halves': B(0, low, 7); B(8, r.chance(0.5) ? five : low, last ? 5 : 7, 0.85); if (r.chance(0.4)) B(14, nl + (nl > low ? -1 : 1), 2, 0.7); break;
          case 'walk': { const target = nl + (nl < low - 5 ? 12 : 0), ap = target + (target > low ? -1 : 1); const mid = r.pick([[third, five], [five, third], [low + 2, third], [five, oct]]); [low, mid[0], mid[1], ap].forEach((n, q) => B(q * 4, n, 3.9, q % 2 ? 0.95 : 0.88)); if (r.chance(0.2)) B(6, low, 1.5, 0.6); break; }
          case 'funk': B(0, low, 2, 1.05); B(3, oct, 1, 0.8); B(6, low, 1.5, 0.85); B(7, low, 1, 0.6); B(10, oct + (r.chance(0.5) ? -2 : 0), 1.5, 0.9); B(13, five, 1, 0.75); B(14, r.chance(0.5) ? third : nl - 1 + (nl === 28 ? 12 : 0), 2, 0.85); break;
          case 'dub': r.chance(0.5) ? (B(0, low, 3), B(4, low, 2, 0.9), B(6, five, 4, 0.9), B(12, third, 3, 0.85)) : (B(2, low, 2), B(4, third, 2, 0.9), B(6, five, 2, 0.9), B(8, low, 6)); break;
          case 'reese': B(0, low, 10); B(10, r.chance(0.4) ? five : low, 6, 0.85); break;
          case 'drone': if (cell !== (i ? (G.slowHarmony ? Math.floor((i - 1) / 2) : i - 1) : -1)) B(0, low, G.slowHarmony ? 32 : 16, 0.7); break;
          case 'pedal': B(0, low, 15, 0.85); if (e > 0.6) for (const k of [4, 6, 10, 12, 14]) B(k, low, 1.5, 0.7); break;
        }
      }

      // -- chords
      if (play.comp) {
        const c = hands.map((n) => inst(programs.comp, n + INSTRUMENTS[programs.comp][2] - 62));
        const quiet = s.kind === 'intro' || s.kind === 'outro' ? 0.82 : 1;
        const C = (k, len, v = 1, notes = c, strum = 0) => notes.forEach((n, q) => note(CH.comp, t0 + k * step + swing(Math.round(k)) + layback * 0.6 + human() + Math.abs(strum) * (strum < 0 ? notes.length - 1 - q : q), len * step, n, (84 * v * gain * quiet) + r.gauss() * 5));
        const strumSet = (() => { const lo = 40 + mod(ch.root - 40, 12); return [...new Set([lo, lo + 7, lo + 12, lo + 12 + ch.tones[1], lo + 19])]; })();
        const power = (() => { const lo = 40 + mod(ch.root - 40, 12); const p = lo > 48 ? lo - 12 < 38 ? lo : lo - 12 : lo; return [p, p + 7, p + 12]; })();
        const style = programs.comp === 'piano' && ['power', 'chug', 'boomchick', 'funk16'].includes(G.compStyle) ? 'sustain' : G.compStyle;
        switch (e < 0.22 && !G.sparse && style !== 'charleston' ? 'sustain' : style) {
          case 'boomchick': C(0, 3, 0.7, strumSet.slice(0, 2), 0.008); C(4, 3, 0.95, strumSet, 0.011); C(6, 1.6, 0.6, strumSet.slice(2), -0.009); C(8, 3, 0.68, strumSet.slice(0, 2), 0.008); C(12, 2, 0.95, strumSet, 0.011); C(14, 2, 0.66, strumSet.slice(2), -0.009); break;
          case 'power': if (s.kind === 'B' || s.kind === 'solo') { C(0, 7.6, 1, power); C(8, 5.6, 0.95, power); C(14, 2, 0.9, power); } else for (let k = 0; k < 16; k += 2) C(k, k % 8 === 0 ? 2 : 1.1, k % 8 === 0 ? 1.05 : 0.74, k % 8 === 0 ? power : power.slice(0, 2)); break;
          case 'chug': if (s.kind === 'B') { C(0, 12, 1.05, power); C(12, 4, 1, power); } else for (const [k, v] of [[0, 1.1], [2, 0.7], [3, 0.7], [4, 0.95], [6, 0.7], [7, 0.7], [8, 1.05], [10, 0.7], [11, 0.7], [12, 0.95], [14, 0.8]]) C(k, k % 8 ? 0.7 : 1.6, v, k % 8 ? power.slice(0, 2) : power); break;
          case 'chop': C(0, 5, 1); C(7, 2, 0.7); C(10, 4, 0.85); break;
          case 'neo': C(0, 6, 0.95, c, 0.012); if (r.chance(0.8)) C(7, 2.5, 0.66, c, 0.008); C(10, 5.5, 0.85, c, 0.014); break;
          case 'stab': for (const k of e > 0.6 ? [0, 3, 6, 10, 13] : [0, 6, 10]) C(k, 1.3, k ? 0.85 : 1); break;
          case 'housestab': for (const k of i % 2 ? [1, 4, 7, 11, 14] : [0, 3, 6, 9, 12]) C(k, 1.7, k % 4 ? 0.84 : 1); break;
          case 'charleston': { const k = r.pick([[0, 6], [2, 8], [6, 14], [0, 10], [4]]); const shell = c.slice(1); for (const q of k) C(q, r.pick([1.5, 3]), 0.8, shell.length > 2 ? shell : c); break; }
          case 'funk16': for (const [k, v] of r.pick([[[0, 1], [3, 0.7], [4, 0.45], [6, 0.9], [10, 0.8], [11, 0.5], [14, 0.85]], [[2, 0.9], [3, 0.5], [6, 1], [7, 0.5], [10, 0.9], [13, 0.7], [15, 0.6]]])) C(k, v < 0.6 ? 0.35 : 0.9, v, c.slice(-3), 0.004); break;
          case 'skank': for (const k of [4, 12]) C(k, 1.1, 1, c.slice(-3), 0.006); if (e > 0.55) for (const k of [6, 14]) C(k, 0.7, 0.55, c.slice(-3), -0.005); break;
          case 'ostinato': { const line = [c[0], c[2] ?? c[1], c[1], c[2] ?? c[1]]; for (let k = 0; k < 16; k += e > 0.6 ? 1 : 2) C(k, 1, k % 4 ? 0.66 : 0.95, [line[(k / (e > 0.6 ? 1 : 2)) % 4]]); break; }
          case 'drift': c.forEach((n, q) => r.chance(0.8) && note(CH.comp, t0 + (q * 3 + r.range(0, 1.5)) * step, bar * 1.2, n, 62 * gain + r.gauss() * 8)); break;
          default: C(0, 15.4, 0.9);
        }
      }

      // -- pad
      if (play.pad && (!G.slowHarmony || i % 2 === 0)) for (const n of hands) note(CH.pad, t0 + human(), (G.slowHarmony && !last ? 2 : 1) * bar * 1.02, inst(programs.pad, n), 66 * gain);

      // -- colour: arpeggios, rolls and answers around the melody
      if (play.color && guestUntil < b) {
        const c = hands.map((n) => inst(programs.color, n + INSTRUMENTS[programs.color][2] - 60));
        const up = [...c, c[0] + 12];
        const P = (k, n, len, v) => note(CH.color, t0 + k * step + swing(k) + human(), len * step, n, 72 * v * gain + r.gauss() * 6);
        switch (H.colorStyle) {
          case 'roll': [0, 2, 1, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 1, 3, 2].forEach((q, k) => (e > 0.55 || k % 2 === 0) && P(k, up[q % up.length], 1.4, k % 8 === 0 ? 1 : 0.72)); break;
          case 'arp8': for (let k = 0; k < 16; k += 2) P(k, up[[0, 1, 2, 3, 2, 1, 2, 1][k / 2] % up.length], 2, k % 8 ? 0.7 : 0.9); break;
          case 'arp16': for (let k = 0; k < 16; k++) if ((k * 5 + (i % 2)) % 8 < 6) P(k, up[(k * 3) % up.length] + (k % 8 === 7 ? 12 : 0), 0.9, k % 4 ? 0.62 : 0.88); break;
          case 'hits': if (i % 2) { for (const [k, v] of r.pick([[[0, 1], [3, 0.9]], [[10, 1], [13, 0.9], [14, 1]], [[6, 1]]])) c.forEach((n) => P(k, n, 1.3, v)); } break;
          case 'bubble': for (const k of [2, 6, 10, 14]) c.slice(-2).forEach((n) => P(k, n, 0.8, 0.7)); break;
          case 'sparse': if (r.chance(0.5)) P(r.int(0, 15), r.pick(up) + (r.chance(0.4) ? 12 : 0), 6, 0.7); break;
          default: if (i % 4 === 3) [8, 10, 11, 14].forEach((k, q) => r.chance(0.8) && P(k, snapToChord(up[(up.length - 1 - q + up.length) % up.length], ch), q === 3 ? 2 : 1, 0.8));
        }
      }

      // -- effects done to the finished audio
      if (has('stutter', b)) { const beat = r.int(1, 3); fx.push({ kind: 'stutter', t: t0 + beat * spb, dur: spb, slice: r.pick([step, step, step * 2]) }); log(b, beat, 'The tape caught and stuttered'); }
      if (has('hush', b)) { fx.push({ kind: 'hush', t: t0 + 3 * spb, dur: spb }); log(b, 3, 'One beat went missing'); }
      if (has('reverse', b)) { fx.push({ kind: 'reverse', t: t0 + 2 * spb, dur: 2 * spb }); log(b, 2, 'Two beats ran backwards'); }
      if (has('dive', b)) { fx.push({ kind: 'dive', t: t0 + 2 * spb, dur: 2 * spb }); log(b, 2, 'Someone leaned on the turntable'); }
    }

    // -- melody, phrase by phrase: statement, answer, statement, cadence
    if (play.lead) {
      const phraseBars = Math.max(1, Math.ceil(motifLen / 4));
      const flip = s.kind === 'B' ? r.pick([1, -1]) : 1;
      const shift = s.kind === 'B' ? r.pick([2, 3, 4]) : 0;
      for (let p = 0; p * phraseBars < s.bars; p++) {
        const role = p % 4, startBar = s.bar + p * phraseBars;
        if (role === 3 && phraseBars === 1 && r.chance(0.5) && s.kind !== 'solo') continue; // breathe
        if (G.sparse && r.chance(0.35)) continue;
        const guest = startBar < guestUntil && startBar >= guestUntil - 4;
        const id = guest ? programs.guest : s.kind === 'solo' ? programs.color : programs.lead, chn = guest ? CH.guest : CH.lead;
        const who = s.kind === 'solo' && !guest ? CH.color : chn;
        let beat = 0;
        m.motif.forEach((n, k) => {
          const at = beat; beat += n.beats;
          const abs = startBar * 4 + at, bb = Math.floor(abs / 4);
          if (bb >= s.bar + s.bars || n.rest) return;
          if (s.kind !== 'solo' && role % 2 && r.chance(0.15)) return;
          const i = bb - s.bar, cell = G.slowHarmony ? Math.floor(i / 2) : i;
          const c = chord(prog[cell % prog.length], tonic, m.mode, 0);
          let deg = n.degree * flip + shift + (role === 1 ? r.pick([1, 2, -1]) : role === 3 && k > m.motif.length / 2 ? -1 : 0);
          if (s.kind === 'solo') deg += r.pick([-2, -1, 0, 0, 1, 2]);
          let pitch = inst(id, degreeToMidi(deg, tonic, m.mode, INSTRUMENTS[id][2]));
          const strong = abs % 2 === 0 || n.beats >= 1.5;
          if (strong) pitch = snapToChord(pitch, c);
          if (role === 3 && k === m.motif.length - 1) pitch = snapToChord(degreeToMidi(0, tonic, m.mode, pitch), c);
          if (prevLead != null) while (Math.abs(pitch - prevLead) > 9) { const up = pitch + (pitch > prevLead ? -12 : 12); if (Math.abs(up - prevLead) >= Math.abs(pitch - prevLead)) break; pitch = up; }
          prevLead = pitch;
          const sixteenth = Math.round((abs % 4) * 4);
          const t = abs * spb + swing(sixteenth) + layback + human();
          note(who, t, n.beats * spb * (n.beats > 1 ? 0.96 : 0.88), pitch, (90 + (strong ? 8 : 0)) * gain + r.gauss() * 6);
          if (s.kind === 'solo' && n.beats >= 1 && r.chance(0.5)) note(who, t + n.beats * spb * 0.5, n.beats * spb * 0.45, snapToChord(pitch + r.pick([-3, 3, 5]), c), 82 * gain);
        });
      }
    }
  }
  if (brief.anomaly < 0.01) anomalies.length = 0;
  ev.sort((a, b) => a.t - b.t || (a.on ? 1 : 0) - (b.on ? 1 : 0));
  return { events: ev, kicks, subs, fx, anomalies: anomalies.sort((a, b) => a.t - b.t), sections: secs, bpm, bar, programs, kit: G.kit, bass: G.bass, energy: m.energy, mix: G.mix };
}

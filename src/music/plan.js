// A "set plan" is the score every composer writes, whether that is Claude, ChatGPT or the
// built-in house band. Nothing an AI returns reaches the audio engine without passing sanitizePlan.
import { GENRES, GENRE_IDS, VIBES, VIBE_IDS } from './genres.js';
import { INSTRUMENTS, INSTRUMENT_IDS } from './instruments.js';
import { KEYS, MODE_IDS, isRoman, isMinorish, keyIndex } from './theory.js';
import { rng } from './rng.js';

export const MIN_MINUTES = 1, MAX_MINUTES = 180;

const clamp = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
const text = (s, n, d = '') => (typeof s === 'string' ? s.replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, n) : '') || d;

/** Clean the user's brief. Also used on anything arriving over IPC or the command line. */
export function sanitizeBrief(b = {}) {
  const genres = [...new Set(Array.isArray(b.genres) ? b.genres : [])].filter((g) => GENRE_IDS.includes(g)).slice(0, 2);
  const arc = (Array.isArray(b.arc) ? b.arc : []).slice(0, 64).map((v) => clamp(v, 0, 1, 0.5));
  return {
    minutes: clamp(b.minutes, MIN_MINUTES, MAX_MINUTES, 10),
    genres: genres.length ? genres : ['lofi'],
    pace: clamp(b.pace, 0, 1, 0.5),
    vibes: [...new Set(Array.isArray(b.vibes) ? b.vibes : [])].filter((v) => VIBE_IDS.includes(v)).slice(0, 3),
    arc: arc.length >= 2 ? arc : [0.35, 0.6, 0.8, 0.45],
    anomaly: clamp(b.anomaly, 0, 1, 0.25),
    words: text(b.words, 600),
    vocals: !!b.vocals,
    seed: text(String(b.seed ?? ''), 40) || String(Math.floor(Math.random() * 1e9)),
  };
}

export const arcAt = (arc, x) => {
  const p = Math.min(1, Math.max(0, x)) * (arc.length - 1), i = Math.min(arc.length - 2, Math.floor(p));
  const f = p - i, s = f * f * (3 - 2 * f);
  return arc[i] * (1 - s) + arc[i + 1] * s;
};

export const movementCount = (minutes) => Math.max(1, Math.min(45, Math.round(minutes <= 5 ? minutes / 2.5 : minutes / 3.8)));

export function paceToBpm(genre, pace) {
  const [lo, mid, hi] = GENRES[genre].bpm;
  return Math.round(pace < 0.5 ? lo + (mid - lo) * pace * 2 : mid + (hi - mid) * (pace - 0.5) * 2);
}

export function sanitizePlan(raw, brief) {
  const want = movementCount(brief.minutes);
  const house = housePlan(brief);
  const src = Array.isArray(raw?.movements) ? raw.movements.filter((m) => m && typeof m === 'object') : [];
  if (!src.length) throw new Error('The composer sent back a plan with no movements.');
  const movements = Array.from({ length: want }, (_, i) => {
    const h = house.movements[i], m = src[i];
    if (!m) return h; // The composer stopped early: the house band finishes the set.
    const genre = brief.genres.includes(m.genre) ? m.genre : h.genre;
    const [lo, , hi] = GENRES[genre].bpm;
    const target = paceToBpm(genre, brief.pace);
    const prog = (p, d) => { const ok = (Array.isArray(p) ? p : []).filter((c) => typeof c === 'string' && isRoman(c)).slice(0, 8); return ok.length >= 2 ? ok : d; };
    const motif = (Array.isArray(m.motif) ? m.motif : []).slice(0, 16)
      .map((n) => ({ degree: Math.round(clamp(n?.degree, -5, 11, 0)), beats: Math.max(0.25, Math.round(clamp(n?.beats, 0.25, 4, 1) * 4) / 4), rest: !!n?.rest }));
    const inst = (v, d) => (Object.hasOwn(INSTRUMENTS, v) ? v : d);
    return {
      title: text(m.title, 60, h.title), note: text(m.note, 200, h.note), weight: clamp(m.weight, 0.5, 2, 1), genre,
      graft: brief.genres.includes(m.graft) && m.graft !== genre ? m.graft : 'none',
      bpm: Math.round(clamp(m.bpm, Math.max(lo, target * 0.85), Math.min(hi, target * 1.15), target)),
      key: KEYS[keyIndex(m.key)], mode: MODE_IDS.includes(m.mode) ? m.mode : h.mode, energy: clamp(m.energy, 0, 1, h.energy),
      progressionA: prog(m.progressionA, h.progressionA), progressionB: prog(m.progressionB, h.progressionB),
      motif: motif.filter((n) => !n.rest).length >= 2 ? motif : h.motif,
      comp: inst(m.comp, h.comp), lead: inst(m.lead, h.lead), color: inst(m.color, h.color),
      caption: text(m.caption, 500, h.caption), lyrics: brief.vocals ? text(m.lyrics, 4000) : '',
    };
  });
  return { title: text(raw.title, 80, house.title), concept: text(raw.concept, 240, house.concept), movements };
}

// ---------------------------------------------------------------- the house band

const WORDS = {
  a: ['Copper', 'Paper', 'Second', 'Borrowed', 'Velvet', 'Crooked', 'Northbound', 'Salt', 'Electric', 'Slow', 'Hollow', 'Golden', 'Midnight', 'Loose', 'Glass', 'Faultline', 'Quiet', 'Stray', 'Magnetic', 'Low'],
  b: ['Signal', 'Weather', 'Motel', 'Harbor', 'Engine', 'Orchard', 'Static', 'Parade', 'Compass', 'Kitchen', 'Meridian', 'Tremor', 'Lantern', 'Freeway', 'Ribbon', 'Ledger', 'Satellite', 'River', 'Needle', 'Arcade'],
};
const CELLS = [[1, 0.5, 0.5, 1, 1], [0.75, 0.75, 0.5, 2], [0.5, 0.5, 1, 0.5, 0.5, 1], [1.5, 0.5, 1, 1], [0.5, 1, 0.5, 2], [2, 1, 1], [0.75, 0.25, 1, 0.5, 0.5, 1], [3, 1]];

export function makeMotif(r, sparse) {
  const cells = sparse ? [CELLS[5], CELLS[7]] : CELLS;
  const beats = [...r.pick(cells), ...r.pick(cells)];
  let d = r.pick([0, 2, 4]), dir = r.chance(0.5) ? 1 : -1;
  return beats.map((b, i) => {
    const rest = i > 1 && r.chance(sparse ? 0.3 : 0.18);
    const n = { degree: d, beats: b, rest };
    if (r.chance(0.3)) dir = -dir;
    d += dir * r.pick([1, 1, 1, 2, 2, 4]);
    if (d > 8) { d -= 4; dir = -1; } if (d < -3) { d += 4; dir = 1; }
    return n;
  });
}

export function housePlan(brief) {
  const r = rng('house' + brief.seed);
  const n = movementCount(brief.minutes);
  const minorPull = brief.vibes.reduce((a, v) => a + VIBES[v].minor, 0);
  const lift = brief.vibes.reduce((a, v) => a + VIBES[v].energy, 0);
  const used = new Set();
  const name = () => { let t; do t = `${r.pick(WORDS.a)} ${r.pick(WORDS.b)}`; while (used.has(t) && used.size < 300); used.add(t); return t; };
  let tonic = r.int(0, 11);
  const movements = Array.from({ length: n }, (_, i) => {
    const pos = n === 1 ? 0.5 : i / (n - 1);
    const genre = brief.genres[brief.genres.length > 1 ? i % 2 : 0];
    const other = brief.genres.find((g) => g !== genre);
    const G = GENRES[genre];
    const energy = Math.min(1, Math.max(0, arcAt(brief.arc, pos) + lift));
    const mode = r.weighted(Object.fromEntries(Object.entries(G.modes).map(([m, w]) => [m, w * Math.exp((isMinorish(m) ? 1 : -1) * minorPull)])));
    const fits = G.progs.filter((p) => { const home = p.find((c) => /^b?i$/i.test(c)); return !home || (home === 'i') === isMinorish(mode); });
    const pool = fits.length ? fits : G.progs;
    const progressionA = r.pick(pool), progressionB = r.pick(pool.length > 1 ? pool.filter((p) => p !== progressionA) : pool);
    tonic = (tonic + r.pick([5, 7, 2, 3, 9])) % 12; // Move by related keys so the set feels like one journey.
    const graft = other && r.chance(0.75) ? other : 'none';
    const from = graft === 'none' ? G : GENRES[graft];
    const [lo, , hi] = G.bpm;
    const bpm = Math.round(Math.min(hi, Math.max(lo, paceToBpm(genre, brief.pace) * (0.95 + energy * 0.1) + r.range(-2, 2))));
    const lead = r.pick(from.lead), comp = r.pick(G.comp), color = r.pick(from.color);
    const say = (id) => INSTRUMENTS[id][4];
    const feel = energy > 0.7 ? 'high energy' : energy > 0.4 ? 'steady groove' : 'low and patient';
    return {
      title: name(), weight: 1, genre, graft, bpm, key: KEYS[tonic], mode, energy, progressionA, progressionB,
      note: `${say(lead)[0].toUpperCase() + say(lead).slice(1)} over ${say(comp)}, ${feel}.`,
      motif: makeMotif(r, G.sparse), comp, lead, color,
      caption: `${G.name}${graft === 'none' ? '' : ` blended with ${GENRES[graft].name}`}, ${G.words}, ${say(lead)} lead, ${say(comp)}, ${feel}${brief.vibes.length ? ', ' + brief.vibes.map((v) => VIBES[v].words).join(', ') : ''}`,
      lyrics: '',
    };
  });
  const names = brief.genres.map((g) => GENRES[g].name);
  return { title: name(), concept: `${names.join(' meets ')}, ${n} movement${n > 1 ? 's' : ''}, played by the house band.`, movements };
}

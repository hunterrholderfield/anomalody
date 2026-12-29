export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
};
export const MODE_IDS = Object.keys(MODES);
export const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const ALIAS = { 'C#': 'Db', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb', Cb: 'B', 'B#': 'C', Fb: 'E', 'E#': 'F' };
export const keyIndex = (k) => Math.max(0, KEYS.indexOf(ALIAS[k] ?? k));
export const isMinorish = (m) => MODES[m][2] === 3;

const ROMAN = { I: 0, II: 1, III: 2, IV: 3, V: 4, VI: 5, VII: 6 };
const RE = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/;
export const isRoman = (s) => RE.test(String(s).trim());

const mod = (n, m) => ((n % m) + m) % m;

/** 'bVII' in E minor -> { root: pitch class, tones: semitones above the root } */
export function chord(symbol, tonic, mode, ext = 0) {
  const scale = MODES[mode];
  const m = RE.exec(String(symbol).trim()) ?? RE.exec('I');
  const deg = ROMAN[m[2].toUpperCase()];
  // People write bVI and VI interchangeably in minor keys, where the sixth is already flat.
  const alreadyFlat = m[1] === 'b' && isMinorish(mode) && scale[deg] === MODES.minor[deg] && [2, 5, 6].includes(deg);
  const root = scale[deg] + (m[1] === 'b' && !alreadyFlat ? -1 : m[1] === '#' ? 1 : 0);
  const minor = m[2] === m[2].toLowerCase();
  const dim = /dim|°|o/.test(m[3]) || (minor && !scale.includes(mod(root + 7, 12)) && scale.includes(mod(root + 6, 12)));
  const tones = /sus/.test(m[3]) ? [0, 5, 7] : [0, minor ? 3 : 4, dim ? 6 : 7];
  const want = Math.max(ext, /9/.test(m[3]) ? 9 : /7/.test(m[3]) ? 7 : 0);
  if (want >= 7) tones.push(scale.includes(mod(root + 11, 12)) && !scale.includes(mod(root + 10, 12)) ? 11 : 10);
  if (want >= 9 && scale.includes(mod(root + 2, 12))) tones.push(14);
  return { symbol: m[0], root: mod(tonic + root, 12), tones };
}

/** Voice a chord near the previous voicing so the hands move as little as possible. */
export function voice(ch, prev, centre) {
  const pcs = ch.tones.map((t) => mod(ch.root + t, 12));
  let best = null, bestCost = Infinity;
  for (let base = centre - 9; base <= centre + 3; base++) {
    if (!pcs.includes(mod(base, 12))) continue;
    const notes = [base];
    const rest = pcs.filter((p) => p !== mod(base, 12)).map((p) => base + mod(p - base, 12)).sort((a, b) => a - b);
    notes.push(...rest);
    const mean = notes.reduce((a, b) => a + b, 0) / notes.length;
    let cost = Math.abs(mean - centre) * 0.6;
    if (prev) cost += notes.reduce((a, n) => a + Math.min(...prev.map((p) => Math.abs(p - n))), 0);
    for (let i = 1; i < notes.length; i++) if (notes[i] - notes[i - 1] === 1) cost += 1.5;
    if (cost < bestCost) { best = notes; bestCost = cost; }
  }
  return best;
}

/** Scale degree (0 = tonic, may be negative or above 7) to MIDI, near a centre. */
export function degreeToMidi(degree, tonic, mode, centre) {
  const s = MODES[mode];
  const base = centre - mod(centre - tonic, 12);
  return base + 12 * Math.floor(degree / 7) + s[mod(degree, 7)];
}
export function snapToChord(note, ch) {
  for (let d = 0; d < 7; d++) for (const s of [-d, d]) if (ch.tones.some((t) => mod(ch.root + t, 12) === mod(note + s, 12))) return note + s;
  return note;
}
export { mod };

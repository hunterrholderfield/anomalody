// Each genre is plain data. To add one, copy an entry and edit it: the interface,
// the composer and the AI prompt all read from this table.
//
// Drum lanes are 16 steps to the bar. X accent, x hit, - ghost, . rest.
// bpm: [slow, natural, fast]. swing: 0..0.33, how late the off 16ths land.
const L = (o) => o;

export const GENRES = {
  country: L({
    name: 'Country', ink: '#B5541C', bpm: [72, 104, 148], swing: 0.06, kit: 'tight', bass: 'finger', bassStyle: 'rootfive',
    comp: ['steel_guitar', 'twelve_string'], compStyle: 'boomchick', pad: ['pedal_steel', 'slow_strings'], lead: ['fiddle', 'pedal_steel', 'harmonica', 'clean_guitar'], color: ['banjo', 'mandolin'], colorStyle: 'roll',
    ext: 0, modes: { major: 8, mixolydian: 2 },
    progs: [['I', 'IV', 'I', 'V'], ['I', 'V', 'vi', 'IV'], ['I', 'I', 'IV', 'V'], ['vi', 'IV', 'I', 'V'], ['I', 'bVII', 'IV', 'I']],
    drums: [{ rim: '....x.......x...', hat: 'x...x...x...x...' }, { kick: 'x.......x.......', snare: '....X..-....X..-', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'x.....x.x.......', snare: '-.-.X.-.-.-.X.--', hat: 'x.x.x.x.x.x.x.x.', tamb: '....x.......x...' }],
    mix: { reverb: 0.22, drive: 0.15 }, words: 'twangy, warm, front-porch storytelling',
  }),
  rock: L({
    name: 'Rock', ink: '#C4161C', bpm: [76, 122, 168], swing: 0, kit: 'room', bass: 'pick', bassStyle: 'eighths',
    comp: ['overdrive_guitar', 'distortion_guitar'], compStyle: 'power', pad: ['rock_organ'], lead: ['overdrive_guitar', 'distortion_guitar', 'rock_organ'], color: ['clean_guitar', 'piano'], colorStyle: 'arp8',
    ext: 0, modes: { minor: 4, mixolydian: 3, major: 3 },
    progs: [['i', 'VI', 'III', 'VII'], ['I', 'bVII', 'IV', 'I'], ['I', 'V', 'vi', 'IV'], ['i', 'VII', 'VI', 'VII'], ['i', 'iv', 'VI', 'V']],
    drums: [{ kick: 'x.......x.......', hat: 'x...x...x...x...' }, { kick: 'X.....x.x.......', snare: '....X.......X...', hat: 'X.x.X.x.X.x.X.x.' }, { kick: 'X..x..x.X.x...x.', snare: '....X.......X..-', ride: 'X.x.X.x.X.x.X.x.' }],
    mix: { reverb: 0.2, drive: 0.4, width: 1 }, words: 'driving, loud guitars, live room',
  }),
  hiphop: L({
    name: 'Hip Hop', ink: '#8F6200', bpm: [78, 90, 104], swing: 0.2, kit: 'tight', bass: 'finger', bassStyle: 'syncop',
    comp: ['tine_ep', 'piano', 'jazz_guitar'], compStyle: 'chop', pad: ['strings', 'warm_pad'], lead: ['muted_trumpet', 'vibraphone', 'flute'], color: ['pizzicato', 'clavinet'], colorStyle: 'answer',
    ext: 7, modes: { minor: 5, dorian: 5 }, layback: 0.014,
    progs: [['i', 'iv'], ['i', 'VI', 'iv', 'v'], ['ii', 'V', 'i', 'i'], ['i', 'VII', 'VI', 'v']],
    drums: [{ kick: 'x.........x.....', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X..x...x..X.....', snare: '....X..-.-..X...', hat: 'x.x.x.xxx.x.x.x.' }, { kick: 'X..x...x..X..x..', snare: '....X..-.-..X..-', hat: 'x.xxx.x.x.xxx.x.', open: '..............x.' }],
    mix: { reverb: 0.14, drive: 0.35, crackle: 0.35, kickLayer: 0.5 }, words: 'dusty samples, head-nod boom bap',
  }),
  rap: L({
    name: 'Rap', ink: '#7A1FA2', bpm: [64, 72, 84], swing: 0, kit: 'tr808', bass: 'sub808', bassStyle: 'trap',
    comp: ['bowed_glass', 'piano', 'choir'], compStyle: 'sustain', pad: ['choir', 'halo_pad'], lead: ['music_box', 'flute', 'piano', 'crystal'], color: ['pizzicato', 'crystal'], colorStyle: 'arp8',
    ext: 0, modes: { minor: 7, phrygian: 3 },
    progs: [['i', 'VI'], ['i', 'i', 'VI', 'V'], ['i', 'iv', 'VI', 'v'], ['i', 'II', 'i', 'VII']],
    drums: [{ hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X......x..x.....', clap: '........X.......', hat: 'x.x.x.x.x.x.x.x.', roll: '1' }, { kick: 'X..x...x..x...x.', clap: '........X.......', snare: '..............-.', hat: 'xxx.x.xxx.x.xxx.', open: '......x.........', roll: '1' }],
    mix: { drums: 1.6, reverb: 0.24, drive: 0.45, kickLayer: 0.8 }, words: 'trap drums, sliding 808 bass, dark and spacious',
  }),
  rnb: L({
    name: 'R&B', ink: '#B0306A', bpm: [60, 78, 102], swing: 0.16, kit: 'tr808', bass: 'fretless', bassStyle: 'syncop',
    comp: ['tine_ep', 'fm_ep'], compStyle: 'neo', pad: ['oohs', 'warm_pad', 'strings'], lead: ['alto_sax', 'clean_guitar', 'soprano_sax'], color: ['clean_guitar', 'harp'], colorStyle: 'answer',
    ext: 9, modes: { major: 5, dorian: 3, minor: 3 }, layback: 0.018,
    progs: [['IV', 'iii', 'vi', 'I'], ['ii', 'V', 'I', 'vi'], ['IV', 'V', 'iii', 'vi'], ['i', 'iv', 'VII', 'III']],
    drums: [{ rim: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.....x...x.....', clap: '....X.......X...', hat: 'x.xxx.x.x.x.x.xx' }, { kick: 'X.....x..xx...x.', clap: '....X.......X...', snare: '.......-.......-', hat: 'x.xxx.x.x.xxx.xx', open: '......x.........' }],
    mix: { reverb: 0.3, drive: 0.2, kickLayer: 0.6 }, words: 'silky, late-night, extended chords',
  }),
  electro: L({
    name: 'Electro', ink: '#0067D9', bpm: [104, 122, 138], swing: 0, kit: 'tr808', bass: 'synth', bassStyle: 'octave',
    comp: ['poly_synth', 'synth_brass'], compStyle: 'stab', pad: ['synth_strings', 'sweep_pad'], lead: ['square_lead', 'solo_synth', 'saw_lead'], color: ['synth_mallet', 'square_lead'], colorStyle: 'arp16',
    ext: 0, modes: { minor: 6, phrygian: 2, dorian: 2 },
    progs: [['i', 'i', 'VI', 'VII'], ['i', 'III', 'VII', 'iv'], ['i', 'VII'], ['i', 'VI', 'III', 'VII']],
    drums: [{ kick: 'x.......x.......', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.....x...X.....', clap: '....X.......X...', hat: 'xxxxxxxxxxxxxxxx', cow: '..x..x....x..x..' }, { kick: 'X..x..x...X..x..', clap: '....X.......X..x', hat: 'xxxxxxxxxxxxxxxx', open: '..x...x...x...x.' }],
    mix: { reverb: 0.16, drive: 0.4, duck: 0.35, kickLayer: 0.8, riser: 1 }, words: 'machine funk, 808 patterns, robotic',
  }),
  house: L({
    name: 'House', ink: '#C93E08', bpm: [116, 124, 132], swing: 0.08, kit: 'dance', bass: 'pulse', bassStyle: 'offbeat',
    comp: ['piano', 'tonewheel_organ', 'fm_ep'], compStyle: 'housestab', pad: ['strings', 'warm_pad'], lead: ['solo_synth', 'soprano_sax', 'oohs'], color: ['marimba', 'synth_mallet'], colorStyle: 'arp16',
    ext: 7, modes: { minor: 6, dorian: 4 },
    progs: [['i', 'VII', 'VI', 'v'], ['i', 'iv', 'VII', 'III'], ['ii', 'V', 'i', 'VI'], ['i', 'v']],
    drums: [{ kick: 'X...X...X...X...', hat: '..x...x...x...x.' }, { kick: 'X...X...X...X...', clap: '....X.......X...', open: '..X...X...X...X.', hat: 'x...x...x...x...' }, { kick: 'X...X...X...X...', clap: '....X.......X..-', open: '..X...X...X...X.', hat: 'xx-xxx-xxx-xxx-x', conga: '..x..x....x.x...' }],
    mix: { reverb: 0.22, drive: 0.3, duck: 0.6, kickLayer: 0.9, riser: 1 }, words: 'four on the floor, warm chords, dance floor',
  }),
  synthwave: L({
    name: 'Synthwave', ink: '#CF1A7C', bpm: [80, 100, 124], swing: 0, kit: 'electronic', bass: 'saw', bassStyle: 'eighths',
    comp: ['poly_synth', 'synth_brass'], compStyle: 'sustain', pad: ['synth_strings', 'halo_pad'], lead: ['saw_lead', 'solo_synth', 'soprano_sax'], color: ['synth_mallet', 'crystal'], colorStyle: 'arp16',
    ext: 0, modes: { minor: 8, major: 2 },
    progs: [['i', 'VI', 'III', 'VII'], ['VI', 'VII', 'i', 'i'], ['i', 'iv', 'VI', 'VII'], ['i', 'III', 'VI', 'VII']],
    drums: [{ kick: 'x.......x.......' }, { kick: 'X.......X.......', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.......X.x.....', snare: '....X.......X...', hat: 'xxxxxxxxxxxxxxxx', tamb: '..x...x...x...x.' }],
    mix: { reverb: 0.34, drive: 0.3, duck: 0.35, kickLayer: 0.6 }, words: 'neon night drive, analog synths, gated snare',
  }),
  lofi: L({
    name: 'Lo-fi', ink: '#5F6E32', bpm: [62, 76, 90], swing: 0.24, kit: 'brush', bass: 'upright', bassStyle: 'halves',
    comp: ['tine_ep', 'piano', 'jazz_guitar'], compStyle: 'neo', pad: ['warm_pad'], lead: ['vibraphone', 'jazz_guitar', 'clarinet'], color: ['celeste', 'kalimba'], colorStyle: 'answer',
    ext: 9, modes: { major: 5, dorian: 5 }, layback: 0.02,
    progs: [['ii', 'V', 'I', 'vi'], ['IV', 'iii', 'ii', 'I'], ['I', 'vi', 'ii', 'V'], ['i', 'iv', 'VII', 'III']],
    drums: [{ hat: 'x...x...x...x...' }, { kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'x..x...x..x.....', snare: '....x..-....x..-', hat: 'x.x.x.xxx.x.x.x.' }],
    mix: { drums: 1.25, reverb: 0.22, drive: 0.4, lowpass: 5200, crackle: 0.8, wow: 1 }, words: 'rainy window, tape hiss, soft and close',
  }),
  jazz: L({
    name: 'Jazz', ink: '#1F5F5B', bpm: [66, 124, 192], swing: 0.33, swing8: true, kit: 'jazz', bass: 'upright', bassStyle: 'walk',
    comp: ['piano', 'jazz_guitar'], compStyle: 'charleston', pad: [], lead: ['tenor_sax', 'trumpet', 'alto_sax', 'clarinet', 'vibraphone'], color: ['vibraphone', 'muted_trumpet'], colorStyle: 'answer',
    ext: 9, modes: { major: 5, dorian: 5 },
    progs: [['ii', 'V', 'I', 'vi'], ['I', 'vi', 'ii', 'V'], ['iii', 'vi', 'ii', 'V'], ['i', 'iv', 'ii', 'V'], ['I', 'IV', 'iii', 'VI', 'ii', 'V', 'I', 'V']],
    drums: [{ ride: 'x...x...x...x...' }, { ride: 'x...x.x.x...x.x.', pedal: '....x.......x...', kick: '-.......-.......' }, { ride: 'X...X.x.X...X.x.', pedal: '....x.......x...', kick: '-.....x...-.....', snare: '..-...-.....-.-.' }],
    mix: { drums: 1.4, reverb: 0.26, drive: 0.08 }, words: 'small club, brushes and upright bass, conversational',
  }),
  funk: L({
    name: 'Funk', ink: '#5B3FC4', bpm: [88, 106, 122], swing: 0.1, kit: 'tight', bass: 'slap', bassStyle: 'funk',
    comp: ['funk_guitar', 'clavinet'], compStyle: 'funk16', pad: ['tonewheel_organ'], lead: ['alto_sax', 'trumpet', 'solo_synth'], color: ['brass'], colorStyle: 'hits',
    ext: 7, modes: { dorian: 6, mixolydian: 4 },
    progs: [['i', 'i', 'IV', 'IV'], ['I', 'I', 'IV', 'I'], ['i', 'IV'], ['i', 'III', 'IV', 'v']],
    drums: [{ kick: 'x.........x.....', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X..x..x...x..x..', snare: '....X..-.-..X..-', hat: 'xxxxxxxxxxxxxxxx' }, { kick: 'X.x...x..xx..x..', snare: '-..-X..-.-.-X.-.', hat: 'xxxxxxx.xxxxxxxx', open: '.......x........', cow: 'x...x...x...x...' }],
    mix: { reverb: 0.14, drive: 0.25 }, words: 'tight pocket, slap bass, horn stabs',
  }),
  reggae: L({
    name: 'Reggae', ink: '#1B7A35', bpm: [64, 76, 94], swing: 0.12, kit: 'standard', bass: 'finger', bassStyle: 'dub',
    comp: ['clean_guitar', 'tonewheel_organ'], compStyle: 'skank', pad: ['tonewheel_organ'], lead: ['trombone', 'harmonica', 'tenor_sax'], color: ['tonewheel_organ'], colorStyle: 'bubble',
    ext: 0, modes: { major: 5, minor: 5 },
    progs: [['I', 'IV', 'V', 'IV'], ['i', 'iv', 'i', 'v'], ['I', 'V', 'vi', 'IV'], ['i', 'VII', 'i', 'VII'], ['I', 'ii', 'I', 'ii']],
    drums: [{ rim: '........x.......', hat: '..x...x...x...x.' }, { kick: '........X.......', rim: '........X.......', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'x.......X.......', rim: '........X....x..', hat: 'x.xxx.x.x.xxx.x.', conga: '......x.......xx' }],
    mix: { drums: 1.4, reverb: 0.3, drive: 0.15, delay: 1.5 }, words: 'one drop, dub echoes, sunlit and heavy',
  }),
  metal: L({
    name: 'Metal', ink: '#3A3F4B', bpm: [84, 138, 190], swing: 0, kit: 'power', bass: 'pick', bassStyle: 'chug',
    comp: ['distortion_guitar'], compStyle: 'chug', pad: ['choir'], lead: ['distortion_guitar', 'overdrive_guitar'], color: ['strings', 'clean_guitar'], colorStyle: 'arp8',
    ext: 0, modes: { minor: 5, phrygian: 5 },
    progs: [['i', 'i', 'VI', 'VII'], ['i', 'II', 'i', 'VII'], ['i', 'VI', 'iv', 'V'], ['i', 'III', 'II', 'i']],
    drums: [{ kick: 'X.......X.......', ride: 'x...x...x...x...' }, { kick: 'X.xxX.xxX.xxX.xx', snare: '....X.......X...', hat: 'X...X...X...X...' }, { kick: 'XxxxXxxxXxxxXxxx', snare: '....X.......X...', crash: 'X.......x.......', ride: 'x...x...x...x...' }],
    mix: { reverb: 0.16, drive: 0.6, width: 1 }, words: 'palm-muted riffs, double kick, menace',
  }),
  dnb: L({
    name: 'Drum & Bass', ink: '#00857C', bpm: [160, 172, 180], swing: 0, kit: 'electronic', bass: 'fm', bassStyle: 'reese',
    comp: ['tine_ep', 'poly_synth'], compStyle: 'sustain', pad: ['atmosphere', 'warm_pad', 'oohs'], lead: ['sine_lead', 'flute', 'bowed_glass'], color: ['synth_mallet', 'kalimba'], colorStyle: 'arp8',
    ext: 9, modes: { minor: 6, dorian: 4 }, slowHarmony: true,
    progs: [['i', 'VI', 'III', 'VII'], ['i', 'iv'], ['VI', 'VII', 'i', 'v'], ['i', 'III', 'iv', 'VI']],
    drums: [{ hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.........X.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.........X.....', snare: '....X..-.-..X..-', hat: 'xxxxx.xxxxxxx.xx', ride: 'x...x...x...x...' }],
    mix: { reverb: 0.3, drive: 0.35, duck: 0.3, kickLayer: 0.5, riser: 1 }, words: 'rolling breaks, deep sub, liquid atmosphere',
  }),
  ambient: L({
    name: 'Ambient', ink: '#4B6CB7', bpm: [50, 64, 84], swing: 0, kit: 'orchestral', bass: 'synth', bassStyle: 'drone',
    comp: ['atmosphere', 'harp', 'tine_ep'], compStyle: 'drift', pad: ['warm_pad', 'halo_pad', 'bowed_glass'], lead: ['shakuhachi', 'piano', 'crystal', 'cello'], color: ['crystal', 'celeste'], colorStyle: 'sparse',
    ext: 9, modes: { lydian: 5, major: 3, dorian: 2 }, slowHarmony: true, sparse: true,
    progs: [['I', 'II'], ['I', 'iii', 'vi', 'V'], ['IV', 'I', 'V', 'vi'], ['i', 'III', 'IV', 'i']],
    drums: [{}, {}, { shaker: '..-...-...-...-.' }],
    mix: { reverb: 0.62, drive: 0.05, delay: 1.3, lowpass: 11000 }, words: 'weightless, slow bloom, wide horizon',
  }),
  cinematic: L({
    name: 'Cinematic', ink: '#7D5A2B', bpm: [60, 92, 136], swing: 0, kit: 'orchestral', bass: 'upright', bassStyle: 'pedal',
    comp: ['strings', 'pizzicato'], compStyle: 'ostinato', pad: ['slow_strings', 'choir', 'horns'], lead: ['horns', 'violin', 'cello', 'trumpet'], color: ['harp', 'celeste', 'brass'], colorStyle: 'arp8',
    ext: 0, modes: { minor: 6, dorian: 2, lydian: 2 },
    progs: [['i', 'VI', 'III', 'VII'], ['i', 'iv', 'VI', 'V'], ['i', 'III', 'VII', 'iv'], ['I', 'II', 'IV', 'I']],
    drums: [{}, { kick: 'x.......x.......', tom: '......x.......x.' }, { kick: 'X..x..X.X..x..X.', tom: '..xx..xx..xx.xxx', crash: 'x...............' }],
    mix: { reverb: 0.45, drive: 0.1 }, words: 'widescreen strings and brass, building tension',
  }),
};

export const GENRE_IDS = Object.keys(GENRES);

export const VIBES = {
  'late night': { energy: -0.1, minor: 0.5, words: 'after midnight, low light' },
  sunlit: { energy: 0.05, minor: -0.8, words: 'bright, open windows' },
  reckless: { energy: 0.22, minor: 0.1, words: 'fast, loose, slightly dangerous' },
  heartbroken: { energy: -0.2, minor: 0.9, words: 'aching, honest' },
  hypnotic: { energy: 0, minor: 0.3, words: 'repetitive, trance-like' },
  triumphant: { energy: 0.2, minor: -0.6, words: 'big, victorious' },
  sinister: { energy: 0.05, minor: 1, words: 'shadowy, tense' },
  dreamy: { energy: -0.18, minor: -0.2, words: 'soft focus, floating' },
  focused: { energy: -0.08, minor: 0, words: 'steady, unobtrusive' },
  playful: { energy: 0.08, minor: -0.5, words: 'mischievous, bouncy' },
};
export const VIBE_IDS = Object.keys(VIBES);

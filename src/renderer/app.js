import { BRAND } from '../brand.js';
import { GENRES, GENRE_IDS, VIBE_IDS } from '../music/genres.js';
import { paceToBpm } from '../music/plan.js';
import { schedule } from '../music/arrange.js';
import { Chart, clock, sparkline } from './chart.js';

const $ = (id) => document.getElementById(id), api = window.studio;
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k != null)); return n; };
const root = document.documentElement.style;
const ANOMALY = ['by the book', 'a raised eyebrow', 'loose floorboards', 'strange company', 'off the map'];
const IDEAS = ['a road trip that slowly goes wrong', 'the last hour of a wedding', 'cleaning the garage with the door open', 'a heist, but everyone is polite', 'the first cold morning of the year'];
const BRAINS = {
  house: ['House band', 'Built in. Works offline, needs no account.'],
  'claude-plan': ['Claude, with your plan', 'Runs your own copy of Claude Code. Uses your Claude plan.'],
  'claude-key': ['Claude, with an API key', 'Billed to your Claude API account.'],
  'chatgpt-plan': ['ChatGPT, with your plan', 'Runs your own copy of Codex. Uses your ChatGPT plan.'],
  'chatgpt-key': ['ChatGPT, with an API key', 'Billed to your OpenAI API account.'],
};
const ENGINES = { house: ['Built-in studio', 'Real sampled instruments and synths. Instrumental, fast, offline.'], neural: ['Neural engine (experimental)', 'Generated audio with optional sung vocals. You run ACE-Step on your own computer, ideally with a graphics card.'] };

const want = { genres: ['country'], vibes: [] };
let settings, reels = [], current = null, busy = false;
const chart = new Chart($('ink')), audio = $('audio');
chart.inks = Object.fromEntries(GENRE_IDS.map((g) => [g, GENRES[g].ink]));

// ------------------------------------------------------------------ the desk
$('wordmark').append(...[...BRAND.name].map((c) => el('span', { textContent: c })));
$('wordmark').ariaLabel = BRAND.name; document.title = BRAND.name;
$('maker').textContent = BRAND.maker; $('maker').onclick = (e) => { e.preventDefault(); api.open('maker'); };
const idea = `Anything else? For example: ${IDEAS[Math.floor(Math.random() * IDEAS.length)]}`;

for (const [m, label] of [[3, '3 min'], [10, '10'], [30, '30'], [60, '1 hr'], [120, '2 hr']]) $('lengths').append(el('button', { type: 'button', textContent: label, ariaLabel: `${m} minutes`, value: m, onclick: () => { $('minutes').value = m; refresh(); } }));
for (const id of GENRE_IDS) { const b = el('button', { type: 'button', textContent: GENRES[id].name, value: id, onclick: () => { const i = want.genres.indexOf(id); if (i >= 0) { if (want.genres.length > 1) want.genres.splice(i, 1); } else { want.genres.push(id); if (want.genres.length > 2) want.genres.shift(); } refresh(); } }); b.style.setProperty('--c', GENRES[id].ink); $('genres').append(b); }
for (const id of VIBE_IDS) $('vibes').append(el('button', { type: 'button', textContent: id[0].toUpperCase() + id.slice(1), value: id, onclick: () => { const i = want.vibes.indexOf(id); if (i >= 0) want.vibes.splice(i, 1); else { want.vibes.push(id); if (want.vibes.length > 3) want.vibes.shift(); } refresh(); } }));
for (const id of ['minutes', 'pace', 'anomaly']) $(id).addEventListener('input', () => refresh());
$('minutes').addEventListener('blur', () => { $('minutes').value = minutes(); refresh(); });
const minutes = () => Math.min(180, Math.max(1, Math.round(+$('minutes').value || 10)));

chart.arc.forEach((_, i) => {
  const h = el('button', { type: 'button', className: 'handle', role: 'slider' }); h.ariaLabel = `Energy at point ${i + 1} of ${chart.arc.length}`; h.ariaValueMin = '0'; h.ariaValueMax = '100';
  const set = (v) => { chart.arc[i] = Math.min(1, Math.max(0, v)); place(); chart.draw(); };
  h.onpointerdown = (e) => { h.setPointerCapture(e.pointerId); const box = $('chart').getBoundingClientRect(); h.onpointermove = (m) => set(1 - (m.clientY - box.top - 12) / (box.height - 44)); };
  h.onpointerup = h.onpointercancel = () => { h.onpointermove = null; };
  h.onkeydown = (e) => { const d = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[e.key]; if (d) { e.preventDefault(); set(chart.arc[i] + d); } };
  $('handles').append(h);
});
function place() { [...$('handles').children].forEach((h, i) => { const n = chart.arc.length - 1; h.style.left = `clamp(14px, ${(i / n) * 100}%, calc(100% - 14px))`; h.style.top = `${chart.y(chart.arc[i])}px`; h.ariaValueNow = String(Math.round(chart.arc[i] * 100)); }); }
new ResizeObserver(() => { chart.draw(); place(); }).observe($('chart'));

function paint(genres) { root.setProperty('--one', GENRES[genres[0]].ink); root.setProperty('--two', GENRES[genres[1] ?? genres[0]].ink); }
function refresh() {
  const pace = +$('pace').value, an = +$('anomaly').value, m = minutes();
  for (const b of $('genres').children) { b.classList.toggle('on', want.genres.includes(b.value)); b.ariaPressed = String(want.genres.includes(b.value)); }
  for (const b of $('vibes').children) { b.classList.toggle('on', want.vibes.includes(b.value)); b.ariaPressed = String(want.vibes.includes(b.value)); }
  for (const b of $('lengths').children) b.classList.toggle('on', +b.value === m);
  $('unit').textContent = m === 1 ? 'minute' : 'minutes';
  $('bpm').textContent = `${want.genres.map((g) => paceToBpm(g, pace)).filter((v, i, a) => a.indexOf(v) === i).join(' / ')} BPM`;
  $('anomalyWord').textContent = ANOMALY[Math.min(4, Math.floor(an * 4.99))];
  const odd = [...$('wordmark').children]; odd.forEach((s, i) => { const wild = i === 4; s.className = wild ? 'odd' : ''; s.style.transform = wild ? `translateY(${-an * 9}px) rotate(${-an * 16}deg)` : ''; });
  wobble(an);
  if (chart.mode === 'draw') {
    paint(want.genres); chart.seconds = m * 60;
    $('title').textContent = want.genres.map((g) => GENRES[g].name).join(' × '); $('title').style.fontStretch = `${140 - pace * 75}%`;
    $('concept').textContent = 'Drag the line to shape how the energy rises and falls.'; chart.draw(); place();
  }
}
function wobble(an) {
  const c = $('wobble'), d = devicePixelRatio || 1, w = c.clientWidth, h = 34; c.width = w * d; c.height = h * d; const g = c.getContext('2d'); g.scale(d, d); g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink'); g.lineWidth = 1.5; g.lineJoin = 'round'; g.beginPath();
  for (let x = 0; x <= w; x += 1.5) { const k = Math.sin(Math.floor(x / 23) * 91.7) * 0.5 + 0.5, hit = k < an * 0.72; g.lineTo(x, h / 2 + Math.sin(x * 0.16) * 6 * (hit ? Math.sin(x * 0.9 + k * 40) * (1 + an * 1.4) : 1)); } g.stroke();
}

// ------------------------------------------------------------------ recording
function alert(text) { $('alert').hidden = !text; $('alert').textContent = text ?? ''; }
function mode(m) { chart.mode = m; $('handles').hidden = m !== 'draw'; $('transport').hidden = m !== 'play'; $('chart').classList.toggle('playable', m === 'play'); if (m !== 'play') $('flags').replaceChildren(); if (m === 'draw') { audio.pause(); audio.removeAttribute('src'); current = null; refresh(); } chart.draw(); place(); }
function setBusy(b) { busy = b; $('desk').classList.toggle('busy', b); $('desk').querySelectorAll('fieldset').forEach((f) => { f.disabled = b; }); words(); $('vocals').disabled = b; $('make').textContent = b ? 'Stop' : 'Record it'; $('libraryBtn').disabled = b; $('composerBtn').disabled = b; }
function flag(a, seconds) { const f = el('button', { type: 'button', className: 'flag', onclick: (e) => { e.stopPropagation(); if (chart.mode === 'play') { audio.currentTime = Math.max(0, a.t - 2); audio.play(); } } }, el('span', { textContent: `${clock(a.t)}  ${a.label}` })); f.ariaLabel = `Anomaly at ${clock(a.t)}: ${a.label}`; f.dataset.t = a.t; f.style.left = `${(a.t / seconds) * 100}%`; f.classList.toggle('left', a.t / seconds > 0.65); $('flags').append(f); }

$('desk').onsubmit = async (e) => {
  e.preventDefault();
  if (busy) { $('make').textContent = 'Stopping'; await api.stop(); return; }
  alert(); $('minutes').value = minutes(); audio.pause(); refresh(); paint(want.genres);
  const brief = { minutes: minutes(), genres: want.genres, pace: +$('pace').value, vibes: want.vibes, arc: chart.arc, anomaly: +$('anomaly').value, words: $('words').value, vocals: $('vocals').checked, seed: crypto.randomUUID().slice(0, 8) };
  setBusy(true); chart.peaks = []; chart.movements = []; chart.head = 0; chart.seconds = brief.minutes * 60; mode('record'); $('title').style.fontStretch = '100%';
  try { const { id } = await api.make(brief); reels = await api.library(); count(); setBusy(false); show(reels.find((r) => r.id === id)); }
  catch (err) { setBusy(false); mode('draw'); if (err.message !== 'Stopped') alert(err.message); }
};
api.listen((e) => {
  if (e.type === 'composing') { $('title').textContent = 'Writing the score'; $('concept').textContent = e.brain === 'house' ? '' : `${BRAINS[e.brain][0].split(',')[0]} is composing. This usually takes a minute or two.`; }
  if (e.type === 'plan') { $('title').textContent = e.plan.title; $('concept').textContent = e.plan.concept; chart.movements = schedule(e.plan, e.brief); chart.draw(); }
  if (e.type === 'ink') { e.peaks.forEach((p, i) => { chart.peaks[e.from + i] = p; }); chart.head = e.done; chart.draw(); }
  if (e.type === 'movement') e.anomalies.forEach((a) => flag(a, chart.seconds));
});

// ------------------------------------------------------------------ playback
function show(r) {
  if (!r) return mode('draw');
  current = r; paint(r.brief.genres); chart.peaks = r.peaks; chart.count = r.peaks.length; chart.movements = r.movements; chart.seconds = r.seconds; chart.head = 0;
  $('title').textContent = r.title; $('title').style.fontStretch = '100%'; $('concept').textContent = r.concept; mode('play'); $('flags').replaceChildren(); r.anomalies.forEach((a) => flag(a, r.seconds));
  audio.src = `reel://set/${encodeURIComponent(r.id)}`; tick();
}
function tick() {
  if (!current) return; const t = audio.currentTime || 0; chart.head = t / current.seconds; chart.draw();
  $('clock').textContent = `${clock(t)} / ${clock(current.seconds)}`;
  const m = current.movements.findLast((x) => x.start <= t + 0.01) ?? current.movements[0];
  $('now').textContent = `${m.title}. ${m.key} ${m.mode}, ${m.bpm} BPM. ${m.note}`; $('now').title = $('now').textContent;
  for (const f of $('flags').children) f.classList.toggle('now', !audio.paused && t >= +f.dataset.t && t < +f.dataset.t + 5);
}
let raf; const loop = () => { tick(); raf = requestAnimationFrame(loop); };
audio.onplay = () => { $('play').classList.add('on'); $('play').ariaLabel = 'Pause'; cancelAnimationFrame(raf); loop(); };
audio.onpause = audio.onended = () => { $('play').classList.remove('on'); $('play').ariaLabel = 'Play'; cancelAnimationFrame(raf); tick(); };
audio.onseeked = tick; audio.onerror = () => { if (audio.getAttribute('src')) alert('That recording could not be played. The file may have been moved.'); };
$('play').onclick = () => (audio.paused ? audio.play() : audio.pause());
$('chart').addEventListener('click', (e) => { if (chart.mode !== 'play' || e.target.closest('.flag')) return; const b = $('chart').getBoundingClientRect(); audio.currentTime = ((e.clientX - b.left) / b.width) * current.seconds; });
$('again').onclick = () => mode('draw'); $('reveal').onclick = () => api.reveal(current.id);
addEventListener('keydown', (e) => { if (chart.mode !== 'play' || /INPUT|BUTTON/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; if (e.code === 'Space') { e.preventDefault(); $('play').click(); } if (e.code === 'ArrowRight') audio.currentTime += 10; if (e.code === 'ArrowLeft') audio.currentTime -= 10; });

// ------------------------------------------------------------------ recordings
const count = () => { $('count').textContent = reels.length || ''; };
$('libraryBtn').onclick = async () => { reels = await api.library(); count(); $('library').showModal(); drawReels(); };
function drawReels() {
  $('reels').replaceChildren(...(reels.length ? reels.map((r) => {
    const c = el('canvas'); requestAnimationFrame(() => sparkline(c, r.peaks, GENRES[r.brief.genres[0]].ink));
    return el('div', { className: 'reel' }, el('button', { className: 'open', textContent: r.title, onclick: () => { $('library').close(); alert(); show(r); } }),
      el('div', {}, el('button', { className: 'quiet', textContent: 'Show file', onclick: () => api.reveal(r.id) }), ' ', el('button', { className: 'quiet', textContent: 'Move to trash', onclick: async () => { if (current?.id === r.id) mode('draw'); reels = await api.trash(r.id); count(); drawReels(); } })),
      el('p', { textContent: `${clock(r.seconds)}, ${r.brief.genres.map((g) => GENRES[g].name).join(' × ')}, ${new Date(r.created).toLocaleDateString()}` }), c);
  }) : [el('p', { textContent: 'Nothing recorded yet. Your finished sets will be listed here.' })]));
}

// ------------------------------------------------------------------ composer settings
$('composerBtn').onclick = () => { $('composer').showModal(); drawSettings(); };
const link = (key, text) => el('a', { href: '#', textContent: text, onclick: (e) => { e.preventDefault(); api.open(key); } });
function apply(s) { settings = s; $('composerName').textContent = BRAINS[s.brain][0]; $('vocalsWrap').hidden = s.engine !== 'neural'; words(); }
// The house band works from the controls alone. Only Claude and ChatGPT can read a description.
function words() { const deaf = settings.brain === 'house'; $('words').disabled = busy || deaf; $('words').placeholder = deaf ? 'To describe it in words, pick Claude or ChatGPT as the composer' : idea; }
async function change(p) { apply(await api.settings(p)); drawSettings(); }
function choice(group, id, [name, about], on, extra, pick) { const i = el('input', { type: 'radio', name: group, checked: on, onchange: pick }); return el('div', { className: `choice${on ? ' on' : ''}` }, el('label', {}, i, el('span', {}, el('b', { textContent: name }), el('small', { textContent: about }))), on ? extra : null); }
function planBox(tool) {
  const box = el('div', { className: 'more' }, el('p', { textContent: 'Checking this computer...' }));
  const check = async () => {
    const s = await api.tool(tool), again = el('button', { type: 'button', className: 'quiet', textContent: 'Check again', onclick: check });
    if (s.signedIn) box.replaceChildren(el('p', { className: 'good', textContent: `${s.label} is installed and signed in.` }));
    else if (s.installed) box.replaceChildren(el('p', { className: 'bad', textContent: `${s.label} is installed but not signed in.` }), el('p', { textContent: 'Open a terminal and run this. Your sign-in stays between you and them; this app never sees it.' }), el('code', { textContent: s.signIn }), again);
    else box.replaceChildren(el('p', { className: 'bad', textContent: `${s.label} is not on this computer yet.` }), el('p', {}, 'Install it, then sign in from a terminal. ', link(tool === 'claude' ? 'claudeCode' : 'codex', 'Setup guide')), el('code', { textContent: s.install }), el('code', { textContent: s.signIn }), again);
  };
  check(); return box;
}
function keyBox(who) {
  const has = settings.hasKey[who], input = el('input', { type: 'password', placeholder: has ? 'A key is saved. Paste a new one to replace it.' : 'Paste your API key', autocomplete: 'off', spellcheck: false }); input.ariaLabel = 'API key';
  const save = async () => { if (!input.value.trim()) return; apply(await api.key(who, input.value)); drawSettings(); };
  input.onkeydown = (e) => e.key === 'Enter' && save();
  const model = el('input', { value: settings.models[who], placeholder: who === 'claude' ? 'claude-opus-5-6' : 'gpt-6.3-astra', spellcheck: false, onchange: () => api.settings({ models: { [who]: model.value } }).then(apply) });
  return el('div', { className: 'more' }, el('div', { className: 'pair' }, input, el('button', { type: 'button', className: 'quiet', textContent: 'Save', onclick: save }), has ? el('button', { type: 'button', className: 'quiet', textContent: 'Forget', onclick: async () => { apply(await api.key(who, '')); drawSettings(); } }) : null),
    el('p', {}, settings.canStoreKeys ? 'Encrypted with your system keychain. ' : 'This system has no keychain, so the key is kept only until you close the app. ', link(who === 'claude' ? 'claudeKey' : 'openaiKey', 'Get a key')), el('label', {}, 'Model (leave empty for the default)', model));
}
function neuralBox() {
  const url = el('input', { value: settings.neuralUrl, spellcheck: false, onchange: () => api.settings({ neuralUrl: url.value }).then((s) => { apply(s); check(); }) }), state = el('p');
  const check = async () => { state.className = ''; state.textContent = 'Checking...'; const p = await api.probe(); state.className = p.ok ? 'good' : 'bad'; state.textContent = p.ok ? `Connected. Using ${p.model}.` : p.reason; };
  check(); return el('div', { className: 'more' }, el('label', {}, 'Address of your ace-server', url), state, el('p', {}, 'It is a separate free download with its own models, about 8 GB. ', link('neural', 'How to set it up')), el('button', { type: 'button', className: 'quiet', textContent: 'Check again', onclick: check }));
}
function drawSettings() {
  $('brains').replaceChildren(...Object.entries(BRAINS).map(([id, t]) => { const [who, how] = id.split('-'); return choice('brain', id, t, settings.brain === id, how === 'plan' ? planBox(who === 'claude' ? 'claude' : 'codex') : how === 'key' ? keyBox(who) : null, () => change({ brain: id })); }));
  $('engines').replaceChildren(...Object.entries(ENGINES).map(([id, t]) => choice('engine', id, t, settings.engine === id, id === 'neural' ? neuralBox() : null, () => change({ engine: id }))));
  for (const r of document.querySelectorAll('[name=format]')) { r.checked = r.value === settings.format; r.onchange = () => change({ format: r.value }); }
  $('folder').textContent = settings.folder; $('folderBtn').onclick = async () => { apply(await api.folder()); reels = await api.library(); count(); drawSettings(); };
}
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });

const boot = await api.start(); apply(boot.settings); reels = boot.library; count(); $('version').textContent = `Version ${boot.version}`;
await document.fonts.ready; refresh();

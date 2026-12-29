#!/usr/bin/env node
// Headless use: node src/cli.js --minutes 10 --genre country,rock --pace 0.7 --anomaly 0.4
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { sanitizeBrief, housePlan } from './music/plan.js';
import { runSession } from './studio/session.js';
const { values: v } = parseArgs({ options: Object.fromEntries(['minutes', 'genre', 'pace', 'vibe', 'anomaly', 'seed', 'out', 'format', 'arc'].map((k) => [k, { type: 'string' }])) });
const list = (s) => s?.split(',').map((x) => x.trim());
const brief = sanitizeBrief({ minutes: v.minutes, genres: list(v.genre), pace: v.pace, vibes: list(v.vibe), anomaly: v.anomaly, seed: v.seed, arc: list(v.arc) });
const t = Date.now();
const r = await runSession({ plan: housePlan(brief), brief, dir: v.out ?? '.', format: v.format, bank: fileURLToPath(new URL('../assets/sound/GeneralUser-GS.sf2', import.meta.url)) }, (e) => e.type === 'ink' && process.stderr.write(`\r${Math.round(e.done * 100)}%`));
console.log(`\n${r.path}\n${r.movements.length} movements, ${r.anomalies.length} anomalies, ${((Date.now() - t) / 1000).toFixed(1)}s`);

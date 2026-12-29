import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { BRAND } from '../brand.js';

const isId = (id) => typeof id === 'string' && id.length < 120 && id === path.basename(id) && !id.startsWith('.');

export function read(dir, id) {
  if (!isId(id)) return null;
  try {
    const r = JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'));
    if (r.app !== BRAND.name || r.file !== path.basename(r.file) || !fs.existsSync(path.join(dir, r.file))) return null;
    return { ...r, id };
  } catch { return null; }
}
export function list(dir) {
  let names = []; try { names = fs.readdirSync(dir); } catch { return []; }
  return names.filter((n) => n.endsWith('.json')).map((n) => read(dir, n.slice(0, -5))).filter(Boolean).sort((a, b) => b.created.localeCompare(a.created));
}
export const audioPath = (dir, id) => { const r = read(dir, id); return r && path.join(dir, r.file); };

/** Serve audio with byte ranges, so seeking through an hour long file is instant. */
export function stream(file, range) {
  const size = fs.statSync(file).size, type = file.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg';
  const m = /^bytes=(\d*)-(\d*)$/.exec(range ?? '');
  let a = 0, b = size - 1;
  if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else a = Math.max(0, size - +m[2]); }
  if (a > b) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  return new Response(Readable.toWeb(fs.createReadStream(file, { start: a, end: b })), { status: m ? 206 : 200, headers: { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': String(b - a + 1), ...(m ? { 'content-range': `bytes ${a}-${b}/${size}` } : {}) } });
}

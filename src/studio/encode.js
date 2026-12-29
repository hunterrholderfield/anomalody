import fs from 'node:fs';
import { createMp3Encoder } from 'wasm-media-encoders';

/** Streaming 16-bit WAV writer with dither. */
export class WavWriter {
  constructor(file, sr) { this.fd = fs.openSync(file, 'w'); this.sr = sr; this.bytes = 0; fs.writeSync(this.fd, this.header(0)); }
  header(n) {
    const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
    h.writeUInt32LE(this.sr, 24); h.writeUInt32LE(this.sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40); return h;
  }
  write(l, r) {
    const o = new Int16Array(l.length * 2), q = (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767 + Math.random() - Math.random())));
    for (let i = 0; i < l.length; i++) { o[i * 2] = q(l[i]); o[i * 2 + 1] = q(r[i]); }
    fs.writeSync(this.fd, Buffer.from(o.buffer)); this.bytes += o.byteLength;
  }
  close() { fs.writeSync(this.fd, this.header(this.bytes), 0, 44, 0); fs.closeSync(this.fd); }
  abort() { fs.closeSync(this.fd); }
}

function id3(tags) {
  const frames = Object.entries(tags).map(([id, v]) => {
    const text = Buffer.concat([Buffer.from([1, 0xff, 0xfe]), Buffer.from(v, 'utf16le')]);
    const h = Buffer.alloc(10); h.write(id, 0, 'latin1'); h.writeUInt32BE(text.length, 4); return Buffer.concat([h, text]);
  });
  const body = Buffer.concat(frames), n = body.length;
  return Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]), body]);
}

export class Mp3Writer {
  static async open(file, sr, tags) {
    const w = new Mp3Writer(); w.enc = await createMp3Encoder();
    w.enc.configure({ sampleRate: sr, channels: 2, bitrate: 256 });
    w.fd = fs.openSync(file, 'w'); fs.writeSync(w.fd, id3(tags)); return w;
  }
  write(l, r) { for (let i = 0; i < l.length; i += 48000) fs.writeSync(this.fd, this.enc.encode([l.subarray(i, i + 48000), r.subarray(i, i + 48000)])); }
  close() { fs.writeSync(this.fd, this.enc.finalize()); fs.closeSync(this.fd); }
  abort() { fs.closeSync(this.fd); }
}

/** Minimal PCM/float WAV reader, used for audio coming back from the neural engine. */
export function readWav(buf) {
  if (buf.toString('latin1', 0, 4) !== 'RIFF') throw new Error('The neural engine did not return a WAV file.');
  let p = 12, fmt = null, data = null;
  while (p + 8 <= buf.length) { const id = buf.toString('latin1', p, p + 4), n = buf.readUInt32LE(p + 4); if (id === 'fmt ') fmt = p + 8; if (id === 'data') { data = buf.subarray(p + 8, p + 8 + n); break; } p += 8 + n + (n & 1); }
  if (!fmt || !data) throw new Error('The neural engine returned a damaged WAV file.');
  const ch = buf.readUInt16LE(fmt + 2), sr = buf.readUInt32LE(fmt + 4), bits = buf.readUInt16LE(fmt + 14), step = (bits / 8) * ch, n = Math.floor(data.length / step);
  const at = bits === 16 ? (o) => data.readInt16LE(o) / 32768 : bits === 24 ? (o) => data.readIntLE(o, 3) / 8388608 : bits === 32 ? (o) => data.readFloatLE(o) : null;
  if (!at) throw new Error(`Unsupported WAV depth: ${bits} bits.`);
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = at(i * step); R[i] = ch > 1 ? at(i * step + bits / 8) : L[i]; }
  return { L, R, sr };
}

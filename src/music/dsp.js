// Small, dependency-free DSP blocks. Everything is stateful and processes in place, so an
// hour of audio never has to sit in memory at once.
export class Biquad {
  constructor(type, f, sr, q = 0.707, db = 0) {
    const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = 10 ** (db / 40);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else { const k = 2 * Math.sqrt(A) * al; const S = type === 'hs' ? 1 : -1; // shelves
      b0 = A * (A + 1 + S * (A - 1) * c + k); b1 = -2 * S * A * (A - 1 + S * (A + 1) * c); b2 = A * (A + 1 + S * (A - 1) * c - k);
      a0 = A + 1 - S * (A - 1) * c + k; a1 = 2 * S * (A - 1 - S * (A + 1) * c); a2 = A + 1 - S * (A - 1) * c - k; }
    this.k = [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]; this.z = [0, 0, 0, 0];
  }
  run(l, r, n = l.length) {
    const [b0, b1, b2, a1, a2] = this.k; let [x1, x2, y1, y2] = this.z;
    for (let i = 0; i < n; i++) { const x = l[i], y = b0 * x + x1; x1 = b1 * x - a1 * y + x2; x2 = b2 * x - a2 * y; l[i] = y; }
    for (let i = 0; i < n; i++) { const x = r[i], y = b0 * x + y1; y1 = b1 * x - a1 * y + y2; y2 = b2 * x - a2 * y; r[i] = y; }
    this.z = [x1, x2, y1, y2];
  }
}

export class Reverb {
  constructor(sr, size = 0.84, damp = 0.35) {
    const k = sr / 44100, mk = (n) => ({ b: new Float32Array(Math.round(n * k)), i: 0, s: 0 });
    const C = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], A = [556, 441, 341, 225];
    this.side = [0, 23].map((o) => ({ c: C.map((n) => mk(n + o)), a: A.map((n) => mk(n + o)) }));
    this.fb = size; this.d = damp; this.pre = [mk(900), mk(1010)];
  }
  run(l, r, n) {
    [l, r].forEach((x, ch) => {
      const { c, a } = this.side[ch], p = this.pre[ch], { fb, d } = this;
      for (let i = 0; i < n; i++) {
        const inp = p.b[p.i]; p.b[p.i] = x[i] * 0.03; if (++p.i === p.b.length) p.i = 0;
        let out = 0;
        for (let q = 0; q < 8; q++) { const z = c[q], y = z.b[z.i]; z.s = y * (1 - d) + z.s * d + 1e-20; z.b[z.i] = inp + z.s * fb; if (++z.i === z.b.length) z.i = 0; out += y; }
        for (let q = 0; q < 4; q++) { const z = a[q], y = z.b[z.i]; z.b[z.i] = out + y * 0.5; out = y - out; if (++z.i === z.b.length) z.i = 0; }
        x[i] = out;
      }
    });
  }
}

export class PingPong {
  constructor(sr, time, fb = 0.38) { this.n = Math.max(1, Math.round(sr * time)); this.l = new Float32Array(this.n); this.r = new Float32Array(this.n); this.i = 0; this.fb = fb; this.s = [0, 0]; }
  run(l, r, n) {
    for (let k = 0; k < n; k++) {
      const a = this.l[this.i], b = this.r[this.i];
      this.s[0] += (b * this.fb - this.s[0]) * 0.45; this.s[1] += (a - this.s[1]) * 0.45;
      this.l[this.i] = (l[k] + r[k]) * 0.5 + this.s[0]; this.r[this.i] = this.s[1];
      l[k] = a; r[k] = b; if (++this.i === this.n) this.i = 0;
    }
  }
}

/** Tape flutter: a slowly wandering delay line. */
export class Wow {
  constructor(sr) { this.sr = sr; this.n = 2048; this.b = [new Float32Array(this.n), new Float32Array(this.n)]; this.i = 0; this.t = 0; }
  run(l, r, n) {
    for (let k = 0; k < n; k++, this.t++) {
      this.b[0][this.i] = l[k]; this.b[1][this.i] = r[k];
      const s = this.t / this.sr, d = 420 + 95 * Math.sin(2 * Math.PI * 0.55 * s) + 14 * Math.sin(2 * Math.PI * 5.3 * s);
      const p = this.i - d + this.n, j = Math.floor(p), f = p - j, a = j % this.n, c = (j + 1) % this.n;
      l[k] = this.b[0][a] * (1 - f) + this.b[0][c] * f; r[k] = this.b[1][a] * (1 - f) + this.b[1][c] * f;
      this.i = (this.i + 1) % this.n;
    }
  }
}

/** Two-stage peak limiter with a short look-ahead. Holds the ceiling without audible pumping. */
export class Limiter {
  constructor(sr, ceiling = 0.89) { this.n = Math.round(sr * 0.004); this.l = new Float32Array(this.n); this.r = new Float32Array(this.n); this.i = 0; this.g = 1; this.c = ceiling; this.hold = 0; this.at = 1 - Math.exp(-5 / this.n); this.rel = 1 - Math.exp(-1 / (sr * 0.09)); this.t = 1; }
  run(l, r, n = l.length) {
    for (let k = 0; k < n; k++) {
      const p = Math.max(Math.abs(l[k]), Math.abs(r[k])), need = p > this.c ? this.c / p : 1;
      if (need <= this.t) { this.t = need; this.hold = this.n; } else if (this.hold > 0) this.hold--; else this.t += (1 - this.t) * this.rel;
      this.g += (this.t - this.g) * (this.t < this.g ? this.at : this.rel);
      const a = this.l[this.i], b = this.r[this.i];
      this.l[this.i] = l[k]; this.r[this.i] = r[k]; if (++this.i === this.n) this.i = 0;
      l[k] = Math.max(-this.c, Math.min(this.c, a * this.g)); r[k] = Math.max(-this.c, Math.min(this.c, b * this.g));
    }
  }
}

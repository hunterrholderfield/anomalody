// The strip chart. One canvas, three lives: the arc you draw, the trace being recorded, the map you play from.
import { arcAt } from '../music/plan.js';
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export const clock = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const BASE = 20; // room for the time scale under the grid

export class Chart {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.arc = [0.35, 0.5, 0.68, 0.5, 0.75, 0.92, 0.6, 0.3];
    this.mode = 'draw'; this.seconds = 600; this.peaks = []; this.count = 1600; this.movements = []; this.inks = {}; this.head = 0; this.names = [];
    new ResizeObserver(() => this.draw()).observe(canvas);
  }
  y(v) { return 12 + (1 - v) * (this.h - BASE - 24); }
  draw() {
    const { c, g } = this, d = devicePixelRatio || 1; this.w = c.clientWidth; this.h = c.clientHeight; if (!this.w || !this.h) return;
    if (c.width !== Math.round(this.w * d) || c.height !== Math.round(this.h * d)) { c.width = Math.round(this.w * d); c.height = Math.round(this.h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.w, this.h);
    this.grid(); this.mode === 'draw' ? this.drawArc() : this.drawTrace();
  }
  grid() {
    const { g, w, h, seconds } = this, bottom = h - BASE, lo = css('--grid'), hi = css('--grid-hi');
    g.lineWidth = 1;
    const steps = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800], major = steps.find((s) => (seconds / s) * 74 <= w) ?? 3600, minor = major / 5;
    for (let r = 0; r <= 8; r++) { g.strokeStyle = r % 4 ? lo : hi; g.beginPath(); const y = Math.round((bottom * r) / 8) + 0.5; g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.font = '13px Instrument'; g.textBaseline = 'alphabetic';
    for (let t = 0, i = 0; t <= seconds + 0.01; t += minor, i++) {
      const x = Math.min(w - 0.5, Math.round((t / seconds) * w) + 0.5); g.strokeStyle = i % 5 ? lo : hi; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, bottom); g.stroke();
      if (i % 5 === 0) { const s = clock(t), tw = g.measureText(s).width; if (x + tw / 2 < w - 40 || t >= seconds - 0.01) { g.fillStyle = css('--soft'); g.fillText(s, Math.max(0, Math.min(w - tw, x - tw / 2)), h - 4); } }
    }
  }
  drawArc() {
    const { g, w, h } = this, N = Math.max(200, Math.round(w / 2)), one = css('--one'), two = css('--two');
    const ink = g.createLinearGradient(0, 0, w, 0); ink.addColorStop(0, one); ink.addColorStop(1, two);
    g.beginPath(); g.moveTo(0, h - BASE); for (let i = 0; i <= N; i++) g.lineTo((i / N) * w, this.y(arcAt(this.arc, i / N))); g.lineTo(w, h - BASE); g.closePath(); g.fillStyle = ink; g.globalAlpha = 0.09; g.fill(); g.globalAlpha = 1;
    // A preview of the needle: it shakes harder where the line is higher.
    g.beginPath(); for (let i = 0; i <= w; i += 1.5) { const v = arcAt(this.arc, i / w), y = this.y(v) + Math.sin(i * 1.9) * Math.sin(i * 0.073) * v * v * 13; i ? g.lineTo(i, y) : g.moveTo(i, y); }
    g.strokeStyle = ink; g.lineWidth = 1; g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1;
    g.beginPath(); for (let i = 0; i <= N; i++) { const y = this.y(arcAt(this.arc, i / N)); i ? g.lineTo((i / N) * w, y) : g.moveTo(0, y); }
    g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = css('--soft'); g.font = '13.5px Instrument'; g.fillText('Wild', 6, 18); g.fillText('Calm', 6, h - BASE - 8);
  }
  drawTrace() {
    const { g, w, h, peaks, count, movements, seconds } = this, mid = (h - BASE) / 2 + 6, amp = (h - BASE) / 2 - 14;
    const seg = movements.length ? movements : [{ start: 0, length: seconds, genre: null }];
    g.lineWidth = 1.15; g.lineJoin = 'round';
    seg.forEach((m, k) => {
      const from = Math.floor((m.start / seconds) * count), end = k + 1 < seg.length ? seg[k + 1].start : seconds, to = Math.min(peaks.length, Math.ceil((end / seconds) * count) + 1);
      g.strokeStyle = this.inks[m.genre] ?? css('--one');
      const trace = (a, b, alpha) => { if (b <= a) return; g.globalAlpha = alpha; g.beginPath(); for (let i = a; i < b; i++) { const x = (i / count) * w, s = i % 2 ? 1 : -1, y = mid + s * Math.min(1, peaks[i]) * amp; i === a ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); g.globalAlpha = 1; };
      const cut = this.mode === 'play' ? Math.min(to, Math.max(from, Math.floor(this.head * count))) : to;
      trace(from, cut, 1); trace(Math.max(from, cut - 1), to, 0.42);
    });
    // Movement names, dropped when there is no room rather than overlapped.
    g.textBaseline = 'alphabetic'; let edge = -1;
    movements.forEach((m) => {
      const x = (m.start / seconds) * w; g.strokeStyle = css('--ink'); g.lineWidth = 1; g.globalAlpha = 0.55; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h - BASE); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      g.font = '650 13.5px Instrument'; const tw = g.measureText(m.title).width; if (x + 6 < edge || x + 6 + tw > w) return;
      g.fillStyle = css('--paper'); g.globalAlpha = 0.86; g.fillRect(x + 3, h - BASE - 21, tw + 7, 18); g.globalAlpha = 1; g.fillStyle = css('--ink'); g.fillText(m.title, x + 6, h - BASE - 7); edge = x + tw + 16;
    });
    const x = this.head * w; g.strokeStyle = css('--ink'); g.lineWidth = 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h - BASE); g.stroke();
    g.fillStyle = css('--ink'); g.beginPath(); g.moveTo(x - 6, 0); g.lineTo(x + 6, 0); g.lineTo(x, 9); g.fill();
  }
}
export function sparkline(canvas, peaks, ink) {
  const d = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight; canvas.width = w * d; canvas.height = h * d;
  const g = canvas.getContext('2d'); g.scale(d, d); g.strokeStyle = ink; g.lineWidth = 1; g.beginPath();
  const n = Math.min(peaks.length, Math.floor(w)); for (let i = 0; i < n; i++) { const v = peaks[Math.floor((i / n) * peaks.length)], y = h / 2 + (i % 2 ? 1 : -1) * v * (h / 2 - 1); i ? g.lineTo((i / n) * w, y) : g.moveTo(0, y); } g.stroke();
}

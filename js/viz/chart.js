// Grafik fitness per generasi — Canvas murni, tanpa library.
import { C, font } from '../theme.js';

// CH1 = fitness terbaik (fosfor), CH2 = rata-rata (amber) — seperti osiloskop dua kanal
const BEST = C.phos;
const AVG = C.amber;
const GRID = C.grat;
const MUTED = C.inkDim;

export class FitnessChart {
  constructor(canvas, dprCap = 2) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.log = false;
    this.dprCap = dprCap;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    this.w = r.width;
    this.h = r.height;
  }

  draw(fullHistory) {
    this.resize();
    // Downsample ke ±1 titik per 2px → biaya gambar konstan walau sudah ribuan generasi
    const history = downsample(fullHistory, Math.max(60, Math.floor(this.w / 2)));
    const { ctx, w, h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = font(10);

    if (!history.length) {
      ctx.fillStyle = MUTED;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Menunggu generasi pertama selesai…', w / 2, h / 2);
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';
      return;
    }

    const pad = { l: 46, r: 12, t: 26, b: 22 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const maxRaw = Math.max(1, ...history.map((r) => r.best));
    const tf = this.log ? (v) => Math.log10(Math.max(1, v)) : (v) => Math.max(0, v);

    let yMax;
    const ticks = [];
    if (this.log) {
      yMax = Math.max(1, Math.ceil(Math.log10(Math.max(10, maxRaw))));
      for (let e = 0; e <= yMax; e++) ticks.push({ v: e, label: fmt(10 ** e) });
    } else {
      const step = niceStep(maxRaw / 4);
      yMax = Math.ceil(maxRaw / step) * step;
      for (let v = 0; v <= yMax + 1e-9; v += step) ticks.push({ v, label: fmt(v) });
    }

    const n = history.length;
    const xOf = (i) => pad.l + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
    const yOf = (v) => pad.t + ph - (tf(v) / yMax) * ph;

    ctx.lineWidth = 1;
    ctx.strokeStyle = GRID;
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const t of ticks) {
      const y = Math.round(pad.t + ph - (t.v / yMax) * ph) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(w - pad.r, y);
      ctx.stroke();
      ctx.fillText(t.label, pad.l - 6, y);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xt = [...new Set([0, Math.floor((n - 1) / 2), n - 1])];
    for (const i of xt) {
      const x = Math.min(Math.max(xOf(i), pad.l + 18), w - pad.r - 18);
      ctx.fillText(`gen ${history[i].gen}`, x, pad.t + ph + 6);
    }

    // Area di bawah garis rata-rata
    ctx.beginPath();
    ctx.moveTo(xOf(0), pad.t + ph);
    history.forEach((r, i) => ctx.lineTo(xOf(i), yOf(r.avg)));
    ctx.lineTo(xOf(n - 1), pad.t + ph);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,179,71,0.07)';
    ctx.fill();

    this.line(history, 'avg', xOf, yOf, AVG, 1.5);
    this.line(history, 'best', xOf, yOf, BEST, 2);

    const last = history[n - 1];
    ctx.textAlign = 'start';
    ctx.textBaseline = 'middle';
    let x = pad.l;
    for (const [label, color, val] of [
      ['TERBAIK', BEST, last.best],
      ['RATA-RATA', AVG, last.avg],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + 4, 12, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.ink;
      const txt = `${label} ${fmt(val)}`;
      ctx.fillText(txt, x + 12, 12);
      x += 12 + ctx.measureText(txt).width + 16;
    }
    ctx.textBaseline = 'alphabetic';
  }

  line(history, key, xOf, yOf, color, width) {
    const { ctx } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    history.forEach((r, i) => (i ? ctx.lineTo(xOf(i), yOf(r[key])) : ctx.moveTo(xOf(i), yOf(r[key]))));
    ctx.stroke();
    if (history.length === 1) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(xOf(0), yOf(history[0][key]), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function downsample(h, max) {
  if (h.length <= max) return h;
  const out = [];
  const size = h.length / max;
  for (let b = 0; b < max; b++) {
    const s = Math.floor(b * size);
    const e = Math.max(s + 1, Math.floor((b + 1) * size));
    let best = -Infinity;
    let avg = 0;
    for (let i = s; i < e; i++) {
      if (h[i].best > best) best = h[i].best;
      avg += h[i].avg;
    }
    out.push({ gen: h[e - 1].gen, best, avg: avg / (e - s) });
  }
  return out;
}

function niceStep(raw) {
  if (raw <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

export function fmt(v) {
  if (!Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (a >= 1e4) return (v / 1e3).toFixed(0) + 'k';
  if (a >= 1e3) return (v / 1e3).toFixed(1) + 'k';
  return Math.round(v).toString();
}

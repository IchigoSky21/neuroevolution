// Visualisasi topologi NEAT agen terdepan. Kolom = kedalaman node (jalur terpanjang dari input),
// garis = koneksi aktif (hijau +, merah −, tebal = |w|), isi node = aktivasi saat ini.
import { C, font } from '../theme.js';

const POS = [92, 242, 154]; // = C.phos
const NEG = [255, 111, 97]; // = C.coral
const FONT = font(10);
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;

// measureText cukup sekali per set label (labels array milik env, referensinya stabil)
let widthCache = new WeakMap();
// Dipanggil setelah font web selesai dimuat (lebar teks berubah)
export function resetLabelWidths() {
  widthCache = new WeakMap();
}
function labelWidth(ctx, labels) {
  let w = widthCache.get(labels);
  if (w === undefined) {
    w = Math.max(ctx.measureText('bias 1.00').width, ...labels.map((s) => ctx.measureText(`${s} -0.00`).width));
    widthCache.set(labels, w);
  }
  return w;
}

export function drawNetwork(canvas, net, inputLabels, outputLabels, dprCap = 2) {
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  const rect = canvas.getBoundingClientRect();
  const W = rect.width;
  const H = rect.height;
  const pw = Math.max(1, Math.round(W * dpr));
  const ph = Math.max(1, Math.round(H * dpr));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.font = FONT;

  const { nIn, size, depth, maxDepth, values, edgeSrc, edgeDst, edgeW, outStart, outEnd } = net.layout();
  const padL = labelWidth(ctx, inputLabels) + 22;
  const padR = labelWidth(ctx, outputLabels) + 22;
  const padY = 14;

  const cols = Array.from({ length: maxDepth + 1 }, () => []);
  for (let k = 0; k < size; k++) cols[depth[k]].push(k);
  const maxN = Math.max(...cols.map((c) => c.length));
  const spacing = (H - 2 * padY) / Math.max(1, maxN - 1);
  const radius = Math.max(3, Math.min(9, spacing / 2.6));
  const px = new Float32Array(size);
  const py = new Float32Array(size);
  cols.forEach((col, d) => {
    const x = padL + (d / maxDepth) * (W - padL - padR);
    const y0 = H / 2 - ((col.length - 1) * spacing) / 2;
    col.forEach((k, j) => {
      px[k] = x;
      py[k] = y0 + j * spacing;
    });
  });

  for (let e = 0; e < edgeSrc.length; e++) {
    const s = edgeSrc[e];
    const d = edgeDst[e];
    const w = edgeW[e];
    const strength = Math.min(1, Math.abs(w) / 2);
    const signal = Math.min(1, Math.abs(values[s]) + 0.15);
    ctx.strokeStyle = rgba(w >= 0 ? POS : NEG, 0.08 + 0.7 * strength * signal);
    ctx.lineWidth = 0.5 + Math.min(2.4, Math.abs(w) * 0.9);
    ctx.beginPath();
    ctx.moveTo(px[s], py[s]);
    ctx.lineTo(px[d], py[d]);
    ctx.stroke();
  }

  // Output "dipilih": argmax (multi-output) atau > 0.5 (single output). Car: kedua output kontinu.
  let chosen = -1;
  if (outEnd - outStart === 1) chosen = values[outStart] > 0.5 ? outStart : -1;
  else if (outputLabels[0] !== 'setir') {
    chosen = outStart;
    for (let k = outStart + 1; k < outEnd; k++) if (values[k] > values[chosen]) chosen = k;
  }

  ctx.textBaseline = 'middle';
  for (let k = 0; k < size; k++) {
    const v = values[k];
    const picked = k === chosen;
    ctx.fillStyle = C.screen;
    ctx.beginPath();
    ctx.arc(px[k], py[k], radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(v >= 0 ? POS : NEG, 0.12 + 0.88 * Math.min(1, Math.abs(v)));
    ctx.fill();
    ctx.lineWidth = picked ? 2.5 : 1;
    ctx.strokeStyle = picked ? C.amber : k >= outEnd ? C.amber : '#3B4440';
    if (k >= outEnd && !picked) ctx.setLineDash([2, 2]);
    ctx.stroke();

    ctx.setLineDash([]);
    if (k <= nIn) {
      ctx.fillStyle = C.inkDim;
      ctx.textAlign = 'right';
      ctx.fillText(`${k < nIn ? inputLabels[k] : 'bias'} ${v.toFixed(2)}`, px[k] - radius - 6, py[k]);
    } else if (k < outEnd) {
      ctx.fillStyle = picked ? C.amber : C.inkDim;
      ctx.textAlign = 'left';
      ctx.fillText(`${outputLabels[k - outStart]} ${v.toFixed(2)}`, px[k] + radius + 6, py[k]);
    }
  }
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
}

// Stacked area komposisi species per generasi (maks 300 generasi terakhir).
// Hanya digambar ulang saat ada generasi baru → biayanya hampir nol per frame.
export const speciesColor = (id) => `hsl(${(id * 137.508) % 360} 62% 58%)`;
const MINOR = 0.03;

export function drawSpecies(canvas, speciesHistory, dprCap = 2) {
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  const r = canvas.getBoundingClientRect();
  const W = r.width;
  const H = r.height;
  const pw = Math.max(1, Math.round(W * dpr));
  const ph = Math.max(1, Math.round(H * dpr));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';

  const n = speciesHistory.length;
  if (!n) {
    ctx.fillStyle = '#8b9bb0';
    ctx.textAlign = 'center';
    ctx.fillText('Menunggu generasi pertama selesai…', W / 2, H / 2);
    ctx.textAlign = 'start';
    return;
  }

  const top = 4;
  const bottom = 18;
  const h = H - top - bottom;
  const colW = W / n;
  for (let g = 0; g < n; g++) {
    const entries = speciesHistory[g];
    let total = 0;
    for (const [, size] of entries) total += size;
    let y = top + h;
    const x = Math.floor(g * colW);
    const w = Math.ceil((g + 1) * colW) - x;
    // Urut id supaya pita species kontinu antar generasi. Species mini (< 3%) — biasanya
    // mutan tunggal yang hanya hidup 1 generasi — digabung jadi pita abu-abu "lainnya" di atas.
    let minor = 0;
    for (const [id, size] of [...entries].sort((a, b) => a[0] - b[0])) {
      if (size / total < MINOR) {
        minor += size;
        continue;
      }
      const bh = (size / total) * h;
      ctx.fillStyle = speciesColor(id);
      ctx.fillRect(x, y - bh, w, bh);
      y -= bh;
    }
    if (minor) {
      ctx.fillStyle = '#3a4a5e';
      ctx.fillRect(x, top, w, y - top);
    }
  }

  ctx.fillStyle = '#8b9bb0';
  ctx.textBaseline = 'bottom';
  const left = `${n} gen terakhir · abu-abu = species < 3%`;
  const right = `${speciesHistory[n - 1].length} species`;
  ctx.fillText(left, 0, H);
  if (ctx.measureText(left).width + ctx.measureText(right).width + 12 < W) {
    ctx.textAlign = 'right';
    ctx.fillText(right, W, H);
  }
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
}

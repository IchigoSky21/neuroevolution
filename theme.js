// Token visual "lab instrument" yang dipakai bersama oleh semua canvas (arena, grafik, topologi, species).
// Nilai warna sama dengan variabel CSS di style.css.
export const C = {
  screen: '#060B08', // permukaan layar
  track: '#0B1611', // permukaan lintasan / area aktif
  grat: 'rgba(92,242,154,0.06)', // garis graticule
  gratAxis: 'rgba(92,242,154,0.14)', // sumbu tengah graticule
  phos: '#5CF29A', // CH1: fitness terbaik, bobot positif, struktur arena
  phosHi: '#B9FFD8',
  phosDim: 'rgba(92,242,154,0.35)',
  phosFaint: 'rgba(92,242,154,0.08)',
  amber: '#FFB347', // CH2: rata-rata, agen terdepan
  amberDim: 'rgba(255,179,71,0.3)',
  coral: '#FF6F61', // bobot negatif
  ink: '#D8E0D9',
  inkDim: '#8A968E',
  off: '#2A302D',
};

export const FONT_FAMILY = "'Martian Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
export const font = (px, weight = 400) => `${weight} ${px}px ${FONT_FAMILY}`;

// Warna species: hanya nada "fosfor" yang serasi, berputar sesuai id
const SPECIES = ['#5CF29A', '#FFB347', '#5FD3F3', '#E3DD6F', '#A99BFF', '#FF8FA3', '#7FE0C8', '#F2A65A'];
export const speciesColor = (id) => SPECIES[id % SPECIES.length];

// Layer statis (latar, graticule, lintasan) digambar sekali ke canvas offscreen
export function makeLayer(w, h, scale, draw) {
  const pw = Math.round(w * scale);
  const ph = Math.round(h * scale);
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(pw, ph) : document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  const g = c.getContext('2d');
  g.scale(scale, scale);
  draw(g);
  return c;
}

// Graticule ala osiloskop: kisi per divisi + sumbu tengah dengan tick kecil
export function drawGraticule(g, w, h, div) {
  g.fillStyle = C.screen;
  g.fillRect(0, 0, w, h);
  g.lineWidth = 1;
  g.strokeStyle = C.grat;
  g.beginPath();
  for (let x = div; x < w; x += div) {
    g.moveTo(Math.round(x) + 0.5, 0);
    g.lineTo(Math.round(x) + 0.5, h);
  }
  for (let y = div; y < h; y += div) {
    g.moveTo(0, Math.round(y) + 0.5);
    g.lineTo(w, Math.round(y) + 0.5);
  }
  g.stroke();

  const cx = Math.round(w / 2) + 0.5;
  const cy = Math.round(h / 2) + 0.5;
  g.strokeStyle = C.gratAxis;
  g.beginPath();
  g.moveTo(cx, 0);
  g.lineTo(cx, h);
  g.moveTo(0, cy);
  g.lineTo(w, cy);
  const t = div / 5;
  for (let x = 0; x < w; x += t) {
    g.moveTo(Math.round(x) + 0.5, cy - 3);
    g.lineTo(Math.round(x) + 0.5, cy + 3);
  }
  for (let y = 0; y < h; y += t) {
    g.moveTo(cx - 3, Math.round(y) + 0.5);
    g.lineTo(cx + 3, Math.round(y) + 0.5);
  }
  g.stroke();
}

// Label HUD kecil di dalam layar: pasangan [label, nilai] dengan jarak tetap, tanpa pemisah titik
export function drawHud(ctx, x, y, pairs) {
  ctx.textBaseline = 'alphabetic';
  // Ukur dulu, lalu beri latar gelap supaya teks tetap terbaca walau tertimpa pipa/lintasan
  let w = 0;
  for (const [label, value] of pairs) {
    ctx.font = font(10, 500);
    w += ctx.measureText(label).width + 6;
    ctx.font = font(13, 500);
    w += ctx.measureText(value).width + 18;
  }
  ctx.fillStyle = 'rgba(6,11,8,0.82)';
  ctx.fillRect(x - 8, y - 17, w - 18 + 16, 24);
  let cx = x;
  for (const [label, value] of pairs) {
    ctx.font = font(10, 500);
    ctx.fillStyle = C.inkDim;
    ctx.fillText(label, cx, y);
    cx += ctx.measureText(label).width + 6;
    ctx.font = font(13, 500);
    ctx.fillStyle = C.ink;
    ctx.fillText(value, cx, y);
    cx += ctx.measureText(value).width + 18;
  }
}

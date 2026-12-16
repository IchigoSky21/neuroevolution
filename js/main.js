import { Neat, Network } from './neat.js';
import { FlappyEnv } from './games/flappy.js';
import { SnakeEnv } from './games/snake.js';
import { CarEnv } from './games/car.js';
import { FitnessChart } from './viz/chart.js';
import { drawNetwork } from './viz/netviz.js';
import { drawSpecies } from './viz/species.js';
import * as store from './storage.js';
import * as perf from './perf.js';
import { C, font } from './theme.js';
import { resetLabelWidths } from './viz/netviz.js';

const BASE = {
  flappy: { populationSize: 150, weightPower: 0.5, addNodeRate: 0.03, addConnRate: 0.08, targetSpecies: 6 },
  snake: { populationSize: 250, weightPower: 0.4, addNodeRate: 0.03, addConnRate: 0.1, targetSpecies: 6 },
  car: { populationSize: 120, weightPower: 0.5, addNodeRate: 0.03, addConnRate: 0.08, targetSpecies: 6 },
};
const ENVS = { flappy: FlappyEnv, snake: SnakeEnv, car: CarEnv };
// Spesifikasi tiap game, ditampilkan sebagai daftar Input / Output / Fitness di bawah arena
const INFO = {
  flappy: {
    label: 'Flappy',
    input: '5 nilai: tinggi, kecepatan, jarak ke pipa berikutnya, serta jarak ke tepi atas dan bawah celah.',
    output: 'Mengepak jika nilai keluaran di atas 0,5.',
    fitness: 'Lama bertahan + 60 per pipa, dikurangi jarak dari tengah celah saat jatuh.',
  },
  snake: {
    label: 'Snake',
    input: '9 nilai relatif terhadap arah kepala: bahaya di kiri, depan, kanan; jarak ke rintangan; posisi makanan; panjang tubuh.',
    output: 'Belok kiri, lurus, atau belok kanan (keluaran tertinggi menang).',
    fitness: 'Langkah + 500 per makanan + 50 × makanan². Mati jika 120 langkah tanpa makan.',
  },
  car: {
    label: 'Car',
    input: '6 nilai: lima sensor jarak ke tepi lintasan dan kecepatan saat ini.',
    output: 'Arah setir dan gas atau rem.',
    fitness: 'Checkpoint × 10 + bonus kecepatan rata-rata + 500 jika menyelesaikan 3 lap.',
  },
};
const NEAT_NOTE =
  'Semua agen mulai tanpa neuron hidden. Neuron dan koneksi tumbuh lewat mutasi, dan species melindungi struktur baru sampai sempat berkembang.';

function renderInfo(game) {
  const i = INFO[game];
  const dl = $('gameInfo');
  dl.replaceChildren();
  for (const [term, text] of [
    ['Input', i.input],
    ['Output', i.output],
    ['Fitness', i.fitness],
    ['NEAT', NEAT_NOTE],
  ]) {
    const dt = document.createElement('dt');
    dt.textContent = term;
    const dd = document.createElement('dd');
    dd.textContent = text;
    dl.append(dt, dd);
  }
  $('arenaTag').textContent = i.label;
}

const $ = (id) => document.getElementById(id);
window.__neuroReady = true; // dibaca script inline di index.html (deteksi modul gagal dimuat)

// Error apa pun ditampilkan di banner, bukan cuma diam-diam di console
let fatal = false;
function showFatal(msg) {
  const el = $('errorBanner');
  el.textContent = `Terjadi error: ${msg}. Coba muat ulang halaman; kalau berulang, klik "Default" di Hyperparameter.`;
  el.hidden = false;
}
// Abaikan error dari script luar (mis. ekstensi browser) yang muncul sebagai "Script error."
window.addEventListener('error', (e) => {
  if (e.filename && e.filename.startsWith(location.origin)) showFatal(e.message);
});
window.addEventListener('unhandledrejection', (e) => showFatal(String(e.reason)));

const gameCanvas = $('game');
const gctx = gameCanvas.getContext('2d');
const netCanvas = $('net');
const speciesCanvas = $('species');

// ---------- Profil performa ----------
const autoLite = perf.detectLowEnd();
let lite = perf.loadLitePref() ?? autoLite;
let P = perf.profile(lite);
const chart = new FitnessChart($('chart'), P.dprCap);

function defaults(game) {
  const b = BASE[game];
  return { ...b, populationSize: Math.max(20, Math.round((b.populationSize * P.popScale) / 10) * 10) };
}

const sessions = {};
let active = null;
let paused = false;
let speed = 1;
let turbo = false;
let vizDirty = true;
let lastHistLen = -1;
let frame = 0;

// ---------- Session (state training per game) ----------
function createSession(game, cfg, seedGenome = null) {
  const env = new ENVS[game]();
  env.maxGhosts = P.maxGhosts;
  const neat = new Neat({ ...cfg, nIn: env.inputSize, nOut: env.outputSize });
  if (seedGenome) neat.seedFrom(seedGenome);
  const s = { game, env, neat, cfg: { ...cfg }, nets: null, bestScore: 0 };
  startGeneration(s);
  return s;
}

function startGeneration(s) {
  s.nets = s.neat.genomes.map((g) => new Network(g));
  s.env.reset(s.nets.length, s.neat.generation);
}

function endGeneration(s) {
  const n = s.nets.length;
  const fit = new Array(n);
  const scores = new Array(n);
  for (let i = 0; i < n; i++) {
    fit[i] = s.env.fitness(i);
    scores[i] = s.env.score(i);
  }
  s.neat.evolve(fit, scores);
  s.bestScore = Math.max(s.bestScore, ...scores);
  startGeneration(s);
}

function advance(s) {
  if (!s.env.step(s.nets)) return false;
  endGeneration(s);
  return true;
}

// Resolusi canvas game mengikuti layar (tajam di HP high-DPI), maks 2×; mode hemat selalu 1×
let gameScale = 1;
let scaleCap = 2; // turun ke 1 otomatis kalau menggambar terlalu mahal (resolusi dinamis)
function sizeGameCanvas() {
  const env = active.env;
  const cssW = gameCanvas.clientWidth || env.width;
  const ideal = Math.round((((window.devicePixelRatio || 1) * cssW) / env.width) * 4) / 4;
  const want = lite ? 1 : Math.min(scaleCap, Math.max(1, ideal));
  const w = Math.round(env.width * want);
  const h = Math.round(env.height * want);
  if (gameCanvas.width !== w || gameCanvas.height !== h) {
    gameCanvas.width = w;
    gameCanvas.height = h;
  }
  gameScale = want;
  env.renderScale = want;
}

function switchGame(game) {
  sessions[game] ??= createSession(game, defaults(game));
  active = sessions[game];
  // set ukuran logis dulu supaya aspect ratio CSS benar sebelum mengukur clientWidth
  gameCanvas.width = active.env.width;
  gameCanvas.height = active.env.height;
  gameCanvas.parentElement.style.setProperty('--ar', String(active.env.width / active.env.height));
  sizeGameCanvas();
  document.body.dataset.game = game;
  document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.game === game)));
  renderInfo(game);
  fillForm(active.cfg);
  setMsg('genomeMsg', '');
  setMsg('hpMsg', '');
  vizDirty = true;
}

// ---------- Main loop ----------
// ---------- Pengaman performa berbasis pengukuran nyata ----------
// drawEMA  : rata-rata waktu menggambar per frame → budget Turbo dikurangi sebesar itu
// frameEMA : rata-rata jarak antar frame → kalau terus > 24 ms (< ~40 fps), mode hemat dinyalakan otomatis
let drawEMA = 4;
let frameEMA = 16.7;
let lastT = 0;
let slowFrames = 0;
let heavyDraw = 0;
let turboAdapt = 1; // pengali budget Turbo, diatur dari jarak antar frame yang sebenarnya

function watchPerformance(now) {
  if (lastT) frameEMA = frameEMA * 0.95 + Math.min(100, now - lastT) * 0.05;
  lastT = now;
  // Rasterisasi canvas tidak terlihat dari waktu JS, jadi budget Turbo dikendalikan dari fps nyata
  if (turbo) turboAdapt = frameEMA > 18 ? Math.max(0.1, turboAdapt * 0.97) : Math.min(1, turboAdapt * 1.01);
  // Resolusi dinamis (berlaku juga kalau user memilih mode normal manual): kalau masih berat
  // padahal budget Turbo sudah minimum (atau tidak sedang Turbo), turunkan canvas game ke 1×
  const starved = !turbo || turboAdapt <= 0.12;
  heavyDraw = gameScale > 1 && frameEMA > 22 && starved ? heavyDraw + 1 : 0;
  if (heavyDraw > 60) {
    scaleCap = 1;
    heavyDraw = 0;
    sizeGameCanvas();
  }
  const userChose = perf.loadLitePref() !== null;
  if (lite || userChose || document.hidden) {
    slowFrames = 0;
    return;
  }
  slowFrames = frameEMA > 24 ? slowFrames + 1 : 0;
  if (slowFrames > 120) {
    applyLite(true, false);
    $('liteHint').textContent = '(otomatis: fps rendah)';
    setMsg('hpMsg', 'Perangkat terasa berat, mode hemat dinyalakan otomatis. Bisa dimatikan manual.', 'ok');
  }
}

// Hook diagnostik ringan — ketik __neuroStats() di console browser untuk melihat beban per frame
window.__neuroStats = () => ({
  drawMs: +drawEMA.toFixed(2),
  frameMs: +frameEMA.toFixed(2),
  gameScale,
  turboAdapt: +turboAdapt.toFixed(2),
  lite,
  generation: active?.neat.generation,
});

function tick(now) {
  if (fatal) return;
  try {
    frame++;
    watchPerformance(now);
    step(active);
    const t = performance.now();
    draw(active);
    drawEMA = drawEMA * 0.9 + (performance.now() - t) * 0.1;
    requestAnimationFrame(tick);
  } catch (err) {
    // Hentikan loop supaya error tidak berulang 60× per detik
    fatal = true;
    showFatal(err?.message || String(err));
    console.error(err);
  }
}

function step(s) {
  if (paused) return;
  if (turbo) {
    // Time-budget: langkah sebanyak mungkin dalam batas ms per frame.
    // Mode hemat: berhenti di pergantian generasi supaya kerja evolve tidak menumpuk di frame yang sama.
    // Budget menyusut otomatis kalau menggambar sudah mahal → total frame tetap ±16 ms
    const budget = Math.max(1, Math.min(P.turboBudget * turboAdapt, 14 - drawEMA));
    const t0 = performance.now();
    do {
      for (let k = 0; k < P.turboChunk; k++) if (advance(s) && P.breakOnGen) return;
    } while (performance.now() - t0 < budget);
  } else {
    for (let k = 0; k < speed; k++) advance(s);
  }
}

function draw(s) {
  const leader = s.env.leader();
  gctx.setTransform(gameScale, 0, 0, gameScale, 0, 0);
  s.env.render(gctx, leader);
  if (turbo) drawBadge('TURBO');
  else if (paused) drawBadge('JEDA');

  const net = s.nets[leader];
  if (frame % P.netEvery === 0) {
    net.predict(s.env.inputOf(leader));
    drawNetwork(netCanvas, net, s.env.inputLabels, s.env.outputLabels, P.dprCap);
  }
  if (vizDirty || s.neat.history.length !== lastHistLen) {
    chart.draw(s.neat.history);
    drawSpecies(speciesCanvas, s.neat.speciesHistory, P.dprCap);
    lastHistLen = s.neat.history.length;
    vizDirty = false;
  }
  if (frame % P.statsEvery === 0) updateStats(s, net, leader);
}

// Indikator status di pojok layar: lampu kecil + teks, warnanya sama dengan LED saklar
function drawBadge(text) {
  const W = active.env.width; // koordinat logis (canvas sudah di-scale)
  const color = turbo ? C.amber : C.ink;
  gctx.font = font(10, 600);
  const w = gctx.measureText(text).width + 26;
  gctx.fillStyle = 'rgba(6,11,8,0.85)';
  gctx.fillRect(W - w - 12, 12, w, 22);
  gctx.strokeStyle = turbo ? C.amberDim : 'rgba(216,224,217,0.25)';
  gctx.lineWidth = 1;
  gctx.strokeRect(W - w - 11.5, 12.5, w - 1, 21);
  gctx.fillStyle = color;
  gctx.beginPath();
  gctx.arc(W - w - 1, 23, 3, 0, Math.PI * 2);
  gctx.fill();
  gctx.fillText(text, W - w + 6, 27);
}

function updateStats(s, net, leader) {
  const h = s.neat.history;
  $('stGen').textContent = String(s.neat.generation).padStart(4, '0');
  $('stAlive').textContent = `${s.env.aliveCount}/${s.nets.length}`;
  $('stScore').textContent = s.env.score(leader);
  $('stBestScore').textContent = s.bestScore;
  $('stSpecies').textContent = h.length ? h[h.length - 1].species : '–';
  $('stNet').textContent = `${net.hiddenCount} / ${net.connCount}`;
}

// ---------- Controls ----------
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => switchGame(t.dataset.game)));

function setPaused(v) {
  paused = v;
  // Ikon menunjukkan aksi berikutnya: saat jeda tampil "play", saat berjalan tampil "pause"
  $('pauseIcon').setAttribute('href', paused ? '#i-play' : '#i-pause');
  $('btnPause').setAttribute('aria-label', paused ? 'Lanjutkan' : 'Jeda');
  $('btnPause').setAttribute('aria-pressed', String(paused));
}
$('btnPause').addEventListener('click', () => setPaused(!paused));
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    setPaused(!paused);
  }
});

$('speed').addEventListener('input', (e) => {
  speed = Number(e.target.value);
  $('speedVal').textContent = `×${speed}`;
});
$('turbo').addEventListener('change', (e) => {
  turbo = e.target.checked;
  $('speed').disabled = turbo;
});
$('logScale').addEventListener('change', (e) => {
  chart.log = e.target.checked;
  vizDirty = true;
});
window.addEventListener('resize', () => {
  vizDirty = true;
  if (active) sizeGameCanvas();
});

function applyLite(v, persist) {
  lite = v;
  P = perf.profile(lite);
  chart.dprCap = P.dprCap;
  for (const s of Object.values(sessions)) s.env.maxGhosts = P.maxGhosts;
  if (persist) perf.saveLitePref(lite);
  if (active) sizeGameCanvas();
  $('lite').checked = lite;
  $('liteHint').textContent = autoLite && perf.loadLitePref() === null ? '(otomatis)' : '';
  vizDirty = true;
}
$('lite').addEventListener('change', (e) => {
  applyLite(e.target.checked, true);
  setMsg(
    'hpMsg',
    `Mode hemat ${lite ? 'aktif' : 'mati'}. Populasi default (${defaults(active.game).populationSize}) berlaku saat klik "Default".`,
    'ok',
  );
});

// ---------- Hyperparameter ----------
function fillForm(cfg) {
  $('hpPop').value = cfg.populationSize;
  $('hpWeight').value = cfg.weightPower;
  $('hpAddNode').value = cfg.addNodeRate;
  $('hpAddConn').value = cfg.addConnRate;
  $('hpSpecies').value = cfg.targetSpecies;
  $('restartNote').hidden = true;
  $('popWarn').hidden = true;
}

function readForm() {
  const v = (id) => Number($(id).value);
  const cfg = {
    populationSize: v('hpPop'),
    weightPower: v('hpWeight'),
    addNodeRate: v('hpAddNode'),
    addConnRate: v('hpAddConn'),
    targetSpecies: v('hpSpecies'),
  };
  if (!Number.isInteger(cfg.populationSize) || cfg.populationSize < 10 || cfg.populationSize > 1000) {
    return 'Populasi harus 10–1000.';
  }
  if (!(cfg.weightPower > 0 && cfg.weightPower <= 3)) return 'Mutasi bobot harus 0–3.';
  if (!(cfg.addNodeRate >= 0 && cfg.addNodeRate <= 0.5)) return 'Peluang tambah neuron harus 0–0.5.';
  if (!(cfg.addConnRate >= 0 && cfg.addConnRate <= 0.5)) return 'Peluang tambah koneksi harus 0–0.5.';
  if (!Number.isInteger(cfg.targetSpecies) || cfg.targetSpecies < 1 || cfg.targetSpecies > 30) {
    return 'Target species harus 1–30.';
  }
  return cfg;
}

['hpWeight', 'hpAddNode', 'hpAddConn', 'hpSpecies'].forEach((id) =>
  $(id).addEventListener('change', () => {
    const cfg = readForm();
    if (typeof cfg === 'string') return setMsg('hpMsg', cfg, 'err');
    active.neat.updateLive(cfg);
    Object.assign(active.cfg, { ...cfg, populationSize: active.cfg.populationSize });
    setMsg('hpMsg', 'Diterapkan mulai generasi berikutnya.', 'ok');
  }),
);
$('hpPop').addEventListener('input', () => {
  $('restartNote').hidden = false;
  $('popWarn').hidden = !(lite && Number($('hpPop').value) > 200);
});

$('btnApply').addEventListener('click', () => {
  const cfg = readForm();
  if (typeof cfg === 'string') return setMsg('hpMsg', cfg, 'err');
  sessions[active.game] = createSession(active.game, cfg);
  switchGame(active.game);
  setMsg('hpMsg', 'Training dimulai ulang dengan konfigurasi baru.', 'ok');
});
$('btnDefaults').addEventListener('click', () => {
  sessions[active.game] = createSession(active.game, defaults(active.game));
  switchGame(active.game);
  setMsg('hpMsg', 'Kembali ke default & restart.', 'ok');
});

// ---------- Genome save / load ----------
function currentBestData() {
  const best = active.neat.bestEver;
  if (!best.genome) {
    setMsg('genomeMsg', 'Belum ada genome — tunggu minimal 1 generasi selesai.', 'err');
    return null;
  }
  return store.buildGenomeData(active.game, best);
}

function applyGenome(data, source) {
  const err = store.validateGenome(data, active.env);
  if (err) return setMsg('genomeMsg', err, 'err');
  sessions[active.game] = createSession(active.game, active.cfg, store.genomeFromData(data));
  switchGame(active.game);
  setMsg(
    'genomeMsg',
    `${source}: populasi di-seed dari genome gen ${data.generation} (skor ${data.score}, ${data.hidden.length} neuron hidden).`,
    'ok',
  );
}

$('btnSave').addEventListener('click', () => {
  const data = currentBestData();
  if (!data) return;
  const ok = store.saveLocal(data);
  setMsg(
    'genomeMsg',
    ok ? `Tersimpan di browser (gen ${data.generation}, skor ${data.score}).` : 'Gagal menyimpan (localStorage diblokir?). Pakai Export.',
    ok ? 'ok' : 'err',
  );
});
$('btnLoad').addEventListener('click', () => {
  const data = store.loadLocal(active.game);
  if (!data) return setMsg('genomeMsg', 'Belum ada genome tersimpan untuk game ini.', 'err');
  applyGenome(data, 'Load');
});
$('btnExport').addEventListener('click', () => {
  const data = currentBestData();
  if (data) store.downloadJSON(data, `${data.game}-neat-gen${data.generation}.json`);
});
$('fileImport').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    applyGenome(await store.readJSONFile(file), 'Import');
  } catch {
    setMsg('genomeMsg', 'File bukan JSON yang valid (atau > 2 MB).', 'err');
  }
});

function setMsg(id, text, kind = '') {
  const el = $(id);
  el.textContent = text;
  el.dataset.kind = kind;
}

// ---------- Start ----------
// Font web dimuat async: setelah siap, ukur ulang label & gambar ulang semua canvas
document.fonts?.ready.then(() => {
  resetLabelWidths();
  vizDirty = true;
});

applyLite(lite, false);
switchGame('flappy');
requestAnimationFrame(tick);

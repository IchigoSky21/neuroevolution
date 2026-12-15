import { Genome, Network } from './neat.js';

// v2 = genome NEAT. Key baru supaya file/genome v1 (GA lama) tidak termuat diam-diam.
const key = (game) => `neuroevo2:${game}`;
const MAX_HIDDEN = 500;
const MAX_CONNS = 5000;

export function buildGenomeData(game, best) {
  const g = best.genome;
  return {
    format: 'neuroevo-neat',
    version: 2,
    game,
    nIn: g.nIn,
    nOut: g.nOut,
    hidden: [...g.hidden],
    // [in, out, weight, enabled(0/1), innovation] — ringkas dibanding objek
    conns: g.conns.map((c) => [c.in, c.out, Math.round(c.w * 1e5) / 1e5, c.en ? 1 : 0, c.innov]),
    fitness: best.fitness,
    score: best.score,
    generation: best.generation,
    savedAt: new Date().toISOString(),
  };
}

export function genomeFromData(data) {
  const conns = data.conns.map(([a, b, w, en, innov]) => ({ in: a, out: b, w, en: en === 1, innov }));
  conns.sort((x, y) => x.innov - y.innov);
  return new Genome(data.nIn, data.nOut, [...data.hidden], conns);
}

// localStorage bisa melempar error (mode private / kuota penuh) → selalu dibungkus try/catch
export function saveLocal(data) {
  try {
    localStorage.setItem(key(data.game), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadLocal(game) {
  try {
    const raw = localStorage.getItem(key(game));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function downloadJSON(data, filename) {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readJSONFile(file) {
  if (file.size > 2_000_000) throw new Error('too big');
  return JSON.parse(await file.text());
}

const isInt = (n) => Number.isInteger(n) && n >= 0;

// Kembalikan pesan error (string) atau null jika valid
export function validateGenome(data, env) {
  if (data?.format === 'neuroevo-genome') return 'Ini genome versi lama (GA). Versi ini memakai NEAT — latih ulang ya.';
  if (!data || data.format !== 'neuroevo-neat' || data.version !== 2) return 'Format file tidak dikenal.';
  if (data.game !== env.name) return `Genome ini untuk "${data.game}", bukan "${env.name}".`;
  if (data.nIn !== env.inputSize || data.nOut !== env.outputSize) return 'Ukuran input/output tidak cocok.';
  const firstHidden = data.nIn + 1 + data.nOut;
  const { hidden, conns } = data;
  if (!Array.isArray(hidden) || hidden.length > MAX_HIDDEN || !hidden.every((h) => isInt(h) && h >= firstHidden)) {
    return 'Daftar node hidden tidak valid.';
  }
  if (new Set(hidden).size !== hidden.length) return 'Ada node hidden duplikat.';
  if (!Array.isArray(conns) || !conns.length || conns.length > MAX_CONNS) return 'Daftar koneksi tidak valid.';
  const hs = new Set(hidden);
  const innovs = new Set();
  for (const c of conns) {
    if (!Array.isArray(c) || c.length !== 5) return 'Format koneksi tidak valid.';
    const [a, b, w, en, innov] = c;
    const srcOk = isInt(a) && (a <= data.nIn || hs.has(a));
    const dstOk = isInt(b) && ((b > data.nIn && b < firstHidden) || hs.has(b));
    if (!srcOk || !dstOk || !Number.isFinite(w) || (en !== 0 && en !== 1) || !isInt(innov)) {
      return 'Isi koneksi tidak valid.';
    }
    if (innovs.has(innov)) return 'Innovation number duplikat.';
    innovs.add(innov);
  }
  try {
    new Network(genomeFromData(data)); // menangkap siklus
  } catch (e) {
    return `Genome tidak bisa dijalankan: ${e.message}`;
  }
  return null;
}

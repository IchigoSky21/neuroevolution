import { gaussian } from './rng.js';

/**
 * NEAT (NeuroEvolution of Augmenting Topologies) — Stanley & Miikkulainen, 2002.
 * Topologi DAN bobot ikut berevolusi:
 *  - mulai minimal (input+bias terhubung langsung ke output, tanpa hidden)
 *  - mutasi add-node / add-connection menumbuhkan struktur
 *  - innovation number menyelaraskan gen saat crossover
 *  - speciation + fitness sharing melindungi struktur baru yang belum "matang"
 *
 * Id node: 0..nIn-1 = input, nIn = bias, nIn+1..nIn+nOut = output, sisanya hidden.
 * Hanya feedforward: koneksi yang membentuk siklus ditolak saat mutasi.
 */

const MAX_W = 8;
const KEY = 1_000_003;

export const DEFAULT_NEAT = {
  populationSize: 150,
  weightPower: 0.5, // simpangan baku perturbasi bobot
  weightMutRate: 0.8,
  addNodeRate: 0.03,
  addConnRate: 0.08,
  toggleRate: 0.01,
  crossoverRate: 0.75,
  targetSpecies: 6, // threshold kompatibilitas menyesuaikan diri ke target ini
  compatThreshold: 3,
  c1: 1, // bobot gen disjoint/excess
  c3: 0.4, // bobot selisih rata-rata weight
  stagnation: 15, // species tanpa kemajuan N generasi dihapus
  survival: 0.3, // proporsi teratas tiap species yang boleh jadi induk
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const HISTORY_CAP = 4000;

export function compactHistory(h) {
  const out = [];
  for (let i = 0; i + 1 < h.length; i += 2) {
    const a = h[i];
    const b = h[i + 1];
    out.push({
      gen: b.gen,
      best: Math.max(a.best, b.best),
      avg: (a.avg + b.avg) / 2,
      bestScore: Math.max(a.bestScore, b.bestScore),
      species: b.species,
    });
  }
  if (h.length % 2) out.push(h[h.length - 1]);
  return out;
}

export class InnovationTracker {
  constructor(firstHidden) {
    this.conn = new Map();
    this.split = new Map();
    this.nextInnov = 0;
    this.nextNode = firstHidden;
  }

  connInnov(a, b) {
    const k = a * KEY + b;
    let v = this.conn.get(k);
    if (v === undefined) {
      v = this.nextInnov++;
      this.conn.set(k, v);
    }
    return v;
  }

  // Split koneksi yang sama di genome berbeda → id node yang sama (penting untuk crossover)
  splitNode(innov) {
    let v = this.split.get(innov);
    if (v === undefined) {
      v = this.nextNode++;
      this.split.set(innov, v);
    }
    return v;
  }

  freshNode() {
    return this.nextNode++;
  }

  absorb(g) {
    for (const h of g.hidden) this.nextNode = Math.max(this.nextNode, h + 1);
    for (const c of g.conns) {
      this.conn.set(c.in * KEY + c.out, c.innov);
      this.nextInnov = Math.max(this.nextInnov, c.innov + 1);
    }
  }
}

export class Genome {
  constructor(nIn, nOut, hidden = [], conns = []) {
    this.nIn = nIn;
    this.nOut = nOut;
    this.hidden = hidden;
    this.conns = conns; // { in, out, w, en, innov } — selalu terurut by innov
    this.fitness = 0;
    this.adj = 0;
  }

  static minimal(nIn, nOut, tracker) {
    const conns = [];
    for (let s = 0; s <= nIn; s++) {
      for (let o = nIn + 1; o <= nIn + nOut; o++) {
        conns.push({ in: s, out: o, w: gaussian(), en: true, innov: tracker.connInnov(s, o) });
      }
    }
    conns.sort((a, b) => a.innov - b.innov);
    return new Genome(nIn, nOut, [], conns);
  }

  clone() {
    return new Genome(
      this.nIn,
      this.nOut,
      [...this.hidden],
      this.conns.map((c) => ({ ...c })),
    );
  }

  sortConns() {
    this.conns.sort((a, b) => a.innov - b.innov);
  }
}

// ---------- Operator mutasi ----------
function mutateWeights(g, power) {
  for (const c of g.conns) {
    if (Math.random() < 0.9) c.w += gaussian() * power;
    else c.w = gaussian();
    if (c.w > MAX_W) c.w = MAX_W;
    else if (c.w < -MAX_W) c.w = -MAX_W;
  }
}

// Apakah ada jalur from → to (termasuk koneksi disabled, karena bisa di-enable lagi)
function reaches(g, from, to) {
  const adj = new Map();
  for (const c of g.conns) {
    let l = adj.get(c.in);
    if (!l) adj.set(c.in, (l = []));
    l.push(c.out);
  }
  const stack = [from];
  const seen = new Set(stack);
  while (stack.length) {
    const n = stack.pop();
    if (n === to) return true;
    const l = adj.get(n);
    if (l) {
      for (const m of l) {
        if (!seen.has(m)) {
          seen.add(m);
          stack.push(m);
        }
      }
    }
  }
  return false;
}

function addConnection(g, tracker) {
  const srcs = [];
  for (let k = 0; k <= g.nIn; k++) srcs.push(k);
  srcs.push(...g.hidden);
  const dsts = [];
  for (let k = g.nIn + 1; k <= g.nIn + g.nOut; k++) dsts.push(k);
  dsts.push(...g.hidden);
  const existing = new Set(g.conns.map((c) => c.in * KEY + c.out));
  for (let t = 0; t < 20; t++) {
    const a = pick(srcs);
    const b = pick(dsts);
    if (a === b || existing.has(a * KEY + b) || reaches(g, b, a)) continue;
    g.conns.push({ in: a, out: b, w: gaussian(), en: true, innov: tracker.connInnov(a, b) });
    g.sortConns();
    return true;
  }
  return false;
}

function addNode(g, tracker) {
  const enabled = g.conns.filter((c) => c.en);
  if (!enabled.length) return false;
  const c = pick(enabled);
  c.en = false;
  let id = tracker.splitNode(c.innov);
  if (g.hidden.includes(id)) id = tracker.freshNode();
  g.hidden.push(id);
  // bobot masuk = 1, bobot keluar = bobot lama → perilaku awal hampir tidak berubah
  g.conns.push(
    { in: c.in, out: id, w: 1, en: true, innov: tracker.connInnov(c.in, id) },
    { in: id, out: c.out, w: c.w, en: true, innov: tracker.connInnov(id, c.out) },
  );
  g.sortConns();
  return true;
}

// a = induk yang lebih fit. Gen disjoint/excess diambil dari a → struktur anak = struktur a (tetap acyclic)
function crossover(a, b) {
  const bm = new Map(b.conns.map((c) => [c.innov, c]));
  const conns = a.conns.map((ca) => {
    const cb = bm.get(ca.innov);
    if (!cb) return { ...ca };
    const c = { ...(Math.random() < 0.5 ? ca : cb), in: ca.in, out: ca.out };
    c.en = !ca.en || !cb.en ? Math.random() >= 0.75 : true;
    return c;
  });
  return new Genome(a.nIn, a.nOut, [...a.hidden], conns);
}

export function distance(a, b, cfg) {
  const A = a.conns;
  const B = b.conns;
  let i = 0;
  let j = 0;
  let match = 0;
  let wdiff = 0;
  let disjoint = 0;
  while (i < A.length && j < B.length) {
    const x = A[i].innov;
    const y = B[j].innov;
    if (x === y) {
      match++;
      wdiff += Math.abs(A[i].w - B[j].w);
      i++;
      j++;
    } else if (x < y) {
      disjoint++;
      i++;
    } else {
      disjoint++;
      j++;
    }
  }
  disjoint += A.length - i + (B.length - j);
  const N = Math.max(A.length, B.length);
  const n = N < 20 ? 1 : N;
  return (cfg.c1 * disjoint) / n + cfg.c3 * (match ? wdiff / match : 0);
}

/**
 * Phenotype: genome di-"compile" sekali per generasi jadi typed array terurut topologis,
 * sehingga predict() per frame hanya loop numerik tanpa alokasi.
 */
export class Network {
  // Semua struktur pakai typed array (CSR) → alokasi minimal; dipanggil untuk SETIAP agen per generasi
  constructor(g) {
    const { nIn, nOut, hidden, conns } = g;
    const fixed = nIn + 1 + nOut;
    const n = fixed + hidden.length;
    const hIdx = new Map();
    for (let k = 0; k < hidden.length; k++) hIdx.set(hidden[k], fixed + k);
    const map = (id) => (id >= 0 && id < fixed ? id : hIdx.get(id));

    let E = 0;
    for (let i = 0; i < conns.length; i++) if (conns[i].en) E++;
    const es = new Int32Array(E);
    const ed = new Int32Array(E);
    const ew = new Float32Array(E);
    const indeg = new Int32Array(n);
    const outdeg = new Int32Array(n);
    let e = 0;
    for (let i = 0; i < conns.length; i++) {
      const c = conns[i];
      if (!c.en) continue;
      const s = map(c.in);
      const d = map(c.out);
      if (s === undefined || d === undefined) throw new Error('Koneksi ke node yang tidak ada.');
      if (d <= nIn || (s > nIn && s < fixed)) throw new Error('Arah koneksi tidak valid.');
      es[e] = s;
      ed[e] = d;
      ew[e] = c.w;
      indeg[d]++;
      outdeg[s]++;
      e++;
    }

    // Adjacency keluar & masuk dalam format CSR
    const outStart = new Int32Array(n + 1);
    const inStart = new Int32Array(n + 1);
    for (let k = 0; k < n; k++) {
      outStart[k + 1] = outStart[k] + outdeg[k];
      inStart[k + 1] = inStart[k] + indeg[k];
    }
    const outList = new Int32Array(E);
    const inEdge = new Int32Array(E);
    const oFill = outStart.slice(0, n);
    const iFill = inStart.slice(0, n);
    for (let j = 0; j < E; j++) {
      outList[oFill[es[j]]++] = ed[j];
      inEdge[iFill[ed[j]]++] = j;
    }

    // Kahn topological sort
    const deg = indeg.slice();
    const queue = new Int32Array(n);
    let qh = 0;
    let qt = 0;
    for (let k = 0; k < n; k++) if (deg[k] === 0) queue[qt++] = k;
    const order = new Int32Array(n - (nIn + 1));
    let oc = 0;
    while (qh < qt) {
      const k = queue[qh++];
      if (k > nIn) order[oc++] = k;
      for (let j = outStart[k]; j < outStart[k + 1]; j++) if (--deg[outList[j]] === 0) queue[qt++] = outList[j];
    }
    if (oc !== order.length) throw new Error('Jaringan mengandung siklus.');

    const start = new Int32Array(oc + 1);
    const src = new Int32Array(E);
    const w = new Float32Array(E);
    let p = 0;
    for (let o = 0; o < oc; o++) {
      const k = order[o];
      start[o] = p;
      for (let j = inStart[k]; j < inStart[k + 1]; j++) {
        const ei = inEdge[j];
        src[p] = es[ei];
        w[p] = ew[ei];
        p++;
      }
    }
    start[oc] = p;

    this.order = order;
    this.start = start;
    this.src = src;
    this.w = w;
    this.nIn = nIn;
    this.nOut = nOut;
    this.fixed = fixed;
    this.outStart = nIn + 1;
    this.outEnd = nIn + 1 + nOut;
    this.values = new Float32Array(n);
    this.output = this.values.subarray(this.outStart, this.outEnd);
    this.size = n;
    this.edgeSrc = es;
    this.edgeDst = ed;
    this.edgeW = ew;
    this.hiddenCount = hidden.length;
    this.connCount = E;
    this.depth = null; // dihitung lazy oleh layout() — hanya agen yang divisualisasikan
    this.maxDepth = 1;
  }

  // Kedalaman node = jalur terpanjang dari input (untuk posisi kolom di visualisasi)
  layout() {
    if (this.depth) return this;
    const depth = new Int32Array(this.size);
    let maxHidden = 0;
    for (let o = 0; o < this.order.length; o++) {
      const k = this.order[o];
      let d = 1;
      for (let e = this.start[o]; e < this.start[o + 1]; e++) d = Math.max(d, depth[this.src[e]] + 1);
      depth[k] = d;
      if (k >= this.fixed && d > maxHidden) maxHidden = d;
    }
    this.maxDepth = maxHidden + 1;
    for (let k = this.outStart; k < this.outEnd; k++) depth[k] = this.maxDepth;
    this.depth = depth;
    return this;
  }

  predict(input) {
    const v = this.values;
    const { order, start, src, w, outStart, outEnd } = this;
    v.set(input);
    v[this.nIn] = 1;
    for (let o = 0; o < order.length; o++) {
      const k = order[o];
      let s = 0;
      for (let e = start[o]; e < start[o + 1]; e++) s += v[src[e]] * w[e];
      v[k] = k >= outStart && k < outEnd ? 1 / (1 + Math.exp(-s)) : Math.tanh(s);
    }
    return this.output;
  }
}

export class Neat {
  constructor(cfg) {
    this.cfg = { ...DEFAULT_NEAT, ...cfg };
    const { nIn, nOut, populationSize } = this.cfg;
    if (!nIn || !nOut) throw new Error('nIn dan nOut wajib diisi');
    this.tracker = new InnovationTracker(nIn + 1 + nOut);
    this.genomes = Array.from({ length: populationSize }, () => Genome.minimal(nIn, nOut, this.tracker));
    this.species = [];
    this.nextSpeciesId = 1;
    this.threshold = this.cfg.compatThreshold;
    this.generation = 1;
    this.history = []; // { gen, best, avg, bestScore, species }
    this.speciesHistory = []; // 300 generasi terakhir: [[speciesId, size], ...]
    this.bestEver = { fitness: -Infinity, score: 0, genome: null, generation: 0 };
  }

  updateLive(p) {
    for (const k of ['weightPower', 'addNodeRate', 'addConnRate', 'targetSpecies']) {
      if (p[k] != null) this.cfg[k] = p[k];
    }
  }

  seedFrom(genome) {
    this.tracker = new InnovationTracker(this.cfg.nIn + 1 + this.cfg.nOut);
    this.tracker.absorb(genome);
    this.genomes = this.genomes.map((_, i) => {
      const g = genome.clone();
      if (i > 0) this.mutate(g);
      return g;
    });
    this.species = [];
  }

  mutate(g) {
    const c = this.cfg;
    if (Math.random() < c.weightMutRate) mutateWeights(g, c.weightPower);
    if (Math.random() < c.addNodeRate) addNode(g, this.tracker);
    if (Math.random() < c.addConnRate) addConnection(g, this.tracker);
    if (Math.random() < c.toggleRate && g.conns.length) {
      const k = pick(g.conns);
      k.en = !k.en;
    }
  }

  speciate() {
    for (const s of this.species) s.members = [];
    for (const g of this.genomes) {
      let home = null;
      for (const s of this.species) {
        if (distance(g, s.rep, this.cfg) < this.threshold) {
          home = s;
          break;
        }
      }
      if (!home) {
        home = { id: this.nextSpeciesId++, rep: g, members: [], best: -Infinity, stale: 0, avg: 0 };
        this.species.push(home);
      }
      home.members.push(g);
    }
    this.species = this.species.filter((s) => s.members.length);
    const t = this.cfg.targetSpecies;
    // Langkah kecil supaya threshold tidak berosilasi (species jadi lebih awet & stabil)
    if (this.species.length < t) this.threshold = Math.max(0.3, this.threshold - 0.1);
    else if (this.species.length > t) this.threshold += 0.1;
  }

  evolve(fitnesses, scores = []) {
    const n = this.genomes.length;
    let min = Infinity;
    let sum = 0;
    let bi = 0;
    for (let i = 0; i < n; i++) {
      const f = fitnesses[i];
      this.genomes[i].fitness = f;
      sum += f;
      if (f < min) min = f;
      if (f > fitnesses[bi]) bi = i;
    }
    // Fitness sharing butuh nilai positif → geser jika ada fitness negatif
    const shift = min < 0 ? -min : 0;
    for (const g of this.genomes) g.adj = g.fitness + shift + 1e-6;

    const champ = this.genomes[bi];
    if (fitnesses[bi] > this.bestEver.fitness) {
      this.bestEver = { fitness: fitnesses[bi], score: scores[bi] ?? 0, genome: champ.clone(), generation: this.generation };
    }

    this.speciate();
    this.history.push({
      gen: this.generation,
      best: fitnesses[bi],
      avg: sum / n,
      bestScore: scores.length ? Math.max(...scores) : 0,
      species: this.species.length,
    });
    // Riwayat dipadatkan (2 generasi → 1 titik) saat melewati batas → memori tetap terbatas walau Turbo berjam-jam
    if (this.history.length > HISTORY_CAP) this.history = compactHistory(this.history);
    this.speciesHistory.push(this.species.map((s) => [s.id, s.members.length]));
    if (this.speciesHistory.length > 300) this.speciesHistory.shift();

    for (const s of this.species) {
      s.members.sort((a, b) => b.fitness - a.fitness);
      const top = s.members[0].fitness;
      if (top > s.best) {
        s.best = top;
        s.stale = 0;
      } else s.stale++;
      // rata-rata = total fitness / ukuran species → inilah "fitness sharing"
      s.avg = s.members.reduce((a, g) => a + g.adj, 0) / s.members.length;
    }
    let alive = this.species.filter((s) => s.stale < this.cfg.stagnation || s.members.includes(champ));
    if (!alive.length) alive = this.species;
    this.species = alive;

    // Kuota keturunan proporsional terhadap rata-rata fitness species (largest-remainder)
    const slots = n - 1;
    const total = alive.reduce((a, s) => a + s.avg, 0);
    const raw = alive.map((s) => (total > 0 ? (s.avg / total) * slots : slots / alive.length));
    const quota = raw.map(Math.floor);
    const rem = slots - quota.reduce((a, b) => a + b, 0);
    const frac = raw.map((r, i) => [r - quota[i], i]).sort((a, b) => b[0] - a[0]);
    for (let k = 0; k < rem; k++) quota[frac[k % frac.length][1]]++;

    // Elite di index terdepan → env bisa memakai "agen hidup index terkecil" sebagai leader
    const elites = [champ.clone()];
    const children = [];
    alive.forEach((s, si) => {
      let q = quota[si];
      if (q > 0) {
        if (s.members.length >= 5) {
          elites.push(s.members[0].clone());
          q--;
        }
        const parents = s.members.slice(0, Math.max(1, Math.ceil(s.members.length * this.cfg.survival)));
        for (let k = 0; k < q; k++) {
          let child;
          if (parents.length > 1 && Math.random() < this.cfg.crossoverRate) {
            let a = pick(parents);
            let b = pick(parents);
            if (b.fitness > a.fitness) [a, b] = [b, a];
            child = crossover(a, b);
          } else {
            child = pick(parents).clone();
          }
          this.mutate(child);
          children.push(child);
        }
      }
      s.rep = pick(s.members);
    });

    this.genomes = [...elites, ...children].slice(0, n);
    while (this.genomes.length < n) {
      const g = champ.clone();
      this.mutate(g);
      this.genomes.push(g);
    }
    this.generation++;
  }
}

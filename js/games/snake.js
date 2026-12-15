import { mulberry32 } from '../rng.js';
import { C, makeLayer, drawHud } from '../theme.js';

const G = 20; // ukuran grid G×G
const CELL = 24;
const W = G * CELL;
const H = G * CELL;
const HUNGER = 120; // mati jika tidak makan dalam N langkah → mencegah agen berputar-putar terus
const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const TURNS = [-1, 0, 1]; // kiri, lurus, kanan (relatif terhadap arah kepala)

/**
 * Setiap agen punya papan sendiri, tapi seed makanan sama dalam satu generasi → adil.
 * Input (9), semuanya relatif terhadap arah kepala:
 *   bahaya langsung kiri/depan/kanan, 1/jarak ke rintangan kiri/depan/kanan,
 *   posisi makanan (maju, ke kanan), panjang tubuh.
 * Output (3): argmax → belok kiri / lurus / belok kanan.
 */
export class SnakeEnv {
  constructor() {
    this.name = 'snake';
    this.width = W;
    this.height = H;
    this.inputSize = 9;
    this.outputSize = 3;
    this.inputLabels = ['bahaya L', 'bahaya D', 'bahaya R', 'ray L', 'ray D', 'ray R', 'food maju', 'food kanan', 'panjang'];
    this.outputLabels = ['kiri', 'lurus', 'kanan'];
  }

  reset(n, seed) {
    this.n = n;
    this.aliveCount = n;
    // Objek agen & buffer occupancy dipakai ulang antar generasi (kurangi kerja GC di HP)
    if (!this.agents || this.agents.length !== n) {
      this.agents = Array.from({ length: n }, () => ({
        occ: new Uint8Array(G * G),
        input: new Float32Array(this.inputSize),
      }));
    }
    for (const a of this.agents) {
      a.rand = mulberry32(seed * 7919 + 1);
      a.body = [
        { x: 10, y: 10 },
        { x: 10, y: 11 },
        { x: 10, y: 12 },
      ];
      a.occ.fill(0);
      a.input.fill(0);
      a.dir = 0;
      a.alive = true;
      a.steps = 0;
      a.hunger = 0;
      a.score = 0;
      a.food = null;
      for (const c of a.body) a.occ[c.y * G + c.x] = 1;
      this.placeFood(a);
    }
  }

  placeFood(a) {
    const free = G * G - a.body.length;
    if (free <= 0) {
      a.food = null;
      return;
    }
    if (a.body.length < G * G * 0.75) {
      let x, y;
      do {
        x = Math.floor(a.rand() * G);
        y = Math.floor(a.rand() * G);
      } while (a.occ[y * G + x]);
      a.food = { x, y };
    } else {
      const cells = [];
      for (let k = 0; k < G * G; k++) if (!a.occ[k]) cells.push(k);
      const k = cells[Math.floor(a.rand() * cells.length)];
      a.food = { x: k % G, y: Math.floor(k / G) };
    }
  }

  blocked(a, x, y) {
    return x < 0 || y < 0 || x >= G || y >= G || a.occ[y * G + x] === 1;
  }

  sense(a) {
    const head = a.body[0];
    const inp = a.input;
    for (let t = 0; t < 3; t++) {
      const [dx, dy] = DIRS[(a.dir + TURNS[t] + 4) % 4];
      inp[t] = this.blocked(a, head.x + dx, head.y + dy) ? 1 : 0;
      let dist = 1;
      while (!this.blocked(a, head.x + dx * dist, head.y + dy * dist)) dist++;
      inp[3 + t] = 1 / dist;
    }
    const fx = a.food ? a.food.x - head.x : 0;
    const fy = a.food ? a.food.y - head.y : 0;
    const f = DIRS[a.dir];
    const r = DIRS[(a.dir + 1) % 4];
    inp[6] = (fx * f[0] + fy * f[1]) / G;
    inp[7] = (fx * r[0] + fy * r[1]) / G;
    inp[8] = a.body.length / (G * G);
    return inp;
  }

  kill(a) {
    a.alive = false;
    this.aliveCount--;
  }

  step(nets) {
    for (let i = 0; i < this.n; i++) {
      const a = this.agents[i];
      if (!a.alive) continue;
      const out = nets[i].predict(this.sense(a));
      let k = 0;
      if (out[1] > out[k]) k = 1;
      if (out[2] > out[k]) k = 2;
      a.dir = (a.dir + TURNS[k] + 4) % 4;

      const head = a.body[0];
      const nx = head.x + DIRS[a.dir][0];
      const ny = head.y + DIRS[a.dir][1];
      const eating = a.food && nx === a.food.x && ny === a.food.y;
      if (!eating) {
        const tail = a.body.pop();
        a.occ[tail.y * G + tail.x] = 0;
      }
      a.steps++;
      a.hunger++;
      if (this.blocked(a, nx, ny)) {
        this.kill(a);
        continue;
      }
      a.body.unshift({ x: nx, y: ny });
      a.occ[ny * G + nx] = 1;
      if (eating) {
        a.score++;
        a.hunger = 0;
        this.placeFood(a);
        if (!a.food) {
          this.kill(a); // papan penuh = menang
          continue;
        }
      }
      if (a.hunger > HUNGER) this.kill(a);
    }
    return this.aliveCount === 0;
  }

  score(i) {
    return this.agents[i].score;
  }

  inputOf(i) {
    return this.agents[i].input;
  }

  // Makanan mendominasi; langkah hanya pembeda di generasi awal (dibatasi HUNGER)
  fitness(i) {
    const a = this.agents[i];
    return a.steps + a.score * 500 + a.score * a.score * 50;
  }

  // Agen hidup dengan skor tertinggi; kalau semua mati, agen dengan skor tertinggi
  leader() {
    let best = -1;
    for (let i = 0; i < this.n; i++) {
      const a = this.agents[i];
      if (a.alive && (best < 0 || a.score > this.agents[best].score)) best = i;
    }
    if (best >= 0) return best;
    let b = 0;
    for (let i = 1; i < this.n; i++) if (this.agents[i].score > this.agents[b].score) b = i;
    return b;
  }

  render(ctx, leader) {
    // Layar + titik kisi sel statis → layer offscreen, digambar ulang hanya saat resolusi berubah
    const scale = this.renderScale || 1;
    if (!this.bg || this.bgScale !== scale) {
      this.bgScale = scale;
      this.bg = makeLayer(W, H, scale, (g) => {
        g.fillStyle = C.screen;
        g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(92,242,154,0.16)';
        for (let y = 0; y < G; y++) {
          for (let x = 0; x < G; x++) g.fillRect(x * CELL + CELL / 2 - 1, y * CELL + CELL / 2 - 1, 2, 2);
        }
        g.strokeStyle = C.phosDim;
        g.lineWidth = 1;
        g.strokeRect(0.5, 0.5, W - 1, H - 1);
      });
    }
    ctx.drawImage(this.bg, 0, 0, W, H);

    const a = this.agents[leader];
    if (!a) return;

    if (a.food) {
      const fx = a.food.x * CELL;
      const fy = a.food.y * CELL;
      ctx.fillStyle = C.amber;
      ctx.fillRect(fx + 7, fy + 7, CELL - 14, CELL - 14);
      ctx.strokeStyle = C.amberDim;
      ctx.lineWidth = 1;
      ctx.strokeRect(fx + 2.5, fy + 2.5, CELL - 5, CELL - 5);
    }

    // Tubuh memudar ke arah ekor; agen mati jadi abu-abu
    const len = a.body.length;
    ctx.fillStyle = a.alive ? C.phos : C.inkDim;
    for (let idx = 1; idx < len; idx++) {
      const c = a.body[idx];
      ctx.globalAlpha = 0.9 - (idx / Math.max(1, len - 1)) * 0.6;
      ctx.fillRect(c.x * CELL + 3, c.y * CELL + 3, CELL - 6, CELL - 6);
    }
    ctx.globalAlpha = 1;
    const h = a.body[0];
    ctx.fillStyle = a.alive ? C.phosHi : C.ink;
    ctx.fillRect(h.x * CELL + 2, h.y * CELL + 2, CELL - 4, CELL - 4);
    // Penanda arah kepala
    const [dx, dy] = DIRS[a.dir];
    ctx.fillStyle = C.screen;
    ctx.fillRect(h.x * CELL + CELL / 2 - 2 + dx * 5, h.y * CELL + CELL / 2 - 2 + dy * 5, 4, 4);

    drawHud(ctx, 14, 26, [
      ['AGEN', String(leader)],
      ['MAKAN', String(a.score)],
      ['LAPAR', `${a.hunger}/${HUNGER}`],
    ]);
  }
}

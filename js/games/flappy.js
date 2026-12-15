import { mulberry32 } from '../rng.js';
import { C, makeLayer, drawGraticule, drawHud } from '../theme.js';

const W = 480;
const H = 640;
const GROUND = 48;
const BIRD_X = 110;
const R = 12;
const GRAVITY = 0.45;
const FLAP_V = -7.5;
const MAX_V = 10;
const PIPE_W = 64;
const GAP = 150;
const SPACING = 230;
const SPEED = 3;
const PIPE_CAP = 300; // generasi berhenti jika agen terbaik sudah lewat 300 pipa (dianggap "solved")

/**
 * Seluruh populasi bermain di dunia yang sama (pipa identik), jadi perbandingan fitness adil.
 * Input (5): posisi y, kecepatan, jarak horizontal ke pipa, selisih ke tepi atas & bawah celah.
 * Output (1): > 0.5 → flap.
 */
export class FlappyEnv {
  constructor() {
    this.name = 'flappy';
    this.width = W;
    this.height = H;
    this.inputSize = 5;
    this.outputSize = 1;
    this.inputLabels = ['y', 'vy', 'dx pipa', 'Δ atas', 'Δ bawah'];
    this.outputLabels = ['flap'];
    this.maxGhosts = 200;
  }

  reset(n, seed) {
    this.rand = mulberry32(seed * 9973 + 17);
    this.n = n;
    this.y = new Float32Array(n).fill(H / 2);
    this.vy = new Float32Array(n);
    this.alive = new Uint8Array(n).fill(1);
    this.frames = new Uint32Array(n);
    this.deathScore = new Uint32Array(n);
    this.penalty = new Float32Array(n);
    this.inputs = Array.from({ length: n }, () => new Float32Array(this.inputSize));
    this.aliveCount = n;
    this.pipeScore = 0;
    this.pipes = [];
    this.spawnPipe(W + 40);
    this.spawnPipe(W + 40 + SPACING);
  }

  spawnPipe(x) {
    const minC = GAP / 2 + 40;
    const maxC = H - GROUND - GAP / 2 - 40;
    const c = minC + this.rand() * (maxC - minC);
    this.pipes.push({ x, top: c - GAP / 2, bottom: c + GAP / 2, passed: false });
  }

  nextPipe() {
    for (const p of this.pipes) if (p.x + PIPE_W > BIRD_X - R) return p;
    return this.pipes[0];
  }

  kill(i, p) {
    this.alive[i] = 0;
    this.aliveCount--;
    this.deathScore[i] = this.pipeScore;
    // Penalti jarak ke tengah celah → membantu generasi awal yang belum lewat pipa sama sekali
    this.penalty[i] = Math.abs(this.y[i] - (p.top + p.bottom) / 2) / H;
  }

  step(nets) {
    const p = this.nextPipe();
    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      const y = this.y[i];
      const inp = this.inputs[i];
      inp[0] = y / H;
      inp[1] = this.vy[i] / MAX_V;
      inp[2] = (p.x + PIPE_W - BIRD_X) / W;
      inp[3] = (p.top - y) / H;
      inp[4] = (p.bottom - y) / H;
      if (nets[i].predict(inp)[0] > 0.5) this.vy[i] = FLAP_V;
      this.vy[i] = Math.min(this.vy[i] + GRAVITY, MAX_V);
      this.y[i] += this.vy[i];
      this.frames[i]++;

      const ny = this.y[i];
      const hitBounds = ny - R < 0 || ny + R > H - GROUND;
      const inPipeX = BIRD_X + R > p.x && BIRD_X - R < p.x + PIPE_W;
      const hitPipe = inPipeX && (ny - R < p.top || ny + R > p.bottom);
      if (hitBounds || hitPipe) this.kill(i, p);
    }

    for (const pipe of this.pipes) {
      pipe.x -= SPEED;
      if (!pipe.passed && pipe.x + PIPE_W < BIRD_X - R) {
        pipe.passed = true;
        if (this.aliveCount > 0) this.pipeScore++;
      }
    }
    if (this.pipes[0].x + PIPE_W < 0) this.pipes.shift();
    const last = this.pipes[this.pipes.length - 1];
    if (last.x < W + 40 - SPACING) this.spawnPipe(last.x + SPACING);

    if (this.pipeScore >= PIPE_CAP && this.aliveCount > 0) {
      for (let i = 0; i < this.n; i++) {
        if (this.alive[i]) {
          this.alive[i] = 0;
          this.deathScore[i] = this.pipeScore;
        }
      }
      this.aliveCount = 0;
    }
    return this.aliveCount === 0;
  }

  score(i) {
    return this.alive[i] ? this.pipeScore : this.deathScore[i];
  }

  inputOf(i) {
    return this.inputs[i];
  }

  fitness(i) {
    return this.frames[i] + this.score(i) * 60 - this.penalty[i] * 100;
  }

  // Elite ada di index terkecil → agen hidup dengan index terkecil = keturunan terbaik
  leader() {
    for (let i = 0; i < this.n; i++) if (this.alive[i]) return i;
    return 0;
  }

  render(ctx, leader) {
    // Latar + graticule + garis tanah statis → digambar sekali ke layer offscreen
    const scale = this.renderScale || 1;
    if (!this.bg || this.bgScale !== scale) {
      this.bgScale = scale;
      this.bg = makeLayer(W, H, scale, (g) => {
        drawGraticule(g, W, H, 48);
        g.fillStyle = C.track;
        g.fillRect(0, H - GROUND, W, GROUND);
        g.strokeStyle = C.phosDim;
        g.lineWidth = 1;
        g.beginPath();
        for (let x = -GROUND; x < W; x += 12) {
          g.moveTo(x, H);
          g.lineTo(x + GROUND, H - GROUND);
        }
        g.stroke();
        g.strokeStyle = C.phos;
        g.beginPath();
        g.moveTo(0, H - GROUND + 0.5);
        g.lineTo(W, H - GROUND + 0.5);
        g.stroke();
      });
    }
    ctx.drawImage(this.bg, 0, 0, W, H);

    // Pipa: isi tipis + garis tepi fosfor (satu path untuk isi, satu untuk garis)
    ctx.fillStyle = C.phosFaint;
    ctx.strokeStyle = C.phos;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const pipe of this.pipes) {
      ctx.rect(pipe.x, -2, PIPE_W, pipe.top + 2);
      ctx.rect(pipe.x, pipe.bottom, PIPE_W, H - GROUND - pipe.bottom);
      ctx.rect(pipe.x - 5, pipe.top - 14, PIPE_W + 10, 14);
      ctx.rect(pipe.x - 5, pipe.bottom, PIPE_W + 10, 14);
    }
    ctx.fill();
    ctx.stroke();

    // Garis sensor agen terdepan → input yang "dilihat" jaringan
    const p = this.nextPipe();
    if (this.alive[leader]) {
      const ly = this.y[leader];
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = C.amberDim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(BIRD_X, ly);
      ctx.lineTo(p.x + PIPE_W, p.top);
      ctx.moveTo(BIRD_X, ly);
      ctx.lineTo(p.x + PIPE_W, p.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Ghost dibatasi (mode hemat) & digambar dalam SATU path — simulasi tetap untuk semua agen
    ctx.fillStyle = C.amberDim;
    let drawn = 0;
    ctx.beginPath();
    for (let i = 0; i < this.n && drawn < this.maxGhosts; i++) {
      if (!this.alive[i] || i === leader) continue;
      drawn++;
      ctx.moveTo(BIRD_X + R - 3, this.y[i]);
      ctx.arc(BIRD_X, this.y[i], R - 3, 0, Math.PI * 2);
    }
    ctx.fill();

    // Agen terdepan: titik amber + cincin, seperti penanda jejak di layar osiloskop
    if (this.alive[leader]) {
      const ly = this.y[leader];
      ctx.fillStyle = C.amber;
      ctx.beginPath();
      ctx.arc(BIRD_X, ly, R - 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = C.amber;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(BIRD_X, ly, R + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawHud(ctx, 14, 26, [['PIPA', String(this.pipeScore).padStart(3, '0')]]);
  }
}

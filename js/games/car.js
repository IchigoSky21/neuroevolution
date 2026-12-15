// Car racing dengan sensor ray. Lintasan tetap (loop), setiap mobil independen.
import { C, makeLayer, drawGraticule, drawHud } from '../theme.js';
const W = 480;
const H = 480;
const CELL = 4; // resolusi occupancy grid (px)
const GW = W / CELL;
const GH = H / CELL;
const HALF = 26; // setengah lebar lintasan
const N_PTS = 72; // jumlah titik centerline = checkpoint per lap
const RAY_LEN = 110;
const RAY_STEP = 4;
const RAY_ANG = [-1.0, -0.5, 0, 0.5, 1.0]; // radian relatif arah mobil
const MAX_SPEED = 4;
const LAPS = 3;
const STALL = 90; // mati jika N frame tanpa checkpoint baru (mundur / diam / muter)
const CP_R2 = (HALF * 1.4) ** 2;

let TRACK = null;

// Lintasan dibangun sekali dan dibagi semua instance: centerline + occupancy grid (Uint8Array)
function getTrack() {
  if (TRACK) return TRACK;
  const pts = [];
  for (let k = 0; k < N_PTS; k++) {
    const t = (k / N_PTS) * Math.PI * 2;
    const r = 150 + 30 * Math.sin(2 * t + 0.6) + 18 * Math.sin(3 * t + 1.3);
    pts.push({ x: W / 2 + r * Math.cos(t), y: H / 2 + r * Math.sin(t) * 0.95 });
  }
  const occ = new Uint8Array(GW * GH);
  const h2 = HALF * HALF;
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      const px = gx * CELL + CELL / 2;
      const py = gy * CELL + CELL / 2;
      for (let k = 0; k < N_PTS; k++) {
        const a = pts[k];
        const b = pts[(k + 1) % N_PTS];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy)));
        const ex = a.x + t * dx - px;
        const ey = a.y + t * dy - py;
        if (ex * ex + ey * ey < h2) {
          occ[gy * GW + gx] = 1;
          break;
        }
      }
    }
  }
  TRACK = { pts, occ };
  return TRACK;
}

function onTrack(occ, x, y) {
  const gx = (x / CELL) | 0;
  const gy = (y / CELL) | 0;
  return gx >= 0 && gy >= 0 && gx < GW && gy < GH && occ[gy * GW + gx] === 1;
}

/**
 * Input (6): 5 sensor jarak (1 = dinding sangat dekat, 0 = bebas) + kecepatan.
 * Output (2): kemudi (0..1 → kiri..kanan), gas (> 0.5 gas, selain itu rem).
 */
export class CarEnv {
  constructor() {
    this.name = 'car';
    this.width = W;
    this.height = H;
    this.inputSize = 6;
    this.outputSize = 2;
    this.inputLabels = ['ray −57°', 'ray −29°', 'ray 0°', 'ray +29°', 'ray +57°', 'speed'];
    this.outputLabels = ['setir', 'gas'];
    this.maxGhosts = 200;
    this.track = getTrack();
    this.trackLayer = null;
  }

  reset(n) {
    const { pts } = this.track;
    this.n = n;
    this.aliveCount = n;
    const a0 = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
    this.x = new Float32Array(n).fill(pts[0].x);
    this.y = new Float32Array(n).fill(pts[0].y);
    this.angle = new Float32Array(n).fill(a0);
    this.speed = new Float32Array(n).fill(1);
    this.alive = new Uint8Array(n).fill(1);
    this.finished = new Uint8Array(n);
    this.progress = new Uint32Array(n);
    this.stall = new Uint16Array(n);
    this.frames = new Uint32Array(n);
    this.speedSum = new Float32Array(n);
    this.inputs = Array.from({ length: n }, () => new Float32Array(this.inputSize));
  }

  sense(i) {
    const { occ } = this.track;
    const inp = this.inputs[i];
    const x = this.x[i];
    const y = this.y[i];
    for (let r = 0; r < RAY_ANG.length; r++) {
      const a = this.angle[i] + RAY_ANG[r];
      const dx = Math.cos(a) * RAY_STEP;
      const dy = Math.sin(a) * RAY_STEP;
      let d = RAY_STEP;
      let px = x + dx;
      let py = y + dy;
      while (d < RAY_LEN && onTrack(occ, px, py)) {
        px += dx;
        py += dy;
        d += RAY_STEP;
      }
      inp[r] = 1 - d / RAY_LEN;
    }
    inp[5] = this.speed[i] / MAX_SPEED;
    return inp;
  }

  kill(i) {
    this.alive[i] = 0;
    this.aliveCount--;
  }

  step(nets) {
    const { occ, pts } = this.track;
    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      const out = nets[i].predict(this.sense(i));
      this.angle[i] += (out[0] * 2 - 1) * 0.08;
      let s = this.speed[i] + (out[1] > 0.5 ? 0.12 : -0.15);
      s = s < 0 ? 0 : s > MAX_SPEED ? MAX_SPEED : s;
      this.speed[i] = s;
      this.x[i] += Math.cos(this.angle[i]) * s;
      this.y[i] += Math.sin(this.angle[i]) * s;
      this.frames[i]++;
      this.speedSum[i] += s;

      if (!onTrack(occ, this.x[i], this.y[i])) {
        this.kill(i);
        continue;
      }
      const cp = pts[(this.progress[i] + 1) % N_PTS];
      const dx = cp.x - this.x[i];
      const dy = cp.y - this.y[i];
      if (dx * dx + dy * dy < CP_R2) {
        this.progress[i]++;
        this.stall[i] = 0;
        if (this.progress[i] >= LAPS * N_PTS) {
          this.finished[i] = 1;
          this.kill(i);
          continue;
        }
      } else if (++this.stall[i] > STALL) {
        this.kill(i);
      }
    }
    return this.aliveCount === 0;
  }

  score(i) {
    return this.progress[i];
  }

  inputOf(i) {
    return this.inputs[i];
  }

  // Progres mendominasi; bonus kecepatan rata-rata dan bonus finish mendorong lap yang cepat
  fitness(i) {
    const p = this.progress[i];
    const avgSpeed = this.frames[i] ? this.speedSum[i] / this.frames[i] / MAX_SPEED : 0;
    return p * 10 + p * avgSpeed * 3 + (this.finished[i] ? 500 : 0);
  }

  leader() {
    let best = -1;
    for (let i = 0; i < this.n; i++) {
      if (this.alive[i] && (best < 0 || this.progress[i] > this.progress[best])) best = i;
    }
    if (best >= 0) return best;
    let b = 0;
    for (let i = 1; i < this.n; i++) if (this.progress[i] > this.progress[b]) b = i;
    return b;
  }

  // Lintasan statis → digambar sekali ke layer offscreen, lalu cukup drawImage tiap frame
  // Dibangun pada resolusi render saat ini supaya tetap tajam di layar high-DPI
  buildTrackLayer(scale) {
    this.trackScale = scale;
    const { pts } = this.track;
    this.trackLayer = makeLayer(W, H, scale, (g) => {
      drawGraticule(g, W, H, 48);
      const path = () => {
        g.beginPath();
        pts.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.closePath();
      };
      g.lineJoin = 'round';
      // Tepi lintasan = dua garis fosfor tipis: stroke lebar fosfor, lalu ditimpa permukaan lintasan
      path();
      g.strokeStyle = C.phos;
      g.lineWidth = HALF * 2 + 3;
      g.stroke();
      path();
      g.strokeStyle = C.track;
      g.lineWidth = HALF * 2 - 0.5;
      g.stroke();
      path();
      g.strokeStyle = C.phosFaint;
      g.lineWidth = 1;
      g.setLineDash([6, 10]);
      g.stroke();
      g.setLineDash([]);
      // Garis start
      const a = pts[0];
      const b = pts[1];
      const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
      g.strokeStyle = C.amber;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(a.x - Math.cos(ang) * HALF, a.y - Math.sin(ang) * HALF);
      g.lineTo(a.x + Math.cos(ang) * HALF, a.y + Math.sin(ang) * HALF);
      g.stroke();
    });
  }

  render(ctx, leader) {
    const scale = this.renderScale || 1;
    if (!this.trackLayer || this.trackScale !== scale) this.buildTrackLayer(scale);
    ctx.drawImage(this.trackLayer, 0, 0, W, H);

    // Semua ghost sebagai poligon dalam SATU path → satu draw call
    let drawn = 0;
    ctx.fillStyle = C.amberDim;
    ctx.beginPath();
    for (let i = 0; i < this.n && drawn < this.maxGhosts; i++) {
      if (!this.alive[i] || i === leader) continue;
      this.carPath(ctx, i);
      drawn++;
    }
    ctx.fill();

    if (this.alive[leader]) {
      // Sensor ray + titik kena dinding
      const inp = this.inputs[leader];
      const lx = this.x[leader];
      const ly = this.y[leader];
      ctx.strokeStyle = C.phosDim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const hits = [];
      for (let r = 0; r < RAY_ANG.length; r++) {
        const d = (1 - inp[r]) * RAY_LEN;
        const a = this.angle[leader] + RAY_ANG[r];
        const hx = lx + Math.cos(a) * d;
        const hy = ly + Math.sin(a) * d;
        ctx.moveTo(lx, ly);
        ctx.lineTo(hx, hy);
        hits.push(hx, hy);
      }
      ctx.stroke();
      ctx.fillStyle = C.phos;
      ctx.beginPath();
      for (let k = 0; k < hits.length; k += 2) ctx.rect(hits[k] - 1.5, hits[k + 1] - 1.5, 3, 3);
      ctx.fill();
      ctx.fillStyle = C.amber;
      ctx.beginPath();
      this.carPath(ctx, leader);
      ctx.fill();
    }

    const p = this.progress[leader];
    drawHud(ctx, 14, 26, [
      ['LAP', `${Math.min(LAPS, Math.floor(p / N_PTS) + 1)}/${LAPS}`],
      ['CHECKPOINT', String(p).padStart(3, '0')],
    ]);
  }

  // Badan mobil (persegi panjang terotasi) ditambahkan ke path aktif
  carPath(ctx, i) {
    const c = Math.cos(this.angle[i]);
    const s = Math.sin(this.angle[i]);
    const x = this.x[i];
    const y = this.y[i];
    ctx.moveTo(x + c * 9 - s * 5, y + s * 9 + c * 5);
    ctx.lineTo(x + c * 9 + s * 5, y + s * 9 - c * 5);
    ctx.lineTo(x - c * 9 + s * 5, y - s * 9 - c * 5);
    ctx.lineTo(x - c * 9 - s * 5, y - s * 9 + c * 5);
    ctx.closePath();
  }
}

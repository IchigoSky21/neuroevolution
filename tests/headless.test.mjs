// Tes tanpa browser — jalankan: npm test (Node ≥ 18)
//  1) Invarian NEAT di bawah mutasi struktural agresif (tidak ada siklus/duplikat)
//  2) Simpan → muat genome menghasilkan jaringan identik; genome rusak ditolak
//  3) Ketiga game benar-benar belajar dengan populasi "mode hemat"
import { Neat, Network, compactHistory } from '../js/neat.js';
import { FlappyEnv } from '../js/games/flappy.js';
import { SnakeEnv } from '../js/games/snake.js';
import { CarEnv } from '../js/games/car.js';
import * as store from '../js/storage.js';

let ok = true;
const check = (cond, label) => {
  console.log(`${cond ? '✓' : '✗'} ${label}`);
  if (!cond) ok = false;
};
const t0 = Date.now();

// ---------- 1) Invarian NEAT ----------
{
  const neat = new Neat({ nIn: 5, nOut: 2, populationSize: 60, addNodeRate: 0.4, addConnRate: 0.5, toggleRate: 0.2 });
  let problems = 0;
  for (let g = 0; g < 120; g++) {
    for (const x of neat.genomes) {
      const innovs = x.conns.map((c) => c.innov);
      const pairs = new Set(x.conns.map((c) => `${c.in}>${c.out}`));
      const sorted = innovs.every((v, i) => i === 0 || v > innovs[i - 1]);
      if (!sorted || pairs.size !== innovs.length || new Set(x.hidden).size !== x.hidden.length) problems++;
      try {
        new Network(x);
      } catch {
        problems++;
      }
    }
    neat.evolve(neat.genomes.map(() => Math.random() * 100 - 20));
  }
  const big = Math.max(...neat.genomes.map((x) => x.hidden.length));
  check(problems === 0, `NEAT invarian: 120 generasi mutasi agresif, 0 pelanggaran (genome terbesar ${big} hidden)`);
}

// ---------- 2) Storage ----------
{
  const env = new FlappyEnv();
  const neat = new Neat({ nIn: 5, nOut: 1, populationSize: 20, addNodeRate: 0.5, addConnRate: 0.5 });
  for (let g = 0; g < 30; g++) neat.evolve(neat.genomes.map(() => Math.random()));
  const genome = neat.genomes[0];
  const data = JSON.parse(JSON.stringify(store.buildGenomeData('flappy', { genome, fitness: 1, score: 2, generation: 3 })));
  check(store.validateGenome(data, env) === null, 'Genome valid setelah JSON roundtrip');
  const inp = new Float32Array([0.1, -0.2, 0.3, 0.4, -0.5]);
  const a = new Network(genome).predict(inp)[0];
  const b = new Network(store.genomeFromData(data)).predict(inp)[0];
  check(Math.abs(a - b) < 1e-4, 'Output jaringan identik setelah simpan → muat');
  check(store.validateGenome({ ...data, game: 'snake' }, env) !== null, 'Genome game lain ditolak');
  check(store.validateGenome({ format: 'neuroevo-genome' }, env) !== null, 'Format v1 (GA lama) ditolak');
  const cyc = structuredClone(data);
  const h1 = 1000;
  const h2 = 1001;
  cyc.hidden.push(h1, h2);
  cyc.conns.push([0, h1, 1, 1, 90001], [h1, h2, 1, 1, 90002], [h2, h1, 1, 1, 90003], [h2, 6, 1, 1, 90004]);
  check(/siklus/.test(store.validateGenome(cyc, env) ?? ''), 'Genome dengan siklus ditolak');
}

// ---------- 3) History compaction ----------
{
  const h = Array.from({ length: 9 }, (_, i) => ({ gen: i + 1, best: i, avg: i, bestScore: i, species: 1 }));
  const c = compactHistory(h);
  check(c.length === 5 && c[0].best === 1 && c.at(-1).gen === 9, 'Riwayat fitness dipadatkan dengan benar');
}

// ---------- 4) Training ----------
function train(EnvClass, populationSize, generations) {
  const env = new EnvClass();
  const neat = new Neat({ nIn: env.inputSize, nOut: env.outputSize, populationSize });
  let steps = 0;
  let stepMs = 0;
  for (let g = 0; g < generations; g++) {
    const nets = neat.genomes.map((x) => new Network(x));
    env.reset(nets.length, neat.generation);
    let s = 0;
    const t = performance.now();
    while (!env.step(nets) && ++s < 200_000);
    stepMs += performance.now() - t;
    steps += s + 1;
    neat.evolve(
      nets.map((_, i) => env.fitness(i)),
      nets.map((_, i) => env.score(i)),
    );
  }
  return { maxScore: Math.max(...neat.history.map((x) => x.bestScore)), us: (stepMs / steps) * 1000 };
}
for (const [name, E, pop, gens, min] of [
  ['Flappy', FlappyEnv, 75, 40, 20],
  ['Snake', SnakeEnv, 125, 80, 8],
  ['Car', CarEnv, 60, 60, 72],
]) {
  const r = train(E, pop, gens);
  check(r.maxScore >= min, `${name}: skor maks ${r.maxScore} (target ≥ ${min}) · ${r.us.toFixed(0)} µs/langkah`);
}

console.log(`\n${ok ? '✓ PASS' : '✗ FAIL'} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
process.exit(ok ? 0 : 1);

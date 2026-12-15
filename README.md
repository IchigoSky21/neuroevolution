# Neuroevolution Playground — NEAT: Flappy, Snake & Car

Agen yang **belajar sendiri** lewat **NEAT** (NeuroEvolution of Augmenting Topologies): bukan hanya bobot, tapi juga *struktur* neural network ikut berevolusi. Semua agen mulai tanpa hidden layer; neuron dan koneksi tumbuh lewat mutasi. Tidak ada dataset, tidak ada backpropagation. Canvas + JavaScript murni, tanpa dependency.

## Fitur
- 3 game: **Flappy**, **Snake**, **Car** (balap dengan 5 sensor ray)
- NEAT lengkap: innovation number, crossover selaras gen, speciation + fitness sharing, stagnasi species
- Visualisasi live: topologi jaringan agen terdepan, grafik fitness per generasi, komposisi species
- Kontrol speed ×1–×50 dan **Turbo** (time-budget per frame)
- **Mode hemat** otomatis untuk HP/laptop lemah (bisa di-toggle manual)
- Tuning hyperparameter NEAT, simpan/muat genome (localStorage) + export/import JSON

## Menjalankan
ES modules **tidak jalan dari `file://`**, jadi pakai server lokal:

```bash
npx serve .            # atau
python -m http.server  # lalu buka http://localhost:8000
```

### Deploy ke GitHub Pages
1. Upload **seluruh isi folder** (termasuk `js/`) ke root repo.
2. Settings → Pages → Source: *Deploy from a branch* → `main` / `/ (root)`.
3. Tunggu ±1 menit, buka `https://<username>.github.io/<repo>/`.

Semua path relatif, jadi jalan di subfolder repo. Tidak perlu build step atau `.nojekyll`.
Kalau ada masalah, aplikasi menampilkan banner merah berisi penyebabnya (mis. dibuka via `file://` atau folder `js/` tidak ter-upload).

```bash
npm test   # Node ≥ 18 · invarian NEAT, roundtrip genome, training 3 game (±3 detik)
```

## Performa (target: HP low-end)
| Teknik | Efek |
|---|---|
| Genome di-*compile* sekali per generasi ke typed array terurut topologis | `predict()` tanpa alokasi; ≤ 16 µs per langkah untuk seluruh populasi |
| Lintasan Car → occupancy grid `Uint8Array` + layer offscreen | raycast = lookup array, render lintasan = 1× `drawImage` |
| Grafik fitness di-*downsample* (±1 titik/2 px) | biaya gambar konstan walau ribuan generasi |
| Grafik & species hanya digambar ulang saat generasi baru | ~0 biaya per frame |
| **Mode hemat**: populasi default ×0.5, DPR maks 1.25, network viz tiap 4 frame, maks 25 "ghost" agen, budget Turbo 6 ms dicek tiap langkah | simulasi tetap akurat, hanya biaya gambar yang dikurangi |
| Compile genome pakai CSR (typed array), data visualisasi dihitung *lazy* hanya untuk agen terdepan | pergantian generasi 3× lebih cepat → tidak ada patah frame |
| Ghost agen & grid digambar dalam satu path, gradient di-cache | draw call per frame minimal |
| Canvas game mengikuti DPR layar (maks 2×, 1× di mode hemat) | tajam di HP tanpa membebani |

**Pengaman adaptif (berbasis fps nyata, bukan hanya spesifikasi):**
- Deteksi awal: layar sentuh dengan ≤ 6 core atau ≤ 4 GB RAM, atau perangkat apa pun dengan ≤ 2 core / ≤ 2 GB → mode hemat.
- Kalau perangkat lolos deteksi tapi frame rata-rata > 24 ms selama ±2 detik → mode hemat dinyalakan otomatis (kecuali user sudah memilih manual).
- Budget Turbo diatur *feedback controller* dari jarak antar frame → frame tetap ±16 ms.
- Resolusi dinamis: canvas game turun ke 1× kalau tetap berat, walau user memilih mode normal.
- Debug: ketik `__neuroStats()` di console browser untuk melihat beban per frame.

Hasil uji (Chromium, emulasi mobile, CPU di-*throttle* 6×):

| Skenario | Normal | Turbo |
|---|---|---|
| Mode hemat (otomatis) | 60 fps | 60 fps |
| HP lambat yang lolos deteksi | → mode hemat otomatis, 60 fps | 60 fps |
| HP lambat, user paksa mode normal | 51–60 fps | 52–60 fps (setelah adaptasi) |

## Cara kerja
| | Flappy | Snake | Car |
|---|---|---|---|
| Input | y, vy, jarak pipa, Δ tepi celah (5) | bahaya & jarak rintangan L/D/R, posisi makanan, panjang (9) | 5 sensor ray + kecepatan (6) |
| Output | flap jika > 0.5 | argmax kiri/lurus/kanan | setir, gas/rem |
| Fitness | frame + 60×pipa − jarak ke tengah celah | langkah + 500×makanan + 50×makanan² | checkpoint×10 + bonus kecepatan + 500 jika finish 3 lap |

**NEAT:** mutasi bobot (σ), tambah neuron (split koneksi), tambah koneksi (ditolak jika membuat siklus → tetap feedforward), toggle koneksi. Jarak kompatibilitas δ = c1·(disjoint+excess)/N + c3·W̄; threshold menyesuaikan diri ke target jumlah species. Kuota keturunan ∝ rata-rata fitness species (fitness sharing). Elite: juara global + juara tiap species (≥ 5 anggota).

## Struktur
```
index.html, style.css
js/
  main.js          # loop, UI, session per game
  neat.js          # Genome, InnovationTracker, Network (phenotype), Neat (populasi)
  perf.js          # deteksi perangkat lemah + profil performa
  rng.js           # seeded PRNG + gaussian
  storage.js       # save/load/export/import + validasi genome
  games/flappy.js, games/snake.js, games/car.js
  viz/chart.js, viz/netviz.js, viz/species.js
tests/headless.test.mjs
```

Env baru cukup mengimplementasikan: `reset(n, seed)`, `step(nets) → semuaMati`, `fitness(i)`, `score(i)`, `leader()`, `inputOf(i)`, `render(ctx, leader)`, plus `inputSize`, `outputSize`, `inputLabels`, `outputLabels`, `maxGhosts`.

## Format genome (JSON v2)
```json
{ "format": "neuroevo-neat", "version": 2, "game": "car", "nIn": 6, "nOut": 2,
  "hidden": [9, 12],
  "conns": [[0, 7, 0.42, 1, 0], ["in", "out", "weight", "enabled 0/1", "innovation"]],
  "fitness": 2850, "score": 216, "generation": 40, "savedAt": "2026-12-15T00:00:00.000Z" }
```
File v1 (versi GA lama) ditolak dengan pesan yang jelas.

## Batasan yang diketahui
- Hanya tab aktif yang training; tab lain dijeda.
- Flappy dianggap "solved" di 300 pipa; Car di 3 lap.
- Lintasan Car tetap, jadi agen bisa *overfit* ke lintasan ini.
- Di perangkat yang membatasi layar ke 30 fps (mis. *Low Power Mode* iPhone), mode hemat akan aktif otomatis dan Turbo lebih lambat — memang disengaja untuk hemat baterai.
- Komposisi species bisa terlihat ramai: species kecil (< 3%) digabung abu-abu, tapi ukuran species besar memang berfluktuasi (terutama Snake, karena fitness-nya bergantung keberuntungan posisi makanan).

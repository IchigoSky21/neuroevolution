# Neuroevolution Playground

Tiga agen (burung Flappy, ular Snake, dan mobil balap) yang **belajar bermain sendiri dari nol** tanpa dataset dan tanpa contoh jawaban. Otaknya adalah neural network kecil yang dibentuk lewat **evolusi**: yang paling berhasil diwariskan dan dimutasi, generasi demi generasi.

**Demo langsung: [ichigosky21.github.io/neuroevolution](https://ichigosky21.github.io/neuroevolution/)**

Jalan langsung di browser, desktop maupun HP. Tidak perlu install atau login.

![Tampilan Neuroevolution Playground](docs/preview.png)

---

## Tujuan

Machine learning sering terasa abstrak: model dilatih di balik layar, lalu yang terlihat hanya angka akurasi. Proyek ini dibuat untuk **memperlihatkan proses belajarnya secara langsung**:

- **Belajar tanpa dataset.** Agen tidak diberi contoh benar/salah. Ia hanya diberi *fitness*, yaitu ukuran seberapa jauh ia berhasil. Dari situ perilaku cerdas muncul sendiri.
- **Melihat otak agen tumbuh.** Dengan NEAT, setiap agen mulai dari jaringan paling sederhana (input langsung ke output). Neuron dan koneksi baru muncul hanya kalau membantu bertahan hidup. Pertumbuhannya bisa diamati live di panel *Topologi*.
- **Bereksperimen.** Ubah populasi, laju mutasi, atau target jumlah species, lalu lihat pengaruhnya pada grafik fitness.

Cocok sebagai alat bantu belajar konsep *evolutionary algorithm* dan *neuroevolution* tanpa perlu GPU, Python, atau dataset.

## Apa itu neuroevolution?

Neuroevolution melatih neural network memakai **algoritma genetika**, bukan *backpropagation*. Satu siklus generasi berjalan seperti ini:

1. **Populasi**: puluhan sampai ratusan agen, masing-masing punya neural network sendiri (disebut *genome*).
2. **Uji**: semua agen bermain bersamaan sampai mati. Masing-masing mendapat skor *fitness*.
3. **Seleksi**: agen dengan fitness tinggi lebih berpeluang menjadi induk.
4. **Reproduksi**: dua induk digabung (*crossover*), lalu anaknya dimutasi: bobot digeser sedikit, kadang ditambah neuron atau koneksi baru.
5. **Ulangi**: generasi baru biasanya sedikit lebih baik. Setelah puluhan generasi, agen bisa bermain dengan sangat baik.

Proyek ini memakai **NEAT** (*NeuroEvolution of Augmenting Topologies*, Stanley & Miikkulainen, 2002). Yang ikut berevolusi bukan hanya bobot, tapi juga **struktur** jaringan. NEAT juga mengelompokkan agen yang strukturnya mirip ke dalam **species**, supaya struktur baru yang belum matang tidak langsung tersingkir oleh agen lama yang sudah dioptimasi.

## Tiga game

| | Flappy | Snake | Car |
|---|---|---|---|
| **Tantangan** | Melewati celah pipa tanpa menabrak | Makan sebanyak mungkin tanpa menabrak dinding atau tubuh sendiri | Menyelesaikan 3 lap tanpa keluar lintasan |
| **Yang "dilihat" agen** | Tinggi, kecepatan, jarak ke pipa, jarak ke tepi celah (5 input) | Bahaya di kiri/depan/kanan, jarak ke rintangan, arah makanan, panjang tubuh (9 input) | 5 sensor jarak ke tepi lintasan dan kecepatan (6 input) |
| **Yang diputuskan** | Kepak atau tidak | Belok kiri, lurus, atau belok kanan | Arah setir, gas atau rem |
| **Fitness** | Lama bertahan + 60 per pipa | Langkah + 500 per makanan + 50 × makanan² | Checkpoint × 10 + bonus kecepatan + 500 jika finish |
| **Hasil di tes otomatis** | Lolos 300 pipa dalam < 40 generasi | 16–26 makanan dalam 80 generasi | Selesai 3 lap dalam < 60 generasi |

Hasil tes memakai populasi mode hemat (60–125 agen). Tiap sesi bisa berbeda karena evolusi bersifat acak.

## Cara memakai

1. Buka [demo](https://ichigosky21.github.io/neuroevolution/) dan pilih game di kanan atas.
2. Generasi pertama hampir pasti gagal total. Itu normal: otaknya masih acak.
3. Nyalakan **Turbo** supaya evolusi berjalan secepat mungkin, lalu matikan lagi untuk menonton agen terbaik bermain.
4. Simpan genome terbaik dengan **Simpan** (tersimpan di browser) atau **Export JSON** (file yang bisa dibagikan), lalu muat lagi kapan saja.

### Membaca layar

| Panel | Artinya |
|---|---|
| **Arena** | Agen terdepan berwarna amber; agen lain transparan. Garis sensor menunjukkan apa yang sedang "dilihat" agen terdepan. |
| **Pembacaan angka** | Generasi, jumlah agen yang masih hidup, skor, jumlah species, dan ukuran jaringan agen terdepan (neuron hidden / koneksi aktif). |
| **Fitness per generasi** | Garis hijau = fitness terbaik, garis amber = rata-rata populasi. Kalau keduanya naik, populasi sedang belajar. |
| **Topologi** | Otak agen terdepan secara live. Garis hijau = bobot positif, merah = negatif, makin tebal makin kuat. Node bercincin amber putus-putus = neuron hidden hasil evolusi. |
| **Komposisi species** | Proporsi tiap species per generasi. Species kecil (< 3% populasi) digabung jadi pita abu-abu. |

### Parameter yang bisa diubah

| Parameter | Pengaruh |
|---|---|
| Populasi | Lebih besar = eksplorasi lebih luas, tapi tiap generasi lebih lama. |
| Mutasi bobot (σ) | Seberapa besar bobot digeser saat mutasi. Terlalu besar = hasil tidak stabil. |
| Peluang tambah neuron / koneksi | Seberapa cepat struktur jaringan tumbuh. |
| Target species | Makin banyak species, makin beragam strategi yang dipertahankan. |

## Ringan di semua perangkat

Aplikasi ini dirancang tetap lancar di HP kelas bawah:

- **Mode hemat** aktif otomatis di perangkat lemah: populasi default lebih kecil, resolusi grafik dibatasi, dan jumlah agen yang digambar dikurangi. Simulasinya tetap akurat.
- **Pengaman berbasis fps nyata**: kalau perangkat terasa berat walau tidak terdeteksi lemah, mode hemat menyala sendiri. Kecepatan Turbo dan resolusi canvas juga menyesuaikan supaya frame tetap ±16 ms.
- Hasil uji di emulasi HP dengan CPU 6× lebih lambat: **60 fps** di mode hemat, termasuk saat Turbo.
- Tanpa library dan tanpa build step. Seluruh kode ±110 KB, ditambah satu font dari Google Fonts.

## Menjalankan secara lokal

Karena memakai ES modules, `index.html` **tidak bisa** dibuka langsung dengan double-click (`file://`). Jalankan lewat server lokal:

```bash
npx serve .
# atau
python -m http.server   # lalu buka http://localhost:8000
```

Tes otomatis (Node ≥ 18) mengecek invarian NEAT, simpan/muat genome, dan memastikan ketiga game benar-benar belajar:

```bash
npm test
```

## Detail teknis

<details>
<summary>Struktur kode</summary>

```
index.html, style.css       UI (tema "lab instrument", ikon SVG inline)
js/
  main.js                   loop utama, kontrol UI, satu sesi training per game
  neat.js                   Genome, InnovationTracker, Network (phenotype), Neat (populasi)
  theme.js                  palet warna & helper gambar yang dipakai semua canvas
  perf.js                   deteksi perangkat lemah & profil performa
  rng.js                    PRNG ber-seed + distribusi gaussian
  storage.js                simpan/muat/export/import + validasi genome
  games/flappy.js, snake.js, car.js
  viz/chart.js, netviz.js, species.js
tests/headless.test.mjs
```

Game baru cukup mengimplementasikan: `reset(n, seed)`, `step(nets)` (mengembalikan `true` jika semua agen mati), `fitness(i)`, `score(i)`, `leader()`, `inputOf(i)`, `render(ctx, leader)`, plus `inputSize`, `outputSize`, `inputLabels`, `outputLabels`.
</details>

<details>
<summary>Implementasi NEAT</summary>

- **Mutasi**: perturbasi bobot gaussian (σ), tambah neuron (memecah koneksi), tambah koneksi (ditolak jika membentuk siklus, jadi jaringan selalu feedforward), toggle koneksi.
- **Crossover**: gen diselaraskan lewat *innovation number*; gen disjoint/excess diambil dari induk yang lebih fit.
- **Speciation**: jarak kompatibilitas δ = c1·(disjoint + excess)/N + c3·W̄. Threshold menyesuaikan diri ke target jumlah species.
- **Fitness sharing**: kuota keturunan tiap species sebanding dengan rata-rata fitness anggotanya. Species yang stagnan 15 generasi dihapus.
- **Elitism**: juara global dan juara tiap species (≥ 5 anggota) disalin tanpa mutasi.
- **Phenotype**: genome di-*compile* sekali per generasi ke typed array terurut topologis, jadi evaluasi per frame tanpa alokasi memori.
</details>

<details>
<summary>Format genome (JSON v2)</summary>

```json
{
  "format": "neuroevo-neat", "version": 2, "game": "car", "nIn": 6, "nOut": 2,
  "hidden": [9, 12],
  "conns": [[0, 7, 0.42, 1, 0]],
  "fitness": 2850, "score": 216, "generation": 40,
  "savedAt": "2026-12-15T00:00:00.000Z"
}
```

Setiap koneksi berformat `[in, out, bobot, aktif (0/1), innovation]`. File yang rusak, membentuk siklus, atau untuk game lain ditolak dengan pesan yang jelas.
</details>

## Batasan

- Hanya tab game yang sedang dibuka yang berlatih; tab lain dijeda.
- Flappy dianggap selesai di 300 pipa, Car di 3 lap.
- Lintasan Car selalu sama, jadi agen bisa "menghafal" lintasan alih-alih benar-benar belajar menyetir.
- Komposisi species bisa terlihat ramai, terutama di Snake, karena fitness-nya ikut dipengaruhi keberuntungan posisi makanan.

## Referensi

- K. O. Stanley dan R. Miikkulainen, "Evolving Neural Networks through Augmenting Topologies," *Evolutionary Computation*, vol. 10, no. 2, hlm. 99–127, 2002.

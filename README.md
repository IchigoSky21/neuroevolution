<h1 align="center">Neuroevolution Playground</h1>

<p align="center">
  <b>Agen yang belajar bermain sendiri lewat evolusi.</b><br>
  Burung, ular, dan mobil balap mulai dari otak acak, lalu makin pintar dari generasi ke generasi. Tanpa dataset, tanpa backprop.
</p>

<p align="center">
  <a href="https://ichigosky21.github.io/neuroevolution/"><img alt="Coba sekarang" src="https://img.shields.io/badge/%E2%96%B6%20Coba%20sekarang-ichigosky21.github.io%2Fneuroevolution-5cf29a?style=for-the-badge&labelColor=1e2321"></a>
</p>

<p align="center">
  <a href="https://github.com/IchigoSky21/neuroevolution/actions/workflows/tests.yml"><img alt="Tes" src="https://github.com/IchigoSky21/neuroevolution/actions/workflows/tests.yml/badge.svg"></a>
  <img alt="Algoritma: NEAT" src="https://img.shields.io/badge/algoritma-NEAT-5cf29a?style=flat-square&labelColor=1e2321">
  <img alt="Tanpa dependensi" src="https://img.shields.io/badge/dependensi-0-333b37?style=flat-square">
  <img alt="Vanilla JS" src="https://img.shields.io/badge/vanilla-JS-ffb347?style=flat-square">
  <a href="LICENSE"><img alt="Lisensi: MIT" src="https://img.shields.io/badge/lisensi-MIT-2f9e6b?style=flat-square"></a>
</p>

<p align="center">
  <img src="docs/preview.png" alt="Tampilan Neuroevolution Playground: arena balap, pembacaan angka, grafik fitness per generasi, dan topologi jaringan saraf agen terdepan" width="860">
</p>

---

## Apa ini?

<img src="docs/demo.gif" align="right" width="300" alt="Mobil-mobil hasil evolusi melaju di lintasan; mobil terdepan berwarna amber dengan lima garis sensor">

Machine learning sering terasa abstrak: model dilatih di balik layar, lalu yang terlihat hanya angka akurasi. Proyek ini memperlihatkan **proses belajarnya secara langsung**.

Setiap agen punya neural network kecil sebagai otak. Agen **tidak diberi contoh jawaban**. Ia hanya dinilai lewat *fitness*: seberapa jauh ia bertahan atau seberapa banyak skor yang didapat. Agen terbaik diwariskan dan dimutasi, yang buruk tersingkir. Setelah puluhan generasi, perilaku cerdas muncul sendiri.

Yang membuatnya menarik: dengan **NEAT**, bukan hanya bobot yang berevolusi, tapi juga **struktur otaknya**. Semua agen mulai tanpa neuron hidden, dan neuron baru hanya bertahan kalau benar-benar membantu. Pertumbuhannya bisa kamu tonton live.

<br clear="right">

## Cara memakai

1. Buka [demo](https://ichigosky21.github.io/neuroevolution/) dan pilih game: **Flappy**, **Snake**, atau **Car**.
2. Generasi pertama hampir pasti gagal total. Itu normal: otaknya masih acak.
3. Nyalakan **Turbo** supaya evolusi berjalan secepat mungkin, lalu matikan untuk menonton agen terbaik bermain.
4. Simpan otak terbaik dengan **Simpan** (di browser) atau **Export JSON** (file yang bisa dibagikan), lalu muat lagi kapan saja.

## Tiga game

| Game | Tantangan | Yang "dilihat" agen | Yang diputuskan | Hasil di tes otomatis |
|---|---|---|---|---|
| **Flappy** | Melewati celah pipa | Tinggi, kecepatan, jarak ke pipa dan ke tepi celah | Kepak atau tidak | Lolos 300 pipa dalam < 40 generasi |
| **Snake** | Makan tanpa menabrak | Bahaya kiri/depan/kanan, jarak rintangan, arah makanan | Kiri, lurus, atau kanan | 16–26 makanan dalam 80 generasi |
| **Car** | Menyelesaikan 3 lap | 5 sensor jarak ke tepi lintasan, kecepatan | Arah setir, gas atau rem | Selesai 3 lap dalam < 60 generasi |

Tes memakai populasi mode hemat (60–125 agen). Hasil tiap sesi bisa berbeda karena evolusi bersifat acak.

## Membaca layar

| Panel | Artinya |
|---|---|
| **Arena** | Agen terdepan berwarna amber, agen lain transparan. Garis sensor menunjukkan apa yang sedang dilihat agen terdepan. |
| **Pembacaan angka** | Generasi, agen yang masih hidup, skor, jumlah species, dan ukuran otak agen terdepan (neuron hidden / koneksi aktif). |
| **Fitness per generasi** | Hijau = fitness terbaik, amber = rata-rata populasi. Kalau keduanya naik, populasi sedang belajar. |
| **Topologi** | Otak agen terdepan secara live. Hijau = bobot positif, merah = negatif, makin tebal makin kuat. Node bercincin amber putus-putus = neuron hasil evolusi. |
| **Komposisi species** | Proporsi tiap species per generasi. Species kecil (< 3% populasi) digabung jadi pita abu-abu. |

## Fitur

- **NEAT lengkap**: innovation number, crossover selaras gen, speciation, fitness sharing, dan penghapusan species yang stagnan.
- **Parameter bisa diubah**: populasi, besar mutasi bobot, peluang tambah neuron/koneksi, dan target jumlah species. Sebagian berlaku langsung tanpa restart.
- **Simpan dan bagikan otak**: genome terbaik bisa disimpan di browser atau diekspor sebagai JSON. File yang rusak atau untuk game lain ditolak dengan pesan yang jelas.
- **Ringan di HP kelas bawah**: mode hemat menyala otomatis di perangkat lemah, dan juga saat fps nyata turun. Hasil uji pada emulasi HP dengan CPU 6× lebih lambat: 60 fps, termasuk saat Turbo.
- **Tampilan ala alat ukur laboratorium**: layar tertanam dengan graticule osiloskop, dua kanal warna (hijau fosfor dan amber), ikon SVG buatan sendiri.
- **Ramah aksesibilitas**: fokus keyboard terlihat di semua kontrol, `Space` untuk jeda, label untuk pembaca layar, dan menghormati `prefers-reduced-motion`.

## Cara kerja singkat

<details>
<summary><b>Siklus neuroevolution</b></summary>

1. **Populasi**: puluhan sampai ratusan agen, masing-masing dengan genome (otak) sendiri.
2. **Uji**: semua agen bermain bersamaan sampai mati, lalu masing-masing mendapat skor fitness.
3. **Seleksi**: agen dengan fitness tinggi lebih berpeluang menjadi induk.
4. **Reproduksi**: dua induk digabung (*crossover*), lalu anaknya dimutasi: bobot digeser, kadang ditambah neuron atau koneksi baru.
5. **Ulangi**: generasi baru biasanya sedikit lebih baik dari sebelumnya.
</details>

<details>
<summary><b>Detail NEAT</b></summary>

- **Mutasi**: perturbasi bobot gaussian (σ), tambah neuron (memecah satu koneksi), tambah koneksi (ditolak jika membentuk siklus, jadi jaringan selalu feedforward), dan toggle koneksi.
- **Crossover**: gen diselaraskan lewat *innovation number*; gen disjoint/excess diambil dari induk yang lebih fit.
- **Speciation**: jarak kompatibilitas δ = c1·(disjoint + excess)/N + c3·W̄. Threshold menyesuaikan diri ke target jumlah species.
- **Fitness sharing**: kuota keturunan tiap species sebanding dengan rata-rata fitness anggotanya. Species yang tidak membaik selama 15 generasi dihapus.
- **Elitism**: juara global dan juara tiap species (≥ 5 anggota) disalin tanpa mutasi.
- **Phenotype**: genome di-*compile* sekali per generasi ke typed array terurut topologis, sehingga evaluasi per frame tanpa alokasi memori.
</details>

<details>
<summary><b>Rumus fitness</b></summary>

| Game | Fitness |
|---|---|
| Flappy | frame bertahan + 60 × pipa − jarak dari tengah celah saat jatuh |
| Snake | langkah + 500 × makanan + 50 × makanan². Mati jika 120 langkah tanpa makan, supaya tidak berputar-putar. |
| Car | checkpoint × 10 + bonus kecepatan rata-rata + 500 jika menyelesaikan 3 lap. Mati jika keluar lintasan atau 90 frame tanpa checkpoint baru. |
</details>

<details>
<summary><b>Supaya tetap ringan</b></summary>

- **Mode hemat**: populasi default × 0,5, resolusi grafik dibatasi, jumlah agen yang digambar maksimal 25, dan visualisasi jaringan digambar tiap 4 frame. Simulasinya tetap akurat.
- **Pengaman berbasis fps nyata**: budget Turbo diatur *feedback controller* dari jarak antar frame; kalau tetap berat, resolusi canvas turun dan mode hemat menyala sendiri.
- **Gambar hemat**: latar dan lintasan digambar sekali ke layer offscreen, semua agen "bayangan" digambar dalam satu path, dan grafik fitness di-*downsample* sehingga biayanya konstan walau sudah ribuan generasi.
- Ketik `__neuroStats()` di console browser untuk melihat beban per frame.
</details>

## Struktur proyek

```
├── index.html              # halaman utama + sprite ikon SVG
├── style.css               # tema "lab instrument"
├── js/
│   ├── main.js             # loop utama, kontrol UI, satu sesi training per game
│   ├── neat.js             # Genome, InnovationTracker, Network, Neat (tanpa DOM)
│   ├── theme.js            # palet warna & helper gambar untuk semua canvas
│   ├── perf.js             # deteksi perangkat lemah & profil performa
│   ├── storage.js          # simpan/muat/export/import + validasi genome
│   ├── rng.js              # PRNG ber-seed + distribusi gaussian
│   ├── games/              # flappy.js, snake.js, car.js
│   └── viz/                # chart.js, netviz.js, species.js
├── tests/                  # tes Node (invarian NEAT, genome, training)
└── docs/                   # screenshot & GIF untuk README
```

## Pengembangan

Tidak ada dependensi dan tidak ada build step. Yang dibutuhkan hanya browser modern, dan Node 18+ untuk tes.

```bash
python3 -m http.server 8000   # jalankan lokal, buka http://localhost:8000
npm test                      # tes NEAT, simpan/muat genome, dan training 3 game
```

Setiap push dan upload otomatis dites oleh GitHub Actions (badge **Tes** di atas).

> [!NOTE]
> `index.html` tidak bisa dibuka langsung dengan double-click (`file://`) karena memakai ES modules. Kalau terlanjur, aplikasi menampilkan banner yang menjelaskan cara menjalankannya.

> [!TIP]
> Mau menambah game? Buat file di `js/games/` yang mengimplementasikan `reset(n, seed)`, `step(nets)`, `fitness(i)`, `score(i)`, `leader()`, `inputOf(i)`, dan `render(ctx, leader)`, lalu daftarkan di `ENVS` pada `js/main.js`.

<details>
<summary><b>Format genome (JSON)</b></summary>

```json
{
  "format": "neuroevo-neat", "version": 2, "game": "car", "nIn": 6, "nOut": 2,
  "hidden": [9, 12],
  "conns": [[0, 7, 0.42, 1, 0]],
  "fitness": 2850, "score": 216, "generation": 40,
  "savedAt": "2026-12-15T00:00:00.000Z"
}
```

Setiap koneksi berformat `[in, out, bobot, aktif (0/1), innovation]`.
</details>

## Kontribusi

Punya ide game baru, rumus fitness yang lebih baik, atau menemukan bug? [Buka issue](https://github.com/IchigoSky21/neuroevolution/issues/new). Pull request juga sangat diterima.

## Catatan

- Hanya tab game yang sedang dibuka yang berlatih; tab lain dijeda.
- Flappy dianggap selesai di 300 pipa, Car di 3 lap.
- Lintasan Car selalu sama, jadi agen bisa "menghafal" lintasan alih-alih benar-benar belajar menyetir.
- Komposisi species bisa terlihat ramai, terutama di Snake, karena fitness-nya ikut dipengaruhi keberuntungan posisi makanan.

## Referensi

K. O. Stanley dan R. Miikkulainen, "Evolving Neural Networks through Augmenting Topologies," *Evolutionary Computation*, vol. 10, no. 2, hlm. 99–127, 2002.

## Lisensi

- **Kode**: [MIT](LICENSE) © 2026 IchigoSky21.
- **Font**: [Martian Mono](https://github.com/evilmartians/mono) oleh Evil Martians, dimuat dari Google Fonts di bawah SIL Open Font License 1.1.

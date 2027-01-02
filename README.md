# Motobilist prototype

Konfigurator body kit 3D. Prototype Project Motobilist. Original design, not commercial.

## Menjalankan (Windows, Node sudah terpasang)

    npm install
    npm run dev

Buka alamat yang muncul (biasanya http://localhost:5173).
Coba dari HP di Wi-Fi yang sama: `npm run dev -- --host`, lalu buka alamat "Network".

Kontrol: drag = putar, klik kanan atau Shift+drag = geser, scroll atau cubit = zoom.
Tombol 1/9/3/7/0 = depan/belakang/samping/atas/3D, Z = solid/wireframe.

## Mengecek

    npm run check     # semua kit di semua mobil: batas desain, segitiga, celah, ruang roda, katalog
    npm run check -- coupe-01 campuran   # hanya 8 kombinasi campuran dengan semua aksesori
    npm run check -- suv-01 alur         # hanya sambungan tiga alur Old Style
    npm run check -- suv-01 aksesori     # semua aksesori di semua kit
    npm run check -- garasi              # garasi: segitiga, jarak ke mobil, mobil tidak terhalang, tulisan utuh di HP dan desktop
    npm run ui        # build lalu uji halamannya: memori, render, tata letak HP, kecepatan (butuh Chrome)
    npm run shots     # build lalu screenshot semua kit ke folder shots/ (butuh Chrome)
    npm run shots -- bodi   # hanya part Standar di ketiga bodi
    npm run shots -- suv    # hanya satu bodi, semua kit
    npm run shots -- garasi # garasi dengan ketiga bodi, desktop dan HP

`check` mencari celah, lubang tembus, part lepas, roda tertutup, permukaan yang berkedip (dua panel
berimpit), dan batas tiap mobil. Hasilnya tidak menggantikan melihat screenshot.
Pilih bodi lewat tombol Coupe, Hatchback, SUV di atas, atau langsung lewat alamat: `?mobil=hatchback`
atau `?mobil=suv`. Kit dan aksesori tetap terpasang saat bodi diganti. Aksesori yang belum cocok
diingat, lalu dipasang lagi begitu bodi atau bumpernya cocok.

Latar: tombol Studio / Garasi di kanan atas gambar. Garasi jadi awal, dan pilihan terakhir diingat di
browser. Garasi dimuat setelah mobil tampil; kalau gagal dimuat, mobil tetap tampil di latar Studio. Wireframe selalu memakai latar Studio supaya garisnya terbaca. Halaman uji selalu Studio.

Uji tanpa label: buka alamat yang sama dengan `?uji=1` (bodi lain: `?uji=1&mobil=suv`). Paling banyak lima varian per bagian, urutan
diacak tiap dibuka, hanya huruf. Pilih variannya lewat `"uji": true` atau `false` di `src/data/parts.json`. Ada mode siluet, dan jawabannya di tombol paling bawah.

## Struktur

- `src/data/cars.json`: dimensi, bentuk, dan tinggi garis sambungan tiap mobil.
  Semua angkanya ASUMSI. Blok `limits` di sini berisi batas desain mobil itu, juga ASUMSI dan
  bukan batas hukum.
  Blok `kits` berisi penyesuaian kit untuk mobil itu (misalnya tinggi grille Street Road A dan panel bawah
  gelap di SUV). Tanpa blok ini kit memakai ukuran aslinya.
- `src/data/limits.json`: nilai cadangan kalau sebuah mobil tidak punya batas sendiri, dan batas
  jumlah segitiga.
- `src/body/surface.js`: fungsi permukaan bodi. Bodi dan semua kit memakai fungsi yang sama.
- `src/body/body.js`: bagian tetap (bodi, lampu, kabin, spion, roda). `lamps.js`: gaya lampu.
  `overfender.js`: overfender pabrikan SUV. Ujung bawahnya ikut bumper dan skirt yang terpasang,
  dan anchor menjaga kit tetap di bawahnya.
- `src/kits/anchors.js`: anchor per slot, lebar dan tingginya dihitung dari permukaan bodi.
- `src/data/parts.json`: katalog part (slot, nama, keluarga, versi A/B, id kit, kompatibilitas, harga).
- `src/data/presets.json`: aksesori yang ikut terpasang lewat tombol Full kit.
- `src/kits/accessories.js`: aksesori tempel. Posisinya dihitung dari bodi atau bumper yang terpasang.
- `referensi/`: gambar arah desain.
- `src/kits/standard.js`, `jalan.js`, `jalan-b.js`, `lintasan.js`, `lintasan-b.js`, `bilah.js`, `warisan.js`: desain tiap keluarga kit, satu fungsi
  `generator(anchor) => THREE.Group` per slot. Tidak ada angka khusus per mobil.
  Ukuran dalam meter dikali `anchor.scale`, supaya proporsinya ikut tinggi bumper atau skirt mobil.
- `src/kits/tools.js`: alat gambar bersama (bukaan, sirip, batang, knalpot).
- `src/app.js`: konfigurator dan panel library. `src/uji.js`: halaman uji tanpa label.
- `src/viewport/install.js`: animasi part baru masuk dari arah pemasangannya.
- `src/viewport/viewport.js`: latar, render, dan gerak kamera. `framing.js`: posisi kamera tiap tombol
  tampilan, termasuk sudut khusus garasi (`GARAGE`).
- `src/viewport/garage/`: bengkel berwarna di sekitar mobil, dibuat sekali saat pertama ditampilkan.
  `index.js`: susunan tiap dinding dan kapan dinding disembunyikan. `props.js`: semua benda, rak kit,
  palet warna, dan ukuran ruang (`ROOM`, `SHELF`). `walls.js`: gambar dinding. `paint.js`: alat gambar
  tekstur dan goresan benda. `floor.js`: lantai, garis bay, dan bayangan mobil.
  `sign.js`: huruf MOTOBILIST. Di layar sempit tulisannya pindah ke bagian dinding yang terlihat (`SIGN`). `batch.js`: menggabung benda jadi satu mesh per dinding.
  Bumper dan skirt di rak dibuat oleh generator kit yang sama dengan yang dipakai mobil.
- `src/geometry/`: pembuat panel melengkung dari pola datar.

Nama kit di aplikasi dan nama internalnya (id dan file): Street Road = `jalan`, Sporty = `lintasan`,
Modern Cut = `bilah`, Old Style = `warisan`.

Slot: `front_bumper`, `side_skirt`, `rear_bumper`.

## Menambah kit

1. Buat `src/kits/<keluarga>.js` yang mengekspor satu generator per slot.
2. Daftarkan di `src/kits/index.js` dengan id kit (versi A/B punya id sendiri, misalnya `bilah-a`).
3. Tambahkan tiga baris di `src/data/parts.json`. Isi `compatibility` dengan bodi yang cocok.
4. Jalankan `npm run check`, lalu `npm run shots` dan lihat gambarnya.

## Menambah mobil

1. Salin satu blok di `src/data/cars.json` yang bentuknya paling dekat. Ganti `id`, `name`, dan
   `bodyType`. `bodyType` harus unik: tombol dan alamat `?mobil=` memakainya.
2. Ukur mobilnya (meter), isi `dimensions`, `shape`, dan `anchors` (tinggi garis sambungan bumper
   dan skirt). `width` adalah lebar total, termasuk overfender pabrikan.
3. Isi `limits`. Kalau kosong, dipakai nilai dari `limits.json`.
4. Pilih `style` (lampu, pintu, velg). Opsional: `factory` (bukaan bumper Standar), `overfender`,
   dan `kits` (penyesuaian kit lewat angka).
5. Tambahkan `bodyType` baru ke `compatibility` tiap part yang cocok di `parts.json`.
6. Jalankan `npm run check` dan `npm run shots`. Kalau ada kit yang janggal, ubah angka di blok
   `kits`, jangan menyalin kitnya.

## Daftar ASUMSI

Semua angka ini dipilih untuk prototype, belum diukur dari mobil asli dan belum diperiksa ke aturan
mana pun. Semuanya bisa diubah di data.

| Angka | Coupe | Hatchback | SUV | Tempat |
| --- | --- | --- | --- | --- |
| Panjang / lebar / jarak sumbu (m) | 4,40 / 1,80 / 2,62 | 4,05 / 1,77 / 2,58 | 4,45 / 1,86 / 2,70 | `cars.json`, `dimensions` |
| Tinggi (m) | 1,29 | 1,47 | 1,68 | `cars.json`, `shape.cabin.height` |
| Ground clearance bawaan (m) | 0,19 | 0,18 | 0,235 | `cars.json`, `rideHeight` |
| Tambahan depan / belakang / per sisi (cm) | 5 / 5 / 3 | 4 / 4 / 2,5 | 5 / 5 / 3 | `cars.json`, `limits` |
| Ground clearance minimal dengan kit (cm) | 12 | 12 | 17 | `cars.json`, `limits` |
| Sudut datang minimal (derajat) | 10 | 11 | 13 | `cars.json`, `limits` |
| Overfender pabrikan, lebar / tebal (cm) | - | - | 5,5 / 1,4 | `cars.json`, `overfender` |

- Bentuk bodi (`shape`), tinggi garis sambungan (`anchors`), dan bukaan bumper Standar (`factory`).
- Penyesuaian kit untuk bumper tinggi: blok `kits` milik SUV.
- Nilai cadangan di `limits.json`. Batas 5.000 segitiga per komponen adalah target, bukan ASUMSI.
- Ukuran ruang garasi, tinggi rak, dan jarak garis bay dari mobil (`src/viewport/garage/`).
- Harga di `parts.json` masih "[isi]".
- Kemasukakalan untuk fiberglass, titik baut, dan legalitas belum diperiksa siapa pun.

Aset: semua geometri, matcap, dan tekstur garasi dibuat lewat kode. Tidak ada aset pihak ketiga.
Library: three.js (MIT), Vite (MIT), Playwright (Apache 2.0, hanya untuk screenshot).

# Motobilist prototype

Konfigurator body kit 3D. Prototype, gambar konsep.

## Menjalankan (Windows, Node sudah terpasang)

    npm install
    npm run dev

Buka alamat yang muncul (biasanya http://localhost:5173).
Coba dari HP di Wi-Fi yang sama: `npm run dev -- --host`, lalu buka alamat "Network".

Kontrol: drag = putar, klik kanan atau Shift+drag = geser, scroll atau cubit = zoom.
Tombol 1/9/3/7/0 = depan/belakang/samping/atas/3D, Z = solid/wireframe.

## Mengecek

    npm run check     # semua kit di semua mobil: batas desain, segitiga, celah, ruang roda, katalog
    npm run check -- coupe-01 campuran   # hanya kombinasi campuran dan sambungan alur WARISAN
    npm run shots     # build lalu screenshot semua kit ke folder shots/ (butuh Chrome)
    npm run shots -- bodi   # hanya part Standar di ketiga bodi
    npm run shots -- suv    # hanya satu bodi, semua kit

Pilih bodi lewat tombol Coupe, Hatchback, SUV di atas, atau langsung lewat alamat: `?mobil=hatchback`
atau `?mobil=suv`. Kit dan aksesori tetap terpasang saat bodi diganti. Aksesori yang belum cocok
diingat, lalu dipasang lagi begitu bodi atau bumpernya cocok.

Uji tanpa label: buka alamat yang sama dengan `?uji=1` (bodi lain: `?uji=1&mobil=suv`). Paling banyak lima varian per bagian, urutan
diacak tiap dibuka, hanya huruf. Pilih variannya lewat `"uji": true` atau `false` di `src/data/parts.json`. Ada mode siluet, dan jawabannya di tombol paling bawah.

## Struktur

- `src/data/cars.json`: dimensi, bentuk, dan tinggi garis sambungan tiap mobil.
  Semua angkanya ASUMSI. Blok `limits` di sini berisi batas desain mobil itu, juga ASUMSI dan
  bukan batas hukum.
  Blok `kits` berisi penyesuaian kit untuk mobil itu (misalnya tinggi grille Jalan A dan panel bawah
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
- `src/geometry/`: pembuat panel melengkung dari pola datar.

Slot: `front_bumper`, `side_skirt`, `rear_bumper`.

## Menambah kit

1. Buat `src/kits/<keluarga>.js` yang mengekspor satu generator per slot.
2. Daftarkan di `src/kits/index.js` dengan id kit (versi A/B punya id sendiri, misalnya `bilah-a`).
3. Tambahkan tiga baris di `src/data/parts.json`.
4. Jalankan `npm run check`.

Aset: semua geometri dan matcap dibuat lewat kode. Tidak ada aset pihak ketiga.
Library: three.js (MIT), Vite (MIT), Playwright (Apache 2.0, hanya untuk screenshot).

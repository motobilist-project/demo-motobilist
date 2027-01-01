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

    npm run check     # batas desain, segitiga, celah, ruang roda, dan dimensi ekstrem
    npm run shots     # build lalu screenshot HP dan desktop ke folder shots/ (butuh Chrome)

## Struktur

- `src/data/cars.json`: dimensi, bentuk, dan tinggi garis sambungan tiap mobil.
- `src/data/limits.json`: batas desain. Semua nilainya ASUMSI, bukan batas hukum. Ubah di sini,
  atau timpa per mobil dengan blok `"limits": { "minGroundClearance": 0.16 }` di `cars.json`.
- `src/body/surface.js`: fungsi permukaan bodi. Bodi dan semua kit memakai fungsi yang sama.
- `src/body/body.js`: bagian tetap (bodi, lampu, kabin, spion, roda).
- `src/kits/anchors.js`: anchor per slot, lebar dan tingginya dihitung dari permukaan bodi.
- `src/kits/standard.js`: part Standar. Tiap part = fungsi `generator(anchor) => THREE.Group`.
- `src/geometry/`: pembuat panel melengkung dari pola datar.

Slot: `front_bumper`, `side_skirt`, `rear_bumper`.

Aset: semua geometri dan matcap dibuat lewat kode. Tidak ada aset pihak ketiga.
Library: three.js (MIT), Vite (MIT), Playwright (Apache 2.0, hanya untuk screenshot).

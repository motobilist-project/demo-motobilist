# Motobilist prototype (Tahap 1)

Jalankan di Windows (Node sudah terpasang):

    npm install
    npm run dev

Buka alamat yang muncul (biasanya http://localhost:5173).
Coba dari HP di Wi-Fi yang sama: `npm run dev -- --host`, lalu buka alamat "Network".

Kontrol: drag = putar, klik kanan atau Shift+drag = geser, scroll atau cubit = zoom.
Tombol 1/3/7/0 = depan/samping/atas/3D, Z = solid/wireframe.

Aset: semua geometri dan matcap dibuat lewat kode di `src/viewport/`. Tidak ada aset pihak ketiga.
Library: three.js (MIT), Vite (MIT).

# Frontend Lawanglimo

Mode mengikuti tema perangkat sampai pengguna memilih mode terang atau gelap dari navigasi. Pilihan tersimpan di browser yang sama dan berlaku juga untuk kalkulator ongkir.

## Mengelola foto galeri

Buka Admin → Slider untuk menambah, mengganti, atau menghapus foto promo di bagian atas beranda. Tekan Simpan Slider untuk menerapkan perubahan. Jika semua slot kosong, galeri akan disembunyikan. Foto produk tetap dapat dikelola di Admin → Produk.

## Mencoba dan menerbitkan

Jalankan `npm ci --legacy-peer-deps` dari folder `frontend`. Gunakan `npm start` untuk mencoba secara lokal atau `npm run build` untuk membuat build produksi.

Pertahankan nilai `REACT_APP_BACKEND_URL` yang dipakai oleh hosting saat ini jika frontend dan backend memakai domain terpisah. Untuk tes lokal, masukkan nilai itu di `frontend/.env.local`. URL-nya adalah alamat dasar backend tanpa akhiran `/api`.

Jika memperbarui repo GitHub yang sudah ada, ganti isi `frontend/` di branch baru dan tinjau lewat pull request sebelum merge.

# Lawanglimo · Poin member

Pembaruan dari app.rar, 26 Desember 2026. Satu toko dengan satu katalog dan akun member yang sama untuk transaksi di toko dan online. Paket ini berisi kode sumber React dan FastAPI. Belum diterbitkan ke situs atau database produksi.

## Pasang pada repo lama

1. Buat salinan cadangan database MongoDB dan simpan versi kode yang saat ini berjalan. Uji dahulu dengan database percobaan. Lakukan perubahan pada branch baru di repo yang telah dipakai.
2. Salin isi folder `app` ke akar repo yang berisi `frontend` dan `backend`. Pertahankan folder Git, berkas lingkungan dan pengaturan hosting milikmu. Jangan menumpuk menjadi `app/app`. Arsip ini sengaja tidak memuat riwayat Git, kredensial, dependensi terpasang atau build. Berkas APK bawaan tetap sama.
3. Perbarui **kedua bagian** bersama pada saat transaksi dihentikan sebentar. Jalankan backend baru lebih dulu. Jika hanya frontend yang terpasang, halaman tidak bisa membaca aturan baru. Matikan semua instance backend lama agar tidak lagi memproses pencairan rupiah.
4. Pastikan nama database dan alamat backend sesuai layanan lama. Jalankan backend dari dalam `backend` dengan Python 3.11 atau 3.12. Pertahankan perintah hosting jika sudah ada.

```sh
python -m pip install -r requirements.txt
python -m uvicorn server:app --host 0.0.0.0 --port 8000
```

5. Dari folder `frontend`, pertahankan variabel hosting yang sudah ada. Build ulang di layanan frontend. Direktori hasil build adalah `frontend/build`.

```sh
npm ci --legacy-peer-deps
npm run build
```

6. Setelah backend dan frontend siap, muat ulang halaman. Jika masih ada tab menggunakan tampilan lama, tutup lalu buka kembali. Login admin lama tetap digunakan jika database sama. Buka **Member** lalu uji akun percobaan sebelum aktivasi hadiah.

### Konfigurasi server

- `MONGO_URL` dan `DB_NAME` mengikuti koneksi MongoDB milik toko. Server memerlukan izin membuat indeks dan koleksi. Saat pertama berjalan, server menambahkan indeks, tarif awal dan dua hadiah contoh nonaktif. Data komisi dan pencairan tidak dihapus.
- Gunakan `JWT_SECRET` yang kuat, privat dan tetap sama di setiap proses. Bila kosong atau masih bernilai bawaan, server memakai kunci acak sementara sehingga sesi bisa putus saat restart atau pindah proses. Simpan di pengaturan rahasia hosting. Jangan masukkan ke repo.
- Hanya untuk database kosong, set `INITIAL_ADMIN_PASSWORD` sebelum startup pertama, minimal delapan karakter. Username awal adalah `admin`. Akun admin yang sudah ada tetap menggunakan password lamanya. Jika toko masih menggunakan password bawaan versi lama, ubah di menu Akun sebelum menerima penukaran.
- Pertahankan `SITE_URL`, `CORS_ORIGINS` dan variabel penyimpanan foto R2/S3 dari backend lama. Batasi origin pada alamat toko yang dipakai.
- `REACT_APP_BACKEND_URL` ada di pengaturan frontend. Jika backend terpisah, gunakan URL dasarnya tanpa akhiran `/api`. Jika memakai domain yang sama, arahkan `/api` ke backend. Gunakan HTTPS di hosting.

## Pengaturan pertama

- Di **Admin → Poin & hadiah**, tinjau tarif. Nilai awal Rp1.000 per poin. Sesuaikan kuota dan biaya hadiah dengan margin barang. Dua contoh, pulsa Rp5.000 seharga 1.000 poin dan token listrik Rp20.000 seharga 4.000 poin, tersembunyi sampai admin mengaktifkan **Tampilkan ke member**. Tambahkan hadiah lain sendiri. Foto panduan memakai data simulasi.
- Ubah tarif kapan pun diperlukan. Pesanan mengingat tarif ketika dicatat. Sisa belanja disimpan menurut tarif sehingga tidak mengubah poin yang telah dihasilkan. Misalnya dua belanja Rp600 dan Rp400 pada tarif awal menghasilkan satu poin. Tidak ada kedaluwarsa otomatis.
- Di **Akun khusus kasir**, isi username dan password tersendiri. Satu akun kasir terbatas bisa masuk dari `/admin/login` untuk cari member dan catat penjualan fisik. Area ini membutuhkan internet. Gunakan admin untuk pesanan online, perubahan status dan penukaran.
- Di **Member → Tambah Member**, buat username, nama dan password. Kode diskon opsional. Kupon lama tetap menjadi diskon. Transaksi baru menghasilkan poin untuk username pembeli, tanpa komisi rupiah bagi pemilik kupon.
- Buka **Member → Poin**. Cocokkan saldo lama per akun dengan data asli. Saldo lama dihitung dari komisi pesanan selesai ditambah koreksi dan dikurangi pencairan. Catatan pencairan tersedia dalam arsip. Jika saldo positif, pilih **Konversi seluruh saldo lama**, tentukan jumlah poin yang disepakati dan tulis alasan. Konfirmasi hanya setelah nilainya cocok. Tidak ada konversi otomatis. Satu akun dapat dikonversi sekali. Gunakan koreksi beralasan jika perlu menyesuaikan poin sesudahnya. Saldo negatif harus ditinjau terpisah.
- Riwayat pesanan berkomisi lama dilindungi. Periksa pesanan lama yang masih berjalan dan isi username pembeli yang benar sebelum menyelesaikannya. Hentikan pemakaian fitur pencairan rupiah lama. Jangan kembali menjalankan aplikasi lama setelah ada konversi atau penukaran tanpa rekonsiliasi untuk mencegah pembayaran ulang.

## Prosedur harian

- **Di toko** masukkan username dan total yang benar-benar dibayar. Untuk sistem kasir yang sudah punya nomor nota, gunakan nomor unik di kolom opsional, misalnya K1-20261226-007. Tanpa nota, server menyediakan kode otomatis. Klik dua kali atau kirim ulang permintaan yang sama tidak menggandakan catatan. Jika halaman ditutup saat koneksi putus, cek riwayat dulu sebelum membuat transaksi baru. Transaksi baru tanpa nomor nota yang sama tidak bisa otomatis dikenali sebagai duplikat.
- **Online** pembeli yang login mendapat isian username otomatis di keranjang. Pesan dari keranjang berisi referensi WA. Tempel pesan lengkap ke **Pesanan → Tambah Pesanan** atau isi manual. Cek nama, barang, username dan nilai bersih tanpa ongkir. Simpan dan tandai **Selesai** sesudah lunas dan selesai. Pengambilan di kios cukup memakai catatan pesanan tersebut. Klik WhatsApp saja tidak memberi poin. Tidak ada penerimaan pesan otomatis dari WhatsApp.
- **Penukaran** member memilih hadiah di `/member`, memasukkan tujuan bila perlu dan mengonfirmasi password sendiri. Poin dan kuota langsung ditahan. Di **Poin & hadiah** tekan **Proses** dan cek tujuan. Lakukan pengisian manual di penyedia yang biasa dipakai atau serahkan barang. Masukkan bukti pengisian atau token PLN ke kolom pesan privat sebelum menandai **Selesai**. Jangan masukkan token ke catatan pesanan publik. Bila pengiriman dipastikan gagal, tolak dengan alasan untuk mengembalikan poin dan kuota. Jika status dari penyedia belum pasti, tunggu konfirmasi sebelum mengulang.
- **Retur** cari transaksi di Pesanan dan pilih Dibatalkan. Untuk retur sebagian edit total bersih. Poin dihitung ulang. Jika saldo akan negatif, pembaruan ditolak. Periksa penukaran aktif dan sepakati koreksi sebelum melanjutkan. Jangan menolak hadiah yang sudah benar-benar diserahkan.
- **Batas fungsi** kasir ini mencatat nilai struk untuk poin tanpa memotong inventaris produk, mencetak struk, mengelola pembayaran atau membeli pulsa otomatis. Kuota hadiah berdiri sendiri. Untuk mengubah jumlah hadiah yang dapat ditukar, edit kuota totalnya, yang mencakup permintaan aktif dan yang sudah selesai.

## Verifikasi sebelum rilis

Jalankan dari folder backend dalam lingkungan tes terpisah setelah memasang dependensi utama.

```sh
python -m pip install -r requirements-test.txt
python -m pytest tests/test_loyalty.py -q
```

Tes memakai MongoDB tiruan di memori dan akun simulasi. Uji kembali di staging dengan konfigurasi hosting sendiri. Coba transaksi fisik, tempel pesan pesanan, ubah status, uji penolakan, serta cek riwayat seorang member dengan saldo lama. Periksa tampilan pada perangkat toko. Pengujian lokal belum mencakup MongoDB produksi, R2, pengiriman WhatsApp nyata, penyedia pulsa atau APK Android.

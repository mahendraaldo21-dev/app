# Lawanglimo Mart · Kupon dan affiliate
26 Desember 2026 · Pembaruan kode sumber untuk aplikasi React dan FastAPI yang sudah ada

## Cara menandai barang

1. Di **Admin → Produk**, cari nama atau kategori, misalnya beras.
2. Centang **Tidak bisa didiskon pakai kode** di bawah nama barang. Tunggu konfirmasi tersimpan. Centang ini juga ada di formulir tambah dan edit.
3. Aktifkan **Hanya yang tidak bisa didiskon pakai kode** untuk meninjau pilihanmu. Lepas centang di baris produk untuk mengizinkan kode lagi.
4. Periksa halaman toko. Label muncul di kartu produk, pilihan varian, detail dan keranjang. Semua varian mengikuti produk induk.

**Penting sebelum dibuka ke pelanggan** · Produk lama tetap menerima kode sampai kamu menandainya. Tidak ada penandaan otomatis berdasarkan nama atau kategori. Tandai sembako dan barang bermargin tipis terlebih dahulu. Harga jual dan harga coret tetap berfungsi. Barang promo yang tidak dicentang masih bisa mendapat potongan tambahan dari satu kode.

## Cara kerja kode

Pembeli memilih satu kupon toko atau satu kode affiliate per pesanan. Untuk mengganti kode yang dipakai, tekan **Hapus** lalu masukkan kode lain. Jika seluruh produk dikecualikan, keranjang tetap bisa dipesan tanpa kode.

- Di **Admin → Kupon**, periksa kupon toko yang sudah ada. Untuk promo 90% dengan batas Rp10.000, isi persen 90 dan maksimal potongan 10000. Isi minimal, masa berlaku dan kuota sesuai kebutuhan. Aplikasi tidak menerbitkan kupon toko baru secara otomatis. Kupon toko tidak memberi komisi.
- Di **Admin → Member**, daftarkan member. Kosongkan kolom kode supaya member memilih kodenya sendiri setelah masuk. Kode yang sudah dibuat bersifat tetap. Gunakan 3–20 huruf atau angka tanpa spasi. Kode harus unik di antara kupon dan member.
- Kode aktif milik member memakai diskon **5% tanpa batas potongan**. Pemilik boleh memakainya sendiri. Sistem tetap memeriksa status akun, masa berlaku, kuota dan minimal yang sudah ada. Kode lama yang masih terhubung ke member mengikuti tarif affiliate baru.
- Potongan hanya memakai jumlah harga jual produk yang memenuhi syarat. Minimal belanja kupon juga mengikuti jumlah tersebut. Ongkir dan barang yang dicentang tidak menghasilkan komisi. Persen dihitung sesudah menjumlahkan barang dan dibulatkan ke bawah ke rupiah penuh.
- Saat pesanan **Selesai**, pemilik kode mendapat **2% × (subtotal yang memenuhi syarat − potongan affiliate)**. Username pembeli hanya menyimpan riwayat. Tidak ada poin belanja otomatis untuk transaksi baru.

### Contoh satu keranjang

Beras Rp75.000 dicentang, sapu Rp100.000 dan panci Rp200.000 tidak dicentang. Subtotal Rp375.000, dasar diskon Rp300.000.

| Pilihan | Potongan | Pembayaran tanpa ongkir | Saldo pemilik kode |
|---|---:|---:|---:|
| Tanpa kode | Rp0 | Rp375.000 | Rp0 |
| Kupon 90% maks. Rp10.000 | Rp10.000 | Rp365.000 | Rp0 |
| Affiliate 5% | Rp15.000 | Rp360.000 | Rp5.700 |

Pada subtotal yang memenuhi syarat sebesar Rp200.000, kedua kode memberi potongan Rp10.000. Untuk contoh Rp300.000 di atas, affiliate menghemat Rp5.000 lebih banyak.

## Pesanan, kasir dan retur

**Online** · Pembeli memesan lewat WhatsApp. Di **Pesanan → Tambah Pesanan**, tempel pesan lengkap. Referensi WA memuat rincian dari server selama 7 hari. Harga dan izin kode diperiksa lagi saat penyimpanan. Nama penerima perlu dilengkapi jika kosong. Jika harga sudah berubah, minta keranjang terbaru dan konfirmasi kembali. Pastikan belum ada pesanan dengan nota yang sama. Klik WhatsApp saja tidak mencatat pembayaran atau komisi.

**Manual dan kasir** · Untuk pesanan manual dengan kode, masukkan satu kode dan pilih produk dari katalog. Di kasir, cari barang beserta variannya dan isi jumlah sebelum menekan **Lunas · Simpan transaksi**. Totalnya dihitung otomatis. Total nota manual tanpa rincian hanya berlaku tanpa kode. Isi nomor nota unik untuk membantu mendeteksi transaksi ganda. Jika pembeli memesan melalui WhatsApp dan membayar di kios, selesaikan pesanan yang sudah dicatat.

**Retur** · Untuk retur sebagian, edit pesanan yang memiliki rincian produk. Kurangi jumlah menjadi yang tetap dibeli. Harga, aturan dan status pengecualian produk mengikuti saat pesanan dicatat. Potongan dan komisi dihitung ulang. Untuk retur penuh pilih **Dibatalkan**. Untuk mengganti kode pesanan yang disimpan, batalkan dan buat pesanan baru dengan referensi berbeda. Pembatalan mengeluarkan transaksi dari hitungan kuota kupon. Jika komisi sudah dikonversi, saldo affiliate bisa menjadi minus. Komisi berikutnya menutup selisih. Penukaran baru ditahan selama masih minus. Periksa juga pengajuan hadiah yang sudah menunggu sebelum memprosesnya.

## Saldo dan hadiah

Di halaman **Member**, buka **Tukar jadi poin**, masukkan jumlah poin dan password. Pada kurs awal, saldo Rp5.700 bisa ditukar menjadi 5 poin dan menyisakan Rp700. Saldo affiliate tidak dapat dicairkan tunai. Admin dapat mengganti kurs untuk penukaran berikutnya di **Poin & hadiah**.

Pada database kosong, contoh pulsa Rp5.000 bernilai **8 poin** dan belum aktif. Periksa biaya dan kuota sebelum mengaktifkan hadiah. Jika hadiah sudah ada, nilainya dipertahankan. Edit secara manual untuk mengubahnya. Poin ditahan ketika member mengajukan penukaran. Admin memproses pulsa, token dan hadiah secara manual. Tulis bukti di kolom privat saat menyelesaikan permintaan. Jika ditolak, poin kembali.

**Data lama** · Cek saldo, riwayat dan biaya hadiah di salinan database terlebih dahulu. Poin belanja versi sebelumnya tetap tercatat. Jangan langsung mengaktifkan hadiah murah untuk saldo lama tanpa memeriksa jumlah poin yang beredar. Saldo rupiah lama terpisah dari saldo affiliate baru. Fitur **Member → Poin** untuk koreksi dan konversi saldo lama hanya dipakai setelah rekonsiliasi. Saldo lama tidak ditukar otomatis. Konversi saldo lama hanya sekali per akun. Pesanan versi lama tidak mendapat tambahan komisi baru secara retroaktif.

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

## Pemeriksaan teknis

- Perbarui backend dan frontend pada rilis yang sama. Perubahan menyertakan `backend/pricing.py». Salinan ini belum dipasang ke hosting dan tidak berisi data produksi.
- Periksa duplikasi kode sebelum menjalankan layanan. Indeks unik pada `coupons.code» dibutuhkan. Dokumen produk yang belum punya `no_code_discount» dianggap tidak dicentang. Tidak perlu mengubah data produk secara massal.
- Endpoint validasi memakai rincian ID barang, varian dan kuantitas. Server menghitung harga berdasarkan katalog. Total yang diketik di pesan WhatsApp tidak dijadikan dasar komisi. Harga harus rupiah utuh. Klien lama yang hanya mengirim subtotal perlu diperbarui.
- Draft keranjang disimpan di `order_drafts» dan dijadwalkan terhapus sesudah tujuh hari. Isinya terbatas pada rincian harga, barang, kode, referensi serta ID pemilik kode bila ada. Nama dan alamat pengiriman tidak disimpan dalam draft.
- Kasir belum terhubung ke mesin pembayaran, printer atau stok otomatis. Gunakan akun kasir tersendiri. APK bawaan tidak dibangun ulang.

## Verifikasi sebelum rilis

Jalankan dari folder backend dalam lingkungan tes terpisah setelah memasang dependensi utama.

```sh
python -m pip install -r requirements-test.txt
python -m pytest tests/test_loyalty.py -q
```

Tes memakai MongoDB tiruan di memori dan akun simulasi. Uji kembali di staging dengan konfigurasi hosting sendiri. Coba transaksi fisik, tempel pesan pesanan, ubah status, uji penolakan, serta cek riwayat seorang member dengan saldo lama. Periksa tampilan pada perangkat toko. Pengujian lokal belum mencakup MongoDB produksi, R2, pengiriman WhatsApp nyata, penyedia pulsa atau APK Android.

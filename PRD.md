# Product Requirements Document (PRD)
**Nama Proyek:** Pasar & Jasa Warga (Direktori UMKM Hyperlocal Kelurahan)  
**Konteks:** Program Pengabdian Masyarakat (Pengmas) Tingkat Kelurahan  
**Target Waktu Pengembangan:** 5–6 Hari Kerja (MVP Siap Demo)  
**Target Platform:** Mobile-First Web App (SPA via Browser HP, Tanpa Instalasi)

---

## 1. Latar Belakang & Tujuan
Warga di tingkat kelurahan sering kali tidak mengetahui usaha atau jasa yang dimiliki tetangganya sendiri di RT/RW sekitar. Sebaliknya, pelaku UMKM rumahan dan penyedia jasa lokal (jahit, servis AC, katering, warung, guru les) kesulitan mempromosikan usahanya secara rapi selain mengirim pesan berulang di grup WhatsApp.

**Tujuan Produk:**
1. Menghubungkan **warga pencari produk/jasa** dengan **pelaku UMKM tetangga** berdasarkan kedekatan wilayah (RW/RT).
2. Menghilangkan hambatan adopsi (*zero-friction*): warga bisa mencari dan mendaftarkan usaha **tanpa perlu membuat akun/login**.
3. Menjadi media praktik langsung (*live demo*) saat acara pengmas: pelaku usaha mendaftar lewat HP di lokasi, panitia menyetujui (*ACC*), dan usaha langsung tayang di layar proyektor beserta QR Code promosinya.

---

## 2. Target Pengguna (Personas)
1. **Warga Pembeli / Pencari Jasa (Publik — Tanpa Login)**
   * Dominan ibu rumah tangga, bapak-bapak, dan warga umum usia 20–60 tahun.
   * Menggunakan HP Android/iOS dengan jaringan seluler standar.
   * Butuh pencarian cepat, filter RT/RW terdekat, patokan alamat yang jelas, dan tombol langsung ke WhatsApp.
2. **Pelaku UMKM / Penyedia Jasa Lokal (Publik — Tanpa Login)**
   * Pedagang kuliner, pemilik warung, tukang servis, penjahit, *laundry*, dll.
   * Tidak terbiasa mengisi formulir panjang atau verifikasi email.
   * Butuh form pendaftaran 1 halaman (bisa jepret langsung dari kamera HP) dan QR Code / link usaha untuk dibagikan ke Status WA.
3. **Admin Moderasi (Panitia Pengmas / Staf Kelurahan — Login Email & Password)**
   * Bertugas memverifikasi data masuk agar bebas spam, merapikan *typo*, dan memantau statistik dampak pengmas (total UMKM terdaftar & jumlah klik tombol WhatsApp).

---

## 3. Ruang Lingkup Fitur (MVP)

### A. Beranda & Katalog Publik (`/`)
* **Header Ringkas:** Nama aplikasi, nama kelurahan (konfigurasi via `.env`), dan tombol mencolok **"+ Daftar Usaha"**.
* **Pencarian Instan:** Mencari berdasarkan nama usaha, deskripsi produk/jasa, atau patokan alamat (dengan *debounce* 300ms).
* **Filter Kategori & Wilayah (RW/RT):**
  * Chip horizontal cepat untuk Kategori (*Semua, Kuliner, Jasa & Servis, Warung & Sembako, Fashion & Jahit, Lainnya*).
  * Tombol **"Filter RT/RW"** yang membuka *Bottom Sheet* untuk memilih RW dan RT agar nyaman dijangkau ibu jari.
* **Daftar Kartu UMKM:** Menampilkan foto terkompresi (rasio 4:3), badge kategori, nama usaha, badge lokasi (`RT 03 / RW 05`), jam buka, kisaran harga, dan tombol hijau **"Chat WA"**.
* **Empty State Ramah:** Pesan jelas jika hasil filter kosong disertai tombol *"Reset Filter"* atau ajakan mendaftarkan usaha.

### B. Halaman Detail Usaha (`/usaha/:slug`)
* Foto usaha ukuran besar, nama usaha, nama pemilik, kategori, kisaran harga, jam operasional, dan deskripsi lengkap.
* **Kotak Lokasi & Patokan Alamat:** Menampilkan RT/RW serta patokan alamat sehari-hari (contoh: *"Sebelah Masjid Al-Ikhlas, pagar hijau"*).
* **Sticky Bottom CTA:** Tombol **"Pesan / Tanya via WhatsApp"** yang menempel di bagian bawah layar.
  * Mengarahkan ke `https://wa.me/{whatsapp_number}?text={pesan_otomatis}`.
  * Memicu pencatatan klik WA (*analytics*) secara asinkron tanpa menghambat pembukaan WhatsApp.
* **Kotak Promosi Mandiri (Nilai Jual Utama Pengmas):**
  * Menampilkan **QR Code** permanen yang mengarah ke URL halaman usaha tersebut.
  * Tombol **"Simpan Gambar QR"** (unduh PNG siap cetak/pasang di Status WA).
  * Tombol **"Salin Link Usaha"** dan **"Bagikan ke WA"** (Web Share API dengan *fallback* salin tautan).

### C. Form Pendaftaran Usaha Mandiri (`/daftar`)
* Satu halaman tanpa login, ramah pengguna awam.
* **Field Formulir:**
  1. Nama Usaha *(wajib, maks 80 karakter)*
  2. Nama Pemilik *(wajib, maks 60 karakter)*
  3. Kategori Usaha *(wajib, pilihan dari tabel `categories`)*
  4. RW *(wajib, dropdown 01–20)* & RT *(wajib, dropdown 01–20)*
  5. Patokan Alamat *(wajib, contoh placeholder: "Depan Pos Kamling RT 03")*
  6. Nomor WhatsApp Aktif *(wajib, otomatis dinormalisasi ke format `628...`)*
  7. Kisaran Harga *(opsional, contoh: "Mulai Rp 10.000")*
  8. Jam Buka *(opsional, contoh: "Setiap hari, 07.00 - 20.00")*
  9. Deskripsi Singkat Produk/Jasa *(wajib, maks 300 karakter)*
  10. Foto Produk/Tempat Usaha *(wajib, support kamera langsung `capture="environment"` atau galeri, otomatis dikompresi ke WebP < 150 KB di browser sebelum upload)*.
* **Feedback Pengiriman:** Menampilkan progres kompresi & unggah, lalu layar sukses: *"Pendaftaran berhasil dikirim! Panitia sedang memeriksa data Anda agar segera tampil di katalog."*

### D. Panel Moderasi Admin (`/admin/login` & `/admin`)
* **Login Admin (`/admin/login`):** Autentikasi Supabase Auth (Email + Password). Pendaftaran akun baru dimatikan dari dashboard Supabase.
* **Statistik Ringkas Pengmas:**
  * Total UMKM Tayang (`approved`)
  * Total Menunggu Persetujuan (`pending`)
  * Total Klik Tombol WhatsApp (akumulasi seluruh UMKM — sebagai data laporan pengmas)
* **Tab Moderasi:** `Menunggu (Pending)` | `Tayang (Approved)` | `Ditolak (Rejected)`.
* **Aksi Admin per Data:**
  * **Setujui (ACC):** Mengubah status menjadi `approved` agar langsung tayang di katalog publik.
  * **Edit Cepat:** Memperbaiki *typo* nama, patokan alamat, nomor WA, atau kategori lewat modal/drawer.
  * **Tolak / Hapus:** Mengubah status ke `rejected` atau menghapus permanen baris data sekaligus file fotonya di Supabase Storage.

---

## 4. Non-Functional Requirements & Batasan MVP
* **Kecepatan Muat:** Semua foto UMKM yang tersimpan di Storage wajib berukuran maksimal 150 KB (format WebP) agar ringan dibuka dengan sinyal seluler 4G standar.
* **Aksesibilitas Layar HP:** Ukuran teks isi dan `<input>` minimal `16px` (mencegah *auto-zoom* di Safari iOS), tinggi tombol aksi minimal `48px`.
* **Di Luar Ruang Lingkup (Out of Scope MVP):** Keranjang belanja, *payment gateway*, fitur *chat* internal dalam web, sistem ulasan/rating bintang, dan registrasi akun warga.

---

## 5. Skenario Verifikasi Live Demo Pengmas (Acceptance Criteria)
1. 10 warga secara bersamaan membuka link web dari QR proyektor dan mengakses katalog tanpa error.
2. Warga mengisi `/daftar` memakai foto kamera HP (ukuran asli 3–6 MB) → terkompresi < 150 KB dan terkirim dalam < 5 detik.
3. Admin membuka `/admin` lewat HP/laptop, menekan **Setujui**, dan dalam hitungan detik usaha tersebut muncul di `/` saat proyektor di-*refresh*.
4. Warga membuka detail usahanya, mengunduh QR Code PNG, dan menekan tombol WhatsApp → aplikasi WhatsApp terbuka dengan nomor `628...` dan pesan otomatis yang valid.
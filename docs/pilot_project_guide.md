# Panduan Pilot Project 1 Bulan — RT Percontohan Kelurahan Meruya Utara

Panduan operasional ini disusun bagi tim Pengabdian Masyarakat (Pengmas) bersama Pengurus RT/RW untuk menjalankan uji coba nyata (**Pilot Project**) aplikasi **Pasar & Jasa Warga + Transparansi Kas RT** secara terukur, manusiawi, dan ramah warga senior.

> **Lokasi Percontohan Disarankan:** **RT 10 / RW 04 Kelurahan Meruya Utara** (Kawasan Jl. Mawar Putih / sekitar RPTRA Meruya Utara, Kec. Kembangan, Jakarta Barat 11620). Tim dapat menyesuaikan nomor RT/RW sesuai mitra pengurus setempat.

---

## 1. Tujuan & Prinsip Pilot Project

1. **Membuktikan dampak nyata (bukan sekadar demo aplikasi):** Mengurangi waktu rekap Bendahara RT, meningkatkan rasa percaya warga lewat bukti struk terbuka, serta membantu pelaku UMKM rumahan mendapat pesanan WhatsApp langsung dari tetangga.
2. **Menjaga Privasi & Kerukunan Warga (*Transparansi Bermartabat*):**
   - **Buku Kas & Foto Struk Belanja** dibuka 100% agar publik bisa memverifikasi setiap rupiah pengeluaran.
   - **Daftar rumah yang belum bayar iuran DILARANG ditampilkan secara terbuka.** Warga memeriksa status rumahnya secara pribadi dengan *Nomor Rumah + 4 digit Kode Akses*, sementara Bendahara mengirim pengingat pribadi 1-on-1 lewat WhatsApp dengan bahasa sopan.
3. **Zero-Install & Ramah Lansia:** Warga cukup membuka 1 tautan web dari Grup WA RT tanpa perlu unduh aplikasi di Play Store/App Store dan tanpa login akun.

---

## 2. Jadwal Pelaksanaan 4 Minggu

### Minggu 1 — Persiapan Teknis & Pendampingan Pengurus RT
- [ ] **Aktivasi Database Supabase:**
  - Pastikan skema utama (`schema.md`), skema Kas RT (`docs/schema_kas_rt.sql`), dan akun Admin/Bendahara di Supabase Auth sudah aktif.
  - Opsional untuk latihan sebelum live: jalankan `docs/seed_demo.sql` dan `docs/seed_kas_rt_demo.sql`, lalu bersihkan data demo sebelum memasukkan data warga asli.
- [ ] **Konfigurasi Rekening / QRIS Bendahara:**
  - Masuk ke `/admin` -> tab **Kas & Iuran RT** -> klik tombol **Rekening / QRIS**.
  - Isi Nama Bendahara, Nomor WhatsApp Bendahara, Nama Bank/E-Wallet, Nomor Rekening, Atas Nama, serta unggah gambar QRIS Kas RT (jika ada).
- [ ] **Input Daftar Rumah Percontohan (10–25 KK Awal):**
  - Tambahkan data warga melalui tombol **+ Rumah** di Panel Bendahara (Nomor Rumah, Nama Kepala Keluarga, Nomor WA, Nominal Iuran Bulanan, dan **4 digit Kode Akses** unik per rumah).
  - Bagikan kode akses 4 digit secara **pribadi (japri WA atau kartu kertas kecil)** ke masing-masing rumah agar tidak tersebar di grup.
- [ ] **Onboarding 5–10 UMKM Tetangga:**
  - Dampingi pedagang sekitar RT 10/RW 04 (warung makan, jasa servis AC/kulkas, jahit, galon/gas, les privat) mendaftar lewat `/daftar`.
  - ACC dari `/admin`, lalu unduh **Poster QR Promosi** dari halaman detail masing-masing usaha (`/usaha/:slug`), cetak di kertas A5/A4, dan laminating untuk ditempel di depan warung/gerobak.

### Minggu 2 — Sesi Sosialisasi & Live Demo di RPTRA / Balai RT
Durasi ideal: **60–90 menit** (dihadiri Ketua RT, Bendahara, Ibu-ibu PKK/Dasawisma, dan perwakilan warga senior).

| Waktu | Agenda | Aktivitas Praktis |
| :--- | :--- | :--- |
| 00–10 mnt | Pembukaan oleh Ketua RT | Pengenalan manfaat aplikasi untuk ekonomi warga & keterbukaan kas RT. |
| 10–25 mnt | Demo Pasar Warga & Poster QR | Warga langsung scan QR di proyektor/spanduk, cari usaha tetangga, dan coba tombol **Chat WA**. |
| 25–45 mnt | Demo Transparansi Kas RT (`/kas`) | Warga melihat **Saldo Kas**, klik **Lihat Foto Struk Belanja**, lalu praktik fitur **Cek Iuran Saya** memakai nomor rumah & kode akses masing-masing. |
| 45–60 mnt | Uji Coba Ramah Orang Tua (Usability Test) | Minta 3–5 warga usia > 50 tahun mencoba langsung di HP mereka sendiri sambil tim mencatat kendala ukuran huruf, tombol, atau bahasa. |
| 60–75 mnt | Praktik Pendaftaran UMKM (`/daftar`) | 2–3 pemilik usaha mendaftar langsung dari HP, lalu panitia ACC di layar agar warga melihat usaha langsung tayang. |
| 75–90 mnt | Tanya Jawab & Pembagian Link Grup WA | Pin link aplikasi di deskripsi Grup WA RT 10/RW 04. |

### Minggu 3 — Operasional Harian Mandiri (Pendampingan Ringan)
- [ ] **Alur Pembayaran Iuran Warga:**
  1. Warga membuka `/kas` -> ketuk **Cek Iuran Saya** -> masukkan No. Rumah & 4 digit Kode Akses.
  2. Jika status masih *Belum Tercatat*, warga langsung melihat nomor rekening / QRIS Kas RT, menekan **Salin**, melakukan transfer, lalu menekan tombol hijau **Konfirmasi Bayar ke Bendahara** (pesan WA otomatis terisi No. Rumah, Bulan, dan Nominal).
  3. Bendahara menerima bukti transfer di WA -> buka `/admin` -> tab **Kas & Iuran RT** -> ketuk 1 kali tombol **Tandai Lunas**. Saldo kas & buku mutasi anonim (*"Setoran Iuran Warga"*) otomatis bertambah.
- [ ] **Alur Pencatatan Pengeluaran Kas:**
  - Setiap kali RT belanja operasional (lampu jalan, fogging, kerja bakti, honor kebersihan), Bendahara mencatat lewat tombol **+ Catat Kas** dengan **wajib memotret struk belanja** (otomatis terkompresi < 150 KB).
- [ ] **Moderasi UMKM Baru:**
  - Tim/Admin memeriksa tab **Menunggu** di `/admin` minimal 1 kali sehari agar usaha baru cepat tayang.

### Minggu 4 — Siklus Tutup Buku Akhir Bulan & Evaluasi Dampak
- [ ] **Tanggal 25–28 (Pengingat Sopan 1-on-1):**
  - Bendahara melihat daftar rumah berstatus *Belum* di Panel Bendahara (hanya terlihat oleh Bendahara), lalu klik tombol **Ingatkan WA** untuk mengirim pesan sopan secara pribadi kepada warga yang belum sempat membayar.
- [ ] **Tanggal 1 Bulan Berikutnya (Laporan Transparansi ke Grup WA):**
  1. Buka `/admin` -> tab **Kas & Iuran RT** -> pilih bulan yang baru berakhir.
  2. Klik **Poster WA (PNG)** untuk mengunduh kartu ringkasan saldo kas + grafik partisipasi + 3 pengeluaran terbesar + QR Code verifikasi.
  3. Kirim gambar Poster PNG tersebut ke **Grup WA RT 10 / RW 04** sebagai laporan resmi bulanan yang ringkas dan mudah dibaca warga senior.
  4. Klik **CSV Kas** untuk mengunduh rekap Excel/Spreadsheet sebagai arsip cetak pengurus RT/RW.

---

## 3. Lembar Pengukuran Dampak Pengmas (KPI Evaluasi)

Gunakan tabel berikut untuk mencatat data **Sebelum (Baseline)** dan **Sesudah 1 Bulan Pilot Project** sebagai bahan laporan akhir Pengabdian Masyarakat, presentasi evaluasi, atau publikasi jurnal pengabdian.

### A. Indikator Kuantitatif (Terukur dari Sistem & Observasi)

| No | Indikator Dampak | Cara Pengukuran | Sebelum Pilot (Baseline) | Target 1 Bulan | Hasil Aktual |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | **Waktu Rekap Kas Bulanan Bendahara** | Wawancara + stopwatch simulasi rekap | ± 120–180 menit/bulan (buku tulis) | ≤ 30 menit/bulan (hemat > 75%) | ___ menit |
| 2 | **Kepatuhan Pembayaran Iuran Tepat Waktu** | Persentase lunas di Panel Bendahara per akhir bulan | ___ % rumah | Naik ≥ +15% dari baseline | ___ % rumah |
| 3 | **Transparansi Pengeluaran Berbukti Struk** | Persentase pengeluaran dengan foto struk terunggah | ___ % (sering tercecer) | 100% berfoto struk | ___ % |
| 4 | **Jumlah UMKM Lokal Terdaftar & Tayang** | KPI Panel Admin (`/admin`) | 0 (belum terdata digital) | ≥ 10 UMKM aktif | ___ UMKM |
| 5 | **Interaksi Pemesanan Langsung (Klik WA)** | Total `wa_clicks` di Panel Admin & CSV | 0 | ≥ 30 klik WA dalam 1 bulan | ___ klik |
| 6 | **Distribusi Laporan Bulanan di Grup WA** | Jumlah bulan poster PNG & arsip CSV dibagikan | Jarang / foto buku buram | 100% rutin tgl 1 + QR aktif | ___ kali |

### B. Indikator Kualitatif & Ramah Warga Senior (Survei Singkat 10–15 Responden)

Gunakan skala sederhana **1 (Sangat Sulit / Tidak Setuju)** sampai **5 (Sangat Mudah / Sangat Setuju)**:

1. **Keterbacaan & Kemudahan (Warga Usia > 45 Tahun):** *"Tulisan saldo kas, daftar usaha, dan tombol-tombol mudah dibaca dan ditekan di HP saya."* -> Rata-rata skor: `___ / 5`
2. **Kepercayaan terhadap Pengelolaan Kas RT:** *"Saya merasa lebih tenang dan percaya karena bisa melihat mutasi kas dan foto struk belanja kapan saja."* -> Rata-rata skor: `___ / 5`
3. **Kenyamanan Privasi (*Transparansi Bermartabat*):** *"Saya setuju daftar tunggakan tidak dibuka ke semua orang dan hanya bisa dicek masing-masing rumah dengan kode akses."* -> Rata-rata skor: `___ / 5`
4. **Manfaat Ekonomi Mikro:** *"Katalog Pasar Warga membantu saya menemukan jasa/dagangan tetangga di Meruya Utara lebih cepat."* -> Rata-rata skor: `___ / 5`

---

## 4. Checklist Serah Terima & Keberlanjutan (Sustainability)

Agar aplikasi tetap hidup setelah tim Pengmas selesai bertugas:

- [ ] **Kaderisasi 2 Orang Pengelola Lokal:** Latih minimal 1 Bendahara RT dan 1 Pemuda Karang Taruna (sebagai cadangan/admin UMKM) untuk login `/admin`.
- [ ] **Serah Terima Panduan Cetak 1 Halaman:** Cetak ringkasan 4 langkah rutin (*Tandai Lunas*, *Catat Pengeluaran + Foto Struk*, *Unduh Poster WA PNG*, *ACC UMKM*) dalam 1 lembar laminating untuk Bendahara.
- [ ] **Zero-Cost Hosting Verification:** Pastikan proyek berjalan di paket gratis Vercel + Supabase Free Tier dengan seluruh foto terkompresi otomatis (< 150 KB/foto) sehingga tidak membebani kas RT dengan biaya langganan bulanan.
- [ ] **Replikasi ke RW Lain:** Setelah RT 10/RW 04 stabil selama 1 bulan, gunakan hasil Poster WA & KPI di atas untuk menawarkan replikasi ke RT lain di RW 01–RW 11 Kelurahan Meruya Utara.

# Panduan Akun Demo 3 Role & Alur Presentasi Dosen

Aplikasi **UMKM Warga Kelurahan Meruya Utara** kini menerapkan **1 Sistem Login Resmi 3 Role (RBAC Supabase Auth)** dengan 3 UI khusus yang sepenuhnya terpisah, sementara katalog publik (`/`) tetap dapat dijelajahi warga tanpa login (*guest browsing*).

---

## 1. Persiapan Sekali Jalan di Supabase (2 Menit)

1. Jalankan skrip migrasi **`docs/schema_umkm_rbac_v2.sql`** di **Supabase Dashboard → SQL Editor → New Query → Run**.
   - Akun Admin Anda yang sudah ada di Supabase Auth otomatis terisi ke tabel `public.user_profiles` dengan `role = 'admin'`.
2. *(Disarankan agar daftar akun Pembeli & Penjual langsung masuk tanpa verifikasi inbox)*:
   - Buka **Supabase Dashboard → Authentication → Providers → Email** → matikan **Confirm email** → klik **Save**.
3. Buat 2 akun demo tambahan (langsung lewat halaman `/masuk` → tab **Daftar Akun**, atau lewat **Supabase Dashboard → Authentication → Users → Add User**):

| Role | Email Demo yang Disarankan | Peran saat Daftar | Fitur Otomatis oleh Skrip v2.0 |
|---|---|---|---|
| **1. Pembeli** | `pembeli.demo@meruyautara.id` | Pilih **Pembeli** | Otomatis terhubung ke pesanan demo `MU-8010` & `MU-5057` lengkap dengan riwayat ulasan! |
| **2. Penjual UMKM** | `penjual.demo@meruyautara.id` | Pilih **Penjual UMKM** | Otomatis terhubung sebagai pemilik *Warung Nasi Uduk & Lontong Sayur Bu Siti* (`-dm01`) — langsung buka Seller Center tanpa PIN! |
| **3. Admin Pengelola** | *(Gunakan email Admin Anda yang sudah terdaftar)* | Otomatis `admin` | Langsung masuk **Community Dashboard Admin** lebar (`max-w-6xl` + grafik SVG Produk/Jasa, Top Transaksi & Best Seller). |

*(Penjual warung tanpa email juga tetap bisa masuk melalui opsi sekunder **"Masuk via No. WA + PIN 6 Angka"** di `/toko?mode=pin`, contoh demo: WA `081200000001`, PIN `123456`.)*

---

## 2. Peta 3 Ruang URL Terisolasi (1 Domain Utama, 3 UI Berbeda)

| Role Pengguna | URL Utama | Karakter Tampilan (UI) | Akses & Keamanan |
|---|---|---|---|
| **Gerbang Login 3 Role** | `/masuk` | Layar Masuk & Daftar Akun (Pembeli / Penjual) | 1 Pintu Resmi — otomatis mengarahkan ke dashboard sesuai role |
| **1. Pembeli / Warga** | `/`, `/usaha/:slug`, `/pesanan`, `/favorit`, `/pembeli` | Mobile Marketplace (`max-w-md`) · Bottom Bar 4 tab (`Beranda · Pesanan · Favorit · Akun`) | Guest browsing di `/`; login Pembeli untuk sinkron Favorit, Pesanan & Ulasan |
| **2. Penjual UMKM** | `/toko` *(+ `/daftar` untuk daftar usaha)* | Seller Center (`max-w-md`) · Header hijau solid · Bottom Bar 4 tab (`Pesanan · Menu · Performa · Toko`) | Login akun `seller` (atau fallback No. WA + PIN 6 angka di `/toko?mode=pin`) |
| **3. Admin Pengelola** | `/admin` | Web Dashboard Lebar (`max-w-6xl`) · Sidebar kiri desktop + Grafik & CSV | Ketat RBAC (`role = 'admin'`) — role lain otomatis ditolak & dialihkan |

---

## 3. Alur Demo 5 Menit di Depan Dosen (Termasuk 3 Fitur Pembeda Hyperlocal)

1. **Publik / Guest (`/`):** Tunjukkan katalog mobile-first yang bersih tanpa login — foto makanan bersih tanpa tumpukan badge, chip filter **`Open PO`** (Pre-Order masakan rumahan), filter Produk/Jasa & RW 01–11. Buka toko → tunjukkan strip **0% Komisi Platform (100% untuk UMKM)** & saat Checkout muncul baris **`Biaya Aplikasi / Komisi: Rp 0 (100% ke UMKM)`**.
2. **Login sebagai Pembeli (`/masuk` → `pembeli.demo@meruyautara.id`):**
   - Otomatis masuk **UI Pembeli** (`/pembeli` & Bottom Bar: `Beranda · Pesanan · Favorit · Akun`).
   - Tunjukkan riwayat pesanan lintas perangkat (`/pesanan`), tombol **Beri Rating ★** per item produk/jasa, daftar **Ulasan Saya**, dan **UMKM Favorit**.
   - Tunjukkan proteksi RBAC: bila mencoba membuka `/admin`, sistem menolak akses dan mengarahkan kembali ke dashboard Pembeli.
3. **Keluar → Login sebagai Penjual UMKM (`/masuk` → `penjual.demo@meruyautara.id`):**
   - Otomatis masuk **UI Seller Center** (`/toko`) dengan 4 tab khusus Penjual: **`Pesanan` · `Menu` · `Performa` · `Toko`**.
   - Tunjukkan sakelar 1-ketuk `BUKA / TUTUP`, tombol 1-ketuk **"Sebar Menu ke Grup WA RT"** (langsung membentuk pesan cantik harga asli warung 0% komisi + link PWA toko), tab **Performa** (omzet, Top Menu Terlaris, ulasan pelanggan), serta tab **Toko** (**Mode Open PO Tetangga** dengan jadwal & kuota, QRIS asli, & Poster QR siap cetak).
4. **Keluar → Login sebagai Admin Pengelola (`/masuk` → email Admin):**
   - Otomatis masuk **UI Admin Web Dashboard Lebar (`/admin`)** dengan sidebar kiri:
     - **Community Dashboard:** Kartu **Dampak Ekonomi Sirkular (Estimasi Komisi 25% yang Dihemat UMKM Warga + Jumlah UMKM Open PO)**, Grafik Donut **Produk vs Jasa**, **Laporan Transaksi Nominal Terbesar** (+ CSV), **Laporan Item Best Seller** (+ filter Produk/Jasa & CSV), dan sebaran RW 01–11.
     - **Moderasi UMKM:** ACC/Tolak/Edit/Hapus UMKM + kelola menu.
     - **Semua Pesanan**, **Ulasan Warga**, dan **Tarif Ojek RW**.

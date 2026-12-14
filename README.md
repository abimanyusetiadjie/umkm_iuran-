# Layanan Warga — Kelurahan Meruya Utara

Aplikasi web *mobile-first* ramah warga senior untuk **Kelurahan Meruya Utara**, Kecamatan Kembangan, Kota Administrasi Jakarta Barat (`11620`, 11 RW / 126 RT). Dibangun sebagai bagian dari program **Pengabdian Masyarakat (Pengmas)** dengan pemisahan tegas antara **UMKM Warga** dan **Transparansi Kas & Iuran RT**.

## Fitur Utama
- **Menu Utama Layanan Warga (`/`)**: Pintu depan clean & ringan tanpa tombol login dengan pembagian kanan–kiri horizontal tanpa deskripsi (**UMKM Warga** dan **Kas & Iuran RT**) serta tombol **Asisten Chat** mengambang bulat.
- **Ruang UMKM Warga (`/umkm`)**: Katalog minimalis bergaya **Grab** anti-*deep-scrolling* — sticky header lokasi RW/RT, search pill, kategori bulat, filter cepat (*Pilih RW/RT · Paling Ramai · Terbaru*), carousel horizontal *Populer di Meruya Utara*, kartu baris horizontal ringkas dengan badge & tombol WhatsApp resmi, serta footer **auto-hide saat scroll ke bawah & muncul lagi saat ditarik ke atas** (**Beranda · UMKM · Daftar**).
- **Ruang Transparansi Bermartabat Kas & Iuran RT (`/kas`)**: 100% terpisah dari menu UMKM! 1 link publik per RT (misal `/kas?rw=04&rt=10`) menampilkan saldo kas real-time, pemasukan vs pengeluaran bulan berjalan, **foto struk belanja** di setiap pengeluaran, progres partisipasi agregat, tab **Cek Iuran Saya** yang privat (Nomor Rumah + 4 digit Kode Akses via RPC — daftar penunggak tidak pernah dipajang ke publik!), **Rekening / QRIS Kas RT** + tombol **Konfirmasi Bayar via WA**, serta footer tunggal **Kembali ke Menu Utama**.
- **Halaman Detail & Poster QR (`/usaha/:slug`)**: Informasi usaha lengkap, patokan alamat + tautan **Cari di Google Maps**, tombol sticky **Pesan / Tanya via WhatsApp** (dengan pencatatan klik via RPC), serta tombol **Simpan Poster QR (PNG)** siap cetak / Status WA.
- **Pendaftaran Mandiri (`/daftar`)**: Formulir 1 halaman tanpa login dengan auto-format nomor WhatsApp `628...` dan kompresi foto otomatis di browser (`WebP <= 150 KB`, fallback JPEG).
- **Panel Moderasi UMKM & Bendahara RT (`/admin/login` & `/admin`)**:
  - **Moderasi UMKM:** KPI (Tayang, Menunggu ACC, Total Klik WA), tab moderasi, pencarian & filter per RW, edit cepat, hapus bersih beserta Storage, serta **Unduh CSV UMKM & Rekap per RW**.
  - **Bendahara Kas & Iuran RT:** Catat pengeluaran (**wajib foto struk** terkompresi WebP), catat pemasukan, tambah rumah/KK, **1-ketuk Tandai Lunas** (otomatis menambah mutasi anonim & saldo kas), pengingat pribadi 1-on-1 via **Ingatkan WA**, atur **Rekening / QRIS Kas RT**, unduh **Poster Laporan Kas Bulanan (PNG ber-QR)** siap kirim ke Grup WA RT, serta **Unduh Laporan Kas Bulanan (.csv)**.

---

## Menjalankan Secara Lokal

1. Instal dependensi:
   ```bash
   npm install
   ```
2. Salin `.env.example` menjadi `.env` lalu isi kredensial proyek Supabase Anda:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
   VITE_APP_NAME=UMKM Warga
   VITE_KELURAHAN_NAME=Kelurahan Meruya Utara
   ```
3. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```
   *(Untuk mencoba langsung dari HP pada Wi-Fi yang sama, gunakan `npm run dev -- --host`.)*

---

## Setup Database Supabase
1. **Modul UMKM:** Buka **SQL Editor** di dashboard Supabase lalu jalankan migrasi tabel, index, trigger, RPC `increment_wa_clicks`, kebijakan RLS, Storage bucket `umkm-images`, dan seed 6 kategori dari [schema.md](./schema.md).
2. **Modul Transparansi Kas & Iuran RT:** Jalankan seluruh isi [docs/schema_kas_rt.sql](./docs/schema_kas_rt.sql) untuk membuat tabel `rt_households`, `rt_dues_payments`, `rt_cash_transactions`, `rt_payment_settings`, fungsi RPC privasi, kebijakan RLS, dan bucket Storage `rt-receipts`.
3. *(Opsional untuk latihan/demo)* Jalankan [docs/seed_demo.sql](./docs/seed_demo.sql) (UMKM Meruya Utara) dan [docs/seed_kas_rt_demo.sql](./docs/seed_kas_rt_demo.sql) (Kas, Iuran & Rekening RT 10 / RW 04 Meruya Utara). Hapus data latihan kapan saja menggunakan perintah `DELETE` di bagian atas masing-masing file SQL.
4. Buat akun admin/bendahara di **Authentication → Users → Add User** (centang **Auto Confirm User**), lalu **matikan** toggle **Allow new users to sign up** pada *Authentication → Sign In / Providers → Email*.

---

## Panduan Pilot Project & Evaluasi Pengmas
Untuk menjalankan uji coba 1 bulan pada 1 RT percontohan (**RT 10 / RW 04 Kelurahan Meruya Utara**) lengkap dengan susunan acara sosialisasi dan lembar pengukuran KPI dampak (sebelum vs sesudah), baca [docs/pilot_project_guide.md](./docs/pilot_project_guide.md).

---

## Memperbarui Jumlah RT Eksak per RW
Saat ini seluruh RW menampilkan opsi `RT 01–20` agar mencakup RW padat (seperti RW 04 hingga RT 18+). Apabila panitia telah memperoleh daftar jumlah RT resmi per RW dari Kantor Kelurahan Meruya Utara (Jl. Aries Permai No. 2), cukup tambahkan properti `rtCount` pada `MERUYA_UTARA_RW_LIST` di `src/lib/kelurahan.ts`, misalnya:
```ts
{ code: '04', label: 'RW 04', areaHint: 'Jl. Mawar Putih / Safir / RPTRA Meruya Utara', rtCount: 18 }
```
Dropdown RT pada filter katalog, form pendaftaran, dan modal edit admin akan otomatis menyesuaikan.

---

## Deploy ke Vercel
1. Push repository ke GitHub (file `.env` otomatis diabaikan oleh `.gitignore`).
2. Import repository di Vercel dan isi 4 Environment Variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_NAME`, `VITE_KELURAHAN_NAME`).
3. Deploy — Vite dan SPA rewrite pada `vercel.json` akan terdeteksi otomatis.

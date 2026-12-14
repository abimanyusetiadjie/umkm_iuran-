# Design System & UI/UX Guidelines
**Proyek:** Pasar & Jasa Warga  
**Gaya Visual:** Clean Light-Mode Civic Editorial (Terang, Bersih, Kontras Tinggi, Ramah Semua Usia)

---

## 1. Prinsip Desain Inti
1. **Mobile-First Sejati (Thumb-Friendly):** Seluruh halaman dibungkus dalam *Mobile Shell* (`max-w-md mx-auto min-h-dvh bg-slate-50 shadow-sm`) agar terasa seperti aplikasi native di layar HP dan tetap proporsional saat dipresentasikan di proyektor laptop.
2. **Kontras Tinggi untuk Luar Ruangan & Lansia:** Latar putih bersih (`#FFFFFF`) di atas kanvas abu-abu hangat (`#F8FAFC`) dengan teks utama gelap pekat (`#0F172A`), memenuhi standar kontras WCAG AA/AAA.
3. **Anti-Zoom & Anti-Salah Pencet:**
   * Semua `<input>`, `<select>`, dan `<textarea>` wajib berukuran minimal **`16px` (`text-base`)** agar Safari iOS tidak otomatis melakukan *zoom-in*.
   * Semua tombol aksi utama wajib memiliki tinggi minimal **`48px` (`min-h-12`)** dan jarak antar elemen klik minimal **`12px`**.
4. **Bahasa Manusia, Bukan Bahasa Teknis:** Gunakan label yang akrab di telinga warga (*"Cari jajanan atau jasa..."*, *"Patokan Alamat"*, *"Chat WhatsApp"*, *"Daftarkan Usaha Gratis"*).

---

## 2. Palet Warna (Tailwind v4 `@theme` Tokens)

```css
/* src/index.css */
@import "tailwindcss";

@theme {
  /* Brand Primary - Emerald Civic (Segar, Tepercaya, Dekat dengan Warna WhatsApp) */
  --color-brand-600: #059669;
  --color-brand-700: #047857;
  --color-brand-50: #ECFDF5;
  --color-brand-100: #D1FAE5;

  /* WhatsApp Action Accent */
  --color-wa-500: #16A34A;
  --color-wa-600: #15803D;

  /* Neutrals (High Contrast Light Mode) */
  --color-canvas: #F8FAFC;
  --color-surface: #FFFFFF;
  --color-ink-primary: #0F172A;
  --color-ink-secondary: #475569;
  --color-border-subtle: #E2E8F0;

  /* Semantic Status */
  --color-status-pending-bg: #FEF3C7;
  --color-status-pending-text: #92400E;
  --color-status-approved-bg: #DCFCE7;
  --color-status-approved-text: #166534;
  --color-status-rejected-bg: #FEE2E2;
  --color-status-rejected-text: #991B1B;

  /* Font Family */
  --font-sans: "Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, sans-serif;
}
```

---

## 3. Tipografi & Skala Ukuran

| Elemen | Kelas Tailwind | Catatan |
| :--- | :--- | :--- |
| Judul Halaman / Nama Usaha (Detail) | `text-2xl font-bold tracking-tight text-slate-900` | Jelas terbaca dari jarak normal |
| Judul Kartu UMKM | `text-lg font-bold text-slate-900 leading-snug` | Maksimal 2 baris (`line-clamp-2`) |
| Teks Deskripsi & Label Form | `text-base text-slate-700 leading-relaxed` | Wajib ≥ 16px |
| Input / Select / Textarea | `text-base text-slate-900 placeholder:text-slate-400` | Wajib ≥ 16px (cegah zoom iOS) |
| Badge Lokasi (`RT 03 / RW 05`) | `text-xs font-semibold px-2.5 py-1 rounded-full` | Latar kontras lembut (`bg-emerald-50 text-emerald-800`) |

---

## 4. Spesifikasi Komponen Utama

### A. Sticky Top Header (`/`)
* Tinggi `64px`, latar putih dengan border bawah tipis `border-b border-slate-200`.
* Kiri: Nama aplikasi + subjudul kecil nama kelurahan (misal: *"Kelurahan Poris Jaya"*).
* Kanan: Tombol pill padat `bg-emerald-600 text-white font-semibold px-3.5 py-2.5 rounded-xl` bertuliskan **"+ Daftar"**.

### B. Search & Filter Bar
* Kolom pencarian besar (`h-12 rounded-xl bg-white border border-slate-300`) dengan ikon kaca pembesar dan tombol silang (`X`) untuk hapus cepat.
* Baris bawah pencarian:
  * **Horizontal Scroll Category Pills** (tanpa scrollbar kasar).
  * **Tombol Filter RT/RW** dengan indikator aktif (misal: `"RW 05 / RT 03"` berwarna emerald jika aktif) yang memicu **Bottom Sheet Drawer** dari bawah layar.

### C. Kartu UMKM (`BusinessCard`)
* Gunakan layout **1 kolom vertikal penuh** di layar HP agar foto terlihat menggugah dan teks tidak terpotong sempit.
* Rasio foto **`aspect-[4/3]`** dengan `object-cover w-full rounded-t-2xl` dan `loading="lazy"`.
* Bagian isi (`p-4 space-y-2.5`):
  * Baris atas: Badge Kategori + Badge Lokasi (`RT 03 / RW 05`).
  * Judul Usaha (`text-lg font-bold`) + patokan alamat 1 baris (`line-clamp-1`) dengan ikon `MapPin`.
  * Info kisaran harga / jam buka jika tersedia.
  * Baris aksi bawah (2 tombol sejajar, tinggi `44px–48px`):
    * Kiri (sekunder): **"Lihat Detail"** (`border border-slate-300 text-slate-700`).
    * Kanan (utama): **"Chat WA"** (`bg-green-600 text-white font-semibold` + ikon pesan).

### D. Halaman Detail & Kartu QR Promosi (`/usaha/:slug`)
* Tombol kembali jelas di atas kiri (`← Kembali ke Katalog`).
* Foto produk besar `aspect-[4/3]`, detail lengkap, dan **Blok Patokan Alamat** dengan latar `bg-slate-100 p-3.5 rounded-xl`.
* **Kartu Promosi Usaha (QR Code):**
  * Kartu putih berbingkai `border-2 border-dashed border-emerald-200 bg-emerald-50/40 rounded-2xl p-5 text-center`.
  * Menampilkan `QRCodeCanvas` ukuran `180px`, `marginSize={4}`, `level="M"`.
  * Di bawah QR: Tombol **"Simpan Gambar QR (PNG)"** dan **"Salin Link"**.
* **Sticky Bottom Bar:** Menempel di bawah layar (`fixed bottom-0 inset-x-0 max-w-md mx-auto bg-white border-t p-3`), berisi tombol lebar penuh `h-12 bg-green-600 text-white font-bold rounded-xl`: **"Pesan / Tanya via WhatsApp"**.

### E. Form Pendaftaran (`/daftar`)
* Label di atas setiap input dengan tanda `*` merah hanya untuk field wajib.
* Upload Foto berupa kotak putus-putus besar (`min-h-44`) bertuliskan *"Ketuk untuk Ambil Foto / Pilih dari Galeri"*.
* Setelah foto dipilih, langsung tampilkan **pratinjau foto** beserta badge informasi hasil kompresi (contoh: *"Terkompresi otomatis: 4.2 MB → 118 KB"* — sangat mengesankan saat didemokan).

### F. Dashboard Admin (`/admin`)
* Boleh sedikit lebih lega di desktop (`max-w-3xl mx-auto`) namun tetap nyaman dibuka dari HP panitia saat acara berlangsung.
* 3 Kartu KPI ringkas di atas (Tayang, Menunggu ACC, Total Klik WA).
* Tab navigasi dengan angka penghitung (*badge count*) pada tab **Menunggu**.
* Kartu moderasi menampilkan foto thumbnail, semua data warga, dan 3 tombol aksi tegas: **Setujui (Hijau)**, **Edit (Abu/Biru)**, dan **Hapus/Tolak (Merah)** dengan dialog konfirmasi sebelum hapus permanen.

---

## 5. Larangan Visual (Anti-Patterns)
* **DILARANG** memakai Dark Mode, latar hitam neon, efek *glassmorphism* berlebihan, atau gradasi pelangi (*AI slop*).
* **DILARANG** memakai animasi berat yang membuat HP Android kelas menengah/bawah patah-patah.
* **DILARANG** menggunakan tabel horizontal melebar di layar HP (selalu gunakan daftar kartu untuk tampilan mobile, termasuk di halaman Admin).
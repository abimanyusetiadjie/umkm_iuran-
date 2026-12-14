# System Architecture
**Proyek:** Pasar & Jasa Warga  
**Arsitektur:** Client-Side SPA (React + Vite) + BaaS (Supabase PostgreSQL, Auth, Storage)

---

## 1. Tech Stack Terkunci

| Layer | Teknologi | Tujuan |
| :--- | :--- | :--- |
| **Build Tool & Framework** | Vite + React 19 + TypeScript | SPA cepat, tanpa kerumitan SSR/hydration, *hot-reload* instan |
| **Styling** | Tailwind CSS v4 (`@tailwindcss/vite`) | Utility-first CSS ringan tanpa `tailwind.config.js` |
| **Routing** | `react-router-dom` (v7) | Navigasi publik, detail slug, pendaftaran, dan *protected admin routes* |
| **Icons** | `lucide-react` | Ikon bersih, konsisten, dan ringan (*tree-shakeable*) |
| **Notifications** | `sonner` | Toast notifikasi modern yang ramah tampilan mobile |
| **Backend & Database** | Supabase (`@supabase/supabase-js`) | PostgreSQL + Row Level Security + PostgREST API |
| **Authentication** | Supabase Auth | Login khusus Admin/Panitia Pengmas (`/admin`) |
| **File Storage** | Supabase Storage (`umkm-images`) | Penyimpanan foto produk/jasa terkompresi via CDN publik |
| **Client Compression** | `browser-image-compression` | Kompresi & konversi foto HP ke WebP (< 150 KB) via Web Worker |
| **QR Generator** | `qrcode.react` (`QRCodeCanvas`) | Render QR Code client-side + ekspor langsung ke file PNG |
| **Hosting** | Vercel (Static SPA) | Deploy otomatis dari GitHub, HTTPS gratis, konfigurasi rewrite SPA |

---

## 2. Struktur Folder Proyek

```text
pasar-warga/
├── docs/
│   ├── PRD.md
│   ├── architecture.md
│   ├── schema.md
│   ├── design.md
│   └── rules.md
├── public/
│   ├── favicon.svg
│   └── manifest.webmanifest          # Dukungan Add to Home Screen (PWA ringan)
├── src/
│   ├── components/
│   │   ├── ui/                       # Primitif UI (Button, Input, Badge, BottomSheet, Skeleton)
│   │   ├── layout/
│   │   │   ├── MobileShell.tsx       # Wrapper max-w-md mx-auto untuk tampilan konsisten
│   │   │   └── Header.tsx
│   │   ├── catalog/
│   │   │   ├── SearchBar.tsx
│   │   │   ├── CategoryPills.tsx
│   │   │   ├── FilterRTRWDrawer.tsx  # Bottom sheet filter RW & RT
│   │   │   └── BusinessCard.tsx
│   │   ├── detail/
│   │   │   ├── QRCodeShareCard.tsx   # Render QRCodeCanvas + tombol Download PNG & Copy Link
│   │   │   └── StickyWhatsAppBar.tsx
│   │   └── admin/
│   │       ├── AdminStatsCards.tsx
│   │       ├── ModerationCard.tsx
│   │       └── EditBusinessModal.tsx
│   ├── hooks/
│   │   ├── useAuth.ts                # Session listener Supabase Auth
│   │   ├── useBusinesses.ts          # Fetching & filtering katalog publik
│   │   ├── useCategories.ts          # Fetching daftar kategori (di-cache di state)
│   │   └── useDebounce.ts
│   ├── lib/
│   │   ├── supabase.ts               # Singleton Supabase client
│   │   ├── imageCompressor.ts        # Wrapper browser-image-compression -> WebP <= 150KB
│   │   ├── whatsapp.ts               # Normalisasi 08/8/+62 -> 628... & builder URL wa.me
│   │   └── slugify.ts                # Generator slug unik (nama-usaha-xxxx)
│   ├── pages/
│   │   ├── HomePage.tsx              # Route: /
│   │   ├── BusinessDetailPage.tsx    # Route: /usaha/:slug
│   │   ├── RegisterBusinessPage.tsx  # Route: /daftar
│   │   ├── AdminLoginPage.tsx        # Route: /admin/login
│   │   ├── AdminDashboardPage.tsx    # Route: /admin
│   │   └── NotFoundPage.tsx          # Route: *
│   ├── types/
│   │   └── database.ts               # TypeScript interfaces selaras schema.md
│   ├── App.tsx                       # Router + ProtectedRoute + Toaster
│   ├── main.tsx
│   └── index.css                     # @import "tailwindcss"; + @theme tokens
├── .env.example
├── vercel.json                       # SPA fallback rewrite ke /index.html
├── vite.config.ts
└── package.json
```

---

## 3. Alur Data & Integrasi Kunci

### A. Pipeline Pendaftaran UMKM & Kompresi Foto (`/daftar`)
1. Warga memilih/memotret gambar lewat `<input type="file" accept="image/*" />`.
2. `imageCompressor.ts` menjalankan `browser-image-compression` dengan opsi:
   * `maxSizeMB: 0.15` (target ≤ 150 KB)
   * `maxWidthOrHeight: 1024`
   * `fileType: 'image/webp'`
   * `useWebWorker: true`
3. Hasil file WebP diberi nama acak berbasis timestamp + random string (`uploads/{timestamp}-{random}.webp`) agar tidak pernah terjadi tabrakan nama file (tidak membutuhkan `upsert: true`).
4. Unggah ke Supabase Storage bucket `umkm-images`, lalu ambil `publicUrl`.
5. Bangun `slug` unik (`slugify(name) + '-' + random4Chars`) dan normalisasi `whatsapp_number` menjadi format `628...`.
6. Lakukan `supabase.from('businesses').insert(payload)` **tanpa** `.select()` (karena kebijakan RLS mencegah `anon` membaca baris berstatus `pending`).
7. Jika insert database gagal setelah upload sukses, tampilkan pesan error yang jelas kepada warga.

### B. Alur Klik WhatsApp & Pencatatan Analytics (`/usaha/:slug` & `/`)
1. Warga menekan tombol **"Chat WA" / "Pesan via WhatsApp"**.
2. Aplikasi memanggil `supabase.rpc('increment_wa_clicks', { target_id: business.id })` secara *fire-and-forget* (jangan tunggu `await` terlalu lama agar pop-up WhatsApp di browser mobile tidak terblokir).
3. Aplikasi langsung membuka tautan `https://wa.me/{whatsapp_number}?text={encodedMessage}` di tab/aplikasi WhatsApp.

### C. Alur Moderasi Admin (`/admin`)
1. `ProtectedRoute` memeriksa session Supabase Auth via `useAuth()`. Jika belum login, arahkan ke `/admin/login`.
2. Admin membaca seluruh data `businesses` (termasuk `pending` & `rejected`) menggunakan token JWT `authenticated`.
3. Aksi **ACC** memperbarui `status = 'approved'`.
4. Aksi **Hapus Permanen** terlebih dahulu menghapus file gambar di `supabase.storage.from('umkm-images').remove([business.image_path])` (jika `image_path` ada), lalu menghapus baris di tabel `businesses`.

---

## 4. Konfigurasi Environment & Deployment

### `.env.example`
```env
VITE_SUPABASE_URL=[https://your-project-id.supabase.co](https://your-project-id.supabase.co)
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_APP_NAME=Pasar Warga
VITE_KELURAHAN_NAME=Kelurahan Poris Jaya
```

### `vercel.json` (Wajib untuk SPA React Router)
```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

### Keamanan & Batasan
* **Jangan pernah** menaruh `SUPABASE_SERVICE_ROLE_KEY` di frontend atau file `.env` Vite.
* Matikan fitur **Allow new users to sign up** pada dashboard Supabase Auth (`Authentication -> Sign In / Providers -> Email`) setelah 1–2 akun admin panitia dibuat secara manual, sehingga tidak ada pihak luar yang bisa mendaftar sebagai `authenticated` user.
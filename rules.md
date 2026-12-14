# Engineering & AI Agent Rules (Antigravity IDE)
**Proyek:** Pasar & Jasa Warga (React + Vite + Tailwind v4 + Supabase)

---

## 1. Aturan Stack & Konfigurasi (Wajib Dipatuhi)
1. **Frontend:** Gunakan **React + Vite + TypeScript** (`strict: true`). Dilarang menambahkan Next.js, Redux, atau state management berat lainnya.
2. **Tailwind CSS v4:**
   * Instal `tailwindcss` dan `@tailwindcss/vite`, daftarkan plugin `tailwindcss()` di `vite.config.ts`.
   * Gunakan `@import "tailwindcss";` dan `@theme { ... }` di `src/index.css`.
   * **DILARANG** membuat `tailwind.config.js` atau `postcss.config.js` gaya Tailwind v3.
3. **Kualitas Kode:**
   * Dilarang menggunakan tipe `any` secara sembarangan; gunakan interface dari `src/types/database.ts`.
   * Pisahkan *business logic* dan panggilan Supabase ke folder `src/lib/` atau `src/hooks/`, jangan campurkan query raw terlalu banyak di dalam komponen JSX.

---

## 2. Aturan Kritis Integrasi Supabase
1. **JANGAN panggil `.select()` setelah `.insert()` pada form publik (`/daftar`):**
   * Role `anon` hanya diizinkan `SELECT` baris dengan `status = 'approved'`, sedangkan insert baru berstatus `pending`.
   * Memanggil `.insert(payload).select()` sebagai `anon` akan memicu error RLS PostgreSQL (`42501`). Gunakan `const { error } = await supabase.from('businesses').insert(payload);`.
2. **Jangan pernah mengunggah file dengan `upsert: true` untuk publik:**
   * Selalu buat nama file unik di folder `uploads/` dengan pola: `uploads/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.webp`.
   * Ini mencegah error RLS `UPDATE`/`SELECT` pada `storage.objects` sekaligus melindungi file milik warga lain agar tidak tertimpa.
3. **Pencatatan Klik WhatsApp:**
   * Wajib melalui `supabase.rpc('increment_wa_clicks', { target_id: id })`. Jangan pernah menulis `supabase.from('businesses').update({ wa_clicks: ... })` dari sisi publik.
4. **Kredensial:**
   * Hanya gunakan `import.meta.env.VITE_SUPABASE_URL` dan `import.meta.env.VITE_SUPABASE_ANON_KEY`. Jangan hardcode URL/Key di dalam kode sumber.

---

## 3. Aturan Utilitas Wajib (`src/lib/`)

### A. Normalisasi Nomor WhatsApp (`src/lib/whatsapp.ts`)
Harus menangani seluruh kebiasaan input warga Indonesia:
* Menghapus spasi, tanda `-`, `(`, `)`, dan `+`.
* Jika diawali `08` → ubah menjadi `628`.
* Jika diawali `8` → ubah menjadi `628`.
* Jika sudah diawali `628` → pertahankan.
* Validasi regex akhir wajib cocok dengan constraint database: `/^62[0-9]{8,13}$/`.
* Sediakan fungsi `buildWhatsAppUrl(phone: string, businessName: string, kelurahanName: string)` yang menghasilkan pesan sopan dan natural dalam Bahasa Indonesia.

### B. Kompresi Gambar (`src/lib/imageCompressor.ts`)
* Gunakan `browser-image-compression` dengan konfigurasi wajib:
  ```ts
  {
    maxSizeMB: 0.15,
    maxWidthOrHeight: 1024,
    useWebWorker: true,
    fileType: 'image/webp',
    initialQuality: 0.8,
  }
  ```
* Kembalikan objek `{ file: File; originalSizeKB: number; compressedSizeKB: number }` agar UI dapat menampilkan feedback penghematan ukuran file kepada warga.
* Jika browser gagal mengonversi ke `image/webp` (kasus browser sangat lama), lakukan *fallback* ke `image/jpeg` dengan `maxSizeMB: 0.2`.

### C. Ekspor QR Code (`src/components/detail/QRCodeShareCard.tsx`)
* Gunakan named export `import { QRCodeCanvas } from 'qrcode.react';` (bukan default export `QRCode` yang sudah dihapus di v4).
* Gunakan prop `marginSize={4}` (bukan `includeMargin` yang sudah deprecated).
* Untuk tombol **"Simpan Gambar QR"**, ambil referensi `<canvas>` dan ekspor menjadi PNG dengan nama file `qr-${business.slug}.png`.

---

## 4. Aturan UX & Error Handling
1. **State Lengkap di Setiap Halaman:** Wajib sediakan tampilan *Loading* (Skeleton card, bukan sekadar teks "Loading..."), *Empty State*, dan *Error State* dengan tombol **"Coba Lagi"**.
2. **Pencegahan Double Submit:** Tombol **"Kirim Pendaftaran"** dan tombol moderasi Admin wajib masuk status `disabled` + teks indikator proses (*"Mengompres foto..."*, *"Mengirim data..."*) selama operasi berlangsung.
3. **Penghapusan Bersih di Admin:** Saat admin menghapus permanen usaha, hapus juga file fotonya di Supabase Storage menggunakan `business.image_path` agar kuota Storage tidak penuh oleh foto spam.
4. **Bahasa Antarmuka:** 100% Bahasa Indonesia yang sopan, singkat, dan mudah dipahami warga (termasuk pesan validasi form dan pesan error).

---

## 5. Urutan Eksekusi Pengembangan (Step-by-Step untuk Agent)
1. Inisialisasi proyek Vite + React + TypeScript + Tailwind CSS v4 + seluruh dependensi (`@supabase/supabase-js`, `react-router-dom`, `lucide-react`, `sonner`, `browser-image-compression`, `qrcode.react`).
2. Setup `src/index.css` (`@theme`), `index.html` (load font *Plus Jakarta Sans* + meta viewport), `vercel.json`, `.env.example`, `src/types/database.ts`, dan seluruh utilitas di `src/lib/`.
3. Bangun komponen UI dasar (`MobileShell`, `Header`, `BottomSheet`, `Skeleton`) serta halaman katalog publik (`/`) lengkap dengan pencarian, filter kategori, dan *Bottom Sheet* filter RW/RT.
4. Bangun halaman detail usaha (`/usaha/:slug`) dengan *Sticky WhatsApp Bar*, RPC klik WA, dan `QRCodeShareCard` (download PNG + copy link).
5. Bangun halaman pendaftaran mandiri (`/daftar`) lengkap dengan kompresi gambar WebP, pratinjau ukuran file, auto-format nomor WA, dan unggah ke Supabase Storage.
6. Bangun autentikasi & dashboard moderasi admin (`/admin/login`, `/admin`) lengkap dengan KPI statistik, tab status, aksi ACC/Tolak/Hapus + hapus foto storage, serta modal Edit cepat.
7. Lakukan verifikasi akhir dengan `npm run build` dan pastikan nol error TypeScript (`tsc --noEmit`).
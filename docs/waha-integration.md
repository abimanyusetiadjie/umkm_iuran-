# Blueprint Integrasi WAHA (WhatsApp HTTP API) — Fase 2 (Pasca-Demo)

**Proyek:** Pasar & Jasa Warga — Kelurahan Meruya Utara  
**Status:** Panduan arsitektur & template kode siap pakai untuk otomasi WhatsApp server-side pasca-acara demo pengmas.

> **Penting:** Untuk acara *live demo* Pengmas, aplikasi sudah dilengkapi **Asisten Pasar Warga (Chatbot In-App)** di `src/components/assistant/WargaAssistantDrawer.tsx` yang 100% gratis, instan, dan tidak membutuhkan server tambahan. Integrasi **WAHA** direkomendasikan sebagai pengembangan Fase 2 setelah aplikasi mulai dioperasikan rutin oleh pihak kelurahan.

---

## 1. Arsitektur Aman (Server-Side Only)

Jangan pernah memanggil WAHA langsung dari frontend React atau menaruh `WAHA_API_KEY` di file `.env` Vite. Seluruh komunikasi wajib berjalan dari **server-to-server**:

```text
[Warga / Admin di Web SPA]
         │
         ▼
[Supabase PostgreSQL (tabel `businesses`)]
         │  (Database Webhook pada INSERT / UPDATE)
         ▼
[Supabase Edge Function: `waha-notify`] ──(X-Api-Key rahasia)──▶ [Server Docker WAHA]
                                                                         │
                                                                         ▼
                                                         [WhatsApp Admin & Pemilik UMKM]
```

---

## 2. Tiga Otomasi Bernilai Tinggi untuk Meruya Utara

1. **Notifikasi Admin Otomatis (Saat Warga Mendaftar)**
   - **Pemicu:** `INSERT` baru pada `public.businesses` dengan `status = 'pending'`.
   - **Pesan ke WA Admin Panitia:**
     > *"Halo Panitia Pasar Warga Meruya Utara, ada pendaftaran UMKM baru: **Warung Nasi Uduk Bu Siti** (RT 10 / RW 04). Silakan cek & ACC di https://domain-anda.vercel.app/admin"*

2. **Notifikasi ACC Otomatis ke Pemilik UMKM (Saat Disetujui Admin)**
   - **Pemicu:** `UPDATE` pada `public.businesses` ketika `old_record.status !== 'approved'` dan `record.status === 'approved'`.
   - **Pesan ke `record.whatsapp_number`:**
     > *"Selamat Bapak/Ibu! Usaha **Warung Nasi Uduk Bu Siti** kini sudah TAYANG di katalog Pasar Warga Meruya Utara. Buka halaman usaha Anda & unduh Poster QR siap cetak di: https://domain-anda.vercel.app/usaha/warung-nasi-uduk-bu-siti-xxxx"*

3. **Bot Pencarian UMKM via Chat WhatsApp Warga**
   - Warga mengirim pesan ke nomor WA resmi *Bot Pasar Warga Meruya Utara* (misal: `"cari servis AC RW 03"`).
   - WAHA meneruskan event `message` ke Edge Function webhook → query ke `public.businesses` (`status = 'approved'`) memakai pola parsing yang sama dengan `src/lib/assistantEngine.ts` → membalas otomatis daftar 3–5 usaha beserta tautan katalog & nomor WA pemiliknya.

---

## 3. Setup Server WAHA (Docker Compose)

Siapkan VPS ringan (1 vCPU / 1–2 GB RAM, misal ±Rp 60.000–100.000/bulan) yang terpasang Docker:

```yaml
# docker-compose.yml
services:
  waha:
    image: devlikeapro/waha:latest
    container_name: pasar-warga-waha
    restart: unless-stopped
    ports:
      - "127.0.0.1:3000:3000"
    environment:
      - WHATSAPP_DEFAULT_ENGINE=NOWEB
      - WAHA_API_KEY=ganti-dengan-api-key-acak-sangat-panjang
      - WAHA_DASHBOARD_ENABLED=true
      - WAHA_DASHBOARD_USERNAME=admin
      - WAHA_DASHBOARD_PASSWORD=ganti-dengan-password-kuat
      - TZ=Asia/Jakarta
    volumes:
      - waha-sessions:/app/.sessions

volumes:
  waha-sessions:
```

> Letakkan WAHA di belakang **Nginx / Caddy dengan HTTPS** dan batasi akses hanya dari webhook Supabase / IP yang diizinkan.

---

## 4. Template Supabase Edge Function (`waha-notify`)

Simpan di `supabase/functions/waha-notify/index.ts`, lalu set secret di Supabase CLI (`supabase secrets set ...`):
- `WAHA_BASE_URL` (contoh: `https://waha.domain-anda.id`)
- `WAHA_API_KEY`
- `WAHA_SESSION` (default: `default`)
- `ADMIN_WHATSAPP_NUMBER` (contoh: `62812xxxxxxxx`)
- `PUBLIC_APP_URL` (contoh: `https://pasar-meruya-utara.vercel.app`)

```ts
// supabase/functions/waha-notify/index.ts
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

interface WebhookPayload {
  type: 'INSERT' | 'UPDATE';
  record: {
    name: string;
    owner_name: string;
    slug: string;
    rw: string;
    rt: string;
    whatsapp_number: string;
    status: 'pending' | 'approved' | 'rejected';
  };
  old_record?: {
    status: 'pending' | 'approved' | 'rejected';
  };
}

async function sendWahaText(chatPhone: string, text: string) {
  const baseUrl = Deno.env.get('WAHA_BASE_URL')!;
  const apiKey = Deno.env.get('WAHA_API_KEY')!;
  const session = Deno.env.get('WAHA_SESSION') || 'default';

  const res = await fetch(`${baseUrl}/api/sendText`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': apiKey,
    },
    body: JSON.stringify({
      session,
      chatId: `${chatPhone}@c.us`,
      text,
    }),
  });

  if (!res.ok) {
    throw new Error(`WAHA error: ${res.status}`);
  }
}

serve(async (req) => {
  try {
    const payload = (await req.json()) as WebhookPayload;
    const appUrl = (Deno.env.get('PUBLIC_APP_URL') || '').replace(/\/$/, '');
    const adminPhone = Deno.env.get('ADMIN_WHATSAPP_NUMBER') || '';

    // 1) Pendaftaran baru masuk -> beri tahu Admin
    if (payload.type === 'INSERT' && payload.record.status === 'pending' && adminPhone) {
      await sendWahaText(
        adminPhone,
        `Halo Panitia Pasar Warga Meruya Utara,\n\nAda pendaftaran usaha baru:\n• Usaha: ${payload.record.name}\n• Pemilik: ${payload.record.owner_name}\n• Wilayah: RT ${payload.record.rt} / RW ${payload.record.rw}\n\nSilakan periksa & ACC di:\n${appUrl}/admin`
      );
    }

    // 2) Status berubah menjadi approved -> beri tahu Pemilik UMKM + kirim link QR
    if (
      payload.type === 'UPDATE' &&
      payload.record.status === 'approved' &&
      payload.old_record?.status !== 'approved'
    ) {
      await sendWahaText(
        payload.record.whatsapp_number,
        `Halo Bapak/Ibu ${payload.record.owner_name},\n\nKabar baik! Usaha *${payload.record.name}* kini sudah TAYANG di Pasar & Jasa Warga Kelurahan Meruya Utara.\n\nBuka halaman usaha Anda untuk menyimpan Poster QR siap cetak / Status WA:\n${appUrl}/usaha/${payload.record.slug}\n\nTerima kasih telah berpartisipasi!`
      );
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
```

---

## 5. Aturan Keselamatan Anti-Blokir WhatsApp (Wajib Dipatuhi)
1. **Gunakan nomor WA khusus layanan kelurahan** (jangan gunakan nomor pribadi Lurah/panitia).
2. **Jangan pernah dipakai untuk broadcast massal / promosi acak.** Hanya gunakan untuk pesan transaksional (notif ACC, notif pendaftaran admin) dan membalas pesan warga yang menghubungi bot lebih dulu.
3. **Beri jeda aman (*rate limiting*)** minimal 2–3 detik antar pengiriman pesan jika ada banyak ACC bersamaan.
4. Untuk skala sangat besar (> 1.000 pesan/hari) dan jaminan resmi tanpa risiko blokir, migrasi endpoint `sendWahaText` ke **WhatsApp Cloud API resmi (Meta)**.

const CACHE_NAME = 'umkm-warga-meruya-v1';

const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/icons-3d/all.webp',
  '/icons-3d/kuliner.webp',
  '/icons-3d/servis.webp',
  '/icons-3d/sembako.webp',
  '/icons-3d/jahit.webp',
  '/icons-3d/les.webp',
  '/icons-3d/lainnya.webp',
  '/icons-3d/pickup.webp',
  '/icons-3d/ojek.webp',
  '/icons-3d/kurir.webp',
  '/icons-3d/qris.webp',
  '/icons-3d/cash.webp',
  '/icons-3d/merchant.webp',
  '/icons-3d/register.webp',
  '/icons-3d/admin.webp',
  '/icons-3d/empty-bag.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Jangan pernah cache panggilan API/Auth/Storage Supabase agar data selalu real-time
  if (
    url.hostname.includes('supabase.co') ||
    url.pathname.startsWith('/rest/v1') ||
    url.pathname.startsWith('/auth/v1') ||
    url.pathname.startsWith('/storage/v1')
  ) {
    return;
  }

  // Navigasi halaman SPA: Network-First dengan fallback ke shell '/' bila offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Aset statis milik aplikasi sendiri: Cache-First + refresh latar belakang
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});

const SHELL_CACHE = 'umkm-shell-v3';
const ASSETS_CACHE = 'umkm-assets-v2';
const IMAGES_CACHE = 'umkm-images-v2';
const MAX_CACHED_IMAGES = 40;
const MAX_CACHED_ASSETS = 60;

const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icon-192.png',
  '/icons-3d/all.webp',
  '/icons-3d/kuliner.webp',
  '/icons-3d/servis.webp',
  '/icons-3d/sembako.webp',
  '/icons-3d/jahit.webp',
  '/icons-3d/les.webp',
  '/icons-3d/lainnya.webp',
  '/icons-3d/pickup.webp',
  '/icons-3d/ojek.webp',
  '/icons-3d/qris.webp',
];

async function trimCache(cacheName, maxItems) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxItems) {
      await Promise.all(keys.slice(0, keys.length - maxItems).map((req) => cache.delete(req)));
    }
  } catch {
    // Abaikan kegagalan pembersihan cache pada browser ketat
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([SHELL_CACHE, ASSETS_CACHE, IMAGES_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !validCaches.has(key)).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 1. Jangan pernah cache panggilan API / Auth Supabase agar pesanan & stok selalu real-time
  if (
    url.pathname.startsWith('/rest/v1') ||
    url.pathname.startsWith('/auth/v1') ||
    (url.hostname.includes('supabase.co') && !url.pathname.includes('/storage/v1/object/public/'))
  ) {
    return;
  }

  // 2. Navigasi SPA HTML: Stale-While-Revalidate (buka PWA <0.25 detik di HP jadul, sambil perbarui HTML di latar belakang)
  if (request.mode === 'navigate') {
    // Jangan pernah tangkap navigasi langsung ke aset/script (mis. /sw.js, /manifest.webmanifest)
    if (
      url.pathname === '/sw.js' ||
      url.pathname.startsWith('/assets/') ||
      /\.(js|css|json|webmanifest|svg|png|jpg|jpeg|webp|ico)$/i.test(url.pathname)
    ) {
      return;
    }

    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match('/');
        const networkPromise = fetch(request)
          .then((response) => {
            const contentType = response.headers.get('content-type') || '';
            if (response.ok && contentType.includes('text/html')) {
              cache.put('/', response.clone()).catch(() => undefined);
            }
            return response;
          })
          .catch(() => undefined);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const live = await networkPromise;
        return live || new Response('Anda sedang offline.', { status: 503 });
      })
    );
    return;
  }

  // 3. Bundle JS/CSS Vite ber-hash (/assets/*): Cache-First Abadi (nol jaringan di kunjungan berikutnya)
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(ASSETS_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone()).catch(() => undefined);
          event.waitUntil(trimCache(ASSETS_CACHE, MAX_CACHED_ASSETS));
        }
        return response;
      })
    );
    return;
  }

  // 4. Foto Produk, Ikon 3D & Google Fonts: Cache-First Terbatas (hemat kuota & memori HP jadul)
  const isImageOrFont =
    request.destination === 'image' ||
    request.destination === 'font' ||
    url.pathname.startsWith('/icons-3d/') ||
    url.pathname.startsWith('/images/') ||
    url.hostname === 'fonts.gstatic.com' ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'images.unsplash.com' ||
    (url.hostname.includes('supabase.co') && url.pathname.includes('/storage/v1/object/public/'));

  if (isImageOrFont) {
    event.respondWith(
      caches.open(IMAGES_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.ok || response.type === 'opaque') {
              cache.put(request, response.clone()).catch(() => undefined);
              event.waitUntil(trimCache(IMAGES_CACHE, MAX_CACHED_IMAGES));
            }
            return response;
          })
          .catch(() => undefined);

        if (cached) {
          event.waitUntil(networkFetch);
          return cached;
        }
        return (await networkFetch) || Response.error();
      })
    );
    return;
  }

  // 5. Aset statis lain dari origin sendiri (manifest, favicon)
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.ok) {
              cache.put(request, response.clone()).catch(() => undefined);
            }
            return response;
          })
          .catch(() => undefined);

        if (cached) {
          event.waitUntil(networkFetch);
          return cached;
        }
        return (await networkFetch) || Response.error();
      })
    );
  }
});

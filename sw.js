/* Service worker — Pemberitahuan Pertunangan
   Ubah VERSION setiap kali index.html diperbarui agar cache lama dibersihkan. */
const VERSION = 'v55';
const SHELL = 'tunangan-shell-' + VERSION;
const RUNTIME = 'tunangan-runtime-' + VERSION;
const SHELL_FILES = ['./', './assets/app.css', './assets/vendor/lucide.min.js', './assets/vendor/supabase.js', './assets/fonts/cormorant-garamond-latin-600-normal.woff2', './assets/fonts/cormorant-garamond-latin-500-italic.woff2', './assets/fonts/great-vibes-latin-400-normal.woff2', './assets/fonts/poppins-latin-400-normal.woff2', './assets/fonts/poppins-latin-500-normal.woff2', './assets/fonts/poppins-latin-600-normal.woff2', './admin.html', './404.html', './engagement-share.jpg', './manifest.webmanifest', './admin-manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];
const CDN_HOSTS = ['cdn.tailwindcss.com', 'unpkg.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const LEGACY_CACHE_PREFIXES = ['shell-', 'runtime-'];

self.addEventListener('install', (e) => {
    e.waitUntil((async () => {
        const cache = await caches.open(SHELL);
        await Promise.all(SHELL_FILES.map(async (file) => {
            const url = new URL(file, self.registration.scope);
            const response = await fetch(url, { cache: 'reload' });
            if (!response.ok) throw new Error(`Gagal mengambil ${url.pathname}: HTTP ${response.status}`);
            await cache.put(url, response);
        }));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => {
                const isAppCache = LEGACY_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))
                    || key.startsWith('tunangan-shell-')
                    || key.startsWith('tunangan-runtime-');
                return isAppCache && key !== SHELL && key !== RUNTIME;
            }).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    // Data (Supabase) selalu langsung ke jaringan, tidak pernah di-cache
    if (url.hostname.endsWith('supabase.co')) return;

    // Halaman: jaringan dulu, cadangan dari cache (juga untuk alamat /nama-pasangan yang dijawab 404 oleh GitHub Pages)
    if (req.mode === 'navigate') {
        const scopePath = new URL(self.registration.scope).pathname;
        const scopedPath = url.pathname.startsWith(scopePath)
            ? url.pathname.slice(scopePath.length)
            : url.pathname.replace(/^\//, '');
        const normalizedPath = scopedPath.replace(/\/+$/, '');
        const isAdminRoute = normalizedPath === 'admin';
        const isAdminPage = isAdminRoute || normalizedPath === 'admin.html';
        const isRootPage = normalizedPath === '' || normalizedPath === 'index.html';
        const adminUrl = new URL(scopePath + 'admin.html' + url.search, url.origin);
        const rootCacheKey = new URL(scopePath, url.origin);
        const adminCacheKey = new URL(scopePath + 'admin.html', url.origin);

        // Tautan nama-pasangan adalah route virtual. Jangan menunggu respons 404
        // GitHub Pages dulu; jawab langsung dari shell undangan yang sudah tersimpan.
        const isUnknownShareRoute = !isAdminPage && !isRootPage && normalizedPath !== '404.html';
        if (isUnknownShareRoute) {
            e.respondWith((async () => {
                const cache = await caches.open(SHELL);
                const cached = await cache.match(rootCacheKey);
                if (cached) {
                    e.waitUntil(fetch(req, { cache: 'no-store' }).catch(() => null));
                    return cached;
                }
                return fetch(req, { cache: 'no-store' }).catch(() => new Response('Halaman tidak tersedia saat offline.', {
                    status: 503,
                    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                }));
            })());
            return;
        }

        e.respondWith(
            fetch(isAdminRoute ? adminUrl : req, { cache: 'no-store' })
                .then((res) => {
                    if (res.ok) {
                        if (isRootPage || isAdminPage) {
                            const copy = res.clone();
                            const cacheKey = isAdminPage ? adminCacheKey : rootCacheKey;
                            return caches.open(SHELL).then(async (cache) => {
                                try {
                                    await cache.put(cacheKey, copy);
                                } catch (error) {
                                    console.error('Gagal memperbarui cache halaman:', error);
                                }
                                return res;
                            });
                        }
                        return res;
                    }
                    return caches.open(SHELL).then(async (cache) => {
                        const cached = isAdminPage
                            ? await cache.match(adminCacheKey)
                            : await cache.match(rootCacheKey);
                        if (cached) return cached;
                        if (isAdminPage) return res;
                        return await cache.match(rootCacheKey) || res;
                    });
                })
                .catch((error) => {
                    console.error('Halaman tidak tersedia dari jaringan:', error);
                    return caches.open(SHELL).then(async (cache) => {
                        const cached = isAdminPage
                            ? await cache.match(adminCacheKey)
                            : await cache.match(rootCacheKey);
                        if (cached || isAdminPage) {
                            return cached || new Response('Halaman admin tidak tersedia saat offline.', {
                                status: 503,
                                headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                            });
                        }
                        return await cache.match(rootCacheKey) || new Response('Halaman tidak tersedia saat offline.', {
                            status: 503,
                            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                        });
                    });
                })
        );
        return;
    }

    // Aset sendiri + CDN: gunakan cache versi aktif, lalu ambil jaringan jika belum tersedia.
    if (url.origin === self.location.origin || CDN_HOSTS.includes(url.hostname)) {
        e.respondWith(
            Promise.all([caches.open(SHELL), caches.open(RUNTIME)]).then(async ([shellCache, runtimeCache]) => {
                const cached = await shellCache.match(req) || await runtimeCache.match(req);
                if (cached) return cached;
                const network = fetch(req, { cache: 'no-store' })
                    .then((res) => {
                        if (res && (res.status === 200 || res.type === 'opaque')) {
                            const copy = res.clone();
                            return runtimeCache.put(req, copy).then(() => res, (error) => {
                                console.error('Gagal memperbarui cache aset:', error);
                                return res;
                            });
                        }
                        return res;
                    })
                    .catch((error) => {
                        console.error('Aset tidak tersedia dari jaringan:', error);
                        return new Response('Aset tidak tersedia saat offline.', {
                            status: 503,
                            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                        });
                    });
                return cached || network;
            })
        );
    }
});

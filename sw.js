/* Service worker — Pemberitahuan Pertunangan
   Ubah VERSION setiap kali index.html diperbarui agar cache lama dibersihkan. */
const VERSION = 'v47';
const SHELL = 'shell-' + VERSION;
const RUNTIME = 'runtime-' + VERSION;
const SHELL_FILES = ['./', './admin.html', './404.html', './engagement-share.jpg', './manifest.webmanifest', './admin-manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];
const CDN_HOSTS = ['cdn.tailwindcss.com', 'unpkg.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== RUNTIME).map((k) => caches.delete(k))))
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
        const cacheKey = isAdminPage ? new URL(scopePath + 'admin.html', url.origin) : req;

        e.respondWith(
            fetch(isAdminRoute ? adminUrl : req)
                .then((res) => {
                    if (res.ok) {
                        if (isRootPage || isAdminPage) {
                            const copy = res.clone();
                            caches.open(SHELL).then((c) => c.put(isAdminPage ? cacheKey : './', copy));
                        }
                        return res;
                    }
                    return caches.match(cacheKey)
                        .then((cached) => cached || (isAdminPage ? res : caches.match('./')))
                        .then((cached) => cached || res);
                })
                .catch(() => caches.match(cacheKey).then((cached) => {
                    if (cached || isAdminPage) {
                        return cached || new Response('Halaman admin tidak tersedia saat offline.', {
                            status: 503,
                            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                        });
                    }
                    return caches.match('./');
                }))
        );
        return;
    }

    // Aset sendiri + CDN: pakai cache, perbarui di belakang layar
    if (url.origin === self.location.origin || CDN_HOSTS.includes(url.hostname)) {
        e.respondWith(
            caches.match(req).then((cached) => {
                const network = fetch(req)
                    .then((res) => {
                        if (res && (res.status === 200 || res.type === 'opaque')) {
                            const copy = res.clone();
                            caches.open(RUNTIME).then((c) => c.put(req, copy));
                        }
                        return res;
                    })
                    .catch(() => cached);
                return cached || network;
            })
        );
    }
});

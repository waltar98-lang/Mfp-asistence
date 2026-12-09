/* MFP · Service Worker
   Sube VERSION cada vez que publiques cambios para que los usuarios reciban la actualización. */
const VERSION = 'mfp-v1.4.0';
const SHELL = `shell-${VERSION}`;
const RUNTIME = `runtime-${VERSION}`;

const PRECACHE = [
  '/', '/index.html', '/manifest.webmanifest',
  '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png',
  '/apple-touch-icon.png', '/favicon-32.png'
];

// Librerías de CDN que se guardan al primer uso (stale-while-revalidate)
const CDN_HOSTS = ['unpkg.com', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com'];
// Mapa y modelos faciales: cache-first (pesados y estáticos)
const TILE_HOSTS = ['tile.openstreetmap.org'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => ![SHELL, RUNTIME, 'mfp-sched'].includes(k)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/.netlify/')) return;   // funciones del servidor: siempre a la red

  // Navegación: red primero, con respaldo offline al index
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const c = await caches.open(SHELL); c.put('/index.html', fresh.clone());
        return fresh;
      } catch (_) {
        return (await caches.match('/index.html')) || (await caches.match('/'));
      }
    })());
    return;
  }

  // Mismo origen: cache primero, actualiza en segundo plano
  if (url.origin === self.location.origin) {
    e.respondWith(staleWhileRevalidate(req, SHELL));
    return;
  }

  // APIs dinámicas (clima, divisas, geolocalización IP, direcciones): siempre red, sin caché
  // open-meteo, er-api, frankfurter, ipwho.is, nominatim → se dejan pasar tal cual.

  // Librerías CDN y teselas del mapa
  if (CDN_HOSTS.includes(url.hostname) || url.hostname.endsWith('githubusercontent.com') ||
      TILE_HOSTS.some(h => url.hostname.endsWith(h))) {
    e.respondWith(staleWhileRevalidate(req, RUNTIME));
  }
});

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
    return res;
  }).catch(() => hit);
  return hit || net;
}


/* ===== Recordatorios de marcación ===== */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/?go=marcar';
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (cs.length) { const c = cs[0]; await c.focus(); c.postMessage({ type: 'IR_A_MARCAR' }); return; }
    await self.clients.openWindow(url);
  })());
});

// Con la app cerrada (si el sistema lo permite): revisa la agenda guardada por la app
self.addEventListener('periodicsync', e => {
  if (e.tag !== 'mfp-recordatorios') return;
  e.waitUntil((async () => {
    const c = await caches.open('mfp-sched');
    const r = await c.match('/__sched.json'); if (!r) return;
    const { lista, regs, on } = await r.json(); if (!on) return;
    const firedRes = await c.match('/__fired.json');
    const fired = new Set(firedRes ? await firedRes.json() : []);
    const now = Date.now();
    for (const x of lista) {
      if (x.at > now || now - x.at > 15 * 60000 || fired.has(x.id)) continue;
      const hecho = x.tipo === 'ingreso'
        ? regs.some(g => g.tipo === 'ingreso' && g.t >= x.ini - 3600000 && g.t <= x.fin)
        : regs.some(g => g.tipo === 'salida' && g.t >= x.fin - 300000 && g.t <= x.fin + 2700000);
      if (hecho) continue;
      fired.add(x.id);
      await self.registration.showNotification(x.title, { body: x.body, tag: x.id, icon: '/icon-192.png', badge: '/favicon-32.png',
        vibrate: [200, 100, 200, 100, 200], requireInteraction: true, data: { url: '/?go=marcar' } });
    }
    await c.put('/__fired.json', new Response(JSON.stringify([...fired].slice(-80))));
  })());
});


/* ===== Push desde el servidor ===== */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || 'MFP', {
    body: d.body || '', tag: d.tag || 'mfp', icon: '/icon-192.png', badge: '/favicon-32.png',
    vibrate: [200, 100, 200, 100, 200], requireInteraction: true, renotify: true, data: { url: d.url || '/?go=marcar' } }));
});

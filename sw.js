// Service worker : garde de quoi ouvrir le jeu sans réseau, sans jamais retenir une ancienne version.
// La page est toujours demandée au serveur d'abord. Seuls les fichiers de /assets/, dont le nom change avec le contenu,
// sont servis depuis la réserve. La ville, la carte et le serveur de jeu ne passent pas par ici.
// __CACHE__ et __FILES__ sont remplis à la construction (vite.config.ts).
const CACHE = 'stork-wars-d399c1b7f3ab', FILES = ["./","assets/index-CBoCsSRD.js","assets/index-FIVAAVrO.css","assets/saira-stencil-one-latin-400-normal-CaP09Fmm.woff2","assets/sofia-sans-condensed-latin-600-normal-C1vWqM8b.woff2","assets/sofia-sans-condensed-latin-800-normal-DsJG6H3V.woff2"];
const PREFIX = 'stork-wars-';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(n => n.startsWith(PREFIX) && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

const keep = async (request, response) => {
  if (response.ok && response.status === 200) await (await caches.open(CACHE)).put(request, response).catch(() => {});   // réserve pleine : tant pis
};
self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url), scope = new URL(self.registration.scope);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (request.mode === 'navigate') {
    if (path === '' || path === 'index.html') e.respondWith(fetch(request).catch(async err => { const page = await caches.match('./'); if (page) return page; throw err; }));
    return;
  }
  const fixed = path.startsWith('assets/');
  if (!fixed && !/^(birds|heights|icons)\//.test(path)) return;          // /jeu, version.txt… : directement au réseau
  e.respondWith((async () => {
    const saved = await caches.match(request);
    if (fixed && saved) return saved;
    try {
      const response = await fetch(request); e.waitUntil(keep(request, response.clone())); return response;
    } catch (err) { if (saved) return saved; throw err; }
  })());
});

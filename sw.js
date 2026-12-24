const CACHE = 'qiduel-v48';
const SHELL = ['./', 'index.html', 'styles.css', 'texte-joueur.js', 'guide.js', 'compteurs-catalogue.js', 'config.js', 'catalogue.js', 'notifications.js', 'lobbies.js', 'engine.js', 'prototypes.js', 'app.js', 'play.js', 'salons.js', 'imposteur-online.js', 'progression.js', 'social.js', 'compte-online.js', 'competitif.js', 'competitions.js', 'cartes.js', 'missions.js', 'carriere.js', 'football.js', 'defis-foot.js', 'jeux-foot.js', 'catalogue300.js', 'compose.js', 'soiree.js', 'manifest.webmanifest', 'logo-assets.js', 'icon.svg', 'og-emovie.svg'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then((r) => {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return r;
    }).catch(() => caches.match(e.request).then((m) => m || caches.match('index.html')))
  );
});

/* Web Push (PROMPT 008) : réception prête, envoi seulement quand le
   serveur QIDUEL et ses clés VAPID seront branchés. */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titre: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titre || 'eMovie : The Game', {
    body: d.texte || 'Un ami t’attend dans l’arène.',
    icon: 'icon.svg', badge: 'icon.svg',
    tag: d.cle || 'qiduel', renotify: false,
    data: { url: d.url || './' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => x.url.includes('QIDUEL'));
    return c ? c.focus() : clients.openWindow(url);
  }));
});

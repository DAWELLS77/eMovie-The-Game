'use strict';
/* eMovie : The Game — service worker.
   Deux caches, deux durées de vie :
   - CACHE (versionné) : le shell, remplacé à chaque publication ;
   - PACKS (persistant) : modules et visuels chargés à la demande,
     conservés d'une version à l'autre pour rester jouable hors ligne.
   Réseau d'abord partout : en ligne, on sert toujours la version fraîche
   et on met le cache à jour ; hors ligne, on sert la copie gardée. */
const CACHE = 'qiduel-v75';
const PACKS = 'qiduel-packs-v1';
const CACHES_GARDES = [CACHE, PACKS];

/* Shell allégé : uniquement ce que index.html charge au démarrage.
   Ni og-*, ni icon.svg (lourds, inutiles hors ligne), ni les modules
   paresseux (catalogue, soirée, football, packs de données et visuels) :
   ceux-là entrent dans PACKS à leur premier usage réel. */
const SHELL = [
  'index.html', 'styles.css?v=75', 'manifest.webmanifest', 'icon-192.svg', 'icon-512.svg', 'icon-maskable-512.svg',
  'texte-joueur.js?v=75', 'compteurs-catalogue.js?v=75', 'logo-assets.js?v=75', 'config.js?v=75',
  'catalogue.js?v=75', 'notifications.js?v=75', 'lobbies.js?v=75', 'engine.js?v=75',
  'prototypes.js?v=75', 'app.js?v=75', 'play.js?v=75', 'salons.js?v=75', 'imposteur-online.js?v=75',
  'progression.js?v=75', 'social.js?v=75', 'compte-online.js?v=75', 'competitif.js?v=75',
  'guide.js?v=75', 'partage-resultat.js?v=75', 'hors-ligne.js?v=75',
];
const SHELL_FICHIERS = new Set(SHELL.map((p) => p.split('?')[0].replace(/^\.\//, '') || 'index.html'));

/* Jamais de cache pour l'API, l'auth ou tout ce qui porte une session :
   ces réponses sont personnelles ou éphémères. */
const CHEMIN_SENSIBLE = /(^|\/)(api|auth|rest|realtime|storage|functions|rpc)(\/|$)/i;

function estCacheable(request, response) {
  if (!response || response.status !== 200) return false;
  /* Même origine uniquement : une réponse opaque ou CORS n'entre pas. */
  if (response.type !== 'basic' && response.type !== 'default') return false;
  const controle = response.headers.get('cache-control') || '';
  if (/no-store|private/i.test(controle)) return false;
  /* Une URL qui porte un jeton ou un code d'auth ne devient pas une clé
     de cache persistante. */
  if (/[?&](access_token|refresh_token|id_token|api_?key|token|code)=/i.test(request.url)) return false;
  return true;
}

function cachePour(url) {
  const fichier = url.pathname.split('/').pop() || 'index.html';
  return SHELL_FICHIERS.has(fichier) && !url.pathname.includes('/assets-')
    ? CACHE
    : PACKS;
}

self.addEventListener('install', (e) => {
  /* Tolérant : un fichier non critique manquant (ou un réseau qui lâche
     pendant l'installation) ne doit pas empêcher le nouveau shell de
     s'activer. Chaque entrée est précachée séparément. */
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(SHELL.map((p) => c.add(p))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  /* On ne supprime que nos propres anciens caches (qiduel-*) : jamais
     ceux d'une autre app hébergée sur la même origine, et jamais PACKS. */
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(
        ks.filter((k) => k.startsWith('qiduel-') && !CACHES_GARDES.includes(k))
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const request = e.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch { return; }
  /* Cross-origin (Supabase, WhatsApp, images externes…) : on ne touche
     à rien, le navigateur gère seul. */
  if (url.origin !== self.location.origin) return;
  if (CHEMIN_SENSIBLE.test(url.pathname)) return;
  if (request.headers.get('authorization')) return;

  e.respondWith(
    /* no-cache : revalider auprès du serveur au lieu de servir une
       copie HTTP périmée (cause du verdict v65 sans styles). */
    fetch(request, { cache: 'no-cache' })
      .then((response) => {
        if (estCacheable(request, response)) {
          const copie = response.clone();
          caches.open(cachePour(url))
            .then((c) => c.put(request, copie))
            .catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const enCache = await caches.match(request, { ignoreSearch: true });
        if (enCache) return enCache;
        /* Repli sur le shell pour les navigations seulement : un script,
           une image ou un pack absent hors ligne doit échouer franchement
           (onerror côté page, message au joueur), pas recevoir du HTML. */
        if (request.mode === 'navigate') {
          const shell = await caches.match('index.html');
          if (shell) return shell;
        }
        return new Response('', { status: 504, statusText: 'Hors ligne' });
      })
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

/* Web Push : réception prête, envoi seulement quand le serveur et ses
   clés VAPID seront branchés. */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titre: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titre || 'eMovie : The Game', {
    body: d.texte || 'Un ami t’attend dans l’arène.',
    icon: 'icon-192.svg', badge: 'icon-192.svg',
    tag: d.cle || 'emovie', renotify: false,
    data: { url: d.url || './' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const portee = self.registration.scope;
  let cible;
  try {
    cible = new URL((e.notification.data && e.notification.data.url) || './', portee);
    /* Une notification ne doit jamais emmener hors d'eMovie. */
    if (cible.origin !== self.location.origin) cible = new URL('./', portee);
  } catch { cible = new URL('./', portee); }
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
      const ouverte = cs.find((c) => {
        try { return new URL(c.url).pathname.startsWith(new URL(portee).pathname); }
        catch { return false; }
      });
      if (!ouverte) return clients.openWindow(cible.href);
      /* Fenêtre eMovie déjà ouverte : on la ramène devant, et on la
         navigue seulement si la notification vise un autre écran. */
      const focus = ouverte.focus();
      if (ouverte.url !== cible.href && 'navigate' in ouverte) {
        return Promise.resolve(focus).then(() => ouverte.navigate(cible.href)).catch(() => ouverte);
      }
      return focus;
    })
  );
});

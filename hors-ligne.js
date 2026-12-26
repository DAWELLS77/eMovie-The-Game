'use strict';
/* eMovie — téléchargement hors ligne + mise à jour.
   Le pack n'est JAMAIS téléchargé tout seul : le joueur appuie.
   Les données joueur (localStorage) ne sont jamais touchées. */
(function () {
  var PACK = [
    'index.html','styles.css','manifest.webmanifest','favicon.png',
    'icon-192.png','icon-512.png','icon-maskable-512.png','logo-emovie.webp','logo-emovie-560.webp',
    'texte-joueur.js','compteurs-catalogue.js','logo-assets.js','config.js','catalogue.js',
    'notifications.js','lobbies.js','engine.js','prototypes.js','app.js','play.js','salons.js',
    'imposteur-online.js','progression.js','social.js','compte-online.js','competitif.js',
    'partage-resultat.js','guide.js','hors-ligne.js','catalogue300.js','soiree.js','compose.js',
    'objectif.js','joueur-parfait.js','mission3.js','mission3-data.js','xi-aveugle-data.js',
    'loto-foot.js','loto-foot-data.js','football.js','jeux-foot.js','visuels.js','visuels-data.js',
    'cartes.js','carriere.js','missions.js','competitions.js','defis-foot.js',
    'data-anime.js','data-cinema.js','data-foot-extra.js','data-audio-foot.js',
    'images-anime-v48.js','images-cinema-v48.js','images-football-v48.js','sw.js'
  ];
  var TAILLE_ESTIMEE = 20500000; /* ~20 Mo mesurés sur les fichiers livrés */
  var CLE = 'emovie-hors-ligne';
  var CACHE_PACKS = 'qiduel-packs-v1';

  function versionActuelle() {
    var m = document.querySelector('meta[name="emovie-version"]');
    return m ? m.getAttribute('content') : '';
  }
  function numVersion(v) { var n = parseInt(String(v || '').replace(/\D/g, ''), 10); return isNaN(n) ? 0 : n; }
  function fmtMo(octets) { return (octets / 1048576).toFixed(1).replace('.', ',') + ' Mo'; }
  function etat() { try { return JSON.parse(localStorage.getItem(CLE) || 'null'); } catch (e) { return null; } }
  function sauver(e) { try { localStorage.setItem(CLE, JSON.stringify(e)); } catch (err) {} }

  var els = {};
  var enCours = false;
  var majDisponible = '';

  function construire() {
    if (document.getElementById('carte-hors-ligne')) return;
    var style = document.createElement('style');
    style.textContent =
      '#carte-hors-ligne{margin:14px 0 0;padding:16px;border-radius:20px;border:1px solid rgba(163,230,53,.35);background:linear-gradient(135deg,rgba(22,101,52,.35),rgba(124,58,237,.25));color:#FFF7ED}' +
      '#carte-hors-ligne h3{margin:0 0 4px;font-size:17px}' +
      '#carte-hors-ligne p{margin:0 0 10px;opacity:.85;font-size:14px}' +
      '#carte-hors-ligne .hl-barre{height:10px;border-radius:999px;background:rgba(255,255,255,.15);overflow:hidden;margin:0 0 10px;display:none}' +
      '#carte-hors-ligne .hl-barre i{display:block;height:100%;width:0;background:linear-gradient(90deg,#A3E635,#22C55E);border-radius:999px;transition:width .3s}' +
      '#carte-hors-ligne button{width:100%;min-height:52px;border:0;border-radius:16px;font-weight:900;font-size:16px;cursor:pointer;background:linear-gradient(135deg,#65A30D,#16A34A);color:#fff}' +
      '#carte-hors-ligne button:disabled{opacity:.6;cursor:wait}' +
      '#carte-hors-ligne .hl-maj{background:linear-gradient(135deg,#F59E0B,#EF4444);margin-top:10px;display:none}' +
      '#carte-hors-ligne .hl-statut{font-size:13px;opacity:.8;margin-top:8px}';
    document.head.appendChild(style);
    var carte = document.createElement('section');
    carte.id = 'carte-hors-ligne';
    carte.setAttribute('aria-label', 'Jouer hors ligne');
    carte.innerHTML =
      '<h3>📥 Jouer hors ligne</h3>' +
      '<p>Télécharge les jeux et les images sur ton téléphone (~' + fmtMo(TAILLE_ESTIMEE) + '). Ensuite, plus besoin d’internet pour jouer en local.</p>' +
      '<div class="hl-barre" id="hl-barre"><i id="hl-barre-i"></i></div>' +
      '<button type="button" id="hl-btn">Télécharger pour hors ligne</button>' +
      '<button type="button" id="hl-maj" class="hl-maj">⬆️ Mettre à jour eMovie</button>' +
      '<div class="hl-statut" id="hl-statut" role="status"></div>';
    var ancre = document.querySelector('.lien-groupe') || document.getElementById('btn-catalogue300');
    if (ancre && ancre.parentNode) ancre.parentNode.insertBefore(carte, ancre.nextSibling);
    else document.querySelector('.wrap').appendChild(carte);
    els.btn = carte.querySelector('#hl-btn');
    els.maj = carte.querySelector('#hl-maj');
    els.barre = carte.querySelector('#hl-barre');
    els.barreI = carte.querySelector('#hl-barre-i');
    els.statut = carte.querySelector('#hl-statut');
    els.btn.addEventListener('click', function () { telecharger(false); });
    els.maj.addEventListener('click', function () { telecharger(true); });
    rendre();
  }

  function rendre() {
    if (!els.btn) return;
    var e = etat();
    if (e && e.version === versionActuelle()) {
      els.btn.textContent = '✅ Hors ligne prêt — retélécharger';
      els.statut.textContent = 'Pack ' + e.version + ' sur ton téléphone (' + fmtMo(e.octets || TAILLE_ESTIMEE) + '). Tes données de joueur sont gardées.';
    } else if (e) {
      els.btn.textContent = '⬆️ Mettre à jour le pack hors ligne';
      els.statut.textContent = 'Pack ' + e.version + ' téléchargé, version actuelle ' + versionActuelle() + '.';
    }
    if (majDisponible && numVersion(majDisponible) > numVersion(versionActuelle())) {
      els.maj.style.display = 'block';
      els.maj.textContent = '⬆️ Mettre à jour eMovie (' + majDisponible + ')';
      els.statut.textContent = 'Nouvelle version ' + majDisponible + ' disponible. La mise à jour garde ton profil et ta progression.';
    }
  }

  function progression(faits, total, octets) {
    els.barre.style.display = 'block';
    var pct = total ? Math.round(faits * 100 / total) : 0;
    els.barreI.style.width = pct + '%';
    els.statut.textContent = 'Téléchargement… ' + pct + ' % (' + faits + '/' + total + ' fichiers, ' + fmtMo(octets) + ')';
  }

  async function telecharger(estMaj) {
    if (enCours) return;
    if (!('caches' in window)) { els.statut.textContent = 'Ton navigateur ne permet pas le hors ligne.'; return; }
    enCours = true;
    els.btn.disabled = true; els.maj.disabled = true;
    els.btn.textContent = 'Téléchargement en cours…';
    try {
      if (navigator.storage && navigator.storage.persist) { try { await navigator.storage.persist(); } catch (e) {} }
      var cache = await caches.open(CACHE_PACKS);
      var faits = 0, octets = 0, echecs = 0, index = 0;
      async function ouvrier() {
        while (index < PACK.length) {
          var fichier = PACK[index++];
          try {
            if (!estMaj) {
              var deja = await cache.match(fichier, { ignoreSearch: true });
              if (deja) { octets += (await deja.clone().blob()).size; faits++; progression(faits, PACK.length, octets); continue; }
            }
            var reponse = await fetch(fichier + '?v=' + numVersion(versionActuelle()), { cache: 'reload' });
            if (!reponse.ok) throw new Error(fichier);
            var copie = reponse.clone();
            octets += (await copie.blob()).size;
            await cache.put(fichier, reponse);
          } catch (e) { echecs++; }
          faits++; progression(faits, PACK.length, octets);
        }
      }
      await Promise.all([ouvrier(), ouvrier(), ouvrier(), ouvrier()]);
      if (echecs > PACK.length / 4) throw new Error('trop d’échecs');
      sauver({ version: estMaj && majDisponible ? majDisponible : versionActuelle(), date: new Date().toISOString(), fichiers: PACK.length - echecs, octets: octets });
      els.statut.textContent = '✅ Prêt ! Tu peux jouer hors ligne.' + (echecs ? ' (' + echecs + ' fichier(s) à retenter plus tard)' : '');
      if (window.toast) window.toast('📥 Hors ligne prêt');
      if (estMaj) {
        /* Nouvelle version : on demande au service worker de prendre le
           relais puis on recharge. localStorage (profil, progression)
           n'est jamais effacé. */
        try {
          var reg = await navigator.serviceWorker.getRegistration();
          if (reg) { await reg.update(); if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); }
        } catch (e) {}
        setTimeout(function () { location.reload(); }, 600);
        return;
      }
    } catch (e) {
      els.statut.textContent = 'Téléchargement interrompu. Vérifie ta connexion et réessaie, ce qui est déjà téléchargé est gardé.';
    } finally {
      enCours = false;
      els.btn.disabled = false; els.maj.disabled = false;
      rendre();
    }
  }

  async function verifierMaj() {
    try {
      var r = await fetch('index.html?maj=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      var texte = await r.text();
      var m = texte.match(/emovie-version"\s+content="(v\d+)"/);
      if (m && numVersion(m[1]) > numVersion(versionActuelle())) { majDisponible = m[1]; rendre(); }
    } catch (e) { /* hors ligne : rien à signaler */ }
  }

  function init() {
    construire();
    verifierMaj();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) verifierMaj(); });
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (!reg) return;
        reg.addEventListener('updatefound', function () {
          var nouveau = reg.installing;
          if (nouveau) nouveau.addEventListener('statechange', function () {
            if (nouveau.state === 'installed' && navigator.serviceWorker.controller) verifierMaj();
          });
        });
      }).catch(function () {});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.EMOVIE_HORS_LIGNE = { telecharger: telecharger, verifierMaj: verifierMaj, PACK: PACK, TAILLE_ESTIMEE: TAILLE_ESTIMEE };
  if (typeof module !== 'undefined' && module.exports) module.exports = { PACK: PACK, TAILLE_ESTIMEE: TAILLE_ESTIMEE, numVersion: numVersion, fmtMo: fmtMo };
})();

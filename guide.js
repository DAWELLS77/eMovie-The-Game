'use strict';
/* eMovie — guide intégré : coach marks sur les vrais contrôles. */
(function (global) {
  /* Version affichée dans le signalement de bug : lue dans la page
     (meta emovie-version), puis confirmée par le cache du service
     worker (qiduel-vNN) pour ne jamais annoncer une vieille version. */
  var VERSION = 'v50';
  try {
    var metaVersion = document.querySelector('meta[name="emovie-version"]');
    if (metaVersion && metaVersion.content) VERSION = metaVersion.content;
  } catch (e) {}
  function versionDepuisCache() {
    if (!global.caches || !global.caches.keys) return;
    global.caches.keys().then(function (cles) {
      var versions = cles.map(function (c) {
        var m = /^qiduel-v(\d+)$/.exec(c);
        return m ? Number(m[1]) : 0;
      }).filter(Boolean);
      if (versions.length) {
        VERSION = 'v' + Math.max.apply(null, versions);
        majBug();
      }
    }).catch(function () {});
  }
  var CLE_VU = 'emovie-guide-vu-v45';
  var CLE_ACTIF = 'emovie-guide-actif';
  var etape = 0, actif = false, overlay = null, cible = null, focusAvantGuide = null;

  function actifReglage() {
    try { return global.localStorage.getItem(CLE_ACTIF) !== '0'; } catch (e) { return true; }
  }
  function definirActif(v) {
    try { global.localStorage.setItem(CLE_ACTIF, v ? '1' : '0'); } catch (e) {}
    var c = document.querySelector('#reg-guide'); if (c) c.checked = !!v;
    if (!v) fermer(false);
  }
  function ecranActuel() {
    var feuille = document.querySelector('.feuille.ouvert h2, .feuille.ouvert h3');
    if (feuille && feuille.textContent.trim()) return feuille.textContent.trim().slice(0, 60);
    var nav = document.querySelector('nav.bas a.actif');
    return nav ? nav.textContent.trim().replace(/\s+/g, ' ') : 'Accueil';
  }
  function majBug() {
    var a = document.querySelector('#btn-signaler-bug'); if (!a) return;
    var msg = 'Bonjour Dawells, je signale un bug sur eMovie: The Game (' + VERSION + ').\n' +
      'Écran : ' + ecranActuel() + '\nBug : ';
    a.href = 'https://wa.me/50937908878?text=' + encodeURIComponent(msg);
  }

  var ETAPES = [
    { cible: '.hero .actions', titre: 'Bienvenue dans eMovie',
      texte: 'Crée une partie, rejoins un salon avec un code, ou joue en local sur un seul téléphone.' },
    { cible: '.univers', titre: 'Trois univers',
      texte: 'Le stade, L’arène shōnen et La salle obscure. Touche un univers pour voir ses jeux.' },
    { cible: '#btn-soiree', titre: 'Mode Soirée',
      texte: 'Les jeux de groupe rapides sont ici, en pass-and-play ou en duel en ligne.',
      avant: function () { fermerFeuilles(); } },
    { cible: '[data-soiree-format="trio-encheres"]', titre: 'Compose ton Trio et ton Five',
      texte: 'En enchères visibles, la mise commence à 10 % du budget : propose, surenchéris ou passe. En choix forcé, tu prends le premier joueur ou le mystère, et l’autre reçoit celui qui reste.',
      avant: ouvrirSoiree },
    { cible: '[data-soiree-format="culture-ldc"]', titre: 'Culture et XI LDC / World Cup',
      texte: 'Après le Loto Foot : quiz Ligue des champions et Coupe du monde, et XI de légendes à composer à l’aveugle, en draft ou avec un budget. Local même téléphone ou salon en ligne.',
      avant: ouvrirSoiree },
    { cible: '[data-soiree-format="rapproche-zero"]', titre: 'Rapproche du Zéro',
      texte: 'Devine le nombre le plus proche. Ton écart s’ajoute à ton score : le plus petit total gagne.',
      avant: ouvrirSoiree },
    { cible: '#btn-catalogue300', titre: 'Tous les jeux',
      texte: 'Le catalogue complet, univers par univers, en local ou en ligne quand le badge l’indique.',
      avant: fermerFeuilles },
    { cible: '.hero .actions', titre: 'Salon en ligne',
      texte: 'Crée un salon et partage le code, ou entre le code d’un ami. Tout le monde voit la même manche.',
      avant: fermerFeuilles },
    { cible: 'nav.bas', titre: 'Profil et classements',
      texte: 'Retrouve ta progression, tes amis et les classements dans la barre du bas.' },
    { cible: '#btn-signaler-bug', titre: 'Un bug ?',
      texte: 'Touche ce bouton : WhatsApp s’ouvre avec l’écran et la version déjà remplis.' }
  ];

  function fermerFeuilles() {
    /* Fermeture centrale (app.js) : événement emovie:feuille-fermee,
       fond, historique et retour du focus restent cohérents. */
    if (global.fermerFeuilles) { global.fermerFeuilles(); return; }
    document.querySelectorAll('.feuille.ouvert').forEach(function (f) {
      f.classList.remove('ouvert');
      document.dispatchEvent(new CustomEvent('emovie:feuille-fermee', {
        bubbles: true, detail: { id: f.id, feuille: f } }));
    });
    var fond = document.querySelector('#fond'); if (fond) fond.classList.remove('ouvert');
  }
  function comportementScroll() {
    var reduit = document.body.classList.contains('anim-reduites') ||
      (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    return reduit ? 'auto' : 'smooth';
  }
  function ouvrirSoiree() {
    if (document.querySelector('[data-soiree-format="trio-encheres"]')) return;
    var b = document.querySelector('#btn-soiree'); if (b) b.click();
  }
  function attendreCible(selecteur, suite, essais) {
    var el = document.querySelector(selecteur);
    if (el && el.getClientRects().length) return suite(el);
    if ((essais || 0) > 30) return suite(null);
    setTimeout(function () { attendreCible(selecteur, suite, (essais || 0) + 1); }, 100);
  }
  function nettoyerCible() {
    if (cible) cible.classList.remove('guide-cible');
    cible = null;
  }
  function fermer(marquerVu) {
    actif = false; nettoyerCible();
    if (overlay) overlay.remove(); overlay = null;
    document.body.classList.remove('guide-ouvert');
    if (marquerVu) { try { global.localStorage.setItem(CLE_VU, '1'); } catch (e) {} }
    if (focusAvantGuide && focusAvantGuide.isConnected &&
        focusAvantGuide.getClientRects().length &&
        (!document.activeElement || document.activeElement === document.body)) {
      focusAvantGuide.focus({ preventScroll: true });
    }
    focusAvantGuide = null;
  }
  function montrer() {
    if (!actif) return;
    var e = ETAPES[etape];
    if (!e) return fermer(true);
    if (e.avant) e.avant();
    attendreCible(e.cible, function (el) {
      if (!actif) return;
      nettoyerCible(); cible = el;
      if (cible) {
        cible.classList.add('guide-cible');
        cible.scrollIntoView({ block: 'center', behavior: comportementScroll() });
      }
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = 'guide-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'false');
        overlay.setAttribute('aria-labelledby', 'guide-titre');
        document.body.appendChild(overlay);
      }
      overlay.innerHTML =
        '<div class="guide-carte" role="document">' +
        '<p class="guide-compteur">Guide · ' + (etape + 1) + '/' + ETAPES.length + '</p>' +
        '<h2 id="guide-titre">' + e.titre + '</h2><p>' + e.texte + '</p>' +
        '<div class="guide-actions">' +
        '<button type="button" class="suggestion" id="guide-passer">Passer</button>' +
        (etape > 0 ? '<button type="button" class="suggestion" id="guide-retour">Retour</button>' : '') +
        '<button type="button" class="btn btn-creer" id="guide-suivant">' +
        (etape === ETAPES.length - 1 ? 'Terminer' : 'Suivant') + '</button></div></div>';
      overlay.querySelector('#guide-passer').onclick = function () { fermer(true); };
      var retour = overlay.querySelector('#guide-retour');
      if (retour) retour.onclick = function () { etape--; montrer(); };
      var suivant = overlay.querySelector('#guide-suivant');
      suivant.onclick = function () { etape++; montrer(); };
      suivant.focus({ preventScroll: true });
    });
  }
  function demarrer() {
    if (!actifReglage()) return;
    if (document.activeElement && document.activeElement !== document.body) {
      focusAvantGuide = document.activeElement;
    }
    fermerFeuilles(); etape = 0; actif = true;
    document.body.classList.add('guide-ouvert');
    montrer();
  }
  function init() {
    majBug();
    versionDepuisCache();
    document.addEventListener('click', function () { setTimeout(majBug, 50); }, true);
    var c = document.querySelector('#reg-guide');
    if (c) { c.checked = actifReglage(); c.onchange = function () { definirActif(c.checked); }; }
    var b = document.querySelector('#btn-relancer-guide');
    if (b) b.onclick = function () { definirActif(true); demarrer(); };
    var vu = false;
    try { vu = global.localStorage.getItem(CLE_VU) === '1'; } catch (e) {}
    if (!vu && actifReglage()) setTimeout(demarrer, 700);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  var api = { demarrer: demarrer, fermer: function () { fermer(true); },
    definirActif: definirActif, actifReglage: actifReglage, ETAPES: ETAPES,
    ecranActuel: ecranActuel };
  Object.defineProperty(api, 'VERSION', { enumerable: true,
    get: function () { return VERSION; } });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.EMOVIE_GUIDE = api;
})(typeof window !== 'undefined' ? window : globalThis);

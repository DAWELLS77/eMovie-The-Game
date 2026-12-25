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
  var CLE_VU = 'emovie-guide-vu-v58';
  var CLE_ETAPE = 'emovie-guide-etape';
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
    { chapitre: 'Bienvenue', icone: '🎬', cible: '.hero .actions', titre: 'Bienvenue dans eMovie',
      texte: 'Football, anime et cinéma entre amis. Crée une partie, rejoins un salon avec un code, ou joue en local sur un seul téléphone. Tu peux passer ce guide à tout moment.' },
    { chapitre: 'Bienvenue', icone: '🌍', cible: '.univers', titre: 'Trois univers',
      texte: 'Le stade ⚽, L’arène shōnen 🍥 et La salle obscure 🎬. Touche un univers pour découvrir ses jeux, en local 📱 ou en ligne 🌐.' },
    { chapitre: 'Mode Soirée', icone: '🎉', cible: '#btn-soiree', titre: 'Mode Soirée',
      texte: 'Le cœur du jeu entre amis : formats rapides en pass-and-play sur un téléphone, ou en duel/salon en ligne chacun sur son appareil.',
      avant: function () { fermerFeuilles(); } },
    { chapitre: 'Mode Soirée', icone: '🔨', cible: '[data-soiree-format="trio-encheres"]', titre: 'Compose ton Trio et ton Five',
      texte: 'Enchères libres dès 0 M€, même négatives pour un joueur pété : on ne passe pas, tu surenchéris, tu acceptes, ou tu joues ton joker. Ton équipe se remplit sur le terrain. En choix forcé, le premier est dévoilé ou en indices, le second reste mystère.',
      avant: ouvrirSoiree },
    { chapitre: 'Mode Soirée', icone: '🙈', cible: '[data-soiree-format="xi-aveugle"]', titre: 'XI à l’aveugle, Budget et Loto Foot',
      texte: 'Quatre cartes valeur + année par poste, premier choix verrouillé pour l’autre, équipe révélée sur le terrain. Mode Budget 900M, et Loto Foot : grille 30, 5 pièges, 1 joker all-time.',
      avant: ouvrirSoiree },
    { chapitre: 'Mode Soirée', icone: '🏆', cible: '[data-soiree-format="culture-ldc"]', titre: 'Culture et XI LDC / World Cup',
      texte: 'Quiz Ligue des champions et Coupe du monde, XI de légendes à l’aveugle, en draft ou avec budget. Réponses secrètes, classement en direct, local ou salon en ligne.',
      avant: ouvrirSoiree },
    { chapitre: 'Mode Soirée', icone: '🎯', cible: '[data-soiree-format="rapproche-zero"]', titre: 'Rapproche du Zéro',
      texte: 'Réponses simultanées et secrètes : le plus proche de la vraie valeur marque le point, l’écart total départage. Solo contre IA 🤖 ou duel en ligne.',
      avant: ouvrirSoiree },
    { chapitre: 'Catalogue', icone: '🎮', cible: '#btn-catalogue300', titre: 'Tous les jeux',
      texte: 'Le catalogue complet, univers par univers. Les badges disent tout : 📱 Local même téléphone, 🌐 En ligne en salon. Recherche et filtres dans Plus → Rechercher un jeu.',
      avant: fermerFeuilles },
    { chapitre: 'Jouer ensemble', icone: '📱', cible: '.hero .actions', titre: 'Local : un seul téléphone',
      texte: 'Ajoute les pseudos, passe le téléphone à chaque tour : les écrans secrets protègent les réponses de chacun. Parfait en soirée, même sans connexion.',
      avant: fermerFeuilles },
    { chapitre: 'Jouer ensemble', icone: '🌐', cible: '.hero .actions', titre: 'Salon en ligne : code à partager',
      texte: 'Crée un salon, partage le code à tes amis, tout le monde rejoint, se met prêt, l’hôte lance. Si tu fermes l’app, tu reprends ta partie en revenant.',
      avant: fermerFeuilles },
    { chapitre: 'Résultats', icone: '📸', cible: '#btn-soiree', titre: 'Partage ton résultat en image',
      texte: 'À la fin d’une partie, touche « Partager le résultat en image » : une belle carte avec le classement, et ton équipe sur le terrain quand il y en a une. Envoie-la sur WhatsApp !',
      avant: fermerFeuilles },
    { chapitre: 'Ton espace', icone: '🏅', cible: 'nav.bas', titre: 'Profil et classements, amis',
      texte: 'Progression, niveaux, badges, amis et classements dans la barre du bas. Le menu Plus regroupe bibliothèque foot, cartes, missions et recherche.' },
    { chapitre: 'Ton espace', icone: '⚙️', cible: 'nav.bas', titre: 'Réglages et ce guide',
      texte: 'Animations, plein écran et guide se règlent dans les réglages. Tu peux relancer ce guide quand tu veux, ou le couper définitivement.' },
    { chapitre: 'Aide', icone: '🐞', cible: '#btn-signaler-bug', titre: 'Un bug ?',
      texte: 'Touche ce bouton : WhatsApp s’ouvre avec l’écran et la version déjà remplis. Une capture du bug aide énormément.' }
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
    try { if (marquerVu) global.localStorage.removeItem(CLE_ETAPE); else if (actif) global.localStorage.setItem(CLE_ETAPE, String(etape)); } catch (e) {}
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
        '<p class="guide-compteur">' + (e.icone || '🧭') + ' ' + (e.chapitre || 'Guide') + ' · ' + (etape + 1) + '/' + ETAPES.length + '</p>' +
        '<div class="guide-progression" aria-hidden="true"><span style="width:' + Math.round((etape + 1) / ETAPES.length * 100) + '%"></span></div>' +
        '<h2 id="guide-titre">' + e.titre + '</h2><p>' + e.texte + '</p>' +
        '<div class="guide-actions">' +
        '<button type="button" class="suggestion" id="guide-passer">Passer le guide</button>' +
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
    fermerFeuilles();
    try { var reprise = parseInt(global.localStorage.getItem(CLE_ETAPE) || '0', 10); etape = (reprise > 0 && reprise < ETAPES.length) ? reprise : 0; } catch (e) { etape = 0; }
    actif = true;
    document.body.classList.add('guide-ouvert');
    montrer();
  }
  function init() {
    document.addEventListener('keydown', function (ev) { if (!actif) return; if (ev.key === 'Escape') fermer(true); else if (ev.key === 'ArrowRight') { etape++; montrer(); } else if (ev.key === 'ArrowLeft' && etape > 0) { etape--; montrer(); } });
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

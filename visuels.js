/* eMovie : The Game — base visuelle football & reconnaissance (PROMPT 013).
   Bibliothèque centralisée : chaque ressource porte id, catégorie, entité,
   référence, source, licence, dates, résolution, format, statut.
   Sources responsables : logos football-logos.cc et portraits FUTBIN
   réutilisés d'iFutiball de Dawells, usage fan gratuit non commercial
   assumé par lui, provenance étiquetée, retrait sur demande, aucun
   hotlink, aucune image publique supposée libre. Sans image fiable :
   repli dessiné aux couleurs de l'identité, jamais d'image cassée.
   Transformations non destructives (CSS) : normale, floutée, assombrie,
   silhouette, masquée, zoom, révélation progressive, gris, contraste. */
(function (global) {
  'use strict';
  var DATA = global.EMOVIE_VISUELS_DATA ||
    (typeof require !== 'undefined' ? require('./visuels-data.js') : null);
  var FOOT = global.QIDUEL_FOOT ||
    (typeof require !== 'undefined' ? require('./football.js') : null);

  var CATEGORIES = {
    joueur: 'Joueurs', club: 'Clubs', selection: 'Sélections nationales',
    competition: 'Compétitions', autre: 'Autres éléments'
  };
  var TRANSFORMATIONS = ['normale', 'floue', 'assombrie', 'silhouette',
    'masquee', 'zoom', 'revelation', 'gris', 'contraste'];
  var LICENCE = 'Usage fan gratuit non commercial assumé par Dawells, retrait sur demande';
  var AJOUT = '2026-12-23';

  function ressource(id, categorie, entiteId, entiteNom, ref, source, resolution) {
    return { id: id, categorie: categorie, entiteId: entiteId, entiteNom: entiteNom,
      reference: ref, source: source, licence: LICENCE, dateAjout: AJOUT,
      dateVerification: AJOUT, resolution: resolution, format: 'WebP',
      statut: 'validee' };
  }

  var RESSOURCES = [];
  DATA.clubs.forEach(function (c, i) {
    RESSOURCES.push(ressource('vis-logo-' + c[0], 'club', c[0], c[1],
      { atlas: 'logos', tuile: i, cols: 8, taille: 64 },
      'football-logos.cc via iFutiball', '64×64'));
  });
  DATA.joueurs.forEach(function (p, i) {
    RESSOURCES.push(ressource('vis-portrait-' + i, 'joueur', 'joueur-' + p[0],
      p[0], { atlas: 'portraits', tuile: i, cols: 16, taille: 64 },
      'CDN FUTBIN (EA FC 27) via iFutiball', '64×64'));
  });
  /* Replis dessinés pour les entités sans image fiable : jamais cassés. */
  if (FOOT) {
    FOOT.SELECTIONS.forEach(function (s) {
      RESSOURCES.push(ressource('vis-sel-' + s.id, 'selection', s.id, s.nom,
        { repli: 'drapeau-texte', texte: s.nom }, 'Repli dessiné eMovie', 'vectoriel'));
    });
    FOOT.COMPETITIONS.forEach(function (c) {
      RESSOURCES.push(ressource('vis-comp-' + c.id, 'competition', c.id, c.nom,
        { repli: 'trophee', texte: c.nom }, 'Repli dessiné eMovie', 'vectoriel'));
    });
    FOOT.MAILLOTS.forEach(function (m) {
      RESSOURCES.push(ressource('vis-' + m.id, 'club', m.id, m.nom,
        { repli: 'maillot', couleur: m.couleurDominante, texte: m.equipe },
        'Repli dessiné eMovie, couleurs classiques', 'vectoriel'));
    });
    FOOT.STADES.forEach(function (s) {
      RESSOURCES.push(ressource('vis-' + s.id, 'autre', s.id, s.nom,
        { repli: 'stade', texte: s.nom }, 'Repli dessiné eMovie', 'vectoriel'));
    });
    FOOT.ENTRAINEURS.slice(0, 64).forEach(function (e) {
      RESSOURCES.push(ressource('vis-' + e.id, 'autre', e.id, e.nom,
        { repli: 'initiales', texte: e.nom }, 'Repli dessiné eMovie', 'vectoriel'));
    });
  }

  /* --- Registre : anti-doublon, jamais mauvaise entité, admin locale --- */
  var etats = {};
  try { etats = JSON.parse((global.localStorage &&
    global.localStorage.getItem('emovie-visuels-etats')) || '{}'); } catch (e) { etats = {}; }
  function sauverEtats() {
    try { if (global.localStorage)
      global.localStorage.setItem('emovie-visuels-etats', JSON.stringify(etats)); } catch (e) {}
  }
  function validerRegistre(liste) {
    var vus = {}, erreurs = [];
    (liste || RESSOURCES).forEach(function (r) {
      if (vus[r.id]) erreurs.push('doublon ' + r.id);
      vus[r.id] = 1;
      if (!CATEGORIES[r.categorie]) erreurs.push('catégorie inconnue ' + r.id);
      if (!r.entiteId || !r.entiteNom) erreurs.push('entité manquante ' + r.id);
      if (!r.source || !r.licence) erreurs.push('provenance manquante ' + r.id);
      if (r.reference && r.reference.atlas &&
          ['logos', 'portraits'].indexOf(r.reference.atlas) < 0)
        erreurs.push('atlas inconnu ' + r.id);
    });
    return erreurs;
  }
  function parEntite(entiteId) {
    return RESSOURCES.filter(function (r) { return r.entiteId === entiteId; });
  }
  function utilisables(categorie) {
    return RESSOURCES.filter(function (r) {
      return (!categorie || r.categorie === categorie) &&
        r.reference.atlas && !(etats[r.id] && etats[r.id].desactivee);
    });
  }
  var admin = {
    liste: function () { return RESSOURCES.map(function (r) {
      return Object.assign({}, r, etats[r.id] || {}); }); },
    signaler: function (id) { etats[id] = etats[id] || {};
      etats[id].signalee = (etats[id].signalee || 0) + 1; sauverEtats();
      return etats[id].signalee; },
    desactiver: function (id, oui) { etats[id] = etats[id] || {};
      etats[id].desactivee = !!oui; sauverEtats(); },
    valider: function (id) { etats[id] = etats[id] || {};
      etats[id].statut = 'validee'; etats[id].signalee = 0; sauverEtats(); },
    manquantes: function () {
      if (!FOOT) return [];
      var avec = {}; RESSOURCES.forEach(function (r) {
        if (r.reference.atlas) avec[r.entiteId] = 1; });
      return FOOT.CLUBS.filter(function (c) { return !avec[c.id]; })
        .map(function (c) { return c.nom; });
    },
    fileVerification: function () {
      return RESSOURCES.filter(function (r) {
        return etats[r.id] && etats[r.id].signalee > 0; }); }
  };

  /* --- Transformations non destructives, difficulté bornée jouable --- */
  function styleTransformation(nom, niveau) {
    var n = Math.max(1, Math.min(5, niveau || 3));
    switch (nom) {
      case 'floue': return { filtre: 'blur(' + (2 + n * 2) + 'px)' };
      case 'assombrie': return { filtre: 'brightness(' + (0.75 - n * 0.08) + ')' };
      case 'silhouette': return { filtre: 'brightness(0) contrast(1.2)' };
      case 'gris': return { filtre: 'grayscale(1)' };
      case 'contraste': return { filtre: 'contrast(' + (1 + n * 0.25) + ') saturate(0.6)' };
      case 'zoom': return { filtre: 'none', echelle: 1.6 + n * 0.35 };
      case 'masquee': return { filtre: 'none', masque: 30 + n * 10 };
      case 'revelation': return { filtre: 'blur(' + (10 - n) + 'px)', revelation: true };
      default: return { filtre: 'none' };
    }
  }

  /* --- Génération de manches visuelles, mêmes ressources pour tous --- */
  function melanger(a, rng) { a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a; }
  var MODES = {
    'reconnais-club': { label: 'Reconnais le club', categorie: 'club' },
    'qui-est-ce': { label: 'Qui est ce joueur ?', categorie: 'joueur' },
    'devine-maillot': { label: 'Devine le maillot', categorie: 'maillot' },
    'memoire-visuelle': { label: 'Mémoire visuelle', categorie: 'club' }
  };
  function genererManche(mode, niveau, rng, exclues) {
    rng = rng || Math.random; exclues = exclues || {};
    var pool;
    if (mode === 'devine-maillot')
      pool = RESSOURCES.filter(function (r) { return r.reference.repli === 'maillot'; });
    else pool = utilisables(MODES[mode] ? MODES[mode].categorie : 'club');
    pool = pool.filter(function (r) { return !exclues[r.id]; });
    if (pool.length < 4) return null;
    var cible = pool[Math.floor(rng() * pool.length)];
    var autres = melanger(pool.filter(function (r) {
      return r.entiteNom !== cible.entiteNom; }), rng).slice(0, 3);
    var transfo = ['floue', 'masquee', 'zoom', 'silhouette', 'gris', 'revelation']
      [Math.floor(rng() * 6)];
    return { mode: mode, ressource: cible, reponse: cible.entiteNom,
      propositions: melanger([cible.entiteNom].concat(
        autres.map(function (r) { return r.entiteNom; })), rng),
      transformation: mode === 'devine-maillot' ? 'normale' : transfo,
      niveau: niveau || 3, source: cible.source, licence: cible.licence };
  }
  function genererPartie(nb, niveau, rng) {
    rng = rng || Math.random;
    var modes = Object.keys(MODES), exclues = {}, manches = [];
    for (var i = 0; i < (nb || 5); i++) {
      var m = genererManche(modes[i % modes.length], niveau, rng, exclues);
      if (!m) break;
      exclues[m.ressource.id] = 1; manches.push(m);
    }
    return manches;
  }
  function pointsManche(revelations, correct) {
    if (!correct) return 0;
    return Math.max(20, 100 - (revelations || 0) * 25);
  }

  /* --- Affichage navigateur : atlas Blob, jamais variable CSS géante --- */
  var urls = {};
  function urlAtlas(nom, suite) {
    if (urls[nom]) { suite(urls[nom]); return; }
    var b64 = nom === 'logos' ? DATA.logosAtlas : DATA.portraitsAtlas;
    var bin = atob(b64), octets = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) octets[i] = bin.charCodeAt(i);
    urls[nom] = URL.createObjectURL(new Blob([octets], { type: 'image/webp' }));
    suite(urls[nom]);
  }
  function esc(s) { return String(s == null ? '' : s)
    .replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;',
      '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function htmlRessource(r, transformation, niveau, taille) {
    taille = taille || 180;
    var st = styleTransformation(transformation || 'normale', niveau);
    if (r.reference.atlas) {
      var cols = r.reference.cols, tuile = r.reference.tuile;
      var x = (tuile % cols), y = Math.floor(tuile / cols);
      var fond = 'background-size:' + (cols * 100) + '% auto;' +
        'background-position:' + (cols > 1 ? (x * 100 / (cols - 1)) : 0) + '% ' +
        (y * 100 / Math.max(1, Math.ceil((r.reference.atlas === 'logos' ? 64 : 145) / cols) - 1)) + '%;';
      return '<div class="vis-cadre" style="width:' + taille + 'px;height:' + taille +
        'px" role="img" aria-label="Image à reconnaître">' +
        '<div class="vis-img" data-atlas="' + r.reference.atlas + '" style="' + fond +
        'filter:' + st.filtre + ';transform:scale(' + (st.echelle || 1) + ')"></div>' +
        (st.masque ? '<div class="vis-masque" style="height:' + st.masque + '%"></div>' : '') +
        '</div>';
    }
    var initiale = esc((r.reference.texte || '?').trim().charAt(0).toUpperCase());
    return '<div class="vis-cadre vis-repli" style="width:' + taille + 'px;height:' + taille +
      'px;background:' + esc(r.reference.couleur || '#2E1A52') + '" role="img" ' +
      'aria-label="Visuel de remplacement"><span>' + initiale + '</span></div>';
  }
  function peindre(zone) {
    (zone || document).querySelectorAll('.vis-img[data-atlas]').forEach(function (el) {
      urlAtlas(el.dataset.atlas, function (u) {
        el.style.backgroundImage = 'url(' + u + ')'; });
    });
  }

  function joueursLocaux() {
    try { var n = JSON.parse(global.localStorage.getItem('qiduel-joueurs-locaux') || '[]');
      return n.length ? n : ['Joueur 1', 'Joueur 2']; }
    catch (e) { return ['Joueur 1', 'Joueur 2']; }
  }
  var partie = null;
  function ouvrir() {
    var f = document.querySelector('#feuille-visuels');
    if (!f) { f = document.createElement('section');
      f.className = 'feuille feuille-large'; f.id = 'feuille-visuels';
      document.body.appendChild(f); }
    f.classList.add('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.add('ouvert');
    ecranConfig(f);
  }
  function fermer(f) { f.classList.remove('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.remove('ouvert'); }
  function ecranConfig(f) {
    var nbLogos = utilisables('club').length, nbPort = utilisables('joueur').length;
    f.innerHTML = '<h2>👁️ Reconnaissance visuelle foot</h2>' +
      '<p>' + RESSOURCES.length + ' ressources référencées : ' + nbLogos +
      ' logos de clubs, ' + nbPort + ' portraits de joueurs, sélections, ' +
      'compétitions, maillots et stades en replis dessinés. Sources et ' +
      'licences étiquetées, aucun hotlink, jamais d’image cassée.</p>' +
      '<div class="filtres"><label>Difficulté<select id="vis-diff">' +
      [1, 2, 3, 4, 5].map(function (n) {
        return '<option value="' + n + '"' + (n === 3 ? ' selected' : '') +
          '>Niveau ' + n + '</option>'; }).join('') + '</select></label></div>' +
      '<p>Joueurs : ' + joueursLocaux().map(esc).join(', ') +
      ' (modifiables via Mode local). 5 manches : club, joueur, maillot, ' +
      'mémoire, club. Révélation progressive payée en points.</p>' +
      '<button class="btn btn-local" type="button" id="vis-jouer">Jouer 5 manches visuelles</button> ' +
      '<button class="suggestion" type="button" id="vis-galerie">Galerie</button> ' +
      '<button class="suggestion" type="button" id="vis-admin">Administration</button>' +
      '<div id="vis-zone"></div><button class="fermer" type="button" id="vis-fermer">Fermer</button>';
    f.querySelector('#vis-fermer').onclick = function () { fermer(f); };
    f.querySelector('#vis-jouer').onclick = function () {
      partie = { manches: genererPartie(5, +f.querySelector('#vis-diff').value),
        manche: 0, joueurs: joueursLocaux().map(function (n) {
          return { nom: n, score: 0 }; }) };
      ecranManche(f);
    };
    f.querySelector('#vis-galerie').onclick = function () { ecranGalerie(f); };
    f.querySelector('#vis-admin').onclick = function () { ecranAdmin(f); };
  }
  function ecranGalerie(f) {
    var zone = f.querySelector('#vis-zone');
    var clubs = utilisables('club').slice(0, 24);
    zone.innerHTML = '<h3>Galerie logos (24 premiers)</h3><div class="vis-grille">' +
      clubs.map(function (r) {
        return '<figure>' + htmlRessource(r, 'normale', 1, 72) +
          '<figcaption>' + esc(r.entiteNom) + '</figcaption></figure>'; }).join('') +
      '</div><p class="foot-source">Source : football-logos.cc via iFutiball · ' +
      esc(LICENCE) + '</p>';
    peindre(zone);
  }
  function ecranAdmin(f) {
    var zone = f.querySelector('#vis-zone');
    var erreurs = validerRegistre();
    zone.innerHTML = '<h3>Administration visuelle locale</h3>' +
      '<p>' + RESSOURCES.length + ' ressources · erreurs registre : ' +
      (erreurs.length ? esc(erreurs.join(', ')) : 'aucune') +
      ' · file de vérification : ' + admin.fileVerification().length +
      ' · clubs sans logo : ' + (admin.manquantes().join(', ') || 'aucun') + '</p>' +
      admin.liste().slice(0, 20).map(function (r) {
        return '<div class="foot-champ"><span>' + esc(CATEGORIES[r.categorie]) +
          ' · ' + esc(r.source) + (r.desactivee ? ' · désactivée' : '') +
          (r.signalee ? ' · signalée ×' + r.signalee : '') + '</span><b>' +
          esc(r.entiteNom) + '</b><span>' +
          '<button class="suggestion" type="button" data-sig="' + r.id + '">Signaler</button>' +
          '<button class="suggestion" type="button" data-tog="' + r.id + '">' +
          (r.desactivee ? 'Réactiver' : 'Désactiver') + '</button>' +
          '<button class="suggestion" type="button" data-val="' + r.id + '">Valider</button>' +
          '</span></div>'; }).join('');
    zone.querySelectorAll('[data-sig]').forEach(function (b) {
      b.onclick = function () { admin.signaler(b.dataset.sig); ecranAdmin(f); }; });
    zone.querySelectorAll('[data-tog]').forEach(function (b) {
      b.onclick = function () {
        var r = admin.liste().find(function (x) { return x.id === b.dataset.tog; });
        admin.desactiver(b.dataset.tog, !(r && r.desactivee)); ecranAdmin(f); }; });
    zone.querySelectorAll('[data-val]').forEach(function (b) {
      b.onclick = function () { admin.valider(b.dataset.val); ecranAdmin(f); }; });
  }
  function ecranManche(f) {
    if (!partie || partie.manche >= partie.manches.length) return ecranFin(f);
    var m = partie.manches[partie.manche];
    var joueur = partie.joueurs[partie.manche % partie.joueurs.length];
    var revelations = 0;
    function rendre() {
      var transfo = revelations >= 3 ? 'normale' :
        (revelations === 2 ? 'gris' : m.transformation);
      f.innerHTML = '<p>Manche ' + (partie.manche + 1) + '/' + partie.manches.length +
        ' · 📱 Au tour de <b>' + esc(joueur.nom) + '</b> · ' +
        esc(MODES[m.mode].label) + ' · difficulté ' + m.niveau + '</p>' +
        '<div class="vis-centre">' + htmlRessource(m.ressource, transfo, m.niveau, 200) + '</div>' +
        '<div class="foot-meca">' + m.propositions.map(function (p) {
          return '<button class="suggestion" type="button" data-prop="' + esc(p) +
            '">' + esc(p) + '</button>'; }).join('') + '</div>' +
        (revelations < 3 ? '<button class="suggestion" type="button" id="vis-reveler">' +
          'Révéler un peu plus (−25 pts)</button> ' : '') +
        '<button class="suggestion" type="button" id="vis-passer">Passer</button>' +
        '<p>' + partie.joueurs.map(function (j) {
          return esc(j.nom) + ' : ' + j.score + ' pts'; }).join(' · ') + '</p>' +
        '<button class="fermer" type="button" id="vis-fermer">Fermer</button>';
      peindre(f);
      f.querySelector('#vis-fermer').onclick = function () { fermer(f); };
      var br = f.querySelector('#vis-reveler');
      if (br) br.onclick = function () { revelations++; rendre(); };
      f.querySelectorAll('[data-prop]').forEach(function (b) {
        b.onclick = function () { repondre(b.dataset.prop); }; });
      f.querySelector('#vis-passer').onclick = function () { repondre(null); };
    }
    function repondre(valeur) {
      var correct = valeur === m.reponse;
      var pts = pointsManche(revelations, correct);
      joueur.score += pts;
      f.innerHTML = '<h3>' + (correct ? '✅ Bonne réponse, +' + pts + ' pts'
        : '❌ ' + (valeur ? 'Raté' : 'Manche passée')) + '</h3>' +
        '<div class="vis-centre">' + htmlRessource(m.ressource, 'normale', 1, 160) + '</div>' +
        '<p>Réponse : <b>' + esc(m.reponse) + '</b></p>' +
        '<p class="foot-source">Source : ' + esc(m.source) + ' · ' + esc(m.licence) + '</p>' +
        '<button class="btn btn-local" type="button" id="vis-suite">Manche suivante</button>';
      peindre(f);
      f.querySelector('#vis-suite').onclick = function () {
        partie.manche++; ecranManche(f); };
    }
    rendre();
  }
  function ecranFin(f) {
    var classement = partie.joueurs.slice().sort(function (a, b) { return b.score - a.score; });
    f.innerHTML = '<h2>🏆 Résultats reconnaissance visuelle</h2>' +
      '<ol class="classement-partie">' + classement.map(function (j, i) {
        return '<li><span>' + (i + 1) + '. ' + esc(j.nom) + '</span><b>' +
          j.score + ' pts</b></li>'; }).join('') + '</ol>' +
      '<button class="btn btn-local" type="button" id="vis-rejouer">Rejouer</button> ' +
      '<button class="fermer" type="button" id="vis-fermer">Fermer</button>';
    f.querySelector('#vis-rejouer').onclick = function () { ecranConfig(f); };
    f.querySelector('#vis-fermer').onclick = function () { fermer(f); };
  }

  var api = { CATEGORIES: CATEGORIES, TRANSFORMATIONS: TRANSFORMATIONS,
    RESSOURCES: RESSOURCES, MODES: MODES, validerRegistre: validerRegistre,
    parEntite: parEntite, utilisables: utilisables, admin: admin,
    styleTransformation: styleTransformation, genererManche: genererManche,
    genererPartie: genererPartie, pointsManche: pointsManche,
    htmlRessource: htmlRessource, ouvrir: ouvrir };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.EMOVIE_VISUELS = api;
})(typeof window !== 'undefined' ? window : globalThis);

'use strict';
/* eMovie — Compose ton Five / Compose ton Trio.
   Un seul moteur configurable, deux entrées joueur. Données : base
   football vérifiée existante (football.js). Force et coût sont des
   valeurs de jeu eMovie étiquetées, jamais des notes officielles ni
   des valeurs marchandes. Aucune statistique inventée. */
(function (global) {
  var TJ = global.EMOVIE_TEXTE_JOUEUR || (typeof require !== 'undefined' ? require('./texte-joueur.js') : null);
  function texteJoueur(x) { return TJ ? TJ.nettoyer(x) : x; }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD')
    .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rngSeed(seed) { var h = 2166136261, s = String(seed == null ? Date.now() : seed), i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var a = h >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function melanger(a, rng) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  var MODES = [
    { id: 'encheres', nom: 'Enchères visibles', aide: 'Un nom apparaît. Enchère libre dès 0 M€, même négative si le joueur est pété. On ne passe pas : surenchéris, accepte, ou joue ton joker.' },
    { id: 'choix-force', nom: 'Choix forcé', aide: 'Un premier joueur, un mystère. Tu choisis le premier ou le mystère, l’autre reçoit automatiquement celui qui reste.' },
    { id: 'aveugle', nom: 'À l’aveugle', aide: 'Trois profils cachés par slot : indices poste, nationalité, âge et championnat. Tu choisis, puis le nom se révèle.' },
    { id: 'draft', nom: 'Duel draft croisé', aide: 'Pool commun visible. Ordre serpent : J1, J2, J2, J1… Un joueur pris disparaît pour l’autre.' },
    { id: 'budget', nom: 'Budget-Cap', aide: 'Pool visible, plafond de points de jeu. Chaque choix affiche son coût et ce qu’il te reste.' },
    { id: 'theme', nom: 'Thème-Prime', aide: 'Un thème donne une prime de notation à chaque joueur qui le respecte.' },
    { id: 'joker', nom: 'Joker imposé', aide: 'Un joueur imposé différent par composition, puis tu complètes autour de lui.' },
  ];
  var CRITERES = [
    { id: 'coherence', nom: 'Cohérence tactique' },
    { id: 'niveau', nom: 'Niveau brut' },
    { id: 'vote', nom: 'Vote public' },
    { id: 'duel', nom: 'Duel direct' },
  ];
  var THEMES = [
    { id: 'ligue', nom: 'Même championnat', aide: 'Prime si tes joueurs partagent le championnat de ton premier choix.' },
    { id: 'nationalite', nom: 'Même nationalité', aide: 'Prime si tes joueurs partagent la nationalité de ton premier choix.' },
    { id: 'jeunesse', nom: 'Jeunesse', aide: 'Prime pour chaque joueur de 23 ans ou moins dans la base.' },
    { id: 'experience', nom: 'Expérience', aide: 'Prime pour chaque joueur de 30 ans ou plus, légendes comprises.' },
  ];
  var LIGNES = { GB: 'Gardiens', DG: 'Défense', DC: 'Défense', DD: 'Défense',
    MDF: 'Milieu', MC: 'Milieu', MO: 'Milieu', MG: 'Milieu', MD: 'Milieu',
    AG: 'Attaque', AD: 'Attaque', SA: 'Attaque', BU: 'Attaque' };
  var LIGUES = { english: 'Angleterre', spanish: 'Espagne', italian: 'Italie',
    german: 'Allemagne', ligue1: 'France (Ligue 1)', portugal: 'Portugal',
    eredivisie: 'Pays-Bas', scotland: 'Écosse', belgium: 'Belgique',
    turkey: 'Turquie', brazil: 'Brésil', argentina: 'Argentine',
    american: 'États-Unis / Canada', japan: 'Japon', korea: 'Corée du Sud' };

  function construirePool(F) {
    if (!F || !F.JOUEURS) throw new Error('Base football non chargée');
    var clubs = {}; (F.CLUBS || []).forEach(function (c) { clubs[c.id] = c; });
    var portraits = {};
    ((global.EMOVIE_VISUELS_DATA || {}).joueurs || []).forEach(function (j, i) { portraits[j[0]] = i; });
    var pool = F.JOUEURS.filter(function (j) { return j.nom && j.club && clubs[j.club]; }).map(function (j) {
      var club = clubs[j.club];
      var force = clamp(Math.round((club.force || 3) * 13 +
        (j.age >= 24 && j.age <= 30 ? 18 : 8) + ((j.numero || 0) % 7)), 35, 99);
      var ligueId = String(j.championnat || '').replace(/^ligue-/, '');
      return { id: j.id, label: j.nom, poste: j.poste, posteLabel: j.posteLabel || j.poste,
        ligne: LIGNES[j.poste] || 'Milieu', club: club.nom, ligue: LIGUES[ligueId] || club.pays || '—',
        nationalite: j.nationalite || '—', age: j.age || null, epoque: 'actuel',
        forceJeu: force, cout: Math.round(force * 1.2),
        imageAtlas: portraits[j.nom] != null ? portraits[j.nom] : null,
        imageV48: (global.EMOVIE_FOOT_PORTRAITS_V48 || {}).map ? global.EMOVIE_FOOT_PORTRAITS_V48.map[j.id] || null : null,
        indicesCourts: [j.nationalite || 'Nationalité non précisée', LIGUES[ligueId] || club.pays || 'Championnat non précisé'],
        socle5: LIGNES[j.poste] === 'Défense',
        socle3: ['Défense', 'Milieu', 'Gardiens'].indexOf(LIGNES[j.poste]) >= 0, _norm: norm(j.nom + ' ' + club.nom + ' ' + (j.posteLabel || j.poste)) };
    });
    (F.LEGENDES || []).forEach(function (j) {
      pool.push({ id: j.id, label: j.nom, poste: j.poste,
        posteLabel: (F.POSTES || []).filter(function (p) { return p.code === j.poste; })
          .map(function (p) { return p.label; })[0] || j.poste,
        ligne: LIGNES[j.poste] || 'Milieu',
        club: (j.clubsHistoriques || ['Légende'])[0] + ' (historique)',
        ligue: 'Légendes', nationalite: j.nationalite || '—', age: null,
        epoque: 'legende', periode: j.epoque, palmares: j.palmares,
        forceJeu: j.herosNational ? 84 : 90, cout: j.herosNational ? 65 : 75, herosNational: !!j.herosNational, imageAtlas: portraits[j.nom] != null ? portraits[j.nom] : null,
        imageV48: (global.EMOVIE_FOOT_PORTRAITS_V48 || {}).map ? global.EMOVIE_FOOT_PORTRAITS_V48.map[j.id] || null : null,
        indicesCourts: [j.nationalite || 'Nationalité non précisée', j.epoque || 'Légende'],
        socle5: LIGNES[j.poste] === 'Défense',
        socle3: ['Défense', 'Milieu', 'Gardiens'].indexOf(LIGNES[j.poste]) >= 0, _norm: norm(j.nom + ' ' + (j.clubsHistoriques || [''])[0] + ' ' + j.poste) });
    });
    return pool;
  }

  var THEMES_PAR_UNIVERS = {
    football: THEMES,
    anime: [
      { id: 'groupe', nom: 'Même œuvre', aide: 'Prime si tes personnages viennent de la même œuvre que ton premier choix.' },
      { id: 'categorie', nom: 'Même genre', aide: 'Prime si tes personnages partagent le genre de ton premier choix.' },
      { id: 'heros', nom: 'Que des héros', aide: 'Prime pour chaque personnage principal.' },
      { id: 'soutien', nom: 'Force du soutien', aide: 'Prime pour chaque personnage secondaire ou antagoniste.' },
    ],
    cinema: [
      { id: 'nationalite', nom: 'Même nationalité', aide: 'Prime si tes acteurs partagent la nationalité de ton premier choix.' },
      { id: 'poste', nom: 'Même poste de braquage', aide: 'Prime si tes acteurs partagent le poste de ton premier choix.' },
      { id: 'experience', nom: 'Expérience', aide: 'Prime pour chaque acteur né avant 1975 dans la base.' },
      { id: 'jeunesse', nom: 'Nouvelle génération', aide: 'Prime pour chaque acteur né en 1990 ou après dans la base.' },
    ],
  };
  function hashNom(nom) { var h = 0; for (var i = 0; i < nom.length; i++) h = (h * 31 + nom.charCodeAt(i)) >>> 0; return h; }
  function construirePoolAnime(pack) {
    if (!pack || !pack.questions) throw new Error('Base anime non chargée');
    var genres = {};
    (pack.questions.A002 || []).forEach(function (q) {
      var g = (q.indices || []).filter(function (i) { return i.indexOf('Genres :') === 0; })[0];
      if (g) genres[q.reponse] = g.replace('Genres : ', '').split(',')[0].trim();
    });
    var parNom = {}, imagesParNom = {};
    Object.keys(pack.questions || {}).forEach(function (code) {
      (pack.questions[code] || []).forEach(function (q) {
        if (q.image && typeof q.reponse === 'string') imagesParNom[q.reponse] = q.image; }); });
    function ajouter(nom, oeuvre, ligne, force) {
      if (!nom || parNom[nom]) { if (parNom[nom] && ligne) parNom[nom].ligne = ligne; return; }
      var f = force || 68 + hashNom(nom) % 18;
      parNom[nom] = { id: 'anime-' + norm(nom).replace(/ /g, '-'), label: nom,
        poste: ligne || 'personnage',
        posteLabel: ligne === 'principal' ? 'Personnage principal'
          : ligne === 'secondaire' ? 'Personnage secondaire'
          : ligne === 'antagoniste' ? 'Antagoniste' : 'Personnage',
        ligne: ligne || 'personnage', club: oeuvre || 'Anime du lot',
        ligue: genres[oeuvre] || 'Genre non précisé', nationalite: '—', age: null,
        epoque: 'actuel', forceJeu: Math.round(f), cout: Math.round(f * 1.1),
        image: imagesParNom[nom] || null, indicesCourts: [oeuvre || 'Anime', genres[oeuvre] || 'Genre non précisé'],
        socle5: ligne !== 'principal', socle3: ligne !== 'principal',
        _norm: norm(nom + ' ' + (oeuvre || '') + ' ' + (ligne || '')) };
    }
    (pack.questions.A091 || []).forEach(function (q) {
      (q.propositions || []).forEach(function (p) {
        ajouter(p.nom, p.anime, p.ligne, p.force * 10); });
    });
    (pack.questions.A003 || []).forEach(function (q) {
      var m = String(q.explication || '').match(/présent dans ([^.]+)/);
      ajouter(q.reponse, m ? m[1].replace(/ \(Wikidata.*$/, '') : null, 'antagoniste', 88);
    });
    (pack.questions.A046 || []).forEach(function (q) {
      var m = String(q.question || '').match(/personnages de (.+)\./);
      (q.reponse || []).forEach(function (nom) { ajouter(nom, m ? m[1] : null, null, null); });
    });
    var packImg = global.EMOVIE_ANIME_IMAGES_V48;
    return Object.keys(parNom).map(function (k) { var e = parNom[k];
      if (packImg && packImg.images) { var cle = norm(e.label) + '|' + norm(e.club);
        var chemin = (packImg.parNomOeuvre || {})[cle];
        if (!chemin) { var prefixe = norm(e.label) + '|';
          Object.keys(packImg.parNomOeuvre || {}).some(function (c) {
            if (c.indexOf(prefixe) === 0) { chemin = packImg.parNomOeuvre[c]; return true; } return false; }); }
        if (chemin && packImg.images[chemin]) e.imageSrc = packImg.images[chemin]; }
      return e; });
  }
  function construirePoolCinema(pack) {
    if (!pack || !pack.questions) throw new Error('Base cinéma non chargée');
    var infos = {};
    (pack.questions.C001 || []).forEach(function (q) {
      var nat = (q.indices || []).filter(function (i) { return i.indexOf('Nationalité :') === 0; })[0];
      var nai = (q.indices || []).filter(function (i) { return i.indexOf('Naissance :') === 0; })[0];
      infos[q.reponse] = { nationalite: nat ? nat.replace('Nationalité : ', '') : '—',
        naissance: nai ? Number(nai.replace('Naissance : ', '')) : null };
    });
    var parNom = {}, imagesParNom = {};
    Object.keys(pack.questions || {}).forEach(function (code) {
      (pack.questions[code] || []).forEach(function (q) {
        if (q.image && typeof q.reponse === 'string') imagesParNom[q.reponse] = q.image; }); });
    (pack.questions.C091 || []).forEach(function (q) {
      (q.elements || []).forEach(function (p) {
        if (!p.nom || parNom[p.nom]) return;
        var info = infos[p.nom] || {};
        parNom[p.nom] = { id: 'cinema-' + norm(p.nom).replace(/ /g, '-'), label: p.nom,
          poste: p.poste, posteLabel: 'Poste de braquage : ' + p.poste,
          ligne: p.poste, club: p.poste, ligue: info.nationalite || 'Nationalité non précisée',
          nationalite: info.nationalite || '—',
          age: info.naissance ? 2026 - info.naissance : null, naissance: info.naissance || null,
          epoque: 'actuel', forceJeu: Math.round(p.force), cout: Math.round(p.cout * 2),
          image: imagesParNom[p.nom] || null, indicesCourts: [p.poste, info.nationalite || 'Cinéma'],
          socle5: ['spécialiste', 'pilote', 'négociateur'].indexOf(p.poste) >= 0,
          socle3: ['spécialiste', 'pilote', 'négociateur'].indexOf(p.poste) >= 0,
          _norm: norm(p.nom + ' ' + p.poste + ' ' + (info.nationalite || '')) };
      });
    });
    var packImgC = global.EMOVIE_IMAGES_CINEMA_V48;
    return Object.keys(parNom).map(function (k) { var e = parNom[k];
      if (packImgC && packImgC.parNom && packImgC.parNom[e.label])
        e.imageSrc = packImgC.images[packImgC.parNom[e.label]];
      else if (pack && pack.images && pack.credits) Object.keys(pack.credits).some(function (c) {
        if (pack.credits[c].nom === e.label && pack.images[c]) { e.imageSrc = pack.images[c]; return true; }
        return false; });
      return e; });
  }
  function construirePoolUnivers(univers, sources) {
    sources = sources || {};
    if (univers === 'anime') return construirePoolAnime(sources.anime || global.EMOVIE_DATA_ANIME);
    if (univers === 'cinema') return construirePoolCinema(sources.cinema || global.EMOVIE_DATA_CINEMA);
    return construirePool(sources.football || global.QIDUEL_FOOT);
  }
  function liguesDisponibles(pool) {
    var vues = {}; pool.forEach(function (e) { if (e.ligue && e.ligue !== 'Légendes' && e.ligue.indexOf('non précisé') < 0) vues[e.ligue] = (vues[e.ligue] || 0) + 1; });
    /* ligue trop petite après purge v55 (ex. Belgique) : pas proposée, sinon partie impossible */
    return Object.keys(vues).filter(function (l) { return vues[l] >= 10; }).sort();
  }
  function estDefenseur(e) { return e.ligne === 'Défense'; }
  function aSocle(e) { return e.ligne === 'Défense' || e.ligne === 'Milieu' || e.ligne === 'Gardiens'; }

  function miseDepart(cfg) { return 0; } /* aucune mise préétablie : enchère libre */
  function normaliserConfig(opts) {
    opts = opts || {};
    var taille = opts.taille === 3 ? 3 : 5;
    var joueurs = (opts.joueurs || []).map(function (n) { return String(n).trim(); }).filter(Boolean);
    if (joueurs.length < 1 || joueurs.length > 2)
      throw new Error('Compose ton ' + (taille === 5 ? 'Five' : 'Trio') + ' : 1 ou 2 joueurs');
    var mode = MODES.some(function (m) { return m.id === opts.mode; }) ? opts.mode : 'encheres';
    var critere = CRITERES.some(function (c) { return c.id === opts.critere; }) ? opts.critere : 'niveau';
    if (critere === 'vote' && joueurs.length < 2)
      throw new Error('Le vote public demande 2 compositions : choisis 2 joueurs ou un autre critère');
    if (critere === 'duel' && joueurs.length < 2)
      throw new Error('Le duel direct demande 2 joueurs');
    var univers = ['football', 'anime', 'cinema'].indexOf(opts.univers) >= 0 ? opts.univers : 'football';
    return { taille: taille, joueurs: joueurs, mode: mode, critere: critere, univers: univers,
      ligue: opts.ligue || 'toutes',
      epoque: ['actifs', 'legendes', 'mixte'].indexOf(opts.epoque) >= 0 ? opts.epoque
        : (mode === 'encheres' || mode === 'choix-force') && univers === 'football' ? 'mixte' : 'actifs',
      defenseurMin: opts.defenseurMin != null ? !!opts.defenseurMin
        : !(mode === 'encheres' || mode === 'choix-force'),
      pasDoublonClub: !!opts.pasDoublonClub,
      devoilementForce: opts.devoilementForce === 'indices' ? 'indices' : 'devoile',
      theme: (THEMES_PAR_UNIVERS[univers] || THEMES).some(function (t) { return t.id === opts.theme; })
        ? opts.theme : (THEMES_PAR_UNIVERS[univers] || THEMES)[0].id,
      surenchere: opts.surenchere !== false && joueurs.length === 2 &&
        (mode === 'draft' || mode === 'budget'),
      budget: mode === 'encheres' ? clamp(Math.round(opts.budgetTotal || 500), 100, 5000)
        : mode === 'draft' ? (taille === 5 ? 560 : 340) : (taille === 5 ? 460 : 280) };
  }
  function poolFiltre(pool, cfg) {
    return pool.filter(function (e) {
      if (cfg.epoque === 'actifs' && e.epoque !== 'actuel') return false;
      if (cfg.epoque === 'legendes' && e.epoque !== 'legende') return false;
      if (cfg.ligue !== 'toutes' && e.ligue !== cfg.ligue) return false;
      return true;
    });
  }
  function verifierFaisable(pool, cfg) {
    var besoin = cfg.taille * cfg.joueurs.length;
    if (pool.length < besoin)
      throw new Error('Pas assez de joueurs dans ce pool (' + pool.length + ' pour ' + besoin +
        ' places) : élargis le championnat ou l’époque');
    if (cfg.defenseurMin) {
      var ok = pool.filter(function (e) { return cfg.taille === 5 ? e.socle5 : e.socle3; });
      if (ok.length < cfg.joueurs.length)
        throw new Error('Pas assez de ' + (cfg.taille === 5 ? 'défenseurs' : 'profils défensifs/milieux') +
          ' dans ce pool : élargis les contraintes');
    }
    if (cfg.pasDoublonClub) {
      var clubs = {}; pool.forEach(function (e) { clubs[e.club] = 1; });
      if (Object.keys(clubs).length < cfg.taille)
        throw new Error('Pas assez de clubs différents pour la contrainte sans doublon de club');
    }
    if (cfg.mode === 'budget' || cfg.surenchere) {
      var moinsChers = pool.slice().sort(function (a, b) { return a.cout - b.cout; })
        .slice(0, cfg.taille).reduce(function (s, e) { return s + e.cout; }, 0);
      if (moinsChers > cfg.budget)
        throw new Error('Budget impossible avec ce pool : élargis les contraintes');
    }
  }

  function creerPartie(opts) {
    var cfg = normaliserConfig(opts);
    var pool = poolFiltre(opts.pool || [], cfg).slice()
      .sort(function (a, b) { return b.forceJeu - a.forceJeu || a.label.localeCompare(b.label); });
    verifierFaisable(pool, cfg);
    var rng = rngSeed(opts.seed);
    var s = { config: cfg, pool: pool, rng: rng,
      compositions: cfg.joueurs.map(function () { return []; }),
      pris: {}, tour: 0, phase: 'jeu', candidats: [], verdict: null, notes: null,
      depenses: cfg.joueurs.map(function () { return 0; }), prixPayes: {}, contestation: null,
      jokers: cfg.joueurs.map(function () { return null; }),
      jokersEnchere: cfg.joueurs.map(function () { return 1; }) };
    if (cfg.mode === 'encheres' || cfg.mode === 'choix-force') {
      s.file = melanger(pool, rng); /* pool naturel : aucun équilibrage forcé */
      s.cibleIndex = 0; s.designation = 0; s.enchere = null; s.paire = null;
      preparerCible(s);
      return s;
    }
    var ordre = [];
    var toursParJoueur = cfg.taille;
    if (cfg.mode === 'joker') {
      var melange = melanger(pool, rng);
      cfg.joueurs.forEach(function (_, j) {
        var joker = melange.filter(function (e) { return s.pris[e.id] == null; })[0];
        s.jokers[j] = joker.id; s.pris[joker.id] = j; s.compositions[j].push(joker.id);
      });
      toursParJoueur = cfg.taille - 1;
    }
    for (var r = 0; r < toursParJoueur; r++) {
      if (cfg.joueurs.length === 1) ordre.push(0);
      else if (cfg.mode === 'draft' && r % 2 === 1) ordre.push(1, 0);
      else ordre.push(0, 1);
    }
    s.ordre = ordre;
    preparerTour(s);
    return s;
  }
  function parId(s, id) { return s.pool.filter(function (e) { return e.id === id; })[0] || null; }
  function composition(s, j) { return s.compositions[j].map(function (id) { return parId(s, id); }).filter(Boolean); }
  function joueurActuel(s) { return s.ordre[s.tour]; }
  function coutComposition(s, j) {
    if (s.config.surenchere || s.config.mode === 'budget' || s.config.mode === 'encheres')
      return s.depenses[j] || 0;
    return composition(s, j).reduce(function (t, e) { return t + e.cout; }, 0);
  }
  function budgetActif(s) { return s.config.mode === 'budget' || s.config.mode === 'encheres' || s.config.surenchere; }
  function raisonRefus(s, j, e, prix) {
    var cfg = s.config, comp = composition(s, j);
    if (!e) return 'Joueur introuvable dans le pool';
    if (s.pris[e.id] != null) return e.label + ' est déjà pris';
    if (comp.length >= cfg.taille) return 'Composition déjà complète';
    if (cfg.pasDoublonClub && comp.some(function (x) { return x.club === e.club; }))
      return 'Doublon de club interdit : ' + e.club + ' est déjà dans ta composition';
    var restantesApres = cfg.taille - comp.length - 1;
    if (cfg.defenseurMin) {
      var test = function (e) { return cfg.taille === 5 ? e.socle5 : e.socle3; };
      var deja = comp.some(test);
      if (!deja && !test(e) && restantesApres === 0)
        return 'Il te faut au moins un profil de socle : dernier slot réservé';
      /* Ne pas voler le dernier défenseur dont l’autre a encore besoin. */
      if (test(e) && deja) {
        var libres = s.pool.filter(function (x) { return test(x) && s.pris[x.id] == null && x.id !== e.id; }).length;
        var besoins = cfg.joueurs.filter(function (_, jj) {
          return jj !== j && !composition(s, jj).some(test) &&
            s.compositions[jj].length < cfg.taille; }).length;
        if (libres < besoins)
          return 'Profil de socle réservé : l’autre composition en a encore besoin';
      }
    }
    if (budgetActif(s)) {
      var cout = coutComposition(s, j) + (prix != null ? prix : e.cout);
      if (cout > cfg.budget) return 'Budget dépassé : ' + cout + ' / ' + cfg.budget + ' points de jeu';
      if (!s.parCout) s.parCout = s.pool.slice().sort(function (a, b) { return a.cout - b.cout; });
      var reserve = 0, trouves = 0;
      for (var i = 0; i < s.parCout.length && trouves < restantesApres; i++) {
        var x = s.parCout[i];
        if (s.pris[x.id] != null || x.id === e.id) continue;
        if (cfg.pasDoublonClub && comp.concat([e]).some(function (y) { return y.club === x.club; })) continue;
        reserve += s.config.mode === 'encheres' ? 0 : x.cout; trouves++;
      }
      if (trouves < restantesApres || cout + reserve > cfg.budget)
        return 'Ce choix te laisserait sans budget pour finir : garde de quoi compléter';
    }
    return null;
  }
  function choixPossibles(s, recherche) {
    var j = joueurActuel(s), q = norm(recherche || '');
    return s.pool.filter(function (e) { return s.pris[e.id] == null; })
      .filter(function (e) { return !q || (e._norm || norm(e.label)).indexOf(q) >= 0; })
      .map(function (e) { return { entite: e, refus: raisonRefus(s, j, e) }; });
  }
  function preparerTour(s) {
    s.candidats = [];
    if (s.phase !== 'jeu' || s.config.mode !== 'aveugle') return;
    var j = joueurActuel(s);
    var valides = s.pool.filter(function (e) { return !raisonRefus(s, j, e); });
    s.candidats = melanger(valides, s.rng).slice(0, 3).map(function (e) { return e.id; });
    if (!s.candidats.length) throw new Error('Aucun profil valide pour ce slot : recommence avec des contraintes plus larges');
  }
  function indicesAveugle(e) {
    return ['Profil : ' + e.posteLabel,
      e.nationalite && e.nationalite !== '—' ? 'Nationalité : ' + e.nationalite : 'Catégorie : ' + e.ligue,
      e.age ? 'Âge dans la base : ' + e.age + ' ans' : 'Époque : ' + (e.periode || 'base eMovie'),
      'Catégorie : ' + e.ligue];
  }
  function avancerTour(s) {
    while (s.tour < s.ordre.length &&
      s.compositions[s.ordre[s.tour]].length >= s.config.taille) s.tour++;
    if (s.compositions.every(function (c) { return c.length >= s.config.taille; }) ||
      s.tour >= s.ordre.length) terminer(s);
    else { s.phase = 'jeu'; preparerTour(s); }
  }
  function attribuer(s, j, id, prix) {
    s.compositions[j].push(id); s.pris[id] = j;
    s.depenses[j] += prix; s.prixPayes[id] = prix;
  }
  function choisir(s, j, id) {
    if (s.phase === 'surenchere') throw new Error('Surenchère en cours : surenchéris ou passe');
    if (s.phase !== 'jeu') throw new Error('La composition est terminée');
    if (joueurActuel(s) !== j) throw new Error('Ce n’est pas ton tour');
    if (s.config.mode === 'aveugle' && s.candidats.indexOf(id) < 0)
      throw new Error('Choisis un des trois profils cachés proposés');
    var e = parId(s, id), refus = raisonRefus(s, j, e);
    if (refus) throw new Error(refus);
    if (s.config.surenchere) {
      /* Joueur contesté : l’autre peut surenchérir ou laisser. */
      s.contestation = { id: id, prix: e.cout, meneur: j, repondant: 1 - j, proposeur: j };
      s.phase = 'surenchere';
      return s;
    }
    attribuer(s, j, id, e.cout); s.tour++;
    avancerTour(s);
    return s;
  }
  function raisonSurenchere(s, j, palier) {
    var c = s.contestation;
    if (!c) return 'Aucune surenchère en cours';
    if (c.repondant !== j) return 'Ce n’est pas à toi de répondre';
    if ([10, 25].indexOf(palier) < 0) return 'Palier invalide : +10 ou +25';
    return raisonRefus(s, j, parId(s, c.id), c.prix + palier);
  }
  function surencherir(s, j, palier) {
    if (s.phase !== 'surenchere') throw new Error('Aucune surenchère en cours');
    var refus = raisonSurenchere(s, j, palier);
    if (refus) throw new Error(refus);
    s.contestation.prix += palier;
    s.contestation.meneur = j;
    s.contestation.repondant = 1 - j;
    return s;
  }
  function passerSurenchere(s, j) {
    if (s.phase !== 'surenchere') throw new Error('Aucune surenchère en cours');
    var c = s.contestation;
    if (c.repondant !== j) throw new Error('Ce n’est pas à toi de répondre');
    var gagnant = c.meneur;
    attribuer(s, gagnant, c.id, c.prix);
    s.contestation = null;
    /* Si le proposeur gagne, le tour avance. Si le contestataire gagne,
       le perdant choisit un autre joueur sur le même slot. */
    if (gagnant === c.proposeur) s.tour++;
    avancerTour(s);
    return s;
  }

  /* ---------- Enchères visibles / Choix forcé ---------- */
  function compositionsPleines(s) {
    return s.compositions.every(function (c) { return c.length >= s.config.taille; });
  }
  function preparerCible(s) {
    s.enchere = null; s.paire = null;
    if (compositionsPleines(s)) { terminer(s); return s; }
    while (s.cibleIndex < s.file.length && s.pris[s.file[s.cibleIndex].id] != null) s.cibleIndex++;
    if (s.cibleIndex >= s.file.length) throw new Error('Pool épuisé avant compositions complètes');
    var designe = s.config.joueurs.length === 1 ? 0 : s.designation % 2;
    if (s.compositions[designe].length >= s.config.taille) designe = 1 - designe;
    if (s.config.mode === 'choix-force') {
      var a = s.file[s.cibleIndex], b = null, i = s.cibleIndex + 1;
      while (i < s.file.length && s.pris[s.file[i].id] != null) i++;
      if (i >= s.file.length) throw new Error('Pool épuisé avant compositions complètes');
      b = s.file[i];
      s.paire = { premier: a.id, mystere: b.id, designe: designe, devoilement: s.config.devoilementForce };
      s.phase = 'choix-force';
    } else {
      var e = s.file[s.cibleIndex];
      s.enchere = { id: e.id, prix: null, meneur: null, repondant: designe,
        proposeur: designe, depart: 0 };
      s.phase = 'enchere';
    }
    return s;
  }
  function cibleSuivante(s) {
    s.cibleIndex++;
    s.designation++;
    return preparerCible(s);
  }
  function prixMaxEnchere(s, j) {
    if (s.compositions[j].length >= s.config.taille) return null;
    return s.config.budget - s.depenses[j];
  }
  function prixMinEnchere(s, j) {
    if (s.config.joueurs.length === 1) return 0;
    /* Prix négatif = l'adversaire paie le meneur pour qu'il prenne le
       joueur. Borné par le budget restant de l'adversaire. */
    return -(s.config.budget - s.depenses[1 - j]);
  }
  function raisonPrix(s, j, prix) {
    if (!s.enchere) return 'Aucune enchère en cours';
    if (s.enchere.repondant !== j) return 'Ce n’est pas à toi de répondre';
    if (!isFinite(prix) || Math.round(prix) !== prix) return 'Prix invalide : nombre entier de M€';
    if (s.compositions[j].length >= s.config.taille) return 'Composition déjà complète : accepte ou joue ton joker';
    if (s.enchere.prix != null && prix <= s.enchere.prix)
      return 'Surenchère minimum : ' + (s.enchere.prix + 1) + ' M€';
    if (prix < prixMinEnchere(s, j))
      return s.config.joueurs.length === 1 ? 'En solo, le prix minimum est 0 M€'
        : 'Compensation maximum : ' + (-prixMinEnchere(s, j)) + ' M€ (budget restant adverse)';
    if (prix > prixMaxEnchere(s, j))
      return 'Budget restant : maximum ' + prixMaxEnchere(s, j) + ' M€ sur ce nom';
    return null;
  }
  function proposerPrix(s, j, prix) {
    if (s.phase !== 'enchere') throw new Error('Aucune enchère en cours');
    prix = Number(prix);
    var refus = raisonPrix(s, j, prix);
    if (refus) throw new Error(refus);
    s.enchere.prix = prix; s.enchere.meneur = j;
    s.enchere.repondant = s.config.joueurs.length === 1 ? j : 1 - j;
    if (s.config.joueurs.length === 1) {
      attribuer(s, j, s.enchere.id, prix);
      s.vente = { id: s.enchere.id, gagnant: j, prix: prix };
      s.phase = 'vente'; return s;
    }
    return s;
  }
  function accepterEnchere(s, j) {
    if (s.phase !== 'enchere') throw new Error('Aucune enchère en cours');
    var c = s.enchere;
    if (c.repondant !== j) throw new Error('Ce n’est pas à toi de répondre');
    if (c.prix == null)
      throw new Error('On ne passe pas un joueur : propose un prix (0, positif ou négatif) ou joue ton joker');
    attribuer(s, c.meneur, c.id, c.prix);
    if (c.prix < 0) s.depenses[j] += -c.prix; /* tu paies le meneur pour prendre le joueur pété */
    s.vente = { id: c.id, gagnant: c.meneur, prix: c.prix, accepteur: j };
    s.phase = 'vente'; return s;
  }
  function utiliserJokerEnchere(s, j) {
    if (s.phase !== 'enchere') throw new Error('Aucune enchère en cours');
    var c = s.enchere;
    if (c.repondant !== j) throw new Error('Ce n’est pas à toi de répondre');
    if (!s.jokersEnchere[j]) throw new Error('Joker déjà utilisé');
    s.jokersEnchere[j]--;
    s.pris[c.id] = -1;
    s.vente = { id: c.id, gagnant: null, prix: null, jokerPar: j };
    s.phase = 'vente'; return s;
  }
  function passerEnchere(s, j) {
    throw new Error('On ne passe pas un joueur : surenchéris, accepte l’offre ou joue ton joker');
  }
  function continuerVente(s) {
    if (s.phase !== 'vente') throw new Error('Aucune vente en cours');
    s.vente = null;
    return cibleSuivante(s);
  }
  function choisirForce(s, j, choix) {
    if (s.phase !== 'choix-force' || !s.paire) throw new Error('Aucun choix forcé en cours');
    if (s.paire.designe !== j) throw new Error('Ce n’est pas à toi de choisir');
    if (choix !== 'premier' && choix !== 'mystere') throw new Error('Choisis le premier ou le mystère');
    var id = choix === 'premier' ? s.paire.premier : s.paire.mystere;
    var autre = choix === 'premier' ? s.paire.mystere : s.paire.premier;
    attribuer(s, j, id, 0);
    if (s.config.joueurs.length === 2) attribuer(s, 1 - j, autre, 0);
    else s.pris[autre] = -1;
    s.revelation = { premier: s.paire.premier, mystere: s.paire.mystere,
      designe: j, choix: choix };
    s.paire = null;
    s.phase = 'revelation-force';
    return s;
  }
  function continuerForce(s) {
    if (s.phase !== 'revelation-force') throw new Error('Aucune révélation en cours');
    s.revelation = null;
    s.cibleIndex += 2; s.designation++;
    return preparerCible(s);
  }

  function noter(comp, cfg) {
    var lignes = {}; comp.forEach(function (e) { lignes[e.ligne] = 1; });
    var nbLignes = Object.keys(lignes).length;
    var coherence = clamp(Math.round(nbLignes / Math.min(cfg.taille, 4) * 6 +
      (comp.some(function (e) { return cfg.taille === 5 ? e.socle5 : e.socle3; }) ? 2 : 0) +
      (nbLignes >= 3 ? 1 : 0) + (nbLignes >= 2 ? 1 : 0)), 0, 10);
    var force = comp.reduce(function (t, e) { return t + e.forceJeu; }, 0);
    var niveau = clamp(Math.round(force / comp.length / 10), 0, 10);
    var cout = comp.reduce(function (t, e) { return t + e.cout; }, 0);
    var troisieme, prime = 0;
    if (cfg.mode === 'theme') {
      var ref = comp[0];
      comp.forEach(function (e) {
        var ok = cfg.theme === 'ligue' || cfg.theme === 'categorie' ? e.ligue === ref.ligue
          : cfg.theme === 'groupe' || cfg.theme === 'poste' ? e.club === ref.club
          : cfg.theme === 'nationalite' ? e.nationalite === ref.nationalite && e.nationalite !== '—'
          : cfg.theme === 'heros' ? e.ligne === 'principal'
          : cfg.theme === 'soutien' ? e.ligne !== 'principal'
          : cfg.theme === 'jeunesse' ? (cfg.univers === 'cinema'
              ? (e.naissance != null && e.naissance >= 1990) : (e.age != null && e.age <= 23))
          : cfg.univers === 'cinema' ? (e.naissance != null && e.naissance < 1975)
          : (e.epoque === 'legende' || (e.age != null && e.age >= 30));
        if (ok) prime++;
      });
      troisieme = clamp(Math.round(prime / comp.length * 10), 0, 10);
    } else if (cfg.mode === 'budget') {
      troisieme = cout <= cfg.budget ? clamp(Math.round(6 + 4 * cout / cfg.budget), 0, 10) : 0;
    } else if (cfg.mode === 'joker') {
      var joker = comp[0];
      var liens = comp.slice(1).filter(function (e) {
        return e.club === joker.club || e.ligue === joker.ligue || e.nationalite === joker.nationalite;
      }).length;
      troisieme = clamp(5 + liens * 2, 0, 10);
    } else {
      var clubs = {}; comp.forEach(function (e) { clubs[e.club] = 1; });
      troisieme = clamp(Math.round(Object.keys(clubs).length / comp.length * 10), 0, 10);
    }
    return { coherence: coherence, niveau: niveau, troisieme: troisieme,
      total: coherence + niveau + troisieme, force: force, cout: cout, prime: prime };
  }
  function terminer(s) {
    s.notes = s.config.joueurs.map(function (_, j) {
      var n = noter(composition(s, j), s.config);
      if (budgetActif(s)) { n.cout = s.depenses[j];
        if (s.config.mode === 'budget' || s.config.mode === 'encheres' || s.config.surenchere)
          n.troisieme = n.cout <= s.config.budget
            ? clamp(Math.round(6 + 4 * n.cout / s.config.budget), 0, 10) : 0;
        n.total = n.coherence + n.niveau + n.troisieme; }
      return n; });
    if (s.config.critere === 'vote' && s.config.joueurs.length === 2) {
      s.phase = 'vote'; return s;
    }
    s.phase = 'fini'; s.verdict = verdict(s); return s;
  }
  function comparer(s, cle) {
    var a = s.notes[0][cle], b = s.notes[1][cle];
    return a === b ? null : (a > b ? 0 : 1);
  }
  function verdict(s) {
    var cfg = s.config;
    if (cfg.joueurs.length === 1) {
      var t = s.notes[0].total;
      return { gagnant: 0, texte: t >= 24 ? 'Composition de patron : équilibrée, forte, propre.'
        : t >= 18 ? 'Composition solide, avec une faille assumée.'
        : 'Composition bancale : le débat va être rude, et c’est le jeu.' };
    }
    var g = null, pourquoi = '';
    if (cfg.critere === 'coherence') {
      g = comparer(s, 'coherence'); pourquoi = 'cohérence tactique';
      if (g == null) { g = comparer(s, 'total'); pourquoi = 'note totale après égalité de cohérence'; }
    } else if (cfg.critere === 'niveau') {
      g = comparer(s, 'force'); pourquoi = 'niveau brut (valeurs de jeu)';
      if (g == null) { g = comparer(s, 'total'); pourquoi = 'note totale après égalité de niveau'; }
    } else if (cfg.critere === 'duel') {
      var c0 = composition(s, 0), c1 = composition(s, 1), v0 = 0, v1 = 0;
      c0.forEach(function (e, i) { if (e.forceJeu > c1[i].forceJeu) v0++;
        else if (e.forceJeu < c1[i].forceJeu) v1++; });
      s.duel = { victoires: [v0, v1] };
      g = v0 === v1 ? comparer(s, 'total') : (v0 > v1 ? 0 : 1);
      pourquoi = 'duel direct slot par slot (' + v0 + '–' + v1 + ')' +
        (v0 === v1 ? ', départagé à la note totale' : '');
    }
    if (g == null) return { gagnant: null, texte: 'Égalité parfaite au critère choisi. Revanche obligatoire.' };
    return { gagnant: g, texte: cfg.joueurs[g] + ' gagne au critère : ' + pourquoi + '.' };
  }
  function voter(s, j) {
    if (s.phase !== 'vote') throw new Error('Aucun vote en cours');
    if (j !== 0 && j !== 1) throw new Error('Vote invalide');
    s.phase = 'fini';
    s.verdict = { gagnant: j, texte: s.config.joueurs[j] +
      ' gagne au vote public. La grille reste affichée : le public tranche, les chiffres parlent.' };
    return s;
  }
  function exemples(pool, univers) {
    if (univers === 'anime' || univers === 'cinema') {
      var parGroupe = {};
      pool.forEach(function (e) { (parGroupe[e.club] = parGroupe[e.club] || []).push(e); });
      var groupe = Object.keys(parGroupe).sort(function (a, b) {
        return parGroupe[b].length - parGroupe[a].length; })[0];
      var synergie = (parGroupe[groupe] || []).slice(0, 5);
      var stars = pool.slice().sort(function (a, b) { return b.forceJeu - a.forceJeu; }).slice(0, 5);
      return [
        { titre: univers === 'anime' ? 'Synergie collective, même œuvre' : 'Casting équilibré, postes variés',
          joueurs: univers === 'anime' ? synergie
            : ['cerveau', 'bras droit', 'spécialiste', 'pilote', 'négociateur'].map(function (poste) {
                return pool.filter(function (e) { return e.ligne === poste; })
                  .sort(function (a, b) { return b.forceJeu - a.forceJeu; })[0]; }).filter(Boolean),
          faille: univers === 'anime'
            ? 'Faille : même œuvre partout, donc interdite si « sans doublon d’œuvre » est activé, et débat sur le manque de variété.'
            : 'Faille : équilibre propre, mais aucun poste doublé pour couvrir une absence, et niveau brut inférieur aux stars.' },
        { titre: 'Empilement de stars', joueurs: stars,
          faille: 'Faille : niveau brut énorme en valeurs de jeu, mais budget qui explose en Budget-Cap et cohérence à prouver.' },
      ];
    }
    function trouver(nom) { return pool.filter(function (e) { return e.label === nom; })[0] || null; }
    var synergieF = ['Jurriën Timber', 'Declan Rice', 'Martin Ødegaard', 'Bukayo Saka', 'Gabriel Martinelli']
      .map(trouver).filter(Boolean);
    var starsF = ['Virgil van Dijk', 'Jude Bellingham', 'Lamine Yamal', 'Kylian Mbappé', 'Erling Haaland']
      .map(trouver).filter(Boolean);
    return [
      { titre: 'Synergie collective', joueurs: synergieF,
        faille: 'Faille : même club partout, donc interdite si « sans doublon de club » est activé, et aucun avant-centre pur dans ce Five.' },
      { titre: 'Empilement de stars', joueurs: starsF,
        faille: 'Faille : niveau brut énorme en valeurs de jeu, mais deux finisseurs axiaux à faire coexister et un budget qui explose en Budget-Cap.' },
    ];
  }
  function guide(taille, univers) {
    var nom = taille === 5 ? 'Five' : 'Trio';
    return {
      titre: 'Compose ton ' + nom + ' — règles exactes',
      lignes: [
        'Enchères visibles : un nom et son portrait apparaissent. Aucune mise préétablie : le désigné propose le prix qu’il veut en M€, dès 0, 1, 2… ou même négatif. Prix positif = je paie pour le prendre. Prix négatif = tu me paies pour que je le prenne (joueur pété). L’autre surenchérit toujours plus haut, ou accepte l’offre : le meneur prend le joueur au prix signé. On ne passe jamais un joueur ; chacun a 1 joker pour écarter un nom. Bluff et surenchère tactique autorisés, dans la limite des budgets restants.',
        'Choix forcé : deux noms A et B, avec un ou deux indices courts vérifiés. Le joueur cité choisit, l’adversaire reçoit automatiquement l’autre. Le joueur cité alterne.',
        'Pool naturel : les noms sortent mélangés sans équilibrage forcé. Une partie peut enchaîner plusieurs légendes ou plusieurs profils faibles.',
        univers === 'anime' ? 'Pool : personnages anime de la base eMovie vérifiée, avec œuvre, rôle et genre quand la base les donne.'
          : univers === 'cinema' ? 'Pool : acteurs et actrices de la base cinéma eMovie, avec poste de braquage de jeu, nationalité et naissance quand la base les donne.'
          : 'Pool : joueurs de la base football eMovie. Actifs = effectifs actuels ; Légendes = les 150 légendes et héros nationaux ; Mixte = les deux. Un championnat choisi ne garde que les actifs de ce championnat.',
        'Tours : 1 joueur compose seul ; à 2, on alterne un slot chacun. En Duel draft croisé, ordre serpent J1, J2, J2, J1… pour compenser le premier choix.',
        'Doublons : un même joueur ne peut jamais apparaître deux fois dans la partie. « Sans doublon de club » interdit en plus deux joueurs du même club dans une même composition (club historique pour une légende).',
        univers === 'anime' ? 'Socle : au moins un personnage secondaire, antagoniste ou de soutien si la contrainte est activée. Pas que des héros.'
          : univers === 'cinema' ? 'Socle : au moins un spécialiste, pilote ou négociateur si la contrainte est activée. Pas que des cerveaux.'
          : taille === 5 ? 'Socle : au moins un défenseur (DG, DC ou DD) par Five si la contrainte est activée. Le dernier slot se verrouille pour lui si besoin.'
          : 'Socle : au moins un profil défensif ou milieu par Trio si la contrainte est activée. Le dernier slot se verrouille pour lui si besoin.',
        'À l’aveugle : trois profils cachés par slot, indices poste, nationalité, âge ou époque, championnat — jamais le nom ni le club avant le choix.',
        'Budget-Cap : plafond ' + (taille === 5 ? '460' : '280') + ' points de jeu. Coûts et forces sont des valeurs de jeu eMovie, pas des prix ni des notes officielles. Un choix qui empêcherait de finir est refusé.',
        'Surenchère (2 joueurs, Duel draft croisé et Budget-Cap, si activée) : chaque joueur choisi est contesté. L’autre surenchérit par paliers de +10 ou +25 points de jeu, ou passe et laisse. Le gagnant paie le prix final et prend le joueur ; le perdant choisit un autre joueur. Budget draft : ' + (taille === 5 ? '560' : '340') + ' points de jeu. Jamais de budget négatif : une surenchère qui empêcherait de finir ta composition est refusée. En solo, pas de surenchère.',
        'Thème-Prime : chaque joueur respectant le thème augmente la troisième note de la grille.',
        'Joker imposé : un joueur différent est imposé à chaque composition et compte dans les ' + taille + ' places.',
        'Fin : compositions complètes, grille 3 critères /10 (cohérence tactique, niveau brut, thème/budget/diversité selon le mode), puis verdict au critère choisi avant la partie. Égalité au critère : note totale, sinon égalité parfaite annoncée.',
        'Vote public : à 2 joueurs, le groupe autour du téléphone touche la composition gagnante. La grille reste affichée, sans complaisance.',
      ],
    };
  }
  function actionAuto(s) {
    if (s.phase === 'enchere') return s.enchere.prix == null
      ? { prix: 0, joueur: s.enchere.repondant }
      : { accepterEnchere: true, joueur: s.enchere.repondant };
    if (s.phase === 'choix-force') return { choixForce: 'premier', joueur: s.paire.designe };
    if (s.phase === 'revelation-force') return { continuerForce: true };
    if (s.phase === 'vente') return { continuerVente: true };
    if (s.phase === 'vote') return { vote: 0 };
    if (s.phase === 'surenchere') return { passer: true, joueur: s.contestation.repondant };
    var j = joueurActuel(s);
    if (s.config.mode === 'aveugle') return { choix: s.candidats[0] };
    var possibles = choixPossibles(s, '').filter(function (x) { return !x.refus; });
    /* Choix auto prudent : le moins cher valide en budget, sinon le plus fort. */
    possibles.sort(function (a, b) { return budgetActif(s)
      ? a.entite.cout - b.entite.cout : b.entite.forceJeu - a.entite.forceJeu; });
    return { choix: possibles[0].entite.id, joueur: j };
  }


  /* ---------- Rapproche du Zéro ---------- */
  function questionsZero(univers, sources) {
    sources = sources || {};
    var out = [];
    function ajouter(liste, question, valeur, unite, explication, image, label) {
      if (!isFinite(valeur)) return;
      liste.push({ id: 'zero-' + univers + '-' + liste.length, question: texteJoueur(question),
        valeur: Number(valeur), unite: unite || '', explication: texteJoueur(explication || ''),
        image: image || null, label: label || '' });
    }
    if (univers === 'football') {
      var extra = sources.footExtra || global.EMOVIE_DATA_FOOT_EXTRA;
      var F = sources.football || global.QIDUEL_FOOT;
      if (extra && extra.questions) {
        (extra.questions.F021 || []).forEach(function (q) {
          ajouter(out, q.question, q.valeur, 'buts', q.explication); });
        (extra.questions.F025 || []).forEach(function (q) {
          ajouter(out, q.question, q.valeur, 'sélections', q.explication); });
      }
      ((F && F.CLUBS) || []).forEach(function (c) {
        if (c.palmares) ajouter(out,
          'Combien de titres de champion compte ' + c.nom + ' ?',
          c.palmares.championnats, 'titres', c.nom + ' : ' + c.palmares.championnats + ' titre(s) de champion.', null, c.nom);
      });
      return out;
    }
    var pack = univers === 'anime' ? (sources.anime || global.EMOVIE_DATA_ANIME)
      : (sources.cinema || global.EMOVIE_DATA_CINEMA);
    if (!pack || !pack.questions) throw new Error('Base ' + univers + ' non chargée');
    var codes = univers === 'anime' ? ['A021', 'A024', 'A022'] : ['C024', 'C025', 'C021', 'C022'];
    codes.forEach(function (code) {
      (pack.questions[code] || []).forEach(function (q) {
        ajouter(out, q.question, q.valeur, q.unite, q.explication, q.image); });
    });
    return out;
  }
  /* IA honnête : réponse générée autour du vrai nombre avec un écart
     aléatoire (0 à ~40 % de la valeur, plus un petit bruit absolu pour
     les petits nombres), étiquetée IA partout. Ce n’est pas un faux
     joueur et elle ne « sait » rien d’autre que ce tirage. */
  function reponseIAZero(valeur, rng) {
    valeur = Number(valeur) || 0;
    rng = rng || Math.random;
    var ecart = valeur * rng() * 0.4 + Math.max(1, valeur * 0.05) * rng();
    var signe = rng() < 0.5 ? -1 : 1;
    return Math.max(0, Math.round(valeur + signe * ecart));
  }
  function creerPartieZero(opts) {
    opts = opts || {};
    /* Modes : 'duel' (2 joueurs, réponses secrètes simultanées sur la
       même question), 'ia' (solo contre l’IA étiquetée), 'solo'
       (ancien 1 joueur seul, gardé pour compatibilité). */
    var mode = opts.mode === 'ia' || opts.ia ? 'ia'
      : opts.mode === 'solo' ? 'solo' : 'duel';
    var joueurs = (opts.joueurs || []).map(function (n) { return String(n).trim(); }).filter(Boolean);
    if (mode === 'ia') joueurs = [joueurs[0] || 'Joueur 1', 'IA 🤖'];
    if (joueurs.length < 1 || joueurs.length > 2) throw new Error('Rapproche du Zéro : 1 ou 2 joueurs');
    if (mode === 'duel' && joueurs.length !== 2 && opts.mode === 'duel')
      throw new Error('Rapproche du Zéro duel : 2 joueurs');
    var tours = clamp(Math.round(opts.tours || opts.manches || 3), 1, 10);
    var questions = melanger(opts.questions || [], rngSeed(opts.seed)).slice(0, tours);
    if (questions.length < tours) throw new Error('Pas assez de nombres vérifiés pour ' + tours + ' tours');
    return { joueurs: joueurs, univers: opts.univers || 'football', tours: tours,
      manches: tours, mode: mode, ia: mode === 'ia' ? 1 : null,
      questions: questions, tour: 0, repondant: 0, reponses: [],
      scores: joueurs.map(function () { return 0; }),
      points: joueurs.map(function () { return 0; }),
      phase: 'reponse', dernier: null, verdict: null,
      _rngIa: rngSeed(opts.seed != null ? String(opts.seed) + '-ia'
        : Date.now() + '-ia') };
  }
  function repondreZero(s, j, valeur) {
    if (s.phase !== 'reponse') throw new Error('Révélation en cours');
    if (s.repondant !== j) throw new Error('Ce n’est pas à toi de répondre');
    valeur = Number(valeur);
    if (!isFinite(valeur) || valeur < 0) throw new Error('Entre un nombre positif');
    s.reponses[j] = valeur;
    if (j + 1 < s.joueurs.length) {
      s.repondant = j + 1;
      /* Solo contre IA : l’IA répond tout de suite, en secret, puis
         révélation immédiate (rythme rapide, pas d’écran d’attente). */
      if (s.ia != null && s.repondant === s.ia)
        return repondreZero(s, s.ia,
          reponseIAZero(s.questions[s.tour].valeur, s._rngIa));
      return s;
    }
    var q = s.questions[s.tour];
    var ecarts = s.reponses.map(function (r) { return Math.abs(r - q.valeur); });
    ecarts.forEach(function (e, i) { s.scores[i] += e; });
    /* Point de manche : le plus proche marque 1 point ; égalité
       d’écart = 1 point chacun (règle unique, local comme en ligne
       où le serveur renvoie points_manche). */
    var meilleur = Math.min.apply(null, ecarts);
    var pointsManche = ecarts.map(function (e) {
      return s.joueurs.length > 1 && e === meilleur ? 1 : 0; });
    pointsManche.forEach(function (p, i) { s.points[i] += p; });
    var gagnants = pointsManche.map(function (p, i) { return p ? i : -1; })
      .filter(function (i) { return i >= 0; });
    s.dernier = { question: q, reponses: s.reponses.slice(), ecarts: ecarts,
      points: pointsManche.slice(), pointManche: pointsManche.slice(),
      pointsManche: pointsManche.slice(), gagnants: gagnants,
      egalite: gagnants.length > 1 };
    s.phase = 'reveal';
    return s;
  }
  function tourSuivantZero(s) {
    if (s.phase !== 'reveal') throw new Error('Réponds d’abord');
    s.tour++; s.repondant = 0; s.reponses = [];
    if (s.tour >= s.tours) {
      s.phase = 'fini';
      /* Verdict : d’abord les points de manche, l’écart total départage
         à égalité de points. Les deux compteurs restent affichés. */
      if (s.joueurs.length === 1) s.verdict = { gagnant: 0,
        texte: s.joueurs[0] + ' termine à ' + s.scores[0] + ' d’écart total. Plus c’est proche de zéro, mieux c’est.' };
      else if (s.points[0] === s.points[1] && s.scores[0] === s.scores[1])
        s.verdict = { gagnant: null,
          texte: 'Égalité parfaite : ' + s.points[0] + ' point(s) et ' +
            s.scores[0] + ' d’écart total chacun. Revanche obligatoire.' };
      else { var g = s.points[0] !== s.points[1]
            ? (s.points[0] > s.points[1] ? 0 : 1)
            : (s.scores[0] < s.scores[1] ? 0 : 1);
        s.verdict = { gagnant: g, texte: s.joueurs[g] + ' gagne : ' +
          s.points[g] + ' point(s) contre ' + s.points[1 - g] +
          ', écart total ' + s.scores[g] + ' contre ' + s.scores[1 - g] + '.' }; }
    } else s.phase = 'reponse';
    return s;
  }

  var api = { MODES: MODES, CRITERES: CRITERES, THEMES: THEMES,
    construirePool: construirePool,
    construirePoolUnivers: construirePoolUnivers, THEMES_PAR_UNIVERS: THEMES_PAR_UNIVERS, liguesDisponibles: liguesDisponibles,
    creerPartie: creerPartie, choixPossibles: choixPossibles, choisir: choisir,
    voter: voter, surencherir: surencherir, proposerPrix: proposerPrix,
    passerEnchere: passerEnchere, accepterEnchere: accepterEnchere,
    utiliserJokerEnchere: utiliserJokerEnchere, raisonPrix: raisonPrix,
    prixMaxEnchere: prixMaxEnchere, prixMinEnchere: prixMinEnchere,
    choisirForce: choisirForce, continuerForce: continuerForce, continuerVente: continuerVente, miseDepart: miseDepart,
    passerSurenchere: passerSurenchere, raisonSurenchere: raisonSurenchere, noter: noter, composition: composition, joueurActuel: joueurActuel,
    coutComposition: coutComposition, indicesAveugle: indicesAveugle,
    exemples: exemples, guide: guide, actionAuto: actionAuto, parId: parId,
    questionsZero: questionsZero, creerPartieZero: creerPartieZero,
    repondreZero: repondreZero, tourSuivantZero: tourSuivantZero,
    reponseIAZero: reponseIAZero };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.EMOVIE_COMPOSE = api;
})(typeof window !== 'undefined' ? window : globalThis);

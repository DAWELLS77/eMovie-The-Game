'use strict';
/* eMovie — Compose ton Five / Compose ton Trio.
   Un seul moteur configurable, deux entrées joueur. Données : base
   football vérifiée existante (football.js). Force et coût sont des
   valeurs de jeu eMovie étiquetées, jamais des notes officielles ni
   des valeurs marchandes. Aucune statistique inventée. */
(function (global) {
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
    var pool = F.JOUEURS.filter(function (j) { return j.nom && j.club && clubs[j.club]; }).map(function (j) {
      var club = clubs[j.club];
      var force = clamp(Math.round((club.force || 3) * 13 +
        (j.age >= 24 && j.age <= 30 ? 18 : 8) + ((j.numero || 0) % 7)), 35, 99);
      var ligueId = String(j.championnat || '').replace(/^ligue-/, '');
      return { id: j.id, label: j.nom, poste: j.poste, posteLabel: j.posteLabel || j.poste,
        ligne: LIGNES[j.poste] || 'Milieu', club: club.nom, ligue: LIGUES[ligueId] || club.pays || '—',
        nationalite: j.nationalite || '—', age: j.age || null, epoque: 'actuel',
        forceJeu: force, cout: Math.round(force * 1.2), _norm: norm(j.nom + ' ' + club.nom + ' ' + (j.posteLabel || j.poste)) };
    });
    (F.LEGENDES || []).forEach(function (j) {
      pool.push({ id: j.id, label: j.nom, poste: j.poste,
        posteLabel: (F.POSTES || []).filter(function (p) { return p.code === j.poste; })
          .map(function (p) { return p.label; })[0] || j.poste,
        ligne: LIGNES[j.poste] || 'Milieu',
        club: (j.clubsHistoriques || ['Légende'])[0] + ' (historique)',
        ligue: 'Légendes', nationalite: j.nationalite || '—', age: null,
        epoque: 'legende', periode: j.epoque, palmares: j.palmares,
        forceJeu: 90, cout: 75, _norm: norm(j.nom + ' ' + (j.clubsHistoriques || [''])[0] + ' ' + j.poste) });
    });
    return pool;
  }
  function liguesDisponibles(pool) {
    var vues = {}; pool.forEach(function (e) { if (e.epoque === 'actuel') vues[e.ligue] = 1; });
    return Object.keys(vues).sort();
  }
  function estDefenseur(e) { return e.ligne === 'Défense'; }
  function aSocle(e) { return e.ligne === 'Défense' || e.ligne === 'Milieu' || e.ligne === 'Gardiens'; }

  function normaliserConfig(opts) {
    opts = opts || {};
    var taille = opts.taille === 3 ? 3 : 5;
    var joueurs = (opts.joueurs || []).map(function (n) { return String(n).trim(); }).filter(Boolean);
    if (joueurs.length < 1 || joueurs.length > 2)
      throw new Error('Compose ton ' + (taille === 5 ? 'Five' : 'Trio') + ' : 1 ou 2 joueurs');
    var mode = MODES.some(function (m) { return m.id === opts.mode; }) ? opts.mode : 'aveugle';
    var critere = CRITERES.some(function (c) { return c.id === opts.critere; }) ? opts.critere : 'coherence';
    if (critere === 'vote' && joueurs.length < 2)
      throw new Error('Le vote public demande 2 compositions : choisis 2 joueurs ou un autre critère');
    if (critere === 'duel' && joueurs.length < 2)
      throw new Error('Le duel direct demande 2 joueurs');
    return { taille: taille, joueurs: joueurs, mode: mode, critere: critere,
      ligue: opts.ligue || 'toutes',
      epoque: ['actifs', 'legendes', 'mixte'].indexOf(opts.epoque) >= 0 ? opts.epoque : 'actifs',
      defenseurMin: opts.defenseurMin !== false,
      pasDoublonClub: !!opts.pasDoublonClub,
      theme: THEMES.some(function (t) { return t.id === opts.theme; }) ? opts.theme : 'ligue',
      surenchere: opts.surenchere !== false && joueurs.length === 2 &&
        (mode === 'draft' || mode === 'budget'),
      budget: mode === 'draft' ? (taille === 5 ? 560 : 340) : (taille === 5 ? 460 : 280) };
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
      var ok = cfg.taille === 5 ? pool.filter(estDefenseur) : pool.filter(aSocle);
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
      jokers: cfg.joueurs.map(function () { return null; }) };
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
    if (s.config.surenchere || s.config.mode === 'budget')
      return s.depenses[j] || 0;
    return composition(s, j).reduce(function (t, e) { return t + e.cout; }, 0);
  }
  function budgetActif(s) { return s.config.mode === 'budget' || s.config.surenchere; }
  function raisonRefus(s, j, e, prix) {
    var cfg = s.config, comp = composition(s, j);
    if (!e) return 'Joueur introuvable dans le pool';
    if (s.pris[e.id] != null) return e.label + ' est déjà pris';
    if (comp.length >= cfg.taille) return 'Composition déjà complète';
    if (cfg.pasDoublonClub && comp.some(function (x) { return x.club === e.club; }))
      return 'Doublon de club interdit : ' + e.club + ' est déjà dans ta composition';
    var restantesApres = cfg.taille - comp.length - 1;
    if (cfg.defenseurMin) {
      var test = cfg.taille === 5 ? estDefenseur : aSocle;
      var deja = comp.some(test);
      if (!deja && !test(e) && restantesApres === 0)
        return cfg.taille === 5 ? 'Il te faut au moins un défenseur : dernier slot réservé'
          : 'Il te faut au moins un profil défensif ou milieu : dernier slot réservé';
      /* Ne pas voler le dernier défenseur dont l’autre a encore besoin. */
      if (test(e) && deja) {
        var libres = s.pool.filter(function (x) { return test(x) && s.pris[x.id] == null && x.id !== e.id; }).length;
        var besoins = cfg.joueurs.filter(function (_, jj) {
          return jj !== j && !composition(s, jj).some(test) &&
            s.compositions[jj].length < cfg.taille; }).length;
        if (libres < besoins)
          return 'Défenseur réservé : l’autre composition en a encore besoin pour son socle';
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
        reserve += x.cout; trouves++;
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
    return ['Poste : ' + e.posteLabel, 'Nationalité : ' + e.nationalite,
      e.age ? 'Âge dans la base : ' + e.age + ' ans' : 'Époque : ' + (e.periode || 'légende'),
      'Championnat : ' + e.ligue];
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
  function noter(comp, cfg) {
    var lignes = {}; comp.forEach(function (e) { lignes[e.ligne] = 1; });
    var nbLignes = Object.keys(lignes).length;
    var coherence = clamp(Math.round(nbLignes / Math.min(cfg.taille, 4) * 6 +
      (comp.some(estDefenseur) || comp.some(function (e) { return e.ligne === 'Gardiens'; }) ? 2 : 0) +
      (comp.some(function (e) { return e.ligne === 'Milieu'; }) ? 1 : 0) +
      (comp.some(function (e) { return e.ligne === 'Attaque'; }) ? 1 : 0)), 0, 10);
    var force = comp.reduce(function (t, e) { return t + e.forceJeu; }, 0);
    var niveau = clamp(Math.round(force / comp.length / 10), 0, 10);
    var cout = comp.reduce(function (t, e) { return t + e.cout; }, 0);
    var troisieme, prime = 0;
    if (cfg.mode === 'theme') {
      var ref = comp[0];
      comp.forEach(function (e) {
        var ok = cfg.theme === 'ligue' ? e.ligue === ref.ligue
          : cfg.theme === 'nationalite' ? e.nationalite === ref.nationalite
          : cfg.theme === 'jeunesse' ? (e.age != null && e.age <= 23)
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
        if (s.config.mode === 'budget' || s.config.surenchere)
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
  function exemples(pool) {
    function trouver(nom) { return pool.filter(function (e) { return e.label === nom; })[0] || null; }
    var synergie = ['William Saliba', 'Declan Rice', 'Martin Ødegaard', 'Bukayo Saka', 'Gabriel Martinelli']
      .map(trouver).filter(Boolean);
    var stars = ['Virgil van Dijk', 'Jude Bellingham', 'Lamine Yamal', 'Kylian Mbappé', 'Erling Haaland']
      .map(trouver).filter(Boolean);
    return [
      { titre: 'Synergie collective', joueurs: synergie,
        faille: 'Faille : même club partout, donc interdite si « sans doublon de club » est activé, et aucun avant-centre pur dans ce Five.' },
      { titre: 'Empilement de stars', joueurs: stars,
        faille: 'Faille : niveau brut énorme en valeurs de jeu, mais deux finisseurs axiaux à faire coexister et un budget qui explose en Budget-Cap.' },
    ];
  }
  function guide(taille) {
    var nom = taille === 5 ? 'Five' : 'Trio';
    return {
      titre: 'Compose ton ' + nom + ' — règles exactes',
      lignes: [
        'Pool : joueurs de la base football eMovie. Actifs = effectifs du snapshot de la base ; Légendes = les 20 légendes curées ; Mixte = les deux. Un championnat choisi ne garde que les actifs de ce championnat.',
        'Tours : 1 joueur compose seul ; à 2, on alterne un slot chacun. En Duel draft croisé, ordre serpent J1, J2, J2, J1… pour compenser le premier choix.',
        'Doublons : un même joueur ne peut jamais apparaître deux fois dans la partie. « Sans doublon de club » interdit en plus deux joueurs du même club dans une même composition (club historique pour une légende).',
        taille === 5 ? 'Socle : au moins un défenseur (DG, DC ou DD) par Five si la contrainte est activée. Le dernier slot se verrouille pour lui si besoin.'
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

  var api = { MODES: MODES, CRITERES: CRITERES, THEMES: THEMES,
    construirePool: construirePool, liguesDisponibles: liguesDisponibles,
    creerPartie: creerPartie, choixPossibles: choixPossibles, choisir: choisir,
    voter: voter, surencherir: surencherir,
    passerSurenchere: passerSurenchere, raisonSurenchere: raisonSurenchere, noter: noter, composition: composition, joueurActuel: joueurActuel,
    coutComposition: coutComposition, indicesAveugle: indicesAveugle,
    exemples: exemples, guide: guide, actionAuto: actionAuto, parId: parId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.EMOVIE_COMPOSE = api;
})(typeof window !== 'undefined' ? window : globalThis);

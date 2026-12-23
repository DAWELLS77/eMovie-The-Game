/* QIDUEL — Moteur de génération de défis football (PROMPT 012).
   Indépendant des interfaces : il lit la bibliothèque football (PROMPT 011),
   génère des défis normalisés sourcés, indices progressifs, difficulté 1-5,
   validation robuste, anti-répétition. Aucune donnée inventée : un défi n'est
   généré que si tous ses faits existent dans la bibliothèque avec source.
   Équité : `public` ne contient jamais la réponse ; le secret reste séparé,
   en online il devra vivre côté serveur (salons Supabase non branchés). */
(function (global) {
  'use strict';
  var F = global.QIDUEL_FOOT;
  if (!F && typeof require !== 'undefined') { try { F = require('./football.js'); } catch (e) { F = null; } }
  if (!F) { global.QIDUEL_DEFIS_FOOT = { indisponible: true }; return; }

  var DIFFICULTES = [null,
    { niveau: 1, label: 'Débutant' }, { niveau: 2, label: 'Facile' },
    { niveau: 3, label: 'Intermédiaire' }, { niveau: 4, label: 'Difficile' },
    { niveau: 5, label: 'Expert' }];
  var FAMILLES = {
    identification: 'Identification', deduction: 'Déduction', comparaison: 'Comparaison',
    memoire: 'Mémoire', classement: 'Classement', creativite: 'Créativité et stratégie'
  };
  var FORMATS = ['quiz-chrono', 'qui-suis-je', 'undercover', 'imposteur', 'blind-ranking',
    'draft', 'encheres', 'duel-connaissances', 'defi-memoire', 'bataille-stats',
    'composition-equipe', 'deduction-collective'];
  var ALIAS = {
    'cristiano ronaldo': ['cr7', 'ronaldo'], 'lionel messi': ['messi', 'la pulga'],
    'kylian mbappe': ['mbappe'], 'erling haaland': ['haaland'], 'pele': ['o rei', 'edson arantes'],
    'diego maradona': ['maradona', 'el pibe'], 'ronaldo nazario': ['r9', 'ronaldo fenomeno'],
    'fc barcelone': ['barca', 'barcelona', 'fc barcelona'], 'paris saint germain': ['psg', 'paris'],
    'real madrid': ['real', 'merengues'], 'manchester united': ['man utd', 'man united', 'red devils'],
    'manchester city': ['man city', 'city'], 'fc bayern munchen': ['bayern', 'bayern munich'],
    'atletico madrid': ['atleti', 'atletico'], 'inter milan': ['inter'], 'ac milan': ['milan'],
    'olympique de marseille': ['om', 'marseille'], 'olympique lyonnais': ['ol', 'lyon'],
    'losc lille': ['lille', 'losc'], 'as monaco': ['monaco'], 'ajax amsterdam': ['ajax'],
    'celtic fc': ['celtic'], 'rangers fc': ['rangers'], 'sl benfica': ['benfica'],
    'fc porto': ['porto'], 'sporting cp': ['sporting'], 'sc braga': ['braga'],
    'tottenham hotspur': ['tottenham', 'spurs'], 'newcastle united': ['newcastle'],
    'aston villa': ['villa'], 'borussia dortmund': ['dortmund', 'bvb'],
    'bayer leverkusen': ['leverkusen'], 'rb leipzig': ['leipzig'],
    'ssc napoli': ['naples', 'napoli'], 'lazio rome': ['lazio'], 'as roma': ['roma', 'rome'],
    'athletic club': ['athletic bilbao', 'bilbao'], 'villarreal cf': ['villarreal'],
    'real sociedad': ['sociedad'], 'atalanta bergame': ['atalanta'],
    'eintracht francfort': ['francfort', 'frankfurt'], 'vfb stuttgart': ['stuttgart'],
    'psv eindhoven': ['psv'], 'feyenoord rotterdam': ['feyenoord'],
    'club brugge': ['bruges', 'club bruges'], 'galatasaray': ['gala'],
    'ca river plate': ['river plate', 'river'], 'ca boca juniors': ['boca juniors', 'boca'],
    'cr flamengo': ['flamengo'], 'se palmeiras': ['palmeiras'],
    'inter miami cf': ['inter miami'], 'zinédine zidane': ['zidane', 'zizou']
  };

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/['’`]/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function slug(s) { return norm(s).replace(/ /g, '-'); }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function melanger(a, rng) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function choix(a, rng) { return a.length ? a[Math.floor(rng() * a.length)] : null; }
  function clubNom(j) { var c = F.parId(j.club); return c ? c.nom : null; }
  function ligueNom(j) { var c = F.parId(j.championnat); return c ? c.nom : null; }
  function aliasesPour(nom) {
    var n = norm(nom), out = [n];
    (ALIAS[n] || []).forEach(function (a) { out.push(norm(a)); });
    Object.keys(ALIAS).forEach(function (k) { if (ALIAS[k].map(norm).indexOf(n) >= 0) out.push(k); });
    var mots = n.split(' ');
    if (mots.length > 1) {
      var nomFamille = mots[mots.length - 1];
      var homonymes = F.JOUEURS.concat(F.LEGENDES).filter(function (j) { return norm(j.nom).split(' ').pop() === nomFamille; });
      if (homonymes.length === 1) out.push(nomFamille);
    }
    return Array.from(new Set(out));
  }

  /* Difficulté intelligente : popularité (force du club, légende), rareté
     (nationalité peu représentée), possibilités, période, précision. */
  var compteNat = {};
  F.JOUEURS.forEach(function (j) { compteNat[j.nationalite] = (compteNat[j.nationalite] || 0) + 1; });
  function difficulteJoueur(j) {
    var score = 3;
    var club = F.parId(j.club);
    if (j.epoque !== 'actuel') score -= 1.2;
    if (club) score += (5 - club.force) * 0.9;
    if ((compteNat[j.nationalite] || 0) <= 3) score += 0.8;
    if (j.numero && j.numero <= 11) score -= 0.4;
    if (j.age != null && (j.age <= 20 || j.age >= 34)) score += 0.3;
    return Math.max(1, Math.min(5, Math.round(score)));
  }
  function difficulteClub(c) { return Math.max(1, Math.min(5, Math.round(3 + (5 - c.force) * 1.1 - (c.palmares ? 0.4 : 0)))); }

  var seq = 0;
  function defi(o) {
    var id = 'defi-' + hash(o.famille + '|' + o.type + '|' + o.reponse.valeur + '|' + o.question) + '-' + (++seq);
    var indices = (o.indices || []).filter(function (i) {
      return i && i.texte && norm(i.texte).indexOf(norm(o.reponse.valeur)) < 0;
    }).map(function (i, k) { return { texte: i.texte, cout: i.cout || (10 + k * 10), niveau: i.niveau || (k < 2 ? 'facile' : k < 4 ? 'intermediaire' : 'difficile') }; });
    var d = {
      id: id, famille: o.famille, type: o.type, format: o.format || 'quiz-chrono',
      difficulte: DIFFICULTES[o.difficulte] || DIFFICULTES[3],
      question: o.question, indices: indices, choix: o.choix || null,
      reponse: { valeur: o.reponse.valeur, aliases: aliasesPour(o.reponse.valeur).concat((o.reponse.aliases || []).map(norm)), type: o.reponse.type || 'texte' },
      entites: o.entites || [], source: o.source, fiabilite: 'confirme',
      parametres: o.parametres || {}, pointsBase: 100
    };
    d.public = { id: d.id, famille: d.famille, type: d.type, format: d.format,
      difficulte: d.difficulte, question: d.question, choix: d.choix,
      indicesDisponibles: indices.length, pointsBase: 100 };
    return d;
  }
  function sourceDe(e) { return e && e.source ? { nom: e.source.nom, date: e.source.date || e.maj || null, fiabilite: e.source.fiabilite || 'confirme' } : null; }
  function fiable(e) { return !!(e && e.nom && sourceDe(e) && (!e.fiabilite || e.fiabilite === 'confirme')); }

  function filtrerJoueurs(p) {
    return F.JOUEURS.concat(F.LEGENDES).filter(function (j) {
      if (!fiable(j)) return false;
      if (p.nationalite && norm(j.nationalite) !== norm(p.nationalite)) return false;
      if (p.poste && j.poste !== p.poste) return false;
      if (p.club && norm(clubNom(j) || '') !== norm(p.club)) return false;
      if (p.competition && norm(ligueNom(j) || '') !== norm(p.competition)) return false;
      if (p.periode === 'actuel' && j.epoque !== 'actuel') return false;
      if (p.periode === 'legende' && j.epoque === 'actuel') return false;
      if (p.difficulte && difficulteJoueur(j) !== p.difficulte) return false;
      return true;
    });
  }
  function distracteurs(valeur, pool, n, rng) {
    return melanger(pool.filter(function (x) { return norm(x) !== norm(valeur); }), rng).slice(0, n);
  }

  var GENERATEURS = {
    'joueur-mystere': function (p, rng) {
      var pool = filtrerJoueurs(p).filter(function (j) { return j.nationalite && j.poste; });
      var j = choix(pool, rng); if (!j) return null;
      var indices = [{ texte: 'Nationalité : ' + j.nationalite }, { texte: 'Poste : ' + (j.posteLabel || j.poste) }];
      if (j.club && clubNom(j)) indices.push({ texte: 'Club au snapshot 2026/27 : ' + clubNom(j) + (ligueNom(j) ? ' (' + ligueNom(j) + ')' : '') });
      if (j.clubsHistoriques) indices.push({ texte: 'Clubs de sa carrière : ' + j.clubsHistoriques.join(', ') });
      if (j.age != null) indices.push({ texte: 'Âge au snapshot : ' + j.age + ' ans' });
      if (j.numero != null) indices.push({ texte: 'Numéro de maillot : ' + j.numero });
      if (j.epoque !== 'actuel') indices.push({ texte: 'Période : ' + j.epoque });
      if (j.palmares && typeof j.palmares === 'string') indices.push({ texte: 'Palmarès marquant : ' + j.palmares });
      if (indices.length < 3) return null;
      return defi({ famille: 'identification', type: 'joueur-mystere', format: p.format || 'qui-suis-je',
        difficulte: difficulteJoueur(j), question: 'Qui suis-je ? Retrouve ce joueur grâce aux indices.',
        indices: indices, reponse: { valeur: j.nom }, entites: [j.id], source: sourceDe(j), parametres: p });
    },
    'club-palmares': function (p, rng) {
      var pool = F.CLUBS.filter(function (c) { return fiable(c) && c.palmares && (!p.difficulte || difficulteClub(c) === p.difficulte); });
      var c = choix(pool, rng); if (!c) return null;
      var pa = c.palmares;
      return defi({ famille: 'identification', type: 'club-palmares', format: p.format || 'quiz-chrono',
        difficulte: difficulteClub(c),
        question: 'Quel club compte ' + pa.championnats + ' championnats, ' + pa.coupes + ' coupes nationales et ' + pa.ligueDesChampions + ' Ligue(s) des champions ?',
        indices: [{ texte: 'Pays : ' + c.pays }, { texte: 'Ville : ' + c.ville },
          { texte: 'Compétition : ' + (F.parId(c.ligue) ? F.parId(c.ligue).nom : '—') }],
        choix: melanger([c.nom].concat(distracteurs(c.nom, F.CLUBS.map(function (x) { return x.nom; }), 3, rng)), rng),
        reponse: { valeur: c.nom }, entites: [c.id], source: pa.source || sourceDe(c), parametres: p });
    },
    'entraineur-mystere': function (p, rng) {
      var pool = F.ENTRAINEURS.filter(fiable);
      var c = choix(pool, rng); if (!c) return null;
      return defi({ famille: 'identification', type: 'entraineur-mystere', format: p.format || 'qui-suis-je',
        difficulte: 3, question: 'Quel entraîneur se cache derrière ces indices ?',
        indices: [{ texte: 'Nationalité : ' + c.nationalite }, { texte: 'Formation de prédilection : ' + c.formation },
          { texte: 'Statut : ' + c.statut }, { texte: c.resume }],
        reponse: { valeur: c.nom }, entites: [c.id], source: sourceDe(c), parametres: p });
    },
    'stade-mystere': function (p, rng) {
      var s = choix(F.STADES.filter(fiable), rng); if (!s) return null;
      return defi({ famille: 'identification', type: 'stade-mystere', format: p.format || 'quiz-chrono',
        difficulte: s.capacite > 80000 ? 2 : 3,
        question: 'Quel stade, inauguré en ' + s.inauguration + ', peut accueillir environ ' + s.capacite.toLocaleString('fr-FR') + ' spectateurs ?',
        indices: [{ texte: 'Pays : ' + s.pays }, { texte: 'Ville : ' + s.ville },
          s.clubResident ? { texte: 'Club résident : ' + s.clubResident } : null].filter(Boolean),
        choix: melanger([s.nom].concat(distracteurs(s.nom, F.STADES.map(function (x) { return x.nom; }), 3, rng)), rng),
        reponse: { valeur: s.nom }, entites: [s.id], source: sourceDe(s), parametres: p });
    },
    'competition-mystere': function (p, rng) {
      var c = choix(F.COMPETITIONS.filter(fiable), rng); if (!c) return null;
      return defi({ famille: 'identification', type: 'competition-mystere', format: p.format || 'quiz-chrono',
        difficulte: 2, question: 'Quelle compétition est organisée par ' + c.organisateur + ' (' + c.zone + ') au format : ' + c.format + ' ?',
        indices: [{ texte: 'Zone : ' + c.zone }, { texte: 'Organisateur : ' + c.organisateur }],
        choix: melanger([c.nom].concat(distracteurs(c.nom, F.COMPETITIONS.map(function (x) { return x.nom; }), 3, rng)), rng),
        reponse: { valeur: c.nom }, entites: [c.id], source: sourceDe(c), parametres: p });
    },
    'point-commun': function (p, rng) {
      var clubs = F.CLUBS.filter(function (c) {
        return F.JOUEURS.filter(function (j) { return j.club === c.id; }).length >= 4;
      });
      var c = choix(clubs, rng); if (!c) return null;
      var trois = melanger(F.JOUEURS.filter(function (j) { return j.club === c.id; }), rng).slice(0, 3);
      return defi({ famille: 'deduction', type: 'point-commun', format: p.format || 'deduction-collective',
        difficulte: difficulteClub(c),
        question: 'Point commun : ' + trois.map(function (j) { return j.nom; }).join(', ') + ' jouent tous dans quel club au snapshot 2026/27 ?',
        indices: [{ texte: 'Pays du club : ' + c.pays }, { texte: 'Ville : ' + c.ville }],
        reponse: { valeur: c.nom }, entites: trois.map(function (j) { return j.id; }).concat([c.id]),
        source: sourceDe(c), parametres: p });
    },
    'nationalite-deduite': function (p, rng) {
      var nats = Object.keys(compteNat).filter(function (n) { return compteNat[n] >= 4 && (!p.nationalite || norm(n) === norm(p.nationalite)); });
      var nat = choix(nats, rng); if (!nat) return null;
      var trois = melanger(F.JOUEURS.filter(function (j) { return j.nationalite === nat; }), rng).slice(0, 3);
      return defi({ famille: 'deduction', type: 'nationalite-deduite', format: p.format || 'deduction-collective',
        difficulte: compteNat[nat] > 40 ? 2 : 3,
        question: 'Quelle nationalité partagent ' + trois.map(function (j) { return j.nom; }).join(', ') + ' ?',
        indices: [{ texte: 'Leurs postes : ' + trois.map(function (j) { return j.poste; }).join(', ') }],
        reponse: { valeur: nat }, entites: trois.map(function (j) { return j.id; }),
        source: sourceDe(trois[0]), parametres: p });
    },
    'carriere-legende': function (p, rng) {
      var j = choix(F.LEGENDES.filter(fiable), rng); if (!j) return null;
      return defi({ famille: 'deduction', type: 'carriere-legende', format: p.format || 'qui-suis-je',
        difficulte: 2, question: 'Parcours de clubs : ' + j.clubsHistoriques.join(' → ') + '. Qui est-ce ?',
        indices: [{ texte: 'Nationalité : ' + j.nationalite }, { texte: 'Période : ' + j.epoque },
          { texte: 'Palmarès : ' + j.palmares }],
        reponse: { valeur: j.nom }, entites: [j.id], source: sourceDe(j), parametres: p });
    },
    'comparaison-clubs': function (p, rng) {
      var pool = F.CLUBS.filter(function (c) { return c.palmares; });
      var deux = melanger(pool, rng).slice(0, 2);
      if (deux.length < 2 || deux[0].palmares.championnats === deux[1].palmares.championnats) return null;
      var gagnant = deux[0].palmares.championnats > deux[1].palmares.championnats ? deux[0] : deux[1];
      return defi({ famille: 'comparaison', type: 'comparaison-clubs', format: p.format || 'bataille-stats',
        difficulte: 2,
        question: 'Qui compte le plus de titres de champion : ' + deux[0].nom + ' ou ' + deux[1].nom + ' ? (palmarès vérifié, fin 2025-26)',
        indices: [{ texte: 'Pays : ' + deux[0].pays + ' contre ' + deux[1].pays }],
        choix: [deux[0].nom, deux[1].nom], reponse: { valeur: gagnant.nom },
        entites: deux.map(function (c) { return c.id; }), source: gagnant.palmares.source, parametres: p });
    },
    'comparaison-age': function (p, rng) {
      var pool = filtrerJoueurs(p).filter(function (j) { return j.age != null; });
      var deux = melanger(pool, rng).slice(0, 2);
      if (deux.length < 2 || deux[0].age === deux[1].age) return null;
      var jeune = deux[0].age < deux[1].age ? deux[0] : deux[1];
      return defi({ famille: 'comparaison', type: 'comparaison-age', format: p.format || 'bataille-stats',
        difficulte: 3,
        question: 'Qui est le plus jeune au snapshot 2026/27 : ' + deux[0].nom + ' ou ' + deux[1].nom + ' ?',
        indices: [{ texte: 'Clubs : ' + clubNom(deux[0]) + ' contre ' + clubNom(deux[1]) }],
        choix: [deux[0].nom, deux[1].nom], reponse: { valeur: jeune.nom },
        entites: deux.map(function (j) { return j.id; }), source: sourceDe(jeune), parametres: p });
    },
    'comparaison-stades': function (p, rng) {
      var deux = melanger(F.STADES.filter(fiable), rng).slice(0, 2);
      if (deux.length < 2 || deux[0].capacite === deux[1].capacite) return null;
      var grand = deux[0].capacite > deux[1].capacite ? deux[0] : deux[1];
      return defi({ famille: 'comparaison', type: 'comparaison-stades', format: p.format || 'bataille-stats',
        difficulte: 2, question: 'Quel stade a la plus grande capacité usuelle : ' + deux[0].nom + ' ou ' + deux[1].nom + ' ?',
        indices: [{ texte: 'Villes : ' + deux[0].ville + ' contre ' + deux[1].ville }],
        choix: [deux[0].nom, deux[1].nom], reponse: { valeur: grand.nom },
        entites: deux.map(function (s) { return s.id; }), source: sourceDe(grand), parametres: p });
    },
    'memoire-effectif': function (p, rng) {
      var clubs = F.CLUBS.filter(function (c) { return F.JOUEURS.filter(function (j) { return j.club === c.id; }).length >= 8; });
      var c = choix(clubs, rng); if (!c) return null;
      var eff = F.JOUEURS.filter(function (j) { return j.club === c.id; });
      var montre = melanger(eff, rng).slice(0, 4);
      var intrus = choix(F.JOUEURS.filter(function (j) { return j.club !== c.id; }), rng);
      if (!intrus) return null;
      return defi({ famille: 'memoire', type: 'memoire-effectif', format: p.format || 'defi-memoire',
        difficulte: 3,
        question: 'Mémorise ces joueurs de ' + c.nom + ' : ' + montre.map(function (j) { return j.nom; }).join(', ') +
          '. Lequel de ces noms n’en faisait PAS partie ?',
        indices: [{ texte: 'Le club est en ' + c.pays }],
        choix: melanger(montre.slice(0, 3).map(function (j) { return j.nom; }).concat([intrus.nom]), rng),
        reponse: { valeur: intrus.nom }, entites: montre.map(function (j) { return j.id; }).concat([intrus.id, c.id]),
        source: sourceDe(c), parametres: p });
    },
    'memoire-record': function (p, rng) {
      var r = choix(F.RECORDS.filter(fiable), rng); if (!r) return null;
      return defi({ famille: 'memoire', type: 'memoire-record', format: p.format || 'quiz-chrono',
        difficulte: 3, question: r.nom + ' ? (période : ' + r.periode + ', périmètre : ' + r.perimetre + ')',
        indices: [{ texte: 'Période : ' + r.periode }, { texte: 'Périmètre : ' + r.perimetre }],
        reponse: { valeur: r.valeur.split(',')[0] }, entites: [r.id], source: sourceDe(r), parametres: p });
    },
    'classement-clubs': function (p, rng) {
      var pool = melanger(F.CLUBS.filter(function (c) { return c.palmares; }), rng);
      var cinq = [], titres = {};
      pool.forEach(function (c) { if (cinq.length < 5 && !titres[c.palmares.championnats]) { titres[c.palmares.championnats] = 1; cinq.push(c); } });
      if (cinq.length < 5) return null;
      var ordre = cinq.slice().sort(function (a, b) { return b.palmares.championnats - a.palmares.championnats; });
      return defi({ famille: 'classement', type: 'classement-clubs', format: p.format || 'blind-ranking',
        difficulte: 3,
        question: 'Classe ces clubs du plus titré en championnat au moins titré : ' + cinq.map(function (c) { return c.nom; }).join(', ') + '. Réponds avec les noms séparés par des virgules.',
        indices: [{ texte: 'Palmarès vérifié fin de saison 2025-26' }],
        reponse: { valeur: ordre.map(function (c) { return c.nom; }).join(', '), type: 'ordre',
          aliases: [ordre.map(function (c) { return norm(c.nom); }).join(' ')] },
        entites: cinq.map(function (c) { return c.id; }), source: ordre[0].palmares.source, parametres: p });
    },
    'classement-age': function (p, rng) {
      var pool = melanger(filtrerJoueurs(p).filter(function (j) { return j.age != null; }), rng);
      var cinq = [], ages = {};
      pool.forEach(function (j) { if (cinq.length < 5 && !ages[j.age]) { ages[j.age] = 1; cinq.push(j); } });
      if (cinq.length < 5) return null;
      var ordre = cinq.slice().sort(function (a, b) { return a.age - b.age; });
      return defi({ famille: 'classement', type: 'classement-age', format: p.format || 'blind-ranking',
        difficulte: 4,
        question: 'Classe ces joueurs du plus jeune au plus âgé (snapshot 2026/27) : ' + cinq.map(function (j) { return j.nom; }).join(', ') + '. Noms séparés par des virgules.',
        indices: [{ texte: 'Clubs : ' + cinq.map(function (j) { return clubNom(j); }).join(', ') }],
        reponse: { valeur: ordre.map(function (j) { return j.nom; }).join(', '), type: 'ordre',
          aliases: [ordre.map(function (j) { return norm(j.nom); }).join(' ')] },
        entites: cinq.map(function (j) { return j.id; }), source: sourceDe(cinq[0]), parametres: p });
    },
    'composition-contrainte': function (p, rng) {
      var nat = choix(Object.keys(compteNat).filter(function (n) { return compteNat[n] >= 6; }), rng);
      if (!nat) return null;
      var pool = F.JOUEURS.filter(function (j) { return j.nationalite === nat; });
      var bon = choix(pool, rng);
      var mauvais = choix(F.JOUEURS.filter(function (j) { return j.nationalite !== nat; }), rng);
      if (!bon || !mauvais) return null;
      return defi({ famille: 'creativite', type: 'composition-contrainte', format: p.format || 'composition-equipe',
        difficulte: 2,
        question: 'Contrainte d’équipe : 100 % de joueurs de nationalité ' + nat + '. Lequel de ces joueurs respecte la contrainte ?',
        indices: [{ texte: 'Vérifie la nationalité, pas le club' }],
        choix: melanger([bon.nom].concat(distracteurs(bon.nom,
          F.JOUEURS.filter(function (j) { return j.nationalite !== nat; }).map(function (j) { return j.nom; }), 3, rng)), rng),
        reponse: { valeur: bon.nom }, entites: [bon.id, mauvais.id], source: sourceDe(bon), parametres: p });
    },
    'draft-poste': function (p, rng) {
      var postes = F.POSTES.map(function (x) { return x.code; });
      var poste = p.poste || choix(postes, rng);
      var pool = F.JOUEURS.filter(function (j) { return j.poste === poste; });
      var bon = choix(pool, rng); if (!bon) return null;
      var label = (F.POSTES.filter(function (x) { return x.code === poste; })[0] || {}).label || poste;
      return defi({ famille: 'creativite', type: 'draft-poste', format: p.format || 'draft',
        difficulte: 3,
        question: 'Draft : il te faut un ' + label + ' (' + poste + '). Lequel de ces joueurs joue à ce poste au snapshot ?',
        indices: [{ texte: 'Regarde les postes, pas la réputation' }],
        choix: melanger([bon.nom].concat(distracteurs(bon.nom,
          F.JOUEURS.filter(function (j) { return j.poste !== poste; }).map(function (j) { return j.nom; }), 3, rng)), rng),
        reponse: { valeur: bon.nom }, entites: [bon.id], source: sourceDe(bon), parametres: p });
    }
  };
  var TYPES_PAR_FAMILLE = {};
  Object.keys(GENERATEURS).forEach(function (t) {
    var f = { 'joueur-mystere': 'identification', 'club-palmares': 'identification', 'entraineur-mystere': 'identification',
      'stade-mystere': 'identification', 'competition-mystere': 'identification', 'point-commun': 'deduction',
      'nationalite-deduite': 'deduction', 'carriere-legende': 'deduction', 'comparaison-clubs': 'comparaison',
      'comparaison-age': 'comparaison', 'comparaison-stades': 'comparaison', 'memoire-effectif': 'memoire',
      'memoire-record': 'memoire', 'classement-clubs': 'classement', 'classement-age': 'classement',
      'composition-contrainte': 'creativite', 'draft-poste': 'creativite' }[t];
    (TYPES_PAR_FAMILLE[f] = TYPES_PAR_FAMILLE[f] || []).push(t);
  });

  /* Anti-répétition : historique de session + persistance locale navigateur. */
  var memoire = { defis: [], entites: [], familles: [], difficultes: [] };
  function chargerMemoire() {
    try {
      var brut = global.localStorage && global.localStorage.getItem('qiduel-defis-foot-historique');
      if (brut) memoire = JSON.parse(brut);
    } catch (e) {}
    return memoire;
  }
  function sauverMemoire() {
    try { if (global.localStorage) global.localStorage.setItem('qiduel-defis-foot-historique', JSON.stringify(memoire)); } catch (e) {}
  }
  chargerMemoire();
  function enregistrer(d) {
    memoire.defis = [d.id].concat(memoire.defis).slice(0, 200);
    memoire.entites = d.entites.concat(memoire.entites).slice(0, 400);
    memoire.familles = [d.famille].concat(memoire.familles).slice(0, 50);
    memoire.difficultes = [d.difficulte.niveau].concat(memoire.difficultes).slice(0, 50);
    sauverMemoire();
  }
  function penalite(d, historique) {
    var h = historique || memoire, pen = 0;
    if (h.defis.indexOf(d.id) >= 0) pen += 100;
    d.entites.forEach(function (e) { var i = h.entites.indexOf(e); if (i >= 0) pen += Math.max(1, 20 - i); });
    if (h.familles.slice(0, 2).indexOf(d.famille) >= 0) pen += 5;
    return pen;
  }

  var desactives = {}, signales = {};
  function chargerAdmin() {
    try {
      desactives = JSON.parse((global.localStorage && global.localStorage.getItem('qiduel-defis-desactives')) || '{}');
      signales = JSON.parse((global.localStorage && global.localStorage.getItem('qiduel-defis-signales')) || '{}');
    } catch (e) { desactives = {}; signales = {}; }
  }
  chargerAdmin();

  function generer(params, rng) {
    params = params || {}; rng = rng || Math.random;
    var types = params.type ? [params.type]
      : params.famille ? (TYPES_PAR_FAMILLE[params.famille] || [])
      : Object.keys(GENERATEURS);
    types = types.filter(function (t) { return GENERATEURS[t] && !desactives[t]; });
    if (!types.length) return null;
    var meilleur = null, meilleurePen = Infinity;
    for (var essai = 0; essai < 24; essai++) {
      var type = choix(types, rng);
      var d = null;
      try { d = GENERATEURS[type](params, rng); } catch (e) { d = null; }
      if (!d || !d.source || !d.reponse.valeur) continue;
      if (params.difficulte && d.difficulte.niveau !== params.difficulte && essai < 18) continue;
      if (params.nombreIndices) d.indices = d.indices.slice(0, params.nombreIndices);
      var pen = penalite(d, params.historique);
      if (pen < meilleurePen) { meilleur = d; meilleurePen = pen; }
      if (pen === 0) break;
    }
    if (meilleur && params.enregistrer !== false) enregistrer(meilleur);
    return meilleur;
  }
  function genererLot(n, params, rng) {
    params = params || {}; rng = rng || Math.random;
    var lot = [], historique = JSON.parse(JSON.stringify(params.historique || memoire));
    for (var i = 0; i < n; i++) {
      var d = generer(Object.assign({}, params, { historique: historique, enregistrer: false }), rng);
      if (!d) break;
      lot.push(d);
      historique.defis.unshift(d.id);
      historique.entites = d.entites.concat(historique.entites);
      historique.familles.unshift(d.famille);
      enregistrer(d);
    }
    return lot;
  }
  function variantes(d) {
    return ['classique', 'chronometre', 'sans-indices', 'expert', 'equipes', 'survie'].map(function (v) {
      return { variante: v, defiId: d.id, indices: v === 'sans-indices' ? 0 : d.indices.length,
        tempsSecondes: v === 'chronometre' ? 20 : null, pointsBase: v === 'expert' ? 150 : 100 };
    });
  }

  function validerReponse(d, reponse) {
    if (!d || reponse == null) return { correct: false, raison: 'réponse vide' };
    var r = norm(reponse);
    if (!r) return { correct: false, raison: 'réponse vide' };
    if (d.reponse.type === 'ordre') {
      var attendu = d.reponse.valeur.split(',').map(norm);
      var donne = String(reponse).split(',').map(norm).filter(Boolean);
      if (donne.length !== attendu.length) return { correct: false, raison: 'nombre d’éléments incorrect' };
      var okOrdre = attendu.every(function (a, i) {
        return donne[i] === a || aliasesPour(a).indexOf(donne[i]) >= 0;
      });
      return { correct: okOrdre, raison: okOrdre ? 'ordre exact' : 'ordre incorrect', attendu: d.reponse.valeur };
    }
    var acceptes = d.reponse.aliases.concat([norm(d.reponse.valeur)]);
    if (acceptes.indexOf(r) >= 0) return { correct: true, raison: 'réponse exacte ou alias reconnu', attendu: d.reponse.valeur };
    return { correct: false, raison: 'réponse non reconnue, aucune approximation arbitraire', attendu: d.reponse.valeur };
  }
  function points(d, indicesUtilises, correct) {
    if (!correct) return 0;
    var cout = d.indices.slice(0, indicesUtilises || 0).reduce(function (s, i) { return s + i.cout; }, 0);
    return Math.max(10, d.pointsBase - cout);
  }

  /* Performances locales : jamais d'ajustement des faits, seulement l'équilibrage. */
  var perfs = {};
  try { perfs = JSON.parse((global.localStorage && global.localStorage.getItem('qiduel-defis-perfs')) || '{}'); } catch (e) { perfs = {}; }
  function enregistrerPerformance(d, res) {
    var p = perfs[d.type] || { parties: 0, reussites: 0, tempsMs: 0, indices: 0, tentatives: 0, abandons: 0 };
    p.parties++; if (res.correct) p.reussites++;
    p.tempsMs += res.tempsMs || 0; p.indices += res.indices || 0;
    p.tentatives += res.tentatives || 1; if (res.abandon) p.abandons++;
    perfs[d.type] = p;
    try { if (global.localStorage) global.localStorage.setItem('qiduel-defis-perfs', JSON.stringify(perfs)); } catch (e) {}
    return p;
  }
  function statsPerformances() {
    var out = {};
    Object.keys(perfs).forEach(function (t) {
      var p = perfs[t];
      out[t] = { parties: p.parties, tauxReussite: p.parties ? Math.round(100 * p.reussites / p.parties) : null,
        tempsMoyenMs: p.parties ? Math.round(p.tempsMs / p.parties) : null,
        indicesMoyens: p.parties ? +(p.indices / p.parties).toFixed(1) : null,
        abandons: p.abandons };
    });
    return out;
  }
  var admin = {
    types: function () { return Object.keys(GENERATEURS).map(function (t) {
      return { type: t, famille: Object.keys(TYPES_PAR_FAMILLE).filter(function (f) { return TYPES_PAR_FAMILLE[f].indexOf(t) >= 0; })[0],
        desactive: !!desactives[t], signale: signales[t] || 0, perf: statsPerformances()[t] || null };
    }); },
    desactiver: function (type, oui) {
      if (oui) desactives[type] = 1; else delete desactives[type];
      try { if (global.localStorage) global.localStorage.setItem('qiduel-defis-desactives', JSON.stringify(desactives)); } catch (e) {}
      return !desactives[type];
    },
    signaler: function (type) {
      signales[type] = (signales[type] || 0) + 1;
      try { if (global.localStorage) global.localStorage.setItem('qiduel-defis-signales', JSON.stringify(signales)); } catch (e) {}
      return signales[type];
    },
    tester: function (type, rng) { return generer({ type: type, enregistrer: false }, rng); },
    stats: statsPerformances
  };

  /* ---------- Interface jouable locale : Joueur mystère & défis générés ---------- */
  function esc(s) { return String(s == null ? '—' : s).replace(/[&<>\"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var partie = null;
  function joueursLocaux() {
    try { var n = JSON.parse(global.localStorage.getItem('qiduel-joueurs-locaux') || '[]'); return n.length ? n : ['Joueur 1', 'Joueur 2']; }
    catch (e) { return ['Joueur 1', 'Joueur 2']; }
  }
  function ouvrir() {
    var f = document.querySelector('#feuille-defis-foot');
    if (!f) { f = document.createElement('section'); f.className = 'feuille feuille-large'; f.id = 'feuille-defis-foot'; document.body.appendChild(f); }
    f.classList.add('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.add('ouvert');
    ecranConfig(f);
  }
  function fermer(f) { f.classList.remove('ouvert'); var fond = document.querySelector('#fond'); if (fond) fond.classList.remove('ouvert'); }
  function ecranConfig(f) {
    f.innerHTML = '<h2>🕵️ Défis foot générés</h2>' +
      '<p>5 défis tirés de la bibliothèque football vérifiée, indices progressifs payés en points, réponses validées sans approximation. Chacun son tour, passage du téléphone.</p>' +
      '<div class="filtres"><label>Famille<select id="df-famille"><option value="">Toutes</option>' +
      Object.keys(FAMILLES).map(function (k) { return '<option value="' + k + '">' + FAMILLES[k] + '</option>'; }).join('') + '</select></label>' +
      '<label>Difficulté<select id="df-diff"><option value="">Toutes</option>' +
      DIFFICULTES.slice(1).map(function (d) { return '<option value="' + d.niveau + '">' + d.niveau + ' · ' + d.label + '</option>'; }).join('') + '</select></label></div>' +
      '<p>Joueurs : ' + joueursLocaux().map(esc).join(', ') + ' (modifiables via Mode local)</p>' +
      '<button class="btn btn-local" type="button" id="df-jouer">Jouer 5 défis</button> ' +
      '<button class="suggestion" type="button" id="df-admin">Administration locale</button>' +
      '<div id="df-zone"></div><button class="fermer" type="button" id="df-fermer">Fermer</button>';
    f.querySelector('#df-fermer').onclick = function () { fermer(f); };
    f.querySelector('#df-jouer').onclick = function () {
      var famille = f.querySelector('#df-famille').value || undefined;
      var diff = f.querySelector('#df-diff').value ? +f.querySelector('#df-diff').value : undefined;
      partie = { defis: genererLot(5, { famille: famille, difficulte: diff }), manche: 0,
        joueurs: joueursLocaux().map(function (n) { return { nom: n, score: 0 }; }), debut: Date.now() };
      ecranManche(f);
    };
    f.querySelector('#df-admin').onclick = function () { ecranAdmin(f); };
  }
  function ecranAdmin(f) {
    var zone = f.querySelector('#df-zone');
    zone.innerHTML = '<h3>Administration locale des défis</h3><p>Consulter, tester, signaler, désactiver un type. Statistiques de réussite locales, aucun fait ajusté automatiquement.</p>' +
      admin.types().map(function (t) {
        return '<div class="foot-champ"><span>' + esc(FAMILLES[t.famille]) + (t.desactive ? ' · désactivé' : '') +
          (t.signale ? ' · signalé ×' + t.signale : '') +
          (t.perf ? ' · réussite ' + t.perf.tauxReussite + ' % sur ' + t.perf.parties : '') + '</span><b>' + esc(t.type) + '</b>' +
          '<span><button class="suggestion" type="button" data-test="' + t.type + '">Tester</button>' +
          '<button class="suggestion" type="button" data-signal="' + t.type + '">Signaler</button>' +
          '<button class="suggestion" type="button" data-toggle="' + t.type + '">' + (t.desactive ? 'Réactiver' : 'Désactiver') + '</button></span></div>';
      }).join('') + '<div id="df-test"></div>';
    zone.querySelectorAll('[data-test]').forEach(function (b) { b.onclick = function () {
      var d = admin.tester(b.dataset.test);
      zone.querySelector('#df-test').innerHTML = d ? '<p><b>Test ' + esc(d.type) + '</b> · ' + esc(d.question) +
        '<br>Réponse : ' + esc(d.reponse.valeur) + '<br>Source : ' + esc(d.source.nom) + ' · ' + esc(d.source.date || '') + '</p>' : '<p>Aucun défi fiable générable pour ce type.</p>';
    }; });
    zone.querySelectorAll('[data-signal]').forEach(function (b) { b.onclick = function () { admin.signaler(b.dataset.signal); ecranAdmin(f); }; });
    zone.querySelectorAll('[data-toggle]').forEach(function (b) { b.onclick = function () {
      admin.desactiver(b.dataset.toggle, !desactives[b.dataset.toggle]); ecranAdmin(f);
    }; });
  }
  function ecranManche(f) {
    if (!partie || partie.manche >= partie.defis.length) return ecranFin(f);
    var d = partie.defis[partie.manche];
    var joueur = partie.joueurs[partie.manche % partie.joueurs.length];
    var indicesVus = 0, debut = Date.now();
    function rendre(message) {
      f.innerHTML = '<p>Manche ' + (partie.manche + 1) + '/' + partie.defis.length + ' · 📱 Au tour de <b>' + esc(joueur.nom) + '</b> · ' +
        esc(FAMILLES[d.famille]) + ' · difficulté ' + d.difficulte.niveau + ' ' + esc(d.difficulte.label) + '</p>' +
        '<h3>' + esc(d.question) + '</h3>' +
        d.indices.slice(0, indicesVus).map(function (i) { return '<p>💡 ' + esc(i.texte) + ' <small>(−' + i.cout + ' pts)</small></p>'; }).join('') +
        (message ? '<p role="status">' + esc(message) + '</p>' : '') +
        (d.choix ? '<div class="foot-meca">' + d.choix.map(function (c) {
          return '<button class="suggestion" type="button" data-choix="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div>' : '') +
        '<input class="rech-input" id="df-reponse" type="text" autocomplete="off" placeholder="Ta réponse">' +
        '<button class="btn btn-local" type="button" id="df-valider">Valider</button> ' +
        (indicesVus < d.indices.length ? '<button class="suggestion" type="button" id="df-indice">Indice suivant (−' + d.indices[indicesVus].cout + ' pts)</button> ' : '') +
        '<button class="suggestion" type="button" id="df-passer">Passer</button>' +
        '<p>' + partie.joueurs.map(function (j) { return esc(j.nom) + ' : ' + j.score + ' pts'; }).join(' · ') + '</p>' +
        '<button class="fermer" type="button" id="df-fermer">Fermer</button>';
      f.querySelector('#df-fermer').onclick = function () { fermer(f); };
      var bi = f.querySelector('#df-indice');
      if (bi) bi.onclick = function () { indicesVus++; rendre(); };
      f.querySelectorAll('[data-choix]').forEach(function (b) { b.onclick = function () { repondre(b.dataset.choix); }; });
      f.querySelector('#df-valider').onclick = function () { repondre(f.querySelector('#df-reponse').value); };
      f.querySelector('#df-passer').onclick = function () { repondre('', true); };
    }
    function repondre(valeur, abandon) {
      var v = validerReponse(d, valeur);
      var pts = points(d, indicesVus, v.correct);
      joueur.score += pts;
      enregistrerPerformance(d, { correct: v.correct, tempsMs: Date.now() - debut, indices: indicesVus, abandon: !!abandon });
      f.innerHTML = '<h3>' + (v.correct ? '✅ Bonne réponse, +' + pts + ' pts' : '❌ ' + (abandon ? 'Manche passée' : 'Raté')) + '</h3>' +
        '<p>Réponse : <b>' + esc(d.reponse.valeur) + '</b></p>' +
        '<p class="foot-source">Source : ' + esc(d.source.nom) + ' · ' + esc(d.source.date || '') + ' · fiabilité ' + esc(d.fiabilite) + '</p>' +
        '<button class="btn btn-local" type="button" id="df-suite">Manche suivante</button>';
      f.querySelector('#df-suite').onclick = function () { partie.manche++; ecranManche(f); };
    }
    rendre();
  }
  function ecranFin(f) {
    var classement = partie.joueurs.slice().sort(function (a, b) { return b.score - a.score; });
    f.innerHTML = '<h2>🏆 Résultats des défis foot</h2><ol class="classement-partie">' +
      classement.map(function (j, i) { return '<li><span>' + (i + 1) + '. ' + esc(j.nom) + '</span><b>' + j.score + ' pts</b></li>'; }).join('') + '</ol>' +
      '<button class="btn btn-local" type="button" id="df-rejouer">Rejouer</button> ' +
      '<button class="fermer" type="button" id="df-fermer">Fermer</button>';
    f.querySelector('#df-rejouer').onclick = function () { ecranConfig(f); };
    f.querySelector('#df-fermer').onclick = function () { fermer(f); };
  }

  var api = { FAMILLES: FAMILLES, FORMATS: FORMATS, DIFFICULTES: DIFFICULTES,
    TYPES: Object.keys(GENERATEURS), TYPES_PAR_FAMILLE: TYPES_PAR_FAMILLE,
    generer: generer, genererLot: genererLot, variantes: variantes,
    validerReponse: validerReponse, points: points, normaliser: norm, aliasesPour: aliasesPour,
    difficulteJoueur: difficulteJoueur, enregistrerPerformance: enregistrerPerformance,
    statsPerformances: statsPerformances, admin: admin, ouvrir: ouvrir,
    _memoire: function () { return memoire; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.QIDUEL_DEFIS_FOOT = api;
})(typeof window !== 'undefined' ? window : globalThis);

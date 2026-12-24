/* QIDUEL — Moteur de génération de défis football (PROMPT 012).
   Indépendant des interfaces : il lit la bibliothèque football (PROMPT 011),
   génère des défis normalisés sourcés, indices progressifs, difficulté 1-5,
   validation robuste, anti-répétition. Aucune donnée inventée : un défi n'est
   généré que si tous ses faits existent dans la bibliothèque avec source.
   Équité : `public` ne contient jamais la réponse ; le secret reste séparé,
   en online il devra vivre côté serveur (salons Supabase non branchés). */
(function (global) {
  var TJ = global.EMOVIE_TEXTE_JOUEUR || (typeof require !== 'undefined' ? require('./texte-joueur.js') : null);
  function texteJoueur(x) { return TJ ? TJ.nettoyer(x) : x; }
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

  function objet(v) { return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
  function tableau(v) { return Array.isArray(v) ? v : []; }
  function nombre(v, defaut) { var n = Number(v); return Number.isFinite(n) ? n : (defaut || 0); }
  function entier(v, min, max, defaut) {
    return Math.min(max, Math.max(min, Math.floor(nombre(v, defaut)))); }
  function chaine(v, max) { return typeof v === 'string' ? v.slice(0, max || 120) : ''; }
  function rngSain(rng) { var f = typeof rng === 'function' ? rng : Math.random;
    return function () { var x = nombre(f(), 0);
      return Math.min(0.999999, Math.max(0, x - Math.floor(x))); }; }
  function norm(s) {
    return (typeof s === 'string' || typeof s === 'number' ? String(s) : '')
      .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/['’`]/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function slug(s) { return norm(s).replace(/ /g, '-'); }
  function hash(s) { s = chaine(s, 1000); var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36); }
  function melanger(a, rngBrut) { a = tableau(a).slice(); var rng = rngSain(rngBrut);
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function choix(a, rngBrut) { a = tableau(a);
    return a.length ? a[Math.floor(rngSain(rngBrut)() * a.length)] : null; }
  function clubNom(j) { var c = j && F.parId(j.club); return c ? c.nom : null; }
  function ligueNom(j) { var c = j && F.parId(j.championnat); return c ? c.nom : null; }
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
  function difficulteJoueur(jBrut) {
    var j = objet(jBrut), score = 3;
    var club = F.parId(j.club);
    if (j.epoque !== 'actuel') score -= 1.2;
    if (club) score += (5 - nombre(club.force, 3)) * 0.9;
    if ((compteNat[j.nationalite] || 0) <= 3) score += 0.8;
    if (nombre(j.numero) && nombre(j.numero) <= 11) score -= 0.4;
    if (j.age != null && (nombre(j.age) <= 20 || nombre(j.age) >= 34)) score += 0.3;
    return Math.max(1, Math.min(5, Math.round(score)));
  }
  function difficulteClub(cBrut) { var c = objet(cBrut);
    return Math.max(1, Math.min(5,
      Math.round(3 + (5 - nombre(c.force, 3)) * 1.1 - (c.palmares ? 0.4 : 0)))); }

  var seq = 0;
  function defi(oBrut) {
    var o = objet(oBrut), rep0 = objet(o.reponse);
    var valeur = chaine(rep0.valeur, 200);
    var id = 'defi-' + hash(chaine(o.famille,40) + '|' + chaine(o.type,60) + '|'
      + valeur + '|' + chaine(o.question,500)) + '-' + (++seq);
    var indices = tableau(o.indices).filter(function (i) {
      return i && chaine(i.texte,300) && norm(i.texte).indexOf(norm(valeur)) < 0;
    }).map(function (i, k) { return { texte: chaine(i.texte,300),
      cout: entier(i.cout, 0, 1000, 10 + k * 10) || (10 + k * 10),
      niveau: chaine(i.niveau,30) || (k < 2 ? 'facile' : k < 4 ? 'intermediaire' : 'difficile') }; });
    var d = {
      id: id, famille: chaine(o.famille,40), type: chaine(o.type,60),
      format: chaine(o.format,40) || 'quiz-chrono',
      difficulte: DIFFICULTES[entier(o.difficulte,0,5,0)] || DIFFICULTES[3],
      question: chaine(o.question,500), indices: indices,
      choix: Array.isArray(o.choix) ? tableau(o.choix)
        .filter(function (x) { return chaine(x,120); }).map(function (x) { return chaine(x,120); }) : null,
      reponse: { valeur: valeur,
        aliases: aliasesPour(valeur).concat(tableau(rep0.aliases).map(norm)),
        type: chaine(rep0.type,30) || 'texte' },
      entites: tableau(o.entites).filter(function (x) { return chaine(x,140); }),
      source: o.source && typeof o.source === 'object' ? o.source : null,
      fiabilite: 'confirme', parametres: objet(o.parametres), pointsBase: 100
    };
    d.public = { id: d.id, famille: d.famille, type: d.type, format: d.format,
      difficulte: d.difficulte, question: d.question, choix: d.choix,
      indicesDisponibles: indices.length, pointsBase: 100 };
    return d;
  }
  function sourceDe(e) { if (!e || typeof e !== 'object' || !e.source
      || typeof e.source !== 'object') return null;
    return { nom: chaine(e.source.nom,200), date: chaine(e.source.date,40)
      || chaine(e.maj,40) || null, fiabilite: chaine(e.source.fiabilite,40) || 'confirme' }; }
  function fiable(e) { return !!(e && e.nom && sourceDe(e) && (!e.fiabilite || e.fiabilite === 'confirme')); }

  function filtrerJoueurs(pBrut) { var p = objet(pBrut);
    return F.JOUEURS.concat(F.LEGENDES).filter(function (j) {
      if (!fiable(j)) return false;
      if (p.nationalite && norm(j.nationalite) !== norm(p.nationalite)) return false;
      if (p.poste && j.poste !== p.poste) return false;
      if (p.club && norm(clubNom(j) || '') !== norm(p.club)) return false;
      if (p.competition && norm(ligueNom(j) || '') !== norm(p.competition)) return false;
      if (p.periode === 'actuel' && j.epoque !== 'actuel') return false;
      if (p.periode === 'legende' && j.epoque === 'actuel') return false;
      if (p.difficulte && difficulteJoueur(j) !== entier(p.difficulte,1,5,3)) return false;
      return true;
    });
  }
  function distracteurs(valeur, pool, n, rng) {
    return melanger(tableau(pool).filter(function (x) { return norm(x) !== norm(valeur); }), rng)
      .slice(0, entier(n, 0, 100, 0));
  }

  var GENERATEURS = {
    'joueur-mystere': function (p, rng) {
      var pool = filtrerJoueurs(p).filter(function (j) { return j.nationalite && j.poste; });
      var j = choix(pool, rng); if (!j) return null;
      var indices = [{ texte: 'Nationalité : ' + j.nationalite }, { texte: 'Poste : ' + (j.posteLabel || j.poste) }];
      if (j.club && clubNom(j)) indices.push({ texte: 'Club : ' + clubNom(j) + (ligueNom(j) ? ' (' + ligueNom(j) + ')' : '') });
      if (j.clubsHistoriques) indices.push({ texte: 'Clubs de sa carrière : ' + j.clubsHistoriques.join(', ') });
      if (j.age != null) indices.push({ texte: 'Âge : ' + j.age + ' ans' });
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
        question: 'Point commun : ' + trois.map(function (j) { return j.nom; }).join(', ') + ' jouent tous dans quel club ?',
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
        question: 'Qui est le plus jeune : ' + deux[0].nom + ' ou ' + deux[1].nom + ' ?',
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
        question: 'Classe ces joueurs du plus jeune au plus âgé : ' + cinq.map(function (j) { return j.nom; }).join(', ') + '. Noms séparés par des virgules.',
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
        question: 'Draft : il te faut un ' + label + ' (' + poste + '). Lequel de ces joueurs joue à ce poste ?',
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
  function reparerMemoire(brut) {
    var m = objet(brut);
    var chaines = function (v, max) { return tableau(v)
      .filter(function (x) { return chaine(x,140); })
      .map(function (x) { return chaine(x,140); }).slice(0, max); };
    return { defis: chaines(m.defis, 200), entites: chaines(m.entites, 400),
      familles: chaines(m.familles, 50),
      difficultes: tableau(m.difficultes)
        .map(function (x) { return entier(x,1,5,0); })
        .filter(function (x) { return x >= 1; }).slice(0, 50) };
  }
  function quarantaine(cle, brut) {
    try { if (global.localStorage && brut)
      global.localStorage.setItem(cle + ':quarantaine', brut); } catch (e) {}
  }
  function chargerMemoire() {
    var brut = null;
    try { brut = global.localStorage
      && global.localStorage.getItem('qiduel-defis-foot-historique'); } catch (e) {}
    if (brut) {
      try { var lu = JSON.parse(brut);
        if (!lu || typeof lu !== 'object' || Array.isArray(lu)) throw new Error('forme');
        memoire = reparerMemoire(lu);
      } catch (e) { quarantaine('qiduel-defis-foot-historique', brut);
        memoire = reparerMemoire(null); }
    }
    return memoire;
  }
  function sauverMemoire() {
    try { if (global.localStorage) global.localStorage.setItem('qiduel-defis-foot-historique', JSON.stringify(memoire)); } catch (e) {}
  }
  chargerMemoire();
  function enregistrer(dBrut) {
    var d = objet(dBrut);
    memoire = reparerMemoire(memoire);
    if (chaine(d.id,140)) memoire.defis = [d.id].concat(memoire.defis).slice(0, 200);
    memoire.entites = tableau(d.entites).filter(function (x) { return chaine(x,140); })
      .concat(memoire.entites).slice(0, 400);
    if (chaine(d.famille,40)) memoire.familles = [d.famille].concat(memoire.familles).slice(0, 50);
    var niv = entier(objet(d.difficulte).niveau,1,5,0);
    if (niv) memoire.difficultes = [niv].concat(memoire.difficultes).slice(0, 50);
    sauverMemoire();
  }
  function penalite(dBrut, historique) {
    var d = objet(dBrut), h = reparerMemoire(historique || memoire), pen = 0;
    if (h.defis.indexOf(d.id) >= 0) pen += 100;
    tableau(d.entites).forEach(function (e) { var i = h.entites.indexOf(e);
      if (i >= 0) pen += Math.max(1, 20 - i); });
    if (h.familles.slice(0, 2).indexOf(d.famille) >= 0) pen += 5;
    return pen;
  }

  var desactives = {}, signales = {};
  function reparerAdminMap(brut, numerique) {
    var out = {};
    Object.entries(objet(brut)).slice(0, 200).forEach(function (entree) {
      if (!chaine(entree[0],80)) return;
      out[chaine(entree[0],80)] = numerique
        ? Math.max(0, entier(entree[1],0,1000000,0)) : (entree[1] ? 1 : 0);
      if (!out[chaine(entree[0],80)]) delete out[chaine(entree[0],80)];
    });
    return out;
  }
  function chargerAdmin() {
    [['qiduel-defis-desactives', false], ['qiduel-defis-signales', true]]
      .forEach(function (cfg) {
        var brut = null, valeur = {};
        try { brut = global.localStorage && global.localStorage.getItem(cfg[0]); } catch (e) {}
        if (brut) { try { var lu = JSON.parse(brut);
            if (!lu || typeof lu !== 'object' || Array.isArray(lu)) throw new Error('forme');
            valeur = reparerAdminMap(lu, cfg[1]);
          } catch (e) { quarantaine(cfg[0], brut); valeur = {}; } }
        if (cfg[1]) signales = valeur; else desactives = valeur;
      });
  }
  chargerAdmin();

  function generer(paramsBrut, rngBrut) {
    var params = objet(paramsBrut), rng = rngSain(rngBrut);
    if (params.difficulte != null) params = Object.assign({}, params,
      { difficulte: entier(params.difficulte,1,5,3) });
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
      if (!d || !d.source || !objet(d.reponse).valeur) continue;
      if (params.difficulte && objet(d.difficulte).niveau !== params.difficulte && essai < 18) continue;
      if (params.nombreIndices != null) d.indices = tableau(d.indices)
        .slice(0, entier(params.nombreIndices,0,20,0));
      var pen = penalite(d, params.historique);
      if (pen < meilleurePen) { meilleur = d; meilleurePen = pen; }
      if (pen === 0) break;
    }
    if (meilleur && params.enregistrer !== false) enregistrer(meilleur);
    return meilleur;
  }
  function genererLot(nBrut, paramsBrut, rngBrut) {
    var params = objet(paramsBrut), rng = rngSain(rngBrut);
    var n = entier(nBrut, 0, 100, 0);
    var lot = [], historique = reparerMemoire(params.historique || memoire);
    for (var i = 0; i < n; i++) {
      var d = generer(Object.assign({}, params, { historique: historique, enregistrer: false }), rng);
      if (!d) break;
      lot.push(d);
      historique.defis.unshift(d.id);
      historique.entites = tableau(d.entites).concat(historique.entites).slice(0, 400);
      historique.familles.unshift(d.famille);
      enregistrer(d);
    }
    return lot;
  }
  function variantes(dBrut) {
    var d = objet(dBrut);
    return ['classique', 'chronometre', 'sans-indices', 'expert', 'equipes', 'survie'].map(function (v) {
      return { variante: v, defiId: chaine(d.id,140),
        indices: v === 'sans-indices' ? 0 : tableau(d.indices).length,
        tempsSecondes: v === 'chronometre' ? 20 : null, pointsBase: v === 'expert' ? 150 : 100 };
    });
  }

  function validerReponse(dBrut, reponse) {
    var d = objet(dBrut), repD = objet(d.reponse);
    if (!chaine(repD.valeur,200) || reponse == null
      || (typeof reponse !== 'string' && typeof reponse !== 'number'))
      return { correct: false, raison: 'réponse vide' };
    var r = norm(reponse);
    if (!r) return { correct: false, raison: 'réponse vide' };
    if (repD.type === 'ordre') {
      var attendu = chaine(repD.valeur,500).split(',').map(norm);
      var donne = String(reponse).slice(0,1000).split(',').map(norm).filter(Boolean);
      if (donne.length !== attendu.length) return { correct: false, raison: 'nombre d’éléments incorrect' };
      var okOrdre = attendu.every(function (a, i) {
        return donne[i] === a || aliasesPour(a).indexOf(donne[i]) >= 0;
      });
      return { correct: okOrdre, raison: okOrdre ? 'ordre exact' : 'ordre incorrect', attendu: repD.valeur };
    }
    var acceptes = tableau(repD.aliases).map(norm).concat([norm(repD.valeur)]);
    if (acceptes.indexOf(r) >= 0) return { correct: true, raison: 'réponse exacte ou alias reconnu', attendu: repD.valeur };
    return { correct: false, raison: 'réponse non reconnue, aucune approximation arbitraire', attendu: repD.valeur };
  }
  function points(dBrut, indicesUtilises, correct) {
    if (!correct) return 0;
    var d = objet(dBrut);
    var cout = tableau(d.indices).slice(0, entier(indicesUtilises,0,20,0))
      .reduce(function (s, i) { return s + Math.max(0, nombre(objet(i).cout)); }, 0);
    return Math.max(10, nombre(d.pointsBase, 100) - cout);
  }

  /* Performances locales : jamais d'ajustement des faits, seulement l'équilibrage. */
  var perfs = {};
  function reparerPerfs(brut) {
    var out = {};
    Object.entries(objet(brut)).slice(0, 200).forEach(function (entree) {
      if (!chaine(entree[0],80)) return;
      var p = objet(entree[1]);
      out[chaine(entree[0],80)] = {
        parties: Math.max(0, entier(p.parties,0,1000000,0)),
        reussites: Math.max(0, entier(p.reussites,0,1000000,0)),
        tempsMs: Math.max(0, nombre(p.tempsMs)),
        indices: Math.max(0, entier(p.indices,0,1000000,0)),
        tentatives: Math.max(0, entier(p.tentatives,0,1000000,0)),
        abandons: Math.max(0, entier(p.abandons,0,1000000,0)) };
    });
    return out;
  }
  (function chargerPerfs() {
    var brut = null;
    try { brut = global.localStorage && global.localStorage.getItem('qiduel-defis-perfs'); }
    catch (e) {}
    if (!brut) return;
    try { var lu = JSON.parse(brut);
      if (!lu || typeof lu !== 'object' || Array.isArray(lu)) throw new Error('forme');
      perfs = reparerPerfs(lu);
    } catch (e) { quarantaine('qiduel-defis-perfs', brut); perfs = {}; }
  })();
  function enregistrerPerformance(dBrut, resBrut) {
    var d = objet(dBrut), res = objet(resBrut);
    if (!chaine(d.type,80)) return null;
    perfs = reparerPerfs(perfs);
    var p = perfs[d.type] || { parties: 0, reussites: 0, tempsMs: 0, indices: 0, tentatives: 0, abandons: 0 };
    p.parties++; if (res.correct) p.reussites++;
    p.tempsMs += Math.max(0, nombre(res.tempsMs));
    p.indices += Math.max(0, entier(res.indices,0,100,0));
    p.tentatives += Math.max(0, entier(res.tentatives,0,100,1)) || 1;
    if (res.abandon) p.abandons++;
    perfs[d.type] = p;
    try { if (global.localStorage) global.localStorage.setItem('qiduel-defis-perfs', JSON.stringify(perfs)); } catch (e) {}
    return p;
  }
  function statsPerformances() {
    perfs = reparerPerfs(perfs);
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
        desactive: !!desactives[t], signale: Math.max(0, entier(signales[t],0,1000000,0)),
        perf: statsPerformances()[t] || null };
    }); },
    desactiver: function (type, oui) {
      if (!GENERATEURS[type]) return false;
      desactives = reparerAdminMap(desactives, false);
      if (oui) desactives[type] = 1; else delete desactives[type];
      try { if (global.localStorage) global.localStorage.setItem('qiduel-defis-desactives', JSON.stringify(desactives)); } catch (e) {}
      return !desactives[type];
    },
    signaler: function (type) {
      if (!GENERATEURS[type]) return 0;
      signales = reparerAdminMap(signales, true);
      signales[type] = Math.max(0, entier(signales[type],0,1000000,0)) + 1;
      try { if (global.localStorage) global.localStorage.setItem('qiduel-defis-signales', JSON.stringify(signales)); } catch (e) {}
      return signales[type];
    },
    tester: function (type, rng) { return generer({ type: type, enregistrer: false }, rng); },
    stats: statsPerformances
  };

  /* ---------- Interface jouable locale : Joueur mystère & défis générés ---------- */
  function esc(s) { return String(s == null ? '—' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var partie = null;
  function joueursLocaux() {
    try { var n = JSON.parse(global.localStorage.getItem('qiduel-joueurs-locaux') || '[]');
      if (!Array.isArray(n)) return ['Joueur 1', 'Joueur 2'];
      var vus = {}, out = [];
      n.forEach(function (x) { if (typeof x !== 'string') return;
        var nom = x.trim().slice(0, 20), cle = nom.toLowerCase();
        if (nom && !vus[cle]) { vus[cle] = 1; out.push(nom); } });
      return out.length ? out : ['Joueur 1', 'Joueur 2'];
    } catch (e) { return ['Joueur 1', 'Joueur 2']; }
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
      Object.keys(FAMILLES).map(function (k) { return '<option value="' + esc(k) + '">' + esc(FAMILLES[k]) + '</option>'; }).join('') + '</select></label>' +
      '<label>Difficulté<select id="df-diff"><option value="">Toutes</option>' +
      DIFFICULTES.slice(1).map(function (d) { return '<option value="' + entier(d.niveau,1,5,3) + '">' + entier(d.niveau,1,5,3) + ' · ' + esc(d.label) + '</option>'; }).join('') + '</select></label></div>' +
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
          (t.signale ? ' · signalé ×' + entier(t.signale,0,1000000,0) : '') +
          (t.perf ? ' · réussite ' + nombre(t.perf.tauxReussite) + ' % sur ' + entier(t.perf.parties,0,1000000,0) : '') + '</span><b>' + esc(t.type) + '</b>' +
          '<span><button class="suggestion" type="button" data-test="' + esc(t.type) + '">Tester</button>' +
          '<button class="suggestion" type="button" data-signal="' + esc(t.type) + '">Signaler</button>' +
          '<button class="suggestion" type="button" data-toggle="' + esc(t.type) + '">' + (t.desactive ? 'Réactiver' : 'Désactiver') + '</button></span></div>';
      }).join('') + '<div id="df-test"></div>';
    zone.querySelectorAll('[data-test]').forEach(function (b) { b.onclick = function () {
      var d = admin.tester(b.dataset.test);
      zone.querySelector('#df-test').innerHTML = d ? '<p><b>Test ' + esc(d.type) + '</b> · ' + esc(d.question) +
        '<br>Réponse : ' + esc(objet(d.reponse).valeur) + '<br>Source : ' + esc(objet(d.source).nom) + ' · ' + esc(objet(d.source).date || '') + '</p>' : '<p>Aucun défi fiable générable pour ce type.</p>';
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
    var indicesVus = 0, debut = Date.now(), repondu = false;
    function rendre(message) {
      f.innerHTML = '<p>Manche ' + (partie.manche + 1) + '/' + partie.defis.length + ' · 📱 Au tour de <b>' + esc(joueur.nom) + '</b> · ' +
        esc(FAMILLES[d.famille]) + ' · difficulté ' + entier(objet(d.difficulte).niveau,1,5,3) + ' ' + esc(objet(d.difficulte).label) + '</p>' +
        '<h3>' + esc(d.question) + '</h3>' +
        tableau(d.indices).slice(0, indicesVus).map(function (i) { return '<p>💡 ' + esc(objet(i).texte) + ' <small>(−' + Math.max(0,nombre(objet(i).cout)) + ' pts)</small></p>'; }).join('') +
        (message ? '<p role="status">' + esc(message) + '</p>' : '') +
        (tableau(d.choix).length ? '<div class="foot-meca">' + tableau(d.choix).map(function (c) {
          return '<button class="suggestion" type="button" data-choix="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div>' : '') +
        '<input class="rech-input" id="df-reponse" type="text" autocomplete="off" placeholder="Ta réponse">' +
        '<button class="btn btn-local" type="button" id="df-valider">Valider</button> ' +
        (indicesVus < tableau(d.indices).length ? '<button class="suggestion" type="button" id="df-indice">Indice suivant (−' + Math.max(0,nombre(objet(tableau(d.indices)[indicesVus]).cout)) + ' pts)</button> ' : '') +
        '<button class="suggestion" type="button" id="df-passer">Passer</button>' +
        '<p>' + partie.joueurs.map(function (j) { return esc(j.nom) + ' : ' + nombre(j.score) + ' pts'; }).join(' · ') + '</p>' +
        '<button class="fermer" type="button" id="df-fermer">Fermer</button>';
      f.querySelector('#df-fermer').onclick = function () { fermer(f); };
      var bi = f.querySelector('#df-indice');
      if (bi) bi.onclick = function () { indicesVus++; rendre(); };
      f.querySelectorAll('[data-choix]').forEach(function (b) { b.onclick = function () { repondre(b.dataset.choix); }; });
      f.querySelector('#df-valider').onclick = function () { repondre(f.querySelector('#df-reponse').value); };
      f.querySelector('#df-passer').onclick = function () { repondre('', true); };
    }
    function repondre(valeur, abandon) {
      if (repondu) return; repondu = true;
      var v = validerReponse(d, valeur);
      var pts = points(d, indicesVus, v.correct);
      joueur.score = nombre(joueur.score) + pts;
      enregistrerPerformance(d, { correct: v.correct, tempsMs: Date.now() - debut, indices: indicesVus, abandon: !!abandon });
      f.innerHTML = '<h3>' + (v.correct ? '✅ Bonne réponse, +' + pts + ' pts' : '❌ ' + (abandon ? 'Manche passée' : 'Raté')) + '</h3>' +
        '<p>Réponse : <b>' + esc(objet(d.reponse).valeur) + '</b></p>' +
        '<button class="btn btn-local" type="button" id="df-suite">Manche suivante</button>';
      var suiteFaite = false;
      f.querySelector('#df-suite').onclick = function () {
        if (suiteFaite) return; suiteFaite = true; partie.manche++; ecranManche(f); };
    }
    rendre();
  }
  function ecranFin(f) {
    if (!partie || !tableau(partie.joueurs).length) return ecranConfig(f);
    var classement = partie.joueurs.slice()
      .sort(function (a, b) { return nombre(b.score) - nombre(a.score); });
    f.innerHTML = '<h2>🏆 Résultats des défis foot</h2><ol class="classement-partie">' +
      classement.map(function (j, i) { return '<li><span>' + (i + 1) + '. ' + esc(j.nom) + '</span><b>' + nombre(j.score) + ' pts</b></li>'; }).join('') + '</ol>' +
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
    _memoire: function () { return memoire; }, _reparerMemoire: reparerMemoire };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.QIDUEL_DEFIS_FOOT = api;
})(typeof window !== 'undefined' ? window : globalThis);

'use strict';
/* eMovie : The Game — 43 mini-jeux football (PROMPT 014).
   Moteurs partagés par famille, règles propres à chaque jeu, partie locale
   complète bout en bout. Logique pure testable (créerPartie/appliquerAction),
   interface dans le même module, chargée à la demande.
   Faits : uniquement la bibliothèque football sourcée + moteur de défis.
   Valeurs de construction = points de jeu, jamais valeur marchande réelle.
   Online : contrat seulement, serveur Supabase non branché, aucun faux salon. */
(function (global) {
  var TJ = global.EMOVIE_TEXTE_JOUEUR || (typeof require !== 'undefined' ? require('./texte-joueur.js') : null);
  function texteJoueur(x) { return TJ ? TJ.nettoyer(x) : x; }
  var F = global.QIDUEL_FOOT, D = global.QIDUEL_DEFIS_FOOT, CAT = global.QIDUEL_CATALOGUE;
  if (typeof require !== 'undefined') {
    try { F = F || require('./football.js'); } catch (e) {}
    try { D = D || require('./defis-foot.js'); } catch (e) {}
    try { CAT = CAT || require('./catalogue.js'); } catch (e) {}
  }
  if (!F || !CAT) { global.EMOVIE_JEUX_FOOT = { indisponible: true }; return; }

  var JEUX43 = CAT.JEUX.filter(function (j) { return j.numeroFoot; })
    .sort(function (a, b) { return a.numeroFoot - b.numeroFoot; });
  var PAR_ID = {}; JEUX43.forEach(function (j) { PAR_ID[j.id] = j; });

  function rngSeed(seed) { var s = (seed >>> 0) || 123456789; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
  function objet(v) { return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
  function tableau(v) { return Array.isArray(v) ? v : []; }
  function nombre(v, defaut) { var n = Number(v); return Number.isFinite(n) ? n : (defaut || 0); }
  function entier(v, min, max, defaut) {
    return Math.min(max, Math.max(min, Math.floor(nombre(v, defaut)))); }
  function chaine(v, max) { return typeof v === 'string' ? v.slice(0, max || 120) : ''; }
  function rngSain(rng) { var f = typeof rng === 'function' ? rng : Math.random;
    return function () { var x = nombre(f(), 0); return Math.min(0.999999, Math.max(0, x - Math.floor(x))); }; }
  function melanger(a, rngBrut) { a = tableau(a).slice(); var rng = rngSain(rngBrut);
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function choix(a, rngBrut) { a = tableau(a);
    return a.length ? a[Math.floor(rngSain(rngBrut)() * a.length)] : null; }
  function norm(s) { return D ? D.normaliser(s) : String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }
  function clubNom(j) { var c = F.parId(j.club); return c ? c.nom : null; }
  function valeurJeu(j) { var c = F.parId(j.club); var v = (c ? c.force : 3) * 18 + (j.numero && j.numero <= 11 ? 14 : 0) + (j.age >= 24 && j.age <= 30 ? 10 : 0); return Math.round(v); }
  var ACTUELS = F.JOUEURS.filter(function (j) { return j.club && j.poste && j.nationalite; });
  var LEGENDES = F.LEGENDES.slice();
  var CLUBS_PAL = F.CLUBS.filter(function (c) { return c.palmares; });

  /* ---------- génération des étapes par jeu ---------- */
  function etapeReponse(joueur, titre, texte, reponse, choixListe, indices, points) {
    return { type: 'reponse', joueur: joueur, titre: titre, texte: texte, reponse: reponse,
      choix: choixListe || null, indices: indices || [], pointsBase: points || 100 };
  }
  function defiEtape(joueur, type, rng, diff) {
    var d = D && D.generer({ type: type, difficulte: diff || undefined, enregistrer: false }, rng);
    if (!d) d = D && D.generer({ type: type, enregistrer: false }, rng);
    if (!d) return null;
    return etapeReponse(joueur, 'Défi sourcé', d.question, d.reponse.valeur, d.choix,
      d.indices.map(function (i) { return i.texte; }), 100);
  }
  function affirmation(rng, forceVrai) {
    var j = choix(ACTUELS, rng), vrai = forceVrai != null ? forceVrai : rng() < 0.5;
    var genres = ['club', 'nationalite', 'poste', 'age'];
    var g = choix(genres, rng), texte, reponse;
    if (g === 'club') { var c = vrai ? clubNom(j) : choix(F.CLUBS.filter(function (x) { return x.id !== j.club; }), rng).nom;
      texte = j.nom + ' joue à ' + c + ' au snapshot 2026/27.'; }
    else if (g === 'nationalite') { var n = vrai ? j.nationalite : choix(ACTUELS.filter(function (x) { return x.nationalite !== j.nationalite; }), rng).nationalite;
      texte = j.nom + ' est de nationalité ' + n + '.'; }
    else if (g === 'poste') { var p = vrai ? j.poste : choix(F.POSTES.filter(function (x) { return x.code !== j.poste; }), rng).code;
      texte = j.nom + ' joue au poste ' + p + ' au snapshot.'; }
    else { var a = vrai ? j.age : (j.age || 25) + (rng() < 0.5 ? 3 : -3);
      texte = j.nom + ' a ' + a + ' ans au snapshot 2026/27.'; }
    return { texte: texte, vrai: vrai, source: j.source };
  }

  var GENERATEURS = {};
  function defisSerie(types, manches) {
    return function (ctx) {
      var etapes = [];
      for (var m = 0; m < manches; m++) {
        var e = defiEtape(m % ctx.joueurs.length, types[m % types.length], ctx.rng, ctx.difficulte);
        if (e) { e.titre = 'Manche ' + (m + 1) + ' · ' + e.titre; etapes.push(e); }
      }
      return etapes;
    };
  }
  GENERATEURS['foot-qui-est-ce'] = defisSerie(['joueur-mystere'], 5);
  GENERATEURS['foot-club-mystere'] = defisSerie(['club-palmares'], 5);
  GENERATEURS['foot-plus-ou-moins'] = defisSerie(['comparaison-clubs', 'comparaison-age', 'comparaison-stades'], 6);
  GENERATEURS['foot-meilleur-connaisseur'] = function (ctx) {
    var types = ['joueur-mystere', 'club-palmares', 'point-commun', 'comparaison-clubs', 'carriere-legende', 'memoire-record'];
    return types.map(function (t, m) {
      var e = defiEtape(m % ctx.joueurs.length, t, ctx.rng, Math.min(5, 1 + m));
      if (e) e.titre = 'Niveau ' + (m + 1) + '/6 · difficulté croissante';
      return e;
    }).filter(Boolean);
  };
  GENERATEURS['foot-carriere-mystere'] = function (ctx) {
    return [0, 1, 2, 3, 4].map(function (m) {
      var j = choix(LEGENDES, ctx.rng);
      var clubs = melanger(j.clubsHistoriques, ctx.rng);
      return etapeReponse(m % ctx.joueurs.length, 'Carrière dans le désordre',
        'Clubs mélangés : ' + clubs.join(' · ') + '. Qui est ce joueur ? Période : ' + j.epoque + '.',
        j.nom, melanger([j.nom].concat(melanger(LEGENDES.filter(function (x) { return x.id !== j.id; }), ctx.rng).slice(0, 3).map(function (x) { return x.nom; })), ctx.rng),
        ['Nationalité : ' + j.nationalite, 'Palmarès : ' + j.palmares]);
    });
  };
  GENERATEURS['foot-joueur-intrus'] = function (ctx) {
    var criteres = [
      { label: function (v) { return 'même club au snapshot : ' + v; }, cle: function (j) { return clubNom(j); } },
      { label: function (v) { return 'même nationalité : ' + v; }, cle: function (j) { return j.nationalite; } },
      { label: function (v) { return 'même poste : ' + v; }, cle: function (j) { return j.poste; } }];
    return [0, 1, 2, 3, 4].map(function (m) {
      var cr = criteres[m % criteres.length];
      var groupes = {};
      ACTUELS.forEach(function (j) { var k = cr.cle(j); if (k) (groupes[k] = groupes[k] || []).push(j); });
      var cles = Object.keys(groupes).filter(function (k) { return groupes[k].length >= 3; });
      var cle = choix(cles, ctx.rng);
      var trois = melanger(groupes[cle], ctx.rng).slice(0, 3);
      var intrus = choix(ACTUELS.filter(function (j) { return cr.cle(j) !== cle; }), ctx.rng);
      return etapeReponse(m % ctx.joueurs.length, 'Trouve l’intrus',
        'Catégorie annoncée : ' + cr.label(cle) + '. Lequel de ces joueurs ne la respecte pas ?',
        intrus.nom, melanger(trois.map(function (j) { return j.nom; }).concat([intrus.nom]), ctx.rng),
        ['Vérifie la catégorie, pas la réputation.']);
    });
  };
  GENERATEURS['foot-devine-transfert'] = function (ctx) {
    var questions = ['joueur', 'vendeur', 'acheteur'];
    return [0, 1, 2, 3, 4, 5].map(function (m) {
      var j = choix(LEGENDES.filter(function (x) { return x.clubsHistoriques.length >= 2; }), ctx.rng);
      var i = Math.floor(ctx.rng() * (j.clubsHistoriques.length - 1));
      var de = j.clubsHistoriques[i], vers = j.clubsHistoriques[i + 1], q = questions[m % 3];
      if (q === 'joueur') return etapeReponse(m % ctx.joueurs.length, 'Devine le transfert',
        'Parcours : ' + de + ' → ' + vers + '. Quel joueur a suivi ce parcours ? Période : ' + j.epoque + '.',
        j.nom, melanger([j.nom].concat(melanger(LEGENDES.filter(function (x) { return x.id !== j.id; }), ctx.rng).slice(0, 3).map(function (x) { return x.nom; })), ctx.rng),
        ['Nationalité : ' + j.nationalite]);
      var cible = q === 'vendeur' ? de : vers;
      var autres = melanger(LEGENDES.flatMap(function (x) { return x.clubsHistoriques; }).filter(function (c) { return c !== cible; }), ctx.rng).slice(0, 3);
      return etapeReponse(m % ctx.joueurs.length, 'Devine le transfert',
        j.nom + ' : ' + (q === 'vendeur' ? 'de quel club part-il avant de rejoindre ' + vers + ' ?' : 'quel club rejoint-il après ' + de + ' ?'),
        cible, melanger([cible].concat(autres), ctx.rng), ['Période : ' + j.epoque]);
    });
  };
  GENERATEURS['foot-stats-mysteres'] = function (ctx) {
    return [0, 1, 2, 3, 4].map(function (m) {
      if (m % 2 === 0) { var e = defiEtape(m % ctx.joueurs.length, 'club-palmares', ctx.rng); if (e) { e.titre = 'Chiffres mystères'; return e; } }
      var j = choix(ACTUELS.filter(function (x) { return x.numero && x.age; }), ctx.rng);
      return etapeReponse(m % ctx.joueurs.length, 'Chiffres mystères',
        'Numéro ' + j.numero + ', ' + j.age + ' ans au snapshot, poste ' + j.poste + ', club ' + clubNom(j) + '. Qui est-ce ?',
        j.nom, melanger([j.nom].concat(melanger(ACTUELS.filter(function (x) { return x.club === j.club && x.id !== j.id; }), ctx.rng).slice(0, 3).map(function (x) { return x.nom; })), ctx.rng),
        ['Nationalité : ' + j.nationalite]);
    }).filter(Boolean);
  };
  GENERATEURS['foot-vrai-ou-faux'] = function (ctx) {
    return [0, 1, 2, 3, 4, 5].map(function (m) {
      var a = affirmation(ctx.rng);
      return etapeReponse(m % ctx.joueurs.length, 'Vrai ou faux ?', a.texte, a.vrai ? 'Vrai' : 'Faux', ['Vrai', 'Faux'], []);
    });
  };
  GENERATEURS['foot-10-secondes'] = function (ctx) {
    var etapes = defisSerie(['joueur-mystere', 'club-palmares', 'comparaison-age', 'point-commun', 'stade-mystere', 'competition-mystere'], 8)(ctx);
    etapes.forEach(function (e) { e.tempsSec = 10; e.titre = '⏱ 10 secondes · ' + e.titre; });
    return etapes;
  };
  GENERATEURS['foot-dernier-survivant'] = function (ctx) {
    var etapes = defisSerie(['joueur-mystere', 'club-palmares', 'comparaison-clubs', 'point-commun'], ctx.joueurs.length * 3)(ctx);
    etapes.forEach(function (e) { e.eliminationSiErreur = true; e.titre = '💀 ' + e.titre; });
    return etapes;
  };
  GENERATEURS['foot-defi-miroir'] = function (ctx) {
    var etapes = [];
    for (var m = 0; m < 3; m++) {
      var base = defiEtape(0, ['joueur-mystere', 'club-palmares', 'comparaison-age'][m], ctx.rng);
      if (!base) continue;
      ctx.joueurs.forEach(function (_, ji) {
        var e = JSON.parse(JSON.stringify(base)); e.joueur = ji; e.miroir = m; e.tempsSec = 20;
        e.titre = '🪞 Miroir ' + (m + 1) + '/3 · même défi pour tous'; etapes.push(e);
      });
    }
    return etapes;
  };

  /* --- secret / bluff --- */
  function etapesSecret(ctx, secretParJoueur, consigneIndice, questionVote, scoreVote, options) {
    options = options || {};
    var etapes = [];
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'secret', joueur: ji, titre: 'Ton secret', texte: secretParJoueur(ji) });
    });
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'texte', joueur: ji, titre: 'Ton indice', texte: consigneIndice, champ: 'indice', max: 80,
        nomInterdit: options.nomInterdit || null });
    });
    if (options.discussion) etapes.push({ type: 'discussion', joueur: -1, titre: 'Discussion',
      texte: 'Lisez les indices à voix haute, posez des questions et défendez-vous. Ne dites jamais le nom du joueur secret. Quand tout le monde a parlé, touchez Continuer pour voter en secret.' });
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'vote', joueur: ji, titre: 'Vote', texte: questionVote, cible: 'joueur',
        groupeVote: 'secret', resoudreApres: ji === ctx.joueurs.length - 1, scoreVote: scoreVote });
    });
    return etapes;
  }
  GENERATEURS['foot-undercover'] = function (ctx) {
    var paires = [['Real Madrid', 'FC Barcelone'], ['Premier League', 'LaLiga'], ['Gardien de but', 'Avant-centre'],
      ['Ligue des champions', 'Coupe du monde'], ['Penalty', 'Coup franc'], ['Derby', 'Classico']];
    var paire = choix(paires, ctx.rng);
    var infiltré = Math.floor(ctx.rng() * ctx.joueurs.length);
    ctx.secret = { infiltré: infiltré, mot: paire[0], motInfiltré: paire[1] };
    return etapesSecret(ctx, function (ji) { return 'Ton mot secret : ' + (ji === infiltré ? paire[1] : paire[0]) + '. Ne le dis jamais.'; },
      'Donne un indice sur ton mot, sans le prononcer.', 'Qui est l’infiltré au mot différent ?',
      { ciblePoints: 0, bonVote: 100, cibleSurvit: 150 });
  };
  GENERATEURS['foot-imposteur'] = function (ctx) {
    var sujet = choix(ACTUELS, ctx.rng);
    var imposteur = Math.floor(ctx.rng() * ctx.joueurs.length);
    ctx.secret = { infiltré: imposteur, sujet: sujet.nom };
    return etapesSecret(ctx, function (ji) { return ji === imposteur
      ? 'Tu es l’imposteur : tu ne connais pas le joueur secret. Bluffe !'
      : 'Joueur secret : ' + sujet.nom + ' (' + clubNom(sujet) + '). Ne dis jamais son nom.'; },
      'Donne un indice sur le joueur secret, sans son nom ni son prénom.', 'Qui est l’imposteur ?',
      { ciblePoints: 0, bonVote: 100, cibleSurvit: 150 }, { discussion: true, nomInterdit: sujet.nom });
  };
  GENERATEURS['foot-joueur-fantome'] = function (ctx) {
    var j = choix(ACTUELS, ctx.rng);
    var indices = ['Nationalité : ' + j.nationalite, 'Poste : ' + (j.posteLabel || j.poste),
      'Club : ' + clubNom(j), 'Âge au snapshot : ' + j.age + ' ans', 'Numéro : ' + (j.numero || '—')];
    var etapes = [];
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'secret', joueur: ji, titre: 'Ton fragment', texte: 'Ton indice exclusif : ' + indices[ji % indices.length] + '. Partage-le à voix haute.' });
    });
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push(etapeReponse(ji, 'Qui est le fantôme ?', 'En croisant tous les indices partagés, qui est ce joueur ?',
        j.nom, melanger([j.nom].concat(melanger(ACTUELS.filter(function (x) { return x.id !== j.id; }), ctx.rng).slice(0, 3).map(function (x) { return x.nom; })), ctx.rng), []));
    });
    return etapes;
  };
  GENERATEURS['foot-qui-ment'] = function (ctx) {
    var etapes = [];
    ctx.joueurs.forEach(function (_, presentateur) {
      var a = affirmation(ctx.rng);
      etapes.push({ type: 'secret', joueur: presentateur, titre: 'Ton affirmation',
        texte: 'Lis à voix haute : « ' + a.texte + ' » Tu sais qu’elle est ' + (a.vrai ? 'VRAIE' : 'FAUSSE') + '. Défends-la.' });
      ctx.joueurs.forEach(function (_, ji) {
        if (ji === presentateur) return;
        etapes.push({ type: 'vote', joueur: ji, titre: 'Vrai ou faux ?', texte: '« ' + a.texte + ' »',
          cible: 'option', options: ['Vrai', 'Faux'], groupeVote: 'ment-' + presentateur,
          presentateur: presentateur, bonneOption: a.vrai ? 'Vrai' : 'Faux',
          resoudreApres: false, scoreVote: { bonVote: 60, presentateurParTrompe: 40 } });
      });
      etapes[etapes.length - 1].resoudreApres = true;
    });
    return etapes;
  };
  GENERATEURS['foot-faux-expert'] = function (ctx) {
    var etapes = [];
    ctx.joueurs.forEach(function (_, expert) {
      var a = affirmation(ctx.rng, false);
      etapes.push({ type: 'secret', joueur: expert, titre: 'Fausse information',
        texte: 'Vends cette affirmation FAUSSE comme une vérité d’expert : « ' + a.texte + ' »' });
      etapes.push({ type: 'texte', joueur: expert, titre: 'Ton plaidoyer', texte: 'Écris ton argument d’expert (à lire à voix haute).', champ: 'argument', max: 140 });
      ctx.joueurs.forEach(function (_, ji) {
        if (ji === expert) return;
        etapes.push({ type: 'vote', joueur: ji, titre: 'Tu y crois ?', texte: '« ' + a.texte + ' »',
          cible: 'option', options: ['Vrai', 'Faux'], groupeVote: 'expert-' + expert,
          presentateur: expert, bonneOption: 'Faux', scoreVote: { bonVote: 60, presentateurParTrompe: 50 } });
      });
      etapes[etapes.length - 1].resoudreApres = true;
    });
    return etapes;
  };
  GENERATEURS['foot-detective'] = function (ctx) {
    var etapes = [];
    var suspects = melanger(ACTUELS, ctx.rng).slice(0, 4);
    var cible = choix(suspects, ctx.rng);
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'detective', joueur: ji, titre: 'Enquête',
        texte: 'Suspects : ' + suspects.map(function (s) { return s.nom; }).join(' · ') + '. Pose jusqu’à 3 questions, puis accuse.',
        questions: [
          { q: 'Quelle est sa nationalité ?', r: cible.nationalite },
          { q: 'Quel est son poste ?', r: cible.posteLabel || cible.poste },
          { q: 'Dans quel club joue-t-il ?', r: clubNom(cible) },
          { q: 'Quel âge a-t-il au snapshot ?', r: cible.age + ' ans' }],
        maxQuestions: 3, reponse: cible.nom,
        choix: melanger(suspects.map(function (s) { return s.nom; }), ctx.rng), pointsBase: 120 });
    });
    return etapes;
  };
  GENERATEURS['foot-mot-interdit'] = function (ctx) {
    var etapes = [];
    ctx.joueurs.forEach(function (_, donneur) {
      var j = choix(ACTUELS, ctx.rng);
      var interdits = [j.nom.split(' ').pop(), clubNom(j), j.nationalite].filter(Boolean);
      etapes.push({ type: 'secret', joueur: donneur, titre: 'À faire deviner',
        texte: 'Fais deviner : ' + j.nom + '. Mots interdits : ' + interdits.join(', ') + '.' });
      etapes.push({ type: 'texte', joueur: donneur, titre: 'Ton indice', texte: 'Un indice sans les mots interdits ni le nom.',
        champ: 'indice', max: 100, interdits: interdits.concat([j.nom]) });
      ctx.joueurs.forEach(function (_, ji) {
        if (ji === donneur) return;
        etapes.push(etapeReponse(ji, 'Devine', 'D’après l’indice partagé, qui est ce joueur ?',
          j.nom, melanger([j.nom].concat(melanger(ACTUELS.filter(function (x) { return x.id !== j.id; }), ctx.rng).slice(0, 3).map(function (x) { return x.nom; })), ctx.rng), []));
        etapes[etapes.length - 1].donneur = donneur;
      });
    });
    return etapes;
  };

  /* --- classement / estimation --- */
  function classementFactuel(ctx, items, critereLabel, valeur) {
    var ordre = items.slice().sort(function (a, b) { return valeur(b) - valeur(a); });
    return ctx.joueurs.map(function (_, ji) {
      return { type: 'classement', joueur: ji, titre: 'Classe du plus grand au plus petit',
        texte: critereLabel + ' — touche les noms dans ton ordre, position par position.',
        items: melanger(items.map(function (x) { return x.nom; }), ctx.rng),
        ordreAttendu: ordre.map(function (x) { return x.nom; }), factuel: true };
    });
  }
  GENERATEURS['foot-timeline'] = function (ctx) {
    var items = melanger(LEGENDES, ctx.rng).slice(0, 5).map(function (j) {
      return { nom: j.nom + ' (' + j.epoque + ')', annee: parseInt(j.epoque, 10) || 9999, brut: j.nom };
    });
    var ordre = items.slice().sort(function (a, b) { return a.annee - b.annee; });
    return ctx.joueurs.map(function (_, ji) {
      return { type: 'classement', joueur: ji, titre: 'Ordre chronologique',
        texte: 'Classe ces légendes du début de carrière le plus ancien au plus récent.',
        items: melanger(items.map(function (x) { return x.nom; }), ctx.rng),
        ordreAttendu: ordre.map(function (x) { return x.nom; }), factuel: true };
    });
  };
  GENERATEURS['foot-blind-ranking'] = function (ctx) {
    var pool = melanger(ACTUELS.filter(function (j) { return j.age; }), ctx.rng);
    var cinq = [], ages = {};
    pool.forEach(function (j) { if (cinq.length < 5 && !ages[j.age]) { ages[j.age] = 1; cinq.push(j); } });
    var ordre = cinq.slice().sort(function (a, b) { return b.age - a.age; }).map(function (j) { return j.nom; });
    var etapes = [];
    ctx.joueurs.forEach(function (_, ji) {
      cinq.forEach(function (j, k) {
        etapes.push({ type: 'blind', joueur: ji, titre: 'Blind Ranking ' + (k + 1) + '/5',
          texte: 'Place ' + j.nom + ' (' + clubNom(j) + ') dans ton classement du plus âgé (1) au plus jeune (5). Position définitive, tu ne connais pas les suivants.',
          item: j.nom, positions: 5, ordreAttendu: ordre, groupeBlind: 'blind-' + ji,
          dernier: k === 4 });
      });
    });
    return etapes;
  };
  GENERATEURS['foot-top5-secret'] = function (ctx) {
    var pool = melanger(ACTUELS, ctx.rng).slice(0, 10).map(function (j) { return j.nom; });
    var etapes = [];
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'classement', joueur: ji, titre: 'Ton Top 5 secret',
        texte: 'Classe tes 5 préférés parmi ces 10, en secret. Les autres tenteront de deviner ton classement.',
        items: pool, choisir: 5, secretClassement: true, groupeTop5: ji });
    });
    ctx.joueurs.forEach(function (_, ji) {
      var cible = (ji + 1) % ctx.joueurs.length;
      etapes.push({ type: 'classement', joueur: ji, titre: 'Devine son Top 5',
        texte: 'Devine le Top 5 secret du joueur suivant. Subjectif : points selon la proximité.',
        items: pool, choisir: 5, devinerTop5De: cible });
    });
    return etapes;
  };
  GENERATEURS['foot-classement-impossible'] = function (ctx) {
    var pool = melanger(CLUBS_PAL, ctx.rng), cinq = [], titres = {};
    pool.forEach(function (c) { if (cinq.length < 5 && !titres[c.palmares.championnats]) { titres[c.palmares.championnats] = 1; cinq.push(c); } });
    var etapes = classementFactuel(ctx, cinq, 'Titres de champion (palmarès vérifié fin 2025-26)',
      function (c) { return c.palmares.championnats; });
    etapes.forEach(function (e) { e.titre = '🧗 Classement impossible'; e.tempsSec = 45; });
    return etapes;
  };
  GENERATEURS['foot-classement-collectif'] = function (ctx) {
    var pool = melanger(ACTUELS, ctx.rng).slice(0, 5).map(function (j) { return j.nom; });
    return ctx.joueurs.map(function (_, ji) {
      return { type: 'classement', joueur: ji, titre: 'Ton classement subjectif',
        texte: 'Classe ces joueurs selon ton goût. Le consensus du groupe servira de référence, pas une vérité statistique.',
        items: pool, collectif: true };
    });
  };
  GENERATEURS['foot-valeur-cachee'] = function (ctx) {
    return [0, 1, 2, 3, 4].map(function (m) {
      var genre = m % 3, texte, valeur, unite;
      if (genre === 0) { var s = choix(F.STADES, ctx.rng); texte = 'Capacité usuelle du stade ' + s.nom + ' (' + s.ville + ') ?'; valeur = s.capacite; unite = 'places'; }
      else if (genre === 1) { var c = choix(CLUBS_PAL, ctx.rng); texte = 'Titres de champion de ' + c.nom + ' (palmarès vérifié fin 2025-26) ?'; valeur = c.palmares.championnats; unite = 'titres'; }
      else { var j = choix(ACTUELS.filter(function (x) { return x.age; }), ctx.rng); texte = 'Âge de ' + j.nom + ' au snapshot 2026/27 ?'; valeur = j.age; unite = 'ans'; }
      return { type: 'estimation', joueur: -1, titre: 'Valeur cachée', texte: texte, valeur: valeur, unite: unite, manche: m };
    });
  };

  /* --- construction --- */
  function poolJoueurs(ctx, n, filtre) {
    return melanger(ACTUELS.filter(filtre || function () { return true; }), ctx.rng).slice(0, n)
      .map(function (j) { return { id: j.id, nom: j.nom, poste: j.poste, club: clubNom(j), nationalite: j.nationalite, valeur: valeurJeu(j) }; });
  }
  GENERATEURS['foot-draft-xi'] = function (ctx) {
    var postes = ['GB', 'DC', 'MC', 'AG', 'BU'];
    var etapes = [], pris = {};
    postes.forEach(function (poste, tour) {
      var items = poolJoueurs(ctx, 8, function (j) { return j.poste === poste && !pris[j.id]; });
      items.forEach(function (i) { pris[i.id] = 1; });
      ctx.joueurs.forEach(function (_, ji) {
        var ordre = tour % 2 ? ctx.joueurs.length - 1 - ji : ji;
        etapes.push({ type: 'selection', joueur: ordre, titre: 'Draft · tour ' + (tour + 1) + '/5',
          texte: 'Choisis ton ' + poste + '. Valeurs en points de jeu.', items: items, choisir: 1,
          groupeSelection: 'draft-' + tour, exclusif: true, scorer: 'valeur' });
      });
    });
    return etapes;
  };
  GENERATEURS['foot-encheres'] = function (ctx) {
    var lots = poolJoueurs(ctx, 5);
    var etapes = [];
    lots.forEach(function (lot, m) {
      ctx.joueurs.forEach(function (_, ji) {
        etapes.push({ type: 'enchere', joueur: ji, titre: 'Enchère ' + (m + 1) + '/5',
          texte: lot.nom + ' · ' + lot.poste + ' · ' + lot.club + ' · valeur de jeu ' + lot.valeur + ' pts. Mise secrète, budget total 300.',
          lot: lot, groupeEnchere: 'enchere-' + m, resoudreApres: ji === ctx.joueurs.length - 1 });
      });
    });
    return etapes;
  };
  function selectionEquipe(ctx, titre, texte, items, choisir, budget, scorer) {
    return ctx.joueurs.map(function (_, ji) {
      return { type: 'selection', joueur: ji, titre: titre, texte: texte, items: items,
        choisir: choisir, budget: budget || null, scorer: scorer || 'valeur' };
    });
  }
  GENERATEURS['foot-ultimate-xi'] = function (ctx) {
    var items = poolJoueurs(ctx, 15);
    return selectionEquipe(ctx, 'Ultimate XI', 'Choisis 5 joueurs, budget 480 points de jeu, au moins 3 postes différents pour le bonus.',
      items, 5, 480, 'equipe');
  };
  GENERATEURS['foot-construis-equipe'] = function (ctx) {
    var items = poolJoueurs(ctx, 14);
    return selectionEquipe(ctx, 'Construis ton équipe',
      'Objectifs simultanés : 5 joueurs, budget 460, au moins 3 nationalités et 3 postes différents. Chaque objectif vaut un bonus.',
      items, 5, 460, 'objectifs');
  };
  GENERATEURS['foot-xi-reve'] = function (ctx) {
    var themes = ['que des joueurs de moins de 25 ans au snapshot', 'que des numéros 10 ou 9', 'une équipe de rêve sans contrainte de budget'];
    var theme = choix(themes, ctx.rng);
    var items = poolJoueurs(ctx, 14);
    var etapes = selectionEquipe(ctx, 'XI de rêve', 'Thème : ' + theme + '. Choisis 5 joueurs, le groupe votera la plus belle équipe.',
      items, 5, null, 'vote-apres');
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'vote', joueur: ji, titre: 'Vote', texte: 'Quelle équipe de rêve mérite de gagner ?',
        cible: 'joueur', groupeVote: 'xi-reve', resoudreApres: ji === ctx.joueurs.length - 1,
        scoreVote: { ciblePoints: 100, bonVote: 25 } });
    });
    return etapes;
  };
  GENERATEURS['foot-mercato'] = function (ctx) {
    var cibles = poolJoueurs(ctx, 3);
    var etapes = [];
    cibles.forEach(function (cible, m) {
      ctx.joueurs.forEach(function (_, ji) {
        etapes.push({ type: 'enchere', joueur: ji, titre: 'Mercato · cible ' + (m + 1) + '/3',
          texte: 'Négocie ' + cible.nom + ' (' + cible.poste + ', ' + cible.club + '). Le club vendeur a un prix secret proche de sa valeur de jeu ' + cible.valeur + '. Budget 300, offre trop basse = refusée.',
          lot: cible, groupeEnchere: 'mercato-' + m, seuil: Math.round(cible.valeur * 0.8),
          resoudreApres: ji === ctx.joueurs.length - 1 });
      });
    });
    return etapes;
  };
  GENERATEURS['foot-survivant-choix'] = function (ctx) {
    var etapes = [], restants = poolJoueurs(ctx, 12);
    for (var tour = 0; tour < 3; tour++) {
      var items = restants.slice(tour * 4, tour * 4 + 4);
      ctx.joueurs.forEach(function (_, ji) {
        etapes.push({ type: 'selection', joueur: ji, titre: 'Survivant · tour ' + (tour + 1) + '/3',
          texte: 'Choisis un joueur. Si un autre prend le même, vous vous neutralisez ; choix unique = points.',
          items: items, choisir: 1, groupeSelection: 'survivant-' + tour, scorer: 'unique' });
      });
    }
    return etapes;
  };

  /* --- mémoire / rapidité --- */
  GENERATEURS['foot-memory'] = function (ctx) {
    var etapes = [];
    for (var m = 0; m < 3; m++) {
      var cinq = melanger(ACTUELS, ctx.rng).slice(0, 5);
      etapes.push({ type: 'info', joueur: -1, titre: 'Mémorise (tous ensemble)',
        texte: cinq.map(function (j) { return j.nom; }).join(' · ') + ' — puis masque l’écran et réponds chacun ton tour.' });
      ctx.joueurs.forEach(function (_, ji) {
        var intrus = choix(ACTUELS.filter(function (j) { return cinq.indexOf(j) < 0; }), ctx.rng);
        etapes.push(etapeReponse(ji, 'Mémoire', 'Lequel de ces noms n’était PAS dans la liste ?',
          intrus.nom, melanger(cinq.slice(0, 3).map(function (j) { return j.nom; }).concat([intrus.nom]), ctx.rng), []));
      });
    }
    return etapes;
  };
  GENERATEURS['foot-chaine-joueurs'] = function (ctx) {
    var depart = choix(ACTUELS, ctx.rng);
    return ctx.joueurs.concat(ctx.joueurs).map(function (_, tour) {
      return { type: 'chaine', joueur: tour % ctx.joueurs.length, titre: 'Chaîne · tour ' + (tour + 1),
        texte: tour === 0 ? 'Départ : ' + depart.nom + ' (' + clubNom(depart) + ', ' + depart.nationalite + ', ' + depart.poste + '). Nomme un joueur lié par club, nationalité ou poste.'
          : 'Nomme un joueur lié au précédent par club, nationalité ou poste, jamais déjà cité.',
        depart: tour === 0 ? depart.nom : null };
    });
  };
  GENERATEURS['foot-association-rapide'] = function (ctx) {
    var etapes = [];
    for (var m = 0; m < 6; m++) {
      var j = choix(ACTUELS, ctx.rng);
      var e = etapeReponse(m % ctx.joueurs.length, 'Association rapide',
        j.nom + ' joue dans quel club au snapshot 2026/27 ?', clubNom(j),
        melanger([clubNom(j)].concat(melanger(F.CLUBS.filter(function (c) { return c.id !== j.club; }), ctx.rng).slice(0, 3).map(function (c) { return c.nom; })), ctx.rng), []);
      e.tempsSec = 10; etapes.push(e);
    }
    return etapes;
  };

  /* --- duels --- */
  function duelEtapes(ctx, types, manches, titre) {
    var etapes = [];
    for (var m = 0; m < manches; m++) {
      var base = defiEtape(0, types[m % types.length], ctx.rng);
      if (!base) continue;
      [0, 1].forEach(function (cote) {
        var e = JSON.parse(JSON.stringify(base));
        e.joueur = (m + cote) % ctx.joueurs.length; e.titre = titre + ' · manche ' + (m + 1) + '/' + manches;
        etapes.push(e);
      });
    }
    return etapes;
  }
  GENERATEURS['foot-duel-joueurs'] = function (ctx) { return duelEtapes(ctx, ['joueur-mystere', 'club-palmares', 'point-commun'], 4, '⚔️ Duel'); };
  GENERATEURS['foot-face-stats'] = function (ctx) { return duelEtapes(ctx, ['comparaison-age', 'comparaison-clubs', 'comparaison-stades'], 5, '📈 Face-à-face'); };
  GENERATEURS['foot-roi-terrain'] = function (ctx) {
    var etapes = [];
    for (var m = 0; m < ctx.joueurs.length - 1 + 2; m++) {
      var base = defiEtape(0, ['joueur-mystere', 'comparaison-clubs', 'club-palmares'][m % 3], ctx.rng);
      if (!base) continue;
      [0, 1].forEach(function (cote) {
        var e = JSON.parse(JSON.stringify(base));
        e.joueur = cote === 0 ? 0 : (m + 1) % ctx.joueurs.length;
        e.titre = '🤴 Roi du terrain · défi ' + (m + 1) + (cote === 0 ? ' · le roi répond' : ' · le challenger répond');
        e.roiBonus = cote === 0;
        etapes.push(e);
      });
    }
    return etapes;
  };

  /* --- opinion --- */
  function opinionEtapes(ctx, propositions, questionVote) {
    var etapes = [];
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'proposition', joueur: ji, titre: 'Ta proposition', texte: propositions(ji), champ: 'proposition', max: 140 });
    });
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'vote', joueur: ji, titre: 'Vote du groupe', texte: questionVote,
        cible: 'joueur', groupeVote: 'opinion', resoudreApres: ji === ctx.joueurs.length - 1,
        scoreVote: { ciblePoints: 100, bonVote: 25 } });
    });
    return etapes;
  }
  GENERATEURS['foot-qui-est-meilleur'] = function (ctx) {
    var deux = melanger(ACTUELS, ctx.rng).slice(0, 2);
    return opinionEtapes(ctx, function () {
      return deux[0].nom + ' (' + clubNom(deux[0]) + ') ou ' + deux[1].nom + ' (' + clubNom(deux[1]) + ') ? Écris ton choix et ta justification. Opinion, pas un fait.';
    }, 'Qui a le mieux justifié son choix ?');
  };
  GENERATEURS['foot-sous-cote'] = function (ctx) {
    return opinionEtapes(ctx, function () {
      return 'Propose un joueur sous-coté de la bibliothèque et défends-le en une phrase.';
    }, 'Quel joueur sous-coté mérite le plus de lumière ?');
  };
  GENERATEURS['foot-bataille-clubs'] = function (ctx) {
    var clubs = melanger(CLUBS_PAL, ctx.rng).slice(0, ctx.joueurs.length);
    var etapes = [];
    ctx.joueurs.forEach(function (_, ji) {
      var c = clubs[ji % clubs.length];
      etapes.push({ type: 'secret', joueur: ji, titre: 'Ton club à défendre',
        texte: 'Tu défends ' + c.nom + ' (' + c.ville + ', ' + c.palmares.championnats + ' championnats, ' + c.palmares.ligueDesChampions + ' Ligue(s) des champions, palmarès vérifié).' });
      etapes.push({ type: 'proposition', joueur: ji, titre: 'Ton argument', champ: 'proposition', max: 160,
        texte: 'Défends ' + c.nom + ' : un fait du palmarès + un argument de supporter.' });
    });
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'vote', joueur: ji, titre: 'Vote', texte: 'Quel club a été le mieux défendu ?',
        cible: 'joueur', groupeVote: 'bataille', resoudreApres: ji === ctx.joueurs.length - 1,
        scoreVote: { ciblePoints: 100, bonVote: 25 } });
    });
    return etapes;
  };
  GENERATEURS['foot-debat'] = function (ctx) {
    var affirmations = ['Un grand gardien vaut plus qu’un grand buteur.',
      'La Ligue des champions est plus dure à gagner qu’une Coupe du monde.',
      'Un joueur fidèle à un seul club mérite plus de respect qu’un globe-trotter titré.',
      'Le poste le plus important du football moderne est le milieu défensif.'];
    var aff = choix(affirmations, ctx.rng);
    var etapes = [];
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'proposition', joueur: ji, titre: 'Débat', champ: 'proposition', max: 160,
        texte: '« ' + aff + ' » Position imposée : ' + (ji % 2 ? 'CONTRE' : 'POUR') + '. Écris ton meilleur argument.' });
    });
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'vote', joueur: ji, titre: 'Vote du jury', texte: 'Quel argument t’a le plus convaincu ?',
        cible: 'joueur', groupeVote: 'debat', resoudreApres: ji === ctx.joueurs.length - 1,
        scoreVote: { ciblePoints: 100, bonVote: 25 } });
    });
    return etapes;
  };
  GENERATEURS['foot-tribunal'] = function (ctx) {
    var c = choix(CLUBS_PAL, ctx.rng);
    var etapes = [{ type: 'info', joueur: -1, titre: '⚖️ Le tribunal est ouvert',
      texte: 'Accusation : « ' + c.nom + ' est surcoté malgré ses ' + c.palmares.championnats + ' championnats et ' + c.palmares.ligueDesChampions + ' Ligue(s) des champions. » Défense et accusation plaident, le jury vote.' }];
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'proposition', joueur: ji, titre: ji % 2 ? 'Accusation' : 'Défense', champ: 'proposition', max: 160,
        texte: (ji % 2 ? 'Accuse ' : 'Défends ') + c.nom + ' avec un fait vérifiable et un argument.' });
    });
    ctx.joueurs.forEach(function (_, ji) {
      etapes.push({ type: 'vote', joueur: ji, titre: 'Verdict du jury', texte: 'Quelle plaidoirie gagne le procès ?',
        cible: 'joueur', groupeVote: 'tribunal', resoudreApres: ji === ctx.joueurs.length - 1,
        scoreVote: { ciblePoints: 100, bonVote: 25 } });
    });
    return etapes;
  };

  /* ---------- session : état, actions, scoring, fin ---------- */
  var seqPartie = 0;
  function creerPartie(jeuId, nomsBrut, optionsBrut) {
    var options = objet(optionsBrut);
    var jeu = PAR_ID[jeuId];
    if (!jeu) return { erreur: 'jeu inconnu : ' + chaine(jeuId, 80) };
    var vus = {}, noms = [];
    tableau(nomsBrut).forEach(function (n) {
      if (typeof n !== 'string') return;
      var nom = n.trim().slice(0, 20), cle = nom.toLowerCase();
      if (nom && !vus[cle]) { vus[cle] = 1; noms.push(nom); } });
    noms = noms.slice(0, jeu.joueursMax);
    if (noms.length < jeu.joueursMin) return { erreur: jeu.nom + ' : il faut au moins ' + jeu.joueursMin + ' joueurs locaux.' };
    var variante = options.variante && jeu.variantes.indexOf(options.variante) >= 0 ? options.variante : jeu.variantes[0];
    var rng = rngSeed(options.seed != null && Number.isFinite(Number(options.seed))
      ? Number(options.seed) : (Date.now() % 1000000000) + (++seqPartie * 7919));
    var ctx = { joueurs: noms, rng: rng,
      difficulte: options.difficulte == null ? null : entier(options.difficulte, 1, 5, 3),
      variante: variante, secret: null };
    var gen = GENERATEURS[jeuId];
    if (!gen) return { erreur: 'moteur non implémenté : ' + jeuId };
    var etapes;
    try { etapes = tableau(gen(ctx)).filter(function (e) {
      return e && typeof e === 'object' && chaine(e.type, 40); }); }
    catch (err) { return { erreur: 'génération impossible pour ' + jeu.nom + ', réessaie.' }; }
    if (!etapes.length) return { erreur: 'aucune étape générée pour ' + jeu.nom + '.' };
    if (variante === 'sans-indices') etapes.forEach(function (e) { e.indices = []; });
    if (variante === 'chronometre') etapes.forEach(function (e) { if (e.type === 'reponse') e.tempsSec = e.tempsSec || 20; });
    if (variante === 'expert' || variante === 'difficile') etapes.forEach(function (e) { e.pointsBase = Math.round((e.pointsBase || 100) * 1.5); });
    if (variante === 'inverse') etapes.forEach(function (e) { if (e.ordreAttendu) e.ordreAttendu = e.ordreAttendu.slice().reverse(); });
    return {
      id: 'partie-' + jeuId + '-' + (++seqPartie), jeu: jeu, variante: variante,
      joueurs: noms.map(function (nom, i) { return { id: 'j' + i, nom: nom, score: 0, bonnes: 0, mauvaises: 0, elimine: false, budget: 300, equipe: variante === 'equipes' ? (i % 2 ? 'Cyan' : 'Corail') : null }; }),
      etapes: etapes, index: 0, termine: false, debut: Date.now(), journal: [],
      votes: {}, propositions: {}, classements: {}, selections: {}, encheres: {}, estimations: {},
      chaine: { dernier: null, cites: [] }, blind: {}, secret: ctx.secret,
    };
  }
  function partieSaine(p) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.joueurs)
      || !Array.isArray(p.etapes)) return null;
    p.index = entier(p.index, 0, p.etapes.length, 0);
    ['votes','propositions','classements','selections','encheres','estimations','blind']
      .forEach(function (k) { p[k] = objet(p[k]); });
    if (!Array.isArray(p.journal)) p.journal = [];
    p.chaine = objet(p.chaine);
    if (!Array.isArray(p.chaine.cites)) p.chaine.cites = [];
    if (!p.chaine.dernier || typeof p.chaine.dernier !== 'object') p.chaine.dernier = null;
    p._resolus = objet(p._resolus);
    p.joueurs.forEach(function (j) { if (!j || typeof j !== 'object') return;
      j.score = nombre(j.score); j.bonnes = Math.max(0, entier(j.bonnes,0,100000,0));
      j.mauvaises = Math.max(0, entier(j.mauvaises,0,100000,0));
      j.budget = Math.max(0, nombre(j.budget, 300)); });
    return p;
  }
  function etapeCourante(pBrut) {
    var p = partieSaine(pBrut); if (!p) return null;
    while (p.index < p.etapes.length) {
      var e = p.etapes[p.index];
      if (!e || typeof e !== 'object' || !chaine(e.type,40)) { p.index++; continue; }
      e.joueur = entier(e.joueur, -1, Math.max(-1, p.joueurs.length - 1), -1);
      if (e.joueur >= 0 && p.joueurs[e.joueur] && p.joueurs[e.joueur].elimine && e.type !== 'secret') { p.index++; continue; }
      return e;
    }
    return null;
  }
  function ajouter(p, ji, pts, correct) {
    var j = p && tableau(p.joueurs)[ji]; if (!j || typeof j !== 'object') return;
    j.score = nombre(j.score) + Math.max(-100000, Math.min(100000, nombre(pts)));
    if (correct === true) j.bonnes = Math.max(0, entier(j.bonnes,0,100000,0)) + 1;
    else if (correct === false) j.mauvaises = Math.max(0, entier(j.mauvaises,0,100000,0)) + 1;
  }
  function resoudreVotes(pBrut, groupe) {
    var p = partieSaine(pBrut); if (!p || !chaine(groupe,80)) return;
    if (p._resolus['votes:' + groupe]) return;
    var votes = objet(p.votes[groupe]);
    var entrees = Object.keys(votes).map(function (k) { return { votant: +k, cible: votes[k] }; })
      .filter(function (v) { return Number.isInteger(v.votant)
        && v.votant >= 0 && v.votant < p.joueurs.length; });
    if (!entrees.length) return;
    p._resolus['votes:' + groupe] = true;
    var etape = p.etapes.filter(function (e) { return e && e.groupeVote === groupe; })[0] || {};
    var svBrut = objet(etape.scoreVote), sv = {};
    Object.keys(svBrut).forEach(function (k) { sv[k] = nombre(svBrut[k], NaN); });
    ['bonVote','presentateurParTrompe','cibleSurvit','ciblePoints'].forEach(function (k) {
      if (!Number.isFinite(sv[k])) delete sv[k]; });
    if (etape.cible === 'option') {
      entrees.forEach(function (v) {
        var bon = v.cible === etape.bonneOption;
        ajouter(p, v.votant, bon ? (sv.bonVote || 60) : 0, bon);
        if (!bon && etape.presentateur != null) ajouter(p, etape.presentateur, sv.presentateurParTrompe || 0, null);
      });
      return;
    }
    var totaux = {};
    entrees.forEach(function (v) { var c = entier(v.cible,-1,p.joueurs.length-1,-1);
      if (c >= 0 && c !== v.votant) totaux[c] = (totaux[c] || 0) + 1; });
    if (p.secret && Number.isInteger(p.secret.infiltré)
      && p.joueurs[p.secret.infiltré] && groupe === 'secret') {
      /* Règle unique, sans double formule : démasqué seulement si les votes
         contre l'imposteur dépassent la moitié des joueurs. Bon vote +100,
         imposteur non démasqué +150, indice écrit +10 (déjà donné). */
      var contre = totaux[p.secret.infiltré] || 0;
      var demasque = contre > p.joueurs.length / 2;
      if (!demasque) ajouter(p, p.secret.infiltré, sv.cibleSurvit || 150, true);
      entrees.forEach(function (v) {
        if (v.cible === p.secret.infiltré) ajouter(p, v.votant, sv.bonVote || 100, true);
        else ajouter(p, v.votant, 0, false);
      });
      p.revelation = { imposteur: p.secret.infiltré, sujet: p.secret.sujet || p.secret.mot || null,
        demasque: demasque, votesContre: contre, joueurs: p.joueurs.length,
        seuil: Math.floor(p.joueurs.length / 2) + 1,
        votes: entrees.filter(function (v) { return p.joueurs[entier(v.cible,-1,p.joueurs.length-1,-1)]; })
          .map(function (v) { return { votant: v.votant, cible: entier(v.cible,-1,p.joueurs.length-1,-1) }; }) };
      return;
    }
    var max = Math.max.apply(null, [0].concat(Object.values(totaux)));
    Object.keys(totaux).forEach(function (cible) {
      ajouter(p, +cible, totaux[cible] * (sv.ciblePoints != null ? sv.ciblePoints : 100), totaux[cible] === max && max > 0);
    });
    entrees.forEach(function (v) {
      if (v.cible !== v.votant && totaux[v.cible] === max && max > 0) ajouter(p, v.votant, sv.bonVote || 25, null);
    });
  }
  function resoudreEncheres(pBrut, groupe) {
    var p = partieSaine(pBrut); if (!p || !chaine(groupe,80)) return;
    if (p._resolus['encheres:' + groupe]) return;
    var mises = objet(p.encheres[groupe]);
    var etape = p.etapes.filter(function (e) { return e && e.groupeEnchere === groupe; })[0];
    if (!etape) return;
    var seuil = Math.max(0, nombre(etape.seuil));
    var entrees = Object.keys(mises).map(function (k) {
        return { ji: +k, mise: Math.max(0, nombre(mises[k])) }; })
      .filter(function (x) { return Number.isInteger(x.ji) && p.joueurs[x.ji]
        && x.mise > 0 && x.mise >= seuil
        && x.mise <= Math.max(0, nombre(p.joueurs[x.ji].budget, 300)); })
      .sort(function (a, b) { return b.mise - a.mise || a.ji - b.ji; });
    if (!entrees.length) return;
    p._resolus['encheres:' + groupe] = true;
    var gagnant = entrees[0], lot = objet(etape.lot);
    p.joueurs[gagnant.ji].budget =
      Math.max(0, nombre(p.joueurs[gagnant.ji].budget, 300)) - gagnant.mise;
    ajouter(p, gagnant.ji, Math.max(0, nombre(lot.valeur)), true);
    p.journal.push({ type: 'enchere-gagnee', joueur: gagnant.ji,
      lot: chaine(lot.nom,60), mise: gagnant.mise });
  }
  function scoreClassement(ordreBrut, attenduBrut) {
    var ordre = tableau(ordreBrut), attendu = tableau(attenduBrut), pts = 0;
    ordre.forEach(function (nom, i) {
      var pos = attendu.indexOf(nom);
      if (pos === i) pts += 30; else if (Math.abs(pos - i) === 1) pts += 12;
    });
    return pts;
  }
  function appliquerAction(pBrut, actionBrut) {
    var p = partieSaine(pBrut);
    if (!p || p.termine) return { ok: false, raison: 'partie terminée' };
    var e = etapeCourante(p);
    if (!e) { p.termine = true; return { ok: false, raison: 'plus d’étape' }; }
    var action = objet(actionBrut);
    if (e.joueur >= 0 && action.joueur != null && action.joueur !== e.joueur)
      return { ok: false, raison: 'ce n’est pas le tour de ce joueur' };
    var ji = e.joueur, valeur = action.valeur;
    function avancer(message, correct) {
      p.journal.push({ etape: p.index, type: e.type, joueur: ji, correct: correct == null ? null : !!correct });
      p.index++;
      if (!etapeCourante(p)) p.termine = true;
      return { ok: true, message: message, correct: correct, termine: p.termine };
    }
    switch (e.type) {
      case 'info': case 'secret': case 'discussion': return avancer('Noté.');
      case 'texte': case 'proposition': {
        var texte = (typeof valeur === 'string' ? valeur : '').trim().slice(0, 500);
        if (!texte) return { ok: false, raison: 'texte vide' };
        if (e.nomInterdit) {
          var morceaux = norm(e.nomInterdit).split(' ').filter(function (m) { return m.length > 2; });
          if (morceaux.some(function (m) { return norm(texte).split(' ').indexOf(m) >= 0; }))
            return { ok: false, raison: 'indice refusé : il contient le nom du joueur secret. Reformule sans le nommer.' };
        }
        if (tableau(e.interdits).some(function (m) { return chaine(m,60) && norm(texte).indexOf(norm(m)) >= 0; }))
          return avancer('Mot interdit utilisé : 0 point pour l’indice.', false);
        (e.type === 'proposition' ? p.propositions : p.propositions)[ji] = texte;
        if (e.type === 'texte') ajouter(p, ji, 10, null);
        return avancer('Enregistré.');
      }
      case 'reponse': {
        var valeurTexte = (typeof valeur === 'string' || typeof valeur === 'number')
          ? String(valeur).slice(0, 200) : '';
        var okRep = D ? D.validerReponse({ reponse: { valeur: chaine(e.reponse,120),
            aliases: D.aliasesPour(chaine(e.reponse,120)), type: 'texte' } }, valeurTexte).correct
          : norm(valeurTexte) === norm(e.reponse);
        var cout = tableau(e.indices)
          .slice(0, entier(action.indices, 0, 100, 0)).length * 15;
        var tempsSec = Math.max(0, nombre(e.tempsSec));
        var bonus = okRep && action.tempsMs != null && tempsSec
          ? Math.max(0, Math.min(30, Math.round(30 * (1
              - Math.max(0, nombre(action.tempsMs)) / (tempsSec * 1000))))) : 0;
        var pts = okRep ? Math.max(10, nombre(e.pointsBase, 100) - cout) + bonus
          + (e.roiBonus ? 25 : 0) : 0;
        if (ji >= 0) ajouter(p, ji, pts, okRep);
        if (e.donneur != null && okRep) ajouter(p, e.donneur, 50, null);
        if (!okRep && e.eliminationSiErreur && ji >= 0) {
          var vivants = p.joueurs.filter(function (j) { return !j.elimine; });
          if (vivants.length > 1) p.joueurs[ji].elimine = true;
        }
        return avancer(okRep ? '✅ Bonne réponse, +' + pts + ' pts'
          : '❌ Réponse : ' + chaine(e.reponse,120), okRep);
      }
      case 'vote': {
        if (e.cible === 'joueur' && (+valeur === ji || !p.joueurs[+valeur])) return { ok: false, raison: 'vote invalide' };
        if (e.cible === 'option' && tableau(e.options).indexOf(valeur) < 0) return { ok: false, raison: 'option invalide' };
        (p.votes[e.groupeVote] = p.votes[e.groupeVote] || {})[ji] = e.cible === 'joueur' ? +valeur : valeur;
        var r = avancer('Vote enregistré.');
        if (e.resoudreApres) resoudreVotes(p, e.groupeVote);
        return r;
      }
      case 'classement': {
        var ordre = tableau(valeur).slice();
        var itemsC = tableau(e.items);
        var attenduCount = entier(e.choisir, 0, 100, 0) || itemsC.length;
        if (ordre.length !== attenduCount || ordre.some(function (n) { return itemsC.indexOf(n) < 0; }) ||
            new Set(ordre).size !== ordre.length) return { ok: false, raison: 'classement incomplet ou doublon' };
        p.classements[ji] = ordre;
        var msg = 'Classement enregistré.';
        if (e.factuel) { var ptsC = scoreClassement(ordre, e.ordreAttendu); ajouter(p, ji, ptsC, ptsC > 0); msg = 'Ordre attendu : ' + tableau(e.ordreAttendu).join(' → ') + ' · +' + ptsC + ' pts'; }
        if (e.devinerTop5De != null) {
          var secretOrdre = tableau(p.classements[e.devinerTop5De]);
          var ptsT = scoreClassement(ordre, secretOrdre); ajouter(p, ji, ptsT, ptsT > 0);
          msg = 'Proximité avec son Top 5 secret : +' + ptsT + ' pts';
        }
        var r2 = avancer(msg);
        if (e.collectif && p.index >= p.etapes.length) {
          var scores = {};
          Object.values(p.classements).forEach(function (oBrut) { var o = tableau(oBrut);
            o.forEach(function (nom, i) { scores[nom] = (scores[nom] || 0) + (o.length - i); }); });
          var consensus = Object.keys(scores).sort(function (a, b) { return scores[b] - scores[a]; });
          Object.keys(p.classements).forEach(function (k) { ajouter(p, +k, scoreClassement(p.classements[k], consensus), null); });
        }
        return r2;
      }
      case 'blind': {
        var pos = entier(valeur, 0, 100, 0);
        var positions = p.blind[ji] = objet(p.blind[ji]);
        if (!(pos >= 1 && pos <= entier(e.positions,1,20,5)) || positions[pos]) return { ok: false, raison: 'position invalide ou déjà prise' };
        positions[pos] = e.item;
        var r3 = avancer(e.item + ' placé en position ' + pos + ', définitif.');
        if (e.dernier) {
          var monOrdre = [1, 2, 3, 4, 5].map(function (k) { return positions[k]; });
          var ptsB = scoreClassement(monOrdre, e.ordreAttendu);
          ajouter(p, ji, ptsB, ptsB > 0);
          r3.message += ' Ordre factuel : ' + tableau(e.ordreAttendu).join(' → ') + ' · +' + ptsB + ' pts';
        }
        return r3;
      }
      case 'estimation': {
        var estimations = valeur && typeof valeur === 'object' && !Array.isArray(valeur)
          ? valeur : null;
        if (!estimations) return { ok: false, raison: 'estimations manquantes' };
        var valeurReelle = nombre(e.valeur);
        var ecarts = p.joueurs.map(function (_, k) {
          var est = Number(estimations[k]);
          return { ji: k, ecart: Number.isFinite(est)
            ? Math.abs(est - valeurReelle) / Math.max(1, Math.abs(valeurReelle)) : 9 };
        }).sort(function (a, b) { return a.ecart - b.ecart; });
        ecarts.forEach(function (x, rang) {
          ajouter(p, x.ji, x.ecart <= 0.02 ? 120 : x.ecart <= 0.1 ? 80 : x.ecart <= 0.25 ? 40 : rang === 0 ? 20 : 0, x.ecart <= 0.1);
        });
        return avancer('Valeur réelle : ' + valeurReelle.toLocaleString('fr-FR')
          + ' ' + chaine(e.unite,40) + '.');
      }
      case 'selection': {
        var ids = tableau(valeur).filter(function (x) { return chaine(x,140); });
        ids = ids.filter(function (x, i) { return ids.indexOf(x) === i; });
        var items = tableau(e.items).filter(function (i) {
          return i && typeof i === 'object' && ids.indexOf(i.id) >= 0; });
        if (items.length !== (entier(e.choisir,0,100,0) || 1) || ids.length !== items.length)
          return { ok: false, raison: 'sélection incomplète' };
        var coutSel = items.reduce(function (s, i) { return s + Math.max(0, nombre(i.valeur)); }, 0);
        var budgetSel = Math.max(0, nombre(e.budget));
        if (budgetSel && coutSel > budgetSel)
          return { ok: false, raison: 'budget dépassé : ' + coutSel + '/' + budgetSel };
        if (e.exclusif) {
          var deja = Object.keys(p.selections).filter(function (k) { return k.indexOf(e.groupeSelection + ':') === 0; })
            .flatMap(function (k) { return tableau(p.selections[k]); });
          if (ids.some(function (id) { return deja.indexOf(id) >= 0; })) return { ok: false, raison: 'joueur déjà drafté' };
        }
        p.selections[(e.groupeSelection || 'sel') + ':' + ji] = ids;
        var msgS = 'Sélection validée : ' + items.map(function (i) { return i.nom; }).join(', ') + '.';
        if (e.scorer === 'valeur' || e.scorer === 'equipe' || e.scorer === 'objectifs') {
          var ptsS = Math.round(coutSel / 4);
          var postes = new Set(items.map(function (i) { return i.poste; })).size;
          var nats = new Set(items.map(function (i) { return i.nationalite; })).size;
          if (postes >= 3) ptsS += 30;
          if (e.scorer === 'objectifs' && nats >= 3) ptsS += 30;
          if (e.scorer === 'objectifs' && budgetSel && coutSel <= budgetSel) ptsS += 20;
          ajouter(p, ji, ptsS, true);
          msgS += ' +' + ptsS + ' pts (valeur de jeu, postes, objectifs).';
        }
        var r4 = avancer(msgS);
        if (e.scorer === 'unique') {
          var groupe = p.etapes.filter(function (x) { return x.groupeSelection === e.groupeSelection; });
          var faits = Object.keys(p.selections).filter(function (k) { return k.indexOf(e.groupeSelection + ':') === 0; });
          if (faits.length >= groupe.length
            && !p._resolus['selection:' + e.groupeSelection]) {
            p._resolus['selection:' + e.groupeSelection] = true;
            var comptes = {};
            faits.forEach(function (k) { tableau(p.selections[k])
              .forEach(function (id) { comptes[id] = (comptes[id] || 0) + 1; }); });
            faits.forEach(function (k) {
              var joueurIdx = +k.split(':')[1];
              var idChoisi = tableau(p.selections[k])[0];
              var item = tableau(e.items).filter(function (i) { return i && i.id === idChoisi; })[0];
              ajouter(p, joueurIdx, comptes[idChoisi] === 1
                ? (item ? Math.max(0, nombre(item.valeur)) : 50) : 0,
                comptes[idChoisi] === 1);
            });
          }
        }
        return r4;
      }
      case 'enchere': {
        var mise = Math.round(nombre(valeur));
        var budgetJ = Math.max(0, nombre(p.joueurs[ji] && p.joueurs[ji].budget, 300));
        if (mise < 0 || mise > budgetJ)
          return { ok: false, raison: 'mise hors budget (' + budgetJ + ' restants)' };
        (p.encheres[e.groupeEnchere] = p.encheres[e.groupeEnchere] || {})[ji] = mise;
        var r5 = avancer('Mise secrète enregistrée.');
        if (e.resoudreApres) resoudreEncheres(p, e.groupeEnchere);
        return r5;
      }
      case 'chaine': {
        var nom = (typeof valeur === 'string' ? valeur : '').trim().slice(0, 80);
        var trouve = ACTUELS.filter(function (j) { return norm(j.nom) === norm(nom); })[0] ||
          ACTUELS.filter(function (j) { return D && D.aliasesPour(j.nom).indexOf(norm(nom)) >= 0; })[0];
        if (!trouve) return avancer('Joueur introuvable dans la bibliothèque : chaîne cassée, 0 point.', false);
        if (p.chaine.cites.indexOf(trouve.id) >= 0) return avancer('Déjà cité : chaîne cassée, 0 point.', false);
        var precedent = p.chaine.dernier || ACTUELS.filter(function (j) { return j.nom === e.depart; })[0];
        var lie = !precedent || precedent.club === trouve.club || precedent.nationalite === trouve.nationalite || precedent.poste === trouve.poste;
        p.chaine.cites.push(trouve.id);
        if (lie) { p.chaine.dernier = trouve; ajouter(p, ji, 80, true); return avancer('🔗 ' + trouve.nom + ' relance la chaîne, +80 pts.', true); }
        return avancer('Aucun lien club/nationalité/poste avec ' + (precedent ? precedent.nom : 'le précédent') + ' : 0 point.', false);
      }
      case 'detective': {
        var questionsPosees = tableau(action.questions);
        if (questionsPosees.length > entier(e.maxQuestions,0,100,0))
          return { ok: false, raison: 'trop de questions' };
        var okD = norm(typeof valeur === 'string' ? valeur : '') === norm(e.reponse);
        var ptsD = okD ? Math.max(30, nombre(e.pointsBase,120) - questionsPosees.length * 25) : 0;
        ajouter(p, ji, ptsD, okD);
        return avancer(okD ? '🎯 Coupable identifié, +' + ptsD + ' pts'
          : '❌ C’était ' + chaine(e.reponse,120), okD);
      }
      default: return { ok: false, raison: 'type d’étape inconnu' };
    }
  }
  function resultat(pBrut) {
    var p = partieSaine(pBrut) || { joueurs: [], etapes: [], journal: [], jeu: {}, debut: Date.now() };
    var classement = p.joueurs.map(function (j, i) { j = objet(j);
      return { rang: 0, joueur: i, pseudo: chaine(j.nom,20), score: nombre(j.score),
        bonnes: Math.max(0, entier(j.bonnes,0,100000,0)),
        mauvaises: Math.max(0, entier(j.mauvaises,0,100000,0)),
        elimine: j.elimine === true, equipe: chaine(j.equipe,40) || null };
    }).sort(function (a, b) { return b.score - a.score; });
    classement.forEach(function (c, i) { c.rang = i && c.score === classement[i - 1].score ? classement[i - 1].rang : i + 1; });
    var egalite = classement.length > 1 && classement[0].score === classement[1].score;
    var equipes = null;
    if (p.variante === 'equipes') {
      equipes = {};
      p.joueurs.forEach(function (j) { var eq = chaine(objet(j).equipe,40) || '—';
        equipes[eq] = (equipes[eq] || 0) + nombre(objet(j).score); });
    }
    var rev = objet(p.revelation);
    var revValide = p.revelation && p.joueurs[rev.imposteur];
    return { jeuId: chaine(objet(p.jeu).id,80), jeuNom: chaine(objet(p.jeu).nom,120),
      univers: 'football', variante: chaine(p.variante,40),
      classement: classement, vainqueur: egalite ? null : (classement[0] || null),
      egalite: egalite, equipes: equipes,
      dureeMs: Math.max(0, Date.now() - nombre(p.debut, Date.now())),
      etapes: p.etapes.length, journal: p.journal,
      revelation: revValide ? { imposteur: chaine(p.joueurs[rev.imposteur].nom,20),
        sujet: chaine(rev.sujet,120) || null, demasque: rev.demasque === true,
        votesContre: Math.max(0, entier(rev.votesContre,0,1000,0)),
        seuil: Math.max(0, entier(rev.seuil,0,1000,0)),
        joueurs: Math.max(0, entier(rev.joueurs,0,1000,0)),
        votes: tableau(rev.votes).filter(function (v) {
            return v && p.joueurs[v.votant] && p.joueurs[v.cible]; })
          .map(function (v) { return { votant: chaine(p.joueurs[v.votant].nom,20),
            cible: chaine(p.joueurs[v.cible].nom,20) }; }) } : null };
  }
  function etatPublic(pBrut) {
    var p = partieSaine(pBrut) || { joueurs: [], etapes: [], jeu: {} };
    var e = etapeCourante(p);
    return { jeu: chaine(objet(p.jeu).nom,120), variante: chaine(p.variante,40),
      termine: p.termine === true,
      scores: p.joueurs.map(function (j) { j = objet(j);
        return { nom: chaine(j.nom,20), score: nombre(j.score), elimine: j.elimine === true }; }),
      etape: e ? { type: chaine(e.type,40), joueur: entier(e.joueur,-1,1000,-1),
        titre: chaine(e.titre,160), texte: e.type === 'secret' ? '(secret)' : chaine(e.texte,500) } : null };
  }
  function validerReprise(brut) {
    var p = objet(brut);
    if (!p.jeu || objet(p.jeu).id !== 'foot-imposteur' || p.termine) return null;
    if (!Array.isArray(p.joueurs) || p.joueurs.length < 4 || p.joueurs.length > 12) return null;
    if (!Array.isArray(p.etapes) || !p.etapes.length || p.etapes.length > 500) return null;
    var nomsVus = {};
    for (var i = 0; i < p.joueurs.length; i++) {
      var j = p.joueurs[i];
      if (!j || typeof j !== 'object' || !chaine(j.nom,20).trim()) return null;
      var cle = j.nom.trim().toLowerCase();
      if (nomsVus[cle]) return null; nomsVus[cle] = 1;
      j.nom = j.nom.trim().slice(0, 20); j.id = chaine(j.id,40) || 'j' + i;
      j.score = nombre(j.score); j.bonnes = Math.max(0, entier(j.bonnes,0,100000,0));
      j.mauvaises = Math.max(0, entier(j.mauvaises,0,100000,0));
      j.elimine = j.elimine === true;
      j.budget = Math.max(0, nombre(j.budget, 300));
      j.equipe = chaine(j.equipe,40) || null;
    }
    for (var k = 0; k < p.etapes.length; k++) {
      var e = p.etapes[k];
      if (!e || typeof e !== 'object' || !chaine(e.type,40)) return null;
      e.joueur = entier(e.joueur, -1, p.joueurs.length - 1, -1);
      e.titre = chaine(e.titre,160); e.texte = chaine(e.texte,500);
      delete e._pret;
    }
    p.jeu = PAR_ID['foot-imposteur'];
    p.id = chaine(p.id,140) || 'partie-foot-imposteur-reprise';
    p.variante = chaine(p.variante,40) || p.jeu.variantes[0];
    p.index = entier(p.index, 0, p.etapes.length, 0);
    p.termine = false;
    p.debut = Number.isFinite(Number(p.debut)) ? Number(p.debut) : Date.now();
    if (!Array.isArray(p.journal)) p.journal = [];
    ['votes','propositions','classements','selections','encheres','estimations','blind']
      .forEach(function (cle2) { p[cle2] = objet(p[cle2]); });
    p.chaine = objet(p.chaine);
    if (!Array.isArray(p.chaine.cites)) p.chaine.cites = [];
    p.secret = (p.secret && typeof p.secret === 'object' && !Array.isArray(p.secret))
      ? p.secret : null;
    if (p.secret && p.secret.infiltré != null
      && !p.joueurs[entier(p.secret.infiltré,-1,p.joueurs.length-1,-1)]) p.secret = null;
    return partieSaine(p);
  }

  var api = { JEUX43: JEUX43, PAR_ID: PAR_ID, GENERATEURS: GENERATEURS,
    creerPartie: creerPartie, appliquerAction: appliquerAction, etapeCourante: etapeCourante,
    resultat: resultat, etatPublic: etatPublic, valeurJeu: valeurJeu,
    validerReprise: validerReprise };

  /* ---------- interface locale ---------- */
  function ouvrir(jeuId) {
    if (typeof document === 'undefined') return false;
    var f = document.querySelector('#feuille-jeux-foot');
    if (!f) { f = document.createElement('section'); f.className = 'feuille feuille-large'; f.id = 'feuille-jeux-foot'; document.body.appendChild(f); }
    f.classList.add('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.add('ouvert');
    if (jeuId && PAR_ID[jeuId]) ecranConfig(f, PAR_ID[jeuId]); else ecranCatalogue(f);
    return true;
  }
  function esc(s) { return String(s == null ? '—' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function joueursLocaux() {
    try { var n = JSON.parse(global.localStorage.getItem('qiduel-joueurs-locaux') || '[]');
      if (!Array.isArray(n)) return [];
      var vus = {}, out = [];
      n.forEach(function (x) { if (typeof x !== 'string') return;
        var nom = x.trim().slice(0, 20), cle = nom.toLowerCase();
        if (nom && !vus[cle]) { vus[cle] = 1; out.push(nom); } });
      return out;
    } catch (e) { return []; }
  }
  var timerEtape = null, timerGen = 0;
  function arreterTimerEtape() { timerGen++; clearInterval(timerEtape); timerEtape = null; }
  function fermer(f) { arreterTimerEtape(); f.classList.remove('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.remove('ouvert'); }
  var ACCENTS = { 'Connaissance footballistique': '#22C55E', 'Déduction et bluff': '#F472B6',
    'Classement et prise de risque': '#FBBF24', 'Stratégie et construction d’équipe': '#22D3EE',
    'Mémoire et rapidité': '#A3E635', 'Duels et compétition': '#FF5A5F', 'Créativité et opinion': '#7C3AED' };
  function ecranCatalogue(f) {
    arreterTimerEtape();
    var cats = {};
    JEUX43.forEach(function (j) { (cats[j.categorie] = cats[j.categorie] || []).push(j); });
    f.innerHTML = '<h2>⚽ 43 mini-jeux football</h2><p>Sept catégories, tous jouables en local sur ce téléphone. Online : contrat prêt, serveur à brancher, aucun faux salon.</p>' +
      Object.keys(cats).map(function (cat) {
        return '<h3 style="color:' + (ACCENTS[cat] || '#7C3AED') + '">' + esc(cat) + ' · ' + cats[cat].length + '</h3><div class="jeux">' +
          cats[cat].map(function (j) {
            return '<article class="jeu" data-jf="' + esc(j.id) + '" tabindex="0" role="button"><div class="jeu-top"><div class="jeu-visuel">' + esc(j.icone) +
              '</div><div><h3>' + entier(j.numeroFoot,0,100,0) + '. ' + esc(j.nom) + '</h3><p class="desc">' + esc(j.descriptionCourte) + '</p></div></div>' +
              '<p class="meta"><span>👥 ' + entier(j.joueursMin,0,100,0) + '–' + entier(j.joueursMax,0,100,0) + '</span><span>⏱ ' + nombre(j.dureeMin) + ' min</span><span>' + esc(j.nature) + '</span></p>' +
              '<button class="jouer" type="button" data-jf-jouer="' + esc(j.id) + '">Jouer</button></article>';
          }).join('') + '</div>';
      }).join('') + '<button class="fermer" type="button" id="jf-fermer">Fermer</button>';
    f.querySelector('#jf-fermer').onclick = function () { fermer(f); };
    f.querySelectorAll('[data-jf-jouer]').forEach(function (b) {
      b.onclick = function (ev) { ev.stopPropagation(); ecranConfig(f, PAR_ID[b.dataset.jfJouer]); };
    });
    f.querySelectorAll('[data-jf]').forEach(function (c) {
      c.onclick = function () { ecranConfig(f, PAR_ID[c.dataset.jf]); };
    });
    f.scrollTop = 0;
  }
  var CLE_REPRISE = 'emovie-imposteur-en-cours';
  function sauverReprise(p) {
    if (!p || p.jeu.id !== 'foot-imposteur' || typeof localStorage === 'undefined') return;
    try { if (p.termine) localStorage.removeItem(CLE_REPRISE); else localStorage.setItem(CLE_REPRISE, JSON.stringify(p)); } catch (e) {}
  }
  function lireReprise() {
    var brut = null;
    try { brut = localStorage.getItem(CLE_REPRISE); } catch (e) { return null; }
    if (!brut) return null;
    var p = null;
    try { p = validerReprise(JSON.parse(brut)); } catch (e) { p = null; }
    if (!p) {
      /* Reprise illisible/invalide : copie en quarantaine puis suppression
         de la clé pour ne pas boucler à chaque ouverture. */
      try { localStorage.setItem(CLE_REPRISE + ':quarantaine', brut); } catch (e) {}
      try { localStorage.removeItem(CLE_REPRISE); } catch (e) {}
      return null;
    }
    return p;
  }
  function ecranConfig(f, jeu) {
    arreterTimerEtape();
    var noms = joueursLocaux();
    var reprise = jeu.id === 'foot-imposteur' ? lireReprise() : null;
    f.innerHTML = '<p class="partie-etape" style="color:' + (ACCENTS[jeu.categorie] || '#7C3AED') + '">' + esc(jeu.categorie) + ' · jeu ' + entier(jeu.numeroFoot,0,100,0) + '/43 · ' + esc(jeu.nature) + '</p>' +
      '<h2>' + esc(jeu.icone) + ' ' + esc(jeu.nom) + '</h2><p>' + esc(jeu.descriptionCourte) + '</p>' +
      '<p><b>Règles.</b> ' + esc(jeu.regles) + '</p><p><b>Victoire.</b> ' + esc(jeu.victoire) + '</p><p><b>Points.</b> ' + esc(jeu.points) + '</p>' +
      '<p>👥 ' + entier(jeu.joueursMin,0,100,0) + '–' + entier(jeu.joueursMax,0,100,0) + ' joueurs · ⏱ ' + nombre(jeu.dureeMin) + ' min · local jouable, online à brancher' +
      (jeu.compatibilites.rolesSecrets ? ' · rôles secrets' : '') + (jeu.compatibilites.equipes ? ' · équipes possibles' : '') + '</p>' +
      '<p>Joueurs locaux : ' + (noms.length ? noms.map(esc).join(', ') : 'aucun, ajoute-les via Mode local') + '</p>' +
      '<div class="filtres"><label>Variante<select id="jf-variante">' + tableau(jeu.variantes).map(function (v) { return '<option value="' + esc(v) + '">' + esc(v) + '</option>'; }).join('') + '</select></label>' +
      '<label>Difficulté<select id="jf-diff"><option value="">Auto</option><option value="1">1 Débutant</option><option value="2">2 Facile</option><option value="3">3 Intermédiaire</option><option value="4">4 Difficile</option><option value="5">5 Expert</option></select></label></div>' +
      (jeu.id === 'foot-imposteur' ? '<p><b>Règle exacte.</b> 4 à 12 joueurs, un seul téléphone. Tous voient le même footballeur secret sauf l’imposteur. Chacun écrit un indice sans nommer le joueur (+10 pts), discussion à voix haute, puis vote secret. L’imposteur est démasqué seulement si les votes contre lui dépassent la moitié des joueurs. Bon vote : +100 pts. Imposteur non démasqué : +150 pts.</p>' : '') +
      (reprise ? '<p class="salon-note">Partie interrompue retrouvée : ' + reprise.joueurs.map(function (j) { return esc(j.nom); }).join(', ') +
        ' · étape ' + (entier(reprise.index,0,500,0) + 1) + '/' + reprise.etapes.length + '.</p>' +
        '<button class="btn btn-local" type="button" id="jf-reprendre">Reprendre la partie</button> ' +
        '<button class="suggestion" type="button" id="jf-abandonner">Abandonner cette partie</button> ' : '') +
      '<button class="btn btn-local" type="button" id="jf-lancer">Jouer en local</button> ' +
      (jeu.id === 'foot-imposteur' ? '<button class="btn btn-creer" type="button" id="jf-online">Jouer en ligne, chacun son téléphone</button> ' : '') +
      '<button class="suggestion" type="button" id="jf-retour">Les 43 jeux</button>' +
      '<p id="jf-erreur" role="status"></p><button class="fermer" type="button" id="jf-fermer">Fermer</button>';
    f.querySelector('#jf-fermer').onclick = function () { fermer(f); };
    f.querySelector('#jf-retour').onclick = function () { ecranCatalogue(f); };
    var bRep = f.querySelector('#jf-reprendre');
    if (bRep) bRep.onclick = function () { var p = lireReprise(); if (!p) return;
      var e = etapeCourante(p); if (e) delete e._pret; ecranEtape(f, p, 'Partie reprise.'); };
    var bAb = f.querySelector('#jf-abandonner');
    if (bAb) bAb.onclick = function () { try { localStorage.removeItem(CLE_REPRISE); } catch (e) {} ecranConfig(f, jeu); };
    var bOn = f.querySelector('#jf-online');
    if (bOn) bOn.onclick = function () {
      if (global.EMOVIE_IMPOSTEUR_ONLINE) global.EMOVIE_IMPOSTEUR_ONLINE.ouvrir();
      else f.querySelector('#jf-erreur').textContent = 'Module online non chargé.';
    };
    f.querySelector('#jf-lancer').onclick = function () {
      var p = creerPartie(jeu.id, noms, { variante: f.querySelector('#jf-variante').value,
        difficulte: f.querySelector('#jf-diff').value ? +f.querySelector('#jf-diff').value : null });
      if (p.erreur) { f.querySelector('#jf-erreur').textContent = p.erreur + ' Ouvre Mode local pour ajouter des joueurs.'; return; }
      ecranEtape(f, p, null);
    };
    f.scrollTop = 0;
  }
  function scoresHtml(p) {
    return '<div class="scores-partie">' + tableau(p && p.joueurs).slice()
      .sort(function (a, b) { return nombre(objet(b).score) - nombre(objet(a).score); })
      .map(function (j) { j = objet(j);
        return '<span><b>' + esc(j.nom) + '</b> ' + nombre(j.score) + ' pts'
          + (j.elimine ? ' 💀' : '') + (j.equipe ? ' · ' + esc(j.equipe) : '') + '</span>'; })
      .join('') + '</div>';
  }
  function ecranEtape(f, p, message) {
    arreterTimerEtape();
    sauverReprise(p);
    var e = etapeCourante(p);
    if (!e || p.termine) return ecranFin(f, p);
    var joueur = e.joueur >= 0 ? p.joueurs[e.joueur] : null;
    var prive = e.type === 'secret' || e.type === 'vote' || e.type === 'texte' || e.type === 'proposition' ||
      e.type === 'enchere' || e.type === 'classement' || e.type === 'selection' || e.type === 'blind';
    if (prive && joueur && !e._pret) {
      f.innerHTML = '<p class="partie-etape">📱 Passe le téléphone à</p><h2 class="partie-grand">' + esc(joueur.nom) + '</h2>' +
        '<p class="partie-note">Écran de confidentialité : les autres ne regardent pas.</p>' +
        '<button class="btn-partie" type="button" id="jf-pret">Je suis ' + esc(joueur.nom) + ', je suis prêt</button>';
      var pret = false;
      f.querySelector('#jf-pret').onclick = function () {
        if (pret) return; pret = true; e._pret = true; ecranEtape(f, p, message); };
      return;
    }
    var debut = Date.now(), indicesVus = 0, choixSel = [], questionsPosees = [], soumis = false;
    function rendre(extra) {
      var corps = '';
      if (e.type === 'reponse' && e.choix) corps = '<div class="choix-partie">' + e.choix.map(function (c) {
        return '<button type="button" data-val="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div>';
      else if (e.type === 'reponse' || e.type === 'chaine') corps = '<input class="rech-input" id="jf-val" autocomplete="off" placeholder="Ta réponse"><button class="btn-partie" type="button" id="jf-ok">Valider</button>';
      else if (e.type === 'texte' || e.type === 'proposition') corps = '<input class="rech-input" id="jf-val" maxlength="' + (e.max || 120) + '" autocomplete="off" placeholder="Écris ici"><button class="btn-partie" type="button" id="jf-ok">Valider</button>';
      else if (e.type === 'vote') {
        var options = e.cible === 'joueur'
          ? p.joueurs.map(function (j, ji) { return ji === e.joueur ? '' : '<button type="button" data-val="' + ji + '">' + esc(j.nom) + (p.propositions[ji] ? '<br><small>' + esc(p.propositions[ji]) + '</small>' : '') + '</button>'; }).join('')
          : tableau(e.options).map(function (o) { return '<button type="button" data-val="' + esc(o) + '">' + esc(o) + '</button>'; }).join('');
        corps = '<div class="choix-partie">' + options + '</div>';
      } else if (e.type === 'classement') {
        corps = '<p class="partie-note">Touche dans ton ordre (' + choixSel.length + '/' + (entier(e.choisir,0,100,0) || tableau(e.items).length) + ') : ' + choixSel.map(esc).join(' → ') + '</p>' +
          '<div class="choix-partie">' + tableau(e.items).map(function (n) {
            return '<button type="button" data-val="' + esc(n) + '"' + (choixSel.indexOf(n) >= 0 ? ' class="choisi" disabled' : '') + '>' + esc(n) + '</button>'; }).join('') + '</div>' +
          '<button class="btn-partie" type="button" id="jf-ok">Valider le classement</button>';
      } else if (e.type === 'blind') {
        var prises = Object.keys(p.blind[e.joueur] || {});
        corps = '<div class="choix-partie">' + [1, 2, 3, 4, 5].map(function (pos) {
          return '<button type="button" data-val="' + pos + '"' + (prises.indexOf(String(pos)) >= 0 ? ' disabled' : '') + '>Position ' + pos + (prises.indexOf(String(pos)) >= 0 ? ' · ' + esc(p.blind[e.joueur][pos]) : '') + '</button>'; }).join('') + '</div>';
      } else if (e.type === 'selection') {
        var cout = tableau(e.items).filter(function (i) { return i && choixSel.indexOf(i.id) >= 0; })
          .reduce(function (s, i) { return s + Math.max(0, nombre(i.valeur)); }, 0);
        corps = '<p class="partie-note">Sélection ' + choixSel.length + '/' + (entier(e.choisir,0,100,0) || 1) + (nombre(e.budget) ? ' · budget ' + cout + '/' + nombre(e.budget) : '') + '</p>' +
          '<div class="choix-partie">' + e.items.map(function (i) {
            return '<button type="button" data-val="' + esc(i.id) + '"' + (choixSel.indexOf(i.id) >= 0 ? ' class="choisi"' : '') + '><b>' + esc(i.nom) + '</b> · ' + esc(i.poste) + ' · ' + esc(i.club) + ' · ' + esc(i.nationalite) + ' · ' + nombre(i.valeur) + ' pts de jeu</button>'; }).join('') + '</div>' +
          '<button class="btn-partie" type="button" id="jf-ok">Valider la sélection</button>';
      } else if (e.type === 'enchere') {
        corps = '<p class="partie-note">Budget restant : ' + Math.max(0, nombre(p.joueurs[e.joueur].budget,300)) + '</p>' +
          '<input class="rech-input" id="jf-val" type="number" min="0" max="' + Math.max(0, nombre(p.joueurs[e.joueur].budget,300)) + '" placeholder="Ta mise secrète">' +
          '<button class="btn-partie" type="button" id="jf-ok">Miser en secret</button>';
      } else if (e.type === 'estimation') {
        corps = p.joueurs.map(function (j, ji) {
          return '<label>' + esc(j.nom) + '<input class="rech-input" data-est="' + ji + '" type="number" placeholder="Estimation"></label>'; }).join('') +
          '<button class="btn-partie" type="button" id="jf-ok">Révéler la valeur</button>';
      } else if (e.type === 'detective') {
        corps = '<div class="choix-partie">' + tableau(e.questions).map(function (q, qi) { q = objet(q);
          return '<button type="button" data-q="' + qi + '"' + (questionsPosees.indexOf(qi) >= 0 ? ' disabled' : '') + '>' + esc(q.q) +
            (questionsPosees.indexOf(qi) >= 0 ? '<br><b>' + esc(q.r) + '</b>' : '') + '</button>'; }).join('') + '</div>' +
          '<p class="partie-note">Questions posées : ' + questionsPosees.length + '/' + entier(e.maxQuestions,0,100,0) + ' · chaque question coûte 25 pts</p>' +
          '<div class="choix-partie">' + tableau(e.choix).map(function (c) { return '<button type="button" data-val="' + esc(c) + '">Accuser ' + esc(c) + '</button>'; }).join('') + '</div>';
      } else corps = '<button class="btn-partie" type="button" id="jf-ok">Continuer</button>';
      f.innerHTML = '<p class="partie-etape" style="color:' + (ACCENTS[p.jeu.categorie] || '#7C3AED') + '">' + esc(p.jeu.icone) + ' ' + esc(p.jeu.nom) +
        ' · variante ' + esc(p.variante) + ' · étape ' + (entier(p.index,0,500,0) + 1) + '/' + p.etapes.length + (joueur ? ' · ' + esc(joueur.nom) : ' · tous ensemble') + '</p>' +
        '<h2>' + esc(e.titre) + '</h2><p class="partie-note">' + esc(e.texte) + '</p>' +
        (e.type === 'discussion' ? '<ol class="classement-partie">' + p.joueurs.map(function (j, ji) {
          return '<li><span><b>' + esc(j.nom) + '</b></span><small>' + esc(p.propositions[ji] || '—') + '</small></li>'; }).join('') + '</ol>' : '') +
        (tableau(e.indices).length && indicesVus ? tableau(e.indices).slice(0, indicesVus).map(function (i) { return '<p>💡 ' + esc(i) + '</p>'; }).join('') : '') +
        (message ? '<p role="status">' + esc(message) + '</p>' : '') + (extra || '') + corps +
        (indicesVus < tableau(e.indices).length ? '<button class="suggestion" type="button" id="jf-indice">Indice suivant (−15 pts)</button>' : '') +
        scoresHtml(p) + '<button class="fermer" type="button" id="jf-fermer">Quitter la partie</button>';
      f.querySelector('#jf-fermer').onclick = function () { fermer(f); };
      var bi = f.querySelector('#jf-indice');
      if (bi) bi.onclick = function () { indicesVus++; rendre(); };
      function soumettre(valeur) {
        if (soumis) return; soumis = true;
        var r = appliquerAction(p, { joueur: e.joueur, valeur: valeur, indices: indicesVus,
          tempsMs: Date.now() - debut, questions: questionsPosees });
        if (!r.ok) { soumis = false; rendre('<p role="alert">⚠️ ' + esc(r.raison) + '</p>'); return; }
        arreterTimerEtape();
        ecranEtape(f, p, r.message);
      }
      f.querySelectorAll('[data-val]').forEach(function (b) {
        b.onclick = function () {
          if (e.type === 'classement') {
            if (choixSel.indexOf(b.dataset.val) < 0) choixSel.push(b.dataset.val);
            rendre(); return; }
          if (e.type === 'selection') {
            var id = b.dataset.val, k = choixSel.indexOf(id);
            if (k >= 0) choixSel.splice(k, 1); else if (choixSel.length < (e.choisir || 1)) choixSel.push(id);
            rendre(); return;
          }
          soumettre(e.type === 'vote' && e.cible === 'joueur' ? +b.dataset.val : b.dataset.val);
        };
      });
      f.querySelectorAll('[data-q]').forEach(function (b) {
        b.onclick = function () {
          if (questionsPosees.length < e.maxQuestions) questionsPosees.push(+b.dataset.q);
          rendre();
        };
      });
      var ok = f.querySelector('#jf-ok');
      if (ok) ok.onclick = function () {
        if (e.type === 'classement' || e.type === 'selection') return soumettre(choixSel);
        if (e.type === 'estimation') {
          var est = {};
          f.querySelectorAll('[data-est]').forEach(function (inp) { est[inp.dataset.est] = inp.value; });
          return soumettre(est);
        }
        var champ = f.querySelector('#jf-val');
        soumettre(champ ? champ.value : null);
      };
    }
    rendre();
    /* Un seul timer par étape, créé hors de rendre() : indice, sélection,
       classement ou erreur re-rendent sans empiler d'intervalles. */
    if (nombre(e.tempsSec) > 0) {
      var gen = ++timerGen;
      var deadline = Date.now() + Math.min(3600, nombre(e.tempsSec)) * 1000;
      timerEtape = setInterval(function () {
        if (gen !== timerGen) return;
        if (!document.body.contains(f) || !f.classList.contains('ouvert')) {
          arreterTimerEtape(); return; }
        if (Date.now() >= deadline) {
          arreterTimerEtape();
          soumettre(e.type === 'reponse' ? '' : null); }
      }, 250);
    }
    f.scrollTop = 0;
  }
  function ecranFin(f, p) {
    arreterTimerEtape();
    sauverReprise(p);
    var r = resultat(p);
    if (global.QIDUEL_SOCIAL && !p._resultatEnregistre) {
      p._resultatEnregistre = true;
      var res = { id: p.id, jeuId: p.jeu.id, jeuNom: p.jeu.nom, univers: 'football',
        dureeMs: r.dureeMs, egalite: r.egalite, classement: r.classement };
      try { global.QIDUEL_SOCIAL.enregistrerResultatLocal(res); } catch (e) {}
      try { if (global.QIDUEL_COMP) global.QIDUEL_COMP.enregistrerResultatLocal(res); } catch (e) {}
    }
    f.innerHTML = '<p class="partie-etape">Résultats · ' + esc(p.jeu.nom) + '</p><h2>' +
      (r.egalite ? 'Égalité parfaite !' : '🏆 ' + esc(r.vainqueur.pseudo) + ' gagne !') + '</h2>' +
      (r.equipes ? '<p>Équipes : ' + Object.keys(r.equipes).map(function (k) { return esc(k) + ' ' + nombre(r.equipes[k]) + ' pts'; }).join(' · ') + '</p>' : '') +
      '<ol class="classement-partie">' + r.classement.map(function (c) {
        return '<li><span>' + entier(c.rang,0,1000,0) + '. ' + esc(c.pseudo) + (c.elimine ? ' 💀' : '') + '</span><b>' + nombre(c.score) + ' pts</b><small>' + entier(c.bonnes,0,100000,0) + ' ✓ · ' + entier(c.mauvaises,0,100000,0) + ' ✗</small></li>'; }).join('') + '</ol>' +
      (r.revelation ? '<p class="partie-note">' + (r.revelation.demasque ? '🎯 Imposteur démasqué !' : '🎭 L’imposteur s’en sort !') +
        ' C’était <b>' + esc(r.revelation.imposteur) + '</b>. Joueur secret : <b>' + esc(r.revelation.sujet || '—') + '</b>. ' +
        entier(r.revelation.votesContre,0,1000,0) + ' vote(s) contre lui, il en fallait ' + entier(r.revelation.seuil,0,1000,0) + ' sur ' + entier(r.revelation.joueurs,0,1000,0) + ' joueurs.</p>' +
        '<ol class="classement-partie">' + r.revelation.votes.map(function (v) {
          return '<li><span>' + esc(v.votant) + '</span><small>a voté ' + esc(v.cible) + '</small></li>'; }).join('') + '</ol>' : '') +
      '<p class="partie-note">' + entier(r.etapes,0,500,0) + ' étapes · ' + Math.round(Math.max(0,nombre(r.dureeMs)) / 1000) + ' s · ' + esc(p.jeu.nature) + '</p>' +
      '<button class="btn-partie" type="button" id="jf-revanche">Revanche</button> ' +
      '<button class="suggestion" type="button" id="jf-retour">Les 43 jeux</button>' +
      '<button class="fermer" type="button" id="jf-fermer">Fermer</button>';
    f.querySelector('#jf-fermer').onclick = function () { fermer(f); };
    f.querySelector('#jf-retour').onclick = function () { ecranCatalogue(f); };
    f.querySelector('#jf-revanche').onclick = function () {
      var np = creerPartie(p.jeu.id, p.joueurs.map(function (j) { return j.nom; }), { variante: p.variante });
      if (!np.erreur) ecranEtape(f, np, null);
    };
    f.scrollTop = 0;
  }
  api.ouvrir = ouvrir;
  api.ecranCatalogue = ecranCatalogue;

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.EMOVIE_JEUX_FOOT = api;
})(typeof window !== 'undefined' ? window : globalThis);

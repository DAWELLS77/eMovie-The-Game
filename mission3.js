'use strict';
/* Mission3 — moteur local pur (navigateur + Node, aucun DOM, aucun réseau).
   Deux jeux, thèmes 'ldc' | 'worldcup' (culture aussi 'mixte') :
   - Culture : 1 à 8 joueurs en local, questions qcm/nombre/direct/vf/mystere,
     tour par tour, révélation, classement. IA optionnelle.
   - XI : 1 à 4 joueurs, formations 4-3-3 / 4-2-3-1 / 3-5-2 / 4-4-2,
     modes 'aveugle' (placer ou refuser, refus limités), 'draft' (choisir
     parmi des offres), 'budget' (choix abordable + réserve + secours).
     Exclusivité globale : un joueur placé n'est plus jamais proposé.
   Données : window.EMOVIE_MISSION3_DATA (ou opts.data). État sérialisable
   en JSON (le générateur aléatoire est un entier dans l'état). */
(function (global) {

  /* ---------------- Formations ----------------
     x : 0 (gauche) → 100 (droite) ; y : 0 (attaque, haut) → 100 (gardien, bas). */
  function slot(id, label, ligne, x, y) { return { id: id, label: label, ligne: ligne, x: x, y: y }; }
  var FORMATIONS = {
    '4-3-3': [
      slot('GB', 'Gardien', 'GB', 50, 92),
      slot('DG', 'Défenseur gauche', 'DEF', 15, 72), slot('DC1', 'Défenseur central', 'DEF', 38, 76),
      slot('DC2', 'Défenseur central', 'DEF', 62, 76), slot('DD', 'Défenseur droit', 'DEF', 85, 72),
      slot('MC1', 'Milieu central', 'MIL', 30, 50), slot('MDF', 'Milieu défensif', 'MIL', 50, 58),
      slot('MC2', 'Milieu central', 'MIL', 70, 50),
      slot('AG', 'Ailier gauche', 'ATT', 15, 22), slot('BU', 'Avant-centre', 'ATT', 50, 14),
      slot('AD', 'Ailier droit', 'ATT', 85, 22)
    ],
    '4-2-3-1': [
      slot('GB', 'Gardien', 'GB', 50, 92),
      slot('DG', 'Défenseur gauche', 'DEF', 15, 72), slot('DC1', 'Défenseur central', 'DEF', 38, 76),
      slot('DC2', 'Défenseur central', 'DEF', 62, 76), slot('DD', 'Défenseur droit', 'DEF', 85, 72),
      slot('MDF1', 'Milieu défensif', 'MIL', 35, 58), slot('MDF2', 'Milieu défensif', 'MIL', 65, 58),
      slot('MG', 'Milieu gauche', 'MIL', 15, 38), slot('MOC', 'Milieu offensif', 'MIL', 50, 36),
      slot('MD', 'Milieu droit', 'MIL', 85, 38),
      slot('BU', 'Avant-centre', 'ATT', 50, 14)
    ],
    '3-5-2': [
      slot('GB', 'Gardien', 'GB', 50, 92),
      slot('DC1', 'Défenseur central', 'DEF', 25, 74), slot('DC2', 'Défenseur central', 'DEF', 50, 78),
      slot('DC3', 'Défenseur central', 'DEF', 75, 74),
      slot('PG', 'Piston gauche', 'MIL', 10, 50), slot('MC1', 'Milieu central', 'MIL', 32, 54),
      slot('MDF', 'Milieu défensif', 'MIL', 50, 60), slot('MC2', 'Milieu central', 'MIL', 68, 54),
      slot('PD', 'Piston droit', 'MIL', 90, 50),
      slot('BU1', 'Attaquant', 'ATT', 35, 16), slot('BU2', 'Attaquant', 'ATT', 65, 16)
    ],
    '4-4-2': [
      slot('GB', 'Gardien', 'GB', 50, 92),
      slot('DG', 'Défenseur gauche', 'DEF', 15, 72), slot('DC1', 'Défenseur central', 'DEF', 38, 76),
      slot('DC2', 'Défenseur central', 'DEF', 62, 76), slot('DD', 'Défenseur droit', 'DEF', 85, 72),
      slot('MG', 'Milieu gauche', 'MIL', 15, 46), slot('MC1', 'Milieu central', 'MIL', 38, 52),
      slot('MC2', 'Milieu central', 'MIL', 62, 52), slot('MD', 'Milieu droit', 'MIL', 85, 46),
      slot('BU1', 'Attaquant', 'ATT', 35, 16), slot('BU2', 'Attaquant', 'ATT', 65, 16)
    ]
  };

  /* ---------------- Utilitaires ---------------- */
  function donnees(opts) {
    var d = (opts && opts.data) || global.EMOVIE_MISSION3_DATA;
    if (!d || !d.questions || !d.joueurs) throw new Error('Données Mission3 non chargées');
    return d;
  }
  function graine(seed) {
    var h = 2166136261, s = String(seed == null ? Date.now() : seed), i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0 || 1;
  }
  /* mulberry32 à état porté par l'état de partie (sérialisable). */
  function alea(etat) {
    etat._rng = (etat._rng + 0x6D2B79F5) | 0;
    var t = Math.imul(etat._rng ^ (etat._rng >>> 15), 1 | etat._rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function melanger(etat, arr) {
    var a = arr.slice(), i, j, t;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(alea(etat) * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function normaliser(s) {
    return String(s == null ? '' : s).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[’']/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
      .replace(/^(le|la|les|l|un|une|des|du|de|the) /, '');
  }
  function nomsJoueurs(opts, min, max, jeu) {
    var noms = (opts.joueurs || []).map(function (n) {
      return typeof n === 'string' ? n.trim() : String((n && n.nom) || '').trim();
    }).filter(Boolean);
    if (!noms.length) {
      var nb = Math.max(min, Math.min(max, opts.nbJoueurs || min));
      for (var i = 0; i < nb; i++) noms.push('Joueur ' + (i + 1));
    }
    if (opts.ia && noms.length < max) noms.push(opts.nomIA || 'IA');
    if (noms.length < min || noms.length > max)
      throw new Error(jeu + ' : ' + min + ' à ' + max + ' joueurs (reçu ' + noms.length + ')');
    return noms;
  }
  function estIA(opts, noms, i) {
    return !!(opts.ia && i === noms.length - 1 && noms[i] === (opts.nomIA || 'IA'));
  }

  /* ================= CULTURE ================= */
  function poolQuestions(data, theme) {
    if (theme === 'mixte') return data.questions.ldc.concat(data.questions.worldcup);
    if (!data.questions[theme]) throw new Error('Thème inconnu : ' + theme);
    return data.questions[theme];
  }
  function questionPublique(qst) {
    var p = { id: qst.id, theme: qst.theme, categorie: qst.categorie,
      difficulte: qst.difficulte, type: qst.type, question: qst.question };
    if (qst.choix) p.choix = qst.choix.slice();
    if (qst.unite) p.unite = qst.unite;
    if (qst.indices) p.nbIndices = qst.indices.length;
    return p;
  }
  function poserQuestion(etat) {
    var qst = etat._file[etat.index];
    etat.questionCourante = questionPublique(qst);
    etat.indicesReveles = [];
    etat.correction = null;
    etat.phase = 'question';
  }
  /* opts: joueurs[]|nbJoueurs (1-8), theme ldc|worldcup|mixte, manches (par
     joueur, défaut 5) ou nbQuestions (total, arrondi au multiple du nombre de
     joueurs), types[], difficulteMax 1-3, ia bool, niveauIA 0-1, seed, data. */
  function creerCulture(opts) {
    opts = opts || {};
    var data = donnees(opts);
    var noms = nomsJoueurs(opts, 1, 8, 'Culture');
    var theme = opts.theme || 'ldc';
    var pool = poolQuestions(data, theme).filter(function (qst) {
      if (opts.types && opts.types.indexOf(qst.type) < 0) return false;
      if (opts.difficulteMax && qst.difficulte > opts.difficulteMax) return false;
      return true;
    });
    var manches = opts.manches || (opts.nbQuestions
      ? Math.max(1, Math.round(opts.nbQuestions / noms.length)) : 5);
    var total = manches * noms.length;
    if (pool.length < total)
      throw new Error('Pas assez de questions (' + pool.length + ' < ' + total + ') : réduis les manches ou élargis les filtres');
    var etat = {
      kind: 'culture', theme: theme, phase: 'question', index: 0, total: total,
      manches: manches, actif: 0, niveauIA: opts.niveauIA == null ? 0.65 : opts.niveauIA,
      joueurs: noms.map(function (nom, i) {
        return { id: 'j' + i, nom: nom, estIA: estIA(opts, noms, i), score: 0,
          bonnes: 0, reponses: 0, serie: 0, meilleureSerie: 0 };
      }),
      historique: [], questionCourante: null, correction: null, indicesReveles: [],
      _rng: graine(opts.seed), _file: []
    };
    /* Tirage équilibré : on mélange par type puis on entrelace. */
    var parType = {};
    melanger(etat, pool).forEach(function (qst) {
      (parType[qst.type] = parType[qst.type] || []).push(qst);
    });
    var types = Object.keys(parType), file = [], reste = true;
    while (file.length < total && reste) {
      reste = false;
      types.forEach(function (t) {
        if (parType[t].length && file.length < total) { file.push(parType[t].shift()); reste = true; }
      });
    }
    etat._file = file;
    poserQuestion(etat);
    return etat;
  }
  function revelerIndice(etat) {
    if (etat.kind !== 'culture' || etat.phase !== 'question') throw new Error('Aucune question en cours');
    var qst = etat._file[etat.index];
    if (!qst.indices || etat.indicesReveles.length >= qst.indices.length)
      throw new Error('Plus d’indice disponible');
    var indice = qst.indices[etat.indicesReveles.length];
    etat.indicesReveles.push(indice);
    return indice;
  }
  function juger(qst, reponse) {
    if (qst.type === 'nombre') {
      var n = typeof reponse === 'number' ? reponse
        : parseFloat(String(reponse).replace(',', '.').replace(/[^0-9.\-]/g, ''));
      if (!isFinite(n)) return { correct: false, part: 0 };
      var ecart = Math.abs(n - qst.valeur);
      var rel = qst.valeur ? ecart / Math.abs(qst.valeur) : ecart;
      if (ecart === 0) return { correct: true, part: 1 };
      if (rel <= 0.05) return { correct: false, part: 0.6 };
      if (rel <= 0.15) return { correct: false, part: 0.3 };
      return { correct: false, part: 0 };
    }
    if (qst.type === 'vf') {
      var v = typeof reponse === 'boolean' ? (reponse ? 'vrai' : 'faux') : normaliser(reponse);
      var ok = v === normaliser(qst.reponse);
      return { correct: ok, part: ok ? 1 : 0 };
    }
    if (qst.type === 'qcm') {
      var texte = typeof reponse === 'number' ? (qst.choix || [])[reponse] : reponse;
      var ok2 = normaliser(texte) === normaliser(qst.reponse);
      return { correct: ok2, part: ok2 ? 1 : 0 };
    }
    /* direct / mystere : réponse ou alias, accents et articles ignorés ;
       accepté aussi si tous les mots de la réponse sont dans la saisie. */
    var saisie = ' ' + normaliser(reponse) + ' ';
    var cibles = [qst.reponse].concat(qst.alias || []);
    for (var i = 0; i < cibles.length; i++) {
      var c = normaliser(cibles[i]);
      if (!c) continue;
      if (saisie.trim() === c) return { correct: true, part: 1 };
      var mots = c.split(' ');
      if (c.length >= 4 && mots.every(function (m) { return saisie.indexOf(' ' + m + ' ') >= 0; }))
        return { correct: true, part: 1 };
    }
    return { correct: false, part: 0 };
  }
  function reponseIA(etat, qst) {
    var p = etat.niveauIA - (qst.difficulte - 1) * 0.15;
    var reussit = alea(etat) < Math.max(0.1, Math.min(0.95, p));
    if (qst.type === 'nombre') {
      if (reussit) return qst.valeur;
      var f = 0.7 + alea(etat) * 0.7;
      return Math.max(0, Math.round(qst.valeur * f));
    }
    if (qst.type === 'vf') return reussit ? qst.reponse : (qst.reponse === 'Vrai' ? 'Faux' : 'Vrai');
    if (qst.type === 'qcm') {
      if (reussit) return qst.reponse;
      var autres = qst.choix.filter(function (c) { return c !== qst.reponse; });
      return autres[Math.floor(alea(etat) * autres.length)];
    }
    return reussit ? qst.reponse : 'Je ne sais pas';
  }
  /* repondreCulture(etat, reponse, {tempsRestant, tempsTotal}) -> correction.
     Sans réponse et joueur actif IA : l'IA répond. Bonus temps max +50. */
  function repondreCulture(etat, reponse, opts) {
    if (etat.kind !== 'culture' || etat.phase !== 'question')
      throw new Error('Aucune question en attente de réponse');
    var joueur = etat.joueurs[etat.actif];
    if (reponse == null) {
      if (!joueur.estIA) throw new Error('Réponse manquante');
      reponse = reponseIA(etat, etat._file[etat.index]);
    }
    var qst = etat._file[etat.index];
    var verdict = juger(qst, reponse);
    var base = qst.difficulte * 100;
    var malusIndices = Math.min(0.75, etat.indicesReveles.length * 0.25);
    var points = Math.round(base * verdict.part * (1 - malusIndices));
    if (opts && opts.tempsTotal > 0 && verdict.part > 0) {
      var ratio = Math.max(0, Math.min(1, (opts.tempsRestant || 0) / opts.tempsTotal));
      points += Math.round(50 * ratio * verdict.part);
    }
    joueur.score += points;
    joueur.reponses++;
    if (verdict.correct) { joueur.bonnes++; joueur.serie++; }
    else joueur.serie = 0;
    joueur.meilleureSerie = Math.max(joueur.meilleureSerie, joueur.serie);
    etat.phase = 'revelation';
    etat.correction = { joueur: joueur.nom, reponseDonnee: reponse,
      bonneReponse: qst.reponse, correct: verdict.correct, part: verdict.part,
      points: points, explication: qst.explication };
    etat.historique.push({ questionId: qst.id, joueur: joueur.nom,
      reponseDonnee: reponse, correct: verdict.correct, points: points });
    return etat.correction;
  }
  /* Révèle sans répondre (0 point) ou renvoie la correction déjà produite. */
  function revelerCulture(etat) {
    if (etat.kind !== 'culture') throw new Error('Pas une partie culture');
    if (etat.phase === 'revelation') return etat.correction;
    if (etat.phase !== 'question') throw new Error('Partie terminée');
    var joueur = etat.joueurs[etat.actif], qst = etat._file[etat.index];
    joueur.reponses++; joueur.serie = 0;
    etat.phase = 'revelation';
    etat.correction = { joueur: joueur.nom, reponseDonnee: null,
      bonneReponse: qst.reponse, correct: false, part: 0, points: 0,
      explication: qst.explication };
    etat.historique.push({ questionId: qst.id, joueur: joueur.nom,
      reponseDonnee: null, correct: false, points: 0 });
    return etat.correction;
  }
  function suivantCulture(etat) {
    if (etat.kind !== 'culture' || etat.phase !== 'revelation')
      throw new Error('Réponds ou révèle avant de passer à la suite');
    etat.index++;
    if (etat.index >= etat.total) {
      etat.phase = 'termine'; etat.questionCourante = null; etat.correction = null;
      etat.classementFinal = classement(etat);
      return etat;
    }
    etat.actif = etat.index % etat.joueurs.length;
    poserQuestion(etat);
    return etat;
  }

  /* ================= XI ================= */
  function poolJoueurs(data, theme) {
    if (!data.joueurs[theme]) throw new Error('Thème inconnu : ' + theme);
    return data.joueurs[theme];
  }
  /* opts: joueurs[]|nbJoueurs (1-4), theme, formation (nom ou tableau par
     joueur), mode aveugle|draft|budget, budget (défaut 120, monnaie de jeu),
     refusMax (aveugle, défaut 3), offres (draft/budget, défaut 3), ia, seed, data. */
  function creerXI(opts) {
    opts = opts || {};
    var data = donnees(opts);
    var noms = nomsJoueurs(opts, 1, 4, 'XI');
    var theme = opts.theme || 'ldc';
    var pool = poolJoueurs(data, theme);
    if (pool.length < noms.length * 11)
      throw new Error('Pool trop petit pour ' + noms.length + ' XI sans doublon');
    var mode = ['aveugle', 'draft', 'budget'].indexOf(opts.mode) >= 0 ? opts.mode : 'aveugle';
    var budget = opts.budget == null ? 120 : opts.budget;
    var etat = {
      kind: 'xi', theme: theme, mode: mode, phase: 'choix', actif: 0, tour: 1,
      budgetInitial: budget, refusMax: opts.refusMax == null ? 3 : opts.refusMax,
      nbOffres: Math.max(2, Math.min(5, opts.offres || 3)),
      niveauIA: opts.niveauIA == null ? 0.65 : opts.niveauIA,
      joueurs: noms.map(function (nom, i) {
        var formation = Array.isArray(opts.formation) ? opts.formation[i] : (opts.formation || '4-3-3');
        if (!FORMATIONS[formation]) throw new Error('Formation inconnue : ' + formation);
        return { id: 'j' + i, nom: nom, estIA: estIA(opts, noms, i), formation: formation,
          slots: FORMATIONS[formation].map(function (s) {
            return { id: s.id, label: s.label, ligne: s.ligne, x: s.x, y: s.y, joueurId: null };
          }),
          budgetRestant: budget, refusRestants: opts.refusMax == null ? 3 : opts.refusMax,
          refuses: [], valeurTotale: 0 };
      }),
      utilises: {}, propositionCourante: null, historique: [], verdict: null,
      _rng: graine(opts.seed), _pool: pool
    };
    return etat;
  }
  function joueurParId(etat, id) {
    for (var i = 0; i < etat._pool.length; i++)
      if (etat._pool[i].id === id) return etat._pool[i];
    return null;
  }
  function slotsLibres(joueur) { return joueur.slots.filter(function (s) { return !s.joueurId; }); }
  function compatible(candidat, slot) { return candidat.postes.indexOf(slot.ligne) >= 0; }
  function slotsCompatibles(joueur, candidat) {
    return slotsLibres(joueur).filter(function (s) { return compatible(candidat, s); })
      .map(function (s) { return s.id; });
  }
  function candidats(etat, joueur, exigerCompatible) {
    var libres = slotsLibres(joueur);
    return etat._pool.filter(function (c) {
      if (etat.utilises[c.id] != null) return false;
      if (joueur.refuses.indexOf(c.id) >= 0) return false;
      if (exigerCompatible && !libres.some(function (s) { return compatible(c, s); })) return false;
      return true;
    });
  }
  /* Réserve minimale : somme des valeurs les moins chères, distinctes,
     compatibles avec chaque slot restant (appariement glouton, lignes rares
     d'abord). Contexte précalculé par proposition : moins chers par ligne. */
  function contexteReserve(etat) {
    var parLigne = { GB: [], DEF: [], MIL: [], ATT: [] };
    etat._pool.filter(function (c) { return etat.utilises[c.id] == null; })
      .sort(function (a, b) { return a.valeurJeu - b.valeurJeu; })
      .forEach(function (c) {
        c.postes.forEach(function (l) {
          if (parLigne[l].length < 14) parLigne[l].push(c);
        });
      });
    return parLigne;
  }
  function reserveMinimale(parLigne, slotsRestants, exclusId) {
    var rarete = { GB: 0, DEF: 1, MIL: 2, ATT: 3 };
    var ordre = slotsRestants.slice().sort(function (a, b) {
      return rarete[a.ligne] - rarete[b.ligne];
    });
    var pris = {}, total = 0, i, k, liste, choix;
    for (i = 0; i < ordre.length; i++) {
      liste = parLigne[ordre[i].ligne]; choix = null;
      for (k = 0; k < liste.length; k++) {
        if (!pris[liste[k].id] && liste[k].id !== exclusId) { choix = liste[k]; break; }
      }
      if (!choix) return Infinity;
      pris[choix.id] = true; total += choix.valeurJeu;
    }
    return total;
  }
  function offrePublique(etat, joueur, candidat, prix, secours) {
    return { joueurId: candidat.id, nom: candidat.nom, nationalite: candidat.nationalite,
      poste: candidat.poste, postes: candidat.postes.slice(), equipe: candidat.equipe,
      titres: candidat.titres, buts: candidat.buts, matchs: candidat.matchs,
      valeurJeu: candidat.valeurJeu, noteJeu: candidat.noteJeu,
      prix: prix == null ? candidat.valeurJeu : prix, secours: !!secours,
      slotsCompatibles: slotsCompatibles(joueur, candidat) };
  }
  /* Proposition du tour, idempotente jusqu'à agirXI.
     aveugle -> {mode, joueur: offre} ; draft/budget -> {mode, offres:[...]}. */
  function propositionXI(etat) {
    if (etat.kind !== 'xi') throw new Error('Pas une partie XI');
    if (etat.phase === 'termine') return null;
    if (etat.propositionCourante) return etat.propositionCourante;
    var joueur = etat.joueurs[etat.actif];
    var libres = slotsLibres(joueur);
    var prop;
    if (etat.mode === 'aveugle') {
      var pool = candidats(etat, joueur, true);
      if (!pool.length) pool = candidats(etat, joueur, false); /* secours hors poste */
      if (!pool.length) throw new Error('Plus aucun joueur disponible');
      var tire = pool[Math.floor(alea(etat) * pool.length)];
      prop = { mode: 'aveugle', joueur: offrePublique(etat, joueur, tire),
        refusRestants: joueur.refusRestants };
    } else if (etat.mode === 'draft') {
      var poolD = melanger(etat, candidats(etat, joueur, true));
      /* Offres variées : lignes différentes d'abord. */
      var offres = [], lignesVues = {};
      poolD.forEach(function (c) {
        if (offres.length < etat.nbOffres && !lignesVues[c.poste]) {
          offres.push(c); lignesVues[c.poste] = true;
        }
      });
      poolD.forEach(function (c) {
        if (offres.length < etat.nbOffres && offres.indexOf(c) < 0) offres.push(c);
      });
      if (!offres.length) offres = candidats(etat, joueur, false).slice(0, etat.nbOffres);
      prop = { mode: 'draft', offres: offres.map(function (c) { return offrePublique(etat, joueur, c); }) };
    } else { /* budget */
      var poolB = candidats(etat, joueur, true);
      var parLigne = contexteReserve(etat);
      var faisables = poolB.filter(function (c) {
        /* Il doit rester de quoi remplir les autres slots au moins cher. */
        var autres = libres.filter(function (s) { return !compatible(c, s); });
        var restants = libres.length - 1;
        /* Réserve calculée sur les slots restants les plus contraints :
           on retire un slot compatible avec c, le plus facile à pourvoir. */
        var compatibles = libres.filter(function (s) { return compatible(c, s); });
        var sansUn = autres.concat(compatibles.slice(1));
        return c.valeurJeu + reserveMinimale(parLigne, sansUn.slice(0, restants), c.id)
          <= joueur.budgetRestant;
      });
      var offresB;
      if (faisables.length) {
        /* Un abordable garanti + variété de prix/notes. */
        var tries = melanger(etat, faisables);
        var abordable = faisables.slice().sort(function (a, b) { return a.valeurJeu - b.valeurJeu; })[0];
        offresB = [abordable];
        tries.forEach(function (c) {
          if (offresB.length < etat.nbOffres && offresB.indexOf(c) < 0) offresB.push(c);
        });
        prop = { mode: 'budget', budgetRestant: joueur.budgetRestant,
          offres: offresB.map(function (c) { return offrePublique(etat, joueur, c); }) };
      } else {
        /* Secours : le moins cher compatible, prix plafonné pour pouvoir finir. */
        var secoursPool = (poolB.length ? poolB : candidats(etat, joueur, false))
          .sort(function (a, b) { return a.valeurJeu - b.valeurJeu; });
        if (!secoursPool.length) throw new Error('Plus aucun joueur disponible');
        var s = secoursPool[0];
        var prix = Math.max(0, Math.min(s.valeurJeu,
          joueur.budgetRestant - (libres.length - 1)));
        prop = { mode: 'budget', budgetRestant: joueur.budgetRestant, secours: true,
          offres: [offrePublique(etat, joueur, s, prix, true)] };
      }
    }
    etat.propositionCourante = prop;
    return prop;
  }
  function avancerXI(etat) {
    etat.propositionCourante = null;
    if (etat.joueurs.every(function (j) { return slotsLibres(j).length === 0; })) {
      etat.phase = 'termine';
      etat.verdict = verdictXI(etat);
      return;
    }
    do { etat.actif = (etat.actif + 1) % etat.joueurs.length; }
    while (slotsLibres(etat.joueurs[etat.actif]).length === 0);
    etat.tour++;
  }
  /* agirXI(etat, action) :
     aveugle : {type:'placer', slotId} | {type:'refuser'}
     draft/budget : {type:'choisir', joueurId, slotId}
     Placer hors poste est autorisé (malus d'alchimie), slot occupé interdit.
     Sans action et joueur actif IA : l'IA joue. */
  function agirXI(etat, action) {
    if (etat.kind !== 'xi' || etat.phase === 'termine') throw new Error('Partie XI terminée');
    var joueur = etat.joueurs[etat.actif];
    if (!action) {
      if (!joueur.estIA) throw new Error('Action manquante');
      action = actionIA(etat);
    }
    var prop = propositionXI(etat);
    if (action.type === 'refuser') {
      if (etat.mode !== 'aveugle') throw new Error('Refus seulement en mode aveugle');
      if (joueur.refusRestants <= 0) throw new Error('Plus de refus disponible');
      joueur.refusRestants--;
      joueur.refuses.push(prop.joueur.joueurId);
      etat.historique.push({ joueur: joueur.nom, action: 'refuser',
        joueurId: prop.joueur.joueurId });
      etat.propositionCourante = null; /* même joueur, nouveau tirage */
      return { ok: true, action: 'refuser', refusRestants: joueur.refusRestants };
    }
    var offre;
    if (etat.mode === 'aveugle') {
      if (action.type !== 'placer') throw new Error('Action attendue : placer ou refuser');
      offre = prop.joueur;
    } else {
      if (action.type !== 'choisir') throw new Error('Action attendue : choisir');
      offre = prop.offres.filter(function (o) { return o.joueurId === action.joueurId; })[0];
      if (!offre) throw new Error('Joueur hors des offres du tour');
    }
    var slot = joueur.slots.filter(function (s) { return s.id === action.slotId; })[0];
    if (!slot) throw new Error('Slot inconnu : ' + action.slotId);
    if (slot.joueurId) throw new Error('Slot déjà occupé : ' + action.slotId);
    if (etat.utilises[offre.joueurId] != null) throw new Error('Joueur déjà pris (exclusivité)');
    var prix = etat.mode === 'budget' ? offre.prix : offre.valeurJeu;
    if (etat.mode === 'budget' && prix > joueur.budgetRestant)
      throw new Error('Budget insuffisant');
    slot.joueurId = offre.joueurId;
    etat.utilises[offre.joueurId] = etat.actif;
    joueur.valeurTotale += prix;
    if (etat.mode === 'budget') joueur.budgetRestant -= prix;
    etat.historique.push({ joueur: joueur.nom, action: 'placer',
      joueurId: offre.joueurId, slotId: slot.id, prix: prix,
      horsPoste: offre.postes.indexOf(slot.ligne) < 0 });
    avancerXI(etat);
    return { ok: true, action: 'placer', joueurId: offre.joueurId, slotId: slot.id,
      phase: etat.phase, verdict: etat.verdict };
  }
  function meilleurSlot(joueur, offre) {
    var libres = slotsLibres(joueur);
    var compat = libres.filter(function (s) { return offre.postes.indexOf(s.ligne) >= 0; });
    var pool = compat.length ? compat : libres;
    /* Priorité aux lignes rares : gardien d'abord, puis défense. */
    var ordre = { GB: 0, DEF: 1, MIL: 2, ATT: 3 };
    return pool.slice().sort(function (a, b) { return ordre[a.ligne] - ordre[b.ligne]; })[0];
  }
  function actionIA(etat) {
    var joueur = etat.joueurs[etat.actif];
    var prop = propositionXI(etat);
    if (etat.mode === 'aveugle') {
      var o = prop.joueur;
      var libres = slotsLibres(joueur).length;
      if (joueur.refusRestants > 0 && libres > 3 && o.noteJeu < 82
          && alea(etat) < etat.niveauIA)
        return { type: 'refuser' };
      return { type: 'placer', slotId: meilleurSlot(joueur, o).id };
    }
    var offres = prop.offres.slice();
    offres.sort(function (a, b) {
      var sa = a.noteJeu - (etat.mode === 'budget' ? a.prix * 0.35 : 0)
        + (a.slotsCompatibles.length ? 4 : -8);
      var sb = b.noteJeu - (etat.mode === 'budget' ? b.prix * 0.35 : 0)
        + (b.slotsCompatibles.length ? 4 : -8);
      return sb - sa;
    });
    var choix = offres[0];
    return { type: 'choisir', joueurId: choix.joueurId,
      slotId: meilleurSlot(joueur, choix).id };
  }
  /* Score d'un XI : note de jeu moyenne, alchimie (équipes/nationalités/
     éditions communes, compatibilité de poste, équilibre des lignes),
     stats connues seulement (null ignorés). */
  function scoreXI(etat, index) {
    var joueur = etat.joueurs[index];
    var places = joueur.slots.filter(function (s) { return s.joueurId; })
      .map(function (s) { return { slot: s, j: joueurParId(etat, s.joueurId) }; });
    var lignes = {};
    ['GB', 'DEF', 'MIL', 'ATT'].forEach(function (l) {
      var dans = places.filter(function (p) { return p.slot.ligne === l; });
      lignes[l] = { places: dans.length,
        noteMoyenne: dans.length
          ? Math.round(dans.reduce(function (t, p) { return t + p.j.noteJeu; }, 0) / dans.length * 10) / 10
          : null };
    });
    var noteMoyenne = places.length
      ? places.reduce(function (t, p) { return t + p.j.noteJeu; }, 0) / places.length : 0;
    var horsPoste = places.filter(function (p) {
      return p.j.postes.indexOf(p.slot.ligne) < 0;
    }).length;
    var pairesEquipe = 0, pairesNation = 0, pairesEdition = 0, i, k;
    for (i = 0; i < places.length; i++) for (k = i + 1; k < places.length; k++) {
      if (places[i].j.equipe === places[k].j.equipe) pairesEquipe++;
      if (places[i].j.nationalite === places[k].j.nationalite) pairesNation++;
      if (places[i].j.participations.some(function (a) {
        return places[k].j.participations.indexOf(a) >= 0;
      })) pairesEdition++;
    }
    var notesLignes = ['GB', 'DEF', 'MIL', 'ATT']
      .map(function (l) { return lignes[l].noteMoyenne; })
      .filter(function (n) { return n != null; });
    var ecartLignes = notesLignes.length > 1
      ? Math.max.apply(null, notesLignes) - Math.min.apply(null, notesLignes) : 0;
    var alchimie = Math.max(0, Math.min(100, Math.round(
      45 + Math.min(18, pairesEquipe * 2) + Math.min(10, pairesNation)
      + Math.min(12, pairesEdition) - horsPoste * 6 - Math.max(0, ecartLignes - 6))));
    var stats = { titres: 0, buts: 0, matchs: 0, joueursAvecStats: 0 };
    places.forEach(function (p) {
      var connu = false;
      ['titres', 'buts', 'matchs'].forEach(function (champ) {
        if (p.j[champ] != null) { stats[champ] += p.j[champ]; connu = true; }
      });
      if (connu) stats.joueursAvecStats++;
    });
    var total = Math.round(noteMoyenne * 10 + alchimie * 2
      + Math.min(60, stats.titres * 2) + Math.min(40, stats.buts / 10));
    return { joueur: joueur.nom, formation: joueur.formation, places: places.length,
      noteMoyenne: Math.round(noteMoyenne * 10) / 10, alchimie: alchimie,
      horsPoste: horsPoste, valeurTotale: joueur.valeurTotale,
      budgetRestant: etat.mode === 'budget' ? joueur.budgetRestant : null,
      lignes: lignes, statsConnues: stats, total: total };
  }
  function mention(total) {
    if (total >= 1150) return 'XI de légende';
    if (total >= 1050) return 'Équipe de rêve';
    if (total >= 950) return 'Très gros XI';
    if (total >= 850) return 'XI solide';
    return 'XI en chantier';
  }
  function verdictXI(etat) {
    var scores = etat.joueurs.map(function (_, i) { return scoreXI(etat, i); });
    var tries = scores.slice().sort(function (a, b) { return b.total - a.total; });
    tries.forEach(function (s) { s.mention = mention(s.total); });
    var meilleur = tries[0].total;
    return { classement: tries,
      gagnants: tries.filter(function (s) { return s.total === meilleur; })
        .map(function (s) { return s.joueur; }),
      resume: tries.map(function (s) {
        return s.joueur + ' : ' + s.total + ' pts (' + s.mention
          + ', note ' + s.noteMoyenne + ', alchimie ' + s.alchimie + ')';
      }).join(' · ') };
  }

  /* ================= Commun ================= */
  function classement(etat) {
    if (etat.kind === 'culture') {
      return etat.joueurs.map(function (j) {
        return { joueur: j.nom, estIA: j.estIA, score: j.score, bonnes: j.bonnes,
          reponses: j.reponses, meilleureSerie: j.meilleureSerie };
      }).sort(function (a, b) {
        return b.score - a.score || b.bonnes - a.bonnes;
      }).map(function (l, i) { l.rang = i + 1; return l; });
    }
    if (etat.kind === 'xi') {
      return etat.joueurs.map(function (_, i) { return scoreXI(etat, i); })
        .sort(function (a, b) { return b.total - a.total; })
        .map(function (l, i) { l.rang = i + 1; return l; });
    }
    throw new Error('État inconnu');
  }
  /* Fait jouer l'IA si c'est son tour (culture ou XI). Renvoie true si joué. */
  function jouerTourIA(etat) {
    var joueur = etat.joueurs[etat.actif];
    if (!joueur || !joueur.estIA || etat.phase === 'termine') return false;
    if (etat.kind === 'culture') {
      if (etat.phase !== 'question') return false;
      repondreCulture(etat);
      return true;
    }
    agirXI(etat);
    return true;
  }

  global.EMOVIE_MISSION3 = {
    FORMATIONS: FORMATIONS,
    MODES_XI: ['aveugle', 'draft', 'budget'],
    THEMES: ['ldc', 'worldcup'],
    creerCulture: creerCulture, repondreCulture: repondreCulture,
    revelerCulture: revelerCulture, suivantCulture: suivantCulture,
    revelerIndice: revelerIndice,
    creerXI: creerXI, propositionXI: propositionXI, agirXI: agirXI,
    scoreXI: scoreXI, classement: classement, jouerTourIA: jouerTourIA,
    normaliser: normaliser
  };
})(typeof window !== 'undefined' ? window : globalThis);

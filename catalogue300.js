'use strict';
/* eMovie : The Game — Catalogue 300 jeux (étape 1).
   3 univers × 20 moteurs (M01–M20) × 5 variantes = 300 fiches codées
   F001–F100 (football), A001–A100 (anime), C001–C100 (cinéma).
   Étape 1 : M01 indices progressifs, M02 QCM éclair, M03 vrai/faux swipe,
   jouables en LOCAL uniquement sur les données football vérifiées de la
   bibliothèque (1 607 fiches, football.js) et des défis (defis-foot.js).
   Aucune base anime/cinéma vérifiée n'existe : ces fiches sont masquées
   avec la raison affichée, aucun contenu n'est fabriqué. M04–M20 sont
   masqués : moteurs pas encore implémentés. Aucun débat ni vote d'opinion :
   toucher, ou nom en autocomplétion avec tolérance aux fautes.
   Chargé à la demande (football.js puis defis-foot.js puis ce fichier). */
(function (global) {
  var F = global.QIDUEL_FOOT || null;
  var D = global.QIDUEL_DEFIS_FOOT || null;
  if (!F && typeof require !== 'undefined') { try { F = require('./football.js'); } catch (e) { F = null; } }
  if (!D && typeof require !== 'undefined') { try { D = require('./defis-foot.js'); } catch (e) { D = null; } }

  /* ---------- utilitaires ---------- */
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/['’`]/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function distance(a, b) {
    if (Math.abs(a.length - b.length) > 3) return 99;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d.push([i]); for (j = 1; j <= b.length; j++) d[i].push(0); }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function rngSeed(seed) {
    var h = 2166136261, s = String(seed == null ? Date.now() : seed), i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var a = h >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function melanger(a, rng) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function choix(a, rng) { return a.length ? a[Math.floor(rng() * a.length)] : null; }
  function esc(s) {
    return String(s == null ? '—' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---------- les 20 moteurs ---------- */
  var MOTEURS = [
    ['M01', 'Indices progressifs', 'nom', 'Devine le nom : chaque indice supplémentaire rapporte moins de points.'],
    ['M02', 'QCM éclair', 'toucher', 'Une question, quatre réponses au toucher, chrono serré.'],
    ['M03', 'Vrai ou faux swipe', 'toucher', 'Balaye à droite si c’est vrai, à gauche si c’est faux. La série multiplie les points.'],
    ['M04', 'Plus ou moins', 'toucher', 'Deux valeurs, touche celle qui est supérieure.'],
    ['M05', 'L’intrus', 'toucher', 'Quatre noms, un seul ne respecte pas la catégorie annoncée.'],
    ['M06', 'Classement en ordre', 'toucher', 'Touche les éléments dans le bon ordre, du premier au dernier.'],
    ['M07', 'Mémoire flash', 'toucher', 'Mémorise la liste montrée quelques secondes, puis retrouve-la au toucher.'],
    ['M08', 'Associations', 'toucher', 'Relie chaque élément à son associé, paire par paire.'],
    ['M09', 'La chaîne', 'nom', 'Donne un nom lié au précédent, sans casser la chaîne ni répéter.'],
    ['M10', 'Estimation chiffrée', 'toucher', 'Estime la valeur cachée : le plus proche marque le plus.'],
    ['M11', 'Draft sous contraintes', 'toucher', 'Choisis tes éléments poste par poste en respectant les contraintes factuelles.'],
    ['M12', 'Enchères secrètes', 'toucher', 'Mise tes points en secret sur la bonne réponse, le moteur tranche aux faits.'],
    ['M13', 'Duel miroir', 'toucher', 'Exactement la même question pour tous, la vitesse départage.'],
    ['M14', 'Course aux noms', 'nom', 'Cite un maximum de noms valides avant la fin du chrono.'],
    ['M15', 'À qui appartient… ?', 'toucher', 'Un attribut, quatre candidats : touche le bon propriétaire.'],
    ['M16', 'Timeline', 'toucher', 'Replace les événements dans l’ordre chronologique au toucher.'],
    ['M17', 'Nom mystère', 'nom', 'Des lettres se dévoilent, tape le nom complet avant les autres.'],
    ['M18', 'Cible proche', 'toucher', 'Approche la valeur cible sans la dépasser.'],
    ['M19', 'Survie élimination', 'toucher', 'Une erreur peut éliminer : reste le dernier en jeu.'],
    ['M20', 'Boss final mixte', 'toucher+nom', 'Manches mixtes des moteurs précédents, difficulté croissante.'],
  ].map(function (m) { return { code: m[0], nom: m[1], interaction: m[2], description: m[3] }; });

  var UNIVERS = {
    F: { cle: 'football', nom: 'Football', icone: '⚽' },
    A: { cle: 'anime', nom: 'Anime & Manga', icone: '★' },
    C: { cle: 'cinema', nom: 'Cinéma & Séries', icone: '🎬' },
  };
  /* 5 variantes (sujets) par univers. Les sujets anime/cinéma sont des
     étiquettes de catalogue uniquement : aucun contenu derrière, fiches
     masquées tant qu'aucune base vérifiée n'existe. */
  var SUJETS = {
    F: ['Joueurs', 'Clubs', 'Entraîneurs', 'Stades', 'Légendes'],
    A: ['Personnages', 'Œuvres', 'Pouvoirs', 'Organisations', 'Arcs'],
    C: ['Films', 'Personnages', 'Acteurs', 'Réalisateurs', 'Séries'],
  };
  /* Variantes football de l'étape 1 : noms précis et source de données. */
  var VARIANTES_FOOT = {
    F001: ['Joueur mystère', 'Indices progressifs sur un joueur actuel de la bibliothèque : nationalité, poste, championnat, âge et numéro, puis club.'],
    F002: ['Club mystère', 'Indices progressifs sur un club : pays, compétition, ville, effectif dans la bibliothèque, puis palmarès ou initiales.'],
    F003: ['Entraîneur mystère', 'Indices progressifs sur un entraîneur : nationalité, formation, statut, résumé, puis initiales.'],
    F004: ['Stade mystère', 'Indices progressifs sur un stade : pays, ville, capacité, inauguration, puis club résident.'],
    F005: ['Légende mystère', 'Indices progressifs sur une légende : nationalité, poste, période, clubs de carrière, puis palmarès.'],
    F006: ['Le club du joueur', 'QCM éclair : dans quel club joue ce joueur au snapshot 2026/27 ?'],
    F007: ['La nationalité du joueur', 'QCM éclair : quelle est la nationalité de ce joueur ?'],
    F008: ['Le poste du joueur', 'QCM éclair : à quel poste joue ce joueur au snapshot 2026/27 ?'],
    F009: ['La ville du club', 'QCM éclair : dans quelle ville ce club est-il basé ?'],
    F010: ['La ligue du club', 'QCM éclair : dans quelle compétition ce club joue-t-il ?'],
    F011: ['Joueur et club : vrai ou faux ?', 'Swipe : ce joueur joue-t-il vraiment dans ce club au snapshot 2026/27 ?'],
    F012: ['Nationalité : vrai ou faux ?', 'Swipe : cette nationalité est-elle bien celle du joueur ?'],
    F013: ['Poste : vrai ou faux ?', 'Swipe : ce poste est-il bien celui du joueur ?'],
    F014: ['Ville du club : vrai ou faux ?', 'Swipe : ce club est-il vraiment basé dans cette ville ?'],
    F015: ['Palmarès : vrai ou faux ?', 'Swipe : ce nombre de titres de champion est-il exact (palmarès vérifié fin 2025-26) ?'],
  };
  var POINTS_TEXTE = {
    M01: '150 points avec 1 indice, −25 par indice supplémentaire (minimum 50). Pas de bonus de rapidité : moins d’indices, plus de points.',
    M02: '100 points par bonne réponse + bonus de rapidité jusqu’à +50 selon le chrono restant.',
    M03: '100 points + rapidité jusqu’à +50, multipliés par la série : ×1, puis +0,25 par bonne réponse d’affilée, jusqu’à ×2. Une erreur remet la série à zéro.',
  };

  /* ---------- pools de données football vérifiées ---------- */
  function clubDe(j) { return F && j.club ? F.parId(j.club) : null; }
  function ligueDeClub(c) { var l = c && F ? F.parId(c.ligue) : null; return l ? l.nom : null; }
  function forceClub(j) { var c = clubDe(j); return c ? c.force : 0; }
  function poolJoueurs(niveau) {
    if (!F) return [];
    var min = niveau === 'facile' ? 5 : niveau === 'expert' ? 4 : 4.5;
    return F.JOUEURS.filter(function (j) {
      return j.nom && j.club && clubDe(j) && j.nationalite && j.poste && j.age != null && j.numero != null && forceClub(j) >= min;
    });
  }
  function poolClubs(niveau) {
    if (!F) return [];
    var min = niveau === 'facile' ? 4.5 : 4;
    return F.CLUBS.filter(function (c) { return c.nom && c.ville && c.pays && ligueDeClub(c) && c.force >= min; });
  }
  function poolClubsPalmares() {
    if (!F) return [];
    return F.CLUBS.filter(function (c) { return c.nom && c.palmares && c.palmares.championnats != null; });
  }
  function poolEntraineurs() {
    if (!F) return [];
    return F.ENTRAINEURS.filter(function (c) { return c.nom && c.nationalite && c.formation && c.resume; });
  }
  function poolStades() {
    if (!F) return [];
    return F.STADES.filter(function (s) { return s.nom && s.ville && s.pays && s.capacite && s.inauguration && s.clubResident; });
  }
  function poolLegendes() {
    if (!F) return [];
    return F.LEGENDES.filter(function (l) {
      return l.nom && l.nationalite && l.poste && l.epoque && l.clubsHistoriques && l.clubsHistoriques.length && l.palmares;
    });
  }
  /* Suffisance réelle des données par variante jouable de l'étape 1.
     Seuil : au moins 12 entités complètes (10 manches sans répétition). */
  function verifierDonnees(code) {
    if (!F) return { ok: false, pool: 0, raison: 'Bibliothèque football non chargée.' };
    var pools = {
      F001: poolJoueurs('expert'), F002: poolClubs('expert'), F003: poolEntraineurs(),
      F004: poolStades(), F005: poolLegendes(),
      F006: poolJoueurs('expert'), F007: poolJoueurs('expert'), F008: poolJoueurs('expert'),
      F009: poolClubs('expert'), F010: poolClubs('expert'),
      F011: poolJoueurs('expert'), F012: poolJoueurs('expert'), F013: poolJoueurs('expert'),
      F014: poolClubs('expert'), F015: poolClubsPalmares(),
    };
    var pool = pools[code];
    if (!pool) return { ok: false, pool: 0, raison: 'Variante hors étape 1.' };
    if (pool.length < 12)
      return { ok: false, pool: pool.length, raison: 'Données vérifiées insuffisantes : ' + pool.length + ' entités complètes (12 minimum).' };
    return { ok: true, pool: pool.length, raison: pool.length + ' entités vérifiées dans la bibliothèque football.' };
  }

  /* ---------- génération des 300 fiches ---------- */
  function construireFiches() {
    var fiches = [];
    ['F', 'A', 'C'].forEach(function (lettre) {
      MOTEURS.forEach(function (moteur, mi) {
        for (var v = 0; v < 5; v++) {
          var numero = mi * 5 + v + 1;
          var code = lettre + String(numero).padStart(3, '0');
          var sujet = SUJETS[lettre][v];
          var speciale = VARIANTES_FOOT[code] || null;
          var nom = speciale ? speciale[0] : moteur.nom + ' · ' + sujet;
          var description = speciale ? speciale[1]
            : moteur.description + ' Variante ' + sujet.toLowerCase() + ' (' + UNIVERS[lettre].nom + ').';
          var statut = 'masquee', raison = '';
          if (lettre === 'F' && mi < 3) {
            var verif = verifierDonnees(code);
            if (verif.ok) { statut = 'local'; raison = verif.raison; }
            else raison = verif.raison;
          } else if (lettre !== 'F' && mi < 3) {
            raison = 'Aucune base ' + (lettre === 'A' ? 'anime/manga' : 'cinéma/séries') +
              ' vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.';
          } else if (lettre === 'F') {
            raison = 'Moteur ' + moteur.code + ' pas encore implémenté (étape 1 : M01–M03).';
          } else {
            raison = 'Moteur ' + moteur.code + ' pas encore implémenté et aucune base ' +
              (lettre === 'A' ? 'anime/manga' : 'cinéma/séries') + ' vérifiée.';
          }
          fiches.push({
            code: code, nom: nom, univers: UNIVERS[lettre].cle, universNom: UNIVERS[lettre].nom,
            icone: UNIVERS[lettre].icone, moteur: moteur.code, moteurNom: moteur.nom,
            interaction: moteur.interaction, variante: v + 1, sujet: sujet,
            description: description, statut: statut, raison: raison,
            statutOnline: 'masquee',
            raisonOnline: 'Online pas encore branché pour ce moteur : l’étape 1 est locale (un seul téléphone).',
            points: POINTS_TEXTE[moteur.code] || 'Points selon le moteur, annoncés avant la partie.',
          });
        }
      });
    });
    return fiches;
  }
  var FICHES = construireFiches();
  var PAR_CODE = {};
  FICHES.forEach(function (f) { PAR_CODE[f.code] = f; });

  function rechercher(q, filtres) {
    filtres = filtres || {};
    var nq = norm(q).replace(/ /g, '');
    var qmots = norm(q).split(' ').filter(Boolean);
    var base = FICHES.filter(function (f) {
      return (!filtres.univers || f.univers === filtres.univers) &&
        (!filtres.moteur || f.moteur === filtres.moteur) &&
        (!filtres.statut || (filtres.statut === 'online' ? f.statutOnline === 'online' : f.statut === filtres.statut));
    });
    if (!nq) return base;
    var notes = base.map(function (f) {
      var codeN = norm(f.code);
      var texte = norm(f.code + ' ' + f.nom + ' ' + f.moteur + ' ' + f.moteurNom + ' ' + f.universNom + ' ' + f.sujet);
      var score = 0;
      if (codeN === nq) score = 1000;
      else if (codeN.indexOf(nq) === 0) score = 800;
      else if (/^[fac]\d{1,3}$/.test(nq) && codeN === nq[0] + nq.slice(1).padStart(3, '0')) score = 1000;
      else if (texte.replace(/ /g, '').indexOf(nq) >= 0) score = 500;
      else {
        var mots = texte.split(' ');
        var ok = qmots.every(function (mot) {
          return mots.some(function (m) { return m.indexOf(mot) === 0 || distance(mot, m) <= (mot.length > 5 ? 2 : 1); });
        });
        if (ok) score = 200;
      }
      return { f: f, score: score };
    }).filter(function (x) { return x.score > 0; });
    notes.sort(function (a, b) { return b.score - a.score || a.f.code.localeCompare(b.f.code); });
    return notes.map(function (x) { return x.f; });
  }

  function validerCatalogue() {
    var erreurs = [], codes = {};
    if (FICHES.length !== 300) erreurs.push('total ' + FICHES.length + ' ≠ 300');
    FICHES.forEach(function (f) {
      if (codes[f.code]) erreurs.push('code en double ' + f.code);
      codes[f.code] = 1;
      if (!/^[FAC]\d{3}$/.test(f.code)) erreurs.push('code invalide ' + f.code);
      if (!f.nom || !f.description || !f.raison) erreurs.push('fiche incomplète ' + f.code);
      if (f.statut !== 'local' && f.statut !== 'masquee') erreurs.push('statut inconnu ' + f.code);
      if (f.statut === 'local' && !verifierDonnees(f.code).ok) erreurs.push('jouable sans données ' + f.code);
    });
    ['F', 'A', 'C'].forEach(function (l) {
      var n = FICHES.filter(function (f) { return f.code[0] === l; }).length;
      if (n !== 100) erreurs.push('univers ' + l + ' : ' + n + ' ≠ 100');
    });
    MOTEURS.forEach(function (m) {
      var n = FICHES.filter(function (f) { return f.moteur === m.code; }).length;
      if (n !== 15) erreurs.push('moteur ' + m.code + ' : ' + n + ' ≠ 15');
    });
    return erreurs;
  }

  /* ---------- nom en autocomplétion, tolérance aux fautes ---------- */
  function nomsPool(code) {
    if (!F) return [];
    var pools = { F001: poolJoueurs('expert'), F002: poolClubs('expert'), F003: poolEntraineurs(),
      F004: poolStades(), F005: poolLegendes() };
    return (pools[code] || []).map(function (e) { return e.nom; });
  }
  function suggererNoms(code, saisie, limite) {
    var nq = norm(saisie);
    if (nq.length < 2) return [];
    var res = nomsPool(code).map(function (nom) {
      var n = norm(nom), score = 0;
      if (n.indexOf(nq) === 0) score = 100;
      else if (n.split(' ').some(function (m) { return m.indexOf(nq) === 0; })) score = 80;
      else if (n.indexOf(nq) >= 0) score = 60;
      else if (distance(nq, n) <= 2 || n.split(' ').some(function (m) { return distance(nq, m) <= 1; })) score = 40;
      return { nom: nom, score: score };
    }).filter(function (x) { return x.score > 0; });
    res.sort(function (a, b) { return b.score - a.score || a.nom.localeCompare(b.nom); });
    return res.slice(0, limite || 8).map(function (x) { return x.nom; });
  }
  /* Vrai si la saisie désigne la réponse : exact, alias connu, nom de
     famille unique, ou faute de frappe proche ET sans ambiguïté avec un
     autre nom du pool (deux noms proches distincts ne fusionnent jamais). */
  function correspondNom(saisie, reponse, candidats) {
    var s = norm(saisie), r = norm(reponse);
    if (!s) return false;
    if (s === r) return true;
    var alias = D && D.aliasesPour ? D.aliasesPour(reponse).map(norm) : [r];
    /* Un alias partagé avec un autre nom du pool (ex. « Ronaldo » pour
       Cristiano Ronaldo et Ronaldo Nazário, « Real » pour Real Madrid et
       Real Sociedad) est ambigu : refusé, il faut préciser. */
    var aliasAmbigu = (candidats || []).some(function (c) {
      var n = norm(c);
      return n !== r && (n === s || n.split(' ').indexOf(s) >= 0);
    });
    if (alias.indexOf(s) >= 0) return !aliasAmbigu;
    var seuil = r.length <= 6 ? 1 : 2;
    var dRep = Math.min.apply(null, alias.concat([r]).map(function (a) { return distance(s, a); }));
    if (dRep > seuil) return false;
    var ambigu = (candidats || []).some(function (c) {
      var n = norm(c);
      return n !== r && distance(s, n) <= dRep;
    });
    return !ambigu;
  }

  /* ---------- points ---------- */
  function pointsM01(indicesReveles) {
    return Math.max(50, 150 - 25 * Math.max(0, (indicesReveles || 1) - 1));
  }
  function bonusRapidite(restantMs, totalSec) {
    if (!totalSec || restantMs == null) return 0;
    return Math.max(0, Math.min(50, Math.round(50 * restantMs / (totalSec * 1000))));
  }
  function pointsM02(correct, restantMs, totalSec) {
    return correct ? 100 + bonusRapidite(restantMs, totalSec) : 0;
  }
  function multiplicateurSerie(serieAvant) {
    return 1 + Math.min(Math.max(0, serieAvant || 0), 4) * 0.25;
  }
  function pointsM03(correct, restantMs, totalSec, serieAvant) {
    if (!correct) return 0;
    return Math.round((100 + bonusRapidite(restantMs, totalSec)) * multiplicateurSerie(serieAvant));
  }

  /* ---------- génération des manches (données vérifiées uniquement) ---------- */
  function sourceDe(e) {
    return e && e.source ? { nom: e.source.nom, date: e.source.date || e.maj || null } : null;
  }
  function distracteurs(valeur, pool, n, rng) {
    var vus = {}, out = [];
    melanger(pool, rng).forEach(function (x) {
      if (out.length < n && norm(x) !== norm(valeur) && !vus[norm(x)]) { vus[norm(x)] = 1; out.push(x); }
    });
    return out;
  }
  function initiales(nom) {
    return nom.split(/\s+/).map(function (m) { return m[0].toUpperCase() + '.'; }).join(' ');
  }
  function genererManche(code, niveau, rng, eviter) {
    eviter = eviter || {};
    for (var essai = 0; essai < 60; essai++) {
      var q = genererUne(code, niveau, rng);
      if (q && !eviter[q.entiteId]) return q;
      if (q && essai > 40) return q; /* pool épuisé : répétition assumée plutôt que blocage */
    }
    return null;
  }
  function genererUne(code, niveau, rng) {
    var j, c, e, s, l, vrai, affiche, autre;
    switch (code) {
      case 'F001':
        j = choix(poolJoueurs(niveau), rng); if (!j) return null;
        return { entiteId: j.id, reponse: j.nom, source: sourceDe(j),
          question: 'Qui est ce joueur ? Révèle les indices un par un, ou réponds dès que tu sais.',
          indices: ['Nationalité : ' + j.nationalite, 'Poste : ' + (j.posteLabel || j.poste),
            'Championnat : ' + ligueDeClub(clubDe(j)), 'Âge au snapshot : ' + j.age + ' ans · numéro ' + j.numero,
            'Club au snapshot 2026/27 : ' + clubDe(j).nom] };
      case 'F002':
        c = choix(poolClubs(niveau), rng); if (!c) return null;
        var eff = F.JOUEURS.filter(function (x) { return x.club === c.id; }).length;
        return { entiteId: c.id, reponse: c.nom, source: sourceDe(c),
          question: 'Quel est ce club ? Révèle les indices un par un, ou réponds dès que tu sais.',
          indices: ['Pays : ' + c.pays, 'Compétition : ' + ligueDeClub(c), 'Ville : ' + c.ville,
            'Joueurs de ce club dans la bibliothèque : ' + eff,
            c.palmares ? 'Titres de champion : ' + c.palmares.championnats + ' · coupes nationales : ' + c.palmares.coupes
              : 'Initiales du club : ' + initiales(c.nom)] };
      case 'F003':
        e = choix(poolEntraineurs(), rng); if (!e) return null;
        return { entiteId: e.id, reponse: e.nom, source: sourceDe(e),
          question: 'Quel est cet entraîneur ? Révèle les indices un par un, ou réponds dès que tu sais.',
          indices: ['Nationalité : ' + e.nationalite, 'Formation de prédilection : ' + e.formation,
            'Statut : ' + e.statut, e.resume, 'Initiales : ' + initiales(e.nom)] };
      case 'F004':
        s = choix(poolStades(), rng); if (!s) return null;
        return { entiteId: s.id, reponse: s.nom, source: sourceDe(s),
          question: 'Quel est ce stade ? Révèle les indices un par un, ou réponds dès que tu sais.',
          indices: ['Pays : ' + s.pays, 'Ville : ' + s.ville,
            'Capacité usuelle : environ ' + s.capacite.toLocaleString('fr-FR') + ' spectateurs',
            'Inauguré en ' + s.inauguration, 'Club résident : ' + s.clubResident] };
      case 'F005':
        l = choix(poolLegendes(), rng); if (!l) return null;
        return { entiteId: l.id, reponse: l.nom, source: sourceDe(l),
          question: 'Quelle est cette légende ? Révèle les indices un par un, ou réponds dès que tu sais.',
          indices: ['Nationalité : ' + l.nationalite, 'Poste : ' + l.poste, 'Période : ' + l.epoque,
            'Clubs de sa carrière : ' + l.clubsHistoriques.join(', '), 'Palmarès marquant : ' + l.palmares] };
      case 'F006':
        j = choix(poolJoueurs(niveau), rng); if (!j) return null;
        return qcm(j, 'Dans quel club joue ' + j.nom + ' au snapshot 2026/27 ?', clubDe(j).nom,
          F.CLUBS.map(function (x) { return x.nom; }), rng);
      case 'F007':
        j = choix(poolJoueurs(niveau), rng); if (!j) return null;
        return qcm(j, 'Quelle est la nationalité de ' + j.nom + ' ?', j.nationalite,
          F.JOUEURS.map(function (x) { return x.nationalite; }), rng);
      case 'F008':
        j = choix(poolJoueurs(niveau), rng); if (!j) return null;
        return qcm(j, 'À quel poste joue ' + j.nom + ' au snapshot 2026/27 ?', j.posteLabel || j.poste,
          F.POSTES.map(function (x) { return x.label; }), rng);
      case 'F009':
        c = choix(poolClubs(niveau), rng); if (!c) return null;
        return qcm(c, 'Dans quelle ville ' + c.nom + ' est-il basé ?', c.ville,
          F.CLUBS.map(function (x) { return x.ville; }), rng);
      case 'F010':
        c = choix(poolClubs(niveau), rng); if (!c) return null;
        return qcm(c, 'Dans quelle compétition joue ' + c.nom + ' ?', ligueDeClub(c),
          F.COMPETITIONS.map(function (x) { return x.nom; }), rng);
      case 'F011':
        j = choix(poolJoueurs(niveau), rng); if (!j) return null;
        vrai = rng() < 0.5;
        affiche = vrai ? clubDe(j).nom : choix(F.CLUBS.filter(function (x) { return x.id !== j.club; }), rng).nom;
        return vf(j, j.nom + ' joue à ' + affiche + ' (snapshot 2026/27).', vrai,
          j.nom + ' joue à ' + clubDe(j).nom + ' au snapshot 2026/27.');
      case 'F012':
        j = choix(poolJoueurs(niveau), rng); if (!j) return null;
        vrai = rng() < 0.5;
        autre = choix(F.JOUEURS.filter(function (x) { return norm(x.nationalite) !== norm(j.nationalite); }), rng);
        affiche = vrai ? j.nationalite : autre.nationalite;
        return vf(j, j.nom + ' est de nationalité ' + affiche + '.', vrai,
          'La nationalité de ' + j.nom + ' est : ' + j.nationalite + '.');
      case 'F013':
        j = choix(poolJoueurs(niveau), rng); if (!j) return null;
        vrai = rng() < 0.5;
        autre = choix(F.POSTES.filter(function (x) { return x.label !== (j.posteLabel || j.poste); }), rng);
        affiche = vrai ? (j.posteLabel || j.poste) : autre.label;
        return vf(j, j.nom + ' joue au poste de ' + affiche.toLowerCase() + '.', vrai,
          'Le poste de ' + j.nom + ' est : ' + (j.posteLabel || j.poste) + '.');
      case 'F014':
        c = choix(poolClubs(niveau), rng); if (!c) return null;
        vrai = rng() < 0.5;
        autre = choix(F.CLUBS.filter(function (x) { return norm(x.ville) !== norm(c.ville); }), rng);
        affiche = vrai ? c.ville : autre.ville;
        return vf(c, c.nom + ' est basé à ' + affiche + '.', vrai,
          c.nom + ' est basé à ' + c.ville + ' (' + c.pays + ').');
      case 'F015':
        c = choix(poolClubsPalmares(), rng); if (!c) return null;
        vrai = rng() < 0.5;
        var delta = choix([1, 2, 3, 5, 10].filter(function (d) { return c.palmares.championnats + d > 0; }), rng);
        var fauxNombre = c.palmares.championnats + (rng() < 0.5 ? delta : -delta);
        if (fauxNombre < 0 || fauxNombre === c.palmares.championnats) fauxNombre = c.palmares.championnats + delta;
        affiche = vrai ? c.palmares.championnats : fauxNombre;
        return vf(c, c.nom + ' compte ' + affiche + ' titre(s) de champion (palmarès vérifié fin 2025-26).', vrai,
          c.nom + ' compte ' + c.palmares.championnats + ' titre(s) de champion (palmarès vérifié fin 2025-26).');
    }
    return null;
  }
  function qcm(entite, question, bonne, pool, rng) {
    var choixRep = melanger([bonne].concat(distracteurs(bonne, pool, 3, rng)), rng);
    if (choixRep.length < 4) return null;
    return { entiteId: entite.id, question: question, choix: choixRep, reponse: bonne,
      explication: 'Bonne réponse : ' + bonne + '.', source: sourceDe(entite) };
  }
  function vf(entite, affirmation, vrai, explication) {
    return { entiteId: entite.id, question: affirmation, reponse: vrai ? 'vrai' : 'faux',
      explication: explication, source: sourceDe(entite) };
  }

  /* ---------- partie locale : état, tours, points, fin, revanche ---------- */
  var MODES = ['solo', 'tour', 'simultane', 'equipes'];
  function creerPartie(config) {
    config = config || {};
    var fiche = PAR_CODE[config.code];
    if (!fiche) throw new Error('Code inconnu : ' + config.code);
    if (fiche.statut !== 'local') throw new Error(fiche.code + ' masquée : ' + fiche.raison);
    var manches = [3, 5, 10].indexOf(config.manches) >= 0 ? config.manches : 5;
    var niveau = ['facile', 'normal', 'expert'].indexOf(config.niveau) >= 0 ? config.niveau : 'normal';
    var mode = MODES.indexOf(config.mode) >= 0 ? config.mode : 'tour';
    var chronoSec = Math.max(0, Math.min(120, Number(config.chronoSec) || 0));
    var joueurs = (config.joueurs || []).map(function (n) { return String(n).trim().slice(0, 20); }).filter(Boolean);
    if (mode === 'solo' && !joueurs.length) joueurs = ['Solo'];
    if (mode !== 'solo' && joueurs.length < 2)
      throw new Error('Il faut au moins 2 joueurs locaux pour ce mode (ajoute-les dans le Mode local).');
    var participants;
    if (mode === 'solo') participants = [{ id: 'p0', nom: joueurs[0], membres: [joueurs[0]] }];
    else if (mode === 'equipes') {
      var eq = [[], []];
      joueurs.forEach(function (n, i) { eq[i % 2].push(n); });
      participants = eq.map(function (membres, i) {
        return { id: 'eq' + i, nom: 'Équipe ' + (i + 1) + ' (' + membres.join(', ') + ')', membres: membres };
      });
    } else participants = joueurs.map(function (n, i) { return { id: 'p' + i, nom: n, membres: [n] }; });
    participants.forEach(function (p) {
      p.score = 0; p.bonnes = 0; p.mauvaises = 0; p.serie = 0; p.meilleureSerie = 0;
    });

    var rng = rngSeed(config.seed);
    var questions = [], eviter = {};
    for (var m = 0; m < manches; m++) {
      var q = genererManche(fiche.code, niveau, rng, eviter);
      if (!q) throw new Error('Données insuffisantes pour générer la manche ' + (m + 1) + ' de ' + fiche.code + '.');
      eviter[q.entiteId] = 1;
      questions.push(q);
    }
    /* Ordre des tours : solo/simultané = tous à chaque manche (réponses
       secrètes en se passant le téléphone), tour/équipes = un participant
       par manche, à tour de rôle. */
    var tours = [];
    for (var mm = 0; mm < manches; mm++) {
      if (mode === 'simultane' || mode === 'solo')
        participants.forEach(function (p) { tours.push({ manche: mm, participantId: p.id }); });
      else tours.push({ manche: mm, participantId: participants[mm % participants.length].id });
    }
    var etat = {
      fiche: fiche, config: { code: fiche.code, manches: manches, niveau: niveau, mode: mode,
        chronoSec: chronoSec, joueurs: joueurs.slice(), seed: config.seed },
      participants: participants, questions: questions, tours: tours,
      tourIdx: 0, indicesReveles: 1, fini: false, historique: [], debut: Date.now(),
    };
    function participant(id) { return participants.filter(function (p) { return p.id === id; })[0] || null; }
    function tourActuel() { return etat.fini ? null : tours[etat.tourIdx] || null; }
    function indicesMax() {
      var q = questions[tourActuel().manche];
      var total = (q.indices || []).length;
      return niveau === 'facile' ? total : niveau === 'expert' ? Math.min(3, total) : Math.min(4, total);
    }
    var api = {
      etat: etat,
      actuel: function () {
        var t = tourActuel(); if (!t) return null;
        var q = questions[t.manche], p = participant(t.participantId);
        return { manche: t.manche + 1, totalManches: manches, participant: p,
          question: q.question, choix: q.choix || null,
          indices: (q.indices || []).slice(0, etat.indicesReveles),
          indicesReveles: etat.indicesReveles,
          indicesRestants: fiche.moteur === 'M01' ? Math.max(0, indicesMax() - etat.indicesReveles) : 0,
          pointsSiReponse: fiche.moteur === 'M01' ? pointsM01(etat.indicesReveles) : null,
          serie: p.serie, multiplicateur: multiplicateurSerie(p.serie),
          _reponse: q.reponse, _question: q };
      },
      revelerIndice: function (participantId) {
        var t = tourActuel();
        if (!t) return { ok: false, raison: 'partie terminée' };
        if (participantId !== t.participantId) return { ok: false, raison: 'pas ton tour' };
        if (fiche.moteur !== 'M01') return { ok: false, raison: 'pas d’indices dans ce moteur' };
        if (etat.indicesReveles >= indicesMax()) return { ok: false, raison: 'plus d’indice disponible à ce niveau' };
        etat.indicesReveles++;
        return { ok: true, indicesReveles: etat.indicesReveles, pointsSiReponse: pointsM01(etat.indicesReveles) };
      },
      repondre: function (participantId, valeur, opts) {
        opts = opts || {};
        var t = tourActuel();
        if (!t) return { ok: false, raison: 'partie terminée' };
        if (participantId !== t.participantId) return { ok: false, raison: 'pas ton tour' };
        var q = questions[t.manche], p = participant(t.participantId);
        var correct = false;
        if (valeur != null && String(valeur).trim() !== '') {
          if (fiche.moteur === 'M01') correct = correspondNom(valeur, q.reponse, nomsPool(fiche.code));
          else correct = norm(valeur) === norm(q.reponse);
        }
        var serieAvant = p.serie, points = 0, detail = '';
        if (fiche.moteur === 'M01') {
          points = correct ? pointsM01(etat.indicesReveles) : 0;
          detail = correct ? points + ' pts (' + etat.indicesReveles + ' indice(s))' : '0 pt';
        } else if (fiche.moteur === 'M02') {
          points = pointsM02(correct, opts.tempsRestantMs, chronoSec);
          detail = correct ? '100 + ' + bonusRapidite(opts.tempsRestantMs, chronoSec) + ' de rapidité' : '0 pt';
        } else {
          points = pointsM03(correct, opts.tempsRestantMs, chronoSec, serieAvant);
          detail = correct ? '(100 + ' + bonusRapidite(opts.tempsRestantMs, chronoSec) + ') × ' +
            multiplicateurSerie(serieAvant).toFixed(2).replace('.', ',') + ' (série ' + serieAvant + ')' : '0 pt, série remise à zéro';
        }
        p.score += points;
        if (correct) { p.bonnes++; p.serie++; p.meilleureSerie = Math.max(p.meilleureSerie, p.serie); }
        else { p.mauvaises++; p.serie = 0; }
        var entree = { manche: t.manche + 1, participantId: p.id, participant: p.nom,
          valeur: valeur == null ? null : String(valeur), correct: correct, points: points,
          detail: detail, reponse: q.reponse, explication: q.explication || ('C’était : ' + q.reponse + '.'),
          source: q.source || null, indicesReveles: etat.indicesReveles };
        etat.historique.push(entree);
        etat.tourIdx++;
        etat.indicesReveles = 1;
        if (etat.tourIdx >= tours.length) etat.fini = true;
        return { ok: true, correct: correct, points: points, detail: detail, reponse: q.reponse,
          explication: entree.explication, source: entree.source, fini: etat.fini,
          prochain: tourActuel() ? participant(tourActuel().participantId) : null };
      },
      classement: function () {
        var tries = participants.slice().sort(function (a, b) {
          return b.score - a.score || b.bonnes - a.bonnes || a.nom.localeCompare(b.nom);
        });
        var rang = 0, precedent = null;
        return tries.map(function (p, i) {
          if (precedent === null || p.score !== precedent) rang = i + 1;
          precedent = p.score;
          return { rang: rang, id: p.id, pseudo: p.nom, membres: p.membres.slice(),
            score: p.score, bonnes: p.bonnes, mauvaises: p.mauvaises, meilleureSerie: p.meilleureSerie };
        });
      },
      resultat: function () {
        var cl = api.classement();
        var egalite = cl.length > 1 && cl[0].score === cl[1].score;
        return { code: fiche.code, jeuNom: fiche.code + ' · ' + fiche.nom, univers: 'football',
          mode: mode, niveau: niveau, manches: manches, egalite: egalite,
          vainqueur: egalite ? null : cl[0], classement: cl,
          dureeMs: Date.now() - etat.debut, historique: etat.historique.slice() };
      },
      revanche: function (seed) {
        return creerPartie({ code: fiche.code, manches: manches, niveau: niveau, mode: mode,
          chronoSec: chronoSec, joueurs: joueurs.slice(),
          seed: seed == null ? String(Date.now()) + '-' + Math.random() : seed });
      },
    };
    return api;
  }

  /* ---------- interface catalogue + partie locale ---------- */
  var ui = { feuille: null, partie: null, chronoInt: null, deadline: 0, affiches: 30,
    filtres: { q: '', univers: '', moteur: '', statut: '' } };
  function feuille() {
    if (!ui.feuille) {
      ui.feuille = document.createElement('section');
      ui.feuille.className = 'feuille feuille-large';
      ui.feuille.id = 'feuille-catalogue300';
      ui.feuille.setAttribute('aria-label', 'Catalogue 300 jeux');
      document.body.appendChild(ui.feuille);
    }
    return ui.feuille;
  }
  function montrer(html) {
    var f = feuille();
    f.innerHTML = html;
    f.classList.add('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.add('ouvert');
    f.scrollTop = 0;
    return f;
  }
  function fermer() {
    arreterChrono();
    if (ui.feuille) ui.feuille.classList.remove('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.remove('ouvert');
    ui.partie = null;
  }
  function joueursLocaux() {
    try { return JSON.parse(global.localStorage.getItem('qiduel-joueurs-locaux') || '[]'); }
    catch (e) { return []; }
  }
  function sauverJoueursLocaux(noms) {
    try { global.localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(noms.slice(0, 12))); } catch (e) {}
  }
  function badgeStatut(f) {
    return f.statut === 'local'
      ? '<span class="c300-badge c300-ok">JOUABLE EN LOCAL</span>'
      : '<span class="c300-badge c300-masque">MASQUÉE</span>';
  }
  function carteFiche(f) {
    return '<article class="c300-carte' + (f.statut === 'local' ? '' : ' c300-indispo') + '">' +
      '<div class="c300-carte-haut"><span class="c300-code">' + f.code + '</span>' + badgeStatut(f) + '</div>' +
      '<h3>' + esc(f.icone) + ' ' + esc(f.nom) + '</h3>' +
      '<p class="c300-meta">' + f.moteur + ' · ' + esc(f.moteurNom) + ' · ' + esc(f.universNom) +
      ' · variante ' + f.variante + '/5 · ' + (f.interaction === 'nom' ? 'nom en autocomplétion' : 'au toucher') + '</p>' +
      '<p>' + esc(f.description) + '</p>' +
      '<p class="c300-raison">' + esc(f.raison) + '</p>' +
      (f.statut === 'local'
        ? '<button class="btn btn-local" type="button" data-c300-jouer="' + f.code + '">Jouer en local</button>'
        : '<button class="btn" type="button" disabled title="' + esc(f.raison) + '">Masquée</button>') +
      '</article>';
  }
  function ouvrirCatalogue() {
    var jouables = FICHES.filter(function (f) { return f.statut === 'local'; }).length;
    var f = montrer(
      '<h2>🎮 Catalogue 300 jeux</h2>' +
      '<p>3 univers × 20 moteurs (M01–M20) × 5 variantes. Étape 1 : <b>' + jouables +
      ' fiches football jouables en local</b> (M01 indices progressifs, M02 QCM éclair, M03 vrai/faux swipe). ' +
      'Les autres sont masquées avec la raison affichée : aucun contenu fabriqué, aucune base anime/cinéma vérifiée pour l’instant, online pas encore branché pour ces moteurs.</p>' +
      '<label class="sr" for="c300-rech">Rechercher par code ou par nom</label>' +
      '<input class="rech-input" id="c300-rech" type="search" autocomplete="off" placeholder="Code ou nom : F001, F011, stade, swipe…">' +
      '<div class="filtres">' +
      '<label>Univers<select id="c300-univers"><option value="">Tous</option>' +
      '<option value="football">Football (F001–F100)</option><option value="anime">Anime (A001–A100)</option>' +
      '<option value="cinema">Cinéma (C001–C100)</option></select></label>' +
      '<label>Moteur<select id="c300-moteur"><option value="">Tous (M01–M20)</option>' +
      MOTEURS.map(function (m) { return '<option value="' + m.code + '">' + m.code + ' · ' + esc(m.nom) + '</option>'; }).join('') +
      '</select></label>' +
      '<label>Statut<select id="c300-statut"><option value="">Tous</option>' +
      '<option value="local">Jouable en local</option><option value="online">Jouable en ligne</option>' +
      '<option value="masquee">Masquée (avec raison)</option></select></label></div>' +
      '<p id="c300-compte" role="status"></p><div id="c300-liste"></div>' +
      '<button class="suggestion" type="button" id="c300-plus">Afficher plus</button> ' +
      '<button class="fermer" type="button" id="c300-fermer">Fermer</button>');
    var rech = f.querySelector('#c300-rech');
    rech.value = ui.filtres.q;
    f.querySelector('#c300-univers').value = ui.filtres.univers;
    f.querySelector('#c300-moteur').value = ui.filtres.moteur;
    f.querySelector('#c300-statut').value = ui.filtres.statut;
    function rendre() {
      var res = rechercher(ui.filtres.q, ui.filtres);
      var compte = f.querySelector('#c300-compte');
      compte.textContent = res.length + ' fiche(s)' +
        (ui.filtres.statut === 'online' ? ' — aucune fiche online à l’étape 1, le local d’abord.' : '') +
        (res.length > ui.affiches ? ' · ' + ui.affiches + ' affichées' : '');
      f.querySelector('#c300-liste').innerHTML = res.length
        ? res.slice(0, ui.affiches).map(carteFiche).join('')
        : '<p>Aucune fiche ne correspond. Essaie un code (F001) ou un mot du nom.</p>';
      f.querySelector('#c300-plus').style.display = res.length > ui.affiches ? '' : 'none';
      f.querySelectorAll('[data-c300-jouer]').forEach(function (b) {
        b.onclick = function () { ouvrirFiche(b.dataset.c300Jouer); };
      });
    }
    var timer = null;
    rech.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { ui.filtres.q = rech.value; ui.affiches = 30; rendre(); }, 140);
    });
    ['univers', 'moteur', 'statut'].forEach(function (k) {
      f.querySelector('#c300-' + k).addEventListener('change', function (e) {
        ui.filtres[k] = e.target.value; ui.affiches = 30; rendre();
      });
    });
    f.querySelector('#c300-plus').onclick = function () { ui.affiches += 30; rendre(); };
    f.querySelector('#c300-fermer').onclick = fermer;
    rendre();
  }

  function chronoOptions(moteur) {
    if (moteur === 'M01') return [[45, '45 s'], [30, '30 s'], [60, '60 s'], [0, 'Sans chrono']];
    if (moteur === 'M02') return [[10, '10 s (éclair)'], [5, '5 s'], [15, '15 s'], [0, 'Sans chrono']];
    return [[8, '8 s'], [5, '5 s'], [12, '12 s'], [0, 'Sans chrono']];
  }
  function ouvrirFiche(code) {
    var fiche = PAR_CODE[code];
    if (!fiche) return;
    if (fiche.statut !== 'local') { ouvrirCatalogue(); return; }
    var noms = joueursLocaux();
    var f = montrer(
      '<p class="c300-meta"><span class="c300-code">' + fiche.code + '</span> ' + badgeStatut(fiche) + '</p>' +
      '<h2>' + esc(fiche.icone) + ' ' + esc(fiche.nom) + '</h2>' +
      '<p>' + esc(fiche.description) + '</p>' +
      '<p class="c300-raison">' + esc(fiche.raison) + ' ' + esc(fiche.raisonOnline) + '</p>' +
      '<p><b>Points :</b> ' + esc(fiche.points) + '</p>' +
      '<div class="filtres">' +
      '<label>Manches<select id="c300-manches"><option>3</option><option selected>5</option><option>10</option></select></label>' +
      '<label>Chrono par réponse<select id="c300-chrono">' +
      chronoOptions(fiche.moteur).map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') +
      '</select></label>' +
      '<label>Niveau<select id="c300-niveau"><option value="facile">Facile</option>' +
      '<option value="normal" selected>Normal</option><option value="expert">Expert</option></select></label>' +
      '<label>Mode local<select id="c300-mode">' +
      '<option value="tour">Chacun son tour</option><option value="simultane">Simultané secret (même question, téléphone passé)</option>' +
      '<option value="equipes">Équipes (2 équipes, tour par tour)</option><option value="solo">Solo</option></select></label></div>' +
      '<p><b>Joueurs locaux</b> (même liste que le Mode local) : <span id="c300-joueurs">' +
      (noms.length ? noms.map(esc).join(', ') : 'aucun pour l’instant') + '</span></p>' +
      '<form class="joueur-ligne" id="c300-form-joueur"><label class="sr" for="c300-nom-joueur">Pseudo du joueur</label>' +
      '<input id="c300-nom-joueur" maxlength="20" autocomplete="off" placeholder="Ajouter un joueur">' +
      '<button type="submit">Ajouter</button></form>' +
      '<p class="c300-erreur" id="c300-erreur" role="alert"></p>' +
      '<button class="btn btn-local" type="button" id="c300-commencer">Commencer la partie</button> ' +
      '<button class="suggestion" type="button" id="c300-retour">Retour au catalogue</button> ' +
      '<button class="fermer" type="button" id="c300-fermer">Fermer</button>');
    f.querySelector('#c300-retour').onclick = ouvrirCatalogue;
    f.querySelector('#c300-fermer').onclick = fermer;
    f.querySelector('#c300-form-joueur').addEventListener('submit', function (e) {
      e.preventDefault();
      var champ = f.querySelector('#c300-nom-joueur');
      var nom = champ.value.trim().slice(0, 20);
      var liste = joueursLocaux();
      if (!nom || liste.length >= 12 || liste.some(function (n) { return n.toLowerCase() === nom.toLowerCase(); })) return;
      liste.push(nom); sauverJoueursLocaux(liste);
      f.querySelector('#c300-joueurs').textContent = liste.join(', ');
      champ.value = '';
    });
    f.querySelector('#c300-commencer').onclick = function () {
      try {
        ui.partie = creerPartie({ code: fiche.code,
          manches: Number(f.querySelector('#c300-manches').value),
          chronoSec: Number(f.querySelector('#c300-chrono').value),
          niveau: f.querySelector('#c300-niveau').value,
          mode: f.querySelector('#c300-mode').value,
          joueurs: joueursLocaux() });
      } catch (err) {
        f.querySelector('#c300-erreur').textContent = err.message;
        return;
      }
      ecranTour(true);
    };
  }

  function arreterChrono() { if (ui.chronoInt) clearInterval(ui.chronoInt); ui.chronoInt = null; }
  function demarrerChrono(secondes, onExpire) {
    arreterChrono();
    if (!secondes) return;
    ui.deadline = Date.now() + secondes * 1000;
    var maj = function () {
      var restant = Math.max(0, ui.deadline - Date.now());
      var barre = document.querySelector('#c300-chrono-barre');
      var texte = document.querySelector('#c300-chrono-texte');
      if (barre) barre.style.width = (100 * restant / (secondes * 1000)) + '%';
      if (texte) texte.textContent = '⏱ ' + Math.ceil(restant / 1000) + ' s';
      if (restant <= 0) { arreterChrono(); onExpire(); }
    };
    maj();
    ui.chronoInt = setInterval(maj, 120);
  }
  function scoresHtml() {
    return '<div class="scores-partie">' + ui.partie.classement().map(function (c) {
      return '<span><b>' + esc(c.pseudo) + '</b> ' + c.score + ' pts</span>';
    }).join('') + '</div>';
  }
  function ecranTour(premier) {
    var actuel = ui.partie.actuel();
    if (!actuel) return ecranResultats();
    var multi = ui.partie.etat.participants.length > 1;
    if (multi) {
      var f = montrer('<p class="partie-etape">📱 Passe le téléphone à</p>' +
        '<h2 class="partie-grand">' + esc(actuel.participant.nom) + '</h2>' +
        '<p class="partie-note">Manche ' + actuel.manche + '/' + actuel.totalManches +
        ' · les autres ne regardent pas, réponse secrète.</p>' + scoresHtml() +
        '<button class="btn btn-local" type="button" id="c300-pret">Je suis prêt</button> ' +
        '<button class="suggestion" type="button" id="c300-quitter">Quitter la partie</button>');
      f.querySelector('#c300-pret').onclick = ecranQuestion;
      f.querySelector('#c300-quitter').onclick = ouvrirCatalogue;
      return;
    }
    ecranQuestion();
  }
  function ecranQuestion() {
    var actuel = ui.partie.actuel();
    if (!actuel) return ecranResultats();
    var fiche = ui.partie.etat.fiche;
    var chronoSec = ui.partie.etat.config.chronoSec;
    var corps = '';
    if (fiche.moteur === 'M01') {
      corps = actuel.indices.map(function (i) { return '<p class="c300-indice">💡 ' + esc(i) + '</p>'; }).join('') +
        '<p class="c300-meta">Répondre maintenant : <b>' + actuel.pointsSiReponse + ' pts</b>' +
        (actuel.indicesRestants ? ' · indice suivant : ' + pointsM01(actuel.indicesReveles + 1) + ' pts' : ' · plus d’indice à ce niveau') + '</p>' +
        '<label class="sr" for="c300-reponse">Ta réponse (nom)</label>' +
        '<input class="rech-input" id="c300-reponse" type="text" autocomplete="off" placeholder="Tape le nom, les fautes sont tolérées">' +
        '<div id="c300-suggestions" class="c300-suggestions"></div>' +
        '<button class="btn btn-local" type="button" id="c300-valider">Valider</button> ' +
        (actuel.indicesRestants ? '<button class="suggestion" type="button" id="c300-indice">Indice suivant</button> ' : '') +
        '<button class="suggestion" type="button" id="c300-passer">Passer</button>';
    } else if (fiche.moteur === 'M02') {
      corps = '<div class="choix-partie">' + actuel.choix.map(function (c) {
        return '<button type="button" data-c300-choix="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('') + '</div><button class="suggestion" type="button" id="c300-passer">Passer</button>';
    } else {
      corps = '<div class="c300-swipe" id="c300-carte-swipe" role="group" aria-label="Affirmation à juger">' +
        '<p>' + esc(actuel.question) + '</p><p class="c300-meta">← balaye à gauche si c’est faux · à droite si c’est vrai →</p></div>' +
        '<p class="c300-meta">🔥 Série : ' + actuel.serie + ' · multiplicateur ×' +
        actuel.multiplicateur.toFixed(2).replace('.', ',') + '</p>' +
        '<div class="c300-vf"><button class="btn c300-faux" type="button" id="c300-faux">✗ FAUX</button>' +
        '<button class="btn c300-vrai" type="button" id="c300-vrai">✓ VRAI</button></div>' +
        '<button class="suggestion" type="button" id="c300-passer">Passer (série perdue)</button>';
    }
    var f = montrer(
      '<p class="partie-etape">' + fiche.code + ' · ' + esc(fiche.nom) + ' · Manche ' + actuel.manche + '/' +
      actuel.totalManches + ' · Au tour de <b>' + esc(actuel.participant.nom) + '</b></p>' +
      (fiche.moteur === 'M03' ? '' : '<h2>' + esc(actuel.question) + '</h2>') +
      (chronoSec ? '<div class="chrono"><div class="chrono-barre" id="c300-chrono-barre"></div></div>' +
        '<p class="partie-note" id="c300-chrono-texte"></p>' : '') +
      corps + scoresHtml() +
      '<button class="suggestion" type="button" id="c300-quitter">Quitter la partie</button>');
    var repondu = false;
    function repondre(valeur) {
      if (repondu) return;
      repondu = true;
      var restant = chronoSec ? Math.max(0, ui.deadline - Date.now()) : null;
      arreterChrono();
      var res = ui.partie.repondre(actuel.participant.id, valeur, { tempsRestantMs: restant });
      ecranFeedback(res, actuel);
    }
    f.querySelector('#c300-quitter').onclick = function () { arreterChrono(); ouvrirCatalogue(); };
    f.querySelector('#c300-passer').onclick = function () { repondre(null); };
    if (fiche.moteur === 'M01') {
      var champ = f.querySelector('#c300-reponse');
      var zoneSug = f.querySelector('#c300-suggestions');
      var timer = null;
      champ.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          var sug = suggererNoms(fiche.code, champ.value, 8);
          zoneSug.innerHTML = sug.map(function (n) {
            return '<button class="suggestion" type="button" data-c300-sug="' + esc(n) + '">' + esc(n) + '</button>';
          }).join('');
          zoneSug.querySelectorAll('[data-c300-sug]').forEach(function (b) {
            b.onclick = function () { champ.value = b.dataset.c300Sug; zoneSug.innerHTML = ''; champ.focus(); };
          });
        }, 90);
      });
      champ.addEventListener('keydown', function (e) { if (e.key === 'Enter') repondre(champ.value); });
      f.querySelector('#c300-valider').onclick = function () { repondre(champ.value); };
      var bi = f.querySelector('#c300-indice');
      if (bi) bi.onclick = function () {
        var r = ui.partie.revelerIndice(actuel.participant.id);
        if (r.ok) { var restantMs = chronoSec ? Math.max(0, ui.deadline - Date.now()) : 0;
          var saisie = champ.value;
          ecranQuestion(); if (chronoSec) ui.deadline = Date.now() + restantMs;
          var nouveauChamp = document.querySelector('#c300-reponse');
          if (nouveauChamp) nouveauChamp.value = saisie; }
      };
      champ.focus({ preventScroll: true });
    } else if (fiche.moteur === 'M02') {
      f.querySelectorAll('[data-c300-choix]').forEach(function (b) {
        b.onclick = function () { repondre(b.dataset.c300Choix); };
      });
    } else {
      f.querySelector('#c300-vrai').onclick = function () { repondre('vrai'); };
      f.querySelector('#c300-faux').onclick = function () { repondre('faux'); };
      var carte = f.querySelector('#c300-carte-swipe');
      var x0 = null;
      carte.addEventListener('pointerdown', function (e) { x0 = e.clientX; });
      carte.addEventListener('pointermove', function (e) {
        if (x0 != null) carte.style.transform = 'translateX(' + Math.max(-90, Math.min(90, e.clientX - x0)) + 'px)';
      });
      carte.addEventListener('pointerup', function (e) {
        if (x0 == null) return;
        var dx = e.clientX - x0; x0 = null; carte.style.transform = '';
        if (dx > 60) repondre('vrai'); else if (dx < -60) repondre('faux');
      });
      carte.addEventListener('pointercancel', function () { x0 = null; carte.style.transform = ''; });
    }
    demarrerChrono(chronoSec, function () { repondre(null); });
  }
  function ecranFeedback(res, actuel) {
    var f = montrer(
      '<h2>' + (res.correct ? '✅ Bonne réponse, +' + res.points + ' pts' : '❌ Raté, 0 pt') + '</h2>' +
      '<p>' + esc(res.explication) + '</p>' +
      '<p class="c300-meta">Points : ' + esc(res.detail) + '</p>' +
      (res.source ? '<p class="foot-source">Source : ' + esc(res.source.nom) +
        (res.source.date ? ' · ' + esc(res.source.date) : '') + '</p>' : '') +
      scoresHtml() +
      '<button class="btn btn-local" type="button" id="c300-suite">' +
      (res.fini ? 'Voir les résultats' : 'Tour suivant') + '</button>');
    f.querySelector('#c300-suite').onclick = function () {
      if (res.fini) ecranResultats(); else ecranTour(false);
    };
  }
  function enregistrerHistorique(resultat) {
    try {
      var h = JSON.parse(global.localStorage.getItem('emovie-catalogue300-historique') || '[]');
      h.unshift({ date: new Date().toISOString(), code: resultat.code, jeuNom: resultat.jeuNom,
        mode: resultat.mode, niveau: resultat.niveau, egalite: resultat.egalite,
        classement: resultat.classement });
      global.localStorage.setItem('emovie-catalogue300-historique', JSON.stringify(h.slice(0, 50)));
    } catch (e) {}
    /* Profil/historique existants : seulement si le pseudo du profil a
       joué sous son nom (pas en équipes), jamais en double. */
    try {
      var S = global.QIDUEL_SOCIAL;
      if (S && S.enregistrerResultatLocal && S.etat && resultat.mode !== 'equipes') {
        var pseudo = S.etat().profil && S.etat().profil.pseudo;
        if (pseudo && resultat.classement.some(function (c) { return c.pseudo === pseudo; })) {
          var r = { id: 'c300-' + resultat.code + '-' + Date.now(), jeuId: resultat.code,
            jeuNom: resultat.jeuNom, univers: 'football', dureeMs: resultat.dureeMs,
            egalite: resultat.egalite, classement: resultat.classement };
          S.enregistrerResultatLocal(r);
          if (global.QIDUEL_COMP && global.QIDUEL_COMP.enregistrerResultatLocal)
            global.QIDUEL_COMP.enregistrerResultatLocal(r);
        }
      }
    } catch (e) {}
  }
  function ecranResultats() {
    var resultat = ui.partie.resultat();
    if (!ui.partie.etat._enregistre) { ui.partie.etat._enregistre = true; enregistrerHistorique(resultat); }
    var fiche = ui.partie.etat.fiche;
    var f = montrer(
      '<p class="partie-etape">Résultats · ' + fiche.code + ' · ' + esc(fiche.nom) + '</p>' +
      '<h2>' + (resultat.egalite ? 'Égalité parfaite !'
        : '🏆 ' + esc(resultat.vainqueur.pseudo) + ' gagne !') + '</h2>' +
      '<ol class="classement-partie">' + resultat.classement.map(function (c) {
        return '<li><span>' + c.rang + '. ' + esc(c.pseudo) + '</span><b>' + c.score + ' pts</b>' +
          '<small>' + c.bonnes + ' ✓ · ' + c.mauvaises + ' ✗' +
          (fiche.moteur === 'M03' ? ' · meilleure série ' + c.meilleureSerie : '') + '</small></li>';
      }).join('') + '</ol>' +
      '<button class="btn btn-local" type="button" id="c300-revanche">Revanche (même jeu, nouveau tirage)</button> ' +
      '<button class="suggestion" type="button" id="c300-catalogue">Retour au catalogue</button> ' +
      '<button class="fermer" type="button" id="c300-fermer">Fermer</button>');
    f.querySelector('#c300-revanche').onclick = function () {
      ui.partie = ui.partie.revanche();
      ecranTour(true);
    };
    f.querySelector('#c300-catalogue').onclick = ouvrirCatalogue;
    f.querySelector('#c300-fermer').onclick = fermer;
  }

  var api = { MOTEURS: MOTEURS, UNIVERS: UNIVERS, SUJETS: SUJETS, FICHES: FICHES, PAR_CODE: PAR_CODE,
    rechercher: rechercher, validerCatalogue: validerCatalogue, verifierDonnees: verifierDonnees,
    creerPartie: creerPartie, genererManche: genererManche, pointsM01: pointsM01, pointsM02: pointsM02,
    pointsM03: pointsM03, multiplicateurSerie: multiplicateurSerie, bonusRapidite: bonusRapidite,
    correspondNom: correspondNom, suggererNoms: suggererNoms, normaliser: norm,
    ouvrir: ouvrirCatalogue, ouvrirFiche: ouvrirFiche, fermer: fermer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.EMOVIE_CATALOGUE300 = api;
})(typeof window !== 'undefined' ? window : globalThis);

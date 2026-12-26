'use strict';
/* eMovie : The Game — Mode Soirée MVP (pass-and-play + duels online).
   Formats inspirés des mécaniques populaires de vidéos courtes, noms et
   habillage génériques eMovie, aucune vidéo/image copiée. Univers
   strictement séparés. Réutilise les données vérifiées existantes
   (football.js, data-anime.js, data-cinema.js chargés à la demande) et
   les moteurs du catalogue 300 sans créer de doublon visible : la
   soirée est une boucle sociale (rythme, relances, revanche), pas un
   second catalogue. Valeurs en M€/€/force = valeurs de jeu étiquetées,
   jamais valeurs marchandes officielles. Pari = points de jeu seulement.
   Online prouvé le 2026-12-23 : formats actifs via RPC
   emovie_soiree_* (4 utilisateurs, 331 assertions), audio-off masqué
   faute de source audio. Compose via emovie_compose_*, duels XI/Zéro
   via emovie_duel_*, Mission3 Culture/XI LDC + Coupe du monde via
   emovie_mission3_*. Aucun faux salon n'est annoncé. */
(function (global) {
  var TJ = global.EMOVIE_TEXTE_JOUEUR || (typeof require !== 'undefined' ? require('./texte-joueur.js') : null);
  function texteJoueur(x) { return TJ ? TJ.nettoyer(x) : x; }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD')
    .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function esc(s) { return String(s == null ? '—' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rngSeed(seed) { var h = 2166136261, s = String(seed == null ? Date.now() : seed), i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var a = h >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function melanger(a, rng) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function tirer(a, n, rng) { return melanger(a, rng).slice(0, n); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* Schéma JSON commun decks/manches. scoring.type distingue objectif
     (serveur/local vérifie) et vote/debat (subjectif, jamais présenté
     comme un fait). */
  var SCHEMA_DECK = {
    version: 1,
    deck: { id: 'string', univers: 'football|anime|cinema', source: 'string',
      licence: 'string', verifieLe: 'YYYY-MM-DD',
      entites: [{ id: 'string', label: 'string', meta: 'string', tags: ['string'],
        valeurJeu: 'number', forceJeu: 'number', date: 'number|null' }],
      questions: [{ id: 'string', question: 'string', choix: ['string'],
        reponse: 'string', valeur: 'number|null', unite: 'string' }] },
    manche: { format: 'string', univers: 'string', prompts: [{
      id: 'string', joueur: 'number', kind: 'bid|assign|choice|numeric|select|pick|text|vote|draw',
      titre: 'string', corps: 'string', secret: 'boolean',
      scoring: { type: 'objectif|vote|debat', points: 'number' } }] },
  };
  function validerDeck(deck) {
    var erreurs = [];
    if (!deck || !deck.id || !deck.univers) erreurs.push('deck sans id/univers');
    if (!deck || !Array.isArray(deck.entites) || deck.entites.length < 12) erreurs.push('moins de 12 entités');
    (deck && deck.entites || []).forEach(function (e) {
      if (!e.id || !e.label || !isFinite(e.forceJeu)) erreurs.push('entité incomplète ' + (e.id || '?')); });
    if (!deck || !deck.source || !deck.licence) erreurs.push('source/licence absente');
    return { ok: erreurs.length === 0, erreurs: erreurs };
  }

  var FORMATS = [
    { id: 'trio-encheres', nom: 'Compose ton Trio', icone: '🔱', priorite: 1,
      univers: ['football', 'anime', 'cinema'], min: 1, max: 2, duree: '3 min', compose: 3,
      scoring: 'debat', catalogue: ['F091', 'F092'],
      regle: 'Un nom apparaît, vous enchérissez. Ou A contre B : tu choisis, l’autre reçoit celui qui reste.' },
    { id: 'compose5-stats', nom: 'Compose ton Five', icone: '🖐️', priorite: 1,
      univers: ['football', 'anime', 'cinema'], min: 1, max: 2, duree: '4 min', compose: 5,
      scoring: 'debat', catalogue: ['F091', 'F093'],
      regle: 'Cinq places, enchères visibles ou choix forcé A/B. Le pool peut enchaîner légendes et profils faibles.' },
    /* Football : remplacé par Objectif (même mécanique du plus proche,
       en draft de 3 joueurs) — Zéro reste anime/cinéma. */
    { id: 'objectif', nom: 'Objectif', icone: '🎯', priorite: 1,
      univers: ['football'], min: 2, max: 2, duree: '3 min', objectif: true,
      scoring: 'objectif',
      regle: 'Un objectif s’affiche : buts, sélections, trophées ou passes D. Chacun draft 3 joueurs à tour de rôle, le total le plus proche marque. Exact = 2 points. Premier à 3.' },
    { id: 'joueur-parfait', nom: 'Le Joueur Parfait', icone: '👑', priorite: 1,
      univers: ['football', 'anime', 'cinema'], min: 2, max: 2, duree: '4 min', parfait: true,
      scoring: 'objectif',
      regle: '5 cases, un nom à la fois. Stats & Budget foot (20 €), Draft à l’aveugle ou Duel de postes : compose le profil parfait, case par case.' },
    { id: 'rapproche-zero', nom: 'Rapproche du Zéro', icone: '🎯', priorite: 1,
      univers: ['anime', 'cinema'], min: 1, max: 2, duree: '2 min', zero: true,
      duel: 'zero', scoring: 'objectif', catalogue: ['F021', 'A021', 'C024'],
      regle: 'Devine le vrai nombre en secret. Le plus proche marque 1 point de manche (égalité : 1 point chacun) et ton écart s’ajoute au total. Duel même téléphone, solo contre l’IA ou duel en ligne.' },
    { id: 'xi-aveugle', nom: 'XI à l’aveugle', icone: '🧩', priorite: 1,
      univers: ['football'], min: 1, max: 2, duree: '5 min', scoring: 'objectif',
      duel: 'xi', catalogue: ['F091', 'F093'],
      regle: '11 postes. À chaque tour, 4 cartes anonymes valeur + année de référence. Choisis, puis découvre ton joueur et ceux manqués. Même téléphone ou duel en ligne.' },
    { id: 'loto-foot', nom: 'Loto Foot All-Time', icone: '🎰', priorite: 1,
      univers: ['football'], min: 1, max: 2, duree: '8 min', scoring: 'objectif', loto: true,
      regle: 'Ligue des champions : grille de 30 cases club-saison, 5 pièges où l’adversaire choisit pour toi, 1 joker historique du club par joueur. Compose ton XI sans doublon.' },
    /* Mission3 : Culture + XI, Ligue des champions et Coupe du monde.
       Local pass-and-play (moteur mission3.js chargé à la demande) et
       salons en ligne emovie_mission3_* sur le salon soirée existant. */
    { id: 'culture-ldc', nom: 'Culture LDC', icone: '🏆', priorite: 1,
      univers: ['football'], min: 1, max: 8, duree: '6 min', scoring: 'objectif',
      difficulte: 'Réglable : facile à difficile',
      mission3: { jeu: 'culture', theme: 'ldc' },
      regle: 'Ligue des champions : QCM, nombres, réponses directes, vrai ou faux et joueur mystère à indices. Chacun répond en secret, le meilleur score gagne.' },
    { id: 'xi-ldc', nom: 'XI LDC', icone: '⭐', priorite: 1,
      univers: ['football'], min: 1, max: 4, duree: '8 min', scoring: 'objectif',
      difficulte: 'Aveugle, draft ou budget',
      mission3: { jeu: 'xi', theme: 'ldc' },
      regle: 'Compose ton XI de légendes de Ligue des champions : à l’aveugle, en draft ou avec un budget. Aucun joueur en double, la meilleure alchimie gagne.' },
    { id: 'culture-worldcup', nom: 'Culture World Cup', icone: '🌍', priorite: 1,
      univers: ['football'], min: 1, max: 8, duree: '6 min', scoring: 'objectif',
      difficulte: 'Réglable : facile à difficile',
      mission3: { jeu: 'culture', theme: 'worldcup' },
      regle: 'Coupe du monde : finales, palmarès et records en QCM, nombres, réponses directes, vrai ou faux et joueur mystère à indices.' },
    { id: 'xi-worldcup', nom: 'XI World Cup', icone: '🌎', priorite: 1,
      univers: ['football'], min: 1, max: 4, duree: '8 min', scoring: 'objectif',
      difficulte: 'Aveugle, draft ou budget',
      mission3: { jeu: 'xi', theme: 'worldcup' },
      regle: 'Compose ton XI de légendes de Coupe du monde : à l’aveugle, en draft ou avec un budget. Aucun joueur en double, la meilleure alchimie gagne.' },
    { id: 'meilleur-five-dates', nom: 'Meilleur five des dates', icone: '📅', priorite: 1,
      univers: ['football', 'anime', 'cinema'], min: 1, max: 8, duree: '3 min',
      scoring: 'objectif', catalogue: ['F034', 'A023', 'C009'],
      regle: 'Cinq noms, dates cachées. Classe-les du plus ancien au plus récent : naissance, début ou sortie selon l’univers.' },
    { id: 'bracket-debat', nom: 'Bracket débat', icone: '🏆', priorite: 1,
      univers: ['football', 'anime', 'cinema'], min: 2, max: 12, duree: '5 min',
      scoring: 'debat', catalogue: ['F039', 'A039', 'C039'],
      regle: 'Huit noms, duels un contre un, débat court puis vote au toucher. Le vainqueur monte, le classement final est un vote du groupe, pas un fait.' },
    /* Masqué (doublon de Rapproche du Zéro : estimer un nombre) :
       retiré de l’affichage, moteur local conservé pour l’historique. */
    { id: 'pourcentage-ressemblance', nom: 'Pourcentage de ressemblance', icone: '💯', priorite: 1, masque: true,
      univers: ['anime', 'football', 'cinema'], min: 1, max: 8, duree: '2 min',
      scoring: 'objectif', catalogue: ['A021', 'F024', 'C009'],
      regle: 'Deux profils : estime leur pourcentage de points communs vérifiés. Le plus proche gagne.' },
    /* Masqué (remplacé par Le Joueur Parfait : budget + cases) :
       retiré de l’affichage, moteur local conservé pour l’historique. */
    { id: 'encheres-puissance20', nom: 'Enchères de puissance', icone: '⚡', priorite: 1, masque: true,
      univers: ['anime'], min: 2, max: 8, duree: '4 min', scoring: 'objectif',
      catalogue: ['A092'],
      regle: 'Budget 20, quatre slots. La « puissance » est une force de jeu calculée sur la présence dans le lot vérifié, pas une puissance canonique.' },
    /* Masqué (doublon de Rapproche du Zéro : estimer un chiffre) :
       retiré de l’affichage, moteur local conservé pour l’historique. */
    { id: 'plus-titres-risque', nom: 'Le plus proche, pari à risque', icone: '🎲', priorite: 1, masque: true,
      univers: ['football', 'anime', 'cinema'], min: 1, max: 8, duree: '3 min',
      scoring: 'objectif', catalogue: ['F021', 'A021', 'C021'],
      regle: 'Estime le chiffre, mise des points de jeu : le plus proche double sa mise, les autres la perdent. Jamais d’argent réel. Au foot, titres et capacités vérifiés remplacent les buts en sélection, absents de la base.' },
    { id: 'equipe-lettre', nom: 'Compose avec la lettre', icone: '🔤', priorite: 1,
      univers: ['football', 'anime', 'cinema'], min: 1, max: 8, duree: '3 min',
      scoring: 'objectif', catalogue: ['F061', 'A061', 'C061'],
      regle: 'Une lettre imposée : cite cinq noms valides de l’univers qui commencent par elle, sans répéter ceux des autres.' },
    { id: 'audio-off', nom: 'Sans entendre', icone: '🔇', priorite: 2, masque: true,
      univers: ['football', 'anime', 'cinema'], min: 1, max: 8, duree: '2 min',
      scoring: 'objectif', catalogue: ['F006', 'A006', 'C006'],
      regle: 'Aucun indice sonore, un seul indice visuel ou texte, chrono court. Réponds au toucher.' },
    { id: 'connexions', nom: 'Connexions', icone: '🔗', priorite: 2,
      univers: ['football', 'anime', 'cinema'], min: 1, max: 8, duree: '3 min',
      scoring: 'objectif', catalogue: ['F056', 'A056', 'C056'],
      regle: 'Douze cartes, quatre partagent un critère caché. Indices progressifs, chrono, distracteurs piégeux.' },
    { id: 'tirs-buts', nom: '1v1 Tirs aux buts', icone: '🥅', priorite: 2, masque: true,
      univers: ['football', 'anime', 'cinema'], min: 2, max: 2, duree: '3 min',
      scoring: 'objectif', catalogue: ['F006', 'A006', 'C006'],
      regle: 'Duel alterné : bonne réponse = but, erreur = tir arrêté. Cinq tirs chacun, mort subite si égalité.' },
    { id: 'imposteur-dessin', nom: 'Imposteur dessin', icone: '🎨', priorite: 2,
      univers: ['football', 'anime', 'cinema'], min: 3, max: 10, duree: '5 min',
      scoring: 'vote', catalogue: ['F096', 'A096', 'C096'],
      regle: 'Tous connaissent le nom secret sauf l’imposteur. Chacun dessine un indice sans écrire, puis vote secret.' },
    { id: 'classement-aveugle', nom: 'Classement à l’aveugle', icone: '📊', priorite: 2,
      univers: ['football', 'anime', 'cinema'], min: 1, max: 8, duree: '3 min',
      scoring: 'objectif', catalogue: ['F088', 'A088', 'C088'],
      regle: 'Sept noms un par un, place-les de 1 à 7 selon la valeur vérifiable annoncée, sans voir la suite.' },
    { id: 'pas-meme', nom: 'Ne dis pas la même chose', icone: '🙊', priorite: 2,
      univers: ['anime', 'football', 'cinema'], min: 2, max: 10, duree: '2 min',
      scoring: 'objectif', catalogue: ['A046', 'F051', 'C051'],
      regle: 'Une catégorie, chacun écrit un nom en secret. Nom valide et unique = points, doublon = zéro.' },
  ];
  var PAR_FORMAT = {}; FORMATS.forEach(function (f) { PAR_FORMAT[f.id] = f; });
  /* Activation online prouvée par tests-soiree-online.mjs. Restrictions
     d'univers = celles du serveur, affichées honnêtement dans le lobby. */
  var ONLINE_UNIVERS = {
    'xi-aveugle': ['football'],
    'valeur-clubs': ['football'], 'mercato': ['football'],
    'encheres-puissance20': ['anime'],
    'meilleur-five-dates': ['anime', 'cinema'] };
  FORMATS.forEach(function (f) {
    /* Compose Trio/Five : online réel 2 joueurs via emovie_compose_*.
       XI à l’aveugle + Rapproche du Zéro : duels online 2 joueurs via
       emovie_duel_* (XI football, Zéro 3 univers). Formats masqués :
       plus proposés, ni en local affiché ni en ligne. */
    f.online = !f.masque && f.id !== 'audio-off' && f.id !== 'loto-foot' && !f.objectif && !f.parfait;
    f.onlineUnivers = ONLINE_UNIVERS[f.id] || f.univers;
    f.serverId = f.id === 'imposteur-dessin' ? 'imposteur-texte' : f.id;
  });
  function onlineDispo(fmt, univers) {
    return !!(fmt && fmt.online && fmt.onlineUnivers.indexOf(univers) >= 0);
  }

  /* ---------- decks depuis les données vérifiées existantes ---------- */
  function deckFootball(F) {
    var clubs = {}; (F.CLUBS || []).forEach(function (c) { clubs[c.id] = c; });
    var entites = (F.JOUEURS || []).filter(function (j) { return j.nom && j.club; }).map(function (j) {
      var club = clubs[j.club] || {};
      var force = clamp(Math.round((club.force || 3) * 13 + (j.age >= 24 && j.age <= 30 ? 18 : 8) +
        ((j.numero || 0) % 7)), 35, 99);
      return { id: j.id, label: j.nom, meta: (j.posteLabel || j.poste || '') + ' · ' + (club.nom || ''),
        club: club.nom || '', pays: j.nationalite || '', poste: j.posteLabel || j.poste || '',
        championnat: j.championnat || club.championnat || '',
        ldc: (club.palmares && club.palmares.ligueDesChampions) || 0,
        age: j.age || null, numero: j.numero || null,
        imageV48: (global.EMOVIE_FOOT_PORTRAITS_V48 || {}).map ? global.EMOVIE_FOOT_PORTRAITS_V48.map[j.id] || null : null,
        tags: [club.nom || '', j.nationalite || '', j.poste || '', j.championnat || ''].filter(Boolean),
        valeurJeu: Math.round(force * 1.2), forceJeu: force,
        date: j.age ? 2026 - j.age : null,
        indices: ['Poste : ' + (j.posteLabel || j.poste), 'Nationalité : ' + j.nationalite,
          'Club : ' + (club.nom || '—'), 'Ligue des champions du club : ' +
          ((club.palmares && club.palmares.ligueDesChampions) || 0) + ' titre(s) vérifié(s)',
          'Numéro : ' + (j.numero || '—')] };
    });
    var questions = [], numeriques = [];
    (F.STADES || []).forEach(function (s) { numeriques.push({ id: s.id, question: 'Capacité du ' + s.nom + ' ?', valeur: s.capacite, unite: 'places' }); });
    (F.CLUBS || []).forEach(function (c) { if (c.palmares) numeriques.push({ id: c.id + '-titres',
      question: 'Titres de champion de ' + c.nom + ' (palmarès vérifié) ?', valeur: c.palmares.championnats, unite: 'titres' }); });
    tirer(entites, Math.min(80, entites.length), rngSeed('soiree-foot-q')).forEach(function (e, i) {
      var autres = tirer(entites.filter(function (x) { return x.tags[0] !== e.tags[0]; }), 3, rngSeed(i + 7));
      questions.push({ id: 'fq' + i, question: 'Dans quel club joue ' + e.label + ' ?', reponse: e.tags[0],
        choix: melanger([e.tags[0]].concat(autres.map(function (x) { return x.tags[0]; })), rngSeed(i + 3)) });
    });
    return { id: 'soiree-football', univers: 'football', entites: entites, questions: questions.map(function (q) { return TJ ? TJ.nettoyerObjet(Object.assign({}, q)) : q; }),
      numeriques: numeriques, source: 'Bibliothèque football eMovie / base iFutiball de Dawells, snapshot 2026/27',
      licence: 'Usage fan non commercial assumé, retrait sur demande', verifieLe: '2026-12-23' };
  }
  function deckPack(univers, pack) {
    var entites = [], vus = {}, questions = [], numeriques = [];
    Object.keys(pack.questions || {}).forEach(function (code) {
      (pack.questions[code] || []).forEach(function (q) {
        if (q.choix && q.choix.length >= 2 && typeof q.reponse === 'string' && q.reponse !== 'vrai' && q.reponse !== 'faux')
          questions.push({ id: code + '-' + questions.length, question: q.question, choix: q.choix, reponse: q.reponse });
        if (isFinite(q.valeur)) numeriques.push({ id: code + '-' + numeriques.length, question: q.question, valeur: q.valeur, unite: q.unite || '' });
        var label = q.reponse;
        if (typeof label === 'string' && label.length > 2 && label !== 'vrai' && label !== 'faux' && !vus[norm(label)]) {
          vus[norm(label)] = 1;
          var tags = [];
          (q.indices || []).forEach(function (x) { tags.push(String(x).replace(/^[^:]+:\s*/, '')); });
          var annee = (String(q.question) + ' ' + (q.indices || []).join(' ')).match(/\b(19|20)\d{2}\b/);
          entites.push({ id: univers + '-' + entites.length, label: label,
            meta: q.explication || (q.indices || [])[0] || '', tags: tags.slice(0, 4),
            valeurJeu: 40 + (entites.length % 60), forceJeu: 45 + (entites.length * 7) % 55,
            date: annee ? Number(annee[0]) : null, indices: q.indices || [q.question] });
        }
      });
    });
    entites.filter(function (e) { return e.date; }).slice(0, 40).forEach(function (e) {
      numeriques.push({ id: e.id + '-date', question: 'En quelle année situe-t-on ' + e.label + ' ?', valeur: e.date, unite: 'année' }); });
    return { id: 'soiree-' + univers, univers: univers, entites: entites, questions: questions.map(function (q) { return TJ ? TJ.nettoyerObjet(Object.assign({}, q)) : q; }),
      numeriques: numeriques, source: pack.meta && pack.meta.source || 'Pack eMovie vérifié',
      licence: pack.meta && pack.meta.licence || 'Voir fiche', verifieLe: '2026-12-23' };
  }
  function construireDeck(univers, sources) {
    sources = sources || {};
    if (univers === 'football') return deckFootball(sources.football || global.QIDUEL_FOOT);
    if (univers === 'anime') return deckPack('anime', sources.anime || global.EMOVIE_DATA_ANIME);
    return deckPack('cinema', sources.cinema || global.EMOVIE_DATA_CINEMA);
  }

  /* ---------- scoring pur, testable ---------- */
  function scoreEncheres(items, encheres) { /* items:[{forceJeu}], encheres:[{joueur,bid}] par item */
    var scores = {}, budgets = {};
    items.forEach(function (item, i) {
      var bids = encheres[i] || [], best = null;
      bids.forEach(function (b) { if (!best || b.bid > best.bid) best = b; });
      if (best && best.bid > 0) { scores[best.joueur] = (scores[best.joueur] || 0) + item.forceJeu;
        budgets[best.joueur] = (budgets[best.joueur] || 0) + best.bid; }
    });
    return { scores: scores, depenses: budgets };
  }
  function scoreAssignation(items, slots) { /* slots: index item par slot */
    var total = 0; slots.forEach(function (idx, slot) { var e = items[idx]; if (!e) return;
      total += e.forceJeu + (e.slotIdeal === slot ? 15 : 0); }); return total; }
  function scoreRisque(valeur, reponses) { /* [{joueur,estimation,mise}] */
    var best = Math.min.apply(null, reponses.map(function (r) { return Math.abs(r.estimation - valeur); }));
    var out = {}; reponses.forEach(function (r) {
      out[r.joueur] = Math.abs(r.estimation - valeur) === best ? r.mise : -r.mise; }); return out; }
  function ressemblance(a, b) { var A = {}, communs = 0;
    (a.tags || []).forEach(function (t) { A[norm(t)] = 1; });
    (b.tags || []).forEach(function (t) { if (A[norm(t)]) communs++; });
    var total = Math.max(1, new Set((a.tags || []).concat(b.tags || []).map(norm)).size);
    return Math.round(100 * communs / total); }
  function scoreClassement(items, ordre) { /* ordre ids du plus grand au plus petit valeur */
    var vrai = items.slice().sort(function (a, b) { return b.valeurJeu - a.valeurJeu; }).map(function (e) { return e.id; });
    var pts = 0; ordre.forEach(function (id, i) { if (vrai[i] === id) pts += 20;
      else if (Math.abs(vrai.indexOf(id) - i) === 1) pts += 8; }); return pts; }
  function scoreMercato(pool, choix, budget) {
    var sel = pool.filter(function (e) { return choix.indexOf(e.id) >= 0; });
    var cout = sel.reduce(function (s, e) { return s + e.cout; }, 0);
    if (sel.length !== 5 || cout > budget) return { ok: false, cout: cout, score: 0 };
    var groupes = {}; sel.forEach(function (e) { groupes[e.tags[0]] = (groupes[e.tags[0]] || 0) + 1; });
    if (Object.keys(groupes).some(function (k) { return groupes[k] > 2; })) return { ok: false, cout: cout, score: 0 };
    var synergie = Object.keys(groupes).length * 6;
    return { ok: true, cout: cout, score: sel.reduce(function (s, e) { return s + e.forceJeu; }, 0) + synergie };
  }

  /* ---------- session pass-and-play ---------- */
  function creerSession(opts) {
    var format = PAR_FORMAT[opts.format]; if (!format) throw new Error('Format inconnu');
    if (format.mission3) throw new Error('Format Mission3 : passe par son lobby dédié');
    if (format.univers.indexOf(opts.univers) < 0) throw new Error('Univers non disponible pour ce format');
    var joueurs = (opts.joueurs || []).map(function (n) { return String(n).trim(); }).filter(Boolean);
    if (joueurs.length < format.min || joueurs.length > format.max)
      throw new Error(format.nom + ' : ' + format.min + ' à ' + format.max + ' joueurs');
    var deck = opts.deck; var v = validerDeck(deck); if (!v.ok) throw new Error(v.erreurs.join(', '));
    var s = { format: format, univers: opts.univers, deck: deck, joueurs: joueurs,
      scores: joueurs.map(function () { return 0; }), banque: joueurs.map(function () { return 1000; }),
      manche: 0, manches: opts.manches || 3, rng: rngSeed(opts.seed || Date.now()),
      phase: 'pass', prompt: null, file: [], reponses: [], historique: [], fini: false,
      chronoSec: opts.chronoSec || 30, debut: Date.now(), xiBudget: opts.xiBudget||null,
      xiBudgets: joueurs.map(function(){return opts.xiBudget||null;}), xiUtilises:{} };
    nouvelleManche(s); return s;
  }
  function prompt(s, joueur, kind, titre, corps, extra) {
    return Object.assign({ id: 'p' + s.manche + '-' + s.file.length + '-' + joueur,
      joueur: joueur, kind: kind, titre: titre, corps: corps, secret: true,
      scoring: { type: s.format.scoring, points: 100 } }, extra || {});
  }
  function itemsPublics(items, cacherValeur) { return items.map(function (e) {
    return { id: e.id, label: e.label, meta: e.meta, tags: e.tags,
      valeurJeu: cacherValeur ? null : e.valeurJeu, forceJeu: cacherValeur ? null : e.forceJeu,
      cout: e.cout || null, indices: e.indices || [], imageV48: e.imageV48 || null, imageSrc: e.imageSrc || null, image: e.image || null, imageAtlas: e.imageAtlas != null ? e.imageAtlas : null }; }); }

  /* Connexions v70 : critère caché, 12 cartes, distracteurs qui
     partagent d'autres attributs réels (pièges), aucun autre groupe
     de 4 sur le même type de critère. */
  function genererConnexions(deck, univers, rng) {
    var ents = deck.entites.filter(function (e) { return e.label; });
    function champs(e) {
      if (univers === 'football') return [
        { cle: 'club', famille: 'Le même club', valeur: e.club, label: 'Ils jouent tous à ' },
        { cle: 'pays', famille: 'La même nationalité', valeur: e.pays, label: 'Ils sont tous ' },
        { cle: 'championnat', famille: 'Le même championnat', valeur: e.championnat, label: 'Ils jouent tous en ' },
        { cle: 'poste', famille: 'Le même poste', valeur: e.poste, label: 'Ils sont tous ' },
        { cle: 'ldc', famille: 'Un club déjà champion d’Europe', valeur: e.ldc > 0 ? 'LDC' : '', label: 'Leur club a déjà gagné la Ligue des champions' },
        { cle: 'age', famille: 'La même tranche d’âge', valeur: e.age ? (e.age < 23 ? '23 ans ou moins' : e.age >= 32 ? '32 ans ou plus' : '') : '', label: 'Ils ont tous ' }];
      return (e.tags || []).map(function (t, i) {
        return { cle: 'tag' + i, famille: 'Un point commun caché', valeur: t, label: 'Point commun : ' }; });
    }
    for (var essai = 0; essai < 300; essai++) {
      var base = ents[Math.floor(rng() * ents.length)];
      var cs = champs(base).filter(function (c) { return c.valeur; });
      if (!cs.length) continue;
      var crit = cs[Math.floor(rng() * cs.length)];
      var valeurDe = function (e) { var f = champs(e).filter(function (x) { return x.cle === crit.cle; })[0]; return f ? f.valeur : ''; };
      var poolCible = ents.filter(function (e) { return valeurDe(e) === crit.valeur; });
      if (poolCible.length < 4) continue;
      var cible = tirer(poolCible, 4, rng);
      var cibleIds = {}; cible.forEach(function (e) { cibleIds[e.id] = 1; });
      var autresPool = ents.filter(function (e) { return !cibleIds[e.id] && valeurDe(e) !== crit.valeur; });
      /* Pièges : partagent club/pays/poste/championnat/tag avec une cible */
      function piege(e) { var score = 0;
        cible.forEach(function (c) { champs(e).forEach(function (f) {
          if (f.cle !== crit.cle && f.valeur && champs(c).some(function (g) { return g.cle === f.cle && g.valeur === f.valeur; })) score++; }); });
        return score; }
      autresPool.sort(function (a, b) { return piege(b) - piege(a) || rng() - .5; });
      var autres = [], compteurs = {};
      for (var i = 0; i < autresPool.length && autres.length < 8; i++) {
        var e2 = autresPool[i], v = valeurDe(e2) || ('x' + i);
        if ((compteurs[v] || 0) >= 3) continue; /* pas d'autre groupe de 4 */
        compteurs[v] = (compteurs[v] || 0) + 1; autres.push(e2);
      }
      if (autres.length < 8) continue;
      var revelation = crit.cle === 'ldc' ? crit.label : crit.label + crit.valeur;
      return { cible: cible, items: melanger(cible.concat(autres), rng),
        critere: crit.cle, valeur: crit.valeur, revelation: revelation,
        difficulte: crit.cle === 'club' ? '⭐⭐' : '⭐⭐⭐',
        indice1: 'Famille du critère : ' + crit.famille + ' (−20 pts)',
        indice2: 'Première lettre de la réponse : « ' + String(crit.valeur).charAt(0).toUpperCase() + ' » (−30 pts)' };
    }
    throw new Error('Connexions : pas assez de données vérifiées pour une grille propre');
  }
  function nouvelleManche(s) {
    s.manche++; s.reponses = []; s.file = []; s.phase = 'pass';
    var rng = s.rng, deck = s.deck, P = s.joueurs.length, id = s.format.id;
    var ents = tirer(deck.entites, 24, rng);
    s.challenge = { items: ents, questions: tirer(deck.questions, 12, rng),
      numeriques: tirer(deck.numeriques, 6, rng) };
    function pourChaque(fn) { for (var j = 0; j < P; j++) fn(j); }
    if (id === 'trio-encheres' || id === 'five-500-silhouettes' || id === 'encheres-puissance20') {
      var n = id === 'trio-encheres' ? 3 : id === 'five-500-silhouettes' ? 5 : 4;
      var budget = id === 'trio-encheres' ? 250 : id === 'five-500-silhouettes' ? 500 : 20;
      s.challenge.items = ents.slice(0, n); s.challenge.budget = budget;
      s.challenge.items.forEach(function (e, slot) { pourChaque(function (j) {
        s.file.push(prompt(s, j, 'bid', 'Slot ' + (slot + 1) + '/' + n + ' — enchère secrète',
          (id === 'five-500-silhouettes' ? '👤 Silhouette : ' : 'Profil caché : ') +
          (e.indices || []).slice(0, 3).join(' · '),
          { slot: slot, budget: budget, max: budget })); }); });
    } else if (id === 'xi-aveugle') {
      var postesXI=[['GB','Gardien'],['DG','Latéral gauche'],['DC','Défenseur central'],['DC','Défenseur central'],['DD','Latéral droit'],['MDF','Milieu défensif'],['MC','Milieu central'],['MC','Milieu central'],['AG','Ailier gauche'],['BU','Avant-centre'],['AD','Ailier droit']];
      var poolXI=(global.EMOVIE_XI_DATA||[]).map(function(r){return {nom:r[0],pos:r[1],valeur:r[2],annee:r[3],club:r[4],pays:r[5],caps:r[6]};});
      if(s.xiBudget){var nomsLDC={};Object.keys((global.EMOVIE_LOTO_FOOT||{}).joueurs||{}).forEach(function(id){nomsLDC[global.EMOVIE_LOTO_FOOT.joueurs[id].nom]=1;});
        var poolLDC=poolXI.filter(function(x){return nomsLDC[x.nom];});if(poolLDC.length>=44)poolXI=poolLDC;}
      if(!poolXI.length) throw new Error('Données XI à l’aveugle non chargées, réessaie dans un instant');
      s.challenge.xi=postesXI.map(function(pp){
        var cand=poolXI.filter(function(x){return x.pos===pp[0]&&!s.xiUtilises[x.nom];});
        var bands=[[0,6],[6,16],[16,42],[42,999]], opts=[];
        bands.forEach(function(b){var c=tirer(cand.filter(function(x){return x.valeur>=b[0]&&x.valeur<b[1]&&opts.indexOf(x)<0;}),1,rng);if(c[0])opts.push(c[0]);});
        while(opts.length<4){var c2=tirer(cand.filter(function(x){return opts.indexOf(x)<0;}),1,rng)[0];if(!c2)break;opts.push(c2);}
        opts.forEach(function(x){s.xiUtilises[x.nom]=1;});return {pos:pp[0],label:pp[1],options:melanger(opts,rng)};});
      s.challenge.xi.forEach(function(tour,i){pourChaque(function(j){
        s.file.push(prompt(s,j,'choice','Tour '+(i+1)+'/11 — '+tour.label,
          (s.xiBudget?'Budget 900 M€ configurable : la valeur choisie sera déduite. Pool Ligue des champions. ':'')+'Choisis une carte à l’aveugle. Valeur et année de référence seulement.',
          {slot:i,items:tour.options.map(function(x,k){return {id:String(k),label:x.valeur+' M€ · '+x.annee};})}));});});
    } else if (id === 'compose5-stats' || id === 'classement-aveugle') {
      var slots = id === 'classement-aveugle' ? ['1', '2', '3', '4', '5', '6', '7'] : ['Slot 1', 'Slot 2', 'Slot 3', 'Slot 4', 'Slot 5'];
      s.challenge.slots = slots; s.challenge.items = ents.slice(0, slots.length);
      pourChaque(function (j) { s.challenge.items.forEach(function (e, i) {
        var cout = null;
        s.file.push(prompt(s, j, 'assign', 'Tirage ' + (i + 1) + '/' + slots.length,
          e.label + (id === 'compose5-stats' ? ' — ' + (e.indices || []).slice(0, 2).join(' · ') : ' · ' + e.meta) +
          (cout ? ' · coût ' + cout + ' € de jeu' : '') + ' · valeur cachée',
          { item: e.id, itemIndex: i, slots: slots, cout: cout, budget: null })); }); });
    } else if (id === 'meilleur-five-dates') {
      s.challenge.items = ents.filter(function (e) { return e.date; }).slice(0, 5);
      pourChaque(function (j) { s.file.push(prompt(s, j, 'order', 'Du plus ancien au plus récent',
        'Touche les noms dans l’ordre des dates cachées.', { items: itemsPublics(s.challenge.items, true) })); });
    } else if (id === 'five-mystere-autre') {
      s.challenge.items = ents.slice(0, 15);
      for (var slot2 = 0; slot2 < 5; slot2++) pourChaque(function (j) {
        var options = s.challenge.items.slice(slot2 * 3, slot2 * 3 + 3);
        s.file.push(prompt(s, j, 'gift', 'Slot ' + (slot2 + 1) + ' — choisis pour ' + s.joueurs[(j + 1) % P],
          'Choisis en secret le profil que ton voisin devra placer.',
          { slot: slot2, cible: (j + 1) % P, items: itemsPublics(options, true) })); });
    } else if (id === 'bracket-debat') {
      s.challenge.items = ents.slice(0, 8); s.challenge.bracket = [s.challenge.items];
      genererBracket(s);
    } else if (id === 'pourcentage-ressemblance') {
      s.challenge.paire = ents.slice(0, 2);
      s.challenge.valeur = ressemblance(ents[0], ents[1]);
      pourChaque(function (j) { s.file.push(prompt(s, j, 'numeric', 'Quel pourcentage de ressemblance ?',
        ents[0].label + ' (' + ents[0].tags.join(', ') + ') ↔ ' + ents[1].label + ' (' + ents[1].tags.join(', ') + ')',
        { min: 0, max: 100, unite: '%' })); });
    } else if (id === 'plus-titres-risque') {
      var num = s.challenge.numeriques[0]; s.challenge.numerique = num;
      pourChaque(function (j) { s.file.push(prompt(s, j, 'risk', 'Le plus proche gagne',
        num.question + ' Mise des points de jeu : tu la perds si tu n’es pas le plus proche.',
        { min: 0, max: 100000, unite: num.unite })); });
    } else if (id === 'valeur-clubs' || id === 'mercato') {
      s.challenge.pool = ents.slice(0, 12).map(function (e) {
        return Object.assign({}, e, { cout: clamp(Math.round(e.valeurJeu / 4), 5, 40) }); });
      s.challenge.cible = 260; s.challenge.budget = id === 'mercato' ? 100 : 999;
      pourChaque(function (j) { s.file.push(prompt(s, j, 'pick',
        id === 'mercato' ? 'Reconstruis ton équipe' : 'Approche la cible ' + s.challenge.cible + ' M€ de jeu',
        id === 'mercato' ? 'Cinq recrues, budget 100, maximum deux du même groupe.'
          : 'Cinq profils de groupes différents, sans dépasser la cible.',
        { items: itemsPublics(s.challenge.pool, false), taille: 5, budget: s.challenge.budget })); });
    } else if (id === 'equipe-lettre') {
      var lettres = 'ABCDEFGHLMNPRSTV'; s.challenge.lettre = lettres[Math.floor(rng() * lettres.length)];
      pourChaque(function (j) { s.file.push(prompt(s, j, 'letter', 'Lettre ' + s.challenge.lettre,
        'Cite cinq noms de l’univers commençant par ' + s.challenge.lettre + ', séparés par des virgules.',
        { lettre: s.challenge.lettre })); });
    } else if (id === 'audio-off') {
      var q = s.challenge.questions[0]; s.challenge.question = q;
      pourChaque(function (j) { s.file.push(prompt(s, j, 'choice', '🔇 Sans entendre',
        q.question, { items: q.choix.map(function (c) { return { id: c, label: c }; }) })); });
    } else if (id === 'connexions') {
      var cx = genererConnexions(deck, s.univers, rng);
      s.challenge.cibleIds = cx.cible.map(function (e) { return e.id; });
      s.challenge.groupe = cx.revelation; s.challenge.critere = cx;
      s.challenge.items = cx.items;
      pourChaque(function (j) { s.file.push(prompt(s, j, 'select', '🔗 Trouve les 4 connectés',
        '12 cartes · 1 critère caché · aucun indice gratuit.',
        { items: itemsPublics(s.challenge.items, true).map(function (x) { x.meta = ''; x.tags = []; x.indices = []; return x; }),
          taille: 4, connexions: true, difficulte: cx.difficulte,
          indice1: cx.indice1, indice2: cx.indice2 })); });
    } else if (id === 'tirs-buts') {
      s.challenge.questions = tirer(deck.questions, 10, rng);
      for (var tir = 0; tir < 5; tir++) for (var j2 = 0; j2 < 2; j2++) {
        var qq = s.challenge.questions[tir * 2 + j2];
        s.file.push(prompt(s, j2, 'choice', 'Tir ' + (tir + 1) + '/5', qq.question,
          { items: qq.choix.map(function (c) { return { id: c, label: c }; }), questionIndex: tir * 2 + j2, secret: false }));
      }
    } else if (id === 'imposteur-dessin') {
      s.challenge.secret = ents[0]; s.challenge.imposteur = Math.floor(rng() * P);
      pourChaque(function (j) { s.file.push(prompt(s, j, 'draw', 'Ton indice dessiné',
        j === s.challenge.imposteur ? 'Tu es l’imposteur : dessine un indice vague, sans écrire.'
          : 'Nom secret : ' + s.challenge.secret.label + '. Dessine un indice, sans écrire le nom.', {})); });
      pourChaque(function (j) { s.file.push(prompt(s, j, 'vote', 'Qui est l’imposteur ?',
        'Vote en secret après avoir vu les dessins.', { items: s.joueurs.map(function (n, i) { return { id: String(i), label: n }; }) })); });
    } else if (id === 'pas-meme') {
      var cats = { football: 'un club ou un joueur', anime: 'un personnage ou un anime', cinema: 'un film ou un acteur' };
      s.challenge.categorie = cats[s.univers];
      pourChaque(function (j) { s.file.push(prompt(s, j, 'text', 'Ne dis pas la même chose',
        'Écris ' + s.challenge.categorie + '. Unique = points, doublon = zéro.', {})); });
    }
    s.prompt = s.file[0] || null;
    return s;
  }
  function genererBracket(s) {
    var niveau = s.challenge.bracket[s.challenge.bracket.length - 1];
    if (niveau.length < 2) return;
    for (var i = 0; i < niveau.length; i += 2) {
      var a = niveau[i], b = niveau[i + 1]; if (!b) continue;
      for (var j = 0; j < s.joueurs.length; j++)
        s.file.push(prompt(s, j, 'vote', 'Duel débat', a.label + ' ou ' + b.label + ' ? Débattez 20 secondes, puis vote.',
          { duel: [a.id, b.id], items: [{ id: a.id, label: a.label }, { id: b.id, label: b.label }] }));
    }
  }
  function commencerTour(s) { if (s.phase === 'pass') s.phase = 'input'; return s.prompt; }
  function soumettre(s, joueur, action) {
    if (s.fini) throw new Error('Partie terminée');
    if (!s.prompt) throw new Error('Aucune question en cours');
    if (s.prompt.joueur !== joueur) throw new Error('Ce n’est pas ton tour');
    if (s.phase === 'pass') throw new Error('Écran de passage : confirme d’abord');
    if(s.format.id==='xi-aveugle'&&s.prompt.kind==='choice'&&
       s.reponses.some(function(r){return r.prompt.slot===s.prompt.slot&&
         String(r.action.choix)===String(action.choix);}))
      throw new Error('🔒 Cette carte est déjà prise par l’autre joueur : premier choix verrouille. Choisis-en une autre.');
    if(s.format.id==='xi-aveugle'&&s.xiBudget&&s.prompt.kind==='choice'){
      var opt=s.challenge.xi[s.prompt.slot].options[Number(action.choix)];
      var restant=s.xiBudgets[s.prompt.joueur], toursRestants=11-s.prompt.slot;
      var prises=s.reponses.filter(function(r){return r.prompt.slot===s.prompt.slot;}).map(function(r){return Number(r.action.choix);});
      var libres=s.challenge.xi[s.prompt.slot].options.filter(function(_,k){return prises.indexOf(k)<0;});
      var abordables=libres.filter(function(x){return x.valeur<=restant-(toursRestants-1)*1;});
      if(!abordables.length){ /* offres impossibles: secours, moins chere libre */
        opt=Object.assign({},libres.slice().sort(function(a,b){return a.valeur-b.valeur;})[0],{valeur:Math.max(1,restant-(toursRestants-1)),secours:true});
        s.challenge.xi[s.prompt.slot].options[Number(action.choix)]=opt;
      } else if(!opt||opt.valeur>restant-(toursRestants-1)){
        throw new Error('Budget insuffisant : il te reste '+Math.round(restant)+' M€, garde au moins 1 M€ par poste restant. Choisis une carte moins chère.');
      }
      s.xiBudgets[s.prompt.joueur]=Math.round((restant-opt.valeur)*10)/10;
    }
    validerAction(s, action);
    s.reponses.push({ prompt: s.prompt, joueur: joueur, action: action, at: Date.now() });
    s.file.shift();
    if (s.format.id === 'bracket-debat' && !s.file.length) avancerBracket(s);
    if (s.file.length) { s.prompt = s.file[0]; s.phase = s.prompt.secret ? 'pass' : 'input'; }
    else revelerManche(s);
    return s;
  }
  function validerAction(s, a) {
    var p = s.prompt, kind = p.kind;
    if (!a || typeof a !== 'object') throw new Error('Action invalide');
    if (kind === 'bid' && (!isFinite(a.bid) || a.bid < 0 || a.bid > p.budget)) throw new Error('Enchère hors budget');
    if (kind === 'assign' && (a.slot == null || a.slot < 0 || a.slot >= p.slots.length)) throw new Error('Slot invalide');
    if ((kind === 'choice' || kind === 'vote' || kind === 'gift') && !a.choix) throw new Error('Choix manquant');
    if ((kind === 'choice' || kind === 'vote' || kind === 'gift') && p.items &&
        !p.items.some(function (e) { return String(e.id) === String(a.choix); }))
      throw new Error('Choix invalide');
    if ((kind === 'numeric' || kind === 'risk') && !isFinite(a.valeur)) throw new Error('Nombre manquant');
    if (kind === 'risk' && (!isFinite(a.mise) || a.mise < 0 || a.mise > s.banque[p.joueur])) throw new Error('Mise invalide');
    if ((kind === 'select' || kind === 'pick') && (!Array.isArray(a.selection) || a.selection.length !== p.taille))
      throw new Error('Sélection de ' + p.taille + ' requise');
    if (kind === 'order' && (!Array.isArray(a.selection) || a.selection.length !== p.items.length)) throw new Error('Ordre complet requis');
    if ((kind === 'text' || kind === 'letter') && !String(a.texte || '').trim()) throw new Error('Texte manquant');
    if (kind === 'draw' && !a.dessin && !String(a.texte || '').trim()) throw new Error('Dessin ou indice texte requis');
  }
  function avancerBracket(s) {
    var niveau = s.challenge.bracket[s.challenge.bracket.length - 1], vainqueurs = [];
    for (var i = 0; i < niveau.length; i += 2) {
      var a = niveau[i], b = niveau[i + 1]; if (!b) { vainqueurs.push(a); continue; }
      var votes = s.reponses.filter(function (r) { return r.prompt.duel && r.prompt.duel[0] === a.id; });
      var va = votes.filter(function (r) { return r.action.choix === a.id; }).length;
      vainqueurs.push(va >= votes.length - va ? a : b);
    }
    s.challenge.bracket.push(vainqueurs);
    if (vainqueurs.length > 1) { s.reponses = []; genererBracket(s); }
  }
  function ajouter(s, joueur, pts) { s.scores[joueur] += Math.round(pts); }
  function revelerManche(s) {
    var id = s.format.id, ch = s.challenge, detail = '';
    if (id === 'trio-encheres' || id === 'five-500-silhouettes' || id === 'encheres-puissance20') {
      var parSlot = ch.items.map(function (_, slot) {
        return s.reponses.filter(function (r) { return r.prompt.slot === slot; })
          .map(function (r) { return { joueur: r.joueur, bid: Number(r.action.bid) }; }); });
      var res = scoreEncheres(ch.items, parSlot);
      Object.keys(res.scores).forEach(function (j) { ajouter(s, j, res.scores[j]); });
      detail = ch.items.map(function (e) { return e.label + ' (force de jeu ' + e.forceJeu + ')'; }).join(' · ');
    } else if (id === 'xi-aveugle') {
      var lignes=s.joueurs.map(function(nom,j){
        var xi=s.reponses.filter(function(r){return r.joueur===j;}).sort(function(a,b){return a.prompt.slot-b.prompt.slot;})
          .map(function(r){var t=ch.xi[r.prompt.slot];var pris=s.reponses.filter(function(x){return x.prompt.slot===r.prompt.slot;}).map(function(x){return Number(x.action.choix);});
            return {poste:t.label,joueur:t.options[Number(r.action.choix)],manques:t.options.filter(function(_,k){return pris.indexOf(k)<0;})};});
        var total=xi.reduce(function(a,x){return a+x.joueur.valeur;},0);
        var clubs={},pays={};xi.forEach(function(x){clubs[x.joueur.club]=(clubs[x.joueur.club]||0)+1;pays[x.joueur.pays]=(pays[x.joueur.pays]||0)+1;});
        var alchimie=Math.min(10,Object.keys(clubs).filter(function(k){return clubs[k]>1;}).length*2+Object.keys(pays).filter(function(k){return pays[k]>1;}).length);
        var score=Math.min(100,Math.round(18+Math.log10(Math.max(10,total))*26)+(s.xiBudget?alchimie:0));
        ajouter(s,j,score);
        return nom+' — score Ligue des champions '+score+'/100 · valeur totale '+Math.round(total)+' M€'+(s.xiBudget?' · budget restant '+Math.round(s.xiBudgets[j])+' M€ · alchimie +'+alchimie:'')+'\n'+xi.map(function(x){return x.poste+': '+x.joueur.nom+' ('+x.joueur.valeur+' M€ · '+x.joueur.annee+', '+x.joueur.club+') · manqués: '+x.manques.map(function(m){return m.nom;}).join(', ');}).join('\n');});
      detail=lignes.join('\n\n')+'\n\nAnnée = repère du pack, pas promesse d’historique exact.';
    } else if (id === 'compose5-stats' || id === 'classement-aveugle') {
      s.joueurs.forEach(function (_, j) {
        var reps = s.reponses.filter(function (r) { return r.joueur === j; });
        var slots = new Array(ch.slots.length).fill(null), cout = 0;
        reps.forEach(function (r) { if (slots[r.action.slot] == null) slots[r.action.slot] = r.prompt.itemIndex;
          cout += r.prompt.cout || 0; });
        var pts = id === 'classement-aveugle'
          ? scoreClassement(ch.items, slots.map(function (idx) { return ch.items[idx] && ch.items[idx].id; }))
          : scoreAssignation(ch.items, slots);
        
        ajouter(s, j, pts); });
      detail = ch.items.map(function (e) { return e.label + ' ' + e.forceJeu; }).join(' · ');
    } else if (id === 'meilleur-five-dates') {
      var vrai = ch.items.slice().sort(function (a, b) { return a.date - b.date; }).map(function (e) { return e.id; });
      s.reponses.forEach(function (r) { var pts = 0;
        r.action.selection.forEach(function (x, i) { if (vrai[i] === x) pts += 25; }); ajouter(s, r.joueur, pts); });
      detail = ch.items.map(function (e) { return e.label + ' ' + e.date; }).join(' · ');
    } else if (id === 'five-mystere-autre') {
      var parId = {}; s.deck.entites.forEach(function (e) { parId[e.id] = e; });
      s.reponses.forEach(function (r) { var e = parId[r.action.choix];
        if (e) { ajouter(s, r.prompt.cible, e.forceJeu); ajouter(s, r.joueur, Math.max(0, 60 - e.forceJeu)); } });
      detail = 'Les cadeaux sont révélés dans l’historique de la manche.';
    } else if (id === 'bracket-debat') {
      var champ = ch.bracket[ch.bracket.length - 1][0];
      s.joueurs.forEach(function (_, j) { ajouter(s, j, 20); });
      detail = 'Champion du vote du groupe : ' + champ.label + ' (débat, pas un fait).';
    } else if (id === 'pourcentage-ressemblance') {
      var best = Math.min.apply(null, s.reponses.map(function (r) { return Math.abs(r.action.valeur - ch.valeur); }));
      s.reponses.forEach(function (r) { ajouter(s, r.joueur,
        Math.max(0, 100 - Math.abs(r.action.valeur - ch.valeur)) + (Math.abs(r.action.valeur - ch.valeur) === best ? 25 : 0)); });
      detail = 'Ressemblance calculée : ' + ch.valeur + ' % de tags communs vérifiés.';
    } else if (id === 'plus-titres-risque') {
      var gains = scoreRisque(ch.numerique.valeur, s.reponses.map(function (r) {
        return { joueur: r.joueur, estimation: Number(r.action.valeur), mise: Number(r.action.mise) }; }));
      Object.keys(gains).forEach(function (j) { s.banque[j] += gains[j]; ajouter(s, j, gains[j]); });
      detail = 'Valeur vérifiée : ' + ch.numerique.valeur + ' ' + ch.numerique.unite + '.';
    } else if (id === 'valeur-clubs' || id === 'mercato') {
      s.reponses.forEach(function (r) {
        if (id === 'mercato') { var m = scoreMercato(ch.pool, r.action.selection, ch.budget); ajouter(s, r.joueur, m.ok ? m.score : 0); }
        else { var sel = ch.pool.filter(function (e) { return r.action.selection.indexOf(e.id) >= 0; });
          var somme = sel.reduce(function (x, e) { return x + e.valeurJeu; }, 0);
          var groupes = new Set(sel.map(function (e) { return e.tags[0]; })).size;
          ajouter(s, r.joueur, somme <= ch.cible && groupes === 5 ? Math.max(0, 200 - (ch.cible - somme)) : 0); } });
      detail = id === 'mercato' ? 'Simulation : force de jeu + synergie de groupe.' : 'Cible : ' + ch.cible + ' M€ de jeu.';
    } else if (id === 'equipe-lettre' || id === 'pas-meme') {
      var compte = {};
      var listes = s.reponses.map(function (r) {
        var noms = id === 'equipe-lettre' ? String(r.action.texte).split(',').map(function (x) { return x.trim(); }).filter(Boolean)
          : [String(r.action.texte).trim()];
        noms.forEach(function (n) { compte[norm(n)] = (compte[norm(n)] || 0) + 1; });
        return { joueur: r.joueur, noms: noms }; });
      listes.forEach(function (l) { var pts = 0;
        l.noms.slice(0, 5).forEach(function (n) {
          var valide = s.deck.entites.some(function (e) { return norm(e.label) === norm(n); });
          var lettreOk = id !== 'equipe-lettre' || norm(n)[0] === norm(ch.lettre)[0];
          if (valide && lettreOk && compte[norm(n)] === 1) pts += 25; });
        ajouter(s, l.joueur, pts); });
      detail = id === 'equipe-lettre' ? 'Lettre : ' + ch.lettre : 'Doublons = zéro.';
    } else if (id === 'audio-off' || id === 'tirs-buts') {
      s.reponses.forEach(function (r) {
        var q = id === 'tirs-buts' ? ch.questions[r.prompt.questionIndex] : ch.question;
        if (r.action.choix === q.reponse) ajouter(s, r.joueur, id === 'tirs-buts' ? 100 : 100); });
      detail = id === 'tirs-buts' ? 'Buts = bonnes réponses.' : 'Bonne réponse : ' + ch.question.reponse + '.';
    } else if (id === 'connexions') {
      s.reponses.forEach(function (r) { var bons = r.action.selection.filter(function (x) {
        return ch.cibleIds.indexOf(x) >= 0; }).length;
        var penalite = (r.action.indices || 0) >= 2 ? 50 : (r.action.indices || 0) === 1 ? 20 : 0;
        ajouter(s, r.joueur, Math.max(0, bons * 30 + (bons === 4 ? 40 : 0) - penalite)); });
      var nomsCibles = ch.items.filter(function (e) { return ch.cibleIds.indexOf(e.id) >= 0; })
        .map(function (e) { return e.label; }).join(' · ');
      detail = '🔗 ' + ch.groupe + '\n' + nomsCibles;
    } else if (id === 'imposteur-dessin') {
      var votes = s.reponses.filter(function (r) { return r.prompt.kind === 'vote'; });
      var contre = votes.filter(function (r) { return Number(r.action.choix) === ch.imposteur; }).length;
      votes.forEach(function (r) { if (Number(r.action.choix) === ch.imposteur) ajouter(s, r.joueur, 100); });
      if (contre <= s.joueurs.length / 2) ajouter(s, ch.imposteur, 150);
      detail = 'Imposteur : ' + s.joueurs[ch.imposteur] + ' · nom secret : ' + ch.secret.label + '.';
    }
    s.historique.push({ manche: s.manche, detail: detail, scores: s.scores.slice() });
    s.phase = 'reveal'; s.prompt = null; s.dernierDetail = detail;
    if (s.manche >= s.manches || id === 'xi-aveugle' || id === 'bracket-debat') s.fini = true;
    return s;
  }
  function mancheSuivante(s) {
    if (s.fini) { s.phase = 'final'; return s; }
    return nouvelleManche(s);
  }
  function classement(s) {
    return s.joueurs.map(function (n, i) { return { pseudo: n, score: s.scores[i], banque: s.banque[i] }; })
      .sort(function (a, b) { return b.score - a.score; })
      .map(function (x, i) { x.rang = i + 1; return x; });
  }
  function actionAuto(s) { /* aide tests/démo, jamais utilisée pour tricher en partie */
    var p = s.prompt; if (!p) return null;
    if (p.kind === 'bid') return { bid: Math.min(p.budget, 10 + p.joueur * 5) };
    if (p.kind === 'assign') return { slot: p.itemIndex % p.slots.length };
    if (p.kind === 'choice' || p.kind === 'vote' || p.kind === 'gift') return { choix: p.items[0].id };
    if (p.kind === 'numeric') return { valeur: 50 };
    if (p.kind === 'risk') return { valeur: 50, mise: 50 };
    if (p.kind === 'select' || p.kind === 'pick' || p.kind === 'order')
      return { selection: p.items.slice(0, p.taille || p.items.length).map(function (e) { return e.id; }) };
    if (p.kind === 'letter') return { texte: s.deck.entites.filter(function (e) {
      return norm(e.label)[0] === norm(s.challenge.lettre)[0]; }).slice(0, 5).map(function (e) { return e.label; }).join(', ') || '—' };
    if (p.kind === 'draw') return { texte: 'indice dessiné' };
    if (p.kind === 'text') return { texte: s.deck.entites[p.joueur].label };
    return {};
  }

  /* ---------- interface soirée ---------- */
  var ui = { feuille: null, session: null, format: null, univers: 'football', mode: 'local',
    selection: [], ordre: [], timer: null, online: null, onlineMe: null,
    pollEnCours: false, pollEchecs: 0, pollProchain: 0, pollErreur: '',
    onlineEnvoi: false, onlineGen: 0, composeSilence: null,
    composeForcerCle: null, duelSilence: null, duelForcerCle: null,
    duelEnvoi: false, onlineSelection: null, onlineSelectionCle: null };
  function feuille() {
    if (!ui.feuille) { ui.feuille = document.createElement('section');
      ui.feuille.className = 'feuille feuille-large'; ui.feuille.id = 'feuille-soiree';
      ui.feuille.setAttribute('aria-label', 'Mode Soirée');
      document.body.appendChild(ui.feuille); }
    return ui.feuille;
  }
  function montrer(html) { var f = feuille(); f.innerHTML = html; f.classList.add('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.add('ouvert');
    f.scrollTop = 0; return f; }
  function arreterPollOnline() {
    if (ui.timer) clearInterval(ui.timer);
    ui.timer = null; ui.pollEchecs = 0; ui.pollProchain = 0; ui.onlineGen++;
  }
  function fermer() { arreterPollOnline();
    if (ui.feuille) ui.feuille.classList.remove('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.remove('ouvert'); }
  if (typeof document !== 'undefined' && !global.__emovieSoireeFermeture) {
    global.__emovieSoireeFermeture = function (e) {
      var id = e && e.detail && (e.detail.id || e.detail.feuille);
      if (!id || id === 'feuille-soiree') arreterPollOnline();
    };
    document.addEventListener('emovie:feuille-fermee',
      global.__emovieSoireeFermeture);
  }
  function joueursLocaux() { try { return JSON.parse(global.localStorage.getItem('qiduel-joueurs-locaux') || '[]'); } catch (e) { return []; } }
  var packScriptsEnCours = {}, packScriptsEssais = {};
  function chargerPack(univers, suite) {
    /* onerror + anti-boucle : dédup en vol, 2 essais max par script,
       puis suite(false) — jamais de récursion infinie si le global
       attendu n'apparaît pas après chargement. */
    var charger = function (src, ok) {
      if (packScriptsEnCours[src]) { packScriptsEnCours[src].push(ok); return; }
      packScriptsEssais[src] = (packScriptsEssais[src] || 0) + 1;
      if (packScriptsEssais[src] > 2) { ok(false); return; }
      packScriptsEnCours[src] = [ok];
      var sc = document.createElement('script'); sc.src = src;
      var fini = false;
      var terminer = function (reussi) {
        if (fini) return; fini = true;
        var cbs = packScriptsEnCours[src] || [];
        packScriptsEnCours[src] = null;
        if (reussi) packScriptsEssais[src] = 0;
        cbs.forEach(function (cb) { cb(reussi); });
      };
      sc.onload = function () { terminer(true); };
      sc.onerror = function () {
        var cbs = packScriptsEnCours[src] || [];
        packScriptsEnCours[src] = null; fini = true;
        if (packScriptsEssais[src] < 2)
          charger(src, function (reussi) {
            cbs.forEach(function (cb) { cb(reussi); }); });
        else cbs.forEach(function (cb) { cb(false); });
      };
      document.body.appendChild(sc);
    };
    if (univers === 'football') {
      var suiteFoot = function () {
        if (!global.EMOVIE_VISUELS_DATA)
          return charger('visuels-data.js', function (ok) {
            if (ok && global.EMOVIE_VISUELS_DATA) suiteFoot(); else suite(false); });
        if (!global.EMOVIE_FOOT_PORTRAITS_V48)
          return charger('images-football-v48.js', function (ok) {
            if (ok && global.EMOVIE_FOOT_PORTRAITS_V48) suiteFoot(); else suite(false); });
        if (!global.EMOVIE_DATA_FOOT_EXTRA)
          return charger('data-foot-extra.js', function (ok) {
            if (ok && global.EMOVIE_DATA_FOOT_EXTRA) suiteFoot(); else suite(false); });
        suite(true); };
      if (global.QIDUEL_FOOT) return suiteFoot();
      return charger('football.js', function (ok) {
        if (ok && global.QIDUEL_FOOT) suiteFoot(); else suite(false); });
    }
    var cle = univers === 'anime' ? 'EMOVIE_DATA_ANIME' : 'EMOVIE_DATA_CINEMA';
    var cleImg = univers === 'anime' ? 'EMOVIE_ANIME_IMAGES_V48' : 'EMOVIE_IMAGES_CINEMA_V48';
    var suiteImg = function () {
      if (!global[cleImg]) return charger(
        univers === 'anime' ? 'images-anime-v48.js' : 'images-cinema-v48.js',
        function (ok) {
          if (ok && global[cleImg]) suite(true); else suite(!!global[cle]); });
      suite(true); };
    if (global[cle]) return suiteImg();
    charger(univers === 'anime' ? 'data-anime.js' : 'data-cinema.js',
      function (ok) { if (ok && global[cle]) suiteImg(); else suite(false); });
  }
  function ouvrir() {
    var f = montrer('<div class="soiree-hero"><span class="pastille soiree-pastille">ENTRE AMIS</span>' +
      '<h2>🎉 La soirée</h2><p>Un téléphone, des duels, des revanches.</p>' +
      '<div class="soiree-hero-badges"><span>📱 Même téléphone</span><span>🌐 En ligne</span><span>⚽ ★ 🎬</span></div></div>' +
      (salonOnlineSauve() ? '<button class="btn btn-creer" type="button" id="soiree-reprendre-salon">↩ Reprendre mon salon en ligne (' +
        esc(salonOnlineSauve().code || '') + ')</button>' : '') +
      '<div class="soiree-univers" role="tablist" aria-label="Univers de la soirée">' +
      [['football', '⚽', 'Le stade', 'FOOTBALL'], ['anime', '★', 'L’arène shōnen', 'ANIME'], ['cinema', '🎬', 'La salle obscure', 'CINÉMA']].map(function (u) {
        return '<button type="button" class="soiree-univ soiree-univ-' + u[0] + (ui.univers === u[0] ? ' actif' : '') +
          '" data-soiree-univers="' + u[0] + '" role="tab" aria-selected="' + (ui.univers === u[0]) + '">' +
          '<span class="soiree-univ-ic" aria-hidden="true">' + u[1] + '</span><b>' + u[2] + '</b><small>' + u[3] + '</small></button>'; }).join('') + '</div>' +
      '<div id="soiree-formats"></div>' +
      '<button class="fermer" type="button" id="soiree-fermer">Fermer</button>');
    f.querySelector('#soiree-fermer').onclick = fermer;
    var reprendre = f.querySelector('#soiree-reprendre-salon');
    if (reprendre) reprendre.onclick = function () {
      var sauve = salonOnlineSauve(); if (sauve) ouvrirSalonOnline(sauve); };
    f.querySelectorAll('[data-soiree-univers]').forEach(function (b) {
      b.onclick = function () { ui.univers = b.dataset.soireeUnivers; ouvrir(); }; });
    var zone = f.querySelector('#soiree-formats');
    zone.innerHTML = FORMATS.filter(function (fmt) {
      return !fmt.masque && fmt.univers.indexOf(ui.univers) >= 0; }).map(function (fmt) {
      var dispo = fmt.univers.indexOf(ui.univers) >= 0;
      return '<article class="c300-carte soiree-jeu soiree-jeu-' + ui.univers + (dispo ? '' : ' c300-indispo') +
        (fmt.mission3 ? ' m3-carte m3-theme-' + fmt.mission3.theme : '') + '">' +
        '<div class="soiree-jeu-tete"><span class="soiree-jeu-ic" aria-hidden="true">' + fmt.icone + '</span>' +
        '<span class="c300-badges">' +
        (fmt.priorite === 1 ? '<span class="c300-badge soiree-badge-star" title="Prioritaire">⭐</span>' : '') +
        '<span class="c300-badge c300-ok" title="Local">📱</span>' +
        (onlineDispo(fmt, ui.univers)
          ? '<span class="c300-badge c300-online-badge" title="En ligne">🌐</span>'
          : '<span class="c300-badge c300-masque">Local seul</span>') +
        '</span></div>' +
        '<h3>' + esc(fmt.nom) + '</h3><p class="soiree-jeu-desc">' + esc(texteJoueur(fmt.regle)) + '</p>' +
        '<p class="soiree-jeu-meta"><span>👥 ' + fmt.min + '–' + fmt.max + '</span><span>⏱ ' + fmt.duree + '</span></p>' +
        '<button class="btn btn-local soiree-jeu-btn" type="button" data-soiree-format="' + fmt.id + '">Jouer →</button></article>';
    }).join('');
    zone.querySelectorAll('[data-soiree-format]').forEach(function (b) {
      b.onclick = function () { ui.format = b.dataset.soireeFormat; ecranLobby(); }; });
  }
  function ecranLobby() {
    var fmt = PAR_FORMAT[ui.format];
    if (fmt.compose) return ecranLobbyCompose(fmt);
    if (fmt.objectif) return ecranLobbyObjectif(fmt);
    if (fmt.parfait) return ecranLobbyParfait(fmt);
    if (fmt.zero) return ecranLobbyZero(fmt);
    if (fmt.duel === 'xi') return ecranLobbyXI(fmt);
    if (fmt.loto) return ecranLobbyLoto(fmt);
    if (fmt.mission3) return ecranLobbyMission3(fmt);
    var noms = joueursLocaux();
    while (noms.length < Math.max(2, fmt.min)) noms.push('Joueur ' + (noms.length + 1));
    var f = montrer('<p class="c300-meta">' + esc(ui.univers) + ' · ' + fmt.duree + '</p>' +
      '<h2>' + fmt.icone + ' ' + esc(fmt.nom) + '</h2><p>' + esc(texteJoueur(fmt.regle)) + '</p>' +
      '<label>Mode<select class="rech-input" id="soiree-mode">' +
      '<option value="local">📱 Pass-and-play, un téléphone</option>' +
      '<option value="online"' + (onlineDispo(fmt, ui.univers) ? '' : ' disabled') +
      '>🌐 Salon en ligne, chacun son téléphone</option></select></label>' +
      (onlineDispo(fmt, ui.univers)
        ? '<p class="c300-meta">🌐 En ligne disponible pour cet univers.</p>'
        : '<p class="c300-meta">📱 Local seulement ici : ' +
          (fmt.id === 'audio-off' ? 'aucune source audio pour le salon en ligne.'
            : 'le salon en ligne de ce format vit dans un autre univers.') + '</p>') +
      '<div id="soiree-joueurs">' + noms.slice(0, Math.min(8, fmt.max)).map(function (n, i) {
        return '<label>Joueur ' + (i + 1) + '<input class="rech-input soiree-nom" maxlength="20" value="' + esc(n) + '"></label>'; }).join('') + '</div>' +
      '<button class="suggestion" type="button" id="soiree-ajouter">＋ Ajouter un joueur</button>' +
      '<label>Manches courtes<select class="rech-input" id="soiree-manches">' +
      '<option value="1">1 manche éclair</option><option value="3" selected>3 manches</option>' +
      '<option value="5">5 manches</option></select></label>' +
      '<p class="c300-erreur" id="soiree-erreur" role="alert"></p>' +
      '<button class="btn btn-creer" type="button" id="soiree-lancer">Lancer</button> ' +
      '<button class="suggestion" type="button" id="soiree-retour">Retour</button>');
    f.querySelector('#soiree-retour').onclick = ouvrir;
    f.querySelector('#soiree-ajouter').onclick = function () {
      var zone = f.querySelector('#soiree-joueurs');
      if (zone.children.length >= fmt.max) return;
      var l = document.createElement('label');
      l.innerHTML = 'Joueur ' + (zone.children.length + 1) +
        '<input class="rech-input soiree-nom" maxlength="20" value="Joueur ' + (zone.children.length + 1) + '">';
      zone.appendChild(l); };
    f.querySelector('#soiree-lancer').onclick = function () {
      var joueurs = Array.prototype.map.call(f.querySelectorAll('.soiree-nom'), function (i) { return i.value.trim(); }).filter(Boolean);
      ui.mode = f.querySelector('#soiree-mode').value;
      var manches = Number(f.querySelector('#soiree-manches').value);
      if (ui.mode === 'online') return ecranOnline(joueurs[0] || 'Joueur 1', manches);
      chargerPack(ui.univers, function () {
        try { var deck = construireDeck(ui.univers);
          ui.session = creerSession({ format: ui.format, univers: ui.univers, joueurs: joueurs,
            deck: deck, manches: manches });
          try { global.localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(joueurs)); } catch (e) {}
          ecranPartie();
        } catch (e) { f.querySelector('#soiree-erreur').textContent = '⚠️ ' + e.message; }
      });
    };
  }
  /* ---------- Compose ton Five / Trio : réglages + partie ---------- */
  function composeApi() { return global.EMOVIE_COMPOSE; }
  function htmlGuideCompose(taille, pool, univers) {
    var C = composeApi(), g = C.guide(taille, univers);
    var cartes = g.modes.map(function (m) {
      return '<article class="compose-regle-carte"><h4><span aria-hidden="true">' + m.icone +
        '</span> ' + esc(m.nom) + '</h4>' +
        m.lignes.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') +
        '<p class="compose-regle-exemple">' + esc(m.exemple) + '</p></article>';
    }).join('');
    var ex = pool ? C.exemples(pool, univers).map(function (e) {
      return '<article class="compose-regle-carte exemple"><h4>' + esc(e.titre) + '</h4><p>' +
        e.joueurs.slice(0, 3).map(function (j) { return esc(j.label); }).join(' · ') +
        '…</p><p class="compose-regle-exemple">' + esc(e.faille) + '</p></article>';
    }).join('') : '';
    return '<details class="compose-guide"><summary>📖 Règles en 30 secondes</summary>' +
      '<div class="compose-regle-flux" aria-label="Déroulement"><span>1 · Choisis</span><b>→</b>' +
      '<span>2 · Compose</span><b>→</b><span>3 · Verdict</span></div>' +
      '<div class="compose-regles-cartes">' + cartes + ex + '</div></details>';
  }
  var atlasUrlCache = null;
  function htmlVisuelCompose(e, grand) {
    var initiales = String(e.label || '?').split(/\s+/).map(function (x) { return x[0]; })
      .join('').slice(0, 2).toUpperCase();
    var pack = ui.univers === 'anime' ? global.EMOVIE_DATA_ANIME
      : ui.univers === 'cinema' ? global.EMOVIE_DATA_CINEMA : null;
    if (e.imageSrc)
      return '<span class="compose-visuel' + (grand ? ' grand' : '') + '"><img src="' +
        e.imageSrc + '" alt="' + esc(e.label) + '" loading="lazy"></span>';
    if (e.imageV48 && global.EMOVIE_FOOT_PORTRAITS_V48) {
      var at = global.EMOVIE_FOOT_PORTRAITS_V48.atlases[e.imageV48[0]];
      if (at) { var cx = e.imageV48[1] % at.cols, cy = Math.floor(e.imageV48[1] / at.cols);
        return '<span class="compose-visuel atlas' + (grand ? ' grand' : '') +
          '" style="background-image:url(' + at.src + ');background-size:' + (at.cols * 100) +
          '% ' + (at.rows * 100) + '%;background-position:' + (cx * 100 / (at.cols - 1)) + '% ' +
          (at.rows > 1 ? cy * 100 / (at.rows - 1) : 0) + '%" role="img" aria-label="' +
          esc(e.label) + '"></span>'; } }
    if (e.image && pack && pack.images && pack.images[e.image] && ui.univers !== 'anime')
      return '<span class="compose-visuel' + (grand ? ' grand' : '') + '"><img src="' +
        pack.images[e.image] + '" alt=""></span>';
    if (e.imageAtlas != null && global.EMOVIE_VISUELS_DATA) {
      if (!atlasUrlCache) atlasUrlCache = 'data:image/webp;base64,' +
        global.EMOVIE_VISUELS_DATA.portraitsAtlas;
      var cols = 16, x = e.imageAtlas % cols, y = Math.floor(e.imageAtlas / cols);
      return '<span class="compose-visuel atlas' + (grand ? ' grand' : '') +
        '" style="background-image:url(' + atlasUrlCache + ');background-size:' +
        (cols * 100) + '% auto;background-position:' + (x * 100 / (cols - 1)) + '% ' +
        (y * 100 / 8) + '%" role="img" aria-label="' + esc(e.label) + '"></span>';
    }
    return '<span class="compose-visuel fallback' + (grand ? ' grand' : '') +
      '" aria-hidden="true"><b>' + esc(initiales) + '</b></span>';
  }
  function animationsReduites() {
    try { return global.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      global.localStorage.getItem('qiduel-anim-reduites') === 'oui'; } catch (e) { return false; }
  }
  function htmlBudgetsCompose(s) {
    var C = composeApi(), cfg = s.config;
    if (cfg.mode !== 'encheres') return '';
    var prev = ui.animPrev && ui.animPrev.depenses;
    return '<div class="compose-budgets">' + cfg.joueurs.map(function (nom, j) {
      var baisse = prev && s.depenses[j] > prev[j];
      return '<span class="joueur-' + j + (baisse ? ' budget-baisse' : '') + '"><b>' + esc(nom) + '</b><strong>' +
        (cfg.budget - C.coutComposition(s, j)) + ' M€</strong><small>restant / ' +
        cfg.budget + ' M€ · 🃏 ' + ((s.jokersEnchere || [])[j] || 0) +
        (baisse ? ' · −' + (s.depenses[j] - prev[j]) : '') + '</small></span>'; }).join('') + '</div>';
  }
  function compterPrix(el, de, a) {
    if (!el) return;
    if (animationsReduites() || de == null || de === a) { el.textContent = a; return; }
    var debut = null;
    function pas(t) {
      if (!debut) debut = t;
      var k = Math.min(1, (t - debut) / 450);
      el.textContent = Math.round(de + (a - de) * k);
      if (k < 1 && el.isConnected) requestAnimationFrame(pas);
    }
    requestAnimationFrame(pas);
  }
  function ecranLobbyCompose(fmt) {
    var C = composeApi();
    if (!C) { montrer('<h2>' + esc(fmt.nom) + '</h2><p>Chargement…</p>'); return; }
    montrer('<h2>' + fmt.icone + ' ' + esc(fmt.nom) + '</h2><p>Chargement…</p>');
    chargerPack(ui.univers, function () {
      var pool;
      try { pool = C.construirePoolUnivers(ui.univers); }
      catch (e) { montrer('<h2>' + esc(fmt.nom) + '</h2><p role="alert">⚠️ ' + esc(e.message) + '</p>' +
        '<button class="suggestion" type="button" id="compose-retour">Retour</button>');
        document.querySelector('#compose-retour').onclick = ouvrir; return; }
      ui.composePool = pool;
      var noms = joueursLocaux(), ligues = C.liguesDisponibles(pool);
      var universNom = ui.univers === 'anime' ? '★ L’arène shōnen'
        : ui.univers === 'cinema' ? '🎬 La salle obscure' : '⚽ Le stade';
      var themes = C.THEMES_PAR_UNIVERS[ui.univers];
      var f = montrer(
        '<p class="c300-meta">' + universNom + ' · 📱 Même téléphone</p>' +
        '<h2 class="compose-titre">' + fmt.icone + ' ' + esc(fmt.nom) + '</h2>' +
        (ui.univers === 'football'
          ? htmlTerrainCompose([], {}, fmt.compose,
              '⚽ Ton ' + (fmt.compose === 3 ? 'Trio' : 'Five') +
              ' se remplit sur le terrain', false, null) : '') +
        '<div class="compose-modes" role="radiogroup" aria-label="Mode">' +
        '<button type="button" class="compose-mode actif" data-compose-mode="encheres">' +
        '<strong>🔨 Enchères visibles</strong><span>Un nom apparaît. Prix libre dès 0 M€, même négatif. On ne passe pas : surenchéris, accepte ou joker.</span></button>' +
        '<button type="button" class="compose-mode" data-compose-mode="choix-force">' +
        '<strong>⚔️ Choix forcé</strong><span>Un premier joueur, un mystère. Tu choisis, l’autre reçoit automatiquement celui qui reste.</span></button></div>' +
        '<div class="compose-noms">' +
        '<label>Joueur 1<input class="rech-input" id="compose-nom1" maxlength="20" value="' +
        esc(noms[0] || 'Joueur 1') + '"></label>' +
        '<label id="compose-nom2-zone">Joueur 2<input class="rech-input" id="compose-nom2" maxlength="20" value="' +
        esc(noms[1] || 'Joueur 2') + '"></label></div>' +
        '<label>Joueurs<select class="rech-input" id="compose-nb">' +
        '<option value="2" selected>2 joueurs</option><option value="1">1 joueur</option></select></label>' +
        '<label id="compose-force-zone" style="display:none">Premier joueur<select class="rech-input" id="compose-devoilement">' +
        '<option value="devoile" selected>Entièrement dévoilé : portrait, nom, infos</option>' +
        '<option value="indices">Indices courts seulement, sans nom ni portrait</option></select></label>' +
        '<label id="compose-budget-zone">Budget de chacun<select class="rech-input" id="compose-budget">' +
        '<option value="300">300 M€</option><option value="500" selected>500 M€</option>' +
        '<option value="800">800 M€</option></select></label>' +
        '<details class="compose-guide"><summary>Anciens modes et options</summary>' +
        '<label>Mode ancien<select class="rech-input" id="compose-ancien">' +
        '<option value="">Non, garder le mode choisi au-dessus</option>' +
        C.MODES.slice(2).map(function (m) { return '<option value="' + m.id + '">' + esc(m.nom) + '</option>'; }).join('') +
        '</select></label>' +
        '<label>Critère<select class="rech-input" id="compose-critere">' +
        C.CRITERES.map(function (c) { return '<option value="' + c.id + '"' +
          (c.id === 'niveau' ? ' selected' : '') + '>' + esc(c.nom) + '</option>'; }).join('') + '</select></label>' +
        '<label>Catégorie<select class="rech-input" id="compose-ligue"><option value="toutes">Tout le pool naturel</option>' +
        ligues.map(function (l) { return '<option value="' + esc(l) + '">' + esc(l) + '</option>'; }).join('') + '</select></label>' +
        (ui.univers === 'football'
          ? '<label>Époque<select class="rech-input" id="compose-epoque">' +
            '<option value="mixte" selected>Mixte : actifs + légendes</option>' +
            '<option value="actifs">Actifs</option><option value="legendes">Légendes</option></select></label>'
          : '<select id="compose-epoque" hidden><option value="actifs">actifs</option></select>') +
        '<label>Thème ancien<select class="rech-input" id="compose-theme">' +
        themes.map(function (t) { return '<option value="' + t.id + '">' + esc(t.nom) + '</option>'; }).join('') + '</select></label>' +
        '<label class="compose-check"><input type="checkbox" id="compose-defenseur"> Socle obligatoire</label>' +
        '<label class="compose-check"><input type="checkbox" id="compose-club"> Sans doublon de groupe</label>' +
        '<label class="compose-check"><input type="checkbox" id="compose-surenchere" checked> Ancienne surenchère</label>' +
        htmlGuideCompose(fmt.compose, pool, ui.univers) + '</details>' +
        '<p class="c300-erreur" id="compose-erreur" role="alert"></p>' +
        '<button class="btn btn-creer" type="button" id="compose-lancer">▶ Jouer</button>' +
        '<section class="compose-online"><h3>🌐 En ligne — 2 joueurs, chacun son téléphone</h3>' +
        '<p class="c300-meta" id="compose-on-reglages"></p>' +
        '<label>Ton pseudo<input class="rech-input" id="compose-on-pseudo" maxlength="20" value="' +
        esc(noms[0] || 'Joueur 1') + '"></label>' +
        '<button class="btn btn-creer" type="button" id="compose-on-creer">Créer un salon (code à partager)</button>' +
        '<label>Code d’un ami<input class="rech-input" id="compose-on-code" maxlength="6" style="text-transform:uppercase" autocomplete="off"></label>' +
        '<button class="btn btn-rejoindre" type="button" id="compose-on-rejoindre">Rejoindre par code</button>' +
        '<p class="c300-erreur" id="compose-on-erreur" role="alert"></p></section>' +
        '<button class="suggestion" type="button" id="compose-retour">Retour</button>');
      var modeChoisi = 'encheres';
      f.querySelectorAll('[data-compose-mode]').forEach(function (b) {
        b.onclick = function () { modeChoisi = b.dataset.composeMode;
          f.querySelectorAll('[data-compose-mode]').forEach(function (x) {
            x.classList.toggle('actif', x === b); });
          f.querySelector('#compose-budget-zone').style.display =
            modeChoisi === 'encheres' ? '' : 'none';
          f.querySelector('#compose-force-zone').style.display =
            modeChoisi === 'choix-force' ? '' : 'none';
          majReglagesOnline(); }; });
      f.querySelector('#compose-nb').onchange = function () {
        f.querySelector('#compose-nom2-zone').style.display =
          this.value === '2' ? '' : 'none'; };
      f.querySelector('#compose-retour').onclick = ouvrir;
      f.querySelector('#compose-lancer').onclick = function () {
        var nb = Number(f.querySelector('#compose-nb').value);
        var joueurs = [f.querySelector('#compose-nom1').value.trim() || 'Joueur 1'];
        if (nb === 2) joueurs.push(f.querySelector('#compose-nom2').value.trim() || 'Joueur 2');
        var ancien = f.querySelector('#compose-ancien').value;
        try {
          ui.compose = C.creerPartie({ taille: fmt.compose, joueurs: joueurs, pool: pool,
            univers: ui.univers, mode: ancien || modeChoisi,
            budgetTotal: Number(f.querySelector('#compose-budget').value),
            devoilementForce: f.querySelector('#compose-devoilement').value,
            critere: f.querySelector('#compose-critere').value,
            ligue: f.querySelector('#compose-ligue').value,
            epoque: f.querySelector('#compose-epoque').value,
            theme: f.querySelector('#compose-theme').value,
            defenseurMin: ancien ? f.querySelector('#compose-defenseur').checked : false,
            pasDoublonClub: ancien ? f.querySelector('#compose-club').checked : false,
            surenchere: f.querySelector('#compose-surenchere').checked });
          ui.composeFmt = fmt;
          try { global.localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(joueurs)); } catch (e) {}
          ecranCompose();
        } catch (e) { f.querySelector('#compose-erreur').textContent = '⚠️ ' + e.message; }
      };
      /* Section online : réglages courants repris tels quels (univers,
         format, mode enchères/choix forcé, dévoilement, budget). */
      function configCouranteOnline() {
        return configComposeOnline(fmt, modeChoisi,
          f.querySelector('#compose-devoilement').value,
          f.querySelector('#compose-budget').value, ui.univers);
      }
      function majReglagesOnline() {
        var cfg = configCouranteOnline(), z = f.querySelector('#compose-on-reglages');
        if (z) z.textContent = 'Réglages du salon : ' + fmt.nom + ' · ' + universNom + ' · ' +
          (cfg.mode === 'choix-force'
            ? 'Choix forcé, premier ' + (cfg.devoilement === 'indices' ? 'en indices seulement' : 'entièrement dévoilé')
            : 'Enchères visibles, budget ' + cfg.budget + ' chacun') +
          '. L’hôte pourra encore les changer dans le salon avant le lancement.';
      }
      majReglagesOnline();
      f.querySelector('#compose-devoilement').onchange = majReglagesOnline;
      f.querySelector('#compose-budget').onchange = majReglagesOnline;
      function erreurOnlineCompose(e) {
        f.querySelector('#compose-on-erreur').textContent = '⚠️ ' + erreurRpcCompose(e);
      }
      f.querySelector('#compose-on-creer').onclick = function () {
        if (ui.onlineEnvoi) return;
        var p = f.querySelector('#compose-on-pseudo').value.trim();
        if (!p) return erreurOnlineCompose(new Error('Pseudo requis'));
        if (f.querySelector('#compose-ancien').value)
          return erreurOnlineCompose(new Error(
            'En ligne : enchères visibles ou choix forcé seulement. Retire l’ancien mode ci-dessus.'));
        var cfg = configCouranteOnline();
        ui.onlineEnvoi = true;
        verrouiller(f, authOnline().then(function (sess) { ui.onlineMe = sess.user && sess.user.id;
          return rpc('qiduel_create_room', { p_pseudo: p, p_game_id: 'soiree',
            p_visibility: 'prive', p_players_min: 2, p_players_max: 2,
            p_teams_mode: 'individuel', p_variant: fmt.serverId + '|' + ui.univers,
            p_round_seconds: 30, p_difficulty: 2 }); })
          .then(function (r) {
            ui.online = { roomId: r.room_id || r.id, code: r.code, manches: 1,
              hote: true, compose: true, config: cfg };
            sauverSalonOnline();
            return rpc('emovie_compose_configurer',
              { p_room: ui.online.roomId, p_config: cfg })
              .catch(function (e) { ui.online.erreurInitiale = erreurRpcCompose(e); });
          })
          .then(function () { ecranSalonComposeOnline(); }))
          .catch(erreurOnlineCompose)
          .finally(function () { ui.onlineEnvoi = false; });
      };
      f.querySelector('#compose-on-rejoindre').onclick = function () {
        if (ui.onlineEnvoi) return;
        var p = f.querySelector('#compose-on-pseudo').value.trim();
        var c = f.querySelector('#compose-on-code').value.trim().toUpperCase();
        if (!p) return erreurOnlineCompose(new Error('Pseudo requis'));
        if (!c) return erreurOnlineCompose(new Error('Code du salon requis'));
        ui.onlineEnvoi = true;
        verrouiller(f, authOnline().then(function (sess) { ui.onlineMe = sess.user && sess.user.id;
          return rpc('qiduel_join_room', { p_code: c, p_pseudo: p }); })
          .then(function (r) {
            ui.online = { roomId: r.room_id || r.id, code: r.code || c, manches: 1,
              hote: false, compose: true, config: null };
            sauverSalonOnline(); ecranSalonComposeOnline();
          })).catch(erreurOnlineCompose)
          .finally(function () { ui.onlineEnvoi = false; });
      };
    });
  }
  function htmlCompositionsCompose(s) {
    var C = composeApi(), cfg = s.config;
    if (cfg.univers === 'football') {
      var dernier = null;
      Object.keys(s.prixPayes || {}).forEach(function (id) { dernier = id; });
      return '<div class="xi-terrains-duo compose-terrains">' +
        cfg.joueurs.map(function (nom, j) {
          return htmlTerrainCompose(C.composition(s, j), s.prixPayes, cfg.taille,
            '⚽ ' + nom, cfg.joueurs.length > 1, dernier);
        }).join('') + '</div>';
    }
    return '<div class="compose-recap compact">' + cfg.joueurs.map(function (nom, j) {
      var comp = C.composition(s, j);
      var slots = comp.map(function (e) {
        return '<li>' + htmlVisuelCompose(e, false) + '<span><b>' + esc(e.label) + '</b>' +
          (s.prixPayes[e.id] != null ? '<small>' + (s.prixPayes[e.id] < 0 ? 'reçu ' + (-s.prixPayes[e.id]) : 'payé ' + s.prixPayes[e.id]) + ' M€</small>' : '') + '</span></li>';
      }).join('');
      for (var i = comp.length; i < cfg.taille; i++)
        slots += '<li class="compose-vide"><span class="compose-visuel fallback"><b>·</b></span><span>Place libre</span></li>';
      return '<article class="compose-carte"><h3>' + esc(nom) + ' <small>' +
        comp.length + '/' + cfg.taille + '</small></h3><ol>' + slots + '</ol></article>';
    }).join('') + '</div>';
  }
  function htmlGrilleCompose(s) {
    var cfg = s.config;
    var troisiemeNom = cfg.mode === 'theme' ? 'Thème-prime'
      : (cfg.mode === 'budget' || cfg.surenchere) ? 'Budget tenu'
      : cfg.mode === 'joker' ? 'Autour du joker' : 'Diversité';
    return '<div class="compose-grille"><h3>Grille sans complaisance, 3 critères /10</h3>' +
      cfg.joueurs.map(function (nom, j) { var n = s.notes[j];
        return '<article class="compose-carte"><h4>' + esc(nom) + ' — ' + n.total + '/30</h4>' +
          '<p>Cohérence tactique : <b>' + n.coherence + '/10</b><br>' +
          'Niveau brut (valeurs de jeu) : <b>' + n.niveau + '/10</b><br>' +
          troisiemeNom + ' : <b>' + n.troisieme + '/10</b></p></article>'; }).join('') + '</div>';
  }
  /* Verdict Compose : 2 tableaux changeables (onglets Gagnant/Perdant),
     un seul terrain pleine largeur à la fois + liste noms/prix lisible.
     Fini les deux terrains minuscules empilés. */
  function htmlListeVerdictCompose(entites, prixPayes) {
    return '<ol class="verdict-liste">' + (entites || []).map(function (e) {
      var prix = prixPayes && prixPayes[e.id];
      return '<li>' + htmlVisuelCompose(e, false) + '<span><b>' + esc(e.label) +
        '</b><small>' + esc(e.posteLabel || e.club || '') + '</small></span>' +
        (prix != null ? '<strong class="' + (prix < 0 ? 'recu' : '') + '">' +
          (prix < 0 ? 'reçu +' + (-prix) : 'payé ' + prix) + ' M€</strong>' : '') +
        '</li>'; }).join('') + '</ol>';
  }
  function htmlOngletsVerdictCompose(panneaux) {
    if (panneaux.length < 2) return panneaux.map(function (x) { return x.html; }).join('');
    return '<div class="verdict-onglets"><div class="verdict-onglets-barre" role="tablist">' +
      panneaux.map(function (x, i) {
        return '<button type="button" role="tab" data-verdict-onglet="' + i +
          '" aria-selected="' + (i === 0) + '" class="' + (i === 0 ? 'actif' : '') +
          '">' + esc(x.titre) + '</button>'; }).join('') + '</div>' +
      panneaux.map(function (x, i) {
        return '<section class="verdict-panneau" data-verdict-panneau="' + i + '"' +
          (i === 0 ? '' : ' hidden') + '>' + x.html + '</section>'; }).join('') +
      '</div>';
  }

  /* Styles du verdict injectés par le JS : même si un ancien
     styles.css traîne dans le cache du téléphone, les onglets et la
     liste restent propres (bug v65 vu par Dawells). */
  function assurerStylesVerdictCompose() {
    if (document.getElementById('emovie-verdict-compose-css')) return;
    var st = document.createElement('style');
    st.id = 'emovie-verdict-compose-css';
    st.textContent =
      '.verdict-onglets{margin:14px 0}' +
      '.verdict-onglets-barre{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px}' +
      '.verdict-onglets-barre button{min-height:52px;padding:8px 6px;border-radius:16px;cursor:pointer;' +
      'border:2px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#FFF7ED;' +
      'font-weight:900;font-size:.95rem;line-height:1.25;overflow-wrap:anywhere}' +
      '.verdict-onglets-barre button.actif{border-color:#ffd94d;background:rgba(255,217,77,.16);' +
      'box-shadow:0 0 0 2px rgba(255,217,77,.25)}' +
      '.verdict-panneau .xi-terrain-zone{max-width:100%;margin:0 auto}' +
      '.verdict-panneau .terrain-3 .xi-joueur .compose-visuel,' +
      '.verdict-panneau .terrain-5 .xi-joueur .compose-visuel{width:64px;height:64px}' +
      '.verdict-panneau .xi-joueur{width:31%}' +
      '.verdict-panneau .xi-joueur b{font-size:.85rem;padding:2px 8px}' +
      '.verdict-panneau .xi-joueur small{font-size:.78rem;padding:2px 8px}' +
      '.verdict-liste{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:8px}' +
      '.verdict-liste li{display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:16px;' +
      'border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);text-align:left}' +
      '.verdict-liste .compose-visuel{width:52px;height:52px;border-radius:50%;overflow:hidden;flex:0 0 auto}' +
      '.verdict-liste li span{flex:1;min-width:0;display:flex;flex-direction:column}' +
      '.verdict-liste li b{font-size:1rem;overflow-wrap:anywhere}' +
      '.verdict-liste li small{opacity:.75}' +
      '.verdict-liste li strong{color:#ffd94d;white-space:nowrap}' +
      '.verdict-liste li strong.recu{color:#2ee66b}' +
      '@media(max-width:380px){.verdict-panneau .terrain-3 .xi-joueur .compose-visuel,' +
      '.verdict-panneau .terrain-5 .xi-joueur .compose-visuel{width:54px;height:54px}' +
      '.verdict-onglets-barre button{font-size:.88rem}}';
    document.head.appendChild(st);
  }
  function brancherOngletsVerdictCompose(f) {
    assurerStylesVerdictCompose();
    if (!f) return;
    f.querySelectorAll('[data-verdict-onglet]').forEach(function (b) {
      b.onclick = function () {
        var i = b.dataset.verdictOnglet, zone = b.closest('.verdict-onglets');
        zone.querySelectorAll('[data-verdict-onglet]').forEach(function (x) {
          x.classList.toggle('actif', x === b);
          x.setAttribute('aria-selected', x === b); });
        zone.querySelectorAll('[data-verdict-panneau]').forEach(function (x) {
          x.hidden = x.dataset.verdictPanneau !== i; });
      }; });
  }
  function htmlVerdictComposeLocal(s) {
    var C = composeApi(), cfg = s.config, g = s.verdict && s.verdict.gagnant;
    var ordre = cfg.joueurs.map(function (nom, j) { return j; })
      .sort(function (a, b) { return (b === g) - (a === g); });
    return htmlOngletsVerdictCompose(ordre.map(function (j) {
      var nom = cfg.joueurs[j], entites = C.composition(s, j);
      var role = cfg.joueurs.length < 2 ? '' : j === g ? '🏆 Gagnant · ' : 'Perdant · ';
      var corps = cfg.univers === 'football'
        ? htmlTerrainCompose(entites, s.prixPayes, cfg.taille,
            '⚽ ' + nom, false, null)
        : '';
      return { titre: role + nom + (s.notes && s.notes[j] ? ' · ' + s.notes[j].total + '/30' : ''),
        html: corps + htmlListeVerdictCompose(entites, s.prixPayes) };
    }));
  }
  function htmlVerdictComposeOnline(etat, cfg, joueurs, parId) {
    var g = indexJoueurCompose(etat.verdict && etat.verdict.gagnant, joueurs);
    var ordre = joueurs.slice().sort(function (a, b) {
      return (b.index === g) - (a.index === g); });
    var notes = etat.notes;
    if (notes && !Array.isArray(notes)) notes = [notes[0], notes[1]];
    return htmlOngletsVerdictCompose(ordre.map(function (j) {
      var ids = (etat.compositions || [])[j.index] || [];
      var entites = ids.map(function (id) { return entiteComposeOnline(id, parId); });
      var role = joueurs.length < 2 ? '' : j.index === g ? '🏆 Gagnant · ' : 'Perdant · ';
      var corps = (cfg.univers || ui.univers) === 'football'
        ? htmlTerrainCompose(entites, etat.prix_payes, cfg.taille,
            '⚽ ' + j.pseudo + (j.moi ? ' (toi)' : ''), false, null) : '';
      var n = notes && notes[j.index];
      return { titre: role + j.pseudo + (n ? ' · ' + n.total + '/30' : ''),
        html: corps + htmlListeVerdictCompose(entites, etat.prix_payes) };
    }));
  }
  function ecranCompose() {
    var C = composeApi(), s = ui.compose, fmt = ui.composeFmt, cfg = s.config;
    if (s.phase === 'enchere') {
      var c = s.enchere, e = C.parId(s, c.id);
      var negatif = c.prix != null && c.prix < 0;
      var minimum = c.prix == null ? C.prixMinEnchere(s, c.repondant)
        : negatif ? C.prixMinEnchere(s, c.repondant) : c.prix + 1;
      var maximum = negatif ? c.prix - 1 : C.prixMaxEnchere(s, c.repondant);
      var plein = s.compositions[c.repondant].length >= cfg.taille && !negatif && c.prix != null;
      var presets = c.prix == null ? [-25, -10, 0, 1, 2, 10, 25]
        : negatif ? [c.prix - 1, c.prix - 5, c.prix - 10, c.prix - 25]
        : [c.prix + 1, c.prix + 5, c.prix + 10, c.prix + 25];
      var prev = ui.animPrev || {};
      var nouvelleCarte = prev.id !== c.id;
      var prixMonte = prev.id === c.id && c.prix != null && prev.prix !== c.prix;
      var meneurChange = prixMonte && prev.meneur !== c.meneur;
      var fe = montrer(
        '<p class="c300-meta">' + esc(fmt.nom) + ' · 🔨 Enchères visibles</p>' +
        htmlBudgetsCompose(s) +
         '<article class="compose-hero' + (nouvelleCarte ? ' carte-entree' : '') + '">' + htmlVisuelCompose(e, true) +
        '<div><h2>' + esc(e.label) + '</h2><p>' + esc(e.posteLabel) + ' · ' + esc(e.club) + '</p></div></article>' +
        '<div class="compose-enchere-etat' + (meneurChange ? ' meneur-change joueur-' + c.meneur : '') +
        '"><span>Prix actuel<strong id="compose-prix-actuel" class="' +
        (prixMonte ? 'prix-monte' : '') + '">' +
        (c.prix == null ? '—' : c.prix + ' M€') + '</strong></span><span>' +
        (c.prix == null ? 'Aucune offre : à toi de fixer le prix' : 'Meneur : ' + esc(cfg.joueurs[c.meneur]) +
          (c.prix < 0 ? ' · offre ' + (-c.prix) + ' M€ à ' + esc(cfg.joueurs[c.repondant]) + ' pour le prendre' : '')) +
        '<strong>À ' + esc(cfg.joueurs[c.repondant]) + '</strong></span></div>' +
        (plein ? '' : '<div class="compose-paliers">' + presets.map(function (prix) {
          return '<button type="button" class="' + (prixMonte ? 'pulse-surenchere' : '') + '" data-compose-prix="' + prix + '"' +
            (prix < minimum || prix > maximum ? ' disabled' : '') + '>' +
            (prix < 0 ? '🤑 ' + prix + ' M€' : prix + ' M€') + '</button>'; }).join('') + '</div>' +
        '<div class="compose-libre"><input id="compose-prix-libre" type="number" step="1" min="' +
        minimum + '" max="' + maximum + '" value="' + (c.prix == null ? 0 : negatif ? c.prix - 10 : minimum) + '" aria-label="Prix libre en millions">' +
        '<button class="btn btn-creer" type="button" id="compose-proposer">' +
        (c.prix == null ? 'Proposer ce prix' : negatif ? 'Contre-offrir' : 'Surenchérir') + '</button></div>') +
        (c.prix != null
          ? '<button class="btn btn-local" type="button" id="compose-accepter-enchere">✅ ' +
            (c.prix < 0 ? 'J’accepte : je prends ' + esc(e.label) + ' + ' + (-c.prix) + ' M€'
              : 'Accepter : ' + esc(cfg.joueurs[c.meneur]) + ' le prend pour ' + c.prix + ' M€') +
            '</button>' : '') +
        '<button class="btn btn-local" type="button" id="compose-joker-enchere"' +
        ((s.jokersEnchere || [])[c.repondant] ? '' : ' disabled') + '>🃏 Joker : écarter ' +
        esc(e.label) + ' (' + ((s.jokersEnchere || [])[c.repondant] || 0) + ' restant)</button>' +
        '<p class="c300-meta">On ne passe pas un joueur. Négatif : accepte le joueur + l’argent, contre-offre plus bas (-10 → -20), ou joker. ' +
        (plein ? 'Ta composition est pleine : accepte ou joker.'
          : 'Fourchette possible : ' + minimum + ' à ' + maximum + ' M€.') + '</p>' +
        htmlCompositionsCompose(s) +
        '<p class="c300-erreur" id="compose-erreur" role="alert"></p>' +
        '<button class="suggestion" type="button" id="compose-quitter">Quitter</button>');
      function erreurEnchere(err) { fe.querySelector('#compose-erreur').textContent = '⚠️ ' + err.message; }
      fe.querySelectorAll('[data-compose-prix]').forEach(function (b) {
        b.onclick = function () { try { C.proposerPrix(s, c.repondant, Number(b.dataset.composePrix)); ecranCompose(); }
          catch (err) { erreurEnchere(err); } }; });
      var proposerBtn = fe.querySelector('#compose-proposer');
      if (proposerBtn) proposerBtn.onclick = function () {
        try { C.proposerPrix(s, c.repondant, Number(fe.querySelector('#compose-prix-libre').value)); ecranCompose(); }
        catch (err) { erreurEnchere(err); } };
      var accepterBtn = fe.querySelector('#compose-accepter-enchere');
      if (accepterBtn) accepterBtn.onclick = function () {
        try { C.accepterEnchere(s, c.repondant); ecranCompose(); } catch (err) { erreurEnchere(err); } };
      fe.querySelector('#compose-joker-enchere').onclick = function () {
        try { C.utiliserJokerEnchere(s, c.repondant); ecranCompose(); } catch (err) { erreurEnchere(err); } };
      fe.querySelector('#compose-quitter').onclick = ouvrir;
      if (prixMonte) compterPrix(fe.querySelector('#compose-prix-actuel'), prev.prix, c.prix);
      ui.animPrev = { id: c.id, prix: c.prix, meneur: c.meneur, depenses: s.depenses.slice() };
      return;
    }
    if (s.phase === 'vente') {
      var v = s.vente, ev = C.parId(s, v.id);
      var fv = montrer(
        '<p class="c300-meta">' + esc(fmt.nom) + ' · 🔨 Enchères visibles</p>' +
        htmlBudgetsCompose(s) +
        '<article class="compose-hero carte-entree">' + htmlVisuelCompose(ev, true) +
        '<div><h2>' + esc(ev.label) + '</h2><p>' + esc(ev.posteLabel) + ' · ' + esc(ev.club) + '</p></div>' +
        (v.gagnant != null
          ? '<span class="tampon-vendu joueur-' + v.gagnant + '">VENDU</span>'
          : '<span class="tampon-vendu passe">JOKER</span>') + '</article>' +
        '<h2 class="compose-tour">' + (v.gagnant != null
          ? '🎉 ' + esc(cfg.joueurs[v.gagnant]) + ' remporte ' + esc(ev.label) +
            (v.prix < 0 ? ' et reçoit ' + (-v.prix) + ' M€ !' : ' pour ' + v.prix + ' M€ !')
          : '🃏 Joker de ' + esc(cfg.joueurs[v.jokerPar]) + ' : ' + esc(ev.label) + ' est écarté.') + '</h2>' +
        (v.gagnant != null
          ? '<p class="compose-sous">' + esc(ev.label) + ' rejoint la composition de ' +
            esc(cfg.joueurs[v.gagnant]) + '.</p>' : '') +
        '<button class="btn btn-creer" type="button" id="compose-continuer-vente">Continuer</button>' +
        htmlCompositionsCompose(s) +
        '<button class="suggestion" type="button" id="compose-quitter">Quitter</button>');
      fv.querySelector('#compose-continuer-vente').onclick = function () {
        C.continuerVente(s); ecranCompose(); };
      fv.querySelector('#compose-quitter').onclick = ouvrir;
      ui.animPrev = { id: null, prix: null, meneur: null, depenses: s.depenses.slice() };
      return;
    }
    if (s.phase === 'choix-force' || s.phase === 'revelation-force') {
      var paire = s.phase === 'choix-force' ? s.paire : s.revelation;
      var premier = C.parId(s, paire.premier), mystere = C.parId(s, paire.mystere);
      var revelation = s.phase === 'revelation-force';
      var devoile = revelation || paire.devoilement !== 'indices';
      var cartePremier = '<article class="compose-choix compose-premier">' +
        '<span class="compose-lettre">Premier joueur</span>' +
        (devoile
          ? htmlVisuelCompose(premier, true) + '<strong>' + esc(premier.label) + '</strong>' +
            '<small>' + esc(premier.posteLabel) + ' · ' + esc(premier.club) + '</small>' +
            (premier.indicesCourts || []).filter(function (x, i, a) { return x && x !== premier.posteLabel && x !== premier.club && a.indexOf(x) === i; }).slice(0, 2).map(function (x) {
              return '<em>' + esc(x) + '</em>'; }).join('')
          : '<span class="compose-visuel fallback grand" aria-hidden="true"><b>?</b></span>' +
            '<strong>Indices seulement</strong>' +
            '<small>' + esc(premier.posteLabel) + '</small>' +
            (premier.indicesCourts || []).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 2).map(function (x) {
              return '<em>' + esc(x) + '</em>'; }).join('')) +
        '</article>';
      var carteMystere = '<article class="compose-choix compose-mystere' + (revelation ? ' mystere-revele' : '') + '">' +
        '<span class="compose-lettre">Joueur mystère</span>' +
        (revelation
          ? htmlVisuelCompose(mystere, true) + '<strong>' + esc(mystere.label) + '</strong>' +
            '<small>' + esc(mystere.posteLabel) + ' · ' + esc(mystere.club) + '</small>'
          : '<span class="compose-visuel fallback grand mystere" aria-hidden="true"><b>?</b></span>' +
            '<strong>Mystère</strong><small>Personne ne sait qui c’est… jusqu’au choix.</small>') +
        '</article>';
      var fc = montrer(
        '<p class="c300-meta">' + esc(fmt.nom) + ' · ⚔️ Choix forcé</p>' +
        '<h2 class="compose-tour">' + (revelation
          ? 'Le mystère était ' + esc(mystere.label) + ' !'
          : esc(cfg.joueurs[paire.designe]) + ', tu prends qui ?') + '</h2>' +
        '<p class="compose-sous">' + (revelation
          ? esc(cfg.joueurs[paire.designe]) + ' a pris ' +
            (paire.choix === 'premier' ? 'le premier joueur' : 'le mystère') +
            (cfg.joueurs.length === 2
              ? ' ; ' + esc(cfg.joueurs[1 - paire.designe]) + ' reçoit automatiquement l’autre.'
              : '.')
          : (cfg.joueurs.length === 2
            ? esc(cfg.joueurs[1 - paire.designe]) + ' reçoit automatiquement l’autre.'
            : 'L’autre disparaît.')) + '</p>' +
        '<div class="compose-duel">' + cartePremier + carteMystere + '</div>' +
        (revelation
          ? '<button class="btn btn-creer" type="button" id="compose-continuer-force">Continuer</button>'
          : '<div class="compose-force-actions">' +
            '<button class="btn btn-creer" type="button" data-compose-force="premier">Je prends le premier</button>' +
            '<button class="btn btn-local" type="button" data-compose-force="mystere">Je prends le mystère</button></div>') +
        htmlCompositionsCompose(s) +
        '<p class="c300-erreur" id="compose-erreur" role="alert"></p>' +
        '<button class="suggestion" type="button" id="compose-quitter">Quitter</button>');
      fc.querySelectorAll('[data-compose-force]').forEach(function (b) {
        b.onclick = function () { try { C.choisirForce(s, paire.designe, b.dataset.composeForce); ecranCompose(); }
          catch (err) { fc.querySelector('#compose-erreur').textContent = '⚠️ ' + err.message; } }; });
      var continuer = fc.querySelector('#compose-continuer-force');
      if (continuer) continuer.onclick = function () {
        try { C.continuerForce(s); ecranCompose(); }
        catch (err) { fc.querySelector('#compose-erreur').textContent = '⚠️ ' + err.message; } };
      fc.querySelector('#compose-quitter').onclick = ouvrir;
      return;
    }
    if (s.phase === 'surenchere') {
      var c = s.contestation, e = C.parId(s, c.id);
      var repondant = cfg.joueurs[c.repondant], meneur = cfg.joueurs[c.meneur];
      var fs = montrer('<p class="c300-meta">' + esc(fmt.nom) + ' · 🔥 joueur contesté</p>' +
        '<h2>' + esc(e.label) + '</h2>' +
        '<p>' + esc(e.posteLabel) + ' · ' + esc(e.club) + ' · ' + esc(e.nationalite) +
        ' · valeur de jeu ' + e.forceJeu + '</p>' +
        '<p class="compose-prix">Prix actuel : <b>' + c.prix + '</b> points de jeu<br>' +
        'Meneur : <b>' + esc(meneur) + '</b> · à <b>' + esc(repondant) + '</b> de répondre<br>' +
        'Ton budget : ' + C.coutComposition(s, c.repondant) + ' / ' + cfg.budget + ' dépensés</p>' +
        htmlCompositionsCompose(s) +
        [10, 25].map(function (palier) {
          var refus = C.raisonSurenchere(s, c.repondant, palier);
          return '<button class="btn btn-creer" type="button" data-compose-surenchere="' + palier + '"' +
            (refus ? ' disabled' : '') + '>🔥 Surenchérir +' + palier + ' → ' + (c.prix + palier) +
            (refus ? '<br><small>⛔ ' + esc(refus) + '</small>' : '') + '</button>';
        }).join('') +
        '<button class="btn btn-local" type="button" id="compose-passer">Passer, je laisse ' +
        esc(e.label) + ' à ' + esc(meneur) + '</button>' +
        '<p class="c300-erreur" id="compose-erreur" role="alert"></p>');
      fs.querySelectorAll('[data-compose-surenchere]').forEach(function (b) {
        b.onclick = function () { try { C.surencherir(s, c.repondant, Number(b.dataset.composeSurenchere)); ecranCompose(); }
          catch (err) { fs.querySelector('#compose-erreur').textContent = '⚠️ ' + err.message; } }; });
      fs.querySelector('#compose-passer').onclick = function () {
        try { C.passerSurenchere(s, c.repondant); ecranCompose(); }
        catch (err) { fs.querySelector('#compose-erreur').textContent = '⚠️ ' + err.message; } };
      return;
    }
    if (s.phase === 'vote') {
      var fv = montrer('<p class="c300-meta">' + esc(fmt.nom) + ' · vote public</p>' +
        '<h2>🗳️ Le public tranche</h2><p>Débattez 30 secondes, puis touchez la composition gagnante. La grille reste sous les yeux, sans complaisance.</p>' +
        htmlCompositionsCompose(s) + htmlGrilleCompose(s) +
        cfg.joueurs.map(function (nom, j) {
          return '<button class="btn btn-creer" type="button" data-compose-vote="' + j + '">🏆 ' +
            esc(nom) + ' gagne</button>'; }).join(''));
      fv.querySelectorAll('[data-compose-vote]').forEach(function (b) {
        b.onclick = function () { C.voter(s, Number(b.dataset.composeVote)); ecranCompose(); }; });
      return;
    }
    if (s.phase === 'fini') {
      if (!s._historique) { s._historique = true;
        try { var h = JSON.parse(global.localStorage.getItem('emovie-soiree-historique') || '[]');
          h.unshift({ date: new Date().toISOString(), format: fmt.id, univers: cfg.univers,
            classement: cfg.joueurs.map(function (nom, j) {
              return { pseudo: nom, score: s.notes[j].total }; }) });
          global.localStorage.setItem('emovie-soiree-historique', JSON.stringify(h.slice(0, 30))); } catch (e) {} }
      var ff = montrer('<p class="c300-meta">' + esc(fmt.nom) + ' · ' +
        esc(C.MODES.filter(function (m) { return m.id === cfg.mode; })[0].nom) + ' · ' +
        esc(C.CRITERES.filter(function (c) { return c.id === cfg.critere; })[0].nom) + '</p>' +
        '<h2>🏆 ' + esc(s.verdict.texte) + '</h2>' +
        htmlVerdictComposeLocal(s) + htmlGrilleCompose(s) +
        htmlGuideCompose(cfg.taille, ui.composePool, cfg.univers) +
        '<button class="btn btn-creer" type="button" id="compose-revanche">Revanche, mêmes réglages</button>' +
        '<button class="suggestion" type="button" id="compose-reglages">Changer les réglages</button>' +
        '<button class="suggestion" type="button" id="compose-autre">Autre format</button>');
      brancherOngletsVerdictCompose(ff);
      ff.querySelector('#compose-revanche').onclick = function () {
        ui.compose = C.creerPartie({ taille: cfg.taille, joueurs: cfg.joueurs, pool: ui.composePool, univers: cfg.univers,
          mode: cfg.mode, critere: cfg.critere, ligue: cfg.ligue, epoque: cfg.epoque,
          theme: cfg.theme, defenseurMin: cfg.defenseurMin, pasDoublonClub: cfg.pasDoublonClub,
          surenchere: cfg.surenchere, budgetTotal: cfg.budget });
        ecranCompose(); };
      ff.querySelector('#compose-reglages').onclick = function () { ecranLobbyCompose(fmt); };
      ff.querySelector('#compose-autre').onclick = ouvrir;
      return;
    }
    var j = C.joueurActuel(s), nom = cfg.joueurs[j];
    var slot = s.compositions[j].length + 1;
    var corps = '<p class="c300-meta">' + esc(fmt.nom) + ' · ' +
      esc(C.MODES.filter(function (m) { return m.id === cfg.mode; })[0].nom) + '</p>' +
      '<h2>Au tour de ' + esc(nom) + '</h2>' +
      '<p>Slot ' + slot + '/' + cfg.taille + ' de ta composition.' +
      ((cfg.mode === 'budget' || cfg.surenchere) ? ' Budget restant : <b>' + (cfg.budget - C.coutComposition(s, j)) +
        '</b> points de jeu.' : '') + '</p>' +
      htmlCompositionsCompose(s);
    if (cfg.mode === 'aveugle') {
      corps += '<h3>Choisis un profil caché</h3><div class="choix-partie">' +
        s.candidats.map(function (id, i) { var e = C.parId(s, id);
          return '<button type="button" data-compose-choix="' + esc(id) + '">Profil ' + (i + 1) +
            '<br><small>' + C.indicesAveugle(e).map(esc).join(' · ') + '</small></button>'; }).join('') +
        '</div><p class="c300-meta">Le nom se révèle après ton choix, dans ta composition.</p>';
    } else {
      corps += '<label>Chercher un nom' +
        '<input class="rech-input" id="compose-recherche" autocomplete="off" placeholder="Cherche un nom…"></label>' +
        '<div id="compose-suggestions"></div>';
    }
    corps += '<p class="c300-erreur" id="compose-erreur" role="alert"></p>' +
      '<button class="suggestion" type="button" id="compose-quitter">Quitter la partie</button>';
    var f = montrer(corps);
    f.querySelector('#compose-quitter').onclick = ouvrir;
    function choisir(id) {
      try { C.choisir(s, j, id); ecranCompose(); }
      catch (e) { f.querySelector('#compose-erreur').textContent = '⚠️ ' + e.message; }
    }
    f.querySelectorAll('[data-compose-choix]').forEach(function (b) {
      b.onclick = function () { choisir(b.dataset.composeChoix); }; });
    var rech = f.querySelector('#compose-recherche');
    if (rech) {
      var zone = f.querySelector('#compose-suggestions');
      var rendre = function () {
        var q = rech.value.trim();
        var liste = C.choixPossibles(s, q);
        if (!q) liste = liste.filter(function (x) { return !x.refus; });
        liste = liste.slice(0, 12);
        zone.innerHTML = liste.length ? '<div class="choix-partie">' + liste.map(function (x) {
          var e = x.entite;
          return '<button type="button" data-compose-joueur="' + esc(e.id) + '"' +
            (x.refus ? ' disabled' : '') + '><b>' + esc(e.label) + '</b>' +
            '<br><small>' + esc(e.posteLabel) + ' · ' + esc(e.club) + ' · ' + esc(e.nationalite) +
            ' · valeur de jeu ' + e.forceJeu +
            ((cfg.mode === 'budget' || cfg.surenchere) ? ' · prix de départ ' + e.cout : '') +
            (x.refus ? '<br>⛔ ' + esc(x.refus) : '') + '</small></button>';
        }).join('') + '</div>'
          : '<p class="c300-meta">Aucun joueur trouvé dans le pool choisi. Essaie un autre nom.</p>';
        zone.querySelectorAll('[data-compose-joueur]').forEach(function (b) {
          b.onclick = function () { choisir(b.dataset.composeJoueur); }; });
      };
      rech.oninput = rendre; rendre();
    }
  }

  /* ---------- Duels XI / Zéro : section online commune ----------
     Patron Compose : créer un salon privé 2 joueurs (code à partager)
     ou rejoindre par code, config emovie_duel_configurer, puis écran
     salon duel générique. Aucun faux salon si les RPC répondent mal. */
  function htmlSectionOnlineDuel(prefix, pseudo, reglage) {
    return '<section class="compose-online duel-online"><h3>🌐 En ligne — duel 2 joueurs, chacun son téléphone</h3>' +
      '<p class="c300-meta" id="' + prefix + '-on-reglages">' + esc(reglage || '') + '</p>' +
      '<label>Ton pseudo<input class="rech-input" id="' + prefix + '-on-pseudo" maxlength="20" value="' +
      esc(pseudo || 'Joueur 1') + '"></label>' +
      '<button class="btn btn-creer" type="button" id="' + prefix + '-on-creer">Créer un salon (code à partager)</button>' +
      '<label>Code d’un ami<input class="rech-input" id="' + prefix + '-on-code" maxlength="6" style="text-transform:uppercase" autocomplete="off"></label>' +
      '<button class="btn btn-rejoindre" type="button" id="' + prefix + '-on-rejoindre">Rejoindre par code</button>' +
      '<p class="c300-erreur" id="' + prefix + '-on-erreur" role="alert"></p></section>';
  }
  function brancherOnlineDuel(f, prefix, fmt, configFn) {
    function erreur(e) {
      var z = f.querySelector('#' + prefix + '-on-erreur');
      if (z) z.textContent = '⚠️ ' + erreurRpcDuel(e);
    }
    f.querySelector('#' + prefix + '-on-creer').onclick = function () {
      if (ui.onlineEnvoi) return;
      var p = f.querySelector('#' + prefix + '-on-pseudo').value.trim();
      if (!p) return erreur(new Error('Pseudo requis'));
      var cfg = configFn();
      ui.onlineEnvoi = true;
      verrouiller(f, authOnline().then(function (sess) { ui.onlineMe = sess.user && sess.user.id;
        return rpc('qiduel_create_room', { p_pseudo: p, p_game_id: 'soiree',
          p_visibility: 'prive', p_players_min: 2, p_players_max: 2,
          p_teams_mode: 'individuel', p_variant: fmt.serverId + '|' + cfg.univers,
          p_round_seconds: 30, p_difficulty: 2 }); })
        .then(function (r) {
          ui.online = { roomId: r.room_id || r.id, code: r.code,
            manches: cfg.tours || 1, hote: true, duel: true, config: cfg };
          ui.format = fmt.id; ui.univers = cfg.univers;
          sauverSalonOnline();
          return rpc('emovie_duel_configurer',
            { p_room: ui.online.roomId, p_config: cfg })
            .catch(function (e) { ui.online.erreurInitiale = erreurRpcDuel(e); });
        })
        .then(function () { ecranSalonDuelOnline(); }))
        .catch(erreur)
        .finally(function () { ui.onlineEnvoi = false; });
    };
    f.querySelector('#' + prefix + '-on-rejoindre').onclick = function () {
      if (ui.onlineEnvoi) return;
      var p = f.querySelector('#' + prefix + '-on-pseudo').value.trim();
      var c = f.querySelector('#' + prefix + '-on-code').value.trim().toUpperCase();
      if (!p) return erreur(new Error('Pseudo requis'));
      if (!c) return erreur(new Error('Code du salon requis'));
      ui.onlineEnvoi = true;
      verrouiller(f, authOnline().then(function (sess) { ui.onlineMe = sess.user && sess.user.id;
        return rpc('qiduel_join_room', { p_code: c, p_pseudo: p }); })
        .then(function (r) {
          ui.online = { roomId: r.room_id || r.id, code: r.code || c,
            manches: 1, hote: false, duel: true, config: null };
          ui.format = fmt.id;
          sauverSalonOnline(); ecranSalonDuelOnline();
        })).catch(erreur)
        .finally(function () { ui.onlineEnvoi = false; });
    };
  }
  function chargerScriptSimple(src, suite) {
    var sc = document.createElement('script'); sc.src = src;
    sc.onload = function () { suite(true); };
    sc.onerror = function () { suite(false); };
    document.body.appendChild(sc);
  }


  /* ---------- XI premium : terrain 4-3-3, points blancs, cartes ---------- */
  var XI_TERRAIN = [ /* [code, label, x%, y%] attaque en haut */
    ['GB','Gardien',50,91],['DG','Latéral gauche',13,74],['DC','Défenseur central',36,79],
    ['DC','Défenseur central',64,79],['DD','Latéral droit',87,74],
    ['MDF','Milieu défensif',50,58],['MC','Milieu central',30,42],['MC','Milieu central',70,42],
    ['AG','Ailier gauche',14,19],['BU','Avant-centre',50,11],['AD','Ailier droit',86,19]];
  var xiPortraitsCache = null;
  function portraitXI(nom) {
    if (!nom) return '';
    if (!xiPortraitsCache) {
      xiPortraitsCache = {};
      try {
        var C = composeApi();
        var pool = ui.composePool || (C && global.QIDUEL_FOOT
          ? C.construirePoolUnivers('football') : []);
        (pool || []).forEach(function (e) {
          if (e && e.label && (e.imageV48 || e.imageSrc || e.imageAtlas != null))
            xiPortraitsCache[String(e.label).toLowerCase()] = e; });
      } catch (e) { xiPortraitsCache = {}; }
    }
    var ent = xiPortraitsCache[String(nom).toLowerCase()];
    if (ent) return htmlVisuelCompose(Object.assign({}, ent, { label: nom }));
    var ini = String(nom).split(/\s+/).map(function (x) { return x[0]; })
      .join('').slice(0, 2).toUpperCase();
    return '<span class="compose-visuel fallback" aria-hidden="true"><b>' +
      esc(ini) + '</b></span>';
  }
  /* Terrain premium réutilisable (XI, Loto, Compose Trio/Five foot,
     Compose avec la lettre foot). points: [{code,label,x,y,actif,
     nouveau,entite|nom,detail}] — point blanc si vide, portrait+nom+
     détail (prix/valeur/poste) si rempli. */
  function htmlTerrainFootball(points, titre, compact) {
    var remplis = points.filter(function (pt) { return pt.nom || pt.entite; }).length;
    return '<section class="xi-terrain-zone terrain-' + points.length +
      (compact ? ' compact' : '') + '">' +
      (titre ? '<h3 class="xi-terrain-titre">' + esc(titre) +
        ' <small>' + remplis + '/' + points.length + '</small></h3>' : '') +
      '<div class="xi-terrain" role="img" aria-label="Terrain de football, ' +
      remplis + ' places remplies sur ' + points.length + '">' +
      '<span class="xi-ligne xi-ligne-milieu"></span><span class="xi-rond"></span>' +
      '<span class="xi-surface xi-surface-haut"></span>' +
      '<span class="xi-surface xi-surface-bas"></span>' +
      points.map(function (pt) {
        var style = 'left:' + pt.x + '%;top:' + pt.y + '%';
        var nom = pt.nom || (pt.entite && pt.entite.label);
        if (!nom) return '<span class="xi-point' + (pt.actif ? ' actif' : '') +
          '" style="' + style + '" title="' + esc(pt.label || pt.code) + '"><i></i><small>' +
          esc(pt.code) + '</small></span>';
        return '<span class="xi-joueur' + (pt.nouveau ? ' nouveau' : '') +
          '" style="' + style + '" title="' + esc(nom) + '">' +
          (pt.entite ? htmlVisuelCompose(pt.entite, false) : portraitXI(nom)) +
          '<b>' + esc(String(nom).split(' ').slice(-1)[0]) + '</b>' +
          (pt.detail ? '<small>' + esc(pt.detail) + '</small>' : '') + '</span>';
      }).join('') + '</div></section>';
  }
  /* slots: tableau 11 de {nom,valeur,annee,club} ou null. actif: index pulse. */
  function htmlTerrainXI(slots, actif, titre, compact) {
    return htmlTerrainFootball(XI_TERRAIN.map(function (pt, i) {
      var e = slots && slots[i];
      return { code: pt[0], label: pt[1], x: pt[2], y: pt[3],
        actif: i === actif && !e, nouveau: i === actif && !!e,
        nom: e && e.nom,
        detail: e ? e.valeur + ' M€' + (e.annee ? ' · ' + e.annee : '') : '' };
    }), titre, compact);
  }
  var COMPOSE_TERRAIN = {
    3: [['DEF','Défense',27,71],['MIL','Milieu',50,44],['ATT','Attaque',73,17]],
    5: [['GB','Gardien',50,88],['DEF','Défense',27,66],['MIL','Milieu',73,50],
        ['ATT','Attaque',27,27],['ATT','Attaque',73,13]] };
  function rangLigneCompose(e) {
    return { Gardiens: 0, Défense: 1, Milieu: 2, Attaque: 3 }[e && e.ligne] != null
      ? { Gardiens: 0, Défense: 1, Milieu: 2, Attaque: 3 }[e.ligne] : 2;
  }
  /* Équipe Compose foot sur le terrain : entités triées par ligne
     (gardien → attaque) sur 3 ou 5 points blancs, prix payé affiché,
     dernier acquis en animation. */
  function htmlTerrainCompose(entites, prixPayes, taille, titre, compact, nouveauId) {
    var pts = COMPOSE_TERRAIN[taille] || COMPOSE_TERRAIN[5];
    var triees = (entites || []).slice().sort(function (a, b) {
      return rangLigneCompose(a) - rangLigneCompose(b); });
    return htmlTerrainFootball(pts.map(function (pt, i) {
      var e = triees[i];
      var prix = e && prixPayes && prixPayes[e.id];
      return { code: e && e.poste ? e.poste : pt[0], label: pt[1],
        x: pt[2], y: pt[3], actif: i === triees.length,
        nouveau: !!e && e.id === nouveauId, entite: e || null,
        detail: e ? (prix != null ? (prix < 0 ? 'reçu +' + (-prix) : 'payé ' + prix) + ' M€' : (e.posteLabel || pt[1])) : '' };
    }), titre, compact);
  }
  function htmlCarteXI(c, i, opts) {
    opts = opts || {};
    var prise = opts.prise === i, mienne = opts.mienne === i;
    var cher = opts.budgetRestant != null &&
      Number(c.valeur) > opts.budgetRestant - (opts.reserve || 0);
    var dis = opts.disabled || prise || cher;
    return '<button type="button" class="duel-carte xi-carte' +
      (prise ? ' prise' : '') + (mienne ? ' mienne' : '') + (cher ? ' cher' : '') +
      '" ' + (opts.attr || 'data-duel-choix') + '="' + i + '"' +
      (dis ? ' disabled' : '') + '>' +
      '<span class="xi-carte-poste">' + esc(opts.poste || '?') + '</span>' +
      '<span class="xi-carte-mystere" aria-hidden="true">?</span>' +
      '<strong>' + esc(c.valeur) + '<small> M€</small></strong>' +
      '<span class="xi-carte-annee">' + esc(c.annee) + '</span>' +
      (prise ? '<span class="xi-carte-badge">🔒 Prise</span>'
        : mienne ? '<span class="xi-carte-badge ok">✅ Ton choix</span>'
        : cher ? '<span class="xi-carte-badge">💰 Trop cher</span>' : '') +
      '</button>';
  }
  function slotsLocauxXI(s, joueur, jusqua) {
    var slots = new Array(11).fill(null);
    s.reponses.filter(function (r) { return r.joueur === joueur; })
      .forEach(function (r) {
        if (jusqua == null || r.prompt.slot <= jusqua) {
          var t = s.challenge.xi[r.prompt.slot];
          slots[r.prompt.slot] = t.options[Number(r.action.choix)]; } });
    return slots;
  }

  /* ---------- XI à l’aveugle : lobby local + duel en ligne ---------- */
  function ecranLobbyXI(fmt) {
    var noms = joueursLocaux();
    var f = montrer(
      '<p class="c300-meta">⚽ Le stade · 📱 Même téléphone ou 🌐 duel en ligne</p>' +
      '<h2 class="compose-titre">🧩 XI à l’aveugle</h2>' +
      '<p class="compose-sous">11 postes, un par tour. À chaque tour, 4 cartes anonymes : ' +
      'valeur + année de référence seulement. Tu choisis à l’aveugle, puis tu découvres ' +
      'ton joueur et ceux que tu as manqués. La meilleure composition gagne.</p>' +
      htmlTerrainXI(new Array(11).fill(null), 9, 'Ton XI 4-3-3 se remplit sur le terrain') +
      '<div class="duel-cartes exemple" aria-hidden="true">' +
      [{ valeur: 4, annee: 2019 }, { valeur: 18, annee: 2022 },
       { valeur: 65, annee: 2024 }, { valeur: 2, annee: 2016 }]
        .map(function (c, i) { return htmlCarteXI(c, i, { poste: 'BU', disabled: true }); })
        .join('') + '</div>' +
      '<p class="c300-meta">Exemple de cartes : la grosse valeur n’est pas toujours le bon choix, l’année compte. ' +
      '🔒 Premier choix verrouille : une carte prise par un joueur ne peut plus être choisie par l’autre.</p>' +
      '<h3>📱 Même téléphone</h3>' +
      '<div class="compose-noms">' +
      '<label>Joueur 1<input class="rech-input" id="xi-nom1" maxlength="20" value="' +
      esc(noms[0] || 'Joueur 1') + '"></label>' +
      '<label id="xi-nom2-zone">Joueur 2<input class="rech-input" id="xi-nom2" maxlength="20" value="' +
      esc(noms[1] || 'Joueur 2') + '"></label></div>' +
      '<label>Mode<select class="rech-input" id="xi-mode">' +
      '<option value="classique" selected>Classique, sans budget</option>' +
      '<option value="budget">💰 Budget Ligue des champions</option></select></label>' +
      '<label id="xi-budget-zone" style="display:none">Budget par joueur (M€)<input class="rech-input" id="xi-budget" type="number" min="100" max="2000" step="50" value="900"></label>' +
      '<label>Joueurs<select class="rech-input" id="xi-nb">' +
      '<option value="2" selected>2 joueurs</option><option value="1">1 joueur</option></select></label>' +
      '<p class="c300-erreur" id="xi-erreur" role="alert"></p>' +
      '<button class="btn btn-creer" type="button" id="xi-lancer">▶ Jouer en local</button>' +
      htmlSectionOnlineDuel('xi', noms[0],
        'Réglages du salon : XI à l’aveugle · ⚽ Le stade · 11 postes, choix simultanés en secret.') +
      '<button class="suggestion" type="button" id="xi-retour">Retour</button>');
    f.querySelector('#xi-mode').onchange=function(){f.querySelector('#xi-budget-zone').style.display=this.value==='budget'?'':'none';};
    f.querySelector('#xi-nb').onchange = function () {
      f.querySelector('#xi-nom2-zone').style.display = this.value === '2' ? '' : 'none'; };
    f.querySelector('#xi-retour').onclick = ouvrir;
    f.querySelector('#xi-lancer').onclick = function () {
      var nb = Number(f.querySelector('#xi-nb').value);
      var joueurs = [f.querySelector('#xi-nom1').value.trim() || 'Joueur 1'];
      if (nb === 2) joueurs.push(f.querySelector('#xi-nom2').value.trim() || 'Joueur 2');
      var lancer = function () {
        try {
          ui.session = creerSession({ format: 'xi-aveugle', univers: 'football',
            joueurs: joueurs, deck: construireDeck('football'), manches: 1,
            xiBudget: f.querySelector('#xi-mode').value==='budget'?Math.max(100,Math.min(2000,Number(f.querySelector('#xi-budget').value)||900)):null });
          ui.format = 'xi-aveugle'; ui.univers = 'football';
          try { global.localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(joueurs)); } catch (e) {}
          ecranPartie();
        } catch (e) { f.querySelector('#xi-erreur').textContent = '⚠️ ' + e.message; }
      };
      chargerPack('football', function () {
        if (global.EMOVIE_XI_DATA) return lancer();
        chargerScriptSimple('xi-aveugle-data.js', function () { chargerScriptSimple('loto-foot-data.js', function () { lancer(); }); });
      });
    };
    brancherOnlineDuel(f, 'xi', fmt, function () {
      return configDuelOnline('xi', 'football', 11,
        f.querySelector('#xi-mode').value,
        f.querySelector('#xi-budget').value); });
  }

  /* ---------- Loto Foot All-Time (Ligue des champions, local) ---------- */
  function ecranLobbyLoto(fmt) {
    var noms = joueursLocaux();
    var f = montrer(
      '<p class="c300-meta">⚽ Le stade · 🏆 Ligue des champions · 📱 Local seulement</p>' +
      '<h2 class="compose-titre">🎰 Loto Foot All-Time</h2>' +
      '<p class="compose-sous">Grille de <b>30 cases</b> : chaque case cache un club et une saison de Ligue des champions. ' +
      '<b>5 cases piégées</b> : l’adversaire choisit le joueur pour toi. <b>1 joker</b> par joueur, à activer avant d’ouvrir la case, ' +
      'pour choisir dans tout l’historique du club révélé — le piège reste actif. XI 4-3-3, aucun doublon.</p>' +
      htmlTerrainXI(new Array(11).fill(null), 9, '⚽ Ton XI se remplit sur le terrain') +
      '<div class="compose-modes" role="radiogroup" aria-label="Mode">' +
      '<button type="button" class="compose-mode actif" data-loto-mode="ia"><strong>🤖 Solo contre l’IA</strong>' +
      '<span>L’IA 🤖 compose son XI et te piège quand tu tombes sur une case piégée.</span></button>' +
      '<button type="button" class="compose-mode" data-loto-mode="duel"><strong>⚔️ Duel même téléphone</strong>' +
      '<span>Deux joueurs, grille commune, on se passe le téléphone.</span></button></div>' +
      '<div class="compose-noms"><label>Joueur 1<input class="rech-input" id="loto-nom1" maxlength="20" value="' +
      esc(noms[0] || 'Joueur 1') + '"></label>' +
      '<label id="loto-nom2-zone" style="display:none">Joueur 2<input class="rech-input" id="loto-nom2" maxlength="20" value="' +
      esc(noms[1] || 'Joueur 2') + '"></label></div>' +
      '<details class="compose-guide"><summary>📖 Règles du jeu</summary><ul>' +
      '<li>À ton tour, choisis un numéro de 1 à 30. La case révèle un club + une saison.</li>' +
      '<li>Choisis un poste libre de ton XI, puis un joueur éligible de ce club-saison.</li>' +
      '<li>🪤 Case piégée : c’est l’adversaire qui choisit le joueur placé dans ton XI.</li>' +
      '<li>🃏 Joker : active-le avant d’ouvrir la case pour élargir au historique all-time du club. Il n’annule pas le piège.</li>' +
      '<li>Aucun joueur en double dans les deux XI. Score Ligue des champions à la fin.</li></ul></details>' +
      '<p class="c300-erreur" id="loto-erreur" role="alert"></p>' +
      '<button class="btn btn-creer" type="button" id="loto-lancer">▶ Jouer</button>' +
      '<button class="suggestion" type="button" id="loto-retour">Retour</button>');
    var mode = 'ia';
    f.querySelectorAll('[data-loto-mode]').forEach(function (b) {
      b.onclick = function () { mode = b.dataset.lotoMode;
        f.querySelectorAll('[data-loto-mode]').forEach(function (x) { x.classList.toggle('actif', x === b); });
        f.querySelector('#loto-nom2-zone').style.display = mode === 'duel' ? '' : 'none'; }; });
    f.querySelector('#loto-retour').onclick = ouvrir;
    f.querySelector('#loto-lancer').onclick = function () {
      var joueurs = [f.querySelector('#loto-nom1').value.trim() || 'Joueur 1'];
      if (mode === 'duel') joueurs.push(f.querySelector('#loto-nom2').value.trim() || 'Joueur 2');
      var lancer = function () {
        try {
          ui.loto = global.EMOVIE_LOTO_FOOT_MOTEUR.creerPartie({ mode: mode, joueurs: joueurs });
          ui.lotoSlot = null;
          try { global.localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(joueurs)); } catch (e) {}
          ecranLoto();
        } catch (e) { f.querySelector('#loto-erreur').textContent = '⚠️ ' + e.message; }
      };
      var charger = function (src, suite) {
        if ((src === 'loto-foot-data.js' && global.EMOVIE_LOTO_FOOT) ||
            (src === 'loto-foot.js' && global.EMOVIE_LOTO_FOOT_MOTEUR)) return suite();
        chargerScriptSimple(src, function () { suite(); });
      };
      charger('loto-foot-data.js', function () { charger('loto-foot.js', lancer); });
    };
  }
  function htmlCompositionsLoto(s) {
    var L = global.EMOVIE_LOTO_FOOT_MOTEUR;
    var dernier = s.historique && s.historique[s.historique.length - 1];
    return '<div class="xi-terrains-duo loto-terrains">' + s.joueurs.map(function (nom, j) {
      var sc = L.score(s, j);
      var slots = s.data.slots.map(function (slot) {
        var id = s.compositions[j][slot.id], p = id && s.data.joueurs[id];
        return p ? { nom: p.nom, valeur: isFinite(p.valeurRef) ? p.valeurRef : '—',
          annee: p.anneeRef || null } : null;
      });
      var actif = dernier && dernier.joueur === j
        ? s.data.slots.findIndex(function (x) { return x.id === dernier.slot; }) : -1;
      return htmlTerrainXI(slots, actif,
        '⚽ ' + nom + ' · ' + sc.score + '/100', true);
    }).join('') + '</div>';
  }
  function ecranLoto() {
    var L = global.EMOVIE_LOTO_FOOT_MOTEUR, s = ui.loto;
    if (s.phase === 'fini') {
      var ff = montrer('<p class="c300-meta">🎰 Loto Foot All-Time · fini</p>' +
        '<h2>🏆 ' + esc(s.verdict.texte) + '</h2>' + htmlCompositionsLoto(s) +
        '<button class="btn btn-creer" type="button" id="loto-revanche">Revanche</button>' +
        '<button class="suggestion" type="button" id="loto-autre">Autre format</button>');
      ff.querySelector('#loto-revanche').onclick = function () { ecranLobbyLoto(PAR_FORMAT['loto-foot']); };
      ff.querySelector('#loto-autre').onclick = ouvrir;
      return;
    }
    if (s.mode === 'ia' && ((s.phase === 'grille' && s.actif === 1) ||
        (s.phase === 'revelation' && L.choisisseur(s) === 1))) {
      var fia = montrer('<p class="c300-meta">🎰 Loto Foot</p><h2>🤖 L’IA joue…</h2>' +
        htmlCompositionsLoto(s));
      setTimeout(function () { try { L.tourIA(s); } catch (e) {} ui.lotoSlot = null; ecranLoto(); }, 650);
      return;
    }
    if (s.phase === 'grille') {
      var j = s.actif;
      var f = montrer('<p class="c300-meta">🎰 Loto Foot · Ligue des champions</p>' +
        '<h2>Au tour de ' + esc(s.joueurs[j]) + '</h2>' +
        '<p>Choisis une case. Il reste ' + L.slotsRestants(s, j).length + ' poste(s) dans ton XI. ' +
        'Cases piégées restantes : ' + s.grille.filter(function (g) { return g.piege && !g.ouverte; }).length + '/5.</p>' +
        (s.jokers[j]
          ? '<button type="button" class="loto-joker' + (s.jokerArme ? ' actif' : '') + '" id="loto-joker">🃏 Joker all-time ' +
            (s.jokerArme ? 'activé — ouvre une case' : '(activer avant la case)') + '</button>'
          : '<p class="c300-meta">🃏 Joker déjà utilisé.</p>') +
        '<div class="loto-grille">' + s.grille.map(function (g) {
          return '<button type="button" data-loto-case="' + g.numero + '"' + (g.ouverte ? ' disabled' : '') + '>' +
            (g.ouverte ? '✓' : g.numero) + '</button>'; }).join('') + '</div>' +
        htmlCompositionsLoto(s) +
        '<button class="suggestion" type="button" id="loto-quitter">Quitter la partie</button>');
      var bj = f.querySelector('#loto-joker');
      if (bj) bj.onclick = function () { s.jokerArme = !s.jokerArme; ecranLoto(); };
      f.querySelector('#loto-quitter').onclick = ouvrir;
      f.querySelectorAll('[data-loto-case]').forEach(function (b) {
        b.onclick = function () {
          L.ouvrirCase(s, Number(b.dataset.lotoCase), s.jokerArme);
          ui.lotoSlot = null; ecranLoto(); }; });
      return;
    }
    /* révélation */
    var cc = s.caseCourante, c = L.caseParId(s, cc.caseId), actif = cc.joueur, choisisseur = L.choisisseur(s);
    var slots = L.slotsRestants(s, actif);
    if (!ui.lotoSlot || !slots.some(function (x) { return x.id === ui.lotoSlot; })) {
      var premier = slots.filter(function (x) { return L.pool(s, x).length; })[0];
      ui.lotoSlot = premier ? premier.id : (slots[0] && slots[0].id);
    }
    var slot = slots.filter(function (x) { return x.id === ui.lotoSlot; })[0];
    var pool = slot ? L.pool(s, slot) : [];
    var fr = montrer('<p class="c300-meta">Case ' + cc.numero + (cc.joker ? ' · 🃏 Joker all-time' : '') +
      (cc.secours ? ' · historique débloqué' : '') + '</p>' +
      '<h2>' + (cc.piege ? '🪤 Piège ! ' : '') + esc(c.club) + ' · ' + esc(c.saison) + '</h2>' +
      '<p>' + (cc.piege
        ? '<b>' + esc(s.joueurs[choisisseur]) + '</b> choisit le joueur placé dans le XI de <b>' + esc(s.joueurs[actif]) + '</b>.'
        : '<b>' + esc(s.joueurs[actif]) + '</b>, choisis ton joueur.') +
      (cc.joker ? ' Sélection élargie à tout l’historique du club.' : '') + '</p>' +
      '<h3>Poste à remplir</h3><div class="loto-slots">' + slots.map(function (x) {
        return '<button type="button" data-loto-slot="' + x.id + '" class="' +
          (x.id === ui.lotoSlot ? 'actif' : '') + '"' + (L.pool(s, x).length ? '' : ' disabled') + '>' +
          esc(x.label) + '</button>'; }).join('') + '</div>' +
      (pool.length
        ? '<h3>Joueurs éligibles</h3><div class="choix-partie">' + pool.map(function (id) {
            var p = s.data.joueurs[id];
            return '<button type="button" data-loto-joueur="' + esc(id) + '"><b>' + esc(p.nom) + '</b>' +
              '<br><small>' + esc(p.nationalite || '') +
              (isFinite(p.valeurRef) ? ' · valeur de référence ' + p.valeurRef + ' M€' : '') +
              '</small></button>'; }).join('') + '</div>'
        : '<p role="alert">Aucun joueur éligible pour les postes restants dans cette case.</p>' +
          '<button class="btn btn-creer" type="button" id="loto-secours">Débloquer l’historique du club</button>') +
      htmlCompositionsLoto(s));
    fr.querySelectorAll('[data-loto-slot]').forEach(function (b) {
      b.onclick = function () { ui.lotoSlot = b.dataset.lotoSlot; ecranLoto(); }; });
    fr.querySelectorAll('[data-loto-joueur]').forEach(function (b) {
      b.onclick = function () { L.placer(s, ui.lotoSlot, b.dataset.lotoJoueur); ui.lotoSlot = null; ecranLoto(); }; });
    var bs = fr.querySelector('#loto-secours');
    if (bs) bs.onclick = function () { L.relancer(s); ui.lotoSlot = null; ecranLoto(); };
  }

  /* ---------- Mission3 : Culture + XI, LDC / Coupe du monde ----------
     Local : moteur pur mission3.js + données mission3-data.js, chargés
     à la demande (jamais au démarrage). En ligne : salon soirée existant
     (game_id 'soiree', variante '<format>|football') + RPC
     emovie_mission3_configurer/demarrer/etat/agir, autorité serveur,
     état filtré. Aucun faux online : si les RPC ne répondent pas,
     message honnête et le local reste jouable. */
  var M3_THEMES = { ldc: 'Ligue des champions', worldcup: 'Coupe du monde' };
  var M3_TYPES = { qcm: 'QCM', nombre: 'Nombre', direct: 'Réponse directe',
    libre: 'Réponse directe', vf: 'Vrai ou faux', 'vrai-faux': 'Vrai ou faux',
    mystere: 'Joueur mystère', indices: 'Joueur mystère' };
  var M3_POSTES = { GB: 'Gardien', DG: 'Latéral gauche', DC: 'Défenseur central',
    DD: 'Latéral droit', MDF: 'Milieu défensif', MC: 'Milieu central',
    MO: 'Milieu offensif', AG: 'Ailier gauche', AD: 'Ailier droit',
    BU: 'Avant-centre', DEF: 'Défense', MIL: 'Milieu', ATT: 'Attaque' };
  /* Coordonnées terrain dans l'ordre de remplissage serveur (slots XI
     online) ; le local utilise les x/y des slots du moteur. */
  var M3_TERRAINS = {
    '4-3-3': [['GB',50,91],['DG',13,74],['DC',36,79],['DC',64,79],['DD',87,74],
      ['MDF',50,58],['MC',30,42],['MC',70,42],['AG',14,19],['BU',50,11],['AD',86,19]],
    '4-2-3-1': [['GB',50,91],['DG',13,74],['DC',36,79],['DC',64,79],['DD',87,74],
      ['MDF',35,58],['MDF',65,58],['AG',14,34],['MO',50,32],['AD',86,34],['BU',50,11]],
    '3-5-2': [['GB',50,91],['DC',25,76],['DC',50,80],['DC',75,76],['DG',10,50],
      ['MC',32,54],['MDF',50,60],['MC',68,54],['DD',90,50],['BU',35,14],['BU',65,14]],
    '4-4-2': [['GB',50,91],['DG',13,74],['DC',36,79],['DC',64,79],['DD',87,74],
      ['AG',14,44],['MC',38,50],['MC',62,50],['AD',86,44],['BU',35,14],['BU',65,14]] };
  function formatMission3(jeu, theme) {
    return FORMATS.filter(function (f) {
      return f.mission3 && f.mission3.jeu === jeu && f.mission3.theme === theme;
    })[0] || null;
  }
  function chargerMission3(suite) {
    if (global.EMOVIE_MISSION3 && global.EMOVIE_MISSION3_DATA) return suite(true);
    if (ui.m3Chargement) { ui.m3Chargement.push(suite); return; }
    ui.m3Chargement = [suite];
    var finir = function (ok) {
      var cbs = ui.m3Chargement || []; ui.m3Chargement = null;
      cbs.forEach(function (cb) { cb(ok); }); };
    var etape2 = function () {
      if (global.EMOVIE_MISSION3) return finir(!!global.EMOVIE_MISSION3_DATA);
      chargerScriptSimple('mission3.js', function () {
        finir(!!(global.EMOVIE_MISSION3 && global.EMOVIE_MISSION3_DATA)); }); };
    if (global.EMOVIE_MISSION3_DATA) return etape2();
    chargerScriptSimple('mission3-data.js', etape2);
  }
  /* Config serveur Mission3 (contrat emovie_mission3_configurer). */
  function configMission3Online(fmt, r) {
    r = r || {};
    var m = (fmt && fmt.mission3) || { jeu: 'culture', theme: 'ldc' };
    if (m.jeu === 'culture') {
      var diff = r.difficulte === 'progressive' ? 'progressive'
        : [0, 1, 2, 3].indexOf(Number(r.difficulte)) >= 0 ? Number(r.difficulte) : 0;
      return { jeu: 'culture', theme: m.theme,
        manches: Math.max(1, Math.min(20, Math.round(Number(r.manchesOnline) || 10))),
        difficulte: diff, temps_reponse: 30 };
    }
    var mode = ['aveugle', 'draft', 'budget'].indexOf(r.mode) >= 0 ? r.mode : 'aveugle';
    var cfg = { jeu: 'xi', theme: m.theme, mode: mode,
      formation: M3_TERRAINS[r.formation] ? r.formation : '4-3-3', offres: 4 };
    if (mode === 'budget')
      cfg.budget = Math.max(50, Math.min(1000, Math.round(Number(r.budget) || 200)));
    return cfg;
  }
  function resumeConfigMission3(fmt, cfg) {
    var theme = M3_THEMES[cfg.theme] || cfg.theme;
    if (cfg.jeu === 'culture') {
      var diff = cfg.difficulte === 'progressive' ? 'difficulté progressive'
        : cfg.difficulte === 1 ? 'facile' : cfg.difficulte === 2 ? 'moyen'
        : cfg.difficulte === 3 ? 'difficile' : 'difficulté mixte';
      return fmt.nom + ' · ' + theme + ' · ' + cfg.manches +
        ' questions simultanées · ' + diff + ' · bonus vitesse 30 s';
    }
    return fmt.nom + ' · ' + theme + ' · ' +
      (cfg.mode === 'aveugle' ? 'cartes anonymes' : cfg.mode === 'draft'
        ? 'draft, identités visibles' : 'budget ' + cfg.budget) +
      ' · formation ' + cfg.formation + ' · 11 postes, aucun doublon';
  }
  function htmlHeroMission3(fmt, meta, compact) {
    return '<section class="m3-hero m3-theme-' + fmt.mission3.theme +
      (compact ? ' m3-hero-compact' : '') + '">' +
      '<p class="c300-meta">' + esc(meta) + '</p>' +
      '<h2 class="compose-titre">' + fmt.icone + ' ' + esc(fmt.nom) + '</h2>' +
      '<p class="compose-sous">' + esc(texteJoueur(fmt.regle)) + '</p>' +
      '<p class="m3-chips"><span>' + fmt.min + '–' + fmt.max + ' joueurs</span>' +
      '<span>⏱ ' + fmt.duree + '</span><span>' + esc(fmt.difficulte) + '</span>' +
      '<span>📱 Local</span><span>🌐 En ligne</span></p></section>';
  }
  function ecranLobbyMission3(fmt) {
    var m = fmt.mission3, noms = joueursLocaux();
    var nbDefaut = 2;
    var optionsNb = '';
    for (var i = fmt.min; i <= fmt.max; i++)
      optionsNb += '<option value="' + i + '"' + (i === nbDefaut ? ' selected' : '') +
        '>' + i + (i === 1 ? ' joueur' : ' joueurs') + '</option>';
    var reglages = m.jeu === 'culture'
      ? '<div class="m3-reglages">' +
        '<label>Manches par joueur (local)<select class="rech-input" id="m3-manches">' +
        [3, 5, 7].map(function (n) {
          return '<option value="' + n + '"' + (n === 5 ? ' selected' : '') + '>' +
            n + ' manches</option>'; }).join('') + '</select></label>' +
        '<label>Questions en ligne<select class="rech-input" id="m3-manches-online">' +
        [5, 10, 15, 20].map(function (n) {
          return '<option value="' + n + '"' + (n === 10 ? ' selected' : '') + '>' +
            n + ' questions</option>'; }).join('') + '</select></label>' +
        '<label>Difficulté<select class="rech-input" id="m3-difficulte">' +
        '<option value="0" selected>Mixte</option><option value="1">Facile</option>' +
        '<option value="2">Moyen</option><option value="3">Difficile</option>' +
        '<option value="progressive">Progressive (en ligne)</option></select></label></div>' +
        '<p class="c300-meta">En local, la difficulté est un plafond (facile = que du facile, ' +
        'moyen = facile + moyen). En ligne, niveau exact ou mixte, réponses simultanées ' +
        'secrètes et bonus vitesse.</p>'
      : '<div class="compose-modes" role="radiogroup" aria-label="Mode XI">' +
        [['aveugle', '🙈 À l’aveugle', 'Un joueur tiré au sort : place-le au bon poste, ' +
          'ou refuse (3 refus). En ligne : 4 cartes anonymes au poste imposé.'],
         ['draft', '🃏 Draft', 'Choisis parmi 4 joueurs visibles, puis place-le. ' +
          'Le premier qui prend un joueur le garde pour lui.'],
         ['budget', '💰 Budget', '4 offres avec prix : compose ton XI sans dépasser ' +
          'ton budget, la réserve pour les postes restants est protégée.']]
        .map(function (x, idx) {
          return '<button type="button" class="compose-mode' + (idx === 0 ? ' actif' : '') +
            '" data-m3-mode="' + x[0] + '"><strong>' + x[1] + '</strong><span>' +
            x[2] + '</span></button>'; }).join('') + '</div>' +
        '<div class="m3-reglages">' +
        '<label>Formation<select class="rech-input" id="m3-formation">' +
        Object.keys(M3_TERRAINS).map(function (fo) {
          return '<option value="' + fo + '">' + fo + '</option>'; }).join('') +
        '</select></label>' +
        '<label id="m3-budget-zone" style="display:none">Budget par joueur<select ' +
        'class="rech-input" id="m3-budget">' +
        [[160, '160 · serré'], [200, '200 · équilibré'], [240, '240 · confort'],
         [280, '280 · stars']].map(function (b) {
          return '<option value="' + b[0] + '"' + (b[0] === 200 ? ' selected' : '') +
            '>' + b[1] + '</option>'; }).join('') + '</select></label></div>' +
        '<p class="c300-meta">Valeurs et notes = valeurs de jeu. Placer un joueur hors ' +
        'de son poste est possible, mais coûte de l’alchimie.</p>';
    var f = montrer(
      htmlHeroMission3(fmt, '⚽ Le stade · ' + M3_THEMES[m.theme] +
        ' · 📱 même téléphone ou 🌐 chacun le sien') +
      '<h3>📱 Même téléphone</h3>' +
      '<label>Joueurs<select class="rech-input" id="m3-nb">' + optionsNb + '</select></label>' +
      '<div class="compose-noms m3-noms" id="m3-noms"></div>' +
      '<label class="m3-ia"><input type="checkbox" id="m3-ia"> 🤖 Ajouter l’IA ' +
      '(étiquetée, elle joue ses tours toute seule)</label>' +
      reglages +
      '<details class="compose-guide"><summary>📖 Règles du jeu</summary><ul>' +
      (m.jeu === 'culture'
        ? '<li>À tour de rôle en local : écran de passage secret, puis ta question.</li>' +
          '<li>QCM et vrai/faux au toucher, nombre à estimer (points partiels si tu es proche), ' +
          'réponse directe au clavier, joueur mystère avec indices (−25 % de points par indice en local).</li>' +
          '<li>Points selon la difficulté. En ligne : tout le monde répond en même temps, en secret, ' +
          'bonus vitesse, premier indice offert.</li>'
        : '<li>Chacun remplit ses 11 postes sur le terrain, à tour de rôle.</li>' +
          '<li>Un joueur placé disparaît pour tout le monde : aucun doublon entre les XI.</li>' +
          '<li>Score final : notes, alchimie (mêmes équipes/nationalités/éditions), ' +
          'titres et buts connus. En ligne, le serveur impose le poste du tour.</li>') +
      '</ul></details>' +
      '<p class="c300-erreur" id="m3-erreur" role="alert"></p>' +
      '<button class="btn btn-creer" type="button" id="m3-lancer">▶ Jouer en local</button>' +
      '<section class="compose-online m3-online"><h3>🌐 En ligne — ' +
      (m.jeu === 'culture' ? '2 à 8 joueurs' : '2 à 4 joueurs') +
      ', chacun son téléphone</h3>' +
      '<p class="c300-meta" id="m3-on-reglages"></p>' +
      '<label>Ton pseudo<input class="rech-input" id="m3-on-pseudo" maxlength="20" value="' +
      esc(noms[0] || 'Joueur 1') + '"></label>' +
      '<button class="btn btn-creer" type="button" id="m3-on-creer">Créer un salon (code à partager)</button>' +
      '<label>Code d’un ami<input class="rech-input" id="m3-on-code" maxlength="6" ' +
      'style="text-transform:uppercase" autocomplete="off"></label>' +
      '<button class="btn btn-rejoindre" type="button" id="m3-on-rejoindre">Rejoindre par code</button>' +
      '<p class="c300-erreur" id="m3-on-erreur" role="alert"></p></section>' +
      '<button class="suggestion" type="button" id="m3-retour">Retour</button>');
    var modeXI = 'aveugle';
    function rendreNoms() {
      var nb = Number(f.querySelector('#m3-nb').value);
      var anciens = Array.prototype.map.call(
        f.querySelectorAll('.m3-nom'), function (x) { return x.value; });
      var zone = f.querySelector('#m3-noms'), html = '';
      for (var k = 0; k < nb; k++)
        html += '<label>Joueur ' + (k + 1) + '<input class="rech-input m3-nom" ' +
          'maxlength="20" value="' + esc(anciens[k] || noms[k] || 'Joueur ' + (k + 1)) +
          '"></label>';
      zone.innerHTML = html;
    }
    function lireReglages() {
      if (m.jeu === 'culture') return {
        manches: Number(f.querySelector('#m3-manches').value),
        manchesOnline: Number(f.querySelector('#m3-manches-online').value),
        difficulte: f.querySelector('#m3-difficulte').value };
      return { mode: modeXI, formation: f.querySelector('#m3-formation').value,
        budget: Number(f.querySelector('#m3-budget').value) };
    }
    function majResumeOnline() {
      var z = f.querySelector('#m3-on-reglages');
      if (z) z.textContent = 'Réglages du salon : ' +
        resumeConfigMission3(fmt, configMission3Online(fmt, lireReglages()));
    }
    rendreNoms(); majResumeOnline();
    f.querySelector('#m3-nb').onchange = rendreNoms;
    ['#m3-manches', '#m3-manches-online', '#m3-difficulte', '#m3-formation', '#m3-budget']
      .forEach(function (sel) {
        var el = f.querySelector(sel); if (el) el.onchange = majResumeOnline; });
    f.querySelectorAll('[data-m3-mode]').forEach(function (b) {
      b.onclick = function () {
        modeXI = b.dataset.m3Mode;
        f.querySelectorAll('[data-m3-mode]').forEach(function (x) {
          x.classList.toggle('actif', x === b); });
        f.querySelector('#m3-budget-zone').style.display =
          modeXI === 'budget' ? '' : 'none';
        majResumeOnline(); }; });
    f.querySelector('#m3-retour').onclick = ouvrir;
    f.querySelector('#m3-lancer').onclick = function () {
      var joueurs = Array.prototype.map.call(f.querySelectorAll('.m3-nom'),
        function (x) { return x.value.trim(); }).filter(Boolean);
      var ia = f.querySelector('#m3-ia').checked;
      var reglages = lireReglages();
      chargerMission3(function (ok) {
        if (!ok) { f.querySelector('#m3-erreur').textContent =
          '⚠️ Le jeu local n’a pas pu charger ses données. Réessaie dans un instant.'; return; }
        try {
          lancerMission3Local(fmt, joueurs, ia, reglages);
          try { global.localStorage.setItem('qiduel-joueurs-locaux',
            JSON.stringify(joueurs)); } catch (e) {}
        } catch (e) { f.querySelector('#m3-erreur').textContent = '⚠️ ' + e.message; }
      });
    };
    brancherOnlineMission3(f, fmt, lireReglages);
  }
  function lancerMission3Local(fmt, joueurs, ia, reglages) {
    var M = global.EMOVIE_MISSION3, m = fmt.mission3, etat;
    if (m.jeu === 'culture') {
      var diff = reglages.difficulte === 'progressive' ? 0 : Number(reglages.difficulte);
      etat = M.creerCulture({ joueurs: joueurs, theme: m.theme,
        manches: reglages.manches, difficulteMax: diff > 0 ? diff : null, ia: ia });
    } else {
      etat = M.creerXI({ joueurs: joueurs, theme: m.theme, mode: reglages.mode,
        formation: reglages.formation, budget: reglages.budget, offres: 4, ia: ia });
    }
    ui.format = fmt.id; ui.univers = 'football';
    ui.m3Gen = (ui.m3Gen || 0) + 1;
    ui.m3 = { fmt: fmt, etat: etat, joueurs: joueurs, ia: ia, reglages: reglages,
      etape: 'passage', offreSel: null, offreCle: null, questionAvant: null };
    ecranMission3Local();
  }
  function ecranMission3Local() {
    if (!ui.m3) return;
    if (ui.m3.fmt.mission3.jeu === 'culture') ecranM3Culture();
    else ecranM3XI();
  }
  function quitterMission3Local() { ui.m3Gen = (ui.m3Gen || 0) + 1; ui.m3 = null; ouvrir(); }
  function htmlScoresM3Culture(etat) {
    return '<div class="m3-scores">' + etat.joueurs.map(function (j, i) {
      return '<span' + (i === etat.actif && etat.phase !== 'termine' ? ' class="actif"' : '') +
        '><b>' + esc(j.nom) + (j.estIA ? ' 🤖' : '') + '</b><strong>' + j.score +
        '</strong><small>' + j.bonnes + ' bonne' + (j.bonnes > 1 ? 's' : '') +
        (j.serie > 1 ? ' · série ' + j.serie + ' 🔥' : '') + '</small></span>';
    }).join('') + '</div>';
  }
  function ecranM3Culture() {
    var fmt = ui.m3.fmt, etat = ui.m3.etat, M = global.EMOVIE_MISSION3;
    var gen = ui.m3Gen;
    if (etat.phase === 'termine') {
      var cl = etat.classementFinal || M.classement(etat);
      var gagnants = cl.filter(function (x) { return x.score === cl[0].score; });
      var ff = montrer(htmlHeroMission3(fmt, '🏁 Culture terminée') +
        '<h2 class="m3-verdict">' + (gagnants.length > 1
          ? '🤝 Égalité entre ' + gagnants.map(function (x) { return esc(x.joueur); }).join(' et ') + ' !'
          : '🏆 ' + esc(cl[0].joueur) + ' gagne avec ' + cl[0].score + ' points !') + '</h2>' +
        '<ol class="classement-partie">' + cl.map(function (x) {
          return '<li><span>' + x.rang + '. ' + esc(x.joueur) + (x.estIA ? ' 🤖' : '') +
            ' <small>' + x.bonnes + '/' + x.reponses + ' bonnes · meilleure série ' +
            x.meilleureSerie + '</small></span><b>' + x.score + ' pts</b></li>';
        }).join('') + '</ol>' +
        '<button class="btn btn-creer" type="button" id="m3-revanche">Revanche, mêmes réglages</button>' +
        '<button class="suggestion" type="button" id="m3-reglages">Changer les réglages</button>' +
        '<button class="suggestion" type="button" id="m3-autre">Autre format</button>');
      ff.querySelector('#m3-revanche').onclick = function () {
        lancerMission3Local(fmt, ui.m3.joueurs, ui.m3.ia, ui.m3.reglages); };
      ff.querySelector('#m3-reglages').onclick = function () { ecranLobbyMission3(fmt); };
      ff.querySelector('#m3-autre').onclick = quitterMission3Local;
      return;
    }
    var joueur = etat.joueurs[etat.actif];
    var manche = Math.floor(etat.index / etat.joueurs.length) + 1;
    if (etat.phase === 'question' && joueur.estIA) {
      montrer(htmlHeroMission3(fmt, 'Manche ' + manche + '/' + etat.manches, true) +
        '<div class="m3-passage"><h2>🤖 ' + esc(joueur.nom) + ' réfléchit…</h2>' +
        '<p>Sa réponse arrive, sans tricher : elle se trompe parfois.</p></div>' +
        htmlScoresM3Culture(etat));
      setTimeout(function () {
        if (gen !== ui.m3Gen || !ui.m3) return;
        try { ui.m3.questionAvant = etat.questionCourante; M.jouerTourIA(etat); }
        catch (e) {}
        ui.m3.etape = 'revelation'; ecranM3Culture();
      }, 750);
      return;
    }
    if (etat.phase === 'question' && ui.m3.etape === 'passage' &&
        etat.joueurs.length > 1) {
      var fp = montrer(htmlHeroMission3(fmt, 'Manche ' + manche + '/' + etat.manches +
          ' · question ' + (etat.index + 1) + '/' + etat.total, true) +
        '<div class="m3-passage"><p class="c300-meta">📱 Passe le téléphone à</p>' +
        '<h2>' + esc(joueur.nom) + '</h2>' +
        '<p>Les autres regardent ailleurs : la question reste secrète.</p>' +
        '<button class="btn btn-creer" type="button" id="m3-cest-moi">C’est moi, montrer la question</button></div>' +
        htmlScoresM3Culture(etat) +
        '<button class="suggestion" type="button" id="m3-quitter">Quitter la partie</button>');
      fp.querySelector('#m3-cest-moi').onclick = function () {
        ui.m3.etape = 'question'; ecranM3Culture(); };
      fp.querySelector('#m3-quitter').onclick = quitterMission3Local;
      return;
    }
    if (etat.phase === 'question') {
      var q = etat.questionCourante;
      var indices = etat.indicesReveles || [];
      var corps = htmlHeroMission3(fmt, 'Manche ' + manche + '/' + etat.manches +
          ' · au tour de ' + joueur.nom, true) +
        '<article class="m3-question"><p class="m3-chips"><span>' + esc(q.categorie) +
        '</span><span>' + esc(M3_TYPES[q.type] || q.type) + '</span><span>' +
        '★'.repeat(q.difficulte) + ' ' + (q.difficulte * 100) + ' pts</span></p>' +
        '<h2>' + esc(texteJoueur(q.question)) + '</h2>' +
        (indices.length ? '<ul class="m3-indices">' + indices.map(function (x) {
          return '<li>🔎 ' + esc(texteJoueur(x)) + '</li>'; }).join('') + '</ul>' : '') +
        (q.type === 'mystere' && indices.length < (q.nbIndices || 0)
          ? '<button class="suggestion" type="button" id="m3-indice">🔎 ' +
            (indices.length ? 'Indice suivant' : 'Premier indice') +
            ' (−25 % de points)</button>' : '') +
        '</article>';
      if (q.type === 'qcm' || q.type === 'vf') {
        corps += '<div class="choix-partie m3-choix">' + (q.choix || []).map(function (c, i) {
          return '<button type="button" data-m3-choix="' + i + '">' + esc(c) + '</button>';
        }).join('') + '</div>';
      } else if (q.type === 'nombre') {
        corps += '<label>Ta réponse' + (q.unite ? ' en ' + esc(q.unite) : '') +
          '<input class="rech-input m3-reponse" id="m3-reponse" type="number" ' +
          'step="any" inputmode="decimal" autocomplete="off"></label>' +
          '<button class="btn btn-creer" type="button" id="m3-valider">Valider</button>';
      } else {
        corps += '<label>Ta réponse<input class="rech-input m3-reponse" id="m3-reponse" ' +
          'maxlength="80" autocomplete="off" placeholder="Écris ta réponse…"></label>' +
          '<button class="btn btn-creer" type="button" id="m3-valider">Valider</button>';
      }
      corps += '<p class="c300-erreur" id="m3-erreur" role="alert"></p>' +
        '<button class="suggestion" type="button" id="m3-passer">Je passe (0 point)</button>' +
        htmlScoresM3Culture(etat) +
        '<button class="suggestion" type="button" id="m3-quitter">Quitter la partie</button>';
      var f = montrer(corps);
      function repondre(valeur) {
        try {
          ui.m3.questionAvant = q;
          M.repondreCulture(etat, valeur);
          ui.m3.etape = 'revelation'; ecranM3Culture();
        } catch (e) { f.querySelector('#m3-erreur').textContent = '⚠️ ' + e.message; }
      }
      f.querySelectorAll('[data-m3-choix]').forEach(function (b) {
        b.onclick = function () { repondre((q.choix || [])[Number(b.dataset.m3Choix)]); }; });
      var valider = f.querySelector('#m3-valider');
      if (valider) valider.onclick = function () {
        var v = f.querySelector('#m3-reponse').value.trim();
        if (!v) { f.querySelector('#m3-erreur').textContent =
          '⚠️ Écris une réponse, ou passe.'; return; }
        repondre(q.type === 'nombre' ? Number(v.replace(',', '.')) : v);
      };
      var saisie = f.querySelector('#m3-reponse');
      if (saisie && saisie.addEventListener) saisie.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && valider) valider.click(); });
      var indice = f.querySelector('#m3-indice');
      if (indice) indice.onclick = function () {
        try { M.revelerIndice(etat); ecranM3Culture(); }
        catch (e) { f.querySelector('#m3-erreur').textContent = '⚠️ ' + e.message; } };
      f.querySelector('#m3-passer').onclick = function () {
        ui.m3.questionAvant = q;
        try { M.revelerCulture(etat); } catch (e) {}
        ui.m3.etape = 'revelation'; ecranM3Culture(); };
      f.querySelector('#m3-quitter').onclick = quitterMission3Local;
      return;
    }
    /* révélation */
    var corr = etat.correction || {};
    var qa = ui.m3.questionAvant || {};
    var dernier = etat.index + 1 >= etat.total;
    var fr = montrer(htmlHeroMission3(fmt, 'Manche ' + manche + '/' + etat.manches +
        ' · ' + esc(corr.joueur || joueur.nom), true) +
      '<article class="m3-question ' + (corr.correct ? 'm3-bonne' : 'm3-ratee') + '">' +
      '<h2>' + (corr.correct ? '✅ Bonne réponse !'
        : corr.part > 0 ? '🟡 Presque !' : '❌ Raté') + '</h2>' +
      '<p>' + esc(texteJoueur(qa.question || '')) + '</p>' +
      '<p>Réponse : <b>' + esc(corr.bonneReponse) +
      (qa.unite ? ' ' + esc(qa.unite) : '') + '</b>' +
      (corr.reponseDonnee != null && String(corr.reponseDonnee) !== String(corr.bonneReponse)
        ? '<br>Ta réponse : ' + esc(corr.reponseDonnee) : '') + '</p>' +
      (corr.explication ? '<p class="c300-meta">' +
        esc(texteJoueur(corr.explication)) + '</p>' : '') +
      '<p class="m3-points">+' + (corr.points || 0) + ' points</p></article>' +
      htmlScoresM3Culture(etat) +
      '<button class="btn btn-creer" type="button" id="m3-suivant">' +
      (dernier ? 'Voir le classement final ▶' : 'Question suivante ▶') + '</button>' +
      '<button class="suggestion" type="button" id="m3-quitter">Quitter la partie</button>');
    fr.querySelector('#m3-suivant').onclick = function () {
      try { M.suivantCulture(etat); } catch (e) {}
      ui.m3.etape = 'passage'; ecranM3Culture(); };
    fr.querySelector('#m3-quitter').onclick = quitterMission3Local;
  }
  function joueurM3ParId(theme, id) {
    var data = global.EMOVIE_MISSION3_DATA;
    var liste = (data && data.joueurs[theme]) || [];
    return liste.filter(function (j) { return j.id === id; })[0] || null;
  }
  function htmlTerrainsM3Local(etat) {
    return '<div class="xi-terrains-duo m3-terrains">' + etat.joueurs.map(function (j, ji) {
      var points = j.slots.map(function (s) {
        var p = s.joueurId ? joueurM3ParId(etat.theme, s.joueurId) : null;
        return { code: s.ligne, label: s.label, x: s.x, y: s.y,
          actif: ji === etat.actif && !p && etat.phase !== 'termine',
          nom: p && p.nom,
          detail: p ? 'note ' + p.noteJeu + ' · ' + p.valeurJeu : '' };
      });
      var places = j.slots.filter(function (s) { return s.joueurId; }).length;
      return htmlTerrainFootball(points,
        '⚽ ' + j.nom + (j.estIA ? ' 🤖' : '') + ' · ' + j.formation,
        etat.joueurs.length > 1);
    }).join('') + '</div>';
  }
  function htmlStatsJoueurM3(p) {
    var stats = [];
    if (p.titres != null) stats.push('🏆 ' + p.titres + ' titre' + (p.titres > 1 ? 's' : ''));
    if (p.buts != null) stats.push('⚽ ' + p.buts + ' buts');
    if (p.matchs != null) stats.push(p.matchs + ' matchs');
    if (p.participations && p.participations.length)
      stats.push('éditions ' + p.participations.join(', '));
    return stats.join(' · ');
  }
  function ecranM3XI() {
    var fmt = ui.m3.fmt, etat = ui.m3.etat, M = global.EMOVIE_MISSION3;
    var gen = ui.m3Gen;
    if (etat.phase === 'termine') {
      var verdict = etat.verdict || {};
      var cl = verdict.classement || M.classement(etat);
      var ff = montrer(htmlHeroMission3(fmt, '🏁 XI terminés · ' +
          (etat.mode === 'aveugle' ? 'à l’aveugle' : etat.mode)) +
        '<h2 class="m3-verdict">🏆 ' + esc((verdict.gagnants || []).join(' et ') ||
          (cl[0] && cl[0].joueur) || '') + ' gagne le XI !</h2>' +
        '<ol class="classement-partie">' + cl.map(function (x) {
          return '<li><span>' + esc(x.joueur) + ' <small>' + esc(x.mention || '') +
            ' · note ' + x.noteMoyenne + ' · alchimie ' + x.alchimie +
            (x.horsPoste ? ' · ' + x.horsPoste + ' hors poste' : '') +
            (x.budgetRestant != null ? ' · budget restant ' + x.budgetRestant : '') +
            '</small></span><b>' + x.total + ' pts</b></li>';
        }).join('') + '</ol>' + htmlTerrainsM3Local(etat) +
        '<button class="btn btn-creer" type="button" id="m3-revanche">Revanche, mêmes réglages</button>' +
        '<button class="suggestion" type="button" id="m3-reglages">Changer les réglages</button>' +
        '<button class="suggestion" type="button" id="m3-autre">Autre format</button>');
      ff.querySelector('#m3-revanche').onclick = function () {
        lancerMission3Local(fmt, ui.m3.joueurs, ui.m3.ia, ui.m3.reglages); };
      ff.querySelector('#m3-reglages').onclick = function () { ecranLobbyMission3(fmt); };
      ff.querySelector('#m3-autre').onclick = quitterMission3Local;
      return;
    }
    var joueur = etat.joueurs[etat.actif];
    var places = joueur.slots.filter(function (s) { return s.joueurId; }).length;
    if (joueur.estIA) {
      montrer(htmlHeroMission3(fmt, 'Tour de ' + joueur.nom + ' 🤖', true) +
        '<div class="m3-passage"><h2>🤖 ' + esc(joueur.nom) + ' compose…</h2>' +
        '<p>Elle choisit son joueur et son poste.</p></div>' +
        htmlTerrainsM3Local(etat));
      setTimeout(function () {
        if (gen !== ui.m3Gen || !ui.m3) return;
        try { M.jouerTourIA(etat); } catch (e) {}
        ui.m3.offreSel = null; ecranM3XI();
      }, 750);
      return;
    }
    var prop;
    try { prop = M.propositionXI(etat); }
    catch (e) {
      var fe = montrer(htmlHeroMission3(fmt, 'Oups') +
        '<p role="alert">⚠️ ' + esc(e.message) + '</p>' +
        '<button class="suggestion" type="button" id="m3-autre">Autre format</button>');
      fe.querySelector('#m3-autre').onclick = quitterMission3Local;
      return;
    }
    var cle = etat.tour + '-' + etat.actif + '-' +
      (prop.joueur ? prop.joueur.joueurId
        : (prop.offres || []).map(function (o) { return o.joueurId; }).join(','));
    if (ui.m3.offreCle !== cle) { ui.m3.offreCle = cle; ui.m3.offreSel = null; }
    var libres = joueur.slots.filter(function (s) { return !s.joueurId; });
    var offreSel = null;
    if (etat.mode === 'aveugle') offreSel = prop.joueur;
    else offreSel = (prop.offres || []).filter(function (o) {
      return o.joueurId === ui.m3.offreSel; })[0] || null;
    var corps = htmlHeroMission3(fmt, 'Au tour de ' + joueur.nom + ' · ' +
        (places + 1) + 'e joueur sur 11 · ' + joueur.formation, true) +
      '<div class="m3-scores">' + etat.joueurs.map(function (j, ji) {
        return '<span' + (ji === etat.actif ? ' class="actif"' : '') + '><b>' +
          esc(j.nom) + (j.estIA ? ' 🤖' : '') + '</b><strong>' +
          j.slots.filter(function (s) { return s.joueurId; }).length + '/11</strong>' +
          '<small>' + (etat.mode === 'budget' ? 'budget ' + j.budgetRestant + ' restant'
            : etat.mode === 'aveugle' ? j.refusRestants + ' refus restant' +
              (j.refusRestants > 1 ? 's' : '')
            : 'valeur ' + j.valeurTotale) + '</small></span>';
      }).join('') + '</div>';
    if (etat.mode === 'aveugle') {
      var p = prop.joueur;
      corps += '<article class="m3-carte-joueur"><p class="c300-meta">🙈 Joueur tiré au sort</p>' +
        '<h2>' + esc(p.nom) + '</h2><p>' + esc(M3_POSTES[p.poste] || p.poste) + ' · ' + esc(p.equipe) +
        ' · ' + esc(p.nationalite) + '</p><p class="c300-meta">' +
        esc(htmlStatsJoueurM3(p)) + '</p><p class="m3-chips"><span>note ' + p.noteJeu +
        '</span><span>valeur ' + p.valeurJeu + '</span></p>' +
        '<p>Choisis son poste sur ton terrain :</p></article>';
    } else {
      corps += '<h3>' + (etat.mode === 'budget'
          ? '💰 Tes offres · budget restant ' + joueur.budgetRestant
          : '🃏 Tes offres draft') + '</h3>' +
        (prop.secours ? '<p class="c300-indice">🆘 Secours budget : offre au prix ' +
          'plafonné pour pouvoir finir ton XI.</p>' : '') +
        '<div class="m3-offres">' + (prop.offres || []).map(function (o) {
          var sel = ui.m3.offreSel === o.joueurId;
          return '<button type="button" class="m3-offre' + (sel ? ' choisi' : '') +
            '" data-m3-offre="' + esc(o.joueurId) + '"><b>' + esc(o.nom) + '</b>' +
            '<span>' + esc(M3_POSTES[o.poste] || o.poste) + ' · ' + esc(o.equipe) + ' · ' +
            esc(o.nationalite) + '</span><small>' + esc(htmlStatsJoueurM3(o)) +
            '</small><span class="m3-chips"><span>note ' + o.noteJeu + '</span>' +
            (etat.mode === 'budget' ? '<span>prix ' + o.prix + '</span>'
              : '<span>valeur ' + o.valeurJeu + '</span>') +
            (o.secours ? '<span>🆘 secours</span>' : '') + '</span></button>';
        }).join('') + '</div>' +
        '<p class="c300-meta">' + (offreSel
          ? 'Maintenant, choisis le poste de ' + esc(offreSel.nom) + ' :'
          : 'Touche un joueur, puis son poste.') + '</p>';
    }
    corps += '<div class="m3-slots">' + libres.map(function (s) {
      var compatible = offreSel && offreSel.postes.indexOf(s.ligne) >= 0;
      return '<button type="button" data-m3-slot="' + esc(s.id) + '" class="' +
        (compatible ? 'compatible' : 'hors-poste') + '"' +
        (offreSel ? '' : ' disabled') + '>' + esc(s.label) +
        (offreSel && !compatible ? ' <small>hors poste</small>' : '') + '</button>';
    }).join('') + '</div>';
    if (etat.mode === 'aveugle')
      corps += '<button class="suggestion" type="button" id="m3-refuser"' +
        (joueur.refusRestants > 0 ? '' : ' disabled') + '>↩ Refuser ce joueur (' +
        joueur.refusRestants + ' refus restant' +
        (joueur.refusRestants > 1 ? 's' : '') + ')</button>';
    corps += '<p class="c300-erreur" id="m3-erreur" role="alert"></p>' +
      htmlTerrainsM3Local(etat) +
      '<button class="suggestion" type="button" id="m3-quitter">Quitter la partie</button>';
    var f = montrer(corps);
    function agir(action) {
      try { M.agirXI(etat, action); ui.m3.offreSel = null; ecranM3XI(); }
      catch (e) { f.querySelector('#m3-erreur').textContent = '⚠️ ' + e.message; }
    }
    f.querySelectorAll('[data-m3-offre]').forEach(function (b) {
      b.onclick = function () { ui.m3.offreSel = b.dataset.m3Offre; ecranM3XI(); }; });
    f.querySelectorAll('[data-m3-slot]').forEach(function (b) {
      b.onclick = function () {
        if (etat.mode === 'aveugle') agir({ type: 'placer', slotId: b.dataset.m3Slot });
        else if (ui.m3.offreSel) agir({ type: 'choisir',
          joueurId: ui.m3.offreSel, slotId: b.dataset.m3Slot });
      }; });
    var refuser = f.querySelector('#m3-refuser');
    if (refuser) refuser.onclick = function () { agir({ type: 'refuser' }); };
    f.querySelector('#m3-quitter').onclick = quitterMission3Local;
  }


  /* ---------- Objectif : Buts / Sélections / Trophées / Passes D ----------
     Local même téléphone prouvé. Pas de salon en ligne pour ce format :
     badge « Local seulement » honnête, aucun faux online. */
  function objectifApi() { return global.EMOVIE_OBJECTIF; }
  function ecranLobbyObjectif(fmt) {
    var O = objectifApi(), noms = joueursLocaux();
    var variantes = [['mix', '🎲 Mix', 'La variante change à chaque manche'],
      ['buts', '⚽ Buts', 'Buts en Ligue des champions'],
      ['selections', '🌍 Sélections', 'Sélections en équipe nationale'],
      ['trophees', '🏆 Trophées', 'Trophées collectifs en carrière'],
      ['passes', '🎯 Passes D', 'Passes décisives en Ligue des champions']];
    var f = montrer('<p class="c300-meta">⚽ Le stade · duel 1 contre 1 · 📱 même téléphone</p>' +
      '<h2 class="compose-titre">🎯 Objectif</h2>' +
      '<div class="compose-regle-flux"><span>1 · Objectif</span><b>→</b>' +
      '<span>2 · Draft 3 joueurs</span><b>→</b><span>3 · Le plus proche marque</span></div>' +
      '<p class="compose-sous">Exact = <b>2 points</b> · plus proche = <b>1 point</b> · premier à <b>3</b>.</p>' +
      '<div class="compose-modes obj-variantes" role="radiogroup" aria-label="Variante">' +
      variantes.map(function (v, i) {
        return '<button type="button" class="compose-mode' + (i === 0 ? ' actif' : '') +
          '" data-obj-variante="' + v[0] + '"><strong>' + v[1] + '</strong><span>' + v[2] + '</span></button>'; }).join('') + '</div>' +
      '<div class="compose-noms">' +
      '<label>Joueur 1<input class="rech-input" id="obj-nom1" maxlength="20" value="' + esc(noms[0] || 'Joueur 1') + '"></label>' +
      '<label>Joueur 2<input class="rech-input" id="obj-nom2" maxlength="20" value="' + esc(noms[1] || 'Joueur 2') + '"></label></div>' +
      '<p class="c300-erreur" id="obj-erreur" role="alert"></p>' +
      '<button class="btn btn-creer" type="button" id="obj-lancer">▶ Jouer</button>' +
      '<button class="suggestion" type="button" id="obj-retour">Retour</button>');
    var variante = 'mix';
    f.querySelectorAll('[data-obj-variante]').forEach(function (b) {
      b.onclick = function () { variante = b.dataset.objVariante;
        f.querySelectorAll('[data-obj-variante]').forEach(function (x) {
          x.classList.toggle('actif', x === b); }); }; });
    f.querySelector('#obj-retour').onclick = ouvrir;
    f.querySelector('#obj-lancer').onclick = function () {
      try {
        var joueurs = [f.querySelector('#obj-nom1').value.trim() || 'Joueur 1',
          f.querySelector('#obj-nom2').value.trim() || 'Joueur 2'];
        ui.objectif = O.creer({ joueurs: joueurs, variante: variante });
        ui.objectifFmt = fmt; ui.objectifRecherche = '';
        try { global.localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(joueurs)); } catch (e) {}
        ecranObjectif();
      } catch (e) { f.querySelector('#obj-erreur').textContent = '⚠️ ' + e.message; } };
  }
  function htmlScoresObjectif(s) {
    return '<div class="compose-budgets">' + s.joueurs.map(function (nom, j) {
      return '<span><b>' + esc(nom) + '</b><strong>' + s.points[j] + ' pt' +
        (s.points[j] > 1 ? 's' : '') + '</strong><small>premier à 3</small></span>'; }).join('') + '</div>';
  }
  function htmlSlotsObjectif(s, reveler) {
    return '<div class="obj-slots">' + s.joueurs.map(function (nom, j) {
      var cases = [0, 1, 2].map(function (k) {
        var x = s.choix[j][k];
        return '<article class="obj-slot' + (x ? ' plein' : '') + '">' +
          (x ? '<b>' + esc(x.nom) + '</b><small>' + esc(x.meta) + '</small>' +
            (reveler ? '<strong>' + x.valeur + '</strong>' : '<strong>?</strong>')
            : '<b>—</b><small>à choisir</small>') + '</article>'; }).join('');
      return '<section><h3>' + esc(nom) + (s.phase === 'choix' && s.tour === j ? ' · à toi' : '') +
        '</h3><div class="obj-slot-ligne">' + cases + '</div></section>'; }).join('') + '</div>';
  }
  function ecranObjectif() {
    var O = objectifApi(), s = ui.objectif, v = O.VARIANTES[s.variante];
    if (s.phase === 'fini' || s.phase === 'reveal') {
      var d = s.dernier;
      var fr = montrer('<p class="c300-meta">Manche ' + s.manche + ' · ' + v.icone + ' ' + esc(v.nom) + '</p>' +
        '<article class="compose-hero zero-hero"><div><h2>Objectif : ' + s.objectif + '</h2>' +
        '<p>' + esc(v.unite) + '</p></div></article>' +
        htmlSlotsObjectif(s, true) +
        '<div class="zero-ecarts">' + s.joueurs.map(function (nom, j) {
          return '<article' + (d.points[j] ? ' class="zero-point-manche"' : '') + '><b>' + esc(nom) +
            '</b><span>Total : ' + d.totaux[j] + '</span><strong>écart ' + d.ecarts[j] + '</strong>' +
            (d.points[j] ? '<span class="zero-badge-point">+' + d.points[j] + ' point' +
              (d.points[j] > 1 ? 's' : '') + (d.ecarts[j] === 0 ? ' · EXACT 🎯' : '') + '</span>' : '') +
            '</article>'; }).join('') + '</div>' +
        (d.egalite ? '<p class="zero-egalite">🤝 Égalité d’écart : point pour les deux !</p>' : '') +
        htmlScoresObjectif(s) +
        (s.phase === 'fini'
          ? '<h2>🏆 ' + esc(s.verdict.texte) + '</h2>' +
            '<button class="btn btn-creer" type="button" id="obj-revanche">Revanche</button>' +
            '<button class="suggestion" type="button" id="obj-autre">Autre format</button>'
          : '<button class="btn btn-creer" type="button" id="obj-suite">Manche suivante ▶</button>'));
      var suite = fr.querySelector('#obj-suite');
      if (suite) suite.onclick = function () { O.mancheSuivante(s); ui.objectifRecherche = ''; ecranObjectif(); };
      var rev = fr.querySelector('#obj-revanche');
      if (rev) rev.onclick = function () { ecranLobbyObjectif(ui.objectifFmt); };
      var autre = fr.querySelector('#obj-autre');
      if (autre) autre.onclick = ouvrir;
      return;
    }
    var q = norm(ui.objectifRecherche || '');
    var dispo = O.disponibles(s).filter(function (x) {
      return !q || norm(x.nom + ' ' + x.meta).indexOf(q) >= 0; });
    var f = montrer('<p class="c300-meta">Manche ' + s.manche + ' · ' + v.icone + ' ' + esc(v.nom) + '</p>' +
      '<article class="compose-hero zero-hero obj-hero"><div><h2>Objectif : ' + s.objectif + '</h2>' +
      '<p>' + esc(v.unite) + ' · total de tes 3 joueurs</p></div></article>' +
      htmlScoresObjectif(s) + htmlSlotsObjectif(s, false) +
      '<h3>À ' + esc(s.joueurs[s.tour]) + ' de choisir</h3>' +
      '<label>🔎 Chercher<input class="rech-input" id="obj-recherche" type="search" value="' +
        esc(ui.objectifRecherche || '') + '" placeholder="Nom ou club / pays"></label>' +
      '<p class="c300-erreur" id="obj-erreur" role="alert"></p>' +
      '<div class="obj-cartes">' + dispo.map(function (x) {
        return '<button type="button" class="obj-carte" data-obj-choix="' + esc(x.id) + '">' +
          '<span class="obj-initiales">' + esc(x.nom.split(' ').map(function (m) { return m[0]; }).slice(0, 2).join('')) + '</span>' +
          '<b>' + esc(x.nom) + '</b><small>' + esc(x.meta) + '</small><span>Choisir</span></button>'; }).join('') +
      (dispo.length ? '' : '<p>Aucun joueur trouvé.</p>') + '</div>' +
      '<button class="suggestion" type="button" id="obj-quitter">Quitter</button>');
    var rech = f.querySelector('#obj-recherche');
    rech.oninput = function () { ui.objectifRecherche = rech.value;
      var pos = rech.selectionStart; ecranObjectif();
      var r2 = document.querySelector('#obj-recherche');
      if (r2) { r2.focus(); try { r2.setSelectionRange(pos, pos); } catch (e) {} } };
    f.querySelectorAll('[data-obj-choix]').forEach(function (b) {
      b.onclick = function () {
        try { O.choisir(s, s.tour, b.dataset.objChoix); ui.objectifRecherche = ''; ecranObjectif(); }
        catch (e) { f.querySelector('#obj-erreur').textContent = '⚠️ ' + e.message; } }; });
    f.querySelector('#obj-quitter').onclick = ouvrir;
  }

  /* ---------- Le Joueur Parfait : Stats & Budget / Aveugle / Duel ----------
     Local même téléphone prouvé. Pas de salon en ligne pour ce format :
     badge « Local seulement » honnête, aucun faux online. */
  function parfaitApi() { return global.EMOVIE_PARFAIT; }
  function ecranLobbyParfait(fmt) {
    var noms = joueursLocaux();
    var variantes = [
      ['stats', 'football', '💰 Stats & Budget', '⚽ Le stade · 20 € · Vitesse, Finition, Passe, Dribble, Physique'],
      ['aveugle', 'football', '🙈 Draft à l’aveugle · Foot', 'Un joueur révélé, place-le sans voir la suite'],
      ['aveugle', 'anime', '🙈 Draft à l’aveugle · Anime', 'Un héros révélé, place-le sans voir la suite'],
      ['aveugle', 'cinema', '🙈 Draft à l’aveugle · Cinéma', 'Un personnage révélé, place-le sans voir la suite'],
      ['duel', 'anime', '★ Duel de postes · Anime', 'Choisis parmi 3 héros à chaque tour'],
      ['duel', 'cinema', '🎬 Duel de postes · Cinéma', 'Choisis parmi 3 personnages à chaque tour']];
    var f = montrer('<p class="c300-meta">👑 Duel 1 contre 1 · 📱 même téléphone</p>' +
      '<h2 class="compose-titre">👑 Le Joueur Parfait</h2>' +
      '<div class="compose-regle-flux"><span>1 · Un nom</span><b>→</b>' +
      '<span>2 · Une case</span><b>→</b><span>3 · Face-à-face</span></div>' +
      '<p class="compose-sous">5 cases chacun. Case gagnée = <b>1 point</b> · profil complet = <b>+2 bonus</b>.</p>' +
      '<div class="compose-modes obj-variantes" role="radiogroup" aria-label="Variante">' +
      variantes.map(function (v, i) {
        return '<button type="button" class="compose-mode' + (i === 0 ? ' actif' : '') +
          '" data-parfait-variante="' + v[0] + '" data-parfait-univers="' + v[1] +
          '"><strong>' + v[2] + '</strong><span>' + v[3] + '</span></button>'; }).join('') + '</div>' +
      '<div class="compose-noms">' +
      '<label>Joueur 1<input class="rech-input" id="parfait-nom1" maxlength="20" value="' + esc(noms[0] || 'Joueur 1') + '"></label>' +
      '<label>Joueur 2<input class="rech-input" id="parfait-nom2" maxlength="20" value="' + esc(noms[1] || 'Joueur 2') + '"></label></div>' +
      '<p class="c300-erreur" id="parfait-erreur" role="alert"></p>' +
      '<button class="btn btn-creer" type="button" id="parfait-lancer">▶ Jouer</button>' +
      '<button class="suggestion" type="button" id="parfait-retour">Retour</button>');
    var choix = variantes[0];
    f.querySelectorAll('[data-parfait-variante]').forEach(function (b, i) {
      b.onclick = function () { choix = variantes[i];
        f.querySelectorAll('[data-parfait-variante]').forEach(function (x) {
          x.classList.toggle('actif', x === b); }); }; });
    f.querySelector('#parfait-retour').onclick = ouvrir;
    f.querySelector('#parfait-lancer').onclick = function () {
      try {
        var joueurs = [f.querySelector('#parfait-nom1').value.trim() || 'Joueur 1',
          f.querySelector('#parfait-nom2').value.trim() || 'Joueur 2'];
        ui.parfait = parfaitApi().creer({ joueurs: joueurs, variante: choix[0], univers: choix[1] });
        ui.parfaitFmt = fmt; ui.parfaitChoix = null;
        try { global.localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(joueurs)); } catch (e) {}
        ecranParfait();
      } catch (e) { f.querySelector('#parfait-erreur').textContent = '⚠️ ' + e.message; } };
  }
  function htmlCasesParfait(s, reveler) {
    return '<div class="parfait-face">' + s.joueurs.map(function (nom, j) {
      return '<section><h3>' + esc(nom) +
        (s.variante === 'stats' ? ' · 💰 ' + s.budgets[j] + ' €' : '') +
        (s.phase === 'choix' && s.tour === j ? ' · à toi' : '') + '</h3>' +
        s.categories.map(function (cat, i) {
          var x = s.cases[j][i];
          var gagne = reveler && s.detail && s.detail[i].gagnant === j;
          var vote = reveler && s.votes && s.votes[i] === j;
          return '<article class="parfait-case' + (x ? ' plein' : '') +
            ((gagne || vote) ? ' gagne' : '') + '">' +
            '<small>' + cat.icone + ' ' + esc(cat.nom) + '</small>' +
            (x ? '<b>' + esc(x.nom) + '</b><small>' + esc(x.meta) + '</small>' +
              (s.variante === 'stats' && reveler ? '<strong>' + x.notes[cat.id] + '</strong>' : '')
              : '<b>—</b>') + '</article>'; }).join('') + '</section>'; }).join('') + '</div>';
  }
  function ecranParfait() {
    var P = parfaitApi(), s = ui.parfait;
    if (s.phase === 'vote' || s.phase === 'fini') {
      var f = montrer('<p class="c300-meta">👑 Face-à-face</p>' +
        '<h2 class="compose-titre">' + (s.phase === 'fini' ? '🏆 ' + esc(s.verdict.texte)
          : 'Qui gagne chaque case ?') + '</h2>' +
        htmlCasesParfait(s, true) +
        (s.phase === 'vote' ? s.categories.map(function (cat, i) {
          if (s.votes[i] !== null) return '';
          return '<div class="parfait-vote"><b>' + cat.icone + ' ' + esc(cat.nom) + '</b>' +
            '<button type="button" data-parfait-vote="' + i + ':0">' + esc(s.joueurs[0]) + '</button>' +
            '<button type="button" data-parfait-vote="' + i + ':-1">Égalité</button>' +
            '<button type="button" data-parfait-vote="' + i + ':1">' + esc(s.joueurs[1]) + '</button></div>';
        }).join('') : '<p class="compose-sous">Score : <b>' + s.points[0] + ' — ' + s.points[1] +
          '</b> (bonus profil complet inclus)</p>' +
          '<button class="btn btn-creer" type="button" id="parfait-revanche">Revanche</button>' +
          '<button class="suggestion" type="button" id="parfait-autre">Autre format</button>'));
      f.querySelectorAll('[data-parfait-vote]').forEach(function (b) {
        b.onclick = function () { var t = b.dataset.parfaitVote.split(':');
          P.voter(s, Number(t[0]), Number(t[1])); ecranParfait(); }; });
      var rev = f.querySelector('#parfait-revanche');
      if (rev) rev.onclick = function () { ecranLobbyParfait(ui.parfaitFmt); };
      var autre = f.querySelector('#parfait-autre');
      if (autre) autre.onclick = ouvrir;
      return;
    }
    var entites = s.variante === 'duel' ? s.choix3 : [s.proposition];
    var f2 = montrer('<p class="c300-meta">👑 Le Joueur Parfait · à ' + esc(s.joueurs[s.tour]) + ' de jouer</p>' +
      htmlCasesParfait(s, false) +
      '<h3>' + (s.variante === 'duel' ? 'Choisis un nom, puis sa case'
        : s.variante === 'aveugle' ? 'Place-le dans une case, sans voir la suite'
        : 'Achète-le pour une case, ou passe') + '</h3>' +
      '<div class="obj-cartes parfait-cartes">' + entites.map(function (x) {
        return '<button type="button" class="obj-carte' +
          (ui.parfaitChoix === x.id ? ' actif' : '') + '" data-parfait-entite="' + esc(x.id) + '">' +
          '<span class="obj-initiales">' + esc(x.nom.split(' ').map(function (m) { return m[0]; }).slice(0, 2).join('')) + '</span>' +
          '<b>' + esc(x.nom) + '</b><small>' + esc(x.meta) + '</small>' +
          (s.variante === 'stats' ? '<strong>' + x.cout + ' €</strong><small>' +
            s.categories.map(function (c) { return c.icone + ' ' + x.notes[c.id]; }).join(' · ') + '</small>' : '') +
          '</button>'; }).join('') + '</div>' +
      '<div class="parfait-actions">' + s.categories.map(function (cat, i) {
        return '<button type="button" data-parfait-case="' + i + '"' +
          (s.cases[s.tour][i] ? ' disabled' : '') + '>' + cat.icone + ' ' + esc(cat.nom) + '</button>';
      }).join('') + '</div>' +
      '<p class="c300-erreur" id="parfait-erreur" role="alert"></p>' +
      (s.variante !== 'duel' ? '<button class="suggestion" type="button" id="parfait-passer">Passer</button>' : '') +
      '<button class="suggestion" type="button" id="parfait-quitter">Quitter</button>');
    if (!ui.parfaitChoix && entites.length === 1) ui.parfaitChoix = entites[0].id;
    f2.querySelectorAll('[data-parfait-entite]').forEach(function (b) {
      b.onclick = function () { ui.parfaitChoix = b.dataset.parfaitEntite; ecranParfait(); }; });
    f2.querySelectorAll('[data-parfait-case]').forEach(function (b) {
      b.onclick = function () {
        try { P.assigner(s, s.tour, Number(b.dataset.parfaitCase), ui.parfaitChoix);
          ui.parfaitChoix = null; ecranParfait();
        } catch (e) { f2.querySelector('#parfait-erreur').textContent = '⚠️ ' + e.message; } }; });
    var passer = f2.querySelector('#parfait-passer');
    if (passer) passer.onclick = function () {
      try { P.passer(s, s.tour); ui.parfaitChoix = null; ecranParfait(); }
      catch (e) { f2.querySelector('#parfait-erreur').textContent = '⚠️ ' + e.message; } };
    f2.querySelector('#parfait-quitter').onclick = ouvrir;
  }

  function htmlGuideZero() {
    return '<details class="compose-guide"><summary>📖 Règles du jeu</summary><ul>' +
      '<li><b>But :</b> deviner le vrai nombre (buts, titres, épisodes, recettes… selon l’univers).</li>' +
      '<li><b>Réponses secrètes et simultanées :</b> chacun répond sur la même question sans voir la réponse de l’autre. Même téléphone : on se passe l’appareil, écran secret.</li>' +
      '<li><b>Point de manche :</b> le plus proche du vrai nombre marque <b>1 point</b>. Égalité d’écart : <b>1 point chacun</b>.</li>' +
      '<li><b>Écart total :</b> ton écart s’ajoute aussi à ton total (exact = +0). À égalité de points en fin de partie, le plus petit écart total gagne.</li>' +
      '<li><b>Manches réglables :</b> de 1 à 10, 3 par défaut. Révélation immédiate après les deux réponses, bouton suite pour enchaîner vite.</li>' +
      '<li><b>Solo contre l’IA 🤖 :</b> l’IA est étiquetée comme telle. Sa réponse est générée autour du vrai nombre avec un écart aléatoire : parfois proche, parfois loin. Ce n’est pas un faux joueur.</li>' +
      '<li><b>Duel en ligne 🌐 :</b> 2 joueurs, chacun son téléphone, mêmes règles, réponses secrètes côté serveur jusqu’à la révélation.</li>' +
      '</ul></details>';
  }
  function ecranLobbyZero(fmt) {
    var C = composeApi();
    montrer('<h2>🎯 Rapproche du Zéro</h2><p>Chargement…</p>');
    chargerPack(ui.univers, function () {
      var noms = joueursLocaux();
      var universNom = ui.univers === 'anime' ? '★ L’arène shōnen'
        : ui.univers === 'cinema' ? '🎬 La salle obscure' : '⚽ Le stade';
      var f = montrer(
        '<p class="c300-meta">' + universNom + ' · réponses secrètes</p>' +
        '<h2 class="compose-titre">🎯 Rapproche du Zéro</h2>' +
        '<p class="compose-sous">Devine le vrai nombre. Le plus proche marque 1 point de manche, ' +
        'ton écart s’ajoute au total. Égalité de manche : 1 point chacun.</p>' +
        '<div class="compose-exemple-zero"><b>Exemple</b><span>Manana a combien de buts en carrière ?</span>' +
        '<span>Joueur A : 30 · Joueur B : 80 · Vrai nombre : 50</span>' +
        '<span>A prend <b>+20</b> d’écart et <b>1 point</b>, B prend <b>+30</b>. Exact = +0.</span></div>' +
        '<div class="compose-modes" role="radiogroup" aria-label="Mode">' +
        '<button type="button" class="compose-mode actif" data-zero-mode="duel">' +
        '<strong>⚔️ Duel simultané</strong><span>2 joueurs, même téléphone. Réponses secrètes sur la même question, révélation immédiate.</span></button>' +
        '<button type="button" class="compose-mode" data-zero-mode="ia">' +
        '<strong>🤖 Solo contre l’IA</strong><span>Tu réponds, l’IA 🤖 répond aussi (écart aléatoire autour du vrai nombre). Pas un faux joueur.</span></button></div>' +
        '<div class="compose-noms">' +
        '<label>Joueur 1<input class="rech-input" id="zero-nom1" maxlength="20" value="' +
        esc(noms[0] || 'Joueur 1') + '"></label>' +
        '<label id="zero-nom2-zone">Joueur 2<input class="rech-input" id="zero-nom2" maxlength="20" value="' +
        esc(noms[1] || 'Joueur 2') + '"></label></div>' +
        '<label>Manches<select class="rech-input" id="zero-tours">' +
        [1, 2, 3, 4, 5, 7, 10].map(function (n) {
          return '<option value="' + n + '"' + (n === 3 ? ' selected' : '') + '>' +
            n + (n === 1 ? ' manche éclair' : ' manches') + '</option>'; }).join('') +
        '</select></label>' +
        htmlGuideZero() +
        '<p class="c300-erreur" id="zero-erreur" role="alert"></p>' +
        '<button class="btn btn-creer" type="button" id="zero-lancer">▶ Jouer</button>' +
        htmlSectionOnlineDuel('zero', noms[0], '') +
        '<button class="suggestion" type="button" id="zero-retour">Retour</button>');
      var modeChoisi = 'duel';
      function majReglagesOnlineZero() {
        var z = f.querySelector('#zero-on-reglages');
        if (z) z.textContent = 'Réglages du salon : Rapproche du Zéro · ' + universNom +
          ' · ' + f.querySelector('#zero-tours').value +
          ' manches, réponses secrètes simultanées. L’hôte pourra encore changer les manches dans le salon.';
      }
      majReglagesOnlineZero();
      f.querySelector('#zero-tours').onchange = majReglagesOnlineZero;
      f.querySelectorAll('[data-zero-mode]').forEach(function (b) {
        b.onclick = function () { modeChoisi = b.dataset.zeroMode;
          f.querySelectorAll('[data-zero-mode]').forEach(function (x) {
            x.classList.toggle('actif', x === b); });
          f.querySelector('#zero-nom2-zone').style.display =
            modeChoisi === 'duel' ? '' : 'none'; }; });
      f.querySelector('#zero-retour').onclick = ouvrir;
      f.querySelector('#zero-lancer').onclick = function () {
        var joueurs = [f.querySelector('#zero-nom1').value.trim() || 'Joueur 1'];
        if (modeChoisi === 'duel')
          joueurs.push(f.querySelector('#zero-nom2').value.trim() || 'Joueur 2');
        try {
          ui.zero = C.creerPartieZero({ joueurs: joueurs, univers: ui.univers,
            mode: modeChoisi,
            tours: Number(f.querySelector('#zero-tours').value),
            questions: C.questionsZero(ui.univers) });
          ui.zeroFmt = fmt; ui.zeroPret = false;
          try { global.localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(joueurs)); } catch (e) {}
          ecranZero();
        } catch (e) { f.querySelector('#zero-erreur').textContent = '⚠️ ' + e.message; }
      };
      brancherOnlineDuel(f, 'zero', fmt, function () {
        return { jeu: 'zero', univers: ui.univers,
          tours: Number(f.querySelector('#zero-tours').value) || 3 }; });
    });
  }
  function htmlScoresZero(s) {
    return '<div class="compose-budgets">' + s.joueurs.map(function (nom, j) {
      return '<span><b>' + esc(nom) + '</b><strong>' + (s.points ? s.points[j] : 0) +
        ' pt' + ((s.points && s.points[j] > 1) ? 's' : '') + '</strong><small>écart total ' +
        s.scores[j] + '</small></span>'; }).join('') + '</div>';
  }
  function ecranZero() {
    var C = composeApi(), s = ui.zero;
    if (s.phase === 'fini') {
      var ff = montrer('<p class="c300-meta">🎯 Rapproche du Zéro · fini</p>' +
        '<h2>🏆 ' + esc(s.verdict.texte) + '</h2>' + htmlScoresZero(s) +
        '<button class="btn btn-creer" type="button" id="zero-revanche">Revanche</button>' +
        '<button class="suggestion" type="button" id="zero-autre">Autre format</button>');
      ff.querySelector('#zero-revanche').onclick = function () { ecranLobbyZero(ui.zeroFmt); };
      ff.querySelector('#zero-autre').onclick = ouvrir;
      return;
    }
    if (s.phase === 'reveal') {
      var d = s.dernier, q = d.question;
      var fr = montrer('<p class="c300-meta">Manche ' + (s.tour + 1) + '/' + s.tours +
        ' · révélation</p>' +
        '<article class="compose-hero zero-hero"><div><h2>' + q.valeur + ' ' + esc(q.unite) + '</h2>' +
        '<p>' + esc(texteJoueur(q.question)) + '</p>' +
        (q.explication ? '<small>' + esc(texteJoueur(q.explication)) + '</small>' : '') + '</div></article>' +
        (d.egalite ? '<p class="zero-egalite">🤝 Égalité de manche : 1 point chacun !</p>' : '') +
        '<div class="zero-ecarts">' + s.joueurs.map(function (nom, j) {
          var point = d.points && d.points[j];
          return '<article' + (point ? ' class="zero-point-manche"' : '') + '><b>' + esc(nom) +
            '</b><span>Réponse : ' + d.reponses[j] + '</span><strong>+' + d.ecarts[j] +
            '</strong>' + (point ? '<span class="zero-badge-point">+1 point</span>' : '') +
            '</article>'; }).join('') + '</div>' +
        htmlScoresZero(s) +
        '<button class="btn btn-creer" type="button" id="zero-suite">' +
        (s.tour + 1 >= s.tours ? 'Voir le verdict ▶' : 'Manche suivante ▶') + '</button>');
      fr.querySelector('#zero-suite').onclick = function () {
        C.tourSuivantZero(s); ui.zeroPret = false; ecranZero(); };
      return;
    }
    var j = s.repondant, q2 = s.questions[s.tour];
    if (s.mode === 'duel' && s.joueurs.length === 2 && !ui.zeroPret) {
      var fp = montrer('<div class="soiree-pass"><p>📱 Passe le téléphone à</p><h2>' +
        esc(s.joueurs[j]) + '</h2><p>Réponse secrète, les autres regardent ailleurs.</p>' +
        '<button class="btn btn-creer" type="button" id="zero-pret">Je suis ' +
        esc(s.joueurs[j]) + ', je suis prêt</button></div>');
      fp.querySelector('#zero-pret').onclick = function () { ui.zeroPret = true; ecranZero(); };
      return;
    }
    var f = montrer('<p class="c300-meta">Manche ' + (s.tour + 1) + '/' + s.tours +
      ' · à ' + esc(s.joueurs[j]) +
      (s.mode === 'ia' ? ' · contre l’IA 🤖' : '') + '</p>' + htmlScoresZero(s) +
      '<article class="compose-hero zero-hero"><div><h2>' + esc(texteJoueur(q2.question)) + '</h2>' +
      '<p>Le plus proche du vrai nombre marque 1 point et prend le plus petit écart.</p></div></article>' +
      '<label>Ta réponse en ' + esc(q2.unite || 'nombre') +
      '<input class="rech-input zero-reponse" id="zero-reponse" type="number" min="0" step="any" inputmode="decimal"></label>' +
      '<p class="c300-erreur" id="zero-erreur" role="alert"></p>' +
      '<button class="btn btn-creer" type="button" id="zero-valider">' +
      (s.mode === 'ia' ? 'Valider — l’IA répond aussi' : 'Valider en secret') + '</button>' +
      '<button class="suggestion" type="button" id="zero-quitter">Quitter</button>');
    f.querySelector('#zero-quitter').onclick = ouvrir;
    f.querySelector('#zero-valider').onclick = function () {
      try { C.repondreZero(s, j, Number(f.querySelector('#zero-reponse').value));
        ui.zeroPret = false; ecranZero(); }
      catch (e) { f.querySelector('#zero-erreur').textContent = '⚠️ ' + e.message; } };
    var saisie = f.querySelector('#zero-reponse');
    if (saisie) saisie.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') f.querySelector('#zero-valider').click(); });
  }


  function ecranRevealXI() {
    var s = ui.session, slot = ui.xiReveal, t = s.challenge.xi[slot];
    var pris = s.reponses.filter(function (r) { return r.prompt.slot === slot; })
      .map(function (r) { return Number(r.action.choix); });
    var manques = t.options.filter(function (_, k) { return pris.indexOf(k) < 0; });
    var f = montrer('<p class="c300-meta">🧩 XI à l’aveugle · poste ' +
      (slot + 1) + '/11</p><h2>✨ Révélation — ' + esc(t.label) + '</h2>' +
      '<div class="xi-terrains-duo">' + s.joueurs.map(function (nom, j) {
        return htmlTerrainXI(slotsLocauxXI(s, j, slot), slot,
          '⚽ ' + nom, s.joueurs.length > 1); }).join('') + '</div>' +
      '<div class="zero-ecarts">' + s.joueurs.map(function (nom, j) {
        var e = slotsLocauxXI(s, j, slot)[slot] || {};
        return '<article><b>' + esc(nom) + '</b><span>' + esc(e.nom || '—') +
          '</span><strong>' + esc(e.valeur) + ' M€</strong><small>' +
          esc(e.club || '') + ' · ' + esc(e.annee || '') + '</small></article>';
      }).join('') + '</div>' +
      (manques.length ? '<h3>Ce que vous avez manqué</h3><ul class="liste-joueurs">' +
        manques.map(function (e) { return '<li>' + esc(e.nom) + ' · ' +
          esc(e.club) + ' · ' + e.valeur + ' M€ · ' + e.annee + '</li>'; })
          .join('') + '</ul>' : '') +
      '<button class="btn btn-creer" type="button" id="xi-reveal-suite">' +
      (slot >= 10 ? 'Voir le verdict ▶' : 'Poste suivant ▶') + '</button>');
    f.querySelector('#xi-reveal-suite').onclick = function () {
      ui.xiReveal = null; ecranPartie(); };
  }

  function ecranPartie() {
    var s = ui.session;
    if (s.phase === 'final' || (s.fini && s.phase === 'reveal' && s._scoreVu)) return ecranScore();
    if (s.phase === 'reveal') {
      var terrainsFin = s.format.id === 'xi-aveugle'
        ? '<div class="xi-terrains-duo">' + s.joueurs.map(function (nom, j) {
            return htmlTerrainXI(slotsLocauxXI(s, j, 10), -1,
              '⚽ ' + nom, s.joueurs.length > 1); }).join('') + '</div>'
        : (s.format.id === 'equipe-lettre' && s.univers === 'football'
          ? '<div class="xi-terrains-duo compose-terrains">' + s.joueurs.map(function (nom, j) {
              var rep = s.reponses.filter(function (r) {
                return r.joueur === j && r.action && r.action.texte; }).pop();
              var noms = rep ? String(rep.action.texte).split(',')
                .map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 5) : [];
              return htmlTerrainCompose(noms.map(function (n) {
                  return { id: n, label: n, poste: '', posteLabel: 'Five lettre' }; }),
                {}, 5, '⚽ Five de ' + nom, s.joueurs.length > 1, null);
            }).join('') + '</div>' : '');
      var f0 = montrer('<p class="c300-meta">Manche ' + s.manche + '/' + s.manches + '</p>' +
        '<h2>✨ Révélation</h2>' + terrainsFin + '<p>' + esc(s.dernierDetail) + '</p>' + htmlClassement(s) +
        '<button class="btn btn-creer" type="button" id="soiree-suite">' +
        (s.fini ? 'Voir le score final' : 'Manche suivante') + '</button>');
      f0.querySelector('#soiree-suite').onclick = function () {
        if (s.fini) { s._scoreVu = true; ecranScore(); } else { mancheSuivante(s); ecranPartie(); } };
      return;
    }
    var p = s.prompt, nom = s.joueurs[p.joueur];
    if (s.phase === 'pass') {
      var f1 = montrer('<div class="soiree-pass"><p>📱 Passe le téléphone à</p><h2>' + esc(nom) + '</h2>' +
        '<p>Les autres regardent ailleurs : écran secret, anti-triche local.</p>' +
        '<button class="btn btn-creer" type="button" id="soiree-pret">Je suis ' + esc(nom) + ', je suis prêt</button></div>');
      f1.querySelector('#soiree-pret').onclick = function () { commencerTour(s); ecranPartie(); };
      return;
    }
    ui.selection = []; ui.ordre = [];
    var estXI = s.format.id === 'xi-aveugle';
    var corps = '<p class="c300-meta">Manche ' + s.manche + '/' + s.manches + ' · au tour de <b>' + esc(nom) + '</b>' +
      ' · ⏱ ' + s.chronoSec + ' s conseillées</p><h2>' + esc(p.titre) + '</h2><p>' + esc(p.corps) + '</p>';
    if (estXI) corps += htmlTerrainXI(slotsLocauxXI(s, p.joueur, p.slot - 1),
      p.slot, '⚽ XI de ' + nom);
    if (p.kind === 'bid') corps += '<label>Enchère (budget ' + p.budget + ')<input class="rech-input" id="soiree-valeur" type="number" min="0" max="' + p.budget + '" value="0"></label>';
    else if (p.kind === 'assign') corps += '<div class="choix-partie">' + p.slots.map(function (slot, i) {
      return '<button type="button" data-soiree-slot="' + i + '">' + esc(slot) + '</button>'; }).join('') + '</div>';
    else if (p.kind === 'choice' || p.kind === 'vote' || p.kind === 'gift') {
      if (estXI) {
        var priseLocale = s.reponses.filter(function (r) {
          return r.prompt.slot === p.slot; })[0];
        corps += '<div class="duel-cartes">' +
          s.challenge.xi[p.slot].options.map(function (c, i) {
            return htmlCarteXI(c, i, { attr: 'data-soiree-choix',
              poste: s.challenge.xi[p.slot].pos,
              prise: priseLocale ? Number(priseLocale.action.choix) : null,
              budgetRestant: s.xiBudget ? s.xiBudgets[p.joueur] : null,
              reserve: 11 - p.slot - 1 }); }).join('') + '</div>' +
          (priseLocale ? '<p class="c300-indice">🔒 ' +
            esc(s.joueurs[priseLocale.joueur]) +
            ' a déjà verrouillé une carte : elle est bloquée pour toi.</p>' : '') +
          (s.xiBudget ? '<p class="c300-meta">💰 Budget restant : <b>' +
            Math.round(s.xiBudgets[p.joueur]) + ' M€</b> · postes restants : ' +
            (11 - p.slot) + '</p>' : '');
      } else corps += '<div class="choix-partie">' + p.items.map(function (e) {
        return '<button type="button" data-soiree-choix="' + esc(e.id) + '">' +
          esc(e.label) + '</button>'; }).join('') + '</div>';
    }
    else if (p.kind === 'numeric') corps += '<label>Estimation ' + esc(p.unite || '') +
      '<input class="rech-input" id="soiree-valeur" type="number" min="' + p.min + '" max="' + p.max + '"></label>';
    else if (p.kind === 'risk') corps += '<label>Estimation<input class="rech-input" id="soiree-valeur" type="number"></label>' +
      '<label>Mise en points de jeu (banque ' + s.banque[p.joueur] + ')<input class="rech-input" id="soiree-mise" type="number" min="0" max="' + s.banque[p.joueur] + '" value="50"></label>';
    else if (p.connexions)
      corps += '<div class="cx-barre"><span>' + esc(p.difficulte || '⭐⭐⭐') + '</span>' +
        '<span id="cx-compteur">0 / 4</span><span id="cx-chrono">⏱ 45</span></div>' +
        '<div class="cx-jauge"><i id="cx-jauge"></i></div>' +
        '<div class="cx-grille">' + p.items.map(function (e) {
          return '<button type="button" class="cx-carte" data-soiree-item="' + esc(e.id) +
            '" aria-pressed="false">' + htmlVisuelCompose(e, true) +
            '<b>' + esc(e.label) + '</b><span class="cx-check">✓</span></button>'; }).join('') + '</div>' +
        '<div class="cx-indices"><button type="button" class="suggestion" id="cx-indice">💡 Indice</button>' +
        '<p class="c300-indice" id="cx-indice-texte"></p></div>' +
        '<p class="c300-indice" id="soiree-selection">Touche 4 cartes.</p>';
    else if (p.kind === 'select' || p.kind === 'pick' || p.kind === 'order')
      corps += '<div class="choix-partie">' + p.items.map(function (e) {
        return '<button type="button" data-soiree-item="' + esc(e.id) + '">' + esc(e.label) +
          (e.meta ? '<br><small>' + esc(texteJoueur(e.meta)) + '</small>' : '') +
          (e.cout ? '<br><small>coût ' + e.cout + '</small>' : '') + '</button>'; }).join('') + '</div>' +
        '<p class="c300-indice" id="soiree-selection">Sélection : —</p>';
    else if (p.kind === 'draw') corps += '<canvas id="soiree-canvas" width="640" height="420" aria-label="Zone de dessin"></canvas>' +
      '<button class="suggestion" type="button" id="soiree-effacer">Effacer</button>' +
      '<label>Ou indice texte si dessin impossible<input class="rech-input" id="soiree-texte" maxlength="60"></label>';
    else corps += '<label>Ta réponse<input class="rech-input" id="soiree-texte" maxlength="160" autocomplete="off"></label>';
    corps += '<p class="c300-erreur" id="soiree-erreur" role="alert"></p>' +
      (['assign', 'choice', 'vote', 'gift'].indexOf(p.kind) < 0
        ? '<button class="btn btn-creer" type="button" id="soiree-valider">Valider</button>' : '') +
      ' <button class="suggestion" type="button" id="soiree-quitter">Quitter</button>';
    var f = montrer(corps);
    f.querySelector('#soiree-quitter').onclick = ouvrir;
    function envoyer(action) { try {
        var slotAvant = p.slot;
        soumettre(s, p.joueur, action);
        if (estXI && (s.phase === 'reveal' ||
            (s.prompt && s.prompt.slot > slotAvant))) {
          ui.xiReveal = slotAvant; ecranRevealXI(); return; }
        ecranPartie(); }
      catch (e) { f.querySelector('#soiree-erreur').textContent = '⚠️ ' + e.message; } }
    f.querySelectorAll('[data-soiree-slot]').forEach(function (b) {
      b.onclick = function () { envoyer({ slot: Number(b.dataset.soireeSlot) }); }; });
    f.querySelectorAll('[data-soiree-choix]').forEach(function (b) {
      b.onclick = function () { envoyer({ choix: b.dataset.soireeChoix }); }; });
    if (p.connexions) {
      ui.cxIndices = 0;
      var btnIndice = f.querySelector('#cx-indice');
      if (btnIndice) btnIndice.onclick = function () {
        ui.cxIndices = Math.min(2, (ui.cxIndices || 0) + 1);
        f.querySelector('#cx-indice-texte').textContent =
          ui.cxIndices === 1 ? p.indice1 : p.indice1 + ' · ' + p.indice2;
        if (ui.cxIndices >= 2) btnIndice.disabled = true; };
      var reste = 45, jauge = f.querySelector('#cx-jauge'), chronoEl = f.querySelector('#cx-chrono');
      if (ui.cxTimer) clearInterval(ui.cxTimer);
      ui.cxTimer = setInterval(function () { reste--;
        if (chronoEl) chronoEl.textContent = '⏱ ' + Math.max(0, reste);
        if (jauge) jauge.style.width = Math.max(0, reste / 45 * 100) + '%';
        if (reste <= 0) { clearInterval(ui.cxTimer);
          while (ui.selection.length < p.taille) {
            var libre = p.items.filter(function (e) { return ui.selection.indexOf(e.id) < 0; })[0];
            if (!libre) break; ui.selection.push(libre.id); }
          envoyer({ selection: ui.selection.slice(), indices: ui.cxIndices || 0 }); } }, 1000);
    }
    f.querySelectorAll('[data-soiree-item]').forEach(function (b) {
      b.onclick = function () { var id = b.dataset.soireeItem;
        if (p.kind === 'order') { if (ui.ordre.indexOf(id) < 0) ui.ordre.push(id); }
        else { var i = ui.selection.indexOf(id);
          if (i >= 0) ui.selection.splice(i, 1); else if (ui.selection.length < p.taille) ui.selection.push(id); }
        b.classList.toggle('choisi', ui.selection.indexOf(id) >= 0 || ui.ordre.indexOf(id) >= 0);
        b.setAttribute('aria-pressed', ui.selection.indexOf(id) >= 0 ? 'true' : 'false');
        var cpt = f.querySelector('#cx-compteur');
        if (cpt) cpt.textContent = ui.selection.length + ' / ' + p.taille;
        var labels = {}; p.items.forEach(function (e) { labels[e.id] = e.label; });
        f.querySelector('#soiree-selection').textContent = 'Sélection : ' +
          (p.kind === 'order' ? ui.ordre : ui.selection).map(function (x) { return labels[x]; }).join(' → '); }; });
    var canvas = f.querySelector('#soiree-canvas');
    if (canvas) { var ctx = canvas.getContext('2d'); ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.strokeStyle = '#FFF7ED'; var dessin = false;
      canvas.addEventListener('pointerdown', function (e) { dessin = true; ctx.beginPath();
        var r = canvas.getBoundingClientRect();
        ctx.moveTo((e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height); });
      canvas.addEventListener('pointermove', function (e) { if (!dessin) return;
        var r = canvas.getBoundingClientRect();
        ctx.lineTo((e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height); ctx.stroke(); });
      canvas.addEventListener('pointerup', function () { dessin = false; });
      f.querySelector('#soiree-effacer').onclick = function () { ctx.clearRect(0, 0, canvas.width, canvas.height); }; }
    var valider = f.querySelector('#soiree-valider');
    if (valider) valider.onclick = function () {
      if (p.kind === 'bid') return envoyer({ bid: Number(f.querySelector('#soiree-valeur').value) });
      if (p.kind === 'numeric') return envoyer({ valeur: Number(f.querySelector('#soiree-valeur').value) });
      if (p.kind === 'risk') return envoyer({ valeur: Number(f.querySelector('#soiree-valeur').value),
        mise: Number(f.querySelector('#soiree-mise').value) });
      if (p.kind === 'select' || p.kind === 'pick') { if (ui.cxTimer) clearInterval(ui.cxTimer); return envoyer({ selection: ui.selection.slice(), indices: ui.cxIndices || 0 }); }
      if (p.kind === 'order') return envoyer({ selection: ui.ordre.slice() });
      if (p.kind === 'draw') return envoyer({ dessin: canvas ? canvas.toDataURL('image/png') : null,
        texte: f.querySelector('#soiree-texte').value });
      return envoyer({ texte: f.querySelector('#soiree-texte').value });
    };
  }
  function htmlClassement(s) {
    return '<ol class="classement-partie">' + classement(s).map(function (x) {
      return '<li><span>' + x.rang + '. ' + esc(x.pseudo) + '</span><b>' + x.score + ' pts</b></li>'; }).join('') + '</ol>';
  }
  function ecranScore() {
    var s = ui.session, cl = classement(s);
    var f = montrer('<h2>🏆 ' + esc(cl[0].pseudo) + ' remporte la soirée !</h2>' + htmlClassement(s) +
      '<p>Revanche immédiate, même groupe, nouveau tirage. Pause conseillée après deux soirées : la rétention vient du groupe, pas de l’addiction.</p>' +
      '<button class="btn btn-creer" type="button" id="soiree-revanche">Revanche</button> ' +
      '<button class="suggestion" type="button" id="soiree-autre">Autre format</button> ' +
      '<button class="fermer" type="button" id="soiree-fermer">Fermer</button>');
    f.querySelector('#soiree-revanche').onclick = function () {
      ui.session = creerSession({ format: s.format.id, univers: s.univers, joueurs: s.joueurs,
        deck: s.deck, manches: s.manches }); ecranPartie(); };
    f.querySelector('#soiree-autre').onclick = ouvrir;
    f.querySelector('#soiree-fermer').onclick = fermer;
    try { var h = JSON.parse(global.localStorage.getItem('emovie-soiree-historique') || '[]');
      h.unshift({ date: new Date().toISOString(), format: s.format.id, univers: s.univers, classement: cl });
      global.localStorage.setItem('emovie-soiree-historique', JSON.stringify(h.slice(0, 30))); } catch (e) {}
  }

  /* ---------- online Supabase, aucun faux salon ---------- */
  /* Erreurs joueur traduites : jamais de code serveur brut. */
  function erreurJoueur(err) {
    var brut = String((err && (err.message || err.msg || err.hint)) || err || '');
    var bas = brut.toLowerCase(), statut = err && err.statut;
    if (statut === 404 || /pgrst202|schema cache|could not find the function|does not exist/.test(bas))
      return 'En ligne bientôt pour ce jeu. Réessaie plus tard ou joue en local.';
    if (/failed to fetch|network|load failed/.test(bas))
      return 'Connexion impossible pour le moment, réessaie dans un instant.';
    if (statut === 429 || bas.indexOf('rate limit') >= 0 || bas.indexOf('trop de tentatives') >= 0)
      return 'Trop de tentatives, attends une minute puis réessaie.';
    if (statut === 401 || statut === 403 || /jwt|invalid refresh|refresh token|session.*expir/.test(bas))
      return 'Ta session a expiré, reconnecte-toi.';
    if (/duplicate key|violates|constraint|column|syntax|permission denied|row-level/.test(bas))
      return 'Oups, ça n’a pas marché. Réessaie dans un instant.';
    if (/[àâéèêëîïôöùûüç]/i.test(brut) ||
        /^(salon|joueur|action|pas assez|tous les|il faut|ce salon|partie|pseudo|code|connexion requise|en ligne|compose|configure|prompt|ce n’est pas|aucune)/i.test(brut))
      return brut;
    return 'Oups, ça n’a pas marché. Réessaie dans un instant.';
  }
  function sessionLiee(sess) { return !!(sess && sess.user &&
    (sess.user.email || (sess.user.identities || []).length ||
     sess.user.is_anonymous === false)); }
  function lireSession() {
    try { return JSON.parse(global.localStorage.getItem('emovie-online-session') || 'null'); }
    catch (e) { return null; }
  }
  function sessionValide(sess) { return !!(sess && sess.access_token && sess.expires_at &&
    sess.expires_at * 1000 > Date.now() + 60000); }
  /* Auth partagée : window.EMOVIE_AUTH si présent, sinon session relue
     dans localStorage à chaque auth. Refresh dédupliqué. Jamais de nouvel
     invité si une session existe et que son refresh échoue. */
  var authEnCours = null;
  function authOnline() {
    if (authEnCours) return authEnCours;
    authEnCours = (async function () {
      var A = global.EMOVIE_AUTH;
      if (A) {
        var fn = typeof A === 'function' ? A
          : (A.auth || A.assurerSession || A.getSession || A.session);
        if (fn) {
          var res = await fn.call(A);
          var sess = res && (res.session || res);
          if (sess && sess.access_token) {
            if (sess.user && sess.user.id) ui.onlineMe = sess.user.id;
            return sess;
          }
          var relue = lireSession();
          if (sessionValide(relue)) {
            if (relue.user && relue.user.id) ui.onlineMe = relue.user.id;
            return relue;
          }
          if (!relue) throw new Error('Ta session a expiré, reconnecte-toi.');
        }
      }
      var session = lireSession(); // relue à chaque auth
      if (sessionValide(session)) {
        if (session.user && session.user.id) ui.onlineMe = session.user.id;
        return session;
      }
      if (session && session.refresh_token) {
        var rr = null;
        try {
          rr = await fetch(QIDUEL_ONLINE.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', {
            method: 'POST', headers: { apikey: QIDUEL_ONLINE.publishableKey,
              'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: session.refresh_token }) });
        } catch (e) {}
        if (rr && rr.ok) {
          var s2 = await rr.json();
          try { global.localStorage.setItem('emovie-online-session', JSON.stringify(s2)); } catch (e) {}
          if (s2.user && s2.user.id) ui.onlineMe = s2.user.id;
          return s2;
        }
        throw new Error(sessionLiee(session)
          ? 'Ta session a expiré, reconnecte-toi.'
          : 'Connexion impossible pour le moment, réessaie dans un instant.');
      }
      if (session) throw new Error('Ta session a expiré, reconnecte-toi.');
      var r;
      try {
        r = await fetch(QIDUEL_ONLINE.supabaseUrl + '/auth/v1/signup', { method: 'POST',
          headers: { apikey: QIDUEL_ONLINE.publishableKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: {} }) });
      } catch (e) { throw new Error('Connexion impossible pour le moment, réessaie dans un instant.'); }
      if (!r.ok) throw new Error('Connexion impossible pour le moment, réessaie dans un instant.');
      var s3 = await r.json();
      try { global.localStorage.setItem('emovie-online-session', JSON.stringify(s3)); } catch (e) {}
      if (s3.user && s3.user.id) ui.onlineMe = s3.user.id;
      return s3;
    })().finally(function () { authEnCours = null; });
    return authEnCours;
  }
  function rpc(nom, args) {
    var A = global.EMOVIE_AUTH;
    if (A && typeof A.rpc === 'function')
      return Promise.resolve(A.rpc(nom, args || {}))
        .catch(function (e) { throw new Error(erreurJoueur(e)); });
    return authOnline().then(function (s) {
      return fetch(QIDUEL_ONLINE.supabaseUrl + '/rest/v1/rpc/' + nom, { method: 'POST',
        headers: { apikey: QIDUEL_ONLINE.publishableKey, Authorization: 'Bearer ' + s.access_token,
          'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) })
        .catch(function (e) { throw new Error(erreurJoueur(e)); });
    }).then(function (r) { return r.json().catch(function () { return null; }).then(function (d) {
      if (!r.ok) { var err = new Error((d && (d.message || d.hint)) || '');
        err.statut = r.status; throw new Error(erreurJoueur(err)); } return d; }); });
  }
  function verrouiller(f, promesse) {
    var boutons = f ? Array.prototype.slice.call(f.querySelectorAll('button')) : [];
    boutons.forEach(function (b) { b.disabled = true; });
    return Promise.resolve(promesse).finally(function () {
      boutons.forEach(function (b) { if (b.isConnected) b.disabled = false; }); });
  }
  function statutFermeOnline(st) {
    return ['ferme', 'fermé', 'expire', 'expiré', 'closed', 'expired']
      .indexOf(String(st || '').toLowerCase()) >= 0;
  }
  function ecranSortieOnline(code, statut) {
    arreterPollOnline();
    var f = montrer('<h2>🌐 Salon ' + esc(code || '') + '</h2>' +
      '<p class="salon-alerte">' +
      (String(statut || '').toLowerCase().indexOf('exp') === 0
        ? 'Ce salon a expiré. Demande un nouveau code à ton ami ou crée une partie.'
        : 'Ce salon est fermé. Crée une nouvelle partie ou rejoins-en une autre.') +
      '</p><button class="btn btn-local" type="button" id="soiree-on-sortir">Sortir du salon</button>' +
      '<button class="fermer" type="button" id="soiree-on-fermer-sortie">Fermer</button>');
    f.querySelector('#soiree-on-fermer-sortie').onclick = fermer;
    f.querySelector('#soiree-on-sortir').onclick = function () {
      if (ui.onlineEnvoi) return; ui.onlineEnvoi = true;
      var room = ui.online && ui.online.roomId;
      var suite = function () { ui.onlineEnvoi = false; ui.online = null;
        ui.composeSilence = null; ui.duelSilence = null; ui.m3Silence = null;
        sauverSalonOnline(); ouvrir(); };
      if (room) rpc('qiduel_leave_room', { p_room: room })
        .catch(function () {}).then(suite);
      else suite();
    };
  }
  /* Poll commun : anti-chevauchement, backoff, erreur discrète. */
  function pollTickOnline(verifier) {
    if (!ui.online || !ui.feuille || !ui.feuille.classList.contains('ouvert') ||
        ui.pollEnCours || Date.now() < ui.pollProchain) return;
    ui.pollEnCours = true;
    var gen = ui.onlineGen;
    Promise.resolve().then(verifier).then(function () {
      if (gen !== ui.onlineGen) return;
      ui.pollEchecs = 0; ui.pollProchain = 0;
      if (ui.pollErreur) { ui.pollErreur = '';
        var z = document.querySelector('[data-poll-erreur]');
        if (z) z.textContent = ''; }
    }).catch(function (e) {
      if (gen !== ui.onlineGen) return;
      ui.pollEchecs++;
      ui.pollProchain = Date.now() + Math.min(15000, 2000 * 2 ** ui.pollEchecs);
      ui.pollErreur = '⚠️ ' + erreurJoueur(e) + ' Nouvelle tentative automatique…';
      var z = document.querySelector('[data-poll-erreur]');
      if (z) z.textContent = ui.pollErreur;
    }).finally(function () { ui.pollEnCours = false; });
  }
  function formatDepuisServeur(serverId) {
    return FORMATS.filter(function (f) { return f.serverId === serverId; })[0] || null;
  }
  function sauverSalonOnline() {
    /* Présence indépendante du polling/feuille (anti-expulsion). */
    if (global.EMOVIE_PRESENCE) {
      if (ui.online && ui.online.roomId) global.EMOVIE_PRESENCE.demarrer(ui.online.roomId, rpc);
      else global.EMOVIE_PRESENCE.arreter();
    }
    try {
      if (ui.online) global.localStorage.setItem('emovie-soiree-salon', JSON.stringify({
        roomId: ui.online.roomId, code: ui.online.code, manches: ui.online.manches,
        format: ui.format, univers: ui.univers,
        compose: !!ui.online.compose, duel: !!ui.online.duel,
        mission3: !!ui.online.mission3,
        config: ui.online.config || null }));
      else global.localStorage.removeItem('emovie-soiree-salon');
    } catch (e) {}
  }
  function salonOnlineSauve() {
    try { return JSON.parse(global.localStorage.getItem('emovie-soiree-salon') || 'null'); }
    catch (e) { return null; }
  }
  function ouvrirSalonOnline(info) {
    var parts = String(info.variante || '').split('|');
    var fmt = formatDepuisServeur(parts[0]) || PAR_FORMAT[info.format];
    if (!fmt || !fmt.online) return false;
    ui.format = fmt.id;
    ui.univers = fmt.mission3 ? 'football'
      : ['football', 'anime', 'cinema'].indexOf(parts[1]) >= 0 ? parts[1]
      : (['football', 'anime', 'cinema'].indexOf(info.univers) >= 0 ? info.univers
        : fmt.onlineUnivers[0]);
    ui.mode = 'online';
    /* Reprise / routage générique : onlineMe résolu AVANT l'écran, sinon
       moi/monTour/hôte sont faux au premier rendu. */
    var aller = function () {
      if (fmt.compose || info.compose) {
        ui.online = { roomId: info.roomId, code: info.code, manches: info.manches || 1,
          hote: false, compose: true, config: info.config || null };
        sauverSalonOnline(); ecranSalonComposeOnline(); return;
      }
      /* Mission3 : variante culture-ldc|football, xi-ldc|football,
         culture-worldcup|football ou xi-worldcup|football. */
      if (fmt.mission3 || info.mission3) {
        ui.online = { roomId: info.roomId, code: info.code,
          manches: info.manches || 1, hote: false, mission3: true,
          config: info.config || null };
        sauverSalonOnline(); ecranSalonMission3Online(); return;
      }
      /* Duel XI/Zéro : variante xi-aveugle|football ou
         rapproche-zero|<univers>, ou reprise sauvée duel:true. */
      if (fmt.duel || info.duel) {
        var cfgDuel = info.config && info.config.jeu ? info.config
          : configDuelOnline(fmt.duel || (info.config && info.config.jeu),
              ui.univers, info.manches);
        ui.online = { roomId: info.roomId, code: info.code,
          manches: cfgDuel.tours || info.manches || 1,
          hote: false, duel: true, config: cfgDuel };
        sauverSalonOnline(); ecranSalonDuelOnline(); return;
      }
      ui.online = { roomId: info.roomId, code: info.code, manches: info.manches || 3,
        hote: false };
      sauverSalonOnline(); ecranSalonOnline();
    };
    authOnline().then(function (sess) {
      ui.onlineMe = (sess.user && sess.user.id) || ui.onlineMe; aller();
    }).catch(function () { aller(); }); // l'écran affichera l'erreur traduite
    return true;
  }
  function ecranOnline(pseudo, manches) {
    var fmt = PAR_FORMAT[ui.format];
    var f = montrer('<h2>🌐 ' + esc(fmt.nom) + ' en ligne</h2>' +
      '<p>Crée un salon, partage le code, chacun joue sur son téléphone.</p>' +
      '<label>Ton pseudo<input class="rech-input" id="soiree-on-pseudo" value="' + esc(pseudo) + '"></label>' +
      '<button class="btn btn-creer" type="button" id="soiree-on-creer">Créer un salon</button>' +
      '<label>Code d’un ami<input class="rech-input" id="soiree-on-code" maxlength="6" style="text-transform:uppercase"></label>' +
      '<button class="btn btn-rejoindre" type="button" id="soiree-on-rejoindre">Rejoindre</button>' +
      '<p class="c300-erreur" id="soiree-on-erreur" role="alert"></p>' +
      '<button class="suggestion" type="button" id="soiree-on-retour">Retour</button>');
    f.querySelector('#soiree-on-retour').onclick = ecranLobby;
    function erreur(e) { f.querySelector('#soiree-on-erreur').textContent =
      '⚠️ ' + erreurJoueur(e); }
    f.querySelector('#soiree-on-creer').onclick = function () {
      if (ui.onlineEnvoi) return;
      var p = f.querySelector('#soiree-on-pseudo').value.trim(); if (!p) return erreur(new Error('Pseudo requis'));
      ui.onlineEnvoi = true;
      verrouiller(f, authOnline().then(function (sess) { ui.onlineMe = sess.user && sess.user.id;
        return rpc('qiduel_create_room', { p_pseudo: p, p_game_id: 'soiree', p_visibility: 'prive',
        p_players_min: Math.max(2, fmt.min), p_players_max: fmt.max, p_teams_mode: 'individuel',
        p_variant: fmt.serverId + '|' + ui.univers, p_round_seconds: 30, p_difficulty: 2 }); })
        .then(function (r) { ui.online = { roomId: r.room_id, code: r.code, manches: manches, hote: true };
          sauverSalonOnline(); ecranSalonOnline(); }))
        .catch(erreur).finally(function () { ui.onlineEnvoi = false; }); };
    f.querySelector('#soiree-on-rejoindre').onclick = function () {
      if (ui.onlineEnvoi) return;
      var p = f.querySelector('#soiree-on-pseudo').value.trim();
      var c = f.querySelector('#soiree-on-code').value.trim().toUpperCase();
      if (!p) return erreur(new Error('Pseudo requis'));
      if (!c) return erreur(new Error('Code du salon requis'));
      ui.onlineEnvoi = true;
      verrouiller(f, authOnline().then(function (sess) { ui.onlineMe = sess.user && sess.user.id;
        return rpc('qiduel_join_room', { p_code: c, p_pseudo: p }); })
        .then(function (r) { ui.online = { roomId: r.room_id, code: r.code || c, manches: manches, hote: false };
          sauverSalonOnline(); ecranSalonOnline(); }))
        .catch(erreur).finally(function () { ui.onlineEnvoi = false; }); };
  }
  /* ---------- Compose Trio/Five online réel (emovie_compose_*) ----------
     Autorité serveur : config, tirages, prix, compositions et verdict
     viennent de l’état filtré emovie_compose_etat. Le client ne fait
     que rendre (visuels v48 retrouvés par id dans le pool local chargé)
     et envoyer des actions avec action_id unique. Aucun faux salon :
     si les RPC ne sont pas déployées, l’erreur est affichée telle quelle. */
  function configComposeOnline(fmt, mode, devoilement, budget, univers) {
    return { taille: fmt && fmt.compose === 3 ? 3 : 5,
      univers: ['football', 'anime', 'cinema'].indexOf(univers) >= 0 ? univers : 'football',
      mode: mode === 'choix-force' ? 'choix-force' : 'encheres',
      devoilement: devoilement === 'indices' ? 'indices' : 'devoile',
      budget: Number(budget) > 0 ? Number(budget) : 500 };
  }
  function normaliserConfigCompose(cfg, fmt, univers) {
    cfg = cfg || {};
    return configComposeOnline(
      cfg.taille === 3 || cfg.taille === 5 ? { compose: cfg.taille } : fmt,
      cfg.mode, cfg.devoilement, cfg.budget, cfg.univers || univers);
  }
  function erreurRpcCompose(e) {
    var m = erreurJoueur(e);
    return /bientôt/.test(m)
      ? 'Compose en ligne bientôt ; le local même téléphone marche déjà.'
      : m;
  }
  var compteurActionCompose = 0;
  function actionIdCompose() {
    compteurActionCompose++;
    if (global.crypto && global.crypto.randomUUID) return global.crypto.randomUUID();
    return 'compose-' + Date.now().toString(36) + '-' + compteurActionCompose + '-' +
      Math.random().toString(36).slice(2, 10);
  }
  function indexJoueurCompose(ref, joueurs) {
    if (ref == null) return null;
    if (typeof ref === 'number') return ref;
    var parId = joueurs.filter(function (j) { return String(j.id) === String(ref); })[0];
    if (parId) return parId.index;
    var n = Number(ref);
    return isFinite(n) && String(ref).trim() !== '' ? n : null;
  }
  function entiteComposeOnline(ref, parId) {
    if (!ref) return { label: '?', posteLabel: '', club: '', indicesCourts: [] };
    if (typeof ref === 'string') ref = { id: ref };
    var base = (ref.id && parId && parId[ref.id]) || {};
    return Object.assign({}, base, {
      id: ref.id || base.id, label: ref.label || base.label,
      posteLabel: ref.poste_label || ref.posteLabel || base.posteLabel,
      club: ref.club || base.club,
      indicesCourts: ref.indices || ref.indicesCourts || base.indicesCourts || [] });
  }
  function chargerPoolComposeOnline(univers, suite) {
    if (ui.composeOnlinePool && ui.composeOnlinePool.univers === univers)
      return suite(ui.composeOnlinePool);
    chargerPack(univers, function () {
      var pool = [], parId = {};
      try { pool = composeApi().construirePoolUnivers(univers); } catch (e) { pool = []; }
      pool.forEach(function (e) { parId[e.id] = e; });
      ui.composeOnlinePool = { univers: univers, pool: pool, parId: parId };
      suite(ui.composeOnlinePool);
    });
  }
  function htmlBudgetsComposeOnline(etat, cfg, joueurs) {
    if (cfg.mode !== 'encheres') return '';
    var prev = ui.animPrevCompose && ui.animPrevCompose.depenses;
    return '<div class="compose-budgets">' + joueurs.map(function (j) {
      var depense = (etat.depenses || [])[j.index] || 0;
      var baisse = prev && depense > (prev[j.index] || 0);
      return '<span class="joueur-' + j.index + (baisse ? ' budget-baisse' : '') +
        '"><b>' + esc(j.pseudo) + (j.moi ? ' (toi)' : '') + '</b><strong>' +
        (cfg.budget - depense) + ' M€</strong><small>restant / ' + cfg.budget +
        ' M€ · 🃏 ' + ((etat.jokers || [])[j.index] != null ? etat.jokers[j.index] : 1) +
        (baisse ? ' · −' + (depense - (prev[j.index] || 0)) : '') + '</small></span>';
    }).join('') + '</div>';
  }
  function htmlCompositionsComposeOnline(etat, cfg, joueurs, parId) {
    if ((cfg.univers || ui.univers) === 'football') {
      return '<div class="xi-terrains-duo compose-terrains">' + joueurs.map(function (j) {
        var ids = (etat.compositions || [])[j.index] || [];
        return htmlTerrainCompose(ids.map(function (id) {
            return entiteComposeOnline(id, parId); }),
          etat.prix_payes, cfg.taille,
          '⚽ ' + j.pseudo + (j.moi ? ' (toi)' : ''), joueurs.length > 1,
          ids[ids.length - 1]);
      }).join('') + '</div>';
    }
    return '<div class="compose-recap compact">' + joueurs.map(function (j) {
      var ids = (etat.compositions || [])[j.index] || [];
      var slots = ids.map(function (id) {
        var e = entiteComposeOnline(id, parId);
        var prix = etat.prix_payes && etat.prix_payes[id];
        return '<li>' + htmlVisuelCompose(e, false) + '<span><b>' + esc(e.label || id) +
          '</b>' + (prix != null ? '<small>' + (prix < 0 ? 'reçu ' + (-prix) : 'payé ' + prix) + ' M€</small>' : '') + '</span></li>';
      }).join('');
      for (var i = ids.length; i < cfg.taille; i++)
        slots += '<li class="compose-vide"><span class="compose-visuel fallback"><b>·</b></span><span>Place libre</span></li>';
      return '<article class="compose-carte"><h3>' + esc(j.pseudo) + (j.moi ? ' (toi)' : '') +
        ' <small>' + ids.length + '/' + cfg.taille + '</small></h3><ol>' + slots +
        '</ol></article>';
    }).join('') + '</div>';
  }
  function htmlGrilleComposeOnline(etat, cfg, joueurs) {
    var notes = etat.notes;
    if (notes && !Array.isArray(notes)) notes = [notes[0], notes[1]];
    if (!notes || !notes[0] || typeof notes[0] !== 'object') return '';
    var troisiemeNom = cfg.mode === 'encheres' ? 'Budget tenu' : 'Diversité';
    return '<div class="compose-grille"><h3>Grille sans complaisance, 3 critères /10</h3>' +
      joueurs.map(function (j) {
        var n = notes[j.index]; if (!n) return '';
        return '<article class="compose-carte"><h4>' + esc(j.pseudo) + ' — ' +
          n.total + '/30</h4><p>Cohérence tactique : <b>' + n.coherence +
          '/10</b><br>Niveau brut (valeurs de jeu) : <b>' + n.niveau + '/10</b><br>' +
          troisiemeNom + ' : <b>' + n.troisieme + '/10</b></p></article>';
      }).join('') + '</div>';
  }
  /* Contrat serveur emovie_compose_etat -> forme rendue ici :
     phase configuration/revelation/abandon, joueurs user_id avec
     composition d'entités et depense, notes par user_id. */
  function normaliserEtatCompose(etat) {
    if (!etat || etat.erreur) return etat;
    if (etat.phase === 'configuration') etat.phase = 'attente';
    if (etat.phase === 'revelation') etat.phase = 'revelation-force';
    if (etat.phase === 'abandon') etat.phase = 'fini';
    var joueurs = etat.joueurs || [];
    etat.compositions = joueurs.map(function (j) {
      return (j.composition || []).map(function (e) {
        return typeof e === 'string' ? e : e.id; }); });
    etat.depenses = joueurs.map(function (j) { return j.depense || 0; });
    etat.jokers = joueurs.map(function (j) { return j.jokers_restants != null ? j.jokers_restants : 1; });
    etat.prix_payes = {};
    joueurs.forEach(function (j) { (j.composition || []).forEach(function (e) {
      if (e && typeof e === 'object' && e.prix != null) etat.prix_payes[e.id] = e.prix; }); });
    if (etat.notes && !Array.isArray(etat.notes))
      etat.notes = joueurs.map(function (j) {
        return etat.notes[j.user_id || j.id] || null; });
    return etat;
  }
  function signatureComposeOnline(snap, etat) {
    var room = (snap && snap.room) || {};
    return JSON.stringify([room.status || (snap && snap.statut),
      etat && etat.version != null ? etat.version : etat,
      etat && etat.phase, etat && etat.config, etat && etat.manche,
      ((snap && (snap.players || snap.joueurs)) || []).map(function (j) {
        return [j.pseudo, j.ready || j.pret, j.role, j.connection || j.connexion]; }),
      ((etat && etat.joueurs) || []).map(function (j) {
        return [j.pseudo, j.pret, j.role, j.connexion]; })]);
  }
  function ecranSalonComposeOnline() {
    var o = ui.online;
    if (!o) return;
    if (ui.timer) clearInterval(ui.timer);
    ui.composeEnvoi = false;
    var gen = ++ui.onlineGen;
    /* Saisies à préserver au rerender : prix libre + réglages hôte. */
    var saisiesAvant = {};
    ['compose-on-prix-libre', 'compose-on-univers', 'compose-on-format',
     'compose-on-mode', 'compose-on-devoilement', 'compose-on-budget']
      .forEach(function (id) { var el = document.getElementById(id);
        if (el) saisiesAvant[id] = el.value; });
    var prixFocus = document.activeElement &&
      document.activeElement.id === 'compose-on-prix-libre';
    authOnline().then(function (sess) {
      ui.onlineMe = (sess.user && sess.user.id) || ui.onlineMe;
      return Promise.all([rpc('qiduel_room_snapshot', { p_room: o.roomId }),
        rpc('emovie_compose_etat', { p_room: o.roomId })
          .catch(function (e) { return { erreur: erreurRpcCompose(e) }; })]);
    }).then(function (res) {
      if (gen !== ui.onlineGen || ui.online !== o) return;
      var snap = res[0], etat = normaliserEtatCompose(res[1] || {});
      var roomSnap = snap.room || {};
      if (snap.me) ui.onlineMe = snap.me;
      o.statut = roomSnap.status || snap.statut;
      if (statutFermeOnline(o.statut)) {
        ecranSortieOnline(o.code || roomSnap.code, o.statut); return; }
      if (roomSnap.code) o.code = roomSnap.code;
      var partsVar = String(roomSnap.variant || '').split('|');
      var fmtVar = formatDepuisServeur(partsVar[0]);
      if (fmtVar && fmtVar.duel) { o.compose = false; o.duel = true;
        if (!o.config || !o.config.jeu)
          o.config = configDuelOnline(fmtVar.duel, partsVar[1], o.manches);
        sauverSalonOnline(); ecranSalonDuelOnline(); return; }
      if (fmtVar && !fmtVar.compose && !o.compose) { ecranSalonOnline(); return; }
      var universVar = ['football', 'anime', 'cinema'].indexOf(partsVar[1]) >= 0
        ? partsVar[1] : ui.univers;
      var cfg = normaliserConfigCompose(etat.config || o.config,
        fmtVar && fmtVar.compose ? fmtVar : PAR_FORMAT[ui.format], universVar);
      o.config = cfg;
      ui.univers = cfg.univers;
      ui.format = cfg.taille === 3 ? 'trio-encheres' : 'compose5-stats';
      var fmt = PAR_FORMAT[ui.format];
      sauverSalonOnline();
      /* Joueurs : état filtré d’abord (index, moi, prêt, rôle, connexion),
         complété par le snapshot du salon. */
      var parIdJoueur = {};
      (snap.players || snap.joueurs || []).forEach(function (j, i) {
        parIdJoueur[j.user_id || j.id] = { id: j.user_id || j.id, pseudo: j.pseudo,
          index: i, pret: !!(j.ready || j.pret), role: j.role,
          connexion: j.connection || j.connexion }; });
      (etat.joueurs || []).forEach(function (j, i) {
        j.id = j.id || j.user_id;
        var base = parIdJoueur[j.id] || {};
        parIdJoueur[j.id] = { id: j.id, pseudo: j.pseudo || base.pseudo,
          index: j.index != null ? j.index : (base.index != null ? base.index : i),
          moi: j.moi === true, pret: j.pret != null ? !!j.pret : !!base.pret,
          role: j.role || base.role,
          connexion: j.connexion != null ? j.connexion : base.connexion }; });
      var joueurs = Object.keys(parIdJoueur).map(function (k) { return parIdJoueur[k]; })
        .sort(function (a, b) { return a.index - b.index; });
      joueurs.forEach(function (j) {
        j.moi = j.moi || (ui.onlineMe != null && String(j.id) === String(ui.onlineMe));
        j.absent = j.connexion === false ||
          ['absent', 'deconnecte', 'déconnecté', 'offline', 'hors-ligne']
            .indexOf(String(j.connexion || '').toLowerCase()) >= 0; });
      var moi = joueurs.filter(function (j) { return j.moi; })[0] || null;
      var monIndex = moi ? moi.index : -1;
      var hote = moi ? moi.role === 'hote' : !!o.hote;
      o.hote = hote;
      var autre = joueurs.filter(function (j) { return !j.moi; })[0] || null;
      var phase = etat.erreur ? 'erreur' : (etat.phase || 'aucune');
      var universNom = cfg.univers === 'anime' ? '★ L’arène shōnen'
        : cfg.univers === 'cinema' ? '🎬 La salle obscure' : '⚽ Le stade';
      var modeNom = cfg.mode === 'choix-force' ? '⚔️ Choix forcé' : '🔨 Enchères visibles';
      chargerPoolComposeOnline(cfg.univers, function (poolInfo) {
        if (gen !== ui.onlineGen || ui.online !== o) return;
        var parId = poolInfo.parId;
        function pseudoIndex(ref) {
          var idx = indexJoueurCompose(ref, joueurs);
          var j = joueurs.filter(function (x) { return x.index === idx; })[0];
          return j ? j.pseudo : 'Joueur ' + ((idx || 0) + 1);
        }
        var corps = '<p class="c300-meta">🌐 Salon en ligne · ' + esc(fmt.nom) + ' · ' +
          universNom + ' · ' + modeNom +
          (etat.manche > 1 ? ' · Manche ' + etat.manche : '') + '</p>' +
          '<h2>Code <span class="c300-code-salon">' + esc(o.code || '') + '</span></h2>' +
          '<ul class="liste-joueurs">' + joueurs.map(function (j) {
            return '<li>' + esc(j.pseudo) + (j.moi ? ' (toi)' : '') +
              (j.role === 'hote' ? ' · 👑 hôte' : '') +
              (j.pret ? ' · ✅ prêt' : ' · pas prêt') +
              (j.absent ? ' · absent' : '') + '</li>'; }).join('') + '</ul>' +
          '<p class="c300-meta">Réglages : ' + esc(fmt.nom) + ' · ' + universNom + ' · ' +
          (cfg.mode === 'choix-force'
            ? 'Choix forcé, premier ' +
              (cfg.devoilement === 'indices' ? 'en indices seulement' : 'entièrement dévoilé')
            : 'Enchères libres, budget ' + cfg.budget + ' M€ chacun, prix négatif autorisé, 1 joker chacun') + '</p>';
        if (o.erreurInitiale) corps += '<p class="salon-alerte">⚠️ ' +
          esc(o.erreurInitiale) + '</p>';
        if (phase === 'erreur') {
          corps += '<p class="salon-alerte">⚠️ ' + esc(etat.erreur) + '</p>' +
            '<p>Le salon existe, mais la partie Compose en ligne ne répond pas encore. ' +
            'Réessaie dans un instant ou joue en local même téléphone.</p>';
        } else if (phase === 'aucune' || phase === 'attente') {
          corps += '<p>Partage le code : 2 joueurs, chacun son téléphone. ' +
            'Tout le monde se déclare prêt, puis l’hôte lance.</p>' +
            '<button class="btn btn-local" type="button" id="compose-on-pret">' +
            (moi && moi.pret ? '✅ Prêt — retirer' : 'Je suis prêt') + '</button>';
          if (hote) {
            corps += '<h3>Réglages de l’hôte</h3>' +
              '<label>Univers<select class="rech-input" id="compose-on-univers">' +
              [['football', '⚽ Le stade'], ['anime', '★ L’arène shōnen'],
               ['cinema', '🎬 La salle obscure']].map(function (u) {
                return '<option value="' + u[0] + '"' +
                  (cfg.univers === u[0] ? ' selected' : '') + '>' + u[1] + '</option>'; }).join('') +
              '</select></label>' +
              '<label>Format<select class="rech-input" id="compose-on-format">' +
              '<option value="3"' + (cfg.taille === 3 ? ' selected' : '') +
              '>🔱 Compose ton Trio</option>' +
              '<option value="5"' + (cfg.taille === 5 ? ' selected' : '') +
              '>🖐️ Compose ton Five</option></select></label>' +
              '<label>Mode<select class="rech-input" id="compose-on-mode">' +
              '<option value="encheres"' + (cfg.mode === 'encheres' ? ' selected' : '') +
              '>🔨 Enchères visibles</option>' +
              '<option value="choix-force"' + (cfg.mode === 'choix-force' ? ' selected' : '') +
              '>⚔️ Choix forcé</option></select></label>' +
              '<label id="compose-on-force-zone">Premier joueur' +
              '<select class="rech-input" id="compose-on-devoilement">' +
              '<option value="devoile"' + (cfg.devoilement === 'devoile' ? ' selected' : '') +
              '>Entièrement dévoilé : portrait, nom, infos</option>' +
              '<option value="indices"' + (cfg.devoilement === 'indices' ? ' selected' : '') +
              '>Indices courts seulement, sans nom ni portrait</option></select></label>' +
              '<label id="compose-on-budget-zone">Budget de chacun' +
              '<select class="rech-input" id="compose-on-budget">' +
              [300, 500, 800].concat([300, 500, 800].indexOf(cfg.budget) >= 0 ? [] : [cfg.budget])
                .map(function (b) {
                  return '<option value="' + b + '"' + (cfg.budget === b ? ' selected' : '') +
                    '>' + b + ' M€</option>'; }).join('') +
              '</select></label>' +
              '<button class="btn btn-local" type="button" id="compose-on-appliquer">' +
              'Appliquer les réglages</button>' +
              '<button class="btn btn-creer" type="button" id="compose-on-lancer">' +
              '▶ Lancer la partie</button>';
          } else {
            corps += '<p class="c300-meta">⏳ En attente de l’hôte : il peut encore ' +
              'changer les réglages avant le lancement.</p>';
          }
        } else if (phase === 'enchere' && etat.enchere) {
          var c = etat.enchere, e = entiteComposeOnline(c.entite, parId);
          var repondant = indexJoueurCompose(c.repondant, joueurs);
          var meneur = indexJoueurCompose(c.meneur, joueurs);
          var compMoi = (etat.compositions || [])[monIndex] || [];
          var monJoueur = joueurs[monIndex] || {};
          var negatifOn = c.prix != null && c.prix < 0;
          var restantMoi = cfg.budget - ((etat.depenses || [])[monIndex] || 0);
          var maximum = negatifOn ? c.prix - 1
            : compMoi.length >= cfg.taille && c.prix != null ? null : restantMoi;
          var minimum = c.prix == null || negatifOn ? -restantMoi : c.prix + 1;
          var presetsOn = c.prix == null ? [-25, -10, 0, 1, 2, 10, 25]
            : negatifOn ? [c.prix - 1, c.prix - 5, c.prix - 10, c.prix - 25]
            : [c.prix + 1, c.prix + 5, c.prix + 10, c.prix + 25];
          var prev = ui.animPrevCompose || {};
          var nouvelleCarte = prev.id !== (e && e.id);
          var prixMonte = prev.id === (e && e.id) && c.prix != null && prev.prix !== c.prix;
          var meneurChange = prixMonte && prev.meneur !== meneur;
          corps += htmlBudgetsComposeOnline(etat, cfg, joueurs) +
            '<article class="compose-hero' + (nouvelleCarte ? ' carte-entree' : '') + '">' +
            htmlVisuelCompose(e, true) +
            '<div><h2>' + esc(e.label) + '</h2><p>' + esc(e.posteLabel) + ' · ' +
            esc(e.club) + '</p></div></article>' +
            '<div class="compose-enchere-etat' +
            (meneurChange ? ' meneur-change joueur-' + meneur : '') +
            '"><span>Prix actuel<strong id="compose-on-prix-actuel" class="' +
            (prixMonte ? 'prix-monte' : '') + '">' +
            (c.prix == null ? '—' : c.prix + ' M€') + '</strong></span><span>' +
            (c.prix == null ? 'Aucune offre : prix libre' : 'Meneur : ' + esc(pseudoIndex(c.meneur)) +
              (c.prix < 0 ? ' · offre ' + (-c.prix) + ' M€ à ' + esc(pseudoIndex(c.repondant)) + ' pour le prendre' : '')) +
            '<strong>À ' + esc(pseudoIndex(c.repondant)) + '</strong></span></div>';
          if (repondant === monIndex) {
            if (maximum != null) corps += '<div class="compose-paliers">' + presetsOn.map(function (prix) {
              return '<button type="button" class="' + (prixMonte ? 'pulse-surenchere' : '') +
                '" data-compose-on-prix="' + prix + '"' +
                (prix < minimum || prix > maximum ? ' disabled' : '') + '>' +
                (prix < 0 ? '🤑 ' + prix + ' M€' : prix + ' M€') + '</button>'; }).join('') + '</div>' +
              '<div class="compose-libre"><input id="compose-on-prix-libre" type="number" step="1" min="' +
              minimum + '" max="' + maximum + '" value="' + (c.prix == null ? 0 : negatifOn ? c.prix - 10 : minimum) +
              '" aria-label="Prix libre en millions">' +
              '<button class="btn btn-creer" type="button" id="compose-on-proposer">' +
              (c.prix == null ? 'Proposer ce prix' : negatifOn ? 'Contre-offrir' : 'Surenchérir') + '</button></div>';
            if (c.prix != null) corps += '<button class="btn btn-local" type="button" id="compose-on-accepter">✅ ' +
              (c.prix < 0 ? 'J’accepte : je prends ' + esc(e.label) + ' + ' + (-c.prix) + ' M€'
                : 'Accepter : ' + esc(pseudoIndex(c.meneur)) + ' le prend pour ' + c.prix + ' M€') +
              '</button>';
            corps += '<button class="btn btn-local" type="button" id="compose-on-joker"' +
              (((etat.jokers || [])[monIndex] || 0) ? '' : ' disabled') +
              '>🃏 Joker : écarter ' + esc(e.label) + ' (' +
              ((etat.jokers || [])[monIndex] || 0) + ' restant)</button>' +
              '<p class="c300-meta">On ne passe pas un joueur. Négatif : accepte le joueur + l’argent, contre-offre plus bas (-10 → -20), ou joker. ' +
              (maximum == null ? 'Ta composition est pleine : accepte ou joker.'
                : 'Fourchette possible : ' + minimum + ' à ' + maximum + ' M€.') + '</p>';
          } else {
            corps += '<p class="c300-meta">⏳ Au tour de ' + esc(pseudoIndex(c.repondant)) +
              ' d’enchérir, d’accepter ou de jouer son joker…</p>';
          }
          corps += htmlCompositionsComposeOnline(etat, cfg, joueurs, parId);
          ui.animPrevCompose = { id: e && e.id, prix: c.prix, meneur: meneur,
            depenses: (etat.depenses || []).slice() };
          corps += '<span id="compose-on-anim" data-de="' +
            (prixMonte ? prev.prix : '') + '" data-a="' + (c.prix == null ? '' : c.prix) +
            '"></span>';
        } else if (phase === 'vente' && etat.vente) {
          var v = etat.vente, ev = entiteComposeOnline(v.entite, parId);
          var gagnant = indexJoueurCompose(v.gagnant, joueurs);
          corps += htmlBudgetsComposeOnline(etat, cfg, joueurs) +
            '<article class="compose-hero carte-entree">' + htmlVisuelCompose(ev, true) +
            '<div><h2>' + esc(ev.label) + '</h2><p>' + esc(ev.posteLabel) + ' · ' +
            esc(ev.club) + '</p></div>' +
            (gagnant != null
              ? '<span class="tampon-vendu joueur-' + gagnant + '">VENDU</span>'
              : '<span class="tampon-vendu passe">JOKER</span>') + '</article>' +
            '<h2 class="compose-tour">' + (gagnant != null
              ? '🎉 ' + esc(pseudoIndex(v.gagnant)) + ' remporte ' + esc(ev.label) +
                (v.prix < 0 ? ' et reçoit ' + (-v.prix) + ' M€ !' : ' pour ' + v.prix + ' M€ !')
              : '🃏 Joker de ' + esc(pseudoIndex(v.joker_par)) + ' : ' + esc(ev.label) + ' est écarté.') + '</h2>' +
            '<button class="btn btn-creer" type="button" id="compose-on-continuer">' +
            'Continuer</button>' +
            htmlCompositionsComposeOnline(etat, cfg, joueurs, parId);
          ui.animPrevCompose = { id: null, prix: null, meneur: null,
            depenses: (etat.depenses || []).slice() };
        } else if (phase === 'choix-force' && etat.paire) {
          var paire = etat.paire;
          var premier = entiteComposeOnline(paire.premier, parId);
          var devoile = paire.devoilement !== 'indices' && paire.premier &&
            premier.label && premier.label !== '?';
          var designe = indexJoueurCompose(paire.designe, joueurs);
          corps += '<h2 class="compose-tour">' + esc(pseudoIndex(paire.designe)) +
            ', tu prends qui ?</h2>' +
            '<p class="compose-sous">' + esc(pseudoIndex(1 - (designe || 0))) +
            ' reçoit automatiquement l’autre.</p>' +
            '<div class="compose-duel">' +
            '<article class="compose-choix compose-premier">' +
            '<span class="compose-lettre">Premier joueur</span>' +
            (devoile
              ? htmlVisuelCompose(premier, true) + '<strong>' + esc(premier.label) +
                '</strong><small>' + esc(premier.posteLabel) + ' · ' + esc(premier.club) +
                '</small>' +
                (premier.indicesCourts || []).filter(function (x, i, a) {
                  return x && x !== premier.posteLabel && x !== premier.club &&
                    a.indexOf(x) === i; }).slice(0, 2).map(function (x) {
                  return '<em>' + esc(x) + '</em>'; }).join('')
              : '<span class="compose-visuel fallback grand" aria-hidden="true"><b>?</b></span>' +
                '<strong>Indices seulement</strong>' +
                '<small>' + esc(premier && premier.posteLabel) + '</small>' +
                ((premier && premier.indicesCourts) || []).filter(function (x, i, a) {
                  return x && a.indexOf(x) === i; }).slice(0, 2).map(function (x) {
                  return '<em>' + esc(x) + '</em>'; }).join('')) +
            '</article>' +
            '<article class="compose-choix compose-mystere">' +
            '<span class="compose-lettre">Joueur mystère</span>' +
            '<span class="compose-visuel fallback grand mystere" aria-hidden="true"><b>?</b></span>' +
            '<strong>Mystère</strong><small>Personne ne sait qui c’est… jusqu’au choix.</small>' +
            '</article></div>';
          if (designe === monIndex) {
            corps += '<div class="compose-force-actions">' +
              '<button class="btn btn-creer" type="button" data-compose-on-choix="premier">' +
              'Je prends le premier</button>' +
              '<button class="btn btn-local" type="button" data-compose-on-choix="mystere">' +
              'Je prends le mystère</button></div>';
          } else {
            corps += '<p class="c300-meta">⏳ ' + esc(pseudoIndex(paire.designe)) +
              ' choisit entre le premier et le mystère…</p>';
          }
          corps += htmlCompositionsComposeOnline(etat, cfg, joueurs, parId);
        } else if (phase === 'revelation-force' && etat.revelation) {
          var r = etat.revelation;
          var premR = entiteComposeOnline(r.premier, parId);
          var mystR = entiteComposeOnline(r.mystere, parId);
          var desR = indexJoueurCompose(r.designe, joueurs);
          corps += '<h2 class="compose-tour">Le mystère était ' + esc(mystR.label) + ' !</h2>' +
            '<p class="compose-sous">' + esc(pseudoIndex(r.designe)) + ' a pris ' +
            (r.choix === 'premier' ? 'le premier joueur' : 'le mystère') + ' ; ' +
            esc(pseudoIndex(1 - (desR || 0))) + ' reçoit automatiquement l’autre.</p>' +
            '<div class="compose-duel">' +
            '<article class="compose-choix compose-premier">' +
            '<span class="compose-lettre">Premier joueur</span>' +
            htmlVisuelCompose(premR, true) + '<strong>' + esc(premR.label) + '</strong>' +
            '<small>' + esc(premR.posteLabel) + ' · ' + esc(premR.club) + '</small></article>' +
            '<article class="compose-choix compose-mystere mystere-revele">' +
            '<span class="compose-lettre">Joueur mystère</span>' +
            htmlVisuelCompose(mystR, true) + '<strong>' + esc(mystR.label) + '</strong>' +
            '<small>' + esc(mystR.posteLabel) + ' · ' + esc(mystR.club) + '</small></article>' +
            '</div>' +
            '<button class="btn btn-creer" type="button" id="compose-on-continuer">' +
            'Continuer</button>' +
            htmlCompositionsComposeOnline(etat, cfg, joueurs, parId);
        } else if (phase === 'fini') {
          var verdict = etat.verdict || {};
          corps += '<h2>🏆 ' + esc(verdict.texte ||
            (verdict.gagnant != null
              ? pseudoIndex(verdict.gagnant) + ' gagne la composition !'
              : 'Compositions terminées !')) + '</h2>' +
            htmlBudgetsComposeOnline(etat, cfg, joueurs) +
            htmlVerdictComposeOnline(etat, cfg, joueurs, parId) +
            htmlGrilleComposeOnline(etat, cfg, joueurs) +
            (poolInfo.pool.length ? htmlGuideCompose(cfg.taille, poolInfo.pool, cfg.univers) : '') +
            (hote
              ? '<button class="btn btn-creer" type="button" id="compose-on-revanche">' +
                'Revanche, mêmes réglages</button>'
              : '<p class="c300-meta">⏳ En attente de l’hôte pour la revanche…</p>');
          ui.animPrevCompose = { id: null, prix: null, meneur: null,
            depenses: (etat.depenses || []).slice() };
        } else {
          corps += '<p class="c300-meta">⏳ Partie en cours, synchronisation…</p>';
        }
        if (['enchere', 'vente', 'choix-force', 'revelation-force'].indexOf(phase) >= 0) {
          /* Forcer : absent, ou silence de 60 s suivi côté client
             (signature inchangée, voir poll) même si son téléphone
             répond encore aux heartbeats. */
          var silenceMs = ui.composeSilence &&
            ui.composeSilence.cle === signatureComposeOnline(snap, etat)
            ? Date.now() - ui.composeSilence.depuis : 0;
          if (hote && autre && (autre.absent || silenceMs >= 60000))
            corps += '<button class="suggestion" type="button" id="compose-on-forcer">' +
              'Forcer : ' + esc(autre.pseudo) +
              (autre.absent ? ' est absent' : ' ne répond plus depuis 60 s') +
              '</button>';
          corps += '<button class="suggestion" type="button" id="compose-on-abandonner">' +
            'Abandonner la partie</button>';
        }
        corps += '<p class="c300-erreur" id="compose-on-erreur" role="alert"></p>' +
          '<p class="c300-meta" data-poll-erreur role="status">' +
          esc(ui.pollErreur || '') + '</p>' +
          '<button class="suggestion" type="button" id="compose-on-refresh">Actualiser</button>' +
          '<button class="fermer" type="button" id="compose-on-quitter">Quitter le salon</button>';
        var f = montrer(corps);
        brancherOngletsVerdictCompose(f);
        Object.keys(saisiesAvant).forEach(function (id) {
          var el = f.querySelector('#' + id);
          if (el && saisiesAvant[id] !== '') el.value = saisiesAvant[id];
        });
        if (prixFocus) { var pf = f.querySelector('#compose-on-prix-libre');
          if (pf) { pf.focus({ preventScroll: true });
            try { pf.setSelectionRange(pf.value.length, pf.value.length); } catch (e) {} } }
        var anim = f.querySelector('#compose-on-anim');
        if (anim && anim.dataset.de !== '' && anim.dataset.a !== '')
          compterPrix(f.querySelector('#compose-on-prix-actuel'),
            Number(anim.dataset.de), Number(anim.dataset.a));
        function erreur(e) { ui.composeEnvoi = false;
          var z = f.querySelector('#compose-on-erreur');
          if (z) z.textContent = '⚠️ ' + erreurRpcCompose(e); }
        function agir(action) {
          if (ui.composeEnvoi || ui.onlineEnvoi) return;
          ui.composeEnvoi = true; ui.onlineEnvoi = true;
          action.action_id = actionIdCompose();
          verrouiller(f, rpc('emovie_compose_agir', { p_room: o.roomId, p_action: action }))
            .then(function () { ui.composeSilence = null;
              ui.composeForcerCle = null; ecranSalonComposeOnline(); })
            .catch(erreur)
            .finally(function () { ui.composeEnvoi = false; ui.onlineEnvoi = false; });
        }
        function agirSimple(promesseFn) {
          if (ui.onlineEnvoi) return;
          ui.onlineEnvoi = true;
          verrouiller(f, promesseFn())
            .then(function () { ecranSalonComposeOnline(); })
            .catch(erreur)
            .finally(function () { ui.onlineEnvoi = false; });
        }
        function configFormulaire() {
          var u = f.querySelector('#compose-on-univers');
          if (!u) return cfg;
          return { taille: Number(f.querySelector('#compose-on-format').value) === 3 ? 3 : 5,
            univers: u.value, mode: f.querySelector('#compose-on-mode').value,
            devoilement: f.querySelector('#compose-on-devoilement').value,
            budget: Number(f.querySelector('#compose-on-budget').value) };
        }
        var modeSel = f.querySelector('#compose-on-mode');
        if (modeSel) {
          var majZones = function () {
            f.querySelector('#compose-on-budget-zone').style.display =
              modeSel.value === 'encheres' ? '' : 'none';
            f.querySelector('#compose-on-force-zone').style.display =
              modeSel.value === 'choix-force' ? '' : 'none'; };
          modeSel.onchange = majZones; majZones();
        }
        var pret = f.querySelector('#compose-on-pret');
        if (pret) pret.onclick = function () {
          agirSimple(function () {
            return rpc('qiduel_set_ready', { p_room: o.roomId, p_ready: !(moi && moi.pret) }); }); };
        var appliquer = f.querySelector('#compose-on-appliquer');
        if (appliquer) appliquer.onclick = function () {
          var nouveau = configFormulaire();
          agirSimple(function () {
            return rpc('emovie_compose_configurer', { p_room: o.roomId, p_config: nouveau })
              .then(function () { o.config = nouveau; o.erreurInitiale = null; }); }); };
        var lancer = f.querySelector('#compose-on-lancer');
        if (lancer) lancer.onclick = function () {
          if (ui.onlineEnvoi) return;
          if (joueurs.length < 2)
            return erreur(new Error('Il faut 2 joueurs dans le salon avant de lancer.'));
          if (!joueurs.every(function (j) { return j.pret || j.role === 'hote'; }))
            return erreur(new Error('Les 2 joueurs doivent se déclarer prêts avant le lancement.'));
          var nouveau = configFormulaire();
          agirSimple(function () {
            return rpc('emovie_compose_configurer', { p_room: o.roomId, p_config: nouveau })
              .then(function () {
                o.config = nouveau; o.erreurInitiale = null;
                return o.statut === 'lobby'
                  ? rpc('qiduel_start_game', { p_room: o.roomId }) : null; })
              .then(function () {
                return rpc('emovie_compose_demarrer',
                  { p_room: o.roomId, p_config: nouveau }); }); }); };
        var revanche = f.querySelector('#compose-on-revanche');
        if (revanche) revanche.onclick = function () {
          agirSimple(function () {
            return rpc('emovie_compose_demarrer', { p_room: o.roomId, p_config: cfg }); }); };
        f.querySelectorAll('[data-compose-on-prix]').forEach(function (b) {
          b.onclick = function () {
            agir({ type: 'prix', prix: Number(b.dataset.composeOnPrix) }); }; });
        var proposer = f.querySelector('#compose-on-proposer');
        if (proposer) proposer.onclick = function () {
          agir({ type: 'prix',
            prix: Number(f.querySelector('#compose-on-prix-libre').value) }); };
        var accepter = f.querySelector('#compose-on-accepter');
        if (accepter) accepter.onclick = function () { agir({ type: 'accepter' }); };
        var jokerBtn = f.querySelector('#compose-on-joker');
        if (jokerBtn) jokerBtn.onclick = function () { agir({ type: 'joker' }); };
        f.querySelectorAll('[data-compose-on-choix]').forEach(function (b) {
          b.onclick = function () {
            agir({ type: 'choix', choix: b.dataset.composeOnChoix }); }; });
        var continuer = f.querySelector('#compose-on-continuer');
        if (continuer) continuer.onclick = function () { agir({ type: 'continuer' }); };
        var forcer = f.querySelector('#compose-on-forcer');
        if (forcer) forcer.onclick = function () {
          var sous = phase === 'enchere'
            ? (etat.enchere && etat.enchere.prix == null
              ? { type: 'prix', prix: 0 } : { type: 'accepter' })
            : phase === 'choix-force' ? { type: 'choix', choix: 'premier' }
            : { type: 'continuer' };
          agir({ type: 'forcer', action: sous }); };
        var abandonner = f.querySelector('#compose-on-abandonner');
        if (abandonner) abandonner.onclick = function () {
          if (!global.confirm || global.confirm('Abandonner la partie ?'))
            agir({ type: 'abandonner' }); };
        f.querySelector('#compose-on-refresh').onclick = function () {
          if (!ui.onlineEnvoi) ecranSalonComposeOnline(); };
        f.querySelector('#compose-on-quitter').onclick = function () {
          if (ui.onlineEnvoi) return; ui.onlineEnvoi = true;
          arreterPollOnline();
          verrouiller(f, rpc('qiduel_leave_room', { p_room: o.roomId })
            .catch(function () {}))
            .then(function () { ui.onlineEnvoi = false; ui.online = null;
              ui.composeSilence = null; sauverSalonOnline(); ouvrir(); }); };
        /* Polling 2 s, signature de version : l’invité suit la même
           partie que l’hôte sans recharger à chaque tick. */
        var signature = signatureComposeOnline(snap, etat);
        if (!ui.composeSilence || ui.composeSilence.cle !== signature)
          ui.composeSilence = { cle: signature, depuis: Date.now() };
        ui.timer = setInterval(function () {
          if (!ui.online || !ui.online.compose) return;
          pollTickOnline(function () {
            return Promise.all([rpc('qiduel_room_snapshot', { p_room: o.roomId }),
              rpc('emovie_compose_etat', { p_room: o.roomId })]).then(function (r) {
              var sig2 = signatureComposeOnline(r[0], r[1]);
              rpc('qiduel_heartbeat', { p_room: o.roomId }).catch(function () {});
              if (sig2 !== signature) {
                ui.composeSilence = { cle: sig2, depuis: Date.now() };
                ui.composeForcerCle = null;
                ecranSalonComposeOnline();
              } else if (Date.now() - ui.composeSilence.depuis >= 60000 &&
                  ui.composeForcerCle !== signature &&
                  !document.querySelector('#compose-on-forcer')) {
                /* Silence 60 s : rerender unique pour montrer Forcer. */
                ui.composeForcerCle = signature;
                ecranSalonComposeOnline();
              }
            });
          });
        }, 2000);
        if (ui.onlineFocus) { document.removeEventListener('visibilitychange', ui.onlineFocus);
          global.removeEventListener('focus', ui.onlineFocus); }
        ui.onlineFocus = function () {
          if (ui.online && ui.online.compose && ui.feuille &&
              ui.feuille.classList.contains('ouvert') && !ui.pollEnCours &&
              document.visibilityState !== 'hidden') ecranSalonComposeOnline(); };
        document.addEventListener('visibilitychange', ui.onlineFocus);
        global.addEventListener('focus', ui.onlineFocus);
      });
    }).catch(function (e) {
      if (gen !== ui.onlineGen || ui.online !== o) return;
      montrer('<h2>🌐 Salon Compose</h2><p role="alert">⚠️ ' + esc(erreurRpcCompose(e)) +
        '</p><button class="suggestion" type="button" id="compose-on-oublier">' +
        'Oublier ce salon</button>' +
        '<button class="fermer" type="button" id="compose-on-fermer">Fermer</button>');
      var oublier = document.querySelector('#compose-on-oublier');
      if (oublier) oublier.onclick = function () {
        ui.online = null; sauverSalonOnline(); ouvrir(); };
      var b = document.querySelector('#compose-on-fermer');
      if (b) b.onclick = fermer;
    });
  }
  /* ---------- Duels XI / Zéro online réel (emovie_duel_*) ----------
     Autorité serveur : config {jeu, univers, tours}, tirages, cartes,
     réponses secrètes, révélations et verdict viennent de l’état filtré
     emovie_duel_etat. Le client rend et envoie des actions avec
     action_id unique. Aucun faux salon : erreur affichée telle quelle. */
  function erreurRpcDuel(e) {
    var m = erreurJoueur(e);
    return /bientôt/.test(m)
      ? 'Duel en ligne bientôt ; le local même téléphone marche déjà.'
      : m;
  }
  function configDuelOnline(jeu, univers, tours, mode, budget) {
    jeu = jeu === 'zero' ? 'zero' : 'xi';
    var cfg = { jeu: jeu,
      univers: jeu === 'xi' ? 'football'
        : (['football', 'anime', 'cinema'].indexOf(univers) >= 0 ? univers : 'football'),
      tours: jeu === 'xi' ? 11
        : ([1, 2, 3, 4, 5, 7, 10].indexOf(Number(tours)) >= 0 ? Number(tours) : 3) };
    if (jeu === 'xi' && mode === 'budget') {
      cfg.mode = 'budget';
      cfg.budget = Math.max(100, Math.min(2000, Math.round(Number(budget) || 900)));
    }
    return cfg;
  }
  function valeurParJoueurDuel(cont, joueur, index) {
    if (cont == null) return null;
    if (Array.isArray(cont)) {
      var parUid = cont.filter(function (x) {
        return x && typeof x === 'object' &&
          String(x.user_id || x.id || '') === String(joueur.id); })[0];
      return parUid !== undefined ? parUid : cont[index];
    }
    if (typeof cont === 'object') {
      if (cont[joueur.id] !== undefined) return cont[joueur.id];
      if (cont[index] !== undefined) return cont[index];
      if (cont[String(index)] !== undefined) return cont[String(index)];
    }
    return null;
  }
  function nombreDuel(v) {
    if (v == null) return null;
    if (typeof v === 'object') v = v.valeur != null ? v.valeur
      : v.points != null ? v.points : v.ecart != null ? v.ecart
      : v.reponse != null ? v.reponse : v.score;
    return isFinite(Number(v)) ? Number(v) : null;
  }
  function htmlCompositionsDuel(xi, joueurs) {
    var comps = (xi && xi.compositions) || {};
    return '<div class="xi-terrains-duo">' + joueurs.map(function (j) {
      var liste = valeurParJoueurDuel(comps, j, j.index) || [];
      var slots = new Array(11).fill(null);
      liste.slice(0, 11).forEach(function (e, i) { slots[i] = e; });
      return htmlTerrainXI(slots, liste.length < 11 ? liste.length : -1,
        '⚽ ' + j.pseudo + (j.moi ? ' (toi)' : ''), joueurs.length > 1);
    }).join('') + '</div>';
  }
  function htmlScoresDuelXi(xi, joueurs) {
    if (!xi || !xi.scores) return '';
    return '<div class="compose-budgets">' + joueurs.map(function (j) {
      var brut = valeurParJoueurDuel(xi.scores, j, j.index);
      var v = nombreDuel(brut);
      var extra = brut && typeof brut === 'object'
        ? [brut.alchimie != null ? 'alchimie +' + brut.alchimie : '',
           brut.budget_restant != null
             ? 'reste ' + Math.round(Number(brut.budget_restant)) + ' M€' : '']
            .filter(Boolean).join(' · ') : '';
      return '<span><b>' + esc(j.pseudo) + (j.moi ? ' (toi)' : '') +
        '</b><strong>' + (v == null ? '—' : v) + '</strong><small>score XI' +
        (extra ? ' · ' + esc(extra) : '') + '</small></span>';
    }).join('') + '</div>';
  }
  function htmlScoresDuelZero(zero, joueurs) {
    if (!zero || (!zero.points && !zero.scores_ecarts)) return '';
    return '<div class="compose-budgets">' + joueurs.map(function (j) {
      var pts = nombreDuel(valeurParJoueurDuel(zero.points, j, j.index));
      var ec = nombreDuel(valeurParJoueurDuel(zero.scores_ecarts, j, j.index));
      return '<span><b>' + esc(j.pseudo) + (j.moi ? ' (toi)' : '') +
        '</b><strong>' + (pts == null ? 0 : pts) + ' pt' + (pts > 1 ? 's' : '') +
        '</strong><small>écart total ' + (ec == null ? 0 : ec) + '</small></span>';
    }).join('') + '</div>';
  }
  function texteVerdictDuel(verdict, joueurs) {
    if (!verdict) return '';
    if (typeof verdict === 'string') return verdict;
    if (verdict.texte) return verdict.texte;
    if (verdict.egalite) return 'Égalité ! Revanche obligatoire.';
    var g = verdict.gagnant;
    if (g != null) {
      var j = joueurs.filter(function (x) {
        return String(x.id) === String(g) || x.index === g; })[0];
      if (j) return j.pseudo + ' gagne le duel !';
    }
    return '';
  }
  function signatureDuelOnline(snap, etat) {
    var room = (snap && snap.room) || {};
    var xi = (etat && etat.xi) || {}, zero = (etat && etat.zero) || {};
    return JSON.stringify([room.status || (snap && snap.statut),
      etat && etat.version != null ? etat.version : etat,
      etat && etat.phase, etat && etat.jeu, etat && etat.tour,
      etat && etat.manche, etat && etat.config,
      xi.j_ai_choisi, xi.adversaire_a_choisi,
      zero.j_ai_repondu, zero.adversaire_a_repondu,
      ((snap && (snap.players || snap.joueurs)) || []).map(function (j) {
        return [j.pseudo, j.ready || j.pret, j.role, j.connection || j.connexion]; }),
      ((etat && etat.joueurs) || []).map(function (j) {
        return [j.pseudo, j.pret, j.role, j.connexion]; })]);
  }
  function ecranSalonDuelOnline() {
    var o = ui.online;
    if (!o) return;
    if (ui.timer) clearInterval(ui.timer);
    ui.duelEnvoi = false;
    var gen = ++ui.onlineGen;
    var saisiesAvant = {};
    ['duel-on-reponse', 'duel-on-univers', 'duel-on-tours'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) saisiesAvant[id] = el.value; });
    var reponseFocus = document.activeElement &&
      document.activeElement.id === 'duel-on-reponse';
    authOnline().then(function (sess) {
      ui.onlineMe = (sess.user && sess.user.id) || ui.onlineMe;
      return Promise.all([rpc('qiduel_room_snapshot', { p_room: o.roomId }),
        rpc('emovie_duel_etat', { p_room: o.roomId })
          .catch(function (e) { return { erreur: erreurRpcDuel(e) }; })]);
    }).then(function (res) {
      if (gen !== ui.onlineGen || ui.online !== o) return;
      var snap = res[0], etat = res[1] || {};
      var roomSnap = snap.room || {};
      if (snap.me) ui.onlineMe = snap.me;
      o.statut = roomSnap.status || snap.statut;
      if (statutFermeOnline(o.statut)) {
        ecranSortieOnline(o.code || roomSnap.code, o.statut); return; }
      if (roomSnap.code) o.code = roomSnap.code;
      var partsVar = String(roomSnap.variant || '').split('|');
      var fmtVar = formatDepuisServeur(partsVar[0]);
      if (fmtVar && fmtVar.compose) {
        o.duel = false; o.compose = true; sauverSalonOnline();
        ecranSalonComposeOnline(); return; }
      if (fmtVar && !fmtVar.duel) {
        o.duel = false; sauverSalonOnline(); ecranSalonOnline(); return; }
      var universVar = ['football', 'anime', 'cinema'].indexOf(partsVar[1]) >= 0
        ? partsVar[1] : ui.univers;
      var cfgBrute = etat.config || o.config || {};
      var jeu = etat.jeu || cfgBrute.jeu ||
        (fmtVar && fmtVar.duel) ||
        (PAR_FORMAT[ui.format] && PAR_FORMAT[ui.format].duel) || 'xi';
      var cfg = configDuelOnline(jeu, cfgBrute.univers || universVar, cfgBrute.tours);
      o.config = cfg; o.duel = true;
      ui.univers = cfg.univers;
      ui.format = cfg.jeu === 'zero' ? 'rapproche-zero' : 'xi-aveugle';
      var fmt = PAR_FORMAT[ui.format];
      sauverSalonOnline();
      var parIdJoueur = {};
      (snap.players || snap.joueurs || []).forEach(function (j, i) {
        parIdJoueur[j.user_id || j.id] = { id: j.user_id || j.id, pseudo: j.pseudo,
          index: i, pret: !!(j.ready || j.pret), role: j.role,
          connexion: j.connection || j.connexion }; });
      (etat.joueurs || []).forEach(function (j, i) {
        var id = j.user_id || j.id;
        var base = parIdJoueur[id] || {};
        parIdJoueur[id] = { id: id, pseudo: j.pseudo || base.pseudo,
          index: j.index != null ? j.index : (base.index != null ? base.index : i),
          moi: j.moi === true, pret: j.pret != null ? !!j.pret : !!base.pret,
          role: j.role || base.role,
          connexion: j.connexion != null ? j.connexion : base.connexion }; });
      var joueurs = Object.keys(parIdJoueur).map(function (k) { return parIdJoueur[k]; })
        .sort(function (a, b) { return a.index - b.index; });
      joueurs.forEach(function (j) {
        j.moi = j.moi || (ui.onlineMe != null && String(j.id) === String(ui.onlineMe));
        j.absent = j.connexion === false ||
          ['absent', 'deconnecte', 'déconnecté', 'offline', 'hors-ligne']
            .indexOf(String(j.connexion || '').toLowerCase()) >= 0; });
      var moi = joueurs.filter(function (j) { return j.moi; })[0] || null;
      var hote = moi ? moi.role === 'hote' : !!o.hote;
      o.hote = hote;
      var autre = joueurs.filter(function (j) { return !j.moi; })[0] || null;
      var phase = etat.erreur ? 'erreur' : (etat.phase || 'configuration');
      var universNom = cfg.univers === 'anime' ? '★ L’arène shōnen'
        : cfg.univers === 'cinema' ? '🎬 La salle obscure' : '⚽ Le stade';
      var toursTotal = etat.tours_total || cfg.tours;
      var tourAffiche = Math.max(1, Math.min(toursTotal, Number(etat.tour) || 1));
      var xi = etat.xi || {}, zero = etat.zero || {};
      function pseudoUid(uid) {
        var j = joueurs.filter(function (x) { return String(x.id) === String(uid); })[0];
        return j ? j.pseudo : 'Joueur';
      }
      var corps = '<p class="c300-meta">🌐 Salon en ligne · ' + esc(fmt.nom) + ' · ' +
        universNom +
        (['choix', 'reponse', 'revelation'].indexOf(phase) >= 0
          ? ' · ' + (cfg.jeu === 'xi' ? 'Poste ' : 'Manche ') + tourAffiche + '/' + toursTotal : '') +
        (etat.manche > 1 ? ' · Manche ' + etat.manche : '') + '</p>' +
        '<h2>Code <span class="c300-code-salon">' + esc(o.code || '') + '</span></h2>' +
        '<ul class="liste-joueurs">' + joueurs.map(function (j) {
          return '<li>' + esc(j.pseudo) + (j.moi ? ' (toi)' : '') +
            (j.role === 'hote' ? ' · 👑 hôte' : '') +
            (j.pret ? ' · ✅ prêt' : ' · pas prêt') +
            (j.absent ? ' · absent' : '') + '</li>'; }).join('') + '</ul>' +
        '<p class="c300-meta">Réglages : ' + esc(fmt.nom) + ' · ' + universNom + ' · ' +
        (cfg.jeu === 'xi' ? '11 postes, premier choix verrouille' +
          (cfg.mode === 'budget' ? ' · 💰 Budget ' + (cfg.budget || 900) + ' M€' : '')
          : cfg.tours + ' manches, réponses secrètes simultanées') + '</p>';
      if (o.erreurInitiale) corps += '<p class="salon-alerte">⚠️ ' +
        esc(o.erreurInitiale) + '</p>';
      if (phase === 'erreur') {
        corps += '<p class="salon-alerte">⚠️ ' + esc(etat.erreur) + '</p>' +
          '<p>Le salon existe, mais le duel en ligne ne répond pas encore. ' +
          'Réessaie dans un instant ou joue en local même téléphone.</p>';
      } else if (phase === 'configuration' || phase === 'aucune') {
        corps += '<p>Partage le code : 2 joueurs, chacun son téléphone. ' +
          'Tout le monde se déclare prêt, puis l’hôte lance.</p>' +
          '<button class="btn btn-local" type="button" id="duel-on-pret">' +
          (moi && moi.pret ? '✅ Prêt — retirer' : 'Je suis prêt') + '</button>';
        if (hote) {
          corps += '<h3>Réglages de l’hôte</h3>';
          if (cfg.jeu === 'zero') {
            corps += '<label>Univers<select class="rech-input" id="duel-on-univers">' +
              [['football', '⚽ Le stade'], ['anime', '★ L’arène shōnen'],
               ['cinema', '🎬 La salle obscure']].map(function (u) {
                return '<option value="' + u[0] + '"' +
                  (cfg.univers === u[0] ? ' selected' : '') + '>' + u[1] + '</option>'; }).join('') +
              '</select></label>' +
              '<label>Manches<select class="rech-input" id="duel-on-tours">' +
              [1, 2, 3, 4, 5, 7, 10].map(function (n) {
                return '<option value="' + n + '"' + (cfg.tours === n ? ' selected' : '') +
                  '>' + n + (n === 1 ? ' manche éclair' : ' manches') + '</option>'; }).join('') +
              '</select></label>';
          } else {
            corps += '<p class="c300-meta">⚽ Football uniquement · 11 postes.</p>' +
              '<label>Mode<select class="rech-input" id="duel-on-mode">' +
              '<option value="classique"' + (cfg.mode !== 'budget' ? ' selected' : '') +
              '>Classique, sans budget</option>' +
              '<option value="budget"' + (cfg.mode === 'budget' ? ' selected' : '') +
              '>💰 Budget Ligue des champions</option></select></label>' +
              '<label>Budget par joueur (M€)<input class="rech-input" id="duel-on-budget" ' +
              'type="number" min="100" max="2000" step="50" value="' +
              esc(cfg.budget || 900) + '"></label>';
          }
          corps += '<button class="btn btn-local" type="button" id="duel-on-appliquer">' +
            'Appliquer les réglages</button>' +
            '<button class="btn btn-creer" type="button" id="duel-on-lancer">' +
            '▶ Lancer le duel</button>';
        } else {
          corps += '<p class="c300-meta">⏳ En attente de l’hôte : il peut encore ' +
            'changer les réglages avant le lancement.</p>';
        }
      } else if (phase === 'choix' && cfg.jeu === 'xi') {
        corps += htmlScoresDuelXi(xi, joueurs) +
          '<h2 class="compose-tour">' + esc(xi.label || xi.poste || 'Poste') + '</h2>' +
          '<p class="compose-sous">Choisis une carte à l’aveugle : valeur + année de référence seulement. ' +
          '🔒 Premier choix verrouille : la carte prise par ton adversaire se bloque. ' +
          'Les identités restent secrètes jusqu’à la révélation.</p>' +
          '<div class="duel-cartes">' + (xi.cartes || []).map(function (c, i) {
            return htmlCarteXI(c, i, { poste: xi.poste || '?',
              disabled: !!xi.j_ai_choisi,
              prise: xi.carte_prise != null ? Number(xi.carte_prise) : null,
              mienne: xi.mon_choix != null ? Number(xi.mon_choix) : null,
              budgetRestant: c.abordable === false ? -1
                : xi.budget_restant != null ? Number(xi.budget_restant)
                : (xi.budgets && xi.budgets[ui.onlineMe] != null
                  ? Number(xi.budgets[ui.onlineMe]) : null),
              reserve: xi.reserve != null ? Number(xi.reserve)
                : 11 - tourAffiche }); }).join('') + '</div>' +
          (xi.carte_prise != null && !xi.j_ai_choisi
            ? '<p class="c300-indice">🔒 Ton adversaire a verrouillé une carte : ' +
              'elle est bloquée, choisis parmi les autres.</p>' : '') +
          (xi.budgets || xi.budget_restant != null
            ? '<p class="c300-meta">💰 Budgets restants : ' + joueurs.map(function (j) {
                var bv = xi.budgets ? valeurParJoueurDuel(xi.budgets, j, j.index) : null;
                return esc(j.pseudo) + ' <b>' +
                  (bv == null ? '—' : Math.round(Number(bv))) + ' M€</b>'; })
                .join(' · ') + '</p>' : '') +
          (xi.mon_secours ? '<p class="c300-indice">🆘 Secours budget : aucune carte ' +
            'abordable, la moins chère te sera attribuée au prix de ton budget restant.</p>' : '');
        if (xi.j_ai_choisi && !xi.adversaire_a_choisi)
          corps += '<p class="c300-indice">✅ Choix envoyé. En attente de ' +
            esc(autre ? autre.pseudo : 'ton adversaire') + '…</p>';
        else if (!xi.j_ai_choisi && xi.adversaire_a_choisi)
          corps += '<p class="c300-indice">⚡ ' + esc(autre ? autre.pseudo : 'Ton adversaire') +
            ' a choisi ! À toi de trancher.</p>';
        else if (xi.j_ai_choisi && xi.adversaire_a_choisi)
          corps += '<p class="c300-meta">⏳ Révélation en cours…</p>';
        corps += htmlCompositionsDuel(xi, joueurs);
      } else if (phase === 'reponse' && cfg.jeu === 'zero') {
        corps += htmlScoresDuelZero(zero, joueurs) +
          '<article class="compose-hero zero-hero"><div><h2>' +
          esc(texteJoueur(zero.question || '')) + '</h2>' +
          '<p>Réponse secrète et simultanée : le plus proche marque 1 point, ' +
          'ton écart s’ajoute au total.</p></div></article>';
        if (zero.j_ai_repondu) {
          corps += '<p class="c300-indice">✅ Réponse envoyée en secret. ' +
            (zero.adversaire_a_repondu ? 'Révélation en cours…'
              : 'En attente de ' + esc(autre ? autre.pseudo : 'ton adversaire') + '…') + '</p>';
        } else {
          if (zero.adversaire_a_repondu)
            corps += '<p class="c300-indice">⚡ ' +
              esc(autre ? autre.pseudo : 'Ton adversaire') + ' a répondu ! À toi.</p>';
          corps += '<label>Ta réponse en ' + esc(zero.unite || 'nombre') +
            '<input class="rech-input zero-reponse" id="duel-on-reponse" type="number" ' +
            'min="0" step="any" inputmode="decimal"></label>' +
            '<button class="btn btn-creer" type="button" id="duel-on-valider">' +
            'Valider en secret</button>';
        }
      } else if (phase === 'revelation' && cfg.jeu === 'xi') {
        var rev = xi.revelation || {}, choixRev = rev.choix || {};
        corps += '<h2 class="compose-tour">✨ Révélation — ' +
          esc(xi.label || xi.poste || '') + '</h2>' +
          '<div class="zero-ecarts">' + joueurs.map(function (j) {
            var e = valeurParJoueurDuel(choixRev, j, j.index) || {};
            return '<article><b>' + esc(j.pseudo) + (j.moi ? ' (toi)' : '') + '</b>' +
              '<span>' + esc(e.nom || '—') + '</span><strong>' +
              (e.valeur != null ? esc(e.valeur) + ' M€' : '—') + '</strong>' +
              '<small>' + esc(e.label || e.poste || '') +
              (e.club ? ' · ' + esc(e.club) : '') +
              (e.annee ? ' · ' + esc(e.annee) : '') + '</small></article>'; }).join('') + '</div>';
        if ((rev.manques || []).length)
          corps += '<h3>Ce que vous avez manqué</h3><ul class="liste-joueurs">' +
            rev.manques.map(function (e) {
              return '<li>' + esc(e.nom || '—') + ' · ' + esc(e.club || '') +
                ' · ' + esc(e.valeur) + ' M€ · ' + esc(e.annee) + '</li>'; }).join('') + '</ul>';
        corps += htmlScoresDuelXi(xi, joueurs) + htmlCompositionsDuel(xi, joueurs) +
          '<button class="btn btn-creer" type="button" id="duel-on-continuer">' +
          (tourAffiche >= toursTotal ? 'Voir le verdict ▶' : 'Poste suivant ▶') + '</button>';
      } else if (phase === 'revelation' && cfg.jeu === 'zero') {
        var zr = zero.revelation || {};
        var pointsManche = joueurs.map(function (j) {
          return nombreDuel(valeurParJoueurDuel(zr.points_manche, j, j.index)) || 0; });
        var egaliteManche = pointsManche.filter(function (p) { return p > 0; }).length > 1;
        corps += '<article class="compose-hero zero-hero"><div><h2>' +
          esc(zr.valeur) + ' ' + esc(zero.unite || zr.unite || '') + '</h2>' +
          '<p>' + esc(texteJoueur(zero.question || '')) + '</p>' +
          (zr.explication ? '<small>' + esc(texteJoueur(zr.explication)) + '</small>' : '') +
          '</div></article>' +
          (egaliteManche ? '<p class="zero-egalite">🤝 Égalité de manche : 1 point chacun !</p>' : '') +
          '<div class="zero-ecarts">' + joueurs.map(function (j) {
            var rep = nombreDuel(valeurParJoueurDuel(zr.reponses, j, j.index));
            var ec = nombreDuel(valeurParJoueurDuel(zr.ecarts, j, j.index));
            var pt = pointsManche[j.index];
            return '<article' + (pt ? ' class="zero-point-manche"' : '') + '><b>' +
              esc(j.pseudo) + (j.moi ? ' (toi)' : '') + '</b><span>Réponse : ' +
              (rep == null ? '—' : rep) + '</span><strong>+' +
              (ec == null ? '—' : ec) + '</strong>' +
              (pt ? '<span class="zero-badge-point">+1 point</span>' : '') +
              '</article>'; }).join('') + '</div>' +
          htmlScoresDuelZero(zero, joueurs) +
          '<button class="btn btn-creer" type="button" id="duel-on-continuer">' +
          (tourAffiche >= toursTotal ? 'Voir le verdict ▶' : 'Manche suivante ▶') + '</button>';
      } else if (phase === 'fini' || phase === 'abandon') {
        var verdictTexte = texteVerdictDuel(
          cfg.jeu === 'xi' ? (xi.verdict || etat.verdict) : (zero.verdict || etat.verdict),
          joueurs);
        corps += '<h2>' + (phase === 'abandon' ? '🏳️ Duel abandonné'
            : '🏆 ' + esc(verdictTexte || 'Duel terminé !')) + '</h2>';
        if (phase === 'abandon' && verdictTexte)
          corps += '<p>' + esc(verdictTexte) + '</p>';
        if (cfg.jeu === 'xi')
          corps += htmlScoresDuelXi(xi, joueurs) + htmlCompositionsDuel(xi, joueurs);
        else corps += htmlScoresDuelZero(zero, joueurs);
        corps += hote
          ? '<button class="btn btn-creer" type="button" id="duel-on-revanche">' +
            'Revanche, mêmes réglages</button>'
          : '<p class="c300-meta">⏳ En attente de l’hôte pour la revanche…</p>';
      } else {
        corps += '<p class="c300-meta">⏳ Duel en cours, synchronisation…</p>';
      }
      if (['choix', 'reponse', 'revelation'].indexOf(phase) >= 0) {
        var silenceMs = ui.duelSilence &&
          ui.duelSilence.cle === signatureDuelOnline(snap, etat)
          ? Date.now() - ui.duelSilence.depuis : 0;
        if (hote && autre && (autre.absent || silenceMs >= 60000))
          corps += '<button class="suggestion" type="button" id="duel-on-forcer">' +
            'Forcer : ' + esc(autre.pseudo) +
            (autre.absent ? ' est absent' : ' ne répond plus depuis 60 s') + '</button>';
        corps += '<button class="suggestion" type="button" id="duel-on-abandonner">' +
          'Abandonner le duel</button>';
      }
      corps += '<p class="c300-erreur" id="duel-on-erreur" role="alert"></p>' +
        '<p class="c300-meta" data-poll-erreur role="status">' +
        esc(ui.pollErreur || '') + '</p>' +
        '<button class="suggestion" type="button" id="duel-on-refresh">Actualiser</button>' +
        '<button class="fermer" type="button" id="duel-on-quitter">Quitter le salon</button>';
      var f = montrer(corps);
      Object.keys(saisiesAvant).forEach(function (id) {
        var el = f.querySelector('#' + id);
        if (el && saisiesAvant[id] !== '') el.value = saisiesAvant[id]; });
      if (reponseFocus) { var rf = f.querySelector('#duel-on-reponse');
        if (rf) { rf.focus({ preventScroll: true });
          try { rf.setSelectionRange(rf.value.length, rf.value.length); } catch (e) {} } }
      function erreur(e) { ui.duelEnvoi = false;
        var z = f.querySelector('#duel-on-erreur');
        if (z) z.textContent = '⚠️ ' + erreurRpcDuel(e); }
      function agir(action) {
        if (ui.duelEnvoi || ui.onlineEnvoi) return;
        ui.duelEnvoi = true; ui.onlineEnvoi = true;
        action.action_id = actionIdCompose();
        verrouiller(f, rpc('emovie_duel_agir', { p_room: o.roomId, p_action: action }))
          .then(function () { ui.duelSilence = null; ui.duelForcerCle = null;
            ecranSalonDuelOnline(); })
          .catch(erreur)
          .finally(function () { ui.duelEnvoi = false; ui.onlineEnvoi = false; });
      }
      function agirSimple(promesseFn) {
        if (ui.onlineEnvoi) return;
        ui.onlineEnvoi = true;
        verrouiller(f, promesseFn())
          .then(function () { ecranSalonDuelOnline(); })
          .catch(erreur)
          .finally(function () { ui.onlineEnvoi = false; });
      }
      function configFormulaire() {
        var u = f.querySelector('#duel-on-univers');
        var t = f.querySelector('#duel-on-tours');
        var m = f.querySelector('#duel-on-mode');
        var b = f.querySelector('#duel-on-budget');
        return configDuelOnline(cfg.jeu, u ? u.value : cfg.univers,
          t ? t.value : cfg.tours, m ? m.value : cfg.mode,
          b ? b.value : cfg.budget);
      }
      var pret = f.querySelector('#duel-on-pret');
      if (pret) pret.onclick = function () {
        agirSimple(function () {
          return rpc('qiduel_set_ready', { p_room: o.roomId, p_ready: !(moi && moi.pret) }); }); };
      var appliquer = f.querySelector('#duel-on-appliquer');
      if (appliquer) appliquer.onclick = function () {
        var nouveau = configFormulaire();
        agirSimple(function () {
          return rpc('emovie_duel_configurer', { p_room: o.roomId, p_config: nouveau })
            .then(function () { o.config = nouveau; o.erreurInitiale = null; }); }); };
      var lancer = f.querySelector('#duel-on-lancer');
      if (lancer) lancer.onclick = function () {
        if (ui.onlineEnvoi) return;
        if (joueurs.length < 2)
          return erreur(new Error('Il faut 2 joueurs dans le salon avant de lancer.'));
        if (!joueurs.every(function (j) { return j.pret || j.role === 'hote'; }))
          return erreur(new Error('Les 2 joueurs doivent se déclarer prêts avant le lancement.'));
        var nouveau = configFormulaire();
        agirSimple(function () {
          return rpc('emovie_duel_configurer', { p_room: o.roomId, p_config: nouveau })
            .then(function () {
              o.config = nouveau; o.erreurInitiale = null;
              return o.statut === 'lobby'
                ? rpc('qiduel_start_game', { p_room: o.roomId }) : null; })
            .then(function () {
              return rpc('emovie_duel_demarrer',
                { p_room: o.roomId, p_config: nouveau }); }); }); };
      var revanche = f.querySelector('#duel-on-revanche');
      if (revanche) revanche.onclick = function () {
        agirSimple(function () {
          return rpc('emovie_duel_demarrer', { p_room: o.roomId, p_config: cfg }); }); };
      f.querySelectorAll('[data-duel-choix]').forEach(function (b) {
        b.onclick = function () {
          agir({ type: 'choix', choix: Number(b.dataset.duelChoix) }); }; });
      var valider = f.querySelector('#duel-on-valider');
      if (valider) valider.onclick = function () {
        var v = Number(f.querySelector('#duel-on-reponse').value);
        if (!isFinite(v) || v < 0)
          return erreur(new Error('Entre un nombre positif'));
        agir({ type: 'reponse', valeur: v }); };
      var saisie = f.querySelector('#duel-on-reponse');
      if (saisie) saisie.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && valider) valider.click(); });
      var continuer = f.querySelector('#duel-on-continuer');
      if (continuer) continuer.onclick = function () { agir({ type: 'continuer' }); };
      var forcer = f.querySelector('#duel-on-forcer');
      if (forcer) forcer.onclick = function () {
        var sous = phase === 'choix' ? { type: 'choix', choix: 0 }
          : phase === 'reponse' ? { type: 'reponse', valeur: 0 }
          : { type: 'continuer' };
        agir({ type: 'forcer', action: sous }); };
      var abandonner = f.querySelector('#duel-on-abandonner');
      if (abandonner) abandonner.onclick = function () {
        if (!global.confirm || global.confirm('Abandonner le duel ?'))
          agir({ type: 'abandonner' }); };
      f.querySelector('#duel-on-refresh').onclick = function () {
        if (!ui.onlineEnvoi) ecranSalonDuelOnline(); };
      f.querySelector('#duel-on-quitter').onclick = function () {
        if (ui.onlineEnvoi) return; ui.onlineEnvoi = true;
        arreterPollOnline();
        verrouiller(f, rpc('qiduel_leave_room', { p_room: o.roomId })
          .catch(function () {}))
          .then(function () { ui.onlineEnvoi = false; ui.online = null;
            ui.duelSilence = null; sauverSalonOnline(); ouvrir(); }); };
      var signature = signatureDuelOnline(snap, etat);
      if (!ui.duelSilence || ui.duelSilence.cle !== signature)
        ui.duelSilence = { cle: signature, depuis: Date.now() };
      ui.timer = setInterval(function () {
        if (!ui.online || !ui.online.duel) return;
        pollTickOnline(function () {
          return Promise.all([rpc('qiduel_room_snapshot', { p_room: o.roomId }),
            rpc('emovie_duel_etat', { p_room: o.roomId })]).then(function (r) {
            var sig2 = signatureDuelOnline(r[0], r[1]);
            rpc('qiduel_heartbeat', { p_room: o.roomId }).catch(function () {});
            if (sig2 !== signature) {
              ui.duelSilence = { cle: sig2, depuis: Date.now() };
              ui.duelForcerCle = null;
              ecranSalonDuelOnline();
            } else if (Date.now() - ui.duelSilence.depuis >= 60000 &&
                ui.duelForcerCle !== signature &&
                !document.querySelector('#duel-on-forcer')) {
              ui.duelForcerCle = signature;
              ecranSalonDuelOnline();
            }
          });
        });
      }, 2000);
      if (ui.onlineFocus) { document.removeEventListener('visibilitychange', ui.onlineFocus);
        global.removeEventListener('focus', ui.onlineFocus); }
      ui.onlineFocus = function () {
        if (ui.online && ui.online.duel && ui.feuille &&
            ui.feuille.classList.contains('ouvert') && !ui.pollEnCours &&
            document.visibilityState !== 'hidden') ecranSalonDuelOnline(); };
      document.addEventListener('visibilitychange', ui.onlineFocus);
      global.addEventListener('focus', ui.onlineFocus);
    }).catch(function (e) {
      if (gen !== ui.onlineGen || ui.online !== o) return;
      montrer('<h2>🌐 Salon duel</h2><p role="alert">⚠️ ' + esc(erreurRpcDuel(e)) +
        '</p><button class="suggestion" type="button" id="duel-on-oublier">' +
        'Oublier ce salon</button>' +
        '<button class="fermer" type="button" id="duel-on-fermer">Fermer</button>');
      var oublier = document.querySelector('#duel-on-oublier');
      if (oublier) oublier.onclick = function () {
        ui.online = null; sauverSalonOnline(); ouvrir(); };
      var b = document.querySelector('#duel-on-fermer');
      if (b) b.onclick = fermer;
    });
  }
  /* ---------- Mission3 online réel (emovie_mission3_*) ----------
     Même patron que Compose/Duel : snapshot salon + état filtré serveur,
     polling 2 s + heartbeat, reconnexion par l'état sauvé, actions avec
     action_id idempotent (réutilisé si un envoi échoue et qu'on réessaie
     la même action). Secrets côté serveur : réponses des autres et pool
     XI invisibles avant l'heure. */
  function erreurRpcMission3(e) {
    var m = erreurJoueur(e);
    return /bientôt/.test(m)
      ? 'Mission3 en ligne bientôt ; le local même téléphone marche déjà.'
      : m;
  }
  function brancherOnlineMission3(f, fmt, lireReglages) {
    function erreur(e) {
      var z = f.querySelector('#m3-on-erreur');
      if (z) z.textContent = '⚠️ ' + erreurRpcMission3(e);
    }
    f.querySelector('#m3-on-creer').onclick = function () {
      if (ui.onlineEnvoi) return;
      var p = f.querySelector('#m3-on-pseudo').value.trim();
      if (!p) return erreur(new Error('Pseudo requis'));
      var cfg = configMission3Online(fmt, lireReglages());
      ui.onlineEnvoi = true;
      verrouiller(f, authOnline().then(function (sess) {
        ui.onlineMe = sess.user && sess.user.id;
        return rpc('qiduel_create_room', { p_pseudo: p, p_game_id: 'soiree',
          p_visibility: 'prive', p_players_min: 2, p_players_max: fmt.max,
          p_teams_mode: 'individuel', p_variant: fmt.id + '|football',
          p_round_seconds: 30, p_difficulty: 2 }); })
        .then(function (r) {
          ui.online = { roomId: r.room_id || r.id, code: r.code,
            manches: cfg.manches || 11, hote: true, mission3: true, config: cfg };
          ui.format = fmt.id; ui.univers = 'football';
          sauverSalonOnline();
          return rpc('emovie_mission3_configurer',
            { p_room: ui.online.roomId, p_config: cfg })
            .catch(function (e) { ui.online.erreurInitiale = erreurRpcMission3(e); });
        })
        .then(function () { ecranSalonMission3Online(); }))
        .catch(erreur)
        .finally(function () { ui.onlineEnvoi = false; });
    };
    f.querySelector('#m3-on-rejoindre').onclick = function () {
      if (ui.onlineEnvoi) return;
      var p = f.querySelector('#m3-on-pseudo').value.trim();
      var c = f.querySelector('#m3-on-code').value.trim().toUpperCase();
      if (!p) return erreur(new Error('Pseudo requis'));
      if (!c) return erreur(new Error('Code du salon requis'));
      ui.onlineEnvoi = true;
      verrouiller(f, authOnline().then(function (sess) {
        ui.onlineMe = sess.user && sess.user.id;
        return rpc('qiduel_join_room', { p_code: c, p_pseudo: p }); })
        .then(function (r) {
          ui.online = { roomId: r.room_id || r.id, code: r.code || c,
            manches: 1, hote: false, mission3: true, config: null };
          ui.format = fmt.id; ui.univers = 'football';
          sauverSalonOnline(); ecranSalonMission3Online();
        })).catch(erreur)
        .finally(function () { ui.onlineEnvoi = false; });
    };
  }
  function htmlTerrainsM3Online(xi, joueurs, cfg) {
    var formation = (xi && xi.formation) || cfg.formation || '4-3-3';
    var coords = M3_TERRAINS[formation] || M3_TERRAINS['4-3-3'];
    var comps = (xi && xi.compositions) || {};
    return '<div class="xi-terrains-duo m3-terrains">' + joueurs.map(function (j) {
      var liste = comps[j.id] || [];
      var parSlot = {};
      liste.forEach(function (e, i) {
        parSlot[e && e.slot != null ? e.slot : i] = e; });
      var points = coords.map(function (pt, i) {
        var e = parSlot[i];
        var actif = xi && String(xi.actif) === String(j.id) &&
          Number(xi.slot) === i && !e;
        return { code: pt[0], label: M3_POSTES[pt[0]] || pt[0],
          x: pt[1], y: pt[2], actif: actif,
          nouveau: !!(xi && xi.dernier_choix &&
            String(xi.dernier_choix.par) === String(j.id) &&
            Number(xi.dernier_choix.slot) === i),
          nom: e && e.nom,
          detail: e ? 'note ' + e.note_jeu +
            (cfg.mode === 'budget' && e.prix_paye != null
              ? ' · payé ' + e.prix_paye : '') : '' };
      });
      return htmlTerrainFootball(points,
        '⚽ ' + j.pseudo + (j.moi ? ' (toi)' : '') + ' · ' + formation,
        joueurs.length > 1);
    }).join('') + '</div>';
  }
  function htmlScoresM3OnlineCulture(culture, joueurs) {
    if (!culture || !culture.scores) return '';
    return '<div class="m3-scores">' + joueurs.map(function (j) {
      return '<span' + (j.moi ? ' class="actif"' : '') + '><b>' + esc(j.pseudo) +
        (j.moi ? ' (toi)' : '') + '</b><strong>' +
        (culture.scores[j.id] != null ? culture.scores[j.id] : 0) + '</strong>' +
        '<small>' + ((culture.bonnes && culture.bonnes[j.id]) || 0) +
        ' bonne(s)</small></span>';
    }).join('') + '</div>';
  }
  function htmlScoresM3OnlineXI(xi, joueurs, cfg) {
    if (!xi || !xi.scores) return '';
    return '<div class="m3-scores">' + joueurs.map(function (j) {
      var s = xi.scores[j.id] || {};
      return '<span' + (j.moi ? ' class="actif"' : '') + '><b>' + esc(j.pseudo) +
        (j.moi ? ' (toi)' : '') + '</b><strong>' +
        (s.score != null ? s.score : '—') + '</strong><small>score XI · ' +
        (s.joueurs || 0) + '/11' +
        (s.alchimie != null ? ' · alchimie +' + s.alchimie : '') +
        (cfg.mode === 'budget' && s.budget_restant != null
          ? ' · budget ' + Math.round(Number(s.budget_restant)) + ' restant' : '') +
        '</small></span>';
    }).join('') + '</div>';
  }
  function signatureMission3Online(snap, etat) {
    var room = (snap && snap.room) || {};
    var culture = (etat && etat.culture) || {}, xi = (etat && etat.xi) || {};
    return JSON.stringify([room.status || (snap && snap.statut),
      etat && etat.erreur, etat && etat.version, etat && etat.phase,
      etat && etat.tour, etat && etat.manche, etat && etat.config,
      culture.j_ai_repondu, culture.repondu, culture.prets, culture.indices_vus,
      xi.actif, xi.slot,
      xi.dernier_choix && [xi.dernier_choix.par, xi.dernier_choix.slot,
        xi.dernier_choix.joueur_id],
      Object.keys(xi.compositions || {}).map(function (k) {
        return (xi.compositions[k] || []).length; }),
      ((snap && (snap.players || snap.joueurs)) || []).map(function (j) {
        return [j.pseudo, j.ready || j.pret, j.role, j.connection || j.connexion]; }),
      ((etat && etat.joueurs) || []).map(function (j) {
        return [j.pseudo, j.pret, j.role, j.connexion, j.abandonne]; })]);
  }
  function ecranSalonMission3Online() {
    var o = ui.online;
    if (!o) return;
    if (ui.timer) clearInterval(ui.timer);
    ui.onlineEnvoi = false;
    var gen = ++ui.onlineGen;
    var saisiesAvant = {};
    ['m3-on-reponse', 'm3-on-manches', 'm3-on-difficulte', 'm3-on-mode',
     'm3-on-formation', 'm3-on-budget'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) saisiesAvant[id] = el.value; });
    var reponseFocus = document.activeElement &&
      document.activeElement.id === 'm3-on-reponse';
    authOnline().then(function (sess) {
      ui.onlineMe = (sess.user && sess.user.id) || ui.onlineMe;
      return Promise.all([rpc('qiduel_room_snapshot', { p_room: o.roomId }),
        rpc('emovie_mission3_etat', { p_room: o.roomId })
          .catch(function (e) { return { erreur: erreurRpcMission3(e) }; })]);
    }).then(function (res) {
      if (gen !== ui.onlineGen || ui.online !== o) return;
      var snap = res[0], etat = res[1] || {};
      var roomSnap = snap.room || {};
      if (snap.me) ui.onlineMe = snap.me;
      if (etat.moi) ui.onlineMe = etat.moi;
      o.statut = roomSnap.status || snap.statut;
      if (statutFermeOnline(o.statut)) {
        ecranSortieOnline(o.code || roomSnap.code, o.statut); return; }
      if (roomSnap.code) o.code = roomSnap.code;
      var partsVar = String(roomSnap.variant || '').split('|');
      var fmtVar = formatDepuisServeur(partsVar[0]);
      if (fmtVar && fmtVar.compose) {
        o.mission3 = false; o.compose = true; sauverSalonOnline();
        ecranSalonComposeOnline(); return; }
      if (fmtVar && fmtVar.duel) {
        o.mission3 = false; o.duel = true; sauverSalonOnline();
        ecranSalonDuelOnline(); return; }
      if (fmtVar && !fmtVar.mission3) {
        o.mission3 = false; sauverSalonOnline(); ecranSalonOnline(); return; }
      var fmt = fmtVar || PAR_FORMAT[ui.format];
      if (!fmt || !fmt.mission3) fmt = PAR_FORMAT['culture-ldc'];
      /* La config serveur fait foi (rejoindre par code depuis un autre
         lobby, revanche avec d’autres réglages…). */
      var cfgBrute = etat.config || o.config || {};
      if (cfgBrute.jeu && cfgBrute.theme) {
        var fmtCfg = formatMission3(cfgBrute.jeu, cfgBrute.theme);
        if (fmtCfg) fmt = fmtCfg;
      }
      var cfg = configMission3Online(fmt, {
        manchesOnline: cfgBrute.manches, difficulte: cfgBrute.difficulte,
        mode: cfgBrute.mode, formation: cfgBrute.formation,
        budget: cfgBrute.budget });
      if (cfgBrute.jeu === 'xi' && cfgBrute.mode === 'budget' &&
          cfgBrute.budget == null && etat.xi && etat.xi.budget_initial != null)
        cfg.budget = Math.round(Number(etat.xi.budget_initial));
      o.config = cfg; o.mission3 = true;
      ui.format = fmt.id; ui.univers = 'football';
      sauverSalonOnline();
      var parIdJoueur = {};
      (snap.players || snap.joueurs || []).forEach(function (j, i) {
        var id = j.user_id || j.id;
        parIdJoueur[id] = { id: id, pseudo: j.pseudo, index: i,
          pret: !!(j.ready || j.pret), role: j.role,
          connexion: j.connection || j.connexion, abandonne: false }; });
      (etat.joueurs || []).forEach(function (j, i) {
        var id = j.user_id || j.id;
        var base = parIdJoueur[id] || {};
        parIdJoueur[id] = { id: id, pseudo: j.pseudo || base.pseudo,
          index: base.index != null ? base.index : i,
          pret: j.pret != null ? !!j.pret : !!base.pret,
          role: j.role || base.role,
          connexion: j.connexion != null ? j.connexion : base.connexion,
          abandonne: !!j.abandonne }; });
      var joueurs = Object.keys(parIdJoueur).map(function (k) {
        return parIdJoueur[k]; }).sort(function (a, b) { return a.index - b.index; });
      joueurs.forEach(function (j) {
        j.moi = ui.onlineMe != null && String(j.id) === String(ui.onlineMe);
        j.absent = j.connexion === false ||
          ['absent', 'deconnecte', 'déconnecté', 'offline', 'hors-ligne', 'parti']
            .indexOf(String(j.connexion || '').toLowerCase()) >= 0; });
      var moi = joueurs.filter(function (j) { return j.moi; })[0] || null;
      var hote = etat.hote != null && ui.onlineMe != null
        ? String(etat.hote) === String(ui.onlineMe)
        : moi ? moi.role === 'hote' : !!o.hote;
      o.hote = hote;
      var phase = etat.erreur ? 'erreur' : (etat.phase || 'configuration');
      var culture = etat.culture || {}, xi = etat.xi || {};
      var toursTotal = etat.tours_total || cfg.manches || 11;
      var tourAffiche = Math.max(1, Math.min(toursTotal, Number(etat.tour) || 1));
      function pseudoUid(uid) {
        var j = joueurs.filter(function (x) {
          return String(x.id) === String(uid); })[0];
        return j ? j.pseudo : 'Joueur';
      }
      var corps = htmlHeroMission3(fmt, '🌐 Salon en ligne · ' +
          M3_THEMES[fmt.mission3.theme] +
          (phase === 'question' || phase === 'revelation'
            ? ' · question ' + tourAffiche + '/' + toursTotal
            : phase === 'tour' ? ' · poste ' + tourAffiche + '/11' : '') +
          (etat.manche > 1 ? ' · manche ' + etat.manche : ''), true) +
        '<h2>Code <span class="c300-code-salon">' + esc(o.code || '') + '</span></h2>' +
        '<ul class="liste-joueurs">' + joueurs.map(function (j) {
          return '<li>' + esc(j.pseudo) + (j.moi ? ' (toi)' : '') +
            (j.role === 'hote' ? ' · 👑 hôte' : '') +
            (j.pret ? ' · ✅ prêt' : ' · pas prêt') +
            (j.abandonne ? ' · 🏳️ abandonné' : j.absent ? ' · absent' : '') +
            '</li>'; }).join('') + '</ul>' +
        '<p class="c300-meta">Réglages : ' + esc(resumeConfigMission3(fmt, cfg)) + '</p>';
      if (o.erreurInitiale) corps += '<p class="salon-alerte">⚠️ ' +
        esc(o.erreurInitiale) + '</p>';
      if (phase === 'erreur') {
        corps += '<p class="salon-alerte">⚠️ ' + esc(etat.erreur) + '</p>' +
          '<p>Le salon existe, mais le jeu en ligne ne répond pas encore. ' +
          'Réessaie dans un instant ou joue en local même téléphone.</p>' +
          '<button class="btn btn-local" type="button" id="m3-on-local">Jouer en local</button>';
      } else if (phase === 'configuration') {
        var minJ = 2, maxJ = fmt.max;
        corps += '<p>Partage le code : ' + minJ + ' à ' + maxJ + ' joueurs, ' +
          'chacun son téléphone. Les invités se déclarent prêts, puis l’hôte lance.</p>' +
          '<button class="btn btn-local" type="button" id="m3-on-pret">' +
          (moi && moi.pret ? '✅ Prêt — retirer' : 'Je suis prêt') + '</button>';
        if (hote) {
          corps += '<h3>Réglages de l’hôte</h3>';
          if (cfg.jeu === 'culture') {
            corps += '<div class="m3-reglages">' +
              '<label>Questions<select class="rech-input" id="m3-on-manches">' +
              [5, 10, 15, 20].map(function (n) {
                return '<option value="' + n + '"' +
                  (cfg.manches === n ? ' selected' : '') + '>' + n +
                  ' questions</option>'; }).join('') + '</select></label>' +
              '<label>Difficulté<select class="rech-input" id="m3-on-difficulte">' +
              [['0', 'Mixte'], ['1', 'Facile'], ['2', 'Moyen'], ['3', 'Difficile'],
               ['progressive', 'Progressive']].map(function (d) {
                return '<option value="' + d[0] + '"' +
                  (String(cfg.difficulte) === d[0] ? ' selected' : '') + '>' +
                  d[1] + '</option>'; }).join('') + '</select></label></div>';
          } else {
            corps += '<div class="m3-reglages">' +
              '<label>Mode<select class="rech-input" id="m3-on-mode">' +
              [['aveugle', '🙈 Cartes anonymes'], ['draft', '🃏 Draft visible'],
               ['budget', '💰 Budget']].map(function (md) {
                return '<option value="' + md[0] + '"' +
                  (cfg.mode === md[0] ? ' selected' : '') + '>' + md[1] +
                  '</option>'; }).join('') + '</select></label>' +
              '<label>Formation<select class="rech-input" id="m3-on-formation">' +
              Object.keys(M3_TERRAINS).map(function (fo) {
                return '<option value="' + fo + '"' +
                  (cfg.formation === fo ? ' selected' : '') + '>' + fo +
                  '</option>'; }).join('') + '</select></label>' +
              '<label>Budget (mode budget)<select class="rech-input" id="m3-on-budget">' +
              [160, 200, 240, 280].map(function (b) {
                return '<option value="' + b + '"' +
                  (cfg.budget === b ? ' selected' : '') + '>' + b +
                  '</option>'; }).join('') + '</select></label></div>';
          }
          corps += '<button class="btn btn-local" type="button" id="m3-on-appliquer">' +
            'Appliquer les réglages</button>' +
            '<button class="btn btn-creer" type="button" id="m3-on-lancer">▶ Lancer la partie</button>';
        } else {
          corps += '<p class="c300-meta">⏳ En attente de l’hôte : il peut encore ' +
            'changer les réglages avant le lancement.</p>';
        }
      } else if (phase === 'question' && cfg.jeu === 'culture') {
        corps += htmlScoresM3OnlineCulture(culture, joueurs) +
          '<article class="m3-question"><p class="m3-chips"><span>' +
          esc(culture.categorie || '') + '</span><span>' +
          esc(M3_TYPES[culture.type] || culture.type || '') + '</span><span>' +
          '★'.repeat(culture.difficulte || 1) + '</span></p>' +
          '<h2>' + esc(texteJoueur(culture.question || '')) + '</h2>' +
          ((culture.indices || []).length
            ? '<ul class="m3-indices">' + culture.indices.map(function (x) {
                return '<li>🔎 ' + esc(texteJoueur(x)) + '</li>'; }).join('') + '</ul>'
            : '') + '</article>';
        var repondu = culture.repondu || {};
        corps += '<p class="c300-meta">' + joueurs.map(function (j) {
          return esc(j.pseudo) + (repondu[j.id] ? ' ✅' : ' ⏳'); }).join(' · ') + '</p>';
        if (culture.j_ai_repondu) {
          corps += '<p class="c300-indice">✅ Réponse envoyée en secret. ' +
            'En attente des autres…</p>';
        } else {
          if ((culture.indices_total || 0) > (culture.indices_vus || 0))
            corps += '<button class="suggestion" type="button" id="m3-on-indice">🔎 ' +
              ((culture.indices_vus || 0) > 0
                ? 'Indice suivant (−25 % de points)' : 'Premier indice') + '</button>';
          if (culture.type === 'qcm' || culture.type === 'vrai-faux') {
            corps += '<div class="choix-partie m3-choix">' +
              (culture.choix || []).map(function (c, i) {
                return '<button type="button" data-m3-on-choix="' + i + '">' +
                  esc(c) + '</button>'; }).join('') + '</div>';
          } else if (culture.type === 'nombre') {
            corps += '<label>Ta réponse' + (culture.unite
                ? ' en ' + esc(culture.unite) : '') +
              '<input class="rech-input m3-reponse" id="m3-on-reponse" type="number" ' +
              'step="any" inputmode="decimal" autocomplete="off"></label>' +
              '<button class="btn btn-creer" type="button" id="m3-on-valider">Valider en secret</button>';
          } else {
            corps += '<label>Ta réponse<input class="rech-input m3-reponse" ' +
              'id="m3-on-reponse" maxlength="200" autocomplete="off" ' +
              'placeholder="Écris ta réponse…"></label>' +
              '<button class="btn btn-creer" type="button" id="m3-on-valider">Valider en secret</button>';
          }
        }
      } else if (phase === 'revelation' && cfg.jeu === 'culture') {
        var rev = culture.revelation || {};
        var correcte = rev.correcte || {};
        corps += '<article class="m3-question"><h2>✨ Révélation</h2>' +
          '<p>' + esc(texteJoueur(rev.question || culture.question || '')) + '</p>' +
          '<p>Réponse : <b>' + esc(correcte.texte != null ? correcte.texte
            : correcte.valeur) +
          (correcte.unite ? ' ' + esc(correcte.unite) : '') + '</b></p>' +
          (correcte.explication ? '<p class="c300-meta">' +
            esc(texteJoueur(correcte.explication)) + '</p>' : '') + '</article>' +
          '<div class="zero-ecarts m3-reponses">' + joueurs.map(function (j) {
            var rep = (rev.reponses || {})[j.id] || {};
            var texteRep = rep.texte != null ? rep.texte
              : rep.valeur != null ? rep.valeur
              : rep.choix != null && rev.choix ? rev.choix[rep.choix] : null;
            return '<article' + (rep.juste ? ' class="zero-point-manche"' : '') +
              '><b>' + esc(j.pseudo) + (j.moi ? ' (toi)' : '') + '</b><span>' +
              (rep.repondu ? esc(texteRep != null ? texteRep : '—')
                : 'pas de réponse') + '</span><strong>' +
              (rep.juste ? '✅' : '❌') + ' +' + (rep.points || 0) + '</strong></article>';
          }).join('') + '</div>' +
          htmlScoresM3OnlineCulture(culture, joueurs);
        var prets = culture.prets || {};
        if (prets[ui.onlineMe]) {
          corps += '<p class="c300-indice">✅ Prêt pour la suite. En attente de ' +
            joueurs.filter(function (j) { return !prets[j.id] && !j.abandonne; })
              .map(function (j) { return esc(j.pseudo); }).join(', ') + '…</p>';
        } else {
          corps += '<button class="btn btn-creer" type="button" id="m3-on-continuer">' +
            (tourAffiche >= toursTotal ? 'Voir le verdict ▶' : 'Question suivante ▶') +
            '</button>';
        }
      } else if (phase === 'tour' && cfg.jeu === 'xi') {
        corps += htmlScoresM3OnlineXI(xi, joueurs, cfg);
        if (xi.dernier_choix && xi.dernier_choix.nom)
          corps += '<p class="c300-indice">✨ ' +
            esc(pseudoUid(xi.dernier_choix.par)) + ' a placé <b>' +
            esc(xi.dernier_choix.nom) + '</b> (' +
            esc(xi.dernier_choix.label || xi.dernier_choix.poste || '') + ')' +
            (xi.dernier_choix.secours ? ' · 🆘 secours' : '') + '.</p>';
        corps += '<h2 class="compose-tour">' +
          (xi.mon_tour ? 'À toi de choisir' : 'Au tour de ' + pseudoUid(xi.actif)) +
          ' · ' + esc(xi.label || M3_POSTES[xi.poste] || xi.poste || '') + '</h2>';
        if (cfg.mode === 'budget' && xi.budgets)
          corps += '<p class="c300-meta">💰 Budgets restants : ' + joueurs.map(function (j) {
            return esc(j.pseudo) + ' <b>' +
              (xi.budgets[j.id] != null ? Math.round(Number(xi.budgets[j.id])) : '—') +
              '</b>'; }).join(' · ') +
            (xi.reserve != null ? ' · réserve à garder : ' +
              Math.round(Number(xi.reserve)) : '') + '</p>';
        if (xi.mon_tour) {
          var props = xi.propositions || [];
          if (props.length) {
            corps += '<div class="m3-offres">' + props.map(function (p, i) {
              var carte = p.carte != null ? p.carte : i;
              var inabordable = cfg.mode === 'budget' && p.abordable === false;
              var stats = htmlStatsJoueurM3({ titres: p.titres, buts: p.buts,
                matchs: p.matchs, participations: p.participations });
              if (cfg.mode === 'draft') {
                return '<button type="button" class="m3-offre" data-m3-on-carte="' +
                  carte + '"><b>' + esc(p.nom) + '</b><span>' + esc(p.poste) +
                  ' · ' + esc(p.equipe) + ' · ' + esc(p.nationalite) + '</span>' +
                  '<small>' + esc(stats) + '</small><span class="m3-chips">' +
                  '<span>note ' + esc(p.note_jeu) + '</span><span>valeur ' +
                  esc(p.valeur_jeu) + '</span></span></button>';
              }
              return '<button type="button" class="m3-offre m3-anonyme' +
                (inabordable ? ' cher' : '') + '" data-m3-on-carte="' + carte + '"' +
                (inabordable ? ' disabled' : '') + '>' +
                '<span class="xi-carte-mystere" aria-hidden="true">?</span>' +
                '<b>' + esc(p.nationalite || 'Joueur mystère') + '</b>' +
                '<small>' + esc(stats) + '</small>' +
                (cfg.mode === 'budget'
                  ? '<span class="m3-chips"><span>prix ' + esc(p.prix) + '</span>' +
                    (inabordable ? '<span>💰 trop cher</span>' : '') + '</span>'
                  : '') + '</button>';
            }).join('') + '</div>' +
            '<p class="c300-meta">' + (cfg.mode === 'draft'
              ? 'Touche un joueur : il entre dans ton XI à ce poste.'
              : 'Cartes anonymes : touche-en une pour découvrir qui tu as recruté.') +
              '</p>';
          }
          if (xi.secours_possible)
            corps += '<p class="c300-indice">🆘 Aucune offre abordable : le serveur ' +
              'peut te donner le joueur compatible le moins cher, au prix plafonné.</p>' +
              '<button class="btn btn-creer" type="button" id="m3-on-secours">' +
              '🆘 Prendre le secours</button>';
        } else {
          corps += '<p class="c300-meta">⏳ ' + esc(pseudoUid(xi.actif)) +
            ' choisit son joueur, ses propositions restent secrètes. ' +
            'Les terrains se remplissent en direct.</p>';
        }
        corps += htmlTerrainsM3Online(xi, joueurs, cfg);
      } else if (phase === 'fini' || phase === 'abandon') {
        var verdict = etat.verdict || {};
        corps += '<h2 class="m3-verdict">' +
          (phase === 'abandon' ? '🏳️ Partie abandonnée'
            : '🏆 ' + esc(verdict.texte || 'Partie terminée !')) + '</h2>';
        if (phase === 'abandon' && verdict.texte)
          corps += '<p>' + esc(verdict.texte) + '</p>';
        if (cfg.jeu === 'culture') {
          var clCulture = joueurs.slice().sort(function (a, b) {
            return ((culture.scores || {})[b.id] || 0) -
              ((culture.scores || {})[a.id] || 0); });
          corps += '<ol class="classement-partie">' + clCulture.map(function (j, i) {
            return '<li><span>' + (i + 1) + '. ' + esc(j.pseudo) +
              (j.moi ? ' (toi)' : '') + ' <small>' +
              ((culture.bonnes || {})[j.id] || 0) + ' bonne(s)</small></span><b>' +
              ((culture.scores || {})[j.id] || 0) + ' pts</b></li>';
          }).join('') + '</ol>';
        } else {
          corps += htmlScoresM3OnlineXI(xi, joueurs, cfg) +
            htmlTerrainsM3Online(xi, joueurs, cfg);
        }
        corps += '<button class="btn btn-local" type="button" id="m3-on-pret">' +
          (moi && moi.pret ? '✅ Prêt pour la revanche — retirer'
            : 'Je suis prêt pour la revanche') + '</button>';
        corps += hote
          ? '<button class="btn btn-creer" type="button" id="m3-on-revanche">' +
            'Revanche, mêmes réglages</button>'
          : '<p class="c300-meta">⏳ En attente de l’hôte pour la revanche…</p>';
      } else {
        corps += '<p class="c300-meta">⏳ Partie en cours, synchronisation…</p>';
      }
      var enAttente = [];
      if (phase === 'question')
        enAttente = joueurs.filter(function (j) {
          return !j.moi && !j.abandonne && !(culture.repondu || {})[j.id]; });
      else if (phase === 'revelation')
        enAttente = joueurs.filter(function (j) {
          return !j.moi && !j.abandonne && !(culture.prets || {})[j.id]; });
      else if (phase === 'tour' && xi.actif && String(xi.actif) !== String(ui.onlineMe))
        enAttente = joueurs.filter(function (j) {
          return String(j.id) === String(xi.actif); });
      if (['question', 'revelation', 'tour'].indexOf(phase) >= 0) {
        var silenceMs = ui.m3Silence &&
          ui.m3Silence.cle === signatureMission3Online(snap, etat)
          ? Date.now() - ui.m3Silence.depuis : 0;
        if (hote && enAttente.length &&
            (enAttente.some(function (j) { return j.absent; }) || silenceMs >= 60000))
          corps += '<button class="suggestion" type="button" id="m3-on-forcer">' +
            'Forcer : ' + enAttente.map(function (j) { return esc(j.pseudo); })
              .join(', ') +
            (enAttente.some(function (j) { return j.absent; })
              ? ' absent(s)' : ' ne répond(ent) plus depuis 60 s') + '</button>';
        corps += '<button class="suggestion" type="button" id="m3-on-abandonner">' +
          'Abandonner la partie</button>';
      }
      corps += '<p class="c300-erreur" id="m3-on-erreur" role="alert"></p>' +
        '<p class="c300-meta" data-poll-erreur role="status">' +
        esc(ui.pollErreur || '') + '</p>' +
        '<button class="suggestion" type="button" id="m3-on-refresh">Actualiser</button>' +
        '<button class="fermer" type="button" id="m3-on-quitter">Quitter le salon</button>';
      var f = montrer(corps);
      Object.keys(saisiesAvant).forEach(function (id) {
        var el = f.querySelector('#' + id);
        if (el && saisiesAvant[id] !== '') el.value = saisiesAvant[id]; });
      if (reponseFocus) { var rf = f.querySelector('#m3-on-reponse');
        if (rf && rf.focus) { rf.focus({ preventScroll: true });
          try { rf.setSelectionRange(rf.value.length, rf.value.length); } catch (e) {} } }
      function erreur(e) { ui.onlineEnvoi = false;
        var z = f.querySelector('#m3-on-erreur');
        if (z) z.textContent = '⚠️ ' + erreurRpcMission3(e); }
      function agir(action) {
        if (ui.onlineEnvoi) return;
        ui.onlineEnvoi = true;
        var cle = JSON.stringify([etat.version, phase, etat.tour, action]);
        if (!ui.m3Action || ui.m3Action.cle !== cle)
          ui.m3Action = { cle: cle, id: actionIdCompose() };
        action.action_id = ui.m3Action.id;
        verrouiller(f, rpc('emovie_mission3_agir',
            { p_room: o.roomId, p_action: action }))
          .then(function () {
            ui.m3Action = null; ui.m3Silence = null; ui.m3ForcerCle = null;
            ecranSalonMission3Online(); })
          .catch(erreur)
          .finally(function () { ui.onlineEnvoi = false; });
      }
      function agirSimple(promesseFn) {
        if (ui.onlineEnvoi) return;
        ui.onlineEnvoi = true;
        verrouiller(f, promesseFn())
          .then(function () { ecranSalonMission3Online(); })
          .catch(erreur)
          .finally(function () { ui.onlineEnvoi = false; });
      }
      function configFormulaire() {
        if (cfg.jeu === 'culture') {
          var mm = f.querySelector('#m3-on-manches');
          var dd = f.querySelector('#m3-on-difficulte');
          return configMission3Online(fmt, {
            manchesOnline: mm ? mm.value : cfg.manches,
            difficulte: dd ? dd.value : cfg.difficulte });
        }
        var md = f.querySelector('#m3-on-mode');
        var fo = f.querySelector('#m3-on-formation');
        var bb = f.querySelector('#m3-on-budget');
        return configMission3Online(fmt, {
          mode: md ? md.value : cfg.mode,
          formation: fo ? fo.value : cfg.formation,
          budget: bb ? bb.value : cfg.budget });
      }
      var pret = f.querySelector('#m3-on-pret');
      if (pret) pret.onclick = function () {
        agirSimple(function () {
          return rpc('qiduel_set_ready',
            { p_room: o.roomId, p_ready: !(moi && moi.pret) }); }); };
      var appliquer = f.querySelector('#m3-on-appliquer');
      if (appliquer) appliquer.onclick = function () {
        var nouveau = configFormulaire();
        agirSimple(function () {
          return rpc('emovie_mission3_configurer',
              { p_room: o.roomId, p_config: nouveau })
            .then(function () { o.config = nouveau; o.erreurInitiale = null; }); }); };
      var lancer = f.querySelector('#m3-on-lancer');
      if (lancer) lancer.onclick = function () {
        var presents = joueurs.filter(function (j) {
          return String(j.connexion || '').toLowerCase() !== 'parti'; });
        if (presents.length < 2 || presents.length > fmt.max)
          return erreur(new Error(fmt.nom + ' en ligne se joue à 2–' + fmt.max +
            ' joueurs présents (actuellement ' + presents.length + ').'));
        if (!presents.every(function (j) { return j.pret || j.role === 'hote'; }))
          return erreur(new Error(
            'Tous les invités doivent se déclarer prêts avant le lancement.'));
        var nouveau = configFormulaire();
        agirSimple(function () {
          return rpc('emovie_mission3_configurer',
              { p_room: o.roomId, p_config: nouveau })
            .then(function () {
              o.config = nouveau; o.erreurInitiale = null;
              return o.statut === 'lobby'
                ? rpc('qiduel_start_game', { p_room: o.roomId }) : null; })
            .then(function () {
              return rpc('emovie_mission3_demarrer',
                { p_room: o.roomId, p_config: nouveau }); }); }); };
      var revanche = f.querySelector('#m3-on-revanche');
      if (revanche) revanche.onclick = function () {
        var presents = joueurs.filter(function (j) {
          return String(j.connexion || '').toLowerCase() !== 'parti' &&
            !j.abandonne; });
        if (!presents.every(function (j) { return j.pret || j.role === 'hote'; }))
          return erreur(new Error(
            'Tous les invités doivent se déclarer prêts pour la revanche.'));
        agirSimple(function () {
          return rpc('emovie_mission3_demarrer',
            { p_room: o.roomId, p_config: cfg }); }); };
      var local = f.querySelector('#m3-on-local');
      if (local) local.onclick = function () { ecranLobbyMission3(fmt); };
      f.querySelectorAll('[data-m3-on-choix]').forEach(function (b) {
        b.onclick = function () {
          agir({ type: 'reponse', choix: Number(b.dataset.m3OnChoix) }); }; });
      var valider = f.querySelector('#m3-on-valider');
      if (valider) valider.onclick = function () {
        var v = f.querySelector('#m3-on-reponse').value.trim();
        if (!v) return erreur(new Error('Écris une réponse avant de valider.'));
        if (culture.type === 'nombre') {
          var n = Number(v.replace(',', '.'));
          if (!isFinite(n)) return erreur(new Error('Entre un nombre.'));
          agir({ type: 'reponse', valeur: n });
        } else agir({ type: 'reponse', texte: v });
      };
      var saisie = f.querySelector('#m3-on-reponse');
      if (saisie && saisie.addEventListener) saisie.addEventListener('keydown',
        function (e) { if (e.key === 'Enter' && valider) valider.click(); });
      var indice = f.querySelector('#m3-on-indice');
      if (indice) indice.onclick = function () { agir({ type: 'indice' }); };
      var continuer = f.querySelector('#m3-on-continuer');
      if (continuer) continuer.onclick = function () {
        agir({ type: 'continuer' }); };
      f.querySelectorAll('[data-m3-on-carte]').forEach(function (b) {
        b.onclick = function () {
          agir({ type: 'choix', choix: Number(b.dataset.m3OnCarte) }); }; });
      var secours = f.querySelector('#m3-on-secours');
      if (secours) secours.onclick = function () {
        agir({ type: 'choix', choix: 0 }); };
      var forcer = f.querySelector('#m3-on-forcer');
      if (forcer) forcer.onclick = function () { agir({ type: 'forcer' }); };
      var abandonner = f.querySelector('#m3-on-abandonner');
      if (abandonner) abandonner.onclick = function () {
        if (!global.confirm || global.confirm('Abandonner la partie ?'))
          agir({ type: 'abandonner' }); };
      f.querySelector('#m3-on-refresh').onclick = function () {
        if (!ui.onlineEnvoi) ecranSalonMission3Online(); };
      f.querySelector('#m3-on-quitter').onclick = function () {
        if (ui.onlineEnvoi) return; ui.onlineEnvoi = true;
        arreterPollOnline();
        verrouiller(f, rpc('qiduel_leave_room', { p_room: o.roomId })
          .catch(function () {}))
          .then(function () {
            ui.onlineEnvoi = false; ui.online = null; ui.m3Silence = null;
            sauverSalonOnline(); ouvrir(); }); };
      var signature = signatureMission3Online(snap, etat);
      if (!ui.m3Silence || ui.m3Silence.cle !== signature)
        ui.m3Silence = { cle: signature, depuis: Date.now() };
      ui.timer = setInterval(function () {
        if (!ui.online || !ui.online.mission3) return;
        pollTickOnline(function () {
          return Promise.all([rpc('qiduel_room_snapshot', { p_room: o.roomId }),
            rpc('emovie_mission3_etat', { p_room: o.roomId })
              .catch(function (e) { return { erreur: erreurRpcMission3(e) }; })])
            .then(function (r) {
              var sig2 = signatureMission3Online(r[0], r[1]);
              rpc('qiduel_heartbeat', { p_room: o.roomId }).catch(function () {});
              if (sig2 !== signature) {
                ui.m3Silence = { cle: sig2, depuis: Date.now() };
                ui.m3ForcerCle = null;
                ecranSalonMission3Online();
              } else if (Date.now() - ui.m3Silence.depuis >= 60000 &&
                  ui.m3ForcerCle !== signature &&
                  !document.querySelector('#m3-on-forcer')) {
                ui.m3ForcerCle = signature;
                ecranSalonMission3Online();
              }
            });
        });
      }, 2000);
      if (ui.onlineFocus) { document.removeEventListener('visibilitychange',
          ui.onlineFocus);
        global.removeEventListener('focus', ui.onlineFocus); }
      ui.onlineFocus = function () {
        if (ui.online && ui.online.mission3 && ui.feuille &&
            ui.feuille.classList.contains('ouvert') && !ui.pollEnCours &&
            document.visibilityState !== 'hidden') ecranSalonMission3Online(); };
      document.addEventListener('visibilitychange', ui.onlineFocus);
      global.addEventListener('focus', ui.onlineFocus);
    }).catch(function (e) {
      if (gen !== ui.onlineGen || ui.online !== o) return;
      montrer('<h2>🌐 Salon Mission3</h2><p role="alert">⚠️ ' +
        esc(erreurRpcMission3(e)) + '</p>' +
        '<button class="suggestion" type="button" id="m3-on-oublier">Oublier ce salon</button>' +
        '<button class="fermer" type="button" id="m3-on-fermer">Fermer</button>');
      var oublier = document.querySelector('#m3-on-oublier');
      if (oublier) oublier.onclick = function () {
        ui.online = null; sauverSalonOnline(); ouvrir(); };
      var b = document.querySelector('#m3-on-fermer');
      if (b) b.onclick = fermer;
    });
  }
  function ecranSalonOnline() {
    var o = ui.online, fmt = PAR_FORMAT[ui.format];
    if (!o) return;
    if (ui.timer) clearInterval(ui.timer);
    var gen = ++ui.onlineGen;
    /* Saisies à préserver au rerender : valeur / texte + focus. */
    var saisiesAvant = {};
    ['soiree-on-valeur', 'soiree-on-texte'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) saisiesAvant[id] = el.value; });
    var saisieFocusId = document.activeElement &&
      ['soiree-on-valeur', 'soiree-on-texte'].indexOf(document.activeElement.id) >= 0
      ? document.activeElement.id : null;
    /* onlineMe résolu avant tout rendu (reprise / routage inclus). */
    authOnline().then(function (sess) {
      ui.onlineMe = (sess.user && sess.user.id) || ui.onlineMe;
      return Promise.all([rpc('qiduel_room_snapshot', { p_room: o.roomId }),
        rpc('emovie_soiree_etat', { p_room: o.roomId })
          .catch(function (e) { return { erreur: erreurJoueur(e) }; })]);
    })
    .then(function (res) {
      if (gen !== ui.onlineGen || ui.online !== o) return;
      var snap = res[0], etat = res[1];
      var roomSnap = snap.room || {};
      if (snap.me) ui.onlineMe = snap.me;
      o.statut = roomSnap.status || snap.statut;
      if (statutFermeOnline(o.statut)) {
        ecranSortieOnline(o.code || roomSnap.code, o.statut); return; }
      if (roomSnap.code) o.code = roomSnap.code;
      var partsVar = String(roomSnap.variant || '').split('|');
      var fmtSnap = formatDepuisServeur(partsVar[0]);
      if (fmtSnap) { ui.format = fmtSnap.id; fmt = fmtSnap; }
      if (['football', 'anime', 'cinema'].indexOf(partsVar[1]) >= 0) ui.univers = partsVar[1];
      if (etat.univers) ui.univers = etat.univers;
      if (fmt.compose) { o.compose = true; sauverSalonOnline();
        ecranSalonComposeOnline(); return; }
      if (fmt.duel) { o.duel = true;
        if (!o.config) o.config = configDuelOnline(fmt.duel, ui.univers, o.manches);
        sauverSalonOnline(); ecranSalonDuelOnline(); return; }
      sauverSalonOnline();
      var joueursSnap = snap.players || snap.joueurs || [];
      var moiSnap = joueursSnap.filter(function (j) {
        return ui.onlineMe != null &&
          String(j.user_id || j.id) === String(ui.onlineMe); })[0];
      if (moiSnap) o.hote = moiSnap.role === 'hote';
      var joueurs = joueursSnap.map(function (j) {
        return '<li>' + esc(j.pseudo) + (j.role === 'hote' ? ' · hôte' : '') +
          (j.ready || j.pret ? ' · prêt' : '') + '</li>'; }).join('');
      var corps = '<p class="c300-meta">🌐 Salon en ligne · ' + esc(fmt.nom) + '</p>' +
        '<h2>Code <span class="c300-code-salon">' + esc(o.code) + '</span></h2>' +
        '<ul class="liste-joueurs">' + joueurs + '</ul>';
      var prompt = etat.prompt;
      if (etat.erreur) {
        corps += '<p class="salon-alerte">⚠️ ' + esc(etat.erreur) + '</p>';
      } else if (!etat.phase || etat.phase === 'aucune') {
        corps += '<p>Partage le code, tout le monde se déclare prêt, puis l’hôte lance.</p>' +
          '<button class="btn btn-local" type="button" id="soiree-on-pret">Je suis prêt</button>' +
          (o.hote ? '<button class="btn btn-creer" type="button" id="soiree-on-lancer">Lancer la soirée</button>'
                  : '<p class="c300-meta">En attente de l’hôte…</p>');
      } else if (etat.phase === 'prompt' && prompt) {
        var deja = (etat.joueurs || []).filter(function (j) {
          return ui.onlineMe != null && String(j.id) === String(ui.onlineMe); })[0];
        var monTour = !prompt.joueur_id ||
          (ui.onlineMe != null && String(prompt.joueur_id) === String(ui.onlineMe));
        corps += '<p class="c300-meta">Manche ' + etat.manche + '/' + etat.manches +
          ' · réponses ' + (etat.joueurs || []).filter(function (j) { return j.a_repondu; }).length +
          '/' + (etat.joueurs || []).length + '</p>' +
          '<h2>' + esc(texteJoueur(prompt.titre)) + '</h2><p>' + esc(texteJoueur(prompt.corps)) + '</p>';
        if (prompt.secret_pour != null)
          corps += '<p class="c300-indice">🔒 Ton mot secret : <b>' +
            esc(prompt.secret_pour) + '</b></p>';
        if ((prompt.items || []).length)
          corps += '<div class="' + (etat.format === 'connexions' ? 'cx-grille' : 'choix-partie') + '">' + prompt.items.map(function (x) {
            var selAvant = ui.onlineSelectionCle === prompt.id &&
              (ui.onlineSelection || []).indexOf(x.id) >= 0;
            return '<button type="button" data-on-item="' + esc(x.id) + '"' +
              (selAvant ? ' class="' + (etat.format === 'connexions' ? 'cx-carte ' : '') + 'choisi"' : (etat.format === 'connexions' ? ' class="cx-carte"' : '')) + '>' +
              (etat.format === 'connexions' ? '<b>' + esc(x.label) + '</b><span class="cx-check">✓</span>' : esc(x.label)) + (etat.format !== 'connexions' && x.tags && x.tags.length
                ? '<br><small>' + esc(x.tags.join(' · ')) + '</small>' : '') +
              (x.valeur_jeu != null ? '<br><small>Valeur de jeu : ' + x.valeur_jeu + '</small>' : '') +
              '</button>'; }).join('') + '</div>';
        if (!monTour) corps += '<p class="c300-meta">⏳ Au tour d’un autre joueur…</p>';
        else if (deja && deja.a_repondu && !prompt.joueur_id)
          corps += '<p class="c300-indice">✅ Réponse envoyée. En attente du groupe…</p>';
        else if (prompt.kind === 'bid')
          corps += '<label>Enchère (budget restant ' + prompt.budget + ')' +
            '<input class="rech-input" id="soiree-on-valeur" type="number" min="0" max="' +
            prompt.budget + '" value="0"></label>' +
            '<button class="btn btn-creer" type="button" id="soiree-on-valider">Enchérir en secret</button>';
        else if (prompt.kind === 'nombre')
          corps += '<label>Ta réponse<input class="rech-input" id="soiree-on-valeur" type="number"></label>' +
            '<button class="btn btn-creer" type="button" id="soiree-on-valider">Valider</button>';
        else if (prompt.kind === 'texte')
          corps += '<label>Ta réponse<input class="rech-input" id="soiree-on-texte" maxlength="80" autocomplete="off"></label>' +
            '<button class="btn btn-creer" type="button" id="soiree-on-valider">Valider</button>';
        else if (prompt.kind === 'choix' || prompt.kind === 'vote') {
          corps += '<div class="choix-partie">' + (prompt.options || []).map(function (x) {
            return '<button type="button" data-on-choix="' + esc(x.valeur) + '">' +
              esc(x.label) + '</button>'; }).join('') + '</div>';
          if (etat.format === 'plus-titres-risque')
            corps += '<label>Mise en points (0 à 50)<input class="rech-input" ' +
              'id="soiree-on-valeur" type="number" min="0" max="50" value="10"></label>' +
              '<p class="c300-meta">Choisis d’abord ta mise, puis touche ta réponse.</p>';
        } else if (prompt.kind === 'select' || prompt.kind === 'assign')
          corps += '<p class="c300-meta" id="soiree-on-selection">Touche les éléments dans ton ordre.</p>' +
            '<button class="btn btn-creer" type="button" id="soiree-on-valider">Valider ma sélection</button>';
        if (o.hote) corps += '<button class="suggestion" type="button" id="soiree-on-forcer">' +
          'Révéler avec les réponses reçues</button>';
      } else if (etat.phase === 'revelation' || etat.phase === 'termine') {
        var classement = (etat.joueurs || []).slice().sort(function (a, b) { return b.score - a.score; });
        corps += '<div class="c300-verdict ok"><h2>' +
          (etat.phase === 'termine' ? '🏆 Soirée terminée' : '✨ Révélation') + '</h2>' +
          (etat.revelation && etat.revelation.bonne
            ? '<p class="c300-reponse">' + esc(etat.revelation.bonne) + '</p>' : '') +
          (etat.revelation && etat.revelation.valeur != null
            ? '<p class="c300-points">' + esc(etat.revelation.valeur) + '</p>' : '') +
          '<ul class="liste-joueurs">' + classement.map(function (j, i) {
            return '<li>' + (i + 1) + '. ' + esc(j.pseudo) + ' — ' + j.score + ' pts' +
              (etat.revelation && etat.revelation.points
                ? ' (' + (etat.revelation.points[j.id] >= 0 ? '+' : '') +
                  etat.revelation.points[j.id] + ')' : '') + '</li>'; }).join('') +
          '</ul></div>' +
          (o.hote ? '<button class="btn btn-creer" type="button" id="soiree-on-forcer">' +
            (etat.phase === 'termine' ? 'Revanche' : 'Manche suivante') + '</button>'
                  : '<p class="c300-meta">En attente de l’hôte…</p>');
      }
      corps += '<p class="c300-erreur" id="soiree-on-erreur" role="alert"></p>' +
        '<p class="c300-meta" data-poll-erreur role="status">' +
        esc(ui.pollErreur || '') + '</p>' +
        '<button class="suggestion" type="button" id="soiree-on-refresh">Actualiser</button>' +
        '<button class="fermer" type="button" id="soiree-on-quitter">Quitter le salon</button>';
      var f = montrer(corps);
      Object.keys(saisiesAvant).forEach(function (id) {
        var el = f.querySelector('#' + id);
        if (el && saisiesAvant[id] !== '') el.value = saisiesAvant[id]; });
      if (saisieFocusId) { var sf = f.querySelector('#' + saisieFocusId);
        if (sf) { sf.focus({ preventScroll: true });
          try { sf.setSelectionRange(sf.value.length, sf.value.length); } catch (e) {} } }
      function erreur(e) { var z = f.querySelector('#soiree-on-erreur');
        if (z) z.textContent = '⚠️ ' + erreurJoueur(e); }
      function agir(action, rollback) {
        if (ui.onlineEnvoi) { if (rollback) rollback(); return; }
        ui.onlineEnvoi = true;
        action.prompt_id = prompt.id; action.type = prompt.kind;
        verrouiller(f, rpc('emovie_soiree_agir', { p_room: o.roomId, p_action: action }))
          .then(function () { ui.onlineSelection = null;
            ui.onlineSelectionCle = null; ecranSalonOnline(); })
          .catch(function (e) { if (rollback) rollback(); erreur(e); })
          .finally(function () { ui.onlineEnvoi = false; });
      }
      function agirSimple(promesseFn) {
        if (ui.onlineEnvoi) return;
        ui.onlineEnvoi = true;
        verrouiller(f, promesseFn()).then(ecranSalonOnline).catch(erreur)
          .finally(function () { ui.onlineEnvoi = false; });
      }
      f.querySelector('#soiree-on-refresh').onclick = function () {
        if (!ui.onlineEnvoi) ecranSalonOnline(); };
      var pret = f.querySelector('#soiree-on-pret');
      if (pret) pret.onclick = function () {
        agirSimple(function () {
          return rpc('qiduel_set_ready', { p_room: o.roomId, p_ready: true }); }); };
      var lancer = f.querySelector('#soiree-on-lancer');
      if (lancer) lancer.onclick = function () {
        if (ui.onlineEnvoi) return;
        var minimum = Math.max(2, fmt.min);
        if (joueursSnap.length < minimum)
          return erreur(new Error('Il faut au moins ' + minimum +
            ' joueurs dans le salon avant de lancer.'));
        if (!joueursSnap.every(function (j) { return j.ready || j.pret || j.role === 'hote'; }))
          return erreur(new Error('Tous les joueurs doivent se déclarer prêts avant le lancement.'));
        ui.onlineSlots = {};
        agirSimple(function () {
          var depart = o.statut === 'lobby'
            ? rpc('qiduel_start_game', { p_room: o.roomId }) : Promise.resolve(null);
          return depart.then(function () {
            return rpc('emovie_soiree_demarrer', { p_room: o.roomId,
              p_format: fmt.serverId, p_univers: ui.univers, p_manches: o.manches }); }); }); };
      var forcer = f.querySelector('#soiree-on-forcer');
      if (forcer) forcer.onclick = function () {
        if (etat.phase === 'termine') { ui.onlineSlots = {};
          agirSimple(function () {
            return rpc('emovie_soiree_demarrer', { p_room: o.roomId, p_format: fmt.serverId,
              p_univers: ui.univers, p_manches: o.manches }); }); }
        else agirSimple(function () {
          return rpc('emovie_soiree_forcer', { p_room: o.roomId }); }); };
      f.querySelector('#soiree-on-quitter').onclick = function () {
        if (ui.onlineEnvoi) return; ui.onlineEnvoi = true;
        arreterPollOnline();
        verrouiller(f, rpc('qiduel_leave_room', { p_room: o.roomId })
          .catch(function () {}))
          .then(function () { ui.onlineEnvoi = false; ui.online = null;
            sauverSalonOnline(); ouvrir(); }); };
      var selection = (prompt && ui.onlineSelectionCle === prompt.id &&
        ui.onlineSelection) ? ui.onlineSelection.slice() : [];
      f.querySelectorAll('[data-on-item]').forEach(function (b) {
        b.onclick = function () {
          if (!prompt || prompt.joueur_id) {
            ui.onlineSlots = ui.onlineSlots || {};
            var cleSlots = o.roomId + ':' + etat.format;
            var pris = ui.onlineSlots[cleSlots] || (ui.onlineSlots[cleSlots] = []);
            var slot = (prompt.slots || []).filter(function (x) {
              return pris.indexOf(x) < 0; })[0];
            if (slot) { pris.push(slot);
              agir({ choix: b.dataset.onItem, slot: slot }, function () {
                var i = pris.indexOf(slot); if (i >= 0) pris.splice(i, 1); }); }
            return;
          }
          var id = b.dataset.onItem, i = selection.indexOf(id);
          if (i >= 0) selection.splice(i, 1); else selection.push(id);
          ui.onlineSelection = selection.slice();
          ui.onlineSelectionCle = prompt ? prompt.id : null;
          b.classList.toggle('choisi', i < 0);
          var z = f.querySelector('#soiree-on-selection');
          if (z) z.textContent = 'Sélection : ' + selection.length + ' élément(s), dans cet ordre.';
        }; });
      f.querySelectorAll('[data-on-choix]').forEach(function (b) {
        b.onclick = function () {
          var a = { choix: b.dataset.onChoix };
          var v = f.querySelector('#soiree-on-valeur');
          if (v) a.valeur = Number(v.value);
          agir(a);
        }; });
      var valider = f.querySelector('#soiree-on-valider');
      if (valider) valider.onclick = function () {
        if (prompt.kind === 'bid')
          return agir({ bid: Number(f.querySelector('#soiree-on-valeur').value) });
        if (prompt.kind === 'nombre')
          return agir({ valeur: Number(f.querySelector('#soiree-on-valeur').value) });
        if (prompt.kind === 'texte')
          return agir({ texte: f.querySelector('#soiree-on-texte').value });
        return agir({ selection: selection });
      };
      var signature = JSON.stringify([o.statut, ui.format, ui.univers, etat.phase,
        etat.manche, etat.format, prompt && prompt.id, prompt && prompt.joueur_id,
        etat.revelation, (etat.joueurs || []).map(function (j) {
          return [j.id, j.a_repondu, j.score]; }),
        joueursSnap.map(function (j) { return [j.pseudo, j.ready || j.pret, j.role]; })]);
      ui.timer = setInterval(function () {
        if (!ui.online || ui.online.compose || ui.online.duel) return;
        pollTickOnline(function () {
          return Promise.all([rpc('qiduel_room_snapshot', { p_room: o.roomId }),
            rpc('emovie_soiree_etat', { p_room: o.roomId })]).then(function (r) {
            var e2 = r[1], p2 = e2.prompt;
            var room2 = r[0].room || {};
            rpc('qiduel_heartbeat', { p_room: o.roomId }).catch(function () {});
            var sig2 = JSON.stringify([room2.status || r[0].statut, ui.format, ui.univers,
              e2.phase, e2.manche, e2.format, p2 && p2.id, p2 && p2.joueur_id,
              e2.revelation, (e2.joueurs || []).map(function (j) {
                return [j.id, j.a_repondu, j.score]; }),
              (r[0].players || r[0].joueurs || []).map(function (j) {
                return [j.pseudo, j.ready || j.pret, j.role]; })]);
            if (sig2 !== signature) ecranSalonOnline();
          });
        });
      }, 2000);
      if (ui.onlineFocus) { document.removeEventListener('visibilitychange', ui.onlineFocus);
        global.removeEventListener('focus', ui.onlineFocus); }
      ui.onlineFocus = function () {
        if (ui.online && !ui.online.compose && !ui.online.duel && ui.feuille &&
            ui.feuille.classList.contains('ouvert') && !ui.pollEnCours &&
            document.visibilityState !== 'hidden') ecranSalonOnline(); };
      document.addEventListener('visibilitychange', ui.onlineFocus);
      global.addEventListener('focus', ui.onlineFocus);
    }).catch(function (e) {
      if (gen !== ui.onlineGen) return;
      montrer('<h2>🌐 Salon</h2><p role="alert">⚠️ ' + esc(erreurJoueur(e)) + '</p>' +
        '<button class="fermer" type="button" id="soiree-on-fermer">Fermer</button>');
      var b = document.querySelector('#soiree-on-fermer');
      if (b) b.onclick = fermer;
    });
  }

  var api = { FORMATS: FORMATS, PAR_FORMAT: PAR_FORMAT, SCHEMA_DECK: SCHEMA_DECK,
    validerDeck: validerDeck, construireDeck: construireDeck, creerSession: creerSession,
    commencerTour: commencerTour, soumettre: soumettre, mancheSuivante: mancheSuivante,
    classement: classement, actionAuto: actionAuto, scoreEncheres: scoreEncheres,
    scoreAssignation: scoreAssignation, scoreRisque: scoreRisque, ressemblance: ressemblance,
    scoreClassement: scoreClassement, genererConnexions: genererConnexions, scoreMercato: scoreMercato, ouvrir: ouvrir, fermer: fermer,
    onlineDispo: onlineDispo, ouvrirSalonOnline: ouvrirSalonOnline,
    configDuelOnline: configDuelOnline, configMission3Online: configMission3Online,
    formatMission3: formatMission3, compose: global.EMOVIE_COMPOSE || null };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.EMOVIE_SOIREE = api;
})(typeof window !== 'undefined' ? window : globalThis);

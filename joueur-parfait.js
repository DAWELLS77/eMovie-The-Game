'use strict';
/* eMovie — Le Joueur Parfait (Stats & Budget / Draft à l'aveugle /
   Duel de postes). Données réelles, jamais inventées :
   - Stats & Budget : notes EA Sports FC 26 (top 100 officiel EA,
     VIT/TIR/PAS/DRI/PHY), gardiens exclus (notes spécifiques).
     Coût de jeu dérivé de la note générale : 91→6€ … 86→1€.
   - Draft à l'aveugle / Duel : noms réels (joueurs, héros, personnages)
     et leur œuvre/club ; aucun chiffre inventé, le groupe vote case
     par case. Provenance interne uniquement, aucun écran joueur. */
(function (global) {
  function p(nom, meta, gen, vit, tir, pas, dri, phy) {
    return { id: nom, nom: nom, meta: meta, gen: gen, cout: Math.max(1, gen - 85),
      notes: { vitesse: vit, finition: tir, passe: pas, dribble: dri, physique: phy } };
  }
  var FOOT = [
    p('Mohamed Salah', 'Liverpool', 91, 89, 88, 86, 90, 76),
    p('Alexia Putellas', 'FC Barcelone', 91, 82, 89, 90, 91, 80),
    p('Kylian Mbappé', 'Real Madrid', 91, 97, 90, 81, 92, 76),
    p('Aitana Bonmatí', 'FC Barcelone', 91, 85, 87, 86, 91, 75),
    p('Ousmane Dembélé', 'Paris SG', 90, 91, 88, 83, 93, 69),
    p('Rodri', 'Manchester City', 90, 65, 80, 86, 84, 85),
    p('Caroline Graham Hansen', 'FC Barcelone', 90, 89, 87, 88, 90, 76),
    p('Virgil van Dijk', 'Liverpool', 90, 73, 60, 72, 72, 87),
    p('Jude Bellingham', 'Real Madrid', 90, 80, 86, 83, 90, 85),
    p('Erling Haaland', 'Manchester City', 90, 86, 91, 70, 80, 88),
    p('Raphinha', 'FC Barcelone', 89, 91, 84, 85, 87, 75),
    p('Achraf Hakimi', 'Paris SG', 89, 92, 79, 82, 83, 79),
    p('Lamine Yamal', 'FC Barcelone', 89, 85, 81, 86, 90, 53),
    p('Vitinha', 'Paris SG', 89, 72, 80, 86, 90, 70),
    p('Pedri', 'FC Barcelone', 89, 77, 73, 85, 91, 77),
    p('Joshua Kimmich', 'Bayern Munich', 89, 72, 74, 89, 83, 79),
    p('Harry Kane', 'Bayern Munich', 89, 64, 92, 83, 82, 82),
    p('Federico Valverde', 'Real Madrid', 89, 88, 84, 84, 84, 85),
    p('Vini Jr.', 'Real Madrid', 89, 95, 84, 81, 91, 69),
    p('Florian Wirtz', 'Liverpool', 89, 80, 82, 88, 90, 67),
    p('Robert Lewandowski', 'FC Barcelone', 88, 74, 89, 79, 85, 84),
    p('Lautaro Martínez', 'Inter Milan', 88, 81, 88, 75, 84, 83),
    p('Alexander Isak', 'Liverpool', 88, 83, 89, 73, 85, 76),
    p('Jamal Musiala', 'Bayern Munich', 88, 80, 82, 80, 90, 65),
    p('Bukayo Saka', 'Arsenal', 88, 84, 82, 85, 88, 73),
    p('Cole Palmer', 'Chelsea', 87, 75, 83, 87, 87, 65),
    p('Khvicha Kvaratskhelia', 'Paris SG', 87, 86, 80, 83, 88, 78),
    p('Kevin De Bruyne', 'Naples', 87, 66, 83, 92, 84, 72),
    p('Declan Rice', 'Arsenal', 87, 72, 73, 84, 80, 83),
    p('Bruno Fernandes', 'Manchester United', 87, 67, 83, 89, 83, 75),
    p('Julián Alvarez', 'Atlético Madrid', 87, 85, 87, 81, 87, 79),
    p('Viktor Gyökeres', 'Arsenal', 87, 90, 86, 73, 81, 91),
    p('Victor Osimhen', 'Galatasaray', 87, 92, 84, 65, 81, 84),
    p('Nuno Mendes', 'Paris SG', 86, 95, 65, 76, 82, 77),
    p('Trent Alexander-Arnold', 'Real Madrid', 86, 76, 72, 89, 80, 74),
    p('Paulo Dybala', 'AS Roma', 86, 80, 85, 84, 87, 64),
    p('Lionel Messi', 'Inter Miami', 86, 78, 85, 85, 90, 64),
    p('Nico Williams', 'Athletic Club', 86, 93, 76, 80, 87, 66),
    p('Melchie Dumornay', 'OL Lyonnes', 86, 93, 85, 78, 87, 71),
    p('Tijjani Reijnders', 'Manchester City', 86, 79, 79, 82, 85, 77)
  ];
  function n(nom, meta) { return { id: nom, nom: nom, meta: meta }; }
  var ANIME = [
    n('Goku', 'Dragon Ball'), n('Vegeta', 'Dragon Ball'), n('Naruto', 'Naruto'),
    n('Sasuke', 'Naruto'), n('Kakashi', 'Naruto'), n('Luffy', 'One Piece'),
    n('Zoro', 'One Piece'), n('Sanji', 'One Piece'), n('Ichigo', 'Bleach'),
    n('Aizen', 'Bleach'), n('Saitama', 'One Punch Man'), n('Genos', 'One Punch Man'),
    n('Eren', "L'Attaque des Titans"), n('Livaï', "L'Attaque des Titans"),
    n('Mikasa', "L'Attaque des Titans"), n('Yuji Itadori', 'Jujutsu Kaisen'),
    n('Satoru Gojo', 'Jujutsu Kaisen'), n('Megumi Fushiguro', 'Jujutsu Kaisen'),
    n('Izuku Midoriya', 'My Hero Academia'), n('Katsuki Bakugo', 'My Hero Academia'),
    n('All Might', 'My Hero Academia'), n('Tanjiro', 'Demon Slayer'),
    n('Nezuko', 'Demon Slayer'), n('Zenitsu', 'Demon Slayer'),
    n('Edward Elric', 'Fullmetal Alchemist'), n('Roy Mustang', 'Fullmetal Alchemist'),
    n('Light Yagami', 'Death Note'), n('L', 'Death Note'),
    n('Killua', 'Hunter x Hunter'), n('Gon', 'Hunter x Hunter'),
    n('Hisoka', 'Hunter x Hunter'), n('Natsu', 'Fairy Tail'),
    n('Erza', 'Fairy Tail'), n('Asta', 'Black Clover'), n('Yuno', 'Black Clover')
  ];
  var CINEMA = [
    n('Batman', 'The Dark Knight'), n('Joker', 'The Dark Knight'),
    n('Spider-Man', 'Spider-Man'), n('Iron Man', 'Avengers'),
    n('Captain America', 'Avengers'), n('Thor', 'Avengers'),
    n('Hulk', 'Avengers'), n('Black Panther', 'Black Panther'),
    n('Darth Vader', 'Star Wars'), n('Luke Skywalker', 'Star Wars'),
    n('Yoda', 'Star Wars'), n('Harry Potter', 'Harry Potter'),
    n('Hermione', 'Harry Potter'), n('Voldemort', 'Harry Potter'),
    n('James Bond', 'James Bond'), n('John Wick', 'John Wick'),
    n('Rocky', 'Rocky'), n('Terminator', 'Terminator'),
    n('Neo', 'Matrix'), n('Morpheus', 'Matrix'),
    n('Jack Sparrow', 'Pirates des Caraïbes'), n('Indiana Jones', 'Indiana Jones'),
    n('Sherlock Holmes', 'Sherlock Holmes'), n('Hannibal Lecter', 'Le Silence des agneaux'),
    n('Forrest Gump', 'Forrest Gump'), n('Tony Montana', 'Scarface'),
    n('Michael Corleone', 'Le Parrain'), n('Vito Corleone', 'Le Parrain'),
    n('Ellen Ripley', 'Alien'), n('Sarah Connor', 'Terminator'),
    n('Lara Croft', 'Tomb Raider'), n('Katniss Everdeen', 'Hunger Games'),
    n('Shrek', 'Shrek'), n('Woody', 'Toy Story'), n('Buzz l’Éclair', 'Toy Story')
  ];
  var CATEGORIES = {
    football: [
      { id: 'vitesse', nom: 'Vitesse', icone: '⚡' },
      { id: 'finition', nom: 'Finition', icone: '🎯' },
      { id: 'passe', nom: 'Passe', icone: '🧭' },
      { id: 'dribble', nom: 'Dribble', icone: '🕹️' },
      { id: 'physique', nom: 'Physique', icone: '💪' } ],
    anime: [
      { id: 'puissance', nom: 'Puissance', icone: '💥' },
      { id: 'vitesse', nom: 'Vitesse', icone: '⚡' },
      { id: 'tactique', nom: 'Tactique', icone: '♟️' },
      { id: 'charisme', nom: 'Charisme', icone: '✨' },
      { id: 'polyvalence', nom: 'Polyvalence', icone: '🌀' } ],
    cinema: [
      { id: 'puissance', nom: 'Puissance', icone: '💥' },
      { id: 'tactique', nom: 'Tactique', icone: '♟️' },
      { id: 'charisme', nom: 'Charisme', icone: '✨' },
      { id: 'polyvalence', nom: 'Polyvalence', icone: '🌀' },
      { id: 'style', nom: 'Style', icone: '🎩' } ]
  };
  var POOLS = { football: FOOT, anime: ANIME, cinema: CINEMA };
  var BUDGET = 20;

  function rngSeed(seed) { var h = 2166136261, s = String(seed == null ? Date.now() : seed), i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var a = h >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function melanger(a, rng) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) {
    var k = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[k]; a[k] = t; } return a; }

  /* variante : 'stats' (foot budget) | 'aveugle' (3 univers) |
     'duel' (anime/cinéma, choix parmi 3). 2 joueurs même téléphone. */
  function creer(opts) {
    opts = opts || {};
    var joueurs = (opts.joueurs || []).map(function (x) { return String(x || '').trim(); }).filter(Boolean);
    if (joueurs.length !== 2) throw new Error('Il faut exactement 2 joueurs.');
    var variante = ['stats', 'aveugle', 'duel'].indexOf(opts.variante) >= 0 ? opts.variante : 'stats';
    var univers = variante === 'stats' ? 'football'
      : variante === 'duel' ? (opts.univers === 'cinema' ? 'cinema' : 'anime')
      : (POOLS[opts.univers] ? opts.univers : 'football');
    var rng = rngSeed(opts.seed);
    var s = { joueurs: joueurs, variante: variante, univers: univers,
      categories: CATEGORIES[univers], budgets: [BUDGET, BUDGET],
      cases: [ [null, null, null, null, null], [null, null, null, null, null] ],
      pool: melanger(POOLS[univers], rng), tour: 0, phase: 'choix',
      proposition: null, choix3: null, votes: [null, null, null, null, null],
      points: null, verdict: null, passes: 0 };
    avancer(s);
    return s;
  }
  function plein(s, j) { return s.cases[j].every(function (c) { return c; }); }
  function libres(s, j) { return s.cases[j].filter(function (c) { return !c; }).length; }
  function avancer(s) {
    if (plein(s, 0) && plein(s, 1)) return terminer(s);
    if (plein(s, s.tour)) s.tour = 1 - s.tour;
    if (!s.pool.length) return terminer(s);
    if (s.variante === 'duel') { s.choix3 = s.pool.slice(0, 3); s.proposition = null; }
    else { s.proposition = s.pool[0]; s.choix3 = null; }
    return s;
  }
  function peutPayer(s, j, entite) {
    if (s.variante !== 'stats') return true;
    /* Garde au moins 1€ par case encore libre après celle-ci. */
    return entite.cout <= s.budgets[j] - (libres(s, j) - 1);
  }
  function assigner(s, joueur, caseIdx, entiteId) {
    if (s.phase !== 'choix') throw new Error('Partie terminée.');
    if (joueur !== s.tour) throw new Error('Ce n’est pas ton tour.');
    if (s.cases[joueur][caseIdx]) throw new Error('Case déjà remplie.');
    var entite = s.variante === 'duel'
      ? s.choix3.filter(function (x) { return x.id === entiteId; })[0]
      : s.proposition;
    if (!entite) throw new Error('Choix inconnu.');
    if (!peutPayer(s, joueur, entite))
      throw new Error('Budget trop juste : passe ou vise moins cher.');
    s.cases[joueur][caseIdx] = entite;
    if (s.variante === 'stats') s.budgets[joueur] -= entite.cout;
    s.pool = s.pool.filter(function (x) { return x.id !== entite.id; });
    s.passes = 0;
    s.tour = 1 - s.tour;
    return avancer(s);
  }
  function passer(s, joueur) {
    if (s.phase !== 'choix') throw new Error('Partie terminée.');
    if (joueur !== s.tour) throw new Error('Ce n’est pas ton tour.');
    if (s.variante === 'duel') throw new Error('Choisis parmi les 3.');
    s.pool = s.pool.slice(1);
    s.passes++;
    s.tour = 1 - s.tour;
    return avancer(s);
  }
  function terminer(s) {
    s.proposition = null; s.choix3 = null;
    if (s.variante === 'stats') {
      var pts = [0, 0], detail = s.categories.map(function (cat, i) {
        var a = s.cases[0][i], b = s.cases[1][i];
        var na = a ? a.notes[cat.id] : 0, nb = b ? b.notes[cat.id] : 0;
        var g = na === nb ? -1 : (na > nb ? 0 : 1);
        if (g >= 0) pts[g]++; else { pts[0] += 0.5; pts[1] += 0.5; }
        return { categorie: cat, notes: [na, nb], gagnant: g };
      });
      /* Bonus cohérence : 5 cases remplies dans le budget. */
      var bonus = [0, 1].map(function (j) { return plein(s, j) ? 2 : 0; });
      pts = [pts[0] + bonus[0], pts[1] + bonus[1]];
      s.points = pts; s.detail = detail; s.bonus = bonus;
      s.phase = 'fini';
      s.verdict = pts[0] === pts[1]
        ? { gagnant: -1, texte: 'Égalité parfaite, ' + pts[0] + ' partout !' }
        : { gagnant: pts[0] > pts[1] ? 0 : 1,
            texte: s.joueurs[pts[0] > pts[1] ? 0 : 1] + ' crée le joueur parfait, ' +
              Math.max(pts[0], pts[1]) + ' à ' + Math.min(pts[0], pts[1]) + ' !' };
    } else {
      s.phase = 'vote';
    }
    return s;
  }
  /* Vote du groupe case par case (aveugle / duel) : gagnant 0, 1 ou -1. */
  function voter(s, caseIdx, gagnant) {
    if (s.phase !== 'vote') throw new Error('Pas de vote maintenant.');
    if ([-1, 0, 1].indexOf(gagnant) < 0) throw new Error('Vote invalide.');
    s.votes[caseIdx] = gagnant;
    if (s.votes.every(function (v) { return v !== null; })) {
      var pts = [0, 0];
      s.votes.forEach(function (v) {
        if (v === -1) { pts[0] += 0.5; pts[1] += 0.5; } else pts[v]++; });
      var bonus = [0, 1].map(function (j) { return plein(s, j) ? 2 : 0; });
      pts = [pts[0] + bonus[0], pts[1] + bonus[1]];
      s.points = pts; s.bonus = bonus; s.phase = 'fini';
      s.verdict = pts[0] === pts[1]
        ? { gagnant: -1, texte: 'Égalité parfaite, ' + pts[0] + ' partout !' }
        : { gagnant: pts[0] > pts[1] ? 0 : 1,
            texte: s.joueurs[pts[0] > pts[1] ? 0 : 1] + ' crée le joueur parfait, ' +
              Math.max(pts[0], pts[1]) + ' à ' + Math.min(pts[0], pts[1]) + ' !' };
    }
    return s;
  }
  var api = { FOOT: FOOT, ANIME: ANIME, CINEMA: CINEMA, CATEGORIES: CATEGORIES,
    BUDGET: BUDGET, creer: creer, assigner: assigner, passer: passer,
    voter: voter, peutPayer: peutPayer };
  global.EMOVIE_PARFAIT = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

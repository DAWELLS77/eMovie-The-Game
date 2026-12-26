'use strict';
/* eMovie — Objectif (Buts / Sélections / Trophées / Passes D).
   Données réelles, périmètre affiché au joueur, jamais inventées :
   - Buts : buts en Ligue des champions (Coupe d'Europe incluse, hors
     qualifications), liste au 9 décembre 2026 (UEFA/Wikipédia).
   - Sélections : sélections officielles en équipe nationale (FIFA),
     liste au 17 novembre 2026 (Wikipédia).
   - Trophées : trophées collectifs senior club + sélection, classement
     Planet Football du 17 septembre 2026 (une seule méthode pour tous,
     récompenses individuelles exclues).
   - Passes D : passes décisives en Ligue des champions, classement
     officiel UEFA (hors qualifications).
   Provenance interne uniquement : aucun écran joueur ne la montre. */
(function (global) {
  function j(nom, meta, valeur) { return { id: nom, nom: nom, meta: meta, valeur: valeur }; }
  var VARIANTES = {
    buts: { id: 'buts', nom: 'Objectif Buts', icone: '⚽', unite: 'buts en Ligue des champions',
      joueurs: [
        j('Cristiano Ronaldo', 'Real Madrid', 140), j('Lionel Messi', 'Barcelone', 129),
        j('Robert Lewandowski', 'Bayern Munich', 109), j('Karim Benzema', 'Real Madrid', 90),
        j('Kylian Mbappé', 'Paris Saint-Germain', 78), j('Raúl', 'Real Madrid', 71),
        j('Erling Haaland', 'Manchester City', 63), j('Harry Kane', 'Bayern Munich', 58),
        j('Thomas Müller', 'Bayern Munich', 57), j('Ruud van Nistelrooy', 'Manchester United', 56),
        j('Mohamed Salah', 'Liverpool', 50), j('Thierry Henry', 'Arsenal', 50),
        j('Alfredo Di Stéfano', 'Real Madrid', 49), j('Andriy Shevchenko', 'Milan', 48),
        j('Zlatan Ibrahimović', 'Paris Saint-Germain', 48), j('Eusébio', 'Benfica', 46),
        j('Filippo Inzaghi', 'Milan', 46), j('Didier Drogba', 'Chelsea', 44),
        j('Antoine Griezmann', 'Atlético Madrid', 44), j('Neymar', 'Paris Saint-Germain', 43),
        j('Alessandro Del Piero', 'Juventus', 42), j('Sergio Agüero', 'Manchester City', 41),
        j('Ferenc Puskás', 'Real Madrid', 36), j('Edinson Cavani', 'Paris Saint-Germain', 35),
        j('Vinícius Júnior', 'Real Madrid', 35), j('Gerd Müller', 'Bayern Munich', 34),
        j('Fernando Morientes', 'Real Madrid', 33), j('Ousmane Dembélé', 'Paris Saint-Germain', 32),
        j('Arjen Robben', 'Bayern Munich', 31), j("Samuel Eto'o", 'Barcelone', 30),
        j('Wayne Rooney', 'Manchester United', 30), j('Kaká', 'Milan', 30),
        j('Paco Gento', 'Real Madrid', 30), j('David Trezeguet', 'Juventus', 29),
        j('Roy Makaay', 'Bayern Munich', 29), j('Patrick Kluivert', 'Barcelone', 29),
        j('Edin Džeko', 'Roma', 29), j('Álvaro Morata', 'Juventus', 29),
        j('Jean-Pierre Papin', 'Marseille', 28), j('Gabriel Jesus', 'Manchester City', 28),
        j('Lautaro Martínez', 'Inter Milan', 28), j('Ryan Giggs', 'Manchester United', 28) ] },
    selections: { id: 'selections', nom: 'Objectif Sélections', icone: '🌍', unite: 'sélections en équipe nationale',
      joueurs: [
        j('Cristiano Ronaldo', 'Portugal', 234), j('Lionel Messi', 'Argentine', 208),
        j('Luka Modrić', 'Croatie', 208), j('Bader Al-Mutawa', 'Koweït', 202),
        j('Soh Chin Ann', 'Malaisie', 195), j('Hassan Al-Haydos', 'Qatar', 194),
        j('Ahmed Kano', 'Oman', 193), j('Ahmed Hassan', 'Égypte', 184),
        j('Andrés Guardado', 'Mexique', 182), j('Maynor Figueroa', 'Honduras', 181),
        j('Sergio Ramos', 'Espagne', 180), j('Claudio Suárez', 'Mexique', 179),
        j('Mohamed Al-Deayea', 'Arabie saoudite', 178), j('Hossam Hassan', 'Égypte', 177),
        j('Gianluigi Buffon', 'Italie', 176), j('Robert Lewandowski', 'Pologne', 172),
        j('Amer Shafi', 'Jordanie', 171), j('Celso Borges', 'Costa Rica', 168),
        j('Iván Hurtado', 'Équateur', 168), j('Alexis Sánchez', 'Chili', 168),
        j('Iker Casillas', 'Espagne', 167), j('Vitālijs Astafjevs', 'Lettonie', 166),
        j('Cobi Jones', 'États-Unis', 164), j('Mohammed Al-Khilaiwi', 'Arabie saoudite', 163),
        j('Sayed Mohammed Jaffer', 'Bahreïn', 163), j('Ivan Perišić', 'Croatie', 163),
        j('Shukor Salleh', 'Malaisie', 163), j('Adnan Al-Talyani', 'Émirats arabes unis', 161),
        j('Diego Godín', 'Uruguay', 161), j('Mohamed Husain', 'Bahreïn', 161),
        j('Salman Isa', 'Bahreïn', 161), j('Gary Medel', 'Chili', 161),
        j('Aníbal Godoy', 'Panama', 160), j('Hariss Harun', 'Singapour', 160),
        j('Essam El-Hadary', 'Égypte', 159), j('Konstantin Vassiljev', 'Estonie', 159),
        j('Sunil Chhetri', 'Inde', 157), j('Landon Donovan', 'États-Unis', 157),
        j('Jan Vertonghen', 'Belgique', 157) ] },
    trophees: { id: 'trophees', nom: 'Objectif Trophées', icone: '🏆', unite: 'trophées collectifs en carrière',
      joueurs: [
        j('Lionel Messi', 'Barcelone', 46), j('Dani Alves', 'Barcelone', 42),
        j('Hossam Hassan', 'Al Ahly', 40), j('Hossam Ashour', 'Al Ahly', 38),
        j('Sergio Busquets', 'Barcelone', 37), j('Gerard Piqué', 'Barcelone', 36),
        j('Ryan Giggs', 'Manchester United', 35), j('Andrés Iniesta', 'Barcelone', 35),
        j('Cristiano Ronaldo', 'Real Madrid', 34), j('Robert Lewandowski', 'Bayern Munich', 34) ] },
    passes: { id: 'passes', nom: 'Objectif Passes D', icone: '🎯', unite: 'passes décisives en Ligue des champions',
      joueurs: [
        j('Cristiano Ronaldo', 'Real Madrid', 42), j('Ángel Di María', 'Paris Saint-Germain', 41),
        j('Lionel Messi', 'Barcelone', 40), j('Neymar', 'Paris Saint-Germain', 33),
        j('Vinícius Júnior', 'Real Madrid', 32), j('Kevin De Bruyne', 'Manchester City', 32),
        j('Ryan Giggs', 'Manchester United', 31), j('Xavi Hernández', 'Barcelone', 30),
        j('Thomas Müller', 'Bayern Munich', 30), j('Karim Benzema', 'Real Madrid', 29),
        j('Andrés Iniesta', 'Barcelone', 29) ] },
  };
  var ORDRE = ['buts', 'selections', 'trophees', 'passes'];
  function rngSeed(seed) { var h = 2166136261, s = String(seed == null ? Date.now() : seed), i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var a = h >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function melanger(a, rng) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) {
    var k = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[k]; a[k] = t; } return a; }

  function nouvelleManche(s) {
    var vid = s.mode === 'mix' ? ORDRE[Math.floor(s.rng() * ORDRE.length)] : s.mode;
    var v = VARIANTES[vid];
    /* Objectif = total réel d'un trio tiré au hasard : l'exact est
       toujours atteignable, jamais un nombre impossible. */
    var trio = melanger(v.joueurs, s.rng).slice(0, 3);
    s.variante = vid;
    s.objectif = trio.reduce(function (t, x) { return t + x.valeur; }, 0);
    s.choix = [[], []];
    s.depart = (s.manche - 1) % 2;
    s.tour = s.depart;
    s.phase = 'choix';
    s.dernier = null;
  }
  function creer(opts) {
    opts = opts || {};
    var joueurs = (opts.joueurs || []).map(function (n) { return String(n || '').trim(); }).filter(Boolean);
    if (joueurs.length !== 2) throw new Error('Il faut exactement 2 joueurs.');
    var mode = opts.variante === 'mix' || VARIANTES[opts.variante] ? opts.variante : 'mix';
    var s = { joueurs: joueurs, mode: mode, points: [0, 0], manche: 1,
      rng: rngSeed(opts.seed), phase: 'choix', verdict: null };
    nouvelleManche(s);
    return s;
  }
  function disponibles(s) {
    var pris = {};
    s.choix.forEach(function (c) { c.forEach(function (x) { pris[x.id] = 1; }); });
    return VARIANTES[s.variante].joueurs.filter(function (x) { return !pris[x.id]; });
  }
  function choisir(s, joueur, id) {
    if (s.phase !== 'choix') throw new Error('Manche terminée.');
    if (joueur !== s.tour) throw new Error('Ce n’est pas ton tour.');
    var x = disponibles(s).filter(function (y) { return y.id === id; })[0];
    if (!x) throw new Error('Joueur déjà pris ou inconnu.');
    s.choix[joueur].push(x);
    if (s.choix[0].length === 3 && s.choix[1].length === 3) reveler(s);
    else s.tour = 1 - s.tour;
    return s;
  }
  function reveler(s) {
    var totaux = s.choix.map(function (c) {
      return c.reduce(function (t, x) { return t + x.valeur; }, 0); });
    var ecarts = totaux.map(function (t) { return Math.abs(t - s.objectif); });
    var pts = [0, 0];
    if (ecarts[0] === ecarts[1]) { pts = [ecarts[0] === 0 ? 2 : 1, ecarts[0] === 0 ? 2 : 1]; }
    else { var g = ecarts[0] < ecarts[1] ? 0 : 1; pts[g] = ecarts[g] === 0 ? 2 : 1; }
    s.points = [s.points[0] + pts[0], s.points[1] + pts[1]];
    s.dernier = { totaux: totaux, ecarts: ecarts, points: pts,
      egalite: ecarts[0] === ecarts[1], exact: ecarts.indexOf(0) >= 0 };
    s.phase = 'reveal';
    var p = s.points;
    if ((p[0] >= 3 || p[1] >= 3) && p[0] !== p[1]) {
      s.phase = 'fini';
      var g2 = p[0] > p[1] ? 0 : 1;
      s.verdict = { gagnant: g2, texte: s.joueurs[g2] + ' gagne ' + p[g2] + ' à ' + p[1 - g2] + ' !' };
    }
  }
  function mancheSuivante(s) {
    if (s.phase !== 'reveal') throw new Error('Pas de manche suivante maintenant.');
    s.manche++; nouvelleManche(s); return s;
  }
  var api = { VARIANTES: VARIANTES, ORDRE: ORDRE, creer: creer,
    disponibles: disponibles, choisir: choisir, mancheSuivante: mancheSuivante };
  global.EMOVIE_OBJECTIF = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* Génère supabase/moteurs.sql : banque de questions serveur online
   depuis la bibliothèque football vérifiée (app/football.js), + RPC
   génériques. Relancer après tout changement de données :
     node generer-banque-moteurs.mjs
   Couverture (noms PDF catalogue 300) :
     M01 indices F001–F005, M02 QCM F006–F010, M03 vrai/faux F011–F015
     (génération inchangée, mêmes graines : banque déjà appliquée/prouvée) ;
     M04 plus/moins, M05 nombre proche, M06 intrus, M07 frise,
     M08 parcours (paires), M09 morpion (case à remplir), M10 top caché,
     M11 liste rafale, M12 chaîne (un maillon), M13 A-Z,
     M16 emojis, M17 memory (liste flash), M18 blind ranking,
     M19 draft (choix sous budget) : F016–F065 + F076–F095.
   Exclus volontairement, aucune banque inventée :
     M14 image F066–F070 et M15 blind test sons F071–F075 (droits
     images/sons non détenus) ; M20 rôles secrets F096–F100 = système
     imposteur séparé (supabase/imposteur.sql), pas cette banque.
   Anime/cinéma : les 27 variantes locales démasquées (12 A + 15 C,
   454 + 360 questions vérifiées des packs data-anime/cinema) entrent
   dans la même banque, texte seulement (aucune image embarquée online :
   droits anime FAIR_USE_REVIEW/internal, images cinéma libres mais
   gardées au local pour ne pas alourdir le serveur). Garde serveur :
   whitelist explicite A/C, tout autre code A/C refusé. */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('./app/football.js');
const D = require('./app/defis-foot.js');
const C = require('./app/catalogue300.js');
const F = require('./app/football.js');

const CIBLE = { F001: 40, F002: 40, F003: 40, F004: 19, F005: 24, F006: 40, F007: 40,
  F008: 40, F009: 40, F010: 40, F011: 40, F012: 40, F013: 40, F014: 40, F015: 40 };

/* Alias acceptés côté serveur : ceux de defis-foot, filtrés pour ne jamais
   désigner un autre nom du pool de la variante (ambiguïté = refus). */
function poolNoms(code) {
  if (code === 'F001') return F.JOUEURS.map((j) => j.nom);
  if (code === 'F002') return F.CLUBS.map((c) => c.nom);
  if (code === 'F003') return F.ENTRAINEURS.map((c) => c.nom);
  if (code === 'F004') return F.STADES.map((s) => s.nom);
  if (code === 'F005') return F.SELECTIONS.map((s) => s.nom);
  return [];
}
function aliases(code, reponse) {
  const pool = poolNoms(code).map(C.normaliser);
  const r = C.normaliser(reponse);
  const out = new Set([r]);
  for (const a of D.aliasesPour(reponse).map(C.normaliser)) {
    if (a.length < 3 || a === r) continue;
    const ambigu = pool.some((n) => n !== r && (n === a || n.split(' ').includes(a)));
    if (!ambigu) out.add(a);
  }
  return [...out];
}

function rngGraine(s) {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const banque = [];
for (const [code, cible] of Object.entries(CIBLE)) {
  const vus = new Set(); const entites = new Set(); let i = 0;
  while (banque.filter((b) => b.code === code).length < cible && i < 4000) {
    i++;
    const rng = rngGraine('banque-' + code + '-' + i);
    const q = C.genererManche(code, 'normal', rng, {});
    if (!q) continue;
    const cle = q.entiteId + '|' + q.question;
    if (vus.has(cle)) continue;
    if (entites.has(q.entiteId) && code !== 'F015') continue;
    vus.add(cle); entites.add(q.entiteId);
    const n = banque.filter((b) => b.code === code).length + 1;
    const moteur = C.PAR_CODE[code].moteur;
    const alias = moteur === 'M01' ? aliases(code, q.reponse) : null;
    banque.push({
      id: code + '-' + String(n).padStart(3, '0'), code, moteur,
      entite: q.entiteId,
      question: q.question, indices: q.indices || null, choix: q.choix || null,
      reponse: q.reponse, aliases: alias,
      explication: q.explication || ('C’était : ' + q.reponse + '.'),
      source: q.source || null,
      type_reponse: moteur === 'M01' ? 'nom' : 'choix',
      donnees_publiques: moteur === 'M01' ? null
        : { elements: (q.choix || ['vrai', 'faux']).map((label) => ({ id: label, label })) },
      reponse_json: moteur === 'M01' ? { valides: alias } : { gagnant: q.reponse },
    });
  }
  const nb = banque.filter((b) => b.code === code).length;
  if (nb < Math.min(cible, 12)) throw new Error(code + ' banque insuffisante : ' + nb);
  console.log(code, nb, 'questions');
}

/* ================= M04–M19 : formats génériques =================
   5 variantes par moteur, sujets football dans l'ordre du catalogue :
   0 Joueurs, 1 Clubs, 2 Entraîneurs, 3 Stades, 4 Sélections.
   Code fiche = (n° moteur - 1) * 5 + variante + 1 (F016 = M04 Joueurs).
   Toutes les valeurs viennent de app/football.js ; les comptes
   « dans la bibliothèque eMovie » sont annoncés comme tels dans la
   question (faits dérivés vérifiables, pas des stats du monde réel). */
const norm = C.normaliser;
const SUJETS = ['Joueurs', 'Clubs', 'Entraîneurs', 'Stades', 'Sélections'];
const SINGULIER = ['joueur', 'club', 'entraîneur', 'stade', 'sélection'];
const clubDe = (j) => F.parId(j.club);
const ligueDe = (c) => F.parId(c.ligue);
const comptePar = (arr, f) => { const m = new Map();
  for (const x of arr) { const k = f(x); if (k != null) m.set(k, (m.get(k) || 0) + 1); } return m; };
const joueursTous = F.JOUEURS.filter((j) => j.nom && clubDe(j));
const joueursForts = joueursTous.filter((j) => clubDe(j).force >= 4.5);
const clubs = F.CLUBS.filter((c) => c.nom && ligueDe(c));
const clubsPalmares = clubs.filter((c) => c.palmares && c.palmares.championnats != null);
const entraineurs = F.ENTRAINEURS.filter((e) => e.nom && e.nationalite && e.formation);
const stades = F.STADES.filter((s) => s.nom && s.capacite && s.inauguration);
const selections = F.SELECTIONS.filter((s) => s.nom && s.confederation && s.federation);
const nbJoueursNat = comptePar(joueursTous, (j) => j.nationalite);
const nbEntNat = comptePar(entraineurs, (e) => e.nationalite);
const POOLS = [joueursForts, clubs, entraineurs, stades, selections];

/* Critère numérique principal par sujet (valeurs cachées côté serveur). */
const CRITERE = [
  { texte: 'l’âge au snapshot 2026/27', unite: 'ans', ecartMin: 3,
    valeur: (j) => j.age, pool: () => joueursForts },
  { texte: 'le nombre de titres de champion (palmarès vérifié fin 2025-26)',
    unite: 'titres', ecartMin: 5,
    valeur: (c) => c.palmares.championnats, pool: () => clubsPalmares },
  { texte: 'le nombre d’entraîneurs de même nationalité dans la bibliothèque eMovie',
    unite: 'entraîneurs', ecartMin: 2,
    valeur: (e) => nbEntNat.get(e.nationalite) || 0, pool: () => entraineurs },
  { texte: 'la capacité', unite: 'places', ecartMin: 5000,
    valeur: (s) => s.capacite, pool: () => stades },
  { texte: 'le nombre de joueurs de cette nationalité dans la bibliothèque eMovie',
    unite: 'joueurs', ecartMin: 15,
    valeur: (s) => nbJoueursNat.get(s.nom) || 0,
    pool: () => selections.filter((s) => (nbJoueursNat.get(s.nom) || 0) > 0) },
];
const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function detailPublic(sujet, e) {
  if (sujet === 0) return e.posteLabel + ' · ' + clubDe(e).nom;
  if (sujet === 1) return e.ville + ' · ' + e.pays;
  if (sujet === 2) return e.nationalite + ' · ' + e.formation;
  if (sujet === 3) return e.ville + ' · ' + e.pays;
  return e.confederation;
}
const element = (sujet, e, avecDetail) => avecDetail
  ? { id: e.id, label: e.nom, detail: detailPublic(sujet, e) }
  : { id: e.id, label: e.nom };
/* Formes acceptées pour un nom : nom normalisé + alias defis-foot. */
const _cacheFormes = new Map();
function formes(nom) {
  if (_cacheFormes.has(nom)) return _cacheFormes.get(nom);
  const out = new Set([norm(nom)]);
  for (const a of D.aliasesPour(nom).map(norm)) if (a.length >= 3) out.add(a);
  const res = [...out]; _cacheFormes.set(nom, res); return res;
}
const validesDe = (entites) => [...new Set(entites.flatMap((e) => formes(e.nom)))];
function melanger(rng, arr) { const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]; } return a; }
const tirer = (rng, arr) => arr[Math.floor(rng() * arr.length)];
function echantillon(rng, arr, n) { return melanger(rng, arr).slice(0, n); }
/* n entités de valeurs toutes distinctes (ordre/blind ranking/frise). */
function valeursDistinctes(rng, pool, valeur, n, ecartMin = 1) {
  const mel = melanger(rng, pool); const out = [];
  for (const e of mel) { const v = valeur(e);
    if (v == null) continue;
    if (out.every((x) => Math.abs(valeur(x) - v) >= ecartMin)) out.push(e);
    if (out.length === n) return out; }
  return null;
}
const SOURCE = { bibliotheque: 'football', snapshot: '2026/27' };
function ligne(code, moteur, entite, question, type, donnees, reponseJson, reponse, explication, choix = null) {
  return { code, moteur, entite, question, indices: null, choix, reponse,
    aliases: null, explication, source: SOURCE, type_reponse: type,
    donnees_publiques: donnees, reponse_json: reponseJson };
}
const choixLigne = (code, moteur, entite, question, elements, gagnant, reponseJson, explication) =>
  ligne(code, moteur, entite, question, 'choix', { elements }, reponseJson,
    gagnant.nom, explication, elements.map((e) => e.label));

/* Catégories réutilisables (intrus, rafale, memory, A-Z, chaîne…). */
const _cacheCategories = {};
function categories(sujet) {
  if (_cacheCategories[sujet]) return _cacheCategories[sujet];
  const cats = [];
  const ajoute = (label, membres, min = 3) => {
    if (membres.length >= min) cats.push({ label, membres }); };
  if (sujet === 0) {
    for (const [poste, n] of comptePar(joueursTous, (j) => j.posteLabel))
      ajoute('joueurs au poste ' + poste, joueursTous.filter((j) => j.posteLabel === poste), 20);
    for (const [nat, n] of nbJoueursNat)
      if (n >= 20) ajoute('joueurs de nationalité ' + nat, joueursTous.filter((j) => j.nationalite === nat));
    for (const c of clubs) {
      const squad = joueursTous.filter((j) => j.club === c.id);
      ajoute('joueurs de ' + c.nom + ' dans la bibliothèque 2026/27', squad, 15); }
  } else if (sujet === 1) {
    for (const [ligue, n] of comptePar(clubs, (c) => c.ligue))
      ajoute('clubs de ' + ligueDe(clubs.find((c) => c.ligue === ligue)).nom,
        clubs.filter((c) => c.ligue === ligue));
    for (const [pays, n] of comptePar(clubs, (c) => c.pays))
      ajoute('clubs basés en ' + pays, clubs.filter((c) => c.pays === pays));
  } else if (sujet === 2) {
    for (const [nat, n] of nbEntNat)
      ajoute('entraîneurs de nationalité ' + nat, entraineurs.filter((e) => e.nationalite === nat));
    for (const [form, n] of comptePar(entraineurs, (e) => e.formation))
      ajoute('entraîneurs en ' + form, entraineurs.filter((e) => e.formation === form), 5);
  } else if (sujet === 3) {
    ajoute('stades de plus de 70 000 places', stades.filter((s) => s.capacite > 70000));
    ajoute('stades de 55 000 à 70 000 places', stades.filter((s) => s.capacite >= 55000 && s.capacite <= 70000));
    ajoute('stades de moins de 55 000 places', stades.filter((s) => s.capacite < 55000));
    ajoute('stades inaugurés avant 1950', stades.filter((s) => s.inauguration < 1950));
    ajoute('stades inaugurés entre 1950 et 1999', stades.filter((s) => s.inauguration >= 1950 && s.inauguration < 2000));
    ajoute('stades inaugurés depuis 2000', stades.filter((s) => s.inauguration >= 2000));
    ajoute('stades de plus de 80 000 places', stades.filter((s) => s.capacite > 80000));
    ajoute('stades de plus de 60 000 places', stades.filter((s) => s.capacite > 60000));
    ajoute('stades inaugurés avant 1970', stades.filter((s) => s.inauguration < 1970));
    ajoute('stades inaugurés depuis 1990', stades.filter((s) => s.inauguration >= 1990));
    for (const [pays, n] of comptePar(stades, (s) => s.pays))
      ajoute('stades situés en ' + pays, stades.filter((s) => s.pays === pays), 2);
  } else {
    for (const [conf, n] of comptePar(selections, (s) => s.confederation))
      ajoute('sélections de la ' + conf, selections.filter((s) => s.confederation === conf), 2);
    for (const lettre of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
      ajoute('sélections dont le nom commence par ' + lettre,
        selections.filter((s) => norm(s.nom)[0] === lettre.toLowerCase()), 2);
    ajoute('sélections comptant plus de 50 joueurs dans la bibliothèque',
      selections.filter((s) => (nbJoueursNat.get(s.nom) || 0) > 50), 2);
    ajoute('sélections comptant moins de 20 joueurs dans la bibliothèque',
      selections.filter((s) => (nbJoueursNat.get(s.nom) || 0) < 20), 2);
  }
  _cacheCategories[sujet] = cats;
  return cats;
}

/* --- M04 plus/moins (choix) --- */
function genM04(code, sujet, rng) {
  const crit = CRITERE[sujet];
  const paire = valeursDistinctes(rng, crit.pool(), crit.valeur, 2, crit.ecartMin);
  if (!paire) return null;
  const [a, b] = paire;
  const gagnant = crit.valeur(a) > crit.valeur(b) ? a : b;
  const perdant = gagnant === a ? b : a;
  const elements = melanger(rng, paire).map((e) => element(sujet, e, true));
  return choixLigne(code, 'M04', paire.map((e) => e.id).sort().join('+'),
    'Plus ou moins — critère : ' + crit.texte + '. Qui a la plus grande valeur ?',
    elements, gagnant,
    { gagnant: gagnant.id, unite: crit.unite,
      valeurs: { [a.id]: crit.valeur(a), [b.id]: crit.valeur(b) } },
    gagnant.nom + ' : ' + fmt(crit.valeur(gagnant)) + ' ' + crit.unite +
      ' contre ' + fmt(crit.valeur(perdant)) + ' ' + crit.unite + ' pour ' + perdant.nom + '.');
}

/* --- M05 nombre proche (nombre) --- */
const NOMBRE_CFG = [
  { min: 16, max: 45, tolerance: 8 }, { min: 0, max: 60, tolerance: 15 },
  { min: 1, max: 16, tolerance: 6 }, { min: 30000, max: 110000, tolerance: 40000 },
  { min: 0, max: 160, tolerance: 60 },
];
function genM05(code, sujet, rng) {
  const crit = CRITERE[sujet]; const cfg = NOMBRE_CFG[sujet];
  const e = tirer(rng, crit.pool()); const cible = crit.valeur(e);
  if (cible == null) return null;
  return ligne(code, 'M05', e.id,
    'Nombre proche : estime ' + crit.texte + ' de ' + e.nom +
      ' (' + detailPublic(sujet, e) + '). Le plus proche marque le plus.',
    'nombre', { unite: crit.unite, min: cfg.min, max: cfg.max, critere: crit.texte },
    { cible, tolerance: cfg.tolerance, unite: crit.unite },
    fmt(cible) + ' ' + crit.unite,
    e.nom + ' : ' + fmt(cible) + ' ' + crit.unite + ' (' + crit.texte + ').');
}

/* --- M06 intrus (choix) --- */
function genM06(code, sujet, rng) {
  const cats = categories(sujet).filter((c) => c.membres.length >= 3);
  if (!cats.length) return null;
  const cat = tirer(rng, cats);
  const dedans = echantillon(rng, cat.membres, 3);
  const ids = new Set(cat.membres.map((e) => e.id));
  const dehors = POOLS[sujet].filter((e) => !ids.has(e.id));
  if (!dehors.length) return null;
  const intrus = tirer(rng, dehors);
  const elements = melanger(rng, [...dedans, intrus]).map((e) => element(sujet, e, false));
  return choixLigne(code, 'M06', cat.label + '|' + intrus.id,
    'L’intrus : trois de ces noms sont des ' + cat.label +
      '. Lequel n’en fait pas partie ?',
    elements, intrus, { gagnant: intrus.id, categorie: cat.label },
    intrus.nom + ' n’est pas dans la catégorie « ' + cat.label + ' ».');
}

/* --- M07 frise / M18 blind ranking (ordre) --- */
function genOrdre(code, moteur, sujet, rng) {
  const crit = CRITERE[sujet];
  const frise = moteur === 'M07';
  // Frise stades = vraie chronologie (inauguration) ; sinon critère principal.
  const valeur = frise && sujet === 3 ? (s) => s.inauguration : crit.valeur;
  const pool = frise && sujet === 3 ? stades : crit.pool();
  const texte = frise && sujet === 3 ? 'l’année d’inauguration' : crit.texte;
  const unite = frise && sujet === 3 ? '' : crit.unite;
  const n = frise ? 4 : 5;
  const sensDesc = frise ? sujet === 0 : true; // frise joueurs : plus âgé d'abord
  const items = valeursDistinctes(rng, pool, valeur, n, frise && sujet === 3 ? 5 : 1);
  if (!items) return null;
  const tries = [...items].sort((x, y) => sensDesc ? valeur(y) - valeur(x) : valeur(x) - valeur(y));
  const sens = frise
    ? (sujet === 0 ? 'du plus âgé au plus jeune'
      : sujet === 3 ? 'du plus ancien au plus récent' : 'du plus petit au plus grand')
    : 'du plus grand au plus petit';
  const question = (frise ? 'Frise' : 'Blind ranking') + ' : classe ' +
    (frise ? 'ces ' + n + ' noms ' : 'ces ' + n + ' noms ') + sens +
    ' selon ' + texte + (frise ? '.' : ', valeurs cachées.');
  return ligne(code, moteur, items.map((e) => e.id).sort().join('+'), question,
    'ordre',
    { elements: melanger(rng, items).map((e) => element(sujet, e, false)),
      critere: texte, sens },
    { ordre: tries.map((e) => e.id),
      valeurs: Object.fromEntries(items.map((e) => [e.id, valeur(e)])) },
    tries.map((e) => e.nom).join(' → '),
    tries.map((e) => e.nom + ' (' + fmt(valeur(e)) + (unite ? ' ' + unite : '') + ')').join(' → ') + '.');
}

/* --- M08 parcours (paires : relier chaque nom à son attribut) --- */
const PAIRES_CFG = [
  { attribut: 'son club au snapshot 2026/27', valeur: (j) => clubDe(j).nom },
  { attribut: 'sa ville', valeur: (c) => c.ville },
  { attribut: 'sa formation', valeur: (e) => e.formation },
  { attribut: 'son club résident', valeur: (s) => s.clubResident },
  { attribut: 'sa fédération', valeur: (s) => s.federation },
];
function genM08(code, sujet, rng) {
  const cfg = PAIRES_CFG[sujet];
  const pool = POOLS[sujet].filter((e) => cfg.valeur(e));
  const mel = melanger(rng, pool); const items = []; const vus = new Set();
  for (const e of mel) { const v = cfg.valeur(e);
    if (vus.has(v)) continue; vus.add(v); items.push(e);
    if (items.length === 5) break; }
  if (items.length < 5) return null;
  return ligne(code, 'M08', items.map((e) => e.id).sort().join('+'),
    'Parcours : relie chaque ' + SINGULIER[sujet] + ' à ' + cfg.attribut + '.',
    'paires',
    { gauche: items.map((e) => element(sujet, e, false)),
      droite: melanger(rng, items.map((e) => cfg.valeur(e))), attribut: cfg.attribut },
    { paires: Object.fromEntries(items.map((e) => [e.id, cfg.valeur(e)])) },
    items.map((e) => e.nom + ' → ' + cfg.valeur(e)).join(' · '),
    items.map((e) => e.nom + ' : ' + cfg.valeur(e)).join(' · ') + '.');
}

/* --- M09 morpion (nom : remplir la case ligne × colonne) --- */
const _cacheCases = {};
function casesMorpion(sujet) {
  if (_cacheCases[sujet]) return _cacheCases[sujet];
  const cases = [];
  const ajoute = (ligneTxt, colonneTxt, membres, min = 2, max = 60) => {
    if (membres.length >= min && membres.length <= max)
      cases.push({ ligne: ligneTxt, colonne: colonneTxt, membres }); };
  if (sujet === 0) {
    for (const [poste] of comptePar(joueursTous, (j) => j.posteLabel))
      for (const [nat, n] of nbJoueursNat) if (n >= 15)
        ajoute('Poste : ' + poste, 'Nationalité : ' + nat,
          joueursTous.filter((j) => j.posteLabel === poste && j.nationalite === nat), 3, 45);
  } else if (sujet === 1) {
    for (const [ligue] of comptePar(clubs, (c) => c.ligue))
      for (const force of [4, 4.5, 5])
        ajoute('Ligue : ' + ligueDe(clubs.find((c) => c.ligue === ligue)).nom,
          'Force bibliothèque : ' + String(force).replace('.', ','),
          clubs.filter((c) => c.ligue === ligue && c.force === force));
  } else if (sujet === 2) {
    for (const [nat] of nbEntNat)
      for (const [form] of comptePar(entraineurs, (e) => e.formation))
        ajoute('Nationalité : ' + nat, 'Formation : ' + form,
          entraineurs.filter((e) => e.nationalite === nat && e.formation === form));
  } else if (sujet === 3) {
    const tranches = [['Plus de 70 000 places', (s) => s.capacite > 70000],
      ['55 000 à 70 000 places', (s) => s.capacite >= 55000 && s.capacite <= 70000],
      ['Moins de 55 000 places', (s) => s.capacite < 55000]];
    const epoques = [['Inauguré avant 1950', (s) => s.inauguration < 1950],
      ['Inauguré entre 1950 et 1999', (s) => s.inauguration >= 1950 && s.inauguration < 2000],
      ['Inauguré depuis 2000', (s) => s.inauguration >= 2000]];
    for (const [t, ft] of tranches) for (const [ep, fe] of epoques)
      ajoute(t, ep, stades.filter((s) => ft(s) && fe(s)));
  } else {
    const tranches = [['Plus de 50 joueurs dans la bibliothèque',
        (s) => (nbJoueursNat.get(s.nom) || 0) > 50],
      ['20 à 50 joueurs dans la bibliothèque',
        (s) => { const n = nbJoueursNat.get(s.nom) || 0; return n >= 20 && n <= 50; }],
      ['Moins de 20 joueurs dans la bibliothèque',
        (s) => (nbJoueursNat.get(s.nom) || 0) < 20]];
    for (const [conf] of comptePar(selections, (s) => s.confederation)) {
      for (const lettre of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
        ajoute('Confédération : ' + conf, 'Commence par : ' + lettre,
          selections.filter((s) => s.confederation === conf && norm(s.nom)[0] === lettre.toLowerCase()));
      for (const [t, ft] of tranches)
        ajoute('Confédération : ' + conf, t,
          selections.filter((s) => s.confederation === conf && ft(s)));
    }
    for (const lettre of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
      for (const [t, ft] of tranches)
        ajoute('Commence par : ' + lettre, t,
          selections.filter((s) => norm(s.nom)[0] === lettre.toLowerCase() && ft(s)));
  }
  _cacheCases[sujet] = cases;
  return cases;
}
function genNomValides(code, moteur, entite, question, donnees, membres, exemple) {
  return ligne(code, moteur, entite, question, 'nom', donnees,
    { valides: validesDe(membres), total_valides: membres.length },
    exemple + ' (exemple : ' + membres.length + ' réponses valides)',
    membres.length + ' noms valides dans la bibliothèque, par exemple ' + exemple + '.');
}
function genM09(code, sujet, rng) {
  const cases = casesMorpion(sujet);
  if (!cases.length) return null;
  const c = tirer(rng, cases);
  return genNomValides(code, 'M09', c.ligne + '|' + c.colonne,
    'Morpion : case « ' + c.ligne + ' » × « ' + c.colonne +
      ' ». Donne un nom qui remplit la case.',
    { ligne: c.ligne, colonne: c.colonne }, c.membres, tirer(rng, c.membres).nom);
}

/* --- M12 chaîne (nom : un maillon lié au départ, sans répéter) --- */
function genM12(code, sujet, rng) {
  let depart, membres, regle;
  if (sujet === 0) { depart = tirer(rng, joueursForts);
    membres = joueursTous.filter((j) => j.club === depart.club && j.id !== depart.id);
    regle = 'un autre joueur de ' + clubDe(depart).nom + ' dans la bibliothèque 2026/27';
  } else if (sujet === 1) { depart = tirer(rng, clubs);
    membres = clubs.filter((c) => c.ligue === depart.ligue && c.id !== depart.id);
    regle = 'un autre club de ' + ligueDe(depart).nom;
  } else if (sujet === 2) { depart = tirer(rng, entraineurs);
    membres = entraineurs.filter((e) => e.nationalite === depart.nationalite && e.id !== depart.id);
    regle = 'un autre entraîneur de nationalité ' + depart.nationalite + ' dans la bibliothèque';
  } else if (sujet === 3) { depart = tirer(rng, stades);
    const tranche = depart.capacite > 70000 ? 'plus de 70 000 places'
      : depart.capacite >= 55000 ? '55 000 à 70 000 places' : 'moins de 55 000 places';
    membres = stades.filter((s) => s.id !== depart.id &&
      (depart.capacite > 70000 ? s.capacite > 70000
        : depart.capacite >= 55000 ? s.capacite >= 55000 && s.capacite <= 70000
        : s.capacite < 55000));
    regle = 'un autre stade de ' + tranche;
  } else { depart = tirer(rng, selections);
    membres = selections.filter((s) => s.confederation === depart.confederation && s.id !== depart.id);
    regle = 'une autre sélection de la ' + depart.confederation; }
  if (membres.length < 1) return null;
  const row = genNomValides(code, 'M12', depart.id,
    'Chaîne : après ' + depart.nom + ', donne ' + regle + ', sans répéter le départ.',
    { depart: depart.nom, regle }, membres, tirer(rng, membres).nom);
  row.reponse_json.depart = norm(depart.nom);
  return row;
}

/* --- M13 A-Z (nom : catégorie + lettre imposée) --- */
function genM13(code, sujet, rng) {
  const cats = categories(sujet).filter((c) => c.membres.length >= 5);
  if (!cats.length) return null;
  const cat = tirer(rng, cats);
  const lettre = tirer(rng, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''));
  const membres = cat.membres.filter((e) => norm(e.nom)[0] === lettre.toLowerCase());
  if (membres.length < 1 || membres.length > 80) return null;
  return genNomValides(code, 'M13', cat.label + '|' + lettre,
    'A-Z : donne un nom parmi les ' + cat.label + ', commençant par la lettre ' + lettre + '.',
    { categorie: cat.label, lettre }, membres, tirer(rng, membres).nom);
}

/* --- M10 top caché (liste fermée) --- */
function topDepuis(label, classes, taille) {
  // classes : [{nom, valeur}] triés desc ; égalités à la coupure incluses.
  if (classes.length < taille) return null;
  const cut = classes[taille - 1].valeur;
  const retenus = classes.filter((x, i) => i < taille || x.valeur === cut);
  if (retenus.length > taille + 3) return null;
  return { label, retenus };
}
const _cacheTops = {};
function topsPossibles(sujet) {
  if (_cacheTops[sujet]) return _cacheTops[sujet];
  const tops = [];
  const parValeur = (entites, valeur) => entites
    .map((e) => ({ nom: e.nom, valeur: valeur(e) }))
    .filter((x) => x.valeur != null).sort((a, b) => b.valeur - a.valeur);
  if (sujet === 0) {
    for (const [poste] of comptePar(joueursTous, (j) => j.posteLabel))
      for (const t of [4, 5]) tops.push(topDepuis(
        'joueurs les plus âgés au poste ' + poste + ' dans la bibliothèque (top ' + t + ')',
        parValeur(joueursTous.filter((j) => j.posteLabel === poste), (j) => j.age), t));
    for (const [ligue] of comptePar(clubs, (c) => c.ligue)) {
      const squad = joueursTous.filter((j) => clubDe(j).ligue === ligue);
      if (squad.length >= 20) for (const t of [4, 5]) tops.push(topDepuis(
        'joueurs les plus âgés de ' + ligueDe(clubs.find((c) => c.ligue === ligue)).nom +
          ' dans la bibliothèque (top ' + t + ')', parValeur(squad, (j) => j.age), t)); }
  } else if (sujet === 1) {
    for (const t of [4, 5, 6]) tops.push(topDepuis(
      'clubs aux plus de titres de champion, palmarès vérifié (top ' + t + ')',
      parValeur(clubsPalmares, (c) => c.palmares.championnats), t));
    for (const [ligue] of comptePar(clubsPalmares, (c) => c.ligue))
      for (const t of [3, 4]) tops.push(topDepuis(
        'clubs de ' + ligueDe(clubs.find((c) => c.ligue === ligue)).nom +
          ' aux plus de titres de champion (top ' + t + ')',
        parValeur(clubsPalmares.filter((c) => c.ligue === ligue),
          (c) => c.palmares.championnats), t));
  } else if (sujet === 2) {
    const natClasses = [...nbEntNat].map(([nom, valeur]) => ({ nom, valeur }))
      .sort((a, b) => b.valeur - a.valeur);
    for (const t of [3, 4, 5]) tops.push(topDepuis(
      'nationalités les plus représentées chez les entraîneurs de la bibliothèque (top ' + t + ')',
      natClasses, t));
    const formClasses = [...comptePar(entraineurs, (e) => e.formation)]
      .map(([nom, valeur]) => ({ nom, valeur })).sort((a, b) => b.valeur - a.valeur);
    for (const t of [3, 4]) tops.push(topDepuis(
      'formations les plus utilisées par les entraîneurs de la bibliothèque (top ' + t + ')',
      formClasses, t));
    for (const [form] of comptePar(entraineurs, (e) => e.formation)) {
      const sous = [...comptePar(entraineurs.filter((e) => e.formation === form),
        (e) => e.nationalite)].map(([nom, valeur]) => ({ nom, valeur }))
        .sort((a, b) => b.valeur - a.valeur);
      tops.push(topDepuis('nationalités les plus représentées chez les entraîneurs en ' +
        form + ' (top 3)', sous, 3)); }
  } else if (sujet === 3) {
    for (const t of [3, 4, 5, 6]) tops.push(topDepuis(
      'plus grands stades de la bibliothèque par capacité (top ' + t + ')',
      parValeur(stades, (s) => s.capacite), t));
    for (const t of [3, 4, 5, 6]) tops.push(topDepuis(
      'stades les plus anciens de la bibliothèque (top ' + t + ')',
      parValeur(stades, (s) => -s.inauguration), t));
    for (const t of [4, 5]) tops.push(topDepuis(
      'stades les plus récents de la bibliothèque (top ' + t + ')',
      parValeur(stades, (s) => s.inauguration), t));
    const epoques = [['inaugurés avant 1950', (s) => s.inauguration < 1950],
      ['inaugurés entre 1950 et 1999', (s) => s.inauguration >= 1950 && s.inauguration < 2000],
      ['inaugurés depuis 2000', (s) => s.inauguration >= 2000]];
    for (const [label, f] of epoques) tops.push(topDepuis(
      'plus grands stades ' + label + ' (top 3)',
      parValeur(stades.filter(f), (s) => s.capacite), 3));
  } else {
    for (const t of [4, 5]) tops.push(topDepuis(
      'sélections comptant le plus de joueurs dans la bibliothèque (top ' + t + ')',
      parValeur(selections, (s) => nbJoueursNat.get(s.nom) || 0), t));
    for (const [conf] of comptePar(selections, (s) => s.confederation)) {
      const groupe = selections.filter((s) => s.confederation === conf);
      for (const t of [3, 4]) if (groupe.length >= t) tops.push(topDepuis(
        'sélections de la ' + conf + ' comptant le plus de joueurs dans la bibliothèque (top ' + t + ')',
        parValeur(groupe, (s) => nbJoueursNat.get(s.nom) || 0), t)); }
  }
  _cacheTops[sujet] = tops.filter(Boolean);
  return _cacheTops[sujet];
}
function elementsListe(noms) {
  // Alias partagés entre éléments retirés (ambiguïté = pas de match).
  const formesPar = noms.map((nom) => formes(nom));
  return noms.map((nom, i) => ({ nom,
    aliases: formesPar[i].filter((a) =>
      formesPar.every((autres, j) => j === i || !autres.includes(a))) }));
}
function genM10(code, sujet, rng) {
  const tops = topsPossibles(sujet);
  if (!tops.length) return null;
  const top = tirer(rng, tops);
  const noms = top.retenus.map((x) => x.nom);
  const pointsPar = Math.floor(150 / noms.length);
  return ligne(code, 'M10', top.label,
    'Top caché : cite les ' + noms.length + ' ' +
      top.label.replace(/ \(top \d+\)$/, '') +
      ' (égalités à la coupure incluses). ' + pointsPar + ' pts par nom trouvé.',
    'liste', { categorie: top.label, taille: noms.length },
    { mode: 'top', elements: elementsListe(noms), points_par: pointsPar,
      max_points: 150, penalite_faux: 0,
      valeurs: Object.fromEntries(top.retenus.map((x) => [x.nom, Math.abs(x.valeur)])) },
    noms.join(' · '),
    'Top : ' + top.retenus.map((x) => x.nom + ' (' + fmt(Math.abs(x.valeur)) + ')').join(' · ') + '.');
}

/* --- M11 liste rafale (liste ouverte, pénalité faux) --- */
function genM11(code, sujet, rng) {
  const cats = categories(sujet).filter((c) => c.membres.length >= 3);
  if (!cats.length) return null;
  const cat = tirer(rng, cats);
  return ligne(code, 'M11', cat.label,
    'Liste rafale : cite un maximum de noms parmi les ' + cat.label +
      ' avant la fin du chrono. 20 pts par nom valide (8 comptés max), −10 par nom faux.',
    'liste', { categorie: cat.label, max_compte: 8 },
    { mode: 'categorie', valides: validesDe(cat.membres), points_par: 20,
      max_points: 150, penalite_faux: 10, total_valides: cat.membres.length },
    cat.membres.length + ' noms valides dans la bibliothèque',
    cat.membres.length + ' noms valides, par exemple ' +
      echantillon(rng, cat.membres, Math.min(5, cat.membres.length)).map((e) => e.nom).join(', ') + '…');
}

/* --- M17 memory (liste flash : le serveur masque après affichage_sec) --- */
function genM17(code, sujet, rng) {
  const cats = categories(sujet).filter((c) => c.membres.length >= 5);
  let membres, label;
  if (cats.length && rng() < 0.8) { const cat = tirer(rng, cats);
    membres = echantillon(rng, cat.membres, 5); label = cat.label; }
  else { membres = echantillon(rng, POOLS[sujet], 5); label = SUJETS[sujet].toLowerCase(); }
  const noms = membres.map((e) => e.nom);
  return ligne(code, 'M17', noms.slice().sort().join('+'),
    'Memory : mémorise ces 5 noms (' + label + '), ils disparaissent après ' +
      '8 secondes, puis récite-les. 30 pts par nom retrouvé.',
    'liste', { categorie: label, a_memoriser: noms, affichage_sec: 8 },
    { mode: 'memoire', elements: elementsListe(noms), points_par: 30,
      max_points: 150, penalite_faux: 0 },
    noms.join(' · '), 'À mémoriser : ' + noms.join(' · ') + '.');
}

/* --- M16 emojis (choix : tuple d’attributs en emojis, options vérifiées) --- */
const DRAPEAU = { France: 'FR', Espagne: 'ES', Allemagne: 'DE', Italie: 'IT',
  Portugal: 'PT', 'Pays-Bas': 'NL', Belgique: 'BE', Brésil: 'BR', Argentine: 'AR',
  Turquie: 'TR', Danemark: 'DK', Maroc: 'MA', 'États-Unis': 'US', Japon: 'JP',
  'Corée du Sud': 'KR', Mexique: 'MX', 'Afrique du Sud': 'ZA', Croatie: 'HR',
  Autriche: 'AT', Suisse: 'CH', Norvège: 'NO', Suède: 'SE', Pologne: 'PL',
  Ukraine: 'UA', Sénégal: 'SN', Cameroun: 'CM', Nigéria: 'NG', Ghana: 'GH',
  Algérie: 'DZ', Tunisie: 'TN', Uruguay: 'UY', Colombie: 'CO', Chili: 'CL',
  Canada: 'CA', Australie: 'AU', Irlande: 'IE', Grèce: 'GR', Tchéquie: 'CZ',
  Hongrie: 'HU', Serbie: 'RS', Russie: 'RU', Égypte: 'EG', Pérou: 'PE',
  Équateur: 'EC', Paraguay: 'PY', Bolivie: 'BO', Venezuela: 'VE' };
function drapeau(pays) {
  if (pays === 'Angleterre') return '🏴󐁧󐁢󐁥󐁮󐁧󐁿';
  if (pays === 'Écosse') return '🏴󐁧󐁢󐁳󐁣󐁴󐁿';
  if (pays === 'Pays de Galles') return '🏴󐁧󐁢󐁷󐁬󐁳󐁿';
  const iso = DRAPEAU[pays]; if (!iso) return null;
  return String.fromCodePoint(...[...iso].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65));
}
function couleurEmoji(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '⚽';
  const r = parseInt(m[1].slice(0, 2), 16) / 255, g = parseInt(m[1].slice(2, 4), 16) / 255,
    b = parseInt(m[1].slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max - min < 0.08) return l < 0.2 ? '⚫' : l > 0.85 ? '⚪' : '🩶';
  let h = max === r ? ((g - b) / (max - min)) % 6 : max === g
    ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4;
  h = (h * 60 + 360) % 360;
  if (h < 15 || h >= 345) return l > 0.75 ? '🩷' : '🔴';
  if (h < 45) return '🟠'; if (h < 75) return '🟡'; if (h < 165) return '🟢';
  if (h < 255) return '🔵'; if (h < 290) return '🟣'; return '🩷';
}
const POSTE_EMOJI = { GB: '🧤', DC: '🛡️', DD: '🛡️', DG: '🛡️', MDF: '🧱', MC: '🎩',
  MO: '✨', MG: '🏃', MD: '🏃', AG: '⚡', AD: '⚡', BU: '🎯' };
const CONF_EMOJI = { UEFA: '🇪🇺', CAF: '🌍', CONCACAF: '🌎', CONMEBOL: '🌎', AFC: '🌏' };
function emojisDe(sujet, e) {
  if (sujet === 0) { const d = drapeau(e.nationalite);
    return d && POSTE_EMOJI[e.poste] ? d + ' ' + POSTE_EMOJI[e.poste] + ' ' +
      couleurEmoji(clubDe(e).couleur) : null; }
  if (sujet === 1) { const d = drapeau(e.pays);
    return d ? d + ' ' + couleurEmoji(e.couleur) + ' ' +
      (e.palmares && e.palmares.championnats >= 10 ? '🏆' : e.force >= 5 ? '⭐' : '⚽') : null; }
  if (sujet === 2) { const d = drapeau(e.nationalite);
    const chiffres = { 1: '1️⃣', 2: '2️⃣', 3: '3️⃣', 4: '4️⃣', 5: '5️⃣' };
    return d ? d + ' ' + e.formation.split('').map((c) => chiffres[c] || '➖').join('') : null; }
  if (sujet === 3) { const d = drapeau(e.pays);
    return d ? d + ' 🏟️ ' + (e.capacite > 70000 ? '🔥' : e.capacite >= 55000 ? '⭐' : '•') : null; }
  const d = drapeau(e.nom);
  return d && CONF_EMOJI[e.confederation] ? d + ' ' + CONF_EMOJI[e.confederation] : null;
}
function genM16(code, sujet, rng) {
  const pool = POOLS[sujet].filter((e) => emojisDe(sujet, e));
  if (pool.length < 4) return null;
  const cible = tirer(rng, pool); const emojis = emojisDe(sujet, cible);
  const autres = melanger(rng, pool.filter((e) => e.id !== cible.id &&
    emojisDe(sujet, e) !== emojis)).slice(0, 3);
  if (autres.length < 3) return null;
  const elements = melanger(rng, [cible, ...autres]).map((e) => element(sujet, e, false));
  const row = choixLigne(code, 'M16', cible.id,
    'Emojis : quel ' + SINGULIER[sujet] + ' se cache derrière ' + emojis + ' ?',
    elements, cible, { gagnant: cible.id, emojis },
    cible.nom + ' : ' + detailPublic(sujet, cible) + ' (' + emojis + ').');
  row.donnees_publiques.emojis = emojis;
  return row;
}

/* --- M19 draft (choix sous budget, valeur cachée) --- */
const DRAFT_CFG = [
  { budget: 78, cout: (j) => j.age, valeur: (j) => Math.round(clubDe(j).force * 10),
    valeurTexte: 'la force de leur club dans la bibliothèque', pool: () => joueursForts },
  { budget: 135, cout: (c) => Math.round(c.force * 10),
    valeur: (c) => c.palmares.championnats,
    valeurTexte: 'leurs titres de champion (palmarès vérifié)', pool: () => clubsPalmares },
  { budget: 105, cout: (e) => parseInt(e.formation[0], 10) * 10,
    valeur: (e) => nbEntNat.get(e.nationalite) || 0,
    valeurTexte: 'le nombre d’entraîneurs de même nationalité dans la bibliothèque',
    pool: () => entraineurs },
  { budget: 105, cout: (s) => Math.round(s.capacite / 2000),
    valeur: (s) => 2026 - s.inauguration,
    valeurTexte: 'leur ancienneté (années depuis l’inauguration)', pool: () => stades },
  { budget: 85, cout: (s) => ({ UEFA: 40, CONMEBOL: 35, CAF: 30, CONCACAF: 25, AFC: 20 })[s.confederation] || 30,
    valeur: (s) => nbJoueursNat.get(s.nom) || 0,
    valeurTexte: 'le nombre de joueurs de cette nationalité dans la bibliothèque',
    pool: () => selections },
];
function genM19(code, sujet, rng) {
  const cfg = DRAFT_CFG[sujet];
  const pool = echantillon(rng, cfg.pool(), 8);
  if (pool.length < 8) return null;
  let meilleur = null; let combosBudget = 0; let combosTotal = 0;
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) for (let k = j + 1; k < 8; k++) {
    combosTotal++;
    const trio = [pool[i], pool[j], pool[k]];
    const cout = trio.reduce((s, e) => s + cfg.cout(e), 0);
    if (cout > cfg.budget) continue;
    combosBudget++;
    const valeur = trio.reduce((s, e) => s + cfg.valeur(e), 0);
    if (!meilleur || valeur > meilleur.valeur) meilleur = { trio, cout, valeur };
  }
  // Il faut un vrai arbitrage : des trios hors budget, et un optimum > 0.
  if (!meilleur || meilleur.valeur <= 0 || combosBudget === combosTotal) return null;
  return ligne(code, 'M19', pool.map((e) => e.id).sort().join('+'),
    'Draft : choisis 3 ' + SUJETS[sujet].toLowerCase() + ' pour un budget de ' +
      cfg.budget + ' crédits. Valeur cachée selon ' + cfg.valeurTexte +
      ' : le meilleur total sous budget marque 150 pts.',
    'draft',
    { pool: pool.map((e) => ({ id: e.id, label: e.nom,
        detail: detailPublic(sujet, e), cout: cfg.cout(e) })),
      budget: cfg.budget, taille: 3 },
    { couts: Object.fromEntries(pool.map((e) => [e.id, cfg.cout(e)])),
      valeurs: Object.fromEntries(pool.map((e) => [e.id, cfg.valeur(e)])),
      budget: cfg.budget, taille: 3, max_possible: meilleur.valeur },
    'Meilleur trio : ' + meilleur.trio.map((e) => e.nom).join(' · ') +
      ' (' + meilleur.cout + ' crédits)',
    'Optimum sous ' + cfg.budget + ' crédits : ' +
      meilleur.trio.map((e) => e.nom).join(' · ') + ' pour ' + meilleur.cout + ' crédits.');
}

const GENERATEURS = { M04: genM04, M05: genM05, M06: genM06,
  M07: (c, s, r) => genOrdre(c, 'M07', s, r), M08: genM08, M09: genM09,
  M10: genM10, M11: genM11, M12: genM12, M13: genM13, M16: genM16,
  M17: genM17, M18: (c, s, r) => genOrdre(c, 'M18', s, r), M19: genM19 };
const CIBLE_GENERIQUE = 20;
for (const [moteur, gen] of Object.entries(GENERATEURS)) {
  const no = parseInt(moteur.slice(1), 10);
  for (let sujet = 0; sujet < 5; sujet++) {
    const code = 'F' + String((no - 1) * 5 + sujet + 1).padStart(3, '0');
    const vus = new Set(); let i = 0; let sansNouveau = 0;
    // Arrêt sur stagnation : certains codes ont un espace distinct limité
    // (ex. M10 entraîneurs : 10 tops réels), inutile de brûler 6000 tirages.
    while (banque.filter((b) => b.code === code).length < CIBLE_GENERIQUE &&
        i < 6000 && sansNouveau < 400) {
      i++; sansNouveau++;
      const rng = rngGraine('banque-' + code + '-' + i);
      const row = gen(code, sujet, rng);
      if (!row) continue;
      const cle = row.question + '|' + JSON.stringify(row.donnees_publiques) +
        '|' + row.reponse;
      if (vus.has(cle)) continue;
      vus.add(cle); sansNouveau = 0;
      const n = banque.filter((b) => b.code === code).length + 1;
      banque.push({ id: code + '-' + String(n).padStart(3, '0'), ...row });
    }
    const nb = banque.filter((b) => b.code === code).length;
    if (nb < 8) throw new Error(code + ' (' + moteur + ' ' + SUJETS[sujet] +
      ') banque insuffisante : ' + nb);
    console.log(code, moteur, SUJETS[sujet], nb, 'questions');
  }
}

/* ================= Anime / Cinéma : 27 variantes démasquées =================
   Questions vérifiées existantes des packs locaux, converties au format
   banque serveur. Aucune image : online texte seulement. */
globalThis.window = globalThis;
require('./app/data-anime.js');
require('./app/data-cinema.js');
require('./app/data-foot-extra.js');
const dejaBanque = new Set(banque.map((b) => b.code));
const CODES_AC = C.FICHES
  .filter((f) => f.statut === 'local' && !dejaBanque.has(f.code) &&
    !['M14', 'M15', 'M20'].includes(f.moteur))
  .map((f) => f.code);
for (const code of CODES_AC) {
  const pack = code[0] === 'A' ? globalThis.EMOVIE_DATA_ANIME
    : code[0] === 'C' ? globalThis.EMOVIE_DATA_CINEMA
    : globalThis.EMOVIE_DATA_FOOT_EXTRA;
  const questions = pack && pack.questions[code];
  if (!questions || questions.length < 20)
    throw new Error(code + ' pack insuffisant : ' + (questions || []).length);
  const moteur = C.PAR_CODE[code].moteur;
  questions.forEach((brut, idx) => {
    const source = brut.source || { provenance: brut.provenance,
      sources: brut.sources, verifie_le: brut.verifie_le };
    const base = { id: code + '-' + String(idx + 1).padStart(3, '0'), code,
      moteur, entite: brut.entiteId || brut.id || (code + '-' + (idx + 1)),
      question: brut.question, indices: null, choix: null, aliases: null,
      explication: brut.explication || null, source };
    if (moteur === 'M01') {
      const alias = [...new Set([brut.reponse, ...(brut.valides || [])]
        .map(norm).filter(Boolean))];
      banque.push({ ...base, indices: brut.indices || [], reponse: brut.reponse,
        aliases: alias, type_reponse: 'nom', donnees_publiques: null,
        reponse_json: { valides: alias },
        explication: base.explication || ('C’était : ' + brut.reponse + '.') });
    } else if (moteur === 'M02' || moteur === 'M04') {
      const choix = (brut.choix || []).map(String);
      if (choix.length < 2 || !choix.includes(String(brut.reponse)))
        throw new Error(code + ' choix/réponse incohérents #' + idx);
      banque.push({ ...base, choix, reponse: String(brut.reponse),
        type_reponse: 'choix',
        donnees_publiques: { elements: choix.map((label) => ({ id: label, label })) },
        reponse_json: { gagnant: String(brut.reponse) },
        explication: base.explication || ('Bonne réponse : ' + brut.reponse + '.') });
    } else if (moteur === 'M03') {
      if (!['vrai', 'faux'].includes(brut.reponse))
        throw new Error(code + ' réponse vrai/faux invalide #' + idx);
      banque.push({ ...base, choix: ['vrai', 'faux'], reponse: brut.reponse,
        type_reponse: 'choix',
        donnees_publiques: { elements: ['vrai', 'faux'].map((label) => ({ id: label, label })) },
        reponse_json: { gagnant: brut.reponse },
        explication: base.explication || ('C’était ' + brut.reponse + '.') });
    } else if (moteur === 'M05') {
      const cible = Number(brut.valeur != null ? brut.valeur : brut.reponse);
      if (!isFinite(cible)) throw new Error(code + ' valeur invalide #' + idx);
      const annee = code === 'A023';
      banque.push({ ...base, reponse: String(cible) + ' ' + (brut.unite || ''),
        type_reponse: 'nombre',
        donnees_publiques: { unite: brut.unite || '',
          min: annee ? 1950 : 0, max: annee ? 2030 : 1000,
          critere: brut.question },
        reponse_json: { cible, unite: brut.unite || '',
          tolerance: annee ? 10 : Math.max(5, Math.round(cible * 0.5)) },
        explication: base.explication ||
          ('Valeur vérifiée : ' + cible + ' ' + (brut.unite || '') + '.') });
    } else if (moteur === 'M10') {
      const noms = (Array.isArray(brut.reponse) ? brut.reponse : []).map(String);
      if (noms.length < 3) throw new Error(code + ' liste trop courte #' + idx);
      const pointsPar = Math.floor(150 / noms.length);
      banque.push({ ...base,
        question: brut.question + ' Cite-les un par un (' + pointsPar +
          ' pts par nom trouvé, trois erreurs maximum en local).',
        reponse: noms.join(' · '), type_reponse: 'liste',
        donnees_publiques: { categorie: brut.question, taille: noms.length,
          max_compte: noms.length },
        reponse_json: { mode: 'top',
          elements: noms.map((nom) => ({ nom, aliases: [norm(nom)] })),
          points_par: pointsPar, max_points: 150, penalite_faux: 0 },
        explication: base.explication || ('Liste vérifiée : ' + noms.join(' · ') + '.') });
    } else if (Array.isArray(brut.choix) && brut.choix.length >= 2) {
      const choix = brut.choix.map(String);
      if (!choix.includes(String(brut.reponse)))
        throw new Error(code + ' choix/réponse incohérents #' + idx);
      banque.push({ ...base, choix, reponse: String(brut.reponse),
        type_reponse: 'choix',
        donnees_publiques: { elements: choix.map((label) => ({ id: label, label })) },
        reponse_json: { gagnant: String(brut.reponse) },
        explication: base.explication || ('Bonne réponse : ' + brut.reponse + '.') });
    } else if (moteur === 'M05') {
      const cible = Number(brut.valeur != null ? brut.valeur : brut.reponse);
      if (!isFinite(cible)) throw new Error(code + ' valeur invalide #' + idx);
      const annee = /année|annee/.test(brut.unite || '') ||
        (cible >= 1850 && cible <= 2030 && /année|annee|sorti|paru/.test(brut.question));
      banque.push({ ...base, reponse: String(cible) + ' ' + (brut.unite || ''),
        type_reponse: 'nombre',
        donnees_publiques: { unite: brut.unite || '',
          min: annee ? 1850 : 0, max: annee ? 2030 : Math.max(1000, Math.ceil(cible * 2)),
          critere: brut.question },
        reponse_json: { cible, unite: brut.unite || '',
          tolerance: annee ? 10 : Math.max(5, Math.round(Math.abs(cible) * 0.5)) },
        explication: base.explication ||
          ('Valeur vérifiée : ' + cible + ' ' + (brut.unite || '') + '.') });
    } else if (moteur === 'M11' && Array.isArray(brut.valides)) {
      const valides = [...new Set(brut.valides.flatMap((n) => formes(String(n))))];
      banque.push({ ...base,
        question: brut.question + ' Cite un maximum de noms valides (20 pts par nom, 8 comptés max, −10 par nom faux).',
        reponse: brut.valides.length + ' noms valides', type_reponse: 'liste',
        donnees_publiques: { categorie: brut.question, max_compte: 8 },
        reponse_json: { mode: 'categorie', valides, points_par: 20,
          max_points: 150, penalite_faux: 10, total_valides: brut.valides.length },
        explication: base.explication ||
          (brut.valides.length + ' noms valides, par exemple ' +
            brut.valides.slice(0, 5).join(', ') + '…') });
    } else if ((moteur === 'M09' || moteur === 'M13') && Array.isArray(brut.valides)) {
      const valides = [...new Set(brut.valides.flatMap((n) => formes(String(n))))];
      banque.push({ ...base, reponse: String(brut.valides[0]) +
          ' (exemple : ' + brut.valides.length + ' réponses valides)',
        type_reponse: 'nom', donnees_publiques: { categorie: brut.question },
        reponse_json: { valides, total_valides: brut.valides.length },
        explication: base.explication ||
          (brut.valides.length + ' réponses valides, par exemple ' + brut.valides[0] + '.') });
    } else if ((moteur === 'M07' || moteur === 'M18') &&
               Array.isArray(brut.elements) && (Array.isArray(brut.ordre) || Array.isArray(brut.reponse))) {
      const labels = brut.elements.map((e) => String(typeof e === 'string' ? e : e.label));
      const ordre = (brut.ordre || brut.reponse).map(String);
      if (labels.length !== ordre.length || new Set(labels).size !== labels.length)
        throw new Error(code + ' ordre incohérent #' + idx);
      banque.push({ ...base, reponse: ordre.join(' → '), type_reponse: 'ordre',
        donnees_publiques: { elements: labels.map((label) => ({ id: label, label })),
          critere: brut.question },
        reponse_json: { ordre },
        explication: base.explication || ('Ordre vérifié : ' + ordre.join(' → ') + '.') });
    } else if (moteur === 'M17' && Array.isArray(brut.paires)) {
      const paires = brut.paires.map((pr) => Array.isArray(pr)
        ? [String(pr[0]), String(pr[1])] : [String(pr.gauche), String(pr.droite)]);
      banque.push({ ...base,
        reponse: paires.map((pr) => pr.join(' ↔ ')).join(' · '),
        type_reponse: 'paires',
        donnees_publiques: { gauche: paires.map((pr) => ({ id: pr[0], label: pr[0] })),
          droite: paires.map((pr) => pr[1]) },
        reponse_json: { paires: Object.fromEntries(paires) },
        explication: base.explication ||
          ('Paires vérifiées : ' + paires.map((pr) => pr.join(' ↔ ')).join(' · ') + '.') });
    } else if (moteur === 'M10' &&
               (Array.isArray(brut.valides) || Array.isArray(brut.reponse))) {
      const noms = (brut.valides || brut.reponse).map(String);
      const pointsPar = Math.floor(150 / noms.length);
      banque.push({ ...base,
        question: brut.question + ' Cite-les un par un (' + pointsPar + ' pts par nom trouvé).',
        reponse: noms.join(' · '), type_reponse: 'liste',
        donnees_publiques: { categorie: brut.question, taille: noms.length,
          max_compte: noms.length },
        reponse_json: { mode: 'top',
          elements: noms.map((nom) => ({ nom, aliases: [norm(nom)] })),
          points_par: pointsPar, max_points: 150, penalite_faux: 0 },
        explication: base.explication || ('Liste vérifiée : ' + noms.join(' · ') + '.') });
    } else throw new Error(code + ' moteur pack non converti : ' + moteur +
      ' #' + idx + ' ' + JSON.stringify(Object.keys(brut)));
  });
  console.log(code, moteur, questions.length, 'questions A/C');
}

console.log('Exclus sans banque : M14 image F066–F070, M15 sons F071–F075 (droits), ' +
  'M20 rôles secrets F096–F100 (imposteur séparé)');
const json = JSON.stringify(banque);
if (json.includes('$banque$')) throw new Error('collision dollar-quote');

const sql = String.raw`-- eMovie : The Game — Moteurs catalogue 300 online M01–M19 + anime/cinéma démasqués (2026-12-23)
-- À appliquer APRÈS schema.sql et imposteur.sql, dans le projet Supabase eMovie
-- (dsqtgihaspkyustujqot). Idempotent : réappliquer ne supprime ni salons ni
-- parties, et l'ancien client M01–M03 reste compatible (mêmes RPC, mêmes
-- champs d'état ; emovie_moteur_repondre gagne un paramètre optionnel).
-- Salon réutilisé : game_id='catalogue300', variant=code fiche.
-- Autorité serveur : question tirée ici, réponse ici, chrono ici, scores ici.
-- La réponse, l'explication et les résultats ne sortent par RPC qu'en phase
-- revelation/fini. Tables : RLS activée, zéro policy, accès direct révoqué.
-- Banque générée depuis la bibliothèque football vérifiée
-- (generer-banque-moteurs.mjs), noms PDF du catalogue 300 :
--   M01 indices F001–F005 · M02 QCM F006–F010 · M03 vrai/faux F011–F015
--   M04 plus/moins F016–F020 (choix) · M05 nombre proche F021–F025 (nombre)
--   M06 intrus F026–F030 (choix) · M07 frise F031–F035 (ordre)
--   M08 parcours F036–F040 (paires) · M09 morpion F041–F045 (nom, case)
--   M10 top caché F046–F050 (liste) · M11 liste rafale F051–F055 (liste)
--   M12 chaîne F056–F060 (nom, un maillon) · M13 A-Z F061–F065 (nom)
--   M16 emojis F076–F080 (choix) · M17 memory F081–F085 (liste flash)
--   M18 blind ranking F086–F090 (ordre) · M19 draft F091–F095 (draft)
-- Exclus, aucune banque inventée : M14 image F066–F070 et M15 blind test
-- sons F071–F075 (droits images/sons non détenus) ; M20 rôles secrets
-- F096–F100 = système imposteur séparé (imposteur.sql), refusé ici.
-- Anime/cinéma : whitelist serveur des 27 variantes démasquées
-- (A001 A002 A006 A009 A010 A012 A015 A016 A017 A021 A023 A046,
-- C001–C015), 454 + 360 questions texte vérifiées, aucune image online.
-- Tout autre code A/C est refusé par la contrainte banque et par
-- emovie_moteur_demarrer (garde univers).
-- Contrat client générique : emovie_moteur_etat renvoie type_reponse
-- (choix/nombre/nom/ordre/liste/paires/draft) et donnees_publiques
-- (elements/pool/gauche/droite/categorie/lettre/depart/a_memoriser…),
-- jamais reponse_json avant révélation. Réponse via
-- emovie_moteur_repondre(p_room, p_valeur, p_reponse) : p_valeur texte pour
-- choix/nombre/nom ; p_reponse jsonb pour ordre (tableau d'ids), liste
-- (tableau de noms), paires (objet id->valeur), draft ({"choix":[ids]}).
-- Adaptations simultanées assumées : morpion = une case à remplir, chaîne =
-- un maillon lié au départ (pas de tours), memory = liste flash masquée par
-- le serveur après affichage_sec, draft = choix simultané sous budget
-- (pas d'enchères tour par tour), parcours = paires à relier.

create table if not exists public.emovie_moteur_banque (
  id text primary key,
  code text not null check ((code ~ '^F0[0-9][0-9]$' and code <= 'F095') or code in ('A001','A002','A006','A009','A010','A012','A015','A016','A017','A018','A020','A021','A022','A023','A024','A026','A029','A033','A041','A043','A046','A047','A049','A050','A051','A054','A061','A062','A063','A064','A081','A085','A086','A088','A089','A090','C001','C002','C003','C004','C005','C006','C007','C008','C009','C010','C011','C012','C013','C014','C015','C016','C017','C018','C019','C020','C021','C022','C023','C024','C025','C026','C027','C028','C029','C030','C046','C047','C048','C050','C051','C052','C053','C054','C055','C061','C063','C064','C081','C082','C083','C086','C087','C088','C089','C090')),
  moteur text not null check (moteur in ('M01','M02','M03','M04','M05','M06',
    'M07','M08','M09','M10','M11','M12','M13','M14','M15','M16','M17','M18','M19')),
  entite text not null,
  question text not null,
  indices jsonb,
  choix jsonb,
  reponse text not null,
  aliases jsonb,
  explication text not null,
  source jsonb,
  type_reponse text check (type_reponse in
    ('choix','nombre','nom','ordre','liste','paires','draft')),
  donnees_publiques jsonb,
  reponse_json jsonb
);
create index if not exists emovie_moteur_banque_code on public.emovie_moteur_banque (code);

create table if not exists public.emovie_moteur_parties (
  room_id uuid primary key references public.qiduel_rooms(id) on delete cascade,
  partie_no int not null default 1,
  code text not null,
  moteur text not null check (moteur in ('M01','M02','M03','M04','M05','M06',
    'M07','M08','M09','M10','M11','M12','M13','M14','M15','M16','M17','M18','M19')),
  phase text not null default 'question'
    check (phase in ('question','revelation','fini')),
  manche int not null default 1,
  manches int not null default 5 check (manches in (3,5,10)),
  niveau text not null default 'normal' check (niveau in ('facile','normal','expert')),
  chrono_sec int not null default 10 check (chrono_sec = 0 or chrono_sec between 5 and 90),
  question_id text references public.emovie_moteur_banque(id),
  questions_utilisees text[] not null default '{}',
  entites_utilisees text[] not null default '{}',
  debut_manche timestamptz not null default now(),
  deadline timestamptz,
  revelation_a timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.emovie_moteur_joueurs (
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  pseudo text not null,
  score int not null default 0,
  score_avant int not null default 0,
  bonnes int not null default 0,
  mauvaises int not null default 0,
  serie int not null default 0,
  serie_avant int not null default 0,
  meilleure_serie int not null default 0,
  indices_reveles int not null default 1,
  a_repondu boolean not null default false,
  valeur text,
  reponse_json jsonb,
  correct boolean,
  points_manche int,
  detail text,
  repondu_a timestamptz,
  vu_a timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- Migration idempotente depuis la version M01–M03 déjà appliquée :
-- colonnes génériques ajoutées, checks élargis (F001–F095 + whitelist A/C, M01–M19),
-- anciennes lignes complétées. Réappliquer ne casse rien.
alter table public.emovie_moteur_banque add column if not exists type_reponse text;
alter table public.emovie_moteur_banque add column if not exists donnees_publiques jsonb;
alter table public.emovie_moteur_banque add column if not exists reponse_json jsonb;
alter table public.emovie_moteur_joueurs add column if not exists reponse_json jsonb;
do $$
begin
  alter table public.emovie_moteur_banque
    drop constraint if exists emovie_moteur_banque_code_check,
    drop constraint if exists emovie_moteur_banque_moteur_check,
    drop constraint if exists emovie_moteur_banque_type_reponse_check,
    drop constraint if exists emovie_banque_code_chk,
    drop constraint if exists emovie_banque_moteur_chk,
    drop constraint if exists emovie_banque_type_chk;
  alter table public.emovie_moteur_banque
    add constraint emovie_banque_code_chk
      check ((code ~ '^F0[0-9][0-9]$' and code <= 'F095') or code in ('A001','A002','A006','A009','A010','A012','A015','A016','A017','A018','A020','A021','A022','A023','A024','A026','A029','A033','A041','A043','A046','A047','A049','A050','A051','A054','A061','A062','A063','A064','A081','A085','A086','A088','A089','A090','C001','C002','C003','C004','C005','C006','C007','C008','C009','C010','C011','C012','C013','C014','C015','C016','C017','C018','C019','C020','C021','C022','C023','C024','C025','C026','C027','C028','C029','C030','C046','C047','C048','C050','C051','C052','C053','C054','C055','C061','C063','C064','C081','C082','C083','C086','C087','C088','C089','C090')),
    add constraint emovie_banque_moteur_chk
      check (moteur in ('M01','M02','M03','M04','M05','M06','M07','M08','M09',
        'M10','M11','M12','M13','M14','M15','M16','M17','M18','M19')),
    add constraint emovie_banque_type_chk
      check (type_reponse is null or type_reponse in
        ('choix','nombre','nom','ordre','liste','paires','draft'));
  alter table public.emovie_moteur_parties
    drop constraint if exists emovie_moteur_parties_moteur_check,
    drop constraint if exists emovie_parties_moteur_chk;
  alter table public.emovie_moteur_parties
    add constraint emovie_parties_moteur_chk
      check (moteur in ('M01','M02','M03','M04','M05','M06','M07','M08','M09',
        'M10','M11','M12','M13','M14','M15','M16','M17','M18','M19'));
end $$;
update public.emovie_moteur_banque
   set type_reponse = case moteur when 'M01' then 'nom' else 'choix' end
 where type_reponse is null;
update public.emovie_moteur_banque
   set donnees_publiques = jsonb_build_object('elements',
     (select coalesce(jsonb_agg(jsonb_build_object('id', x, 'label', x)), '[]'::jsonb)
        from jsonb_array_elements_text(coalesce(choix, '[]'::jsonb)) as t(x)))
 where donnees_publiques is null and moteur = 'M02';
update public.emovie_moteur_banque
   set donnees_publiques = '{"elements":[{"id":"vrai","label":"vrai"},{"id":"faux","label":"faux"}]}'::jsonb
 where donnees_publiques is null and moteur = 'M03';
update public.emovie_moteur_banque
   set reponse_json = case when moteur = 'M01'
     then jsonb_build_object('valides', coalesce(aliases, '[]'::jsonb))
     else jsonb_build_object('gagnant', reponse) end
 where reponse_json is null;

alter table public.emovie_moteur_banque enable row level security;
alter table public.emovie_moteur_parties enable row level security;
alter table public.emovie_moteur_joueurs enable row level security;
revoke all on public.emovie_moteur_banque, public.emovie_moteur_parties,
  public.emovie_moteur_joueurs from anon, authenticated;

-- Helpers salons (redéclarés à l'identique d'imposteur.sql, réapplication autonome).
create or replace function public.qiduel_is_member(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from qiduel_room_players
    where room_id = p_room and user_id = auth.uid() and connection <> 'parti');
$$;
create or replace function public.qiduel_system_msg(p_room uuid, p_text text)
returns void language sql security definer set search_path = public as $$
  insert into qiduel_chat(room_id, kind, body) values (p_room, 'systeme', p_text);
$$;
create or replace function public.qiduel_touch(p_room uuid)
returns void language sql security definer set search_path = public as $$
  update qiduel_rooms set last_activity = now() where id = p_room;
$$;
create or replace function public.emovie_norm(p text)
returns text language sql immutable as $$
  select trim(regexp_replace(regexp_replace(
    translate(lower(coalesce(p,'')),
      'àáâäèéêëìíîïòóôöùúûüýÿçñøæœ',
      'aaaaeeeeiiiioooouuuuyycnoae'),
    '[^a-z0-9 ]', ' ', 'g'), ' +', ' ', 'g'))
$$;

-- Distance de Levenshtein bornée (tolérance fautes noms, sans extension).
create or replace function public.emovie_distance(a text, b text)
returns int language plpgsql immutable as $$
declare la int := length(a); lb int := length(b); d int[]; i int; j int; cout int;
begin
  if abs(la - lb) > 3 then return 99; end if;
  d := array_fill(0, array[la + 1, lb + 1]);
  for i in 0..la loop d[i + 1][1] := i; end loop;
  for j in 0..lb loop d[1][j + 1] := j; end loop;
  for i in 1..la loop
    for j in 1..lb loop
      cout := case when substr(a, i, 1) = substr(b, j, 1) then 0 else 1 end;
      d[i + 1][j + 1] := least(d[i][j + 1] + 1, d[i + 1][j] + 1, d[i][j] + cout);
    end loop;
  end loop;
  return d[la + 1][lb + 1];
end $$;

-- Chrono par défaut par moteur (le client peut toujours forcer 0 ou 5–90 s).
create or replace function public.emovie_moteur_chrono_defaut(p_moteur text)
returns int language sql immutable as $$
  select case p_moteur
    when 'M01' then 45 when 'M02' then 10 when 'M03' then 8
    when 'M04' then 15 when 'M05' then 20 when 'M06' then 15
    when 'M07' then 30 when 'M08' then 30 when 'M09' then 30
    when 'M10' then 45 when 'M11' then 45 when 'M12' then 30
    when 'M13' then 30 when 'M16' then 20 when 'M17' then 45
    when 'M18' then 40 when 'M19' then 60 else 30 end
$$;

-- Banque serveur (réponses incluses : table inaccessible aux clients).
-- Insertions par lots de 40 questions : chaque lot est autonome et
-- idempotent, le fichier peut être appliqué en parties découpées aux
-- frontières de lots si l'éditeur SQL limite la taille des requêtes.
__BANQUE_INSERTS__

-- Hôte, ou secours si l'hôte a disparu (parti/absent, ou plus vu depuis 60 s
-- pendant une partie). Évite qu'un téléphone éteint bloque tout le salon.
create or replace function public.emovie_moteur_hote_ou_secours(p_room uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r qiduel_rooms; hote_present boolean;
begin
  select * into r from qiduel_rooms where id = p_room;
  if not found then return false; end if;
  if r.host_user = auth.uid() then return true; end if;
  select exists (select 1 from qiduel_room_players
    where room_id = p_room and user_id = r.host_user and connection = 'connecte')
    into hote_present;
  if not hote_present then return true; end if;
  return exists (select 1 from emovie_moteur_parties where room_id = p_room)
     and not exists (select 1 from emovie_moteur_joueurs
       where room_id = p_room and user_id = r.host_user and vu_a > now() - interval '60 seconds');
end $$;

-- Nouvelle manche : question aléatoire sans répétition d'entité dans la partie,
-- chrono serveur, état par joueur remis à zéro (scores conservés).
create or replace function public.emovie_moteur_nouvelle_manche(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties; q emovie_moteur_banque;
begin
  select * into g from emovie_moteur_parties where room_id = p_room for update;
  select * into q from emovie_moteur_banque
   where code = g.code and not (id = any(g.questions_utilisees))
     and not (entite = any(g.entites_utilisees))
   order by random() limit 1;
  if not found then
    select * into q from emovie_moteur_banque
     where code = g.code and not (id = any(g.questions_utilisees))
     order by random() limit 1;
  end if;
  if not found then
    select * into q from emovie_moteur_banque where code = g.code order by random() limit 1;
  end if;
  if not found then raise exception 'Banque vide pour % : appliquer supabase/moteurs.sql', g.code; end if;
  update emovie_moteur_parties set
    phase = 'question', question_id = q.id,
    questions_utilisees = questions_utilisees || q.id,
    entites_utilisees = entites_utilisees || q.entite,
    debut_manche = now(),
    deadline = case when chrono_sec > 0 then now() + make_interval(secs => chrono_sec) else null end,
    revelation_a = null, updated_at = now()
   where room_id = p_room;
  update emovie_moteur_joueurs set
    score_avant = score, serie_avant = serie, indices_reveles = 1,
    a_repondu = false, valeur = null, reponse_json = null, correct = null,
    points_manche = null, detail = null, repondu_a = null
   where room_id = p_room;
end $$;

-- Révélation : les absents/sans réponse prennent 0 et perdent leur série.
create or replace function public.emovie_moteur_reveler(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update emovie_moteur_joueurs j set
    correct = false, points_manche = 0, detail = 'Pas de réponse : 0 pt',
    mauvaises = mauvaises + 1, serie = 0
   where j.room_id = p_room and not j.a_repondu
     and exists (select 1 from qiduel_room_players p
       where p.room_id = j.room_id and p.user_id = j.user_id and p.connection <> 'parti');
  update emovie_moteur_parties set phase = 'revelation', revelation_a = now(),
    updated_at = now() where room_id = p_room;
end $$;

-- Avancement paresseux : tous les présents ont répondu, ou deadline serveur
-- dépassée. Appelé par chaque RPC : aucun cron nécessaire.
create or replace function public.emovie_moteur_avancer(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties; presents int; repondu int;
begin
  select * into g from emovie_moteur_parties where room_id = p_room for update;
  if not found or g.phase <> 'question' then return; end if;
  if g.deadline is not null and now() > g.deadline then
    perform emovie_moteur_reveler(p_room); return;
  end if;
  select count(*), count(*) filter (where j.a_repondu) into presents, repondu
    from emovie_moteur_joueurs j
    join qiduel_room_players p on p.room_id = j.room_id and p.user_id = j.user_id
   where j.room_id = p_room and p.connection <> 'parti';
  if presents > 0 and repondu >= presents then
    perform emovie_moteur_reveler(p_room);
  end if;
end $$;

-- État personnalisé. En phase question : ni réponse, ni explication, ni
-- résultats, ni scores de la manche en cours (score_avant seulement).
-- donnees_publiques est sûr par construction ; pour M17 memory, le serveur
-- retire a_memoriser après affichage_sec (masque serveur, pas que client).
create or replace function public.emovie_moteur_etat(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_moteur_parties; q emovie_moteur_banque;
        moi emovie_moteur_joueurs; indices_max int; revele boolean; donnees jsonb;
begin
  if auth.uid() is null or not qiduel_is_member(p_room) then
    raise exception 'Salon introuvable : vérifie le code.';
  end if;
  perform emovie_moteur_avancer(p_room);
  update emovie_moteur_joueurs set vu_a = now()
   where room_id = p_room and user_id = auth.uid();
  select * into r from qiduel_rooms where id = p_room;
  select * into g from emovie_moteur_parties where room_id = p_room;
  if not found then
    return jsonb_build_object('phase', 'attente', 'code', r.variant,
      'game_id', r.game_id, 'statut_salon', r.status,
      'serveur_ms', (extract(epoch from now()) * 1000)::bigint);
  end if;
  select * into q from emovie_moteur_banque where id = g.question_id;
  select * into moi from emovie_moteur_joueurs
   where room_id = p_room and user_id = auth.uid();
  revele := g.phase in ('revelation', 'fini');
  indices_max := case g.niveau when 'facile' then 5 when 'expert' then 3 else 4 end;
  donnees := q.donnees_publiques;
  if not revele and donnees is not null and donnees ? 'a_memoriser'
     and donnees ? 'affichage_sec'
     and now() > g.debut_manche + make_interval(secs => (donnees->>'affichage_sec')::int) then
    donnees := (donnees - 'a_memoriser') || '{"masque": true}'::jsonb;
  end if;
  return jsonb_build_object(
    'phase', g.phase, 'code', g.code, 'moteur', g.moteur,
    'type_reponse', coalesce(q.type_reponse,
      case when g.moteur = 'M01' then 'nom' else 'choix' end),
    'donnees_publiques', donnees,
    'partie_no', g.partie_no, 'manche', g.manche, 'manches', g.manches,
    'niveau', g.niveau, 'chrono_sec', g.chrono_sec,
    'deadline_ms', case when g.deadline is null then null
      else (extract(epoch from g.deadline) * 1000)::bigint end,
    'debut_manche_ms', (extract(epoch from g.debut_manche) * 1000)::bigint,
    'serveur_ms', (extract(epoch from now()) * 1000)::bigint,
    'question', q.question,
    'choix', case when q.type_reponse = 'choix' and g.moteur <> 'M03'
      then q.choix else null end,
    'indices', case
      when g.moteur <> 'M01' then null
      when revele then q.indices
      else (select coalesce(jsonb_agg(x order by n), '[]'::jsonb)
              from jsonb_array_elements_text(q.indices) with ordinality as t(x, n)
             where n <= coalesce(moi.indices_reveles, 1)) end,
    'indices_reveles', coalesce(moi.indices_reveles, 1),
    'indices_restants', case when g.moteur = 'M01' and not revele
      then greatest(0, least(indices_max, jsonb_array_length(coalesce(q.indices, '[]'::jsonb)))
        - coalesce(moi.indices_reveles, 1)) else 0 end,
    'points_si_reponse', case when g.moteur = 'M01'
      then greatest(50, 150 - 25 * (coalesce(moi.indices_reveles, 1) - 1)) else null end,
    'moi', jsonb_build_object(
      'participant', moi.user_id is not null,
      'a_repondu', coalesce(moi.a_repondu, false),
      'serie', coalesce(moi.serie_avant, 0),
      'reponse_json', case when coalesce(moi.a_repondu, false)
        then moi.reponse_json else null end,
      'hote_ou_secours', emovie_moteur_hote_ou_secours(p_room)),
    'joueurs', (select coalesce(jsonb_agg(jsonb_build_object(
        'pseudo', j.pseudo,
        'role', p.role, 'connexion', p.connection,
        'moi', j.user_id = auth.uid(),
        'a_repondu', j.a_repondu,
        'score', case when revele then j.score else j.score_avant end,
        'serie', case when revele then j.serie else j.serie_avant end
      ) order by p.joined_at), '[]'::jsonb)
      from emovie_moteur_joueurs j
      join qiduel_room_players p on p.room_id = j.room_id and p.user_id = j.user_id
     where j.room_id = p_room),
    'revelation', case when revele then jsonb_build_object(
        'reponse', q.reponse, 'explication', q.explication, 'source', q.source,
        'reponse_json', q.reponse_json, 'donnees_publiques', q.donnees_publiques,
        'resultats', (select coalesce(jsonb_agg(jsonb_build_object(
            'pseudo', j.pseudo, 'valeur', j.valeur, 'reponse_json', j.reponse_json,
            'correct', coalesce(j.correct, false),
            'points', coalesce(j.points_manche, 0), 'detail', j.detail,
            'score', j.score, 'moi', j.user_id = auth.uid()
          ) order by coalesce(j.points_manche, 0) desc, j.pseudo), '[]'::jsonb)
          from emovie_moteur_joueurs j where j.room_id = p_room)
      ) else null end,
    'classement', case when g.phase = 'fini' then
      (select coalesce(jsonb_agg(jsonb_build_object(
          'pseudo', j.pseudo, 'score', j.score, 'bonnes', j.bonnes,
          'mauvaises', j.mauvaises, 'meilleure_serie', j.meilleure_serie,
          'moi', j.user_id = auth.uid()
        ) order by j.score desc, j.bonnes desc, j.pseudo), '[]'::jsonb)
       from emovie_moteur_joueurs j where j.room_id = p_room)
      else null end
  );
end $$;

-- Démarrage / revanche : hôte (ou secours), 2 à 12 présents, salon catalogue300.
create or replace function public.emovie_moteur_demarrer(
  p_room uuid, p_code text, p_manches int default 5,
  p_niveau text default 'normal', p_chrono_sec int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_moteur_parties; n int; moteur text; chrono int;
        numero int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_code !~ '^[FAC][0-9][0-9][0-9]$' then
    raise exception 'Fiche online inconnue : % (F001–F095 ou A/C démasquées, hors exclus)', p_code;
  end if;
  if left(p_code, 1) <> 'F' and p_code not in ('A001','A002','A006','A009','A010','A012','A015','A016','A017','A018','A020','A021','A022','A023','A024','A026','A029','A033','A041','A043','A046','A047','A049','A050','A051','A054','A061','A062','A063','A064','A081','A085','A086','A088','A089','A090','C001','C002','C003','C004','C005','C006','C007','C008','C009','C010','C011','C012','C013','C014','C015','C016','C017','C018','C019','C020','C021','C022','C023','C024','C025','C026','C027','C028','C029','C030','C046','C047','C048','C050','C051','C052','C053','C054','C055','C061','C063','C064','C081','C082','C083','C086','C087','C088','C089','C090') then
    raise exception 'Variante % masquée : aucune banque serveur vérifiée pour cet univers.', p_code;
  end if;
  numero := substring(p_code from 2)::int;
  if numero < 1 or numero > 100 then
    raise exception 'Fiche online inconnue : %', p_code;
  end if;
  moteur := 'M' || lpad(((numero - 1) / 5 + 1)::text, 2, '0');
  if moteur = 'M14' then
    raise exception 'M14 image exclu : aucun droit sur les images, aucune banque inventée.';
  end if;
  if moteur = 'M15' then
    raise exception 'M15 blind test sons exclu : aucun droit sur les sons, aucune banque inventée.';
  end if;
  if moteur = 'M20' then
    raise exception 'M20 rôles secrets : système imposteur séparé (imposteur.sql), pas les moteurs catalogue.';
  end if;
  if p_manches not in (3, 5, 10) then raise exception 'Manches : 3, 5 ou 10'; end if;
  if p_niveau not in ('facile', 'normal', 'expert') then raise exception 'Niveau inconnu'; end if;
  chrono := coalesce(p_chrono_sec, emovie_moteur_chrono_defaut(moteur));
  if chrono <> 0 and (chrono < 5 or chrono > 90) then
    raise exception 'Chrono : 0 (sans) ou 5 à 90 secondes';
  end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found then raise exception 'Salon introuvable : vérifie le code.'; end if;
  if r.game_id <> 'catalogue300' or r.variant <> p_code then
    raise exception 'Ce salon n’est pas un salon % du catalogue 300.', p_code;
  end if;
  if r.status not in ('en-cours', 'en_cours') then
    raise exception 'Lance d’abord le salon, puis la partie.';
  end if;
  if not emovie_moteur_hote_ou_secours(p_room) then
    raise exception 'Action réservée à l’hôte (ou secours si l’hôte a disparu).';
  end if;
  perform emovie_moteur_avancer(p_room);
  select * into g from emovie_moteur_parties where room_id = p_room;
  if found and g.phase = 'question' then raise exception 'Une manche est déjà en cours.'; end if;
  if found and g.phase = 'revelation' then
    raise exception 'Termine la partie en cours avant la revanche.';
  end if;
  select count(*) into n from qiduel_room_players
   where room_id = p_room and connection <> 'parti';
  if n < 2 or n > 12 then raise exception 'Il faut 2 à 12 joueurs présents, chacun son téléphone.'; end if;
  if not exists (select 1 from emovie_moteur_banque where code = p_code) then
    raise exception 'Banque vide pour % : appliquer supabase/moteurs.sql', p_code;
  end if;
  insert into emovie_moteur_parties(room_id, partie_no, code, moteur, phase, manche,
      manches, niveau, chrono_sec, questions_utilisees, entites_utilisees)
  values (p_room, 1, p_code, moteur, 'question', 1, p_manches, p_niveau, chrono, '{}', '{}')
  on conflict (room_id) do update set
    partie_no = emovie_moteur_parties.partie_no + 1,
    code = excluded.code, moteur = excluded.moteur, phase = 'question', manche = 1,
    manches = excluded.manches, niveau = excluded.niveau, chrono_sec = excluded.chrono_sec,
    questions_utilisees = '{}', entites_utilisees = '{}', updated_at = now();
  delete from emovie_moteur_joueurs where room_id = p_room;
  insert into emovie_moteur_joueurs(room_id, user_id, pseudo)
  select room_id, user_id, pseudo from qiduel_room_players
   where room_id = p_room and connection <> 'parti';
  perform emovie_moteur_nouvelle_manche(p_room);
  perform qiduel_system_msg(p_room, 'Partie ' || p_code || ' commencée (' || p_manches || ' manches)');
  perform qiduel_touch(p_room);
  return emovie_moteur_etat(p_room);
end $$;

-- M01 : révéler un indice de plus, pour soi seulement (points dégressifs).
create or replace function public.emovie_moteur_indice(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties; q emovie_moteur_banque; moi emovie_moteur_joueurs; maxi int;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  perform emovie_moteur_avancer(p_room);
  select * into g from emovie_moteur_parties where room_id = p_room;
  if not found or g.phase <> 'question' or g.moteur <> 'M01' then
    raise exception 'Pas d’indice à révéler maintenant.';
  end if;
  select * into moi from emovie_moteur_joueurs
   where room_id = p_room and user_id = auth.uid();
  if not found then raise exception 'Tu n’es pas dans cette partie (déjà commencée).'; end if;
  if moi.a_repondu then raise exception 'Réponse déjà envoyée pour cette manche.'; end if;
  select * into q from emovie_moteur_banque where id = g.question_id;
  maxi := least(case g.niveau when 'facile' then 5 when 'expert' then 3 else 4 end,
                jsonb_array_length(coalesce(q.indices, '[]'::jsonb)));
  if moi.indices_reveles >= maxi then
    raise exception 'Plus d’indice disponible à ce niveau.';
  end if;
  update emovie_moteur_joueurs set indices_reveles = indices_reveles + 1, vu_a = now()
   where room_id = p_room and user_id = auth.uid();
  return emovie_moteur_etat(p_room);
end $$;

-- Réponse simultanée : une par manche, validée et notée ici.
-- Le retour ne dit jamais si c'est correct avant la révélation commune.
-- p_valeur : texte (choix/nombre/nom, ou JSON structuré en secours).
-- p_reponse : jsonb structuré (ordre/liste/paires/draft). Ancien client
-- M01–M03 : appels à 2 arguments inchangés (p_reponse a un défaut).
drop function if exists public.emovie_moteur_repondre(uuid, text);
create or replace function public.emovie_moteur_repondre(
  p_room uuid, p_valeur text default null, p_reponse jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties; q emovie_moteur_banque; moi emovie_moteur_joueurs;
        v text := nullif(trim(coalesce(p_valeur, '')), '');
        soumission jsonb := p_reponse;
        type_rep text; rep jsonb; donnees jsonb;
        est_correct boolean := false; pts int := 0; det text; bonus int := 0;
        restant_ms numeric; seuil int; d_rep int; ambigu boolean;
        nv text; label_trouve text; nombre numeric; cible numeric; tolerance numeric;
        arr jsonb; soumis text[]; correct_arr text[]; i int; j int;
        concordantes int; total_paires int; trouves int; faux int; total_soumis int;
        obj jsonb; bonnes_paires int; total_obj int; cout_total int; valeur_totale int;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  perform emovie_moteur_avancer(p_room);
  select * into g from emovie_moteur_parties where room_id = p_room;
  if not found or g.phase <> 'question' then raise exception 'Aucune question en cours.'; end if;
  select * into moi from emovie_moteur_joueurs
   where room_id = p_room and user_id = auth.uid() for update;
  if not found then raise exception 'Tu n’es pas dans cette partie (déjà commencée).'; end if;
  if moi.a_repondu then raise exception 'Réponse déjà envoyée pour cette manche.'; end if;
  if g.deadline is not null and now() > g.deadline then
    raise exception 'Trop tard : le chrono serveur est terminé.';
  end if;
  select * into q from emovie_moteur_banque where id = g.question_id;
  type_rep := coalesce(q.type_reponse,
    case when g.moteur = 'M01' then 'nom' else 'choix' end);
  rep := coalesce(q.reponse_json, '{}'::jsonb);
  donnees := coalesce(q.donnees_publiques, '{}'::jsonb);
  -- Secours : réponse structurée passée en texte JSON, ou valeur dans l'objet.
  if soumission is null and v is not null and type_rep in ('ordre','liste','paires','draft')
     and left(v, 1) in ('[', '{') then
    begin soumission := v::jsonb; v := null;
    exception when others then raise exception 'Réponse structurée illisible.'; end;
  end if;
  if v is null and soumission is not null and jsonb_typeof(soumission) = 'object'
     and soumission ? 'valeur' and type_rep in ('choix','nombre','nom') then
    v := nullif(trim(soumission->>'valeur'), '');
  end if;
  if g.chrono_sec > 0 and g.deadline is not null then
    restant_ms := extract(epoch from (g.deadline - now())) * 1000;
    bonus := greatest(0, least(50, round(50 * restant_ms / (g.chrono_sec * 1000))::int));
  end if;
  if v is null and soumission is null then
    pts := 0; det := 'Passé : 0 pt';
  elsif g.moteur in ('M01','M02','M03') then
    -- Logique historique M01–M03, inchangée.
    if v is not null then
      if g.moteur = 'M01' then
        if char_length(v) > 60 then raise exception 'Réponse trop longue.'; end if;
        if emovie_norm(v) = emovie_norm(q.reponse)
           or coalesce(q.aliases, '[]'::jsonb) ? emovie_norm(v) then
          est_correct := true;
        else
          seuil := case when length(emovie_norm(q.reponse)) <= 6 then 1 else 2 end;
          select min(emovie_distance(emovie_norm(v), a)) into d_rep
            from (select emovie_norm(q.reponse) as a
                  union select jsonb_array_elements_text(coalesce(q.aliases, '[]'::jsonb))) s;
          if d_rep <= seuil then
            select exists (select 1 from emovie_moteur_banque b
              where b.code = g.code and emovie_norm(b.reponse) <> emovie_norm(q.reponse)
                and emovie_distance(emovie_norm(v), emovie_norm(b.reponse)) <= d_rep)
              into ambigu;
            est_correct := not ambigu;
          end if;
        end if;
      elsif g.moteur = 'M02' then
        if not (coalesce(q.choix, '[]'::jsonb) ? v) then
          raise exception 'Choix inconnu pour cette question.';
        end if;
        est_correct := emovie_norm(v) = emovie_norm(q.reponse);
      else
        if lower(v) not in ('vrai', 'faux') then raise exception 'Réponds vrai ou faux.'; end if;
        v := lower(v);
        est_correct := v = q.reponse;
      end if;
    end if;
    if not est_correct then
      pts := 0;
      det := case when v is null then 'Passé : 0 pt'
                  when g.moteur = 'M03' then '0 pt, série remise à zéro'
                  else '0 pt' end;
    elsif g.moteur = 'M01' then
      pts := greatest(50, 150 - 25 * (moi.indices_reveles - 1));
      det := pts || ' pts (' || moi.indices_reveles || ' indice(s))';
    elsif g.moteur = 'M02' then
      pts := 100 + bonus;
      det := '100 + ' || bonus || ' de rapidité';
    else
      pts := round((100 + bonus) * (1 + least(moi.serie_avant, 4) * 0.25))::int;
      det := '(100 + ' || bonus || ') × ' ||
        replace(to_char(1 + least(moi.serie_avant, 4) * 0.25, 'FM0.00'), '.', ',') ||
        ' (série ' || moi.serie_avant || ')';
    end if;
  elsif type_rep = 'choix' then
    if v is null then raise exception 'Choisis une réponse.'; end if;
    select e->>'label' into label_trouve
      from jsonb_array_elements(coalesce(donnees->'elements', '[]'::jsonb)) e
     where e->>'id' = v or e->>'label' = v limit 1;
    if label_trouve is null then raise exception 'Choix inconnu pour cette question.'; end if;
    v := label_trouve;
    est_correct := emovie_norm(v) = emovie_norm(q.reponse);
    pts := case when est_correct then 100 + bonus else 0 end;
    det := case when est_correct then '100 + ' || bonus || ' de rapidité' else '0 pt' end;
  elsif type_rep = 'nombre' then
    if v is null or replace(v, ',', '.') !~ '^-?[0-9]+(\.[0-9]+)?$' then
      raise exception 'Donne un nombre.';
    end if;
    nombre := replace(v, ',', '.')::numeric;
    cible := (rep->>'cible')::numeric;
    tolerance := greatest(1, coalesce((rep->>'tolerance')::numeric, 1));
    pts := round(150 * greatest(0, 1 - abs(nombre - cible) / tolerance))::int;
    est_correct := pts >= 75;
    det := 'Écart ' || trim(to_char(abs(nombre - cible), 'FM999999990.##')) ||
      ' ' || coalesce(rep->>'unite', '') || ' (cible ' ||
      trim(to_char(cible, 'FM999999990.##')) || ') : ' || pts || ' pts';
  elsif type_rep = 'nom' then
    if v is null then raise exception 'Donne un nom.'; end if;
    if char_length(v) > 60 then raise exception 'Réponse trop longue.'; end if;
    nv := emovie_norm(v);
    if rep ? 'depart' and nv = rep->>'depart' then
      est_correct := false; pts := 0; det := 'Répétition du départ : 0 pt';
    else
      est_correct := coalesce(rep->'valides', '[]'::jsonb) ? nv
        or (length(nv) >= 5 and exists (
          select 1 from jsonb_array_elements_text(coalesce(rep->'valides', '[]'::jsonb)) as t(a)
           where length(a) >= 5 and left(a, 1) = left(nv, 1)
             and emovie_distance(nv, a) <= 1));
      pts := case when est_correct then 100 + bonus else 0 end;
      det := case when est_correct then '100 + ' || bonus || ' de rapidité' else '0 pt' end;
    end if;
  elsif type_rep = 'ordre' then
    arr := case when jsonb_typeof(soumission) = 'array' then soumission
                when jsonb_typeof(soumission) = 'object' then soumission->'ordre' end;
    if arr is null or jsonb_typeof(arr) <> 'array' then
      raise exception 'Donne l’ordre complet (tableau d’identifiants).';
    end if;
    select array_agg(x order by n) into soumis
      from jsonb_array_elements_text(arr) with ordinality as t(x, n);
    select array_agg(x order by n) into correct_arr
      from jsonb_array_elements_text(coalesce(rep->'ordre', '[]'::jsonb))
        with ordinality as t(x, n);
    if coalesce(array_length(soumis, 1), 0) <> coalesce(array_length(correct_arr, 1), 0)
       or (select count(distinct x) from unnest(soumis) as t(x)) <> array_length(soumis, 1)
       or exists (select 1 from unnest(soumis) as t(x) where not (x = any(correct_arr))) then
      raise exception 'Ordre incomplet ou élément inconnu.';
    end if;
    concordantes := 0; total_paires := 0;
    for i in 1..array_length(correct_arr, 1) loop
      for j in i + 1..array_length(correct_arr, 1) loop
        total_paires := total_paires + 1;
        if array_position(soumis, correct_arr[i]) < array_position(soumis, correct_arr[j]) then
          concordantes := concordantes + 1;
        end if;
      end loop;
    end loop;
    pts := case when total_paires > 0
      then round(150.0 * concordantes / total_paires)::int else 0 end;
    est_correct := pts >= 75;
    select string_agg(e->>'label', ' → ' order by n) into v
      from unnest(soumis) with ordinality as t(x, n)
      join jsonb_array_elements(coalesce(donnees->'elements', '[]'::jsonb)) e
        on e->>'id' = x;
    det := concordantes || '/' || total_paires || ' paires dans le bon sens : ' || pts || ' pts';
  elsif type_rep = 'liste' then
    arr := case when jsonb_typeof(soumission) = 'array' then soumission
                when jsonb_typeof(soumission) = 'object' then soumission->'elements' end;
    if arr is null or jsonb_typeof(arr) <> 'array' then
      raise exception 'Donne une liste de noms (tableau).';
    end if;
    if jsonb_array_length(arr) > 12 then raise exception 'Liste trop longue (12 max).'; end if;
    if exists (select 1 from jsonb_array_elements(arr) e
                where jsonb_typeof(e) <> 'string') then
      raise exception 'Liste : noms en texte uniquement.';
    end if;
    if exists (select 1 from jsonb_array_elements_text(arr) as t(x)
                where char_length(trim(x)) = 0 or char_length(x) > 60) then
      raise exception 'Nom vide ou trop long dans la liste.';
    end if;
    select array_agg(distinct emovie_norm(x)) into soumis
      from jsonb_array_elements_text(arr) as t(x);
    soumis := coalesce(soumis, '{}');
    total_soumis := coalesce(array_length(soumis, 1), 0);
    if rep->>'mode' = 'categorie' then
      select count(*) into trouves from unnest(soumis) as t(x)
       where coalesce(rep->'valides', '[]'::jsonb) ? x;
      faux := total_soumis - trouves;
    else
      select count(*) into trouves
        from jsonb_array_elements(coalesce(rep->'elements', '[]'::jsonb)) e
       where exists (select 1 from unnest(soumis) as t(x)
                      where coalesce(e->'aliases', '[]'::jsonb) ? x);
      select count(*) into faux from unnest(soumis) as t(x)
       where not exists (select 1
          from jsonb_array_elements(coalesce(rep->'elements', '[]'::jsonb)) e
         where coalesce(e->'aliases', '[]'::jsonb) ? x);
    end if;
    pts := least(coalesce((rep->>'max_points')::int, 150), greatest(0,
      coalesce((rep->>'points_par')::int, 30) *
        least(trouves, coalesce((donnees->>'max_compte')::int, 99))
      - coalesce((rep->>'penalite_faux')::int, 0) * faux));
    est_correct := pts >= 75;
    select string_agg(x, ', ' order by n) into v
      from jsonb_array_elements_text(arr) with ordinality as t(x, n);
    det := trouves || ' trouvé(s), ' || faux || ' faux : ' || pts || ' pts';
  elsif type_rep = 'paires' then
    obj := case when jsonb_typeof(soumission) = 'object' and soumission ? 'paires'
      then soumission->'paires' else soumission end;
    if obj is null or jsonb_typeof(obj) <> 'object' then
      raise exception 'Donne les paires (objet identifiant -> valeur).';
    end if;
    if exists (select 1 from jsonb_object_keys(obj) as t(k)
                where not (coalesce(rep->'paires', '{}'::jsonb) ? k)) then
      raise exception 'Paire inconnue pour cette question.';
    end if;
    if exists (select 1 from jsonb_each_text(obj) e
                where not (coalesce(donnees->'droite', '[]'::jsonb) ? e.value)) then
      raise exception 'Valeur inconnue pour cette question.';
    end if;
    select count(*) into total_obj from jsonb_object_keys(coalesce(rep->'paires', '{}'::jsonb));
    select count(*) into bonnes_paires from jsonb_each_text(obj) e
     where rep->'paires'->>e.key = e.value;
    pts := case when total_obj > 0 then round(150.0 * bonnes_paires / total_obj)::int else 0 end;
    est_correct := pts >= 75;
    v := bonnes_paires || '/' || total_obj || ' paires';
    det := v || ' correctes : ' || pts || ' pts';
  elsif type_rep = 'draft' then
    arr := case when jsonb_typeof(soumission) = 'array' then soumission
                when jsonb_typeof(soumission) = 'object' then soumission->'choix' end;
    if arr is null or jsonb_typeof(arr) <> 'array' then
      raise exception 'Donne ton draft ({"choix":[identifiants]}).';
    end if;
    select array_agg(x order by n) into soumis
      from jsonb_array_elements_text(arr) with ordinality as t(x, n);
    if coalesce(array_length(soumis, 1), 0) <> coalesce((rep->>'taille')::int, 3)
       or (select count(distinct x) from unnest(soumis) as t(x)) <> array_length(soumis, 1)
       or exists (select 1 from unnest(soumis) as t(x)
                   where not (coalesce(rep->'couts', '{}'::jsonb) ? x)) then
      raise exception 'Draft incomplet ou élément inconnu.';
    end if;
    select coalesce(sum((rep->'couts'->>x)::int), 0),
           coalesce(sum((rep->'valeurs'->>x)::int), 0)
      into cout_total, valeur_totale from unnest(soumis) as t(x);
    select string_agg(e->>'label', ' · ' order by n) into v
      from unnest(soumis) with ordinality as t(x, n)
      join jsonb_array_elements(coalesce(donnees->'pool', '[]'::jsonb)) e
        on e->>'id' = x;
    if cout_total > coalesce((rep->>'budget')::int, 0) then
      pts := 0; est_correct := false;
      det := 'Budget dépassé (' || cout_total || '/' || (rep->>'budget') || ') : 0 pt';
    else
      pts := least(150, round(150.0 * valeur_totale /
        greatest(1, coalesce((rep->>'max_possible')::int, 1)))::int);
      est_correct := pts >= 75;
      det := 'Valeur ' || valeur_totale || '/' || (rep->>'max_possible') ||
        ', coût ' || cout_total || '/' || (rep->>'budget') || ' : ' || pts || ' pts';
    end if;
  else
    raise exception 'Format de réponse inconnu : %', type_rep;
  end if;
  update emovie_moteur_joueurs set
    a_repondu = true, valeur = v,
    reponse_json = case when soumission is not null then soumission
                        when v is not null then jsonb_build_object('valeur', v)
                        else null end,
    correct = est_correct, points_manche = pts,
    detail = det, repondu_a = now(), vu_a = now(), score = score + pts,
    bonnes = bonnes + case when est_correct then 1 else 0 end,
    mauvaises = mauvaises + case when est_correct then 0 else 1 end,
    serie = case when est_correct then serie_avant + 1 else 0 end,
    meilleure_serie = greatest(meilleure_serie,
      case when est_correct then serie_avant + 1 else 0 end)
   where room_id = p_room and user_id = auth.uid();
  perform emovie_moteur_avancer(p_room);
  perform qiduel_touch(p_room);
  return jsonb_build_object('recu', true);
end $$;

-- Manche suivante / fin : hôte ou secours ; après 30 s de révélation,
-- n'importe quel présent peut avancer (anti-blocage).
create or replace function public.emovie_moteur_suivante(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  perform emovie_moteur_avancer(p_room);
  select * into g from emovie_moteur_parties where room_id = p_room;
  if not found or g.phase <> 'revelation' then raise exception 'Pas de révélation en cours.'; end if;
  if not emovie_moteur_hote_ou_secours(p_room)
     and g.revelation_a > now() - interval '30 seconds' then
    raise exception 'L’hôte enchaîne la manche suivante (secours après 30 s).';
  end if;
  if g.manche >= g.manches then
    update emovie_moteur_parties set phase = 'fini', revelation_a = now(),
      updated_at = now() where room_id = p_room;
    perform qiduel_system_msg(p_room, 'Partie ' || g.code || ' terminée');
  else
    update emovie_moteur_parties set manche = manche + 1, updated_at = now()
     where room_id = p_room;
    perform emovie_moteur_nouvelle_manche(p_room);
  end if;
  perform qiduel_touch(p_room);
  return emovie_moteur_etat(p_room);
end $$;

-- Secours hôte : révéler sans attendre un téléphone disparu.
create or replace function public.emovie_moteur_forcer(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  if not emovie_moteur_hote_ou_secours(p_room) then
    raise exception 'Action réservée à l’hôte (ou secours si l’hôte a disparu).';
  end if;
  select * into g from emovie_moteur_parties where room_id = p_room;
  if not found then raise exception 'Aucune partie en cours.'; end if;
  if g.phase = 'question' then
    perform emovie_moteur_reveler(p_room);
    perform qiduel_system_msg(p_room, 'Révélation forcée par l’hôte (téléphone disparu)');
    return emovie_moteur_etat(p_room);
  elsif g.phase = 'revelation' then
    return emovie_moteur_suivante(p_room);
  end if;
  raise exception 'Partie déjà terminée : lance la revanche.';
end $$;

revoke all on function public.emovie_distance(text, text),
  public.emovie_moteur_chrono_defaut(text),
  public.emovie_moteur_hote_ou_secours(uuid),
  public.emovie_moteur_nouvelle_manche(uuid),
  public.emovie_moteur_reveler(uuid),
  public.emovie_moteur_avancer(uuid)
  from public, anon, authenticated;
revoke all on function public.emovie_moteur_etat(uuid),
  public.emovie_moteur_demarrer(uuid, text, int, text, int),
  public.emovie_moteur_indice(uuid),
  public.emovie_moteur_repondre(uuid, text, jsonb),
  public.emovie_moteur_suivante(uuid),
  public.emovie_moteur_forcer(uuid)
  from public, anon;
grant execute on function public.emovie_moteur_etat(uuid),
  public.emovie_moteur_demarrer(uuid, text, int, text, int),
  public.emovie_moteur_indice(uuid),
  public.emovie_moteur_repondre(uuid, text, jsonb),
  public.emovie_moteur_suivante(uuid),
  public.emovie_moteur_forcer(uuid)
  to authenticated;
`;

const inserts = [];
for (let i = 0; i < banque.length; i += 40) {
  const lot = JSON.stringify(banque.slice(i, i + 40));
  if (lot.includes('$banque$')) throw new Error('collision dollar-quote');
  inserts.push(`insert into public.emovie_moteur_banque
  (id, code, moteur, entite, question, indices, choix, reponse, aliases,
   explication, source, type_reponse, donnees_publiques, reponse_json)
select x.id, x.code, x.moteur, x.entite, x.question, x.indices, x.choix,
       x.reponse, x.aliases, x.explication, x.source, x.type_reponse,
       x.donnees_publiques, x.reponse_json
from jsonb_to_recordset($banque$${lot}$banque$::jsonb) as x(
  id text, code text, moteur text, entite text, question text,
  indices jsonb, choix jsonb, reponse text, aliases jsonb,
  explication text, source jsonb, type_reponse text,
  donnees_publiques jsonb, reponse_json jsonb)
on conflict (id) do update set
  code = excluded.code, moteur = excluded.moteur, entite = excluded.entite,
  question = excluded.question, indices = excluded.indices, choix = excluded.choix,
  reponse = excluded.reponse, aliases = excluded.aliases,
  explication = excluded.explication, source = excluded.source,
  type_reponse = excluded.type_reponse,
  donnees_publiques = excluded.donnees_publiques,
  reponse_json = excluded.reponse_json;`);
}
writeFileSync(new URL('./supabase/moteurs.sql', import.meta.url),
  sql.replace('__BANQUE_INSERTS__', inserts.join('\n\n')));
const parMoteur = {};
for (const b of banque) parMoteur[b.moteur] = (parMoteur[b.moteur] || 0) + 1;
console.log('supabase/moteurs.sql :', banque.length, 'questions,',
  Math.round((sql.length + json.length) / 1024), 'Ko');
console.log('par moteur :', Object.entries(parMoteur).sort()
  .map(([m, n]) => m + '=' + n).join(' '));

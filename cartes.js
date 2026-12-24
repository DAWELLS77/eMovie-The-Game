'use strict';
/* eMovie : The Game — PROMPT 016 : cartes football, collection, raretés.
   Cartes générées depuis les entités réelles de la bibliothèque football
   (football.js) et les portraits/logos de la base visuelle (visuels.js,
   provenance étiquetée, usage fan assumé par Dawells, retrait sur demande).
   Notes et attributs = valeurs de JEU eMovie, jamais des statistiques
   officielles ; la rareté est une classification de collection, pas une
   mesure de la qualité réelle du joueur. Aucun argent réel, aucun pari,
   aucune récompense monétaire : packs gagnés par le jeu uniquement,
   probabilités affichées et réelles, objectifs directs sans aléatoire.
   Local réel hors ligne ; online = contrat Supabase ci-dessous. */
const EMOVIE_CARTES = (() => {
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const objet = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const tableau = v => Array.isArray(v) ? v : [];
  const nombre = (v, defaut = 0) => { const n = Number(v); return Number.isFinite(n) ? n : defaut; };
  const entier = (v, min, max, defaut) => Math.min(max, Math.max(min, Math.floor(nombre(v, defaut))));
  const chaine = (v, max = 120) => typeof v === 'string' ? v.slice(0, max) : '';
  const dateISO = v => { const d = new Date(v);
    return Number.isFinite(d.getTime()) ? d.toISOString() : null; };
  const couleurValide = v => typeof v === 'string'
    && /^#[0-9a-fA-F]{3,8}$/.test(v.trim()) ? v.trim() : null;
  const rngSain = rng => { const f = typeof rng === 'function' ? rng : Math.random;
    return () => { const x = nombre(f(), 0); return Math.min(0.999999, Math.max(0, x - Math.floor(x))); }; };

  const RARETES = {
    common:    { nom: 'Common',    ordre: 1, couleur: '#9CA3AF', cadre: 'simple',    points: 2,   icone: '⚪' },
    uncommon:  { nom: 'Uncommon',  ordre: 2, couleur: '#22C55E', cadre: 'vert',      points: 5,   icone: '🟢' },
    rare:      { nom: 'Rare',      ordre: 3, couleur: '#22D3EE', cadre: 'cyan',      points: 12,  icone: '🔵' },
    epic:      { nom: 'Epic',      ordre: 4, couleur: '#A855F7', cadre: 'violet',    points: 30,  icone: '🟣' },
    legendary: { nom: 'Legendary', ordre: 5, couleur: '#F59E0B', cadre: 'or',        points: 80,  icone: '🟠' },
    iconic:    { nom: 'Iconic',    ordre: 6, couleur: '#FF5A5F', cadre: 'corail-or', points: 200, icone: '🔴' },
  };
  const EDITIONS = {
    base: 'Base 2026/27', golden: 'Golden Edition', retro: 'Retro Edition',
    'world-class': 'World Class Edition', tots: 'Team of the Season',
    'hall-of-fame': 'Hall of Fame', 'rising-stars': 'Rising Stars',
    limited: 'Limited Collection',
  };
  const CATEGORIES = { joueur: 'Joueurs', historique: 'Historiques', club: 'Clubs', selection: 'Sélections' };
  const ATTRIBUTS = ['vitesse', 'tir', 'passe', 'dribble', 'defense', 'physique'];
  const LIB_ATTRIBUTS = { vitesse: 'VIT', tir: 'TIR', passe: 'PAS', dribble: 'DRI', defense: 'DÉF', physique: 'PHY',
    attaque: 'ATT', milieu: 'MIL', prestige: 'PRE', histoire: 'HIS' };
  const PROFILS_POSTE = {
    GB:  { vitesse: -18, tir: -30, passe: -6, dribble: -22, defense: 14, physique: 8 },
    DC:  { vitesse: -6, tir: -16, passe: -4, dribble: -12, defense: 16, physique: 14 },
    DG:  { vitesse: 8, tir: -12, passe: 2, dribble: 0, defense: 10, physique: 4 },
    DD:  { vitesse: 8, tir: -12, passe: 2, dribble: 0, defense: 10, physique: 4 },
    MDF: { vitesse: -4, tir: -8, passe: 6, dribble: -2, defense: 12, physique: 10 },
    MC:  { vitesse: 0, tir: -2, passe: 12, dribble: 6, defense: 2, physique: 0 },
    MG:  { vitesse: 8, tir: -2, passe: 8, dribble: 8, defense: -4, physique: -2 },
    MD:  { vitesse: 8, tir: -2, passe: 8, dribble: 8, defense: -4, physique: -2 },
    MO:  { vitesse: 4, tir: 6, passe: 12, dribble: 12, defense: -12, physique: -6 },
    AG:  { vitesse: 14, tir: 8, passe: 6, dribble: 14, defense: -16, physique: -4 },
    AD:  { vitesse: 14, tir: 8, passe: 6, dribble: 14, defense: -16, physique: -4 },
    BU:  { vitesse: 10, tir: 16, passe: -2, dribble: 8, defense: -18, physique: 6 },
  };
  const PACKS = {
    decouverte: { nom: 'Pack Découverte', icone: '🎁', cartes: 3, categories: ['joueur', 'club', 'selection'],
      probas: { common: 55, uncommon: 27, rare: 12, epic: 4.5, legendary: 1.2, iconic: 0.3 },
      restrictions: 'Gagné par le jeu uniquement, jamais acheté.' },
    classique: { nom: 'Pack Classique', icone: '📦', cartes: 5, categories: ['joueur', 'historique', 'club', 'selection'],
      probas: { common: 45, uncommon: 30, rare: 16, epic: 6.5, legendary: 2, iconic: 0.5 },
      restrictions: 'Gagné par le jeu uniquement, jamais acheté.' },
    premium: { nom: 'Pack Premium', icone: '💎', cartes: 5, categories: ['joueur', 'historique', 'club', 'selection'],
      probas: { common: 25, uncommon: 32, rare: 25, epic: 12, legendary: 4.5, iconic: 1.5 },
      restrictions: 'Récompense de compétition ou de niveau, jamais acheté.' },
    legende: { nom: 'Pack Légende', icone: '👑', cartes: 3, categories: ['historique', 'joueur'],
      probas: { common: 0, uncommon: 10, rare: 35, epic: 32, legendary: 17, iconic: 6 },
      restrictions: 'Récompense rare de titre ou d’album complété, jamais acheté.' },
  };
  const CONTRAT_ONLINE = { implemente: false, serveur: 'Supabase (2e projet gratuit, à brancher)',
    rpc: ['carte_pack_ouvrir', 'carte_objectif_reclamer', 'carte_echange_proposer',
      'carte_echange_confirmer', 'carte_collection_lire'],
    garanties: ['tirage des packs côté serveur, probabilités publiées et journalisées',
      'acquisitions validées par RPC security definer, jamais le navigateur',
      'identifiants de cartes non modifiables depuis le client',
      'échanges atomiques double confirmation, anti-double par verrou de ligne',
      'historique des transactions internes, propriétaire vérifié par RLS',
      'aucun marché, aucune vente, aucun argent réel'] };

  /* ---------- Génération du catalogue depuis les entités réelles ---------- */
  function rareteJoueur(j) {
    const r = hash(j.id) % 1000 + ([7, 9, 10].includes(j.numero) ? 25 : 0);
    if (r >= 992) return 'iconic'; if (r >= 962) return 'legendary';
    if (r >= 895) return 'epic'; if (r >= 755) return 'rare';
    if (r >= 515) return 'uncommon'; return 'common';
  }
  function noteJeu(id, rarete) {
    const base = { common: 62, uncommon: 68, rare: 74, epic: 80, legendary: 86, iconic: 90 }[rarete];
    return clamp(base + (hash(id + '|note') % 7) - 3, 55, 97);
  }
  function attributsJoueur(j, note) {
    const profil = PROFILS_POSTE[j.poste] || PROFILS_POSTE.MC, out = {};
    ATTRIBUTS.forEach(a => { out[a] = clamp(note + (profil[a] || 0) + (hash(j.id + '|' + a) % 9) - 4, 30, 99); });
    return out;
  }
  function carteJoueur(j, clubsParId, edition, rareteForcee) {
    const club = clubsParId[j.club] || null;
    const rarete = rareteForcee || rareteJoueur(j);
    const note = noteJeu(j.id + '|' + edition, rarete);
    return { id: 'carte-' + String(j.id).replace(/^joueur-/, '') + '-' + edition,
      nom: j.nom, entiteId: j.id, categorie: 'joueur', rarete, edition,
      description: (j.posteLabel || j.poste) + ' · ' + (club ? club.nom : 'club inconnu') + ' · ' + j.nationalite,
      nationalite: j.nationalite, poste: j.poste, posteLabel: j.posteLabel || j.poste,
      club: club ? club.nom : null, clubId: j.club, ligue: j.championnat,
      saison: '2026/27', age: j.age, numero: j.numero,
      note, attributs: attributsJoueur(j, note),
      infosVerifiees: 'Effectif 2026/27, snapshot 2026-09-12 (base iFutiball de Dawells).',
      illustration: { type: 'portrait-ou-repli', entiteNom: j.nom,
        provenance: 'Portrait FUTBIN via iFutiball si disponible, sinon repli dessiné ; usage fan assumé, retrait sur demande' },
      dateCreation: '2026-12-23', version: 1, statut: 'publiee' };
  }
  function genererCatalogue(FOOTBrut) {
    const FOOT = objet(FOOTBrut);
    const CLUBS = tableau(FOOT.CLUBS).filter(c => c && chaine(c.id, 80));
    const JOUEURS = tableau(FOOT.JOUEURS).filter(j => j && chaine(j.id, 80) && chaine(j.nom, 60));
    const LEGENDES = tableau(FOOT.LEGENDES).filter(l => l && chaine(l.id, 80) && chaine(l.nom, 60));
    const SELECTIONS = tableau(FOOT.SELECTIONS).filter(x => x && chaine(x.id, 80));
    if (!CLUBS.length && !JOUEURS.length) return [];
    const clubsParId = Object.fromEntries(CLUBS.map(c => [c.id, c]));
    const cartes = [];
    JOUEURS.forEach(j => cartes.push(carteJoueur(j, clubsParId, 'base')));
    /* Légendes : cartes historiques Hall of Fame + Retro */
    LEGENDES.forEach((l, i) => {
      const rarete = /Ballon d'Or|Coupe du monde/.test(l.palmares || '') && i % 2 === 0 ? 'iconic' : 'legendary';
      ['hall-of-fame', 'retro'].forEach(edition => {
        const note = noteJeu(l.id + '|' + edition, rarete);
        cartes.push({ id: 'carte-' + l.id + '-' + edition, nom: l.nom, entiteId: l.id,
          categorie: 'historique', rarete, edition,
          description: l.epoque + ' · ' + (l.clubsHistoriques || []).join(', '),
          nationalite: l.nationalite, poste: l.poste, posteLabel: l.poste,
          club: (l.clubsHistoriques || [])[0] || null, clubId: null, ligue: null,
          saison: l.epoque, age: null, numero: null, note,
          attributs: attributsJoueur(l, note),
          infosVerifiees: l.palmares || 'Fait établi, échantillon curé eMovie.',
          illustration: { type: 'repli', entiteNom: l.nom,
            provenance: 'Repli dessiné eMovie, aucune photo copiée' },
          dateCreation: '2026-12-23', version: 1, statut: 'publiee' });
      });
    });
    /* Clubs */
    CLUBS.forEach(c => {
      const titres = c.palmares ? (c.palmares.championnats || 0) + (c.palmares.ligueDesChampions || 0) * 3 : 0;
      const rarete = titres >= 60 ? 'legendary' : titres >= 30 ? 'epic' : titres >= 12 ? 'rare'
        : titres >= 4 ? 'uncommon' : 'common';
      const note = noteJeu(c.id, rarete);
      cartes.push({ id: 'carte-' + c.id + '-base', nom: c.nom, entiteId: c.id,
        categorie: 'club', rarete, edition: 'base',
        description: c.ville + ', ' + c.pays, nationalite: c.pays, poste: null, posteLabel: 'Club',
        club: c.nom, clubId: c.id, ligue: c.ligue, saison: '2026/27', age: null, numero: null,
        note, couleur: c.couleur,
        attributs: { attaque: clamp(note + (hash(c.id + '|a') % 9) - 4, 30, 99),
          milieu: clamp(note + (hash(c.id + '|m') % 9) - 4, 30, 99),
          defense: clamp(note + (hash(c.id + '|d') % 9) - 4, 30, 99),
          prestige: clamp(50 + titres, 30, 99) },
        infosVerifiees: c.palmares ? 'Palmarès vérifié 2026-12-21 : ' + c.palmares.championnats
          + ' championnats, ' + c.palmares.ligueDesChampions + ' Ligue des Champions.' : 'Palmarès non renseigné.',
        illustration: { type: 'logo-ou-repli', entiteNom: c.nom,
          provenance: 'Logo football-logos.cc via iFutiball ; usage fan assumé, retrait sur demande' },
        dateCreation: '2026-12-23', version: 1, statut: 'publiee' });
    });
    /* Sélections */
    SELECTIONS.forEach(s => {
      const r = hash(s.id) % 100;
      const rarete = r >= 92 ? 'epic' : r >= 70 ? 'rare' : r >= 40 ? 'uncommon' : 'common';
      const note = noteJeu(s.id, rarete);
      cartes.push({ id: 'carte-' + s.id + '-base', nom: s.nom, entiteId: s.id,
        categorie: 'selection', rarete, edition: 'base',
        description: s.confederation + ' · ' + s.federation, nationalite: s.nom,
        poste: null, posteLabel: 'Sélection', club: null, clubId: null, ligue: null,
        saison: '2026/27', age: null, numero: null, note,
        attributs: { attaque: clamp(note + (hash(s.id + '|a') % 9) - 4, 30, 99),
          milieu: clamp(note + (hash(s.id + '|m') % 9) - 4, 30, 99),
          defense: clamp(note + (hash(s.id + '|d') % 9) - 4, 30, 99),
          histoire: clamp(note + (hash(s.id + '|h') % 15) - 7, 30, 99) },
        infosVerifiees: 'Fédération ' + s.federation + ', confédération ' + s.confederation + '.',
        illustration: { type: 'repli', entiteNom: s.nom, provenance: 'Repli dessiné eMovie' },
        dateCreation: '2026-12-23', version: 1, statut: 'publiee' });
    });
    /* Éditions spéciales joueurs, sous-ensembles déterministes */
    const parHash = JOUEURS.slice().sort((a, b) => hash(a.id + '|special') - hash(b.id + '|special'));
    parHash.slice(0, 30).forEach(j => cartes.push(carteJoueur(j, clubsParId, 'golden', 'legendary')));
    parHash.slice(30, 60).forEach(j => cartes.push(carteJoueur(j, clubsParId, 'world-class', 'epic')));
    parHash.filter(j => j.age && j.age <= 21).slice(0, 30)
      .forEach(j => cartes.push(carteJoueur(j, clubsParId, 'rising-stars', 'rare')));
    const base = cartes.filter(c => c.categorie === 'joueur' && c.edition === 'base');
    ['GB', 'DG', 'DC', 'DC', 'DD', 'MDF', 'MC', 'MO', 'AG', 'BU', 'AD'].forEach((poste, i) => {
      const pool = base.filter(c => c.poste === poste).sort((a, b) => b.note - a.note);
      const choisie = pool[i === 3 ? 1 : 0]; if (!choisie) return;
      const j = JOUEURS.find(x => x.id === choisie.entiteId); if (!j) return;
      cartes.push(carteJoueur(j, clubsParId, 'tots', 'epic'));
    });
    CLUBS.slice().sort((a, b) => hash(a.id + '|limited') - hash(b.id + '|limited')).slice(0, 16)
      .forEach(c => { const orig = cartes.find(x => x.id === 'carte-' + c.id + '-base');
        cartes.push({ ...orig, id: 'carte-' + c.id + '-limited', edition: 'limited',
          rarete: RARETES[orig.rarete].ordre < 3 ? 'rare' : orig.rarete }); });
    return cartes;
  }
  const ALBUMS = [
    { id: 'legendes', nom: 'Légendes du football', icone: '👑', recompense: 'legende',
      description: 'Les cartes historiques Hall of Fame.', filtre: c => c.edition === 'hall-of-fame' },
    { id: 'ballon-or', nom: "Ballon d'Or", icone: '🏅', recompense: 'premium',
      description: 'Légendes au palmarès doré et Golden Edition.',
      filtre: c => c.edition === 'golden' || (c.categorie === 'historique' && /Ballon/.test(c.infosVerifiees)) },
    { id: 'selections', nom: 'Grandes équipes nationales', icone: '🌍', recompense: 'classique',
      description: 'Toutes les sélections de la bibliothèque.', filtre: c => c.categorie === 'selection' },
    { id: 'premier-league', nom: 'Premier League', icone: '🏴', recompense: 'premium',
      description: 'Clubs anglais et leurs joueurs Rare ou mieux.',
      filtre: c => c.ligue === 'ligue-english' && c.edition === 'base'
        && (c.categorie === 'club' || ['rare', 'epic', 'legendary', 'iconic'].includes(c.rarete)) },
    { id: 'ldc', nom: 'Ligue des Champions', icone: '⭐', recompense: 'premium',
      description: 'Clubs déjà sacrés en Ligue des Champions et leurs joueurs Epic ou mieux.',
      filtre: (c, ctx) => c.edition === 'base' && ctx.clubsLdc.has(c.clubId)
        && (c.categorie === 'club' || ['epic', 'legendary', 'iconic'].includes(c.rarete)) },
    { id: 'generations', nom: 'Grandes générations', icone: '🕰️', recompense: 'classique',
      description: 'Retro Edition et Hall of Fame réunis.',
      filtre: c => ['retro', 'hall-of-fame'].includes(c.edition) },
    { id: 'gardiens', nom: 'Gardiens légendaires', icone: '🧤', recompense: 'classique',
      description: 'Gardiens Uncommon ou mieux de la base 2026/27.',
      filtre: c => c.poste === 'GB' && c.edition === 'base'
        && ['uncommon', 'rare', 'epic', 'legendary', 'iconic'].includes(c.rarete) },
    { id: 'attaquants', nom: 'Grands attaquants', icone: '🎯', recompense: 'classique',
      description: 'Buteurs et ailiers Rare ou mieux de la base 2026/27.',
      filtre: c => ['BU', 'AG', 'AD'].includes(c.poste) && c.edition === 'base'
        && ['rare', 'epic', 'legendary', 'iconic'].includes(c.rarete) },
    { id: 'annees-2000', nom: 'Football des années 2000', icone: '📼', recompense: 'premium',
      description: 'Légendes dont l’époque couvre les années 2000, Retro Edition.',
      filtre: c => c.edition === 'retro' && /19[89]\d|200\d|201\d/.test(c.saison || '') },
  ];
  function cartesAlbum(album, catalogue, FOOT) {
    if (!album || typeof album.filtre !== 'function') return [];
    const clubsLdc = new Set(tableau(objet(FOOT).CLUBS)
      .filter(c => c && c.palmares && nombre(c.palmares.ligueDesChampions) > 0)
      .map(c => c.id));
    return tableau(catalogue).filter(c => c && typeof c === 'object'
      && album.filtre(c, { clubsLdc }));
  }
  function validerCatalogue(catalogue) {
    const vus = new Set(), erreurs = [];
    tableau(catalogue).forEach(c => {
      if (!c || typeof c !== 'object') { erreurs.push('carte invalide'); return; }
      if (vus.has(c.id)) erreurs.push('doublon ' + c.id); vus.add(c.id);
      if (!RARETES[c.rarete]) erreurs.push('rareté inconnue ' + c.id);
      if (!EDITIONS[c.edition]) erreurs.push('édition inconnue ' + c.id);
      if (!CATEGORIES[c.categorie]) erreurs.push('catégorie inconnue ' + c.id);
      if (!c.entiteId || !c.nom || !c.illustration || !c.illustration.provenance)
        erreurs.push('fiche incomplète ' + c.id);
      if (!(c.note >= 30 && c.note <= 99)) erreurs.push('note hors bornes ' + c.id);
    });
    return erreurs;
  }

  /* ---------- État collection ---------- */
  function etatInitial() {
    return { version: 1, collection: {}, points: 0, packs: [], historique: [],
      echanges: [], favoris: [], preferee: null, vitrine: [], objectifsReclames: [],
      albumsReclames: [], jalons: [], seq: 0,
      admin: { cartesPerso: [], retirees: [], probas: null, echangesActifs: true, journal: [] },
      statsObtention: {} };
  }
  function etatSain(etat) {
    if (!etat || typeof etat !== 'object') return etatInitial();
    if (!etat.collection || typeof etat.collection !== 'object' || Array.isArray(etat.collection))
      etat.collection = {};
    ['packs','historique','echanges','favoris','vitrine','objectifsReclames',
     'albumsReclames','jalons'].forEach(k => { if (!Array.isArray(etat[k])) etat[k] = []; });
    etat.admin = objet(etat.admin);
    if (!Array.isArray(etat.admin.cartesPerso)) etat.admin.cartesPerso = [];
    if (!Array.isArray(etat.admin.retirees)) etat.admin.retirees = [];
    if (!Array.isArray(etat.admin.journal)) etat.admin.journal = [];
    etat.statsObtention = objet(etat.statsObtention);
    etat.points = Math.max(0, nombre(etat.points));
    etat.seq = entier(etat.seq, 0, 1000000000, 0);
    return etat;
  }
  const publiees = (etatBrut, catalogue) => { const etat = etatSain(etatBrut);
    return tableau(catalogue).filter(c => c && typeof c === 'object')
      .concat(etat.admin.cartesPerso.filter(c => c && c.statut === 'publiee'))
      .filter(c => !etat.admin.retirees.includes(c.id)); };
  const parId = (etat, catalogue, id) => publiees(etat, catalogue).find(c => c.id === id)
    || tableau(catalogue).find(c => c && c.id === id) || null;
  function journaliser(etatBrut, type, texte) {
    const etat = etatSain(etatBrut);
    etat.historique.unshift({ date: new Date().toISOString(),
      type: chaine(type, 40), texte: chaine(texte, 300) });
    etat.historique = etat.historique.slice(0, 200);
  }
  function ajouterCarte(etatBrut, carte, source) {
    const etat = etatSain(etatBrut);
    if (!carte || !chaine(carte.id, 140)) return null;
    const rarete = RARETES[carte.rarete] ? carte.rarete : 'common';
    const avant = objet(etat.collection[carte.id]);
    const e = { ...avant, n: entier(avant.n, 0, 1000000, 0),
      obtenuLe: dateISO(avant.obtenuLe) || new Date().toISOString(),
      source: chaine(source, 80) };
    e.n += 1; e.dernierLe = new Date().toISOString();
    etat.collection[carte.id] = e;
    etat.statsObtention[rarete] = entier(etat.statsObtention[rarete], 0, 1000000, 0) + 1;
    journaliser(etat, 'acquisition', RARETES[rarete].icone + ' ' + chaine(carte.nom, 60)
      + ' (' + (EDITIONS[carte.edition] || carte.edition || 'base') + ') via '
      + chaine(source, 80) + (e.n > 1 ? ' · doublon ×' + e.n : ''));
    return e;
  }
  function probasPack(etatBrut, type) {
    const etat = etatSain(etatBrut);
    const base = (PACKS[type] || PACKS.classique).probas;
    const perso = objet(etat.admin.probas)[type];
    return validerProbas(perso) ? perso : base;
  }
  function validerProbas(probasBrut) {
    const probas = objet(probasBrut);
    if (!Object.keys(probas).length) return false;
    const valeurs = Object.keys(RARETES).map(r => nombre(probas[r], NaN));
    if (valeurs.some(v => !Number.isFinite(v) || v < 0 || v > 100)) return false;
    if (Object.keys(probas).some(k => !RARETES[k])) return false;
    return Math.abs(valeurs.reduce((a, v) => a + v, 0) - 100) < 0.01;
  }
  function obtenirPack(etatBrut, type, source) {
    const etat = etatSain(etatBrut);
    if (!PACKS[type]) return { ok: false, raison: 'Pack inconnu' };
    const pack = { id: 'pack-' + Date.now() + '-' + (++etat.seq), type,
      source: chaine(source, 80) || 'récompense', recuLe: new Date().toISOString() };
    etat.packs.push(pack);
    journaliser(etat, 'pack', PACKS[type].icone + ' ' + PACKS[type].nom + ' reçu (' + pack.source + ')');
    return { ok: true, pack };
  }
  function tirerRarete(probasBrut, rngBrut) {
    const probas = objet(probasBrut), rng = rngSain(rngBrut);
    let x = rng() * 100;
    for (const r of Object.keys(RARETES)) { x -= Math.max(0, nombre(probas[r])); if (x < 0) return r; }
    return 'common';
  }
  function ouvrirPack(etatBrut, catalogue, packId, rngBrut) {
    const etat = etatSain(etatBrut), rng = rngSain(rngBrut);
    const i = etat.packs.findIndex(p => p.id === packId);
    if (i < 0) return { ok: false, raison: 'Pack introuvable ou déjà ouvert' };
    const pack = etat.packs[i];
    if (!PACKS[pack.type]) pack.type = 'classique';
    const def = PACKS[pack.type], probas = probasPack(etat, pack.type);
    const pool = publiees(etat, catalogue).filter(c => def.categories.includes(c.categorie));
    if (!pool.length) return { ok: false, raison: 'Aucune carte disponible' };
    etat.packs.splice(i, 1);
    const obtenues = [];
    for (let n = 0; n < def.cartes; n++) {
      const rarete = tirerRarete(probas, rng);
      let candidates = pool.filter(c => c.rarete === rarete);
      if (!candidates.length) candidates = pool;
      const carte = candidates[Math.floor(rng() * candidates.length)];
      ajouterCarte(etat, carte, def.nom);
      obtenues.push(carte);
    }
    return { ok: true, pack, cartes: obtenues };
  }
  /* Objectifs directs : carte précise, zéro aléatoire */
  const OBJECTIFS = [
    { id: 'bienvenue', nom: 'Première carte', condition: 'Ouvrir la collection', test: () => true,
      recompense: { type: 'carte', rarete: 'uncommon', categorie: 'joueur' } },
    { id: 'collectionneur-10', nom: 'Collectionneur', condition: 'Posséder 10 cartes uniques',
      test: s => s.uniques >= 10, recompense: { type: 'pack', pack: 'classique' } },
    { id: 'collectionneur-50', nom: 'Grand collectionneur', condition: 'Posséder 50 cartes uniques',
      test: s => s.uniques >= 50, recompense: { type: 'pack', pack: 'premium' } },
    { id: 'premier-epic', nom: 'Premier Epic', condition: 'Posséder une carte Epic ou mieux',
      test: s => s.meilleureRarete >= 4, recompense: { type: 'carte', rarete: 'rare', categorie: 'club' } },
    { id: 'album-entame', nom: 'Album entamé', condition: 'Compléter 25 % d’un album',
      test: s => s.meilleurAlbum >= 25, recompense: { type: 'pack', pack: 'classique' } },
    { id: 'points-100', nom: '100 points de collection', condition: 'Convertir des doublons pour 100 points',
      test: s => s.points >= 100, recompense: { type: 'carte', rarete: 'epic', categorie: 'joueur' } },
  ];
  function statsCollection(etatBrut, catalogue, FOOT) {
    const etat = etatSain(etatBrut);
    const ids = Object.keys(etat.collection).filter(id => entier(objet(etat.collection[id]).n,0,1000000,0) > 0);
    const total = ids.reduce((a, id) => a + entier(objet(etat.collection[id]).n,0,1000000,0), 0);
    const doublons = ids.reduce((a, id) => a + Math.max(0, entier(objet(etat.collection[id]).n,0,1000000,0) - 1), 0);
    let meilleure = null;
    ids.forEach(id => { const c = parId(etat, catalogue, id);
      if (c && (!meilleure || RARETES[c.rarete].ordre > RARETES[meilleure.rarete].ordre)) meilleure = c; });
    const albums = ALBUMS.map(a => { const liste = cartesAlbum(a, publiees(etat, catalogue), FOOT);
      const obtenues = liste.filter(c => entier(objet(etat.collection[c.id]).n,0,1000000,0) > 0).length;
      return { album: a, obtenues, total: liste.length,
        pct: liste.length ? Math.round(100 * obtenues / liste.length) : 0,
        complet: liste.length > 0 && obtenues === liste.length }; });
    return { uniques: ids.length, total, doublons, points: etat.points,
      catalogue: publiees(etat, catalogue).length,
      pct: publiees(etat, catalogue).length
        ? Math.round(1000 * ids.length / publiees(etat, catalogue).length) / 10 : 0,
      meilleureRarete: meilleure ? RARETES[meilleure.rarete].ordre : 0, plusRare: meilleure,
      albums, albumsCompletes: albums.filter(a => a.complet).length,
      meilleurAlbum: Math.max(0, ...albums.map(a => a.pct)) };
  }
  function reclamerObjectif(etatBrut, catalogue, objectifId) {
    const etat = etatSain(etatBrut);
    const o = OBJECTIFS.find(x => x.id === objectifId);
    if (!o) return { ok: false, raison: 'Objectif inconnu' };
    if (etat.objectifsReclames.includes(objectifId)) return { ok: false, raison: 'Déjà réclamé' };
    if (!o.test(statsCollection(etat, catalogue))) return { ok: false, raison: 'Condition non remplie : ' + o.condition };
    etat.objectifsReclames.push(objectifId);
    if (o.recompense.type === 'pack') {
      const r = obtenirPack(etat, o.recompense.pack, 'objectif ' + o.nom);
      return { ok: true, objectif: o, pack: r.pack };
    }
    const candidates = publiees(etat, catalogue)
      .filter(c => c.rarete === o.recompense.rarete && c.categorie === o.recompense.categorie)
      .sort((a, b) => hash(a.id) - hash(b.id));
    const carte = candidates.find(c => !etat.collection[c.id]) || candidates[0];
    if (!carte) return { ok: false, raison: 'Aucune carte pour cet objectif' };
    ajouterCarte(etat, carte, 'objectif direct ' + o.nom);
    return { ok: true, objectif: o, carte };
  }
  function reclamerAlbum(etatBrut, catalogue, FOOT, albumId) {
    const etat = etatSain(etatBrut);
    const a = ALBUMS.find(x => x.id === albumId);
    if (!a) return { ok: false, raison: 'Album inconnu' };
    if (etat.albumsReclames.includes(albumId)) return { ok: false, raison: 'Récompense déjà réclamée' };
    const st = statsCollection(etat, catalogue, FOOT).albums.find(x => x.album.id === albumId);
    if (!st || !st.complet) return { ok: false, raison: 'Album incomplet : ' + (st ? st.obtenues + '/' + st.total : '0') };
    etat.albumsReclames.push(albumId);
    const r = obtenirPack(etat, a.recompense, 'album ' + a.nom + ' complété');
    return { ok: true, album: a, pack: r.pack };
  }
  /* Jalons progression / compétitions : packs gagnés, une seule fois chacun */
  const JALONS = [
    ['parties-1', 'Première partie jouée', 'decouverte', c => c.parties >= 1],
    ['parties-10', '10 parties jouées', 'classique', c => c.parties >= 10],
    ['parties-25', '25 parties jouées', 'premium', c => c.parties >= 25],
    ['victoires-1', 'Première victoire', 'decouverte', c => c.victoires >= 1],
    ['victoires-5', '5 victoires', 'classique', c => c.victoires >= 5],
    ['niveau-2', 'Niveau 2 atteint', 'classique', c => c.niveau >= 2],
    ['niveau-5', 'Niveau 5 atteint', 'premium', c => c.niveau >= 5],
    ['niveau-10', 'Niveau 10 atteint', 'legende', c => c.niveau >= 10],
    ['missions-1', 'Première mission accomplie', 'decouverte', c => c.missions >= 1],
    ['missions-5', '5 missions accomplies', 'classique', c => c.missions >= 5],
    ['badges-3', '3 badges débloqués', 'classique', c => c.badges >= 3],
    ['titre-competition', 'Titre de compétition remporté', 'legende', c => c.titres >= 1],
  ];
  function synchroniserRecompenses(etatBrut, contexte) {
    const etat = etatSain(etatBrut);
    const brut = objet(contexte);
    const c = { parties: entier(brut.parties, 0, 1000000, 0),
      victoires: entier(brut.victoires, 0, 1000000, 0),
      niveau: entier(brut.niveau, 1, 999, 1),
      missions: entier(brut.missions, 0, 1000000, 0),
      badges: entier(brut.badges, 0, 1000000, 0),
      titres: entier(brut.titres, 0, 1000000, 0) };
    const nouveaux = [];
    JALONS.forEach(([id, nom, pack, test]) => {
      if (!etat.jalons.includes(id) && test(c)) {
        etat.jalons.push(id);
        nouveaux.push(obtenirPack(etat, pack, nom).pack);
      }
    });
    return nouveaux;
  }
  /* Doublons : jamais de suppression sans confirmation explicite */
  function convertirDoublons(etatBrut, catalogue, carteId, nombreBrut, confirme) {
    const etat = etatSain(etatBrut);
    const carte = parId(etat, catalogue, carteId);
    const e = objet(etat.collection[carteId]);
    e.n = entier(e.n, 0, 1000000, 0);
    if (!carte || !e) return { ok: false, raison: 'Carte non possédée' };
    if (!confirme) return { ok: false, raison: 'Confirmation requise avant conversion' };
    const dispo = e.n - 1;
    const nb = clamp(Math.floor(nombre(nombreBrut)) || 0, 0, dispo);
    if (nb <= 0) return { ok: false, raison: 'Aucun doublon convertible, le premier exemplaire est toujours conservé' };
    e.n -= nb;
    const points = nb * (RARETES[carte.rarete] || RARETES.common).points;
    etat.points += points;
    journaliser(etat, 'conversion', nb + ' doublon(s) de ' + carte.nom + ' converti(s) en ' + points + ' points');
    return { ok: true, points, restants: e.n };
  }
  /* Échanges locaux : double confirmation, anti-double, désactivable */
  function proposerEchange(etatBrut, catalogue, optsBrut) {
    const etat = etatSain(etatBrut), opts = objet(optsBrut);
    if (!etat.admin.echangesActifs) return { ok: false, raison: 'Échanges désactivés par l’administration' };
    const donne = [...new Set(tableau(opts.donne).filter(x => chaine(x,140)))],
      recoit = [...new Set(tableau(opts.recoit).filter(x => chaine(x,140)))];
    if (!donne.length || !recoit.length) return { ok: false, raison: 'Sélectionne au moins une carte de chaque côté' };
    for (const id of donne) {
      if (entier(objet(etat.collection[id]).n,0,1000000,0) < 2)
        return { ok: false, raison: 'Tu ne peux échanger que tes doublons, ton premier exemplaire reste à toi' };
    }
    for (const id of donne.concat(recoit)) if (!parId(etat, catalogue, id))
      return { ok: false, raison: 'Carte inconnue dans l’échange' };
    const valeur = ids => ids.reduce((a, id) => a + (RARETES[parId(etat, catalogue, id).rarete] || RARETES.common).points, 0);
    const suspect = valeur(donne) > valeur(recoit) * 4 || valeur(recoit) > valeur(donne) * 4;
    const ech = { id: 'echange-' + Date.now() + '-' + (++etat.seq),
      de: chaine(opts.de,20).trim() || 'Moi', a: chaine(opts.a,20).trim() || 'Ami', donne, recoit,
      statut: 'propose', confirmeDe: false, confirmeA: false, suspect,
      date: new Date().toISOString() };
    etat.echanges.unshift(ech);
    journaliser(etat, 'echange', 'Proposition d’échange avec ' + ech.a + (suspect ? ' (déséquilibré, à vérifier)' : ''));
    return { ok: true, echange: ech };
  }
  function confirmerEchange(etatBrut, catalogue, echangeId, qui) {
    const etat = etatSain(etatBrut);
    const ech = etat.echanges.find(x => x && x.id === echangeId);
    if (!ech) return { ok: false, raison: 'Échange introuvable' };
    if (ech.statut !== 'propose') return { ok: false, raison: 'Échange déjà ' + ech.statut };
    if (qui === 'de') ech.confirmeDe = true; else if (qui === 'a') ech.confirmeA = true;
    else return { ok: false, raison: 'Participant inconnu' };
    if (!(ech.confirmeDe && ech.confirmeA)) return { ok: true, echange: ech, enAttente: true };
    ech.donne = tableau(ech.donne); ech.recoit = tableau(ech.recoit);
    for (const id of ech.donne) {
      if (entier(objet(etat.collection[id]).n,0,1000000,0) < 2) {
        ech.statut = 'annule';
        return { ok: false, raison: 'Doublon plus disponible, échange annulé sans perte' };
      }
    }
    ech.donne.forEach(id => { etat.collection[id].n = entier(etat.collection[id].n,0,1000000,0) - 1; });
    ech.recoit.forEach(id => ajouterCarte(etat, parId(etat, catalogue, id), 'échange avec ' + ech.a));
    ech.statut = 'execute'; ech.executeLe = new Date().toISOString();
    journaliser(etat, 'echange', 'Échange exécuté avec ' + ech.a + ' : '
      + ech.donne.length + ' carte(s) contre ' + ech.recoit.length);
    return { ok: true, echange: ech, execute: true };
  }
  function annulerEchange(etatBrut, echangeId) {
    const etat = etatSain(etatBrut);
    const ech = etat.echanges.find(x => x && x.id === echangeId);
    if (!ech || ech.statut !== 'propose') return { ok: false, raison: 'Échange non annulable' };
    ech.statut = 'annule';
    journaliser(etat, 'echange', 'Échange avec ' + ech.a + ' annulé avant validation');
    return { ok: true, echange: ech };
  }
  /* Profil collectionneur */
  function profilCollection(etatBrut, catalogue, FOOT) {
    const etat = etatSain(etatBrut);
    const st = statsCollection(etat, catalogue, FOOT);
    return { ...st, preferee: etat.preferee ? parId(etat, catalogue, etat.preferee) : null,
      favoris: etat.favoris.map(id => parId(etat, catalogue, id)).filter(Boolean),
      vitrine: etat.vitrine.map(id => parId(etat, catalogue, id)).filter(Boolean),
      albumsFavoris: st.albums.filter(a => a.pct > 0).sort((a, b) => b.pct - a.pct).slice(0, 3),
      historique: etat.historique.slice(0, 20) };
  }
  function definirPreferee(etatBrut, catalogue, carteId) {
    const etat = etatSain(etatBrut);
    if (!etat.collection[carteId]) return { ok: false, raison: 'Carte non possédée' };
    etat.preferee = carteId; return { ok: true };
  }
  function basculerFavori(etatBrut, carteId) {
    const etat = etatSain(etatBrut);
    const i = etat.favoris.indexOf(carteId);
    if (i >= 0) etat.favoris.splice(i, 1); else etat.favoris.push(carteId);
    return { ok: true, favori: i < 0 };
  }
  function basculerVitrine(etatBrut, carteId) {
    const etat = etatSain(etatBrut);
    const i = etat.vitrine.indexOf(carteId);
    if (i >= 0) { etat.vitrine.splice(i, 1); return { ok: true, vitrine: false }; }
    if (!etat.collection[carteId]) return { ok: false, raison: 'Carte non possédée' };
    if (etat.vitrine.length >= 6) return { ok: false, raison: 'Vitrine pleine, 6 cartes maximum' };
    etat.vitrine.push(carteId); return { ok: true, vitrine: true };
  }
  /* Mini-jeux cartes, modes équilibrés : même pool pour tous */
  function poolEquilibre(etat, catalogue, taille, rngBrut) {
    const rng = rngSain(rngBrut);
    const pool = publiees(etat, catalogue).filter(c => c.categorie === 'joueur' && c.edition === 'base');
    const melange = pool.slice();
    for (let i = melange.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1)); [melange[i], melange[j]] = [melange[j], melange[i]];
    }
    return melange.slice(0, entier(taille, 0, 500, 22));
  }
  function genererDefiCarte(etat, catalogue, type, rngBrut) {
    const rng = rngSain(rngBrut);
    const pool = poolEquilibre(etat, catalogue, 40, rng);
    if (pool.length < 2) return { ok: false, raison: 'Pas assez de cartes disponibles' };
    const pioche = n => pool.slice(0, n);
    if (type === 'identifier' || type === 'masquee') {
      const cible = pool[0];
      const choix = pioche(4).sort(() => rng() - 0.5);
      return { type, carte: cible, choix, reponse: cible.id, equilibre: true,
        consigne: type === 'masquee' ? 'Devine la carte partiellement masquée'
          : 'Identifie le joueur à partir de sa carte' };
    }
    if (type === 'comparer' || type === 'duel') {
      const [a, b] = pioche(2);
      const attribut = ATTRIBUTS[Math.floor(rng() * ATTRIBUTS.length)];
      return { type, cartes: [a, b], attribut, equilibre: true,
        reponse: a.attributs[attribut] === b.attributs[attribut] ? 'egalite'
          : (a.attributs[attribut] > b.attributs[attribut] ? a.id : b.id),
        consigne: 'Qui a le meilleur ' + attribut + ' (note de jeu) ?' };
    }
    if (type === 'draft' || type === 'construire' || type === 'composition') {
      const main = poolEquilibre(etat, catalogue, 22, rng);
      return { type, pool: main, equilibre: true,
        contrainte: type === 'composition' ? '1 gardien, 4 défenseurs, 3 milieux, 3 attaquants' : null,
        consigne: type === 'draft' ? 'Draft équilibré : chacun pioche dans le même pool de 22 cartes'
          : 'Construis ton équipe depuis le pool commun, aucune carte possédée requise' };
    }
    return { ok: false, raison: 'Type de défi inconnu' };
  }
  function verifierComposition(cartesBrut) {
    const cartes = tableau(cartesBrut).filter(c => c && typeof c === 'object');
    const lignes = { GB: 0, DEF: 0, MIL: 0, ATT: 0 };
    cartes.forEach(c => {
      if (c.poste === 'GB') lignes.GB++;
      else if (['DG', 'DC', 'DD'].includes(c.poste)) lignes.DEF++;
      else if (['MDF', 'MC', 'MG', 'MD', 'MO'].includes(c.poste)) lignes.MIL++;
      else if (['AG', 'AD', 'BU'].includes(c.poste)) lignes.ATT++;
    });
    const ok = cartes.length === 11 && lignes.GB === 1 && lignes.DEF === 4
      && lignes.MIL === 3 && lignes.ATT === 3;
    return { ok, lignes, raison: ok ? 'Composition 4-3-3 valide'
      : 'Il faut 11 cartes : 1 gardien, 4 défenseurs, 3 milieux, 3 attaquants' };
  }
  /* Administration locale tracée */
  function adminJournal(etatBrut, texte, par) {
    const etat = etatSain(etatBrut);
    etat.admin.journal.unshift({ date: new Date().toISOString(),
      texte: chaine(texte, 300), par: chaine(par, 40) || 'admin local' });
    etat.admin.journal = etat.admin.journal.slice(0, 100);
  }
  const admin = {
    creerCarte(etatBrut, optsBrut) {
      const etat = etatSain(etatBrut), opts = objet(optsBrut);
      if (!opts.nom || !RARETES[opts.rarete] || !EDITIONS[opts.edition] || !CATEGORIES[opts.categorie])
        return { ok: false, raison: 'Nom, rareté, édition et catégorie valides requis' };
      const carte = { id: 'carte-perso-' + Date.now() + '-' + (++etat.seq),
        nom: String(opts.nom).slice(0, 40), entiteId: opts.entiteId || 'perso',
        categorie: opts.categorie, rarete: opts.rarete, edition: opts.edition,
        description: String(opts.description || '').slice(0, 160),
        nationalite: opts.nationalite || null, poste: opts.poste || null,
        posteLabel: opts.poste || 'Personnalisée', club: opts.club || null, clubId: null,
        ligue: null, saison: opts.saison || 'édition spéciale', age: null, numero: null,
        note: clamp(Number(opts.note) || 70, 30, 99),
        attributs: Object.fromEntries(ATTRIBUTS.map(a => [a, clamp(Number((opts.attributs || {})[a]) || 70, 30, 99)])),
        infosVerifiees: String(opts.infosVerifiees || 'Carte personnalisée locale, à vérifier.').slice(0, 200),
        illustration: { type: 'repli', entiteNom: String(opts.nom),
          provenance: opts.provenance || 'Repli dessiné eMovie, image à associer par l’admin' },
        dateCreation: new Date().toISOString().slice(0, 10), version: 1,
        statut: opts.publier ? 'publiee' : 'brouillon' };
      etat.admin.cartesPerso.push(carte);
      adminJournal(etat, 'Carte créée : ' + carte.nom + ' (' + carte.statut + ')');
      return { ok: true, carte };
    },
    modifierCarte(etatBrut, carteId, champsBrut) {
      const etat = etatSain(etatBrut), champs = objet(champsBrut);
      const c = etat.admin.cartesPerso.find(x => x.id === carteId);
      if (!c) return { ok: false, raison: 'Seules les cartes personnalisées sont modifiables localement' };
      if (chaine(champs.nom, 40).trim()) c.nom = chaine(champs.nom, 40).trim();
      if (champs.description !== undefined) c.description = chaine(champs.description, 160);
      if (RARETES[champs.rarete]) c.rarete = champs.rarete;
      if (EDITIONS[champs.edition]) c.edition = champs.edition;
      if (champs.note !== undefined) c.note = clamp(nombre(champs.note, c.note), 30, 99);
      if (champs.infosVerifiees !== undefined)
        c.infosVerifiees = chaine(champs.infosVerifiees, 200);
      c.illustration = objet(c.illustration);
      if (chaine(champs.provenance, 200)) c.illustration.provenance = chaine(champs.provenance, 200);
      c.version = entier(c.version, 1, 1000000, 1) + 1;
      adminJournal(etat, 'Carte modifiée : ' + c.nom + ' v' + c.version);
      return { ok: true, carte: c };
    },
    publierRetirer(etatBrut, carteId, publier) {
      const etat = etatSain(etatBrut);
      const perso = etat.admin.cartesPerso.find(x => x && x.id === carteId);
      if (perso) perso.statut = publier ? 'publiee' : 'retiree';
      else if (publier) etat.admin.retirees = etat.admin.retirees.filter(id => id !== carteId);
      else if (!etat.admin.retirees.includes(carteId)) etat.admin.retirees.push(carteId);
      adminJournal(etat, (publier ? 'Carte publiée : ' : 'Carte retirée : ') + carteId);
      return { ok: true };
    },
    definirProbas(etatBrut, type, probas) {
      const etat = etatSain(etatBrut);
      if (!PACKS[type]) return { ok: false, raison: 'Pack inconnu' };
      if (!validerProbas(probas)) return { ok: false, raison: 'Les probabilités doivent totaliser exactement 100 %' };
      etat.admin.probas = etat.admin.probas || {};
      etat.admin.probas[type] = Object.fromEntries(Object.keys(RARETES).map(r => [r, Number(probas[r]) || 0]));
      adminJournal(etat, 'Probabilités du ' + PACKS[type].nom + ' mises à jour');
      return { ok: true };
    },
    basculerEchanges(etatBrut, actifs) {
      const etat = etatSain(etatBrut);
      etat.admin.echangesActifs = !!actifs;
      adminJournal(etat, 'Échanges ' + (actifs ? 'activés' : 'désactivés'));
      return { ok: true };
    },
    stats(etatBrut) {
      const etat = etatSain(etatBrut); return { obtentionParRarete: etat.statsObtention,
      packsEnAttente: etat.packs.length, echanges: etat.echanges.length,
      echangesSuspects: etat.echanges.filter(e => e.suspect).length }; },
  };
  function reparerCartePerso(brut, i) {
    const c = objet(brut);
    const attributs = {};
    Object.entries(objet(c.attributs)).slice(0, 20).forEach(([k, v]) => {
      if (chaine(k, 30)) attributs[chaine(k, 30)] = clamp(nombre(v, 70), 30, 99); });
    return { ...c, id: chaine(c.id, 140) || 'carte-perso-restaure-' + i,
      nom: chaine(c.nom, 40) || 'Carte personnalisée',
      entiteId: chaine(c.entiteId, 80) || 'perso',
      categorie: CATEGORIES[c.categorie] ? c.categorie : 'joueur',
      rarete: RARETES[c.rarete] ? c.rarete : 'common',
      edition: EDITIONS[c.edition] ? c.edition : 'base',
      description: chaine(c.description, 160),
      nationalite: chaine(c.nationalite, 60) || null,
      poste: chaine(c.poste, 20) || null,
      posteLabel: chaine(c.posteLabel, 40) || chaine(c.poste, 20) || 'Personnalisée',
      club: chaine(c.club, 60) || null, clubId: chaine(c.clubId, 80) || null,
      ligue: chaine(c.ligue, 80) || null, saison: chaine(c.saison, 40),
      age: c.age == null ? null : entier(c.age, 0, 120, 0),
      numero: c.numero == null ? null : entier(c.numero, 0, 999, 0),
      note: clamp(nombre(c.note, 70), 30, 99), attributs,
      couleur: couleurValide(c.couleur),
      infosVerifiees: chaine(c.infosVerifiees, 200),
      illustration: { type: chaine(objet(c.illustration).type, 40) || 'repli',
        entiteNom: chaine(objet(c.illustration).entiteNom, 60) || chaine(c.nom, 40),
        provenance: chaine(objet(c.illustration).provenance, 200)
          || 'Repli dessiné eMovie' },
      dateCreation: chaine(c.dateCreation, 30),
      version: entier(c.version, 1, 1000000, 1),
      statut: ['publiee','brouillon','retiree'].includes(c.statut) ? c.statut : 'brouillon' };
  }
  function reparerEtat(brut) {
    const e = objet(brut), base = etatInitial();
    const collection = {};
    Object.entries(objet(e.collection)).slice(0, 5000).forEach(([id, c]) => {
      const n = entier(objet(c).n, 0, 1000000, 0);
      if (!chaine(id, 140) || n < 1) return;
      collection[chaine(id, 140)] = { n,
        obtenuLe: dateISO(objet(c).obtenuLe), dernierLe: dateISO(objet(c).dernierLe),
        source: chaine(objet(c).source, 80) };
    });
    const adminBrut = objet(e.admin);
    const probas = {};
    Object.entries(objet(adminBrut.probas)).forEach(([type, p]) => {
      if (PACKS[type] && validerProbas(p)) probas[type] = p; });
    const ids = (v, max) => [...new Set(tableau(v)
      .filter(x => chaine(x, 140)).map(x => chaine(x, 140)))].slice(0, max);
    return { ...base, ...e, version: 1, collection,
      points: Math.max(0, nombre(e.points)),
      packs: tableau(e.packs).filter(p => p && typeof p === 'object')
        .map((p, i) => ({ id: chaine(p.id, 140) || 'pack-restaure-' + i,
          type: PACKS[p.type] ? p.type : 'classique',
          source: chaine(p.source, 80) || 'récompense',
          recuLe: dateISO(p.recuLe || p.date) })).slice(0, 500),
      historique: tableau(e.historique).filter(h => h && typeof h === 'object')
        .map(h => ({ date: dateISO(h.date) || new Date(0).toISOString(),
          type: chaine(h.type, 40), texte: chaine(h.texte, 300) })).slice(0, 200),
      echanges: tableau(e.echanges).filter(x => x && typeof x === 'object')
        .map((x, i) => ({ id: chaine(x.id, 140) || 'echange-restaure-' + i,
          de: chaine(x.de, 20), a: chaine(x.a, 20),
          donne: ids(x.donne, 50), recoit: ids(x.recoit, 50),
          statut: ['propose','execute','annule'].includes(x.statut) ? x.statut : 'propose',
          confirmeDe: x.confirmeDe === true, confirmeA: x.confirmeA === true,
          suspect: x.suspect === true, date: dateISO(x.date) })).slice(0, 200),
      favoris: ids(e.favoris, 500), preferee: chaine(e.preferee, 140) || null,
      vitrine: ids(e.vitrine, 6), objectifsReclames: ids(e.objectifsReclames, 100),
      albumsReclames: ids(e.albumsReclames, 100), jalons: ids(e.jalons, 100),
      seq: entier(e.seq, 0, 1000000000, 0),
      admin: { cartesPerso: tableau(adminBrut.cartesPerso)
          .filter(c => c && typeof c === 'object')
          .map((c, i) => reparerCartePerso(c, i)).slice(0, 500),
        retirees: ids(adminBrut.retirees, 1000),
        probas: Object.keys(probas).length ? probas : null,
        echangesActifs: adminBrut.echangesActifs !== false,
        journal: tableau(adminBrut.journal).filter(j => j && typeof j === 'object')
          .map(j => ({ date: dateISO(j.date) || new Date(0).toISOString(),
            texte: chaine(j.texte, 300), par: chaine(j.par, 40) })).slice(0, 100) },
      statsObtention: Object.fromEntries(Object.entries(objet(e.statsObtention))
        .filter(([k]) => RARETES[k])
        .map(([k, v]) => [k, entier(v, 0, 1000000, 0)])) };
  }
  const serialiser = etat => JSON.stringify(etat);
  function restaurer(json) {
    try { const e = JSON.parse(json);
      return (e && typeof e === 'object' && !Array.isArray(e)) ? reparerEtat(e) : etatInitial();
    } catch { return etatInitial(); }
  }
  const api = { RARETES, EDITIONS, CATEGORIES, PACKS, ALBUMS, OBJECTIFS, JALONS,
    ATTRIBUTS, LIB_ATTRIBUTS, CONTRAT_ONLINE, norm, genererCatalogue, cartesAlbum,
    validerCatalogue, etatInitial, publiees, parId, obtenirPack, ouvrirPack,
    probasPack, validerProbas, tirerRarete, ajouterCarte, statsCollection,
    reclamerObjectif, reclamerAlbum, synchroniserRecompenses, convertirDoublons,
    proposerEchange, confirmerEchange, annulerEchange, profilCollection,
    definirPreferee, basculerFavori, basculerVitrine, genererDefiCarte,
    verifierComposition, poolEquilibre, admin, serialiser, restaurer, reparerEtat };
  if (typeof document === 'undefined') return api;

  /* ---------- UI ---------- */
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FOOT = window.QIDUEL_FOOT;
  const catalogue = genererCatalogue(FOOT);
  const CLE = 'emovie-cartes-v1';
  let brut = null; try { brut = localStorage.getItem(CLE); } catch {}
  let etat = restaurer(brut || 'null');
  try { const lu = JSON.parse(brut || 'null');
    if (brut && (!lu || typeof lu !== 'object' || Array.isArray(lu)
      || !lu.collection || typeof lu.collection !== 'object'))
      localStorage.setItem(CLE + ':quarantaine', brut);
  } catch { try { if (brut) localStorage.setItem(CLE + ':quarantaine', brut); } catch {} }
  const sauver = () => { try { localStorage.setItem(CLE, serialiser(etat)); return true; }
    catch { return false; } };
  let onglet = 'collection', vue = 'grille', limite = 60, detailId = null;
  let filtres = { q: '', rarete: '', categorie: '', poste: '', nationalite: '', club: '',
    edition: '', possession: '', tri: 'rarete' };
  let ouverture = null, defi = null, defiReponse = null;
  const locaux = () => { try { const n = JSON.parse(
      localStorage.getItem('qiduel-joueurs-locaux') || '[]');
      return tableau(n).filter(x => typeof x === 'string' && x.trim())
        .map(x => x.trim().slice(0, 20)); } catch { return []; } };
  function contexteRecompenses() {
    let parties = 0, victoires = 0, missions = 0, titres = 0, niveau = 1, badges = 0;
    try {
      const soc = objet(JSON.parse(localStorage.getItem('qiduel-social-v1') || 'null'));
      const hist = tableau(soc.historique).filter(h => h && typeof h === 'object');
      parties = hist.length; victoires = hist.filter(h => h.issue === 'victoire').length;
      if (window.QIDUEL_SOCIAL) { const st = objet(window.QIDUEL_SOCIAL.stats(hist));
        niveau = entier(st.niveau, 1, 999, 1); }
      const prog = JSON.parse(localStorage.getItem('qiduel-progression-v1') || 'null');
      missions = tableau(objet(prog).missionsReclamees).length;
      const comp = JSON.parse(localStorage.getItem('emovie-competitions-v1') || 'null');
      const pseudo = chaine(objet(soc.profil).pseudo, 20) || locaux()[0];
      titres = tableau(objet(comp).competitions)
        .filter(c => c && c.vainqueur && norm(c.vainqueur) === norm(pseudo)).length;
      badges = Math.min(16, Math.floor(parties / 5) + victoires);
    } catch (e) { /* contexte partiel accepté */ }
    return { parties, victoires, missions, titres, niveau, badges };
  }
  function ressourceVisuelle(carte) {
    const V = window.EMOVIE_VISUELS;
    if (!V) return null;
    return V.RESSOURCES.find(r => r.reference.atlas
      && norm(r.entiteNom) === norm(carte.nom)
      && ((carte.categorie === 'club' && r.categorie === 'club')
        || (carte.categorie === 'joueur' && r.categorie === 'joueur'))) || null;
  }
  function visuelCarte(carte, taille, masquee) {
    const V = window.EMOVIE_VISUELS, r = ressourceVisuelle(carte);
    if (V && r) return V.htmlRessource(r, masquee ? 'masquee' : 'normale', 3, taille);
    const initiale = esc((carte.nom || '?').trim().split(/\s+/).map(m => m[0]).slice(0, 2).join('').toUpperCase());
    return '<div class="carte-repli" style="width:' + taille + 'px;height:' + taille + 'px;background:'
      + (couleurValide(carte.couleur) || '#2E1A52') + (masquee ? ';filter:blur(6px)' : '') + '"><span>' + initiale + '</span></div>';
  }
  function peindreAtlas(zone) {
    const V = window.EMOVIE_VISUELS_DATA;
    if (!V) return;
    zone.querySelectorAll('.vis-img[data-atlas]').forEach(el => {
      const nom = el.dataset.atlas;
      if (!peindreAtlas.urls[nom]) {
        const bin = atob(nom === 'logos' ? V.logosAtlas : V.portraitsAtlas);
        const octets = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) octets[i] = bin.charCodeAt(i);
        peindreAtlas.urls[nom] = URL.createObjectURL(new Blob([octets], { type: 'image/webp' }));
      }
      el.style.backgroundImage = 'url(' + peindreAtlas.urls[nom] + ')';
    });
  }
  peindreAtlas.urls = {};
  function htmlCarte(carte, format) {
    const r = RARETES[carte.rarete] || RARETES.common;
    const possede = objet(etat.collection[carte.id]);
    const nPossede = entier(possede.n, 0, 1000000, 0);
    const attrs = Object.entries(objet(carte.attributs)).slice(0, format === 'compacte' ? 0 : 6);
    return '<article class="carte-foot cadre-' + r.cadre + ' format-' + esc(format || 'classique')
      + (nPossede ? '' : ' manquante') + '" data-carte="' + esc(carte.id) + '" tabindex="0" role="button" '
      + 'aria-label="Carte ' + esc(carte.nom) + ', ' + r.nom + '">'
      + '<div class="carte-haut"><b class="carte-note">' + clamp(nombre(carte.note, 70), 30, 99) + '</b>'
      + '<span class="carte-poste">' + esc(carte.poste || CATEGORIES[carte.categorie] || '') + '</span>'
      + '<span class="carte-rarete" style="color:' + r.couleur + '">' + r.icone + ' ' + r.nom + '</span></div>'
      + '<div class="carte-visuel">' + visuelCarte(carte, format === 'compacte' ? 64 : 110) + '</div>'
      + '<b class="carte-nom">' + esc(carte.nom) + '</b>'
      + '<small class="carte-sous">' + esc([carte.nationalite, carte.club, carte.saison].filter(Boolean).join(' · ')) + '</small>'
      + '<small class="carte-edition">' + esc(EDITIONS[carte.edition] || carte.edition || '') + '</small>'
      + (attrs.length ? '<div class="carte-attrs">' + attrs.map(([a, v]) =>
        '<span><b>' + clamp(nombre(v, 70), 30, 99) + '</b> ' + esc(LIB_ATTRIBUTS[a] || a) + '</span>').join('') + '</div>' : '')
      + '<small class="carte-possession">' + (nPossede ? '✅ ×' + nPossede : 'Manquante') + '</small>'
      + '</article>';
  }
  function feuille() {
    let f = $('#feuille-cartes');
    if (f) return f;
    f = document.createElement('section');
    f.className = 'feuille feuille-large'; f.id = 'feuille-cartes';
    f.setAttribute('aria-labelledby', 't-cartes'); document.body.appendChild(f);
    return f;
  }
  function listeFiltree() {
    let liste = publiees(etat, catalogue);
    const q = norm(filtres.q);
    if (q) liste = liste.filter(c => norm(c.nom + ' ' + (c.club || '') + ' ' + (c.nationalite || '')).includes(q));
    if (filtres.rarete) liste = liste.filter(c => c.rarete === filtres.rarete);
    if (filtres.categorie) liste = liste.filter(c => c.categorie === filtres.categorie);
    if (filtres.poste) liste = liste.filter(c => c.poste === filtres.poste);
    if (filtres.nationalite) liste = liste.filter(c => norm(c.nationalite) === norm(filtres.nationalite));
    if (filtres.club) liste = liste.filter(c => norm(c.club) === norm(filtres.club));
    if (filtres.edition) liste = liste.filter(c => c.edition === filtres.edition);
    if (filtres.possession === 'obtenues') liste = liste.filter(c => etat.collection[c.id]);
    if (filtres.possession === 'manquantes') liste = liste.filter(c => !etat.collection[c.id]);
    const tris = { rarete: (a, b) => RARETES[b.rarete].ordre - RARETES[a.rarete].ordre || b.note - a.note,
      note: (a, b) => b.note - a.note, nom: (a, b) => a.nom.localeCompare(b.nom, 'fr'),
      poste: (a, b) => String(a.poste).localeCompare(String(b.poste)),
      nationalite: (a, b) => String(a.nationalite).localeCompare(String(b.nationalite), 'fr'),
      club: (a, b) => String(a.club).localeCompare(String(b.club), 'fr'),
      edition: (a, b) => a.edition.localeCompare(b.edition) };
    return liste.sort(tris[filtres.tri] || tris.rarete);
  }
  function vueCollection() {
    const st = statsCollection(etat, catalogue, FOOT);
    const liste = listeFiltree();
    const nationalites = [...new Set(catalogue.map(c => c.nationalite).filter(Boolean))].sort();
    const clubs = [...new Set(catalogue.map(c => c.club).filter(Boolean))].sort();
    const postes = [...new Set(catalogue.map(c => c.poste).filter(Boolean))].sort();
    const sel = (id, label, options, valeur) => '<label>' + label + '<select id="' + id + '">'
      + '<option value="">Tous</option>' + options.map(([v, n]) =>
        '<option value="' + esc(v) + '"' + (valeur === v ? ' selected' : '') + '>' + esc(n) + '</option>').join('')
      + '</select></label>';
    return '<div class="prog-hero"><h3>🃏 Ma collection</h3>'
      + '<p class="salon-note">' + st.uniques + ' cartes uniques sur ' + st.catalogue + ' (' + st.pct + ' %) · '
      + st.total + ' exemplaires · ' + st.doublons + ' doublons · ' + st.points + ' points de collection<br>'
      + 'Notes et attributs = valeurs de jeu eMovie, jamais des statistiques officielles. '
      + 'La rareté classe la collection, pas la qualité réelle du joueur.</p>'
      + '<div class="barre-prog"><i style="width:' + Math.min(100, st.pct) + '%"></i></div></div>'
      + '<form id="ct-filtres" class="salon-form">'
      + '<label>Rechercher<input id="ct-q" value="' + esc(filtres.q) + '" placeholder="Joueur, club, pays…"></label>'
      + sel('ct-rarete', 'Rareté', Object.entries(RARETES).map(([v, r]) => [v, r.icone + ' ' + r.nom]), filtres.rarete)
      + sel('ct-categorie', 'Catégorie', Object.entries(CATEGORIES), filtres.categorie)
      + sel('ct-poste', 'Poste', postes.map(p => [p, p]), filtres.poste)
      + sel('ct-nationalite', 'Nationalité', nationalites.map(n => [n, n]), filtres.nationalite)
      + sel('ct-club', 'Club', clubs.map(n => [n, n]), filtres.club)
      + sel('ct-edition', 'Édition', Object.entries(EDITIONS), filtres.edition)
      + sel('ct-possession', 'Possession', [['obtenues', 'Obtenues'], ['manquantes', 'Manquantes']], filtres.possession)
      + '<label>Trier par<select id="ct-tri">'
      + [['rarete', 'Rareté'], ['note', 'Note de jeu'], ['nom', 'Nom'], ['poste', 'Poste'],
        ['nationalite', 'Nationalité'], ['club', 'Club'], ['edition', 'Édition']]
        .map(([v, n]) => '<option value="' + v + '"' + (filtres.tri === v ? ' selected' : '') + '>' + n + '</option>').join('')
      + '</select></label></form>'
      + '<div class="chips"><button type="button" class="chip" data-vue="grille">Grille</button>'
      + '<button type="button" class="chip" data-vue="liste">Liste</button>'
      + '<span class="salon-note">' + liste.length + ' carte(s)</span></div>'
      + (vue === 'grille'
        ? '<div class="cartes-grille">' + liste.slice(0, limite).map(c => htmlCarte(c)).join('') + '</div>'
        : '<div class="cartes-liste">' + liste.slice(0, limite).map(c =>
          '<button type="button" class="carte-ligne" data-carte="' + esc(c.id) + '"><span>'
          + (RARETES[c.rarete] || RARETES.common).icone + ' <b>' + esc(c.nom) + '</b> <small>' + esc(EDITIONS[c.edition] || c.edition || '')
          + ' · ' + esc(c.poste || CATEGORIES[c.categorie] || '') + '</small></span><b>' + clamp(nombre(c.note,70),30,99)
          + (entier(objet(etat.collection[c.id]).n,0,1000000,0) ? ' · ×' + entier(objet(etat.collection[c.id]).n,0,1000000,0) : ' · manquante') + '</b></button>').join('') + '</div>')
      + (liste.length > limite ? '<button class="btn-secondaire" type="button" id="ct-plus">Afficher plus ('
        + limite + '/' + liste.length + ')</button>' : '');
  }
  function vueDetail(carte) {
    const possede = etat.collection[carte.id];
    return '<button class="lien-btn" data-retour-collection>← Collection</button>'
      + '<div class="carte-detail">' + htmlCarte(carte, 'detaillee')
      + '<div><h3>' + esc(carte.nom) + '</h3>'
      + '<p class="salon-note">' + esc(carte.description) + '<br>'
      + 'Catégorie ' + esc(CATEGORIES[carte.categorie] || carte.categorie || '') + ' · ' + esc(EDITIONS[carte.edition] || carte.edition || '')
      + ' · rareté ' + (RARETES[carte.rarete] || RARETES.common).nom + '<br>'
      + 'Note de jeu ' + clamp(nombre(carte.note,70),30,99) + ' — valeur eMovie, pas une statistique officielle.<br>'
      + 'Infos vérifiées : ' + esc(carte.infosVerifiees) + '<br>'
      + 'Illustration : ' + esc(objet(carte.illustration).provenance) + '<br>'
      + 'Fiche ' + esc(carte.id) + ' · créée le ' + esc(carte.dateCreation) + ' · version ' + entier(carte.version,1,1000000,1)
      + ' · statut ' + esc(carte.statut) + '</p>'
      + (entier(objet(possede).n,0,1000000,0) ? '<p class="salon-note">✅ Possédée ×' + entier(possede.n,0,1000000,0) + ' depuis le '
        + (dateISO(possede.obtenuLe) ? new Date(possede.obtenuLe).toLocaleDateString('fr-FR') : 'date inconnue') + ' (' + esc(possede.source) + ')</p>'
        + '<div class="salon-actions">'
        + '<button class="btn-secondaire" data-preferee="' + esc(carte.id) + '">⭐ Carte préférée</button>'
        + '<button class="btn-secondaire" data-favori="' + esc(carte.id) + '">'
        + (etat.favoris.includes(carte.id) ? '💔 Retirer des favoris' : '❤️ Favori') + '</button>'
        + '<button class="btn-secondaire" data-vitrine="' + esc(carte.id) + '">'
        + (etat.vitrine.includes(carte.id) ? 'Retirer de la vitrine' : '🖼️ Mettre en vitrine') + '</button>'
        + (possede.n > 1 ? '<button class="btn-secondaire" data-convertir="' + esc(carte.id) + '">Convertir '
          + (possede.n - 1) + ' doublon(s) en ' + ((possede.n - 1) * RARETES[carte.rarete].points)
          + ' points</button>' : '')
        + '</div>' : '<p class="salon-note">Pas encore dans ta collection : packs gagnés par le jeu, '
        + 'objectifs directs ou échange de doublons.</p>')
      + '</div></div>';
  }
  function vuePacks() {
    const st = statsCollection(etat, catalogue, FOOT);
    let corps = '<p class="salon-alerte">🎁 Packs gagnés par le jeu uniquement : progression, missions, '
      + 'badges, compétitions, albums. Aucun achat, aucun argent réel, aucun pari. '
      + 'Probabilités ci-dessous = probabilités réelles du tirage.</p>';
    corps += '<h3>Mes packs (' + etat.packs.length + ')</h3>'
      + (etat.packs.length ? etat.packs.map(p => '<div class="comp-tournoi"><b>' + (PACKS[p.type] || PACKS.classique).icone
        + ' ' + (PACKS[p.type] || PACKS.classique).nom + '</b> <small>' + esc(p.source) + ' · '
        + (dateISO(p.recuLe) ? new Date(p.recuLe).toLocaleDateString('fr-FR') : 'date inconnue') + '</small>'
        + '<button class="lien-btn" data-ouvrir-pack="' + esc(p.id) + '">Ouvrir</button></div>').join('')
        : '<p class="salon-note">Aucun pack en attente. Joue des parties, accomplis des missions, '
          + 'remporte des compétitions : les packs arrivent tout seuls.</p>');
    if (ouverture) {
      corps += '<h3>✨ Ouverture : ' + PACKS[ouverture.pack.type].nom + '</h3>'
        + '<div class="cartes-grille ouverture">' + ouverture.cartes.map(c => htmlCarte(c)).join('') + '</div>'
        + '<p class="salon-note">Cartes ajoutées à ta collection. Résumé : '
        + ouverture.cartes.map(c => RARETES[c.rarete].icone + ' ' + esc(c.nom)).join(' · ') + '</p>'
        + '<button class="btn-secondaire" type="button" id="ct-ouverture-ok">Ranger dans la collection</button>';
    }
    corps += '<h3>Probabilités officielles</h3>' + Object.entries(PACKS).map(([type, p]) =>
      '<div class="comp-tournoi"><b>' + p.icone + ' ' + p.nom + '</b> <small>' + p.cartes + ' cartes · '
      + p.categories.map(c => CATEGORIES[c]).join(', ') + '</small>'
      + '<p class="salon-note">' + Object.entries(probasPack(etat, type))
        .filter(([r]) => RARETES[r]).map(([r, v]) => RARETES[r].icone + ' ' + RARETES[r].nom + ' ' + nombre(v) + ' %').join(' · ')
      + '<br>' + esc(p.restrictions) + '</p></div>').join('');
    corps += '<h3>🎯 Objectifs directs, sans aléatoire</h3>'
      + OBJECTIFS.map(o => { const fait = etat.objectifsReclames.includes(o.id);
        const pret = o.test(st);
        return '<div class="comp-tournoi"><b>' + esc(o.nom) + '</b> <small>' + esc(o.condition) + '</small>'
          + '<p class="salon-note">Récompense : ' + (o.recompense.type === 'pack'
            ? PACKS[o.recompense.pack].nom : 'carte ' + RARETES[o.recompense.rarete].nom
              + ' ' + CATEGORIES[o.recompense.categorie] + ' précise, zéro tirage') + '</p>'
          + (fait ? '<small>✅ Réclamé</small>'
            : '<button class="lien-btn" data-objectif="' + o.id + '"' + (pret ? '' : ' disabled')
              + '>' + (pret ? 'Réclamer' : 'Condition non remplie') + '</button>')
          + '</div>'; }).join('');
    return corps;
  }
  function vueAlbums() {
    const st = statsCollection(etat, catalogue, FOOT);
    return '<p class="salon-note">Complète un album pour gagner son pack de récompense, une fois par album. '
      + 'De nouvelles éditions pourront agrandir les albums.</p>'
      + st.albums.map(({ album, obtenues, total, pct, complet }) => {
        const liste = cartesAlbum(album, publiees(etat, catalogue), FOOT);
        const apercu = liste.slice(0, 12);
        return '<div class="comp-tournoi"><b>' + album.icone + ' ' + esc(album.nom) + '</b> '
          + '<small>' + obtenues + '/' + total + ' · ' + pct + ' %</small>'
          + '<p class="salon-note">' + esc(album.description) + ' Récompense : '
          + PACKS[album.recompense].nom + '.</p>'
          + '<div class="barre-prog"><i style="width:' + pct + '%"></i></div>'
          + '<div class="cartes-grille mini">' + apercu.map(c => htmlCarte(c, 'compacte')).join('') + '</div>'
          + (liste.length > apercu.length ? '<small class="salon-note">+ ' + (liste.length - apercu.length)
            + ' emplacements dans la collection filtrée.</small>' : '')
          + (complet && !etat.albumsReclames.includes(album.id)
            ? '<button class="lien-btn" data-album="' + album.id + '">🎁 Réclamer le pack</button>'
            : complet ? '<small>✅ Album complété, récompense réclamée</small>' : '')
          + '</div>'; }).join('');
  }
  function vueJeux() {
    let corps = '<p class="salon-alerte">⚖️ Modes équilibrés : tout le monde joue avec le même pool de cartes, '
      + 'posséder une grosse collection ne donne aucun avantage.</p>'
      + '<div class="chips">' + [['identifier', '🔍 Identifier'], ['masquee', '🙈 Carte masquée'],
        ['comparer', '⚔️ Comparer'], ['duel', '🤺 Duel de cartes'], ['draft', '📋 Draft équilibré'],
        ['construire', '🏗️ Construire une équipe'], ['composition', '🧩 Composition 4-3-3']]
        .map(([t, n]) => '<button type="button" class="chip" data-defi="' + t + '">' + n + '</button>').join('')
      + '</div>';
    if (defi && defi.type) {
      corps += '<h3>' + esc(defi.consigne) + '</h3>';
      if (defi.type === 'identifier' || defi.type === 'masquee') {
        corps += '<div class="cartes-grille">' + defi.choix.map(c =>
          '<div><div class="carte-visuel">' + visuelCarte(c, 110, defi.type === 'masquee' && c.id === defi.carte.id)
          + '</div><button class="btn-secondaire" data-reponse="' + esc(c.id) + '">'
          + (defiReponse ? esc(c.nom) : 'Choisir cette carte') + '</button></div>').join('') + '</div>'
          + (defiReponse ? '<p class="salon-note">' + (defiReponse === defi.reponse
            ? '✅ Bravo, c’était ' + esc(defi.carte.nom) + ' !'
            : '❌ C’était ' + esc(defi.carte.nom) + '.') + '</p>' : '');
      } else if (defi.type === 'comparer' || defi.type === 'duel') {
        corps += '<div class="cartes-grille">' + defi.cartes.map(c =>
          '<div>' + htmlCarte(c) + '<button class="btn-secondaire" data-reponse="' + esc(c.id) + '">'
          + esc(c.nom) + ' gagne en ' + defi.attribut + '</button></div>').join('') + '</div>'
          + '<button class="btn-secondaire" data-reponse="egalite">Égalité</button>'
          + (defiReponse ? '<p class="salon-note">' + defi.cartes.map(c =>
            esc(c.nom) + ' : ' + c.attributs[defi.attribut]).join(' · ') + ' — '
            + (defiReponse === defi.reponse ? '✅ Bien vu !' : '❌ Raté.') + '</p>' : '');
      } else {
        corps += (defi.contrainte ? '<p class="salon-note">Contrainte : ' + esc(defi.contrainte)
          + '. Sélectionne 11 cartes du pool commun.</p>' : '')
          + '<div class="cartes-grille mini">' + defi.pool.map(c =>
            '<div>' + htmlCarte(c, 'compacte')
            + (defi.type === 'composition'
              ? '<label class="case"><input type="checkbox" data-compo="' + esc(c.id) + '"> Sélectionner</label>' : '')
            + '</div>').join('') + '</div>'
          + (defi.type === 'composition'
            ? '<button class="btn-primaire" type="button" id="ct-verifier-compo">Vérifier ma composition</button>'
              + '<p class="salon-note" id="ct-compo-resultat"></p>' : '');
      }
    }
    return corps;
  }
  function vueEchanges() {
    const doublons = Object.keys(etat.collection).filter(id => etat.collection[id].n > 1)
      .map(id => parId(etat, catalogue, id)).filter(Boolean);
    const cibles = publiees(etat, catalogue).filter(c => !etat.collection[c.id]).slice(0, 200);
    return '<p class="salon-alerte">🔁 Échanges entre amis, double confirmation obligatoire, doublons uniquement : '
      + 'ton premier exemplaire ne part jamais. Aucun marché, aucune vente, aucun argent réel.'
      + (etat.admin.echangesActifs ? '' : ' ⛔ Échanges actuellement désactivés par l’administration.') + '</p>'
      + '<form id="ct-echange" class="salon-form">'
      + '<label>Avec qui<input id="ct-ech-ami" maxlength="20" placeholder="Pseudo de ton ami" value="'
      + esc(locaux()[1] || '') + '"></label>'
      + '<label>Je donne ce doublon<select id="ct-ech-donne">'
      + (doublons.length ? doublons.map(c => '<option value="' + esc(c.id) + '">' + RARETES[c.rarete].icone
        + ' ' + esc(c.nom) + ' ×' + etat.collection[c.id].n + '</option>').join('')
        : '<option value="">Aucun doublon pour le moment</option>') + '</select></label>'
      + '<label>Je reçois cette carte<select id="ct-ech-recoit">'
      + cibles.map(c => '<option value="' + esc(c.id) + '">' + RARETES[c.rarete].icone + ' '
        + esc(c.nom) + ' (' + EDITIONS[c.edition] + ')</option>').join('') + '</select></label>'
      + '<button class="btn-primaire" type="submit">Proposer l’échange</button></form>'
      + '<h3>Historique des échanges</h3>'
      + (etat.echanges.length ? etat.echanges.map(e => {
        const noms = ids => ids.map(id => { const c = parId(etat, catalogue, id);
          return c ? esc(c.nom) : esc(id); }).join(', ');
        return '<div class="comp-tournoi"><b>' + esc(e.de) + ' ↔ ' + esc(e.a) + '</b> <small>'
          + esc(e.statut) + (e.suspect ? ' · ⚠️ déséquilibré' : '') + '</small>'
          + '<p class="salon-note">Donne : ' + noms(e.donne) + '<br>Reçoit : ' + noms(e.recoit)
          + '<br>Confirmations : ' + (e.confirmeDe ? '✅' : '⏳') + ' toi · '
          + (e.confirmeA ? '✅' : '⏳') + ' ' + esc(e.a) + '</p>'
          + (e.statut === 'propose'
            ? '<button class="lien-btn" data-confirmer="' + esc(e.id) + '|de">Je confirme</button>'
              + '<button class="lien-btn" data-confirmer="' + esc(e.id) + '|a">' + esc(e.a) + ' confirme (même téléphone)</button>'
              + '<button class="lien-btn" data-annuler-echange="' + esc(e.id) + '">Annuler</button>' : '')
          + '</div>'; }).join('')
        : '<p class="salon-note">Aucun échange pour le moment.</p>');
  }
  function vueProfil() {
    const p = profilCollection(etat, catalogue, FOOT);
    return '<h3>👤 Profil du collectionneur</h3><div class="profil-stats">'
      + '<div><b>' + p.uniques + '</b><span>cartes uniques</span></div>'
      + '<div><b>' + p.total + '</b><span>exemplaires</span></div>'
      + '<div><b>' + p.doublons + '</b><span>doublons</span></div>'
      + '<div><b>' + p.points + '</b><span>points</span></div>'
      + '<div><b>' + p.albumsCompletes + '/' + ALBUMS.length + '</b><span>albums complétés</span></div>'
      + '<div><b>' + p.pct + ' %</b><span>catalogue</span></div></div>'
      + (p.preferee ? '<h3>⭐ Carte préférée</h3><div class="cartes-grille">'
        + htmlCarte(p.preferee) + '</div>' : '')
      + (p.plusRare ? '<h3>💎 Carte la plus rare</h3><div class="cartes-grille">'
        + htmlCarte(p.plusRare) + '</div>' : '')
      + (p.vitrine.length ? '<h3>🖼️ Vitrine du profil</h3><div class="cartes-grille mini">'
        + p.vitrine.map(c => htmlCarte(c, 'compacte')).join('') + '</div>' : '')
      + (p.favoris.length ? '<h3>❤️ Favoris</h3><div class="cartes-grille mini">'
        + p.favoris.map(c => htmlCarte(c, 'compacte')).join('') + '</div>' : '')
      + '<h3>Albums favoris</h3>' + (p.albumsFavoris.length
        ? p.albumsFavoris.map(a => '<p class="salon-note">' + a.album.icone + ' ' + esc(a.album.nom)
          + ' · ' + a.obtenues + '/' + a.total + ' (' + a.pct + ' %)</p>').join('')
        : '<p class="salon-note">Aucun album entamé.</p>')
      + '<p class="salon-note">Confidentialité : ta collection reste sur cet appareil. '
      + 'En ligne, elle suivra tes réglages de visibilité de profil (public, amis, privé).</p>'
      + '<h3>Historique des acquisitions</h3>'
      + (p.historique.length ? p.historique.map(h => '<p class="salon-note">'
        + (dateISO(h.date) ? new Date(h.date).toLocaleString('fr-FR') : 'date inconnue') + ' · ' + esc(h.texte) + '</p>').join('')
        : '<p class="salon-note">Aucune acquisition pour le moment.</p>');
  }
  function vueAdmin() {
    const s = admin.stats(etat);
    return '<h3>🛠️ Administration locale des cartes</h3>'
      + '<p class="salon-note">Toute modification est tracée. Obtention par rareté : '
      + (Object.entries(s.obtentionParRarete).filter(([r]) => RARETES[r]).map(([r, n]) => RARETES[r].nom + ' ' + entier(n,0,1000000,0)).join(' · ') || 'aucune')
      + '<br>Packs en attente : ' + s.packsEnAttente + ' · échanges : ' + s.echanges
      + ' (' + s.echangesSuspects + ' suspects)</p>'
      + '<form id="ct-admin-creer" class="salon-form"><h4>Créer une carte</h4>'
      + '<label>Nom<input id="ct-ad-nom" maxlength="40"></label>'
      + '<label>Catégorie<select id="ct-ad-cat">' + Object.entries(CATEGORIES)
        .map(([v, n]) => '<option value="' + v + '">' + n + '</option>').join('') + '</select></label>'
      + '<label>Rareté<select id="ct-ad-rarete">' + Object.entries(RARETES)
        .map(([v, r]) => '<option value="' + v + '">' + r.nom + '</option>').join('') + '</select></label>'
      + '<label>Édition<select id="ct-ad-edition">' + Object.entries(EDITIONS)
        .map(([v, n]) => '<option value="' + v + '">' + n + '</option>').join('') + '</select></label>'
      + '<label>Note de jeu<input id="ct-ad-note" type="number" min="30" max="99" value="75"></label>'
      + '<label>Description<input id="ct-ad-desc" maxlength="160"></label>'
      + '<label class="case"><input type="checkbox" id="ct-ad-publier" checked> Publier immédiatement</label>'
      + '<button class="btn-primaire" type="submit">Créer la carte</button></form>'
      + '<h4>Cartes personnalisées</h4>'
      + (etat.admin.cartesPerso.length ? etat.admin.cartesPerso.map(c =>
        '<div class="comp-tournoi"><b>' + esc(c.nom) + '</b> <small>' + (RARETES[c.rarete] || RARETES.common).nom
        + ' · ' + esc(EDITIONS[c.edition] || c.edition || '') + ' · ' + esc(c.statut) + ' · v' + entier(c.version,1,1000000,1) + '</small>'
        + (c.statut === 'publiee'
          ? '<button class="lien-btn" data-admin-retirer="' + esc(c.id) + '">Retirer</button>'
          : '<button class="lien-btn" data-admin-publier="' + esc(c.id) + '">Publier</button>')
        + '</div>').join('') : '<p class="salon-note">Aucune carte personnalisée.</p>')
      + '<form id="ct-admin-probas" class="salon-form"><h4>Probabilités d’un pack</h4>'
      + '<label>Pack<select id="ct-ad-pack">' + Object.entries(PACKS)
        .map(([v, p]) => '<option value="' + v + '">' + p.nom + '</option>').join('') + '</select></label>'
      + Object.keys(RARETES).map(r => '<label>' + RARETES[r].nom + ' %<input id="ct-ad-proba-' + r
        + '" type="number" step="0.1" min="0" max="100" value="'
        + nombre(probasPack(etat, 'classique')[r]) + '"></label>').join('')
      + '<p class="salon-note">Total obligatoire : exactement 100 %. Les probabilités affichées aux joueurs '
      + 'seront celles-ci.</p><button class="btn-primaire" type="submit">Enregistrer les probabilités</button></form>'
      + '<label class="case"><input type="checkbox" id="ct-ad-echanges"'
      + (etat.admin.echangesActifs ? ' checked' : '') + '> Échanges entre utilisateurs activés</label>'
      + '<h4>Journal d’administration</h4>'
      + (etat.admin.journal.length ? etat.admin.journal.slice(0, 15).map(j =>
        '<p class="salon-note">' + (dateISO(j.date) ? new Date(j.date).toLocaleString('fr-FR') : 'date inconnue') + ' · '
        + esc(j.texte) + ' (' + esc(j.par) + ')</p>').join('')
        : '<p class="salon-note">Aucune intervention.</p>');
  }
  let minuteurRecherche = null;
  function ouvrir() {
    if (minuteurRecherche) { clearTimeout(minuteurRecherche); minuteurRecherche = null; }
    const nouveaux = synchroniserRecompenses(etat, contexteRecompenses());
    if (nouveaux.length) { sauver(); window.toast?.('🎁 ' + nouveaux.length + ' pack(s) de cartes gagné(s) !'); }
    const f = feuille();
    const detail = detailId && parId(etat, catalogue, detailId);
    const corps = detail ? vueDetail(detail)
      : onglet === 'collection' ? vueCollection()
      : onglet === 'packs' ? vuePacks()
      : onglet === 'albums' ? vueAlbums()
      : onglet === 'jeux' ? vueJeux()
      : onglet === 'echanges' ? vueEchanges()
      : onglet === 'profil' ? vueProfil() : vueAdmin();
    f.innerHTML = '<h2 id="t-cartes">🃏 Cartes football & collection</h2>'
      + '<div class="comp-onglets">' + [['collection', 'Collection'], ['packs', 'Packs'
        + (etat.packs.length ? ' (' + etat.packs.length + ')' : '')], ['albums', 'Albums'],
        ['jeux', 'Jeux cartes'], ['echanges', 'Échanges'], ['profil', 'Profil'], ['admin', 'Admin']]
        .map(([id, n]) => '<button type="button" data-onglet-ct="' + id + '" class="'
          + (onglet === id && !detail ? 'chip-actif' : '') + '">' + n + '</button>').join('') + '</div>'
      + corps + '<button class="btn-secondaire" type="button" data-fermer-cartes>Fermer</button>';
    f.classList.add('ouvert');
    const fond = $('#fond'); if (fond) fond.classList.add('ouvert');
    f.scrollTop = 0;
    peindreAtlas(f);
    const agir = (r, okTexte) => { sauver(); window.toast?.(r.ok ? okTexte : r.raison); ouvrir(); };
    f.querySelector('[data-fermer-cartes]').onclick = () => {
      f.classList.remove('ouvert'); if (fond) fond.classList.remove('ouvert'); };
    f.querySelectorAll('[data-onglet-ct]').forEach(b => b.onclick = () => {
      onglet = b.dataset.ongletCt; detailId = null; limite = 60; ouvrir(); });
    f.querySelectorAll('[data-carte]').forEach(el => {
      el.onclick = () => { detailId = el.dataset.carte; ouvrir(); };
      el.onkeydown = e => { if (e.key === 'Enter') { detailId = el.dataset.carte; ouvrir(); } };
    });
    const retour = f.querySelector('[data-retour-collection]');
    if (retour) retour.onclick = () => { detailId = null; ouvrir(); };
    const formF = f.querySelector('#ct-filtres');
    if (formF) {
      const maj = () => { if (!f.querySelector('#ct-q')) return;
        filtres = { q: f.querySelector('#ct-q').value,
        rarete: f.querySelector('#ct-rarete').value, categorie: f.querySelector('#ct-categorie').value,
        poste: f.querySelector('#ct-poste').value, nationalite: f.querySelector('#ct-nationalite').value,
        club: f.querySelector('#ct-club').value, edition: f.querySelector('#ct-edition').value,
        possession: f.querySelector('#ct-possession').value, tri: f.querySelector('#ct-tri').value };
        limite = 60; ouvrir(); };
      formF.querySelectorAll('select').forEach(s => s.onchange = maj);
      f.querySelector('#ct-q').oninput = () => {
        clearTimeout(minuteurRecherche);
        minuteurRecherche = setTimeout(() => {
          minuteurRecherche = null;
          if (f.querySelector('#ct-q')) maj();
        }, 350); };
      formF.onsubmit = e => e.preventDefault();
    }
    f.querySelectorAll('[data-vue]').forEach(b => b.onclick = () => { vue = b.dataset.vue; ouvrir(); });
    const plus = f.querySelector('#ct-plus');
    if (plus) plus.onclick = () => { limite += 60; ouvrir(); };
    f.querySelectorAll('[data-preferee]').forEach(b => b.onclick = () =>
      agir(definirPreferee(etat, catalogue, b.dataset.preferee), '⭐ Carte préférée définie'));
    f.querySelectorAll('[data-favori]').forEach(b => b.onclick = () =>
      agir(basculerFavori(etat, b.dataset.favori), 'Favoris mis à jour'));
    f.querySelectorAll('[data-vitrine]').forEach(b => b.onclick = () =>
      agir(basculerVitrine(etat, b.dataset.vitrine), 'Vitrine mise à jour'));
    f.querySelectorAll('[data-convertir]').forEach(b => b.onclick = () => {
      const id = b.dataset.convertir, nb = etat.collection[id].n - 1;
      if (!window.confirm('Convertir ' + nb + ' doublon(s) en points ? '
        + 'Ton premier exemplaire est conservé.')) return;
      agir(convertirDoublons(etat, catalogue, id, nb, true), 'Doublons convertis en points');
    });
    f.querySelectorAll('[data-ouvrir-pack]').forEach(b => b.onclick = () => {
      const r = ouvrirPack(etat, catalogue, b.dataset.ouvrirPack);
      if (r.ok) { ouverture = r; sauver(); ouvrir(); }
      else window.toast?.(r.raison);
    });
    const ouvOk = f.querySelector('#ct-ouverture-ok');
    if (ouvOk) ouvOk.onclick = () => { ouverture = null; ouvrir(); };
    f.querySelectorAll('[data-objectif]').forEach(b => b.onclick = () =>
      agir(reclamerObjectif(etat, catalogue, b.dataset.objectif), '🎯 Objectif réclamé'));
    f.querySelectorAll('[data-album]').forEach(b => b.onclick = () =>
      agir(reclamerAlbum(etat, catalogue, FOOT, b.dataset.album), '🎁 Pack d’album gagné'));
    f.querySelectorAll('[data-defi]').forEach(b => b.onclick = () => {
      defi = genererDefiCarte(etat, catalogue, b.dataset.defi); defiReponse = null; ouvrir(); });
    f.querySelectorAll('[data-reponse]').forEach(b => b.onclick = () => {
      defiReponse = b.dataset.reponse; ouvrir(); });
    const verif = f.querySelector('#ct-verifier-compo');
    if (verif) verif.onclick = () => {
      const ids = [...f.querySelectorAll('[data-compo]:checked')].map(x => x.dataset.compo);
      const cartes = ids.map(id => parId(etat, catalogue, id)).filter(Boolean);
      const r = verifierComposition(cartes);
      f.querySelector('#ct-compo-resultat').textContent =
        (r.ok ? '✅ ' : '❌ ') + r.raison + ' (' + cartes.length + '/11 sélectionnées)';
    };
    const formE = f.querySelector('#ct-echange');
    if (formE) formE.onsubmit = e => { e.preventDefault();
      agir(proposerEchange(etat, catalogue, { de: locaux()[0] || 'Moi',
        a: f.querySelector('#ct-ech-ami').value.trim() || 'Ami',
        donne: [f.querySelector('#ct-ech-donne').value],
        recoit: [f.querySelector('#ct-ech-recoit').value] }), 'Proposition d’échange envoyée'); };
    f.querySelectorAll('[data-confirmer]').forEach(b => b.onclick = () => {
      const [id, qui] = b.dataset.confirmer.split('|');
      const r = confirmerEchange(etat, catalogue, id, qui);
      agir(r, r.execute ? '🔁 Échange exécuté' : 'Confirmation enregistrée, en attente de l’autre'); });
    f.querySelectorAll('[data-annuler-echange]').forEach(b => b.onclick = () =>
      agir(annulerEchange(etat, b.dataset.annulerEchange), 'Échange annulé'));
    const formA = f.querySelector('#ct-admin-creer');
    if (formA) formA.onsubmit = e => { e.preventDefault();
      agir(admin.creerCarte(etat, { nom: f.querySelector('#ct-ad-nom').value.trim(),
        categorie: f.querySelector('#ct-ad-cat').value, rarete: f.querySelector('#ct-ad-rarete').value,
        edition: f.querySelector('#ct-ad-edition').value, note: f.querySelector('#ct-ad-note').value,
        description: f.querySelector('#ct-ad-desc').value.trim(),
        publier: f.querySelector('#ct-ad-publier').checked }), 'Carte créée'); };
    f.querySelectorAll('[data-admin-retirer]').forEach(b => b.onclick = () =>
      agir(admin.publierRetirer(etat, b.dataset.adminRetirer, false), 'Carte retirée'));
    f.querySelectorAll('[data-admin-publier]').forEach(b => b.onclick = () =>
      agir(admin.publierRetirer(etat, b.dataset.adminPublier, true), 'Carte publiée'));
    const formP = f.querySelector('#ct-admin-probas');
    if (formP) formP.onsubmit = e => { e.preventDefault();
      const probas = Object.fromEntries(Object.keys(RARETES)
        .map(r => [r, Number(f.querySelector('#ct-ad-proba-' + r).value)]));
      agir(admin.definirProbas(etat, f.querySelector('#ct-ad-pack').value, probas),
        'Probabilités mises à jour'); };
    const echToggle = f.querySelector('#ct-ad-echanges');
    if (echToggle) echToggle.onchange = () =>
      agir(admin.basculerEchanges(etat, echToggle.checked), 'Réglage des échanges enregistré');
  }
  api.ouvrir = ouvrir; api.etat = () => etat; api.catalogue = catalogue;
  return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = EMOVIE_CARTES;
if (typeof window !== 'undefined') window.EMOVIE_CARTES = EMOVIE_CARTES;

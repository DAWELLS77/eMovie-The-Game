'use strict';
/* eMovie PROMPT 017 — Missions, défis quotidiens/hebdomadaires, événements
   football. Local réel depuis l'historique validé des parties ; communauté
   en ligne et validation serveur attendent Supabase, aucun faux total. */
const EMOVIE_MISSIONS = (() => {
  /* ---------- Dates locales (fuseau de l'utilisateur) ---------- */
  const objet = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const tableau = v => Array.isArray(v) ? v : [];
  const nombre = (v, defaut = 0) => { const n = Number(v); return Number.isFinite(n) ? n : defaut; };
  const entier = (v, min, max, defaut) => Math.min(max, Math.max(min, Math.floor(nombre(v, defaut))));
  const chaine = (v, max = 120) => typeof v === 'string' ? v.slice(0, max) : '';
  const dateValide = v => { if (v == null || v === '' || typeof v === 'boolean') return null;
    const d = v instanceof Date ? new Date(v.getTime()) : new Date(v);
    return Number.isFinite(d.getTime()) ? d : null; };
  const dateISO = v => { const d = dateValide(v); return d ? d.toISOString() : null; };
  const jourCle = d => { const x = dateValide(d); if (!x) return '';
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0')
      + '-' + String(x.getDate()).padStart(2, '0'); };
  function debutJour(d){ const x = dateValide(d) || new Date(); x.setHours(0,0,0,0); return x; }
  function debutSemaine(d){ const x = debutJour(d); const j = (x.getDay() + 6) % 7; x.setDate(x.getDate() - j); return x; }
  const semaineCle = d => dateValide(d) ? 'S' + jourCle(debutSemaine(d)) : '';
  const ajouterJours = (d, n) => { const x = dateValide(d) || new Date();
    x.setDate(x.getDate() + entier(n, -10000, 10000, 0)); return x; };
  function hash(s){ s = chaine(s, 500); let h = 2166136261;
    for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed){ let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------- Métriques mesurables depuis l'historique validé ---------- */
  const CATEGORIES_JEUX = {
    memoire: ['memory','memoire','visuel','reconnaissance'],
    deduction: ['imposteur','undercover','detectif','bluff','fantome','intrus','qui-ment','faux-expert'],
    duel: ['duel','face','miroir','roi-du-terrain','bataille','meilleur-connaisseur'],
    quiz: ['quiz','qui-est','mystere','vrai-faux','statistiques','carriere','transfert','timeline','club-mystere'],
    classement: ['blind','top-5','classement','plus-ou-moins','valeur-cachee'],
    strategie: ['draft','encheres','ultimate','mercato','construis','survivant'],
    rapidite: ['10-secondes','chaine','dernier-survivant','mot-interdit','association'],
    creativite: ['meilleur','xi-de-reve','debat','sous-cote','tribunal'],
  };
  const dansCategorie = (h, cat) => (CATEGORIES_JEUX[cat] || []).some(m => String(h.jeuId || '').includes(m));
  const METRIQUES = {
    parties:      { nom:'parties jouées',      mesure:h => h.length },
    victoires:    { nom:'victoires',           mesure:h => h.filter(x => x.issue === 'victoire').length },
    jeuxDifferents:{ nom:'mini-jeux différents', mesure:h => new Set(h.map(x => chaine(x.jeuId,120)).filter(Boolean)).size },
    quiz:         { nom:'parties de quiz',     mesure:h => h.filter(x => dansCategorie(x,'quiz')).length },
    identifier:   { nom:'joueurs identifiés (défis foot)', mesure:h => h.filter(x => String(x.jeuId||'').includes('defi') || dansCategorie(x,'quiz')).length },
    memoire:      { nom:'défis mémoire',       mesure:h => h.filter(x => dansCategorie(x,'memoire')).length },
    deduction:    { nom:'jeux de déduction',   mesure:h => h.filter(x => dansCategorie(x,'deduction')).length },
    duels:        { nom:'duels joués',         mesure:h => h.filter(x => dansCategorie(x,'duel')).length },
    duelsGagnes:  { nom:'duels gagnés',        mesure:h => h.filter(x => dansCategorie(x,'duel') && x.issue === 'victoire').length },
    classement:   { nom:'jeux de classement',  mesure:h => h.filter(x => dansCategorie(x,'classement')).length },
    strategie:    { nom:'jeux de stratégie',   mesure:h => h.filter(x => dansCategorie(x,'strategie')).length },
    rapidite:     { nom:'jeux de rapidité',    mesure:h => h.filter(x => dansCategorie(x,'rapidite')).length },
    creativite:   { nom:'jeux créatifs',       mesure:h => h.filter(x => dansCategorie(x,'creativite')).length },
    avecAmis:     { nom:'parties entre amis (3+ joueurs)', mesure:h => h.filter(x => nombre(x.joueurs) >= 3
      || (Array.isArray(x.joueurs) && x.joueurs.length >= 3)).length },
    points:       { nom:'points marqués',      mesure:h => Math.max(0, h.reduce((a,x) => a + nombre(x.score), 0)) },
    serieVictoires:{ nom:'victoires consécutives', mesure:h => { let m=0,c=0; [...h].reverse().forEach(x => { c = x.issue==='victoire' ? c+1 : 0; m = Math.max(m,c); }); return m; } },
    univers:      { nom:'univers découverts',  mesure:h => new Set(h.map(x => chaine(x.univers,40)).filter(Boolean)).size },
    football:     { nom:'parties football',    mesure:h => h.filter(x => (x.univers || 'football') === 'football').length },
  };

  /* ---------- Modèles de missions (variées, pas toujours gagner) ---------- */
  /* [id, titre, description, métrique, objectif base, récompense] */
  const QUOTIDIENNES = [
    ['q-parties-3','En forme du jour','Termine 3 parties, quel que soit le résultat.','parties',3,{xp:30}],
    ['q-quiz-2','Cerveau foot','Joue 2 parties de quiz football.','quiz',2,{xp:30}],
    ['q-identifier-5','Œil de scout','Relève 5 défis d’identification de joueurs.','identifier',5,{xp:35,points:20}],
    ['q-jeux-3','Touche-à-tout','Joue à 3 mini-jeux différents aujourd’hui.','jeuxDifferents',3,{xp:35}],
    ['q-duel-1','Jour de duel','Remporte 1 duel.','duelsGagnes',1,{xp:40}],
    ['q-memoire-1','Mémoire d’éléphant','Complète 1 défi de mémoire ou visuel.','memoire',1,{xp:30}],
    ['q-amis-1','Entre potes','Joue 1 partie à 3 joueurs ou plus.','avecAmis',1,{xp:35,points:15}],
    ['q-serie-3','En feu','Enchaîne 3 victoires consécutives.','serieVictoires',3,{xp:50}],
    ['q-deduction-1','Détective du jour','Participe à 1 jeu de déduction ou de bluff.','deduction',1,{xp:30}],
    ['q-victoires-2','Deux de plus','Gagne 2 parties aujourd’hui.','victoires',2,{xp:40}],
    ['q-classement-1','Le classement parle','Joue 1 jeu de classement ou de prise de risque.','classement',1,{xp:30}],
    ['q-strategie-1','Le coach','Joue 1 jeu de stratégie ou de construction d’équipe.','strategie',1,{xp:30}],
    ['q-rapidite-2','Éclair','Joue 2 jeux de mémoire ou de rapidité.','rapidite',2,{xp:35}],
    ['q-points-300','Machine à points','Marque 300 points au total aujourd’hui.','points',300,{xp:35}],
    ['q-creativite-1','Tribune libre','Participe à 1 jeu créatif ou de débat.','creativite',1,{xp:25,points:15}],
    ['q-football-4','100 % foot','Joue 4 parties dans l’univers football.','football',4,{xp:40}],
  ].map(([id,titre,description,metrique,objectif,recompense]) =>
    ({ id, type:'quotidienne', titre, description, metrique, objectif, recompense, difficulte:1 }));

  const HEBDOMADAIRES = [
    ['h-victoires-15','Semaine de champion','Gagne 15 parties cette semaine.','victoires',15,{xp:150,pack:'classique'},2],
    ['h-jeux-5','Explorateur','Joue à 5 mini-jeux différents cette semaine.','jeuxDifferents',5,{xp:120,points:50},1],
    ['h-difficiles-3','Sans trembler','Complète 3 défis de déduction ou de bluff.','deduction',3,{xp:130},2],
    ['h-amis-10','La bande','Joue 10 parties entre amis (3+ joueurs).','avecAmis',10,{xp:160,pack:'classique'},2],
    ['h-points-2000','Avalanche de points','Marque 2 000 points cette semaine.','points',2000,{xp:140,points:60},2],
    ['h-parties-20','Marathon','Termine 20 parties cette semaine.','parties',20,{xp:150},2],
    ['h-duels-5','Gladiateur','Remporte 5 duels cette semaine.','duelsGagnes',5,{xp:170,pack:'premium'},3],
    ['h-univers-3','Trois mondes','Joue dans les 3 univers cette semaine.','univers',3,{xp:110,points:40},1],
    ['h-serie-5','Intouchable','Enchaîne 5 victoires consécutives.','serieVictoires',5,{xp:180,pack:'premium'},3],
    ['h-strategie-4','Directeur sportif','Joue 4 jeux de stratégie ou de mercato.','strategie',4,{xp:130},2],
  ].map(([id,titre,description,metrique,objectif,recompense,difficulte]) =>
    ({ id, type:'hebdomadaire', titre, description, metrique, objectif, recompense, difficulte }));

  /* Missions spéciales thématiques, rotation hebdomadaire */
  const SPECIALES = [
    ['spec-attaquants','Semaine des attaquants','Quiz et identification : prouve que tu connais les buteurs.','identifier',10,{xp:120,pack:'classique'}],
    ['spec-gardiens','Défi des gardiens','Mémoire et réflexes : rien ne passe.','memoire',4,{xp:110,points:50}],
    ['spec-legendes','Légendes du football','Défis historiques et quiz de légendes.','quiz',8,{xp:130,pack:'premium'}],
    ['spec-selections','Grandes équipes nationales','Joue et gagne avec les sélections en tête.','victoires',8,{xp:120}],
    ['spec-2000','Football des années 2000','Retro : classement et mémoire des grandes années.','classement',4,{xp:110,points:50}],
    ['spec-ldc','Ligue des Champions','Duels européens : remporte tes face-à-face.','duelsGagnes',4,{xp:140,pack:'premium'}],
    ['spec-derby','Derby Week','Rivalités : parties entre amis et débats.','avecAmis',6,{xp:120}],
    ['spec-mercato','Mercato Challenge','Stratégie, draft et enchères toute la semaine.','strategie',5,{xp:130,pack:'classique'}],
  ].map(([id,titre,description,metrique,objectif,recompense]) =>
    ({ id, type:'speciale', titre, description, metrique, objectif, recompense, difficulte:2 }));

  /* ---------- Événements à durée limitée (rotation 14 jours) ---------- */
  const EVENEMENTS = [
    { id:'golden-week', nom:'Golden Week', icone:'👑', couleur:'#FBBF24',
      description:'Une semaine dédiée aux légendes du football.',
      regles:'Quiz, identification et défis historiques rapportent double progression.',
      jeux:['Quiz foot express','Joueur mystère','Reconnaissance visuelle'], metrique:'identifier', objectif:15,
      recompense:{ xp:200, pack:'premium', titre:'Gardien des Légendes' } },
    { id:'world-cup', nom:'World Cup Challenge', icone:'🌍', couleur:'#22D3EE',
      description:'Sélections nationales et histoire des grandes compétitions.',
      regles:'Gagne des parties football pour avancer ton pays.',
      jeux:['43 mini-jeux football','Tournois & championnats'], metrique:'victoires', objectif:10,
      recompense:{ xp:200, pack:'premium', badge:'Champion du Monde eMovie' } },
    { id:'transfer-market', nom:'Transfer Market Week', icone:'💼', couleur:'#A3E635',
      description:'Transferts, carrières et clubs : le mercato est ouvert.',
      regles:'Stratégie, draft, enchères et mercato comptent.',
      jeux:['Draft XI','Enchères Football','Le mercato'], metrique:'strategie', objectif:6,
      recompense:{ xp:180, pack:'classique', points:80 } },
    { id:'derby', nom:'Derby Challenge', icone:'⚔️', couleur:'#FF5A5F',
      description:'Rivalités footballistiques entre amis.',
      regles:'Duels et parties entre amis font avancer le compteur.',
      jeux:['Duel de joueurs','Bataille des clubs','Roi du terrain'], metrique:'duels', objectif:8,
      recompense:{ xp:180, pack:'classique', embleme:'Flamme du Derby' } },
    { id:'retro', nom:'Retro Football', icone:'📼', couleur:'#F472B6',
      description:'Anciennes générations, maillots et logos d’époque.',
      regles:'Mémoire visuelle et classement chronologique.',
      jeux:['Reconnaissance visuelle','Football Timeline','Blind Ranking'], metrique:'memoire', objectif:5,
      recompense:{ xp:170, points:100, cosmetique:'Cadre Retro' } },
    { id:'ultimate-xi', nom:'Ultimate XI Event', icone:'⭐', couleur:'#7C3AED',
      description:'Construis ton meilleur onze sous contraintes.',
      regles:'Jeux de construction et cartes : composition vérifiée.',
      jeux:['Ultimate XI','Cartes football','Construis ton équipe'], metrique:'strategie', objectif:5,
      recompense:{ xp:190, pack:'premium', titre:'Architecte du XI' } },
  ];
  /* Cycle déterministe : chaque événement dure 7 jours, un actif, un à venir, un passé. */
  function calendrierEvenements(maintenantBrut = new Date()){
    const maintenant = dateValide(maintenantBrut) || new Date();
    const base = debutSemaine(new Date(2026, 0, 5)); // lundi de référence
    const semaine = Math.floor((debutSemaine(maintenant) - base) / (7 * 864e5));
    return EVENEMENTS.map((ev, i) => {
      const decalage = ((i - semaine) % EVENEMENTS.length + EVENEMENTS.length) % EVENEMENTS.length;
      const debut = ajouterJours(debutSemaine(maintenant), decalage === 0 ? 0 : decalage * 7);
      const fin = ajouterJours(debut, 7);
      const statut = decalage === 0 ? 'actif' : 'a-venir';
      return { ...ev, debut:debut.toISOString(), fin:fin.toISOString(), statut,
        tempsRestantMs: Math.max(0, fin - maintenant) };
    }).concat([{ ...EVENEMENTS[((semaine - 1) % EVENEMENTS.length + EVENEMENTS.length) % EVENEMENTS.length],
      debut:ajouterJours(debutSemaine(maintenant), -7).toISOString(),
      fin:debutSemaine(maintenant).toISOString(), statut:'termine', tempsRestantMs:0 }]);
  }

  /* ---------- Générateur configurable ---------- */
  function genererMissions(contexteBrut = {}, maintenantBrut = new Date()){
    const contexte = objet(contexteBrut);
    const maintenant = dateValide(maintenantBrut) || new Date();
    const niveau = entier(contexte.niveau, 1, 999, 1);
    const recentes = new Set(tableau(contexte.missionsRecentes).filter(x => chaine(x,160)));
    const preferees = tableau(contexte.jeuxPreferes).filter(x => chaine(x,120));
    const choisir = (pool, nombre, graine) => {
      const r = rng(hash(graine));
      const notes = pool.map(m => ({ m, score: r()
        + (recentes.has(m.id) ? -2 : 0)                                   // anti-répétition courte période
        + (preferees.some(p => m.metrique.includes(p)) ? 0.35 : 0)        // préférences
        + (m.difficulte <= (niveau >= 7 ? 3 : niveau >= 4 ? 2 : 1) ? 0.2 : -0.6) })); // niveau
      return notes.sort((a,b) => b.score - a.score)
        .slice(0, entier(nombre, 0, 50, 0)).map(x => x.m);
    };
    const facteur = niveau >= 10 ? 1.5 : niveau >= 5 ? 1.25 : 1;         // objectif adapté, jamais impossible
    const jour = jourCle(maintenant), sem = semaineCle(maintenant);
    const quotidiennes = choisir(QUOTIDIENNES, 4, 'jour|' + jour + '|' + chaine(contexte.profilId,120))
      .map(m => ({ ...m, objectif:Math.max(1, Math.round(m.objectif * facteur)),
        periode:jour, debut:debutJour(maintenant).toISOString(),
        expiration:ajouterJours(debutJour(maintenant), 1).toISOString() }));
    const hebdomadaires = choisir(HEBDOMADAIRES, 3, 'sem|' + sem + '|' + chaine(contexte.profilId,120))
      .map(m => ({ ...m, periode:sem, debut:debutSemaine(maintenant).toISOString(),
        expiration:ajouterJours(debutSemaine(maintenant), 7).toISOString() }));
    const semaineIndex = Math.floor((debutSemaine(maintenant) - debutSemaine(new Date(2026,0,5))) / (7*864e5));
    const speciale = { ...SPECIALES[((semaineIndex % SPECIALES.length) + SPECIALES.length) % SPECIALES.length],
      periode:sem, debut:debutSemaine(maintenant).toISOString(),
      expiration:ajouterJours(debutSemaine(maintenant), 7).toISOString() };
    return { quotidiennes, hebdomadaires, speciales:[speciale] };
  }

  /* ---------- Progression depuis événements de jeu fiables ---------- */
  function historiquePeriode(historique, debut, fin){
    const d = dateValide(debut), f = dateValide(fin);
    if (!d || !f) return [];
    return tableau(historique).filter(h => { if (!h || typeof h !== 'object') return false;
      const t = dateValide(h.date); return !!t && t >= d && t < f; });
  }
  function evaluerMission(missionBrut, historique, etatBrut, maintenantBrut = new Date()){
    const mission = objet(missionBrut), etat = etatSain(etatBrut);
    const maintenant = dateValide(maintenantBrut) || new Date();
    const objectif = Math.max(1, nombre(mission.objectif, 1));
    const h = historiquePeriode(historique, mission.debut, mission.expiration);
    const brut = METRIQUES[mission.metrique]
      ? Math.max(0, nombre(METRIQUES[mission.metrique].mesure(h))) : 0;
    const progres = Math.min(objectif, brut);
    const cle = chaine(mission.id,160) + '|' + chaine(mission.periode,60);
    const expiration = dateValide(mission.expiration);
    const expiree = !expiration || maintenant >= expiration;
    const statut = etat.reclamees.includes(cle) ? 'recompense-recuperee'
      : progres >= objectif ? 'terminee'
      : expiree ? 'expiree' : progres > 0 ? 'en-cours' : 'disponible';
    return { ...mission, objectif, progres, statut, cle,
      pct: Math.min(100, Math.max(0, Math.round(100 * progres / objectif))) };
  }

  /* ---------- État local ---------- */
  function etatInitial(){ return { version:1, reclamees:[], historiqueMissions:[], points:0,
    inventaire:[], joursVisite:[], paliersReclames:[], defisAmis:[], missionsAdmin:[],
    evenementsAdmin:[], journal:[], seq:0 }; }
  function reparerRecompense(brut){ const r = objet(brut); const out = {};
    if (nombre(r.xp) > 0) out.xp = Math.min(100000, nombre(r.xp));
    if (nombre(r.points) > 0) out.points = Math.min(100000, nombre(r.points));
    ['pack','badge','titre','embleme','cosmetique'].forEach(k => {
      if (chaine(r[k], 120)) out[k] = chaine(r[k], 120); });
    return out; }
  function reparerEtat(brut){
    const e = objet(brut), base = etatInitial();
    const chaines = (v, max) => [...new Set(tableau(v)
      .filter(x => chaine(x, 220)).map(x => chaine(x, 220)))].slice(0, max);
    return { ...base, ...e, version:1,
      reclamees: chaines(e.reclamees, 3000),
      historiqueMissions: tableau(e.historiqueMissions)
        .filter(m => m && typeof m === 'object')
        .map(m => ({ cle:chaine(m.cle,220), titre:chaine(m.titre,120),
          type:chaine(m.type,40), recompense:reparerRecompense(m.recompense),
          date:dateISO(m.date) || new Date(0).toISOString() }))
        .filter(m => m.cle).slice(0, 500),
      points: Math.max(0, nombre(e.points)),
      inventaire: tableau(e.inventaire).filter(i => i && typeof i === 'object')
        .map(i => ({ type:chaine(i.type,40), valeur:chaine(i.valeur,120),
          source:chaine(i.source,120),
          date:dateISO(i.date) || new Date(0).toISOString() }))
        .filter(i => i.type).slice(0, 500),
      joursVisite: chaines(e.joursVisite, 3000)
        .filter(v => /^\d{4}-\d{2}-\d{2}$/.test(v) && dateValide(v)),
      paliersReclames: chaines(e.paliersReclames, 100),
      defisAmis: tableau(e.defisAmis).filter(d => d && typeof d === 'object')
        .map((d,i) => ({ id:chaine(d.id,140) || 'defi-restaure-' + i,
          nom:chaine(d.nom,60) || 'Défi entre amis',
          metrique:METRIQUES[d.metrique] ? d.metrique : 'parties',
          code:chaine(d.code,40),
          debut:dateISO(d.debut) || new Date(0).toISOString(),
          fin:dateISO(d.fin) || new Date(0).toISOString(),
          participants:[...new Map(tableau(d.participants)
            .filter(x => chaine(x,20).trim())
            .map(x => [chaine(x,20).trim().toLowerCase(), chaine(x,20).trim()])).values()]
            .slice(0,50),
          scoresManuels:Object.fromEntries(Object.entries(objet(d.scoresManuels))
            .slice(0,100).filter(([k]) => chaine(k,20))
            .map(([k,v]) => [chaine(k,20), nombre(v)])) })).slice(0, 100),
      missionsAdmin: tableau(e.missionsAdmin).filter(m => m && typeof m === 'object')
        .map((m,i) => ({ id:chaine(m.id,140) || 'admin-restaure-' + i,
          type:'speciale', titre:chaine(m.titre,80) || 'Mission',
          description:chaine(m.description,160),
          metrique:METRIQUES[m.metrique] ? m.metrique : 'parties',
          objectif:Math.max(1, nombre(m.objectif,1)),
          recompense:reparerRecompense(m.recompense),
          difficulte:entier(m.difficulte,1,3,2), periode:chaine(m.periode,60),
          debut:dateISO(m.debut) || new Date(0).toISOString(),
          expiration:dateISO(m.expiration) || new Date(0).toISOString(),
          publiee:m.publiee !== false })).slice(0, 200),
      evenementsAdmin: tableau(e.evenementsAdmin)
        .filter(x => x && typeof x === 'object').slice(0, 100),
      journal: tableau(e.journal).filter(j => j && typeof j === 'object')
        .map(j => ({ ...j, date:dateISO(j.date) || new Date(0).toISOString(),
          action:chaine(j.action,60), titre:chaine(j.titre,120),
          cle:chaine(j.cle,220), code:chaine(j.code,40) })).slice(0, 200),
      seq: entier(e.seq, 0, 1000000000, 0) };
  }
  function etatSain(etat){
    if (!etat || typeof etat !== 'object') return etatInitial();
    ['reclamees','historiqueMissions','inventaire','joursVisite','paliersReclames',
     'defisAmis','missionsAdmin','evenementsAdmin','journal'].forEach(k => {
      if (!Array.isArray(etat[k])) etat[k] = []; });
    etat.points = Math.max(0, nombre(etat.points));
    etat.seq = entier(etat.seq, 0, 1000000000, 0);
    return etat;
  }
  function restaurer(json){ try { const e = JSON.parse(json);
      if (e && typeof e === 'object' && !Array.isArray(e)) return reparerEtat(e);
    } catch {} return etatInitial(); }
  const serialiser = e => JSON.stringify(e);

  /* Réclamation unique : jamais deux fois la même récompense. */
  function reclamer(etatBrut, missionBrut){
    const etat = etatSain(etatBrut), missionEvaluee = objet(missionBrut);
    if (!chaine(missionEvaluee.cle,220))
      return { ok:false, raison:'mission invalide' };
    if (missionEvaluee.statut !== 'terminee') return { ok:false, raison:'mission non terminée ou déjà récupérée' };
    if (etat.reclamees.includes(missionEvaluee.cle)) return { ok:false, raison:'récompense déjà récupérée' };
    etat.reclamees.push(missionEvaluee.cle);
    const r = reparerRecompense(missionEvaluee.recompense);
    if (r.points) etat.points += r.points;
    ['pack','badge','titre','embleme','cosmetique'].forEach(k => {
      if (r[k]) etat.inventaire.push({ type:k, valeur:r[k],
        source:chaine(missionEvaluee.titre,120), date:new Date().toISOString() }); });
    etat.historiqueMissions.unshift({ cle:missionEvaluee.cle,
      titre:chaine(missionEvaluee.titre,120),
      type:chaine(missionEvaluee.type,40), recompense:r, date:new Date().toISOString() });
    etat.journal.unshift({ date:new Date().toISOString(), action:'recompense', cle:missionEvaluee.cle, recompense:r });
    return { ok:true, recompense:r };
  }

  /* ---------- Séries et régularité (pause jamais punie fort) ---------- */
  function serie(etatBrut, historique, maintenantBrut = new Date()){
    const etat = etatSain(etatBrut);
    const maintenant = dateValide(maintenantBrut) || new Date();
    const jours = new Set([...etat.joursVisite
        .filter(v => /^\d{4}-\d{2}-\d{2}$/.test(chaine(v,10))),
      ...tableau(historique).filter(h => h && typeof h === 'object')
        .map(h => jourCle(h.date)).filter(Boolean)]);
    let actuelle = 0; let curseur = debutJour(maintenant);
    if (!jours.has(jourCle(curseur))) curseur = ajouterJours(curseur, -1); // aujourd'hui pas encore joué : série intacte
    while (jours.has(jourCle(curseur))){ actuelle++; curseur = ajouterJours(curseur, -1); }
    const triees = [...jours].sort(); let meilleure = 0, c = 0, prec = null;
    triees.forEach(j => { c = (prec && (new Date(j) - new Date(prec)) === 864e5) ? c + 1 : 1;
      meilleure = Math.max(meilleure, c); prec = j; });
    const paliers = [3,7,14,30,60,100].map(n => ({ jours:n, atteint:meilleure >= n,
      recompense:{ xp:n * 10, ...(n >= 14 ? { pack:'classique' } : {}) },
      reclame:etat.paliersReclames.includes('serie-' + n) }));
    return { actuelle, meilleure, joursActifs:jours.size, paliers,
      historique:[...jours].sort().slice(-30) };
  }
  function reclamerPalier(etatBrut, sBrut, nBrut){
    const etat = etatSain(etatBrut), s = objet(sBrut), n = entier(nBrut,0,10000,0);
    const p = tableau(s.paliers).find(x => x && x.jours === n);
    if (!p || !p.atteint || p.reclame) return { ok:false, raison:'palier non atteint ou déjà récupéré' };
    etat.paliersReclames.push('serie-' + n);
    p.recompense = reparerRecompense(p.recompense);
    if (p.recompense.pack) etat.inventaire.push({ type:'pack', valeur:p.recompense.pack,
      source:'Série de ' + n + ' jours', date:new Date().toISOString() });
    etat.journal.unshift({ date:new Date().toISOString(), action:'palier-serie', jours:n, recompense:p.recompense });
    return { ok:true, recompense:p.recompense };
  }

  /* ---------- Communauté : contribution locale réelle, jamais faux total ---------- */
  function objectifCommunautaire(historique, maintenantBrut = new Date()){
    const maintenant = dateValide(maintenantBrut) || new Date();
    const ev = calendrierEvenements(maintenant).find(e => e.statut === 'actif');
    const h = historiquePeriode(historique, ev.debut, ev.fin);
    /* Anti-répétition : max 20 contributions comptées par jour et par appareil. */
    const parJour = {};
    h.forEach(x => { const j = jourCle(x.date); parJour[j] = (parJour[j] || 0) + 1; });
    const contribution = Object.values(parJour).reduce((a,n) => a + Math.min(20, n), 0);
    return { evenement:ev.nom, objectifLocal:50, contribution,
      pct:Math.min(100, Math.round(100 * contribution / 50)),
      recompense:{ xp:100, pack:'classique' },
      note:'Contribution de cet appareil uniquement. Le total communautaire réel et la récompense collective arriveront avec le serveur Supabase : aucun chiffre inventé.' };
  }

  /* ---------- Défis entre amis (local, code d’invitation) ---------- */
  function creerDefiAmi(etatBrut, optsBrut, maintenantBrut = new Date()){
    const etat = etatSain(etatBrut), opts = objet(optsBrut);
    const maintenant = dateValide(maintenantBrut) || new Date();
    const nom = chaine(opts.nom,60).trim(), metrique = opts.metrique;
    if (!nom || !METRIQUES[metrique]) return { ok:false, raison:'nom et métrique valides requis' };
    const code = 'AMI-' + hash(nom + maintenant.getTime()).toString(36).toUpperCase().slice(0, 6);
    const defi = { id:'defi-' + (++etat.seq), nom, metrique, code,
      debut:maintenant.toISOString(),
      fin:ajouterJours(maintenant, entier(opts.dureeJours,1,30,7)).toISOString(),
      participants:[...new Map(tableau(opts.participants)
        .filter(x => chaine(x,20).trim())
        .map(x => [chaine(x,20).trim().toLowerCase(), chaine(x,20).trim()])).values()]
        .slice(0,50),
      scoresManuels:{} };
    etat.defisAmis.unshift(defi);
    etat.journal.unshift({ date:maintenant.toISOString(), action:'defi-ami-cree', code });
    return { ok:true, defi };
  }
  function classementDefiAmi(defiBrut, historique, pseudo){
    const defi = objet(defiBrut);
    const h = historiquePeriode(historique, defi.debut, defi.fin);
    const mesure = METRIQUES[defi.metrique]
      ? Math.max(0, nombre(METRIQUES[defi.metrique].mesure(h))) : 0;
    const lignes = tableau(defi.participants).filter(p => chaine(p,20)).map(p => ({ pseudo:p,
      score: p === pseudo ? mesure : nombre(objet(defi.scoresManuels)[p]),
      source: p === pseudo ? 'parties validées sur cet appareil' : 'score saisi localement' }));
    return lignes.sort((a,b) => b.score - a.score || a.pseudo.localeCompare(b.pseudo));
  }

  /* ---------- Admin : missions fixes, événements, équilibre ---------- */
  function creerMissionAdmin(etatBrut, optsBrut, maintenantBrut = new Date()){
    const etat = etatSain(etatBrut), opts = objet(optsBrut);
    const maintenant = dateValide(maintenantBrut) || new Date();
    const titre = chaine(opts.titre,80).trim(), metrique = opts.metrique;
    const objectif = nombre(opts.objectif, NaN);
    if (!titre || !METRIQUES[metrique] || !(objectif > 0))
      return { ok:false, raison:'titre, métrique et objectif valides requis' };
    const m = { id:'admin-' + (++etat.seq), type:'speciale', titre,
      description:chaine(opts.description,160),
      metrique, objectif:Math.min(100000, objectif),
      recompense:{ xp:Math.min(100000, Math.max(0, nombre(opts.xp, 50))) }, difficulte:2,
      periode:'admin-' + jourCle(maintenant), debut:maintenant.toISOString(),
      expiration: dateISO(opts.expiration) || ajouterJours(maintenant, 7).toISOString(),
      publiee:opts.publiee !== false };
    etat.missionsAdmin.unshift(m);
    etat.journal.unshift({ date:maintenant.toISOString(), action:'mission-admin', titre, publiee:m.publiee });
    return { ok:true, mission:m };
  }
  function apercuMission(mBrut){ const m = objet(mBrut);
    return { titre:chaine(m.titre,80),
      objectifTexte:Math.max(1,nombre(m.objectif,1)) + ' '
        + (METRIQUES[m.metrique]?.nom || chaine(m.metrique,40)),
      recompenseTexte:Object.entries(reparerRecompense(m.recompense))
        .map(([k,v]) => k + ' : ' + v).join(' · '),
      expiration:dateISO(m.expiration) }; }
  function statistiques(etatBrut, missionsBrut){
    const etat = etatSain(etatBrut);
    const missionsEvaluees = tableau(missionsBrut).filter(m => m && typeof m === 'object');
    const total = missionsEvaluees.length;
    const terminees = missionsEvaluees.filter(m => ['terminee','recompense-recuperee'].includes(m.statut)).length;
    const malEquilibrees = missionsEvaluees.filter(m =>
      (m.statut === 'expiree' && nombre(m.progres) === 0)
      || (nombre(m.pct) === 100 && m.type === 'quotidienne' && nombre(m.objectif) <= 1))
      .map(m => chaine(m.titre,80));
    return { total, terminees, taux: total ? Math.round(100 * terminees / total) : 0,
      reclamees:etat.reclamees.length, points:etat.points, malEquilibrees };
  }

  const CONTRAT_ONLINE = { serveur:'Supabase (à brancher)',
    garanties:['progression calculée côté serveur depuis événements de jeu signés',
      'réclamation atomique anti-double','total communautaire réel agrégé serveur',
      'anti-fraude : plafond de contributions, détection d’activités anormales',
      'fuseaux horaires par profil, reprise après déconnexion'] };

  const api = { METRIQUES, QUOTIDIENNES, HEBDOMADAIRES, SPECIALES, EVENEMENTS, CONTRAT_ONLINE,
    jourCle, semaineCle, debutSemaine, genererMissions, calendrierEvenements, evaluerMission,
    etatInitial, restaurer, serialiser, reclamer, serie, reclamerPalier,
    objectifCommunautaire, creerDefiAmi, classementDefiAmi, creerMissionAdmin,
    apercuMission, statistiques, reparerEtat };
  if (typeof document === 'undefined') return api;

  /* ---------- UI navigateur ---------- */
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const CLE = 'emovie-missions-v1';
  let brut = null; try { brut = localStorage.getItem(CLE); } catch {}
  let etat = restaurer(brut || 'null');
  try { const lu = JSON.parse(brut || 'null');
    if (brut && (!lu || typeof lu !== 'object' || Array.isArray(lu) || lu.version !== 1))
      localStorage.setItem(CLE + ':quarantaine', brut);
  } catch { try { if (brut) localStorage.setItem(CLE + ':quarantaine', brut); } catch {} }
  const sauver = () => { try { localStorage.setItem(CLE, serialiser(etat)); return true; }
    catch { return false; } };
  const aujourdhui = jourCle(new Date());
  if (!etat.joursVisite.includes(aujourdhui)){ etat.joursVisite.push(aujourdhui); sauver(); }
  let onglet = 'jour';

  function contexte(){
    let soc = { historique:[], profil:{} };
    try { const lu = JSON.parse(localStorage.getItem('qiduel-social-v1') || 'null');
      if (lu && typeof lu === 'object' && !Array.isArray(lu)) soc = lu; } catch {}
    const historique = tableau(soc.historique).filter(h => h && typeof h === 'object');
    const xp = historique.reduce((a,h) => a + Math.max(0, nombre(h.xp)), 0);
    const niveau = window.QIDUEL_PROG
      ? entier(window.QIDUEL_PROG.niveau(xp), 1, 999, 1) : 1;
    const compteJeux = {};
    historique.forEach(h => { const id = chaine(h.jeuId,120);
      if (id) compteJeux[id] = (compteJeux[id] || 0) + 1; });
    const preferes = Object.entries(compteJeux).sort((a,b) => b[1] - a[1]).slice(0,3).map(x => x[0]);
    return { historique, profil:objet(soc.profil), niveau, preferes };
  }
  function missionsActuelles(){
    const c = contexte(), maintenant = new Date();
    const recentes = etat.historiqueMissions.slice(0, 12)
      .map(m => chaine(objet(m).cle,220).split('|')[0]).filter(Boolean);
    const gen = genererMissions({ niveau:c.niveau, historique:c.historique,
      profilId:chaine(c.profil.idPublic,120) || chaine(c.profil.pseudo,20),
      jeuxPreferes:c.preferes,
      missionsRecentes:recentes }, maintenant);
    const admin = etat.missionsAdmin.filter(m => m.publiee);
    const toutes = [...gen.quotidiennes, ...gen.hebdomadaires, ...gen.speciales, ...admin];
    return { c, maintenant, gen,
      evaluees: toutes.map(m => evaluerMission(m, c.historique, etat, maintenant)) };
  }
  function texteRecompense(r){ return Object.entries(reparerRecompense(r)).map(([k,v]) =>
    k === 'xp' ? '+' + v + ' XP' : k === 'points' ? '+' + v + ' points collection'
    : k === 'pack' ? 'Pack ' + v : k + ' : ' + v).join(' · '); }
  function carteMission(m){
    const statutTexte = { 'disponible':'Disponible', 'en-cours':'En cours', 'terminee':'Terminée ✅',
      'recompense-recuperee':'Récompense récupérée', 'expiree':'Expirée' }[m.statut];
    return `<div class="comp-tournoi"><b>${esc(m.titre)}</b>
      <p class="salon-note">${esc(m.description)}<br>
      Objectif : ${Math.max(1,nombre(m.objectif,1))} ${esc(METRIQUES[m.metrique]?.nom || chaine(m.metrique,40))} ·
      Récompense annoncée : ${esc(texteRecompense(m.recompense))}<br>
      Expire le ${dateISO(m.expiration) ? new Date(m.expiration).toLocaleString('fr-FR') : 'date inconnue'} · ${esc(statutTexte || m.statut)}</p>
      <div class="prog-barre" role="progressbar" aria-valuenow="${entier(m.pct,0,100,0)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${entier(m.pct,0,100,0)}%"></i></div>
      <p class="salon-note">${Math.max(0,nombre(m.progres))}/${Math.max(1,nombre(m.objectif,1))} (${entier(m.pct,0,100,0)} %)</p>
      ${m.statut === 'terminee' ? `<button class="btn btn-principal" type="button" data-reclamer="${esc(m.cle)}">Récupérer ma récompense</button>` : ''}
    </div>`;
  }
  function appliquerRecompense(rBrut, source){
    const r = reparerRecompense(rBrut);
    if (r.xp && window.QIDUEL_PROG){
      try { const prog = objet(window.QIDUEL_PROG.etat());
        prog.journalXP = tableau(prog.journalXP);
        prog.journalXP.unshift({ date:new Date().toISOString(), xp:r.xp,
          raison:'mission ' + chaine(source,120) });
        localStorage.setItem('qiduel-progression-v1', JSON.stringify(prog));
      } catch {}
    }
    if (r.pack){
      try { const lu = JSON.parse(localStorage.getItem('emovie-cartes-v1') || 'null');
        const cartes = lu && typeof lu === 'object' && !Array.isArray(lu) ? lu : {};
        if (!cartes.collection || typeof cartes.collection !== 'object'
          || Array.isArray(cartes.collection)) cartes.collection = {};
        cartes.packs = tableau(cartes.packs);
        cartes.seq = entier(cartes.seq,0,1000000000,0) + 1;
        cartes.packs.push({ id:'pack-mission-' + Date.now() + '-' + cartes.seq,
          type:r.pack, source:chaine(source,80), recuLe:new Date().toISOString() });
        localStorage.setItem('emovie-cartes-v1', JSON.stringify(cartes));
      } catch {}
    }
  }
  function ouvrir(){
    let f = $('#feuille-missions');
    if (!f){ f = document.createElement('section'); f.className = 'feuille feuille-large';
      f.id = 'feuille-missions'; f.setAttribute('aria-labelledby','t-missions'); document.body.appendChild(f); }
    const { c, maintenant, evaluees } = missionsActuelles();
    const s = serie(etat, c.historique, maintenant);
    const evs = calendrierEvenements(maintenant);
    const comm = objectifCommunautaire(c.historique, maintenant);
    const parType = t => evaluees.filter(m => m.type === t);
    let corps = '';
    if (onglet === 'jour') corps = `<h3>🎯 Missions du jour</h3>` + parType('quotidienne').map(carteMission).join('')
      + `<h3>🔥 Série de régularité</h3><p class="salon-note">Série actuelle : <b>${s.actuelle} jour(s)</b> ·
        meilleure : ${s.meilleure} · jours actifs : ${s.joursActifs}. Une pause ne casse rien définitivement :
        la régularité motive, elle n’oblige pas.</p>`
      + s.paliers.map(p => `<div class="ami-ligne"><span>${p.atteint ? '✅' : '🔒'} Palier ${p.jours} jours
        <small>${esc(texteRecompense(p.recompense))}</small></span>
        ${p.atteint && !p.reclame ? `<button class="btn btn-local" type="button" data-palier="${p.jours}">Récupérer</button>` : ''}</div>`).join('');
    else if (onglet === 'semaine') corps = `<h3>📅 Missions hebdomadaires</h3>` + parType('hebdomadaire').map(carteMission).join('')
      + `<h3>🌟 Mission spéciale de la semaine</h3>` + parType('speciale').map(carteMission).join('');
    else if (onglet === 'evenements') corps = `<h3>🎉 Événements</h3>` + evs.map(ev => {
        const m = evaluerMission({ id:'ev-' + ev.id, type:'evenement', titre:ev.nom,
          description:ev.description, metrique:ev.metrique, objectif:ev.objectif,
          recompense:ev.recompense, periode:jourCle(ev.debut), debut:ev.debut, expiration:ev.fin },
          c.historique, etat, maintenant);
        const jours = Math.ceil(ev.tempsRestantMs / 864e5);
        return `<div class="comp-tournoi" style="border-left:6px solid ${/^#[0-9a-fA-F]{3,8}$/.test(chaine(ev.couleur,10)) ? ev.couleur : '#7C3AED'}">
          <b>${esc(ev.icone)} ${esc(ev.nom)}</b> <small>${ev.statut === 'actif' ? 'EN COURS · encore ' + jours + ' jour(s)'
            : ev.statut === 'a-venir' ? 'À venir le ' + (dateISO(ev.debut) ? new Date(ev.debut).toLocaleDateString('fr-FR') : 'date inconnue') : 'Terminé'}</small>
          <p class="salon-note">${esc(ev.description)}<br>${esc(ev.regles)}<br>
          Jeux associés : ${ev.jeux.map(esc).join(' · ')}<br>
          ${dateISO(ev.debut) ? new Date(ev.debut).toLocaleDateString('fr-FR') : '—'} → ${dateISO(ev.fin) ? new Date(ev.fin).toLocaleDateString('fr-FR') : '—'}
          (ton fuseau) · Récompense : ${esc(texteRecompense(ev.recompense))}</p>
          ${ev.statut === 'actif' ? `<div class="prog-barre"><i style="width:${entier(m.pct,0,100,0)}%"></i></div>
            <p class="salon-note">${m.progres}/${m.objectif} ${esc(METRIQUES[ev.metrique].nom)}</p>
            ${m.statut === 'terminee' ? `<button class="btn btn-principal" type="button" data-reclamer-ev="${esc(ev.id)}">Récupérer la récompense d’événement</button>` : ''}` : ''}
        </div>`; }).join('');
    else if (onglet === 'communaute') corps = `<h3>🌍 Objectif communautaire</h3>
      <div class="comp-tournoi"><b>${esc(comm.evenement)}</b>
      <p class="salon-note">Ta contribution sur cet appareil : <b>${comm.contribution}/${comm.objectifLocal}</b>
      défis cette semaine (plafond anti-répétition 20/jour). Récompense visée : ${esc(texteRecompense(comm.recompense))}.</p>
      <div class="prog-barre"><i style="width:${entier(comm.pct,0,100,0)}%"></i></div>
      <p class="salon-note">${esc(comm.note)}</p></div>`;
    else if (onglet === 'amis') corps = `<h3>👥 Défis entre amis</h3>
      <form id="form-defi-ami" class="salon-form">
        <label>Nom du défi<input name="nom" required maxlength="60" placeholder="Défi du week-end"></label>
        <label>Métrique<select name="metrique">${Object.entries(METRIQUES).map(([id,m]) =>
          `<option value="${id}">${esc(m.nom)}</option>`).join('')}</select></label>
        <label>Durée (jours)<input name="duree" type="number" min="1" max="30" value="7"></label>
        <label>Participants (séparés par des virgules)<input name="participants" placeholder="Toi, Ami1, Ami2"></label>
        <button class="btn btn-principal" type="submit">Créer le défi privé</button></form>`
      + etat.defisAmis.map(d => `<div class="comp-tournoi"><b>${esc(d.nom)}</b>
          <p class="salon-note">Code d’invitation : <b>${esc(d.code)}</b> · ${esc(METRIQUES[d.metrique]?.nom || d.metrique)} ·
          jusqu’au ${dateISO(d.fin) ? new Date(d.fin).toLocaleDateString('fr-FR') : 'date inconnue'}</p>
          ${classementDefiAmi(d, c.historique, c.profil.pseudo).map((l,i) =>
            `<div class="ami-ligne"><span>${i+1}. ${esc(l.pseudo)} <small>${esc(l.source)}</small></span><b>${nombre(l.score)}</b></div>`).join('')}
          <button class="btn btn-local" type="button" data-copier-defi="${esc(d.code)}">Copier le code à partager</button></div>`).join('');
    else if (onglet === 'historique') corps = `<h3>🗂️ Historique des missions</h3>`
      + (etat.historiqueMissions.length ? etat.historiqueMissions.map(m =>
          `<div class="ami-ligne"><span>✅ <b>${esc(m.titre)}</b> <small>${esc(m.type)} ·
          ${dateISO(m.date) ? new Date(m.date).toLocaleDateString('fr-FR') : 'date inconnue'}</small></span><b>${esc(texteRecompense(m.recompense))}</b></div>`).join('')
        : '<p class="salon-note">Aucune mission récupérée pour l’instant. Termine une mission du jour pour commencer ton historique.</p>')
      + `<p class="salon-note">Points de collection missions : <b>${Math.max(0,nombre(etat.points))}</b> ·
        Inventaire : ${etat.inventaire.length ? etat.inventaire.map(i => esc(i.type + ' ' + i.valeur)).join(', ') : 'vide'}</p>`;
    else if (onglet === 'admin'){ const st = statistiques(etat, evaluees);
      corps = `<h3>🛠️ Administration des missions</h3>
      <p class="salon-note">Missions actives : ${st.total} · terminées : ${st.terminees} (${st.taux} %) ·
      récompenses récupérées : ${st.reclamees} · points distribués : ${st.points}
      ${st.malEquilibrees.length ? '<br>⚠️ Possiblement mal équilibrées : ' + st.malEquilibrees.map(esc).join(', ') : ''}</p>
      <form id="form-mission-admin" class="salon-form">
        <label>Titre<input name="titre" required maxlength="80"></label>
        <label>Description<input name="description" maxlength="160"></label>
        <label>Métrique<select name="metrique">${Object.entries(METRIQUES).map(([id,m]) =>
          `<option value="${id}">${esc(m.nom)}</option>`).join('')}</select></label>
        <label>Objectif<input name="objectif" type="number" min="1" value="3" required></label>
        <label>Récompense XP<input name="xp" type="number" min="0" value="60"></label>
        <label>Expiration<input name="expiration" type="date"></label>
        <label class="case"><input type="checkbox" name="publiee" checked> Publier immédiatement (sinon prévisualisation)</label>
        <button class="btn btn-principal" type="submit">Créer la mission</button></form>`
      + etat.missionsAdmin.map(m => { const a = apercuMission(m);
          return `<div class="comp-tournoi"><b>${esc(a.titre)}</b> <small>${m.publiee ? 'publiée' : 'brouillon'}</small>
          <p class="salon-note">Aperçu : ${esc(a.objectifTexte)} · ${esc(a.recompenseTexte)} ·
          expire ${dateISO(a.expiration) ? new Date(a.expiration).toLocaleDateString('fr-FR') : 'date inconnue'}</p>
          <button class="btn btn-local" type="button" data-basculer-admin="${esc(m.id)}">${m.publiee ? 'Désactiver' : 'Publier'}</button></div>`; }).join('')
      + `<p class="salon-note">En ligne : ${esc(CONTRAT_ONLINE.serveur)} — ${CONTRAT_ONLINE.garanties.map(esc).join(' ; ')}.</p>`; }

    f.innerHTML = `<h2 id="t-missions">🎯 Missions & événements football</h2>
      <p class="salon-note">Niveau ${c.niveau} · série ${s.actuelle} jour(s) · progression depuis tes parties validées,
      récompenses annoncées avant, récupérables une seule fois.</p>
      <div class="comp-onglets">${[['jour','🎯 Jour'],['semaine','📅 Semaine'],['evenements','🎉 Événements'],
        ['communaute','🌍 Communauté'],['amis','👥 Amis'],['historique','🗂️ Historique'],['admin','🛠️ Admin']]
        .map(([id,nom]) => `<button type="button" data-onglet-missions="${id}" ${onglet===id?'aria-current="true"':''}>${nom}</button>`).join('')}</div>
      ${corps}
      <button class="fermer" type="button" data-fermer-missions>Fermer</button>`;
    if (window.ouvrirFeuille) window.ouvrirFeuille('feuille-missions');
    else { f.classList.add('ouvert'); $('#fond')?.classList.add('ouvert'); }

    f.querySelector('[data-fermer-missions]').onclick = () =>
      { f.classList.remove('ouvert'); $('#fond')?.classList.remove('ouvert'); };
    f.querySelectorAll('[data-onglet-missions]').forEach(b =>
      b.onclick = () => { onglet = b.dataset.ongletMissions; ouvrir(); });
    const reclamerMission = cle => {
      const m = missionsActuelles().evaluees.find(x => x.cle === cle);
      if (!m) return;
      const res = reclamer(etat, m);
      if (res.ok){ appliquerRecompense(res.recompense, m.titre); sauver();
        window.QIDUEL_NOTIFS?.recevoir({ type:'defi-termine', cle:'mission017|' + cle,
          titre:'Mission terminée : ' + m.titre, texte:texteRecompense(res.recompense),
          action:{ kind:'ouvrir-profil' } });
        window.toast?.('Récompense récupérée : ' + texteRecompense(res.recompense)); }
      ouvrir();
    };
    f.querySelectorAll('[data-reclamer]').forEach(b => b.onclick = () => reclamerMission(b.dataset.reclamer));
    f.querySelectorAll('[data-reclamer-ev]').forEach(b => b.onclick = () => {
      const ev = calendrierEvenements(new Date()).find(e => e.id === b.dataset.reclamerEv);
      const m = evaluerMission({ id:'ev-' + ev.id, type:'evenement', titre:ev.nom, description:ev.description,
        metrique:ev.metrique, objectif:ev.objectif, recompense:ev.recompense,
        periode:jourCle(ev.debut), debut:ev.debut, expiration:ev.fin }, contexte().historique, etat, new Date());
      const res = reclamer(etat, m);
      if (res.ok){ appliquerRecompense(res.recompense, ev.nom); sauver();
        window.toast?.('Récompense d’événement récupérée : ' + texteRecompense(res.recompense)); }
      ouvrir();
    });
    f.querySelectorAll('[data-palier]').forEach(b => b.onclick = () => {
      const res = reclamerPalier(etat, serie(etat, contexte().historique), Number(b.dataset.palier));
      if (res.ok){ appliquerRecompense(res.recompense, 'Série'); sauver();
        window.toast?.('Palier de série : ' + texteRecompense(res.recompense)); }
      ouvrir();
    });
    const formAmi = f.querySelector('#form-defi-ami');
    if (formAmi) formAmi.onsubmit = e => { e.preventDefault();
      const fd = new FormData(formAmi);
      const participants = String(fd.get('participants') || '').split(',').map(x => x.trim()).filter(Boolean);
      const pseudo = contexte().profil.pseudo;
      if (pseudo && !participants.includes(pseudo)) participants.unshift(pseudo);
      const res = creerDefiAmi(etat, { nom:String(fd.get('nom')), metrique:String(fd.get('metrique')),
        dureeJours:Number(fd.get('duree')), participants });
      if (res.ok){ sauver(); window.toast?.('Défi créé, code ' + res.defi.code); }
      ouvrir(); };
    f.querySelectorAll('[data-copier-defi]').forEach(b => b.onclick = () => {
      navigator.clipboard?.writeText('Rejoins mon défi eMovie : The Game, code ' + b.dataset.copierDefi);
      window.toast?.('Code copié, partage-le à tes amis'); });
    const formAdmin = f.querySelector('#form-mission-admin');
    if (formAdmin) formAdmin.onsubmit = e => { e.preventDefault();
      const fd = new FormData(formAdmin);
      const exp = fd.get('expiration') ? new Date(String(fd.get('expiration')) + 'T23:59:59').toISOString() : null;
      const res = creerMissionAdmin(etat, { titre:String(fd.get('titre')),
        description:String(fd.get('description') || ''), metrique:String(fd.get('metrique')),
        objectif:Number(fd.get('objectif')), xp:Number(fd.get('xp')), expiration:exp,
        publiee:!!fd.get('publiee') });
      if (res.ok){ sauver(); window.toast?.('Mission ' + (res.mission.publiee ? 'publiée' : 'en brouillon')); }
      ouvrir(); };
    f.querySelectorAll('[data-basculer-admin]').forEach(b => b.onclick = () => {
      const m = etat.missionsAdmin.find(x => x.id === b.dataset.basculerAdmin);
      if (m){ m.publiee = !m.publiee;
        etat.journal.unshift({ date:new Date().toISOString(), action:m.publiee ? 'publier' : 'desactiver', titre:m.titre });
        sauver(); }
      ouvrir(); });
  }
  api.ouvrir = ouvrir; api.etat = () => etat;
  return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = EMOVIE_MISSIONS;
if (typeof window !== 'undefined') window.EMOVIE_MISSIONS = EMOVIE_MISSIONS;

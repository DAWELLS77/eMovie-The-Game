'use strict';
/* eMovie : The Game — PROMPT 015 : tournois et championnats football.
   Local réel hors ligne, sauvegarde sur l'appareil. Online = contrat
   Supabase ci-dessous, aucun faux salon ni faux classement mondial.
   Étend les tournois du PROMPT 010 (competitif.js) sans les casser. */
const EMOVIE_COMPETITIONS = (() => {
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const FORMATS = {
    'elimination': { nom: 'Élimination directe', icone: '⚔️', min: 2, max: 64, nul: false,
      description: 'Huitièmes, quarts, demi-finales, finale, petite finale facultative. Une défaite élimine.' },
    'championnat': { nom: 'Championnat', icone: '🏟️', min: 3, max: 24, nul: true,
      description: 'Journées successives, tous contre tous, classement général aux points.' },
    'ligue-privee': { nom: 'Ligue privée', icone: '🔐', min: 3, max: 32, nul: true,
      description: 'Ta ligue entre amis : nom, emblème, code d’invitation, règlement maison, classement privé.' },
    'battle-royale': { nom: 'Battle Royale', icone: '👑', min: 4, max: 32, nul: false,
      description: 'Tous jouent chaque manche, les moins bons sont éliminés progressivement.' },
    'suisse': { nom: 'Tournoi suisse', icone: '♟️', min: 4, max: 64, nul: true,
      description: 'Adversaires de niveau similaire à chaque ronde, confrontations répétées évitées.' },
    'equipes': { nom: 'Tournoi par équipes', icone: '🛡️', min: 2, max: 16, nul: true,
      description: 'Équipes avec capitaines, invitations, remplacements, classement collectif.' },
    'hebdomadaire': { nom: 'Compétition hebdomadaire', icone: '📅', min: 2, max: 64, nul: true,
      description: 'Édition chaque semaine : défis, classement temporaire, récompenses, historique des éditions.' },
  };
  const MODELES = [
    { id: 'coupe-amis', nom: '🏆 Coupe entre amis', format: 'elimination', petiteFinale: true, manches: 5, difficulte: 2 },
    { id: 'ligue-soiree', nom: '🌙 Ligue de soirée', format: 'ligue-privee', visibilite: 'prive', manches: 5, difficulte: 1 },
    { id: 'championnat-long', nom: '🏟️ Championnat de saison', format: 'championnat', manches: 7, difficulte: 2, dureeJours: 70 },
    { id: 'royale-rapide', nom: '👑 Battle Royale express', format: 'battle-royale', manches: 3, difficulte: 1 },
    { id: 'suisse-serieux', nom: '♟️ Suisse des connaisseurs', format: 'suisse', manches: 5, difficulte: 3 },
    { id: 'equipes-corail-cyan', nom: '🛡️ Corail contre Cyan', format: 'equipes', manches: 5, difficulte: 2 },
    { id: 'defi-semaine', nom: '📅 Défi de la semaine', format: 'hebdomadaire', manches: 5, difficulte: 2, dureeJours: 7 },
  ];
  const STATUTS_MATCH = ['a-venir', 'en-attente', 'en-cours', 'termine', 'reporte', 'annule', 'conteste'];
  const DEPARTAGES = ['victoires', 'difference', 'direct', 'cumul', 'secondaire'];
  const TYPES_NOTIF = ['invitation', 'inscription', 'debut-imminent', 'nouvelle-journee', 'resultat',
    'classement', 'qualification', 'elimination', 'finale', 'recompense'];
  const CONTRAT_ONLINE = { implemente: false, serveur: 'Supabase (2e projet gratuit, à brancher)',
    rpc: ['competition_creer', 'competition_inscrire', 'competition_demarrer', 'match_resultat',
      'match_contester', 'competition_classement'],
    garanties: ['inscription anti-double par contrainte unique', 'résultats validés côté serveur, jamais le navigateur',
      'synchronisation Realtime des matchs et du classement', 'reconnexion par instantané autorisé',
      'abandons et absences selon le règlement verrouillé', 'anti-fraude : scores bornés, intentions idempotentes',
      'contestation avec gel du match et examen tracé'] };

  function etatInitial() { return { version: 1, competitions: [], seq: 0, journalAdmin: [],
    prefsNotifs: Object.fromEntries(TYPES_NOTIF.map(t => [t, true])) }; }
  const codeInvitation = (etat) => { const alpha = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let c = '';
    do { c = Array.from({ length: 6 }, () => alpha[Math.floor(Math.random() * alpha.length)]).join(''); }
    while (etat.competitions.some(x => x.code === c && x.statut !== 'terminee')); return c; };
  const trouver = (etat, id) => etat.competitions.find(c => c.id === id) || null;
  function journaliser(comp, type, texte, par) {
    comp.journal.unshift({ date: new Date().toISOString(), type, texte, par: par || 'système' });
    comp.journal = comp.journal.slice(0, 200); }
  function notifier(etat, comp, type, titre, texte) {
    if (etat.prefsNotifs && etat.prefsNotifs[type] === false) return null;
    const n = { type, competitionId: comp.id, titre, texte, date: new Date().toISOString() };
    comp.notifications.unshift(n); comp.notifications = comp.notifications.slice(0, 100); return n; }

  function creerCompetition(etat, opts = {}) {
    const format = FORMATS[opts.format] ? opts.format : 'elimination';
    const modele = MODELES.find(m => m.id === opts.modele) || {};
    const participants = [...new Set((opts.participants || []).map(p => String(p).trim()).filter(Boolean))];
    const equipes = (opts.equipes || []).map(e => ({ nom: String(e.nom || 'Équipe').slice(0, 24),
      capitaine: e.capitaine || (e.membres || [])[0] || null,
      membres: [...new Set((e.membres || []).map(m => String(m).trim()).filter(Boolean))],
      invites: [...(e.invites || [])] }));
    const comp = {
      id: 'comp-' + Date.now() + '-' + (++etat.seq),
      nom: String(opts.nom || modele.nom || 'Compétition eMovie').slice(0, 40),
      description: String(opts.description || '').slice(0, 240),
      embleme: opts.embleme || FORMATS[format].icone, format,
      visibilite: opts.visibilite || modele.visibilite || (format === 'ligue-privee' ? 'prive' : 'public'),
      code: codeInvitation(etat),
      maxParticipants: Math.min(FORMATS[format].max, Math.max(FORMATS[format].min, opts.maxParticipants || 16)),
      dureeJours: opts.dureeJours || modele.dureeJours || 14,
      debut: opts.debut || new Date().toISOString(),
      fin: opts.fin || new Date(Date.now() + (opts.dureeJours || modele.dureeJours || 14) * 864e5).toISOString(),
      jeuxAutorises: opts.jeuxAutorises && opts.jeuxAutorises.length ? opts.jeuxAutorises : ['quiz-foot-express'],
      jeuId: opts.jeuId || (opts.jeuxAutorises || [])[0] || 'quiz-foot-express',
      difficulte: Math.min(3, Math.max(1, opts.difficulte || modele.difficulte || 1)),
      tempsMancheSec: opts.tempsMancheSec || 30, manches: opts.manches || modele.manches || 5,
      petiteFinale: opts.petiteFinale ?? modele.petiteFinale ?? false,
      edition: opts.edition || 1, organisateur: opts.organisateur || participants[0] || 'Organisateur',
      regles: { pointsVictoire: 3, pointsNul: 1, pointsDefaite: 0,
        departages: (opts.departages || DEPARTAGES).filter(d => DEPARTAGES.includes(d)),
        abandon: 'forfait du match, jamais pour fermeture de l’app',
        delaiReponseSec: opts.tempsMancheSec || 30, penalites: 'abandon répété : exclusion par l’admin, tracée',
        qualification: format === 'elimination' ? 'victoire obligatoire, pas de nul' : 'classement aux points',
        remplacement: 'équipes : remplacement par le capitaine avant le match, tracé',
        ...(opts.regles || {}) },
      statut: 'inscriptions', participants, equipes, matchs: [], discussions: [], journal: [],
      notifications: [], signalements: [], rangsPrecedents: {}, vainqueur: null,
      recompenses: null, version: 0, creeLe: new Date().toISOString(), suspendue: false,
    };
    if (!comp.regles.departages.length) comp.regles.departages = [...DEPARTAGES];
    journaliser(comp, 'creation', 'Compétition créée, règlement visible avant inscription', comp.organisateur);
    etat.competitions.unshift(comp);
    return { ok: true, competition: comp };
  }
  /* Règles visibles avant inscription, verrouillées après le début.
     Modification exceptionnelle : tracée et communiquée aux participants. */
  function modifierRegles(etat, compId, patch, par, exceptionnel) {
    const comp = trouver(etat, compId); if (!comp) return { ok: false, raison: 'compétition introuvable' };
    if (comp.statut !== 'inscriptions' && !exceptionnel)
      return { ok: false, raison: 'règlement verrouillé depuis le début de la compétition' };
    Object.assign(comp.regles, patch || {});
    journaliser(comp, 'reglement', (exceptionnel ? 'Modification exceptionnelle du règlement : ' : 'Règlement ajusté avant début : ')
      + Object.keys(patch || {}).join(', '), par);
    if (exceptionnel) notifier(etat, comp, 'classement', 'Règlement modifié', comp.nom + ' : modification exceptionnelle communiquée à tous.');
    comp.version++; return { ok: true, competition: comp };
  }
  function inscrire(etat, compId, pseudo, code) {
    const comp = trouver(etat, compId); if (!comp) return { ok: false, raison: 'compétition introuvable' };
    pseudo = String(pseudo || '').trim().slice(0, 20);
    if (!pseudo) return { ok: false, raison: 'pseudo vide' };
    if (comp.statut !== 'inscriptions') return { ok: false, raison: 'inscriptions fermées' };
    if (comp.visibilite === 'prive' && norm(code) !== norm(comp.code))
      return { ok: false, raison: 'code d’invitation incorrect' };
    if (comp.participants.some(p => norm(p) === norm(pseudo))) return { ok: false, raison: 'déjà inscrit' };
    if (comp.participants.length >= comp.maxParticipants) return { ok: false, raison: 'compétition complète' };
    comp.participants.push(pseudo); comp.version++;
    journaliser(comp, 'inscription', pseudo + ' inscrit', pseudo);
    notifier(etat, comp, 'inscription', 'Inscription confirmée', pseudo + ' rejoint ' + comp.nom + '.');
    return { ok: true, competition: comp };
  }
  function desinscrire(etat, compId, pseudo) {
    const comp = trouver(etat, compId); if (!comp) return { ok: false, raison: 'compétition introuvable' };
    if (comp.statut !== 'inscriptions') return { ok: false, raison: 'compétition déjà commencée' };
    comp.participants = comp.participants.filter(p => norm(p) !== norm(pseudo)); comp.version++;
    return { ok: true, competition: comp };
  }
  const phaseElimination = n => n >= 16 ? 'Huitièmes de finale' : n >= 8 ? 'Quarts de finale'
    : n >= 4 ? 'Demi-finales' : 'Finale';
  function nouveauMatch(comp, participants, phase, journee) {
    const m = { id: comp.id + '-m' + comp.matchs.length, participants, phase, journee: journee || null,
      jeuId: comp.jeuId, datePrevue: null, statut: 'a-venir', manches: [], resultat: null,
      historique: [{ date: new Date().toISOString(), texte: 'Match programmé' }], version: 0 };
    comp.matchs.push(m); return m;
  }
  /* Tous contre tous, méthode du cercle : journées équilibrées. */
  function roundRobin(comp, noms, phase) {
    const liste = [...noms]; if (liste.length % 2) liste.push(null);
    const n = liste.length;
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n / 2; i++) {
        const a = liste[i], b = liste[n - 1 - i];
        if (a && b) nouveauMatch(comp, [a, b], phase, j + 1);
      }
      liste.splice(1, 0, liste.pop());
    }
  }
  function apparierSuisse(comp, noms) {
    const table = classement(comp);
    const rang = Object.fromEntries(table.map((l, i) => [norm(l.pseudo), i]));
    const deja = new Set(comp.matchs.filter(m => m.participants.length === 2)
      .map(m => m.participants.map(norm).sort().join('|')));
    const tries = [...noms].sort((a, b) => (rang[norm(a)] ?? 99) - (rang[norm(b)] ?? 99));
    /* Appariement par retour arrière : minimise répétitions puis écarts de rang. */
    let meilleur = null;
    const chercher = (restants, paires, cout) => {
      if (meilleur && cout >= meilleur.cout) return;
      if (restants.length <= 1) { meilleur = { paires, exempt: restants[0] || null, cout }; return; }
      const a = restants[0];
      for (let i = 1; i < restants.length; i++) {
        const b = restants[i];
        const repete = deja.has([norm(a), norm(b)].sort().join('|')) ? 1000 : 0;
        chercher(restants.filter((_, k) => k !== 0 && k !== i),
          [...paires, [a, b]], cout + repete + Math.abs((rang[norm(a)] ?? 0) - (rang[norm(b)] ?? 0)));
      }
    };
    chercher(tries, [], 0);
    return meilleur;
  }
  function demarrer(etat, compId) {
    const comp = trouver(etat, compId); if (!comp) return { ok: false, raison: 'compétition introuvable' };
    if (comp.statut !== 'inscriptions') return { ok: false, raison: 'déjà commencée' };
    const noms = comp.format === 'equipes' ? comp.equipes.map(e => e.nom) : comp.participants;
    if (noms.length < FORMATS[comp.format].min)
      return { ok: false, raison: FORMATS[comp.format].min + ' participants minimum pour ce format' };
    comp.statut = 'en-cours'; comp.debutReel = new Date().toISOString();
    if (comp.format === 'elimination') {
      const taille = Math.pow(2, Math.ceil(Math.log2(noms.length)));
      const tetes = [...noms];
      for (let i = 0; i < taille / 2; i++) {
        const a = tetes[i], b = tetes[taille - 1 - i];
        const m = nouveauMatch(comp, [a, b].filter(Boolean), phaseElimination(taille), 1);
        if (!b) { m.statut = 'termine'; m.resultat = { vainqueur: a, exempt: true }; }
      }
    } else if (comp.format === 'battle-royale') {
      comp.enVie = [...noms];
      nouveauMatch(comp, [...noms], 'Manche 1', 1);
    } else if (comp.format === 'suisse') {
      comp.rondesTotal = Math.ceil(Math.log2(noms.length)) + 1; comp.ronde = 1;
      const { paires, exempt } = apparierSuisse(comp, noms);
      paires.forEach(p => nouveauMatch(comp, p, 'Ronde 1', 1));
      if (exempt) { const m = nouveauMatch(comp, [exempt], 'Ronde 1', 1);
        m.statut = 'termine'; m.resultat = { vainqueur: exempt, exempt: true }; }
    } else {
      roundRobin(comp, noms, comp.format === 'hebdomadaire' ? 'Défis de la semaine'
        : comp.format === 'equipes' ? 'Championnat par équipes' : 'Journée');
    }
    comp.version++;
    journaliser(comp, 'debut', 'Compétition lancée, règlement verrouillé', comp.organisateur);
    notifier(etat, comp, 'debut-imminent', 'C’est parti !', comp.nom + ' commence, première journée disponible.');
    avancer(etat, comp);
    return { ok: true, competition: comp };
  }
  function classement(comp) {
    const noms = comp.format === 'equipes' ? comp.equipes.map(e => e.nom) : comp.participants;
    const map = {};
    noms.forEach(n => map[norm(n)] = { pseudo: n, avatar: comp.embleme, points: 0, joues: 0,
      victoires: 0, defaites: 0, egalites: 0, difference: 0, cumul: 0, serie: 0, secondaire: 0 });
    const finis = comp.matchs.filter(m => m.statut === 'termine' && m.resultat && !m.resultat.exempt);
    finis.forEach(m => {
      const scores = m.resultat.scores || {};
      if (comp.format === 'battle-royale') {
        m.participants.forEach(p => { const l = map[norm(p)]; if (!l) return;
          l.joues++; l.cumul += scores[p] || 0; l.points += scores[p] || 0;
          if (norm(m.resultat.vainqueur) === norm(p)) { l.victoires++; l.serie++; } else l.serie = 0; });
        return;
      }
      const [a, b] = m.participants; if (!map[norm(a)] || !map[norm(b)]) return;
      const la = map[norm(a)], lb = map[norm(b)];
      la.joues++; lb.joues++;
      la.cumul += scores[a] || 0; lb.cumul += scores[b] || 0;
      la.difference += (scores[a] || 0) - (scores[b] || 0);
      lb.difference += (scores[b] || 0) - (scores[a] || 0);
      if (m.resultat.nul) { la.egalites++; lb.egalites++;
        la.points += comp.regles.pointsNul; lb.points += comp.regles.pointsNul; la.serie = 0; lb.serie = 0; }
      else { const g = norm(m.resultat.vainqueur) === norm(a) ? la : lb;
        const p = g === la ? lb : la;
        g.victoires++; g.points += comp.regles.pointsVictoire; g.serie++;
        p.defaites++; p.points += comp.regles.pointsDefaite; p.serie = 0; }
    });
    comp.matchs.filter(m => m.resultat && m.resultat.exempt).forEach(m => {
      const l = map[norm(m.resultat.vainqueur)]; if (l) l.points += comp.regles.pointsVictoire; });
    const direct = (x, y) => { let px = 0, py = 0;
      finis.forEach(m => { if (m.participants.length !== 2) return;
        const [a, b] = m.participants.map(norm);
        if (!((a === norm(x) && b === norm(y)) || (a === norm(y) && b === norm(x)))) return;
        if (m.resultat.nul) { px++; py++; }
        else if (norm(m.resultat.vainqueur) === norm(x)) px += 3; else py += 3; });
      return py - px; };
    const critere = { victoires: (a, b) => b.victoires - a.victoires,
      difference: (a, b) => b.difference - a.difference,
      direct: (a, b) => direct(a.pseudo, b.pseudo),
      cumul: (a, b) => b.cumul - a.cumul, secondaire: (a, b) => b.secondaire - a.secondaire };
    const liste = Object.values(map).sort((a, b) => b.points - a.points
      || comp.regles.departages.reduce((acc, d) => acc || critere[d](a, b), 0)
      || a.pseudo.localeCompare(b.pseudo));
    liste.forEach((l, i) => { l.position = i + 1;
      const avant = comp.rangsPrecedents[norm(l.pseudo)];
      l.progression = avant ? avant - l.position : 0; });
    return liste;
  }
  function terminer(etat, comp) {
    comp.statut = 'terminee';
    const table = classement(comp);
    if (!comp.vainqueur && table.length) comp.vainqueur = table[0].pseudo;
    /* Récompenses sur résultats validés, XP plafonné anti parties artificielles. */
    const xp = {};
    table.forEach((l, i) => { xp[l.pseudo] = Math.min(200, 20 + (i === 0 ? 100 : i === 1 ? 60 : i === 2 ? 40 : 0)
      + Math.min(40, l.victoires * 5)); });
    comp.recompenses = { xp, trophee: '🏆 ' + comp.nom, badge: 'Badge ' + comp.embleme + ' ' + comp.nom,
      titre: 'Champion ' + comp.nom, embleme: comp.embleme,
      participation: table.map(l => l.pseudo) };
    journaliser(comp, 'fin', 'Compétition terminée, vainqueur ' + comp.vainqueur);
    notifier(etat, comp, 'recompense', '🏆 ' + comp.vainqueur + ' champion !',
      comp.nom + ' terminé, récompenses attribuées sur résultats validés.');
  }
  function avancer(etat, comp) {
    if (comp.statut !== 'en-cours' || comp.suspendue) return comp;
    const ouverts = comp.matchs.filter(m => ['a-venir', 'en-attente', 'en-cours', 'reporte', 'conteste'].includes(m.statut));
    if (comp.format === 'elimination') {
      if (ouverts.some(m => m.phase !== 'Petite finale')) return comp;
      if (ouverts.length && comp.matchs.some(m => m.phase === 'Finale')) return comp;
      const dernierTour = Math.max(...comp.matchs.map(m => m.journee || 1));
      const matchsTour = comp.matchs.filter(m => m.journee === dernierTour && m.phase !== 'Petite finale');
      const gagnants = matchsTour.map(m => m.resultat && m.resultat.vainqueur).filter(Boolean);
      if (comp.petiteFinale && matchsTour[0] && matchsTour[0].phase === 'Demi-finales'
          && !comp.matchs.some(m => m.phase === 'Petite finale')) {
        const perdants = matchsTour.map(m => m.participants.find(p => norm(p) !== norm(m.resultat.vainqueur))).filter(Boolean);
        if (perdants.length === 2) nouveauMatch(comp, perdants, 'Petite finale', dernierTour);
      }
      if (gagnants.length === 1) {
        if (comp.matchs.some(m => m.phase === 'Petite finale' && m.statut !== 'termine')) return comp;
        comp.vainqueur = gagnants[0]; terminer(etat, comp); return comp;
      }
      const phase = phaseElimination(gagnants.length);
      if (phase === 'Finale') notifier(etat, comp, 'finale', 'Finale !', gagnants.join(' contre ') + ' pour le titre.');
      for (let i = 0; i + 1 < gagnants.length; i += 2)
        nouveauMatch(comp, [gagnants[i], gagnants[i + 1]], phase, dernierTour + 1);
      if (gagnants.length % 2) { const m = nouveauMatch(comp, [gagnants[gagnants.length - 1]], phase, dernierTour + 1);
        m.statut = 'termine'; m.resultat = { vainqueur: gagnants[gagnants.length - 1], exempt: true }; return avancer(etat, comp); }
      notifier(etat, comp, 'qualification', 'Qualifiés', gagnants.join(', ') + ' avancent en ' + phase + '.');
      return comp;
    }
    if (comp.format === 'battle-royale') {
      if (ouverts.length) return comp;
      if ((comp.enVie || []).length <= 1) { comp.vainqueur = comp.enVie[0]; terminer(etat, comp); return comp; }
      nouveauMatch(comp, [...comp.enVie], 'Manche ' + (comp.matchs.length + 1), comp.matchs.length + 1);
      return comp;
    }
    if (comp.format === 'suisse') {
      if (ouverts.length) return comp;
      if (comp.ronde >= comp.rondesTotal) { terminer(etat, comp); return comp; }
      comp.ronde++;
      const { paires, exempt } = apparierSuisse(comp, comp.participants);
      paires.forEach(p => nouveauMatch(comp, p, 'Ronde ' + comp.ronde, comp.ronde));
      if (exempt) { const m = nouveauMatch(comp, [exempt], 'Ronde ' + comp.ronde, comp.ronde);
        m.statut = 'termine'; m.resultat = { vainqueur: exempt, exempt: true }; }
      notifier(etat, comp, 'nouvelle-journee', 'Ronde ' + comp.ronde, 'Nouveaux appariements suisses disponibles.');
      return comp;
    }
    if (!ouverts.length && comp.matchs.length) terminer(etat, comp);
    return comp;
  }
  /* Résultat idempotent et protégé contre la simultanéité par version :
     deux événements en même temps, un seul passe, l'autre est refusé net. */
  function resultatMatch(etat, compId, matchId, res = {}, opts = {}) {
    const comp = trouver(etat, compId); if (!comp) return { ok: false, raison: 'compétition introuvable' };
    if (comp.suspendue) return { ok: false, raison: 'compétition suspendue par l’administration' };
    const m = comp.matchs.find(x => x.id === matchId);
    if (!m) return { ok: false, raison: 'match introuvable' };
    if (m.statut === 'termine') return { ok: false, raison: 'résultat déjà enregistré' };
    if (m.statut === 'annule') return { ok: false, raison: 'match annulé' };
    if (m.statut === 'conteste' && !opts.admin) return { ok: false, raison: 'match contesté, examen en cours' };
    if (opts.versionAttendue !== undefined && opts.versionAttendue !== m.version)
      return { ok: false, raison: 'conflit simultané, recharge le match' };
    if (res.nul && !FORMATS[comp.format].nul) return { ok: false, raison: 'nul impossible dans ce format' };
    if (!res.nul && !m.participants.some(p => norm(p) === norm(res.vainqueur)))
      return { ok: false, raison: 'vainqueur hors match' };
    const scores = {};
    Object.entries(res.scores || {}).forEach(([k, v]) => {
      if (m.participants.some(p => norm(p) === norm(k)) && Number.isFinite(v) && v >= 0 && v <= 100000) scores[k] = v; });
    comp.rangsPrecedents = Object.fromEntries(classement(comp).map(l => [norm(l.pseudo), l.position]));
    m.resultat = { vainqueur: res.nul ? null : res.vainqueur, nul: !!res.nul, scores,
      manches: res.manches || [], date: new Date().toISOString(), validePar: opts.admin ? 'admin' : 'local' };
    m.statut = 'termine'; m.version++; comp.version++;
    m.historique.unshift({ date: new Date().toISOString(),
      texte: res.nul ? 'Match nul' : 'Victoire de ' + res.vainqueur });
    journaliser(comp, 'resultat', m.phase + ' : ' + (res.nul ? 'nul' : res.vainqueur + ' gagne'), opts.par);
    notifier(etat, comp, 'resultat', 'Résultat publié', m.phase + ' ' + comp.nom + ' : '
      + (res.nul ? 'match nul' : res.vainqueur + ' gagne') + '.');
    if (comp.format === 'battle-royale') {
      const tries = [...m.participants].sort((a, b) => (scores[b] || 0) - (scores[a] || 0));
      const gardes = Math.max(1, Math.ceil(tries.length / 2));
      const elimines = tries.slice(gardes);
      comp.enVie = tries.slice(0, gardes);
      if (elimines.length) notifier(etat, comp, 'elimination', 'Éliminés',
        elimines.join(', ') + ' quittent la Battle Royale.');
    }
    if (comp.format === 'elimination' && res.vainqueur) {
      const perdant = m.participants.find(p => norm(p) !== norm(res.vainqueur));
      if (perdant && m.phase !== 'Petite finale')
        notifier(etat, comp, 'elimination', 'Éliminé', perdant + ' éliminé en ' + m.phase + '.');
    }
    avancer(etat, comp);
    return { ok: true, competition: comp, match: m };
  }
  function reporterMatch(etat, compId, matchId, nouvelleDate, par) {
    const comp = trouver(etat, compId); const m = comp && comp.matchs.find(x => x.id === matchId);
    if (!m || m.statut === 'termine') return { ok: false, raison: 'match non reportable' };
    m.statut = 'reporte'; m.datePrevue = nouvelleDate || null; m.version++; comp.version++;
    m.historique.unshift({ date: new Date().toISOString(), texte: 'Reporté' + (nouvelleDate ? ' au ' + nouvelleDate : '') });
    journaliser(comp, 'report', m.phase + ' reporté', par);
    return { ok: true, match: m };
  }
  function annulerMatch(etat, compId, matchId, par) {
    const comp = trouver(etat, compId); const m = comp && comp.matchs.find(x => x.id === matchId);
    if (!m || m.statut === 'termine') return { ok: false, raison: 'match non annulable' };
    m.statut = 'annule'; m.version++; comp.version++;
    journaliser(comp, 'annulation', m.phase + ' annulé', par);
    avancer(etat, comp); return { ok: true, match: m };
  }
  function contesterMatch(etat, compId, matchId, motif, par) {
    const comp = trouver(etat, compId); const m = comp && comp.matchs.find(x => x.id === matchId);
    if (!m) return { ok: false, raison: 'match introuvable' };
    m.statutAvantContestation = m.statut; m.statut = 'conteste'; m.motifContestation = String(motif || '').slice(0, 160);
    m.version++; comp.version++;
    journaliser(comp, 'contestation', m.phase + ' contesté : ' + m.motifContestation, par);
    return { ok: true, match: m };
  }
  /* Administration tracée : suspendre, corriger après vérification, signalements. */
  function admin(etat, action, compId, opts = {}) {
    const comp = trouver(etat, compId); if (!comp) return { ok: false, raison: 'compétition introuvable' };
    const trace = (texte) => { etat.journalAdmin.unshift({ date: new Date().toISOString(), action, compId, texte, par: opts.par || 'admin' });
      journaliser(comp, 'admin', texte, opts.par || 'admin'); };
    if (action === 'suspendre') { comp.suspendue = true; trace('Compétition suspendue'); }
    else if (action === 'reprendre') { comp.suspendue = false; trace('Compétition reprise'); avancer(etat, comp); }
    else if (action === 'corriger') {
      const m = comp.matchs.find(x => x.id === opts.matchId);
      if (!m) return { ok: false, raison: 'match introuvable' };
      m.statut = 'a-venir'; m.resultat = null; m.version++;
      if (comp.statut === 'terminee') { comp.statut = 'en-cours'; comp.vainqueur = null; comp.recompenses = null; }
      trace('Résultat corrigé après vérification, match à rejouer : ' + m.phase);
      const r = resultatMatch(etat, compId, opts.matchId, opts.resultat || {}, { admin: true, par: opts.par });
      if (!r.ok) return r;
    } else if (action === 'signaler') {
      comp.signalements.unshift({ date: new Date().toISOString(), motif: String(opts.motif || '').slice(0, 160),
        par: opts.par || 'joueur', statut: 'a-examiner' }); trace('Signalement reçu');
    } else return { ok: false, raison: 'action inconnue' };
    comp.version++; return { ok: true, competition: comp };
  }
  function remplacerMembre(etat, compId, equipeNom, sortant, entrant, par) {
    const comp = trouver(etat, compId); if (!comp) return { ok: false, raison: 'compétition introuvable' };
    const eq = comp.equipes.find(e => norm(e.nom) === norm(equipeNom));
    if (!eq) return { ok: false, raison: 'équipe introuvable' };
    if (norm(par) !== norm(eq.capitaine)) return { ok: false, raison: 'seul le capitaine remplace' };
    eq.membres = eq.membres.filter(m => norm(m) !== norm(sortant));
    if (!eq.membres.some(m => norm(m) === norm(entrant))) eq.membres.push(entrant);
    if (norm(eq.capitaine) === norm(sortant)) eq.capitaine = entrant;
    journaliser(comp, 'remplacement', equipeNom + ' : ' + entrant + ' remplace ' + sortant, par);
    comp.version++; return { ok: true, equipe: eq };
  }
  function editionSuivante(etat, compId) {
    const comp = trouver(etat, compId);
    if (!comp || comp.format !== 'hebdomadaire') return { ok: false, raison: 'format non hebdomadaire' };
    if (comp.statut !== 'terminee') return { ok: false, raison: 'édition en cours' };
    return creerCompetition(etat, { nom: comp.nom, format: 'hebdomadaire', edition: comp.edition + 1,
      participants: comp.participants, jeuId: comp.jeuId, manches: comp.manches,
      difficulte: comp.difficulte, organisateur: comp.organisateur, embleme: comp.embleme });
  }
  function calendrier(comp) {
    const parJournee = {};
    comp.matchs.forEach(m => { const k = m.journee || 0; (parJournee[k] = parJournee[k] || []).push(m); });
    return { journees: Object.entries(parJournee).map(([j, matchs]) => ({ journee: +j, matchs })),
      prochaines: comp.matchs.filter(m => ['a-venir', 'en-attente', 'reporte'].includes(m.statut)),
      historique: comp.matchs.filter(m => m.statut === 'termine') };
  }
  function palmares(etat, pseudo) {
    const stats = { pseudo, competitions: 0, titres: 0, finales: 0, victoires: 0, defaites: 0, egalites: 0,
      points: 0, meilleureSerie: 0, parJeu: {}, adversaires: {}, trophees: [] };
    etat.competitions.forEach(comp => {
      const noms = comp.format === 'equipes' ? comp.equipes.map(e => e.nom) : comp.participants;
      if (!noms.some(n => norm(n) === norm(pseudo))) return;
      stats.competitions++;
      if (norm(comp.vainqueur) === norm(pseudo)) { stats.titres++; stats.trophees.push('🏆 ' + comp.nom); }
      if (comp.matchs.some(m => m.phase === 'Finale' && m.participants.some(p => norm(p) === norm(pseudo)))) stats.finales++;
      const ligne = classement(comp).find(l => norm(l.pseudo) === norm(pseudo));
      if (ligne) { stats.victoires += ligne.victoires; stats.defaites += ligne.defaites;
        stats.egalites += ligne.egalites; stats.points += ligne.points;
        stats.meilleureSerie = Math.max(stats.meilleureSerie, ligne.serie); }
      comp.matchs.filter(m => m.statut === 'termine' && m.participants.some(p => norm(p) === norm(pseudo)))
        .forEach(m => { stats.parJeu[m.jeuId] = (stats.parJeu[m.jeuId] || 0) + 1;
          m.participants.filter(p => norm(p) !== norm(pseudo))
            .forEach(p => stats.adversaires[p] = (stats.adversaires[p] || 0) + 1); });
    });
    const total = stats.victoires + stats.defaites + stats.egalites;
    stats.tauxVictoire = total ? Math.round(100 * stats.victoires / total) : 0;
    return stats;
  }
  function discuter(etat, compId, pseudo, texte) {
    const comp = trouver(etat, compId); if (!comp) return { ok: false, raison: 'compétition introuvable' };
    texte = String(texte || '').trim().slice(0, 240); if (!texte) return { ok: false, raison: 'message vide' };
    comp.discussions.unshift({ pseudo, texte, date: new Date().toISOString() });
    comp.discussions = comp.discussions.slice(0, 100); comp.version++;
    return { ok: true, competition: comp };
  }
  const serialiser = etat => JSON.stringify(etat);
  function restaurer(json) {
    try { const e = JSON.parse(json);
      if (!e || !Array.isArray(e.competitions)) return etatInitial();
      e.prefsNotifs = { ...etatInitial().prefsNotifs, ...(e.prefsNotifs || {}) };
      e.journalAdmin = e.journalAdmin || []; return e;
    } catch { return etatInitial(); }
  }
  const api = { FORMATS, MODELES, STATUTS_MATCH, DEPARTAGES, TYPES_NOTIF, CONTRAT_ONLINE, norm,
    etatInitial, creerCompetition, modifierRegles, inscrire, desinscrire, demarrer, classement,
    resultatMatch, reporterMatch, annulerMatch, contesterMatch, admin, remplacerMembre,
    editionSuivante, calendrier, palmares, discuter, serialiser, restaurer, trouver };
  if (typeof document === 'undefined') return api;

  /* ---------- UI : salle de compétition, création, admin, palmarès ---------- */
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let etat = restaurer(localStorage.getItem('emovie-competitions-v1') || 'null');
  let onglet = 'competitions', compSel = null;
  const sauver = () => localStorage.setItem('emovie-competitions-v1', serialiser(etat));
  const locaux = () => { try { return JSON.parse(localStorage.getItem('qiduel-joueurs-locaux') || '[]'); } catch { return []; } };
  const profil = () => window.QIDUEL_SOCIAL?.etat?.().profil || { pseudo: locaux()[0] || 'Invité' };
  const jeuxFoot = () => (window.QIDUEL_CATALOGUE?.JEUX || []).filter(j => j.univers === 'football'
    && ['nouveau', 'disponible'].includes(j.statut));
  function feuille() { let f = $('#feuille-competitions'); if (f) return f;
    f = document.createElement('section'); f.className = 'feuille feuille-large'; f.id = 'feuille-competitions';
    f.setAttribute('aria-labelledby', 't-competitions'); document.body.appendChild(f); return f; }
  const libelleStatut = s => ({ 'a-venir': 'À venir', 'en-attente': 'En attente', 'en-cours': 'En cours',
    'termine': 'Terminé', 'reporte': 'Reporté', 'annule': 'Annulé', 'conteste': 'Contesté',
    'inscriptions': 'Inscriptions ouvertes', 'terminee': 'Terminée' }[s] || s);
  function tableClassement(comp) {
    const liste = classement(comp);
    if (!liste.length) return '<p class="salon-note">Aucun participant pour le moment.</p>';
    return '<div class="comp-table">' + liste.map(l => `<div class="comp-ligne ${norm(l.pseudo) === norm(profil().pseudo) ? 'moi' : ''}">
      <b>${l.position}</b><span class="comp-ava">${esc(comp.embleme)}</span>
      <span class="comp-nom"><b>${esc(l.pseudo)}</b><small>${l.joues} joués · ${l.victoires} V · ${l.egalites} N · ${l.defaites} D · série ${l.serie}</small></span>
      <span class="comp-pts"><b>${l.points}</b><small>diff ${l.difference >= 0 ? '+' : ''}${l.difference} · cumul ${l.cumul}</small></span>
      <span class="comp-evo ${l.progression >= 0 ? 'plus' : 'moins'}">${l.progression > 0 ? '▲ ' + l.progression : l.progression < 0 ? '▼ ' + (-l.progression) : '＝'}</span></div>`).join('') + '</div>';
  }
  function carteMatch(comp, m) {
    const ouvert = ['a-venir', 'en-attente', 'reporte'].includes(m.statut) && comp.statut === 'en-cours' && !comp.suspendue;
    return `<div class="comp-tournoi"><b>${esc(m.phase)}${m.journee ? ' · journée ' + m.journee : ''}</b>
      <small>${libelleStatut(m.statut)}${m.datePrevue ? ' · ' + esc(new Date(m.datePrevue).toLocaleString('fr-FR')) : ''}</small>
      <p class="salon-note">${m.participants.map(esc).join(' contre ')}
      ${m.resultat ? '· ' + (m.resultat.nul ? 'match nul' : '🏆 ' + esc(m.resultat.vainqueur)) : ''}</p>
      ${ouvert ? `<button class="lien-btn" data-jouer-comp="${comp.id}|${m.id}">▶ Jouer ce match</button>
        ${m.participants.map(p => `<button class="lien-btn" data-vainqueur="${comp.id}|${m.id}|${esc(p)}">${esc(p)} gagne</button>`).join('')}
        ${FORMATS[comp.format].nul && m.participants.length === 2 ? `<button class="lien-btn" data-nul="${comp.id}|${m.id}">Nul</button>` : ''}
        <button class="lien-btn" data-reporter="${comp.id}|${m.id}">Reporter</button>` : ''}
      ${m.statut === 'termine' ? `<button class="lien-btn" data-contester="${comp.id}|${m.id}">Contester</button>` : ''}
      ${m.statut === 'conteste' ? `<span class="salon-note">⚠️ Contesté : ${esc(m.motifContestation || '')} — examen admin.</span>` : ''}
    </div>`;
  }
  function vueSalle(comp) {
    const cal = calendrier(comp);
    const noms = comp.format === 'equipes' ? comp.equipes.map(e => e.nom) : comp.participants;
    return `<button class="lien-btn" data-retour-liste>← Toutes les compétitions</button>
    <div class="prog-hero"><h3>${esc(comp.embleme)} ${esc(comp.nom)}${comp.format === 'hebdomadaire' ? ' · édition ' + comp.edition : ''}</h3>
    <p class="salon-note">${FORMATS[comp.format].icone} ${FORMATS[comp.format].nom} · ${libelleStatut(comp.statut)}
    ${comp.suspendue ? ' · ⛔ suspendue' : ''} · ${comp.visibilite === 'prive' ? 'privée, code <b>' + esc(comp.code) + '</b>' : 'publique'}
    · ${noms.length}/${comp.maxParticipants} participants · du ${new Date(comp.debut).toLocaleDateString('fr-FR')} au ${new Date(comp.fin).toLocaleDateString('fr-FR')}</p>
    ${comp.description ? '<p class="salon-note">' + esc(comp.description) + '</p>' : ''}
    ${comp.vainqueur ? '<p><b>🏆 Champion : ' + esc(comp.vainqueur) + '</b></p>' : ''}</div>
    ${comp.statut === 'inscriptions' ? `<h3>Inscriptions</h3>
      <p class="salon-note">Joueurs locaux : ${locaux().map(esc).join(', ') || 'aucun, ajoute-les en Mode local'}.
      Règlement visible avant inscription, verrouillé au lancement.</p>
      ${locaux().map(n => `<button class="lien-btn" data-inscrire="${comp.id}|${esc(n)}">Inscrire ${esc(n)}</button>`).join('')}
      <form id="cp-inscrire" class="salon-form"><label>Pseudo à inscrire<input id="cp-pseudo" maxlength="20"></label>
      ${comp.visibilite === 'prive' ? '<label>Code d’invitation<input id="cp-code" maxlength="6" value="' + esc(comp.code) + '"></label>' : ''}
      <button class="btn-secondaire" type="submit">Inscrire</button></form>
      <button class="btn-primaire" data-demarrer="${comp.id}">🚀 Lancer la compétition</button>` : ''}
    <h3>Classement</h3>${tableClassement(comp)}
    <p class="salon-note">Départages dans l’ordre du règlement : ${comp.regles.departages.join(' → ')}.</p>
    <h3>Calendrier et résultats</h3>
    ${cal.journees.length ? cal.journees.map(j => '<h4>Journée ' + j.journee + '</h4>'
      + j.matchs.map(m => carteMatch(comp, m)).join('')).join('')
      : '<p class="salon-note">Lance la compétition pour générer les confrontations.</p>'}
    <h3>Participants</h3><p class="salon-note">${noms.map(esc).join(', ') || 'aucun'}</p>
    ${comp.equipes.length ? comp.equipes.map(e => `<p class="salon-note">🛡️ <b>${esc(e.nom)}</b> · capitaine ${esc(e.capitaine || '—')} · ${e.membres.map(esc).join(', ')}</p>`).join('') : ''}
    <h3>Règlement ${comp.statut === 'inscriptions' ? '(modifiable avant lancement)' : '(verrouillé)'}</h3>
    <p class="salon-note">Victoire ${comp.regles.pointsVictoire} pts · nul ${comp.regles.pointsNul} · défaite ${comp.regles.pointsDefaite}
    · ${comp.manches} manches · difficulté ${comp.difficulte} · ${comp.tempsMancheSec} s par manche<br>
    Abandon : ${esc(comp.regles.abandon)}<br>Pénalités : ${esc(comp.regles.penalites)}<br>
    Qualification : ${esc(comp.regles.qualification)}<br>Remplacement : ${esc(comp.regles.remplacement)}<br>
    Fermer l’application ne fait jamais perdre un match.</p>
    ${comp.recompenses ? `<h3>Récompenses</h3><p class="salon-note">${esc(comp.recompenses.trophee)} · ${esc(comp.recompenses.badge)}
      · titre « ${esc(comp.recompenses.titre)} »<br>XP : ${Object.entries(comp.recompenses.xp).map(([n, x]) => esc(n) + ' +' + x).join(' · ')}</p>` : ''}
    ${comp.format === 'hebdomadaire' && comp.statut === 'terminee'
      ? `<button class="btn-primaire" data-edition="${comp.id}">📅 Ouvrir l’édition ${comp.edition + 1}</button>` : ''}
    <h3>Discussions</h3>
    <form id="cp-discuter" class="salon-form"><label>Message<input id="cp-message" maxlength="240" placeholder="Mot pour la salle…"></label>
    <button class="btn-secondaire" type="submit">Publier</button></form>
    ${comp.discussions.map(d => `<p class="salon-note"><b>${esc(d.pseudo)}</b> · ${esc(d.texte)}</p>`).join('') || '<p class="salon-note">Aucun message.</p>'}
    <h3>Historique</h3>${comp.journal.slice(0, 12).map(j => `<p class="salon-note">${new Date(j.date).toLocaleString('fr-FR')} · ${esc(j.texte)}</p>`).join('')}`;
  }
  function ouvrir() {
    const f = feuille();
    let corps = '';
    if (onglet === 'competitions') {
      const comp = compSel && trouver(etat, compSel);
      corps = comp ? vueSalle(comp)
        : `<p class="salon-alerte">🏟️ Compétitions locales réelles, hors ligne, sauvegarde sur l’appareil.
          En ligne entre téléphones : contrat Supabase prêt, serveur à brancher, aucun faux salon.</p>
          ${etat.competitions.length ? etat.competitions.map(c => `<div class="comp-tournoi">
            <b>${esc(c.embleme)} ${esc(c.nom)}</b> <small>${FORMATS[c.format].nom} · ${libelleStatut(c.statut)}${c.vainqueur ? ' · 🏆 ' + esc(c.vainqueur) : ''}</small>
            <p class="salon-note">${(c.format === 'equipes' ? c.equipes.length : c.participants.length)} participants · ${c.matchs.filter(m => m.statut === 'termine').length}/${c.matchs.length} matchs joués</p>
            <button class="lien-btn" data-ouvrir-comp="${c.id}">Entrer dans la salle</button></div>`).join('')
          : '<p class="salon-note">Aucune compétition. Crée ta première coupe entre amis dans l’onglet Créer.</p>'}`;
    } else if (onglet === 'creer') {
      corps = `<h3>Assistant de création</h3><form id="cp-creer" class="salon-form">
        <label>Modèle prêt à l’emploi<select id="cp-modele"><option value="">Personnalisé</option>
          ${MODELES.map(m => `<option value="${m.id}">${esc(m.nom)}</option>`).join('')}</select></label>
        <label>Nom<input id="cp-nom" maxlength="40" value="Coupe eMovie"></label>
        <label>Description<input id="cp-desc" maxlength="240" placeholder="Le championnat du groupe…"></label>
        <label>Emblème<input id="cp-embleme" maxlength="4" value="🏆"></label>
        <label>Format<select id="cp-format">${Object.entries(FORMATS).map(([id, fo]) =>
          `<option value="${id}">${fo.icone} ${fo.nom} — ${fo.description}</option>`).join('')}</select></label>
        <label>Visibilité<select id="cp-visi"><option value="prive">Privée, code d’invitation</option>
          <option value="public">Publique</option></select></label>
        <label>Participants max<input id="cp-max" type="number" min="2" max="64" value="16"></label>
        <label>Durée (jours)<input id="cp-duree" type="number" min="1" max="365" value="14"></label>
        <label>Date de début<input id="cp-debut" type="date"></label>
        <label>Jeu des matchs<select id="cp-jeu">${jeuxFoot().map(j =>
          `<option value="${j.id}">${esc(j.nom)}</option>`).join('') || '<option value="quiz-foot-express">Quiz foot express</option>'}</select></label>
        <label>Difficulté<select id="cp-diff"><option value="1">Facile</option><option value="2">Moyenne</option>
          <option value="3">Expert</option></select></label>
        <label>Manches par match<input id="cp-manches" type="number" min="1" max="15" value="5"></label>
        <label>Temps par manche (secondes)<input id="cp-temps" type="number" min="5" max="120" value="30"></label>
        <label>Points victoire / nul<input id="cp-points" value="3 / 1"></label>
        <label>Premier départage<select id="cp-departage">${DEPARTAGES.map(d => `<option>${d}</option>`).join('')}</select></label>
        <label class="case"><input type="checkbox" id="cp-petite" checked> Petite finale (élimination directe)</label>
        <label>Équipes (format équipes, une par ligne : Nom : Capitaine, Membre…)<textarea id="cp-equipes" rows="3"
          placeholder="Corail : Dawells, Ami&#10;Cyan : Sara, Leo"></textarea></label>
        <p class="salon-note">Participants de départ : tes joueurs locaux (${locaux().map(esc).join(', ') || 'aucun'}).
        Règlement visible avant inscription, verrouillé au lancement.</p>
        <button class="btn-primaire" type="submit">Créer la compétition</button></form>`;
    } else if (onglet === 'palmares') {
      const p = palmares(etat, profil().pseudo);
      corps = `<h3>🏅 Palmarès de ${esc(p.pseudo)}</h3><div class="profil-stats">
        <div><b>${p.competitions}</b><span>compétitions</span></div><div><b>${p.titres}</b><span>titres</span></div>
        <div><b>${p.finales}</b><span>finales</span></div><div><b>${p.tauxVictoire}%</b><span>ratio V</span></div>
        <div><b>${p.points}</b><span>points cumulés</span></div><div><b>${p.meilleureSerie}</b><span>meilleure série</span></div></div>
        <h3>Vitrine des trophées</h3>${p.trophees.length ? p.trophees.map(t => `<p class="salon-note">${esc(t)}</p>`).join('')
          : '<p class="salon-note">Aucun trophée pour le moment, la première coupe t’attend.</p>'}
        <h3>Performances par mini-jeu</h3>${Object.entries(p.parJeu).map(([j, n]) =>
          `<p class="salon-note">${esc(j)} · ${n} match(s)</p>`).join('') || '<p class="salon-note">Aucun match de compétition joué.</p>'}
        <h3>Adversaires</h3>${Object.entries(p.adversaires).map(([j, n]) =>
          `<p class="salon-note">${esc(j)} · ${n} confrontation(s)</p>`).join('') || '<p class="salon-note">Aucun adversaire pour le moment.</p>'}
        <h3>Notifications de compétition</h3>
        ${TYPES_NOTIF.map(t => `<label class="case"><input type="checkbox" data-pref-notif="${t}" ${etat.prefsNotifs[t] ? 'checked' : ''}> ${t}</label>`).join('')}`;
    } else {
      corps = `<h3>🛠️ Administration locale</h3><p class="salon-note">Toute intervention est tracée dans le journal.</p>
        ${etat.competitions.map(c => `<div class="comp-tournoi"><b>${esc(c.embleme)} ${esc(c.nom)}</b>
          <small>${libelleStatut(c.statut)}${c.suspendue ? ' · suspendue' : ''} · ${c.signalements.length} signalement(s)</small>
          ${c.suspendue ? `<button class="lien-btn" data-admin="reprendre|${c.id}">Reprendre</button>`
            : `<button class="lien-btn" data-admin="suspendre|${c.id}">Suspendre</button>`}
          ${c.matchs.filter(m => m.statut === 'conteste').map(m =>
            `<p class="salon-note">⚠️ ${esc(m.phase)} contesté : ${esc(m.motifContestation || '')}
            ${m.participants.map(p => `<button class="lien-btn" data-corriger="${c.id}|${m.id}|${esc(p)}">Valider ${esc(p)}</button>`).join('')}</p>`).join('')}
          </div>`).join('') || '<p class="salon-note">Aucune compétition.</p>'}
        <h3>Journal d’activité</h3>${etat.journalAdmin.slice(0, 15).map(j =>
          `<p class="salon-note">${new Date(j.date).toLocaleString('fr-FR')} · ${esc(j.texte)} (${esc(j.par)})</p>`).join('')
          || '<p class="salon-note">Aucune intervention.</p>'}`;
    }
    f.innerHTML = `<h2 id="t-competitions">🏆 Tournois & championnats football</h2>
      <div class="comp-onglets">${[['competitions', 'Compétitions'], ['creer', 'Créer'], ['palmares', 'Palmarès'],
        ['admin', 'Admin']].map(([id, n]) =>
        `<button type="button" data-onglet-cp="${id}" class="${onglet === id ? 'chip-actif' : ''}">${n}</button>`).join('')}</div>
      ${corps}<button class="btn-secondaire" type="button" data-fermer>Fermer</button>`;
    window.ouvrirFeuille?.(f.id); f.scrollTop = 0;
    f.querySelector('[data-fermer]').onclick = () => window.fermerFeuilles?.();
    f.querySelectorAll('[data-onglet-cp]').forEach(b => b.onclick = () => { onglet = b.dataset.ongletCp; ouvrir(); });
    const retour = f.querySelector('[data-retour-liste]');
    if (retour) retour.onclick = () => { compSel = null; ouvrir(); };
    f.querySelectorAll('[data-ouvrir-comp]').forEach(b => b.onclick = () => { compSel = b.dataset.ouvrirComp; ouvrir(); });
    const formC = f.querySelector('#cp-creer');
    if (formC) {
      const modeleSel = f.querySelector('#cp-modele');
      modeleSel.onchange = () => { const m = MODELES.find(x => x.id === modeleSel.value); if (!m) return;
        f.querySelector('#cp-format').value = m.format; f.querySelector('#cp-manches').value = m.manches || 5;
        f.querySelector('#cp-diff').value = m.difficulte || 1;
        if (m.dureeJours) f.querySelector('#cp-duree').value = m.dureeJours; };
      formC.onsubmit = e => { e.preventDefault();
        const format = f.querySelector('#cp-format').value;
        const equipes = f.querySelector('#cp-equipes').value.split('\n').map(l => l.trim()).filter(Boolean)
          .map(l => { const [nom, membres] = l.split(':');
            const liste = (membres || '').split(',').map(s => s.trim()).filter(Boolean);
            return { nom: (nom || 'Équipe').trim(), capitaine: liste[0] || null, membres: liste }; });
        const points = f.querySelector('#cp-points').value.split('/').map(s => parseInt(s) || 0);
        const premier = f.querySelector('#cp-departage').value;
        const r = creerCompetition(etat, { nom: f.querySelector('#cp-nom').value,
          description: f.querySelector('#cp-desc').value, embleme: f.querySelector('#cp-embleme').value || '🏆',
          format, visibilite: f.querySelector('#cp-visi').value,
          maxParticipants: +f.querySelector('#cp-max').value, dureeJours: +f.querySelector('#cp-duree').value,
          debut: f.querySelector('#cp-debut').value ? new Date(f.querySelector('#cp-debut').value).toISOString() : undefined,
          jeuId: f.querySelector('#cp-jeu').value, difficulte: +f.querySelector('#cp-diff').value,
          manches: +f.querySelector('#cp-manches').value, tempsMancheSec: +f.querySelector('#cp-temps').value,
          petiteFinale: f.querySelector('#cp-petite').checked,
          departages: [premier, ...DEPARTAGES.filter(d => d !== premier)],
          regles: { pointsVictoire: points[0] ?? 3, pointsNul: points[1] ?? 1 },
          participants: format === 'equipes' ? [] : locaux(), equipes,
          organisateur: profil().pseudo });
        sauver(); compSel = r.competition.id; onglet = 'competitions';
        window.toast?.('Compétition créée, code ' + r.competition.code); ouvrir(); };
    }
    const comp = compSel && trouver(etat, compSel);
    if (comp) {
      f.querySelectorAll('[data-inscrire]').forEach(b => b.onclick = () => {
        const [cid, pseudo] = b.dataset.inscrire.split('|');
        const r = inscrire(etat, cid, pseudo, comp.code); sauver();
        window.toast?.(r.ok ? pseudo + ' inscrit' : r.raison); ouvrir(); });
      const formI = f.querySelector('#cp-inscrire');
      if (formI) formI.onsubmit = e => { e.preventDefault();
        const r = inscrire(etat, comp.id, f.querySelector('#cp-pseudo').value,
          f.querySelector('#cp-code') ? f.querySelector('#cp-code').value : comp.code);
        sauver(); window.toast?.(r.ok ? 'Inscription confirmée' : r.raison); ouvrir(); };
      const btnD = f.querySelector('[data-demarrer]');
      if (btnD) btnD.onclick = () => { const r = demarrer(etat, comp.id); sauver();
        window.toast?.(r.ok ? 'Compétition lancée, règlement verrouillé' : r.raison); ouvrir(); };
      const formDisc = f.querySelector('#cp-discuter');
      if (formDisc) formDisc.onsubmit = e => { e.preventDefault();
        discuter(etat, comp.id, profil().pseudo, f.querySelector('#cp-message').value); sauver(); ouvrir(); };
      const btnE = f.querySelector('[data-edition]');
      if (btnE) btnE.onclick = () => { const r = editionSuivante(etat, comp.id); sauver();
        if (r.ok) compSel = r.competition.id; window.toast?.(r.ok ? 'Nouvelle édition ouverte' : r.raison); ouvrir(); };
    }
    const agir = (r, okTexte) => { sauver(); window.toast?.(r.ok ? okTexte : r.raison); ouvrir(); };
    f.querySelectorAll('[data-vainqueur]').forEach(b => b.onclick = () => {
      const [cid, mid, vainqueur] = b.dataset.vainqueur.split('|');
      const c = trouver(etat, cid), m = c.matchs.find(x => x.id === mid);
      const scores = {}; m.participants.forEach(p => scores[p] = norm(p) === norm(vainqueur) ? 100 : 50);
      agir(resultatMatch(etat, cid, mid, { vainqueur, scores }), vainqueur + ' gagne, classement à jour'); });
    f.querySelectorAll('[data-nul]').forEach(b => b.onclick = () => {
      const [cid, mid] = b.dataset.nul.split('|');
      agir(resultatMatch(etat, cid, mid, { nul: true, scores: {} }), 'Match nul enregistré'); });
    f.querySelectorAll('[data-reporter]').forEach(b => b.onclick = () => {
      const [cid, mid] = b.dataset.reporter.split('|');
      agir(reporterMatch(etat, cid, mid, new Date(Date.now() + 864e5).toISOString(), profil().pseudo), 'Match reporté à demain'); });
    f.querySelectorAll('[data-contester]').forEach(b => b.onclick = () => {
      const [cid, mid] = b.dataset.contester.split('|');
      agir(contesterMatch(etat, cid, mid, 'Résultat à vérifier', profil().pseudo), 'Contestation déposée, match gelé'); });
    f.querySelectorAll('[data-jouer-comp]').forEach(b => b.onclick = () => {
      const [cid, mid] = b.dataset.jouerComp.split('|');
      const c = trouver(etat, cid), m = c.matchs.find(x => x.id === mid);
      etat.matchEnCours = { competitionId: cid, matchId: mid, participants: m.participants, joueursAvant: locaux() };
      localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(m.participants)); sauver();
      window.fermerFeuilles?.();
      const lancer = () => { if (window.EMOVIE_JEUX_FOOT) window.EMOVIE_JEUX_FOOT.ouvrir(c.jeuId);
        else window.QIDUEL_LANCER?.(c.jeuId); };
      if (window.EMOVIE_CHARGER_JEUX_FOOT) window.EMOVIE_CHARGER_JEUX_FOOT(lancer); else lancer(); });
    f.querySelectorAll('[data-admin]').forEach(b => b.onclick = () => {
      const [action, cid] = b.dataset.admin.split('|');
      agir(admin(etat, action, cid, { par: profil().pseudo }), 'Action admin tracée'); });
    f.querySelectorAll('[data-corriger]').forEach(b => b.onclick = () => {
      const [cid, mid, vainqueur] = b.dataset.corriger.split('|');
      agir(admin(etat, 'corriger', cid, { matchId: mid, resultat: { vainqueur }, par: profil().pseudo }),
        'Résultat corrigé après vérification'); });
    f.querySelectorAll('[data-pref-notif]').forEach(c => c.onchange = () => {
      etat.prefsNotifs[c.dataset.prefNotif] = c.checked; sauver(); });
  }
  /* Branchement résultat de partie : le vainqueur du mini-jeu devient
     le résultat du match de compétition, sans casser competitif.js. */
  if (window.QIDUEL_COMP && !window.QIDUEL_COMP.__competitionsBranche) {
    const avant = window.QIDUEL_COMP.enregistrerResultatLocal.bind(window.QIDUEL_COMP);
    window.QIDUEL_COMP.enregistrerResultatLocal = (r) => {
      const res = avant(r);
      try {
        if (etat.matchEnCours) {
          const scores = {}; r.classement.forEach(c => scores[c.pseudo] = c.score || 0);
          resultatMatch(etat, etat.matchEnCours.competitionId, etat.matchEnCours.matchId,
            { vainqueur: r.egalite ? null : (r.classement.find(c => c.rang === 1) || {}).pseudo,
              nul: !!r.egalite, scores });
          localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(etat.matchEnCours.joueursAvant));
          etat.matchEnCours = null; sauver();
          window.toast?.('Résultat du match de compétition enregistré');
        }
      } catch (e) { /* la compétition ne bloque jamais la partie */ }
      return res;
    };
    window.QIDUEL_COMP.__competitionsBranche = true;
  }
  api.ouvrir = ouvrir; api.etat = () => etat;
  return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = EMOVIE_COMPETITIONS;
if (typeof window !== 'undefined') window.EMOVIE_COMPETITIONS = EMOVIE_COMPETITIONS;

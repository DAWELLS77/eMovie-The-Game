'use strict';
/* eMovie PROMPT 018 — Performances, statistiques avancées et Hall of Fame
   personnel football. Tout est recalculé depuis les événements de parties
   validées stockés sur l'appareil : aucun record modifiable à la main,
   aucune partie annulée/non validée dans les stats officielles, local non
   synchronisé distingué du vérifié en ligne (Supabase pas encore branché). */
const EMOVIE_CARRIERE = (() => {
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const num = v => (Number.isFinite(+v) ? +v : 0);
  const pct = (a, b) => (b ? Math.round(100 * a / b) : 0);
  const ANCRE_SAISON = new Date('2026-12-23T00:00:00').getTime();
  const DUREE_SAISON = 70 * 864e5;

  /* ---------- Événements de partie : validation et déduplication ---------- */
  function estValidee(h) {
    if (!h || !h.id || !h.jeuId) return false;
    if (h.valide === false) return false;
    if (['annulee', 'annule', 'non-validee', 'interrompue'].includes(norm(h.statut))) return false;
    return ['victoire', 'defaite', 'egalite'].includes(h.issue);
  }
  function sourceDe(h) {
    return (h.source === 'online-verifie' || h.verifieServeur) ? 'online-verifie' : 'local';
  }
  /* Dédoublonne par id (anti double comptabilisation), exclut annulées et
     non validées, trie chronologiquement croissant. */
  function evenements(historique = []) {
    const vus = new Set(), out = [];
    [...historique].forEach(h => {
      if (!estValidee(h) || vus.has(h.id)) return;
      vus.add(h.id); out.push({ ...h, source: sourceDe(h), details: h.details || {} });
    });
    return out.sort((a, b) => new Date(a.date) - new Date(b.date));
  }
  function suspectes(historique = []) {
    return evenements(historique).filter(h =>
      (h.dureeMs > 0 && h.dureeMs < 3000) || num(h.score) > 100000 || h.suspect)
      .map(h => ({ id: h.id, jeuNom: h.jeuNom || h.jeuId, date: h.date,
        raison: h.suspect ? 'signalée' : (num(h.score) > 100000 ? 'score impossible' : 'partie éclair') }));
  }

  /* ---------- Statistiques globales ---------- */
  function statsGlobales(historique = [], extra = {}) {
    const ev = evenements(historique);
    const s = { parties: ev.length, victoires: 0, defaites: 0, nuls: 0, points: 0, xp: 0,
      correctes: 0, incorrectes: 0, reponses: 0, tempsReponseMs: 0, indices: 0,
      defisReussis: 0, defisEchoues: 0, participationsEquipe: 0, tempsJeuMs: 0,
      serieActuelle: 0, meilleureSerie: 0, meilleurScore: 0,
      tournois: num(extra.tournois), trophees: num(extra.trophees),
      parSource: { local: 0, 'online-verifie': 0 }, detailsTransmis: 0 };
    let serie = 0;
    ev.forEach(h => {
      const d = h.details;
      if (h.issue === 'victoire') { s.victoires++; serie++; }
      else if (h.issue === 'defaite') { s.defaites++; serie = 0; }
      else s.nuls++;
      s.meilleureSerie = Math.max(s.meilleureSerie, serie);
      s.points += num(h.score); s.xp += num(h.xp); s.tempsJeuMs += num(h.dureeMs);
      s.meilleurScore = Math.max(s.meilleurScore, num(h.score));
      s.parSource[h.source]++;
      if (Object.keys(d).length) s.detailsTransmis++;
      s.correctes += num(d.reponsesCorrectes); s.incorrectes += num(d.reponsesIncorrectes);
      s.tempsReponseMs += num(d.tempsReponseMs); s.indices += num(d.indicesUtilises);
      s.defisReussis += num(d.defisReussis); s.defisEchoues += num(d.defisEchoues);
      if (d.equipe || d.participationEquipe) s.participationsEquipe++;
    });
    s.serieActuelle = serie;
    s.reponses = s.correctes + s.incorrectes;
    s.tauxVictoire = pct(s.victoires, s.parties);
    s.precision = s.reponses ? pct(s.correctes, s.reponses) : null;
    s.tempsReponseMoyenMs = s.reponses && s.tempsReponseMs
      ? Math.round(s.tempsReponseMs / s.reponses) : null;
    s.nonSynchronisees = s.parSource.local;
    return s;
  }

  /* ---------- Statistiques par mini-jeu (extracteurs extensibles) ---------- */
  const contient = (h, mots) => mots.some(m => norm(h.jeuId).includes(m) || norm(h.jeuNom).includes(m));
  const EXTRACTEURS = [
    { id: 'undercover', nom: 'Undercover / Imposteur',
      concerne: h => contient(h, ['undercover', 'imposteur']),
      extraire: ev => {
        const imp = ev.filter(h => h.details.role === 'imposteur');
        const inn = ev.filter(h => h.details.role && h.details.role !== 'imposteur');
        return { 'Victoires imposteur': imp.filter(h => h.issue === 'victoire').length + '/' + imp.length,
          'Victoires innocent': inn.filter(h => h.issue === 'victoire').length + '/' + inn.length,
          'Taux de détection': inn.length ? pct(inn.filter(h => h.issue === 'victoire').length, inn.length) + ' %' : '—',
          'Bluff réussi': imp.length ? pct(imp.filter(h => h.issue === 'victoire').length, imp.length) + ' %' : '—' };
      } },
    { id: 'blind-ranking', nom: 'Blind Ranking',
      concerne: h => contient(h, ['blind']),
      extraire: ev => ({ 'Classements réalisés': ev.length,
        'Score moyen': ev.length ? Math.round(ev.reduce((a, h) => a + num(h.score), 0) / ev.length) : 0,
        'Classements parfaits': ev.filter(h => h.details.parfait).length,
        'Meilleur résultat': Math.max(0, ...ev.map(h => num(h.score))) }) },
    { id: 'draft-xi', nom: 'Draft XI',
      concerne: h => contient(h, ['draft']),
      extraire: ev => { const budgets = ev.map(h => num(h.details.budgetUtilise)).filter(Boolean);
        return { 'Équipes construites': ev.length,
          'Victoires': ev.filter(h => h.issue === 'victoire').length,
          'Budget moyen utilisé': budgets.length ? Math.round(budgets.reduce((a, b) => a + b, 0) / budgets.length) : '—',
          'Contraintes relevées': ev.filter(h => h.details.contrainte).length }; } },
    { id: 'quiz', nom: 'Quiz Football',
      concerne: h => contient(h, ['quiz', 'qui-est', 'mystere', 'vrai-faux', 'defi']),
      extraire: ev => { const c = ev.reduce((a, h) => a + num(h.details.reponsesCorrectes), 0);
        const i = ev.reduce((a, h) => a + num(h.details.reponsesIncorrectes), 0);
        const t = ev.reduce((a, h) => a + num(h.details.tempsReponseMs), 0);
        return { 'Questions répondues': c + i, 'Réponses correctes': c,
          'Précision': (c + i) ? pct(c, c + i) + ' %' : '—',
          'Temps moyen / réponse': (c + i) && t ? Math.round(t / (c + i) / 100) / 10 + ' s' : '—',
          'Meilleure série de réponses': Math.max(0, ...ev.map(h => num(h.details.meilleureSerieReponses))) }; } },
  ];
  /* Chaque mini-jeu peut déclarer ses propres stats sans toucher au central :
     enregistrerExtracteur({id, nom, concerne, extraire}). */
  function statsParJeu(historique = [], extracteurs = EXTRACTEURS) {
    const ev = evenements(historique), par = {};
    ev.forEach(h => {
      const j = par[h.jeuId] || (par[h.jeuId] = { jeuId: h.jeuId, jeuNom: h.jeuNom || h.jeuId,
        univers: h.univers || 'football', parties: 0, victoires: 0, defaites: 0, nuls: 0,
        points: 0, meilleurScore: 0, tempsMs: 0, specifiques: {} });
      j.parties++; j.points += num(h.score); j.tempsMs += num(h.dureeMs);
      j.meilleurScore = Math.max(j.meilleurScore, num(h.score));
      if (h.issue === 'victoire') j.victoires++; else if (h.issue === 'defaite') j.defaites++; else j.nuls++;
    });
    Object.values(par).forEach(j => {
      j.tauxVictoire = pct(j.victoires, j.parties);
      j.scoreMoyen = j.parties ? Math.round(j.points / j.parties) : 0;
      const evJeu = ev.filter(h => h.jeuId === j.jeuId);
      extracteurs.filter(x => evJeu.some(x.concerne)).forEach(x => {
        j.specifiques[x.nom] = x.extraire(evJeu.filter(x.concerne)); });
    });
    return Object.values(par).sort((a, b) => b.parties - a.parties || b.points - a.points);
  }

  /* ---------- Records personnels (recalculés, jamais éditables) ---------- */
  function records(historique = []) {
    const ev = evenements(historique);
    const defs = [
      { id: 'serie-reponses', nom: 'Plus grande série de bonnes réponses', unite: 'réponses',
        valeur: h => num(h.details.meilleureSerieReponses) || null },
      { id: 'score', nom: 'Plus grand score en une partie', unite: 'pts',
        valeur: h => num(h.score) || null },
      { id: 'victoire-rapide', nom: 'Victoire la plus rapide', unite: 's', inverse: true,
        valeur: h => (h.issue === 'victoire' && h.dureeMs > 0) ? Math.round(h.dureeMs / 100) / 10 : null },
      { id: 'blind', nom: 'Meilleur classement aveugle', unite: 'pts',
        valeur: h => contient(h, ['blind']) ? (num(h.score) || null) : null },
      { id: 'identifies', nom: 'Plus de joueurs identifiés en une partie', unite: 'joueurs',
        valeur: h => num(h.details.identifies) || null },
    ];
    const out = defs.map(d => {
      let best = null; const historiqueRec = [];
      ev.forEach(h => {
        const v = d.valeur(h); if (v === null || v === undefined) return;
        if (!best || (d.inverse ? v < best.valeur : v > best.valeur)) {
          best = { valeur: v, date: h.date, jeuId: h.jeuId, jeuNom: h.jeuNom || h.jeuId,
            contexte: (h.competition || h.mode || 'local') + ' · rang ' + (h.rang || '—') + '/' + (h.joueurs || '—'),
            preuveId: h.id };
          historiqueRec.push({ valeur: v, date: h.date, preuveId: h.id });
        }
      });
      return { id: d.id, nom: d.nom, unite: d.unite, ...(best || { valeur: null }),
        historique: historiqueRec };
    });
    /* Séries de victoires et de duels, meilleur taux par jeu (≥ 3 parties). */
    const serieMax = filtre => {
      let m = 0, c = 0, preuve = null;
      ev.forEach(h => { if (!filtre(h)) return;
        c = h.issue === 'victoire' ? c + 1 : 0;
        if (c > m) { m = c; preuve = h; } });
      return { valeur: m || null, date: preuve && preuve.date,
        jeuNom: preuve && (preuve.jeuNom || preuve.jeuId), preuveId: preuve && preuve.id,
        contexte: preuve ? 'série close le ' + String(preuve.date).slice(0, 10) : '', historique: [] };
    };
    out.push({ id: 'serie-victoires', nom: 'Plus longue série de victoires', unite: 'victoires',
      ...serieMax(() => true) });
    out.push({ id: 'serie-duels', nom: 'Victoires consécutives en duel', unite: 'duels',
      ...serieMax(h => contient(h, ['duel', 'face', 'miroir', 'roi-du-terrain', 'bataille'])) });
    const parJeu = statsParJeu(ev).filter(j => j.parties >= 3)
      .sort((a, b) => b.tauxVictoire - a.tauxVictoire)[0];
    out.push({ id: 'taux-jeu', nom: 'Meilleur taux de réussite (jeu, 3+ parties)', unite: '%',
      valeur: parJeu ? parJeu.tauxVictoire : null, jeuNom: parJeu && parJeu.jeuNom,
      contexte: parJeu ? parJeu.victoires + '/' + parJeu.parties + ' parties' : '', historique: [] });
    return out;
  }

  /* ---------- Spécialités mesurables (jamais sur une seule partie) ---------- */
  const SPECIALITES = [
    { id: 'legendes', nom: 'Expert des légendes', icone: '👑', mots: ['legende', 'timeline', 'carriere', 'historique'] },
    { id: 'statistiques', nom: 'Spécialiste des statistiques', icone: '📊', mots: ['statistique', 'plus-ou-moins', 'valeur-cachee', 'face'] },
    { id: 'blind', nom: 'Roi du Blind Ranking', icone: '🙈', mots: ['blind', 'top-5', 'classement'] },
    { id: 'deduction', nom: 'Maître de la déduction', icone: '🕵️', mots: ['imposteur', 'undercover', 'detectif', 'intrus', 'fantome', 'bluff'] },
    { id: 'mercato', nom: 'Expert du mercato', icone: '💼', mots: ['mercato', 'transfert', 'encheres'] },
    { id: 'draft', nom: 'Stratège du Draft', icone: '♟️', mots: ['draft', 'ultimate', 'construis', 'survivant'] },
    { id: 'duels', nom: 'Champion des duels', icone: '⚔️', mots: ['duel', 'miroir', 'roi-du-terrain', 'bataille'] },
    { id: 'memoire', nom: 'Mémoire footballistique', icone: '🧠', mots: ['memory', 'memoire', 'visuel', 'reconnaissance', 'association'] },
  ];
  const MIN_SPECIALITE = 5;
  function specialites(historique = []) {
    const ev = evenements(historique);
    return SPECIALITES.map(sp => {
      const parties = ev.filter(h => contient(h, sp.mots));
      const victoires = parties.filter(h => h.issue === 'victoire').length;
      const taux = pct(victoires, parties.length);
      return { ...sp, parties: parties.length, victoires, taux,
        critere: MIN_SPECIALITE + '+ parties et 50 % de victoires',
        obtenue: parties.length >= MIN_SPECIALITE && taux >= 50,
        progression: Math.min(100, Math.round(100 * parties.length / MIN_SPECIALITE)) };
    }).sort((a, b) => (b.obtenue - a.obtenue) || b.parties - a.parties);
  }

  /* ---------- Historique filtrable ---------- */
  function filtrerHistorique(historique = [], f = {}) {
    return evenements(historique).reverse().filter(h => {
      if (f.jeuId && h.jeuId !== f.jeuId) return false;
      if (f.issue && h.issue !== f.issue) return false;
      if (f.mode && (h.mode || 'local') !== f.mode) return false;
      if (f.competition && norm(h.competition) !== norm(f.competition)) return false;
      if (f.depuis && new Date(h.date) < new Date(f.depuis)) return false;
      if (f.jusqua && new Date(h.date) > new Date(f.jusqua)) return false;
      return true;
    });
  }

  /* ---------- Graphiques exacts, périodes indiquées ---------- */
  const niveauDepuisXp = xp => Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1);
  function seriesHebdo(historique = [], semaines = 8, maintenant = new Date()) {
    const ev = evenements(historique);
    const lundi = d => { const x = new Date(d); x.setHours(0, 0, 0, 0);
      x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
    const fin = lundi(maintenant), out = [];
    let xpCum = ev.filter(h => new Date(h.date) < new Date(fin - (semaines - 1) * 7 * 864e5))
      .reduce((a, h) => a + num(h.xp), 0);
    let ptsCum = ev.filter(h => new Date(h.date) < new Date(fin - (semaines - 1) * 7 * 864e5))
      .reduce((a, h) => a + num(h.score), 0);
    for (let i = semaines - 1; i >= 0; i--) {
      const debut = new Date(fin - i * 7 * 864e5), finS = new Date(debut.getTime() + 7 * 864e5);
      const sem = ev.filter(h => new Date(h.date) >= debut && new Date(h.date) < finS);
      xpCum += sem.reduce((a, h) => a + num(h.xp), 0);
      ptsCum += sem.reduce((a, h) => a + num(h.score), 0);
      out.push({ debut: debut.toISOString(), label: debut.toLocaleDateString('fr-FR',
          { day: '2-digit', month: '2-digit' }),
        parties: sem.length, victoires: sem.filter(h => h.issue === 'victoire').length,
        tauxVictoire: sem.length ? pct(sem.filter(h => h.issue === 'victoire').length, sem.length) : null,
        pointsCumules: ptsCum, niveau: niveauDepuisXp(xpCum) });
    }
    return out;
  }
  function comparerPeriodes(historique = [], jours = 7, maintenant = new Date()) {
    const ev = evenements(historique), t = new Date(maintenant).getTime();
    const fenetre = (debut, fin) => statsGlobales(
      ev.filter(h => new Date(h.date).getTime() >= debut && new Date(h.date).getTime() < fin));
    const actuelle = fenetre(t - jours * 864e5, t + 1);
    const precedente = fenetre(t - 2 * jours * 864e5, t - jours * 864e5);
    return { jours, actuelle, precedente,
      delta: { parties: actuelle.parties - precedente.parties,
        victoires: actuelle.victoires - precedente.victoires,
        tauxVictoire: actuelle.tauxVictoire - precedente.tauxVictoire,
        points: actuelle.points - precedente.points } };
  }

  /* ---------- Comparaison de deux profils ---------- */
  function comparer(a, b) {
    const lignes = [
      ['Victoires', a.victoires, b.victoires], ['Taux de réussite %', a.tauxVictoire, b.tauxVictoire],
      ['Points cumulés', a.points, b.points], ['Niveau', a.niveau || 1, b.niveau || 1],
      ['Tournois remportés', a.tournoisGagnes || 0, b.tournoisGagnes || 0],
      ['Meilleure série', a.meilleureSerie, b.meilleureSerie],
      ['Parties', a.parties, b.parties],
    ].map(([nom, va, vb]) => ({ nom, a: va, b: vb,
      gagnant: va === vb ? 'egalite' : (va > vb ? 'a' : 'b') }));
    if (a.tempsReponseMoyenMs && b.tempsReponseMoyenMs) lignes.push({
      nom: 'Temps moyen de réponse (ms)', a: a.tempsReponseMoyenMs, b: b.tempsReponseMoyenMs,
      gagnant: a.tempsReponseMoyenMs === b.tempsReponseMoyenMs ? 'egalite'
        : (a.tempsReponseMoyenMs < b.tempsReponseMoyenMs ? 'a' : 'b') });
    const ratio = Math.max(a.parties, b.parties) / Math.max(1, Math.min(a.parties, b.parties));
    return { lignes, volumesComparables: ratio <= 3 && Math.min(a.parties, b.parties) >= 5,
      avertissement: ratio > 3 || Math.min(a.parties, b.parties) < 5
        ? 'Volumes de parties très différents (' + a.parties + ' contre ' + b.parties
          + ') : compare avec prudence.' : null };
  }

  /* ---------- Saisons et carrière (archive sans effacer) ---------- */
  function saisonDe(date) {
    const numero = Math.max(1, Math.floor((new Date(date) - ANCRE_SAISON) / DUREE_SAISON) + 1);
    const debut = ANCRE_SAISON + (numero - 1) * DUREE_SAISON;
    return { numero, debut: new Date(debut).toISOString(),
      fin: new Date(debut + DUREE_SAISON - 1).toISOString() };
  }
  function carriereSaisons(historique = [], maintenant = new Date(), archives = []) {
    const ev = evenements(historique), par = {};
    ev.forEach(h => { const s = saisonDe(h.date);
      (par[s.numero] = par[s.numero] || { ...s, parties: [] }).parties.push(h); });
    const actuelle = saisonDe(maintenant).numero;
    const saisons = Object.values(par).map(s => {
      const st = statsGlobales(s.parties);
      const arch = archives.find(a => a.numero === s.numero) || {};
      return { numero: s.numero, debut: s.debut, fin: s.fin, actuelle: s.numero === actuelle,
        parties: st.parties, victoires: st.victoires, tauxVictoire: st.tauxVictoire,
        points: st.points, niveauAtteint: arch.niveauAtteint || niveauDepuisXp(
          ev.filter(h => new Date(h.date) <= new Date(s.fin)).reduce((a, h) => a + num(h.xp), 0)),
        divisionAtteinte: arch.divisionAtteinte || null,
        meilleurClassement: arch.meilleurClassement || null,
        trophees: arch.trophees || [] };
    }).sort((a, b) => b.numero - a.numero);
    if (!saisons.some(s => s.actuelle)) saisons.unshift({ ...saisonDe(maintenant),
      actuelle: true, parties: 0, victoires: 0, tauxVictoire: 0, points: 0,
      niveauAtteint: niveauDepuisXp(ev.reduce((a, h) => a + num(h.xp), 0)),
      divisionAtteinte: null, meilleurClassement: null, trophees: [] });
    const mouvements = archives.filter(a => a.mouvement)
      .map(a => ({ saison: a.numero, mouvement: a.mouvement }));
    return { saisons, mouvements };
  }
  /* Archive la saison écoulée sans toucher à l'historique de carrière. */
  function archiverSaison(etat, numero, bilan) {
    if (etat.archivesSaisons.some(a => a.numero === numero)) return { ok: false, raison: 'déjà archivée' };
    etat.archivesSaisons.push({ numero, ...bilan, archiveeLe: new Date().toISOString() });
    return { ok: true };
  }

  /* ---------- Confidentialité ---------- */
  const VISIBILITES = ['public', 'amis', 'prive'];
  function peutVoir(prefs, relation, quoi) {
    if (relation === 'soi') return true;
    const vis = VISIBILITES.includes(prefs.visibilite) ? prefs.visibilite : 'public';
    if (vis === 'prive') return false;
    if (vis === 'amis' && relation !== 'ami') return false;
    if (quoi === 'stats' && prefs.statsPubliques === false) return false;
    if (quoi === 'historique' && prefs.historiquePrive) return false;
    if (quoi === 'trophees' && prefs.tropheesVisibles === false) return false;
    if (quoi === 'activite' && prefs.activiteMasquee) return false;
    return true;
  }

  /* ---------- Hall of Fame (depuis données réelles fournies) ---------- */
  function hallOfFame(src = {}) {
    const trophees = [];
    (src.competitions || []).forEach(c => {
      const moi = src.pseudo;
      if (c.statut === 'terminee' && norm(c.vainqueur) === norm(moi))
        trophees.push({ type: c.format === 'championnat' || c.format === 'ligue-privee'
            ? 'Championnat gagné' : 'Tournoi remporté', icone: '🏆', nom: c.nom,
          description: 'Vainqueur · ' + (c.format || 'compétition'), date: c.fin || c.debut });
      else if (c.statut === 'terminee' && (c.participants || []).some(p => norm(p) === norm(moi)))
        trophees.push({ type: 'Finale / compétition disputée', icone: '🎖️', nom: c.nom,
          description: 'Vainqueur : ' + (c.vainqueur || '—'), date: c.fin || c.debut });
    });
    (src.tournois || []).filter(t => norm(t.vainqueur) === norm(src.pseudo))
      .forEach(t => trophees.push({ type: 'Tournoi remporté', icone: '🏆', nom: t.nom,
        description: 'Format ' + (t.format || 'élimination'), date: t.date || null }));
    (src.badges || []).forEach(b => trophees.push({
      type: ['epique', 'legendaire'].includes(b.rarete) ? 'Badge rare' : 'Succès débloqué',
      icone: b.icone || '🏅', nom: b.nom, description: b.condition || b.categorie || '',
      date: b.date || null }));
    (src.titres || []).filter(t => t.debloque).forEach(t => trophees.push({
      type: 'Titre obtenu', icone: '🏷️', nom: t.nom, description: t.condition || '', date: null }));
    (src.albums || []).filter(a => a.complet).forEach(a => trophees.push({
      type: 'Collection terminée', icone: '🃏', nom: (a.album && a.album.nom) || a.nom,
      description: 'Album complété', date: null }));
    (src.recompenses || []).forEach(r => trophees.push({
      type: 'Récompense spéciale', icone: '🎁', nom: r.nom || r.titre,
      description: r.description || '', date: r.date || null }));
    (src.distinctions || []).forEach(d => trophees.push({
      type: 'Distinction saisonnière', icone: '🌟', nom: d.nom,
      description: d.description || '', date: d.date || null }));
    return trophees.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }

  /* ---------- État local : préférences seulement, jamais les records ---------- */
  function etatInitial() {
    return { version: 1, specialitesFavorites: [], archivesSaisons: [],
      confidentialite: { visibilite: 'public', statsPubliques: true, historiquePrive: false,
        tropheesVisibles: true, activiteMasquee: false },
      journalModifications: [] };
  }
  function restaurer(json) {
    try { const e = JSON.parse(json);
      if (!e || e.version !== 1) return etatInitial();
      return { ...etatInitial(), ...e,
        confidentialite: { ...etatInitial().confidentialite, ...(e.confidentialite || {}) } };
    } catch { return etatInitial(); }
  }
  const serialiser = etat => JSON.stringify(etat);
  function basculerFavorite(etat, id) {
    const i = etat.specialitesFavorites.indexOf(id);
    if (i >= 0) etat.specialitesFavorites.splice(i, 1);
    else { if (etat.specialitesFavorites.length >= 3) return { ok: false, raison: '3 favorites maximum' };
      etat.specialitesFavorites.push(id); }
    return { ok: true, favorites: [...etat.specialitesFavorites] };
  }
  const CONTRAT_ONLINE = { serveur: 'Supabase (à brancher)',
    garanties: ['événements de partie signés et validés côté serveur',
      'statistiques recalculables depuis les événements, jamais éditables par le client',
      'anti double comptabilisation par identifiant unique de partie',
      'RLS : profil et historique selon confidentialité choisie',
      'détection des performances suspectes avant classement officiel',
      'reprise après déconnexion par instantané autorisé'] };
  const REGLES_CLASSEMENTS = 'Classements sur résultats validés uniquement : parties annulées, '
    + 'non validées ou suspectes exclues ; points compétitifs Elo par difficulté et adversaires ; '
    + 'règles publiques, aucun faux joueur.';

  const api = { estValidee, evenements, suspectes, statsGlobales, statsParJeu, EXTRACTEURS,
    records, SPECIALITES, specialites, filtrerHistorique, seriesHebdo, comparerPeriodes,
    comparer, saisonDe, carriereSaisons, archiverSaison, VISIBILITES, peutVoir, hallOfFame,
    etatInitial, restaurer, serialiser, basculerFavorite, CONTRAT_ONLINE, REGLES_CLASSEMENTS,
    niveauDepuisXp, norm };
  if (typeof document === 'undefined') return api;

  /* ================= UI ================= */
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let etat = restaurer(localStorage.getItem('emovie-carriere-v1') || 'null');
  const sauver = () => localStorage.setItem('emovie-carriere-v1', serialiser(etat));
  let onglet = 'vue', filtreHist = { jeuId: '', issue: '', mode: '', periode: '' }, detailId = null;
  let compareAvec = '';

  function contexte() {
    const soc = window.QIDUEL_SOCIAL ? QIDUEL_SOCIAL.etat() : { profil: { pseudo: 'Invité' }, historique: [], amis: [] };
    const profil = soc.profil, historique = soc.historique || [];
    const comp = window.QIDUEL_COMP ? QIDUEL_COMP.etat() : { joueurs: {}, tournois: [], resultats: [] };
    const moiComp = comp.joueurs[norm(profil.pseudo)] || { points: 1000, parties: 0, victoires: 0 };
    const division = window.QIDUEL_COMP ? QIDUEL_COMP.division(moiComp.points)
      : { nom: 'Bronze', icone: '🥉', palier: 'III' };
    const prog = window.QIDUEL_PROG ? QIDUEL_PROG.etat() : { journalXP: [] };
    const xpBonus = (prog.journalXP || []).reduce((a, j) => a + (j.xp || 0), 0);
    const competitions = (() => { try {
      return JSON.parse(localStorage.getItem('emovie-competitions-v1') || 'null')?.competitions || [];
    } catch { return []; } })();
    const cartes = (() => { try {
      return JSON.parse(localStorage.getItem('emovie-cartes-v1') || 'null') || {};
    } catch { return {}; } })();
    const st = statsGlobales(historique, {
      tournois: competitions.filter(c => (c.participants || []).some(p => norm(p) === norm(profil.pseudo))).length
        + (comp.tournois || []).length });
    const xpTotal = st.xp + xpBonus;
    const badges = window.QIDUEL_PROG
      ? QIDUEL_PROG.badges({ ...st, niveau: niveauDepuisXp(xpTotal), parUnivers: {}, parJeu: {} }, historique)
      : [];
    const titres = window.QIDUEL_PROG
      ? QIDUEL_PROG.titres({ ...st, niveau: niveauDepuisXp(xpTotal) }, historique, { badges: badges.length }) : [];
    const albums = (cartes.albumsReclames || []).map(id => ({ complet: true, nom: 'Album ' + id }));
    const trophees = hallOfFame({ pseudo: profil.pseudo, competitions,
      tournois: comp.tournois || [], badges, titres, albums });
    st.trophees = trophees.length;
    st.tournoisGagnes = trophees.filter(t => /remporté|gagné/.test(t.type)).length;
    st.niveau = niveauDepuisXp(xpTotal);
    return { soc, profil, historique, comp, moiComp, division, st, xpTotal, trophees, competitions };
  }
  const fmtDuree = ms => ms >= 36e5 ? Math.round(ms / 36e5 * 10) / 10 + ' h'
    : Math.round(ms / 6e4) + ' min';
  const fmtDate = d => d ? new Date(d).toLocaleDateString('fr-FR') : '—';
  const tuiles = liste => '<div class="profil-stats">' + liste.map(([v, l]) =>
    '<div><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>').join('') + '</div>';
  function barres(serie, cle, format) {
    const max = Math.max(1, ...serie.map(x => x[cle] || 0));
    return '<div class="carr-graph" role="img" aria-label="Graphique">' + serie.map(x =>
      '<div class="carr-col"><span>' + esc(format ? format(x[cle]) : (x[cle] ?? '—')) + '</span>'
      + '<i style="height:' + Math.max(4, Math.round(100 * (x[cle] || 0) / max)) + '%"></i>'
      + '<small>' + esc(x.label) + '</small></div>').join('') + '</div>';
  }

  function corpsVue(c) {
    const parJeu = statsParJeu(c.historique);
    const specs = specialites(c.historique).filter(s => s.obtenue);
    const avatar = window.QIDUEL_SOCIAL
      ? (QIDUEL_SOCIAL.AVATARS.find(a => a.id === c.profil.avatar) || {}).icone || '⚔️' : '⚔️';
    return '<div class="carr-fiche"><div class="carr-ava" style="border-color:'
      + esc(c.profil.couleur || '#FF5A5F') + '">' + avatar + '</div><div>'
      + '<h3>' + esc(c.profil.pseudo) + '</h3><p>' + esc(c.profil.idPublic || '')
      + ' · Niveau ' + c.st.niveau + ' · ' + c.xpTotal + ' XP</p>'
      + '<p>' + c.division.icone + ' ' + esc(c.division.nom) + ' ' + esc(c.division.palier)
      + ' · ' + c.moiComp.points + ' pts compétitifs · inscrit le ' + fmtDate(c.profil.creeLe) + '</p>'
      + '<p>' + (specs.length ? specs.map(s => s.icone + ' ' + esc(s.nom)).join(' · ')
        : 'Spécialités à débloquer : 5+ parties et 50 % de victoires dans une famille.') + '</p></div></div>'
      + tuiles([[c.st.parties, 'parties'], [c.st.victoires, 'victoires'], [c.st.defaites, 'défaites'],
        [c.st.tauxVictoire + ' %', 'taux de victoire'], [c.st.serieActuelle, 'série actuelle'],
        [c.st.meilleureSerie, 'meilleure série'], [c.st.points, 'points cumulés'],
        [fmtDuree(c.st.tempsJeuMs), 'temps de jeu']])
      + '<h3>Mini-jeux favoris</h3><p class="salon-note">'
      + (parJeu.length ? parJeu.slice(0, 3).map(j => esc(j.jeuNom) + ' (' + j.parties + ')').join(' · ')
        : 'Aucune partie validée pour l’instant : termine un mini-jeu local avec ton pseudo.')
      + '</p><p class="salon-note">📱 ' + c.st.parSource.local + ' partie(s) locale(s) non synchronisée(s) · ☁️ '
      + c.st.parSource['online-verifie'] + ' vérifiée(s) en ligne. Le vérifié serveur arrive avec Supabase, rien n’est inventé.</p>';
  }
  function corpsStats(c) {
    const parJeu = statsParJeu(c.historique);
    const serie = seriesHebdo(c.historique, 8);
    const cmp = comparerPeriodes(c.historique, 7);
    return tuiles([[c.st.parties, 'disputées'], [c.st.victoires, 'gagnées'], [c.st.defaites, 'perdues'],
      [c.st.nuls, 'nuls'], [c.st.points, 'points'], [c.st.correctes, 'réponses correctes'],
      [c.st.incorrectes, 'réponses incorrectes'],
      [c.st.precision === null ? '—' : c.st.precision + ' %', 'précision'],
      [c.st.tempsReponseMoyenMs === null ? '—' : Math.round(c.st.tempsReponseMoyenMs / 100) / 10 + ' s', 'temps moyen / réponse'],
      [c.st.defisReussis, 'défis réussis'], [c.st.defisEchoues, 'défis échoués'],
      [c.st.indices, 'indices utilisés'], [c.st.participationsEquipe, 'participations équipe'],
      [c.st.tournois, 'tournois disputés'], [c.st.trophees, 'trophées']])
      + (c.st.detailsTransmis ? '' : '<p class="salon-note">Réponses, indices et temps de réponse apparaîtront quand les mini-jeux transmettront ces détails ; aucun chiffre inventé.</p>')
      + '<h3>Activité par semaine (8 semaines)</h3>' + barres(serie, 'parties')
      + '<h3>Taux de victoire par semaine (%)</h3>' + barres(serie, 'tauxVictoire')
      + '<h3>Points cumulés</h3>' + barres(serie, 'pointsCumules')
      + '<h3>Niveau atteint</h3>' + barres(serie, 'niveau')
      + '<h3>Répartition des résultats</h3><p class="salon-note">🏆 ' + c.st.victoires + ' victoires · 🤝 '
      + c.st.nuls + ' nuls · ⚔️ ' + c.st.defaites + ' défaites sur ' + c.st.parties + ' parties validées.</p>'
      + '<h3>7 derniers jours contre 7 précédents</h3><p class="salon-note">Parties '
      + cmp.actuelle.parties + ' (' + (cmp.delta.parties >= 0 ? '+' : '') + cmp.delta.parties + ') · victoires '
      + cmp.actuelle.victoires + ' · taux ' + cmp.actuelle.tauxVictoire + ' % ('
      + (cmp.delta.tauxVictoire >= 0 ? '+' : '') + cmp.delta.tauxVictoire + ' pts) · points '
      + cmp.actuelle.points + '.</p>'
      + '<h3>Par mini-jeu</h3>' + (parJeu.length ? parJeu.map(j =>
        '<div class="comp-tournoi"><b>' + esc(j.jeuNom) + '</b> <small>' + j.parties + ' parties · '
        + j.victoires + ' V · ' + j.tauxVictoire + ' % · score moyen ' + j.scoreMoyen
        + ' · meilleur ' + j.meilleurScore + '</small>'
        + Object.entries(j.specifiques).map(([nom, vals]) => '<p class="salon-note">' + esc(nom) + ' : '
          + Object.entries(vals).map(([k, v]) => esc(k) + ' ' + esc(v)).join(' · ') + '</p>').join('')
        + '</div>').join('') : '<p class="salon-note">Aucune partie validée.</p>');
  }
  function corpsRecords(c) {
    return records(c.historique).map(r => '<div class="ami-ligne"><span>'
      + (r.valeur === null ? '🔒' : '🏅') + ' <b>' + esc(r.nom) + '</b><br><small>'
      + (r.valeur === null ? 'Pas encore de donnée validée'
        : esc(r.valeur) + ' ' + esc(r.unite) + ' · ' + esc(r.jeuNom || '') + ' · ' + fmtDate(r.date)
          + (r.contexte ? ' · ' + esc(r.contexte) : '') + (r.preuveId ? ' · preuve ' + esc(r.preuveId) : ''))
      + (r.historique && r.historique.length > 1 ? '<br>Progression : '
        + r.historique.map(x => esc(x.valeur) + ' (' + fmtDate(x.date) + ')').join(' → ') : '')
      + '</small></span></div>').join('')
      + '<p class="salon-note">Records recalculés depuis tes parties validées : impossible de les modifier à la main.</p>';
  }
  function corpsPalmares(c) {
    return c.trophees.length ? '<div class="carr-trophees">' + c.trophees.map(t =>
      '<div class="carr-trophee"><span>' + t.icone + '</span><b>' + esc(t.nom) + '</b><small>'
      + esc(t.type) + (t.description ? ' · ' + esc(t.description) : '')
      + (t.date ? ' · ' + fmtDate(t.date) : '') + '</small></div>').join('') + '</div>'
      : '<p class="salon-note">Ton Hall of Fame est vide pour l’instant : tournois, badges rares, titres et albums complétés viendront s’y exposer.</p>';
  }
  function corpsHistorique(c) {
    const jeux = [...new Map(evenements(c.historique).map(h => [h.jeuId, h.jeuNom || h.jeuId])).entries()];
    const depuis = filtreHist.periode ? new Date(Date.now() - (+filtreHist.periode) * 864e5).toISOString() : '';
    const liste = filtrerHistorique(c.historique, { jeuId: filtreHist.jeuId,
      issue: filtreHist.issue, mode: filtreHist.mode, depuis });
    const detail = detailId ? liste.find(h => h.id === detailId) : null;
    return '<div class="comp-filtres">'
      + '<label>Mini-jeu<select id="ch-jeu"><option value="">Tous</option>'
      + jeux.map(([id, nom]) => '<option value="' + esc(id) + '"' + (filtreHist.jeuId === id ? ' selected' : '')
        + '>' + esc(nom) + '</option>').join('') + '</select></label>'
      + '<label>Résultat<select id="ch-issue"><option value="">Tous</option>'
      + [['victoire', 'Victoires'], ['defaite', 'Défaites'], ['egalite', 'Nuls']].map(([v, l]) =>
        '<option value="' + v + '"' + (filtreHist.issue === v ? ' selected' : '') + '>' + l + '</option>').join('')
      + '</select></label>'
      + '<label>Mode<select id="ch-mode"><option value="">Tous</option>'
      + [['local', 'Local'], ['online', 'En ligne']].map(([v, l]) =>
        '<option value="' + v + '"' + (filtreHist.mode === v ? ' selected' : '') + '>' + l + '</option>').join('')
      + '</select></label>'
      + '<label>Période<select id="ch-periode"><option value="">Tout</option>'
      + [['7', '7 jours'], ['30', '30 jours'], ['70', 'Saison (70 j)']].map(([v, l]) =>
        '<option value="' + v + '"' + (filtreHist.periode === v ? ' selected' : '') + '>' + l + '</option>').join('')
      + '</select></label></div>'
      + (detail ? '<div class="comp-tournoi"><b>' + esc(detail.jeuNom || detail.jeuId) + '</b> <small>'
        + fmtDate(detail.date) + ' · ' + esc(detail.issue) + ' · rang ' + (detail.rang || '—') + '/'
        + (detail.joueurs || '—') + ' · ' + num(detail.score) + ' pts · '
        + Math.round(num(detail.dureeMs) / 1000) + ' s · mode ' + esc(detail.mode || 'local')
        + (detail.competition ? ' · ' + esc(detail.competition) : '')
        + ' · source ' + esc(detail.source) + '</small>'
        + '<p class="salon-note">Adversaires : '
        + esc((detail.adversaires || []).join(', ') || 'non transmis pour cette partie')
        + '<br>Preuve : ' + esc(detail.id) + '</p></div>' : '')
      + (liste.length ? liste.slice(0, 50).map(h => '<button type="button" class="carte-ligne" data-detail="'
        + esc(h.id) + '"><span>' + (h.issue === 'victoire' ? '🏆' : h.issue === 'egalite' ? '🤝' : '⚔️')
        + ' <b>' + esc(h.jeuNom || h.jeuId) + '</b> <small>' + fmtDate(h.date) + ' · rang '
        + (h.rang || '—') + '/' + (h.joueurs || '—') + ' · ' + esc(h.mode || 'local') + '</small></span>'
        + '<b>' + num(h.score) + ' pts</b></button>').join('')
        : '<p class="salon-note">Aucune partie validée avec ces filtres.</p>');
  }
  function corpsSpecialites(c) {
    return specialites(c.historique).map(s => '<div class="ami-ligne"><span>'
      + s.icone + ' <b>' + esc(s.nom) + '</b> ' + (s.obtenue ? '✅' : '🔒')
      + '<br><small>' + s.parties + ' parties · ' + s.victoires + ' victoires · ' + s.taux
      + ' % · critère : ' + esc(s.critere) + '</small>'
      + '<span class="barre-prog"><i style="width:' + s.progression + '%"></i></span></span>'
      + '<button type="button" data-favorite="' + s.id + '">'
      + (etat.specialitesFavorites.includes(s.id) ? '⭐ Favorite' : '☆ Mettre en avant') + '</button></div>').join('');
  }
  function corpsComparaisons(c) {
    const autres = Object.values(c.comp.joueurs || {})
      .filter(j => norm(j.pseudo) !== norm(c.profil.pseudo));
    if (!autres.length) return '<p class="salon-note">Aucun autre joueur local enregistré : joue une partie à plusieurs sur cet appareil, puis compare vos carrières ici. La comparaison entre appareils attend Supabase.</p>';
    const autre = autres.find(j => norm(j.pseudo) === norm(compareAvec)) || autres[0];
    const statsAutre = { parties: autre.parties || 0, victoires: autre.victoires || 0,
      tauxVictoire: autre.parties ? pct(autre.victoires, autre.parties) : 0,
      points: autre.points || 1000, niveau: autre.niveau || 1,
      meilleureSerie: autre.meilleureSerie || 0, tournoisGagnes: 0, tempsReponseMoyenMs: null };
    const statsMoi = { ...c.st, points: c.moiComp.points };
    const cmp = comparer(statsMoi, statsAutre);
    const parJeuMoi = statsParJeu(c.historique);
    return '<label>Comparer avec<select id="ch-compare">'
      + autres.map(j => '<option' + (norm(j.pseudo) === norm(autre.pseudo) ? ' selected' : '')
        + '>' + esc(j.pseudo) + '</option>').join('') + '</select></label>'
      + (cmp.avertissement ? '<p class="salon-alerte">⚠️ ' + esc(cmp.avertissement) + '</p>' : '')
      + cmp.lignes.map(l => '<div class="carr-vs"><span class="' + (l.gagnant === 'a' ? 'gagne' : '') + '">'
        + esc(l.a) + '</span><small>' + esc(l.nom) + '</small><span class="'
        + (l.gagnant === 'b' ? 'gagne' : '') + '">' + esc(l.b) + '</span></div>').join('')
      + '<p class="salon-note">Toi à gauche, ' + esc(autre.pseudo) + ' à droite. Par mini-jeu (toi) : '
      + (parJeuMoi.slice(0, 3).map(j => esc(j.jeuNom) + ' ' + j.tauxVictoire + ' %').join(' · ') || '—')
      + '. Records et tournois de l’autre joueur : visibles dès la synchronisation online, selon sa confidentialité.</p>'
      + '<h3>Classements</h3><p class="salon-note">' + esc(REGLES_CLASSEMENTS) + '</p>'
      + (window.QIDUEL_COMP ? [['Général', {}], ['Hebdomadaire', { periode: 'semaine' }],
          ['Saison', { periode: 'saison' }],
          ['Amis', { amis: [c.profil.pseudo, ...(c.soc.amis || []).map(a => a.pseudo)] }]]
          .map(([nom, opts]) => { const lignes = QIDUEL_COMP.lignes(c.comp, opts);
            const moi = lignes.find(x => norm(x.pseudo) === norm(c.profil.pseudo));
            return '<p class="salon-note">' + nom + ' : ' + (moi
              ? 'position ' + moi.position + '/' + lignes.length + ' · ' + moi.points + ' pts · évolution '
                + (moi.evolution >= 0 ? '▲ +' : '▼ ') + moi.evolution
              : 'pas encore classé') + '</p>'; }).join('')
          + '<p class="salon-note">Par mini-jeu et par spécialité : onglet Classements de l’accueil, filtres dédiés.</p>'
        : '');
  }
  function corpsSaisons(c) {
    const { saisons, mouvements } = carriereSaisons(c.historique, new Date(), etat.archivesSaisons);
    const conf = etat.confidentialite;
    return saisons.map(s => '<div class="comp-tournoi"><b>Saison ' + s.numero
      + (s.actuelle ? ' · en cours' : '') + '</b> <small>' + fmtDate(s.debut) + ' → ' + fmtDate(s.fin)
      + '</small><p class="salon-note">' + s.parties + ' parties · ' + s.victoires + ' victoires · '
      + s.tauxVictoire + ' % · ' + s.points + ' pts · niveau atteint ' + s.niveauAtteint
      + (s.divisionAtteinte ? ' · division ' + esc(s.divisionAtteinte) : '')
      + (s.meilleurClassement ? ' · meilleur classement ' + s.meilleurClassement : '')
      + (s.trophees.length ? ' · trophées : ' + s.trophees.map(esc).join(', ') : '') + '</p></div>').join('')
      + (mouvements.length ? '<p class="salon-note">Promotions / rétrogradations : '
        + mouvements.map(m => 'S' + m.saison + ' ' + esc(m.mouvement)).join(' · ') + '</p>'
        : '<p class="salon-note">Fin de saison : résultats archivés, historique de carrière jamais effacé.</p>')
      + '<h3>Confidentialité du profil</h3><form id="form-conf" class="salon-form">'
      + '<label>Visibilité<select name="visibilite">'
      + [['public', 'Profil public'], ['amis', 'Amis uniquement'], ['prive', 'Profil privé']]
        .map(([v, l]) => '<option value="' + v + '"' + (conf.visibilite === v ? ' selected' : '')
          + '>' + l + '</option>').join('') + '</select></label>'
      + [['statsPubliques', 'Statistiques publiques'], ['historiquePrive', 'Historique privé'],
         ['tropheesVisibles', 'Trophées visibles'], ['activiteMasquee', 'Activité masquée']]
        .map(([k, l]) => '<label class="case"><input type="checkbox" name="' + k + '"'
          + (conf[k] ? ' checked' : '') + '> ' + l + '</label>').join('')
      + '<button class="btn btn-principal" type="submit">Enregistrer</button></form>'
      + '<p class="salon-note">Respectée dans les comparaisons et classements dès la synchronisation online. En ligne : '
      + esc(CONTRAT_ONLINE.serveur) + ' — ' + CONTRAT_ONLINE.garanties.map(esc).join(' ; ') + '.</p>'
      + (suspectes(c.historique).length ? '<p class="salon-alerte">⚠️ Parties suspectes détectées : '
        + suspectes(c.historique).map(x => esc(x.jeuNom) + ' (' + esc(x.raison) + ')').join(', ')
        + '. Examen serveur dès le branchement.</p>' : '');
  }

  function ouvrir() {
    let f = $('#feuille-carriere');
    if (!f) { f = document.createElement('section');
      f.className = 'feuille feuille-large'; f.id = 'feuille-carriere';
      f.setAttribute('aria-labelledby', 't-carriere'); document.body.appendChild(f); }
    const c = contexte();
    const corps = { vue: corpsVue, stats: corpsStats, records: corpsRecords,
      palmares: corpsPalmares, historique: corpsHistorique, specialites: corpsSpecialites,
      comparaisons: corpsComparaisons, saisons: corpsSaisons }[onglet](c);
    f.innerHTML = '<h2 id="t-carriere">🏅 Ma carrière football</h2>'
      + '<p class="salon-note">Fiche de carrière recalculée depuis tes parties validées sur cet appareil.</p>'
      + '<div class="comp-onglets">'
      + [['vue', 'Vue d’ensemble'], ['stats', 'Statistiques'], ['records', 'Records'],
         ['palmares', 'Palmarès'], ['historique', 'Historique'], ['specialites', 'Spécialités'],
         ['comparaisons', 'Comparaisons'], ['saisons', 'Saisons']]
        .map(([id, nom]) => '<button type="button" data-onglet-carr="' + id + '"'
          + (onglet === id ? ' aria-current="true"' : '') + '>' + nom + '</button>').join('')
      + '</div>' + corps
      + '<button class="fermer" type="button" data-fermer-carr>Fermer</button>';
    if (window.ouvrirFeuille) window.ouvrirFeuille('feuille-carriere');
    else { f.classList.add('ouvert'); $('#fond')?.classList.add('ouvert'); }
    f.querySelector('[data-fermer-carr]').onclick = () =>
      { f.classList.remove('ouvert'); $('#fond')?.classList.remove('ouvert'); };
    f.querySelectorAll('[data-onglet-carr]').forEach(b =>
      b.onclick = () => { onglet = b.dataset.ongletCarr; ouvrir(); });
    const lier = (id, cle) => { const el = f.querySelector(id);
      if (el) el.onchange = () => { filtreHist[cle] = el.value; detailId = null; ouvrir(); }; };
    lier('#ch-jeu', 'jeuId'); lier('#ch-issue', 'issue');
    lier('#ch-mode', 'mode'); lier('#ch-periode', 'periode');
    f.querySelectorAll('[data-detail]').forEach(b =>
      b.onclick = () => { detailId = b.dataset.detail; ouvrir(); });
    f.querySelectorAll('[data-favorite]').forEach(b => b.onclick = () => {
      const r = basculerFavorite(etat, b.dataset.favorite);
      if (!r.ok) window.toast?.(r.raison); sauver(); ouvrir(); });
    const selCompare = f.querySelector('#ch-compare');
    if (selCompare) selCompare.onchange = () => { compareAvec = selCompare.value; ouvrir(); };
    const formConf = f.querySelector('#form-conf');
    if (formConf) formConf.onsubmit = e => { e.preventDefault();
      const fd = new FormData(formConf);
      etat.confidentialite = { visibilite: String(fd.get('visibilite')),
        statsPubliques: !!fd.get('statsPubliques'), historiquePrive: !!fd.get('historiquePrive'),
        tropheesVisibles: !!fd.get('tropheesVisibles'), activiteMasquee: !!fd.get('activiteMasquee') };
      etat.journalModifications.unshift({ date: new Date().toISOString(),
        action: 'confidentialite', valeur: etat.confidentialite.visibilite });
      sauver(); window.toast?.('Confidentialité enregistrée'); ouvrir(); };
  }
  api.ouvrir = ouvrir; api.etat = () => etat;
  return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = EMOVIE_CARRIERE;
if (typeof window !== 'undefined') window.EMOVIE_CARRIERE = EMOVIE_CARRIERE;

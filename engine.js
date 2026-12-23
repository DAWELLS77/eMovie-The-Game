'use strict';
/* QIDUEL — moteur universel de mini-jeux (PROMPT 005).
   Logique pure, sans DOM : le même moteur sert le local (transport local,
   vérité sur l'appareil) et servira l'online (transport serveur, autorité
   serveur). Aucun secret n'entre dans l'état public. */
const QIDUEL_ENGINE = (() => {
  const EVENTS = ['GAME_CREATED','PLAYER_JOINED','PLAYER_LEFT','PLAYER_RECONNECTED','TEAMS_ASSIGNED','RULES_PRESENTED','GAME_STARTED','ROUND_STARTED','TURN_STARTED','QUESTION_PRESENTED','ANSWER_SUBMITTED','ANSWER_VALIDATED','TIMER_EXPIRED','VOTE_SUBMITTED','SCORE_UPDATED','ROUND_FINISHED','GAME_FINISHED','ERROR'];
  const STRUCTURES = ['manches','tours-individuels','simultane','collectif','duel','equipes','elimination','survivant','sans-tours'];
  const CHALLENGE_TYPES = ['qcm','texte','image-mystere','silhouette','classement','association','comparaison','enchere','vote','rapidite','secret','bluff'];
  const PHASES = ['selection','configuration','salon','arrivee-joueurs','equipes-roles','regles','en-cours','resultats','termine'];
  const DEFAULT_TIMER = { questionSec:20, tourSec:30, mancheSec:120, compteAReboursSec:3, discussionSec:30, voteSec:20, pauseAutorisee:true, prolongationSec:10 };
  const DEFAULT_SCORE = { bonneReponse:100, bonusVitesseMax:50, bonusDifficulte:25, mauvaiseReponse:0, multiplicateur:1, bonusSerie:10, recompenseEquipe:0, penalite:0, pointsCaches:false };
  let compteur = 0;
  const uid = (p) => p + '-' + Date.now().toString(36) + '-' + (++compteur).toString(36) + Math.random().toString(36).slice(2,7);
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function validateManifest(m) {
    const erreurs = [];
    if (!m || typeof m !== 'object') return ['manifeste absent'];
    for (const c of ['id','nom','regles','structure','interactions','variantes','conditionVictoire','compatibilites'])
      if (m[c] == null) erreurs.push('champ manquant ' + c);
    if (m.structure && !STRUCTURES.includes(m.structure)) erreurs.push('structure inconnue ' + m.structure);
    for (const t of m.interactions || []) if (!CHALLENGE_TYPES.includes(t)) erreurs.push('interaction inconnue ' + t);
    for (const c of m.compatibilites || []) if (!['online','local','equipes','individuel'].includes(c)) erreurs.push('compatibilité inconnue ' + c);
    if (m.joueursMin != null && m.joueursMax != null && m.joueursMin > m.joueursMax) erreurs.push('joueurs incohérents');
    return erreurs;
  }
  function validateChallenge(ch) {
    const erreurs = [];
    if (!ch || !CHALLENGE_TYPES.includes(ch.type)) erreurs.push('type de défi inconnu');
    if (!ch || !ch.enonce) erreurs.push('énoncé manquant');
    if (ch && ch.type === 'qcm' && (!Array.isArray(ch.choix) || ch.choix.length < 2)) erreurs.push('qcm sans choix');
    return erreurs;
  }

  /* Transports : même contrat. Local = réel. Online = contrat seulement,
     implémenté par les salons Supabase (serveur autorité), pas un faux salon. */
  const LocalTransport = { nom:'local', autorite:'appareil', envoyer: async (intention) => ({ recu:true, intention }), horloge: () => Date.now() };
  const OnlineTransportContract = { nom:'online', autorite:'serveur', implemente:false,
    contrat:['envoyer(intention) -> accusé serveur','recevoir(evenements ordonnés par seq)','instantane() -> état autorisé','horloge() -> référence serveur'],
    envoyer: async () => { throw new Error('Transport online non implémenté : salons Supabase à construire'); } };

  function createGame(opts = {}) {
    const manifest = opts.manifest || {};
    const erreurs = validateManifest(manifest);
    if (erreurs.length) throw new Error('Manifeste invalide : ' + erreurs.join(', '));
    const now = opts.now || (() => Date.now());
    const transport = opts.transport || LocalTransport;
    const timer = { ...DEFAULT_TIMER, ...(manifest.timer || {}), ...(opts.config && opts.config.timer || {}) };
    const scoreCfg = { ...DEFAULT_SCORE, ...(manifest.score || {}), ...(opts.config && opts.config.score || {}) };
    const state = {
      id: opts.id || uid('partie'), jeuId: manifest.id, phase:'selection',
      config: opts.config || {}, transport: transport.nom, autorite: transport.autorite,
      joueurs: [], equipes: [], manche: 0, tour: 0, defi: null,
      reponses: {}, votes: {}, scoresProvisoires: {}, historique: [],
      creeLe: now(), debutLe: null, finLe: null, seq: 0,
      chrono: { finA: null, pauseRestantMs: null, prolongations: 0 },
    };
    const secrets = {};        // playerId -> données privées, jamais dans l'état public
    const secretPartie = {};   // réponses correctes, rôles : autorité seulement
    const journal = [];        // événements ordonnés
    const intentionsVues = new Set();
    const abonnes = [];

    function emit(type, data = {}) {
      const ev = { seq: ++state.seq, type, partieId: state.id, a: now(), ...data };
      journal.push(ev);
      for (const fn of abonnes) { try { fn(clone(ev)); } catch (e) { /* un abonné ne casse pas le moteur */ } }
      return ev;
    }
    function joueur(id) { return state.joueurs.find((j) => j.id === id) || null; }
    function actif(id) { const j = joueur(id); return j && j.statut === 'actif'; }

    const api = {
      state, manifest, journal, timer, scoreCfg,
      on(fn) { abonnes.push(fn); return () => { const i = abonnes.indexOf(fn); if (i >= 0) abonnes.splice(i,1); }; },
      setPhase(p) { if (!PHASES.includes(p)) throw new Error('phase inconnue ' + p); state.phase = p; return p; },

      addPlayer(p = {}) {
        if (state.joueurs.length >= (manifest.joueursMax || 12)) throw new Error('partie pleine');
        const j = { id: p.id || uid('joueur'), pseudo: String(p.pseudo || 'Joueur').slice(0,20),
          avatar: p.avatar || null, equipe: p.equipe || null, role: p.role || 'joueur',
          connexion: 'connecte', score: 0, bonnes: 0, mauvaises: 0,
          statut: p.statut || 'actif', serie: 0, arriveTard: state.phase === 'en-cours' };
        if (joueur(j.id)) throw new Error('joueur déjà présent');
        state.joueurs.push(j);
        emit('PLAYER_JOINED', { joueurId: j.id, pseudo: j.pseudo, arriveTard: j.arriveTard });
        return j;
      },
      leavePlayer(id) { const j = joueur(id); if (!j) return false; j.connexion = 'parti'; emit('PLAYER_LEFT', { joueurId:id }); return true; },
      disconnectPlayer(id) { const j = joueur(id); if (!j) return false; j.connexion = 'deconnecte'; emit('PLAYER_LEFT', { joueurId:id, temporaire:true }); return true; },
      reconnectPlayer(id) { const j = joueur(id); if (!j) return false; j.connexion = 'connecte'; emit('PLAYER_RECONNECTED', { joueurId:id }); return true; },
      setStatut(id, statut) { const j = joueur(id); if (!j || !['actif','elimine','spectateur'].includes(statut)) throw new Error('statut invalide'); j.statut = statut; return j; },
      assignTeams(noms = ['Corail','Cyan']) {
        state.equipes = noms.map((nom, i) => ({ id:'equipe-' + i, nom, score:0 }));
        state.joueurs.filter((j) => j.statut === 'actif').forEach((j, i) => { j.equipe = state.equipes[i % noms.length].id; });
        emit('TEAMS_ASSIGNED', { equipes: state.equipes.map((e) => e.nom) });
        return state.equipes;
      },
      setSecret(playerId, data) { secrets[playerId] = { ...(secrets[playerId] || {}), ...clone(data) }; },
      setGameSecret(data) { Object.assign(secretPartie, clone(data)); },
      privateFor(playerId) { return clone(secrets[playerId] || {}); },
      /* État public : aucun secret, aucune bonne réponse, réponses des autres masquées avant révélation. */
      publicState(pourJoueurId = null, revele = false) {
        const s = clone({ ...state, reponses: undefined, votes: undefined });
        s.reponsesRecues = Object.keys(state.reponses);
        s.votesRecus = Object.keys(state.votes);
        if (revele) { s.reponses = clone(state.reponses); s.votes = clone(state.votes); }
        else if (pourJoueurId && state.reponses[pourJoueurId]) s.maReponse = clone(state.reponses[pourJoueurId]);
        if (s.defi) { delete s.defi.bonneReponse; delete s.defi.secret; }
        s.journalSeq = state.seq;
        return s;
      },
      presentRules() { state.phase = 'regles'; emit('RULES_PRESENTED', { regles: manifest.regles }); },
      start() {
        const actifs = state.joueurs.filter((j) => j.statut === 'actif');
        if (actifs.length < (manifest.joueursMin || 2)) throw new Error('pas assez de joueurs');
        state.phase = 'en-cours'; state.debutLe = now();
        emit('GAME_STARTED', { joueurs: actifs.map((j) => j.id), compteAReboursSec: timer.compteAReboursSec });
      },
      startRound(defi, optsR = {}) {
        const errs = validateChallenge(defi);
        if (errs.length) throw new Error('Défi invalide : ' + errs.join(', '));
        state.manche++; state.tour = 0; state.reponses = {}; state.votes = {}; state.scoresProvisoires = {};
        const { bonneReponse, secret, ...publicDefi } = defi;
        state.defi = publicDefi;
        if (bonneReponse !== undefined) secretPartie.bonneReponse = bonneReponse;
        if (secret !== undefined) secretPartie.defiSecret = secret;
        const dureeSec = optsR.dureeSec || (defi.type === 'vote' ? timer.voteSec : timer.questionSec);
        state.chrono = { finA: now() + dureeSec * 1000, pauseRestantMs: null, prolongations: 0, dureeSec };
        emit('ROUND_STARTED', { manche: state.manche, structure: manifest.structure });
        emit('QUESTION_PRESENTED', { manche: state.manche, defi: clone(publicDefi), finA: state.chrono.finA });
        return state.manche;
      },
      startTurn(joueurId) { state.tour++; emit('TURN_STARTED', { manche: state.manche, tour: state.tour, joueurId: joueurId || null }); return state.tour; },
      pauseTimer() {
        if (!timer.pauseAutorisee || !state.chrono.finA) return false;
        state.chrono.pauseRestantMs = Math.max(0, state.chrono.finA - now()); state.chrono.finA = null; return true;
      },
      resumeTimer() {
        if (state.chrono.pauseRestantMs == null) return false;
        state.chrono.finA = now() + state.chrono.pauseRestantMs; state.chrono.pauseRestantMs = null; return true;
      },
      extendTimer(sec) {
        const s = sec || timer.prolongationSec;
        if (state.chrono.finA) state.chrono.finA += s * 1000;
        else if (state.chrono.pauseRestantMs != null) state.chrono.pauseRestantMs += s * 1000;
        else return false;
        state.chrono.prolongations++; return true;
      },
      restartTimer(sec) { state.chrono.finA = now() + sec * 1000; state.chrono.pauseRestantMs = null; state.chrono.dureeSec = sec; return state.chrono.finA; },
      tempsRestantMs() {
        if (state.chrono.pauseRestantMs != null) return state.chrono.pauseRestantMs;
        return state.chrono.finA ? Math.max(0, state.chrono.finA - now()) : null;
      },
      tick() {
        if (state.chrono.finA && now() >= state.chrono.finA) {
          state.chrono.finA = null;
          emit('TIMER_EXPIRED', { manche: state.manche });
          return true;
        }
        return false;
      },
      /* Intention idempotente : même clé = même résultat, jamais double comptage. */
      dispatch(intention) {
        if (!intention || !intention.cle) throw new Error('intention sans clé idempotente');
        if (intentionsVues.has(intention.cle)) return { doublon:true, cle:intention.cle };
        intentionsVues.add(intention.cle);
        try {
          if (intention.type === 'reponse') return api.submitAnswer(intention.joueurId, intention.valeur, intention);
          if (intention.type === 'vote') return api.submitVote(intention.joueurId, intention.cibleId, intention);
          throw new Error('intention inconnue ' + intention.type);
        } catch (e) {
          emit('ERROR', { message: e.message, cle: intention.cle });
          throw e;
        }
      },
      submitAnswer(joueurId, valeur, meta = {}) {
        if (!actif(joueurId)) throw new Error('joueur non actif');
        if (state.reponses[joueurId] && !manifest.reponsesModifiables) throw new Error('réponse déjà soumise');
        const restant = api.tempsRestantMs();
        state.reponses[joueurId] = { valeur: clone(valeur), a: now(), tempsRestantMs: restant };
        emit('ANSWER_SUBMITTED', { manche: state.manche, joueurId }); // qui, jamais quoi
        return { recu:true, joueurId };
      },
      submitVote(joueurId, cibleId, meta = {}) {
        if (!actif(joueurId)) throw new Error('joueur non actif');
        if (!joueur(cibleId)) throw new Error('cible inconnue');
        if (state.votes[joueurId] && !manifest.reponsesModifiables) throw new Error('vote déjà soumis');
        state.votes[joueurId] = { cibleId, a: now() };
        emit('VOTE_SUBMITTED', { manche: state.manche, joueurId });
        return { recu:true, joueurId };
      },
      /* Résolution : formule du jeu si fournie, sinon formule commune configurable. */
      resolveRound() {
        const bonne = secretPartie.bonneReponse;
        const deltas = {};
        for (const j of state.joueurs) {
          if (j.statut !== 'actif') continue;
          const rep = state.reponses[j.id];
          let delta = 0, correct = null;
          if (typeof manifest.score === 'function') {
            const r = manifest.score({ joueur: clone(j), reponse: rep ? clone(rep) : null, bonneReponse: bonne,
              votes: clone(state.votes), reponses: clone(state.reponses), config: scoreCfg, manche: state.manche }) || {};
            delta = Number(r.delta || 0); correct = r.correct != null ? !!r.correct : null;
          } else if (rep && bonne !== undefined) {
            correct = JSON.stringify(rep.valeur) === JSON.stringify(bonne);
            if (correct) {
              j.serie++;
              const ratio = state.chrono.dureeSec ? Math.min(1, (rep.tempsRestantMs || 0) / (state.chrono.dureeSec * 1000)) : 0;
              delta = Math.round((scoreCfg.bonneReponse + scoreCfg.bonusVitesseMax * ratio
                + scoreCfg.bonusDifficulte * ((state.defi && state.defi.difficulte || 1) - 1)
                + scoreCfg.bonusSerie * Math.max(0, j.serie - 1)) * scoreCfg.multiplicateur);
            } else { j.serie = 0; delta = scoreCfg.mauvaiseReponse - scoreCfg.penalite; }
          } else if (!rep) { j.serie = 0; }
          if (correct === true) j.bonnes++; else if (correct === false) j.mauvaises++;
          state.scoresProvisoires[j.id] = delta;
          if (!scoreCfg.pointsCaches) { j.score += delta; }
          deltas[j.id] = delta;
          emit('ANSWER_VALIDATED', { manche: state.manche, joueurId: j.id, correct });
          emit('SCORE_UPDATED', { manche: state.manche, joueurId: j.id, delta: scoreCfg.pointsCaches ? null : delta, score: scoreCfg.pointsCaches ? null : j.score });
        }
        for (const e of state.equipes) e.score = state.joueurs.filter((j) => j.equipe === e.id).reduce((s, j) => s + j.score, 0);
        const entree = { manche: state.manche, defi: state.defi ? state.defi.enonce : null,
          bonneReponse: bonne !== undefined ? clone(bonne) : null,
          reponses: clone(state.reponses), votes: clone(state.votes), deltas };
        state.historique.push(entree);
        emit('ROUND_FINISHED', { manche: state.manche, deltas: scoreCfg.pointsCaches ? null : deltas });
        return entree;
      },
      revealHiddenScores() {
        for (const j of state.joueurs) j.score += state.scoresProvisoires[j.id] || 0;
        state.scoresProvisoires = {};
        for (const e of state.equipes) e.score = state.joueurs.filter((j) => j.equipe === e.id).reduce((s, j) => s + j.score, 0);
      },
      results() {
        const classement = [...state.joueurs].sort((a, b) => b.score - a.score || b.bonnes - a.bonnes)
          .map((j, i) => ({ rang: i + 1, joueurId: j.id, pseudo: j.pseudo, equipe: j.equipe, score: j.score, bonnes: j.bonnes, mauvaises: j.mauvaises, statut: j.statut }));
        const meilleur = classement[0] || null;
        const egalite = classement.length > 1 && classement[0].score === classement[1].score;
        return { vainqueur: egalite ? null : meilleur, egalite, classement,
          equipes: clone(state.equipes),
          performances: { plusDeBonnes: [...state.joueurs].sort((a,b) => b.bonnes - a.bonnes)[0]?.pseudo || null },
          dureeMs: (state.finLe || now()) - (state.debutLe || state.creeLe),
          historique: clone(state.historique) };
      },
      finish() {
        state.phase = 'resultats'; state.finLe = now();
        const r = api.results();
        emit('GAME_FINISHED', { vainqueur: r.vainqueur ? r.vainqueur.pseudo : null, egalite: r.egalite });
        return r;
      },
      snapshot(pourJoueurId) { return { etat: api.publicState(pourJoueurId, state.phase === 'resultats'), prive: api.privateFor(pourJoueurId), seq: state.seq }; },
    };
    emit('GAME_CREATED', { jeuId: manifest.id, transport: transport.nom, autorite: transport.autorite });
    return api;
  }

  return { EVENTS, STRUCTURES, CHALLENGE_TYPES, PHASES, DEFAULT_TIMER, DEFAULT_SCORE,
    validateManifest, validateChallenge, createGame, LocalTransport, OnlineTransportContract };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = QIDUEL_ENGINE;

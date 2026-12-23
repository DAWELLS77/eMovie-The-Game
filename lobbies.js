'use strict';
/* QIDUEL — salons & matchmaking (PROMPT 006). Logique pure, sans DOM.
   Même modèle pour le local (réel, sur l'appareil) et l'online (autorité
   serveur Supabase : ce module décrit les règles, le serveur les impose).
   Aucun score n'est accepté d'un navigateur : ici, seulement des intentions. */
const QIDUEL_LOBBIES = (() => {
  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans 0/O, 1/I/L ambigus
  const VISIBILITES = ['prive', 'public', 'invitation'];
  const MODES_EQIPES = ['individuel', 'choix', 'auto', 'duel-1v1', 'equilibrees', 'multi'];
  const ERREURS = {
    INTROUVABLE: 'Salon introuvable : vérifie le code.',
    COMPLET: 'Salon complet : plus de place libre.',
    FERME: 'Salon fermé : la partie a commencé ou l’hôte l’a fermé.',
    EXPIRE: 'Salon expiré : demande un nouveau code à ton ami.',
    INVITATION_REQUISE: 'Salon sur invitation uniquement.',
    INTERDIT: 'Action réservée à l’hôte.',
    DEJA_PRESENT: 'Tu es déjà dans ce salon.',
    PSEUDO_PRIS: 'Ce pseudo est déjà pris dans le salon.',
    PAS_PRET: 'Pas assez de joueurs prêts pour lancer.',
    HORS_LIGNE: 'Online non branché : projet Supabase QIDUEL à créer (voir Réglages).',
  };
  let compteur = 0;
  const uid = (p) => p + '-' + Date.now().toString(36) + '-' + (++compteur).toString(36) + Math.random().toString(36).slice(2, 8);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const erreur = (code) => { const e = new Error(ERREURS[code] || code); e.code = code; return e; };

  function genererCode(rng = Math.random, longueur = 6) {
    let c = '';
    for (let i = 0; i < longueur; i++) c += ALPHABET[Math.floor(rng() * ALPHABET.length) % ALPHABET.length];
    return c;
  }
  const codeValide = (c) => typeof c === 'string' && new RegExp('^[' + ALPHABET + ']{6}$').test(c.trim().toUpperCase());
  const lienInvitation = (base, code) => String(base || '').replace(/#.*$/, '') + '#rejoindre=' + code;
  function codeDepuisLien(hash) {
    const m = String(hash || '').match(/rejoindre=([A-Za-z0-9]{6})/);
    return m && codeValide(m[1]) ? m[1].toUpperCase() : null;
  }

  function validerParametres(p = {}) {
    const erreurs = [];
    if (!p.jeuId) erreurs.push('jeu manquant');
    if (p.visibilite && !VISIBILITES.includes(p.visibilite)) erreurs.push('visibilité inconnue');
    const min = p.joueursMin ?? 2, max = p.joueursMax ?? 12;
    if (min < 2 || max > 12 || min > max) erreurs.push('joueurs incohérents (2 à 12)');
    if (p.modeEquipes && !MODES_EQIPES.includes(p.modeEquipes)) erreurs.push('mode équipes inconnu');
    if (p.modeEquipes === 'duel-1v1' && max !== 2) erreurs.push('duel 1v1 : 2 joueurs exactement');
    if (p.dureeMancheSec != null && (p.dureeMancheSec < 5 || p.dureeMancheSec > 600)) erreurs.push('durée de manche hors bornes');
    if (p.difficulte != null && ![1, 2, 3].includes(p.difficulte)) erreurs.push('difficulté 1 à 3');
    return erreurs;
  }

  function creerSalon(opts = {}) {
    const parametres = {
      jeuId: opts.jeuId, visibilite: opts.visibilite || 'prive',
      joueursMin: opts.joueursMin ?? 2, joueursMax: opts.joueursMax ?? 12,
      modeEquipes: opts.modeEquipes || 'individuel', variante: opts.variante || 'classique',
      dureeMancheSec: opts.dureeMancheSec ?? 60, difficulte: opts.difficulte ?? 2,
      parametresLibres: opts.parametresLibres || {},
    };
    const erreurs = validerParametres(parametres);
    if (erreurs.length) throw new Error('Paramètres invalides : ' + erreurs.join(', '));
    const now = opts.now || (() => Date.now());
    const salon = {
      id: opts.id || uid('salon'), code: opts.code || genererCode(opts.rng),
      transport: opts.transport || 'local', // 'local' réel | 'online' autorité serveur
      statut: 'lobby', // lobby | en-cours | ferme | expire
      parametres, joueurs: [], chat: [], invitations: [], signalements: [],
      creeLe: now(), derniereActivite: now(), seq: 0,
      expireApresMs: opts.expireApresMs ?? 2 * 60 * 60 * 1000,
    };
    const touches = () => { salon.derniereActivite = now(); salon.seq++; };
    const joueur = (id) => salon.joueurs.find((j) => j.id === id) || null;
    const presents = () => salon.joueurs.filter((j) => j.statut !== 'parti');
    const hote = () => presents().find((j) => j.role === 'hote') || null;
    function exigerHote(id) { const h = hote(); if (!h || h.id !== id) throw erreur('INTERDIT'); }
    function systeme(texte) { salon.chat.push({ id: uid('msg'), type: 'systeme', auteurId: null, texte, a: now() }); }
    function verifierOuvert() {
      if (salon.statut === 'expire' || now() - salon.derniereActivite > salon.expireApresMs) { salon.statut = 'expire'; throw erreur('EXPIRE'); }
      if (salon.statut !== 'lobby') throw erreur('FERME');
    }

    const api = {
      salon, parametres,
      get code() { return salon.code; },
      hote, presents, joueur,

      rejoindre({ pseudo, avatar = null, invitationId = null, role = 'joueur' } = {}) {
        verifierOuvert();
        const nom = String(pseudo || '').trim().slice(0, 20);
        if (!nom) throw new Error('Pseudo manquant');
        if (presents().some((j) => j.pseudo.toLowerCase() === nom.toLowerCase())) throw erreur('PSEUDO_PRIS');
        if (presents().length >= parametres.joueursMax) throw erreur('COMPLET');
        if (parametres.visibilite === 'invitation' && presents().length > 0) {
          const inv = salon.invitations.find((i) => i.id === invitationId && i.statut === 'en-attente' && i.expireLe > now());
          if (!inv) throw erreur('INVITATION_REQUISE');
          inv.statut = 'acceptee';
        }
        const j = {
          id: uid('joueur'), pseudo: nom, avatar: avatar || nom.slice(0, 1).toUpperCase(),
          role: presents().length === 0 ? 'hote' : role, equipe: null, pret: false,
          connexion: 'connecte', statut: 'present', arriveLe: now(), dernierVu: now(),
          bloques: [], jetonReconnexion: uid('jeton'),
        };
        salon.joueurs.push(j); touches();
        systeme(nom + ' a rejoint le salon');
        if (parametres.modeEquipes !== 'individuel') api.repartirEquipes();
        return j;
      },

      quitter(id) {
        const j = joueur(id); if (!j || j.statut === 'parti') return false;
        const etaitHote = j.role === 'hote';
        j.statut = 'parti'; j.connexion = 'parti'; j.role = 'joueur'; touches();
        systeme(j.pseudo + ' a quitté le salon');
        if (etaitHote) api.transfererHoteAuto();
        return true;
      },
      deconnecter(id) {
        const j = joueur(id); if (!j) return false;
        j.connexion = 'absent'; j.absentDepuis = now(); touches();
        systeme(j.pseudo + ' est absent (connexion perdue)');
        return true;
      },
      reconnecter(id, jeton) {
        const j = joueur(id);
        if (!j || j.jetonReconnexion !== jeton) throw new Error('Reconnexion refusée : jeton invalide');
        j.connexion = 'connecte'; j.statut = 'present'; j.dernierVu = now(); touches();
        systeme(j.pseudo + ' est de retour');
        return api.instantane(id);
      },
      /* Hôte absent durablement ou parti : transfert au présent connecté le plus ancien. */
      transfererHoteAuto(delaiGraceMs = 30000) {
        const h = hote();
        if (h && h.connexion === 'connecte') return h;
        if (h && h.connexion === 'absent' && now() - (h.absentDepuis || 0) < delaiGraceMs) return h;
        const candidat = presents().filter((j) => j.connexion === 'connecte')
          .sort((a, b) => a.arriveLe - b.arriveLe)[0];
        if (!candidat) return null;
        if (h) h.role = 'joueur';
        candidat.role = 'hote'; touches();
        systeme(candidat.pseudo + ' devient hôte du salon');
        return candidat;
      },
      transfererHote(parId, versId) {
        exigerHote(parId);
        const cible = joueur(versId);
        if (!cible || cible.statut === 'parti') throw new Error('Joueur introuvable');
        hote().role = 'joueur'; cible.role = 'hote'; touches();
        systeme(cible.pseudo + ' devient hôte du salon');
        return cible;
      },
      retirer(parId, cibleId) {
        exigerHote(parId);
        if (parId === cibleId) throw new Error('L’hôte ne se retire pas lui-même : quitter ou transférer');
        const cible = joueur(cibleId); if (!cible) throw new Error('Joueur introuvable');
        cible.statut = 'parti'; cible.connexion = 'parti'; touches();
        systeme(cible.pseudo + ' a été retiré du salon');
        return true;
      },
      modifierParametres(parId, patch = {}) {
        exigerHote(parId); verifierOuvert();
        const fusion = { ...parametres, ...patch };
        const erreurs = validerParametres(fusion);
        if (erreurs.length) throw new Error('Paramètres invalides : ' + erreurs.join(', '));
        if (fusion.joueursMax < presents().length) throw new Error('Maximum inférieur aux joueurs présents');
        Object.assign(parametres, fusion); touches();
        systeme('Paramètres mis à jour par l’hôte');
        return clone(parametres);
      },
      regenererCode(parId, rng) { exigerHote(parId); salon.code = genererCode(rng); touches(); return salon.code; },
      fermer(parId) { exigerHote(parId); salon.statut = 'ferme'; touches(); systeme('Salon fermé par l’hôte'); return true; },
      setPret(id, pret = true) { const j = joueur(id); if (!j) throw new Error('Joueur introuvable'); j.pret = !!pret; touches(); return j.pret; },
      peutLancer() {
        const p = presents();
        return salon.statut === 'lobby' && p.length >= parametres.joueursMin &&
          p.every((j) => j.pret || j.role === 'hote');
      },
      lancer(parId) {
        exigerHote(parId); verifierOuvert();
        if (!api.peutLancer()) throw erreur('PAS_PRET');
        salon.statut = 'en-cours'; touches();
        systeme('Partie lancée');
        return { salonId: salon.id, jeuId: parametres.jeuId, variante: parametres.variante,
          joueurs: presents().map((j) => ({ id: j.id, pseudo: j.pseudo, avatar: j.avatar, equipe: j.equipe })) };
      },
      retourLobby(parId) { exigerHote(parId); salon.statut = 'lobby'; presents().forEach((j) => { j.pret = j.role === 'hote'; }); touches(); return true; },

      /* Équipes : choix, auto, 1v1, équilibrées (2), multi (3-4). */
      repartirEquipes() {
        const mode = parametres.modeEquipes;
        const p = presents();
        if (mode === 'individuel') { p.forEach((j) => { j.equipe = null; }); return []; }
        const nb = mode === 'multi' ? Math.min(4, Math.max(3, Math.ceil(p.length / 3))) : 2;
        const noms = ['Corail', 'Cyan', 'Lime', 'Ambre'].slice(0, nb);
        if (mode === 'choix') { p.forEach((j) => { if (!noms.includes(j.equipe)) j.equipe = noms[0]; }); }
        else p.forEach((j, i) => { j.equipe = noms[i % nb]; });
        touches();
        return noms.map((n) => ({ nom: n, joueurs: p.filter((j) => j.equipe === n).map((j) => j.id) }));
      },
      choisirEquipe(id, equipe, parId = id) {
        if (parId !== id) exigerHote(parId); // déplacer autrui = hôte seulement
        if (!['choix', 'multi', 'equilibrees'].includes(parametres.modeEquipes))
          throw new Error('Équipes verrouillées dans ce mode');
        const j = joueur(id); if (!j) throw new Error('Joueur introuvable');
        const tailles = {};
        presents().forEach((x) => { if (x.id !== id) tailles[x.equipe] = (tailles[x.equipe] || 0) + 1; });
        if ((tailles[equipe] || 0) > Math.ceil(presents().length / 2)) throw new Error('Équipe déséquilibrée');
        j.equipe = equipe; touches(); return j.equipe;
      },

      /* Invitations : expiration, refus, anti-spam (5 actives / joueur). */
      inviter(parId, pseudoCible, dureeMs = 15 * 60 * 1000) {
        const par = joueur(parId); if (!par) throw new Error('Joueur introuvable');
        const actives = salon.invitations.filter((i) => i.parId === parId && i.statut === 'en-attente' && i.expireLe > now());
        if (actives.length >= 5) throw new Error('Trop d’invitations actives : attends ou annule');
        const inv = { id: uid('inv'), parId, pseudoCible: String(pseudoCible || '').trim().slice(0, 20),
          code: salon.code, statut: 'en-attente', creeLe: now(), expireLe: now() + dureeMs };
        salon.invitations.push(inv); touches();
        return clone(inv);
      },
      repondreInvitation(id, accepte) {
        const inv = salon.invitations.find((i) => i.id === id);
        if (!inv || inv.statut !== 'en-attente') throw new Error('Invitation introuvable');
        if (inv.expireLe <= now()) { inv.statut = 'expiree'; throw erreur('EXPIRE'); }
        inv.statut = accepte ? 'acceptee' : 'refusee'; touches();
        return clone(inv);
      },

      /* Chat : texte borné, anti-spam, blocage, signalement. Vocal : architecture seulement. */
      envoyerChat(id, texte) {
        const j = joueur(id); if (!j || j.statut === 'parti') throw new Error('Joueur introuvable');
        const propre = String(texte || '').trim().slice(0, 280);
        if (!propre) throw new Error('Message vide');
        const recents = salon.chat.filter((m) => m.auteurId === id && now() - m.a < 10000);
        if (recents.length >= 5) throw new Error('Chat : ralentis un peu (anti-spam)');
        const msg = { id: uid('msg'), type: 'joueur', auteurId: id, pseudo: j.pseudo, texte: propre, a: now() };
        salon.chat.push(msg); touches();
        return clone(msg);
      },
      chatPour(id) {
        const j = joueur(id); const bloques = j ? j.bloques : [];
        return clone(salon.chat.filter((m) => !bloques.includes(m.auteurId)).slice(-80));
      },
      bloquer(id, cibleId) { const j = joueur(id); if (j && !j.bloques.includes(cibleId)) j.bloques.push(cibleId); return true; },
      signaler(id, cibleId, motif = '') {
        salon.signalements.push({ id: uid('sig'), parId: id, cibleId, motif: String(motif).slice(0, 200), a: now(), statut: 'ouvert' });
        touches(); return true;
      },
      instantane(pourId = null) {
        return clone({ id: salon.id, code: salon.code, transport: salon.transport, statut: salon.statut,
          parametres, seq: salon.seq,
          joueurs: presents().map((j) => ({ id: j.id, pseudo: j.pseudo, avatar: j.avatar, role: j.role,
            equipe: j.equipe, pret: j.pret, connexion: j.connexion, moi: j.id === pourId })),
          chat: pourId ? api.chatPour(pourId) : clone(salon.chat.slice(-80)) });
      },
    };
    return api;
  }

  /* Registre de salons (local réel ; online, le serveur tient ce rôle). */
  function creerRegistre(opts = {}) {
    const salons = new Map();
    return {
      ajouter(apiSalon) { salons.set(apiSalon.salon.code, apiSalon); return apiSalon; },
      parCode(code) {
        if (!codeValide(code || '')) throw erreur('INTROUVABLE');
        const s = salons.get(String(code).trim().toUpperCase());
        if (!s) throw erreur('INTROUVABLE');
        return s;
      },
      publics(jeuId = null) {
        return [...salons.values()].filter((s) => s.parametres.visibilite === 'public' && s.salon.statut === 'lobby' &&
          (!jeuId || s.parametres.jeuId === jeuId) && s.presents().length < s.parametres.joueursMax)
          .map((s) => ({ code: s.salon.code, jeuId: s.parametres.jeuId, joueurs: s.presents().length,
            max: s.parametres.joueursMax, variante: s.parametres.variante, difficulte: s.parametres.difficulte }));
      },
      nettoyer(now = Date.now()) {
        let n = 0;
        for (const [code, s] of salons) if (now - s.salon.derniereActivite > s.salon.expireApresMs) { salons.delete(code); n++; }
        return n;
      },
    };
  }

  /* Matchmaking : file, critères, annulation, repli sans attente infinie. */
  function creerMatchmaking(opts = {}) {
    const now = opts.now || (() => Date.now());
    const attenteMaxMs = opts.attenteMaxMs ?? 45000;
    const file = [];
    const compatible = (a, b) => a.jeuId === b.jeuId && a.variante === b.variante &&
      Math.abs(a.difficulte - b.difficulte) <= 1 && a.joueursVoulus === b.joueursVoulus;
    return {
      file,
      entrer({ pseudo, jeuId, variante = 'classique', difficulte = 2, joueursVoulus = 4 } = {}) {
        if (!jeuId || !pseudo) throw new Error('Matchmaking : pseudo et jeu requis');
        const entree = { id: uid('mm'), pseudo: String(pseudo).slice(0, 20), jeuId, variante,
          difficulte, joueursVoulus: Math.min(12, Math.max(2, joueursVoulus)), statut: 'en-file', depuis: now() };
        file.push(entree);
        return entree;
      },
      annuler(id) { const e = file.find((x) => x.id === id); if (e && e.statut === 'en-file') e.statut = 'annule'; return !!e; },
      /* Groupe complet dès que joueursVoulus compatibles ; sinon repli après attenteMax. */
      essayer() {
        const enFile = file.filter((e) => e.statut === 'en-file');
        for (const graine of enFile) {
          const groupe = enFile.filter((e) => compatible(graine, e)).slice(0, graine.joueursVoulus);
          if (groupe.length >= graine.joueursVoulus) {
            groupe.forEach((e) => { e.statut = 'trouve'; });
            return { statut: 'trouve', joueurs: groupe.map((e) => e.pseudo), jeuId: graine.jeuId, variante: graine.variante };
          }
        }
        const expires = enFile.filter((e) => now() - e.depuis > attenteMaxMs);
        if (expires.length) {
          const graine = expires[0];
          const dispos = enFile.filter((e) => compatible(graine, e));
          expires.forEach((e) => { e.statut = 'repli'; });
          return { statut: 'repli', raison: 'Aucun groupe complet trouvé à temps.',
            options: ['creer-salon-prive', dispos.length >= 2 ? 'jouer-avec-disponibles' : 'mode-local'],
            disponibles: dispos.map((e) => e.pseudo) };
        }
        return { statut: 'en-attente', enFile: enFile.length, attenteMaxMs };
      },
    };
  }

  /* Configuration online : aucune clé inventée. Remplie après création du
     projet Supabase QIDUEL (URL + clé publishable/anon, jamais service_role). */
  function etatOnline(config) {
    const ok = !!(config && config.supabaseUrl && config.publishableKey);
    return { branche: ok, message: ok ? 'Online branché.' : ERREURS.HORS_LIGNE };
  }

  const apiPublique = { ALPHABET, VISIBILITES, MODES_EQIPES, ERREURS, genererCode, codeValide,
    lienInvitation, codeDepuisLien, validerParametres, creerSalon, creerRegistre, creerMatchmaking, etatOnline };
  if (typeof module !== 'undefined' && module.exports) module.exports = apiPublique;
  return apiPublique;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = QIDUEL_LOBBIES;

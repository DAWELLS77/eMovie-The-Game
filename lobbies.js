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
    HORS_LIGNE: 'Online non branché : projet Supabase eMovie à créer (voir Réglages).',
  };
  let compteur = 0;
  const uid = (p) => p + '-' + Date.now().toString(36) + '-' + (++compteur).toString(36) + Math.random().toString(36).slice(2, 8);
  const clone = (x) => x === undefined ? null : JSON.parse(JSON.stringify(x));
  const objet = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const tableau = (v) => Array.isArray(v) ? v : [];
  const nombre = (v, defaut = 0) => { const n = Number(v); return Number.isFinite(n) ? n : defaut; };
  const entier = (v, min, max, defaut) =>
    Math.min(max, Math.max(min, Math.floor(nombre(v, defaut))));
  const chaine = (v, max = 80) => typeof v === 'string' ? v.slice(0, max) : '';
  const erreur = (code) => { const e = new Error(ERREURS[code] || code); e.code = code; return e; };

  function genererCode(rngBrut = Math.random, longueurBrut = 6) {
    const rng = typeof rngBrut === 'function' ? rngBrut : Math.random;
    const longueur = entier(longueurBrut, 1, 12, 6);
    let c = '';
    for (let i = 0; i < longueur; i++) {
      const x = nombre(rng(), 0);
      const idx = Math.min(ALPHABET.length - 1,
        Math.max(0, Math.floor((x - Math.floor(x)) * ALPHABET.length)));
      c += ALPHABET[idx];
    }
    return c;
  }
  const codeValide = (c) => typeof c === 'string' && new RegExp('^[' + ALPHABET + ']{6}$').test(c.trim().toUpperCase());
  const lienInvitation = (base, code) => String(base || '').replace(/#.*$/, '')
    + '#rejoindre=' + chaine(code, 12).toUpperCase();
  function codeDepuisLien(hash) {
    const m = String(hash || '').match(/rejoindre=([A-Za-z0-9]{6})/);
    return m && codeValide(m[1]) ? m[1].toUpperCase() : null;
  }

  function validerParametres(pBrut = {}) {
    const p = objet(pBrut), erreurs = [];
    if (!chaine(p.jeuId, 80)) erreurs.push('jeu manquant');
    if (p.visibilite && !VISIBILITES.includes(p.visibilite)) erreurs.push('visibilité inconnue');
    const min = p.joueursMin == null ? 2 : nombre(p.joueursMin, NaN);
    const max = p.joueursMax == null ? 12 : nombre(p.joueursMax, NaN);
    if (!Number.isFinite(min) || !Number.isFinite(max)
      || min < 2 || max > 12 || min > max) erreurs.push('joueurs incohérents (2 à 12)');
    if (p.modeEquipes && !MODES_EQIPES.includes(p.modeEquipes)) erreurs.push('mode équipes inconnu');
    if (p.modeEquipes === 'duel-1v1' && max !== 2) erreurs.push('duel 1v1 : 2 joueurs exactement');
    if (p.dureeMancheSec != null) {
      const d = nombre(p.dureeMancheSec, NaN);
      if (!Number.isFinite(d) || d < 5 || d > 600) erreurs.push('durée de manche hors bornes');
    }
    if (p.difficulte != null && ![1, 2, 3].includes(nombre(p.difficulte, NaN)))
      erreurs.push('difficulté 1 à 3');
    return erreurs;
  }
  /* Paramètres coercés une fois : plus aucun NaN ne circule ensuite. */
  function parametresSains(brut) {
    const p = objet(brut);
    const min = entier(p.joueursMin, 2, 12, 2);
    const max = Math.max(min, entier(p.joueursMax, 2, 12, 12));
    return { jeuId: chaine(p.jeuId, 80),
      visibilite: VISIBILITES.includes(p.visibilite) ? p.visibilite : 'prive',
      joueursMin: min, joueursMax: max,
      modeEquipes: MODES_EQIPES.includes(p.modeEquipes) ? p.modeEquipes : 'individuel',
      variante: chaine(p.variante, 40) || 'classique',
      dureeMancheSec: entier(p.dureeMancheSec, 5, 600, 60),
      difficulte: entier(p.difficulte, 1, 3, 2),
      parametresLibres: objet(p.parametresLibres) };
  }

  function creerSalon(optsBrut = {}) {
    const opts = objet(optsBrut);
    const erreurs = validerParametres(opts);
    const parametres = parametresSains(opts);
    if (erreurs.length) throw new Error('Paramètres invalides : ' + erreurs.join(', '));
    const horloge = typeof opts.now === 'function' ? opts.now : () => Date.now();
    const now = () => { const t = Number(horloge()); return Number.isFinite(t) ? t : Date.now(); };
    const salon = {
      id: chaine(opts.id, 80) || uid('salon'),
      code: codeValide(opts.code || '') ? String(opts.code).trim().toUpperCase()
        : genererCode(opts.rng),
      transport: ['local', 'online'].includes(opts.transport) ? opts.transport : 'local',
      statut: 'lobby', // lobby | en-cours | ferme | expire
      parametres, joueurs: [], chat: [], invitations: [], signalements: [],
      creeLe: now(), derniereActivite: now(), seq: 0,
      expireApresMs: entier(opts.expireApresMs, 1, 7 * 86400000, 2 * 60 * 60 * 1000),
    };
    const touches = () => { salon.derniereActivite = now(); salon.seq++; };
    const joueur = (id) => salon.joueurs.find((j) => j.id === id) || null;
    const presents = () => salon.joueurs.filter((j) => j.statut !== 'parti');
    const arrive = (j) => nombre(j.arriveLe, Infinity);
    /* Invariant : exactement un hôte parmi les présents dès qu'il y en a.
       Deux hôtes (état corrompu) -> le plus ancien connecté garde le rôle ;
       aucun hôte -> le présent connecté le plus ancien est promu. */
    function normaliserHote() {
      const p = presents();
      if (!p.length) return null;
      const hotes = p.filter((j) => j.role === 'hote')
        .sort((a, b) => (a.connexion === 'connecte' ? 0 : 1) - (b.connexion === 'connecte' ? 0 : 1)
          || arrive(a) - arrive(b));
      let garde = hotes[0] || null;
      if (!garde) {
        garde = p.filter((j) => j.connexion === 'connecte').sort((a, b) => arrive(a) - arrive(b))[0]
          || [...p].sort((a, b) => arrive(a) - arrive(b))[0];
        garde.role = 'hote';
      }
      hotes.slice(1).forEach((j) => { j.role = 'joueur'; });
      return garde;
    }
    const hote = () => normaliserHote();
    function exigerHote(id) {
      api.transfererHoteAuto(); // hôte absent au-delà du délai de grâce : transfert d'abord
      const h = hote();
      if (!h || h.id !== id || h.connexion !== 'connecte') throw erreur('INTERDIT');
    }
    function systeme(texte) { salon.chat.push({ id: uid('msg'), type: 'systeme', auteurId: null, texte: chaine(texte, 300), a: now() }); }
    function verifierOuvert() {
      if (salon.statut === 'expire'
        || now() - nombre(salon.derniereActivite) > salon.expireApresMs) {
        salon.statut = 'expire'; throw erreur('EXPIRE'); }
      if (salon.statut !== 'lobby') throw erreur('FERME');
    }

    const api = {
      salon, parametres,
      get code() { return salon.code; },
      hote, presents, joueur,

      rejoindre(optsBrut = {}) {
        const { pseudo, avatar = null, invitationId = null } = objet(optsBrut);
        verifierOuvert();
        const nom = chaine(pseudo, 20).trim();
        if (!nom) throw new Error('Pseudo manquant');
        if (presents().some((j) => j.pseudo.toLowerCase() === nom.toLowerCase())) throw erreur('PSEUDO_PRIS');
        if (presents().length >= parametres.joueursMax) throw erreur('COMPLET');
        if (parametres.visibilite === 'invitation' && presents().length > 0) {
          const inv = salon.invitations.find((i) => i.id === invitationId
            && i.statut === 'en-attente' && nombre(i.expireLe) > now());
          if (!inv) throw erreur('INVITATION_REQUISE');
          inv.statut = 'acceptee';
        }
        const j = {
          id: uid('joueur'), pseudo: nom,
          avatar: chaine(avatar, 40) || nom.slice(0, 1).toUpperCase(),
          /* Le rôle demandé est ignoré : premier présent = hôte, sinon joueur.
             Impossible de créer un deuxième hôte en rejoignant. */
          role: presents().length === 0 ? 'hote' : 'joueur', equipe: null, pret: false,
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
        const j = joueur(id); if (!j || j.statut === 'parti' || j.connexion !== 'connecte') return false;
        /* absentDepuis n'est posé qu'une fois : répéter ne prolonge pas la grâce. */
        j.connexion = 'absent'; j.absentDepuis = now(); touches();
        systeme(j.pseudo + ' est absent (connexion perdue)');
        return true;
      },
      reconnecter(id, jeton) {
        const j = joueur(id);
        if (!j || j.statut === 'parti' || typeof jeton !== 'string'
          || j.jetonReconnexion !== jeton)
          throw new Error('Reconnexion refusée : jeton invalide');
        j.connexion = 'connecte'; j.statut = 'present'; j.dernierVu = now();
        delete j.absentDepuis; touches(); normaliserHote();
        systeme(j.pseudo + ' est de retour');
        return api.instantane(id);
      },
      /* Hôte absent durablement ou parti : transfert au présent connecté le plus ancien. */
      transfererHoteAuto(delaiGraceBrut = 30000) {
        const delaiGraceMs = entier(delaiGraceBrut, 0, 3600000, 30000);
        const h = normaliserHote();
        if (!h) return null;
        if (h.connexion === 'connecte') return h;
        if (h.connexion === 'absent'
          && now() - nombre(h.absentDepuis, now()) < delaiGraceMs) return h;
        const candidat = presents().filter((j) => j.connexion === 'connecte' && j.id !== h.id)
          .sort((a, b) => arrive(a) - arrive(b))[0];
        if (!candidat) return h; // personne de connecté : l'hôte absent garde le rôle
        h.role = 'joueur';
        candidat.role = 'hote'; touches();
        systeme(candidat.pseudo + ' devient hôte du salon');
        return candidat;
      },
      transfererHote(parId, versId) {
        exigerHote(parId);
        const cible = joueur(versId);
        if (!cible || cible.statut === 'parti' || cible.connexion !== 'connecte')
          throw new Error('Joueur introuvable ou absent');
        if (cible.id === parId) return cible;
        hote().role = 'joueur'; cible.role = 'hote'; touches();
        systeme(cible.pseudo + ' devient hôte du salon');
        return cible;
      },
      retirer(parId, cibleId) {
        exigerHote(parId);
        if (parId === cibleId) throw new Error('L’hôte ne se retire pas lui-même : quitter ou transférer');
        const cible = joueur(cibleId);
        if (!cible || cible.statut === 'parti') throw new Error('Joueur introuvable');
        cible.statut = 'parti'; cible.connexion = 'parti'; cible.role = 'joueur'; touches();
        normaliserHote();
        systeme(cible.pseudo + ' a été retiré du salon');
        return true;
      },
      modifierParametres(parId, patchBrut = {}) {
        exigerHote(parId); verifierOuvert();
        const fusionBrute = { ...parametres, ...objet(patchBrut) };
        const erreurs = validerParametres(fusionBrute);
        if (erreurs.length) throw new Error('Paramètres invalides : ' + erreurs.join(', '));
        const fusion = parametresSains(fusionBrute);
        if (fusion.joueursMax < presents().length) throw new Error('Maximum inférieur aux joueurs présents');
        if (fusion.joueursMin > fusion.joueursMax) throw new Error('Joueurs incohérents');
        Object.assign(parametres, fusion); touches();
        if (parametres.modeEquipes !== 'individuel') api.repartirEquipes();
        else presents().forEach((j) => { j.equipe = null; });
        systeme('Paramètres mis à jour par l’hôte');
        return clone(parametres);
      },
      regenererCode(parId, rng) { exigerHote(parId); salon.code = genererCode(rng); touches(); return salon.code; },
      fermer(parId) { exigerHote(parId); salon.statut = 'ferme'; touches(); systeme('Salon fermé par l’hôte'); return true; },
      setPret(id, pret = true) { const j = joueur(id);
        if (!j || j.statut === 'parti') throw new Error('Joueur introuvable');
        j.pret = !!pret; touches(); return j.pret; },
      peutLancer() {
        api.transfererHoteAuto();
        const p = presents(), h = hote();
        return salon.statut === 'lobby' && !!h && h.connexion === 'connecte'
          && p.length >= parametres.joueursMin
          && p.every((j) => j.pret || j.role === 'hote');
      },
      lancer(parId) {
        exigerHote(parId); verifierOuvert();
        if (!api.peutLancer()) throw erreur('PAS_PRET');
        salon.statut = 'en-cours'; touches();
        systeme('Partie lancée');
        return { salonId: salon.id, jeuId: parametres.jeuId, variante: parametres.variante,
          joueurs: presents().map((j) => ({ id: j.id, pseudo: j.pseudo, avatar: j.avatar, equipe: j.equipe })) };
      },
      retourLobby(parId) { exigerHote(parId);
        if (salon.statut !== 'en-cours') throw erreur('FERME');
        salon.statut = 'lobby'; presents().forEach((j) => { j.pret = j.role === 'hote'; }); touches(); return true; },

      /* Équipes : choix, auto, 1v1, équilibrées (2), multi (3-4). */
      repartirEquipes() {
        const mode = parametres.modeEquipes;
        const p = presents();
        if (mode === 'individuel') { p.forEach((j) => { j.equipe = null; }); return []; }
        const nb = mode === 'multi' ? Math.min(4, Math.max(3, Math.ceil(p.length / 3))) : 2;
        const noms = ['Corail', 'Cyan', 'Lime', 'Ambre'].slice(0, nb);
        if (mode === 'choix') {
          p.forEach((j) => { if (!noms.includes(j.equipe)) j.equipe = noms[0]; });
        } else if (mode === 'auto' || mode === 'duel-1v1') {
          p.forEach((j, i) => { j.equipe = noms[i % nb]; });
        } else {
          /* Équilibrées/multi : on garde les affectations valides et on
             place seulement les sans-équipe dans la plus petite équipe,
             au lieu de rebattre tout le monde à chaque arrivée. */
          const tailles = Object.fromEntries(noms.map((n) => [n, 0]));
          p.forEach((j) => { if (noms.includes(j.equipe)) tailles[j.equipe]++;
            else j.equipe = null; });
          p.filter((j) => !j.equipe).forEach((j) => {
            const cible = noms.reduce((a, b) => (tailles[b] < tailles[a] ? b : a), noms[0]);
            j.equipe = cible; tailles[cible]++;
          });
        }
        touches();
        return noms.map((n) => ({ nom: n, joueurs: p.filter((j) => j.equipe === n).map((j) => j.id) }));
      },
      choisirEquipe(id, equipe, parId = id) {
        if (parId !== id) exigerHote(parId); // déplacer autrui = hôte seulement
        if (!['choix', 'multi', 'equilibrees'].includes(parametres.modeEquipes))
          throw new Error('Équipes verrouillées dans ce mode');
        const j = joueur(id);
        if (!j || j.statut === 'parti') throw new Error('Joueur introuvable');
        const p = presents();
        const nb = parametres.modeEquipes === 'multi'
          ? Math.min(4, Math.max(3, Math.ceil(p.length / 3))) : 2;
        const noms = ['Corail', 'Cyan', 'Lime', 'Ambre'].slice(0, nb);
        if (!noms.includes(equipe)) throw new Error('Équipe inconnue');
        if (j.equipe === equipe) return j.equipe;
        const tailleCible = p.filter((x) => x.id !== id && x.equipe === equipe).length;
        /* Plafond strict : avec 4 joueurs, 3-1 est refusé (avant : accepté). */
        if (tailleCible >= Math.ceil(p.length / nb)) throw new Error('Équipe déséquilibrée');
        j.equipe = equipe; touches(); return j.equipe;
      },

      /* Invitations : expiration, refus, anti-spam (5 actives / joueur). */
      inviter(parId, pseudoCible, dureeBrut = 15 * 60 * 1000) {
        const par = joueur(parId);
        if (!par || par.statut === 'parti') throw new Error('Joueur introuvable');
        const cible = chaine(pseudoCible, 20).trim();
        if (!cible) throw new Error('Pseudo cible manquant');
        const dureeMs = entier(dureeBrut, 60000, 86400000, 15 * 60 * 1000);
        const actives = salon.invitations.filter((i) => i.parId === parId
          && i.statut === 'en-attente' && nombre(i.expireLe) > now());
        if (actives.length >= 5) throw new Error('Trop d’invitations actives : attends ou annule');
        const inv = { id: uid('inv'), parId, pseudoCible: cible,
          code: salon.code, statut: 'en-attente', creeLe: now(), expireLe: now() + dureeMs };
        salon.invitations.push(inv); touches();
        return clone(inv);
      },
      repondreInvitation(id, accepte) {
        const inv = salon.invitations.find((i) => i.id === id);
        if (!inv || inv.statut !== 'en-attente') throw new Error('Invitation introuvable');
        if (nombre(inv.expireLe) <= now()) { inv.statut = 'expiree'; throw erreur('EXPIRE'); }
        inv.statut = accepte ? 'acceptee' : 'refusee'; touches();
        return clone(inv);
      },

      /* Chat : texte borné, anti-spam, blocage, signalement. Vocal : architecture seulement. */
      envoyerChat(id, texte) {
        const j = joueur(id); if (!j || j.statut === 'parti') throw new Error('Joueur introuvable');
        const propre = chaine(texte, 280).trim();
        if (!propre) throw new Error('Message vide');
        const recents = salon.chat.filter((m) => m.auteurId === id
          && now() - nombre(m.a) < 10000 && now() - nombre(m.a) >= 0);
        if (recents.length >= 5) throw new Error('Chat : ralentis un peu (anti-spam)');
        const msg = { id: uid('msg'), type: 'joueur', auteurId: id, pseudo: j.pseudo, texte: propre, a: now() };
        salon.chat.push(msg); touches();
        return clone(msg);
      },
      chatPour(id) {
        const j = joueur(id); const bloques = j ? tableau(j.bloques) : [];
        return clone(salon.chat.filter((m) => !bloques.includes(m.auteurId)).slice(-80));
      },
      bloquer(id, cibleId) { const j = joueur(id);
        if (j) { j.bloques = tableau(j.bloques);
          if (chaine(cibleId, 80) && !j.bloques.includes(cibleId)) j.bloques.push(cibleId); }
        return true; },
      signaler(id, cibleId, motif = '') {
        salon.signalements.push({ id: uid('sig'), parId: id, cibleId: chaine(cibleId, 80), motif: chaine(motif, 200), a: now(), statut: 'ouvert' });
        touches(); return true;
      },
      instantane(pourId = null) {
        normaliserHote();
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
      ajouter(apiSalon) {
        if (!apiSalon || !apiSalon.salon || !codeValide(apiSalon.salon.code || ''))
          throw erreur('INTROUVABLE');
        salons.set(String(apiSalon.salon.code).toUpperCase(), apiSalon); return apiSalon; },
      parCode(code) {
        if (!codeValide(code || '')) throw erreur('INTROUVABLE');
        const s = salons.get(String(code).trim().toUpperCase());
        if (!s) throw erreur('INTROUVABLE');
        return s;
      },
      publics(jeuId = null) {
        return [...salons.values()].filter((s) => s && s.parametres && s.salon
          && s.parametres.visibilite === 'public' && s.salon.statut === 'lobby' &&
          (!jeuId || s.parametres.jeuId === jeuId)
          && s.presents().length < nombre(s.parametres.joueursMax, 12))
          .map((s) => ({ code: s.salon.code, jeuId: s.parametres.jeuId, joueurs: s.presents().length,
            max: s.parametres.joueursMax, variante: s.parametres.variante, difficulte: s.parametres.difficulte }));
      },
      nettoyer(nowBrut = Date.now()) {
        const now = Number.isFinite(Number(nowBrut)) ? Number(nowBrut) : Date.now();
        let n = 0;
        for (const [code, s] of salons)
          if (s && s.salon && now - nombre(s.salon.derniereActivite)
            > nombre(s.salon.expireApresMs, 7200000)) { salons.delete(code); n++; }
        return n;
      },
    };
  }

  /* Matchmaking : file, critères, annulation, repli sans attente infinie. */
  function creerMatchmaking(optsBrut = {}) {
    const opts = objet(optsBrut);
    const horloge = typeof opts.now === 'function' ? opts.now : () => Date.now();
    const now = () => { const t = Number(horloge()); return Number.isFinite(t) ? t : Date.now(); };
    const attenteMaxMs = entier(opts.attenteMaxMs, 1000, 3600000, 45000);
    const file = [];
    const compatible = (a, b) => a.jeuId === b.jeuId && a.variante === b.variante &&
      Math.abs(nombre(a.difficulte, 2) - nombre(b.difficulte, 2)) <= 1
      && nombre(a.joueursVoulus, 4) === nombre(b.joueursVoulus, 4)
      && a.pseudo.toLowerCase() !== b.pseudo.toLowerCase();
    return {
      file,
      entrer(optsBrut = {}) {
        const { pseudo, jeuId, variante = 'classique',
          difficulte = 2, joueursVoulus = 4 } = objet(optsBrut);
        const nom = chaine(pseudo, 20).trim(), jeu = chaine(jeuId, 80);
        if (!jeu || !nom) throw new Error('Matchmaking : pseudo et jeu requis');
        /* Même joueur déjà en file pour le même jeu : on rend son entrée
           au lieu d'empiler un doublon qui fausserait le groupe. */
        const deja = file.find((e) => e.statut === 'en-file'
          && e.pseudo.toLowerCase() === nom.toLowerCase() && e.jeuId === jeu);
        if (deja) return deja;
        const entree = { id: uid('mm'), pseudo: nom, jeuId: jeu,
          variante: chaine(variante, 40) || 'classique',
          difficulte: entier(difficulte, 1, 3, 2),
          joueursVoulus: entier(joueursVoulus, 2, 12, 4),
          statut: 'en-file', depuis: now() };
        file.push(entree);
        return entree;
      },
      annuler(id) { const e = file.find((x) => x.id === id); if (e && e.statut === 'en-file') e.statut = 'annule'; return !!e; },
      /* Groupe complet dès que joueursVoulus compatibles ; sinon repli après attenteMax. */
      essayer() {
        const enFile = file.filter((e) => e.statut === 'en-file');
        for (const graine of enFile) {
          const groupe = [graine, ...enFile.filter((e) => e !== graine && compatible(graine, e))]
            .slice(0, graine.joueursVoulus);
          if (groupe.length >= graine.joueursVoulus) {
            groupe.forEach((e) => { e.statut = 'trouve'; });
            return { statut: 'trouve', joueurs: groupe.map((e) => e.pseudo), jeuId: graine.jeuId, variante: graine.variante };
          }
        }
        const expires = enFile.filter((e) => now() - nombre(e.depuis, now()) > attenteMaxMs);
        if (expires.length) {
          const graine = expires[0];
          const dispos = [graine, ...enFile.filter((e) => e !== graine && compatible(graine, e))];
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
  function etatOnline(configBrut) {
    const config = objet(configBrut);
    const ok = !!(chaine(config.supabaseUrl, 300) && chaine(config.publishableKey, 500));
    return { branche: ok, message: ok ? 'Online branché.' : ERREURS.HORS_LIGNE };
  }

  const apiPublique = { ALPHABET, VISIBILITES, MODES_EQIPES, ERREURS, genererCode, codeValide,
    lienInvitation, codeDepuisLien, validerParametres, parametresSains, creerSalon, creerRegistre, creerMatchmaking, etatOnline };
  if (typeof module !== 'undefined' && module.exports) module.exports = apiPublique;
  return apiPublique;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = QIDUEL_LOBBIES;

'use strict';
/* eMovie : The Game — compte synchronisé (client) + auth partagée.
   EMOVIE_AUTH est la source unique de session pour le compte (et, à
   terme, salons / imposteur / moteurs) : localStorage
   « emovie-online-session », relue avant chaque usage, rafraîchie sous
   verrou (promesse unique + Web Locks entre onglets quand disponibles).
   Règle d'or : un compte lié qui a existé n'est JAMAIS remplacé en
   silence par un invité — seul un échec définitif du rafraîchissement
   d'une session invitée, ou une déconnexion explicite, crée un invité.
   Aucun texte technique côté joueur : les erreurs sont traduites ici. */
const EMOVIE_COMPTE = (() => {
  const CLE_SESSION = 'emovie-online-session';
  const CLE_LIE = 'emovie-compte-lie';
  const CLE_OAUTH = 'emovie-oauth-attendu';
  const CLE_FILE = 'emovie-progression-file';
  const MSG_BIENTOT = 'Synchronisation bientôt disponible';
  const MSG_RESEAU = 'Connexion impossible pour le moment, réessaie dans un instant.';
  const MSG_SESSION = 'Ta session a expiré, reconnecte-toi.';
  const UNIVERS = ['football', 'anime', 'cinema'];
  const TYPES_HASH = ['recovery', 'signup', 'magiclink'];

  const config = () => (typeof QIDUEL_ONLINE !== 'undefined' && QIDUEL_ONLINE && QIDUEL_ONLINE.supabaseUrl && QIDUEL_ONLINE.publishableKey)
    ? QIDUEL_ONLINE : null;
  const dansNavigateur = typeof document !== 'undefined' && typeof localStorage !== 'undefined';

  /* ---------- Logique pure (testable sous Node) ---------- */

  /* Session renvoyée dans le fragment d'URL. Anti-fixation : on n'accepte
     que les retours email typés (recovery / signup / magiclink) ou un
     retour OAuth précédé du marqueur posé avant la redirection Google.
     Un lien forgé avec des jetons étrangers est donc ignoré.
     expires_in doit être présent, fini et strictement positif. */
  function parseHashSession(hash, maintenant = Date.now(), options = {}) {
    const brut = String(hash || '').replace(/^#/, '');
    if (!brut) return null;
    let p;
    try { p = new URLSearchParams(brut); } catch { return null; }
    const access = p.get('access_token'), refresh = p.get('refresh_token');
    if (!access || !refresh) return null;
    const type = String(p.get('type') || '').toLowerCase();
    const oauthAttendu = !!(options && options.oauthAttendu);
    const typeOk = TYPES_HASH.includes(type) || (oauthAttendu && (type === '' || type === 'oauth'));
    if (!typeOk) return null;
    const tokenType = String(p.get('token_type') || 'bearer').toLowerCase();
    if (tokenType !== 'bearer') return null;
    const brutExpires = p.get('expires_in');
    if (brutExpires === null || String(brutExpires).trim() === '') return null;
    const expiresIn = Number(brutExpires);
    if (!Number.isFinite(expiresIn) || expiresIn <= 0) return null;
    const expiresBorne = Math.min(Math.floor(expiresIn), 7 * 86400);
    if (expiresBorne <= 0) return null;
    return {
      access_token: access,
      refresh_token: refresh,
      token_type: 'bearer',
      expires_in: expiresBorne,
      expires_at: Math.floor(maintenant / 1000) + expiresBorne,
      type,
    };
  }

  /* Clé publique d'alerte navigateur : texte -> octets. */
  function urlB64ToUint8(base64) {
    const propre = String(base64 || '').trim().replace(/-/g, '+').replace(/_/g, '/');
    if (!propre) return new Uint8Array(0);
    const pad = propre + '='.repeat((4 - (propre.length % 4)) % 4);
    const brut = atob(pad);
    const octets = new Uint8Array(brut.length);
    for (let i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i);
    return octets;
  }

  /* Un événement de progression prêt pour la file hors ligne.
     id stable = jamais compté deux fois, même renvoyé après coupure. */
  function evenementProgression(type, univers, id) {
    const brut = String(type || '').trim().toLowerCase();
    const t = brut === 'defaite' || brut === 'egalite' ? 'partie' : brut;
    const u = String(univers || '').trim().toLowerCase();
    if (!t || !UNIVERS.includes(u)) return null;
    return {
      id: String(id || (t + '|' + u + '|' + Date.now().toString(36) + '|' + Math.random().toString(36).slice(2, 8))),
      type: t,
      univers: u,
    };
  }

  /* Traduction joueur d'une erreur serveur / réseau. Jamais de code brut. */
  function messageJoueur(err) {
    const brut = String((err && (err.message || err.msg || err.error_description || err.hint)) || err || '').toLowerCase();
    const statut = err && err.statut;
    if (statut === 404 || brut.includes('could not find the function') || brut.includes('pgrst202') ||
        brut.includes('schema cache') || brut.includes('does not exist')) return MSG_BIENTOT;
    if (brut.includes('identifiant public') && (brut.includes('déjà pris') || brut.includes('deja pris')))
      return 'Cet identifiant public est déjà pris.';
    if (brut.includes('invalid login credentials')) return 'Email ou mot de passe incorrect.';
    if (brut.includes('already registered') || brut.includes('already exists') || brut.includes('user_already_exists'))
      return 'Un compte existe déjà avec cet email : connecte-toi plutôt.';
    if (brut.includes('password') && (brut.includes('at least') || brut.includes('weak') || brut.includes('too short')))
      return 'Mot de passe trop court : 6 caractères minimum.';
    if (brut.includes('invalid email') || brut.includes('unable to validate email')) return 'Adresse email invalide, vérifie-la.';
    if (brut.includes('email not confirmed')) return 'Confirme ton adresse depuis ta boîte mail, puis connecte-toi.';
    if (brut.includes('rate limit') || statut === 429) return 'Trop de tentatives, attends une minute puis réessaie.';
    if (brut.includes('refresh token') || brut.includes('session not found') || brut.includes('session expir'))
      return MSG_SESSION;
    if (brut.includes('introuvable') || brut.includes('not found') || brut.includes('aucun joueur'))
      return 'Aucun joueur trouvé avec ce pseudo ou cet identifiant.';
    if (brut.includes('déjà ami') || brut.includes('deja ami')) return 'Vous êtes déjà amis.';
    if (brut.includes('déjà envoyée') || brut.includes('deja envoyee') || brut.includes('demande en attente'))
      return 'Demande déjà envoyée, elle attend sa réponse.';
    if (brut.includes('bloqu')) return 'Action impossible avec ce joueur.';
    if (brut.includes('failed to fetch') || brut.includes('network') || brut.includes('load failed')) return MSG_RESEAU;
    if (statut === 401 || statut === 403) return MSG_SESSION;
    return 'Oups, ça n’a pas marché. Réessaie dans un instant.';
  }
  const indisponible = (err) => {
    const m = messageJoueur(err);
    return m === MSG_BIENTOT || m === MSG_RESEAU;
  };
  function erreurJoueur(err) {
    const e = new Error(messageJoueur(err));
    e.code = indisponible(err) ? 'indisponible' : 'refus';
    if (err && err.statut) e.statut = err.statut;
    return e;
  }

  /* Identité d'un utilisateur serveur. Invité seulement si le serveur le
     dit (is_anonymous) : un user absent ou incomplet est « inconnu »,
     jamais un invité — c'est ce qui protégeait mal les comptes liés
     après un retour Google (user: null). */
  function fournisseursDe(user) {
    if (!user || typeof user !== 'object') return [];
    const brut = (user.app_metadata && user.app_metadata.providers) ||
      (Array.isArray(user.identities) ? user.identities.map((i) => i && i.provider) : []);
    return (Array.isArray(brut) ? brut : []).filter(Boolean).map(String);
  }
  const estUtilisateurInvite = (user) => !!(user && typeof user === 'object' && user.is_anonymous === true);
  const estUtilisateurLie = (user) => !!(user && typeof user === 'object' && user.is_anonymous !== true &&
    (user.email || fournisseursDe(user).length || user.is_anonymous === false));
  const estSessionInvite = (s) => estUtilisateurInvite(s && s.user);
  function infoDepuis(user) {
    if (!user || typeof user !== 'object' || !user.id)
      return { email: '', is_anonymous: false, providers: [], invite: false, inconnu: true, id: '' };
    const providers = fournisseursDe(user);
    const invite = estUtilisateurInvite(user);
    return { email: user.email || '', is_anonymous: invite, providers, invite,
      inconnu: !invite && !estUtilisateurLie(user), id: user.id || '' };
  }

  /* Normalisation défensive des lignes serveur (amis, classement…) :
     le contrat fixe les fonctions, pas chaque nom de colonne, et une
     forme inattendue ne doit jamais casser la synchronisation. */
  const texte = (v) => (v === null || v === undefined || typeof v === 'object' ? '' : String(v));
  function nombre(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    const n = Number(String(v ?? '').replace(/[\s\u202f]/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }
  const PRESENCES = {
    'en-ligne': 'en-ligne', 'en_ligne': 'en-ligne', 'online': 'en-ligne', 'connecte': 'en-ligne',
    'hors-ligne': 'hors-ligne', 'hors_ligne': 'hors-ligne', 'offline': 'hors-ligne', 'deconnecte': 'hors-ligne',
    'disponible': 'disponible', 'available': 'disponible',
    'en-partie': 'en-partie', 'en_partie': 'en-partie', 'playing': 'en-partie', 'in-game': 'en-partie',
    'occupe': 'occupe', 'busy': 'occupe',
  };
  function normaliserJoueur(ligne) {
    if (typeof ligne === 'string' && ligne.trim())
      return { pseudo: ligne.trim(), idPublic: '', userId: '', avatar: '', presence: 'hors-ligne', enLigne: false, niveau: null, online: true };
    if (!ligne || typeof ligne !== 'object' || Array.isArray(ligne)) return null;
    const pseudo = texte(ligne.pseudo || ligne.nom || ligne.display_name || ligne.name || ligne.username).trim();
    const idPublic = texte(ligne.public_id || ligne.id_public || ligne.idPublic || ligne.code_public).trim();
    if (!pseudo && !idPublic) return null;
    let presence = '';
    for (const candidat of [ligne.presence, ligne.statut_presence, ligne.etat, ligne.statut]) {
      const cle = texte(candidat).trim().toLowerCase().replace(/\s+/g, '-');
      if (PRESENCES[cle]) { presence = PRESENCES[cle]; break; }
    }
    if (ligne.en_ligne === true || ligne.online === true || ligne.est_en_ligne === true) presence = 'en-ligne';
    if ((ligne.en_ligne === false || ligne.online === false) && !presence) presence = 'hors-ligne';
    presence = presence || 'hors-ligne';
    const niveauBrut = Math.floor(nombre(ligne.niveau ?? ligne.level));
    return {
      pseudo: pseudo || idPublic,
      idPublic,
      userId: texte(ligne.user_id || ligne.de || ligne.vers || ligne.ami_id || ligne.cible_id || ligne.id).trim(),
      avatar: texte(ligne.avatar),
      presence,
      enLigne: ['en-ligne', 'disponible', 'en-partie', 'occupe'].includes(presence),
      niveau: niveauBrut > 0 ? niveauBrut : null,
      online: true,
    };
  }
  /* Une liste serveur peut arriver en tableau, en objet de lignes,
     enveloppée ({data:[…]}), en ligne unique, ou absente. */
  function listeDepuis(valeur) {
    if (Array.isArray(valeur)) return valeur;
    if (!valeur || typeof valeur !== 'object') return valeur ? [valeur] : [];
    for (const cle of ['data', 'lignes', 'items', 'rows', 'resultats', 'joueurs', 'classement', 'liste'])
      if (Array.isArray(valeur[cle])) return valeur[cle];
    const valeurs = Object.values(valeur);
    /* Objet de lignes ({a:{…}, b:{…}}) seulement si toutes les valeurs
       sont des lignes ; sinon c'est une ligne unique ({pseudo, vers}). */
    if (valeurs.length && valeurs.every((v) => v && typeof v === 'object' && !Array.isArray(v)))
      return valeurs;
    return [valeur];
  }
  function normaliserClassement(data) {
    const lignes = listeDepuis(
      data && !Array.isArray(data) && typeof data === 'object'
        ? (data.classement ?? data.lignes ?? data.joueurs ?? data.data ?? data.resultats ?? data.rows ?? data)
        : data);
    const propres = [];
    lignes.forEach((l, i) => {
      if (!l || typeof l !== 'object' || Array.isArray(l)) return;
      const j = normaliserJoueur(l) ||
        { pseudo: 'Joueur', idPublic: '', userId: '', avatar: '', presence: 'hors-ligne', enLigne: false, niveau: null, online: true };
      const positionBrute = Math.floor(nombre(l.position ?? l.rang ?? l.rank));
      propres.push({
        ...j,
        _index: i,
        _position: positionBrute > 0 ? positionBrute : null,
        points: Math.max(0, nombre(l.points ?? l.xp ?? l.score ?? l.points_competitifs ?? 0)),
        victoires: Math.max(0, Math.floor(nombre(l.victoires ?? l.wins ?? 0))),
        parties: Math.max(0, Math.floor(nombre(l.parties ?? l.games ?? 0))),
      });
    });
    propres.sort((a, b) =>
      ((a._position ?? Infinity) - (b._position ?? Infinity)) ||
      (b.points - a.points) || (a._index - b._index));
    const positions = propres.map((l) => l._position);
    const positionsFiables = positions.every((p) => p !== null) && new Set(positions).size === positions.length;
    return propres.map((l, i) => {
      const { _index, _position, ...reste } = l;
      return { ...reste, position: positionsFiables ? _position : i + 1 };
    });
  }
  /* Snapshot compte : mêmes tolérances de formes que le classement. */
  function normaliserSnapshot(data) {
    let d = data;
    if (d && typeof d === 'object' && !Array.isArray(d)) {
      if (d.snapshot && typeof d.snapshot === 'object') d = d.snapshot;
      else if (d.data && typeof d.data === 'object' && !Array.isArray(d.data) &&
        (d.data.profil || d.data.amis || d.data.demandes || d.data.profile)) d = d.data;
    }
    if (!d || typeof d !== 'object' || Array.isArray(d))
      return { profil: null, amis: [], demandes: [], demandesEnvoyees: [], notifications: [], progression: null };
    let profil = d.profil ?? d.profile ?? d.joueur ?? d.moi ?? null;
    if (Array.isArray(profil)) profil = profil[0] || null;
    if (!profil || typeof profil !== 'object') profil = null;
    const joueurs = (v) => listeDepuis(v).map(normaliserJoueur).filter(Boolean);
    return {
      profil,
      amis: joueurs(d.amis ?? d.friends),
      demandes: joueurs(d.demandes ?? d.demandes_recues ?? d.demandesRecues ?? d.requests),
      demandesEnvoyees: joueurs(d.demandes_envoyees ?? d.demandesEnvoyees ?? d.envoyees ?? d.sent_requests),
      notifications: listeDepuis(d.notifications).filter((n) => n && typeof n === 'object'),
      progression: (d.progression && typeof d.progression === 'object') ? d.progression : null,
    };
  }

  /* ---------- Auth partagée (fabrique testable) ----------
     deps : stockage, stockageOAuth, fetchFn, configFn, maintenant,
     verrous (navigator.locks), onChangementUid(ancien, nouveau). */
  function creerAuth(deps = {}) {
    const stockage = deps.stockage || (dansNavigateur ? localStorage : null);
    const stockageOAuth = deps.stockageOAuth ||
      (typeof sessionStorage !== 'undefined' ? sessionStorage : stockage);
    const fetchFn = deps.fetchFn || ((...a) => fetch(...a));
    const configFn = deps.configFn || config;
    const maintenant = deps.maintenant || (() => Date.now());
    const verrous = deps.verrous ||
      (typeof navigator !== 'undefined' && navigator.locks ? navigator.locks : null);
    const onChangementUid = typeof deps.onChangementUid === 'function' ? deps.onChangementUid : null;

    let session = null;
    let dernierUidConnu = '';
    let authEnCours = null;
    let refreshEnCours = null;

    const lireBrut = (magasin, cle) => { try { return magasin ? magasin.getItem(cle) : null; } catch { return null; } };
    const ecrireBrut = (magasin, cle, valeur) => {
      try { if (!magasin) return; if (valeur === null) magasin.removeItem(cle); else magasin.setItem(cle, valeur); } catch {}
    };
    const sessionFormeValide = (s) => !!(s && typeof s === 'object' &&
      typeof s.access_token === 'string' && s.access_token &&
      typeof s.refresh_token === 'string' && s.refresh_token);
    function lireSessionStockee() {
      try {
        const s = JSON.parse(lireBrut(stockage, CLE_SESSION) || 'null');
        return sessionFormeValide(s) ? s : null;
      } catch { return null; }
    }
    function marqueurLie() {
      const brut = lireBrut(stockage, CLE_LIE);
      if (!brut) return null;
      try { const m = JSON.parse(brut); return (m && typeof m === 'object') ? m : { uid: '' }; }
      catch { return { uid: '' }; }
    }
    function marquerLie(uid, options = {}) {
      const avant = marqueurLie();
      ecrireBrut(stockage, CLE_LIE, JSON.stringify({
        uid: options.forcer ? (uid || '') : (uid || (avant && avant.uid) || ''),
        depuis: (avant && avant.depuis) || maintenant(),
      }));
    }
    function sauverSession() {
      ecrireBrut(stockage, CLE_SESSION, session ? JSON.stringify(session) : null);
    }
    function signalerUid(uid) {
      if (!uid) return;
      const ancien = dernierUidConnu;
      dernierUidConnu = uid;
      if (ancien && ancien !== uid && onChangementUid) {
        try { onChangementUid(ancien, uid); } catch {}
      }
    }
    function adopter(s, options = {}) {
      if (!sessionFormeValide(s)) return null;
      session = s;
      if (estUtilisateurLie(session.user)) marquerLie(session.user.id || '');
      if (session.user && session.user.id) signalerUid(session.user.id);
      if (options.sauver !== false) sauverSession();
      return session;
    }
    /* Le stockage fait foi : une autre copie (salon, autre onglet) a pu
       rafraîchir ou changer de compte depuis notre dernière lecture. */
    function relire() {
      const stockee = lireSessionStockee();
      if (!stockee) { session = null; return null; }
      if (!session || stockee.access_token !== session.access_token ||
          stockee.refresh_token !== session.refresh_token ||
          ((stockee.user && stockee.user.id) || '') !== ((session.user && session.user.id) || ''))
        return adopter(stockee, { sauver: false });
      session = stockee;
      return session;
    }
    const sessionValide = (s = session) => !!(sessionFormeValide(s) && s.expires_at &&
      Number(s.expires_at) * 1000 > maintenant() + 60000);
    /* Un invité neuf n'est permis que si aucun compte lié n'a existé sur
       cet appareil et que la session actuelle est bien un invité connu
       (ou absente). User inconnu = on ne touche à rien. */
    function peutCreerInvite() {
      if (marqueurLie()) return false;
      if (!session) return true;
      return estSessionInvite(session);
    }
    async function appelAuthBrut(chemin, options = {}) {
      const cfg = configFn();
      if (!cfg) throw erreurJoueur(new Error('could not find the function'));
      let r;
      try {
        r = await fetchFn(cfg.supabaseUrl + chemin, {
          ...options,
          headers: { apikey: cfg.publishableKey, 'Content-Type': 'application/json', ...(options.headers || {}) },
        });
      } catch (e) { throw erreurJoueur(e); }
      const data = await r.json().catch(() => null);
      if (!r.ok) {
        const e = new Error((data && (data.msg || data.message || data.error_description || data.error)) || '');
        e.statut = r.status;
        throw erreurJoueur(e);
      }
      return data;
    }
    function sessionDepuisReponse(data, userPrecedent) {
      if (!sessionFormeValide(data)) throw erreurJoueur(new Error('session not found'));
      const s = { ...data };
      if (!s.expires_at) {
        const exp = Number(s.expires_in);
        s.expires_at = Math.floor(maintenant() / 1000) + (Number.isFinite(exp) && exp > 0 ? exp : 3600);
      }
      if (!s.user && userPrecedent) s.user = userPrecedent;
      return s;
    }
    /* Rafraîchissement sous verrou : une seule requête en vol dans la
       page, et entre onglets le second relit le stockage après le verrou
       au lieu de rejouer l'ancien jeton (rotation). */
    function rafraichir(options = {}) {
      if (refreshEnCours) return refreshEnCours;
      const operation = async () => {
        relire();
        if (sessionValide() && (!options.tokenRejete || session.access_token !== options.tokenRejete))
          return session;
        if (!session || !session.refresh_token) throw erreurJoueur(new Error('session not found'));
        const userPrecedent = session.user || null;
        const data = await appelAuthBrut('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }),
        });
        return adopter(sessionDepuisReponse(data, userPrecedent));
      };
      refreshEnCours = (async () => {
        if (verrous && typeof verrous.request === 'function') {
          try { return await verrous.request('emovie-auth-refresh', operation); }
          catch (e) { if (e && e.code) throw e; return operation(); }
        }
        return operation();
      })().finally(() => { refreshEnCours = null; });
      return refreshEnCours;
    }
    async function inviterNouveau(options = {}) {
      relire();
      if (!options.explicite && !peutCreerInvite())
        throw erreurJoueur(new Error('session not found'));
      const data = await appelAuthBrut('/auth/v1/signup', {
        method: 'POST', body: JSON.stringify({ data: {} }),
      });
      /* On n'écrase l'ancienne session qu'une fois le nouvel invité créé :
         un échec réseau ne détruit pas le jeton précédent. */
      return adopter(sessionDepuisReponse(data, null));
    }
    function auth() {
      if (authEnCours) return authEnCours;
      authEnCours = (async () => {
        if (!configFn()) throw erreurJoueur(new Error('could not find the function'));
        relire();
        if (sessionValide()) {
          if (marqueurLie() && estSessionInvite(session))
            throw erreurJoueur(new Error('session not found'));
          if (estUtilisateurLie(session.user)) marquerLie(session.user.id || '');
          return session;
        }
        if (session && session.refresh_token) {
          try { return await rafraichir(); }
          catch (e) {
            relire();
            if (sessionValide() && !(marqueurLie() && estSessionInvite(session))) return session;
            /* Compte lié ou identité inconnue : on garde la session et on
               demande une reconnexion, jamais d'invité en silence.
               Invité : seulement si le refus est définitif (pas réseau/5xx). */
            const definitif = e && e.statut && e.statut < 500;
            if (!peutCreerInvite() || !definitif) throw e;
          }
        }
        if (!peutCreerInvite()) throw erreurJoueur(new Error('session not found'));
        return inviterNouveau();
      })().finally(() => { authEnCours = null; });
      return authEnCours;
    }
    function definirSession(s) { return adopter(s); }
    function majUser(user) {
      relire();
      if (!session || !user || !user.id) return session;
      session = { ...session, user };
      if (estUtilisateurLie(user)) marquerLie(user.id);
      signalerUid(user.id);
      sauverSession();
      return session;
    }
    /* Déconnexion explicite : le seul chemin qui efface le marqueur lié
       et autorise ensuite un invité neuf. */
    function effacerPourDeconnexion() {
      session = null;
      ecrireBrut(stockage, CLE_LIE, null);
      sauverSession();
    }
    function marquerOAuthAttendu() {
      ecrireBrut(stockageOAuth, CLE_OAUTH, JSON.stringify({ depuis: maintenant() }));
    }
    function consommerOAuthAttendu() {
      const brut = lireBrut(stockageOAuth, CLE_OAUTH);
      ecrireBrut(stockageOAuth, CLE_OAUTH, null);
      if (!brut) return false;
      try {
        const m = JSON.parse(brut);
        return !!(m && Number(m.depuis) && maintenant() - Number(m.depuis) < 15 * 60000 &&
          maintenant() - Number(m.depuis) >= -60000);
      } catch { return false; }
    }
    /* Retour de redirection : hash strict, puis marqueur lié posé avant
       même de connaître l'utilisateur (user: null n'est pas un invité). */
    function capturerHash(hash) {
      const brut = String(hash || '');
      if (!brut.includes('access_token')) return null;
      const oauthAttendu = consommerOAuthAttendu();
      const s = parseHashSession(brut, maintenant(), { oauthAttendu });
      if (!s) return null;
      relire();
      marquerLie('', { forcer: true });
      adopter({ ...s, user: null });
      return s;
    }

    relire();
    if (session && estUtilisateurLie(session.user)) marquerLie(session.user.id || '');

    return {
      auth, rafraichir, inviterNouveau, relire, definirSession, majUser,
      effacerPourDeconnexion, marquerOAuthAttendu, consommerOAuthAttendu, capturerHash,
      sessionActuelle: () => session,
      sessionValide: () => sessionValide(),
      peutCreerInvite, marqueurLie,
      uidActuel: () => (session && session.user && session.user.id) ||
        (marqueurLie() && marqueurLie().uid) || '',
      CLE_SESSION, CLE_LIE, CLE_OAUTH,
    };
  }

  /* ---------- File de progression (fabrique testable) ----------
     Aucun plafond qui jette les anciens événements, envoi par lots de
     100 maximum (limite serveur), retrait seulement des lots accusés,
     événements étiquetés par compte : ceux d'un autre compte attendent
     son retour au lieu d'être crédités au mauvais joueur ou perdus. */
  function creerFileProgression(deps = {}) {
    const stockage = deps.stockage || (dansNavigateur ? localStorage : null);
    const envoyerLot = deps.envoyerLot;
    const uidActuel = deps.uidActuel || (() => '');
    let fileMemoire = [];
    let idsSupprimesMemoire = new Set();
    let envoiEnCours = null;

    function normaliserEntree(x) {
      if (!x || typeof x !== 'object') return null;
      const ev = evenementProgression(x.type, x.univers, x.id);
      if (!ev || !x.id) return null;
      const proprietaireUid = texte(x.proprietaireUid || x.uid).trim();
      return proprietaireUid ? { ...ev, proprietaireUid } : ev;
    }
    function lireStockage() {
      try {
        const f = JSON.parse((stockage && stockage.getItem(CLE_FILE)) || '[]');
        return Array.isArray(f) ? f : [];
      } catch { return []; }
    }
    function file() {
      const parId = new Map();
      for (const brut of [...lireStockage(), ...fileMemoire]) {
        const ev = normaliserEntree(brut);
        if (ev && !idsSupprimesMemoire.has(ev.id) && !parId.has(ev.id)) parId.set(ev.id, ev);
      }
      return [...parId.values()];
    }
    function sauver(nouvelle) {
      const propre = [];
      const vus = new Set();
      for (const brut of nouvelle || []) {
        const ev = normaliserEntree(brut);
        if (ev && !vus.has(ev.id)) { vus.add(ev.id); propre.push(ev); }
      }
      try {
        if (!stockage) throw new Error('stockage absent');
        stockage.setItem(CLE_FILE, JSON.stringify(propre));
        fileMemoire = [];
        idsSupprimesMemoire = new Set();
        return true;
      } catch {
        /* Quota plein : on garde tout en mémoire pour la session et on
           retient les suppressions, rien n'est jeté en silence. */
        const avant = new Set(lireStockage().map((x) => x && x.id).filter(Boolean));
        idsSupprimesMemoire = new Set([...avant].filter((id) => !vus.has(id)));
        fileMemoire = propre;
        return false;
      }
    }
    function noter(evenement) {
      const ev = evenement && evenement.type
        ? evenementProgression(evenement.type, evenement.univers, evenement.id)
        : null;
      if (!ev) return null;
      const proprietaireUid = texte(evenement.proprietaireUid || uidActuel()).trim();
      const complet = proprietaireUid ? { ...ev, proprietaireUid } : ev;
      const actuelle = file();
      if (!actuelle.some((x) => x.id === complet.id)) {
        actuelle.push(complet);
        if (!sauver(actuelle)) complet.enAttenteMemoire = true;
      }
      return complet;
    }
    function synchroniser() {
      if (envoiEnCours) return envoiEnCours;
      envoiEnCours = (async () => {
        const uidDebut = texte(uidActuel()).trim();
        let envoyes = 0;
        let derniereReponse = null;
        try {
          for (;;) {
            const uidMaintenant = texte(uidActuel()).trim();
            if (uidDebut && uidMaintenant && uidMaintenant !== uidDebut) break;
            const eligibles = file().filter((x) => !x.proprietaireUid || x.proprietaireUid === uidDebut);
            if (!eligibles.length) break;
            const lot = eligibles.slice(0, 100);
            const reponse = await envoyerLot(lot);
            if (!reponse || typeof reponse !== 'object' || Array.isArray(reponse))
              throw erreurJoueur(new Error('network'));
            derniereReponse = reponse;
            const idsLot = new Set(lot.map((x) => x.id));
            sauver(file().filter((x) => !idsLot.has(x.id)));
            envoyes += lot.length;
          }
          return { ok: true, envoyes, restants: file().length, message: '', reponse: derniereReponse };
        } catch (e) {
          return { ok: false, envoyes, restants: file().length,
            message: (e && e.message) || MSG_BIENTOT, reponse: derniereReponse };
        }
      })().finally(() => { envoiEnCours = null; });
      return envoiEnCours;
    }
    return { noter, file, sauver, synchroniser };
  }

  const api = { parseHashSession, urlB64ToUint8, evenementProgression, messageJoueur,
    normaliserJoueur, normaliserClassement, normaliserSnapshot, infoDepuis,
    creerAuth, creerFileProgression, MSG_BIENTOT, CLE_SESSION, CLE_LIE, CLE_OAUTH, CLE_FILE };
  if (!dansNavigateur) return api;

  /* ---------- État navigateur ---------- */
  let snapshot = null;          // dernier état serveur reçu
  let infoCache = null;         // dernière identité connue
  let derniereSync = 0;
  let derniereErreur = '';
  let retourConnexion = '';     // 'google' | 'recuperation' après redirection
  let syncEnCours = null;
  let syncUidEnCours = '';
  let generationSync = 0;
  let generationSyncEnCours = -1;
  let battementTimer = null;

  const moduleSocial = () => (typeof QIDUEL_SOCIAL !== 'undefined' ? QIDUEL_SOCIAL : window.QIDUEL_SOCIAL) || null;
  const moduleNotifs = () => (typeof QIDUEL_NOTIFS !== 'undefined' ? QIDUEL_NOTIFS : window.QIDUEL_NOTIFS) || null;

  /* Changement de compte : les amis/demandes de l'ancien compte sont
     purgés immédiatement, avant tout nouvel affichage ou snapshot. */
  function purgerAncienCompte() {
    generationSync++;
    snapshot = null;
    infoCache = null;
    derniereSync = 0;
    const S = moduleSocial();
    if (S && S.purgerCompteLocal) S.purgerCompteLocal();
  }

  const AUTH = creerAuth({ onChangementUid: purgerAncienCompte });
  window.EMOVIE_AUTH = AUTH;
  api.EMOVIE_AUTH = AUTH;
  const sessionActuelle = () => AUTH.sessionActuelle();

  /* Capture de la session après redirection Google / récupération,
     puis URL nettoyée : les jetons ne restent jamais dans la barre,
     même si le hash est refusé (fixation). */
  (function capturerHash() {
    if (!window.location.hash.includes('access_token')) return;
    const s = AUTH.capturerHash(window.location.hash);
    retourConnexion = s ? (s.type === 'recovery' ? 'recuperation' : 'google') : 'refuse';
    try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch {}
  })();

  /* Une autre copie de session (autre onglet, salon) a écrit : on relit,
     et un changement de compte purge l'ancien carnet. */
  window.addEventListener('storage', (e) => {
    if (e.key === CLE_SESSION || e.key === CLE_LIE || e.key === null) AUTH.relire();
  });

  const entetes = (avecSession) => {
    const s = avecSession ? AUTH.relire() : null;
    return {
      apikey: config().publishableKey,
      'Content-Type': 'application/json',
      ...(s && s.access_token ? { Authorization: 'Bearer ' + s.access_token } : {}),
    };
  };

  async function appelAuth(chemin, options = {}) {
    const cfg = config();
    if (!cfg) throw erreurJoueur(new Error('could not find the function'));
    let r;
    try {
      r = await fetch(cfg.supabaseUrl + chemin, { ...options, headers: { ...entetes(options.session), ...(options.headers || {}) } });
    } catch (e) { throw erreurJoueur(e); }
    const data = await r.json().catch(() => null);
    if (!r.ok) { const e = new Error((data && (data.msg || data.message || data.error_description || data.error)) || ''); e.statut = r.status; throw erreurJoueur(e); }
    return data;
  }

  const auth = () => AUTH.auth();

  async function rpc(nom, args = {}, _reessai) {
    const cfg = config();
    if (!cfg) throw erreurJoueur(new Error('could not find the function'));
    const s = await auth();
    let r;
    try {
      r = await fetch(cfg.supabaseUrl + '/rest/v1/rpc/' + nom, {
        method: 'POST',
        headers: { apikey: cfg.publishableKey, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
      });
    } catch (e) { throw erreurJoueur(e); }
    const data = await r.json().catch(() => null);
    if (r.status === 401 && !_reessai) {
      /* Jeton rejeté : un seul rafraîchissement sous verrou (ou adoption
         de celui d'un autre onglet), puis un seul réessai. */
      try { await AUTH.rafraichir({ tokenRejete: s.access_token }); return rpc(nom, args, true); } catch {}
    }
    if (!r.ok) {
      const e = new Error((data && (data.message || data.hint || data.details)) || '');
      e.statut = r.status;
      throw erreurJoueur(e);
    }
    return data;
  }

  /* ---------- Identité ---------- */
  async function sessionInfo(options = {}) {
    let s;
    try {
      s = await auth();
    } catch (e) {
      if (AUTH.marqueurLie())
        infoCache = { email: '', is_anonymous: false, providers: [], invite: false, inconnu: true, id: AUTH.uidActuel() };
      throw e;
    }
    if (options.rafraichir || !s.user) {
      try {
        const user = await appelAuth('/auth/v1/user', { method: 'GET', session: true });
        if (user && user.id) s = AUTH.majUser(user) || s;
      } catch (e) {
        if (!s.user) {
          /* Identité inconnue (retour Google) : on ne prétend ni invité
             ni connecté tant que le serveur n'a pas répondu. */
          infoCache = { email: '', is_anonymous: false, providers: [], invite: false, inconnu: true, id: AUTH.uidActuel() };
          throw e;
        }
        /* Sinon on garde ce qu'on sait déjà. */
      }
    }
    infoCache = infoDepuis(s.user);
    return infoCache;
  }

  const verifierEmailMotDePasse = (email, motDePasse) => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim()))
      throw new Error('Adresse email invalide, vérifie-la.');
    if (String(motDePasse || '').length < 6)
      throw new Error('Mot de passe trop court : 6 caractères minimum.');
  };

  /* Lier un email au profil invité actuel : même identité, rien n'est perdu. */
  async function lierEmail(email, motDePasse) {
    verifierEmailMotDePasse(email, motDePasse);
    await auth();
    const user = await appelAuth('/auth/v1/user', {
      method: 'PUT', session: true,
      body: JSON.stringify({ email: String(email).trim(), password: motDePasse }),
    });
    if (user && user.id) AUTH.majUser(user);
    infoCache = infoDepuis(sessionActuelle() && sessionActuelle().user);
    const confirmation = !!(user && (user.email_change_sent_at || user.new_email));
    synchroniser({ force: true }).catch(() => {});
    return { ok: true, confirmationRequise: confirmation, info: infoCache };
  }

  async function connexionEmail(email, motDePasse) {
    verifierEmailMotDePasse(email, motDePasse);
    /* Pousser la progression du compte actuel avant de changer de compte ;
       ce qui n'a pas pu partir reste étiqueté à son propriétaire. */
    await synchroniserProgression().catch(() => {});
    const data = await appelAuth('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email: String(email).trim(), password: motDePasse }),
    });
    if (!AUTH.definirSession(data)) throw erreurJoueur(new Error('session not found'));
    infoCache = infoDepuis(sessionActuelle() && sessionActuelle().user);
    await synchroniser({ force: true }).catch(() => {});
    return { ok: true, info: infoCache };
  }

  async function inscriptionEmail(email, motDePasse) {
    verifierEmailMotDePasse(email, motDePasse);
    await synchroniserProgression().catch(() => {});
    const data = await appelAuth('/auth/v1/signup', {
      method: 'POST',
      body: JSON.stringify({ email: String(email).trim(), password: motDePasse }),
    });
    if (data && data.access_token) {
      if (!AUTH.definirSession(data)) throw erreurJoueur(new Error('session not found'));
      infoCache = infoDepuis(sessionActuelle() && sessionActuelle().user);
      await synchroniser({ force: true }).catch(() => {});
      return { ok: true, confirmationRequise: false, info: infoCache };
    }
    /* Confirmation email en attente : la session actuelle ne change pas,
       aucun marqueur lié n'est posé. */
    return { ok: true, confirmationRequise: true, info: infoCache };
  }

  async function changerMotDePasse(motDePasse) {
    if (String(motDePasse || '').length < 6)
      throw new Error('Mot de passe trop court : 6 caractères minimum.');
    await auth();
    const user = await appelAuth('/auth/v1/user', {
      method: 'PUT', session: true, body: JSON.stringify({ password: motDePasse }),
    });
    if (user && user.id) AUTH.majUser(user);
    return { ok: true };
  }

  async function recuperationMotDePasse(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim()))
      throw new Error('Adresse email invalide, vérifie-la.');
    const retour = encodeURIComponent(window.location.origin + window.location.pathname);
    await appelAuth('/auth/v1/recover?redirect_to=' + retour, {
      method: 'POST', body: JSON.stringify({ email: String(email).trim() }),
    });
    return { ok: true };
  }

  function connexionGoogle() {
    const cfg = config();
    if (!cfg) throw new Error(MSG_BIENTOT);
    /* Marqueur posé avant la redirection : seul ce retour OAuth précis
       pourra déposer une session dans le hash. */
    AUTH.marquerOAuthAttendu();
    const retour = encodeURIComponent(window.location.origin + window.location.pathname);
    window.location.assign(cfg.supabaseUrl + '/auth/v1/authorize?provider=google&redirect_to=' + retour);
  }

  /* Déconnexion explicite : on pousse ce qui peut l'être, on purge le
     carnet de l'ancien compte, puis retour en invité neuf. La file de
     progression non envoyée n'est pas effacée : étiquetée à l'ancien
     compte, elle repartira s'il se reconnecte. */
  async function deconnexion() {
    await synchroniserProgression().catch(() => {});
    try { await appelAuth('/auth/v1/logout', { method: 'POST', session: true, body: '{}' }); } catch {}
    AUTH.effacerPourDeconnexion();
    purgerAncienCompte();
    try {
      await AUTH.inviterNouveau({ explicite: true });
      const S = moduleSocial();
      const s = sessionActuelle();
      if (S && S.preparerPourUid && s && s.user) S.preparerPourUid(s.user.id);
    } catch { /* hors ligne : l'invité sera créé à la prochaine synchro */ }
    infoCache = infoDepuis(sessionActuelle() && sessionActuelle().user);
    if (!sessionActuelle()) infoCache = { email: '', is_anonymous: true, providers: [], invite: true, inconnu: false, id: '' };
    synchroniser({ force: true }).catch(() => {});
    return { ok: true, info: infoCache };
  }

  /* ---------- Synchronisation profil / amis / notifications ---------- */
  const profilLocal = () => {
    const S = moduleSocial();
    const etatSocial = (S && S.etat && S.etat()) || {};
    return { ...(etatSocial.profil || {}),
      idPublicEnAttenteServeur: !!etatSocial.idPublicEnAttenteServeur,
      proprietaireUid: etatSocial.proprietaireUid || '' };
  };

  function fusionnerNotifications(liste) {
    const N = moduleNotifs();
    if (!N || !Array.isArray(liste) || !liste.length) return 0;
    const connues = new Set(((N.etat && N.etat().items) || []).map((i) => i.cle));
    let ajoutees = 0;
    liste.forEach((n) => {
      if (!n || n.lu === true || n.read === true) return;
      const id = texte(n.id);
      const cle = 'serveur|' + (id || texte(n.cle));
      if (connues.has(cle)) return;
      let type = texte(n.type).replace(/_/g, '-');
      if (!N.TYPES[type]) {
        type = type.includes('ami') && type.includes('demande') ? 'ami-demande'
          : type.includes('ami') ? 'ami-nouveau'
          : type.includes('invit') ? 'ami-invitation'
          : type.includes('defi') ? 'ami-defi'
          : 'ami-nouveau';
      }
      const r = N.recevoir({
        type, cle,
        titre: texte(n.titre || n.title) || 'Nouvelle activité',
        texte: texte(n.texte || n.body || n.message),
        acteur: texte(n.acteur || n.pseudo),
        action: { kind: type.startsWith('ami') ? 'repondre-ami' : 'ouvrir-profil' },
      });
      if (r && r.ok) ajoutees++;
    });
    return ajoutees;
  }

  function appliquerSnapshot(data, uidAttendu) {
    const propre = normaliserSnapshot(data);
    const uidProfil = propre.profil ? texte(propre.profil.user_id || propre.profil.id) : '';
    /* Un snapshot d'un autre compte (réponse tardive après un changement
       de session) ne doit jamais repeupler le carnet. */
    if (uidAttendu && uidProfil && uidProfil !== uidAttendu) return false;
    if (uidAttendu && AUTH.uidActuel() && AUTH.uidActuel() !== uidAttendu) return false;
    snapshot = propre;
    derniereSync = Date.now();
    derniereErreur = '';
    const S = moduleSocial();
    if (S && S.appliquerOnline) {
      S.appliquerOnline({
        uid: uidProfil || uidAttendu || '',
        profil: propre.profil,
        amis: propre.amis,
        demandes: propre.demandes,
        demandesEnvoyees: propre.demandesEnvoyees,
        compte: infoCache && !infoCache.invite ? 'synchronise' : 'invite',
      });
    }
    fusionnerNotifications(propre.notifications);
    return true;
  }

  /* Ne lève jamais : renvoie {ok, message} pour l'affichage joueur. */
  function synchroniser(options = {}) {
    const uidCourant = AUTH.uidActuel();
    if (syncEnCours && generationSyncEnCours === generationSync &&
        (!syncUidEnCours || !uidCourant || syncUidEnCours === uidCourant))
      return syncEnCours;
    if (syncEnCours)
      return syncEnCours.catch(() => {}).then(() => synchroniser(options));
    generationSyncEnCours = generationSync;
    if (!options.force && derniereSync && Date.now() - derniereSync < 30000)
      return Promise.resolve({ ok: true, snapshot, message: '' });
    syncEnCours = (async () => {
      try {
        const info = await sessionInfo();
        if (info.inconnu) throw erreurJoueur(new Error('session not found'));
        const uid = info.id || AUTH.uidActuel();
        syncUidEnCours = uid;
        const S = moduleSocial();
        /* Changement de compte détecté ici aussi (ex. session déjà
           remplacée avant cette version) : purge avant le snapshot. */
        if (S && S.preparerPourUid && uid) S.preparerPourUid(uid);
        const p = profilLocal();
        const argsSnapshot = (idPublic) => ({
          p_pseudo: p.pseudo || 'Invité',
          p_public_id: idPublic,
          p_avatar: p.avatar || null,
          p_presentation: p.presentation || '',
          p_visibilite: p.visibilite || 'public',
          p_invitations: p.invitations || 'tous',
          p_presence_visible: p.presenceVisible !== false,
          p_statut: p.statut || 'disponible',
        });
        /* Après un changement de compte, on n'envoie pas l'ancien
           identifiant public : le serveur garde le sien ou en génère un
           libre, qu'on adopte depuis le snapshot. */
        const idAEnvoyer = p.idPublicEnAttenteServeur ? null : (p.idPublic || null);
        let data;
        try {
          data = await rpc('emovie_compte_snapshot', argsSnapshot(idAEnvoyer));
        } catch (e) {
          if (!idAEnvoyer || !(e.message || '').includes('identifiant public')) throw e;
          /* Collision (ancien compte, tirage pris) : un seul réessai sans
             identifiant, le serveur en attribue un libre. */
          if (S && S.marquerIdPublicEnAttente) S.marquerIdPublicEnAttente();
          data = await rpc('emovie_compte_snapshot', argsSnapshot(null));
        }
        if (!appliquerSnapshot(data, uid))
          return { ok: false, snapshot, message: MSG_SESSION };
        return { ok: true, snapshot, message: '' };
      } catch (e) {
        derniereErreur = e.message || MSG_BIENTOT;
        return { ok: false, snapshot, message: derniereErreur };
      }
    })().finally(() => { syncEnCours = null; syncUidEnCours = ''; });
    return syncEnCours;
  }

  /* Présence : battement toutes les 60 s quand l'app est visible,
     immédiat au retour au premier plan, « hors-ligne » en arrière-plan. */
  async function battement() {
    const p = profilLocal();
    const statut = p.presenceVisible === false || document.hidden
      ? 'hors-ligne' : (p.statut || 'disponible');
    try { await rpc('emovie_presence_battement', { p_statut: statut }); } catch {}
  }
  function demarrerPresence() {
    if (battementTimer) return;
    battementTimer = setInterval(() => { if (!document.hidden) battement(); }, 60000);
    document.addEventListener('visibilitychange', () => { battement(); });
  }

  /* ---------- Amis ---------- */
  const apresActionAmi = async (resultat) => { await synchroniser({ force: true }).catch(() => {}); return resultat; };
  const demanderAmi = async (cible) => apresActionAmi(await rpc('emovie_ami_demander', { p_cible: texte(cible).trim() }));
  const repondreAmi = async (de, accepter) => apresActionAmi(await rpc('emovie_ami_repondre', { p_de: texte(de), p_accepter: !!accepter }));
  const retirerAmi = async (user) => apresActionAmi(await rpc('emovie_ami_retirer', { p_user: texte(user) }));
  const bloquer = async (user, bloquerAussi = true) => apresActionAmi(await rpc('emovie_bloquer', { p_user: texte(user), p_bloquer: !!bloquerAussi }));
  const signaler = async (user, raison) => apresActionAmi(await rpc('emovie_signaler', { p_user: texte(user), p_raison: texte(raison || 'Comportement inapproprié').slice(0, 200) }));

  /* ---------- Progression : file hors ligne ---------- */
  const fileProg = creerFileProgression({
    envoyerLot: (lot) => rpc('emovie_progression_synchroniser', { p_evenements: lot }),
    uidActuel: () => AUTH.uidActuel(),
  });
  let envoiProgTimer = null;
  function noterProgression(evenement) {
    const ev = fileProg.noter(evenement && !evenement.proprietaireUid
      ? { ...evenement, proprietaireUid: profilLocal().proprietaireUid || '' }
      : evenement);
    if (!ev) return null;
    clearTimeout(envoiProgTimer);
    envoiProgTimer = setTimeout(() => synchroniserProgression().catch(() => {}), 1500);
    return ev;
  }
  /* Ne lève jamais : hors ligne ou pas encore disponible, la file attend.
     Envoi par lots de 100 maximum, sans plafond qui jette les anciens. */
  async function synchroniserProgression() {
    const r = await fileProg.synchroniser();
    if (snapshot && r.reponse && typeof r.reponse === 'object')
      snapshot.progression = r.reponse.progression || r.reponse;
    return { ok: r.ok, envoyes: r.envoyes, restants: r.restants, message: r.message };
  }

  /* ---------- Classement mondial ---------- */
  async function classementMondial(univers, limite = 50) {
    try {
      const data = await rpc('emovie_classement_mondial', {
        p_univers: UNIVERS.includes(univers) ? univers : null,
        p_limite: Math.min(100, Math.max(1, Number(limite) || 50)),
      });
      return { ok: true, lignes: normaliserClassement(data), message: '' };
    } catch (e) {
      return { ok: false, lignes: [], message: e.message || MSG_BIENTOT };
    }
  }

  /* ---------- Notifications serveur / alertes hors application ---------- */
  async function notificationsLire(ids) {
    const propres = (ids || []).map(texte).filter(Boolean);
    if (!propres.length) return { ok: true };
    try { await rpc('emovie_notifications_lire', { p_ids: propres }); return { ok: true }; }
    catch (e) { return { ok: false, message: e.message || MSG_BIENTOT }; }
  }

  /* Alertes hors application : seulement si la clé publique est fournie
     dans la configuration. Sinon, réponse honnête, aucune fausse promesse. */
  async function activerPush() {
    const cfg = config();
    const clePublique = cfg && cfg.vapidPublicKey;
    if (!clePublique)
      return { ok: false, message: 'Les alertes hors application arrivent bientôt. En attendant, tes notifications restent dans eMovie.' };
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window))
      return { ok: false, message: 'Les alertes hors application ne sont pas prises en charge par ce navigateur.' };
    const permission = await Notification.requestPermission();
    if (permission !== 'granted')
      return { ok: false, message: 'Permission refusée : aucune alerte ne sera envoyée.' };
    try {
      const registration = await navigator.serviceWorker.ready;
      let abonnement = await registration.pushManager.getSubscription();
      if (!abonnement) {
        abonnement = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlB64ToUint8(clePublique),
        });
      }
      const json = abonnement.toJSON ? abonnement.toJSON() : {};
      const cles = json.keys || {};
      await rpc('emovie_push_enregistrer', {
        p_endpoint: abonnement.endpoint,
        p_p256dh: cles.p256dh || '',
        p_auth: cles.auth || '',
      });
      return { ok: true, message: 'Alertes activées : tu seras prévenu même quand eMovie est fermé.' };
    } catch (e) {
      return { ok: false, message: (e && e.code === 'indisponible') ? MSG_BIENTOT + ' pour les alertes hors application.' : messageJoueur(e) };
    }
  }

  async function desactiverPush() {
    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.ready;
        const abonnement = registration.pushManager && await registration.pushManager.getSubscription();
        if (abonnement) {
          await rpc('emovie_push_supprimer', { p_endpoint: abonnement.endpoint }).catch(() => {});
          await abonnement.unsubscribe().catch(() => {});
        }
      }
      return { ok: true, message: 'Alertes hors application désactivées.' };
    } catch (e) {
      return { ok: false, message: messageJoueur(e) };
    }
  }

  Object.assign(api, {
    auth, rpc, sessionInfo, lierEmail, connexionEmail, inscriptionEmail, deconnexion,
    connexionGoogle, recuperationMotDePasse, changerMotDePasse,
    synchroniser, battement, demanderAmi, repondreAmi, retirerAmi, bloquer, signaler,
    noterProgression, fileProgression: () => fileProg.file(), synchroniserProgression,
    classementMondial, notificationsLire, activerPush, desactiverPush,
    etat: () => ({ info: infoCache, snapshot, derniereSync, derniereErreur, retourConnexion,
      uid: AUTH.uidActuel(), compteLie: !!AUTH.marqueurLie(), fileRestante: fileProg.file().length }),
    pushDisponible: () => !!(config() && config().vapidPublicKey),
  });

  /* Démarrage doux : identité, première synchronisation, présence,
     renvoi de la file de progression. Tout échec reste silencieux ici,
     l'écran profil explique l'état au joueur. */
  const demarrer = () => {
    sessionInfo()
      .then(async (info) => {
        if (retourConnexion === 'google')
          window.toast?.(info.invite ? 'Connexion Google terminée' : 'Bienvenue, ton compte Google est connecté');
        if (retourConnexion === 'recuperation')
          window.toast?.('Choisis un nouveau mot de passe dans ton profil');
        if (retourConnexion === 'refuse')
          window.toast?.('Connexion interrompue, réessaie depuis ton profil');
        retourConnexion = '';
        await synchroniser({ force: true });
        await synchroniserProgression();
      })
      .catch(() => {})
      .finally(demarrerPresence);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else setTimeout(demarrer, 0);

  return api;
})();
if (typeof window !== 'undefined') window.EMOVIE_COMPTE = EMOVIE_COMPTE;
if (typeof module !== 'undefined' && module.exports) module.exports = EMOVIE_COMPTE;

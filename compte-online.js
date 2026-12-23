'use strict';
/* eMovie : The Game — compte synchronisé (client).
   Session partagée avec salons / imposteur / moteurs :
   localStorage « emovie-online-session », même projet, même identité.
   Invité par défaut, email ou Google quand le joueur le choisit.
   Aucun texte technique côté joueur : les erreurs sont traduites ici. */
const EMOVIE_COMPTE = (() => {
  const CLE_SESSION = 'emovie-online-session';
  const CLE_FILE = 'emovie-progression-file';
  const MSG_BIENTOT = 'Synchronisation bientôt disponible';
  const MSG_RESEAU = 'Connexion impossible pour le moment, réessaie dans un instant.';
  const UNIVERS = ['football', 'anime', 'cinema'];

  const config = () => (typeof QIDUEL_ONLINE !== 'undefined' && QIDUEL_ONLINE && QIDUEL_ONLINE.supabaseUrl && QIDUEL_ONLINE.publishableKey)
    ? QIDUEL_ONLINE : null;
  const dansNavigateur = typeof document !== 'undefined' && typeof localStorage !== 'undefined';

  /* ---------- Logique pure (testable sous Node) ---------- */

  /* Session renvoyée dans le fragment d'URL après Google / récupération. */
  function parseHashSession(hash, maintenant = Date.now()) {
    const brut = String(hash || '').replace(/^#/, '');
    if (!brut) return null;
    let p;
    try { p = new URLSearchParams(brut); } catch { return null; }
    const access = p.get('access_token'), refresh = p.get('refresh_token');
    if (!access || !refresh) return null;
    const expiresIn = Number(p.get('expires_in')) || 3600;
    return {
      access_token: access,
      refresh_token: refresh,
      token_type: p.get('token_type') || 'bearer',
      expires_in: expiresIn,
      expires_at: Math.floor(maintenant / 1000) + expiresIn,
      type: p.get('type') || '',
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
    if (brut.includes('invalid login credentials')) return 'Email ou mot de passe incorrect.';
    if (brut.includes('already registered') || brut.includes('already exists') || brut.includes('user_already_exists'))
      return 'Un compte existe déjà avec cet email : connecte-toi plutôt.';
    if (brut.includes('password') && (brut.includes('at least') || brut.includes('weak') || brut.includes('too short')))
      return 'Mot de passe trop court : 6 caractères minimum.';
    if (brut.includes('invalid email') || brut.includes('unable to validate email')) return 'Adresse email invalide, vérifie-la.';
    if (brut.includes('email not confirmed')) return 'Confirme ton adresse depuis ta boîte mail, puis connecte-toi.';
    if (brut.includes('rate limit') || statut === 429) return 'Trop de tentatives, attends une minute puis réessaie.';
    if (brut.includes('introuvable') || brut.includes('not found') || brut.includes('aucun joueur'))
      return 'Aucun joueur trouvé avec ce pseudo ou cet identifiant.';
    if (brut.includes('déjà ami') || brut.includes('deja ami')) return 'Vous êtes déjà amis.';
    if (brut.includes('déjà envoyée') || brut.includes('deja envoyee') || brut.includes('demande en attente'))
      return 'Demande déjà envoyée, elle attend sa réponse.';
    if (brut.includes('bloqu')) return 'Action impossible avec ce joueur.';
    if (brut.includes('failed to fetch') || brut.includes('network') || brut.includes('load failed')) return MSG_RESEAU;
    if (statut === 401 || statut === 403) return 'Ta session a expiré, reconnecte-toi.';
    return 'Oups, ça n’a pas marché. Réessaie dans un instant.';
  }
  const indisponible = (err) => {
    const m = messageJoueur(err);
    return m === MSG_BIENTOT || m === MSG_RESEAU;
  };
  function erreurJoueur(err) {
    const e = new Error(messageJoueur(err));
    e.code = indisponible(err) ? 'indisponible' : 'refus';
    return e;
  }

  /* Normalisation défensive des lignes serveur (amis, classement…) :
     le contrat fixe les fonctions, pas chaque nom de colonne. */
  const texte = (v) => (v === null || v === undefined ? '' : String(v));
  function normaliserJoueur(ligne) {
    if (!ligne || typeof ligne !== 'object') return null;
    const pseudo = texte(ligne.pseudo || ligne.nom || ligne.display_name);
    const idPublic = texte(ligne.public_id || ligne.id_public || ligne.idPublic || ligne.code_public);
    if (!pseudo && !idPublic) return null;
    let presence = texte(ligne.presence || ligne.statut_presence || ligne.statut || ligne.etat).toLowerCase();
    if (ligne.en_ligne === true || ligne.online === true || ligne.est_en_ligne === true) presence = 'en-ligne';
    if (ligne.en_ligne === false || ligne.online === false) presence = presence || 'hors-ligne';
    return {
      pseudo: pseudo || idPublic,
      idPublic,
      userId: texte(ligne.user_id || ligne.id || ligne.de || ligne.de_user || ligne.ami_id || ligne.cible_id),
      avatar: texte(ligne.avatar),
      presence: presence || 'hors-ligne',
      enLigne: ['en-ligne', 'disponible', 'en-partie', 'occupe'].includes(presence),
      niveau: Number(ligne.niveau) || null,
      online: true,
    };
  }
  function normaliserClassement(data) {
    const lignes = Array.isArray(data) ? data
      : (data && (data.lignes || data.classement || data.joueurs)) || [];
    return lignes.map((l, i) => {
      const j = normaliserJoueur(l) || { pseudo: 'Joueur', idPublic: '', userId: '', avatar: '', presence: '', enLigne: false, niveau: null };
      return {
        ...j,
        position: Number(l.position || l.rang || l.rank) || i + 1,
        points: Number(l.points ?? l.xp ?? l.score ?? 0) || 0,
        victoires: Number(l.victoires ?? l.wins ?? 0) || 0,
        parties: Number(l.parties ?? l.games ?? 0) || 0,
      };
    }).sort((a, b) => a.position - b.position);
  }

  const api = { parseHashSession, urlB64ToUint8, evenementProgression, messageJoueur,
    normaliserJoueur, normaliserClassement, MSG_BIENTOT };
  if (!dansNavigateur) return api;

  /* ---------- État navigateur ---------- */
  let session = null;
  try { session = JSON.parse(localStorage.getItem(CLE_SESSION) || 'null'); } catch { session = null; }
  let snapshot = null;          // dernier état serveur reçu
  let infoCache = null;         // dernière identité connue
  let derniereSync = 0;
  let derniereErreur = '';
  let retourConnexion = '';     // 'google' | 'recuperation' après redirection
  let authEnCours = null;
  let syncEnCours = null;
  let battementTimer = null;

  function sauverSession() {
    try {
      if (session) localStorage.setItem(CLE_SESSION, JSON.stringify(session));
      else localStorage.removeItem(CLE_SESSION);
    } catch {}
  }

  /* Capture de la session après redirection Google / récupération,
     puis URL nettoyée : les jetons ne restent jamais dans la barre. */
  (function capturerHash() {
    const s = parseHashSession(window.location.hash);
    if (!s) return;
    retourConnexion = s.type === 'recovery' ? 'recuperation' : 'google';
    session = { ...s, user: null };
    sauverSession();
    try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch {}
  })();

  const entetes = (avecSession) => ({
    apikey: config().publishableKey,
    'Content-Type': 'application/json',
    ...(avecSession && session && session.access_token ? { Authorization: 'Bearer ' + session.access_token } : {}),
  });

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

  const sessionValide = () => !!(session && session.access_token && session.expires_at &&
    session.expires_at * 1000 > Date.now() + 60000);
  const estInvite = () => !session || !session.user || session.user.is_anonymous === true ||
    (!session.user.email && !(session.user.identities || []).length);

  async function rafraichir() {
    const data = await appelAuth('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
    session = data; sauverSession();
    return session;
  }
  async function inviterNouveau() {
    const data = await appelAuth('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ data: {} }) });
    session = data; sauverSession();
    return session;
  }

  /* Auth partagée : réutilise la session des salons, la rafraîchit,
     sinon crée un invité. Un compte lié n'est jamais écrasé en silence
     par un invité si le rafraîchissement échoue. */
  function auth() {
    if (authEnCours) return authEnCours;
    authEnCours = (async () => {
      if (!config()) throw erreurJoueur(new Error('could not find the function'));
      if (sessionValide()) return session;
      if (session && session.refresh_token) {
        try { return await rafraichir(); }
        catch (e) {
          if (!estInvite()) throw e;
          session = null; sauverSession();
        }
      }
      return inviterNouveau();
    })().finally(() => { authEnCours = null; });
    return authEnCours;
  }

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
    if (r.status === 401 && !_reessai && session && session.refresh_token) {
      try { await rafraichir(); return rpc(nom, args, true); } catch {}
    }
    if (!r.ok) {
      const e = new Error((data && (data.message || data.hint || data.details)) || '');
      e.statut = r.status;
      throw erreurJoueur(e);
    }
    return data;
  }

  /* ---------- Identité ---------- */
  function infoDepuis(user) {
    if (!user) return { email: '', is_anonymous: true, providers: [], invite: true, id: '' };
    const providers = (user.app_metadata && user.app_metadata.providers) ||
      (user.identities || []).map((i) => i.provider).filter(Boolean);
    const invite = user.is_anonymous === true || (!user.email && !providers.length);
    return { email: user.email || '', is_anonymous: invite, providers, invite, id: user.id || '' };
  }
  async function sessionInfo(options = {}) {
    await auth();
    if (options.rafraichir || !session.user) {
      try {
        const user = await appelAuth('/auth/v1/user', { method: 'GET', session: true });
        if (user && user.id) { session = { ...session, user }; sauverSession(); }
      } catch { /* on garde ce qu'on sait déjà */ }
    }
    infoCache = infoDepuis(session.user);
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
    if (user && user.id) { session = { ...session, user }; sauverSession(); }
    infoCache = infoDepuis(session.user);
    const confirmation = !!(user && (user.email_change_sent_at || user.new_email));
    synchroniser({ force: true }).catch(() => {});
    return { ok: true, confirmationRequise: confirmation, info: infoCache };
  }

  async function connexionEmail(email, motDePasse) {
    verifierEmailMotDePasse(email, motDePasse);
    const data = await appelAuth('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email: String(email).trim(), password: motDePasse }),
    });
    session = data; sauverSession();
    infoCache = infoDepuis(session.user);
    await synchroniser({ force: true }).catch(() => {});
    return { ok: true, info: infoCache };
  }

  async function inscriptionEmail(email, motDePasse) {
    verifierEmailMotDePasse(email, motDePasse);
    const data = await appelAuth('/auth/v1/signup', {
      method: 'POST',
      body: JSON.stringify({ email: String(email).trim(), password: motDePasse }),
    });
    if (data && data.access_token) {
      session = data; sauverSession();
      infoCache = infoDepuis(session.user);
      await synchroniser({ force: true }).catch(() => {});
      return { ok: true, confirmationRequise: false, info: infoCache };
    }
    return { ok: true, confirmationRequise: true, info: infoCache };
  }

  async function changerMotDePasse(motDePasse) {
    if (String(motDePasse || '').length < 6)
      throw new Error('Mot de passe trop court : 6 caractères minimum.');
    await auth();
    const user = await appelAuth('/auth/v1/user', {
      method: 'PUT', session: true, body: JSON.stringify({ password: motDePasse }),
    });
    if (user && user.id) { session = { ...session, user }; sauverSession(); }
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
    const retour = encodeURIComponent(window.location.origin + window.location.pathname);
    window.location.assign(cfg.supabaseUrl + '/auth/v1/authorize?provider=google&redirect_to=' + retour);
  }

  /* Déconnexion : on pousse ce qui peut l'être, puis retour en invité neuf. */
  async function deconnexion() {
    await synchroniserProgression().catch(() => {});
    try { await appelAuth('/auth/v1/logout', { method: 'POST', session: true, body: '{}' }); } catch {}
    session = null; snapshot = null; infoCache = null; derniereSync = 0;
    sauverSession();
    try { localStorage.removeItem(CLE_FILE); } catch {}
    await inviterNouveau();
    infoCache = infoDepuis(session.user);
    synchroniser({ force: true }).catch(() => {});
    return { ok: true, info: infoCache };
  }

  /* ---------- Synchronisation profil / amis / notifications ---------- */
  const moduleSocial = () => (typeof QIDUEL_SOCIAL !== 'undefined' ? QIDUEL_SOCIAL : window.QIDUEL_SOCIAL) || null;
  const moduleNotifs = () => (typeof QIDUEL_NOTIFS !== 'undefined' ? QIDUEL_NOTIFS : window.QIDUEL_NOTIFS) || null;
  const profilLocal = () => { const S = moduleSocial(); return (S && S.etat && S.etat().profil) || {}; };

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

  function appliquerSnapshot(data) {
    snapshot = data || {};
    derniereSync = Date.now();
    derniereErreur = '';
    const S = moduleSocial();
    if (S && S.appliquerOnline) {
      S.appliquerOnline({
        profil: snapshot.profil || null,
        amis: (snapshot.amis || []).map(normaliserJoueur).filter(Boolean),
        demandes: (snapshot.demandes || []).map(normaliserJoueur).filter(Boolean),
        demandesEnvoyees: (snapshot.demandes_envoyees || []).map(normaliserJoueur).filter(Boolean),
        compte: infoCache && !infoCache.invite ? 'synchronise' : 'invite',
      });
    }
    fusionnerNotifications(snapshot.notifications);
  }

  /* Ne lève jamais : renvoie {ok, message} pour l'affichage joueur. */
  function synchroniser(options = {}) {
    if (syncEnCours) return syncEnCours;
    if (!options.force && derniereSync && Date.now() - derniereSync < 30000)
      return Promise.resolve({ ok: true, snapshot, message: '' });
    syncEnCours = (async () => {
      try {
        await sessionInfo().catch(() => {});
        const p = profilLocal();
        const data = await rpc('emovie_compte_snapshot', {
          p_pseudo: p.pseudo || 'Invité',
          p_public_id: p.idPublic || null,
          p_avatar: p.avatar || null,
          p_presentation: p.presentation || '',
          p_visibilite: p.visibilite || 'public',
          p_invitations: p.invitations || 'tous',
          p_presence_visible: p.presenceVisible !== false,
          p_statut: p.statut || 'disponible',
        });
        appliquerSnapshot(data);
        return { ok: true, snapshot, message: '' };
      } catch (e) {
        derniereErreur = e.message || MSG_BIENTOT;
        return { ok: false, snapshot, message: derniereErreur };
      }
    })().finally(() => { syncEnCours = null; });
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
  function fileProgression() {
    try { const f = JSON.parse(localStorage.getItem(CLE_FILE) || '[]'); return Array.isArray(f) ? f : []; }
    catch { return []; }
  }
  function sauverFile(file) { try { localStorage.setItem(CLE_FILE, JSON.stringify(file.slice(-200))); } catch {} }

  let envoiProgTimer = null;
  function noterProgression(evenement) {
    const ev = evenement && evenement.type
      ? evenementProgression(evenement.type, evenement.univers, evenement.id)
      : null;
    if (!ev) return null;
    const file = fileProgression();
    if (!file.some((x) => x.id === ev.id)) { file.push(ev); sauverFile(file); }
    clearTimeout(envoiProgTimer);
    envoiProgTimer = setTimeout(() => synchroniserProgression().catch(() => {}), 1500);
    return ev;
  }

  /* Ne lève jamais : hors ligne ou pas encore disponible, la file attend. */
  async function synchroniserProgression() {
    const file = fileProgression();
    if (!file.length) return { ok: true, envoyes: 0, message: '' };
    try {
      const reponse = await rpc('emovie_progression_synchroniser', { p_evenements: file });
      const envoyes = new Set(file.map((x) => x.id));
      sauverFile(fileProgression().filter((x) => !envoyes.has(x.id)));
      if (snapshot && reponse && typeof reponse === 'object') snapshot.progression = reponse.progression || reponse;
      return { ok: true, envoyes: file.length, message: '' };
    } catch (e) {
      return { ok: false, envoyes: 0, message: e.message || MSG_BIENTOT };
    }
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
    noterProgression, fileProgression, synchroniserProgression,
    classementMondial, notificationsLire, activerPush, desactiverPush,
    etat: () => ({ info: infoCache, snapshot, derniereSync, derniereErreur, retourConnexion }),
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

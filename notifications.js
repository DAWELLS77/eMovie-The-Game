'use strict';
/* QIDUEL PROMPT 008 — notifications & activité temps réel.
   Centre réel sur l'appareil, fusionné avec les notifications du compte
   synchronisé (compte-online.js) quand il répond. Alertes hors
   application seulement si elles sont réellement disponibles. */
const QIDUEL_NOTIFS = (() => {
  /* Registre central des types : catégorie, priorité, icône, préférence. */
  const TYPES = {
    'ami-demande':        { categorie:'social',       priorite:'importante',  icone:'👋', pref:'demandes',    libelle:'Demande d’ami' },
    'ami-acceptee':       { categorie:'social',       priorite:'normale',     icone:'🤝', pref:'demandes',    libelle:'Demande acceptée' },
    'ami-nouveau':        { categorie:'social',       priorite:'normale',     icone:'👥', pref:'activites',   libelle:'Nouvel ami' },
    'ami-invitation':     { categorie:'social',       priorite:'importante',  icone:'✉️', pref:'invitations', libelle:'Invitation d’un ami' },
    'ami-mention':        { categorie:'social',       priorite:'normale',     icone:'💬', pref:'activites',   libelle:'Mention' },
    'ami-defi':           { categorie:'social',       priorite:'importante',  icone:'⚔️', pref:'defis',       libelle:'Défi reçu' },
    'salon-invitation':   { categorie:'multijoueur',  priorite:'importante',  icone:'🚪', pref:'invitations', libelle:'Invitation dans un salon' },
    'ami-partie':         { categorie:'multijoueur',  priorite:'normale',     icone:'🎮', pref:'activites',   libelle:'Un ami joue' },
    'salon-joueur-entre': { categorie:'multijoueur',  priorite:'normale',     icone:'➕', pref:'activites',   libelle:'Joueur arrivé' },
    'salon-joueur-sort':  { categorie:'multijoueur',  priorite:'normale',     icone:'➖', pref:'activites',   libelle:'Joueur parti' },
    'salon-pret':         { categorie:'multijoueur',  priorite:'importante',  icone:'✅', pref:'invitations', libelle:'Partie prête' },
    'salon-parametres':   { categorie:'multijoueur',  priorite:'informative', icone:'⚙️', pref:'activites',   libelle:'Paramètres modifiés' },
    'partie-commence':    { categorie:'multijoueur',  priorite:'importante',  icone:'▶️', pref:'invitations', libelle:'La partie commence' },
    'niveau':             { categorie:'progression',  priorite:'normale',     icone:'⬆️', pref:'recompenses', libelle:'Nouveau niveau' },
    'badge':              { categorie:'progression',  priorite:'normale',     icone:'🏅', pref:'recompenses', libelle:'Badge débloqué' },
    'recompense':         { categorie:'progression',  priorite:'normale',     icone:'🎁', pref:'recompenses', libelle:'Récompense' },
    'record':             { categorie:'progression',  priorite:'normale',     icone:'📈', pref:'recompenses', libelle:'Record personnel' },
    'serie':              { categorie:'progression',  priorite:'normale',     icone:'🔥', pref:'recompenses', libelle:'Série de victoires' },
    'defi-termine':       { categorie:'progression',  priorite:'normale',     icone:'🏁', pref:'defis',       libelle:'Défi terminé' },
    'nouveau-jeu':        { categorie:'plateforme',   priorite:'informative', icone:'✨', pref:'actualites',  libelle:'Nouveau mini-jeu' },
    'nouvelle-variante':  { categorie:'plateforme',   priorite:'informative', icone:'🔀', pref:'actualites',  libelle:'Nouvelle variante' },
    'mise-a-jour':        { categorie:'plateforme',   priorite:'informative', icone:'🔄', pref:'actualites',  libelle:'Mise à jour' },
    'evenement':          { categorie:'plateforme',   priorite:'informative', icone:'🎉', pref:'actualites',  libelle:'Événement spécial' },
    'maintenance':        { categorie:'plateforme',   priorite:'importante',  icone:'🛠️', pref:'actualites',  libelle:'Maintenance programmée' },
  };
  const CATEGORIES = { social:'Social', multijoueur:'Multijoueur', progression:'Progression', plateforme:'Plateforme' };
  const PREFS_DEFAUT = { demandes:true, invitations:true, defis:true, activites:true, recompenses:true, actualites:true,
    push:false, son:false, silencieux:false, plageDebut:'', plageFin:'' };
  const MAX_ITEMS = 120, FENETRE_DOUBLON_MS = 10 * 60 * 1000, MAX_PAR_HEURE = 30;

  function etatInitial() { return { version:1, seq:0, items:[], prefs:{ ...PREFS_DEFAUT }, journalErreurs:[] }; }
  /* Coercitions défensives pour les formes restaurées. */
  const objet = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const tableau = (v) => Array.isArray(v) ? v : [];
  const chaine = (v, max = 200) => typeof v === 'string' ? v.slice(0, max) : '';
  const nombre = (v, defaut = 0) => { const n = Number(v); return Number.isFinite(n) ? n : defaut; };
  const PRIORITES = ['importante', 'normale', 'informative'];
  const heureValide = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '';
  function reparerPrefs(brut) {
    const p = objet(brut), out = { ...PREFS_DEFAUT };
    Object.keys(PREFS_DEFAUT).forEach((k) => {
      if (k === 'plageDebut' || k === 'plageFin') out[k] = heureValide(p[k]);
      else if (typeof p[k] === 'boolean') out[k] = p[k];
    });
    return out;
  }
  function reparerAction(brut) {
    const a = objet(brut);
    if (!chaine(a.kind, 60)) return null;
    return { kind: chaine(a.kind, 60), cible: chaine(a.cible, 120) };
  }
  /* Un item restauré est coercé champ par champ : type/catégorie/priorité/
     icône repassent par le registre, dates et compteur redeviennent
     numériques, aucun champ libre ne part tel quel dans le HTML. */
  function reparerItem(brut, maintenant = Date.now()) {
    const i = objet(brut);
    if (!chaine(i.id, 120) || !chaine(i.cle, 200)) return null;
    const def = TYPES[i.type] || null;
    const creeLe = nombre(i.creeLe, NaN);
    const cree = Number.isFinite(creeLe) && creeLe > 0 ? creeLe : maintenant;
    const expire = nombre(i.expireLe, NaN);
    return { id: chaine(i.id, 120), cle: chaine(i.cle, 200),
      type: def ? i.type : chaine(i.type, 60) || 'mise-a-jour',
      categorie: def ? def.categorie
        : (CATEGORIES[i.categorie] ? i.categorie : 'plateforme'),
      priorite: PRIORITES.includes(i.priorite) ? i.priorite : (def ? def.priorite : 'normale'),
      icone: def ? def.icone : (chaine(i.icone, 8) || '🔔'),
      titre: chaine(i.titre, 90) || (def ? def.libelle : 'Notification'),
      texte: chaine(i.texte, 180), acteur: chaine(i.acteur, 60),
      jeuId: chaine(i.jeuId, 80), jeuNom: chaine(i.jeuNom, 80),
      action: reparerAction(i.action), creeLe: cree, lu: i.lu === true,
      compteur: Math.max(1, Math.min(999, Math.floor(nombre(i.compteur, 1)))),
      expireLe: Number.isFinite(expire) && expire > 0 ? expire : cree + 30 * 86400000 };
  }
  function reparerEtat(brut) {
    const e = objet(brut), base = etatInitial(), vus = new Set(), items = [];
    tableau(e.items).forEach((i) => { const r = reparerItem(i);
      if (r && !vus.has(r.id)) { vus.add(r.id); items.push(r); } });
    items.sort((a, b) => b.creeLe - a.creeLe);
    return { ...base, ...e, version: 1,
      seq: Math.max(0, Math.floor(nombre(e.seq))),
      items: items.slice(0, MAX_ITEMS), prefs: reparerPrefs(e.prefs),
      journalErreurs: tableau(e.journalErreurs)
        .filter((j) => j && typeof j === 'object')
        .map((j) => ({ date: nombre(j.date), message: chaine(j.message, 200) })).slice(0, 20) };
  }
  function restaurer(json) {
    try { const e = JSON.parse(json);
      return (e && typeof e === 'object' && !Array.isArray(e)) ? reparerEtat(e) : etatInitial();
    } catch { return etatInitial(); }
  }
  function dansPlageSilencieuse(prefsBrut, date = new Date()) {
    const prefs = objet(prefsBrut);
    const debut = heureValide(prefs.plageDebut), fin = heureValide(prefs.plageFin);
    const quand = date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date();
    if (!debut || !fin) return false;
    const m = quand.getHours() * 60 + quand.getMinutes();
    const [dh, dm] = debut.split(':').map(Number), [fh, fm] = fin.split(':').map(Number);
    const d = dh * 60 + dm, f = fh * 60 + fm;
    return d <= f ? (m >= d && m < f) : (m >= d || m < f);
  }
  function alerteAutorisee(etat, date = new Date()) {
    const prefs = objet(objet(etat).prefs);
    return !prefs.silencieux && !dansPlageSilencieuse(prefs, date);
  }
  /* Émission depuis un événement fiable. Anti-doublons par clé (regroupe
     en compteur), anti-abus par plafond horaire, préférences respectées,
     expiration par défaut 30 jours (invitations : 1 jour). */
  function emettre(etat, evBrut, maintenantBrut = Date.now()) {
    try {
      if (!etat || typeof etat !== 'object') return { ok:false, raison:'état absent' };
      etat.items = tableau(etat.items); etat.prefs = reparerPrefs(etat.prefs);
      etat.journalErreurs = tableau(etat.journalErreurs);
      etat.seq = Math.max(0, Math.floor(nombre(etat.seq)));
      const ev = objet(evBrut);
      const maintenant = Number.isFinite(Number(maintenantBrut)) && Number(maintenantBrut) > 0
        ? Number(maintenantBrut) : Date.now();
      const def = TYPES[ev.type];
      if (!def) return { ok:false, raison:'type inconnu' };
      if (etat.prefs[def.pref] === false) return { ok:false, raison:'catégorie désactivée' };
      const cle = chaine(ev.cle, 200) || (ev.type + '|' + chaine(ev.acteur, 60) + '|'
        + chaine(ev.jeuId, 80) + '|' + chaine(ev.titre, 90));
      const existante = etat.items.find((i) => i && i.cle === cle
        && maintenant - nombre(i.creeLe) < FENETRE_DOUBLON_MS
        && maintenant - nombre(i.creeLe) >= 0);
      if (existante) { existante.compteur = Math.min(999, Math.max(1, Math.floor(nombre(existante.compteur, 1))) + 1);
        existante.creeLe = maintenant; existante.lu = false;
        return { ok:true, regroupee:true, item:existante }; }
      const recentes = etat.items.filter((i) => i
        && maintenant - nombre(i.creeLe) < 3600000 && maintenant - nombre(i.creeLe) >= 0).length;
      if (recentes >= MAX_PAR_HEURE && def.priorite !== 'importante') return { ok:false, raison:'plafond anti-abus' };
      const expireMs = Math.max(60000, Math.min(90 * 86400000,
        nombre(ev.expireMs, def.priorite === 'importante' ? 86400000 : 30 * 86400000)));
      const item = { id:'notif-' + (++etat.seq) + '-' + maintenant.toString(36), cle, type:ev.type,
        categorie:def.categorie,
        priorite:PRIORITES.includes(ev.priorite) ? ev.priorite : def.priorite, icone:def.icone,
        titre:(chaine(ev.titre, 90) || def.libelle), texte:chaine(ev.texte, 180),
        acteur:chaine(ev.acteur, 60), jeuId:chaine(ev.jeuId, 80), jeuNom:chaine(ev.jeuNom, 80),
        action:reparerAction(ev.action), creeLe:maintenant, lu:false, compteur:1,
        expireLe:maintenant + expireMs };
      etat.items.unshift(item);
      etat.items = etat.items.slice(0, MAX_ITEMS);
      return { ok:true, item, alerter:alerteAutorisee(etat, new Date(maintenant)) };
    } catch (err) { try { etat.journalErreurs = tableau(etat.journalErreurs);
        etat.journalErreurs.unshift({ date:Date.now(), message:String(err && err.message || err).slice(0, 200) });
        etat.journalErreurs = etat.journalErreurs.slice(0, 20); } catch {}
      return { ok:false, raison:'erreur interne' }; }
  }
  function purgerExpirees(etat, maintenantBrut = Date.now()) {
    if (!etat || typeof etat !== 'object') return 0;
    const maintenant = Number.isFinite(Number(maintenantBrut)) ? Number(maintenantBrut) : Date.now();
    etat.items = tableau(etat.items).map((i) => reparerItem(i, maintenant)).filter(Boolean);
    const avant = etat.items.length;
    etat.items = etat.items.filter((i) => i.expireLe > maintenant);
    return avant - etat.items.length;
  }
  const itemsDe = (etat) => tableau(objet(etat).items).filter((i) => i && typeof i === 'object');
  const nonLues = (etat) => itemsDe(etat).filter((i) => !i.lu).length;
  function marquerLu(etat, id) { const i = itemsDe(etat).find((x) => x.id === id);
    if (!i) return false; i.lu = true; return true; }
  function toutMarquerLu(etat) { const items = itemsDe(etat);
    items.forEach((i) => { i.lu = true; }); return items.length; }
  function supprimer(etat, id) { if (!etat || typeof etat !== 'object') return false;
    const n = tableau(etat.items).length;
    etat.items = tableau(etat.items).filter((i) => !i || i.id !== id);
    return n !== etat.items.length; }
  function filtrer(etat, categorie) {
    const tri = itemsDe(etat).map((i) => reparerItem(i)).filter(Boolean)
      .sort((a, b) => b.creeLe - a.creeLe);
    return categorie ? tri.filter((i) => i.categorie === categorie) : tri;
  }
  /* Action contextuelle : jamais exécutée si l'état réel ne la permet plus. */
  function actionValide(item, contexte = {}) {
    if (!item || !item.action) return { ok:false, raison:'aucune action' };
    const ctx = objet(contexte);
    const maintenant = Number.isFinite(Number(ctx.maintenant)) ? Number(ctx.maintenant) : Date.now();
    if (nombre(item.expireLe, Infinity) <= maintenant) return { ok:false, raison:'notification expirée' };
    const a = reparerAction(item.action);
    if (!a) return { ok:false, raison:'aucune action' };
    if (a.kind === 'rejoindre-salon' && ctx.salonFerme) return { ok:false, raison:'salon fermé' };
    if (a.kind === 'repondre-ami' && ctx.demandeResolue) return { ok:false, raison:'demande déjà traitée' };
    if (a.kind === 'decouvrir-jeu' && ctx.jeuInconnu) return { ok:false, raison:'jeu introuvable' };
    return { ok:true, kind:a.kind, cible:a.cible };
  }
  /* Reprise après déconnexion : fusion idempotente d'un lot distant. */
  function fusionner(etat, lot = []) {
    if (!etat || typeof etat !== 'object') return 0;
    etat.items = itemsDe(etat).map((i) => reparerItem(i)).filter(Boolean);
    let ajoutees = 0;
    for (const brut of tableau(lot)) {
      const i = reparerItem(brut);
      if (i && TYPES[i.type] && !etat.items.some((x) => x.id === i.id || x.cle === i.cle)) {
        etat.items.push(i); ajoutees++; } }
    etat.items.sort((a, b) => b.creeLe - a.creeLe);
    etat.items = etat.items.slice(0, MAX_ITEMS);
    return ajoutees;
  }
  const api = { TYPES, CATEGORIES, PREFS_DEFAUT, etatInitial, emettre, purgerExpirees, nonLues,
    marquerLu, toutMarquerLu, supprimer, filtrer, actionValide, fusionner, dansPlageSilencieuse, alerteAutorisee,
    reparerEtat, restaurer, reparerItem };
  if (typeof document === 'undefined') return api;

  /* ---------- UI navigateur ---------- */
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const CLE = 'qiduel-notifs-v1';
  let brut = null; try { brut = localStorage.getItem(CLE); } catch {}
  let etat = restaurer(brut || 'null');
  try { const lu = JSON.parse(brut || 'null');
    if (brut && (!lu || typeof lu !== 'object' || Array.isArray(lu) || !Array.isArray(lu.items)))
      localStorage.setItem(CLE + ':quarantaine', brut);
  } catch { try { if (brut) localStorage.setItem(CLE + ':quarantaine', brut); } catch {} }
  purgerExpirees(etat);
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch {}
    rendreBadge(); }
  function rendreBadge() {
    const b = document.querySelector('[data-ouvrir="feuille-notifs"]'); if (!b) return;
    const n = nonLues(etat);
    b.innerHTML = '🔔' + (n ? '<span class="notif-compteur" aria-label="' + n + ' non lues">' + (n > 9 ? '9+' : n) + '</span>' : '');
    b.setAttribute('aria-label', 'Notifications' + (n ? ', ' + n + ' non lues' : ''));
  }
  function sonDiscret() {
    if (!etat.prefs.son || !alerteAutorisee(etat)) return;
    try { const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.04; o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.12); } catch {}
  }
  /* Point d'entrée temps réel dans l'app : badge + toast discret si
     importante, jamais de rechargement, jamais d'alerte en silencieux. */
  function recevoir(ev) {
    const r = emettre(etat, ev);
    if (!r.ok) return r;
    sauver();
    if (r.alerter && r.item.priorite === 'importante' && !r.regroupee) { window.toast?.(r.item.icone + ' ' + r.item.titre); sonDiscret(); }
    const feuille = $('#feuille-notifs');
    if (feuille && feuille.classList.contains('ouvert')) rendreCentre();
    return r;
  }
  document.addEventListener('qiduel-notification', (e) => recevoir(e.detail || {}));
  window.addEventListener('storage', (e) => { /* autre onglet = temps réel local */
    if (e.key !== 'qiduel-notifs-v1' || !e.newValue) return;
    try { const distant = JSON.parse(e.newValue);
      if (distant && fusionner(etat, distant.items)) { sauver(); rendreBadge(); } } catch {}
  });

  let filtreActif = '';
  function quand(ts) {
    const d = new Date(nombre(ts, NaN));
    if (!Number.isFinite(d.getTime())) return 'date inconnue';
    const auj = new Date();
    const memeJour = d.toDateString() === auj.toDateString();
    return (memeJour ? '' : d.toLocaleDateString('fr-FR') + ' · ') +
      d.toLocaleTimeString('fr-FR', { hour:'2-digit', minute:'2-digit' });
  }
  const LIB_ACTION = { 'rejoindre-salon':'Rejoindre la partie', 'repondre-ami':'Voir la demande',
    'repondre-defi':'Voir le défi', 'voir-badge':'Consulter le badge', 'decouvrir-jeu':'Découvrir le jeu',
    'ouvrir-profil':'Ouvrir le profil', 'ouvrir-local':'Ouvrir le mode local' };
  function rendreCentre() {
    const f = $('#feuille-notifs'); if (!f) return;
    purgerExpirees(etat);
    const items = filtrer(etat, filtreActif);
    f.classList.add('feuille-large');
    f.innerHTML = '<h2 id="t-notifs">🔔 Notifications' + (nonLues(etat) ? ' · ' + nonLues(etat) + ' non lue(s)' : '') + '</h2>' +
      '<div class="chips">' + [['','Toutes'], ...Object.entries(CATEGORIES)].map(([id, nom]) =>
        '<button type="button" class="chip' + (filtreActif === id ? ' chip-actif' : '') + '" data-notif-filtre="' + id + '">' + nom + '</button>').join('') + '</div>' +
      (items.length ? '<div class="notif-liste">' + items.slice(0, 40).map((i) =>
        '<article class="notif-item' + (i.lu ? '' : ' non-lu') + ' prio-' + esc(i.priorite) + '">' +
        '<span class="notif-icone" aria-hidden="true">' + i.icone + '</span><div class="notif-corps">' +
        '<b>' + esc(i.titre) + (i.compteur > 1 ? ' ×' + Math.min(999, Math.max(1, Math.floor(nombre(i.compteur, 1)))) : '') + '</b>' +
        (i.texte ? '<p>' + esc(i.texte) + '</p>' : '') +
        '<small>' + esc(CATEGORIES[i.categorie] || 'Plateforme') + ' · ' + quand(i.creeLe) +
        (i.acteur ? ' · ' + esc(i.acteur) : '') + (i.jeuNom ? ' · ' + esc(i.jeuNom) : '') + '</small>' +
        '<div class="notif-actions">' +
        (i.action && LIB_ACTION[i.action.kind] ? '<button type="button" data-notif-action="' + esc(i.id) + '">' + LIB_ACTION[i.action.kind] + '</button>' : '') +
        (i.lu ? '' : '<button type="button" data-notif-lu="' + esc(i.id) + '">Marquer lu</button>') +
        '<button type="button" data-notif-suppr="' + i.id + '" aria-label="Supprimer">Supprimer</button></div>' +
        '</div></article>').join('') + '</div>'
        : '<p class="notif-vide">🌙 Rien pour l’instant. Tes invitations, badges et nouveautés arriveront ici, sans te harceler.</p>') +
      '<button class="fermer" type="button" id="notif-tout-lu">Tout marquer comme lu</button>' +
      '<p class="salon-note">' + (window.EMOVIE_COMPTE?.etat().snapshot
        ? 'Tes notifications te suivent sur tes appareils grâce à ton compte synchronisé.'
        : 'Notifications sur cet appareil pour l’instant. La synchronisation entre appareils arrive bientôt.') + '</p>' +
      '<button class="fermer" type="button" data-fermer-notifs>Fermer</button>';
    f.querySelectorAll('[data-notif-filtre]').forEach((b) => b.onclick = () => { filtreActif = b.dataset.notifFiltre; rendreCentre(); });
    const idsServeur = (items) => items.filter((i) => String(i.cle).startsWith('serveur|')).map((i) => String(i.cle).slice(8));
    f.querySelectorAll('[data-notif-lu]').forEach((b) => b.onclick = () => {
      const item = etat.items.find((i) => i.id === b.dataset.notifLu);
      marquerLu(etat, b.dataset.notifLu); sauver(); rendreCentre();
      if (item) window.EMOVIE_COMPTE?.notificationsLire(idsServeur([item]));
    });
    f.querySelectorAll('[data-notif-suppr]').forEach((b) => b.onclick = () => { supprimer(etat, b.dataset.notifSuppr); sauver(); rendreCentre(); });
    f.querySelectorAll('[data-notif-action]').forEach((b) => b.onclick = () => executerAction(b.dataset.notifAction));
    f.querySelector('#notif-tout-lu').onclick = () => {
      const ids = idsServeur(etat.items.filter((i) => !i.lu));
      toutMarquerLu(etat); sauver(); rendreCentre();
      if (ids.length) window.EMOVIE_COMPTE?.notificationsLire(ids);
    };
    f.querySelector('[data-fermer-notifs]').onclick = () => { f.classList.remove('ouvert'); $('#fond')?.classList.remove('ouvert'); };
  }
  function executerAction(id) {
    const item = etat.items.find((i) => i.id === id);
    const v = actionValide(item);
    if (!v.ok) { window.toast?.(v.raison); return; }
    marquerLu(etat, id); sauver();
    $('#feuille-notifs')?.classList.remove('ouvert'); $('#fond')?.classList.remove('ouvert');
    if (v.kind === 'decouvrir-jeu') {
      const cible = [...document.querySelectorAll('[data-jeu]')]
        .find((el) => el.dataset.jeu === v.cible);
      cible?.click();
    }
    else if (v.kind === 'voir-badge' || v.kind === 'repondre-ami' || v.kind === 'ouvrir-profil') window.QIDUEL_SOCIAL?.ouvrirProfil();
    else if (v.kind === 'ouvrir-local' || v.kind === 'rejoindre-salon' || v.kind === 'repondre-defi') window.ouvrirFeuille?.('feuille-local');
  }
  document.querySelector('[data-ouvrir="feuille-notifs"]')?.addEventListener('click', () => {
    rendreCentre();
    window.EMOVIE_COMPTE?.synchroniser().then((r) => {
      const f = $('#feuille-notifs');
      if (r && r.ok && f && f.classList.contains('ouvert')) rendreCentre();
    }).catch(() => {});
  });

  /* Paramètres notifications + push : permission demandée seulement ici,
     après explication, jamais à la première ouverture. */
  function rendreReglages() {
    const zone = $('#feuille-reglages'); if (!zone || $('#notif-reglages')) return;
    const bloc = document.createElement('div'); bloc.id = 'notif-reglages';
    const cases = [['demandes','Demandes d’amis'],['invitations','Invitations de parties'],['defis','Défis'],
      ['activites','Activités des amis'],['recompenses','Récompenses'],['actualites','Actualités de la plateforme'],
      ['son','Notifications sonores'],['silencieux','Mode silencieux']];
    bloc.innerHTML = '<h3>🔔 Notifications</h3>' + cases.map(([id, nom]) =>
      '<div class="reglage"><div><b>' + nom + '</b></div><input type="checkbox" data-notif-pref="' + id + '"' +
      (etat.prefs[id] ? ' checked' : '') + '></div>').join('') +
      '<div class="reglage"><div><b>Plage silencieuse</b><span>Optionnel, ex. 22:00 → 08:00.</span></div>' +
      '<span><input type="time" id="notif-plage-debut" value="' + esc(etat.prefs.plageDebut) + '"> ' +
      '<input type="time" id="notif-plage-fin" value="' + esc(etat.prefs.plageFin) + '"></span></div>' +
      '<p class="salon-note">Alertes hors application : reçois une invitation d’ami même quand eMovie est fermé. ' +
      'Rien n’est envoyé sans ton accord, la permission ne sera demandée que si tu appuies ci-dessous.</p>' +
      '<button class="fermer" type="button" id="notif-push">' +
      (etat.prefs.push ? 'Désactiver les alertes hors application' : 'Activer les alertes hors application') + '</button>';
    zone.insertBefore(bloc, zone.querySelector('[data-fermer]'));
    bloc.querySelectorAll('[data-notif-pref]').forEach((c) => c.onchange = () => {
      etat.prefs[c.dataset.notifPref] = c.checked; sauver();
      window.toast?.(c.checked ? 'Notifications activées' : 'Notifications coupées pour cette catégorie');
    });
    const majPlage = () => { etat.prefs.plageDebut = $('#notif-plage-debut').value; etat.prefs.plageFin = $('#notif-plage-fin').value; sauver(); };
    bloc.querySelector('#notif-plage-debut').onchange = majPlage;
    bloc.querySelector('#notif-plage-fin').onchange = majPlage;
    bloc.querySelector('#notif-push').onclick = async (e) => {
      const b = e.currentTarget; if (b.disabled) return; b.disabled = true;
      try {
        const C = window.EMOVIE_COMPTE;
        if (!C) { window.toast?.('Les alertes hors application arrivent bientôt.'); return; }
        const r = etat.prefs.push ? await C.desactiverPush() : await C.activerPush();
        if (r.ok) etat.prefs.push = !etat.prefs.push;
        sauver();
        b.textContent = etat.prefs.push ? 'Désactiver les alertes hors application' : 'Activer les alertes hors application';
        window.toast?.(r.message);
      } finally { b.disabled = false; }
    };
  }
  document.querySelector('[data-ouvrir="feuille-reglages"]')?.addEventListener('click', rendreReglages);

  /* Nouveautés plateforme réelles du catalogue, une seule fois par jeu. */
  if (window.QIDUEL_CATALOGUE) {
    QIDUEL_CATALOGUE.JEUX.filter((j) => QIDUEL_CATALOGUE.estLancable(j)).forEach((j) =>
      emettre(etat, { type:'nouveau-jeu', cle:'nouveau-jeu|' + j.id, titre:'Nouveau mini-jeu : ' + j.nom,
        texte:j.descriptionCourte, jeuId:j.id, jeuNom:j.nom,
        action:{ kind:'decouvrir-jeu', cible:j.id } }));
  }
  sauver(); rendreBadge();
  api.recevoir = recevoir; api.ouvrirCentre = () => { rendreCentre(); window.ouvrirFeuille?.('feuille-notifs'); };
  api.etat = () => etat;
  return api;
})();
if (typeof window !== 'undefined') window.QIDUEL_NOTIFS = QIDUEL_NOTIFS;
if (typeof module !== 'undefined' && module.exports) module.exports = QIDUEL_NOTIFS;

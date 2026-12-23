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
  function dansPlageSilencieuse(prefs, date = new Date()) {
    if (!prefs.plageDebut || !prefs.plageFin) return false;
    const m = date.getHours() * 60 + date.getMinutes();
    const [dh, dm] = prefs.plageDebut.split(':').map(Number), [fh, fm] = prefs.plageFin.split(':').map(Number);
    const d = dh * 60 + dm, f = fh * 60 + fm;
    return d <= f ? (m >= d && m < f) : (m >= d || m < f);
  }
  function alerteAutorisee(etat, date = new Date()) {
    return !etat.prefs.silencieux && !dansPlageSilencieuse(etat.prefs, date);
  }
  /* Émission depuis un événement fiable. Anti-doublons par clé (regroupe
     en compteur), anti-abus par plafond horaire, préférences respectées,
     expiration par défaut 30 jours (invitations : 1 jour). */
  function emettre(etat, ev, maintenant = Date.now()) {
    try {
      const def = TYPES[ev.type];
      if (!def) return { ok:false, raison:'type inconnu' };
      if (etat.prefs[def.pref] === false) return { ok:false, raison:'catégorie désactivée' };
      const cle = ev.cle || (ev.type + '|' + (ev.acteur || '') + '|' + (ev.jeuId || '') + '|' + (ev.titre || ''));
      const existante = etat.items.find((i) => i.cle === cle && maintenant - i.creeLe < FENETRE_DOUBLON_MS);
      if (existante) { existante.compteur = (existante.compteur || 1) + 1; existante.creeLe = maintenant; existante.lu = false;
        return { ok:true, regroupee:true, item:existante }; }
      const recentes = etat.items.filter((i) => maintenant - i.creeLe < 3600000).length;
      if (recentes >= MAX_PAR_HEURE && def.priorite !== 'importante') return { ok:false, raison:'plafond anti-abus' };
      const item = { id:'notif-' + (++etat.seq) + '-' + maintenant.toString(36), cle, type:ev.type,
        categorie:def.categorie, priorite:ev.priorite || def.priorite, icone:def.icone,
        titre:String(ev.titre || def.libelle).slice(0, 90), texte:String(ev.texte || '').slice(0, 180),
        acteur:ev.acteur || '', jeuId:ev.jeuId || '', jeuNom:ev.jeuNom || '',
        action:ev.action || null, creeLe:maintenant, lu:false, compteur:1,
        expireLe:maintenant + (ev.expireMs || (def.priorite === 'importante' ? 86400000 : 30 * 86400000)) };
      etat.items.unshift(item);
      etat.items = etat.items.slice(0, MAX_ITEMS);
      return { ok:true, item, alerter:alerteAutorisee(etat, new Date(maintenant)) };
    } catch (err) { etat.journalErreurs.unshift({ date:maintenant, message:String(err && err.message || err) });
      etat.journalErreurs = etat.journalErreurs.slice(0, 20); return { ok:false, raison:'erreur interne' }; }
  }
  function purgerExpirees(etat, maintenant = Date.now()) {
    const avant = etat.items.length;
    etat.items = etat.items.filter((i) => i.expireLe > maintenant);
    return avant - etat.items.length;
  }
  const nonLues = (etat) => etat.items.filter((i) => !i.lu).length;
  function marquerLu(etat, id) { const i = etat.items.find((x) => x.id === id); if (!i) return false; i.lu = true; return true; }
  function toutMarquerLu(etat) { etat.items.forEach((i) => { i.lu = true; }); return etat.items.length; }
  function supprimer(etat, id) { const n = etat.items.length; etat.items = etat.items.filter((i) => i.id !== id); return n !== etat.items.length; }
  function filtrer(etat, categorie) {
    const tri = [...etat.items].sort((a, b) => b.creeLe - a.creeLe);
    return categorie ? tri.filter((i) => i.categorie === categorie) : tri;
  }
  /* Action contextuelle : jamais exécutée si l'état réel ne la permet plus. */
  function actionValide(item, contexte = {}) {
    if (!item || !item.action) return { ok:false, raison:'aucune action' };
    if (item.expireLe <= (contexte.maintenant || Date.now())) return { ok:false, raison:'notification expirée' };
    const a = item.action;
    if (a.kind === 'rejoindre-salon' && contexte.salonFerme) return { ok:false, raison:'salon fermé' };
    if (a.kind === 'repondre-ami' && contexte.demandeResolue) return { ok:false, raison:'demande déjà traitée' };
    if (a.kind === 'decouvrir-jeu' && contexte.jeuInconnu) return { ok:false, raison:'jeu introuvable' };
    return { ok:true, kind:a.kind, cible:a.cible || '' };
  }
  /* Reprise après déconnexion : fusion idempotente d'un lot distant. */
  function fusionner(etat, lot = []) {
    let ajoutees = 0;
    for (const i of lot) { if (i && i.id && TYPES[i.type] && !etat.items.some((x) => x.id === i.id || x.cle === i.cle)) { etat.items.push(i); ajoutees++; } }
    etat.items.sort((a, b) => b.creeLe - a.creeLe); etat.items = etat.items.slice(0, MAX_ITEMS);
    return ajoutees;
  }
  const api = { TYPES, CATEGORIES, PREFS_DEFAUT, etatInitial, emettre, purgerExpirees, nonLues,
    marquerLu, toutMarquerLu, supprimer, filtrer, actionValide, fusionner, dansPlageSilencieuse, alerteAutorisee };
  if (typeof document === 'undefined') return api;

  /* ---------- UI navigateur ---------- */
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  let etat; try { etat = JSON.parse(localStorage.getItem('qiduel-notifs-v1') || 'null'); } catch { etat = null; }
  if (!etat || !Array.isArray(etat.items)) etat = etatInitial();
  etat.prefs = { ...PREFS_DEFAUT, ...(etat.prefs || {}) };
  purgerExpirees(etat);
  function sauver() { localStorage.setItem('qiduel-notifs-v1', JSON.stringify(etat)); rendreBadge(); }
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
    try { const distant = JSON.parse(e.newValue); if (fusionner(etat, distant.items)) { sauver(); rendreBadge(); } } catch {}
  });

  let filtreActif = '';
  function quand(ts) {
    const d = new Date(ts), auj = new Date();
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
        '<article class="notif-item' + (i.lu ? '' : ' non-lu') + ' prio-' + i.priorite + '">' +
        '<span class="notif-icone" aria-hidden="true">' + i.icone + '</span><div class="notif-corps">' +
        '<b>' + esc(i.titre) + (i.compteur > 1 ? ' ×' + i.compteur : '') + '</b>' +
        (i.texte ? '<p>' + esc(i.texte) + '</p>' : '') +
        '<small>' + esc(CATEGORIES[i.categorie]) + ' · ' + quand(i.creeLe) +
        (i.acteur ? ' · ' + esc(i.acteur) : '') + (i.jeuNom ? ' · ' + esc(i.jeuNom) : '') + '</small>' +
        '<div class="notif-actions">' +
        (i.action && LIB_ACTION[i.action.kind] ? '<button type="button" data-notif-action="' + i.id + '">' + LIB_ACTION[i.action.kind] + '</button>' : '') +
        (i.lu ? '' : '<button type="button" data-notif-lu="' + i.id + '">Marquer lu</button>') +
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
    if (v.kind === 'decouvrir-jeu') document.querySelector('[data-jeu="' + v.cible + '"]')?.click();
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

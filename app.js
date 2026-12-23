'use strict';
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

/* Plein écran exact : verrouille le zoom, désactivable dans Réglages. */
const metaViewport = document.querySelector('meta[name="viewport"]');
const VP_VERROUILLE = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
const VP_LIBRE = 'width=device-width, initial-scale=1, viewport-fit=cover';
function appliquerReglages() {
  const plein = localStorage.getItem('qiduel-plein-ecran') !== 'non';
  const animReduites = localStorage.getItem('qiduel-anim-reduites') === 'oui';
  metaViewport.setAttribute('content', plein ? VP_VERROUILLE : VP_LIBRE);
  document.body.classList.toggle('anim-reduites', animReduites);
  const c1 = $('#reg-plein-ecran'); if (c1) c1.checked = plein;
  const c2 = $('#reg-anim'); if (c2) c2.checked = animReduites;
}
appliquerReglages();

/* Feuilles */
let feuilleOuverte = null;
function ouvrirFeuille(id) {
  fermerFeuille();
  feuilleOuverte = document.getElementById(id);
  if (!feuilleOuverte) return;
  feuilleOuverte.classList.add('ouvert');
  $('#fond').classList.add('ouvert');
  const cible = feuilleOuverte.querySelector('input,button');
  if (cible) cible.focus({ preventScroll: true });
}
function fermerFeuille() {
  $$('.feuille.ouvert').forEach((f) => f.classList.remove('ouvert'));
  $('#fond').classList.remove('ouvert');
  feuilleOuverte = null;
}
$('#fond').addEventListener('click', fermerFeuille);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerFeuille(); });
$$('[data-ouvrir]').forEach((b) => b.addEventListener('click', () => ouvrirFeuille(b.dataset.ouvrir)));
$$('[data-fermer]').forEach((b) => b.addEventListener('click', fermerFeuille));

/* Toast */
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('visible'), 3200);
}

/* Réglages */
$('#reg-plein-ecran').addEventListener('change', (e) => {
  localStorage.setItem('qiduel-plein-ecran', e.target.checked ? 'oui' : 'non');
  appliquerReglages();
  toast(e.target.checked ? 'Plein écran exact activé' : 'Zoom libre activé');
});
$('#reg-anim').addEventListener('change', (e) => {
  localStorage.setItem('qiduel-anim-reduites', e.target.checked ? 'oui' : 'non');
  appliquerReglages();
});

/* Code de salle : honnête, le online arrive à l'étape salons. */
$('#form-code').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = $('#code').value.trim().toUpperCase();
  if (code.length < 4) { toast('Entre le code de salle de ton ami'); return; }
  ouvrirFeuille('feuille-rejoindre');
});

/* Mode local : squelette réel des joueurs, sauvegardé sur l'appareil. */
const COULEURS = ['#FF5A5F', '#22D3EE', '#A3E635', '#F472B6', '#FBBF24', '#22C55E'];
let joueurs = [];
try { joueurs = JSON.parse(localStorage.getItem('qiduel-joueurs-locaux') || '[]'); } catch { joueurs = []; }
function rendreJoueurs() {
  const ul = $('#liste-joueurs');
  ul.innerHTML = '';
  joueurs.forEach((nom, i) => {
    const li = document.createElement('li');
    const p = document.createElement('span');
    p.className = 'pastille-joueur';
    p.style.background = COULEURS[i % COULEURS.length];
    p.textContent = nom.slice(0, 1).toUpperCase();
    const t = document.createElement('span');
    t.textContent = nom;
    const x = document.createElement('button');
    x.type = 'button'; x.textContent = 'Retirer';
    x.setAttribute('aria-label', 'Retirer ' + nom);
    x.addEventListener('click', () => { joueurs.splice(i, 1); sauverJoueurs(); });
    li.append(p, t, x);
    ul.appendChild(li);
  });
  $('#compteur-joueurs').textContent = joueurs.length + ' joueur' + (joueurs.length > 1 ? 's' : '') + ' · 2 à 12 pour jouer';
}
function sauverJoueurs() {
  localStorage.setItem('qiduel-joueurs-locaux', JSON.stringify(joueurs));
  rendreJoueurs();
}
$('#form-joueur').addEventListener('submit', (e) => {
  e.preventDefault();
  const champ = $('#nom-joueur');
  const nom = champ.value.trim().slice(0, 20);
  if (!nom) return;
  if (joueurs.length >= 12) { toast('Maximum 12 joueurs en local'); return; }
  if (joueurs.some((j) => j.toLowerCase() === nom.toLowerCase())) { toast('Ce pseudo est déjà pris'); return; }
  joueurs.push(nom);
  window.QIDUEL_NOTIFS?.recevoir({type:'salon-joueur-entre',cle:'local-entre|'+nom.toLowerCase()+'|'+joueurs.length,titre:nom+' rejoint le salon local',acteur:nom,action:{kind:'ouvrir-local'}});
  champ.value = '';
  sauverJoueurs();
});
rendreJoueurs();

/* Navigation basse : sections à venir, dites honnêtement. */
$$('nav.bas a[data-section]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  if (a.dataset.section === 'accueil') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (a.dataset.section === 'univers') { document.getElementById('t-univers').scrollIntoView({ behavior: 'smooth' }); return; }
  if (a.dataset.section === 'Classements') { if (window.QIDUEL_COMP) QIDUEL_COMP.ouvrirCompetitif(); return; }
  if (a.dataset.section === 'Profil') { if (window.QIDUEL_SOCIAL) QIDUEL_SOCIAL.ouvrirProfil(); return; }
  if (a.dataset.section === 'Plus') { ouvrirFeuille('feuille-plus'); return; }
  toast(a.dataset.section);
}));

window.ouvrirFeuille = ouvrirFeuille; window.toast = toast;
/* PWA */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

/* Catalogue PROMPT 004 : registre central, exploration, recherche tolérante. */
const CAT = QIDUEL_CATALOGUE;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LIB_MODES = { online: 'En ligne', local: 'Local', equipes: 'Équipes', individuel: 'Individuel' };
const LIB_VAR = { classique:'Classique', chronometre:'Chronométré', elimination:'Élimination', inverse:'Inversé', difficile:'Difficile', expert:'Expert', equipes:'Équipes', individuel:'Individuel', imposteur:'Imposteur', 'sans-indices':'Sans indices', survie:'Survie', 'classement-aveugle':'Classement à l’aveugle' };
function badgeStatut(j) {
  const cls = { disponible:'b-dispo', nouveau:'b-nouveau', bientot:'b-bientot', developpement:'b-dev', indisponible:'b-off' }[j.statut];
  return '<span class="badge ' + cls + '">' + esc(CAT.STATUTS[j.statut].libelle.toUpperCase()) + '</span>';
}
function carteJeu(j) {
  const lancable = CAT.estLancable(j);
  return '<article class="jeu' + (lancable ? '' : ' indispo') + '" data-jeu="' + j.id + '" tabindex="0" role="button" aria-label="Fiche de ' + esc(j.nom) + '">' +
    '<div class="jeu-top"><div class="jeu-visuel" aria-hidden="true">' + esc(j.icone) + '</div><div><h3>' + esc(j.nom) + '</h3><p class="desc">' + esc(j.descriptionCourte) + '</p></div></div>' +
    '<div class="badges">' + badgeStatut(j) + '<span class="badge b-univ">' + esc(CAT.UNIVERS[j.univers].nom) + '</span><span class="badge b-univ">' + esc(j.categorie) + '</span></div>' +
    '<p class="meta"><span>👥 ' + j.joueursMin + '–' + j.joueursMax + ' joueurs</span><span>⏱ ' + j.dureeMin + ' min</span><span>' + j.modes.map((m) => LIB_MODES[m]).join(' · ') + '</span><span>Difficulté ' + '●'.repeat(j.difficulte) + '○'.repeat(3 - j.difficulte) + '</span></p>' +
     '<button class="jouer" type="button" data-lancer="' + j.id + '" ' + (lancable ? '' : 'disabled') + '>' + (lancable ? 'Jouer' : esc(CAT.STATUTS[j.statut].libelle)) + '</button></article>';
}
const TITRES_SECTIONS = { populaires:'🔥 Jeux populaires', recents:'✨ Récemment ajoutés', recommandes:'💡 Recommandés pour débuter', rapides:'⚡ Jeux rapides', competitifs:'🥊 Jeux compétitifs', equipe:'👥 Jeux en équipe', decouvrir:'🧭 À découvrir' };
function rendreExploration() {
  const sec = CAT.sections();
  $('#note-catalogue').textContent = 'Les anciens jeux restent ici. Chaque fiche indique le jeu proche dans le catalogue principal.';
  $('#exploration').innerHTML = Object.keys(TITRES_SECTIONS).map((k) =>
    '<h3 class="expl-titre">' + TITRES_SECTIONS[k] + '</h3><div class="jeux">' + sec[k].slice(0, 3).map(carteJeu).join('') + '</div>').join('');
}
/* Anciens jeux : variante proche du catalogue principal, sans doublon
   sur l'accueil. « Proche » = même famille de jeu, pas une copie. */
const VARIANTES_PROCHES = {
  'meilleur-trio':'F091','meilleur-five':'F091','joueur-mystere-foot':'F001',
  'quiz-foot-express':'F006','carriere-ou-bluff':'F036','mercato-fou':'F092',
  'stats-duel':'F019','club-ou-pays':'F002','parcours-legende':'F031',
  'compo-parfaite':'F091',
  'qui-suis-je-anime':'A001','limposteur-anime':'A096','pouvoir-ou-bluff':'A005',
  'combat-imaginaire':'A093','top-pouvoirs':'A048','quiz-anime-express':'A006',
  'organisation-secrete':'A007','memoire-shonen':'A086','culture-manga':'A015',
  'plus-fort-que':'A017',
  'replique-culte':'C084','affiche-floue':'C067','personnage-mystere-cine':'C005',
  'acteur-ou-role':'C007','scene-culte':'C078','quiz-cine-express':'C006',
  'top-films':'C046','memoire-repliques':'C081','imposteur-cine':'C096',
  'mieux-note-que':'C049',
  'foot-qui-est-ce':'F001','foot-carriere-mystere':'F036','foot-joueur-intrus':'F026',
  'foot-club-mystere':'F002','foot-devine-transfert':'F022','foot-stats-mysteres':'F019',
  'foot-timeline':'F031','foot-vrai-ou-faux':'F011','foot-undercover':'F098',
  'foot-imposteur':'F096','foot-joueur-fantome':'F099','foot-qui-ment':'F011',
  'foot-detective':'F001','foot-faux-expert':'F011','foot-blind-ranking':'F086',
  'foot-top5-secret':'F049','foot-classement-impossible':'F086',
  'foot-plus-ou-moins':'F019','foot-valeur-cachee':'F024',
  'foot-classement-collectif':'F086','foot-draft-xi':'F091','foot-encheres':'F092',
  'foot-ultimate-xi':'F091','foot-mercato':'F092','foot-construis-equipe':'F093',
  'foot-survivant-choix':'F026','foot-memory':'F081','foot-10-secondes':'F006',
  'foot-chaine-joueurs':'F056','foot-dernier-survivant':'F051',
  'foot-mot-interdit':'F100','foot-association-rapide':'F076',
  'foot-duel-joueurs':'F019','foot-face-stats':'F019','foot-bataille-clubs':'F019',
  'foot-meilleur-connaisseur':'F006','foot-defi-miroir':'F056',
  'foot-roi-terrain':'F091','foot-qui-est-meilleur':'F019','foot-xi-reve':'F095',
  'foot-debat':'F091','foot-sous-cote':'F091','foot-tribunal':'F096'
};
function ouvrirDetail(id) {
  const j = CAT.JEUX.find((x) => x.id === id); if (!j) return;
  $('#detail-jeu').innerHTML = '<h2 id="t-jeu">' + esc(j.icone) + ' ' + esc(j.nom) + '</h2>' +
    '<div class="badges">' + badgeStatut(j) + '<span class="badge b-univ">' + esc(CAT.UNIVERS[j.univers].nom) + '</span><span class="badge b-univ">' + esc(j.categorie) + '</span></div>' +
    '<p style="margin-top:12px">' + esc(j.descriptionDetaillee) + '</p>' +
    '<div class="detail-meta">' +
    '<div><b>Joueurs</b>' + j.joueursMin + ' à ' + j.joueursMax + '</div><div><b>Durée moyenne</b>' + j.dureeMin + ' min</div>' +
    '<div><b>Difficulté</b>' + '●'.repeat(j.difficulte) + '○'.repeat(3 - j.difficulte) + '</div><div><b>Popularité</b>' + j.popularite + '/100 · ' + j.partiesJouees + ' parties</div>' +
    '<div><b>Modes</b>' + j.modes.map((m) => LIB_MODES[m]).join(', ') + '</div><div><b>Ajouté le</b>' + esc(j.dateAjout) + '</div></div>' +
    '<b>Variantes</b><div class="chips">' + j.variantes.map((v) => '<span class="chip">' + esc(LIB_VAR[v] || v) + '</span>').join('') + '</div>' +
    '<b>Règles</b><p>' + esc(j.regles) + '</p><b>Tutoriel</b><p>' + esc(j.tutoriel) + '</p>' +
    (j.numeroFoot ? '<b>Nature</b><p>' + esc(j.nature) + '</p><b>Victoire</b><p>' + esc(j.victoire) + '</p><b>Points</b><p>' + esc(j.points) + '</p>' +
      '<b>Revanche</b><p>' + esc(j.revanche) + '</p><b>Personnalisation</b><p>' + esc(j.personnalisation) + '</p>' +
      '<b>Compatibilités</b><p>Local : ' + esc(j.compatibilites.local) + '<br>Online : ' + esc(j.compatibilites.online) +
      '<br>Rôles secrets : ' + (j.compatibilites.rolesSecrets ? 'oui' : 'non') + ' · Infos privées : ' + (j.compatibilites.infosPrivees ? 'oui' : 'non') +
      ' · Équipes : ' + (j.compatibilites.equipes ? 'oui' : 'non') + '<br>Tours : ' + esc(j.compatibilites.tours) +
      '<br>Synchronisation : ' + esc(j.compatibilites.synchronisation) + '<br>Déconnexion : ' + esc(j.compatibilites.deconnexion) + '</p>' : '') +
     '<button class="jouer" type="button" data-lancer="' + j.id + '" style="width:100%" ' + (CAT.estLancable(j) ? '' : 'disabled') + '>' + (CAT.estLancable(j) ? 'Jouer' : esc(CAT.STATUTS[j.statut].libelle) + ' — pas encore lançable') + '</button>' +
     (VARIANTES_PROCHES[j.id]
       ? '<button class="jouer" type="button" data-variante="' + VARIANTES_PROCHES[j.id] + '" style="width:100%;margin-top:10px">Voir le jeu proche dans le catalogue</button>'
       : '') + '<p></p>';
  ouvrirFeuille('feuille-jeu');
}
document.addEventListener('click', (e) => {
  const l = e.target.closest('[data-lancer]:not([disabled])');
  if (l) { e.stopPropagation(); if (window.QIDUEL_LANCER) window.QIDUEL_LANCER(l.dataset.lancer); return; }
  const c = e.target.closest('[data-jeu]'); if (c) ouvrirDetail(c.dataset.jeu);
  const v = e.target.closest('[data-variante]');
  if (v) { fermerFeuille(); if (window.EMOVIE_OUVRIR_VARIANTE) window.EMOVIE_OUVRIR_VARIANTE(v.dataset.variante); return; }
  const u = e.target.closest('[data-univers]');
  if (u && window.EMOVIE_OUVRIR_UNIVERS) { window.EMOVIE_OUVRIR_UNIVERS(u.dataset.univers); return; }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const c = e.target.closest && e.target.closest('[data-jeu],[data-univers]');
  if (c) c.click();
});
/* Recherche + filtres, débouncée, résultats plafonnés. */
const selUnivers = $('#f-univers'), selCategorie = $('#f-categorie');
Object.entries(CAT.UNIVERS).forEach(([id, u]) => selUnivers.insertAdjacentHTML('beforeend', '<option value="' + id + '">' + esc(u.nom) + '</option>'));
function majCategories() {
  const u = selUnivers.value;
  const cats = u ? CAT.UNIVERS[u].categories : [...new Set(Object.values(CAT.UNIVERS).flatMap((x) => x.categories))];
  selCategorie.innerHTML = '<option value="">Toutes</option>' + cats.map((c) => '<option>' + esc(c) + '</option>').join('');
}
function lancerRecherche() {
  const f = { univers: selUnivers.value, categorie: selCategorie.value, joueurs: Number($('#f-joueurs').value) || 0,
    difficulte: $('#f-difficulte').value, dureeMax: $('#f-duree').value, mode: $('#f-mode').value,
    nouveautes: $('#f-nouveautes').checked, disponibles: $('#f-disponibles').checked };
  const { resultats, suggestions } = CAT.rechercher($('#rech').value, f);
  $('#rech-compte').textContent = resultats.length + ' jeu' + (resultats.length > 1 ? 'x' : '') + ' trouvé' + (resultats.length > 1 ? 's' : '') +
    (resultats.length > 24 ? ' · 24 affichés, affine ta recherche' : '');
  $('#rech-resultats').innerHTML = resultats.slice(0, 24).map(carteJeu).join('');
  $('#rech-suggestions').innerHTML = suggestions.length
    ? '<p>Aucun résultat exact. Tu cherchais peut-être :</p>' + suggestions.map((j) => '<button class="suggestion" type="button" data-jeu="' + j.id + '">' + esc(j.nom) + '</button>').join('') : '';
}
let rechTimer = null;
const rechDebounce = () => { clearTimeout(rechTimer); rechTimer = setTimeout(lancerRecherche, 160); };
$('#rech').addEventListener('input', rechDebounce);
['f-joueurs','f-difficulte','f-duree','f-mode','f-nouveautes','f-disponibles'].forEach((id) => $('#' + id).addEventListener('change', lancerRecherche));
selUnivers.addEventListener('change', () => { majCategories(); lancerRecherche(); });
selCategorie.addEventListener('change', lancerRecherche);
majCategories(); lancerRecherche(); rendreExploration();

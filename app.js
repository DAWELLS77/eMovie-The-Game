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
  champ.value = '';
  sauverJoueurs();
});
rendreJoueurs();

/* Navigation basse : sections à venir, dites honnêtement. */
$$('nav.bas a[data-section]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  if (a.dataset.section === 'accueil') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (a.dataset.section === 'univers') { document.getElementById('t-univers').scrollIntoView({ behavior: 'smooth' }); return; }
  toast(a.dataset.section + ' : arrive dans une prochaine étape');
}));

/* PWA */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

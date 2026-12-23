/* eMovie v25 : intégration data anime/cinéma + accueil joueur.
   Statuts au seuil, questions/images des packs, licences, parties A/C
   complètes, accueil 3 univers sans texte code/étape, navigation Plus,
   mapping des 73 anciens jeux, poids et précache. */
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('./app/football.js');
require('./app/defis-foot.js');
const C = require('./app/catalogue300.js');
const A = require('./app/data-anime.js');
const Ci = require('./app/data-cinema.js');
let n = 0;
const ok = (c, m) => { n++; if (!c) throw new Error(m); };
const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

/* --- statuts : 282 locales, 251 online, 0 branchement, 18 masquées --- */
ok(C.FICHES.filter((f) => f.statut === 'local').length === 282, '282 locales');
ok(C.FICHES.filter((f) => f.statutOnline === 'online').length === 251, '251 online');
ok(C.FICHES.filter((f) => f.statutOnline === 'branchement').length === 0, '0 branchement après lot v38');
ok(C.FICHES.filter((f) => f.statut === 'masquee').length === 18, '18 masquées');
const DEMASQUEES_A = ['A001','A002','A006','A009','A010','A012','A015',
  'A016','A017','A021','A023','A046'];
const DEMASQUEES_C = Array.from({ length: 15 }, (_, i) => 'C' + String(i + 1).padStart(3, '0'));
for (const code of [...DEMASQUEES_A, ...DEMASQUEES_C]) {
  const f = C.PAR_CODE[code];
  ok(f.statut === 'local' && f.statutOnline === 'online' && C.peutSalonOnline(f),
    code + ' locale et online prouvée (banque 2716)');
  ok(f.raisonOnline.includes('Online prouvé'), code + ' raison online prouvé');
  ok(C.DATA_AC[code] >= C.SEUIL_QUESTIONS, code + ' au seuil ' + C.DATA_AC[code]);
}
for (const code of ['A035','A039','A044','A045',
  'C071','C072','C073','C074','C075','F071','F072','F073','F075'])
  ok(C.PAR_CODE[code].statut === 'masquee' && C.PAR_CODE[code].raison.length > 20,
    code + ' masquée avec raison');
ok(C.badgeOnline(C.PAR_CODE.A001).includes('En ligne'), 'badge A jouable en ligne');
ok(C.provenanceAC('A001').includes('FAIR_USE_REVIEW') &&
   C.provenanceAC('A001').includes('commercial: false'), 'provenance anime licence');
ok(C.provenanceAC('C001').includes('CC0') && C.provenanceAC('C001').includes('TMDB non utilisé'),
  'provenance cinéma CC0/TMDB');

/* --- packs : comptes, questions, images, crédits --- */
ok(A.comptes.anime === 148 && A.comptes.personnages === 260, 'anime 148/260');
ok(A.comptes.images === 193 && Object.keys(A.images).length === 193, 'anime 193 images pack');
ok(A.comptes.questions === 2714, 'anime 2714 questions pack');
ok(A.meta.licence === 'FAIR_USE_REVIEW' && A.meta.commercial === false &&
   A.meta.usage === 'INTERNAL_DEV_ONLY', 'anime licence interne non commerciale');
ok(Ci.comptes.films === 206 && Ci.comptes.acteurs === 91 &&
   Ci.comptes.realisateurs === 57 && Ci.comptes.series === 99, 'cinéma 206/91/57/99');
ok(Ci.comptes.images === 125 && Object.keys(Ci.images).length === 125, 'cinéma 125 images pack');
ok(Ci.comptes.questions === 2274, 'cinéma 2274 questions pack');
for (const [pack, codes] of [[A, DEMASQUEES_A], [Ci, DEMASQUEES_C]]) {
  for (const code of codes) {
    ok(pack.questions[code].length === C.DATA_AC[code],
      code + ' pack = registre (' + C.DATA_AC[code] + ')');
    for (const q of pack.questions[code]) {
      ok(q.question && q.reponse != null, code + ' question complète');
      if (q.choix) ok(q.choix.includes(q.reponse) || ['vrai','faux'].includes(q.reponse),
        code + ' choix contient la réponse');
      if (q.image) ok(pack.images[q.image] && pack.credits[q.image],
        code + ' image + crédit présents');
    }
  }
  for (const [chemin, uri] of Object.entries(pack.images)) {
    ok(uri.startsWith('data:image/webp;base64,'), chemin + ' webp data URI');
    ok(pack.credits[chemin] && pack.credits[chemin].licence, chemin + ' licence');
  }
}
ok(Object.values(A.credits).some((c) => c.licence === 'FAIR_USE_REVIEW' && c.commercial === false) && Object.values(A.credits).some((c) => c.commercial === true),
  'crédits anime Kitsu interne + images v38 libres');
ok(Object.values(Ci.credits).every((c) => c.statut === 'LIBRE_VERIFIE' && c.commercial === true),
  'crédits cinéma tous libres vérifiés commerciaux');
ok(Object.values(Ci.credits).some((c) => c.attributionRequise && c.auteur),
  'attribution cinéma portée par image');

/* --- parties A/C complètes sur les moteurs existants --- */
for (const code of [...DEMASQUEES_A, ...DEMASQUEES_C]) {
  const p = C.creerPartie({ code, manches: 5, mode: 'solo', joueurs: ['Test'],
    chronoSec: 0, seed: 'v25-' + code });
  ok(p.etat.questions.length === 5, code + ' 5 manches');
  ok(new Set(p.etat.questions.map((q) => q.entiteId + q.question)).size === 5,
    code + ' sans répétition');
  while (p.actuel()) {
    const a = p.actuel();
    const r = p.repondre(a.participant.id, a._exempleValide ?? a._reponse);
    ok(r.ok && r.correct && r.points > 0, code + ' bonne réponse notée');
    ok(r.source && r.source.nom && r.source.date, code + ' source datée en révélation');
  }
  const res = p.resultat();
  ok(res.univers === C.PAR_CODE[code].univers, code + ' univers du résultat');
  ok(p.revanche('v25-rev-' + code).actuel().manche === 1, code + ' revanche');
}
/* Lot v34 : 30 variantes démasquées, parties complètes, aucun son */
const LOT_V34 = ['A065','A066','A067','A068','A076','A077','C031','C032','C033',
  'C034','C036','C037','C038','C040','C041','C042','C044','C062','C065','C066',
  'C068','C076','C077','C079','C080','C096','C097','C098','C099','C100'];
for (const code of LOT_V34) {
  const f = C.PAR_CODE[code];
  ok(f.statut === 'local', code + ' locale lot v34');
  ok(C.DATA_AC[code] >= 20, code + ' au seuil ' + C.DATA_AC[code]);
  if (['M14','M20'].includes(f.moteur))
    ok(f.statutOnline === 'masquee' && !C.peutSalonOnline(f), code + ' local seulement honnête');
  else
    ok(f.statutOnline === 'online' && C.peutSalonOnline(f), code + ' online prouvé v35');
  const p = C.creerPartie({ code, manches: 3, mode: 'solo',
    joueurs: f.moteur === 'M20' ? ['A','B','C','D'] : ['Test'],
    chronoSec: 0, seed: 'v34-' + code });
  ok(p.etat.questions.length === 3, code + ' 3 manches');
  while (p.actuel()) {
    const a = p.actuel();
    if (f.moteur === 'M14')
      ok(a.image && a.image.src && a.image.transform, code + ' image transformée ' + a.image.transform);
    const r = p.repondre(a.participant.id, a._exempleValide ?? a._reponse);
    ok(r.ok && (f.moteur === 'M20' || (r.correct && r.points > 0)), code + ' bonne réponse notée');
  }
}
ok(C.FICHES.filter((f) => f.moteur === 'M15' && f.statut === 'local')
    .map((f) => f.code).join() === 'F074',
  'M15 : seul F074 local domaine public, autres sons masqués sans droits');
/* Alias M01 anime + autocomplétion A/C */
ok(C.suggererNoms('A001', 'eren').length >= 0, 'autocomplétion anime sans crash');
{
  const p = C.creerPartie({ code: 'A002', manches: 3, mode: 'solo', joueurs: ['T'], seed: 'alias' });
  const a = p.actuel();
  const alias = (a._question.valides || []).find((v) => v !== a._reponse);
  if (alias) ok(p.repondre('p0', alias).correct, 'alias anime accepté : ' + alias);
}
/* Image révélée après réponse, jamais exigée avant */
{
  let vues = 0;
  for (let i = 0; i < 20 && !vues; i++) {
    const p = C.creerPartie({ code: 'C001', manches: 3, mode: 'solo', joueurs: ['T'], seed: 'img' + i });
    while (p.actuel()) {
      const a = p.actuel();
      const r = p.repondre(a.participant.id, a._reponse);
      if (r.imageRevelation) {
        vues++;
        ok(r.imageRevelation.src.startsWith('data:image/webp'), 'image révélation webp');
        ok(r.imageRevelation.licence, 'licence image révélation');
      }
    }
  }
  ok(vues > 0, 'au moins une image cinéma révélée');
}

/* --- accueil joueur : 3 univers visuels, aucun texte code/étape --- */
const index = lire('./app/index.html');
const accueil = index.slice(index.indexOf('<div class="wrap">'), index.indexOf('<nav class="bas"'));
for (const titre of ['Le stade', 'L\'arène shōnen', 'La salle obscure'])
  ok(accueil.includes(titre), 'univers ' + titre);
ok((accueil.match(/data-univers=/g) || []).length === 3, '3 cartes univers cliquables');
ok((accueil.match(/class="univ-img"/g) || []).length === 3, '3 images univers');
ok((accueil.match(/data:image\/webp;base64,/g) || []).length === 3, 'images univers embarquées');
for (const interdit of ['étape', 'Catalogue 300', 'F001', 'A001', 'C001', 'M01',
  'Bibliothèque football', '43 mini-jeux', 'Explorer les jeux', 'v24', 'v25'])
  ok(!accueil.includes(interdit), 'accueil sans « ' + interdit + ' »');
const compteurs = require('./app/compteurs-catalogue.js');
ok(JSON.stringify(compteurs) === JSON.stringify(C.compteursUnivers()),
  'registre compteurs synchronisé au catalogue');
ok(compteurs.football.local === 96 && compteurs.anime.local === 91 &&
   compteurs.cinema.local === 95, 'compteurs locaux 96/91/95');
ok(compteurs.football.online === 85 && compteurs.anime.online === 81 &&
   compteurs.cinema.online === 85, 'compteurs online 85/81/85');
for (const u of ['football', 'anime', 'cinema']) {
  ok(accueil.includes('data-compteur-local="' + u + '"'), 'compteur local dynamique ' + u);
  ok(accueil.includes('data-compteur-online="' + u + '"'), 'compteur online dynamique ' + u);
}
ok(accueil.includes('📱 Local') && accueil.includes('🌐 En ligne'),
  'pastilles local/en ligne accueil');
ok(!accueil.includes('63 jeux jouables') && !accueil.includes('12 jeux jouables') &&
   !accueil.includes('15 jeux jouables'), 'anciens compteurs absents');
ok(index.includes('compteurs-catalogue.js'), 'registre compteurs chargé accueil');
ok(index.includes('EMOVIE_OUVRIR_UNIVERS') && index.includes("statut: 'local'"),
  'entrée unique catalogue filtré par univers');
ok(!index.includes('hero-logo'), 'plus de logo géant en double dans le hero');

/* --- Plus : aucune fonctionnalité supprimée --- */
const plus = index.slice(index.indexOf('id="feuille-plus"'), index.indexOf('id="feuille-explorer"'));
for (const id of ['btn-biblio-foot','btn-defis-foot','btn-visuels-foot','btn-jeux-foot',
  'btn-competitions','btn-cartes','btn-missions','btn-carriere'])
  ok(plus.includes('id="' + id + '"'), 'Plus contient ' + id);
ok(plus.includes('Explorer les anciens jeux') && plus.includes('Rechercher un jeu'),
  'Plus contient explorer + recherche');
ok(index.includes('id="exploration"') && index.includes('id="note-catalogue"'),
  'exploration anciens jeux conservée');
const app = lire('./app/app.js');
ok(app.includes("ouvrirFeuille('feuille-plus')"), 'nav Plus ouvre la feuille Plus');
/* Mapping 73 anciens jeux -> variante proche existante */
const bloc = app.slice(app.indexOf('VARIANTES_PROCHES'), app.indexOf('function ouvrirDetail'));
const mapping = [...bloc.matchAll(/'([a-z0-9-]+)':'([FAC]\d{3})'/g)];
ok(mapping.length === 73, '73 anciens jeux mappés, vu ' + mapping.length);
for (const [, id, code] of mapping)
  ok(C.PAR_CODE[code], id + ' -> ' + code + ' existe au catalogue');
ok(app.includes('data-variante'), 'fiche ancien jeu -> variante proche');

/* --- CSS mobile 360x800 : pleine largeur, pas de débordement structurel --- */
const css = lire('./app/styles.css');
for (const regle of ['.actions .btn,.btn-tous-jeux{width:100%}',
  '.plus-liste .btn{width:100%', '.univ{display:flex', '.univ-img{width:92px',
  '@media(max-width:380px)', '.c300-carte .btn{width:100%',
  'overflow-x:hidden', 'box-sizing:border-box'])
  ok(css.includes(regle), 'CSS ' + regle);

/* --- poids, chargement à la demande, précache --- */
const sw = lire('./app/sw.js');
ok(sw.includes("qiduel-v38"), 'cache v38');
ok(sw.includes('compteurs-catalogue.js'), 'compteurs précachés');
ok(!sw.includes('data-anime.js') && !sw.includes('data-cinema.js'),
  'packs A/C hors précache, chargés à la demande');
ok(!index.includes('data-anime.js') && !index.includes('data-cinema.js'),
  'packs A/C hors démarrage');
const catalogue = lire('./app/catalogue300.js');
ok(catalogue.includes("'data-foot-extra.js'") && catalogue.includes('chargerDataAC'),
  'chargement pack à la fiche');
ok(catalogue.includes('htmlProvenanceAC') && catalogue.includes('c300-image-fiche'),
  'provenance/licence + image en fiche');
const poids = (p) => statSync(new URL(p, import.meta.url)).size;
ok(poids('./app/data-anime.js') < 3000000, 'pack anime à la demande < 3 Mo : ' + poids('./app/data-anime.js'));
ok(poids('./app/data-cinema.js') < 3600000, 'pack cinéma à la demande < 3,6 Mo : ' + poids('./app/data-cinema.js'));
ok(poids('./app/index.html') < 40000, 'index < 40 Ko : ' + poids('./app/index.html'));

console.log(n + ' assertions OK — data A/C au seuil, parties, accueil 3 univers, Plus, mapping 73, poids');

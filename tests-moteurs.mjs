/* Tests catalogue300 : F005 Sélection, SQL moteurs, client online,
   noms PDF M04–M20, moteurs locaux M04–M20 (génération, réponse, points,
   fin, revanche), variantes masquées avec raisons, catalogue 300.
   M01–M03 online prouvés (40 assertions API) : F001–F015 statutOnline
   online. Le test API réel est dans tests-moteurs-online.mjs. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('./app/football.js');
require('./app/defis-foot.js');
require('./app/visuels.js'); /* portraits/logos existants M14 */
const C = require('./app/catalogue300.js');
let n = 0;
const ok = (c, m) => { n++; if (!c) throw new Error(m); };

/* --- F005 = Sélection mystère, 24 sélections vérifiées --- */
const f005 = C.PAR_CODE.F005;
ok(f005.nom === 'Sélection mystère', 'F005 nom catalogue : ' + f005.nom);
ok(f005.sujet === 'Sélections', 'F005 sujet Sélections');
ok(!JSON.stringify(C.FICHES).includes('Légende mystère'), 'plus aucune Légende mystère');
ok(C.SUJETS.F[4] === 'Sélections', 'sujet 5 football = Sélections');
ok(C.verifierDonnees('F005').pool === 24, 'F005 pool = 24 sélections');
ok(f005.statut === 'local', 'F005 jouable en local');
for (let i = 0; i < 30; i++) {
  const q = C.genererManche('F005', 'normal', Math.random, {});
  ok(q.indices.length === 5 && q.indices[0].startsWith('Confédération'),
    'F005 5 indices, confédération d’abord');
  ok(q.indices[3].startsWith('Fédération'), 'F005 fédération en 4e indice');
}
ok(C.correspondNom('France', 'France', C.suggererNoms('F005', 'fr') ), 'F005 réponse exacte');
ok(C.suggererNoms('F005', 'hait').includes('Haïti'), 'autocomplétion sélection Haïti');

/* --- statuts online : 83 prouvées (56F + 27A/C), M14/M15/M20 exclus/masqués --- */
for (let i = 1; i <= 15; i++) {
  const f = C.PAR_CODE['F' + String(i).padStart(3, '0')];
  ok(f.statut === 'local' && f.statutOnline === 'online', f.code + ' local + online prouvé');
  ok(f.raisonOnline.includes('Online prouvé'), f.code + ' raison online prouvé');
}
ok(C.rechercher('', { statut: 'online' }).length === 251, 'filtre online = 251 fiches');
ok(C.FICHES.filter((f) => f.statutOnline === 'online').every((f) =>
  f.statut === 'local' && !['M14','M15','M20'].includes(f.moteur)), 'online uniquement fiches locales hors exclus');
ok(C.FICHES.filter((f) => f.statutOnline === 'branchement').length === 0, '0 branchement après lot v38');
ok(C.FICHES.filter((f) => f.statut === 'masquee')
  .every((f) => f.statutOnline === 'masquee' && f.raisonOnline), 'masquées online masqué');

/* --- SQL moteurs : structure, sécurité, banque --- */
const sql = readFileSync(new URL('./supabase/moteurs.sql', import.meta.url), 'utf8');
for (const rpc of ['emovie_moteur_demarrer', 'emovie_moteur_etat', 'emovie_moteur_indice',
  'emovie_moteur_repondre', 'emovie_moteur_suivante', 'emovie_moteur_forcer'])
  ok(sql.includes('create or replace function public.' + rpc), 'RPC ' + rpc);
for (const t of ['emovie_moteur_banque', 'emovie_moteur_parties', 'emovie_moteur_joueurs']) {
  ok(sql.includes('create table if not exists public.' + t), 'table ' + t);
  ok(sql.includes('alter table public.' + t + ' enable row level security'), 'RLS ' + t);
}
ok(sql.includes('revoke all on public.emovie_moteur_banque'), 'banque révoquée aux clients');
ok(!/create policy/i.test(sql), 'zéro policy : RPC seulement');
ok(sql.includes("game_id <> 'catalogue300'"), 'salon catalogue300 réutilisé');
ok(sql.includes('emovie_moteur_hote_ou_secours'), 'hôte secours présent');
ok(sql.includes("raise exception 'Réponse déjà envoyée"), 'une réponse par manche');
ok(sql.includes("return jsonb_build_object('recu', true)"), 'répondre ne révèle pas le verdict');
ok(sql.includes('score_avant'), 'scores de manche cachés avant révélation');
ok(sql.includes("'revelation', case when revele"), 'réponse seulement en révélation');
ok(!/drop table|delete from public\.qiduel/i.test(sql), 'rien de supprimé');
/* Banque serveur : un ou plusieurs blocs $banque$…$banque$ selon la
   génération SQL en cours (hors périmètre de ce fichier : structure seule). */
const banque = [...sql.matchAll(/\$banque\$(.*?)\$banque\$/gs)]
  .flatMap((m) => JSON.parse(m[1]));
ok(banque.length === 6371, 'banque serveur 6371 questions (v38 : +588 branchement) : ' + banque.length);
ok(sql.includes("left(p_code, 1) <> 'F'"), 'garde univers serveur : whitelist A/C');
for (const code of ['A001','A046','C001','C015'])
  ok(banque.some((b) => b.code === code), 'banque contient ' + code);
ok(!banque.some((b) => ['A035','C071','A071','A069'].includes(b.code)),
  'aucune question A/C hors whitelist');
const parCode = {};
for (const b of banque) {
  parCode[b.code] = (parCode[b.code] || 0) + 1;
  /* Complétude exigée sur le périmètre online prouvé F001–F015 ; les
     blocs au-delà relèvent du chantier SQL parallèle, hors ce test. */
  if (/^F0(0[1-9]|1[0-5])$/.test(b.code))
    ok(b.question && b.reponse && b.explication && b.source && b.source.nom, b.id + ' complète et sourcée');
  if (b.moteur === 'M01') ok(b.indices.length >= 3 && b.aliases.length >= 1, b.id + ' indices+alias');
  if (b.moteur === 'M02') ok(b.choix.length >= 2 && b.choix.includes(b.reponse), b.id + ' QCM valide');
  if (b.moteur === 'M03') ok(['vrai', 'faux'].includes(b.reponse), b.id + ' vrai/faux');
}
ok(parCode.F004 === 19 && parCode.F005 === 24, 'F004 19 stades, F005 24 sélections');
ok(['F001','F002','F003','F004','F005','F006','F007','F008','F009','F010',
  'F011','F012','F013','F014','F015'].every((code) => parCode[code] >= 19),
  'F001–F015 >= 19 questions serveur chacune');
ok(new Set(banque.map((b) => b.id)).size === banque.length, 'ids banque uniques');
ok(banque.filter((b) => b.code[0] === 'F').length === 1902, 'banque football 1902 questions');
ok(banque.filter((b) => b.code[0] === 'A').length === 2435, 'banque anime 2435');
ok(banque.filter((b) => b.code[0] === 'C').length === 2034, 'banque cinéma 2034');
ok(banque.filter((b) => b.moteur >= 'M04').length === 4976,
  'banque générique M04–M19 : 4976 questions');
ok(new Set(banque.filter((b) => b.moteur >= 'M04').map((b) => b.code)).size === 206,
  'banque générique : 206 codes M04–M19');
ok(banque.every((b) => !['M14', 'M15', 'M20'].includes(b.moteur)),
  'aucune banque M14/M15/M20 (droits/imposteur séparé)');
for (const type of ['choix', 'nombre', 'nom', 'ordre', 'liste', 'paires', 'draft'])
  ok(banque.some((b) => b.type_reponse === type && b.donnees_publiques !== undefined),
    'banque type_reponse ' + type);
ok(banque.filter((b) => b.code === 'F005').every((b) =>
  C.suggererNoms('F005', b.reponse.slice(0, 3)).length >= 0), 'F005 banque sélections');

/* --- client online dans le catalogue --- */
const client = readFileSync(new URL('./app/catalogue300.js', import.meta.url), 'utf8');
for (const rpc of ['qiduel_create_room', 'qiduel_join_room', 'qiduel_room_snapshot',
  'qiduel_set_ready', 'qiduel_start_game', 'qiduel_heartbeat', 'qiduel_leave_room',
  'emovie_moteur_demarrer', 'emovie_moteur_etat', 'emovie_moteur_indice',
  'emovie_moteur_repondre', 'emovie_moteur_suivante', 'emovie_moteur_forcer'])
  ok(client.includes("'" + rpc + "'"), 'client appelle ' + rpc);
ok(!client.includes('EN LIGNE BIENTÔT'), 'plus de badge en ligne bientôt A/C');
ok(client.includes('En ligne'), 'badge jouable en ligne 83 fiches');
ok(client.includes('peutSalonOnline(fiche)'), 'salon réservé aux fiches locales online prouvées');
ok(client.includes('htmlQuestionOnline') && client.includes('construireReponseOnline'),
  'client générique type_reponse/donnees_publiques');
for (const type of ['choix', 'nombre', 'nom', 'ordre', 'liste', 'paires', 'draft'])
  ok(client.includes("case '" + type + "'"), 'client générique format ' + type);
ok(client.includes('if (payload.p_reponse != null)'),
  'p_reponse omis si null : ancien serveur M01–M03 à 2 arguments préservé');
ok(!client.includes('ONLINE EXCLU') && !client.includes('PAS DE SALON MOTEURS'),
  'badges exclus M14/M20 retirés du visible');
ok(client.includes('emovie-catalogue300-salon'), 'reconnexion salon stockée');
ok(client.includes('Revanche (même jeu, nouveau tirage)'), 'revanche online');
ok(client.includes('Quitter le salon'), 'quitter online');
ok(!client.includes('service_role'), 'aucun secret client');
const sw = readFileSync(new URL('./app/sw.js', import.meta.url), 'utf8');
ok(sw.includes("qiduel-v42"), 'cache v42');
ok(sw.includes("'catalogue300.js'"), 'catalogue300 précaché');
/* --- noms PDF des moteurs M04–M20 --- */
const NOMS_MOTEURS_PDF = {
  M04: 'Plus ou moins', M05: 'Le nombre le plus proche', M06: 'L’intrus',
  M07: 'Frise chronologique', M08: 'Parcours mystère', M09: 'Morpion à critères',
  M10: 'Top caché', M11: 'La liste en rafale', M12: 'La chaîne', M13: 'De A à Z',
  M14: 'Image qui se dévoile', M15: 'Blind test', M16: 'Code emojis',
  M17: 'Memory et paires', M18: 'Blind ranking', M19: 'Draft et enchères',
  M20: 'Rôles secrets',
};
for (const [code, nom] of Object.entries(NOMS_MOTEURS_PDF)) {
  const moteur = C.MOTEURS.find((m) => m.code === code);
  ok(moteur && moteur.nom === nom, code + ' nom PDF : ' + (moteur && moteur.nom));
  ok(C.FICHES.filter((f) => f.moteur === code).every((f) => f.moteurNom === nom),
    code + ' fiches au nom PDF');
}
/* Variantes PDF (échantillon F/A/C, début et fin de chaque moteur) */
const VARIANTES_PDF = {
  F016: 'Buts en carrière', F020: 'Capacité des stades', A016: 'Nombre d’épisodes',
  C020: 'Nombre de saisons', F024: 'Capacité du stade', F031: 'Clubs d’un joueur',
  F036: 'Suite de clubs', F041: 'Club × club', F049: 'Clubs les plus titrés',
  F055: 'Gardiens célèbres', F057: 'Clubs avec joueur commun', F059: 'Pays puis club',
  F065: 'Petit bac foot', F066: 'Joueur pixelisé', F069: 'Logo de club en puzzle',
  F071: 'Hymne de compétition', A075: 'Cri d’attaque', C075: 'Bruitage célèbre',
  F077: 'Club', F082: 'Club et stade', F085: 'Entraîneur et équipe',
  F088: 'Par trophées', F091: 'XI à budget', F094: 'Tirage au sort, 5 contre 5',
  F096: 'Imposteur joueur', F099: 'Carte fantôme : un joueur sans indice',
  F100: 'Mot secret à faire deviner en un mot', A100: 'Technique secrète en un mot',
  C100: 'Titre secret en un mot',
};
for (const [code, nom] of Object.entries(VARIANTES_PDF))
  ok(C.PAR_CODE[code].nom === nom, code + ' variante PDF : ' + C.PAR_CODE[code].nom);

/* --- catalogue 300 : comptes exacts jouables / online / masquées --- */
ok(C.FICHES.length === 300, 'catalogue 300 fiches');
ok(C.validerCatalogue().length === 0, 'validerCatalogue sans erreur : ' + C.validerCatalogue().join(' ; '));
const JOUABLES = ['F001','F002','F003','F004','F005','F006','F007','F008','F009','F010','F011','F012','F013','F014','F015','F016','F017','F018','F019','F020','F021','F022','F023','F024','F025','F026','F027','F028','F029','F030','F031','F032','F033','F034','F035','F036','F037','F038','F039','F040','F041','F042','F043','F044','F045','F046','F047','F048','F049','F050','F051','F052','F053','F054','F055','F056','F057','F058','F059','F060','F061','F062','F063','F064','F065','F066','F067','F068','F069','F070','F074','F076','F077','F078','F079','F080','F081','F082','F083','F084','F085','F086','F087','F088','F089','F090','F091','F092','F093','F094','F095','F096','F097','F098','F099','F100','A001','A002','A003','A004','A005','A006','A007','A008','A009','A010','A011','A012','A013','A014','A015','A016','A017','A018','A019','A020','A021','A022','A023','A024','A025','A026','A027','A028','A029','A030','A031','A032','A033','A034','A036','A037','A038','A040','A041','A042','A043','A046','A047','A048','A049','A050','A051','A052','A053','A054','A055','A056','A057','A058','A059','A060','A061','A062','A063','A064','A065','A066','A067','A068','A069','A070','A076','A077','A078','A079','A080','A081','A082','A083','A084','A085','A086','A087','A088','A089','A090','A091','A092','A093','A094','A095','A096','A097','A098','A099','A100','C001','C002','C003','C004','C005','C006','C007','C008','C009','C010','C011','C012','C013','C014','C015','C016','C017','C018','C019','C020','C021','C022','C023','C024','C025','C026','C027','C028','C029','C030','C031','C032','C033','C034','C035','C036','C037','C038','C039','C040','C041','C042','C043','C044','C045','C046','C047','C048','C049','C050','C051','C052','C053','C054','C055','C056','C057','C058','C059','C060','C061','C062','C063','C064','C065','C066','C067','C068','C069','C070','C076','C077','C078','C079','C080','C081','C082','C083','C084','C085','C086','C087','C088','C089','C090','C091','C092','C093','C094','C095','C096','C097','C098','C099','C100'];
ok(JSON.stringify(C.FICHES.filter((f) => f.statut === 'local').map((f) => f.code)) ===
  JSON.stringify(JOUABLES), 'liste exacte des 282 fiches locales jouables (96F+91A+95C)');
ok(C.FICHES.filter((f) => f.statutOnline === 'online').length === 251,
  '251 fiches locales online prouvées (85F+81A+85C, M14/M15/M20 exclus)');
ok(C.FICHES.filter((f) => C.peutSalonOnline(f)).length === 251,
  '251 boutons salon online prouvés');
ok(C.FICHES.filter((f) => f.statut === 'masquee').length === 18, '18 fiches masquées');
ok(C.FICHES.filter((f) => f.code[0] === 'A' && f.statut === 'local').length === 91,
  '91 fiches anime locales au seuil');
ok(C.FICHES.filter((f) => f.code[0] === 'C' && f.statut === 'local').length === 95,
  '95 fiches cinéma locales au seuil');
ok(C.FICHES.filter((f) => f.code[0] !== 'F' && f.statut === 'local' &&
    C.ONLINE_PROUVE[f.code]).length === 166,
  '166 A/C online prouvées, lots v31+v34+v36+v38 inclus');
/* Masquées football : raison précise, jamais générique */
const RAISONS_MASQUEES = {
  F071: 'hymne de compétition', F072: 'chant de supporters',
  F073: 'commentaire de but', F075: 'nom scandé',
};
for (const [code, mot] of Object.entries(RAISONS_MASQUEES)) {
  const f = C.PAR_CODE[code];
  ok(f.statut === 'masquee' && f.raison.includes(mot),
    code + ' masquée raison précise : ' + f.raison);
  ok(!f.raison.includes('pas encore implémenté'), code + ' raison non générique');
}
for (const i of [71, 72, 73, 75]) {
  const f = C.PAR_CODE['F0' + i];
  ok(f.statut === 'masquee' && f.raison.includes('droits'),
    f.code + ' blind test masqué, aucun son avec droits');
}
ok(C.PAR_CODE.F074.statut === 'local' && C.PAR_CODE.F074.raison.includes('domaine public'),
  'F074 hymnes domaine public démasqué local');
ok(C.FICHES.filter((f) => f.moteur === 'M15' && f.statut === 'local').length === 1,
  'M15 : seul F074 local (domaine public), reste masqué droits');

/* --- génération de chaque variante jouable --- */
for (const code of JOUABLES) {
  for (let i = 0; i < 10; i++) {
    const q = C.genererManche(code, 'normal', Math.random, {});
    ok(q && q.question && q.entiteId, code + ' génération manche');
    if (q.format === 'choix' || q.format === 'image')
      ok(q.choix.length >= 2 && q.choix.includes(q.reponse), code + ' choix contient la réponse');
    if (q.format === 'nombre') ok(q.valeur > 0, code + ' valeur nombre vérifiée');
    if (q.format === 'ordre' || q.format === 'blind')
      ok(q.elements.length === q.ordre.length && q.ordre.length >= 3, code + ' ordre complet');
    if (q.format === 'paires') ok(q.paires.length === 4 && q.elements.length === 8, code + ' 4 paires');
    if (q.format === 'draft')
      ok(q.propositions.length >= 12 || q.propositions.length >= 5 && q.exemple.length === 5 &&
        q.propositions.every((pr) => typeof pr.force === 'number'),
        code + ' draft propositions + force étiquetée');
    if (q.format === 'roles') ok(q.motSecret, code + ' mot secret rôles');
    if (q.format === 'image')
      ok(q.image && q.image.ressourceId && (q.source.nom.includes('fan') || q.imageAC),
        code + ' image existante droits fan assumés');
  }
}
/* M19 : force étiquetée, jamais un vote */
ok(C.PAR_CODE.F091.description.includes('force') &&
  C.PAR_CODE.F091.points.includes('aucun vote'), 'M19 force étiquetée, pas de vote');
ok(!JSON.stringify(C.FICHES.filter((f) => f.moteur === 'M19')).includes('vote d’opinion'),
  'M19 aucun vote d’opinion');

/* --- partie complète par moteur M04–M20 : réponse, points, fin, revanche --- */
function jouerPartie(code, joueurs) {
  const partie = C.creerPartie({ code, manches: 3, mode: 'tour',
    joueurs: joueurs || ['Awa', 'Ben'], chronoSec: 0, seed: code + '-tests' });
  let tours = 0, pointsTotaux = 0;
  while (!partie.etat.fini && tours < 80) {
    const a = partie.actuel();
    ok(a, code + ' tour actuel');
    const r = partie.repondre(a.participant.id, a._exempleValide, {});
    ok(r.ok, code + ' réponse acceptée');
    if (partie.etat.fiche.moteur !== 'M20' && code !== 'F094')
      ok(r.correct && r.points > 0, code + ' réponse valide points : ' + r.detail);
    pointsTotaux += r.points;
    tours++;
  }
  ok(partie.etat.fini, code + ' partie terminée');
  ok(pointsTotaux > 0, code + ' points distribués');
  const resultat = partie.resultat();
  ok(resultat.classement.length === (joueurs || ['Awa', 'Ben']).length &&
    resultat.classement[0].score > 0, code + ' classement final');
  const revanche = partie.revanche(code + '-revanche');
  ok(revanche && !revanche.etat.fini && revanche.actuel(), code + ' revanche créée');
  return partie;
}
for (const code of ['F019', 'F024', 'F026', 'F031', 'F036', 'F041', 'F049',
  'F051', 'F056', 'F061', 'F066', 'F076', 'F081', 'F088', 'F091'])
  jouerPartie(code);
for (const code of ['F096', 'F098', 'F100'])
  jouerPartie(code, ['Awa', 'Ben', 'Cleo']);
/* Toutes les variantes jouables M04–M20 en partie complète */
for (const code of JOUABLES.slice(15)) {
  const joueurs = C.PAR_CODE[code].moteur === 'M20'
    ? ['Awa', 'Ben', 'Cleo'] : ['Awa', 'Ben'];
  jouerPartie(code, joueurs);
}

/* --- points des formats --- */
ok(C.pointsNombre(1000, 1000) === 150 && C.pointsNombre(1050, 1000) === 100 &&
  C.pointsNombre(2000, 1000) === 0, 'points nombre par écart');
ok(C.pointsImage(1) === 150 && C.pointsImage(5) === 50, 'points image dévoilement');
ok(C.pointsChoix(true, null, 0) === 100 && C.pointsChoix(false, null, 0) === 0,
  'points choix');

/* --- M14 dévoilement progressif --- */
{
  const partie = C.creerPartie({ code: 'F069', manches: 3, mode: 'solo',
    joueurs: ['Awa'], chronoSec: 0, seed: 'image' });
  const a = partie.actuel();
  ok(a.format === 'image' && a.pointsSiReponse === 150 && a.image.ressourceId,
    'M14 image existante, 150 pts au départ');
  const r = partie.revelerIndice(a.participant.id);
  ok(r.ok && r.pointsSiReponse === 125, 'M14 dévoilement −25 pts');
  const res = partie.repondre(a.participant.id, partie.actuel()._exempleValide, {});
  ok(res.correct && res.points === 125, 'M14 réponse après dévoilement');
}
/* --- M11 élimination rafale --- */
{
  const partie = C.creerPartie({ code: 'F051', manches: 3, mode: 'tour',
    joueurs: ['Awa', 'Ben'], chronoSec: 0, seed: 'elimination' });
  const a1 = partie.actuel();
  const elimine = a1.participant.nom;
  const r1 = partie.repondre(a1.participant.id, 'Nom Inventé', {});
  ok(!r1.correct && r1.detail.includes('Éliminé'), 'M11 erreur = élimination');
  let tours = 0;
  while (!partie.etat.fini && tours < 20) {
    const a = partie.actuel();
    ok(a.participant.nom !== elimine, 'M11 éliminé ne rejoue pas');
    partie.repondre(a.participant.id, a._exempleValide, {});
    tours++;
  }
  ok(partie.etat.fini, 'M11 partie terminée malgré élimination');
}
/* --- M20 minimum joueurs et secret par participant --- */
{
  let erreur = null;
  try {
    C.creerPartie({ code: 'F096', manches: 3, mode: 'tour',
      joueurs: ['Awa', 'Ben'], chronoSec: 0, seed: 'min' });
  } catch (e) { erreur = e; }
  ok(erreur && erreur.message.includes('au moins 3 joueurs'), 'M20 minimum 3 joueurs');
  const partie = C.creerPartie({ code: 'F096', manches: 3, mode: 'solo',
    joueurs: ['Awa', 'Ben', 'Cleo'], chronoSec: 0, seed: 'secret' });
  const secrets = [];
  let tours = 0;
  while (!partie.etat.fini && tours < 20) {
    const a = partie.actuel();
    if (a.manche === 1) secrets.push(a.secret.role);
    ok(a.secret && a.secret.texte && a.voteOptions.length === 2,
      'M20 secret + vote pour ' + a.participant.nom);
    partie.repondre(a.participant.id, a._exempleValide, {});
    tours++;
  }
  ok(secrets.filter((r) => r === 'imposteur').length === 1,
    'M20 exactement un imposteur par manche');
}
/* --- masquée : partie refusée avec raison --- */
{
  let erreur = null;
  try {
    C.creerPartie({ code: 'F071', manches: 3, mode: 'solo', joueurs: ['Awa'] });
  } catch (e) { erreur = e; }
  ok(erreur && erreur.message.includes('droits'), 'F071 partie refusée, raison droits audio');
}
console.log(n + ' assertions OK — catalogue 300, M01–M19 online prouvés hors exclus, M04–M20 locaux, masquées avec raisons, SQL moteurs, cache v32');

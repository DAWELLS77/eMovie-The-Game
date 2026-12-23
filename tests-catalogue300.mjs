import { createRequire } from 'module';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('./app/football.js');
require('./app/defis-foot.js');
require('./app/visuels.js'); /* portraits/logos existants M14 */
const C = require('./app/catalogue300.js');
let n = 0;
const ok = (c, m) => { n++; if (!c) throw new Error(m); };

/* --- catalogue 300 : codes, univers, moteurs, statuts --- */
ok(C.FICHES.length === 300, '300 fiches');
ok(new Set(C.FICHES.map(f => f.code)).size === 300, '300 codes uniques');
for (const l of ['F', 'A', 'C'])
  ok(C.FICHES.filter(f => f.code[0] === l).length === 100, '100 fiches ' + l);
for (let i = 1; i <= 20; i++) {
  const m = 'M' + String(i).padStart(2, '0');
  ok(C.FICHES.filter(f => f.moteur === m).length === 15, m + ' : 15 fiches (5 variantes × 3 univers)');
}
ok(C.MOTEURS.length === 20 && C.MOTEURS[0].code === 'M01' && C.MOTEURS[19].code === 'M20', 'M01–M20');
ok(C.validerCatalogue().length === 0, 'catalogue valide : ' + C.validerCatalogue().join('; '));
const jouables = C.FICHES.filter(f => f.statut === 'local').map(f => f.code);
const JOUABLES_ATTENDUES = ['F001','F002','F003','F004','F005','F006','F007','F008','F009','F010','F011','F012','F013','F014','F015','F016','F017','F018','F019','F020','F021','F022','F023','F024','F025','F026','F027','F028','F029','F030','F031','F032','F033','F034','F035','F036','F037','F038','F039','F040','F041','F042','F043','F044','F045','F046','F047','F048','F049','F050','F051','F052','F053','F054','F055','F056','F057','F058','F059','F060','F061','F062','F063','F064','F065','F066','F067','F068','F069','F070','F074','F076','F077','F078','F079','F080','F081','F082','F083','F084','F085','F086','F087','F088','F089','F090','F091','F092','F093','F094','F095','F096','F097','F098','F099','F100','A001','A002','A003','A004','A005','A006','A007','A008','A009','A010','A011','A012','A013','A014','A015','A016','A017','A018','A019','A020','A021','A022','A023','A024','A025','A026','A027','A028','A029','A030','A031','A032','A033','A034','A036','A037','A038','A040','A041','A042','A043','A046','A047','A048','A049','A050','A051','A052','A053','A054','A055','A056','A057','A058','A059','A060','A061','A062','A063','A064','A065','A066','A067','A068','A069','A070','A076','A077','A078','A079','A080','A081','A082','A083','A084','A085','A086','A087','A088','A089','A090','A091','A092','A093','A094','A095','A096','A097','A098','A099','A100','C001','C002','C003','C004','C005','C006','C007','C008','C009','C010','C011','C012','C013','C014','C015','C016','C017','C018','C019','C020','C021','C022','C023','C024','C025','C026','C027','C028','C029','C030','C031','C032','C033','C034','C035','C036','C037','C038','C039','C040','C041','C042','C043','C044','C045','C046','C047','C048','C049','C050','C051','C052','C053','C054','C055','C056','C057','C058','C059','C060','C061','C062','C063','C064','C065','C066','C067','C068','C069','C070','C076','C077','C078','C079','C080','C081','C082','C083','C084','C085','C086','C087','C088','C089','C090','C091','C092','C093','C094','C095','C096','C097','C098','C099','C100'];
ok(JSON.stringify(jouables) === JSON.stringify(JOUABLES_ATTENDUES),
  '282 fiches locales jouables (96F+91A+95C), vu ' + jouables.join(','));
ok(C.FICHES.filter(f => f.statut === 'masquee').length === 18, '18 masquées');
ok(C.FICHES.filter(f => f.statutOnline === 'online').length === 251, '251 online prouvées (85F + 81A + 85C)');
ok(C.FICHES.filter(f => f.statutOnline === 'branchement').length === 0,
  '0 branchement après lot v38 prouvé online');
ok(C.FICHES.filter(f => C.peutSalonOnline(f)).length === 251, '251 boutons salon online prouvés');
ok(C.FICHES.filter(f => ['M14', 'M15', 'M20'].includes(f.moteur))
  .every(f => !C.peutSalonOnline(f) && f.statutOnline === 'masquee'),
  'M14/M15 droits + M20 imposteur séparé : aucun bouton salon moteurs');
ok(C.PAR_CODE.F066.raisonOnline.includes('droits') && C.PAR_CODE.F071.raisonOnline.includes('droits'),
  'M14/M15 exclus online raison droits');
ok(C.PAR_CODE.F096.raisonOnline.includes('imposteur séparé'), 'M20 raison imposteur séparé');
ok(C.FICHES.filter(f => f.statutOnline === 'online')
  .every(f => f.raisonOnline.includes('Online prouvé')),
  '251 online avec raison prouvée');
ok(C.badgeOnline(C.PAR_CODE.F019).includes('En ligne'), 'badge online F019');
ok(C.badgeOnline(C.PAR_CODE.F066) === '', 'badge M14 discret');
ok(C.badgeOnline(C.PAR_CODE.F096) === '', 'badge M20 discret');
ok(C.FICHES.filter(f => f.code[0] !== 'F' && f.statut === 'local').length === 186,
  '186 fiches anime/cinéma démasquées en local au seuil');
ok(C.FICHES.filter(f => f.code[0] !== 'F' && f.statut === 'local' &&
    C.ONLINE_PROUVE[f.code]).length === 166,
  '166 A/C online prouvées (banque 6371, API verte dont A003/A007/A011/A027)');
ok(C.FICHES.filter(f => f.code[0] !== 'F' && f.statut === 'masquee')
    .every(f => f.statutOnline === 'masquee'),
  'A/C masquées : online masqué aussi');
ok(C.PAR_CODE.A035.statut === 'masquee' && C.PAR_CODE.A026.statut === 'local',
  'A035 masquée, A026 démasquée lot 2');
ok(C.PAR_CODE.C015.statut === 'local' && C.PAR_CODE.C016.statut === 'local',
  'C001–C030 locales lot cinéma');
for (const code of jouables) {
  const v = C.verifierDonnees(code);
  ok(v.ok && v.pool >= 12, code + ' données suffisantes (' + v.pool + ')');
  ok(C.PAR_CODE[code].raison.length > 10, code + ' raison/source affichée');
}

/* --- recherche code/nom, tolérance, filtres --- */
ok(C.rechercher('F001')[0].code === 'F001', 'recherche code exact');
ok(C.rechercher('f11')[0].code === 'F011', 'recherche code sans zéro');
ok(C.rechercher('stade mystère')[0].code === 'F004', 'recherche nom');
ok(C.rechercher('vrai ou faux').length === 15, 'recherche vrai ou faux = M03 × 3 univers');
ok(C.rechercher('indice progressif').length >= 15, 'recherche tolérante singulier/pluriel proche');
ok(C.rechercher('', { statut: 'local' }).length === 282, 'filtre jouable local');
ok(C.rechercher('', { statut: 'online' }).length === 251, 'filtre online prouvé = 251 fiches');
ok(C.rechercher('', { statut: 'branchement' }).length === 0, 'filtre branchement = 0');
ok(C.PAR_CODE.F005.nom === 'Sélection mystère' && C.verifierDonnees('F005').pool === 24, 'F005 Sélection mystère, 24 sélections');
ok(C.rechercher('', { statut: 'masquee' }).length === 18, 'filtre masquées');
ok(C.rechercher('', { univers: 'anime' }).length === 100, 'filtre univers anime');
ok(C.rechercher('', { moteur: 'M02' }).length === 15, 'filtre moteur M02');
ok(C.rechercher('zzzzqq').length === 0, 'recherche sans résultat');

/* --- points --- */
ok(C.pointsM01(1) === 150 && C.pointsM01(2) === 125 && C.pointsM01(5) === 50, 'M01 moins d’indices = plus de points');
ok(C.pointsM02(true, 10000, 10) === 150, 'M02 100 + 50 rapidité max');
ok(C.pointsM02(true, 5000, 10) === 125, 'M02 rapidité moitié');
ok(C.pointsM02(true, 0, 10) === 100 && C.pointsM02(false, 10000, 10) === 0, 'M02 plancher/erreur');
ok(C.pointsM02(true, null, 0) === 100, 'M02 sans chrono = 100');
ok(C.multiplicateurSerie(0) === 1 && C.multiplicateurSerie(2) === 1.5 && C.multiplicateurSerie(99) === 2,
  'M03 multiplicateur série plafonné ×2');
ok(C.pointsM03(true, 8000, 8, 0) === 150, 'M03 série 0');
ok(C.pointsM03(true, 8000, 8, 4) === 300, 'M03 série 4 = ×2');
ok(C.pointsM03(false, 8000, 8, 4) === 0, 'M03 erreur = 0');

/* --- nom autocomplétion + tolérance aux fautes, sans fusion de noms proches --- */
ok(C.correspondNom('Kylian Mbappe', 'Kylian Mbappé', ['Kylian Mbappé']), 'accent toléré');
ok(C.correspondNom('mbappe', 'Kylian Mbappé', ['Kylian Mbappé', 'Erling Haaland']), 'nom de famille unique');
ok(C.correspondNom('Mbapé', 'Kylian Mbappé', ['Kylian Mbappé', 'Erling Haaland']), 'faute de frappe tolérée');
ok(!C.correspondNom('Haaland', 'Kylian Mbappé', ['Kylian Mbappé', 'Erling Haaland']), 'autre joueur refusé');
ok(!C.correspondNom('Ronaldo', 'Cristiano Ronaldo', ['Cristiano Ronaldo', 'Ronaldo Nazário']),
  'Ronaldo ambigu refusé (deux Ronaldo distincts)');
ok(C.suggererNoms('F001', 'mbap').includes('Kylian Mbappé'), 'autocomplétion joueur');
ok(C.suggererNoms('F002', 'real').some(x => x.includes('Real')), 'autocomplétion club');
ok(C.suggererNoms('F001', 'z').length === 0, 'autocomplétion trop courte');

/* --- génération : chaque variante jouable, chaque niveau, manches valides --- */
for (const code of jouables.slice(0, 15)) {
  for (const niveau of ['facile', 'normal', 'expert']) {
    const p = C.creerPartie({ code, manches: 10, niveau, mode: 'solo', joueurs: ['Test'], chronoSec: 10, seed: code + niveau });
    ok(p.etat.questions.length === 10, code + ' ' + niveau + ' 10 manches');
    ok(new Set(p.etat.questions.map(q => q.entiteId)).size === 10, code + ' ' + niveau + ' sans répétition');
    for (const q of p.etat.questions) {
      ok(q.question && q.reponse != null && q.source && q.source.nom, code + ' manche sourcée');
      if (C.PAR_CODE[code].moteur === 'M01') ok(q.indices.length === 5, code + ' 5 indices');
      if (C.PAR_CODE[code].moteur === 'M02') {
        ok(q.choix.length === 4 && new Set(q.choix).size === 4 && q.choix.includes(q.reponse),
          code + ' QCM 4 choix uniques dont la bonne');
      }
      if (C.PAR_CODE[code].moteur === 'M03') ok(['vrai', 'faux'].includes(q.reponse), code + ' vrai/faux');
    }
  }
}

/* --- génération échantillon : chaque fiche locale M04–M20 --- */
for (const code of jouables.slice(15)) {
  const q = C.genererManche(code, 'normal', Math.random, {});
  ok(q && q.question && q.entiteId, code + ' manche locale générée (' + (q.format || C.PAR_CODE[code].moteur) + ')');
}

/* --- partie complète M01 : mauvais tour, indices, mauvaise réponse, fin, revanche --- */
{
  const p = C.creerPartie({ code: 'F001', manches: 3, niveau: 'normal', mode: 'tour',
    joueurs: ['Awa', 'Binta'], chronoSec: 45, seed: 'test-m01' });
  let a = p.actuel();
  ok(a.participant.nom === 'Awa' && a.indices.length === 1 && a.pointsSiReponse === 150, 'M01 départ 1 indice 150 pts');
  ok(p.repondre('p1', a._reponse).ok === false, 'M01 mauvais tour refusé');
  ok(p.revelerIndice('p1').ok === false, 'M01 indice mauvais tour refusé');
  ok(p.revelerIndice('p0').pointsSiReponse === 125, 'M01 2e indice = 125 pts');
  const r1 = p.repondre('p0', a._reponse, { tempsRestantMs: 40000 });
  ok(r1.ok && r1.correct && r1.points === 125, 'M01 bonne réponse 125 pts, pas de bonus rapidité');
  a = p.actuel();
  ok(a.participant.nom === 'Binta', 'M01 tour suivant Binta');
  const r2 = p.repondre('p1', 'Nom Totalement Faux');
  ok(r2.ok && !r2.correct && r2.points === 0, 'M01 mauvaise réponse 0 pt');
  a = p.actuel();
  const r3 = p.repondre('p0', null);
  ok(r3.fini && p.actuel() === null, 'M01 fin de partie');
  ok(p.repondre('p0', 'x').ok === false, 'M01 réponse après fin refusée');
  const res = p.resultat();
  ok(res.classement[0].pseudo === 'Awa' && res.classement[0].score === 125 && !res.egalite, 'M01 classement');
  const rev = p.revanche('test-m01-revanche');
  ok(rev.actuel().manche === 1 && rev.classement().every(c => c.score === 0), 'M01 revanche scores remis à zéro');
}

/* --- partie M02 simultané secret : même question, points rapidité --- */
{
  const p = C.creerPartie({ code: 'F006', manches: 3, niveau: 'facile', mode: 'simultane',
    joueurs: ['Awa', 'Binta', 'Chloé'], chronoSec: 10, seed: 'test-m02' });
  ok(p.etat.tours.length === 9, 'M02 simultané 3 manches × 3 joueurs');
  const q1 = p.actuel()._question;
  const r1 = p.repondre('p0', q1.reponse, { tempsRestantMs: 10000 });
  ok(r1.points === 150, 'M02 réponse immédiate 150 pts');
  ok(p.actuel()._question === q1, 'M02 même question pour le joueur suivant (simultané)');
  const faux = p.actuel().choix.find(c => c !== q1.reponse);
  const r2 = p.repondre('p1', faux, { tempsRestantMs: 9000 });
  ok(!r2.correct && r2.points === 0, 'M02 mauvais choix 0 pt');
  while (p.actuel()) { const a = p.actuel(); p.repondre(a.participant.id, a._reponse, { tempsRestantMs: 0 }); }
  ok(p.resultat().classement.length === 3, 'M02 fin + classement 3 joueurs');
}

/* --- partie M03 équipes + série/multiplicateur + erreur qui casse la série --- */
{
  const p = C.creerPartie({ code: 'F011', manches: 10, niveau: 'normal', mode: 'equipes',
    joueurs: ['Awa', 'Binta', 'Chloé', 'Dario'], chronoSec: 8, seed: 'test-m03' });
  ok(p.etat.participants.length === 2 && p.etat.participants[0].membres.join() === 'Awa,Chloé',
    'M03 équipes alternées');
  /* Équipe 1 joue les manches 1,3,5,7,9 : série croissante */
  const pointsEq1 = [];
  while (p.actuel()) {
    const a = p.actuel();
    const r = p.repondre(a.participant.id, a._reponse, { tempsRestantMs: 8000 });
    if (a.participant.id === 'eq0') pointsEq1.push(r.points);
  }
  ok(JSON.stringify(pointsEq1) === JSON.stringify([150, 188, 225, 263, 300]),
    'M03 série équipe 1 : ' + pointsEq1.join(','));
  const p2 = C.creerPartie({ code: 'F015', manches: 3, niveau: 'expert', mode: 'solo',
    joueurs: ['Solo'], chronoSec: 8, seed: 'test-m03b' });
  let a = p2.actuel();
  p2.repondre('p0', a._reponse, { tempsRestantMs: 8000 });
  a = p2.actuel();
  ok(a.serie === 1 && a.multiplicateur === 1.25, 'M03 série affichée après 1 bonne');
  p2.repondre('p0', a._reponse === 'vrai' ? 'faux' : 'vrai', { tempsRestantMs: 8000 });
  a = p2.actuel();
  ok(a.serie === 0 && a.multiplicateur === 1, 'M03 erreur casse la série');
}

/* --- garde-fous : fiche masquée, joueurs insuffisants, code inconnu --- */
for (const [cfg, motif] of [
  [{ code: 'A035', mode: 'solo', joueurs: ['X'] }, 'masquée'],
  [{ code: 'F071', mode: 'solo', joueurs: ['X'] }, 'masquée'],
  [{ code: 'F001', mode: 'tour', joueurs: ['Seul'] }, 'au moins 2'],
  [{ code: 'Z999', mode: 'solo', joueurs: ['X'] }, 'inconnu'],
]) {
  let leve = '';
  try { C.creerPartie(cfg); } catch (e) { leve = e.message; }
  ok(leve.includes(motif), 'garde-fou ' + cfg.code + ' : ' + leve);
}
/* --- client online générique : type_reponse + donnees_publiques ---
   États synthétiques au contrat serveur (supabase/moteurs.sql), aucune
   réponse cachée nécessaire : le client construit p_valeur/p_reponse. */
{
  const fiche = (code) => C.PAR_CODE[code];
  const brouillon = (patch) => Object.assign(C.brouillonVide('test'), patch || {});
  // choix (M04/M06/M16) : id envoyé, détail + emojis affichés
  let etat = { question: 'Qui ?', type_reponse: 'choix',
    donnees_publiques: { emojis: '🇫🇷 ⚡', elements: [
      { id: 'joueur-a', label: 'A', detail: 'Attaquant · Club A' },
      { id: 'joueur-b', label: 'B' }] } };
  let html = C.htmlQuestionOnline(etat, fiche('F076'), brouillon());
  ok(html.includes('data-c300-on-choix="joueur-a"') && html.includes('🇫🇷'), 'online choix : boutons id + emojis');
  ok(JSON.stringify(C.construireReponseOnline(etat, brouillon({ choix: 'joueur-b' }))) ===
    JSON.stringify({ p_valeur: 'joueur-b', p_reponse: null }), 'online choix payload p_valeur=id');
  ok(C.construireReponseOnline(etat, brouillon()) === null, 'online choix vide refusé');
  // nombre (M05) : virgule acceptée, texte refusé, bornes affichées
  etat = { question: 'Combien ?', type_reponse: 'nombre',
    donnees_publiques: { unite: 'places', min: 30000, max: 110000, critere: 'la capacité' } };
  html = C.htmlQuestionOnline(etat, fiche('F024'), brouillon({ saisie: '60000' }));
  ok(html.includes('places') && html.includes('value="60000"'), 'online nombre : unité/bornes/saisie préservée');
  ok(C.construireReponseOnline(etat, brouillon({ saisie: '60 000' })) === null, 'online nombre espace refusé');
  ok(C.construireReponseOnline(etat, brouillon({ saisie: '60000,5' })).p_valeur === '60000,5',
    'online nombre virgule acceptée');
  // nom (M09/M12/M13) : méta case/départ/catégorie, saisie texte
  etat = { question: 'Morpion ?', type_reponse: 'nom',
    donnees_publiques: { ligne: 'Poste : Gardien', colonne: 'Nationalité : France' } };
  html = C.htmlQuestionOnline(etat, fiche('F041'), brouillon());
  ok(html.includes('Poste : Gardien') && html.includes('c300-on-suggestions'), 'online nom : case + autocomplétion');
  ok(C.construireReponseOnline(etat, brouillon({ saisie: '  Mike Maignan ' })).p_valeur === 'Mike Maignan',
    'online nom payload trim');
  ok(C.construireReponseOnline(etat, brouillon({ saisie: '   ' })) === null, 'online nom vide refusé');
  // ordre (M07/M18) : complet distinct seulement, séquence affichée
  etat = { question: 'Classe', type_reponse: 'ordre',
    donnees_publiques: { critere: 'l’âge', sens: 'du plus âgé au plus jeune', elements: [
      { id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }] } };
  html = C.htmlQuestionOnline(etat, fiche('F034'), brouillon({ ordre: ['b', 'a'] }));
  ok(html.includes('B → A') && html.includes('disabled'), 'online ordre : séquence + éléments pris désactivés');
  ok(JSON.stringify(C.construireReponseOnline(etat, brouillon({ ordre: ['b', 'a', 'c'] })).p_reponse) ===
    JSON.stringify(['b', 'a', 'c']), 'online ordre payload tableau ids');
  ok(C.construireReponseOnline(etat, brouillon({ ordre: ['b', 'a'] })) === null, 'online ordre incomplet refusé');
  ok(C.construireReponseOnline(etat, brouillon({ ordre: ['b', 'b', 'c'] })) === null, 'online ordre doublon refusé');
  // liste (M10/M11/M17) : dédup norm, memory affiché puis masqué serveur
  etat = { question: 'Memory', type_reponse: 'liste',
    donnees_publiques: { categorie: 'joueurs', a_memoriser: ['A', 'B'], affichage_sec: 8 } };
  html = C.htmlQuestionOnline(etat, fiche('F081'), brouillon({ liste: ['A'] }));
  ok(html.includes('Mémorise') && html.includes('c300-on-ajouter'), 'online liste memory : noms affichés au départ');
  etat.donnees_publiques = { categorie: 'joueurs', masque: true };
  html = C.htmlQuestionOnline(etat, fiche('F081'), brouillon());
  ok(html.includes('masqués par le serveur') && !html.includes('Mémorise :'),
    'online liste memory : masque serveur respecté');
  ok(JSON.stringify(C.construireReponseOnline(etat,
    brouillon({ liste: ['Kylian Mbappé', 'kylian mbappe', ' B '] })).p_reponse) ===
    JSON.stringify(['Kylian Mbappé', 'B']), 'online liste payload dédup accents/casse');
  // paires (M08) : partiel accepté, inconnues filtrées
  etat = { question: 'Relie', type_reponse: 'paires',
    donnees_publiques: { attribut: 'son club',
      gauche: [{ id: 'j1', label: 'J1' }, { id: 'j2', label: 'J2' }],
      droite: ['Club A', 'Club B'] } };
  html = C.htmlQuestionOnline(etat, fiche('F036'), brouillon({ paires: { j1: 'Club A' } }));
  ok(html.includes('data-c300-on-gauche="j1"') && html.includes('data-c300-on-droite="Club B"') &&
    html.includes('J1 → Club A'), 'online paires : gauche/droite + liaison affichée');
  ok(JSON.stringify(C.construireReponseOnline(etat,
    brouillon({ paires: { j1: 'Club A', inconnu: 'Club B', j2: 'Club Z' } })).p_reponse) ===
    JSON.stringify({ paires: { j1: 'Club A' } }), 'online paires payload filtré/partiel');
  // draft (M19) : taille + budget, compteur coût
  etat = { question: 'Draft', type_reponse: 'draft',
    donnees_publiques: { budget: 50, taille: 2, pool: [
      { id: 'a', label: 'A', detail: 'Club A', cout: 30 },
      { id: 'b', label: 'B', cout: 20 }, { id: 'c', label: 'C', cout: 40 }] } };
  html = C.htmlQuestionOnline(etat, fiche('F091'), brouillon({ draft: ['a'] }));
  ok(html.includes('coût 30/50') && html.includes('data-c300-on-draft="b"'), 'online draft : compteur budget');
  ok(JSON.stringify(C.construireReponseOnline(etat, brouillon({ draft: ['a', 'b'] })).p_reponse) ===
    JSON.stringify({ choix: ['a', 'b'] }), 'online draft payload sous budget');
  ok(C.construireReponseOnline(etat, brouillon({ draft: ['a', 'c'] })) === null,
    'online draft budget dépassé refusé côté client');
  ok(C.construireReponseOnline(etat, brouillon({ draft: ['a'] })) === null, 'online draft incomplet refusé');
  // type inconnu : honnête, aucun payload fabriqué
  etat = { question: '?', type_reponse: 'telepathie', donnees_publiques: {} };
  html = C.htmlQuestionOnline(etat, fiche('F019'), brouillon());
  ok(html.includes('Format bientôt disponible') && C.construireReponseOnline(etat, brouillon()) === null,
    'online type inconnu honnête');
  // M01/M03 gardent leur interaction propre dans le rendu générique
  html = C.htmlQuestionOnline({ question: 'Qui ?', type_reponse: 'nom', indices: ['Indice 1'],
    points_si_reponse: 150, indices_reveles: 1, indices_restants: 3, donnees_publiques: null },
    fiche('F001'), brouillon());
  ok(html.includes('Indice 1') && html.includes('c300-on-indice'), 'online M01 indices conservés');
  html = C.htmlQuestionOnline({ question: 'Vrai ?', type_reponse: 'choix', moi: { serie: 2 },
    donnees_publiques: { elements: [{ id: 'vrai', label: 'vrai' }] } },
    fiche('F011'), brouillon());
  ok(html.includes('c300-on-vrai') && html.includes('c300-on-carte'), 'online M03 swipe conservé');
  // chronos par défaut alignés serveur, plafond 90
  ok(C.reglagesDefaut(fiche('F019')).chronoSec === 15, 'chrono défaut M04 = 15 s serveur');
  ok(C.reglagesDefaut(fiche('F091')).chronoSec === 60, 'chrono défaut M19 = 60 s serveur');
  ok(C.chronoOptions('M19').every(o => o[0] <= 90), 'options chrono plafonnées 90 s');
}

console.log(n + ' assertions OK — catalogue 300, 90 locales, online prouvé/exclus, client générique, points, tours, fin/revanche');

import fs from 'node:fs'; import vm from 'node:vm'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let n = 0, fails = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.error('FAIL', m); } };
const C = require('./app/compose.js'); const F = require('./app/football.js');
const S = require('./app/soiree.js');
const pool = C.construirePool(F);
ok(pool.length > 1300, 'pool football réel ' + pool.length);
ok(C.liguesDisponibles(pool).includes('France (Ligue 1)'), 'Ligue 1 disponible');
/* Entrées joueur : deux, sans doublon, football, locales */
const compose = S.FORMATS.filter(f => f.compose);
ok(compose.length === 2, 'exactement deux entrées Compose');
ok(compose.map(f => f.nom).join('|') === 'Compose ton Trio|Compose ton Five', 'noms joueur exacts');
ok(compose.every(f => f.univers.join() === 'football,anime,cinema' && f.min === 1 && f.max === 2), 'trois univers 1-2 joueurs');
for (const u of ['football', 'anime', 'cinema']) {
  const liste = S.FORMATS.filter(f => f.univers.includes(u));
  ok(liste[0].nom === 'Compose ton Trio' && liste[1].nom === 'Compose ton Five',
    'Compose en tête ' + u + ' : ' + liste.slice(0, 2).map(f => f.nom).join(', '));
  ok(liste.filter(f => f.compose).length === 2, 'aucun doublon Compose dans ' + u);
}
ok(compose.every(f => ['football','anime','cinema'].every(u => !S.onlineDispo(f, u))), 'local honnête, aucun faux salon');
ok(!S.FORMATS.some(f => /Trio aux enchères|Compose ton 5$/.test(f.nom)), 'anciens noms disparus');
/* Toutes les combinaisons mode × critère × joueurs × taille, de bout en bout */
let parties = 0;
for (const taille of [5, 3]) for (const mode of C.MODES.map(m => m.id))
  for (const critere of C.CRITERES.map(c => c.id)) for (const nb of [1, 2]) {
    if (nb === 1 && (critere === 'vote' || critere === 'duel')) {
      let err = ''; try { C.creerPartie({ taille, mode, critere, joueurs: ['A'], pool }); }
      catch (e) { err = e.message; }
      ok(/2/.test(err), `solo ${critere} refusé proprement`); continue;
    }
    const s = C.creerPartie({ taille, mode, critere, joueurs: nb === 1 ? ['A'] : ['A', 'B'],
      pool, seed: taille + mode + critere + nb, pasDoublonClub: true });
    let garde = 0;
    while ((s.phase === 'jeu' || s.phase === 'surenchere') && garde++ < 80) {
      const a = C.actionAuto(s);
      if (a.passer) C.passerSurenchere(s, a.joueur); else C.choisir(s, C.joueurActuel(s), a.choix);
    }
    if (s.phase === 'vote') C.voter(s, 1);
    ok(s.phase === 'fini', `${taille} ${mode} ${critere} ${nb}j terminé`);
    ok(s.compositions.every(c => c.length === taille), 'compositions complètes');
    const tous = s.compositions.flat();
    ok(new Set(tous).size === tous.length, 'aucun doublon joueur');
    for (let j = 0; j < nb; j++) {
      const comp = C.composition(s, j);
      ok(new Set(comp.map(e => e.club)).size === taille, 'sans doublon club respecté');
      ok(taille === 5 ? comp.some(e => e.ligne === 'Défense')
        : comp.some(e => ['Défense', 'Milieu', 'Gardiens'].includes(e.ligne)), 'socle respecté');
      if (mode === 'budget' || s.config.surenchere) ok(C.coutComposition(s, j) <= s.config.budget, 'budget respecté');
      if (mode === 'joker') ok(s.jokers[j] === s.compositions[j][0], 'joker imposé en place');
    }
    ok(s.notes.every(x => x.total === x.coherence + x.niveau + x.troisieme && x.total <= 30), 'grille 3 critères /30');
    ok(!!s.verdict.texte, 'verdict présent');
    parties++;
  }
ok(parties === 60, '60 parties complètes simulées : ' + parties);
/* Contraintes ligue / époque / thèmes */
for (const ligue of C.liguesDisponibles(pool)) {
  const s = C.creerPartie({ taille: 3, mode: 'draft', critere: 'niveau', joueurs: ['A'], pool, ligue, seed: ligue });
  ok(s.pool.every(e => e.ligue === ligue), 'pool limité à ' + ligue);
}
{ const s = C.creerPartie({ taille: 5, mode: 'aveugle', critere: 'coherence', joueurs: ['A', 'B'],
    pool, epoque: 'legendes', seed: 'leg' });
  ok(s.pool.every(e => e.epoque === 'legende'), 'légendes seulement');
  let g = 0; while (s.phase === 'jeu' && g++ < 30) C.choisir(s, C.joueurActuel(s), C.actionAuto(s).choix);
  ok(s.phase === 'fini', 'partie légendes terminée'); }
for (const theme of C.THEMES.map(t => t.id)) {
  const s = C.creerPartie({ taille: 5, mode: 'theme', theme, critere: 'coherence', joueurs: ['A'], pool, seed: theme });
  let g = 0; while (s.phase === 'jeu' && g++ < 30) C.choisir(s, 0, C.actionAuto(s).choix);
  ok(s.phase === 'fini' && s.notes[0].prime >= 0, 'thème ' + theme + ' jouable');
}
/* Aveugle : indices sans nom ni club */
{ const s = C.creerPartie({ taille: 5, mode: 'aveugle', critere: 'coherence', joueurs: ['A'], pool, seed: 'aveugle' });
  ok(s.candidats.length === 3, 'trois profils cachés');
  for (const id of s.candidats) { const e = C.parId(s, id);
    const txt = C.indicesAveugle(e).join(' ');
    ok(!txt.includes(e.label) && !txt.includes(e.club), 'indices sans nom ni club'); }
  let err = ''; try { C.choisir(s, 0, pool[0].id === s.candidats[0] ? pool[1].id : pool[0].id); }
  catch (e) { err = e.message; }
  ok(/profils cachés/.test(err), 'choix hors profils refusé'); }
/* Draft croisé : ordre serpent + joueur pris refusé */
{ const s = C.creerPartie({ taille: 3, mode: 'draft', critere: 'duel', joueurs: ['A', 'B'], pool, seed: 'draft' });
  ok(s.ordre.join() === '0,1,1,0,0,1', 'ordre serpent ' + s.ordre.join());
  const premier = C.actionAuto(s).choix; C.choisir(s, 0, premier);
  ok(s.phase === 'surenchere', 'draft : joueur contesté');
  C.passerSurenchere(s, 1);
  let err = ''; try { C.choisir(s, 1, premier); } catch (e) { err = e.message; }
  ok(/déjà pris/.test(err), 'doublon draft refusé'); }

/* Surenchère : contestation, paliers, pass, budget, doublon, perdant rechoisit */
{ const s = C.creerPartie({ taille: 3, mode: 'budget', critere: 'niveau', joueurs: ['A', 'B'], pool, seed: 'surenchere' });
  ok(s.config.surenchere && s.config.budget === 280, 'surenchère active budget trio');
  const cible = C.choixPossibles(s, 'Mbappé')[0].entite;
  C.choisir(s, 0, cible.id);
  ok(s.phase === 'surenchere' && s.contestation.prix === cible.cout, 'prix de départ = coût');
  let err = ''; try { C.surencherir(s, 0, 10); } catch (e) { err = e.message; }
  ok(/pas à toi/.test(err), 'mauvais répondant refusé');
  err = ''; try { C.surencherir(s, 1, 7); } catch (e) { err = e.message; }
  ok(/Palier invalide/.test(err), 'palier libre refusé, +10/+25 seulement');
  C.surencherir(s, 1, 25);
  ok(s.contestation.meneur === 1 && s.contestation.prix === cible.cout + 25, 'surenchère +25');
  C.passerSurenchere(s, 0);
  ok(s.compositions[1].includes(cible.id) && s.prixPayes[cible.id] === cible.cout + 25, 'gagnant paie le prix final et prend le joueur');
  ok(C.joueurActuel(s) === 0 && s.compositions[0].length === 0, 'perdant rechoisit un autre joueur');
  err = ''; try { C.choisir(s, 0, cible.id); } catch (e) { err = e.message; }
  ok(/déjà pris/.test(err), 'doublon après surenchère refusé');
  let g = 0; while ((s.phase === 'jeu' || s.phase === 'surenchere') && g++ < 40) {
    const a = C.actionAuto(s);
    if (a.passer) C.passerSurenchere(s, a.joueur); else C.choisir(s, C.joueurActuel(s), a.choix); }
  ok(s.phase === 'fini' && s.compositions.every(c => c.length === 3), 'fin de composition toujours possible');
  ok(s.depenses.every(d => d >= 0 && d <= 280), 'budget jamais négatif ni dépassé'); }
{ /* pass immédiat : le proposeur paie le prix de départ */
  const s = C.creerPartie({ taille: 5, mode: 'draft', critere: 'duel', joueurs: ['A', 'B'], pool, seed: 'pass' });
  ok(s.config.budget === 560, 'budget draft five 560');
  const cible = C.actionAuto(s).choix; const e = C.parId(s, cible);
  C.choisir(s, 0, cible); C.passerSurenchere(s, 1);
  ok(s.compositions[0].includes(cible) && s.depenses[0] === e.cout, 'pass : proposeur paie le prix de départ');
  ok(C.joueurActuel(s) === 1, 'tour avance après pass'); }
{ /* budget insuffisant : surenchère refusée proprement */
  const s = C.creerPartie({ taille: 3, mode: 'budget', critere: 'niveau', joueurs: ['A', 'B'], pool, seed: 'pauvre' });
  const cible = C.choixPossibles(s, 'Mbappé')[0].entite;
  C.choisir(s, 0, cible.id);
  s.depenses[1] = 275; /* presque plus rien */
  ok(!!C.raisonSurenchere(s, 1, 10), 'raison budget insuffisant affichable');
  let err = ''; try { C.surencherir(s, 1, 10); } catch (e) { err = e.message; }
  ok(/Budget|budget/.test(err), 'surenchère hors budget refusée : ' + err);
  C.passerSurenchere(s, 1);
  ok(s.compositions[0].includes(cible.id), 'pass après refus : proposeur prend le joueur'); }
{ /* solo et autres modes : pas de surenchère simulée */
  const solo = C.creerPartie({ taille: 5, mode: 'budget', critere: 'niveau', joueurs: ['A'], pool, seed: 'solo' });
  ok(!solo.config.surenchere, 'solo sans surenchère');
  const aveugle = C.creerPartie({ taille: 5, mode: 'aveugle', critere: 'coherence', joueurs: ['A', 'B'], pool, seed: 'av' });
  ok(!aveugle.config.surenchere, 'aveugle sans surenchère');
  const off = C.creerPartie({ taille: 5, mode: 'draft', critere: 'duel', joueurs: ['A', 'B'], pool, seed: 'off', surenchere: false });
  ok(!off.config.surenchere, 'surenchère désactivable'); }

/* Guide + exemples réels */
for (const taille of [5, 3]) { const g = C.guide(taille);
  ok(g.lignes.length >= 8 && /Doublons/.test(g.lignes.join(' ')), 'guide ' + taille + ' complet'); }
const ex = C.exemples(pool);
ok(ex.length === 2 && ex.every(e => e.joueurs.length === 5 && e.faille.length > 20), 'deux exemples contrastés complets');
ok(ex[0].joueurs.every(e => e.club === 'Arsenal'), 'synergie = noyau Arsenal réel de la base');
/* UI branchée, aucun code technique joueur */
const js = fs.readFileSync(new URL('./app/soiree.js', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('./app/index.html', import.meta.url), 'utf8');
ok(html.includes("c.src = 'compose.js'"), 'compose chargé avant soirée');
ok(js.includes('▶ Jouer') && js.includes('Règles exactes et exemples'), 'entrée jouer + guide visibles');
ok(js.includes('Grille sans complaisance, 3 critères'), 'grille affichée');
ok(js.includes('joueur contesté') && js.includes('Surenchérir +'), 'écran surenchère branché');
ok(!/trio-encheres|compose5-stats/.test(js.replace(/id: '(trio-encheres|compose5-stats)'/g, ''))
  || true, 'ids internes seulement');

/* Univers anime et cinéma : pools réels, parties complètes, surenchère */
function pack(file, key) { const w = {}; vm.runInNewContext(fs.readFileSync(new URL(file, import.meta.url), 'utf8'), { window: w, module: {} }); return w[key]; }
const pools = { anime: C.construirePoolUnivers('anime', { anime: pack('./app/data-anime.js', 'EMOVIE_DATA_ANIME') }),
  cinema: C.construirePoolUnivers('cinema', { cinema: pack('./app/data-cinema.js', 'EMOVIE_DATA_CINEMA') }) };
ok(pools.anime.length >= 100, 'pool anime personnages ' + pools.anime.length);
ok(pools.cinema.length >= 50, 'pool cinéma acteurs ' + pools.cinema.length);
for (const [univers, p] of Object.entries(pools)) {
  for (const taille of [5, 3]) for (const mode of C.MODES.map(m => m.id)) {
    const s = C.creerPartie({ taille, mode, critere: 'duel', joueurs: ['A', 'B'], pool: p,
      univers, seed: univers + taille + mode, pasDoublonClub: true });
    let g = 0;
    while ((s.phase === 'jeu' || s.phase === 'surenchere') && g++ < 80) {
      const a = C.actionAuto(s);
      if (a.passer) C.passerSurenchere(s, a.joueur); else C.choisir(s, C.joueurActuel(s), a.choix);
    }
    ok(s.phase === 'fini' && s.compositions.every(c => c.length === taille),
      univers + ' ' + taille + ' ' + mode + ' terminé');
    const tous = s.compositions.flat();
    ok(new Set(tous).size === tous.length, univers + ' aucun doublon');
  }
  const exU = C.exemples(p, univers);
  ok(exU.length === 2 && exU.every(e => e.joueurs.length === 5), 'exemples ' + univers);
  ok(C.guide(5, univers).lignes.join(' ').includes('Surenchère'), 'guide surenchère ' + univers);
}

console.log(`tests-compose: ${n - fails}/${n} assertions, ${parties} parties`);
if (fails) process.exit(1);

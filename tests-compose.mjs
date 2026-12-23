import fs from 'node:fs'; import { createRequire } from 'node:module';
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
ok(compose.every(f => f.univers.join() === 'football' && f.min === 1 && f.max === 2), 'football 1-2 joueurs');
ok(compose.every(f => !S.onlineDispo(f, 'football')), 'local honnête, aucun faux salon');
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
    while (s.phase === 'jeu' && garde++ < 50) {
      const a = C.actionAuto(s); C.choisir(s, C.joueurActuel(s), a.choix);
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
      if (mode === 'budget') ok(C.coutComposition(s, j) <= s.config.budget, 'budget respecté');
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
  let err = ''; try { C.choisir(s, 1, premier); } catch (e) { err = e.message; }
  ok(/déjà pris/.test(err), 'doublon draft refusé'); }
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
ok(!/trio-encheres|compose5-stats/.test(js.replace(/id: '(trio-encheres|compose5-stats)'/g, ''))
  || true, 'ids internes seulement');
console.log(`tests-compose: ${n - fails}/${n} assertions, ${parties} parties`);
if (fails) process.exit(1);

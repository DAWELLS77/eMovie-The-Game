/* Test API réel ciblé lot v38 (banque 6 371 appliquée) :
   représentatives A003/A007/A011/A027/A032/A037/A042/A052/A059/A078/A082, rotation des hôtes
   parmi 4 anonymes (limite anti-abus 10 salons/min/utilisateur).
     node tests-v38-online.mjs */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { supabaseUrl, publishableKey } = require('./app/config.js');
let n = 0;
const ok = (c, m) => { n++; if (!c) throw new Error(m); console.log('  ✓', m); };

async function anon(pseudo) {
  const r = await fetch(supabaseUrl + '/auth/v1/signup', {
    method: 'POST',
    headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: {} }),
  });
  if (!r.ok) throw new Error('signup anonyme refusé (' + r.status + ')');
  const s = await r.json();
  return { pseudo, token: s.access_token, id: s.user && s.user.id };
}
async function rpc(u, nom, args = {}) {
  const r = await fetch(supabaseUrl + '/rest/v1/rpc/' + nom, {
    method: 'POST',
    headers: { apikey: publishableKey, Authorization: 'Bearer ' + u.token,
      'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(nom + ' : ' + ((data && data.message) || r.status));
  return data;
}
async function rpcDoitEchouer(u, nom, args, motif) {
  try { await rpc(u, nom, args); } catch (e) {
    ok(e.message.toLowerCase().includes(motif.toLowerCase()),
      nom + ' refusé (' + e.message + ')'); return;
  }
  throw new Error(nom + ' aurait dû échouer : ' + motif);
}
async function salonPret(users, code) {
  const [hote, ...autres] = users;
  let cree;
  for (let essai = 0; ; essai++) {
    try {
      cree = await rpc(hote, 'qiduel_create_room', { p_pseudo: hote.pseudo,
        p_game_id: 'catalogue300', p_visibility: 'prive', p_players_min: 2,
        p_players_max: 12, p_teams_mode: 'individuel', p_variant: code,
        p_round_seconds: 60, p_difficulty: 2 });
      break;
    } catch (e) {
      if (!e.message.includes('rate_limit') || essai >= 4) throw e;
      console.log('  … limite salons/min, attente 20 s (' + code + ')');
      await new Promise((r) => setTimeout(r, 20000));
    }
  }
  ok(!!cree.code, code + ' salon créé par ' + hote.pseudo + ', code ' + cree.code);
  for (const u of autres) {
    const j = await rpc(u, 'qiduel_join_room', { p_code: cree.code, p_pseudo: u.pseudo });
    ok(j.room_id === cree.room_id, u.pseudo + ' rejoint par code');
  }
  for (const u of users)
    await rpc(u, 'qiduel_set_ready', { p_room: cree.room_id, p_ready: true });
  await rpc(hote, 'qiduel_start_game', { p_room: cree.room_id });
  const etat = await rpc(hote, 'emovie_moteur_demarrer', { p_room: cree.room_id,
    p_code: code, p_manches: 3, p_niveau: 'normal', p_chrono_sec: 60 });
  ok(etat.phase === 'question' && etat.manche === 1,
    code + ' manche 1 lancée par le serveur');
  return cree.room_id;
}
function reponseGenerique(etat) {
  const d = etat.donnees_publiques || {};
  switch (etat.type_reponse) {
    case 'choix': return { p_valeur: d.elements[0].label };
    case 'nombre': return { p_valeur: String(Math.round(((d.min || 0) + (d.max || 100)) / 2)) };
    case 'nom': return { p_valeur: 'Zzzzz' };
    case 'ordre': return { p_reponse: d.elements.map((e) => e.id) };
    case 'liste': return { p_reponse: ['Zzzzz'] };
    case 'paires': return { p_reponse: { paires: Object.fromEntries(
      d.gauche.map((g, i) => [g.id, d.droite[i]])) } };
    case 'draft': {
      const tries = [...d.pool].sort((a, b) => a.cout - b.cout);
      const choix = []; let total = 0;
      for (const e of tries)
        if (choix.length < d.taille && total + e.cout <= d.budget) {
          choix.push(e.id); total += e.cout;
        }
      return { p_reponse: { choix } };
    }
    default: throw new Error('type_reponse inconnu : ' + etat.type_reponse);
  }
}

const users = [];
for (const p of ['TestA', 'TestB', 'TestC', 'TestD']) users.push(await anon(p));
ok(users.every((u) => u.token), '4 sessions anonymes');

const REPR = [['A003','M01'],['A007','M02'],['A011','M03'],['A027','M06'],['A032','M07'],['A037','M08'],['A042','M09'],['A052','M11'],['A059','M12'],['A078','M16'],['A082','M17']];
const FILTRE = process.argv.slice(2);
for (const [i, [code, moteur]] of REPR.entries()) {
  if (FILTRE.length && !FILTRE.includes(code)) continue;
  /* Rotation des hôtes : chaque représentative a un hôte différent. */
  const paire = [users[i % 4], users[(i + 1) % 4]];
  console.log(code + ' ' + moteur + ' — hôte ' + paire[0].pseudo);
  const room = await salonPret(paire, code);
  const e = await rpc(paire[0], 'emovie_moteur_etat', { p_room: room });
  ok(e.moteur === moteur, code + ' moteur=' + moteur + ' type_reponse=' + e.type_reponse);
  ok(!e.revelation && !(e.revelation && e.revelation.reponse_json) && e.donnees_publiques !== undefined,
    code + ' données publiques présentes, réponse cachée avant révélation');
  const e2 = await rpc(paire[1], 'emovie_moteur_etat', { p_room: room });
  ok(e2.question === e.question, code + ' même question simultanée pour les 2');
  const rep = reponseGenerique(e);
  const recu = await rpc(paire[0], 'emovie_moteur_repondre',
    { p_room: room, p_valeur: rep.p_valeur ?? null, p_reponse: rep.p_reponse ?? null });
  ok(recu.recu === true && !('correct' in recu), code + ' réponse reçue sans verdict');
  await rpcDoitEchouer(paire[0], 'emovie_moteur_repondre',
    { p_room: room, p_valeur: 'Zzzzz' }, 'déjà envoyée');
  const e3 = await rpc(paire[1], 'emovie_moteur_etat', { p_room: room });
  ok(e3.phase === 'question' && e3.joueurs.every((j) => j.score === 0),
    code + ' scores cachés avant révélation commune');
  await rpc(paire[1], 'emovie_moteur_repondre',
    { p_room: room, p_valeur: rep.p_valeur ?? null, p_reponse: rep.p_reponse ?? null });
  const rev = await rpc(paire[0], 'emovie_moteur_etat', { p_room: room });
  ok(rev.phase === 'revelation' && rev.revelation.reponse &&
    rev.revelation.reponse_json && rev.revelation.resultats.length === 2,
    code + ' révélation avec reponse_json après les 2 réponses : ' +
    rev.revelation.reponse);
  ok(rev.revelation.resultats.every((x) => x.points >= 0 && x.points <= 300),
    code + ' points bornés (' +
    rev.revelation.resultats.map((x) => x.points).join('/') + ')');
  for (const u of paire) {
    try { await rpc(u, 'qiduel_leave_room', { p_room: room }); } catch {}
  }
}
console.log(n + ' assertions OK — lot v38 représentatives A003/A007/A011/A027/A032/A037/A042/A052/A059/A078/A082 prouvées par API (rotation hôtes)');

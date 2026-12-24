'use strict';
/* QIDUEL PROMPT 009 — XP, niveaux, univers, badges, titres, missions,
   récompenses, inventaire. Local réel depuis résultats validés uniquement,
   synchronisé avec le compte quand il répond, jamais de faux gain. */
const QIDUEL_PROG = (() => {
  const UNIVERS = { football:{nom:'Football',icone:'⚽'}, anime:{nom:'Anime & Manga',icone:'⭐'}, cinema:{nom:'Cinéma & Séries',icone:'🎬'} };
  const PLAFOND_JOUR = 400, PLAFOND_PARTIE = 120;
  /* Seuils croissants : niveau n à 100*(n-1)^2 XP, titres par palier. */
  const TITRES_NIVEAU = [[1,'Recrue'],[2,'Duelliste'],[3,'Challenger'],[5,'Stratège'],[7,'Visionnaire'],[10,'Champion'],[14,'Maître du Quiz'],[18,'Légende eMovie'],[25,'Mythe vivant']];
  /* Coercitions défensives : une valeur restaurée (chaîne, NaN, Infinity)
     ne doit jamais bloquer ni fausser le calcul. */
  const nombre = (v, defaut = 0) => { const n = Number(v); return Number.isFinite(n) ? n : defaut; };
  const entier = (v, min, max, defaut = min) => Math.min(max, Math.max(min, Math.floor(nombre(v, defaut))));
  const objet = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const tableau = v => Array.isArray(v) ? v : [];
  const chaine = (v, max = 200) => typeof v === 'string' ? v.slice(0, max) : '';
  const dateValide = v => { if (v == null || v === '' || typeof v === 'boolean') return null;
    const d = v instanceof Date ? new Date(v.getTime()) : new Date(v); return Number.isFinite(d.getTime()) ? d : null; };
  const seuil = n => 100 * Math.pow(entier(n, 1, 100000, 1) - 1, 2);
  /* Forme fermée (pas de boucle) : xp = Infinity ou énorme reste borné. */
  function niveau(xp){ const x = Math.max(0, nombre(xp));
    return Math.min(999, Math.floor(Math.sqrt(x / 100)) + 1); }
  function titreNiveau(n){ const niv = entier(n, 1, 999, 1); let t = TITRES_NIVEAU[0][1];
    TITRES_NIVEAU.forEach(([p, nom]) => { if (niv >= p) t = nom; }); return t; }
  function progressionNiveau(xpBrut){ const xp = Math.max(0, nombre(xpBrut));
    const n = niveau(xp), a = seuil(n), b = seuil(n + 1);
    return { niveau:n, titre:titreNiveau(n), xp, seuilActuel:a, seuilSuivant:b,
      manquant:Math.max(0, b - xp),
      pct:Math.min(100, Math.max(0, Math.round(100 * (xp - a) / Math.max(1, b - a)))) }; }
  const niveauUnivers = xp => niveau(Math.max(0, nombre(xp)) / 2);

  /* XP d'une partie validée : participation + issue + performance + difficulté,
     rendement décroissant si même jeu répété le même jour, plafond journalier. */
  function calculerXP(ctxBrut){
    const ctx = objet(ctxBrut);
    const issue = ctx.issue, diff = entier(ctx.difficulte, 1, 3, 1);
    const serie = Math.max(0, nombre(ctx.serie)), dureeMs = Math.max(0, nombre(ctx.dureeMs));
    let xp = 15 + (issue === 'victoire' ? 35 : issue === 'egalite' ? 18 : 5);
    xp += Math.min(25, Math.round(Math.max(0, nombre(ctx.score)) / 20));     // performance plafonnée
    xp += (diff - 1) * 10;                                                   // difficulté
    if (ctx.decouverte) xp += 20;                                            // nouveau mini-jeu
    if (ctx.avecAmis) xp += 10;                                              // défi entre amis
    if (serie >= 3) xp += Math.min(20, serie * 3);                           // série
    if (dureeMs > 0 && dureeMs < 5000) xp = Math.round(xp / 2);              // partie éclair suspecte
    const repetitions = Math.max(0, nombre(ctx.repetitionsJour));
    xp = Math.round(xp * Math.pow(0.7, Math.min(6, repetitions)));          // anti-farming
    xp = Math.min(PLAFOND_PARTIE, Math.max(0, xp));
    const resteJour = Math.max(0, PLAFOND_JOUR - Math.max(0, nombre(ctx.xpJour)));
    return Math.min(xp, resteJour);
  }

  /* Badges configurables : condition = fonction des stats + historique. */
  const BADGES = [
    ['premiere-victoire','Première victoire','🏆','performance','commun','Gagner 1 partie',s=>s.victoires>=1],
    ['dix-victoires','Dix victoires','🔟','performance','rare','Gagner 10 parties',s=>s.victoires>=10],
    ['cent-parties','Cent parties','💯','progression','epique','Jouer 100 parties',s=>s.parties>=100],
    ['serie-5','Série de cinq','🔥','performance','rare','5 victoires de suite',s=>s.meilleureSerie>=5],
    ['expert-football','Expert football','⚽','collection','rare','10 parties football',s=>(s.parUnivers.football||0)>=10],
    ['maitre-animes','Maître des animes','🥷','collection','rare','10 parties anime',s=>(s.parUnivers.anime||0)>=10],
    ['cinephile','Cinéphile confirmé','🎬','collection','rare','10 parties cinéma',s=>(s.parUnivers.cinema||0)>=10],
    ['champion-bluff','Champion du bluff','🎭','competition','epique','Gagner L’imposteur', (s,h)=>h.some(x=>x.jeuId==='imposteur'&&x.issue==='victoire')],
    ['stratege','Stratège','🧠','competition','rare','Gagner Meilleur trio', (s,h)=>h.some(x=>x.jeuId==='meilleur-trio'&&x.issue==='victoire')],
    ['polyvalent','Joueur polyvalent','🌌','collection','rare','Jouer dans les 3 univers',s=>Object.keys(s.parUnivers).length>=3],
    ['invincible','Invincible','🛡️','performance','legendaire','10 victoires de suite',s=>s.meilleureSerie>=10],
    ['explorateur','Explorateur','🧭','progression','commun','Tester 3 jeux différents',s=>Object.keys(s.parJeu).length>=3],
    ['niveau-5','Niveau 5','👑','progression','rare','Atteindre le niveau 5',s=>s.niveau>=5],
    ['premier-duel','Premier duel','⚔️','social','commun','Jouer 1 partie',s=>s.parties>=1],
    ['social','Âme sociale','👥','social','rare','Jouer avec 5 adversaires différents',(s,h)=>new Set(h.map(x=>x.id)).size>=5&&s.parties>=5],
    ['evenement','Participant événement','🎉','evenements','epique','Terminer une mission spéciale',(s,h,e)=>!!(e&&e.missionsSpeciales>=1)],
  ].map(([id,nom,icone,categorie,rarete,condition,test])=>({id,nom,icone,categorie,rarete,condition,test}));
  function statsSaines(stats){ const s = objet(stats);
    return { ...s, parties:Math.max(0, nombre(s.parties)), victoires:Math.max(0, nombre(s.victoires)),
      meilleureSerie:Math.max(0, nombre(s.meilleureSerie)), niveau:entier(s.niveau, 1, 999, 1),
      parUnivers:objet(s.parUnivers), parJeu:objet(s.parJeu) }; }
  const historiqueSain = h => tableau(h).filter(x => x && typeof x === 'object');
  function badges(stats, historique = [], extra = {}){
    return BADGES.filter(b => b.test(statsSaines(stats), historiqueSain(historique), objet(extra))); }

  const TITRES = [
    ['stratege','Le Stratège','Atteindre le niveau 5',s=>s.niveau>=5],
    ['visionnaire','Le Visionnaire','Atteindre le niveau 7',s=>s.niveau>=7],
    ['connaisseur','Le Connaisseur','Jouer 25 parties',s=>s.parties>=25],
    ['detectif','Le Détective','Gagner L’imposteur',(s,h)=>h.some(x=>x.jeuId==='imposteur'&&x.issue==='victoire')],
    ['champion','Le Champion','Gagner 10 parties',s=>s.victoires>=10],
    ['collectionneur','Le Collectionneur','Débloquer 6 badges',(s,h,e)=>(e.badges||0)>=6],
    ['maitre-quiz','Le Maître du Quiz','Atteindre le niveau 10',s=>s.niveau>=10],
  ].map(([id,nom,condition,test])=>({id,nom,condition,test}));
  function titres(stats, historique = [], extra = {}){
    const s = statsSaines(stats), h = historiqueSain(historique), e = objet(extra);
    return TITRES.map(t => ({...t, debloque: !!t.test(s, h, e)})); }

  /* Missions : progression calculée depuis l'historique daté + actions. */
  const jourCle = d => { const x = dateValide(d); return x ? x.toISOString().slice(0, 10) : ''; };
  function semaineCle(d){ const src = dateValide(d); if (!src) return '';
    const x = new Date(Date.UTC(src.getUTCFullYear(), src.getUTCMonth(), src.getUTCDate()));
    const j = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - j); return 'S' + jourCle(x); }
  const MISSIONS = [
    ['quot-3-parties','quotidienne','Jouer 3 parties',3,30,(h)=>h.length],
    ['quot-1-victoire','quotidienne','Gagner 1 partie',1,25,(h)=>h.filter(x=>x.issue==='victoire').length],
    ['quot-2-jeux','quotidienne','Tester 2 mini-jeux différents',2,25,(h)=>new Set(h.map(x=>x.jeuId)).size],
    ['quot-inviter','quotidienne','Inviter un ami',1,15,(h,a)=>a.invitations||0],
    ['hebdo-5-victoires','hebdomadaire','Remporter 5 victoires',5,80,(h)=>h.filter(x=>x.issue==='victoire').length],
    ['hebdo-3-univers','hebdomadaire','Découvrir les 3 univers',3,70,(h)=>new Set(h.map(x=>x.univers)).size],
    ['hebdo-equipe','hebdomadaire','Parties à 4 joueurs ou plus',2,60,(h)=>h.filter(x=>(x.joueurs||0)>=4).length],
    ['spec-serie-3','speciale','Série de 3 victoires',3,100,(h)=>{let m=0,c=0;[...h].reverse().forEach(x=>{c=x.issue==='victoire'?c+1:0;m=Math.max(m,c);});return m;}],
    ['spec-badge','speciale','Débloquer un badge',1,50,(h,a)=>a.badges||0],
  ].map(([id,type,nom,objectif,xp,mesure])=>({id,type,nom,objectif,xp,mesure}));
  function missions(historique = [], actions = {}, maintenant = new Date()){
    const quand = dateValide(maintenant) || new Date();
    const jour = jourCle(quand), sem = semaineCle(quand);
    const hist = historiqueSain(historique), act = objet(actions);
    return MISSIONS.map(m => {
      const periode = m.type === 'quotidienne' ? jour : m.type === 'hebdomadaire' ? sem : 'speciale';
      const h = hist.filter(x => { const d = jourCle(x.date);
        return m.type === 'quotidienne' ? d === jour
          : m.type === 'hebdomadaire' ? (d !== '' && semaineCle(x.date) === sem) : true; });
      const progres = Math.min(m.objectif, Math.max(0, nombre(m.mesure(h, act))));
      return { id:m.id, type:m.type, nom:m.nom, objectif:m.objectif, xp:m.xp, periode, progres, terminee:progres >= m.objectif };
    });
  }

  const RECOMPENSES_NIVEAU = { 2:'Avatar rare débloqué', 3:'Cadre Lime victoire', 4:'Avatar épique débloqué', 5:'Cadre Or légende + titre Le Stratège', 6:'Avatar légendaire Buteur', 7:'Titre Le Visionnaire', 10:'Titre Le Maître du Quiz' };
  function etatInitial(){ return { titreEquipe:'', missionsReclamees:[], actions:{invitations:0}, journalXP:[] }; }
  /* Réparation d'un état restauré : les champs valides sont conservés,
     les formes cassées sont coercées ou écartées entrée par entrée. */
  function reparerEtat(brut){
    const e = objet(brut), base = etatInitial();
    const reclamees = [...new Set(tableau(e.missionsReclamees)
      .filter(x => typeof x === 'string' && x).map(x => x.slice(0, 120)))].slice(0, 2000);
    const journalXP = tableau(e.journalXP)
      .filter(j => j && typeof j === 'object' && Number.isFinite(Number(j.xp)))
      .map(j => ({ ...j, date: dateValide(j.date) ? new Date(j.date).toISOString() : new Date(0).toISOString(),
        xp: Math.max(-100000, Math.min(100000, Number(j.xp))), raison: chaine(j.raison, 80) }))
      .slice(0, 2000);
    return { ...base, ...e,
      titreEquipe: chaine(e.titreEquipe, 60), missionsReclamees: reclamees,
      actions: { ...base.actions, ...objet(e.actions),
        invitations: entier(objet(e.actions).invitations, 0, 1000000, 0) },
      journalXP };
  }
  function restaurer(json){
    try { const e = JSON.parse(json);
      return (e && typeof e === 'object' && !Array.isArray(e)) ? reparerEtat(e) : etatInitial();
    } catch { return etatInitial(); }
  }
  /* Réclame les missions terminées une seule fois par période, XP bonus journalisé. */
  function reclamerMissions(etat, liste){
    if (!etat || typeof etat !== 'object') return { xp:0, nouvelles:[] };
    Object.assign(etat, reparerEtat(etat));
    let xp = 0; const nouvelles = [];
    tableau(liste).forEach(m => { if (!m || typeof m !== 'object' || !m.id) return;
      const cle = String(m.id).slice(0, 80) + '|' + String(m.periode || '').slice(0, 40);
      const gain = Math.max(0, Math.min(100000, nombre(m.xp)));
      if (m.terminee && !etat.missionsReclamees.includes(cle)) {
        etat.missionsReclamees.push(cle); xp += gain; nouvelles.push(m); } });
    if (xp) etat.journalXP.unshift({ date:new Date().toISOString(), xp, raison:'missions' });
    return { xp, nouvelles };
  }
  function xpBonus(etat){ const e = objet(etat);
    return tableau(e.journalXP).reduce((a, j) =>
      a + (j && typeof j === 'object' ? Math.max(-100000, Math.min(100000, nombre(j.xp))) : 0), 0); }
  function xpUnivers(historique = []){ const u = { football:0, anime:0, cinema:0 };
    historiqueSain(historique).forEach(h => {
      if (u[h.univers] !== undefined) u[h.univers] += Math.max(0, nombre(h.xp)); }); return u; }

  const api = { UNIVERS, PLAFOND_JOUR, PLAFOND_PARTIE, seuil, niveau, titreNiveau, progressionNiveau,
    niveauUnivers, calculerXP, BADGES, badges, TITRES, titres, MISSIONS, missions, jourCle, semaineCle,
    RECOMPENSES_NIVEAU, etatInitial, reparerEtat, restaurer, reclamerMissions, xpBonus, xpUnivers };
  if (typeof document === 'undefined') return api;

  /* ---------- UI navigateur ---------- */
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const CLE = 'qiduel-progression-v1';
  let brut = null; try { brut = localStorage.getItem(CLE); } catch {}
  let etat = restaurer(brut || 'null');
  /* Quarantaine : si le contenu stocké est illisible ou d'une forme
     inconnue, on en garde une copie avant toute réécriture réparée. */
  try { const lu = JSON.parse(brut || 'null');
    if (brut && (!lu || typeof lu !== 'object' || Array.isArray(lu)))
      localStorage.setItem(CLE + ':quarantaine', brut);
  } catch { try { if (brut) localStorage.setItem(CLE + ':quarantaine', brut); } catch {} }
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(etat)); return true; }
    catch { return false; } };
  function contexte(){
    const S = window.QIDUEL_SOCIAL;
    const socBrut = S ? S.etat() : null;
    const soc = { historique: tableau(socBrut && socBrut.historique),
      profil: objet(socBrut && socBrut.profil) };
    const stBrut = S ? S.stats(soc.historique) : null;
    const st = { xp:0, niveau:1, parties:0, victoires:0, parJeu:{}, parUnivers:{}, meilleureSerie:0,
      ...objet(stBrut) };
    st.parJeu = objet(st.parJeu); st.parUnivers = objet(st.parUnivers);
    const xpTotal = Math.max(0, nombre(st.xp)) + xpBonus(etat);
    const bd = badges({...st, niveau:niveau(xpTotal)}, soc.historique, { missionsSpeciales: etat.missionsReclamees.filter(c => c.startsWith('spec-')).length });
    return { soc, st, xpTotal, bd };
  }
  function apresResultat(){
    const { soc, st, xpTotal, bd } = contexte();
    const liste = missions(soc.historique, { invitations: etat.actions.invitations || 0, badges: bd.length });
    const rec = reclamerMissions(etat, liste); sauver();
    if (rec.nouvelles.length && window.QIDUEL_NOTIFS) rec.nouvelles.forEach(m =>
      window.QIDUEL_NOTIFS.recevoir({ type:'defi-termine', cle:'mission|' + m.id + '|' + m.periode,
        titre:'Mission terminée : ' + m.nom, texte:'+' + m.xp + ' XP bonus.', action:{ kind:'ouvrir-profil' } }));
    return { xpTotal: xpTotal + rec.xp, missions: rec.nouvelles };
  }
  function ouvrirProgression(){
    let f = $('#feuille-progression');
    if (!f) { f = document.createElement('section'); f.className = 'feuille feuille-large'; f.id = 'feuille-progression';
      f.setAttribute('aria-labelledby', 't-progression'); document.body.appendChild(f); }
    const { soc, st, xpTotal, bd } = contexte();
    const p = progressionNiveau(xpTotal), xu = xpUnivers(soc.historique);
    const liste = missions(soc.historique, { invitations: etat.actions.invitations || 0, badges: bd.length });
    const tt = titres({...st, niveau:p.niveau}, soc.historique, { badges: bd.length });
    const avatars = tableau(window.QIDUEL_SOCIAL && window.QIDUEL_SOCIAL.AVATARS)
      .filter(a => a && typeof a === 'object');
    const cadres = tableau(window.QIDUEL_SOCIAL && window.QIDUEL_SOCIAL.CADRES)
      .filter(c => c && typeof c === 'object');
    const filtre = f.dataset.filtre || 'tout';
    const inv = [
      ...bd.map(b => ({ type:'badges', icone:b.icone, nom:b.nom, detail:b.categorie + ' · ' + b.rarete, ok:true })),
      ...BADGES.filter(b => !bd.some(x => x.id === b.id)).map(b => ({ type:'badges', icone:'🔒', nom:b.nom, detail:b.condition, ok:false })),
      ...tt.map(t => ({ type:'titres', icone:'🏷️', nom:t.nom, detail:t.debloque ? (etat.titreEquipe === t.id ? 'Équipé' : 'Débloqué') : t.condition, ok:t.debloque, titreId:t.id })),
      ...avatars.map(a => ({ type:'avatars', icone:a.icone, nom:a.nom, detail:a.categorie + ' · ' + a.rarete + (p.niveau >= a.niveau ? '' : ' · niveau ' + a.niveau), ok:p.niveau >= a.niveau })),
      ...cadres.map(c => ({ type:'cadres', icone:'🖼️', nom:'Cadre ' + c.nom, detail:p.niveau >= c.niveau ? 'Disponible' : 'Niveau ' + c.niveau, ok:p.niveau >= c.niveau })),
    ].filter(x => filtre === 'tout' || x.type === filtre);
    f.innerHTML = `<h2 id="t-progression">⭐ Progression</h2>
      <div class="prog-hero"><b>Niveau ${p.niveau} · ${esc(p.titre)}</b><span>${xpTotal} XP · encore ${p.manquant} XP pour le niveau ${p.niveau + 1}</span>
      <div class="prog-barre" role="progressbar" aria-valuenow="${p.pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p.pct}%"></i></div>
      ${RECOMPENSES_NIVEAU[p.niveau + 1] ? `<small>Prochaine récompense : ${esc(RECOMPENSES_NIVEAU[p.niveau + 1])}</small>` : ''}</div>
      <h3>Univers</h3><div class="profil-stats">${Object.entries(UNIVERS).map(([id, u]) =>
        `<div><b>${u.icone} Niv. ${niveauUnivers(xu[id])}</b><span>${u.nom} · ${xu[id]} XP</span></div>`).join('')}</div>
      <h3>Missions</h3>${liste.map(m => `<div class="ami-ligne"><span>${m.terminee ? '✅' : '🎯'} <b>${esc(m.nom)}</b> <small>${m.type} · ${m.progres}/${m.objectif} · +${m.xp} XP</small></span></div>`).join('')}
      <h3>Collection & inventaire</h3>
      <div class="chips">${['tout','badges','titres','avatars','cadres'].map(x =>
        `<button type="button" class="chip" data-filtre-inv="${x}" ${filtre === x ? 'aria-current="true"' : ''}>${x}</button>`).join('')}</div>
      <div class="avatar-galerie">${inv.map(x => `<button type="button" ${x.titreId && x.ok ? `data-equiper-titre="${esc(x.titreId)}"` : 'disabled'} class="${x.ok ? 'choisi' : ''}"><span>${esc(x.icone)}</span><b>${esc(x.nom)}</b><small>${esc(x.detail)}</small></button>`).join('')}</div>
      <section class="compte-carte prog-sync">
        <div class="compte-haut"><h3>☁️ Progression synchronisée</h3><span class="compte-etat ${window.EMOVIE_COMPTE?.etat().snapshot?'ok':'invite'}">${window.EMOVIE_COMPTE?.etat().snapshot?'À jour':'Sur cet appareil'}</span></div>
        <p>Ta progression se synchronise avec ton compte quand tu es en ligne. Hors ligne, elle est gardée sur cet appareil puis envoyée dès le retour du réseau${window.EMOVIE_COMPTE&&window.EMOVIE_COMPTE.fileProgression().length?' · '+window.EMOVIE_COMPTE.fileProgression().length+' résultat(s) en attente d’envoi':''}.</p>
        <p class="salon-note">XP gagnée uniquement depuis des parties validées, plafonds anti-farming actifs. Aucune récompense fondamentale payante.</p>
        <button class="btn-partie" type="button" data-sync-progression>🔄 Synchroniser ma progression</button>
      </section>
      <button class="fermer" type="button" data-fermer-progression>Fermer</button>`;
    if (window.ouvrirFeuille) window.ouvrirFeuille('feuille-progression');
    else { f.classList.add('ouvert'); $('#fond')?.classList.add('ouvert'); }
    f.querySelector('[data-fermer-progression]').onclick = () => { f.classList.remove('ouvert'); $('#fond')?.classList.remove('ouvert'); };
    f.querySelector('[data-sync-progression]').onclick = async (e) => {
      const b = e.currentTarget; if (b.disabled) return; b.disabled = true;
      try {
        const C = window.EMOVIE_COMPTE;
        if (!C) { window.toast?.('Synchronisation bientôt disponible'); return; }
        const rp = await C.synchroniserProgression();
        const r = await C.synchroniser({ force: true });
        window.toast?.(r.ok && rp.ok ? 'Progression synchronisée' : (rp.ok ? r.message : rp.message));
        ouvrirProgression();
      } finally { b.disabled = false; }
    };
    f.querySelectorAll('[data-filtre-inv]').forEach(b => b.onclick = () => { f.dataset.filtre = b.dataset.filtreInv; ouvrirProgression(); });
    f.querySelectorAll('[data-equiper-titre]').forEach(b => b.onclick = () => {
      etat.titreEquipe = etat.titreEquipe === b.dataset.equiperTitre ? '' : b.dataset.equiperTitre; sauver(); ouvrirProgression();
      window.toast?.(etat.titreEquipe ? 'Titre équipé sur ton profil' : 'Titre retiré'); });
  }
  api.ouvrirProgression = ouvrirProgression; api.apresResultat = apresResultat; api.etat = () => etat;
  api.noterInvitation = () => { etat.actions = objet(etat.actions);
    etat.actions.invitations = entier(etat.actions.invitations, 0, 1000000, 0) + 1; sauver(); apresResultat(); };
  return api;
})();
if (typeof window !== 'undefined') window.QIDUEL_PROG = QIDUEL_PROG;
if (typeof module !== 'undefined' && module.exports) module.exports = QIDUEL_PROG;

'use strict';
/* QIDUEL PROMPT 010 — ranking, classements, saisons, tournois, défis.
   Local réel depuis résultats validés sur l'appareil, classement mondial
   synchronisé via le compte (compte-online.js). Aucun faux joueur :
   si le mondial ne répond pas, repli local dit clairement. */
const QIDUEL_COMP = (() => {
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const objet = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const tableau = v => Array.isArray(v) ? v : [];
  const nombre = (v, defaut = 0) => { const n = Number(v); return Number.isFinite(n) ? n : defaut; };
  const entier = (v, min, max, defaut) => Math.min(max, Math.max(min, Math.floor(nombre(v, defaut))));
  const chaine = (v, max = 80) => typeof v === 'string' ? v.slice(0, max) : '';
  const dateValide = v => { if (v == null || v === '' || typeof v === 'boolean') return null;
    const d = v instanceof Date ? new Date(v.getTime()) : new Date(v); return Number.isFinite(d.getTime()) ? d : null; };
  const DIVISIONS = [
    ['Bronze','🥉',0],['Argent','🥈',1100],['Or','🥇',1250],['Platine','💠',1400],
    ['Diamant','💎',1550],['Élite','👑',1700],['Légende','🌌',1850]];
  const SPECIALITES = {
    football:['Expert en statistiques','Spécialiste des joueurs','Maître tacticien','Expert des clubs et compétitions'],
    anime:['Expert des personnages','Connaisseur des univers','Maître des techniques','Spécialiste des transformations'],
    cinema:['Expert cinéma','Connaisseur des séries','Maître des citations','Spécialiste des acteurs']};
  const SPEC_PAR_CATEGORIE = {
    'Statistiques':'Expert en statistiques','Joueurs mystères':'Spécialiste des joueurs','Quiz football':'Spécialiste des joueurs',
    'Tactique et composition':'Maître tacticien','Défis et duels':'Maître tacticien','Classements':'Maître tacticien',
    'Clubs et compétitions':'Expert des clubs et compétitions','Mercato et transferts':'Expert des clubs et compétitions',
    'Carrière et parcours':'Spécialiste des joueurs','Jeux de bluff':'Maître tacticien',
    'Personnages mystères':'Expert des personnages','Quiz anime':'Expert des personnages','Comparaisons':'Expert des personnages',
    'Univers et organisations':'Connaisseur des univers','Culture manga':'Connaisseur des univers','Défis de mémoire':'Connaisseur des univers',
    'Pouvoirs et capacités':'Maître des techniques','Combats imaginaires':'Maître des techniques','Transformations':'Spécialiste des transformations',
    'Quiz cinéma':'Expert cinéma','Films et séries':'Expert cinéma','Scènes cultes':'Expert cinéma','Classements cinéma':'Expert cinéma',
    'Personnages mystères cinéma':'Expert cinéma','Citations et répliques':'Maître des citations','Défis de mémoire cinéma':'Maître des citations',
    'Acteurs et réalisateurs':'Spécialiste des acteurs'};
  function specialite(jeu){ if(!jeu) return null;
    if(jeu.univers==='cinema'&&jeu.categorie==='Classements') return 'Expert cinéma';
    if(jeu.univers==='cinema'&&jeu.categorie==='Personnages mystères') return 'Expert cinéma';
    if(jeu.univers==='cinema'&&jeu.categorie==='Défis de mémoire') return 'Maître des citations';
    if(jeu.univers==='anime'&&jeu.categorie==='Classements') return 'Maître des techniques';
    if(jeu.univers==='anime'&&jeu.categorie==='Jeux de bluff') return 'Expert des personnages';
    return SPEC_PAR_CATEGORIE[jeu.categorie] || (SPECIALITES[jeu.univers]||[])[0] || null; }
  function division(pointsBrut){
    const points = Math.max(0, Math.min(1000000, nombre(pointsBrut, 1000)));
    let d = DIVISIONS[0], idx = 0;
    DIVISIONS.forEach((x,i)=>{ if(points>=x[2]){d=x;idx=i;} });
    const suivant = DIVISIONS[idx+1] || null;
    const bas = d[2], haut = suivant ? suivant[2] : bas + 150;
    const palier = points>=1850 ? 'I' : ['III','II','I'][Math.min(2,Math.floor(3*Math.max(0,points-bas)/Math.max(1,haut-bas)))];
    return { nom:d[0], icone:d[1], palier, seuil:bas, suivant:suivant?suivant[0]:null,
      pointsManquants:suivant?Math.max(0,suivant[2]-points):0,
      pct:Math.min(100,Math.round(100*Math.max(0,points-bas)/Math.max(1,haut-bas))) };
  }
  const saisonPour = (date=new Date()) => {
    const d = dateValide(date) || new Date(); const debut = new Date('2026-12-23T00:00:00');
    const numero = Math.max(1, Math.floor((d-debut)/(70*864e5))+1);
    const s = new Date(debut.getTime()+(numero-1)*70*864e5), f = new Date(s.getTime()+70*864e5-1);
    return { id:'saison-'+numero, numero, nom:'Saison '+numero+' · Arène inaugurale', theme:'Corail contre cyan',
      debut:s.toISOString(), fin:f.toISOString(),
      objectifs:['Jouer 10 parties classées','Atteindre la division Argent','Gagner dans les 3 univers'],
      recompenses:['Titre de saison','Cadre de saison','Badge saisonnier selon division'] };
  };
  function etatInitial(){ return { version:1, joueurs:{}, resultats:[], equipes:{}, confrontations:{},
    tournois:[], defis:[], file:[], signalements:[], archivesSaisons:[], saisonId:saisonPour().id, seq:0 }; }
  function reparerCompteur(brut){
    const c = objet(brut);
    return { ...c, points:Math.max(0, Math.min(1000000, nombre(c.points, 1000))),
      victoires:entier(c.victoires, 0, 1000000, 0), parties:entier(c.parties, 0, 1000000, 0) };
  }
  function reparerCompteurs(brut){
    const out = {};
    Object.entries(objet(brut)).slice(0, 500).forEach(([k, v]) => {
      if (chaine(k, 80)) out[chaine(k, 80)] = reparerCompteur(v); });
    return out;
  }
  function reparerJoueur(brut, pseudoDefaut){
    const j = objet(brut);
    return { ...j,
      pseudo: chaine(j.pseudo, 20).trim() || chaine(pseudoDefaut, 20).trim() || 'Joueur',
      avatar: chaine(j.avatar, 16) || '⚔️', niveau: entier(j.niveau, 1, 999, 1),
      points: Math.max(0, Math.min(1000000, nombre(j.points, 1000))),
      victoires: entier(j.victoires, 0, 1000000, 0),
      defaites: entier(j.defaites, 0, 1000000, 0),
      egalites: entier(j.egalites, 0, 1000000, 0),
      parties: entier(j.parties, 0, 1000000, 0),
      abandon: entier(j.abandon, 0, 1000000, 0),
      parUnivers: reparerCompteurs(j.parUnivers), parJeu: reparerCompteurs(j.parJeu),
      specialites: reparerCompteurs(j.specialites),
      evolution: tableau(j.evolution).filter(x => x && typeof x === 'object')
        .map(x => ({ date: dateValide(x.date) ? new Date(x.date).toISOString() : new Date(0).toISOString(),
          points: Math.max(0, nombre(x.points, 1000)), delta: nombre(x.delta) })).slice(-50),
      meilleurRang: j.meilleurRang == null ? null : entier(j.meilleurRang, 1, 1000000, 1),
      serie: entier(j.serie, 0, 1000000, 0),
      meilleureSerie: entier(j.meilleureSerie, 0, 1000000, 0) };
  }
  /* Classement normalisé : score chaîne coercé, rang absent/invalide
     dérivé de la position (le classement est déjà ordonné). */
  function classementSain(classement){
    return tableau(classement).filter(c => c && typeof c === 'object'
        && chaine(c.pseudo, 20).trim())
      .map((c, i, arr) => ({ ...c, pseudo: chaine(c.pseudo, 20).trim(),
        score: nombre(c.score, NaN),
        rang: entier(c.rang, 1, Math.max(1, arr.length), i + 1) }));
  }
  function reparerEtat(brut){
    const e = objet(brut), base = etatInitial();
    const joueurs = {};
    Object.values(objet(e.joueurs)).slice(0, 2000).forEach(j => {
      if (!j || typeof j !== 'object') return;
      const r = reparerJoueur(j);
      if (!joueurs[norm(r.pseudo)]) joueurs[norm(r.pseudo)] = r;
    });
    const resultats = tableau(e.resultats)
      .filter(r => r && typeof r === 'object' && chaine(r.id, 120)
        && classementSain(r.classement).length >= 2)
      .map(r => ({ ...r, id: chaine(r.id, 120), jeuId: chaine(r.jeuId, 80),
        jeuNom: chaine(r.jeuNom, 80), univers: chaine(r.univers, 30) || 'football',
        date: dateValide(r.date) ? new Date(r.date).toISOString() : new Date(0).toISOString(),
        saison: chaine(r.saison, 40), classe: r.classe !== false, suspect: r.suspect === true,
        cleAffrontement: chaine(r.cleAffrontement, 300),
        classement: classementSain(r.classement).map(c => ({ ...c,
          score: Math.max(0, Math.min(100000, nombre(c.score))),
          delta: nombre(c.delta), pointsApres: Math.max(0, nombre(c.pointsApres, 1000)) })) }))
      .slice(0, 300);
    const equipes = {};
    Object.entries(objet(e.equipes)).slice(0, 200).forEach(([nom, eq]) => {
      const x = objet(eq);
      equipes[chaine(nom, 40)] = { ...x,
        points: Math.max(0, nombre(x.points, 1000)),
        victoires: entier(x.victoires, 0, 1000000, 0),
        defaites: entier(x.defaites, 0, 1000000, 0),
        egalites: entier(x.egalites, 0, 1000000, 0),
        parties: entier(x.parties, 0, 1000000, 0),
        serie: entier(x.serie, 0, 1000000, 0),
        meilleureSerie: entier(x.meilleureSerie, 0, 1000000, 0),
        joueurs: [...new Set(tableau(x.joueurs).filter(j => typeof j === 'string')
          .map(j => j.slice(0, 40)))] };
    });
    const confrontations = {};
    Object.entries(objet(e.confrontations)).slice(0, 2000).forEach(([cle, c]) => {
      const x = objet(c);
      confrontations[chaine(cle, 120)] = { a: chaine(x.a, 20), b: chaine(x.b, 20),
        parties: entier(x.parties, 0, 1000000, 0),
        victoiresA: entier(x.victoiresA, 0, 1000000, 0),
        victoiresB: entier(x.victoiresB, 0, 1000000, 0),
        egalites: entier(x.egalites, 0, 1000000, 0) };
    });
    const tournois = tableau(e.tournois).filter(t => t && typeof t === 'object' && chaine(t.id, 120))
      .map(t => ({ ...t, id: chaine(t.id, 120), nom: chaine(t.nom, 60) || 'Tournoi local',
        format: ['elimination','double','points','groupes'].includes(t.format) ? t.format : 'elimination',
        visibilite: chaine(t.visibilite, 20) || 'prive', jeuId: chaine(t.jeuId, 80),
        participants: [...new Set(tableau(t.participants)
          .filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 20)))],
        statut: chaine(t.statut, 30) || 'en-cours',
        date: dateValide(t.date) ? new Date(t.date).toISOString() : new Date(0).toISOString(),
        matchs: tableau(t.matchs).filter(m => m && typeof m === 'object').map((m, i) => ({
          ...m, id: chaine(m.id, 140) || chaine(t.id, 120) + '-m' + i,
          a: chaine(m.a, 20) || null, b: chaine(m.b, 20) || null,
          phase: chaine(m.phase, 40) || 'Tour 1',
          statut: chaine(m.statut, 30) || 'a-jouer',
          vainqueur: chaine(m.vainqueur, 20) || null, consomme: m.consomme === true })),
        points: Object.fromEntries(Object.entries(objet(t.points)).slice(0, 200)
          .map(([k, v]) => [chaine(k, 20), nombre(v)])),
        vainqueur: chaine(t.vainqueur, 20) || null,
        enAttente: tableau(t.enAttente).filter(x => typeof x === 'string')
          .map(x => x.slice(0, 20)) })).slice(0, 200);
    const defis = tableau(e.defis).filter(d => d && typeof d === 'object' && chaine(d.id, 120))
      .map(d => ({ ...d, id: chaine(d.id, 120), de: chaine(d.de, 20), contre: chaine(d.contre, 20),
        jeuId: chaine(d.jeuId, 80), variante: chaine(d.variante, 40) || 'classique',
        manches: entier(d.manches, 1, 99, 5), statut: chaine(d.statut, 30) || 'en-attente',
        vainqueur: chaine(d.vainqueur, 20) || null })).slice(0, 200);
    const enCours = (x) => (x && typeof x === 'object') ? { ...x,
      joueursAvant: tableau(x.joueursAvant).filter(j => typeof j === 'string')
        .map(j => j.slice(0, 20)),
      participants: tableau(x.participants).filter(j => typeof j === 'string')
        .map(j => j.slice(0, 20)) } : null;
    return { ...base, ...e, version: 1, joueurs, resultats, equipes, confrontations,
      tournois, defis,
      file: tableau(e.file).filter(x => x && typeof x === 'object').slice(0, 100),
      signalements: tableau(e.signalements).filter(x => x && typeof x === 'object')
        .map(x => ({ id: chaine(x.id, 120), motif: chaine(x.motif, 80),
          date: dateValide(x.date) ? new Date(x.date).toISOString() : new Date(0).toISOString(),
          statut: chaine(x.statut, 40) })).slice(0, 200),
      archivesSaisons: tableau(e.archivesSaisons)
        .filter(x => x && typeof x === 'object').slice(0, 100),
      saisonId: chaine(e.saisonId, 40) || base.saisonId,
      seq: entier(e.seq, 0, 1000000000, 0),
      assignations: Object.fromEntries(Object.entries(objet(e.assignations)).slice(0, 200)
        .filter(([, v]) => typeof v === 'string')
        .map(([k, v]) => [chaine(k, 60), chaine(v, 40)])),
      matchEnCours: enCours(e.matchEnCours), defiEnCours: enCours(e.defiEnCours) };
  }
  function restaurer(json){
    try { const e = JSON.parse(json);
      return (e && typeof e === 'object' && !Array.isArray(e)) ? reparerEtat(e) : etatInitial();
    } catch { return etatInitial(); }
  }
  /* Réparation légère en place pour les fonctions pures appelées avec un
     état restauré ou construit à la main. */
  function etatSain(etat){
    if (!etat || typeof etat !== 'object') return etatInitial();
    if (!etat.joueurs || typeof etat.joueurs !== 'object' || Array.isArray(etat.joueurs))
      etat.joueurs = {};
    ['resultats','tournois','defis','file','signalements','archivesSaisons']
      .forEach(k => { if (!Array.isArray(etat[k])) etat[k] = []; });
    ['equipes','confrontations'].forEach(k => {
      if (!etat[k] || typeof etat[k] !== 'object' || Array.isArray(etat[k])) etat[k] = {}; });
    etat.seq = entier(etat.seq, 0, 1000000000, 0);
    return etat;
  }
  function joueur(etatBrut,pseudo){
    const etat = etatSain(etatBrut);
    const nom = chaine(pseudo, 20).trim() || 'Joueur';
    const cle = norm(nom);
    etat.joueurs[cle] = reparerJoueur(etat.joueurs[cle], nom);
    return etat.joueurs[cle];
  }
  const attendu = (a,b) => 1/(1+Math.pow(10,(b-a)/400));
  function integrite(etatBrut,r){
    const etat = etatSain(etatBrut);
    if(!r||typeof r!=='object'||!chaine(r.id,120)||!Array.isArray(r.classement))
      return {ok:false,raison:'résultat incomplet'};
    const classement = classementSain(r.classement);
    if(classement.length<2 || classement.length!==r.classement.length)
      return {ok:false,raison:'résultat incomplet'};
    if(etat.resultats.some(x=>x&&x.id===r.id)) return {ok:false,raison:'résultat déjà enregistré'};
    const pseudos = classement.map(c=>norm(c.pseudo));
    if(new Set(pseudos).size!==pseudos.length) return {ok:false,raison:'joueur en double'};
    if(classement.some(c=>!Number.isFinite(c.score)||c.score<0||c.score>100000))
      return {ok:false,raison:'score impossible'};
    const duree = nombre(r.dureeMs);
    if(duree>0 && duree<3000) return {ok:false,suspect:true,raison:'partie éclair suspecte'};
    return {ok:true};
  }
  /* Points compétitifs : Elo multi-joueurs, difficulté et écart de score
     pondèrent, répétition du même affrontement = rendement décroissant. */
  function enregistrerResultat(etatBrut,r,jeu){
    const etat = etatSain(etatBrut);
    const controle = integrite(etat,r);
    if(!controle.ok && !controle.suspect) return {enregistre:false,raison:controle.raison};
    const jeuSain = objet(jeu);
    const classe = jeuSain.classe !== false;
    const diff = entier(jeuSain.difficulte ?? r.difficulte, 1, 3, 1);
    const classement = classementSain(r.classement);
    const participants = classement.map(c=>({c,j:joueur(etat,c.pseudo)}));
    const avant = participants.map(({j})=>j.points);
    const cleAffrontement = participants.map(({j})=>norm(j.pseudo)).sort().join('|')+'|'+chaine(r.jeuId,80);
    const repetitions = etat.resultats.filter(x=>x.cleAffrontement===cleAffrontement).length;
    const facteurAntiArrangement = Math.pow(0.75,Math.min(6,repetitions));
    const deltas = participants.map(({c,j},i)=>{
      if(!classe) return 0;
      const autres = avant.filter((_,k)=>k!==i);
      const moy = autres.reduce((a,b)=>a+b,0)/autres.length;
      const issue = r.egalite&&c.rang===1 ? .5 : c.rang===1 ? 1 : 0;
      const marge = Math.min(.25,Math.abs(nombre(c.score)-nombre((classement[1]||{}).score))/4000);
      let delta = Math.round((24+(diff-1)*6)*(issue-attendu(avant[i],moy))*(1+marge)*facteurAntiArrangement);
      if(controle.suspect) delta = Math.round(delta/2);
      return delta;
    });
    const date = dateValide(r.date) ? new Date(r.date).toISOString() : new Date().toISOString();
    participants.forEach(({c,j},i)=>{
      j.points = Math.max(0,j.points+deltas[i]); j.parties++;
      if(r.egalite&&c.rang===1){j.egalites++;} else if(c.rang===1){j.victoires++;j.serie++;} else {j.defaites++;j.serie=0;}
      j.meilleureSerie = Math.max(j.meilleureSerie,j.serie);
      const u = chaine(jeuSain.univers,30)||chaine(r.univers,30)||'football';
      j.parUnivers[u] = reparerCompteur(j.parUnivers[u]);
      j.parUnivers[u].points = Math.max(0,j.parUnivers[u].points+deltas[i]); j.parUnivers[u].parties++;
      if(c.rang===1&&!r.egalite) j.parUnivers[u].victoires++;
      const jeuCle = chaine(r.jeuId,80)||'inconnu';
      j.parJeu[jeuCle] = reparerCompteur(j.parJeu[jeuCle]);
      j.parJeu[jeuCle].points = Math.max(0,j.parJeu[jeuCle].points+deltas[i]); j.parJeu[jeuCle].parties++;
      if(c.rang===1&&!r.egalite) j.parJeu[jeuCle].victoires++;
      const spec = specialite(jeuSain.univers||jeuSain.categorie ? jeuSain : null);
      if(spec){ j.specialites[spec]=reparerCompteur(j.specialites[spec]);
        j.specialites[spec].points=Math.max(0,j.specialites[spec].points+deltas[i]); j.specialites[spec].parties++;
        if(c.rang===1&&!r.egalite) j.specialites[spec].victoires++; }
      j.evolution.push({date,points:j.points,delta:deltas[i]}); j.evolution=j.evolution.slice(-50);
    });
    for(let a=0;a<participants.length;a++) for(let b=a+1;b<participants.length;b++){
      const pa=participants[a],pb=participants[b],cle=[norm(pa.j.pseudo),norm(pb.j.pseudo)].sort().join('|');
      const conf = etat.confrontations[cle]||(etat.confrontations[cle]={a:pa.j.pseudo,b:pb.j.pseudo,parties:0,victoiresA:0,victoiresB:0,egalites:0});
      conf.parties++;
      if(r.egalite) conf.egalites++;
      else if(pa.c.rang===1) conf[ norm(conf.a)===norm(pa.j.pseudo)?'victoiresA':'victoiresB' ]++;
      else if(pb.c.rang===1) conf[ norm(conf.a)===norm(pb.j.pseudo)?'victoiresA':'victoiresB' ]++;
    }
    const entree = { id:chaine(r.id,120), jeuId:chaine(r.jeuId,80), jeuNom:chaine(r.jeuNom,80),
      univers:chaine(jeuSain.univers,30)||chaine(r.univers,30)||'football',
      date, saison:saisonPour(date).id, classe, suspect:!!controle.suspect, cleAffrontement,
      classement:classement.map((c,i)=>({...c,delta:deltas[i],pointsApres:participants[i].j.points})) };
    etat.resultats.unshift(entree); etat.resultats=etat.resultats.slice(0,300);
    majMeilleursRangs(etat);
    return {enregistre:true,entree,deltas,classe,suspect:!!controle.suspect};
  }
  function lignes(etatBrut,optsBrut={}){
    const etat = etatSain(etatBrut), opts = objet(optsBrut);
    const depuis = opts.periode==='semaine'?Date.now()-7*864e5:opts.periode==='mois'?Date.now()-30*864e5:null;
    const saison = opts.periode==='saison'?saisonPour().id:null;
    const resultats = etat.resultats.filter(r=>r&&typeof r==='object'
      &&(!depuis||(dateValide(r.date)&&new Date(r.date)>=depuis))
      &&(!saison||r.saison===saison)
      &&(!opts.univers||r.univers===opts.univers)&&(!opts.jeuId||r.jeuId===opts.jeuId));
    const map = {};
    resultats.forEach(r=>classementSain(r.classement).forEach(c=>{
      const j=joueur(etat,c.pseudo), cle=norm(c.pseudo);
      map[cle]=map[cle]||{pseudo:j.pseudo,avatar:j.avatar,niveau:j.niveau,points:1000,victoires:0,parties:0,evolution:0};
      map[cle].points+=nombre(c.delta); map[cle].parties++;
      if(c.rang===1&&!r.egalite)map[cle].victoires++;
      map[cle].evolution=nombre(c.delta);
    }));
    let liste = Object.values(map);
    if(opts.specialite) liste = Object.values(etat.joueurs)
      .map(j=>reparerJoueur(j)).filter(j=>j.specialites[opts.specialite])
      .map(j=>({pseudo:j.pseudo,avatar:j.avatar,niveau:j.niveau,
        points:j.specialites[opts.specialite].points,
        victoires:j.specialites[opts.specialite].victoires,
        parties:j.specialites[opts.specialite].parties,
        evolution:nombre((j.evolution[j.evolution.length-1]||{}).delta)}));
    if(Array.isArray(opts.amis)) { const set=new Set(opts.amis.map(norm));
      liste=liste.filter(x=>set.has(norm(x.pseudo))); }
    liste.sort((a,b)=>b.points-a.points||b.victoires-a.victoires||a.pseudo.localeCompare(b.pseudo));
    let rang=0,precedent=null;
    liste.forEach((x,i)=>{ if(!precedent||x.points!==precedent.points||x.victoires!==precedent.victoires)rang=i+1;
      x.position=rang; x.division=division(x.points); precedent=x; });
    return liste;
  }
  function majMeilleursRangs(etat){ lignes(etat).forEach(x=>{ const j=joueur(etat,x.pseudo);
    j.meilleurRang=j.meilleurRang?Math.min(j.meilleurRang,x.position):x.position; }); }
  function resetSaison(etatBrut){
    const etat = etatSain(etatBrut);
    const classement=lignes(etat,{periode:'saison'});
    etat.archivesSaisons.unshift({saison:chaine(etat.saisonId,40),
      date:new Date().toISOString(),classement});
    Object.keys(etat.joueurs).forEach(cle=>{ const j=reparerJoueur(etat.joueurs[cle]);
      etat.joueurs[cle]=j;
      j.points=Math.round(1000+(j.points-1000)/2);
      Object.values(j.parUnivers).forEach(u=>u.points=Math.round(1000+(u.points-1000)/2));
      Object.values(j.specialites).forEach(u=>u.points=Math.round(1000+(u.points-1000)/2)); });
    etat.saisonId=saisonPour(new Date(Date.now()+864e5)).id;
    return classement;
  }
  /* Matchmaking compétitif : critères élargis progressivement, jamais infini. */
  function criteresFile(entreeBrut,maintenantBrut=Date.now()){
    const entree=objet(entreeBrut);
    const maintenant=Number.isFinite(Number(maintenantBrut))?Number(maintenantBrut):Date.now();
    const attente=Math.max(0,(maintenant-nombre(entree.depuis,maintenant))/1000);
    return { ecartPoints: attente<15?100:attente<30?200:attente<45?350:600,
      difficulteToleree: attente<30?0:1, attente, repli:attente>=60 };
  }
  function chercherMatch(fileBrut,candidats,maintenant=Date.now()){
    const file=objet(fileBrut);
    const crit=criteresFile(file,maintenant);
    const pointsFile=nombre(file.points,1000), diffFile=entier(file.difficulte,1,3,1);
    const voulus=entier(file.joueurs,2,12,2);
    const compatibles=tableau(candidats).filter(c=>c&&typeof c==='object'
      &&norm(c.pseudo)!==norm(file.pseudo)
      &&c.jeuId===file.jeuId&&(!file.variante||!c.variante||c.variante===file.variante)
      &&Math.abs(nombre(c.points,1000)-pointsFile)<=crit.ecartPoints
      &&Math.abs(entier(c.difficulte,1,3,1)-diffFile)<=crit.difficulteToleree)
      .sort((a,b)=>Math.abs(nombre(a.points,1000)-pointsFile)
        -Math.abs(nombre(b.points,1000)-pointsFile));
    return { compatibles:compatibles.slice(0,Math.max(1,voulus-1)), criteres:crit,
      complet:compatibles.length>=voulus-1 };
  }
  /* Tournois locaux réels. */
  function creerTournoi(etatBrut,optsBrut){
    const etat=etatSain(etatBrut), opts=objet(optsBrut);
    const vus=new Set(), participants=[];
    tableau(opts.participants).forEach(p=>{ const nom=chaine(p,20).trim();
      if(nom&&!vus.has(norm(nom))){ vus.add(norm(nom)); participants.push(nom); } });
    if(participants.length<2) return {ok:false,raison:'2 participants minimum'};
    const format=['elimination','double','points','groupes'].includes(opts.format)
      ? opts.format : 'elimination';
    const tournoi={id:'tour-'+Date.now()+'-'+(++etat.seq),
      nom:chaine(opts.nom,60).trim()||'Tournoi local',format,
      visibilite:chaine(opts.visibilite,20)||'prive',
      jeuId:chaine(opts.jeuId,80)||'quiz-foot-express',participants,
      statut:'en-cours',date:new Date().toISOString(),matchs:[],points:{},vainqueur:null};
    participants.forEach(p=>tournoi.points[p]=0);
    if(format==='points'||format==='groupes'){
      for(let i=0;i<participants.length;i++)for(let k=i+1;k<participants.length;k++)
        tournoi.matchs.push({id:tournoi.id+'-m'+tournoi.matchs.length,a:participants[i],b:participants[k],phase:format==='groupes'?'Groupe':'Points',statut:'a-jouer',vainqueur:null});
    } else {
      const melanges=[...participants];
      for(let i=0;i+1<melanges.length;i+=2)
        tournoi.matchs.push({id:tournoi.id+'-m'+tournoi.matchs.length,a:melanges[i],b:melanges[i+1],phase:'Tour 1',statut:'a-jouer',vainqueur:null,perdantVers:format==='double'?'repêchage':null});
      if(melanges.length%2) tournoi.matchs.push({id:tournoi.id+'-m'+tournoi.matchs.length,a:melanges[melanges.length-1],b:null,phase:'Tour 1',statut:'termine',vainqueur:melanges[melanges.length-1],bye:true});
    }
    etat.tournois.unshift(tournoi); return {ok:true,tournoi};
  }
  function avancerTournoi(etatBrut,tournoi){
    const etat=etatSain(etatBrut);
    if(!tournoi||typeof tournoi!=='object') return tournoi;
    tournoi.matchs=tableau(tournoi.matchs).filter(m=>m&&typeof m==='object');
    tournoi.participants=tableau(tournoi.participants)
      .filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().slice(0,20));
    tournoi.points=Object.fromEntries(Object.entries(objet(tournoi.points))
      .map(([k,v])=>[chaine(k,20),nombre(v)]));
    const enCours=tournoi.matchs.filter(m=>m.statut==='a-jouer');
    if(enCours.length) return tournoi;
    if(tournoi.format==='points'||tournoi.format==='groupes'){
      const classement=Object.entries(tournoi.points).sort((a,b)=>b[1]-a[1]);
      if(!classement.length){ tournoi.statut='termine'; tournoi.vainqueur=null; return tournoi; }
      if(tournoi.format==='groupes'&&classement.length>=4&&!tournoi.finaleCreee){
        tournoi.finaleCreee=true;
        tournoi.matchs.push({id:tournoi.id+'-finale',a:classement[0][0],b:classement[1][0],phase:'Finale',statut:'a-jouer',vainqueur:null});
        tournoi.matchs.push({id:tournoi.id+'-petite',a:classement[2][0],b:classement[3][0],phase:'Petite finale',statut:'a-jouer',vainqueur:null});
      } else { tournoi.statut='termine'; tournoi.vainqueur=(tournoi.matchs.find(m=>m.phase==='Finale')||{}).vainqueur||classement[0][0]; }
      return tournoi;
    }
    const sources=tournoi.matchs.filter(m=>m.statut==='termine'&&!m.consomme);
    const gagnants=sources.map(m=>m.vainqueur).filter(Boolean);
    const perdants=sources.filter(m=>m.b&&m.vainqueur).map(m=>norm(m.a)===norm(m.vainqueur)?m.b:m.a);
    const dejaVus=new Set(tournoi.matchs.flatMap(m=>[m.a,m.b]).filter(Boolean).map(norm));
    if(tournoi.format==='double'&&perdants.length>=2&&!tournoi.repechageCree){
      tournoi.repechageCree=true; tournoi.enAttente=[...new Set(gagnants)]; sources.forEach(m=>m.consomme=true);
      for(let i=0;i+1<perdants.length;i+=2)
        tournoi.matchs.push({id:tournoi.id+'-r'+i,a:perdants[i],b:perdants[i+1],phase:'Repêchage',statut:'a-jouer',vainqueur:null});
      return tournoi;
    }
    const uniques=[...new Set([...tableau(tournoi.enAttente),...gagnants]
      .filter(x=>typeof x==='string'&&x))]; tournoi.enAttente=null;
    if(!uniques.length) return tournoi;
    sources.forEach(m=>m.consomme=true);
    if(uniques.length===1){ tournoi.statut='termine'; tournoi.vainqueur=uniques[0]; return tournoi; }
    const tour='Tour '+(1+Math.max(...tournoi.matchs.map(m=>parseInt(String(m.phase).replace(/\D/g,''))||1)));
    for(let i=0;i+1<uniques.length;i+=2)
      tournoi.matchs.push({id:tournoi.id+'-'+tour+'-'+i,a:uniques[i],b:uniques[i+1],phase:uniques.length===2?'Finale':tour,statut:'a-jouer',vainqueur:null});
    if(uniques.length%2) tournoi.matchs.push({id:tournoi.id+'-'+tour+'-bye',a:uniques[uniques.length-1],b:null,phase:tour,statut:'termine',vainqueur:uniques[uniques.length-1],bye:true});
    return tournoi;
  }
  function resultatMatchTournoi(etatBrut,tournoiId,matchId,vainqueur){
    const etat=etatSain(etatBrut);
    const t=etat.tournois.find(x=>x&&x.id===tournoiId); if(!t)return{ok:false,raison:'tournoi introuvable'};
    t.matchs=tableau(t.matchs); t.points=objet(t.points);
    const m=t.matchs.find(x=>x.id===matchId&&x.statut==='a-jouer'); if(!m)return{ok:false,raison:'match déjà joué'};
    if(![m.a,m.b].some(p=>norm(p)===norm(vainqueur)))return{ok:false,raison:'vainqueur hors match'};
    m.statut='termine'; m.vainqueur=vainqueur;
    if(t.format==='points'||t.format==='groupes') t.points[vainqueur]=(t.points[vainqueur]||0)+3;
    avancerTournoi(etat,t); return {ok:true,tournoi:t};
  }
  function creerDefi(etatBrut,optsBrut){
    const etat=etatSain(etatBrut), opts=objet(optsBrut);
    const de=chaine(opts.de,20).trim(), contre=chaine(opts.contre,20).trim();
    if(!de||!contre||norm(de)===norm(contre))return{ok:false,raison:'adversaire invalide'};
    const defi={id:'defi-'+Date.now()+'-'+(++etat.seq),de,contre,
      jeuId:chaine(opts.jeuId,80)||'quiz-foot-express',
      variante:chaine(opts.variante,40)||'classique',manches:entier(opts.manches,1,99,5),
      victoire:chaine(opts.victoire,60)||'plus haut score',
      dureeMin:entier(opts.dureeMin,1,1440,5),enjeu:chaine(opts.enjeu,60)||'points compétitifs',
      statut:'en-attente',date:new Date().toISOString(),vainqueur:null};
    etat.defis.unshift(defi); return {ok:true,defi};
  }
  function signalerPartie(etatBrut,id,motif){ const etat=etatSain(etatBrut);
    etat.signalements.unshift({id:chaine(id,120),motif:chaine(motif,80)||'Suspect',
    date:new Date().toISOString(),statut:'local-en-attente-serveur'}); return true; }
  function abandon(etat,pseudo){ const j=joueur(etat,pseudo); j.abandon++; j.points=Math.max(0,j.points-15);
    return {abandons:j.abandon,penalite:15,suspect:j.abandon>=3}; }
  function equipesClassement(etatBrut){
    const etat=etatSain(etatBrut);
    return Object.entries(etat.equipes).map(([nom,brut])=>{ const e=objet(brut);
      const parties=entier(e.parties,0,1000000,0), victoires=entier(e.victoires,0,1000000,0);
      return {nom:chaine(nom,40),...e,points:Math.max(0,nombre(e.points,1000)),
        victoires,parties,serie:entier(e.serie,0,1000000,0),
        ratio:parties?Math.round(100*victoires/parties):0}; })
      .sort((a,b)=>b.points-a.points||b.victoires-a.victoires);
  }
  function enregistrerEquipes(etatBrut,assignationsBrut,classement,egalite){
    const etat=etatSain(etatBrut), assignations=objet(assignationsBrut);
    const noms=[...new Set(Object.values(assignations)
      .filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().slice(0,40)))];
    if(noms.length<2)return null;
    const scores={}; noms.forEach(n=>scores[n]=0);
    classementSain(classement).forEach(c=>{const e=assignations[norm(c.pseudo)];
      if(e&&scores[e]!==undefined)scores[e]+=Math.max(0,nombre(c.score));});
    const tri=Object.entries(scores).sort((a,b)=>b[1]-a[1]);
    const gagnante=egalite||tri[0][1]===tri[1][1]?null:tri[0][0];
    noms.forEach(n=>{ const brut=objet(etat.equipes[n]);
      const e=etat.equipes[n]={points:Math.max(0,nombre(brut.points,1000)),
        victoires:entier(brut.victoires,0,1000000,0),defaites:entier(brut.defaites,0,1000000,0),
        egalites:entier(brut.egalites,0,1000000,0),parties:entier(brut.parties,0,1000000,0),
        serie:entier(brut.serie,0,1000000,0),meilleureSerie:entier(brut.meilleureSerie,0,1000000,0),
        joueurs:tableau(brut.joueurs).filter(x=>typeof x==='string')};
      e.parties++; e.joueurs=[...new Set([...e.joueurs,...Object.keys(assignations).filter(p=>assignations[p]===n)])];
      if(!gagnante){e.egalites++;}else if(n===gagnante){e.victoires++;e.points+=18;e.serie++;}else{e.defaites++;e.points=Math.max(0,e.points-12);e.serie=0;}
      e.meilleureSerie=Math.max(e.meilleureSerie,e.serie); });
    return {scores,gagnante};
  }
  const api={DIVISIONS,SPECIALITES,specialite,division,saisonPour,etatInitial,joueur,integrite,enregistrerResultat,
    lignes,resetSaison,criteresFile,chercherMatch,creerTournoi,resultatMatchTournoi,avancerTournoi,creerDefi,
    signalerPartie,abandon,equipesClassement,enregistrerEquipes,norm,reparerEtat,restaurer,classementSain};
  if(typeof document==='undefined') return api;

  /* ---------- UI ---------- */
  const $=s=>document.querySelector(s);
  const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const CLE='qiduel-competitif-v1';
  let brut=null; try{brut=localStorage.getItem(CLE);}catch{}
  let etat=restaurer(brut||'null');
  try{const lu=JSON.parse(brut||'null');
    if(brut&&(!lu||typeof lu!=='object'||Array.isArray(lu)))
      localStorage.setItem(CLE+':quarantaine',brut);
  }catch{try{if(brut)localStorage.setItem(CLE+':quarantaine',brut);}catch{}}
  let onglet='classements', filtre={periode:'saison',univers:'',jeuId:'',specialite:'',amis:false};
  let mondialUnivers='', mondialCache=null, mondialEnCours=0;
  const sauver=()=>{try{localStorage.setItem(CLE,JSON.stringify(etat));return true;}catch{return false;}};
  const ecrireLocaux=(noms)=>{try{localStorage.setItem('qiduel-joueurs-locaux',
    JSON.stringify(tableau(noms).filter(x=>typeof x==='string').map(x=>x.slice(0,20))));}catch{}};
  const locaux=()=>{try{const n=JSON.parse(localStorage.getItem('qiduel-joueurs-locaux')||'[]');
    return tableau(n).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().slice(0,20));}
    catch{return[];}};
  const profil=()=>{const p=objet(window.QIDUEL_SOCIAL?.etat?.().profil);
    return {pseudo:chaine(p.pseudo,20).trim()||locaux()[0]||'Invité',
      avatar:chaine(p.avatar,40)||'q-duel',idPublic:chaine(p.idPublic,80)};};
  const avatarIcone=pseudo=>{ const p=profil();
    if(norm(p.pseudo)===norm(pseudo)&&window.QIDUEL_SOCIAL){const a=QIDUEL_SOCIAL.AVATARS.find(x=>x.id===p.avatar);if(a)return a.icone;}
    return esc(chaine((etat.joueurs[norm(pseudo)]||{}).avatar,16)||'⚔️'); };
  function feuille(){let f=$('#feuille-competitif');if(f)return f;f=document.createElement('section');
    f.className='feuille feuille-large';f.id='feuille-competitif';f.setAttribute('aria-labelledby','t-competitif');
    document.body.appendChild(f);return f;}
  function tableHtml(liste,vide){
    if(!liste.length)return '<p class="salon-note">'+esc(vide)+'</p>';
    return '<div class="comp-table" role="table">'+liste.map(x=>`<div class="comp-ligne ${norm(x.pseudo)===norm(profil().pseudo)?'moi':''}">
      <b>${entier(x.position,1,1000000,1)}</b><span class="comp-ava">${avatarIcone(x.pseudo)}</span>
      <span class="comp-nom"><b>${esc(x.pseudo)}</b><small>${x.division.icone} ${x.division.nom} ${x.division.palier} · niv. ${entier(x.niveau,1,999,1)}</small></span>
      <span class="comp-pts"><b>${nombre(x.points)}</b><small>${entier(x.victoires,0,1000000,0)} V · ${entier(x.parties,0,1000000,0)} parties</small></span>
      <span class="comp-evo ${nombre(x.evolution)>=0?'plus':'moins'}">${nombre(x.evolution)>=0?'▲ +':'▼ '}${nombre(x.evolution)}</span></div>`).join('')+'</div>';
  }
  function tableMondiale(lignes){
    if(!lignes.length)return '<p class="salon-note">Personne au classement mondial pour l’instant : joue une partie synchronisée pour y entrer.</p>';
    const monId=profil().idPublic||'';
    return '<div class="comp-table" role="table">'+lignes.map(x=>{
      const div=division(x.points);
      const moi=norm(x.pseudo)===norm(profil().pseudo)||(monId&&x.idPublic===monId);
      const ava=(window.QIDUEL_SOCIAL?.AVATARS||[]).find(a=>a.id===x.avatar);
      return `<div class="comp-ligne ${moi?'moi':''}">
      <b>${entier(x.position,1,1000000,1)}</b><span class="comp-ava">${ava?ava.icone:'⚔️'}</span>
      <span class="comp-nom"><b>${esc(x.pseudo)}${moi?' · toi':''}</b><small>${div.icone} ${div.nom} ${div.palier}${x.niveau?' · niv. '+entier(x.niveau,1,999,1):''}</small></span>
      <span class="comp-pts"><b>${nombre(x.points)}</b><small>${entier(x.victoires,0,1000000,0)} V · ${entier(x.parties,0,1000000,0)} parties</small></span></div>`;}).join('')+'</div>';
  }
  async function chargerMondial(){
    const zone=$('#comp-mondial');if(!zone)return;
    const jeton=++mondialEnCours;
    if(mondialCache&&mondialCache.univers===mondialUnivers){zone.innerHTML=mondialCache.html;return;}
    const C=window.EMOVIE_COMPTE;
    const r=C?await C.classementMondial(mondialUnivers||null,50):{ok:false,message:'Synchronisation bientôt disponible'};
    if(jeton!==mondialEnCours||!$('#comp-mondial'))return;
    let html;
    if(r.ok){
      html=tableMondiale(r.lignes);
    }else{
      const locales=lignes(etat,{periode:'saison',univers:mondialUnivers||undefined});
      html='<p class="salon-alerte">🌍 '+(r.message||'Synchronisation bientôt disponible')+' pour le classement mondial. En attendant, voici ton classement sur cet appareil, sans faux joueur.</p>'
        +tableHtml(locales,'Aucune partie classée sur cet appareil pour le moment.');
    }
    mondialCache={univers:mondialUnivers,html};
    const z=$('#comp-mondial');if(z)z.innerHTML=html;
  }
  function ouvrirCompetitif(){
    const f=feuille(), saison=saisonPour(), moi=joueur(etat,profil().pseudo), div=division(moi.points);
    const jeux=(window.QIDUEL_CATALOGUE?.JEUX||[]);
    let corps='';
    if(onglet==='classements'){
      const amis=window.QIDUEL_SOCIAL?.etat?.().amis?.map(a=>a.pseudo)||[];
      const liste=lignes(etat,{...filtre,amis:filtre.amis?[profil().pseudo,...amis]:null});
      corps=`<p class="salon-alerte">🌍 Le classement mondial est dans l’onglet <b>Mondial</b>. Ci-dessous, ton classement sur cet appareil, alimenté par les parties validées ici.</p>
      <div class="comp-filtres">
        <label>Période<select id="c-periode"><option value="saison">Saison</option><option value="semaine">Hebdomadaire</option><option value="mois">Mensuel</option><option value="">Tout</option></select></label>
        <label>Univers<select id="c-univers"><option value="">Tous</option><option value="football">Football</option><option value="anime">Anime & Manga</option><option value="cinema">Cinéma & Séries</option></select></label>
        <label>Mini-jeu<select id="c-jeu"><option value="">Tous</option>${jeux.map(j=>`<option value="${esc(j.id)}">${esc(j.nom)}${j.classe===false?' · occasionnel':' · classé'}</option>`).join('')}</select></label>
        <label>Spécialité<select id="c-spec"><option value="">Toutes</option>${Object.values(SPECIALITES).flat().map(s=>`<option>${esc(s)}</option>`).join('')}</select></label>
        <label class="case"><input type="checkbox" id="c-amis" ${filtre.amis?'checked':''}> Amis et moi</label>
      </div>${tableHtml(liste,'Aucune partie classée sur cette période. Termine un prototype local pour ouvrir le classement.')}
      <h3>Classement par équipe</h3>${equipesClassement(etat).length?equipesClassement(etat).map((e,i)=>`<p class="salon-note">${i+1}. <b>${esc(e.nom)}</b> · ${e.points} pts · ${e.victoires} V · série ${e.serie}</p>`).join(''):'<p class="salon-note">Assigne les équipes dans Tournois & défis, puis joue : les records collectifs apparaîtront ici.</p>'}`;
    } else if(onglet==='mondial'){
      const universChips=[['','Tous'],['football','⚽ Football'],['anime','⭐ Anime'],['cinema','🎬 Cinéma']];
      corps=`<p class="salon-note">Les meilleurs joueurs eMovie, tous appareils confondus. Ton rang se construit avec tes parties synchronisées.</p>
      <div class="comp-onglets mondial-univers">${universChips.map(([id,nom])=>`<button type="button" data-mondial-univers="${id}" class="${mondialUnivers===id?'chip-actif':''}">${nom}</button>`).join('')}</div>
      <div id="comp-mondial" aria-live="polite"><p class="salon-note">Chargement du classement mondial…</p></div>`;
    } else if(onglet==='saison'){
      corps=`<div class="prog-hero"><h3>${esc(saison.nom)}</h3><p class="salon-note">${esc(saison.theme)} · du ${new Date(saison.debut).toLocaleDateString('fr-FR')} au ${new Date(saison.fin).toLocaleDateString('fr-FR')}</p>
      <p><b>${div.icone} ${div.nom} ${div.palier}</b> · ${moi.points} points${div.suivant?' · plus que '+div.pointsManquants+' vers '+div.suivant:' · sommet atteint'}</p>
      <div class="prog-barre"><i style="width:${div.pct}%"></i></div></div>
      <h3>Divisions</h3><div class="comp-divisions">${DIVISIONS.map(d=>`<span class="${d[0]===div.nom?'actuelle':''}">${d[1]} ${d[0]}<small>${d[2]}+</small></span>`).join('')}</div>
      <h3>Objectifs de saison</h3>${saison.objectifs.map(o=>`<p class="salon-note">🎯 ${esc(o)}</p>`).join('')}
      <h3>Récompenses</h3>${saison.recompenses.map(o=>`<p class="salon-note">🎁 ${esc(o)}</p>`).join('')}
      <p class="salon-note">Fin de saison : réinitialisation partielle, points rapprochés de 1000 de moitié, historique conservé.</p>
      <h3>Profil compétitif</h3><div class="profil-stats">
        <div><b>${moi.points}</b><span>points</span></div><div><b>${moi.meilleurRang||'—'}</b><span>meilleur rang</span></div>
        <div><b>${moi.victoires}</b><span>victoires classées</span></div><div><b>${moi.parties?Math.round(100*moi.victoires/moi.parties):0}%</b><span>ratio V</span></div>
        ${Object.entries(moi.parUnivers).map(([u,v])=>`<div><b>${v.points}</b><span>${esc(u)}</span></div>`).join('')}
        <div><b>${moi.meilleureSerie}</b><span>meilleure série</span></div></div>`;
    } else if(onglet==='tournois'){
      const noms=locaux();
      corps=`<h3>Créer un tournoi local</h3><p class="salon-note">Participants : joueurs locaux (${noms.map(esc).join(', ')||'aucun, ajoute-les en Mode local'}). Matchs joués sur les prototypes, vainqueur avancé automatiquement.</p>
      <form id="c-tournoi" class="salon-form">
        <label>Nom<input id="c-tour-nom" maxlength="30" value="Tournoi eMovie"></label>
        <label>Format<select id="c-tour-format"><option value="elimination">Élimination directe</option><option value="double">Double élimination</option><option value="groupes">Groupes puis finale</option><option value="points">Système de points</option></select></label>
        <label>Jeu<select id="c-tour-jeu">${jeux.filter(j=>j.statut==='nouveau').map(j=>`<option value="${esc(j.id)}">${esc(j.nom)}</option>`).join('')}</select></label>
        <button class="btn-primaire" type="submit">Créer le tournoi</button></form>
      <h3>Équipes locales</h3><p class="salon-note">Corail contre Cyan pour les prochaines parties locales.</p>
      ${noms.map(n=>`<div class="ami-ligne"><span><b>${esc(n)}</b></span><button data-equipe="${esc(n)}|Corail">🔴 Corail</button><button data-equipe="${esc(n)}|Cyan">🔵 Cyan</button></div>`).join('')}
      <h3>Tes tournois</h3>${etat.tournois.length?etat.tournois.map(t=>`<div class="comp-tournoi"><b>${esc(t.nom)}</b> <small>${esc(t.format)} · ${esc(t.statut)}${t.vainqueur?' · 🏆 '+esc(t.vainqueur):''}</small>
        ${t.matchs.map(m=>`<p class="salon-note">${esc(m.phase)} : ${esc(m.a)} ${m.b?'contre '+esc(m.b):'(exempt)'} ${m.vainqueur?'· vainqueur '+esc(m.vainqueur):''}
        ${m.statut==='a-jouer'&&m.b?`<button class="lien-btn" data-jouer-match="${esc(t.id)}|${esc(m.id)}">Jouer ce match</button>`:''}</p>`).join('')}</div>`).join(''):'<p class="salon-note">Aucun tournoi pour le moment.</p>'}`;
    } else {
      const noms=locaux().filter(n=>norm(n)!==norm(profil().pseudo));
      corps=`<h3>Défier un ami en local</h3><form id="c-defi" class="salon-form">
        <label>Adversaire<select id="c-defi-contre">${noms.map(n=>`<option>${esc(n)}</option>`).join('')}</select></label>
        <label>Jeu<select id="c-defi-jeu">${jeux.filter(j=>j.statut==='nouveau').map(j=>`<option value="${esc(j.id)}">${esc(j.nom)}</option>`).join('')}</select></label>
        <label>Variante<select id="c-defi-var"><option>classique</option><option>chronometre</option><option>elimination</option><option>difficile</option></select></label>
        <label>Manches<input id="c-defi-manches" type="number" min="1" max="15" value="5"></label>
        <button class="btn-primaire" type="submit" ${noms.length?'':'disabled'}>Lancer le défi</button></form>
      <h3>Matchmaking compétitif</h3><p class="salon-note">File locale : adversaires parmi les joueurs présents, critères élargis après 15, 30 puis 45 s. Aucune attente infinie ni faux adversaire.</p>
      <button class="btn-secondaire" id="c-file" type="button">Chercher un adversaire local</button><p id="c-file-etat" class="salon-note"></p>
      <h3>Défis et rivalités</h3>${etat.defis.length?etat.defis.map(d=>`<p class="salon-note">⚔️ ${esc(d.de)} contre ${esc(d.contre)} · ${esc(d.jeuId)} · ${esc(d.statut)}${d.vainqueur?' · 🏆 '+esc(d.vainqueur):''}</p>`).join(''):'<p class="salon-note">Aucun défi enregistré.</p>'}
      ${Object.values(etat.confrontations).map(c=>`<p class="salon-note">Rivalité ${esc(c.a)} ${c.victoiresA} — ${c.victoiresB} ${esc(c.b)} · ${c.parties} confrontation(s)</p>`).join('')}
      <h3>Intégrité</h3><p class="salon-note">Résultats dupliqués refusés, parties éclair et affrontements répétés dévalués, abandons pénalisés. Les parties suspectes peuvent être signalées et examinées.</p>
      ${etat.resultats.slice(0,5).map(r=>`<p class="salon-note">${esc(r.jeuNom||r.jeuId)} · ${new Date(r.date).toLocaleDateString('fr-FR')}${r.suspect?' · ⚠️ suspect':''} <button class="lien-btn" data-signaler="${esc(r.id)}">Signaler</button></p>`).join('')}`;
    }
    f.innerHTML=`<h2 id="t-competitif">🏆 Compétitif</h2>
      <div class="comp-onglets">${[['classements','Classements'],['mondial','🌍 Mondial'],['saison','Saison & division'],['tournois','Tournois'],['defis','Défis & file']].map(([id,n])=>`<button type="button" data-onglet="${id}" class="${onglet===id?'chip-actif':''}">${n}</button>`).join('')}</div>
      ${corps}<button class="btn-secondaire" type="button" data-fermer>Fermer</button>`;
    window.ouvrirFeuille?.(f.id);
    f.querySelector('[data-fermer]').onclick=()=>window.fermerFeuilles?.();
    f.querySelectorAll('[data-onglet]').forEach(b=>b.onclick=()=>{onglet=b.dataset.onglet;ouvrirCompetitif();});
    f.querySelectorAll('[data-mondial-univers]').forEach(b=>b.onclick=()=>{mondialUnivers=b.dataset.mondialUnivers;mondialCache=null;ouvrirCompetitif();});
    if(onglet==='mondial')chargerMondial();
    const lier=(id,cle)=>{const el=f.querySelector(id);if(el){el.value=filtre[cle];el.onchange=()=>{filtre[cle]=el.value;ouvrirCompetitif();};}};
    lier('#c-periode','periode');lier('#c-univers','univers');lier('#c-jeu','jeuId');lier('#c-spec','specialite');
    const amis=f.querySelector('#c-amis'); if(amis)amis.onchange=()=>{filtre.amis=amis.checked;ouvrirCompetitif();};
    const formT=f.querySelector('#c-tournoi');
    if(formT)formT.onsubmit=e=>{e.preventDefault();const r=creerTournoi(etat,{nom:$('#c-tour-nom').value,format:$('#c-tour-format').value,jeuId:$('#c-tour-jeu').value,participants:locaux()});
      sauver();window.toast?.(r.ok?'Tournoi créé, tableau prêt':r.raison);ouvrirCompetitif();};
    f.querySelectorAll('[data-equipe]').forEach(b=>b.onclick=()=>{const [nom,equipe]=b.dataset.equipe.split('|');
      etat.assignations=etat.assignations||{};etat.assignations[norm(nom)]=equipe;sauver();window.toast?.(nom+' rejoint '+equipe);});
    f.querySelectorAll('[data-jouer-match]').forEach(b=>b.onclick=()=>{const [tid,mid]=b.dataset.jouerMatch.split('|');
      const t=etat.tournois.find(x=>x.id===tid),m=t.matchs.find(x=>x.id===mid);
      etat.matchEnCours={tournoiId:tid,matchId:mid,participants:[m.a,m.b],joueursAvant:locaux()};
      ecrireLocaux([m.a,m.b]);sauver();
      window.fermerFeuilles?.();window.QIDUEL_LANCER?.(t.jeuId);});
    const formD=f.querySelector('#c-defi');
    if(formD)formD.onsubmit=e=>{e.preventDefault();const contre=$('#c-defi-contre').value,jeuId=$('#c-defi-jeu').value;
      const r=creerDefi(etat,{de:profil().pseudo,contre,jeuId,variante:$('#c-defi-var').value,manches:+$('#c-defi-manches').value});
      if(r.ok){r.defi.statut='accepte-local';etat.defiEnCours={defiId:r.defi.id,participants:[profil().pseudo,contre],joueursAvant:locaux()};
        ecrireLocaux([profil().pseudo,contre]);}
      sauver();window.toast?.(r.ok?'Défi accepté en local, que le meilleur gagne':r.raison);
      if(r.ok){window.fermerFeuilles?.();window.QIDUEL_LANCER?.(jeuId);}};
    const file=f.querySelector('#c-file');
    if(file)file.onclick=()=>{const candidats=locaux().filter(n=>norm(n)!==norm(profil().pseudo))
      .map(n=>({pseudo:n,jeuId:'quiz-foot-express',points:joueur(etat,n).points,difficulte:1}));
      const r=chercherMatch({pseudo:profil().pseudo,jeuId:'quiz-foot-express',points:moi.points,difficulte:1,joueurs:2,depuis:Date.now()},candidats);
      $('#c-file-etat').textContent=r.complet?'Adversaire trouvé : '+r.compatibles[0].pseudo+' ('+r.compatibles[0].points+' pts). Lance un défi ci-dessus.'
        :'Aucun adversaire local compatible pour le moment. Repli : défi local ou salon privé, pas d’attente infinie.';};
    f.querySelectorAll('[data-signaler]').forEach(b=>b.onclick=()=>{signalerPartie(etat,b.dataset.signaler,'Signalée par le joueur');sauver();window.toast?.('Partie signalée, merci : elle sera examinée');});
  }
  api.enregistrerResultatLocal=(rBrut)=>{
    const r=objet(rBrut);
    const jeu=tableau(window.QIDUEL_CATALOGUE?.JEUX).find(j=>j&&j.id===r.jeuId);
    classementSain(r.classement).forEach(c=>{const j=joueur(etat,c.pseudo);
      try{ if(window.QIDUEL_SOCIAL)
        j.niveau=entier(QIDUEL_SOCIAL.stats(tableau(QIDUEL_SOCIAL.etat().historique)).niveau,1,999,j.niveau);
      }catch{} });
    const res=enregistrerResultat(etat,r,jeu);
    if(res.enregistre){mondialCache=null;
      if(etat.assignations) enregistrerEquipes(etat,etat.assignations,r.classement,r.egalite);
      const vainqueur=r.egalite?null:(classementSain(r.classement).find(c=>c.rang===1)||{}).pseudo;
      if(etat.matchEnCours&&vainqueur){resultatMatchTournoi(etat,etat.matchEnCours.tournoiId,etat.matchEnCours.matchId,vainqueur);
        ecrireLocaux(etat.matchEnCours.joueursAvant);etat.matchEnCours=null;}
      if(etat.defiEnCours){const d=etat.defis.find(x=>x.id===etat.defiEnCours.defiId);
        if(d){d.statut='termine';d.vainqueur=vainqueur||'Égalité';}
        ecrireLocaux(etat.defiEnCours.joueursAvant);etat.defiEnCours=null;}
      const moi=res.entree.classement.find(c=>norm(c.pseudo)===norm(profil().pseudo));
      if(moi&&window.QIDUEL_NOTIFS)QIDUEL_NOTIFS.recevoir({type:'record',cle:'comp|'+r.id,
        titre:(moi.delta>=0?'+':'')+moi.delta+' points compétitifs',
        texte:division(moi.pointsApres).icone+' '+division(moi.pointsApres).nom+' '+division(moi.pointsApres).palier+' · '+moi.pointsApres+' pts',
        action:{kind:'ouvrir-profil'}});
    }
    sauver(); return res;
  };
  api.ouvrirCompetitif=ouvrirCompetitif; api.etat=()=>etat;
  return api;
})();
if(typeof window!=='undefined')window.QIDUEL_COMP=QIDUEL_COMP;
if(typeof module!=='undefined'&&module.exports)module.exports=QIDUEL_COMP;

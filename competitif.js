'use strict';
/* QIDUEL PROMPT 010 — ranking, classements, saisons, tournois, défis.
   Local réel depuis résultats validés sur l'appareil, classement mondial
   synchronisé via le compte (compte-online.js). Aucun faux joueur :
   si le mondial ne répond pas, repli local dit clairement. */
const QIDUEL_COMP = (() => {
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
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
  function division(points){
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
    const d = new Date(date); const debut = new Date('2026-12-23T00:00:00');
    const numero = Math.max(1, Math.floor((d-debut)/(70*864e5))+1);
    const s = new Date(debut.getTime()+(numero-1)*70*864e5), f = new Date(s.getTime()+70*864e5-1);
    return { id:'saison-'+numero, numero, nom:'Saison '+numero+' · Arène inaugurale', theme:'Corail contre cyan',
      debut:s.toISOString(), fin:f.toISOString(),
      objectifs:['Jouer 10 parties classées','Atteindre la division Argent','Gagner dans les 3 univers'],
      recompenses:['Titre de saison','Cadre de saison','Badge saisonnier selon division'] };
  };
  function etatInitial(){ return { version:1, joueurs:{}, resultats:[], equipes:{}, confrontations:{},
    tournois:[], defis:[], file:[], signalements:[], archivesSaisons:[], saisonId:saisonPour().id, seq:0 }; }
  function joueur(etat,pseudo){
    const cle = norm(pseudo);
    if(!etat.joueurs[cle]) etat.joueurs[cle] = { pseudo:String(pseudo).slice(0,20), avatar:'⚔️', niveau:1,
      points:1000, victoires:0, defaites:0, egalites:0, parties:0, abandon:0,
      parUnivers:{}, parJeu:{}, specialites:{}, evolution:[], meilleurRang:null, serie:0, meilleureSerie:0 };
    return etat.joueurs[cle];
  }
  const attendu = (a,b) => 1/(1+Math.pow(10,(b-a)/400));
  function integrite(etat,r){
    if(!r||!r.id||!Array.isArray(r.classement)||r.classement.length<2) return {ok:false,raison:'résultat incomplet'};
    if(etat.resultats.some(x=>x.id===r.id)) return {ok:false,raison:'résultat déjà enregistré'};
    const pseudos = r.classement.map(c=>norm(c.pseudo));
    if(new Set(pseudos).size!==pseudos.length) return {ok:false,raison:'joueur en double'};
    if(r.classement.some(c=>!Number.isFinite(c.score)||c.score<0||c.score>100000)) return {ok:false,raison:'score impossible'};
    if((r.dureeMs||0)>0 && r.dureeMs<3000) return {ok:false,suspect:true,raison:'partie éclair suspecte'};
    return {ok:true};
  }
  /* Points compétitifs : Elo multi-joueurs, difficulté et écart de score
     pondèrent, répétition du même affrontement = rendement décroissant. */
  function enregistrerResultat(etat,r,jeu){
    const controle = integrite(etat,r);
    if(!controle.ok && !controle.suspect) return {enregistre:false,raison:controle.raison};
    const classe = !jeu || jeu.classe !== false;
    const diff = Math.min(3,Math.max(1,(jeu&&jeu.difficulte)||r.difficulte||1));
    const participants = r.classement.map(c=>({c,j:joueur(etat,c.pseudo)}));
    const avant = participants.map(({j})=>j.points);
    const cleAffrontement = participants.map(({j})=>norm(j.pseudo)).sort().join('|')+'|'+(r.jeuId||'');
    const repetitions = etat.resultats.filter(x=>x.cleAffrontement===cleAffrontement).length;
    const facteurAntiArrangement = Math.pow(0.75,Math.min(6,repetitions));
    const deltas = participants.map(({c,j},i)=>{
      if(!classe) return 0;
      const autres = avant.filter((_,k)=>k!==i);
      const moy = autres.reduce((a,b)=>a+b,0)/autres.length;
      const issue = r.egalite&&c.rang===1 ? .5 : c.rang===1 ? 1 : 0;
      const marge = Math.min(.25,Math.abs((c.score||0)-((r.classement[1]||{}).score||0))/4000);
      let delta = Math.round((24+(diff-1)*6)*(issue-attendu(avant[i],moy))*(1+marge)*facteurAntiArrangement);
      if(controle.suspect) delta = Math.round(delta/2);
      return delta;
    });
    const date = r.date || new Date().toISOString();
    participants.forEach(({c,j},i)=>{
      j.points = Math.max(0,j.points+deltas[i]); j.parties++;
      if(r.egalite&&c.rang===1){j.egalites++;} else if(c.rang===1){j.victoires++;j.serie++;} else {j.defaites++;j.serie=0;}
      j.meilleureSerie = Math.max(j.meilleureSerie,j.serie);
      const u = (jeu&&jeu.univers)||r.univers||'football';
      j.parUnivers[u] = j.parUnivers[u]||{points:1000,victoires:0,parties:0};
      j.parUnivers[u].points = Math.max(0,j.parUnivers[u].points+deltas[i]); j.parUnivers[u].parties++;
      if(c.rang===1&&!r.egalite) j.parUnivers[u].victoires++;
      j.parJeu[r.jeuId] = j.parJeu[r.jeuId]||{points:1000,victoires:0,parties:0};
      j.parJeu[r.jeuId].points = Math.max(0,j.parJeu[r.jeuId].points+deltas[i]); j.parJeu[r.jeuId].parties++;
      if(c.rang===1&&!r.egalite) j.parJeu[r.jeuId].victoires++;
      const spec = specialite(jeu);
      if(spec){ j.specialites[spec]=j.specialites[spec]||{points:1000,victoires:0,parties:0};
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
    const entree = { id:r.id, jeuId:r.jeuId, jeuNom:r.jeuNom, univers:(jeu&&jeu.univers)||r.univers||'football',
      date, saison:saisonPour(date).id, classe, suspect:!!controle.suspect, cleAffrontement,
      classement:r.classement.map((c,i)=>({...c,delta:deltas[i],pointsApres:participants[i].j.points})) };
    etat.resultats.unshift(entree); etat.resultats=etat.resultats.slice(0,300);
    majMeilleursRangs(etat);
    return {enregistre:true,entree,deltas,classe,suspect:!!controle.suspect};
  }
  function lignes(etat,opts={}){
    const depuis = opts.periode==='semaine'?Date.now()-7*864e5:opts.periode==='mois'?Date.now()-30*864e5:null;
    const saison = opts.periode==='saison'?saisonPour().id:null;
    const resultats = etat.resultats.filter(r=>(!depuis||new Date(r.date)>=depuis)&&(!saison||r.saison===saison)
      &&(!opts.univers||r.univers===opts.univers)&&(!opts.jeuId||r.jeuId===opts.jeuId));
    const map = {};
    resultats.forEach(r=>r.classement.forEach(c=>{
      const j=joueur(etat,c.pseudo), cle=norm(c.pseudo);
      map[cle]=map[cle]||{pseudo:j.pseudo,avatar:j.avatar,niveau:j.niveau,points:1000,victoires:0,parties:0,evolution:0};
      map[cle].points+=c.delta||0; map[cle].parties++; if(c.rang===1&&!r.egalite)map[cle].victoires++;
      map[cle].evolution=c.delta||0;
    }));
    let liste = Object.values(map);
    if(opts.specialite) liste = Object.values(etat.joueurs).filter(j=>j.specialites[opts.specialite])
      .map(j=>({pseudo:j.pseudo,avatar:j.avatar,niveau:j.niveau,points:j.specialites[opts.specialite].points,
        victoires:j.specialites[opts.specialite].victoires,parties:j.specialites[opts.specialite].parties,
        evolution:(j.evolution[j.evolution.length-1]||{}).delta||0}));
    if(opts.amis) { const set=new Set(opts.amis.map(norm)); liste=liste.filter(x=>set.has(norm(x.pseudo))); }
    liste.sort((a,b)=>b.points-a.points||b.victoires-a.victoires||a.pseudo.localeCompare(b.pseudo));
    let rang=0,precedent=null;
    liste.forEach((x,i)=>{ if(!precedent||x.points!==precedent.points||x.victoires!==precedent.victoires)rang=i+1;
      x.position=rang; x.division=division(x.points); precedent=x; });
    return liste;
  }
  function majMeilleursRangs(etat){ lignes(etat).forEach(x=>{ const j=joueur(etat,x.pseudo);
    j.meilleurRang=j.meilleurRang?Math.min(j.meilleurRang,x.position):x.position; }); }
  function resetSaison(etat){
    const classement=lignes(etat,{periode:'saison'});
    etat.archivesSaisons.unshift({saison:etat.saisonId,date:new Date().toISOString(),classement});
    Object.values(etat.joueurs).forEach(j=>{ j.points=Math.round(1000+(j.points-1000)/2);
      Object.values(j.parUnivers).forEach(u=>u.points=Math.round(1000+(u.points-1000)/2));
      Object.values(j.specialites).forEach(u=>u.points=Math.round(1000+(u.points-1000)/2)); });
    etat.saisonId=saisonPour(new Date(Date.now()+864e5)).id;
    return classement;
  }
  /* Matchmaking compétitif : critères élargis progressivement, jamais infini. */
  function criteresFile(entree,maintenant=Date.now()){
    const attente=(maintenant-entree.depuis)/1000;
    return { ecartPoints: attente<15?100:attente<30?200:attente<45?350:600,
      difficulteToleree: attente<30?0:1, attente, repli:attente>=60 };
  }
  function chercherMatch(file,candidats,maintenant=Date.now()){
    const crit=criteresFile(file,maintenant);
    const compatibles=candidats.filter(c=>norm(c.pseudo)!==norm(file.pseudo)
      &&c.jeuId===file.jeuId&&(!file.variante||!c.variante||c.variante===file.variante)
      &&Math.abs((c.points||1000)-(file.points||1000))<=crit.ecartPoints
      &&Math.abs((c.difficulte||1)-(file.difficulte||1))<=crit.difficulteToleree)
      .sort((a,b)=>Math.abs(a.points-file.points)-Math.abs(b.points-file.points));
    return { compatibles:compatibles.slice(0,Math.max(1,(file.joueurs||2)-1)), criteres:crit,
      complet:compatibles.length>=(file.joueurs||2)-1 };
  }
  /* Tournois locaux réels. */
  function creerTournoi(etat,opts){
    const participants=[...new Set((opts.participants||[]).map(p=>String(p).trim()).filter(Boolean))];
    if(participants.length<2) return {ok:false,raison:'2 participants minimum'};
    const format=opts.format||'elimination';
    const tournoi={id:'tour-'+Date.now()+'-'+(++etat.seq),nom:opts.nom||'Tournoi local',format,
      visibilite:opts.visibilite||'prive',jeuId:opts.jeuId||'quiz-foot-express',participants,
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
  function avancerTournoi(etat,tournoi){
    const enCours=tournoi.matchs.filter(m=>m.statut==='a-jouer');
    if(enCours.length) return tournoi;
    if(tournoi.format==='points'||tournoi.format==='groupes'){
      const classement=Object.entries(tournoi.points).sort((a,b)=>b[1]-a[1]);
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
    const uniques=[...new Set([...(tournoi.enAttente||[]),...gagnants])]; tournoi.enAttente=null;
    sources.forEach(m=>m.consomme=true);
    if(uniques.length===1){ tournoi.statut='termine'; tournoi.vainqueur=uniques[0]; return tournoi; }
    const tour='Tour '+(1+Math.max(...tournoi.matchs.map(m=>parseInt(String(m.phase).replace(/\D/g,''))||1)));
    for(let i=0;i+1<uniques.length;i+=2)
      tournoi.matchs.push({id:tournoi.id+'-'+tour+'-'+i,a:uniques[i],b:uniques[i+1],phase:uniques.length===2?'Finale':tour,statut:'a-jouer',vainqueur:null});
    if(uniques.length%2) tournoi.matchs.push({id:tournoi.id+'-'+tour+'-bye',a:uniques[uniques.length-1],b:null,phase:tour,statut:'termine',vainqueur:uniques[uniques.length-1],bye:true});
    return tournoi;
  }
  function resultatMatchTournoi(etat,tournoiId,matchId,vainqueur){
    const t=etat.tournois.find(x=>x.id===tournoiId); if(!t)return{ok:false,raison:'tournoi introuvable'};
    const m=t.matchs.find(x=>x.id===matchId&&x.statut==='a-jouer'); if(!m)return{ok:false,raison:'match déjà joué'};
    if(![m.a,m.b].some(p=>norm(p)===norm(vainqueur)))return{ok:false,raison:'vainqueur hors match'};
    m.statut='termine'; m.vainqueur=vainqueur;
    if(t.format==='points'||t.format==='groupes') t.points[vainqueur]=(t.points[vainqueur]||0)+3;
    avancerTournoi(etat,t); return {ok:true,tournoi:t};
  }
  function creerDefi(etat,opts){
    if(!opts.de||!opts.contre||norm(opts.de)===norm(opts.contre))return{ok:false,raison:'adversaire invalide'};
    const defi={id:'defi-'+Date.now()+'-'+(++etat.seq),de:opts.de,contre:opts.contre,jeuId:opts.jeuId||'quiz-foot-express',
      variante:opts.variante||'classique',manches:opts.manches||5,victoire:opts.victoire||'plus haut score',
      dureeMin:opts.dureeMin||5,enjeu:opts.enjeu||'points compétitifs',statut:'en-attente',date:new Date().toISOString(),vainqueur:null};
    etat.defis.unshift(defi); return {ok:true,defi};
  }
  function signalerPartie(etat,id,motif){ etat.signalements.unshift({id,motif:String(motif||'Suspect').slice(0,80),
    date:new Date().toISOString(),statut:'local-en-attente-serveur'}); return true; }
  function abandon(etat,pseudo){ const j=joueur(etat,pseudo); j.abandon++; j.points=Math.max(0,j.points-15);
    return {abandons:j.abandon,penalite:15,suspect:j.abandon>=3}; }
  function equipesClassement(etat){
    return Object.entries(etat.equipes).map(([nom,e])=>({nom,...e,
      ratio:e.parties?Math.round(100*e.victoires/e.parties):0}))
      .sort((a,b)=>b.points-a.points||b.victoires-a.victoires);
  }
  function enregistrerEquipes(etat,assignations,classement,egalite){
    const noms=[...new Set(Object.values(assignations||{}))]; if(noms.length<2)return null;
    const scores={}; noms.forEach(n=>scores[n]=0);
    classement.forEach(c=>{const e=assignations[norm(c.pseudo)]; if(e)scores[e]+=c.score||0;});
    const tri=Object.entries(scores).sort((a,b)=>b[1]-a[1]);
    const gagnante=egalite||tri[0][1]===tri[1][1]?null:tri[0][0];
    noms.forEach(n=>{ const e=etat.equipes[n]||(etat.equipes[n]={points:1000,victoires:0,defaites:0,egalites:0,parties:0,serie:0,meilleureSerie:0,joueurs:[]});
      e.parties++; e.joueurs=[...new Set([...e.joueurs,...Object.keys(assignations).filter(p=>assignations[p]===n)])];
      if(!gagnante){e.egalites++;}else if(n===gagnante){e.victoires++;e.points+=18;e.serie++;}else{e.defaites++;e.points=Math.max(0,e.points-12);e.serie=0;}
      e.meilleureSerie=Math.max(e.meilleureSerie,e.serie); });
    return {scores,gagnante};
  }
  const api={DIVISIONS,SPECIALITES,specialite,division,saisonPour,etatInitial,joueur,integrite,enregistrerResultat,
    lignes,resetSaison,criteresFile,chercherMatch,creerTournoi,resultatMatchTournoi,avancerTournoi,creerDefi,
    signalerPartie,abandon,equipesClassement,enregistrerEquipes,norm};
  if(typeof document==='undefined') return api;

  /* ---------- UI ---------- */
  const $=s=>document.querySelector(s);
  const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  let etat; try{etat=JSON.parse(localStorage.getItem('qiduel-competitif-v1')||'null');}catch{etat=null;}
  if(!etat||!etat.joueurs) etat=etatInitial();
  let onglet='classements', filtre={periode:'saison',univers:'',jeuId:'',specialite:'',amis:false};
  let mondialUnivers='', mondialCache=null, mondialEnCours=0;
  const sauver=()=>localStorage.setItem('qiduel-competitif-v1',JSON.stringify(etat));
  const locaux=()=>{try{return JSON.parse(localStorage.getItem('qiduel-joueurs-locaux')||'[]');}catch{return[];}};
  const profil=()=>window.QIDUEL_SOCIAL?.etat?.().profil||{pseudo:locaux()[0]||'Invité',avatar:'q-duel'};
  const avatarIcone=pseudo=>{ const p=profil();
    if(norm(p.pseudo)===norm(pseudo)&&window.QIDUEL_SOCIAL){const a=QIDUEL_SOCIAL.AVATARS.find(x=>x.id===p.avatar);if(a)return a.icone;}
    return (etat.joueurs[norm(pseudo)]||{}).avatar||'⚔️'; };
  function feuille(){let f=$('#feuille-competitif');if(f)return f;f=document.createElement('section');
    f.className='feuille feuille-large';f.id='feuille-competitif';f.setAttribute('aria-labelledby','t-competitif');
    document.body.appendChild(f);return f;}
  function tableHtml(liste,vide){
    if(!liste.length)return '<p class="salon-note">'+esc(vide)+'</p>';
    return '<div class="comp-table" role="table">'+liste.map(x=>`<div class="comp-ligne ${norm(x.pseudo)===norm(profil().pseudo)?'moi':''}">
      <b>${x.position}</b><span class="comp-ava">${avatarIcone(x.pseudo)}</span>
      <span class="comp-nom"><b>${esc(x.pseudo)}</b><small>${x.division.icone} ${x.division.nom} ${x.division.palier} · niv. ${x.niveau||1}</small></span>
      <span class="comp-pts"><b>${x.points}</b><small>${x.victoires} V · ${x.parties} parties</small></span>
      <span class="comp-evo ${x.evolution>=0?'plus':'moins'}">${x.evolution>=0?'▲ +':'▼ '}${x.evolution}</span></div>`).join('')+'</div>';
  }
  function tableMondiale(lignes){
    if(!lignes.length)return '<p class="salon-note">Personne au classement mondial pour l’instant : joue une partie synchronisée pour y entrer.</p>';
    const monId=profil().idPublic||'';
    return '<div class="comp-table" role="table">'+lignes.map(x=>{
      const div=division(x.points);
      const moi=norm(x.pseudo)===norm(profil().pseudo)||(monId&&x.idPublic===monId);
      const ava=(window.QIDUEL_SOCIAL?.AVATARS||[]).find(a=>a.id===x.avatar);
      return `<div class="comp-ligne ${moi?'moi':''}">
      <b>${x.position}</b><span class="comp-ava">${ava?ava.icone:'⚔️'}</span>
      <span class="comp-nom"><b>${esc(x.pseudo)}${moi?' · toi':''}</b><small>${div.icone} ${div.nom} ${div.palier}${x.niveau?' · niv. '+x.niveau:''}</small></span>
      <span class="comp-pts"><b>${x.points}</b><small>${x.victoires} V · ${x.parties} parties</small></span></div>`;}).join('')+'</div>';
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
        <label>Mini-jeu<select id="c-jeu"><option value="">Tous</option>${jeux.map(j=>`<option value="${j.id}">${esc(j.nom)}${j.classe===false?' · occasionnel':' · classé'}</option>`).join('')}</select></label>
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
        <label>Jeu<select id="c-tour-jeu">${jeux.filter(j=>j.statut==='nouveau').map(j=>`<option value="${j.id}">${esc(j.nom)}</option>`).join('')}</select></label>
        <button class="btn-primaire" type="submit">Créer le tournoi</button></form>
      <h3>Équipes locales</h3><p class="salon-note">Corail contre Cyan pour les prochaines parties locales.</p>
      ${noms.map(n=>`<div class="ami-ligne"><span><b>${esc(n)}</b></span><button data-equipe="${esc(n)}|Corail">🔴 Corail</button><button data-equipe="${esc(n)}|Cyan">🔵 Cyan</button></div>`).join('')}
      <h3>Tes tournois</h3>${etat.tournois.length?etat.tournois.map(t=>`<div class="comp-tournoi"><b>${esc(t.nom)}</b> <small>${esc(t.format)} · ${esc(t.statut)}${t.vainqueur?' · 🏆 '+esc(t.vainqueur):''}</small>
        ${t.matchs.map(m=>`<p class="salon-note">${esc(m.phase)} : ${esc(m.a)} ${m.b?'contre '+esc(m.b):'(exempt)'} ${m.vainqueur?'· vainqueur '+esc(m.vainqueur):''}
        ${m.statut==='a-jouer'&&m.b?`<button class="lien-btn" data-jouer-match="${t.id}|${m.id}">Jouer ce match</button>`:''}</p>`).join('')}</div>`).join(''):'<p class="salon-note">Aucun tournoi pour le moment.</p>'}`;
    } else {
      const noms=locaux().filter(n=>norm(n)!==norm(profil().pseudo));
      corps=`<h3>Défier un ami en local</h3><form id="c-defi" class="salon-form">
        <label>Adversaire<select id="c-defi-contre">${noms.map(n=>`<option>${esc(n)}</option>`).join('')}</select></label>
        <label>Jeu<select id="c-defi-jeu">${jeux.filter(j=>j.statut==='nouveau').map(j=>`<option value="${j.id}">${esc(j.nom)}</option>`).join('')}</select></label>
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
      localStorage.setItem('qiduel-joueurs-locaux',JSON.stringify([m.a,m.b]));sauver();
      window.fermerFeuilles?.();window.QIDUEL_LANCER?.(t.jeuId);});
    const formD=f.querySelector('#c-defi');
    if(formD)formD.onsubmit=e=>{e.preventDefault();const contre=$('#c-defi-contre').value,jeuId=$('#c-defi-jeu').value;
      const r=creerDefi(etat,{de:profil().pseudo,contre,jeuId,variante:$('#c-defi-var').value,manches:+$('#c-defi-manches').value});
      if(r.ok){r.defi.statut='accepte-local';etat.defiEnCours={defiId:r.defi.id,participants:[profil().pseudo,contre],joueursAvant:locaux()};
        localStorage.setItem('qiduel-joueurs-locaux',JSON.stringify([profil().pseudo,contre]));}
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
  api.enregistrerResultatLocal=(r)=>{
    const jeu=(window.QIDUEL_CATALOGUE?.JEUX||[]).find(j=>j.id===r.jeuId);
    r.classement.forEach(c=>{const j=joueur(etat,c.pseudo);j.niveau=window.QIDUEL_SOCIAL?QIDUEL_SOCIAL.stats(QIDUEL_SOCIAL.etat().historique).niveau:j.niveau;});
    const res=enregistrerResultat(etat,r,jeu);
    if(res.enregistre){mondialCache=null;
      if(etat.assignations) enregistrerEquipes(etat,etat.assignations,r.classement,r.egalite);
      const vainqueur=r.egalite?null:(r.classement.find(c=>c.rang===1)||{}).pseudo;
      if(etat.matchEnCours&&vainqueur){resultatMatchTournoi(etat,etat.matchEnCours.tournoiId,etat.matchEnCours.matchId,vainqueur);
        localStorage.setItem('qiduel-joueurs-locaux',JSON.stringify(etat.matchEnCours.joueursAvant));etat.matchEnCours=null;}
      if(etat.defiEnCours){const d=etat.defis.find(x=>x.id===etat.defiEnCours.defiId);
        if(d){d.statut='termine';d.vainqueur=vainqueur||'Égalité';}
        localStorage.setItem('qiduel-joueurs-locaux',JSON.stringify(etat.defiEnCours.joueursAvant));etat.defiEnCours=null;}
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

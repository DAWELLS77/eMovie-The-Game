'use strict';
/* QIDUEL PROMPT 007 — profils, avatars, amis, présence, stats.
   Modèle pur testable + UI navigateur. Local réel sur l'appareil,
   synchronisé avec le compte (compte-online.js) quand il répond ;
   jamais de faux compte, jamais de fausse synchronisation. */
const QIDUEL_SOCIAL = (() => {
  const AVATARS = [
    {id:'q-duel',icone:'⚔️',nom:'eMovie Duel',categorie:'eMovie',rarete:'commun',niveau:1},
    {id:'ballon',icone:'⚽',nom:'Ballon',categorie:'Football',rarete:'commun',niveau:1},
    {id:'etoile',icone:'⭐',nom:'Étoile',categorie:'Anime',rarete:'commun',niveau:1},
    {id:'clap',icone:'🎬',nom:'Clap',categorie:'Cinéma',rarete:'commun',niveau:1},
    {id:'gardien',icone:'🧤',nom:'Gardien',categorie:'Football',rarete:'rare',niveau:2},
    {id:'ninja',icone:'🥷',nom:'Ninja',categorie:'Anime',rarete:'rare',niveau:2},
    {id:'oscar',icone:'🏆',nom:'Trophée',categorie:'Cinéma',rarete:'rare',niveau:2},
    {id:'legende',icone:'👑',nom:'Légende',categorie:'eMovie',rarete:'epique',niveau:4},
    {id:'dragon',icone:'🐉',nom:'Dragon',categorie:'Anime',rarete:'epique',niveau:4},
    {id:'buteur',icone:'🎯',nom:'Buteur',categorie:'Football',rarete:'legendaire',niveau:6},
  ];
  const CADRES=[{id:'aucun',nom:'Aucun',niveau:1},{id:'corail',nom:'Corail',niveau:1},{id:'cyan',nom:'Cyan',niveau:1},{id:'lime',nom:'Lime victoire',niveau:3},{id:'or',nom:'Or légende',niveau:5}];
  const BANNIERES=[{id:'arene',nom:'Arène violette',css:'linear-gradient(120deg,#7C3AED,#160B2E)'},{id:'duel',nom:'Corail contre cyan',css:'linear-gradient(100deg,#FF5A5F,#241243 52%,#22D3EE)'},{id:'stade',nom:'Stade',css:'linear-gradient(120deg,#14532d,#22C55E)'},{id:'shonen',nom:'Shōnen',css:'linear-gradient(120deg,#831843,#F472B6)'},{id:'cinema',nom:'Salle obscure',css:'linear-gradient(120deg,#451a03,#FBBF24)'}];
  const STATUTS=['en-ligne','hors-ligne','en-partie','disponible','occupe'];
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  /* Échappement HTML complet, attributs compris : guillemets, apostrophe
     et backtick. Tout pseudo/id serveur passe par ici avant innerHTML. */
  const esc=s=>String(s??'').replace(/[&<>"'`]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;'}[c]));
  const idPublic=(rand=Math.random)=>'QD-'+Array.from({length:6},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(rand()*31)]).join('');
  function profilInitial(pseudo='Invité',rand){return{version:1,pseudo:String(pseudo).slice(0,20)||'Invité',idPublic:idPublic(rand),avatar:'q-duel',cadre:'corail',couleur:'#FF5A5F',banniere:'duel',presentation:'',creeLe:new Date().toISOString(),statut:'disponible',visibilite:'public',masquerStats:false,invitations:'tous',presenceVisible:true,compte:'invite'};}
  function niveau(xp){return (typeof QIDUEL_PROG!=='undefined')?QIDUEL_PROG.niveau(xp):Math.max(1,Math.floor(Math.sqrt(Math.max(0,xp)/100))+1);}
  function stats(historique=[]){
    const s={parties:historique.length,victoires:0,defaites:0,egalites:0,tempsMs:0,xp:0,serieActuelle:0,meilleureSerie:0,meilleurScore:0,parJeu:{},parUnivers:{}};
    let serie=0;
    [...historique].reverse().forEach(h=>{s.tempsMs+=h.dureeMs||0;s.xp+=h.xp||0;s.meilleurScore=Math.max(s.meilleurScore,h.score||0);
      if(h.issue==='victoire'){s.victoires++;serie++;}else if(h.issue==='defaite'){s.defaites++;serie=0;}else{s.egalites++;}
      s.meilleureSerie=Math.max(s.meilleureSerie,serie);
      s.parJeu[h.jeuId]=(s.parJeu[h.jeuId]||0)+1;s.parUnivers[h.univers]=(s.parUnivers[h.univers]||0)+1;});
    s.serieActuelle=serie;s.tauxVictoire=s.parties?Math.round(100*s.victoires/s.parties):0;s.niveau=niveau(s.xp);
    s.jeuxPreferes=Object.entries(s.parJeu).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([jeuId,parties])=>({jeuId,parties}));
    return s;
  }
  function badges(st){const b=[];const add=(id,nom,icone,ok)=>{if(ok)b.push({id,nom,icone});};
    add('premier-duel','Premier duel','⚔️',st.parties>=1);add('premiere-victoire','Première victoire','🏆',st.victoires>=1);
    add('serie-3','Série de 3','🔥',st.meilleureSerie>=3);add('habitue','Habitué · 10 parties','🎮',st.parties>=10);
    add('trois-univers','Trois univers','🌌',Object.keys(st.parUnivers).length>=3);add('niveau-5','Niveau 5','👑',st.niveau>=5);return b;}
  function avatarDebloque(a,st){return st.niveau>=a.niveau;}
  function enregistrerResultat(etat,r){
    const moi=r.classement.find(c=>norm(c.pseudo)===norm(etat.profil.pseudo));
    const recents=[...new Set(r.classement.map(c=>c.pseudo).filter(p=>norm(p)!==norm(etat.profil.pseudo)))];
    recents.forEach(p=>{if(!etat.recents.some(x=>norm(x.pseudo)===norm(p)))etat.recents.unshift({pseudo:p,idPublic:'',vuLe:new Date().toISOString()});});
    etat.recents=etat.recents.slice(0,20);
    if(!moi)return{enregistre:false,raison:'profil absent de la partie'};
    const issue=r.egalite&&moi.rang===1?'egalite':(moi.rang===1?'victoire':'defaite');
    const jour=new Date().toISOString().slice(0,10);
    const xp=(typeof QIDUEL_PROG!=='undefined')?QIDUEL_PROG.calculerXP({issue,score:moi.score||0,difficulte:r.difficulte||1,dureeMs:r.dureeMs||0,decouverte:!etat.historique.some(h=>h.jeuId===r.jeuId),avecAmis:r.classement.length>2,serie:stats(etat.historique).serieActuelle,repetitionsJour:etat.historique.filter(h=>h.jeuId===r.jeuId&&String(h.date).slice(0,10)===jour).length,xpJour:etat.historique.filter(h=>String(h.date).slice(0,10)===jour).reduce((a,h)=>a+(h.xp||0),0)}):(issue==='victoire'?60:issue==='egalite'?35:20);
    const entree={id:r.id||('partie-'+Date.now()),jeuId:r.jeuId,jeuNom:r.jeuNom,univers:r.univers||'football',date:r.date||new Date().toISOString(),dureeMs:r.dureeMs||0,score:moi.score||0,rang:moi.rang,joueurs:r.classement.length,issue,xp,adversaires:r.classement.filter(c=>norm(c.pseudo)!==norm(etat.profil.pseudo)).map(c=>c.pseudo),mode:r.mode||'local',competition:r.competition||null,source:r.source||'local',details:r.details||{}};
    if(etat.historique.some(h=>h.id===entree.id))return{enregistre:false,raison:'déjà enregistré'};
    etat.historique.unshift(entree);etat.historique=etat.historique.slice(0,100);
    return{enregistre:true,entree};
  }
  function etatInitial(pseudo,rand){return{profil:profilInitial(pseudo,rand),historique:[],amis:[],demandes:[],recents:[],bloques:[],signalements:[],proprietaireUid:'',idPublicEnAttenteServeur:false};}
  function regenererIdPublic(etat,rand){const ancien=etat.profil.idPublic;let nouveau=ancien;
    for(let i=0;i<20&&nouveau===ancien;i++)nouveau=idPublic(rand);
    etat.profil.idPublic=nouveau;etat.idPublicEnAttenteServeur=true;return nouveau;}
  /* Changement de compte ou déconnexion : les amis et demandes de
     l'ancien compte disparaissent tout de suite, et l'identifiant
     public est régénéré en attendant celui que le serveur attribuera
     (jamais l'ancien, qui appartient à l'ancien compte). */
  function purgerCompte(etat,options={}){etat.amis=[];etat.demandes=[];
    etat.proprietaireUid=options.uid||'';regenererIdPublic(etat,options.rand);
    if(options.compte)etat.profil.compte=options.compte;return etat;}
  /* Prépare le carnet pour un uid : purge si le propriétaire change,
     adoption silencieuse au premier branchement (état hérité). */
  function preparerPourUid(etat,uid){if(!uid)return{change:false};
    if(etat.proprietaireUid&&etat.proprietaireUid!==uid){purgerCompte(etat,{uid});return{change:true};}
    if(!etat.proprietaireUid){etat.proprietaireUid=uid;return{change:false,adopte:true};}
    return{change:false};}
  /* Fusion serveur -> carnet local (pur) : le serveur fait foi
     pour ce qui est en ligne, le local seul (hors ligne) est conservé —
     mais seulement pour le même compte. Ids de demandes encodés : un
     pseudo hostile ne peut pas casser l'attribut data-accepter. */
  function appliquerOnlineEtat(etat,{uid='',profil,amis=[],demandes=[],demandesEnvoyees=[],compte}={}){
    if(uid)preparerPourUid(etat,uid);
    if(profil&&typeof profil==='object'){
      const p=etat.profil,prends=(cle,valeur)=>{if(valeur!==null&&valeur!==undefined&&valeur!=='')p[cle]=valeur;};
      prends('pseudo',profil.pseudo);
      const idServeur=profil.public_id||profil.id_public||profil.idPublic;
      if(idServeur){p.idPublic=String(idServeur);etat.idPublicEnAttenteServeur=false;}
      prends('avatar',profil.avatar);prends('presentation',profil.presentation);
      prends('visibilite',profil.visibilite);prends('invitations',profil.invitations);
      prends('statut',profil.statut);
      if(typeof profil.presence_visible==='boolean')p.presenceVisible=profil.presence_visible;
      if(typeof profil.presenceVisible==='boolean')p.presenceVisible=profil.presenceVisible;
    }
    if(compte)etat.profil.compte=compte;
    const cleJoueur=x=>norm(x.userId||x.idPublic||x.pseudo);
    const fusionnerListe=(locale,serveur)=>{
      const parCle=new Map(locale.filter(x=>!x.online).map(x=>[cleJoueur(x),x]));
      serveur.forEach(x=>parCle.set(cleJoueur(x),{...(parCle.get(cleJoueur(x))||{}),...x,online:true}));
      return [...parCle.values()];
    };
    etat.amis=fusionnerListe(etat.amis,amis);
    const demandesLocales=etat.demandes.filter(d=>!d.online);
    const demandesServeur=[
      ...demandes.map(a=>({id:'srv-entrante-'+encodeURIComponent(cleJoueur(a)),sens:'entrante',statut:'en-attente',autre:a,online:true,date:new Date().toISOString()})),
      ...demandesEnvoyees.map(a=>({id:'srv-sortante-'+encodeURIComponent(cleJoueur(a)),sens:'sortante',statut:'en-attente',autre:a,online:true,date:new Date().toISOString()})),
    ];
    etat.demandes=[...demandesServeur,...demandesLocales];
    return etat;
  }
  function rechercher(etat,q){const n=norm(q);if(!n)return[];
    const pool=[...etat.amis,...etat.recents,...etat.demandes.map(d=>d.autre)];
    return [...new Map(pool.filter(p=>norm(p.pseudo).includes(n)||norm(p.idPublic).includes(n)).map(p=>[norm(p.pseudo)+'|'+norm(p.idPublic),p])).values()]
      .filter(p=>!etat.bloques.some(b=>norm(b.pseudo)===norm(p.pseudo)));}
  function demanderAmi(etat,autre){
    if(!autre.pseudo||norm(autre.pseudo)===norm(etat.profil.pseudo))return{ok:false,raison:'pseudo invalide'};
    if(etat.bloques.some(b=>norm(b.pseudo)===norm(autre.pseudo)))return{ok:false,raison:'utilisateur bloqué'};
    if(etat.amis.some(a=>norm(a.pseudo)===norm(autre.pseudo)))return{ok:false,raison:'déjà ami'};
    if(etat.demandes.some(d=>d.sens==='sortante'&&d.statut==='en-attente'&&norm(d.autre.pseudo)===norm(autre.pseudo)))return{ok:false,raison:'demande déjà envoyée'};
    const d={id:'dem-'+Date.now()+'-'+etat.demandes.length,sens:'sortante',statut:'en-attente',autre:{pseudo:autre.pseudo,idPublic:autre.idPublic||''},date:new Date().toISOString()};
    etat.demandes.unshift(d);return{ok:true,demande:d};
  }
  function recevoirDemande(etat,autre){const d={id:'dem-'+Date.now()+'-'+etat.demandes.length,sens:'entrante',statut:'en-attente',autre:{pseudo:autre.pseudo,idPublic:autre.idPublic||''},date:new Date().toISOString()};etat.demandes.unshift(d);return d;}
  function repondreDemande(etat,id,accepter){const d=etat.demandes.find(x=>x.id===id&&x.statut==='en-attente');if(!d)return{ok:false};
    if(d.sens==='sortante'&&!accepter){d.statut='annulee';return{ok:true};}
    if(d.sens!=='entrante')return{ok:false,raison:'réponse réservée au destinataire'};
    d.statut=accepter?'acceptee':'refusee';if(accepter&&!etat.amis.some(a=>norm(a.pseudo)===norm(d.autre.pseudo)))etat.amis.unshift({...d.autre,depuis:new Date().toISOString()});return{ok:true};}
  function retirerAmi(etat,pseudo){const n=etat.amis.length;etat.amis=etat.amis.filter(a=>norm(a.pseudo)!==norm(pseudo));return n!==etat.amis.length;}
  function bloquer(etat,pseudo){retirerAmi(etat,pseudo);etat.demandes=etat.demandes.filter(d=>norm(d.autre.pseudo)!==norm(pseudo));
    if(!etat.bloques.some(b=>norm(b.pseudo)===norm(pseudo)))etat.bloques.unshift({pseudo,date:new Date().toISOString()});return true;}
  function debloquer(etat,pseudo){const n=etat.bloques.length;etat.bloques=etat.bloques.filter(b=>norm(b.pseudo)!==norm(pseudo));return n!==etat.bloques.length;}
  function signaler(etat,pseudo,motif){etat.signalements.unshift({pseudo,motif:String(motif||'Autre').slice(0,80),date:new Date().toISOString(),statut:'local-en-attente-online'});return true;}
  function peutVoirProfil(profil,relation){return profil.visibilite==='public'||relation==='soi'||(profil.visibilite==='amis'&&relation==='ami');}
  function invitationAutorisee(profil,relation){return profil.invitations==='tous'||(profil.invitations==='amis'&&relation==='ami');}
  const api={AVATARS,CADRES,BANNIERES,STATUTS,etatInitial,profilInitial,stats,badges,avatarDebloque,enregistrerResultat,rechercher,demanderAmi,recevoirDemande,repondreDemande,retirerAmi,bloquer,debloquer,signaler,peutVoirProfil,invitationAutorisee,norm,esc,regenererIdPublic,purgerCompte,preparerPourUid,appliquerOnlineEtat};
  if(typeof document==='undefined')return api;

  /* ---------- UI navigateur ---------- */
  const $=s=>document.querySelector(s);
  let etat;try{etat=JSON.parse(localStorage.getItem('qiduel-social-v1')||'null');}catch{etat=null;}
  if(!etat||!etat.profil){const locaux=(()=>{try{return JSON.parse(localStorage.getItem('qiduel-joueurs-locaux')||'[]');}catch{return[];}})();etat=etatInitial(locaux[0]||'Invité');sauver();}
  /* Migration douce des états hérités : champs du carnet toujours présents. */
  for(const cle of['historique','amis','demandes','recents','bloques','signalements'])if(!Array.isArray(etat[cle]))etat[cle]=[];
  if(typeof etat.proprietaireUid!=='string')etat.proprietaireUid='';
  etat.idPublicEnAttenteServeur=etat.idPublicEnAttenteServeur===true;
  if(!etat.profil.idPublic)regenererIdPublic(etat);
  function sauver(){try{localStorage.setItem('qiduel-social-v1',JSON.stringify(etat));}catch{}rendreAvatarHeader();}
  /* CSS profil scopé (styles.css hors zone) : débordements pseudo/email
     longs, identités d'amis et formulaires sur petit écran. */
  function installerCssProfil(){if(document.getElementById('emovie-profil-css'))return;
    const style=document.createElement('style');style.id='emovie-profil-css';
    style.textContent='#feuille-profil *{box-sizing:border-box}'
      +'#feuille-profil .profil-banniere{flex-wrap:nowrap;align-items:center}'
      +'#feuille-profil .profil-infos{min-width:0;flex:1 1 auto}'
      +'#feuille-profil .profil-avatar{width:76px;height:76px;aspect-ratio:1;flex:0 0 76px;border-radius:50%;display:grid;place-items:center;font-size:38px;line-height:1;overflow:hidden}'
      +'#feuille-profil .profil-perso{border:1px solid rgba(255,255,255,.16);border-radius:20px;padding:16px;margin:14px 0;background:rgba(255,255,255,.05)}'
      +'#feuille-profil .profil-perso h3{margin:0 0 4px}'
      +'#feuille-profil .perso-label{font-weight:900;margin:14px 0 8px}'
      +'#feuille-profil .perso-avatars{display:flex;gap:8px;overflow-x:auto;padding:4px 2px 10px}'
      +'#feuille-profil .perso-avatars button{flex:0 0 58px;width:58px;height:58px;aspect-ratio:1;border-radius:50%;font-size:28px;line-height:1;display:grid;place-items:center;border:2px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);cursor:pointer}'
      +'#feuille-profil .perso-avatars button.choisi{border-color:#A3E635;box-shadow:0 0 0 2px rgba(163,230,53,.35)}'
      +'#feuille-profil .perso-avatars button:disabled{opacity:.35}'
      +'#feuille-profil .perso-swatches{display:flex;gap:10px;flex-wrap:wrap;align-items:center}'
      +'#feuille-profil .perso-swatches button{width:44px;height:44px;aspect-ratio:1;border-radius:50%;border:2px solid rgba(255,255,255,.25);cursor:pointer;padding:0}'
      +'#feuille-profil .perso-swatches button.choisi{border-color:#FFF7ED;box-shadow:0 0 0 3px rgba(255,247,237,.35)}'
      +'#feuille-profil .perso-bannieres{display:grid;grid-template-columns:repeat(auto-fit,minmax(56px,1fr));gap:8px}'
      +'#feuille-profil .perso-bannieres button{height:44px;border-radius:14px;border:2px solid rgba(255,255,255,.2);cursor:pointer;padding:0}'
      +'#feuille-profil .perso-bannieres button.choisi{border-color:#FFF7ED;box-shadow:0 0 0 3px rgba(255,247,237,.35)}'
      +'#feuille-profil .btn-personnaliser{width:100%;min-height:52px;border-radius:16px;border:0;background:linear-gradient(135deg,#FF5A5F,#7C3AED);color:#FFF7ED;font-weight:900;font-size:16px;cursor:pointer;margin:0 0 6px}'
      +'#feuille-profil .compte-mdp-zone{margin-top:10px}'
      +'#feuille-profil .compte-mdp-zone[hidden]{display:none}'
      +'#feuille-profil .profil-banniere h2,#feuille-profil .profil-banniere p{overflow-wrap:anywhere}'
      +'#feuille-profil .profil-stats>div{min-width:0}'
      +'#feuille-profil .compte-carte p,#feuille-profil .compte-carte b{overflow-wrap:anywhere}'
      +'#feuille-profil .ami-identite{min-width:0}'
      +'#feuille-profil .ami-identite b,#feuille-profil .ami-identite small{overflow-wrap:anywhere}'
      +'#feuille-profil .ami-actions{max-width:100%}'
      +'#feuille-profil .ami-ligne button{max-width:100%;white-space:normal}'
      +'#feuille-profil .ami-form input{min-width:0}'
      +'#feuille-profil input,#feuille-profil select{max-width:100%}'
      +'@media(max-width:480px){#feuille-profil .profil-avatar{width:68px;height:68px;flex-basis:68px;font-size:34px}'
      +'#feuille-profil .ami-actions{flex-basis:100%}}';
    document.head.appendChild(style);}
  function avatarDe(p){return AVATARS.find(a=>a.id===p.avatar)||AVATARS[0];}
  function rendreAvatarHeader(){const a=document.querySelector('header .avatar');if(!a)return;a.textContent=avatarDe(etat.profil).icone;a.title=etat.profil.pseudo+' · '+etat.profil.idPublic;a.style.cursor='pointer';a.setAttribute('role','button');a.setAttribute('tabindex','0');a.onclick=()=>ouvrirProfil();a.onkeydown=e=>{if(e.key==='Enter')ouvrirProfil();};}
  function feuille(){let f=$('#feuille-profil');if(f)return f;f=document.createElement('section');f.className='feuille feuille-large';f.id='feuille-profil';f.setAttribute('aria-labelledby','t-profil');document.body.appendChild(f);return f;}
  function ouvrirProfil(){installerCssProfil();const f=feuille();const p=etat.profil,st=stats(etat.historique),bd=badges(st),av=avatarDe(p),ban=BANNIERES.find(b=>b.id===p.banniere)||BANNIERES[0];
    const mins=Math.round(st.tempsMs/60000);
    f.innerHTML=`<div class="profil-banniere" style="background:${ban.css}"><div class="profil-avatar cadre-${esc(p.cadre)}" style="border-color:${/^#[0-9a-fA-F]{6}$/.test(p.couleur||'')?p.couleur:'#FF5A5F'}">${av.icone}</div><div class="profil-infos"><h2 id="t-profil">${esc(p.pseudo)}</h2><p>${esc(p.idPublic)}${etat.idPublicEnAttenteServeur?' · identifiant en cours d’attribution':''} · Niveau ${st.niveau} · ${st.xp} XP</p><p>${esc(p.presentation||'Invité eMovie : The Game, aucun compte obligatoire.')}</p></div></div>
    <button class="btn-personnaliser" type="button" data-aller-perso>🎨 Personnaliser mon profil</button>
    <section class="profil-perso" id="personnaliser" aria-labelledby="t-perso">
      <h3 id="t-perso">🎨 Personnaliser</h3>
      <p class="salon-note">Avatar, couleur et bannière s'appliquent tout de suite.</p>
      <p class="perso-label">Avatar</p>
      <div class="perso-avatars">${AVATARS.map(a=>{const ok=avatarDebloque(a,st);return `<button type="button" data-avatar="${a.id}" ${ok?'':'disabled'} class="${a.id===p.avatar?'choisi':''}" title="${esc(a.nom)}${ok?'':' · niveau '+a.niveau}" aria-label="Avatar ${esc(a.nom)}">${a.icone}</button>`;}).join('')}</div>
      <p class="perso-label">Couleur</p>
      <div class="perso-swatches">${['#FF5A5F','#22D3EE','#A3E635','#FBBF24','#F472B6','#7C3AED','#FFF7ED'].map(c=>`<button type="button" data-couleur="${c}" class="${(p.couleur||'').toLowerCase()===c.toLowerCase()?'choisi':''}" style="background:${c}" aria-label="Couleur ${c}"></button>`).join('')}<label>Autre <input id="pf-couleur-libre" type="color" value="${esc(/^#[0-9a-fA-F]{6}$/.test(p.couleur||'')?p.couleur:'#FF5A5F')}"></label></div>
      <p class="perso-label">Bannière</p>
      <div class="perso-bannieres">${BANNIERES.map(b=>`<button type="button" data-banniere="${b.id}" class="${b.id===p.banniere?'choisi':''}" style="background:${b.css}" title="${esc(b.nom)}" aria-label="Bannière ${esc(b.nom)}"></button>`).join('')}</div>
    </section>
    <div class="profil-stats">${[['Parties',st.parties],['Victoires',st.victoires],['Défaites',st.defaites],['Égalités',st.egalites],['Taux victoire',st.tauxVictoire+' %'],['Temps',mins+' min'],['Meilleure série',st.meilleureSerie],['Meilleur score',st.meilleurScore]].map(x=>`<div><b>${x[1]}</b><span>${x[0]}</span></div>`).join('')}</div>
    <button class="btn-partie" type="button" data-ouvrir-progression>⭐ Progression, missions & collection</button>
    <div id="compte-zone" aria-live="polite"></div><h3>Badges</h3><div class="chips">${bd.length?bd.map(b=>`<span class="chip">${b.icone} ${esc(b.nom)}</span>`).join(''):'<span class="chip">Joue une partie pour débloquer ton premier badge</span>'}</div>
    <h3>Jeux préférés · progression</h3><p class="salon-note">${st.jeuxPreferes.length?st.jeuxPreferes.map(j=>esc(j.jeuId)+' ('+j.parties+')').join(' · '):'Aucune partie validée pour l’instant.'}<br>Univers : ${Object.entries(st.parUnivers).map(([u,n])=>esc(u)+' '+n).join(' · ')||'—'}</p>
    <h3>Historique récent</h3>${etat.historique.length?etat.historique.slice(0,5).map(h=>`<p class="salon-note">${h.issue==='victoire'?'🏆':h.issue==='egalite'?'🤝':'⚔️'} ${esc(h.jeuNom)} · rang ${Number(h.rang)||0}/${Number(h.joueurs)||0} · ${Number(h.score)||0} pts</p>`).join(''):'<p class="salon-note">Termine un prototype local avec ton pseudo pour alimenter ton profil.</p>'}
    <form id="profil-form" class="salon-form"><label>Pseudo<input id="pf-pseudo" maxlength="20" value="${esc(p.pseudo)}"></label>
    <label>Présentation<input id="pf-presentation" maxlength="90" value="${esc(p.presentation)}" placeholder="Facultatif"></label>
    <label>Statut<select id="pf-statut">${STATUTS.map(s=>`<option ${s===p.statut?'selected':''}>${s}</option>`).join('')}</select></label>
    <label>Visibilité du profil<select id="pf-visibilite">${['public','amis','prive'].map(s=>`<option ${s===p.visibilite?'selected':''}>${s}</option>`).join('')}</select></label>
    <label>Invitations reçues<select id="pf-invitations">${['tous','amis','personne'].map(s=>`<option ${s===p.invitations?'selected':''}>${s}</option>`).join('')}</select></label>
    <label>Cadre<select id="pf-cadre">${CADRES.map(c=>`<option value="${c.id}" ${c.id===p.cadre?'selected':''} ${st.niveau<c.niveau?'disabled':''}>${c.nom}${st.niveau<c.niveau?' · niveau '+c.niveau:''}</option>`).join('')}</select></label>
    <label class="case"><input id="pf-masquer" type="checkbox" ${p.masquerStats?'checked':''}> Masquer mes statistiques</label>
    <label class="case"><input id="pf-presence" type="checkbox" ${p.presenceVisible?'checked':''}> Montrer ma présence</label>
    <button class="btn-partie" type="submit">Enregistrer mon profil</button></form>
    <h3>Amis & récents</h3><p class="salon-note" id="amis-note">Tes amis, leurs demandes et leur présence.</p>
    <form id="ami-form" class="ami-form"><input id="ami-pseudo" maxlength="20" autocomplete="off" placeholder="Pseudo de l’ami"><input id="ami-id" maxlength="12" autocomplete="off" placeholder="ou son identifiant QD-…"><button>Demander</button></form>
    <label class="sr" for="ami-recherche">Rechercher un ami</label><input class="rech-input" id="ami-recherche" type="search" placeholder="Rechercher pseudo ou identifiant">
    <div id="amis-liste"></div>
    <button class="fermer" type="button" data-fermer-profil>Fermer</button>`;
    if(window.ouvrirFeuille)window.ouvrirFeuille('feuille-profil');else{f.classList.add('ouvert');$('#fond')?.classList.add('ouvert');}
    f.querySelector('[data-ouvrir-progression]').onclick=()=>window.QIDUEL_PROG?.ouvrirProgression();
    f.querySelector('[data-fermer-profil]').onclick=()=>{f.classList.remove('ouvert');$('#fond')?.classList.remove('ouvert');};
    f.querySelector('#profil-form').onsubmit=e=>{e.preventDefault();p.pseudo=$('#pf-pseudo').value.trim().slice(0,20)||p.pseudo;p.presentation=$('#pf-presentation').value.trim();p.statut=$('#pf-statut').value;p.visibilite=$('#pf-visibilite').value;p.invitations=$('#pf-invitations').value;p.cadre=$('#pf-cadre').value;p.masquerStats=$('#pf-masquer').checked;p.presenceVisible=$('#pf-presence').checked;sauver();ouvrirProfil();window.toast?.('Profil enregistré');window.EMOVIE_COMPTE?.synchroniser({force:true});};
    f.querySelectorAll('[data-avatar]').forEach(b=>b.onclick=()=>{p.avatar=b.dataset.avatar;sauver();ouvrirProfil();window.EMOVIE_COMPTE?.synchroniser({force:true});});
    f.querySelector('[data-aller-perso]').onclick=()=>f.querySelector('#personnaliser')?.scrollIntoView({behavior:'smooth',block:'start'});
    f.querySelectorAll('[data-couleur]').forEach(b=>b.onclick=()=>{p.couleur=b.dataset.couleur;sauver();ouvrirProfil();window.EMOVIE_COMPTE?.synchroniser({force:true});});
    f.querySelector('#pf-couleur-libre').onchange=e=>{p.couleur=e.target.value;sauver();ouvrirProfil();window.EMOVIE_COMPTE?.synchroniser({force:true});};
    f.querySelectorAll('[data-banniere]').forEach(b=>b.onclick=()=>{p.banniere=b.dataset.banniere;sauver();ouvrirProfil();window.EMOVIE_COMPTE?.synchroniser({force:true});});
    f.querySelector('#ami-form').onsubmit=async e=>{e.preventDefault();const pseudo=$('#ami-pseudo').value.trim(),idPublic=$('#ami-id').value.trim().toUpperCase();
      if(!pseudo&&!idPublic){window.toast?.('Entre un pseudo ou un identifiant QD-…');return;}
      await envoyerDemandeAmi(pseudo,idPublic);};
    f.querySelector('#ami-recherche').oninput=e=>rendreAmis(e.target.value);
    rendreCompte();rendreAmis();
    /* État frais du compte + amis à l'ouverture, sans bloquer l'écran. */
    window.EMOVIE_COMPTE?.synchroniser().then(()=>{rendreCompte();rendreAmis();}).catch(()=>{});
  }
  /* ---------- Compte synchronisé (carte premium du profil) ---------- */
  const heureSync=ts=>ts?new Date(ts).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'';
  function rendreCompte(){
    const zone=$('#compte-zone');if(!zone)return;
    const C=window.EMOVIE_COMPTE;
    if(!C){zone.innerHTML='';return;}
    const {info,snapshot,derniereSync,derniereErreur}=C.etat();
    const noteSync=snapshot
      ? 'Synchronisé'+(derniereSync?' à '+heureSync(derniereSync):'')+' · profil, amis et progression te suivent.'
      : (derniereErreur?derniereErreur+'. Ton profil reste enregistré sur cet appareil.':'Vérification de ton compte…');
    if(!info||info.invite||info.inconnu){
      zone.innerHTML=`<section class="compte-carte" aria-labelledby="t-compte">
        <div class="compte-haut"><h3 id="t-compte">☁️ Compte synchronisé</h3><span class="compte-etat invite">${info&&info.inconnu?'À reconnecter':'Mode invité'}</span></div>
        <p>${info&&info.inconnu?'Ta session a expiré : reconnecte-toi pour retrouver ton profil, tes amis et ta progression. Rien n’est perdu.':'Tu joues sans compte, tout est ouvert. Lie un email ou Google pour retrouver ton profil, tes amis et ta progression sur un autre téléphone.'}</p>
        <p class="compte-sync">${esc(noteSync)}</p>
        <button class="btn-google" type="button" data-compte-google><span class="g-logo" aria-hidden="true">G</span> Continuer avec Google</button>
        <form id="compte-form" class="compte-form">
          <label>Email<input id="compte-email" type="email" autocomplete="email" placeholder="ton@email.com"></label>
          <label>Mot de passe<input id="compte-mdp" type="password" autocomplete="current-password" placeholder="6 caractères minimum"></label>
          <button class="btn-partie" type="submit">Lier cet email à mon profil</button>
          <div class="compte-liens"><button type="button" data-compte-connexion>J’ai déjà un compte</button>
          <button type="button" data-compte-inscription>Créer un compte email</button>
          <button type="button" data-compte-recuperation>Mot de passe oublié ?</button></div>
        </form>
        <button class="compte-secondaire" type="button" data-compte-sync>🔄 Synchroniser maintenant</button>
        ${info&&info.inconnu?'<button class="compte-secondaire danger" type="button" data-compte-deconnexion>Repartir en invité</button>':''}</section>`;
    }else{
      const google=(info.providers||[]).includes('google');
      zone.innerHTML=`<section class="compte-carte" aria-labelledby="t-compte">
        <div class="compte-haut"><h3 id="t-compte">☁️ Compte synchronisé</h3><span class="compte-etat ok">${google?'Google':'Email'} ✓</span></div>
        <p>${info.email?'Connecté avec <b>'+esc(info.email)+'</b>.':'Ton compte est connecté.'} Ton profil, tes amis et ta progression te suivent partout.</p>
        <p class="compte-sync">${esc(noteSync)}</p>
        <div class="compte-actions">
          <button class="btn-partie" type="button" data-compte-sync>🔄 Synchroniser maintenant</button>
          <button class="compte-secondaire danger" type="button" data-compte-deconnexion>Se déconnecter</button>
        </div>
        <button class="compte-secondaire" type="button" data-compte-mdp-ouvrir aria-expanded="false">🔐 Changer le mot de passe</button>
        <div class="compte-mdp-zone" hidden>
        <form id="compte-mdp-form" class="compte-form">
          <label>Nouveau mot de passe<input id="compte-nouveau-mdp" type="password" autocomplete="new-password" placeholder="6 caractères minimum"></label>
          <label>Confirme le nouveau mot de passe<input id="compte-nouveau-mdp-2" type="password" autocomplete="new-password" placeholder="Le même, encore une fois"></label>
          <button class="compte-secondaire" type="submit">Mettre à jour le mot de passe</button>
          <button class="compte-secondaire" type="button" data-compte-mdp-fermer>Annuler</button>
        </form></div></section>`;
    }
    const occupe=(b,fn)=>async()=>{if(b.disabled)return;b.disabled=true;try{await fn();}catch(e){window.toast?.(e.message);}finally{b.disabled=false;}};
    const valeurs=()=>({email:$('#compte-email')?.value.trim()||'',mdp:$('#compte-mdp')?.value||''});
    zone.querySelector('[data-compte-google]')?.addEventListener('click',e=>occupe(e.currentTarget,async()=>{C.connexionGoogle();})());
    zone.querySelector('#compte-form')?.addEventListener('submit',async e=>{e.preventDefault();const {email,mdp}=valeurs();
      try{const r=await C.lierEmail(email,mdp);window.toast?.(r.confirmationRequise?'Vérifie ta boîte mail pour confirmer ton adresse':'Email lié : ton profil te suit partout');rendreCompte();}
      catch(err){window.toast?.(err.message);}});
    zone.querySelector('[data-compte-connexion]')?.addEventListener('click',e=>occupe(e.currentTarget,async()=>{
      const {email,mdp}=valeurs();await C.connexionEmail(email,mdp);window.toast?.('Bon retour ! Profil synchronisé');ouvrirProfil();})());
    zone.querySelector('[data-compte-inscription]')?.addEventListener('click',e=>occupe(e.currentTarget,async()=>{
      const {email,mdp}=valeurs();const r=await C.inscriptionEmail(email,mdp);
      window.toast?.(r.confirmationRequise?'Compte créé : confirme ton adresse depuis ta boîte mail':'Compte créé et synchronisé');rendreCompte();})());
    zone.querySelector('[data-compte-recuperation]')?.addEventListener('click',e=>occupe(e.currentTarget,async()=>{
      const {email}=valeurs();await C.recuperationMotDePasse(email);window.toast?.('Email de récupération envoyé, regarde ta boîte mail');})());
    zone.querySelector('[data-compte-sync]')?.addEventListener('click',e=>occupe(e.currentTarget,async()=>{
      const r=await C.synchroniser({force:true});const rp=await C.synchroniserProgression();
      window.toast?.(r.ok?'Tout est synchronisé':r.message);if(r.ok&&!rp.ok)window.toast?.(rp.message);
      rendreCompte();rendreAmis();})());
    zone.querySelector('[data-compte-deconnexion]')?.addEventListener('click',e=>{
      const b=e.currentTarget;
      if(!b.dataset.confirme){b.dataset.confirme='1';b.textContent='Confirmer la déconnexion';return;}
      occupe(b,async()=>{await C.deconnexion();window.toast?.('Déconnecté, tu continues en invité');ouvrirProfil();})();});
    zone.querySelector('[data-compte-mdp-ouvrir]')?.addEventListener('click',e=>{
      const z=zone.querySelector('.compte-mdp-zone');if(!z)return;
      z.hidden=!z.hidden;e.currentTarget.setAttribute('aria-expanded',String(!z.hidden));
      if(!z.hidden)$('#compte-nouveau-mdp')?.focus();});
    zone.querySelector('[data-compte-mdp-fermer]')?.addEventListener('click',()=>{
      const z=zone.querySelector('.compte-mdp-zone');if(z)z.hidden=true;
      zone.querySelector('[data-compte-mdp-ouvrir]')?.setAttribute('aria-expanded','false');});
    zone.querySelector('#compte-mdp-form')?.addEventListener('submit',async e=>{e.preventDefault();
      const a=$('#compte-nouveau-mdp').value,b=$('#compte-nouveau-mdp-2').value;
      if(a.length<6){window.toast?.('6 caractères minimum');return;}
      if(a!==b){window.toast?.('Les deux mots de passe ne correspondent pas');return;}
      try{await C.changerMotDePasse(a);window.toast?.('Mot de passe mis à jour');rendreCompte();}
      catch(err){window.toast?.(err.message);}});
  }
  /* Demande d'ami : serveur d'abord ; si la synchronisation n'est pas
     encore disponible, demande gardée sur l'appareil, dite clairement. */
  async function envoyerDemandeAmi(pseudo,idPublic){
    const cible=idPublic||pseudo,nomAffiche=pseudo||idPublic;
    try{
      await window.EMOVIE_COMPTE.demanderAmi(cible);
      window.toast?.('Demande envoyée à '+nomAffiche);
      window.QIDUEL_NOTIFS?.recevoir({type:'ami-demande',cle:'demande-envoyee|'+norm(cible),titre:'Demande envoyée à '+nomAffiche,texte:'Tu seras prévenu quand elle sera acceptée.',acteur:nomAffiche,action:{kind:'repondre-ami'}});
      rendreAmis();return true;
    }catch(e){
      if(e.code!=='indisponible'){window.toast?.(e.message);return false;}
      const r=demanderAmi(etat,{pseudo:pseudo||idPublic,idPublic});sauver();rendreAmis();
      window.toast?.(r.ok?'Synchronisation bientôt disponible : demande gardée sur cet appareil':r.raison);
      if(r.ok)window.QIDUEL_NOTIFS?.recevoir({type:'ami-demande',cle:'demande|'+r.demande.id,titre:'Demande gardée pour '+r.demande.autre.pseudo,texte:'Elle partira dès que la synchronisation sera disponible.',acteur:r.demande.autre.pseudo,action:{kind:'repondre-ami',cible:r.demande.id}});
      return r.ok;
    }
  }
  /* Action ami en ligne avec repli local honnête si indisponible.
     Renvoie true si l'action est faite (serveur ou repli local). */
  async function actionAmiOnline(fnOnline,fnLocal,messageOk){
    try{await fnOnline();try{fnLocal();}catch{}sauver();rendreAmis();if(messageOk)window.toast?.(messageOk);return true;}
    catch(e){
      if(e.code!=='indisponible'){window.toast?.(e.message);return false;}
      fnLocal();sauver();rendreAmis();
      window.toast?.('Synchronisation bientôt disponible : fait sur cet appareil');
      return true;
    }
  }
  const LIB_PRESENCE={'en-ligne':'En ligne','disponible':'Disponible','en-partie':'En partie','occupe':'Occupé','hors-ligne':'Hors ligne'};
  function rendreAmis(q=''){const zone=$('#amis-liste');if(!zone)return;const trouves=q?rechercher(etat,q):null;
    const note=$('#amis-note');
    if(note)note.textContent=window.EMOVIE_COMPTE?.etat().snapshot
      ? 'Amis synchronisés : présence et demandes à jour sur tes appareils.'
      : 'Amis sur cet appareil pour l’instant. La synchronisation arrive bientôt, rien n’est perdu.';
    const presence=x=>x.online?`<span class="presence ${x.enLigne?'en-ligne':'hors-ligne'}"><i></i>${esc(LIB_PRESENCE[x.presence]||'Hors ligne')}</span>`:'';
    const ligne=(x,actions)=>`<div class="ami-ligne"><span class="ami-identite"><span class="ami-ava">${esc((AVATARS.find(a=>a.id===x.avatar)||{}).icone||'👤')}</span><span><b>${esc(x.pseudo)}</b> <small>${esc(x.idPublic||'')}</small>${presence(x)}</span></span><span class="ami-actions">${actions}</span></div>`;
    const refAmi=a=>a.userId||a.idPublic||a.pseudo;
    zone.innerHTML=(trouves?'<p class="salon-note">'+trouves.length+' résultat(s) parmi tes amis et récents</p>'+trouves.map(x=>ligne(x,'')).join(''):
    '<h4>Amis ('+etat.amis.length+')</h4>'+(etat.amis.map(a=>ligne(a,`<button data-inviter-local="${esc(a.pseudo)}">Inviter en local</button><button data-retirer="${esc(a.pseudo)}">Retirer</button><button data-bloquer="${esc(a.pseudo)}">Bloquer</button><button data-signaler="${esc(a.pseudo)}">Signaler</button>`)).join('')||'<p class="salon-note">Aucun ami confirmé pour l’instant. Demande un pseudo ou un identifiant QD-… ci-dessus.</p>')+
    '<h4>Demandes</h4>'+(etat.demandes.filter(d=>d.statut==='en-attente').map(d=>ligne(d.autre,d.sens==='sortante'
      ?(d.online?'<small>En attente de sa réponse</small>':`<small>Gardée sur cet appareil</small><button data-annuler="${esc(d.id)}">Annuler</button>`)
      :`<button data-accepter="${esc(d.id)}">Accepter</button><button data-refuser="${esc(d.id)}">Refuser</button>`)).join('')||'<p class="salon-note">Aucune demande en attente.</p>')+
    '<h4>Récemment rencontrés</h4>'+(etat.recents.slice(0,8).map(a=>ligne(a,`<button data-demander="${esc(a.pseudo)}">Demander en ami</button><button data-inviter-local="${esc(a.pseudo)}">Inviter en local</button>`)).join('')||'<p class="salon-note">Tes adversaires apparaîtront ici après une partie.</p>')+
    (etat.bloques.length?'<h4>Bloqués</h4>'+etat.bloques.map(a=>ligne(a,`<button data-debloquer="${esc(a.pseudo)}">Débloquer</button>`)).join(''):''));
    const amiParPseudo=pseudo=>etat.amis.find(a=>norm(a.pseudo)===norm(pseudo))||{pseudo};
    zone.querySelectorAll('[data-retirer]').forEach(b=>b.onclick=()=>{const a=amiParPseudo(b.dataset.retirer);
      actionAmiOnline(()=>window.EMOVIE_COMPTE.retirerAmi(refAmi(a)),()=>retirerAmi(etat,a.pseudo),a.pseudo+' retiré de tes amis');});
    zone.querySelectorAll('[data-bloquer]').forEach(b=>b.onclick=()=>{const a=amiParPseudo(b.dataset.bloquer);
      actionAmiOnline(()=>window.EMOVIE_COMPTE.bloquer(refAmi(a),true),()=>bloquer(etat,a.pseudo),a.pseudo+' bloqué');});
    zone.querySelectorAll('[data-debloquer]').forEach(b=>b.onclick=()=>{const a=etat.bloques.find(x=>norm(x.pseudo)===norm(b.dataset.debloquer))||{pseudo:b.dataset.debloquer};
      actionAmiOnline(()=>window.EMOVIE_COMPTE.bloquer(refAmi(a),false),()=>debloquer(etat,a.pseudo),a.pseudo+' débloqué');});
    zone.querySelectorAll('[data-signaler]').forEach(b=>b.onclick=()=>{const a=amiParPseudo(b.dataset.signaler);
      const raison=window.prompt?.('Pourquoi signales-tu '+a.pseudo+' ?','Comportement inapproprié');
      if(raison===null||raison===undefined&&window.prompt)return;
      actionAmiOnline(()=>window.EMOVIE_COMPTE.signaler(refAmi(a),raison||'Comportement inapproprié'),
        ()=>signaler(etat,a.pseudo,raison||'Comportement inapproprié'),'Signalement envoyé, merci');});
    zone.querySelectorAll('[data-annuler]').forEach(b=>b.onclick=()=>{repondreDemande(etat,b.dataset.annuler,false);sauver();rendreAmis();});
    const repondre=async(id,accepter)=>{const d=etat.demandes.find(x=>x.id===id);if(!d)return;
      const fait=await actionAmiOnline(()=>window.EMOVIE_COMPTE.repondreAmi(refAmi(d.autre),accepter),
        ()=>repondreDemande(etat,id,accepter),
        accepter?d.autre.pseudo+' est ton nouvel ami':'Demande refusée');
      if(fait&&accepter)window.QIDUEL_NOTIFS?.recevoir({type:'ami-nouveau',cle:'ami|'+d.autre.pseudo,titre:d.autre.pseudo+' est ton nouvel ami',acteur:d.autre.pseudo,action:{kind:'ouvrir-profil'}});};
    zone.querySelectorAll('[data-accepter]').forEach(b=>b.onclick=()=>repondre(b.dataset.accepter,true));
    zone.querySelectorAll('[data-refuser]').forEach(b=>b.onclick=()=>repondre(b.dataset.refuser,false));
    zone.querySelectorAll('[data-demander]').forEach(b=>b.onclick=()=>envoyerDemandeAmi(b.dataset.demander,''));
    zone.querySelectorAll('[data-inviter-local]').forEach(b=>b.onclick=()=>{let noms=[];try{noms=JSON.parse(localStorage.getItem('qiduel-joueurs-locaux')||'[]');}catch{}
      if(!noms.some(n=>norm(n)===norm(b.dataset.inviterLocal))&&noms.length<12)noms.push(b.dataset.inviterLocal);
      localStorage.setItem('qiduel-joueurs-locaux',JSON.stringify(noms));window.QIDUEL_PROG?.noterInvitation();window.toast?.(b.dataset.inviterLocal+' ajouté aux joueurs locaux');});
  }
  function appliquerOnline(payload){appliquerOnlineEtat(etat,payload||{});sauver();
    if($('#amis-liste'))rendreAmis();}
  /* Appelés par le compte (EMOVIE_AUTH) dès qu'un changement de compte
     est détecté : purge immédiate, avant tout réaffichage. */
  function purgerCompteLocal(uid){purgerCompte(etat,{uid:uid||'',compte:'invite'});sauver();
    if($('#amis-liste'))rendreAmis();if($('#compte-zone'))rendreCompte();}
  function preparerPourUidLocal(uid){const r=preparerPourUid(etat,uid);if(r.change||r.adopte)sauver();
    if(r.change&&$('#amis-liste'))rendreAmis();return r;}
  function marquerIdPublicEnAttente(){etat.idPublicEnAttenteServeur=true;sauver();}
  api.enregistrerResultatLocal=r=>{const avant=stats(etat.historique),badgesAvant=new Set(badges(avant).map(b=>b.id));
    const res=enregistrerResultat(etat,r);sauver();
    if(res.enregistre){window.QIDUEL_PROG?.apresResultat();
      window.EMOVIE_COMPTE?.noterProgression({id:res.entree.id,type:res.entree.issue,univers:res.entree.univers});}
    if(res.enregistre&&window.QIDUEL_NOTIFS){const apres=stats(etat.historique),N=window.QIDUEL_NOTIFS;
      if(apres.niveau>avant.niveau)N.recevoir({type:'niveau',cle:'niveau|'+apres.niveau,titre:'Niveau '+apres.niveau+' atteint !',texte:apres.xp+' XP au total.',action:{kind:'ouvrir-profil'}});
      badges(apres).filter(b=>!badgesAvant.has(b.id)).forEach(b=>N.recevoir({type:'badge',cle:'badge|'+b.id,titre:'Badge débloqué : '+b.nom,texte:b.icone+' Continue comme ça.',action:{kind:'voir-badge',cible:b.id}}));
      if(res.entree.score>avant.meilleurScore&&avant.parties>0)N.recevoir({type:'record',cle:'record|'+res.entree.id,titre:'Nouveau record : '+res.entree.score+' pts',jeuId:res.entree.jeuId,jeuNom:res.entree.jeuNom,action:{kind:'ouvrir-profil'}});
      if(apres.serieActuelle>=3&&apres.serieActuelle>avant.serieActuelle)N.recevoir({type:'serie',cle:'serie|'+res.entree.id,titre:'Série de '+apres.serieActuelle+' victoires !',action:{kind:'ouvrir-profil'}});}
    return res;};
  api.ouvrirProfil=ouvrirProfil;api.etat=()=>etat;api.appliquerOnline=appliquerOnline;api.sauver=sauver;
  api.purgerCompteLocal=purgerCompteLocal;api.preparerPourUid=preparerPourUidLocal;api.marquerIdPublicEnAttente=marquerIdPublicEnAttente;
  document.addEventListener('DOMContentLoaded',rendreAvatarHeader);rendreAvatarHeader();
  return api;
})();
if(typeof window!=='undefined')window.QIDUEL_SOCIAL=QIDUEL_SOCIAL;
if(typeof module!=='undefined'&&module.exports)module.exports=QIDUEL_SOCIAL;

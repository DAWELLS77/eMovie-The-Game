'use strict';
/* QIDUEL PROMPT 007 — profils, avatars, amis, présence, stats.
   Modèle pur testable + UI navigateur. Local réel sur l'appareil ;
   compte et synchronisation attendent Supabase Auth/RLS, jamais de faux compte. */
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
  function etatInitial(pseudo,rand){return{profil:profilInitial(pseudo,rand),historique:[],amis:[],demandes:[],recents:[],bloques:[],signalements:[]};}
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
  const api={AVATARS,CADRES,BANNIERES,STATUTS,etatInitial,profilInitial,stats,badges,avatarDebloque,enregistrerResultat,rechercher,demanderAmi,recevoirDemande,repondreDemande,retirerAmi,bloquer,debloquer,signaler,peutVoirProfil,invitationAutorisee,norm};
  if(typeof document==='undefined')return api;

  /* ---------- UI navigateur ---------- */
  const $=s=>document.querySelector(s);const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  let etat;try{etat=JSON.parse(localStorage.getItem('qiduel-social-v1')||'null');}catch{etat=null;}
  if(!etat||!etat.profil){const locaux=(()=>{try{return JSON.parse(localStorage.getItem('qiduel-joueurs-locaux')||'[]');}catch{return[];}})();etat=etatInitial(locaux[0]||'Invité');sauver();}
  function sauver(){localStorage.setItem('qiduel-social-v1',JSON.stringify(etat));rendreAvatarHeader();}
  function avatarDe(p){return AVATARS.find(a=>a.id===p.avatar)||AVATARS[0];}
  function rendreAvatarHeader(){const a=document.querySelector('header .avatar');if(!a)return;a.textContent=avatarDe(etat.profil).icone;a.title=etat.profil.pseudo+' · '+etat.profil.idPublic;a.style.cursor='pointer';a.setAttribute('role','button');a.setAttribute('tabindex','0');a.onclick=()=>ouvrirProfil();a.onkeydown=e=>{if(e.key==='Enter')ouvrirProfil();};}
  function feuille(){let f=$('#feuille-profil');if(f)return f;f=document.createElement('section');f.className='feuille feuille-large';f.id='feuille-profil';f.setAttribute('aria-labelledby','t-profil');document.body.appendChild(f);return f;}
  function ouvrirProfil(){const f=feuille();const p=etat.profil,st=stats(etat.historique),bd=badges(st),av=avatarDe(p),ban=BANNIERES.find(b=>b.id===p.banniere)||BANNIERES[0];
    const mins=Math.round(st.tempsMs/60000);
    f.innerHTML=`<div class="profil-banniere" style="background:${ban.css}"><div class="profil-avatar cadre-${esc(p.cadre)}" style="border-color:${esc(p.couleur)}">${av.icone}</div><div><h2 id="t-profil">${esc(p.pseudo)}</h2><p>${esc(p.idPublic)} · Niveau ${st.niveau} · ${st.xp} XP</p><p>${esc(p.presentation||'Invité eMovie : The Game, aucun compte obligatoire.')}</p></div></div>
    <div class="profil-stats">${[['Parties',st.parties],['Victoires',st.victoires],['Défaites',st.defaites],['Égalités',st.egalites],['Taux victoire',st.tauxVictoire+' %'],['Temps',mins+' min'],['Meilleure série',st.meilleureSerie],['Meilleur score',st.meilleurScore]].map(x=>`<div><b>${x[1]}</b><span>${x[0]}</span></div>`).join('')}</div>
    <button class="btn-partie" type="button" data-ouvrir-progression>⭐ Progression, missions & collection</button><h3>Badges</h3><div class="chips">${bd.length?bd.map(b=>`<span class="chip">${b.icone} ${esc(b.nom)}</span>`).join(''):'<span class="chip">Joue une partie pour débloquer ton premier badge</span>'}</div>
    <h3>Jeux préférés · progression</h3><p class="salon-note">${st.jeuxPreferes.length?st.jeuxPreferes.map(j=>esc(j.jeuId)+' ('+j.parties+')').join(' · '):'Aucune partie validée pour l’instant.'}<br>Univers : ${Object.entries(st.parUnivers).map(([u,n])=>esc(u)+' '+n).join(' · ')||'—'}</p>
    <h3>Historique récent</h3>${etat.historique.length?etat.historique.slice(0,5).map(h=>`<p class="salon-note">${h.issue==='victoire'?'🏆':h.issue==='egalite'?'🤝':'⚔️'} ${esc(h.jeuNom)} · rang ${h.rang}/${h.joueurs} · ${h.score} pts</p>`).join(''):'<p class="salon-note">Termine un prototype local avec ton pseudo pour alimenter ton profil.</p>'}
    <form id="profil-form" class="salon-form"><label>Pseudo<input id="pf-pseudo" maxlength="20" value="${esc(p.pseudo)}"></label>
    <label>Présentation<input id="pf-presentation" maxlength="90" value="${esc(p.presentation)}" placeholder="Facultatif"></label>
    <label>Statut<select id="pf-statut">${STATUTS.map(s=>`<option ${s===p.statut?'selected':''}>${s}</option>`).join('')}</select></label>
    <label>Visibilité du profil<select id="pf-visibilite">${['public','amis','prive'].map(s=>`<option ${s===p.visibilite?'selected':''}>${s}</option>`).join('')}</select></label>
    <label>Invitations reçues<select id="pf-invitations">${['tous','amis','personne'].map(s=>`<option ${s===p.invitations?'selected':''}>${s}</option>`).join('')}</select></label>
    <label>Couleur du profil<input id="pf-couleur" type="color" value="${esc(p.couleur)}"></label>
    <label>Bannière<select id="pf-banniere">${BANNIERES.map(b=>`<option value="${b.id}" ${b.id===p.banniere?'selected':''}>${b.nom}</option>`).join('')}</select></label>
    <label>Cadre<select id="pf-cadre">${CADRES.map(c=>`<option value="${c.id}" ${c.id===p.cadre?'selected':''} ${st.niveau<c.niveau?'disabled':''}>${c.nom}${st.niveau<c.niveau?' · niveau '+c.niveau:''}</option>`).join('')}</select></label>
    <label class="case"><input id="pf-masquer" type="checkbox" ${p.masquerStats?'checked':''}> Masquer mes statistiques</label>
    <label class="case"><input id="pf-presence" type="checkbox" ${p.presenceVisible?'checked':''}> Montrer ma présence</label>
    <button class="btn-partie" type="submit">Enregistrer mon profil</button></form>
    <h3>Galerie d’avatars</h3><div class="avatar-galerie">${AVATARS.map(a=>{const ok=avatarDebloque(a,st);return `<button type="button" data-avatar="${a.id}" ${ok?'':'disabled'} class="${a.id===p.avatar?'choisi':''}"><span>${a.icone}</span><b>${a.nom}</b><small>${a.categorie} · ${a.rarete}${ok?'':' · niveau '+a.niveau}</small></button>`;}).join('')}</div>
    <h3>Amis & récents</h3><p class="salon-note">Carnet local réel. Les demandes entre appareils et la présence temps réel s’activeront avec Supabase ; aucune fausse synchronisation.</p>
    <form id="ami-form" class="joueur-ligne"><input id="ami-pseudo" maxlength="20" placeholder="Pseudo de l’ami"><input id="ami-id" maxlength="12" placeholder="ID public (optionnel)"><button>Demander</button></form>
    <label class="sr" for="ami-recherche">Rechercher un ami</label><input class="rech-input" id="ami-recherche" type="search" placeholder="Rechercher pseudo ou ID public">
    <div id="amis-liste"></div>
    <h3>Compte</h3><p class="salon-note">Tu joues en invité, découverte complète sans compte. Email, mot de passe, récupération et Google passeront par Supabase Auth quand le projet eMovie sera branché ; aucun mot de passe n’est géré ici.</p>
    <button class="fermer" type="button" data-fermer-profil>Fermer</button>`;
    if(window.ouvrirFeuille)window.ouvrirFeuille('feuille-profil');else{f.classList.add('ouvert');$('#fond')?.classList.add('ouvert');}
    f.querySelector('[data-ouvrir-progression]').onclick=()=>window.QIDUEL_PROG?.ouvrirProgression();
    f.querySelector('[data-fermer-profil]').onclick=()=>{f.classList.remove('ouvert');$('#fond')?.classList.remove('ouvert');};
    f.querySelector('#profil-form').onsubmit=e=>{e.preventDefault();p.pseudo=$('#pf-pseudo').value.trim().slice(0,20)||p.pseudo;p.presentation=$('#pf-presentation').value.trim();p.statut=$('#pf-statut').value;p.visibilite=$('#pf-visibilite').value;p.invitations=$('#pf-invitations').value;p.couleur=$('#pf-couleur').value;p.banniere=$('#pf-banniere').value;p.cadre=$('#pf-cadre').value;p.masquerStats=$('#pf-masquer').checked;p.presenceVisible=$('#pf-presence').checked;sauver();ouvrirProfil();window.toast?.('Profil enregistré sur cet appareil');};
    f.querySelectorAll('[data-avatar]').forEach(b=>b.onclick=()=>{p.avatar=b.dataset.avatar;sauver();ouvrirProfil();});
    f.querySelector('#ami-form').onsubmit=e=>{e.preventDefault();const r=demanderAmi(etat,{pseudo:$('#ami-pseudo').value.trim(),idPublic:$('#ami-id').value.trim().toUpperCase()});sauver();rendreAmis();window.toast?.(r.ok?'Demande préparée, envoi online à brancher':r.raison);if(r.ok)window.QIDUEL_NOTIFS?.recevoir({type:'ami-demande',cle:'demande|'+r.demande.id,titre:'Demande d’ami préparée pour '+r.demande.autre.pseudo,texte:'Envoi entre appareils dès le branchement online.',acteur:r.demande.autre.pseudo,action:{kind:'repondre-ami',cible:r.demande.id}});};
    f.querySelector('#ami-recherche').oninput=e=>rendreAmis(e.target.value);
    rendreAmis();
  }
  function rendreAmis(q=''){const zone=$('#amis-liste');if(!zone)return;const trouves=q?rechercher(etat,q):null;
    const ligne=(x,actions)=>`<div class="ami-ligne"><span>👤 <b>${esc(x.pseudo)}</b> <small>${esc(x.idPublic||'')}</small></span><span>${actions}</span></div>`;
    zone.innerHTML=(trouves?'<p class="salon-note">'+trouves.length+' résultat(s) dans ton carnet local</p>'+trouves.map(x=>ligne(x,'')).join(''):
    '<h4>Amis ('+etat.amis.length+')</h4>'+(etat.amis.map(a=>ligne(a,`<button data-inviter-local="${esc(a.pseudo)}">Inviter en local</button><button data-retirer="${esc(a.pseudo)}">Retirer</button><button data-bloquer="${esc(a.pseudo)}">Bloquer</button><button data-signaler="${esc(a.pseudo)}">Signaler</button>`)).join('')||'<p class="salon-note">Aucun ami confirmé pour l’instant.</p>')+
    '<h4>Demandes</h4>'+(etat.demandes.filter(d=>d.statut==='en-attente').map(d=>ligne(d.autre,d.sens==='sortante'?`<small>sortante, online à brancher</small><button data-annuler="${d.id}">Annuler</button>`:`<button data-accepter="${d.id}">Accepter</button><button data-refuser="${d.id}">Refuser</button>`)).join('')||'<p class="salon-note">Aucune demande en attente.</p>')+
    '<h4>Récemment rencontrés</h4>'+(etat.recents.slice(0,8).map(a=>ligne(a,`<button data-demander="${esc(a.pseudo)}">Demander en ami</button><button data-inviter-local="${esc(a.pseudo)}">Inviter en local</button>`)).join('')||'<p class="salon-note">Tes adversaires locaux apparaîtront ici.</p>')+
    (etat.bloques.length?'<h4>Bloqués</h4>'+etat.bloques.map(a=>ligne(a,`<button data-debloquer="${esc(a.pseudo)}">Débloquer</button>`)).join(''):''));
    zone.querySelectorAll('[data-retirer]').forEach(b=>b.onclick=()=>{retirerAmi(etat,b.dataset.retirer);sauver();rendreAmis();});
    zone.querySelectorAll('[data-bloquer]').forEach(b=>b.onclick=()=>{bloquer(etat,b.dataset.bloquer);sauver();rendreAmis();});
    zone.querySelectorAll('[data-debloquer]').forEach(b=>b.onclick=()=>{debloquer(etat,b.dataset.debloquer);sauver();rendreAmis();});
    zone.querySelectorAll('[data-signaler]').forEach(b=>b.onclick=()=>{signaler(etat,b.dataset.signaler,'Signalé depuis le profil');sauver();window.toast?.('Signalement enregistré, envoi online à brancher');});
    zone.querySelectorAll('[data-annuler]').forEach(b=>b.onclick=()=>{repondreDemande(etat,b.dataset.annuler,false);sauver();rendreAmis();});
    zone.querySelectorAll('[data-accepter]').forEach(b=>b.onclick=()=>{const d=etat.demandes.find(x=>x.id===b.dataset.accepter);repondreDemande(etat,b.dataset.accepter,true);sauver();rendreAmis();if(d)window.QIDUEL_NOTIFS?.recevoir({type:'ami-nouveau',cle:'ami|'+d.autre.pseudo,titre:d.autre.pseudo+' est ton nouvel ami',acteur:d.autre.pseudo,action:{kind:'ouvrir-profil'}});});
    zone.querySelectorAll('[data-refuser]').forEach(b=>b.onclick=()=>{repondreDemande(etat,b.dataset.refuser,false);sauver();rendreAmis();});
    zone.querySelectorAll('[data-demander]').forEach(b=>b.onclick=()=>{const r=demanderAmi(etat,{pseudo:b.dataset.demander});sauver();rendreAmis();window.toast?.(r.ok?'Demande préparée, envoi online à brancher':r.raison);});
    zone.querySelectorAll('[data-inviter-local]').forEach(b=>b.onclick=()=>{let noms=[];try{noms=JSON.parse(localStorage.getItem('qiduel-joueurs-locaux')||'[]');}catch{}
      if(!noms.some(n=>norm(n)===norm(b.dataset.inviterLocal))&&noms.length<12)noms.push(b.dataset.inviterLocal);
      localStorage.setItem('qiduel-joueurs-locaux',JSON.stringify(noms));window.QIDUEL_PROG?.noterInvitation();window.toast?.(b.dataset.inviterLocal+' ajouté aux joueurs locaux');});
  }
  api.enregistrerResultatLocal=r=>{const avant=stats(etat.historique),badgesAvant=new Set(badges(avant).map(b=>b.id));
    const res=enregistrerResultat(etat,r);sauver();if(res.enregistre)window.QIDUEL_PROG?.apresResultat();
    if(res.enregistre&&window.QIDUEL_NOTIFS){const apres=stats(etat.historique),N=window.QIDUEL_NOTIFS;
      if(apres.niveau>avant.niveau)N.recevoir({type:'niveau',cle:'niveau|'+apres.niveau,titre:'Niveau '+apres.niveau+' atteint !',texte:apres.xp+' XP au total.',action:{kind:'ouvrir-profil'}});
      badges(apres).filter(b=>!badgesAvant.has(b.id)).forEach(b=>N.recevoir({type:'badge',cle:'badge|'+b.id,titre:'Badge débloqué : '+b.nom,texte:b.icone+' Continue comme ça.',action:{kind:'voir-badge',cible:b.id}}));
      if(res.entree.score>avant.meilleurScore&&avant.parties>0)N.recevoir({type:'record',cle:'record|'+res.entree.id,titre:'Nouveau record : '+res.entree.score+' pts',jeuId:res.entree.jeuId,jeuNom:res.entree.jeuNom,action:{kind:'ouvrir-profil'}});
      if(apres.serieActuelle>=3&&apres.serieActuelle>avant.serieActuelle)N.recevoir({type:'serie',cle:'serie|'+res.entree.id,titre:'Série de '+apres.serieActuelle+' victoires !',action:{kind:'ouvrir-profil'}});}
    return res;};
  api.ouvrirProfil=ouvrirProfil;api.etat=()=>etat;
  document.addEventListener('DOMContentLoaded',rendreAvatarHeader);rendreAvatarHeader();
  return api;
})();
if(typeof module!=='undefined'&&module.exports)module.exports=QIDUEL_SOCIAL;

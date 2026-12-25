'use strict';
/* Loto Foot All-Time — Ligue des champions. Moteur pur local.
   Grille 30 cases club-saison, 5 pièges, 1 joker all-time par joueur
   activé avant révélation (n'annule pas le piège), XI 4-3-3 sans doublon.
   Données: EMOVIE_LOTO_FOOT (pack curé vérifiable, pas effectifs officiels). */
(function (global) {
  function rngSeed(seed){var h=2166136261,s=String(seed==null?Date.now():seed),i;for(i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}var a=h>>>0;return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  function melanger(a,rng){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(rng()*(i+1)),t=a[i];a[i]=a[j];a[j]=t;}return a;}
  function valeurJoueur(data,id){var j=data.joueurs[id];return j&&isFinite(j.valeurRef)?j.valeurRef:20;}
  function creerPartie(opts){
    opts=opts||{};var data=opts.data||global.EMOVIE_LOTO_FOOT;
    if(!data||!data.cases||data.cases.length<30)throw new Error('Données Loto Foot non chargées');
    var mode=opts.mode==='duel'?'duel':'ia';
    var joueurs=(opts.joueurs||[]).map(function(n){return String(n).trim();}).filter(Boolean);
    if(mode==='ia')joueurs=[joueurs[0]||'Joueur 1','IA 🤖'];
    if(joueurs.length!==2)throw new Error('Loto Foot : 2 joueurs');
    var rng=rngSeed(opts.seed);
    var cases=melanger(data.cases.filter(function(c){return c.couverture==='complete';}),rng).slice(0,30);
    var pieges={};melanger(cases.map(function(_,i){return i;}),rng).slice(0,5).forEach(function(i){pieges[i]=true;});
    return {data:data,mode:mode,joueurs:joueurs,rng:rng,phase:'grille',actif:0,
      grille:cases.map(function(c,i){return {numero:i+1,caseId:c.id,piege:!!pieges[i],ouverte:false};}),
      jokers:[true,true],jokerArme:false,caseCourante:null,
      compositions:[{},{}],utilises:{},historique:[],verdict:null};
  }
  function caseParId(s,id){return s.data.cases.filter(function(c){return c.id===id;})[0];}
  function slotsRestants(s,j){return s.data.slots.filter(function(slot){return !s.compositions[j][slot.id];});}
  function pool(s,slot){
    if(!s.caseCourante)return [];
    var c=caseParId(s,s.caseCourante.caseId);
    var ids=s.caseCourante.joker||s.caseCourante.secours
      ? ((s.data.poolsAllTime[c.clubId]||{})[slot.famille]||[])
      : (c.parPoste[slot.famille]||[]);
    if(s.caseCourante.secours&&!ids.some(function(id){return !s.utilises[id];}))
      ids=Object.keys(s.data.joueurs).filter(function(id){
        return (s.data.joueurs[id].postesBase||[]).indexOf(slot.famille)>=0;});
    return ids.filter(function(id){return !s.utilises[id]&&s.data.joueurs[id];})
      .sort(function(a,b){return valeurJoueur(s.data,b)-valeurJoueur(s.data,a);});
  }
  function ouvrirCase(s,numero,joker){
    if(s.phase!=='grille')throw new Error('Choisis d’abord le joueur de la case révélée');
    var g=s.grille[numero-1];if(!g||g.ouverte)throw new Error('Case déjà ouverte');
    if(joker&&!s.jokers[s.actif])throw new Error('Joker déjà utilisé');
    if(joker)s.jokers[s.actif]=false;
    g.ouverte=true;s.caseCourante={numero:numero,caseId:g.caseId,piege:g.piege,joker:!!joker,joueur:s.actif};
    s.jokerArme=false;s.phase='revelation';return s.caseCourante;
  }
  function choisisseur(s){return s.caseCourante&&s.caseCourante.piege?1-s.caseCourante.joueur:s.caseCourante.joueur;}
  function placer(s,slotId,joueurId){
    if(s.phase!=='revelation'||!s.caseCourante)throw new Error('Aucune case révélée');
    var j=s.caseCourante.joueur;
    var slot=slotsRestants(s,j).filter(function(x){return x.id===slotId;})[0];
    if(!slot)throw new Error('Poste déjà rempli');
    if(pool(s,slot).indexOf(joueurId)<0)throw new Error('Joueur non éligible ou déjà pris');
    s.compositions[j][slotId]=joueurId;s.utilises[joueurId]=true;
    s.historique.push({joueur:j,numero:s.caseCourante.numero,caseId:s.caseCourante.caseId,
      piege:s.caseCourante.piege,joker:s.caseCourante.joker,slot:slotId,joueurId:joueurId,par:choisisseur(s)});
    s.caseCourante=null;
    if(slotsRestants(s,0).length===0&&slotsRestants(s,1).length===0){s.phase='fini';s.verdict=verdict(s);}
    else{s.phase='grille';s.actif=slotsRestants(s,1-j).length?1-j:j;}
    return s;
  }
  function relancer(s){ /* case sans aucun éligible pour les postes restants */
    if(s.phase!=='revelation')throw new Error('Aucune case à relancer');
    var j=s.caseCourante.joueur;
    var possible=slotsRestants(s,j).some(function(slot){return pool(s,slot).length>0;});
    if(possible)throw new Error('Un joueur éligible existe pour cette case');
    /* Anti-blocage: historique du club débloqué, joker non consommé,
       piège conservé. */
    s.caseCourante.secours=true;return s;
  }
  function score(s,j){
    var total=Object.keys(s.compositions[j]).reduce(function(a,slot){return a+valeurJoueur(s.data,s.compositions[j][slot]);},0);
    return {total:Math.round(total),score:Math.min(100,Math.round(18+Math.log10(Math.max(10,total))*26))};
  }
  function verdict(s){
    var a=score(s,0),b=score(s,1),g=a.score===b.score?(a.total===b.total?null:(a.total>b.total?0:1)):(a.score>b.score?0:1);
    return {gagnant:g,scores:[a,b],texte:g===null?'Égalité parfaite : même score Ligue des champions. Revanche obligatoire.':
      s.joueurs[g]+' gagne avec le XI le plus fort pour la Ligue des champions ('+Math.max(a.score,b.score)+' contre '+Math.min(a.score,b.score)+').'};
  }
  function tourIA(s){
    /* IA active: ouvre une case (joker si dernier tiers et disponible),
       choisit meilleur éligible; piégée par l'humain: l'humain choisira. */
    if(s.mode!=='ia')throw new Error('Pas de partie IA');
    if(s.phase==='grille'&&s.actif===1){
      var libres=s.grille.filter(function(g){return !g.ouverte;});
      var g=libres[Math.floor(s.rng()*libres.length)];
      ouvrirCase(s,g.numero,s.jokers[1]&&slotsRestants(s,1).length<=4&&s.rng()<0.5);
    }
    if(s.phase==='revelation'&&choisisseur(s)===1){
      var j=s.caseCourante.joueur,slots=slotsRestants(s,j),best=null;
      slots.forEach(function(slot){pool(s,slot).forEach(function(id){
        var v=valeurJoueur(s.data,id);
        var mieux=s.caseCourante.piege?(best&&v<best.v):(!best||v>best.v);
        if(!best||mieux)best={slot:slot.id,id:id,v:v};});});
      if(!best)return relancer(s);
      return placer(s,best.slot,best.id);
    }
    return s;
  }
  var api={creerPartie:creerPartie,ouvrirCase:ouvrirCase,placer:placer,relancer:relancer,
    pool:pool,slotsRestants:slotsRestants,choisisseur:choisisseur,score:score,verdict:verdict,tourIA:tourIA,caseParId:caseParId};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  global.EMOVIE_LOTO_FOOT_MOTEUR=api;
})(typeof window!=='undefined'?window:globalThis);

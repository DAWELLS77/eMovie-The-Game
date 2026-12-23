import fs from 'node:fs'; import vm from 'node:vm'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let n=0, fails=0; const ok=(c,m)=>{n++; if(!c){fails++; console.error('FAIL',m);}};
const S=require('./app/soiree.js'); const F=require('./app/football.js');
function pack(file,key){const w={}; vm.runInNewContext(fs.readFileSync(new URL(file,import.meta.url),'utf8'),{window:w,module:{}}); return w[key];}
const decks={football:S.construireDeck('football',{football:F}),
 anime:S.construireDeck('anime',{anime:pack('./app/data-anime.js','EMOVIE_DATA_ANIME')}),
 cinema:S.construireDeck('cinema',{cinema:pack('./app/data-cinema.js','EMOVIE_DATA_CINEMA')})};
for(const [u,d] of Object.entries(decks)){const v=S.validerDeck(d); ok(v.ok,u+' deck valide '+v.erreurs); ok(d.entites.length>=20,u+' entités '+d.entites.length); ok(d.questions.length>=10,u+' questions');}
ok(S.FORMATS.length===20,'20 formats soirée');
ok(S.FORMATS.filter(f=>f.priorite===1).length===13,'13 prioritaires chaînes');
ok(new Set(S.FORMATS.map(f=>f.id)).size===20,'aucun doublon format');
ok(S.SCHEMA_DECK.manche.prompts[0].scoring.type.includes('objectif'),'schéma scoring objectif vs vote');
let parties=0;
for(const fmt of S.FORMATS.filter(f=>!f.compose)){ for(const univers of fmt.univers){
  const nb=Math.max(fmt.min,2); const joueurs=Array.from({length:nb},(_,i)=>'J'+(i+1));
  const s=S.creerSession({format:fmt.id,univers,joueurs,deck:decks[univers],manches:1,seed:fmt.id+univers});
  let garde=0;
  while(!s.fini && garde++<500){
    if(s.phase==='pass') S.commencerTour(s);
    if(s.phase==='reveal'){ if(s.fini) break; S.mancheSuivante(s); continue; }
    const p=s.prompt; ok(!!p,fmt.id+'/'+univers+' prompt');
    let a=S.actionAuto(s);
    if(fmt.id==='mercato'&&p.kind==='pick'){ // sélection auto budget valide
      const pool=s.challenge.pool.slice().sort((x,y)=>x.cout-y.cout); const sel=[]; let cout=0; const groupes={};
      for(const e of pool){ if(sel.length<5&&cout+e.cout<=100&&(groupes[e.tags[0]]||0)<2){sel.push(e.id);cout+=e.cout;groupes[e.tags[0]]=(groupes[e.tags[0]]||0)+1;} }
      a={selection:sel};
    }
    if(fmt.id==='valeur-clubs'&&p.kind==='pick'){
      const pool=s.challenge.pool; let best=null;
      for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++)for(let k=j+1;k<pool.length;k++)for(let l=k+1;l<pool.length;l++)for(let m=l+1;m<pool.length;m++){
        const sel=[pool[i],pool[j],pool[k],pool[l],pool[m]];
        if(new Set(sel.map(e=>e.tags[0])).size===5){const somme=sel.reduce((x,e)=>x+e.valeurJeu,0);
          if(somme<=260&&(!best||somme>best.somme))best={somme,selection:sel.map(e=>e.id)};}
      }
      if(best)a={selection:best.selection};
    }
    S.soumettre(s,p.joueur,a);
  }
  ok(s.fini,fmt.id+'/'+univers+' terminé'); ok(S.classement(s).length===nb,fmt.id+' classement');
  ok(s.historique.length>=1,fmt.id+' historique'); parties++;
}}
ok(parties>=45,'parties simulées '+parties);
// anti-triche local: mauvais tour + passage secret
{const s=S.creerSession({format:'xi-aveugle',univers:'football',joueurs:['A','B'],deck:decks.football,manches:1,seed:'x'});
 let err=''; try{S.soumettre(s,0,{slot:0});}catch(e){err=e.message;} ok(/passage/.test(err),'secret avant passage refusé');
 S.commencerTour(s); err=''; try{S.soumettre(s,1,{slot:0});}catch(e){err=e.message;} ok(/pas ton tour/.test(err),'mauvais joueur refusé');
 err=''; try{S.soumettre(s,0,{slot:99});}catch(e){err=e.message;} ok(/Slot invalide/.test(err),'slot invalide refusé');}
// scoring
ok(S.scoreRisque(100,[{joueur:0,estimation:90,mise:50},{joueur:1,estimation:130,mise:50}])[0]===50,'risque gagnant double');
ok(S.scoreRisque(100,[{joueur:0,estimation:90,mise:50},{joueur:1,estimation:130,mise:50}])[1]===-50,'risque perdant perd mise');
ok(S.ressemblance({tags:['A','B']},{tags:['A','C']})===33,'ressemblance tags');
const html=fs.readFileSync(new URL('./app/index.html',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('./app/soiree.js',import.meta.url),'utf8');
ok(html.includes('btn-soiree'),'accueil mode soirée'); ok(js.includes('emovie_soiree_demarrer'),'client online RPC');
ok(js.includes('aucun faux salon'),'online honnête');
ok(S.FORMATS.filter(f=>f.online).length===17,'17/20 formats online actifs, Compose Five/Trio locaux');
ok(S.FORMATS.find(f=>f.id==='audio-off').online===false,'audio-off masqué online');
ok(S.PAR_FORMAT['imposteur-dessin'].serverId==='imposteur-texte','imposteur mappé serveur');
ok(!S.onlineDispo(S.PAR_FORMAT['trio-encheres'],'football'),'Compose ton Trio local honnête');
ok(S.PAR_FORMAT['compose5-stats'].nom==='Compose ton Five','Compose ton Five visible');
ok(S.onlineDispo(S.PAR_FORMAT['encheres-puissance20'],'anime'),'Rayzo online anime');
ok(!S.onlineDispo(S.PAR_FORMAT['encheres-puissance20'],'football'),'puissance masquée football');
ok(!js.includes('JSON.stringify(etat'),'aucun JSON brut dans le salon');
ok(js.includes('🌐 En ligne'),'badge en ligne joueur');
ok(!/argent réel(?!.*Jamais)/.test(js.replace('Jamais d’argent réel','')),'pas argent réel');
console.log(`tests-soiree: ${n-fails}/${n} assertions, ${parties} parties simulées`);
if(fails)process.exit(1);

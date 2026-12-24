'use strict';
/* QIDUEL — prototypes du moteur (PROMPT 005), jouables en local.
   Trois mécaniques très différentes sur le même moteur. Contenu original,
   court, étiqueté prototype : ce n'est pas encore le jeu complet. */
const QIDUEL_PROTOTYPES = (() => {
  const quiz = {
    id:'quiz-foot-express', prototype:true,
    manifest:{ id:'quiz-foot-express', nom:'Quiz foot express', regles:'5 questions, chacun répond à son tour en secret sur le même téléphone, le chrono tourne. Bonne réponse 100 points, bonus de vitesse jusqu’à 50.',
      structure:'simultane', interactions:['qcm','rapidite'], variantes:['chronometre','elimination','expert'],
      conditionVictoire:'Plus haut score après 5 manches', compatibilites:['local','individuel'], joueursMin:2, joueursMax:12,
      timer:{ questionSec:20, compteAReboursSec:3 }, score:{ bonneReponse:100, bonusVitesseMax:50, bonusSerie:10 } },
    questions:[
      { type:'qcm', enonce:'Quel pays a gagné la Coupe du monde 2018 ?', choix:['Brésil','France','Allemagne','Argentine'], bonneReponse:'France', difficulte:1 },
      { type:'qcm', enonce:'Combien de joueurs d’une équipe sont sur le terrain au coup d’envoi ?', choix:['9','10','11','12'], bonneReponse:'11', difficulte:1 },
      { type:'qcm', enonce:'Quel club joue au stade Santiago Bernabéu ?', choix:['FC Barcelone','Atlético Madrid','Real Madrid','Séville'], bonneReponse:'Real Madrid', difficulte:1 },
      { type:'qcm', enonce:'Un match réglementaire dure combien de minutes, hors prolongations ?', choix:['80','90','100','120'], bonneReponse:'90', difficulte:1 },
      { type:'qcm', enonce:'Quelle sélection est surnommée les Lions indomptables ?', choix:['Sénégal','Cameroun','Nigeria','Ghana'], bonneReponse:'Cameroun', difficulte:2 },
    ],
  };
  const trio = {
    id:'meilleur-trio', prototype:true,
    manifest:{ id:'meilleur-trio', nom:'Meilleur trio', regles:'Chacun compose en secret un trio parmi 9 profils, puis tout le monde vote pour le trio d’un autre. 100 points par vote reçu, 25 si tu votes pour le trio gagnant.',
      structure:'collectif', interactions:['classement','vote','secret'], variantes:['classique','classement-aveugle','equipes'],
      conditionVictoire:'Plus de votes reçus', compatibilites:['local','individuel'], joueursMin:3, joueursMax:8,
      timer:{ questionSec:60, voteSec:30, compteAReboursSec:3 },
      score: (ctx) => {
        const joueur = (ctx && ctx.joueur) || {};
        const votes = (ctx && ctx.votes && typeof ctx.votes === 'object'
          && !Array.isArray(ctx.votes)) ? ctx.votes : {};
        const entrees = Object.entries(votes)
          .filter(([, x]) => x && typeof x === 'object' && typeof x.cibleId === 'string');
        const recus = entrees.filter(([v, x]) => x.cibleId === joueur.id && v !== joueur.id).length;
        const totaux = {};
        for (const [v, x] of entrees) if (v !== x.cibleId) totaux[x.cibleId] = (totaux[x.cibleId] || 0) + 1;
        const max = Math.max(0, ...Object.values(totaux));
        const monVote = votes[joueur.id] && votes[joueur.id].cibleId;
        const bonus = monVote && totaux[monVote] === max && max > 0 ? 25 : 0;
        return { delta: recus * 100 + bonus, correct: recus > 0 };
      } },
    profils:['Le buteur clinique','Le mur défensif','Le maestro du milieu','L’ailier éclair','Le gardien araignée','Le capitaine guerrier','Le dribbleur fou','Le tireur de coups francs','Le jeune prodige'],
  };
  const imposteur = {
    id:'limposteur-anime', prototype:true,
    manifest:{ id:'limposteur-anime', nom:"L'imposteur", regles:'Tout le monde reçoit le même héros secret, sauf l’imposteur. Chacun donne un indice en passant le téléphone, puis votez pour démasquer l’imposteur. Bon vote 100 points ; imposteur non démasqué 150 points.',
      structure:'elimination', interactions:['bluff','secret','vote','texte'], variantes:['imposteur','classique','inverse'],
      conditionVictoire:'Démasquer l’imposteur, ou survivre pour lui', compatibilites:['local','equipes'], joueursMin:4, joueursMax:12,
      timer:{ questionSec:45, discussionSec:60, voteSec:30, compteAReboursSec:3 },
      score: null /* formule posée au lancement, elle connaît l’imposteur côté autorité */ },
    heros:['Un héros qui protège son village','Un pirate qui cherche un trésor légendaire','Un ninja qui veut devenir le plus fort','Un chasseur de démons au grand cœur','Un alchimiste en quête de la pierre philosophale'],
  };
  return { quiz, trio, imposteur, PAR_ID:{ 'quiz-foot-express':quiz, 'meilleur-trio':trio, 'limposteur-anime':imposteur } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = QIDUEL_PROTOTYPES;

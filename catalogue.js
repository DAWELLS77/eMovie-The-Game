'use strict';
/* QIDUEL — registre central du catalogue (PROMPT 004).
   Ajouter un jeu = ajouter une fiche dans JEUX. Aucun autre module à toucher.
   Statuts honnêtes : prototypes du moteur + 43 mini-jeux football (PROMPT 014) jouables en local, online en contrat serveur. */
const QIDUEL_CATALOGUE = (() => {
  const UNIVERS = {
    football: { nom: 'Football', icone: '⚽', couleur: '#22C55E', categories: ['Connaissance footballistique','Déduction et bluff','Classement et prise de risque','Stratégie et construction d\'équipe','Mémoire et rapidité','Duels et compétition','Créativité et opinion','Quiz football','Carrière et parcours','Joueurs mystères','Clubs et compétitions','Tactique et composition','Mercato et transferts','Statistiques','Défis et duels','Classements','Jeux de bluff'] },
    anime: { nom: 'Anime & Manga', icone: '★', couleur: '#F472B6', categories: ['Quiz anime','Personnages mystères','Pouvoirs et capacités','Comparaisons','Univers et organisations','Combats imaginaires','Classements','Défis de mémoire','Jeux de bluff','Culture manga'] },
    cinema: { nom: 'Cinéma & Séries', icone: '🎬', couleur: '#FBBF24', categories: ['Quiz cinéma','Personnages mystères','Acteurs et réalisateurs','Films et séries','Citations et répliques','Scènes cultes','Classements','Comparaisons','Défis de mémoire','Jeux de bluff'] },
  };
  const STATUTS = {
    disponible: { libelle: 'Disponible', lancable: true },
    nouveau: { libelle: 'Nouveau', lancable: true },
    bientot: { libelle: 'Bientôt disponible', lancable: false },
    developpement: { libelle: 'En développement', lancable: false },
    indisponible: { libelle: 'Temporairement indisponible', lancable: false },
  };
  const VARIANTES = ['classique','chronometre','elimination','inverse','difficile','expert','equipes','individuel','imposteur','sans-indices','survie','classement-aveugle'];
  const MODES = ['online','local','equipes','individuel'];
  /* [id, nom, univers, catégorie, icône, min, max, durée min, difficulté 1-3, modes, variantes, statut, popularité 0-100, description courte, mécanique, tags] */
  const BRUT = [
    ['meilleur-trio','Meilleur trio','football','Classements','⚽',3,8,8,2,['online','local','individuel'],['classique','classement-aveugle','equipes'],'nouveau',96,'Compose le trio de légende, tes amis votent le meilleur.','composition-vote','trio vote légendes composition'],
    ['meilleur-five','Meilleur five','football','Tactique et composition','🏆',3,10,10,3,['online','local','equipes'],['classique','classement-aveugle','difficile'],'bientot',90,'Cinq noms, une équipe de rêve, un seul vainqueur du vote.','composition-vote','five équipe rêve vote'],
    ['joueur-mystere-foot','Joueur mystère','football','Joueurs mystères','🕵️',2,12,6,2,['online','local','equipes','individuel'],['classique','sans-indices','chronometre','survie'],'nouveau',88,'Indices progressifs : moins tu en demandes, plus tu marques.','indices-progressifs','devine joueur indices'],
    ['quiz-foot-express','Quiz foot express','football','Quiz football','⏱️',2,12,5,1,['online','local','individuel'],['chronometre','elimination','expert'],'nouveau',82,'Questions foot rapides, le plus rapide rafle les points.','quiz-chrono','quiz rapide questions'],
    ['carriere-ou-bluff','Carrière ou bluff ?','football','Jeux de bluff','🎭',3,10,9,2,['online','local','equipes'],['classique','imposteur','inverse'],'bientot',76,'Un parcours de clubs vrai ou inventé : à toi de démasquer.','bluff','carrière clubs bluff parcours'],
    ['mercato-fou','Mercato fou','football','Mercato et transferts','💸',2,8,10,2,['online','local','individuel'],['classique','difficile','equipes'],'developpement',79,'Budget, cibles, surenchères : qui construit le meilleur mercato ?','enchères','transferts budget recrutement'],
    ['stats-duel','Duel de stats','football','Statistiques','📊',2,6,6,3,['online','local','individuel'],['chronometre','expert','elimination'],'bientot',70,'Plus ou moins de buts, de passes, de trophées ? Tranche vite.','plus-ou-moins','statistiques chiffres duel'],
    ['club-ou-pays','Club ou sélection ?','football','Clubs et compétitions','🌍',2,12,5,1,['online','local','equipes'],['chronometre','survie','inverse'],'developpement',68,'Un joueur, un maillot : club ou sélection nationale ?','quiz-chrono','clubs sélections maillots'],
    ['parcours-legende','Parcours de légende','football','Carrière et parcours','🛤️',2,8,8,2,['online','local','individuel'],['classique','sans-indices','difficile'],'bientot',74,'Retrouve le joueur à travers les clubs de sa carrière.','indices-progressifs','carrière parcours clubs'],
    ['compo-parfaite','Compo parfaite','football','Défis et duels','🧩',2,8,9,2,['online','local','equipes'],['classique','classement-aveugle','equipes'],'developpement',72,'Un poste à la fois, construis le onze que tes amis envieront.','composition-vote','composition onze tactique'],
    ['qui-suis-je-anime','Qui suis-je ?','anime','Personnages mystères','★',2,12,6,1,['online','local','equipes','individuel'],['classique','sans-indices','chronometre'],'bientot',94,'Indices progressifs sur un personnage culte.','indices-progressifs','personnage devine indices'],
    ['limposteur-anime',"L'imposteur",'anime','Jeux de bluff','🕵️',4,12,10,2,['online','local','equipes'],['imposteur','classique','inverse'],'nouveau',91,'Un rôle secret parmi vous. Démasquez-le avant la fin.','bluff','imposteur rôle secret démasquer'],
    ['pouvoir-ou-bluff','Pouvoir ou bluff ?','anime','Pouvoirs et capacités','⚡',3,10,8,2,['online','local','equipes'],['classique','imposteur','difficile'],'developpement',84,'Cette technique existe vraiment ou elle est inventée ?','bluff','pouvoirs techniques capacités'],
    ['combat-imaginaire','Combat imaginaire','anime','Combats imaginaires','🥊',2,8,8,2,['online','local','individuel'],['classique','classement-aveugle','equipes'],'bientot',89,'Deux héros, un vote : qui gagne le combat de rêve ?','composition-vote','combat versus héros vote'],
    ['top-pouvoirs','Top pouvoirs','anime','Classements','🔥',2,10,9,2,['online','local','individuel'],['classement-aveugle','classique','expert'],'developpement',80,'Classe les pouvoirs du plus faible au plus dévastateur.','classement','classement pouvoirs top'],
    ['quiz-anime-express','Quiz anime express','anime','Quiz anime','⏱️',2,12,5,1,['online','local','individuel'],['chronometre','elimination','survie'],'developpement',83,'Arcs, héros, openings : réponds avant tout le monde.','quiz-chrono','quiz rapide anime'],
    ['organisation-secrete','Organisation secrète','anime','Univers et organisations','🏯',3,10,8,3,['online','local','equipes'],['classique','sans-indices','expert'],'bientot',71,'Membres, symboles, objectifs : nomme l’organisation cachée.','indices-progressifs','organisations clans univers'],
    ['memoire-shonen','Mémoire shōnen','anime','Défis de mémoire','🧠',2,8,6,2,['online','local','individuel'],['chronometre','survie','difficile'],'developpement',69,'Retiens la suite de héros et restitue-la sans faute.','memoire','mémoire suite héros'],
    ['culture-manga','Culture manga','anime','Culture manga','📚',2,12,7,2,['online','local','equipes'],['classique','expert','elimination'],'bientot',75,'Auteurs, tomes, magazines : le vrai fan se révèle.','quiz-chrono','manga auteurs tomes'],
    ['plus-fort-que','Plus fort que…','anime','Comparaisons','💪',2,10,6,2,['online','local','individuel'],['chronometre','inverse','classement-aveugle'],'developpement',78,'Compare deux personnages, tranche, assume ton choix.','plus-ou-moins','comparaison force duel'],
    ['replique-culte','Réplique culte','cinema','Citations et répliques','🎬',2,8,6,2,['online','local','individuel'],['chronometre','elimination','expert'],'bientot',92,'Une citation, quatre films. Le plus rapide rafle la manche.','quiz-chrono','citation réplique film'],
    ['affiche-floue','Affiche floue','cinema','Films et séries','🎞️',2,8,6,2,['online','local','equipes'],['classique','sans-indices','survie'],'indisponible',85,'L’affiche se dévoile peu à peu. Sauras-tu la reconnaître ?','indices-progressifs','affiche film flou'],
    ['personnage-mystere-cine','Personnage mystère','cinema','Personnages mystères','🎭',2,12,6,2,['online','local','equipes','individuel'],['classique','sans-indices','chronometre'],'developpement',86,'Un héros de film ou de série à deviner par indices.','indices-progressifs','personnage film série devine'],
    ['acteur-ou-role','Acteur ou rôle ?','cinema','Acteurs et réalisateurs','🌟',2,10,7,2,['online','local','individuel'],['chronometre','inverse','difficile'],'bientot',77,'Qui joue qui ? Associe acteurs, rôles et réalisateurs.','quiz-chrono','acteurs rôles réalisateurs'],
    ['scene-culte','Scène culte','cinema','Scènes cultes','🍿',3,10,8,2,['online','local','equipes'],['classique','imposteur','classement-aveugle'],'developpement',81,'Décris la scène sans la nommer, tes amis doivent trouver.','bluff','scène culte description'],
    ['quiz-cine-express','Quiz ciné express','cinema','Quiz cinéma','⏱️',2,12,5,1,['online','local','individuel'],['chronometre','elimination','survie'],'developpement',80,'Films et séries en questions éclair, chrono serré.','quiz-chrono','quiz rapide cinéma'],
    ['top-films','Top films','cinema','Classements','🏆',2,10,9,2,['online','local','individuel'],['classement-aveugle','classique','equipes'],'bientot',84,'Classe les films à l’aveugle, défends ton classement.','classement','classement films top aveugle'],
    ['memoire-repliques','Mémoire des répliques','cinema','Défis de mémoire','🧠',2,8,6,3,['online','local','individuel'],['survie','difficile','sans-indices'],'developpement',67,'Retiens les répliques et restitue-les dans l’ordre.','memoire','mémoire répliques citations'],
    ['imposteur-cine',"L'imposteur cinéma",'cinema','Jeux de bluff','🕵️',4,12,10,2,['online','local','equipes'],['imposteur','classique','inverse'],'bientot',88,'Un joueur ne connaît pas le film secret. Trouve-le.','bluff','imposteur film secret'],
    ['mieux-note-que','Mieux noté que…','cinema','Comparaisons','⭐',2,10,6,2,['online','local','individuel'],['chronometre','inverse','expert'],'developpement',73,'Deux films, une note : lequel est le mieux noté ?','plus-ou-moins','comparaison notes films'],
  ];
  /* PROMPT 014 : 43 mini-jeux football, 7 catégories. Dernier champ = numéro. */
  const BRUT43 = [
    ["foot-qui-est-ce","Qui est-ce ?",'football',"Connaissance footballistique","🕵️",2,12,6,2,["online", "local", "equipes"],["classique", "sans-indices", "chronometre", "equipes"],'nouveau',94,"Retrouve le footballeur grâce à des indices progressivement révélés.","defi","qui est-ce ? connaissance footballistique football",1],
    ["foot-carriere-mystere","Carrière mystère",'football',"Connaissance footballistique","🛤️",2,12,7,2,["online", "local", "equipes"],["classique", "difficile", "chronometre", "equipes"],'nouveau',93,"Des clubs d'une carrière dans le désordre : retrouve le joueur.","defi","carrière mystère connaissance footballistique football",2],
    ["foot-joueur-intrus","Le joueur intrus",'football',"Connaissance footballistique","🚫",2,12,5,2,["online", "local", "individuel"],["classique", "chronometre", "elimination", "inverse"],'nouveau',92,"Quatre joueurs, un seul ne respecte pas la catégorie annoncée.","defi","le joueur intrus connaissance footballistique football",3],
    ["foot-club-mystere","Le club mystère",'football',"Connaissance footballistique","🏟️",2,12,6,2,["online", "local", "equipes"],["classique", "sans-indices", "difficile", "equipes"],'nouveau',91,"Identifie le club par son histoire, ses titres et ses caractéristiques.","defi","le club mystère connaissance footballistique football",4],
    ["foot-devine-transfert","Devine le transfert",'football',"Connaissance footballistique","🔁",2,12,7,3,["online", "local", "individuel"],["classique", "expert", "chronometre", "inverse"],'nouveau',90,"Un parcours de clubs : retrouve le joueur, le vendeur ou l'acheteur.","defi","devine le transfert connaissance footballistique football",5],
    ["foot-stats-mysteres","Statistiques mystères",'football',"Connaissance footballistique","📊",2,12,6,3,["online", "local", "individuel"],["classique", "expert", "sans-indices", "chronometre"],'nouveau',89,"Retrouve le joueur ou le club derrière un ensemble de chiffres sourcés.","defi","statistiques mystères connaissance footballistique football",6],
    ["foot-timeline","Football Timeline",'football',"Connaissance footballistique","🗓️",2,12,7,3,["online", "local", "equipes"],["classique", "difficile", "inverse", "equipes"],'nouveau',88,"Classe légendes et records dans l'ordre chronologique.","classement","football timeline connaissance footballistique football",7],
    ["foot-vrai-ou-faux","Le vrai ou faux",'football',"Connaissance footballistique","✔️",2,12,5,1,["online", "local", "individuel"],["chronometre", "elimination", "expert", "survie"],'nouveau',87,"Affirmations footballistiques : détecte les informations fausses.","defi","le vrai ou faux connaissance footballistique football",8],
    ["foot-undercover","Undercover Football",'football',"Déduction et bluff","🎭",4,12,10,2,["online", "local", "equipes"],["imposteur", "classique", "equipes", "difficile"],'nouveau',86,"Mots secrets proches, indices et vote pour identifier les infiltrés.","secret","undercover football déduction et bluff football",9],
    ["foot-imposteur","L'imposteur football",'football',"Déduction et bluff","🕵️",4,12,10,2,["online", "local", "equipes"],["imposteur", "classique", "inverse", "equipes"],'nouveau',85,"Tous connaissent le secret sauf un : démasquez l'imposteur.","secret","l'imposteur football déduction et bluff football",10],
    ["foot-joueur-fantome","Le joueur fantôme",'football',"Déduction et bluff","👻",3,12,8,2,["online", "local", "equipes"],["classique", "sans-indices", "equipes", "difficile"],'nouveau',84,"Chacun reçoit un indice différent, échangez pour identifier le joueur.","secret","le joueur fantôme déduction et bluff football",11],
    ["foot-qui-ment","Qui ment ?",'football',"Déduction et bluff","🤥",3,12,8,2,["online", "local", "equipes"],["classique", "imposteur", "equipes", "expert"],'nouveau',83,"Un joueur présente une affirmation, les autres tranchent : vrai ou faux ?","secret","qui ment ? déduction et bluff football",12],
    ["foot-detective","Le détective",'football',"Déduction et bluff","🔎",2,8,8,3,["online", "local", "individuel"],["classique", "difficile", "sans-indices", "chronometre"],'nouveau',82,"Pose un nombre limité de questions, puis accuse le bon joueur.","secret","le détective déduction et bluff football",13],
    ["foot-faux-expert","Le faux expert",'football',"Déduction et bluff","🎓",3,12,8,2,["online", "local", "equipes"],["imposteur", "classique", "equipes", "expert"],'nouveau',81,"Une fausse information à vendre comme vraie, sans être démasqué.","secret","le faux expert déduction et bluff football",14],
    ["foot-blind-ranking","Blind Ranking",'football',"Classement et prise de risque","🙈",2,10,7,2,["online", "local", "individuel"],["classement-aveugle", "classique", "difficile", "inverse"],'nouveau',80,"Classe sans connaître les prochains éléments, chaque position est définitive.","classement","blind ranking classement et prise de risque football",15],
    ["foot-top5-secret","Top 5 secret",'football',"Classement et prise de risque","🤫",3,10,9,2,["online", "local", "equipes"],["classique", "classement-aveugle", "equipes", "expert"],'nouveau',79,"Un classement secret de cinq joueurs à deviner au plus près.","classement","top 5 secret classement et prise de risque football",16],
    ["foot-classement-impossible","Le classement impossible",'football',"Classement et prise de risque","🧗",2,10,8,3,["online", "local", "individuel"],["difficile", "expert", "inverse", "chronometre"],'nouveau',78,"Un critère précis, des choix difficiles, des contraintes qui piquent.","classement","le classement impossible classement et prise de risque football",17],
    ["foot-plus-ou-moins","Plus ou moins ?",'football',"Classement et prise de risque","⚖️",2,12,5,2,["online", "local", "individuel"],["chronometre", "elimination", "expert", "survie"],'nouveau',77,"Deux statistiques, laquelle est supérieure ? Tranche vite.","defi","plus ou moins ? classement et prise de risque football",18],
    ["foot-valeur-cachee","La valeur cachée",'football',"Classement et prise de risque","🎯",2,12,6,2,["online", "local", "equipes"],["classique", "expert", "chronometre", "equipes"],'nouveau',76,"Estime la valeur cachée, le plus proche rafle la manche.","estimation","la valeur cachée classement et prise de risque football",19],
    ["foot-classement-collectif","Le classement collectif",'football',"Classement et prise de risque","👥",3,12,9,2,["online", "local", "equipes"],["classique", "equipes", "classement-aveugle", "inverse"],'nouveau',75,"Chacun classe, le consensus du groupe départage. Subjectif assumé.","classement","le classement collectif classement et prise de risque football",20],
    ["foot-draft-xi","Draft XI",'football',"Stratégie et construction d'équipe","📋",2,8,10,2,["online", "local", "equipes"],["classique", "difficile", "equipes", "expert"],'nouveau',74,"Sélectionne progressivement tes footballeurs, poste par poste.","construction","draft xi stratégie et construction d'équipe football",21],
    ["foot-encheres","Enchères Football",'football',"Stratégie et construction d'équipe","🔨",2,8,10,2,["online", "local", "equipes"],["classique", "expert", "equipes", "difficile"],'nouveau',73,"Un budget, des joueurs convoités, des mises secrètes.","construction","enchères football stratégie et construction d'équipe football",22],
    ["foot-ultimate-xi","Ultimate XI",'football',"Stratégie et construction d'équipe","🌟",2,8,10,3,["online", "local", "equipes"],["classique", "expert", "difficile", "equipes"],'nouveau',72,"Le meilleur onze sous contraintes de budget et de profil.","construction","ultimate xi stratégie et construction d'équipe football",23],
    ["foot-mercato","Le mercato",'football',"Stratégie et construction d'équipe","💸",2,8,10,2,["online", "local", "equipes"],["classique", "difficile", "equipes", "expert"],'nouveau',71,"Négocie, propose, recrute : le marché ne pardonne pas.","construction","le mercato stratégie et construction d'équipe football",24],
    ["foot-construis-equipe","Construis ton équipe",'football',"Stratégie et construction d'équipe","🧩",2,8,9,2,["online", "local", "equipes"],["classique", "equipes", "difficile", "expert"],'nouveau',70,"Plusieurs objectifs simultanés, une seule équipe à valider.","construction","construis ton équipe stratégie et construction d'équipe football",25],
    ["foot-survivant-choix","Le survivant",'football',"Stratégie et construction d'équipe","🏝️",2,10,8,2,["online", "local", "individuel"],["survie", "elimination", "classique", "chronometre"],'nouveau',69,"Choisis avant les autres : les choix éliminés disparaissent.","construction","le survivant stratégie et construction d'équipe football",26],
    ["foot-memory","Football Memory",'football',"Mémoire et rapidité","🧠",2,12,6,2,["online", "local", "individuel"],["chronometre", "survie", "difficile", "elimination"],'nouveau',68,"Mémorise joueurs et clubs, restitue-les sans faute.","memoire","football memory mémoire et rapidité football",27],
    ["foot-10-secondes","10 secondes",'football',"Mémoire et rapidité","⏱️",2,12,5,2,["online", "local", "individuel"],["chronometre", "elimination", "expert", "survie"],'nouveau',67,"Un maximum de défis, dix secondes par réponse.","defi","10 secondes mémoire et rapidité football",28],
    ["foot-chaine-joueurs","La chaîne des joueurs",'football',"Mémoire et rapidité","🔗",2,12,8,3,["online", "local", "equipes"],["classique", "difficile", "elimination", "equipes"],'nouveau',66,"Un footballeur lié à la réponse précédente, sans casser la chaîne.","chaine","la chaîne des joueurs mémoire et rapidité football",29],
    ["foot-dernier-survivant","Dernier survivant",'football',"Mémoire et rapidité","💀",3,12,8,2,["online", "local", "individuel"],["survie", "elimination", "chronometre", "expert"],'nouveau',65,"Chacun son tour, une erreur peut éliminer. Reste le dernier.","defi","dernier survivant mémoire et rapidité football",30],
    ["foot-mot-interdit","Le mot interdit",'football',"Mémoire et rapidité","🚷",3,12,8,2,["online", "local", "equipes"],["classique", "difficile", "equipes", "chronometre"],'nouveau',64,"Fais deviner sans employer les mots interdits.","secret","le mot interdit mémoire et rapidité football",31],
    ["foot-association-rapide","Association rapide",'football',"Mémoire et rapidité","⚡",2,12,5,2,["online", "local", "individuel"],["chronometre", "elimination", "expert", "survie"],'nouveau',63,"Associe joueurs, clubs et pays dans un temps limité.","association","association rapide mémoire et rapidité football",32],
    ["foot-duel-joueurs","Duel de joueurs",'football',"Duels et compétition","⚔️",2,8,7,2,["online", "local", "individuel"],["classique", "chronometre", "elimination", "expert"],'nouveau',62,"Deux joueurs, les mêmes défis, un seul vainqueur par manche.","duel","duel de joueurs duels et compétition football",33],
    ["foot-face-stats","Face-à-face statistiques",'football',"Duels et compétition","📈",2,8,7,3,["online", "local", "individuel"],["classique", "expert", "chronometre", "inverse"],'nouveau',61,"Deux footballeurs comparés critère par critère, chiffres sourcés.","duel","face-à-face statistiques duels et compétition football",34],
    ["foot-bataille-clubs","Bataille des clubs",'football',"Duels et compétition","🏰",2,10,9,2,["online", "local", "equipes"],["classique", "equipes", "difficile", "expert"],'nouveau',60,"Défends ton club par les faits et les arguments, le groupe vote.","opinion","bataille des clubs duels et compétition football",35],
    ["foot-meilleur-connaisseur","Le meilleur connaisseur",'football',"Duels et compétition","👑",2,12,9,3,["online", "local", "individuel"],["expert", "difficile", "elimination", "chronometre"],'nouveau',59,"Des manches de difficulté croissante pour couronner le connaisseur.","defi","le meilleur connaisseur duels et compétition football",36],
    ["foot-defi-miroir","Défi miroir",'football',"Duels et compétition","🪞",2,12,6,2,["online", "local", "equipes"],["chronometre", "classique", "expert", "equipes"],'nouveau',58,"Exactement le même défi pour tous, la vitesse départage.","defi","défi miroir duels et compétition football",37],
    ["foot-roi-terrain","Roi du terrain",'football',"Duels et compétition","🤴",3,12,10,2,["online", "local", "individuel"],["classique", "elimination", "chronometre", "survie"],'nouveau',57,"Le gagnant reste en jeu et affronte le prochain challenger.","duel","roi du terrain duels et compétition football",38],
    ["foot-qui-est-meilleur","Qui est le meilleur ?",'football',"Créativité et opinion","🥊",3,12,7,1,["online", "local", "equipes"],["classique", "equipes", "inverse", "difficile"],'nouveau',56,"Choisis entre deux footballeurs et justifie. Opinion assumée.","opinion","qui est le meilleur ? créativité et opinion football",39],
    ["foot-xi-reve","Le XI de rêve",'football',"Créativité et opinion","💭",3,10,10,2,["online", "local", "equipes"],["classique", "equipes", "classement-aveugle", "expert"],'nouveau',95,"Une équipe selon un thème, le groupe vote la plus belle.","construction","le xi de rêve créativité et opinion football",40],
    ["foot-debat","Débat Football",'football',"Créativité et opinion","🎙️",3,12,9,2,["online", "local", "equipes"],["classique", "equipes", "difficile", "expert"],'nouveau',94,"Une affirmation controversée, une position à défendre.","opinion","débat football créativité et opinion football",41],
    ["foot-sous-cote","Le joueur le plus sous-coté",'football',"Créativité et opinion","💎",3,12,8,2,["online", "local", "equipes"],["classique", "equipes", "difficile", "expert"],'nouveau',93,"Propose ton joueur sous-coté, convaincs le groupe.","opinion","le joueur le plus sous-coté créativité et opinion football",42],
    ["foot-tribunal","Le tribunal du football",'football',"Créativité et opinion","⚖️",4,12,10,2,["online", "local", "equipes"],["classique", "equipes", "imposteur", "expert"],'nouveau',92,"Défense, accusation, jury : le verdict appartient au groupe.","opinion","le tribunal du football créativité et opinion football",43],
  ];
  const REGLES_MOTEUR = {
    defi:'Manches de défis sourcés, chacun son tour en local, indices payés en points quand ils existent. Réponse validée sans approximation arbitraire.',
    secret:'Informations secrètes révélées joueur par joueur derrière l’écran de passage, indices ou arguments, puis vote. Le secret ne s’affiche jamais en public.',
    classement:'Classements factuels distingués des classements subjectifs, annoncés avant la manche. Positions définitives quand la mécanique l’exige.',
    estimation:'Estimation chiffrée par joueur, valeur réelle sourcée révélée après, le plus proche marque le plus.',
    construction:'Sélections, budgets et contraintes vérifiés par le moteur. Les valeurs affichées sont des points de jeu, pas des valeurs marchandes réelles.',
    memoire:'Éléments montrés un temps limité puis masqués avant la restitution. Aucun retour en arrière.',
    chaine:'Chaque réponse doit respecter le lien annoncé avec la précédente et ne pas répéter un nom déjà utilisé.',
    association:'Associations à valider dans le temps imparti, une seule réponse par paire.',
    duel:'Mêmes défis pour les adversaires, réponses secrètes en local, aucun avantage de connexion.',
    opinion:'Opinions et votes du groupe, explicitement distingués des faits. Aucun classement subjectif présenté comme vérité statistique.' };
  const JEUX = BRUT.concat(BRUT43).map((b, i) => ({
    id: b[0], nom: b[1], univers: b[2], categorie: b[3], icone: b[4],
    joueursMin: b[5], joueursMax: b[6], dureeMin: b[7], difficulte: b[8],
    modes: b[9], variantes: b[10], statut: b[11], popularite: b[12],
    descriptionCourte: b[13], mecanique: b[14], tags: b[15].split(' '),
    descriptionDetaillee: b[13] + ' Partie de ' + b[5] + ' à ' + b[6] + ' joueurs, environ ' + b[7] + ' minutes, en ' + b[9].join(', ') + '.',
    dateAjout: '2026-12-' + String(23 - (i % 5)).padStart(2, '0'),
    partiesJouees: 0,
    regles: b[16] ? (b[13] + ' ' + (REGLES_MOTEUR[b[14]] || '')) : 'Manches courtes, réponses simultanées ou tour par tour selon le mode. Le serveur reste autorité sur les scores en ligne ; en local, l’écran de passage protège les informations secrètes.',
    tutoriel: 'Guide intégré pas à pas avant la première partie : concept, exemple de manche, système de points. Aucune explication extérieure nécessaire.',
    illustration: null,
    classe: b[14] !== 'bluff',
    typeCompetitif: (b[14] === 'bluff' || b[14] === 'secret' || b[14] === 'opinion') ? 'occasionnel' : 'classé',
    numeroFoot: b[16] || null,
    nature: b[16] ? (['opinion'].includes(b[14]) ? 'opinion et vote' : ['secret'].includes(b[14]) ? 'mixte : secret, déduction et vote' : 'factuel sourcé') : null,
    victoire: b[16] ? 'Plus haut score à la fin des manches, égalité annoncée sans vainqueur inventé.' : null,
    points: b[16] ? 'Points selon mécanique : exactitude, indices utilisés, votes reçus, contraintes respectées et rapidité quand le chrono est actif.' : null,
    revanche: b[16] ? 'Revanche immédiate même jeu, mêmes joueurs, nouveau tirage anti-répétition.' : null,
    personnalisation: b[16] ? 'Variante, difficulté et nombre de manches réglables avant le lancement.' : null,
    compatibilites: b[16] ? { online:'contrat prêt, serveur Supabase à brancher', local:'jouable, passage du téléphone', equipes:b[9].includes('equipes'), individuel:b[9].includes('individuel'),
      rolesSecrets:['secret'].includes(b[14]), infosPrivees:['secret','classement','construction','opinion'].includes(b[14]),
      tours:'tour par tour ou réponses secrètes selon mécanique', synchronisation:'événements moteur ordonnés, état public sans secret',
      deconnexion:'reprise par instantané prévue côté serveur, local sans connexion' } : null,
  }));
  const normaliser = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  function distance(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 99;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    return d[a.length][b.length];
  }
  const index = JEUX.map((j) => ({ jeu: j, texte: normaliser([j.nom, j.descriptionCourte, j.categorie, UNIVERS[j.univers].nom, j.tags.join(' ')].join(' ')), mots: normaliser(j.nom + ' ' + j.tags.join(' ')).split(' ') }));
  function scoreRecherche(entree, q) {
    if (!q) return 1;
    if (entree.texte.includes(q)) return 100 - entree.texte.indexOf(q);
    let s = 0;
    for (const mot of q.split(' ')) {
      if (entree.mots.some((m) => m.startsWith(mot))) s += 30;
      else if (entree.mots.some((m) => distance(mot, m) <= (mot.length > 5 ? 2 : 1))) s += 18;
      else if (entree.texte.includes(mot)) s += 10;
      else return 0;
    }
    return s;
  }
  function filtrer(jeux, f = {}) {
    return jeux.filter((j) =>
      (!f.univers || j.univers === f.univers) &&
      (!f.categorie || j.categorie === f.categorie) &&
      (!f.joueurs || (j.joueursMin <= f.joueurs && f.joueurs <= j.joueursMax)) &&
      (!f.difficulte || j.difficulte === Number(f.difficulte)) &&
      (!f.dureeMax || j.dureeMin <= Number(f.dureeMax)) &&
      (!f.mode || j.modes.includes(f.mode)) &&
      (!f.disponibles || STATUTS[j.statut].lancable) &&
      (!f.nouveautes || j.dateAjout >= '2026-12-22'));
  }
  function rechercher(q, f = {}) {
    const nq = normaliser(q);
    const base = filtrer(JEUX, f);
    const trouves = base.map((j) => ({ j, s: scoreRecherche(index.find((e) => e.jeu === j), nq) })).filter((x) => x.s > 0);
    trouves.sort((a, b) => b.s - a.s || b.j.popularite - a.j.popularite);
    const resultats = trouves.map((x) => x.j);
    let suggestions = [];
    if (!resultats.length && nq) {
      suggestions = JEUX.map((j) => ({ j, d: Math.min(...normaliser(j.nom).split(' ').map((m) => distance(nq.split(' ')[0], m))) }))
        .sort((a, b) => a.d - b.d || b.j.popularite - a.j.popularite).slice(0, 4).map((x) => x.j);
    }
    return { resultats, suggestions };
  }
  const triPop = (a, b) => b.popularite - a.popularite;
  function sections() {
    return {
      populaires: [...JEUX].sort(triPop).slice(0, 6),
      recents: [...JEUX].sort((a, b) => b.dateAjout.localeCompare(a.dateAjout) || triPop(a, b)).slice(0, 6),
      recommandes: JEUX.filter((j) => j.difficulte === 1).sort(triPop).slice(0, 6),
      rapides: JEUX.filter((j) => j.dureeMin <= 6).sort(triPop).slice(0, 6),
      competitifs: JEUX.filter((j) => j.variantes.includes('elimination') || j.modes.includes('individuel')).sort(triPop).slice(0, 6),
      equipe: JEUX.filter((j) => j.modes.includes('equipes')).sort(triPop).slice(0, 6),
      decouvrir: [...JEUX].sort((a, b) => a.popularite - b.popularite).slice(0, 6),
    };
  }
  function validerRegistre(jeux = JEUX) {
    const erreurs = [], ids = new Set();
    for (const j of jeux) {
      if (ids.has(j.id)) erreurs.push('doublon ' + j.id); ids.add(j.id);
      if (!UNIVERS[j.univers]) erreurs.push('univers inconnu ' + j.id);
      else if (!UNIVERS[j.univers].categories.includes(j.categorie)) erreurs.push('catégorie inconnue ' + j.id);
      if (!STATUTS[j.statut]) erreurs.push('statut inconnu ' + j.id);
      if (j.joueursMin > j.joueursMax) erreurs.push('joueurs incohérents ' + j.id);
      for (const m of j.modes) if (!MODES.includes(m)) erreurs.push('mode inconnu ' + j.id + ' ' + m);
      for (const v of j.variantes) if (!VARIANTES.includes(v)) erreurs.push('variante inconnue ' + j.id + ' ' + v);
      for (const champ of ['nom','descriptionCourte','descriptionDetaillee','regles','tutoriel','dateAjout'])
        if (!j[champ]) erreurs.push('champ manquant ' + j.id + ' ' + champ);
    }
    return erreurs;
  }
  return { UNIVERS, STATUTS, VARIANTES, MODES, JEUX, normaliser, distance, filtrer, rechercher, sections, validerRegistre,
    estLancable: (j) => !!STATUTS[j.statut] && STATUTS[j.statut].lancable };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = QIDUEL_CATALOGUE;

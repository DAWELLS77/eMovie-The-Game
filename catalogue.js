'use strict';
/* QIDUEL — registre central du catalogue (PROMPT 004).
   Ajouter un jeu = ajouter une fiche dans JEUX. Aucun autre module à toucher.
   Statuts honnêtes : seuls les 3 prototypes du moteur (PROMPT 005) sont jouables, en local. */
const QIDUEL_CATALOGUE = (() => {
  const UNIVERS = {
    football: { nom: 'Football', icone: '⚽', couleur: '#22C55E', categories: ['Quiz football','Carrière et parcours','Joueurs mystères','Clubs et compétitions','Tactique et composition','Mercato et transferts','Statistiques','Défis et duels','Classements','Jeux de bluff'] },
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
    ['joueur-mystere-foot','Joueur mystère','football','Joueurs mystères','🕵️',2,12,6,2,['online','local','equipes','individuel'],['classique','sans-indices','chronometre','survie'],'developpement',88,'Indices progressifs : moins tu en demandes, plus tu marques.','indices-progressifs','devine joueur indices'],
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
  const JEUX = BRUT.map((b, i) => ({
    id: b[0], nom: b[1], univers: b[2], categorie: b[3], icone: b[4],
    joueursMin: b[5], joueursMax: b[6], dureeMin: b[7], difficulte: b[8],
    modes: b[9], variantes: b[10], statut: b[11], popularite: b[12],
    descriptionCourte: b[13], mecanique: b[14], tags: b[15].split(' '),
    descriptionDetaillee: b[13] + ' Partie de ' + b[5] + ' à ' + b[6] + ' joueurs, environ ' + b[7] + ' minutes, en ' + b[9].join(', ') + '.',
    dateAjout: '2026-12-' + String(23 - (i % 5)).padStart(2, '0'),
    partiesJouees: 0,
    regles: 'Manches courtes, réponses simultanées ou tour par tour selon le mode. Le serveur reste autorité sur les scores en ligne ; en local, l’écran de passage protège les informations secrètes.',
    tutoriel: 'Guide intégré pas à pas avant la première partie : concept, exemple de manche, système de points. Aucune explication extérieure nécessaire.',
    illustration: null,
    classe: b[14] !== 'bluff',
    typeCompetitif: b[14] === 'bluff' ? 'occasionnel' : 'classé',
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

/* eMovie — Loto Foot Ligue des champions : pack curé club-saisons.
   Généré par generer-loto-foot.mjs depuis les bases internes (football.js,
   xi-aveugle-data.js). Pools éligibles curés, pas des effectifs officiels.
   Non branché au service worker : chargement à décider par le moteur. */
window.EMOVIE_LOTO_FOOT = {
 "meta": {
  "nom": "Loto Foot — Ligue des champions",
  "formation": "4-3-3",
  "genereLe": "2026-12-25",
  "nbCases": 39,
  "nbJoueurs": 395,
  "limites": [
   "Pools curés, pas des effectifs officiels complets : seuls les joueurs présents dans les bases internes eMovie sont éligibles.",
   "Des stars absentes des bases internes sont donc absentes du pack (ex. Mohamed Salah, Toni Kroos, Neymar, Antoine Griezmann) : ne pas les ajouter sans les ajouter d’abord aux bases.",
   "Cases \"partielle\" : impossible de remplir les 11 slots du 4-3-3 avec des joueurs distincts de la case (famille absente ou trop peu de joueurs dans les bases) ; le moteur doit relancer ou proposer un joker si le poste restant n’est pas couvert.",
   "valeurRef/anneeRef/clubRef viennent de xi-aveugle-data.js quand le joueur y figure (valeur de référence du pack XI, pas une valeur de la saison de la case) ; sinon null.",
   "Un joueur peut être éligible dans deux familles d’une même case (polyvalence établie) : le moteur doit empêcher de le placer deux fois.",
   "Meta et sourcesInternes sont internes : ne pas les afficher aux joueurs."
  ]
 },
 "slots": [
  {
   "id": "GB",
   "label": "Gardien",
   "famille": "GB"
  },
  {
   "id": "DG",
   "label": "Latéral gauche",
   "famille": "DG"
  },
  {
   "id": "DC1",
   "label": "Défenseur central",
   "famille": "DC"
  },
  {
   "id": "DC2",
   "label": "Défenseur central",
   "famille": "DC"
  },
  {
   "id": "DD",
   "label": "Latéral droit",
   "famille": "DD"
  },
  {
   "id": "MDF",
   "label": "Milieu défensif",
   "famille": "MDF"
  },
  {
   "id": "MC1",
   "label": "Milieu central",
   "famille": "MC"
  },
  {
   "id": "MC2",
   "label": "Milieu central",
   "famille": "MC"
  },
  {
   "id": "AG",
   "label": "Ailier gauche",
   "famille": "AG"
  },
  {
   "id": "BU",
   "label": "Avant-centre",
   "famille": "BU"
  },
  {
   "id": "AD",
   "label": "Ailier droit",
   "famille": "AD"
  }
 ],
 "joueurs": {
  "theo-hernandez": {
   "nom": "Theo Hernández",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "France",
   "valeurRef": 60,
   "anneeRef": 2024,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "xi"
   ]
  },
  "sergio-ramos": {
   "nom": "Sergio Ramos",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Spain",
   "valeurRef": 32,
   "anneeRef": 2009,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "xi"
   ]
  },
  "daniel-carvajal": {
   "nom": "Daniel Carvajal",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Spain",
   "valeurRef": 60,
   "anneeRef": 2018,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "xi"
   ]
  },
  "achraf-hakimi": {
   "nom": "Achraf Hakimi",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Maroc",
   "valeurRef": 70,
   "anneeRef": 2021,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "marcos-llorente": {
   "nom": "Marcos Llorente",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Espagne",
   "valeurRef": 45,
   "anneeRef": 2022,
   "clubRef": "Atlético de Madrid",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "luka-modric": {
   "nom": "Luka Modrić",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Croatie",
   "valeurRef": 10,
   "anneeRef": 2022,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel",
    "legende",
    "xi"
   ]
  },
  "mateo-kovacic": {
   "nom": "Mateo Kovacic",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Croatia",
   "valeurRef": 45,
   "anneeRef": 2021,
   "clubRef": "Chelsea FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "marco-asensio": {
   "nom": "Marco Asensio",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Fenerbahçe",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "cristiano-ronaldo": {
   "nom": "Cristiano Ronaldo",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Portugal",
   "valeurRef": 90,
   "anneeRef": 2019,
   "clubRef": "Juventus FC",
   "sourcesInternes": [
    "legende",
    "xi"
   ]
  },
  "karim-benzema": {
   "nom": "Karim Benzema",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "France",
   "valeurRef": 40,
   "anneeRef": 2012,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "xi"
   ]
  },
  "lucas-vazquez": {
   "nom": "Lucas Vázquez",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Bayer Leverkusen",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "thibaut-courtois": {
   "nom": "Thibaut Courtois",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Belgique",
   "valeurRef": 60,
   "anneeRef": 2022,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "andriy-lunin": {
   "nom": "Andriy Lunin",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Ukraine",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ferland-mendy": {
   "nom": "Ferland Mendy",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "david-alaba": {
   "nom": "David Alaba",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Austria",
   "valeurRef": 65,
   "anneeRef": 2020,
   "clubRef": "Bayern Munich",
   "sourcesInternes": [
    "xi"
   ]
  },
  "eder-militao": {
   "nom": "Éder Militão",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Brésil",
   "valeurRef": 60,
   "anneeRef": 2021,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "antonio-rudiger": {
   "nom": "Antonio Rüdiger",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": 25,
   "anneeRef": 2024,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "eduardo-camavinga": {
   "nom": "Eduardo Camavinga",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "France",
   "valeurRef": 50,
   "anneeRef": 2026,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "federico-valverde": {
   "nom": "Federico Valverde",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Uruguay",
   "valeurRef": 130,
   "anneeRef": 2024,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "vinicius-junior": {
   "nom": "Vinicius Junior",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Brazil",
   "valeurRef": 200,
   "anneeRef": 2024,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "xi"
   ]
  },
  "rodrygo": {
   "nom": "Rodrygo",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "aurelien-tchouameni": {
   "nom": "Aurélien Tchouaméni",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jude-bellingham": {
   "nom": "Jude Bellingham",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "brahim-diaz": {
   "nom": "Brahim Díaz",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Morocco",
   "valeurRef": 22,
   "anneeRef": 2022,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "xi"
   ]
  },
  "arda-guler": {
   "nom": "Arda Güler",
   "poste": "MD",
   "postesBase": [
    "MD"
   ],
   "nationalite": "Turquie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "marc-andre-ter-stegen": {
   "nom": "Marc-André ter Stegen",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Allemagne",
   "valeurRef": 40,
   "anneeRef": 2023,
   "clubRef": "FC Barcelona",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "jordi-alba": {
   "nom": "Jordi Alba",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Spain",
   "valeurRef": 40,
   "anneeRef": 2020,
   "clubRef": "FC Barcelona",
   "sourcesInternes": [
    "xi"
   ]
  },
  "sergio-busquets": {
   "nom": "Sergio Busquets",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Spain",
   "valeurRef": 50,
   "anneeRef": 2015,
   "clubRef": "FC Barcelona",
   "sourcesInternes": [
    "xi"
   ]
  },
  "xavi-hernandez": {
   "nom": "Xavi Hernández",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "legende"
   ]
  },
  "andres-iniesta": {
   "nom": "Andrés Iniesta",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "legende"
   ]
  },
  "luis-suarez": {
   "nom": "Luis Suárez",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Uruguay",
   "valeurRef": 90,
   "anneeRef": 2015,
   "clubRef": "FC Barcelona",
   "sourcesInternes": [
    "xi"
   ]
  },
  "lionel-messi": {
   "nom": "Lionel Messi",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Argentine",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "legende"
   ]
  },
  "balde": {
   "nom": "Balde",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "andreas-christensen": {
   "nom": "Andreas Christensen",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Danemark",
   "valeurRef": 40,
   "anneeRef": 2023,
   "clubRef": "FC Barcelona",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ronald-araujo": {
   "nom": "Ronald Araujo",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Uruguay",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "eric-garcia": {
   "nom": "Eric García",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jules-kounde": {
   "nom": "Jules Koundé",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "France",
   "valeurRef": 60,
   "anneeRef": 2022,
   "clubRef": "Sevilla FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "frenkie-de-jong": {
   "nom": "Frenkie de Jong",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": 90,
   "anneeRef": 2019,
   "clubRef": "FC Barcelona",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "pedri": {
   "nom": "Pedri",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "gavi": {
   "nom": "Gavi",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "raphinha": {
   "nom": "Raphinha",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Brésil",
   "valeurRef": 17,
   "anneeRef": 2019,
   "clubRef": "Stade Rennais FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ansu-fati": {
   "nom": "Ansu Fati",
   "poste": "MG",
   "postesBase": [
    "MG"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "robert-lewandowski": {
   "nom": "Robert Lewandowski",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Poland",
   "valeurRef": 70,
   "anneeRef": 2015,
   "clubRef": "Bayern Munich",
   "sourcesInternes": [
    "xi"
   ]
  },
  "ferran-torres": {
   "nom": "Ferran Torres",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Espagne",
   "valeurRef": 50,
   "anneeRef": 2020,
   "clubRef": "Valencia CF",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ousmane-dembele": {
   "nom": "Ousmane Dembélé",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "France",
   "valeurRef": 100,
   "anneeRef": 2026,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "wojciech-szczesny": {
   "nom": "Wojciech Szczęsny",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Pologne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "gerard-martin": {
   "nom": "Gerard Martín",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "pau-cubarsi": {
   "nom": "Pau Cubarsí",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "marc-casado": {
   "nom": "Marc Casadó",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "marc-bernal": {
   "nom": "Marc Bernal",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "dani-olmo": {
   "nom": "Dani Olmo",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "fermin": {
   "nom": "Fermín",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "lamine-yamal": {
   "nom": "Lamine Yamal",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "manuel-neuer": {
   "nom": "Manuel Neuer",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Allemagne",
   "valeurRef": 11,
   "anneeRef": 2009,
   "clubRef": "FC Schalke 04",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "sven-ulreich": {
   "nom": "Sven Ulreich",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Bayern München",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "alphonso-davies": {
   "nom": "Alphonso Davies",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Canada",
   "valeurRef": 80,
   "anneeRef": 2020,
   "clubRef": "Bayern Munich",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "lucas-hernandez": {
   "nom": "Lucas Hernández",
   "poste": "DC",
   "postesBase": [
    "DC",
    "DG"
   ],
   "nationalite": "France",
   "valeurRef": 70,
   "anneeRef": 2019,
   "clubRef": "Atlético de Madrid",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "benjamin-pavard": {
   "nom": "Benjamin Pavard",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "joshua-kimmich": {
   "nom": "Joshua Kimmich",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Allemagne",
   "valeurRef": 75,
   "anneeRef": 2023,
   "clubRef": "Bayern Munich",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "corentin-tolisso": {
   "nom": "Corentin Tolisso",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Olympique Lyonnais",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "kingsley-coman": {
   "nom": "Kingsley Coman",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "France",
   "valeurRef": 35,
   "anneeRef": 2017,
   "clubRef": "Bayern Munich",
   "sourcesInternes": [
    "xi"
   ]
  },
  "ivan-perisic": {
   "nom": "Ivan Perišić",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Croatie",
   "valeurRef": 45,
   "anneeRef": 2017,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "joshua-zirkzee": {
   "nom": "Joshua Zirkzee",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "serge-gnabry": {
   "nom": "Serge Gnabry",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Bayern München",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "raphael-guerreiro": {
   "nom": "Raphaël Guerreiro",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Portugal",
   "valeurRef": 20,
   "anneeRef": 2023,
   "clubRef": "Borussia Dortmund",
   "sourcesInternes": [
    "xi"
   ]
  },
  "dayot-upamecano": {
   "nom": "Dayot Upamecano",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "France",
   "valeurRef": 70,
   "anneeRef": 2025,
   "clubRef": "Bayern Munich",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "kim-min-jae": {
   "nom": "Kim Min Jae",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Corée du Sud",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Bayern München",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "matthijs-de-ligt": {
   "nom": "Matthijs de Ligt",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": 70,
   "anneeRef": 2022,
   "clubRef": "Juventus FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "eric-dier": {
   "nom": "Eric Dier",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "konrad-laimer": {
   "nom": "Konrad Laimer",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Autriche",
   "valeurRef": 32,
   "anneeRef": 2026,
   "clubRef": "Bayern Munich",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "noussair-mazraoui": {
   "nom": "Noussair Mazraoui",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Maroc",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "aleksandar-pavlovic": {
   "nom": "Aleksandar Pavlović",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Bayern München",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jamal-musiala": {
   "nom": "Jamal Musiala",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Bayern München",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "leroy-sane": {
   "nom": "Leroy Sané",
   "poste": "MD",
   "postesBase": [
    "MD",
    "AD"
   ],
   "nationalite": "Allemagne",
   "valeurRef": 100,
   "anneeRef": 2018,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "harry-kane": {
   "nom": "Harry Kane",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Angleterre",
   "valeurRef": 110,
   "anneeRef": 2023,
   "clubRef": "Bayern Munich",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "alisson": {
   "nom": "Alisson",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Brésil",
   "valeurRef": 50,
   "anneeRef": 2022,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "simon-mignolet": {
   "nom": "Simon Mignolet",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Belgium",
   "valeurRef": 12,
   "anneeRef": 2015,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "andrew-robertson": {
   "nom": "Andrew Robertson",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Écosse",
   "valeurRef": 45,
   "anneeRef": 2018,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "virgil-van-dijk": {
   "nom": "Virgil van Dijk",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": 100,
   "anneeRef": 2019,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "joe-gomez": {
   "nom": "Joe Gomez",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "trent-alexander-arnold": {
   "nom": "Trent Alexander-Arnold",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Angleterre",
   "valeurRef": 75,
   "anneeRef": 2025,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "fabinho": {
   "nom": "Fabinho",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Brazil",
   "valeurRef": 45,
   "anneeRef": 2018,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "xi"
   ]
  },
  "jordan-henderson": {
   "nom": "Jordan Henderson",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Angleterre",
   "valeurRef": 28,
   "anneeRef": 2020,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "georginio-wijnaldum": {
   "nom": "Georginio Wijnaldum",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Netherlands",
   "valeurRef": 40,
   "anneeRef": 2018,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "alex-oxlade-chamberlain": {
   "nom": "Alex Oxlade-Chamberlain",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Celtic FC",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "sadio-mane": {
   "nom": "Sadio Mané",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Senegal",
   "valeurRef": 120,
   "anneeRef": 2020,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "roberto-firmino": {
   "nom": "Roberto Firmino",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Brazil",
   "valeurRef": 25,
   "anneeRef": 2014,
   "clubRef": "TSG 1899 Hoffenheim",
   "sourcesInternes": [
    "xi"
   ]
  },
  "kostas-tsimikas": {
   "nom": "Kostas Tsimikas",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Grèce",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ibrahima-konate": {
   "nom": "Ibrahima Konaté",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "France",
   "valeurRef": 45,
   "anneeRef": 2026,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "harvey-elliott": {
   "nom": "Harvey Elliott",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "curtis-jones": {
   "nom": "Curtis Jones",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "luis-diaz": {
   "nom": "Luis Díaz",
   "poste": "MG",
   "postesBase": [
    "MG",
    "AG"
   ],
   "nationalite": "Colombie",
   "valeurRef": 70,
   "anneeRef": 2026,
   "clubRef": "Bayern Munich",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "diogo-jota": {
   "nom": "Diogo Jota",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Portugal",
   "valeurRef": 40,
   "anneeRef": 2020,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "conor-bradley": {
   "nom": "Conor Bradley",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Irlande du Nord",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ryan-gravenberch": {
   "nom": "Ryan Gravenberch",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "wataru-endo": {
   "nom": "Wataru Endo",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Japon",
   "valeurRef": 13,
   "anneeRef": 2024,
   "clubRef": "Liverpool FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "alexis-mac-allister": {
   "nom": "Alexis Mac Allister",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Argentine",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "dominik-szoboszlai": {
   "nom": "Dominik Szoboszlai",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Hongrie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "cody-gakpo": {
   "nom": "Cody Gakpo",
   "poste": "MG",
   "postesBase": [
    "MG"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "federico-chiesa": {
   "nom": "Federico Chiesa",
   "poste": "MD",
   "postesBase": [
    "MD",
    "AD"
   ],
   "nationalite": "Italie",
   "valeurRef": 48,
   "anneeRef": 2020,
   "clubRef": "ACF Fiorentina",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ederson": {
   "nom": "Ederson",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Brésil",
   "valeurRef": 60,
   "anneeRef": 2018,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "oleksandr-zinchenko": {
   "nom": "Oleksandr Zinchenko",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Ukraine",
   "valeurRef": 28,
   "anneeRef": 2021,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "xi"
   ]
  },
  "joao-cancelo": {
   "nom": "João Cancelo",
   "poste": "DG",
   "postesBase": [
    "DG",
    "DD"
   ],
   "nationalite": "Portugal",
   "valeurRef": 60,
   "anneeRef": 2023,
   "clubRef": "Bayern Munich",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ruben-dias": {
   "nom": "Rúben Dias",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Portugal",
   "valeurRef": 75,
   "anneeRef": 2021,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "john-stones": {
   "nom": "John Stones",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "aymeric-laporte": {
   "nom": "Aymeric Laporte",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Athletic Club",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "nathan-ake": {
   "nom": "Nathan Aké",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Fenerbahçe",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "kyle-walker": {
   "nom": "Kyle Walker",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "England",
   "valeurRef": 50,
   "anneeRef": 2019,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "xi"
   ]
  },
  "rodri": {
   "nom": "Rodri",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Espagne",
   "valeurRef": 65,
   "anneeRef": 2026,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ilkay-gundogan": {
   "nom": "İlkay Gündoğan",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": 40,
   "anneeRef": 2021,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "kevin-de-bruyne": {
   "nom": "Kevin De Bruyne",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "bernardo-silva": {
   "nom": "Bernardo Silva",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Portugal",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "raheem-sterling": {
   "nom": "Raheem Sterling",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "England",
   "valeurRef": 120,
   "anneeRef": 2018,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "xi"
   ]
  },
  "phil-foden": {
   "nom": "Phil Foden",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "gabriel-jesus": {
   "nom": "Gabriel Jesus",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "manuel-akanji": {
   "nom": "Manuel Akanji",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Suisse",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jack-grealish": {
   "nom": "Jack Grealish",
   "poste": "MG",
   "postesBase": [
    "MG",
    "AG"
   ],
   "nationalite": "Angleterre",
   "valeurRef": 100,
   "anneeRef": 2021,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "erling-haaland": {
   "nom": "Erling Haaland",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Norvège",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "julian-alvarez": {
   "nom": "Julián Alvarez",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Argentine",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atlético Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "josko-gvardiol": {
   "nom": "Joško Gvardiol",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Croatie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "rico-lewis": {
   "nom": "Rico Lewis",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jeremy-doku": {
   "nom": "Jérémy Doku",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Belgique",
   "valeurRef": 20,
   "anneeRef": 2020,
   "clubRef": "Stade Rennais FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "oscar-bobb": {
   "nom": "Oscar Bobb",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Norway",
   "valeurRef": 30,
   "anneeRef": 2026,
   "clubRef": "Fulham FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "gianluigi-donnarumma": {
   "nom": "Gianluigi Donnarumma",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Italie",
   "valeurRef": 65,
   "anneeRef": 2021,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "nuno-mendes": {
   "nom": "Nuno Mendes",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Portugal",
   "valeurRef": 65,
   "anneeRef": 2023,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "marquinhos": {
   "nom": "Marquinhos",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "thilo-kehrer": {
   "nom": "Thilo Kehrer",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "idrissa-gueye": {
   "nom": "Idrissa Gueye",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Senegal",
   "valeurRef": 12,
   "anneeRef": 2022,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "xi"
   ]
  },
  "leandro-paredes": {
   "nom": "Leandro Paredes",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Argentina",
   "valeurRef": 40,
   "anneeRef": 2019,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "xi"
   ]
  },
  "xavi-simons": {
   "nom": "Xavi Simons",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "kylian-mbappe": {
   "nom": "Kylian Mbappé",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "France",
   "valeurRef": 90,
   "anneeRef": 2017,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ismael-gharbi": {
   "nom": "Ismaël Gharbi",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Tunisia",
   "valeurRef": 5,
   "anneeRef": 2026,
   "clubRef": "FC Augsburg",
   "sourcesInternes": [
    "xi"
   ]
  },
  "el-chadaille-bitshiabu": {
   "nom": "El Chadaille Bitshiabu",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "RB Leipzig",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "vitinha": {
   "nom": "Vitinha",
   "poste": "MC",
   "postesBase": [
    "MC",
    "MDF"
   ],
   "nationalite": "Portugal",
   "valeurRef": 140,
   "anneeRef": 2026,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "fabian-ruiz": {
   "nom": "Fabián Ruiz",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Espagne",
   "valeurRef": 55,
   "anneeRef": 2021,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "renato-sanches": {
   "nom": "Renato Sanches",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Portugal",
   "valeurRef": 22,
   "anneeRef": 2018,
   "clubRef": "Swansea City",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "carlos-soler": {
   "nom": "Carlos Soler",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Real Sociedad",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "warren-zaire-emery": {
   "nom": "Warren Zaïre-Emery",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "hugo-ekitike": {
   "nom": "Hugo Ekitiké",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "willian-pacho": {
   "nom": "Willian Pacho",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Équateur",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "joao-neves": {
   "nom": "João Neves",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Portugal",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "senny-mayulu": {
   "nom": "Senny Mayulu",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "khvicha-kvaratskhelia": {
   "nom": "Khvicha Kvaratskhelia",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Géorgie",
   "valeurRef": 85,
   "anneeRef": 2023,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "bradley-barcola": {
   "nom": "Bradley Barcola",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "France",
   "valeurRef": 70,
   "anneeRef": 2026,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "goncalo-ramos": {
   "nom": "Gonçalo Ramos",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Portugal",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "desire-doue": {
   "nom": "Désiré Doué",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "andre-onana": {
   "nom": "André Onana",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Cameroon",
   "valeurRef": 40,
   "anneeRef": 2023,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "xi"
   ]
  },
  "federico-dimarco": {
   "nom": "Federico Dimarco",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Italie",
   "valeurRef": 50,
   "anneeRef": 2025,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "robin-gosens": {
   "nom": "Robin Gosens",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Germany",
   "valeurRef": 18,
   "anneeRef": 2019,
   "clubRef": "Atalanta BC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "alessandro-bastoni": {
   "nom": "Alessandro Bastoni",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Italie",
   "valeurRef": 75,
   "anneeRef": 2024,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "stefan-de-vrij": {
   "nom": "Stefan de Vrij",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Netherlands",
   "valeurRef": 60,
   "anneeRef": 2020,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "xi"
   ]
  },
  "matteo-darmian": {
   "nom": "Matteo Darmian",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Italy",
   "valeurRef": 15,
   "anneeRef": 2015,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "xi"
   ]
  },
  "denzel-dumfries": {
   "nom": "Denzel Dumfries",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Real Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "hakan-calhanoglu": {
   "nom": "Hakan Çalhanoğlu",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Turquie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "marcelo-brozovic": {
   "nom": "Marcelo Brozović",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Croatia",
   "valeurRef": 8,
   "anneeRef": 2026,
   "clubRef": "Al-Nassr FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "nicolo-barella": {
   "nom": "Nicolò Barella",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "henrikh-mkhitaryan": {
   "nom": "Henrikh Mkhitaryan",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Arménie",
   "valeurRef": 26,
   "anneeRef": 2013,
   "clubRef": "Borussia Dortmund",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "lautaro-martinez": {
   "nom": "Lautaro Martínez",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Argentine",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "romelu-lukaku": {
   "nom": "Romelu Lukaku",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Fenerbahçe",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "yann-sommer": {
   "nom": "Yann Sommer",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Suisse",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "carlos-augusto": {
   "nom": "Carlos Augusto",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "yann-aurel-bisseck": {
   "nom": "Yann Aurel Bisseck",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "kristjan-asllani": {
   "nom": "Kristjan Asllani",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Albanie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "piotr-zielinski": {
   "nom": "Piotr Zieliński",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Pologne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "davide-frattesi": {
   "nom": "Davide Frattesi",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Lazio Rome",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "marcus-thuram": {
   "nom": "Marcus Thuram",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "mike-maignan": {
   "nom": "Mike Maignan",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "France",
   "valeurRef": 40,
   "anneeRef": 2024,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "fikayo-tomori": {
   "nom": "Fikayo Tomori",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "pierre-kalulu": {
   "nom": "Pierre Kalulu",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Juventus",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "malick-thiaw": {
   "nom": "Malick Thiaw",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "matteo-gabbia": {
   "nom": "Matteo Gabbia",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "alexis-saelemaekers": {
   "nom": "Alexis Saelemaekers",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "alessandro-florenzi": {
   "nom": "Alessandro Florenzi",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Italy",
   "valeurRef": 25,
   "anneeRef": 2019,
   "clubRef": "AS Roma",
   "sourcesInternes": [
    "xi"
   ]
  },
  "sergino-dest": {
   "nom": "Sergiño Dest",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "États-Unis",
   "valeurRef": 30,
   "anneeRef": 2021,
   "clubRef": "FC Barcelona",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "sandro-tonali": {
   "nom": "Sandro Tonali",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Italie",
   "valeurRef": 75,
   "anneeRef": 2025,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "rafael-leao": {
   "nom": "Rafael Leão",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Portugal",
   "valeurRef": 28,
   "anneeRef": 2020,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ante-rebic": {
   "nom": "Ante Rebić",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Croatia",
   "valeurRef": 22,
   "anneeRef": 2022,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "xi"
   ]
  },
  "olivier-giroud": {
   "nom": "Olivier Giroud",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "LOSC Lille",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "mattia-perin": {
   "nom": "Mattia Perin",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Juventus",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "alex-sandro": {
   "nom": "Alex Sandro",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Brazil",
   "valeurRef": 40,
   "anneeRef": 2020,
   "clubRef": "Juventus FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "daniele-rugani": {
   "nom": "Daniele Rugani",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Juventus",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "manuel-locatelli": {
   "nom": "Manuel Locatelli",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Juventus",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "denis-zakaria": {
   "nom": "Denis Zakaria",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Suisse",
   "valeurRef": 16,
   "anneeRef": 2017,
   "clubRef": "Borussia Mönchengladbach",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "adrien-rabiot": {
   "nom": "Adrien Rabiot",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "France",
   "valeurRef": 25,
   "anneeRef": 2017,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "weston-mckennie": {
   "nom": "Weston McKennie",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "États-Unis",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Juventus",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "arthur-melo": {
   "nom": "Arthur Melo",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Brazil",
   "valeurRef": 70,
   "anneeRef": 2019,
   "clubRef": "FC Barcelona",
   "sourcesInternes": [
    "xi"
   ]
  },
  "fabio-miretti": {
   "nom": "Fabio Miretti",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Juventus",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "dusan-vlahovic": {
   "nom": "Dušan Vlahović",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Serbie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Beşiktaş",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "alvaro-morata": {
   "nom": "Álvaro Morata",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Spain",
   "valeurRef": 65,
   "anneeRef": 2018,
   "clubRef": "Chelsea FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "paulo-dybala": {
   "nom": "Paulo Dybala",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Argentine",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Roma",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "federico-bernardeschi": {
   "nom": "Federico Bernardeschi",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Italy",
   "valeurRef": 45,
   "anneeRef": 2019,
   "clubRef": "Juventus FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "dejan-kulusevski": {
   "nom": "Dejan Kulusevski",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Suède",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "kepa": {
   "nom": "Kepa",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ben-chilwell": {
   "nom": "Ben Chilwell",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "England",
   "valeurRef": 35,
   "anneeRef": 2023,
   "clubRef": "Chelsea FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "emerson-palmieri": {
   "nom": "Emerson Palmieri",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Olympique de Marseille",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "thiago-silva": {
   "nom": "Thiago Silva",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Brazil",
   "valeurRef": 40,
   "anneeRef": 2014,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "xi"
   ]
  },
  "cesar-azpilicueta": {
   "nom": "César Azpilicueta",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Spain",
   "valeurRef": 23,
   "anneeRef": 2015,
   "clubRef": "Chelsea FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "reece-james": {
   "nom": "Reece James",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Angleterre",
   "valeurRef": 70,
   "anneeRef": 2022,
   "clubRef": "Chelsea FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "n-golo-kante": {
   "nom": "N'Golo Kanté",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "France",
   "valeurRef": 80,
   "anneeRef": 2020,
   "clubRef": "Chelsea FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "billy-gilmour": {
   "nom": "Billy Gilmour",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Écosse",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "mason-mount": {
   "nom": "Mason Mount",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "timo-werner": {
   "nom": "Timo Werner",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Germany",
   "valeurRef": 65,
   "anneeRef": 2021,
   "clubRef": "Chelsea FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "christian-pulisic": {
   "nom": "Christian Pulisic",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "États-Unis",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "kai-havertz": {
   "nom": "Kai Havertz",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "tammy-abraham": {
   "nom": "Tammy Abraham",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "david-de-gea": {
   "nom": "David de Gea",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Spain",
   "valeurRef": 40,
   "anneeRef": 2017,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "xi"
   ]
  },
  "luke-shaw": {
   "nom": "Luke Shaw",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Angleterre",
   "valeurRef": 42,
   "anneeRef": 2021,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "harry-maguire": {
   "nom": "Harry Maguire",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": 45,
   "anneeRef": 2018,
   "clubRef": "Leicester City",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "victor-lindelof": {
   "nom": "Victor Lindelöf",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Suède",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "aaron-wan-bissaka": {
   "nom": "Aaron Wan-Bissaka",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "RD Congo",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "diogo-dalot": {
   "nom": "Diogo Dalot",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Portugal",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "fred": {
   "nom": "Fred",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Brazil",
   "valeurRef": 12,
   "anneeRef": 2014,
   "clubRef": "Shakhtar Donetsk",
   "sourcesInternes": [
    "xi"
   ]
  },
  "scott-mctominay": {
   "nom": "Scott McTominay",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Écosse",
   "valeurRef": 50,
   "anneeRef": 2025,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "bruno-fernandes": {
   "nom": "Bruno Fernandes",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Portugal",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "paul-pogba": {
   "nom": "Paul Pogba",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "France",
   "valeurRef": 80,
   "anneeRef": 2016,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "xi"
   ]
  },
  "marcus-rashford": {
   "nom": "Marcus Rashford",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jadon-sancho": {
   "nom": "Jadon Sancho",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "England",
   "valeurRef": 28,
   "anneeRef": 2025,
   "clubRef": "Chelsea FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "anthony-martial": {
   "nom": "Anthony Martial",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "France",
   "valeurRef": 28,
   "anneeRef": 2022,
   "clubRef": "Sevilla FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "mason-greenwood": {
   "nom": "Mason Greenwood",
   "poste": "MD",
   "postesBase": [
    "MD"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Fenerbahçe",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "anthony-elanga": {
   "nom": "Anthony Elanga",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Suède",
   "valeurRef": 55,
   "anneeRef": 2025,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "david-raya": {
   "nom": "David Raya",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "takehiro-tomiyasu": {
   "nom": "Takehiro Tomiyasu",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Japan",
   "valeurRef": 30,
   "anneeRef": 2023,
   "clubRef": "Arsenal FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "jakub-kiwior": {
   "nom": "Jakub Kiwior",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Pologne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Porto",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "william-saliba": {
   "nom": "William Saliba",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "gabriel": {
   "nom": "Gabriel",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "benjamin-white": {
   "nom": "Benjamin White",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "declan-rice": {
   "nom": "Declan Rice",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "martin-degaard": {
   "nom": "Martin Ødegaard",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Norvège",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "fabio-vieira": {
   "nom": "Fábio Vieira",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Portugal",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "gabriel-martinelli": {
   "nom": "Gabriel Martinelli",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Brésil",
   "valeurRef": 85,
   "anneeRef": 2023,
   "clubRef": "Arsenal FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "leandro-trossard": {
   "nom": "Leandro Trossard",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Belgique",
   "valeurRef": 16,
   "anneeRef": 2019,
   "clubRef": "KRC Genk",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "bukayo-saka": {
   "nom": "Bukayo Saka",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "reiss-nelson": {
   "nom": "Reiss Nelson",
   "poste": "MD",
   "postesBase": [
    "MD"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "myles-lewis-skelly": {
   "nom": "Myles Lewis-Skelly",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "riccardo-calafiori": {
   "nom": "Riccardo Calafiori",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "kieran-tierney": {
   "nom": "Kieran Tierney",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Écosse",
   "valeurRef": 12.5,
   "anneeRef": 2018,
   "clubRef": "Celtic FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "jurrien-timber": {
   "nom": "Jurriën Timber",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": 70,
   "anneeRef": 2025,
   "clubRef": "Arsenal FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "mikel-merino": {
   "nom": "Mikel Merino",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Espagne",
   "valeurRef": 50,
   "anneeRef": 2023,
   "clubRef": "Real Sociedad",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ethan-nwaneri": {
   "nom": "Ethan Nwaneri",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jan-oblak": {
   "nom": "Jan Oblak",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Slovénie",
   "valeurRef": 100,
   "anneeRef": 2019,
   "clubRef": "Atlético de Madrid",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "mario-hermoso": {
   "nom": "Mario Hermoso",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Roma",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "yannick-carrasco": {
   "nom": "Yannick Carrasco",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Belgium",
   "valeurRef": 40,
   "anneeRef": 2018,
   "clubRef": "Atlético de Madrid",
   "sourcesInternes": [
    "xi"
   ]
  },
  "stefan-savic": {
   "nom": "Stefan Savic",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Montenegro",
   "valeurRef": 25,
   "anneeRef": 2021,
   "clubRef": "Atlético de Madrid",
   "sourcesInternes": [
    "xi"
   ]
  },
  "jose-maria-gimenez": {
   "nom": "José María Giménez",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Uruguay",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atlético Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "geoffrey-kondogbia": {
   "nom": "Geoffrey Kondogbia",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Centrafrique",
   "valeurRef": 15,
   "anneeRef": 2021,
   "clubRef": "Atlético de Madrid",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "koke": {
   "nom": "Koke",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atlético Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "rodrigo-de-paul": {
   "nom": "Rodrigo De Paul",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Argentina",
   "valeurRef": 25,
   "anneeRef": 2025,
   "clubRef": "Atlético de Madrid",
   "sourcesInternes": [
    "xi"
   ]
  },
  "thomas-lemar": {
   "nom": "Thomas Lemar",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atlético Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "matheus-cunha": {
   "nom": "Matheus Cunha",
   "poste": "MG",
   "postesBase": [
    "MG"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "gregor-kobel": {
   "nom": "Gregor Kobel",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Suisse",
   "valeurRef": 40,
   "anneeRef": 2025,
   "clubRef": "Borussia Dortmund",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "alexander-meyer": {
   "nom": "Alexander Meyer",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Borussia Dortmund",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ian-maatsen": {
   "nom": "Ian Maatsen",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ramy-bensebaini": {
   "nom": "Ramy Bensebaini",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Algérie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Borussia Dortmund",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "julian-ryerson": {
   "nom": "Julian Ryerson",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Norvège",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Borussia Dortmund",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "nico-schlotterbeck": {
   "nom": "Nico Schlotterbeck",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Borussia Dortmund",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "emre-can": {
   "nom": "Emre Can",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Borussia Dortmund",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "salih-ozcan": {
   "nom": "Salih Özcan",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Turquie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Beşiktaş",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "marcel-sabitzer": {
   "nom": "Marcel Sabitzer",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Autriche",
   "valeurRef": 40,
   "anneeRef": 2019,
   "clubRef": "RB Leipzig",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "julian-brandt": {
   "nom": "Julian Brandt",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Ajax Amsterdam",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "felix-nmecha": {
   "nom": "Felix Nmecha",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Borussia Dortmund",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "donyell-malen": {
   "nom": "Donyell Malen",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Roma",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "karim-adeyemi": {
   "nom": "Karim Adeyemi",
   "poste": "MD",
   "postesBase": [
    "MD"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Barcelone",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "julien-duranville": {
   "nom": "Julien Duranville",
   "poste": "MD",
   "postesBase": [
    "MD"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Olympique Lyonnais",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "alex-meret": {
   "nom": "Alex Meret",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "mathias-olivera": {
   "nom": "Mathías Olivera",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Uruguay",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "amir-rrahmani": {
   "nom": "Amir Rrahmani",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Kosovo",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "giovanni-di-lorenzo": {
   "nom": "Giovanni Di Lorenzo",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "stanislav-lobotka": {
   "nom": "Stanislav Lobotka",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Slovaquie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "eljif-elmas": {
   "nom": "Eljif Elmas",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Macédoine du Nord",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "gianluca-gaetano": {
   "nom": "Gianluca Gaetano",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "hirving-lozano": {
   "nom": "Hirving Lozano",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Mexico",
   "valeurRef": 40,
   "anneeRef": 2018,
   "clubRef": "PSV Eindhoven",
   "sourcesInternes": [
    "xi"
   ]
  },
  "victor-osimhen": {
   "nom": "Victor Osimhen",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Nigéria",
   "valeurRef": 3,
   "anneeRef": 2018,
   "clubRef": "Royal Charleroi SC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "giacomo-raspadori": {
   "nom": "Giacomo Raspadori",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "matteo-politano": {
   "nom": "Matteo Politano",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "brandon-austin": {
   "nom": "Brandon Austin",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ryan-sessegnon": {
   "nom": "Ryan Sessegnon",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "England",
   "valeurRef": 31.5,
   "anneeRef": 2020,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "xi"
   ]
  },
  "cristian-romero": {
   "nom": "Cristian Romero",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Argentine",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atlético Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ben-davies": {
   "nom": "Ben Davies",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Pays de Galles",
   "valeurRef": 20,
   "anneeRef": 2022,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "davinson-sanchez": {
   "nom": "Davinson Sánchez",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Colombie",
   "valeurRef": 60,
   "anneeRef": 2019,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "pedro-porro": {
   "nom": "Pedro Porro",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Espagne",
   "valeurRef": 45,
   "anneeRef": 2023,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "djed-spence": {
   "nom": "Djed Spence",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Inter Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "pierre-emile-h-jbjerg": {
   "nom": "Pierre-Emile Højbjerg",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Danemark",
   "valeurRef": 45,
   "anneeRef": 2023,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "rodrigo-bentancur": {
   "nom": "Rodrigo Bentancur",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Uruguay",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "pape-matar-sarr": {
   "nom": "Pape Matar Sarr",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Sénégal",
   "valeurRef": 45,
   "anneeRef": 2024,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "heung-min-son": {
   "nom": "Heung-min Son",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Korea, South",
   "valeurRef": 60,
   "anneeRef": 2023,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "xi"
   ]
  },
  "richarlison": {
   "nom": "Richarlison",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Tottenham Hotspur",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "daley-blind": {
   "nom": "Daley Blind",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Ajax Amsterdam",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "dusan-tadic": {
   "nom": "Dušan Tadić",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Serbia",
   "valeurRef": 17,
   "anneeRef": 2016,
   "clubRef": "Southampton FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "david-neres": {
   "nom": "David Neres",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "SSC Napoli",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "kasper-dolberg": {
   "nom": "Kasper Dolberg",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Danemark",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Ajax Amsterdam",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "vaclav-cerny": {
   "nom": "Vaclav Cerny",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Czech Republic",
   "valeurRef": 8,
   "anneeRef": 2023,
   "clubRef": "FC Twente Enschede",
   "sourcesInternes": [
    "xi"
   ]
  },
  "philipp-kohn": {
   "nom": "Philipp Köhn",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Suisse",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "caio-henrique": {
   "nom": "Caio Henrique",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Ajax Amsterdam",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "mohammed-salisu": {
   "nom": "Mohammed Salisu",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Ghana",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "christian-mawissa": {
   "nom": "Christian Mawissa",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "wilfried-singo": {
   "nom": "Wilfried Singo",
   "poste": "DC",
   "postesBase": [
    "DC",
    "DD"
   ],
   "nationalite": "Côte d'Ivoire",
   "valeurRef": 18,
   "anneeRef": 2023,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "vanderson": {
   "nom": "Vanderson",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jordan-teze": {
   "nom": "Jordan Teze",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "lamine-camara": {
   "nom": "Lamine Camara",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Sénégal",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "alexandr-golovin": {
   "nom": "Alexandr Golovin",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Russie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "maghnes-akliouche": {
   "nom": "Maghnes Akliouche",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Paris Saint-Germain",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "eliesse-ben-seghir": {
   "nom": "Eliesse Ben Seghir",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Maroc",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Bayer Leverkusen",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "takumi-minamino": {
   "nom": "Takumi Minamino",
   "poste": "MG",
   "postesBase": [
    "MG"
   ],
   "nationalite": "Japon",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "folarin-balogun": {
   "nom": "Folarin Balogun",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "États-Unis",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "mika-biereth": {
   "nom": "Mika Biereth",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Danemark",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AS Monaco",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "lukas-hradecky": {
   "nom": "Lukas Hradecky",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Finland",
   "valeurRef": 12,
   "anneeRef": 2018,
   "clubRef": "Bayer 04 Leverkusen",
   "sourcesInternes": [
    "xi"
   ]
  },
  "grimaldo": {
   "nom": "Grimaldo",
   "poste": "MG",
   "postesBase": [
    "MG"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atlético Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "piero-hincapie": {
   "nom": "Piero Hincapié",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Équateur",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "edmond-tapsoba": {
   "nom": "Edmond Tapsoba",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Burkina Faso",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Bayer Leverkusen",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jonathan-tah": {
   "nom": "Jonathan Tah",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "FC Bayern München",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jeremie-frimpong": {
   "nom": "Jeremie Frimpong",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "granit-xhaka": {
   "nom": "Granit Xhaka",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Switzerland",
   "valeurRef": 45,
   "anneeRef": 2019,
   "clubRef": "Arsenal FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "robert-andrich": {
   "nom": "Robert Andrich",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Bayer Leverkusen",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "exequiel-palacios": {
   "nom": "Exequiel Palacios",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Argentine",
   "valeurRef": 25,
   "anneeRef": 2026,
   "clubRef": "Bayer 04 Leverkusen",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "florian-wirtz": {
   "nom": "Florian Wirtz",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "aleix-garcia": {
   "nom": "Aleix García",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Espagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Bayer Leverkusen",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "martin-terrier": {
   "nom": "Martin Terrier",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Bayer Leverkusen",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "victor-boniface": {
   "nom": "Victor Boniface",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Nigéria",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Bayer Leverkusen",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "patrik-schick": {
   "nom": "Patrik Schick",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Tchéquie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Bayer Leverkusen",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "nathan-tella": {
   "nom": "Nathan Tella",
   "poste": "MD",
   "postesBase": [
    "MD"
   ],
   "nationalite": "Nigéria",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Bayer Leverkusen",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jonas-hofmann": {
   "nom": "Jonas Hofmann",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Bayer Leverkusen",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "peter-gulacsi": {
   "nom": "Péter Gulácsi",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Hongrie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Villarreal CF",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "willi-orban": {
   "nom": "Willi Orbán",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Hongrie",
   "valeurRef": 20,
   "anneeRef": 2019,
   "clubRef": "RB Leipzig",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "lukas-klostermann": {
   "nom": "Lukas Klostermann",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Allemagne",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "RB Leipzig",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ethan-ampadu": {
   "nom": "Ethan Ampadu",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Wales",
   "valeurRef": 10,
   "anneeRef": 2019,
   "clubRef": "Chelsea FC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "emil-forsberg": {
   "nom": "Emil Forsberg",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Sweden",
   "valeurRef": 22.5,
   "anneeRef": 2020,
   "clubRef": "RB Leipzig",
   "sourcesInternes": [
    "xi"
   ]
  },
  "ademola-lookman": {
   "nom": "Ademola Lookman",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Nigéria",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atlético Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "christopher-nkunku": {
   "nom": "Christopher Nkunku",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "marco-carnesecchi": {
   "nom": "Marco Carnesecchi",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "matteo-ruggeri": {
   "nom": "Matteo Ruggeri",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "davide-zappacosta": {
   "nom": "Davide Zappacosta",
   "poste": "MD",
   "postesBase": [
    "MD"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "sead-kolasinac": {
   "nom": "Sead Kolašinac",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Bosnie-Herzégovine",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "isak-hien": {
   "nom": "Isak Hien",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Suède",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "giorgio-scalvini": {
   "nom": "Giorgio Scalvini",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "odilon-kossounou": {
   "nom": "Odilon Kossounou",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Côte d'Ivoire",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "raoul-bellanova": {
   "nom": "Raoul Bellanova",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Italie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "marten-de-roon": {
   "nom": "Marten de Roon",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "mario-pasalic": {
   "nom": "Mario Pašalić",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Croatie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "lazar-samardzic": {
   "nom": "Lazar Samardžić",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Serbie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "mateo-retegui": {
   "nom": "Mateo Retegui",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Italy",
   "valeurRef": 45,
   "anneeRef": 2025,
   "clubRef": "Atalanta BC",
   "sourcesInternes": [
    "xi"
   ]
  },
  "charles-de-ketelaere": {
   "nom": "Charles De Ketelaere",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atalanta Bergame",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "emiliano-martinez": {
   "nom": "Emiliano Martínez",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Argentine",
   "valeurRef": 28,
   "anneeRef": 2022,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "lucas-digne": {
   "nom": "Lucas Digne",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "France",
   "valeurRef": 33,
   "anneeRef": 2020,
   "clubRef": "Everton FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "pau-torres": {
   "nom": "Pau Torres",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Espagne",
   "valeurRef": 40,
   "anneeRef": 2020,
   "clubRef": "Villarreal CF",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ezri-konsa": {
   "nom": "Ezri Konsa",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "tyrone-mings": {
   "nom": "Tyrone Mings",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "axel-disasi": {
   "nom": "Axel Disasi",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Chelsea",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "matty-cash": {
   "nom": "Matty Cash",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Pologne",
   "valeurRef": 25,
   "anneeRef": 2022,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "boubacar-kamara": {
   "nom": "Boubacar Kamara",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "France",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "amadou-onana": {
   "nom": "Amadou Onana",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Belgique",
   "valeurRef": 55,
   "anneeRef": 2024,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "youri-tielemans": {
   "nom": "Youri Tielemans",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "john-mcginn": {
   "nom": "John McGinn",
   "poste": "MD",
   "postesBase": [
    "MD",
    "MC"
   ],
   "nationalite": "Écosse",
   "valeurRef": 30,
   "anneeRef": 2021,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "ross-barkley": {
   "nom": "Ross Barkley",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": 15,
   "anneeRef": 2014,
   "clubRef": "Everton FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "morgan-rogers": {
   "nom": "Morgan Rogers",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Chelsea",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jacob-ramsey": {
   "nom": "Jacob Ramsey",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ollie-watkins": {
   "nom": "Ollie Watkins",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "leon-bailey": {
   "nom": "Leon Bailey",
   "poste": "MD",
   "postesBase": [
    "MD"
   ],
   "nationalite": "Jamaïque",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Aston Villa",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "nick-pope": {
   "nom": "Nick Pope",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "dan-burn": {
   "nom": "Dan Burn",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "tino-livramento": {
   "nom": "Tino Livramento",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "sven-botman": {
   "nom": "Sven Botman",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "fabian-schar": {
   "nom": "Fabian Schär",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Suisse",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "bruno-guimaraes": {
   "nom": "Bruno Guimarães",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "joelinton": {
   "nom": "Joelinton",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "joe-willock": {
   "nom": "Joe Willock",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "elliot-anderson": {
   "nom": "Elliot Anderson",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Manchester City",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "anthony-gordon": {
   "nom": "Anthony Gordon",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Angleterre",
   "valeurRef": 40,
   "anneeRef": 2022,
   "clubRef": "Everton FC",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "harvey-barnes": {
   "nom": "Harvey Barnes",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "alexander-isak": {
   "nom": "Alexander Isak",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Suède",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Liverpool",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jacob-murphy": {
   "nom": "Jacob Murphy",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Angleterre",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Newcastle United",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "nordin-jackers": {
   "nom": "Nordin Jackers",
   "poste": "GB",
   "postesBase": [
    "GB"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "joaquin-seys": {
   "nom": "Joaquin Seys",
   "poste": "DG",
   "postesBase": [
    "DG"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "joel-ordonez": {
   "nom": "Joel Ordoñez",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Équateur",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "brandon-mechele": {
   "nom": "Brandon Mechele",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "jorne-spileers": {
   "nom": "Jorne Spileers",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "kyriani-sabbe": {
   "nom": "Kyriani Sabbe",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "hugo-vetlesen": {
   "nom": "Hugo Vetlesen",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Norvège",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "lynnt-audoor": {
   "nom": "Lynnt Audoor",
   "poste": "MDF",
   "postesBase": [
    "MDF"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "hans-vanaken": {
   "nom": "Hans Vanaken",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "christos-tzolis": {
   "nom": "Christos Tzolis",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Grèce",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Arsenal",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "gustaf-nilsson": {
   "nom": "Gustaf Nilsson",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Suède",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "romeo-vermant": {
   "nom": "Romeo Vermant",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Belgique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Club Brugge",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "andreas-skov-olsen": {
   "nom": "Andreas Skov Olsen",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "Denmark",
   "valeurRef": 18,
   "anneeRef": 2024,
   "clubRef": "Club Brugge KV",
   "sourcesInternes": [
    "xi"
   ]
  },
  "david-hancko": {
   "nom": "Dávid Hancko",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Slovaquie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Atlético Madrid",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "lutsharel-geertruida": {
   "nom": "Lutsharel Geertruida",
   "poste": "DC",
   "postesBase": [
    "DC",
    "DD"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": 35,
   "anneeRef": 2023,
   "clubRef": "Feyenoord Rotterdam",
   "sourcesInternes": [
    "actuel",
    "xi"
   ]
  },
  "neraysho-kasanwirjo": {
   "nom": "Neraysho Kasanwirjo",
   "poste": "DC",
   "postesBase": [
    "DC"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Feyenoord Rotterdam",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "bart-nieuwkoop": {
   "nom": "Bart Nieuwkoop",
   "poste": "DD",
   "postesBase": [
    "DD"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Feyenoord Rotterdam",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "quinten-timber": {
   "nom": "Quinten Timber",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Olympique de Marseille",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "gjivai-zechiel": {
   "nom": "Gjivai Zechiël",
   "poste": "MC",
   "postesBase": [
    "MC"
   ],
   "nationalite": "Pays-Bas",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Feyenoord Rotterdam",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "igor-paixao": {
   "nom": "Igor Paixão",
   "poste": "MG",
   "postesBase": [
    "MG"
   ],
   "nationalite": "Brésil",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Olympique de Marseille",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "leo-sauer": {
   "nom": "Leo Sauer",
   "poste": "AG",
   "postesBase": [
    "AG"
   ],
   "nationalite": "Slovaquie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "VfB Stuttgart",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "santiago-gimenez": {
   "nom": "Santiago Giménez",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Mexique",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "AC Milan",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "ayase-ueda": {
   "nom": "Ayase Ueda",
   "poste": "BU",
   "postesBase": [
    "BU"
   ],
   "nationalite": "Japon",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Feyenoord Rotterdam",
   "sourcesInternes": [
    "actuel"
   ]
  },
  "yankuba-minteh": {
   "nom": "Yankuba Minteh",
   "poste": "AD",
   "postesBase": [
    "AD"
   ],
   "nationalite": "The Gambia",
   "valeurRef": 45,
   "anneeRef": 2026,
   "clubRef": "Brighton & Hove Albion",
   "sourcesInternes": [
    "xi"
   ]
  },
  "luka-ivanusec": {
   "nom": "Luka Ivanušec",
   "poste": "MO",
   "postesBase": [
    "MO"
   ],
   "nationalite": "Croatie",
   "valeurRef": null,
   "anneeRef": null,
   "clubRef": "Feyenoord Rotterdam",
   "sourcesInternes": [
    "actuel"
   ]
  }
 },
 "cases": [
  {
   "id": "real-madrid-2017-2018",
   "club": "Real Madrid",
   "clubId": "club-real-madrid",
   "saison": "2017-2018",
   "resultat": "Vainqueur",
   "couverture": "partielle",
   "parPoste": {
    "GB": [],
    "DG": [
     "theo-hernandez"
    ],
    "DC": [
     "sergio-ramos"
    ],
    "DD": [
     "daniel-carvajal",
     "achraf-hakimi"
    ],
    "MDF": [
     "marcos-llorente"
    ],
    "MC": [
     "luka-modric",
     "mateo-kovacic",
     "marco-asensio"
    ],
    "AG": [
     "cristiano-ronaldo"
    ],
    "BU": [
     "karim-benzema"
    ],
    "AD": [
     "lucas-vazquez",
     "marco-asensio"
    ]
   }
  },
  {
   "id": "real-madrid-2021-2022",
   "club": "Real Madrid",
   "clubId": "club-real-madrid",
   "saison": "2021-2022",
   "resultat": "Vainqueur",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "thibaut-courtois",
     "andriy-lunin"
    ],
    "DG": [
     "ferland-mendy"
    ],
    "DC": [
     "david-alaba",
     "eder-militao",
     "antonio-rudiger"
    ],
    "DD": [
     "daniel-carvajal",
     "lucas-vazquez"
    ],
    "MDF": [
     "eduardo-camavinga"
    ],
    "MC": [
     "luka-modric",
     "federico-valverde",
     "eduardo-camavinga"
    ],
    "AG": [
     "vinicius-junior"
    ],
    "BU": [
     "karim-benzema"
    ],
    "AD": [
     "rodrygo"
    ]
   }
  },
  {
   "id": "real-madrid-2022-2023",
   "club": "Real Madrid",
   "clubId": "club-real-madrid",
   "saison": "2022-2023",
   "resultat": "Demi-finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "thibaut-courtois",
     "andriy-lunin"
    ],
    "DG": [
     "ferland-mendy",
     "eduardo-camavinga"
    ],
    "DC": [
     "david-alaba",
     "eder-militao",
     "antonio-rudiger"
    ],
    "DD": [
     "daniel-carvajal",
     "lucas-vazquez"
    ],
    "MDF": [
     "aurelien-tchouameni"
    ],
    "MC": [
     "luka-modric",
     "federico-valverde",
     "eduardo-camavinga"
    ],
    "AG": [
     "vinicius-junior"
    ],
    "BU": [
     "karim-benzema",
     "rodrygo"
    ],
    "AD": [
     "rodrygo",
     "marco-asensio"
    ]
   }
  },
  {
   "id": "real-madrid-2023-2024",
   "club": "Real Madrid",
   "clubId": "club-real-madrid",
   "saison": "2023-2024",
   "resultat": "Vainqueur",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "thibaut-courtois",
     "andriy-lunin"
    ],
    "DG": [
     "ferland-mendy"
    ],
    "DC": [
     "antonio-rudiger",
     "eder-militao",
     "david-alaba"
    ],
    "DD": [
     "daniel-carvajal",
     "lucas-vazquez"
    ],
    "MDF": [
     "aurelien-tchouameni"
    ],
    "MC": [
     "federico-valverde",
     "jude-bellingham",
     "luka-modric",
     "eduardo-camavinga"
    ],
    "AG": [
     "vinicius-junior"
    ],
    "BU": [
     "rodrygo",
     "jude-bellingham"
    ],
    "AD": [
     "rodrygo",
     "brahim-diaz",
     "arda-guler"
    ]
   }
  },
  {
   "id": "fc-barcelone-2014-2015",
   "club": "FC Barcelone",
   "clubId": "club-fc-barcelone",
   "saison": "2014-2015",
   "resultat": "Vainqueur",
   "couverture": "partielle",
   "parPoste": {
    "GB": [
     "marc-andre-ter-stegen"
    ],
    "DG": [
     "jordi-alba"
    ],
    "DC": [],
    "DD": [],
    "MDF": [
     "sergio-busquets"
    ],
    "MC": [
     "xavi-hernandez",
     "andres-iniesta"
    ],
    "AG": [],
    "BU": [
     "luis-suarez"
    ],
    "AD": [
     "lionel-messi"
    ]
   }
  },
  {
   "id": "fc-barcelone-2022-2023",
   "club": "FC Barcelone",
   "clubId": "club-fc-barcelone",
   "saison": "2022-2023",
   "resultat": "Phase de groupes",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "marc-andre-ter-stegen"
    ],
    "DG": [
     "balde",
     "jordi-alba"
    ],
    "DC": [
     "andreas-christensen",
     "ronald-araujo",
     "eric-garcia"
    ],
    "DD": [
     "jules-kounde"
    ],
    "MDF": [
     "sergio-busquets"
    ],
    "MC": [
     "frenkie-de-jong",
     "pedri",
     "gavi"
    ],
    "AG": [
     "raphinha",
     "ansu-fati"
    ],
    "BU": [
     "robert-lewandowski",
     "ferran-torres"
    ],
    "AD": [
     "ousmane-dembele",
     "raphinha"
    ]
   }
  },
  {
   "id": "fc-barcelone-2024-2025",
   "club": "FC Barcelone",
   "clubId": "club-fc-barcelone",
   "saison": "2024-2025",
   "resultat": "Demi-finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "wojciech-szczesny"
    ],
    "DG": [
     "balde",
     "gerard-martin"
    ],
    "DC": [
     "pau-cubarsi",
     "eric-garcia",
     "andreas-christensen"
    ],
    "DD": [
     "jules-kounde"
    ],
    "MDF": [
     "marc-casado",
     "marc-bernal"
    ],
    "MC": [
     "frenkie-de-jong",
     "pedri",
     "dani-olmo",
     "gavi",
     "fermin"
    ],
    "AG": [
     "raphinha"
    ],
    "BU": [
     "robert-lewandowski",
     "ferran-torres"
    ],
    "AD": [
     "lamine-yamal"
    ]
   }
  },
  {
   "id": "fc-bayern-munchen-2019-2020",
   "club": "FC Bayern München",
   "clubId": "club-fc-bayern-munchen",
   "saison": "2019-2020",
   "resultat": "Vainqueur",
   "couverture": "partielle",
   "parPoste": {
    "GB": [
     "manuel-neuer",
     "sven-ulreich"
    ],
    "DG": [
     "alphonso-davies",
     "lucas-hernandez"
    ],
    "DC": [
     "david-alaba",
     "benjamin-pavard",
     "lucas-hernandez"
    ],
    "DD": [
     "benjamin-pavard"
    ],
    "MDF": [
     "joshua-kimmich"
    ],
    "MC": [
     "corentin-tolisso",
     "joshua-kimmich"
    ],
    "AG": [
     "kingsley-coman",
     "ivan-perisic"
    ],
    "BU": [
     "robert-lewandowski",
     "joshua-zirkzee"
    ],
    "AD": [
     "serge-gnabry"
    ]
   }
  },
  {
   "id": "fc-bayern-munchen-2023-2024",
   "club": "FC Bayern München",
   "clubId": "club-fc-bayern-munchen",
   "saison": "2023-2024",
   "resultat": "Demi-finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "manuel-neuer"
    ],
    "DG": [
     "alphonso-davies",
     "raphael-guerreiro"
    ],
    "DC": [
     "dayot-upamecano",
     "kim-min-jae",
     "matthijs-de-ligt",
     "eric-dier"
    ],
    "DD": [
     "konrad-laimer",
     "noussair-mazraoui"
    ],
    "MDF": [
     "joshua-kimmich",
     "aleksandar-pavlovic"
    ],
    "MC": [
     "jamal-musiala",
     "raphael-guerreiro"
    ],
    "AG": [
     "leroy-sane",
     "kingsley-coman"
    ],
    "BU": [
     "harry-kane"
    ],
    "AD": [
     "serge-gnabry",
     "leroy-sane"
    ]
   }
  },
  {
   "id": "liverpool-2018-2019",
   "club": "Liverpool",
   "clubId": "club-liverpool",
   "saison": "2018-2019",
   "resultat": "Vainqueur",
   "couverture": "partielle",
   "parPoste": {
    "GB": [
     "alisson",
     "simon-mignolet"
    ],
    "DG": [
     "andrew-robertson"
    ],
    "DC": [
     "virgil-van-dijk",
     "joe-gomez"
    ],
    "DD": [
     "trent-alexander-arnold"
    ],
    "MDF": [
     "fabinho",
     "jordan-henderson"
    ],
    "MC": [
     "georginio-wijnaldum",
     "jordan-henderson",
     "alex-oxlade-chamberlain"
    ],
    "AG": [
     "sadio-mane"
    ],
    "BU": [
     "roberto-firmino",
     "sadio-mane"
    ],
    "AD": []
   }
  },
  {
   "id": "liverpool-2021-2022",
   "club": "Liverpool",
   "clubId": "club-liverpool",
   "saison": "2021-2022",
   "resultat": "Finaliste",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "alisson"
    ],
    "DG": [
     "andrew-robertson",
     "kostas-tsimikas"
    ],
    "DC": [
     "virgil-van-dijk",
     "ibrahima-konate",
     "joe-gomez"
    ],
    "DD": [
     "trent-alexander-arnold"
    ],
    "MDF": [
     "fabinho",
     "jordan-henderson"
    ],
    "MC": [
     "jordan-henderson",
     "harvey-elliott",
     "curtis-jones",
     "alex-oxlade-chamberlain"
    ],
    "AG": [
     "luis-diaz",
     "diogo-jota"
    ],
    "BU": [
     "sadio-mane",
     "diogo-jota",
     "roberto-firmino"
    ],
    "AD": [
     "harvey-elliott"
    ]
   }
  },
  {
   "id": "liverpool-2024-2025",
   "club": "Liverpool",
   "clubId": "club-liverpool",
   "saison": "2024-2025",
   "resultat": "Huitièmes de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "alisson"
    ],
    "DG": [
     "andrew-robertson"
    ],
    "DC": [
     "virgil-van-dijk",
     "ibrahima-konate",
     "joe-gomez"
    ],
    "DD": [
     "trent-alexander-arnold",
     "conor-bradley"
    ],
    "MDF": [
     "ryan-gravenberch",
     "wataru-endo"
    ],
    "MC": [
     "alexis-mac-allister",
     "dominik-szoboszlai",
     "harvey-elliott"
    ],
    "AG": [
     "cody-gakpo",
     "luis-diaz"
    ],
    "BU": [
     "diogo-jota",
     "luis-diaz"
    ],
    "AD": [
     "federico-chiesa",
     "harvey-elliott"
    ]
   }
  },
  {
   "id": "manchester-city-2020-2021",
   "club": "Manchester City",
   "clubId": "club-manchester-city",
   "saison": "2020-2021",
   "resultat": "Finaliste",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "ederson"
    ],
    "DG": [
     "oleksandr-zinchenko",
     "joao-cancelo"
    ],
    "DC": [
     "ruben-dias",
     "john-stones",
     "aymeric-laporte",
     "nathan-ake"
    ],
    "DD": [
     "kyle-walker",
     "joao-cancelo"
    ],
    "MDF": [
     "rodri"
    ],
    "MC": [
     "ilkay-gundogan",
     "kevin-de-bruyne",
     "bernardo-silva"
    ],
    "AG": [
     "raheem-sterling",
     "phil-foden"
    ],
    "BU": [
     "gabriel-jesus",
     "ferran-torres"
    ],
    "AD": [
     "bernardo-silva",
     "phil-foden",
     "ferran-torres"
    ]
   }
  },
  {
   "id": "manchester-city-2022-2023",
   "club": "Manchester City",
   "clubId": "club-manchester-city",
   "saison": "2022-2023",
   "resultat": "Vainqueur",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "ederson"
    ],
    "DG": [
     "nathan-ake",
     "manuel-akanji"
    ],
    "DC": [
     "ruben-dias",
     "john-stones",
     "manuel-akanji",
     "aymeric-laporte"
    ],
    "DD": [
     "kyle-walker",
     "john-stones"
    ],
    "MDF": [
     "rodri"
    ],
    "MC": [
     "ilkay-gundogan",
     "kevin-de-bruyne",
     "bernardo-silva"
    ],
    "AG": [
     "jack-grealish",
     "phil-foden"
    ],
    "BU": [
     "erling-haaland",
     "julian-alvarez"
    ],
    "AD": [
     "bernardo-silva",
     "phil-foden"
    ]
   }
  },
  {
   "id": "manchester-city-2023-2024",
   "club": "Manchester City",
   "clubId": "club-manchester-city",
   "saison": "2023-2024",
   "resultat": "Quart de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "ederson"
    ],
    "DG": [
     "josko-gvardiol",
     "nathan-ake"
    ],
    "DC": [
     "ruben-dias",
     "manuel-akanji",
     "john-stones",
     "josko-gvardiol"
    ],
    "DD": [
     "kyle-walker",
     "rico-lewis"
    ],
    "MDF": [
     "rodri"
    ],
    "MC": [
     "kevin-de-bruyne",
     "mateo-kovacic",
     "bernardo-silva",
     "phil-foden"
    ],
    "AG": [
     "jeremy-doku",
     "jack-grealish"
    ],
    "BU": [
     "erling-haaland",
     "julian-alvarez"
    ],
    "AD": [
     "bernardo-silva",
     "phil-foden",
     "oscar-bobb"
    ]
   }
  },
  {
   "id": "paris-saint-germain-2021-2022",
   "club": "Paris Saint-Germain",
   "clubId": "club-paris-saint-germain",
   "saison": "2021-2022",
   "resultat": "Huitièmes de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "gianluigi-donnarumma"
    ],
    "DG": [
     "nuno-mendes"
    ],
    "DC": [
     "marquinhos",
     "sergio-ramos",
     "thilo-kehrer"
    ],
    "DD": [
     "achraf-hakimi"
    ],
    "MDF": [
     "idrissa-gueye",
     "leandro-paredes"
    ],
    "MC": [
     "georginio-wijnaldum",
     "leandro-paredes",
     "xavi-simons"
    ],
    "AG": [
     "kylian-mbappe",
     "ismael-gharbi"
    ],
    "BU": [
     "kylian-mbappe"
    ],
    "AD": [
     "lionel-messi",
     "xavi-simons"
    ]
   }
  },
  {
   "id": "paris-saint-germain-2022-2023",
   "club": "Paris Saint-Germain",
   "clubId": "club-paris-saint-germain",
   "saison": "2022-2023",
   "resultat": "Huitièmes de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "gianluigi-donnarumma"
    ],
    "DG": [
     "nuno-mendes"
    ],
    "DC": [
     "marquinhos",
     "sergio-ramos",
     "el-chadaille-bitshiabu"
    ],
    "DD": [
     "achraf-hakimi"
    ],
    "MDF": [
     "vitinha"
    ],
    "MC": [
     "vitinha",
     "fabian-ruiz",
     "renato-sanches",
     "carlos-soler",
     "warren-zaire-emery"
    ],
    "AG": [
     "kylian-mbappe"
    ],
    "BU": [
     "kylian-mbappe",
     "hugo-ekitike"
    ],
    "AD": [
     "lionel-messi"
    ]
   }
  },
  {
   "id": "paris-saint-germain-2024-2025",
   "club": "Paris Saint-Germain",
   "clubId": "club-paris-saint-germain",
   "saison": "2024-2025",
   "resultat": "Vainqueur",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "gianluigi-donnarumma"
    ],
    "DG": [
     "nuno-mendes",
     "lucas-hernandez"
    ],
    "DC": [
     "marquinhos",
     "willian-pacho",
     "lucas-hernandez"
    ],
    "DD": [
     "achraf-hakimi"
    ],
    "MDF": [
     "vitinha"
    ],
    "MC": [
     "joao-neves",
     "fabian-ruiz",
     "warren-zaire-emery",
     "senny-mayulu"
    ],
    "AG": [
     "khvicha-kvaratskhelia",
     "bradley-barcola"
    ],
    "BU": [
     "ousmane-dembele",
     "goncalo-ramos"
    ],
    "AD": [
     "desire-doue",
     "ousmane-dembele"
    ]
   }
  },
  {
   "id": "inter-milan-2022-2023",
   "club": "Inter Milan",
   "clubId": "club-inter-milan",
   "saison": "2022-2023",
   "resultat": "Finaliste",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "andre-onana"
    ],
    "DG": [
     "federico-dimarco",
     "robin-gosens"
    ],
    "DC": [
     "alessandro-bastoni",
     "stefan-de-vrij",
     "matteo-darmian"
    ],
    "DD": [
     "matteo-darmian",
     "denzel-dumfries"
    ],
    "MDF": [
     "hakan-calhanoglu",
     "marcelo-brozovic"
    ],
    "MC": [
     "nicolo-barella",
     "henrikh-mkhitaryan"
    ],
    "AG": [
     "federico-dimarco",
     "robin-gosens"
    ],
    "BU": [
     "lautaro-martinez",
     "romelu-lukaku"
    ],
    "AD": [
     "denzel-dumfries"
    ]
   }
  },
  {
   "id": "inter-milan-2024-2025",
   "club": "Inter Milan",
   "clubId": "club-inter-milan",
   "saison": "2024-2025",
   "resultat": "Finaliste",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "yann-sommer"
    ],
    "DG": [
     "federico-dimarco",
     "carlos-augusto"
    ],
    "DC": [
     "alessandro-bastoni",
     "benjamin-pavard",
     "yann-aurel-bisseck",
     "stefan-de-vrij"
    ],
    "DD": [
     "denzel-dumfries",
     "matteo-darmian"
    ],
    "MDF": [
     "hakan-calhanoglu",
     "kristjan-asllani"
    ],
    "MC": [
     "nicolo-barella",
     "henrikh-mkhitaryan",
     "piotr-zielinski",
     "davide-frattesi"
    ],
    "AG": [
     "federico-dimarco",
     "carlos-augusto"
    ],
    "BU": [
     "lautaro-martinez",
     "marcus-thuram"
    ],
    "AD": [
     "denzel-dumfries"
    ]
   }
  },
  {
   "id": "ac-milan-2022-2023",
   "club": "AC Milan",
   "clubId": "club-ac-milan",
   "saison": "2022-2023",
   "resultat": "Demi-finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "mike-maignan"
    ],
    "DG": [
     "theo-hernandez"
    ],
    "DC": [
     "fikayo-tomori",
     "pierre-kalulu",
     "malick-thiaw",
     "matteo-gabbia"
    ],
    "DD": [
     "alexis-saelemaekers",
     "alessandro-florenzi",
     "sergino-dest"
    ],
    "MDF": [
     "sandro-tonali"
    ],
    "MC": [
     "sandro-tonali",
     "brahim-diaz",
     "alessandro-florenzi"
    ],
    "AG": [
     "rafael-leao",
     "ante-rebic"
    ],
    "BU": [
     "olivier-giroud"
    ],
    "AD": [
     "brahim-diaz",
     "alexis-saelemaekers"
    ]
   }
  },
  {
   "id": "juventus-2021-2022",
   "club": "Juventus",
   "clubId": "club-juventus",
   "saison": "2021-2022",
   "resultat": "Huitièmes de finale",
   "couverture": "partielle",
   "parPoste": {
    "GB": [
     "wojciech-szczesny",
     "mattia-perin"
    ],
    "DG": [
     "alex-sandro"
    ],
    "DC": [
     "matthijs-de-ligt",
     "daniele-rugani"
    ],
    "DD": [],
    "MDF": [
     "manuel-locatelli",
     "denis-zakaria"
    ],
    "MC": [
     "adrien-rabiot",
     "weston-mckennie",
     "arthur-melo",
     "fabio-miretti"
    ],
    "AG": [
     "federico-chiesa"
    ],
    "BU": [
     "dusan-vlahovic",
     "alvaro-morata",
     "paulo-dybala"
    ],
    "AD": [
     "federico-chiesa",
     "federico-bernardeschi",
     "dejan-kulusevski"
    ]
   }
  },
  {
   "id": "chelsea-2020-2021",
   "club": "Chelsea",
   "clubId": "club-chelsea",
   "saison": "2020-2021",
   "resultat": "Vainqueur",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "kepa"
    ],
    "DG": [
     "ben-chilwell",
     "emerson-palmieri"
    ],
    "DC": [
     "antonio-rudiger",
     "thiago-silva",
     "andreas-christensen",
     "cesar-azpilicueta"
    ],
    "DD": [
     "reece-james",
     "cesar-azpilicueta"
    ],
    "MDF": [
     "n-golo-kante",
     "billy-gilmour"
    ],
    "MC": [
     "mateo-kovacic",
     "mason-mount"
    ],
    "AG": [
     "timo-werner",
     "christian-pulisic"
    ],
    "BU": [
     "kai-havertz",
     "tammy-abraham",
     "olivier-giroud"
    ],
    "AD": [
     "christian-pulisic",
     "mason-mount"
    ]
   }
  },
  {
   "id": "manchester-united-2021-2022",
   "club": "Manchester United",
   "clubId": "club-manchester-united",
   "saison": "2021-2022",
   "resultat": "Huitièmes de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "david-de-gea"
    ],
    "DG": [
     "luke-shaw"
    ],
    "DC": [
     "harry-maguire",
     "victor-lindelof"
    ],
    "DD": [
     "aaron-wan-bissaka",
     "diogo-dalot"
    ],
    "MDF": [
     "fred",
     "scott-mctominay"
    ],
    "MC": [
     "bruno-fernandes",
     "paul-pogba",
     "scott-mctominay"
    ],
    "AG": [
     "marcus-rashford",
     "jadon-sancho"
    ],
    "BU": [
     "cristiano-ronaldo",
     "anthony-martial"
    ],
    "AD": [
     "jadon-sancho",
     "mason-greenwood",
     "anthony-elanga"
    ]
   }
  },
  {
   "id": "arsenal-2023-2024",
   "club": "Arsenal",
   "clubId": "club-arsenal",
   "saison": "2023-2024",
   "resultat": "Quart de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "david-raya"
    ],
    "DG": [
     "oleksandr-zinchenko",
     "takehiro-tomiyasu",
     "jakub-kiwior"
    ],
    "DC": [
     "william-saliba",
     "gabriel",
     "jakub-kiwior"
    ],
    "DD": [
     "benjamin-white",
     "takehiro-tomiyasu"
    ],
    "MDF": [
     "declan-rice"
    ],
    "MC": [
     "martin-degaard",
     "kai-havertz",
     "fabio-vieira"
    ],
    "AG": [
     "gabriel-martinelli",
     "leandro-trossard"
    ],
    "BU": [
     "kai-havertz",
     "gabriel-jesus"
    ],
    "AD": [
     "bukayo-saka",
     "reiss-nelson"
    ]
   }
  },
  {
   "id": "arsenal-2024-2025",
   "club": "Arsenal",
   "clubId": "club-arsenal",
   "saison": "2024-2025",
   "resultat": "Demi-finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "david-raya"
    ],
    "DG": [
     "myles-lewis-skelly",
     "riccardo-calafiori",
     "kieran-tierney"
    ],
    "DC": [
     "william-saliba",
     "gabriel",
     "jakub-kiwior"
    ],
    "DD": [
     "jurrien-timber",
     "benjamin-white"
    ],
    "MDF": [
     "declan-rice"
    ],
    "MC": [
     "martin-degaard",
     "mikel-merino"
    ],
    "AG": [
     "gabriel-martinelli",
     "leandro-trossard",
     "raheem-sterling"
    ],
    "BU": [
     "kai-havertz",
     "mikel-merino",
     "gabriel-jesus"
    ],
    "AD": [
     "bukayo-saka",
     "ethan-nwaneri",
     "raheem-sterling"
    ]
   }
  },
  {
   "id": "atletico-madrid-2021-2022",
   "club": "Atlético Madrid",
   "clubId": "club-atletico-madrid",
   "saison": "2021-2022",
   "resultat": "Huitièmes de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "jan-oblak"
    ],
    "DG": [
     "mario-hermoso",
     "yannick-carrasco"
    ],
    "DC": [
     "stefan-savic",
     "jose-maria-gimenez",
     "mario-hermoso"
    ],
    "DD": [
     "marcos-llorente"
    ],
    "MDF": [
     "geoffrey-kondogbia"
    ],
    "MC": [
     "koke",
     "rodrigo-de-paul",
     "thomas-lemar"
    ],
    "AG": [
     "yannick-carrasco"
    ],
    "BU": [
     "luis-suarez",
     "matheus-cunha"
    ],
    "AD": [
     "marcos-llorente",
     "thomas-lemar"
    ]
   }
  },
  {
   "id": "borussia-dortmund-2023-2024",
   "club": "Borussia Dortmund",
   "clubId": "club-borussia-dortmund",
   "saison": "2023-2024",
   "resultat": "Finaliste",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "gregor-kobel",
     "alexander-meyer"
    ],
    "DG": [
     "ian-maatsen",
     "ramy-bensebaini",
     "julian-ryerson"
    ],
    "DC": [
     "nico-schlotterbeck",
     "emre-can",
     "ramy-bensebaini"
    ],
    "DD": [
     "julian-ryerson"
    ],
    "MDF": [
     "emre-can",
     "salih-ozcan"
    ],
    "MC": [
     "marcel-sabitzer",
     "julian-brandt",
     "felix-nmecha"
    ],
    "AG": [
     "jadon-sancho"
    ],
    "BU": [
     "donyell-malen",
     "karim-adeyemi"
    ],
    "AD": [
     "karim-adeyemi",
     "julien-duranville"
    ]
   }
  },
  {
   "id": "ssc-napoli-2022-2023",
   "club": "SSC Napoli",
   "clubId": "club-ssc-napoli",
   "saison": "2022-2023",
   "resultat": "Quart de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "alex-meret"
    ],
    "DG": [
     "mathias-olivera"
    ],
    "DC": [
     "kim-min-jae",
     "amir-rrahmani"
    ],
    "DD": [
     "giovanni-di-lorenzo"
    ],
    "MDF": [
     "stanislav-lobotka"
    ],
    "MC": [
     "piotr-zielinski",
     "eljif-elmas",
     "gianluca-gaetano"
    ],
    "AG": [
     "khvicha-kvaratskhelia",
     "hirving-lozano"
    ],
    "BU": [
     "victor-osimhen",
     "giacomo-raspadori"
    ],
    "AD": [
     "matteo-politano",
     "hirving-lozano"
    ]
   }
  },
  {
   "id": "tottenham-hotspur-2022-2023",
   "club": "Tottenham Hotspur",
   "clubId": "club-tottenham-hotspur",
   "saison": "2022-2023",
   "resultat": "Huitièmes de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "brandon-austin"
    ],
    "DG": [
     "ivan-perisic",
     "ryan-sessegnon"
    ],
    "DC": [
     "cristian-romero",
     "ben-davies",
     "davinson-sanchez"
    ],
    "DD": [
     "pedro-porro",
     "djed-spence"
    ],
    "MDF": [
     "pierre-emile-h-jbjerg",
     "rodrigo-bentancur"
    ],
    "MC": [
     "rodrigo-bentancur",
     "pape-matar-sarr"
    ],
    "AG": [
     "heung-min-son"
    ],
    "BU": [
     "harry-kane",
     "richarlison"
    ],
    "AD": [
     "dejan-kulusevski",
     "ivan-perisic"
    ]
   }
  },
  {
   "id": "ajax-amsterdam-2018-2019",
   "club": "Ajax Amsterdam",
   "clubId": "club-ajax-amsterdam",
   "saison": "2018-2019",
   "resultat": "Demi-finale",
   "couverture": "partielle",
   "parPoste": {
    "GB": [
     "andre-onana"
    ],
    "DG": [
     "daley-blind"
    ],
    "DC": [
     "matthijs-de-ligt",
     "daley-blind"
    ],
    "DD": [
     "noussair-mazraoui"
    ],
    "MDF": [
     "frenkie-de-jong"
    ],
    "MC": [
     "frenkie-de-jong",
     "ryan-gravenberch"
    ],
    "AG": [
     "dusan-tadic",
     "david-neres"
    ],
    "BU": [
     "dusan-tadic",
     "kasper-dolberg"
    ],
    "AD": [
     "david-neres",
     "vaclav-cerny"
    ]
   }
  },
  {
   "id": "as-monaco-2024-2025",
   "club": "AS Monaco",
   "clubId": "club-as-monaco",
   "saison": "2024-2025",
   "resultat": "Barrages",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "philipp-kohn"
    ],
    "DG": [
     "caio-henrique"
    ],
    "DC": [
     "thilo-kehrer",
     "mohammed-salisu",
     "christian-mawissa",
     "wilfried-singo"
    ],
    "DD": [
     "vanderson",
     "wilfried-singo",
     "jordan-teze"
    ],
    "MDF": [
     "denis-zakaria",
     "lamine-camara"
    ],
    "MC": [
     "alexandr-golovin",
     "maghnes-akliouche",
     "eliesse-ben-seghir"
    ],
    "AG": [
     "takumi-minamino",
     "eliesse-ben-seghir"
    ],
    "BU": [
     "folarin-balogun",
     "mika-biereth"
    ],
    "AD": [
     "maghnes-akliouche"
    ]
   }
  },
  {
   "id": "bayer-leverkusen-2024-2025",
   "club": "Bayer Leverkusen",
   "clubId": "club-bayer-leverkusen",
   "saison": "2024-2025",
   "resultat": "Huitièmes de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "lukas-hradecky"
    ],
    "DG": [
     "grimaldo",
     "piero-hincapie"
    ],
    "DC": [
     "edmond-tapsoba",
     "jonathan-tah",
     "piero-hincapie"
    ],
    "DD": [
     "jeremie-frimpong"
    ],
    "MDF": [
     "granit-xhaka",
     "robert-andrich"
    ],
    "MC": [
     "exequiel-palacios",
     "florian-wirtz",
     "aleix-garcia"
    ],
    "AG": [
     "martin-terrier",
     "florian-wirtz"
    ],
    "BU": [
     "victor-boniface",
     "patrik-schick"
    ],
    "AD": [
     "nathan-tella",
     "jeremie-frimpong",
     "jonas-hofmann"
    ]
   }
  },
  {
   "id": "rb-leipzig-2019-2020",
   "club": "RB Leipzig",
   "clubId": "club-rb-leipzig",
   "saison": "2019-2020",
   "resultat": "Demi-finale",
   "couverture": "partielle",
   "parPoste": {
    "GB": [
     "peter-gulacsi"
    ],
    "DG": [],
    "DC": [
     "dayot-upamecano",
     "willi-orban",
     "lukas-klostermann",
     "ibrahima-konate"
    ],
    "DD": [
     "lukas-klostermann",
     "konrad-laimer"
    ],
    "MDF": [
     "konrad-laimer",
     "ethan-ampadu"
    ],
    "MC": [
     "marcel-sabitzer",
     "emil-forsberg",
     "dani-olmo"
    ],
    "AG": [
     "emil-forsberg",
     "ademola-lookman"
    ],
    "BU": [
     "timo-werner",
     "patrik-schick",
     "matheus-cunha"
    ],
    "AD": [
     "christopher-nkunku",
     "dani-olmo"
    ]
   }
  },
  {
   "id": "atalanta-bergame-2024-2025",
   "club": "Atalanta Bergame",
   "clubId": "club-atalanta-bergame",
   "saison": "2024-2025",
   "resultat": "Barrages",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "marco-carnesecchi"
    ],
    "DG": [
     "matteo-ruggeri",
     "davide-zappacosta"
    ],
    "DC": [
     "sead-kolasinac",
     "isak-hien",
     "giorgio-scalvini",
     "odilon-kossounou"
    ],
    "DD": [
     "raoul-bellanova",
     "davide-zappacosta"
    ],
    "MDF": [
     "marten-de-roon",
     "ederson"
    ],
    "MC": [
     "ederson",
     "mario-pasalic",
     "lazar-samardzic"
    ],
    "AG": [
     "ademola-lookman"
    ],
    "BU": [
     "mateo-retegui"
    ],
    "AD": [
     "charles-de-ketelaere",
     "raoul-bellanova"
    ]
   }
  },
  {
   "id": "aston-villa-2024-2025",
   "club": "Aston Villa",
   "clubId": "club-aston-villa",
   "saison": "2024-2025",
   "resultat": "Quart de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "emiliano-martinez"
    ],
    "DG": [
     "lucas-digne",
     "ian-maatsen"
    ],
    "DC": [
     "pau-torres",
     "ezri-konsa",
     "tyrone-mings",
     "axel-disasi"
    ],
    "DD": [
     "matty-cash",
     "axel-disasi"
    ],
    "MDF": [
     "boubacar-kamara",
     "amadou-onana"
    ],
    "MC": [
     "youri-tielemans",
     "john-mcginn",
     "ross-barkley"
    ],
    "AG": [
     "morgan-rogers",
     "marcus-rashford",
     "jacob-ramsey"
    ],
    "BU": [
     "ollie-watkins",
     "marcus-rashford",
     "donyell-malen"
    ],
    "AD": [
     "leon-bailey",
     "marco-asensio",
     "john-mcginn"
    ]
   }
  },
  {
   "id": "newcastle-united-2023-2024",
   "club": "Newcastle United",
   "clubId": "club-newcastle-united",
   "saison": "2023-2024",
   "resultat": "Phase de groupes",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "nick-pope"
    ],
    "DG": [
     "dan-burn",
     "tino-livramento"
    ],
    "DC": [
     "sven-botman",
     "fabian-schar",
     "dan-burn"
    ],
    "DD": [
     "tino-livramento"
    ],
    "MDF": [
     "bruno-guimaraes",
     "sandro-tonali"
    ],
    "MC": [
     "joelinton",
     "joe-willock",
     "elliot-anderson"
    ],
    "AG": [
     "anthony-gordon",
     "harvey-barnes",
     "joelinton"
    ],
    "BU": [
     "alexander-isak"
    ],
    "AD": [
     "jacob-murphy",
     "anthony-gordon"
    ]
   }
  },
  {
   "id": "club-brugge-2024-2025",
   "club": "Club Brugge",
   "clubId": "club-club-brugge",
   "saison": "2024-2025",
   "resultat": "Huitièmes de finale",
   "couverture": "complete",
   "parPoste": {
    "GB": [
     "simon-mignolet",
     "nordin-jackers"
    ],
    "DG": [
     "joaquin-seys"
    ],
    "DC": [
     "joel-ordonez",
     "brandon-mechele",
     "jorne-spileers"
    ],
    "DD": [
     "kyriani-sabbe",
     "joaquin-seys"
    ],
    "MDF": [
     "hugo-vetlesen",
     "lynnt-audoor"
    ],
    "MC": [
     "hans-vanaken",
     "hugo-vetlesen"
    ],
    "AG": [
     "christos-tzolis"
    ],
    "BU": [
     "gustaf-nilsson",
     "romeo-vermant"
    ],
    "AD": [
     "andreas-skov-olsen",
     "christos-tzolis"
    ]
   }
  },
  {
   "id": "feyenoord-rotterdam-2023-2024",
   "club": "Feyenoord Rotterdam",
   "clubId": "club-feyenoord-rotterdam",
   "saison": "2023-2024",
   "resultat": "Phase de groupes",
   "couverture": "partielle",
   "parPoste": {
    "GB": [],
    "DG": [
     "david-hancko",
     "lutsharel-geertruida"
    ],
    "DC": [
     "david-hancko",
     "neraysho-kasanwirjo"
    ],
    "DD": [
     "lutsharel-geertruida",
     "bart-nieuwkoop"
    ],
    "MDF": [
     "quinten-timber"
    ],
    "MC": [
     "quinten-timber",
     "gjivai-zechiel"
    ],
    "AG": [
     "igor-paixao",
     "leo-sauer"
    ],
    "BU": [
     "santiago-gimenez",
     "ayase-ueda"
    ],
    "AD": [
     "yankuba-minteh",
     "luka-ivanusec"
    ]
   }
  }
 ],
 "poolsAllTime": {
  "real-madrid": {
   "club": "Real Madrid",
   "clubId": "club-real-madrid",
   "cases": [
    "real-madrid-2017-2018",
    "real-madrid-2021-2022",
    "real-madrid-2022-2023",
    "real-madrid-2023-2024"
   ],
   "parPoste": {
    "GB": [
     "thibaut-courtois",
     "andriy-lunin"
    ],
    "DG": [
     "theo-hernandez",
     "ferland-mendy",
     "eduardo-camavinga"
    ],
    "DC": [
     "sergio-ramos",
     "david-alaba",
     "eder-militao",
     "antonio-rudiger"
    ],
    "DD": [
     "daniel-carvajal",
     "achraf-hakimi",
     "lucas-vazquez"
    ],
    "MDF": [
     "marcos-llorente",
     "eduardo-camavinga",
     "aurelien-tchouameni"
    ],
    "MC": [
     "luka-modric",
     "mateo-kovacic",
     "marco-asensio",
     "federico-valverde",
     "eduardo-camavinga",
     "jude-bellingham"
    ],
    "AG": [
     "cristiano-ronaldo",
     "vinicius-junior"
    ],
    "BU": [
     "karim-benzema",
     "rodrygo",
     "jude-bellingham"
    ],
    "AD": [
     "lucas-vazquez",
     "marco-asensio",
     "rodrygo",
     "brahim-diaz",
     "arda-guler"
    ]
   }
  },
  "fc-barcelone": {
   "club": "FC Barcelone",
   "clubId": "club-fc-barcelone",
   "cases": [
    "fc-barcelone-2014-2015",
    "fc-barcelone-2022-2023",
    "fc-barcelone-2024-2025"
   ],
   "parPoste": {
    "GB": [
     "marc-andre-ter-stegen",
     "wojciech-szczesny"
    ],
    "DG": [
     "jordi-alba",
     "balde",
     "gerard-martin"
    ],
    "DC": [
     "andreas-christensen",
     "ronald-araujo",
     "eric-garcia",
     "pau-cubarsi"
    ],
    "DD": [
     "jules-kounde"
    ],
    "MDF": [
     "sergio-busquets",
     "marc-casado",
     "marc-bernal"
    ],
    "MC": [
     "xavi-hernandez",
     "andres-iniesta",
     "frenkie-de-jong",
     "pedri",
     "gavi",
     "dani-olmo",
     "fermin"
    ],
    "AG": [
     "raphinha",
     "ansu-fati"
    ],
    "BU": [
     "luis-suarez",
     "robert-lewandowski",
     "ferran-torres"
    ],
    "AD": [
     "lionel-messi",
     "ousmane-dembele",
     "raphinha",
     "lamine-yamal"
    ]
   }
  },
  "fc-bayern-munchen": {
   "club": "FC Bayern München",
   "clubId": "club-fc-bayern-munchen",
   "cases": [
    "fc-bayern-munchen-2019-2020",
    "fc-bayern-munchen-2023-2024"
   ],
   "parPoste": {
    "GB": [
     "manuel-neuer",
     "sven-ulreich"
    ],
    "DG": [
     "alphonso-davies",
     "lucas-hernandez",
     "raphael-guerreiro"
    ],
    "DC": [
     "david-alaba",
     "benjamin-pavard",
     "lucas-hernandez",
     "dayot-upamecano",
     "kim-min-jae",
     "matthijs-de-ligt",
     "eric-dier"
    ],
    "DD": [
     "benjamin-pavard",
     "konrad-laimer",
     "noussair-mazraoui"
    ],
    "MDF": [
     "joshua-kimmich",
     "aleksandar-pavlovic"
    ],
    "MC": [
     "corentin-tolisso",
     "joshua-kimmich",
     "jamal-musiala",
     "raphael-guerreiro"
    ],
    "AG": [
     "kingsley-coman",
     "ivan-perisic",
     "leroy-sane"
    ],
    "BU": [
     "robert-lewandowski",
     "joshua-zirkzee",
     "harry-kane"
    ],
    "AD": [
     "serge-gnabry",
     "leroy-sane"
    ]
   }
  },
  "liverpool": {
   "club": "Liverpool",
   "clubId": "club-liverpool",
   "cases": [
    "liverpool-2018-2019",
    "liverpool-2021-2022",
    "liverpool-2024-2025"
   ],
   "parPoste": {
    "GB": [
     "alisson",
     "simon-mignolet"
    ],
    "DG": [
     "andrew-robertson",
     "kostas-tsimikas"
    ],
    "DC": [
     "virgil-van-dijk",
     "joe-gomez",
     "ibrahima-konate"
    ],
    "DD": [
     "trent-alexander-arnold",
     "conor-bradley"
    ],
    "MDF": [
     "fabinho",
     "jordan-henderson",
     "ryan-gravenberch",
     "wataru-endo"
    ],
    "MC": [
     "georginio-wijnaldum",
     "jordan-henderson",
     "alex-oxlade-chamberlain",
     "harvey-elliott",
     "curtis-jones",
     "alexis-mac-allister",
     "dominik-szoboszlai"
    ],
    "AG": [
     "sadio-mane",
     "luis-diaz",
     "diogo-jota",
     "cody-gakpo"
    ],
    "BU": [
     "roberto-firmino",
     "sadio-mane",
     "diogo-jota",
     "luis-diaz"
    ],
    "AD": [
     "harvey-elliott",
     "federico-chiesa"
    ]
   }
  },
  "manchester-city": {
   "club": "Manchester City",
   "clubId": "club-manchester-city",
   "cases": [
    "manchester-city-2020-2021",
    "manchester-city-2022-2023",
    "manchester-city-2023-2024"
   ],
   "parPoste": {
    "GB": [
     "ederson"
    ],
    "DG": [
     "oleksandr-zinchenko",
     "joao-cancelo",
     "nathan-ake",
     "manuel-akanji",
     "josko-gvardiol"
    ],
    "DC": [
     "ruben-dias",
     "john-stones",
     "aymeric-laporte",
     "nathan-ake",
     "manuel-akanji",
     "josko-gvardiol"
    ],
    "DD": [
     "kyle-walker",
     "joao-cancelo",
     "john-stones",
     "rico-lewis"
    ],
    "MDF": [
     "rodri"
    ],
    "MC": [
     "ilkay-gundogan",
     "kevin-de-bruyne",
     "bernardo-silva",
     "mateo-kovacic",
     "phil-foden"
    ],
    "AG": [
     "raheem-sterling",
     "phil-foden",
     "jack-grealish",
     "jeremy-doku"
    ],
    "BU": [
     "gabriel-jesus",
     "ferran-torres",
     "erling-haaland",
     "julian-alvarez"
    ],
    "AD": [
     "bernardo-silva",
     "phil-foden",
     "ferran-torres",
     "oscar-bobb"
    ]
   }
  },
  "paris-saint-germain": {
   "club": "Paris Saint-Germain",
   "clubId": "club-paris-saint-germain",
   "cases": [
    "paris-saint-germain-2021-2022",
    "paris-saint-germain-2022-2023",
    "paris-saint-germain-2024-2025"
   ],
   "parPoste": {
    "GB": [
     "gianluigi-donnarumma"
    ],
    "DG": [
     "nuno-mendes",
     "lucas-hernandez"
    ],
    "DC": [
     "marquinhos",
     "sergio-ramos",
     "thilo-kehrer",
     "el-chadaille-bitshiabu",
     "willian-pacho",
     "lucas-hernandez"
    ],
    "DD": [
     "achraf-hakimi"
    ],
    "MDF": [
     "idrissa-gueye",
     "leandro-paredes",
     "vitinha"
    ],
    "MC": [
     "georginio-wijnaldum",
     "leandro-paredes",
     "xavi-simons",
     "vitinha",
     "fabian-ruiz",
     "renato-sanches",
     "carlos-soler",
     "warren-zaire-emery",
     "joao-neves",
     "senny-mayulu"
    ],
    "AG": [
     "kylian-mbappe",
     "ismael-gharbi",
     "khvicha-kvaratskhelia",
     "bradley-barcola"
    ],
    "BU": [
     "kylian-mbappe",
     "hugo-ekitike",
     "ousmane-dembele",
     "goncalo-ramos"
    ],
    "AD": [
     "lionel-messi",
     "xavi-simons",
     "desire-doue",
     "ousmane-dembele"
    ]
   }
  },
  "inter-milan": {
   "club": "Inter Milan",
   "clubId": "club-inter-milan",
   "cases": [
    "inter-milan-2022-2023",
    "inter-milan-2024-2025"
   ],
   "parPoste": {
    "GB": [
     "andre-onana",
     "yann-sommer"
    ],
    "DG": [
     "federico-dimarco",
     "robin-gosens",
     "carlos-augusto"
    ],
    "DC": [
     "alessandro-bastoni",
     "stefan-de-vrij",
     "matteo-darmian",
     "benjamin-pavard",
     "yann-aurel-bisseck"
    ],
    "DD": [
     "matteo-darmian",
     "denzel-dumfries"
    ],
    "MDF": [
     "hakan-calhanoglu",
     "marcelo-brozovic",
     "kristjan-asllani"
    ],
    "MC": [
     "nicolo-barella",
     "henrikh-mkhitaryan",
     "piotr-zielinski",
     "davide-frattesi"
    ],
    "AG": [
     "federico-dimarco",
     "robin-gosens",
     "carlos-augusto"
    ],
    "BU": [
     "lautaro-martinez",
     "romelu-lukaku",
     "marcus-thuram"
    ],
    "AD": [
     "denzel-dumfries"
    ]
   }
  },
  "ac-milan": {
   "club": "AC Milan",
   "clubId": "club-ac-milan",
   "cases": [
    "ac-milan-2022-2023"
   ],
   "parPoste": {
    "GB": [
     "mike-maignan"
    ],
    "DG": [
     "theo-hernandez"
    ],
    "DC": [
     "fikayo-tomori",
     "pierre-kalulu",
     "malick-thiaw",
     "matteo-gabbia"
    ],
    "DD": [
     "alexis-saelemaekers",
     "alessandro-florenzi",
     "sergino-dest"
    ],
    "MDF": [
     "sandro-tonali"
    ],
    "MC": [
     "sandro-tonali",
     "brahim-diaz",
     "alessandro-florenzi"
    ],
    "AG": [
     "rafael-leao",
     "ante-rebic"
    ],
    "BU": [
     "olivier-giroud"
    ],
    "AD": [
     "brahim-diaz",
     "alexis-saelemaekers"
    ]
   }
  },
  "juventus": {
   "club": "Juventus",
   "clubId": "club-juventus",
   "cases": [
    "juventus-2021-2022"
   ],
   "parPoste": {
    "GB": [
     "wojciech-szczesny",
     "mattia-perin"
    ],
    "DG": [
     "alex-sandro"
    ],
    "DC": [
     "matthijs-de-ligt",
     "daniele-rugani"
    ],
    "DD": [],
    "MDF": [
     "manuel-locatelli",
     "denis-zakaria"
    ],
    "MC": [
     "adrien-rabiot",
     "weston-mckennie",
     "arthur-melo",
     "fabio-miretti"
    ],
    "AG": [
     "federico-chiesa"
    ],
    "BU": [
     "dusan-vlahovic",
     "alvaro-morata",
     "paulo-dybala"
    ],
    "AD": [
     "federico-chiesa",
     "federico-bernardeschi",
     "dejan-kulusevski"
    ]
   }
  },
  "chelsea": {
   "club": "Chelsea",
   "clubId": "club-chelsea",
   "cases": [
    "chelsea-2020-2021"
   ],
   "parPoste": {
    "GB": [
     "kepa"
    ],
    "DG": [
     "ben-chilwell",
     "emerson-palmieri"
    ],
    "DC": [
     "antonio-rudiger",
     "thiago-silva",
     "andreas-christensen",
     "cesar-azpilicueta"
    ],
    "DD": [
     "reece-james",
     "cesar-azpilicueta"
    ],
    "MDF": [
     "n-golo-kante",
     "billy-gilmour"
    ],
    "MC": [
     "mateo-kovacic",
     "mason-mount"
    ],
    "AG": [
     "timo-werner",
     "christian-pulisic"
    ],
    "BU": [
     "kai-havertz",
     "tammy-abraham",
     "olivier-giroud"
    ],
    "AD": [
     "christian-pulisic",
     "mason-mount"
    ]
   }
  },
  "manchester-united": {
   "club": "Manchester United",
   "clubId": "club-manchester-united",
   "cases": [
    "manchester-united-2021-2022"
   ],
   "parPoste": {
    "GB": [
     "david-de-gea"
    ],
    "DG": [
     "luke-shaw"
    ],
    "DC": [
     "harry-maguire",
     "victor-lindelof"
    ],
    "DD": [
     "aaron-wan-bissaka",
     "diogo-dalot"
    ],
    "MDF": [
     "fred",
     "scott-mctominay"
    ],
    "MC": [
     "bruno-fernandes",
     "paul-pogba",
     "scott-mctominay"
    ],
    "AG": [
     "marcus-rashford",
     "jadon-sancho"
    ],
    "BU": [
     "cristiano-ronaldo",
     "anthony-martial"
    ],
    "AD": [
     "jadon-sancho",
     "mason-greenwood",
     "anthony-elanga"
    ]
   }
  },
  "arsenal": {
   "club": "Arsenal",
   "clubId": "club-arsenal",
   "cases": [
    "arsenal-2023-2024",
    "arsenal-2024-2025"
   ],
   "parPoste": {
    "GB": [
     "david-raya"
    ],
    "DG": [
     "oleksandr-zinchenko",
     "takehiro-tomiyasu",
     "jakub-kiwior",
     "myles-lewis-skelly",
     "riccardo-calafiori",
     "kieran-tierney"
    ],
    "DC": [
     "william-saliba",
     "gabriel",
     "jakub-kiwior"
    ],
    "DD": [
     "benjamin-white",
     "takehiro-tomiyasu",
     "jurrien-timber"
    ],
    "MDF": [
     "declan-rice"
    ],
    "MC": [
     "martin-degaard",
     "kai-havertz",
     "fabio-vieira",
     "mikel-merino"
    ],
    "AG": [
     "gabriel-martinelli",
     "leandro-trossard",
     "raheem-sterling"
    ],
    "BU": [
     "kai-havertz",
     "gabriel-jesus",
     "mikel-merino"
    ],
    "AD": [
     "bukayo-saka",
     "reiss-nelson",
     "ethan-nwaneri",
     "raheem-sterling"
    ]
   }
  },
  "atletico-madrid": {
   "club": "Atlético Madrid",
   "clubId": "club-atletico-madrid",
   "cases": [
    "atletico-madrid-2021-2022"
   ],
   "parPoste": {
    "GB": [
     "jan-oblak"
    ],
    "DG": [
     "mario-hermoso",
     "yannick-carrasco"
    ],
    "DC": [
     "stefan-savic",
     "jose-maria-gimenez",
     "mario-hermoso"
    ],
    "DD": [
     "marcos-llorente"
    ],
    "MDF": [
     "geoffrey-kondogbia"
    ],
    "MC": [
     "koke",
     "rodrigo-de-paul",
     "thomas-lemar"
    ],
    "AG": [
     "yannick-carrasco"
    ],
    "BU": [
     "luis-suarez",
     "matheus-cunha"
    ],
    "AD": [
     "marcos-llorente",
     "thomas-lemar"
    ]
   }
  },
  "borussia-dortmund": {
   "club": "Borussia Dortmund",
   "clubId": "club-borussia-dortmund",
   "cases": [
    "borussia-dortmund-2023-2024"
   ],
   "parPoste": {
    "GB": [
     "gregor-kobel",
     "alexander-meyer"
    ],
    "DG": [
     "ian-maatsen",
     "ramy-bensebaini",
     "julian-ryerson"
    ],
    "DC": [
     "nico-schlotterbeck",
     "emre-can",
     "ramy-bensebaini"
    ],
    "DD": [
     "julian-ryerson"
    ],
    "MDF": [
     "emre-can",
     "salih-ozcan"
    ],
    "MC": [
     "marcel-sabitzer",
     "julian-brandt",
     "felix-nmecha"
    ],
    "AG": [
     "jadon-sancho"
    ],
    "BU": [
     "donyell-malen",
     "karim-adeyemi"
    ],
    "AD": [
     "karim-adeyemi",
     "julien-duranville"
    ]
   }
  },
  "ssc-napoli": {
   "club": "SSC Napoli",
   "clubId": "club-ssc-napoli",
   "cases": [
    "ssc-napoli-2022-2023"
   ],
   "parPoste": {
    "GB": [
     "alex-meret"
    ],
    "DG": [
     "mathias-olivera"
    ],
    "DC": [
     "kim-min-jae",
     "amir-rrahmani"
    ],
    "DD": [
     "giovanni-di-lorenzo"
    ],
    "MDF": [
     "stanislav-lobotka"
    ],
    "MC": [
     "piotr-zielinski",
     "eljif-elmas",
     "gianluca-gaetano"
    ],
    "AG": [
     "khvicha-kvaratskhelia",
     "hirving-lozano"
    ],
    "BU": [
     "victor-osimhen",
     "giacomo-raspadori"
    ],
    "AD": [
     "matteo-politano",
     "hirving-lozano"
    ]
   }
  },
  "tottenham-hotspur": {
   "club": "Tottenham Hotspur",
   "clubId": "club-tottenham-hotspur",
   "cases": [
    "tottenham-hotspur-2022-2023"
   ],
   "parPoste": {
    "GB": [
     "brandon-austin"
    ],
    "DG": [
     "ivan-perisic",
     "ryan-sessegnon"
    ],
    "DC": [
     "cristian-romero",
     "ben-davies",
     "davinson-sanchez"
    ],
    "DD": [
     "pedro-porro",
     "djed-spence"
    ],
    "MDF": [
     "pierre-emile-h-jbjerg",
     "rodrigo-bentancur"
    ],
    "MC": [
     "rodrigo-bentancur",
     "pape-matar-sarr"
    ],
    "AG": [
     "heung-min-son"
    ],
    "BU": [
     "harry-kane",
     "richarlison"
    ],
    "AD": [
     "dejan-kulusevski",
     "ivan-perisic"
    ]
   }
  },
  "ajax-amsterdam": {
   "club": "Ajax Amsterdam",
   "clubId": "club-ajax-amsterdam",
   "cases": [
    "ajax-amsterdam-2018-2019"
   ],
   "parPoste": {
    "GB": [
     "andre-onana"
    ],
    "DG": [
     "daley-blind"
    ],
    "DC": [
     "matthijs-de-ligt",
     "daley-blind"
    ],
    "DD": [
     "noussair-mazraoui"
    ],
    "MDF": [
     "frenkie-de-jong"
    ],
    "MC": [
     "frenkie-de-jong",
     "ryan-gravenberch"
    ],
    "AG": [
     "dusan-tadic",
     "david-neres"
    ],
    "BU": [
     "dusan-tadic",
     "kasper-dolberg"
    ],
    "AD": [
     "david-neres",
     "vaclav-cerny"
    ]
   }
  },
  "as-monaco": {
   "club": "AS Monaco",
   "clubId": "club-as-monaco",
   "cases": [
    "as-monaco-2024-2025"
   ],
   "parPoste": {
    "GB": [
     "philipp-kohn"
    ],
    "DG": [
     "caio-henrique"
    ],
    "DC": [
     "thilo-kehrer",
     "mohammed-salisu",
     "christian-mawissa",
     "wilfried-singo"
    ],
    "DD": [
     "vanderson",
     "wilfried-singo",
     "jordan-teze"
    ],
    "MDF": [
     "denis-zakaria",
     "lamine-camara"
    ],
    "MC": [
     "alexandr-golovin",
     "maghnes-akliouche",
     "eliesse-ben-seghir"
    ],
    "AG": [
     "takumi-minamino",
     "eliesse-ben-seghir"
    ],
    "BU": [
     "folarin-balogun",
     "mika-biereth"
    ],
    "AD": [
     "maghnes-akliouche"
    ]
   }
  },
  "bayer-leverkusen": {
   "club": "Bayer Leverkusen",
   "clubId": "club-bayer-leverkusen",
   "cases": [
    "bayer-leverkusen-2024-2025"
   ],
   "parPoste": {
    "GB": [
     "lukas-hradecky"
    ],
    "DG": [
     "grimaldo",
     "piero-hincapie"
    ],
    "DC": [
     "edmond-tapsoba",
     "jonathan-tah",
     "piero-hincapie"
    ],
    "DD": [
     "jeremie-frimpong"
    ],
    "MDF": [
     "granit-xhaka",
     "robert-andrich"
    ],
    "MC": [
     "exequiel-palacios",
     "florian-wirtz",
     "aleix-garcia"
    ],
    "AG": [
     "martin-terrier",
     "florian-wirtz"
    ],
    "BU": [
     "victor-boniface",
     "patrik-schick"
    ],
    "AD": [
     "nathan-tella",
     "jeremie-frimpong",
     "jonas-hofmann"
    ]
   }
  },
  "rb-leipzig": {
   "club": "RB Leipzig",
   "clubId": "club-rb-leipzig",
   "cases": [
    "rb-leipzig-2019-2020"
   ],
   "parPoste": {
    "GB": [
     "peter-gulacsi"
    ],
    "DG": [],
    "DC": [
     "dayot-upamecano",
     "willi-orban",
     "lukas-klostermann",
     "ibrahima-konate"
    ],
    "DD": [
     "lukas-klostermann",
     "konrad-laimer"
    ],
    "MDF": [
     "konrad-laimer",
     "ethan-ampadu"
    ],
    "MC": [
     "marcel-sabitzer",
     "emil-forsberg",
     "dani-olmo"
    ],
    "AG": [
     "emil-forsberg",
     "ademola-lookman"
    ],
    "BU": [
     "timo-werner",
     "patrik-schick",
     "matheus-cunha"
    ],
    "AD": [
     "christopher-nkunku",
     "dani-olmo"
    ]
   }
  },
  "atalanta-bergame": {
   "club": "Atalanta Bergame",
   "clubId": "club-atalanta-bergame",
   "cases": [
    "atalanta-bergame-2024-2025"
   ],
   "parPoste": {
    "GB": [
     "marco-carnesecchi"
    ],
    "DG": [
     "matteo-ruggeri",
     "davide-zappacosta"
    ],
    "DC": [
     "sead-kolasinac",
     "isak-hien",
     "giorgio-scalvini",
     "odilon-kossounou"
    ],
    "DD": [
     "raoul-bellanova",
     "davide-zappacosta"
    ],
    "MDF": [
     "marten-de-roon",
     "ederson"
    ],
    "MC": [
     "ederson",
     "mario-pasalic",
     "lazar-samardzic"
    ],
    "AG": [
     "ademola-lookman"
    ],
    "BU": [
     "mateo-retegui"
    ],
    "AD": [
     "charles-de-ketelaere",
     "raoul-bellanova"
    ]
   }
  },
  "aston-villa": {
   "club": "Aston Villa",
   "clubId": "club-aston-villa",
   "cases": [
    "aston-villa-2024-2025"
   ],
   "parPoste": {
    "GB": [
     "emiliano-martinez"
    ],
    "DG": [
     "lucas-digne",
     "ian-maatsen"
    ],
    "DC": [
     "pau-torres",
     "ezri-konsa",
     "tyrone-mings",
     "axel-disasi"
    ],
    "DD": [
     "matty-cash",
     "axel-disasi"
    ],
    "MDF": [
     "boubacar-kamara",
     "amadou-onana"
    ],
    "MC": [
     "youri-tielemans",
     "john-mcginn",
     "ross-barkley"
    ],
    "AG": [
     "morgan-rogers",
     "marcus-rashford",
     "jacob-ramsey"
    ],
    "BU": [
     "ollie-watkins",
     "marcus-rashford",
     "donyell-malen"
    ],
    "AD": [
     "leon-bailey",
     "marco-asensio",
     "john-mcginn"
    ]
   }
  },
  "newcastle-united": {
   "club": "Newcastle United",
   "clubId": "club-newcastle-united",
   "cases": [
    "newcastle-united-2023-2024"
   ],
   "parPoste": {
    "GB": [
     "nick-pope"
    ],
    "DG": [
     "dan-burn",
     "tino-livramento"
    ],
    "DC": [
     "sven-botman",
     "fabian-schar",
     "dan-burn"
    ],
    "DD": [
     "tino-livramento"
    ],
    "MDF": [
     "bruno-guimaraes",
     "sandro-tonali"
    ],
    "MC": [
     "joelinton",
     "joe-willock",
     "elliot-anderson"
    ],
    "AG": [
     "anthony-gordon",
     "harvey-barnes",
     "joelinton"
    ],
    "BU": [
     "alexander-isak"
    ],
    "AD": [
     "jacob-murphy",
     "anthony-gordon"
    ]
   }
  },
  "club-brugge": {
   "club": "Club Brugge",
   "clubId": "club-club-brugge",
   "cases": [
    "club-brugge-2024-2025"
   ],
   "parPoste": {
    "GB": [
     "simon-mignolet",
     "nordin-jackers"
    ],
    "DG": [
     "joaquin-seys"
    ],
    "DC": [
     "joel-ordonez",
     "brandon-mechele",
     "jorne-spileers"
    ],
    "DD": [
     "kyriani-sabbe",
     "joaquin-seys"
    ],
    "MDF": [
     "hugo-vetlesen",
     "lynnt-audoor"
    ],
    "MC": [
     "hans-vanaken",
     "hugo-vetlesen"
    ],
    "AG": [
     "christos-tzolis"
    ],
    "BU": [
     "gustaf-nilsson",
     "romeo-vermant"
    ],
    "AD": [
     "andreas-skov-olsen",
     "christos-tzolis"
    ]
   }
  },
  "feyenoord-rotterdam": {
   "club": "Feyenoord Rotterdam",
   "clubId": "club-feyenoord-rotterdam",
   "cases": [
    "feyenoord-rotterdam-2023-2024"
   ],
   "parPoste": {
    "GB": [],
    "DG": [
     "david-hancko",
     "lutsharel-geertruida"
    ],
    "DC": [
     "david-hancko",
     "neraysho-kasanwirjo"
    ],
    "DD": [
     "lutsharel-geertruida",
     "bart-nieuwkoop"
    ],
    "MDF": [
     "quinten-timber"
    ],
    "MC": [
     "quinten-timber",
     "gjivai-zechiel"
    ],
    "AG": [
     "igor-paixao",
     "leo-sauer"
    ],
    "BU": [
     "santiago-gimenez",
     "ayase-ueda"
    ],
    "AD": [
     "yankuba-minteh",
     "luka-ivanusec"
    ]
   }
  }
 }
};

'use strict';
/* eMovie — texte joueur court.
   Les métadonnées de provenance restent dans les packs et les fiches
   internes. Ce module ne sert qu'à afficher une question simple. */
(function (global) {
  var TECHNIQUE = /\b(?:wikidata|kitsu|snapshot|p[ée]rim[èe]tre|licence|fair[ _-]?use|cc0|cc[ -]by(?:-sa)?|source|sources|sourc[ée]e?s?|selon)\b/i;

  function articlePays(pays) {
    pays = String(pays || '').trim();
    if (!pays) return 'sa sélection';
    if (/^(?:Équateur|Iran|Irak|Uruguay|Ouzbékistan)$/i.test(pays)) return 'l’' + pays;
    if (/^(?:États-Unis|Pays-Bas|Philippines|Émirats arabes unis)$/i.test(pays)) return 'les ' + pays;
    if (/e$/i.test(pays) && !/^(?:Mexique|Mozambique|Zimbabwe)$/i.test(pays)) return 'la ' + pays;
    return 'le ' + pays;
  }

  function reformuler(s) {
    var m;
    m = s.match(/^Combien de matchs (.+?) a-t-il joués en équipe nationale senior \(équipe (?:d['’]|de |du |des )(.+?) de football\)(?:,.*)? \?$/i);
    if (m) return 'Combien de sélections ' + m[1] + ' compte-t-il avec ' + articlePays(m[2]) + ' ?';
    m = s.match(/^Combien de buts (.+?) a-t-il marqués en championnat avec ses clubs seniors et en sélection(?:,.*)? \?$/i);
    if (m) return 'Combien de buts ' + m[1] + ' a-t-il marqués en championnat et en sélection ?';
    m = s.match(/^Combien de titres de champion compte (.+?) dans le palmarès vérifié eMovie.* \?$/i);
    if (m) return 'Combien de titres de champion compte ' + m[1] + ' ?';
    m = s.match(/^(.+?) : (\d+) \(sélections en équipe nationale senior.*\)\. (.+?) en compte-t-il plus ou moins \?$/i);
    if (m) return m[1] + ' compte ' + m[2] + ' sélections. ' + m[3] + ' en compte-t-il plus ou moins ?';
    m = s.match(/^(.+?) : (\d+) \(buts en championnat avec ses clubs seniors \+ buts en sélection.*\)\. (.+?) en compte-t-il plus ou moins \?$/i);
    if (m) return m[1] + ' compte ' + m[2] + ' buts en championnat et en sélection. ' + m[3] + ' en compte-t-il plus ou moins ?';
    return s;
  }

  function nettoyer(texte) {
    if (texte == null) return texte;
    var s = reformuler(String(texte).replace(/\s+/g, ' ').trim());

    /* Retire les parenthèses de provenance, sans toucher aux indices utiles. */
    s = s.replace(/\s*\(([^()]*)\)/g, function (tout, dedans) {
      if (TECHNIQUE.test(dedans) ||
          /\b(?:lot vérifié|base eMovie|bibliothèque|casting principal|médiane|maximal déclaré|déclarés?|attestée?|vérifiée?s?|librement|P\d+|liste non exhaustive|biais de complétude|photo réelle|estampe\/photo|pas une capture|valeur de jeu étiquetée|échelle log|utilisateurs Kitsu|post-|fin 20\d\d|20\d\d-\d\d-\d\d)\b/i.test(dedans))
        return '';
      return tout;
    });

    s = s
      .replace(/(?:^|\s)(?:Périmètre|Source|Licence)\s*:[^.]*\./gi, ' ')
      .replace(/\s*\(P\d+(?:\/P\d+)*\)/g, '')
      .replace(/\bQ\d{3,}\b/g, 'un joueur')
      .replace(/\s*\([^)]*\bP\d+[^)]*\)/g, '')
      .replace(/\s+Notes\/P\d+[^.]*\./gi, '')
      .replace(/\/P\d+\b/g, '')
      .replace(/\s+\bP\d+\b/g, '')
      .replace(/,?\s*snapshot\s+20\d\d-\d\d-\d\d\b/gi, '')
      .replace(/,?\s*20\d\d-\d\d-\d\d\b/g, '')
      .replace(/\blistée?s? sur\b/gi, '')
      .replace(/\bliste non exhaustive\b/gi, '')
      .replace(/\bbiais de complétude assumé\b/gi, '')
      .replace(/\bFaux dans le lot(?: Wikidata)? vérifié\s*:\s*/gi, 'Faux : ')
      .replace(/\bVrai dans le lot(?: Wikidata)? vérifié\s*:\s*/gi, 'Vrai : ')
      .replace(/\s*\(P\d+\)/g, '')
      .replace(/\baucune relation P\d+ entre/gi, 'ils ne sont pas ennemis :')
      .replace(/\s+au snapshot\b/gi, '')
      .replace(/\s*\(lot vérifié\)/gi, '')
      .replace(/\s+dans le lot vérifié\b/gi, '')
      .replace(/\s+du lot vérifié\b/gi, '')
      .replace(/\b(?:vérifiée?s?|déclarée?s?|attestée?s?)(?![A-Za-zÀ-ÿ])/gi, '')
      .replace(/,?\s*(?:selon|d['’]après)\s+(?:Wikidata|Kitsu|la base eMovie|le lot vérifié|les données vérifiées)[^?.!)]*(?=[?.!)]|$)/gi, '')
      .replace(/\s+au\s+20\d\d-\d\d-\d\d\b/gi, '')
      .replace(/\s*\(snapshot[^)]*\)/gi, '')
      .replace(/\bâge au snapshot(?:\s+20\d\d\/\d\d)?\b/gi, 'âge')
      .replace(/\bâges au snapshot\b/gi, 'âges')
      .replace(/\bclassement des âges au snapshot\b/gi, 'classement des âges')
      .replace(/\bdu plus âgé au plus jeune \(âge au snapshot[^)]*\)/gi, 'du plus âgé au plus jeune')
      .replace(/\bblind ranking,?\s*snapshot\s*20\d\d(?:-\d\d-\d\d)?\b/gi, 'classement aveugle')
      .replace(/\bblind ranking\b/gi, 'classement aveugle')
      .replace(/\bvaleur vérifiable annoncée\b/gi, 'valeur annoncée')
      .replace(/\b(?:palmarès|valeur|liste|ordre|paires|réponses valides|liens?|titres?|données?|base|lot|pack|fiche|question|nombre|classement|top)\s+vérifiée?s?\b/gi, function (x) {
        return x.replace(/\s+vérifiée?s?$/i, '');
      })
      .replace(/\b(?:vérifiée?s?|déclarée?s?|attestée?s?)(?![A-Za-zÀ-ÿ])/gi, '')
      .replace(/\bde la base eMovie\b/gi, '')
      .replace(/\bdans la base eMovie\b/gi, '')
      .replace(/\bde la bibliothèque(?: des légendes| football)?\b/gi, '')
      .replace(/\bdans la bibliothèque(?: des légendes| football)?\b/gi, '')
      .replace(/\bde la bibliothèque\b/gi, '')
      .replace(/\bdu lot vérifié\b/gi, '')
      .replace(/\bdans le lot vérifié\b/gi, '')
      .replace(/\bdu lot\b/gi, '')
      .replace(/\bdans le lot\b/gi, '')
      .replace(/\bde l['’]anime du lot\b/gi, 'de l’anime')
      .replace(/\bun anime du lot\b/gi, 'un anime')
      .replace(/\bpersonnage du lot\b/gi, 'personnage')
      .replace(/\bfilms? du lot\b/gi, function (x) { return x.replace(/\s+du lot$/i, ''); })
      .replace(/\bséries? du lot\b/gi, function (x) { return x.replace(/\s+du lot$/i, ''); })
      .replace(/\bœuvres? du lot\b/gi, function (x) { return x.replace(/\s+du lot$/i, ''); })
      .replace(/\bavec X au casting principal\b/gi, 'avec X')
      .replace(/\bau casting principal\b/gi, '')
      .replace(/\bcasting principal\b/gi, 'casting')
      .replace(/\bennemis déclarés\b/gi, 'ennemis')
      .replace(/\brival\/ennemi déclaré\b/gi, 'rival ou ennemi')
      .replace(/\butilisateurs déclarés\b/gi, 'utilisateurs')
      .replace(/\bchaîne d['’]évolution attestée\b/gi, 'chaîne d’évolution')
      .replace(/\baffiche librement licenciée\b/gi, 'affiche')
      .replace(/\bphoto de scène librement licenciée\b/gi, 'photo de scène')
      .replace(/\bimage libre\b/gi, 'image')
      .replace(/\bphoto libre\b/gi, 'photo')
      .replace(/\bréplique courte \([^)]*citation[^)]*\)/gi, 'réplique')
      .replace(/\bcitation sourcée\b/gi, 'réplique')
      .replace(/\bidentifier la source\b/gi, 'identifier l’origine')
      .replace(/\bsource audio\b/gi, 'extrait audio')
      .replace(/\bde la source\b/gi, 'de l’origine')
      .replace(/\bselon l['’]univers\b/gi, 'de l’univers choisi')
      .replace(/\bselon sa force de jeu\b/gi, 'avec sa force de jeu')
      .replace(/\bselon le mode\b/gi, 'du mode choisi')
      .replace(/\bselon la valeur\b/gi, 'avec la valeur')
      .replace(/\bselon l['’]année\b/gi, 'par année')
      .replace(/\bselon\b/gi, 'avec')
      .replace(/\bWikidata\b/gi, '')
      .replace(/\bKitsu(?: API)?\b/gi, '')
      .replace(/\bsnapshot\b/gi, '')
      .replace(/\bpérimètre\b/gi, '')
      .replace(/\blicence\b/gi, '')
      .replace(/\bFAIR_USE_REVIEW\b/gi, '')
      .replace(/\bCC0\b/gi, '')
      .replace(/\bCC BY(?:-SA)?\b/gi, '')
      .replace(/\bsources?\b/gi, 'origine')
      .replace(/\s+([.!,;])/g, '$1')
      .replace(/\(\s*\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+\./g, '.')
      .replace(/\.\./g, '.')
      .trim();

    /* Phrases de provenance entières dans les explications. */
    s = s.replace(/(?:^|\s)(?:Périmètre|Source|Licence)[^.]*\./gi, ' ').replace(/\s{2,}/g, ' ').trim();
    return s;
  }

  function nettoyerObjet(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    ['question', 'explication', 'description', 'descriptionCourte', 'descriptionDetaillee',
     'regle', 'regles', 'tutoriel', 'meta', 'raison', 'aide'].forEach(function (cle) {
      if (typeof obj[cle] === 'string') obj[cle] = nettoyer(obj[cle]);
    });
    if (Array.isArray(obj.indices)) obj.indices = obj.indices.map(nettoyer);
    if (Array.isArray(obj.indicesChoix)) obj.indicesChoix = obj.indicesChoix.map(nettoyer);
    if (Array.isArray(obj.choix)) obj.choix = obj.choix.map(function (c) {
      return typeof c === 'string' ? nettoyer(c) : c;
    });
    return obj;
  }

  var api = { nettoyer: nettoyer, nettoyerObjet: nettoyerObjet, TECHNIQUE: TECHNIQUE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.EMOVIE_TEXTE_JOUEUR = api;
})(typeof window !== 'undefined' ? window : globalThis);

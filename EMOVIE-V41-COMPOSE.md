# eMovie v41-v42 — Compose ton Five / Compose ton Trio

Date : 2026-12-23. Cache : `qiduel-v43` (v41 Compose, v42 surenchère, v43 trois univers).

## Où cliquer
Accueil → 🎉 Mode Soirée → univers au choix (⚽ Le stade, ★ L’arène shōnen, 🎬 La salle obscure) → **Compose ton Trio** puis **Compose ton Five**, les deux premiers jeux de chaque liste → réglages → ▶ Jouer.

Les anciennes entrées « Trio aux enchères » et « Compose ton 5 » sont remplacées, sans doublon. Les deux jeux sont football, locaux, 1 ou 2 joueurs sur le même téléphone. Aucun faux salon en ligne : l'ancien moteur serveur ne correspond pas à ces règles, donc pas d'online simulé.

## Réglages avant partie
- Joueurs : 1 ou 2.
- Modes : À l'aveugle (3 profils cachés par slot, indices sans nom ni club), Duel draft croisé (pool commun, ordre serpent), Budget-Cap (460 points de jeu en Five, 280 en Trio), Thème-Prime (même championnat, même nationalité, jeunesse ≤23 ans, expérience ≥30 ans/légendes), Joker imposé (un joueur différent imposé par composition).
- Critères de victoire : cohérence tactique, niveau brut, vote public (2 joueurs), duel direct slot par slot (2 joueurs).
- Contraintes : championnat de la base ou tous, actifs/légendes/mixte, socle défensif (défenseur en Five, défensif/milieu en Trio), sans doublon de club. Doublon de joueur toujours interdit dans la partie.
- Validation en direct : choix refusés avec raison affichée (déjà pris, doublon de club, socle, budget qui empêcherait de finir).

## Déroulé
Alternance un slot chacun (serpent en draft). Choix au toucher : profils cachés en aveugle, recherche/autocomplete + suggestions dans les autres modes. Récap des compositions en permanence. Fin : grille 3 critères /10 (cohérence tactique, niveau brut, thème/budget/joker/diversité selon mode), verdict au critère choisi, égalité départagée à la note totale puis annoncée si parfaite. Revanche mêmes réglages.

## Guide et exemples intégrés
Bouton « 📖 Règles exactes et exemples » dans les réglages et l'écran final : pool, ordre des tours, doublons, époques, budget/joker/thème, fin et départage. Exemples réels de la base : synergie collective (noyau Arsenal : Saliba, Rice, Ødegaard, Saka, Martinelli — faille : même club, pas d'avant-centre pur) vs empilement de stars (Van Dijk, Bellingham, Yamal, Mbappé, Haaland — faille : coexistence des finisseurs, budget). Forces/coûts = valeurs de jeu eMovie étiquetées, aucune stat inventée.

## Tests
- `tests-compose.mjs` : 636 assertions, 60 parties complètes (2 tailles × 5 modes × 4 critères × 1-2 joueurs, vote/duel solo refusés proprement), contraintes ligue/époque/thèmes, aveugle sans nom, serpent, exemples.
- Parcours UI simulé de bout en bout : Five draft/duel 10 choix, Trio 6 choix, aveugle solo 5 choix, jusqu'à grille et revanche.
- Suites locales existantes toutes vertes (hors online). `tests-soiree.mjs` adapté : 489 assertions, Compose locaux.
- Rendu tactile/fluidité Galaxy A15 non mesurés.

## Surenchère v42
À 2 joueurs en Duel draft croisé (budget 560 Five / 340 Trio) et Budget-Cap, si l'option est activée dans les réglages : chaque joueur choisi est contesté. L'autre surenchérit par paliers +10/+25 ou passe et laisse. Le gagnant paie le prix final et prend le joueur ; le perdant choisit un autre joueur sur le même slot. Aucun doublon, budget jamais négatif, surenchère qui empêcherait de finir refusée avec raison. Solo et autres modes : pas de surenchère simulée. Tests : 636 assertions Compose.

## Trois univers v43
Compose ton Trio et Compose ton Five sont les deux premiers formats affichés dans Football, Anime et Cinéma, sans doublon. Même moteur et surenchère partout. Anime : 134 personnages de la base vérifiée (œuvre, rôle, genre), socle = secondaire/antagoniste/soutien, thèmes même œuvre/même genre/héros/soutien. Cinéma : 57 acteurs/actrices de la base (poste de braquage de jeu, nationalité, naissance quand connue), socle = spécialiste/pilote/négociateur, thèmes nationalité/poste/expérience/nouvelle génération. Époque actifs/légendes réservée au football. Tests : 688 assertions Compose, parcours UI des trois univers.

# eMovie — MVP Soirée pass-and-play + duels online

## Écrans
Accueil → **Mode Soirée** → univers strictement séparé (Le stade / L’arène shōnen / La salle obscure) → format prioritaire → lobby (mode local/online, joueurs, manches courtes) → boucle (passage secret, prompt, révélation, classement intermédiaire) → score final → revanche immédiate ou autre format.

## Formats prioritaires implémentés en local
Zone Foot : trio aux enchères 250 M€ de jeu avec indices palmarès européen, XI à l’aveugle valeurs cachées, compose ton 5 indices stats, five silhouettes 500 M€, meilleur five des dates.
Canal Supporters : five mystère choisi par l’autre, draft aveugle 20 € slots 1–5, bracket débat avec vote et classement du groupe.
Rayzo : pourcentage de ressemblance sur tags vérifiés, enchères de puissance anime budget 20, 4 slots, force de jeu étiquetée non canonique.
Nrico : plus proche pari à risque en points (titres/capacités vérifiés, buts en sélection absents donc non inventés), équipe valeur des clubs, compose avec la lettre.
Plus : sans entendre, connexions chrono, 1v1 tirs aux buts, imposteur dessin, classement aveugle 7, mercato reconstruction, ne dis pas la même chose.

Aucun nom, logo, vidéo, image ou son de chaîne copié. Valeurs M€/€/force = valeurs de jeu.

## Schéma JSON commun
`SCHEMA_DECK` dans `app/soiree.js` : deck {id, univers, source, licence, verifieLe, entites[], questions[]}, manche {format, univers, prompts[]}. Chaque prompt porte `scoring.type = objectif | vote | debat`. Objectif = réponse vérifiable. Vote/débat = subjectif, affiché comme vote du groupe, jamais comme fait.

## Anti-triche
Local : écran de passage, secret par joueur, mauvais tour refusé, budget/mise/sélection validés, révélation après tous les prompts.
Online : salons Supabase existants, RPC `emovie_soiree_*` dans `supabase/soiree.sql`, serveur autorité, tour vérifié, réponses secrètes hors état public, idempotence. Avant application SQL et preuve API, aucun faux salon soirée.

## Droits et packs
Football : base Dawells, usage fan non commercial. Anime : Kitsu, FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial interdit. Cinéma : Wikidata CC0, images Commons libres vérifiées. Packs communauté futurs : neutres par défaut, source et licence obligatoires, modération avant publication, retrait sur demande, aucun pack monétisé sans droits commerciaux prouvés.

## Plan technique MVP
PWA mobile web existante GitHub Pages, module `soiree.js` chargé à la demande, données anime/cinéma à la demande, persistance locale joueurs/historique, Supabase Auth anonyme + Postgres RPC + polling salon, RLS fermée. Pas d’APK, pas de nouveau catalogue : formats soirée mappés aux codes catalogue 300 existants.

## Rétention : critique et réponses intégrées
Un format de short vit du rythme humain : montage, réactions, débat, revanche. Sans cela, mobile devient répétitif. Réponses : manches 2–5 minutes, passage du téléphone comme rituel, débat chronométré avant vote, révélation collective, classement intermédiaire, revanche en un toucher, formats prioritaires avant catalogue complet, pause conseillée, aucune boucle infinie ni récompense addictive, progression par soirée plutôt que grind.

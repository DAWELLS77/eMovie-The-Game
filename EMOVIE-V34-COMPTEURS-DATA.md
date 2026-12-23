# eMovie v34 — compteurs dynamiques + lot données masquées

Date : 2026-12-23.

## Compteurs accueil
- Anciens compteurs codés en dur (63/12/15) supprimés.
- Registre léger `app/compteurs-catalogue.js`, généré par
  `generer-compteurs.mjs` depuis le catalogue réel, chargé à l’accueil
  sans le catalogue lourd. Pastilles premium 📱 Local · 🌐 En ligne.
- Après le lot v34 : Football 90 local / 82 en ligne,
  Anime 45 / 36, Cinéma 74 / 50.

## Lot données (sans sons)
30 variantes démasquées en local, 716 questions dérivées des entités
déjà vérifiées (Kitsu FAIR_USE_REVIEW interne ; Wikidata CC0 +
Commons libres vérifiées), aucune donnée inventée, aucun son :
- Anime : A065 petit bac, A066 pixelisé, A067 yeux zoomés,
  A068 silhouette, A076/A077 code emojis.
- Cinéma : C031–C034 frises, C036–C038 parcours/rôles,
  C040 partenaires, C041/C042/C044 morpions, C062 alphabet séries,
  C065 petit bac, C066 pixelisé, C068 silhouette,
  C076/C077/C079/C080 emojis/titre original, C096–C100 rôles secrets.
- Transformations image non destructives : pixelisé, yeux zoomés,
  silhouette noire, dévoilement progressif.
- Packs allégés (métadonnées répétées retirées, provenance complète
  dans les manifests source) : anime 1,16 Mo, cinéma 1,62 Mo.

## Totaux
209 locales (90F + 45A + 74C), 168 online prouvées,
20 branchement (banque prête, SQL en attente), 91 masquées.
Banque serveur régénérée : 4 967 questions
(1 902 F + 1 463 A + 1 602 C), whitelist élargie aux 20 variantes.
M14/M20 restent locaux seulement ; M15 sons toujours masqués
sans droits audio.

## À faire côté parent
Appliquer `supabase/moteurs.sql` dans Supabase, tester en réel
A065/C031/C076 (représentatives), puis passer les 20 branchement
en online prouvé et régénérer les compteurs.

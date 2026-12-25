-- eMovie Duel online — Zéro partie 07/7 (5 questions : cinema)
-- Généré par generer-duel-seeds.mjs via app/compose.js questionsZero.
-- Appliquer après supabase/duel.sql, dans l’ordre numérique.
-- Upsert idempotent, ne supprime rien.

insert into public.emovie_zero_questions
  (univers, id, question, valeur, unite, explication) values
  ('cinema', 'zero-cinema-91', 'Quel est le budget de production de Shrek ? Tape ton estimation en millions de dollars.', 60, 'millions de dollars', 'Shrek : 60 millions $ (budget de production).'),
  ('cinema', 'zero-cinema-92', 'Quel est le budget de production de Aladdin (1992) ? Tape ton estimation en millions de dollars.', 28, 'millions de dollars', 'Aladdin (1992) : 28 millions $ (budget de production).'),
  ('cinema', 'zero-cinema-93', 'Quel est le budget de production de Gladiator ? Tape ton estimation en millions de dollars.', 103, 'millions de dollars', 'Gladiator : 103 millions $ (budget de production).'),
  ('cinema', 'zero-cinema-94', 'Quel est le budget de production de Logan ? Tape ton estimation en millions de dollars.', 97, 'millions de dollars', 'Logan : 97 millions $ (budget de production).'),
  ('cinema', 'zero-cinema-95', 'Quel est le budget de production de Seul sur Mars ? Tape ton estimation en millions de dollars.', 108, 'millions de dollars', 'Seul sur Mars : 108 millions $ (budget de production).')
on conflict (univers, id) do update set
  question = excluded.question, valeur = excluded.valeur,
  unite = excluded.unite, explication = excluded.explication;

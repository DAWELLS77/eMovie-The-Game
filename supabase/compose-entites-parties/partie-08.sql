-- eMovie Compose online — entités partie 08/8 (11 entités : cinema)
-- Généré par generer-compose-online.mjs depuis les pools app/compose.js
-- (IDs exacts du client). Appliquer après supabase/compose.sql, dans
-- l’ordre numérique. Upsert idempotent, ne supprime rien.
-- force = valeur de jeu eMovie, pas une note officielle.

insert into public.emovie_compose_entites
  (univers, id, label, poste_label, club, ligne, force, indices) values
  ('cinema', 'cinema-audrey-tautou', 'Audrey Tautou', 'Poste de braquage : spécialiste', 'spécialiste', 'spécialiste', 51, '["spécialiste","France"]'::jsonb),
  ('cinema', 'cinema-matthew-mcconaughey', 'Matthew McConaughey', 'Poste de braquage : négociateur', 'négociateur', 'négociateur', 70, '["négociateur","Cinéma"]'::jsonb),
  ('cinema', 'cinema-brad-pitt', 'Brad Pitt', 'Poste de braquage : bras droit', 'bras droit', 'bras droit', 70, '["bras droit","Cinéma"]'::jsonb),
  ('cinema', 'cinema-jason-momoa', 'Jason Momoa', 'Poste de braquage : bras droit', 'bras droit', 'bras droit', 79, '["bras droit","Cinéma"]'::jsonb),
  ('cinema', 'cinema-amy-adams', 'Amy Adams', 'Poste de braquage : négociateur', 'négociateur', 'négociateur', 74, '["négociateur","Cinéma"]'::jsonb),
  ('cinema', 'cinema-sigourney-weaver', 'Sigourney Weaver', 'Poste de braquage : spécialiste', 'spécialiste', 'spécialiste', 80, '["spécialiste","Cinéma"]'::jsonb),
  ('cinema', 'cinema-mark-hamill', 'Mark Hamill', 'Poste de braquage : pilote', 'pilote', 'pilote', 91, '["pilote","Cinéma"]'::jsonb),
  ('cinema', 'cinema-harrison-ford', 'Harrison Ford', 'Poste de braquage : bras droit', 'bras droit', 'bras droit', 87, '["bras droit","Cinéma"]'::jsonb),
  ('cinema', 'cinema-elijah-wood', 'Elijah Wood', 'Poste de braquage : bras droit', 'bras droit', 'bras droit', 78, '["bras droit","Cinéma"]'::jsonb),
  ('cinema', 'cinema-dwayne-johnson', 'Dwayne Johnson', 'Poste de braquage : cerveau', 'cerveau', 'cerveau', 82, '["cerveau","Canada"]'::jsonb),
  ('cinema', 'cinema-ryan-gosling', 'Ryan Gosling', 'Poste de braquage : bras droit', 'bras droit', 'bras droit', 78, '["bras droit","Canada"]'::jsonb)
on conflict (univers, id) do update set
  label = excluded.label, poste_label = excluded.poste_label,
  club = excluded.club, ligne = excluded.ligne,
  force = excluded.force, indices = excluded.indices;

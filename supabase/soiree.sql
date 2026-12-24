-- eMovie — Soirée online (formats soirée prioritaires), SQL uniquement.
-- À appliquer APRÈS supabase/schema.sql, dans le même projet Supabase eMovie.
-- Idempotent : réapplicable sans perte (create if not exists / or replace /
-- seed en upsert). Ne touche ni aux salons qiduel_* ni à imposteur.sql.
--
-- Autorité serveur : prompts générés ici depuis emovie_soiree_entites
-- (jamais de deck client), scores calculés ici, réponses secrètes jamais
-- exposées par emovie_soiree_etat avant la révélation. Le champ public
-- prompt.secret_pour est filtré par etat : chaque joueur ne voit que sa
-- propre entrée (ex. mot secret de l'imposteur-texte), jamais celle des autres.
-- Univers football / anime / cinema strictement séparés : un prompt ne
-- mélange jamais les univers.
--
-- Formats supportés (kind générique entre parenthèses) :
--   trio-encheres (bid, budget 250, lot de 3), xi-aveugle (assign, 11 slots,
--   football), compose5-stats (select 5, plafond valeur 600),
--   five-500-silhouettes (select 5 masqué, plafond 500),
--   meilleur-five-dates (select 5 plus anciens, anime/cinema),
--   five-mystere-autre (choix, intrus parmi 5), draft20 (assign tour par
--   tour, pool 20, slots 1-5), bracket-debat (vote), pourcentage-ressemblance
--   (nombre 0-100, Jaccard des tags calculé serveur),
--   encheres-puissance20 (bid, budget 20, 4 slots, anime uniquement),
--   plus-titres-risque (choix + mise, football), valeur-clubs (nombre,
--   football), equipe-lettre (texte), connexions (choix par tag commun),
--   tirs-buts (choix gauche/centre/droite), imposteur-texte (texte puis vote),
--   classement-aveugle (assign simultané, ordre secret par force),
--   mercato (select joueurs, plafond 500, football), pas-meme (choix,
--   lequel n'a pas le tag imposé).
-- Formats masqués (demarrer lève une erreur explicite, rien n'est simulé) :
--   audio-off (aucune source audio côté serveur) et les combinaisons
--   format/univers sans données (voir emovie_soiree_config).
-- valeur_jeu / force : estimations de jeu eMovie étiquetées comme telles
-- dans meta.valeur_note, jamais des valeurs marchandes ou notes officielles
-- (sauf force anime = note moyenne Kitsu quand elle existe, meta.note_kitsu).

-- pgcrypto/gen_random_uuid : déjà fournis par schema.sql / Supabase.

-- ---------- Tables ----------
create table if not exists public.emovie_soiree_entites (
  id text primary key,
  univers text not null check (univers in ('football','anime','cinema')),
  type text not null,
  label text not null,
  tags text[] not null default '{}',
  valeur_jeu int not null check (valeur_jeu >= 0),
  force int not null check (force between 0 and 100),
  meta jsonb not null default '{}'::jsonb,
  source text not null,
  licence text not null,
  unique (univers, type, label)
);
create index if not exists emovie_soiree_entites_univers
  on public.emovie_soiree_entites (univers, type);

create table if not exists public.emovie_soiree_parties (
  room_id uuid primary key references public.qiduel_rooms(id) on delete cascade,
  format text not null,
  univers text not null check (univers in ('football','anime','cinema')),
  phase text not null default 'prompt' check (phase in ('prompt','revelation','termine')),
  manche int not null default 1,
  manches int not null default 5 check (manches between 1 and 20),
  prompt jsonb,                 -- prompt public courant (sans secret des autres)
  secret jsonb not null default '{}'::jsonb,  -- jamais renvoyé par etat
  reponses jsonb not null default '{}'::jsonb, -- {user_id: action}, secret avant révélation
  scores jsonb not null default '{}'::jsonb,   -- {user_id: points}
  budgets jsonb not null default '{}'::jsonb,  -- {user_id: budget restant} (bid)
  collections jsonb not null default '{}'::jsonb, -- {user_id: {slot: item_id}} (assign)
  joueurs jsonb not null default '[]'::jsonb,  -- snapshot [user_id] au démarrage
  revelation jsonb,             -- rempli à la résolution, vidé au prompt suivant
  prompt_seq int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Idempotence par prompt + joueur : une seule action comptée par prompt.
create table if not exists public.emovie_soiree_actions (
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  prompt_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  action jsonb not null,
  created_at timestamptz not null default now(),
  primary key (room_id, prompt_id, user_id)
);

alter table public.emovie_soiree_entites enable row level security;
alter table public.emovie_soiree_parties enable row level security;
alter table public.emovie_soiree_actions enable row level security;
-- Zéro policy : aucune lecture/écriture directe, RPC security definer seulement.
revoke all on public.emovie_soiree_entites, public.emovie_soiree_parties,
  public.emovie_soiree_actions from anon, authenticated;

-- ---------- Seed entités (données existantes de l'app, rien d'inventé) ----------
-- football : app/football.js (64 clubs, joueurs 2/club max présents dans
-- l'extrait) ; anime : app/data-anime.js (Kitsu) ; cinema :
-- app/data-cinema.js (Wikidata CC0). valeur_jeu/force dérivées et étiquetées.
insert into public.emovie_soiree_entites
  (id, univers, type, label, tags, valeur_jeu, force, meta, source, licence) values
  ('football-club-16bs0k3','football','club','Arsenal',array['Angleterre','Londres','english']::text[],250,100,'{"ville":"Londres","pays":"Angleterre","ligue":"english","titres":28,"palmares":{"championnats":14,"coupes":14,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1dveqwc','football','club','Manchester United',array['Angleterre','Manchester','english']::text[],225,90,'{"ville":"Manchester","pays":"Angleterre","ligue":"english","titres":37,"palmares":{"championnats":20,"coupes":13,"ligueDesChampions":3,"europaLeague":1,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-y9jc50','football','club','Manchester City',array['Angleterre','Manchester','english']::text[],250,100,'{"ville":"Manchester","pays":"Angleterre","ligue":"english","titres":19,"palmares":{"championnats":10,"coupes":8,"ligueDesChampions":1,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1yv56m7','football','club','Liverpool',array['Angleterre','Liverpool','english']::text[],250,100,'{"ville":"Liverpool","pays":"Angleterre","ligue":"english","titres":37,"palmares":{"championnats":20,"coupes":8,"ligueDesChampions":6,"europaLeague":3,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1uqjtgg','football','club','Chelsea',array['Angleterre','Londres','english']::text[],225,90,'{"ville":"Londres","pays":"Angleterre","ligue":"english","titres":19,"palmares":{"championnats":6,"coupes":8,"ligueDesChampions":2,"europaLeague":2,"conferenceLeague":1},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-6rf1ec','football','club','Tottenham Hotspur',array['Angleterre','Londres','english']::text[],200,80,'{"ville":"Londres","pays":"Angleterre","ligue":"english","titres":13,"palmares":{"championnats":2,"coupes":8,"ligueDesChampions":0,"europaLeague":3,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1ogx4zy','football','club','Newcastle United',array['Angleterre','Newcastle','english']::text[],200,80,'{"ville":"Newcastle","pays":"Angleterre","ligue":"english","titres":10,"palmares":{"championnats":4,"coupes":6,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-uyg618','football','club','Aston Villa',array['Angleterre','Birmingham','english']::text[],200,80,'{"ville":"Birmingham","pays":"Angleterre","ligue":"english","titres":16,"palmares":{"championnats":7,"coupes":7,"ligueDesChampions":1,"europaLeague":1,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-jthkwf','football','club','FC Barcelone',array['Espagne','Barcelone','spanish']::text[],250,100,'{"ville":"Barcelone","pays":"Espagne","ligue":"spanish","titres":66,"palmares":{"championnats":29,"coupes":32,"ligueDesChampions":5,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1ttxpmk','football','club','Real Madrid',array['Espagne','Madrid','spanish']::text[],250,100,'{"ville":"Madrid","pays":"Espagne","ligue":"spanish","titres":73,"palmares":{"championnats":36,"coupes":20,"ligueDesChampions":15,"europaLeague":2,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-es36w9','football','club','Atlético Madrid',array['Espagne','Madrid','spanish']::text[],225,90,'{"ville":"Madrid","pays":"Espagne","ligue":"spanish","titres":24,"palmares":{"championnats":11,"coupes":10,"ligueDesChampions":0,"europaLeague":3,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1xacjer','football','club','Real Sociedad',array['Espagne','Saint-Sébastien','spanish']::text[],200,80,'{"ville":"Saint-Sébastien","pays":"Espagne","ligue":"spanish","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1hqkff7','football','club','Athletic Club',array['Espagne','Bilbao','spanish']::text[],200,80,'{"ville":"Bilbao","pays":"Espagne","ligue":"spanish","titres":32,"palmares":{"championnats":8,"coupes":24,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-5gntni','football','club','Villarreal CF',array['Espagne','Villarreal','spanish']::text[],200,80,'{"ville":"Villarreal","pays":"Espagne","ligue":"spanish","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-5znc6u','football','club','Inter Milan',array['Italie','Milan','italian']::text[],250,100,'{"ville":"Milan","pays":"Italie","ligue":"italian","titres":37,"palmares":{"championnats":21,"coupes":10,"ligueDesChampions":3,"europaLeague":3,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-edk136','football','club','AC Milan',array['Italie','Milan','italian']::text[],225,90,'{"ville":"Milan","pays":"Italie","ligue":"italian","titres":31,"palmares":{"championnats":19,"coupes":5,"ligueDesChampions":7,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1iblnmp','football','club','Juventus',array['Italie','Turin','italian']::text[],225,90,'{"ville":"Turin","pays":"Italie","ligue":"italian","titres":56,"palmares":{"championnats":36,"coupes":15,"ligueDesChampions":2,"europaLeague":3,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1bkerin','football','club','SSC Napoli',array['Italie','Naples','italian']::text[],225,90,'{"ville":"Naples","pays":"Italie","ligue":"italian","titres":11,"palmares":{"championnats":4,"coupes":6,"ligueDesChampions":0,"europaLeague":1,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-yxvtks','football','club','Atalanta Bergame',array['Italie','Bergame','italian']::text[],200,80,'{"ville":"Bergame","pays":"Italie","ligue":"italian","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1e6r0a5','football','club','Lazio Rome',array['Italie','Rome','italian']::text[],200,80,'{"ville":"Rome","pays":"Italie","ligue":"italian","titres":9,"palmares":{"championnats":2,"coupes":7,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-qdepcs','football','club','AS Roma',array['Italie','Rome','italian']::text[],200,80,'{"ville":"Rome","pays":"Italie","ligue":"italian","titres":13,"palmares":{"championnats":3,"coupes":9,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":1},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1va5v4k','football','club','FC Bayern München',array['Allemagne','Munich','german']::text[],250,100,'{"ville":"Munich","pays":"Allemagne","ligue":"german","titres":63,"palmares":{"championnats":35,"coupes":21,"ligueDesChampions":6,"europaLeague":1,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-xecphc','football','club','Borussia Dortmund',array['Allemagne','Dortmund','german']::text[],225,90,'{"ville":"Dortmund","pays":"Allemagne","ligue":"german","titres":14,"palmares":{"championnats":8,"coupes":5,"ligueDesChampions":1,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1pcb8p0','football','club','Bayer Leverkusen',array['Allemagne','Leverkusen','german']::text[],225,90,'{"ville":"Leverkusen","pays":"Allemagne","ligue":"german","titres":4,"palmares":{"championnats":1,"coupes":2,"ligueDesChampions":0,"europaLeague":1,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1sy4scr','football','club','RB Leipzig',array['Allemagne','Leipzig','german']::text[],200,80,'{"ville":"Leipzig","pays":"Allemagne","ligue":"german","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1gwc7ag','football','club','Eintracht Francfort',array['Allemagne','Francfort','german']::text[],200,80,'{"ville":"Francfort","pays":"Allemagne","ligue":"german","titres":8,"palmares":{"championnats":1,"coupes":5,"ligueDesChampions":0,"europaLeague":2,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-wx0c3j','football','club','VfB Stuttgart',array['Allemagne','Stuttgart','german']::text[],200,80,'{"ville":"Stuttgart","pays":"Allemagne","ligue":"german","titres":9,"palmares":{"championnats":5,"coupes":4,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-9v27vt','football','club','Paris Saint-Germain',array['France','Paris','ligue1']::text[],250,100,'{"ville":"Paris","pays":"France","ligue":"ligue1","titres":32,"palmares":{"championnats":14,"coupes":16,"ligueDesChampions":2,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-l8vqpl','football','club','Olympique de Marseille',array['France','Marseille','ligue1']::text[],200,80,'{"ville":"Marseille","pays":"France","ligue":"ligue1","titres":20,"palmares":{"championnats":9,"coupes":10,"ligueDesChampions":1,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1ik7wcs','football','club','AS Monaco',array['France','Monaco','ligue1']::text[],200,80,'{"ville":"Monaco","pays":"France","ligue":"ligue1","titres":13,"palmares":{"championnats":8,"coupes":5,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-666fni','football','club','LOSC Lille',array['France','Lille','ligue1']::text[],200,80,'{"ville":"Lille","pays":"France","ligue":"ligue1","titres":10,"palmares":{"championnats":4,"coupes":6,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-6372ad','football','club','Olympique Lyonnais',array['France','Lyon','ligue1']::text[],200,80,'{"ville":"Lyon","pays":"France","ligue":"ligue1","titres":12,"palmares":{"championnats":7,"coupes":5,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-169abmw','football','club','SL Benfica',array['Portugal','Lisbonne','portugal']::text[],225,90,'{"ville":"Lisbonne","pays":"Portugal","ligue":"portugal","titres":66,"palmares":{"championnats":38,"coupes":26,"ligueDesChampions":2,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-gh7n1q','football','club','FC Porto',array['Portugal','Porto','portugal']::text[],225,90,'{"ville":"Porto","pays":"Portugal","ligue":"portugal","titres":55,"palmares":{"championnats":31,"coupes":20,"ligueDesChampions":2,"europaLeague":2,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-6rfqrg','football','club','Sporting CP',array['Portugal','Lisbonne','portugal']::text[],225,90,'{"ville":"Lisbonne","pays":"Portugal","ligue":"portugal","titres":39,"palmares":{"championnats":21,"coupes":18,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-zt3you','football','club','SC Braga',array['Portugal','Braga','portugal']::text[],200,80,'{"ville":"Braga","pays":"Portugal","ligue":"portugal","titres":3,"palmares":{"championnats":0,"coupes":3,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1hpc55','football','club','Ajax Amsterdam',array['Pays-Bas','Amsterdam','eredivisie']::text[],200,80,'{"ville":"Amsterdam","pays":"Pays-Bas","ligue":"eredivisie","titres":61,"palmares":{"championnats":36,"coupes":20,"ligueDesChampions":4,"europaLeague":1,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1lbinf2','football','club','PSV Eindhoven',array['Pays-Bas','Eindhoven','eredivisie']::text[],200,80,'{"ville":"Eindhoven","pays":"Pays-Bas","ligue":"eredivisie","titres":40,"palmares":{"championnats":27,"coupes":11,"ligueDesChampions":1,"europaLeague":1,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-12xffyw','football','club','Feyenoord Rotterdam',array['Pays-Bas','Rotterdam','eredivisie']::text[],200,80,'{"ville":"Rotterdam","pays":"Pays-Bas","ligue":"eredivisie","titres":33,"palmares":{"championnats":16,"coupes":14,"ligueDesChampions":1,"europaLeague":2,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-dr0tfa','football','club','Celtic FC',array['Écosse','Glasgow','scotland']::text[],200,80,'{"ville":"Glasgow","pays":"Écosse","ligue":"scotland","titres":100,"palmares":{"championnats":56,"coupes":43,"ligueDesChampions":1,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-757jz6','football','club','Rangers FC',array['Écosse','Glasgow','scotland']::text[],200,80,'{"ville":"Glasgow","pays":"Écosse","ligue":"scotland","titres":89,"palmares":{"championnats":55,"coupes":34,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-o15y07','football','club','Club Brugge',array['Belgique','Bruges','belgium']::text[],200,80,'{"ville":"Bruges","pays":"Belgique","ligue":"belgium","titres":32,"palmares":{"championnats":20,"coupes":12,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-83rywt','football','club','Galatasaray',array['Turquie','Istanbul','turkey']::text[],200,80,'{"ville":"Istanbul","pays":"Turquie","ligue":"turkey","titres":46,"palmares":{"championnats":26,"coupes":19,"ligueDesChampions":0,"europaLeague":1,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-196p2y6','football','club','Fenerbahçe',array['Turquie','Istanbul','turkey']::text[],200,80,'{"ville":"Istanbul","pays":"Turquie","ligue":"turkey","titres":26,"palmares":{"championnats":19,"coupes":7,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1ifgsfr','football','club','Beşiktaş',array['Turquie','Istanbul','turkey']::text[],200,80,'{"ville":"Istanbul","pays":"Turquie","ligue":"turkey","titres":27,"palmares":{"championnats":16,"coupes":11,"ligueDesChampions":0,"europaLeague":0,"conferenceLeague":0},"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1o528kx','football','club','CR Flamengo',array['Brésil','Rio de Janeiro','brazil']::text[],225,90,'{"ville":"Rio de Janeiro","pays":"Brésil","ligue":"brazil","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1ik7jcz','football','club','SE Palmeiras',array['Brésil','São Paulo','brazil']::text[],225,90,'{"ville":"São Paulo","pays":"Brésil","ligue":"brazil","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-s6fhq6','football','club','Botafogo FR',array['Brésil','Rio de Janeiro','brazil']::text[],200,80,'{"ville":"Rio de Janeiro","pays":"Brésil","ligue":"brazil","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-9du2vu','football','club','São Paulo FC',array['Brésil','São Paulo','brazil']::text[],200,80,'{"ville":"São Paulo","pays":"Brésil","ligue":"brazil","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1rnxynj','football','club','SC Corinthians',array['Brésil','São Paulo','brazil']::text[],200,80,'{"ville":"São Paulo","pays":"Brésil","ligue":"brazil","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1nfbdks','football','club','Fluminense FC',array['Brésil','Rio de Janeiro','brazil']::text[],200,80,'{"ville":"Rio de Janeiro","pays":"Brésil","ligue":"brazil","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-mrfqo6','football','club','Cruzeiro EC',array['Brésil','Belo Horizonte','brazil']::text[],200,80,'{"ville":"Belo Horizonte","pays":"Brésil","ligue":"brazil","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-zxp8lj','football','club','Atlético Mineiro',array['Brésil','Belo Horizonte','brazil']::text[],200,80,'{"ville":"Belo Horizonte","pays":"Brésil","ligue":"brazil","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1psvn8j','football','club','CA River Plate',array['Argentine','Buenos Aires','argentina']::text[],225,90,'{"ville":"Buenos Aires","pays":"Argentine","ligue":"argentina","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-d71k8k','football','club','CA Boca Juniors',array['Argentine','Buenos Aires','argentina']::text[],225,90,'{"ville":"Buenos Aires","pays":"Argentine","ligue":"argentina","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-n9xsqt','football','club','Racing Club',array['Argentine','Avellaneda','argentina']::text[],200,80,'{"ville":"Avellaneda","pays":"Argentine","ligue":"argentina","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-kafs15','football','club','Inter Miami CF',array['États-Unis / Canada (MLS)','Miami','american']::text[],200,80,'{"ville":"Miami","pays":"États-Unis / Canada (MLS)","ligue":"american","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1t0iidd','football','club','Los Angeles FC',array['États-Unis / Canada (MLS)','Los Angeles','american']::text[],200,80,'{"ville":"Los Angeles","pays":"États-Unis / Canada (MLS)","ligue":"american","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1jujxoq','football','club','Vissel Kobe',array['Japon','Kobe','japan']::text[],200,80,'{"ville":"Kobe","pays":"Japon","ligue":"japan","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1o5hgkw','football','club','Kashima Antlers',array['Japon','Kashima','japan']::text[],200,80,'{"ville":"Kashima","pays":"Japon","ligue":"japan","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-e0o11v','football','club','Sanfrecce Hiroshima',array['Japon','Hiroshima','japan']::text[],200,80,'{"ville":"Hiroshima","pays":"Japon","ligue":"japan","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1gz6r8i','football','club','Kawasaki Frontale',array['Japon','Kawasaki','japan']::text[],200,80,'{"ville":"Kawasaki","pays":"Japon","ligue":"japan","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-1660ctd','football','club','Jeonbuk Hyundai Motors',array['Corée du Sud','Jeonju','korea']::text[],200,80,'{"ville":"Jeonju","pays":"Corée du Sud","ligue":"korea","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-club-8vpm87','football','club','Ulsan HD FC',array['Corée du Sud','Ulsan','korea']::text[],200,80,'{"ville":"Ulsan","pays":"Corée du Sud","ligue":"korea","titres":null,"palmares":null,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-9sh4y','football','joueur','David Raya',array['Arsenal','GB','Espagne','Angleterre']::text[],95,85,'{"club":"Arsenal","poste":"GB","age":31,"numero":1,"nationalite":"Espagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-lqas5m','football','joueur','Kepa',array['Arsenal','GB','Espagne','Angleterre']::text[],97,87,'{"club":"Arsenal","poste":"GB","age":32,"numero":13,"nationalite":"Espagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-17x2fe1','football','joueur','Senne Lammens',array['Manchester United','GB','Belgique','Angleterre']::text[],85,76,'{"club":"Manchester United","poste":"GB","age":24,"numero":1,"nationalite":"Belgique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-k2lay8','football','joueur','Karl Darlow',array['Manchester United','GB','Pays de Galles','Angleterre']::text[],92,83,'{"club":"Manchester United","poste":"GB","age":36,"numero":12,"nationalite":"Pays de Galles","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-ljp5as','football','joueur','Gianluigi Donnarumma',array['Manchester City','GB','Italie','Angleterre']::text[],103,93,'{"club":"Manchester City","poste":"GB","age":27,"numero":1,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-10fouga','football','joueur','Marcus Bettinelli',array['Manchester City','GB','Angleterre']::text[],94,84,'{"club":"Manchester City","poste":"GB","age":34,"numero":13,"nationalite":"Angleterre","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1wf5qgu','football','joueur','Alisson',array['Liverpool','GB','Brésil','Angleterre']::text[],91,81,'{"club":"Liverpool","poste":"GB","age":34,"numero":1,"nationalite":"Brésil","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-rxa86q','football','joueur','Giorgi Mamardashvili',array['Liverpool','GB','Géorgie','Angleterre']::text[],98,88,'{"club":"Liverpool","poste":"GB","age":26,"numero":25,"nationalite":"Géorgie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1s8f5cx','football','joueur','Teddy Sharman-Lowe',array['Chelsea','GB','Angleterre']::text[],87,78,'{"club":"Chelsea","poste":"GB","age":23,"numero":28,"nationalite":"Angleterre","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-hdbaq8','football','joueur','Mike Penders',array['Chelsea','GB','Belgique','Angleterre']::text[],88,79,'{"club":"Chelsea","poste":"GB","age":21,"numero":39,"nationalite":"Belgique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1r4n47h','football','joueur','Antonín Kinský',array['Tottenham Hotspur','GB','Tchéquie','Angleterre']::text[],88,80,'{"club":"Tottenham Hotspur","poste":"GB","age":23,"numero":31,"nationalite":"Tchéquie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-29gvqv','football','joueur','Martin Dúbravka',array['Tottenham Hotspur','GB','Slovaquie','Angleterre']::text[],88,80,'{"club":"Tottenham Hotspur","poste":"GB","age":37,"numero":39,"nationalite":"Slovaquie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1d4k7pu','football','joueur','Nick Pope',array['Newcastle United','GB','Angleterre']::text[],72,64,'{"club":"Newcastle United","poste":"GB","age":34,"numero":1,"nationalite":"Angleterre","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-x8wshy','football','joueur','Lukáš Horníček',array['Newcastle United','GB','Tchéquie','Angleterre']::text[],87,79,'{"club":"Newcastle United","poste":"GB","age":24,"numero":21,"nationalite":"Tchéquie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1pwjl43','football','joueur','Marco Bizot',array['Aston Villa','GB','Pays-Bas','Angleterre']::text[],72,64,'{"club":"Aston Villa","poste":"GB","age":35,"numero":40,"nationalite":"Pays-Bas","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-jz04rt','football','joueur','Emiliano Martínez',array['Aston Villa','GB','Argentine','Angleterre']::text[],80,72,'{"club":"Aston Villa","poste":"GB","age":34,"numero":null,"nationalite":"Argentine","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-39ubny','football','joueur','Joan García',array['FC Barcelone','GB','Espagne']::text[],92,82,'{"club":"FC Barcelone","poste":"GB","age":25,"numero":1,"nationalite":"Espagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1bmg9yq','football','joueur','Wojciech Szczęsny',array['FC Barcelone','GB','Pologne','Espagne']::text[],110,100,'{"club":"FC Barcelone","poste":"GB","age":36,"numero":13,"nationalite":"Pologne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-ywasvu','football','joueur','Thibaut Courtois',array['Real Madrid','GB','Belgique','Espagne']::text[],93,83,'{"club":"Real Madrid","poste":"GB","age":34,"numero":1,"nationalite":"Belgique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-j2ao44','football','joueur','Andriy Lunin',array['Real Madrid','GB','Ukraine','Espagne']::text[],96,86,'{"club":"Real Madrid","poste":"GB","age":27,"numero":13,"nationalite":"Ukraine","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-r2nsny','football','joueur','Juan Musso',array['Atlético Madrid','GB','Argentine','Espagne']::text[],89,80,'{"club":"Atlético Madrid","poste":"GB","age":32,"numero":1,"nationalite":"Argentine","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1ss5qcb','football','joueur','Jan Oblak',array['Atlético Madrid','GB','Slovénie','Espagne']::text[],88,79,'{"club":"Atlético Madrid","poste":"GB","age":33,"numero":13,"nationalite":"Slovénie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1nyht1r','football','joueur','Álex Remiro',array['Real Sociedad','GB','Espagne']::text[],78,70,'{"club":"Real Sociedad","poste":"GB","age":31,"numero":1,"nationalite":"Espagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-111wvim','football','joueur','Unai Marrero',array['Real Sociedad','GB','Espagne']::text[],72,64,'{"club":"Real Sociedad","poste":"GB","age":25,"numero":13,"nationalite":"Espagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1k8fwqa','football','joueur','Unai Simón',array['Athletic Club','GB','Espagne']::text[],79,71,'{"club":"Athletic Club","poste":"GB","age":29,"numero":1,"nationalite":"Espagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1fjlbbc','football','joueur','Álex Padilla',array['Athletic Club','GB','Mexique','Espagne']::text[],77,69,'{"club":"Athletic Club","poste":"GB","age":23,"numero":13,"nationalite":"Mexique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-ytx3px','football','joueur','Luiz Júnior',array['Villarreal CF','GB','Brésil','Espagne']::text[],75,67,'{"club":"Villarreal CF","poste":"GB","age":25,"numero":1,"nationalite":"Brésil","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1iiyxvf','football','joueur','Rubén Gómez',array['Villarreal CF','GB','Espagne']::text[],75,67,'{"club":"Villarreal CF","poste":"GB","age":24,"numero":13,"nationalite":"Espagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-s8qd02','football','joueur','Josep Martínez',array['Inter Milan','GB','Espagne','Italie']::text[],100,90,'{"club":"Inter Milan","poste":"GB","age":28,"numero":1,"nationalite":"Espagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-nna4uy','football','joueur','Raffaele Di Gennaro',array['Inter Milan','GB','Italie']::text[],101,91,'{"club":"Inter Milan","poste":"GB","age":33,"numero":12,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-198v965','football','joueur','Pietro Terracciano',array['AC Milan','GB','Italie']::text[],89,80,'{"club":"AC Milan","poste":"GB","age":36,"numero":1,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-16ed4pq','football','joueur','Mike Maignan',array['AC Milan','GB','France','Italie']::text[],85,76,'{"club":"AC Milan","poste":"GB","age":31,"numero":16,"nationalite":"France","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-nyf7p0','football','joueur','Carlo Pinsoglio',array['Juventus','GB','Italie']::text[],89,80,'{"club":"Juventus","poste":"GB","age":36,"numero":23,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-wxcyrr','football','joueur','Guglielmo Vicario',array['Juventus','GB','Italie']::text[],84,75,'{"club":"Juventus","poste":"GB","age":30,"numero":25,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-j5xqp2','football','joueur','Alex Meret',array['SSC Napoli','GB','Italie']::text[],90,81,'{"club":"SSC Napoli","poste":"GB","age":29,"numero":1,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-spuf5j','football','joueur','Nikita Contini',array['SSC Napoli','GB','Italie']::text[],87,78,'{"club":"SSC Napoli","poste":"GB","age":30,"numero":14,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-u9llpl','football','joueur','Marco Carnesecchi',array['Atalanta Bergame','GB','Italie']::text[],72,64,'{"club":"Atalanta Bergame","poste":"GB","age":26,"numero":29,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1w0v6cx','football','joueur','Francesco Rossi',array['Atalanta Bergame','GB','Italie']::text[],77,69,'{"club":"Atalanta Bergame","poste":"GB","age":35,"numero":30,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-12nof8c','football','joueur','Christos Mandas',array['Lazio Rome','GB','Grèce','Italie']::text[],89,81,'{"club":"Lazio Rome","poste":"GB","age":25,"numero":35,"nationalite":"Grèce","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-194ye8c','football','joueur','Edoardo Motta',array['Lazio Rome','GB','Italie']::text[],78,70,'{"club":"Lazio Rome","poste":"GB","age":21,"numero":40,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-13ckrtt','football','joueur','Devis Vásquez',array['AS Roma','GB','Colombie','Italie']::text[],89,81,'{"club":"AS Roma","poste":"GB","age":28,"numero":32,"nationalite":"Colombie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-15y4x3t','football','joueur','Pierluigi Gollini',array['AS Roma','GB','Italie']::text[],89,81,'{"club":"AS Roma","poste":"GB","age":31,"numero":95,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-2riwlo','football','joueur','Manuel Neuer',array['FC Bayern München','GB','Allemagne']::text[],105,95,'{"club":"FC Bayern München","poste":"GB","age":40,"numero":1,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-13boe4v','football','joueur','Sven Ulreich',array['FC Bayern München','GB','Allemagne']::text[],93,83,'{"club":"FC Bayern München","poste":"GB","age":38,"numero":26,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-om28es','football','joueur','Gregor Kobel',array['Borussia Dortmund','GB','Suisse','Allemagne']::text[],87,78,'{"club":"Borussia Dortmund","poste":"GB","age":29,"numero":1,"nationalite":"Suisse","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1kmu6sr','football','joueur','Patrick Drewes',array['Borussia Dortmund','GB','Allemagne']::text[],92,83,'{"club":"Borussia Dortmund","poste":"GB","age":33,"numero":30,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1fh9oz8','football','joueur','Mark Flekken',array['Bayer Leverkusen','GB','Pays-Bas','Allemagne']::text[],91,82,'{"club":"Bayer Leverkusen","poste":"GB","age":33,"numero":1,"nationalite":"Pays-Bas","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-691o9d','football','joueur','Janis Blaswich',array['Bayer Leverkusen','GB','Allemagne']::text[],90,81,'{"club":"Bayer Leverkusen","poste":"GB","age":35,"numero":28,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1woqqpk','football','joueur','Ørjan Nyland',array['RB Leipzig','GB','Norvège','Allemagne']::text[],85,77,'{"club":"RB Leipzig","poste":"GB","age":36,"numero":1,"nationalite":"Norvège","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1cxhq74','football','joueur','Leopold Zingerle',array['RB Leipzig','GB','Allemagne']::text[],73,65,'{"club":"RB Leipzig","poste":"GB","age":32,"numero":25,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-txpye1','football','joueur','Jens Grahl',array['Eintracht Francfort','GB','Allemagne']::text[],86,78,'{"club":"Eintracht Francfort","poste":"GB","age":38,"numero":33,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-fw5u88','football','joueur','Amil Šiljević',array['Eintracht Francfort','GB','Bosnie-Herzégovine','Allemagne']::text[],84,76,'{"club":"Eintracht Francfort","poste":"GB","age":19,"numero":39,"nationalite":"Bosnie-Herzégovine","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1n33y2b','football','joueur','Fabian Bredlow',array['VfB Stuttgart','GB','Allemagne']::text[],82,74,'{"club":"VfB Stuttgart","poste":"GB","age":31,"numero":1,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-6ij17o','football','joueur','Marius Funk',array['VfB Stuttgart','GB','Allemagne']::text[],88,80,'{"club":"VfB Stuttgart","poste":"GB","age":30,"numero":33,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-o2qslj','football','joueur','Alessandro Longoni',array['Paris Saint-Germain','GB','Italie','France']::text[],100,90,'{"club":"Paris Saint-Germain","poste":"GB","age":18,"numero":16,"nationalite":"Italie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-rceq2q','football','joueur','Lucas Chevalier',array['Paris Saint-Germain','GB','France']::text[],94,84,'{"club":"Paris Saint-Germain","poste":"GB","age":25,"numero":30,"nationalite":"France","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-uq8tbg','football','joueur','Jeffrey de Lange',array['Olympique de Marseille','GB','Pays-Bas','France']::text[],79,71,'{"club":"Olympique de Marseille","poste":"GB","age":28,"numero":1,"nationalite":"Pays-Bas","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-3msihd','football','joueur','Jelle Van Neck',array['Olympique de Marseille','GB','Belgique','France']::text[],78,70,'{"club":"Olympique de Marseille","poste":"GB","age":22,"numero":40,"nationalite":"Belgique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1mkzd0a','football','joueur','Lukáš Hrádecký',array['AS Monaco','GB','Finlande','France']::text[],78,70,'{"club":"AS Monaco","poste":"GB","age":37,"numero":1,"nationalite":"Finlande","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-dgms02','football','joueur','Philipp Köhn',array['AS Monaco','GB','Suisse','France']::text[],82,74,'{"club":"AS Monaco","poste":"GB","age":28,"numero":16,"nationalite":"Suisse","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-ewdkfb','football','joueur','Berke Özer',array['LOSC Lille','GB','Turquie','France']::text[],90,82,'{"club":"LOSC Lille","poste":"GB","age":26,"numero":1,"nationalite":"Turquie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-s1mnx6','football','joueur','Arnaud Bodart',array['LOSC Lille','GB','Belgique','France']::text[],85,77,'{"club":"LOSC Lille","poste":"GB","age":28,"numero":null,"nationalite":"Belgique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-ro0ndt','football','joueur','Dominik Greif',array['Olympique Lyonnais','GB','Slovaquie','France']::text[],81,73,'{"club":"Olympique Lyonnais","poste":"GB","age":29,"numero":1,"nationalite":"Slovaquie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-11cakg','football','joueur','Justin Bengui',array['Olympique Lyonnais','GB','France']::text[],74,66,'{"club":"Olympique Lyonnais","poste":"GB","age":21,"numero":25,"nationalite":"France","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1c4fthg','football','joueur','Anatoliy Trubin',array['SL Benfica','GB','Ukraine','Portugal']::text[],93,84,'{"club":"SL Benfica","poste":"GB","age":25,"numero":1,"nationalite":"Ukraine","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-hsaljz','football','joueur','Samuel Soares',array['SL Benfica','GB','Portugal']::text[],90,81,'{"club":"SL Benfica","poste":"GB","age":24,"numero":24,"nationalite":"Portugal","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-mxzl4g','football','joueur','Cláudio Ramos',array['FC Porto','GB','Portugal']::text[],98,89,'{"club":"FC Porto","poste":"GB","age":35,"numero":14,"nationalite":"Portugal","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1e2kfn4','football','joueur','João Afonso',array['FC Porto','GB','Portugal']::text[],97,88,'{"club":"FC Porto","poste":"GB","age":19,"numero":50,"nationalite":"Portugal","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-pxdyf3','football','joueur','Diego Calai',array['Sporting CP','GB','Brésil','Portugal']::text[],99,90,'{"club":"Sporting CP","poste":"GB","age":22,"numero":null,"nationalite":"Brésil","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-160yz3l','football','joueur','João Virgínia',array['Sporting CP','GB','Portugal']::text[],84,75,'{"club":"Sporting CP","poste":"GB","age":27,"numero":null,"nationalite":"Portugal","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1rkh9ll','football','joueur','Tiago Sá',array['SC Braga','GB','Portugal']::text[],73,65,'{"club":"SC Braga","poste":"GB","age":31,"numero":12,"nationalite":"Portugal","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1qfyxkq','football','joueur','Bernardo',array['SC Braga','GB','Brésil','Portugal']::text[],84,76,'{"club":"SC Braga","poste":"GB","age":24,"numero":31,"nationalite":"Brésil","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-a24w7a','football','joueur','Marc-André ter Stegen',array['Ajax Amsterdam','GB','Allemagne','Pays-Bas']::text[],90,82,'{"club":"Ajax Amsterdam","poste":"GB","age":34,"numero":1,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-14bvzqp','football','joueur','Joeri Heerkens',array['Ajax Amsterdam','GB','Pays-Bas']::text[],75,67,'{"club":"Ajax Amsterdam","poste":"GB","age":20,"numero":22,"nationalite":"Pays-Bas","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1d4jicc','football','joueur','Nick Olij',array['PSV Eindhoven','GB','Pays-Bas']::text[],72,64,'{"club":"PSV Eindhoven","poste":"GB","age":31,"numero":1,"nationalite":"Pays-Bas","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1b11amy','football','joueur','Matěj Kovář',array['PSV Eindhoven','GB','Tchéquie','Pays-Bas']::text[],82,74,'{"club":"PSV Eindhoven","poste":"GB","age":26,"numero":32,"nationalite":"Tchéquie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1v70apz','football','joueur','Tjark Ernst',array['Feyenoord Rotterdam','GB','Allemagne','Pays-Bas']::text[],83,75,'{"club":"Feyenoord Rotterdam","poste":"GB","age":23,"numero":1,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1r96jf0','football','joueur','Mannou Berger',array['Feyenoord Rotterdam','GB','Pays-Bas']::text[],87,79,'{"club":"Feyenoord Rotterdam","poste":"GB","age":22,"numero":37,"nationalite":"Pays-Bas","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1hxqx4l','football','joueur','Viljami Sinisalo',array['Celtic FC','GB','Finlande','Écosse']::text[],87,79,'{"club":"Celtic FC","poste":"GB","age":25,"numero":1,"nationalite":"Finlande","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-9nlwqd','football','joueur','Ross Doohan',array['Celtic FC','GB','Écosse']::text[],74,66,'{"club":"Celtic FC","poste":"GB","age":28,"numero":31,"nationalite":"Écosse","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1ugjb85','football','joueur','Ivor Pandur',array['Rangers FC','GB','Croatie','Écosse']::text[],92,84,'{"club":"Rangers FC","poste":"GB","age":26,"numero":1,"nationalite":"Croatie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-9enm4n','football','joueur','Liam Kelly',array['Rangers FC','GB','Écosse']::text[],87,79,'{"club":"Rangers FC","poste":"GB","age":30,"numero":31,"nationalite":"Écosse","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1mw4ci','football','joueur','Yann Sommer',array['Club Brugge','GB','Suisse','Belgique']::text[],88,80,'{"club":"Club Brugge","poste":"GB","age":38,"numero":1,"nationalite":"Suisse","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1cap2ta','football','joueur','Nordin Jackers',array['Club Brugge','GB','Belgique']::text[],87,79,'{"club":"Club Brugge","poste":"GB","age":29,"numero":29,"nationalite":"Belgique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1k1uknw','football','joueur','Uğurcan Çakır',array['Galatasaray','GB','Turquie']::text[],74,66,'{"club":"Galatasaray","poste":"GB","age":30,"numero":1,"nationalite":"Turquie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-9iuhnv','football','joueur','Günay Güvenç',array['Galatasaray','GB','Turquie']::text[],87,79,'{"club":"Galatasaray","poste":"GB","age":35,"numero":19,"nationalite":"Turquie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1g8lbbv','football','joueur','Tarık Çetin',array['Fenerbahçe','GB','Turquie']::text[],73,65,'{"club":"Fenerbahçe","poste":"GB","age":29,"numero":13,"nationalite":"Turquie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-1g920vb','football','joueur','Ederson',array['Fenerbahçe','GB','Brésil','Turquie']::text[],85,77,'{"club":"Fenerbahçe","poste":"GB","age":33,"numero":31,"nationalite":"Brésil","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-7h2pvm','football','joueur','Alexander Nübel',array['Beşiktaş','GB','Allemagne','Turquie']::text[],91,83,'{"club":"Beşiktaş","poste":"GB","age":30,"numero":1,"nationalite":"Allemagne","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('football-joueur-z6ezhg','football','joueur','Doğan Alemdar',array['Beşiktaş','GB','Turquie']::text[],91,83,'{"club":"Beşiktaş","poste":"GB","age":24,"numero":80,"nationalite":"Turquie","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/football.js (base iFutiball, snapshot 2026-09-12; palmarès vérifié 2026-12-21)','usage fan gratuit assumé par Dawells, retrait sur demande'),
  ('anime-personnage-1c7dqof','anime','personnage','Eren Yeager',array['Attack on Titan','Action','Drama','Fantasy','main']::text[],113,80,'{"anime":"Attack on Titan","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-kr5d6t','anime','personnage','Armin Arlert',array['Attack on Titan','Action','Drama','Fantasy','main']::text[],83,66,'{"anime":"Attack on Titan","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1hpznoq','anime','personnage','Mikasa Ackerman',array['Attack on Titan','Action','Drama','Fantasy','main']::text[],52,71,'{"anime":"Attack on Titan","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-18w89yg','anime','personnage','Katsuki Bakugou',array['Boku no Hero Academia','School','Super Power','Comedy','main']::text[],114,69,'{"anime":"Boku no Hero Academia","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-odbeaa','anime','personnage','Izuku Midoriya',array['Boku no Hero Academia','School','Super Power','Comedy','main']::text[],72,87,'{"anime":"Boku no Hero Academia","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1k7fmta','anime','personnage','All Might',array['Boku no Hero Academia','School','Super Power','Comedy','main']::text[],136,83,'{"anime":"Boku no Hero Academia","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-r7gstl','anime','personnage','Reiner Braun',array['Attack on Titan Season 2','Action','Drama','Fantasy','supporting']::text[],111,90,'{"anime":"Attack on Titan Season 2","role":"supporting","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1tszi6q','anime','personnage','Tenya Iida',array['Boku no Hero Academia','School','Super Power','Comedy','main']::text[],104,87,'{"anime":"Boku no Hero Academia","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1soe650','anime','personnage','Ochako Uraraka',array['Boku no Hero Academia','School','Super Power','Comedy','main']::text[],82,85,'{"anime":"Boku no Hero Academia","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1i6agqh','anime','personnage','Diane',array['Nanatsu no Taizai','Action','Adventure','Fantasy','main']::text[],131,66,'{"anime":"Nanatsu no Taizai","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-17hgjhy','anime','personnage','Gowther',array['Nanatsu no Taizai','Action','Adventure','Fantasy','main']::text[],56,91,'{"anime":"Nanatsu no Taizai","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-fhwk3r','anime','personnage','Hawk',array['Nanatsu no Taizai','Action','Adventure','Fantasy','main']::text[],45,88,'{"anime":"Nanatsu no Taizai","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-fhyms1','anime','personnage','King',array['Nanatsu no Taizai','Action','Adventure','Fantasy','main']::text[],103,66,'{"anime":"Nanatsu no Taizai","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1i281hg','anime','personnage','Elizabeth Liones',array['Nanatsu no Taizai','Action','Adventure','Fantasy','main']::text[],82,73,'{"anime":"Nanatsu no Taizai","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-15nutjd','anime','personnage','Kaede Kayano',array['Ansatsu Kyoushitsu 2nd Season','Action','Comedy','School','main']::text[],87,62,'{"anime":"Ansatsu Kyoushitsu 2nd Season","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-74f1d9','anime','personnage','Koro-sensei',array['Ansatsu Kyoushitsu 2nd Season','Action','Comedy','School','main']::text[],135,74,'{"anime":"Ansatsu Kyoushitsu 2nd Season","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-teqj8r','anime','personnage','Nagisa Shiota',array['Ansatsu Kyoushitsu 2nd Season','Action','Comedy','School','main']::text[],141,76,'{"anime":"Ansatsu Kyoushitsu 2nd Season","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-qs3tv','anime','personnage','Karma Akabane',array['Ansatsu Kyoushitsu 2nd Season','Action','Comedy','School','main']::text[],85,72,'{"anime":"Ansatsu Kyoushitsu 2nd Season","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1rg2i4d','anime','personnage','Tobio Kageyama',array['Haikyuu!!','Sports','School','Drama','main']::text[],155,66,'{"anime":"Haikyuu!!","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-13vot93','anime','personnage','Shouyou Hinata',array['Haikyuu!!','Sports','School','Drama','main']::text[],125,56,'{"anime":"Haikyuu!!","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-152ay2a','anime','personnage','Kakashi Hatake',array['Naruto: Shippuuden','Action','Comedy','Martial Arts','main']::text[],144,79,'{"anime":"Naruto: Shippuuden","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-zuuhtw','anime','personnage','Sasuke Uchiha',array['Naruto: Shippuuden','Action','Comedy','Martial Arts','main']::text[],86,73,'{"anime":"Naruto: Shippuuden","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1gtaknh','anime','personnage','Naruto Uzumaki',array['Naruto: Shippuuden','Action','Comedy','Martial Arts','main']::text[],75,94,'{"anime":"Naruto: Shippuuden","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-dx1ozg','anime','personnage','Sakura Haruno',array['Naruto: Shippuuden','Action','Comedy','Martial Arts','main']::text[],70,93,'{"anime":"Naruto: Shippuuden","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-fi7et9','anime','personnage','Yato',array['Noragami','Adventure','Action','Supernatural','main']::text[],123,94,'{"anime":"Noragami","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1ju517v','anime','personnage','Yukine',array['Noragami','Adventure','Action','Supernatural','main']::text[],129,64,'{"anime":"Noragami","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-mld00f','anime','personnage','Hiyori Iki',array['Noragami','Adventure','Action','Supernatural','main']::text[],117,56,'{"anime":"Noragami","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1cb5kip','anime','personnage','Bishamon',array['Noragami','Adventure','Action','Supernatural','supporting']::text[],127,74,'{"anime":"Noragami","role":"supporting","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-rz94kx','anime','personnage','Shouto Todoroki',array['Boku no Hero Academia 2','Action','Comedy','School','main']::text[],59,98,'{"anime":"Boku no Hero Academia 2","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1ypnvdu','anime','personnage','Saitama',array['One Punch Man','Action','Comedy','Parody','main']::text[],52,79,'{"anime":"One Punch Man","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1i7vk8q','anime','personnage','Genos',array['One Punch Man','Action','Comedy','Parody','main']::text[],68,67,'{"anime":"One Punch Man","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1nic39h','anime','personnage','Mihael Keehl',array['Death Note','Mystery','Supernatural','Police','main']::text[],115,62,'{"anime":"Death Note","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-aura9s','anime','personnage','L Lawliet',array['Death Note','Mystery','Supernatural','Police','main']::text[],122,65,'{"anime":"Death Note","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1i9djai','anime','personnage','Nate River',array['Death Note','Mystery','Supernatural','Police','main']::text[],144,79,'{"anime":"Death Note","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-fi3fpz','anime','personnage','Ryuk',array['Death Note','Mystery','Supernatural','Police','main']::text[],77,64,'{"anime":"Death Note","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1bwyizm','anime','personnage','Light Yagami',array['Death Note','Mystery','Supernatural','Police','main']::text[],120,71,'{"anime":"Death Note","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-18b16ca','anime','personnage','Edward Elric',array['Fullmetal Alchemist: Brotherhood','Action','Adventure','Drama','main']::text[],96,59,'{"anime":"Fullmetal Alchemist: Brotherhood","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1tt57mb','anime','personnage','Alphonse Elric',array['Fullmetal Alchemist: Brotherhood','Action','Adventure','Drama','main']::text[],153,88,'{"anime":"Fullmetal Alchemist: Brotherhood","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-e5lfym','anime','personnage','Taki Tachibana',array['Kimi no Na wa.','School','Supernatural','Romance','main']::text[],156,67,'{"anime":"Kimi no Na wa.","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-personnage-1ydqy3m','anime','personnage','Mitsuha Miyamizu',array['Kimi no Na wa.','School','Supernatural','Romance','main']::text[],96,95,'{"anime":"Kimi no Na wa.","role":"main","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-11alcpv','anime','anime','Attack on Titan',array['Action','Drama','Fantasy','Super Power','Wit Studio']::text[],91,84,'{"annee":2013,"studio":"Wit Studio","note_kitsu":84.38,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1rfqjhx','anime','anime','Boku no Hero Academia',array['School','Super Power','Comedy','Action','BONES']::text[],53,83,'{"annee":2016,"studio":"BONES","note_kitsu":82.98,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-ikvf9j','anime','anime','Boku no Hero Academia 2',array['Action','Comedy','School','Super Power','BONES']::text[],151,83,'{"annee":2017,"studio":"BONES","note_kitsu":83.06,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-kls6ku','anime','anime','One Punch Man',array['Action','Comedy','Parody','Sci-Fi','MADHOUSE']::text[],86,83,'{"annee":2015,"studio":"MADHOUSE","note_kitsu":83.4,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-ikvf9k','anime','anime','Boku no Hero Academia 3',array['Comedy','Super Power','School','Action','BONES']::text[],152,83,'{"annee":2018,"studio":"BONES","note_kitsu":83.35,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-wysov2','anime','anime','Death Note',array['Mystery','Supernatural','Police','Psychological','MADHOUSE']::text[],62,83,'{"annee":2006,"studio":"MADHOUSE","note_kitsu":83.03,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1lhcwlo','anime','anime','Fullmetal Alchemist: Brotherhood',array['Action','Adventure','Drama','Fantasy','—']::text[],84,83,'{"annee":2009,"studio":"—","note_kitsu":83.06,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-3bno9c','anime','anime','Kimi no Na wa.',array['School','Supernatural','Romance','Drama','CoMix Wave Films']::text[],80,83,'{"annee":2016,"studio":"CoMix Wave Films","note_kitsu":83.32,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-11js8r','anime','anime','Hunter x Hunter (2011)',array['Action','Adventure','Super Power','Fantasy','MADHOUSE']::text[],115,84,'{"annee":2011,"studio":"MADHOUSE","note_kitsu":84.16,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-jb8401','anime','anime','Kimetsu no Yaiba',array['ufotable']::text[],153,86,'{"annee":2019,"studio":"ufotable","note_kitsu":86.24,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-80xbmd','anime','anime','Nanatsu no Taizai',array['Action','Adventure','Fantasy','Supernatural','A-1 Pictures']::text[],93,82,'{"annee":2014,"studio":"A-1 Pictures","note_kitsu":82.1,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1skbjc1','anime','anime','Koe no Katachi',array['Drama','School','Romance','Kyoto Animation']::text[],89,84,'{"annee":2016,"studio":"Kyoto Animation","note_kitsu":83.74,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1xiz29e','anime','anime','Attack on Titan Season 2',array['Action','Drama','Fantasy','Super Power','Wit Studio']::text[],106,84,'{"annee":2017,"studio":"Wit Studio","note_kitsu":83.64,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-wr4xys','anime','anime','One Piece',array['Action','Adventure','Comedy','Fantasy','Toei Animation']::text[],140,84,'{"annee":1999,"studio":"Toei Animation","note_kitsu":84.01,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1xiz29f','anime','anime','Attack on Titan Season 3',array['Wit Studio']::text[],107,84,'{"annee":2018,"studio":"Wit Studio","note_kitsu":84.09,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1oulyke','anime','anime','Spirited Away',array['Adventure','Drama','Supernatural','—']::text[],70,83,'{"annee":2001,"studio":"—","note_kitsu":82.73,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-19vpj3m','anime','anime','Attack on Titan Season 3 Part 2',array['—']::text[],122,85,'{"annee":2019,"studio":"—","note_kitsu":84.71,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-nwe8n4','anime','anime','Ansatsu Kyoushitsu 2nd Season',array['Action','Comedy','School','Lerche']::text[],72,83,'{"annee":2016,"studio":"Lerche","note_kitsu":83.1,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-x6naji','anime','anime','Haikyuu!!',array['Sports','School','Drama','Comedy','Production I.G']::text[],46,83,'{"annee":2014,"studio":"Production I.G","note_kitsu":82.91,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-t6l86z','anime','anime','Ansatsu Kyoushitsu',array['Action','Comedy','School','Lerche']::text[],115,83,'{"annee":2015,"studio":"Lerche","note_kitsu":82.83,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-r9utcd','anime','anime','Nanatsu no Taizai: Imashime no Fukkatsu',array['Magic','Action','Adventure','Ecchi','A-1 Pictures']::text[],133,82,'{"annee":2018,"studio":"A-1 Pictures","note_kitsu":81.88,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-dbwtak','anime','anime','No Game No Life',array['Adventure','Comedy','Ecchi','Fantasy','MADHOUSE']::text[],140,82,'{"annee":2014,"studio":"MADHOUSE","note_kitsu":82.05,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-4ilzu7','anime','anime','Kimetsu no Yaiba: Mugen Ressha-hen',array['—']::text[],143,87,'{"annee":2020,"studio":"—","note_kitsu":86.62,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-4s57ng','anime','anime','Steins;Gate',array['Sci-Fi','Thriller','WHITE FOX']::text[],156,82,'{"annee":2011,"studio":"WHITE FOX","note_kitsu":82.36,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1du4nyh','anime','anime','Jujutsu Kaisen',array['—']::text[],129,86,'{"annee":2020,"studio":"—","note_kitsu":85.9,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-15b8tbu','anime','anime','Shigatsu wa Kimi no Uso',array['Music','School','Romance','Drama','—']::text[],114,82,'{"annee":2014,"studio":"—","note_kitsu":82.31,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-5f3u6d','anime','anime','Attack on Titan: The Final Season',array['—']::text[],109,85,'{"annee":2020,"studio":"—","note_kitsu":85.04,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-gynzv4','anime','anime','Naruto: Shippuuden',array['Action','Comedy','Martial Arts','Super Power','Pierrot']::text[],48,84,'{"annee":2007,"studio":"Pierrot","note_kitsu":84.07,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-4ahgcg','anime','anime','Yakusoku no Neverland',array['Sci-Fi','Mystery','Horror','CLOVERWORKS']::text[],136,83,'{"annee":2019,"studio":"CLOVERWORKS","note_kitsu":82.77,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1qzacyl','anime','anime','Toradora!',array['Comedy','Romance','School','Slice of Life','—']::text[],61,82,'{"annee":2008,"studio":"—","note_kitsu":81.91,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1btpcwd','anime','anime','Haikyuu!! Second Season',array['Drama','School','Sports','Comedy','Production I.G']::text[],157,83,'{"annee":2015,"studio":"Production I.G","note_kitsu":82.78,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1al51ub','anime','anime','Sword Art Online',array['Action','Adventure','Fantasy','Game','—']::text[],139,74,'{"annee":2012,"studio":"—","note_kitsu":73.61,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-638d9u','anime','anime','Code Geass: Lelouch of the Rebellion',array['Action','Mecha','School','Super Power','—']::text[],106,82,'{"annee":2006,"studio":"—","note_kitsu":82.36,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-zm3yyz','anime','anime','Tokyo Ghoul',array['Horror','Action','Mystery','Drama','—']::text[],75,80,'{"annee":2014,"studio":"—","note_kitsu":80.14,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1arr0w6','anime','anime','Noragami',array['Adventure','Action','Supernatural','Comedy','—']::text[],46,82,'{"annee":2014,"studio":"—","note_kitsu":81.85,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-9t8vrm','anime','anime','Howl''s Moving Castle',array['Adventure','Drama','Fantasy','Romance','—']::text[],98,82,'{"annee":2004,"studio":"—","note_kitsu":82.41,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-3d5jbi','anime','anime','Shokugeki no Souma',array['Ecchi','School','Food','J.C.Staff']::text[],150,82,'{"annee":2015,"studio":"J.C.Staff","note_kitsu":82.03,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-wn7p2b','anime','anime','Boku dake ga Inai Machi',array['Supernatural','Psychological','Mystery','—']::text[],59,82,'{"annee":2016,"studio":"—","note_kitsu":82.14,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-1qs0c6x','anime','anime','Noragami Aragoto',array['Action','Supernatural','Adventure','Comedy','—']::text[],145,82,'{"annee":2015,"studio":"—","note_kitsu":82.06,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('anime-anime-ajw7gx','anime','anime','Naruto',array['Action','Comedy','Martial Arts','Super Power','Studio Pierrot']::text[],73,80,'{"annee":2002,"studio":"Studio Pierrot","note_kitsu":80.23,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-anime.js — Kitsu API, vérifié 2026-12-23','FAIR_USE_REVIEW / INTERNAL_DEV_ONLY, commercial:false'),
  ('cinema-acteur-qhwlrn','cinema','acteur','Viola Davis',array['États-Unis']::text[],124,83,'{"nationalite":"États-Unis","naissance":1965,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-1t1nx6t','cinema','acteur','Keanu Reeves',array['Canada']::text[],108,75,'{"nationalite":"Canada","naissance":1964,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-1v3f712','cinema','acteur','Omar Sy',array['France']::text[],103,78,'{"nationalite":"France","naissance":1978,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-znpd62','cinema','acteur','Dwayne Johnson',array['Canada']::text[],81,92,'{"nationalite":"Canada","naissance":1972,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-3ai1m1','cinema','acteur','Julia Roberts',array['États-Unis']::text[],146,81,'{"nationalite":"États-Unis","naissance":1967,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-73eq1i','cinema','acteur','Jean Dujardin',array['France']::text[],55,62,'{"nationalite":"France","naissance":1972,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-4zsfvu','cinema','acteur','Scarlett Johansson',array['États-Unis']::text[],49,68,'{"nationalite":"États-Unis","naissance":1984,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-1kf6rib','cinema','acteur','Timothée Chalamet',array['France']::text[],124,71,'{"nationalite":"France","naissance":1995,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-bv0xdz','cinema','acteur','Zendaya',array['États-Unis']::text[],152,91,'{"nationalite":"États-Unis","naissance":1996,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-10magez','cinema','acteur','Audrey Tautou',array['France']::text[],84,91,'{"nationalite":"France","naissance":1976,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-1lrihmf','cinema','acteur','Samuel L. Jackson',array['États-Unis']::text[],152,95,'{"nationalite":"États-Unis","naissance":1948,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-1yk3wex','cinema','acteur','Robert Downey Jr.',array['États-Unis']::text[],98,57,'{"nationalite":"États-Unis","naissance":1965,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-d4fvb5','cinema','acteur','Chris Hemsworth',array['Australie']::text[],106,93,'{"nationalite":"Australie","naissance":1983,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-113tp9y','cinema','acteur','Ryan Gosling',array['Canada']::text[],53,60,'{"nationalite":"Canada","naissance":1980,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-186ycjv','cinema','acteur','Emma Watson',array['Royaume-Uni']::text[],84,91,'{"nationalite":"Royaume-Uni","naissance":1990,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-91kure','cinema','acteur','Daniel Radcliffe',array['Royaume-Uni']::text[],137,72,'{"nationalite":"Royaume-Uni","naissance":1989,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-1tu2cj7','cinema','acteur','Meryl Streep',array['États-Unis']::text[],146,57,'{"nationalite":"États-Unis","naissance":1949,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-isd8wl','cinema','acteur','Jennifer Lawrence',array['États-Unis']::text[],102,93,'{"nationalite":"États-Unis","naissance":1990,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-1v0f3o9','cinema','acteur','Cate Blanchett',array['Australie']::text[],144,59,'{"nationalite":"Australie","naissance":1969,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-l2igrj','cinema','acteur','Angelina Jolie',array['États-Unis']::text[],110,77,'{"nationalite":"États-Unis","naissance":1975,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-z0hdhm','cinema','acteur','Margot Robbie',array['Australie']::text[],155,94,'{"nationalite":"Australie","naissance":1990,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-1icmjue','cinema','acteur','Leonardo DiCaprio',array['États-Unis']::text[],127,82,'{"nationalite":"États-Unis","naissance":1974,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-aiqp1m','cinema','acteur','Johnny Depp',array['États-Unis']::text[],75,86,'{"nationalite":"États-Unis","naissance":1963,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-acteur-1bipe8a','cinema','acteur','Hugh Jackman',array['Australie']::text[],113,72,'{"nationalite":"Australie","naissance":1968,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-td7ipt','cinema','film','Jurassic Park',array['cinéma de science-fiction','États-Unis','Steven Spielberg']::text[],102,89,'{"annee":1993,"genre":"cinéma de science-fiction","pays":"États-Unis","realisateur":"Steven Spielberg","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-14av7ml','cinema','film','Lost in Translation',array['film comédie romantique','États-Unis','Sofia Coppola']::text[],138,97,'{"annee":2003,"genre":"film comédie romantique","pays":"États-Unis","realisateur":"Sofia Coppola","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-1glls88','cinema','film','Inception',array['film ou téléfilm de casse','Royaume-Uni','Christopher Nolan']::text[],125,92,'{"annee":2010,"genre":"film ou téléfilm de casse","pays":"Royaume-Uni","realisateur":"Christopher Nolan","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-vapprs','cinema','film','2001, l''Odyssée de l''espace',array['film d''aventure spatiale','États-Unis','Stanley Kubrick']::text[],85,92,'{"annee":1968,"genre":"film d''aventure spatiale","pays":"États-Unis","realisateur":"Stanley Kubrick","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-h7v6b6','cinema','film','Pulp Fiction',array['cinéma indépendant','États-Unis','Quentin Tarantino']::text[],133,64,'{"annee":1994,"genre":"cinéma indépendant","pays":"États-Unis","realisateur":"Quentin Tarantino","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-16ycvy2','cinema','film','La Reine des neiges',array['comédie dramatique','États-Unis','Chris Buck']::text[],47,58,'{"annee":2013,"genre":"comédie dramatique","pays":"États-Unis","realisateur":"Chris Buck","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-199t1xu','cinema','film','Le Voyage de Chihiro',array['film et téléfilm de fantasy','Japon','Hayao Miyazaki']::text[],101,84,'{"annee":2001,"genre":"film et téléfilm de fantasy","pays":"Japon","realisateur":"Hayao Miyazaki","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-py0hmx','cinema','film','The Dark Knight : Le Chevalier noir',array['film et téléfilm d''action','États-Unis','Christopher Nolan']::text[],70,65,'{"annee":2008,"genre":"film et téléfilm d''action","pays":"États-Unis","realisateur":"Christopher Nolan","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-17jgjse','cinema','film','Shrek',array['film et téléfilm de fantasy','États-Unis','Andrew Adamson']::text[],99,98,'{"annee":2001,"genre":"film et téléfilm de fantasy","pays":"États-Unis","realisateur":"Andrew Adamson","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-1pt4i6m','cinema','film','Interstellar',array['cinéma de science-fiction','États-Unis','Christopher Nolan']::text[],49,56,'{"annee":2014,"genre":"cinéma de science-fiction","pays":"États-Unis","realisateur":"Christopher Nolan","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-hfptb1','cinema','film','Dune',array['cinéma de science-fiction','États-Unis','Denis Villeneuve']::text[],136,91,'{"annee":2021,"genre":"cinéma de science-fiction","pays":"États-Unis","realisateur":"Denis Villeneuve","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-kcyvp3','cinema','film','Iron Man',array['film et téléfilm d''action','États-Unis','Jon Favreau']::text[],138,93,'{"annee":2008,"genre":"film et téléfilm d''action","pays":"États-Unis","realisateur":"Jon Favreau","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-1fxe8cm','cinema','film','Le Labyrinthe de Pan',array['film et téléfilm de fantasy','Mexique','Guillermo del Toro']::text[],129,92,'{"annee":2006,"genre":"film et téléfilm de fantasy","pays":"Mexique","realisateur":"Guillermo del Toro","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-1g5ovr','cinema','film','WALL-E',array['film comédie romantique','États-Unis','Andrew Stanton']::text[],98,65,'{"annee":2008,"genre":"film comédie romantique","pays":"États-Unis","realisateur":"Andrew Stanton","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-eq4swi','cinema','film','Parle avec elle',array['drame','Espagne','Pedro Almodóvar']::text[],103,70,'{"annee":2002,"genre":"drame","pays":"Espagne","realisateur":"Pedro Almodóvar","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-18w6jwc','cinema','film','Parasite',array['comédie dramatique','Corée du Sud','Bong Joon-ho']::text[],47,74,'{"annee":2019,"genre":"comédie dramatique","pays":"Corée du Sud","realisateur":"Bong Joon-ho","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-1d5sdt5','cinema','film','Forrest Gump',array['film sur le passage à l''âge adulte','États-Unis','Robert Zemeckis']::text[],68,75,'{"annee":1994,"genre":"film sur le passage à l''âge adulte","pays":"États-Unis","realisateur":"Robert Zemeckis","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-1xknr9f','cinema','film','Le Parrain',array['film ou téléfilm épique','États-Unis','Francis Ford Coppola']::text[],110,65,'{"annee":1972,"genre":"film ou téléfilm épique","pays":"États-Unis","realisateur":"Francis Ford Coppola","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-1omaqec','cinema','film','Harry Potter à l''école des sorciers',array['film et téléfilm de fantasy','Royaume-Uni','Chris Columbus']::text[],57,68,'{"annee":2001,"genre":"film et téléfilm de fantasy","pays":"Royaume-Uni","realisateur":"Chris Columbus","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-1w95b12','cinema','film','Matrix',array['thriller','États-Unis','Lana Wachowski']::text[],129,88,'{"annee":1999,"genre":"thriller","pays":"États-Unis","realisateur":"Lana Wachowski","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-2z6hv1','cinema','film','Le Seigneur des anneaux : La Communauté de l''anneau',array['film et téléfilm de fantasy','Nouvelle-Zélande','Peter Jackson']::text[],154,97,'{"annee":2001,"genre":"film et téléfilm de fantasy","pays":"Nouvelle-Zélande","realisateur":"Peter Jackson","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-1ntq043','cinema','film','Le Fabuleux Destin d''Amélie Poulain',array['film comédie romantique','France','Jean-Pierre Jeunet']::text[],40,71,'{"annee":2001,"genre":"film comédie romantique","pays":"France","realisateur":"Jean-Pierre Jeunet","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-vwa18b','cinema','film','Fight Club',array['film à flash-back','États-Unis','David Fincher']::text[],86,81,'{"annee":1999,"genre":"film à flash-back","pays":"États-Unis","realisateur":"David Fincher","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-film-hfxb8x','cinema','film','Léon',array['thriller policier','France','Luc Besson']::text[],60,91,'{"annee":1994,"genre":"thriller policier","pays":"France","realisateur":"Luc Besson","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-kgi7xk','cinema','serie','Doctor Who',array['série télévisée de science-fiction','BBC One']::text[],117,84,'{"annee":1963,"genre":"série télévisée de science-fiction","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-1rzwsg2','cinema','serie','Better Call Saul',array['drame juridique','AMC']::text[],151,94,'{"annee":2015,"genre":"drame juridique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-1lqz7y9','cinema','serie','Lupin',array['série télévisée policière','Netflix']::text[],140,67,'{"annee":2021,"genre":"série télévisée policière","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-vs6htg','cinema','serie','Dix pour cent',array['comédie dramatique','France 2']::text[],103,58,'{"annee":2015,"genre":"comédie dramatique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-cfoxy2','cinema','serie','How I Met Your Mother',array['comédie dramatique','CBS']::text[],149,96,'{"annee":2005,"genre":"comédie dramatique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-10diif','cinema','serie','Le Bureau des légendes',array['thriller','Canal+']::text[],108,79,'{"annee":2015,"genre":"thriller","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-t179cn','cinema','serie','Chernobyl',array['drame historique','HBO']::text[],122,97,'{"annee":2019,"genre":"drame historique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-v4whta','cinema','serie','Lost : Les Disparus',array['série télévisée de science-fiction','American Broadcasting Company']::text[],57,76,'{"annee":2004,"genre":"série télévisée de science-fiction","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-3j7nk2','cinema','serie','Peaky Blinders',array['série télévisée dramatique','BBC Two']::text[],103,74,'{"annee":2013,"genre":"série télévisée dramatique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-1g9mvr5','cinema','serie','Dark',array['série télévisée de science-fiction','Netflix']::text[],126,97,'{"annee":2017,"genre":"série télévisée de science-fiction","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-1o0ffeb','cinema','serie','The Big Bang Theory',array['sitcom','CBS']::text[],94,85,'{"annee":2007,"genre":"sitcom","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-1dnx260','cinema','serie','Sherlock',array['série télévisée policière','BBC One']::text[],149,96,'{"annee":2010,"genre":"série télévisée policière","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-134tu0e','cinema','serie','True Detective',array['série télévisée dramatique','HBO']::text[],99,94,'{"annee":2014,"genre":"série télévisée dramatique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-tqmpoz','cinema','serie','Breaking Bad',array['série télévisée policière','AMC']::text[],56,55,'{"annee":2008,"genre":"série télévisée policière","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-1dqy28b','cinema','serie','Squid Game',array['thriller','Netflix']::text[],48,71,'{"annee":2021,"genre":"thriller","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-1cihh08','cinema','serie','Westworld',array['série télévisée de science-fiction','HBO']::text[],59,90,'{"annee":2016,"genre":"série télévisée de science-fiction","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-n4o7t1','cinema','serie','The Walking Dead',array['série télévisée d''horreur','AMC']::text[],154,73,'{"annee":2010,"genre":"série télévisée d''horreur","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-f3mzo3','cinema','serie','Narcos',array['série télévisée dramatique','Netflix']::text[],144,83,'{"annee":2015,"genre":"série télévisée dramatique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-1lnbq38','cinema','serie','Fargo',array['thriller psychologique','FX']::text[],55,78,'{"annee":2014,"genre":"thriller psychologique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-rsh5ig','cinema','serie','Les Simpson',array['sitcom animée','Fox Broadcasting Company']::text[],155,82,'{"annee":1989,"genre":"sitcom animée","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-1oqx1ff','cinema','serie','La casa de papel',array['série d''action','Antena 3']::text[],80,91,'{"annee":2017,"genre":"série d''action","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-4jpad','cinema','serie','House of Cards',array['thriller politique','Netflix']::text[],90,81,'{"annee":2013,"genre":"thriller politique","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-jrg7ix','cinema','serie','Supernatural',array['thriller','The WB Television Network']::text[],150,57,'{"annee":2005,"genre":"thriller","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-serie-1wo9ey3','cinema','serie','Black Mirror',array['série télévisée de science-fiction','Channel 4']::text[],56,59,'{"annee":2011,"genre":"série télévisée de science-fiction","valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1dupaqk','cinema','realisateur','Spike Lee',array['États-Unis']::text[],122,65,'{"nationalite":"États-Unis","naissance":1957,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-gfuuv3','cinema','realisateur','Wes Anderson',array['États-Unis']::text[],73,76,'{"nationalite":"États-Unis","naissance":1969,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1hrp2sp','cinema','realisateur','James Cameron',array['Canada']::text[],47,90,'{"nationalite":"Canada","naissance":1954,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-solm95','cinema','realisateur','Peter Jackson',array['Nouvelle-Zélande']::text[],111,70,'{"nationalite":"Nouvelle-Zélande","naissance":1961,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1wghhyt','cinema','realisateur','Francis Ford Coppola',array['États-Unis']::text[],159,70,'{"nationalite":"États-Unis","naissance":1939,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-111v6iv','cinema','realisateur','Akira Kurosawa',array['empire du Japon']::text[],57,72,'{"nationalite":"empire du Japon","naissance":1910,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1xfuaxw','cinema','realisateur','Sofia Coppola',array['États-Unis']::text[],66,89,'{"nationalite":"États-Unis","naissance":1971,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1blmrb2','cinema','realisateur','Quentin Tarantino',array['États-Unis']::text[],156,67,'{"nationalite":"États-Unis","naissance":1963,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-2zzypl','cinema','realisateur','Christopher Nolan',array['Royaume-Uni']::text[],119,62,'{"nationalite":"Royaume-Uni","naissance":1970,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1mou9pa','cinema','realisateur','Alfonso Cuarón',array['Mexique']::text[],128,71,'{"nationalite":"Mexique","naissance":1961,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-11ewydd','cinema','realisateur','George Lucas',array['États-Unis']::text[],131,62,'{"nationalite":"États-Unis","naissance":1944,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1k9z5wa','cinema','realisateur','Denis Villeneuve',array['Canada']::text[],60,63,'{"nationalite":"Canada","naissance":1967,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-jmc7m8','cinema','realisateur','Greta Gerwig',array['États-Unis']::text[],138,85,'{"nationalite":"États-Unis","naissance":1983,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-iopxza','cinema','realisateur','Damien Chazelle',array['États-Unis']::text[],124,87,'{"nationalite":"États-Unis","naissance":1985,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-fxjs4z','cinema','realisateur','Stanley Kubrick',array['États-Unis']::text[],113,76,'{"nationalite":"États-Unis","naissance":1928,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-afnech','cinema','realisateur','Pedro Almodóvar',array['Espagne']::text[],95,86,'{"nationalite":"Espagne","naissance":1949,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-11z6hc8','cinema','realisateur','Ridley Scott',array['Royaume-Uni']::text[],138,97,'{"nationalite":"Royaume-Uni","naissance":1937,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1nqs388','cinema','realisateur','Alfred Hitchcock',array['Royaume-Uni']::text[],130,73,'{"nationalite":"Royaume-Uni","naissance":1899,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1ednci9','cinema','realisateur','Hayao Miyazaki',array['Japon']::text[],67,66,'{"nationalite":"Japon","naissance":1941,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1mfnxq6','cinema','realisateur','Luc Besson',array['France']::text[],40,63,'{"nationalite":"France","naissance":1959,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-khy8na','cinema','realisateur','Martin Scorsese',array['États-Unis']::text[],76,87,'{"nationalite":"États-Unis","naissance":1942,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-1oi2jy6','cinema','realisateur','Ava DuVernay',array['États-Unis']::text[],96,55,'{"nationalite":"États-Unis","naissance":1972,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-umj2k','cinema','realisateur','Bong Joon-ho',array['Corée du Sud']::text[],126,65,'{"nationalite":"Corée du Sud","naissance":1969,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0'),
  ('cinema-realisateur-sng3i3','cinema','realisateur','Jean-Pierre Jeunet',array['France']::text[],85,72,'{"nationalite":"France","naissance":1953,"valeur_note":"valeur_jeu/force = estimation de jeu eMovie (pas une donnée réelle/marchande)"}'::jsonb,'app/data-cinema.js — Wikidata CC0, snapshot 2026-12-23','Wikidata CC0')
on conflict (id) do update set
  univers = excluded.univers, type = excluded.type, label = excluded.label,
  tags = excluded.tags, valeur_jeu = excluded.valeur_jeu, force = excluded.force,
  meta = excluded.meta, source = excluded.source, licence = excluded.licence;

-- ---------- Helpers internes (non exposés aux clients) ----------
create or replace function public.emovie_soiree_norm(p text)
returns text language sql immutable as $$
  select trim(regexp_replace(
    translate(lower(coalesce(p,'')),
      'àáâäèéêëìíîïòóôöùúûüýÿçñøæœ',
      'aaaaeeeeiiiioooouuuuyycnoae'),
    '[^a-z0-9 ]', ' ', 'g'))
$$;

-- Configuration d'un format : kind générique + paramètres, ou erreur si masqué.
create or replace function public.emovie_soiree_config(p_format text, p_univers text)
returns jsonb language plpgsql immutable as $$
begin
  if p_univers not in ('football','anime','cinema') then
    raise exception 'Univers inconnu : football, anime ou cinema.'; end if;
  if p_format = 'audio-off' then
    raise exception 'Format masqué : audio-off (aucune source audio côté serveur).'; end if;
  if p_format in ('xi-aveugle','plus-titres-risque','valeur-clubs','mercato')
     and p_univers <> 'football' then
    raise exception 'Format masqué pour cet univers : % est football uniquement.', p_format; end if;
  if p_format = 'encheres-puissance20' and p_univers <> 'anime' then
    raise exception 'Format masqué pour cet univers : encheres-puissance20 est anime uniquement.'; end if;
  if p_format = 'meilleur-five-dates' and p_univers = 'football' then
    raise exception 'Format masqué pour cet univers : meilleur-five-dates exige des dates (anime/cinema).'; end if;
  return case p_format
    when 'trio-encheres' then '{"kind":"bid","items":3,"budget":250}'::jsonb
    when 'xi-aveugle' then '{"kind":"assign","slots":11,"pool":1,"tour":true}'::jsonb
    when 'compose5-stats' then '{"kind":"select","items":10,"choisir":5,"cap":600}'::jsonb
    when 'five-500-silhouettes' then '{"kind":"select","items":10,"choisir":5,"cap":500,"masquer":true}'::jsonb
    when 'meilleur-five-dates' then '{"kind":"select","items":10,"choisir":5,"dates":true}'::jsonb
    when 'five-mystere-autre' then '{"kind":"choix","items":5}'::jsonb
    when 'draft20' then '{"kind":"assign","slots":5,"pool":20,"tour":true}'::jsonb
    when 'bracket-debat' then '{"kind":"vote","items":2}'::jsonb
    when 'pourcentage-ressemblance' then '{"kind":"nombre","items":2,"min":0,"max":100}'::jsonb
    when 'encheres-puissance20' then '{"kind":"bid","items":4,"slots":4,"budget":20}'::jsonb
    when 'plus-titres-risque' then '{"kind":"choix","items":2,"risque":true}'::jsonb
    when 'valeur-clubs' then '{"kind":"nombre","items":1,"min":0,"max":1000}'::jsonb
    when 'equipe-lettre' then '{"kind":"texte","lettre":true}'::jsonb
    when 'connexions' then '{"kind":"choix","items":4,"connexion":true}'::jsonb
    when 'tirs-buts' then '{"kind":"choix","tir":true}'::jsonb
    when 'imposteur-texte' then '{"kind":"texte","imposteur":true}'::jsonb
    when 'classement-aveugle' then '{"kind":"assign","items":5,"slots":5,"masquer":true,"simultane":true}'::jsonb
    when 'mercato' then '{"kind":"select","items":10,"choisir":5,"cap":500,"type":"joueur"}'::jsonb
    when 'pas-meme' then '{"kind":"choix","items":4,"pas_meme":true}'::jsonb
    else null end;
end $$;

-- Tirage serveur d'entités d'un univers (jamais mélangé), objets complets.
create or replace function public.emovie_soiree_tirage(
  p_univers text, p_n int, p_type text default null, p_dates boolean default false)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(e), '[]'::jsonb) from (
    select jsonb_build_object('id', id, 'label', label, 'type', type, 'tags', to_jsonb(tags),
      'valeur_jeu', valeur_jeu, 'force', force, 'meta', meta) as e
    from emovie_soiree_entites
    where univers = p_univers and (p_type is null or type = p_type)
      and (not p_dates or (meta->>'annee') is not null)
    order by random() limit p_n) s
$$;

-- Version publique des items : masquer retire label/force/valeur (silhouettes,
-- classement aveugle) mais garde id + tags pour pouvoir jouer.
create or replace function public.emovie_soiree_items_publics(p_items jsonb, p_masquer boolean)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(case when p_masquer then
      jsonb_build_object('id', x->>'id', 'label', '???', 'type', x->>'type', 'tags', x->'tags',
        'valeur_jeu', (x->>'valeur_jeu')::int)
    else x - 'meta' end), '[]'::jsonb)
  from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) x
$$;

-- Génère le prompt de la manche courante (ou le sous-prompt vote imposteur).
create or replace function public.emovie_soiree_generer(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  g emovie_soiree_parties; cfg jsonb; items jsonb; v_secret jsonb := '{}'::jsonb;
  v_prompt jsonb; titre text; corps text; options jsonb := '[]'::jsonb;
  slots jsonb := '[]'::jsonb; a jsonb; b jsonb; intrus jsonb; tag text; lettre text;
  joueurs text[]; imp text; mot text; secret_pour jsonb := null; i int;
begin
  select * into g from emovie_soiree_parties where room_id = p_room for update;
  if not found then return; end if;
  cfg := emovie_soiree_config(g.format, g.univers);
  select array_agg(x) into joueurs from jsonb_array_elements_text(g.joueurs) x;

  if g.format = 'imposteur-texte' and coalesce(g.secret->>'etape','') = 'vote' then
    -- Sous-v_prompt vote : les indices texte deviennent publics, pas le mot.
    v_prompt := jsonb_build_object('id', gen_random_uuid()::text, 'joueur_id', null,
      'kind', 'vote', 'titre', 'Qui est l’imposteur ?',
      'corps', 'Indices : ' || coalesce((
        select string_agg(p.pseudo || ' : « ' || (g.secret->'textes'->>p.user_id::text) || ' »', ' · ')
        from qiduel_room_players p where p.room_id = p_room
          and p.user_id::text = any(joueurs)), ''),
      'options', (select coalesce(jsonb_agg(jsonb_build_object(
          'valeur', p.user_id, 'label', p.pseudo) order by p.joined_at), '[]'::jsonb)
        from qiduel_room_players p where p.room_id = p_room and p.user_id::text = any(joueurs)),
      'items', '[]'::jsonb, 'slots', '[]'::jsonb, 'budget', null, 'secret_pour', null);
    update emovie_soiree_parties set prompt = v_prompt, reponses = '{}'::jsonb,
      revelation = null, prompt_seq = prompt_seq + 1, updated_at = now()
     where room_id = p_room;
    return;
  end if;

  items := emovie_soiree_tirage(g.univers, coalesce((cfg->>'items')::int, (cfg->>'pool')::int, 5),
             coalesce(cfg->>'type', case when cfg->>'kind' = 'select' and not coalesce((cfg->>'dates')::boolean,false)
               then case g.univers when 'football' then 'joueur'
                    when 'anime' then 'personnage' else 'acteur' end end),
             coalesce((cfg->>'dates')::boolean, false));

  if g.format = 'trio-encheres' then
    titre := 'Trio aux enchères'; corps := 'Enchéris sur ce trio (budget total 250 pour la partie). Le plus offrant gagne le trio et paie son enchère.';
  elsif g.format = 'encheres-puissance20' then
    titre := 'Enchères puissance 20'; corps := '4 slots, budget 20 pour la partie. Le plus offrant remporte le lot et paie son enchère.';
    slots := '["Slot 1","Slot 2","Slot 3","Slot 4"]'::jsonb;
  elsif g.format = 'xi-aveugle' then
    titre := 'XI aveugle'; corps := 'À ton tour, place le joueur proposé dans un slot libre de ton XI.';
    select jsonb_agg('Slot ' || n) into slots from generate_series(1,11) n;
    items := emovie_soiree_tirage(g.univers, 1, 'joueur');
  elsif g.format = 'draft20' then
    titre := 'Draft 20'; corps := 'À ton tour, drafte un élément du pool dans un de tes slots 1 à 5.';
    slots := '["Slot 1","Slot 2","Slot 3","Slot 4","Slot 5"]'::jsonb;
    items := emovie_soiree_tirage(g.univers, 20);
  elsif g.format = 'classement-aveugle' then
    titre := 'Classement aveugle'; corps := 'Classe ces 5 éléments du plus fort au plus faible (force masquée) : envoie selection dans ton ordre.';
    slots := '["1","2","3","4","5"]'::jsonb;
    select jsonb_agg(x->>'id' order by (x->>'force')::int desc) into v_secret
      from jsonb_array_elements(items) x;
    v_secret := jsonb_build_object('ordre', v_secret);
  elsif g.format in ('compose5-stats','five-500-silhouettes','mercato','meilleur-five-dates') then
    titre := case g.format when 'compose5-stats' then 'Compose ton 5 (stats visibles)'
      when 'five-500-silhouettes' then 'Five 500 silhouettes'
      when 'mercato' then 'Mercato' else 'Meilleur five — dates' end;
    corps := case when g.format = 'meilleur-five-dates'
      then 'Choisis les 5 plus anciens parmi ces 10 (dates masquées).'
      else 'Choisis 5 éléments sans dépasser le plafond de valeur de jeu ' || (cfg->>'cap') || '.' end;
    if g.format = 'meilleur-five-dates' then
      select jsonb_agg(x->>'id') into v_secret from (
        select x from jsonb_array_elements(items) x
        order by (x->'meta'->>'annee')::int asc limit 5) s;
      v_secret := jsonb_build_object('selection_ideale', v_secret);
    end if;
  elsif g.format = 'five-mystere-autre' then
    -- 4 du même type + 1 autre type, même univers.
    select type into tag from emovie_soiree_entites where univers = g.univers
     group by type having count(*) >= 4 order by random() limit 1;
    items := emovie_soiree_tirage(g.univers, 4, tag);
    select jsonb_build_object('id', id, 'label', label, 'type', type, 'tags', to_jsonb(tags),
             'valeur_jeu', valeur_jeu, 'force', force, 'meta', meta) into intrus
      from emovie_soiree_entites where univers = g.univers and type <> tag
     order by random() limit 1;
    items := items || jsonb_build_array(intrus);
    select jsonb_agg(x order by random()) into items from jsonb_array_elements(items) x;
    select jsonb_agg(jsonb_build_object('valeur', x->>'id', 'label', x->>'label')) into options
      from jsonb_array_elements(items) x;
    v_secret := jsonb_build_object('bonne', intrus->>'id', 'bonne_label', intrus->>'label');
    titre := 'Five mystère — l’autre'; corps := 'Quatre se ressemblent, un est « l’autre ». Lequel ?';
  elsif g.format = 'pas-meme' then
    select t into tag from emovie_soiree_entites e, unnest(e.tags) t
     where e.univers = g.univers group by t having count(*) >= 3 order by random() limit 1;
    select coalesce(jsonb_agg(e), '[]'::jsonb) into items from (
      select jsonb_build_object('id', id, 'label', label, 'type', type, 'tags', to_jsonb(tags),
        'valeur_jeu', valeur_jeu, 'force', force, 'meta', meta) as e
      from emovie_soiree_entites where univers = g.univers and tag = any(tags)
      order by random() limit 3) s;
    select jsonb_build_object('id', id, 'label', label, 'type', type, 'tags', to_jsonb(tags),
             'valeur_jeu', valeur_jeu, 'force', force, 'meta', meta) into intrus
      from emovie_soiree_entites where univers = g.univers and not (tag = any(tags))
     order by random() limit 1;
    items := items || jsonb_build_array(intrus);
    select jsonb_agg(x order by random()) into items from jsonb_array_elements(items) x;
    select jsonb_agg(jsonb_build_object('valeur', x->>'id', 'label', x->>'label')) into options
      from jsonb_array_elements(items) x;
    v_secret := jsonb_build_object('bonne', intrus->>'id', 'bonne_label', intrus->>'label');
    titre := 'Pas le même'; corps := 'Lequel n’a PAS le point commun « ' || tag || ' » ?';
  elsif g.format = 'connexions' then
    a := items->0;
    select t into tag from unnest(array(select jsonb_array_elements_text(a->'tags'))) t
     where exists (select 1 from emovie_soiree_entites e
                    where e.univers = g.univers and e.id <> a->>'id' and t = any(e.tags))
     order by random() limit 1;
    select jsonb_build_object('id', id, 'label', label, 'type', type, 'tags', to_jsonb(tags),
             'valeur_jeu', valeur_jeu, 'force', force, 'meta', meta) into b
      from emovie_soiree_entites where univers = g.univers and id <> a->>'id' and tag = any(tags)
     order by random() limit 1;
    select coalesce(jsonb_agg(e), '[]'::jsonb) into options from (
      select jsonb_build_object('valeur', id, 'label', label) as e
      from emovie_soiree_entites where univers = g.univers and id not in (a->>'id', b->>'id')
        and not (tag = any(tags)) order by random() limit 3) s;
    options := options || jsonb_build_array(jsonb_build_object('valeur', b->>'id', 'label', b->>'label'));
    select jsonb_agg(x order by random()) into options from jsonb_array_elements(options) x;
    items := jsonb_build_array(a);
    v_secret := jsonb_build_object('bonne', b->>'id', 'bonne_label', b->>'label', 'tag', tag);
    titre := 'Connexions'; corps := 'Lequel est connecté à « ' || (a->>'label') || ' » par un point commun ?';
  elsif g.format = 'plus-titres-risque' then
    select coalesce(jsonb_agg(e), '[]'::jsonb) into items from (
      select jsonb_build_object('id', id, 'label', label, 'type', type, 'tags', to_jsonb(tags),
        'valeur_jeu', valeur_jeu, 'force', force, 'meta', meta) as e
      from emovie_soiree_entites where univers = 'football' and type = 'club'
        and (meta->>'titres') is not null order by random() limit 2) s;
    a := items->0; b := items->1;
    select jsonb_agg(jsonb_build_object('valeur', x->>'id', 'label', x->>'label')) into options
      from jsonb_array_elements(items) x;
    v_secret := jsonb_build_object('bonne',
      case when (a->'meta'->>'titres')::int >= (b->'meta'->>'titres')::int
           then a->>'id' else b->>'id' end,
      'bonne_label', case when (a->'meta'->>'titres')::int >= (b->'meta'->>'titres')::int
           then a->>'label' else b->>'label' end, 'risque', true);
    titre := 'Plus de titres — risque';
    corps := 'Qui a le plus de titres (palmarès app) ? Mise 0 à 50 points dans valeur : gagné si juste, perdu si faux.';
  elsif g.format = 'bracket-debat' then
    select jsonb_agg(jsonb_build_object('valeur', x->>'id', 'label', x->>'label')) into options
      from jsonb_array_elements(items) x;
    titre := 'Bracket débat'; corps := 'Vote pour celui qui doit avancer. Les votes pour le vainqueur marquent.';
  elsif g.format = 'pourcentage-ressemblance' then
    a := items->0; b := items->1;
    select round(100.0 * count(*) filter (where t = any(array(select jsonb_array_elements_text(b->'tags'))))
                 / greatest(1, (select count(distinct u) from unnest(
                     array(select jsonb_array_elements_text(a->'tags'))
                     || array(select jsonb_array_elements_text(b->'tags'))) u)))::int
      into i from unnest(array(select jsonb_array_elements_text(a->'tags'))) t;
    v_secret := jsonb_build_object('valeur', coalesce(i,0));
    titre := 'Pourcentage de ressemblance';
    corps := 'À quel pourcentage « ' || (a->>'label') || ' » et « ' || (b->>'label')
             || ' » se ressemblent-ils (tags communs, calcul serveur) ? 0 à 100.';
  elsif g.format = 'valeur-clubs' then
    a := items->0;
    v_secret := jsonb_build_object('valeur', (a->>'valeur_jeu')::int);
    titre := 'Valeur des clubs';
    corps := 'Estime la valeur de jeu eMovie de « ' || (a->>'label') || ' » (estimation de jeu, pas une valeur marchande).';
    items := jsonb_build_array(a - 'valeur_jeu' - 'force');
  elsif g.format = 'equipe-lettre' then
    select upper(left(label,1)) into lettre from emovie_soiree_entites
     where univers = g.univers group by 1 having count(*) >= 3 order by random() limit 1;
    v_secret := jsonb_build_object('lettre', lettre);
    items := '[]'::jsonb;
    titre := 'Équipe lettre'; corps := 'Cite un élément ' || g.univers || ' commençant par la lettre ' || lettre || '. Réponse unique = 100, doublon = 50.';
  elsif g.format = 'tirs-buts' then
    v_secret := jsonb_build_object('bonne', (array['gauche','centre','droite'])[1+floor(random()*3)::int]);
    options := '[{"valeur":"gauche","label":"Gauche"},{"valeur":"centre","label":"Centre"},{"valeur":"droite","label":"Droite"}]'::jsonb;
    items := '[]'::jsonb;
    titre := 'Tirs au but'; corps := 'Choisis ton côté : le gardien (serveur) plonge d’un côté v_secret. But = 100.';
  elsif g.format = 'imposteur-texte' then
    a := items->0; mot := a->>'label';
    imp := joueurs[1 + floor(random()*array_length(joueurs,1))::int];
    select jsonb_object_agg(j, case when j = imp then '???' else mot end)
      into secret_pour from unnest(joueurs) j;
    v_secret := jsonb_build_object('etape', 'texte', 'imposteur', imp, 'mot', mot);
    items := '[]'::jsonb;
    titre := 'Imposteur texte';
    corps := 'Écris un indice sur ton mot v_secret (visible dans secret_pour, pour toi seul). L’imposteur ne connaît pas le mot.';
  else
    titre := g.format; corps := 'À toi de jouer.';
  end if;

  v_prompt := jsonb_build_object(
    'id', gen_random_uuid()::text,
    'joueur_id', case when coalesce((cfg->>'tour')::boolean,false) then joueurs[1] else null end,
    'kind', cfg->>'kind', 'titre', titre, 'corps', corps,
    'options', options,
    'items', emovie_soiree_items_publics(items, coalesce((cfg->>'masquer')::boolean,false)),
    'slots', slots, 'budget', (cfg->>'budget')::int, 'secret_pour', secret_pour);
  -- Le v_secret garde les items complets (force/valeur) pour la résolution.
  v_secret := v_secret || jsonb_build_object('items', items, 'cfg', cfg);
  update emovie_soiree_parties set prompt = v_prompt, secret = v_secret,
    collections = case when coalesce((cfg->>'tour')::boolean,false)
                       then '{}'::jsonb else collections end,
    reponses = '{}'::jsonb, revelation = null, phase = 'prompt',
    prompt_seq = prompt_seq + 1, updated_at = now()
   where room_id = p_room;
end $$;

-- Résolution de la manche : scores serveur, révélation publique.
create or replace function public.emovie_soiree_resoudre(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  g emovie_soiree_parties; cfg jsonb; kind text; joueurs text[]; j text;
  act jsonb; pts int; details jsonb := '{}'::jsonb; v_scores jsonb; v_budgets jsonb;
  gagnant text; meilleur numeric; total int; sel text[]; item jsonb; v numeric;
  compte jsonb; cible text; maxvotes int; texte_norm text; ok boolean;
begin
  select * into g from emovie_soiree_parties where room_id = p_room for update;
  if not found or g.phase <> 'prompt' then return; end if;
  cfg := g.secret->'cfg'; kind := cfg->>'kind';
  if g.format = 'imposteur-texte' and coalesce(g.secret->>'etape','') = 'vote' then kind := 'vote'; end if;
  v_scores := g.scores; v_budgets := g.budgets;
  select array_agg(x) into joueurs from jsonb_array_elements_text(g.joueurs) x;

  if g.format = 'imposteur-texte' and coalesce(g.secret->>'etape','') = 'texte' then
    update emovie_soiree_parties
       set secret = secret || jsonb_build_object('etape','vote','textes',
             (select coalesce(jsonb_object_agg(k, coalesce(val->>'texte','')), '{}'::jsonb)
                from jsonb_each(g.reponses) as t(k,val)))
     where room_id = p_room;
    perform emovie_soiree_generer(p_room);
    return;
  end if;

  foreach j in array joueurs loop
    act := g.reponses->j; pts := 0;
    if kind = 'choix' and act is not null then
      if act->>'choix' = g.secret->>'bonne' then
        pts := case when coalesce((g.secret->>'risque')::boolean,false)
                    then least(50, greatest(0, coalesce((act->>'valeur')::int,0))) else 100 end;
      elsif coalesce((g.secret->>'risque')::boolean,false) then
        pts := -least(50, greatest(0, coalesce((act->>'valeur')::int,0)));
      end if;
    elsif kind = 'nombre' and act is not null and (act->>'valeur') is not null then
      v := abs((act->>'valeur')::numeric - (g.secret->>'valeur')::numeric);
      pts := greatest(0, 100 - round(v * case when g.format='pourcentage-ressemblance'
                                              then 2 else 0.5 end))::int;
    elsif kind = 'select' and act is not null then
      select array_agg(x) into sel from jsonb_array_elements_text(coalesce(act->'selection','[]'::jsonb)) x;
      if g.format = 'meilleur-five-dates' then
        select count(*) * 20 into pts from unnest(coalesce(sel,'{}')) s
         where s in (select jsonb_array_elements_text(g.secret->'selection_ideale'));
      else
        select coalesce(sum((x->>'valeur_jeu')::int),0), coalesce(sum((x->>'force')::int),0)
          into total, pts from jsonb_array_elements(g.secret->'items') x
         where x->>'id' = any(coalesce(sel,'{}'));
        pts := case when total <= (cfg->>'cap')::int then round(pts/5.0)::int else 0 end;
      end if;
    elsif kind = 'assign' and coalesce((cfg->>'simultane')::boolean,false) and act is not null then
      select coalesce(sum(case when s.arr[n] = (g.secret->'ordre'->>(n-1)) then 20 else 0 end),0)
        into pts from (select array_agg(x) as arr from jsonb_array_elements_text(
          coalesce(act->'selection','[]'::jsonb)) x) s, generate_series(1,5) n;
    elsif kind = 'assign' then
      -- Draft / XI : force totale de la collection du joueur.
      select coalesce(round(sum(e.force)/10.0),0)::int into pts
        from jsonb_each_text(coalesce(g.collections->j,'{}'::jsonb)) c(slot,item_id)
        join emovie_soiree_entites e on e.id = c.item_id;
    elsif kind = 'texte' and coalesce((cfg->>'lettre')::boolean,false) and act is not null then
      texte_norm := emovie_soiree_norm(act->>'texte');
      select exists (select 1 from emovie_soiree_entites e
                      where e.univers = g.univers
                        and upper(left(e.label,1)) = g.secret->>'lettre'
                        and emovie_soiree_norm(e.label) = texte_norm) into ok;
      if ok then
        select count(*) into total from jsonb_each(g.reponses) t(k,val)
         where emovie_soiree_norm(val->>'texte') = texte_norm;
        pts := case when total > 1 then 50 else 100 end;
      end if;
    end if;
    if kind not in ('bid','vote') then
      details := details || jsonb_build_object(j, pts);
      v_scores := jsonb_set(v_scores, array[j], to_jsonb(coalesce((v_scores->>j)::int,0) + pts));
    end if;
  end loop;

  if kind = 'bid' then
    gagnant := null; meilleur := -1;
    foreach j in array joueurs loop
      act := g.reponses->j;
      if act is not null and (act->>'bid') is not null
         and (act->>'bid')::int <= coalesce((v_budgets->>j)::int, (cfg->>'budget')::int)
         and (act->>'bid')::int > meilleur then
        meilleur := (act->>'bid')::int; gagnant := j;
      end if;
    end loop;
    foreach j in array joueurs loop details := details || jsonb_build_object(j, 0); end loop;
    if gagnant is not null then
      select coalesce(round(sum((x->>'force')::int)/10.0),0)::int into pts
        from jsonb_array_elements(g.secret->'items') x;
      details := jsonb_set(details, array[gagnant], to_jsonb(pts));
      v_scores := jsonb_set(v_scores, array[gagnant],
        to_jsonb(coalesce((v_scores->>gagnant)::int,0) + pts));
      v_budgets := jsonb_set(v_budgets, array[gagnant],
        to_jsonb(coalesce((v_budgets->>gagnant)::int,(cfg->>'budget')::int) - meilleur::int));
      -- Le lot rejoint la collection du gagnant (slots si définis).
      update emovie_soiree_parties set collections = jsonb_set(collections, array[gagnant],
        coalesce(collections->gagnant,'{}'::jsonb) || coalesce((
          select jsonb_object_agg('lot-' || g.manche || '-' || n, g.secret->'items'->(n-1)->>'id')
            from generate_series(1, jsonb_array_length(g.secret->'items')) n), '{}'::jsonb))
       where room_id = p_room;
    end if;
  elsif kind = 'vote' then
    select coalesce(jsonb_object_agg(cbl, n), '{}'::jsonb) into compte from (
      select val->>'choix' as cbl, count(*) as n from jsonb_each(g.reponses) t(k,val)
       where val->>'choix' is not null group by 1) s;
    select key, value::int into cible, maxvotes from jsonb_each_text(compte)
     order by value::int desc, key limit 1;
    foreach j in array joueurs loop
      act := g.reponses->j; pts := 0;
      if g.format = 'imposteur-texte' then
        if cible = g.secret->>'imposteur' and j <> g.secret->>'imposteur' then pts := 100;
        elsif cible is distinct from g.secret->>'imposteur' and j = g.secret->>'imposteur' then pts := 150;
        end if;
      elsif act is not null and act->>'choix' = cible then pts := 50;
      end if;
      details := details || jsonb_build_object(j, pts);
      v_scores := jsonb_set(v_scores, array[j], to_jsonb(coalesce((v_scores->>j)::int,0) + pts));
    end loop;
  end if;

  update emovie_soiree_parties set phase = 'revelation', scores = v_scores, budgets = v_budgets,
    revelation = jsonb_build_object(
      'manche', g.manche,
      'bonne', g.secret->'bonne_label',
      'valeur', g.secret->'valeur',
      'mot', case when g.format='imposteur-texte' then g.secret->'mot' end,
      'imposteur', case when g.format='imposteur-texte' then g.secret->'imposteur' end,
      'ordre', g.secret->'ordre',
      'selection_ideale', g.secret->'selection_ideale',
      'gagnant_enchere', gagnant,
      'votes', compte,
      'points', details,
      'reponses', g.reponses),
    updated_at = now()
   where room_id = p_room;
end $$;

-- État public : secret_pour filtré pour l'appelant, budget = le sien.
create or replace function public.emovie_soiree_etat_json(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g emovie_soiree_parties; prompt jsonb;
begin
  select * into g from emovie_soiree_parties where room_id = p_room;
  if not found then
    return jsonb_build_object('format', null, 'univers', null, 'phase', 'aucune',
      'manche', 0, 'manches', 0, 'prompt', null, 'joueurs', '[]'::jsonb,
      'revelation', null, 'serveur_ms', (extract(epoch from now())*1000)::bigint);
  end if;
  prompt := g.prompt;
  if prompt is not null then
    prompt := jsonb_set(prompt, '{secret_pour}',
      coalesce(prompt->'secret_pour'->auth.uid()::text, 'null'::jsonb));
    if (g.secret->'cfg'->>'budget') is not null then
      prompt := jsonb_set(prompt, '{budget}',
        to_jsonb(coalesce((g.budgets->>auth.uid()::text)::int,
                          (g.secret->'cfg'->>'budget')::int)));
    end if;
  end if;
  return jsonb_build_object(
    'format', g.format, 'univers', g.univers, 'phase', g.phase,
    'manche', g.manche, 'manches', g.manches, 'prompt', prompt,
    'joueurs', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.user_id, 'pseudo', p.pseudo,
        'score', coalesce((g.scores->>p.user_id::text)::int, 0),
        'a_repondu', g.reponses ? p.user_id::text) order by p.joined_at), '[]'::jsonb)
      from qiduel_room_players p
      where p.room_id = p_room and p.user_id::text in
        (select jsonb_array_elements_text(g.joueurs))),
    'revelation', g.revelation,
    'serveur_ms', (extract(epoch from now())*1000)::bigint);
end $$;

-- ---------- RPC publiques ----------
-- Démarrage / revanche : hôte seulement, remplace toute partie soirée du salon.
create or replace function public.emovie_soiree_demarrer(
  p_room uuid, p_format text, p_univers text, p_manches int default 5)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; cfg jsonb; joueurs jsonb; n int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then raise exception 'Action réservée à l’hôte.'; end if;
  if r.game_id <> 'soiree' then raise exception 'Ce salon n’est pas un salon Soirée.'; end if;
  if r.status in ('ferme','expire') then raise exception 'Salon fermé : la partie a commencé ou l’hôte l’a fermé.'; end if;
  cfg := emovie_soiree_config(p_format, p_univers);  -- lève si format masqué
  if cfg is null then raise exception 'Format soirée inconnu : %.', p_format; end if;
  if p_manches is null or p_manches < 1 or p_manches > 20 then
    raise exception 'Manches : entre 1 et 20.'; end if;
  select coalesce(jsonb_agg(user_id::text order by joined_at), '[]'::jsonb), count(*)
    into joueurs, n from qiduel_room_players
   where room_id = p_room and connection <> 'parti' and role <> 'spectateur';
  if n < greatest(2, least(r.players_min, r.players_max)) then
    raise exception 'Soirée : il faut au moins % joueurs présents.',
      greatest(2, least(r.players_min, r.players_max));
  end if;
  -- Premier lancement (lobby) : tout le monde prêt, comme l'écran client.
  -- La revanche (salon déjà en-cours) n'est pas bloquée par les prêts.
  if r.status = 'lobby' and exists (
      select 1 from qiduel_room_players
       where room_id = p_room and connection <> 'parti'
         and role <> 'spectateur' and user_id <> r.host_user
         and not ready) then
    raise exception 'Tous les joueurs doivent se déclarer prêts avant le lancement.';
  end if;
  if p_format = 'imposteur-texte' and n < 3 then
    raise exception 'Imposteur texte : il faut au moins 3 joueurs présents.'; end if;
  if (select count(*) from emovie_soiree_entites where univers = p_univers) < 20 then
    raise exception 'Pas assez d’entités % côté serveur.', p_univers; end if;
  if r.status = 'lobby' then
    update qiduel_rooms set status = 'en-cours', last_activity = now() where id = p_room;
  end if;
  delete from emovie_soiree_actions where room_id = p_room;
  insert into emovie_soiree_parties(room_id, format, univers, phase, manche, manches,
      scores, budgets, collections, joueurs, prompt_seq)
  values (p_room, p_format, p_univers, 'prompt', 1, p_manches,
    (select jsonb_object_agg(x, 0) from jsonb_array_elements_text(joueurs) x),
    case when (cfg->>'budget') is not null
         then (select jsonb_object_agg(x, (cfg->>'budget')::int)
                 from jsonb_array_elements_text(joueurs) x)
         else '{}'::jsonb end,
    '{}'::jsonb, joueurs, 0)
  on conflict (room_id) do update set
    format = excluded.format, univers = excluded.univers, phase = 'prompt',
    manche = 1, manches = excluded.manches, prompt = null, secret = '{}'::jsonb,
    reponses = '{}'::jsonb, scores = excluded.scores, budgets = excluded.budgets,
    collections = '{}'::jsonb, joueurs = excluded.joueurs, revelation = null,
    prompt_seq = 0, updated_at = now();
  perform emovie_soiree_generer(p_room);
  perform qiduel_system_msg(p_room, 'Soirée ' || p_format || ' (' || p_univers || ') lancée');
  perform qiduel_touch(p_room);
  return emovie_soiree_etat_json(p_room);
end $$;

create or replace function public.emovie_soiree_etat(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not qiduel_is_member(p_room) then
    raise exception 'Salon introuvable : vérifie le code.'; end if;
  return emovie_soiree_etat_json(p_room);
end $$;

-- Action d'un joueur : {prompt_id,type,valeur,choix,slot,bid,texte,selection}.
-- Idempotente par prompt+joueur ; tour vérifié via auth.uid() quand le
-- prompt désigne un joueur ; aucun score client accepté.
create or replace function public.emovie_soiree_agir(p_room uuid, p_action jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g emovie_soiree_parties; cfg jsonb; kind text; moi text := auth.uid()::text;
  joueurs text[]; attendu int; recus int; item_id text; slot text; suivant text;
  libres int; j text; insere int; i int;
begin
  if auth.uid() is null or not qiduel_is_member(p_room) then
    raise exception 'Salon introuvable : vérifie le code.'; end if;
  select * into g from emovie_soiree_parties where room_id = p_room for update;
  if not found then raise exception 'Aucune soirée en cours dans ce salon.'; end if;
  if g.phase <> 'prompt' then raise exception 'Pas de prompt en attente (phase %).', g.phase; end if;
  if p_action->>'prompt_id' is distinct from g.prompt->>'id' then
    raise exception 'Prompt périmé : recharge l’état de la soirée.'; end if;
  select array_agg(x) into joueurs from jsonb_array_elements_text(g.joueurs) x;
  if not (moi = any(joueurs)) then raise exception 'Tu n’es pas joueur de cette soirée.'; end if;
  if (g.prompt->>'joueur_id') is not null and g.prompt->>'joueur_id' <> moi then
    raise exception 'Ce n’est pas ton tour.'; end if;
  cfg := g.secret->'cfg'; kind := cfg->>'kind';
  if g.format = 'imposteur-texte' and coalesce(g.secret->>'etape','') = 'vote' then kind := 'vote'; end if;
  if (p_action->>'type') is not null and p_action->>'type' <> kind then
    raise exception 'Action % attendue pour ce prompt.', kind; end if;

  -- Validations par kind (le serveur tranche, le client propose).
  if kind = 'bid' then
    if (p_action->>'bid') is null or (p_action->>'bid')::int < 0
       or (p_action->>'bid')::int > coalesce((g.budgets->>moi)::int, (cfg->>'budget')::int) then
      raise exception 'Enchère invalide ou supérieure à ton budget restant.'; end if;
  elsif kind in ('choix','vote') then
    if not exists (select 1 from jsonb_array_elements(g.prompt->'options') o
                    where o->>'valeur' = p_action->>'choix') then
      raise exception 'Choix hors des options proposées.'; end if;
    if kind = 'choix' and coalesce((g.secret->>'risque')::boolean,false)
       and ((p_action->>'valeur') is null or (p_action->>'valeur')::int < 0
            or (p_action->>'valeur')::int > 50) then
      raise exception 'Mise risque : entre 0 et 50.'; end if;
  elsif kind = 'nombre' then
    if (p_action->>'valeur') is null
       or (p_action->>'valeur')::numeric < (cfg->>'min')::numeric
       or (p_action->>'valeur')::numeric > (cfg->>'max')::numeric then
      raise exception 'Nombre hors limites (% à %).', cfg->>'min', cfg->>'max'; end if;
  elsif kind = 'texte' then
    if char_length(trim(coalesce(p_action->>'texte',''))) not between 1 and 80 then
      raise exception 'Texte : entre 1 et 80 caractères.'; end if;
    if g.format = 'imposteur-texte' and moi <> g.secret->>'imposteur'
       and emovie_soiree_norm(p_action->>'texte') like '%' || emovie_soiree_norm(g.secret->>'mot') || '%' then
      raise exception 'Ton indice ne doit pas contenir le mot secret.'; end if;
  elsif kind = 'select' or (kind = 'assign' and coalesce((cfg->>'simultane')::boolean,false)) then
    if jsonb_array_length(coalesce(p_action->'selection','[]'::jsonb))
         <> coalesce((cfg->>'choisir')::int, (cfg->>'items')::int) then
      raise exception 'Sélection : exactement % éléments.',
        coalesce((cfg->>'choisir')::int, (cfg->>'items')::int); end if;
    if exists (select 1 from jsonb_array_elements_text(p_action->'selection') s
                where not exists (select 1 from jsonb_array_elements(g.secret->'items') x
                                   where x->>'id' = s)) then
      raise exception 'Sélection hors des éléments proposés.'; end if;
    if (select count(distinct s) from jsonb_array_elements_text(p_action->'selection') s)
         <> jsonb_array_length(p_action->'selection') then
      raise exception 'Sélection : pas de doublon.'; end if;
  elsif kind = 'assign' then
    item_id := p_action->>'choix'; slot := p_action->>'slot';
    if not exists (select 1 from jsonb_array_elements(g.prompt->'items') x
                    where x->>'id' = item_id) then
      raise exception 'Élément hors du pool proposé.'; end if;
    if not exists (select 1 from jsonb_array_elements_text(g.prompt->'slots') s where s = slot) then
      raise exception 'Slot inconnu.'; end if;
    if coalesce(g.collections->moi,'{}'::jsonb) ? slot then
      raise exception 'Slot déjà rempli dans ta collection.'; end if;
  end if;

  insert into emovie_soiree_actions(room_id, prompt_id, user_id, action)
  values (p_room, g.prompt->>'id', auth.uid(), p_action - 'score' - 'points')
  on conflict (room_id, prompt_id, user_id) do nothing;
  get diagnostics insere = row_count;
  if insere = 0 then return emovie_soiree_etat_json(p_room); end if; -- déjà comptée

  if kind = 'assign' and coalesce((cfg->>'tour')::boolean,false) then
    update emovie_soiree_parties set
      collections = jsonb_set(collections, array[moi],
        coalesce(collections->moi,'{}'::jsonb) || jsonb_build_object(slot, item_id)),
      reponses = reponses || jsonb_build_object(moi, p_action),
      updated_at = now()
     where room_id = p_room returning * into g;
    -- Joueur suivant avec un slot libre (ordre du snapshot, cyclique).
    suivant := null;
    for i in 1..array_length(joueurs,1) loop
      j := joueurs[1 + ((array_position(joueurs, moi) - 1 + i) % array_length(joueurs,1))];
      select (cfg->>'slots')::int - count(*) into libres
        from jsonb_each_text(coalesce(g.collections->j,'{}'::jsonb));
      if libres > 0 then suivant := j; exit; end if;
    end loop;
    if suivant is null then
      perform emovie_soiree_resoudre(p_room);
    else
      -- Nouveau prompt de tour : pool réduit (draft) ou nouvel élément (XI).
      update emovie_soiree_parties set prompt = jsonb_set(
          jsonb_set(prompt, '{id}', to_jsonb(gen_random_uuid()::text)),
          '{joueur_id}', to_jsonb(suivant)),
        prompt_seq = prompt_seq + 1, updated_at = now()
       where room_id = p_room returning * into g;
      if g.format = 'draft20' then
        update emovie_soiree_parties set prompt = jsonb_set(prompt, '{items}',
          coalesce((select jsonb_agg(x) from jsonb_array_elements(prompt->'items') x
                     where x->>'id' <> item_id), '[]'::jsonb))
         where room_id = p_room;
      elsif g.format = 'xi-aveugle' then
        update emovie_soiree_parties set
          prompt = jsonb_set(prompt, '{items}',
            emovie_soiree_items_publics(
              emovie_soiree_tirage(g.univers, 1, 'joueur'), false))
         where room_id = p_room;
      end if;
    end if;
    perform qiduel_touch(p_room);
    return emovie_soiree_etat_json(p_room);
  end if;

  update emovie_soiree_parties set
    reponses = reponses || jsonb_build_object(moi, p_action), updated_at = now()
   where room_id = p_room returning * into g;
  attendu := array_length(joueurs,1);
  select count(*) into recus from jsonb_object_keys(g.reponses);
  if recus >= attendu then perform emovie_soiree_resoudre(p_room); end if;
  perform qiduel_touch(p_room);
  return emovie_soiree_etat_json(p_room);
end $$;

-- Forcer (hôte) : résout le prompt en cours avec les réponses reçues, ou
-- passe de la révélation à la manche suivante / à la fin.
create or replace function public.emovie_soiree_forcer(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_soiree_parties;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then raise exception 'Action réservée à l’hôte.'; end if;
  select * into g from emovie_soiree_parties where room_id = p_room for update;
  if not found then raise exception 'Aucune soirée en cours dans ce salon.'; end if;
  if g.phase = 'prompt' then
    perform emovie_soiree_resoudre(p_room);
  elsif g.phase = 'revelation' then
    if g.manche >= g.manches then
      update emovie_soiree_parties set phase = 'termine', prompt = null, updated_at = now()
       where room_id = p_room;
      perform qiduel_system_msg(p_room, 'Soirée terminée — revanche via un nouveau démarrage');
    else
      update emovie_soiree_parties set manche = manche + 1, secret = '{}'::jsonb,
        updated_at = now() where room_id = p_room;
      perform emovie_soiree_generer(p_room);
    end if;
  end if;
  perform qiduel_touch(p_room);
  return emovie_soiree_etat_json(p_room);
end $$;

-- ---------- Droits : RPC publiques aux connectés, helpers fermés ----------
revoke all on function public.emovie_soiree_norm(text),
  public.emovie_soiree_config(text,text),
  public.emovie_soiree_tirage(text,int,text,boolean),
  public.emovie_soiree_items_publics(jsonb,boolean),
  public.emovie_soiree_generer(uuid),
  public.emovie_soiree_resoudre(uuid),
  public.emovie_soiree_etat_json(uuid)
  from public, anon, authenticated;
revoke all on function public.emovie_soiree_demarrer(uuid,text,text,int),
  public.emovie_soiree_etat(uuid),
  public.emovie_soiree_agir(uuid,jsonb),
  public.emovie_soiree_forcer(uuid)
  from public, anon;
grant execute on function public.emovie_soiree_demarrer(uuid,text,text,int),
  public.emovie_soiree_etat(uuid),
  public.emovie_soiree_agir(uuid,jsonb),
  public.emovie_soiree_forcer(uuid)
  to authenticated;

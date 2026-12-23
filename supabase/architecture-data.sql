-- eMovie : The Game — architecture data des 300 jeux (étape 1, 2026-12-23)
-- Schéma emovie_data : moteurs, variantes, entités vérifiées, médias licenciés,
-- items de question sourcés. Idempotent. Aucun secret, aucun seed d'entités
-- anime/cinéma (rien de fabriqué). Ne modifie ni l'app ni les tables de partie
-- existantes (emovie_moteur_*). À appliquer manuellement dans le SQL Editor
-- Supabase si/quand l'étape suivante est décidée.
-- Règle d'accès : RLS partout, aucun accès direct anon/authenticated ;
-- service_role + RPC de partie uniquement (la réponse ne descend pas au client).

create schema if not exists emovie_data;
create extension if not exists pgcrypto;

-- ---------- moteurs M01-M20 ----------
create table if not exists emovie_data.engines (
  code text primary key check (code ~ '^M(0[1-9]|1[0-9]|20)$'),
  name text not null,
  interaction text not null,
  description text not null,
  scoring_text text not null,
  min_verified_items int not null default 30 check (min_verified_items >= 1),
  min_distinct_answers int not null default 12 check (min_distinct_answers >= 1),
  media_required boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 300 variantes (noms/statuts actuels de catalogue300.js) ----------
create table if not exists emovie_data.game_variants (
  code text primary key check (code ~ '^[FAC][0-9]{3}$'),
  universe text not null check (universe in ('football','anime','cinema')),
  engine_code text not null references emovie_data.engines(code),
  variant_index int not null check (variant_index between 1 and 5),
  name text not null,
  subject text,
  description text not null,
  status_local text not null check (status_local in ('local','masquee')),
  status_online text not null check (status_online in ('online','branchement','masquee')),
  reason_local text,
  reason_online text,
  threshold_override jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Le numéro détermine le moteur : 001-005 -> M01, ..., 096-100 -> M20.
  check (engine_code = 'M' || lpad(ceil(substring(code from 2)::int / 5.0)::int::text, 2, '0')),
  check (variant_index = ((substring(code from 2)::int - 1) % 5) + 1),
  check ((substring(code from 1 for 1) = 'F') = (universe = 'football')),
  check ((substring(code from 1 for 1) = 'A') = (universe = 'anime')),
  check ((substring(code from 1 for 1) = 'C') = (universe = 'cinema')),
  check (status_online <> 'online' or status_local = 'local')
);
create index if not exists game_variants_engine_idx on emovie_data.game_variants(engine_code);
create index if not exists game_variants_status_idx on emovie_data.game_variants(status_local, status_online);

-- ---------- sources de faits ----------
create table if not exists emovie_data.data_sources (
  id text primary key,
  name text not null,
  url text,
  terms_url text,
  attribution_text text,
  notes text,
  checked_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- entités ----------
create table if not exists emovie_data.entities (
  id uuid primary key default gen_random_uuid(),
  canonical_id text not null unique check (canonical_id ~ '^[FAC]\.[a-z_]+\.[a-z0-9][a-z0-9-]*$'),
  universe text not null check (universe in ('football','anime','cinema')),
  entity_type text not null,
  canonical_name text not null,
  locale text not null default 'fr',
  attributes jsonb not null default '{}'::jsonb,
  external_ids jsonb not null default '{}'::jsonb,
  as_of date,
  source_ref text,
  checked_at timestamptz,
  is_verified boolean not null default false,
  status text not null default 'active' check (status in ('active','merged','retired')),
  merged_into_id uuid references emovie_data.entities(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not is_verified or (source_ref is not null and checked_at is not null)),
  check (status <> 'merged' or merged_into_id is not null),
  check (
    (universe = 'football' and entity_type in ('player','coach','club','national_team','stadium','competition','country','trophy','match','position')) or
    (universe = 'anime' and entity_type in ('character','work','power','technique','organization','arc','studio','author','place','weapon')) or
    (universe = 'cinema' and entity_type in ('film','series','character','actor','director','studio','genre','saga','platform','award'))
  )
);
create index if not exists entities_universe_type_idx on emovie_data.entities(universe, entity_type) where status = 'active';
create index if not exists entities_external_ids_idx on emovie_data.entities using gin (external_ids);

-- ---------- alias (un alias peut être ambigu : pas d'unicité globale) ----------
create table if not exists emovie_data.entity_aliases (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references emovie_data.entities(id) on delete cascade,
  alias text not null,
  normalized_alias text not null,
  locale text not null default 'fr',
  alias_kind text not null default 'short' check (alias_kind in
    ('canonical','short','nickname','translated','former_name','initials','romanization','spelling_variant')),
  is_ambiguous boolean not null default false,
  valid_from date,
  valid_to date,
  source_ref text,
  created_at timestamptz not null default now(),
  unique (entity_id, normalized_alias, locale, alias_kind),
  check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
create index if not exists entity_aliases_norm_idx on emovie_data.entity_aliases(normalized_alias);

-- ---------- relations typées et datées ----------
create table if not exists emovie_data.entity_relations (
  id uuid primary key default gen_random_uuid(),
  from_entity_id uuid not null references emovie_data.entities(id) on delete cascade,
  to_entity_id uuid not null references emovie_data.entities(id) on delete cascade,
  relation_type text not null,
  role text,
  ordinal int,
  valid_from date,
  valid_to date,
  source_ref text,
  checked_at timestamptz,
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  check (from_entity_id <> to_entity_id),
  check (valid_to is null or valid_from is null or valid_to >= valid_from),
  check (not is_verified or (source_ref is not null and checked_at is not null))
);
create index if not exists entity_relations_from_idx on emovie_data.entity_relations(from_entity_id, relation_type);
create index if not exists entity_relations_to_idx on emovie_data.entity_relations(to_entity_id, relation_type);

-- ---------- faits numériques datés (M04/M05/M10/M18...) ----------
create table if not exists emovie_data.entity_attributes (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references emovie_data.entities(id) on delete cascade,
  attribute_key text not null,
  value_numeric numeric not null,
  unit text,
  scope text not null default '',
  as_of date not null,
  source_ref text,
  checked_at timestamptz,
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  unique (entity_id, attribute_key, scope, as_of),
  check (not is_verified or (source_ref is not null and checked_at is not null))
);
create index if not exists entity_attributes_key_idx on emovie_data.entity_attributes(attribute_key, as_of);

-- ---------- licences d'assets ----------
create table if not exists emovie_data.asset_licenses (
  id uuid primary key default gen_random_uuid(),
  rights_holder text,
  license_type text not null check (license_type in
    ('owned','cc0','cc_by','cc_by_sa','licensed_commercial','fan_tolerated_unlicensed','unknown')),
  source_name text,
  source_url text,
  attribution_text text,
  territory text,
  commercial_use boolean not null default false,
  derivatives_allowed boolean not null default false,
  valid_from date,
  valid_to date,
  evidence_url text,
  takedown_contact text,
  status text not null default 'active' check (status in ('active','expired','revoked','takedown')),
  created_at timestamptz not null default now(),
  check (valid_to is null or valid_from is null or valid_to >= valid_from)
);

-- ---------- médias (fichiers Storage/CDN + métadonnées) ----------
create table if not exists emovie_data.media_assets (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid references emovie_data.entities(id) on delete set null,
  license_id uuid references emovie_data.asset_licenses(id),
  asset_kind text not null check (asset_kind in
    ('portrait','logo','poster','still','jersey','stadium','object','silhouette',
     'audio_opening','audio_ending','audio_quote','audio_anthem','audio_sfx','fallback_tile')),
  bucket text not null check (bucket in
    ('emovie-media-staging','emovie-media-private','emovie-media-public','emovie-fallbacks')),
  storage_path text not null,
  mime_type text,
  bytes bigint check (bytes is null or bytes >= 0),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  width int check (width is null or width > 0),
  height int check (height is null or height > 0),
  duration_ms int check (duration_ms is null or duration_ms > 0),
  codec text,
  alt_text text,
  focal_x numeric check (focal_x is null or (focal_x >= 0 and focal_x <= 1)),
  focal_y numeric check (focal_y is null or (focal_y >= 0 and focal_y <= 1)),
  dominant_color text,
  blurhash text,
  transformations jsonb not null default '{}'::jsonb,
  status text not null default 'staging' check (status in ('staging','verified','retired','takedown')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket, storage_path)
);
create index if not exists media_assets_entity_idx on emovie_data.media_assets(entity_id, asset_kind);
create unique index if not exists media_assets_sha256_idx on emovie_data.media_assets(sha256) where sha256 is not null;

-- Médias réellement publiables online : licence claire, active, non expirée.
create or replace view emovie_data.publishable_media_assets as
select m.*
from emovie_data.media_assets m
join emovie_data.asset_licenses l on l.id = m.license_id
where m.status = 'verified'
  and l.status = 'active'
  and l.license_type in ('owned','cc0','cc_by','cc_by_sa','licensed_commercial')
  and (l.valid_to is null or l.valid_to >= current_date);

-- ---------- items de question (manches prêtes, réponse côté serveur) ----------
create table if not exists emovie_data.question_items (
  id uuid primary key default gen_random_uuid(),
  variant_code text not null references emovie_data.game_variants(code),
  engine_code text not null references emovie_data.engines(code),
  universe text not null check (universe in ('football','anime','cinema')),
  locale text not null default 'fr',
  difficulty text check (difficulty in ('facile','normal','expert')),
  prompt jsonb not null default '{}'::jsonb,
  public_payload jsonb not null default '{}'::jsonb,
  answer_payload jsonb not null default '{}'::jsonb,
  answer_entity_id uuid references emovie_data.entities(id),
  answer_key text,
  entity_ids jsonb not null default '[]'::jsonb,
  media_asset_id uuid references emovie_data.media_assets(id),
  as_of date,
  source_ref text,
  source_url text,
  checked_at timestamptz,
  is_verified boolean not null default false,
  verification_method text,
  status text not null default 'draft' check (status in ('draft','verified','retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'verified' or is_verified),
  check (not is_verified or (source_ref is not null and length(trim(source_ref)) > 0 and checked_at is not null))
);
create index if not exists question_items_variant_idx
  on emovie_data.question_items(variant_code) where status = 'verified' and is_verified;
create index if not exists question_items_answer_idx on emovie_data.question_items(answer_entity_id);

-- ---------- vue seuil : une variante est-elle démasquable ? ----------
-- Signale, ne publie pas : le passage local/online reste une décision explicite
-- (et, pour l'online, une preuve par tests API réels).
create or replace view emovie_data.variant_readiness as
with items as (
  select variant_code,
         count(*) as verified_items,
         count(distinct coalesce(answer_entity_id::text, answer_key)) as distinct_answers,
         count(distinct media_asset_id) filter (where media_asset_id is not null) as items_with_media
  from emovie_data.question_items
  where status = 'verified' and is_verified
  group by variant_code
),
media as (
  select q.variant_code, count(distinct q.media_asset_id) as licensed_media
  from emovie_data.question_items q
  join emovie_data.publishable_media_assets p on p.id = q.media_asset_id
  where q.status = 'verified' and q.is_verified
  group by q.variant_code
)
select
  v.code, v.name, v.universe, v.engine_code, v.status_local, v.status_online,
  coalesce(i.verified_items, 0) as verified_items,
  coalesce(i.distinct_answers, 0) as distinct_answers,
  coalesce(md.licensed_media, 0) as licensed_media,
  e.min_verified_items, e.min_distinct_answers, e.media_required,
  (coalesce(i.verified_items, 0) >= e.min_verified_items
   and coalesce(i.distinct_answers, 0) >= e.min_distinct_answers
   and (not e.media_required or coalesce(md.licensed_media, 0) >= e.min_verified_items)
  ) as meets_threshold,
  array_remove(array[
    case when coalesce(i.verified_items, 0) < e.min_verified_items
      then 'items vérifiés ' || coalesce(i.verified_items, 0) || '/' || e.min_verified_items end,
    case when coalesce(i.distinct_answers, 0) < e.min_distinct_answers
      then 'réponses distinctes ' || coalesce(i.distinct_answers, 0) || '/' || e.min_distinct_answers end,
    case when e.media_required and coalesce(md.licensed_media, 0) < e.min_verified_items
      then 'médias licenciés ' || coalesce(md.licensed_media, 0) || '/' || e.min_verified_items end
  ], null) as blocking_reasons
from emovie_data.game_variants v
join emovie_data.engines e on e.code = v.engine_code
left join items i on i.variant_code = v.code
left join media md on md.variant_code = v.code;

-- ---------- updated_at ----------
create or replace function emovie_data.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
do $$
declare t text;
begin
  foreach t in array array['engines','game_variants','entities','media_assets','question_items'] loop
    execute format('drop trigger if exists %I_touch on emovie_data.%I', t, t);
    execute format('create trigger %I_touch before update on emovie_data.%I
                    for each row execute function emovie_data.touch_updated_at()', t, t);
  end loop;
end $$;

-- ---------- accès : RLS partout, service_role uniquement ----------
do $$
declare t text;
begin
  foreach t in array array['engines','game_variants','data_sources','entities','entity_aliases',
    'entity_relations','entity_attributes','asset_licenses','media_assets','question_items'] loop
    execute format('alter table emovie_data.%I enable row level security', t);
    execute format('revoke all on emovie_data.%I from public, anon, authenticated', t);
    execute format('grant all on emovie_data.%I to service_role', t);
  end loop;
end $$;
revoke all on emovie_data.variant_readiness, emovie_data.publishable_media_assets
  from public, anon, authenticated;
grant select on emovie_data.variant_readiness, emovie_data.publishable_media_assets to service_role;

-- ---------- buckets Storage (si schéma storage présent) ----------
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values
      ('emovie-media-staging', 'emovie-media-staging', false),
      ('emovie-media-private', 'emovie-media-private', false),
      ('emovie-media-public',  'emovie-media-public',  false),
      ('emovie-fallbacks',     'emovie-fallbacks',     true)
    on conflict (id) do nothing;
  end if;
end $$;
-- Aucune policy Storage publique créée ici : accès par service_role et URLs
-- signées émises côté serveur ; emovie-fallbacks (tuiles générées) est le seul
-- bucket public. Arborescence : {universe}/{entity_type}/{canonical_id}/
-- {asset_kind}/{asset_id}/v{n}/original|thumb_256|card_720|masked_*|clip_*.

-- ---------- seed moteurs (scoring/seuils de l'architecture §4) ----------
insert into emovie_data.engines
  (code, name, interaction, description, scoring_text, min_verified_items, min_distinct_answers, media_required)
values
  ('M01', 'Indices progressifs', 'nom', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points.', '150 points avec 1 indice, −25 par indice supplémentaire (minimum 50). Pas de bonus de rapidité : moins d’indices, plus de points.', 30, 12, false),
  ('M02', 'QCM éclair', 'toucher', 'Quatre choix, un seul bon, quelques secondes.', '100 points par bonne réponse + bonus de rapidité jusqu’à +50 selon le chrono restant.', 40, 12, false),
  ('M03', 'Vrai ou faux', 'toucher', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points.', '100 points + rapidité jusqu’à +50, multipliés par la série : ×1, puis +0,25 par bonne réponse d’affilée, jusqu’à ×2. Une erreur remet la série à zéro.', 40, 12, false),
  ('M04', 'Plus ou moins', 'toucher', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ?', '100 points par bonne réponse + bonus de rapidité jusqu’à +50.', 30, 12, false),
  ('M05', 'Le nombre le plus proche', 'nombre', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points.', 'Selon l’écart avec la valeur vérifiée : 150 pts à 1 % près, 100 à 5 %, 75 à 10 %, 50 à 25 %, 25 à 50 %, sinon 0.', 30, 12, false),
  ('M06', 'L’intrus', 'toucher', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres.', '100 points par intrus trouvé + bonus de rapidité jusqu’à +50.', 30, 16, false),
  ('M07', 'Frise chronologique', 'ordre', 'Remets les cartes dans le bon ordre, en les touchant une par une.', '100 points pour l’ordre exact + bonus de rapidité jusqu’à +50 ; ordre partiel : points au prorata des positions exactes.', 30, 12, false),
  ('M08', 'Parcours mystère', 'toucher', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit.', '100 points par bonne réponse + bonus de rapidité jusqu’à +50.', 30, 12, false),
  ('M09', 'Morpion à critères', 'nom', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne).', '100 points par nom qui croise les deux critères + bonus de rapidité jusqu’à +50.', 20, 20, false),
  ('M10', 'Top caché', 'liste', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum.', '15 points par élément du top retrouvé (8 éléments), trois erreurs maximum par manche.', 3, 24, false),
  ('M11', 'La liste en rafale', 'nom', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo).', '100 points par nom valide + bonus de rapidité jusqu’à +50 ; une erreur ou une répétition élimine (hors solo).', 10, 30, false),
  ('M12', 'La chaîne', 'nom', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque.', '100 points par lien valide + bonus de rapidité jusqu’à +50 ; une répétition casse la chaîne pour ce tour.', 20, 30, false),
  ('M13', 'De A à Z', 'nom', 'Trouve des noms selon la lettre imposée.', '100 points par nom valide + bonus de rapidité jusqu’à +50 ; petit bac : 25 points par catégorie valide.', 20, 30, false),
  ('M14', 'Image qui se dévoile', 'toucher', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés.', '150 points à l’image la plus masquée, −25 par dévoilement supplémentaire (minimum 50).', 30, 30, true),
  ('M15', 'Blind test', 'son', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation.', 'Masqué : aucun extrait audio avec droits d’utilisation.', 30, 30, true),
  ('M16', 'Code emojis', 'toucher', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche.', '100 points par bonne réponse + bonus de rapidité jusqu’à +50.', 30, 12, false),
  ('M17', 'Memory et paires', 'paires', 'Retourne les cartes et associe les bonnes paires.', '25 points par paire retrouvée, −5 par erreur (minimum 0).', 15, 30, false),
  ('M18', 'Blind ranking', 'ordre', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable.', '100 points pour le classement exact + bonus de rapidité jusqu’à +50 ; sinon au prorata des paires dans le bon ordre relatif.', 30, 15, false),
  ('M19', 'Draft et enchères', 'draft', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote.', 'Score sur les valeurs de jeu étiquetées « force » (force du club, estimation du jeu, pas une donnée officielle) et les liens entre joueurs ; aucun vote.', 15, 30, false),
  ('M20', 'Rôles secrets', 'roles', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application.', 'Imposteur démasqué : +100 pour les autres. Imposteur qui survit au vote : +150 pour lui, +25 pour ceux qui l’avaient visé.', 30, 30, false)
on conflict (code) do update set
  name = excluded.name, interaction = excluded.interaction,
  description = excluded.description, scoring_text = excluded.scoring_text,
  min_verified_items = excluded.min_verified_items,
  min_distinct_answers = excluded.min_distinct_answers,
  media_required = excluded.media_required;

-- ---------- seed des 300 variantes (catalogue300.js, 2026-12-23) ----------
insert into emovie_data.game_variants
  (code, universe, engine_code, variant_index, name, subject, description,
   status_local, status_online, reason_local, reason_online)
values
  ('F001', 'football', 'M01', 1, 'Joueur mystère', 'Joueurs', 'Indices progressifs sur un joueur actuel de la bibliothèque : nationalité, poste, championnat, âge et numéro, puis club.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F002', 'football', 'M01', 2, 'Club mystère', 'Clubs', 'Indices progressifs sur un club : pays, compétition, ville, effectif dans la bibliothèque, puis palmarès ou initiales.', 'local', 'online', '64 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F003', 'football', 'M01', 3, 'Entraîneur mystère', 'Entraîneurs', 'Indices progressifs sur un entraîneur : nationalité, formation, statut, résumé, puis initiales.', 'local', 'online', '64 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F004', 'football', 'M01', 4, 'Stade mystère', 'Stades', 'Indices progressifs sur un stade : pays, ville, capacité, inauguration, puis club résident.', 'local', 'online', '19 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F005', 'football', 'M01', 5, 'Sélection mystère', 'Sélections', 'Indices progressifs sur une sélection nationale : confédération, joueurs dans la bibliothèque, exemples, puis fédération.', 'local', 'online', '24 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F006', 'football', 'M02', 1, 'Le club du joueur', 'Joueurs', 'QCM éclair : dans quel club joue ce joueur au snapshot 2026/27 ?', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F007', 'football', 'M02', 2, 'La nationalité du joueur', 'Clubs', 'QCM éclair : quelle est la nationalité de ce joueur ?', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F008', 'football', 'M02', 3, 'Le poste du joueur', 'Entraîneurs', 'QCM éclair : à quel poste joue ce joueur au snapshot 2026/27 ?', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F009', 'football', 'M02', 4, 'La ville du club', 'Stades', 'QCM éclair : dans quelle ville ce club est-il basé ?', 'local', 'online', '64 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F010', 'football', 'M02', 5, 'La ligue du club', 'Sélections', 'QCM éclair : dans quelle compétition ce club joue-t-il ?', 'local', 'online', '64 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F011', 'football', 'M03', 1, 'Joueur et club : vrai ou faux ?', 'Joueurs', 'Swipe : ce joueur joue-t-il vraiment dans ce club au snapshot 2026/27 ?', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F012', 'football', 'M03', 2, 'Nationalité : vrai ou faux ?', 'Clubs', 'Swipe : cette nationalité est-elle bien celle du joueur ?', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F013', 'football', 'M03', 3, 'Poste : vrai ou faux ?', 'Entraîneurs', 'Swipe : ce poste est-il bien celui du joueur ?', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F014', 'football', 'M03', 4, 'Ville du club : vrai ou faux ?', 'Stades', 'Swipe : ce club est-il vraiment basé dans cette ville ?', 'local', 'online', '64 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F015', 'football', 'M03', 5, 'Palmarès : vrai ou faux ?', 'Sélections', 'Swipe : ce nombre de titres de champion est-il exact (palmarès vérifié fin 2025-26) ?', 'local', 'online', '41 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M01–M03).'),
  ('F016', 'football', 'M04', 1, 'Buts en carrière', 'Buts en carrière', 'Plus ou moins sur les buts en carrière.', 'masquee', 'masquee', 'Masquée : aucun total de buts en carrière vérifié par joueur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun total de buts en carrière vérifié par joueur dans football.js.)'),
  ('F017', 'football', 'M04', 2, 'Sélections', 'Sélections', 'Plus ou moins sur les sélections.', 'masquee', 'masquee', 'Masquée : aucun nombre de sélections vérifié par joueur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun nombre de sélections vérifié par joueur dans football.js.)'),
  ('F018', 'football', 'M04', 3, 'Montant de transfert', 'Montant de transfert', 'Plus ou moins sur les montants de transfert.', 'masquee', 'masquee', 'Masquée : aucun montant de transfert vérifié dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun montant de transfert vérifié dans football.js.)'),
  ('F019', 'football', 'M04', 4, 'Trophées', 'Trophées', 'Le premier club affiche ses titres de champion (palmarès vérifié fin 2025-26) ; le second en compte-t-il plus ou moins ?', 'local', 'online', '41 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F020', 'football', 'M04', 5, 'Capacité des stades', 'Capacité des stades', 'Le premier stade affiche sa capacité usuelle ; le second est-il plus grand ou plus petit ?', 'local', 'online', '19 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F021', 'football', 'M05', 1, 'Combien de buts ?', 'Combien de buts ?', 'Estimer un nombre de buts.', 'masquee', 'masquee', 'Masquée : aucun total de buts vérifié par joueur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun total de buts vérifié par joueur dans football.js.)'),
  ('F022', 'football', 'M05', 2, 'Quel prix de transfert ?', 'Quel prix de transfert ?', 'Estimer un prix de transfert.', 'masquee', 'masquee', 'Masquée : aucun prix de transfert vérifié dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun prix de transfert vérifié dans football.js.)'),
  ('F023', 'football', 'M05', 3, 'Année du titre', 'Année du titre', 'Estimer l’année d’un titre.', 'masquee', 'masquee', 'Masquée : aucune année de titre vérifiée par club ou joueur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucune année de titre vérifiée par club ou joueur dans football.js.)'),
  ('F024', 'football', 'M05', 4, 'Capacité du stade', 'Capacité du stade', 'Tape ton estimation de la capacité usuelle du stade ; le plus proche marque le plus.', 'local', 'online', '19 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F025', 'football', 'M05', 5, 'Nombre de matchs', 'Nombre de matchs', 'Estimer un nombre de matchs.', 'masquee', 'masquee', 'Masquée : aucun nombre de matchs vérifié par joueur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun nombre de matchs vérifié par joueur dans football.js.)'),
  ('F026', 'football', 'M06', 1, 'Club commun', 'Club commun', 'Trois joueurs du même club au snapshot 2026/27, un intrus d’un autre club : touche l’intrus.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F027', 'football', 'M06', 2, 'Même pays', 'Même pays', 'Trois joueurs de la même nationalité, un intrus d’un autre pays : touche l’intrus.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F028', 'football', 'M06', 3, 'Même trophée', 'Même trophée', 'Trois clubs ayant gagné la Ligue des champions (palmarès vérifié), un qui ne l’a jamais gagnée : touche l’intrus.', 'local', 'online', '41 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F029', 'football', 'M06', 4, 'Même poste', 'Même poste', 'Trois joueurs au même poste au snapshot 2026/27, un intrus à un autre poste : touche l’intrus.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F030', 'football', 'M06', 5, 'Même entraîneur', 'Même entraîneur', 'Intrus selon l’entraîneur commun.', 'masquee', 'masquee', 'Masquée : aucun entraîneur actuel structuré par club dans football.js (statut des entraîneurs partiel et historique).', 'Online masqué : la variante est masquée en local (Masquée : aucun entraîneur actuel structuré par club dans football.js (statut des entraîneurs partiel et historique).)'),
  ('F031', 'football', 'M07', 1, 'Clubs d’un joueur', 'Clubs d’un joueur', 'Replace les clubs d’une légende dans l’ordre de sa carrière, selon la bibliothèque des légendes.', 'local', 'online', '12 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F032', 'football', 'M07', 2, 'Transferts célèbres', 'Transferts célèbres', 'Frise des transferts célèbres.', 'masquee', 'masquee', 'Masquée : aucun transfert daté vérifié dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun transfert daté vérifié dans football.js.)'),
  ('F033', 'football', 'M07', 3, 'Vainqueurs d’une coupe', 'Vainqueurs d’une coupe', 'Frise des vainqueurs d’une coupe.', 'masquee', 'masquee', 'Masquée : aucune liste de vainqueurs par année vérifiée dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucune liste de vainqueurs par année vérifiée dans football.js.)'),
  ('F034', 'football', 'M07', 4, 'Naissances de joueurs', 'Naissances de joueurs', 'Replace quatre joueurs du plus âgé au plus jeune, âges au snapshot 2026/27 (dates de naissance exactes absentes, âges tous différents).', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F035', 'football', 'M07', 5, 'Ballons d’or', 'Ballons d’or', 'Frise des Ballons d’or.', 'masquee', 'masquee', 'Masquée : aucune liste des Ballons d’or par année vérifiée dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucune liste des Ballons d’or par année vérifiée dans football.js.)'),
  ('F036', 'football', 'M08', 1, 'Suite de clubs', 'Suite de clubs', 'Une suite de clubs s’affiche dans l’ordre : de quelle légende s’agit-il ?', 'local', 'online', '18 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F037', 'football', 'M08', 2, 'Bancs d’un entraîneur', 'Bancs d’un entraîneur', 'Parcours des bancs d’un entraîneur.', 'masquee', 'masquee', 'Masquée : aucun parcours de clubs vérifié par entraîneur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun parcours de clubs vérifié par entraîneur dans football.js.)'),
  ('F038', 'football', 'M08', 3, 'Numéros portés', 'Numéros portés', 'Parcours des numéros portés.', 'masquee', 'masquee', 'Masquée : seul le numéro au snapshot 2026/27 existe, aucun historique de numéros.', 'Online masqué : la variante est masquée en local (Masquée : seul le numéro au snapshot 2026/27 existe, aucun historique de numéros.)'),
  ('F039', 'football', 'M08', 4, 'Route vers un titre', 'Route vers un titre', 'Route vers un titre.', 'masquee', 'masquee', 'Masquée : aucun parcours de compétition vérifié (adversaires, scores) dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun parcours de compétition vérifié (adversaires, scores) dans football.js.)'),
  ('F040', 'football', 'M08', 5, 'Coéquipiers successifs', 'Coéquipiers successifs', 'Coéquipiers successifs.', 'masquee', 'masquee', 'Masquée : aucun historique de coéquipiers vérifié ; seuls les effectifs au snapshot existent.', 'Online masqué : la variante est masquée en local (Masquée : aucun historique de coéquipiers vérifié ; seuls les effectifs au snapshot existent.)'),
  ('F041', 'football', 'M09', 1, 'Club × club', 'Club × club', 'Cite une légende de la bibliothèque ayant joué dans les deux clubs annoncés.', 'local', 'online', '18 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F042', 'football', 'M09', 2, 'Club × pays', 'Club × pays', 'Cite un joueur du club annoncé et de la nationalité annoncée, au snapshot 2026/27.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F043', 'football', 'M09', 3, 'Club × trophée', 'Club × trophée', 'Morpion club × trophée.', 'masquee', 'masquee', 'Masquée : aucun palmarès individuel vérifié par joueur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun palmarès individuel vérifié par joueur dans football.js.)'),
  ('F044', 'football', 'M09', 4, 'Poste × pays', 'Poste × pays', 'Cite un joueur au poste annoncé et de la nationalité annoncée, au snapshot 2026/27.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F045', 'football', 'M09', 5, 'Entraîneur × club', 'Entraîneur × club', 'Morpion entraîneur × club.', 'masquee', 'masquee', 'Masquée : aucun lien entraîneur–club actuel structuré et vérifié dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun lien entraîneur–club actuel structuré et vérifié dans football.js.)'),
  ('F046', 'football', 'M10', 1, 'Buteurs d’un club', 'Buteurs d’un club', 'Top des buteurs d’un club.', 'masquee', 'masquee', 'Masquée : aucun classement de buteurs vérifié dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun classement de buteurs vérifié dans football.js.)'),
  ('F047', 'football', 'M10', 2, 'Buteurs d’une sélection', 'Buteurs d’une sélection', 'Top des buteurs d’une sélection.', 'masquee', 'masquee', 'Masquée : aucun classement de buteurs vérifié dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun classement de buteurs vérifié dans football.js.)'),
  ('F048', 'football', 'M10', 3, 'Transferts les plus chers', 'Transferts les plus chers', 'Top des transferts les plus chers.', 'masquee', 'masquee', 'Masquée : aucun montant de transfert vérifié dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun montant de transfert vérifié dans football.js.)'),
  ('F049', 'football', 'M10', 4, 'Clubs les plus titrés', 'Clubs les plus titrés', 'Retrouve les 8 clubs les plus titrés en championnat parmi les palmarès vérifiés de la bibliothèque ; trois erreurs maximum.', 'local', 'online', '41 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F050', 'football', 'M10', 5, 'Joueurs les plus capés', 'Joueurs les plus capés', 'Top des joueurs les plus capés.', 'masquee', 'masquee', 'Masquée : aucun nombre de sélections vérifié par joueur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun nombre de sélections vérifié par joueur dans football.js.)'),
  ('F051', 'football', 'M11', 1, 'Joueurs d’un club', 'Joueurs d’un club', 'Cite, chacun son tour et sans répéter, un joueur du club annoncé au snapshot 2026/27.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F052', 'football', 'M11', 2, 'Joueurs d’un pays', 'Joueurs d’un pays', 'Cite, chacun son tour et sans répéter, un joueur de la nationalité annoncée.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F053', 'football', 'M11', 3, 'Vainqueurs d’un trophée', 'Vainqueurs d’un trophée', 'Cite, chacun son tour et sans répéter, un club ayant gagné la Ligue des champions (palmarès vérifié).', 'local', 'online', '41 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F054', 'football', 'M11', 4, 'Clubs d’un championnat', 'Clubs d’un championnat', 'Cite, chacun son tour et sans répéter, un club du championnat annoncé.', 'local', 'online', '64 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F055', 'football', 'M11', 5, 'Gardiens célèbres', 'Gardiens célèbres', 'Cite, chacun son tour et sans répéter, un gardien de but de la bibliothèque au snapshot 2026/27.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F056', 'football', 'M12', 1, 'Coéquipiers', 'Coéquipiers', 'Chaîne de coéquipiers : chaque joueur cité doit jouer dans le même club que le précédent, sans répétition.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F057', 'football', 'M12', 2, 'Clubs avec joueur commun', 'Clubs avec joueur commun', 'Chaîne de clubs : chaque club cité doit partager une légende de la bibliothèque avec le club précédent, sans répétition.', 'local', 'online', '18 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F058', 'football', 'M12', 3, 'Dernière lettre, joueurs', 'Dernière lettre, joueurs', 'Chaîne alphabétique : chaque joueur cité commence par la dernière lettre du joueur précédent, sans répétition.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F059', 'football', 'M12', 4, 'Pays puis club', 'Pays puis club', 'Chaîne pays puis club : un club du pays, puis un joueur de ce club, puis sa nationalité, puis un club de ce pays…', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F060', 'football', 'M12', 5, 'Relier deux joueurs', 'Relier deux joueurs', 'Relie les deux joueurs : cite un joueur du club du premier et de la nationalité du second, sans répétition.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F061', 'football', 'M13', 1, 'Alphabet des joueurs', 'Alphabet des joueurs', 'Cite un joueur de la bibliothèque dont le nom commence par la lettre imposée, sans répétition.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F062', 'football', 'M13', 2, 'Alphabet des clubs', 'Alphabet des clubs', 'Cite un club de la bibliothèque dont le nom commence par la lettre imposée, sans répétition.', 'local', 'online', '64 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F063', 'football', 'M13', 3, 'Lettre imposée et pays', 'Lettre imposée et pays', 'Cite un joueur commençant par la lettre imposée et de la nationalité imposée, sans répétition.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F064', 'football', 'M13', 4, 'Initiales d’un joueur', 'Initiales d’un joueur', 'Des initiales s’affichent, avec un indice de poste et de club : cite le joueur qui porte ces initiales.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F065', 'football', 'M13', 5, 'Petit bac foot', 'Petit bac foot', 'Petit bac foot : un joueur, un club, une nationalité et un stade commençant par la lettre imposée.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F066', 'football', 'M14', 1, 'Joueur pixelisé', 'Joueur pixelisé', 'Portrait existant pixelisé puis dévoilé par étapes (droits fan assumés) : qui est ce joueur ?', 'local', 'masquee', '145 portraits de joueurs existants (base visuelle, droits fan assumés), chargés à la demande à l’ouverture de la partie.', 'Online exclu : droits images non détenus, aucune banque serveur inventée. Local seulement.'),
  ('F067', 'football', 'M14', 2, 'Maillot zoomé', 'Maillot zoomé', 'Maillot zoomé en image.', 'masquee', 'masquee', 'Masquée : aucun visuel de maillot réel dans la base visuelle, seulement des replis dessinés aux couleurs ; pas d’image à zoomer.', 'Online exclu : droits images non détenus, aucune banque serveur inventée. Local seulement.'),
  ('F068', 'football', 'M14', 3, 'Silhouette de célébration', 'Silhouette de célébration', 'Silhouette de célébration en image.', 'masquee', 'masquee', 'Masquée : aucune image de célébration dans la base visuelle.', 'Online exclu : droits images non détenus, aucune banque serveur inventée. Local seulement.'),
  ('F069', 'football', 'M14', 4, 'Logo de club en puzzle', 'Logo de club en puzzle', 'Logo de club existant masqué puis dévoilé par étapes (droits fan assumés) : quel est ce club ?', 'local', 'masquee', '64 logos de clubs existants (base visuelle, droits fan assumés), chargés à la demande à l’ouverture de la partie.', 'Online exclu : droits images non détenus, aucune banque serveur inventée. Local seulement.'),
  ('F070', 'football', 'M14', 5, 'Stade flouté', 'Stade flouté', 'Stade flouté en image.', 'masquee', 'masquee', 'Masquée : aucune photo de stade dans la base visuelle, seulement des replis dessinés.', 'Online exclu : droits images non détenus, aucune banque serveur inventée. Local seulement.'),
  ('F071', 'football', 'M15', 1, 'Hymne de compétition', 'Hymne de compétition', 'Blind test : hymne de compétition.', 'masquee', 'masquee', 'Masquée : aucun extrait audio avec droits d’utilisation (hymne de compétition).', 'Online exclu : droits sons non détenus, aucun extrait audio avec droits d’utilisation.'),
  ('F072', 'football', 'M15', 2, 'Chant de supporters', 'Chant de supporters', 'Blind test : chant de supporters.', 'masquee', 'masquee', 'Masquée : aucun extrait audio avec droits d’utilisation (chant de supporters).', 'Online exclu : droits sons non détenus, aucun extrait audio avec droits d’utilisation.'),
  ('F073', 'football', 'M15', 3, 'Commentaire de but', 'Commentaire de but', 'Blind test : commentaire de but.', 'masquee', 'masquee', 'Masquée : aucun extrait audio avec droits d’utilisation (commentaire de but).', 'Online exclu : droits sons non détenus, aucun extrait audio avec droits d’utilisation.'),
  ('F074', 'football', 'M15', 4, 'Hymne national', 'Hymne national', 'Blind test : hymne national.', 'masquee', 'masquee', 'Masquée : aucun enregistrement d’hymne avec droits d’utilisation dans l’app.', 'Online exclu : droits sons non détenus, aucun extrait audio avec droits d’utilisation.'),
  ('F075', 'football', 'M15', 5, 'Nom de joueur scandé', 'Nom de joueur scandé', 'Blind test : nom de joueur scandé.', 'masquee', 'masquee', 'Masquée : aucun extrait audio avec droits d’utilisation (nom scandé).', 'Online exclu : droits sons non détenus, aucun extrait audio avec droits d’utilisation.'),
  ('F076', 'football', 'M16', 1, 'Joueur', 'Joueur', 'Décode les emojis : drapeau de la nationalité, ligne de poste et numéro au snapshot désignent un joueur parmi quatre.', 'local', 'online', '1027 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F077', 'football', 'M16', 2, 'Club', 'Club', 'Décode les emojis : drapeau du pays, couleur du club et titres de champion désignent un club parmi quatre.', 'local', 'online', '62 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F078', 'football', 'M16', 3, 'Match célèbre', 'Match célèbre', 'Code emojis d’un match célèbre.', 'masquee', 'masquee', 'Masquée : aucun match célèbre vérifié (affiche, score, date) dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun match célèbre vérifié (affiche, score, date) dans football.js.)'),
  ('F079', 'football', 'M16', 4, 'Surnom', 'Surnom', 'Code emojis d’un surnom.', 'masquee', 'masquee', 'Masquée : aucun surnom vérifié par joueur ou club dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun surnom vérifié par joueur ou club dans football.js.)'),
  ('F080', 'football', 'M16', 5, 'Transfert', 'Transfert', 'Code emojis d’un transfert.', 'masquee', 'masquee', 'Masquée : aucun transfert vérifié dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun transfert vérifié dans football.js.)'),
  ('F081', 'football', 'M17', 1, 'Joueur et club', 'Joueur et club', 'Associe chaque joueur à son club au snapshot 2026/27, quatre paires.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F082', 'football', 'M17', 2, 'Club et stade', 'Club et stade', 'Associe chaque club résident à son stade, quatre paires.', 'local', 'online', '19 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F083', 'football', 'M17', 3, 'Joueur et pays', 'Joueur et pays', 'Associe chaque joueur à sa nationalité, quatre paires.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F084', 'football', 'M17', 4, 'Surnom et joueur', 'Surnom et joueur', 'Paires surnom et joueur.', 'masquee', 'masquee', 'Masquée : aucun surnom vérifié par joueur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun surnom vérifié par joueur dans football.js.)'),
  ('F085', 'football', 'M17', 5, 'Entraîneur et équipe', 'Entraîneur et équipe', 'Associe chaque entraîneur à l’équipe associée dans sa fiche (club ou sélection du statut), quatre paires.', 'local', 'online', '21 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F086', 'football', 'M18', 1, 'Par buts', 'Par buts', 'Blind ranking par buts.', 'masquee', 'masquee', 'Masquée : aucun total de buts vérifié par joueur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun total de buts vérifié par joueur dans football.js.)'),
  ('F087', 'football', 'M18', 2, 'Par valeur de transfert', 'Par valeur de transfert', 'Blind ranking par valeur de transfert.', 'masquee', 'masquee', 'Masquée : aucune valeur de transfert vérifiée dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucune valeur de transfert vérifiée dans football.js.)'),
  ('F088', 'football', 'M18', 3, 'Par trophées', 'Par trophées', 'Place cinq clubs un par un, sans voir la suite, du plus titré en championnat au moins titré (palmarès vérifié).', 'local', 'online', '41 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F089', 'football', 'M18', 4, 'Par date de naissance', 'Par date de naissance', 'Place cinq joueurs un par un, sans voir la suite, du plus âgé au plus jeune (âge au snapshot 2026/27).', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F090', 'football', 'M18', 5, 'Par sélections', 'Par sélections', 'Blind ranking par sélections.', 'masquee', 'masquee', 'Masquée : aucun nombre de sélections vérifié par joueur dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucun nombre de sélections vérifié par joueur dans football.js.)'),
  ('F091', 'football', 'M19', 1, 'XI à budget', 'XI à budget', 'Draft : choisis 5 joueurs (gardien, défenseur, milieu, attaquant + un libre) sous le budget ; score sur la force étiquetée et les liens.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F092', 'football', 'M19', 2, 'Enchères de stars', 'Enchères de stars', 'Enchères : mise tes points sur la star proposée ; si ta mise atteint son coût caché, tu marques sa force étiquetée moins ta mise.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F093', 'football', 'M19', 3, 'XI avec liens communs', 'XI avec liens communs', 'Draft à liens communs : 5 joueurs dont au moins trois partagent un club ou une nationalité ; score sur la force étiquetée et les liens.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F094', 'football', 'M19', 4, 'Tirage au sort, 5 contre 5', 'Tirage au sort, 5 contre 5', 'Draft 5 contre 5 : compose ton cinq, l’équipe tirée au sort est cachée ; la somme des forces étiquetées tranche.', 'local', 'online', '1097 entités vérifiées dans la bibliothèque football.', 'Online prouvé : salon par code, chacun son téléphone, serveur autorité (M04–M19, tests API réels).'),
  ('F095', 'football', 'M19', 5, 'Meilleur XI d’une époque', 'Meilleur XI d’une époque', 'Meilleur XI d’une époque.', 'masquee', 'masquee', 'Masquée : aucune note ni force historique vérifiée par époque dans football.js.', 'Online masqué : la variante est masquée en local (Masquée : aucune note ni force historique vérifiée par époque dans football.js.)'),
  ('F096', 'football', 'M20', 1, 'Imposteur joueur', 'Imposteur joueur', 'Un joueur secret pour tous, sauf l’imposteur qui ne le connaît pas ; votez pour le démasquer. 3 joueurs minimum.', 'local', 'masquee', '1097 entités vérifiées dans la bibliothèque football.', 'Pas de salon moteurs : les rôles secrets relèvent du système imposteur séparé. Local seulement ici.'),
  ('F097', 'football', 'M20', 2, 'Imposteur club', 'Imposteur club', 'Un club secret pour tous, sauf l’imposteur qui ne le connaît pas ; votez pour le démasquer. 3 joueurs minimum.', 'local', 'masquee', '64 entités vérifiées dans la bibliothèque football.', 'Pas de salon moteurs : les rôles secrets relèvent du système imposteur séparé. Local seulement ici.'),
  ('F098', 'football', 'M20', 3, 'Undercover foot', 'Undercover foot', 'Undercover : presque tous ont le même joueur secret, un joueur a un joueur proche mais différent ; votez. 3 joueurs minimum.', 'local', 'masquee', '1097 entités vérifiées dans la bibliothèque football.', 'Pas de salon moteurs : les rôles secrets relèvent du système imposteur séparé. Local seulement ici.'),
  ('F099', 'football', 'M20', 4, 'Carte fantôme : un joueur sans indice', 'Carte fantôme : un joueur sans indice', 'Carte fantôme : tous connaissent le joueur secret sauf le fantôme, sans aucun indice ; votez. 3 joueurs minimum.', 'local', 'masquee', '1097 entités vérifiées dans la bibliothèque football.', 'Pas de salon moteurs : les rôles secrets relèvent du système imposteur séparé. Local seulement ici.'),
  ('F100', 'football', 'M20', 5, 'Mot secret à faire deviner en un mot', 'Mot secret à faire deviner en un mot', 'Un guide connaît le joueur secret et donne un seul mot d’indice à voix haute ; les autres votent parmi quatre noms. 3 joueurs minimum.', 'local', 'masquee', '1097 entités vérifiées dans la bibliothèque football.', 'Pas de salon moteurs : les rôles secrets relèvent du système imposteur séparé. Local seulement ici.'),
  ('A001', 'anime', 'M01', 1, 'Personnage mystère', 'Personnage mystère', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points. Variante « Personnage mystère » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A002', 'anime', 'M01', 2, 'Anime mystère', 'Anime mystère', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points. Variante « Anime mystère » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A003', 'anime', 'M01', 3, 'Méchant mystère', 'Méchant mystère', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points. Variante « Méchant mystère » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A004', 'anime', 'M01', 4, 'Lieu mystère', 'Lieu mystère', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points. Variante « Lieu mystère » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A005', 'anime', 'M01', 5, 'Pouvoir mystère', 'Pouvoir mystère', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points. Variante « Pouvoir mystère » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A006', 'anime', 'M02', 1, 'De quel anime ?', 'De quel anime ?', 'Quatre choix, un seul bon, quelques secondes. Variante « De quel anime ? » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A007', 'anime', 'M02', 2, 'Quel clan ou équipage ?', 'Quel clan ou équipage ?', 'Quatre choix, un seul bon, quelques secondes. Variante « Quel clan ou équipage ? » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A008', 'anime', 'M02', 3, 'Quelle technique ?', 'Quelle technique ?', 'Quatre choix, un seul bon, quelques secondes. Variante « Quelle technique ? » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A009', 'anime', 'M02', 4, 'Quel studio ?', 'Quel studio ?', 'Quatre choix, un seul bon, quelques secondes. Variante « Quel studio ? » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A010', 'anime', 'M02', 5, 'Quel auteur ?', 'Quel auteur ?', 'Quatre choix, un seul bon, quelques secondes. Variante « Quel auteur ? » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A011', 'anime', 'M03', 1, 'Pouvoirs', 'Pouvoirs', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points. Variante « Pouvoirs » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A012', 'anime', 'M03', 2, 'Liens entre personnages', 'Liens entre personnages', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points. Variante « Liens entre personnages » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A013', 'anime', 'M03', 3, 'Combats', 'Combats', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points. Variante « Combats » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A014', 'anime', 'M03', 4, 'Arcs', 'Arcs', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points. Variante « Arcs » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A015', 'anime', 'M03', 5, 'Mangas d’origine', 'Mangas d’origine', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points. Variante « Mangas d’origine » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A016', 'anime', 'M04', 1, 'Nombre d’épisodes', 'Nombre d’épisodes', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ? Variante « Nombre d’épisodes » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A017', 'anime', 'M04', 2, 'Année de début', 'Année de début', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ? Variante « Année de début » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A018', 'anime', 'M04', 3, 'Tomes publiés', 'Tomes publiés', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ? Variante « Tomes publiés » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A019', 'anime', 'M04', 4, 'Prime ou niveau officiel', 'Prime ou niveau officiel', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ? Variante « Prime ou niveau officiel » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A020', 'anime', 'M04', 5, 'Taille des personnages', 'Taille des personnages', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ? Variante « Taille des personnages » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A021', 'anime', 'M05', 1, 'Combien d’épisodes ?', 'Combien d’épisodes ?', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points. Variante « Combien d’épisodes ? » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A022', 'anime', 'M05', 2, 'Quel âge a le personnage ?', 'Quel âge a le personnage ?', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points. Variante « Quel âge a le personnage ? » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A023', 'anime', 'M05', 3, 'Année de diffusion', 'Année de diffusion', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points. Variante « Année de diffusion » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A024', 'anime', 'M05', 4, 'Nombre de tomes', 'Nombre de tomes', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points. Variante « Nombre de tomes » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A025', 'anime', 'M05', 5, 'Prime du personnage', 'Prime du personnage', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points. Variante « Prime du personnage » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A026', 'anime', 'M06', 1, 'Même anime', 'Même anime', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres. Variante « Même anime » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A027', 'anime', 'M06', 2, 'Même clan', 'Même clan', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres. Variante « Même clan » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A028', 'anime', 'M06', 3, 'Même type de pouvoir', 'Même type de pouvoir', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres. Variante « Même type de pouvoir » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A029', 'anime', 'M06', 4, 'Même studio', 'Même studio', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres. Variante « Même studio » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A030', 'anime', 'M06', 5, 'Même arc', 'Même arc', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres. Variante « Même arc » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A031', 'anime', 'M07', 1, 'Arcs d’un anime', 'Arcs d’un anime', 'Remets les cartes dans le bon ordre, en les touchant une par une. Variante « Arcs d’un anime » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A032', 'anime', 'M07', 2, 'Transformations', 'Transformations', 'Remets les cartes dans le bon ordre, en les touchant une par une. Variante « Transformations » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A033', 'anime', 'M07', 3, 'Sorties d’animes', 'Sorties d’animes', 'Remets les cartes dans le bon ordre, en les touchant une par une. Variante « Sorties d’animes » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A034', 'anime', 'M07', 4, 'Apparitions de personnages', 'Apparitions de personnages', 'Remets les cartes dans le bon ordre, en les touchant une par une. Variante « Apparitions de personnages » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A035', 'anime', 'M07', 5, 'Combats d’une série', 'Combats d’une série', 'Remets les cartes dans le bon ordre, en les touchant une par une. Variante « Combats d’une série » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A036', 'anime', 'M08', 1, 'Suite de transformations', 'Suite de transformations', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit. Variante « Suite de transformations » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A037', 'anime', 'M08', 2, 'Adversaires affrontés', 'Adversaires affrontés', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit. Variante « Adversaires affrontés » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A038', 'anime', 'M08', 3, 'Équipes rejointes', 'Équipes rejointes', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit. Variante « Équipes rejointes » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A039', 'anime', 'M08', 4, 'Arcs traversés', 'Arcs traversés', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit. Variante « Arcs traversés » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A040', 'anime', 'M08', 5, 'Maîtres et élèves', 'Maîtres et élèves', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit. Variante « Maîtres et élèves » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A041', 'anime', 'M09', 1, 'Anime × rôle', 'Anime × rôle', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne). Variante « Anime × rôle » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A042', 'anime', 'M09', 2, 'Clan × pouvoir', 'Clan × pouvoir', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne). Variante « Clan × pouvoir » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A043', 'anime', 'M09', 3, 'Studio × genre', 'Studio × genre', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne). Variante « Studio × genre » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A044', 'anime', 'M09', 4, 'Arme × camp', 'Arme × camp', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne). Variante « Arme × camp » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A045', 'anime', 'M09', 5, 'Arc × personnage', 'Arc × personnage', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne). Variante « Arc × personnage » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A046', 'anime', 'M10', 1, 'Mangas les plus vendus', 'Mangas les plus vendus', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum. Variante « Mangas les plus vendus » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A047', 'anime', 'M10', 2, 'Plus longs animes', 'Plus longs animes', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum. Variante « Plus longs animes » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A048', 'anime', 'M10', 3, 'Plus hautes primes', 'Plus hautes primes', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum. Variante « Plus hautes primes » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A049', 'anime', 'M10', 4, 'Animes les mieux notés', 'Animes les mieux notés', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum. Variante « Animes les mieux notés » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A050', 'anime', 'M10', 5, 'Studios les plus productifs', 'Studios les plus productifs', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum. Variante « Studios les plus productifs » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A051', 'anime', 'M11', 1, 'Personnages d’un anime', 'Personnages d’un anime', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo). Variante « Personnages d’un anime » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A052', 'anime', 'M11', 2, 'Membres d’un équipage', 'Membres d’un équipage', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo). Variante « Membres d’un équipage » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A053', 'anime', 'M11', 3, 'Utilisateurs d’un pouvoir', 'Utilisateurs d’un pouvoir', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo). Variante « Utilisateurs d’un pouvoir » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A054', 'anime', 'M11', 4, 'Animes d’un studio', 'Animes d’un studio', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo). Variante « Animes d’un studio » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A055', 'anime', 'M11', 5, 'Méchants', 'Méchants', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo). Variante « Méchants » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A056', 'anime', 'M12', 1, 'Même anime ou auteur', 'Même anime ou auteur', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque. Variante « Même anime ou auteur » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A057', 'anime', 'M12', 2, 'Personnages liés', 'Personnages liés', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque. Variante « Personnages liés » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A058', 'anime', 'M12', 3, 'Dernière lettre, personnages', 'Dernière lettre, personnages', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque. Variante « Dernière lettre, personnages » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A059', 'anime', 'M12', 4, 'Pouvoir puis personnage', 'Pouvoir puis personnage', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque. Variante « Pouvoir puis personnage » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A060', 'anime', 'M12', 5, 'Relier deux personnages', 'Relier deux personnages', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque. Variante « Relier deux personnages » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A061', 'anime', 'M13', 1, 'Alphabet des personnages', 'Alphabet des personnages', 'Trouve des noms selon la lettre imposée. Variante « Alphabet des personnages » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A062', 'anime', 'M13', 2, 'Alphabet des animes', 'Alphabet des animes', 'Trouve des noms selon la lettre imposée. Variante « Alphabet des animes » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A063', 'anime', 'M13', 3, 'Lettre imposée et anime', 'Lettre imposée et anime', 'Trouve des noms selon la lettre imposée. Variante « Lettre imposée et anime » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A064', 'anime', 'M13', 4, 'Initiales d’un personnage', 'Initiales d’un personnage', 'Trouve des noms selon la lettre imposée. Variante « Initiales d’un personnage » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A065', 'anime', 'M13', 5, 'Petit bac animé', 'Petit bac animé', 'Trouve des noms selon la lettre imposée. Variante « Petit bac animé » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A066', 'anime', 'M14', 1, 'Personnage pixelisé', 'Personnage pixelisé', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés. Variante « Personnage pixelisé » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A067', 'anime', 'M14', 2, 'Yeux zoomés', 'Yeux zoomés', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés. Variante « Yeux zoomés » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A068', 'anime', 'M14', 3, 'Silhouette noire', 'Silhouette noire', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés. Variante « Silhouette noire » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A069', 'anime', 'M14', 4, 'Arme ou objet', 'Arme ou objet', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés. Variante « Arme ou objet » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A070', 'anime', 'M14', 5, 'Décor flouté', 'Décor flouté', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés. Variante « Décor flouté » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A071', 'anime', 'M15', 1, 'Opening', 'Opening', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation. Variante « Opening » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A072', 'anime', 'M15', 2, 'Ending', 'Ending', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation. Variante « Ending » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A073', 'anime', 'M15', 3, 'Réplique en VF', 'Réplique en VF', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation. Variante « Réplique en VF » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A074', 'anime', 'M15', 4, 'Réplique en VO', 'Réplique en VO', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation. Variante « Réplique en VO » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A075', 'anime', 'M15', 5, 'Cri d’attaque', 'Cri d’attaque', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation. Variante « Cri d’attaque » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A076', 'anime', 'M16', 1, 'Personnage', 'Personnage', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche. Variante « Personnage » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A077', 'anime', 'M16', 2, 'Anime', 'Anime', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche. Variante « Anime » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A078', 'anime', 'M16', 3, 'Combat', 'Combat', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche. Variante « Combat » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A079', 'anime', 'M16', 4, 'Technique', 'Technique', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche. Variante « Technique » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A080', 'anime', 'M16', 5, 'Arc', 'Arc', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche. Variante « Arc » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A081', 'anime', 'M17', 1, 'Personnage et anime', 'Personnage et anime', 'Retourne les cartes et associe les bonnes paires. Variante « Personnage et anime » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A082', 'anime', 'M17', 2, 'Héros et rival', 'Héros et rival', 'Retourne les cartes et associe les bonnes paires. Variante « Héros et rival » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A083', 'anime', 'M17', 3, 'Personnage et pouvoir', 'Personnage et pouvoir', 'Retourne les cartes et associe les bonnes paires. Variante « Personnage et pouvoir » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A084', 'anime', 'M17', 4, 'Technique et utilisateur', 'Technique et utilisateur', 'Retourne les cartes et associe les bonnes paires. Variante « Technique et utilisateur » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A085', 'anime', 'M17', 5, 'Anime et studio', 'Anime et studio', 'Retourne les cartes et associe les bonnes paires. Variante « Anime et studio » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A086', 'anime', 'M18', 1, 'Par épisodes', 'Par épisodes', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable. Variante « Par épisodes » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A087', 'anime', 'M18', 2, 'Par prime', 'Par prime', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable. Variante « Par prime » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A088', 'anime', 'M18', 3, 'Par tomes', 'Par tomes', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable. Variante « Par tomes » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A089', 'anime', 'M18', 4, 'Par année de début', 'Par année de début', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable. Variante « Par année de début » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A090', 'anime', 'M18', 5, 'Par taille', 'Par taille', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable. Variante « Par taille » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A091', 'anime', 'M19', 1, 'Équipage à budget', 'Équipage à budget', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote. Variante « Équipage à budget » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A092', 'anime', 'M19', 2, 'Enchères de combattants', 'Enchères de combattants', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote. Variante « Enchères de combattants » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A093', 'anime', 'M19', 3, 'Escouade d’un même univers', 'Escouade d’un même univers', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote. Variante « Escouade d’un même univers » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A094', 'anime', 'M19', 4, 'Tournoi par statistiques', 'Tournoi par statistiques', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote. Variante « Tournoi par statistiques » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A095', 'anime', 'M19', 5, 'Équipe par rôles', 'Équipe par rôles', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote. Variante « Équipe par rôles » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A096', 'anime', 'M20', 1, 'Imposteur personnage', 'Imposteur personnage', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application. Variante « Imposteur personnage » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A097', 'anime', 'M20', 2, 'Imposteur anime', 'Imposteur anime', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application. Variante « Imposteur anime » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A098', 'anime', 'M20', 3, 'Undercover animé', 'Undercover animé', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application. Variante « Undercover animé » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A099', 'anime', 'M20', 4, 'Traître de l’équipage', 'Traître de l’équipage', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application. Variante « Traître de l’équipage » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('A100', 'anime', 'M20', 5, 'Technique secrète en un mot', 'Technique secrète en un mot', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application. Variante « Technique secrète en un mot » (Anime & Manga).', 'masquee', 'masquee', 'Aucune base anime/manga vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base anime/manga vérifiée.'),
  ('C001', 'cinema', 'M01', 1, 'Acteur mystère', 'Acteur mystère', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points. Variante « Acteur mystère » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C002', 'cinema', 'M01', 2, 'Film mystère', 'Film mystère', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points. Variante « Film mystère » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C003', 'cinema', 'M01', 3, 'Série mystère', 'Série mystère', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points. Variante « Série mystère » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C004', 'cinema', 'M01', 4, 'Réalisateur mystère', 'Réalisateur mystère', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points. Variante « Réalisateur mystère » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C005', 'cinema', 'M01', 5, 'Rôle culte mystère', 'Rôle culte mystère', 'Les indices tombent un par un ; on tape le nom. Moins d’indices, plus de points. Variante « Rôle culte mystère » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C006', 'cinema', 'M02', 1, 'Dans quel film ?', 'Dans quel film ?', 'Quatre choix, un seul bon, quelques secondes. Variante « Dans quel film ? » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C007', 'cinema', 'M02', 2, 'Qui joue ce rôle ?', 'Qui joue ce rôle ?', 'Quatre choix, un seul bon, quelques secondes. Variante « Qui joue ce rôle ? » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C008', 'cinema', 'M02', 3, 'Qui a réalisé ?', 'Qui a réalisé ?', 'Quatre choix, un seul bon, quelques secondes. Variante « Qui a réalisé ? » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C009', 'cinema', 'M02', 4, 'Quelle année de sortie ?', 'Quelle année de sortie ?', 'Quatre choix, un seul bon, quelques secondes. Variante « Quelle année de sortie ? » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C010', 'cinema', 'M02', 5, 'Quelle plateforme ou chaîne d’origine ?', 'Quelle plateforme ou chaîne d’origine ?', 'Quatre choix, un seul bon, quelques secondes. Variante « Quelle plateforme ou chaîne d’origine ? » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C011', 'cinema', 'M03', 1, 'Tournages', 'Tournages', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points. Variante « Tournages » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C012', 'cinema', 'M03', 2, 'Castings', 'Castings', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points. Variante « Castings » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C013', 'cinema', 'M03', 3, 'Récompenses', 'Récompenses', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points. Variante « Récompenses » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C014', 'cinema', 'M03', 4, 'Box-office', 'Box-office', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points. Variante « Box-office » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C015', 'cinema', 'M03', 5, 'Séries et saisons', 'Séries et saisons', 'Swipe à droite si c’est vrai, à gauche si c’est faux ; les séries de bonnes réponses multiplient les points. Variante « Séries et saisons » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C016', 'cinema', 'M04', 1, 'Recettes', 'Recettes', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ? Variante « Recettes » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C017', 'cinema', 'M04', 2, 'Budget', 'Budget', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ? Variante « Budget » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C018', 'cinema', 'M04', 3, 'Durée', 'Durée', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ? Variante « Durée » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C019', 'cinema', 'M04', 4, 'Année de sortie', 'Année de sortie', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ? Variante « Année de sortie » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C020', 'cinema', 'M04', 5, 'Nombre de saisons', 'Nombre de saisons', 'Deux fiches ; la seconde valeur est-elle plus haute ou plus basse que la première ? Variante « Nombre de saisons » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C021', 'cinema', 'M05', 1, 'Combien d’entrées ?', 'Combien d’entrées ?', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points. Variante « Combien d’entrées ? » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C022', 'cinema', 'M05', 2, 'Quel budget ?', 'Quel budget ?', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points. Variante « Quel budget ? » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C023', 'cinema', 'M05', 3, 'Année de sortie', 'Année de sortie', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points. Variante « Année de sortie » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C024', 'cinema', 'M05', 4, 'Durée en minutes', 'Durée en minutes', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points. Variante « Durée en minutes » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C025', 'cinema', 'M05', 5, 'Nombre d’épisodes', 'Nombre d’épisodes', 'Chacun tape un nombre ; le plus proche de la valeur vérifiée gagne le plus de points. Variante « Nombre d’épisodes » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C026', 'cinema', 'M06', 1, 'Même saga', 'Même saga', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres. Variante « Même saga » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C027', 'cinema', 'M06', 2, 'Même acteur', 'Même acteur', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres. Variante « Même acteur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C028', 'cinema', 'M06', 3, 'Même réalisateur', 'Même réalisateur', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres. Variante « Même réalisateur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C029', 'cinema', 'M06', 4, 'Même genre', 'Même genre', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres. Variante « Même genre » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C030', 'cinema', 'M06', 5, 'Même décennie', 'Même décennie', 'Quatre éléments ; touche celui qui n’a pas le point commun avec les trois autres. Variante « Même décennie » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C031', 'cinema', 'M07', 1, 'Films d’un acteur', 'Films d’un acteur', 'Remets les cartes dans le bon ordre, en les touchant une par une. Variante « Films d’un acteur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C032', 'cinema', 'M07', 2, 'Films d’une saga', 'Films d’une saga', 'Remets les cartes dans le bon ordre, en les touchant une par une. Variante « Films d’une saga » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C033', 'cinema', 'M07', 3, 'Sorties de films', 'Sorties de films', 'Remets les cartes dans le bon ordre, en les touchant une par une. Variante « Sorties de films » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C034', 'cinema', 'M07', 4, 'Films d’un réalisateur', 'Films d’un réalisateur', 'Remets les cartes dans le bon ordre, en les touchant une par une. Variante « Films d’un réalisateur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C035', 'cinema', 'M07', 5, 'Événements d’une série', 'Événements d’une série', 'Remets les cartes dans le bon ordre, en les touchant une par une. Variante « Événements d’une série » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C036', 'cinema', 'M08', 1, 'Filmographie', 'Filmographie', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit. Variante « Filmographie » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C037', 'cinema', 'M08', 2, 'Films d’un réalisateur', 'Films d’un réalisateur', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit. Variante « Films d’un réalisateur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C038', 'cinema', 'M08', 3, 'Rôles successifs', 'Rôles successifs', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit. Variante « Rôles successifs » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C039', 'cinema', 'M08', 4, 'Lieux d’une intrigue', 'Lieux d’une intrigue', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit. Variante « Lieux d’une intrigue » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C040', 'cinema', 'M08', 5, 'Partenaires à l’écran', 'Partenaires à l’écran', 'Une suite d’étapes s’affiche ; trouve de qui ou de quoi il s’agit. Variante « Partenaires à l’écran » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C041', 'cinema', 'M09', 1, 'Acteur × genre', 'Acteur × genre', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne). Variante « Acteur × genre » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C042', 'cinema', 'M09', 2, 'Réalisateur × acteur', 'Réalisateur × acteur', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne). Variante « Réalisateur × acteur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C043', 'cinema', 'M09', 3, 'Saga × rôle', 'Saga × rôle', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne). Variante « Saga × rôle » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C044', 'cinema', 'M09', 4, 'Genre × décennie', 'Genre × décennie', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne). Variante « Genre × décennie » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C045', 'cinema', 'M09', 5, 'Studio × récompense', 'Studio × récompense', 'Cite un nom qui croise les deux critères annoncés (ligne × colonne). Variante « Studio × récompense » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C046', 'cinema', 'M10', 1, 'Plus grosses recettes', 'Plus grosses recettes', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum. Variante « Plus grosses recettes » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C047', 'cinema', 'M10', 2, 'Films les plus primés', 'Films les plus primés', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum. Variante « Films les plus primés » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C048', 'cinema', 'M10', 3, 'Plus gros budgets', 'Plus gros budgets', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum. Variante « Plus gros budgets » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C049', 'cinema', 'M10', 4, 'Séries les mieux notées', 'Séries les mieux notées', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum. Variante « Séries les mieux notées » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C050', 'cinema', 'M10', 5, 'Acteurs au plus gros box-office', 'Acteurs au plus gros box-office', 'Retrouve les éléments d’un classement sourcé et daté ; trois erreurs maximum. Variante « Acteurs au plus gros box-office » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C051', 'cinema', 'M11', 1, 'Films d’un acteur', 'Films d’un acteur', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo). Variante « Films d’un acteur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C052', 'cinema', 'M11', 2, 'Acteurs d’une saga', 'Acteurs d’une saga', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo). Variante « Acteurs d’une saga » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C053', 'cinema', 'M11', 3, 'Films d’un genre', 'Films d’un genre', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo). Variante « Films d’un genre » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C054', 'cinema', 'M11', 4, 'Films d’un réalisateur', 'Films d’un réalisateur', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo). Variante « Films d’un réalisateur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C055', 'cinema', 'M11', 5, 'Séries d’une plateforme', 'Séries d’une plateforme', 'Chacun son tour, un nom valide avant la fin du chrono, sans répéter ; une erreur élimine de la partie (hors solo). Variante « Séries d’une plateforme » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C056', 'cinema', 'M12', 1, 'Acteurs d’un même film', 'Acteurs d’un même film', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque. Variante « Acteurs d’un même film » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C057', 'cinema', 'M12', 2, 'Films avec acteur commun', 'Films avec acteur commun', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque. Variante « Films avec acteur commun » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C058', 'cinema', 'M12', 3, 'Dernière lettre, films', 'Dernière lettre, films', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque. Variante « Dernière lettre, films » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C059', 'cinema', 'M12', 4, 'Réalisateur puis film', 'Réalisateur puis film', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque. Variante « Réalisateur puis film » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C060', 'cinema', 'M12', 5, 'Relier deux acteurs', 'Relier deux acteurs', 'Chaque nom doit être lié au précédent ; le jeu vérifie le lien dans la bibliothèque. Variante « Relier deux acteurs » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C061', 'cinema', 'M13', 1, 'Alphabet des films', 'Alphabet des films', 'Trouve des noms selon la lettre imposée. Variante « Alphabet des films » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C062', 'cinema', 'M13', 2, 'Alphabet des séries', 'Alphabet des séries', 'Trouve des noms selon la lettre imposée. Variante « Alphabet des séries » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C063', 'cinema', 'M13', 3, 'Lettre imposée et genre', 'Lettre imposée et genre', 'Trouve des noms selon la lettre imposée. Variante « Lettre imposée et genre » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C064', 'cinema', 'M13', 4, 'Initiales d’un acteur', 'Initiales d’un acteur', 'Trouve des noms selon la lettre imposée. Variante « Initiales d’un acteur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C065', 'cinema', 'M13', 5, 'Petit bac ciné', 'Petit bac ciné', 'Trouve des noms selon la lettre imposée. Variante « Petit bac ciné » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C066', 'cinema', 'M14', 1, 'Acteur pixelisé', 'Acteur pixelisé', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés. Variante « Acteur pixelisé » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C067', 'cinema', 'M14', 2, 'Affiche zoomée', 'Affiche zoomée', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés. Variante « Affiche zoomée » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C068', 'cinema', 'M14', 3, 'Silhouette de héros', 'Silhouette de héros', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés. Variante « Silhouette de héros » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C069', 'cinema', 'M14', 4, 'Objet culte', 'Objet culte', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés. Variante « Objet culte » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C070', 'cinema', 'M14', 5, 'Scène floutée', 'Scène floutée', 'L’image s’éclaircit par étapes ; répondre tôt rapporte plus. Portraits et logos existants uniquement, droits fan assumés. Variante « Scène floutée » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C071', 'cinema', 'M15', 1, 'Générique de série', 'Générique de série', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation. Variante « Générique de série » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C072', 'cinema', 'M15', 2, 'Musique de film', 'Musique de film', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation. Variante « Musique de film » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C073', 'cinema', 'M15', 3, 'Réplique en VF', 'Réplique en VF', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation. Variante « Réplique en VF » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C074', 'cinema', 'M15', 4, 'Réplique en VO', 'Réplique en VO', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation. Variante « Réplique en VO » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C075', 'cinema', 'M15', 5, 'Bruitage célèbre', 'Bruitage célèbre', 'Écouter un court extrait et identifier la source. Masqué : aucun extrait audio avec droits d’utilisation. Variante « Bruitage célèbre » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C076', 'cinema', 'M16', 1, 'Film', 'Film', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche. Variante « Film » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C077', 'cinema', 'M16', 2, 'Série', 'Série', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche. Variante « Série » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C078', 'cinema', 'M16', 3, 'Scène culte', 'Scène culte', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche. Variante « Scène culte » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C079', 'cinema', 'M16', 4, 'Titre traduit mot à mot', 'Titre traduit mot à mot', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche. Variante « Titre traduit mot à mot » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C080', 'cinema', 'M16', 5, 'Acteur', 'Acteur', 'Décode une suite d’emojis construite sur les attributs vérifiés de la fiche. Variante « Acteur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C081', 'cinema', 'M17', 1, 'Acteur et rôle', 'Acteur et rôle', 'Retourne les cartes et associe les bonnes paires. Variante « Acteur et rôle » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C082', 'cinema', 'M17', 2, 'Film et réalisateur', 'Film et réalisateur', 'Retourne les cartes et associe les bonnes paires. Variante « Film et réalisateur » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C083', 'cinema', 'M17', 3, 'Film et année', 'Film et année', 'Retourne les cartes et associe les bonnes paires. Variante « Film et année » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C084', 'cinema', 'M17', 4, 'Réplique et film', 'Réplique et film', 'Retourne les cartes et associe les bonnes paires. Variante « Réplique et film » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C085', 'cinema', 'M17', 5, 'Héros et méchant', 'Héros et méchant', 'Retourne les cartes et associe les bonnes paires. Variante « Héros et méchant » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C086', 'cinema', 'M18', 1, 'Par recettes', 'Par recettes', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable. Variante « Par recettes » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C087', 'cinema', 'M18', 2, 'Par budget', 'Par budget', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable. Variante « Par budget » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C088', 'cinema', 'M18', 3, 'Par durée', 'Par durée', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable. Variante « Par durée » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C089', 'cinema', 'M18', 4, 'Par année de sortie', 'Par année de sortie', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable. Variante « Par année de sortie » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C090', 'cinema', 'M18', 5, 'Par nombre de saisons', 'Par nombre de saisons', 'Les éléments arrivent un par un ; place-les dans le classement sans voir la suite, selon une valeur vérifiable. Variante « Par nombre de saisons » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C091', 'cinema', 'M19', 1, 'Équipe de braquage', 'Équipe de braquage', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote. Variante « Équipe de braquage » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C092', 'cinema', 'M19', 2, 'Enchères d’acteurs', 'Enchères d’acteurs', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote. Variante « Enchères d’acteurs » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C093', 'cinema', 'M19', 3, 'Casting lié', 'Casting lié', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote. Variante « Casting lié » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C094', 'cinema', 'M19', 4, 'Équipe de survie', 'Équipe de survie', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote. Variante « Équipe de survie » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C095', 'cinema', 'M19', 5, 'Affiche au plus gros box-office', 'Affiche au plus gros box-office', 'Compose une équipe avec un budget ; le score vient de valeurs de jeu étiquetées « force », sans vote. Variante « Affiche au plus gros box-office » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C096', 'cinema', 'M20', 1, 'Imposteur film', 'Imposteur film', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application. Variante « Imposteur film » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C097', 'cinema', 'M20', 2, 'Imposteur série', 'Imposteur série', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application. Variante « Imposteur série » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C098', 'cinema', 'M20', 3, 'Undercover ciné', 'Undercover ciné', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application. Variante « Undercover ciné » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C099', 'cinema', 'M20', 4, 'Espion sur le plateau', 'Espion sur le plateau', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application. Variante « Espion sur le plateau » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.'),
  ('C100', 'cinema', 'M20', 5, 'Titre secret en un mot', 'Titre secret en un mot', 'Trois joueurs minimum. Rôle secret pour chacun sur le même téléphone, puis vote en touchant un nom ; discussions facultatives et hors application. Variante « Titre secret en un mot » (Cinéma & Séries).', 'masquee', 'masquee', 'Aucune base cinéma/séries vérifiée pour l’instant : variante masquée, aucun contenu fabriqué.', 'Online masqué : aucune base cinéma/séries vérifiée.')
on conflict (code) do update set
  universe = excluded.universe, engine_code = excluded.engine_code,
  variant_index = excluded.variant_index, name = excluded.name,
  subject = excluded.subject, description = excluded.description,
  status_local = excluded.status_local, status_online = excluded.status_online,
  reason_local = excluded.reason_local, reason_online = excluded.reason_online;

-- Contrôles attendus après application (lecture seule) :
--   select count(*) from emovie_data.game_variants;            -- 300
--   select status_local, status_online, count(*) from emovie_data.game_variants
--     group by 1, 2 order by 1, 2;  -- local/online 56, local/masquee 7, masquee/masquee 237
--   select * from emovie_data.variant_readiness where meets_threshold;

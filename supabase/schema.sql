-- ⚠️⚠️ PÉRIMÉ — NE PAS RÉAPPLIQUER SUR LE PROJET LIVE eMovie ⚠️⚠️
-- Ce fichier date du PROMPT 006 et ne correspond plus au schéma appliqué :
-- signatures divergentes (ex. qiduel_create_room(p_game, p_max, p_teams)
-- ici, contre p_game_id / p_players_min / p_players_max / p_teams_mode
-- appelés par le client ; qiduel_send_chat(p_text) ici contre p_body ;
-- snapshot {id, parametres, joueurs} ici contre {me, room, players, chat}
-- en live). Le réappliquer écraserait les RPC live et casserait les
-- salons. Il ne sert plus que de référence historique / base d'un
-- NOUVEAU projet vierge, à aligner ensuite sur les autres fichiers.
-- Les correctifs à appliquer en live sont listés en fin de fichier
-- (revokes helpers) et dans soiree.sql / compose.sql / imposteur.sql.
--
-- QIDUEL — salons & matchmaking (PROMPT 006), schéma Supabase prêt à appliquer.
-- Projet QIDUEL séparé de NOETIQ. Aucun secret dans ce fichier.
-- Principe : le navigateur envoie des INTENTIONS via RPC security definer.
-- Scores, rôles secrets, chrono et résultats : autorité serveur uniquement.
-- Aucune écriture directe client sur les tables (RLS + révocation).

create extension if not exists pgcrypto;

-- ---------- Tables ----------
create table if not exists public.qiduel_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  game_id text not null,
  visibility text not null check (visibility in ('prive','public','invitation')),
  status text not null default 'lobby' check (status in ('lobby','en-cours','ferme','expire')),
  host_user uuid not null references auth.users(id) on delete cascade,
  players_min int not null check (players_min between 2 and 12),
  players_max int not null check (players_max between 2 and 12),
  teams_mode text not null default 'individuel'
    check (teams_mode in ('individuel','choix','auto','duel-1v1','equilibrees','multi')),
  variant text not null default 'classique',
  round_seconds int not null default 60 check (round_seconds between 5 and 600),
  difficulty int not null default 2 check (difficulty between 1 and 3),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  last_activity timestamptz not null default now(),
  check (players_min <= players_max),
  check (teams_mode <> 'duel-1v1' or players_max = 2)
);
-- Code unique parmi les salons actifs seulement (réutilisable après expiration).
create unique index if not exists qiduel_rooms_code_actif
  on public.qiduel_rooms (code) where status in ('lobby','en-cours');
create index if not exists qiduel_rooms_publics
  on public.qiduel_rooms (game_id, created_at desc) where visibility = 'public' and status = 'lobby';

create table if not exists public.qiduel_room_players (
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  pseudo text not null check (char_length(pseudo) between 1 and 20),
  avatar text,
  role text not null default 'joueur' check (role in ('hote','joueur','spectateur')),
  team text,
  ready boolean not null default false,
  connection text not null default 'connecte' check (connection in ('connecte','absent','parti')),
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (room_id, user_id)
);
create unique index if not exists qiduel_pseudo_unique_salon
  on public.qiduel_room_players (room_id, lower(pseudo)) where connection <> 'parti';

create table if not exists public.qiduel_chat (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'joueur' check (kind in ('joueur','systeme')),
  pseudo text,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now()
);
create index if not exists qiduel_chat_room on public.qiduel_chat (room_id, created_at desc);

create table if not exists public.qiduel_invitations (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_pseudo text not null,
  status text not null default 'en-attente' check (status in ('en-attente','acceptee','refusee','expiree')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes'
);

create table if not exists public.qiduel_matchmaking (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pseudo text not null,
  game_id text not null,
  variant text not null default 'classique',
  difficulty int not null default 2 check (difficulty between 1 and 3),
  wanted int not null default 4 check (wanted between 2 and 12),
  status text not null default 'en-file' check (status in ('en-file','trouve','annule','repli')),
  room_id uuid references public.qiduel_rooms(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists qiduel_mm_file
  on public.qiduel_matchmaking (game_id, variant, wanted, created_at) where status = 'en-file';

create table if not exists public.qiduel_reports (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.qiduel_rooms(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  target_user uuid references auth.users(id) on delete set null,
  reason text check (char_length(reason) <= 200),
  status text not null default 'ouvert' check (status in ('ouvert','traite')),
  created_at timestamptz not null default now()
);
create table if not exists public.qiduel_blocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  blocked_user uuid not null references auth.users(id) on delete cascade,
  primary key (user_id, blocked_user)
);
-- Intentions de partie : idempotence, jamais de score client.
create table if not exists public.qiduel_game_actions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (room_id, user_id, idempotency_key)
);
-- Anti-abus : compteurs par fenêtre.
create table if not exists public.qiduel_rate_limits (
  user_id uuid not null,
  action text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (user_id, action, window_start)
);

-- ---------- RLS : lecture membre/public seulement, écriture RPC uniquement ----------
alter table public.qiduel_rooms enable row level security;
alter table public.qiduel_room_players enable row level security;
alter table public.qiduel_chat enable row level security;
alter table public.qiduel_invitations enable row level security;
alter table public.qiduel_matchmaking enable row level security;
alter table public.qiduel_reports enable row level security;
alter table public.qiduel_blocks enable row level security;
alter table public.qiduel_game_actions enable row level security;
alter table public.qiduel_rate_limits enable row level security;

create or replace function public.qiduel_is_member(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from qiduel_room_players
    where room_id = p_room and user_id = auth.uid() and connection <> 'parti');
$$;

drop policy if exists qiduel_rooms_read on public.qiduel_rooms;
create policy qiduel_rooms_read on public.qiduel_rooms for select to authenticated
  using (visibility = 'public' or public.qiduel_is_member(id));
drop policy if exists qiduel_players_read on public.qiduel_room_players;
create policy qiduel_players_read on public.qiduel_room_players for select to authenticated
  using (public.qiduel_is_member(room_id));
drop policy if exists qiduel_chat_read on public.qiduel_chat;
create policy qiduel_chat_read on public.qiduel_chat for select to authenticated
  using (public.qiduel_is_member(room_id)
    and not exists (select 1 from qiduel_blocks b
      where b.user_id = auth.uid() and b.blocked_user = qiduel_chat.user_id));
drop policy if exists qiduel_mm_read on public.qiduel_matchmaking;
create policy qiduel_mm_read on public.qiduel_matchmaking for select to authenticated
  using (user_id = auth.uid());
drop policy if exists qiduel_blocks_rw on public.qiduel_blocks;
create policy qiduel_blocks_rw on public.qiduel_blocks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Aucune policy insert/update/delete sur rooms/players/chat/invitations/actions :
-- seules les RPC security definer ci-dessous écrivent.

-- ---------- Helpers ----------
create or replace function public.qiduel_new_code()
returns text language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text; i int;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from qiduel_rooms where code = c and status in ('lobby','en-cours'));
  end loop;
  return c;
end $$;

create or replace function public.qiduel_rate_check(p_action text, p_max int, p_window interval)
returns void language plpgsql security definer set search_path = public as $$
declare w timestamptz := date_trunc('minute', now()); n int;
begin
  insert into qiduel_rate_limits(user_id, action, window_start, hits)
  values (auth.uid(), p_action, w, 1)
  on conflict (user_id, action, window_start)
  do update set hits = qiduel_rate_limits.hits + 1
  returning hits into n;
  if n > p_max then raise exception 'Trop de tentatives, réessaie dans une minute'; end if;
end $$;

create or replace function public.qiduel_system_msg(p_room uuid, p_text text)
returns void language sql security definer set search_path = public as $$
  insert into qiduel_chat(room_id, kind, body) values (p_room, 'systeme', p_text);
$$;

create or replace function public.qiduel_touch(p_room uuid)
returns void language sql security definer set search_path = public as $$
  update qiduel_rooms set last_activity = now() where id = p_room;
$$;

-- ---------- RPC salons ----------
create or replace function public.qiduel_create_room(
  p_pseudo text, p_game text, p_visibility text default 'prive',
  p_max int default 8, p_teams text default 'individuel', p_variant text default 'classique',
  p_round_seconds int default 60, p_difficulty int default 2)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  perform qiduel_rate_check('create_room', 10, interval '1 minute');
  insert into qiduel_rooms(code, game_id, visibility, host_user, players_min, players_max,
    teams_mode, variant, round_seconds, difficulty)
  values (qiduel_new_code(), p_game, p_visibility, auth.uid(), 2, p_max,
    p_teams, p_variant, p_round_seconds, p_difficulty)
  returning * into r;
  insert into qiduel_room_players(room_id, user_id, pseudo, avatar, role)
  values (r.id, auth.uid(), left(trim(p_pseudo),20), upper(left(trim(p_pseudo),1)), 'hote');
  perform qiduel_system_msg(r.id, trim(p_pseudo) || ' a créé le salon');
  return jsonb_build_object('room_id', r.id, 'code', r.code);
end $$;

create or replace function public.qiduel_join_room(p_code text, p_pseudo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; n int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  perform qiduel_rate_check('join_room', 20, interval '1 minute'); -- anti-énumération des codes
  select * into r from qiduel_rooms where code = upper(trim(p_code)) and status in ('lobby','en-cours');
  if not found then raise exception 'Salon introuvable : vérifie le code.'; end if;
  if r.last_activity < now() - interval '2 hours' then
    update qiduel_rooms set status = 'expire' where id = r.id;
    raise exception 'Salon expiré : demande un nouveau code à ton ami.';
  end if;
  if r.status <> 'lobby' then raise exception 'Salon fermé : la partie a commencé ou l’hôte l’a fermé.'; end if;
  if exists (select 1 from qiduel_room_players where room_id = r.id and user_id = auth.uid() and connection <> 'parti') then
    return jsonb_build_object('room_id', r.id, 'code', r.code, 'deja_present', true);
  end if;
  select count(*) into n from qiduel_room_players where room_id = r.id and connection <> 'parti';
  if n >= r.players_max then raise exception 'Salon complet : plus de place libre.'; end if;
  if r.visibility = 'invitation' and not exists (
      select 1 from qiduel_invitations i where i.room_id = r.id and i.status = 'en-attente'
        and i.expires_at > now() and lower(i.to_pseudo) = lower(trim(p_pseudo))) then
    raise exception 'Salon sur invitation uniquement.';
  end if;
  insert into qiduel_room_players(room_id, user_id, pseudo, avatar, role)
  values (r.id, auth.uid(), left(trim(p_pseudo),20), upper(left(trim(p_pseudo),1)), 'joueur')
  on conflict (room_id, user_id) do update
    set pseudo = excluded.pseudo, connection = 'connecte', last_seen = now();
  update qiduel_invitations set status = 'acceptee'
    where room_id = r.id and lower(to_pseudo) = lower(trim(p_pseudo)) and status = 'en-attente';
  perform qiduel_system_msg(r.id, trim(p_pseudo) || ' a rejoint le salon');
  perform qiduel_touch(r.id);
  return jsonb_build_object('room_id', r.id, 'code', r.code);
end $$;

create or replace function public.qiduel_public_rooms(p_game text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select r.code, r.game_id, r.variant, r.difficulty, r.players_max as max,
      (select count(*) from qiduel_room_players p where p.room_id = r.id and p.connection <> 'parti') as players
    from qiduel_rooms r
    where r.visibility = 'public' and r.status = 'lobby'
      and (p_game is null or r.game_id = p_game)
      and r.last_activity > now() - interval '2 hours'
    order by r.created_at desc limit 30) x;
$$;

create or replace function public.qiduel_room_snapshot(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r qiduel_rooms;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable : vérifie le code.'; end if;
  select * into r from qiduel_rooms where id = p_room;
  return jsonb_build_object(
    'id', r.id, 'code', r.code, 'statut', r.status,
    'parametres', jsonb_build_object('jeuId', r.game_id, 'visibilite', r.visibility,
      'joueursMin', r.players_min, 'joueursMax', r.players_max, 'modeEquipes', r.teams_mode,
      'variante', r.variant, 'dureeMancheSec', r.round_seconds, 'difficulte', r.difficulty),
    'joueurs', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.user_id, 'pseudo', p.pseudo, 'avatar', p.avatar, 'role', p.role,
        'equipe', p.team, 'pret', p.ready, 'connexion', p.connection,
        'moi', p.user_id = auth.uid()) order by p.joined_at), '[]'::jsonb)
      from qiduel_room_players p where p.room_id = r.id and p.connection <> 'parti'),
    'chat', (select coalesce(jsonb_agg(c order by c.a), '[]'::jsonb) from (
        select jsonb_build_object('type', kind, 'pseudo', pseudo, 'texte', body, 'a', created_at) as c,
               created_at as a
        from qiduel_chat where room_id = r.id
          and not exists (select 1 from qiduel_blocks b
            where b.user_id = auth.uid() and b.blocked_user = qiduel_chat.user_id)
        order by created_at desc limit 80) s));
end $$;

create or replace function public.qiduel_set_ready(p_room uuid, p_ready boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update qiduel_room_players set ready = p_ready, last_seen = now(), connection = 'connecte'
   where room_id = p_room and user_id = auth.uid() and connection <> 'parti';
  if not found then raise exception 'Joueur introuvable'; end if;
  perform qiduel_touch(p_room);
end $$;

create or replace function public.qiduel_heartbeat(p_room uuid)
returns void language sql security definer set search_path = public as $$
  update qiduel_room_players set last_seen = now(), connection = 'connecte'
   where room_id = p_room and user_id = auth.uid() and connection <> 'parti';
$$;

create or replace function public.qiduel_leave_room(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; nouveau uuid; pseudo text;
begin
  select * into r from qiduel_rooms where id = p_room;
  select p.pseudo into pseudo from qiduel_room_players p where p.room_id = p_room and p.user_id = auth.uid();
  update qiduel_room_players set connection = 'parti', role = 'joueur'
   where room_id = p_room and user_id = auth.uid();
  perform qiduel_system_msg(p_room, coalesce(pseudo,'Un joueur') || ' a quitté le salon');
  if r.host_user = auth.uid() then
    select user_id into nouveau from qiduel_room_players
     where room_id = p_room and connection = 'connecte' order by joined_at limit 1;
    if nouveau is not null then
      update qiduel_rooms set host_user = nouveau where id = p_room;
      update qiduel_room_players set role = 'hote' where room_id = p_room and user_id = nouveau;
      perform qiduel_system_msg(p_room, 'Nouvel hôte désigné automatiquement');
    else
      update qiduel_rooms set status = 'ferme' where id = p_room;
    end if;
  end if;
  perform qiduel_touch(p_room);
end $$;

create or replace function public.qiduel_host_action(p_room uuid, p_action text, p_target uuid default null, p_patch jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms;
begin
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then raise exception 'Action réservée à l’hôte.'; end if;
  if p_action = 'kick' then
    update qiduel_room_players set connection = 'parti'
     where room_id = p_room and user_id = p_target and user_id <> auth.uid();
    perform qiduel_system_msg(p_room, 'Un joueur a été retiré du salon');
  elsif p_action = 'transfer' then
    if not exists (select 1 from qiduel_room_players where room_id = p_room and user_id = p_target and connection <> 'parti') then
      raise exception 'Joueur introuvable'; end if;
    update qiduel_room_players set role = 'joueur' where room_id = p_room and user_id = auth.uid();
    update qiduel_room_players set role = 'hote' where room_id = p_room and user_id = p_target;
    update qiduel_rooms set host_user = p_target where id = p_room;
  elsif p_action = 'close' then
    update qiduel_rooms set status = 'ferme' where id = p_room;
  elsif p_action = 'settings' and r.status = 'lobby' then
    update qiduel_rooms set
      variant = coalesce(p_patch->>'variante', variant),
      teams_mode = coalesce(p_patch->>'modeEquipes', teams_mode),
      round_seconds = coalesce((p_patch->>'dureeMancheSec')::int, round_seconds),
      difficulty = coalesce((p_patch->>'difficulte')::int, difficulty),
      players_max = coalesce((p_patch->>'joueursMax')::int, players_max)
     where id = p_room;
  elsif p_action = 'regen_code' then
    update qiduel_rooms set code = qiduel_new_code() where id = p_room;
  else
    raise exception 'Action hôte inconnue ou interdite dans cet état';
  end if;
  perform qiduel_touch(p_room);
end $$;

create or replace function public.qiduel_start_game(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; n int; prets int;
begin
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then raise exception 'Action réservée à l’hôte.'; end if;
  if r.status <> 'lobby' then raise exception 'Salon fermé : la partie a commencé ou l’hôte l’a fermé.'; end if;
  select count(*), count(*) filter (where ready or role = 'hote') into n, prets
    from qiduel_room_players where room_id = p_room and connection <> 'parti';
  if n < r.players_min or prets < n then raise exception 'Pas assez de joueurs prêts pour lancer.'; end if;
  update qiduel_rooms set status = 'en-cours', last_activity = now() where id = p_room;
  perform qiduel_system_msg(p_room, 'Partie lancée');
  return jsonb_build_object('room_id', r.id, 'game_id', r.game_id, 'variant', r.variant, 'players', n);
end $$;

-- ---------- Chat / invitations / modération ----------
create or replace function public.qiduel_send_chat(p_room uuid, p_text text)
returns void language plpgsql security definer set search_path = public as $$
declare pseudo text;
begin
  if not qiduel_is_member(p_room) then raise exception 'Joueur introuvable'; end if;
  perform qiduel_rate_check('chat', 30, interval '1 minute');
  select p.pseudo into pseudo from qiduel_room_players p where p.room_id = p_room and p.user_id = auth.uid();
  insert into qiduel_chat(room_id, user_id, kind, pseudo, body)
  values (p_room, auth.uid(), 'joueur', pseudo, left(trim(p_text), 280));
  perform qiduel_touch(p_room);
end $$;

create or replace function public.qiduel_invite(p_room uuid, p_pseudo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare inv qiduel_invitations; n int;
begin
  if not qiduel_is_member(p_room) then raise exception 'Joueur introuvable'; end if;
  select count(*) into n from qiduel_invitations
   where from_user = auth.uid() and status = 'en-attente' and expires_at > now();
  if n >= 5 then raise exception 'Trop d’invitations actives : attends ou annule'; end if;
  insert into qiduel_invitations(room_id, from_user, to_pseudo)
  values (p_room, auth.uid(), left(trim(p_pseudo),20)) returning * into inv;
  return jsonb_build_object('id', inv.id, 'expires_at', inv.expires_at);
end $$;

create or replace function public.qiduel_report(p_room uuid, p_target uuid, p_reason text default '')
returns void language sql security definer set search_path = public as $$
  insert into qiduel_reports(room_id, from_user, target_user, reason)
  values (p_room, auth.uid(), p_target, left(p_reason, 200));
$$;

-- ---------- Matchmaking ----------
create or replace function public.qiduel_enqueue_matchmaking(
  p_pseudo text, p_game text, p_variant text default 'classique',
  p_difficulty int default 2, p_wanted int default 4)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e qiduel_matchmaking;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  perform qiduel_rate_check('matchmaking', 10, interval '1 minute');
  update qiduel_matchmaking set status = 'annule' where user_id = auth.uid() and status = 'en-file';
  insert into qiduel_matchmaking(user_id, pseudo, game_id, variant, difficulty, wanted)
  values (auth.uid(), left(trim(p_pseudo),20), p_game, p_variant, p_difficulty, p_wanted)
  returning * into e;
  perform qiduel_try_matchmaking(e.id);
  select * into e from qiduel_matchmaking where id = e.id;
  return jsonb_build_object('id', e.id, 'statut', e.status, 'room_id', e.room_id);
end $$;

create or replace function public.qiduel_try_matchmaking(p_entry uuid)
returns void language plpgsql security definer set search_path = public as $$
declare graine qiduel_matchmaking; groupe uuid[]; r qiduel_rooms; membre qiduel_matchmaking;
begin
  select * into graine from qiduel_matchmaking where id = p_entry and status = 'en-file';
  if not found then return; end if;
  select array_agg(id order by created_at) into groupe from (
    select id, created_at from qiduel_matchmaking
     where status = 'en-file' and game_id = graine.game_id and variant = graine.variant
       and wanted = graine.wanted and abs(difficulty - graine.difficulty) <= 1
     order by created_at limit graine.wanted) s;
  if groupe is null or array_length(groupe, 1) < graine.wanted then return; end if;
  insert into qiduel_rooms(code, game_id, visibility, host_user, players_min, players_max,
    teams_mode, variant, difficulty)
  values (qiduel_new_code(), graine.game_id, 'public', graine.user_id, 2, graine.wanted,
    'individuel', graine.variant, graine.difficulty)
  returning * into r;
  for membre in select * from qiduel_matchmaking where id = any(groupe) loop
    insert into qiduel_room_players(room_id, user_id, pseudo, avatar, role)
    values (r.id, membre.user_id, membre.pseudo, upper(left(membre.pseudo,1)),
      case when membre.user_id = graine.user_id then 'hote' else 'joueur' end)
    on conflict (room_id, user_id) do nothing;
  end loop;
  update qiduel_matchmaking set status = 'trouve', room_id = r.id where id = any(groupe);
  perform qiduel_system_msg(r.id, 'Groupe trouvé par matchmaking');
end $$;

create or replace function public.qiduel_matchmaking_status(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e qiduel_matchmaking;
begin
  perform qiduel_try_matchmaking(p_id);
  select * into e from qiduel_matchmaking where id = p_id and user_id = auth.uid();
  if not found then raise exception 'File introuvable'; end if;
  if e.status = 'en-file' and e.created_at < now() - interval '45 seconds' then
    update qiduel_matchmaking set status = 'repli' where id = e.id;
    e.status := 'repli';
  end if;
  return jsonb_build_object('id', e.id, 'statut', e.status, 'room_id', e.room_id);
end $$;

create or replace function public.qiduel_cancel_matchmaking(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update qiduel_matchmaking set status = 'annule'
   where id = p_id and user_id = auth.uid() and status = 'en-file';
$$;

-- ---------- Intentions de partie (scores jamais client) ----------
create or replace function public.qiduel_submit_action(
  p_room uuid, p_key text, p_kind text, p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not qiduel_is_member(p_room) then raise exception 'Joueur introuvable'; end if;
  if exists (select 1 from qiduel_rooms where id = p_room and status <> 'en-cours') then
    raise exception 'Partie non commencée'; end if;
  -- payload = intention seulement ; tout champ score/points est ignoré par l'autorité.
  insert into qiduel_game_actions(room_id, user_id, idempotency_key, kind, payload)
  values (p_room, auth.uid(), p_key, p_kind, p_payload - 'score' - 'points')
  on conflict (room_id, user_id, idempotency_key) do nothing;
  return jsonb_build_object('recu', true);
end $$;

-- ---------- Entretien : expiration / nettoyage (cron ou Edge Function) ----------
create or replace function public.qiduel_cleanup()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update qiduel_rooms set status = 'expire'
   where status = 'lobby' and last_activity < now() - interval '2 hours';
  get diagnostics n = row_count;
  update qiduel_room_players set connection = 'absent'
   where connection = 'connecte' and last_seen < now() - interval '90 seconds';
  update qiduel_invitations set status = 'expiree'
   where status = 'en-attente' and expires_at <= now();
  update qiduel_matchmaking set status = 'repli'
   where status = 'en-file' and created_at < now() - interval '45 seconds';
  delete from qiduel_rate_limits where window_start < now() - interval '1 day';
  return n;
end $$;

-- Realtime : diffusion des changements salons/joueurs/chat aux membres (RLS appliquée).
-- Si la publication existe déjà, ces lignes peuvent être ignorées en cas d'erreur doublon.
do $$ begin
  alter publication supabase_realtime add table public.qiduel_rooms;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.qiduel_room_players;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.qiduel_chat;
exception when duplicate_object then null; end $$;

revoke all on all tables in schema public from anon;
grant select on public.qiduel_rooms, public.qiduel_room_players, public.qiduel_chat,
  public.qiduel_matchmaking, public.qiduel_blocks to authenticated;
grant insert, delete on public.qiduel_blocks to authenticated;

-- ---------- Droits fonctions : helpers fermés, RPC aux connectés ----------
-- À appliquer en live (bloc idempotent, sans toucher aux définitions) :
-- les helpers security definer ne doivent pas être appelables via l'API
-- REST par anon/authenticated. qiduel_is_member reste exécutable par
-- authenticated car les policies RLS l'évaluent avec les droits de
-- l'appelant ; il est fermé à public/anon.
revoke all on function public.qiduel_new_code(),
  public.qiduel_rate_check(text, int, interval),
  public.qiduel_system_msg(uuid, text),
  public.qiduel_touch(uuid),
  public.qiduel_try_matchmaking(uuid),
  public.qiduel_cleanup()
  from public, anon, authenticated;
revoke all on function public.qiduel_is_member(uuid) from public, anon;
grant execute on function public.qiduel_is_member(uuid) to authenticated;

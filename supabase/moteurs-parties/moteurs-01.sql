-- eMovie moteurs partie 01 — structure et helpers
-- Appliquer dans l'ordre numérique, après schema.sql et imposteur.sql. Idempotent, ne supprime rien.

-- eMovie : The Game — Moteurs catalogue 300 online M01/M02/M03 (étape 2, 2026-12-23)
-- À appliquer APRÈS schema.sql et imposteur.sql, dans le projet Supabase eMovie
-- (dsqtgihaspkyustujqot). Idempotent : réappliquer ne supprime ni salons ni parties.
-- Salon réutilisé : game_id='catalogue300', variant=code fiche (F001–F015).
-- Autorité serveur : question tirée ici, réponse ici, chrono ici, scores ici.
-- La réponse, l'explication et les résultats ne sortent par RPC qu'en phase
-- revelation/fini. Tables : RLS activée, zéro policy, accès direct révoqué.
-- Banque générée depuis la bibliothèque football vérifiée (generer-banque-moteurs.mjs) :
-- M01 indices F001–F005, M02 QCM F006–F010, M03 vrai/faux F011–F015.

create table if not exists public.emovie_moteur_banque (
  id text primary key,
  code text not null check (code ~ '^F0(0[1-9]|1[0-5])$'),
  moteur text not null check (moteur in ('M01','M02','M03')),
  entite text not null,
  question text not null,
  indices jsonb,
  choix jsonb,
  reponse text not null,
  aliases jsonb,
  explication text not null,
  source jsonb
);
create index if not exists emovie_moteur_banque_code on public.emovie_moteur_banque (code);

create table if not exists public.emovie_moteur_parties (
  room_id uuid primary key references public.qiduel_rooms(id) on delete cascade,
  partie_no int not null default 1,
  code text not null,
  moteur text not null check (moteur in ('M01','M02','M03')),
  phase text not null default 'question'
    check (phase in ('question','revelation','fini')),
  manche int not null default 1,
  manches int not null default 5 check (manches in (3,5,10)),
  niveau text not null default 'normal' check (niveau in ('facile','normal','expert')),
  chrono_sec int not null default 10 check (chrono_sec = 0 or chrono_sec between 5 and 90),
  question_id text references public.emovie_moteur_banque(id),
  questions_utilisees text[] not null default '{}',
  entites_utilisees text[] not null default '{}',
  debut_manche timestamptz not null default now(),
  deadline timestamptz,
  revelation_a timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.emovie_moteur_joueurs (
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  pseudo text not null,
  score int not null default 0,
  score_avant int not null default 0,
  bonnes int not null default 0,
  mauvaises int not null default 0,
  serie int not null default 0,
  serie_avant int not null default 0,
  meilleure_serie int not null default 0,
  indices_reveles int not null default 1,
  a_repondu boolean not null default false,
  valeur text,
  correct boolean,
  points_manche int,
  detail text,
  repondu_a timestamptz,
  vu_a timestamptz not null default now(),
  primary key (room_id, user_id)
);

alter table public.emovie_moteur_banque enable row level security;
alter table public.emovie_moteur_parties enable row level security;
alter table public.emovie_moteur_joueurs enable row level security;
revoke all on public.emovie_moteur_banque, public.emovie_moteur_parties,
  public.emovie_moteur_joueurs from anon, authenticated;

-- Helpers salons (redéclarés à l'identique d'imposteur.sql, réapplication autonome).
create or replace function public.qiduel_is_member(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from qiduel_room_players
    where room_id = p_room and user_id = auth.uid() and connection <> 'parti');
$$;
create or replace function public.qiduel_system_msg(p_room uuid, p_text text)
returns void language sql security definer set search_path = public as $$
  insert into qiduel_chat(room_id, kind, body) values (p_room, 'systeme', p_text);
$$;
create or replace function public.qiduel_touch(p_room uuid)
returns void language sql security definer set search_path = public as $$
  update qiduel_rooms set last_activity = now() where id = p_room;
$$;
create or replace function public.emovie_norm(p text)
returns text language sql immutable as $$
  select trim(regexp_replace(regexp_replace(
    translate(lower(coalesce(p,'')),
      'àáâäèéêëìíîïòóôöùúûüýÿçñøæœ',
      'aaaaeeeeiiiioooouuuuyycnoae'),
    '[^a-z0-9 ]', ' ', 'g'), ' +', ' ', 'g'))
$$;

-- Distance de Levenshtein bornée (tolérance fautes M01, sans extension).
create or replace function public.emovie_distance(a text, b text)
returns int language plpgsql immutable as $$
declare la int := length(a); lb int := length(b); d int[]; i int; j int; cout int;
begin
  if abs(la - lb) > 3 then return 99; end if;
  d := array_fill(0, array[la + 1, lb + 1]);
  for i in 0..la loop d[i + 1][1] := i; end loop;
  for j in 0..lb loop d[1][j + 1] := j; end loop;
  for i in 1..la loop
    for j in 1..lb loop
      cout := case when substr(a, i, 1) = substr(b, j, 1) then 0 else 1 end;
      d[i + 1][j + 1] := least(d[i][j + 1] + 1, d[i + 1][j] + 1, d[i][j] + cout);
    end loop;
  end loop;
  return d[la + 1][lb + 1];
end $$;

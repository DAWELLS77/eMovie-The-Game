-- eMovie — compte, amis, présence, progression, notifications, push, classement
-- et matchmaking public (projet Supabase eMovie dsqtgihaspkyustujqot).
--
-- À appliquer APRÈS les salons (qiduel_rooms / qiduel_room_players) et les
-- moteurs (emovie_moteur_parties / emovie_moteur_joueurs). Ne pas réappliquer
-- schema.sql pour ce fichier : il est idempotent et ne crée que ses propres
-- tables, plus les RPC de matchmaking compatibles avec le client existant.
-- L'auth anonyme Supabase donne le rôle authenticated ; le provider Google
-- reste à activer dans le dashboard Supabase (Authentication > Providers),
-- aucun SQL ne peut l'activer. Aucun secret dans ce fichier.
--
-- Principe : RLS activée partout, aucun accès direct client aux tables
-- (revoke), tout passe par des RPC security definer à search_path figé.
-- L'XP et les points ne sont jamais acceptés depuis le client.
--
-- Valeurs acceptées (alignées sur le client social existant) :
--   visibilite  : 'public' | 'amis' | 'prive'
--   invitations : 'tous' | 'amis' | 'personne'
--   statut      : 'en-ligne' | 'hors-ligne' | 'en-partie' | 'disponible'
--                 | 'occupe'   (les variantes avec '_' sont normalisées)
--   univers     : 'tous' | 'foot' | 'anime' | 'cinema' (ou F / A / C)

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.emovie_profils (
  user_id uuid primary key references auth.users(id) on delete cascade,
  public_id text not null unique
    check (char_length(public_id) between 3 and 32),
  pseudo text not null check (char_length(pseudo) between 1 and 20),
  avatar text check (avatar is null or char_length(avatar) <= 64),
  presentation text not null default '' check (char_length(presentation) <= 280),
  visibilite text not null default 'public'
    check (visibilite in ('public','amis','prive')),
  invitations text not null default 'tous'
    check (invitations in ('tous','amis','personne')),
  presence_visible boolean not null default true,
  statut text not null default 'en-ligne'
    check (statut in ('en-ligne','hors-ligne','en-partie','disponible','occupe')),
  xp_total int not null default 0 check (xp_total >= 0),
  niveau int not null default 1 check (niveau >= 1),
  -- Points compétitifs hors moteur : jamais alimentés par la synchro de
  -- progression ni par les scores moteur (voir classement, anti double
  -- comptage). Réservés à un éventuel système serveur distinct.
  points_competitifs int not null default 0 check (points_competitifs >= 0),
  victoires int not null default 0 check (victoires >= 0),
  parties int not null default 0 check (parties >= 0),
  updated_at timestamptz not null default now()
);
-- public_id unique aussi à la casse près (recherche insensible à la casse).
create unique index if not exists emovie_profils_public_id_lower
  on public.emovie_profils (lower(public_id));
create index if not exists emovie_profils_pseudo_lower
  on public.emovie_profils (lower(pseudo));

create table if not exists public.emovie_amis (
  de uuid not null references auth.users(id) on delete cascade,
  vers uuid not null references auth.users(id) on delete cascade,
  statut text not null default 'en_attente'
    check (statut in ('en_attente','accepte')),
  created timestamptz not null default now(),
  primary key (de, vers),
  check (de <> vers)
);
create index if not exists emovie_amis_vers
  on public.emovie_amis (vers, statut, created desc);
create index if not exists emovie_amis_de
  on public.emovie_amis (de, statut, created desc);

create table if not exists public.emovie_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  statut text not null default 'en-ligne'
    check (statut in ('en-ligne','hors-ligne','en-partie','disponible','occupe')),
  last_seen timestamptz not null default now()
);

create table if not exists public.emovie_progression_evenements (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null check (char_length(event_id) between 1 and 128),
  type text not null check (type in ('partie','victoire','defi','mission')),
  univers text not null default 'tous'
    check (univers in ('tous','foot','anime','cinema')),
  -- XP réellement accordée par le serveur (peut être 0 si plafond du jour
  -- atteint) ; jamais la valeur envoyée par le client.
  xp int not null default 0 check (xp between 0 and 30),
  created timestamptz not null default now(),
  primary key (user_id, event_id)
);
create index if not exists emovie_progression_user_created
  on public.emovie_progression_evenements (user_id, created desc);

create table if not exists public.emovie_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (char_length(type) between 1 and 64),
  titre text not null check (char_length(titre) between 1 and 120),
  texte text not null default '' check (char_length(texte) <= 500),
  lu boolean not null default false,
  created timestamptz not null default now(),
  cle text not null check (char_length(cle) between 1 and 160),
  unique (user_id, cle)
);
create index if not exists emovie_notifications_user
  on public.emovie_notifications (user_id, lu, created desc);

create table if not exists public.emovie_push_abonnements (
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 1 and 2048),
  p256dh text not null check (char_length(p256dh) between 1 and 512),
  auth text not null check (char_length(auth) between 1 and 512),
  created timestamptz not null default now()
);
create index if not exists emovie_push_user
  on public.emovie_push_abonnements (user_id);

create table if not exists public.emovie_matchmaking (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pseudo text not null check (char_length(pseudo) between 1 and 20),
  jeu text not null check (char_length(jeu) between 1 and 64),
  variante text not null default 'classique'
    check (char_length(variante) between 1 and 64),
  difficulte int not null default 2 check (difficulte between 1 and 3),
  joueurs_voulus int not null default 4 check (joueurs_voulus between 2 and 12),
  statut text not null default 'en-file'
    check (statut in ('en-file','trouve','annule')),
  room_id uuid references public.qiduel_rooms(id) on delete set null,
  created timestamptz not null default now()
);
create index if not exists emovie_matchmaking_file
  on public.emovie_matchmaking (jeu, variante, statut, created);
create index if not exists emovie_matchmaking_user
  on public.emovie_matchmaking (user_id, statut, created desc);

create table if not exists public.emovie_blocages (
  bloquant uuid not null references auth.users(id) on delete cascade,
  bloque uuid not null references auth.users(id) on delete cascade,
  created timestamptz not null default now(),
  primary key (bloquant, bloque),
  check (bloquant <> bloque)
);

create table if not exists public.emovie_signalements (
  id uuid primary key default gen_random_uuid(),
  signaleur uuid not null references auth.users(id) on delete cascade,
  signale uuid not null references auth.users(id) on delete cascade,
  raison text not null check (char_length(raison) between 1 and 500),
  statut text not null default 'ouvert' check (statut in ('ouvert','traite')),
  created timestamptz not null default now(),
  check (signaleur <> signale)
);
create index if not exists emovie_signalements_signale
  on public.emovie_signalements (signale, statut, created desc);

-- RLS activée, aucun accès direct : seules les RPC ci-dessous écrivent/lisent.
-- Volontairement aucune policy : sans policy, anon/authenticated ne voient rien.
alter table public.emovie_profils enable row level security;
alter table public.emovie_amis enable row level security;
alter table public.emovie_presence enable row level security;
alter table public.emovie_progression_evenements enable row level security;
alter table public.emovie_notifications enable row level security;
alter table public.emovie_push_abonnements enable row level security;
alter table public.emovie_matchmaking enable row level security;
alter table public.emovie_blocages enable row level security;
alter table public.emovie_signalements enable row level security;

revoke all on public.emovie_profils, public.emovie_amis, public.emovie_presence,
  public.emovie_progression_evenements, public.emovie_notifications,
  public.emovie_push_abonnements, public.emovie_matchmaking,
  public.emovie_blocages, public.emovie_signalements
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers internes (non exposés au client, voir revoke en fin de fichier)
-- ---------------------------------------------------------------------------

create or replace function public.emovie_exiger_auth()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Connexion requise'; end if;
  return v_uid;
end $$;

-- Même formule que le client : niveau = floor(sqrt(xp / 100)) + 1.
create or replace function public.emovie_niveau(p_xp int)
returns int language sql immutable security definer set search_path = public as $$
  select greatest(1, floor(sqrt(greatest(coalesce(p_xp, 0), 0)::numeric / 100))::int + 1);
$$;

-- Normalise un statut client ; retourne null si la valeur est inconnue.
create or replace function public.emovie_statut_normalise(p_statut text)
returns text language sql immutable security definer set search_path = public as $$
  select case replace(lower(trim(coalesce(p_statut, ''))), '_', '-')
    when 'en-ligne' then 'en-ligne'
    when 'hors-ligne' then 'hors-ligne'
    when 'en-partie' then 'en-partie'
    when 'disponible' then 'disponible'
    when 'occupe' then 'occupe'
    when 'occupé' then 'occupe'
    else null
  end;
$$;

create or replace function public.emovie_public_id_libre()
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text; i int;
begin
  loop
    c := 'QD-';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (
      select 1 from emovie_profils where lower(public_id) = lower(c));
  end loop;
  return c;
end $$;

-- Crée un profil minimal si besoin (ex. première synchro après Google),
-- sinon retourne le profil existant sans le modifier.
create or replace function public.emovie_assurer_profil()
returns public.emovie_profils
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_profil emovie_profils;
  v_pseudo text;
begin
  select * into v_profil from emovie_profils where user_id = v_uid;
  if found then return v_profil; end if;
  select left(trim(coalesce(
           nullif(raw_user_meta_data->>'pseudo', ''),
           nullif(raw_user_meta_data->>'name', ''),
           nullif(raw_user_meta_data->>'full_name', ''),
           'Joueur')), 20)
    into v_pseudo
    from auth.users where id = v_uid;
  if v_pseudo is null or v_pseudo = '' then v_pseudo := 'Joueur'; end if;
  loop
    begin
      insert into emovie_profils (user_id, public_id, pseudo)
      values (v_uid, public.emovie_public_id_libre(), v_pseudo)
      on conflict (user_id) do nothing
      returning * into v_profil;
      exit;
    exception when unique_violation then
      -- public_id tiré déjà pris entre-temps : on retire un autre.
      null;
    end;
  end loop;
  if v_profil.user_id is null then
    select * into v_profil from emovie_profils where user_id = v_uid;
  end if;
  return v_profil;
end $$;

-- Notification idempotente par (user_id, cle) : réémettre la même cle
-- rafraîchit le contenu et repasse en non-lu au lieu de dupliquer.
create or replace function public.emovie_notifier(
  p_user uuid, p_type text, p_titre text, p_texte text, p_cle text)
returns void language sql volatile security definer set search_path = public as $$
  insert into emovie_notifications (user_id, type, titre, texte, cle)
  values (p_user, left(p_type, 64), left(p_titre, 120), left(coalesce(p_texte, ''), 500),
          left(p_cle, 160))
  on conflict (user_id, cle) do update
    set type = excluded.type, titre = excluded.titre, texte = excluded.texte,
        lu = false, created = now();
$$;

create or replace function public.emovie_progression_json(p_profil public.emovie_profils)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'xp', p_profil.xp_total,
    'niveau', p_profil.niveau,
    'points', p_profil.points_competitifs,
    'victoires', p_profil.victoires,
    'parties', p_profil.parties);
$$;

-- Code de salon libre : on évite tout code déjà présent, quel que soit le
-- statut du salon existant (on ne suppose rien des autres statuts).
create or replace function public.emovie_code_salon_libre()
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text; i int;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from qiduel_rooms where code = c);
  end loop;
  return c;
end $$;

-- ---------------------------------------------------------------------------
-- Compte : snapshot (upsert du profil + lecture amis/demandes/notifs)
-- Les paramètres null gardent la valeur existante (ou le défaut à la création).
-- ---------------------------------------------------------------------------

create or replace function public.emovie_compte_snapshot(
  p_pseudo text, p_public_id text, p_avatar text, p_presentation text,
  p_visibilite text, p_invitations text, p_presence_visible boolean,
  p_statut text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_profil emovie_profils;
  v_pseudo text := nullif(trim(coalesce(p_pseudo, '')), '');
  v_public_id text := nullif(trim(coalesce(p_public_id, '')), '');
  v_avatar text := nullif(trim(coalesce(p_avatar, '')), '');
  v_visibilite text := nullif(lower(trim(coalesce(p_visibilite, ''))), '');
  v_invitations text := nullif(lower(trim(coalesce(p_invitations, ''))), '');
  v_statut text := public.emovie_statut_normalise(p_statut);
begin
  if p_pseudo is not null and v_pseudo is null then
    raise exception 'Pseudo vide : choisis un pseudo.';
  end if;
  if v_pseudo is not null and char_length(v_pseudo) > 20 then
    raise exception 'Pseudo trop long : 20 caractères maximum.';
  end if;
  if v_public_id is not null
     and v_public_id !~ '^[A-Za-z0-9][A-Za-z0-9-]{2,31}$' then
    raise exception 'Identifiant public invalide : lettres, chiffres et tirets, 3 à 32 caractères.';
  end if;
  if v_public_id is not null and exists (
       select 1 from emovie_profils
        where lower(public_id) = lower(v_public_id) and user_id <> v_uid) then
    raise exception 'Cet identifiant public est déjà pris.';
  end if;
  if v_avatar is not null and char_length(v_avatar) > 64 then
    raise exception 'Avatar invalide.';
  end if;
  if p_presentation is not null and char_length(p_presentation) > 280 then
    raise exception 'Présentation trop longue : 280 caractères maximum.';
  end if;
  if v_visibilite is not null and v_visibilite not in ('public','amis','prive') then
    raise exception 'Visibilité invalide : public, amis ou prive.';
  end if;
  if v_invitations is not null and v_invitations not in ('tous','amis','personne') then
    raise exception 'Invitations invalides : tous, amis ou personne.';
  end if;
  if p_statut is not null and trim(p_statut) <> '' and v_statut is null then
    raise exception 'Statut invalide : en-ligne, hors-ligne, en-partie, disponible ou occupe.';
  end if;

  begin
    insert into emovie_profils as pr (
      user_id, public_id, pseudo, avatar, presentation, visibilite,
      invitations, presence_visible, statut)
    values (
      v_uid,
      coalesce(v_public_id, public.emovie_public_id_libre()),
      coalesce(v_pseudo, 'Joueur'),
      coalesce(v_avatar, 'q-duel'),
      coalesce(p_presentation, ''),
      coalesce(v_visibilite, 'public'),
      coalesce(v_invitations, 'tous'),
      coalesce(p_presence_visible, true),
      coalesce(v_statut, 'en-ligne'))
    on conflict (user_id) do update set
      public_id = coalesce(v_public_id, pr.public_id),
      pseudo = coalesce(v_pseudo, pr.pseudo),
      avatar = coalesce(v_avatar, pr.avatar),
      presentation = coalesce(p_presentation, pr.presentation),
      visibilite = coalesce(v_visibilite, pr.visibilite),
      invitations = coalesce(v_invitations, pr.invitations),
      presence_visible = coalesce(p_presence_visible, pr.presence_visible),
      statut = coalesce(v_statut, pr.statut),
      niveau = public.emovie_niveau(pr.xp_total),
      updated_at = now()
    returning * into v_profil;
  exception when unique_violation then
    raise exception 'Cet identifiant public est déjà pris.';
  end;

  insert into emovie_presence (user_id, statut, last_seen)
  values (v_uid, v_profil.statut, now())
  on conflict (user_id) do update
    set statut = excluded.statut, last_seen = now();

  return jsonb_build_object(
    'profil', jsonb_build_object(
      'user_id', v_profil.user_id,
      'public_id', v_profil.public_id,
      'pseudo', v_profil.pseudo,
      'avatar', v_profil.avatar,
      'presentation', v_profil.presentation,
      'visibilite', v_profil.visibilite,
      'invitations', v_profil.invitations,
      'presence_visible', v_profil.presence_visible,
      'statut', v_profil.statut,
      'xp_total', v_profil.xp_total,
      'niveau', v_profil.niveau,
      'points_competitifs', v_profil.points_competitifs,
      'victoires', v_profil.victoires,
      'parties', v_profil.parties,
      'updated_at', v_profil.updated_at),
    'amis', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', p.user_id,
               'pseudo', p.pseudo,
               'public_id', p.public_id,
               'avatar', p.avatar,
               'presence', case
                 when not p.presence_visible then 'hors-ligne'
                 when pr.last_seen is null
                   or pr.last_seen < now() - interval '90 seconds'
                   then 'hors-ligne'
                 else pr.statut end,
               'statut', case when p.presence_visible then p.statut
                              else 'hors-ligne' end)
             order by lower(p.pseudo))
        from emovie_amis a
        join emovie_profils p
          on p.user_id = case when a.de = v_uid then a.vers else a.de end
        left join emovie_presence pr on pr.user_id = p.user_id
       where a.statut = 'accepte' and (a.de = v_uid or a.vers = v_uid)),
      '[]'::jsonb),
    'demandes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.de,
               'de', a.de,
               'pseudo', p.pseudo,
               'public_id', p.public_id,
               'avatar', p.avatar,
               'created', a.created)
             order by a.created desc)
        from emovie_amis a
        join emovie_profils p on p.user_id = a.de
       where a.vers = v_uid and a.statut = 'en_attente'),
      '[]'::jsonb),
    'demandes_envoyees', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.vers,
               'vers', a.vers,
               'pseudo', p.pseudo,
               'public_id', p.public_id,
               'avatar', p.avatar,
               'statut', a.statut,
               'created', a.created)
             order by a.created desc)
        from emovie_amis a
        join emovie_profils p on p.user_id = a.vers
       where a.de = v_uid and a.statut = 'en_attente'),
      '[]'::jsonb),
    'notifications', coalesce((
      select jsonb_agg(n order by n_created desc) from (
        select jsonb_build_object(
                 'id', id, 'type', type, 'titre', titre, 'texte', texte,
                 'lu', lu, 'created', created) as n,
               created as n_created
          from emovie_notifications
         where user_id = v_uid
         order by created desc
         limit 50) s),
      '[]'::jsonb),
    'progression', public.emovie_progression_json(v_profil));
end $$;

-- ---------------------------------------------------------------------------
-- Amis / blocages / signalements
-- ---------------------------------------------------------------------------

create or replace function public.emovie_ami_demander(p_cible text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_moi emovie_profils := public.emovie_assurer_profil();
  v_texte text := trim(coalesce(p_cible, ''));
  v_cible emovie_profils;
  v_existante emovie_amis;
  v_nb int;
begin
  if v_texte = '' then
    raise exception 'Indique un pseudo ou un identifiant public.';
  end if;
  -- D'abord l'identifiant public exact (insensible à la casse)…
  select * into v_cible from emovie_profils
   where lower(public_id) = lower(v_texte);
  if not found then
    -- …sinon le pseudo exact (insensible à la casse), sans ambiguïté.
    select count(*) into v_nb from emovie_profils
     where lower(pseudo) = lower(v_texte);
    if v_nb = 0 then
      raise exception 'Joueur introuvable : vérifie le pseudo ou l’identifiant public.';
    end if;
    if v_nb > 1 then
      raise exception 'Plusieurs joueurs portent ce pseudo : utilise son identifiant public.';
    end if;
    select * into v_cible from emovie_profils
     where lower(pseudo) = lower(v_texte);
  end if;
  if v_cible.user_id = v_uid then
    raise exception 'Tu ne peux pas t’ajouter toi-même en ami.';
  end if;
  if exists (select 1 from emovie_blocages
              where bloquant = v_uid and bloque = v_cible.user_id) then
    raise exception 'Tu as bloqué ce joueur : débloque-le avant de lui demander.';
  end if;
  if exists (select 1 from emovie_blocages
              where bloquant = v_cible.user_id and bloque = v_uid) then
    raise exception 'Demande impossible avec ce joueur.';
  end if;

  select * into v_existante from emovie_amis
   where (de = v_uid and vers = v_cible.user_id)
      or (de = v_cible.user_id and vers = v_uid);
  if found then
    if v_existante.statut = 'accepte' then
      raise exception 'Vous êtes déjà amis.';
    end if;
    if v_existante.de = v_uid then
      raise exception 'Demande déjà envoyée à ce joueur.';
    end if;
    -- Il m'avait déjà demandé : la demande croisée vaut acceptation.
    update emovie_amis set statut = 'accepte'
     where de = v_cible.user_id and vers = v_uid;
    perform public.emovie_notifier(
      v_cible.user_id, 'ami-accepte', 'Demande d’ami acceptée',
      v_moi.pseudo || ' a accepté ta demande d’ami.',
      'ami-accepte:' || v_uid::text);
    return jsonb_build_object('statut', 'accepte', 'user_id', v_cible.user_id,
      'pseudo', v_cible.pseudo, 'public_id', v_cible.public_id);
  end if;

  if v_cible.invitations = 'personne' then
    raise exception 'Ce joueur n’accepte pas de demandes d’ami.';
  end if;
  if v_cible.invitations = 'amis' then
    raise exception 'Ce joueur n’accepte que les invitations de ses amis.';
  end if;

  insert into emovie_amis (de, vers, statut)
  values (v_uid, v_cible.user_id, 'en_attente');
  perform public.emovie_notifier(
    v_cible.user_id, 'ami-demande', 'Nouvelle demande d’ami',
    v_moi.pseudo || ' veut devenir ton ami.',
    'ami-demande:' || v_uid::text);
  return jsonb_build_object('statut', 'en_attente', 'user_id', v_cible.user_id,
    'pseudo', v_cible.pseudo, 'public_id', v_cible.public_id);
end $$;

create or replace function public.emovie_ami_repondre(
  p_de uuid, p_accepter boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_moi emovie_profils;
begin
  if p_de is null or p_de = v_uid then
    raise exception 'Demande introuvable ou déjà traitée.';
  end if;
  if coalesce(p_accepter, false) then
    update emovie_amis set statut = 'accepte'
     where de = p_de and vers = v_uid and statut = 'en_attente';
    if not found then
      raise exception 'Demande introuvable ou déjà traitée.';
    end if;
    v_moi := public.emovie_assurer_profil();
    perform public.emovie_notifier(
      p_de, 'ami-accepte', 'Demande d’ami acceptée',
      v_moi.pseudo || ' a accepté ta demande d’ami.',
      'ami-accepte:' || v_uid::text);
    return jsonb_build_object('statut', 'accepte', 'user_id', p_de);
  end if;
  delete from emovie_amis
   where de = p_de and vers = v_uid and statut = 'en_attente';
  if not found then
    raise exception 'Demande introuvable ou déjà traitée.';
  end if;
  return jsonb_build_object('statut', 'refuse', 'user_id', p_de);
end $$;

create or replace function public.emovie_ami_retirer(p_user uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_nb int;
begin
  delete from emovie_amis
   where (de = v_uid and vers = p_user) or (de = p_user and vers = v_uid);
  get diagnostics v_nb = row_count;
  return jsonb_build_object('retire', v_nb > 0, 'user_id', p_user);
end $$;

create or replace function public.emovie_bloquer(p_user uuid, p_bloquer boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_uid uuid := public.emovie_exiger_auth();
begin
  if p_user is null or p_user = v_uid then
    raise exception 'Tu ne peux pas te bloquer toi-même.';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'Joueur introuvable.';
  end if;
  if coalesce(p_bloquer, true) then
    insert into emovie_blocages (bloquant, bloque)
    values (v_uid, p_user)
    on conflict (bloquant, bloque) do nothing;
    delete from emovie_amis
     where (de = v_uid and vers = p_user) or (de = p_user and vers = v_uid);
    return jsonb_build_object('bloque', true, 'user_id', p_user);
  end if;
  delete from emovie_blocages where bloquant = v_uid and bloque = p_user;
  return jsonb_build_object('bloque', false, 'user_id', p_user);
end $$;

create or replace function public.emovie_signaler(p_user uuid, p_raison text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_raison text := trim(coalesce(p_raison, ''));
  v_id uuid;
begin
  if p_user is null or p_user = v_uid then
    raise exception 'Tu ne peux pas te signaler toi-même.';
  end if;
  if char_length(v_raison) < 3 or char_length(v_raison) > 500 then
    raise exception 'Explique le signalement en 3 à 500 caractères.';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'Joueur introuvable.';
  end if;
  if (select count(*) from emovie_signalements
       where signaleur = v_uid and created > now() - interval '1 hour') >= 10 then
    raise exception 'Trop de signalements : réessaie plus tard.';
  end if;
  insert into emovie_signalements (signaleur, signale, raison)
  values (v_uid, p_user, v_raison)
  returning id into v_id;
  return jsonb_build_object('signale', true, 'id', v_id, 'user_id', p_user);
end $$;

-- ---------------------------------------------------------------------------
-- Présence
-- ---------------------------------------------------------------------------

create or replace function public.emovie_presence_battement(p_statut text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_statut text := public.emovie_statut_normalise(p_statut);
  v_last timestamptz;
begin
  if p_statut is null or trim(p_statut) = '' then
    v_statut := 'en-ligne';
  elsif v_statut is null then
    raise exception 'Statut invalide : en-ligne, hors-ligne, en-partie, disponible ou occupe.';
  end if;
  insert into emovie_presence (user_id, statut, last_seen)
  values (v_uid, v_statut, now())
  on conflict (user_id) do update
    set statut = excluded.statut, last_seen = now()
  returning last_seen into v_last;
  update emovie_profils set statut = v_statut, updated_at = now()
   where user_id = v_uid;
  return jsonb_build_object('statut', v_statut, 'last_seen', v_last);
end $$;

-- ---------------------------------------------------------------------------
-- Progression : XP fixée par le serveur, plafond 400/jour UTC, idempotente.
-- Entrée : tableau JSON max 100 objets {id, type, univers}. Tout champ xp
-- envoyé par le client est ignoré.
-- ---------------------------------------------------------------------------

create or replace function public.emovie_progression_synchroniser(
  p_evenements jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_profil emovie_profils;
  v_event jsonb;
  v_id text;
  v_type text;
  v_univers text;
  v_xp_fixe int;
  v_xp_accorde int;
  v_xp_insere int;
  v_xp_jour int;
  v_xp_gagne int := 0;
  v_acceptes int := 0;
  v_parties_plus int := 0;
  v_victoires_plus int := 0;
  v_debut_jour timestamptz :=
    date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
begin
  if p_evenements is null or jsonb_typeof(p_evenements) <> 'array' then
    raise exception 'Événements invalides : tableau JSON attendu.';
  end if;
  if jsonb_array_length(p_evenements) > 100 then
    raise exception 'Trop d’événements : 100 maximum par synchronisation.';
  end if;

  -- Validation complète avant toute écriture.
  for v_event in select value from jsonb_array_elements(p_evenements) loop
    v_id := trim(coalesce(v_event->>'id', ''));
    v_type := lower(trim(coalesce(v_event->>'type', '')));
    if char_length(v_id) < 1 or char_length(v_id) > 128 then
      raise exception 'Événement invalide : identifiant manquant ou trop long.';
    end if;
    if v_type not in ('partie','victoire','defi','mission') then
      raise exception 'Type d’événement invalide : partie, victoire, defi ou mission.';
    end if;
    v_univers := case lower(trim(coalesce(v_event->>'univers', 'tous')))
      when 'tous' then 'tous' when '' then 'tous'
      when 'foot' then 'foot' when 'football' then 'foot' when 'f' then 'foot'
      when 'anime' then 'anime' when 'a' then 'anime'
      when 'cinema' then 'cinema' when 'cinéma' then 'cinema' when 'c' then 'cinema'
      else null end;
    if v_univers is null then
      raise exception 'Univers invalide : tous, foot, anime ou cinema.';
    end if;
  end loop;

  v_profil := public.emovie_assurer_profil();
  -- Verrou de ligne : sérialise les synchros du même joueur (plafond du jour).
  select * into v_profil from emovie_profils
   where user_id = v_uid for update;

  select coalesce(sum(xp), 0) into v_xp_jour
    from emovie_progression_evenements
   where user_id = v_uid and created >= v_debut_jour;

  for v_event in select value from jsonb_array_elements(p_evenements) loop
    v_id := trim(v_event->>'id');
    v_type := lower(trim(v_event->>'type'));
    v_univers := case lower(trim(coalesce(v_event->>'univers', 'tous')))
      when 'foot' then 'foot' when 'football' then 'foot' when 'f' then 'foot'
      when 'anime' then 'anime' when 'a' then 'anime'
      when 'cinema' then 'cinema' when 'cinéma' then 'cinema' when 'c' then 'cinema'
      else 'tous' end;
    -- Barème serveur fixe, jamais celui du client.
    v_xp_fixe := case v_type
      when 'partie' then 20
      when 'victoire' then 30
      when 'defi' then 15
      when 'mission' then 25
      else 0 end;
    v_xp_accorde := least(v_xp_fixe, greatest(0, 400 - v_xp_jour));
    insert into emovie_progression_evenements (user_id, event_id, type, univers, xp)
    values (v_uid, v_id, v_type, v_univers, v_xp_accorde)
    on conflict (user_id, event_id) do nothing
    returning xp into v_xp_insere;
    if v_xp_insere is not null then
      v_acceptes := v_acceptes + 1;
      v_xp_gagne := v_xp_gagne + v_xp_insere;
      v_xp_jour := v_xp_jour + v_xp_insere;
      if v_type = 'partie' then v_parties_plus := v_parties_plus + 1; end if;
      if v_type = 'victoire' then v_victoires_plus := v_victoires_plus + 1; end if;
    end if;
    v_xp_insere := null;
  end loop;

  update emovie_profils set
    xp_total = xp_total + v_xp_gagne,
    parties = parties + v_parties_plus,
    victoires = victoires + v_victoires_plus,
    niveau = public.emovie_niveau(xp_total + v_xp_gagne),
    updated_at = now()
  where user_id = v_uid
  returning * into v_profil;

  return public.emovie_progression_json(v_profil) || jsonb_build_object(
    'xp_gagne', v_xp_gagne,
    'xp_jour', v_xp_jour,
    'plafond_jour', 400,
    'evenements_acceptes', v_acceptes);
end $$;

-- ---------------------------------------------------------------------------
-- Classement mondial.
-- points = points_competitifs (hors moteur) + points_moteur, où points_moteur
-- est calculé en lecture seule depuis les parties moteur terminées
-- (phase = 'fini') : somme de round(score / 10). Rien n'est stocké, donc pas
-- de double comptage avec la progression. Aucun bonus de rang : l'historique
-- par salon ne permet pas de le reconstruire honnêtement.
-- Univers filtré par le préfixe du code moteur : F foot, A anime, C cinema.
-- Profils publics uniquement, plus soi-même quelle que soit sa visibilité.
-- ---------------------------------------------------------------------------

create or replace function public.emovie_classement_mondial(
  p_univers text default 'tous', p_limite int default 50)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_prefixe text := case lower(trim(coalesce(p_univers, 'tous')))
    when 'tous' then null when '' then null
    when 'foot' then 'F' when 'football' then 'F' when 'f' then 'F'
    when 'anime' then 'A' when 'a' then 'A'
    when 'cinema' then 'C' when 'cinéma' then 'C' when 'c' then 'C'
    else '?' end;
  v_limite int := least(greatest(coalesce(p_limite, 50), 1), 100);
begin
  if v_prefixe = '?' then
    raise exception 'Univers invalide : tous, foot, anime ou cinema.';
  end if;
  perform public.emovie_assurer_profil();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'rang', rang,
             'user_id', user_id,
             'pseudo', pseudo,
             'public_id', public_id,
             'avatar', avatar,
             'points', points,
             'points_moteur', points_moteur,
             'points_competitifs', points_competitifs,
             'victoires', victoires,
             'parties', parties,
             'niveau', niveau,
             'moi', user_id = v_uid)
           order by rang)
      from (
        select p.user_id, p.pseudo, p.public_id, p.avatar, p.victoires,
               p.parties, p.niveau, p.points_competitifs,
               coalesce(m.points_moteur, 0) as points_moteur,
               p.points_competitifs + coalesce(m.points_moteur, 0) as points,
               row_number() over (
                 order by p.points_competitifs + coalesce(m.points_moteur, 0) desc,
                          p.victoires desc, p.parties desc, lower(p.pseudo)) as rang
          from emovie_profils p
          left join (
            select j.user_id,
                   sum(round(greatest(j.score, 0)::numeric / 10))::int
                     as points_moteur
              from emovie_moteur_joueurs j
              join emovie_moteur_parties mp on mp.room_id = j.room_id
             where mp.phase = 'fini'
               and (v_prefixe is null or left(upper(mp.code), 1) = v_prefixe)
             group by j.user_id) m on m.user_id = p.user_id
         where p.visibilite = 'public' or p.user_id = v_uid
         order by points desc, p.victoires desc, p.parties desc, lower(p.pseudo)
         limit v_limite) classe),
    '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------------
-- Notifications / push
-- ---------------------------------------------------------------------------

create or replace function public.emovie_notifications_lire(
  p_ids uuid[] default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_lues int;
  v_restantes int;
begin
  update emovie_notifications set lu = true
   where user_id = v_uid and not lu
     and (p_ids is null or id = any(p_ids));
  get diagnostics v_lues = row_count;
  select count(*) into v_restantes from emovie_notifications
   where user_id = v_uid and not lu;
  return jsonb_build_object('lues', v_lues, 'restantes', v_restantes);
end $$;

create or replace function public.emovie_push_enregistrer(
  p_endpoint text, p_p256dh text, p_auth text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_uid uuid := public.emovie_exiger_auth();
begin
  if coalesce(trim(p_endpoint), '') = ''
     or char_length(p_endpoint) > 2048
     or p_endpoint !~ '^https://' then
    raise exception 'Abonnement push invalide : endpoint https requis.';
  end if;
  if coalesce(trim(p_p256dh), '') = '' or char_length(p_p256dh) > 512
     or coalesce(trim(p_auth), '') = '' or char_length(p_auth) > 512 then
    raise exception 'Abonnement push invalide : clés manquantes.';
  end if;
  -- Un endpoint = un appareil : s'il change de compte, il suit le nouveau.
  insert into emovie_push_abonnements (user_id, endpoint, p256dh, auth)
  values (v_uid, trim(p_endpoint), trim(p_p256dh), trim(p_auth))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh,
        auth = excluded.auth, created = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.emovie_push_supprimer(p_endpoint text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_nb int;
begin
  delete from emovie_push_abonnements
   where user_id = v_uid and endpoint = trim(coalesce(p_endpoint, ''));
  get diagnostics v_nb = row_count;
  return jsonb_build_object('ok', true, 'supprime', v_nb > 0);
end $$;

-- ---------------------------------------------------------------------------
-- Matchmaking public (noms et paramètres compatibles avec le client existant).
-- File dans emovie_matchmaking ; les salons créés sont publics, statut lobby,
-- hôte = premier de la file du groupe formé.
-- ---------------------------------------------------------------------------

-- Salons publics rejoignables. p_game optionnel (le client appelle sans arg).
create or replace function public.qiduel_public_rooms(p_game text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.emovie_exiger_auth();
  return coalesce((
    select jsonb_agg(x order by x_created desc) from (
      select jsonb_build_object(
               'room_id', r.id,
               'code', r.code,
               'game_id', r.game_id,
               'variant', r.variant,
               'difficulty', r.difficulty,
               'players', (select count(*)::int from qiduel_room_players p
                            where p.room_id = r.id and p.connection <> 'parti'),
               'max', r.players_max) as x,
             r.created_at as x_created
        from qiduel_rooms r
       where r.visibility = 'public'
         and r.status = 'lobby'
         and (p_game is null or trim(p_game) = '' or r.game_id = p_game)
         and r.last_activity > now() - interval '2 hours'
         and (select count(*) from qiduel_room_players p
               where p.room_id = r.id and p.connection <> 'parti')
             < r.players_max
       order by r.created_at desc
       limit 30) s),
    '[]'::jsonb);
end $$;

-- Tente de former un groupe autour d'une entrée de file.
-- Compatibles : même jeu, même variante, difficulté à ±1 de l'entrée graine,
-- en file depuis moins de 2 minutes. Taille du groupe : le plus petit
-- joueurs_voulus parmi les candidats retenus (au moins 2, au plus celui de
-- la graine) ; on prend les plus anciens.
create or replace function public.emovie_matchmaking_essayer(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  v_graine emovie_matchmaking;
  v_ids uuid[];
  v_cible int;
  v_groupe uuid[];
  v_hote emovie_matchmaking;
  v_room qiduel_rooms;
  v_membre record;
begin
  update emovie_matchmaking set statut = 'annule'
   where statut = 'en-file' and created < now() - interval '2 minutes';
  select * into v_graine from emovie_matchmaking
   where id = p_id and statut = 'en-file';
  if not found then return; end if;
  -- Sérialise les formations de groupe pour ce jeu/variante.
  perform pg_advisory_xact_lock(
    hashtext('emovie-mm:' || v_graine.jeu || ':' || v_graine.variante));
  select * into v_graine from emovie_matchmaking
   where id = p_id and statut = 'en-file';
  if not found then return; end if;

  select array_agg(id order by created, id),
         greatest(2, least(v_graine.joueurs_voulus, min(joueurs_voulus)))
    into v_ids, v_cible
    from (
      select id, joueurs_voulus, created
        from emovie_matchmaking
       where statut = 'en-file'
         and jeu = v_graine.jeu
         and variante = v_graine.variante
         and abs(difficulte - v_graine.difficulte) <= 1
         and created >= now() - interval '2 minutes'
       order by created, id
       limit v_graine.joueurs_voulus) candidats;
  if v_ids is null or coalesce(array_length(v_ids, 1), 0) < v_cible then
    return;
  end if;
  v_groupe := v_ids[1:v_cible];
  if (select count(distinct user_id) from emovie_matchmaking
       where id = any(v_groupe)) < v_cible then
    return;
  end if;

  select * into v_hote from emovie_matchmaking
   where id = v_groupe[1];
  insert into qiduel_rooms (
    code, game_id, visibility, status, host_user, players_min, players_max,
    teams_mode, variant, round_seconds, difficulty, settings)
  values (
    public.emovie_code_salon_libre(), v_graine.jeu, 'public', 'lobby',
    v_hote.user_id, 2, greatest(v_graine.joueurs_voulus, v_cible),
    'individuel', v_graine.variante, 60, v_graine.difficulte,
    jsonb_build_object('matchmaking', true, 'source', 'emovie_matchmaking'))
  returning * into v_room;

  -- Pseudos dédoublonnés dans le salon (suffixe -2, -3…) si collision.
  insert into qiduel_room_players (room_id, user_id, pseudo, avatar, role)
  select v_room.id, m.user_id,
         case when m.rang_pseudo > 1
              then left(m.pseudo, 17) || '-' || m.rang_pseudo::text
              else m.pseudo end,
         coalesce(pr.avatar, upper(left(m.pseudo, 1))),
         case when m.user_id = v_hote.user_id then 'hote' else 'joueur' end
    from (
      select mm.*,
             row_number() over (partition by lower(mm.pseudo)
                                order by mm.created, mm.id) as rang_pseudo
        from emovie_matchmaking mm
       where mm.id = any(v_groupe)) m
    left join emovie_profils pr on pr.user_id = m.user_id
  on conflict (room_id, user_id) do update
    set pseudo = excluded.pseudo, avatar = excluded.avatar,
        role = excluded.role, connection = 'connecte', last_seen = now();

  update emovie_matchmaking
     set statut = 'trouve', room_id = v_room.id
   where id = any(v_groupe);

  for v_membre in
    select user_id from emovie_matchmaking where id = any(v_groupe)
  loop
    perform public.emovie_notifier(
      v_membre.user_id, 'matchmaking', 'Groupe trouvé',
      'Ton salon public ' || v_room.code || ' est prêt.',
      'matchmaking:' || v_room.id::text);
  end loop;
end $$;

create or replace function public.qiduel_enqueue_matchmaking(
  p_pseudo text, p_game text, p_variant text default 'classique',
  p_difficulty int default 2, p_wanted int default 4)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_pseudo text := trim(coalesce(p_pseudo, ''));
  v_jeu text := trim(coalesce(p_game, ''));
  v_variante text := coalesce(nullif(trim(coalesce(p_variant, '')), ''), 'classique');
  v_difficulte int := coalesce(p_difficulty, 2);
  v_voulus int := coalesce(p_wanted, 4);
  v_entree emovie_matchmaking;
begin
  if v_pseudo = '' or char_length(v_pseudo) > 20 then
    raise exception 'Pseudo invalide : 1 à 20 caractères.';
  end if;
  if v_jeu = '' or char_length(v_jeu) > 64 then
    raise exception 'Jeu invalide.';
  end if;
  if char_length(v_variante) > 64 then
    raise exception 'Variante invalide.';
  end if;
  if v_difficulte < 1 or v_difficulte > 3 then
    raise exception 'Difficulté invalide : 1, 2 ou 3.';
  end if;
  if v_voulus < 2 or v_voulus > 12 then
    raise exception 'Nombre de joueurs invalide : 2 à 12.';
  end if;
  -- Expiration de la file (> 2 minutes) et une seule entrée active par joueur.
  update emovie_matchmaking set statut = 'annule'
   where statut = 'en-file' and created < now() - interval '2 minutes';
  update emovie_matchmaking set statut = 'annule'
   where user_id = v_uid and statut = 'en-file';
  insert into emovie_matchmaking (
    user_id, pseudo, jeu, variante, difficulte, joueurs_voulus)
  values (v_uid, v_pseudo, v_jeu, v_variante, v_difficulte, v_voulus)
  returning * into v_entree;
  perform public.emovie_matchmaking_essayer(v_entree.id);
  select * into v_entree from emovie_matchmaking where id = v_entree.id;
  return jsonb_build_object(
    'id', v_entree.id, 'statut', v_entree.statut, 'room_id', v_entree.room_id);
end $$;

create or replace function public.qiduel_matchmaking_status(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := public.emovie_exiger_auth();
  v_entree emovie_matchmaking;
begin
  select * into v_entree from emovie_matchmaking
   where id = p_id and user_id = v_uid;
  if not found then raise exception 'File introuvable'; end if;
  if v_entree.statut = 'en-file' then
    if v_entree.created < now() - interval '2 minutes' then
      update emovie_matchmaking set statut = 'annule' where id = v_entree.id;
    else
      perform public.emovie_matchmaking_essayer(v_entree.id);
    end if;
    select * into v_entree from emovie_matchmaking where id = v_entree.id;
  end if;
  return jsonb_build_object(
    'id', v_entree.id, 'statut', v_entree.statut, 'room_id', v_entree.room_id);
end $$;

-- Retour void conservé : c'est la signature déjà connue du client existant.
create or replace function public.qiduel_cancel_matchmaking(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_uid uuid := public.emovie_exiger_auth();
begin
  update emovie_matchmaking set statut = 'annule'
   where id = p_id and user_id = v_uid and statut = 'en-file';
end $$;

-- ---------------------------------------------------------------------------
-- Droits d'exécution : RPC pour authenticated uniquement, helpers fermés.
-- ---------------------------------------------------------------------------

revoke execute on function public.emovie_exiger_auth() from public, anon, authenticated;
revoke execute on function public.emovie_niveau(int) from public, anon, authenticated;
revoke execute on function public.emovie_statut_normalise(text) from public, anon, authenticated;
revoke execute on function public.emovie_public_id_libre() from public, anon, authenticated;
revoke execute on function public.emovie_assurer_profil() from public, anon, authenticated;
revoke execute on function public.emovie_notifier(uuid, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.emovie_progression_json(public.emovie_profils) from public, anon, authenticated;
revoke execute on function public.emovie_code_salon_libre() from public, anon, authenticated;
revoke execute on function public.emovie_matchmaking_essayer(uuid) from public, anon, authenticated;

revoke execute on function public.emovie_compte_snapshot(text, text, text, text, text, text, boolean, text) from public, anon;
revoke execute on function public.emovie_ami_demander(text) from public, anon;
revoke execute on function public.emovie_ami_repondre(uuid, boolean) from public, anon;
revoke execute on function public.emovie_ami_retirer(uuid) from public, anon;
revoke execute on function public.emovie_bloquer(uuid, boolean) from public, anon;
revoke execute on function public.emovie_signaler(uuid, text) from public, anon;
revoke execute on function public.emovie_presence_battement(text) from public, anon;
revoke execute on function public.emovie_progression_synchroniser(jsonb) from public, anon;
revoke execute on function public.emovie_classement_mondial(text, int) from public, anon;
revoke execute on function public.emovie_notifications_lire(uuid[]) from public, anon;
revoke execute on function public.emovie_push_enregistrer(text, text, text) from public, anon;
revoke execute on function public.emovie_push_supprimer(text) from public, anon;
revoke execute on function public.qiduel_public_rooms(text) from public, anon;
revoke execute on function public.qiduel_enqueue_matchmaking(text, text, text, int, int) from public, anon;
revoke execute on function public.qiduel_matchmaking_status(uuid) from public, anon;
revoke execute on function public.qiduel_cancel_matchmaking(uuid) from public, anon;

grant execute on function public.emovie_compte_snapshot(text, text, text, text, text, text, boolean, text) to authenticated;
grant execute on function public.emovie_ami_demander(text) to authenticated;
grant execute on function public.emovie_ami_repondre(uuid, boolean) to authenticated;
grant execute on function public.emovie_ami_retirer(uuid) to authenticated;
grant execute on function public.emovie_bloquer(uuid, boolean) to authenticated;
grant execute on function public.emovie_signaler(uuid, text) to authenticated;
grant execute on function public.emovie_presence_battement(text) to authenticated;
grant execute on function public.emovie_progression_synchroniser(jsonb) to authenticated;
grant execute on function public.emovie_classement_mondial(text, int) to authenticated;
grant execute on function public.emovie_notifications_lire(uuid[]) to authenticated;
grant execute on function public.emovie_push_enregistrer(text, text, text) to authenticated;
grant execute on function public.emovie_push_supprimer(text) to authenticated;
grant execute on function public.qiduel_public_rooms(text) to authenticated;
grant execute on function public.qiduel_enqueue_matchmaking(text, text, text, int, int) to authenticated;
grant execute on function public.qiduel_matchmaking_status(uuid) to authenticated;
grant execute on function public.qiduel_cancel_matchmaking(uuid) to authenticated;

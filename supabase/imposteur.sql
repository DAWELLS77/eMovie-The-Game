-- eMovie : The Game — Imposteur Football online (pause 2026-12-23)
-- Projet Supabase eMovie. ⚠️ schema.sql du repo est périmé (voir son
-- en-tête) : ne pas le réappliquer en live avant ce fichier ; ce fichier
-- seul est réapplicable (helpers redéclarés à l'identique ci-dessous).
-- Autorité serveur : sujet et imposteur choisis ici, jamais par un téléphone.
-- Aucune lecture directe des tables : RLS activée, zéro policy, RPC seulement.
-- L'imposteur ne reçoit jamais le sujet avant la phase revelation.

create table if not exists public.emovie_imposteur_parties (
  room_id uuid primary key references public.qiduel_rooms(id) on delete cascade,
  manche int not null default 1,
  phase text not null default 'secret'
    check (phase in ('secret','indices','discussion','vote','revelation')),
  sujet text not null,
  sujet_club text,
  imposteur_user uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.emovie_imposteur_actions (
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  manche int not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('vu','indice','vote')),
  texte text,
  cible_user uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, manche, user_id, kind),
  check (kind <> 'indice' or char_length(coalesce(texte,'')) between 1 and 80),
  check (kind <> 'vote' or cible_user is not null)
);

alter table public.emovie_imposteur_parties enable row level security;
alter table public.emovie_imposteur_actions enable row level security;
revoke all on public.emovie_imposteur_parties, public.emovie_imposteur_actions from anon, authenticated;

-- Compatibilité vérifiée contre schema.sql : ces trois helpers y sont
-- définis sous ces noms exacts (qiduel_is_member / qiduel_system_msg /
-- qiduel_touch). On les redéclare à l'identique ici pour que la réapplication
-- de ce seul fichier suffise, même si le schéma appliqué les nommait
-- autrement (qiduel_membre / qiduel_touche). Rien n'est supprimé.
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

-- Normalisation simple pour refuser un indice qui nomme le sujet.
create or replace function public.emovie_norm(p text)
returns text language sql immutable as $$
  select regexp_replace(
    translate(lower(coalesce(p,'')),
      'àáâäèéêëìíîïòóôöùúûüýÿçñøæœ',
      'aaaaeeeeiiiioooouuuuyycnoae'),
    '[^a-z0-9 ]', ' ', 'g')
$$;

create or replace function public.emovie_imposteur_joueurs(p_room uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from qiduel_room_players
   where room_id = p_room and connection <> 'parti'
$$;

create or replace function public.emovie_imposteur_avancer(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g emovie_imposteur_parties; n int; faits int; kind_attendu text; phase_suivante text;
begin
  select * into g from emovie_imposteur_parties where room_id = p_room for update;
  if not found then return; end if;
  n := emovie_imposteur_joueurs(p_room);
  if g.phase = 'secret' then kind_attendu := 'vu'; phase_suivante := 'indices';
  elsif g.phase = 'indices' then kind_attendu := 'indice'; phase_suivante := 'discussion';
  elsif g.phase = 'vote' then kind_attendu := 'vote'; phase_suivante := 'revelation';
  else return; end if;
  select count(*) into faits from emovie_imposteur_actions a
    join qiduel_room_players p on p.room_id = a.room_id and p.user_id = a.user_id
   where a.room_id = p_room and a.manche = g.manche and a.kind = kind_attendu
     and p.connection <> 'parti';
  if n >= 4 and faits >= n then
    update emovie_imposteur_parties set phase = phase_suivante, updated_at = now()
     where room_id = p_room;
  end if;
end $$;

-- Démarrage / revanche : hôte seulement, 4 à 12 joueurs présents.
create or replace function public.emovie_imposteur_demarrer(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; n int; imp uuid; suj record; manche_suivante int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then raise exception 'Action réservée à l’hôte.'; end if;
  if r.game_id <> 'foot-imposteur' then raise exception 'Ce salon n’est pas un salon Imposteur Football.'; end if;
  if r.status not in ('en-cours', 'en_cours') then raise exception 'Lance d’abord le salon, puis la manche.'; end if; -- schema.sql : 'en-cours'
  n := emovie_imposteur_joueurs(p_room);
  if n < 4 or n > 12 then raise exception 'Imposteur Football : il faut 4 à 12 joueurs présents.'; end if;
  select user_id into imp from qiduel_room_players
   where room_id = p_room and connection <> 'parti' order by random() limit 1;
  select * into suj from (values
    ('Bukayo Saka','Arsenal'),('William Saliba','Arsenal'),('Martin Ødegaard','Arsenal'),
    ('Erling Haaland','Manchester City'),('Gianluigi Donnarumma','Manchester City'),
    ('Virgil van Dijk','Liverpool'),('Alisson','Liverpool'),('Alexander Isak','Liverpool'),
    ('Cole Palmer','Chelsea'),('Bruno Fernandes','Manchester United'),
    ('Marcus Rashford','Manchester United'),('Lamine Yamal','FC Barcelone'),
    ('Kylian Mbappé','Real Madrid'),('Vinícius Júnior','Real Madrid'),
    ('Jude Bellingham','Real Madrid'),('Harry Kane','Bayern Munich'),
    ('Jamal Musiala','Bayern Munich'),('Lautaro Martínez','Inter Milan'),
    ('Khvicha Kvaratskhelia','Paris Saint-Germain'),('Ousmane Dembélé','Paris Saint-Germain'),
    ('Mohamed Salah','Liverpool'),('Son Heung-min','Tottenham Hotspur'),
    ('Declan Rice','Arsenal'),('Rodri','Manchester City'),
    ('Trent Alexander-Arnold','Real Madrid'),('Raphinha','FC Barcelone'),
    ('Pedri','FC Barcelone'),('Florian Wirtz','Liverpool'),
    ('Jérémy Doku','Manchester City'),('Gabriel','Arsenal')
  ) as t(nom, club) order by random() limit 1;
  select coalesce(max(manche),0) + 1 into manche_suivante
    from emovie_imposteur_parties where room_id = p_room;
  insert into emovie_imposteur_parties(room_id, manche, phase, sujet, sujet_club, imposteur_user)
  values (p_room, manche_suivante, 'secret', suj.nom, suj.club, imp)
  on conflict (room_id) do update
    set manche = excluded.manche, phase = 'secret', sujet = excluded.sujet,
        sujet_club = excluded.sujet_club, imposteur_user = excluded.imposteur_user,
        updated_at = now();
  perform qiduel_system_msg(p_room, 'Manche Imposteur Football commencée');
  perform qiduel_touch(p_room);
  return jsonb_build_object('manche', manche_suivante, 'phase', 'secret', 'joueurs', n);
end $$;

-- État personnalisé : le sujet n'est inclus que pour les innocents,
-- ou pour tout le monde en phase revelation. Jamais pour l'imposteur avant.
create or replace function public.emovie_imposteur_etat(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g emovie_imposteur_parties; moi_imposteur boolean; contre int; n int; demasque boolean;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable : vérifie le code.'; end if;
  select * into g from emovie_imposteur_parties where room_id = p_room;
  if not found then
    return jsonb_build_object('phase', 'attente');
  end if;
  moi_imposteur := g.imposteur_user = auth.uid();
  n := emovie_imposteur_joueurs(p_room);
  select count(*) into contre from emovie_imposteur_actions
   where room_id = p_room and manche = g.manche and kind = 'vote'
     and cible_user = g.imposteur_user;
  demasque := contre > n / 2;
  return jsonb_build_object(
    'phase', g.phase,
    'manche', g.manche,
    'joueurs', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.user_id, 'pseudo', p.pseudo, 'role', p.role, 'connexion', p.connection,
        'moi', p.user_id = auth.uid(),
        'a_vu', exists (select 1 from emovie_imposteur_actions a where a.room_id = p_room
          and a.manche = g.manche and a.user_id = p.user_id and a.kind = 'vu'),
        'a_indice', exists (select 1 from emovie_imposteur_actions a where a.room_id = p_room
          and a.manche = g.manche and a.user_id = p.user_id and a.kind = 'indice'),
        'a_vote', exists (select 1 from emovie_imposteur_actions a where a.room_id = p_room
          and a.manche = g.manche and a.user_id = p.user_id and a.kind = 'vote')
      ) order by p.joined_at), '[]'::jsonb)
      from qiduel_room_players p where p.room_id = p_room and p.connection <> 'parti'),
    'mon_secret', case
      when g.phase = 'revelation' then jsonb_build_object('imposteur', moi_imposteur, 'sujet', g.sujet, 'club', g.sujet_club)
      when moi_imposteur then jsonb_build_object('imposteur', true)
      else jsonb_build_object('imposteur', false, 'sujet', g.sujet, 'club', g.sujet_club)
    end,
    'indices', case when g.phase in ('discussion','vote','revelation') then
      (select coalesce(jsonb_agg(jsonb_build_object('pseudo', p.pseudo, 'texte', a.texte)
          order by p.joined_at), '[]'::jsonb)
         from emovie_imposteur_actions a
         join qiduel_room_players p on p.room_id = a.room_id and p.user_id = a.user_id
        where a.room_id = p_room and a.manche = g.manche and a.kind = 'indice')
      else '[]'::jsonb end,
    'revelation', case when g.phase = 'revelation' then jsonb_build_object(
        'imposteur_pseudo', (select pseudo from qiduel_room_players
          where room_id = p_room and user_id = g.imposteur_user),
        'sujet', g.sujet, 'club', g.sujet_club,
        'demasque', demasque, 'votes_contre', contre,
        'seuil', floor(n/2) + 1, 'joueurs', n,
        'votes', (select coalesce(jsonb_agg(jsonb_build_object(
            'votant', pv.pseudo, 'cible', pc.pseudo) order by pv.joined_at), '[]'::jsonb)
          from emovie_imposteur_actions a
          join qiduel_room_players pv on pv.room_id = a.room_id and pv.user_id = a.user_id
          join qiduel_room_players pc on pc.room_id = a.room_id and pc.user_id = a.cible_user
         where a.room_id = p_room and a.manche = g.manche and a.kind = 'vote'),
        'scores', (select coalesce(jsonb_agg(jsonb_build_object(
            'pseudo', p.pseudo,
            'score', (case when exists (select 1 from emovie_imposteur_actions a
                where a.room_id = p_room and a.manche = g.manche and a.user_id = p.user_id
                  and a.kind = 'indice') then 10 else 0 end)
              + (case when exists (select 1 from emovie_imposteur_actions a
                where a.room_id = p_room and a.manche = g.manche and a.user_id = p.user_id
                  and a.kind = 'vote' and a.cible_user = g.imposteur_user) then 100 else 0 end)
              + (case when p.user_id = g.imposteur_user and not demasque then 150 else 0 end)
          ) order by p.joined_at), '[]'::jsonb)
          from qiduel_room_players p where p.room_id = p_room and p.connection <> 'parti')
      ) else null end
  );
end $$;

create or replace function public.emovie_imposteur_vu(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_imposteur_parties;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  select * into g from emovie_imposteur_parties where room_id = p_room;
  if not found or g.phase <> 'secret' then raise exception 'Phase incorrecte'; end if;
  insert into emovie_imposteur_actions(room_id, manche, user_id, kind)
  values (p_room, g.manche, auth.uid(), 'vu') on conflict do nothing;
  perform emovie_imposteur_avancer(p_room);
  return emovie_imposteur_etat(p_room);
end $$;

create or replace function public.emovie_imposteur_indice(p_room uuid, p_texte text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_imposteur_parties; mot text;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  select * into g from emovie_imposteur_parties where room_id = p_room;
  if not found or g.phase <> 'indices' then raise exception 'Phase incorrecte'; end if;
  if char_length(trim(coalesce(p_texte,''))) < 1 or char_length(trim(p_texte)) > 80 then
    raise exception 'Indice : 1 à 80 caractères.';
  end if;
  foreach mot in array string_to_array(emovie_norm(g.sujet), ' ') loop
    if char_length(mot) > 2 and (' ' || emovie_norm(p_texte) || ' ') like ('% ' || mot || ' %') then
      raise exception 'Indice refusé : il contient le nom du joueur secret.';
    end if;
  end loop;
  insert into emovie_imposteur_actions(room_id, manche, user_id, kind, texte)
  values (p_room, g.manche, auth.uid(), 'indice', trim(p_texte))
  on conflict (room_id, manche, user_id, kind) do update set texte = excluded.texte;
  perform emovie_imposteur_avancer(p_room);
  perform qiduel_touch(p_room);
  return emovie_imposteur_etat(p_room);
end $$;

-- Discussion à voix haute / chat du salon, puis l'hôte ouvre le vote.
create or replace function public.emovie_imposteur_ouvrir_vote(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_imposteur_parties;
begin
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then raise exception 'Action réservée à l’hôte.'; end if;
  select * into g from emovie_imposteur_parties where room_id = p_room;
  if not found or g.phase <> 'discussion' then raise exception 'Phase incorrecte'; end if;
  update emovie_imposteur_parties set phase = 'vote', updated_at = now() where room_id = p_room;
  return emovie_imposteur_etat(p_room);
end $$;

create or replace function public.emovie_imposteur_vote(p_room uuid, p_cible uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_imposteur_parties;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  select * into g from emovie_imposteur_parties where room_id = p_room;
  if not found or g.phase <> 'vote' then raise exception 'Phase incorrecte'; end if;
  if p_cible = auth.uid() then raise exception 'Tu ne peux pas voter contre toi-même.'; end if;
  if not exists (select 1 from qiduel_room_players where room_id = p_room
      and user_id = p_cible and connection <> 'parti') then
    raise exception 'Joueur introuvable';
  end if;
  insert into emovie_imposteur_actions(room_id, manche, user_id, kind, cible_user)
  values (p_room, g.manche, auth.uid(), 'vote', p_cible)
  on conflict (room_id, manche, user_id, kind) do update set cible_user = excluded.cible_user;
  perform emovie_imposteur_avancer(p_room);
  perform qiduel_touch(p_room);
  return emovie_imposteur_etat(p_room);
end $$;

-- Secours hôte si un téléphone disparaît : avancer sans inventer son action.
-- L'action manquante ne rapporte aucun point.
create or replace function public.emovie_imposteur_forcer(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_imposteur_parties; suivante text;
begin
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then raise exception 'Action réservée à l’hôte.'; end if;
  select * into g from emovie_imposteur_parties where room_id = p_room;
  if not found then raise exception 'Aucune manche en cours'; end if;
  suivante := case g.phase when 'secret' then 'indices' when 'indices' then 'discussion'
    when 'discussion' then 'vote' when 'vote' then 'revelation' else null end;
  if suivante is null then raise exception 'Manche déjà révélée'; end if;
  update emovie_imposteur_parties set phase = suivante, updated_at = now() where room_id = p_room;
  perform qiduel_system_msg(p_room, 'Phase avancée par l’hôte');
  return emovie_imposteur_etat(p_room);
end $$;

revoke all on function public.emovie_imposteur_demarrer(uuid),
  public.emovie_imposteur_etat(uuid), public.emovie_imposteur_vu(uuid),
  public.emovie_imposteur_indice(uuid, text), public.emovie_imposteur_ouvrir_vote(uuid),
  public.emovie_imposteur_vote(uuid, uuid), public.emovie_imposteur_forcer(uuid)
  from public, anon;
grant execute on function public.emovie_imposteur_demarrer(uuid),
  public.emovie_imposteur_etat(uuid), public.emovie_imposteur_vu(uuid),
  public.emovie_imposteur_indice(uuid, text), public.emovie_imposteur_ouvrir_vote(uuid),
  public.emovie_imposteur_vote(uuid, uuid), public.emovie_imposteur_forcer(uuid)
  to authenticated;

-- Helpers fermés : jamais appelables via l'API REST.
-- qiduel_is_member reste exécutable par authenticated (policies RLS).
revoke all on function public.qiduel_system_msg(uuid, text),
  public.qiduel_touch(uuid),
  public.emovie_norm(text),
  public.emovie_imposteur_joueurs(uuid),
  public.emovie_imposteur_avancer(uuid)
  from public, anon, authenticated;
revoke all on function public.qiduel_is_member(uuid) from public, anon;
grant execute on function public.qiduel_is_member(uuid) to authenticated;

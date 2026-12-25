-- eMovie : The Game — Duel online XI à l'aveugle + Rapproche du Zéro (serveur).
-- À appliquer APRÈS schema.sql (salons qiduel_rooms / qiduel_room_players,
-- helpers qiduel_is_member / qiduel_touch / qiduel_system_msg), puis appliquer
-- les seeds supabase/duel-seeds/partie-01.sql … partie-09.sql dans l'ordre
-- (générés par generer-duel-seeds.mjs depuis app/xi-aveugle-data.js et
-- app/compose.js questionsZero). Idempotent : réapplicable sans perte
-- (create if not exists / or replace).
--
-- Autorité serveur : tirage des cartes/questions, choix et réponses secrets,
-- révélations, scores et verdict sont calculés ici. Le téléphone n'envoie que
-- des intentions via les RPC emovie_duel_* (authenticated seulement).
-- Tables : RLS activée, zéro policy, aucun droit direct anon/authenticated.
--
-- Salon : qiduel_rooms game_id = 'soiree', exactement 2 joueurs présents,
-- invité prêt, hôte configure/démarre (même patron que compose.sql).
--
-- Config : {jeu:'xi'|'zero', univers:'football'|'anime'|'cinema',
--           tours:1..10 (défaut 3, Zéro seulement)}
--   XI : football seulement, 11 tours imposés (postes 4-3-3 du jeu local),
--        config.tours normalisé à 11.
-- Actions (emovie_duel_agir) : {action_id, type:'choix', choix:0..3}
--   | {action_id, type:'reponse', valeur:nombre >= 0}
--   | {action_id, type:'continuer'} | {action_id, type:'abandonner'}
--   | {action_id, type:'forcer'}                (hôte, voir ci-dessous)
--   | {action_id, type:'forcer', action:{type:'choix'|'reponse'|'continuer', ...}}
-- action_id est idempotent par salon et par manche (réinitialisé au
-- démarrage) : renvoyer la même action renvoie l'état sans la rejouer.
-- Préfixer l'action_id par l'user_id côté client (unicité par salon).
--
-- XI : mêmes 4 cartes anonymes {valeur, annee} pour les 2 joueurs, choix
-- simultanés secrets (jamais d'identité avant la révélation du tour),
-- révélation des 2 choix + cartes manquées (choisies par aucun des deux),
-- puis chaque joueur fait « continuer » : tour suivant quand les 2 sont
-- prêts, fini après le tour 11. Tirage par bandes de valeur comme le jeu
-- local ([0,6) [6,16) [16,42) [42,infini), une carte par bande, complétée
-- au hasard si une bande est vide), cartes déjà révélées exclues des tours
-- suivants : aucun doublon dans un XI. Les 2 joueurs peuvent choisir la
-- même carte : premier choix verrouille, le second est rejeté serveur.
-- Score Ligue des champions, même formule que le jeu local :
--   min(100, round(18 + log10(max(10, total)) * 26)), total = somme des
--   valeurs du XI. Verdict : score, puis total, sinon égalité.
--
-- Zéro : réponses simultanées secrètes, révélation de la vraie valeur, des
-- écarts absolus et du point de manche (plus proche +1, égalité d'écart
-- +1 chacun), « continuer » des 2 joueurs entre les tours. Verdict :
-- points, puis écart cumulé le plus petit, sinon égalité.
--
-- Forcer (hôte seulement) : à la place de l'autre joueur s'il est absent
-- ou silencieux depuis plus de 60 s (un joueur parti déclenche d'abord
-- l'auto-abandon). Sans sous-action, le serveur joue le défaut : choix
-- aléatoire (XI), réponse 0 (Zéro) ou continuer (révélation).
-- Reconnexion = emovie_duel_etat (état filtré, secrets préservés).

-- ---------- Tables ----------
create table if not exists public.emovie_xi_entites (
  id text primary key,
  nom text not null unique,
  poste text not null check (poste in ('GB','DG','DC','DD','MDF','MC','AG','BU','AD')),
  valeur numeric not null check (valeur > 0),
  annee int not null,
  club text not null,
  pays text not null,
  caps int not null check (caps >= 0)
);

create table if not exists public.emovie_zero_questions (
  univers text not null check (univers in ('football','anime','cinema')),
  id text not null,
  question text not null,
  valeur numeric not null check (valeur >= 0),
  unite text not null default '',
  explication text not null default '',
  primary key (univers, id)
);

create table if not exists public.emovie_duel_parties (
  room_id uuid primary key references public.qiduel_rooms(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  phase text not null default 'configuration'
    check (phase in ('configuration','choix','reponse','revelation',
                     'fini','abandon')),
  etat jsonb not null default '{}'::jsonb,     -- état interne, jamais renvoyé brut
  joueurs jsonb not null default '[]'::jsonb,  -- snapshot [{user_id,pseudo,role}]
  manche int not null default 0 check (manche >= 0),
  version int not null default 0 check (version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Idempotence des actions : une action_id ne s'applique qu'une fois par manche.
create table if not exists public.emovie_duel_actions (
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  action_id text not null check (char_length(action_id) between 1 and 128),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, action_id)
);

alter table public.emovie_xi_entites enable row level security;
alter table public.emovie_zero_questions enable row level security;
alter table public.emovie_duel_parties enable row level security;
alter table public.emovie_duel_actions enable row level security;
-- Zéro policy : aucune lecture/écriture directe, RPC security definer seulement.
revoke all on public.emovie_xi_entites, public.emovie_zero_questions,
  public.emovie_duel_parties, public.emovie_duel_actions
  from public, anon, authenticated;

-- ---------- Helpers internes (fermés aux clients, voir droits en bas) ----------

-- Normalise/valide la config ; champs absents = défauts, champs présents
-- invalides = erreur explicite (rien n'est deviné en silence).
create or replace function public.emovie_duel_config_valide(p_config jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_jeu text := 'xi';
  v_univers text := 'football';
  v_tours int := 3;
begin
  if p_config is null or jsonb_typeof(p_config) <> 'object' then
    raise exception 'Config Duel invalide : objet attendu';
  end if;
  if p_config ? 'jeu' then
    if p_config->>'jeu' in ('xi','zero') then v_jeu := p_config->>'jeu';
    else raise exception 'Config Duel invalide : jeu xi ou zero'; end if;
  end if;
  if p_config ? 'univers' then
    if p_config->>'univers' in ('football','anime','cinema')
      then v_univers := p_config->>'univers';
    else raise exception 'Config Duel invalide : univers football, anime ou cinema'; end if;
  end if;
  if p_config ? 'tours' then
    if p_config->>'tours' ~ '^[0-9]+$'
       and (p_config->>'tours')::int between 1 and 10
      then v_tours := (p_config->>'tours')::int;
    else raise exception 'Config Duel invalide : tours entier entre 1 et 10'; end if;
  end if;
  if v_jeu = 'xi' then
    if v_univers <> 'football' then
      raise exception 'XI à l’aveugle : football seulement';
    end if;
    v_tours := 11;  -- 11 postes 4-3-3, comme le jeu local
  end if;
  return jsonb_build_object('jeu', v_jeu, 'univers', v_univers,
    'tours', v_tours);
end $$;

-- Postes 4-3-3 du jeu local (app/soiree.js), tour 1..11.
create or replace function public.emovie_duel_poste(p_tour int)
returns text language sql immutable as $$
  select (array['GB','DG','DC','DC','DD','MDF','MC','MC','AG','BU','AD'])
         [least(11, greatest(1, p_tour))]
$$;

create or replace function public.emovie_duel_poste_label(p_tour int)
returns text language sql immutable as $$
  select (array['Gardien','Latéral gauche','Défenseur central',
                 'Défenseur central','Latéral droit','Milieu défensif',
                 'Milieu central','Milieu central','Ailier gauche',
                 'Avant-centre','Ailier droit'])
         [least(11, greatest(1, p_tour))]
$$;

-- Score Ligue des champions : même formule que le jeu local.
create or replace function public.emovie_duel_score_xi(p_total numeric)
returns int language sql immutable as $$
  select least(100,
    round(18 + log(10::numeric, greatest(10::numeric, p_total)) * 26)::int)
$$;

-- Tire les 4 cartes d'un tour XI : une par bande de valeur du jeu local
-- ([0,6) [6,16) [16,42) [42,infini)), complétée au hasard dans le poste
-- si une bande est vide, ordre mélangé. p_vus = ids déjà révélés dans la
-- partie (choisis et manqués) : jamais réutilisés, aucun doublon dans un XI.
create or replace function public.emovie_duel_tirer_cartes(
  p_tour int, p_vus jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_poste text := emovie_duel_poste(p_tour);
  v_vus text[];
  v_choisis text[] := '{}';
  v_id text;
  b int;
  v_bas numeric[] := array[0, 6, 16, 42];
  v_haut numeric[] := array[6, 16, 42, null];
begin
  select coalesce(array_agg(x), '{}'::text[]) into v_vus
    from jsonb_array_elements_text(coalesce(p_vus, '[]'::jsonb)) as x;
  for b in 1..4 loop
    select e.id into v_id
      from emovie_xi_entites e
     where e.poste = v_poste
       and e.valeur >= v_bas[b]
       and (v_haut[b] is null or e.valeur < v_haut[b])
       and not (e.id = any (v_vus))
       and not (e.id = any (v_choisis))
     order by random()
     limit 1;
    if v_id is not null then v_choisis := v_choisis || v_id; end if;
  end loop;
  while coalesce(array_length(v_choisis, 1), 0) < 4 loop
    select e.id into v_id
      from emovie_xi_entites e
     where e.poste = v_poste
       and not (e.id = any (v_vus))
       and not (e.id = any (v_choisis))
     order by random()
     limit 1;
    if v_id is null then
      raise exception 'Pool XI insuffisant au poste % (seed duel-seeds à appliquer ?)',
        v_poste;
    end if;
    v_choisis := v_choisis || v_id;
  end loop;
  return (select coalesce(jsonb_agg(id order by random()), '[]'::jsonb)
            from unnest(v_choisis) as id);
end $$;

-- Entrée de composition/révélation XI (identité dévoilée, tour terminé).
create or replace function public.emovie_duel_entree_xi(
  p_id text, p_tour int, p_carte int)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nom', e.nom, 'club', e.club,
           'valeur', e.valeur, 'annee', e.annee, 'poste', e.poste,
           'label', emovie_duel_poste_label(p_tour), 'carte', p_carte)
    from emovie_xi_entites e
   where e.id = p_id
$$;

-- Scores XI {uid:{total,score}} depuis les compositions révélées
-- (partiels en cours de partie, définitifs à 11 joueurs).
create or replace function public.emovie_duel_scores_xi(
  p_joueurs jsonb, p_compositions jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_scores jsonb := '{}'::jsonb;
  j jsonb; v_total numeric;
begin
  for j in select value from jsonb_array_elements(p_joueurs) loop
    select coalesce(sum((x->>'valeur')::numeric), 0) into v_total
      from jsonb_array_elements(
             coalesce(p_compositions->(j->>'user_id'), '[]'::jsonb)) x;
    v_scores := v_scores || jsonb_build_object(j->>'user_id',
      jsonb_build_object('total', v_total,
        'score', emovie_duel_score_xi(v_total)));
  end loop;
  return v_scores;
end $$;

-- Verdict XI : score LDC, puis valeur totale, sinon égalité.
create or replace function public.emovie_duel_verdict_xi(
  p_joueurs jsonb, p_scores jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  u1 text := p_joueurs->0->>'user_id';
  u2 text := p_joueurs->1->>'user_id';
  s1 int := (p_scores->u1->>'score')::int;
  s2 int := (p_scores->u2->>'score')::int;
  t1 numeric := (p_scores->u1->>'total')::numeric;
  t2 numeric := (p_scores->u2->>'total')::numeric;
  v_gagnant text; v_raison text;
begin
  if s1 <> s2 then
    v_gagnant := case when s1 > s2 then u1 else u2 end; v_raison := 'score';
  elsif t1 <> t2 then
    v_gagnant := case when t1 > t2 then u1 else u2 end; v_raison := 'total';
  else
    v_gagnant := null; v_raison := 'egalite';
  end if;
  return jsonb_build_object('gagnant', v_gagnant, 'raison', v_raison,
    'texte', case
      when v_gagnant is null
        then 'Égalité parfaite : même score Ligue des champions, même valeur totale. Revanche obligatoire.'
      when v_raison = 'score'
        then (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
               where j->>'user_id' = v_gagnant)
             || ' gagne au score Ligue des champions ('
             || greatest(s1, s2) || ' contre ' || least(s1, s2) || ').'
      else (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
             where j->>'user_id' = v_gagnant)
           || ' gagne à la valeur totale après égalité de score.' end);
end $$;

-- Verdict Zéro : points de manche, puis écart cumulé, sinon égalité.
create or replace function public.emovie_duel_verdict_zero(
  p_joueurs jsonb, p_points jsonb, p_ecarts jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  u1 text := p_joueurs->0->>'user_id';
  u2 text := p_joueurs->1->>'user_id';
  p1 int := coalesce((p_points->>u1)::int, 0);
  p2 int := coalesce((p_points->>u2)::int, 0);
  e1 numeric := coalesce((p_ecarts->>u1)::numeric, 0);
  e2 numeric := coalesce((p_ecarts->>u2)::numeric, 0);
  v_gagnant text; v_raison text;
begin
  if p1 <> p2 then
    v_gagnant := case when p1 > p2 then u1 else u2 end; v_raison := 'points';
  elsif e1 <> e2 then
    v_gagnant := case when e1 < e2 then u1 else u2 end; v_raison := 'ecart';
  else
    v_gagnant := null; v_raison := 'egalite';
  end if;
  return jsonb_build_object('gagnant', v_gagnant, 'raison', v_raison,
    'texte', case
      when v_gagnant is null
        then 'Égalité parfaite : mêmes points, même écart total. Revanche obligatoire.'
      when v_raison = 'points'
        then (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
               where j->>'user_id' = v_gagnant)
             || ' gagne aux points de manche ('
             || greatest(p1, p2) || ' contre ' || least(p1, p2) || ').'
      else (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
             where j->>'user_id' = v_gagnant)
           || ' gagne au plus petit écart total après égalité de points.' end);
end $$;

-- Prépare le tour XI courant (p_etat.tour) : 4 cartes anonymes serveur,
-- choix et « continuer » remis à zéro, révélation effacée.
create or replace function public.emovie_duel_preparer_xi(
  p_joueurs jsonb, p_etat jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  u1 text := p_joueurs->0->>'user_id';
  u2 text := p_joueurs->1->>'user_id';
  v_xi jsonb := p_etat->'xi';
begin
  v_xi := v_xi || jsonb_build_object(
    'cartes', emovie_duel_tirer_cartes((p_etat->>'tour')::int, v_xi->'vus'),
    'choix', '{}'::jsonb,
    'revelation', null::jsonb,
    'prets', jsonb_build_object(u1, false, u2, false));
  return p_etat || jsonb_build_object('phase', 'choix', 'xi', v_xi);
end $$;

-- Applique une action de jeu pour p_acteur (déjà authentifié/autorisé par
-- l'appelant : joueur lui-même, ou autre joueur via « forcer » de l'hôte).
-- Lève une exception explicite si l'action est illégale ; rien n'est écrit.
create or replace function public.emovie_duel_appliquer(
  p_config jsonb, p_joueurs jsonb, p_etat jsonb, p_acteur text, p_action jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_jeu text := p_config->>'jeu';
  u1 text := p_joueurs->0->>'user_id';
  u2 text := p_joueurs->1->>'user_id';
  v_autre text := case when p_acteur = u1 then u2 else u1 end;
  v_type text := p_action->>'type';
  v_phase text := p_etat->>'phase';
  v_tour int := coalesce((p_etat->>'tour')::int, 0);
  v_etat jsonb := p_etat;
  v_xi jsonb := p_etat->'xi';
  v_zero jsonb := p_etat->'zero';
  v_choix int; v_valeur numeric;
  v_choix_obj jsonb; v_manques jsonb; v_compositions jsonb;
  q emovie_zero_questions;
  e1 numeric; e2 numeric; pm1 int; pm2 int;
  i int;
begin
  if p_acteur not in (u1, u2) then
    raise exception 'Tu ne participes pas à cette partie Duel';
  end if;

  if v_type = 'choix' then
    if v_jeu <> 'xi' or v_phase <> 'choix' then
      raise exception 'Aucun choix XI en cours';
    end if;
    if v_xi->'choix' ? p_acteur then
      raise exception 'Tu as déjà choisi pour ce tour';
    end if;
    if coalesce(p_action->>'choix', '') !~ '^[0-3]$' then
      raise exception 'Choix invalide : carte 0 à 3';
    end if;
    v_choix := (p_action->>'choix')::int;
    -- Exclusivité XI : premier choix verrouille, l'autre ne peut pas
    -- prendre la même carte (classique et Budget).
    if (v_xi->'choix'->>v_autre)::int is not distinct from v_choix then
      raise exception 'Cette carte est déjà prise par ton adversaire : premier choix verrouille, choisis-en une autre';
    end if;
    v_xi := jsonb_set(v_xi, array['choix', p_acteur], to_jsonb(v_choix));
    if not (v_xi->'choix' ? v_autre) then
      -- Choix secret enregistré, en attente de l'adversaire.
      return v_etat || jsonb_build_object('xi', v_xi);
    end if;
    -- Les 2 ont choisi : révélation des 2 choix + cartes manquées.
    v_choix_obj := jsonb_build_object(
      u1, emovie_duel_entree_xi(v_xi->'cartes'->>((v_xi->'choix'->>u1)::int),
            v_tour, (v_xi->'choix'->>u1)::int),
      u2, emovie_duel_entree_xi(v_xi->'cartes'->>((v_xi->'choix'->>u2)::int),
            v_tour, (v_xi->'choix'->>u2)::int));
    if v_choix_obj->u1 is null or v_choix_obj->u2 is null then
      raise exception 'Cartes XI introuvables (seed duel-seeds à appliquer ?)';
    end if;
    select coalesce(jsonb_agg(
             emovie_duel_entree_xi(v_xi->'cartes'->>k, v_tour, k)
             order by k), '[]'::jsonb)
      into v_manques
      from generate_series(0, 3) as k
     where k <> (v_xi->'choix'->>u1)::int
       and k <> (v_xi->'choix'->>u2)::int;
    v_compositions := v_xi->'compositions';
    v_compositions := jsonb_set(v_compositions, array[u1],
      coalesce(v_compositions->u1, '[]'::jsonb)
        || jsonb_build_array(v_choix_obj->u1));
    v_compositions := jsonb_set(v_compositions, array[u2],
      coalesce(v_compositions->u2, '[]'::jsonb)
        || jsonb_build_array(v_choix_obj->u2));
    v_xi := v_xi || jsonb_build_object(
      'compositions', v_compositions,
      -- Toutes les cartes du tour sont révélées : exclues des tours suivants.
      'vus', coalesce(v_xi->'vus', '[]'::jsonb) || (v_xi->'cartes'),
      'revelation', jsonb_build_object('choix', v_choix_obj,
                      'manques', v_manques),
      'prets', jsonb_build_object(u1, false, u2, false));
    return v_etat || jsonb_build_object('phase', 'revelation', 'xi', v_xi);

  elsif v_type in ('reponse', 'repondre') then
    if v_jeu <> 'zero' or v_phase <> 'reponse' then
      raise exception 'Aucune question Zéro en cours';
    end if;
    if v_zero->'reponses' ? p_acteur then
      raise exception 'Tu as déjà répondu pour ce tour';
    end if;
    if jsonb_typeof(p_action->'valeur') = 'number' then
      v_valeur := (p_action->>'valeur')::numeric;
    elsif coalesce(p_action->>'valeur', '') ~ '^[0-9]+(\.[0-9]+)?$' then
      v_valeur := (p_action->>'valeur')::numeric;
    else
      raise exception 'Entre un nombre positif';
    end if;
    if v_valeur < 0 or v_valeur > 1000000000000 then
      raise exception 'Entre un nombre positif';
    end if;
    v_zero := jsonb_set(v_zero, array['reponses', p_acteur],
      to_jsonb(v_valeur));
    if not (v_zero->'reponses' ? v_autre) then
      -- Réponse secrète enregistrée, en attente de l'adversaire.
      return v_etat || jsonb_build_object('zero', v_zero);
    end if;
    -- Les 2 ont répondu : vraie valeur, écarts absolus, point de manche.
    select * into q from emovie_zero_questions
     where univers = p_config->>'univers'
       and id = v_zero->'questions'->>(v_tour - 1);
    if not found then
      raise exception 'Question Zéro introuvable (seed duel-seeds à appliquer ?)';
    end if;
    e1 := abs((v_zero->'reponses'->>u1)::numeric - q.valeur);
    e2 := abs((v_zero->'reponses'->>u2)::numeric - q.valeur);
    if e1 < e2 then pm1 := 1; pm2 := 0;
    elsif e2 < e1 then pm1 := 0; pm2 := 1;
    else pm1 := 1; pm2 := 1; end if;
    v_zero := v_zero || jsonb_build_object(
      'scores_ecarts', jsonb_build_object(
        u1, coalesce((v_zero->'scores_ecarts'->>u1)::numeric, 0) + e1,
        u2, coalesce((v_zero->'scores_ecarts'->>u2)::numeric, 0) + e2),
      'points', jsonb_build_object(
        u1, coalesce((v_zero->'points'->>u1)::int, 0) + pm1,
        u2, coalesce((v_zero->'points'->>u2)::int, 0) + pm2),
      'revelation', jsonb_build_object(
        'valeur', q.valeur, 'explication', q.explication,
        'reponses', v_zero->'reponses',
        'ecarts', jsonb_build_object(u1, e1, u2, e2),
        'points_manche', jsonb_build_object(u1, pm1, u2, pm2)),
      'prets', jsonb_build_object(u1, false, u2, false));
    return v_etat || jsonb_build_object('phase', 'revelation', 'zero', v_zero);

  elsif v_type = 'continuer' then
    if v_phase <> 'revelation' then
      raise exception 'Rien à continuer dans cette phase';
    end if;
    if v_jeu = 'xi' then
      if coalesce((v_xi->'prets'->>p_acteur)::boolean, false) then
        return v_etat;  -- déjà prêt : double tap sans effet
      end if;
      v_xi := jsonb_set(v_xi, array['prets', p_acteur], 'true'::jsonb);
      v_etat := v_etat || jsonb_build_object('xi', v_xi);
      if not coalesce((v_xi->'prets'->>v_autre)::boolean, false) then
        return v_etat;  -- en attente du « continuer » adverse
      end if;
      if v_tour >= (v_etat->>'tours_total')::int then
        return v_etat || jsonb_build_object('phase', 'fini',
          'verdict', emovie_duel_verdict_xi(p_joueurs,
            emovie_duel_scores_xi(p_joueurs, v_xi->'compositions')));
      end if;
      v_etat := v_etat || jsonb_build_object('tour', v_tour + 1);
      return emovie_duel_preparer_xi(p_joueurs, v_etat);
    else
      if coalesce((v_zero->'prets'->>p_acteur)::boolean, false) then
        return v_etat;
      end if;
      v_zero := jsonb_set(v_zero, array['prets', p_acteur], 'true'::jsonb);
      v_etat := v_etat || jsonb_build_object('zero', v_zero);
      if not coalesce((v_zero->'prets'->>v_autre)::boolean, false) then
        return v_etat;
      end if;
      if v_tour >= (v_etat->>'tours_total')::int then
        return v_etat || jsonb_build_object('phase', 'fini',
          'verdict', emovie_duel_verdict_zero(p_joueurs,
            v_zero->'points', v_zero->'scores_ecarts'));
      end if;
      v_zero := v_zero || jsonb_build_object(
        'reponses', '{}'::jsonb, 'revelation', null::jsonb,
        'prets', jsonb_build_object(u1, false, u2, false));
      return v_etat || jsonb_build_object('phase', 'reponse',
        'tour', v_tour + 1, 'zero', v_zero);
    end if;

  elsif v_type = 'abandonner' then
    if v_phase not in ('choix','reponse','revelation') then
      raise exception 'Aucune partie Duel en cours à abandonner';
    end if;
    -- Aucune révélation forcée : les secrets du tour en cours le restent.
    return v_etat || jsonb_build_object('phase', 'abandon',
      'abandon', jsonb_build_object('par', p_acteur, 'gagnant', v_autre),
      'verdict', jsonb_build_object('gagnant', v_autre, 'raison', 'abandon',
        'texte', (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
                   where j->>'user_id' = v_autre)
                 || ' gagne par abandon de l’adversaire.'));
  end if;
  raise exception 'Action Duel inconnue : %', coalesce(v_type, '(vide)');
end $$;

-- État filtré renvoyé aux membres du salon. Ne contient jamais les ids des
-- cartes, ni une identité XI avant la révélation du tour, ni le choix/la
-- réponse adverse avant révélation, ni la vraie valeur Zéro ni son
-- explication avant révélation. mon_choix / ma_reponse : le secret du seul
-- appelant (reconnexion). Les compositions révélées sont publiques.
create or replace function public.emovie_duel_etat_json(p_room uuid)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  r qiduel_rooms;
  g emovie_duel_parties;
  v_moi text := auth.uid()::text;
  v_config jsonb; v_liste jsonb := '[]'::jsonb;
  v_xi jsonb; v_zero jsonb;
  v_tour int; v_autre text;
  q emovie_zero_questions;
begin
  select * into r from qiduel_rooms where id = p_room;
  if not found then raise exception 'Salon introuvable'; end if;
  select * into g from emovie_duel_parties where room_id = p_room;
  if not found then g.config := '{}'::jsonb; g.joueurs := '[]'::jsonb; end if;
  if g.joueurs = '[]'::jsonb then
    -- Avant démarrage : présents du salon, hôte d'abord.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', p.user_id, 'pseudo', p.pseudo, 'role', p.role,
             'pret', p.ready, 'connexion', p.connection)
             order by (p.user_id = r.host_user) desc, p.joined_at), '[]'::jsonb)
      into v_liste
      from qiduel_room_players p
     where p.room_id = p_room and p.connection <> 'parti';
    v_config := case when g.config ? 'jeu' then g.config else null::jsonb end;
    return jsonb_build_object('room_id', p_room,
      'jeu', v_config->>'jeu', 'config', v_config,
      'phase', 'configuration', 'joueurs', v_liste,
      'tour', 0,
      'tours_total', coalesce((v_config->>'tours')::int, 0),
      'manche', coalesce(g.manche, 0), 'version', coalesce(g.version, 0),
      'moi', auth.uid(), 'hote', r.host_user,
      'xi', null::jsonb, 'zero', null::jsonb,
      'verdict', null::jsonb, 'abandon', null::jsonb);
  end if;

  v_config := g.config;
  v_tour := coalesce((g.etat->>'tour')::int, 0);
  select j->>'user_id' into v_autre
    from jsonb_array_elements(g.joueurs) j
   where j->>'user_id' <> v_moi
   limit 1;
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', j->>'user_id', 'pseudo', j->>'pseudo',
           'role', j->>'role',
           'pret', coalesce((select p.ready from qiduel_room_players p
                              where p.room_id = p_room
                                and p.user_id = (j->>'user_id')::uuid), false),
           'connexion', coalesce((select p.connection
                                    from qiduel_room_players p
                                   where p.room_id = p_room
                                     and p.user_id = (j->>'user_id')::uuid),
                                 'parti'))
           order by ord), '[]'::jsonb)
    into v_liste
    from jsonb_array_elements(g.joueurs) with ordinality as t(j, ord);

  if v_config->>'jeu' = 'xi' then
    v_xi := jsonb_build_object(
      'poste', emovie_duel_poste(v_tour),
      'label', emovie_duel_poste_label(v_tour),
      -- Cartes anonymes : valeur + année seulement, jamais d'identité.
      'cartes', coalesce((select jsonb_agg(
                            jsonb_build_object('valeur', e.valeur,
                              'annee', e.annee) order by t.ord)
                           from jsonb_array_elements_text(
                                  coalesce(g.etat->'xi'->'cartes', '[]'::jsonb))
                                with ordinality as t(id, ord)
                           join emovie_xi_entites e on e.id = t.id),
                         '[]'::jsonb),
      'j_ai_choisi', coalesce(g.etat->'xi'->'choix' ? v_moi, false),
      'adversaire_a_choisi', coalesce(g.etat->'xi'->'choix' ? v_autre, false),
      'mon_choix', (g.etat->'xi'->'choix'->>v_moi)::int,
      'carte_prise', (g.etat->'xi'->'choix'->>v_autre)::int,
      'prets', coalesce(g.etat->'xi'->'prets', '{}'::jsonb),
      'revelation', g.etat->'xi'->'revelation',
      'compositions', coalesce(g.etat->'xi'->'compositions', '{}'::jsonb),
      'scores', emovie_duel_scores_xi(g.joueurs,
                  coalesce(g.etat->'xi'->'compositions', '{}'::jsonb)),
      'verdict', case when g.phase in ('fini','abandon')
                      then g.etat->'verdict' else null::jsonb end);
  else
    select * into q from emovie_zero_questions
     where univers = v_config->>'univers'
       and id = g.etat->'zero'->'questions'->>(v_tour - 1);
    v_zero := jsonb_build_object(
      -- Question + unité seulement : valeur/explication à la révélation.
      'question', q.question,
      'unite', q.unite,
      'j_ai_repondu', coalesce(g.etat->'zero'->'reponses' ? v_moi, false),
      'adversaire_a_repondu',
        coalesce(g.etat->'zero'->'reponses' ? v_autre, false),
      'ma_reponse', (g.etat->'zero'->'reponses'->>v_moi)::numeric,
      'prets', coalesce(g.etat->'zero'->'prets', '{}'::jsonb),
      'revelation', g.etat->'zero'->'revelation',
      'scores_ecarts', coalesce(g.etat->'zero'->'scores_ecarts', '{}'::jsonb),
      'points', coalesce(g.etat->'zero'->'points', '{}'::jsonb),
      'verdict', case when g.phase in ('fini','abandon')
                      then g.etat->'verdict' else null::jsonb end);
  end if;

  return jsonb_build_object('room_id', p_room,
    'jeu', v_config->>'jeu', 'config', v_config, 'phase', g.phase,
    'joueurs', v_liste, 'tour', v_tour,
    'tours_total', coalesce((g.etat->>'tours_total')::int,
                     (v_config->>'tours')::int),
    'manche', g.manche, 'version', g.version,
    'moi', auth.uid(), 'hote', r.host_user,
    'xi', v_xi, 'zero', v_zero,
    'verdict', case when g.phase in ('fini','abandon')
                    then g.etat->'verdict' else null::jsonb end,
    'abandon', case when g.phase = 'abandon' then g.etat->'abandon'
                    else null::jsonb end);
end $$;

-- Présence de l'appelant : consulter/agir prouve qu'il est là (sert au
-- seuil « forcer » de 60 s). Ne ressuscite jamais un joueur parti.
create or replace function public.emovie_duel_presence(p_room uuid)
returns void language sql security definer set search_path = public as $$
  update qiduel_room_players
     set last_seen = now(), connection = 'connecte'
   where room_id = p_room and user_id = auth.uid() and connection <> 'parti'
$$;

-- Auto-abandon : si un participant a quitté le salon en cours de partie,
-- l'autre gagne. Appelé (ligne partie verrouillée) par etat/agir.
-- Renvoie true si la transition vient d'avoir lieu.
create or replace function public.emovie_duel_verifier_depart(p_room uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  g emovie_duel_parties;
  v_parti text; v_gagnant text; v_etat jsonb;
begin
  select * into g from emovie_duel_parties
   where room_id = p_room for update;
  if not found or g.phase not in ('choix','reponse','revelation') then
    return false;
  end if;
  select j->>'user_id' into v_parti
    from jsonb_array_elements(g.joueurs) j
   where not exists (select 1 from qiduel_room_players p
                      where p.room_id = p_room
                        and p.user_id = (j->>'user_id')::uuid
                        and p.connection <> 'parti')
   limit 1;
  if v_parti is null then return false; end if;
  select j->>'user_id' into v_gagnant
    from jsonb_array_elements(g.joueurs) j
   where j->>'user_id' <> v_parti
     and exists (select 1 from qiduel_room_players p
                  where p.room_id = p_room
                    and p.user_id = (j->>'user_id')::uuid
                    and p.connection <> 'parti')
   limit 1;
  v_etat := g.etat || jsonb_build_object('phase', 'abandon',
    'abandon', jsonb_build_object('par', v_parti, 'gagnant', v_gagnant),
    'verdict', jsonb_build_object('gagnant', v_gagnant,
      'raison', 'abandon',
      'texte', case when v_gagnant is null
        then 'Partie abandonnée : les deux joueurs ont quitté le salon.'
        else (select j->>'pseudo' from jsonb_array_elements(g.joueurs) j
               where j->>'user_id' = v_gagnant)
             || ' gagne : l’adversaire a quitté le salon.' end));
  update emovie_duel_parties
     set phase = 'abandon', etat = v_etat, version = version + 1,
         updated_at = now()
   where room_id = p_room;
  perform qiduel_system_msg(p_room, 'Duel online : abandon, partie terminée');
  perform qiduel_touch(p_room);
  return true;
end $$;

-- ---------- RPC publiques (authenticated seulement) ----------

-- L'hôte configure la prochaine partie, avant le démarrage (ou après une
-- partie terminée, pour préparer la revanche). Refusé en cours de partie.
create or replace function public.emovie_duel_configurer(
  p_room uuid, p_config jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_duel_parties; v_config jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then
    raise exception 'Action réservée à l’hôte';
  end if;
  if r.game_id <> 'soiree' then
    raise exception 'Ce salon n’est pas un salon Duel.';
  end if;
  if r.status not in ('lobby','en_cours','en-cours') then
    raise exception 'Salon fermé';
  end if;
  v_config := emovie_duel_config_valide(p_config);
  insert into emovie_duel_parties(room_id) values (p_room)
    on conflict (room_id) do nothing;
  select * into g from emovie_duel_parties
   where room_id = p_room for update;
  if g.phase in ('choix','reponse','revelation') then
    raise exception 'Partie Duel déjà en cours : configuration impossible';
  end if;
  delete from emovie_duel_actions where room_id = p_room;
  update emovie_duel_parties
     set config = v_config, phase = 'configuration',
         etat = '{}'::jsonb, joueurs = '[]'::jsonb,
         version = version + 1, updated_at = now()
   where room_id = p_room;
  perform emovie_duel_presence(p_room);
  perform qiduel_touch(p_room);
  return emovie_duel_etat_json(p_room);
end $$;

-- L'hôte démarre : exactement 2 joueurs présents, invité prêt.
-- p_config null = réutiliser la config posée par emovie_duel_configurer
-- (ou celle de la manche précédente pour une revanche).
create or replace function public.emovie_duel_demarrer(
  p_room uuid, p_config jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r qiduel_rooms; g emovie_duel_parties;
  v_config jsonb; v_joueurs jsonb; v_presents int; v_invite_pret boolean;
  v_etat jsonb; u1 text; u2 text; v_poste text; v_nb int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then
    raise exception 'Action réservée à l’hôte';
  end if;
  if r.game_id <> 'soiree' then
    raise exception 'Ce salon n’est pas un salon Duel.';
  end if;
  if r.status not in ('lobby','en_cours','en-cours') then
    raise exception 'Salon fermé';
  end if;
  insert into emovie_duel_parties(room_id) values (p_room)
    on conflict (room_id) do nothing;
  select * into g from emovie_duel_parties
   where room_id = p_room for update;
  if g.phase in ('choix','reponse','revelation') then
    raise exception 'Partie Duel déjà en cours';
  end if;
  if p_config is not null then
    v_config := emovie_duel_config_valide(p_config);
  elsif g.config ? 'jeu' then
    v_config := g.config;
  else
    raise exception 'Configure d’abord la partie Duel';
  end if;
  select count(*),
         coalesce(bool_and(p.ready) filter (where p.user_id <> r.host_user), false)
    into v_presents, v_invite_pret
    from qiduel_room_players p
   where p.room_id = p_room and p.connection <> 'parti';
  if v_presents <> 2 then
    raise exception 'Duel online se joue à exactement 2 joueurs présents (actuellement %)',
      v_presents;
  end if;
  if not v_invite_pret then
    raise exception 'L’invité doit être prêt avant le démarrage';
  end if;
  select jsonb_agg(jsonb_build_object('user_id', p.user_id,
             'pseudo', p.pseudo,
             'role', case when p.user_id = r.host_user then 'hote'
                          else 'joueur' end)
             order by (p.user_id = r.host_user) desc, p.joined_at)
    into v_joueurs
    from qiduel_room_players p
   where p.room_id = p_room and p.connection <> 'parti';
  u1 := v_joueurs->0->>'user_id';
  u2 := v_joueurs->1->>'user_id';

  if v_config->>'jeu' = 'xi' then
    -- Chaque poste doit couvrir ses occurrences 4-3-3 sans réutiliser
    -- une carte révélée (DC/MC : 2 tours x 4 cartes).
    for v_poste, v_nb in
      select * from (values ('GB',4),('DG',4),('DC',8),('DD',4),('MDF',4),
                            ('MC',8),('AG',4),('BU',4),('AD',4)) as t(p, n)
    loop
      if (select count(*) from emovie_xi_entites where poste = v_poste) < v_nb then
        raise exception 'Pool XI insuffisant au poste % (seed duel-seeds à appliquer ?)',
          v_poste;
      end if;
    end loop;
    v_etat := jsonb_build_object(
      'phase', 'configuration', 'tour', 1, 'tours_total', 11,
      'xi', jsonb_build_object(
        'cartes', '[]'::jsonb, 'choix', '{}'::jsonb,
        'compositions', jsonb_build_object(u1, '[]'::jsonb, u2, '[]'::jsonb),
        'vus', '[]'::jsonb, 'revelation', null::jsonb,
        'prets', jsonb_build_object(u1, false, u2, false)),
      'zero', null::jsonb, 'verdict', null::jsonb, 'abandon', null::jsonb);
    v_etat := emovie_duel_preparer_xi(v_joueurs, v_etat);
  else
    if (select count(*) from emovie_zero_questions
         where univers = v_config->>'univers')
       < (v_config->>'tours')::int then
      raise exception 'Questions Zéro insuffisantes pour cet univers (seed duel-seeds à appliquer ?)';
    end if;
    v_etat := jsonb_build_object(
      'phase', 'reponse', 'tour', 1,
      'tours_total', (v_config->>'tours')::int,
      'xi', null::jsonb,
      'zero', jsonb_build_object(
        'questions', (select coalesce(jsonb_agg(id), '[]'::jsonb) from (
                        select id from emovie_zero_questions
                         where univers = v_config->>'univers'
                         order by random()
                         limit (v_config->>'tours')::int) s),
        'reponses', '{}'::jsonb,
        'scores_ecarts', jsonb_build_object(u1, 0, u2, 0),
        'points', jsonb_build_object(u1, 0, u2, 0),
        'revelation', null::jsonb,
        'prets', jsonb_build_object(u1, false, u2, false)),
      'verdict', null::jsonb, 'abandon', null::jsonb);
  end if;

  delete from emovie_duel_actions where room_id = p_room;
  update emovie_duel_parties
     set config = v_config, phase = v_etat->>'phase', etat = v_etat,
         joueurs = v_joueurs, manche = manche + 1,
         version = version + 1, updated_at = now()
   where room_id = p_room;
  perform emovie_duel_presence(p_room);
  perform qiduel_system_msg(p_room,
    'Duel online démarré (' || (v_config->>'jeu') || ', '
    || (v_config->>'univers') || ', '
    || (v_config->>'tours') || ' tours)');
  perform qiduel_touch(p_room);
  return emovie_duel_etat_json(p_room);
end $$;

-- État filtré pour un membre du salon (intrus refusé). Déclenche
-- l'auto-abandon si un participant a quitté le salon en cours de partie.
-- C'est aussi la reconnexion : même état, secrets préservés.
create or replace function public.emovie_duel_etat(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not qiduel_is_member(p_room) then
    raise exception 'Salon introuvable';
  end if;
  perform emovie_duel_presence(p_room);
  perform emovie_duel_verifier_depart(p_room);
  return emovie_duel_etat_json(p_room);
end $$;

-- Action de jeu idempotente (action_id). Types : choix, reponse, continuer,
-- abandonner, forcer (hôte seulement, à la place de l'autre joueur si
-- celui-ci est absent/parti ou silencieux depuis plus de 60 s ; un joueur
-- parti déclenche d'abord l'auto-abandon, voir verifier_depart).
-- Forcer sans sous-action joue le défaut serveur : choix aléatoire,
-- réponse 0 ou continuer selon la phase.
create or replace function public.emovie_duel_agir(
  p_room uuid, p_action jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r qiduel_rooms; g emovie_duel_parties;
  v_action_id text; v_type text; v_acteur text; v_sous jsonb;
  v_autre text; v_connection text; v_last_seen timestamptz;
  v_etat jsonb;
begin
  if auth.uid() is null or not qiduel_is_member(p_room) then
    raise exception 'Salon introuvable';
  end if;
  if p_action is null or jsonb_typeof(p_action) <> 'object' then
    raise exception 'Action Duel invalide';
  end if;
  v_action_id := p_action->>'action_id';
  if v_action_id is null or char_length(v_action_id) not between 1 and 128 then
    raise exception 'action_id requis (1 à 128 caractères)';
  end if;
  v_type := p_action->>'type';
  if v_type not in ('choix','reponse','repondre','continuer',
                    'abandonner','forcer') then
    raise exception 'Action Duel inconnue : %', coalesce(v_type, '(vide)');
  end if;
  perform emovie_duel_presence(p_room);
  select * into g from emovie_duel_parties
   where room_id = p_room for update;
  if not found then
    raise exception 'Aucune partie Duel dans ce salon';
  end if;
  if emovie_duel_verifier_depart(p_room) then
    return emovie_duel_etat_json(p_room);
  end if;
  -- Idempotence : même action_id déjà appliquée cette manche = état actuel,
  -- sans rejouer (même si la partie vient de se terminer).
  if exists (select 1 from emovie_duel_actions
              where room_id = p_room and action_id = v_action_id) then
    return emovie_duel_etat_json(p_room);
  end if;
  select * into g from emovie_duel_parties
   where room_id = p_room for update;
  if g.phase not in ('choix','reponse','revelation') then
    raise exception 'Aucune partie Duel en cours';
  end if;

  if v_type = 'forcer' then
    select * into r from qiduel_rooms where id = p_room;
    if r.host_user <> auth.uid() then
      raise exception 'Action réservée à l’hôte';
    end if;
    if not exists (select 1 from jsonb_array_elements(g.joueurs) j
                    where j->>'user_id' = auth.uid()::text) then
      raise exception 'Tu ne participes pas à cette partie Duel';
    end if;
    select j->>'user_id' into v_autre
      from jsonb_array_elements(g.joueurs) j
     where j->>'user_id' <> auth.uid()::text
     limit 1;
    select p.connection, p.last_seen into v_connection, v_last_seen
      from qiduel_room_players p
     where p.room_id = p_room and p.user_id = v_autre::uuid;
    -- Forcer refusé seulement si l'autre est présent ET que la partie a
    -- bougé il y a moins de 60 s. Silence de jeu >= 60 s (updated_at,
    -- suivi aussi côté client) : l'hôte peut forcer même si le téléphone
    -- adverse répond encore aux heartbeats.
    if found and v_connection not in ('absent','parti')
       and v_last_seen >= now() - interval '60 seconds'
       and g.updated_at >= now() - interval '60 seconds' then
      raise exception 'L’autre joueur est encore présent : forcer impossible';
    end if;
    v_sous := p_action->'action';
    if v_sous is null or v_sous = 'null'::jsonb then
      -- Défaut serveur selon ce que l'autre doit encore faire.
      if g.phase = 'choix'
         and not coalesce(g.etat->'xi'->'choix' ? v_autre, false) then
        v_sous := jsonb_build_object('type', 'choix', 'choix',
          (select k from generate_series(0, 3) as k
            where k is distinct from
              (g.etat->'xi'->'choix'->>auth.uid()::text)::int
            order by random() limit 1));
      elsif g.phase = 'reponse'
         and not coalesce(g.etat->'zero'->'reponses' ? v_autre, false) then
        v_sous := jsonb_build_object('type', 'reponse', 'valeur', 0);
      elsif g.phase = 'revelation'
         and not coalesce((case when g.config->>'jeu' = 'xi'
                                then g.etat->'xi'->'prets'->>v_autre
                                else g.etat->'zero'->'prets'->>v_autre end
                           )::boolean, false) then
        v_sous := jsonb_build_object('type', 'continuer');
      else
        raise exception 'Rien à forcer pour l’autre joueur dans cette phase';
      end if;
    elsif jsonb_typeof(v_sous) <> 'object'
       or v_sous->>'type' not in ('choix','reponse','repondre','continuer') then
      raise exception 'Forcer : sous-action choix, reponse ou continuer requise';
    end if;
    v_acteur := v_autre;
    v_etat := emovie_duel_appliquer(g.config, g.joueurs, g.etat,
                v_acteur, v_sous);
  else
    v_acteur := auth.uid()::text;
    v_etat := emovie_duel_appliquer(g.config, g.joueurs, g.etat,
                v_acteur, p_action);
  end if;

  insert into emovie_duel_actions(room_id, action_id, user_id)
  values (p_room, v_action_id, auth.uid());
  update emovie_duel_parties
     set phase = v_etat->>'phase', etat = v_etat,
         version = version + 1, updated_at = now()
   where room_id = p_room;
  perform qiduel_touch(p_room);
  return emovie_duel_etat_json(p_room);
end $$;

-- ---------- Droits : RPC publiques aux connectés, helpers fermés ----------
revoke all on function
  public.emovie_duel_config_valide(jsonb),
  public.emovie_duel_poste(int),
  public.emovie_duel_poste_label(int),
  public.emovie_duel_score_xi(numeric),
  public.emovie_duel_tirer_cartes(int, jsonb),
  public.emovie_duel_entree_xi(text, int, int),
  public.emovie_duel_scores_xi(jsonb, jsonb),
  public.emovie_duel_verdict_xi(jsonb, jsonb),
  public.emovie_duel_verdict_zero(jsonb, jsonb, jsonb),
  public.emovie_duel_preparer_xi(jsonb, jsonb),
  public.emovie_duel_appliquer(jsonb, jsonb, jsonb, text, jsonb),
  public.emovie_duel_etat_json(uuid),
  public.emovie_duel_presence(uuid),
  public.emovie_duel_verifier_depart(uuid)
  from public, anon, authenticated;
revoke all on function
  public.emovie_duel_configurer(uuid, jsonb),
  public.emovie_duel_demarrer(uuid, jsonb),
  public.emovie_duel_etat(uuid),
  public.emovie_duel_agir(uuid, jsonb)
  from public, anon;
grant execute on function
  public.emovie_duel_configurer(uuid, jsonb),
  public.emovie_duel_demarrer(uuid, jsonb),
  public.emovie_duel_etat(uuid),
  public.emovie_duel_agir(uuid, jsonb)
  to authenticated;

-- eMovie : The Game — Compose ton Trio / Compose ton Five ONLINE (serveur).
-- À appliquer APRÈS schema.sql (salons qiduel_rooms / qiduel_room_players,
-- helpers qiduel_is_member / qiduel_touch / qiduel_system_msg), puis appliquer
-- les seeds supabase/compose-entites-parties/partie-01.sql … dans l'ordre.
-- Idempotent : réapplicable sans perte (create if not exists / or replace).
--
-- Autorité serveur : file aléatoire (pool naturel, aucun équilibrage forcé),
-- enchères, choix forcé, budgets, compositions, notes et verdict sont
-- calculés ici. Le téléphone n'envoie que des intentions via les RPC
-- emovie_compose_* (authenticated seulement). Tables : RLS activée, zéro
-- policy, aucun droit direct anon/authenticated.
--
-- Filtrage (emovie_compose_etat) : le mystère du choix forcé n'expose jamais
-- id/label/club/poste/force/indices avant la révélation ; en dévoilement
-- « indices », le premier n'expose ni id, ni label, ni club (indices filtrés
-- de toute mention du label/club). La file complète n'est jamais renvoyée.
--
-- Config : {taille:3|5, univers:'football'|'anime'|'cinema',
--           mode:'encheres'|'choix-force', devoilement:'devoile'|'indices',
--           budget:100..5000}
-- Actions (emovie_compose_agir) : {action_id, type:'prix', prix signé}
--   | {action_id, type:'accepter'} | {action_id, type:'joker'}
--   | {action_id, type:'choix', choix}  (passer est refusé : on ne passe
--   jamais un joueur ; prix négatif = le meneur paie l'accepteur, qui prend joueur + argent ; contre-offre plus négative, ex. -10 -> -20)
--   | {action_id, type:'continuer'} | {action_id, type:'abandonner'}
--   | {action_id, type:'forcer', action:{type:'prix'|'accepter'|'choix'|
--                                        'continuer', ...}}
-- action_id est idempotent par salon et par manche (réinitialisé au
-- démarrage) : renvoyer la même action renvoie l'état sans la rejouer.

-- ---------- Tables ----------
create table if not exists public.emovie_compose_entites (
  univers text not null check (univers in ('football','anime','cinema')),
  id text not null,
  label text not null,
  poste_label text not null,
  club text not null,
  ligne text not null,
  force int not null check (force between 0 and 100),
  indices jsonb not null default '[]'::jsonb
    check (jsonb_typeof(indices) = 'array'),
  primary key (univers, id)
);

create table if not exists public.emovie_compose_parties (
  room_id uuid primary key references public.qiduel_rooms(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  phase text not null default 'configuration'
    check (phase in ('configuration','enchere','vente','choix-force',
                     'revelation','fini','abandon')),
  etat jsonb not null default '{}'::jsonb,     -- état interne, jamais renvoyé brut
  joueurs jsonb not null default '[]'::jsonb,  -- snapshot [{user_id,pseudo,role}]
  manche int not null default 0 check (manche >= 0),
  version int not null default 0 check (version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Idempotence des actions : une action_id ne s'applique qu'une fois par manche.
create table if not exists public.emovie_compose_actions (
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  action_id text not null check (char_length(action_id) between 1 and 128),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, action_id)
);

alter table public.emovie_compose_entites enable row level security;
alter table public.emovie_compose_parties enable row level security;
alter table public.emovie_compose_actions enable row level security;
-- Zéro policy : aucune lecture/écriture directe, RPC security definer seulement.
revoke all on public.emovie_compose_entites, public.emovie_compose_parties,
  public.emovie_compose_actions from public, anon, authenticated;

-- ---------- Helpers internes (fermés aux clients, voir droits en bas) ----------

-- Normalise/valide la config ; champs absents = défauts du jeu local,
-- champs présents invalides = erreur explicite (rien n'est deviné en silence).
create or replace function public.emovie_compose_config_valide(p_config jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_taille int := 5;
  v_univers text := 'football';
  v_mode text := 'encheres';
  v_devoilement text := 'devoile';
  v_budget int := 500;
begin
  if p_config is null or jsonb_typeof(p_config) <> 'object' then
    raise exception 'Config Compose invalide : objet attendu';
  end if;
  if p_config ? 'taille' then
    if p_config->>'taille' in ('3','5') then v_taille := (p_config->>'taille')::int;
    else raise exception 'Config Compose invalide : taille 3 ou 5'; end if;
  end if;
  if p_config ? 'univers' then
    if p_config->>'univers' in ('football','anime','cinema')
      then v_univers := p_config->>'univers';
    else raise exception 'Config Compose invalide : univers football, anime ou cinema'; end if;
  end if;
  if p_config ? 'mode' then
    if p_config->>'mode' in ('encheres','choix-force')
      then v_mode := p_config->>'mode';
    else raise exception 'Config Compose invalide : mode encheres ou choix-force'; end if;
  end if;
  if p_config ? 'devoilement' then
    if p_config->>'devoilement' in ('devoile','indices')
      then v_devoilement := p_config->>'devoilement';
    else raise exception 'Config Compose invalide : devoilement devoile ou indices'; end if;
  end if;
  if p_config ? 'budget' then
    if p_config->>'budget' ~ '^[0-9]+$'
       and (p_config->>'budget')::int between 100 and 5000
      then v_budget := (p_config->>'budget')::int;
    else raise exception 'Config Compose invalide : budget entier entre 100 et 5000'; end if;
  end if;
  return jsonb_build_object('taille', v_taille, 'univers', v_univers,
    'mode', v_mode, 'devoilement', v_devoilement, 'budget', v_budget);
end $$;

-- Aucune mise préétablie (enchère libre dès 0, négative autorisée).
-- Fonction conservée pour compatibilité des anciens états.
create or replace function public.emovie_compose_depart(p_budget int)
returns int language sql immutable as $$
  select 0
$$;

-- Entité entièrement dévoilée (enchères, compositions, révélation).
create or replace function public.emovie_compose_entite_publique(
  p_univers text, p_id text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', e.id, 'label', e.label,
           'poste_label', e.poste_label, 'club', e.club, 'ligne', e.ligne,
           'force', e.force, 'indices', e.indices)
    from emovie_compose_entites e
   where e.univers = p_univers and e.id = p_id
$$;

-- Premier en dévoilement « indices » : ni id, ni label, ni club.
-- Les indices mentionnant le label ou le club sont retirés (ex. anime :
-- l'œuvre = club ; cinéma : le poste = club). Le poste n'est montré que
-- s'il ne contient ni le label ni le club (cinéma : il les contient).
create or replace function public.emovie_compose_entite_indices(
  p_univers text, p_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare e emovie_compose_entites; v_indices jsonb;
begin
  select * into e from emovie_compose_entites
   where univers = p_univers and id = p_id;
  if not found then return null; end if;
  select coalesce(jsonb_agg(i order by ord), '[]'::jsonb) into v_indices
    from jsonb_array_elements_text(e.indices) with ordinality as t(i, ord)
   where i <> e.label and i <> e.club
     and position(e.label in i) = 0 and position(e.club in i) = 0;
  return jsonb_build_object('indices_seulement', true, 'indices', v_indices)
    || case when position(e.label in e.poste_label) = 0
              and position(e.club in e.poste_label) = 0
            then jsonb_build_object('poste_label', e.poste_label)
            else '{}'::jsonb end;
end $$;

-- Notes serveur d'une composition, même grille que le jeu local
-- (cohérence / niveau brut / troisième note selon le mode, total /30).
create or replace function public.emovie_compose_noter(
  p_config jsonb, p_ids jsonb, p_depense int)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_taille int := (p_config->>'taille')::int;
  v_univers text := p_config->>'univers';
  v_budget int := (p_config->>'budget')::int;
  v_nb int; v_lignes int; v_clubs int; v_force int; v_socle boolean;
  v_coherence int; v_niveau int; v_troisieme int;
begin
  select count(*), count(distinct e.ligne), count(distinct e.club),
         coalesce(sum(e.force), 0),
         coalesce(bool_or(case
           when v_univers = 'football' and v_taille = 5 then e.ligne = 'Défense'
           when v_univers = 'football' then e.ligne in ('Défense','Milieu','Gardiens')
           when v_univers = 'anime' then e.ligne <> 'principal'
           else e.ligne in ('spécialiste','pilote','négociateur') end), false)
    into v_nb, v_lignes, v_clubs, v_force, v_socle
    from emovie_compose_entites e
   where e.univers = v_univers
     and e.id in (select jsonb_array_elements_text(p_ids));
  if v_nb <> v_taille then
    raise exception 'Composition incomplète ou entités Compose manquantes (seed à appliquer ?)';
  end if;
  v_coherence := least(10, greatest(0, round(
    v_lignes::numeric / least(v_taille, 4) * 6
    + case when v_socle then 2 else 0 end
    + case when v_lignes >= 3 then 1 else 0 end
    + case when v_lignes >= 2 then 1 else 0 end)::int));
  v_niveau := least(10, greatest(0,
    round(v_force::numeric / v_taille / 10)::int));
  if p_config->>'mode' = 'encheres' then
    v_troisieme := case when p_depense <= v_budget
      then least(10, greatest(0, round(6 + 4 * p_depense::numeric / v_budget)::int))
      else 0 end;
  else
    v_troisieme := least(10, greatest(0,
      round(v_clubs::numeric / v_taille * 10)::int));
  end if;
  return jsonb_build_object('coherence', v_coherence, 'niveau', v_niveau,
    'troisieme', v_troisieme, 'total', v_coherence + v_niveau + v_troisieme,
    'force', v_force, 'depense', p_depense);
end $$;

-- Fin de partie : notes des deux compositions, verdict au niveau brut
-- (somme des forces) d'abord, puis à la note totale, sinon égalité.
create or replace function public.emovie_compose_terminer(
  p_config jsonb, p_joueurs jsonb, p_etat jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  u1 text := p_joueurs->0->>'user_id';
  u2 text := p_joueurs->1->>'user_id';
  n1 jsonb; n2 jsonb; v_gagnant text; v_raison text; v_texte text;
begin
  n1 := emovie_compose_noter(p_config,
          coalesce(p_etat->'compositions'->u1, '[]'::jsonb),
          coalesce((p_etat->'depenses'->>u1)::int, 0));
  n2 := emovie_compose_noter(p_config,
          coalesce(p_etat->'compositions'->u2, '[]'::jsonb),
          coalesce((p_etat->'depenses'->>u2)::int, 0));
  if (n1->>'force')::int <> (n2->>'force')::int then
    v_gagnant := case when (n1->>'force')::int > (n2->>'force')::int then u1 else u2 end;
    v_raison := 'niveau';
  elsif (n1->>'total')::int <> (n2->>'total')::int then
    v_gagnant := case when (n1->>'total')::int > (n2->>'total')::int then u1 else u2 end;
    v_raison := 'total';
  else
    v_gagnant := null; v_raison := 'egalite';
  end if;
  v_texte := case
    when v_gagnant is null
      then 'Égalité parfaite : même niveau brut, même note totale. Revanche obligatoire.'
    when v_raison = 'niveau'
      then (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
             where j->>'user_id' = v_gagnant)
           || ' gagne au niveau brut (valeurs de jeu eMovie).'
    else (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
           where j->>'user_id' = v_gagnant)
         || ' gagne à la note totale après égalité de niveau brut.' end;
  return p_etat || jsonb_build_object(
    'phase', 'fini', 'enchere', null::jsonb, 'paire', null::jsonb,
    'notes', jsonb_build_object(u1, n1, u2, n2),
    'verdict', jsonb_build_object('gagnant', v_gagnant,
                 'raison', v_raison, 'texte', v_texte));
end $$;

-- Prépare la cible suivante depuis la file aléatoire serveur (pool naturel).
-- Le désigné alterne à chaque cible/paire ; si sa composition est pleine,
-- l'autre répond. File épuisée avant la fin (passes répétées) : on remélange
-- les entités non prises — jamais de doublon dans les compositions.
create or replace function public.emovie_compose_preparer(
  p_config jsonb, p_joueurs jsonb, p_etat jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_taille int := (p_config->>'taille')::int;
  v_mode text := p_config->>'mode';
  u1 text := p_joueurs->0->>'user_id';
  u2 text := p_joueurs->1->>'user_id';
  v_file jsonb := coalesce(p_etat->'file', '[]'::jsonb);
  v_idx int := coalesce((p_etat->>'cible_index')::int, 0);
  v_designe text;
  v_pris text[];
begin
  if jsonb_array_length(coalesce(p_etat->'compositions'->u1, '[]'::jsonb)) >= v_taille
     and jsonb_array_length(coalesce(p_etat->'compositions'->u2, '[]'::jsonb)) >= v_taille then
    return emovie_compose_terminer(p_config, p_joueurs, p_etat);
  end if;
  select coalesce(array_agg(x), '{}'::text[]) into v_pris from (
    select jsonb_array_elements_text(coalesce(p_etat->'compositions'->u1, '[]'::jsonb)) as x
    union all
    select jsonb_array_elements_text(coalesce(p_etat->'compositions'->u2, '[]'::jsonb))
  ) s;
  -- Avancer jusqu'à une cible libre (paire libre en choix forcé).
  loop
    exit when v_idx < jsonb_array_length(v_file)
      and not ((v_file->>v_idx) = any (v_pris))
      and (v_mode <> 'choix-force'
           or (v_idx + 1 < jsonb_array_length(v_file)
               and not ((v_file->>(v_idx + 1)) = any (v_pris))));
    if v_idx >= jsonb_array_length(v_file) then
      select coalesce(jsonb_agg(e.id order by random()), '[]'::jsonb) into v_file
        from emovie_compose_entites e
       where e.univers = p_config->>'univers' and not (e.id = any (v_pris));
      v_idx := 0;
      if jsonb_array_length(v_file) < (case when v_mode = 'choix-force' then 2 else 1 end) then
        raise exception 'Pool Compose insuffisant pour cet univers (seed compose-entites-parties à appliquer ?)';
      end if;
    else
      v_idx := v_idx + 1;
    end if;
  end loop;
  v_designe := case when coalesce((p_etat->>'designation')::int, 0) % 2 = 0
                    then u1 else u2 end;
  if jsonb_array_length(coalesce(p_etat->'compositions'->v_designe, '[]'::jsonb)) >= v_taille then
    v_designe := case when v_designe = u1 then u2 else u1 end;
  end if;
  if v_mode = 'choix-force' then
    return p_etat || jsonb_build_object(
      'phase', 'choix-force', 'file', v_file, 'cible_index', v_idx,
      'enchere', null::jsonb, 'vente', null::jsonb, 'revelation', null::jsonb,
      'paire', jsonb_build_object('premier', v_file->>v_idx,
                 'mystere', v_file->>(v_idx + 1), 'designe', v_designe));
  end if;
  return p_etat || jsonb_build_object(
    'phase', 'enchere', 'file', v_file, 'cible_index', v_idx,
    'paire', null::jsonb, 'vente', null::jsonb, 'revelation', null::jsonb,
    'enchere', jsonb_build_object('id', v_file->>v_idx, 'prix', null::int,
                 'meneur', null::text, 'repondant', v_designe,
                 'proposeur', v_designe, 'depart', 0));
end $$;

-- Attribue une entité à un joueur (prix payé serveur, aucun doublon).
create or replace function public.emovie_compose_attribuer(
  p_joueurs jsonb, p_etat jsonb, p_user text, p_id text, p_prix int)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  u1 text := p_joueurs->0->>'user_id';
  u2 text := p_joueurs->1->>'user_id';
  v_etat jsonb := p_etat;
begin
  if coalesce(p_etat->'compositions'->u1, '[]'::jsonb) @> to_jsonb(p_id)
     or coalesce(p_etat->'compositions'->u2, '[]'::jsonb) @> to_jsonb(p_id) then
    raise exception 'Entité déjà prise dans cette partie';
  end if;
  v_etat := jsonb_set(v_etat, array['compositions', p_user],
    coalesce(v_etat->'compositions'->p_user, '[]'::jsonb)
      || jsonb_build_array(p_id));
  v_etat := jsonb_set(v_etat, array['depenses', p_user],
    to_jsonb(coalesce((v_etat->'depenses'->>p_user)::int, 0) + p_prix));
  v_etat := jsonb_set(v_etat, array['prix', p_id],
    jsonb_build_object('user_id', p_user, 'prix', p_prix));
  return v_etat;
end $$;

-- Applique une action de jeu pour p_acteur (déjà authentifié/autorisé par
-- l'appelant : joueur lui-même, ou autre joueur via « forcer » de l'hôte).
-- Lève une exception explicite si l'action est illégale ; rien n'est écrit.
create or replace function public.emovie_compose_appliquer(
  p_config jsonb, p_joueurs jsonb, p_etat jsonb, p_acteur text, p_action jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_taille int := (p_config->>'taille')::int;
  v_budget int := (p_config->>'budget')::int;
  v_depart int := emovie_compose_depart(v_budget);
  u1 text := p_joueurs->0->>'user_id';
  u2 text := p_joueurs->1->>'user_id';
  v_autre text := case when p_acteur = u1 then u2 else u1 end;
  v_type text := p_action->>'type';
  v_phase text := p_etat->>'phase';
  v_enchere jsonb := p_etat->'enchere';
  v_paire jsonb := p_etat->'paire';
  v_etat jsonb := p_etat;
  v_prix int; v_minimum int; v_max int; v_places int; v_choix text; v_preneur text;
  v_jokers int;
begin
  if p_acteur not in (u1, u2) then
    raise exception 'Tu ne participes pas à cette partie Compose';
  end if;

  if v_type = 'prix' then
    if v_phase <> 'enchere' or v_enchere is null or v_enchere = 'null'::jsonb then
      raise exception 'Aucune enchère en cours';
    end if;
    if v_enchere->>'repondant' <> p_acteur then
      raise exception 'Ce n’est pas à toi de répondre';
    end if;
    if coalesce(p_action->>'prix', '') !~ '^-?[0-9]+$' then
      raise exception 'Prix invalide : nombre entier de M€, négatif autorisé';
    end if;
    v_prix := (p_action->>'prix')::int;
    v_places := v_taille - jsonb_array_length(
      coalesce(v_etat->'compositions'->p_acteur, '[]'::jsonb));
    if v_prix >= 0 and v_places <= 0 then
      raise exception 'Composition déjà complète : offre un prix négatif, accepte ou joue ton joker';
    end if;
    if v_enchere->>'prix' is not null and (v_enchere->>'prix')::int < 0
       and v_prix >= (v_enchere->>'prix')::int then
      raise exception 'Contre-offre négative : % M€ ou moins (ex. -10 -> -20)',
        (v_enchere->>'prix')::int - 1;
    end if;
    if v_enchere->>'prix' is not null and (v_enchere->>'prix')::int >= 0
       and v_prix <= (v_enchere->>'prix')::int then
      raise exception 'Surenchère minimum : % M€', (v_enchere->>'prix')::int + 1;
    end if;
    -- Négatif = JE paie l'adversaire pour qu'il prenne : borné par MON
    -- budget restant, comme le positif. Aucune réserve imposée.
    v_minimum := -(v_budget - coalesce((v_etat->'depenses'->>p_acteur)::int, 0));
    if v_prix < v_minimum then
      raise exception 'Compensation maximum : % M€ (ton budget restant)', -v_minimum;
    end if;
    v_max := v_budget - coalesce((v_etat->'depenses'->>p_acteur)::int, 0);
    if v_prix > v_max then
      raise exception 'Budget restant : maximum % M€ sur ce nom', v_max;
    end if;
    v_enchere := v_enchere || jsonb_build_object('prix', v_prix,
      'meneur', p_acteur, 'repondant', v_autre);
    return v_etat || jsonb_build_object('enchere', v_enchere);

  elsif v_type = 'accepter' then
    if v_phase <> 'enchere' or v_enchere is null or v_enchere = 'null'::jsonb then
      raise exception 'Aucune enchère en cours';
    end if;
    if v_enchere->>'repondant' <> p_acteur then
      raise exception 'Ce n’est pas à toi de répondre';
    end if;
    if v_enchere->>'prix' is null then
      raise exception 'On ne passe pas un joueur : propose un prix (0, positif ou négatif) ou joue ton joker';
    end if;
    v_prix := (v_enchere->>'prix')::int;
    -- Positif : meneur prend et paie. Négatif : l'ACCEPTEUR prend
    -- le joueur + l'argent, le meneur paie la compensation.
    v_preneur := case when v_prix < 0 then p_acteur
                      else v_enchere->>'meneur' end;
    if jsonb_array_length(coalesce(v_etat->'compositions'->v_preneur,
                                   '[]'::jsonb)) >= v_taille then
      raise exception 'Composition déjà complète : contre-offre négative ou joue ton joker';
    end if;
    v_etat := emovie_compose_attribuer(p_joueurs, v_etat,
      v_preneur, v_enchere->>'id', v_prix);
    if v_prix < 0 then
      v_etat := jsonb_set(v_etat, array['depenses', v_enchere->>'meneur'],
        to_jsonb(coalesce((v_etat->'depenses'->>(v_enchere->>'meneur'))::int, 0) - v_prix));
    end if;
    return v_etat || jsonb_build_object('phase', 'vente',
      'enchere', null::jsonb,
      'vente', jsonb_build_object('id', v_enchere->>'id',
        'gagnant', v_preneur, 'prix', v_prix,
        'accepteur', p_acteur));

  elsif v_type = 'joker' then
    if v_phase <> 'enchere' or v_enchere is null or v_enchere = 'null'::jsonb then
      raise exception 'Aucune enchère en cours';
    end if;
    if v_enchere->>'repondant' <> p_acteur then
      raise exception 'Ce n’est pas à toi de répondre';
    end if;
    v_jokers := coalesce((v_etat->'jokers'->>p_acteur)::int, 1);
    if v_jokers <= 0 then raise exception 'Joker déjà utilisé'; end if;
    v_etat := jsonb_set(v_etat, array['jokers', p_acteur],
      to_jsonb(v_jokers - 1));
    return v_etat || jsonb_build_object('phase', 'vente',
      'enchere', null::jsonb,
      'vente', jsonb_build_object('id', v_enchere->>'id',
        'gagnant', null::text, 'prix', null::int, 'joker_par', p_acteur));

  elsif v_type = 'passer' then
    raise exception 'On ne passe pas un joueur : surenchéris, accepte l’offre ou joue ton joker';

  elsif v_type = 'choix' then
    if v_phase <> 'choix-force' or v_paire is null or v_paire = 'null'::jsonb then
      raise exception 'Aucun choix forcé en cours';
    end if;
    if v_paire->>'designe' <> p_acteur then
      raise exception 'Ce n’est pas à toi de choisir';
    end if;
    v_choix := p_action->>'choix';
    if v_choix not in ('premier','mystere') then
      raise exception 'Choisis le premier ou le mystère';
    end if;
    v_etat := emovie_compose_attribuer(p_joueurs, v_etat, p_acteur,
      case when v_choix = 'premier' then v_paire->>'premier'
           else v_paire->>'mystere' end, 0);
    v_etat := emovie_compose_attribuer(p_joueurs, v_etat, v_autre,
      case when v_choix = 'premier' then v_paire->>'mystere'
           else v_paire->>'premier' end, 0);
    return v_etat || jsonb_build_object('phase', 'revelation',
      'paire', null::jsonb,
      'revelation', jsonb_build_object('premier', v_paire->>'premier',
        'mystere', v_paire->>'mystere', 'designe', p_acteur,
        'choix', v_choix));

  elsif v_type = 'continuer' then
    if v_phase = 'vente' then
      v_etat := v_etat || jsonb_build_object('vente', null::jsonb,
        'cible_index', coalesce((v_etat->>'cible_index')::int, 0) + 1,
        'designation', coalesce((v_etat->>'designation')::int, 0) + 1);
      return emovie_compose_preparer(p_config, p_joueurs, v_etat);
    elsif v_phase = 'revelation' then
      v_etat := v_etat || jsonb_build_object('revelation', null::jsonb,
        'cible_index', coalesce((v_etat->>'cible_index')::int, 0) + 2,
        'designation', coalesce((v_etat->>'designation')::int, 0) + 1);
      return emovie_compose_preparer(p_config, p_joueurs, v_etat);
    end if;
    raise exception 'Rien à continuer dans cette phase';

  elsif v_type = 'abandonner' then
    if v_phase not in ('enchere','vente','choix-force','revelation') then
      raise exception 'Aucune partie Compose en cours à abandonner';
    end if;
    return v_etat || jsonb_build_object('phase', 'abandon',
      'enchere', null::jsonb, 'paire', null::jsonb,
      'abandon', jsonb_build_object('par', p_acteur, 'gagnant', v_autre),
      'verdict', jsonb_build_object('gagnant', v_autre, 'raison', 'abandon',
        'texte', (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
                   where j->>'user_id' = v_autre)
                 || ' gagne par abandon de l’adversaire.'));
  end if;
  raise exception 'Action Compose inconnue : %', coalesce(v_type, '(vide)');
end $$;

-- État filtré renvoyé aux membres du salon. Ne contient jamais la file,
-- ni le mystère avant révélation, ni le premier en mode indices au-delà
-- des indices filtrés. Les compositions déjà gagnées sont publiques.
create or replace function public.emovie_compose_etat_json(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  r qiduel_rooms;
  g emovie_compose_parties;
  v_config jsonb; v_joueurs jsonb; v_liste jsonb := '[]'::jsonb;
  j jsonb; v_uid text; v_comp jsonb; v_depense int; v_places int;
  v_enchere jsonb; v_vente jsonb; v_paire jsonb; v_revelation jsonb;
begin
  select * into r from qiduel_rooms where id = p_room;
  if not found then raise exception 'Salon introuvable'; end if;
  select * into g from emovie_compose_parties where room_id = p_room;
  if not found then g.config := '{}'::jsonb; g.joueurs := '[]'::jsonb; end if;
  if g.joueurs = '[]'::jsonb then
    -- Avant démarrage : présents du salon, hôte d'abord, compositions vides.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', p.user_id, 'pseudo', p.pseudo, 'role', p.role,
             'pret', p.ready, 'connexion', p.connection,
             'composition', '[]'::jsonb, 'depense', 0,
             'budget_restant', null::int, 'places_restantes', null::int,
             'prix_min', null::int, 'prix_max', null::int,
             'jokers_restants', 1)
             order by (p.user_id = r.host_user) desc, p.joined_at), '[]'::jsonb)
      into v_liste
      from qiduel_room_players p
     where p.room_id = p_room and p.connection <> 'parti';
    return jsonb_build_object('room_id', p_room, 'phase', 'configuration',
      'config', case when g.config ? 'taille' then g.config
                     else null::jsonb end,
      'manche', coalesce(g.manche, 0), 'version', coalesce(g.version, 0),
      'moi', auth.uid(), 'hote', r.host_user, 'joueurs', v_liste,
      'enchere', null::jsonb, 'vente', null::jsonb, 'paire', null::jsonb,
      'revelation', null::jsonb, 'notes', null::jsonb,
      'verdict', null::jsonb, 'abandon', null::jsonb);
  end if;

  v_config := g.config;
  for j in select value from jsonb_array_elements(g.joueurs) loop
    v_uid := j->>'user_id';
    select coalesce(jsonb_agg(
             emovie_compose_entite_publique(v_config->>'univers', x.id)
             || jsonb_build_object('prix',
                  coalesce((g.etat->'prix'->x.id->>'prix')::int, 0))
             order by x.ord), '[]'::jsonb)
      into v_comp
      from jsonb_array_elements_text(
             coalesce(g.etat->'compositions'->v_uid, '[]'::jsonb))
           with ordinality as x(id, ord);
    v_depense := coalesce((g.etat->'depenses'->>v_uid)::int, 0);
    v_places := (v_config->>'taille')::int - jsonb_array_length(
      coalesce(g.etat->'compositions'->v_uid, '[]'::jsonb));
    v_liste := v_liste || jsonb_build_array(jsonb_build_object(
      'user_id', v_uid, 'pseudo', j->>'pseudo', 'role', j->>'role',
      'pret', coalesce((select p.ready from qiduel_room_players p
                          where p.room_id = p_room
                            and p.user_id = v_uid::uuid), false),
      'connexion', coalesce((select p.connection from qiduel_room_players p
                               where p.room_id = p_room
                                 and p.user_id = v_uid::uuid), 'parti'),
      'composition', v_comp, 'depense', v_depense,
      'budget_restant', (v_config->>'budget')::int - v_depense,
      'places_restantes', v_places,
      'prix_min', case when v_config->>'mode' = 'encheres'
        then -((v_config->>'budget')::int - v_depense)
        else null::int end,
      'prix_max', case when v_config->>'mode' = 'encheres'
        then (v_config->>'budget')::int - v_depense
        else null::int end,
      'jokers_restants', coalesce((g.etat->'jokers'->>v_uid)::int, 1)));
  end loop;

  if g.etat->'enchere' is not null and g.etat->'enchere' <> 'null'::jsonb then
    v_enchere := jsonb_build_object(
      'entite', emovie_compose_entite_publique(
                  v_config->>'univers', g.etat->'enchere'->>'id'),
      'prix', (g.etat->'enchere'->>'prix')::int,
      'meneur', g.etat->'enchere'->>'meneur',
      'repondant', g.etat->'enchere'->>'repondant',
      'proposeur', g.etat->'enchere'->>'proposeur',
      'depart', 0,
      'minimum', case when g.etat->'enchere'->>'prix' is null then null::int
                      when (g.etat->'enchere'->>'prix')::int < 0
                        then (g.etat->'enchere'->>'prix')::int - 1
                      else (g.etat->'enchere'->>'prix')::int + 1 end);
  end if;
  if g.etat->'vente' is not null and g.etat->'vente' <> 'null'::jsonb then
    v_vente := jsonb_build_object(
      'entite', emovie_compose_entite_publique(
                  v_config->>'univers', g.etat->'vente'->>'id'),
      'gagnant', g.etat->'vente'->>'gagnant',
      'prix', (g.etat->'vente'->>'prix')::int,
      'accepteur', g.etat->'vente'->>'accepteur',
      'joker_par', g.etat->'vente'->>'joker_par');
  end if;
  if g.etat->'paire' is not null and g.etat->'paire' <> 'null'::jsonb then
    v_paire := jsonb_build_object(
      'designe', g.etat->'paire'->>'designe',
      'devoilement', v_config->>'devoilement',
      'premier', case when v_config->>'devoilement' = 'indices'
        then emovie_compose_entite_indices(
               v_config->>'univers', g.etat->'paire'->>'premier')
        else emovie_compose_entite_publique(
               v_config->>'univers', g.etat->'paire'->>'premier') end,
      -- Mystère : rien, ni id, ni label, ni club, ni indices, avant révélation.
      'mystere', jsonb_build_object('mystere', true));
  end if;
  if g.etat->'revelation' is not null and g.etat->'revelation' <> 'null'::jsonb then
    v_revelation := jsonb_build_object(
      'premier', emovie_compose_entite_publique(
                   v_config->>'univers', g.etat->'revelation'->>'premier'),
      'mystere', emovie_compose_entite_publique(
                   v_config->>'univers', g.etat->'revelation'->>'mystere'),
      'designe', g.etat->'revelation'->>'designe',
      'choix', g.etat->'revelation'->>'choix');
  end if;

  return jsonb_build_object('room_id', p_room, 'phase', g.phase,
    'config', v_config, 'manche', g.manche, 'version', g.version,
    'moi', auth.uid(), 'hote', r.host_user, 'joueurs', v_liste,
    'enchere', v_enchere, 'vente', v_vente, 'paire', v_paire,
    'revelation', v_revelation,
    'notes', case when g.phase = 'fini' then g.etat->'notes'
                  else null::jsonb end,
    'verdict', case when g.phase in ('fini','abandon') then g.etat->'verdict'
                    else null::jsonb end,
    'abandon', case when g.phase = 'abandon' then g.etat->'abandon'
                    else null::jsonb end);
end $$;

-- Présence de l'appelant : consulter/agir prouve qu'il est là (sert au
-- seuil « forcer » de 60 s). Ne ressuscite jamais un joueur parti.
create or replace function public.emovie_compose_presence(p_room uuid)
returns void language sql security definer set search_path = public as $$
  update qiduel_room_players
     set last_seen = now(), connection = 'connecte'
   where room_id = p_room and user_id = auth.uid() and connection <> 'parti'
$$;

-- Auto-abandon : si un participant a quitté le salon en cours de partie,
-- l'autre gagne. Appelé (ligne partie verrouillée) par etat/agir.
-- Renvoie true si la transition vient d'avoir lieu.
create or replace function public.emovie_compose_verifier_depart(p_room uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  g emovie_compose_parties;
  v_parti text; v_gagnant text; v_etat jsonb;
begin
  select * into g from emovie_compose_parties
   where room_id = p_room for update;
  if not found or g.phase not in ('enchere','vente','choix-force','revelation') then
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
    'enchere', null::jsonb, 'paire', null::jsonb,
    'abandon', jsonb_build_object('par', v_parti, 'gagnant', v_gagnant),
    'verdict', jsonb_build_object('gagnant', v_gagnant,
      'raison', 'abandon',
      'texte', case when v_gagnant is null
        then 'Partie abandonnée : les deux joueurs ont quitté le salon.'
        else (select j->>'pseudo' from jsonb_array_elements(g.joueurs) j
               where j->>'user_id' = v_gagnant)
             || ' gagne : l’adversaire a quitté le salon.' end));
  update emovie_compose_parties
     set phase = 'abandon', etat = v_etat, version = version + 1,
         updated_at = now()
   where room_id = p_room;
  perform qiduel_system_msg(p_room, 'Compose online : abandon, partie terminée');
  perform qiduel_touch(p_room);
  return true;
end $$;

-- ---------- RPC publiques (authenticated seulement) ----------

-- L'hôte configure la prochaine partie, avant le démarrage (ou après une
-- partie terminée, pour préparer la revanche). Refusé en cours de partie.
create or replace function public.emovie_compose_configurer(
  p_room uuid, p_config jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_compose_parties; v_config jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then
    raise exception 'Action réservée à l’hôte';
  end if;
  if r.game_id <> 'soiree' then
    raise exception 'Ce salon n’est pas un salon Compose.';
  end if;
  if r.status not in ('lobby','en_cours','en-cours') then
    raise exception 'Salon fermé';
  end if;
  v_config := emovie_compose_config_valide(p_config);
  insert into emovie_compose_parties(room_id) values (p_room)
    on conflict (room_id) do nothing;
  select * into g from emovie_compose_parties
   where room_id = p_room for update;
  if g.phase in ('enchere','vente','choix-force','revelation') then
    raise exception 'Partie Compose déjà en cours : configuration impossible';
  end if;
  delete from emovie_compose_actions where room_id = p_room;
  update emovie_compose_parties
     set config = v_config, phase = 'configuration',
         etat = '{}'::jsonb, joueurs = '[]'::jsonb,
         version = version + 1, updated_at = now()
   where room_id = p_room;
  perform emovie_compose_presence(p_room);
  perform qiduel_touch(p_room);
  return emovie_compose_etat_json(p_room);
end $$;

-- L'hôte démarre : exactement 2 joueurs présents, invité prêt, file
-- aléatoire serveur sur tout le pool de l'univers (pool naturel).
-- p_config null = réutiliser la config posée par emovie_compose_configurer
-- (ou celle de la manche précédente pour une revanche).
create or replace function public.emovie_compose_demarrer(
  p_room uuid, p_config jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r qiduel_rooms; g emovie_compose_parties;
  v_config jsonb; v_joueurs jsonb; v_presents int; v_invite_pret boolean;
  v_pool int; v_etat jsonb; u1 text; u2 text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then
    raise exception 'Action réservée à l’hôte';
  end if;
  if r.game_id <> 'soiree' then
    raise exception 'Ce salon n’est pas un salon Compose.';
  end if;
  if r.status not in ('lobby','en_cours','en-cours') then
    raise exception 'Salon fermé';
  end if;
  insert into emovie_compose_parties(room_id) values (p_room)
    on conflict (room_id) do nothing;
  select * into g from emovie_compose_parties
   where room_id = p_room for update;
  if g.phase in ('enchere','vente','choix-force','revelation') then
    raise exception 'Partie Compose déjà en cours';
  end if;
  if p_config is not null then
    v_config := emovie_compose_config_valide(p_config);
  elsif g.config ? 'taille' then
    v_config := g.config;
  else
    raise exception 'Configure d’abord la partie Compose';
  end if;
  select count(*),
         coalesce(bool_and(p.ready) filter (where p.user_id <> r.host_user), false)
    into v_presents, v_invite_pret
    from qiduel_room_players p
   where p.room_id = p_room and p.connection <> 'parti';
  if v_presents <> 2 then
    raise exception 'Compose online se joue à exactement 2 joueurs présents (actuellement %)',
      v_presents;
  end if;
  if not v_invite_pret then
    raise exception 'L’invité doit être prêt avant le démarrage';
  end if;
  select count(*) into v_pool from emovie_compose_entites
   where univers = v_config->>'univers';
  if v_pool < 2 * (v_config->>'taille')::int then
    raise exception 'Pool Compose insuffisant pour cet univers (seed compose-entites-parties à appliquer ?)';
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
  v_etat := jsonb_build_object(
    'phase', 'configuration',
    'file', (select coalesce(jsonb_agg(e.id order by random()), '[]'::jsonb)
               from emovie_compose_entites e
              where e.univers = v_config->>'univers'),
    'cible_index', 0, 'designation', 0,
    'compositions', jsonb_build_object(u1, '[]'::jsonb, u2, '[]'::jsonb),
    'depenses', jsonb_build_object(u1, 0, u2, 0),
    'jokers', jsonb_build_object(u1, 1, u2, 1),
    'prix', '{}'::jsonb,
    'enchere', null::jsonb, 'vente', null::jsonb,
    'paire', null::jsonb, 'revelation', null::jsonb,
    'notes', null::jsonb, 'verdict', null::jsonb, 'abandon', null::jsonb);
  v_etat := emovie_compose_preparer(v_config, v_joueurs, v_etat);
  delete from emovie_compose_actions where room_id = p_room;
  update emovie_compose_parties
     set config = v_config, phase = v_etat->>'phase', etat = v_etat,
         joueurs = v_joueurs, manche = manche + 1,
         version = version + 1, updated_at = now()
   where room_id = p_room;
  perform emovie_compose_presence(p_room);
  perform qiduel_system_msg(p_room,
    'Compose online démarré (' || (v_config->>'univers') || ', '
    || (v_config->>'mode') || ', taille ' || (v_config->>'taille') || ')');
  perform qiduel_touch(p_room);
  return emovie_compose_etat_json(p_room);
end $$;

-- État filtré pour un membre du salon (intrus refusé). Déclenche
-- l'auto-abandon si un participant a quitté le salon en cours de partie.
create or replace function public.emovie_compose_etat(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not qiduel_is_member(p_room) then
    raise exception 'Salon introuvable';
  end if;
  perform emovie_compose_presence(p_room);
  perform emovie_compose_verifier_depart(p_room);
  return emovie_compose_etat_json(p_room);
end $$;

-- Action de jeu idempotente (action_id). Types : prix, accepter, joker, choix,
-- continuer, abandonner, forcer (hôte seulement, à la place de l'autre
-- joueur si celui-ci est absent/parti ou silencieux depuis plus de 60 s ;
-- un joueur parti déclenche d'abord l'auto-abandon, voir verifier_depart).
create or replace function public.emovie_compose_agir(
  p_room uuid, p_action jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r qiduel_rooms; g emovie_compose_parties;
  v_action_id text; v_type text; v_acteur text; v_sous jsonb;
  v_autre text; v_connection text; v_last_seen timestamptz;
  v_etat jsonb;
begin
  if auth.uid() is null or not qiduel_is_member(p_room) then
    raise exception 'Salon introuvable';
  end if;
  if p_action is null or jsonb_typeof(p_action) <> 'object' then
    raise exception 'Action Compose invalide';
  end if;
  v_action_id := p_action->>'action_id';
  if v_action_id is null or char_length(v_action_id) not between 1 and 128 then
    raise exception 'action_id requis (1 à 128 caractères)';
  end if;
  v_type := p_action->>'type';
  if v_type not in ('prix','accepter','joker','passer','choix','continuer','abandonner','forcer') then
    raise exception 'Action Compose inconnue : %', coalesce(v_type, '(vide)');
  end if;
  perform emovie_compose_presence(p_room);
  select * into g from emovie_compose_parties
   where room_id = p_room for update;
  if not found then
    raise exception 'Aucune partie Compose dans ce salon';
  end if;
  if emovie_compose_verifier_depart(p_room) then
    return emovie_compose_etat_json(p_room);
  end if;
  -- Idempotence : même action_id déjà appliquée cette manche = état actuel,
  -- sans rejouer (même si la partie vient de se terminer).
  if exists (select 1 from emovie_compose_actions
              where room_id = p_room and action_id = v_action_id) then
    return emovie_compose_etat_json(p_room);
  end if;
  select * into g from emovie_compose_parties
   where room_id = p_room for update;
  if g.phase not in ('enchere','vente','choix-force','revelation') then
    raise exception 'Aucune partie Compose en cours';
  end if;

  if v_type = 'forcer' then
    select * into r from qiduel_rooms where id = p_room;
    if r.host_user <> auth.uid() then
      raise exception 'Action réservée à l’hôte';
    end if;
    if not exists (select 1 from jsonb_array_elements(g.joueurs) j
                    where j->>'user_id' = auth.uid()::text) then
      raise exception 'Tu ne participes pas à cette partie Compose';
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
    if v_sous is null or jsonb_typeof(v_sous) <> 'object'
       or v_sous->>'type' not in ('prix','accepter','joker','passer','choix','continuer') then
      raise exception 'Forcer : sous-action prix, accepter, choix ou continuer requise';
    end if;
    v_acteur := v_autre;
    v_etat := emovie_compose_appliquer(g.config, g.joueurs, g.etat,
                v_acteur, v_sous);
  else
    v_acteur := auth.uid()::text;
    v_etat := emovie_compose_appliquer(g.config, g.joueurs, g.etat,
                v_acteur, p_action);
  end if;

  insert into emovie_compose_actions(room_id, action_id, user_id)
  values (p_room, v_action_id, auth.uid());
  update emovie_compose_parties
     set phase = v_etat->>'phase', etat = v_etat,
         version = version + 1, updated_at = now()
   where room_id = p_room;
  perform qiduel_touch(p_room);
  return emovie_compose_etat_json(p_room);
end $$;

-- ---------- Droits : RPC publiques aux connectés, helpers fermés ----------
revoke all on function
  public.emovie_compose_config_valide(jsonb),
  public.emovie_compose_depart(int),
  public.emovie_compose_entite_publique(text, text),
  public.emovie_compose_entite_indices(text, text),
  public.emovie_compose_noter(jsonb, jsonb, int),
  public.emovie_compose_terminer(jsonb, jsonb, jsonb),
  public.emovie_compose_preparer(jsonb, jsonb, jsonb),
  public.emovie_compose_attribuer(jsonb, jsonb, text, text, int),
  public.emovie_compose_appliquer(jsonb, jsonb, jsonb, text, jsonb),
  public.emovie_compose_etat_json(uuid),
  public.emovie_compose_presence(uuid),
  public.emovie_compose_verifier_depart(uuid)
  from public, anon, authenticated;
revoke all on function
  public.emovie_compose_configurer(uuid, jsonb),
  public.emovie_compose_demarrer(uuid, jsonb),
  public.emovie_compose_etat(uuid),
  public.emovie_compose_agir(uuid, jsonb)
  from public, anon;
grant execute on function
  public.emovie_compose_configurer(uuid, jsonb),
  public.emovie_compose_demarrer(uuid, jsonb),
  public.emovie_compose_etat(uuid),
  public.emovie_compose_agir(uuid, jsonb)
  to authenticated;

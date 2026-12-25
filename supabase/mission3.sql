-- eMovie : The Game — Mission3 ONLINE (serveur) : Culture LDC / Coupe du
-- monde (2-8 joueurs simultanés) + XI LDC / Coupe du monde (2-4 joueurs,
-- modes aveugle / draft / budget, formations 4-3-3, 4-2-3-1, 3-5-2, 4-4-2).
-- À appliquer APRÈS les salons existants (qiduel_rooms / qiduel_room_players,
-- helpers qiduel_is_member / qiduel_touch / qiduel_system_msg), puis appliquer
-- les seeds supabase/mission3-seeds/partie-01.sql … dans l'ordre numérique
-- (générés par generer-mission3-seeds.mjs depuis app/mission3-data.js).
-- Idempotent : réapplicable sans perte (create if not exists / or replace).
-- Aucun second salon : on réutilise le salon qiduel_rooms game_id='soiree'
-- existant, exactement comme compose.sql / duel.sql.
--
-- Autorité serveur : tirage des questions/joueurs, réponses et pool secrets,
-- révélations, scores, budgets, alchimie et verdict sont calculés ici.
-- Le téléphone n'envoie que des intentions via les RPC emovie_mission3_*
-- (authenticated seulement). Tables : RLS activée, zéro policy, aucun droit
-- direct anon/authenticated.
--
-- Config (emovie_mission3_configurer, hôte seulement, hors partie) :
--   Culture : {jeu:'culture', theme:'ldc'|'worldcup', manches:1..20 (10),
--              difficulte:0 mixte | 1..4 | 'progressive' (0),
--              types:['qcm','vrai-faux','libre','nombre','indices'] (tous),
--              temps_reponse:10..120 s (30, fenêtre du bonus vitesse)}
--   XI      : {jeu:'xi', theme:'ldc'|'worldcup',
--              mode:'aveugle'|'draft'|'budget' ('aveugle'),
--              formation:'4-3-3'|'4-2-3-1'|'3-5-2'|'4-4-2' ('4-3-3'),
--              budget:entier (mode budget ; absent = calculé serveur au
--                      démarrage depuis la médiane valeurJeu du thème),
--              offres:2..8 propositions par tour (4, draft 5)}
-- Alias acceptés : jeu 'quiz', theme 'coupe-du-monde'/'champions',
-- mode 'blind'. Champ présent invalide = erreur explicite.
--
-- Actions (emovie_mission3_agir) : {action_id, type:...}
--   Culture : {type:'reponse', choix:int}        (qcm / vrai-faux)
--           | {type:'reponse', texte:'…'}        (libre / indices)
--           | {type:'reponse', valeur:nombre}    (nombre)
--           | {type:'indice'}                    (révèle un indice de plus,
--                                                 pour moi seul, -25 %/indice
--                                                 au-delà du premier)
--           | {type:'continuer'}                 (après révélation)
--   XI      : {type:'choix', choix:int}          (index dans mes propositions)
--   Commun  : {type:'abandonner'}
--           | {type:'forcer', cible?:uid}        (hôte seulement, voir bas)
-- action_id est idempotent PAR UTILISATEUR et par manche (réinitialisé au
-- démarrage/configuration) : renvoyer la même action renvoie l'état actuel
-- sans la rejouer. Une action refusée (exception) ne consomme pas l'id.
--
-- Culture : réponses simultanées secrètes. Snapshot avant révélation :
-- question, choix affichés (ordre mélangé serveur), catégorie, difficulté,
-- type, unité, MES indices seulement ; jamais id de question, réponse,
-- alias, valeur, explication ni réponses des autres (juste qui a répondu).
-- Révélation quand tous les participants présents ont répondu (absent =
-- connection 'absent'/'parti' ou silencieux depuis le seuil, voir forcer),
-- ou quand l'hôte force. Score serveur : base = 100 x difficulté (1..4),
-- bonus vitesse borné = jusqu'à +50 % de la base, décroissant linéairement
-- sur temps_reponse secondes mesurées serveur (ouverte_a -> réponse).
-- Nombre : points proportionnels à la précision (0 à 50 % d'écart relatif),
-- bonus vitesse multiplié par la même précision. Libre/indices : comparaison
-- normalisée (casse/accents/ponctuation) à la réponse et à ses alias.
-- Après révélation, chacun fait « continuer » ; manche suivante quand tous
-- les présents sont prêts (ou forcer). Verdict : score, puis bonnes
-- réponses, sinon égalité (gagnants listés).
--
-- XI : tours alternés en serpent (snake) : manche de slots 1..11, ordre
-- inversé une manche sur deux, chaque joueur remplit ses 11 slots de la
-- formation dans l'ordre. Exclusivité globale : un joueur choisi disparaît
-- du pool pour tout le monde ; les propositions non choisies y retournent.
-- Propositions visibles par le joueur ACTIF seulement (pool secret, aucun
-- autre membre ne les voit) :
--   draft   : identités complètes (nom, équipe, note, valeur, stats).
--   aveugle : cartes anonymes (nationalité, participations, titres, buts,
--             matchs) ; identité révélée par le choix, dans la composition
--             publique progressive de chacun (terrain visible par tous).
--   budget  : cartes anonymes + prix valeurJeu + abordable ; déduction au
--             choix, réserve = slots restants x prix plancher du thème,
--             au moins une proposition abordable garantie si le pool en a
--             une ; secours serveur si aucune offre abordable n'existe dans
--             tout le pool (joueur compatible le moins cher, payé au plus
--             restant - réserve, entrée marquée secours:true). Même secours
--             (hors budget) si le pool compatible d'un slot est épuisé.
-- Score XI serveur : base = round(90 x somme(noteJeu) / (11 x note max du
-- thème)) + alchimie min(10, 2 par équipe en double + 1 par nationalité en
-- double), plafond 100. Verdict : score, alchimie, note totale, puis budget
-- restant (mode budget), sinon égalité.
--
-- Abandon / départ : un participant qui abandonne ou quitte le salon est
-- marqué abandonné et la partie continue sans lui (ses tours XI sont
-- sautés, sa composition/score restent figés) ; s'il ne reste qu'un actif,
-- il gagne immédiatement. Reconnexion = emovie_mission3_etat (état filtré,
-- secrets préservés, présence rafraîchie).
-- Forcer (hôte seulement) : à la place des participants en attente absents
-- ou silencieux depuis le seuil (60 s, ou temps_reponse + 15 s en culture),
-- ou si la partie n'a pas bougé depuis le seuil. Sans cible : tous les
-- éligibles en attente ; avec cible : ce participant. Défauts serveur :
-- réponse vide (culture), continuer (révélation), choix aléatoire abordable
-- ou secours (XI, cible = joueur actif). Forcer un présent actif = refusé.

-- ---------- Tables ----------
create table if not exists public.emovie_mission3_questions (
  theme text not null check (theme in ('ldc','worldcup')),
  id text not null,
  categorie text not null default '',
  difficulte int not null default 2 check (difficulte between 1 and 4),
  type text not null
    check (type in ('qcm','vrai-faux','libre','nombre','indices')),
  question text not null,
  choix jsonb not null default '[]'::jsonb
    check (jsonb_typeof(choix) = 'array'),
  reponse_index int check (reponse_index is null or reponse_index >= 0),
  reponse_texte text,
  alias jsonb not null default '[]'::jsonb
    check (jsonb_typeof(alias) = 'array'),
  valeur numeric,
  unite text not null default '',
  indices jsonb not null default '[]'::jsonb
    check (jsonb_typeof(indices) = 'array'),
  explication text not null default '',
  primary key (theme, id)
);
create index if not exists emovie_mission3_questions_filtre
  on public.emovie_mission3_questions (theme, difficulte, type);

create table if not exists public.emovie_mission3_joueurs (
  theme text not null check (theme in ('ldc','worldcup')),
  id text not null,
  nom text not null,
  nationalite text not null default '',
  poste text not null
    check (poste in ('GB','DG','DC','DD','MDF','MC','MO','AG','AD','BU')),
  postes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(postes) = 'array'),
  equipe text not null default '',
  participations jsonb not null default '[]'::jsonb
    check (jsonb_typeof(participations) in ('array','number')),
  titres int not null default 0 check (titres >= 0),
  buts int not null default 0 check (buts >= 0),
  matchs int not null default 0 check (matchs >= 0),
  valeur_jeu numeric not null default 1 check (valeur_jeu > 0),
  note_jeu numeric not null default 0 check (note_jeu >= 0),
  primary key (theme, id)
);
create index if not exists emovie_mission3_joueurs_poste
  on public.emovie_mission3_joueurs (theme, poste);

create table if not exists public.emovie_mission3_parties (
  room_id uuid primary key references public.qiduel_rooms(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  phase text not null default 'configuration'
    check (phase in ('configuration','question','revelation','tour',
                     'fini','abandon')),
  etat jsonb not null default '{}'::jsonb,     -- état interne, jamais renvoyé brut
  joueurs jsonb not null default '[]'::jsonb,  -- snapshot [{user_id,pseudo,role}]
  manche int not null default 0 check (manche >= 0),
  version int not null default 0 check (version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Idempotence des actions : une action_id ne s'applique qu'une fois par
-- utilisateur et par manche.
create table if not exists public.emovie_mission3_actions (
  room_id uuid not null references public.qiduel_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  action_id text not null check (char_length(action_id) between 1 and 128),
  created_at timestamptz not null default now(),
  primary key (room_id, user_id, action_id)
);

alter table public.emovie_mission3_questions enable row level security;
alter table public.emovie_mission3_joueurs enable row level security;
alter table public.emovie_mission3_parties enable row level security;
alter table public.emovie_mission3_actions enable row level security;
-- Zéro policy : aucune lecture/écriture directe, RPC security definer seulement.
revoke all on public.emovie_mission3_questions, public.emovie_mission3_joueurs,
  public.emovie_mission3_parties, public.emovie_mission3_actions
  from public, anon, authenticated;

-- ---------- Helpers internes (fermés aux clients, voir droits en bas) ----------

-- Normalise/valide la config ; champs absents = défauts, champs présents
-- invalides = erreur explicite (rien n'est deviné en silence).
create or replace function public.emovie_mission3_config_valide(p_config jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_jeu text := 'culture';
  v_theme text := 'ldc';
  v_manches int := 10;
  v_difficulte int := 0;
  v_progressive boolean := false;
  v_types jsonb := null;
  v_temps int := 30;
  v_mode text := 'aveugle';
  v_formation text := '4-3-3';
  v_budget int := null;
  v_offres int := null;
  t text;
begin
  if p_config is null or jsonb_typeof(p_config) <> 'object' then
    raise exception 'Config Mission3 invalide : objet attendu';
  end if;
  if p_config ? 'jeu' then
    if p_config->>'jeu' in ('culture','quiz') then v_jeu := 'culture';
    elsif p_config->>'jeu' in ('xi','composition') then v_jeu := 'xi';
    else raise exception 'Config Mission3 invalide : jeu culture ou xi'; end if;
  end if;
  if p_config ? 'theme' then
    if p_config->>'theme' in ('ldc','champions','ligue-des-champions')
      then v_theme := 'ldc';
    elsif p_config->>'theme' in ('worldcup','coupe-du-monde','cdm','world-cup')
      then v_theme := 'worldcup';
    else raise exception 'Config Mission3 invalide : theme ldc ou worldcup'; end if;
  end if;
  if p_config ? 'manches' then
    if p_config->>'manches' ~ '^[0-9]+$'
       and (p_config->>'manches')::int between 1 and 20
      then v_manches := (p_config->>'manches')::int;
    else raise exception 'Config Mission3 invalide : manches entier entre 1 et 20'; end if;
  end if;
  if p_config ? 'difficulte' then
    if p_config->>'difficulte' = 'progressive' then
      v_difficulte := 0; v_progressive := true;
    elsif p_config->>'difficulte' in ('mixte','0') then v_difficulte := 0;
    elsif p_config->>'difficulte' in ('facile','1') then v_difficulte := 1;
    elsif p_config->>'difficulte' in ('moyen','2') then v_difficulte := 2;
    elsif p_config->>'difficulte' in ('difficile','3') then v_difficulte := 3;
    elsif p_config->>'difficulte' in ('expert','4') then v_difficulte := 4;
    else raise exception 'Config Mission3 invalide : difficulte 0 (mixte) à 4 ou progressive'; end if;
  end if;
  if p_config ? 'progressive' then
    if jsonb_typeof(p_config->'progressive') = 'boolean'
      then v_progressive := (p_config->>'progressive')::boolean;
    else raise exception 'Config Mission3 invalide : progressive booléen'; end if;
  end if;
  if p_config ? 'types' and p_config->'types' <> 'null'::jsonb then
    if jsonb_typeof(p_config->'types') <> 'array'
       or jsonb_array_length(p_config->'types') = 0 then
      raise exception 'Config Mission3 invalide : types tableau non vide';
    end if;
    v_types := '[]'::jsonb;
    for t in select value from jsonb_array_elements_text(p_config->'types') loop
      t := case t when 'direct' then 'libre' when 'vf' then 'vrai-faux'
                  when 'mystere' then 'indices' else t end;
      if t not in ('qcm','vrai-faux','libre','nombre','indices') then
        raise exception 'Config Mission3 invalide : type inconnu %', t;
      end if;
      if not (v_types @> jsonb_build_array(t)) then
        v_types := v_types || jsonb_build_array(t);
      end if;
    end loop;
  end if;
  if p_config ? 'temps_reponse' then
    if p_config->>'temps_reponse' ~ '^[0-9]+$'
       and (p_config->>'temps_reponse')::int between 10 and 120
      then v_temps := (p_config->>'temps_reponse')::int;
    else raise exception 'Config Mission3 invalide : temps_reponse entier entre 10 et 120'; end if;
  end if;
  if p_config ? 'mode' then
    if p_config->>'mode' in ('aveugle','blind') then v_mode := 'aveugle';
    elsif p_config->>'mode' in ('draft','budget') then v_mode := p_config->>'mode';
    else raise exception 'Config Mission3 invalide : mode aveugle, draft ou budget'; end if;
  end if;
  if p_config ? 'formation' then
    if p_config->>'formation' in ('4-3-3','4-2-3-1','3-5-2','4-4-2')
      then v_formation := p_config->>'formation';
    else raise exception 'Config Mission3 invalide : formation 4-3-3, 4-2-3-1, 3-5-2 ou 4-4-2'; end if;
  end if;
  if p_config ? 'budget' and p_config->'budget' <> 'null'::jsonb then
    if p_config->>'budget' ~ '^[0-9]+$'
       and (p_config->>'budget')::int between 10 and 100000
      then v_budget := (p_config->>'budget')::int;
    else raise exception 'Config Mission3 invalide : budget entier entre 10 et 100000'; end if;
  end if;
  if p_config ? 'offres' then
    if p_config->>'offres' ~ '^[0-9]+$'
       and (p_config->>'offres')::int between 2 and 8
      then v_offres := (p_config->>'offres')::int;
    else raise exception 'Config Mission3 invalide : offres entier entre 2 et 8'; end if;
  end if;
  if v_jeu = 'culture' then
    return jsonb_build_object('jeu', v_jeu, 'theme', v_theme,
      'manches', v_manches, 'difficulte', v_difficulte,
      'progressive', v_progressive, 'types', v_types,
      'temps_reponse', v_temps);
  end if;
  return jsonb_build_object('jeu', v_jeu, 'theme', v_theme,
    'mode', v_mode, 'formation', v_formation, 'budget', v_budget,
    'offres', coalesce(v_offres, case when v_mode = 'draft' then 5 else 4 end));
end $$;

-- Slots (postes) des 4 formations, dans l'ordre de remplissage.
create or replace function public.emovie_mission3_slots(p_formation text)
returns text[] language sql immutable as $$
  select case p_formation
    when '4-2-3-1' then array['GB','DG','DC','DC','DD','MDF','MDF','AG','MO','AD','BU']
    when '3-5-2'   then array['GB','DC','DC','DC','DG','MC','MDF','MC','DD','BU','BU']
    when '4-4-2'   then array['GB','DG','DC','DC','DD','AG','MC','MC','AD','BU','BU']
    else array['GB','DG','DC','DC','DD','MDF','MC','MC','AG','BU','AD']
  end
$$;

create or replace function public.emovie_mission3_poste_label(p_poste text)
returns text language sql immutable as $$
  select case p_poste
    when 'GB' then 'Gardien' when 'DG' then 'Latéral gauche'
    when 'DC' then 'Défenseur central' when 'DD' then 'Latéral droit'
    when 'MDF' then 'Milieu défensif' when 'MC' then 'Milieu central'
    when 'MO' then 'Milieu offensif' when 'AG' then 'Ailier gauche'
    when 'AD' then 'Ailier droit' when 'BU' then 'Avant-centre'
    else p_poste end
$$;

-- Compatibilité slot/joueur : poste principal ou secondaire, plus les
-- équivalences MO<->MC et pistons DG/DD <-> AG/AD (3-5-2).
create or replace function public.emovie_mission3_compatible(
  p_slot text, p_poste text, p_postes jsonb)
returns boolean language sql immutable set search_path = public as $$
  select p_slot = p_poste
      or coalesce(p_postes @> jsonb_build_array(p_slot), false)
      or (p_slot = 'MO' and (p_poste = 'MC'
            or coalesce(p_postes @> '["MC"]'::jsonb, false)))
      or (p_slot = 'MC' and (p_poste = 'MO'
            or coalesce(p_postes @> '["MO"]'::jsonb, false)))
      or (p_slot = 'DG' and (p_poste = 'AG'
            or coalesce(p_postes @> '["AG"]'::jsonb, false)))
      or (p_slot = 'DD' and (p_poste = 'AD'
            or coalesce(p_postes @> '["AD"]'::jsonb, false)))
$$;

-- Normalisation réponse libre : minuscules, accents et ponctuation retirés,
-- espaces compactés. (Pas d'extension unaccent supposée.)
create or replace function public.emovie_mission3_normaliser(p_texte text)
returns text language sql immutable as $$
  select trim(regexp_replace(
    regexp_replace(
      translate(lower(coalesce(p_texte, '')),
        'àáâãäåçèéêëìíîïñòóôõöùúûüýÿæœ',
        'aaaaaaceeeeiiiinooooouuuuyyao'),
      '[^a-z0-9]+', ' ', 'g'),
    '\s+', ' ', 'g'))
$$;

-- Participants encore actifs (non abandonnés), dans l'ordre du snapshot.
create or replace function public.emovie_mission3_actifs(
  p_joueurs jsonb, p_etat jsonb)
returns text[] language sql immutable set search_path = public as $$
  select coalesce(array_agg(j->>'user_id' order by ord), '{}'::text[])
    from jsonb_array_elements(coalesce(p_joueurs, '[]'::jsonb))
         with ordinality as t(j, ord)
   where not coalesce(p_etat->'abandonnes' @> jsonb_build_array(j->>'user_id'),
                      false)
$$;

-- Seuil de silence (secondes) avant forcer / absence automatique.
create or replace function public.emovie_mission3_seuil(p_config jsonb)
returns int language sql immutable set search_path = public as $$
  select case when p_config->>'jeu' = 'culture'
    then greatest(60, coalesce((p_config->>'temps_reponse')::int, 30) + 15)
    else 60 end
$$;

-- Un participant est « présent » s'il est dans le salon, connecté et vu
-- depuis moins du seuil. Les absents ne bloquent ni révélation ni continuer.
create or replace function public.emovie_mission3_present(
  p_room uuid, p_uid text, p_seuil int)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from qiduel_room_players p
    where p.room_id = p_room and p.user_id = p_uid::uuid
      and p.connection = 'connecte'
      and p.last_seen >= now() - make_interval(secs => p_seuil))
$$;

-- Éligible au forcer : absent/parti, silencieux depuis le seuil, ou partie
-- immobile depuis le seuil (même patron que duel.sql).
create or replace function public.emovie_mission3_forcable(
  p_room uuid, p_uid text, p_seuil int, p_updated_at timestamptz)
returns boolean language plpgsql stable security definer
set search_path = public as $$
declare v_connection text; v_last_seen timestamptz;
begin
  select p.connection, p.last_seen into v_connection, v_last_seen
    from qiduel_room_players p
   where p.room_id = p_room and p.user_id = p_uid::uuid;
  if not found then return true; end if;
  return v_connection in ('absent','parti')
      or v_last_seen < now() - make_interval(secs => p_seuil)
      or p_updated_at < now() - make_interval(secs => p_seuil);
end $$;

-- ---------- Culture : révélation, avancement, verdict ----------

-- Calcule points/bonnes de la question courante et passe en révélation.
-- L'état interne garde les réponses secrètes ; le snapshot ne les expose
-- qu'à partir d'ici (via culture.revelation).
create or replace function public.emovie_mission3_culture_reveler(
  p_config jsonb, p_joueurs jsonb, p_etat jsonb)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  v_tour int := (p_etat->>'tour')::int;
  q emovie_mission3_questions;
  v_ordre jsonb := p_etat->'culture'->'choix_ordres'->(v_tour - 1);
  v_ouverte timestamptz := (p_etat->'culture'->>'ouverte_a')::timestamptz;
  v_base int; v_temps int := coalesce((p_config->>'temps_reponse')::int, 30);
  v_scores jsonb := coalesce(p_etat->'culture'->'scores', '{}'::jsonb);
  v_bonnes jsonb := coalesce(p_etat->'culture'->'bonnes', '{}'::jsonb);
  v_reponses_rev jsonb := '{}'::jsonb;
  v_prets jsonb := '{}'::jsonb;
  j jsonb; v_uid text; v_rep jsonb;
  v_juste boolean; v_points int; v_facteur numeric; v_bonus numeric;
  v_ecart numeric; v_indices_vus int; v_correcte jsonb; v_rev jsonb;
begin
  select * into q from emovie_mission3_questions
   where theme = p_config->>'theme'
     and id = p_etat->'culture'->'questions'->>(v_tour - 1);
  if not found then
    raise exception 'Question Mission3 introuvable (seeds mission3-seeds à appliquer ?)';
  end if;
  v_base := 100 * q.difficulte;
  for j in select value from jsonb_array_elements(p_joueurs) loop
    v_uid := j->>'user_id';
    v_prets := v_prets || jsonb_build_object(v_uid, false);
    v_rep := p_etat->'culture'->'reponses'->v_uid;
    v_juste := false; v_points := 0; v_ecart := null;
    v_indices_vus := coalesce((v_rep->>'indices_vus')::int, 0);
    if v_rep is not null and coalesce((v_rep->>'repondu')::boolean, false) then
      -- Bonus vitesse borné : +50 % de la base max, 0 après temps_reponse.
      v_bonus := round(v_base * 0.5 * greatest(0,
        1 - extract(epoch from ((v_rep->>'a')::timestamptz - v_ouverte))
            / v_temps));
      if q.type in ('qcm','vrai-faux') then
        v_juste := (v_ordre->>((v_rep->>'choix')::int))::int
                   is not distinct from q.reponse_index;
        v_facteur := case when v_juste then 1 else 0 end;
      elsif q.type = 'nombre' then
        v_ecart := abs((v_rep->>'valeur')::numeric - q.valeur);
        v_facteur := greatest(0,
          1 - v_ecart / greatest(1::numeric, abs(q.valeur) * 0.5));
        v_juste := v_ecart <= greatest(0.5::numeric, abs(q.valeur) * 0.05);
      else  -- libre / indices
        v_juste := emovie_mission3_normaliser(v_rep->>'texte')
                     = emovie_mission3_normaliser(q.reponse_texte)
          or exists (select 1 from jsonb_array_elements_text(q.alias) a
                      where emovie_mission3_normaliser(a)
                          = emovie_mission3_normaliser(v_rep->>'texte')
                        and emovie_mission3_normaliser(a) <> '');
        v_facteur := case when v_juste then 1 else 0 end;
      end if;
      v_points := round((v_base + v_bonus) * v_facteur)::int;
      -- Indices au-delà du premier : -25 % chacun, plancher 25 %.
      if v_indices_vus > 1 then
        v_points := round(v_points
          * greatest(0.25, 1 - 0.25 * (v_indices_vus - 1)))::int;
      end if;
    end if;
    v_scores := v_scores || jsonb_build_object(v_uid,
      coalesce((v_scores->>v_uid)::int, 0) + v_points);
    v_bonnes := v_bonnes || jsonb_build_object(v_uid,
      coalesce((v_bonnes->>v_uid)::int, 0) + case when v_juste then 1 else 0 end);
    v_reponses_rev := v_reponses_rev || jsonb_build_object(v_uid,
      jsonb_build_object(
        'repondu', coalesce((v_rep->>'repondu')::boolean, false),
        'choix', case when v_rep ? 'choix' then (v_rep->>'choix')::int end,
        'texte', v_rep->>'texte',
        'valeur', case when v_rep ? 'valeur' then (v_rep->>'valeur')::numeric end,
        'juste', v_juste, 'points', v_points, 'ecart', v_ecart,
        'indices_vus', v_indices_vus));
  end loop;
  v_correcte := jsonb_build_object(
    'choix_index', case when q.type in ('qcm','vrai-faux') then
      (select (ord - 1)::int from jsonb_array_elements_text(v_ordre)
              with ordinality as t(v, ord)
        where v::int = q.reponse_index limit 1) end,
    'texte', case when q.type in ('qcm','vrai-faux')
                  then q.choix->>q.reponse_index else q.reponse_texte end,
    'valeur', q.valeur, 'unite', q.unite,
    'explication', q.explication);
  v_rev := jsonb_build_object(
    'tour', v_tour, 'theme', q.theme, 'categorie', q.categorie,
    'difficulte', q.difficulte, 'type', q.type, 'question', q.question,
    'choix', case when q.type in ('qcm','vrai-faux') then
      (select coalesce(jsonb_agg(q.choix->(v::int) order by ord), '[]'::jsonb)
         from jsonb_array_elements_text(v_ordre) with ordinality as t(v, ord))
      else '[]'::jsonb end,
    'correcte', v_correcte, 'reponses', v_reponses_rev,
    'scores', v_scores, 'bonnes', v_bonnes);
  return p_etat || jsonb_build_object('phase', 'revelation',
    'culture', (p_etat->'culture') || jsonb_build_object(
      'scores', v_scores, 'bonnes', v_bonnes, 'revelation', v_rev,
      'prets', v_prets,
      'historique', coalesce(p_etat->'culture'->'historique', '[]'::jsonb)
                    || jsonb_build_array(v_rev)));
end $$;

create or replace function public.emovie_mission3_verdict_culture(
  p_joueurs jsonb, p_etat jsonb, p_raison text)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_scores jsonb := coalesce(p_etat->'culture'->'scores', '{}'::jsonb);
  v_bonnes jsonb := coalesce(p_etat->'culture'->'bonnes', '{}'::jsonb);
  v_actifs text[] := emovie_mission3_actifs(p_joueurs, p_etat);
  v_gagnants jsonb; v_max_score int; v_max_bonnes int;
begin
  select max(coalesce((v_scores->>u)::int, 0)) into v_max_score
    from unnest(v_actifs) u;
  select max(coalesce((v_bonnes->>u)::int, 0)) into v_max_bonnes
    from unnest(v_actifs) u
   where coalesce((v_scores->>u)::int, 0) = v_max_score;
  select coalesce(jsonb_agg(u order by ord), '[]'::jsonb) into v_gagnants
    from unnest(v_actifs) with ordinality as t(u, ord)
   where coalesce((v_scores->>u)::int, 0) = v_max_score
     and coalesce((v_bonnes->>u)::int, 0) = v_max_bonnes;
  return jsonb_build_object(
    'gagnant', case when jsonb_array_length(v_gagnants) = 1
                    then v_gagnants->>0 end,
    'gagnants', v_gagnants, 'raison', p_raison,
    'scores', v_scores, 'bonnes', v_bonnes,
    'texte', case when jsonb_array_length(v_gagnants) = 1
      then (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
             where j->>'user_id' = v_gagnants->>0)
           || ' gagne la Culture Mission3 (' || v_max_score || ' points).'
      else 'Égalité en Culture Mission3 (' || v_max_score || ' points).' end);
end $$;

-- Après révélation + continuer de tous les présents : question suivante
-- ou fin. Réinitialise réponses/prêts, rouvre le chrono serveur.
create or replace function public.emovie_mission3_culture_avancer(
  p_config jsonb, p_joueurs jsonb, p_etat jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_tour int := (p_etat->>'tour')::int;
begin
  if v_tour >= (p_etat->>'tours_total')::int then
    return p_etat || jsonb_build_object('phase', 'fini',
      'verdict', emovie_mission3_verdict_culture(p_joueurs, p_etat, 'score'));
  end if;
  return p_etat || jsonb_build_object('phase', 'question',
    'tour', v_tour + 1,
    'culture', (p_etat->'culture') || jsonb_build_object(
      'reponses', '{}'::jsonb, 'revelation', null::jsonb,
      'prets', '{}'::jsonb, 'ouverte_a', now()));
end $$;

-- ---------- XI : scores, verdict, propositions, avancement ----------

-- Alchimie : min(10, 2 par équipe en double + 1 par nationalité en double).
create or replace function public.emovie_mission3_alchimie(p_composition jsonb)
returns int language sql immutable set search_path = public as $$
  select least(10,
    2 * (select count(*) from (
           select x->>'equipe' from jsonb_array_elements(
             coalesce(p_composition, '[]'::jsonb)) x
            where coalesce(x->>'equipe', '') <> ''
            group by 1 having count(*) > 1) c)
    + (select count(*) from (
           select x->>'nationalite' from jsonb_array_elements(
             coalesce(p_composition, '[]'::jsonb)) x
            where coalesce(x->>'nationalite', '') <> ''
            group by 1 having count(*) > 1) p))::int
$$;

-- Scores XI {uid:{score, alchimie, note_totale, valeur_totale, joueurs
-- [, budget_restant, depense]}} depuis les compositions publiques.
create or replace function public.emovie_mission3_xi_scores(
  p_config jsonb, p_joueurs jsonb, p_etat jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_scores jsonb := '{}'::jsonb;
  v_note_max numeric := greatest(1,
    coalesce((p_etat->'xi'->>'note_max')::numeric, 10));
  j jsonb; v_comp jsonb; v_note numeric; v_valeur numeric;
  v_alchimie int; v_base int;
begin
  for j in select value from jsonb_array_elements(p_joueurs) loop
    v_comp := coalesce(p_etat->'xi'->'compositions'->(j->>'user_id'),
                       '[]'::jsonb);
    select coalesce(sum((x->>'note_jeu')::numeric), 0),
           coalesce(sum((x->>'valeur_jeu')::numeric), 0)
      into v_note, v_valeur
      from jsonb_array_elements(v_comp) x;
    v_alchimie := emovie_mission3_alchimie(v_comp);
    v_base := round(90 * v_note / (11 * v_note_max))::int;
    v_scores := v_scores || jsonb_build_object(j->>'user_id',
      jsonb_build_object(
        'score', least(100, v_base + v_alchimie),
        'alchimie', v_alchimie, 'note_totale', v_note,
        'valeur_totale', v_valeur,
        'joueurs', jsonb_array_length(v_comp))
      || case when p_config->>'mode' = 'budget' then jsonb_build_object(
           'budget_restant',
             p_etat->'xi'->'budgets'->(j->>'user_id'),
           'depense', coalesce((p_etat->'xi'->>'budget_initial')::numeric, 0)
             - coalesce((p_etat->'xi'->'budgets'->>(j->>'user_id'))::numeric, 0))
         else '{}'::jsonb end);
  end loop;
  return v_scores;
end $$;

create or replace function public.emovie_mission3_verdict_xi(
  p_config jsonb, p_joueurs jsonb, p_etat jsonb, p_raison text)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_scores jsonb := emovie_mission3_xi_scores(p_config, p_joueurs, p_etat);
  v_actifs text[] := emovie_mission3_actifs(p_joueurs, p_etat);
  v_gagnants jsonb;
begin
  -- Classement : score, alchimie, note totale, budget restant (budget).
  select coalesce(jsonb_agg(u order by ord), '[]'::jsonb) into v_gagnants
    from unnest(v_actifs) with ordinality as t(u, ord)
   where not exists (
     select 1 from unnest(v_actifs) w
      where ( (v_scores->w->>'score')::int,
              (v_scores->w->>'alchimie')::int,
              (v_scores->w->>'note_totale')::numeric,
              coalesce((v_scores->w->>'budget_restant')::numeric, 0) )
          > ( (v_scores->u->>'score')::int,
              (v_scores->u->>'alchimie')::int,
              (v_scores->u->>'note_totale')::numeric,
              coalesce((v_scores->u->>'budget_restant')::numeric, 0) ));
  return jsonb_build_object(
    'gagnant', case when jsonb_array_length(v_gagnants) = 1
                    then v_gagnants->>0 end,
    'gagnants', v_gagnants, 'raison', p_raison, 'scores', v_scores,
    'texte', case when jsonb_array_length(v_gagnants) = 1
      then (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
             where j->>'user_id' = v_gagnants->>0)
           || ' gagne le XI Mission3 (score '
           || (v_scores->(v_gagnants->>0)->>'score') || ').'
      else 'Égalité au XI Mission3.' end);
end $$;

-- Génère les propositions du joueur actif (slot courant) : compatibles non
-- pris, poste principal d'abord, ordre mélangé. En budget, garantit au
-- moins une offre abordable si le pool compatible en contient une.
create or replace function public.emovie_mission3_xi_propositions(
  p_config jsonb, p_etat jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_actif text := p_etat->'xi'->>'actif';
  v_slot int := jsonb_array_length(coalesce(
    p_etat->'xi'->'compositions'->v_actif, '[]'::jsonb));
  v_poste text := (emovie_mission3_slots(p_config->>'formation'))[v_slot + 1];
  v_offres int := coalesce((p_config->>'offres')::int, 4);
  v_pris text[];
  v_props text[];
  v_abordable text;
  v_restant numeric; v_reserve numeric;
begin
  select coalesce(array_agg(x), '{}'::text[]) into v_pris
    from jsonb_array_elements_text(
           coalesce(p_etat->'xi'->'pris', '[]'::jsonb)) x;
  select coalesce(array_agg(id), '{}'::text[]) into v_props from (
    select e.id from emovie_mission3_joueurs e
     where e.theme = p_config->>'theme'
       and emovie_mission3_compatible(v_poste, e.poste, e.postes)
       and not (e.id = any (v_pris))
     order by (e.poste = v_poste) desc, random()
     limit v_offres) s;
  if p_config->>'mode' = 'budget' and coalesce(array_length(v_props, 1), 0) > 0 then
    v_restant := coalesce((p_etat->'xi'->'budgets'->>v_actif)::numeric, 0);
    v_reserve := (10 - v_slot)
      * coalesce((p_etat->'xi'->>'plancher')::numeric, 1);
    if not exists (select 1 from emovie_mission3_joueurs e
                    where e.theme = p_config->>'theme'
                      and e.id = any (v_props)
                      and e.valeur_jeu <= v_restant - v_reserve) then
      select e.id into v_abordable from emovie_mission3_joueurs e
       where e.theme = p_config->>'theme'
         and emovie_mission3_compatible(v_poste, e.poste, e.postes)
         and not (e.id = any (v_pris))
         and e.valeur_jeu <= v_restant - v_reserve
       order by e.valeur_jeu asc, random() limit 1;
      if v_abordable is not null then
        v_props[array_length(v_props, 1)] := v_abordable;
      end if;
    end if;
  end if;
  return p_etat || jsonb_build_object('xi',
    (p_etat->'xi') || jsonb_build_object(
      'slot', v_slot, 'poste', v_poste,
      'propositions', to_jsonb(coalesce(v_props, '{}'::text[]))));
end $$;

-- Avance le curseur serpent jusqu'au prochain actif non abandonné ayant un
-- slot libre ; génère ses propositions, ou termine (verdict).
create or replace function public.emovie_mission3_xi_avancer(
  p_config jsonb, p_joueurs jsonb, p_etat jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_seq jsonb := p_etat->'xi'->'sequence';
  v_curseur int := coalesce((p_etat->'xi'->>'curseur')::int, 0);
  v_actifs text[] := emovie_mission3_actifs(p_joueurs, p_etat);
  v_uid text;
begin
  if coalesce(array_length(v_actifs, 1), 0) <= 1 then
    return p_etat || jsonb_build_object('phase', 'fini',
      'xi', (p_etat->'xi') || jsonb_build_object(
        'actif', null::jsonb, 'propositions', '[]'::jsonb),
      'verdict', emovie_mission3_verdict_xi(p_config, p_joueurs, p_etat,
        case when coalesce(array_length(v_actifs, 1), 0) = 1
             then 'abandon' else 'score' end));
  end if;
  while v_curseur < jsonb_array_length(v_seq) loop
    v_uid := v_seq->>v_curseur;
    exit when v_uid = any (v_actifs)
      and jsonb_array_length(coalesce(
            p_etat->'xi'->'compositions'->v_uid, '[]'::jsonb)) < 11;
    v_curseur := v_curseur + 1;
  end loop;
  if v_curseur >= jsonb_array_length(v_seq) then
    return p_etat || jsonb_build_object('phase', 'fini', 'tour', 11,
      'xi', (p_etat->'xi') || jsonb_build_object(
        'curseur', v_curseur, 'actif', null::jsonb,
        'propositions', '[]'::jsonb),
      'verdict', emovie_mission3_verdict_xi(p_config, p_joueurs, p_etat,
        'score'));
  end if;
  p_etat := p_etat || jsonb_build_object('phase', 'tour',
    'tour', jsonb_array_length(coalesce(
      p_etat->'xi'->'compositions'->(v_seq->>v_curseur), '[]'::jsonb)) + 1,
    'xi', (p_etat->'xi') || jsonb_build_object(
      'curseur', v_curseur, 'actif', v_seq->>v_curseur));
  return emovie_mission3_xi_propositions(p_config, p_etat);
end $$;

-- ---------- Application d'une action (acteur déjà authentifié/forcé) ----------

-- Vrai si plus aucun actif présent ne bloque la phase culture courante
-- (question : tous les présents ont répondu ; révélation : prêts).
create or replace function public.emovie_mission3_culture_debloquee(
  p_room uuid, p_config jsonb, p_joueurs jsonb, p_etat jsonb)
returns boolean language plpgsql stable security definer
set search_path = public as $$
declare
  v_seuil int := emovie_mission3_seuil(p_config);
  v_actifs text[] := emovie_mission3_actifs(p_joueurs, p_etat);
  u text;
begin
  foreach u in array coalesce(v_actifs, '{}'::text[]) loop
    if emovie_mission3_present(p_room, u, v_seuil) then
      if p_etat->>'phase' = 'question'
         and not coalesce((p_etat->'culture'->'reponses'->u->>'repondu')
                          ::boolean, false) then
        return false;
      end if;
      if p_etat->>'phase' = 'revelation'
         and not coalesce((p_etat->'culture'->'prets'->>u)::boolean, false) then
        return false;
      end if;
    end if;
  end loop;
  return true;
end $$;

create or replace function public.emovie_mission3_appliquer(
  p_room uuid, p_config jsonb, p_joueurs jsonb, p_etat jsonb,
  p_acteur text, p_action jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_type text := p_action->>'type';
  v_actifs text[] := emovie_mission3_actifs(p_joueurs, p_etat);
  q emovie_mission3_questions;
  v_rep jsonb; v_choix int; v_ordre jsonb;
  e emovie_mission3_joueurs;
  v_slot int; v_poste text; v_props jsonb;
  v_restant numeric; v_reserve numeric; v_prix numeric;
  v_secours boolean := false; v_entree jsonb; v_comp jsonb;
begin
  if not (p_acteur = any (coalesce(v_actifs, '{}'::text[]))) then
    raise exception 'Tu ne participes pas à cette partie Mission3';
  end if;

  if v_type = 'abandonner' then
    p_etat := p_etat || jsonb_build_object('abandonnes',
      coalesce(p_etat->'abandonnes', '[]'::jsonb)
      || jsonb_build_array(p_acteur));
    v_actifs := emovie_mission3_actifs(p_joueurs, p_etat);
    if coalesce(array_length(v_actifs, 1), 0) = 0 then
      return p_etat || jsonb_build_object('phase', 'abandon',
        'abandon', jsonb_build_object('par',
          coalesce(p_etat->'abandon'->'par', '[]'::jsonb)
          || jsonb_build_array(p_acteur), 'gagnant', null::jsonb),
        'verdict', jsonb_build_object('gagnant', null::jsonb,
          'gagnants', '[]'::jsonb, 'raison', 'abandon',
          'texte', 'Partie Mission3 abandonnée par tous les joueurs.'));
    end if;
    p_etat := p_etat || jsonb_build_object('abandon',
      jsonb_build_object('par',
        coalesce(p_etat->'abandon'->'par', '[]'::jsonb)
        || jsonb_build_array(p_acteur),
        'gagnant', case when array_length(v_actifs, 1) = 1
                        then v_actifs[1] end));
    if array_length(v_actifs, 1) = 1 then
      if p_config->>'jeu' = 'culture' then
        return p_etat || jsonb_build_object('phase', 'fini',
          'verdict', emovie_mission3_verdict_culture(
            p_joueurs, p_etat, 'abandon'));
      end if;
      return emovie_mission3_xi_avancer(p_config, p_joueurs, p_etat);
    end if;
    if p_config->>'jeu' = 'culture' then
      if p_etat->>'phase' = 'question'
         and emovie_mission3_culture_debloquee(
               p_room, p_config, p_joueurs, p_etat) then
        return emovie_mission3_culture_reveler(p_config, p_joueurs, p_etat);
      end if;
      if p_etat->>'phase' = 'revelation'
         and emovie_mission3_culture_debloquee(
               p_room, p_config, p_joueurs, p_etat) then
        return emovie_mission3_culture_avancer(p_config, p_joueurs, p_etat);
      end if;
      return p_etat;
    end if;
    if p_etat->'xi'->>'actif' = p_acteur then
      p_etat := p_etat || jsonb_build_object('xi',
        (p_etat->'xi') || jsonb_build_object(
          'curseur', coalesce((p_etat->'xi'->>'curseur')::int, 0) + 1));
      return emovie_mission3_xi_avancer(p_config, p_joueurs, p_etat);
    end if;
    return p_etat;
  end if;

  if p_config->>'jeu' = 'culture' then
    select * into q from emovie_mission3_questions
     where theme = p_config->>'theme'
       and id = p_etat->'culture'->'questions'
                ->>((p_etat->>'tour')::int - 1);
    if v_type = 'indice' then
      if p_etat->>'phase' <> 'question' then
        raise exception 'Aucune question en cours';
      end if;
      v_rep := coalesce(p_etat->'culture'->'reponses'->p_acteur,
        jsonb_build_object('repondu', false, 'indices_vus',
          case when q.type = 'indices'
                    and jsonb_array_length(q.indices) > 0 then 1 else 0 end));
      if coalesce((v_rep->>'repondu')::boolean, false) then
        raise exception 'Tu as déjà répondu à cette question';
      end if;
      if coalesce((v_rep->>'indices_vus')::int, 0)
         >= jsonb_array_length(q.indices) then
        raise exception 'Plus d’indice disponible pour cette question';
      end if;
      v_rep := v_rep || jsonb_build_object('indices_vus',
        coalesce((v_rep->>'indices_vus')::int, 0) + 1);
      return p_etat || jsonb_build_object('culture',
        (p_etat->'culture') || jsonb_build_object('reponses',
          coalesce(p_etat->'culture'->'reponses', '{}'::jsonb)
          || jsonb_build_object(p_acteur, v_rep)));
    end if;
    if v_type in ('reponse','repondre') then
      if p_etat->>'phase' <> 'question' then
        raise exception 'Aucune question en cours';
      end if;
      v_rep := coalesce(p_etat->'culture'->'reponses'->p_acteur,
        jsonb_build_object('repondu', false, 'indices_vus',
          case when q.type = 'indices'
                    and jsonb_array_length(q.indices) > 0 then 1 else 0 end));
      if coalesce((v_rep->>'repondu')::boolean, false) then
        raise exception 'Tu as déjà répondu à cette question';
      end if;
      v_rep := v_rep || jsonb_build_object('repondu', true, 'a', now());
      if q.type in ('qcm','vrai-faux') then
        v_ordre := p_etat->'culture'->'choix_ordres'
                   ->((p_etat->>'tour')::int - 1);
        if p_action ? 'choix' and p_action->>'choix' ~ '^[0-9]+$' then
          v_choix := (p_action->>'choix')::int;
        elsif p_action ? 'texte' then
          select (ord - 1)::int into v_choix
            from jsonb_array_elements_text(v_ordre)
                 with ordinality as t(v, ord)
           where emovie_mission3_normaliser(q.choix->(v::int))
               = emovie_mission3_normaliser(p_action->>'texte')
           limit 1;
        elsif p_action ? 'valeur'
              and jsonb_typeof(p_action->'valeur') = 'boolean' then
          select (ord - 1)::int into v_choix
            from jsonb_array_elements_text(v_ordre)
                 with ordinality as t(v, ord)
           where (v::int = q.reponse_index)
               = ((p_action->>'valeur')::boolean
                  = (q.choix->>q.reponse_index ~* '^vrai'))
           limit 1;
        end if;
        if v_choix is null or v_choix < 0
           or v_choix >= jsonb_array_length(v_ordre) then
          raise exception 'Réponse Mission3 invalide : choix hors des propositions';
        end if;
        v_rep := v_rep || jsonb_build_object('choix', v_choix);
      elsif q.type = 'nombre' then
        if not (p_action ? 'valeur')
           or jsonb_typeof(p_action->'valeur') <> 'number' then
          raise exception 'Réponse Mission3 invalide : valeur numérique requise';
        end if;
        v_rep := v_rep || jsonb_build_object('valeur',
          (p_action->>'valeur')::numeric);
      else
        if not (p_action ? 'texte')
           or char_length(trim(p_action->>'texte')) = 0
           or char_length(p_action->>'texte') > 200 then
          raise exception 'Réponse Mission3 invalide : texte de 1 à 200 caractères requis';
        end if;
        v_rep := v_rep || jsonb_build_object('texte',
          trim(p_action->>'texte'));
      end if;
      p_etat := p_etat || jsonb_build_object('culture',
        (p_etat->'culture') || jsonb_build_object('reponses',
          coalesce(p_etat->'culture'->'reponses', '{}'::jsonb)
          || jsonb_build_object(p_acteur, v_rep)));
      if emovie_mission3_culture_debloquee(
           p_room, p_config, p_joueurs, p_etat) then
        return emovie_mission3_culture_reveler(p_config, p_joueurs, p_etat);
      end if;
      return p_etat;
    end if;
    if v_type = 'continuer' then
      if p_etat->>'phase' <> 'revelation' then
        raise exception 'Rien à continuer pour le moment';
      end if;
      p_etat := p_etat || jsonb_build_object('culture',
        (p_etat->'culture') || jsonb_build_object('prets',
          coalesce(p_etat->'culture'->'prets', '{}'::jsonb)
          || jsonb_build_object(p_acteur, true)));
      if emovie_mission3_culture_debloquee(
           p_room, p_config, p_joueurs, p_etat) then
        return emovie_mission3_culture_avancer(p_config, p_joueurs, p_etat);
      end if;
      return p_etat;
    end if;
    raise exception 'Action Mission3 inconnue pour la Culture : %', v_type;
  end if;

  -- XI : choix dans les propositions du joueur actif seulement.
  if v_type not in ('choix','choisir') then
    raise exception 'Action Mission3 inconnue pour le XI : %', v_type;
  end if;
  if p_etat->>'phase' <> 'tour' then
    raise exception 'Aucun tour XI en cours';
  end if;
  if p_etat->'xi'->>'actif' <> p_acteur then
    raise exception 'Ce n’est pas ton tour de choisir';
  end if;
  v_props := coalesce(p_etat->'xi'->'propositions', '[]'::jsonb);
  v_comp := coalesce(p_etat->'xi'->'compositions'->p_acteur, '[]'::jsonb);
  v_slot := jsonb_array_length(v_comp);
  v_poste := (emovie_mission3_slots(p_config->>'formation'))[v_slot + 1];
  v_restant := coalesce((p_etat->'xi'->'budgets'->>p_acteur)::numeric, 0);
  v_reserve := (10 - v_slot)
    * coalesce((p_etat->'xi'->>'plancher')::numeric, 1);

  if jsonb_array_length(v_props) = 0 then
    -- Pool compatible épuisé : secours serveur, joueur restant quelconque.
    select * into e from emovie_mission3_joueurs j
     where j.theme = p_config->>'theme'
       and not coalesce(p_etat->'xi'->'pris' @> jsonb_build_array(j.id),
                        false)
     order by (p_config->>'mode' = 'budget') desc,
              case when p_config->>'mode' = 'budget'
                   then j.valeur_jeu end asc, random()
     limit 1;
    if not found then
      raise exception 'Pool XI Mission3 épuisé (seeds mission3-seeds à appliquer ?)';
    end if;
    v_secours := true;
  else
    if not (p_action ? 'choix') or p_action->>'choix' !~ '^[0-9]+$'
       or (p_action->>'choix')::int >= jsonb_array_length(v_props) then
      raise exception 'Choix Mission3 invalide : index de proposition requis';
    end if;
    select * into e from emovie_mission3_joueurs
     where theme = p_config->>'theme'
       and id = v_props->>((p_action->>'choix')::int);
    if not found then
      raise exception 'Proposition Mission3 introuvable';
    end if;
    if coalesce(p_etat->'xi'->'pris' @> jsonb_build_array(e.id), false) then
      raise exception 'Ce joueur est déjà pris';
    end if;
    if p_config->>'mode' = 'budget'
       and e.valeur_jeu > v_restant - v_reserve then
      -- Refusé si une offre abordable existe ; sinon secours serveur.
      if exists (select 1 from emovie_mission3_joueurs j
                  where j.theme = p_config->>'theme'
                    and emovie_mission3_compatible(v_poste, j.poste, j.postes)
                    and not coalesce(p_etat->'xi'->'pris'
                                     @> jsonb_build_array(j.id), false)
                    and j.valeur_jeu <= v_restant - v_reserve) then
        raise exception 'Offre inabordable : budget restant % , réserve %',
          v_restant, v_reserve;
      end if;
      select * into e from emovie_mission3_joueurs j
       where j.theme = p_config->>'theme'
         and emovie_mission3_compatible(v_poste, j.poste, j.postes)
         and not coalesce(p_etat->'xi'->'pris' @> jsonb_build_array(j.id),
                          false)
       order by j.valeur_jeu asc, random() limit 1;
      v_secours := true;
    end if;
  end if;

  v_prix := case when p_config->>'mode' = 'budget'
    then least(e.valeur_jeu, greatest(0, v_restant - v_reserve))
    else e.valeur_jeu end;
  v_entree := jsonb_build_object(
    'slot', v_slot, 'poste', v_poste,
    'label', emovie_mission3_poste_label(v_poste),
    'joueur_id', e.id, 'nom', e.nom, 'nationalite', e.nationalite,
    'poste_principal', e.poste, 'postes', e.postes, 'equipe', e.equipe,
    'participations', e.participations, 'titres', e.titres,
    'buts', e.buts, 'matchs', e.matchs,
    'valeur_jeu', e.valeur_jeu, 'note_jeu', e.note_jeu,
    'prix_paye', v_prix, 'secours', v_secours);
  p_etat := p_etat || jsonb_build_object('xi',
    (p_etat->'xi') || jsonb_build_object(
      'pris', coalesce(p_etat->'xi'->'pris', '[]'::jsonb)
              || jsonb_build_array(e.id),
      'compositions',
        coalesce(p_etat->'xi'->'compositions', '{}'::jsonb)
        || jsonb_build_object(p_acteur, v_comp || jsonb_build_array(v_entree)),
      'budgets', case when p_config->>'mode' = 'budget'
        then coalesce(p_etat->'xi'->'budgets', '{}'::jsonb)
             || jsonb_build_object(p_acteur, v_restant - v_prix)
        else coalesce(p_etat->'xi'->'budgets', '{}'::jsonb) end,
      'dernier_choix', v_entree || jsonb_build_object('par', p_acteur),
      'curseur', coalesce((p_etat->'xi'->>'curseur')::int, 0) + 1,
      'propositions', '[]'::jsonb));
  return emovie_mission3_xi_avancer(p_config, p_joueurs, p_etat);
end $$;

-- Présence de l'appelant : consulter/agir prouve qu'il est là (sert au
-- seuil « forcer »). Ne ressuscite jamais un joueur parti.
create or replace function public.emovie_mission3_presence(p_room uuid)
returns void language sql security definer set search_path = public as $$
  update qiduel_room_players
     set last_seen = now(), connection = 'connecte'
   where room_id = p_room and user_id = auth.uid() and connection <> 'parti'
$$;

-- Transitions automatiques (ligne partie verrouillée par l'appelant ou ici) :
-- départs du salon -> abandonnés ; révélation/continuer culture quand plus
-- aucun présent ne bloque ; tour XI d'un abandonné sauté. Renvoie true si
-- l'état a changé.
create or replace function public.emovie_mission3_transitions(p_room uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  g emovie_mission3_parties;
  v_etat jsonb; v_partis text[]; v_avant jsonb;
begin
  select * into g from emovie_mission3_parties
   where room_id = p_room for update;
  if not found or g.phase not in ('question','revelation','tour') then
    return false;
  end if;
  v_avant := g.etat;
  v_etat := g.etat;
  select coalesce(array_agg(j->>'user_id'), '{}'::text[]) into v_partis
    from jsonb_array_elements(g.joueurs) j
   where not coalesce(v_etat->'abandonnes'
                      @> jsonb_build_array(j->>'user_id'), false)
     and not exists (select 1 from qiduel_room_players p
                      where p.room_id = p_room
                        and p.user_id = (j->>'user_id')::uuid
                        and p.connection <> 'parti');
  if coalesce(array_length(v_partis, 1), 0) > 0 then
    v_etat := v_etat || jsonb_build_object('abandonnes',
      coalesce(v_etat->'abandonnes', '[]'::jsonb) || to_jsonb(v_partis),
      'abandon', jsonb_build_object('par',
        coalesce(v_etat->'abandon'->'par', '[]'::jsonb) || to_jsonb(v_partis),
        'gagnant', case when coalesce(array_length(
          emovie_mission3_actifs(g.joueurs, v_etat
            || jsonb_build_object('abandonnes',
                 coalesce(v_etat->'abandonnes', '[]'::jsonb)
                 || to_jsonb(v_partis))), 1), 0) = 1
          then (emovie_mission3_actifs(g.joueurs, v_etat
            || jsonb_build_object('abandonnes',
                 coalesce(v_etat->'abandonnes', '[]'::jsonb)
                 || to_jsonb(v_partis))))[1] end));
  end if;
  if coalesce(array_length(emovie_mission3_actifs(g.joueurs, v_etat), 1), 0)
     <= 1 then
    if coalesce(array_length(emovie_mission3_actifs(g.joueurs, v_etat), 1), 0)
       = 0 then
      v_etat := v_etat || jsonb_build_object('phase', 'abandon',
        'verdict', jsonb_build_object('gagnant', null::jsonb,
          'gagnants', '[]'::jsonb, 'raison', 'abandon',
          'texte', 'Partie Mission3 abandonnée par tous les joueurs.'));
    elsif g.config->>'jeu' = 'culture' then
      v_etat := v_etat || jsonb_build_object('phase', 'fini',
        'verdict', emovie_mission3_verdict_culture(g.joueurs, v_etat,
                                                   'abandon'));
    else
      v_etat := emovie_mission3_xi_avancer(g.config, g.joueurs, v_etat);
    end if;
  elsif g.config->>'jeu' = 'culture' then
    if v_etat->>'phase' = 'question'
       and emovie_mission3_culture_debloquee(p_room, g.config, g.joueurs,
                                             v_etat) then
      v_etat := emovie_mission3_culture_reveler(g.config, g.joueurs, v_etat);
    elsif v_etat->>'phase' = 'revelation'
       and emovie_mission3_culture_debloquee(p_room, g.config, g.joueurs,
                                             v_etat) then
      v_etat := emovie_mission3_culture_avancer(g.config, g.joueurs, v_etat);
    end if;
  elsif v_etat->'xi'->>'actif' is not null
     and coalesce(v_etat->'abandonnes'
                  @> jsonb_build_array(v_etat->'xi'->>'actif'), false) then
    v_etat := v_etat || jsonb_build_object('xi',
      (v_etat->'xi') || jsonb_build_object(
        'curseur', coalesce((v_etat->'xi'->>'curseur')::int, 0) + 1));
    v_etat := emovie_mission3_xi_avancer(g.config, g.joueurs, v_etat);
  end if;
  if v_etat = v_avant then return false; end if;
  update emovie_mission3_parties
     set phase = v_etat->>'phase', etat = v_etat,
         version = version + 1, updated_at = now()
   where room_id = p_room;
  perform qiduel_touch(p_room);
  return true;
end $$;

-- ---------- Snapshot filtré (secrets jamais exposés avant l'heure) ----------
create or replace function public.emovie_mission3_etat_json(p_room uuid)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  r qiduel_rooms;
  g emovie_mission3_parties;
  v_moi text := auth.uid()::text;
  v_config jsonb; v_liste jsonb := '[]'::jsonb;
  v_culture jsonb := null; v_xi jsonb := null;
  q emovie_mission3_questions;
  v_tour int; v_ordre jsonb; v_rep jsonb; v_indices_vus int;
  v_actif text; v_slot int; v_poste text; v_props jsonb;
begin
  select * into r from qiduel_rooms where id = p_room;
  if not found then raise exception 'Salon introuvable'; end if;
  select * into g from emovie_mission3_parties where room_id = p_room;
  if not found then
    g.config := '{}'::jsonb; g.joueurs := '[]'::jsonb;
    g.etat := '{}'::jsonb; g.phase := 'configuration';
    g.manche := 0; g.version := 0;
  end if;
  v_config := case when g.config ? 'jeu' then g.config else null::jsonb end;

  if g.joueurs = '[]'::jsonb then
    -- Avant démarrage : présents du salon, hôte d'abord.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', p.user_id, 'pseudo', p.pseudo, 'role', p.role,
             'pret', p.ready, 'connexion', p.connection,
             'abandonne', false)
             order by (p.user_id = r.host_user) desc, p.joined_at), '[]'::jsonb)
      into v_liste
      from qiduel_room_players p
     where p.room_id = p_room and p.connection <> 'parti';
    return jsonb_build_object('room_id', p_room,
      'jeu', v_config->>'jeu', 'config', v_config,
      'phase', 'configuration', 'joueurs', v_liste,
      'tour', 0,
      'tours_total', case when v_config->>'jeu' = 'culture'
                          then (v_config->>'manches')::int
                          when v_config->>'jeu' = 'xi' then 11 else 0 end,
      'manche', coalesce(g.manche, 0), 'version', coalesce(g.version, 0),
      'moi', auth.uid(), 'hote', r.host_user,
      'culture', null::jsonb, 'xi', null::jsonb,
      'verdict', null::jsonb, 'abandon', null::jsonb);
  end if;

  v_tour := coalesce((g.etat->>'tour')::int, 0);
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
                                 'parti'),
           'abandonne', coalesce(g.etat->'abandonnes'
                                 @> jsonb_build_array(j->>'user_id'), false))
           order by ord), '[]'::jsonb)
    into v_liste
    from jsonb_array_elements(g.joueurs) with ordinality as t(j, ord);

  if v_config->>'jeu' = 'culture' then
    select * into q from emovie_mission3_questions
     where theme = v_config->>'theme'
       and id = g.etat->'culture'->'questions'->>(v_tour - 1);
    v_ordre := g.etat->'culture'->'choix_ordres'->(v_tour - 1);
    v_rep := g.etat->'culture'->'reponses'->v_moi;
    v_indices_vus := coalesce((v_rep->>'indices_vus')::int,
      case when q.type = 'indices' and jsonb_array_length(q.indices) > 0
           then 1 else 0 end);
    v_culture := jsonb_build_object(
      'theme', q.theme, 'categorie', q.categorie,
      'difficulte', q.difficulte, 'type', q.type,
      -- Question + choix affichés seulement : id, réponse, alias, valeur
      -- et explication restent secrets jusqu'à la révélation.
      'question', case when g.phase in ('question','revelation','fini','abandon')
                       then q.question end,
      'choix', case when q.type in ('qcm','vrai-faux') then
        (select coalesce(jsonb_agg(q.choix->(v::int) order by ord), '[]'::jsonb)
           from jsonb_array_elements_text(coalesce(v_ordre, '[]'::jsonb))
                with ordinality as t(v, ord))
        else '[]'::jsonb end,
      'unite', case when q.type = 'nombre' then q.unite else '' end,
      -- Mes indices seulement, jamais ceux des autres.
      'indices', (select coalesce(jsonb_agg(v order by ord), '[]'::jsonb)
                    from jsonb_array_elements_text(q.indices)
                         with ordinality as t(v, ord)
                   where ord <= v_indices_vus),
      'indices_total', jsonb_array_length(q.indices),
      'indices_vus', v_indices_vus,
      'ouverte_a', g.etat->'culture'->'ouverte_a',
      'temps_reponse', (v_config->>'temps_reponse')::int,
      'repondu', coalesce((select jsonb_object_agg(j->>'user_id',
            coalesce((g.etat->'culture'->'reponses'->(j->>'user_id')
                      ->>'repondu')::boolean, false))
          from jsonb_array_elements(g.joueurs) j), '{}'::jsonb),
      'j_ai_repondu', coalesce((v_rep->>'repondu')::boolean, false),
      'ma_reponse', case when coalesce((v_rep->>'repondu')::boolean, false)
        then v_rep - 'a' - 'repondu' end,
      'scores', coalesce(g.etat->'culture'->'scores', '{}'::jsonb),
      'bonnes', coalesce(g.etat->'culture'->'bonnes', '{}'::jsonb),
      'prets', coalesce(g.etat->'culture'->'prets', '{}'::jsonb),
      'revelation', case when g.phase in ('revelation','fini','abandon')
                         then g.etat->'culture'->'revelation' end,
      'historique', coalesce(g.etat->'culture'->'historique', '[]'::jsonb));
  elsif v_config->>'jeu' = 'xi' then
    v_actif := g.etat->'xi'->>'actif';
    v_slot := coalesce((g.etat->'xi'->>'slot')::int, 0);
    v_poste := g.etat->'xi'->>'poste';
    -- Propositions : joueur actif seulement, pool secret pour les autres.
    if v_actif = v_moi and g.phase = 'tour' then
      select coalesce(jsonb_agg(
        case v_config->>'mode'
          when 'draft' then jsonb_build_object(
            'carte', t.ord - 1, 'joueur_id', e.id, 'nom', e.nom,
            'nationalite', e.nationalite, 'poste', e.poste,
            'postes', e.postes, 'equipe', e.equipe,
            'participations', e.participations, 'titres', e.titres,
            'buts', e.buts, 'matchs', e.matchs,
            'valeur_jeu', e.valeur_jeu, 'note_jeu', e.note_jeu)
          when 'budget' then jsonb_build_object(
            'carte', t.ord - 1, 'nationalite', e.nationalite,
            'participations', e.participations, 'titres', e.titres,
            'buts', e.buts, 'matchs', e.matchs,
            'prix', e.valeur_jeu,
            'abordable', e.valeur_jeu
              <= coalesce((g.etat->'xi'->'budgets'->>v_moi)::numeric, 0)
                 - (10 - v_slot)
                   * coalesce((g.etat->'xi'->>'plancher')::numeric, 1))
          else jsonb_build_object(
            'carte', t.ord - 1, 'nationalite', e.nationalite,
            'participations', e.participations, 'titres', e.titres,
            'buts', e.buts, 'matchs', e.matchs)
        end order by t.ord), '[]'::jsonb)
        into v_props
        from jsonb_array_elements_text(
               coalesce(g.etat->'xi'->'propositions', '[]'::jsonb))
             with ordinality as t(id, ord)
        join emovie_mission3_joueurs e
          on e.theme = v_config->>'theme' and e.id = t.id;
    else
      v_props := null;
    end if;
    v_xi := jsonb_build_object(
      'mode', v_config->>'mode', 'formation', v_config->>'formation',
      'slots', to_jsonb(emovie_mission3_slots(v_config->>'formation')),
      'actif', v_actif, 'mon_tour', coalesce(v_actif = v_moi, false),
      'slot', v_slot, 'poste', v_poste,
      'label', emovie_mission3_poste_label(v_poste),
      'propositions', v_props,
      'secours_possible', g.phase = 'tour' and v_actif = v_moi and (
        jsonb_array_length(coalesce(g.etat->'xi'->'propositions',
                                    '[]'::jsonb)) = 0
        or (v_config->>'mode' = 'budget' and not exists (
              select 1 from emovie_mission3_joueurs e
               where e.theme = v_config->>'theme'
                 and emovie_mission3_compatible(v_poste, e.poste, e.postes)
                 and not coalesce(g.etat->'xi'->'pris'
                                  @> jsonb_build_array(e.id), false)
                 and e.valeur_jeu
                   <= coalesce((g.etat->'xi'->'budgets'->>v_moi)::numeric, 0)
                      - (10 - v_slot)
                        * coalesce((g.etat->'xi'->>'plancher')::numeric, 1)))),
      -- Terrain : compositions publiques progressives, pour tous.
      'compositions', coalesce(g.etat->'xi'->'compositions', '{}'::jsonb),
      'dernier_choix', g.etat->'xi'->'dernier_choix',
      'scores', emovie_mission3_xi_scores(v_config, g.joueurs, g.etat),
      'budget_initial', g.etat->'xi'->'budget_initial',
      'budgets', case when v_config->>'mode' = 'budget'
                      then coalesce(g.etat->'xi'->'budgets', '{}'::jsonb) end,
      'reserve', case when v_config->>'mode' = 'budget'
                      then (10 - v_slot)
                        * coalesce((g.etat->'xi'->>'plancher')::numeric, 1) end,
      'pool_restant', (select count(*) from emovie_mission3_joueurs e
                        where e.theme = v_config->>'theme')
                      - jsonb_array_length(coalesce(g.etat->'xi'->'pris',
                                                    '[]'::jsonb)));
  end if;

  return jsonb_build_object('room_id', p_room,
    'jeu', v_config->>'jeu', 'config', v_config, 'phase', g.phase,
    'joueurs', v_liste, 'tour', v_tour,
    'tours_total', coalesce((g.etat->>'tours_total')::int, 11),
    'manche', g.manche, 'version', g.version,
    'moi', auth.uid(), 'hote', r.host_user,
    'culture', v_culture, 'xi', v_xi,
    'verdict', case when g.phase in ('fini','abandon')
                    then g.etat->'verdict' end,
    'abandon', g.etat->'abandon');
end $$;

-- ---------- RPC publiques (authenticated seulement) ----------

-- L'hôte configure la prochaine partie, avant le démarrage (ou après une
-- partie terminée, pour préparer la revanche). Refusé en cours de partie.
create or replace function public.emovie_mission3_configurer(
  p_room uuid, p_config jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_mission3_parties; v_config jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then
    raise exception 'Action réservée à l’hôte';
  end if;
  if r.game_id <> 'soiree' then
    raise exception 'Ce salon n’est pas un salon Mission3.';
  end if;
  if r.status not in ('lobby','en_cours','en-cours') then
    raise exception 'Salon fermé';
  end if;
  v_config := emovie_mission3_config_valide(p_config);
  insert into emovie_mission3_parties(room_id) values (p_room)
    on conflict (room_id) do nothing;
  select * into g from emovie_mission3_parties
   where room_id = p_room for update;
  if g.phase in ('question','revelation','tour') then
    raise exception 'Partie Mission3 déjà en cours : configuration impossible';
  end if;
  delete from emovie_mission3_actions where room_id = p_room;
  update emovie_mission3_parties
     set config = v_config, phase = 'configuration',
         etat = '{}'::jsonb, joueurs = '[]'::jsonb,
         version = version + 1, updated_at = now()
   where room_id = p_room;
  perform emovie_mission3_presence(p_room);
  perform qiduel_touch(p_room);
  return emovie_mission3_etat_json(p_room);
end $$;

-- L'hôte démarre : Culture 2-8 présents, XI 2-4 présents, invités prêts.
-- p_config null = réutiliser la config posée par configurer (ou celle de
-- la manche précédente pour une revanche).
create or replace function public.emovie_mission3_demarrer(
  p_room uuid, p_config jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r qiduel_rooms; g emovie_mission3_parties;
  v_config jsonb; v_joueurs jsonb; v_presents int; v_invites_prets boolean;
  v_etat jsonb; v_min int; v_max int;
  v_questions jsonb; v_ordres jsonb; qid text; v_choix jsonb;
  v_slots text[]; v_seq jsonb; v_base text[]; manche_slot int; u text;
  v_plancher numeric; v_note_max numeric; v_budget numeric; v_poste text;
  v_occ int; v_dispo int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found or r.host_user <> auth.uid() then
    raise exception 'Action réservée à l’hôte';
  end if;
  if r.game_id <> 'soiree' then
    raise exception 'Ce salon n’est pas un salon Mission3.';
  end if;
  if r.status not in ('lobby','en_cours','en-cours') then
    raise exception 'Salon fermé';
  end if;
  insert into emovie_mission3_parties(room_id) values (p_room)
    on conflict (room_id) do nothing;
  select * into g from emovie_mission3_parties
   where room_id = p_room for update;
  if g.phase in ('question','revelation','tour') then
    raise exception 'Partie Mission3 déjà en cours';
  end if;
  if p_config is not null then
    v_config := emovie_mission3_config_valide(p_config);
  elsif g.config ? 'jeu' then
    v_config := g.config;
  else
    raise exception 'Configure d’abord la partie Mission3';
  end if;
  select count(*),
         coalesce(bool_and(p.ready) filter (where p.user_id <> r.host_user),
                  false)
    into v_presents, v_invites_prets
    from qiduel_room_players p
   where p.room_id = p_room and p.connection <> 'parti';
  v_min := 2;
  v_max := case when v_config->>'jeu' = 'culture' then 8 else 4 end;
  if v_presents < v_min or v_presents > v_max then
    raise exception 'Mission3 % se joue à %-% joueurs présents (actuellement %)',
      v_config->>'jeu', v_min, v_max, v_presents;
  end if;
  if not v_invites_prets then
    raise exception 'Tous les invités doivent être prêts avant le démarrage';
  end if;
  select jsonb_agg(jsonb_build_object('user_id', p.user_id,
             'pseudo', p.pseudo,
             'role', case when p.user_id = r.host_user then 'hote'
                          else 'joueur' end)
             order by (p.user_id = r.host_user) desc, p.joined_at)
    into v_joueurs
    from qiduel_room_players p
   where p.room_id = p_room and p.connection <> 'parti';

  if v_config->>'jeu' = 'culture' then
    select coalesce(jsonb_agg(id order by tri), '[]'::jsonb) into v_questions
      from (select qq.id,
              case when (v_config->>'progressive')::boolean
                   then qq.difficulte else 0 end as tri,
              random() as alea
              from emovie_mission3_questions qq
             where qq.theme = v_config->>'theme'
               and ((v_config->>'difficulte')::int = 0
                    or qq.difficulte = (v_config->>'difficulte')::int)
               and (v_config->'types' is null
                    or v_config->'types' = 'null'::jsonb
                    or v_config->'types' @> jsonb_build_array(qq.type))
             order by tri, alea
             limit (v_config->>'manches')::int) s;
    if jsonb_array_length(v_questions) < (v_config->>'manches')::int then
      raise exception 'Questions Mission3 insuffisantes pour ce thème/filtre (seeds mission3-seeds à appliquer ?)';
    end if;
    -- Ordre d'affichage des choix mélangé par question (position de la
    -- bonne réponse non déductible du pack client).
    v_ordres := '[]'::jsonb;
    for qid in select value from jsonb_array_elements_text(v_questions) loop
      select choix into v_choix from emovie_mission3_questions
       where theme = v_config->>'theme' and id = qid;
      v_ordres := v_ordres || jsonb_build_array(coalesce(
        (select jsonb_agg(i order by random())
           from generate_series(0, jsonb_array_length(v_choix) - 1) i),
        '[]'::jsonb));
    end loop;
    v_etat := jsonb_build_object(
      'phase', 'question', 'tour', 1,
      'tours_total', (v_config->>'manches')::int,
      'abandonnes', '[]'::jsonb,
      'culture', jsonb_build_object(
        'questions', v_questions, 'choix_ordres', v_ordres,
        'reponses', '{}'::jsonb, 'scores',
          (select jsonb_object_agg(j->>'user_id', 0)
             from jsonb_array_elements(v_joueurs) j),
        'bonnes',
          (select jsonb_object_agg(j->>'user_id', 0)
             from jsonb_array_elements(v_joueurs) j),
        'revelation', null::jsonb, 'historique', '[]'::jsonb,
        'prets', '{}'::jsonb, 'ouverte_a', now()),
      'xi', null::jsonb, 'verdict', null::jsonb, 'abandon', null::jsonb);
  else
    v_slots := emovie_mission3_slots(v_config->>'formation');
    -- Chaque poste doit couvrir ses occurrences pour tous les participants
    -- (exclusivité), avec une marge d'offres.
    for v_poste, v_occ in
      select s, count(*) from unnest(v_slots) s group by s
    loop
      select count(*) into v_dispo from emovie_mission3_joueurs e
       where e.theme = v_config->>'theme'
         and emovie_mission3_compatible(v_poste, e.poste, e.postes);
      if v_dispo < v_occ * v_presents then
        raise exception 'Pool XI Mission3 insuffisant au poste % (% joueurs, % requis ; seeds mission3-seeds à appliquer ?)',
          v_poste, v_dispo, v_occ * v_presents;
      end if;
    end loop;
    select min(valeur_jeu), max(note_jeu) into v_plancher, v_note_max
      from emovie_mission3_joueurs where theme = v_config->>'theme';
    v_budget := null;
    if v_config->>'mode' = 'budget' then
      if v_config->'budget' is not null
         and v_config->'budget' <> 'null'::jsonb then
        v_budget := (v_config->>'budget')::numeric;
      else
        -- Défaut serveur : 11 x médiane valeurJeu x 1,15, arrondi à 10.
        select greatest(11 * v_plancher,
                 round(11 * percentile_cont(0.5)
                       within group (order by valeur_jeu) * 1.15 / 10) * 10)
          into v_budget
          from emovie_mission3_joueurs where theme = v_config->>'theme';
        v_config := v_config || jsonb_build_object('budget', v_budget);
      end if;
      if v_budget < 11 * v_plancher then
        raise exception 'Budget Mission3 trop faible : minimum % pour ce thème',
          11 * v_plancher;
      end if;
    end if;
    -- Séquence serpent : slots 1..11, ordre inversé une manche sur deux.
    select array_agg(j->>'user_id' order by ord) into v_base
      from jsonb_array_elements(v_joueurs) with ordinality as t(j, ord);
    v_seq := '[]'::jsonb;
    for manche_slot in 0..10 loop
      if manche_slot % 2 = 0 then
        foreach u in array v_base loop
          v_seq := v_seq || jsonb_build_array(u);
        end loop;
      else
        for i in reverse array_length(v_base, 1)..1 loop
          v_seq := v_seq || jsonb_build_array(v_base[i]);
        end loop;
      end if;
    end loop;
    v_etat := jsonb_build_object(
      'phase', 'tour', 'tour', 1, 'tours_total', 11,
      'abandonnes', '[]'::jsonb, 'culture', null::jsonb,
      'xi', jsonb_build_object(
        'sequence', v_seq, 'curseur', 0, 'actif', v_seq->>0,
        'slot', 0, 'poste', v_slots[1], 'propositions', '[]'::jsonb,
        'pris', '[]'::jsonb,
        'compositions', (select jsonb_object_agg(j->>'user_id', '[]'::jsonb)
                           from jsonb_array_elements(v_joueurs) j),
        'budgets', case when v_config->>'mode' = 'budget'
          then (select jsonb_object_agg(j->>'user_id', v_budget)
                  from jsonb_array_elements(v_joueurs) j)
          else '{}'::jsonb end,
        'budget_initial', v_budget, 'plancher', v_plancher,
        'note_max', v_note_max, 'dernier_choix', null::jsonb),
      'verdict', null::jsonb, 'abandon', null::jsonb);
    v_etat := emovie_mission3_xi_propositions(v_config, v_etat);
  end if;

  delete from emovie_mission3_actions where room_id = p_room;
  update emovie_mission3_parties
     set config = v_config, phase = v_etat->>'phase', etat = v_etat,
         joueurs = v_joueurs, manche = manche + 1,
         version = version + 1, updated_at = now()
   where room_id = p_room;
  perform emovie_mission3_presence(p_room);
  perform qiduel_system_msg(p_room,
    'Mission3 online démarrée (' || (v_config->>'jeu') || ', '
    || (v_config->>'theme') || ', ' || v_presents || ' joueurs)');
  perform qiduel_touch(p_room);
  return emovie_mission3_etat_json(p_room);
end $$;

-- État filtré pour un membre du salon (intrus refusé). Déclenche les
-- transitions automatiques (départs, révélation si plus aucun présent ne
-- bloque). C'est aussi la reconnexion : même état, secrets préservés.
create or replace function public.emovie_mission3_etat(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not qiduel_is_member(p_room) then
    raise exception 'Salon introuvable';
  end if;
  perform emovie_mission3_presence(p_room);
  perform emovie_mission3_transitions(p_room);
  return emovie_mission3_etat_json(p_room);
end $$;

-- Action de jeu idempotente par utilisateur (action_id). Types : reponse,
-- indice, continuer, choix, abandonner, forcer (hôte seulement, à la place
-- des participants en attente absents/silencieux ; voir en-tête).
create or replace function public.emovie_mission3_agir(
  p_room uuid, p_action jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r qiduel_rooms; g emovie_mission3_parties;
  v_action_id text; v_type text; v_etat jsonb;
  v_seuil int; v_actifs text[]; v_cibles text[]; v_cible text;
  v_sous jsonb; v_props jsonb; v_choix int;
  v_phase_initiale text; v_tour_initial int;
begin
  if auth.uid() is null or not qiduel_is_member(p_room) then
    raise exception 'Salon introuvable';
  end if;
  if p_action is null or jsonb_typeof(p_action) <> 'object' then
    raise exception 'Action Mission3 invalide';
  end if;
  v_action_id := p_action->>'action_id';
  if v_action_id is null or char_length(v_action_id) not between 1 and 128 then
    raise exception 'action_id requis (1 à 128 caractères)';
  end if;
  v_type := p_action->>'type';
  if v_type not in ('reponse','repondre','indice','continuer','choix',
                    'choisir','abandonner','forcer') then
    raise exception 'Action Mission3 inconnue : %', coalesce(v_type, '(vide)');
  end if;
  perform emovie_mission3_presence(p_room);
  select * into g from emovie_mission3_parties
   where room_id = p_room for update;
  if not found then
    raise exception 'Aucune partie Mission3 dans ce salon';
  end if;
  v_phase_initiale := g.phase;
  v_tour_initial := coalesce((g.etat->>'tour')::int, 0);
  perform emovie_mission3_transitions(p_room);
  if v_type = 'forcer' then
    -- Si la transition automatique (absents qui ne bloquent plus) a déjà
    -- fait avancer la partie, ne pas forcer la phase suivante par surprise :
    -- renvoyer l'état, action_id non consommée, l'hôte peut re-forcer.
    select * into g from emovie_mission3_parties where room_id = p_room;
    if g.phase <> v_phase_initiale
       or coalesce((g.etat->>'tour')::int, 0) <> v_tour_initial then
      return emovie_mission3_etat_json(p_room);
    end if;
  end if;
  -- Idempotence par utilisateur : même action_id déjà appliquée cette
  -- manche = état actuel, sans rejouer.
  if exists (select 1 from emovie_mission3_actions
              where room_id = p_room and user_id = auth.uid()
                and action_id = v_action_id) then
    return emovie_mission3_etat_json(p_room);
  end if;
  select * into g from emovie_mission3_parties
   where room_id = p_room for update;
  if g.phase not in ('question','revelation','tour') then
    raise exception 'Aucune partie Mission3 en cours';
  end if;
  v_etat := g.etat;
  v_actifs := emovie_mission3_actifs(g.joueurs, v_etat);

  if v_type = 'forcer' then
    select * into r from qiduel_rooms where id = p_room;
    if r.host_user <> auth.uid() then
      raise exception 'Action réservée à l’hôte';
    end if;
    v_seuil := emovie_mission3_seuil(g.config);
    -- Cibles : celles en attente dans la phase courante.
    if g.config->>'jeu' = 'culture' and g.phase = 'question' then
      select coalesce(array_agg(u), '{}'::text[]) into v_cibles
        from unnest(v_actifs) u
       where not coalesce((v_etat->'culture'->'reponses'->u->>'repondu')
                          ::boolean, false);
    elsif g.config->>'jeu' = 'culture' and g.phase = 'revelation' then
      select coalesce(array_agg(u), '{}'::text[]) into v_cibles
        from unnest(v_actifs) u
       where not coalesce((v_etat->'culture'->'prets'->>u)::boolean, false);
    elsif g.config->>'jeu' = 'xi' and g.phase = 'tour' then
      v_cibles := array[v_etat->'xi'->>'actif'];
    else
      v_cibles := '{}'::text[];
    end if;
    if p_action ? 'cible' and p_action->>'cible' is not null then
      if not (p_action->>'cible' = any (v_cibles)) then
        raise exception 'Rien à forcer pour ce joueur dans cette phase';
      end if;
      v_cibles := array[p_action->>'cible'];
    end if;
    v_cibles := array(select u from unnest(v_cibles) u
                       where u <> auth.uid()::text);
    if coalesce(array_length(v_cibles, 1), 0) = 0 then
      raise exception 'Rien à forcer dans cette phase';
    end if;
    foreach v_cible in array v_cibles loop
      if not emovie_mission3_forcable(p_room, v_cible, v_seuil,
                                      g.updated_at) then
        raise exception 'Un joueur en attente est encore présent : forcer impossible';
      end if;
    end loop;
    v_phase_initiale := v_etat->>'phase';
    v_tour_initial := coalesce((v_etat->>'tour')::int, 0);
    foreach v_cible in array v_cibles loop
      -- Ne jamais déborder sur la phase/manche suivante (ex. forcer les
      -- réponses ne doit pas enchaîner sur les « continuer »).
      exit when v_etat->>'phase' <> v_phase_initiale
             or coalesce((v_etat->>'tour')::int, 0) <> v_tour_initial;
      if g.config->>'jeu' = 'culture' and v_etat->>'phase' = 'question' then
        -- Réponse vide forcée (0 point, marquée répondue).
        v_etat := v_etat || jsonb_build_object('culture',
          (v_etat->'culture') || jsonb_build_object('reponses',
            coalesce(v_etat->'culture'->'reponses', '{}'::jsonb)
            || jsonb_build_object(v_cible,
                 coalesce(v_etat->'culture'->'reponses'->v_cible,
                          '{}'::jsonb)
                 || jsonb_build_object('repondu', true, 'a', now(),
                                       'forcee', true))));
        if emovie_mission3_culture_debloquee(p_room, g.config, g.joueurs,
                                             v_etat) then
          v_etat := emovie_mission3_culture_reveler(g.config, g.joueurs,
                                                    v_etat);
        end if;
      elsif g.config->>'jeu' = 'culture'
            and v_etat->>'phase' = 'revelation' then
        v_etat := emovie_mission3_appliquer(p_room, g.config, g.joueurs,
          v_etat, v_cible, jsonb_build_object('type', 'continuer'));
      elsif g.config->>'jeu' = 'xi' and v_etat->>'phase' = 'tour'
            and v_etat->'xi'->>'actif' = v_cible then
        v_props := coalesce(v_etat->'xi'->'propositions', '[]'::jsonb);
        if jsonb_array_length(v_props) = 0 then
          v_choix := 0;  -- secours serveur dans appliquer
        elsif g.config->>'mode' = 'budget' then
          select (ord - 1)::int into v_choix
            from jsonb_array_elements_text(v_props)
                 with ordinality as t(id, ord)
            join emovie_mission3_joueurs e
              on e.theme = g.config->>'theme' and e.id = t.id
           where e.valeur_jeu
               <= coalesce((v_etat->'xi'->'budgets'->>v_cible)::numeric, 0)
                  - (10 - coalesce((v_etat->'xi'->>'slot')::int, 0))
                    * coalesce((v_etat->'xi'->>'plancher')::numeric, 1)
           order by random() limit 1;
          v_choix := coalesce(v_choix, 0);  -- sinon secours dans appliquer
        else
          v_choix := floor(random() * jsonb_array_length(v_props))::int;
        end if;
        v_etat := emovie_mission3_appliquer(p_room, g.config, g.joueurs,
          v_etat, v_cible,
          jsonb_build_object('type', 'choix', 'choix', v_choix));
      end if;
    end loop;
  else
    v_etat := emovie_mission3_appliquer(p_room, g.config, g.joueurs,
      v_etat, auth.uid()::text, p_action);
  end if;

  insert into emovie_mission3_actions(room_id, user_id, action_id)
  values (p_room, auth.uid(), v_action_id);
  update emovie_mission3_parties
     set phase = v_etat->>'phase', etat = v_etat,
         version = version + 1, updated_at = now()
   where room_id = p_room;
  perform qiduel_touch(p_room);
  return emovie_mission3_etat_json(p_room);
end $$;

-- ---------- Droits : RPC publiques aux connectés, helpers fermés ----------
revoke all on function
  public.emovie_mission3_config_valide(jsonb),
  public.emovie_mission3_slots(text),
  public.emovie_mission3_poste_label(text),
  public.emovie_mission3_compatible(text, text, jsonb),
  public.emovie_mission3_normaliser(text),
  public.emovie_mission3_actifs(jsonb, jsonb),
  public.emovie_mission3_seuil(jsonb),
  public.emovie_mission3_present(uuid, text, int),
  public.emovie_mission3_forcable(uuid, text, int, timestamptz),
  public.emovie_mission3_culture_reveler(jsonb, jsonb, jsonb),
  public.emovie_mission3_verdict_culture(jsonb, jsonb, text),
  public.emovie_mission3_culture_avancer(jsonb, jsonb, jsonb),
  public.emovie_mission3_alchimie(jsonb),
  public.emovie_mission3_xi_scores(jsonb, jsonb, jsonb),
  public.emovie_mission3_verdict_xi(jsonb, jsonb, jsonb, text),
  public.emovie_mission3_xi_propositions(jsonb, jsonb),
  public.emovie_mission3_xi_avancer(jsonb, jsonb, jsonb),
  public.emovie_mission3_culture_debloquee(uuid, jsonb, jsonb, jsonb),
  public.emovie_mission3_appliquer(uuid, jsonb, jsonb, jsonb, text, jsonb),
  public.emovie_mission3_presence(uuid),
  public.emovie_mission3_transitions(uuid),
  public.emovie_mission3_etat_json(uuid)
  from public, anon, authenticated;
revoke all on function
  public.emovie_mission3_configurer(uuid, jsonb),
  public.emovie_mission3_demarrer(uuid, jsonb),
  public.emovie_mission3_etat(uuid),
  public.emovie_mission3_agir(uuid, jsonb)
  from public, anon;
grant execute on function
  public.emovie_mission3_configurer(uuid, jsonb),
  public.emovie_mission3_demarrer(uuid, jsonb),
  public.emovie_mission3_etat(uuid),
  public.emovie_mission3_agir(uuid, jsonb)
  to authenticated;

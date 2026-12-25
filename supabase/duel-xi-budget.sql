-- eMovie : The Game — Duel online XI Budget Ligue des champions (extension).
-- À appliquer APRÈS schema.sql, supabase/duel.sql PUIS les seeds
-- supabase/duel-seeds/partie-01.sql … partie-09.sql, dans cet ordre.
-- Idempotent : réapplicable sans perte (add column if not exists,
-- create or replace, synchronisation du drapeau ldc par nom).
-- ⚠️ Ordre impératif : ce fichier remplace plusieurs fonctions de
-- duel.sql (config, tirage, appliquer, état, démarrer, agir). Réappliquer
-- duel.sql APRÈS celui-ci écraserait l'extension Budget en silence :
-- toujours réappliquer duel-xi-budget.sql en dernier.
--
-- Même patron que le XI Budget local (app/soiree.js, xiBudget) :
--   config {jeu:'xi', mode:'budget', budget:900}  (budget configurable
--   par l'hôte, entier 100..2000 M€, défaut 900 ; mode absent ou
--   'classique' = XI à l'aveugle actuel, inchangé ; Zéro inchangé).
--   Pool Ligue des champions seulement : les 155 joueurs du pack XI
--   présents dans le pack Loto Foot LDC (app/loto-foot-data.js), marqués
--   par la colonne emovie_xi_entites.ldc synchronisée ci-dessous.
--   4 cartes anonymes {valeur, annee} par tour, bandes adaptées à la
--   distribution LDC ([0,20) [20,45) [45,80) [80,infini), complétées au
--   hasard si une bande est vide), choix simultanés secrets.
--   Budgets déduits côté serveur à la révélation seulement (jamais au
--   choix : le budget adverse ne bouge pas avant la révélation, aucun
--   indice sur la carte choisie). Réserve : garder au moins 1 M€ par
--   poste restant après celui-ci, comme le local.
--   Offres impossibles (aucune des 4 cartes abordable pour un joueur) :
--   secours serveur, comme le local — l'identité de la carte la moins
--   chère des 4, payée au prix du budget disponible
--   (restant - réserve, toujours >= 1 par l'invariant de réserve),
--   entrée marquée secours:true avec valeur_carte d'origine.
--   Doublons interdits : les 4 cartes révélées d'un tour sont exclues
--   des tours suivants (vus), donc aucun joueur en double dans un XI.
--   Les 2 joueurs peuvent choisir la même carte le même tour (choix
--   simultanés secrets : impossible à départager équitablement, même
--   règle que le XI classique et le local).
--   Score : score Ligue des champions du total dépensé + alchimie
--   (même formule que le local : min(10, 2 par club en double
--   + 1 par pays en double), plafond 100 après addition).
--   Verdict Budget : score, puis valeur totale, puis budget restant
--   le plus grand (économie), sinon égalité.
-- État filtré : xi.mode, xi.budget, xi.budgets {uid:restant},
-- xi.depenses {uid:dépensé}, xi.reserve, xi.mon_secours,
-- xi.cartes[].abordable (pour l'appelant seulement). Aucun secret
-- nouveau : identités et choix adverses restent cachés jusqu'à la
-- révélation, budgets figés pendant la phase choix.

-- ---------- Pool Ligue des champions ----------
alter table public.emovie_xi_entites
  add column if not exists ldc boolean not null default false;
create index if not exists emovie_xi_entites_ldc_poste
  on public.emovie_xi_entites (poste) where ldc;
-- Synchronisation exacte du pool LDC (155 noms, intersection pack XI ×
-- pack Loto Foot LDC au 2026-12-25) : idempotente, ne supprime rien.
-- Si les seeds duel-seeds n'ont pas encore été appliqués, ce bloc ne
-- marque rien et le démarrage Budget échouera proprement
-- (« Pool XI Budget insuffisant ») : réappliquer ce fichier après seeds.
update public.emovie_xi_entites
   set ldc = (nom in (
    'Simon Mignolet', 'Lukas Hradecky', 'Manuel Neuer', 'Jan Oblak',
    'André Onana', 'Mike Maignan', 'Alisson', 'Marc-André ter Stegen',
    'Emiliano Martínez', 'Thibaut Courtois', 'Ederson', 'Gianluigi Donnarumma',
    'David de Gea', 'Gregor Kobel', 'Kieran Tierney', 'Raphaël Guerreiro',
    'Robin Gosens', 'Andrew Robertson', 'Lucas Digne', 'Ryan Sessegnon',
    'Luke Shaw', 'Federico Dimarco', 'Ben Chilwell', 'Jordi Alba',
    'Oleksandr Zinchenko', 'Alex Sandro', 'Lucas Hernández', 'Alphonso Davies',
    'Nuno Mendes', 'Theo Hernández', 'Stefan Savic', 'Sergio Ramos',
    'Takehiro Tomiyasu', 'Willi Orbán', 'Antonio Rüdiger', 'Ben Davies',
    'César Azpilicueta', 'Rúben Dias', 'David Alaba', 'Thiago Silva',
    'Harry Maguire', 'Andreas Christensen', 'Virgil van Dijk', 'Dayot Upamecano',
    'Ibrahima Konaté', 'Stefan de Vrij', 'Davinson Sánchez', 'Pau Torres',
    'Éder Militão', 'Alessandro Bastoni', 'Matthijs de Ligt', 'Trent Alexander-Arnold',
    'Pedro Porro', 'Alessandro Florenzi', 'Wilfried Singo', 'Marcos Llorente',
    'Matty Cash', 'Sergiño Dest', 'Konrad Laimer', 'Lutsharel Geertruida',
    'Kyle Walker', 'Matteo Darmian', 'Jurriën Timber', 'Achraf Hakimi',
    'Jules Koundé', 'Reece James', 'Daniel Carvajal', 'João Cancelo',
    'Marcelo Brozović', 'Wataru Endo', 'Ethan Ampadu', 'Idrissa Gueye',
    'Denis Zakaria', 'Amadou Onana', 'Sergio Busquets', 'Geoffrey Kondogbia',
    'Fabinho', 'Jordan Henderson', 'Pierre-Emile Højbjerg', 'N''Golo Kanté',
    'Joshua Kimmich', 'Sandro Tonali', 'Leandro Paredes', 'Vitinha',
    'Granit Xhaka', 'Rodri', 'Federico Valverde', 'Fred',
    'Luka Modrić', 'Georginio Wijnaldum', 'Fabián Ruiz', 'Scott McTominay',
    'Rodrigo De Paul', 'Adrien Rabiot', 'John McGinn', 'Renato Sanches',
    'Henrikh Mkhitaryan', 'Ross Barkley', 'Exequiel Palacios', 'Mikel Merino',
    'Paul Pogba', 'Marcel Sabitzer', 'İlkay Gündoğan', 'Pape Matar Sarr',
    'Mateo Kovacic', 'Eduardo Camavinga', 'Arthur Melo', 'Frenkie de Jong',
    'Ismaël Gharbi', 'Yannick Carrasco', 'Vinicius Junior', 'Emil Forsberg',
    'Ante Rebić', 'Raphinha', 'Jérémy Doku', 'Kingsley Coman',
    'Gabriel Martinelli', 'Leandro Trossard', 'Jadon Sancho', 'Rafael Leão',
    'Luis Díaz', 'Diogo Jota', 'Jack Grealish', 'Sadio Mané',
    'Khvicha Kvaratskhelia', 'Heung-min Son', 'Anthony Gordon', 'Bradley Barcola',
    'Ivan Perišić', 'Hirving Lozano', 'Victor Osimhen', 'Cristiano Ronaldo',
    'Karim Benzema', 'Mateo Retegui', 'Roberto Firmino', 'Anthony Martial',
    'Álvaro Morata', 'Harry Kane', 'Kylian Mbappé', 'Robert Lewandowski',
    'Timo Werner', 'Ferran Torres', 'Luis Suárez', 'Ousmane Dembélé',
    'Dušan Tadić', 'Brahim Díaz', 'Vaclav Cerny', 'Oscar Bobb',
    'Andreas Skov Olsen', 'Yankuba Minteh', 'Raheem Sterling', 'Federico Bernardeschi',
    'Federico Chiesa', 'Leroy Sané', 'Anthony Elanga'
  ));
do $$
begin
  if (select count(*) from public.emovie_xi_entites where ldc) = 0 then
    raise notice 'XI Budget : aucun joueur LDC marqué (seeds duel-seeds à appliquer, puis réappliquer duel-xi-budget.sql)';
  end if;
end $$;

-- ---------- Config : mode + budget ----------
-- Normalise/valide la config ; remplace la version de duel.sql.
-- Rétrocompatible : config sans mode = 'classique', budget null.
-- La config normalisée se revalide telle quelle (revanche) :
-- {jeu:'xi',univers:'football',tours:11,mode:'classique',budget:null}
-- et {…,mode:'budget',budget:900} sont acceptées.
create or replace function public.emovie_duel_config_valide(p_config jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_jeu text := 'xi';
  v_univers text := 'football';
  v_tours int := 3;
  v_mode text := 'classique';
  v_budget int := null;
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
    -- XI normalise tours à 11 : la config normalisée (revanche) doit se
    -- revalider, donc 11 est accepté pour le XI (duel.sql le rejetait).
    if p_config->>'tours' ~ '^[0-9]+$'
       and (p_config->>'tours')::int between 1
           and (case when v_jeu = 'xi' then 11 else 10 end)
      then v_tours := (p_config->>'tours')::int;
    else raise exception 'Config Duel invalide : tours entier entre 1 et 10'; end if;
  end if;
  if p_config ? 'mode' then
    if p_config->>'mode' in ('classique','budget')
      then v_mode := p_config->>'mode';
    else raise exception 'Config Duel invalide : mode classique ou budget'; end if;
  end if;
  if (p_config ? 'budget') and jsonb_typeof(p_config->'budget') <> 'null' then
    if p_config->>'budget' ~ '^[0-9]+$'
       and (p_config->>'budget')::int between 100 and 2000
      then v_budget := (p_config->>'budget')::int;
    else raise exception 'Config Duel invalide : budget entier entre 100 et 2000'; end if;
  end if;
  if v_jeu = 'xi' then
    if v_univers <> 'football' then
      raise exception 'XI à l’aveugle : football seulement';
    end if;
    v_tours := 11;  -- 11 postes 4-3-3, comme le jeu local
  end if;
  if v_mode = 'budget' then
    if v_jeu <> 'xi' then
      raise exception 'Mode Budget : XI football seulement';
    end if;
    v_budget := coalesce(v_budget, 900);  -- défaut local
  elsif v_budget is not null then
    raise exception 'Config Duel invalide : budget seulement en mode budget';
  end if;
  return jsonb_build_object('jeu', v_jeu, 'univers', v_univers,
    'tours', v_tours, 'mode', v_mode, 'budget', v_budget);
end $$;

-- ---------- Tirage : pool LDC + bandes Budget ----------
-- Surcharge de emovie_duel_tirer_cartes(tour, vus) : p_ldc vrai =
-- pool Ligue des champions seulement et bandes adaptées à sa
-- distribution (valeurs LDC : médiane 42 M€, max 200, presque rien
-- sous 6 M€, les bandes classiques y seraient vides).
create or replace function public.emovie_duel_tirer_cartes(
  p_tour int, p_vus jsonb, p_ldc boolean)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_poste text := emovie_duel_poste(p_tour);
  v_vus text[];
  v_choisis text[] := '{}';
  v_id text;
  b int;
  v_bas numeric[] := case when p_ldc then array[0, 20, 45, 80]
                          else array[0, 6, 16, 42] end;
  v_haut numeric[] := case when p_ldc then array[20, 45, 80, null]
                           else array[6, 16, 42, null] end;
begin
  select coalesce(array_agg(x), '{}'::text[]) into v_vus
    from jsonb_array_elements_text(coalesce(p_vus, '[]'::jsonb)) as x;
  for b in 1..4 loop
    select e.id into v_id
      from emovie_xi_entites e
     where e.poste = v_poste
       and (not p_ldc or e.ldc)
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
       and (not p_ldc or e.ldc)
       and not (e.id = any (v_vus))
       and not (e.id = any (v_choisis))
     order by random()
     limit 1;
    if v_id is null then
      raise exception 'Pool XI % insuffisant au poste % (seed duel-seeds à appliquer ?)',
        case when p_ldc then 'Budget LDC' else '' end, v_poste;
    end if;
    v_choisis := v_choisis || v_id;
  end loop;
  return (select coalesce(jsonb_agg(id order by random()), '[]'::jsonb)
            from unnest(v_choisis) as id);
end $$;

-- Entrée de composition/révélation XI : remplace la version de duel.sql
-- en ajoutant pays (requis par l'alchimie, additif pour le client).
create or replace function public.emovie_duel_entree_xi(
  p_id text, p_tour int, p_carte int)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nom', e.nom, 'club', e.club, 'pays', e.pays,
           'valeur', e.valeur, 'annee', e.annee, 'poste', e.poste,
           'label', emovie_duel_poste_label(p_tour), 'carte', p_carte)
    from emovie_xi_entites e
   where e.id = p_id
$$;

-- Alchimie Budget, même formule que le local : clubs en double x2,
-- pays en double x1, plafond 10. Composition partielle acceptée
-- (score provisoire en cours de partie, comme le total).
create or replace function public.emovie_duel_alchimie_xi(
  p_composition jsonb)
returns int language sql immutable set search_path = public as $$
  select least(10,
    2 * (select count(*) from (
           select x->>'club' from jsonb_array_elements(
             coalesce(p_composition, '[]'::jsonb)) x
            group by 1 having count(*) > 1) c)
    + (select count(*) from (
           select x->>'pays' from jsonb_array_elements(
             coalesce(p_composition, '[]'::jsonb)) x
            where x->>'pays' is not null
            group by 1 having count(*) > 1) p))::int
$$;

-- Scores XI {uid:{total,score[,alchimie,budget_restant,depense]}}.
-- Mode Budget : score = min(100, score LDC du total dépensé + alchimie).
-- Mode classique : forme historique {total,score} inchangée.
create or replace function public.emovie_duel_scores_xi(
  p_joueurs jsonb, p_compositions jsonb, p_config jsonb, p_budgets jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_scores jsonb := '{}'::jsonb;
  v_budget_mode boolean :=
    coalesce(p_config->>'mode', 'classique') = 'budget';
  j jsonb; v_total numeric; v_alchimie int; v_restant numeric;
begin
  for j in select value from jsonb_array_elements(p_joueurs) loop
    select coalesce(sum((x->>'valeur')::numeric), 0) into v_total
      from jsonb_array_elements(
             coalesce(p_compositions->(j->>'user_id'), '[]'::jsonb)) x;
    if v_budget_mode then
      v_alchimie := emovie_duel_alchimie_xi(
        coalesce(p_compositions->(j->>'user_id'), '[]'::jsonb));
      v_restant := coalesce((p_budgets->>(j->>'user_id'))::numeric,
                            (p_config->>'budget')::numeric);
      v_scores := v_scores || jsonb_build_object(j->>'user_id',
        jsonb_build_object('total', v_total,
          'score', least(100, emovie_duel_score_xi(v_total) + v_alchimie),
          'alchimie', v_alchimie,
          'budget_restant', v_restant,
          'depense', (p_config->>'budget')::numeric - v_restant));
    else
      v_scores := v_scores || jsonb_build_object(j->>'user_id',
        jsonb_build_object('total', v_total,
          'score', emovie_duel_score_xi(v_total)));
    end if;
  end loop;
  return v_scores;
end $$;

-- Verdict XI Budget : score (alchimie incluse), puis valeur totale,
-- puis budget restant le plus grand, sinon égalité.
-- Mode classique : délègue au verdict historique de duel.sql.
create or replace function public.emovie_duel_verdict_xi(
  p_joueurs jsonb, p_scores jsonb, p_config jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  u1 text := p_joueurs->0->>'user_id';
  u2 text := p_joueurs->1->>'user_id';
  s1 int := (p_scores->u1->>'score')::int;
  s2 int := (p_scores->u2->>'score')::int;
  t1 numeric := (p_scores->u1->>'total')::numeric;
  t2 numeric := (p_scores->u2->>'total')::numeric;
  r1 numeric := coalesce((p_scores->u1->>'budget_restant')::numeric, 0);
  r2 numeric := coalesce((p_scores->u2->>'budget_restant')::numeric, 0);
  v_gagnant text; v_raison text;
begin
  if coalesce(p_config->>'mode', 'classique') <> 'budget' then
    return emovie_duel_verdict_xi(p_joueurs, p_scores);
  end if;
  if s1 <> s2 then
    v_gagnant := case when s1 > s2 then u1 else u2 end; v_raison := 'score';
  elsif t1 <> t2 then
    v_gagnant := case when t1 > t2 then u1 else u2 end; v_raison := 'total';
  elsif r1 <> r2 then
    v_gagnant := case when r1 > r2 then u1 else u2 end; v_raison := 'budget';
  else
    v_gagnant := null; v_raison := 'egalite';
  end if;
  return jsonb_build_object('gagnant', v_gagnant, 'raison', v_raison,
    'texte', case
      when v_gagnant is null
        then 'Égalité parfaite : même score, même valeur totale, même budget restant. Revanche obligatoire.'
      when v_raison = 'score'
        then (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
               where j->>'user_id' = v_gagnant)
             || ' gagne au score Ligue des champions, alchimie incluse ('
             || greatest(s1, s2) || ' contre ' || least(s1, s2) || ').'
      when v_raison = 'total'
        then (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
               where j->>'user_id' = v_gagnant)
           || ' gagne à la valeur totale après égalité de score.'
      else (select j->>'pseudo' from jsonb_array_elements(p_joueurs) j
             where j->>'user_id' = v_gagnant)
           || ' gagne au budget restant après égalité de score et de valeur.' end);
end $$;

-- Prépare le tour XI courant : remplace la version de duel.sql, le mode
-- est lu dans l'état (posé au démarrage) pour garder la signature.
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
    'cartes', emovie_duel_tirer_cartes((p_etat->>'tour')::int, v_xi->'vus',
                coalesce(p_etat->>'mode', 'classique') = 'budget'),
    'choix', '{}'::jsonb,
    'revelation', null::jsonb,
    'prets', jsonb_build_object(u1, false, u2, false));
  return p_etat || jsonb_build_object('phase', 'choix', 'xi', v_xi);
end $$;

-- Indices (0..3) des cartes abordables pour un budget restant au tour
-- donné : valeur <= restant - réserve (1 M€ par poste restant après
-- celui-ci). Tableau vide = offres impossibles, secours applicable.
create or replace function public.emovie_duel_budget_abordables(
  p_cartes jsonb, p_restant numeric, p_tour int)
returns int[] language sql stable security definer
set search_path = public as $$
  select coalesce(array_agg((t.ord - 1)::int order by t.ord), '{}'::int[])
    from jsonb_array_elements_text(coalesce(p_cartes, '[]'::jsonb))
         with ordinality as t(id, ord)
    join emovie_xi_entites e on e.id = t.id
   where e.valeur <= p_restant - (11 - p_tour)
$$;

-- Applique une action de jeu : remplace la version de duel.sql.
-- Branches Zéro et XI classique identiques ; XI Budget ajoute :
-- contrôle d'abordabilité au choix, secours si offres impossibles,
-- déduction des budgets à la révélation, verdict Budget.
create or replace function public.emovie_duel_appliquer(
  p_config jsonb, p_joueurs jsonb, p_etat jsonb, p_acteur text, p_action jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_jeu text := p_config->>'jeu';
  v_budget_mode boolean :=
    v_jeu = 'xi' and coalesce(p_config->>'mode', 'classique') = 'budget';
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
  v_budgets jsonb; v_abordables int[]; v_reserve int;
  v_entree jsonb; v_prix numeric; v_uid text; v_idx int;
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
    if v_budget_mode then
      -- Abordabilité vérifiée serveur ; aucune déduction ici (secret :
      -- le budget ne bougera qu'à la révélation). Offres impossibles
      -- (aucune carte abordable) : tout choix est accepté, le secours
      -- s'appliquera à la révélation.
      v_abordables := emovie_duel_budget_abordables(v_xi->'cartes',
        coalesce((v_xi->'budgets'->>p_acteur)::numeric,
                 (p_config->>'budget')::numeric), v_tour);
      if coalesce(array_length(v_abordables, 1), 0) > 0
         and not (v_choix = any (v_abordables)) then
        raise exception 'Budget insuffisant : il te reste % M€, garde au moins 1 M€ par poste restant. Choisis une carte moins chère.',
          round(coalesce((v_xi->'budgets'->>p_acteur)::numeric,
                         (p_config->>'budget')::numeric));
      end if;
    end if;
    v_xi := jsonb_set(v_xi, array['choix', p_acteur], to_jsonb(v_choix));
    if not (v_xi->'choix' ? v_autre) then
      -- Choix secret enregistré, en attente de l'adversaire.
      return v_etat || jsonb_build_object('xi', v_xi);
    end if;
    -- Les 2 ont choisi : révélation des 2 choix + cartes manquées.
    v_choix_obj := '{}'::jsonb;
    v_budgets := coalesce(v_xi->'budgets', '{}'::jsonb);
    foreach v_uid in array array[u1, u2] loop
      v_idx := (v_xi->'choix'->>v_uid)::int;
      v_entree := emovie_duel_entree_xi(v_xi->'cartes'->>v_idx, v_tour, v_idx);
      if v_entree is null then
        raise exception 'Cartes XI introuvables (seed duel-seeds à appliquer ?)';
      end if;
      if v_budget_mode then
        v_reserve := 11 - v_tour;
        v_abordables := emovie_duel_budget_abordables(v_xi->'cartes',
          coalesce((v_budgets->>v_uid)::numeric,
                   (p_config->>'budget')::numeric), v_tour);
        if coalesce(array_length(v_abordables, 1), 0) = 0 then
          -- Offres impossibles : secours, identité de la carte la moins
          -- chère des 4 payée au budget disponible (comme le local).
          select t.ord - 1 into v_idx
            from jsonb_array_elements_text(v_xi->'cartes')
                 with ordinality as t(id, ord)
            join emovie_xi_entites e on e.id = t.id
           order by e.valeur, t.ord
           limit 1;
          v_entree := emovie_duel_entree_xi(v_xi->'cartes'->>v_idx,
                        v_tour, (v_xi->'choix'->>v_uid)::int);
          v_prix := greatest(1,
            coalesce((v_budgets->>v_uid)::numeric,
                     (p_config->>'budget')::numeric) - v_reserve);
          v_entree := v_entree || jsonb_build_object(
            'valeur_carte', v_entree->'valeur',
            'valeur', v_prix, 'secours', true);
        else
          v_prix := (v_entree->>'valeur')::numeric;
          v_entree := v_entree || jsonb_build_object('secours', false);
        end if;
        -- Déduction serveur, à la révélation seulement.
        v_budgets := jsonb_set(v_budgets, array[v_uid],
          to_jsonb(round((coalesce((v_budgets->>v_uid)::numeric,
                            (p_config->>'budget')::numeric)
                          - v_prix) * 10) / 10));
      end if;
      v_choix_obj := v_choix_obj || jsonb_build_object(v_uid, v_entree);
    end loop;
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
      -- Toutes les cartes du tour sont révélées : exclues des tours
      -- suivants, aucun doublon dans un XI.
      'vus', coalesce(v_xi->'vus', '[]'::jsonb) || (v_xi->'cartes'),
      'revelation', jsonb_build_object('choix', v_choix_obj,
                      'manques', v_manques)
                    || case when v_budget_mode
                            then jsonb_build_object('budgets', v_budgets)
                            else '{}'::jsonb end,
      'prets', jsonb_build_object(u1, false, u2, false));
    if v_budget_mode then
      v_xi := v_xi || jsonb_build_object('budgets', v_budgets);
    end if;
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
            emovie_duel_scores_xi(p_joueurs, v_xi->'compositions',
              p_config, v_xi->'budgets'),
            p_config));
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

-- État filtré : remplace la version de duel.sql. Ajouts Budget dans xi :
-- mode, budget, budgets, depenses, reserve, mon_secours et
-- cartes[].abordable (appelant seulement). Budgets figés pendant la
-- phase choix (déduction à la révélation) : aucun indice sur le choix
-- adverse. Le reste du filtrage des secrets est inchangé.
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
  v_budget_mode boolean; v_budgets jsonb; v_abordables int[];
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
    v_budget_mode := coalesce(v_config->>'mode', 'classique') = 'budget';
    v_budgets := coalesce(g.etat->'xi'->'budgets', '{}'::jsonb);
    if v_budget_mode then
      v_abordables := emovie_duel_budget_abordables(
        g.etat->'xi'->'cartes',
        coalesce((v_budgets->>v_moi)::numeric,
                 (v_config->>'budget')::numeric), v_tour);
    end if;
    v_xi := jsonb_build_object(
      'mode', coalesce(v_config->>'mode', 'classique'),
      'budget', case when v_budget_mode
                     then (v_config->>'budget')::numeric end,
      'budgets', case when v_budget_mode then v_budgets end,
      'depenses', case when v_budget_mode then
        (select coalesce(jsonb_object_agg(j->>'user_id',
                  (v_config->>'budget')::numeric
                  - coalesce((v_budgets->>(j->>'user_id'))::numeric,
                             (v_config->>'budget')::numeric)),
                '{}'::jsonb)
           from jsonb_array_elements(g.joueurs) j) end,
      'reserve', case when v_budget_mode then 11 - v_tour end,
      -- Offres impossibles pour moi : le secours serveur s'appliquera.
      'mon_secours', v_budget_mode
        and coalesce(array_length(v_abordables, 1), 0) = 0,
      'poste', emovie_duel_poste(v_tour),
      'label', emovie_duel_poste_label(v_tour),
      -- Cartes anonymes : valeur + année seulement, jamais d'identité.
      -- abordable : pour l'appelant (toujours vrai hors Budget, et
      -- vrai pour toutes en situation de secours).
      'cartes', coalesce((select jsonb_agg(
                            jsonb_build_object('valeur', e.valeur,
                              'annee', e.annee,
                              'abordable', not v_budget_mode
                                or coalesce(array_length(v_abordables, 1), 0) = 0
                                or (t.ord - 1)::int = any (v_abordables))
                            order by t.ord)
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
                  coalesce(g.etat->'xi'->'compositions', '{}'::jsonb),
                  v_config, v_budgets),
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

-- Démarrage : remplace la version de duel.sql. Budget : pool LDC
-- vérifié poste par poste, budgets initialisés au budget configuré,
-- mode/budget posés dans l'état (lus par preparer_xi).
create or replace function public.emovie_duel_demarrer(
  p_room uuid, p_config jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r qiduel_rooms; g emovie_duel_parties;
  v_config jsonb; v_joueurs jsonb; v_presents int; v_invite_pret boolean;
  v_etat jsonb; u1 text; u2 text; v_poste text; v_nb int;
  v_budget_mode boolean;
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
    -- Config posée/revanche : revalidée pour normaliser les anciennes
    -- configs sans mode (pré-migration) en classique.
    v_config := emovie_duel_config_valide(g.config);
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
  v_budget_mode := v_config->>'jeu' = 'xi'
    and coalesce(v_config->>'mode', 'classique') = 'budget';

  if v_config->>'jeu' = 'xi' then
    -- Chaque poste doit couvrir ses occurrences 4-3-3 sans réutiliser
    -- une carte révélée (DC/MC : 2 tours x 4 cartes). En Budget, le
    -- pool est restreint aux joueurs LDC.
    for v_poste, v_nb in
      select * from (values ('GB',4),('DG',4),('DC',8),('DD',4),('MDF',4),
                            ('MC',8),('AG',4),('BU',4),('AD',4)) as t(p, n)
    loop
      if (select count(*) from emovie_xi_entites
           where poste = v_poste and (not v_budget_mode or ldc)) < v_nb then
        raise exception 'Pool XI % insuffisant au poste % (seed duel-seeds à appliquer ?)',
          case when v_budget_mode then 'Budget LDC' else '' end, v_poste;
      end if;
    end loop;
    v_etat := jsonb_build_object(
      'phase', 'configuration', 'tour', 1, 'tours_total', 11,
      'mode', coalesce(v_config->>'mode', 'classique'),
      'budget', v_config->'budget',
      'xi', jsonb_build_object(
        'cartes', '[]'::jsonb, 'choix', '{}'::jsonb,
        'compositions', jsonb_build_object(u1, '[]'::jsonb, u2, '[]'::jsonb),
        'budgets', case when v_budget_mode then jsonb_build_object(
                      u1, (v_config->>'budget')::numeric,
                      u2, (v_config->>'budget')::numeric)
                    else '{}'::jsonb end,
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
    || (v_config->>'tours') || ' tours'
    || case when v_budget_mode
            then ', Budget LDC ' || (v_config->>'budget') || ' M€'
            else '' end || ')');
  perform qiduel_touch(p_room);
  return emovie_duel_etat_json(p_room);
end $$;

-- Action idempotente : remplace la version de duel.sql. Seul changement :
-- le défaut « forcer » en XI Budget choisit une carte abordable pour
-- l'autre joueur (aléatoire parmi les abordables ; secours si aucune),
-- jamais un choix que le serveur rejetterait.
create or replace function public.emovie_duel_agir(
  p_room uuid, p_action jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r qiduel_rooms; g emovie_duel_parties;
  v_action_id text; v_type text; v_acteur text; v_sous jsonb;
  v_autre text; v_connection text; v_last_seen timestamptz;
  v_etat jsonb; v_abordables int[];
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
        if coalesce(g.config->>'mode', 'classique') = 'budget' then
          v_abordables := emovie_duel_budget_abordables(
            g.etat->'xi'->'cartes',
            coalesce((g.etat->'xi'->'budgets'->>v_autre)::numeric,
                     (g.config->>'budget')::numeric),
            coalesce((g.etat->>'tour')::int, 1));
          -- Exclusivité : jamais la carte déjà verrouillée par l'hôte.
          select coalesce(array_agg(k), '{}'::int[]) into v_abordables
            from unnest(v_abordables) as k
           where k is distinct from
             (g.etat->'xi'->'choix'->>auth.uid()::text)::int;
          v_sous := jsonb_build_object('type', 'choix', 'choix',
            case when coalesce(array_length(v_abordables, 1), 0) > 0
                 then v_abordables[1 + floor(random()
                        * array_length(v_abordables, 1))::int]
                 else (select k from generate_series(0, 3) as k
                        where k is distinct from
                          (g.etat->'xi'->'choix'->>auth.uid()::text)::int
                        order by k limit 1) end);  -- secours serveur
        else
          v_sous := jsonb_build_object('type', 'choix', 'choix',
            (select k from generate_series(0, 3) as k
              where k is distinct from
                (g.etat->'xi'->'choix'->>auth.uid()::text)::int
              order by random() limit 1));
        end if;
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

-- ---------- Droits : helpers fermés, RPC publiques inchangées ----------
revoke all on function
  public.emovie_duel_config_valide(jsonb),
  public.emovie_duel_tirer_cartes(int, jsonb, boolean),
  public.emovie_duel_entree_xi(text, int, int),
  public.emovie_duel_alchimie_xi(jsonb),
  public.emovie_duel_scores_xi(jsonb, jsonb, jsonb, jsonb),
  public.emovie_duel_verdict_xi(jsonb, jsonb, jsonb),
  public.emovie_duel_budget_abordables(jsonb, numeric, int),
  public.emovie_duel_preparer_xi(jsonb, jsonb),
  public.emovie_duel_appliquer(jsonb, jsonb, jsonb, text, jsonb),
  public.emovie_duel_etat_json(uuid),
  public.emovie_duel_demarrer(uuid, jsonb),
  public.emovie_duel_agir(uuid, jsonb)
  from public, anon, authenticated;
revoke all on function
  public.emovie_duel_demarrer(uuid, jsonb),
  public.emovie_duel_agir(uuid, jsonb)
  from public, anon;
grant execute on function
  public.emovie_duel_configurer(uuid, jsonb),
  public.emovie_duel_demarrer(uuid, jsonb),
  public.emovie_duel_etat(uuid),
  public.emovie_duel_agir(uuid, jsonb)
  to authenticated;

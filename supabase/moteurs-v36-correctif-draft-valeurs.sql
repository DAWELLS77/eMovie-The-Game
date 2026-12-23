-- eMovie correctif draft anime v36 : valeurs décimales (force 9.2 etc.)
-- RPC emovie_moteur_repondre : valeur_totale numeric, casts numeric.
-- Idempotent, ne touche ni banque ni salons.
create or replace function public.emovie_moteur_repondre(
  p_room uuid, p_valeur text default null, p_reponse jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties; q emovie_moteur_banque; moi emovie_moteur_joueurs;
        v text := nullif(trim(coalesce(p_valeur, '')), '');
        soumission jsonb := p_reponse;
        type_rep text; rep jsonb; donnees jsonb;
        est_correct boolean := false; pts int := 0; det text; bonus int := 0;
        restant_ms numeric; seuil int; d_rep int; ambigu boolean;
        nv text; label_trouve text; nombre numeric; cible numeric; tolerance numeric;
        arr jsonb; soumis text[]; correct_arr text[]; i int; j int;
        concordantes int; total_paires int; trouves int; faux int; total_soumis int;
        obj jsonb; bonnes_paires int; total_obj int; cout_total int; valeur_totale numeric;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  perform emovie_moteur_avancer(p_room);
  select * into g from emovie_moteur_parties where room_id = p_room;
  if not found or g.phase <> 'question' then raise exception 'Aucune question en cours.'; end if;
  select * into moi from emovie_moteur_joueurs
   where room_id = p_room and user_id = auth.uid() for update;
  if not found then raise exception 'Tu n’es pas dans cette partie (déjà commencée).'; end if;
  if moi.a_repondu then raise exception 'Réponse déjà envoyée pour cette manche.'; end if;
  if g.deadline is not null and now() > g.deadline then
    raise exception 'Trop tard : le chrono serveur est terminé.';
  end if;
  select * into q from emovie_moteur_banque where id = g.question_id;
  type_rep := coalesce(q.type_reponse,
    case when g.moteur = 'M01' then 'nom' else 'choix' end);
  rep := coalesce(q.reponse_json, '{}'::jsonb);
  donnees := coalesce(q.donnees_publiques, '{}'::jsonb);
  -- Secours : réponse structurée passée en texte JSON, ou valeur dans l'objet.
  if soumission is null and v is not null and type_rep in ('ordre','liste','paires','draft')
     and left(v, 1) in ('[', '{') then
    begin soumission := v::jsonb; v := null;
    exception when others then raise exception 'Réponse structurée illisible.'; end;
  end if;
  if v is null and soumission is not null and jsonb_typeof(soumission) = 'object'
     and soumission ? 'valeur' and type_rep in ('choix','nombre','nom') then
    v := nullif(trim(soumission->>'valeur'), '');
  end if;
  if g.chrono_sec > 0 and g.deadline is not null then
    restant_ms := extract(epoch from (g.deadline - now())) * 1000;
    bonus := greatest(0, least(50, round(50 * restant_ms / (g.chrono_sec * 1000))::int));
  end if;
  if v is null and soumission is null then
    pts := 0; det := 'Passé : 0 pt';
  elsif g.moteur in ('M01','M02','M03') then
    -- Logique historique M01–M03, inchangée.
    if v is not null then
      if g.moteur = 'M01' then
        if char_length(v) > 60 then raise exception 'Réponse trop longue.'; end if;
        if emovie_norm(v) = emovie_norm(q.reponse)
           or coalesce(q.aliases, '[]'::jsonb) ? emovie_norm(v) then
          est_correct := true;
        else
          seuil := case when length(emovie_norm(q.reponse)) <= 6 then 1 else 2 end;
          select min(emovie_distance(emovie_norm(v), a)) into d_rep
            from (select emovie_norm(q.reponse) as a
                  union select jsonb_array_elements_text(coalesce(q.aliases, '[]'::jsonb))) s;
          if d_rep <= seuil then
            select exists (select 1 from emovie_moteur_banque b
              where b.code = g.code and emovie_norm(b.reponse) <> emovie_norm(q.reponse)
                and emovie_distance(emovie_norm(v), emovie_norm(b.reponse)) <= d_rep)
              into ambigu;
            est_correct := not ambigu;
          end if;
        end if;
      elsif g.moteur = 'M02' then
        if not (coalesce(q.choix, '[]'::jsonb) ? v) then
          raise exception 'Choix inconnu pour cette question.';
        end if;
        est_correct := emovie_norm(v) = emovie_norm(q.reponse);
      else
        if lower(v) not in ('vrai', 'faux') then raise exception 'Réponds vrai ou faux.'; end if;
        v := lower(v);
        est_correct := v = q.reponse;
      end if;
    end if;
    if not est_correct then
      pts := 0;
      det := case when v is null then 'Passé : 0 pt'
                  when g.moteur = 'M03' then '0 pt, série remise à zéro'
                  else '0 pt' end;
    elsif g.moteur = 'M01' then
      pts := greatest(50, 150 - 25 * (moi.indices_reveles - 1));
      det := pts || ' pts (' || moi.indices_reveles || ' indice(s))';
    elsif g.moteur = 'M02' then
      pts := 100 + bonus;
      det := '100 + ' || bonus || ' de rapidité';
    else
      pts := round((100 + bonus) * (1 + least(moi.serie_avant, 4) * 0.25))::int;
      det := '(100 + ' || bonus || ') × ' ||
        replace(to_char(1 + least(moi.serie_avant, 4) * 0.25, 'FM0.00'), '.', ',') ||
        ' (série ' || moi.serie_avant || ')';
    end if;
  elsif type_rep = 'choix' then
    if v is null then raise exception 'Choisis une réponse.'; end if;
    select e->>'label' into label_trouve
      from jsonb_array_elements(coalesce(donnees->'elements', '[]'::jsonb)) e
     where e->>'id' = v or e->>'label' = v limit 1;
    if label_trouve is null then raise exception 'Choix inconnu pour cette question.'; end if;
    v := label_trouve;
    est_correct := emovie_norm(v) = emovie_norm(q.reponse);
    pts := case when est_correct then 100 + bonus else 0 end;
    det := case when est_correct then '100 + ' || bonus || ' de rapidité' else '0 pt' end;
  elsif type_rep = 'nombre' then
    if v is null or replace(v, ',', '.') !~ '^-?[0-9]+(\.[0-9]+)?$' then
      raise exception 'Donne un nombre.';
    end if;
    nombre := replace(v, ',', '.')::numeric;
    cible := (rep->>'cible')::numeric;
    tolerance := greatest(1, coalesce((rep->>'tolerance')::numeric, 1));
    pts := round(150 * greatest(0, 1 - abs(nombre - cible) / tolerance))::int;
    est_correct := pts >= 75;
    det := 'Écart ' || trim(to_char(abs(nombre - cible), 'FM999999990.##')) ||
      ' ' || coalesce(rep->>'unite', '') || ' (cible ' ||
      trim(to_char(cible, 'FM999999990.##')) || ') : ' || pts || ' pts';
  elsif type_rep = 'nom' then
    if v is null then raise exception 'Donne un nom.'; end if;
    if char_length(v) > 60 then raise exception 'Réponse trop longue.'; end if;
    nv := emovie_norm(v);
    if rep ? 'depart' and nv = rep->>'depart' then
      est_correct := false; pts := 0; det := 'Répétition du départ : 0 pt';
    else
      est_correct := coalesce(rep->'valides', '[]'::jsonb) ? nv
        or (length(nv) >= 5 and exists (
          select 1 from jsonb_array_elements_text(coalesce(rep->'valides', '[]'::jsonb)) as t(a)
           where length(a) >= 5 and left(a, 1) = left(nv, 1)
             and emovie_distance(nv, a) <= 1));
      pts := case when est_correct then 100 + bonus else 0 end;
      det := case when est_correct then '100 + ' || bonus || ' de rapidité' else '0 pt' end;
    end if;
  elsif type_rep = 'ordre' then
    arr := case when jsonb_typeof(soumission) = 'array' then soumission
                when jsonb_typeof(soumission) = 'object' then soumission->'ordre' end;
    if arr is null or jsonb_typeof(arr) <> 'array' then
      raise exception 'Donne l’ordre complet (tableau d’identifiants).';
    end if;
    select array_agg(x order by n) into soumis
      from jsonb_array_elements_text(arr) with ordinality as t(x, n);
    select array_agg(x order by n) into correct_arr
      from jsonb_array_elements_text(coalesce(rep->'ordre', '[]'::jsonb))
        with ordinality as t(x, n);
    if coalesce(array_length(soumis, 1), 0) <> coalesce(array_length(correct_arr, 1), 0)
       or (select count(distinct x) from unnest(soumis) as t(x)) <> array_length(soumis, 1)
       or exists (select 1 from unnest(soumis) as t(x) where not (x = any(correct_arr))) then
      raise exception 'Ordre incomplet ou élément inconnu.';
    end if;
    concordantes := 0; total_paires := 0;
    for i in 1..array_length(correct_arr, 1) loop
      for j in i + 1..array_length(correct_arr, 1) loop
        total_paires := total_paires + 1;
        if array_position(soumis, correct_arr[i]) < array_position(soumis, correct_arr[j]) then
          concordantes := concordantes + 1;
        end if;
      end loop;
    end loop;
    pts := case when total_paires > 0
      then round(150.0 * concordantes / total_paires)::int else 0 end;
    est_correct := pts >= 75;
    select string_agg(e->>'label', ' → ' order by n) into v
      from unnest(soumis) with ordinality as t(x, n)
      join jsonb_array_elements(coalesce(donnees->'elements', '[]'::jsonb)) e
        on e->>'id' = x;
    det := concordantes || '/' || total_paires || ' paires dans le bon sens : ' || pts || ' pts';
  elsif type_rep = 'liste' then
    arr := case when jsonb_typeof(soumission) = 'array' then soumission
                when jsonb_typeof(soumission) = 'object' then soumission->'elements' end;
    if arr is null or jsonb_typeof(arr) <> 'array' then
      raise exception 'Donne une liste de noms (tableau).';
    end if;
    if jsonb_array_length(arr) > 12 then raise exception 'Liste trop longue (12 max).'; end if;
    if exists (select 1 from jsonb_array_elements(arr) e
                where jsonb_typeof(e) <> 'string') then
      raise exception 'Liste : noms en texte uniquement.';
    end if;
    if exists (select 1 from jsonb_array_elements_text(arr) as t(x)
                where char_length(trim(x)) = 0 or char_length(x) > 60) then
      raise exception 'Nom vide ou trop long dans la liste.';
    end if;
    select array_agg(distinct emovie_norm(x)) into soumis
      from jsonb_array_elements_text(arr) as t(x);
    soumis := coalesce(soumis, '{}');
    total_soumis := coalesce(array_length(soumis, 1), 0);
    if rep->>'mode' = 'categorie' then
      select count(*) into trouves from unnest(soumis) as t(x)
       where coalesce(rep->'valides', '[]'::jsonb) ? x;
      faux := total_soumis - trouves;
    else
      select count(*) into trouves
        from jsonb_array_elements(coalesce(rep->'elements', '[]'::jsonb)) e
       where exists (select 1 from unnest(soumis) as t(x)
                      where coalesce(e->'aliases', '[]'::jsonb) ? x);
      select count(*) into faux from unnest(soumis) as t(x)
       where not exists (select 1
          from jsonb_array_elements(coalesce(rep->'elements', '[]'::jsonb)) e
         where coalesce(e->'aliases', '[]'::jsonb) ? x);
    end if;
    pts := least(coalesce((rep->>'max_points')::int, 150), greatest(0,
      coalesce((rep->>'points_par')::int, 30) *
        least(trouves, coalesce((donnees->>'max_compte')::int, 99))
      - coalesce((rep->>'penalite_faux')::int, 0) * faux));
    est_correct := pts >= 75;
    select string_agg(x, ', ' order by n) into v
      from jsonb_array_elements_text(arr) with ordinality as t(x, n);
    det := trouves || ' trouvé(s), ' || faux || ' faux : ' || pts || ' pts';
  elsif type_rep = 'paires' then
    obj := case when jsonb_typeof(soumission) = 'object' and soumission ? 'paires'
      then soumission->'paires' else soumission end;
    if obj is null or jsonb_typeof(obj) <> 'object' then
      raise exception 'Donne les paires (objet identifiant -> valeur).';
    end if;
    if exists (select 1 from jsonb_object_keys(obj) as t(k)
                where not (coalesce(rep->'paires', '{}'::jsonb) ? k)) then
      raise exception 'Paire inconnue pour cette question.';
    end if;
    if exists (select 1 from jsonb_each_text(obj) e
                where not (coalesce(donnees->'droite', '[]'::jsonb) ? e.value)) then
      raise exception 'Valeur inconnue pour cette question.';
    end if;
    select count(*) into total_obj from jsonb_object_keys(coalesce(rep->'paires', '{}'::jsonb));
    select count(*) into bonnes_paires from jsonb_each_text(obj) e
     where rep->'paires'->>e.key = e.value;
    pts := case when total_obj > 0 then round(150.0 * bonnes_paires / total_obj)::int else 0 end;
    est_correct := pts >= 75;
    v := bonnes_paires || '/' || total_obj || ' paires';
    det := v || ' correctes : ' || pts || ' pts';
  elsif type_rep = 'draft' then
    arr := case when jsonb_typeof(soumission) = 'array' then soumission
                when jsonb_typeof(soumission) = 'object' then soumission->'choix' end;
    if arr is null or jsonb_typeof(arr) <> 'array' then
      raise exception 'Donne ton draft ({"choix":[identifiants]}).';
    end if;
    select array_agg(x order by n) into soumis
      from jsonb_array_elements_text(arr) with ordinality as t(x, n);
    if coalesce(array_length(soumis, 1), 0) <> coalesce((rep->>'taille')::int, 3)
       or (select count(distinct x) from unnest(soumis) as t(x)) <> array_length(soumis, 1)
       or exists (select 1 from unnest(soumis) as t(x)
                   where not (coalesce(rep->'couts', '{}'::jsonb) ? x)) then
      raise exception 'Draft incomplet ou élément inconnu.';
    end if;
    select coalesce(sum((rep->'couts'->>x)::int), 0),
           coalesce(sum((rep->'valeurs'->>x)::numeric), 0)
      into cout_total, valeur_totale from unnest(soumis) as t(x);
    select string_agg(e->>'label', ' · ' order by n) into v
      from unnest(soumis) with ordinality as t(x, n)
      join jsonb_array_elements(coalesce(donnees->'pool', '[]'::jsonb)) e
        on e->>'id' = x;
    if cout_total > coalesce((rep->>'budget')::int, 0) then
      pts := 0; est_correct := false;
      det := 'Budget dépassé (' || cout_total || '/' || (rep->>'budget') || ') : 0 pt';
    else
      pts := least(150, round(150.0 * valeur_totale /
        greatest(1, coalesce((rep->>'max_possible')::numeric, 1)))::int);
      est_correct := pts >= 75;
      det := 'Valeur ' || valeur_totale || '/' || (rep->>'max_possible') ||
        ', coût ' || cout_total || '/' || (rep->>'budget') || ' : ' || pts || ' pts';
    end if;
  else
    raise exception 'Format de réponse inconnu : %', type_rep;
  end if;
  update emovie_moteur_joueurs set
    a_repondu = true, valeur = v,
    reponse_json = case when soumission is not null then soumission
                        when v is not null then jsonb_build_object('valeur', v)
                        else null end,
    correct = est_correct, points_manche = pts,
    detail = det, repondu_a = now(), vu_a = now(), score = score + pts,
    bonnes = bonnes + case when est_correct then 1 else 0 end,
    mauvaises = mauvaises + case when est_correct then 0 else 1 end,
    serie = case when est_correct then serie_avant + 1 else 0 end,
    meilleure_serie = greatest(meilleure_serie,
      case when est_correct then serie_avant + 1 else 0 end)
   where room_id = p_room and user_id = auth.uid();
  perform emovie_moteur_avancer(p_room);
  perform qiduel_touch(p_room);
  return jsonb_build_object('recu', true);
end $$;

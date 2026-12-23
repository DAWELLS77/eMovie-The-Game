create or replace function public.emovie_moteur_hote_ou_secours(p_room uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r qiduel_rooms; hote_present boolean;
begin
  select * into r from qiduel_rooms where id = p_room;
  if not found then return false; end if;
  if r.host_user = auth.uid() then return true; end if;
  select exists (select 1 from qiduel_room_players
    where room_id = p_room and user_id = r.host_user and connection = 'connecte')
    into hote_present;
  if not hote_present then return true; end if;
  return exists (select 1 from emovie_moteur_parties where room_id = p_room)
     and not exists (select 1 from emovie_moteur_joueurs
       where room_id = p_room and user_id = r.host_user and vu_a > now() - interval '60 seconds');
end $$;

-- Nouvelle manche : question aléatoire sans répétition d'entité dans la partie,
-- chrono serveur, état par joueur remis à zéro (scores conservés).
create or replace function public.emovie_moteur_nouvelle_manche(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties; q emovie_moteur_banque;
begin
  select * into g from emovie_moteur_parties where room_id = p_room for update;
  select * into q from emovie_moteur_banque
   where code = g.code and not (id = any(g.questions_utilisees))
     and not (entite = any(g.entites_utilisees))
   order by random() limit 1;
  if not found then
    select * into q from emovie_moteur_banque
     where code = g.code and not (id = any(g.questions_utilisees))
     order by random() limit 1;
  end if;
  if not found then
    select * into q from emovie_moteur_banque where code = g.code order by random() limit 1;
  end if;
  if not found then raise exception 'Banque vide pour % : appliquer supabase/moteurs.sql', g.code; end if;
  update emovie_moteur_parties set
    phase = 'question', question_id = q.id,
    questions_utilisees = questions_utilisees || q.id,
    entites_utilisees = entites_utilisees || q.entite,
    debut_manche = now(),
    deadline = case when chrono_sec > 0 then now() + make_interval(secs => chrono_sec) else null end,
    revelation_a = null, updated_at = now()
   where room_id = p_room;
  update emovie_moteur_joueurs set
    score_avant = score, serie_avant = serie, indices_reveles = 1,
    a_repondu = false, valeur = null, reponse_json = null, correct = null,
    points_manche = null, detail = null, repondu_a = null
   where room_id = p_room;
end $$;

-- Révélation : les absents/sans réponse prennent 0 et perdent leur série.
create or replace function public.emovie_moteur_reveler(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update emovie_moteur_joueurs j set
    correct = false, points_manche = 0, detail = 'Pas de réponse : 0 pt',
    mauvaises = mauvaises + 1, serie = 0
   where j.room_id = p_room and not j.a_repondu
     and exists (select 1 from qiduel_room_players p
       where p.room_id = j.room_id and p.user_id = j.user_id and p.connection <> 'parti');
  update emovie_moteur_parties set phase = 'revelation', revelation_a = now(),
    updated_at = now() where room_id = p_room;
end $$;

-- Avancement paresseux : tous les présents ont répondu, ou deadline serveur
-- dépassée. Appelé par chaque RPC : aucun cron nécessaire.
create or replace function public.emovie_moteur_avancer(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties; presents int; repondu int;
begin
  select * into g from emovie_moteur_parties where room_id = p_room for update;
  if not found or g.phase <> 'question' then return; end if;
  if g.deadline is not null and now() > g.deadline then
    perform emovie_moteur_reveler(p_room); return;
  end if;
  select count(*), count(*) filter (where j.a_repondu) into presents, repondu
    from emovie_moteur_joueurs j
    join qiduel_room_players p on p.room_id = j.room_id and p.user_id = j.user_id
   where j.room_id = p_room and p.connection <> 'parti';
  if presents > 0 and repondu >= presents then
    perform emovie_moteur_reveler(p_room);
  end if;
end $$;

-- État personnalisé. En phase question : ni réponse, ni explication, ni
-- résultats, ni scores de la manche en cours (score_avant seulement).
-- donnees_publiques est sûr par construction ; pour M17 memory, le serveur
-- retire a_memoriser après affichage_sec (masque serveur, pas que client).
create or replace function public.emovie_moteur_etat(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_moteur_parties; q emovie_moteur_banque;
        moi emovie_moteur_joueurs; indices_max int; revele boolean; donnees jsonb;
begin
  if auth.uid() is null or not qiduel_is_member(p_room) then
    raise exception 'Salon introuvable : vérifie le code.';
  end if;
  perform emovie_moteur_avancer(p_room);
  update emovie_moteur_joueurs set vu_a = now()
   where room_id = p_room and user_id = auth.uid();
  select * into r from qiduel_rooms where id = p_room;
  select * into g from emovie_moteur_parties where room_id = p_room;
  if not found then
    return jsonb_build_object('phase', 'attente', 'code', r.variant,
      'game_id', r.game_id, 'statut_salon', r.status,
      'serveur_ms', (extract(epoch from now()) * 1000)::bigint);
  end if;
  select * into q from emovie_moteur_banque where id = g.question_id;
  select * into moi from emovie_moteur_joueurs
   where room_id = p_room and user_id = auth.uid();
  revele := g.phase in ('revelation', 'fini');
  indices_max := case g.niveau when 'facile' then 5 when 'expert' then 3 else 4 end;
  donnees := q.donnees_publiques;
  if not revele and donnees is not null and donnees ? 'a_memoriser'
     and donnees ? 'affichage_sec'
     and now() > g.debut_manche + make_interval(secs => (donnees->>'affichage_sec')::int) then
    donnees := (donnees - 'a_memoriser') || '{"masque": true}'::jsonb;
  end if;
  return jsonb_build_object(
    'phase', g.phase, 'code', g.code, 'moteur', g.moteur,
    'type_reponse', coalesce(q.type_reponse,
      case when g.moteur = 'M01' then 'nom' else 'choix' end),
    'donnees_publiques', donnees,
    'partie_no', g.partie_no, 'manche', g.manche, 'manches', g.manches,
    'niveau', g.niveau, 'chrono_sec', g.chrono_sec,
    'deadline_ms', case when g.deadline is null then null
      else (extract(epoch from g.deadline) * 1000)::bigint end,
    'debut_manche_ms', (extract(epoch from g.debut_manche) * 1000)::bigint,
    'serveur_ms', (extract(epoch from now()) * 1000)::bigint,
    'question', q.question,
    'choix', case when q.type_reponse = 'choix' and g.moteur <> 'M03'
      then q.choix else null end,
    'indices', case
      when g.moteur <> 'M01' then null
      when revele then q.indices
      else (select coalesce(jsonb_agg(x order by n), '[]'::jsonb)
              from jsonb_array_elements_text(q.indices) with ordinality as t(x, n)
             where n <= coalesce(moi.indices_reveles, 1)) end,
    'indices_reveles', coalesce(moi.indices_reveles, 1),
    'indices_restants', case when g.moteur = 'M01' and not revele
      then greatest(0, least(indices_max, jsonb_array_length(coalesce(q.indices, '[]'::jsonb)))
        - coalesce(moi.indices_reveles, 1)) else 0 end,
    'points_si_reponse', case when g.moteur = 'M01'
      then greatest(50, 150 - 25 * (coalesce(moi.indices_reveles, 1) - 1)) else null end,
    'moi', jsonb_build_object(
      'participant', moi.user_id is not null,
      'a_repondu', coalesce(moi.a_repondu, false),
      'serie', coalesce(moi.serie_avant, 0),
      'reponse_json', case when coalesce(moi.a_repondu, false)
        then moi.reponse_json else null end,
      'hote_ou_secours', emovie_moteur_hote_ou_secours(p_room)),
    'joueurs', (select coalesce(jsonb_agg(jsonb_build_object(
        'pseudo', j.pseudo,
        'role', p.role, 'connexion', p.connection,
        'moi', j.user_id = auth.uid(),
        'a_repondu', j.a_repondu,
        'score', case when revele then j.score else j.score_avant end,
        'serie', case when revele then j.serie else j.serie_avant end
      ) order by p.joined_at), '[]'::jsonb)
      from emovie_moteur_joueurs j
      join qiduel_room_players p on p.room_id = j.room_id and p.user_id = j.user_id
     where j.room_id = p_room),
    'revelation', case when revele then jsonb_build_object(
        'reponse', q.reponse, 'explication', q.explication, 'source', q.source,
        'reponse_json', q.reponse_json, 'donnees_publiques', q.donnees_publiques,
        'resultats', (select coalesce(jsonb_agg(jsonb_build_object(
            'pseudo', j.pseudo, 'valeur', j.valeur, 'reponse_json', j.reponse_json,
            'correct', coalesce(j.correct, false),
            'points', coalesce(j.points_manche, 0), 'detail', j.detail,
            'score', j.score, 'moi', j.user_id = auth.uid()
          ) order by coalesce(j.points_manche, 0) desc, j.pseudo), '[]'::jsonb)
          from emovie_moteur_joueurs j where j.room_id = p_room)
      ) else null end,
    'classement', case when g.phase = 'fini' then
      (select coalesce(jsonb_agg(jsonb_build_object(
          'pseudo', j.pseudo, 'score', j.score, 'bonnes', j.bonnes,
          'mauvaises', j.mauvaises, 'meilleure_serie', j.meilleure_serie,
          'moi', j.user_id = auth.uid()
        ) order by j.score desc, j.bonnes desc, j.pseudo), '[]'::jsonb)
       from emovie_moteur_joueurs j where j.room_id = p_room)
      else null end
  );
end $$;

-- Démarrage / revanche : hôte (ou secours), 2 à 12 présents, salon catalogue300.
create or replace function public.emovie_moteur_demarrer(
  p_room uuid, p_code text, p_manches int default 5,
  p_niveau text default 'normal', p_chrono_sec int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_moteur_parties; n int; moteur text; chrono int;
        numero int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_code !~ '^[FAC][0-9][0-9][0-9]$' then
    raise exception 'Fiche online inconnue : % (F001–F095 ou A/C démasquées, hors exclus)', p_code;
  end if;
  if left(p_code, 1) <> 'F' and p_code not in ('A001','A002','A006','A009','A010','A012','A015','A016','A017','A018','A020','A021','A022','A023','A024','A026','A029','A033','A041','A043','A046','A047','A049','A050','A051','A054','A061','A062','A063','A064','A081','A085','A086','A088','A089','A090','C001','C002','C003','C004','C005','C006','C007','C008','C009','C010','C011','C012','C013','C014','C015','C016','C017','C018','C019','C020','C021','C022','C023','C024','C025','C026','C027','C028','C029','C030','C046','C047','C048','C050','C051','C052','C053','C054','C055','C061','C063','C064','C081','C082','C083','C086','C087','C088','C089','C090') then
    raise exception 'Variante % masquée : aucune banque serveur vérifiée pour cet univers.', p_code;
  end if;
  numero := substring(p_code from 2)::int;
  if numero < 1 or numero > 100 then
    raise exception 'Fiche online inconnue : %', p_code;
  end if;
  moteur := 'M' || lpad(((numero - 1) / 5 + 1)::text, 2, '0');
  if moteur = 'M14' then
    raise exception 'M14 image exclu : aucun droit sur les images, aucune banque inventée.';
  end if;
  if moteur = 'M15' then
    raise exception 'M15 blind test sons exclu : aucun droit sur les sons, aucune banque inventée.';
  end if;
  if moteur = 'M20' then
    raise exception 'M20 rôles secrets : système imposteur séparé (imposteur.sql), pas les moteurs catalogue.';
  end if;
  if p_manches not in (3, 5, 10) then raise exception 'Manches : 3, 5 ou 10'; end if;
  if p_niveau not in ('facile', 'normal', 'expert') then raise exception 'Niveau inconnu'; end if;
  chrono := coalesce(p_chrono_sec, emovie_moteur_chrono_defaut(moteur));
  if chrono <> 0 and (chrono < 5 or chrono > 90) then
    raise exception 'Chrono : 0 (sans) ou 5 à 90 secondes';
  end if;
  select * into r from qiduel_rooms where id = p_room;
  if not found then raise exception 'Salon introuvable : vérifie le code.'; end if;
  if r.game_id <> 'catalogue300' or r.variant <> p_code then
    raise exception 'Ce salon n’est pas un salon % du catalogue 300.', p_code;
  end if;
  if r.status not in ('en-cours', 'en_cours') then
    raise exception 'Lance d’abord le salon, puis la partie.';
  end if;
  if not emovie_moteur_hote_ou_secours(p_room) then
    raise exception 'Action réservée à l’hôte (ou secours si l’hôte a disparu).';
  end if;
  perform emovie_moteur_avancer(p_room);
  select * into g from emovie_moteur_parties where room_id = p_room;
  if found and g.phase = 'question' then raise exception 'Une manche est déjà en cours.'; end if;
  if found and g.phase = 'revelation' then
    raise exception 'Termine la partie en cours avant la revanche.';
  end if;
  select count(*) into n from qiduel_room_players
   where room_id = p_room and connection <> 'parti';
  if n < 2 or n > 12 then raise exception 'Il faut 2 à 12 joueurs présents, chacun son téléphone.'; end if;
  if not exists (select 1 from emovie_moteur_banque where code = p_code) then
    raise exception 'Banque vide pour % : appliquer supabase/moteurs.sql', p_code;
  end if;
  insert into emovie_moteur_parties(room_id, partie_no, code, moteur, phase, manche,
      manches, niveau, chrono_sec, questions_utilisees, entites_utilisees)
  values (p_room, 1, p_code, moteur, 'question', 1, p_manches, p_niveau, chrono, '{}', '{}')
  on conflict (room_id) do update set
    partie_no = emovie_moteur_parties.partie_no + 1,
    code = excluded.code, moteur = excluded.moteur, phase = 'question', manche = 1,
    manches = excluded.manches, niveau = excluded.niveau, chrono_sec = excluded.chrono_sec,
    questions_utilisees = '{}', entites_utilisees = '{}', updated_at = now();
  delete from emovie_moteur_joueurs where room_id = p_room;
  insert into emovie_moteur_joueurs(room_id, user_id, pseudo)
  select room_id, user_id, pseudo from qiduel_room_players
   where room_id = p_room and connection <> 'parti';
  perform emovie_moteur_nouvelle_manche(p_room);
  perform qiduel_system_msg(p_room, 'Partie ' || p_code || ' commencée (' || p_manches || ' manches)');
  perform qiduel_touch(p_room);
  return emovie_moteur_etat(p_room);
end $$;

-- M01 : révéler un indice de plus, pour soi seulement (points dégressifs).
create or replace function public.emovie_moteur_indice(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties; q emovie_moteur_banque; moi emovie_moteur_joueurs; maxi int;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  perform emovie_moteur_avancer(p_room);
  select * into g from emovie_moteur_parties where room_id = p_room;
  if not found or g.phase <> 'question' or g.moteur <> 'M01' then
    raise exception 'Pas d’indice à révéler maintenant.';
  end if;
  select * into moi from emovie_moteur_joueurs
   where room_id = p_room and user_id = auth.uid();
  if not found then raise exception 'Tu n’es pas dans cette partie (déjà commencée).'; end if;
  if moi.a_repondu then raise exception 'Réponse déjà envoyée pour cette manche.'; end if;
  select * into q from emovie_moteur_banque where id = g.question_id;
  maxi := least(case g.niveau when 'facile' then 5 when 'expert' then 3 else 4 end,
                jsonb_array_length(coalesce(q.indices, '[]'::jsonb)));
  if moi.indices_reveles >= maxi then
    raise exception 'Plus d’indice disponible à ce niveau.';
  end if;
  update emovie_moteur_joueurs set indices_reveles = indices_reveles + 1, vu_a = now()
   where room_id = p_room and user_id = auth.uid();
  return emovie_moteur_etat(p_room);
end $$;

-- Réponse simultanée : une par manche, validée et notée ici.
-- Le retour ne dit jamais si c'est correct avant la révélation commune.
-- p_valeur : texte (choix/nombre/nom, ou JSON structuré en secours).
-- p_reponse : jsonb structuré (ordre/liste/paires/draft). Ancien client
-- M01–M03 : appels à 2 arguments inchangés (p_reponse a un défaut).
drop function if exists public.emovie_moteur_repondre(uuid, text);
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
        obj jsonb; bonnes_paires int; total_obj int; cout_total int; valeur_totale int;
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
           coalesce(sum((rep->'valeurs'->>x)::int), 0)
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
        greatest(1, coalesce((rep->>'max_possible')::int, 1)))::int);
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

-- Manche suivante / fin : hôte ou secours ; après 30 s de révélation,
-- n'importe quel présent peut avancer (anti-blocage).
create or replace function public.emovie_moteur_suivante(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  perform emovie_moteur_avancer(p_room);
  select * into g from emovie_moteur_parties where room_id = p_room;
  if not found or g.phase <> 'revelation' then raise exception 'Pas de révélation en cours.'; end if;
  if not emovie_moteur_hote_ou_secours(p_room)
     and g.revelation_a > now() - interval '30 seconds' then
    raise exception 'L’hôte enchaîne la manche suivante (secours après 30 s).';
  end if;
  if g.manche >= g.manches then
    update emovie_moteur_parties set phase = 'fini', revelation_a = now(),
      updated_at = now() where room_id = p_room;
    perform qiduel_system_msg(p_room, 'Partie ' || g.code || ' terminée');
  else
    update emovie_moteur_parties set manche = manche + 1, updated_at = now()
     where room_id = p_room;
    perform emovie_moteur_nouvelle_manche(p_room);
  end if;
  perform qiduel_touch(p_room);
  return emovie_moteur_etat(p_room);
end $$;

-- Secours hôte : révéler sans attendre un téléphone disparu.
create or replace function public.emovie_moteur_forcer(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties;
begin
  if not qiduel_is_member(p_room) then raise exception 'Salon introuvable'; end if;
  if not emovie_moteur_hote_ou_secours(p_room) then
    raise exception 'Action réservée à l’hôte (ou secours si l’hôte a disparu).';
  end if;
  select * into g from emovie_moteur_parties where room_id = p_room;
  if not found then raise exception 'Aucune partie en cours.'; end if;
  if g.phase = 'question' then
    perform emovie_moteur_reveler(p_room);
    perform qiduel_system_msg(p_room, 'Révélation forcée par l’hôte (téléphone disparu)');
    return emovie_moteur_etat(p_room);
  elsif g.phase = 'revelation' then
    return emovie_moteur_suivante(p_room);
  end if;
  raise exception 'Partie déjà terminée : lance la revanche.';
end $$;

revoke all on function public.emovie_distance(text, text),
  public.emovie_moteur_chrono_defaut(text),
  public.emovie_moteur_hote_ou_secours(uuid),
  public.emovie_moteur_nouvelle_manche(uuid),
  public.emovie_moteur_reveler(uuid),
  public.emovie_moteur_avancer(uuid)
  from public, anon, authenticated;
revoke all on function public.emovie_moteur_etat(uuid),
  public.emovie_moteur_demarrer(uuid, text, int, text, int),
  public.emovie_moteur_indice(uuid),
  public.emovie_moteur_repondre(uuid, text, jsonb),
  public.emovie_moteur_suivante(uuid),
  public.emovie_moteur_forcer(uuid)
  from public, anon;
grant execute on function public.emovie_moteur_etat(uuid),
  public.emovie_moteur_demarrer(uuid, text, int, text, int),
  public.emovie_moteur_indice(uuid),
  public.emovie_moteur_repondre(uuid, text, jsonb),
  public.emovie_moteur_suivante(uuid),
  public.emovie_moteur_forcer(uuid)
  to authenticated;

-- Nettoyage v31 : anciennes questions A015 absentes de la génération
-- actuelle (upsert seul ne les supprimait pas). Ciblé et idempotent.
delete from public.emovie_moteur_banque
where code = 'A015'
  and id in (
    'A015-041','A015-042','A015-043','A015-044','A015-045','A015-046',
    'A015-047','A015-048','A015-049','A015-050','A015-051','A015-052',
    'A015-053','A015-054','A015-055','A015-056','A015-057','A015-058',
    'A015-059','A015-060','A015-061','A015-062','A015-063','A015-064',
    'A015-065','A015-066','A015-067','A015-068','A015-069','A015-070',
    'A015-071','A015-072','A015-073','A015-074'
  );

-- eMovie moteurs partie 11 — fonctions RPC et droits
-- Appliquer dans l'ordre numérique, après schema.sql et imposteur.sql. Idempotent, ne supprime rien.

-- Hôte, ou secours si l'hôte a disparu (parti/absent, ou plus vu depuis 60 s
-- pendant une partie). Évite qu'un téléphone éteint bloque tout le salon.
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
    a_repondu = false, valeur = null, correct = null, points_manche = null,
    detail = null, repondu_a = null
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
create or replace function public.emovie_moteur_etat(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r qiduel_rooms; g emovie_moteur_parties; q emovie_moteur_banque;
        moi emovie_moteur_joueurs; indices_max int; revele boolean;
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
  return jsonb_build_object(
    'phase', g.phase, 'code', g.code, 'moteur', g.moteur,
    'partie_no', g.partie_no, 'manche', g.manche, 'manches', g.manches,
    'niveau', g.niveau, 'chrono_sec', g.chrono_sec,
    'deadline_ms', case when g.deadline is null then null
      else (extract(epoch from g.deadline) * 1000)::bigint end,
    'serveur_ms', (extract(epoch from now()) * 1000)::bigint,
    'question', q.question,
    'choix', case when g.moteur = 'M02' then q.choix else null end,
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
        'resultats', (select coalesce(jsonb_agg(jsonb_build_object(
            'pseudo', j.pseudo, 'valeur', j.valeur, 'correct', coalesce(j.correct, false),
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
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_code !~ '^F0(0[1-9]|1[0-5])$' then
    raise exception 'Fiche online inconnue : % (F001–F015 seulement)', p_code;
  end if;
  moteur := case when p_code <= 'F005' then 'M01'
                 when p_code <= 'F010' then 'M02' else 'M03' end;
  if p_manches not in (3, 5, 10) then raise exception 'Manches : 3, 5 ou 10'; end if;
  if p_niveau not in ('facile', 'normal', 'expert') then raise exception 'Niveau inconnu'; end if;
  chrono := coalesce(p_chrono_sec,
    case moteur when 'M01' then 45 when 'M02' then 10 else 8 end);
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
create or replace function public.emovie_moteur_repondre(p_room uuid, p_valeur text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g emovie_moteur_parties; q emovie_moteur_banque; moi emovie_moteur_joueurs;
        v text := nullif(trim(coalesce(p_valeur, '')), '');
        est_correct boolean := false; pts int := 0; det text; bonus int := 0;
        restant_ms numeric; seuil int; d_rep int; ambigu boolean;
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
  if g.chrono_sec > 0 and g.deadline is not null then
    restant_ms := extract(epoch from (g.deadline - now())) * 1000;
    bonus := greatest(0, least(50, round(50 * restant_ms / (g.chrono_sec * 1000))::int));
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
  update emovie_moteur_joueurs set
    a_repondu = true, valeur = v, correct = est_correct, points_manche = pts,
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
  public.emovie_moteur_hote_ou_secours(uuid),
  public.emovie_moteur_nouvelle_manche(uuid),
  public.emovie_moteur_reveler(uuid),
  public.emovie_moteur_avancer(uuid)
  from public, anon, authenticated;
revoke all on function public.emovie_moteur_etat(uuid),
  public.emovie_moteur_demarrer(uuid, text, int, text, int),
  public.emovie_moteur_indice(uuid),
  public.emovie_moteur_repondre(uuid, text),
  public.emovie_moteur_suivante(uuid),
  public.emovie_moteur_forcer(uuid)
  from public, anon;
grant execute on function public.emovie_moteur_etat(uuid),
  public.emovie_moteur_demarrer(uuid, text, int, text, int),
  public.emovie_moteur_indice(uuid),
  public.emovie_moteur_repondre(uuid, text),
  public.emovie_moteur_suivante(uuid),
  public.emovie_moteur_forcer(uuid)
  to authenticated;

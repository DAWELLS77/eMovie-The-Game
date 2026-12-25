-- eMovie v57 — nettoyage après reseed Compose top1500+150 légendes+33 héros.
-- À appliquer APRÈS compose-entites-parties/partie-01..19.sql.
-- Seul id live absent du pool final : doublon actuel de la légende Modrić.
-- Idempotent. Ne pas appliquer purge-joueurs-v55.sql (obsolète : 858/859
-- ids reviennent dans le top1500 ; le delete-all XI est inutile, pack XI
-- 432 restauré identique au live).
delete from public.emovie_compose_entites
 where univers = 'football' and id = 'joueur-luka-modric-476';

-- Vérifications de comptes (résultat attendu en commentaire) :
select univers, count(*) as entites from public.emovie_compose_entites
 group by univers order by univers;
-- attendu : anime 134, cinema 57, football 1683
select count(*) as xi from public.emovie_xi_entites;        -- attendu : 432
select count(*) as zero from public.emovie_zero_questions;  -- attendu : 305

-- eMovie v31 — nettoyage ciblé de la banque moteur (2026-12-23).
-- Cause de l'écart 4525 vs 4491 : les insertions v31 sont des upserts ;
-- elles ne suppriment pas les anciennes questions absentes de la nouvelle
-- génération. Comparaison ancienne banque 2716 (commit 4454e25) vs banque
-- v31 4491 : exactement 34 identifiants obsolètes, tous A015-041..A015-074.
-- La génération v31 ne contient que A015-001..A015-040.
-- Idempotent : réappliquer ne supprime rien de plus. Aucune autre table
-- n'est modifiée ; la clé étrangère des parties protège une question
-- éventuellement en cours d'utilisation (échec sans suppression partielle).

begin;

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

commit;

select
  count(*) as questions_banque,
  count(*) filter (where code = 'A015') as questions_a015,
  count(*) filter (
    where id between 'A015-041' and 'A015-074'
  ) as obsoletes_restantes
from public.emovie_moteur_banque;

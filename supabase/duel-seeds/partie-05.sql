-- eMovie Duel online — XI partie 05/9 (32 joueurs)
-- Généré par generer-duel-seeds.mjs depuis app/xi-aveugle-data.js.
-- Appliquer après supabase/duel.sql, dans l’ordre numérique.
-- Upsert idempotent, ne supprime rien. valeur en M€, annee = repère du pack.

insert into public.emovie_xi_entites
  (id, nom, poste, valeur, annee, club, pays, caps) values
  ('xi-401', 'Dušan Tadić', 'AD', 17, 2016, 'Southampton FC', 'Serbia', 111),
  ('xi-402', 'Andrija Zivkovic', 'AD', 7, 2017, 'SL Benfica', 'Serbia', 62),
  ('xi-403', 'Brahim Díaz', 'AD', 22, 2022, 'AC Milan', 'Morocco', 32),
  ('xi-404', 'Mousa Tamari', 'AD', 8, 2024, 'Montpellier HSC', 'Jordan', 80),
  ('xi-405', 'Abbosbek Fayzullaev', 'AD', 8, 2025, 'CSKA Moscow', 'Uzbekistan', 35),
  ('xi-406', 'Vaclav Cerny', 'AD', 8, 2023, 'FC Twente Enschede', 'Czech Republic', 30),
  ('xi-407', 'Jan Thielmann', 'AD', 7.5, 2023, '1.FC Köln', 'Germany', 20),
  ('xi-408', 'Nordin Amrabat', 'AD', 5, 2016, 'Watford FC', 'Morocco', 64),
  ('xi-409', 'Patrick Wimmer', 'AD', 15, 2024, 'VfL Wolfsburg', 'Austria', 32),
  ('xi-410', 'Yéremy Pino', 'AD', 35, 2025, 'Crystal Palace', 'Spain', 25),
  ('xi-411', 'Erik Lamela', 'AD', 20, 2020, 'Tottenham Hotspur', 'Argentina', 25),
  ('xi-412', 'Amad Diallo', 'AD', 25, 2024, 'Manchester United', 'Cote d''Ivoire', 23),
  ('xi-413', 'Oscar Bobb', 'AD', 30, 2026, 'Fulham FC', 'Norway', 25),
  ('xi-414', 'Andreas Skov Olsen', 'AD', 18, 2024, 'Club Brugge KV', 'Denmark', 40),
  ('xi-415', 'Takefusa Kubo', 'AD', 50, 2024, 'Real Sociedad', 'Japan', 50),
  ('xi-416', 'Dorgeles Nene', 'AD', 20, 2026, 'Fenerbahce', 'Mali', 32),
  ('xi-417', 'Geny Catamo', 'AD', 25, 2026, 'Sporting CP', 'Mozambique', 42),
  ('xi-418', 'Nicolas Pépé', 'AD', 18, 2023, 'OGC Nice', 'Cote d''Ivoire', 57),
  ('xi-419', 'David Brooks', 'AD', 18, 2021, 'AFC Bournemouth', 'Wales', 45),
  ('xi-420', 'Dango Ouattara', 'AD', 35, 2026, 'Brentford FC', 'Burkina Faso', 40),
  ('xi-421', 'Yankuba Minteh', 'AD', 45, 2026, 'Brighton & Hove Albion', 'The Gambia', 20),
  ('xi-422', 'Pedro Neto', 'AD', 55, 2024, 'Wolverhampton Wanderers', 'Portugal', 30),
  ('xi-423', 'Bryan Mbeumo', 'AD', 80, 2026, 'Manchester United', 'Cameroon', 32),
  ('xi-424', 'Raheem Sterling', 'AD', 120, 2018, 'Manchester City', 'England', 82),
  ('xi-425', 'Mohammed Kudus', 'AD', 55, 2025, 'Tottenham Hotspur', 'Ghana', 46),
  ('xi-426', 'Ismaïla Sarr', 'AD', 40, 2026, 'Crystal Palace', 'Senegal', 87),
  ('xi-427', 'Federico Bernardeschi', 'AD', 45, 2019, 'Juventus FC', 'Italy', 39),
  ('xi-428', 'Federico Chiesa', 'AD', 48, 2020, 'ACF Fiorentina', 'Italy', 51),
  ('xi-429', 'Jarrod Bowen', 'AD', 42, 2022, 'West Ham United', 'England', 22),
  ('xi-430', 'Leroy Sané', 'AD', 100, 2018, 'Manchester City', 'Germany', 80),
  ('xi-431', 'Anthony Elanga', 'AD', 55, 2025, 'Newcastle United', 'Sweden', 34),
  ('xi-432', 'Brennan Johnson', 'AD', 50, 2024, 'Tottenham Hotspur', 'Wales', 45)
on conflict (id) do update set
  nom = excluded.nom, poste = excluded.poste, valeur = excluded.valeur,
  annee = excluded.annee, club = excluded.club, pays = excluded.pays,
  caps = excluded.caps;

'use strict';
/* QIDUEL — branchement online (PROMPT 006).
   À remplir UNE fois, après création du projet Supabase gratuit QIDUEL
   (séparé de NOETIQ) et application de supabase/schema.sql :
   - supabaseUrl : https://<ref-du-projet>.supabase.co
   - publishableKey : clé publishable / anon du projet (publique par design,
     protégée par RLS). JAMAIS la clé service_role ici, jamais dans le dépôt.
   Tant que c'est vide, l'app affiche honnêtement l'étape de branchement
   et ne simule aucun salon en ligne. Le mode local reste 100 % réel. */
const QIDUEL_ONLINE = {
  supabaseUrl: '',
  publishableKey: '',
};
if (typeof module !== 'undefined' && module.exports) module.exports = QIDUEL_ONLINE;

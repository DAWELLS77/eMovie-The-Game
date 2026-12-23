'use strict';
/* eMovie : The Game — branchement online Supabase (projet eMovie).
   Clé publishable publique par design, protégée par RLS.
   JAMAIS la clé service_role ici, jamais dans le dépôt. */
const QIDUEL_ONLINE = {
  supabaseUrl: 'https://dsqtgihaspkyustujqot.supabase.co',
  publishableKey: 'sb_publishable_EGd6d9ibNkwruiuBvAWWfg_gLRVGaXV',
};
if (typeof module !== 'undefined' && module.exports) module.exports = QIDUEL_ONLINE;

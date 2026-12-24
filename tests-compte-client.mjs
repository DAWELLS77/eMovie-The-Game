import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('./app/compte-online.js');
let n = 0; const t = (c, m) => { assert(c, m); n++; };
const lire = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

/* --- Logique pure : session dans le fragment d'URL (retour Google) --- */
const s = C.parseHashSession('#access_token=aaa&refresh_token=bbb&expires_in=1800&token_type=bearer', 1000000);
t(s && s.access_token === 'aaa' && s.refresh_token === 'bbb', 'jetons capturés');
t(s.expires_at === 1000 + 1800, 'expiration calculée');
t(C.parseHashSession('#access_token=aaa') === null, 'session incomplète refusée');
t(C.parseHashSession('') === null && C.parseHashSession('#erreur=x') === null, 'fragment vide ou erreur');
t(C.parseHashSession('#access_token=a&refresh_token=r&type=recovery').type === 'recovery', 'type récupération conservé');

/* --- Logique pure : clé d'alerte navigateur --- */
t([...C.urlB64ToUint8('AQID')] .join() === '1,2,3', 'base64 classique');
t([...C.urlB64ToUint8('-_8')].join() === '251,255', 'base64 url-safe sans padding');
t(C.urlB64ToUint8('').length === 0, 'clé vide = aucun octet');

/* --- Logique pure : événement de progression --- */
const ev = C.evenementProgression('Victoire', 'Football', 'partie-1');
t(ev.id === 'partie-1' && ev.type === 'victoire' && ev.univers === 'football', 'événement normalisé, id stable');
t(C.evenementProgression('victoire', 'mars') === null, 'univers inconnu refusé');
t(C.evenementProgression('', 'anime') === null, 'type vide refusé');
t(C.evenementProgression('defaite', 'cinema').id.length > 5, 'id généré si absent');

/* --- Messages joueur : jamais de code technique --- */
const e404 = new Error('Could not find the function public.emovie_compte_snapshot'); e404.statut = 404;
t(C.messageJoueur(e404) === 'Synchronisation bientôt disponible', 'fonction absente = bientôt disponible');
t(C.messageJoueur(new Error('Invalid login credentials')) === 'Email ou mot de passe incorrect.', 'identifiants traduits');
t(!/pgrst|supabase|rpc|sql/i.test(C.messageJoueur(new Error('PGRST202 schema cache'))), 'aucun jargon affiché');
t(C.messageJoueur(new Error('Failed to fetch')).includes('réessaie'), 'réseau traduit simplement');

/* --- Normalisation défensive des lignes serveur --- */
const ami = C.normaliserJoueur({ pseudo: 'Clara', public_id: 'QD-ABC234', user_id: 'u1', en_ligne: true, avatar: 'ninja' });
t(ami.pseudo === 'Clara' && ami.idPublic === 'QD-ABC234' && ami.userId === 'u1' && ami.enLigne, 'ami en ligne normalisé');
t(C.normaliserJoueur({ pseudo: 'Paul', statut: 'hors-ligne' }).enLigne === false, 'ami hors ligne');
t(C.normaliserJoueur({}) === null && C.normaliserJoueur(null) === null, 'ligne vide ignorée');
const cl = C.normaliserClassement([{ pseudo: 'B', points: 1200, rang: 2 }, { pseudo: 'A', xp: 1400, position: 1, parties: 9, victoires: 6 }]);
t(cl[0].pseudo === 'A' && cl[0].points === 1400 && cl[1].position === 2, 'classement trié par rang');
t(C.normaliserClassement({ classement: [{ pseudo: 'X', score: 10 }] })[0].points === 10, 'classement enveloppé accepté');
t(C.normaliserClassement(null).length === 0, 'classement vide sûr');

/* --- Présence des intégrations --- */
const compte = lire('./app/compte-online.js');
const index = lire('./app/index.html');
const sw = lire('./app/sw.js');
const social = lire('./app/social.js');
const competitif = lire('./app/competitif.js');
const progression = lire('./app/progression.js');
const notifications = lire('./app/notifications.js');
const styles = lire('./app/styles.css');

t(compte.includes("window.EMOVIE_COMPTE"), 'module exposé au navigateur');
t(compte.includes("'emovie-online-session'"), 'session partagée avec les salons');
t(compte.includes("'emovie-progression-file'"), 'file de progression hors ligne');
for (const rpc of ['emovie_compte_snapshot', 'emovie_ami_demander', 'emovie_ami_repondre', 'emovie_ami_retirer',
  'emovie_bloquer', 'emovie_signaler', 'emovie_presence_battement', 'emovie_progression_synchroniser',
  'emovie_classement_mondial', 'emovie_notifications_lire', 'emovie_push_enregistrer', 'emovie_push_supprimer'])
  t(compte.includes(rpc), 'RPC branchée : ' + rpc);
for (const param of ['p_pseudo', 'p_public_id', 'p_presence_visible', 'p_cible', 'p_de', 'p_accepter',
  'p_user', 'p_bloquer', 'p_raison', 'p_statut', 'p_evenements', 'p_univers', 'p_limite', 'p_ids',
  'p_endpoint', 'p_p256dh', 'p_auth'])
  t(compte.includes(param), 'paramètre du contrat : ' + param);
t(compte.includes("method: 'PUT'") && compte.includes('/auth/v1/user'), 'liaison email sur le compte invité');
t(compte.includes('/auth/v1/authorize?provider=google&redirect_to='), 'redirection Google');
t(compte.includes('/auth/v1/recover'), 'récupération de mot de passe');
t(compte.includes('grant_type=password') && compte.includes('grant_type=refresh_token'), 'connexion email + rafraîchissement');
t(compte.includes('60000') && compte.includes('visibilitychange'), 'présence 60 s + visibilité');
t(compte.includes('vapidPublicKey') && compte.includes('applicationServerKey'), 'alertes seulement si clé fournie');
t(compte.includes('arrivent bientôt'), 'message honnête si alertes indisponibles');

t(index.indexOf('social.js') < index.indexOf('compte-online.js'), 'script compte après le profil');
t(index.indexOf('compte-online.js') < index.indexOf('competitif.js'), 'script compte avant le compétitif');
t(sw.includes("'compte-online.js'"), 'module dans le cache hors ligne');
t(sw.includes("const CACHE = 'qiduel-v43'"), 'cache v43');

t(social.includes('Compte synchronisé') && social.includes('Continuer avec Google'), 'carte compte dans le profil');
t(social.includes('Mode invité') && social.includes('Synchroniser maintenant'), 'états invité et synchronisation');
t(social.includes('EMOVIE_COMPTE.demanderAmi') && social.includes('Demande envoyée à'), 'demande d’ami envoyée au serveur');
t(!social.includes('envoi online à brancher') && !social.includes('Demande préparée'), 'plus de fausse demande préparée');
t(social.includes('gardée sur cet appareil'), 'repli local dit clairement');
t(social.includes('appliquerOnline') && social.includes('LIB_PRESENCE'), 'fusion serveur + présence amis');
t(social.includes('noterProgression'), 'résultats vers la file de progression');

t(competitif.includes('🌍 Mondial') && competitif.includes('classementMondial'), 'onglet classement mondial');
t(competitif.includes('sans faux joueur'), 'repli mondial honnête');
t(progression.includes('Synchroniser ma progression') && progression.includes('synchroniserProgression'), 'bouton de synchronisation progression');
t(notifications.includes('EMOVIE_COMPTE') && notifications.includes('activerPush'), 'réglages alertes via le compte');
t(notifications.includes('notificationsLire'), 'lecture des notifications synchronisée');
t(styles.includes('.compte-carte') && styles.includes('.presence.en-ligne') && styles.includes('.btn-google'), 'styles premium du compte');

console.log('tests-compte-client: ' + n + ' assertions vertes');

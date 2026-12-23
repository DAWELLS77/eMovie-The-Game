// eMovie — envoi de notifications Web Push à un utilisateur.
//
// Appel serveur-à-serveur uniquement : POST JSON
//   { "user_id": "<uuid>", "titre": "...", "texte": "...", "url": "/" }
// avec l'en-tête  x-emovie-push-secret: <PUSH_TRIGGER_SECRET>.
// Sans ce secret exact, rien n'est envoyé (401).
//
// Secrets lus UNIQUEMENT depuis l'environnement de la fonction :
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (ex. mailto:...),
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, PUSH_TRIGGER_SECRET.
// Aucun secret dans ce fichier, aucun secret journalisé.

// @ts-ignore : module chargé depuis esm.sh au runtime Deno.
import webpush from "https://esm.sh/web-push@3.6.7";

type Abonnement = { endpoint: string; p256dh: string; auth: string };

function reponseJson(corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { "content-type": "application/json" },
  });
}

// Comparaison à durée constante (évite de fuiter le secret par timing).
function secretEgal(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ba.length ^ bb.length;
  const n = Math.max(ba.length, bb.length);
  for (let i = 0; i < n; i++) {
    diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== "POST") {
    return reponseJson({ ok: false, erreur: "POST requis" }, 405);
  }

  const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
  const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
  const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "";
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const triggerSecret = Deno.env.get("PUSH_TRIGGER_SECRET") ?? "";

  if (!vapidPublic || !vapidPrivate || !vapidSubject || !supabaseUrl ||
      !serviceRoleKey || !triggerSecret) {
    return reponseJson({ ok: false, erreur: "fonction push non configurée" }, 500);
  }

  const secretRecu = req.headers.get("x-emovie-push-secret") ?? "";
  if (!secretEgal(secretRecu, triggerSecret)) {
    return reponseJson({ ok: false, erreur: "non autorisé" }, 401);
  }

  let corps: Record<string, unknown>;
  try {
    corps = await req.json();
  } catch {
    return reponseJson({ ok: false, erreur: "JSON invalide" }, 400);
  }

  const userId = String(corps.user_id ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    return reponseJson({ ok: false, erreur: "user_id invalide" }, 400);
  }
  const titre = String(corps.titre ?? corps.title ?? "eMovie").slice(0, 120);
  const texte = String(corps.texte ?? corps.body ?? "").slice(0, 500);
  const url = String(corps.url ?? "/").slice(0, 512);
  const type = String(corps.type ?? "info").slice(0, 64);

  const entetesRest = {
    apikey: serviceRoleKey,
    authorization: `Bearer ${serviceRoleKey}`,
    "content-type": "application/json",
  };

  // Lecture des abonnements de l'utilisateur via REST (clé service role,
  // côté serveur uniquement : la table n'est pas lisible par les clients).
  const lecture = await fetch(
    `${supabaseUrl}/rest/v1/emovie_push_abonnements` +
      `?user_id=eq.${encodeURIComponent(userId)}&select=endpoint,p256dh,auth`,
    { headers: entetesRest },
  );
  if (!lecture.ok) {
    return reponseJson({ ok: false, erreur: "lecture des abonnements impossible" }, 502);
  }
  const abonnements = (await lecture.json()) as Abonnement[];

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
  const charge = JSON.stringify({ titre, title: titre, texte, body: texte, url, type });

  let envoyes = 0;
  let supprimes = 0;
  let echecs = 0;

  for (const abonnement of abonnements) {
    try {
      await webpush.sendNotification(
        {
          endpoint: abonnement.endpoint,
          keys: { p256dh: abonnement.p256dh, auth: abonnement.auth },
        },
        charge,
      );
      envoyes++;
    } catch (err) {
      const statut = (err as { statusCode?: number })?.statusCode;
      if (statut === 404 || statut === 410) {
        // Abonnement mort (app désinstallée, permission révoquée…) : purge.
        const suppression = await fetch(
          `${supabaseUrl}/rest/v1/emovie_push_abonnements` +
            `?endpoint=eq.${encodeURIComponent(abonnement.endpoint)}`,
          { method: "DELETE", headers: entetesRest },
        );
        if (suppression.ok) supprimes++;
        else echecs++;
      } else {
        echecs++;
      }
    }
  }

  return reponseJson({
    ok: true,
    abonnements: abonnements.length,
    envoyes,
    supprimes,
    echecs,
  });
});

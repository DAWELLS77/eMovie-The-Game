#!/usr/bin/env python3
"""Génère les packs chargés à la demande (v31, lot données/images) :
app/data-anime.js, app/data-cinema.js, app/data-foot-extra.js.
Questions plafonnées par variante, images référencées seulement
(+ échantillon héros), data URI WebP (connecteur GitHub = UTF-8).
Seules les variantes >= 20 questions sont embarquées."""
import base64, json, os, re

RACINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app")
SEUIL = 20

def data_uri(chemin):
    with open(chemin, "rb") as f:
        return "data:image/webp;base64," + base64.b64encode(f.read()).decode()

def ecrire(nom_global, pack, fichier, entete):
    corps = json.dumps(pack, ensure_ascii=False, separators=(",", ":"))
    texte = entete + "\nwindow." + nom_global + " = " + corps + ";\n" \
        "if (typeof module !== 'undefined' && module.exports) module.exports = window." + nom_global + ";\n"
    chemin = os.path.join(RACINE, fichier)
    with open(chemin, "w", encoding="utf-8") as f:
        f.write(texte)
    print(fichier, len(texte.encode("utf-8")), "octets",
          sum(pack["variantes"].values()), "questions",
          len(pack["images"]), "images")
    return pack["variantes"]

def nettoyer(obj):
    if isinstance(obj, str):
        s = re.sub(r"\|dab=[^)\]]*", "", obj)
        s = s.replace("Ademola Lookman Triplé", "Ademola Lookman")
        return s
    if isinstance(obj, list):
        return [nettoyer(x) for x in obj]
    if isinstance(obj, dict):
        return {k: nettoyer(v) for k, v in obj.items()}
    return obj

# ---------- anime (Kitsu, FAIR_USE_REVIEW interne non commercial) ----------
man_a = json.load(open(os.path.join(RACINE, "assets-anime/manifest.json"), encoding="utf-8"))
questions_a, variantes_a = {}, {}
for code, qs in sorted(man_a["questions"].items()):
    if len(qs) >= SEUIL:
        questions_a[code] = nettoyer(qs[:40])
        variantes_a[code] = len(questions_a[code])
noms_a = {}
for e in man_a["entites"]["anime"]:
    noms_a[e["image"]] = (e["titre"], e.get("sourceUrl"))
for e in man_a["entites"]["personnages"]:
    noms_a[e["image"]] = (e["nom"], e.get("sourceUrl"))
refs_a = []
for qs in questions_a.values():
    for q in qs:
        if q.get("image") and q["image"] not in refs_a:
            refs_a.append(q["image"])
# échantillon héros pour les fiches (images non référencées par une question)
heros_a = [p for p in sorted(noms_a) if p not in refs_a][::20][:20]
images_a, credits_a = {}, {}
for rel in refs_a + heros_a:
    chemin = os.path.join(RACINE, "assets-anime", rel)
    if not os.path.exists(chemin):
        continue
    nom, url = noms_a.get(rel, (rel, None))
    images_a[rel] = data_uri(chemin)
    credits_a[rel] = {"nom": nom, "licence": "FAIR_USE_REVIEW",
                      "usage": "INTERNAL_DEV_ONLY", "commercial": False,
                      "source": "Kitsu API", "sourceUrl": url}
pack_a = {
    "meta": {"titre": "eMovie — données anime (lot 2)", "version": "anime-lot2-2026-12-23",
             "genereLe": "2026-12-23", "licence": "FAIR_USE_REVIEW",
             "usage": "INTERNAL_DEV_ONLY", "commercial": False,
             "avertissement": man_a["meta"].get("avertissement", ""),
             "source": "Kitsu API (https://kitsu.app/api/edge), vérifié le 2026-12-23"},
    "comptes": {"anime": man_a["comptes"]["anime"],
                "personnages": man_a["comptes"]["personnages"],
                "studios": man_a["comptes"].get("studios"),
                "images": len(images_a),
                "questions": sum(variantes_a.values())},
    "variantes": variantes_a, "questions": questions_a,
    "images": images_a, "credits": credits_a,
}
va = ecrire("EMOVIE_DATA_ANIME", pack_a, "data-anime.js",
            "/* eMovie — pack anime chargé à la demande (lot 2, 2026-12-23).\n"
            "   Kitsu, licence FAIR_USE_REVIEW / INTERNAL_DEV_ONLY / commercial:false. */")

# ---------- cinéma (Wikidata CC0, Commons libres vérifiées) ----------
man_c = json.load(open(os.path.join(RACINE, "assets-cinema/manifest.json"), encoding="utf-8"))
qs_c = json.load(open(os.path.join(RACINE, "assets-cinema/questions.json"), encoding="utf-8"))
entites_c = {e["qid"]: e for e in man_c["entites"] + man_c.get("roles_entites", [])}
par_code = {}
for q in qs_c["questions"]:
    par_code.setdefault(q["code"], []).append(q)
questions_c, variantes_c = {}, {}
for code, qs in sorted(par_code.items()):
    if len(qs) < SEUIL:
        continue
    retenues = []
    for q in qs[:24]:
        q = nettoyer(dict(q))
        q.pop("valeurs", None)
        q["image"] = None
        for qid in q.get("entites", []):
            e = entites_c.get(qid)
            if e and e["image"].get("local"):
                q["image"] = e["image"]["local"]
                break
        retenues.append(q)
    questions_c[code] = retenues
    variantes_c[code] = len(retenues)
refs_c = []
for qs in questions_c.values():
    for q in qs:
        if q.get("image") and q["image"] not in refs_c:
            refs_c.append(q["image"])
par_local = {}
for e in man_c["entites"] + man_c.get("roles_entites", []):
    if e["image"].get("local"):
        par_local[e["image"]["local"]] = e
refs_c = refs_c[::3][:70]
heros_c = [p for p in sorted(par_local) if p not in refs_c][::20][:20]
for qs in questions_c.values():
    for q in qs:
        if q.get('image') not in refs_c: q['image'] = None
images_c, credits_c = {}, {}
for rel in refs_c + heros_c:
    e = par_local.get(rel)
    if not e:
        continue
    img = e["image"]
    assert img["statut"] == "LIBRE_VERIFIE" and img["commercial"], e["qid"]
    chemin = os.path.join(RACINE, "assets-cinema", rel)
    if not os.path.exists(chemin):
        continue
    images_c[rel] = data_uri(chemin)
    credits_c[rel] = {
        "nom": e["nom"], "licence": img["licence"], "licenceUrl": img.get("licence_url"),
        "auteur": img.get("auteur"), "credit": img.get("credit"),
        "pageCommons": img.get("page_commons"),
        "attributionRequise": img.get("attribution_requise") == "true",
        "statut": "LIBRE_VERIFIE", "commercial": True}
pack_c = {
    "meta": {"titre": "eMovie — données cinéma & séries (lot 2)", "genereLe": "2026-12-23",
             "licence": "Wikidata CC0 ; images Wikimedia Commons libres vérifiées par fichier",
             "commercial": True,
             "limites": ["Listes Wikidata non exhaustives ; formulations « selon Wikidata / base eMovie ».",
                         "Box-office/budgets/saisons : snapshot du 2026-12-23.",
                         "Images films/séries Commons = souvent logos/lieux, pas affiches officielles."]},
    "comptes": {"films": man_c["comptes"]["entites"]["film"],
                "acteurs": man_c["comptes"]["entites"]["actor"],
                "realisateurs": man_c["comptes"]["entites"]["director"],
                "series": man_c["comptes"]["entites"]["series"],
                "images": len(images_c),
                "questions": sum(variantes_c.values())},
    "variantes": variantes_c, "questions": questions_c,
    "images": images_c, "credits": credits_c,
}
vc = ecrire("EMOVIE_DATA_CINEMA", pack_c, "data-cinema.js",
            "/* eMovie — pack cinéma chargé à la demande (lot 2, 2026-12-23).\n"
            "   Wikidata CC0, images Commons libres vérifiées. TMDB non utilisé. */")

# ---------- football extra (Wikidata CC0 + Commons stades libres) ----------
qs_f = json.load(open(os.path.join(RACINE, "assets-foot-extra/questions.json"), encoding="utf-8"))
par_code_f = {}
for q in qs_f["questions"]:
    par_code_f.setdefault(q["code"], []).append(q)
questions_f, variantes_f = {}, {}
images_f, credits_f = {}, {}
for code, qs in sorted(par_code_f.items()):
    if len(qs) < SEUIL:
        continue
    retenues = []
    for q in qs[:24]:
        q = nettoyer(dict(q))
        img = q.get("image")
        if isinstance(img, dict) and img.get("fichier"):
            rel = "F/stade/" + os.path.basename(img["fichier"])
            chemin = os.path.join(RACINE, "assets-foot-extra", img["fichier"])
            if os.path.exists(chemin):
                images_f[rel] = data_uri(chemin)
                credits_f[rel] = {"nom": q.get("reponse"), "licence": img.get("licence"),
                                  "auteur": img.get("auteur"), "pageCommons": img.get("page_commons"),
                                  "attributionRequise": True, "statut": "LIBRE_VERIFIE",
                                  "commercial": True}
                q["image"] = rel
            else:
                q["image"] = None
        retenues.append(q)
    questions_f[code] = retenues
    variantes_f[code] = len(retenues)
pack_f = {
    "meta": {"titre": "eMovie — données football extra (lot 2026-12-23)",
             "genereLe": "2026-12-23",
             "licence": "Wikidata CC0 ; listes en.wikipedia CC BY-SA citées ; photos stades Commons libres vérifiées",
             "commercial": True},
    "comptes": {"images": len(images_f), "questions": sum(variantes_f.values())},
    "variantes": variantes_f, "questions": questions_f,
    "images": images_f, "credits": credits_f,
}
vf = ecrire("EMOVIE_DATA_FOOT_EXTRA", pack_f, "data-foot-extra.js",
            "/* eMovie — pack football extra chargé à la demande (2026-12-23).\n"
            "   Buts/sélections/transferts/titres datés Wikidata CC0, stades Commons libres. */")

print("REGISTRE A", json.dumps(va))
print("REGISTRE C", json.dumps(vc))
print("REGISTRE F", json.dumps(vf))

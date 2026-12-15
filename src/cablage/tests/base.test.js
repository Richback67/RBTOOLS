"use strict";
// Tests du moteur : modifications perso (appliquer, enregistrer, supprimer, rétablir, dupliquer, valider…)
(function(){
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const origine = () => ({
    connecteurs: [{ id: "bnc", nom: "BNC" }, { id: "hdmi-a", nom: "HDMI A" }],
    signaux: [{ id: "sdi-3g", nom: "3G-SDI", famille: "sdi", niveau: 3 }, { id: "hdmi-1080p", nom: "HDMI 1080p", famille: "hdmi", niveau: 1 }],
    categories: [{ id: "melangeur", nom: "Mélangeur", domaine: "video" }],
    appareils: [
      { id: "a.x", marque: "A", modele: "X", categorie: "melangeur", u: 0, poids: 1,
        ports: [{ id: "in-1", nom: "In 1", connecteur: "bnc", signaux: ["sdi-3g"], sens: "in" }] },
      { id: "a.y", marque: "A", modele: "Y", categorie: "melangeur", u: 1, poids: 2, ports: [] },
      { id: "a.z", marque: "A", modele: "Z", categorie: "melangeur", u: 1, poids: 2, ports: [] }
    ],
    cables: [{ id: "bnc-bnc-1m", nom: "BNC 1 m", connecteurA: "bnc", connecteurB: "bnc", longueur: 1, signaux: ["sdi-3g"] }]
  });
  const ids = (base, t) => base[t].map(o => o.id);
  const etat = (base, t, id) => base[t].find(o => o.id === id)._etat;

  test("appliquer marque les états", function(){
    const o = origine();
    let p = CB.persoVide();
    p = CB.enregistrer(p, "appareils", Object.assign(clone(o.appareils[0]), { poids: 5 }));
    p = CB.enregistrer(p, "appareils", { id: "perso.n", marque: "P", modele: "N", categorie: "melangeur", ports: [] });
    p.supprimes.appareils.push("a.y");
    const b = CB.appliquer(o, p);
    egal(etat(b, "appareils", "a.x"), "modifie");
    egal(b.appareils.find(a => a.id === "a.x").poids, 5);
    egal(etat(b, "appareils", "a.z"), "fourni");
    egal(etat(b, "appareils", "perso.n"), "perso");
    vrai(!ids(b, "appareils").includes("a.y"), "a.y supprimé");
    egal(etat(b, "connecteurs", "bnc"), "fourni");
  });

  test("appliquer ne modifie pas ses arguments", function(){
    const o = origine();
    let p = CB.enregistrer(CB.persoVide(), "appareils", { id: "perso.n", marque: "P", modele: "N", categorie: "melangeur", ports: [] });
    const o0 = JSON.stringify(o), p0 = JSON.stringify(p);
    const b = CB.appliquer(o, p);
    b.appareils[0].marque = "ZZZ"; b.appareils.find(a => a.id === "perso.n").marque = "ZZZ";
    egal(JSON.stringify(o), o0); egal(JSON.stringify(p), p0);
  });

  test("supprimes inexistant ignoré", function(){
    const p = CB.persoVide();
    p.supprimes.appareils.push("n.existe.pas");
    const b = CB.appliquer(origine(), p);
    egal(b.appareils.length, 3);
  });

  test("fiche perso survit à la disparition de l’originale", function(){
    const o = origine();
    const base = CB.appliquer(o, CB.persoVide());
    let p = CB.enregistrer(CB.persoVide(), "appareils", Object.assign(clone(base.appareils[1]), { poids: 9 }));
    o.appareils = o.appareils.filter(a => a.id !== "a.y");
    const b = CB.appliquer(o, p);
    vrai(ids(b, "appareils").includes("a.y"), "la fiche perso reste");
    egal(etat(b, "appareils", "a.y"), "modifie");
  });

  test("retablir", function(){
    const o = origine();
    let base = CB.appliquer(o, CB.persoVide());
    let p = CB.enregistrer(CB.persoVide(), "appareils", Object.assign(clone(base.appareils[0]), { poids: 5 }));
    p = CB.supprimer(p, base, "appareils", "a.y");
    base = CB.appliquer(o, p);
    vrai(!ids(base, "appareils").includes("a.y"));
    p = CB.retablir(p, "appareils", "a.x");
    p = CB.retablir(p, "appareils", "a.y");
    const b = CB.appliquer(o, p);
    egal(etat(b, "appareils", "a.x"), "fourni");
    egal(b.appareils.find(a => a.id === "a.x").poids, 1);
    vrai(ids(b, "appareils").includes("a.y"), "a.y réapparaît");
    egal(CB.retablir(CB.persoVide(), "appareils", "rien").elements.appareils.length, 0);
  });

  test("enregistrer ne modifie pas ses arguments et n’écrit pas _etat", function(){
    const p = CB.persoVide();
    const el = { id: "perso.n", marque: "P", modele: "N", categorie: "melangeur", ports: [], _etat: "perso" };
    const p0 = JSON.stringify(p), e0 = JSON.stringify(el);
    const r = CB.enregistrer(p, "appareils", el);
    egal(JSON.stringify(p), p0); egal(JSON.stringify(el), e0);
    vrai(!("_etat" in r.elements.appareils[0]), "_etat retiré");
    r.elements.appareils[0].marque = "Q";
    egal(el.marque, "P");
    // ré-enregistrer remplace au lieu d'ajouter, et lève la suppression
    let r2 = CB.enregistrer(r, "appareils", { id: "perso.n", marque: "R", modele: "N", categorie: "melangeur", ports: [] });
    egal(r2.elements.appareils.length, 1);
    r2.supprimes.appareils.push("perso.n");
    r2 = CB.enregistrer(r2, "appareils", { id: "perso.n", marque: "S", modele: "N", categorie: "melangeur", ports: [] });
    egal(r2.supprimes.appareils, []);
  });

  test("dupliquer deux fois", function(){
    const o = origine();
    let p = CB.persoVide();
    let base = CB.appliquer(o, p);
    const c1 = CB.dupliquer(base, "appareils", "a.x");
    egal(c1.id, "a.x-copie");
    egal(c1.modele, "X (copie)");
    vrai(!("_etat" in c1));
    p = CB.enregistrer(p, "appareils", c1);
    base = CB.appliquer(o, p);
    const c2 = CB.dupliquer(base, "appareils", "a.x");
    egal(c2.id, "a.x-copie-2");
    c2.ports[0].nom = "autre";
    egal(base.appareils[0].ports[0].nom, "In 1");
    const k = CB.dupliquer(base, "connecteurs", "bnc");
    egal(k.nom, "BNC (copie)");
    leve(() => CB.dupliquer(base, "appareils", "inconnu"), "element-inconnu");
  });

  test("supprimer référence utilisée", function(){
    const base = CB.appliquer(origine(), CB.persoVide());
    leve(() => CB.supprimer(CB.persoVide(), base, "connecteurs", "bnc"), "reference-utilisee");
    leve(() => CB.supprimer(CB.persoVide(), base, "signaux", "sdi-3g"), "reference-utilisee");
    leve(() => CB.supprimer(CB.persoVide(), base, "categories", "melangeur"), "reference-utilisee");
    egal(CB.utilisePar(base, "connecteurs", "bnc").sort(), ["a.x", "bnc-bnc-1m"]);
    egal(CB.utilisePar(base, "signaux", "sdi-3g").sort(), ["a.x", "bnc-bnc-1m"]);
    egal(CB.utilisePar(base, "categories", "melangeur").sort(), ["a.x", "a.y", "a.z"]);
    egal(CB.utilisePar(base, "connecteurs", "hdmi-a"), []);
    const p = CB.supprimer(CB.persoVide(), base, "connecteurs", "hdmi-a");
    egal(p.supprimes.connecteurs, ["hdmi-a"]);
    // supprimer une fiche perso : simplement retirée
    let p2 = CB.enregistrer(CB.persoVide(), "connecteurs", { id: "xlr", nom: "XLR" });
    const b2 = CB.appliquer(origine(), p2);
    p2 = CB.supprimer(p2, b2, "connecteurs", "xlr");
    egal(p2.elements.connecteurs, []); egal(p2.supprimes.connecteurs, []);
  });

  test("serie", function(){
    const modele = { connecteur: "bnc", signaux: ["sdi-12g"], sens: "in" };
    const s = CB.serie("SDI In", 4, 1, modele);
    egal(s.map(p => p.id), ["sdi-in-1", "sdi-in-2", "sdi-in-3", "sdi-in-4"]);
    egal(s.map(p => p.nom), ["SDI In 1", "SDI In 2", "SDI In 3", "SDI In 4"]);
    for(const p of s){ egal(p.connecteur, "bnc"); egal(p.signaux, ["sdi-12g"]); egal(p.sens, "in"); }
    s[0].signaux.push("x");
    egal(s[1].signaux, ["sdi-12g"]); egal(modele.signaux, ["sdi-12g"]);
    egal(CB.serie("Out", 2, 5, modele).map(p => p.id), ["out-5", "out-6"]);
    egal(CB.serie("Out", 0, 1, modele), []);
  });

  test("valider", function(){
    const base = CB.appliquer(origine(), CB.persoVide());
    const bon = { id: "a.n", marque: "A", modele: "N", categorie: "melangeur", u: 0, poids: 1,
      ports: [{ id: "p1", nom: "P1", connecteur: "bnc", signaux: ["sdi-3g"], sens: "io" }] };
    egal(CB.valider(base, "appareils", bon), []);
    egal(CB.valider(base, "appareils", { id: "a.n", marque: "A", modele: "N", categorie: "melangeur" }), []);
    const v = (mod) => CB.valider(base, "appareils", Object.assign(clone(bon), mod));
    vrai(v({ marque: "" }).includes("champ-requis:marque"));
    vrai(v({ modele: undefined }).includes("champ-requis:modele"));
    vrai(v({ id: "" }).includes("champ-requis:id"));
    vrai(v({ id: "A B" }).includes("id-invalide"));
    vrai(v({ categorie: "zzz" }).includes("categorie-inconnue"));
    const pp = (p) => v({ ports: [Object.assign(clone(bon.ports[0]), p)] });
    vrai(pp({ connecteur: "zzz" }).includes("connecteur-inconnu"));
    vrai(pp({ signaux: ["zzz"] }).includes("signal-inconnu"));
    vrai(pp({ sens: "x" }).includes("sens-invalide"));
    vrai(v({ ports: [bon.ports[0], bon.ports[0]] }).includes("port-double"));
    egal(CB.valider(base, "connecteurs", { id: "xlr", nom: "XLR" }), []);
    vrai(CB.valider(base, "connecteurs", { id: "xlr", nom: "XLR", accepte: ["nope"] }).includes("connecteur-inconnu"));
    vrai(CB.valider(base, "connecteurs", { id: "xlr" }).includes("champ-requis:nom"));
    vrai(CB.valider(base, "cables", { id: "c", nom: "C", connecteurA: "zzz", connecteurB: "bnc", signaux: ["zzz"] }).includes("connecteur-inconnu"));
    vrai(CB.valider(base, "cables", { id: "c", nom: "C", connecteurA: "bnc", connecteurB: "bnc", signaux: ["zzz"] }).includes("signal-inconnu"));
    // jamais d'exception sur entrée mal formée
    vrai(CB.valider(base, "appareils", null).length > 0);
    vrai(CB.valider(base, "appareils", { id: "a.n", marque: "A", modele: "N", categorie: "melangeur", ports: [null, 3] }).length >= 0);
  });

  test("verifierOrigine ne plante pas sur éléments nuls", function(){
    const o = origine();
    o.connecteurs.push(null); o.appareils.push(null); o.appareils[0].ports.push(null); o.signaux.push(null); o.cables.push(null); o.categories.push(null);
    vrai(CB.verifierOrigine(o).length > 0);
  });

  test("stockage", function(){
    const mem = {};
    const st = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } };
    egal(CB.chargerPerso(st), CB.persoVide());
    const p = CB.enregistrer(CB.persoVide(), "connecteurs", { id: "xlr", nom: "XLR" });
    egal(CB.enregistrerPerso(st, p), null);
    egal(CB.chargerPerso(st), p);
    vrai("rbtools.cablage.db.v1" in mem, "clé de stockage");
    mem["rbtools.cablage.db.v1"] = "{pas du json";
    egal(CB.chargerPerso(st), CB.persoVide());
    mem["rbtools.cablage.db.v1"] = '{"version":1,"elements":3}';
    egal(CB.chargerPerso(st), CB.persoVide());
    const plein = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    egal(CB.enregistrerPerso(plein, p), "stockage-plein");
    const casse = { getItem: () => { throw new Error("x"); }, setItem: () => {} };
    egal(CB.chargerPerso(casse), CB.persoVide());
  });

  test("slug", function(){
    egal(CB.slug("ATEM 2 M/E Constellation HD"), "atem-2-m-e-constellation-hd");
    egal(CB.slug("Écran Sécurité"), "ecran-securite");
    egal(CB.slug("  --a__b--  "), "a-b");
    egal(CB.slug("Audio In stéréo"), "audio-in-stereo");
    egal(CB.slug("PoE+"), "poe-plus");
    egal(CB.slug("SFP+ 1"), "sfp-plus-1");
    egal(CB.slug("M4250-10G2XF-PoE++"), "m4250-10g2xf-poe-plus-plus");
  });

  test("stockage illisible : sauvegarde brute puis repli, signalé", function(){
    const CLE = "rbtools.cablage.db.v1", SAUV = CLE + ".illisible";
    const mem = {};
    const st = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
    let r = CB.chargerPersoDetail(st);
    egal([r.etat, r.sauvegarde], ["vide", null]);
    egal(r.perso, CB.persoVide());
    mem[CLE] = "{pas du json";
    r = CB.chargerPersoDetail(st);
    egal(r.etat, "illisible");
    egal(r.perso, CB.persoVide());
    egal(r.sauvegarde, SAUV);
    egal(mem[SAUV], "{pas du json");
    // une sauvegarde existante n'est jamais écrasée : clé suffixée d'un horodatage
    mem[CLE] = '{"version":2,"elements":{},"supprimes":{}}';
    r = CB.chargerPersoDetail(st);
    egal(r.etat, "illisible");
    egal(mem[SAUV], "{pas du json", "première sauvegarde intacte");
    vrai(r.sauvegarde && r.sauvegarde.indexOf(SAUV + ".") === 0 && r.sauvegarde !== SAUV, "clé horodatée : " + r.sauvegarde);
    egal(mem[r.sauvegarde], '{"version":2,"elements":{},"supprimes":{}}');
    // lecture correcte
    const p = CB.enregistrer(CB.persoVide(), "connecteurs", { id: "xlr", nom: "XLR" });
    CB.enregistrerPerso(st, p);
    r = CB.chargerPersoDetail(st);
    egal([r.etat, r.sauvegarde], ["ok", null]);
    egal(r.perso, p);
    // sauvegarde impossible : signalé (sauvegarde null) ; lecture impossible : erreur-lecture
    const plein = { getItem: () => "{x", setItem: () => { throw new Error("quota"); } };
    r = CB.chargerPersoDetail(plein);
    egal([r.etat, r.sauvegarde], ["illisible", null]);
    egal(CB.chargerPersoDetail({ getItem: () => { throw new Error("x"); }, setItem: () => {} }).etat, "erreur-lecture");
    egal(CB.chargerPerso(plein), CB.persoVide(), "chargerPerso garde son contrat");
  });

  test("dupliquer : fiche à vérifier, sans source", function(){
    const o = origine();
    o.appareils[0].source = "https://exemple.test/x"; o.appareils[0].verifie = true;
    const c = CB.dupliquer(CB.appliquer(o, CB.persoVide()), "appareils", "a.x");
    egal(c.verifie, false);
    vrai(!("source" in c), "source retirée");
    const k = CB.dupliquer(CB.appliquer(o, CB.persoVide()), "connecteurs", "bnc");
    vrai(!("verifie" in k), "pas de verifie hors appareils");
  });
})();

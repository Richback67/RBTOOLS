"use strict";
// Export / import de la base perso.
(function(){
  const dev = (id) => ({ id, marque: "M", modele: id, categorie: "c", ports: [] });
  const persoExemple = () => {
    let p = CB.persoVide();
    p = CB.enregistrer(p, "connecteurs", { id: "xlr", nom: "XLR" });
    p = CB.enregistrer(p, "appareils", dev("m.a"));
    p = CB.enregistrer(p, "appareils", Object.assign(dev("m.b"), { _etat: "fourni" }));
    p.supprimes.signaux.push("vieux");
    return p;
  };

  test("export : format, pas de _etat", function(){
    const o = JSON.parse(CB.exporter(persoExemple()));
    egal(o.format, "rbtools.cablage.db");
    egal(o.version, 1);
    vrai(typeof o.date === "string" && !isNaN(Date.parse(o.date)), "date ISO");
    vrai(CB.exporter(persoExemple()).indexOf("_etat") < 0, "pas de _etat");
    egal(o.modifies, { appareils: ["m.b"] });
  });

  test("import : les clés de prototype sont écartées", function(){
    const o = JSON.parse(CB.exporter(persoExemple())), a = JSON.stringify(o).replace('"marque":"M"', '"marque":"M","__proto__":{"pollue":1},"constructor":{"prototype":{"pollue":1}}');
    const r = CB.importer(CB.persoVide(), a);
    egal(({}).pollue, undefined);
    vrai(JSON.stringify(r.perso).indexOf("pollue") < 0, "clés absentes du perso");
    vrai(r.perso.elements.appareils.every(x => !Object.prototype.hasOwnProperty.call(x, "__proto__") && x.constructor === Object));
  });

  test("aller-retour", function(){
    const p = persoExemple();
    const r = CB.importer(CB.persoVide(), CB.exporter(p));
    egal(r.perso.elements, p.elements);
    egal(r.perso.supprimes, p.supprimes);
    egal(r.perso.modifies, p.modifies);
    egal(r.ajoutes, 3);
    egal(r.remplaces, 0);
  });

  test("fusion", function(){
    const texte = CB.exporter(persoExemple());
    let cur = CB.persoVide();
    cur = CB.enregistrer(cur, "appareils", Object.assign(dev("m.a"), { modele: "ancien" }));
    cur = CB.enregistrer(cur, "appareils", dev("autre"));
    cur.supprimes.connecteurs.push("xlr");
    const r = CB.importer(cur, texte);
    egal(r.ajoutes, 2);
    egal(r.remplaces, 1);
    egal(r.perso.elements.appareils.find(o => o.id === "m.a").modele, "m.a");
    vrai(r.perso.elements.appareils.some(o => o.id === "autre"), "garde l'existant");
    egal(r.perso.supprimes.connecteurs, [], "xlr n'est plus supprimé");
    egal(r.perso.supprimes.signaux, ["vieux"]);
    egal(r.perso.modifies, { appareils: ["m.b"] });
  });

  test("import : erreurs", function(){
    const p = CB.persoVide();
    const ok = JSON.parse(CB.exporter(persoExemple()));
    const avec = (f) => { const o = JSON.parse(JSON.stringify(ok)); f(o); return JSON.stringify(o); };
    leve(() => CB.importer(p, "{pas du json"), "json-invalide");
    leve(() => CB.importer(p, "null"), "format-inconnu");
    leve(() => CB.importer(p, JSON.stringify({ format: "autre", version: 1 })), "format-inconnu");
    leve(() => CB.importer(p, avec(o => { o.version = 2; })), "version-future");
    leve(() => CB.importer(p, avec(o => { o.version = "x"; })), "format-inconnu");
    leve(() => CB.importer(p, avec(o => { delete o.elements; })), "contenu-invalide");
    leve(() => CB.importer(p, avec(o => { o.elements.appareils.push({ nom: "sans id" }); })), "contenu-invalide");
    leve(() => CB.importer(p, avec(o => { o.elements.appareils.push({ id: "" }); })), "contenu-invalide");
    leve(() => CB.importer(p, avec(o => { o.elements.appareils.push(null); })), "contenu-invalide");
    leve(() => CB.importer(p, avec(o => { o.elements.bidule = []; })), "contenu-invalide");
    leve(() => CB.importer(p, avec(o => { o.elements.appareils = 3; })), "contenu-invalide");
    leve(() => CB.importer(p, avec(o => { o.supprimes.signaux = [3]; })), "contenu-invalide");
  });

  test("import : perso passé non modifié", function(){
    const p = persoExemple();
    const avant = JSON.stringify(p);
    CB.importer(p, CB.exporter(CB.enregistrer(CB.persoVide(), "connecteurs", { id: "bnc", nom: "BNC" })));
    egal(JSON.stringify(p), avant, "succès");
    for(const t of ["{x", JSON.stringify({ format: "autre" }), JSON.stringify({ format: "rbtools.cablage.db", version: 2 }),
        JSON.stringify({ format: "rbtools.cablage.db", version: 1, elements: { appareils: [{}] }, supprimes: {} })]){
      try{ CB.importer(p, t); }catch(e){}
      egal(JSON.stringify(p), avant, "erreur");
    }
  });

  test("import : formes mal formées refusées", function(){
    const p = CB.persoVide();
    const fichier = (elements) => JSON.stringify({ format: "rbtools.cablage.db", version: 1, elements, supprimes: {} });
    const app = (mod) => fichier({ appareils: [Object.assign(dev("m.x"), mod)] });
    leve(() => CB.importer(p, app({ ports: 3 })), "contenu-invalide");
    leve(() => CB.importer(p, app({ ports: [null] })), "contenu-invalide");
    leve(() => CB.importer(p, app({ ports: [{ id: "p1", nom: "P1", connecteur: "bnc", signaux: "sdi-3g", sens: "in" }] })), "contenu-invalide");
    leve(() => CB.importer(p, app({ ports: [{ id: 4, nom: "P1", connecteur: "bnc", signaux: [], sens: "in" }] })), "contenu-invalide");
    leve(() => CB.importer(p, app({ ports: [{ id: "p1", nom: "P1", connecteur: "bnc", signaux: [3], sens: "in" }] })), "contenu-invalide");
    leve(() => CB.importer(p, app({ marque: 12 })), "contenu-invalide");
    leve(() => CB.importer(p, app({ u: "2" })), "contenu-invalide");
    leve(() => CB.importer(p, fichier({ connecteurs: [{ id: "x", nom: "X", accepte: "y" }] })), "contenu-invalide");
    leve(() => CB.importer(p, fichier({ cables: [{ id: "c", nom: "C", connecteurA: "bnc", connecteurB: "bnc", signaux: {} }] })), "contenu-invalide");
    leve(() => CB.importer(p, fichier({ signaux: [{ id: "s", nom: "S", famille: "sdi", niveau: "3" }] })), "contenu-invalide");
    // une fiche correcte passe
    egal(CB.importer(p, app({ ports: [{ id: "p1", nom: "P1", connecteur: "bnc", signaux: ["sdi-3g"], sens: "in" }] })).ajoutes, 1);
  });

  test("import : les supprimes importés ne masquent pas les fiches purement perso", function(){
    const origine = { connecteurs: [{ id: "bnc", nom: "BNC" }], signaux: [], categories: [], appareils: [{ id: "f.x", marque: "F", modele: "X", categorie: "c", ports: [] }], cables: [] };
    let cur = CB.persoVide();
    cur = CB.enregistrer(cur, "appareils", dev("perso.a"));                              // purement perso
    cur = CB.enregistrer(cur, "appareils", Object.assign(dev("f.x"), { _etat: "fourni" })); // fiche fournie modifiée
    const texte = JSON.stringify({ format: "rbtools.cablage.db", version: 1, elements: {}, supprimes: { appareils: ["perso.a", "f.x", "inconnu.z"], connecteurs: ["bnc"] } });
    const r = CB.importer(cur, texte, origine);
    egal(r.perso.supprimes.appareils, ["f.x", "inconnu.z"], "perso.a reste visible");
    egal(r.perso.supprimes.connecteurs, ["bnc"]);
    egal(r.masques, 2, "f.x et bnc masqués (inconnu.z ne masque rien : non compté)");
    vrai(CB.appliquer(origine, r.perso).appareils.some(a => a.id === "perso.a"), "perso.a toujours là");
    // sans origine : une fiche perso non modifiée est aussi protégée
    egal(CB.importer(cur, texte).perso.supprimes.appareils, ["f.x", "inconnu.z"]);
  });

  test("import : comptes pour l'aperçu (ajoutés, remplacés, masqués)", function(){
    let cur = CB.enregistrer(CB.persoVide(), "connecteurs", { id: "xlr", nom: "XLR" });
    cur.supprimes.signaux.push("vieux");
    const texte = JSON.stringify({ format: "rbtools.cablage.db", version: 1,
      elements: { connecteurs: [{ id: "xlr", nom: "XLR 2" }, { id: "bnc", nom: "BNC" }] }, supprimes: { signaux: ["vieux", "autre"] } });
    const r = CB.importer(cur, texte);
    egal([r.ajoutes, r.remplaces, r.masques], [1, 1, 1]);
  });
})();

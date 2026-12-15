"use strict";
// Import d'un tableau (CSV, .xlsx, .xls) et propositions à la base commune.
(function(){
  const base = () => CB.appliquer(CB_ORIGINE, CB.persoVide()), oct = (b) => Uint8Array.from(atob(b), c => c.charCodeAt(0)), utf8 = (t) => new TextEncoder().encode(t);
  const csv = (t) => CB.tableur.lire(utf8(t)).feuilles[0].lignes, id = (m, n) => CB.slug(m) + "." + CB.slug(n);
  const convertir = (lignes, o) => { const type = (o && o.type) || "appareils"; return CB.tableau.convertir(base(), lignes, Object.assign({ type, idAppareil: id, mode: "garder", categorie: "" }, CB.tableau.reconnaitre(lignes, type), o)); };

  for(const k of ["petit.xlsx", "petit.xls"]) test("tableur : classeur " + k, function(){
    const r = CB.tableur.lire(oct(XL[k]));
    egal([r.genre, r.feuilles.length], ["tableau", 1]);
    const l = r.feuilles[0].lignes;
    egal(l[0], ["Parc matériel 2026"]);
    egal(l[3].slice(0, 4), ["Essai", "Grille Œuvre 8×8", "Matrice", 2]);
    egal([l[6][3], l[6][11]], [0, "bas"], "résultats de formules");
    const c = convertir(l, { categorie: "convertisseur" }), e = c.elements[0];
    egal([c.nouveaux, c.avis.map(a => [a.ligne, a.code])], [3, [[8, "categorie-devinee"]]]);
    egal([e.marque, e.categorie, e.u, e.largeur, e.poids, e.ports.length], ["Essai", "matrice-video", 2, 482, 5.25, 17]);
    egal(e.ports[16], { id: "secteur", nom: "Secteur", connecteur: "iec-c14", signaux: [], sens: "in", cote: "b" });
    egal([c.elements[2].marque, c.elements[2].verifie], ["Générique", false]);
  });
  test("tableur : CSV (séparateurs, guillemets, encodage de Windows)", function(){
    egal(csv('a;b\r\n"x;1";"dit ""oui"""\r\n'), [["a", "b"], ["x;1", 'dit "oui"']]);
    egal(csv("a,b\n1,\"l1\nl2\""), [["a", "b"], ["1", "l1\nl2"]]);
    egal(csv("sep=|\na|b"), [["a", "b"]]);
    egal(csv("a\tb\n1,5\t2"), [["a", "b"], ["1,5", "2"]]);
    egal(CB.tableur.lire(Uint8Array.from([77, 111, 100, 0xE8, 108, 101, 59, 85])).feuilles[0].lignes, [["Modèle", "U"]]);
    egal(CB.tableur.lire(utf8('{"format":1}')).genre, "json");
    egal(CB.tableur.lire(utf8("<table><tr><td>a</td><td>b</td></tr></table>")).feuilles[0].lignes, [["a", "b"]]);
  });
  test("tableur : fichiers vides, abîmés ou étrangers", function(){
    leve(() => CB.tableur.lire(utf8("")), "tableau-vide");
    leve(() => CB.tableur.lire(utf8(" ; ;\n")), "tableau-vide");
    for(const k of ["petit.xlsx", "petit.xls"]) for(const part of [0.1, 0.5, 0.9]){
      const o = oct(XL[k]);
      let code = "";
      try{ CB.tableur.lire(o.subarray(0, Math.floor(o.length * part))); }catch(e){ code = e.message; }
      vrai(["", "fichier-abime", "pas-un-tableau", "tableau-vide"].includes(code), k + " coupé à " + part + " : " + code);
    }
    leve(() => CB.tableur.lire(Uint8Array.from([0xFF, 0xD8, 0, 0, 1, 2, 3])), "pas-un-tableau");
  });
  test("tableau : nombres et unités", function(){
    const n = CB.tableau.nombre;
    egal([n("1 234,5"), n("1.234,5"), n("1,234.5"), n("2U"), n("48,2 cm"), n("850 g"), n(3, "cm"), n("—"), n("")], [1234.5, 1234.5, 1234.5, 2, 482, 0.85, 30, null, null]);
  });
  test("tableau : titres en anglais, marque dans le modèle, hauteur en mm", function(){
    const r = convertir(csv("Manufacturer,Model,Category,Height (mm),Weight (kg)\n,Yamaha Essai X1,Amplifier,88,12\nAcme,Z2,Switch,44.5,3"));
    egal(r.elements.map(e => [e.marque, e.modele, e.categorie, e.u, e.poids]), [["Yamaha", "Essai X1", "amplificateur", 2, 12], ["Acme", "Z2", "switch", 1, 3]]);
  });
  test("tableau : fiche déjà dans la base, gardée ou complétée sans perdre ses ports", function(){
    const a = base().appareils.find(x => x.ports.length > 3), l = csv("Marque;Modèle;Poids\n" + a.marque + ";" + a.modele + ";77");
    egal([convertir(l).gardes, convertir(l).elements.length], [1, 0]);
    const r = convertir(l, { mode: "completer" });
    egal([r.completes, r.elements[0].id, r.elements[0].poids, r.elements[0].ports.length, r.elements[0].categorie], [1, a.id, 77, a.ports.length, a.categorie]);
  });
  test("tableau : sans catégorie ni connecteur connus, avis et refus", function(){
    const r = convertir(csv("Marque;Modèle;Port;Connecteur\nAcme;Z;In 1;Truc"));
    egal(r.elements.length, 0);
    egal(r.avis.map(a => a.code).sort(), ["champ-requis:categorie", "connecteur-inconnu"]);
  });
  test("tableau : racks", function(){
    const r = convertir(csv("Nom;Largeur normalisée;Type;Hauteur (U);Profondeur (cm)\nMon fly;19 pouces;Flight case;14;65\nPetit;10\";Coffret mural;6;30"), { type: "racks" });
    egal(r.elements.map(e => [e.id, e.norme, e.genre, e.u, e.profondeur]), [["mon-fly", "19p", "flight", 14, 650], ["petit", "10p", "mural", 6, 300]]);
  });
  test("tableau : le résultat passe par l'import habituel", function(){
    const r = convertir(csv("Marque;Modèle;Catégorie\nAcme;Z2;Switch"));
    const p = CB.importer(CB.persoVide(), JSON.stringify({ format: "rbtools.cablage.db", version: 1, elements: { appareils: r.elements }, supprimes: {}, modifies: {} }), CB_ORIGINE);
    egal([p.ajoutes, CB.appliquer(CB_ORIGINE, p.perso).appareils.some(a => a.id === "acme.z2")], [1, true]);
  });
  // Codes produits par CB.proposition.coder (compression asynchrone du navigateur) : RBT0 refait ici à la main.
  test("proposition : fiche, références personnelles, e-mail collé en entier", function(){
    let perso = CB.enregistrer(CB.persoVide(), "connecteurs", { id: "special", nom: "Spécial" });
    perso = CB.enregistrer(perso, "appareils", { id: "acme.z", marque: "Acme", modele: "Zé", categorie: "switch", ports: [{ id: "p", nom: "P", connecteur: "special", signaux: [], sens: "io" }, { id: "q", nom: "Q", connecteur: "rj45", signaux: ["eth-1g"], sens: "io" }] });
    const x = CB.proposition.construire(CB.appliquer(CB_ORIGINE, perso), "appareils", "acme.z");
    egal([Object.keys(x.elements).sort(), x.elements.connecteurs.length], [["appareils", "connecteurs"], 1]);
    const b = btoa(String.fromCharCode(...utf8(JSON.stringify(x)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const mail = "Bonjour,\nma fiche :\nRBT0." + b.slice(0, 40) + "\r\n" + b.slice(40) + ".\nMerci. A bientôt.";
    vrai(CB.proposition.contient(mail) && !CB.proposition.contient("rien"));
    const r = CB.importer(CB.persoVide(), CB.proposition.decoder(mail), CB_ORIGINE);
    egal([r.ajoutes, r.perso.elements.appareils[0].modele], [2, "Zé"]);
    leve(() => CB.proposition.decoder("RBT1.abcd."), "proposition-abimee");
    leve(() => CB.proposition.decoder("bonjour"), "proposition-absente");
  });
})();

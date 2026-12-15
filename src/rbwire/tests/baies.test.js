"use strict";
// Baies : modèle (baies.js), mise en page (rendu-baies.js), pages imprimées (impression-baies.js), import.
(function(){
  const B = () => RBW.baies, P = () => RBW.projet, base = CB_ORIGINE;
  const rack = (o) => Object.assign({ id: "r", nom: "Régie", norme: "19p", genre: "flight", u: 10, arriere: true, largeur: 520, hauteur: 520, profondeur: 700, profondeurUtile: 600 }, o || {});
  const copie = (o) => JSON.parse(JSON.stringify(o));
  // projet : une baie b1 de 10U, appareils a1 (2U, 400 mm), a2 (1U, 300 mm), a3 (215 mm de large), a4 (sans mesure)
  function depart(o){
    const p = copie(P().nouveau()), app = (id, x) => Object.assign({ id, nom: id.toUpperCase(), ref: null, x: 0, y: 0, ports: [], zone: null }, x);
    p.appareils = [app("a1", { u: 2, profondeur: 400, poids: 5 }), app("a2", { u: 1, profondeur: 300 }), app("a3", { u: 1, largeur: 215, profondeur: 150 }), app("a4", {})];
    return B().ajouterBaie(p, rack(o), {}).projet;
  }
  const placer = (p, d) => { const r = B().placer(p, base, d); if(r.code) throw new Error(r.code); return r.projet; };

  test("Baies : ajout, noms uniques, projet de départ intact", () => {
    const p = P().nouveau(), avant = JSON.stringify(p), r = B().ajouterBaie(p, rack(), {}), s = B().ajouterBaie(r.projet, rack(), {});
    egal(JSON.stringify(p), avant);
    egal(s.projet.baies.map(b => [b.id, b.nom, b.ref]), [["b1", "Régie", "r"], ["b2", "Régie 2", "r"]]);
    egal(B().ajouterBaie(p, rack({ u: 0 }), {}).code, "baie-invalide");
  });
  test("Baies : connectique des bandeaux (nombre, rangées, interrupteur)", () => {
    let p = placer(depart(), { baie: "b1", accessoire: "patch", u: 10 });
    egal(B().connectique(p, p.montages[0]).parRangee, [16]);
    p = B().modifierMontage(p, base, "m1", { nombre: 25, rangees: 2, connecteur: "bnc" });
    let k = B().connectique(p, p.montages[0]);
    egal([k.parRangee, k.connecteur, k.interrupteur], [[13, 12], "bnc", null]);
    for(const c of [{ nombre: 0 }, { nombre: 2.5 }, { rangees: 9 }, { nombre: 1, rangees: 2 }, { interrupteur: "dessus" }]) egal(B().modifierMontage(p, base, "m1", c).code, "connectique-invalide", JSON.stringify(c));
    egal(B().modifierMontage(p, base, "m1", { nombre: 1 }).montages[0].rangees, 1, "les rangées suivent");
    egal(B().modifierMontage(p, base, "m1", { haut: 2, u: 9 }).montages[0].nombre, 25);
    p = B().modifierMontage(p, base, "m1", { accessoire: "prises" });
    egal([p.montages[0].nombre, p.montages[0].connecteur], [undefined, undefined], "changer de type repart des valeurs par défaut");
    p = B().modifierMontage(p, base, "m1", { nombre: 9, interrupteur: "arriere" });
    const o = P().ouvrir(P().serialiser(p));
    egal([o.projet.montages[0].nombre, o.projet.montages[0].interrupteur], [9, "arriere"], "relu du fichier");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    RBW.renduBaies.dessiner(svg, p, base, {});
    egal([svg.querySelectorAll('[data-vue="face"] .b-prise').length, svg.querySelectorAll('[data-vue="face"] .b-inter').length, svg.querySelectorAll('[data-vue="arriere"] .b-inter').length], [9, 0, 1]);
  });
  test("Baies : un patch du câblage montre ses ports", () => {
    let p = depart();
    p.appareils[1].ports = [1, 2, 3, 4].map(n => ({ id: "q" + n, nom: "P" + n, sens: "passage", signaux: [], connecteur: null, faces: { avant: { connecteur: "rj45" }, arriere: { connecteur: "rj45" } } }));
    p = placer(p, { baie: "b1", appareil: "a2", u: 10 });
    const k = B().connectique(p, p.montages[0]);
    egal([k.genre, k.nombre, k.fixe, k.connecteur], ["patch", 4, true, "rj45"]);
    egal(B().connectique(B().modifierMontage(p, base, "m1", { rangees: 2 }), Object.assign({}, p.montages[0], { rangees: 2 })).parRangee, [2, 2]);
  });
  test("Baies : montage, hauteur de l'appareil, place occupée, hors baie", () => {
    let p = placer(depart(), { baie: "b1", appareil: "a1", u: 9 });
    egal([p.montages[0].haut, p.montages[0].face, p.montages[0].aVerifier], [2, "avant", undefined]);
    egal(B().placer(p, base, { baie: "b1", appareil: "a2", u: 10 }).code, "place-occupee");
    egal(B().placer(p, base, { baie: "b1", appareil: "a1", u: 10 }).code, "hors-baie");
    egal(B().placer(p, base, { baie: "b1", appareil: "a2", u: 11 }).code, "hors-baie");
    p = placer(p, { baie: "b1", appareil: "a2", u: 10, face: "arriere" });
    egal(p.montages.length, 2, "même unité, autre face");
    p = placer(p, { baie: "b1", appareil: "a1", u: 1 });
    egal([p.montages.length, p.montages[0].u], [2, 1], "un appareil déjà monté est déplacé, pas doublé");
  });
  test("Baies : sans montants arrière", () => {
    egal(B().placer(depart({ arriere: false }), base, { baie: "b1", appareil: "a2", u: 1, face: "arriere" }).code, "sans-montants-arriere");
  });
  test("Baies : matériels étroits côte à côte", () => {
    let p = placer(depart(), { baie: "b1", appareil: "a3", u: 4 });
    p = placer(p, { baie: "b1", accessoire: "autre", u: 5 });
    const q = copie(p); q.appareils.push(Object.assign(copie(q.appareils[2]), { id: "a5" }));
    const r = B().placer(q, base, { baie: "b1", appareil: "a5", u: 4 });
    vrai(r.projet, r.code);
    egal(r.projet.montages[2].decalage, 215, "posé contre le voisin");
    q.appareils.push(Object.assign(copie(q.appareils[2]), { id: "a6" }));
    const s = copie(r.projet); s.appareils.push(q.appareils[5]);
    egal(B().placer(s, base, { baie: "b1", appareil: "a6", u: 4 }).code, "place-occupee");
  });
  test("Baies : un matériel se pose sur une étagère, pas sur une autre", () => {
    let p = placer(depart(), { baie: "b1", accessoire: "etagere", u: 3 });
    p = placer(p, { baie: "b1", appareil: "a3", u: 3 });
    egal(p.montages.length, 2);
    egal(B().placer(p, base, { baie: "b1", accessoire: "etagere", u: 3 }).code, "place-occupee");
  });
  test("Baies : première place libre depuis le haut", () => {
    let p = placer(depart(), { baie: "b1", appareil: "a2", u: 10 });
    egal(B().premierePlace(p, base, { baie: "b1", appareil: "a1" }), 8);
    p = B().ajouterBaie(p, rack({ u: 1 }), {}).projet;
    egal(B().premierePlace(p, base, { baie: "b2", appareil: "a1" }), null);
  });
  test("Baies : réduire une baie occupée est refusé, une baie libre accepté", () => {
    const p = placer(depart(), { baie: "b1", appareil: "a2", u: 10 });
    egal(B().modifierBaie(p, base, "b1", { u: 8, hauteur: null }).code, "baie-occupee");
    egal(B().modifierBaie(p, base, "b1", { u: 12, hauteur: null }).baies[0].u, 12);
    egal(B().modifierBaie(p, base, "b1", { largeur: 100 }).code, "rack-largeur");
    egal(B().modifierBaie(placer(depart(), { baie: "b1", appareil: "a2", u: 1, face: "arriere" }), base, "b1", { arriere: false }).code, "baie-occupee");
    egal(B().modifierBaie(p, base, "b1", { groupe: "Plateau" }).baies[0].groupe, "Plateau");
    egal(B().modifierBaie(p, base, "b1", { groupe: "" }).baies[0].groupe, "");
  });
  test("Baies : contrôles (profondeur, avant contre arrière, hauteur inconnue, charge)", () => {
    const codes = (p) => B().controler(p, base, "b1").map(c => c.code);
    let p = placer(depart(), { baie: "b1", appareil: "a1", u: 5 });
    egal(codes(p), []);
    p = placer(p, { baie: "b1", appareil: "a2", u: 5, face: "arriere" });
    egal(B().controler(p, base, "b1").map(c => [c.code, c.valeur]), [["profondeur-croisee", 100]]);
    egal(codes(placer(depart(), { baie: "b1", appareil: "a4", u: 5 })), ["hauteur-a-verifier"]);
    egal(codes(placer(depart({ profondeurUtile: 350 }), { baie: "b1", appareil: "a1", u: 5 })), ["trop-profond"]);
    egal(codes(placer(depart({ chargeMax: 4 }), { baie: "b1", appareil: "a1", u: 5 })), ["trop-lourd"]);
  });
  test("Baies : bilan des unités et du poids", () => {
    let p = placer(depart({ poids: 20 }), { baie: "b1", appareil: "a1", u: 5 });
    p = placer(p, { baie: "b1", appareil: "a2", u: 5, face: "arriere" });
    const s = B().bilan(p, base, "b1");
    egal([s.u, s.libres, s.libresArriere, s.poids, s.poidsInconnus], [10, 8, 9, 25, 1]);
  });
  test("Baies : supprimer un appareil ou une baie retire les montages", () => {
    const p = placer(placer(depart(), { baie: "b1", appareil: "a1", u: 5 }), { baie: "b1", accessoire: "plein", u: 1 });
    egal(P().supprimer(p, ["a1"]).montages.map(m => m.accessoire), ["plein"]);
    const q = B().supprimerBaie(p, "b1");
    egal([q.baies.length, q.montages.length, q.appareils.length], [0, 0, 4]);
    const d = B().dupliquerBaie(p, "b1").projet;
    egal(d.montages.filter(m => m.baie === "b2").map(m => m.accessoire), ["plein"], "copie : accessoires seulement");
  });
  test("Baies : enregistrées et rouvertes ; projet d'avant sans baies ; fichier abîmé réparé", () => {
    const p = placer(depart(), { baie: "b1", appareil: "a1", u: 5 }), r = P().ouvrir(P().serialiser(p));
    egal([r.projet.baies, r.projet.montages], [p.baies, p.montages]);
    const vieux = copie(p); delete vieux.baies; delete vieux.montages; delete vieux.compteurs.baies; delete vieux.compteurs.montages;
    const v = P().ouvrir(JSON.stringify(vieux));
    egal([v.code, v.projet.baies, v.projet.montages], [undefined, [], []]);
    egal(B().ajouterBaie(v.projet, rack(), {}).id, "b1");
    const abime = copie(p); abime.baies[0].u = "dix"; abime.baies[0].norme = "?"; abime.montages.push({ id: "m9", baie: "absente", accessoire: "plein", u: 1, haut: 1 }, null, { id: "m10", baie: "b1", appareil: "a1", u: 1, haut: 1 });
    const a = P().ouvrir(JSON.stringify(abime));
    egal([a.projet.baies[0].u, a.projet.baies[0].norme, a.projet.montages.length], [12, "19p", 1]);
    vrai(a.corrections, "réparations signalées");
  });

  test("Baies : mise en page et visée (face, arrière en miroir, côté)", () => {
    let p = placer(depart(), { baie: "b1", appareil: "a3", u: 4, decalage: 0 });
    const R = RBW.renduBaies, plan = R.disposer(p, {}), b = plan.baies[0], m = p.montages[0], g = B().gabarit(p, base, m);
    egal(b.vues.map(v => [v.vue, v.l]), [["face", 520], ["cote", 700], ["arriere", 520]]);
    const f = R.rectangle(b.cotes, b.vues[0], m, g), a = R.rectangle(b.cotes, b.vues[2], m, g);
    vrai(Math.abs(f.x - b.vues[0].x - (b.vues[2].x + 520 - (a.x + a.l))) < 0.01, "l'arrière est le miroir de la face");
    egal([f.dos, a.dos], [false, true]);
    for(const v of [0, 1, 2]){
      const r = R.rectangle(b.cotes, b.vues[v], m, g), q = R.viser(plan, r.x + r.l / 2, r.y + r.h / 2);
      egal([q.baie, q.vue, q.u], ["b1", b.vues[v].vue, 4]);
    }
    const c = R.rectangle(b.cotes, b.vues[1], m, g), c2 = R.rectangle(b.cotes, b.vues[1], Object.assign({}, m, { face: "arriere" }), g);
    vrai(c.x < c2.x, "vue de côté : avant à gauche");
  });
  test("Baies : pages imprimées (découpage, échelle entière, contenu dans la page)", () => {
    let p = placer(depart(), { baie: "b1", appareil: "a1", u: 5 });
    for(let i = 0; i < 5; i++) p = B().ajouterBaie(p, rack({ u: 20, hauteur: 1000 }), { groupe: i < 3 ? "Plateau" : "Régie" }).projet;
    const IB = RBW.impressionBaies;
    egal(["toutes", "groupe", "baie"].map(m => IB.decoupage(p, m).length), [1, 3, 6]);
    for(const mode of ["toutes", "groupe", "baie"]) for(const format of ["A4", "A3"]) for(const q of IB.pages(p, base, { pages: mode, format, orientation: "paysage" })){
      vrai(Number.isInteger(q.infos.n) && q.infos.n >= 5, "échelle 1:" + q.infos.n);
      vrai(q.infos.dessin.l <= q.infos.l - 20 + .01 && q.infos.dessin.h <= q.infos.h - 65 + .01, mode + " " + format + " : le dessin tient dans la page");
    }
    const un = IB.pages(p, base, { pages: "toutes", vues: ["face"] })[0].svg;
    egal([un.querySelectorAll(".b-baie").length, un.querySelectorAll(".b-vue").length], [6, 6]);
    vrai(un.querySelector(".cartouche").textContent.includes("Plan des baies"));
    egal(p.cartouche.titreDessin, P().nouveau().cartouche.titreDessin, "cartouche du projet inchangé");
  });
  test("Baies : reprises d'un projet externe", () => {
    const r = RBW.importExterne.importer(EXTERNE_SYNTHETIQUE, base), p = r.projet;
    egal(p.baies.map(b => [b.nom, b.groupe, b.u, b.genre, b.profondeur]), [["Rack 1", "Racks plateau", 10, "meuble", 500], ["Rack 2", "Racks plateau", 4, "autre", 600]]);
    egal(p.montages.map(m => [m.accessoire || "appareil", m.u, m.face, m.decalage]), [["etagere", 5, "arriere", 0], ["tiroir", 1, "avant", 0], ["appareil", 9, "avant", 0], ["appareil", 5, "arriere", 61]]);
    egal(r.rapport.perdus.filter(x => x.type === "montage").map(x => x.id), ["ac3", "pl3"]);
    const o = P().ouvrir(P().serialiser(p));
    egal([o.projet.montages.length, o.projet.baies.length], [4, 2]);
  });
})();

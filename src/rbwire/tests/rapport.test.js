"use strict";
// Onglet Rapport (rapport.js) : adresses IP, tableaux, CSV. Données inventées.
(function(){
  const R = () => RBW.rapport, base = CB_ORIGINE;
  const port = (id, o) => Object.assign({ id, nom: id.toUpperCase(), sens: "io", connecteur: "rj45", signaux: ["eth-1g"], cote: "d", masque: false, multiple: true }, o || {});
  const app = (id, o) => Object.assign({ id, ref: null, marque: "Acme", modele: "X1", nom: id, x: 0, y: 0, zone: null, ports: [port("p1"), port("p2")] }, o || {});
  function projet(){
    const p = RBW.projet.nouveau();
    p.cartouche.titreShow = "Essai"; p.cartouche.client = "Client; test";
    p.zones = [{ id: "z1", nom: "Régie", x: 0, y: 0, l: 9, h: 9, parent: null }, { id: "z2", nom: "Baie A", x: 1, y: 1, l: 2, h: 2, parent: "z1" }];
    p.appareils = [app("a1", { zone: "z2", poids: 2.5 }), app("a2", { poids: 1 }), app("a3", { modele: "=Y2" })];
    p.appareils[0].ports[0].reseau = { ip: "10.0.0.20", masque: "255.255.255.0", passerelle: "10.0.0.1" };
    p.appareils[1].ports[0].reseau = { ip: "10.0.0.3/24" };
    p.appareils[2].ports[0].reseau = { ip: "192.168.1.5" };
    const l = (id, cable, de, vers, o) => Object.assign({ id, cable, de: { appareil: de, port: "p1" }, vers: { appareil: vers, port: "p2" }, signal: "eth-1g", cableRef: null, longueur: null, etiquette: "", points: [] }, o || {});
    p.liaisons = [l("l1", "N002", "a1", "a2", { longueur: 5 }), l("l2", "N001", "a2", "a3", { longueur: 5 }), l("l3", "N003", "a3", "a1", { longueur: 5 }), l("l4", "N010", "a1", "a3")];
    return p;
  }
  const table = (p, id, o) => R().tables(p, base, o).find(t => t.id === id), cellules = (t) => t.lignes.map(l => l.cellules);

  test("Rapport : masques et adresses", () => {
    egal(["255.255.255.0", "/16", "8", "255.255.255.255", "0.0.0.0", "255.0.255.0", "33", "abc", ""].map(R().bitsMasque), [24, 16, 8, 32, 0, null, null, null, null]);
    egal([R().ipv4("10.0.0.1"), R().ipv4("10.0.0.256"), R().ipv4("10.0.0"), R().ipv4("255.255.255.255")], [167772161, null, null, 4294967295]);
  });
  test("Rapport : anomalies d'un port réseau", () => {
    const codes = (o) => R().lireReseau(o).codes;
    egal(codes({ ip: "10.0.0.2", masque: "255.255.255.0", passerelle: "10.0.0.1" }), []);
    egal(codes({ ip: "10.0.0.300" }), ["ip-invalide"]);
    egal(codes({ ip: "10.0.0.2", masque: "255.0.255.0" }), ["masque-invalide"]);
    egal(codes({ ip: "10.0.0.2", masque: "/24", passerelle: "10.0.1.1" }), ["passerelle-ailleurs"]);
    egal(codes({ ip: "10.0.0.2", passerelle: "x" }), ["passerelle-invalide"]);
    egal([codes({ ip: "10.0.0.0/24" }), codes({ ip: "10.0.0.255/24" }), codes({ ip: "10.0.0.0/31" })], [["ip-reservee"], ["ip-reservee"], []]);
    egal([codes({ ip: "DHCP" }), codes({ ip: "fe80::1" }), codes({ ip: "fe80::1/64" }).length], [[], [], 1]);
  });
  test("Rapport : adresses triées par réseau, masque déduit, doublons", () => {
    const p = projet();
    egal(cellules(table(p, "reseau")).map(c => c.slice(0, 5)), [["a2", "P1", "10.0.0.3/24", "255.255.255.0", ""], ["a1", "P1", "10.0.0.20", "255.255.255.0", "10.0.0.1"], ["a3", "P1", "192.168.1.5", "", ""]]);
    egal(table(p, "reseau").lignes.map(l => l.groupe), ["Réseau 10.0.0.0/24", "Réseau 10.0.0.0/24", "Réseau inconnu (masque non renseigné)"]);
    egal(cellules(table(p, "reseau"))[1].slice(5), ["a2 · P2, a3 · P2", "Régie / Baie A"]);
    p.appareils[2].ports[0].reseau.ip = "10.0.0.20";
    const pts = cellules(table(p, "points")).filter(c => c[0] === "Erreur");
    egal(pts, [["Erreur", "a1 · P1", "Adresse 10.0.0.20 déjà employée : a3."], ["Erreur", "a3 · P1", "Adresse 10.0.0.20 déjà employée : a1."]]);
  });
  test("Rapport : quantités, équipements, liaisons, câbles", () => {
    const p = projet(), q = table(p, "quantites");
    egal(cellules(q), [[1, "Acme", "=Y2", "", "", "", "a3"], [2, "Acme", "X1", "", "", 3.5, "a1, a2"]]);
    egal(q.note, "Total : 3 appareils, 3,5 kg (poids inconnu pour 1).");
    egal(cellules(table(p, "liaisons")).map(c => c[0]), ["N001", "N002", "N003", "N010"]);
    const k = table(p, "cables");
    egal(k.lignes.map(l => [l.cellules[0], l.cellules[4], l.cellules[5]]), [[1, "", "N010"], [3, 5, "N001 à N003"]]);
    egal(k.note, "Total : 4 câbles, 15 m.");
    egal(R().plages(["S001", "S002", "S004", "X", "S001", null]), "S001, S002, S004, X");
  });
  test("Rapport : baies et emplacement des équipements", () => {
    let p = RBW.baies.ajouterBaie(projet(), { nom: "Rack 1", norme: "19p", genre: "flight", u: 6, arriere: true }, {}).projet;
    p = RBW.baies.placer(p, base, { baie: "b1", appareil: "a1", u: 2 }).projet;
    p = RBW.baies.placer(p, base, { baie: "b1", accessoire: "prises", u: 6 }).projet;
    egal(cellules(table(p, "baies")).map(c => [c[0], c[1], c[3]]), [["U6", "Bandeau de prises", "À l'avant"], ["U2", "a1", "À l'avant"]]);
    egal(cellules(table(p, "equipements")).find(c => c[0] === "a1")[4], "Rack 1, U2");
  });
  test("Rapport : version client sans contrôle, sections masquées", () => {
    const p = projet();
    p.appareils[0].ports[0].reseau.ip = "pas une ip";
    egal(R().tables(p, base, { client: true }).map(t => t.id).includes("points"), false);
    vrai(R().tables(p, base, { client: true }).every(t => t.lignes.every(l => !l.niveau)));
    p.cartouche.impression = { rapport: { masquees: ["liaisons", "inconnue"], format: "A0", orientation: "portrait" } };
    egal(R().reglages(p), { format: "A4", orientation: "portrait", masquees: ["liaisons"], client: false });
  });
  test("Rapport : CSV pour Excel", () => {
    const p = projet(), t = R().csv(p, [table(p, "quantites")]).split("\r\n");
    egal(t[0], "﻿Essai"); egal(t[1], '"Client; test"');
    egal(t[3], "Matériel : quantités");
    egal([t[5], t[6]], ["1;Acme;'=Y2;;;;a3", '2;Acme;X1;;;3,5;"a1, a2"']);
  });
  test("Rapport : CSV, formules neutralisées et nombres intacts", () => {
    const p = projet(), ligne = (c) => R().csv(p, [{ titre: "T", colonnes: [{ nom: "C" }], lignes: [{ cellules: [c] }] }]).split("\r\n")[5];
    egal(["=1+1", "  =1+1", "+33 HYPERLINK", "-A1", "@SUM(1)", "＝1"].map(ligne), ["'=1+1", "'  =1+1", "'+33 HYPERLINK", "'-A1", "'@SUM(1)", "'＝1"]);
    egal(ligne("\t=1"), "'\t=1");
    egal([ligne(-12.5), ligne("-12,5"), ligne("+3"), ligne("-4.2"), ligne("a=b"), ligne("IN 1")], [RBW.LANG === "fr" ? "-12,5" : "-12.5", '"-12,5"', "+3", "-4.2", "a=b", "IN 1"]);
    egal(ligne('=A1;"x"'), '"\'=A1;""x"""');
  });
  test("Rapport : projet vide", () => {
    const p = RBW.projet.nouveau();
    vrai(R().tables(p, base).every(t => !t.lignes.length && t.vide && !t.note));
    egal(R().chiffres(p).map(c => c.valeur), [0, 0, 0, 0]);
  });
})();

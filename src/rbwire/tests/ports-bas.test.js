"use strict";
// Ports placés au bas d'un bloc (cote "b") : rangée centrée, sortie vers le bas, côté repris de la fiche.
(function(){
  const G = () => RBW.geo, port = (n, o) => Object.assign({ id: "q" + n, nom: "P" + n, sens: "out", signaux: [], connecteur: null, cote: "b" }, o || {});
  const app = (id, x, y, ports) => ({ id, nom: id, ref: null, x, y, ports, zone: null });
  const serie = (n) => Array.from({ length: n }, (_, i) => port(i + 1));

  test("Ports du bas : centrés, sur le bord du bas, écartés d'au moins une case", () => {
    for(const n of [1, 2, 3, 4, 5, 6, 7, 11, 16]){
      const b = G().bloc(app("a", 160, 320, serie(n)), []), xs = b.ports.map(p => p.x);
      egal((xs[0] + xs[n - 1]) / 2, 160 + 96, n + " ports : centrés");
      vrai(b.ports.every(p => p.cote === "b" && p.y === 320 + b.h), n + " ports : bord du bas");
      vrai(xs[0] >= 160 && xs[n - 1] <= 160 + 192, n + " ports : dans le bloc");
      if(n <= 11) vrai(n === 1 || xs[1] - xs[0] >= 16, n + " ports : écart");
    }
    const sans = G().bloc(app("a", 0, 0, [port(1, { cote: "g" })]), []), avec = G().bloc(app("a", 0, 0, [port(1, { cote: "g" }), port(2)]), []);
    egal(avec.ports[0], sans.ports[0], "les ports des côtés ne bougent pas");
    vrai(avec.h > sans.h, "le bloc s'agrandit");
  });
  test("Ports du bas : un port de patch garde ses deux faces", () => {
    const b = G().bloc(app("a", 0, 0, [port(1, { faces: { avant: {}, arriere: {} } })]), []);
    egal(b.ports.map(p => p.cote), ["g", "d"]);
  });
  test("Ports du bas : la liaison sort vers le bas et ne traverse pas le bloc", () => {
    const p = RBW.projet.nouveau();
    p.appareils = [app("a", 0, 0, [port(1)]), app("b", 480, 0, [port(1, { sens: "in", cote: "g" })]), app("c", 0, 320, [port(1)])];
    const l = (de, vers) => RBW.trace.liaison(p, { id: "l", de: { appareil: de, port: "q1" }, vers: { appareil: vers, port: "q1" } });
    const ba = RBW.trace.blocsDuProjet(p)[0];
    for(const [de, vers] of [["a", "b"], ["b", "a"], ["a", "c"]]){
      const t = l(de, vers), pts = de === "a" ? t : t.slice().reverse();
      egal([pts[0].x, pts[0].y], [96, ba.h], de + vers);
      vrai(pts[1].x === 96 && pts[1].y >= ba.h + 8, de + vers + " : descend d'abord");
      vrai(t.every((q, i) => !i || q.x === t[i - 1].x || q.y === t[i - 1].y), de + vers + " : angles droits");
      vrai(!t.some(q => q.x > ba.x && q.x < ba.x + ba.l && q.y > ba.y && q.y < ba.y + ba.h), de + vers + " : hors du bloc");
    }
    const m = RBW.trace.liaison(p, { id: "l", de: { appareil: "a", port: "q1" }, vers: { appareil: "b", port: "q1" }, points: [{ x: 300, y: 200 }] });
    vrai(m[1].x === 96 && m[1].y > ba.h && m.some(q => q.x === 300 && q.y === 200), "avec un point de passage");
  });
  test("Ports du bas : côté repris de la fiche, gardé à l'ouverture", () => {
    const base = { appareils: [{ id: "m.x", marque: "M", modele: "X", ports: [{ id: "ac", nom: "AC", sens: "in", connecteur: "iec-c14", signaux: [], cote: "b" }, { id: "in", nom: "In", sens: "in", connecteur: "bnc", signaux: [] }] }] };
    const r = RBW.projet.poserAppareil(RBW.projet.nouveau(), base, "m.x", {});
    egal(r.projet.appareils[0].ports.map(q => q.cote), ["b", "g"]);
    const o = RBW.projet.ouvrir(RBW.projet.serialiser(r.projet));
    egal(o.projet.appareils[0].ports[0].cote, "b");
    egal(RBW.projet.modifierPort(r.projet, r.id, "p2", { cote: "b" }).appareils[0].ports[1].cote, "b");
    egal(RBW.projet.modifierPort(r.projet, r.id, "p2", { cote: "haut" }).code, "valeur-invalide");
  });
})();

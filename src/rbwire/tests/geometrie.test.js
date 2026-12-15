"use strict";
// Tests de la géométrie des blocs RBWire (RBW.geo).
(function(){
  const G = () => window.RBW.geo;
  const pt = (id, sens, extra) => Object.assign({ id, nom: id, sens, cote: sens === "in" ? "g" : "d", masque: false, multiple: false }, extra);
  const app = (ports, x, y) => ({ id: "a1", x: x === undefined ? 100 : x, y: y === undefined ? 200 : y, ports });

  test("geo : constantes", () => {
    egal([G().GRILLE, G().LARGEUR_BLOC, G().ENTETE, G().LIGNE, G().INTERTITRE], [16, 192, 40, 16, 16]);
  });

  test("geo : bloc simple, hauteur et ancrages", () => {
    const b = G().bloc(app([pt("p1", "in"), pt("p2", "in"), pt("p3", "out")]), []);
    // 2 lignes à gauche : 40 + 32 + 8 = 80 (multiple de 16)
    egal([b.x, b.y, b.l, b.h], [100, 200, 192, 80]);
    egal(b.ports.find(p => p.id === "p1"), { id: "p1", cote: "g", x: 100, y: 200 + 40 + 8 });
    egal(b.ports.find(p => p.id === "p2"), { id: "p2", cote: "g", x: 100, y: 200 + 40 + 16 + 8 });
    egal(b.ports.find(p => p.id === "p3"), { id: "p3", cote: "d", x: 292, y: 248 });
  });

  test("geo : hauteur arrondie au multiple de la grille", () => {
    const b = G().bloc(app([pt("p1", "in")]), []);   // 40 + 16 + 8 = 64
    egal(b.h, 64);
    const c = G().bloc(app([pt("p1", "in"), pt("p2", "in"), pt("p3", "in")]), []);   // 40 + 48 + 8 = 96
    egal(c.h, 96);
    const v = G().bloc(app([]), []);   // 48
    egal(v.h, 48);
  });

  test("geo : port masqué non relié absent, relié présent", () => {
    const a = app([pt("p1", "in"), pt("p2", "in", { masque: true })]);
    egal(G().bloc(a, []).ports.map(p => p.id), ["p1"]);
    const l = [{ id: "l1", de: { appareil: "x", port: "q" }, vers: { appareil: "a1", port: "p2" }, points: [] }];
    egal(G().bloc(a, l).ports.map(p => p.id), ["p1", "p2"]);
    // la liaison d'un autre appareil ne démasque rien
    const l2 = [{ id: "l1", de: { appareil: "x", port: "p2" }, vers: { appareil: "y", port: "z" }, points: [] }];
    egal(G().bloc(a, l2).ports.map(p => p.id), ["p1"]);
  });

  test("geo : colonnes gauche et droite indépendantes", () => {
    const b = G().bloc(app([pt("e1", "in"), pt("s1", "out"), pt("s2", "out")]), []);
    egal(b.ports.find(p => p.id === "s1").y, 248);
    egal(b.ports.find(p => p.id === "e1").y, 248);
    egal(b.ports.find(p => p.id === "s2").y, 264);
    egal(b.h, 80);
  });

  test("geo : intertitres de sections, regroupement par colonne", () => {
    const b = G().bloc(app([
      pt("p1", "in", { section: "A" }), pt("p2", "in", { section: "B" }), pt("p3", "in", { section: "A" }), pt("p4", "out", { section: "B" })
    ]), []);
    const g = b.lignes.filter(l => l.cote === "g");
    egal(g.map(l => l.type + ":" + l.texte), ["section:A", "port:p1", "port:p3", "section:B", "port:p2"]);
    const d = b.lignes.filter(l => l.cote === "d");
    egal(d.map(l => l.type + ":" + l.texte), ["section:B", "port:p4"]);
    // A (intertitre 16) puis p1 à 200 + 40 + 16 + 8, p3 à +16, B (intertitre), p2
    egal(b.ports.find(p => p.id === "p1").y, 264);
    egal(b.ports.find(p => p.id === "p3").y, 280);
    egal(b.ports.find(p => p.id === "p2").y, 312);
    egal(b.h, 128);   // 40 + 5 lignes x 16 + 8
  });

  test("geo : port de patch, ancrages avant à droite et arrière à gauche", () => {
    const b = G().bloc(app([pt("p1", "io", { faces: { avant: {}, arriere: {} } })]), []);
    egal(b.ports.length, 2);
    egal(b.ports.find(p => p.face === "avant"), { id: "p1", face: "avant", cote: "d", x: 292, y: 248 });
    egal(b.ports.find(p => p.face === "arriere"), { id: "p1", face: "arriere", cote: "g", x: 100, y: 248 });
    egal(b.lignes.filter(l => l.type === "port").length, 1);
  });

  test("geo : boiteEnglobante d'un projet", () => {
    const p = {
      appareils: [app([pt("p1", "in")], 100, 200)],
      liaisons: [{ id: "l1", de: {}, vers: {}, points: [{ x: 500, y: 40 }] }],
      zones: [{ x: 0, y: 100, l: 50, h: 60 }], textes: [{ x: 80, y: 900 }]
    };
    egal(G().boiteEnglobante(p), { x: 0, y: 40, l: 500, h: 860 });
    egal(G().boiteEnglobante({ appareils: [], liaisons: [], zones: [], textes: [] }), { x: 0, y: 0, l: 0, h: 0 });
  });

  test("geo : port avec IP sur deux lignes (IP à la taille du texte des ports, P7)", () => {
    const b = G().bloc(app([pt("p1", "out", { reseau: { ip: "10.0.0.2" } }), pt("p2", "out"), pt("p3", "out", { reseau: { masque: "255.0.0.0" } })]));
    egal(b.ports.map(q => q.y), [200 + 40 + 8, 200 + 40 + 32 + 8, 200 + 40 + 48 + 8]);
    egal(b.lignes.map(l => l.h), [32, 16, 16]);
    egal(b.h, Math.ceil((40 + 64 + 8) / 16) * 16);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), gp = document.createElementNS("http://www.w3.org/2000/svg", "g");
    svg.append(gp);
    const p = { appareils: [Object.assign(app([pt("p1", "out", { reseau: { ip: "10.0.0.2" } })]), { nom: "A" })], liaisons: [], zones: [], textes: [] };
    RBW.rendu.dessinerStatique(gp, p, CB.appliquer(CB_ORIGINE, CB.persoVide()), {});
    const ip = gp.querySelector(".ip-txt"), nom = gp.querySelector(".port-txt");
    vrai(ip && nom && Number(ip.getAttribute("y")) - Number(nom.getAttribute("y")) >= 14, "IP sous le nom, sans chevauchement");
  });
})();

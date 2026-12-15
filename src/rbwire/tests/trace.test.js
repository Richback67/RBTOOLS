"use strict";
// Tests du tracé à angles droits RBWire (RBW.trace).
(function(){
  const T = () => window.RBW.trace, G = () => window.RBW.geo;

  const droit = (p) => p.every((q, i) => i === 0 || q.x === p[i - 1].x || q.y === p[i - 1].y);
  // Un segment horizontal / vertical traverse-t-il l'intérieur strict du rectangle ?
  function traverse(a, b, r){
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    return x0 < r.x + r.l && x1 > r.x && y0 < r.y + r.h && y1 > r.y
      || (x0 === x1 && x0 > r.x && x0 < r.x + r.l && y0 < r.y + r.h && y1 > r.y)
      || (y0 === y1 && y0 > r.y && y0 < r.y + r.h && x0 < r.x + r.l && x1 > r.x);
  }
  const traverseChemin = (p, r) => p.some((q, i) => i > 0 && traverse(p[i - 1], q, r));
  const nbSegments = (p) => Math.max(0, p.length - 1);

  test("trace : sans obstacle, 3 segments au plus et angles droits", () => {
    const p = T().chemin({ x: 0, y: 0, cote: "d" }, { x: 400, y: 160, cote: "g" }, []);
    vrai(droit(p)); vrai(nbSegments(p) <= 3, "segments : " + nbSegments(p));
    egal(p[0], { x: 0, y: 0 }); egal(p[p.length - 1], { x: 400, y: 160 });
    egal(p[1].y, 0);   // sort horizontalement
  });

  test("trace : amorce de 16 px depuis le port", () => {
    const p = T().chemin({ x: 0, y: 0, cote: "d" }, { x: 400, y: 0, cote: "g" }, []);
    egal(p, [{ x: 0, y: 0 }, { x: 400, y: 0 }]);   // droite : points alignés fusionnés
    const q = T().chemin({ x: 192, y: 8, cote: "d" }, { x: 400, y: 160, cote: "g" }, []);
    vrai(q[1].x >= 192 + 16 && q[1].x <= 192 + 31 && q[1].y === 8, "amorce " + JSON.stringify(q[1]));
  });

  test("trace : contourne un bloc posé entre les deux points", () => {
    const mur = { x: 160, y: -200, l: 128, h: 400 };
    const p = T().chemin({ x: 0, y: 0, cote: "d" }, { x: 448, y: 0, cote: "g" }, [mur]);
    vrai(droit(p)); vrai(!traverseChemin(p, mur), "traverse : " + JSON.stringify(p));
    vrai(nbSegments(p) > 1);
    egal(p[0], { x: 0, y: 0 }); egal(p[p.length - 1], { x: 448, y: 0 });
  });

  test("trace : un coude coûte plus cher qu'un détour de même longueur (pas de zigzag inutile)", () => {
    const p = T().chemin({ x: 0, y: 0, cote: "d" }, { x: 320, y: 320, cote: "g" }, []);
    vrai(nbSegments(p) <= 3);
  });

  test("trace : ports hors grille, segments horizontaux ou verticaux", () => {
    const o = [{ x: 100, y: 3, l: 192, h: 80 }, { x: 420, y: 211, l: 192, h: 96 }];
    const p = T().chemin({ x: 292, y: 43, cote: "d" }, { x: 420, y: 259, cote: "g" }, o);
    vrai(droit(p), JSON.stringify(p));
    egal(p[0], { x: 292, y: 43 }); egal(p[p.length - 1], { x: 420, y: 259 });
    vrai(!traverseChemin(p, o[0]) && !traverseChemin(p, o[1]));
  });

  test("trace : port enfermé, chemin direct et signaler appelé, sans exception", () => {
    const murs = [
      { x: -64, y: -96, l: 224, h: 64 }, { x: -64, y: 32, l: 224, h: 64 }, { x: -64, y: -96, l: 48, h: 192 }, { x: 96, y: -96, l: 64, h: 192 }
    ];
    let appels = 0;
    const p = T().chemin({ x: 0, y: 0, cote: "d" }, { x: 640, y: 160, cote: "g" }, murs, { signaler: () => { appels++; } });
    egal(appels, 1); vrai(droit(p));
    egal(p[0], { x: 0, y: 0 }); egal(p[p.length - 1], { x: 640, y: 160 });
  });

  test("trace : déterministe", () => {
    const o = [{ x: 160, y: -200, l: 128, h: 400 }, { x: 320, y: 50, l: 64, h: 300 }];
    const a = T().chemin({ x: 0, y: 0, cote: "d" }, { x: 512, y: 0, cote: "g" }, o);
    const b = T().chemin({ x: 0, y: 0, cote: "d" }, { x: 512, y: 0, cote: "g" }, o);
    egal(a, b);
  });

  // Projet de deux appareils (A -> B), un bloc C au milieu.
  function projetTest(points){
    const port = (id, sens) => ({ id, nom: id, sens, cote: sens === "in" ? "g" : "d", masque: false, multiple: false });
    return {
      appareils: [
        { id: "a1", x: 0, y: 0, ports: [port("o1", "out")] },
        { id: "a2", x: 640, y: 0, ports: [port("i1", "in")] },
        { id: "a3", x: 304, y: -64, ports: [port("x", "in"), port("y", "in"), port("z", "in"), port("w", "in")] }
      ],
      liaisons: [{ id: "l1", de: { appareil: "a1", port: "o1" }, vers: { appareil: "a2", port: "i1" }, points: points || [] }],
      zones: [], textes: []
    };
  }

  test("trace : liaison évite les blocs du projet", () => {
    const p = projetTest();
    const pts = T().liaison(p, p.liaisons[0]);
    vrai(droit(pts));
    const bC = G().bloc(p.appareils[2], p.liaisons);
    vrai(!traverseChemin(pts, bC), JSON.stringify(pts));
    const bA = G().bloc(p.appareils[0], p.liaisons), bB = G().bloc(p.appareils[1], p.liaisons);
    egal(pts[0], { x: bA.ports[0].x, y: bA.ports[0].y });
    egal(pts[pts.length - 1], { x: bB.ports[0].x, y: bB.ports[0].y });
  });

  test("trace : points manuels suivis dans l'ordre, angles droits", () => {
    const p = projetTest([{ x: 400, y: 300 }, { x: 560, y: 300 }]);
    const pts = T().liaison(p, p.liaisons[0]);
    vrai(droit(pts));
    const i1 = pts.findIndex(q => q.x === 400 && q.y === 300), i2 = pts.findIndex(q => q.x === 560 && q.y === 300);
    vrai(i1 > 0 && i2 > i1, JSON.stringify(pts));
  });

  test("trace : liaison vers appareil ou port supprimé : tableau vide", () => {
    const p = projetTest();
    p.appareils.splice(1, 1);
    egal(T().liaison(p, p.liaisons[0]), []);
    const q = projetTest(); q.appareils[0].ports = [];
    egal(T().liaison(q, q.liaisons[0]), []);
    egal(T().liaison(q, null), []);
  });

  test("trace : bloc voisin à 20 px d'un port, chemin trouvé sans repli, sortie orthogonale", () => {
    const A = { x: 0, y: 0, l: 192, h: 96 }, N = { x: 212, y: -100, l: 192, h: 300 };
    let sig = 0, chev = 0;
    const p = T().chemin({ x: 192, y: 40, cote: "d" }, { x: 800, y: 40, cote: "g" }, [A, N], { signaler: () => { sig++; }, chevauche: () => { chev++; } });
    egal(sig, 0); egal(chev, 1, "chevauche signalé");
    vrai(droit(p)); vrai(p[1].y === p[0].y && p[1].x > p[0].x, "sort à droite : " + JSON.stringify(p));
    vrai(!traverseChemin(p, N) && !traverseChemin(p, A), JSON.stringify(p));
    egal(p[p.length - 1], { x: 800, y: 40 });
  });

  test("trace : voisin à 20 px de l'arrivée aussi", () => {
    const B = { x: 600, y: 0, l: 192, h: 96 }, N = { x: 380, y: -100, l: 200, h: 300 };
    let sig = 0;
    const p = T().chemin({ x: 0, y: 40, cote: "d" }, { x: 600, y: 40, cote: "g" }, [B, N], { signaler: () => { sig++; } });
    egal(sig, 0); vrai(droit(p));
    vrai(!traverseChemin(p, N) && !traverseChemin(p, B), JSON.stringify(p));
  });

  test("trace : cible à gauche de la source, ni l'un ni l'autre bloc n'est traversé", () => {
    const S = { x: 400, y: 0, l: 192, h: 96 }, C = { x: 0, y: 0, l: 192, h: 96 };
    let sig = 0;
    const p = T().chemin({ x: 592, y: 40, cote: "d" }, { x: 0, y: 40, cote: "g" }, [S, C], { signaler: () => { sig++; } });
    egal(sig, 0); vrai(droit(p));
    vrai(!traverseChemin(p, S) && !traverseChemin(p, C), JSON.stringify(p));
    egal(p[0], { x: 592, y: 40 }); egal(p[p.length - 1], { x: 0, y: 40 });
  });

  test("trace : obstacle élargi de 8 px respecté (rectangles élargis évités)", () => {
    const mur = { x: 160, y: -200, l: 128, h: 400 };
    const p = T().chemin({ x: 0, y: 0, cote: "d" }, { x: 448, y: 0, cote: "g" }, [mur]);
    const large = { x: mur.x - 8, y: mur.y - 8, l: mur.l + 16, h: mur.h + 16 };
    vrai(!traverseChemin(p, large), JSON.stringify(p));
  });

  test("trace : entrées nulles ou mal formées sans exception", () => {
    const p = { appareils: [null, { id: "a", x: 0, y: 0, ports: null }, { id: "b", x: 0, y: 0, ports: [null, { id: "q", sens: "in" }] }],
      liaisons: [null, { id: "l1", de: { appareil: "b", port: "q" }, vers: null, points: "x" }, { id: "l2", de: { appareil: "b", port: "q" }, vers: { appareil: "b", port: "q" }, points: [null, { x: 5, y: 5 }] }],
      zones: [null], textes: [null] };
    T().liaisons(p); G().boiteEnglobante(p); G().bloc(null, null); G().bloc({ id: "a", ports: "zzz" }, "zzz");
    egal(T().liaison(p, p.liaisons[1]), []);
    egal(T().liaisons(null), {});
  });

  test("trace : 200 liaisons sur 50 blocs aléatoires en moins de 2 s", () => {
    let graine = 12345;
    const alea = () => { graine = (graine * 1664525 + 1013904223) >>> 0; return graine / 4294967296; };
    const projet = { appareils: [], liaisons: [], zones: [], textes: [] };
    for(let i = 0; i < 50; i++){
      const ports = [];
      const nIn = 1 + Math.floor(alea() * 6), nOut = 1 + Math.floor(alea() * 6);
      for(let k = 0; k < nIn; k++) ports.push({ id: "i" + i + "_" + k, nom: "I" + k, sens: "in", cote: "g", masque: false, multiple: true });
      for(let k = 0; k < nOut; k++) ports.push({ id: "o" + i + "_" + k, nom: "O" + k, sens: "out", cote: "d", masque: false, multiple: true });
      // 10 colonnes x 5 rangées, décalage aléatoire hors grille
      projet.appareils.push({ id: "a" + i, x: (i % 10) * 320 + Math.floor(alea() * 60), y: Math.floor(i / 10) * 320 + Math.floor(alea() * 60), ports });
    }
    for(let n = 0; n < 200; n++){
      const a = Math.floor(alea() * 50); let b = Math.floor(alea() * 50); if(b === a) b = (b + 1) % 50;
      const pa = projet.appareils[a].ports.filter(p => p.sens === "out"), pb = projet.appareils[b].ports.filter(p => p.sens === "in");
      projet.liaisons.push({ id: "l" + n, de: { appareil: "a" + a, port: pa[Math.floor(alea() * pa.length)].id },
        vers: { appareil: "a" + b, port: pb[Math.floor(alea() * pb.length)].id }, points: [] });
    }
    let signales = 0;
    const t0 = performance.now();
    const r = T().liaisons(projet, { signaler: () => { signales++; } });
    const ms = performance.now() - t0;
    egal(Object.keys(r).length, 200);
    vrai(Object.values(r).every(droit), "segments non orthogonaux");
    egal(signales, 0, "aucun repli en L");
    const blocs = T().blocsDuProjet(projet);
    for(const id of Object.keys(r)) for(const b of blocs) vrai(!traverseChemin(r[id], b), "liaison " + id + " traverse " + b.id);
    vrai(ms < 2000, "durée " + Math.round(ms) + " ms");
  });

  test("trace : image de glisser, cible inatteignable sur un grand dessin : recherche plafonnée (repli en L, signaler, temps borné)", () => {
    // 400 blocs sur ~8000 x 6000 px, cible enfermée dans quatre murs : l'A* ne la trouvera jamais
    const blocs = [];
    for(let i = 0; i < 400; i++) blocs.push({ x: (i % 20) * 400, y: Math.floor(i / 20) * 300, l: 192, h: 128 });
    const cx = 4000 + 200, cy = 3000 + 200;
    blocs.push({ x: cx - 96, y: cy - 96, l: 224, h: 64 }, { x: cx - 96, y: cy + 32, l: 224, h: 64 },
      { x: cx - 96, y: cy - 96, l: 48, h: 192 }, { x: cx + 96, y: cy - 96, l: 64, h: 192 });
    const index = T().indexer(blocs.map((b, i) => Object.assign({ id: "b" + i, ports: [] }, b)));
    let appels = 0;
    const t0 = performance.now();
    const p = T().chemin({ x: 10, y: 140, cote: "d" }, { x: cx + 32, y: cy, cote: "g" }, index, { signaler: () => { appels++; }, expansionsMax: T().EXPANSIONS_GLISSER });
    const ms = performance.now() - t0;
    egal(appels, 1); vrai(droit(p));
    let appels2 = 0;
    const t1 = performance.now();
    T().chemin({ x: 10, y: 140, cote: "d" }, { x: cx + 32, y: cy, cote: "g" }, index, { signaler: () => { appels2++; } });
    egal(appels2, 1, "sans plafond (tracé complet) : vraiment inatteignable, repli aussi");
    const sans = performance.now() - t1;
    vrai(ms < 40, "recherche plafonnée : " + Math.round(ms) + " ms (sans plafond : " + Math.round(sans) + " ms)");
  });

  // Projet à l'échelle d'un vrai import : grille de 83 ports, 25 appareils serrés (40-60 px), ports avec IP,
  // ~120 longues liaisons sur ~4 000 x 4 000 px.
  function grandProjet(graine){
    const alea = () => { graine = (graine * 1664525 + 1013904223) >>> 0; return graine / 4294967296; };
    const projet = { appareils: [], liaisons: [], zones: [], textes: [] };
    const mk = (id, nIn, nOut, ip) => { const ports = [];
      for(let k = 0; k < nIn; k++) ports.push(Object.assign({ id: id + "i" + k, nom: "I" + k, sens: "in", cote: "g", masque: false, multiple: true }, ip && k % 3 === 0 ? { reseau: { ip: "10.0.0." + k } } : {}));
      for(let k = 0; k < nOut; k++) ports.push(Object.assign({ id: id + "o" + k, nom: "O" + k, sens: "out", cote: "d", masque: false, multiple: true }, ip && k % 3 === 0 ? { reseau: { ip: "10.0.1." + k } } : {}));
      return ports; };
    projet.appareils.push({ id: "g", x: 1800, y: 200, ports: mk("g", 42, 41, true) });
    let x = 0, y = 0;
    for(let i = 0; i < 25; i++){
      const a = { id: "a" + i, x, y, ports: mk("a" + i, 2 + Math.floor(alea() * 7), 2 + Math.floor(alea() * 7), alea() < 0.4) };
      if(x >= 1700 && x < 2100){ x = 2100; a.x = x; }
      projet.appareils.push(a);
      y += RBW.geo.bloc(a, []).h + 40 + Math.floor(alea() * 20);
      if(y > 3600){ y = 0; x += 192 + 40 + Math.floor(alea() * 20); }
    }
    const ids = projet.appareils.map(a => a.id);
    for(let n = 0; n < 123; n++){
      const a = ids[Math.floor(alea() * ids.length)]; let b = ids[Math.floor(alea() * ids.length)]; if(b === a) b = "g";
      if(a === b) continue;
      const A = projet.appareils.find(q => q.id === a), Bq = projet.appareils.find(q => q.id === b);
      const pa = A.ports.filter(p => p.sens === "out"), pb = Bq.ports.filter(p => p.sens === "in");
      projet.liaisons.push({ id: "l" + n, de: { appareil: a, port: pa[Math.floor(alea() * pa.length)].id }, vers: { appareil: b, port: pb[Math.floor(alea() * pb.length)].id }, points: [] });
    }
    return projet;
  }

  test("trace : longues liaisons légitimes au-delà de 30 000 expansions trouvées par le tracé complet", () => {
    const projet = grandProjet(5 * 7919);
    let plafonnees = 0, completes = 0;
    T().liaisons(projet, { signaler: () => { plafonnees++; }, expansionsMax: T().EXPANSIONS_GLISSER });
    vrai(plafonnees >= 1, "le cas d'essai demande plus de 30 000 expansions (" + plafonnees + " repli(s) plafonnés)");
    const t0 = performance.now();
    const r = T().liaisons(projet, { signaler: () => { completes++; } });
    const ms = performance.now() - t0;
    egal(completes, 0, "tracé complet : aucun repli en L");
    vrai(Object.values(r).every(droit));
    const blocs = T().blocsDuProjet(projet);
    for(const id of Object.keys(r)) for(const b of blocs) vrai(!traverseChemin(r[id], b), "liaison " + id + " traverse " + b.id);
    vrai(ms < 2000, "durée " + Math.round(ms) + " ms");
  });
})();

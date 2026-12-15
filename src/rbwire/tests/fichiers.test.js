"use strict";
// Tests des fichiers RBWire (RBW.fichiers : copie automatique, reprise, nom de fichier) et des fonctions de liaison (RBW.liaisons).
(function(){
  const F = () => window.RBW.fichiers, P = () => window.RBW.projet, L = () => window.RBW.liaisons;
  const B = () => CB.appliquer(CB_ORIGINE, CB.persoVide());

  // Stockage en mémoire, avec une erreur à lever sur setItem si demandé.
  function memoire(erreur){
    const d = {};
    return {
      d,
      getItem: (k) => Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null,
      setItem: (k, v) => { if(erreur) throw erreur; d[k] = String(v); },
      removeItem: (k) => { delete d[k]; }
    };
  }
  function quota(){ const e = new Error("quota"); e.name = "QuotaExceededError"; return e; }
  function petitProjet(){
    let p = P().nouveau();
    const a = P().appareilLibre(p, { nom: "A", x: 0, y: 0 }); p = a.projet;
    p = P().ajouterPort(p, a.id, { nom: "Out", sens: "out", connecteur: "bnc", signaux: ["sdi-3g"] }).projet;
    p = P().ajouterTexte(p, { texte: "note", x: 10, y: 10 }).projet;
    p.textes[0].zone = null;
    p.cartouche.titreShow = "Show";
    return p;
  }

  test("autosauver : QuotaExceededError -> stockage-plein", () => {
    egal(F().autosauver(memoire(quota()), petitProjet()), "stockage-plein");
  });
  test("autosauver : code 22 (ancien navigateur) -> stockage-plein", () => {
    const e = new Error("x"); e.code = 22;
    egal(F().autosauver(memoire(e), petitProjet()), "stockage-plein");
  });
  test("autosauver : stockage absent -> stockage-indisponible", () => {
    egal(F().autosauver(null, petitProjet()), "stockage-indisponible");
    egal(F().autosauver(undefined, petitProjet()), "stockage-indisponible");
  });
  test("autosauver : autre erreur (SecurityError) -> stockage-indisponible", () => {
    const e = new Error("refus"); e.name = "SecurityError";
    egal(F().autosauver(memoire(e), petitProjet()), "stockage-indisponible");
  });
  test("autosauver / reprise : aller-retour sous la clé rbtools.rbwire.encours", () => {
    const s = memoire(), p = petitProjet();
    egal(F().autosauver(s, p, { nom: "x.json", modifie: true }), "ok");
    vrai(typeof s.d["rbtools.rbwire.encours"] === "string", "clé écrite");
    egal(F().reprise(s), p);
    const i = F().infosReprise(s);
    egal(i.nom, "x.json"); egal(i.modifie, true); vrai(!isNaN(Date.parse(i.date)), "date ISO");
  });
  test("reprise : contenu illisible -> null, sans exception et sans effacer la clé", () => {
    for(const v of ["{pas du json", "null", "42", JSON.stringify({ format: "autre" }), JSON.stringify({ format: "rbtools.rbwire.encours", projet: { format: "rbmagic" } })]){
      const s = memoire(); s.d["rbtools.rbwire.encours"] = v;
      egal(F().reprise(s), null, v);
      egal(s.d["rbtools.rbwire.encours"], v, "clé conservée");
    }
  });
  test("reprise : stockage absent ou qui lève -> null", () => {
    egal(F().reprise(null), null);
    egal(F().reprise({ getItem: () => { throw new Error("refus"); } }), null);
    egal(F().reprise(memoire()), null);
  });
  test("nomFichier : titre du cartouche, sinon projet ; caractères interdits retirés", () => {
    const p = P().nouveau();
    egal(F().nomFichier(p), "projet - RBWire.json");
    p.cartouche.titreShow = "Concert : A/B ?";
    egal(F().nomFichier(p), "Concert A B - RBWire.json");
    p.cartouche.titreShow = "   ";
    egal(F().nomFichier(p), "projet - RBWire.json");
    egal(F().nomFichier(null), "projet - RBWire.json");
  });
  test("ouvrir accepte un texte avec champ zone (texte rattaché)", () => {
    const p = petitProjet(); p.textes[0].zone = "z9";
    vrai(P().ouvrir(P().serialiser(p)).projet, "projet ouvert");
  });

  // ---- RBW.liaisons -------------------------------------------------------------------------------
  // Deux appareils libres ; renvoie {p, a, b} avec les ids des ports dans l'ordre des définitions.
  function deux(defA, defB){
    let p = P().nouveau();
    const r = [defA, defB].map((defs, i) => {
      const n = P().appareilLibre(p, { nom: "M" + i, x: i * 400, y: 0 }); p = n.projet;
      const ids = [];
      for(const d of defs){ const q = P().ajouterPort(p, n.id, d); p = q.projet; ids.push(q.id); }
      return { id: n.id, ports: ids };
    });
    return { p, a: r[0], b: r[1] };
  }
  const port = (sens, sig, con, extra) => Object.assign({ nom: sens, sens, connecteur: con || "bnc", signaux: sig }, extra);

  test("orienter : entrée vers sortie retournée ; sortie vers sortie gardée", () => {
    const { p, a, b } = deux([port("in", ["sdi-3g"]), port("out", ["sdi-3g"])], [port("out", ["sdi-3g"])]);
    const ea = { appareil: a.id, port: a.ports[0] }, eb = { appareil: b.id, port: b.ports[0] }, es = { appareil: a.id, port: a.ports[1] };
    egal(L().orienter(p, ea, eb), [eb, ea]);
    egal(L().orienter(p, es, eb), [es, eb]);
  });
  test("12G vers entrée 3G : signal par défaut 3G (ok), signal 12G -> avertissement debit ; numéros S001, S002", () => {
    const base = B();
    const { p, a, b } = deux([port("out", ["sdi-hd", "sdi-3g", "sdi-12g"]), port("out", ["sdi-3g"])], [port("in", ["sdi-hd", "sdi-3g"]), port("in", ["sdi-3g"])]);
    const r = P().relier(p, base, { appareil: a.id, port: a.ports[0] }, { appareil: b.id, port: b.ports[0] });
    const l = r.projet.liaisons[0];
    egal(l.cable, "S001"); egal(l.signal, "sdi-3g");
    egal(RBW.controle.liaison(base, r.projet, l).etat, "ok");
    egal(L().signauxSource(r.projet, l), ["sdi-hd", "sdi-3g", "sdi-12g"]);
    const p2 = P().modifierLiaison(r.projet, l.id, { signal: "sdi-12g" });
    const c = RBW.controle.liaison(base, p2, p2.liaisons[0]);
    egal(c.etat, "avertissement"); egal(c.raisons, ["debit"]);
    const r2 = P().relier(p2, base, { appareil: a.id, port: a.ports[1] }, { appareil: b.id, port: b.ports[1] });
    egal(r2.projet.liaisons[1].cable, "S002");
    egal(P().relier(r2.projet, base, { appareil: a.id, port: a.ports[0] }, { appareil: b.id, port: b.ports[1] }).code, "port-occupe");
  });
  test("Schuko vers IEC C14 : ok, câble IEC C13 / Schuko proposé", () => {
    const base = B();
    const { p, a, b } = deux([port("out", ["alim-230-16a"], "schuko")], [port("in", ["alim-230-10a"], "iec-c14")]);
    const r = P().relier(p, base, { appareil: a.id, port: a.ports[0] }, { appareil: b.id, port: b.ports[0] });
    const l = r.projet.liaisons[0];
    egal(RBW.controle.liaison(base, r.projet, l).etat, "ok");
    const c = L().cables(base, r.projet, l);
    vrai(c.correspondants.some(x => x.id === "iec-c13-schuko-2m"), "câble correspondant");
    vrai(!c.autres.some(x => x.id === "iec-c13-schuko-2m") && c.autres.length > 0, "autres câbles séparés");
  });
  test("preciserDebit : appliqué là où les deux ports portent le signal, en un seul projet", () => {
    const base = B();
    const sdi = ["sdi-hd", "sdi-3g", "sdi-12g"], pr = { precision: "debit-non-precise" };
    const { p, a, b } = deux([port("out", sdi, "bnc", pr), port("out", sdi, "bnc", pr), port("out", ["sdi-hd"], "bnc", pr)],
      [port("in", sdi, "bnc", pr), port("in", ["sdi-hd", "sdi-3g"], "bnc", pr), port("in", ["sdi-hd"], "bnc", pr)]);
    const q = JSON.parse(JSON.stringify(p));
    for(let i = 0; i < 3; i++) q.liaisons.push({ id: "l" + (i + 1), de: { appareil: a.id, port: a.ports[i] }, vers: { appareil: b.id, port: b.ports[i] }, signal: null, cable: "S00" + (i + 1), points: [] });
    egal(L().aPreciser(base, q, a.id).length, 3);
    const poss = L().signauxPossibles(base, q, a.id);
    egal(poss.find(s => s.signal === "sdi-3g").n, 2);
    egal(poss.find(s => s.signal === "sdi-12g").n, 1);
    const r = L().preciserDebit(base, q, a.id, "sdi-3g");
    egal(r.n, 2); egal(r.ignorees, 1);
    egal(r.projet.liaisons.map(l => l.signal), ["sdi-3g", "sdi-3g", null]);
    egal(q.liaisons[0].signal, null, "projet d'origine intact");
    egal(L().aPreciser(base, r.projet, a.id).length, 1);
    egal(L().preciserDebit(base, q, a.id, "inconnu").projet, q);
  });
  test("insererPoint : rang d'après le tracé", () => {
    const route = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }];
    egal(L().insererPoint(route, [], { x: 50, y: 0 }), [{ x: 50, y: 0 }]);
    egal(L().insererPoint(route, [{ x: 100, y: 100 }], { x: 50, y: 0 }), [{ x: 50, y: 0 }, { x: 100, y: 100 }]);
    egal(L().insererPoint(route, [{ x: 100, y: 0 }], { x: 150, y: 100 }), [{ x: 100, y: 0 }, { x: 150, y: 100 }]);
    egal(L().insererPoint(route, [{ x: 1, y: NaN }], { x: 150, y: 100 }), [{ x: 150, y: 100 }]);
  });
  test("insererPoint : même segment, ordre selon la projection", () => {
    const route = [{ x: 0, y: 0 }, { x: 200, y: 0 }];
    egal(L().insererPoint(route, [{ x: 150, y: 0 }], { x: 50, y: 0 }), [{ x: 50, y: 0 }, { x: 150, y: 0 }]);
    egal(L().insererPoint(route, [{ x: 50, y: 0 }], { x: 150, y: 0 }), [{ x: 50, y: 0 }, { x: 150, y: 0 }]);
    egal(L().insererPoint(route, [{ x: 40, y: 0 }, { x: 160, y: 0 }], { x: 100, y: 5 }), [{ x: 40, y: 0 }, { x: 100, y: 5 }, { x: 160, y: 0 }]);
  });
  test("milieu : à mi-longueur du tracé ; vide -> null", () => {
    egal(L().milieu([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]), { x: 100, y: 0, horizontal: true });
    egal(L().milieu([{ x: 0, y: 0 }, { x: 0, y: 40 }]), { x: 0, y: 20, horizontal: false });
    egal(L().milieu([]), null);
    egal(L().milieu(null), null);
  });
})();

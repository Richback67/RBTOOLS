"use strict";
// Tests du contrôle des liaisons RBWire (RBW.controle).
(function(){
  const P = () => window.RBW.projet, C = () => window.RBW.controle;
  const B = () => CB.appliquer(CB_ORIGINE, CB.persoVide());

  // Projet de deux appareils libres ; defs = [[portsA], [portsB]] ; renvoie {p, a, b, ea, eb, liaison}.
  function deux(defA, defB, signal, faces){
    let p = P().nouveau();
    const r = [defA, defB].map((defs, i) => {
      const n = P().appareilLibre(p, { marque: "T", modele: "M" + i, nom: "M" + i });
      p = n.projet; const ids = [];
      for(const d of defs){ const q = P().ajouterPort(p, n.id, d); p = q.projet; ids.push(q.id); }
      return { id: n.id, port: ids[0] };
    });
    const de = { appareil: r[0].id, port: r[0].port }, vers = { appareil: r[1].id, port: r[1].port };
    if(faces){ if(faces[0]) de.face = faces[0]; if(faces[1]) vers.face = faces[1]; }
    p.liaisons.push({ id: "lx", de, vers, signal: signal === undefined ? null : signal, cable: "S001", points: [] });
    return { p, l: p.liaisons[0] };
  }
  const port = (sens, sig, con, extra) => Object.assign({ nom: sens, sens, connecteur: con || "bnc", signaux: sig }, extra);

  test("12G vers entrée 3G avec signal 12G : avertissement debit", () => {
    const { p, l } = deux([port("out", ["sdi-hd", "sdi-3g", "sdi-12g"])], [port("in", ["sdi-hd", "sdi-3g"])], "sdi-12g");
    const r = C().liaison(B(), p, l);
    egal(r.etat, "avertissement"); egal(r.raisons, ["debit"]);
  });

  test("sortie vers sortie : incompatible sens", () => {
    const { p, l } = deux([port("out", ["sdi-3g"])], [port("out", ["sdi-3g"])], "sdi-3g");
    const r = C().liaison(B(), p, l);
    egal(r.etat, "incompatible"); vrai(r.raisons.includes("sens"));
  });

  test("port générique sans signal choisi : a-preciser", () => {
    const g = { precision: "debit-non-precise" };
    const { p, l } = deux([port("out", ["sdi-hd", "sdi-3g", "sdi-12g"], "bnc", g)], [port("in", ["sdi-hd", "sdi-3g", "sdi-12g"])], null);
    egal(C().liaison(B(), p, l).etat, "a-preciser");
  });

  test("port générique avec signal choisi : ok", () => {
    const g = { precision: "debit-non-precise" };
    const { p, l } = deux([port("out", ["sdi-hd", "sdi-3g", "sdi-12g"], "bnc", g)], [port("in", ["sdi-hd", "sdi-3g", "sdi-12g"])], "sdi-3g");
    egal(C().liaison(B(), p, l).etat, "ok");
  });

  test("port non vérifiable : le sens reste jugé (P2 : sortie -> sortie, entrée -> entrée incompatibles)", () => {
    const nv = { nonVerifiable: true };
    const a = deux([port("out", ["sdi-3g"], "bnc", nv)], [port("out", ["sdi-3g"])], "sdi-3g");
    egal(C().liaison(B(), a.p, a.l), { etat: "incompatible", raisons: ["sens"] });
    const b = deux([port("in", ["sdi-3g"])], [port("in", ["sdi-3g"], "bnc", nv)], "sdi-3g");
    egal(C().liaison(B(), b.p, b.l), { etat: "incompatible", raisons: ["sens"] });
    const patch = { nom: "P", sens: "passage", connecteur: null, signaux: ["sdi-3g"], faces: { avant: { connecteur: "bnc" } } };
    const c = deux([port("out", ["sdi-3g"], "bnc", nv)], [patch], "sdi-3g", [null, "avant"]);
    egal(C().liaison(B(), c.p, c.l).etat, "non-verifiable");
    const d = deux([port("io", ["dante"], "rj45", nv)], [port("io", ["dante"], "rj45")], null);
    egal(C().liaison(B(), d.p, d.l).etat, "non-verifiable");
  });

  test("port sans signaux (port ajouté, connecteur changé) : jugé sur le sens et la prise", () => {
    const e = (a, b, sig) => { const { p, l } = deux([a], [b], sig); return C().liaison(B(), p, l); };
    egal(e(port("out", [], "bnc"), port("in", ["sdi-3g"], "bnc")), { etat: "ok", raisons: [] });
    egal(e(port("out", [], "rj45"), port("in", ["dante"], "ethercon"), "dante"), { etat: "ok", raisons: [] });
    egal(e(port("out", [], "bnc"), port("in", [], "rj45")), { etat: "avertissement", raisons: ["adaptateur"] });
    egal(e(port("out", [], "bnc"), port("out", [], "bnc")), { etat: "incompatible", raisons: ["sens"] });
    const sansPrise = port("out", []); sansPrise.connecteur = null;
    egal(e(sansPrise, port("in", ["sdi-3g"], "bnc")).etat, "non-verifiable");
  });

  test("port non vérifiable : non-verifiable, jamais ok", () => {
    const { p, l } = deux([port("out", ["sdi-3g"], "bnc", { nonVerifiable: true })], [port("in", ["sdi-3g"])], "sdi-3g");
    const r = C().liaison(B(), p, l);
    egal(r.etat, "non-verifiable"); egal(r.raisons, []);
    const q = deux([port("out", ["sdi-3g"])], [port("in", ["sdi-3g"], "bnc", { nonVerifiable: true })], "sdi-3g");
    egal(C().liaison(B(), q.p, q.l).etat, "non-verifiable");
  });

  test("patch : chaque face prend son connecteur", () => {
    const patch = { nom: "P", sens: "passage", connecteur: null, signaux: ["sdi-3g"],
      faces: { avant: { connecteur: "hd-bnc" }, arriere: { connecteur: "bnc" } } };
    const arriere = deux([port("out", ["sdi-3g"])], [patch], "sdi-3g", [null, "arriere"]);
    egal(C().liaison(B(), arriere.p, arriere.l).etat, "ok");
    const avant = deux([port("out", ["sdi-3g"])], [patch], "sdi-3g", [null, "avant"]);
    const r = C().liaison(B(), avant.p, avant.l);
    egal(r.etat, "avertissement"); egal(r.raisons, ["adaptateur"]);
    const vu = C().portVu(avant.p.appareils[1], avant.p.appareils[1].ports[0], "avant");
    egal([vu.sens, vu.connecteur, vu.signaux, vu.nom], ["io", "hd-bnc", ["sdi-3g"], "P"]);
    egal(C().portVu(avant.p.appareils[0], avant.p.appareils[0].ports[0], "avant").sens, "out");
  });

  test("aRevoir trie par gravité et ignore les ok", () => {
    const base = B();
    let p = P().nouveau();
    const ajout = (defA, defB, signal, etiq) => {
      const d = deux(defA, defB, signal), l = d.l;
      // fusionne dans p en recopiant les appareils (ids renumérotés par coller)
      const pr = P().coller(p, P().copier(d.p, d.p.appareils.map(a => a.id)), 0, 0);
      p = pr.projet; p.liaisons = p.liaisons.filter(x => x.id.startsWith("x"));
      const n = p.appareils.length;
      const a = p.appareils[n - 2], b = p.appareils[n - 1];
      p.liaisons.push({ id: "x" + etiq, de: { appareil: a.id, port: a.ports[0].id }, vers: { appareil: b.id, port: b.ports[0].id },
        signal, cable: "S0" + etiq, points: [] });
    };
    ajout([port("out", ["sdi-3g"])], [port("in", ["sdi-3g"])], "sdi-3g", "1");                       // ok
    ajout([port("out", ["sdi-3g"], "bnc", { nonVerifiable: true })], [port("in", ["sdi-3g"])], "sdi-3g", "2"); // non-verifiable
    ajout([port("out", ["sdi-3g"])], [port("out", ["sdi-3g"])], "sdi-3g", "3");                       // incompatible
    ajout([port("out", ["sdi-12g"])], [port("in", ["sdi-3g"])], "sdi-12g", "4");                      // avertissement
    ajout([port("out", ["sdi-3g"], "bnc", { precision: "debit-non-precise" })], [port("in", ["sdi-3g"])], null, "5"); // a-preciser
    const liste = C().aRevoir(base, p);
    egal(liste.map(x => x.etat), ["incompatible", "avertissement", "a-preciser", "non-verifiable"]);
    egal(liste.map(x => x.liaison.id), ["x3", "x4", "x5", "x2"]);
  });

  test("extrémité disparue : incompatible extremite, sans exception", () => {
    const { p, l } = deux([port("out", ["sdi-3g"])], [port("in", ["sdi-3g"])], "sdi-3g");
    const orph = JSON.parse(JSON.stringify(p));
    orph.appareils.pop();
    const r = C().liaison(B(), orph, orph.liaisons[0]);
    egal(r.etat, "incompatible"); egal(r.raisons, ["extremite"]);
    const r2 = C().liaison(B(), p, { de: null, vers: undefined });
    egal(r2.raisons, ["extremite"]);
    egal(C().aRevoir(B(), orph).length, 1);
  });

  test("message : « debit » d'alimentation dit que la source est trop faible", () => {
    const R = RBW.TXT.controle.raisons;
    const { p, l } = deux([port("out", ["alim-230-10a"], "schuko")], [port("in", ["alim-230-16a"], "schuko")], null);
    const r = C().liaison(B(), p, l);
    egal(r.raisons, ["debit"]);
    const ctx = C().contexte(B(), p, l);
    egal(ctx, { alim: true, signalChoisi: false });
    egal(C().message(r, ctx), R.debitAlim);
    const v = deux([port("out", ["sdi-12g"])], [port("in", ["sdi-3g"])], "sdi-12g");
    const rv = C().liaison(B(), v.p, v.l);
    egal(C().message(rv, C().contexte(B(), v.p, v.l)), R.debit);
    // alimentation avec signal choisi
    const s = deux([port("out", ["alim-230-10a"], "schuko")], [port("in", ["alim-230-16a"], "schuko")], "alim-230-10a");
    egal(C().contexte(B(), s.p, s.l).alim, true);
  });

  test("message : « signal » sans signal choisi n'évoque pas un signal choisi", () => {
    const R = RBW.TXT.controle.raisons;
    egal(C().message({ etat: "incompatible", raisons: ["signal"] }, { alim: false, signalChoisi: false }), R.signalSansChoix);
    egal(C().message({ etat: "incompatible", raisons: ["signal"] }, { alim: false, signalChoisi: true }), R.signal);
    const { p, l } = deux([port("out", ["sdi-3g"])], [port("in", ["sdi-3g"])], "sdi-12g");
    const r = C().liaison(B(), p, l);
    vrai(r.raisons.includes("signal"));
    egal(C().message(r, C().contexte(B(), p, l)), R.signal);
  });

  test("message : phrases françaises dans l'ordre des raisons", () => {
    const m = C().message({ etat: "avertissement", raisons: ["debit", "adaptateur"] });
    vrai(m.indexOf(RBW.TXT.controle.raisons.debit) < m.indexOf(RBW.TXT.controle.raisons.adaptateur));
    vrai(C().message({ etat: "ok", raisons: [] }).length > 0);
    vrai(C().message({ etat: "incompatible", raisons: ["extremite"] }).length > 0);
    vrai(C().message({ etat: "a-preciser", raisons: [] }).length > 0);
    vrai(C().message(null).length > 0);
  });
})();

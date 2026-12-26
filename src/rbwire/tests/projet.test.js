"use strict";
// Tests du modèle de projet RBWire (RBW.projet).
(function(){
  const P = () => window.RBW.projet;
  const B = () => CB.appliquer(CB_ORIGINE, CB.persoVide());
  const copie = (o) => JSON.parse(JSON.stringify(o));

  // Appareil libre avec des ports {nom, sens, signaux, multiple?} ; renvoie {p, id, ports:[ids]}.
  function libre(p, nom, ports, x, y){
    let r = P().appareilLibre(p, { marque: "T", modele: nom, nom, x: x || 0, y: y || 0 });
    p = r.projet; const id = r.id, ids = [];
    for(const def of ports){
      const q = P().ajouterPort(p, id, def);
      p = q.projet; ids.push(q.id);
    }
    return { p, id, ports: ids };
  }
  const ext = (a, i) => ({ appareil: a.id, port: a.ports[i] });
  const sdi = (sens, extra) => Object.assign({ nom: "SDI " + sens, connecteur: "bnc", signaux: ["sdi-hd", "sdi-3g"], sens }, extra);

  test("poser copie la fiche et ne la partage pas", () => {
    const base = B(); let p = RBW.projet.nouveau();
    const r = RBW.projet.poserAppareil(p, base, "yamaha.ql5", {x:0, y:0});
    const a = r.projet.appareils[0];
    egal(a.ref, "yamaha.ql5"); egal(a.nom, "QL5");
    a.ports[0].nom = "modifié";
    vrai(base.appareils.find(f => f.id === "yamaha.ql5").ports[0].nom !== "modifié");
    egal(p.appareils.length, 0, "l'argument n'est pas modifié");
  });

  test("poser : fiche inconnue refusée avec un code, ports complétés", () => {
    egal(P().poserAppareil(P().nouveau(), B(), "nexiste.pas", {x:0, y:0}).code, "fiche-inconnue");
    const a = P().poserAppareil(P().nouveau(), B(), "yamaha.ql5", {x:5, y:6, nom:"Régie"}).projet.appareils[0];
    egal([a.x, a.y, a.nom, a.id], [5, 6, "Régie", "a1"]);
    const p0 = a.ports[0];
    egal([p0.masque, p0.multiple, typeof p0.id, Array.isArray(p0.signaux)], [false, false, "string", true]);
  });

  test("côté par défaut", () => {
    const base = B();
    const a = P().poserAppareil(P().nouveau(), base, "yamaha.ql5", {x:0, y:0}).projet.appareils[0];
    for(const q of a.ports) egal(q.cote, q.sens === "in" ? "g" : "d", q.nom);
    vrai(a.ports.some(q => q.sens === "in") && a.ports.some(q => q.sens === "out") && a.ports.some(q => q.sens === "io"));
    const l = libre(P().nouveau(), "L", [sdi("in"), sdi("out"), sdi("io")]);
    egal(l.p.appareils[0].ports.map(q => q.cote), ["g", "d", "d"]);
  });

  test("signal par défaut = plus haut niveau commun", () => {
    egal(RBW.projet.signalParDefaut(B(), {signaux:["sdi-hd","sdi-3g","sdi-12g"]}, {signaux:["sdi-hd","sdi-3g"]}), "sdi-3g");
    egal(RBW.projet.signalParDefaut(B(), {signaux:["eth-1g"]}, {signaux:["sdi-3g"]}), null);
    egal(RBW.projet.signalParDefaut(B(), {signaux:["sdi-12g","sdi-hd"]}, {signaux:["sdi-hd","sdi-12g"]}), "sdi-12g");
    // niveau égal (0) : ordre des signaux du port A
    egal(RBW.projet.signalParDefaut(B(), {signaux:["audio-micro","audio-ligne-sym"]}, {signaux:["audio-ligne-sym","audio-micro"]}), "audio-micro");
  });

  test("préfixe de câble par famille", () => {
    const base = B(), pf = (s, port) => P().prefixeCable(base, s, port || {signaux:[]});
    egal([pf("sdi-3g"), pf("hdmi-2-0"), pf("eth-1g"), pf("dante"), pf("audio-ligne-sym"), pf("dmx512"), pf("alim-230-10a"), pf("usb-2")],
      ["S", "H", "N", "N", "A", "L", "P", "U"]);
    egal(pf(null, {signaux:["sdi-hd"]}), "S", "signal null : famille du premier signal du port");
    egal(pf(null, {signaux:[]}), "C");
    egal(pf("midi"), "C", "famille sans préfixe dédié");
    egal(pf("inconnu-total"), "C");
  });

  test("numéros de câble par famille", () => {
    const base = B();
    let a = libre(P().nouveau(), "A", [sdi("out"), sdi("out"), sdi("out")]);
    let b = libre(a.p, "B", [sdi("in"), sdi("in"), sdi("in"), { nom: "Net", connecteur: "rj45", signaux: ["eth-1g"], sens: "io" }, { nom: "Net2", connecteur: "rj45", signaux: ["eth-1g"], sens: "io" }], 300, 0);
    let p = b.p; b = { id: b.id, ports: b.ports };
    const r1 = P().relier(p, base, ext(a, 0), ext(b, 0)); p = r1.projet;
    const r2 = P().relier(p, base, ext(a, 1), ext(b, 1)); p = r2.projet;
    egal(p.liaisons.map(l => l.cable), ["S001", "S002"]);
    egal(p.liaisons[0].signal, "sdi-3g");
    const a2 = libre(p, "N", [{ nom: "E", connecteur: "rj45", signaux: ["eth-1g"], sens: "io" }]);
    const r3 = P().relier(a2.p, base, ext(a2, 0), ext(b, 3));
    egal(r3.projet.liaisons[2].cable, "N001");
    // numéro existant plus grand : on continue après le maximum
    let q = P().modifierLiaison(p, r1.id, { cable: "S010" });
    egal(P().prochainNumero(q, base, "sdi-3g", {signaux:[]}), "S011");
    const r4 = P().relier(q, base, ext(a, 2), ext(b, 2));
    egal(r4.projet.liaisons[2].cable, "S011");
  });

  test("port occupé refusé, première liaison conservée", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out"), sdi("out")]);
    const b = libre(a.p, "B", [sdi("in"), sdi("in", {multiple: true})], 300, 0);
    let p = b.p;
    const r1 = P().relier(p, base, ext(a, 0), ext(b, 0)); p = r1.projet;
    egal(p.liaisons.length, 1);
    const r2 = P().relier(p, base, ext(a, 1), ext(b, 0));
    egal(r2.code, "port-occupe"); vrai(!r2.projet);
    egal(p.liaisons.length, 1); egal(p.liaisons[0].id, r1.id);
    // l'extrémité source déjà reliée est refusée aussi
    egal(P().relier(p, base, ext(a, 0), ext(b, 1)).code, "port-occupe");
    // port multiple : plusieurs liaisons acceptées
    const r3 = P().relier(p, base, ext(a, 1), ext(b, 1));
    vrai(r3.projet); const c = P().appareilLibre(r3.projet, {nom:"C", x:0, y:0});
    const d = P().ajouterPort(c.projet, c.id, sdi("out"));
    const r4 = P().relier(d.projet, base, {appareil: c.id, port: d.id}, ext(b, 1));
    egal(r4.projet.liaisons.length, 3);
  });

  test("relier : port inconnu, même port, face distincte", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("io")]), b = libre(a.p, "B", [sdi("io")], 300, 0);
    egal(P().relier(b.p, base, ext(a, 0), {appareil: b.id, port: "p999"}).code, "port-inconnu");
    egal(P().relier(b.p, base, ext(a, 0), {appareil: "a999", port: "p1"}).code, "port-inconnu");
    egal(P().relier(b.p, base, ext(a, 0), ext(a, 0)).code, "meme-port");
    const f1 = P().relier(b.p, base, Object.assign({face: "avant"}, ext(a, 0)), ext(b, 0));
    egal(f1.projet.liaisons.length, 1);
    egal(P().relier(f1.projet, base, Object.assign({face: "arriere"}, ext(a, 0)), ext(b, 0)).code, "port-occupe", "B reste occupé");
    // même port, faces différentes des deux côtés : libre côté A
    const c = libre(f1.projet, "C", [sdi("io")], 600, 0);
    const f2 = P().relier(c.p, base, Object.assign({face: "arriere"}, ext(a, 0)), ext(c, 0));
    vrai(f2.projet, "autre face de A libre");
  });

  test("supprimer un appareil supprime ses liaisons", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out")]), b = libre(a.p, "B", [sdi("in")], 300, 0);
    const c = libre(b.p, "C", [sdi("in")], 600, 0);
    let p = P().relier(c.p, base, ext(a, 0), ext(b, 0)).projet;
    const avant = copie(p);
    const q = P().supprimerAppareils(p, [b.id]);
    egal(q.liaisons.length, 0); egal(q.appareils.length, 2);
    vrai(q.liaisons.every(l => l.de.appareil !== b.id && l.vers.appareil !== b.id));
    egal(p, avant, "l'argument n'est pas modifié");
    egal(p.liaisons.length, 1);
  });

  test("supprimer un port supprime ses liaisons", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out"), sdi("out")]), b = libre(a.p, "B", [sdi("in"), sdi("in")], 300, 0);
    let p = P().relier(b.p, base, ext(a, 0), ext(b, 0)).projet;
    p = P().relier(p, base, ext(a, 1), ext(b, 1)).projet;
    p = P().supprimerPort(p, a.id, a.ports[0]);
    egal(p.liaisons.length, 1); egal(p.liaisons[0].de.port, a.ports[1]);
    egal(p.appareils[0].ports.length, 1);
    egal(P().supprimerPort(p, "a999", "p1").liaisons.length, 1, "appareil inconnu : sans effet");
  });

  test("modifier appareil, port et liaison", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out")]), b = libre(a.p, "B", [sdi("in")], 300, 0);
    let p = P().relier(b.p, base, ext(a, 0), ext(b, 0)).projet;
    p = P().modifierAppareil(p, a.id, { nom: "Régie", x: 40, id: "zzz", ports: [] });
    egal([p.appareils[0].nom, p.appareils[0].x, p.appareils[0].id, p.appareils[0].ports.length], ["Régie", 40, a.id, 1], "id et ports protégés");
    p = P().modifierPort(p, a.id, a.ports[0], { masque: true, nom: "Sortie 1", id: "zzz" });
    egal([p.appareils[0].ports[0].masque, p.appareils[0].ports[0].nom, p.appareils[0].ports[0].id], [true, "Sortie 1", a.ports[0]]);
    p = P().modifierLiaison(p, p.liaisons[0].id, { signal: "sdi-hd", longueur: 25, etiquette: "PGM", points: [{x:1, y:2}], de: "x" });
    egal([p.liaisons[0].signal, p.liaisons[0].longueur, p.liaisons[0].etiquette, p.liaisons[0].points], ["sdi-hd", 25, "PGM", [{x:1, y:2}]]);
    egal(p.liaisons[0].de.appareil, a.id, "extrémités protégées");
    p = P().supprimerLiaisons(p, [p.liaisons[0].id]);
    egal(p.liaisons.length, 0);
  });

  test("déplacer une zone déplace son contenu, récursivement", () => {
    let p = P().nouveau();
    const z1 = P().ajouterZone(p, { nom: "Scène", x: 0, y: 0, l: 1000, h: 800 }); p = z1.projet;
    const z2 = P().ajouterZone(p, { nom: "Régie", x: 100, y: 100, l: 400, h: 300, parent: z1.id }); p = z2.projet;
    const a1 = P().appareilLibre(p, { nom: "Dans z2", x: 150, y: 150 }); p = a1.projet;
    const a2 = P().appareilLibre(p, { nom: "Dans z1", x: 700, y: 600 }); p = a2.projet;
    const a3 = P().appareilLibre(p, { nom: "Dehors", x: 2000, y: 2000 }); p = a3.projet;
    const t1 = P().ajouterTexte(p, { texte: "Note", x: 120, y: 120 }); p = t1.projet;
    const pt = P().appareilLibre(p, { nom: "B", x: 160, y: 160 }); p = pt.projet;
    const pos = (q) => q.appareils.map(a => [a.x, a.y]);
    const avant = copie(p);
    const q = P().deplacer(p, [z1.id], 10, 20);
    egal(pos(q), [[160, 170], [710, 620], [2000, 2000], [170, 180]]);
    egal([q.zones[0].x, q.zones[0].y, q.zones[1].x, q.zones[1].y], [10, 20, 110, 120]);
    egal([q.textes[0].x, q.textes[0].y], [130, 140]);
    egal(p, avant, "l'argument n'est pas modifié");
    // seule la sous-zone : le reste ne bouge pas
    const r = P().deplacer(p, [z2.id], 5, 5);
    egal(pos(r), [[155, 155], [700, 600], [2000, 2000], [165, 165]]);
    egal([r.zones[0].x, r.zones[1].x], [0, 105]);
    // un appareil sélectionné et sa zone : déplacé une seule fois
    egal(pos(P().deplacer(p, [z1.id, a1.id], 10, 0)).slice(0, 1), [[160, 150]]);
  });

  test("déplacer : les points d'une liaison suivent si ses deux appareils bougent", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out")]), b = libre(a.p, "B", [sdi("in")], 300, 0);
    let r = P().relier(b.p, base, ext(a, 0), ext(b, 0));
    let p = P().modifierLiaison(r.projet, r.id, { points: [{x: 100, y: 0}] });
    egal(P().deplacer(p, [a.id, b.id], 5, 5).liaisons[0].points, [{x: 105, y: 5}]);
    egal(P().deplacer(p, [a.id], 5, 5).liaisons[0].points, [{x: 100, y: 0}]);
  });

  test("copier / coller recrée les liaisons internes avec de nouveaux numéros", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out")]), b = libre(a.p, "B", [sdi("in"), sdi("out")], 300, 0);
    const c = libre(b.p, "C", [sdi("in")], 600, 0);
    let p = P().relier(c.p, base, ext(a, 0), ext(b, 0)).projet;
    p = P().relier(p, base, ext(b, 1), ext(c, 0)).projet;
    egal(p.liaisons.map(l => l.cable), ["S001", "S002"]);
    const presse = P().copier(p, [a.id, b.id]);
    egal(presse.liaisons.length, 1, "seule la liaison interne est copiée");
    const avant = copie(p);
    const r = P().coller(p, presse, 20, 30);
    egal(p, avant, "l'argument n'est pas modifié");
    egal(r.ids.length, 2);
    const q = r.projet;
    egal(q.appareils.length, 5); egal(q.liaisons.length, 3);
    const nl = q.liaisons[2];
    egal(nl.cable, "S003");
    vrai(r.ids.includes(nl.de.appareil) && r.ids.includes(nl.vers.appareil), "nouvelle liaison entre les copies");
    vrai(nl.de.appareil !== a.id && nl.vers.appareil !== b.id);
    const copieA = q.appareils.find(x => x.id === nl.de.appareil);
    egal([copieA.x, copieA.y], [20, 30]);
    egal(new Set(q.appareils.map(x => x.id)).size, 5, "ids uniques");
    // la copie peut être collée deux fois : ports toujours libres
    const r2 = P().coller(q, presse, 40, 60);
    egal(r2.projet.liaisons.map(l => l.cable), ["S001", "S002", "S003", "S004"]);
    egal(r2.projet.appareils.length, 7);
  });

  test("ouvrir refuse ce qui n'est pas un projet RBWire", () => {
    egal(RBW.projet.ouvrir("{pas du json").code, "json-invalide");
    egal(RBW.projet.ouvrir('{"tool":"RBMagic"}').code, "format-inconnu");
    egal(RBW.projet.ouvrir('{"format":"rbtools.rbwire","version":2}').code, "version-future");
    egal(RBW.projet.ouvrir('{"format":"rbtools.rbwire","version":1,"appareils":"x"}').code, "contenu-invalide");
    egal(RBW.projet.ouvrir("null").code, "format-inconnu");
    egal(RBW.projet.ouvrir("[]").code, "format-inconnu");
    egal(RBW.projet.ouvrir("").code, "json-invalide");
    egal(RBW.projet.ouvrir('{"format":"rbtools.rbwire","version":"1"}').code, "contenu-invalide");
    for(const code of ["json-invalide", "format-inconnu", "version-future", "contenu-invalide", "port-occupe", "port-inconnu", "meme-port"])
      vrai(typeof RBW.TXT.codes[code] === "string" && RBW.TXT.codes[code], "texte manquant : " + code);
  });

  test("ouvrir refuse un contenu incohérent", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out")]), b = libre(a.p, "B", [sdi("in")], 300, 0);
    const p = P().relier(b.p, base, ext(a, 0), ext(b, 0)).projet;
    const ouvrirModif = (f) => { const o = copie(p); f(o); return P().ouvrir(JSON.stringify(o)).code; };
    egal(P().ouvrir(P().serialiser(p)).code, undefined);
    egal(ouvrirModif(o => { o.liaisons[0].vers.appareil = "a99"; }), "contenu-invalide", "extrémité vers un appareil absent");
    egal(ouvrirModif(o => { o.liaisons[0].de.port = "p99"; }), "contenu-invalide", "extrémité vers un port absent");
    egal(ouvrirModif(o => { o.appareils[1].id = o.appareils[0].id; }), "contenu-invalide", "ids d'appareils en double");
    egal(ouvrirModif(o => { o.appareils[0].ports.push(o.appareils[0].ports[0]); }), "contenu-invalide", "ids de ports en double");
    egal(ouvrirModif(o => { o.liaisons = {}; }), "contenu-invalide");
    egal(ouvrirModif(o => { o.appareils[0] = null; }), "contenu-invalide");
  });

  test("aller-retour serialiser / ouvrir", () => {
    const base = B();
    let p = P().nouveau();
    p = P().poserAppareil(p, base, "yamaha.ql5", {x: 10, y: 20}).projet;
    const l = libre(p, "Libre", [sdi("in")], 400, 0); p = l.p;
    const src = p.appareils[0].ports.find(q => q.sens === "out");
    p = P().relier(p, base, {appareil: p.appareils[0].id, port: src.id}, ext(l, 0)).projet;
    p = P().ajouterZone(p, { nom: "Scène", x: 0, y: 0, l: 500, h: 300 }).projet;
    p = P().ajouterTexte(p, { texte: "Bonjour", x: 5, y: 6 }).projet;
    p.cartouche.client = "Client é";
    p.import = { pages: [1, 2] };
    const texte = P().serialiser(p);
    const r = P().ouvrir(texte);
    egal(r.code, undefined);
    egal(r.projet, p);
    egal(P().serialiser(r.projet), texte);
    // les compteurs sont conservés : pas de réutilisation d'id
    egal(P().appareilLibre(r.projet, {nom: "N", x: 0, y: 0}).id, P().appareilLibre(p, {nom: "N", x: 0, y: 0}).id);
  });

  test("annuler / rétablir", () => {
    const H = P().historique();
    const nom = (p) => p.cartouche.titreShow;
    const etat = (t) => { const p = P().nouveau(); p.cartouche.titreShow = t; return p; };
    H.faire(etat("un")); H.faire(etat("deux")); H.faire(etat("trois"));
    egal(nom(H.annuler()), "deux"); egal(nom(H.annuler()), "un");
    egal(H.annuler(), null, "rien avant le premier état");
    egal(nom(H.retablir()), "deux");
    H.faire(etat("quatre"));
    egal(H.retablir(), null, "faire après annuler vide la pile rétablir");
    egal(nom(H.annuler()), "deux");
    egal(nom(H.retablir()), "quatre");
    egal(P().historique().annuler(), null);
    egal(P().historique().retablir(), null);
  });

  test("historique limité à 100 instantanés", () => {
    const H = P().historique();
    for(let i = 0; i < 150; i++){ const p = P().nouveau(); p.cartouche.titreShow = String(i); H.faire(p); }
    let n = 0, dernier = null, r;
    while((r = H.annuler()) !== null){ n++; dernier = r.cartouche.titreShow; }
    egal(n, 99); egal(dernier, "50");
  });

  test("le moteur ne modifie jamais ses arguments", () => {
    const base = B();
    const baseAvant = copie(base);
    let p = P().nouveau(); const nu = copie(p);
    P().poserAppareil(p, base, "yamaha.ql5", {x: 0, y: 0});
    egal(p, nu); egal(base, baseAvant);
  });

  test("aucune fonction ne modifie son argument (pureté)", () => {
    const base = B();
    let p = P().poserAppareil(P().nouveau(), base, "yamaha.ql5", {x: 10, y: 10}).projet;
    const l = libre(p, "L", [sdi("in"), sdi("in")], 400, 0); p = l.p;
    const src = p.appareils[0].ports.find(q => q.sens === "out");
    const s = {appareil: p.appareils[0].id, port: src.id};
    p = P().relier(p, base, s, ext(l, 0)).projet;
    p = P().ajouterZone(p, {nom: "Z", x: 0, y: 0, l: 900, h: 500}).projet;
    p = P().ajouterTexte(p, {texte: "T", x: 20, y: 20}).projet;
    p = P().modifierLiaison(p, p.liaisons[0].id, {points: [{x: 1, y: 1}]});
    const presse = P().copier(p, [p.appareils[0].id, l.id]);
    const presseAvant = copie(presse);
    const pur = (nom, f) => { const av = copie(p); f(p); egal(p, av, nom + " modifie son argument"); };
    pur("relier", q => P().relier(q, base, ext(l, 1), s));
    pur("relier ok", q => P().relier(q, base, {appareil: l.id, port: l.ports[1]}, {appareil: p.appareils[0].id, port: p.appareils[0].ports.find(x => x.sens === "in").id}));
    pur("poserAppareil", q => P().poserAppareil(q, base, "yamaha.ql1", {x: 0, y: 0}));
    pur("appareilLibre", q => P().appareilLibre(q, {nom: "N"}));
    pur("modifierAppareil", q => P().modifierAppareil(q, l.id, {nom: "X"}));
    pur("supprimerAppareils", q => P().supprimerAppareils(q, [l.id]));
    pur("ajouterPort", q => P().ajouterPort(q, l.id, sdi("in")));
    pur("modifierPort", q => P().modifierPort(q, l.id, l.ports[0], {nom: "X"}));
    pur("supprimerPort", q => P().supprimerPort(q, l.id, l.ports[0]));
    pur("modifierLiaison", q => P().modifierLiaison(q, q.liaisons[0].id, {cable: "Z9", points: [{x: 5, y: 5}]}));
    pur("supprimerLiaisons", q => P().supprimerLiaisons(q, [q.liaisons[0].id]));
    pur("ajouterZone", q => P().ajouterZone(q, {nom: "Z2"}));
    pur("ajouterTexte", q => P().ajouterTexte(q, {texte: "T2"}));
    pur("deplacer", q => P().deplacer(q, [q.zones[0].id], 5, 5));
    pur("copier", q => P().copier(q, [q.appareils[0].id]));
    pur("coller", q => P().coller(q, presse, 5, 5));
    egal(presse, presseAvant, "coller modifie le presse-papiers");
  });

  test("valeurs undefined et arguments absents : jamais d'exception", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out")]), b = libre(a.p, "B", [sdi("in")], 300, 0);
    let r = P().relier(b.p, base, ext(a, 0), ext(b, 0)), p = r.projet;
    p = P().modifierAppareil(p, a.id, {nom: undefined, marque: undefined});
    vrai(!("nom" in p.appareils[0]) && !("marque" in p.appareils[0]), "champ undefined retiré");
    p = P().modifierPort(p, a.id, a.ports[0], {connecteur: undefined});
    vrai(!("connecteur" in p.appareils[0].ports[0]));
    p = P().modifierLiaison(p, r.id, {longueur: undefined, etiquette: undefined});
    vrai(!("longueur" in p.liaisons[0]));
    egal(P().ajouterZone(p).projet.zones.length, 1);
    egal(P().ajouterTexte(p).projet.textes.length, 1);
    egal(P().modifierAppareil(p, a.id).appareils.length, 2);
    const pre = P().copier(p, [a.id]);
    const c = P().coller(p, pre);
    egal([c.projet.appareils[2].x, c.projet.appareils[2].y], [0, 0], "coller sans dx/dy");
    egal(P().deplacer(p, [a.id]).appareils[0].x, 0);
  });

  test("prochainNumero : formats de numéros existants", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out")]), b = libre(a.p, "B", [sdi("in")], 300, 0);
    const r = P().relier(b.p, base, ext(a, 0), ext(b, 0));
    const num = (cable) => P().prochainNumero(P().modifierLiaison(r.projet, r.id, {cable}), base, "sdi-3g", {signaux: []});
    egal(num("S1"), "S002");
    egal(num("S022"), "S023");
    egal(num("X-07"), "S001", "numéro d'un autre format ignoré");
    egal(num("S"), "S001");
    egal(num("S12x"), "S001");
    egal(num(undefined), "S001");
  });

  test("port multiple côté source : seule l'autre extrémité est contrôlée", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out", {multiple: true})]);
    const b = libre(a.p, "B", [sdi("in"), sdi("in")], 300, 0);
    let p = P().relier(b.p, base, ext(a, 0), ext(b, 0)).projet;
    const r2 = P().relier(p, base, ext(a, 0), ext(b, 1));
    egal(r2.projet.liaisons.length, 2, "A multiple : deuxième liaison acceptée");
    egal(P().relier(r2.projet, base, ext(a, 0), ext(b, 0)).code, "port-occupe", "B non multiple déjà relié");
  });

  test("ouvrir refuse les coordonnées et points invalides", () => {
    const base = B();
    const a = libre(P().nouveau(), "A", [sdi("out")]), b = libre(a.p, "B", [sdi("in")], 300, 0);
    let r = P().relier(b.p, base, ext(a, 0), ext(b, 0));
    let p = P().ajouterZone(r.projet, {nom: "Z", x: 0, y: 0, l: 10, h: 10}).projet;
    p = P().ajouterTexte(p, {texte: "T", x: 1, y: 1}).projet;
    p = P().modifierLiaison(p, r.id, {points: [{x: 1, y: 2}]});
    const code = (f) => { const o = copie(p); f(o); return P().ouvrir(JSON.stringify(o)).code; };
    egal(code(() => {}), undefined);
    egal(code(o => { o.liaisons[0].points = "abc"; }), "contenu-invalide");
    egal(code(o => { o.liaisons[0].points = 5; }), "contenu-invalide");
    egal(code(o => { o.liaisons[0].points = [5]; }), "contenu-invalide");
    egal(code(o => { o.liaisons[0].points = [{x: "1", y: 2}]; }), "contenu-invalide");
    egal(code(o => { o.liaisons[0].points = [{x: 1}]; }), "contenu-invalide");
    egal(code(o => { o.appareils[0].x = "5"; }), "contenu-invalide");
    egal(code(o => { delete o.appareils[1].y; }), "contenu-invalide");
    egal(code(o => { o.zones[0].x = null; }), "contenu-invalide");
    egal(code(o => { o.zones[0].l = "10"; }), "contenu-invalide");
    egal(code(o => { o.textes[0].y = "x"; }), "contenu-invalide");
    // points absents : complétés ; compteurs négatifs : ramenés à 0 puis au plus grand id
    const ok = P().ouvrir(JSON.stringify(Object.assign(copie(p), {compteurs: {appareils: -5, ports: -1, liaisons: -3, zones: -2, textes: -9}})));
    egal(ok.code, undefined);
    egal(ok.projet.compteurs, {appareils: 2, ports: 2, liaisons: 1, zones: 1, textes: 1, baies: 0, montages: 0});
    egal(P().appareilLibre(ok.projet, {nom: "N"}).id, "a3");
    const o2 = copie(p); delete o2.liaisons[0].points;
    egal(P().ouvrir(JSON.stringify(o2)).projet.liaisons[0].points, []);
    // un projet ouvert supporte deplacer / coller sans exception ni NaN
    const q = P().deplacer(ok.projet, [a.id, b.id], 3, 4);
    egal(q.liaisons[0].points, [{x: 4, y: 6}]);
    vrai(P().coller(q, P().copier(q, [a.id, b.id]), 1, 1).projet.appareils.every(x => Number.isFinite(x.x)));
  });

  test("mettre à jour depuis la base : ports de la fiche, liaisons gardées si le port est retrouvé", () => {
    const base = B();
    let p = P().poserAppareil(P().nouveau(), base, "yamaha.ql5", {x: 0, y: 0}).projet;
    const a = p.appareils[0], fiche = base.appareils.find(f => f.id === "yamaha.ql5");
    egal(a.ports[0].refPort, fiche.ports[0].id, "refPort noté à la pose");
    const s = libre(p, "S", [{nom: "X", sens: "io", signaux: [], multiple: true}], 400, 0); p = s.p;
    // port 0 : réglé (côté, masqué, IP) ; port 1 : renommé (refPort gardé) ; port ajouté à la main : supprimé.
    p = P().modifierPort(p, a.id, a.ports[0].id, {cote: "d", masque: true, reseau: {ip: "10.0.0.1"}, nom: "Renommé"});
    let r = P().ajouterPort(p, a.id, {nom: "Ajout", sens: "out"}); p = r.projet; const ajout = r.id;
    p = P().relier(p, base, {appareil: a.id, port: a.ports[0].id}, {appareil: s.id, port: s.ports[0]}).projet;
    p = P().relier(p, base, {appareil: a.id, port: ajout}, {appareil: s.id, port: s.ports[0]}).projet;
    const m = P().majDepuisBase(p, base, a.id);
    egal(m.supprimees.map(l => l.de.port), [ajout], "seule la liaison du port disparu est listée");
    egal(m.projet.liaisons.length, 1);
    const b = m.projet.appareils[0];
    egal(b.ports.length, fiche.ports.length);
    egal(b.ports[0].id, a.ports[0].id, "id gardé");
    egal([b.ports[0].nom, b.ports[0].cote, b.ports[0].masque, b.ports[0].reseau], [fiche.ports[0].nom, "d", true, {ip: "10.0.0.1"}]);
    egal([m.conserves, m.ajoutes], [fiche.ports.length, 0]);
    vrai(!b.ports.some(q => q.id === ajout));
    egal(p.appareils[0].ports.length, fiche.ports.length + 1, "l'argument n'est pas modifié");
  });

  test("mettre à jour depuis la base : rapprochement par nom, codes", () => {
    const base = B();
    let p = P().nouveau();
    let r = P().appareilLibre(p, {nom: "Q"}); p = r.projet;
    egal(P().majDepuisBase(p, base, r.id).code, "sans-reference");
    egal(P().majDepuisBase(p, base, "a99").code, "appareil-inconnu");
    p = P().modifierAppareil(p, r.id, {ref: "nexiste.pas"});
    egal(P().majDepuisBase(p, base, r.id).code, "fiche-inconnue");
    // appareil importé : pas de refPort, rapprochement par nom (casse, accents, ponctuation ignorés)
    const fiche = base.appareils.find(f => f.id === "yamaha.ql5");
    p = P().modifierAppareil(p, r.id, {ref: "yamaha.ql5"});
    const q = P().ajouterPort(p, r.id, {nom: "  " + fiche.ports[1].nom.toUpperCase() + " ", sens: "in"}); p = q.projet;
    const m = P().majDepuisBase(p, base, r.id);
    egal(m.projet.appareils[0].ports[1].id, q.id);
    egal([m.conserves, m.ajoutes], [1, fiche.ports.length - 1]);
    const ids = m.projet.appareils[0].ports.map(x => x.id);
    egal(new Set(ids).size, ids.length, "ids uniques");
  });

  test("supprimer, rattacher, mobiles, modifier zone / texte", () => {
    let p = P().nouveau();
    let r = P().ajouterZone(p, {nom: "Grande", x: 0, y: 0, l: 1000, h: 1000}); p = r.projet; const g = r.id;
    r = P().ajouterZone(p, {nom: "Petite", x: 100, y: 100, l: 300, h: 300}); p = r.projet; const pt = r.id;
    const a = libre(p, "A", [{nom: "o", sens: "out"}], 150, 150); p = a.p;
    const b = libre(p, "B", [{nom: "i", sens: "in"}], 600, 600); p = b.p;
    const c = libre(p, "C", [{nom: "i", sens: "in"}], 2000, 0); p = c.p;
    r = P().ajouterTexte(p, {texte: "T", x: 120, y: 120}); p = r.projet; const t = r.id;
    p = P().rattacher(p);
    egal(p.zones.map(z => z.parent), [null, g]);
    egal(p.appareils.map(x => x.zone), [pt, g, null]);
    egal(P().mobiles(p, [pt]).sort(), [a.id, pt, t].sort());
    egal(P().mobiles(p, [g]).length, 5);
    p = P().modifierZone(p, pt, {nom: "Baie", l: 320, id: "zz"});
    p = P().modifierTexte(p, t, {texte: "Nouveau"});
    egal([p.zones[1].nom, p.zones[1].l, p.zones[1].id, p.textes[0].texte], ["Baie", 320, pt, "Nouveau"]);
    p = P().relier(p, null, ext(a, 0), ext(b, 0)).projet;
    const q = P().supprimer(p, [g, a.id, t]);
    egal([q.zones.length, q.zones[0].parent, q.appareils.map(x => x.id), q.liaisons.length, q.textes.length], [1, null, [b.id, c.id], 0, 0]);
    egal(q.appareils[0].zone, null, "référence à la zone supprimée effacée");
    egal(p.zones.length, 2, "l'argument n'est pas modifié");
  });

  test("copie collée d'une zone : indépendante de l'original", () => {
    let p = P().nouveau();
    let r = P().ajouterZone(p, {nom: "Z", x: 0, y: 0, l: 400, h: 400}); p = r.projet; const z1 = r.id;
    const a = libre(p, "A", [{nom: "o", sens: "out"}], 100, 100); p = a.p;
    r = P().ajouterTexte(p, {texte: "T", x: 120, y: 300}); p = r.projet; const t1 = r.id;
    p = P().rattacher(p);
    const c = P().coller(p, P().copier(p, P().mobiles(p, [z1])), 32, 32);
    p = P().rattacher(c.projet);
    const z2 = c.ids.find(id => id.startsWith("z")), a2 = c.ids.find(id => id.startsWith("a")), t2 = c.ids.find(id => id.startsWith("t"));
    egal([p.appareils.find(x => x.id === a2).zone, p.textes.find(x => x.id === t2).zone], [z2, z2], "la copie reste dans la zone copiée");
    egal([p.appareils.find(x => x.id === a.id).zone, p.textes.find(x => x.id === t1).zone], [z1, z1]);
    egal(P().mobiles(p, [z2]).sort(), [a2, t2, z2].sort(), "déplacer la copie ne prend pas l'original");
    egal(P().mobiles(p, [z1]).sort(), [a.id, t1, z1].sort(), "déplacer l'original ne prend pas la copie");
    const q = P().rattacher(P().deplacer(p, [z2], 64, 0));
    egal([q.appareils.find(x => x.id === a.id).x, q.textes.find(x => x.id === t1).x], [100, 120], "originaux immobiles");
    egal(q.appareils.find(x => x.id === a2).x, 196);
    const q2 = P().rattacher(P().deplacer(p, [z1], 0, 64));
    egal([q2.appareils.find(x => x.id === a2).y, q2.appareils.find(x => x.id === a.id).y], [132, 164], "et dans l'autre sens");
  });

  test("rattacher : à aire égale, numéro d'id (z9 avant z10), sans rattachement préalable par la position", () => {
    let p = P().nouveau();
    for(let i = 0; i < 10; i++) p = P().ajouterZone(p, {nom: "Z" + i, x: i < 8 ? 5000 + i * 1000 : 0, y: 0, l: 300, h: 300}).projet;
    const a = libre(p, "A", [], 10, 10); p = a.p;
    egal(P().rattacher(p).appareils[0].zone, "z9");
    // zone: null (jamais rattaché) : la position décide encore pour deplacer
    egal(P().deplacer(p, ["z10"], 16, 0).appareils[0].x, 26);
  });

  test("modifier* : une valeur qui rendrait le projet impossible à rouvrir est refusée (valeur-invalide)", () => {
    let { p, id, ports } = libre(P().nouveau(), "A", [sdi("out")]);
    const b = libre(p, "B", [sdi("in")], 400, 0); p = b.p;
    p = P().relier(p, B(), { appareil: id, port: ports[0] }, { appareil: b.id, port: b.ports[0] }).projet;
    p = P().ajouterZone(p, { x: 0, y: 0, l: 320, h: 160 }).projet;
    p = P().ajouterTexte(p, { texte: "t", x: 1, y: 2 }).projet;
    const l = p.liaisons[0].id, z = p.zones[0].id, t = p.textes[0].id, avant = JSON.stringify(p);
    for(const pts of [[{ x: 1 }], [{ x: NaN, y: 0 }], "a", null, [null], undefined])
      egal(P().modifierLiaison(p, l, { points: pts }).code, "valeur-invalide", "points " + JSON.stringify(pts));
    for(const k of ["x", "y", "l", "h"]){
      egal(P().modifierZone(p, z, { [k]: undefined }).code, "valeur-invalide", "zone " + k + " supprimé");
      egal(P().modifierZone(p, z, { [k]: "12" }).code, "valeur-invalide");
    }
    egal(P().modifierTexte(p, t, { x: undefined }).code, "valeur-invalide");
    egal(P().modifierAppareil(p, id, { y: NaN }).code, "valeur-invalide");
    egal(P().modifierPort(p, id, ports[0], { signaux: "sdi-3g" }).code, "valeur-invalide");
    egal(P().modifierPort(p, id, ports[0], { sens: "sortie" }).code, "valeur-invalide");
    egal(JSON.stringify(p), avant, "projet intact");
    // valeurs valides : acceptées, et le projet reste ouvrable
    const ok = P().modifierLiaison(P().modifierZone(p, z, { l: 480, nom: "Z" }), l, { points: [{ x: 16, y: 32 }] });
    vrai(!ok.code && ok.zones[0].l === 480 && ok.liaisons[0].points.length === 1);
    vrai(P().ouvrir(P().serialiser(ok)).projet, "toujours ouvrable");
    egal(P().modifierPort(p, id, ports[0], { section: undefined, nom: "N" }).appareils[0].ports[0].nom, "N");
    egal(RBW.TXT.codes["valeur-invalide"].length > 0, true);
  });

  test("ouvrir : champs de port de type inattendu ramenés à une valeur sûre et signalés ; le contrôle ne lève pas", () => {
    let { p, id, ports } = libre(P().nouveau(), "A", [sdi("out")]);
    const b = libre(p, "B", [sdi("in")], 400, 0); p = b.p;
    p = P().relier(p, B(), { appareil: id, port: ports[0] }, { appareil: b.id, port: b.ports[0] }).projet;
    const o = JSON.parse(P().serialiser(p));
    Object.assign(o.appareils[0].ports[0], { signaux: "sdi-3g", nom: 12, sens: "sortie", masque: "oui", reseau: "10.0.0.1" });
    Object.assign(o.appareils[1].ports[0], { connecteur: { x: 1 }, faces: 5 });
    o.appareils[1].nom = { a: 1 };
    o.liaisons[0].cable = 7; o.liaisons[0].longueur = "2 m";
    const r = P().ouvrir(JSON.stringify(o));
    vrai(r.projet, "ouvert");
    const q = r.projet.appareils[0].ports[0], q2 = r.projet.appareils[1].ports[0];
    egal([q.signaux, q.nom, q.sens, q.masque, q.reseau, q.nonVerifiable], [["sdi-3g"], "12", "io", true, undefined, true]);
    egal([q2.connecteur, q2.faces, q2.nonVerifiable, r.projet.appareils[1].nom], [null, undefined, true, ""]);
    egal([r.projet.liaisons[0].cable, r.projet.liaisons[0].longueur], ["7", null]);
    const champs = r.corrections.map(c => c.champ);
    for(const c of ["signaux", "nom", "sens", "masque", "reseau", "connecteur", "faces", "cable", "longueur"]) vrai(champs.includes(c), "signalé : " + c);
    const c = RBW.controle.liaison(B(), r.projet, r.projet.liaisons[0]);
    egal(c.etat, "non-verifiable");
    vrai(RBW.TXT.ui.fichiers.corrige(r.corrections).length > 0);
    // fichier propre : aucune correction
    egal(P().ouvrir(P().serialiser(p)).corrections, undefined);
  });

  test("ouvrir : les clés de prototype d'un fichier sont écartées", () => {
    const t = P().serialiser(P().nouveau()).replace("{", '{"__proto__":{"pollue":1},"constructor":{"prototype":{"pollue":1}},'), r = P().ouvrir(t);
    vrai(!!r.projet, r.code); egal(({}).pollue, undefined); egal(r.projet.pollue, undefined);
    vrai(P().serialiser(r.projet).indexOf("pollue") < 0);
  });

  test("historique : le contenu d'import n'est pas recopié dans chaque instantané", () => {
    let p = P().nouveau();
    p.import = { source: "externe", version: 43, pages: [{ gros: "x".repeat(50000) }] };
    const h = P().historique();
    h.faire(p);
    for(let i = 0; i < 60; i++){ p = P().ajouterTexte(p, { texte: "t" + i, x: i, y: 0 }).projet; h.faire(p); }
    vrai(h.taille() < 2 * 50000 + 60 * 2000, "taille " + h.taille());
    const u = h.annuler();
    egal(u.textes.length, 59); egal(u.import, p.import);
    egal(Object.keys(u), Object.keys(p), "ordre des clés gardé");
    egal(h.retablir().textes.length, 60);
    // projet sans import : inchangé
    const h2 = P().historique(), q = P().nouveau(); h2.faire(q); h2.faire(P().ajouterTexte(q, {}).projet);
    egal(JSON.stringify(h2.annuler()), JSON.stringify(q));
  });
})();

"use strict";
// Tests de l'import externe (RBW.importExterne), sur des données synthétiques.
(function(){
  const IEX = () => window.RBW.importExterne;
  const B = () => CB.appliquer(CB_ORIGINE, CB.persoVide());
  const copie = (o) => JSON.parse(JSON.stringify(o));
  const imp = (src) => IEX().importer(src === undefined ? window.EXTERNE_SYNTHETIQUE : src, B());
  const app = (r, nom) => r.projet.appareils.find(a => a.nom === nom);
  const port = (a, nom) => a.ports.find(q => q.nom === nom);

  test("importer renvoie projet et rapport, comptes cohérents", () => {
    const r = imp();
    vrai(r.projet && r.rapport, JSON.stringify(r.code));
    egal([r.rapport.appareils, r.rapport.liaisons, r.rapport.zones], [6, 4, 3]);
    egal(r.projet.appareils.map(a => a.id), ["a1", "a2", "a3", "a4", "a5", "a6"]);
    egal(r.projet.zones.map(z => z.id), ["z1", "z2", "z3"]);
    egal(r.projet.compteurs.appareils, 6); egal(r.projet.compteurs.liaisons, 4); egal(r.projet.compteurs.zones, 3);
  });

  test("le projet importé passe par serialiser puis ouvrir (aller-retour)", () => {
    for(const src of [window.EXTERNE_SYNTHETIQUE, window.EXTERNE_SYNTHETIQUE_V50]){
      const r = imp(src);
      const o = RBW.projet.ouvrir(RBW.projet.serialiser(r.projet));
      vrai(o.projet, "ouvrir a refusé : " + o.code);
      egal(o.projet.appareils.length, r.projet.appareils.length);
      egal(o.projet.liaisons.length, r.projet.liaisons.length);
    }
  });

  test("les identifiants de ports du fichier externe sont conservés", () => {
    const a = app(imp(), "Grille Régie");
    egal(a.ports.map(q => q.id), ["p1793718562289-0-0", "p1793718562289-0-1", "p1793718562289-1-0", "p1793718562289-1-1"]);
  });

  test("zones : tailles, parent et positions absolues", () => {
    const r = imp(), z = (id) => r.projet.zones.find(x => x.id === id);
    egal([z("z1").nom, z("z1").x, z("z1").y, z("z1").l, z("z1").h, z("z1").parent], ["Régie", 13, 18, 1067, 1067, null]);
    egal([z("z2").x, z("z2").y, z("z2").parent], [147, 107, "z1"]);
    egal([z("z3").l, z("z3").h], [667, 711], "taille lue sur width/height sans style, mise à l'échelle");
    const a = app(r, "Grille Baie");   // enfant de la zone imbriquée : 10+100+10, 10+50+20
    egal([a.x, a.y, a.zone], [160, 142, "z2"]);
    const b = app(r, "Grille Régie");
    egal([b.x, b.y, b.zone], [40, 71, "z1"]);
    egal(app(r, "Tally").zone, null);
  });

  test("échelle : x ×192/144, y ×16/9, consignée dans le rapport", () => {
    const r = imp();
    egal(r.rapport.echelle, { x: 192 / 144, y: 16 / 9 });
    vrai(r.rapport.deduits.some(d => d.champ === "positions" && d.valeur === "mises à l'échelle"));
  });

  test("direction des ports", () => {
    const r = imp(), m = app(r, "Mélangeur");
    egal(port(m, "Micro 1").sens, "in"); egal(port(m, "Main L").sens, "out"); egal(port(m, "Fibre").sens, "io");
    egal([port(m, "Micro 1").cote, port(m, "Main L").cote], ["g", "d"]);
    const p = port(app(r, "Patch SDI"), "1");
    egal(p.sens, "passage");
    egal(p.faces, { avant: { connecteur: "bnc" }, arriere: { connecteur: "bnc" } });
    egal([port(m, "Fibre").multiple, port(m, "Micro 1").multiple], [true, false]);
    egal(port(m, "Micro 1").section, "Entrées");
  });

  test("liaisons : suffixes -front, -rear, -out, -in résolus ; face du patch", () => {
    const r = imp(), L = (id) => r.projet.liaisons.find(l => l.id === id);
    egal(L("l2").vers, { appareil: "a4", port: "p1793718562292-0-0", face: "avant" });
    egal(L("l3").de, { appareil: "a4", port: "p1793718562292-0-0", face: "arriere" });
    egal(L("l3").vers, { appareil: "a1", port: "p1793718562289-0-0" });
    egal([L("l4").de, L("l4").vers], [{ appareil: "a5", port: "p1793718562293-0-0" }, { appareil: "a5", port: "p1793718562293-0-1" }]);
  });

  test("numéro de câble conservé tel quel, signal à préciser, pas de points", () => {
    const r = imp();
    egal(r.projet.liaisons.map(l => l.cable), ["S022", "X-12", "S023", "N001"]);
    for(const l of r.projet.liaisons){ egal(l.signal, null); egal(l.points, []); }
  });

  test("poignée cassée ou extrémité absente : liaison perdue, nœud inconnu perdu", () => {
    const r = imp();
    const perdus = r.rapport.perdus;
    vrai(perdus.some(x => x.type === "liaison" && x.id === "e5" && x.raison === "poignee-introuvable"), JSON.stringify(perdus));
    vrai(perdus.some(x => x.type === "liaison" && x.id === "e6" && x.raison === "extremite-introuvable"));
    vrai(perdus.some(x => x.type === "annotation" && x.id === "note-1"));
    vrai(perdus.some(x => x.type === "champ" && x.id === "printScale"), "champ d'impression non repris consigné");
    egal(r.projet.liaisons.length, 4);
  });

  test("connecteur absent : déduit par le signal et consigné", () => {
    const r = imp(), v = app(r, "Grille Régie");
    egal(port(v, "SDI In 1").connecteur, "bnc");
    vrai(r.rapport.deduits.some(d => d.appareil === "a1" && d.port === "p1793718562289-0-0" && d.champ === "connecteur" && d.valeur === "bnc"));
    egal(port(app(r, "Mélangeur"), "SDI In 1").connecteur, "bnc");
    egal(port(app(r, "Switch cœur"), "Port 2").connecteur, "rj45");
  });

  test("XLR : genre choisi d'après le sens, consigné", () => {
    const r = imp(), m = app(r, "Mélangeur");
    egal([port(m, "Micro 1").connecteur, port(m, "Main L").connecteur], ["xlr3-f", "xlr3-m"]);
    vrai(r.rapport.deduits.some(d => d.appareil === "a3" && d.champ === "connecteur" && d.valeur === "xlr3-m"));
  });

  test("signal sans équivalent (tally) : non vérifiable et consigné", () => {
    const r = imp(), q = port(app(r, "Tally"), "Tally");
    egal([q.nonVerifiable, q.signaux, q.connecteur, q.connecteurES], [true, [], null, "terminal-block"]);
    const n = r.rapport.nonVerifiables.find(x => x.appareil === "a6");
    egal([n.signalType, n.connectorType], ["tally", "terminal-block"]);
  });

  test("signaux de la table et précision de débit", () => {
    const r = imp(), v = app(r, "Grille Régie");
    const q = port(v, "SDI Out 1");
    egal(q.signaux, ["sdi-sd", "sdi-hd", "sdi-3g", "sdi-6g", "sdi-12g"]); egal(q.precision, "debit-non-precise");
    egal(port(app(r, "Mélangeur"), "Fibre").signaux, ["fibre-video-sm", "fibre-video-mm"]);
    egal(port(app(r, "Mélangeur"), "Fibre").connecteur, "fibre-lc");
  });

  test("networkConfig devient reseau", () => {
    const q = port(app(imp(), "Switch cœur"), "Port 1");
    egal(q.reseau, { ip: "10.0.0.2", masque: "255.255.255.0", passerelle: "10.0.0.1" });
    egal(port(app(imp(), "Switch cœur"), "Port 2").reseau, undefined);
  });

  test("reconnaissance : nom exact reconnu, nom approchant jamais", () => {
    const r = imp(), base = B();
    const fiche = base.appareils.find(f => f.marque === "Blackmagic Design" && f.modele === "Videohub 40x40 12G");
    vrai(fiche, "fiche Videohub 40x40 12G absente de la base");
    egal(app(r, "Grille Régie").ref, fiche.id);
    egal(r.rapport.reconnus, [{ appareil: "a1", ref: fiche.id }]);
    egal(app(r, "Grille Baie").ref, null, "Smart Videohub 12G 40x40 n'est pas une fiche de la base");
    egal(app(r, "Grille Baie").ports.length, 1, "les ports du fichier externe sont gardés");
    egal(app(r, "Mélangeur").ref, null);
    egal(IEX().importer(window.EXTERNE_SYNTHETIQUE, null).rapport.reconnus, [], "sans base : rien n'est reconnu");
  });

  test("infos, marque et modèle", () => {
    const a = app(imp(), "Grille Régie");
    egal([a.marque, a.modele], ["Blackmagic Design", "Videohub 40x40 12G"]);
    egal(a.infos, { nomCourt: "VH40", puissanceW: 90, tension: "100-240V", poidsKg: 4.5, hauteurMm: 44, largeurMm: 483, profondeurMm: 250, categorieES: "Vidéo", typeES: "router" });
    egal(app(imp(), "Mélangeur").infos, { categorieES: "Divers", typeES: "generic" });
    egal(app(imp(), "Switch cœur").infos.poeW, 12);
  });

  test("cartouche et impression", () => {
    const c = imp().projet.cartouche;
    egal([c.titreShow, c.lieu, c.auteur, c.technicien, c.date, c.titreDessin, c.client, c.revision],
      ["Soirée test", "Salle fictive", "A. Auteur", "T. Technicien", "2026-01-15", "Synoptique vidéo", "Client SA", "B"]);
    egal(c.impression, { format: "ARCH-D", orientation: "landscape" });
  });

  test("conservés tels quels : pages, ownedGear, modèles, mises en page", () => {
    const i = imp().projet.import;
    egal([i.source, i.version], ["externe", 43]);
    egal(i.pages, window.EXTERNE_SYNTHETIQUE.pages); egal(i.ownedGear, window.EXTERNE_SYNTHETIQUE.ownedGear);
    egal(i.customTemplates, window.EXTERNE_SYNTHETIQUE.customTemplates);
    egal(i.reportLayouts, window.EXTERNE_SYNTHETIQUE.reportLayouts); egal(i.titleBlockLayout, window.EXTERNE_SYNTHETIQUE.titleBlockLayout);
  });

  test("autre version (50, champs absents ou en plus) : importé sans exception", () => {
    const r = imp(window.EXTERNE_SYNTHETIQUE_V50);
    vrai(r.projet, JSON.stringify(r.code));
    egal(r.projet.import.version, 50);
    egal([r.projet.import.pages, r.projet.import.ownedGear], [undefined, undefined]);
    vrai(r.rapport.perdus.some(x => x.type === "champ" && x.id === "nouveauChampDeLaV50"));
    const a = r.projet.appareils.find(x => x.nom === "Boîte");
    egal(a.ports.map(q => q.id), ["px-1", "x2"], "port sans id : identifiant fabriqué et consigné");
    egal(a.ports[1].sens, "io");
    vrai(r.rapport.deduits.some(d => d.champ === "id" && d.valeur === "x2"));
    egal(r.projet.appareils.length, 3);
    egal(r.projet.liaisons.length, 0);
    vrai(r.rapport.perdus.some(x => x.type === "liaison" && x.id === "e1"));
    egal(r.projet.cartouche.titreShow, "Futur");
  });

  test("liaison importée entre ports SDI : à préciser", () => {
    const r = imp(), l = r.projet.liaisons.find(x => x.id === "l1");
    egal(RBW.controle.liaison(B(), r.projet, l).etat, "a-preciser");
    const lt = { id: "lx", de: { appareil: "a3", port: "p1793718562291-1-1" }, vers: { appareil: "a6", port: "p1793718562294-0-0" }, signal: null, points: [] };
    // sortie -> sortie vers un port non vérifiable : le sens reste jugé (décision P2)
    egal(RBW.controle.liaison(B(), r.projet, lt), { etat: "incompatible", raisons: ["sens"] });
    const lv = { id: "ly", de: { appareil: "a6", port: "p1793718562294-0-0" }, vers: { appareil: "a3", port: "p1793718562291-0-0" }, signal: null, points: [] };
    egal(RBW.controle.liaison(B(), r.projet, lv).etat, "non-verifiable");
  });

  test("l'objet source n'est pas modifié", () => {
    const avant = JSON.stringify(window.EXTERNE_SYNTHETIQUE), avant50 = JSON.stringify(window.EXTERNE_SYNTHETIQUE_V50);
    imp(); imp(window.EXTERNE_SYNTHETIQUE_V50); IEX().importer(avant, B());
    egal(JSON.stringify(window.EXTERNE_SYNTHETIQUE), avant); egal(JSON.stringify(window.EXTERNE_SYNTHETIQUE_V50), avant50);
  });

  test("texte accepté ; non JSON : json-invalide ; sans nodes : format-inconnu", () => {
    const r = IEX().importer(JSON.stringify(window.EXTERNE_SYNTHETIQUE), B());
    egal(r.rapport.appareils, 6);
    egal(IEX().importer("{pas du json", B()).code, "json-invalide");
    egal(IEX().importer("", B()).code, "json-invalide");
    egal(IEX().importer('{"version":43,"edges":[]}', B()).code, "format-inconnu");
    egal(IEX().importer('{"format":"rbtools.rbwire","version":1,"appareils":[]}', B()).code, "format-inconnu");
    for(const v of [null, undefined, 5, [], "null", "[]", { nodes: [], edges: [] }]) egal(IEX().importer(v, B()).code, "format-inconnu");
    egal(IEX().estExterne(window.EXTERNE_SYNTHETIQUE), true);
    egal(IEX().estExterne({ version: "43", nodes: [], edges: [] }), false);
  });

  test("ne lève jamais d'exception sur des données bancales", () => {
    const sale = { version: 43, nodes: [null, 5, { id: 7 }, { id: "d", type: "device", data: null, position: "x" },
      { id: "d", type: "device" }, { id: "r", type: "room", parentId: "r", style: null }, { id: "e", type: "device", parentId: "e", data: { ports: [null, { id: "q" }, { id: "q" }] } }],
      edges: [null, 3, { source: "d" }, { id: "x", source: "e", target: "e", sourceHandle: "q", targetHandle: "q-out" }] };
    const r = IEX().importer(sale, B());
    vrai(r.projet, JSON.stringify(r.code));
    vrai(RBW.projet.ouvrir(RBW.projet.serialiser(r.projet)).projet, "résultat ouvrable");
    const cyc = { version: 1, nodes: [], edges: [] }; cyc.self = cyc;
    egal(IEX().importer(cyc, B()).code, "contenu-invalide");
  });

  test("tables CONNECTEURS et SIGNAUX : tous les ids existent dans la base", () => {
    const co = new Set(CB_ORIGINE.connecteurs.map(c => c.id)), si = new Set(CB_ORIGINE.signaux.map(s => s.id));
    let n = 0;
    for(const [k, v] of Object.entries(IEX().CONNECTEURS).concat(Object.entries(IEX().CONNECTEURS_DMX))){
      for(const id of typeof v === "string" ? [v] : Object.values(v)){ vrai(co.has(id), "connecteur " + id + " (" + k + ")"); n++; }
    }
    for(const [k, v] of Object.entries(IEX().SIGNAUX)){
      for(const id of v.ids){ vrai(si.has(id), "signal " + id + " (" + k + ")"); n++; }
    }
    vrai(n > 40);
  });

  test("port non multiple relié plusieurs fois : ouvert en multiple et consigné", () => {
    const src = copie(window.EXTERNE_SYNTHETIQUE);
    src.edges.push({ id: "e7", source: "device-1", target: "device-3", sourceHandle: "p1793718562289-1-0", targetHandle: "p1793718562291-0-0", data: {} });
    const r = imp(src);
    const q = port(app(r, "Grille Régie"), "SDI Out 1");
    egal(q.multiple, true);
    vrai(r.rapport.deduits.some(d => d.champ === "multiple" && d.appareil === "a1"));
    egal(r.projet.liaisons.find(l => l.id === "l5").cable, "");
  });

  const mini = (ports, extra) => Object.assign({ version: 43, nodes: [
    { id: "d1", type: "device", position: { x: 0, y: 0 }, data: { label: "D1", ports } },
    { id: "d2", type: "device", position: { x: 0, y: 0 }, data: { label: "D2", ports: [{ id: "z", label: "Z", signalType: "sdi", direction: "input", connectorType: "bnc" }] } }
  ], edges: [] }, extra || {});
  const P = (id, signalType, direction, connectorType) => ({ id, label: id, signalType, direction, connectorType });

  test("nom du projet : consigné quand il sert de titre, listé en perdus sinon", () => {
    const r = imp();   // showName présent : name n'est pas repris
    vrai(r.rapport.perdus.some(x => x.type === "champ" && x.id === "name"));
    egal(r.rapport.deduits.some(d => d.champ === "cartouche.titreShow"), false);
    const s = copie(window.EXTERNE_SYNTHETIQUE); delete s.titleBlock;
    const r2 = imp(s);
    egal(r2.projet.cartouche.titreShow, "Show synthétique");
    vrai(r2.rapport.deduits.some(d => d.champ === "cartouche.titreShow" && d.valeur === "Show synthétique"));
    egal(r2.rapport.perdus.some(x => x.id === "name"), false);
  });

  test("pertes au niveau des nœuds, ports et liaisons : agrégées avec un compte", () => {
    const r = imp(), P2 = (id) => r.rapport.perdus.find(x => x.id === id);
    egal(P2("port.addressable").nombre, 1);
    egal(P2("port.addressable").exemples, ["a3"]);
    egal(P2("device.data.templateId").nombre, 6);
    egal(P2("device.data.templateId").exemples.length, 3);
    egal(P2("edge.data.signalType").nombre, 4);
    egal(P2("edge.data.signalType").raison, "conserve-en-signalES");
    egal(r.projet.liaisons.map(l => l.signalES), ["sdi", "sdi", "sdi", "ethernet"]);
    egal(P2("edge.style"), undefined, "style vide : rien à signaler");
    const s = copie(window.EXTERNE_SYNTHETIQUE);
    s.edges[0].style = { stroke: "red" }; s.edges[0].animated = true; s.edges[0].data.note = "x";
    const r3 = imp(s), Q = (id) => r3.rapport.perdus.find(x => x.id === id);
    egal([Q("edge.style.stroke").nombre, Q("edge.animated").nombre, Q("edge.data.note").nombre], [1, 1, 1]);
    const v = imp(window.EXTERNE_SYNTHETIQUE_V50).rapport.perdus.find(x => x.id === "device.data.ports");
    egal([v.nombre, v.raison, v.exemples], [1, "non-tableau", ["a3"]]);
  });

  test("connecteurs dépendant du sens : IEC, powerCON, XLR-5 DMX, HDMI, speakON consignés", () => {
    const r = IEX().importer(mini([
      P("a", "power", "input", "iec"), P("b", "power", "output", "iec"), P("c", "power", "bidirectional", "iec"),
      P("d", "power", "input", "powercon"), P("e", "power", "output", "powercon"),
      P("f", "dmx", "input", "xlr-5"), P("g", "dmx", "output", "xlr-5"),
      P("h", "analog-audio", "input", "xlr-5"), P("i", "analog-audio", "output", "xlr-5"),
      P("j", "hdmi", "output", "hdmi"), P("k", "analog-audio", "output", "speakon")
    ]), B());
    const q = (id) => r.projet.appareils[0].ports.find(x => x.id === id).connecteur;
    egal("abcdefghijk".split("").map(q), ["iec-c14", "iec-c13", "iec-c14", "powercon-bleu", "powercon-gris",
      "dmx-xlr5-m", "dmx-xlr5-f", "xlr5-f", "xlr5-m", "hdmi-a", "speakon-nl4"]);
    for(const id of "abcdefghijk") vrai(r.rapport.deduits.some(d => d.appareil === "a1" && d.port === id && d.champ === "connecteur" && d.valeur === q(id)), "deduit " + id);
  });

  test("poignée de patch sans face : face-patch-inconnue ; ids se terminant par un suffixe", () => {
    const patch = { id: "pp", label: "pp", signalType: "sdi", direction: "passthrough", frontConnectorType: "bnc", rearConnectorType: "bnc" };
    const s = mini([P("line-in", "sdi", "output", "bnc"), P("line", "sdi", "output", "bnc"), P("line-out", "sdi", "output", "bnc"), patch]);
    s.edges = [
      { id: "e1", source: "d1", target: "d2", sourceHandle: "line-in", targetHandle: "z" },
      { id: "e2", source: "d1", target: "d2", sourceHandle: "line-out", targetHandle: "z" },
      { id: "e3", source: "d1", target: "d2", sourceHandle: "line-in-out", targetHandle: "z" },
      { id: "e4", source: "d1", target: "d2", sourceHandle: "line-rear", targetHandle: "z" },
      { id: "e5", source: "d1", target: "d2", sourceHandle: "pp", targetHandle: "z" },
      { id: "e6", source: "d1", target: "d2", sourceHandle: "pp-out", targetHandle: "z" }
    ];
    const r = IEX().importer(s, B());
    egal(r.projet.liaisons.map(l => l.de.port), ["line-in", "line-out", "line-in", "line"].slice(0, 3).concat(["line"]), "line-rear : suffixe retiré, port simple");
    const raison = (id) => (r.rapport.perdus.find(x => x.type === "liaison" && x.id === id) || {}).raison;
    egal([raison("e5"), raison("e6")], ["face-patch-inconnue", "face-patch-inconnue"]);
    egal(r.projet.liaisons.length, 4);
    // direction inconnue : jamais de valeur héritée de Object.prototype
    const r2 = IEX().importer(mini([{ id: "w", label: "W", direction: "constructor" }, { id: "v", label: "V", direction: "toString" }]), B());
    egal(r2.projet.appareils[0].ports.map(x => x.sens), ["io", "io"]);
  });

  const perteDe = (r, id) => r.rapport.perdus.find(x => x.type === "champ" && x.id === id);

  test("zone sans taille : englobe son contenu (ou taille minimale), consigné dans deduits", () => {
    const s = { version: 43, edges: [], nodes: [
      { id: "r1", type: "room", position: { x: 0, y: 0 }, data: { label: "Vide" } },
      { id: "r2", type: "room", position: { x: 1000, y: 0 }, data: { label: "Pleine" } },
      { id: "d1", type: "device", parentId: "r2", position: { x: 300, y: 200 }, data: { label: "D1", ports: [{ id: "p1", label: "A", signalType: "sdi", direction: "input" }] } }
    ] };
    const r = IEX().importer(s, B());
    const z1 = r.projet.zones.find(z => z.nom === "Vide"), z2 = r.projet.zones.find(z => z.nom === "Pleine"), a = r.projet.appareils[0];
    vrai(z1.l >= 192 && z1.h >= 96, "taille minimale " + z1.l + "x" + z1.h);
    const b = RBW.geo.bloc(a, []);
    vrai(z2.x + z2.l >= b.x + b.l && z2.y + z2.h >= b.y + b.h, "la zone englobe l'appareil");
    egal(r.rapport.deduits.filter(x => /taille de la zone/.test(x.champ)).length, 2);
    // une zone avec taille n'est pas touchée
    egal(imp().projet.zones.find(z => z.id === "z1").l, Math.round(800 * 192 / 144));
  });

  test("cartouche : champs inconnus, non textes ; model différent ; INFOS null ; câble et signal non textes : signalés", () => {
    const s = mini([{ id: "a", label: "A", signalType: "sdi", direction: "output", connectorType: "bnc" }], {
      titleBlock: { showName: "S", date: 20260115, extraField: "x" } });
    Object.assign(s.nodes[0].data, { manufacturer: "M", modelNumber: "MN-1", model: "Modèle commercial", powerDrawW: null, voltage: "230V" });
    s.edges = [
      { id: "e1", source: "d1", target: "d2", sourceHandle: "a", targetHandle: "z", data: { cableId: 12, signalType: 5 } },
      { id: "e2", source: "d1", target: "d2", sourceHandle: "a", targetHandle: "z", data: { cableId: { n: 1 } } }
    ];
    const r = IEX().importer(s, B());
    vrai(perteDe(r, "titleBlock.extraField"), "titleBlock.extraField signalé");
    egal(perteDe(r, "titleBlock.date").raison, "valeur-illisible");
    egal(r.projet.cartouche.titreShow, "S");
    const a = r.projet.appareils[0];
    egal(a.modele, "MN-1"); egal(a.infos.modeleES, "Modèle commercial"); egal(perteDe(r, "device.data.model").raison, "conserve-en-infos");
    egal(perteDe(r, "device.data.powerDrawW").raison, "valeur-nulle"); egal(a.infos.tension, "230V");
    egal(r.projet.liaisons.map(l => l.cable), ["12", ""]);
    vrai(r.rapport.deduits.some(x => /numéro de câble/.test(x.champ) && x.valeur === "12"));
    egal(perteDe(r, "edge.data.cableId").raison, "valeur-illisible");
    egal(perteDe(r, "edge.data.signalType").raison, "valeur-illisible");
    for(const c of ["valeur-nulle", "valeur-illisible", "conserve-en-infos"]) vrai(RBW.TXT.ui.rapport.raisons[c], "texte " + c);
    vrai(RBW.projet.ouvrir(RBW.projet.serialiser(r.projet)).projet, "aller-retour");
    // modelNumber égal à model : rien de plus
    const r2 = IEX().importer(mini([]), B());
    vrai(!perteDe(r2, "device.data.model"));
  });
})();

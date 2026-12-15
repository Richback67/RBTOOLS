"use strict";
test("origine cohérente", () => {
  egal(CB.verifierOrigine(CB_ORIGINE), []);
});

test("références minimales", () => {
  vrai(CB_ORIGINE.connecteurs.length >= 40, "au moins 40 connecteurs : " + CB_ORIGINE.connecteurs.length);
  vrai(CB_ORIGINE.signaux.length >= 50, "au moins 50 signaux : " + CB_ORIGINE.signaux.length);
  vrai(CB_ORIGINE.categories.length >= 25, "au moins 25 catégories : " + CB_ORIGINE.categories.length);
  for(const d of ["video","audio","reseau","intercom","lumiere","electrique","controle"])
    vrai(CB_ORIGINE.categories.some(c => c.domaine === d), "aucune catégorie pour le domaine " + d);
});

test("verifierOrigine détecte", () => {
  const origine = {
    connecteurs: [{ id:"bnc", nom:"BNC", accepte:["fantome-2","bnc-b"] }, { id:"bnc-b", nom:"BNC B" }],
    signaux: [{ id:"sdi-12g", nom:"12G-SDI", famille:"sdi", niveau:12 }],
    categories: [{ id:"melangeur", nom:"Mélangeur", domaine:"video" }],
    appareils: [
      { id:"blackmagic.x", marque:"B", modele:"X", categorie:"melangeur", u:0, poids:1, ports:[
        { id:"p1", nom:"P1", connecteur:"bnc", signaux:["sdi-99g"], sens:"in" },
        { id:"p1", nom:"P1 bis", connecteur:"bnc", signaux:["sdi-12g"], sens:"in" },
        { id:"p2", nom:"P2", connecteur:"inconnu", signaux:["sdi-12g"], sens:"out" },
        { id:"p3", nom:"P3", connecteur:"bnc", signaux:["sdi-12g"], sens:"bidon" }
      ] },
      { id:"blackmagic.x", marque:"B", modele:"X2", categorie:"melangeur", u:0, poids:1, ports:[] },
      { id:"blackmagic.y", marque:"B", modele:"Y", categorie:"nulle-part", u:0, poids:1, ports:[] }
    ],
    cables: [{ id:"c1", nom:"C", connecteurA:"bnc", connecteurB:"fantome", longueur:1, signaux:["sdi-inconnu"] }]
  };
  const p = CB.verifierOrigine(origine);
  const a = (s) => vrai(p.includes(s), "manque « " + s + " » dans " + JSON.stringify(p));
  a("blackmagic.x: id-double");
  a("blackmagic.x: port-double: p1");
  a("blackmagic.x: connecteur-inconnu: inconnu");
  a("blackmagic.x: signal-inconnu: sdi-99g");
  a("blackmagic.x: sens-invalide: bidon");
  a("blackmagic.y: categorie-inconnue: nulle-part");
  a("c1: connecteur-inconnu: fantome");
  a("c1: signal-inconnu: sdi-inconnu");
  a("bnc: accepte-inconnu: fantome-2");
  a("bnc: accepte-asymetrique: bnc-b");
});

test("appariement des connecteurs fournis", () => {
  const k = (id) => CB_ORIGINE.connecteurs.find(c => c.id === id);
  const mutuel = (a, b) => vrai((k(a).accepte || []).includes(b) && (k(b).accepte || []).includes(a), a + " et " + b + " doivent s'accepter");
  mutuel("xlr3-m", "xlr3-f");
  mutuel("rj45", "ethercon");
  mutuel("iec-c13", "iec-c14");
  mutuel("iec-c19", "iec-c20");
  mutuel("powercon-bleu", "powercon-gris");
  mutuel("dmx-xlr5-m", "dmx-xlr5-f");
});

// ---- Blackmagic Design (task 6) ----
const bmd = () => CB_ORIGINE.appareils.filter(a => a.id.startsWith("blackmagic."));
const nbPorts = (a, conn, sens) => a.ports.filter(p => p.connecteur === conn && p.sens === sens).length;

test("Blackmagic : volume", () => {
  vrai(bmd().length >= 80, "au moins 80 appareils Blackmagic : " + bmd().length);
  for(const a of bmd()){
    vrai(a.marque === "Blackmagic Design", a.id + " : marque");
    vrai(typeof a.source === "string" && a.source.startsWith("https://"), a.id + " : source");
    vrai(typeof a.verifie === "boolean", a.id + " : verifie");
    vrai(a.ports.length > 0, a.id + " : aucun port");
  }
});

test("Blackmagic : ATEM Mini Pro", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "blackmagic.atem-mini-pro");
  vrai(a, "ATEM Mini Pro absent");
  egal(nbPorts(a, "hdmi-a", "in"), 4);
  egal(nbPorts(a, "hdmi-a", "out"), 1);
  egal(nbPorts(a, "mini-jack-3-5-trs", "in"), 2);
  egal(a.ports.filter(p => p.connecteur === "usb-c").length, 1);
  egal(a.ports.filter(p => p.connecteur === "rj45").length, 1);
  const al = a.ports.filter(p => p.signaux.includes("alim-dc-12v"));
  egal(al.length, 1);
  egal(al[0].sens, "in");
});

test("Blackmagic : Videohub 40x40 12G", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "blackmagic.videohub-40x40-12g");
  vrai(a, "Videohub 40x40 12G absent");
  const sdi = (sens) => a.ports.filter(p => p.connecteur === "bnc" && p.sens === sens && p.signaux.includes("sdi-12g"));
  egal(sdi("in").length, 40);
  egal(sdi("out").length, 40);
});

test("Blackmagic : fiche vérifiée = source présente", () => {
  for(const a of bmd()) if(a.verifie) vrai(typeof a.source === "string" && a.source.startsWith("https://"), a.id + " : verifie:true sans source");
  vrai(bmd().filter(a => a.verifie).length >= 20, "au moins 20 fiches vérifiées : " + bmd().filter(a => a.verifie).length);
});

// ---- Autres appareils vidéo (task 7) : donnees/video.js ----
const vid = () => CB_ORIGINE.appareils.filter(a => !a.id.startsWith("blackmagic.") && (CB_ORIGINE.categories.find(c => c.id === a.categorie) || {}).domaine === "video");

test("Vidéo : volume", () => {
  vrai(vid().length >= 90, "au moins 90 appareils vidéo (hors Blackmagic) : " + vid().length);
  for(const a of vid()){
    vrai(typeof a.verifie === "boolean", a.id + " : verifie");
    vrai(a.ports.length > 0, a.id + " : aucun port");
    vrai(a.categorie && CB_ORIGINE.categories.find(c => c.id === a.categorie).domaine === "video", a.id + " : catégorie du domaine vidéo");
    if(a.verifie) vrai(typeof a.source === "string" && a.source.startsWith("https://"), a.id + " : verifie:true sans source");
  }
});

test("Vidéo : Panasonic AW-UE150", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "panasonic.aw-ue150");
  vrai(a, "AW-UE150 absent");
  egal(a.categorie, "camera");
  egal(nbPorts(a, "bnc", "out"), 3);   // 12G-SDI Out, 3G-SDI Out, Moni Out
  egal(nbPorts(a, "bnc", "in"), 1);    // G/L In
  vrai(a.ports.some(p => p.connecteur === "bnc" && p.sens === "out" && p.signaux.includes("sdi-12g")), "sortie 12G-SDI");
  egal(nbPorts(a, "hdmi-a", "out"), 1);
  egal(nbPorts(a, "sfp-plus", "out"), 1);
  egal(a.ports.filter(p => p.connecteur === "rj45").length, 2);   // LAN + Control In (RS-422)
  egal(a.ports.filter(p => p.signaux.includes("serie-rs422")).length, 1);
  egal(nbPorts(a, "mini-jack-3-5-trs", "in"), 1);
  const al = a.ports.filter(p => p.signaux.includes("alim-dc-12v"));
  egal(al.length, 1);
});

test("Vidéo : NovaStar MCTRL4K", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "novastar.mctrl4k");
  vrai(a, "MCTRL4K absent");
  egal(a.categorie, "processeur-led");
  egal(nbPorts(a, "displayport", "in"), 1);
  egal(nbPorts(a, "hdmi-a", "in"), 1);
  egal(nbPorts(a, "dvi-d", "in"), 2);
  egal(a.ports.filter(p => p.connecteur === "rj45" && p.id.startsWith("ethernet-out")).length, 16);   // R11 : ports réseau en io
  egal(nbPorts(a, "fibre-lc", "out"), 4);
  egal(nbPorts(a, "usb-b", "in"), 1);
  egal(nbPorts(a, "usb-a", "out"), 1);
  egal(a.ports.filter(p => p.signaux.includes("genlock-blackburst")).length, 2);   // Genlock In + Loop
  egal(nbPorts(a, "iec-c14", "in"), 1);
});

test("Vidéo : Sony SRG-A40, alimentation DC 19,5 V", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "sony.srg-a40");
  vrai(a, "SRG-A40 absent");
  const dcs = a.ports.filter(p => p.signaux.some(s => s.startsWith("alim-dc")));
  egal(dcs.length, 1);
  vrai(dcs[0].signaux.includes("alim-dc-19v5"), "alim-dc-19v5 attendu");
  vrai(!dcs[0].signaux.includes("alim-dc-12v"), "ne doit pas porter alim-dc-12v");
});

// ---- Audio et intercom (task 8) : donnees/audio-intercom.js ----
const aud = () => CB_ORIGINE.appareils.filter(a => ["audio", "intercom"].includes((CB_ORIGINE.categories.find(c => c.id === a.categorie) || {}).domaine));

test("Audio / intercom : volume", () => {
  vrai(aud().length >= 80, "au moins 80 appareils audio / intercom : " + aud().length);
  for(const a of aud()){
    vrai(typeof a.verifie === "boolean", a.id + " : verifie");
    vrai(a.ports.length > 0, a.id + " : aucun port");
    if(a.verifie) vrai(typeof a.source === "string" && a.source.startsWith("https://"), a.id + " : verifie:true sans source");
  }
});

test("Audio : Yamaha QL5", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "yamaha.ql5");
  vrai(a, "QL5 absent");
  egal(a.categorie, "console-audio");
  egal(nbPorts(a, "xlr3-f", "in"), 32);
  egal(nbPorts(a, "xlr3-m", "out"), 17);    // OMNI OUT 1-16 + DIGITAL OUT (AES/EBU)
  egal(a.ports.filter(p => p.connecteur === "ethercon" && p.signaux.includes("dante")).length, 2);   // Primary + Secondary
  egal(nbPorts(a, "bnc", "in"), 1);         // Word Clock In
  egal(nbPorts(a, "bnc", "out"), 1);        // Word Clock Out
  egal(a.ports.filter(p => p.connecteur === "midi-din5").length, 2);
  egal(a.ports.filter(p => p.connecteur === "xlr4-f").length, 2);   // LAMP x2
  egal(a.ports.filter(p => p.connecteur === "usb-a").length, 1);
  egal(a.ports.filter(p => p.connecteur === "rj45").length, 1);
  egal(nbPorts(a, "iec-c14", "in"), 1);
});

test("Audio : Yamaha QL1", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "yamaha.ql1");
  vrai(a, "QL1 absent");
  egal(nbPorts(a, "xlr3-f", "in"), 16);
  egal(nbPorts(a, "xlr3-m", "out"), 9);     // OMNI OUT 1-8 + DIGITAL OUT
  egal(a.ports.filter(p => p.connecteur === "xlr4-f").length, 1);   // LAMP x1
  egal(a.ports.filter(p => p.connecteur === "ethercon").length, 2);
});

test("Audio : Clear-Com FreeSpeak II Base II, intercom", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "clearcom.freespeak-ii-base-ii");
  vrai(a, "FreeSpeak II Base II absent");
  egal(a.categorie, "station-intercom");
  egal(a.ports.filter(p => p.connecteur === "xlr3-f" && p.signaux.includes("intercom-2w-clearcom")).length, 4);
  egal(a.ports.filter(p => p.connecteur === "rj45" && p.signaux.includes("intercom-4w")).length, 4);
});

test("Audio : signaux portés (haut-parleur, ligne, Milan)", () => {
  const px = CB_ORIGINE.appareils.find(x => x.id === "yamaha.px10");
  vrai(px, "PX10 absent");
  const nl4 = px.ports.filter(p => p.connecteur === "speakon-nl4" && p.sens === "out");
  egal(nl4.length, 2);
  vrai(nl4.every(p => p.signaux.includes("audio-hp")), "sortie speakON : audio-hp");
  const ql5 = CB_ORIGINE.appareils.find(x => x.id === "yamaha.ql5");
  vrai(ql5.ports.filter(p => p.id.startsWith("omni-out-")).every(p => p.signaux.includes("audio-ligne-sym")), "OMNI OUT : audio-ligne-sym");
  const milan = CB_ORIGINE.signaux.find(s => s.id === "milan-avb");
  vrai(milan, "milan-avb absent");
  egal(milan.famille, "avb");
  const la = CB_ORIGINE.appareils.find(x => x.id === "l-acoustics.la12x");
  vrai(la, "LA12X absent");
  vrai(la.ports.some(p => p.connecteur === "ethercon" && p.signaux.includes("milan-avb") && p.signaux.includes("eth-1g")), "port Milan + Ethernet");
});

// ---- Réseau, lumière, électrique + câbles (task 9) : donnees/reseau-lumiere-elec.js ----
const rle = () => CB_ORIGINE.appareils.filter(a => ["reseau", "lumiere", "electrique"].includes((CB_ORIGINE.categories.find(c => c.id === a.categorie) || {}).domaine));

test("Réseau / lumière / électrique : volume", () => {
  vrai(rle().length >= 50, "au moins 50 appareils : " + rle().length);
  for(const a of rle()){
    vrai(typeof a.verifie === "boolean", a.id + " : verifie");
    vrai(a.ports.length > 0, a.id + " : aucun port");
    if(a.verifie) vrai(typeof a.source === "string" && a.source.startsWith("https://"), a.id + " : verifie:true sans source");
  }
});

test("Réseau : Netgear M4250-26G4F-PoE+", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "netgear.m4250-26g4f-poe-plus");
  vrai(a, "M4250-26G4F-PoE+ absent");
  egal(a.categorie, "switch");
  egal(a.ports.filter(p => p.connecteur === "rj45").length, 26);
  egal(a.ports.filter(p => p.connecteur === "rj45" && p.signaux.includes("poe-at")).length, 24);
  egal(a.ports.filter(p => p.connecteur === "sfp").length, 4);
  vrai(a.ports.filter(p => p.connecteur === "rj45" || p.connecteur === "sfp").every(p => p.signaux.includes("eth-1g")), "eth-1g sur tous les ports");
  vrai(!CB_ORIGINE.appareils.find(x => x.id === "netgear.m4250-26g4f-poe-plus-plus").ports.some(p => p.signaux.includes("poe-at")), "PoE++ : pas de poe-at");
});

test("Lumière : Luminex LumiSplit 1.6, splitter DMX 6 voies", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "luminex.lumisplit-1-6");
  vrai(a, "LumiSplit 1.6 absent");
  egal(a.categorie, "noeud-dmx");
  egal(nbPorts(a, "dmx-xlr5-m", "in"), 1);
  egal(a.ports.filter(p => p.connecteur === "dmx-xlr5-f").length, 7);   // 6 sorties + 1 thru
  egal(a.ports.filter(p => p.connecteur === "dmx-xlr5-f" && p.sens === "out").length, 7);
  vrai(a.ports.filter(p => p.connecteur === "dmx-xlr5-f").every(p => p.signaux.includes("dmx512") && p.signaux.includes("rdm")), "dmx512 + rdm");
  egal(a.ports.filter(p => p.connecteur === "powercon-true1").length, 1);
  egal(a.ports.length, 9);
});

test("Lumière : nœud Luminex LumiNode 4 (Art-Net, PoE)", () => {
  const a = CB_ORIGINE.appareils.find(x => x.id === "luminex.luminode-4");
  vrai(a, "LumiNode 4 absent");
  egal(a.ports.filter(p => p.connecteur === "dmx-xlr5-f").length, 4);
  egal(a.ports.filter(p => p.connecteur === "ethercon" && p.signaux.includes("artnet") && p.signaux.includes("sacn")).length, 2);
});

test("Catalogue de câbles : volume et cohérence des extrémités", () => {
  vrai(CB_ORIGINE.cables.length >= 60, "au moins 60 câbles : " + CB_ORIGINE.cables.length);
  const ids = CB_ORIGINE.cables.map(c => c.id);
  egal(new Set(ids).size, ids.length);
  const manque = (a, b) => !CB_ORIGINE.cables.some(c => (c.connecteurA === a && c.connecteurB === b) || (c.connecteurA === b && c.connecteurB === a));
  for(const [a, b] of [["bnc","bnc"],["hd-bnc","hd-bnc"],["hdmi-a","hdmi-a"],["rj45","rj45"],["ethercon","ethercon"],["xlr3-m","xlr3-f"],["dmx-xlr5-m","dmx-xlr5-f"],
      ["dmx-xlr3-m","dmx-xlr3-f"],["dmx-xlr5-m","dmx-xlr3-f"],["dmx-xlr3-m","dmx-xlr5-f"],["speakon-nl4","speakon-nl4"],["speakon-nl8","speakon-nl8"],
      ["powercon-gris-fiche","powercon-bleu-fiche"],["powercon-true1","powercon-true1"],["schuko","iec-c13"],["iec-c14","iec-c13"],["p17-16a-mono","p17-16a-mono"],
      ["p17-32a-mono","p17-32a-mono"],["p17-16a-tri","p17-16a-tri"],["p17-32a-tri","p17-32a-tri"],["fibre-lc","fibre-lc"],["opticalcon-duo","opticalcon-duo"],
      ["opticalcon-quad","opticalcon-quad"],["smpte-3k93c","smpte-3k93c"]])
    vrai(!manque(a, b), "aucun câble " + a + " / " + b);
  const hdmi3 = CB_ORIGINE.cables.filter(c => c.connecteurA === "hdmi-a" && c.connecteurB === "hdmi-a" && c.longueur > 3);
  vrai(hdmi3.length > 0 && hdmi3.every(c => !c.signaux.includes("hdmi-2-1")), "HDMI 2.1 passif limité à 3 m");
  vrai(CB_ORIGINE.cables.every(c => !("source" in c)), "pas de source sur les câbles génériques");
});

// ---- Règle R11 : ports réseau bidirectionnels ; SFP / SFP+ ----
test("Tout port portant un signal eth-* est en sens io", () => {
  const mal = [];
  for(const a of CB_ORIGINE.appareils) for(const p of a.ports)
    if(p.signaux.some(s => s.startsWith("eth-")) && p.sens !== "io") mal.push(a.id + "/" + p.id + ":" + p.sens);
  egal(mal, []);
});

test("SFP et SFP+ s'apparient (et chacun avec lui-même)", () => {
  const k = (id) => CB_ORIGINE.connecteurs.find(c => c.id === id);
  for(const [a, b] of [["sfp","sfp-plus"],["sfp-plus","sfp"],["sfp","sfp"],["sfp-plus","sfp-plus"]])
    vrai(k(a).accepte.includes(b), a + " doit accepter " + b);
  vrai(!(k("qsfp").accepte || []).includes("sfp"), "qsfp reste à part");
});

// ---- Règle R15 : ids sans accents, « + » -> « plus » ; mêmes ids que ceux que propose l'éditeur (CB.slug) ----
test("Ids fournis bien formés et égaux au slug du nom (R15)", () => {
  const RE_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  const RE_APPAREIL = /^[a-z0-9]+(-[a-z0-9]+)*\.[a-z0-9]+(-[a-z0-9]+)*$/;   // marque.modele
  const mal = [];
  for(const a of CB_ORIGINE.appareils){
    if(!RE_APPAREIL.test(a.id)) mal.push(a.id + " : id d'appareil");
    else if(a.id.split(".")[1] !== CB.slug(a.modele)) mal.push(a.id + " : attendu …." + CB.slug(a.modele));
    for(const p of a.ports){
      if(!RE_ID.test(p.id)) mal.push(a.id + "/" + p.id + " : id de port");
      else if(p.id !== CB.slug(p.nom)) mal.push(a.id + "/" + p.id + " : attendu " + CB.slug(p.nom));
    }
  }
  egal(mal, []);
  egal(CB.verifierOrigine(CB_ORIGINE), []);
});

// ---- R12 / R13 / R14 sur les données fournies ----
const appareil = (id) => { const a = CB_ORIGINE.appareils.find(x => x.id === id); vrai(a, id + " absent"); return a; };
const portDe = (id, portId) => { const p = appareil(id).ports.find(x => x.id === portId); vrai(p, id + "/" + portId + " absent"); return p; };

test("Liaison : Television Studio 4K8 (12G) vers ATEM SDI (3G), signal transporté", () => {
  const src = portDe("blackmagic.atem-television-studio-4k8", "sdi-out-1"), dst = portDe("blackmagic.atem-sdi", "sdi-in-1");
  egal(CB.compatibilite(CB_ORIGINE, src, dst), { etat: "ok", raisons: [] }, "sans signal : listes de capacités");
  egal(CB.compatibilite(CB_ORIGINE, src, dst, "sdi-12g"), { etat: "avertissement", raisons: ["debit"] });
  egal(CB.compatibilite(CB_ORIGINE, src, dst, "sdi-3g"), { etat: "ok", raisons: [] });
});

test("Liaison : PowerCore (Schuko) vers ATEM Television Studio HD8 (IEC C14)", () => {
  const src = portDe("showgear.powercore-32-12", "out-rear-1"), dst = portDe("blackmagic.atem-television-studio-hd8", "alimentation-secteur");
  egal(CB.compatibilite(CB_ORIGINE, src, dst), { etat: "ok", raisons: [] });
});

test("Câbles : chaque extrémité se branche sur une embase (R14)", () => {
  const mal = [];
  for(const c of CB_ORIGINE.cables) for(const e of [c.connecteurA, c.connecteurB])
    if(!CB_ORIGINE.connecteurs.some(k => CB.brancheSur(CB_ORIGINE, e, k.id))) mal.push(c.id + " : " + e);
  egal(mal, []);
});

test("Câbles d'alimentation trouvés entre embases (R14)", () => {
  const entre = (a, b) => CB.cablesEntre(CB_ORIGINE, a, b).map(c => c.id);
  for(const [a, b] of [["schuko", "iec-c14"], ["iec-c13", "iec-c14"], ["iec-c19", "iec-c20"], ["schuko", "powercon-bleu"], ["powercon-gris", "powercon-bleu"],
      ["p17-16a-mono", "powercon-bleu"], ["powercon-true1", "powercon-true1"], ["schuko", "powercon-true1"], ["p17-32a-mono", "powercon-hc"], ["p17-32a-tri", "p17-32a-tri"]])
    vrai(entre(a, b).length > 0, "aucun câble entre les embases " + a + " et " + b);
  egal(entre("powercon-gris", "powercon-gris"), [], "deux sorties grises : pas de câble");
  egal(entre("schuko", "powercon-gris"), [], "Schuko vers sortie grise : pas de câble");
});

test("VGA : famille à part (analogique), pas dans HDMI", () => {
  const vga = CB_ORIGINE.signaux.find(s => s.id === "vga");
  egal(vga.famille, "vga");
  vrai(CB.FAMILLES.includes("vga"), "famille vga connue du moteur");
  const r = CB.compatibilite(CB_ORIGINE, { id: "a", connecteur: "vga-hd15", signaux: ["vga"], sens: "out" }, { id: "b", connecteur: "hdmi-a", signaux: ["hdmi-1-4"], sens: "in" });
  egal(r, { etat: "incompatible", raisons: ["famille"] });
});

// ---- Racks et encombrement des équipements ----
test("Racks : base fournie", () => {
  const r = CB_ORIGINE.racks;
  vrai(r.length >= 190, "au moins 190 racks : " + r.length);
  for(const n of ["19p", "10p", "23p", "etsi", "ocp"]) vrai(r.some(x => x.norme === n), "aucun rack de norme " + n);
  for(const g of ["flight", "meuble", "baie", "ouvert", "mural"]) vrai(r.some(x => x.genre === g), "aucun rack de type " + g);
  const mal = [];
  for(const x of r){
    const v = CB.valider(CB_ORIGINE, "racks", x);
    if(v.length) mal.push(x.id + " : " + v.join(","));
    const c = CB.cotesRack(x);
    if(!(c.hauteur >= c.utileH && c.largeur >= c.panneau && c.profondeurUtile <= c.profondeur && c.profondeurUtile > 100)) mal.push(x.id + " : " + JSON.stringify(c));
    if(x.profondeur && x.profondeur > 1500 || x.largeur > 1000 || x.hauteur > 2700) mal.push(x.id + " : cote improbable");
  }
  egal(mal, []);
});
test("Racks : cotes déduites et largeur libre", () => {
  const c = CB.cotesRack({ u: 12, norme: "19p", genre: "flight", arriere: true });
  egal([c.panneau, c.pas, c.deduites.length], [482.6, 44.45, 4]);
  vrai(c.hauteur > 12 * 44.45, "hauteur au-dessus de l'utile");
  const l = CB.cotesRack({ u: 5, norme: "autre", panneau: 300, pas: 50, largeur: 350, hauteur: 300, profondeur: 400, profondeurUtile: 380 });
  egal([l.panneau, l.utileH, l.deduites], [300, 250, []]);
});
test("Racks : validation", () => {
  const v = (o) => CB.valider(CB_ORIGINE, "racks", Object.assign({ id: "x", nom: "X", norme: "19p", genre: "flight", u: 4 }, o));
  egal(v({}), []);
  egal(v({ u: 0 }), ["u-invalide"]); egal(v({ u: 2.5 }), ["u-invalide"]);
  egal(v({ norme: "18p" }), ["norme-invalide"]);
  egal(v({ largeur: 400 }), ["rack-largeur"]); egal(v({ hauteur: 100 }), ["rack-hauteur"]);
  egal(v({ profondeur: 400, profondeurUtile: 500 }), ["rack-profondeur"]);
});
test("Racks : fiche perso enregistrée, exportée, réimportée", () => {
  const p = CB.enregistrer(CB.persoVide(), "racks", { id: "ma-baie", nom: "Ma baie", norme: "19p", genre: "flight", u: 13, arriere: true });
  const q = CB.importer(CB.persoVide(), CB.exporter(p), CB_ORIGINE).perso;
  const b = CB.appliquer(CB_ORIGINE, q);
  egal(b.racks.find(x => x.id === "ma-baie").u, 13);
  egal(b.racks.length, CB_ORIGINE.racks.length + 1);
});
test("Racks : origine ou base perso d'avant, sans racks", () => {
  const o = Object.assign({}, CB_ORIGINE); delete o.racks;
  egal(CB.verifierOrigine(o), []);
  const ancien = CB.persoVide(); delete ancien.elements.racks; delete ancien.supprimes.racks;
  egal(CB.appliquer(CB_ORIGINE, ancien).racks.length, CB_ORIGINE.racks.length);
});
test("Encombrement des équipements : identifiants connus, hauteurs plausibles", () => {
  egal(window.CB_GABARITS_INCONNUS, []);
  const h = CB_ORIGINE.appareils.filter(a => a.u > 0);
  vrai(h.length >= 80, "au moins 80 hauteurs : " + h.length);
  egal(CB_ORIGINE.appareils.find(a => a.id === "blackmagic.videohub-40x40-12g").u, 2);
});

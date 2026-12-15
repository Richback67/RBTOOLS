"use strict";
// Appareils Blackmagic Design. Chargé après references.js (qui crée CB_ORIGINE) sans dépendre de base.js
// (l éditeur charge base.js avant les données, tests.html après) : les aides de série sont donc locales.
// Règle des sources : `source` est la page de caractéristiques effectivement lue pour ce modèle.
// Les noms de modèles viennent des pages de gamme blackmagicdesign.com (pas de nom de mémoire).
// verifie:true  = chaque port de la fiche est confirmé par la page. Inférences documentées (règle R9) tenues pour confirmées :
//   SDI / référence / timecode BNC -> bnc ; Ethernet « BASE-T » -> rj45 ; alimentation « internal AC / IEC » -> iec-c14 ;
//   RS-422 « deck control » Blackmagic -> db9 (Sony 9 broches) ; entrée 12 V externe d'un appareil de bureau -> dc-verrouillage,
//   sauf « 4 pin XLR » -> xlr4-m ; USB-C nommé sur la page -> usb-c (version donnée, sinon usb-3-0).
// verifie:false = au moins un port, un nombre ou un connecteur n'est pas donné par la page (voir les
//                 commentaires de chaque groupe). Les ports non confirmés et non modélisables sont omis
//                 (USB sans type, etc.).
// Le poids et la hauteur en U ne sont pas renseignés (la page ne les donne pas) ; u vaut 0 pour un appareil de bureau.
(function(){
  // Même règle que CB.slug (R15) : sans accents, « + » -> « plus ».
  const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const p = (nom, connecteur, signaux, sens) => ({ id: slug(nom), nom, connecteur, signaux, sens });
  const serie = (prefixe, nb, connecteur, signaux, sens) => {
    const r = [];
    for(let i = 1; i <= nb; i++) r.push(p(prefixe + " " + i, connecteur, signaux, sens));
    return r;
  };
  const tout = (...l) => [].concat(...l);

  const S3 = ["sdi-sd", "sdi-hd", "sdi-3g"];
  const S6 = S3.concat(["sdi-6g"]);
  const S12 = S6.concat(["sdi-12g"]);
  const H14 = ["hdmi-1-4"];
  const H20 = ["hdmi-1-4", "hdmi-2-0"];
  const E1 = ["eth-100", "eth-1g"];
  const E10 = E1.concat(["eth-10g"]);
  const REF = ["genlock-blackburst", "genlock-trilevel"];
  const U2 = ["usb-2"];
  const U3 = ["usb-2", "usb-3-0"];
  const U32 = ["usb-2", "usb-3-0", "usb-3-2"];
  const MIC = ["audio-micro", "audio-ligne-sym"];
  const SYM = ["audio-ligne-sym"];

  const refIn = () => p("Ref In", "bnc", REF, "in");
  const refOut = () => p("Ref Out", "bnc", REF, "out");
  const tcBnc = () => [p("Timecode In", "bnc", ["timecode-ltc"], "in"), p("Timecode Out", "bnc", ["timecode-ltc"], "out")];
  const tcXlr = () => [p("Timecode In", "xlr3-f", ["timecode-ltc"], "in"), p("Timecode Out", "xlr3-m", ["timecode-ltc"], "out")];
  const eth = (sig, nom) => p(nom || "Ethernet", "rj45", sig || E1, "io");
  const usbc = (nom, sig) => p(nom || "USB-C", "usb-c", sig || U3, "io");
  const ac = (nb) => nb > 1 ? serie("Alimentation secteur", nb, "iec-c14", ["alim-230-10a"], "in")
                            : [p("Alimentation secteur", "iec-c14", ["alim-230-10a"], "in")];
  const dcXlr = (nom) => p(nom || "Alimentation 12 V (XLR 4 broches)", "xlr4-m", ["alim-dc-12v"], "in");
  const dc12 = (nom, conn) => p(nom || "Alimentation 12 V", conn || "dc-verrouillage", ["alim-dc-12v"], "in");
  const pcie = () => p("PCI Express", "pcie", [], "io");
  const rs422 = (nom, sens) => p(nom || "RS-422", "db9", ["serie-rs422"], sens || "io");
  // Voies audio symétriques : jack 6,35 (1/4") ou XLR.
  const audio = (prefixe, nb, conn, sens, sig) => serie(prefixe, nb, conn, sig || SYM, sens);
  const aes = (prefixe, nb, conn, sens) => serie(prefixe, nb, conn, ["aes3"], sens);

  const liste = CB_ORIGINE.appareils;
  const add = (modele, categorie, source, verifie, ports, u) => {
    const o = { id: "blackmagic." + slug(modele), marque: "Blackmagic Design", modele, categorie, source, verifie, ports };
    if(typeof u === "number") o.u = u;
    liste.push(o);
  };
  const W = "https://www.blackmagicdesign.com/products/";

  // ---------------------------------------------------------------- ATEM Mini
  // Page : ports et nombres confirmés ; le connecteur de l'alimentation externe 12 V n'est pas nommé (jack baril supposé)
  // et la version HDMI n'est pas donnée : verifie:false.
  const mini = W + "atemmini/techspecs/W-APS-17";
  add("ATEM Mini Pro", "melangeur", mini, true, tout(
    serie("HDMI In", 4, "hdmi-a", H14, "in"), [p("HDMI Out", "hdmi-a", H14, "out")],
    serie("Audio In", 2, "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"),
    [usbc("USB-C", U3), eth(), dc12()]), 0);
  add("ATEM Mini Pro ISO", "melangeur", mini, true, tout(
    serie("HDMI In", 4, "hdmi-a", H14, "in"), serie("HDMI Out", 2, "hdmi-a", H14, "out"),
    serie("Audio In", 2, "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"),
    [usbc("USB-C", U3), eth(), dc12()]), 0);
  add("ATEM Mini Extreme", "melangeur", mini, true, tout(
    serie("HDMI In", 8, "hdmi-a", H14, "in"), serie("HDMI Out", 4, "hdmi-a", H14, "out"),
    serie("Audio In", 2, "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"),
    [p("Audio Out", "mini-jack-3-5-trs", ["audio-ligne-asym"], "out")],
    serie("USB-C", 2, "usb-c", U3, "io"), [eth(), dc12()]), 0);
  // La page indique 3 sorties programme et 4 sorties au total : nombre de sorties HDMI ambigu.
  add("ATEM Mini Extreme ISO G2", "melangeur", mini, false, tout(
    serie("HDMI In", 8, "hdmi-a", H20, "in"), serie("HDMI Out", 4, "hdmi-a", H20, "out"),
    serie("Audio In XLR", 2, "xlr3-f", MIC, "in"),
    [p("MADI In", "bnc", ["madi-coax"], "in"), p("Casque", "jack-6-35-trs", ["audio-casque"], "out")],
    serie("USB-C", 2, "usb-c", U3, "io"), [p("Thunderbolt", "usb-c", ["usb-4"], "io"),
      eth(E1, "Ethernet 1G"), eth(E10, "Ethernet 10G"), dc12()]), 0);

  // ---------------------------------------------------------------- ATEM SDI
  // verifie:false : la page donne « Total outputs » 3 / 3 / 6 (dont aux), « SDI Program Outputs » 2 / 2 / 4 et « aux » 2 / 2 / 4 : le nombre de sorties physiques est ambigu (3 / 3 / 6 modélisées).
  // Page techspecs lue : entrées 3G-SDI (4/4/8), « total outputs » 3/3/6 modélisées en sorties SDI, 2 mini-jack stéréo (+1 sortie sur Extreme ISO),
  // Ethernet BASE-T, USB-C (2.0 sur SDI, 3.1 Gen 1 sur les ISO ; 2 ports sur Extreme ISO), alimentation externe 12 V (dc-verrouillage, règle R9).
  const sdiSrc = W + "atemsdi/techspecs";
  const atemSdi = (modele, nbIn, nbOut, nbUsb, usb, audioOut) => add(modele, "melangeur", sdiSrc, false, tout(
    serie("SDI In", nbIn, "bnc", S3, "in"), serie("SDI Out", nbOut, "bnc", S3, "out"),
    serie("Audio In", 2, "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"),
    audioOut ? [p("Audio Out", "mini-jack-3-5-trs", ["audio-ligne-asym"], "out")] : [],
    serie("USB-C", nbUsb, "usb-c", usb, "io"), [eth(), dc12()]), 0);
  atemSdi("ATEM SDI", 4, 3, 1, U2, false);
  atemSdi("ATEM SDI Pro ISO", 4, 3, 1, U3, false);
  atemSdi("ATEM SDI Extreme ISO", 8, 6, 2, U3, true);

  // ---------------------------------------------------------------- ATEM Television Studio
  const tvs = W + "atemtelevisionstudio/techspecs/W-APS-09";
  // Page : 8 entrées SDI, référence, TC et MADI BNC, 2 XLR + 2 RCA, 4 sorties jack, talkback XLR5, RJ12 RS-422,
  // RJ45 talkback tiers, 4 ports RJ45, 2 USB-C (USB 3.0), C14 + XLR 4 broches 12 V.
  // 4K8 : 12 sorties SDI (10 aux + PGM + multiview). HD8 / HD8 ISO : la page annonce 12 sorties mais n'en détaille que 4
  // (2 aux + PGM + multiview) : verifie:false, 4 modélisées.
  const televisionStudio = (modele, nbSdiOut, rate, eth10, verifie) => add(modele, "melangeur", tvs, verifie, tout(
    serie("SDI In", 8, "bnc", rate, "in"), serie("SDI Out", nbSdiOut, "bnc", rate, "out"),
    [p("HDMI Multiview Out", "hdmi-a", eth10 ? H20 : H14, "out"), refIn(), refOut()], tcBnc(),
    audio("Audio In XLR", 2, "xlr3-f", "in", MIC), serie("Audio In RCA", 2, "rca", ["audio-ligne-asym"], "in"),
    audio("Audio Out Jack", 4, "jack-6-35-trs", "out"),
    [p("MADI In", "bnc", ["madi-coax"], "in"), p("MADI Out", "bnc", ["madi-coax"], "out"),
     p("Talkback In", "xlr5-f", ["intercom-4w"], "in"), p("Talkback Out", "xlr5-m", ["intercom-4w"], "out"),
     p("RS-422 Remote", "rj12", ["serie-rs422"], "io"), p("Talkback tiers", "rj45", ["intercom-4w"], "io")],
    serie("Ethernet", 4, "rj45", eth10 ? E10 : E1, "io"), serie("USB-C", 2, "usb-c", U3, "io"),
    ac(1), [dcXlr()]), 1);
  televisionStudio("ATEM Television Studio HD8", 4, S3, false, false);
  televisionStudio("ATEM Television Studio HD8 ISO", 4, S3, false, false);
  televisionStudio("ATEM Television Studio 4K8", 12, S12, true, true);
  televisionStudio("ATEM Television Studio HD8 2TB", 4, S3, false, false);
  televisionStudio("ATEM Television Studio HD8 ISO 2TB", 4, S3, false, false);
  televisionStudio("ATEM Television Studio 4K8 2TB", 12, S12, true, true);

  // ---------------------------------------------------------------- ATEM Constellation
  const cst = W + "atemconstellation/techspecs/W-APS-12";
  // o : { tc, madiIn, madiOut, jackOut, rs422, down, alim } ; down = sorties SDI programme converties (page : 1 sur 4 M/E 4K, 8 sur 4K Plus ; les totaux de sorties les excluent). USB-C webcam : 1 sur tous. Les 1/2 M/E et HD n affichent pas cette ligne.
  const constellation = (modele, ins, outs, rate, o) => add(modele, "melangeur", cst, true, tout(
    serie("SDI In", ins, "bnc", rate, "in"), serie("SDI Out", outs, "bnc", rate, "out"), [refIn()],
    o.tc ? tcXlr() : [],
    audio("Audio In", 2, "jack-6-35-trs", "in"), o.jackOut ? audio("Audio Out", 2, "jack-6-35-trs", "out") : [],
    serie("MADI In", o.madiIn || 0, "bnc", ["madi-coax"], "in"), serie("MADI Out", o.madiOut || 0, "bnc", ["madi-coax"], "out"),
    [p("Talkback In", "xlr5-f", ["intercom-4w"], "in"), p("Talkback Out", "xlr5-m", ["intercom-4w"], "out")],
    o.rs422 ? [p("RS-422 Remote", "rj12", ["serie-rs422"], "io")] : [],
    [p("Talkback tiers", "rj45", ["intercom-4w"], "io"), eth(E1, "Ethernet (panneau)"), usbc("USB-C Computer", U2)],
    [p("USB-C Webcam Out", "usb-c", U2, "out")],
    serie("SDI Down Converted Out", o.down || 0, "bnc", S3, "out"),
    ac(o.alim || 1)));
  constellation("ATEM 1 M/E Constellation HD", 10, 6, S3, {});
  constellation("ATEM 2 M/E Constellation HD", 20, 12, S3, {});
  constellation("ATEM 4 M/E Constellation HD", 40, 24, S3, { jackOut: true, madiIn: 1, madiOut: 2, rs422: true, alim: 2 });
  constellation("ATEM 1 M/E Constellation 4K", 10, 6, S12, {});
  constellation("ATEM 2 M/E Constellation 4K", 20, 12, S12, {});
  constellation("ATEM 4 M/E Constellation 4K", 40, 28, S12, { jackOut: true, madiIn: 1, madiOut: 2, rs422: true, down: 1, alim: 2 });
  constellation("ATEM 4 M/E Constellation 4K Plus", 80, 52, S12, { tc: true, jackOut: true, madiIn: 2, madiOut: 4, rs422: true, down: 8, alim: 2 });

  // ---------------------------------------------------------------- Videohub
  const vhSrc = W + "blackmagicvideohub/techspecs";
  // Videohub 12G : SDI 12G multi-débit, référence entrée + sortie bouclée, Ethernet BASE-T, USB-C, 1 ou 2 alimentations internes IEC.
  const videohub12 = (n) => add("Videohub " + n + "x" + n + " 12G", "matrice-video", vhSrc, true, tout(
    serie("SDI In", n, "bnc", S12, "in"), serie("SDI Out", n, "bnc", S12, "out"),
    [refIn(), refOut(), eth(), usbc("USB-C", U2)], ac(n >= 40 ? 2 : 1)));
  for(const n of [10, 20, 40, 80, 120]) videohub12(n);
  // CleanSwitch : la page ne nomme pas le connecteur RS-422 ni le port USB, ni la sortie de référence.
  add("Smart Videohub CleanSwitch 12x12", "matrice-video", vhSrc, false, tout(
    serie("SDI In", 12, "bnc", S6, "in"), serie("SDI Out", 12, "bnc", S6, "out"),
    [refIn(), p("RS-422", "rj12", ["serie-rs422"], "io"), eth()], ac(1)));
  // Pupitres : alimentation « 100-240 V AC » sans type de prise, RS-422 « pour usage futur » non modélisé.
  const pupitre = (modele) => add(modele, "controleur", vhSrc, false, [
    p("Ethernet In", "rj45", E1, "io"), p("Ethernet Out", "rj45", E1, "io"), usbc("USB-C", U2)].concat(ac(1)));
  pupitre("Videohub Smart Control Pro");
  pupitre("Videohub Master Control Pro");

  // ---------------------------------------------------------------- MultiView
  // Types USB / RS-422 (RJ9) et alimentation PoE non modélisés ; nombre de ports Ethernet non donné.
  const mv = W + "multiview/techspecs";
  add("MultiView 16", "moniteur", mv, false, tout(
    serie("SDI In", 16, "bnc", S6, "in"), serie("SDI Out", 16, "bnc", S6, "out"),
    serie("SDI Multiview Out", 4, "bnc", S6, "out"),
    [p("HDMI Multiview Out", "hdmi-a", H14, "out"), refIn(), eth()], ac(1)));
  add("MultiView 4", "moniteur", mv, false, tout(
    serie("SDI In", 4, "bnc", S6, "in"), serie("SDI Loop Out", 4, "bnc", S6, "out"), [p("SDI Out", "bnc", S6, "out")],
    serie("SDI Multiview Out", 2, "bnc", S6, "out"), [p("HDMI Multiview Out", "hdmi-a", H14, "out"), eth()], ac(1)));
  add("MultiView 4 HD", "moniteur", mv, false, tout(
    serie("SDI In", 4, "bnc", S3, "in"), [p("SDI Out", "bnc", S3, "out"), p("SDI Multiview Out", "bnc", S3, "out"),
    p("HDMI Multiview Out", "hdmi-a", H14, "out"), dc12("Alimentation 12 V")]));

  // ---------------------------------------------------------------- HyperDeck Studio
  const hds = W + "hyperdeckstudio/techspecs/W-HDK-03";
  // Page : RS-422 « deck control » -> db9 (règle R9). HD Mini : HDMI 1 sortie (version non donnée), AC interne + jack 12 V verrouillé.
  const hdStudio = (modele, rate, o) => add(modele, "enregistreur", hds, true, tout(
    [p("SDI In", "bnc", rate, "in")], serie("SDI Out", o.mini ? 1 : 2, "bnc", rate, "out"),
    o.mini ? [] : [p("SDI Monitor Out", "bnc", rate, "out")],
    o.mini ? [p("HDMI Out", "hdmi-a", H14, "out")] : [p("HDMI In", "hdmi-a", H20, "in"), p("HDMI Out", "hdmi-a", H20, "out"), p("Casque", "jack-6-35-trs", ["audio-casque"], "out")],
    o.tcXlr ? tcXlr() : tcBnc(), [refIn(), refOut()],
    o.mini ? [rs422("RS-422 In", "in")] : [rs422("RS-422 In", "in"), rs422("RS-422 Out", "out")],
    [eth(o.eth10 ? E10 : E1), usbc("USB-C Computer", o.usb), usbc("USB-C Expansion", o.usb)],
    ac(o.alim || 1), [o.mini ? dc12("Alimentation 12 V (jack baril verrouillé)") : dcXlr()]));
  hdStudio("HyperDeck Studio 4K Pro", S12, { tcXlr: true, eth10: true, usb: U32, alim: 2 });
  hdStudio("HyperDeck Studio HD Pro", S6, { tcXlr: true, usb: U3 });
  hdStudio("HyperDeck Studio HD Plus", S6, { usb: U3 });
  hdStudio("HyperDeck Studio HD Mini", S3, { mini: true, usb: U3 });

  // ---------------------------------------------------------------- HyperDeck Extreme
  // Page : vidéo analogique (3 BNC composante + 1 BNC composite) modélisée sans signal (pas de signal vidéo analogique dans les références) ;
  // Ethernet et référence : 1 chacun (nombre non donné).
  const hdx = W + "hyperdeckextreme/techspecs";
  const extremeDeck = (modele, nbIn, nbOutA) => add(modele, "enregistreur", hdx, true, tout(
    [p("Analog Video In Y", "bnc", [], "in"), p("Analog Video In Pb", "bnc", [], "in"), p("Analog Video In Pr", "bnc", [], "in"), p("Analog Video In Composite", "bnc", [], "in")],
    serie("SDI In", nbIn, "bnc", S12, "in"), serie("SDI Out 12G", nbOutA, "bnc", S12, "out"), [p("SDI Monitor Out", "bnc", S3, "out")],
    [p("HDMI In", "hdmi-a", H20, "in"), p("HDMI Out", "hdmi-a", H20, "out")],
    audio("Audio In XLR", 4, "xlr3-f", "in"), serie("Audio In RCA", 2, "rca", ["audio-ligne-asym"], "in"),
    tcXlr(), [refIn(), rs422("RS-422 In", "in"), rs422("RS-422 Out", "out"), eth(E10), usbc("USB-C Recording", U32), usbc("USB-C Computer", U2)],
    ac(1), [dcXlr()]));
  extremeDeck("HyperDeck Extreme 4K HDR", 1, 2);
  extremeDeck("HyperDeck Extreme 8K HDR", 4, 4);
  add("HyperDeck Extreme Control", "controleur", hdx, true, tout(
    serie("RS-422 Out", 8, "db9", ["serie-rs422"], "out"),
    [refIn(), refOut(), eth(E1), usbc("USB-C", U2)], ac(1), [dcXlr()]));

  // HyperDeck Shuttle (page techspecs lue) : Shuttle HD = HDMI in/out, Ethernet 1G, 2 USB-C 3.0, 12 V verrouillé.
  // Shuttle 4K Pro : SDI 1 in / 1 loop / 2 out / 1 monitor, HDMI 2.0 in / out / monitor, casque, ref BNC, RS-422 in, Ethernet 10G,
  // 3 USB-C 3.1 Gen 1 (enregistrement, mises à jour, expansion), 12 V verrouillé. Le slot M.2 interne n'est pas un port.
  const shut = W + "hyperdeckshuttle/techspecs";
  // Shuttle 4K Pro : verifie:false, le débit de la sortie SDI monitor n'est pas donné (3G supposé).

  add("HyperDeck Shuttle HD", "enregistreur", shut, true, [
    p("HDMI In", "hdmi-a", H14, "in"), p("HDMI Out", "hdmi-a", H14, "out"), eth(E1),
    usbc("USB-C Recording", U3), usbc("USB-C Expansion", U3), dc12("Alimentation 12 V (jack baril verrouillé)")], 0);
  for(const m of ["HyperDeck Shuttle 4K Pro", "HyperDeck Shuttle 4K Pro 2TB"]) add(m, "enregistreur", shut, false, tout(
    [p("SDI In", "bnc", S12, "in"), p("SDI Loop Out", "bnc", S12, "out")], serie("SDI Out", 2, "bnc", S12, "out"), [p("SDI Monitor Out", "bnc", S3, "out"),
     p("HDMI In", "hdmi-a", H20, "in"), p("HDMI Out", "hdmi-a", H20, "out"), p("HDMI Monitor Out", "hdmi-a", H20, "out"),
     p("Casque", "jack-6-35-trs", ["audio-casque"], "out"), refIn(), refOut(), rs422("RS-422 In", "in"), eth(E10),
     usbc("USB-C Recording", ["usb-2", "usb-3-0"]), usbc("USB-C Updates", U2), usbc("USB-C Expansion", ["usb-2", "usb-3-0"]),
     dc12("Alimentation 12 V (jack baril verrouillé)")]), 0);

  // ---------------------------------------------------------------- Streaming / ATEM Streaming Bridge
  const strm = W + "blackmagicwebpresenter/techspecs/W-WPR-01";
  const encoder = (modele) => add(modele, "encodeur-decodeur", strm, true, tout(
    [p("SDI In", "bnc", S12, "in"), p("SDI Loop Out", "bnc", S12, "out"), p("SDI Monitor Out", "bnc", S12, "out"),
     p("HDMI Monitor Out", "hdmi-a", H14, "out"), usbc("USB-C Webcam Out", U3), eth()], ac(1), [dcXlr()]));
  encoder("Streaming Encoder HD");
  encoder("Streaming Encoder 4K");
  add("Streaming Decoder 4K", "encodeur-decodeur", strm, true, tout(
    [p("Ref In", "bnc", S12.concat(REF), "in"), p("SDI Out", "bnc", S12, "out"), p("Ref Out", "bnc", REF, "out"),
     p("HDMI Out", "hdmi-a", H20, "out"), usbc("USB-C Webcam Out", U3), eth()], ac(1), [dcXlr()]));
  // Page : entrée SDI 3G décrite comme référence ; alimentation 12 V universelle (dc-verrouillage, règle R9).
  add("ATEM Streaming Bridge", "encodeur-decodeur", strm, true, tout(
    [p("SDI In (ref)", "bnc", S3.concat(REF), "in")], serie("SDI Out", 2, "bnc", S3, "out"),
    [p("HDMI Out", "hdmi-a", H14, "out"), eth(), usbc("USB-C", U2), dc12("Alimentation 12 V")]), 0);

  // ---------------------------------------------------------------- Studio Camera
  const cam = W + "blackmagicstudiocamera/techspecs/W-CIN-18";
  // Page : SDI 1 in / 1 out (12G), HDMI 2.0 out, 3,5 mm stéréo (timecode), TRRS casque, 2 USB-C 3.1 Gen 1, 12 V jack baril verrouillé.
  // 6K Pro et 4K Pro G2 : 2 XLR micro/ligne, talkback XLR5, Ethernet 10G (PoE type 4), 12 V XLR 4 broches.
  const studio = (modele, pro) => add(modele, "camera", cam, true, tout(
    [p("SDI In", "bnc", S12, "in"), p("SDI Out", "bnc", S12, "out"), p("HDMI Out", "hdmi-a", H20, "out")],
    pro ? audio("Audio In XLR", 2, "xlr3-f", "in", MIC) : [],
    [p("Audio / Timecode In", "mini-jack-3-5-trs", ["audio-ligne-asym", "timecode-ltc"], "in")],
    pro ? [p("Talkback", "xlr5-f", ["intercom-4w"], "io")] : [],
    [p("Casque / Micro", "mini-jack-3-5-trrs", ["audio-casque"], "out")],
    pro ? [eth(E10.concat(["poe-bt4"]))] : [],
    serie("USB-C", 2, "usb-c", U3, "io"),
    [dc12("Alimentation 12 V (jack baril verrouillé)")], pro ? [dcXlr()] : []), 0);
  studio("Studio Camera 6K Pro", true);
  studio("Studio Camera 4K Pro G2", true);
  studio("Studio Camera 4K Plus G2", false);

  // URSA Broadcast G2 (page techspecs lue) : SDI 1 in / 1 out / 1 monitor (12G), 2 XLR micro / ligne / AES, référence-timecode (un BNC),
  // USB-C 3.1 Gen 2 + USB-C mises à jour, XLR 4 broches 12 V, casque 3,5 mm. Non modélisés : LANC 2,5 mm, connecteur d'objectif Hirose 12 broches,
  // Molex 12 broches sous la batterie : verifie:false.
  add("URSA Broadcast G2", "camera", W + "blackmagicursabroadcast/techspecs", false, tout(
    [p("SDI In", "bnc", S12, "in"), p("SDI Out", "bnc", S12, "out"), p("SDI Monitor Out", "bnc", S12, "out")],
    serie("Audio In XLR", 2, "xlr3-f", MIC.concat(["aes3"]), "in"), [p("Ref / Timecode In", "bnc", REF.concat(["timecode-ltc"]), "in"),
    usbc("USB-C Recording", U32), usbc("USB-C Updates", U2), p("Casque / Micro", "mini-jack-3-5-trrs", ["audio-casque"], "out"), dcXlr()]), 0);

  // ---------------------------------------------------------------- PYXIS
  // Page : référence Tri-Sync / Black Burst + timecode (« 1 jeu » : un BNC modélisé pour chacun, règle R9).
  const pyx = W + "blackmagicpyxis/techspecs";
  const pyxis = (modele, k12) => add(modele, "camera", pyx, true, [
    p("SDI Out", "bnc", S12, "out"), refIn(), p("Timecode In", "bnc", ["timecode-ltc"], "in"), usbc("USB-C Viewfinder", U3), p("Micro XLR In", "mini-xlr-3", MIC, "in"),
    p("Audio In stéréo", "mini-jack-3-5-trs", ["audio-ligne-asym"], "in"), p("Casque", "mini-jack-3-5-trs", ["audio-casque"], "out"),
    usbc("USB-C Computer", U3), usbc("USB-C Media", k12 ? U32 : U3),
    eth(k12 ? E10 : E1), dc12("Alimentation DC (Lemo 2 broches)")], 0);
  for(const [m, k12] of [["PYXIS 6K", 0], ["PYXIS 6K EF", 0], ["PYXIS 6K PL", 0], ["PYXIS 12K", 1], ["PYXIS 12K EF", 1], ["PYXIS 12K PL", 1]]) pyxis(m, k12);

  // ---------------------------------------------------------------- Mini Converters
  const mc = W + "miniconverters/techspecs";
  // Page : alimentation « +12 V universelle » sans connecteur nommé, USB sans type, vidéo analogique non modélisée.
  const conv = (modele, ports, ok) => add(modele, "convertisseur", mc, !!ok, ports.concat([dc12("Alimentation 12 V")]), 0);
  const altIn = (rate) => [p("SDI In", "bnc", rate, "in"), p("SDI In ALT", "bnc", rate, "in")];
  conv("Mini Converter SDI to HDMI 6G", tout(altIn(S6), [p("SDI Loop Out", "bnc", S6, "out"), p("HDMI Out", "hdmi-a", H20, "out")],
    audio("Audio Out", 2, "jack-6-35-trs", "out"), aes("Audio AES Out", 1, "jack-6-35-trs", "out")));
  conv("Mini Converter HDMI to SDI 6G", tout([p("HDMI In", "hdmi-a", H20, "in")], serie("SDI Out", 2, "bnc", S6, "out"),
    audio("Audio In", 2, "jack-6-35-trs", "in"), aes("Audio AES In", 1, "jack-6-35-trs", "in")));
  conv("Mini Converter SDI to Audio 4K", tout(altIn(S6), [p("SDI Loop Out", "bnc", S6, "out")],
    audio("Audio Out", 4, "jack-6-35-trs", "out"), aes("Audio AES Out", 4, "jack-6-35-trs", "out")));
  conv("Mini Converter Audio to SDI 4K", tout(altIn(S6), [p("SDI Out", "bnc", S6, "out")],
    audio("Audio In", 4, "jack-6-35-trs", "in"), aes("Audio AES In", 4, "jack-6-35-trs", "in")));
  conv("Mini Converter SDI to Analog 4K", tout(altIn(S6), [p("SDI Loop Out", "bnc", S6, "out")],
    audio("Audio Out", 2, "jack-6-35-trs", "out"), aes("Audio AES Out", 1, "jack-6-35-trs", "out")));
  conv("Mini Converter SDI Distribution 4K", tout([p("SDI In", "bnc", S6, "in")], serie("SDI Out", 8, "bnc", S6, "out")), true);
  conv("Mini Converter SDI to Audio", tout(altIn(S3), [p("SDI Loop Out", "bnc", S3, "out")],
    audio("Audio Out", 4, "jack-6-35-trs", "out"), aes("Audio AES Out", 4, "jack-6-35-trs", "out")));
  conv("Mini Converter Audio to SDI", tout(altIn(S3), [p("SDI Out", "bnc", S3, "out")],
    audio("Audio In", 4, "jack-6-35-trs", "in"), aes("Audio AES In", 4, "jack-6-35-trs", "in")));
  conv("Mini Converter SDI to Analog", tout(altIn(S3), [p("SDI Loop Out", "bnc", S3, "out")],
    audio("Audio Out", 2, "jack-6-35-trs", "out"), aes("Audio AES Out", 1, "jack-6-35-trs", "out")));
  conv("Mini Converter Analog to SDI", tout(serie("SDI Out", 2, "bnc", S3, "out"),
    audio("Audio In", 2, "jack-6-35-trs", "in"), aes("Audio AES In", 1, "jack-6-35-trs", "in")));
  conv("Mini Converter Optical Fiber 12G", [p("SDI In", "bnc", S12, "in"), p("SDI Out", "bnc", S12, "out"),
    p("Fibre (SFP)", "sfp", S12.concat(["fibre-video-sm"]), "io")]);
  conv("Mini Converter Sync Generator", serie("Ref Out", 6, "bnc", REF, "out"));
  conv("Mini Converter SDI Distribution", tout([p("SDI In", "bnc", S3, "in")], serie("SDI Out", 8, "bnc", S3, "out")), true);
  conv("Mini Converter UpDownCross HD", tout([p("SDI In", "bnc", S3, "in"), refIn(), p("HDMI In", "hdmi-a", H14, "in")],
    serie("SDI Out", 3, "bnc", S3, "out"), [p("HDMI Out", "hdmi-a", H14, "out")]));

  // ---------------------------------------------------------------- Teranex Mini
  const tm = W + "teranexmini/techspecs";
  // Page : alimentation C14 interne confirmée ; Ethernet et USB (« USB ou Ethernet », sans type) non modélisés ;
  // vidéo analogique non modélisée ; nombre de connecteurs audio supposé 2 XLR analogiques + 2 XLR AES : verifie:false.
  const teranex = (modele, ports, ok) => add(modele, "convertisseur", tm, !!ok, ports.concat(ac(1)), 0);
  const xlrIn = () => tout(audio("Audio In XLR", 2, "xlr3-f", "in"), aes("Audio AES In XLR", 2, "xlr3-f", "in"));
  const xlrOut = () => tout(audio("Audio Out XLR", 2, "xlr3-m", "out"), aes("Audio AES Out XLR", 2, "xlr3-m", "out"));
  teranex("Teranex Mini SDI to HDMI 12G", tout([p("SDI In", "bnc", S12, "in"), p("SDI Loop Out", "bnc", S12, "out"), p("HDMI Out", "hdmi-a", H20, "out")], xlrOut()));
  teranex("Teranex Mini HDMI to SDI 12G", tout([p("HDMI In", "hdmi-a", H20, "in")], serie("SDI Out", 2, "bnc", S12, "out"), xlrIn()));
  teranex("Teranex Mini SDI to Analog 12G", tout([p("SDI In", "bnc", S12, "in"), p("SDI Loop Out", "bnc", S12, "out")], xlrOut()));
  teranex("Teranex Mini Analog to SDI 12G", tout(serie("SDI Out", 2, "bnc", S12, "out"), xlrIn()));
  teranex("Teranex Mini SDI to Audio 12G", tout([p("SDI In", "bnc", S12, "in"), p("SDI Loop Out", "bnc", S12, "out")], xlrOut(),
    serie("Audio Out RCA", 2, "rca", ["audio-ligne-asym"], "out"), [p("S/PDIF Out", "toslink", ["spdif-optique"], "out")]));
  teranex("Teranex Mini Audio to SDI 12G", tout([p("SDI In", "bnc", S12, "in"), p("SDI Out", "bnc", S12, "out")], xlrIn(),
    serie("Audio In RCA", 2, "rca", ["audio-ligne-asym"], "in"), [p("S/PDIF In", "toslink", ["spdif-optique"], "in")]));
  teranex("Teranex Mini Optical to HDMI 12G", tout([p("SDI In", "bnc", S12, "in"), p("Fibre (SFP)", "sfp", S12.concat(["fibre-video-sm"]), "io"),
    p("HDMI Out", "hdmi-a", H20, "out")], xlrOut()));
  teranex("Teranex Mini HDMI to Optical 12G", tout([p("HDMI In", "hdmi-a", H20, "in"), p("SDI Out", "bnc", S12, "out"),
    p("Fibre (SFP)", "sfp", S12.concat(["fibre-video-sm"]), "io")], xlrIn()));
  teranex("Teranex Mini SDI Distribution 12G", tout([p("SDI In", "bnc", S12, "in")], serie("SDI Out", 8, "bnc", S12, "out")), true);
  teranex("Teranex Mini 12G-SDI to Quad SDI", tout([p("SDI In", "bnc", S12, "in"), p("SDI Loop Out", "bnc", S12, "out")], serie("SDI Out", 4, "bnc", S3, "out")), true);
  teranex("Teranex Mini Quad SDI to 12G-SDI", tout(serie("SDI In", 4, "bnc", S12, "in"), serie("SDI Out", 2, "bnc", S12, "out")), true);
  teranex("Teranex Mini IP Video 12G", [p("SDI In", "bnc", S12, "in"), p("SDI Out 1", "bnc", S12, "out"), p("SDI Out 2", "bnc", S12, "out"),
    eth(E1, "Ethernet 1G"), p("Ethernet 10G (SFP+)", "sfp-plus", ["eth-10g"], "io")]);

  // ---------------------------------------------------------------- Micro Converters
  const mcr = W + "microconverters/techspecs";
  // verifie:false : modèles 3G (version HDMI non donnée par la page, hdmi-1-4 est une hypothèse), BiDirectional (le nombre de sorties SDI n'est pas donné,
  // 1 supposé), variantes wPSU (le connecteur du bloc +5 V n'est pas nommé, alimentation modélisée par l'USB-C).
  const microPort = () => p("USB-C (alimentation)", "usb-c", ["usb-2", "alim-dc-5v"], "io");
  const micro = (modele, verifie, ports) => add(modele, "convertisseur", mcr, verifie, ports.concat([microPort()]), 0);
  const MS = (g) => g ? S12 : S3;
  const MH = (g) => g ? H20 : H14;
  for(const [g, suff] of [[1, "12G"], [0, "3G"]]){
    for(const psu of [false, true]){
      const w = psu ? " wPSU" : "";
      const fiable = !!g && !psu; // true seulement : 12G, sans PSU, tous débits et ports donnés par la page
      micro("Micro Converter SDI to HDMI " + suff + w, fiable, [p("SDI In", "bnc", MS(g), "in"), p("SDI Loop Out", "bnc", MS(g), "out"), p("HDMI Out", "hdmi-a", MH(g), "out")]);
      micro("Micro Converter HDMI to SDI " + suff + w, fiable, [p("HDMI In", "hdmi-a", MH(g), "in"), p("SDI Out 1", "bnc", MS(g), "out"), p("SDI Out 2", "bnc", MS(g), "out")]);
      micro("Micro Converter BiDirectional SDI/HDMI " + suff + w, false, [p("SDI In", "bnc", MS(g), "in"), p("SDI Out", "bnc", MS(g), "out"), p("HDMI In", "hdmi-a", MH(g), "in"), p("HDMI Out", "hdmi-a", MH(g), "out")]);
    }
  }

  // ---------------------------------------------------------------- DeckLink
  const dl = W + "decklink/techspecs";
  // Page lue pour ces 11 modèles ; connecteurs SDI non nommés (BNC supposé) sauf Quad 2 / Duo 2 Mini (mini DIN)
  // et 8K Pro Mini (micro BNC) ; vidéo analogique et AES non modélisés ; le slot PCIe est un port sans signal.
  const card = (modele, verifie, ports) => add(modele, "convertisseur", dl, verifie, ports.concat([pcie()]), 0);
  card("DeckLink Quad HDMI Recorder", true, serie("HDMI In", 4, "hdmi-a", ["hdmi-1-4", "hdmi-2-0"], "in"));
  card("DeckLink 8K Pro G2", true, tout(serie("SDI", 4, "bnc", S12, "io"), [p("HDMI In", "hdmi-a", ["hdmi-2-0", "hdmi-2-1"], "in"),
    p("HDMI Out", "hdmi-a", ["hdmi-2-0", "hdmi-2-1"], "out"), refIn(), rs422("RS-422 Out", "out")]));
  card("DeckLink 8K Pro Mini", false, tout(serie("SDI", 4, "din-1-0-2-3", S12, "io"), [p("Ref In", "din-1-0-2-3", REF, "in")]));
  card("DeckLink 4K Extreme 12G", false, tout(serie("SDI In", 2, "bnc", S12, "in"), serie("SDI Out", 2, "bnc", S12, "out"),
    [p("HDMI In", "hdmi-a", H20, "in"), p("HDMI Out", "hdmi-a", H20, "out")],
    audio("Audio In XLR", 2, "xlr3-f", "in"), audio("Audio Out XLR", 2, "xlr3-m", "out"), [refIn(), rs422("RS-422")]));
  card("DeckLink Studio 4K", false, tout([p("SDI In", "bnc", S6, "in"), p("SDI Out", "bnc", S6, "out"), p("HDMI In", "hdmi-a", H14, "in"),
    p("HDMI Out", "hdmi-a", H14, "out")], audio("Audio In", 4, "jack-6-35-trs", "in"), audio("Audio Out", 4, "jack-6-35-trs", "out"), [refIn()]));
  card("DeckLink SDI 4K", false, [p("SDI In", "bnc", S6, "in"), p("SDI Out", "bnc", S6, "out"), refIn()]);
  card("DeckLink Quad 2", true, tout(serie("SDI", 8, "din-1-0-2-3", S3, "io"), [p("Ref In", "din-1-0-2-3", REF, "in")]));
  card("DeckLink Duo 2", true, tout(serie("SDI", 4, "bnc", S3, "io"), [refIn()]));
  card("DeckLink Duo 2 Mini", true, tout(serie("SDI", 4, "din-1-0-2-3", S3, "io"), [p("Ref In", "din-1-0-2-3", REF, "in")]));
  card("DeckLink Mini Recorder 4K", false, [p("SDI In", "bnc", S6, "in"), p("HDMI In", "hdmi-a", H20, "in")]);
  card("DeckLink Mini Monitor 4K", false, [p("SDI Out", "bnc", S6, "out"), p("HDMI Out", "hdmi-a", H20, "out")]);

  // ---------------------------------------------------------------- UltraStudio
  const us = W + "ultrastudio/techspecs";
  const thunderbolt = () => p("Thunderbolt 3", "usb-c", ["usb-4"], "io");
  // Express Recorder / Monitor 3G : un SDI, un HDMI 2.0, USB-C (ordinateur + alimentation).
  add("UltraStudio Express Recorder 3G", "convertisseur", us, true, [
    p("SDI In", "bnc", S3, "in"), p("HDMI In", "hdmi-a", H20, "in"), p("USB-C", "usb-c", ["usb-4"], "io")], 0);
  add("UltraStudio Express Monitor 3G", "convertisseur", us, true, [
    p("SDI Out", "bnc", S3, "out"), p("HDMI Out", "hdmi-a", H20, "out"), p("USB-C", "usb-c", ["usb-4"], "io")], 0);
  // Les trois suivants : vidéo analogique / AES non modélisés, type des connecteurs SDI et RS-422 supposés.
  add("UltraStudio Express HD", "convertisseur", us, false, tout(
    [p("SDI In", "bnc", S3, "in")], serie("SDI Out", 2, "bnc", S3, "out"),
    [p("HDMI Out", "hdmi-a", H14, "out")], audio("Audio In", 2, "jack-6-35-trs", "in"), [refIn(), rs422(), p("USB-C", "usb-c", ["usb-4"], "io")]), 0);
  add("UltraStudio 4K Mini", "convertisseur", us, false, tout(
    [p("SDI In", "bnc", S12, "in")], serie("SDI Out", 2, "bnc", S12, "out"), [p("SDI Loop Out", "bnc", S12, "out")],
    [p("HDMI In", "hdmi-a", H20, "in"), p("HDMI Out", "hdmi-a", H20, "out"), p("Micro XLR", "xlr3-f", MIC, "in")],
    audio("Audio In", 2, "jack-6-35-trs", "in"), audio("Audio Out", 2, "jack-6-35-trs", "out"),
    [refIn(), rs422(), usbc("USB-C", U3), thunderbolt()], ac(1)), 0);
  add("UltraStudio 4K Extreme 3", "convertisseur", us, false, tout(
    serie("SDI In", 2, "bnc", S12, "in"), [p("SDI In 3", "bnc", S6, "in"), p("SDI In 4", "bnc", S6, "in")],
    serie("SDI Out", 2, "bnc", S12, "out"), [p("SDI Out 3", "bnc", S6, "out"), p("SDI Out 4", "bnc", S6, "out")],
    [p("HDMI In", "hdmi-a", H20, "in"), p("HDMI Out", "hdmi-a", H20, "out"), p("Micro XLR", "xlr3-f", MIC, "in")],
    audio("Audio In XLR", 4, "xlr3-f", "in"), serie("Audio In RCA", 2, "rca", ["audio-ligne-asym"], "in"), audio("Audio Out XLR", 4, "xlr3-m", "out"),
    tcXlr(), [refIn(), refOut()], serie("RS-422", 2, "db9", ["serie-rs422"], "io"), [thunderbolt(), pcie()], ac(2)), 0);
})();

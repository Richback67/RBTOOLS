"use strict";
// Appareils audio et intercom : consoles, racks d'E/S, amplis, enceintes, liaisons HF, intercom. Chargé après references.js (qui crée CB_ORIGINE),
// sans dépendre de base.js (l éditeur charge base.js avant les données, tests.html après) : aides locales. Domaines des catégories : audio, intercom.
// Règle des sources : `source` est la page effectivement lue pour ce modèle pendant ce travail (page produit / spécifications constructeur, ou fiche
// revendeur Markertek) ; les noms de modèles viennent de ces pages. Yamaha : pages « /business/audio/products/.../specs.html ».
// verifie:true  = chaque port de la fiche est donné par la page, aux inférences documentées près (règles R10) :
//   « XLR-3-31 » -> xlr3-f (entrée), « XLR-3-32 » -> xlr3-m (sortie) ; combo XLR / TRS -> xlr3-f ; « AC inlet / V-Lock type » ou « AC 100-240 V » -> iec-c14 ;
//   « etherCON » -> ethercon ; « RJ-45 » -> rj45 ; « Dante 1000BASE-T » -> ['eth-1g','dante'] (primaire et secondaire = deux ports) ;
//   « 4-point speakON » -> speakon-nl4 ; « Stereo Phone Jack (TRS) » -> jack-6-35-trs ; « DIN 5P » -> midi-din5 ; « USB A / B / C » nommés -> usb-a / usb-b / usb-c ;
//   « Micro USB » -> usb-micro-b ; un connecteur nommé une fois sans nombre = 1 ; « GPI 5 in / 5 out » sur D-sub 15 -> un port db15 en io.
// Ports omis car sans connecteur de référence ou sans signal modélisable : slots d'extension (MY / PY / HY / carte d'E/S), bornes à vis des enceintes (5XT),
//   bornes « binding post » (PX), micro col de cygne Tuchel (HMS-4X). Les antennes BNC des récepteurs HF n'ont pas de signal de référence (signaux vides).
// verifie:false = au moins un port, un nombre, un connecteur ou une alimentation n'est pas donné par la page (commentaire de chaque fiche).
//   Pour Allen & Heath, DiGiCo, Midas, Sennheiser, Riedel et Clear-Com les pages lues sont des pages produit sans table de connecteurs complète :
//   seuls les ports confirmés sont modélisés, avec le type de connecteur supposé quand il est commenté.
// Signaux ajoutés dans references.js pour ces fiches : aes50, ultranet, ydif, slink (famille aes), milan-avb (famille avb), alim-dc-15v.
// Le poids et la hauteur en U ne sont pas renseignés (les pages lues ne les donnent pas) ; u vaut 0.
(function(){
  // Même règle que CB.slug (R15) : sans accents, « + » -> « plus ».
  const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const p = (nom, connecteur, signaux, sens) => ({ id: slug(nom), nom, connecteur, signaux, sens });
  const serie = (prefixe, nb, connecteur, signaux, sens) => {
    const r = [];
    for(let i = 1; i <= nb; i++) r.push(p(prefixe + " " + i, connecteur, signaux.slice(), sens));
    return r;
  };
  const tout = (...l) => [].concat(...l);

  const MIC = ["audio-micro", "audio-ligne-sym"];
  const LIGNE = ["audio-ligne-sym"];
  const AES = ["aes3"];
  const WC = ["wordclock"];
  const MIDI = ["midi"];
  const GPIO = ["gpio"];
  const HP = ["audio-hp"];
  const DANTE = ["eth-1g", "dante"];
  const danteRj = () => [p("Dante Primary", "rj45", DANTE, "io"), p("Dante Secondary", "rj45", DANTE, "io")];

  const liste = CB_ORIGINE.appareils;
  const add = (marque, prefixe, modele, categorie, source, verifie, ports) => {
    liste.push({ id: prefixe + "." + slug(modele), marque, modele, categorie, u: 0, source, verifie, ports });
  };

  // ================================================================= Yamaha : consoles et racks d'E/S
  const YM = "https://usa.yamaha.com/business/audio/products/";
  const ym = (modele, categorie, url, verifie, ports) => add("Yamaha", "yamaha", modele, categorie, YM + url, verifie, ports);
  const xlrIn = (pre, n, sig) => serie(pre, n, "xlr3-f", sig || MIC, "in");
  const xlrOut = (pre, n) => serie(pre, n, "xlr3-m", LIGNE, "out");
  const danteEc = () => [p("Dante Primary", "ethercon", DANTE, "io"), p("Dante Secondary", "ethercon", DANTE, "io")];
  const wc = () => [p("Word Clock In", "bnc", WC, "in"), p("Word Clock Out", "bnc", WC, "out")];
  const midi = () => [p("MIDI In", "midi-din5", MIDI, "in"), p("MIDI Out", "midi-din5", MIDI, "out")];
  const gpi = () => p("GPI (5 in / 5 out)", "db15", GPIO, "io");
  const netYm = () => p("Network", "rj45", ["eth-100"], "io");
  const phones = () => p("Phones", "jack-6-35-trs", ["audio-casque"], "out");
  const lamp = (n) => serie("Lamp", n, "xlr4-f", ["alim-dc-12v"], "out");
  const usbHost = () => p("USB Host", "usb-a", ["usb-2"], "io");
  const acV = () => p("AC In (V-Lock)", "iec-c14", ["alim-230-10a"], "in");

  // QL : slots MY (Mini-YGDAI) omis, aucun connecteur de référence. AC « V-Lock type » -> iec-c14 (inférence documentée).
  const ql = (modele, nIn, nOut, nLamp) => ym(modele, "console-audio", "mixers/ql-series/specs.html", true, tout(
    xlrIn("Input", nIn), xlrOut("Omni Out", nOut), [p("Digital Out (AES/EBU)", "xlr3-m", AES, "out")], danteEc(), wc(), midi(), [gpi(), netYm(), usbHost(), phones()],
    lamp(nLamp), [acV()]));
  ql("QL5", 32, 16, 2);
  ql("QL1", 16, 8, 1);
  // CL : entrées OMNI IN 1-8 + TALKBACK (XLR3-31), 3 slots MY omis, meter bridge DB9 femelle sur CL3 / CL1 seulement.
  const cl = (modele, nLamp, bridge) => ym(modele, "console-audio", "mixers/cl-series/specs.html", true, tout(
    xlrIn("Omni In", 8), [p("Talkback In", "xlr3-f", MIC, "in")], xlrOut("Omni Out", 8), [p("Digital Out (AES/EBU)", "xlr3-m", AES, "out")], danteEc(), wc(), midi(),
    [gpi(), netYm(), usbHost(), phones()], lamp(nLamp), bridge ? [p("Meter Bridge", "db9", ["gpio"], "out")] : [], [acV()]));
  cl("CL5", 3, false);
  cl("CL3", 2, true);
  cl("CL1", 1, true);
  // TF : entrées combo XLR/TRS -> xlr3-f (commentaire) ; ST IN RCA ; sorties 9-16 du TF-Rack en TRS ; USB B audio 34 canaux.
  const tfAlim = () => p("AC In", "iec-c14", ["alim-230-10a"], "in");
  const tfCommun = () => [p("USB To Host (B)", "usb-b", ["usb-2"], "io"), p("USB (A, iPad / mémoire)", "usb-a", ["usb-2"], "io"), p("Network", "rj45", ["eth-100"], "io"),
    p("Foot SW", "jack-6-35-ts", GPIO, "in"), phones()];
  const tf = (modele, nIn) => ym(modele, "console-audio", "mixers/tf/specs.html", true, tout(
    xlrIn("Input", nIn), serie("ST In", 2, "rca", ["audio-ligne-asym"], "in"), xlrOut("Omni Out", 16), tfCommun(), [tfAlim()]));
  tf("TF5", 32); tf("TF3", 24); tf("TF1", 16);
  ym("TF-Rack", "console-audio", "mixers/tf-rack/specs.html", true, tout(
    xlrIn("Input", 16), [p("ST In", "rca", ["audio-ligne-asym"], "in")], xlrOut("Omni Out", 8), [9,10,11,12,13,14,15,16].map(n => p("Omni Out " + n + " (TRS)", "jack-6-35-trs", LIGNE, "out")),
    tfCommun(), [tfAlim()]));
  // DM3 : 16 entrées = 12 XLR + 4 combo XLR/TRS ; sortie 8 XLR ; DC 24 V sur XLR 4 broches (genre non précisé : verifie:false).
  const dm3 = (modele, dante) => ym(modele, "console-audio", "mixers/dm3/specs.html", false, tout(
    xlrIn("Input", 16), xlrOut("Output", 8), dante ? danteEc() : [], [p("Network", "rj45", ["eth-100"], "io"), p("USB To Host (B)", "usb-b", ["usb-2"], "io"),
    p("USB To Device (A)", "usb-a", ["usb-2"], "io"), phones(), p("DC In 24 V (XLR 4 broches)", "xlr4-m", ["alim-dc-24v"], "in")]));
  dm3("DM3", true); dm3("DM3 Standard", false);
  // Racks d'E/S R Series : AC « 100-240 V » sans connecteur -> iec-c14.
  ym("Rio3224-D3", "stagebox", "interfaces/r-series-adda-3/specs.html", true, tout(
    xlrIn("Input", 32), xlrOut("Output", 16), serie("AES/EBU Out", 4, "xlr3-m", AES, "out"), danteEc(), [p("Network", "rj45", ["eth-1g", "eth-100"], "io"), phones(), tfAlim()]));
  ym("Rio1608-D3", "stagebox", "interfaces/r-series-adda-3/specs.html", true, tout(
    xlrIn("Input", 16), xlrOut("Output", 8), danteEc(), [p("Network", "rj45", ["eth-1g", "eth-100"], "io"), phones(), tfAlim()]));
  // D2 : page « AES/EBU OUT 1-8 » pour le Rio3224-D2 seulement.
  ym("Rio3224-D2", "stagebox", "interfaces/r-series-adda-2/specs.html", true, tout(
    xlrIn("Input", 32), xlrOut("Output", 16), serie("AES/EBU Out", 8, "xlr3-m", AES, "out"), danteEc(), [tfAlim()]));
  ym("Rio1608-D2", "stagebox", "interfaces/r-series-adda-2/specs.html", true, tout(
    xlrIn("Input", 16), xlrOut("Output", 8), danteEc(), [tfAlim()]));
  ym("Tio1608-D2", "stagebox", "interfaces/tio1608-d2/specs.html", true, tout(
    xlrIn("Input", 16), xlrOut("Output", 8), danteEc(), [tfAlim()]));
  ym("RSio64-D", "interface-audio", "interfaces/rsio64-d/specs.html", true, tout(
    danteEc(), [p("Word Clock In", "bnc", WC, "in"), p("Ext DC Input 24 V (XLR-4-32)", "xlr4-m", ["alim-dc-24v"], "in"), tfAlim()]));
  // DM7 / DM5 : la page donne les nombres mais pas les connecteurs d'entrée / sortie (XLR supposé), ni celui de Dante / AES / USB To Device
  // (DM7 : USB-A supposé) : verifie:false. Slot PY omis (aucun connecteur de référence). AC « V-Lock type » -> iec-c14.
  const dmx = (modele, url, nIn, nOut, aesIn, aesOut, avecWc, nAc, usbDev) => ym(modele, "console-audio", url, false, tout(
    xlrIn("Input", nIn), xlrOut("Output", nOut),
    [p("Dante Primary", "ethercon", DANTE, "io"), p("Dante Secondary", "ethercon", DANTE, "io")],
    serie("AES/EBU In", aesIn, "xlr3-f", AES, "in"), serie("AES/EBU Out", aesOut, "xlr3-m", AES, "out"),
    avecWc ? wc() : [], [p("GPI (5 in / 5 out)", "db15", GPIO, "io"), p("Ethernet", "rj45", ["eth-100"], "io"), p("USB To Host (C)", "usb-c", ["usb-2"], "io")],
    serie("USB To Device", 2, usbDev, ["usb-2"], "io"), [phones()], serie("AC In (V-Lock)", nAc, "iec-c14", ["alim-230-10a"], "in")));
  dmx("DM7", "mixers/dm7/specs.html", 32, 16, 2, 2, true, 2, "usb-a");
  dmx("DM7 Compact", "mixers/dm7/specs.html", 16, 16, 0, 1, true, 2, "usb-a");
  dmx("DM5", "mixers/dm5/specs.html", 32, 16, 0, 0, false, 1, "usb-c");
  dmx("DM5 Compact", "mixers/dm5/specs.html", 16, 16, 0, 0, false, 1, "usb-c");

  // PX : 4 modèles, mêmes connecteurs. Bornes à vis (binding post) omises : aucun connecteur de référence, en parallèle des NL4.
  const px = (modele) => ym(modele, "amplificateur", "power-amplifiers/px-series/specs.html", true, tout(
    serie("Line Input XLR", 2, "xlr3-f", LIGNE, "in"), serie("Line Input TRS", 2, "jack-6-35-trs", LIGNE, "in"),
    serie("Speaker Out NL4", 2, "speakon-nl4", HP, "out"), serie("Speaker Out TS", 2, "jack-6-35-ts", HP, "out"),
    [p("USB (A)", "usb-a", ["usb-2"], "io"), p("AC In", "iec-c14", ["alim-230-10a"], "in")]));
  px("PX10"); px("PX8"); px("PX5"); px("PX3");

  // XMV : entrées Euroblock 6P x2, sorties bornier (barrier strip) x4 paires, contrôle Remote / Fault Euroblock 3P. Le port réseau « partagé avec Dante »
  // (RJ45 x1) est ambigu sur les modèles sans Dante : verifie:false. Puissance de la prise AC non donnée (alim-230-10a par convention).
  const xmv = (modele, dante) => ym(modele, "amplificateur", "power-amplifiers/xmv/specs.html", false, tout(
    serie("Input", 2, "euroblock", LIGNE, "in"), serie("Speaker Out", 4, "barrier-strip", HP, "out"),
    dante ? [p("Dante Primary", "rj45", DANTE, "io"), p("Dante Secondary", "rj45", DANTE, "io")] : [p("YDIF In", "rj45", ["ydif"], "in"), p("YDIF Out", "rj45", ["ydif"], "out")],
    [p("Remote / Fault Out", "euroblock", GPIO, "io"), p("AC In", "iec-c14", ["alim-230-10a"], "in")]));
  xmv("XMV4280-D", true); xmv("XMV4280", false); xmv("XMV4140-D", true); xmv("XMV4140", false);

  // MTX / MRX : Euroblock 5,08 mm. Tension / prise d'alimentation non lue sur la page : pas de port d'alimentation, verifie:false.
  // Ports DCP (RJ45, panneau de commande numérique Yamaha) : protocole non donné par la page, donc signaux vides (aucun signal de référence).
  const ydif = () => [p("YDIF In", "rj45", ["ydif"], "in"), p("YDIF Out", "rj45", ["ydif"], "out")];
  ym("MTX3", "processeur-audio", "processors/mtx/specs.html", false, tout(
    serie("Input", 8, "euroblock", MIC, "in"), serie("ST In", 2, "rca", ["audio-ligne-asym"], "in"), serie("Output", 8, "euroblock", LIGNE, "out"), ydif(),
    [p("GPI (8 in / 4 out)", "euroblock", GPIO, "io"), p("Remote RS-232C", "db9", ["serie-rs232"], "io"), p("DCP", "rj45", [], "io")]));
  ym("MTX5-D", "processeur-audio", "processors/mtx/specs.html", false, tout(
    serie("Input", 8, "euroblock", MIC, "in"), serie("ST In", 2, "rca", ["audio-ligne-asym"], "in"), serie("Output", 8, "euroblock", LIGNE, "out"), ydif(),
    danteRj(), [p("GPI (16 in / 8 out)", "euroblock", GPIO, "io"), p("Remote RS-232C", "db9", ["serie-rs232"], "io"), p("DCP", "rj45", [], "io")]));
  ym("MRX7-D", "processeur-audio", "processors/mrx7-d/specs.html", false, tout(
    serie("Input", 8, "euroblock", MIC, "in"), serie("ST In", 2, "rca", ["audio-ligne-asym"], "in"), serie("Output", 8, "euroblock", LIGNE, "out"), ydif(),
    danteRj(), [p("GPI (16 in / 8 out)", "euroblock", GPIO, "io"), p("Remote RS-232C", "db9", ["serie-rs232"], "io"), p("DCP", "rj45", [], "io")]));

  // ================================================================= Allen & Heath
  // Les pages constructeur lues sont des pages produit (liste de fonctions) : types de connecteur des entrées / sorties XLR et SLink (etherCON) supposés,
  // casque, réseau, MIDI, pédale, alimentation non donnés : verifie:false pour tout Allen & Heath.
  const AH = "https://www.allen-heath.com/hardware/";
  const ah = (modele, url, ports) => add("Allen & Heath", "allen-heath", modele, modele.startsWith("SQ") || modele.startsWith("Avantis") ? "console-audio" : "stagebox", AH + url, false, ports);
  const slink = (nom) => p(nom || "SLink", "ethercon", ["slink"], "io");
  const sq = (modele, url, nMic, nOut) => ah(modele, url, tout(
    xlrIn("Mic/Line In", nMic), [p("Talkback In", "xlr3-f", MIC, "in")], xlrOut("Line Out", nOut), serie("Line Out TRS", 2, "jack-6-35-trs", LIGNE, "out"),
    [p("AES Out", "xlr3-m", AES, "out"), slink()]));
  sq("SQ-5", "sq/sq-5/", 16, 12);
  sq("SQ-6", "sq/sq-6/", 24, 14);
  sq("SQ-7", "sq/sq-7/", 32, 16);
  // Avantis : « BNC Word Clock » (sens non précisé -> io), AES In 1 stéréo, AES Out 2 stéréo.
  const avantis = (modele, url) => ah(modele, url, tout(xlrIn("Input", 12), xlrOut("Output", 12), [p("AES In", "xlr3-f", AES, "in")], serie("AES Out", 2, "xlr3-m", AES, "out"),
    [slink(), p("Word Clock", "bnc", WC, "io")]));
  avantis("Avantis", "avantis/avantis/");
  avantis("Avantis Solo", "avantis/avantis-solo/");
  // Racks d'E/S : nombre de ports etherCON non confirmé (« locking EtherCon ports »).
  ah("DX168", "everything-i-o/dx168/", tout(xlrIn("Mic Input", 16), xlrOut("Line Output", 8), [slink("DX Link")]));
  ah("DX168-R", "everything-i-o/dx168-r/", tout(xlrIn("Mic Input", 16), xlrOut("Line Output", 8), [slink("DX Link 1"), slink("DX Link 2"), p("AC In", "iec-c14", ["alim-230-10a"], "in")]));
  ah("AB168", "everything-i-o/ab168/", tout(xlrIn("Mic Input", 16), xlrOut("Line Output", 8), [slink("dSNAKE")]));
  ah("DX012", "everything-i-o/dx012/", tout(serie("Output", 12, "xlr3-m", LIGNE, "out").map((q, i) => i >= 4 ? Object.assign(q, { signaux: LIGNE.concat(AES) }) : q), [slink("DX Link")]));

  // ================================================================= L-Acoustics : enceintes passives
  // « 4-point speakON » -> speakon-nl4. Connecteurs non étiquetés IN / LINK (« 2 x ») : deux ports io. Pas d'alimentation (passives).
  // Bornes à vis (5XT : IN/LINK 2 x 2-point) omises : aucun connecteur de référence.
  const LA = "https://www.l-acoustics.com/products/";
  const la = (modele, slugUrl, ports) => add("L-Acoustics", "l-acoustics", modele, "enceinte", LA + slugUrl + "/", true, ports);
  const laInLink = () => [p("IN", "speakon-nl4", HP, "in"), p("LINK", "speakon-nl4", HP, "out")];
  const laDeux = () => [p("speakON 1", "speakon-nl4", HP, "io"), p("speakON 2", "speakon-nl4", HP, "io")];
  la("X8", "x8", laInLink());
  la("X12", "x12", laInLink());
  la("X15 HiQ", "x15-hiq", laInLink());
  la("A15 Focus", "a15-focus", laInLink());
  la("A15 Wide", "a15-wide", laInLink());
  la("A10 Focus", "a10-focus", laDeux());
  la("A10 Wide", "a10-wide", laDeux());
  la("Kara II", "kara-ii", laDeux());
  la("SB18", "sb18", laDeux());
  la("KS28", "ks28", [p("speakON", "speakon-nl4", HP, "in")]);
  la("5XT", "5xt", laInLink());

  // ================================================================= d&b audiotechnik : amplificateurs
  // Ports CAN-Bus (RJ45, bus de contrôle d&b) : aucun signal de référence correspondant, donc signaux vides.
  // D80 : mains « powerCON-HC » (non référencé en signal : alim-230-32a supposé) -> verifie:false.
  const DB = "https://www.dbaudio.com/global/en/products/amplifiers/";
  add("d&b audiotechnik", "db", "D80", "amplificateur", DB + "d80/", false, tout(
    serie("Input Analog A", 4, "xlr3-f", LIGNE, "in").map((q, i) => Object.assign(q, { id: "input-analog-a" + (i + 1), nom: "Input Analog A" + (i + 1) })),
    [p("Input Digital D1/2", "xlr3-f", AES, "in"), p("Input Digital D3/4", "xlr3-f", AES, "in")],
    [1, 2, 3, 4].map(n => p("Analog Link A" + n, "xlr3-m", LIGNE, "out")), [p("Digital Link", "xlr3-m", AES, "out")],
    ["A", "B", "C", "D"].map(c => p("Speaker Out " + c, "speakon-nl4", HP, "out")), [p("Speaker Out 4 Channel", "speakon-nl8", HP, "out")],
    [p("CAN-Bus 1", "rj45", [], "io"), p("CAN-Bus 2", "rj45", [], "io"), p("Ethernet 1", "ethercon", ["eth-100"], "io"), p("Ethernet 2", "ethercon", ["eth-100"], "io"),
     p("Mains (powerCON-HC)", "powercon-hc", ["alim-230-32a"], "in")]));
  // D40 : la page cite NL8 sans l'associer clairement à une sortie ; 5 ports AVB (Milan) etherCON ; verifie:false.
  add("d&b audiotechnik", "db", "D40", "amplificateur", DB + "d40/", false, tout(
    [1, 2, 3, 4].map(n => p("Input Analog A" + n, "xlr3-f", LIGNE, "in")),
    [p("Input Digital D1/2", "xlr3-f", AES, "in"), p("Input Digital D3/4", "xlr3-f", AES, "in")],
    [1, 2, 3, 4].map(n => p("Analog Link A" + n, "xlr3-m", LIGNE, "out")), [p("Digital Link", "xlr3-m", AES, "out")],
    ["A", "B", "C", "D"].map(c => p("Speaker Out " + c, "speakon-nl4", HP, "out")),
    serie("Network Audio (Milan)", 5, "ethercon", ["eth-1g", "eth-100", "milan-avb"], "io"),
    [p("Ethernet 1", "rj45", ["eth-1g", "eth-100"], "io"), p("Ethernet 2", "rj45", ["eth-1g", "eth-100"], "io"), p("Mains (powerCON TRUE1 TOP)", "powercon-true1", ["alim-230-16a"], "in")]));

  // ================================================================= Midas
  // Pages produit : AES50 (RJ45 pour les racks, « CAT5 STP » pour les consoles), connecteur d'alimentation non nommé : verifie:false.
  const MI = "https://www.midasconsoles.com/en/products/";
  const AES50 = ["aes50"];
  const aes50 = (nom, conn) => p(nom, conn || "rj45", AES50, "io");
  const ultranet = () => p("Ultranet", "rj45", ["ultranet"], "out");
  add("Midas", "midas", "M32", "console-audio", MI + "0603-ADX", false, tout(xlrIn("Mic Input", 32), [aes50("AES50 A"), aes50("AES50 B"), ultranet(), p("USB", "usb-b", ["usb-2"], "io"), p("Ethernet", "rj45", ["eth-100"], "io")]));
  add("Midas", "midas", "M32R", "console-audio", MI + "0603-AEF", false, tout(xlrIn("Mic Input", 32), [aes50("AES50 A"), aes50("AES50 B"), ultranet(), p("USB", "usb-b", ["usb-2"], "io"), p("Ethernet", "rj45", ["eth-100"], "io")]));
  add("Midas", "midas", "M32C", "console-audio", MI + "0604-AAC", false, [aes50("AES50 A"), aes50("AES50 B"), ultranet(), p("USB", "usb-b", ["usb-2"], "io")]);
  add("Midas", "midas", "DL32", "stagebox", MI + "0606-ACR", false, tout(xlrIn("Mic Input", 32), xlrOut("Line Output", 16),
    [aes50("AES50 A"), aes50("AES50 B"), ultranet()], serie("ADAT Out", 2, "toslink", ["adat"], "out"), [p("MIDI In", "midi-din5", MIDI, "in"), p("MIDI Out", "midi-din5", MIDI, "out")]));
  add("Midas", "midas", "DL16", "stagebox", MI + "0606-ACJ", false, tout(xlrIn("Mic Input", 16), xlrOut("Line Output", 8),
    [aes50("AES50 A"), aes50("AES50 B"), ultranet()], serie("ADAT Out", 2, "toslink", ["adat"], "out"), [p("MIDI In", "midi-din5", MIDI, "in"), p("MIDI Out", "midi-din5", MIDI, "out")]));
  add("Midas", "midas", "DL251", "stagebox", MI + "0606-AAU", false, tout(xlrIn("Mic Input", 48), xlrOut("Line Output", 16),
    serie("AES50", 3, "ethercon", AES50, "io"), [p("MIDI In", "midi-din5", MIDI, "in"), p("MIDI Out", "midi-din5", MIDI, "out"), p("MIDI Thru", "midi-din5", MIDI, "out")]));

  // ================================================================= DiGiCo
  // Pages produit : nombres confirmés, types de connecteur des entrées / sorties analogiques non donnés (XLR supposé) : verifie:false.
  const DG = "https://digico.biz/consoles/";
  // Ports « D-Rack » (SD9, SD11) : liaison propriétaire DiGiCo vers les racks, aucun signal de référence correspondant, donc signaux vides.
  const dgFin = () => [p("MIDI In", "midi-din5", MIDI, "in"), p("MIDI Out", "midi-din5", MIDI, "out"), p("MIDI Thru", "midi-din5", MIDI, "out"), phones()];
  add("DiGiCo", "digico", "SD12", "console-audio", DG + "sd12/", false, tout(xlrIn("Mic/Line In", 8), xlrOut("Line Out", 8), serie("MADI", 2, "bnc", ["madi-coax"], "io")));
  add("DiGiCo", "digico", "SD9", "console-audio", DG + "sd9/", false, tout(xlrIn("Mic/Line In", 8), xlrOut("Line Out", 8),
    [p("MADI", "bnc", ["madi-coax"], "io")], serie("D-Rack", 2, "ethercon", [], "io"), dgFin(),
    serie("GPI", 2, "jack-6-35-ts", GPIO, "in"), serie("GPO", 2, "jack-6-35-ts", GPIO, "out"), serie("Lamp", 2, "xlr3-m", ["alim-dc-12v"], "out"),
    serie("USB", 3, "usb-a", ["usb-2"], "io"), [p("VGA", "vga-hd15", ["vga"], "out")]));
  add("DiGiCo", "digico", "SD11", "console-audio", DG + "sd11/", false, tout(xlrIn("Mic/Line In", 16), xlrOut("Line Out", 8),
    serie("MADI", 2, "bnc", ["madi-coax"], "io"), [p("D-Rack", "rj45", [], "io")], dgFin(),
    serie("GPI", 2, "jack-6-35-ts", GPIO, "in"), serie("GPO", 2, "jack-6-35-ts", GPIO, "out"), [p("Lamp", "xlr3-m", ["alim-dc-12v"], "out")],
    serie("USB", 3, "usb-a", ["usb-2"], "io"), [p("VGA", "vga-hd15", ["vga"], "out")]));
  add("DiGiCo", "digico", "S31", "console-audio", DG + "s31/", false, tout(xlrIn("Mic/Line In", 24), xlrOut("Line Out", 12), serie("Ethernet", 2, "rj45", ["eth-100"], "io")));
  add("DiGiCo", "digico", "S21", "console-audio", DG + "s21/", false, tout(xlrIn("Mic/Line In", 24), xlrOut("Line Out", 12), serie("Ethernet", 2, "rj45", ["eth-100"], "io")));

  // ================================================================= Clear-Com
  const CC = "https://www.clearcom.com/Products/Products-By-Name/Station-IC/";
  const IC2 = ["intercom-2w-clearcom"];
  const IC4 = ["intercom-4w"];
  // Ports « DECT Sync In / Out » (RJ45) : synchronisation propriétaire Clear-Com, aucun signal de référence, donc signaux vides.
  // FreeSpeak II Base II : tête de casque « 4-pin XLR-M (X4) ou 5-pin XLR-F (X5) » selon le modèle (X4 modélisé) ; 2 RJ45 + 2 SFP « RJ45 ou SFP » au choix
  // (2 actifs à la fois) ; DC « KPJX-4S-S » non nommé (dc-verrouillage) ; verifie:false.
  add("Clear-Com", "clearcom", "FreeSpeak II Base II", "station-intercom", CC + "fsii-base-ii", false, tout(
    [p("Headset (X4)", "xlr4-m", ["audio-micro"], "io")], serie("2-Wire I/O", 4, "xlr3-f", IC2, "io"), serie("4-Wire I/O", 4, "rj45", IC4, "io"),
    [p("Program Audio In", "xlr3-f", LIGNE, "in"), p("Stage Announce Out", "xlr3-m", LIGNE, "out"), p("GPIO (2 GPI, 4 GPO)", "db15", GPIO, "io")],
    serie("FreeSpeak II E1 TCVR/SPL RJ45", 2, "rj45", ["eth-1g"], "io"), serie("FreeSpeak II E1 TCVR/SPL SFP", 2, "sfp", ["eth-1g"], "io"),
    [p("DECT Sync In", "rj45", [], "in"), p("DECT Sync Out", "rj45", [], "out")], serie("LAN", 2, "rj45", ["eth-100", "eth-1g"], "io"),
    [p("AC In", "iec-c14", ["alim-230-10a"], "in"), p("DC In 12 V (KPJX-4S-S)", "dc-verrouillage", ["alim-dc-12v"], "in")]));
  // Beltpacks FreeSpeak II : casque 4 broches mâle (options 5 broches F / 7 broches M) ; recharge « Micro USB » (page du manuel FreeSpeak II).
  const fsBp = (modele, url) => add("Clear-Com", "clearcom", modele, "poste-intercom", CC + url, false, [p("Headset (4-pin)", "xlr4-m", ["audio-micro"], "io"), p("Micro USB (charge)", "usb-micro-b", ["usb-2"], "io")]);
  fsBp("FreeSpeak II FSII-BP19", "1-9ghz-digital-beltpack");
  fsBp("FreeSpeak II FSII-BP24", "fsii-bp24");
  // HMS-4X : gooseneck « 3-pin Tuchel » et USB « Micro AB (usage usine) » non modélisés (aucun connecteur de référence) ; GPIO D-sub 25 -> db25.
  add("Clear-Com", "clearcom", "HMS-4X", "station-intercom", CC + "hms-4x", false, [
    p("Powerline XLR-M", "xlr3-m", IC2, "io"), p("Powerline XLR-F", "xlr3-f", IC2, "io"), p("Headset", "xlr4-m", ["audio-micro"], "io"),
    p("Program Audio", "xlr3-f", LIGNE, "in"), p("Stage Announce", "xlr3-m", LIGNE, "out"), p("Hot Mic / IFB", "jack-6-35-trs", LIGNE, "out"),
    p("GPIO (4 GPI, 4 GPO)", "db25", GPIO, "io"), p("USB (A)", "usb-a", ["usb-2"], "io"), p("AC In", "iec-c14", ["alim-230-10a"], "in")]);
  // HXII-RM : page « hrm-4x » ; gooseneck Tuchel omis ; PoE sans classe ; DC « KPJX-PM-3-S » non nommé.
  add("Clear-Com", "clearcom", "HXII-RM", "station-intercom", CC + "hrm-4x", false, [
    p("Powerline XLR-M", "xlr3-m", IC2, "io"), p("Powerline XLR-F", "xlr3-f", IC2, "io"), p("Ethernet / PoE", "ethercon", ["eth-100", "eth-1g"], "io"),
    p("Headset", "xlr4-m", ["audio-micro"], "io"), p("Program Audio", "xlr3-f", LIGNE, "in"), p("Stage Announce", "xlr3-m", LIGNE, "out"),
    p("Hot Mic / IFB", "jack-6-35-trs", LIGNE, "out"), p("GPIO (1 GPI, 1 GPO)", "db9", GPIO, "io"), p("USB (A)", "usb-a", ["usb-2"], "io"),
    p("DC In (KPJX-PM-3-S)", "dc-verrouillage", ["alim-dc-24v"], "in")]);

  // ================================================================= Sennheiser : récepteurs rack (pages « docs.cloud.sennheiser.com », schéma de face arrière)
  // Prise « DC in » du bloc d'alimentation non nommée ; antennes BNC sans signal de référence (signaux vides) ; jack 6,35 mm « unbalanced » -> jack-6-35-ts.
  const SE = "https://docs.cloud.sennheiser.com/en-us/ew-d/ew-d/";
  // Antennes BNC (entrées RF) : aucun signal RF dans les références, donc signaux vides ; il en va de même pour les ports d antenne Shure et Sennheiser.
  const seAnt = (n) => serie("ANT RF In", n, "bnc", [], "in");
  const seSortie = (n) => tout(serie("AF Out Bal", n, "xlr3-m", LIGNE, "out"), serie("AF Out Unbal", n, "jack-6-35-ts", ["audio-ligne-asym"], "out"));
  add("Sennheiser", "sennheiser", "EW-DX EM 2 DANTE", "micro-hf", SE + "ew-dx-em2dante-overview.html", false, tout(
    seAnt(2), seSortie(2), [p("RJ45 I / PoE", "rj45", ["eth-1g", "dante"], "io"), p("RJ45 II + III", "rj45", ["eth-1g", "dante"], "io"), p("DC In", "dc-verrouillage", ["alim-dc-12v"], "in")]));
  add("Sennheiser", "sennheiser", "EW-DX EM 2", "micro-hf", SE + "ew-dx-em2-overview.html", false, tout(
    seAnt(2), seSortie(2), [p("RJ45 (PoE / Ethernet)", "rj45", ["eth-100", "eth-1g"], "io"), p("DC In", "dc-verrouillage", ["alim-dc-12v"], "in")]));
  // EM 4 DANTE : « RJ-45 sockets » au pluriel, nombre non lu sur la page (4 supposés) ; ANT A / ANT B in + out (sens contradictoire dans la page).
  add("Sennheiser", "sennheiser", "EW-DX EM 4 DANTE", "micro-hf", SE + "ew-dx-em4dante-overview.html", false, tout(
    [p("ANT A In", "bnc", [], "in"), p("ANT A Out", "bnc", [], "out"), p("ANT B In", "bnc", [], "in"), p("ANT B Out", "bnc", [], "out")], seSortie(4),
    serie("RJ45 Network", 4, "rj45", ["eth-1g", "dante"], "io"), [p("AC In", "iec-c14", ["alim-230-10a"], "in")]));
  add("Sennheiser", "sennheiser", "EW-D EM", "micro-hf", SE + "ew-d-em-overview.html", false, tout(
    seAnt(2), [p("AF Out Bal", "xlr3-m", LIGNE, "out"), p("AF Out Unbal", "jack-6-35-ts", ["audio-ligne-asym"], "out"), p("DC In", "dc-verrouillage", ["alim-dc-12v"], "in")]));

  // ================================================================= Riedel (Bolero)
  const RI = "https://www.riedel.net/produkt/intercom/bolero/";
  // Beltpack 6 touches : « 7-pin XLR headset connector » (genre non précisé) ; recharge non précisée ; verifie:false.
  add("Riedel", "riedel", "Bolero BL-BPK-1006-19", "poste-intercom", RI + "beltpack-dect/bl-bpk-1006-19-us-2/", false, [p("Headset (XLR 7 broches)", "xlr7", ["audio-micro"], "io")]);
  add("Riedel", "riedel", "Bolero Mini Beltpack Standard 1.9 GHz", "poste-intercom", RI + "beltpack-mini-dect/bolero-mini-beltpack-standard-1-9ghz/", false, [p("Headset (Hirose HR10 6 broches)", "hirose-hr10-6", ["audio-micro"], "io")]);
  add("Riedel", "riedel", "Bolero Mini BL-BPK-1004-19-US", "poste-intercom",
    "https://www.markertek.com/product/ri-blbpk100419us/riedel-bl-bpk-1004-19-us-bolero-mini-wireless-intercom-beltpack-with-4-keys-1-9ghz-dect-band", false,
    [p("Headset (Hirose HR10 6 broches)", "hirose-hr10-6", ["audio-micro"], "io")]);
  // Antennes : « PoE+ 802.3at ou 10-57 V DC » ; nombre et type de ports réseau non donnés (1 RJ45 supposé), débit non précisé (eth-1g supposé).
  add("Riedel", "riedel", "Bolero Active Antenna 2.4 GHz", "interface-intercom", RI + "bolero-antennas/bolero-active-antenna-2-4ghz/", false,
    [p("Network (PoE+)", "rj45", ["eth-1g", "poe-at"], "io")]);
  add("Riedel", "riedel", "Bolero Antenna BL-ANT-1010-19G", "interface-intercom", RI + "bolero-antennas/bl-ant-1010-19g-us-g2f/", false,
    [p("Network (PoE+)", "rj45", ["eth-1g", "poe-at"], "io")]);
  // NSA-002A : 6 entrées / 6 sorties 4 fils analogiques, 3 GPI, 3 GPO : connecteurs non nommés, omis ; alimentation interne non précisée.
  add("Riedel", "riedel", "NSA-002A", "interface-intercom", RI + "antenna-accessories/network-stream-adapter-nsa-002a/", false, [p("Network (AES67)", "rj45", ["eth-1g"], "io")]);

  // ================================================================= Fix round 1 : Shure, L-Acoustics (amplis), DiGiCo, Riedel Artist, Allen & Heath dLive
  // ---- Shure : guides utilisateur HTML (shure.com/en-US/docs/guide/...), schémas de face arrière. « RF Antenna Diversity Input Jack » sans type de
  // connecteur (BNC supposé : les câbles fournis sont BNC-BNC) et sans signal de référence (signaux vides) ; prise DC « Power Supply Jack » non nommée.
  const SH = "https://www.shure.com/en-US/docs/guide/";
  const shAnt = () => [p("Antenna A In", "bnc", [], "in"), p("Antenna B In", "bnc", [], "in")];
  const shCascade = () => [p("RF Cascade C", "bnc", [], "out"), p("RF Cascade D", "bnc", [], "out")];
  add("Shure", "shure", "ULXD4", "micro-hf", SH + "ULXD", false, tout(shAnt(), [p("XLR Audio Out", "xlr3-m", LIGNE.concat(["audio-micro"]), "out"),
    p("TRS Audio Out", "jack-6-35-trs", LIGNE.concat(["audio-micro"]), "out"), p("Ethernet", "rj45", ["eth-100"], "io"), p("Power Supply Jack (15 V DC)", "dc-verrouillage", ["alim-dc-15v"], "in")]));
  // ULXD4D / ULXD4Q : même page (guide Dual and Quad). Ports Ethernet / Dante : primaire et secondaire (LED 10/100 Mbps ou 1 Gbps).
  const ulxdDQ = (modele, n) => add("Shure", "shure", modele, "micro-hf", SH + "ULXD-DQ", false, tout(shAnt(), shCascade(), serie("XLR Audio Out", n, "xlr3-m", LIGNE.concat(["audio-micro"]), "out"),
    [p("Ethernet / Dante Primary", "rj45", ["eth-100", "eth-1g", "dante"], "io"), p("Ethernet / Dante Secondary", "rj45", ["eth-100", "eth-1g", "dante"], "io"), p("AC In", "iec-c14", ["alim-230-10a"], "in")]));
  ulxdDQ("ULXD4D", 2); ulxdDQ("ULXD4Q", 4);
  // QLXD4 : « Antenna Connectors » (BNC) au pluriel (2 supposés), sortie 1/4" « Tip: audio, Ring: no audio » -> jack-6-35-ts, tension DC non donnée.
  add("Shure", "shure", "QLXD4", "micro-hf", SH + "QLXD", false, tout(shAnt(), [p("XLR Audio Out", "xlr3-m", LIGNE.concat(["audio-micro"]), "out"),
    p("1/4 inch Output", "jack-6-35-ts", ["audio-ligne-asym"], "out"), p("Ethernet", "rj45", ["eth-100"], "io"), p("Power Supply Jack (DC)", "dc-verrouillage", [], "in")]));
  // AD4D / AD4Q : IEC « locking » en entrée, « AC Power Cascade (locking) » en sortie ; 4 ports Ethernet (ctrl 1, ctrl 2, Dante primaire, Dante secondaire) ;
  // word clock In / Thru et antennes « coaxial » : BNC supposé ; sortie AES3 de l'AD4D : connecteur non nommé, omise.
  const adCommun = () => tout(shAnt(), shCascade(), [p("Word Clock In", "bnc", WC, "in"), p("Word Clock Thru", "bnc", WC, "out"),
    p("Ethernet ctrl 1", "rj45", ["eth-100", "eth-1g"], "io"), p("Ethernet ctrl 2", "rj45", ["eth-100", "eth-1g"], "io"),
    p("Dante Primary", "rj45", ["eth-100", "eth-1g", "dante"], "io"), p("Dante Secondary", "rj45", ["eth-100", "eth-1g", "dante"], "io"),
    p("AC In (locking)", "iec-c14", ["alim-230-10a"], "in"), p("AC Cascade (locking)", "iec-c13", ["alim-230-10a"], "out"), p("Monitor Jack (1/4 inch)", "jack-6-35-trs", ["audio-casque"], "out")]);
  add("Shure", "shure", "AD4D", "micro-hf", SH + "AD4D", false, tout(adCommun(), serie("XLR Audio Out", 2, "xlr3-m", LIGNE.concat(["audio-micro"]), "out"), serie("1/4 inch Audio Out", 2, "jack-6-35-trs", LIGNE, "out")));
  add("Shure", "shure", "AD4Q", "micro-hf", SH + "AD4Q", false, tout(adCommun(), serie("XLR Audio Out", 4, "xlr3-m", LIGNE.concat(["audio-micro"]), "out"), serie("1/4 inch Audio Out", 4, "jack-6-35-trs", LIGNE, "out")));

  // ---- L-Acoustics : amplis (onglet « Full specs » de la page produit). Connecteurs « CA-COM » (LA12X), « SC32 » et bornier 12 points (LA7.16) sans
  // connecteur de référence : omis. Prise secteur non indiquée (LA4X, LA12X) : pas de port d'alimentation. verifie:false.
  const laAmp = (modele, slugUrl, ports) => add("L-Acoustics", "l-acoustics", modele, "amplificateur", LA + slugUrl + "/", false, ports);
  const laEth = () => serie("etherCON I/O + control", 2, "ethercon", ["eth-1g", "milan-avb"], "io");
  const laXlr = () => tout(serie("Input", 4, "xlr3-f", LIGNE.concat(AES), "in"), serie("Link", 4, "xlr3-m", LIGNE.concat(AES), "out"));
  laAmp("LA12X", "la12x", tout(laEth(), laXlr(), serie("Loudspeaker speakON", 2, "speakon-nl4", HP, "out")));
  laAmp("LA4X", "la4x", tout(laEth(), laXlr(), serie("Loudspeaker speakON", 4, "speakon-nl4", HP, "out")));
  laAmp("LA7.16", "la7-16", tout(laEth(), [p("Mains (32 A powerCON)", "powercon-hc", ["alim-230-32a"], "in")]));

  // ---- DiGiCo : pages consoles / racks (spécifications « Local I/O »). Types de connecteurs analogiques et AES non nommés (XLR supposé) ; DMI et Optocore omis.
  add("DiGiCo", "digico", "Quantum 225", "console-audio", DG + "quantum225/", false, tout(xlrIn("Analogue In", 8), xlrOut("Analogue Out", 8),
    serie("MADI", 2, "bnc", ["madi-coax"], "io")));
  add("DiGiCo", "digico", "Quantum 338", "console-audio", DG + "quantum338/", false, tout(xlrIn("Mic/Line In", 8), serie("MADI", 6, "bnc", ["madi-coax"], "io")));
  // D2-Rack : 48 entrées (micro) + 16 sorties, 2 MADI « BNC ou Cat5e DiGiCo » (BNC modélisé).
  add("DiGiCo", "digico", "D2-Rack", "stagebox", "https://digico.biz/racks/d2-rack/", false, tout(xlrIn("Mic In", 48), xlrOut("Out", 16), serie("MADI", 2, "bnc", ["madi-coax"], "io")));
  add("DiGiCo", "digico", "SD-Rack", "stagebox", "https://digico.biz/racks/sd-rack/", false, serie("MADI", 2, "bnc", ["madi-coax"], "io"));

  // ---- Riedel Artist : cartes G2 listées sur la page Artist-128/64/32 avec leurs connecteurs (pas les cadres : la page ne donne pas leurs ports).
  // Ports « keypanel » sans signal de référence (signaux vides).
  const RA = "https://www.riedel.net/intercom/artist/artist-128-64-32/";
  add("Riedel", "riedel", "Artist CAT-108 G2", "interface-intercom", RA, true, serie("Keypanel", 8, "rj45", [], "io"));
  add("Riedel", "riedel", "Artist COAX-108 G2", "interface-intercom", RA, true, serie("Keypanel", 8, "bnc", [], "io"));
  add("Riedel", "riedel", "Artist Dante-108 G2", "interface-intercom", RA, true, [p("Dante 1", "rj45", DANTE, "io"), p("Dante 2", "rj45", DANTE, "io"), p("Word Clock Out", "bnc", WC, "out")]);

  // ---- Allen & Heath dLive : page « dLive MixRacks » / « dLive Surfaces » (comparatif S Class / C Class). Types de connecteurs XLR, gigaACE / DX (etherCON)
  // et réseau (RJ45) supposés ; ports ME-1, I/O (cartes), vidéo omis ; alimentation non donnée ; verifie:false.
  const DL = AH + "dlive-series/";
  const dlCommun = (nGiga, nDx) => tout(serie("gigaACE", nGiga, "ethercon", ["slink"], "io"), serie("DX Link", nDx, "ethercon", ["slink"], "io"), serie("Network", 2, "rj45", ["eth-100", "eth-1g"], "io"),
    [p("Wordclock In", "bnc", WC, "in"), p("Wordclock Out", "bnc", WC, "out")]);
  const dlRack = (modele, nIn, nOut, nGiga) => add("Allen & Heath", "allen-heath", modele, "stagebox", DL + "dlive-mixracks/", false, tout(xlrIn("Mic/Line In", nIn), xlrOut("Line Out", nOut), dlCommun(nGiga, 2)));
  dlRack("DM64", 64, 32, 2); dlRack("DM32", 32, 16, 2); dlRack("CDM48", 48, 24, 1);
  const dlSurf = (modele, nMic, nAesIn, nAesOut, nGiga) => add("Allen & Heath", "allen-heath", modele, "console-audio", DL + "dlive-surfaces/", false, tout(
    xlrIn("Mic/Line In", nMic), xlrOut("Line Out", nMic), serie("AES3 In", nAesIn, "xlr3-f", AES, "in"), serie("AES3 Out", nAesOut, "xlr3-m", AES, "out"), dlCommun(nGiga, 1)));
  dlSurf("S7000", 8, 2, 3, 2); dlSurf("S5000", 8, 2, 3, 2); dlSurf("C1500", 6, 1, 1, 1);
})();

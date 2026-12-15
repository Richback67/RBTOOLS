"use strict";
// Autres appareils vidéo (hors Blackmagic) : caméras PTZ, convertisseurs, matrices, vidéoprojecteurs, processeurs LED,
// serveur média, encodeurs. Chargé après references.js (qui crée CB_ORIGINE) sans dépendre de base.js (chargé avant ou après selon la page) : aides locales.
// Règle des sources : `source` est la page (ou le PDF) effectivement lu pour ce modèle pendant ce travail ;
// les noms de modèles viennent de ces pages (aucun nom de mémoire).
// verifie:true  = chaque port de la fiche est donné par la page, aux inférences documentées près (décision R10, resserrées) :
//   SDI / référence / genlock / sync BNC -> bnc ; "BASE-T" / RJ-45 -> rj45 ; "AC 100-240 V" sans nom de connecteur -> iec-c14 ;
//   « 4-pin Molex » -> molex-4pin ; « IEC 60130-10 type 4 » (DC 12 V Sony) -> dc-baril ; RS-422 « deck control » 9 broches -> db9 ;
//   bornier 3 broches RS-232 -> phoenix-3-5 ; une ligne de spécification qui nomme un connecteur sans nombre = 1 ;
//   HDMI « 1.3 / 1.3a » -> hdmi-1-4 (version la plus proche) ; « DVI » sans précision -> dvi-d ; PoE+ IEEE 802.3at -> poe-at ;
//   « USB Type-C / Mini-B / B / A » nommés -> usb-c / usb-mini-b / usb-b / usb-a ; Kramer : « 4K60 / 4K HDR » dans le titre -> hdmi-2-0.
// NON admis pour verifie:true (la fiche passe à false, avec le port gardé et un commentaire) :
//   version HDMI non indiquée (hdmi-1-4 par défaut, même avec HDCP 2.x) ; PoE++ 802.3bt sans type (poe-bt3 supposé) ;
//   entrée DC dont la prise n'est pas nommée (dc-verrouillage supposé : « connecteur non précisé »).
// verifie:false = au moins un port, un nombre ou un connecteur n'est pas donné par la page (commentaire de chaque fiche).
//   Les ports non confirmés et non modélisables (USB sans type, capteur de lumière, UART, mini-jack sans nom...) sont omis.
// Le poids et la hauteur en U ne sont pas renseignés (les pages lues ne les donnent pas) ; u vaut 0.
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
  const SHD = ["sdi-hd"];
  const S3O = ["sdi-hd", "sdi-3g"];
  const H14 = ["hdmi-1-4"];
  const H20 = ["hdmi-1-4", "hdmi-2-0"];
  const E1 = ["eth-100", "eth-1g"];
  const REF = ["genlock-blackburst", "genlock-trilevel"];
  const REF_BB = ["genlock-blackburst"];
  const U2 = ["usb-2"];
  const U3 = ["usb-2", "usb-3-0"];
  const LTC = ["timecode-ltc"];
  const RS232 = ["serie-rs232"];
  const RS422 = ["serie-rs422"];
  const SYM = ["audio-ligne-sym"];
  const ASYM = ["audio-ligne-asym"];

  const ac = () => p("Alimentation secteur", "iec-c14", ["alim-230-10a"], "in");
  const dc = (v, nom, conn) => p(nom || "Alimentation DC", conn || "dc-verrouillage", ["alim-dc-" + v + "v"], "in");
  const eth = (nom, sig) => p(nom || "Ethernet", "rj45", sig || E1, "io");
  const lan = (nom, sig) => p(nom || "LAN", "rj45", sig || E1, "io");
  const hdmiIn = (nom, sig) => p(nom || "HDMI In", "hdmi-a", sig || H14, "in");
  const hdmiOut = (nom, sig) => p(nom || "HDMI Out", "hdmi-a", sig || H14, "out");
  const dvi = (nom, sens) => p(nom || "DVI-D In", "dvi-d", ["dvi"], sens || "in");
  const vga = (nom, sens) => p(nom || "Computer In (VGA)", "vga-hd15", ["vga"], sens || "in");
  const db9 = (nom, sens, sig) => p(nom, "db9", sig || RS232, sens);
  const term = (nom, sens, sig) => p(nom, "phoenix-3-5", sig || RS232, sens);
  const refIn = (nom, sig) => p(nom || "Ref In", "bnc", sig || REF, "in");
  const genlockNova = () => [p("Genlock In", "bnc", REF, "in"), p("Genlock Loop", "bnc", REF, "out")];
  const optNova = (nb) => serie("OPT", nb, "fibre-lc", ["fibre-video-sm"], "out");

  const liste = CB_ORIGINE.appareils;
  const add = (marque, prefixe, modele, categorie, source, verifie, ports) => {
    liste.push({ id: prefixe + "." + slug(modele), marque, modele, categorie, u: 0, source, verifie, ports });
  };

  // ================================================================= Panasonic : caméras PTZ
  const PA = "https://eu.connect.panasonic.com/gb/en/products/broadcast-proav/";
  const pa = (modele, categorie, url, verifie, ports) => add("Panasonic", "panasonic", modele, categorie, url, verifie, ports);
  const paLan = (poe) => lan("LAN (IP, PoE)", E1.concat(poe));
  const paCtl = () => p("Control In (RS-422)", "rj45", RS422, "in");
  const paGl = () => p("G/L In", "bnc", REF, "in");
  const paMic = () => p("Mic / Line In", "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in");
  const paDc = () => dc("12", "DC In 12 V");

  // Page : nombre de HDMI / LAN / SFP+ / DC non indiqués (1 par ligne), « XLR IN » cité sans décrire un connecteur,
  // signal de la fibre SFP+ (sortie vidéo seulement) non précisé : verifie:false.
  add("Panasonic", "panasonic", "AW-UE150", "camera", PA.replace("products/broadcast-proav/", "broadcast-proav/remote-ptz-camera-systems/") + "aw-ue150", false, tout(
    [p("12G-SDI Out", "bnc", ["sdi-12g"], "out"), p("3G-SDI Out", "bnc", S3O, "out"), p("Moni Out", "bnc", SHD, "out"),
     hdmiOut("HDMI Out", H20), p("SFP+ Out (fibre)", "sfp-plus", [], "out"), paGl(), paLan(["poe-bt3"]), paCtl(), paMic(), paDc()]));
  // Page : 3 sorties SDI, SFP+ de sortie « module MSA requis » (signal non précisé), XLR IN cité seulement : verifie:false.
  pa("AW-UE150A", "camera", "https://eu.connect.panasonic.com/gb/en/aw-ue150a", false, tout(
    [p("12G-SDI Out", "bnc", ["sdi-12g"], "out"), p("3G-SDI Out 1", "bnc", S3O, "out"), p("3G-SDI Out 2 / PM", "bnc", S3O, "out"),
     hdmiOut("HDMI Out", H20), p("SFP+ Out (fibre)", "sfp-plus", [], "out"), paGl(), paLan(["poe-bt3"]), paCtl(), paMic(), paDc()]));
  // Page : 2 entrées XLR 3 broches femelle, 2 SFP+ (sortie fibre, ST 2110), USB 3.0 HOST sans connecteur nommé (omis) : verifie:false.
  pa("AW-UE160", "camera", PA + "aw-ue160", false, tout(
    [p("12G-SDI Out", "bnc", ["sdi-12g"], "out"), p("3G-SDI Out 1", "bnc", S3O, "out"), p("3G-SDI Out 2 / PM", "bnc", S3O, "out"),
     hdmiOut("HDMI Out", H20), p("SFP+ Out (fibre)", "sfp-plus", [], "out"), p("SFP+ (ST 2110)", "sfp-plus", [], "io"), paGl(), paLan(["poe-bt3"]), paCtl(),
     p("Audio In (XLR) 1", "xlr3-f", SYM.concat(["audio-micro"]), "in"), p("Audio In (XLR) 2", "xlr3-f", SYM.concat(["audio-micro"]), "in"), paDc()]));
  // UE100 / UE80 / UE50 / UE40 / UE70 / HE42 : entrée « DC IN » dont la prise n'est pas nommée (dc-verrouillage supposé : connecteur non précisé) ; UE100 / UE80 : PoE++ 802.3bt sans type (poe-bt3 supposé) -> verifie:false.
  pa("AW-UE100", "camera", PA + "aw-ue100", false, tout(
    [p("12G-SDI Out", "bnc", ["sdi-12g"].concat(S3O), "out"), p("3G-SDI Out", "bnc", S3O, "out"), hdmiOut("HDMI Out", H20), paGl(), paLan(["poe-bt3"]),
     paCtl(), paMic(), paDc()]));
  pa("AW-UE80", "camera", PA + "aw-ue80", false, tout(
    [p("3G-SDI Out", "bnc", S3O, "out"), hdmiOut("HDMI Out", H20), paGl(), paLan(["poe-bt3"]), paCtl(), paMic(), paDc()]));
  pa("AW-UE50", "camera", PA + "aw-ue50", false, tout(
    [p("3G-SDI Out", "bnc", S3O, "out"), hdmiOut("HDMI Out", H14), paLan(["poe-at"]), paCtl(), paMic(),
     p("USB (Device, Type-C)", "usb-c", U2, "io"), paDc()]));
  pa("AW-UE40", "camera", PA + "aw-ue40", false, tout(
    [hdmiOut("HDMI Out", H14), paLan(["poe-at"]), paCtl(), paMic(), p("USB (Device, Type-C)", "usb-c", U2, "io"), paDc()]));
  // Page : tableau des caractéristiques vide (« Loading »), ports pris dans la description : verifie:false.
  pa("AW-HE130", "camera", PA + "aw-he130", false, tout(
    [p("3G-SDI Out", "bnc", S3O, "out"), hdmiOut(), paLan(["poe-at"])]));
  pa("AW-UE70", "camera", PA + "aw-ue70", false, tout(
    [p("3G-SDI Out", "bnc", S3O, "out"), hdmiOut(), paLan(["poe-at"]), paCtl(),
     p("RS-232C In", "mini-din8", RS232, "in"), p("RS-232C Out", "mini-din8", RS232, "out"), paGl(), paMic(),
     p("USB (Mini-B)", "usb-mini-b", U2, "io"), paDc()]));
  pa("AW-HE42", "camera", PA + "aw-he42", false, tout(
    [p("3G-SDI Out", "bnc", S3O, "out"), hdmiOut(), paLan(["poe-at"]), paCtl(),
     p("RS-232C In", "mini-din8", RS232, "in"), p("RS-232C Out", "mini-din8", RS232, "out"),
     p("Pan-tilt head", "mini-din8", RS232, "io"), paGl(), paMic(), p("USB (Mini-B)", "usb-mini-b", U2, "io"), paDc()]));

  // ================================================================= Sony : PTZ (manuel BRC-X401 lu sur manualslib)
  const SO = "https://www.manualslib.com/manual/2653807/Sony-Brc-X401.html?page=99";
  const soPorts = () => tout(
    [p("SDI Out", "bnc", S3O, "out"), hdmiOut("HDMI Out", H14)], serie("VISCA RS-422", 2, "rj45", RS422, "io"),
    [lan("LAN (VISCA over IP, PoE+)", E1.concat(["poe-at"])), p("Ext Sync In", "bnc", ["genlock-trilevel", "genlock-blackburst"], "in")],
    serie("Mic In", 2, "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"),
    [dc("12", "DC In 12 V", "dc-baril")]);
  add("Sony", "sony", "BRC-X401", "camera", SO, false, soPorts());

  // ================================================================= Panasonic : vidéoprojecteurs
  const PP = "https://eu.connect.panasonic.com/gb/en/products/projectors/";
  // Sync multi-projecteurs : aucun signal de référence correspondant (ni genlock, ni timecode) : signaux vides, liaison par connecteur seulement.
  const ppSync = () => [p("Multi Projector Sync In", "bnc", [], "in"), p("Multi Projector Sync Out", "bnc", [], "out")];
  const ppCommun = () => tout(
    [p("Digital Link In / LAN", "rj45", ["hdbaset", "eth-100"], "io"), lan("LAN", ["eth-100", "artnet"]),
     db9("Serial In", "in"), db9("Serial Out", "out"),
     p("Remote 1 In", "mini-jack-3-5-trs", [], "in"), p("Remote 1 Out", "mini-jack-3-5-trs", [], "out"), db9("Remote 2 In", "in", ["gpio"]),
     ac()]);
  // Ports lus : un SLOT vacant (carte d'interface) non modélisé.
  add("Panasonic", "panasonic", "PT-RQ35K", "projecteur-video", PP + "pt-rq35k", false, tout(
    [hdmiIn()], ppSync(), ppCommun(), serie("USB DC Out", 2, "usb-a", ["alim-dc-5v"], "out"), [p("USB Type A", "usb-a", U2, "io")]));
  // Page : tableau partagé RQ35K / RZ34K, certaines lignes marquées « PT-RQ35K only » : verifie:false.
  add("Panasonic", "panasonic", "PT-RZ34K", "projecteur-video", PP + "pt-rz34k", false, tout(
    [p("SDI In", "bnc", S3, "in"), hdmiIn(), dvi()], ppSync(), ppCommun(),
    serie("USB DC Out", 2, "usb-a", ["alim-dc-5v"], "out"), [p("USB Type A", "usb-a", U2, "io")]));
  // Page : lignes SERIAL / MULTI PROJECTOR SYNC dupliquées et contradictoires ; connecteurs sync reconstitués : verifie:false.
  add("Panasonic", "panasonic", "PT-MZ880", "projecteur-video", PP + "pt-mz880", false, tout(
    serie("HDMI In", 3, "hdmi-a", H20, "in"), [vga("Computer In"), vga("Computer Out", "out")],
    [p("Digital Link In / LAN", "rj45", ["hdbaset", "eth-100"], "io"), lan("LAN", ["eth-100", "artnet"]),
     db9("Serial In", "in"), db9("Serial / Multi Projector Sync In", "in"), db9("Serial / Multi Projector Sync Out", "out"),
     p("Remote 1 In", "mini-jack-3-5-trs", [], "in"), db9("Remote 2 In", "in", ["gpio"]),
     p("Audio In", "mini-jack-3-5-trs", ASYM, "in"), p("Audio Out", "mini-jack-3-5-trs", ASYM, "out"),
     p("USB DC Out", "usb-a", ["alim-dc-5v"], "out"), ac()]));
  // Entrée RGB 5 x BNC non modélisable (pas de signal composante dans les références) : omise, verifie:false.
  const ppSerie = () => tout(
    [p("SDI In", "bnc", S3, "in"), hdmiIn(), dvi(), vga("Computer In (D-sub 15)"),
     p("Digital Link In / LAN", "rj45", ["hdbaset", "eth-100"], "io"), lan("LAN", ["eth-100", "artnet"]),
     db9("Serial / Multi Projector Sync In", "in"), db9("Serial / Multi Projector Sync Out", "out"),
     p("Remote 1 In", "mini-jack-3-5-trs", [], "in"), p("Remote 1 Out", "mini-jack-3-5-trs", [], "out"), db9("Remote 2 In", "in", ["gpio"]), ac()]);
  add("Panasonic", "panasonic", "PT-RZ690", "projecteur-video", PP + "pt-rz690", false, ppSerie());
  add("Panasonic", "panasonic", "PT-RZ790", "projecteur-video", PP + "pt-rz790", false, ppSerie());
  add("Panasonic", "panasonic", "PT-RZ990", "projecteur-video", PP + "pt-rz990", false, ppSerie());
  // Aucune entrée vidéo intégrée : cartes optionnelles (SLOT 1 livré avec une carte 12G-SDI dont les ports ne sont pas détaillés) : verifie:false.
  add("Panasonic", "panasonic", "PT-RQ50K", "projecteur-video", PP + "pt-rq50k", false, tout(ppSync(), ppCommun(),
    [p("USB Type A", "usb-a", U2, "io")], serie("USB DC Out", 2, "usb-a", ["alim-dc-5v"], "out")));

  // ================================================================= Epson : série EB-PU (PDF de spécifications lu)
  const EP = "https://files.support.epson.com/pdf/specs/specifications_ebpu2010series_en_r106.pdf";
  const epson = (modele, sdi, verifie) => add("Epson", "epson", modele, "projecteur-video", EP, verifie, tout(
    [vga("Computer In"), hdmiIn(), dvi(), p("HDBaseT", "rj45", ["hdbaset"], "in"), lan("LAN", ["eth-100"])],
    sdi ? [p("SDI In", "bnc", S3O, "in"), p("SDI Out", "bnc", S3O, "out")] : [],
    [p("Audio Out", "mini-jack-3-5-trs", ASYM, "out"), db9("RS-232C", "io"), p("Remote", "mini-jack-3-5-trs", [], "in"),
     p("USB Type B (service)", "usb-b", U2, "io"), p("USB Type A", "usb-a", U2, "io"), ac()]));
  // SDI In / Out : débits non lus sur la page, hypothèse HD-SDI / 3G-SDI : verifie:false.
  // Epson : tous verifie:false (version HDMI non indiquée, HDCP 2.3 seul cité). Le PDF cite bien EB-PU2010B/W, 1008B/W, 1007B/W et 1006W (poids, interface) ; SDI réservé aux 2010.
  epson("EB-PU2010B", true, false);
  epson("EB-PU2010W", true, false);
  epson("EB-PU1008B", false, false);
  epson("EB-PU1008W", false, false);
  epson("EB-PU1007B", false, false);
  epson("EB-PU1007W", false, false);
  epson("EB-PU1006W", false, false);

  // ================================================================= Barco
  // Fiche en français : « 2 x HDMI 2.0 (avec vis de blocage), 1 x DVI-D, 1 x HDBaseT, 1 x 3D SYNC, 1 x 3G-SDI, 1 x RS232, 1 x filaire 3,5 mm, 1 x RJ45, 1 x USB A ».
  // L'entrée 3D SYNC (connecteur non nommé) est omise : verifie:false.
  add("Barco", "barco", "G62-W11", "projecteur-video", "https://assets.barco.com/m/5a9a9b9c710c8c20/original/G62-W11-fr-Spec-sheet.pdf", false, tout(
    serie("HDMI In", 2, "hdmi-a", H20, "in"),
    [dvi(), p("HDBaseT In", "rj45", ["hdbaset"], "in"), p("3G-SDI In", "bnc", S3, "in"), db9("RS-232", "io"),
     p("Wired Remote In", "mini-jack-3-5-trs", [], "in"), lan("LAN", ["eth-100"]), p("USB Type A", "usb-a", U2, "io"), ac()]));

  // ================================================================= NovaStar : processeurs LED (modèles de LD_PROCS de RBLED)
  // Ports Ethernet de sortie : 1 Gb/s vers les cartes de réception. Fibres LC monomode 10G (OPT).
  const NS = "NovaStar";
  const ns = (modele, url, verifie, ports) => add(NS, "novastar", modele, "processeur-led", url, verifie, ports);
  // Spécification Rev1.0.1 + manuel V1.2.0 lus. Seul le port USB frontal (clé USB, type non nommé) est omis : verifie:false.
  ns("MCTRL4K", "https://www.leni.fr/wp-content/uploads/2022/09/mur-led-MCTRL4K.pdf", false, tout(
    [p("DP In", "displayport", ["dp-1-2"], "in"), hdmiIn("HDMI In"), p("DVI-D In 1", "dvi-d", ["dvi"], "in"), p("DVI-D In 2", "dvi-d", ["dvi"], "in")],
    serie("Ethernet Out", 16, "rj45", ["eth-1g"], "io"), optNova(4),
    [lan("Ethernet (contrôle)"), p("USB In", "usb-b", U2, "in"), p("USB Out", "usb-a", U2, "out")], genlockNova(), [ac()]));
  // PDF lu (MCTRL660 PRO V1.3) : USB In / Out (type non nommé) omis : verifie:false.
  ns("MCTRL660 Pro", "https://spectra-displays.co.uk/wp-content/uploads/2022/07/MCTRL660-PRO.pdf", false, tout(
    [p("3G-SDI In", "bnc", S3, "in"), hdmiIn("HDMI In", H14), dvi()], serie("Ethernet Out", 6, "rj45", ["eth-1g"], "io"),
    [p("OPT 1", "fibre-lc", ["fibre-video-sm"], "io"), p("OPT 2", "fibre-lc", ["fibre-video-sm"], "io"),
     p("3G-SDI Loop", "bnc", S3, "out"), hdmiOut("HDMI Loop", H14), dvi("DVI Loop", "out"), hdmiOut("Monitor HDMI", H14),
     lan("Ethernet (contrôle)", ["eth-100"])], genlockNova(), [ac()]));
  // PDF lu (MCTRL660 Rev1.3.1) : entrée audio, USB de contrôle et UART omis (connecteurs non nommés) : verifie:false.
  ns("MCTRL660", "https://cdn.shopify.com/s/files/1/0079/3513/1738/files/Independent-Controller-MCTRL660-Specifications-V1.3.1.pdf", false, tout(
    [hdmiIn("HDMI In", H14), dvi(), hdmiOut("HDMI Out", H14), dvi("DVI Out", "out")], serie("Ethernet Out", 4, "rj45", ["eth-1g"], "io"), [ac()]));
  // PDF lu (MCTRL R5) : USB In / Out (type non nommé) omis : verifie:false.
  ns("MCTRL R5", "https://www.rentex.com/wp-content/uploads/2019/11/NovaStar-MCTRL-R5-Mfr-Spec-Sheet.pdf", false, tout(
    [p("6G-SDI In", "bnc", S6, "in"), p("DVI-D In (dual link)", "dvi-d", ["dvi"], "in"), hdmiIn("HDMI In", H14)],
    serie("Ethernet Out", 8, "rj45", ["eth-1g"], "io"), optNova(2), [lan("Ethernet (contrôle)", ["eth-100"])], genlockNova(), [ac()]));
  // PDF lu (MCTRL600) : entrée audio, capteur de lumière et UART omis (connecteurs non nommés) : verifie:false.
  ns("MCTRL600", "https://jpleisure.co.uk/Data/novastar_mctrl-600_datasheet.pdf", false, tout(
    [dvi("DVI In"), hdmiIn("HDMI In", H14)], serie("Ethernet Out", 4, "rj45", ["eth-1g"], "io"),
    [p("USB (Type-B)", "usb-b", U2, "io"), ac()]));
  // PDF lu (VX4S-N V1.0.1) : VGA, CVBS, entrée audio (connecteurs non nommés / non modélisables), USB lien en cascade omis : verifie:false.
  ns("VX4S-N", "https://storage.mtender.gov.md/get/91ba6892-cae3-4894-a6b1-5037aea8072c-1668003352134", false, tout(
    [p("3G-SDI In", "bnc", S3, "in"), p("3G-SDI Loop", "bnc", S3, "out"), dvi("DVI In"), dvi("DVI Loop", "out"), hdmiIn("HDMI In", H14),
     p("DP In", "displayport", ["dp-1-2"], "in"), vga("VGA In")], serie("Ethernet Out", 4, "rj45", ["eth-1g"], "io"),
    [dvi("DVI Out", "out"), p("USB (Type-B)", "usb-b", U2, "io"), p("USB (Type-A)", "usb-a", U2, "io"), lan("Ethernet (contrôle)"), ac()]));
  // PDF lus (VX400 / VX600 / VX1000 V1) : tableaux d'entrées / sorties mélangés par l'extraction, capteur de lumière omis : verifie:false.
  ns("VX400", "https://skv.lighting/wp-content/uploads/2024/07/VX400-All-in-One-Controller-Specifications-V1.2.0.pdf", false, tout(
    [p("3G-SDI In", "bnc", S3, "in"), p("3G-SDI Loop", "bnc", S3, "out")], serie("HDMI In", 2, "hdmi-a", H14, "in"),
    [dvi("DVI In"), hdmiOut("HDMI Out", H14)], serie("Ethernet Out", 4, "rj45", ["eth-1g"], "io"), optNova(2),
    [lan("Ethernet (contrôle)"), p("USB (Type-B)", "usb-b", U2, "io"), p("USB (Type-A)", "usb-a", U2, "io"), ac()]));
  ns("VX600", "https://ret.de/wp-content/uploads/2025/08/VX600-All-in-One-Controller-Specifications-V1.7.1.pdf", false, tout(
    [p("3G-SDI In", "bnc", S3, "in"), p("3G-SDI Loop", "bnc", S3, "out")], serie("HDMI In", 2, "hdmi-a", H14, "in"),
    [dvi("DVI In"), hdmiOut("HDMI Out", H14)], serie("Ethernet Out", 6, "rj45", ["eth-1g"], "io"), optNova(2),
    [lan("Ethernet (contrôle)"), p("USB (Type-B)", "usb-b", U2, "io"), p("USB (Type-A)", "usb-a", U2, "io")], genlockNova(), [ac()]));
  ns("VX1000", "https://skv.lighting/wp-content/uploads/2024/07/VX1000-All-in-One-Controller-Specifications-V1.6.0.pdf", false, tout(
    [p("3G-SDI In", "bnc", S3, "in"), p("3G-SDI Loop", "bnc", S3, "out")], serie("HDMI In", 2, "hdmi-a", H14, "in"), serie("DVI In", 2, "dvi-d", ["dvi"], "in"),
    [hdmiOut("HDMI Out", H14)], serie("Ethernet Out", 10, "rj45", ["eth-1g"], "io"), optNova(2),
    [lan("Ethernet (contrôle)"), p("USB (Type-B)", "usb-b", U2, "io"), p("USB (Type-A)", "usb-a", U2, "io")], genlockNova(), [ac()]));
  // Séries Pro (V1.0.1 / V1.3.0) : sorties audio / liens ETHERNET de cascade ambigus après extraction, omis : verifie:false.
  ns("VX400 Pro", "https://ac-et.com/storage/product_images/novastar/vx-pro-series/vx400-pro-all-in-one-controller-specifications-v1.0.1.pdf", false, tout(
    [hdmiIn("HDMI 2.0 In", H20), p("3G-SDI In", "bnc", S3, "in")], serie("HDMI 1.3 In", 2, "hdmi-a", H14, "in"),
    serie("Ethernet Out", 4, "rj45", ["eth-1g"], "io"), optNova(2), [hdmiOut("Monitor HDMI", H14), ac()]));
  ns("VX600 Pro", "https://shop.captech.se/sv-SE/Product/167159/Link/94689/VX600%20Pro%20All-in-One%20Controller%20Specifications-V1.3.0.pdf", false, tout(
    [hdmiIn("HDMI 2.0 In", H20), p("3G-SDI In", "bnc", S3, "in")], serie("HDMI 1.3 In", 2, "hdmi-a", H14, "in"),
    serie("Ethernet Out", 6, "rj45", ["eth-1g"], "io"), optNova(2), [hdmiOut("Monitor HDMI", H14), ac()]));

  // ================================================================= disguise (serveur média)
  // Page : sorties vidéo 4K, connecteur non nommé (omis) ; XLR 2 in / 2 out ; casque 1/4" ; 2 x 10GbE sans connecteur nommé (omis) ;
  // 100GbE QSFP28 sans signal équivalent dans les références (signaux vides) : verifie:false.
  add("disguise", "disguise", "VX 4+", "serveur-media", "https://www.disguise.one/en/products/vx-4", false, tout(
    serie("Video In (12G)", 4, "hd-bnc", S12, "in"), serie("Audio In (XLR)", 2, "xlr3-f", SYM, "in"), serie("Audio Out (XLR)", 2, "xlr3-m", SYM, "out"),
    [p("Headphone / Audio In (1/4\")", "jack-6-35-trs", ASYM, "in"), eth("Ethernet 1GbE"), p("Network 100GbE 1", "qsfp", [], "io"), p("Network 100GbE 2", "qsfp", [], "io")]));

  // ================================================================= Epiphan (encodeurs / enregistreurs de stream)
  // Page : USB 3.0 sans type de connecteur nommé et alimentation non lus : verifie:false.
  add("Epiphan", "epiphan", "Pearl Mini", "encodeur-decodeur", "https://www.epiphan.com/products/pearl-mini/", false, tout(
    [p("SDI In", "bnc", S3, "in")], serie("HDMI In", 2, "hdmi-a", H14, "in"), [hdmiOut("HDMI Out", H14), eth("Ethernet (RJ45)")],
    serie("Audio In (XLR)", 2, "xlr3-f", SYM, "in"), serie("Audio In (1/4\" TRS)", 2, "jack-6-35-trs", SYM, "in"), serie("Audio In (RCA)", 2, "rca", ASYM, "in"),
    [p("Audio In (3,5 mm)", "mini-jack-3-5-trs", ASYM, "in"), p("Headphone Out (3,5 mm)", "mini-jack-3-5-trs", ["audio-casque"], "out")]));
  add("Epiphan", "epiphan", "Pearl-2", "encodeur-decodeur", "https://www.epiphan.com/products/pearl-2/", false, tout(
    serie("SDI In (12G)", 2, "bnc", S12, "in"), serie("HDMI In", 2, "hdmi-a", H14, "in"), serie("HDMI In (4K)", 2, "hdmi-a", H20, "in"),
    serie("HDMI Out", 2, "hdmi-a", H14, "out"), [eth("Ethernet (RJ45)")], serie("Audio In (XLR)", 4, "xlr3-f", SYM, "in"),
    serie("Audio In (RCA)", 2, "rca", ASYM, "in"), [p("Headphone Out (3,5 mm)", "mini-jack-3-5-trs", ["audio-casque"], "out")]));

  // ================================================================= Kramer (distribution, matrices, extendeurs HDBaseT)
  const KR = "https://www1.kramerav.com/us/product/";
  const kr = (modele, categorie, verifie, ports) => add("Kramer", "kramer", modele, categorie, KR + modele, verifie, ports);
  const kIr = () => p("IR", "mini-jack-3-5-trs", [], "io");
  const kHdbt = (nom, sens) => p(nom, "rj45", ["hdbaset"], sens);
  const kMini = () => p("USB (Mini-USB)", "usb-mini-b", U2, "io");
  // Alimentation non lue pour les 4 premiers : verifie:false.
  kr("VM-4HDT", "distribution-video", false, tout([hdmiIn()], serie("HDBT Out", 4, "rj45", ["hdbaset"], "out"), [kIr(), term("RS-232", "io"), p("RS-232 (Mini-USB, firmware)", "usb-mini-b", RS232, "io")]));
  kr("VM-2H2", "distribution-video", false, tout([hdmiIn()], serie("HDMI Out", 2, "hdmi-a", H20, "out"), [term("RS-232 (firmware)", "io")]));
  kr("VM-10H2", "distribution-video", false, tout([hdmiIn()], serie("HDMI Out", 10, "hdmi-a", H20, "out"), [term("RS-232", "io"), kMini()]));
  kr("VM-2HDT", "distribution-video", false, tout([hdmiIn(), hdmiOut("HDMI Loop Out")], serie("HDBT Out", 2, "rj45", ["hdbaset"], "out"), [kIr(), term("RS-232", "io")]));
  kr("VM-4H2", "distribution-video", false, tout([hdmiIn()], serie("HDMI Out", 4, "hdmi-a", H20, "out"), [term("RS-232", "io"), dc("5", "Alimentation 5 V")]));
  // Page : 2 contacts secs (bornier 3 broches) non modélisés : verifie:false.
  kr("VS-211H2", "matrice-video", false, tout(serie("HDMI In", 2, "hdmi-a", H20, "in"), [hdmiOut(), dc("5", "Alimentation 5 V")]));
  // Page : 8 contacts secs (« 9 broches ») non modélisés : verifie:false.
  kr("VS-42H2", "matrice-video", false, tout(serie("HDMI In", 4, "hdmi-a", H20, "in"), serie("HDMI Out", 2, "hdmi-a", H20, "out"),
    [eth("Ethernet"), term("RS-232", "io"), kMini(), dc("5", "Alimentation 5 V")]));
  kr("VS-44H2", "matrice-video", false, tout(serie("HDMI In", 4, "hdmi-a", H20, "in"), serie("HDMI Out", 4, "hdmi-a", H20, "out"),
    [kMini(), term("RS-232", "io"), eth("Ethernet"), p("USB-A (alim. appareil externe)", "usb-a", ["alim-dc-5v"], "out"), ac()]));
  kr("VS-88H2", "matrice-video", true, tout(serie("HDMI In", 8, "hdmi-a", H20, "in"), serie("HDMI Out", 8, "hdmi-a", H20, "out"),
    [kMini(), term("RS-232", "io"), eth("Ethernet"), p("USB-A (alim. appareil externe)", "usb-a", ["alim-dc-5v"], "out"), ac()]));
  // Contacts secs (remote, relais) non modélisés : verifie:false.
  kr("VP-427X", "convertisseur", false, tout([kHdbt("HDBT In", "in"), hdmiIn(), hdmiOut(), p("Audio Out (symétrique)", "phoenix-3-5", SYM, "out"),
    term("Control RS-232", "io"), term("Data RS-232", "io"), p("Program USB", "usb-a", U2, "io"), dc("12", "Alimentation 12 V")]));
  kr("VP-440X", "convertisseur", false, tout(serie("HDMI In", 4, "hdmi-a", H20, "in"), [vga("VGA In")], serie("Audio In (3,5 mm)", 5, "mini-jack-3-5-trs", ASYM, "in"),
    [p("Mic In (6,35 mm)", "jack-6-35-trs", ["audio-micro"], "in"), hdmiOut(), kHdbt("HDBT Out", "out"), p("Audio Out (3,5 mm)", "mini-jack-3-5-trs", ASYM, "out"),
     eth("Ethernet", ["eth-100"]), term("Data RS-232", "io"), term("Ctrl RS-232", "io"), p("USB-A (firmware)", "usb-a", U2, "io"), dc("5", "Alimentation 5 V")]));
  kr("TP-580TXR", "convertisseur", false, tout([hdmiIn(), kHdbt("HDBT Out", "out"), kIr(), db9("RS-232", "io"), dc("12", "Alimentation 12 V")]));
  kr("TP-580RXR", "convertisseur", false, tout([kHdbt("HDBT In", "in"), hdmiOut(), kIr(), db9("RS-232", "io"), dc("12", "Alimentation 12 V")]));
  kr("TP-590TXR", "convertisseur", false, tout([hdmiIn(), p("Audio In (3,5 mm)", "mini-jack-3-5-trs", ASYM, "in"), kHdbt("HDBT Out", "out"), kIr(),
    p("USB 2.0 (USB-B)", "usb-b", U2, "io"), term("RS-232 (liaison)", "io"), term("RS-232 (contrôle)", "io"), eth("Ethernet", ["eth-100"]), dc("48", "Alimentation 48 V")]));
  // Page : « PoE receiver » (alimentation par le lien HDBT, type non précisé) non modélisé : verifie:false.
  kr("TP-590RXR", "convertisseur", false, tout([kHdbt("HDBT In", "in"), hdmiOut(), p("Audio Out (3,5 mm)", "mini-jack-3-5-trs", ASYM, "out"), kIr()],
    serie("USB 2.0 (USB-A)", 4, "usb-a", U2, "io"), [term("RS-232 (liaison)", "io"), term("RS-232 (contrôle)", "io"), eth("Ethernet", ["eth-100"]), dc("12", "Alimentation 12 V")]));

  // ================================================================= AJA
  const AJ = "https://www.aja.com/products/";
  const aja = (modele, url, verifie, ports) => add("AJA", "aja", modele, "convertisseur", AJ + url, verifie, ports);
  const ajaCat = (modele, categorie, url, verifie, ports) => add("AJA", "aja", modele, categorie, AJ + url, verifie, ports);
  const rcaL = (prefixe, sens) => [p(prefixe + " L", "rca", ASYM, sens), p(prefixe + " R", "rca", ASYM, sens)];
  const molex = () => serie("Alimentation (Molex 4 broches)", 2, "molex-4pin", ["alim-dc-12v"], "in");
  const kumo = (modele, url, nb, sdi) => ajaCat(modele, "matrice-video", url, true, tout(
    serie("SDI In", nb, "bnc", sdi, "in"), serie("SDI Out", nb, "bnc", sdi, "out"), serie("Ref In", 2, "bnc", REF, "in"),
    [eth("Ethernet"), p("USB (Mini-USB)", "usb-mini-b", U2, "io"), db9("RS-422", "io", RS422)], molex()));
  kumo("KUMO 1616-12G", "kumo-1616-12g", 16, S12);
  kumo("KUMO 3232-12G", "kumo-3232-12g", 32, S12);
  kumo("KUMO 6464-12G", "kumo-6464-12g", 64, S12);
  kumo("KUMO 1616", "kumo-1616", 16, S3);
  kumo("KUMO 3232", "kumo-3232", 32, S3);
  kumo("KUMO 6464", "kumo-6464", 64, S3);
  // Mini-convertisseurs : l'USB de configuration a un connecteur non nommé (omis) : verifie:false, sauf si la page n'en cite pas.
  aja("Hi5-12G", "hi5-12g", false, tout([p("SDI In", "bnc", S12, "in"), hdmiOut()], rcaL("Audio Out", "out"), [dc("5", "Alimentation DC")]));
  aja("Hi5-4K-Plus", "hi5-4k-plus", false, tout(serie("SDI In", 4, "bnc", S3, "in"), [hdmiOut(), dc("5", "Alimentation DC")]));
  aja("HA5-4K", "ha5-4k", false, tout([hdmiIn()], serie("SDI Out", 4, "bnc", S3, "out"), [dc("5", "Alimentation DC")]));
  aja("Hi5-3G", "hi5-3g", false, tout(serie("SDI In", 2, "bnc", S3, "in"), [hdmiOut("HDMI Out", H14)], rcaL("Audio Out", "out"), [dc("5", "Alimentation DC")]));
  aja("Hi5-Plus", "hi5-plus", false, tout([p("SDI In", "bnc", S3, "in"), hdmiOut("HDMI Out", H14)], rcaL("Audio Out", "out"), [dc("5", "Alimentation DC")]));
  aja("HA5", "ha5", false, tout([hdmiIn("HDMI In", H14)], serie("SDI Out", 2, "bnc", S3, "out"), [dc("5", "Alimentation DC")]));
  aja("HA5-Plus", "ha5-plus", false, tout([hdmiIn("HDMI In", H14), p("SDI Out", "bnc", S3, "out")], rcaL("Audio In", "in"), [dc("5", "Alimentation DC")]));
  ajaCat("12GDA", "distribution-video", "12gda", false, tout([p("SDI In", "bnc", S12, "in")], serie("SDI Out", 6, "bnc", S12, "out"), [dc("12", "Alimentation DC (5-20 V)")]));
  ajaCat("3GDA", "distribution-video", "3gda", false, tout([p("SDI In", "bnc", S3, "in")], serie("SDI Out", 6, "bnc", S3, "out"), [dc("5", "Alimentation DC (5-18 V)")]));
  // HDP3 : sortie SDI en boucle et USB cités sans nombre (omis).
  aja("HDP3", "hdp3", false, tout([p("SDI In", "bnc", S3, "in"), dvi("DVI-D Out", "out")], rcaL("Audio Out", "out")));
  aja("ROI-HDMI", "roi-hdmi", false, tout([hdmiIn("HDMI In", H14), hdmiOut("HDMI Loop Out", H14), p("SDI Out", "bnc", S3, "out"), p("Audio In", "mini-jack-3-5-trs", ASYM, "in")]));
  aja("U-TAP SDI", "u-tap-sdi", false, tout([p("SDI In", "bnc", S3, "in"), p("SDI Loop Out", "bnc", S3, "out")]));
  aja("U-TAP HDMI", "u-tap-hdmi", false, tout([hdmiIn("HDMI In", H14)]));
  // HELO / HELO Plus : encodeurs (SDI + HDMI, Ethernet, USB et SD) ; alimentation 4 broches XLR miniature verrouillable lue pour Plus seulement.
  ajaCat("HELO Plus", "encodeur-decodeur", "helo-plus", false, tout([p("SDI In", "bnc", S3, "in"), p("SDI Out", "bnc", S3, "out"),
    hdmiIn("HDMI In", H14), hdmiOut("HDMI Out", H14), p("Audio In", "mini-jack-3-5-trs", ASYM, "in"), p("Audio Out", "mini-jack-3-5-trs", ASYM, "out"),
    eth("Ethernet"), p("USB (Micro, eMini-Setup)", "usb-micro-b", U2, "io"), dc("12", "Alimentation 12 V (XLR 4 broches)", "xlr4-m")]));
  ajaCat("HELO", "encodeur-decodeur", "helo", false, tout([p("SDI In", "bnc", S3, "in"), p("SDI Out", "bnc", S3, "out"),
    hdmiIn("HDMI In", H14), hdmiOut("HDMI Out", H14), p("Audio In", "mini-jack-3-5-trs", ASYM, "in"), p("Audio Out", "mini-jack-3-5-trs", ASYM, "out"), eth("Ethernet")]));
  // Enregistreurs Ki Pro : alimentation en double, partie des nombres / types non lus : verifie:false.
  ajaCat("Ki Pro Ultra 12G", "enregistreur", "ki-pro-ultra-12g", false, tout([p("SDI 12G I/O", "bnc", S12, "io")], serie("SDI 3G I/O", 3, "bnc", S3, "io"),
    [p("HDMI In", "hdmi-a", H20, "in"), p("HDMI Out", "hdmi-a", H20, "out"), eth("Ethernet")]));
  ajaCat("Ki Pro Ultra Plus", "enregistreur", "ki-pro-ultra-plus", false, tout(serie("SDI In", 4, "bnc", S3, "in"), serie("SDI Out", 4, "bnc", S3, "out"),
    serie("Fibre In (SFP)", 4, "fibre-lc", ["fibre-video-sm"], "in"), serie("Fibre Out (SFP)", 4, "fibre-lc", ["fibre-video-sm"], "out"),
    [hdmiIn("HDMI In", H14), hdmiOut("HDMI Out", H14), p("LTC In", "bnc", LTC, "in"), p("LTC Out", "bnc", LTC, "out")], serie("Ref In", 2, "bnc", REF, "in"),
    [db9("RS-422", "io", RS422), p("Headphone", "mini-jack-3-5-trs", ["audio-casque"], "out"), eth("Ethernet")], rcaL("Audio Out", "out"),
    serie("Alimentation (XLR 4 broches)", 2, "xlr4-m", ["alim-dc-12v"], "in")));
  ajaCat("Ki Pro Ultra", "enregistreur", "ki-pro-ultra", false, tout(serie("SDI In", 4, "bnc", S3, "in"), serie("SDI Out", 4, "bnc", S3, "out"),
    serie("Fibre In (SFP)", 4, "fibre-lc", ["fibre-video-sm"], "in"), serie("Fibre Out (SFP)", 4, "fibre-lc", ["fibre-video-sm"], "out"),
    [hdmiIn("HDMI In", H14), hdmiOut("HDMI Out", H14), p("LTC In", "bnc", LTC, "in"), p("LTC Out", "bnc", LTC, "out")], serie("Ref In", 2, "bnc", REF, "in"),
    [db9("RS-422", "io", RS422), p("Headphone", "mini-jack-3-5-trs", ["audio-casque"], "out"), eth("Ethernet")], rcaL("Audio Out", "out"),
    [p("Alimentation (XLR 4 broches)", "xlr4-m", ["alim-dc-12v"], "in")]));
  ajaCat("Ki Pro Rack", "enregistreur", "ki-pro-rack", false, tout(serie("SDI In", 2, "bnc", S3, "in"), [p("SDI Out", "bnc", S3, "out")],
    serie("AES In", 4, "bnc", ["aes3id"], "in"), serie("AES Out", 4, "bnc", ["aes3id"], "out"), serie("Audio In (XLR)", 2, "xlr3-f", SYM, "in"),
    serie("Audio Out (XLR)", 2, "xlr3-m", SYM, "out"), [p("Headphone", "mini-jack-3-5-trs", ["audio-casque"], "out"), p("LTC In", "bnc", LTC, "in"), p("LTC Out", "bnc", LTC, "out")],
    serie("Ref In", 2, "bnc", REF, "in"), [db9("RS-422", "io", RS422), eth("Ethernet")]));
  ajaCat("Ki Pro Quad", "enregistreur", "ki-pro-quad", false, tout(serie("SDI In", 4, "bnc", S3, "in"), serie("SDI Out", 4, "bnc", S3, "out"),
    [p("SDI Monitor Out", "bnc", SHD, "out"), hdmiOut("HDMI Monitor Out", H14)], serie("Audio In (XLR)", 2, "xlr3-f", SYM, "in"),
    [p("Headphone", "mini-jack-3-5-trs", ["audio-casque"], "out"), p("LTC In", "bnc", LTC, "in"), eth("Ethernet")]));
  ajaCat("Ki Pro GO", "enregistreur", "ki-pro-go", false, tout(serie("SDI In", 4, "bnc", S3, "in"), serie("HDMI In", 4, "hdmi-a", H14, "in"),
    serie("SDI Out", 5, "bnc", S3, "out"), [hdmiOut("HDMI Out", H14)], serie("Audio In (XLR)", 2, "xlr3-f", SYM, "in"),
    [p("Headphone", "mini-jack-3-5-trs", ["audio-casque"], "out")], rcaL("Audio Out", "out"), serie("Ref In", 2, "bnc", REF, "in"),
    [eth("LAN"), p("Alimentation (XLR 4 broches)", "xlr4-m", ["alim-dc-12v"], "in")]));
  ajaCat("FS4", "convertisseur", "fs4", false, tout(serie("SDI In", 4, "bnc", S3, "in"), serie("SDI Out", 4, "bnc", S3, "out"),
    [p("SDI Monitor Out", "bnc", S3O, "out"), hdmiOut("HDMI Monitor Out", H14)], serie("Ref In", 2, "bnc", REF, "in"), [eth("Ethernet")]));
  ajaCat("FS2", "convertisseur", "fs2", false, tout(serie("SDI In", 2, "bnc", S3, "in"), serie("SDI Out", 2, "bnc", S3, "out"), serie("Ref In", 2, "bnc", REF, "in"), [eth("Ethernet", ["eth-100"])]));
  ajaCat("Corvid 44 12G", "convertisseur", "corvid-44-12g", false, tout(serie("SDI 12G I/O", 4, "hd-bnc", S12, "io"), [p("Ref In", "hd-bnc", REF, "in"), p("PCI Express", "pcie", [], "io")] /* PCIe : carte interne, pas de signal de référence équivalent (signaux vides) */));
  // Ajouts : USB de configuration sans connecteur nommé (omis) ou nombre de HDMI / alimentation non lus : verifie:false.
  aja("HA5-12G", "ha5-12g", false, tout([hdmiIn("HDMI In", H20), p("SDI Out", "bnc", S12, "out")], rcaL("Audio In", "in"), [dc("5", "Alimentation DC (5-16 V)")]));
  ajaCat("Ki Pro GO2", "enregistreur", "ki-pro-go2", false, tout(serie("SDI In", 4, "bnc", S3, "in"), serie("HDMI In", 4, "hdmi-a", H14, "in"),
    serie("SDI Out", 5, "bnc", S3, "out"), [hdmiOut("HDMI Out", H14)], serie("Audio In (XLR)", 2, "xlr3-f", SYM, "in"),
    [p("Headphone", "mini-jack-3-5-trs", ["audio-casque"], "out")], rcaL("Audio Out", "out"), serie("Ref In", 2, "bnc", REF, "in"), [eth("LAN")]));
  // Io : interfaces Thunderbolt ; le DB-25 (audio analogique 8 voies, sortie seule sur Io 4K Plus) n'est pas modélisé.
  ajaCat("Io X3", "convertisseur", "io-x3", false, tout(serie("Thunderbolt 3", 2, "usb-c", ["usb-4"], "io"), serie("SDI I/O", 4, "bnc", S3, "io"),
    [hdmiIn("HDMI In", H14), hdmiOut("HDMI Out", H14), p("Headphone", "mini-jack-3-5-trs", ["audio-casque"], "out"), refIn("Ref In"),
     p("LTC In", "bnc", LTC, "in"), p("LTC Out", "bnc", LTC, "out"), db9("RS-422", "io", RS422), dc("12", "Alimentation 12 V (XLR 4 broches)", "xlr4-m")]));
  ajaCat("Io 4K Plus", "convertisseur", "io-4k-plus", false, tout(serie("Thunderbolt 3", 2, "usb-c", ["usb-4"], "io"), serie("SDI I/O", 4, "bnc", S3, "io"),
    [p("4K / UltraHD Down-Conversion Out", "bnc", S3, "out"), p("LTC Out", "bnc", LTC, "out"), refIn("Ref / LTC In"), db9("RS-422", "io", RS422)]));
  ajaCat("Io XT", "convertisseur", "io-xt", false, tout(serie("Thunderbolt", 2, "mini-displayport", [], "io"), [refIn("Ref / LTC In"), db9("RS-422", "io", RS422)]));

  // ================================================================= Fix round 1 : Sony (pages pro.sony), Canon, Atomos, Decimator, Magewell
  // Pages lues dans le navigateur intégré (WebFetch bloqué sur ces sites). Version HDMI jamais indiquée -> hdmi-1-4 et verifie:false.
  const SP = "https://pro.sony/ue_US/products/ptz-network-cameras/";
  const sony = (modele, url, ports) => add("Sony", "sony", modele, "camera", SP + url, false, ports);
  const soPtz = () => tout(
    [p("SDI Out", "bnc", S3O, "out"), hdmiOut("HDMI Out")], serie("VISCA RS-422", 2, "rj45", RS422, "io"),
    [lan("LAN (VISCA over IP, PoE+)", E1.concat(["poe-at"]))], serie("Mic In", 2, "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"),
    [dc("12", "DC In 12 V (IEC 60130-10 type 4)", "dc-baril")]);
  // Page BRC-X400 : version HDMI non indiquée, port S700PTP RJ-45 (protocole Sony, sans signal de référence).
  sony("BRC-X400", "brc-x400", tout(soPtz(), [p("S700PTP", "rj45", [], "io"), p("Ext Sync In", "bnc", ["genlock-trilevel", "genlock-blackburst"], "in")]));
  sony("SRG-X400", "srg-x400", soPtz());
  sony("SRG-X120", "srg-x120", soPtz());
  // SRG-A40 / A12 : tronqué après « Network RJ-45 » (débit non lu, E1 supposé) ; alimentation DC 19,5 V, prise non nommée (signal alim-dc-19v5 ajouté aux références).
  const soA = () => tout([p("SDI Out", "bnc", S3O, "out"), hdmiOut("HDMI Out"), p("Audio In", "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"),
    p("VISCA In", "rj45", RS422, "in"), p("VISCA Out", "rj45", RS422, "out"), lan("Network")], [p("DC In 19,5 V (connecteur non précisé)", "dc-verrouillage", ["alim-dc-19v5"], "in")]);
  sony("SRG-A40", "srg-a40", soA());
  sony("SRG-A12", "srg-a12", soA());
  // Canon : SDI « BNC output only », débit non indiqué (HD / 3G supposé) ; DC 24 V, prise non nommée (« connecteur non précisé »).
  const CA = "https://www.canon-europe.com/ptz-cameras/";
  add("Canon", "canon", "CR-N500", "camera", CA + "cr-n500/specifications/", false, tout(
    [p("SDI Out", "bnc", S3O, "out"), hdmiOut("HDMI Out"), p("Gen-Lock In", "bnc", REF, "in"), p("RS-422", "rj45", RS422, "io"),
     lan("LAN (PoE+)", E1.concat(["poe-at"])), p("Audio In 1 (XLR)", "xlr3-f", SYM.concat(["audio-micro"]), "in"), p("Audio In 2 (XLR)", "xlr3-f", SYM.concat(["audio-micro"]), "in"),
     p("Mic In (3,5 mm)", "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"), p("USB Type-A", "usb-a", U2, "io"), dc("24", "DC In 24 V (connecteur non précisé)")]));
  add("Canon", "canon", "CR-N300", "camera", CA + "cr-n300/specifications/", false, tout(
    [p("SDI Out", "bnc", S3O, "out"), hdmiOut("HDMI Out"), p("RS-422", "rj45", RS422, "io"), lan("LAN (PoE+)", E1.concat(["poe-at"])),
     p("Mic In (3,5 mm)", "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"), p("USB Type-A", "usb-a", U2, "io"),
     p("USB Type-C", "usb-c", U3, "io"), dc("24", "DC In 24 V (connecteur non précisé)")]));
  // Atomos : pages tech-specs lues avec filtre par mots-clés ; modules optionnels (Atomos Connect : SDI, Ethernet) omis ; USB-C média non confirmé sur la même page.
  const AT = "https://www.atomos.com/tech-specs/";
  add("Atomos", "atomos", "Ninja Ultra", "enregistreur", AT + "ninja-ultra/", false, tout(
    [hdmiIn("HDMI In", H20), hdmiOut("HDMI Out", H20), p("Audio In (3,5 mm)", "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"),
     p("Audio Out / Headphone (3,5 mm)", "mini-jack-3-5-trs", ["audio-ligne-asym", "audio-casque"], "out"), dc("12", "DC In (jack verrouillable 5,5 / 2,1 mm)")]));
  add("Atomos", "atomos", "Shogun Ultra", "enregistreur", AT + "shogun-ultra/", false, tout(
    [hdmiIn("HDMI In", H20), p("SDI In", "bnc", S12, "in"), hdmiOut("HDMI Out", H20), p("SDI Loop / Play Out", "bnc", S12, "out"),
     eth("Ethernet (RJ45)"), p("Audio In (3,5 mm)", "mini-jack-3-5-trs", ["audio-micro", "audio-ligne-asym"], "in"), dc("12", "DC In (jack verrouillable 5,5 / 2,1 mm)")]));
  // Decimator : fiche PDF ; USB (type non nommé) omis ; HDMI de type A, version non indiquée.
  add("Decimator", "decimator", "MD-QUAD", "distribution-video", "https://www.markertek.com/Attachments/Specifications/Decimator/DEC-MD-QUAD_Data_Sheet.pdf", false, tout(
    serie("SDI In", 4, "bnc", S3, "in"), [p("SDI Out", "bnc", S3, "out"), hdmiOut("HDMI Out"), p("GPI", "rj45", ["gpio"], "io"),
    p("RS-422 / 485 (UMD, tallies)", "rj45", RS422.concat(["serie-rs485"]), "io"), dc("12", "DC In 5-24 V (socket verrouillable)")]));
  // Magewell : la page ne liste ni les ports réseau ni leur nombre au-delà de « entrée + boucle » : verifie:false.
  add("Magewell", "magewell", "Pro Convert HDMI 4K Plus", "encodeur-decodeur", "https://www.magewell.com/products/pro-convert-hdmi-4k-plus", false, tout(
    [hdmiIn("HDMI In"), hdmiOut("HDMI Loop Out")]));
  add("Magewell", "magewell", "Pro Convert SDI 4K Plus", "encodeur-decodeur", "https://www.magewell.com/products/pro-convert-sdi-4k-plus", false, tout(
    [p("SDI In (6G)", "bnc", S6, "in"), p("SDI Loop Out", "bnc", S6, "out")]));
})();

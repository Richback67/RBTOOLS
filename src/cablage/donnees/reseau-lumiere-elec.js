"use strict";
// Réseau, lumière, électrique + catalogue de câbles génériques. Chargé après references.js (qui crée CB_ORIGINE), sans dépendre de base.js (chargé avant ou après selon la page) : aides locales.
// Domaines des catégories : reseau, lumiere, electrique.
// Règle des sources : `source` est la page effectivement lue pour ce modèle pendant ce travail (page produit constructeur, fiche Thomann, KB Netgear,
//   datasheet Cisco) ; les noms de modèles viennent de ces pages. Aucune URL écrite de mémoire.
// verifie:true  = chaque port de la fiche est donné par la page, aux inférences documentées près :
//   « EtherCON » -> ethercon ; « RJ45 / RJ-45 » -> rj45 ; « SFP » -> sfp, « SFP+ » -> sfp-plus, « SFP28 » -> sfp-plus (même cage), « QSFP » -> qsfp ;
//   « Neutrik 5 pin XLR female / male » (DMX) -> dmx-xlr5-f / dmx-xlr5-m (THRU = femelle par convention) ; « PowerCON TRUE1 » -> powercon-true1 (signal alim-230-16a) ;
//   « IEC C14 » -> iec-c14 (signal alim-230-10a) ; « USB-C (serial) » -> usb-c ; « CEE 5 pôles 400 V » -> p17-16a-tri / p17-32a-tri ;
//   « protective contact / earthed socket type F » -> schuko ; « 10/100/1000BASE-T » -> ['eth-100','eth-1g'] ; « 1 Gbps » seul -> ['eth-1g'] ;
//   « PoE+ / 802.3at » -> poe-at ; « 802.3af » -> poe-af ; un connecteur nommé une fois sans nombre = 1.
//   PoE++ / 802.3bt sans type (règle 9) : aucun signal poe-bt* n'est ajouté, la fiche le dit en commentaire.
//   Une option d'usine (modèle PoE, 2e alimentation, sorties fibre au choix) n'est pas modélisée : la fiche décrit le modèle de base.
// Convention P17 : références.js n'a qu'un id par type de P17 (fiche et prise) : le même id sert pour l'embase, la prise et la fiche du câble.
//   Sur une distribution, l'entrée est l'embase mâle et les départs sont des prises femelles, avec le même id.
// verifie:false = au moins un port, nombre, connecteur ou alimentation n'est pas donné par la page (commentaire de chaque fiche).
//   Cas répétés : prise secteur non précisée sur la page -> iec-c14 supposé ; « Power Twist » -> powercon-bleu (entrée) / powercon-gris (sortie) supposés,
//   « Power Twist TR1 / True 1 » -> powercon-true1 supposé ; jack DC non nommé -> dc-verrouillage ; port PoE d'un nœud non précisé -> tous les ports réseau.
// Ports omis car sans connecteur de référence ou non précisés : contacts secs (LumiNode 1/2), USB du LumiNode 1, entrées de déclenchement (Avolites D7-215),
//   S/PDIF de la grandMA3, lampe de pupitre 12 V (Avolites), écrans externes dont le nombre n'est pas précisé.
// Pas de poids ni de hauteur en U sauf quand la page les donne ; u vaut 0 sinon.
// Pas de routeur / point d'accès Cisco ou Netgear, pas de grandMA3 light/compact, ChamSys, Pathport : pages bloquées ou non lues (voir rapport).
(function(){
  // Même règle que CB.slug (R15) : sans accents, « + » -> « plus ».
  const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const p = (nom, connecteur, signaux, sens) => ({ id: slug(nom), nom, connecteur, signaux, sens });
  const suite = (prefixe, de, a, connecteur, signaux, sens) => {
    const r = [];
    for(let i = de; i <= a; i++) r.push(p(prefixe + " " + i, connecteur, signaux.slice(), sens));
    return r;
  };
  const serie = (prefixe, nb, connecteur, signaux, sens) => suite(prefixe, 1, nb, connecteur, signaux, sens);
  const tout = (...l) => [].concat(...l);

  // Signaux nommés
  const RJ = ["eth-100", "eth-1g"];                 // 10/100/1000BASE-T
  const RJ_AT = ["eth-100", "eth-1g", "poe-at"];    // PoE+ (802.3at)
  const RJ_AF = ["eth-100", "eth-1g", "poe-af", "poe-at"];
  const G1 = ["eth-1g"];                            // « 1 Gbps » ou SFP 1 G
  const SFPP = ["eth-1g", "eth-10g"];               // SFP+ 10G / 1G
  const DMX = ["dmx512"];
  const DMXR = ["dmx512", "rdm"];
  const ARTNET = ["artnet", "sacn"];
  const AC10 = ["alim-230-10a"];
  const AC16 = ["alim-230-16a"];
  const C14 = () => p("AC In", "iec-c14", AC10.slice(), "in");
  const C14_suppose = () => p("AC In (supposé)", "iec-c14", AC10.slice(), "in");
  const true1Io = () => p("Power In/Out (TRUE1)", "powercon-true1", AC16.slice(), "io");

  const liste = CB_ORIGINE.appareils;
  const add = (marque, prefixe, modele, categorie, source, verifie, ports, u, poids) => {
    const f = { id: prefixe + "." + slug(modele), marque, modele, categorie, u: u || 0, source, verifie, ports };
    if(poids) f.poids = poids;
    liste.push(f);
  };

  // ================================================================= Luminex : GigaCore (switchs AV)
  const LX = "https://www.luminex.be/products/";
  const gc = (modele, page, verifie, ports, u, poids) => add("Luminex", "luminex", modele, "switch", LX + "gigacore/" + page + "/", verifie, ports, u, poids);
  const lan = (nb) => serie("Port", nb, "rj45", G1, "io");
  // 10i : 8 RJ45 1 Gbps + 2 SFP+ ; sortie série « NA » ; IEC C14. PoE++ optionnel (modèle -POE) non modélisé.
  gc("GigaCore 10i", "gigacore-10i", true, tout(lan(8), serie("SFP+", 2, "sfp-plus", SFPP, "io"), [C14()]), 0, 2.2);
  // 16i : 12 RJ45 1 Gbps + 4 SFP+ + USB-C série ; IEC C14.
  gc("GigaCore 16i", "gigacore-16i", true, tout(lan(12), serie("SFP+", 4, "sfp-plus", SFPP, "io"),
    [p("Console (USB-C serial)", "usb-c", ["serie-rs232"], "io"), C14()]), 0, 2.4);
  // 30i (variante 10 Gb) : 24 RJ45 1 Gbps + 6 SFP+ + USB-C série ; un C14 par alimentation, 2e alimentation en option.
  gc("GigaCore 30i", "gigacore-30i", true, tout(lan(24), serie("SFP+", 6, "sfp-plus", SFPP, "io"),
    [p("Console (USB-C serial)", "usb-c", ["serie-rs232"], "io"), p("AC In (PSU 1)", "iec-c14", AC10.slice(), "in"), p("AC In (PSU 2, option)", "iec-c14", AC10.slice(), "in")]), 0, 4.56);
  // S30-I : 24 RJ45 + 6 SFP (1 Gbps), TRUE1 en entrée, pas de redondance.
  gc("GigaCore S30-I", "gigacore-s30-i", true, tout(lan(24), serie("SFP", 6, "sfp", G1, "io"), [p("Power In (TRUE1)", "powercon-true1", AC16.slice(), "in")]), 0, 3.3);
  // O26-I : 20 SFP+, 4 SFP28 (cage sfp-plus, 25/10 Gbps), 2 QSFP (40 Gbps ou 4x10), 2 TRUE1 en entrée.
  gc("GigaCore O26-I", "gigacore-o26-i", true, tout(serie("SFP+", 20, "sfp-plus", SFPP, "io"), serie("SFP28", 4, "sfp-plus", ["eth-10g", "eth-25g"], "io"),
    serie("QSFP", 2, "qsfp", ["eth-10g", "eth-40g"], "io"), [p("Power In 1 (TRUE1)", "powercon-true1", AC16.slice(), "in"), p("Power In 2 (TRUE1)", "powercon-true1", AC16.slice(), "in")]), 1);
  // 16t : 8 RJ45 (arrière) + 8 etherCON (4 avant, 4 arrière) 1 Gbps, TRUE1 in/out ; pas de fibre.
  gc("GigaCore 16t", "gigacore-16t", true, tout(serie("RJ45", 8, "rj45", G1, "io"), serie("etherCON", 8, "ethercon", G1, "io"), [true1Io()]), 0, 4);
  // 20t : 8 etherCON + 8 RJ45 1 Gbps, 4 SFP+ (arrière), TRUE1 in/out.
  gc("GigaCore 20t", "gigacore-20t", true, tout(serie("etherCON", 8, "ethercon", G1, "io"), serie("RJ45", 8, "rj45", G1, "io"), serie("SFP+", 4, "sfp-plus", SFPP, "io"), [true1Io()]), 0, 4);
  // 10t : 8 etherCON 1 Gbps + TRUE1 ; 2 sorties fibre en option (Neutrik DUO/QUAD ou Fiberfox selon le code produit) non modélisées.
  gc("GigaCore 10t", "gigacore-10t", false, tout(serie("etherCON", 8, "ethercon", G1, "io"), [p("Power In (TRUE1)", "powercon-true1", AC16.slice(), "in")]), 0, 3.4);
  // 16tf : 12 etherCON 1 Gbps (avant) + 4 ports fibre à connecteur au choix (OpticalCON, Fiberfox ou etherCON) non modélisés ; TRUE1 in/out.
  gc("GigaCore 16tf", "gigacore-16tf", false, tout(serie("etherCON", 12, "ethercon", G1, "io"), [true1Io()]), 0, 4);
  // 10t-IP : 8 etherCON IP65 1 Gbps ; fibre optionnelle de type non précisé ; entrée « IP65 powercon » (type A / B non précisé) -> powercon-bleu supposé.
  gc("GigaCore 10t-IP", "gigacore-10t-ip", false, tout(serie("etherCON", 8, "ethercon", G1, "io"), [p("Power In (powerCON IP65, supposé bleu)", "powercon-bleu", AC16.slice(), "in")]), 0, 7.8);

  // ================================================================= Luminex : LumiNode (Art-Net / sACN <-> DMX)
  const ln = (modele, page, verifie, ports, u, poids) => add("Luminex", "luminex", modele, "noeud-dmx", LX + "luminode/" + page + "/", verifie, ports, u, poids);
  const netLn = (poe) => ["eth-100", "eth-1g"].concat(ARTNET, poe ? ["poe-af"] : []);
  const dmxLn = (nb) => serie("DMX", nb, "dmx-xlr5-f", DMXR, "io");
  // 4 : 4 XLR5 femelle configurables, 2 etherCON ; PoE af classe 0 « via Ethernet » (port non précisé -> les deux) + TRUE1.
  ln("LumiNode 4", "luminode-4", false, tout(dmxLn(4), serie("Network", 2, "ethercon", netLn(true), "io"), [p("Power In (TRUE1)", "powercon-true1", AC16.slice(), "in")]), 0, 1.42);
  // 12 : 12 XLR5 femelle, 2 etherCON, TRUE1 In/Out ; PoE af sur un port non précisé. 1U.
  ln("LumiNode 12", "luminode-12", false, tout(dmxLn(12), serie("Network", 2, "ethercon", netLn(true), "io"), [true1Io()]), 1, 1.96);
  // 2 : 2 XLR5, 2 etherCON, alimentation par PoE af uniquement (port non précisé) ; contact sec omis (connecteur non précisé).
  ln("LumiNode 2", "luminode-2", false, tout(dmxLn(2), serie("Network", 2, "ethercon", netLn(true), "io")), 0, 0.9);
  // 1 : 1 XLR5, 1 etherCON (PoE af) ; port USB (dongle Ethernet) non modélisé : type de connecteur non précisé.
  ln("LumiNode 1", "luminode-1", false, tout(dmxLn(1), [p("Network", "ethercon", netLn(true), "io")]), 0, 0.42);
  // 8-IP : 8 XLR5 IP65, 2 etherCON IP65 (un seul avec PoE af, lequel n'est pas précisé), « IP65 powercon » (type non précisé).
  ln("LumiNode 8-IP", "luminode-8-ip", false, tout(dmxLn(8), serie("Network", 2, "ethercon", netLn(true), "io"), [p("Power In (powerCON IP65, supposé bleu)", "powercon-bleu", AC16.slice(), "in")]), 0, 7.2);
  // 4 Wall : 4 XLR5 femelle, etherCON en façade, RJ45 à l'arrière avec PoE af (seule alimentation, pas de prise secteur).
  ln("LumiNode 4 Wall", "luminode-4wall", true, tout(dmxLn(4), [p("Network Front (etherCON)", "ethercon", netLn(false), "io"), p("Network Rear (PoE)", "rj45", netLn(true), "io")]), 0, 0.8);

  // ================================================================= Luminex : LumiSplit (splitters DMX)
  const ls = (modele, page, verifie, ports, u, poids) => add("Luminex", "luminex", modele, "noeud-dmx", LX + "lumisplit/" + page + "/", verifie, ports, u, poids);
  // 1.6 : « 1x 5 pin XLR (male - front) » en entrée ; 6 sorties + 1 thru en XLR5 femelle ; TRUE1 In/Out ; RDM.
  ls("LumiSplit 1.6", "lumisplit-1-6", true, tout([p("DMX In", "dmx-xlr5-m", DMXR, "in")], serie("DMX Out", 6, "dmx-xlr5-f", DMXR, "out"), [p("DMX Thru", "dmx-xlr5-f", DMXR, "out"), true1Io()]));
  // 2.10 : 2 entrées XLR5 mâle (avant), 2 thru à l'arrière (« même connecteur », genre ambigu -> femelle par convention), 10 sorties XLR5 femelle ; TRUE1 In/Out.
  ls("LumiSplit 2.10", "lumisplit-2-10", false, tout(serie("DMX In", 2, "dmx-xlr5-m", DMXR, "in"), serie("DMX Thru", 2, "dmx-xlr5-f", DMXR, "out"),
    serie("DMX Out", 10, "dmx-xlr5-f", DMXR, "out"), [true1Io()]), 0, 2.54);
  // 2.10 (Ethercon) : DMX sur etherCON : 2 entrées (avant), 2 thru (arrière), 10 sorties ; TRUE1 In/Out ; RDM non indiqué sur cette page.
  ls("LumiSplit 2.10 (Ethercon)", "lumisplit-2-10-ethercon", true, tout(serie("DMX In", 2, "ethercon", DMX, "in"), serie("DMX Thru", 2, "ethercon", DMX, "out"),
    serie("DMX Out", 10, "ethercon", DMX, "out"), [true1Io()]), 0, 2.54);

  // ================================================================= Netgear AV M4250 (switchs AV)
  // Source : KB Netgear (13 modèles) ; pour 4 modèles la fiche Thomann du même modèle donne en plus les ports de gestion.
  // Prise secteur non précisée par les pages -> iec-c14 supposé (verifie:false pour tous). PoE++ (802.3bt) sans type : pas de signal poe-bt*.
  const NGKB = "https://kb.netgear.com/000064904/NETGEAR-AV-Line-of-Fully-Managed-Switches-M4250-Series";
  const TH = "https://www.thomannmusic.com/";
  const ng = (modele, url, ports) => add("Netgear", "netgear", modele, "switch", url, false, ports);
  const poeP = (n, sig) => serie("PoE Port", n, "rj45", sig || RJ_AT, "io");
  const mgmt = () => [p("Management (OOB)", "rj45", G1, "io"), p("Console (USB-C)", "usb-c", ["serie-rs232"], "io"), p("Console (RJ45 RS-232)", "rj45", ["serie-rs232"], "io")];
  ng("M4250-9G1F-PoE+", NGKB, tout(poeP(8), suite("Port", 9, 9, "rj45", RJ, "io"), [p("SFP 1", "sfp", G1, "io"), C14_suppose()]));
  // 8G2XF : fiche Thomann : 8 PoE+, 2 SFP+, OOB, console USB-C + RJ45 RS-232, USB-A (stockage, débit non précisé -> usb-2).
  ng("M4250-8G2XF-PoE+", "https://www.thomann.gr/netgear_av_m4250_10_port_8g2xf_poe.htm", tout(poeP(8), serie("SFP+", 2, "sfp-plus", SFPP, "io"), mgmt(), [p("USB (stockage)", "usb-a", ["usb-2"], "io"), C14_suppose()]));
  ng("M4250-10G2F-PoE+", TH + "netgear_gsm4212p_100eus.htm", tout(poeP(8), suite("Port", 9, 10, "rj45", RJ, "io"), serie("SFP", 2, "sfp", G1, "io"), mgmt(), [C14_suppose()]));
  ng("M4250-10G2XF-PoE+", TH + "netgear_av_m4250_12_port_10g2xf_poe.htm", tout(poeP(8), suite("Port", 9, 10, "rj45", RJ, "io"), serie("SFP+", 2, "sfp-plus", SFPP, "io"), mgmt(), [C14_suppose()]));
  ng("M4250-10G2XF-PoE++", NGKB, tout(serie("PoE++ Port", 8, "rj45", RJ, "io"), suite("Port", 9, 10, "rj45", RJ, "io"), serie("SFP+", 2, "sfp-plus", SFPP, "io"), [C14_suppose()]));
  // 26G4F-PoE+ : 24 PoE+ + 2 RJ45 + 4 SFP 1G (KB) ; ports de gestion non donnés pour ce modèle -> omis.
  ng("M4250-26G4F-PoE+", NGKB, tout(poeP(24), suite("Port", 25, 26, "rj45", RJ, "io"), serie("SFP", 4, "sfp", G1, "io"), [C14_suppose()]));
  ng("M4250-26G4XF-PoE+", TH + "netgear_av_m4250_30_port_26g4xf_poe.htm", tout(poeP(24), suite("Port", 25, 26, "rj45", RJ, "io"), serie("SFP+", 4, "sfp-plus", SFPP, "io"), mgmt(), [C14_suppose()]));
  ng("M4250-26G4F-PoE++", NGKB, tout(serie("PoE++ Port", 24, "rj45", RJ, "io"), suite("Port", 25, 26, "rj45", RJ, "io"), serie("SFP", 4, "sfp", G1, "io"), [C14_suppose()]));
  ng("M4250-40G8F-PoE+", NGKB, tout(poeP(40), serie("SFP", 8, "sfp", G1, "io"), [C14_suppose()]));
  ng("M4250-40G8XF-PoE+", NGKB, tout(poeP(40), serie("SFP+", 8, "sfp-plus", SFPP, "io"), [C14_suppose()]));
  ng("M4250-40G8XF-PoE++", NGKB, tout(serie("PoE++ Port", 40, "rj45", RJ, "io"), serie("SFP+", 8, "sfp-plus", SFPP, "io"), [C14_suppose()]));
  // 12M2XF : 12 RJ45 2.5GBASE-T (eth-100 / eth-1g ajoutés : le 2.5GBASE-T négocie à la baisse, non écrit sur la page), 2 SFP+ (débits supposés 10 G / 1 G).
  ng("M4250-12M2XF", NGKB, tout(serie("Port", 12, "rj45", ["eth-100", "eth-1g", "eth-2-5g"], "io"), serie("SFP+", 2, "sfp-plus", SFPP, "io"), [C14_suppose()]));
  // 16XF : 16 SFP+ 1G/10G, aucun RJ45.
  ng("M4250-16XF", NGKB, tout(serie("SFP+", 16, "sfp-plus", SFPP, "io"), [C14_suppose()]));

  // ================================================================= Autres switchs : Swissonic, PreSonus, Cisco, Ubiquiti
  // Swissonic Stage Switch POE : 8 etherCON (avant) + 8 RJ45 PoE (arrière, 15 W par port, norme non précisée), PowerTwist in + out (supposés powerCON bleu / gris). 1U.
  add("Swissonic", "swissonic", "Stage Switch POE", "switch", TH + "swissonic_stage_switch_poe.htm", false, tout(
    serie("Front", 8, "ethercon", RJ, "io"), serie("Rear PoE", 8, "rj45", RJ, "io"),
    [p("Power In (PowerTwist, supposé powerCON bleu)", "powercon-bleu", AC16.slice(), "in"), p("Power Out (PowerTwist, supposé powerCON gris)", "powercon-gris", AC16.slice(), "out")]), 1, 2.15);
  // SW5E : 5 etherCON (4 PoE 802.3at type 1 = af, 1 liaison sans PoE) ; prise secteur de l'alimentation interne non précisée -> omise.
  add("PreSonus", "presonus", "SW5E AVB Switch", "switch", TH + "presonus_sw5e_avb_switch.htm", false, tout(
    serie("PoE Port", 4, "ethercon", ["eth-100", "eth-1g", "poe-af"], "io"), [p("Link Port", "ethercon", RJ, "io")]));

  // Cisco CBS350 : datasheet de la série. Console RJ45 et USB-A donnés pour la série entière (pas par modèle) ; prise secteur interne non nommée -> C14 supposé.
  const CSCO = "https://www.cisco.com/c/en/us/products/collateral/switches/business-350-series-managed-switches/datasheet-c78-744156.html";
  const cs = (modele, nbRj, sig, nbSfp, ports2) => add("Cisco", "cisco", modele, "switch", CSCO, false, tout(
    serie("Port", nbRj, "rj45", sig, "io"), serie("SFP", nbSfp, "sfp", G1, "io"),
    [p("Console (RJ45)", "rj45", ["serie-rs232"], "io"), p("USB", "usb-a", ["usb-2"], "io")], ports2 || [C14_suppose()]));
  cs("CBS350-24P-4G", 24, RJ_AF, 4);
  cs("CBS350-24T-4G", 24, RJ, 4);
  cs("CBS350-48P-4G", 48, RJ_AF, 4);
  // 8P-E-2G : 8 RJ45 PoE + 2 combos cuivre / SFP (un seul actif à la fois : modélisés comme 2 RJ45 + 2 SFP) ; alimentation par adaptateur externe (jack non nommé).
  cs("CBS350-8P-E-2G", 8, RJ_AF, 0, [p("Combo RJ45 1", "rj45", RJ, "io"), p("Combo RJ45 2", "rj45", RJ, "io"), p("Combo SFP 1", "sfp", G1, "io"), p("Combo SFP 2", "sfp", G1, "io"),
    p("DC In (adaptateur externe, connecteur non précisé)", "dc-verrouillage", [], "in")]);

  // Ubiquiti UniFi : techspecs.ui.com. Prise secteur non précisée (supposé C14) ; entrée DC RPS non modélisée (connecteur non nommé).
  const UI = "https://techspecs.ui.com/unifi/";
  const ui = (modele, cat, url, verifie, ports, u, poids) => add("Ubiquiti", "ubiquiti", modele, cat, UI + url, verifie, ports, u, poids);
  ui("USW-Pro-24-PoE", "switch", "switching/usw-pro-24-poe", false, tout(serie("PoE+ Port", 16, "rj45", RJ_AT, "io"), suite("PoE++ Port", 17, 24, "rj45", RJ, "io"),
    serie("SFP+", 2, "sfp-plus", SFPP, "io"), [C14_suppose()]), 1, 4.3);
  ui("USW-Pro-24", "switch", "switching/usw-pro-24", false, tout(serie("Port", 24, "rj45", RJ, "io"), serie("SFP+", 2, "sfp-plus", SFPP, "io"), [C14_suppose()]), 1, 3.5);
  ui("USW-Pro-Max-24-PoE", "switch", "switching/usw-pro-max-24-poe", false, tout(serie("PoE+ Port", 8, "rj45", RJ_AT, "io"), suite("PoE++ Port", 9, 16, "rj45", RJ, "io"),
    suite("2.5G PoE++ Port", 17, 24, "rj45", ["eth-100", "eth-1g", "eth-2-5g"], "io"), serie("SFP+", 2, "sfp-plus", SFPP, "io"), [C14_suppose()]), 1, 5.1);
  ui("USW-Pro-HD-24-PoE", "switch", "switching/usw-pro-hd-24-poe", false, tout(serie("2.5G PoE++ Port", 22, "rj45", ["eth-100", "eth-1g", "eth-2-5g"], "io"),
    suite("10G PoE++ Port", 23, 24, "rj45", ["eth-100", "eth-1g", "eth-2-5g", "eth-10g"], "io"), serie("SFP+", 4, "sfp-plus", SFPP, "io"), [C14_suppose()]), 1, 6.2);
  // Routeurs : UCG-Ultra (tout est donné par la page) ; UDM-Pro (prise secteur et entrée RPS non nommées).
  ui("Cloud Gateway Ultra", "routeur", "cloud-gateways/ucg-ultra", true, tout([p("WAN (2.5 GbE)", "rj45", ["eth-100", "eth-1g", "eth-2-5g"], "io")],
    serie("LAN", 4, "rj45", RJ, "io"), [p("Power In (USB-C 5 V)", "usb-c", ["alim-dc-5v"], "in")]), 0, 0.52);
  ui("Dream Machine Pro", "routeur", "cloud-gateways/udm-pro", false, tout(serie("Port", 9, "rj45", RJ, "io"), serie("SFP+", 2, "sfp-plus", SFPP, "io"), [C14_suppose()]), 1, 3.9);
  // Points d'accès : alimentés par PoE (norme non précisée -> aucun signal poe-*).
  ui("U6 Pro", "point-acces", "wifi/u6-pro", true, [p("Ethernet (GbE, PoE in)", "rj45", RJ, "io")]);
  ui("U6 Mesh Pro", "point-acces", "wifi/u6-mesh-pro", true, serie("Ethernet (GbE)", 2, "rj45", RJ, "io"));

  // ================================================================= Splitters et nœuds DMX tiers
  // Obsidian RDM 6XL (Thomann) : 1 XLR5 mâle + 7 XLR5 femelles (6 sorties + 1 thru, répartition non étiquetée), RDM, prise secteur non précisée.
  add("Obsidian", "obsidian", "RDM 6XL", "noeud-dmx", TH + "obsidian_rdm_6xl.htm", false, tout([p("DMX In", "dmx-xlr5-m", DMXR, "in")],
    serie("DMX Out", 6, "dmx-xlr5-f", DMXR, "out"), [p("DMX Thru", "dmx-xlr5-f", DMXR, "out"), C14_suppose()]), 0, 1);
  // Cameo SB 6T RDM (Thomann) : 2 entrées parallèles (XLR « 3 / 5 broches » mâle : 5 broches supposé), 2 thru, 6 sorties ; Power Twist in/out.
  add("Cameo", "cameo", "SB 6T RDM", "noeud-dmx", "https://www.thomann.co.uk/cameo_cameo_sb_6t_rdm.htm", false, tout(serie("DMX In", 2, "dmx-xlr5-m", DMXR, "in"),
    serie("DMX Thru", 2, "dmx-xlr5-f", DMXR, "out"), serie("DMX Out", 6, "dmx-xlr5-f", DMXR, "out"),
    [p("Power In (Power Twist, supposé powerCON bleu)", "powercon-bleu", AC16.slice(), "in"), p("Power Out (Power Twist, supposé powerCON gris)", "powercon-gris", AC16.slice(), "out")]), 0, 1.3);
  // Enttec Storm 10 : 1 RJ45 (10/100, Art-Net / sACN / ESP, PoE af), 10 sorties DMX/RDM sur RJ45 (arrière) + 2 ports de service (avant) doublant les 9 et 10 ; jack DC 12-24 V.
  add("Enttec", "enttec", "Storm 10", "noeud-dmx", TH + "enttec_storm_10.htm", false, tout([p("Ethernet In", "rj45", ["eth-100", "poe-af"].concat(ARTNET), "io")],
    serie("DMX Out", 10, "rj45", DMXR, "out"), [p("Service 9 (avant)", "rj45", DMXR, "out"), p("Service 10 (avant)", "rj45", DMXR, "out"),
    p("DC In (12-24 V, connecteur non précisé)", "dc-verrouillage", ["alim-dc-12v", "alim-dc-24v"], "in")]), 0, 0.46);
  // Enttec ODE Mk3 : 1 etherCON (10/100, PoE af), 2 XLR5 femelles bidirectionnelles ; jack DC 12-24 V optionnel.
  add("Enttec", "enttec", "ODE Mk3", "noeud-dmx", "https://www.thomann.de/be/enttec_ode_mk3.htm", false, tout([p("Ethernet", "ethercon", ["eth-100", "poe-af"].concat(ARTNET), "io")],
    serie("DMX", 2, "dmx-xlr5-f", DMXR, "io"), [p("DC In (12-24 V, connecteur non précisé)", "dc-verrouillage", ["alim-dc-12v", "alim-dc-24v"], "in")]), 0, 0.1);
  // Showtec NET-8/5 : 2 RJ45 (genre et PoE non précisés ; 1 Gbps), 8 XLR5 (page : « femelle » en entrée comme en sortie), Power Twist in. ArtNet / KlingNET ; RDM.
  add("Showtec", "showtec", "NET-8/5", "noeud-dmx", TH + "showtec_net_8_5.htm", false, tout(serie("Network", 2, "rj45", G1.concat(["artnet"]), "io"),
    serie("DMX", 8, "dmx-xlr5-f", DMXR, "io"), [p("Power In (Power Twist, supposé powerCON bleu)", "powercon-bleu", AC16.slice(), "in")]), 0, 1.8);
  // Swisson XND-4B5 : 1 port « RJ45/EtherCon » (débit non précisé -> 100 supposé), 4 sorties XLR5 femelles, PowerTwist in/out (supposés powerCON bleu / gris).
  add("Swisson", "swisson", "XND-4B5", "noeud-dmx", TH + "swisson_xnd_4b5_ethernet_node_box.htm", false, tout([p("Network", "ethercon", ["eth-100"].concat(ARTNET), "io")],
    serie("DMX Out", 4, "dmx-xlr5-f", DMXR, "out"), [p("Power In (PowerTwist, supposé powerCON bleu)", "powercon-bleu", AC16.slice(), "in"),
    p("Power Out (PowerTwist, supposé powerCON gris)", "powercon-gris", AC16.slice(), "out")]), 0, 1.1);

  // ================================================================= Consoles lumière
  // Avolites D3-010 (Thomann) : 4 XLR5 DMX (sens non précisé -> sorties), 2 etherCON gigabit (Art-Net), USB-C + USB-A, audio XLR3, LTC XLR3 ; vidéo (DP / USB-C) et prise secteur non précisée.
  add("Avolites", "avolites", "D3-010", "console-lumiere", TH + "avolites_d3_010.htm", false, tout(serie("DMX Out", 4, "dmx-xlr5-f", DMXR, "out"),
    serie("Network", 2, "ethercon", ["eth-100", "eth-1g", "artnet"], "io"), [p("USB-C", "usb-c", ["usb-2"], "io"), p("USB-A", "usb-a", ["usb-2"], "io"),
    p("Audio In", "xlr3-f", ["audio-micro", "audio-ligne-sym"], "in"), p("SMPTE LTC In", "xlr3-f", ["timecode-ltc"], "in"), C14_suppose()]), 0, 4.6);
  // Avolites D3-110 (Thomann) : comme la D3-010 + sortie audio jack ; DisplayPort (version non précisée) omis ; lampe 12 V omise ; secteur non précisé.
  add("Avolites", "avolites", "D3-110", "console-lumiere", TH + "avolites_d3_110.htm", false, tout(serie("DMX Out", 4, "dmx-xlr5-f", DMXR, "out"),
    serie("Network", 2, "ethercon", ["eth-100", "eth-1g", "artnet"], "io"), [p("USB-C", "usb-c", ["usb-2"], "io"), p("USB-A", "usb-a", ["usb-2"], "io"),
    p("Audio In", "xlr3-f", ["audio-micro", "audio-ligne-sym"], "in"), p("Audio Out", "jack-6-35-trs", ["audio-ligne-sym"], "out"),
    p("SMPTE LTC In", "xlr3-f", ["timecode-ltc"], "in"), C14_suppose()]), 0, 8.7);
  // Avolites D7-215 (Thomann) : 4 XLR5 DMX out, réseau « Neutrik XLR » x4 + x1 (etherCON supposé), MIDI In / Loop / Out DIN5, LTC In / Loop Out XLR3, GPIO 4+4 sur D-sub 15.
  add("Avolites", "avolites", "D7-215", "console-lumiere", TH + "avolites_d7_215.htm", false, tout(serie("DMX Out", 4, "dmx-xlr5-f", DMXR, "out"),
    serie("Primary Network", 4, "ethercon", ["eth-100", "eth-1g", "artnet"], "io"), [p("Secondary Network", "ethercon", ["eth-100", "eth-1g", "artnet"], "io"),
    p("MIDI In", "midi-din5", ["midi"], "in"), p("MIDI Loop", "midi-din5", ["midi"], "out"), p("MIDI Out", "midi-din5", ["midi"], "out"),
    p("SMPTE LTC In", "xlr3-f", ["timecode-ltc"], "in"), p("SMPTE LTC Loop Out", "xlr3-m", ["timecode-ltc"], "out"),
    p("GPIO (4 in / 4 out)", "db15", ["gpio"], "io"), C14_suppose()]), 0, 17);
  // grandMA3 full-size (Thomann) : tout est donné sauf la vitesse réseau, l'entrée S/PDIF (omise) et la sortie lampe ; entrée « Power Twist TR1 » -> TRUE1 supposé.
  add("MA Lighting", "ma-lighting", "grandMA3 full-size", "console-lumiere", TH + "ma_lighting_grandma3_full_size.htm", false, tout(
    serie("DMX Out", 6, "dmx-xlr5-f", DMXR, "out"), [p("DMX In", "dmx-xlr5-m", DMXR, "in")], serie("Network", 3, "ethercon", ["eth-1g", "artnet", "sacn"], "io"),
    [p("MIDI In", "midi-din5", ["midi"], "in"), p("MIDI Out", "midi-din5", ["midi"], "out"), p("LTC In", "xlr3-f", ["timecode-ltc"], "in"),
    p("Audio In", "xlr3-f", ["audio-micro", "audio-ligne-sym"], "in"), p("GPI (remote)", "db9", ["gpio"], "in")], serie("DisplayPort", 2, "displayport", ["dp-1-2"], "out"),
    serie("USB 2.0", 3, "usb-a", ["usb-2"], "io"), serie("USB 3.0", 3, "usb-a", ["usb-3-0"], "io"), serie("Desk Light", 2, "xlr4-f", [], "out"),
    [p("Power In (Power Twist TR1, supposé TRUE1)", "powercon-true1", AC16.slice(), "in")]), 0, 44);

  // ================================================================= Distribution électrique et onduleur
  // PowerCore 32.12 (Showgear) : entrée CEE 5P 32 A (triphasé par inférence), 13 prises type F (12 arrière + 1 avant), RCBO par sortie. 3U.
  add("Showgear", "showgear", "PowerCore 32.12", "distribution-electrique", TH + "showgear_powercore_3212.htm", true, tout(
    [p("Power In (CEE 32 A)", "p17-32a-tri", ["alim-400-32a-tri"], "in")], serie("Out rear", 12, "schuko", AC16.slice(), "out"), [p("Out front", "schuko", AC16.slice(), "out")]), 3, 12.5);
  // PowerCore 32.12p : 12 sorties « Power Twist True 1 » (TRUE1) + 1 prise de terre « Type D » en façade (contradiction avec le type F de la 32.12 -> genre incertain).
  add("Showgear", "showgear", "PowerCore 32.12p", "distribution-electrique", TH + "showgear_powercore_3212p.htm", false, tout(
    [p("Power In (CEE 32 A)", "p17-32a-tri", ["alim-400-32a-tri"], "in")], serie("Out TRUE1", 12, "powercon-true1", AC16.slice(), "out"), [p("Out front (contact de terre, supposé schuko)", "schuko", AC16.slice(), "out")]), 3, 12.4);
  // RiedConn STV32/002-3 : entrée CEE32 400 V 5 pôles, 2 prises CEE16 400 V 5 pôles, 3 prises « protective contact ». 3U.
  add("RiedConn", "riedconn", "STV32/002-3", "distribution-electrique", TH + "hama_stv0023.htm", true, tout(
    [p("Power In (CEE 32 A)", "p17-32a-tri", ["alim-400-32a-tri"], "in")], serie("Out CEE 16 A", 2, "p17-16a-tri", ["alim-400-16a-tri"], "out"), serie("Out Schuko", 3, "schuko", AC16.slice(), "out")), 3);
  // Eurolite SB-1050 : entrée CEE 32 A triphasée, 6 prises de sécurité (calibre non précisé -> 16 A supposé, 2 par phase). 2U.
  add("Eurolite", "eurolite", "SB-1050", "distribution-electrique", TH + "eurolite_sb_1050_power_distributor.htm", false, tout(
    [p("Power In (CEE 32 A)", "p17-32a-tri", ["alim-400-32a-tri"], "in")], serie("Out Schuko", 6, "schuko", AC16.slice(), "out")), 2, 2.9);
  // the t.racks PSA 3216 : entrée CEE 32 A (phase non précisée -> monophasé supposé), 6 prises arrière + 1 avant ; « sortie 32 A » ambiguë, omise. 2U.
  add("the t.racks", "the-t-racks", "PSA 3216", "distribution-electrique", TH + "the_t.racks_psa_3216.htm", false, tout(
    [p("Power In (CEE 32 A, mono supposé)", "p17-32a-mono", ["alim-230-32a"], "in")], serie("Out rear", 6, "schuko", AC16.slice(), "out"), [p("Out front", "schuko", AC16.slice(), "out")]), 2);
  // Eaton 5P1550GR-L : entrée C14, 6 sorties C13, 1U ; ports de communication non précisés par la page.
  add("Eaton", "eaton", "5P1550GR-L", "onduleur", "https://tripplite.eaton.com/eaton-5p-1100w-line-interactive-ups-230v-lithium-6x-c13-outlets-1u~5P1550GRL", false, tout(
    [p("AC In", "iec-c14", AC10.slice(), "in")], serie("Out", 6, "iec-c13", AC10.slice(), "out")), 1);

  // ================================================================= Catalogue de câbles complémentaire (génériques, sans marque ni source)
  const cab = (id, nom, a, b, longueur, sig) => CB_ORIGINE.cables.push({ id, nom, connecteurA: a, connecteurB: b, longueur, signaux: sig });
  const lng = (m) => String(m).replace(".", ",");
  const idm = (m) => String(m).replace(".", "-");
  const sigSdi = ["sdi-sd", "sdi-hd", "sdi-3g", "sdi-6g", "sdi-12g", "genlock-blackburst", "genlock-trilevel", "wordclock", "aes3id", "madi-coax"];
  const sigRj = ["eth-100", "eth-1g", "eth-2-5g", "dante", "hdbaset", "poe-af", "poe-at", "poe-bt3", "artnet", "sacn", "ptp"];
  const sigXlr = ["audio-micro", "audio-ligne-sym", "aes3", "intercom-2w-clearcom", "intercom-2w-rts-tw", "timecode-ltc"];
  // BNC 75 ohms : longueurs complémentaires (12G-SDI fiable jusqu'à 100 m sur câble 4K)
  for(const m of [0.5, 2, 15, 20, 75, 100]) cab("bnc-bnc-" + idm(m) + "m", "BNC / BNC " + lng(m) + " m", "bnc", "bnc", m, sigSdi);
  // HD-BNC (Blackmagic, Sony : 12G-SDI en HD-BNC)
  for(const m of [0.5, 1, 2, 5, 10]) cab("hd-bnc-" + idm(m) + "m", "HD-BNC / HD-BNC " + lng(m) + " m", "hd-bnc", "hd-bnc", m, ["sdi-sd", "sdi-hd", "sdi-3g", "sdi-6g", "sdi-12g"]);
  // HDMI : 2.1 passif seulement jusqu'à 3 m, 2.0 jusqu'à 5 m ; au-delà, 1.4 (1080p) en passif.
  cab("hdmi-hdmi-2m", "HDMI / HDMI 2 m", "hdmi-a", "hdmi-a", 2, ["dvi", "hdmi-1-4", "hdmi-2-0", "hdmi-2-1"]);
  cab("hdmi-hdmi-7-5m", "HDMI / HDMI 7,5 m", "hdmi-a", "hdmi-a", 7.5, ["dvi", "hdmi-1-4"]);
  cab("hdmi-hdmi-10m", "HDMI / HDMI 10 m", "hdmi-a", "hdmi-a", 10, ["dvi", "hdmi-1-4"]);
  cab("hdmi-hdmi-15m", "HDMI / HDMI 15 m", "hdmi-a", "hdmi-a", 15, ["dvi", "hdmi-1-4"]);
  // RJ45 Cat6 / Cat6A (10 Gb/s jusqu'à 100 m en Cat6A, 55 m en Cat6), etherCON
  cab("cat6-100m", "RJ45 Cat6 100 m", "rj45", "rj45", 100, sigRj);
  for(const m of [1, 3, 5, 10, 25, 50, 100]) cab("cat6a-" + m + "m", "RJ45 Cat6A " + m + " m", "rj45", "rj45", m, sigRj.concat(["eth-10g", "poe-bt4"]));
  for(const m of [1, 3, 5]) cab("ethercon-" + m + "m", "etherCON Cat6 " + m + " m", "ethercon", "ethercon", m, sigRj.concat(["eth-10g"]));
  for(const m of [1, 3, 5]) cab("ethercon-rj45-" + m + "m", "etherCON / RJ45 Cat6 " + m + " m", "ethercon", "rj45", m, sigRj.concat(["eth-10g"]));
  // XLR3 audio (mâle -> femelle)
  for(const m of [0.5, 2, 15, 30, 50]) cab("xlr3-" + idm(m) + "m", "XLR3 M / F " + lng(m) + " m", "xlr3-m", "xlr3-f", m, sigXlr);
  // DMX XLR5 / XLR3 + adaptateurs (extrémités : fiche mâle côté sortie de console, prise femelle côté projecteur)
  for(const m of [3, 15, 50]) cab("dmx-xlr5-" + m + "m", "DMX XLR5 M / F " + m + " m", "dmx-xlr5-m", "dmx-xlr5-f", m, ["dmx512", "rdm"]);
  for(const m of [1, 3, 20]) cab("dmx-xlr3-" + m + "m", "DMX XLR3 M / F " + m + " m", "dmx-xlr3-m", "dmx-xlr3-f", m, ["dmx512"]);
  cab("dmx-xlr5m-xlr3f-0-3m", "DMX adaptateur XLR5 M / XLR3 F 0,3 m", "dmx-xlr5-m", "dmx-xlr3-f", 0.3, ["dmx512"]);
  cab("dmx-xlr3m-xlr5f-0-3m", "DMX adaptateur XLR3 M / XLR5 F 0,3 m", "dmx-xlr3-m", "dmx-xlr5-f", 0.3, ["dmx512"]);
  cab("dmx-xlr5m-xlr3f-5m", "DMX câble XLR5 M / XLR3 F 5 m", "dmx-xlr5-m", "dmx-xlr3-f", 5, ["dmx512"]);
  cab("dmx-xlr3m-xlr5f-5m", "DMX câble XLR3 M / XLR5 F 5 m", "dmx-xlr3-m", "dmx-xlr5-f", 5, ["dmx512"]);
  // speakON : câbles enceinte (mêmes connecteurs aux deux bouts)
  for(const m of [1.5, 5, 10, 20]) cab("speakon-nl4-" + idm(m) + "m", "speakON NL4 / NL4 " + lng(m) + " m", "speakon-nl4", "speakon-nl4", m, ["audio-hp"]);
  for(const m of [5, 10, 20]) cab("speakon-nl8-" + m + "m", "speakON NL8 / NL8 " + m + " m", "speakon-nl8", "speakon-nl8", m, ["audio-hp"]);
  // powerCON bleu -> gris (liaison), Schuko / P17 -> powerCON, TRUE1
  for(const m of [5, 10]) cab("powercon-link-" + m + "m", "powerCON gris / bleu (liaison) " + m + " m", "powercon-gris-fiche", "powercon-bleu-fiche", m, ["alim-230-16a"]);
  for(const m of [5, 10]) cab("powercon-schuko-" + m + "m", "powerCON bleu / Schuko " + m + " m", "schuko", "powercon-bleu-fiche", m, ["alim-230-16a"]);
  cab("powercon-p17-16a-10m", "powerCON bleu / P17 16 A 10 m", "p17-16a-mono", "powercon-bleu-fiche", 10, ["alim-230-16a"]);
  for(const m of [1, 5, 10, 20]) cab("true1-true1-" + m + "m", "powerCON TRUE1 / TRUE1 " + m + " m", "powercon-true1", "powercon-true1", m, ["alim-230-16a"]);
  cab("true1-schuko-3m", "powerCON TRUE1 / Schuko 3 m", "schuko", "powercon-true1", 3, ["alim-230-16a"]);
  cab("true1-p17-16a-5m", "powerCON TRUE1 / P17 16 A 5 m", "p17-16a-mono", "powercon-true1", 5, ["alim-230-16a"]);
  // IEC : Schuko -> C13, C14 -> C13 (rallonge d'alimentation d'appareil), C20 -> C19
  for(const m of [1, 3, 5]) cab("iec-c13-schuko-" + m + "m", "IEC C13 / Schuko " + m + " m", "schuko", "iec-c13", m, ["alim-230-10a"]);
  for(const m of [0.5, 1, 2, 3]) cab("iec-c14-c13-" + idm(m) + "m", "IEC C14 / C13 " + lng(m) + " m", "iec-c14", "iec-c13", m, ["alim-230-10a"]);
  cab("iec-c20-c19-2m", "IEC C20 / C19 2 m", "iec-c20", "iec-c19", 2, ["alim-230-16a"]);
  // Rallonges P17 (CEE) : fiche et prise portent le même id (une seule référence par type)
  for(const m of [5, 10, 25]) cab("p17-16a-mono-" + m + "m", "P17 16 A monophasé " + m + " m", "p17-16a-mono", "p17-16a-mono", m, ["alim-230-16a", "alim-230-10a"]);
  for(const m of [10, 25]) cab("p17-32a-mono-" + m + "m", "P17 32 A monophasé " + m + " m", "p17-32a-mono", "p17-32a-mono", m, ["alim-230-32a", "alim-230-16a", "alim-230-10a"]);
  for(const m of [5, 25]) cab("p17-16a-tri-" + m + "m", "P17 16 A triphasé " + m + " m", "p17-16a-tri", "p17-16a-tri", m, ["alim-400-16a-tri"]);
  for(const m of [5, 10, 50]) cab("p17-32a-tri-" + m + "m", "P17 32 A triphasé " + m + " m", "p17-32a-tri", "p17-32a-tri", m, ["alim-400-32a-tri", "alim-400-16a-tri"]);
  // Fibre LC duplex, opticalCON, SMPTE 311M
  const sigSm = ["sdi-hd", "sdi-3g", "sdi-6g", "sdi-12g", "eth-1g", "eth-10g", "eth-25g", "fibre-video-sm"];
  const sigMm = ["sdi-hd", "sdi-3g", "sdi-6g", "sdi-12g", "eth-1g", "eth-10g", "eth-25g", "fibre-video-mm"];
  for(const m of [1, 50, 1000]) cab("fibre-lc-sm-" + m + "m", "Fibre LC duplex monomode " + m + " m", "fibre-lc", "fibre-lc", m, sigSm);
  for(const m of [3, 20]) cab("fibre-lc-mm-" + m + "m", "Fibre LC duplex multimode " + m + " m", "fibre-lc", "fibre-lc", m, sigMm);
  for(const m of [50, 200]) cab("opticalcon-duo-" + m + "m", "opticalCON DUO monomode " + m + " m", "opticalcon-duo", "opticalcon-duo", m, sigSm);
  cab("opticalcon-duo-mm-100m", "opticalCON DUO multimode 100 m", "opticalcon-duo", "opticalcon-duo", 100, sigMm);
  for(const m of [50, 100]) cab("opticalcon-quad-" + m + "m", "opticalCON QUAD monomode " + m + " m", "opticalcon-quad", "opticalcon-quad", m, sigSm);
  for(const m of [50, 200]) cab("smpte-3k93c-" + m + "m", "SMPTE 3K.93C hybride " + m + " m", "smpte-3k93c", "smpte-3k93c", m, ["fibre-smpte-311"]);
})();

"use strict";
// Convention : le `connecteur` d un port est le connecteur de chassis réellement monté sur l appareil
// (embase ou prise, tel que monté).
// `accepte` (facultatif, symétrique) : ids des connecteurs qui s apparient avec celui-ci par un câble
// droit standard, sans adaptateur (XLR mâle/femelle, C13/C14, powerCON gris/bleu, RJ45/etherCON...).
// Un connecteur s apparie avec le même id sauf si le genre l interdit : se lister soi-même dans accepte si besoin.
// Règle des extrémités de câble (R14) : chaque extrémité (connecteurA / connecteurB) nomme la FICHE MONTÉE SUR
// LE CÂBLE (convention XLR / IEC : un câble XLR3 M / F a une fiche mâle qui entre dans une embase femelle ;
// un cordon C13 / Schuko a une fiche C13 qui entre dans une embase C14). Une fiche e se branche sur l embase c
// si c.accepte contient e, ou, quand c n a pas d accepte, si e === c (Schuko, P17, TRUE1, BNC… : même id pour
// l embase et la fiche). powerCON : l embase bleue (entrée) reçoit la fiche bleue « powercon-bleu-fiche »,
// l embase grise (sortie) la fiche grise « powercon-gris-fiche » ; ces deux ids n existent que pour les câbles.
// CB.cablesEntre(base, embaseA, embaseB) applique cette règle.
// Références de la base Câblage : connecteurs, signaux, catégories, câbles types.
// Crée window.CB_ORIGINE ; les fichiers d'appareils y ajoutent leurs fiches (appareils.push).
// Convention niveau : nombre comparable au sein d'une famille (0 = pas d'ordre).
window.CB_ORIGINE = (function(){
  const c = (id, nom) => ({ id, nom });
  const s = (id, nom, famille, niveau) => ({ id, nom, famille, niveau: niveau || 0 });
  const k = (id, nom, domaine) => ({ id, nom, domaine });

  const connecteurs = [
    // Vidéo
    c("bnc", "BNC"),
    c("hd-bnc", "HD-BNC"),
    c("din-1-0-2-3", "DIN 1.0/2.3 (Mini BNC)"),
    c("hdmi-a", "HDMI type A"),
    c("hdmi-c", "Mini HDMI (type C)"),
    c("hdmi-d", "Micro HDMI (type D)"),
    c("dvi-d", "DVI-D"),
    c("displayport", "DisplayPort"),
    c("mini-displayport", "Mini DisplayPort"),
    c("usb-c", "USB-C"),
    c("usb-a", "USB-A"),
    c("usb-b", "USB-B"),
    c("usb-micro-b", "Micro USB-B"),
    c("fibre-lc", "Fibre LC duplex"),
    c("fibre-st", "Fibre ST"),
    c("fibre-sc", "Fibre SC"),
    c("opticalcon-duo", "opticalCON DUO (2 fibres LC)"),
    c("opticalcon-quad", "opticalCON QUAD (4 fibres LC)"),
    c("smpte-3k93c", "SMPTE 3K.93C (fibre hybride caméra)"),
    // Audio
    c("xlr3-m", "XLR3 mâle"),
    c("xlr3-f", "XLR3 femelle"),
    c("xlr4-m", "XLR4 mâle"),
    c("xlr4-f", "XLR4 femelle"),
    c("xlr5-m", "XLR5 mâle"),
    c("xlr5-f", "XLR5 femelle"),
    c("jack-6-35-trs", "Jack 6,35 TRS"),
    c("jack-6-35-ts", "Jack 6,35 TS"),
    c("mini-jack-3-5-trs", "Mini-jack 3,5 TRS"),
    c("mini-jack-3-5-trrs", "Mini-jack 3,5 TRRS"),
    c("rca", "RCA (cinch)"),
    c("phoenix-3-5", "Phoenix 3,5 mm (bornier)"),
    c("db25", "DB25 (TASCAM / snake audio)"),
    c("ethercon", "etherCON"),
    c("speakon-nl4", "speakON NL4"),
    c("speakon-nl8", "speakON NL8"),
    c("midi-din5", "MIDI DIN 5 broches"),
    c("toslink", "TOSLINK (optique)"),
    // Réseau
    c("rj45", "RJ45"),
    c("sfp", "SFP"),
    c("sfp-plus", "SFP+"),
    c("qsfp", "QSFP / QSFP28"),
    // Lumière
    c("dmx-xlr5-m", "DMX XLR5 mâle"),
    c("dmx-xlr5-f", "DMX XLR5 femelle"),
    c("dmx-xlr3-m", "DMX XLR3 mâle"),
    c("dmx-xlr3-f", "DMX XLR3 femelle"),
    // Électrique
    c("powercon-bleu", "powerCON bleu (embase d'entrée, type A)"),
    c("powercon-gris", "powerCON gris (embase de sortie, type B)"),
    c("powercon-bleu-fiche", "powerCON bleu, fiche de câble (NAC3FCA, se branche sur l'embase bleue)"),
    c("powercon-gris-fiche", "powerCON gris, fiche de câble (NAC3FCB, se branche sur l'embase grise)"),
    c("powercon-true1", "powerCON TRUE1"),
    c("iec-c13", "IEC C13 (prise femelle)"),
    c("iec-c14", "IEC C14 (embase mâle)"),
    c("iec-c19", "IEC C19 (prise femelle)"),
    c("iec-c20", "IEC C20 (embase mâle)"),
    c("p17-16a-mono", "P17 16 A monophasé (2P+T)"),
    c("p17-32a-mono", "P17 32 A monophasé (2P+T)"),
    c("p17-16a-tri", "P17 16 A triphasé (3P+N+T)"),
    c("p17-32a-tri", "P17 32 A triphasé (3P+N+T)"),
    c("schuko", "Schuko (CEE 7/4)"),
    c("dc-verrouillage", "Alimentation DC à verrouillage"),
    c("dc-baril", "Alimentation DC jack baril"),
    // Autres
    c("db9", "DB9 (série)"),
    c("rj12", "RJ12 (6P6C, télécommande RS-422)"),
    c("pcie", "PCI Express (carte)"),
    c("mini-xlr-3", "Mini XLR 3 broches"),
    c("vga-hd15", "VGA (D-sub HD 15 broches)"),
    c("mini-din8", "Mini DIN 8 broches"),
    c("usb-mini-b", "Mini USB-B"),
    c("molex-4pin", "Molex 4 broches (alimentation DC)"),
    c("db15", "DB15 (D-sub 15 broches, GPI)"),
    c("euroblock", "Euroblock (bornier à vis enfichable)"),
    c("barrier-strip", "Bornier à vis (barrier strip)"),
    c("xlr7", "XLR 7 broches (casque intercom)"),
    c("hirose-hr10-6", "Hirose HR10 6 broches (casque intercom)"),
    c("powercon-hc", "powerCON HC (32 A)")
  ];
  // Appariements sans adaptateur (relation symétrique)
  const apparier = (a, b) => {
    for(const [x, y] of [[a, b], [b, a]]){
      const o = connecteurs.find(q => q.id === x);
      (o.accepte = o.accepte || []).includes(y) || o.accepte.push(y);
    }
  };
  apparier("xlr3-m", "xlr3-f");
  apparier("xlr4-m", "xlr4-f");
  apparier("xlr5-m", "xlr5-f");
  apparier("dmx-xlr3-m", "dmx-xlr3-f");
  apparier("dmx-xlr5-m", "dmx-xlr5-f");
  apparier("xlr3-m", "dmx-xlr3-f");
  apparier("xlr3-f", "dmx-xlr3-m");
  apparier("xlr5-m", "dmx-xlr5-f");
  apparier("xlr5-f", "dmx-xlr5-m");
  apparier("iec-c13", "iec-c14");
  apparier("iec-c19", "iec-c20");
  apparier("powercon-bleu", "powercon-gris");
  apparier("powercon-bleu", "powercon-bleu-fiche");   // embase / fiche de câble (R14)
  apparier("powercon-gris", "powercon-gris-fiche");
  apparier("sfp", "sfp-plus");   // un module SFP fonctionne dans une cage SFP+ (qsfp à part)
  apparier("sfp", "sfp");
  apparier("sfp-plus", "sfp-plus");
  apparier("rj45", "rj45");
  apparier("rj45", "ethercon");
  apparier("ethercon", "ethercon");

  const signaux = [
    // SDI : niveau = débit en Gb/s
    s("sdi-sd", "SD-SDI", "sdi", 0.27),
    s("sdi-hd", "HD-SDI", "sdi", 1.5),
    s("sdi-3g", "3G-SDI", "sdi", 3),
    s("sdi-6g", "6G-SDI", "sdi", 6),
    s("sdi-12g", "12G-SDI", "sdi", 12),
    // HDMI / DVI : niveau = version
    s("dvi", "DVI (single link)", "hdmi", 1),
    s("vga", "VGA (RGB analogique)", "vga"),
    s("hdbaset", "HDBaseT / DIGITAL LINK", "hdmi", 0),
    s("hdmi-1-4", "HDMI 1.4", "hdmi", 1.4),
    s("hdmi-2-0", "HDMI 2.0", "hdmi", 2),
    s("hdmi-2-1", "HDMI 2.1", "hdmi", 2.1),
    // DisplayPort : niveau = version
    s("dp-1-2", "DisplayPort 1.2", "dp", 1.2),
    s("dp-1-4", "DisplayPort 1.4", "dp", 1.4),
    s("dp-2-0", "DisplayPort 2.0", "dp", 2),
    // USB : niveau = génération
    s("usb-2", "USB 2.0", "usb", 2),
    s("usb-3-0", "USB 3.0 (5 Gb/s)", "usb", 3),
    s("usb-3-2", "USB 3.2 Gen 2 (10 Gb/s)", "usb", 3.2),
    s("usb-4", "USB4 / Thunderbolt 3-4", "usb", 4),
    // Audio analogique
    s("audio-micro", "Micro (niveau micro, symétrique)", "audio-analog"),
    s("audio-ligne-sym", "Ligne symétrique", "audio-analog"),
    s("audio-ligne-asym", "Ligne asymétrique", "audio-analog"),
    s("audio-hp", "Haut-parleur (niveau enceinte)", "audio-analog"),
    s("audio-casque", "Casque", "audio-analog"),
    // Audio numérique
    s("aes3", "AES3 (AES/EBU, 110 Ω)", "aes"),
    s("aes3id", "AES3id (coaxial 75 Ω)", "aes"),
    s("spdif-coax", "S/PDIF coaxial", "aes"),
    s("spdif-optique", "S/PDIF optique (TOSLINK)", "aes"),
    s("adat", "ADAT optique (TOSLINK)", "aes"),
    s("madi-coax", "MADI coaxial (BNC)", "madi"),
    s("madi-optique", "MADI optique", "madi"),
    s("dante", "Dante", "dante"),
    s("aes50", "AES50 (SuperMAC)", "aes"),
    s("ultranet", "Ultranet (monitoring personnel)", "aes"),
    s("ydif", "YDIF (Yamaha)", "aes"),
    s("slink", "SLink / dSNAKE / DX / gigaACE (Allen & Heath)", "aes"),
    s("milan-avb", "Milan / AVB", "avb"),
    // Ethernet : niveau = débit en Gb/s
    s("eth-100", "Ethernet 100 Mb/s", "ethernet", 0.1),
    s("eth-1g", "Ethernet 1 Gb/s", "ethernet", 1),
    s("eth-2-5g", "Ethernet 2,5 Gb/s", "ethernet", 2.5),
    s("eth-10g", "Ethernet 10 Gb/s", "ethernet", 10),
    s("eth-25g", "Ethernet 25 Gb/s", "ethernet", 25),
    s("eth-40g", "Ethernet 40 Gb/s", "ethernet", 40),
    // Fibre vidéo
    s("fibre-video-sm", "Fibre monomode (vidéo)", "fibre-video"),
    s("fibre-video-mm", "Fibre multimode (vidéo)", "fibre-video"),
    s("fibre-smpte-311", "Fibre hybride SMPTE 311M (caméra)", "fibre-video"),
    // Lumière
    s("dmx512", "DMX512", "dmx"),
    s("rdm", "RDM (DMX bidirectionnel)", "dmx"),
    s("artnet", "Art-Net", "dmx"),
    s("sacn", "sACN (E1.31)", "dmx"),
    // Intercom
    s("intercom-2w-clearcom", "Intercom 2 fils Clear-Com", "intercom-2w"),
    s("intercom-2w-rts-tw", "Intercom 2 fils RTS TW", "intercom-2w"),
    s("intercom-4w", "Intercom 4 fils", "intercom-4w"),
    // Alimentation secteur : niveau = intensité en A (0 pour le triphasé, sans ordre)
    s("alim-230-10a", "230 V monophasé 10 A", "alim-230", 10),
    s("alim-230-16a", "230 V monophasé 16 A", "alim-230", 16),
    s("alim-230-32a", "230 V monophasé 32 A", "alim-230", 32),
    s("alim-400-16a-tri", "400 V triphasé 16 A", "alim-230"),
    s("alim-400-32a-tri", "400 V triphasé 32 A", "alim-230"),
    // Alimentation DC (tensions non interchangeables) et PoE : niveau = puissance en W
    s("alim-dc-5v", "Alimentation DC 5 V (USB)", "alim-dc"),
    s("alim-dc-12v", "Alimentation DC 12 V", "alim-dc"),
    s("alim-dc-15v", "Alimentation DC 15 V", "alim-dc"),
    s("alim-dc-19v5", "Alimentation DC 19,5 V", "alim-dc"),
    s("alim-dc-24v", "Alimentation DC 24 V", "alim-dc"),
    s("alim-dc-48v", "Alimentation DC 48 V", "alim-dc"),
    s("poe-af", "PoE 802.3af (15,4 W)", "alim-dc", 15.4),
    s("poe-at", "PoE+ 802.3at (30 W)", "alim-dc", 30),
    s("poe-bt3", "PoE++ 802.3bt type 3 (60 W)", "alim-dc", 60),
    s("poe-bt4", "PoE++ 802.3bt type 4 (90 W)", "alim-dc", 90),
    // Synchronisation
    s("timecode-ltc", "Timecode LTC", "timecode"),
    s("timecode-mtc", "Timecode MTC (MIDI)", "timecode"),
    s("genlock-blackburst", "Genlock black burst (analogique)", "genlock"),
    s("genlock-trilevel", "Genlock tri-level", "genlock"),
    s("wordclock", "Word clock", "genlock"),
    s("ptp", "PTP (IEEE 1588)", "genlock"),
    // Contrôle série
    s("serie-rs232", "RS-232", "serie"),
    s("serie-rs422", "RS-422", "serie"),
    s("serie-rs485", "RS-485", "serie"),
    s("midi", "MIDI", "serie"),
    s("gpio", "GPI/GPO (contacts secs)", "serie")
  ];

  const categories = [
    // Vidéo
    k("camera", "Caméra", "video"),
    k("melangeur", "Mélangeur vidéo", "video"),
    k("enregistreur", "Enregistreur / lecteur vidéo", "video"),
    k("convertisseur", "Convertisseur vidéo", "video"),
    k("distribution-video", "Distributeur / amplificateur vidéo", "video"),
    k("matrice-video", "Matrice vidéo", "video"),
    k("moniteur", "Moniteur / écran", "video"),
    k("projecteur-video", "Vidéoprojecteur", "video"),
    k("serveur-media", "Serveur média", "video"),
    k("processeur-led", "Processeur LED / scaler", "video"),
    k("encodeur-decodeur", "Encodeur / décodeur vidéo", "video"),
    // Audio
    k("console-audio", "Console de mixage audio", "audio"),
    k("stagebox", "Stage box / rack d'entrées", "audio"),
    k("processeur-audio", "Processeur audio", "audio"),
    k("amplificateur", "Amplificateur", "audio"),
    k("enceinte", "Enceinte", "audio"),
    k("micro-hf", "Micro / système HF", "audio"),
    k("interface-audio", "Interface audio", "audio"),
    // Réseau
    k("switch", "Switch réseau", "reseau"),
    k("routeur", "Routeur", "reseau"),
    k("point-acces", "Point d'accès Wi-Fi", "reseau"),
    // Intercom
    k("poste-intercom", "Poste intercom / beltpack", "intercom"),
    k("station-intercom", "Station / matrice intercom", "intercom"),
    k("interface-intercom", "Interface intercom", "intercom"),
    // Lumière
    k("projecteur-lumiere", "Projecteur / lyre", "lumiere"),
    k("console-lumiere", "Console lumière", "lumiere"),
    k("gradateur", "Gradateur", "lumiere"),
    k("noeud-dmx", "Nœud DMX / Art-Net / splitter", "lumiere"),
    // Électrique
    k("distribution-electrique", "Distribution électrique", "electrique"),
    k("onduleur", "Onduleur", "electrique"),
    k("bloc-alimentation", "Bloc d'alimentation", "electrique"),
    // Contrôle
    k("controleur", "Contrôleur / surface de contrôle", "controle"),
    k("generateur-synchro", "Générateur de synchro / timecode", "controle"),
    k("interface-gpio", "Interface GPIO / série", "controle")
  ];

  const cables = [];
  const cab = (id, nom, a, b, longueur, sig) => cables.push({ id, nom, connecteurA: a, connecteurB: b, longueur, signaux: sig });

  // BNC 75 Ω : SDI, genlock, word clock, AES3id, MADI coaxial
  const sigBnc = ["sdi-sd", "sdi-hd", "sdi-3g", "sdi-6g", "sdi-12g", "genlock-blackburst", "genlock-trilevel", "wordclock", "aes3id", "madi-coax"];
  for(const m of [1, 3, 5, 10, 25, 50]) cab("bnc-bnc-" + m + "m", "BNC / BNC " + m + " m", "bnc", "bnc", m, sigBnc);

  // HDMI : l'ultra haut débit (2.1) n'est garanti qu'en passif court
  cab("hdmi-hdmi-1m", "HDMI / HDMI 1 m", "hdmi-a", "hdmi-a", 1, ["dvi", "hdmi-1-4", "hdmi-2-0", "hdmi-2-1"]);
  cab("hdmi-hdmi-3m", "HDMI / HDMI 3 m", "hdmi-a", "hdmi-a", 3, ["dvi", "hdmi-1-4", "hdmi-2-0", "hdmi-2-1"]);
  cab("hdmi-hdmi-5m", "HDMI / HDMI 5 m", "hdmi-a", "hdmi-a", 5, ["dvi", "hdmi-1-4", "hdmi-2-0"]);
  cab("hdmi-minihdmi-1m", "HDMI / Mini HDMI 1 m", "hdmi-a", "hdmi-c", 1, ["dvi", "hdmi-1-4", "hdmi-2-0"]);
  cab("hdmi-microhdmi-1m", "HDMI / Micro HDMI 1 m", "hdmi-a", "hdmi-d", 1, ["dvi", "hdmi-1-4", "hdmi-2-0"]);
  cab("dp-dp-2m", "DisplayPort / DisplayPort 2 m", "displayport", "displayport", 2, ["dp-1-2", "dp-1-4"]);
  cab("usbc-usbc-1m", "USB-C / USB-C 1 m", "usb-c", "usb-c", 1, ["usb-2", "usb-3-0", "usb-3-2"]);
  cab("usba-usbc-2m", "USB-A / USB-C 2 m", "usb-a", "usb-c", 2, ["usb-2", "usb-3-0"]);

  // RJ45 Cat6 : 10 Gb/s limité aux longueurs courtes
  const sigRj = ["eth-100", "eth-1g", "eth-2-5g", "dante", "hdbaset", "poe-af", "poe-at", "poe-bt3", "artnet", "sacn", "ptp"];
  for(const m of [1, 5, 10, 25]) cab("cat6-" + m + "m", "RJ45 Cat6 " + m + " m", "rj45", "rj45", m, sigRj.concat(["eth-10g"]));
  cab("cat6-50m", "RJ45 Cat6 50 m", "rj45", "rj45", 50, sigRj);
  for(const m of [10, 25, 50, 100]) cab("ethercon-" + m + "m", "etherCON Cat6 " + m + " m", "ethercon", "ethercon", m, m <= 25 ? sigRj.concat(["eth-10g"]) : sigRj);

  // XLR3 audio / intercom 2 fils / timecode
  const sigXlr = ["audio-micro", "audio-ligne-sym", "aes3", "intercom-2w-clearcom", "intercom-2w-rts-tw", "timecode-ltc"];
  for(const m of [1, 3, 5, 10, 20]) cab("xlr3-" + m + "m", "XLR3 M / F " + m + " m", "xlr3-m", "xlr3-f", m, sigXlr);

  // DMX
  for(const m of [1, 5, 10, 25]) cab("dmx-xlr5-" + m + "m", "DMX XLR5 M / F " + m + " m", "dmx-xlr5-m", "dmx-xlr5-f", m, ["dmx512", "rdm"]);
  for(const m of [5, 10]) cab("dmx-xlr3-" + m + "m", "DMX XLR3 M / F " + m + " m", "dmx-xlr3-m", "dmx-xlr3-f", m, ["dmx512"]);

  // Fibre LC duplex
  const sigSm = ["sdi-hd", "sdi-3g", "sdi-6g", "sdi-12g", "eth-1g", "eth-10g", "eth-25g", "fibre-video-sm"];
  const sigMm = ["sdi-hd", "sdi-3g", "sdi-6g", "sdi-12g", "eth-1g", "eth-10g", "eth-25g", "fibre-video-mm"];
  for(const m of [10, 100, 500]) cab("fibre-lc-sm-" + m + "m", "Fibre LC duplex monomode " + m + " m", "fibre-lc", "fibre-lc", m, sigSm);
  for(const m of [10, 50, 100]) cab("fibre-lc-mm-" + m + "m", "Fibre LC duplex multimode " + m + " m", "fibre-lc", "fibre-lc", m, sigMm);
  cab("opticalcon-duo-100m", "opticalCON DUO monomode 100 m", "opticalcon-duo", "opticalcon-duo", 100, sigSm);
  cab("smpte-3k93c-100m", "SMPTE 3K.93C hybride 100 m", "smpte-3k93c", "smpte-3k93c", 100, ["fibre-smpte-311"]);

  // Électrique
  cab("iec-c13-schuko-2m", "IEC C13 / Schuko 2 m", "schuko", "iec-c13", 2, ["alim-230-10a"]);
  cab("iec-c19-schuko-3m", "IEC C19 / Schuko 3 m", "schuko", "iec-c19", 3, ["alim-230-16a"]);
  cab("powercon-schuko-3m", "powerCON bleu / Schuko 3 m", "schuko", "powercon-bleu-fiche", 3, ["alim-230-16a"]);
  cab("powercon-p17-16a-5m", "powerCON bleu / P17 16 A 5 m", "p17-16a-mono", "powercon-bleu-fiche", 5, ["alim-230-16a"]);
  cab("powercon-link-1m", "powerCON gris / bleu (liaison) 1 m", "powercon-gris-fiche", "powercon-bleu-fiche", 1, ["alim-230-16a"]);
  cab("powercon-link-3m", "powerCON gris / bleu (liaison) 3 m", "powercon-gris-fiche", "powercon-bleu-fiche", 3, ["alim-230-16a"]);
  cab("powercon-hc-p17-32a-5m", "powerCON HC / P17 32 A 5 m", "p17-32a-mono", "powercon-hc", 5, ["alim-230-32a"]);
  cab("true1-true1-3m", "powerCON TRUE1 / TRUE1 3 m", "powercon-true1", "powercon-true1", 3, ["alim-230-16a"]);
  cab("p17-16a-tri-10m", "P17 16 A triphasé 10 m", "p17-16a-tri", "p17-16a-tri", 10, ["alim-400-16a-tri"]);
  cab("p17-32a-tri-25m", "P17 32 A triphasé 25 m", "p17-32a-tri", "p17-32a-tri", 25, ["alim-400-32a-tri", "alim-400-16a-tri"]);

  // Série
  cab("db9-db9-2m", "DB9 série 2 m", "db9", "db9", 2, ["serie-rs232", "serie-rs422"]);

  return { connecteurs, signaux, categories, appareils: [], cables };
})();

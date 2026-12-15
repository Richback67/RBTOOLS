"use strict";
// Équipements ajoutés au fil des devis. Même règle que les autres fichiers : `source` est la page ou le PDF lu ; verifie:false quand un
// connecteur, un nombre ou une mesure n'est pas donné par la page. Les connecteurs propriétaires (objectif, viseur, télécommande) sont omis.
(function(){
  const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const p = (nom, connecteur, signaux, sens) => ({ id: slug(nom), nom, connecteur, signaux: signaux.slice(), sens });
  const serie = (nom, nb, connecteur, signaux, sens) => Array.from({ length: nb }, (_, i) => p(nom + " " + (i + 1), connecteur, signaux, sens));
  const tout = (...l) => [].concat(...l);
  const S3 = ["sdi-hd", "sdi-3g"], S6 = ["sdi-sd", "sdi-hd", "sdi-3g", "sdi-6g"], S12 = ["sdi-hd", "sdi-3g", "sdi-6g", "sdi-12g"], H20 = ["hdmi-1-4", "hdmi-2-0"], E1 = ["eth-100", "eth-1g"];
  const REF = ["genlock-blackburst", "genlock-trilevel"], U2 = ["usb-2"], SYM = ["audio-ligne-sym"], ASYM = ["audio-ligne-asym"];
  const ac = () => p("Alimentation secteur", "iec-c14", ["alim-230-10a"], "in");
  // mesures : [u, largeur mm, profondeur mm, poids kg]
  const add = (marque, prefixe, modele, categorie, source, [u, largeur, profondeur, poids], ports) => {
    const e = { id: prefixe + "." + slug(modele), marque, modele, categorie, u, source, verifie: false, ports };
    if(largeur) e.largeur = largeur; if(profondeur) e.profondeur = profondeur; if(poids) e.poids = poids;
    CB_ORIGINE.appareils.push(e);
  };
  const PRO = "https://pro-av.panasonic.net/en/products/";
  // SFP28 : sans signal 25G vidéo distinct, « eth-25g » ; fibre caméra : « connecteur optique composite » = SMPTE 3K.93C supposé ; LAN : débit non indiqué.
  add("Panasonic", "panasonic", "AK-UCX100", "camera", PRO + "ak-ucx100/spec.html", [0, 157, 371.5, 4.55], tout(
    [p("OPT FIBER", "smpte-3k93c", ["fibre-smpte-311"], "io"), p("SDI OUT1", "bnc", S12, "out"), p("SDI OUT2", "bnc", S12, "out"), p("TRUNK IN", "bnc", S3, "in"), p("G/L IN / REF OUT", "bnc", REF, "io"),
     p("MIC 1", "xlr3-f", ["audio-micro", "audio-ligne-sym"], "in"), p("MIC 2", "xlr3-f", ["audio-micro", "audio-ligne-sym"], "in"), p("INTERCOM1", "xlr5-f", [], "io"), p("INTERCOM2", "xlr5-f", [], "io"), p("EARPHONE", "mini-jack-3-5-trs", ["audio-casque"], "out")],
    serie("SFP28", 2, "sfp-plus", ["eth-25g"], "io"), [p("LAN", "rj45", E1, "io"), p("DC IN", "xlr4-m", ["alim-dc-12v"], "in")]));
  // Nombres de lignes donnés par la page ; BNC, RJ45 et embase secteur supposés ; intercom, tally, ROP et MSU (prises non nommées) omis. ST 2110 et Dante : cartes en option.
  add("Panasonic", "panasonic", "AK-UCU700", "controleur", PRO + "ak-ucu700/", [2, 424, 400, 9.1], tout(
    [p("OPT FIBER (Camera)", "smpte-3k93c", ["fibre-smpte-311"], "io")], serie("12G-SDI Out", 2, "bnc", S12, "out"), serie("3G-SDI Out", 5, "bnc", S3, "out"), [p("HD-SDI / PM Out", "bnc", ["sdi-hd"], "out"), p("HD Trunk Out", "bnc", S3, "out"), p("AUX Out", "bnc", S3, "out")],
    serie("Return In", 4, "bnc", S3, "in"), [p("Prompter / HD Trunk In", "bnc", S3, "in"), p("Ref In", "bnc", REF, "in"), p("Ref Loop Out", "bnc", REF, "out")], serie("Mic Out", 2, "xlr3-m", SYM, "out"), [p("LAN Trunk", "rj45", E1, "io"), p("LAN", "rj45", E1, "io"), ac()]));
  add("Panasonic", "panasonic", "AW-RP150", "controleur", PRO + "aw-rp150gj/spec.html", [0, 342, 245, 3.2], [
    p("3G-SDI In", "bnc", S3, "in"), p("3G-SDI Active Thru Out", "bnc", S3, "out"), p("IP CONT (PoE+)", "rj45", ["eth-100", "poe-at"], "io"), p("SERIAL CONT", "rj45", ["serie-rs422"], "io"),
    p("TALLY/GPIO 1", "db25", ["gpio"], "io"), p("GPIO 2", "db25", ["gpio"], "io"), p("DC 12 V In", "xlr4-m", ["alim-dc-12v"], "in")]);
  // Un SDI en entrée et sa boucle par écran ; Ethernet avec boucle ; USB (type non nommé) omis ; alimentation 12 V à prise non précisée.
  add("Blackmagic Design", "blackmagic", "SmartScope Duo 4K", "moniteur", "https://www.blackmagicdesign.com/products/smartview/techspecs/W-HDL-05", [3], [
    p("SDI In 1", "bnc", S6, "in"), p("SDI Loop Out 1", "bnc", S6, "out"), p("SDI In 2", "bnc", S6, "in"), p("SDI Loop Out 2", "bnc", S6, "out"), p("Tally", "db9", ["gpio"], "in"),
    p("Ethernet In", "rj45", ["eth-100"], "io"), p("Ethernet Loop", "rj45", ["eth-100"], "io"), p("DC In 12 V", "dc-verrouillage", ["alim-dc-12v"], "in")]);
  // PDF lu ; GENLOCK IN-LOOP : une entrée et sa boucle ; RS-232 sans connecteur nommé, omis. Fibre : LC supposé.
  add("NovaStar", "novastar", "NovaPro UHD Jr", "processeur-led", "https://cdn.shopify.com/s/files/1/0150/7190/3844/files/NovaPro-UHD-Jr-All-in-One-Controller-Specifications-V1.0.1.pdf", [3, 482.6, 396.5, 6.3], tout(
    serie("DVI In", 4, "dvi-d", ["dvi"], "in"), serie("12G-SDI In", 2, "bnc", S12, "in"), serie("12G-SDI Loop", 2, "bnc", S12, "out"), [p("DP 1.2 In", "displayport", ["dp-1-2"], "in"), p("HDMI 2.0 In", "hdmi-a", H20, "in"), p("HDMI 2.0 Loop", "hdmi-a", H20, "out"), p("Monitor", "hdmi-a", ["hdmi-1-4"], "out")],
    serie("Ethernet Out", 16, "ethercon", ["eth-1g"], "io"), serie("OPT", 4, "fibre-lc", ["fibre-video-sm"], "out"), [p("Ethernet (PC)", "rj45", E1, "io"), p("USB (Type-B)", "usb-b", U2, "io"), p("USB (Type-A)", "usb-a", U2, "io"), p("Genlock In", "bnc", REF, "in"), p("Genlock Loop", "bnc", REF, "out"), ac()]));
  // opticalCON DUO et etherCON selon la fiche du distributeur ; secteur powerCON selon NovaStar. Fibre monomode (Pro-S) ou multimode (Pro-M).
  add("NovaStar", "novastar", "CVT10 Pro", "convertisseur", "https://chauvetprofessional.com/wp-content/uploads/pdf/en/NOVASTARCVT10PRO.pdf", [2, 482.6, 280, 5.9], tout(
    serie("OPT", 2, "opticalcon-duo", ["fibre-video-sm", "fibre-video-mm"], "io"), serie("Ethernet", 10, "ethercon", ["eth-1g"], "io"), [p("USB (Type-B)", "usb-b", U2, "io"), p("Alimentation secteur", "powercon-bleu", ["alim-230-16a"], "in")]));
  // Entrées « 2 x 12G ou 4 x 3G » ; BNC et sortie de référence supposés. Cartes d'usine Tri-Combo.
  add("Barco", "barco", "ImagePRO-4K", "processeur-led", "https://assets.barco.com/asset/e5493634-05e3-465e-b0d7-977b0e13d258/ImagePRO-4K-en-Spec-sheet.pdf", [1, 484.1, 404.1, 6.8], tout(
    [p("HDMI In", "hdmi-a", H20, "in"), p("DP In", "displayport", ["dp-1-2"], "in")], serie("SDI In", 4, "bnc", S12, "in"), [p("HDMI Out", "hdmi-a", H20, "out"), p("DP Out", "displayport", ["dp-1-2"], "out")], serie("SDI Out", 4, "bnc", S12, "out"),
    [p("Ref In", "bnc", REF, "in"), p("Ethernet", "rj45", E1, "io"), ac()]));
  add("Epson", "epson", "EB-PU2220B", "projecteur-video", "https://www.epson.com.au/products/projector/EB-PU2220B.asp", [0, 586, 492, 24.4], [
    p("Computer In", "vga-hd15", ["vga"], "in"), p("HDMI In", "hdmi-a", H20, "in"), p("DVI-D In", "dvi-d", ["dvi"], "in"), p("HDBaseT In", "rj45", ["hdbaset"], "in"), p("SDI In", "bnc", S3, "in"), p("SDI Out", "bnc", S3, "out"),
    p("RS-232C", "db9", ["serie-rs232"], "io"), p("Remote", "mini-jack-3-5-trs", [], "in"), p("LAN", "rj45", E1, "io"), p("Audio Out", "mini-jack-3-5-trs", ASYM, "out"), ac()]);
  add("Lilliput", "lilliput", "BM280-12G", "moniteur", "https://teltec.de/en/lilliput-bm280-12g.html", [0, 670, 0, 9.4], tout(
    serie("12G-SDI In", 2, "bnc", S12, "in"), serie("3G-SDI In", 2, "bnc", S3, "in"), serie("12G-SDI Loop", 2, "bnc", S12, "out"), serie("3G-SDI Loop", 2, "bnc", S3, "out"), [p("HDMI 2.0 In", "hdmi-a", H20, "in")], serie("HDMI 1.4 In", 3, "hdmi-a", ["hdmi-1-4"], "in"),
    [p("Phones", "mini-jack-3-5-trs", ["audio-casque"], "out"), p("DC In 12-24 V", "xlr4-m", ["alim-dc-12v", "alim-dc-24v"], "in")]));
  // Nombres et mesures de fiches de revendeurs ; prises secteur et réseau supposées.
  add("Behringer", "behringer", "X32 Rack", "console-audio", "https://www.thomann.de/be/behringer_x32_rack.htm", [3, 483, 287, 6.5], tout(
    serie("Mic In", 16, "xlr3-f", ["audio-micro", "audio-ligne-sym"], "in"), [p("Talkback", "xlr3-f", ["audio-micro"], "in")], serie("Aux In", 6, "jack-6-35-trs", SYM, "in"), serie("Aux In RCA", 2, "rca", ASYM, "in"), serie("Out", 8, "xlr3-m", SYM, "out"), serie("Aux Out", 6, "jack-6-35-trs", SYM, "out"), serie("Monitor Out", 2, "jack-6-35-trs", SYM, "out"),
    [p("Phones", "jack-6-35-trs", ["audio-casque"], "out"), p("AES50 A", "ethercon", ["aes50"], "io"), p("AES50 B", "ethercon", ["aes50"], "io"), p("Ultranet", "rj45", ["ultranet"], "out"), p("Ethernet", "rj45", ["eth-100"], "io"), ac()]));
  add("Elgato", "elgato", "Stream Deck Studio", "controleur", "https://help.elgato.com/hc/en-us/articles/29982976486669-Elgato-Stream-Deck-Studio-Technical-Specifications", [1, 447, 80, 0.895], [
    p("Ethernet (PoE+)", "rj45", ["eth-100", "poe-at"], "io"), p("USB-C", "usb-c", U2, "io")]);
})();

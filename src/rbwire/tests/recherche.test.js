"use strict";
// Équipement cherché sur internet : lecture d'une page, d'un texte, d'une fiche, et devis de logiciel de location. Données inventées.
(function(){
  const F = CB.fiche, base = { appareils: CB_ORIGINE.appareils, categories: CB_ORIGINE.categories, signaux: CB_ORIGINE.signaux, connecteurs: CB_ORIGINE.connecteurs };
  const court = (r) => r.ports.map(p => p.nombre + " " + p.connecteur + " " + p.sens);

  test("Fiche web : tableau d'une page du fabricant", () => {
    const r = F.lire(F.lignesHtml("<nav>HDMI x 9</nav><script>1 x HDMI</script><h1>ZX-100</h1><table><tr><td>Weight</td><td>Approx. 3.2 kg (7.05 lb)</td></tr><tr><td>Dimensions (W x H x D)</td><td>342 mm x 178 mm x 245 mm<br>(excluding protrusions)</td></tr>" +
      "<tr><td>&lt;SDI OUT1&gt; Terminal</td><td>BNC x 1<br>12G/3G-SDI</td></tr><tr><td>Return Input</td><td>3G/HD-SDI: 4 lines</td></tr><tr><td>DC 12 V IN</td><td>XLR 4-pin</td></tr><tr><td>LAN</td><td>1000BASE-T, PoE+</td></tr>" +
      "<tr><td>Frame Rate</td><td>1 x SDI 50p</td></tr></table>"), "ZX-100");
    egal([r.largeur, r.hauteur, r.profondeur, r.poids, r.u], [342, 178, 245, 3.2, undefined]);
    egal(court(r), ["1 bnc out", "4 bnc in", "1 xlr4-m in", "1 rj45 io"]);
    egal(r.ports[3].signaux, ["eth-1g", "poe-at"]);
  });
  test("Fiche web : phrases, pouces, ordre des mesures, hauteur en U", () => {
    const r = F.lire(F.lignesTexte("Our best box ever, with HDMI inside.\nProvides 1 × DP 1.2, 4 × DVI and 2 × 12G-SDI inputs\nDimensions (D x W x H): 11 x 19 x 3.5 in\nShipping weight: 12 kg\nWeight: 10 lbs"), "X");
    egal([r.largeur, r.hauteur, r.profondeur, r.u, r.poids], [482.6, 88.9, 279.4, 2, 4.536]);
    egal(r.ports.map(p => p.nombre + " " + p.connecteur), ["1 displayport", "4 dvi-d", "2 bnc"]);
  });
  test("Fiche web : colonnes connecteur, quantité, description", () => {
    const r = F.lire(F.lignesTexte("Input\nConnector\tQuantity\tDescription\nDVI\t4\tSingle link\nHDMI 2.0 LOOP\t1\tLoop output connector"), "");
    egal(court(r), ["4 dvi-d io", "1 hdmi-a out"]);
  });
  test("Fiche web : page vide ou hostile sans exception, rien d'inventé", () => {
    for(const t of ["", "<", "<table><tr></tr></table>", "<img src=x onerror=alert(1)>", "x ".repeat(20000), "1".repeat(5000)]) egal(F.lire(F.lignesHtml(t), "AB-1").ports, []);
  });
  test("Fiche web : élément valide, toujours à vérifier", () => {
    const r = F.element(base, { marque: "Panasonic", modele: "ZX-100", categorie: "camera", source: "https://exemple.test/zx", u: 2, poids: 3.2, ports: [{ nom: "SDI In", nombre: 2, connecteur: "bnc", signaux: ["sdi-3g"], sens: "in" }, { nom: "LAN", nombre: 1, connecteur: "rj45", signaux: [], sens: "io" }] });
    egal([r.element.id, r.element.verifie, r.element.u, r.element.poids, r.element.source], ["panasonic.zx-100", false, 2, 3.2, "https://exemple.test/zx"]);
    egal(r.element.ports.map(p => p.nom + " " + p.connecteur + " " + p.sens), ["SDI In 1 bnc in", "SDI In 2 bnc in", "LAN rj45 io"]);
    egal(CB.valider(base, "appareils", r.element), []);
  });
  test("Recherche : seuls la marque et le modèle partent", () => egal(RBW.recherche.adresseRecherche("Marque", "X&Y 1"), "https://duckduckgo.com/?q=Marque%20X%26Y%201%20specifications%20connectors"));

  // Devis d'un logiciel de location : titres sur plusieurs hauteurs, quantités « 1.00 », colonnes serrées, en-tête et pied répétés.
  const D = RBW.devis, c = (x, t) => ({ t, x, l: t.length * 5, p: [{ t, x }] });
  const L = (page, y, ...k) => ({ page, y, corps: 8, cellules: k });
  const entete = (p) => [L(p, 800, c(18, "Société Exemple")), L(p, 519, c(336, "Qté"), c(366, "Qté SsTrt"), c(481, "Qté")), L(p, 516, c(24, "Groupe"), c(81, "Référence"), c(211, "Désignation")), L(p, 511, c(476, "préparée")), L(p, 508, c(334, "louée"))];
  const rang = (p, y, g, r, d, q) => L(p, y, ...[c(18, g), c(64, r), c(145, d)].concat(q ? [c(339, q)] : []));
  const lignes = [...entete(1), rang(1, 490, "TEXTE", "RJ45", "REGIE", ""), rang(1, 475, "VIDÉO", "KIT-1", "Kit caméra AW-UE160", "1.00"), rang(1, 460, "VIDÉO", "AW-UE160", ". Caméra tourelle PTZ 4K", "2.00"),
    rang(1, 445, "VIDÉO", "AW-UE160/FC", ". Flight case pour AW-UE160", "2.00"), rang(1, 430, "VIDÉO", "XZ-900", "Convertisseur fibre inventé", "3.00"), L(1, 60, c(400, "Page suivante")),
    ...entete(2), rang(2, 490, "CABLAGE", "SDI-10", "Câble SDI 12G - 10m", "12.00"), rang(2, 475, "VIDÉO", "ATEM/4ME", "Mélangeur ATEM 4M/E Constellation 4K", "1.00"), rang(2, 460, "VIDÉO", "SPARE-1", "Panneau de commande caméra", ""), L(2, 60, c(400, "Page suivante"))];
  test("Devis : titres de colonnes à plusieurs hauteurs, « 1.00 », kits et accessoires", () => {
    const r = D.analyser(lignes, base);
    egal(r.filter(l => l.coche).map(l => [l.nombre, l.ref, l.texte]), [[2, "panasonic.aw-ue160", "Caméra tourelle PTZ 4K"], [3, null, "Convertisseur fibre inventé"], [1, "blackmagic.atem-4-m-e-constellation-4k", "Mélangeur ATEM 4M/E Constellation 4K"]]);
    egal(r.filter(l => l.etat === "ecarte").map(l => l.texte), ["Kit caméra AW-UE160", "Flight case pour AW-UE160", "Câble SDI 12G - 10m"]);
    const x = r.find(l => l.modele === "XZ-900"); egal([x.categorie, x.etat], ["convertisseur", "libre"]);
  });
  test("Devis : marque mal écrite et mots collés", () => {
    const r = D.analyser(D.lignesTexte("Marque\tDésignation\tQté\nBLACKMAGIQ\tMélangeur vidéo ATEM 2ME CONSTELLATION4K\t1\nBLACKMAGIQ\tMicro Convertisseur HDMI vers SDI 3G\t2\nBLACKMAGIQ\tMicro Convertisseur SDI vers HDMI 3G\t1"), base);
    egal(r.map(l => l.ref), ["blackmagic.atem-2-m-e-constellation-4k", "blackmagic.micro-converter-hdmi-to-sdi-3g", "blackmagic.micro-converter-sdi-to-hdmi-3g"]);
  });
})();

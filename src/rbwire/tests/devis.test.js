"use strict";
// Import d'un devis : lecture des lignes, quantités, reconnaissance, pose. Données inventées.
(function(){
  const D = RBW.devis, base = { appareils: CB_ORIGINE.appareils, categories: CB_ORIGINE.categories, signaux: CB_ORIGINE.signaux, connecteurs: CB_ORIGINE.connecteurs };
  const nomDe = (id) => { const a = base.appareils.find(x => x.id === id); return a ? a.marque + " " + a.modele : null; };
  const lire = (t) => D.analyser(D.lignesTexte(t), base);
  // PDF minimal écrit à la main ; objets : textes sans « n 0 obj ».
  const pdf = (objets, fin) => Uint8Array.from("%PDF-1.4\n" + objets.map((o, i) => (i + 1) + " 0 obj\n" + o + "\nendobj\n").join("") + "trailer << /Root 1 0 R " + (fin || "") + " >>\n%%EOF", c => c.charCodeAt(0));
  const flux = (t, d) => "<< /Length " + t.length + " " + (d || "") + ">>\nstream\n" + t + "\nendstream";
  const page = (contenu, police, plus) => ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] " + (plus || "") + "/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>", flux(contenu), police || "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"];
  const textes = (l) => l.map(x => x.cellules.map(c => c.t));

  test("Devis : quantités", () => {
    egal(["2", "2,00", "x3", "4 pcs", "12 u", "1.000", "1"].map(D.quantite), [2, 2, 3, 4, 12, 1, 1]);
    egal(["450,50", "2,5", "12 €", "0", "ABC", "", "15/12/2026"].map(D.quantite), [null, null, null, null, null, null, null]);
  });
  test("Devis : texte collé sans tableau", () => {
    const r = lire("Bonjour,\n2 x Blackmagic ATEM Mini Pro\n1x Yamaha QL5\nMidas M32C (x2)\n- 3 Shure ULXD4Q\nCordialement");
    egal(r.map(l => [l.nombre, nomDe(l.ref), l.etat, l.coche]), [[2, "Blackmagic Design ATEM Mini Pro", "reconnu", true], [1, "Yamaha QL5", "reconnu", true], [2, "Midas M32C", "reconnu", true], [3, "Shure ULXD4Q", "reconnu", true]]);
  });
  test("Devis : sans titre de colonne, un prix n est pas une quantité", () => {
    egal(lire("Yamaha QL5\t300,00\t2").map(l => l.nombre), [2]);
  });
  test("Devis : tableau avec prix, en-tête, prestations et totaux", () => {
    const r = lire("Société Exemple\t12 rue du Test\nRéférence\tDésignation\tJours\tQté\tPrix unitaire\tTotal HT\nVID-01\tMélangeur BMD ATEM Mini Pro\t3\t2\t450,00\t900,00\nAUD-02\tConsole YAMAHA QL-5\t3\t1\t300\t300\n" +
      "X9\tVidéoprojecteur Fictif 9000\t3\t4\t10\t40\nC1\tCâble SDI 50 m\t3\t10\t5\t50\nP1\tTechnicien vidéo ATEM Mini Pro\t3\t1\t400\t1200\nS1\tSpot Inventé\t3\t60\t1\t60\n\tTotal HT\t\t\t\t2550,00");
    egal(r.map(l => [l.nombre, nomDe(l.ref), l.etat, l.coche]), [[2, "Blackmagic Design ATEM Mini Pro", "reconnu", true], [1, "Yamaha QL5", "reconnu", true], [4, null, "libre", true],
      [10, null, "ecarte", false], [1, null, "ecarte", false], [60, null, "libre", false]]);
  });
  test("Devis : le modèle est écrit sous la désignation", () => {
    const r = lire("Désignation\tQuantité\nMélangeur vidéo\t2\nBlackmagic Design ATEM Mini Pro\nlivré avec alimentation");
    egal(r.map(l => [l.nombre, nomDe(l.ref)]), [[2, "Blackmagic Design ATEM Mini Pro"]]);
  });
  test("Devis : chaque équipement fourni se reconnaît à son nom", () => {
    const ix = D.index(base), faux = base.appareils.filter(a => { const r = D.reconnaitre(a.marque + " " + a.modele, ix); return r.sur !== a.id; }).map(a => a.marque + " " + a.modele);
    egal(faux, []);
  });
  test("Devis : une autre marque n'est jamais prise, un nom incomplet est à confirmer", () => {
    const ix = D.index(base);
    egal(D.reconnaitre("Sony QL5", ix).sur, base.appareils.some(a => a.marque === "Sony") ? null : "yamaha.ql5");
    const r = lire("1 x Blackmagic Videohub 40x40")[0];
    egal([r.etat, /40x40/.test(nomDe(r.ref))], ["confirmer", true]);
    egal(lire("1 x Table ronde blanche")[0].ref, null);
  });
  test("Devis : pose sans liaison, sans chevauchement, sous le dessin existant", () => {
    const avant = RBW.projet.poserAppareil(RBW.projet.nouveau(), base, "yamaha.ql5", { x: 320, y: 64 }).projet;
    const r = D.poser(avant, base, [{ ref: "yamaha.ql5", nombre: 2 }, { ref: "blackmagic.atem-mini-pro", nombre: 6 }, { ref: null, nom: "Spot Inventé", nombre: 1 }]);
    const b = r.projet.appareils.map(a => RBW.geo.bloc(a)), bas = b[0].y + b[0].h;
    egal([r.ids.length, r.projet.appareils.length, r.projet.liaisons.length], [9, 10, 0]);
    egal(b.slice(1).every(x => x.y > bas && x.x >= 320), true);
    egal(b.filter((x, i) => b.some((z, j) => j > i && x.x < z.x + z.l && z.x < x.x + x.l && x.y < z.y + z.h && z.y < x.y + x.h)).length, 0);
    egal(new Set(r.projet.appareils.map(a => a.nom)).size, 10);
    egal(r.projet.appareils.slice(-1)[0].ports, []);
    egal(RBW.projet.ouvrir(RBW.projet.serialiser(r.projet)).code, undefined);
    egal([D.poser(avant, base, []).code, D.poser(avant, base, [{ ref: null, nom: "X", nombre: 401 }]).code], ["devis-vide", "devis-trop-grand"]);
  });
  test("PDF : police simple, colonnes, accents, formulaire de texte", () => {
    const t = "BT /F1 10 Tf 50 700 Td (D\\351signation) Tj 250 0 Td (Qt\\351) Tj 100 0 Td (Prix) Tj ET\nBT /F1 10 Tf 1 0 0 1 50 680 Tm [(ATEM) -300 (Mini) -300 (P) 20 (ro)] TJ 253 0 Td (2) Tj 90 0 Td (450,00) Tj ET";
    egal(textes(CB.pdf.lire(pdf(page(t)))), [["Désignation", "Qté", "Prix"], ["ATEM Mini Pro", "2", "450,00"]]);
    egal(D.analyser(D.lignesDe(pdf(page(t))), base).map(l => [l.nombre, nomDe(l.ref)]), [[2, "Blackmagic Design ATEM Mini Pro"]]);
  });
  test("Devis PDF : quantité centrée en face d'une désignation sur plusieurs lignes, titres serrés", () => {
    const t = (x, y, s) => "BT /F1 10 Tf " + x + " " + y + " Td (" + s + ") Tj ET\n";
    const a = pdf(page(t(50, 700, "Ref") + t(100, 700, "Designation") + t(300, 700, "Qte") + t(321, 700, "Jours") + t(100, 680, "Melangeur video") + t(50, 674, "V1") + t(305, 674, "2") + t(330, 674, "3") + t(100, 668, "Blackmagic ATEM Mini Pro") +
      t(50, 645, "V2") + t(100, 645, "Ecran livre avec cable et montage") + t(305, 645, "4") + t(330, 645, "3")));
    egal(D.analyser(D.lignesDe(a), base).map(l => [l.nombre, nomDe(l.ref), l.coche]), [[2, "Blackmagic Design ATEM Mini Pro", true], [4, null, true]]);
    // tableau dense, quantités en haut : la description va à la ligne du dessus
    const b = pdf(page(t(100, 700, "Designation") + t(300, 700, "Qte") + t(100, 688, "Melangeur") + t(305, 688, "2") + t(100, 676, "ATEM Mini Pro") + t(100, 664, "Yamaha QL5") + t(305, 664, "3") + t(100, 652, "Midas M32C") + t(305, 652, "5")));
    egal(D.analyser(D.lignesDe(b), base).map(l => [l.nombre, nomDe(l.ref)]), [[2, "Blackmagic Design ATEM Mini Pro"], [3, "Yamaha QL5"], [5, "Midas M32C"]]);
    // tableau dense, quantités en bas de rangée : le modèle va à la quantité qui n'en a pas ; un modèle en trop reste visible, non coché
    const c = pdf(page(t(100, 700, "Designation") + t(300, 700, "Qte") + t(100, 688, "Yamaha CL5") + t(305, 688, "1") + t(100, 676, "ATEM Mini Pro") + t(100, 664, "avec disque") + t(305, 664, "2") + t(100, 652, "Midas M32C") + t(305, 652, "5") + t(100, 640, "Yamaha QL5")));
    egal(D.analyser(D.lignesDe(c), base).map(l => [l.nombre, nomDe(l.ref), l.coche]), [[1, "Yamaha CL5", true], [2, "Blackmagic Design ATEM Mini Pro", true], [5, "Midas M32C", true], [1, "Yamaha QL5", false]]);
  });
  test("Devis : nom d'un appareil hors base", () => {
    egal(["V004 Écran Fictif 55 pouces sur pied, dalle mate", "Écran 55 livré avec télécommande", "4K Player", "Projecteur Inventé à très longue désignation sans aucune virgule"].map(D.nomCourt),
      ["Écran Fictif 55 pouces sur pied", "Écran 55", "4K Player", "Projecteur Inventé à très longue"]);
  });
  test("PDF : police composite avec ToUnicode, page tournée", () => {
    const o = page("BT /F1 12 Tf 0 1 -1 0 100 50 Tm <00010002000300030001> Tj ET", "<< /Type /Font /Subtype /Type0 /Encoding /Identity-H /DescendantFonts [<< /DW 600 /W [1 [500 500] 3 3 250] >>] /ToUnicode 6 0 R >>", "/Rotate 90 ");
    o.push(flux("1 begincodespacerange <0000> <FFFF> endcodespacerange 2 beginbfchar <0001> <0051> <0003> <0035> endbfchar 1 beginbfrange <0002> <0002> <004C> endbfrange"));
    o[3] = flux("BT /F1 12 Tf 0 1 -1 0 100 50 Tm <0001000200030003000100020003> Tj ET");
    egal(textes(CB.pdf.lire(pdf(page("BT /F1 12 Tf 50 700 Td (Premier essai) Tj ET")))), [["Premier essai"]]);
    let c = null; try{ c = textes(CB.pdf.lire(pdf(o))); }catch(e){ c = e.code; }
    egal(c, "pdf-sans-texte");   // 7 caractères : trop peu pour un document
    o[3] = flux("BT /F1 12 Tf 0 1 -1 0 100 50 Tm <00010002000300030001000200030003000100020003> Tj ET");
    egal(textes(CB.pdf.lire(pdf(o))), [["QL55QL55QL5"]]);
  });
  test("PDF : protégé, scanné ou abîmé, jamais d'exception sans code", () => {
    const code = (o) => { try{ CB.pdf.lire(o); return "lu"; }catch(e){ return e.code; } };
    const bon = pdf(page("BT /F1 10 Tf 50 700 Td (Une ligne de devis) Tj ET"));
    egal([code(pdf(page(""), "")), code(pdf(page("BT ET"), "/Encrypt 9 0 R")), code(Uint8Array.from("%PDF-1.4 rien", c => c.charCodeAt(0)))], ["pdf-sans-texte", "pdf-protege", "fichier-abime"]);
    const admis = ["lu", "pdf-sans-texte", "fichier-abime", "pdf-protege"];
    for(let i = 0; i < bon.length; i += 3){ const x = bon.slice(); x[i] = (x[i] * 7 + 13) & 255; if(!admis.includes(code(x)) || !admis.includes(code(bon.slice(0, i)))) throw new Error("octet " + i + " : " + code(x) + " / " + code(bon.slice(0, i))); }
  });
})();

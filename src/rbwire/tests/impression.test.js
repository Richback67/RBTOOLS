"use strict";
// Tests de l'impression RBWire (RBW.impression) : réglages, page, mise en page (dessin dans la marge, cartouche,
// légende), couleurs d'impression, SVG autonome, nom des exports, limites du PNG.
(function(){
  const I = () => window.RBW.impression, P = () => window.RBW.projet;
  const B = () => CB.appliquer(CB_ORIGINE, CB.persoVide());
  const DATE = "14/12/2026";

  function petitProjet(base){
    let p = P().nouveau();
    const a = P().appareilLibre(p, { nom: "Caméra <script>alert(1)</script>", x: 0, y: 0 }); p = a.projet;
    p = P().ajouterPort(p, a.id, { nom: "Out", sens: "out", connecteur: "bnc", signaux: ["sdi-3g"] }).projet;
    const b = P().appareilLibre(p, { nom: "Moniteur", x: 400, y: 160 }); p = b.projet;
    p = P().ajouterPort(p, b.id, { nom: "In", sens: "in", connecteur: "bnc", signaux: ["sdi-3g"] }).projet;
    const pa = p.appareils[0].ports[0].id, pb = p.appareils[1].ports[0].id;
    const r = P().relier(p, base, { appareil: a.id, port: pa }, { appareil: b.id, port: pb });
    p = r.projet || p;
    p.cartouche = Object.assign({}, p.cartouche, { titreShow: "Gala & <b>", client: "Client SA", lieu: "Salle", date: "15/12",
      auteur: "RB", technicien: "Tech", titreDessin: "Synoptique", revision: "C" });
    return p;
  }
  const dans = (r, x0, y0, x1, y1) => r.x >= x0 - 1e-6 && r.y >= y0 - 1e-6 && r.x + r.l <= x1 + 1e-6 && r.y + r.h <= y1 + 1e-6;

  test("impression : formats du plan, en mm, paysage", () => {
    egal(I().formats, { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841], "ARCH-D": [914, 610] });
    egal(I().page("A3", "paysage"), { l: 420, h: 297 });
    egal(I().page("A3", "portrait"), { l: 297, h: 420 });
  });

  test("impression : réglages lus en français ou depuis un fichier externe, format inconnu gardé et signalé", () => {
    egal(I().normaliser({ format: "ARCH-D", orientation: "landscape" }), { format: "ARCH-D", orientation: "paysage", formatInconnu: null, client: false });
    egal(I().normaliser({ format: "arch d", orientation: "Portrait" }), { format: "ARCH-D", orientation: "portrait", formatInconnu: null, client: false });
    egal(I().normaliser({ format: "a1", orientation: "paysage" }), { format: "A1", orientation: "paysage", formatInconnu: null, client: false });
    egal(I().normaliser(undefined), { format: "A3", orientation: "paysage", formatInconnu: null, client: false });
    egal(I().normaliser({ format: "LETTER" }), { format: "A3", orientation: "paysage", formatInconnu: "LETTER", client: false });
    const p = P().nouveau(); p.cartouche.impression = { format: "LETTER", orientation: "portrait" };
    const r = I().construire(p, B(), { date: DATE });
    egal([r.infos.format, r.infos.orientation, r.infos.formatInconnu, r.infos.l], ["A3", "portrait", "LETTER", 297]);
    egal(p.cartouche.impression.format, "LETTER", "le projet n'est pas modifié");
  });

  test("impression : page A3 paysage, dessin dans la marge de 10 mm, au-dessus du cartouche 180 × 40 en bas à droite", () => {
    const base = B(), p = petitProjet(base);
    const r = I().construire(p, base, { format: "A3", orientation: "paysage", date: DATE });
    egal([r.svg.getAttribute("width"), r.svg.getAttribute("height"), r.svg.getAttribute("viewBox")], ["420mm", "297mm", "0 0 420 297"]);
    egal(r.infos.cartouche, { x: 230, y: 247, l: 180, h: 40 });
    vrai(dans(r.infos.dessin, 10, 10, 410, 247), "dessin dans la marge, au-dessus du bandeau : " + JSON.stringify(r.infos.dessin));
    vrai(r.infos.echelle > 0 && r.infos.echelle <= 0.5, "échelle plafonnée à 0,5 mm par px");
  });

  test("impression : projet charge (grande grille) sur ARCH-D, A1 et A4 portrait : tout tient dans la page", () => {
    const base = B(), p = window.RBW_CHARGE(base, window.RBW), routes = window.RBW.trace.liaisons(p);
    for(const [f, o] of [["ARCH-D", "paysage"], ["A1", "paysage"], ["A4", "portrait"], ["A0", "portrait"]]){
      const r = I().construire(p, base, { format: f, orientation: o, routes, date: DATE }), i = r.infos;
      vrai(dans(i.dessin, 10, 10, i.l - 10, i.cartouche.y), f + " " + o + " : dessin dans la page " + JSON.stringify(i.dessin));
      vrai(dans(i.cartouche, 10, 10, i.l - 10, i.h - 10), f + " : cartouche dans la marge");
      const leg = r.svg.querySelector(".legende");
      vrai(leg && leg.querySelectorAll(".leg-txt").length >= 2, f + " : légende");
    }
  });

  test("impression : cartouche (champs, « RBWire », date d'impression) et texte jamais interprété", () => {
    const base = B(), p = petitProjet(base);
    const r = I().construire(p, base, { date: DATE });
    const t = Array.from(r.svg.querySelectorAll(".cartouche text")).map(e => e.textContent);
    for(const v of ["Gala & <b>", "Client SA", "Salle", "15/12", "RB", "Tech", "Synoptique", "C", "RBWire", "Imprimé le " + DATE]) vrai(t.includes(v), "cartouche : " + v);
    vrai(!r.svg.querySelector("script") && !r.svg.querySelector("b"), "aucun élément créé depuis un texte du projet");
    vrai(Array.from(r.svg.querySelectorAll(".nom-app")).some(e => e.textContent.startsWith("Caméra <script>")), "nom de l'appareil en texte");
  });

  test("impression : couleurs d'impression (fond blanc, pas de variable de thème), légende des familles et états", () => {
    const base = B(), p = petitProjet(base);
    p.liaisons[0].signal = "sdi-3g";
    const s = I().svgImprimable(p, base, { date: DATE });
    vrai(!/var\(--/.test(s), "aucune variable CSS du thème");
    vrai(/<rect[^>]*fill="#fff"/.test(s), "fond blanc");
    const r = I().construire(p, base, { date: DATE });
    const leg = Array.from(r.svg.querySelectorAll(".leg-txt")).map(e => e.textContent);
    vrai(leg.includes(window.RBW.TXT.ui.familles.sdi), "famille SDI en légende : " + leg.join(", "));
    const trait = r.svg.querySelector(".liaison .trait");
    vrai(trait && trait.getAttribute("d") && trait.getAttribute("stroke") !== window.RBW.rendu.COULEURS.sdi, "tracé recalculé, couleur foncée pour le papier");
    // état à préciser / incompatible : présent en légende (motif lisible en noir et blanc)
    p.liaisons[0].signal = null;
    const r2 = I().construire(p, base, { date: DATE });
    const etat = r2.svg.querySelector(".liaison").getAttribute("class").replace("liaison ", "");
    if(etat !== "ok") vrai(Array.from(r2.svg.querySelectorAll(".leg-txt")).some(e => e.textContent === window.RBW.TXT.ui.impression.etats[etat]), "état " + etat + " en légende");
  });

  test("impression : SVG autonome bien formé (XML), styles inclus", () => {
    const base = B(), p = petitProjet(base);
    const s = I().svgImprimable(p, base, { date: DATE });
    const d = new DOMParser().parseFromString(s, "image/svg+xml");
    vrai(!d.querySelector("parsererror"), "XML valide");
    egal(d.documentElement.namespaceURI, "http://www.w3.org/2000/svg");
    vrai(d.querySelector("style") && /\.rbw-imp/.test(d.querySelector("style").textContent), "feuille de style incluse");
  });

  test("impression : projet vide -> page avec cartouche seulement", () => {
    const r = I().construire(P().nouveau(), B(), { date: DATE });
    vrai(r.infos.vide && !r.svg.querySelector(".dessin") && r.svg.querySelector(".cartouche"), "page vide");
  });

  // Projet dont la liaison est incompatible (sortie vers sortie) et un appareil libre (badge « à vérifier »).
  function projetIncompatible(base){
    let p = P().nouveau();
    const a = P().appareilLibre(p, { nom: "A", x: 0, y: 0 }); p = a.projet;
    p = P().ajouterPort(p, a.id, { nom: "Out", sens: "out", connecteur: "bnc", signaux: ["sdi-3g"] }).projet;
    const b = P().appareilLibre(p, { nom: "B", x: 4000, y: 4300 }); p = b.projet;   // grand dessin : petite échelle
    p = P().ajouterPort(p, b.id, { nom: "Out", sens: "out", connecteur: "bnc", signaux: ["sdi-3g"] }).projet;
    const r = P().relier(p, base, { appareil: a.id, port: p.appareils[0].ports[0].id }, { appareil: b.id, port: p.appareils[1].ports[0].id });
    p = r.projet || p;
    p.liaisons[0].signal = "sdi-3g";
    return p;
  }

  test("impression : trois motifs distincts pour incompatible / à vérifier / non vérifiable, légende identique aux traits", () => {
    for(const s of [0.1, 0.3]){
      const m = ["incompatible", "avertissement", "non-verifiable"].map(e => I().motifEtat(e, s).motif);
      egal(new Set(m).size, 3, "motifs distincts à " + s + " mm/px : " + m.join(" | "));
    }
    const base = B(), p = projetIncompatible(base);
    const r = I().construire(p, base, { format: "ARCH-D", date: DATE });
    vrai(r.svg.querySelector(".liaison.incompatible"), "liaison incompatible dessinée");
    const ech = r.svg.querySelector('.legende .leg-motif[data-etat="incompatible"]');
    const m = r.infos.motifs.incompatible;
    vrai(ech && ech.getAttribute("stroke-dasharray") === m.motif && Number(ech.getAttribute("stroke-width")) === m.largeur, "échantillon de légende = motif du trait (" + m.motif + ")");
    // règle d'échelle de la page : motif en px du dessin = mm / échelle
    const regle = Array.from(r.svg.querySelectorAll("style")).map(x => x.textContent).join("\n");
    const att = m.motif.split(" ").map(v => String(Math.round(Number(v) / r.infos.echelle * 10000) / 10000)).join(" ");
    vrai(regle.includes(".liaison.incompatible>.trait{") && regle.includes("stroke-dasharray:" + att), "motif du trait réglé sur l'échelle (" + att + ")");
  });

  // Petit projet (échelle plafonnée à 0,5 mm/px) avec une liaison de chacun des trois états à motif.
  function projetTroisEtats(base){
    let p = P().nouveau();
    const a = P().appareilLibre(p, { nom: "A", x: 0, y: 0 }); p = a.projet;
    for(const n of ["o1", "o2", "o3"]) p = P().ajouterPort(p, a.id, { nom: n, sens: "out", connecteur: "bnc", signaux: ["sdi-3g"] }).projet;
    const b = P().appareilLibre(p, { nom: "B", x: 400, y: 0 }); p = b.projet;
    p = P().ajouterPort(p, b.id, { nom: "o", sens: "out", connecteur: "bnc", signaux: ["sdi-3g"] }).projet;
    p = P().ajouterPort(p, b.id, { nom: "i1", sens: "in", connecteur: "din-1-0-2-3", signaux: ["sdi-3g"] }).projet;
    p = P().ajouterPort(p, b.id, { nom: "i2", sens: "in", connecteur: "bnc", signaux: ["sdi-3g"] }).projet;
    const A = p.appareils[0], Bq = p.appareils[1];
    const lier = (pa, pb) => { const r = P().relier(p, base, { appareil: A.id, port: pa }, { appareil: Bq.id, port: pb }); if(r.projet) p = r.projet; };
    lier(A.ports[0].id, Bq.ports[0].id); lier(A.ports[1].id, Bq.ports[1].id); lier(A.ports[2].id, Bq.ports[2].id);
    p.liaisons.forEach(l => { l.signal = "sdi-3g"; });
    p.appareils[0].ports[2].nonVerifiable = true;
    return p;
  }

  test("impression : à 0,5 mm/px, chaque échantillon de légende = motif du trait et montre au moins deux périodes", () => {
    const base = B(), p = projetTroisEtats(base);
    const r = I().construire(p, base, { format: "A3", date: DATE });
    egal(r.infos.echelle, 0.5, "petit projet : échelle plafonnée");
    const regle = Array.from(r.svg.querySelectorAll("style")).map(x => x.textContent).join("\n");
    for(const e of ["incompatible", "avertissement", "non-verifiable"]){
      vrai(r.svg.querySelector(".liaison." + e), "liaison " + e + " dessinée");
      const m = r.infos.motifs[e], ech = r.svg.querySelector('.legende .leg-motif[data-etat="' + e + '"]');
      vrai(ech, "échantillon " + e);
      egal([ech.getAttribute("stroke-dasharray"), Number(ech.getAttribute("stroke-width"))], [m.motif, m.largeur], "échantillon " + e + " = trait");
      const att = m.motif.split(" ").map(v => String(Math.round(Number(v) / 0.5 * 10000) / 10000)).join(" ");
      vrai(regle.includes(".liaison." + e + ">.trait{") && regle.includes("stroke-dasharray:" + att), "trait " + e + " : " + att + " px");
      const longueur = Number(/h([\d.]+)$/.exec(ech.getAttribute("d"))[1]);
      const periode = m.motif.split(" ").reduce((a, v) => a + Number(v), 0);
      vrai(longueur >= 2 * periode - 1e-6, e + " : échantillon " + longueur + " mm ≥ 2 × " + periode + " mm");
    }
  });

  test("impression : version client sans marques du contrôle ; version équipe avec", () => {
    const base = B(), p = projetIncompatible(base);
    const equipe = I().construire(p, base, { date: DATE });
    vrai(equipe.svg.querySelector(".appareil .badge") && equipe.svg.querySelector(".liaison > title"), "équipe : badge et bulle du contrôle");
    const c = I().construire(p, base, { client: true, date: DATE });
    vrai(c.infos.client, "infos.client");
    vrai(!c.svg.querySelector(".badge") && !c.svg.querySelector(".pastille-q") && !c.svg.querySelector(".liaison > title"), "ni badge, ni « ? », ni bulle");
    egal(c.svg.querySelector(".liaison").getAttribute("class"), "liaison");
    vrai(!c.svg.querySelector(".leg-motif") && c.svg.querySelectorAll(".legende .leg-txt").length === 1, "légende : familles seules");
    const pc = JSON.parse(JSON.stringify(p)); pc.cartouche.impression = { format: "A3", orientation: "paysage", client: true };
    vrai(!I().construire(pc, base, { date: DATE }).svg.querySelector(".badge"), "version client lue dans cartouche.impression");
  });

  test("impression : cellules du cartouche bornées par un clipPath (texte large)", () => {
    const base = B(), p = petitProjet(base);
    p.cartouche.client = "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW"; p.cartouche.titreShow = "MMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMM";
    const r = I().construire(p, base, { date: DATE });
    const textes = Array.from(r.svg.querySelectorAll(".cartouche .cart-val, .cartouche .cart-titre"));
    vrai(textes.length === 8, "8 valeurs");
    for(const t of textes){
      const id = (t.getAttribute("clip-path") || "").replace(/^url\(#|\)$/g, "");
      vrai(id && r.svg.querySelector('clipPath[id="' + id + '"] rect'), "découpe de « " + t.textContent + " »");
    }
    const titre = r.svg.querySelector(".cartouche .cart-titre").textContent;
    vrai(titre.length * 5.2 * 0.62 <= 117 + 1e-6 && titre.endsWith("…"), "titre en capitales tronqué à la cellule (" + titre.length + " car.)");
    // deux pages : identifiants distincts
    const r2 = I().construire(p, base, { date: DATE });
    vrai(r2.svg.querySelector("clipPath").id !== r.svg.querySelector("clipPath").id, "identifiants de découpe uniques");
  });

  test("impression : noms des exports et limites du PNG", () => {
    const p = P().nouveau(); p.cartouche.titreShow = "Concert: A/B";
    egal(window.RBW.fichiers.nomFichier(p, ".svg"), "Concert A B - RBWire.svg");
    egal(window.RBW.fichiers.nomFichier(p, ".png"), "Concert A B - RBWire.png");
    const a3 = I().facteurPng(420, 297);
    egal([a3.k, a3.reduit], [2, false]);
    const a0 = I().facteurPng(1189, 841);
    vrai(a0.reduit && a0.largeur * a0.hauteur <= 32e6 && a0.largeur <= 16384, "A0 : résolution réduite sous la limite");
  });

  test("impression : opts.routes utilisés sans rien retracer ; tracés de l'éditeur réutilisés ; sinon un seul calcul", () => {
    const base = B(), p = petitProjet(base), T = window.RBW.trace, orig = T.liaisons;
    const routes = orig(p);
    let n = 0;
    T.liaisons = function(){ n++; return orig.apply(this, arguments); };
    const avant = I().routesEditeur;
    try{
      I().construire(p, base, { routes, date: DATE });
      I().monter(p, base, { routes }); I().demonter();
      egal(n, 0, "opts.routes fournis : aucun tracé");
      const q = JSON.parse(JSON.stringify(p));
      let demandes = 0;
      I().routesEditeur = (x) => { demandes++; return x === q ? routes : null; };
      I().monter(q, base, {}); I().demonter();
      egal([n, demandes], [0, 1], "tracés de l'éditeur réutilisés");
      I().routesEditeur = () => null;
      const q2 = JSON.parse(JSON.stringify(p));
      I().monter(q2, base, {}); I().demonter();
      I().monter(q2, base, {}); I().demonter();
      egal(n, 1, "sans tracés fournis : un seul calcul, gardé pour ce projet");
    }finally{ T.liaisons = orig; I().routesEditeur = avant; I().demonter(); }
  });

  test("rendu : routesFinies seulement pour le projet dessiné, sans tracé provisoire", () => {
    const base = B(), p = petitProjet(base), R = window.RBW.rendu;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    R.dessiner(svg, p, base, { complet: true });
    const r = R.routesFinies(svg, p);
    vrai(r && Array.isArray(r[p.liaisons[0].id]) && r[p.liaisons[0].id].length >= 2, "tracés finis");
    egal(R.routesFinies(svg, JSON.parse(JSON.stringify(p))), null, "autre objet projet : null");
    egal(R.routesFinies(document.createElementNS("http://www.w3.org/2000/svg", "svg"), p), null);
  });
})();

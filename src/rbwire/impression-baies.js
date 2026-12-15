"use strict";
// Impression du plan des baies : pages SVG au même format et avec le même cartouche que le synoptique (impression.js).
// Découpage : toutes les baies sur une page, une page par groupe ou une page par baie. Échelle entière (1:n) par page.
// Réglages gardés dans cartouche.impression.baies {format, orientation, pages, vues, client}.
window.RBW = window.RBW || {};
(function(RBW){
  const I = RBW.impression, O = I.outils, R = RBW.renduBaies, { MARGE, CART_L, CART_H, ECART, el, nombreSvg } = O;
  const TX = () => RBW.TXT.ui.rack.impression;
  const ECHELLE_MIN = 5;      // jamais plus grand que 1:5
  const PT_PETIT = 4, PAGES = ["toutes", "groupe", "baie"];
  let compteur = 0;

  const STYLE = [
    ".rbw-imp .b-fond{fill:none;stroke:none}",
    ".rbw-imp .b-groupe{fill:#111;font-weight:700}", ".rbw-imp .b-titre{fill:#111;font-weight:700}", ".rbw-imp .b-sous,.rbw-imp .b-cote,.rbw-imp .b-num{fill:#46434f}",
    ".rbw-imp .b-titre-vue{fill:#111;font-weight:600}",
    ".rbw-imp .b-caisse{fill:#e3e1ea;stroke:#2c2a34;stroke-width:2.5}", ".rbw-imp .b-vide{fill:#fff;stroke:#8a8798;stroke-width:1}",
    ".rbw-imp .b-montant{fill:#c9c6d3;stroke:none}", ".rbw-imp .b-unites{fill:none;stroke:#d3d0dc;stroke-width:.9}",
    ".rbw-imp .b-corps{fill:#f1f0f5;stroke:#2c2a34;stroke-width:1.6}", ".rbw-imp .b-mat.acc>.b-corps{fill:#fff;stroke:#5c5a66}",
    ".rbw-imp .b-mat.dos>.b-corps{fill:#fafafc;stroke:#8a8798;stroke-dasharray:7 5}", ".rbw-imp .b-mat.dos .b-nom{fill:#6b6879;font-weight:400}",
    ".rbw-imp .b-nom{fill:#111;font-weight:600}", ".rbw-imp .b-detail{fill:#46434f;font-weight:400}", ".rbw-imp .b-vis{fill:#8a8798}",
    ".rbw-imp .b-motif{fill:none;stroke:#8a8798;stroke-width:1.6}", ".rbw-imp .b-trou{fill:#8a8798}", ".rbw-imp .b-inter{fill:#e8b4ae;stroke:#8a8798;stroke-width:1.2}", ".rbw-imp .b-zone{fill:none;stroke:#b8b5c4;stroke-width:1;stroke-dasharray:5 5}",
    ".rbw-imp .b-facade{fill:#2c2a34}", ".rbw-imp .b-estime{fill:none;stroke:#fff;stroke-width:3;stroke-dasharray:4 5}", ".rbw-imp .b-verif{fill:#a85a00;font-weight:700}"
  ].join("\n");

  // Réglages du projet, complétés : {format, orientation, pages, vues, client}.
  function reglages(projet){
    const imp = projet && projet.cartouche && projet.cartouche.impression, b = (imp && typeof imp === "object" && imp.baies && typeof imp.baies === "object" ? imp.baies : null) || {};
    const n = I.normaliser({ format: b.format || (imp && imp.format), orientation: b.orientation || (imp && imp.orientation) });
    const vues = Array.isArray(b.vues) ? R.VUES.filter(v => b.vues.includes(v)) : [];
    return { format: n.format, orientation: n.orientation, pages: PAGES.includes(b.pages) ? b.pages : "toutes", vues: vues.length ? vues : R.VUES.slice(), client: b.client === true };
  }
  // Pages à imprimer : [{titre, ids}].
  function decoupage(projet, mode){
    const l = projet.baies || [];
    if(mode === "baie") return l.map(b => ({ titre: (b.groupe ? b.groupe + " / " : "") + b.nom, ids: [b.id] }));
    if(mode === "groupe") return RBW.baies.groupes(projet).map(g => ({ titre: g.nom, ids: g.baies.map(b => b.id) }));
    return l.length ? [{ titre: "", ids: l.map(b => b.id) }] : [];
  }
  // Répartition en rangs qui donne la plus grande échelle dans une zone de l × h mm : {plan, n: dénominateur}.
  function ajuster(projet, opts, l, h){
    const essayer = (largeurMax) => { const plan = R.disposer(projet, Object.assign({}, opts, { largeurMax })); return { plan, n: Math.max(ECHELLE_MIN, Math.ceil(Math.max(plan.l / l, plan.h / h) - 1e-6)) }; };
    let mieux = essayer(0), largeur = mieux.plan.l;
    // élargit ou resserre les rangs : chaque pas retire au moins une baie du rang le plus long
    for(let i = 0; i < 60; i++){
      const r = essayer(largeur - 1);
      if(r.plan.l >= largeur) break;
      if(r.n < mieux.n) mieux = r;
      largeur = r.plan.l;
    }
    return mieux;
  }
  // Construit une page : {svg, infos: {format, orientation, l, h, n (échelle 1:n), pt, vide}}.
  function construire(projet, base, r, page){
    const pg = I.page(r.format, r.orientation), id = "rbwb" + (++compteur), T = TX();
    const titre = T.titreDessin + (page.titre ? RBW.TXT.deuxPoints("") + page.titre : "");
    const infos = { format: r.format, orientation: r.orientation, l: pg.l, h: pg.h, date: new Date().toLocaleDateString(RBW.LOC), vide: !page.ids.length };
    const svg = el("svg", { class: "rbw-imp " + id, width: pg.l + "mm", height: pg.h + "mm", viewBox: "0 0 " + pg.l + " " + pg.h, "font-family": O.POLICE });
    el("title", null, svg).textContent = titre;
    el("style", null, svg).textContent = O.STYLE + "\n" + STYLE;
    const ctx = { id, n: 0, defs: el("defs", null, svg), s: 0 }, yBas = pg.h - MARGE - CART_H;
    el("rect", { x: 0, y: 0, width: pg.l, height: pg.h, fill: "#fff" }, svg);
    const zone = { x: MARGE, y: MARGE, l: pg.l - 2 * MARGE, h: yBas - ECART - MARGE };
    if(!infos.vide){
      const opts = { vues: r.vues, ids: page.ids }, a = ajuster(projet, opts, zone.l, zone.h), s = 1 / a.n;
      const g = el("g", { class: "dessin", transform: "translate(" + nombreSvg(zone.x + (zone.l - a.plan.l * s) / 2) + " " + nombreSvg(zone.y + (zone.h - a.plan.h * s) / 2) + ") scale(" + nombreSvg(s) + ")" }, svg);
      R.dessiner(g, projet, base, Object.assign({ plan: a.plan, controle: !r.client }, opts));
      infos.n = a.n; infos.pt = Math.round(18 * s * O.PT_MM * 10) / 10;
      infos.dessin = { l: a.plan.l * s, h: a.plan.h * s };
      // légende à gauche du cartouche (au-dessus : pas la place en portrait étroit, elle est alors omise)
      const lLeg = pg.l - 2 * MARGE - CART_L - ECART;
      if(a.plan.domaines.length && lLeg > 34){
        const lg = el("g", { class: "legende" }, svg);
        O.texte(lg, MARGE, yBas + 3, T.legende, "leg-titre");
        const lc = 40, cols = Math.max(1, Math.floor(lLeg / lc)), rangs = Math.max(1, Math.ceil(a.plan.domaines.length / cols));
        a.plan.domaines.forEach((d, i) => {
          const x = MARGE + Math.floor(i / rangs) * lc, y = yBas + 7.5 + (i % rangs) * 4.2;
          el("rect", { x: nombreSvg(x), y: nombreSvg(y - 2.2), width: 2, height: 3, fill: R.DOMAINES[d] }, lg);
          O.texte(lg, x + 4, y + .2, O.tronquer(RBW.TXT.ui.domaines[d] || d, lc - 6, 2.6), "leg-txt");
        });
      }
      if(lLeg > 34) O.texte(svg, MARGE, pg.h - MARGE - 1, T.echelleCourte(a.n), "leg-txt");
    }
    const c = Object.assign({}, projet.cartouche, { titreDessin: titre });
    O.dessinerCartouche(svg, { cartouche: c }, pg.l - MARGE - CART_L, yBas, infos, ctx);
    return { svg, infos };
  }
  // Toutes les pages, avec les réglages du projet ou ceux donnés.
  function pages(projet, base, opts){
    const r = Object.assign(reglages(projet), opts || {}), l = decoupage(projet, r.pages);
    return (l.length ? l : [{ titre: "", ids: [] }]).map(p => construire(projet, base, r, p));
  }
  const nom = (projet, ext) => RBW.fichiers.nomFichier(projet, "") + TX().suffixe + ext;

  // Fenêtre « Imprimer les baies / PDF », même contexte que RBW.impression.fenetre.
  async function fenetre(ctx){
    const PN = RBW.panneaux, h = PN.h, T = TX(), TI = RBW.TXT.ui.impression, F = RBW.TXT.ui.fichiers, projet = ctx.projet(), base = ctx.base;
    if(!(projet.baies || []).length){ ctx.statut(T.vide, "err"); return null; }
    const depart = reglages(projet), choix = JSON.parse(JSON.stringify(depart));
    let index = 0;
    const liste = (id, cle, valeurs) => { const s = h("select", { id, onchange: (e) => { choix[cle] = e.target.value; index = 0; apercu(); } }, valeurs.map(([v, n]) => h("option", { value: v }, n))); s.value = choix[cle]; return s; };
    const caseVue = (v) => h("label", { class: "imp-client" }, h("input", { type: "checkbox", id: "impVue-" + v, checked: choix.vues.includes(v), onchange: (e) => {
      const l = R.VUES.filter(x => x === v ? e.target.checked : choix.vues.includes(x));
      if(!l.length){ e.target.checked = true; return; }   // il reste toujours une vue
      choix.vues = l; apercu();
    } }), RBW.TXT.ui.rack.vues[v]);
    const infos = h("div", { class: "imp-infos", id: "impInfos" }), cadre = h("div", { class: "imp-apercu", id: "impApercu", "aria-label": TI.apercu });
    const compte = h("span", { id: "impPage" }), tourner = (d) => { index += d; apercu(); };
    const avant = h("button", { id: "impPrecedente", onclick: () => tourner(-1), title: T.precedente, "aria-label": T.precedente }, "‹"), apres = h("button", { id: "impSuivante", onclick: () => tourner(1), title: T.suivante, "aria-label": T.suivante }, "›");
    const nav = h("div", { class: "imp-nav" }, avant, compte, apres);
    function apercu(){
      const l = decoupage(projet, choix.pages);
      index = Math.max(0, Math.min(l.length - 1, index));
      const r = construire(projet, base, choix, l[index]);
      r.svg.removeAttribute("width"); r.svg.removeAttribute("height");
      cadre.textContent = ""; cadre.append(r.svg);
      nav.hidden = l.length < 2; avant.disabled = !index; apres.disabled = index === l.length - 1;
      compte.textContent = T.page(index + 1, l.length, l[index].titre);
      infos.textContent = "";
      infos.append(h("p", null, T.echelle(r.infos.n, O.nombre(r.infos.pt, 1))));
      if(r.infos.pt < PT_PETIT) infos.append(h("p", { class: "imp-alerte" }, T.petit));
      if(l.length > 1) infos.append(h("p", { class: "aide" }, T.exportPage));
    }
    const corps = h("div", { id: "impressionCorps" },
      h("div", { class: "imp-reglages trois" }, O.champ(h, TI.format, liste("impFormat", "format", Object.keys(I.formats).map(f => [f, f]))),
        O.champ(h, TI.orientation, liste("impOrientation", "orientation", ["paysage", "portrait"].map(o => [o, TI.orientations[o]]))), O.champ(h, T.pages, liste("impPages", "pages", PAGES.map(p => [p, T.choixPages[p]])))),
      h("div", { class: "imp-vues" }, h("span", null, T.vues), R.VUES.map(caseVue),
        h("label", { class: "imp-client", title: T.client }, h("input", { type: "checkbox", id: "impClient", checked: choix.client, onchange: (e) => { choix.client = e.target.checked; apercu(); } }), TI.client)),
      nav, cadre, infos, h("p", { class: "aide" }, TI.aide));
    apercu();
    const action = await PN.modale(T.titre, corps, [{ texte: RBW.TXT.ui.fermer, valeur: null, annuler: true }, { texte: TI.exporterSvg, valeur: "svg" }, { texte: TI.exporterPng, valeur: "png" }, { texte: TI.imprimer, valeur: "imprimer", primaire: true }]);
    if(!action) return null;
    if(JSON.stringify(choix) !== JSON.stringify(depart)){
      const p = JSON.parse(JSON.stringify(ctx.projet())), c = p.cartouche || (p.cartouche = {});
      c.impression = Object.assign({}, c.impression && typeof c.impression === "object" ? c.impression : {}, { baies: choix });
      ctx.appliquer(p);
    }
    const p = ctx.projet();
    try{
      if(action === "imprimer"){ O.imprimerPages(pages(p, base, choix), nom(p, "")); return action; }
      const l = decoupage(p, choix.pages), page = construire(p, base, choix, l[index]), suite = l.length > 1 ? " " + (index + 1) : "";
      let r;
      if(action === "svg") r = await RBW.fichiers.enregistrer(nom(p, suite + ".svg"), '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(page.svg), { mime: "image/svg+xml", ext: ".svg", description: TI.typeSvg });
      else r = await RBW.fichiers.enregistrer(nom(p, suite + ".png"), (await O.pngDePage(page)).blob, { mime: "image/png", ext: ".png", description: TI.typePng });
      if(r) ctx.statut(r.telecharge ? F.telecharge(r.nom) : F.enregistre(r.nom), "ok");
    }catch(e){ ctx.statut(TI.erreur((e && e.message) || String(e)), "err"); }
    return action;
  }
  RBW.impressionBaies = { reglages, decoupage, ajuster, construire, pages, nom, fenetre };
})(window.RBW);

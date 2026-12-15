"use strict";
// Impression RBWire : une page SVG (format, orientation, marge de 10 mm) avec le dessin ajusté à la page, la légende
// des familles de signal en bas à gauche et le cartouche en bas à droite ; impression par le navigateur (PDF),
// exports SVG et PNG. Fond blanc et couleurs d'impression fixes, quel que soit le thème de l'éditeur.
// Les tracés sont recalculés en entier (RBW.trace.liaisons, un seul index), jamais repris du cache de l'écran.
// Aucune donnée utilisateur n'est injectée en HTML : textContent / setAttribute uniquement.
window.RBW = window.RBW || {};
(function(RBW){
  const NS = "http://www.w3.org/2000/svg";
  // Formats en mm, paysage (largeur, hauteur).
  const formats = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841], "ARCH-D": [914, 610] };
  const MARGE = 10, CART_L = 180, CART_H = 40, ECART = 5, FORMAT_DEFAUT = "A3";
  const ECHELLE_MAX = 0.5;          // mm par px du dessin : un petit projet n'est pas agrandi au-delà (texte des ports ≈ 14 pt)
  const MARGE_DESSIN = 16;          // px autour du dessin
  const LEG_LIGNE = 4.2, LEG_TITRE = 5.5, LEG_COL_MIN = 42, LEG_SEULE_MIN = 60;
  const POLICE = "Segoe UI, Arial, Helvetica, sans-serif";
  const PX_MM = 96 / 25.4, PT_MM = 72 / 25.4;
  const PT_PETIT = 4;               // texte des ports sous ce corps (pt) : conseiller un format plus grand
  const PNG_FACTEUR = 2, PNG_MAX_PIXELS = 32e6, PNG_MAX_COTE = 16384;
  const TXT = () => RBW.TXT.ui.impression;
  const ORDRE_ETATS = ["incompatible", "avertissement", "a-preciser", "non-verifiable"];

  // Couleurs d'impression : couleurs de l'écran foncées de 15 % (traits fins lisibles sur papier blanc).
  function foncer(hex, k){
    const n = parseInt(hex.slice(1), 16);
    return "#" + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v * (1 - k)).toString(16).padStart(2, "0")).join("");
  }
  let correspondance = null;
  function couleursImpression(){
    if(correspondance) return correspondance;
    correspondance = new Map();
    for(const c of Object.values(RBW.rendu.COULEURS).concat(RBW.rendu.GRIS)) correspondance.set(c.toLowerCase(), foncer(c, 0.15));
    return correspondance;
  }
  const ERR = "#c0262d", WARN = "#a85a00", MUET = "#6b6879", ACCENT = "#4b3fc0";
  // Motifs des états du contrôle, en mm sur le papier (lisibles en noir et blanc, à toute échelle) : incompatible en
  // longs tirets épais, à vérifier en trait-point, non vérifiable en pointillés. largeur : épaisseur minimale (mm) ;
  // px : épaisseur à l'écran. « À préciser » garde un trait plein et la pastille « ? ».
  const MOTIFS = {
    incompatible: { couleur: ERR, largeur: 0.4, px: 2.4, motif: [2.4, 1.2] },
    avertissement: { couleur: WARN, largeur: 0.3, px: 1.6, motif: [2.4, 0.7, 0.45, 0.7] },
    "non-verifiable": { couleur: MUET, largeur: 0.3, px: 1.6, motif: [0.45, 0.9] }
  };
  // Épaisseur et motif d'un état à l'échelle s (mm par px) : {largeur, motif} en mm. Le trait n'est jamais plus fin que
  // son épaisseur à l'écran (px × s) ; le motif grandit avec lui pour garder ses proportions.
  function motifEtat(etat, s){
    const m = MOTIFS[etat], f = Math.max(1, ((m.px * s) || 0) / m.largeur);
    const r = (v) => Math.round(v * 1000) / 1000;
    return { largeur: r(m.largeur * f), motif: m.motif.map(v => r(v * f)).join(" ") };
  }
  let compteurPages = 0;   // identifiants uniques (clipPath, règles d'échelle) : plusieurs pages peuvent coexister

  // Feuille de style de la page, limitée à .rbw-imp : elle l'emporte sur style.css quand la page est dans le document
  // (aperçu, impression) et suffit seule dans un fichier SVG exporté.
  const STYLE = [
    ".rbw-imp text{font-family:" + POLICE + "}",
    ".rbw-imp .zone>.cadre{fill:#f6f6f8;fill-opacity:1;stroke:#8a8798;stroke-width:1.5;stroke-dasharray:6 4}",
    ".rbw-imp .zone>.bandeau{fill:#e7e6ed;fill-opacity:1}",
    ".rbw-imp .zone>.titre-zone{fill:#16151b;font-size:13px;font-weight:600}",
    ".rbw-imp .zone>.poignee,.rbw-imp .liaison>.zone-clic{display:none}",
    ".rbw-imp .appareil>.corps{fill:#fff;stroke:#4a4756;stroke-width:1}",
    ".rbw-imp .appareil>.entete{fill:#ebeaf0}",
    ".rbw-imp .appareil .nom-app{fill:#111;font-size:12px;font-weight:700}",
    ".rbw-imp .appareil .modele-app{fill:#46434f;font-size:10px}",
    ".rbw-imp .appareil .port-txt{fill:#111;font-size:10px}",
    ".rbw-imp .appareil .port-txt.masque{fill:" + MUET + ";font-style:italic}",
    ".rbw-imp .appareil .ip-txt{fill:#46434f;font-size:10px}",
    ".rbw-imp .appareil .section-txt{fill:#46434f;font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:.04em}",
    ".rbw-imp .appareil .point{stroke:#fff;stroke-width:1}",
    ".rbw-imp .appareil .badge>rect{fill:#fde8e8;stroke:" + ERR + ";stroke-width:.8}",
    ".rbw-imp .appareil .badge>text{fill:" + ERR + ";font-size:8.5px;font-weight:600}",
    ".rbw-imp .texte-libre>text{fill:#111;font-size:14px}",
    ".rbw-imp .texte-libre>.cadre-sel{fill:none;stroke:none}",
    ".rbw-imp .liaison>.trait{fill:none;stroke-width:1.6;stroke-linejoin:round}",
    // états : couleur ici ; épaisseur et motif (en mm sur le papier) ajoutés par page, une fois l'échelle connue (MOTIFS)
    ".rbw-imp .liaison.incompatible>.trait{stroke:" + ERR + "!important}",
    ".rbw-imp .liaison.avertissement>.trait{stroke:" + WARN + "!important}",
    ".rbw-imp .liaison.non-verifiable>.trait{stroke:" + MUET + "!important}",
    ".rbw-imp .liaison .num-cable{font-size:9px;font-weight:600;fill:#111;paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}",
    ".rbw-imp .liaison .pastille-q>circle{fill:#fff;stroke:" + ACCENT + ";stroke-width:1.2}",
    ".rbw-imp .liaison .pastille-q>text{fill:" + ACCENT + ";font-size:9px;font-weight:700}",
    ".rbw-imp .cart-cadre{fill:#fff;stroke:#111;stroke-width:.35}",
    ".rbw-imp .cart-trait{stroke:#111;stroke-width:.2}",
    ".rbw-imp .cart-lbl{fill:#5a5766;font-size:1.9px;letter-spacing:.04px}",
    ".rbw-imp .cart-val{fill:#111;font-size:3.4px}",
    ".rbw-imp .cart-titre{fill:#111;font-size:5.2px;font-weight:700}",
    ".rbw-imp .cart-pied{fill:#5a5766;font-size:2.2px}",
    ".rbw-imp .cart-logiciel{fill:#111;font-size:2.6px;font-weight:700;letter-spacing:.2px}",
    ".rbw-imp .leg-titre{fill:#111;font-size:3px;font-weight:700}",
    ".rbw-imp .leg-txt{fill:#111;font-size:2.6px}"
  ].join("\n");

  function el(tag, attrs, parent){
    const e = document.createElementNS(NS, tag);
    if(attrs) for(const k of Object.keys(attrs)){ const v = attrs[k]; if(v !== undefined && v !== null) e.setAttribute(k, v); }
    if(parent) parent.appendChild(e);
    return e;
  }
  function texte(parent, x, y, contenu, classe, attrs){
    const t = el("text", Object.assign({ x, y, class: classe }, attrs || {}), parent);
    t.textContent = contenu;
    return t;
  }
  // Coupe un texte trop long pour la largeur (mm) à la taille de police donnée (mm), à 0,62 em par caractère (prudent
  // pour le gras et les capitales) ; les cellules du cartouche et de la légende sont en plus bornées par un clipPath.
  function tronquer(s, largeur, police){
    s = String(s == null ? "" : s).replace(/\s+/g, " ").trim();
    const n = Math.max(1, Math.floor(largeur / (police * 0.62)));
    return s.length > n ? s.slice(0, Math.max(1, n - 1)) + "…" : s;
  }
  const nombre = (v, d) => Number(v).toLocaleString(RBW.LOC, { maximumFractionDigits: d, minimumFractionDigits: 0 });

  // ---- réglages ------------------------------------------------------------------------------------
  // Lit cartouche.impression : format (« A3 », « a3 », « ARCH-D », « arch-d »…) et orientation (« paysage » / « portrait »,
  // ou « landscape » / « portrait » du fichier externe). Renvoie {format, orientation: "paysage"|"portrait", formatInconnu}.
  // Un format inconnu est signalé (formatInconnu) et remplacé à l'impression par A3, sans être effacé du projet.
  function normaliser(imp){
    const i = imp && typeof imp === "object" ? imp : {};
    const brut = typeof i.format === "string" ? i.format.trim() : "";
    let cle = brut.toUpperCase().replace(/[\s_]+/g, "-");
    if(cle === "ARCHD") cle = "ARCH-D";
    const o = typeof i.orientation === "string" ? i.orientation.trim().toLowerCase() : "";
    return {
      format: formats[cle] ? cle : FORMAT_DEFAUT,
      orientation: o === "portrait" ? "portrait" : "paysage",
      formatInconnu: brut && !formats[cle] ? brut : null,
      client: i.client === true     // version client : sans les marques du contrôle
    };
  }
  // Dimensions de la page en mm : {l, h}.
  function page(format, orientation){
    const f = formats[format] || formats[FORMAT_DEFAUT];
    return orientation === "portrait" ? { l: f[1], h: f[0] } : { l: f[0], h: f[1] };
  }
  function reglages(projet, opts){
    const n = normaliser(projet && projet.cartouche && projet.cartouche.impression);
    const o = opts || {};
    const r = normaliser({ format: o.format || n.format, orientation: o.orientation || n.orientation });
    r.formatInconnu = o.format ? r.formatInconnu : n.formatInconnu;
    r.client = typeof o.client === "boolean" ? o.client : n.client;
    return r;
  }

  // ---- contenu -------------------------------------------------------------------------------------
  function boiteDessin(projet, routes){
    const b = RBW.geo.boiteEnglobante(projet);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, rien = true;
    const pt = (x, y) => { if(Number.isFinite(x) && Number.isFinite(y)){ rien = false; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } };
    const vide = !(projet.appareils || []).length && !(projet.zones || []).length && !(projet.textes || []).length;
    if(!vide){ pt(b.x, b.y); pt(b.x + b.l, b.y + b.h); }
    for(const id of Object.keys(routes || {})) for(const q of routes[id] || []) pt(q.x, q.y);
    for(const t of projet.textes || []){
      const lignes = String(t.texte || "").split("\n");
      pt(t.x - 4, t.y - 2); pt(t.x + Math.max(24, Math.max(...lignes.map(s => s.length)) * 8.2 + 8), t.y + lignes.length * 18 + 6);
    }
    if(rien) return null;
    return { x: x0 - MARGE_DESSIN, y: y0 - MARGE_DESSIN, l: x1 - x0 + 2 * MARGE_DESSIN, h: y1 - y0 + 2 * MARGE_DESSIN };
  }

  // Éléments de la légende : familles de signal portées par les liaisons, puis états du contrôle présents.
  function elementsLegende(projet, base, controles){
    const fam = new Map(((base && base.signaux) || []).map(s => [s.id, s.famille]));
    const noms = RBW.TXT.ui.familles, C = couleursImpression();
    const vues = new Set();
    let gris = false;
    for(const l of projet.liaisons || []){
      const f = l.signal && fam.get(l.signal);
      if(f && RBW.rendu.COULEURS[f]) vues.add(f); else gris = true;
    }
    const tri = (a, b) => String(noms[a] || a).localeCompare(String(noms[b] || b), RBW.LOC, { sensitivity: "base" });
    const r = Array.from(vues).sort(tri).map(f => ({ texte: noms[f] || f, couleur: C.get(RBW.rendu.COULEURS[f].toLowerCase()) }));
    if(gris) r.push({ texte: TXT().nonPrecise, couleur: C.get(RBW.rendu.GRIS.toLowerCase()) });
    const etats = new Set(Array.from(controles.values()).map(c => c && c.etat));
    for(const e of ORDRE_ETATS) if(etats.has(e)) r.push({ texte: TXT().etats[e], etat: e });
    return r;
  }
  // Longueur des échantillons de légende (mm) à l'échelle s : au moins deux périodes complètes du plus long motif des
  // trois états (le motif grandit avec l'épaisseur, motifEtat), jamais moins de 7 mm.
  function longueurEchantillon(s){
    let p = 0;
    for(const e of Object.keys(MOTIFS)) p = Math.max(p, motifEtat(e, s).motif.split(" ").reduce((a, v) => a + Number(v), 0));
    return Math.max(7, Math.ceil(2 * p * 10) / 10);
  }
  // Échantillon de légende : pour un état, même épaisseur et même motif (mm) que les traits du dessin (motifEtat).
  function echantillon(g, x, y, it, s, L){
    if(MOTIFS[it.etat]){
      const m = motifEtat(it.etat, s);
      el("path", { class: "leg-motif", "data-etat": it.etat, d: "M" + x + " " + y + "h" + L, stroke: MOTIFS[it.etat].couleur, "stroke-width": m.largeur, "stroke-dasharray": m.motif, fill: "none" }, g);
    }else if(it.etat === "a-preciser"){
      el("path", { d: "M" + x + " " + y + "h" + L, stroke: "#5c5a66", "stroke-width": .4, fill: "none" }, g);
      el("circle", { cx: x + L / 2, cy: y, r: 1.5, fill: "#fff", stroke: ACCENT, "stroke-width": .3 }, g);
      texte(g, x + L / 2, y + .8, "?", null, { "text-anchor": "middle", "font-size": 2.2, "font-weight": 700, fill: ACCENT });
    }else el("path", { d: "M" + x + " " + y + "h" + L, stroke: it.couleur, "stroke-width": .7, fill: "none" }, g);
  }
  // Mise en page de la légende dans une boîte (mm) ; renvoie la hauteur utilisée.
  function dessinerLegende(parent, items, x, y, l, hMax, pg){
    if(!items.length) return 0;
    const g = el("g", { class: "legende" }, parent);
    texte(g, x, y + 3, TXT().legende, "leg-titre");
    const rangsMax = Math.max(1, Math.floor((hMax - LEG_TITRE) / LEG_LIGNE));
    const cols = Math.max(1, Math.ceil(items.length / rangsMax)), rangs = Math.ceil(items.length / cols);
    const lc = l / cols, L = longueurEchantillon(pg.s);
    items.forEach((it, i) => {
      const c = Math.floor(i / rangs), r = i % rangs, cx = x + c * lc, cy = y + LEG_TITRE + r * LEG_LIGNE + 1.5;
      echantillon(g, cx, cy, it, pg.s, L);
      const t = texte(g, cx + L + 2, cy + .9, tronquer(it.texte, lc - L - 3, 2.6), "leg-txt");
      t.setAttribute("clip-path", "url(#" + decoupe(pg, cx + L + 2, cy - LEG_LIGNE / 2, Math.max(1, lc - L - 3), LEG_LIGNE) + ")");
    });
    return LEG_TITRE + rangs * LEG_LIGNE;
  }
  function hauteurLegende(n, l){
    if(!n) return 0;
    const cols = Math.max(1, Math.floor(l / LEG_COL_MIN));
    return LEG_TITRE + Math.ceil(n / cols) * LEG_LIGNE + 2;
  }

  // Cartouche de 180 × 40 mm : titre du show, client, titre du dessin, lieu, date, auteur, technicien, révision ;
  // en pied « RBWire », le format et la date d'impression.
  // Rectangle de découpe (clipPath, dans le repère de l'élément découpé) ; renvoie son identifiant, unique dans le document.
  function decoupe(pg, x, y, l, h){
    const id = pg.id + "-d" + (++pg.n);
    const cp = el("clipPath", { id }, pg.defs);
    el("rect", { x: nombreSvg(x), y: nombreSvg(y), width: nombreSvg(l), height: nombreSvg(h) }, cp);
    return id;
  }
  function dessinerCartouche(parent, projet, x, y, infos, pg){
    const c = (projet && projet.cartouche) || {}, C = RBW.TXT.cartouche;
    const val = (k) => typeof c[k] === "string" ? c[k] : "";
    const g = el("g", { class: "cartouche", transform: "translate(" + x + " " + y + ")" }, parent);
    el("rect", { class: "cart-cadre", x: 0, y: 0, width: CART_L, height: CART_H }, g);
    // chaque cellule est bornée par un clipPath : un texte plus large que prévu ne déborde jamais sur la voisine
    const cellule = (cx, cy, l, h, cle, grand) => {
      const clip = "url(#" + decoupe(pg, cx + 0.5, cy, l - 1, h) + ")";   // repère local du cartouche
      texte(g, cx + 1.5, cy + 2.6, C[cle].toUpperCase(), "cart-lbl", { "clip-path": clip });
      const taille = grand ? 5.2 : 3.4;
      texte(g, cx + 1.5, cy + h - (grand ? 2.6 : 2), tronquer(val(cle), l - 3, taille), grand ? "cart-titre" : "cart-val", { "clip-path": clip });
    };
    const trait = (x1, y1, x2, y2) => el("path", { class: "cart-trait", d: "M" + x1 + " " + y1 + "L" + x2 + " " + y2 }, g);
    trait(0, 13, CART_L, 13); trait(0, 23, CART_L, 23); trait(0, 33, CART_L, 33);
    trait(120, 0, 120, 23); trait(45, 23, 45, 33); trait(90, 23, 90, 33); trait(135, 23, 135, 33);
    cellule(0, 0, 120, 13, "titreShow", true); cellule(120, 0, 60, 13, "client");
    cellule(0, 13, 120, 10, "titreDessin"); cellule(120, 13, 60, 10, "lieu");
    cellule(0, 23, 45, 10, "date"); cellule(45, 23, 45, 10, "auteur"); cellule(90, 23, 45, 10, "technicien"); cellule(135, 23, 45, 10, "revision");
    texte(g, 1.5, 37.6, TXT().logiciel, "cart-logiciel");
    texte(g, CART_L / 2, 37.4, TXT().page(infos.format, RBW.TXT.ui.impression.orientations[infos.orientation], infos.l, infos.h), "cart-pied", { "text-anchor": "middle" });
    texte(g, CART_L - 1.5, 37.4, TXT().imprimeLe(infos.date), "cart-pied", { "text-anchor": "end" });
  }

  // Construit la page : {svg: élément <svg>, infos: {format, orientation, client, l, h, echelle (mm par px), pourcent,
  // pt (texte des ports), dessin et cartouche: rectangles en mm, motifs: {état: {largeur, motif}} en mm, vide,
  // formatInconnu}}. opts : {format, orientation, client (version client), routes (sinon calculées), date (texte)}.
  function construire(projet, base, opts){
    const o = opts || {}, p = projet || RBW.projet.nouveau();
    const r = reglages(p, o), pg = page(r.format, r.orientation);
    const routes = o.routes || routesDe(p);
    const date = o.date || new Date().toLocaleDateString(RBW.LOC);
    const infos = { format: r.format, orientation: r.orientation, client: r.client, formatInconnu: r.formatInconnu, l: pg.l, h: pg.h, date, vide: false };
    const titre = (p.cartouche && typeof p.cartouche.titreShow === "string" && p.cartouche.titreShow) || RBW.TXT.ui.sansTitre;
    const id = "rbwp" + (++compteurPages);

    const svg = el("svg", { class: "rbw-imp " + id, width: pg.l + "mm", height: pg.h + "mm", viewBox: "0 0 " + pg.l + " " + pg.h,
      "font-family": POLICE });
    el("title", null, svg).textContent = titre;
    el("style", null, svg).textContent = STYLE;
    const styleEchelle = el("style", null, svg);
    const ctx = { id, n: 0, defs: el("defs", null, svg), s: 0 };
    el("rect", { x: 0, y: 0, width: pg.l, height: pg.h, fill: "#fff" }, svg);

    // bandeau du bas : légende à gauche du cartouche, ou au-dessus s'il n'y a pas la place (portrait étroit)
    const dessinTmp = el("g", null, null);
    const res = RBW.rendu.dessinerStatique(dessinTmp, p, base, routes, { controle: !r.client });
    const items = elementsLegende(p, base, res.controles);
    const lDispo = pg.l - 2 * MARGE - CART_L - ECART;
    const cote = lDispo >= LEG_SEULE_MIN;
    const hLeg = cote ? 0 : hauteurLegende(items.length, pg.l - 2 * MARGE);
    const yBas = pg.h - MARGE - CART_H;
    const zone = { x: MARGE, y: MARGE, l: pg.l - 2 * MARGE, h: yBas - ECART - (hLeg ? hLeg + ECART : 0) - MARGE };

    const boite = boiteDessin(p, routes);
    if(!boite){ infos.vide = true; infos.echelle = 0; }
    else{
      const s = Math.min(zone.l / boite.l, zone.h / boite.h, ECHELLE_MAX);
      ctx.s = s;
      const tx = zone.x + (zone.l - boite.l * s) / 2, ty = zone.y + (zone.h - boite.h * s) / 2;
      const g = el("g", { class: "dessin", transform: "translate(" + nombreSvg(tx) + " " + nombreSvg(ty) + ") scale(" + nombreSvg(s) + ") translate(" + (-boite.x) + " " + (-boite.y) + ")" }, svg);
      while(dessinTmp.firstChild) g.appendChild(dessinTmp.firstChild);
      // couleurs des familles foncées pour le papier
      const C = couleursImpression();
      for(const e of g.querySelectorAll("[stroke],[fill]")){
        for(const a of ["stroke", "fill"]){ const v = e.getAttribute(a); const n = v && C.get(v.toLowerCase()); if(n) e.setAttribute(a, n); }
      }
      infos.echelle = s;
      infos.dessin = { x: tx, y: ty, l: boite.l * s, h: boite.h * s };
      infos.pourcent = Math.round(s * PX_MM * 100);
      infos.pt = Math.round(10 * s * PT_MM * 10) / 10;
    }
    // motifs des états, l'échelle étant connue : épaisseur et tirets en px du dessin = mm sur le papier / s
    infos.motifs = {};
    const regles = [];
    for(const e of Object.keys(MOTIFS)){
      const m = motifEtat(e, ctx.s);
      infos.motifs[e] = m;
      if(ctx.s) regles.push(".rbw-imp." + id + " .liaison." + e + ">.trait{stroke-width:" + nombreSvg(m.largeur / ctx.s) +
        ";stroke-dasharray:" + m.motif.split(" ").map(v => nombreSvg(Number(v) / ctx.s)).join(" ") + ";stroke-linecap:butt}");
    }
    styleEchelle.textContent = regles.join("\n");
    if(cote) dessinerLegende(svg, items, MARGE, yBas, lDispo, CART_H, ctx);
    else dessinerLegende(svg, items, MARGE, yBas - ECART - hLeg, pg.l - 2 * MARGE, hLeg, ctx);
    infos.cartouche = { x: pg.l - MARGE - CART_L, y: yBas, l: CART_L, h: CART_H };
    dessinerCartouche(svg, p, infos.cartouche.x, yBas, infos, ctx);
    return { svg, infos };
  }
  const nombreSvg = (v) => String(Math.round(v * 10000) / 10000);

  // Page imprimable en texte SVG autonome (styles inclus).
  function svgImprimable(projet, base, opts){
    return new XMLSerializer().serializeToString(construire(projet, base, opts).svg);
  }

  // ---- impression par le navigateur ----------------------------------------------------------------
  // Tracés complets d'un projet, gardés tant que le projet est le même objet (un projet modifié est un nouvel objet) :
  // « beforeprint », synchrone, ne recalcule pas ce que la fenêtre ou une impression précédente a déjà tracé.
  // Les tracés définitifs de l'éditeur (I.routesEditeur(projet) -> {id: points} | null, fourni par l'éditeur) servent
  // tels quels quand ils existent pour ce même projet : rien n'est retracé.
  const cacheRoutes = new WeakMap();
  function routesDisponibles(projet){
    if(!projet || typeof projet !== "object") return null;
    let r = cacheRoutes.get(projet);
    if(!r && typeof I.routesEditeur === "function"){
      try{ r = I.routesEditeur(projet) || null; }catch(e){ r = null; }
      if(r) cacheRoutes.set(projet, r);
    }
    return r || null;
  }
  function routesDe(projet){
    if(!projet || typeof projet !== "object") return RBW.trace.liaisons(projet);
    let r = routesDisponibles(projet);
    if(!r){ r = RBW.trace.liaisons(projet); cacheRoutes.set(projet, r); }
    return r;
  }
  // monter() place la page dans un conteneur dédié (seul imprimé, voir style.css) et règle @page ; demonter() l'enlève.
  let monte = null;
  function monter(projet, base, opts){
    const o = opts || {};   // opts.routes d'abord : routesDe n'est appelé (et ne trace) que sans tracés fournis
    return monterPages([construire(projet, base, Object.assign({}, o, { routes: o.routes || routesDe(projet) }))], RBW.fichiers.nomFichier(projet, ""));
  }
  // Monte une ou plusieurs pages déjà construites, toutes au même format ; nom : titre proposé pour le PDF.
  function monterPages(pages, nom){
    demonter();
    const i = pages[0].infos, conteneur = document.createElement("div");
    conteneur.className = "rbw-impression"; conteneur.id = "rbwImpression";
    // un rien plus court que la page : un arrondi ne crée pas de deuxième page blanche
    conteneur.style.width = i.l + "mm";
    if(pages.length === 1){ conteneur.style.height = (i.h - 0.5) + "mm"; conteneur.append(pages[0].svg); }
    else for(const q of pages){
      const f = document.createElement("div");
      f.className = "rbw-page"; f.style.height = (i.h - 0.5) + "mm";
      f.append(q.svg); conteneur.append(f);
    }
    const st = document.createElement("style");
    st.id = "rbwPage";
    st.textContent = "@page{size:" + i.l + "mm " + i.h + "mm;margin:0}";
    document.head.append(st); document.body.append(conteneur);
    document.body.classList.add("rbw-imprime");
    monte = { conteneur, st, titre: document.title };
    document.title = nom;
    return i;
  }
  function demonter(){
    if(!monte) return;
    monte.conteneur.remove(); monte.st.remove();
    document.body.classList.remove("rbw-imprime");
    document.title = monte.titre;
    monte = null;
  }
  // Impression depuis la fenêtre RBWire : page montée avec les réglages choisis, démontée par « afterprint ».
  function imprimer(projet, base, opts){
    const i = monter(projet, base, opts);
    lancer();
    return i;
  }
  // Document HTML qui coule sur plusieurs feuilles (rapport.js). page : {l, h} en mm.
  function monterDocument(contenu, page, nom){
    demonter();
    const conteneur = document.createElement("div"), st = document.createElement("style");
    conteneur.className = "rbw-impression document"; conteneur.id = "rbwImpression"; conteneur.append(contenu);
    st.id = "rbwPage";
    st.textContent = "@page{size:" + page.l + "mm " + page.h + "mm;margin:12mm 12mm 14mm;@bottom-right{content:counter(page) \" / \" counter(pages);font:8pt sans-serif;color:#666}}";
    document.head.append(st); document.body.append(conteneur);
    document.body.classList.add("rbw-imprime");
    monte = { conteneur, st, titre: document.title };
    document.title = nom;
  }
  function imprimerPages(pages, nom){ monterPages(pages, nom); lancer(); }
  function lancer(){
    monte.frais = true;   // le « beforeprint » qui suit garde cette page
    try{ window.print(); }catch(e){ demonter(); throw e; }
  }
  // Impression lancée autrement (menu du navigateur, Ctrl+P d'une fenêtre ouverte…) : « beforeprint » monte la page du
  // projet en cours avec les réglages enregistrés (cartouche.impression), jamais l'écran de l'éditeur.
  // Source : RBW.impression.source = () => ({projet, base, statut?}) (fournie par l'éditeur) ; sans source, rien n'est
  // monté. Une page restée d'une impression précédente (« afterprint » jamais reçu) est remontée, jamais réimprimée.
  // Si la page ne peut pas être préparée : message (statut) et impression du navigateur telle quelle.
  function avantImpression(){
    if(monte && monte.frais){ monte.frais = false; return; }
    if(typeof I.source !== "function"){ return; }
    let s = null;
    try{ s = I.source(); }catch(e){ s = null; }
    if(!s || !s.projet) return;
    if(s.rapport){ try{ RBW.rapport.monter(s.projet, s.base); }catch(e){ demonter(); } return; }
    if(s.baies && RBW.impressionBaies && (s.projet.baies || []).length){   // onglet Rack affiché : le plan des baies
      try{ monterPages(RBW.impressionBaies.pages(s.projet, s.base), RBW.impressionBaies.nom(s.projet, "")); }catch(e){ demonter(); }
      return;
    }
    if(!routesDisponibles(s.projet)){ try{ if(typeof s.statut === "function") s.statut(TXT().calcul); }catch(e){ /* rien */ } }
    try{ monter(s.projet, s.base, {}); }
    catch(e){
      demonter();
      try{ if(typeof s.statut === "function") s.statut(TXT().erreurMontage((e && e.message) || String(e)), "err"); }catch(e2){ /* rien */ }
    }
  }
  if(typeof window.addEventListener === "function"){
    window.addEventListener("beforeprint", avantImpression);
    window.addEventListener("afterprint", demonter);
  }

  // ---- exports -------------------------------------------------------------------------------------
  async function exporterSvg(projet, base, opts){
    const texte = '<?xml version="1.0" encoding="UTF-8"?>\n' + svgImprimable(projet, base, opts);
    return RBW.fichiers.enregistrer(RBW.fichiers.nomFichier(projet, ".svg"), texte, { mime: "image/svg+xml", ext: ".svg", description: TXT().typeSvg });
  }
  // Facteur du PNG : × 2 (96 dpi × 2), réduit si la page dépasse PNG_MAX_PIXELS ou PNG_MAX_COTE.
  function facteurPng(l, h){
    const L = l * PX_MM, H = h * PX_MM;
    const k = Math.min(PNG_FACTEUR, Math.sqrt(PNG_MAX_PIXELS / (L * H)), PNG_MAX_COTE / L, PNG_MAX_COTE / H);
    return { k, largeur: Math.floor(L * k), hauteur: Math.floor(H * k), reduit: k < PNG_FACTEUR - 1e-9 };
  }
  // Image PNG de la page (Blob) : {blob, k, largeur, hauteur, reduit}. Lève une Error si le navigateur ne peut pas.
  const pngBlob = async (projet, base, opts) => pngDePage(construire(projet, base, opts));
  async function pngDePage(r){
    const f = facteurPng(r.infos.l, r.infos.h);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(r.svg)], { type: "image/svg+xml" }));
    try{
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error(TXT().pngErreur)); i.src = url; });
      const c = document.createElement("canvas");
      c.width = f.largeur; c.height = f.hauteur;
      const x = c.getContext("2d");
      if(!x) throw new Error(TXT().pngErreur);
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => { try{ c.toBlob(ok, "image/png"); }catch(e){ ok(null); } });
      if(!blob) throw new Error(TXT().pngErreur);
      return Object.assign({ blob }, f);
    }finally{ URL.revokeObjectURL(url); }
  }
  async function exporterPng(projet, base, opts){
    const p = await pngBlob(projet, base, opts);
    const res = await RBW.fichiers.enregistrer(RBW.fichiers.nomFichier(projet, ".png"), p.blob, { mime: "image/png", ext: ".png", description: TXT().typePng });
    return { resultat: res, k: p.k, reduit: p.reduit, largeur: p.largeur, hauteur: p.hauteur };
  }

  // ---- fenêtre « Imprimer / PDF » ------------------------------------------------------------------
  // ctx : {projet(), base, appliquer(projet), statut(texte, classe)}. Le format, l'orientation et « Version client »
  // choisis sont gardés dans cartouche.impression (une modification annulable) dès qu'on imprime ou exporte, s'ils ont
  // changé ; un format inconnu du projet n'est remplacé que si l'utilisateur change le format ou l'orientation.
  let preparation = false;   // calcul des tracés avant la fenêtre : un deuxième Ctrl+P pendant ce temps est ignoré
  async function fenetre(ctx){
    if(preparation) return null;
    const PN = RBW.panneaux, h = PN.h, T = TXT(), projet = ctx.projet(), base = ctx.base;
    // une fois pour la fenêtre : le format ne change pas les tracés. Tracés de l'éditeur si finis ; sinon calcul
    // complet annoncé d'abord (message affiché avant le calcul, qui peut prendre quelques secondes).
    let routes = routesDisponibles(projet);
    if(!routes){
      ctx.statut(T.calcul, "");
      preparation = true;
      try{ await new Promise(ok => setTimeout(ok, 30)); routes = routesDe(projet); }finally{ preparation = false; }
      ctx.statut("", "");
    }
    const depart = normaliser(projet.cartouche && projet.cartouche.impression);
    const choix = { format: depart.format, orientation: depart.orientation, client: depart.client };
    const selFormat = h("select", { id: "impFormat", onchange: (e) => { choix.format = e.target.value; apercu(); } },
      Object.keys(formats).map(f => h("option", { value: f }, f)));
    selFormat.value = choix.format;
    const selOrientation = h("select", { id: "impOrientation", onchange: (e) => { choix.orientation = e.target.value; apercu(); } },
      ["paysage", "portrait"].map(o => h("option", { value: o }, T.orientations[o])));
    selOrientation.value = choix.orientation;
    const caseClient = h("input", { type: "checkbox", id: "impClient", checked: choix.client, onchange: (e) => { choix.client = e.target.checked; apercu(); } });
    const infos = h("div", { class: "imp-infos", id: "impInfos" });
    const cadre = h("div", { class: "imp-apercu", id: "impApercu", "aria-label": T.apercu });
    function apercu(){
      const r = construire(projet, base, { format: choix.format, orientation: choix.orientation, client: choix.client, routes });
      r.svg.removeAttribute("width"); r.svg.removeAttribute("height");
      cadre.textContent = ""; cadre.append(r.svg);
      infos.textContent = "";
      if(depart.formatInconnu) infos.append(h("p", { class: "imp-alerte", id: "impFormatInconnu" }, T.formatInconnu(depart.formatInconnu, choix.format)));
      if(r.infos.vide) infos.append(h("p", null, T.vide));
      else{
        infos.append(h("p", null, T.echelle(r.infos.pourcent, nombre(r.infos.pt, 1))));
        if(r.infos.pt < PT_PETIT) infos.append(h("p", { class: "imp-alerte" }, T.petit));
      }
      const f = facteurPng(r.infos.l, r.infos.h);
      if(f.reduit) infos.append(h("p", { class: "aide" }, T.pngReduit(nombre(f.k, 2))));
    }
    const corps = h("div", { id: "impressionCorps" },
      h("div", { class: "imp-reglages" }, champ(h, T.format, selFormat), champ(h, T.orientation, selOrientation)),
      h("label", { class: "imp-client", title: T.clientAide }, caseClient, " ", T.client),
      cadre, infos, h("p", { class: "aide" }, T.aide));
    apercu();
    const action = await PN.modale(T.titre, corps, [
      { texte: RBW.TXT.ui.fermer, valeur: null, annuler: true },
      { texte: T.exporterSvg, valeur: "svg" }, { texte: T.exporterPng, valeur: "png" },
      { texte: T.imprimer, valeur: "imprimer", primaire: true }]);
    if(!action) return null;
    let p = ctx.projet();
    const mise = choix.format !== depart.format || choix.orientation !== depart.orientation;
    if(mise || choix.client !== depart.client){
      p = JSON.parse(JSON.stringify(p));
      const avant = p.cartouche && p.cartouche.impression && typeof p.cartouche.impression === "object" ? p.cartouche.impression : {};
      const imp = mise ? { format: choix.format, orientation: choix.orientation } : Object.assign({}, avant);
      if(avant.baies) imp.baies = avant.baies;   // réglages du plan des baies, gardés
      imp.client = choix.client;
      p.cartouche = Object.assign({}, p.cartouche || {}, { impression: imp });
      ctx.appliquer(p);
      p = ctx.projet();
    }
    const opts = { format: choix.format, orientation: choix.orientation, client: choix.client, routes };
    const F = RBW.TXT.ui.fichiers;
    try{
      if(action === "imprimer"){ imprimer(p, base, opts); return action; }
      if(action === "svg"){
        const r = await exporterSvg(p, base, opts);
        if(r) ctx.statut(r.telecharge ? F.telecharge(r.nom) : F.enregistre(r.nom), "ok");
      }else if(action === "png"){
        const r = await exporterPng(p, base, opts);
        if(r.resultat) ctx.statut((r.resultat.telecharge ? F.telecharge(r.resultat.nom) : F.enregistre(r.resultat.nom)) + (r.reduit ? " " + T.pngReduit(nombre(r.k, 2)) : ""), "ok");
      }
    }catch(e){ ctx.statut(T.erreur((e && e.message) || String(e)), "err"); }
    return action;
  }
  function champ(h, libelle, controle){ return h("div", { class: "champ" }, h("label", null, libelle, controle)); }

  const I = RBW.impression = { formats, normaliser, page, construire, svgImprimable, motifEtat, longueurEchantillon, monter, demonter, imprimer, exporterSvg, exporterPng, pngBlob,
    facteurPng, fenetre, routesDe, routesDisponibles, source: null, routesEditeur: null,
    // pour impression-baies.js : mêmes pages, même cartouche
    outils: { STYLE, POLICE, MARGE, CART_L, CART_H, ECART, PT_MM, el, texte, tronquer, nombre, nombreSvg, dessinerCartouche, monterDocument, lancer, monterPages, imprimerPages, pngDePage, champ } };
})(window.RBW);

"use strict";
// Rendu SVG d'un projet RBWire. dessiner() reconstruit tout ; les autres fonctions mettent à jour une partie
// (vue, sélection, aperçu d'un déplacement) sans toucher au reste. Un <g data-id> par appareil, zone, texte, liaison.
// Aucune donnée utilisateur n'est injectée en HTML : uniquement textContent / setAttribute.
window.RBW = window.RBW || {};
(function(RBW){
  const NS = "http://www.w3.org/2000/svg";
  // BUDGET_GLISSER : ms de tracé A* par image (déplacement, tranches de fond) ; BUDGET_RENDU : ms de tracé A* dans un rendu complet.
  const BANDEAU_ZONE = 24, POIGNEE = 12, BUDGET_GLISSER = 12, BUDGET_RENDU = 40;

  // Une couleur par famille de signal CB (lisible sur fond clair et sombre) ; famille inconnue / signal nul : gris.
  const COULEURS = {
    sdi: "#e0457b", hdmi: "#8e5cf0", dp: "#6c7cf5", vga: "#a08bd0", "fibre-video": "#00a6b8",
    "audio-analog": "#2f9e44", aes: "#5cb85c", madi: "#87b23a", dante: "#d9822b", avb: "#c9a227",
    ethernet: "#2b8fd9", usb: "#5d7a99", serie: "#8a6d5a", dmx: "#c2410c",
    "intercom-2w": "#b04fb0", "intercom-4w": "#cf6fcf", "alim-230": "#d23c3c", "alim-dc": "#e06b5a",
    timecode: "#7a8f2e", genlock: "#9a7b30"
  };
  const GRIS = "#8a8798";

  const etats = new WeakMap();   // svg -> état interne du rendu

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
  // Coupe un texte trop long pour la largeur donnée (estimation : 0,58 × taille de police par caractère).
  function tronquer(s, largeur, police){
    s = String(s == null ? "" : s);
    const n = Math.max(1, Math.floor(largeur / (police * 0.58)));
    return s.length > n ? s.slice(0, Math.max(1, n - 1)) + "…" : s;
  }
  const chemin = (pts) => pts.length ? "M" + pts.map(p => p.x + " " + p.y).join("L") : "";

  function famillesDe(base){
    const m = new Map();
    for(const s of (base && base.signaux) || []) m.set(s.id, s.famille);
    return m;
  }
  function couleurSignal(familles, id){ return (id && COULEURS[familles.get(id)]) || GRIS; }

  // Raisons du badge « à vérifier » d'un appareil : [] si rien à signaler.
  function aVerifier(a){
    const r = [];
    if(!a.ref) r.push({ code: "ref" });
    const nv = (a.ports || []).filter(q => q && q.nonVerifiable).length;
    const pr = (a.ports || []).filter(q => q && q.precision).length;
    if(nv) r.push({ code: "nonVerifiable", n: nv });
    if(pr) r.push({ code: "precision", n: pr });
    return r;
  }

  // ---- préparation du SVG ------------------------------------------------------------------------
  function preparer(svg){
    let E = etats.get(svg);
    if(E) return E;
    svg.textContent = "";
    const defs = el("defs", null, svg);
    const pf = el("pattern", { id: "rbw-grille-fine", patternUnits: "userSpaceOnUse", width: 16, height: 16 }, defs);
    const cf = el("path", { class: "grille-fine", fill: "none" }, pf);
    const pg = el("pattern", { id: "rbw-grille-forte", patternUnits: "userSpaceOnUse", width: 80, height: 80 }, defs);
    const cg = el("path", { class: "grille-forte", fill: "none" }, pg);
    const fondFin = el("rect", { x: 0, y: 0, width: "100%", height: "100%", fill: "url(#rbw-grille-fine)", "data-role": "fond" }, svg);
    const fondFort = el("rect", { x: 0, y: 0, width: "100%", height: "100%", fill: "url(#rbw-grille-forte)", "data-role": "fond" }, svg);
    const monde = el("g", { class: "monde" }, svg);
    const couches = {};
    for(const c of ["zones", "liaisons", "appareils", "textes", "outils", "poignees"]) couches[c] = el("g", { class: "c-" + c }, monde);
    E = { monde, couches, grille: { pf, cf, pg, cg, fondFin }, vue: { x: 0, y: 0, z: 1 }, groupes: new Map(), positions: new Map(),
      blocs: new Map(), routes: new Map(), signature: "", projet: null, base: null, familles: new Map(), selection: new Set(), controles: new Map() };
    E.fondFort = fondFort;
    etats.set(svg, E);
    return E;
  }

  // ---- vue (défilement / zoom) -------------------------------------------------------------------
  // vue = { x, y, z } : point du monde affiché au coin haut gauche = (-x / z, -y / z) ; écran = monde × z + (x, y).
  function vue(svg, v){
    const E = preparer(svg);
    E.vue = { x: v.x, y: v.y, z: v.z };
    E.monde.setAttribute("transform", "translate(" + v.x + " " + v.y + ") scale(" + v.z + ")");
    const g = E.grille;
    const f = 16 * v.z, F = 80 * v.z;
    g.pf.setAttribute("width", f); g.pf.setAttribute("height", f); g.pf.setAttribute("x", v.x); g.pf.setAttribute("y", v.y);
    g.cf.setAttribute("d", "M" + f + " 0L0 0 0 " + f);
    g.pg.setAttribute("width", F); g.pg.setAttribute("height", F); g.pg.setAttribute("x", v.x); g.pg.setAttribute("y", v.y);
    g.cg.setAttribute("d", "M" + F + " 0L0 0 0 " + F);
    g.fondFin.style.display = f < 7 ? "none" : "";
    E.fondFort.style.display = F < 7 ? "none" : "";
  }
  function versMonde(svg, clientX, clientY){
    const E = preparer(svg), r = svg.getBoundingClientRect();
    return { x: (clientX - r.left - E.vue.x) / E.vue.z, y: (clientY - r.top - E.vue.y) / E.vue.z };
  }

  // ---- éléments ----------------------------------------------------------------------------------
  function dessinerZone(E, z, parent, avant){
    const g = el("g", { class: "zone", "data-id": z.id, "data-type": "zone", transform: "translate(" + z.x + " " + z.y + ")" });
    parent.insertBefore(g, avant || null);
    remplirZone(g, z);
    return g;
  }
  function remplirZone(g, z){
    g.textContent = "";
    const l = Math.max(z.l, 1), h = Math.max(z.h, 1);
    el("rect", { class: "cadre", x: 0, y: 0, width: l, height: h, rx: 6 }, g);
    el("rect", { class: "bandeau", x: 0, y: 0, width: l, height: Math.min(BANDEAU_ZONE, h), rx: 6, "data-role": "bandeau" }, g);
    texte(g, 8, 17, tronquer(z.nom, l - 16, 13), "titre-zone");
    el("rect", { class: "poignee", x: l - POIGNEE, y: h - POIGNEE, width: POIGNEE, height: POIGNEE, "data-role": "poignee" }, g);
    const t = el("title", null, g); t.textContent = z.nom || "";
  }

  function dessinerAppareil(E, a, b, parent){
    const L = RBW.geo.LARGEUR_BLOC, G = RBW.geo;
    const g = el("g", { class: "appareil", "data-id": a.id, "data-type": "appareil", transform: "translate(" + b.x + " " + b.y + ")" }, parent);
    el("rect", { class: "corps", x: 0, y: 0, width: L, height: b.h, rx: 4 }, g);
    el("rect", { class: "entete", x: 1, y: 1, width: L - 2, height: G.ENTETE - 4, rx: 3 }, g);
    const raisons = E.sansControle ? [] : aVerifier(a);   // version client : pas de badge « à vérifier »
    const largeurNom = raisons.length ? L - 70 : L - 16;
    texte(g, 8, 16, tronquer(a.nom || "", largeurNom, 12), "nom-app");
    texte(g, 8, 31, tronquer(((a.marque || "") + " " + (a.modele || "")).trim(), L - 16, 10), "modele-app");
    const titre = el("title", null, g);
    titre.textContent = [a.nom, ((a.marque || "") + " " + (a.modele || "")).trim()].filter(Boolean).join("\n");
    if(raisons.length){
      const bg = el("g", { class: "badge", transform: "translate(" + (L - 58) + " 5)" }, g);
      el("rect", { x: 0, y: 0, width: 53, height: 13, rx: 6.5 }, bg);
      texte(bg, 26.5, 9.5, RBW.TXT.ui.aVerifier, null, { "text-anchor": "middle" });
      const R = RBW.TXT.ui.aVerifierRaisons;
      const tb = el("title", null, bg);
      tb.textContent = raisons.map(r => r.code === "ref" ? R.ref : R[r.code](r.n)).join("\n");
    }
    // Lignes : y recalculé comme dans RBW.geo.bloc (intertitres de section, puis une ligne par port).
    const portsParId = new Map((a.ports || []).map(q => [q.id, q]));
    const dy = { g: 0, d: 0 };
    const yPort = new Map();
    for(const ln of b.lignes){
      if(ln.type === "bas"){
        const q = portsParId.get(ln.id) || {}, ip = q.reseau && q.reseau.ip ? String(q.reseau.ip) : "";
        const classe = "port-txt" + (q.masque ? " masque" : "");
        const t = ln.vertical ? texte(g, 0, 0, tronquer(ln.texte, 58, 10), classe, { transform: "translate(" + (ln.x + 3.5) + " " + (b.h - 7) + ") rotate(-90)" })
          : texte(g, ln.x, b.h - 8 - (ip ? G.LIGNE - 3 : 0), tronquer(ln.texte, ln.ecart - 6, 10), classe, { "text-anchor": "middle" });
        el("title", null, t).textContent = ln.texte + (ip ? "\n" + ip : "");
        if(ip && !ln.vertical) texte(g, ln.x, b.h - 8, tronquer(ip, ln.ecart - 6, 10), "ip-txt", { "text-anchor": "middle" });
        continue;
      }
      const y0 = G.ENTETE + dy[ln.cote];
      if(ln.type === "section"){
        texte(g, ln.cote === "g" ? 8 : L - 8, y0 + 12, tronquer(ln.texte, L / 2 - 12, 9), "section-txt", ln.cote === "d" ? { "text-anchor": "end" } : null);
        dy[ln.cote] += G.INTERTITRE;
        continue;
      }
      const q = portsParId.get(ln.id) || {};
      const ip = q.reseau && q.reseau.ip ? String(q.reseau.ip) : "";
      const ancre = ln.cote === "d" ? { "text-anchor": "end" } : null, x = ln.cote === "g" ? 9 : L - 9;
      const t = texte(g, x, y0 + 11.5, tronquer(ln.texte, L / 2 - 14, 10), "port-txt" + (q.masque ? " masque" : ""), ancre);
      const tt = el("title", null, t); tt.textContent = ln.texte + (ip ? "\n" + ip : "");
      // IP sur sa propre ligne, à la taille du texte des ports (décision P7 : lisible à l'impression)
      if(ip) texte(g, x, y0 + G.LIGNE + 11.5, tronquer(ip, L / 2 - 14, 10), "ip-txt", ancre);
      yPort.set(ln.id, y0 + G.LIGNE / 2);
      dy[ln.cote] += ln.h || G.LIGNE;
    }
    for(const pt of b.ports){
      const q = portsParId.get(pt.id) || {};
      const c = couleurSignal(E.familles, (q.signaux || [])[0]);
      el("circle", { class: "point", cx: pt.x - b.x, cy: pt.y - b.y, r: 3.5, fill: q.nonVerifiable && !E.sansControle ? "none" : c, stroke: q.nonVerifiable && !E.sansControle ? c : null,
        "data-port": pt.id, "data-face": pt.face || null }, g);
    }
    return g;
  }

  function dessinerTexte(E, t, parent){
    const g = el("g", { class: "texte-libre", "data-id": t.id, "data-type": "texte", transform: "translate(" + t.x + " " + t.y + ")" }, parent);
    const lignes = String(t.texte || "").split("\n");
    const larg = Math.max(24, Math.max(...lignes.map(s => s.length)) * 8.2 + 8), haut = lignes.length * 18 + 6;
    el("rect", { class: "cadre-sel", x: -4, y: -2, width: larg, height: haut, fill: "transparent" }, g);
    const tx = el("text", { x: 0, y: 14 }, g);
    lignes.forEach((s, i) => { const sp = el("tspan", { x: 0, dy: i ? 18 : 0 }, tx); sp.textContent = s || " "; });
    return g;
  }

  // Liaison : zone de clic, trait (couleur de la famille du signal ; l'état du contrôle change le style), et au milieu
  // du tracé le numéro de câble, plus une pastille « ? » pour une liaison au débit à préciser. Survol : message du contrôle.
  function dessinerLiaison(E, l, pts, parent){
    // version client (E.sansControle) : ni état, ni pastille « ? », ni message du contrôle ; trait plein de la famille
    const r = E.sansControle ? null : RBW.controle.liaison(E.base, E.projet, l);
    if(r) E.controles.set(l.id, r);
    const g = el("g", { class: r ? "liaison " + r.etat : "liaison", "data-id": l.id, "data-type": "liaison" }, parent);
    const d = chemin(pts);
    el("path", { class: "zone-clic", d }, g);
    el("path", { class: "trait", d, stroke: couleurSignal(E.familles, l.signal) }, g);
    const m = el("g", { class: "milieu" }, g);
    const num = l.cable ? String(l.cable) : "";
    if(num) texte(m, 0, -4, num, "num-cable", { "text-anchor": "middle" });
    if(r && r.etat === "a-preciser"){
      const q = el("g", { class: "pastille-q", transform: "translate(" + (num ? num.length * 3.2 + 9 : 0) + " -7)" }, m);
      el("circle", { cx: 0, cy: 0, r: 6 }, q);
      texte(q, 0, 3.5, "?", null, { "text-anchor": "middle" });
    }
    placerMilieu(m, pts);
    if(r){ const t = el("title", null, g); t.textContent = (l.cable ? RBW.TXT.deuxPoints(l.cable) : "") + RBW.controle.message(r, r.raisons.length ? RBW.controle.contexte(E.base, E.projet, l) : null); }
    return g;
  }
  function placerMilieu(m, pts){
    const c = RBW.liaisons.milieu(pts);
    if(!c){ m.setAttribute("display", "none"); return; }
    m.removeAttribute("display");
    m.setAttribute("transform", "translate(" + Math.round(c.x) + " " + Math.round(c.y) + ")");
  }
  // Met à jour le tracé d'un groupe de liaison déjà dessiné (chemins et milieu).
  function majTrace(g, pts){
    const d = chemin(pts);
    for(const p of g.querySelectorAll("path")) p.setAttribute("d", d);
    const m = g.querySelector(".milieu");
    if(m) placerMilieu(m, pts);
  }

  // ---- tracé des liaisons (avec cache) -----------------------------------------------------------
  const sigBloc = (b) => b.id + ":" + b.x + "," + b.y + "," + b.h + "[" + b.ports.map(q => q.id + (q.face || "") + "@" + q.x + "," + q.y).join(" ") + "]";
  const sigLien = (l) => JSON.stringify([l.de, l.vers, l.points || []]);
  // (sigBloc inclut les ancrages des ports : masquer un port ou changer de côté compte comme un changement de bloc.)

  // Tracé incrémental : une liaison garde son tracé si elle n'a pas changé, si aucune de ses extrémités n'a bougé et
  // si aucun bloc modifié (ancienne ou nouvelle place, élargie) ne touche la boîte de son tracé ; sinon elle est
  // retracée par A* avec l'index de tous les blocs. Un tracé gardé ne traverse donc jamais un bloc.
  const MARGE_TOUCHE = 48;
  function boiteDe(pts){
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for(const p of pts){ x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    return { x0, y0, x1, y1 };
  }
  const touche = (r, b) => b.x0 <= r.x + r.l + MARGE_TOUCHE && b.x1 >= r.x - MARGE_TOUCHE && b.y0 <= r.y + r.h + MARGE_TOUCHE && b.y1 >= r.y - MARGE_TOUCHE;
  function tracerTout(E, projet, complet){
    const blocs = (projet.appareils || []).map(a => RBW.geo.bloc(a, projet.liaisons));
    const anciens = complet ? new Map() : E.blocs;
    E.blocs = new Map(blocs.map(b => [b.id, b]));
    const sigs = new Map(blocs.map(b => [b.id, sigBloc(b)]));
    const changes = new Set(), rects = [];
    for(const b of blocs) if((E.sigs && E.sigs.get(b.id)) !== sigs.get(b.id)){ changes.add(b.id); rects.push(b); const v = anciens.get(b.id); if(v) rects.push(v); }
    if(E.sigs) for(const [id] of E.sigs) if(!sigs.has(id)){ changes.add(id); const v = anciens.get(id); if(v) rects.push(v); }
    E.sigs = sigs;
    if(complet) E.routes = new Map();
    E.index = RBW.trace.indexer(blocs);
    E.generation = (E.generation || 0) + 1;
    E.attente = [];
    const routes = new Map(), t0 = performance.now();
    for(const l of projet.liaisons || []){
      const s = sigLien(l), c = E.routes.get(l.id);
      if(c && !c.provisoire && c.s === s && !changes.has(l.de.appareil) && !changes.has(l.vers.appareil) && !rects.some(r => touche(r, c.boite))){ routes.set(l.id, c); continue; }
      if(performance.now() - t0 < BUDGET_RENDU){
        const pts = RBW.trace.liaison(projet, l, { index: E.index });
        routes.set(l.id, { s, pts, boite: boiteDe(pts) });
      }else{
        // budget épuisé : tracé direct provisoire, le vrai tracé suit par tranches (poursuivre)
        routes.set(l.id, { s, pts: direct(E.index, l), provisoire: true });
        E.attente.push(l);
      }
    }
    E.routes = routes;
  }
  // Termine les tracés provisoires par tranches de BUDGET_GLISSER ms, sans bloquer l'interface.
  function poursuivre(E){
    const gen = E.generation;
    const tranche = () => {
      if(gen !== E.generation || !E.attente.length) return;
      const t0 = performance.now();
      while(E.attente.length && performance.now() - t0 < BUDGET_GLISSER){
        const l = E.attente.shift(), pts = RBW.trace.liaison(null, l, { index: E.index });
        E.routes.set(l.id, { s: sigLien(l), pts, boite: boiteDe(pts) });
        const g = E.groupes.get(l.id);
        if(g) majTrace(g, pts);
      }
      if(E.attente.length) setTimeout(tranche, 0);
    };
    if(E.attente.length) setTimeout(tranche, 0);
  }

  // ---- rendu complet -----------------------------------------------------------------------------
  // etat : { vue:{x,y,z}, selection:Set|Array, complet: true pour retracer toutes les liaisons (projet chargé) }
  function dessiner(svg, projet, base, etat){
    const E = preparer(svg);
    const t0 = performance.now();
    E.projet = projet; E.base = base;
    E.familles = famillesDe(base);
    for(const c of ["zones", "liaisons", "appareils", "textes"]) E.couches[c].textContent = "";
    E.groupes = new Map(); E.positions = new Map(); E.controles = new Map();
    tracerTout(E, projet, !!(etat && etat.complet));
    const zones = (projet.zones || []).slice().sort((u, v) => v.l * v.h - u.l * u.h);
    for(const z of zones){ E.groupes.set(z.id, dessinerZone(E, z, E.couches.zones)); E.positions.set(z.id, { x: z.x, y: z.y }); }
    for(const l of projet.liaisons || []) E.groupes.set(l.id, dessinerLiaison(E, l, E.routes.get(l.id).pts, E.couches.liaisons));
    for(const a of projet.appareils || []){
      const b = E.blocs.get(a.id);
      E.groupes.set(a.id, dessinerAppareil(E, a, b, E.couches.appareils)); E.positions.set(a.id, { x: b.x, y: b.y });
    }
    for(const t of projet.textes || []){ E.groupes.set(t.id, dessinerTexte(E, t, E.couches.textes)); E.positions.set(t.id, { x: t.x, y: t.y }); }
    if(etat && etat.vue) vue(svg, etat.vue);
    selection(svg, etat && etat.selection);
    E.duree = performance.now() - t0;
    poursuivre(E);
    return E.duree;
  }

  function selection(svg, sel){
    const E = preparer(svg);
    const n = new Set(sel || []);
    for(const id of E.selection) if(!n.has(id)){ const g = E.groupes.get(id); if(g) g.classList.remove("sel"); }
    for(const id of n){ const g = E.groupes.get(id); if(g) g.classList.add("sel"); }
    E.selection = n;
  }

  // ---- aperçu d'un déplacement (rendu partiel) ---------------------------------------------------
  // mobiles : ids qui bougent (RBW.projet.mobiles) ; seules les liaisons dont une seule extrémité bouge sont retracées
  // (A* tant que le budget de l'image le permet, puis tracé direct à angles droits) ; les autres sont translatées.
  function glisser(svg, mobiles, dx, dy){
    const E = preparer(svg), m = mobiles instanceof Set ? mobiles : new Set(mobiles);
    if(E.attente && E.attente.length){ E.generation++; E.attente = []; }   // tracés de fond suspendus : repris au dépôt
    for(const id of m){
      const g = E.groupes.get(id), p = E.positions.get(id);
      if(g && p) g.setAttribute("transform", "translate(" + (p.x + dx) + " " + (p.y + dy) + ")");
    }
    const touchees = [];
    for(const l of E.projet.liaisons || []){
      const a = m.has(l.de.appareil), b = m.has(l.vers.appareil), g = E.groupes.get(l.id);
      if(!g) continue;
      if(a && b) g.setAttribute("transform", "translate(" + dx + " " + dy + ")");
      else if(a || b) touchees.push(l);
      else if(g.hasAttribute("transform")) g.removeAttribute("transform");
    }
    if(!touchees.length) return;
    const blocs = [];
    for(const b of E.blocs.values()){
      if(!m.has(b.id)){ blocs.push(b); continue; }
      blocs.push(Object.assign({}, b, { x: b.x + dx, y: b.y + dy, ports: b.ports.map(q => Object.assign({}, q, { x: q.x + dx, y: q.y + dy })) }));
    }
    const index = RBW.trace.indexer(blocs), t0 = performance.now();
    for(const l of touchees){
      let pts;
      if(performance.now() - t0 < BUDGET_GLISSER) pts = RBW.trace.liaison(null, l, { index, expansionsMax: RBW.trace.EXPANSIONS_GLISSER });
      else pts = direct(index, l);
      majTrace(E.groupes.get(l.id), pts);
    }
  }
  // Tracé direct à angles droits (sans recherche) entre les ancrages de l'index.
  function direct(index, l){
    const anc = (e) => {
      const b = index.parId[e.appareil]; if(!b) return null;
      const c = b.ports.filter(q => q.id === e.port); if(!c.length) return null;
      return (e.face && c.find(q => q.face === e.face)) || c[0];
    };
    const a = anc(l.de), b = anc(l.vers);
    if(!a || !b) return [];
    const s = RBW.geo.sortie(a, 16), t = RBW.geo.sortie(b, 16), mx = Math.round((s.x + t.x) / 32) * 16;
    return [{ x: a.x, y: a.y }, s, { x: mx, y: s.y }, { x: mx, y: t.y }, t, { x: b.x, y: b.y }];
  }

  // Aperçu d'une zone redimensionnée (ou renommée) sans rendu complet.
  function apercuZone(svg, z){
    const E = preparer(svg), g = E.groupes.get(z.id);
    if(g) remplirZone(g, z);
  }

  // Rectangle de sélection ou d'aperçu de zone (coordonnées du monde) ; null l'efface.
  function rectangle(svg, r, classe){
    const E = preparer(svg);
    E.couches.outils.textContent = "";
    if(!r) return;
    const x = Math.min(r.x0, r.x1), y = Math.min(r.y0, r.y1);
    el("rect", { class: classe || "rectangle-sel", x, y, width: Math.abs(r.x1 - r.x0), height: Math.abs(r.y1 - r.y0) }, E.couches.outils);
  }

  // Boîtes des éléments (monde), pour la sélection par rectangle.
  function boites(svg){
    const E = preparer(svg), r = [];
    const p = E.projet || {};
    for(const b of E.blocs.values()) r.push({ id: b.id, x: b.x, y: b.y, l: b.l, h: b.h });
    for(const z of p.zones || []) r.push({ id: z.id, x: z.x, y: z.y, l: z.l, h: z.h });
    for(const t of p.textes || []){
      const lignes = String(t.texte || "").split("\n");
      r.push({ id: t.id, x: t.x, y: t.y, l: Math.max(24, Math.max(...lignes.map(s => s.length)) * 8.2), h: lignes.length * 18 });
    }
    return r;
  }

  // ---- liaisons : création, points de passage --------------------------------------------------------
  // Port visible le plus proche d'un point du monde, à moins de rayon : {appareil, port, face?, x, y, cote} ou null.
  function portProche(svg, m, rayon){
    const E = preparer(svg);
    let meilleur = null, d0 = rayon;
    for(const b of E.blocs.values()){
      if(m.x < b.x - rayon || m.x > b.x + b.l + rayon || m.y < b.y - rayon || m.y > b.y + b.h + rayon) continue;
      for(const q of b.ports){
        const d = Math.hypot(q.x - m.x, q.y - m.y);
        if(d <= d0){ d0 = d; meilleur = { appareil: b.id, port: q.id, face: q.face, x: q.x, y: q.y, cote: q.cote }; }
      }
    }
    if(meilleur && !meilleur.face) delete meilleur.face;
    return meilleur;
  }
  // Aperçu du trait pendant le geste de liaison (de a vers b, points du monde) ; accroche : b est un port ; null efface.
  function apercuLiaison(svg, a, b, accroche){
    const E = preparer(svg);
    E.couches.outils.textContent = "";
    if(!a || !b) return;
    const s = a.cote ? RBW.geo.sortie(a, 16) : a;
    el("path", { class: "apercu-liaison" + (accroche ? " accroche" : ""), d: chemin([{ x: a.x, y: a.y }, { x: s.x, y: s.y }, a.cote === "b" ? { x: b.x, y: s.y } : { x: s.x, y: b.y }, { x: b.x, y: b.y }]) }, E.couches.outils);
    el("circle", { class: "apercu-port", cx: a.x, cy: a.y, r: 6 }, E.couches.outils);
    if(accroche) el("circle", { class: "apercu-port accroche", cx: b.x, cy: b.y, r: 7 }, E.couches.outils);
  }
  // Poignées des points de passage de la liaison l (sélectionnée seule) ; points : liste à afficher (défaut l.points).
  function poignees(svg, l, points){
    const E = preparer(svg), c = E.couches.poignees;
    c.textContent = "";
    const pts = points || (l && l.points) || [];
    if(!l || !pts.length) return;
    const g = el("g", { "data-id": l.id, "data-type": "liaison" }, c);
    pts.forEach((q, i) => el("rect", { class: "poignee-point", x: q.x - 5, y: q.y - 5, width: 10, height: 10, "data-role": "point", "data-index": i }, g));
  }
  // Aperçu d'une liaison dont on déplace un point de passage (retracée seule avec l'index courant).
  function apercuPoints(svg, l, points){
    const E = preparer(svg), g = E.groupes.get(l.id);
    if(!g || !E.index) return;
    majTrace(g, RBW.trace.liaison(null, Object.assign({}, l, { points }), { index: E.index, expansionsMax: RBW.trace.EXPANSIONS_GLISSER }));
    poignees(svg, l, points);
  }
  // Tracé affiché d'une liaison (points du monde) ou null.
  const route = (svg, id) => { const E = etats.get(svg), r = E && E.routes.get(id); return r ? r.pts : null; };
  // Résultats du contrôle calculés au dernier rendu : Map id -> {etat, raisons}.
  const controles = (svg) => { const E = etats.get(svg); return E ? E.controles : new Map(); };

  // Nombre de liaisons dont le tracé définitif est encore en cours (tracé provisoire affiché).
  const enAttente = (svg) => { const E = etats.get(svg); return E && E.attente ? E.attente.length : 0; };
  // Tracés définitifs de l'éditeur pour ce projet (même objet que le dernier rendu, aucun tracé provisoire en cours) :
  // {id de liaison: points}, ou null. Sert à l'impression pour ne pas tout retracer.
  function routesFinies(svg, projet){
    const E = etats.get(svg);
    if(!E || !projet || E.projet !== projet || (E.attente && E.attente.length)) return null;
    const res = {};
    for(const l of projet.liaisons || []){ const r = E.routes.get(l.id); if(!r || r.provisoire) return null; res[l.id] = r.pts; }
    return res;
  }

  // Dessin complet et figé (impression, exports) dans le groupe SVG parent, avec les tracés fournis
  // (routes : id de liaison -> points du monde, ex. RBW.trace.liaisons). N'utilise ni ne modifie l'état de l'éditeur.
  // opts.controle === false (version client) : ni états du contrôle, ni badges « à vérifier », ni pastilles « ? », ni
  // bulles du contrôle. Renvoie {controles: Map id -> résultat du contrôle (vide en version client)}.
  function dessinerStatique(parent, projet, base, routes, opts){
    const E = { projet, base, familles: famillesDe(base), controles: new Map(), sansControle: !!(opts && opts.controle === false) }, c = {};
    for(const n of ["zones", "liaisons", "appareils", "textes"]) c[n] = el("g", { class: "c-" + n }, parent);
    const zones = (projet.zones || []).slice().sort((u, v) => v.l * v.h - u.l * u.h);
    for(const z of zones) dessinerZone(E, z, c.zones);
    for(const l of projet.liaisons || []) dessinerLiaison(E, l, (routes && routes[l.id]) || [], c.liaisons);
    for(const a of projet.appareils || []) dessinerAppareil(E, a, RBW.geo.bloc(a, projet.liaisons), c.appareils);
    for(const t of projet.textes || []) dessinerTexte(E, t, c.textes);
    return { controles: E.controles };
  }

  RBW.rendu = { COULEURS, GRIS, dessiner, dessinerStatique, enAttente, routesFinies, vue, versMonde, selection, glisser, apercuZone, rectangle, boites, aVerifier, couleurSignal,
    portProche, apercuLiaison, poignees, apercuPoints, route, controles,
    etat: (svg) => etats.get(svg) || null };
})(window.RBW);

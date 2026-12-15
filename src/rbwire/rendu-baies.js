"use strict";
// Dessin des baies (SVG, à l'échelle : 1 unité = 1 mm) : vues de face, de côté et arrière. Sert à l'écran (editeur-baies.js)
// et à l'impression (impression-baies.js). Mise en page pure : disposer() ; dessin : dessiner().
// Vue de côté : baie vue de son côté gauche, l'avant à gauche. Vue arrière : baie retournée, gauche et droite inversées.
window.RBW = window.RBW || {};
(function(RBW){
  const NS = "http://www.w3.org/2000/svg";
  const VUES = ["face", "cote", "arriere"];
  const MARGE_NUM = 46, ECART_VUE = 70, ECART_BAIE = 170, ECART_RANG = 150, TITRE = 96, PIED = 64, TITRE_GROUPE = 80, NOM_VUE = 30;
  // Couleur du liseré d'un appareil, d'après le domaine de sa catégorie.
  const DOMAINES = { video: "#3f8fd8", audio: "#2f9e62", reseau: "#8463d6", intercom: "#c98a1d", lumiere: "#cf5aa5", electrique: "#d0493f", controle: "#5f7f8f" };
  const GRIS = "#8d8a99";
  const T = () => RBW.TXT.ui.rack;

  function el(tag, attrs, parent){
    const e = document.createElementNS(NS, tag);
    if(attrs) for(const k of Object.keys(attrs)){ const v = attrs[k]; if(v !== undefined && v !== null && v !== false) e.setAttribute(k, v); }
    if(parent) parent.appendChild(e);
    return e;
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  function texte(parent, x, y, s, classe, attrs){ const t = el("text", Object.assign({ x: r1(x), y: r1(y), class: classe }, attrs || {}), parent); t.textContent = s; return t; }
  // Coupe un texte à la largeur donnée (0,56 em par caractère : prudent pour le gras).
  function couper(s, l, corps){
    s = String(s == null ? "" : s).replace(/\s+/g, " ").trim();
    const n = Math.floor(l / (corps * 0.56));
    return n < 2 ? "" : s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
  }
  const nombre = (v, d) => Number(v).toLocaleString(RBW.LOC, { maximumFractionDigits: d || 0 });

  function domaineDe(projet, base, m){
    if(!m.appareil) return null;
    const a = projet.appareils.find(x => x.id === m.appareil); if(!a) return null;
    let cat = a.categorie;
    if(!cat && a.ref){ const f = ((base && base.appareils) || []).find(x => x.id === a.ref); cat = f && f.categorie; }
    const c = cat && ((base && base.categories) || []).find(x => x.id === cat);
    return c ? c.domaine : null;
  }

  // ---- mise en page ----------------------------------------------------------------------------------
  // opts : {vues, ids?, largeurMax?}. Renvoie {l, h, titres: [{x, y, nom}], baies: [{id, baie, cotes, x, y, l, h, sol,
  // vues: [{vue, x, y, l, h}]}]}. Les baies d'un rang sont alignées sur le sol ; un groupe commence un nouveau rang.
  function disposer(projet, opts){
    const o = opts || {}, vues = VUES.filter(v => (o.vues || VUES).includes(v)), r = { l: 0, h: 0, titres: [], baies: [] };
    if(!vues.length) vues.push("face");
    let y = 0;
    for(const g of RBW.baies.groupes(projet, o.ids)){
      const blocs = g.baies.map(b => {
        const c = RBW.baies.cotes(b), lv = vues.map(v => v === "cote" ? c.profondeur : c.largeur);
        return { b, c, lv, l: lv.reduce((a, v) => a + v + MARGE_NUM, 0) + ECART_VUE * (lv.length - 1), h: c.hauteur };
      });
      if(g.nom){ r.titres.push({ x: 0, y: y + 46, nom: g.nom }); y += TITRE_GROUPE; }
      for(let i = 0; i < blocs.length;){
        const rang = [];
        let l = 0;
        while(i < blocs.length){
          const ajout = blocs[i].l + (rang.length ? ECART_BAIE : 0);
          if(rang.length && o.largeurMax && l + ajout > o.largeurMax) break;
          l += ajout; rang.push(blocs[i++]);
        }
        const h = Math.max(...rang.map(b => b.h)), sol = y + TITRE + NOM_VUE + h;
        let x = 0;
        for(const k of rang){
          const bloc = { id: k.b.id, baie: k.b, cotes: k.c, x, y: sol - k.h - NOM_VUE - TITRE, l: k.l, h: TITRE + NOM_VUE + k.h + PIED, sol, vues: [] };
          let vx = x;
          vues.forEach((v, n) => { bloc.vues.push({ vue: v, x: vx + MARGE_NUM, y: sol - k.h, l: k.lv[n], h: k.h }); vx += MARGE_NUM + k.lv[n] + ECART_VUE; });
          r.baies.push(bloc);
          x += k.l + ECART_BAIE;
        }
        r.l = Math.max(r.l, x - ECART_BAIE);
        y = sol + PIED + ECART_RANG;
      }
    }
    r.h = Math.max(0, y - ECART_RANG);
    return r;
  }
  // Bas (y) de l'unité 1 et haut d'un montage dans une vue.
  const basU = (c, v) => v.y + (c.hauteur + c.utileH) / 2;
  const hautMontage = (c, v, m) => basU(c, v) - (m.u - 1 + m.haut) * c.pas;
  // Rectangle d'un montage dans une vue : {x, y, l, h, dos: vu par l'arrière, profil}.
  function rectangle(c, v, m, g){
    const y = hautMontage(c, v, m), h = m.haut * c.pas;
    if(v.vue === "cote"){
      const av = v.x + (c.profondeur - c.profondeurUtile) / 2, ar = av + c.profondeurUtile;
      return m.face === "arriere" ? { x: ar - g.profondeur, y, l: g.profondeur, h, profil: true } : { x: av, y, l: g.profondeur, h, profil: true };
    }
    const [x0, x1] = RBW.baies.intervalle(c, g, m.decalage), bord = v.x + (c.largeur - c.panneau) / 2;
    const face = v.vue === "face" ? "avant" : "arriere";
    return m.face === face ? { x: bord + x0, y, l: x1 - x0, h, dos: false } : { x: bord + c.panneau - x1, y, l: x1 - x0, h, dos: true };
  }

  // ---- dessin ----------------------------------------------------------------------------------------
  function motif(g, acc, r, pas){
    const marge = 26, x0 = r.x + marge, x1 = r.x + r.l - marge, cy = r.y + r.h / 2;
    if(x1 - x0 < 30) return;
    if(acc === "ventile"){ let d = ""; for(let y = r.y + 9; y <= r.y + r.h - 8; y += 8.8) d += "M" + r1(x0) + " " + r1(y) + "H" + r1(x1); el("path", { class: "b-motif", d }, g); }
    else if(acc === "balai"){ let d = ""; for(let x = x0; x <= x1; x += 7) d += "M" + r1(x) + " " + r1(r.y + 12) + "v" + r1(r.h - 24); el("path", { class: "b-motif", d }, g); }
    else if(acc === "tiroir") el("rect", { class: "b-motif", x: r1(r.x + r.l / 2 - 45), y: r1(r.y + r.h - 20), width: 90, height: 9, rx: 4 }, g);
    else if(acc === "passe-cables") for(let i = 0; i < 5; i++) el("rect", { class: "b-motif", x: r1(x0 + (x1 - x0 - 36) * i / 4), y: r1(r.y + 8), width: 36, height: r1(r.h - 16), rx: 6 }, g);

    else if(acc === "ventilation") for(let i = 0; i < 3; i++) el("circle", { class: "b-motif", cx: r1(x0 + (x1 - x0) * (i + .5) / 3), cy: r1(cy), r: r1(Math.min(r.h / 2 - 5, 60)) }, g);
  }
  // Connecteurs d'un bandeau, répartis sur ses rangées ; nom : écrit à gauche, les connecteurs prennent le reste.
  // dos : seul l'interrupteur arrière est visible. Les embases modulaires (RJ45, USB, C13…) sont carrées, les autres rondes.
  const CARRES = /^(rj|usb|hdmi|dvi|display|mini-display|iec|sfp|qsfp|fibre|db|vga|phoenix)/;
  const INTER = 24;
  function bandeau(g, k, r, nom, dos){
    const marge = Math.min(24, r.l * .06), cy = r.y + r.h / 2;
    let x0 = r.x + marge, x1 = r.x + r.l - marge;
    if(k.interrupteur === (dos ? "arriere" : "avant")){
      const h = Math.min(30, r.h - 12), x = x1 - INTER;
      el("rect", { class: "b-inter", x: r1(x), y: r1(cy - h / 2), width: INTER, height: r1(h), rx: 3 }, g);
      el("path", { class: "b-motif", d: "M" + r1(x + INTER / 2) + " " + r1(cy - h / 2 + 4) + "v" + r1(h * .28) }, g);
      el("circle", { class: "b-motif", cx: r1(x + INTER / 2), cy: r1(cy + h * .22), r: r1(h * .12) }, g);
      x1 = x - 10;
    }
    if(dos) return { x: r.x, y: r.y, l: x1 - r.x, h: r.h };
    if(nom){
      const l = Math.min(130, (x1 - x0) * .3);
      texte(g, x0, cy + 4.5, couper(nom, l - 8, 13), "b-nom", { "font-size": 13 });
      x0 += l;
    }
    const max = Math.max(...k.parRangee), pasX = (x1 - x0) / max, pasY = (r.h - 8) / k.rangees;
    const t = Math.max(1.2, Math.min(k.genre === "prises" ? 17 : 12, pasX * .4, pasY * .4)), carre = CARRES.test(k.connecteur || "");
    k.parRangee.forEach((n, i) => {
      const y = r.y + 4 + pasY * (i + .5);
      for(let j = 0; j < n; j++){
        const x = x0 + pasX * (j + .5);
        if(carre) el("rect", { class: "b-motif b-prise", x: r1(x - t), y: r1(y - t * .85), width: r1(2 * t), height: r1(t * 1.7), rx: 1.5 }, g);
        else el("circle", { class: "b-motif b-prise", cx: r1(x), cy: r1(y), r: r1(t) }, g);
        if(k.genre === "prises" && t > 6) for(const s of [-1, 1]) el("circle", { class: "b-trou", cx: r1(x + s * t * .38), cy: r1(y), r: r1(t * .13) }, g);
      }
    });
    return null;
  }
  // Nom (et détail) d'un matériel, sur une ou deux lignes selon la place.
  function etiquette(g, r, nom, detail, corps){
    const l = r.l - 24, x = r.x + r.l / 2, cy = r.y + r.h / 2;
    if(r.h > corps * 2.7 && detail){
      texte(g, x, cy - 2, couper(nom, l, corps), "b-nom", { "text-anchor": "middle", "font-size": corps });
      texte(g, x, cy + corps * .95, couper(detail, l, corps * .78), "b-detail", { "text-anchor": "middle", "font-size": r1(corps * .78) });
    }else{
      const s = couper(nom, l, corps), reste = detail ? l - s.length * corps * .56 - 12 : 0;
      const t = texte(g, x, cy + corps * .35, s, "b-nom", { "text-anchor": "middle", "font-size": corps });
      const d = reste > 60 ? couper(detail, reste, corps * .78) : "";
      if(d){ const sp = el("tspan", { class: "b-detail", dx: 8, "font-size": r1(corps * .78) }, t); sp.textContent = d; }
    }
  }
  const nomConnecteur = (base, id) => { const x = id && ((base && base.connecteurs) || []).find(q => q.id === id); return x ? x.nom : id || ""; };
  function dessinerMontage(E, parent, c, v, m){
    const g0 = RBW.baies.gabarit(E.projet, E.base, m), r = rectangle(c, v, m, g0), acc = m.accessoire, k = RBW.baies.connectique(E.projet, m);
    const g = el("g", { class: "b-mat" + (acc ? " acc" : "") + (r.dos ? " dos" : "") + (E.sel.has(m.id) ? " sel" : "") + (E.erreurs.has(m.id) ? " erreur" : ""), "data-montage": m.id, "data-vue": v.vue }, parent);
    el("title", null, g).textContent = [g0.nom, g0.detail, k ? T().connectique(k, nomConnecteur(E.base, k.connecteur)) : "", T().infoMontage(m, g0)].filter(Boolean).join("\n");
    const corps = Math.min(19, Math.max(10, c.pas * .42));
    let zone = r;
    if(acc === "etagere"){
      const ep = 7;
      el("rect", { class: "b-zone", x: r1(r.x), y: r1(r.y), width: r1(r.l), height: r1(r.h) }, g);
      el("rect", { class: "b-corps", x: r1(r.x), y: r1(r.y + r.h - ep), width: r1(r.l), height: ep }, g);
      if(!E.occupees.has(m.id) && !r.dos && !r.profil) texte(g, r.x + r.l / 2, r.y + r.h - ep - 8, couper(g0.nom, r.l - 24, corps), "b-detail", { "text-anchor": "middle", "font-size": corps });
      return;
    }
    el("rect", { class: "b-corps", x: r1(r.x + .5), y: r1(r.y + .8), width: r1(Math.max(1, r.l - 1)), height: r1(r.h - 1.6), rx: 2 }, g);
    if(r.profil){
      // façade, et profondeur inconnue : arrière en pointillés
      const x = m.face === "arriere" ? r.x + r.l - 4 : r.x;
      el("rect", { class: "b-facade", x: r1(x), y: r1(r.y + .8), width: 4, height: r1(r.h - 1.6) }, g);
      if(g0.estimes.includes("profondeur")){ const xe = m.face === "arriere" ? r.x : r.x + r.l; el("path", { class: "b-estime", d: "M" + r1(xe) + " " + r1(r.y + 2) + "v" + r1(r.h - 4) }, g); }
      if(!E.sansNom.has(m.id)) etiquette(g, r, E.noms.get(m.id) || g0.nom, "", corps * .9);
      return;
    }
    if(k) zone = bandeau(g, k, r, acc && !m.nom ? "" : g0.nom, r.dos) || r;
    if(acc){ if(!r.dos && !k) motif(g, acc, r, c.pas); }
    else if(!r.dos) el("rect", { class: "b-domaine", x: r1(r.x + 1), y: r1(r.y + 1.5), width: 6, height: r1(r.h - 3), fill: DOMAINES[domaineDe(E.projet, E.base, m)] || GRIS }, g);
    // façade pleine largeur : trous de fixation
    if(g0.pleine && !r.dos) for(const x of [r.x + 13, r.x + r.l - 8]) for(const y of [r.y + 7, r.y + r.h - 7]) el("circle", { class: "b-vis", cx: r1(x), cy: r1(y), r: 2.4 }, g);
    // vu de dos derrière un matériel de cette face : pas de nom, il dépasserait entre deux matériels étroits
    const cache = r.dos && RBW.baies.montagesDe(E.projet, m.baie).some(n => n.face !== m.face && n.accessoire !== "etagere" && n.u < m.u + m.haut && m.u < n.u + n.haut);
    if(!cache && (!k || r.dos) && (!acc || ["autre", "plein", "tiroir"].includes(acc) || m.nom || r.dos)) etiquette(g, zone, r.dos ? T().dos(g0.nom) : g0.nom, r.dos ? "" : g0.detail, corps);
    if(m.aVerifier && E.controle && !r.dos) texte(g, r.x + r.l - 16, r.y + corps + 2, "?", "b-verif", { "text-anchor": "end", "font-size": corps });
  }
  function dessinerVue(E, parent, bloc, v){
    const c = bloc.cotes, b = bloc.baie, g = el("g", { class: "b-vue", "data-baie": b.id, "data-vue": v.vue }, parent);
    texte(g, v.x + v.l / 2, v.y - 12, T().vues[v.vue], "b-titre-vue", { "text-anchor": "middle", "font-size": 19 });
    el("rect", { class: "b-caisse g-" + b.genre, x: r1(v.x), y: r1(v.y), width: r1(v.l), height: r1(v.h), rx: b.genre === "flight" ? 12 : 3 }, g);
    const bas = basU(c, v), haut = bas - c.utileH;
    let x0, x1;
    if(v.vue === "cote"){
      x0 = v.x + (c.profondeur - c.profondeurUtile) / 2; x1 = x0 + c.profondeurUtile;
      el("rect", { class: "b-vide", x: r1(v.x + 4), y: r1(haut), width: r1(v.l - 8), height: r1(c.utileH) }, g);
      for(const [x, la] of [[x0, T().avant], [x1, T().arriere]]){
        if(x === x1 && !b.arriere){ continue; }
        el("rect", { class: "b-montant", x: r1(x === x0 ? x - 8 : x), y: r1(haut), width: 8, height: r1(c.utileH) }, g);
      }
      texte(g, v.x, v.y + v.h + 20, T().avant, "b-cote", { "font-size": 14 });
      texte(g, v.x + v.l, v.y + v.h + 20, T().arriere, "b-cote", { "text-anchor": "end", "font-size": 14 });
    }else{
      x0 = v.x + (c.largeur - c.panneau) / 2; x1 = x0 + c.panneau;
      const ep = (c.panneau - c.ouverture) / 2;
      el("rect", { class: "b-vide", x: r1(x0), y: r1(haut), width: r1(c.panneau), height: r1(c.utileH) }, g);
      if(v.vue === "face" || b.arriere) for(const x of [x0, x1 - ep]) el("rect", { class: "b-montant", x: r1(x), y: r1(haut), width: r1(ep), height: r1(c.utileH) }, g);
    }
    let d = "";
    for(let u = 0; u <= c.u; u++){
      const y = bas - u * c.pas;
      d += "M" + r1(x0) + " " + r1(y) + "H" + r1(x1);
      if(u < c.u) texte(g, v.x - 9, y - c.pas / 2 + 5, String(u + 1), "b-num", { "text-anchor": "end", "font-size": Math.min(15, c.pas * .5) });
    }
    el("path", { class: "b-unites", d }, g);
    // matériel : le plus loin de l'observateur d'abord, les étagères avant ce qu'elles portent
    const l = RBW.baies.montagesDe(E.projet, b.id);
    const rang = (m) => (v.vue === "cote" ? 0 : (m.face === "avant") === (v.vue === "face") ? 2 : 0) + (m.accessoire === "etagere" ? 0 : 1);
    for(const m of l.slice().sort((a, z) => rang(a) - rang(z))) dessinerMontage(E, g, c, v, m);
  }
  function dessinerBaie(E, parent, bloc){
    const b = bloc.baie, c = bloc.cotes, s = RBW.baies.bilan(E.projet, E.base, b.id);
    const g = el("g", { class: "b-baie" + (E.sel.has(b.id) ? " sel" : ""), "data-baie": b.id }, parent);
    el("rect", { class: "b-fond", x: r1(bloc.x - 14), y: r1(bloc.y - 8), width: r1(bloc.l + 40), height: r1(bloc.h + 14), rx: 10 }, g);
    texte(g, bloc.x, bloc.y + 28, couper(b.nom, bloc.l, 28), "b-titre", { "font-size": 28 });
    texte(g, bloc.x, bloc.y + 54, couper(T().resume(b, c, s), bloc.l, 16), "b-sous", { "font-size": 16 });
    // profils d'un même niveau (matériels côte à côte) : un seul libellé qui les nomme tous
    const l = RBW.baies.montagesDe(E.projet, b.id), vus = new Map();
    for(const m of l){
      if(m.accessoire === "etagere") continue;
      const k = m.face + m.u + "/" + m.haut, n = RBW.baies.gabarit(E.projet, E.base, m).nom, p = vus.get(k);
      if(p){ E.sansNom.add(m.id); E.noms.set(p, (E.noms.get(p)) + " + " + n); } else{ vus.set(k, m.id); E.noms.set(m.id, n); }
    }
    for(const e of l) if(e.accessoire === "etagere" && l.some(m => m !== e && m.face === e.face && m.u < e.u + e.haut && e.u < m.u + m.haut)) E.occupees.add(e.id);
    if(E.controle) for(const x of RBW.baies.controler(E.projet, E.base, b.id)) if(x.niveau === "erreur" && x.montage) E.erreurs.add(x.montage);
    for(const v of bloc.vues) dessinerVue(E, g, bloc, v);
    texte(g, bloc.x + MARGE_NUM, bloc.sol + 44, couper(T().dimensions(c), bloc.l, 15), "b-cote", { "font-size": 15 });
  }
  // Dessine les baies dans parent ; opts : {vues, ids, largeurMax, selection: [ids], controle: false pour un client}.
  // Renvoie la mise en page (disposer) ; domaines : domaines d'appareils présents, pour la légende.
  function dessiner(parent, projet, base, opts){
    const o = opts || {}, plan = o.plan || disposer(projet, o);
    const E = { projet, base, sel: new Set(o.selection || []), erreurs: new Set(), occupees: new Set(), sansNom: new Set(), noms: new Map(), controle: o.controle !== false };
    for(const t of plan.titres) texte(parent, t.x, t.y, t.nom, "b-groupe", { "font-size": 40 });
    for(const b of plan.baies) dessinerBaie(E, parent, b);
    const dom = new Set(), ids = new Set(plan.baies.map(b => b.id));
    for(const m of projet.montages || []) if(ids.has(m.baie)){ const d = domaineDe(projet, base, m); if(d) dom.add(d); }
    plan.domaines = Object.keys(DOMAINES).filter(d => dom.has(d));
    return plan;
  }
  // Position sous un point (mm) : {baie, vue, u (unité sous le point, 1 = bas), x: mm depuis le bord gauche des façades vu de la face}.
  function viser(plan, x, y){
    for(const b of plan.baies) for(const v of b.vues){
      if(x < v.x - MARGE_NUM || x > v.x + v.l + 30 || y < v.y - 20 || y > v.y + v.h + 20) continue;
      const c = b.cotes, u = Math.floor((basU(c, v) - y) / c.pas) + 1;
      const xf = v.vue === "cote" ? null : x - v.x - (c.largeur - c.panneau) / 2;
      const face = v.vue === "face" ? "avant" : v.vue === "arriere" ? "arriere" : x < v.x + v.l / 2 || !b.baie.arriere ? "avant" : "arriere";
      return { baie: b.id, bloc: b, v, vue: v.vue, face, u, x: xf };
    }
    return null;
  }
  RBW.renduBaies = { VUES, DOMAINES, disposer, dessiner, viser, rectangle, basU, el, MARGE_NUM };
})(window.RBW);

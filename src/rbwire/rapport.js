"use strict";
// Onglet Rapport : condensé technique du projet (points à voir, adresses IP, équipements, liaisons, câbles, baies).
// tables() est une fonction pure : les mêmes tableaux servent à l'écran, à l'impression et au CSV.
// Réglages gardés dans cartouche.impression.rapport {format, orientation, masquees: [sections], client}.
window.RBW = window.RBW || {};
(function(RBW){
  const TX = () => RBW.TXT.ui.bilan, SECTIONS = ["points", "reseau", "quantites", "equipements", "liaisons", "cables", "baies"];
  const $ = (id) => document.getElementById(id);
  const tab = (v) => Array.isArray(v) ? v : [];
  const loc = () => RBW.LOC;
  const tri = (a, b) => String(a).localeCompare(String(b), loc(), { sensitivity: "base", numeric: true });
  const nombre = (v) => Number(v).toLocaleString(loc(), { maximumFractionDigits: 2 });
  const bon = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
  const uniques = (l) => Array.from(new Set(l.filter(Boolean)));

  // ---- adresses IP (v4) ------------------------------------------------------------------------------
  function ipv4(s){
    const m = /^\s*(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\s*$/.exec(s || "");
    if(!m || m.slice(1).some(x => Number(x) > 255)) return null;
    return m.slice(1).reduce((n, x) => n * 256 + Number(x), 0);
  }
  const texteIp = (n) => [24, 16, 8, 0].map(d => Math.floor(n / 2 ** d) % 256).join(".");
  // Nombre de bits d'un masque « 255.255.255.0 », « /24 » ou « 24 » ; null s'il n'est pas valable.
  function bitsMasque(s){
    const c = /^\s*\/?(\d{1,2})\s*$/.exec(s || "");
    if(c) return Number(c[1]) <= 32 ? Number(c[1]) : null;
    const n = ipv4(s);
    if(n === null) return null;
    const bits = 32 - Math.log2(2 ** 32 - n);   // masque continu : le complément est une puissance de 2
    return Number.isInteger(bits) ? bits : null;
  }
  const reseauDe = (n, bits) => Math.floor(n / 2 ** (32 - bits)) * 2 ** (32 - bits);
  // Lecture des réglages d'un port : {ip, n, reseau: "10.0.0.0/24" | "", masque, passerelle, codes: [anomalies]}.
  function lireReseau(r){
    const codes = [], brut = String(r.ip || "").trim(), [adr, cidr] = brut.split("/"), masque = String(r.masque || "").trim(), passerelle = String(r.passerelle || "").trim();
    const n = ipv4(adr);
    if(brut && n === null && !/^(dhcp|auto)/i.test(brut) && !brut.includes(":")) codes.push("ip-invalide");   // « : » : IPv6, reprise telle quelle
    let bits = null;
    if(masque || cidr !== undefined){ bits = bitsMasque(masque || cidr); if(bits === null) codes.push("masque-invalide"); }
    const pn = passerelle ? ipv4(passerelle) : null;
    if(passerelle && pn === null && !passerelle.includes(":")) codes.push("passerelle-invalide");
    let reseau = "";
    if(n !== null && bits !== null){
      const base = reseauDe(n, bits);
      reseau = texteIp(base) + "/" + bits;
      if(bits < 31 && (n === base || n === base + 2 ** (32 - bits) - 1)) codes.push("ip-reservee");
      if(pn !== null && reseauDe(pn, bits) !== base) codes.push("passerelle-ailleurs");
    }
    return { ip: brut, n, reseau, masque: bits === null ? masque : texteIp(2 ** 32 - 2 ** (32 - bits)), passerelle, codes };
  }
  // Toutes les adresses du projet, par réseau puis par adresse : [{appareil, port, ...lireReseau, doublons: [autres]}].
  function adresses(projet){
    const l = [], par = new Map();
    for(const a of tab(projet.appareils)) for(const q of tab(a.ports)){
      const r = q.reseau;
      if(!r || typeof r !== "object" || ![r.ip, r.masque, r.passerelle].some(v => String(v || "").trim())) continue;
      l.push(Object.assign({ appareil: a, port: q }, lireReseau(r)));
    }
    for(const x of l) if(x.n !== null) par.set(x.n, (par.get(x.n) || []).concat(x));
    for(const x of l){ x.doublons = x.n === null ? [] : par.get(x.n).filter(y => y !== x); if(x.doublons.length) x.codes.push("ip-double"); }
    const rang = (x) => x.reseau ? ipv4(x.reseau.split("/")[0]) : x.n !== null ? 2 ** 33 : 2 ** 34;
    return l.sort((x, y) => rang(x) - rang(y) || tri(x.reseau, y.reseau) || (x.n || 0) - (y.n || 0) || tri(x.appareil.nom, y.appareil.nom));
  }

  // ---- tableaux ----------------------------------------------------------------------------------------
  function reglages(projet){
    const imp = projet && projet.cartouche && projet.cartouche.impression, r = (imp && typeof imp === "object" && imp.rapport && typeof imp.rapport === "object" ? imp.rapport : null) || {};
    return { format: r.format === "A3" ? "A3" : "A4", orientation: r.orientation === "portrait" ? "portrait" : "paysage", masquees: SECTIONS.filter(s => tab(r.masquees).includes(s)), client: r.client === true };
  }
  // Suites de numéros : « S001 à S004, S007 ».
  function plages(noms){
    const r = [];
    for(const s of uniques(noms).sort(tri)){
      const m = /^(.*?)(\d+)$/.exec(s), d = r[r.length - 1];
      if(m && d && d.p === m[1] && d.l === m[2].length && d.fin + 1 === Number(m[2])){ d.fin++; d.noms.push(s); }
      else r.push({ p: m ? m[1] : null, l: m ? m[2].length : 0, fin: m ? Number(m[2]) : 0, noms: [s] });
    }
    return r.map(d => d.noms.length > 2 ? TX().plage(d.noms[0], d.noms[d.noms.length - 1]) : d.noms.join(", ")).join(", ");
  }
  // [{id, titre, vide, note, colonnes: [{nom, num}], lignes: [{cellules: [texte | nombre], cible: {type, id}, niveau, groupe}]}]
  function tables(projet, base, opts){
    const T = TX(), C = T.colonnes, client = !!(opts && opts.client), r = [];
    const trouver = (t, id) => id ? tab(base && base[t]).find(y => y.id === id) : null;
    const nomDe = (t, id) => { const x = trouver(t, id); return x ? x.nom : id || ""; };
    const app = new Map(tab(projet.appareils).map(a => [a.id, a])), nomA = (a) => a ? a.nom || a.modele || a.id : "?";
    const fiches = new Map(tab(base && base.appareils).map(f => [f.id, f])), fiche = (a) => fiches.get(a.ref) || {};
    const zones = new Map(tab(projet.zones).map(z => [z.id, z]));
    const zone = (a) => { const l = []; for(let z = zones.get(a.zone), n = 0; z && n < 20; z = zones.get(z.parent), n++) l.unshift(z.nom || T.zoneSansNom); return l.join(" / "); };
    const montages = tab(projet.montages), montage = new Map(montages.filter(m => m.appareil).map(m => [m.appareil, m])), baies = new Map(tab(projet.baies).map(b => [b.id, b]));
    const unites = (m) => "U" + m.u + (m.haut > 1 ? "–" + (m.u + m.haut - 1) : "");
    const place = (a) => { const m = montage.get(a.id), b = m && baies.get(m.baie); return b ? b.nom + ", " + unites(m) + (m.face === "arriere" ? " " + T.arriere : "") : ""; };
    const extr = (e) => { const a = app.get(e.appareil), q = a && tab(a.ports).find(x => x.id === e.port); return { a, q, nom: nomA(a), port: (q ? q.nom || q.id : "?") + (e.face ? " (" + (e.face === "avant" ? T.faceAvant : T.faceArriere) + ")" : "") }; };
    const connecteur = (e) => { const x = extr(e), q = x.q && RBW.controle.portVu(x.a, x.q, e.face); return nomDe("connecteurs", q && q.connecteur); };
    const ips = adresses(projet), liaisons = tab(projet.liaisons), revoir = client ? [] : RBW.controle.aRevoir(base, projet);
    const table = (id, colonnes, lignes, note) => r.push({ id, titre: T.sections[id], vide: T.vides[id], colonnes: colonnes.map(c => typeof c === "string" ? { nom: C[c], num: false } : { nom: C[c[0]], num: true }), lignes, note: note || "" });
    const reserve = (c) => c === "passerelle-ailleurs" || c === "ip-reservee";   // anomalies à vérifier, les autres sont des erreurs

    // points à voir
    if(!client){
      const p = [], ordre = { erreur: 0, avertissement: 1, info: 2 }, cables = new Map();
      const point = (niveau, sujet, texte, cible) => p.push({ niveau, cellules: [T.niveaux[niveau], sujet, texte], cible });
      for(const x of ips) for(const c of x.codes) point(reserve(c) ? "avertissement" : "erreur", nomA(x.appareil) + " · " + (x.port.nom || x.port.id),
        T.reseau[c](c === "masque-invalide" ? x.masque || x.ip : c.startsWith("passerelle") ? x.passerelle : x.ip, uniques(x.doublons.map(y => nomA(y.appareil))).join(", ")), { type: "appareil", id: x.appareil.id });
      for(const x of revoir) point(x.etat === "incompatible" ? "erreur" : x.etat === "avertissement" ? "avertissement" : "info", T.cableN(x.liaison.cable || "—") + " · " + extr(x.liaison.de).nom + " → " + extr(x.liaison.vers).nom,
        RBW.controle.message(x, RBW.controle.contexte(base, projet, x.liaison)), { type: "liaison", id: x.liaison.id });
      const nomM = (id) => { const m = id && montages.find(x => x.id === id); return m ? RBW.baies.gabarit(projet, base, m).nom : ""; };
      for(const b of baies.values()) for(const c of RBW.baies.controler(projet, base, b.id)){
        const texte = RBW.TXT.ui.rack.controles[c.code];
        point(c.niveau, b.nom, c.montage ? texte(nomM(c.montage), c.valeur, false, nomM(c.autre)) : texte("", c.valeur), { type: "baie", id: b.id });
      }
      for(const l of liaisons) if(l.cable) cables.set(l.cable, (cables.get(l.cable) || []).concat(l));
      for(const [n, l] of cables) if(l.length > 1) point("avertissement", T.cableN(n), T.numeroDouble(l.length), { type: "liaison", id: l[0].id });
      const sans = liaisons.filter(l => !bon(l.longueur)).length;
      if(sans) point("info", T.sections.cables, T.sansLongueur(sans, liaisons.length));
      table("points", ["niveau", "sujet", "detail"], p.sort((x, y) => ordre[x.niveau] - ordre[y.niveau]));
    }
    // adresses IP
    const relie = (x) => uniques(liaisons.map(l => {
      const est = (e) => e.appareil === x.appareil.id && e.port === x.port.id, e = est(l.de) ? extr(l.vers) : est(l.vers) ? extr(l.de) : null;
      return e && e.nom + " · " + e.port;
    })).join(", ");
    table("reseau", ["appareil", "port", "ip", "masque", "passerelle", "relieA", "zone"], ips.map(x => ({
      cellules: [nomA(x.appareil), x.port.nom || x.port.id, x.ip, x.masque, x.passerelle, relie(x), zone(x.appareil)], groupe: x.reseau ? T.reseauN(x.reseau) : T.reseauInconnu,
      niveau: client || !x.codes.length ? "" : x.codes.every(reserve) ? "avertissement" : "erreur", cible: { type: "appareil", id: x.appareil.id } })));
    // quantités par modèle
    const modeles = new Map();
    for(const a of app.values()){
      const marque = a.marque || "", modele = a.modele || a.nom || "", k = marque + "|" + modele;
      if(!modeles.has(k)) modeles.set(k, { marque, modele, l: [] });
      modeles.get(k).l.push(a);
    }
    const poids = (a) => [(montage.get(a.id) || {}).poids, a.poids, (a.infos || {}).poidsKg, fiche(a).poids].find(bon) || 0;
    const hauteurU = (a) => [(montage.get(a.id) || {}).haut, a.u, fiche(a).u].find(bon) || "";
    let total = 0, inconnus = 0;
    const lignesQ = Array.from(modeles.values()).map(g => {
      const ps = g.l.map(poids), somme = ps.reduce((x, y) => x + y, 0), a = g.l[0];
      total += somme; inconnus += ps.filter(x => !x).length;
      return { cellules: [g.l.length, g.marque, g.modele, nomDe("categories", a.categorie || fiche(a).categorie), hauteurU(a), somme ? Math.round(somme * 100) / 100 : "", g.l.map(nomA).sort(tri).join(", ")], cible: { type: "appareil", id: a.id } };
    }).sort((x, y) => tri(x.cellules[3], y.cellules[3]) || tri(x.cellules[1], y.cellules[1]) || tri(x.cellules[2], y.cellules[2]));
    table("quantites", [["quantite"], "marque", "modele", "categorie", ["u"], ["poids"], "noms"], lignesQ, app.size ? T.total(app.size, total ? nombre(Math.round(total * 10) / 10) : "", inconnus) : "");
    // équipements un par un, par zone
    table("equipements", ["appareil", "marque", "modele", "zone", "baie", "ip", ["liaisons"]], Array.from(app.values()).map(a => ({
      cellules: [nomA(a), a.marque || "", a.modele || "", zone(a), place(a), uniques(ips.filter(x => x.appareil === a).map(x => x.ip)).join(", "), liaisons.filter(l => l.de.appareil === a.id || l.vers.appareil === a.id).length],
      cible: { type: "appareil", id: a.id } })).sort((x, y) => tri(x.cellules[3], y.cellules[3]) || tri(x.cellules[0], y.cellules[0])));
    // liaisons, par numéro de câble (sans numéro à la fin)
    const etats = new Map(revoir.map(x => [x.liaison.id, x.etat])), finSiVide = (x, y) => !x - !y || tri(x, y);
    table("liaisons", ["cable", "de", "portDe", "vers", "portVers", "signal", "typeCable", ["longueur"], "etiquette"], liaisons.slice().sort((x, y) => finSiVide(x.cable || "", y.cable || "")).map(l => {
      const d = extr(l.de), v = extr(l.vers), e = etats.get(l.id);
      return { cellules: [l.cable || "", d.nom, d.port, v.nom, v.port, nomDe("signaux", l.signal), nomDe("cables", l.cableRef), bon(l.longueur) ? l.longueur : "", l.etiquette || ""], niveau: e === "incompatible" ? "erreur" : e === "avertissement" ? "avertissement" : "", cible: { type: "liaison", id: l.id } };
    }));
    // câbles à prévoir : même type (ou mêmes connecteurs et signal) et même longueur
    const cab = new Map(), metres = liaisons.reduce((s, l) => s + (bon(l.longueur) ? l.longueur : 0), 0);
    for(const l of liaisons){
      const bouts = [connecteur(l.de), connecteur(l.vers)].map(x => x || "?").sort(tri).join(" – "), signal = nomDe("signaux", l.signal), type = nomDe("cables", l.cableRef), lg = bon(l.longueur) ? l.longueur : 0;
      const k = [type, bouts, type ? "" : signal, lg].join("|");
      if(!cab.has(k)) cab.set(k, { type, bouts, lg, signaux: [], l: [] });
      cab.get(k).l.push(l); cab.get(k).signaux.push(signal);
    }
    table("cables", [["quantite"], "typeCable", "connecteurs", "signal", ["longueur"], "numeros"], Array.from(cab.values()).sort((x, y) => finSiVide(x.type, y.type) || tri(x.bouts, y.bouts) || x.lg - y.lg).map(g => ({
      cellules: [g.l.length, g.type || T.nonPrecise, g.bouts, uniques(g.signaux).sort(tri).join(", "), g.lg || "", plages(g.l.map(l => l.cable))] })), liaisons.length ? T.totalCables(liaisons.length, metres ? nombre(metres) : "") : "");
    // baies, de haut en bas
    const lignesB = [];
    for(const b of baies.values()){
      const cible = { type: "baie", id: b.id }, groupe = (b.groupe ? b.groupe + " / " : "") + b.nom + " · " + RBW.TXT.ui.rack.resume(b, RBW.baies.cotes(b), RBW.baies.bilan(projet, base, b.id));
      const l = montages.filter(m => m.baie === b.id).sort((x, y) => y.u - x.u || (x.face === y.face ? 0 : x.face === "avant" ? -1 : 1));
      if(!l.length) lignesB.push({ cellules: ["", T.baieVide, "", "", "", ""], groupe, cible });
      for(const m of l){
        const g = RBW.baies.gabarit(projet, base, m, b), k = m.appareil ? null : RBW.baies.connectique(projet, m);
        lignesB.push({ cellules: [unites(m), g.nom, k ? RBW.TXT.ui.rack.connectique(k, nomDe("connecteurs", k.connecteur)) : g.detail, RBW.TXT.ui.rack.faces[m.face], g.estimes.includes("profondeur") ? "" : Math.round(g.profondeur), g.poids || ""], groupe, cible });
      }
    }
    table("baies", ["unite", "materiel", "detail", "montage", ["profondeur"], ["poids"]], lignesB);
    return r;
  }
  const choisies = (projet, base, r) => tables(projet, base, r).filter(t => !r.masquees.includes(t.id));
  // Chiffres du haut de page : [{valeur, nom}].
  function chiffres(projet){
    const T = TX().chiffres, n = { appareils: tab(projet.appareils).length, liaisons: tab(projet.liaisons).length, adresses: adresses(projet).filter(x => x.ip).length, baies: tab(projet.baies).length };
    return Object.keys(n).map(k => ({ valeur: n[k], nom: T[k](n[k]) }));
  }
  // CSV lisible par Excel : séparateur et virgule de la langue, un tableau sous l'autre. Un texte qui serait pris pour une formule est neutralisé.
  function csv(projet, sections){
    const fr = RBW.LANG === "fr", c = projet.cartouche || {};
    const cellule = (v) => {
      if(typeof v === "number") return fr ? String(v).replace(".", ",") : String(v);
      let s = String(v === undefined || v === null ? "" : v);
      // même après des espaces ; un nombre écrit en texte (« -12,5 ») reste un nombre
      if(/^\s*[=+\-@＝＋－＠]|^[\t\r\n]/.test(s) && !/^[+-]?\d[\d\s]*([.,]\d+)?$/.test(s)) s = "'" + s;
      return /["\r\n;,]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const l = [[c.titreShow || RBW.TXT.ui.sansTitre], [[c.client, c.lieu, c.date].filter(Boolean).join(" · ")]];
    for(const t of sections){
      const g = t.lignes.some(x => x.groupe);
      l.push([], [t.titre], (g ? [TX().colonnes.groupe] : []).concat(t.colonnes.map(x => x.nom)));
      for(const x of t.lignes) l.push((g ? [x.groupe || ""] : []).concat(x.cellules));
    }
    return "﻿" + l.map(x => x.map(cellule).join(fr ? ";" : ",")).join("\r\n") + "\r\n";
  }

  // ---- affichage (écran et papier) ---------------------------------------------------------------------
  // aller(cible) : clic sur une ligne ; null sur papier.
  function page(projet, base, r, aller){
    const h = RBW.panneaux.h, T = TX(), c = projet.cartouche || {}, TC = RBW.TXT.cartouche, LIEN = { points: 1, baies: 1, quantites: 2 };
    const ligne = (t, x) => {
      const clic = aller && x.cible ? () => aller(x.cible) : null;
      return h("tr", { class: [x.niveau ? "n-" + x.niveau : "", clic ? "clic" : ""].filter(Boolean).join(" ") || null, onclick: clic }, x.cellules.map((v, i) => {
        const txt = typeof v === "number" ? nombre(v) : v;
        return h("td", { class: t.colonnes[i].num ? "num" : null }, clic && i === (LIEN[t.id] || 0) ? h("button", { class: "lien", title: T.voir }, txt || "—") : txt);
      }));
    };
    const section = (t) => {
      const corps = [];
      let g = null;
      for(const x of t.lignes){
        if(x.groupe && x.groupe !== g){ g = x.groupe; corps.push(h("tr", { class: "groupe" }, h("th", { colspan: String(t.colonnes.length), scope: "colgroup" }, g))); }
        corps.push(ligne(t, x));
      }
      return h("section", { class: "rp-section", id: "rp-" + t.id }, h("h2", null, t.titre, t.lignes.length && t.id !== "baies" ? h("small", null, " (" + t.lignes.length + ")") : null),
        t.lignes.length ? h("div", { class: "rp-defile" }, h("table", { class: "rp-t t-" + t.id }, h("thead", null, h("tr", null, t.colonnes.map(x => h("th", { class: x.num ? "num" : null, scope: "col" }, x.nom)))), h("tbody", null, corps))) : h("p", { class: "rp-vide" }, t.vide),
        t.note ? h("p", { class: "rp-note" }, t.note) : null);
    };
    const infos = ["client", "lieu", "date", "auteur", "revision"].filter(k => c[k]).map(k => h("span", null, h("b", null, RBW.TXT.deuxPoints(TC[k])), c[k]));
    return h("article", { class: "rp-page" }, h("header", null, h("h1", null, c.titreShow || RBW.TXT.ui.sansTitre), h("p", { class: "rp-sous" }, T.titre), infos.length ? h("p", { class: "rp-infos" }, infos) : null,
      h("ul", { class: "rp-chiffres" }, chiffres(projet).map(x => h("li", null, h("b", null, String(x.valeur)), " " + x.nom)))), choisies(projet, base, r).map(section));
  }
  const nom = (projet, ext) => RBW.fichiers.nomFichier(projet, "") + TX().suffixe + ext;
  // Page à imprimer : toujours claire ; l'en-tête des tableaux se répète sur chaque feuille.
  function monter(projet, base){
    const r = reglages(projet);
    RBW.impression.outils.monterDocument(page(projet, base, r, null), RBW.impression.page(r.format, r.orientation), nom(projet, ""));
  }
  function imprimer(ctx){
    try{ monter(ctx.projet(), ctx.base); RBW.impression.outils.lancer(); }
    catch(e){ ctx.statut(RBW.TXT.ui.impression.erreur((e && e.message) || String(e)), "err"); }
  }
  async function exporter(ctx){
    const p = ctx.projet(), F = RBW.TXT.ui.fichiers;
    try{
      const r = await RBW.fichiers.enregistrer(nom(p, ".csv"), csv(p, choisies(p, ctx.base, reglages(p))), { mime: "text/csv", ext: ".csv", description: TX().typeCsv });
      if(r) ctx.statut(r.telecharge ? F.telecharge(r.nom) : F.enregistre(r.nom), "ok");
    }catch(e){ ctx.statut(RBW.TXT.ui.impression.erreur((e && e.message) || String(e)), "err"); }
  }
  // Colonne de réglages et rapport dans l'onglet. ctx : {projet(), base, appliquer, statut, aller(cible)}.
  function afficher(cotes, feuille, ctx){
    const h = RBW.panneaux.h, T = TX(), TI = RBW.TXT.ui.impression, r = reglages(ctx.projet()), defile = feuille.scrollTop;
    const actif = document.activeElement && cotes.contains(document.activeElement) ? document.activeElement.id : "";
    const changer = (x) => {
      const p = JSON.parse(JSON.stringify(ctx.projet())), c = p.cartouche || (p.cartouche = {});
      c.impression = Object.assign({}, c.impression && typeof c.impression === "object" ? c.impression : {}, { rapport: Object.assign({}, r, x) });
      ctx.appliquer(p);
    };
    const liste = (id, cle, nomL, l) => { const s = h("select", { id, onchange: (e) => changer({ [cle]: e.target.value }) }, l.map(([v, n]) => h("option", { value: v }, n))); s.value = r[cle]; return h("div", { class: "champ" }, h("label", null, nomL, s)); };
    const coche = (id, texte, v, inactif, f) => h("label", { class: "rp-choix" }, h("input", { type: "checkbox", id, checked: v, disabled: inactif, onchange: (e) => f(e.target.checked) }), texte);
    cotes.textContent = ""; feuille.textContent = "";
    cotes.append(h("h2", null, T.contenu), h("div", { class: "rp-reglages" },
      SECTIONS.map(s => { const sans = r.client && s === "points"; return coche("rpS-" + s, T.sections[s], !sans && !r.masquees.includes(s), sans, (v) => changer({ masquees: v ? r.masquees.filter(x => x !== s) : r.masquees.concat(s) })); }),
      h("hr"), coche("rpClient", TI.client, r.client, false, (v) => changer({ client: v })), h("p", { class: "aide" }, T.clientAide),
      liste("rpFormat", "format", TI.format, [["A4", "A4"], ["A3", "A3"]]), liste("rpOrientation", "orientation", TI.orientation, ["paysage", "portrait"].map(o => [o, TI.orientations[o]])),
      h("button", { id: "rpImprimer", class: "primaire", onclick: () => imprimer(ctx) }, TI.imprimer), h("button", { id: "rpCsv", title: T.csvAide, onclick: () => exporter(ctx) }, T.csv), h("p", { class: "aide" }, T.aide)));
    feuille.append(page(ctx.projet(), ctx.base, r, ctx.aller));
    feuille.scrollTop = defile;
    if(actif && $(actif)) $(actif).focus();
  }
  RBW.rapport = { SECTIONS, ipv4, bitsMasque, lireReseau, adresses, plages, reglages, tables, chiffres, csv, page, monter, afficher, imprimer, exporter, nom };
})(window.RBW);

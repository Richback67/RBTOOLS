"use strict";
// Onglet « Rack » de RBWire : plan des baies (vues face, côté, arrière), liste du matériel à placer et des modèles de racks,
// propriétés. Le projet, l'historique, l'enregistrement et la copie automatique sont ceux de l'éditeur (RBW.editeur) :
// toute modification passe par ctx.appliquer(). Point d'entrée : RBW.editeurBaies (démarré par editeur.js).
window.RBW = window.RBW || {};
(function(RBW){
  const B = RBW.baies, R = RBW.renduBaies, P = RBW.projet, PN = RBW.panneaux, h = PN.h;
  const T = () => RBW.TXT.ui.rack;
  const $ = (id) => document.getElementById(id);
  const ZOOM_MIN = 0.04, ZOOM_MAX = 4, MAX_BASE = 40;
  const tri = (a, b) => String(a).localeCompare(String(b), RBW.LOC, { sensitivity: "base", numeric: true });
  const generique = (r) => r.marque === "Générique" || r.marque === "Generic";
  const cle = (s) => CB.slug(s).replace(/-/g, "");

  let ctx = null, svg = null, monde = null, plan = null;
  const S = { sel: null, vue: { x: 60, y: 40, z: 0.4 }, vues: ["face", "cote", "arriere"], onglet: "modeles", recherche: "", rechercheRack: "", norme: "", genre: "",
    geste: null, glisse: null, aCadrer: true, espace: false };
  const projet = () => ctx.projet();
  const statut = (t, c) => ctx.statut(t, c);
  const refuser = (code) => { statut(RBW.TXT.codes[code] || code, "err"); return null; };
  const nomModele = (m) => (m.nom || m.id).replace(/^Générique /, "");
  const baieSel = () => { const p = projet(), m = S.sel && B.montage(p, S.sel); return B.baie(p, m ? m.baie : S.sel); };

  // ---- dessin et vue -------------------------------------------------------------------------------
  function dessiner(){
    const p = projet();
    if(S.sel && !B.baie(p, S.sel) && !B.montage(p, S.sel)) S.sel = null;
    monde.textContent = "";
    plan = R.dessiner(monde, p, ctx.base(), { vues: S.vues, selection: S.sel ? [S.sel] : [], plan: R.disposer(p, { vues: S.vues }) });
    $("rackVide").hidden = !!(p.baies || []).length;
    for(const v of R.VUES) $("vue-" + v).setAttribute("aria-pressed", String(S.vues.includes(v)));
    vue();
  }
  function vue(){ monde.setAttribute("transform", "translate(" + S.vue.x + " " + S.vue.y + ") scale(" + S.vue.z + ")"); ctx.majZoom(S.vue.z); }
  function zoomer(z, sx, sy){
    const r = svg.getBoundingClientRect(), v = S.vue, nz = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    if(sx === undefined){ sx = r.width / 2; sy = r.height / 2; }
    v.x = sx - (sx - v.x) * nz / v.z; v.y = sy - (sy - v.y) * nz / v.z; v.z = nz;
    vue();
  }
  function toutAfficher(){
    const r = svg.getBoundingClientRect(), m = 40;
    S.aCadrer = !r.width || !r.height;
    if(S.aCadrer || !plan || !plan.baies.length) return;
    const z = Math.min(1.2, Math.max(ZOOM_MIN, Math.min((r.width - 2 * m) / plan.l, (r.height - 2 * m) / plan.h)));
    S.vue = { z, x: (r.width - plan.l * z) / 2, y: (r.height - plan.h * z) / 2 };
    vue();
  }
  const versMonde = (cx, cy) => { const r = svg.getBoundingClientRect(); return { x: (cx - r.left - S.vue.x) / S.vue.z, y: (cy - r.top - S.vue.y) / S.vue.z }; };
  // Tout redessiner après une modification du projet (ici, dans le câblage, annuler, ouverture…).
  // opts.nouveau : un autre projet vient d'être chargé.
  function rafraichir(opts){
    if(opts && opts.nouveau){ S.sel = null; S.aCadrer = true; S.onglet = (projet().baies || []).length ? "materiel" : "modeles"; }
    if($("espaceRack").hidden) return;
    dessiner(); listes(); panneau();
    if(S.aCadrer) toutAfficher();
  }
  function selectionner(id){ S.sel = id || null; dessiner(); panneau(); }
  // Applique un nouveau projet (ou affiche le code d'erreur). sel : nouvelle sélection.
  function appliquer(p, sel){
    if(!p || p.code) return refuser(p && p.code);
    if(sel !== undefined) S.sel = sel;
    const vide = !(projet().baies || []).length;
    ctx.appliquer(p);
    if(vide && (p.baies || []).length) toutAfficher();
    return true;
  }

  // ---- actions -------------------------------------------------------------------------------------
  function ajouterBaie(modele){
    const b = baieSel(), r = B.ajouterBaie(projet(), modele, { groupe: b ? b.groupe : "" });
    if(r.code) return refuser(r.code);
    appliquer(r.projet, r.id);
    cadrerBaie(r.id);
    statut(T().ajoutee(B.baie(projet(), r.id).nom), "ok");
    return r.id;
  }
  // Déplace la vue si la baie n'est pas entièrement visible.
  function cadrerBaie(id){
    const b = plan && plan.baies.find(x => x.id === id), r = svg.getBoundingClientRect(), v = S.vue;
    if(!b || !r.width) return;
    if(b.x * v.z + v.x < 0 || (b.x + b.l) * v.z + v.x > r.width || b.y * v.z + v.y < 0 || (b.y + b.h) * v.z + v.y > r.height) toutAfficher();
  }
  // d : {appareil} | {accessoire} | {fiche} (équipement de la base : posé aussi dans le câblage, sous le reste du dessin).
  function avecAppareil(d){
    if(!d.fiche) return { p: projet(), d };
    const p = projet(), G = RBW.geo.GRILLE, al = (v) => Math.ceil(v / G) * G, b = RBW.geo.boiteEnglobante(p);
    const r = P.poserAppareil(p, ctx.base(), d.fiche, { x: al(b.x), y: al(b.y + b.h + (b.h ? 2 * G : 0)) });
    return r.code ? { code: r.code } : { p: r.projet, d: { appareil: r.id } };
  }
  function monter(d, cible){
    const a = avecAppareil(d);
    if(a.code) return refuser(a.code);
    const r = B.placer(a.p, ctx.base(), Object.assign({}, a.d, cible));
    if(r.code) return refuser(r.code);
    appliquer(r.projet, r.id);
    annoncer(r.id);
    return r.id;
  }
  function annoncer(id){ const p = projet(), m = B.montage(p, id); statut(T().monte(B.gabarit(p, ctx.base(), m).nom, B.baie(p, m.baie).nom, m.u), "ok"); }
  // Première place libre, en partant du haut, dans la baie sélectionnée (ou la seule du projet).
  function monterAuto(d){
    const p = projet(), b = baieSel() || ((p.baies || []).length === 1 ? p.baies[0] : null);
    if(!b){ statut(T().choisirBaie, "err"); return null; }
    const a = avecAppareil(d);
    if(a.code) return refuser(a.code);
    const u = B.premierePlace(a.p, ctx.base(), Object.assign({ baie: b.id }, a.d));
    if(u === null){ statut(T().plusDePlace(b.nom), "err"); return null; }
    return monter(d, { baie: b.id, u });
  }
  function supprimerSelection(){
    const p = projet(), m = S.sel && B.montage(p, S.sel);
    if(m){ appliquer(B.retirer(p, [m.id]), m.baie); statut(m.appareil ? T().retire : T().retireAcc, "ok"); return true; }
    if(S.sel && B.baie(p, S.sel)){ appliquer(B.supprimerBaie(p, S.sel), null); statut(T().supprimee, "ok"); return true; }
    return false;
  }
  function decaler(du){
    const m = S.sel && B.montage(projet(), S.sel);
    if(!m) return false;
    appliquer(B.modifierMontage(projet(), ctx.base(), m.id, { u: m.u + du }));
    return true;
  }
  function dupliquer(){
    const b = S.sel && B.baie(projet(), S.sel);
    if(!b) return false;
    const r = B.dupliquerBaie(projet(), b.id);
    if(appliquer(r.code ? r : r.projet, r.id)) cadrerBaie(r.id);
    return true;
  }

  // ---- création d'une baie, modèles personnels -------------------------------------------------------
  const COTES = ["largeur", "hauteur", "profondeur", "profondeurUtile", "poids", "chargeMax"];
  function idLibre(nom){
    const pris = new Set((ctx.base().racks || []).concat((window.CB_ORIGINE && CB_ORIGINE.racks) || []).map(r => r.id)), racine = CB.slug(nom) || "rack";
    let id = racine;
    for(let n = 2; pris.has(id); n++) id = racine + "-" + n;
    return id;
  }
  // Enregistre un modèle dans la base personnelle (la même que l'éditeur de la base). Renvoie la fiche, ou null.
  function garderModele(m){
    const st = RBW.fichiers.stockageNavigateur(), f = Object.assign({}, m, { id: idLibre(m.nom) });
    if(!st) return null;
    const d = CB.chargerPersoDetail(st);
    if(d.etat === "erreur-lecture" || (d.etat === "illisible" && !d.sauvegarde)) return null;
    if(CB.enregistrerPerso(st, CB.enregistrer(d.perso, "racks", f))) return null;
    ctx.rechargerBase();
    return f;
  }
  // Fenêtre de création. modele : valeurs de départ ; seulModele : enregistre un modèle sans ajouter de baie.
  async function creer(modele, seulModele){
    const C = T().creation, m = Object.assign({ norme: "19p", genre: "flight", u: 12, arriere: true }, modele || {});
    const num = (k, attrs) => h("input", Object.assign({ type: "number", id: "cr-" + k, min: "0", step: "any", value: m[k] == null ? "" : m[k],
      oninput: (e) => { if(e.target.value === "") delete m[k]; else m[k] = Number(e.target.value); apercu(); } }, attrs || {}));
    const txt = (k) => h("input", { type: "text", id: "cr-" + k, value: m[k] || "", oninput: (e) => { m[k] = e.target.value; } });
    const champC = (k, c) => h("div", { class: "champ" }, h("label", null, C[k], c));
    const choixC = (k, liste) => {
      const s = h("select", { id: "cr-" + k, onchange: (e) => { m[k] = e.target.value; libre(); apercu(); } }, Object.keys(liste).map(v => h("option", { value: v }, liste[v])));
      s.value = m[k]; return s;
    };
    const zoneLibre = h("div", { class: "champs2" }, champC("panneau", num("panneau")), champC("pas", num("pas")));
    const libre = () => { zoneLibre.hidden = m.norme !== "autre"; };
    const err = h("p", { class: "cr-erreur", role: "alert" }), dims = h("p", { class: "aide", id: "cr-dims" });
    const garder = h("input", { type: "checkbox", id: "cr-garder", checked: true });
    function apercu(){ err.textContent = ""; dims.textContent = T().dimensions(CB.cotesRack(m)); }
    const corps = h("div", { id: "creationBaie" }, champC("nom", txt("nom")),
      h("div", { class: "champs2" }, champC("norme", choixC("norme", T().normes)), champC("genre", choixC("genre", T().genres))), zoneLibre,
      h("div", { class: "champs2" }, champC("u", num("u", { min: "1", max: "100", step: "1" })), champC("marque", txt("marque")), COTES.map(k => champC(k, num(k)))),
      h("label", { class: "imp-client" }, h("input", { type: "checkbox", id: "cr-arriere", checked: !!m.arriere, onchange: (e) => { m.arriere = e.target.checked; apercu(); } }), C.arriere),
      seulModele ? null : h("label", { class: "imp-client" }, garder, C.garder), dims, h("p", { class: "aide" }, C.aide), err);
    libre(); apercu();
    for(;;){
      const q = PN.modale(seulModele ? C.titreModele : C.titre, corps, [{ texte: RBW.TXT.ui.annulerBouton, valeur: null }, { texte: seulModele ? C.enregistrer : C.valider, valeur: true, primaire: true }]);
      $("cr-nom").focus();
      if(!(await q)) return null;
      const f = { nom: (m.nom || "").trim(), norme: m.norme, genre: m.genre, u: m.u, arriere: !!m.arriere, verifie: true };
      if((m.marque || "").trim()) f.marque = m.marque.trim();
      for(const k of COTES.concat(m.norme === "autre" ? ["panneau", "pas"] : [])) if(m[k] > 0) f[k] = m[k];
      const codes = f.nom ? CB.valider({ racks: [] }, "racks", Object.assign({ id: "x" }, f)) : ["baie-invalide"];
      if(codes.length){ err.textContent = RBW.TXT.codes[codes[0]] || RBW.TXT.codes["baie-invalide"]; continue; }
      const garde = seulModele || garder.checked ? garderModele(f) : null;
      if(seulModele){ statut(garde ? C.garde(f.nom) : C.echec, garde ? "ok" : "err"); listes(); return garde; }
      const id = ajouterBaie(garde || f);
      if(garder.checked && !garde) statut(C.echec, "err");
      return id;
    }
  }

  // ---- listes de gauche ------------------------------------------------------------------------------
  const TYPE_GLISSE = "application/x-rbwire-rack";
  function glissable(d, attrs, ...enfants){
    return h("div", Object.assign({ class: "rk-item", draggable: "true", tabindex: "0",
      ondragstart: (e) => {
        e.dataTransfer.setData(TYPE_GLISSE, "1"); e.dataTransfer.setData("text/plain", attrs.title || ""); e.dataTransfer.effectAllowed = "copy";
        S.glisse = d.modele ? { modele: d.modele } : Object.assign({ source: d }, avecAppareil(d));
      },
      ondragend: () => { S.glisse = null; fantome(null); },
      onkeydown: (e) => { if(e.key === "Enter"){ e.preventDefault(); attrs.ondblclick(e); } } }, attrs), ...enfants);
  }
  function listes(){
    for(const o of ["materiel", "modeles"]){ $("rkOnglet-" + o).setAttribute("aria-selected", String(S.onglet === o)); $("rkVue-" + o).hidden = S.onglet !== o; }
    if(S.onglet === "materiel") listeMateriel(); else listeModeles();
  }
  function detailU(a){ const u = B.hauteurAppareil(a, ctx.base()); return u.sur ? T().uN(B.enUnites(u.mm, 44.45)) : T().horsRack; }
  const ligne1 = (nom, u, pastille) => h("div", { class: "l1" }, h("span", { class: "nom" }, nom), pastille || null, h("span", { class: "u" }, u));
  function listeMateriel(){
    const z = $("rkMateriel"), p = projet(), q = cle(S.recherche), haut = z.scrollTop;
    const garde = (...s) => !q || cle(s.join(" ")).includes(q);
    z.textContent = "";
    const restants = B.aPlacer(p), vus = restants.filter(a => garde(a.nom || "", a.marque || "", a.modele || ""));
    z.append(h("h3", null, T().aPlacer(restants.length)));
    if(!restants.length) z.append(h("p", { class: "aide rk-aide" }, p.appareils.length ? T().rienAPlacer : T().aucunAppareil));
    for(const a of vus.sort((x, y) => tri(x.nom, y.nom))){
      const d = { appareil: a.id };
      z.append(glissable(d, { "data-appareil": a.id, title: a.nom, ondblclick: () => monterAuto(d) }, ligne1(a.nom || a.modele || a.id, detailU(a)), h("div", { class: "l2" }, [a.marque, a.modele].filter(Boolean).join(" ") || "—")));
    }
    z.append(h("h3", null, T().accessoiresTitre));
    for(const k of Object.keys(B.ACCESSOIRES)){
      const n = T().accessoires[k], d = { accessoire: k };
      if(garde(n)) z.append(glissable(d, { "data-accessoire": k, title: n, class: "rk-item court", ondblclick: () => monterAuto(d) }, ligne1(n, T().uN(B.ACCESSOIRES[k].haut))));
    }
    z.append(h("h3", null, T().baseTitre, h("small", null, " " + T().baseAide)));
    if(q.length < 2) z.append(h("p", { class: "aide rk-aide" }, T().baseInvite));
    else{
      const l = (ctx.base().appareils || []).filter(a => garde(a.marque || "", a.modele || "", a.id)).sort((x, y) => tri(x.marque + x.modele, y.marque + y.modele));
      for(const a of l.slice(0, MAX_BASE)){
        const d = { fiche: a.id };
        z.append(glissable(d, { "data-fiche": a.id, title: a.marque + " " + a.modele, class: "rk-item court", ondblclick: () => monterAuto(d) }, ligne1(a.marque + " " + a.modele, detailU(a))));
      }
      if(l.length > MAX_BASE) z.append(h("p", { class: "aide rk-aide" }, T().plus(l.length - MAX_BASE)));
    }
    z.scrollTop = haut;
  }
  // Modèles personnels d'abord, puis génériques par type, puis les marques.
  function listeModeles(){
    const z = $("rkModeles"), tous = ctx.base().racks || [], q = cle(S.rechercheRack), haut = z.scrollTop;
    const l = tous.filter(r => (!q || cle((r.marque || "") + " " + r.nom + " " + r.u + "u").includes(q)) && (!S.norme || r.norme === S.norme) && (!S.genre || r.genre === S.genre));
    const rang = (r) => r._etat === "perso" ? 0 : generique(r) ? 1 : 2, genre = (r) => CB.GENRES_RACK.indexOf(r.genre);
    l.sort((a, b) => rang(a) - rang(b) || (rang(a) === 1 ? genre(a) - genre(b) : 0) || tri(nomModele(a), nomModele(b)));
    $("rkCompteur").textContent = T().compteur(l.length, tous.length);
    z.textContent = "";
    if(!l.length) z.append(h("p", { class: "aide rk-aide" }, T().aucun));
    for(const r of l){
      const c = CB.cotesRack(r), d = { modele: r };
      const pastille = r._etat === "perso" ? h("span", { class: "pastille p-perso" }, T().perso) : r.verifie === false && !generique(r) ? h("span", { class: "pastille p-verifier" }, RBW.TXT.ui.aVerifier) : null;
      z.append(glissable(d, { "data-modele": r.id, title: nomModele(r) + "\n" + T().dimensions(c), ondblclick: () => ajouterBaie(r) }, ligne1(nomModele(r), T().uN(r.u), pastille),
        h("div", { class: "l2" }, [T().normes[r.norme].split(" (")[0], T().genres[r.genre], Math.round(c.largeur) + " × " + Math.round(c.profondeur) + " mm"].join(" · "))));
    }
    z.scrollTop = haut;
  }

  // ---- propriétés --------------------------------------------------------------------------------------
  const valider = (e) => { if(e.key === "Enter") e.target.blur(); };
  function champ(nom, controle, aide){ return h("div", { class: "champ" }, h("label", null, nom, controle), aide ? h("span", { class: "aide" }, aide) : null); }
  const texteCourt = (id, v, f, attrs) => h("input", Object.assign({ type: "text", id, value: v || "", onchange: (e) => f(e.target.value.trim()), onkeydown: valider }, attrs || {}));
  const num = (id, v, f, attrs) => h("input", Object.assign({ type: "number", id, step: "any", min: "0", value: v == null ? "" : v, onkeydown: valider, onchange: (e) => f(e.target.value === "" ? null : Number(e.target.value)) }, attrs || {}));
  const choix = (id, v, liste, f) => { const s = h("select", { id, onchange: (e) => f(e.target.value) }, Object.keys(liste).map(k => h("option", { value: k }, liste[k]))); s.value = v; return s; };
  // Modification refusée : message, et le champ reprend la valeur du projet.
  const pousser = (r) => { if(!appliquer(r)) panneau(); };

  function blocControles(p, ids){
    const X = T().controles, l = [];
    for(const id of ids) for(const c of B.controler(p, ctx.base(), id)){
      const m = c.montage && B.montage(p, c.montage), g = m && B.gabarit(p, ctx.base(), m), a = c.autre && B.gabarit(p, ctx.base(), B.montage(p, c.autre));
      const est = !!((g && g.estimes.includes("profondeur")) || (a && a.estimes.includes("profondeur")));
      l.push(h("li", { class: "c-" + c.niveau }, h("button", { class: "lien", onclick: () => selectionner(c.montage || id) }, X[c.code](g && g.nom, c.valeur, est, a && a.nom))));
    }
    return l.length ? h("div", { class: "rk-controles" }, h("h3", null, T().panneau.controle + " (" + l.length + ")"), h("ul", null, l)) : null;
  }
  function panneauBaie(z, p, b){
    const U = T().panneau, C = T().creation, c = B.cotes(b), s = B.bilan(p, ctx.base(), b.id);
    const modif = (champs) => pousser(B.modifierBaie(projet(), ctx.base(), b.id, champs));
    const cote = (k) => champ(C[k], num("bp-" + k, b[k], (v) => modif({ [k]: v }), { placeholder: c[k] ? "≈ " + Math.round(c[k]) : "" }));
    const bouton = (id, texte, f, attrs) => h("button", Object.assign({ id, onclick: f }, attrs || {}), texte);
    z.append(h("h2", null, U.baie), h("div", { class: "corps" },
      champ(U.nom, texteCourt("bp-nom", b.nom, (v) => modif({ nom: v || b.nom }))),
      champ(U.groupe, texteCourt("bp-groupe", b.groupe, (v) => modif({ groupe: v }), { list: "rk-groupes" }), U.groupeAide),
      h("datalist", { id: "rk-groupes" }, B.groupes(p).filter(g => g.nom).map(g => h("option", { value: g.nom }))),
      h("p", { class: "rk-bilan" }, U.bilan(s), h("br"), U.poidsTotal(s)),
      h("div", { class: "barre" }, bouton("bp-gauche", "←", () => appliquer(B.deplacerBaie(projet(), b.id, -1)), { title: U.gauche, "aria-label": U.gauche }), bouton("bp-droite", "→", () => appliquer(B.deplacerBaie(projet(), b.id, 1)), { title: U.droite, "aria-label": U.droite }),
        bouton("bp-dupliquer", U.dupliquer, dupliquer), bouton("bp-modele", U.modele, () => creer(b, true)), bouton("bp-supprimer", U.supprimer, supprimerSelection, { class: "danger" })),
      blocControles(p, [b.id]),
      h("h3", null, U.contenu), h("div", { class: "rk-contenu" }, B.montagesDe(p, b.id).sort((x, y) => y.u - x.u).map(m =>
        h("button", { class: "lien", onclick: () => selectionner(m.id) }, "U" + m.u + " · " + B.gabarit(p, ctx.base(), m).nom + (m.face === "arriere" ? " (" + T().arriere.toLowerCase() + ")" : "")))),
      h("h3", null, U.cotes), h("p", { class: "aide" }, T().dimensions(c)),
      h("div", { class: "champs2" }, champ(C.norme, choix("bp-norme", b.norme, T().normes, (v) => modif({ norme: v }))), champ(C.genre, choix("bp-genre", b.genre, T().genres, (v) => modif({ genre: v }))),
        champ(C.u, num("bp-u", b.u, (v) => modif({ u: v }), { min: "1", max: "100", step: "1" })), b.norme === "autre" ? [cote("panneau"), cote("pas")] : null, COTES.map(cote)),
      h("label", { class: "imp-client" }, h("input", { type: "checkbox", id: "bp-arriere", checked: !!b.arriere, onchange: (e) => modif({ arriere: e.target.checked }) }), C.arriere)));
  }
  // Change de baie : première place libre de l'autre baie.
  function versBaie(m, id){
    const p = projet(), d = { id: m.id, baie: id, u: B.premierePlace(p, ctx.base(), { id: m.id, baie: id }) };
    if(d.u === null){ statut(T().plusDePlace(B.baie(p, id).nom), "err"); panneau(); return; }
    const r = B.placer(p, ctx.base(), d);
    pousser(r.projet || r);
  }
  // Connecteurs de la base, ceux du genre de bandeau d'abord.
  function choixConnecteur(k, f){
    const l = (ctx.base().connecteurs || []).slice().sort((a, b) => tri(a.nom, b.nom)), elec = (c) => /^(iec|schuko|powercon|p17)/.test(c.id);
    const s = h("select", { id: "mp-connecteur", onchange: (e) => f(e.target.value) }, h("option", { value: "" }, T().panneau.connecteurVide),
      l.filter(c => elec(c) === (k.genre === "prises")).concat(l.filter(c => elec(c) !== (k.genre === "prises"))).map(c => h("option", { value: c.id }, c.nom)));
    if(k.connecteur && !l.some(c => c.id === k.connecteur)) s.append(h("option", { value: k.connecteur }, k.connecteur));
    s.value = k.connecteur || "";
    return s;
  }
  function panneauMontage(z, p, m){
    const U = T().panneau, b = B.baie(p, m.baie), g = B.gabarit(p, ctx.base(), m), k = B.connectique(p, m), noms = {}, prof = Math.round(g.profondeur);
    const modif = (champs) => pousser(B.modifierMontage(projet(), ctx.base(), m.id, champs));
    for(const x of p.baies) noms[x.id] = x.nom;
    z.append(h("h2", null, m.accessoire ? U.accessoire : U.materiel), h("div", { class: "corps" },
      m.accessoire ? [champ(U.type, choix("mp-type", m.accessoire, T().accessoires, (v) => modif({ accessoire: v }))), champ(U.nom, texteCourt("mp-nom", m.nom, (v) => modif({ nom: v })))]
        : h("p", { class: "rk-nom" }, h("strong", null, g.nom), g.detail ? h("span", null, " " + g.detail) : null),
      m.aVerifier ? h("div", { class: "raisons" }, U.hauteurDouteuse, " ", h("button", { id: "mp-sur", onclick: () => modif({ aVerifier: null }) }, U.confirmer)) : null,
      h("div", { class: "champs2" }, champ(U.dansBaie, choix("mp-baie", m.baie, noms, (v) => versBaie(m, v))), champ(U.face, choix("mp-face", m.face, T().faces, (v) => modif({ face: v }))),
        champ(U.position, num("mp-u", m.u, (v) => modif({ u: v }), { min: "1", max: b.u, step: "1" })), champ(U.hauteur, num("mp-haut", m.haut, (v) => modif({ haut: v, aVerifier: null }), { min: "1", step: "1" })),
        champ(U.largeur, num("mp-largeur", m.largeur, (v) => modif({ largeur: v }), { placeholder: g.pleine ? U.largeurVide : "≈ " + Math.round(g.largeur) })),
        champ(U.profondeur, num("mp-profondeur", m.profondeur, (v) => modif({ profondeur: v }), { placeholder: g.estimes.includes("profondeur") ? U.estime(prof) : "≈ " + prof })),
        g.pleine ? null : champ(U.decalage, num("mp-decalage", m.decalage, (v) => modif({ decalage: v })), U.decalageAide),
        champ(U.poids, num("mp-poids", m.poids, (v) => modif({ poids: v }), { placeholder: g.poids ? "≈ " + g.poids : U.inconnu }))),
      k ? [h("h3", null, U.bandeau[k.genre]), h("div", { class: "champs2", id: "mp-bandeau" },
        champ(U.nombre, num("mp-nombre", k.nombre, (v) => modif({ nombre: v }), { min: "1", max: B.NOMBRE_MAX, step: "1", readonly: k.fixe }), k.fixe ? U.nombreFixe : null),
        champ(U.rangees, num("mp-rangees", k.rangees, (v) => modif({ rangees: v }), { min: "1", max: B.RANGEES_MAX, step: "1" })),
        champ(U.connecteur, choixConnecteur(k, (v) => modif({ connecteur: v }))),
        k.genre === "prises" ? champ(U.interrupteur, choix("mp-interrupteur", k.interrupteur || "", T().interrupteurs, (v) => modif({ interrupteur: v }))) : null)] : null,
      h("div", { class: "barre" }, m.appareil ? h("button", { id: "mp-voir", onclick: () => ctx.voirAppareil(m.appareil) }, U.voir) : null, h("button", { class: "danger", id: "mp-retirer", onclick: supprimerSelection }, U.retirer)),
      blocControles(p, [b.id])));
  }
  function panneau(){
    const z = $("rkProprietes"), p = projet(), haut = z.scrollTop, m = S.sel && B.montage(p, S.sel), b = S.sel && B.baie(p, S.sel);
    const actif = document.activeElement && z.contains(document.activeElement) ? document.activeElement.id : "";
    z.textContent = "";
    if(m) panneauMontage(z, p, m);
    else if(b) panneauBaie(z, p, b);
    else{
      z.append(h("div", { class: "placeholder" }, T().panneau.aucun));
      if((p.baies || []).length) z.append(h("h2", null, T().panneau.baies), h("div", { class: "corps" },
        h("div", { class: "rk-contenu" }, p.baies.map(x => h("button", { class: "lien", onclick: () => { selectionner(x.id); cadrerBaie(x.id); } }, x.nom + (x.groupe ? " (" + x.groupe + ")" : "")))), blocControles(p, p.baies.map(x => x.id))));
    }
    z.scrollTop = haut;
    if(actif && $(actif)) $(actif).focus();
  }

  // ---- gestes --------------------------------------------------------------------------------------------
  // Aperçu du dépôt : rectangle vert (place libre) ou rouge. e : résultat d'envisager(), ou null.
  function fantome(e){
    for(const x of svg.querySelectorAll(".b-fantome")) x.remove();
    if(!e) return;
    const r = R.rectangle(e.vise.bloc.cotes, e.vise.v, e.m, B.gabarit(e.p, ctx.base(), e.m));
    R.el("rect", { class: "b-fantome" + (e.code ? " refuse" : ""), x: r.x, y: r.y, width: Math.max(4, r.l), height: r.h, rx: 2 }, monde);
  }
  // Montage envisagé sous le pointeur. vise : R.viser() ; prise : {u, x} du point saisi (unités au-dessus du bas, mm depuis
  // la gauche) ; vueDepart : vue où le matériel a été saisi (y rester ne change pas sa face ; null : dépôt depuis une liste).
  function envisager(p, d, vise, prise, vueDepart){
    if(!vise) return null;
    const m0 = B.esquisse(p, ctx.base(), Object.assign({}, d, { baie: vise.baie }));
    if(!m0) return null;
    const c = vise.bloc.cotes, cible = { baie: vise.baie }, g = B.gabarit(p, ctx.base(), m0, vise.bloc.baie);
    cible.u = Math.max(1, Math.min(c.u - m0.haut + 1, vise.u - (prise ? prise.u : Math.floor((m0.haut - 1) / 2))));
    if(vise.vue !== vueDepart) cible.face = vise.bloc.baie.arriere ? vise.face : "avant";
    if(!g.pleine && vise.x !== null){
      const dos = (vise.vue === "face") !== ((cible.face || m0.face) === "avant"), gauche = vise.x - (prise && prise.x !== null ? prise.x : g.largeur / 2);
      cible.decalage = Math.round(Math.max(0, Math.min(c.ouverture - g.largeur, (dos ? c.panneau - gauche - g.largeur : gauche) - (c.panneau - c.ouverture) / 2)));
    }
    const m = Object.assign({}, m0, cible), dec = B.decalageLibre(p, ctx.base(), m, m.id);
    if(dec !== null) m.decalage = dec;
    return { p, d: Object.assign({}, d, cible, { decalage: m.decalage }), m, vise, code: dec === null ? B.conflit(p, ctx.base(), m, m.id) : null };
  }
  function surBas(e){
    if(e.button !== 0 && e.button !== 1) return;
    svg.focus({ preventScroll: true });
    const t = e.target.closest("[data-montage]"), b = e.target.closest(".b-baie"), w = versMonde(e.clientX, e.clientY);
    try{ svg.setPointerCapture(e.pointerId); }catch(x){ /* pointeur simulé */ }
    const g = S.geste = { x: e.clientX, y: e.clientY, x0: S.vue.x, y0: S.vue.y, bouge: false, fond: b ? b.dataset.baie : null };
    if(!t || e.button !== 0 || S.espace) return;
    const m = B.montage(projet(), t.dataset.montage), v = R.viser(plan, w.x, w.y);
    if(!m || !v) return;
    const r = R.rectangle(v.bloc.cotes, v.v, m, B.gabarit(projet(), ctx.base(), m));
    g.montage = m.id; g.vue = v.vue; g.prise = { u: v.u - m.u, x: v.x === null ? null : w.x - r.x };
  }
  function surBouge(e){
    const g = S.geste;
    if(!g || (!g.bouge && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4)) return;
    g.bouge = true;
    if(g.montage){
      const w = versMonde(e.clientX, e.clientY);
      g.envisage = envisager(projet(), { id: g.montage }, R.viser(plan, w.x, w.y), g.prise, g.vue);
      fantome(g.envisage);
    }else{ S.vue.x = g.x0 + e.clientX - g.x; S.vue.y = g.y0 + e.clientY - g.y; vue(); }
  }
  function surHaut(){
    const g = S.geste; S.geste = null;
    if(!g) return;
    fantome(null);
    if(!g.bouge){ selectionner(g.montage || g.fond); return; }
    if(!g.montage || !g.envisage) return;
    if(g.envisage.code){ refuser(g.envisage.code); return; }
    const r = B.placer(projet(), ctx.base(), g.envisage.d);
    if(appliquer(r.code ? r : r.projet, r.id)) annoncer(r.id);
  }
  function surSurvolDepot(e){
    const g = S.glisse;
    if(!g) return;
    if(!g.modele){
      const w = versMonde(e.clientX, e.clientY);
      g.envisage = g.code ? null : envisager(g.p, g.d, R.viser(plan, w.x, w.y), null, null);
      fantome(g.envisage);
      if(!g.envisage) return;
    }
    e.preventDefault(); e.dataTransfer.dropEffect = "copy";
  }
  function surDepot(e){
    const g = S.glisse; S.glisse = null; fantome(null);
    if(!g) return;
    e.preventDefault(); e.stopPropagation();
    if(g.modele){ ajouterBaie(g.modele); return; }
    if(!g.envisage) return;
    if(g.envisage.code){ refuser(g.envisage.code); return; }
    const v = g.envisage.d;
    monter(g.source, { baie: v.baie, u: v.u, face: v.face, decalage: v.decalage });
  }
  function surMolette(e){
    e.preventDefault();
    const r = svg.getBoundingClientRect(), k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? r.height : 1;
    if(e.ctrlKey || e.metaKey) return zoomer(S.vue.z * Math.exp(-e.deltaY * k * 0.0015), e.clientX - r.left, e.clientY - r.top);
    if(e.shiftKey && !e.deltaX) S.vue.x -= e.deltaY * k; else{ S.vue.x -= e.deltaX * k; S.vue.y -= e.deltaY * k; }
    vue();
  }
  // Touches propres à l'onglet (Ctrl+Z, Ctrl+S… restent à l'éditeur). Renvoie true si la touche est prise.
  function touche(e){
    const k = e.key, libre = [svg, document.body, document.documentElement].includes(e.target);
    if((e.ctrlKey || e.metaKey) && k.toLowerCase() === "d"){ e.preventDefault(); dupliquer(); return true; }
    if(e.ctrlKey || e.metaKey || e.altKey) return false;
    if(k === "Escape"){ if(S.geste) abandonner(); else selectionner(null); return true; }
    if(!libre) return false;
    if(k === "Delete" || k === "Backspace"){ if(supprimerSelection()) e.preventDefault(); return true; }
    if(k === "ArrowUp" || k === "ArrowDown"){ if(decaler(k === "ArrowUp" ? 1 : -1)) e.preventDefault(); return true; }
    if(k === " "){ S.espace = true; e.preventDefault(); return true; }
    return false;
  }
  function abandonner(){ if(S.geste){ S.geste = null; fantome(null); } }

  function basculerVue(v){
    const l = R.VUES.filter(x => x === v ? !S.vues.includes(v) : S.vues.includes(x));
    if(!l.length) return;   // il reste toujours une vue
    S.vues = l; dessiner(); toutAfficher();
  }

  function init(c){
    ctx = c; svg = $("dessinRack"); monde = R.el("g", { class: "b-monde" }, svg);
    svg.setAttribute("aria-label", T().feuille);
    for(const v of R.VUES){ const b = $("vue-" + v); b.textContent = T().vues[v]; b.title = T().vuesAide[v]; b.addEventListener("click", () => basculerVue(v)); }
    for(const o of ["materiel", "modeles"]){ const b = $("rkOnglet-" + o); b.textContent = T().onglets[o]; b.addEventListener("click", () => { S.onglet = o; listes(); }); }
    $("rkCherche").placeholder = T().rechercheMat; $("rkCherche").setAttribute("aria-label", T().rechercheMat);
    $("rkCherche").addEventListener("input", (e) => { S.recherche = e.target.value; listeMateriel(); });
    $("rkAideMat").textContent = T().aideMat; $("rkAideRack").textContent = T().aideRack;
    $("rkCreer").textContent = T().creer; $("rkCreer").addEventListener("click", () => creer());
    const filtre = (id, tous, liste, k) => h("select", { id, "aria-label": tous, onchange: (e) => { S[k] = e.target.value; listeModeles(); } }, h("option", { value: "" }, tous), Object.keys(liste).map(v => h("option", { value: v }, liste[v])));
    $("rkFiltres").append(h("input", { type: "text", id: "rkChercheRack", placeholder: T().rechercheRack, "aria-label": T().rechercheRack, oninput: (e) => { S.rechercheRack = e.target.value; listeModeles(); } }),
      filtre("rkNorme", T().tousNormes, T().normes, "norme"), filtre("rkGenre", T().tousGenres, T().genres, "genre"));
    $("rackVide").append(h("strong", null, T().videTitre), h("span", null, T().videAide));
    svg.addEventListener("pointerdown", surBas); svg.addEventListener("pointermove", surBouge); svg.addEventListener("pointerup", surHaut);
    svg.addEventListener("pointercancel", abandonner); svg.addEventListener("wheel", surMolette, { passive: false });
    const f = $("feuilleRack");
    f.addEventListener("dragover", surSurvolDepot); f.addEventListener("drop", surDepot); f.addEventListener("dragleave", (e) => { if(!f.contains(e.relatedTarget)) fantome(null); });
    document.addEventListener("keyup", (e) => { if(e.key === " ") S.espace = false; });
    window.addEventListener("blur", () => { S.espace = false; });
    window.addEventListener("resize", () => { if(S.aCadrer && !$("espaceRack").hidden) toutAfficher(); });
  }
  RBW.editeurBaies = { etat: () => S, init, rafraichir, zoomer, zoom: () => S.vue.z, toutAfficher, touche, abandonner, selectionner, ajouterBaie, monter, monterAuto,
    supprimerSelection, dupliquer, creer, basculerVue, plan: () => plan };
})(window.RBW);

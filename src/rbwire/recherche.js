"use strict";
// Équipement absent de la base : recherche dans le navigateur, lecture de la page ou de la fiche PDF choisie (CB.fiche), relecture, puis
// enregistrement dans la base de l'utilisateur, « à vérifier ». Seuls la marque et le modèle partent dans la recherche.
// RBTools fournit RBW.recherche.hote = {lirePage(adresse) -> {url, type: "pdf" | "html", octets}} ; sans lui, on dépose le PDF ou on colle le texte.
window.RBW = window.RBW || {};
(function(RBW){
  const T = () => RBW.TXT.ui.ficheWeb;
  const MOTEUR = "https://duckduckgo.com/?q=";
  const adresseRecherche = (marque, modele) => MOTEUR + encodeURIComponent([marque, modele, "specifications connectors"].filter(Boolean).join(" "));

  // Enregistre la fiche dans la base personnelle. Renvoie true si c'est fait.
  function garder(e){
    const st = RBW.fichiers.stockageNavigateur();
    if(!st) return false;
    const d = CB.chargerPersoDetail(st);
    if(d.etat === "erreur-lecture" || (d.etat === "illisible" && !d.sauvegarde)) return false;
    return !CB.enregistrerPerso(st, CB.enregistrer(d.perso, "appareils", e));
  }
  // ctx : {base(), rechargerBase()} ; demande : {marque, modele, categorie}. Renvoie l'id de la fiche, ou null.
  async function ouvrir(ctx, demande){
    const { h, modale } = RBW.panneaux, t = T(), base = ctx.base(), R = RBW.recherche, d = demande || {};
    let source = "", ports = [];
    const aide = h("p", { id: "rechEtat", class: "aide", role: "status" }, t.depart);
    const dire = (m, cls) => { aide.textContent = m; aide.className = "aide " + (cls || ""); };
    const texte = (id, v, attrs) => h("input", Object.assign({ type: "text", id, value: v || "" }, attrs || {}));
    const marque = texte("rechMarque", d.marque, { list: "rechMarques" }), modele = texte("rechModele", d.modele), categorie = h("select", { id: "rechCategorie" }, h("option", { value: "" }, t.choisirCategorie), base.categories.map(c => h("option", { value: c.id, selected: c.id === d.categorie }, c.nom)));
    const marques = h("datalist", { id: "rechMarques" }, [...new Set(base.appareils.map(a => a.marque).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map(m => h("option", { value: m })));
    const num = (id, max) => h("input", { type: "number", id, min: 0, max, step: "any" }), mesures = { u: num("rechU", 60), largeur: num("rechLargeur", 5000), profondeur: num("rechProfondeur", 5000), poids: num("rechPoids", 5000) };
    const champ = (l, c) => h("label", null, l, c);
    const corpsPorts = h("tbody", { id: "rechPorts" }), nomsSignaux = new Map(base.signaux.map(s => [s.id, s.nom]));
    function rendrePorts(){
      corpsPorts.replaceChildren(...ports.map((p, i) => {
        const signaux = h("td", { class: "signaux" }, p.signaux.map(s => nomsSignaux.get(s) || s).join(", "));
        return h("tr", null,
          h("td", null, h("input", { type: "text", value: p.nom, "aria-label": t.port, oninput: (e) => { p.nom = e.target.value; } })),
          h("td", null, h("input", { type: "number", min: 1, max: 512, value: p.nombre, "aria-label": t.nombre, oninput: (e) => { p.nombre = Math.max(1, Math.min(512, Math.round(Number(e.target.value)) || 1)); } })),
          h("td", null, h("select", { "aria-label": t.connecteur, onchange: (e) => { p.connecteur = e.target.value; p.signaux = []; signaux.textContent = ""; } }, base.connecteurs.map(c => h("option", { value: c.id, selected: c.id === p.connecteur }, c.nom)))),
          h("td", null, h("select", { "aria-label": t.sens, onchange: (e) => { p.sens = e.target.value; } }, ["in", "out", "io"].map(s => h("option", { value: s, selected: s === p.sens }, t.sensNoms[s])))),
          signaux, h("td", null, h("button", { title: t.retirer, "aria-label": t.retirer + " : " + p.nom, onclick: () => { ports.splice(i, 1); rendrePorts(); } }, "×")));
      }));
    }
    function remplir(lignes, adresse){
      const r = CB.fiche.lire(lignes, modele.value);
      let n = 0;
      for(const k of Object.keys(mesures)) if(r[k] !== undefined){ mesures[k].value = r[k]; n++; }
      const connus = new Set(base.connecteurs.map(c => c.id));
      const lus = r.ports.filter(p => connus.has(p.connecteur)).map(p => Object.assign({}, p, { signaux: p.signaux.filter(s => nomsSignaux.has(s)) }));
      if(lus.length) ports = lus;
      if(adresse && (lus.length || n)) source = adresse;
      rendrePorts();
      if(!lus.length && !n) dire(t.rien, "err");
      else dire(t.lu(lus.reduce((s, p) => s + p.nombre, 0), n), lus.length ? "ok" : "");
      return lus.length + n;
    }
    let tour = 0;
    async function lire(travail, adresse){
      const moi = ++tour;
      dire(t.lecture);
      try{ const l = await travail(); if(moi === tour && corps.isConnected) remplir(l.lignes || l, l.adresse || adresse); }
      catch(e){ if(moi === tour) dire((RBW.TXT.ui.devis.erreurs[e && e.code]) || (e && e.message) || t.rien, "err"); }
    }
    const adresse = texte("rechAdresse", "", { placeholder: t.adresseExemple, onkeydown: (e) => { if(e.key === "Enter"){ e.preventDefault(); lirePage(); } } });
    const lirePage = () => { const a = adresse.value.trim(); if(a) return lire(async () => { const p = await R.hote.lirePage(a); return { lignes: p.type === "pdf" ? CB.fiche.lignesPdf(p.octets) : CB.fiche.lignesHtml(new TextDecoder().decode(p.octets)), adresse: p.url }; }); };
    const fichier = h("input", { type: "file", accept: ".pdf", hidden: true, id: "rechFichier", onchange: () => { const f = fichier.files[0]; if(f) lire(async () => CB.fiche.lignesPdf(await f.arrayBuffer()), ""); fichier.value = ""; } });
    const zone = h("textarea", { id: "rechTexte", rows: 4, placeholder: t.collerExemple });
    const chercher = () => { if(!modele.value.trim()){ dire(t.sansModele, "err"); modele.focus(); return; } window.open(adresseRecherche(marque.value.trim(), modele.value.trim()), "_blank", "noopener"); dire(t.ouverte); adresse.focus(); };
    const corps = h("div", { id: "rechCorps" }, marques,
      h("div", { class: "rech-ligne" }, champ(t.marque, marque), champ(t.modele, modele), champ(t.categorie, categorie), h("button", { id: "rechChercher", class: "primaire", onclick: chercher }, t.chercher)),
      R.hote && R.hote.lirePage ? h("div", { class: "rech-ligne" }, h("label", { class: "large" }, t.adresse, adresse), h("button", { id: "rechLire", onclick: lirePage }, t.lire)) : null,
      h("details", { open: !(R.hote && R.hote.lirePage) }, h("summary", null, t.autrement), h("div", { class: "rech-ligne" }, h("button", { onclick: () => fichier.click() }, t.pdf), fichier), h("label", null, t.coller, zone), h("button", { id: "rechLireTexte", onclick: () => lire(async () => CB.fiche.lignesTexte(zone.value), "") }, t.lireTexte)),
      aide, h("div", { class: "rech-ligne mesures" }, champ(t.u, mesures.u), champ(t.largeur, mesures.largeur), champ(t.profondeur, mesures.profondeur), champ(t.poids, mesures.poids)),
      h("div", { class: "rech-ports" }, h("table", null, h("thead", null, h("tr", null, [t.port, t.nombre, t.connecteur, t.sens, t.signaux, ""].map(x => h("th", null, x)))), corpsPorts)),
      h("button", { id: "rechPortPlus", onclick: () => { ports.push({ nom: "Port", nombre: 1, connecteur: "bnc", signaux: [], sens: "io" }); rendrePorts(); } }, t.ajouterPort), h("p", { class: "aide" }, t.relire));
    for(;;){
      const ok = await modale(t.titre, corps, [{ texte: RBW.TXT.ui.annulerBouton, valeur: false, annuler: true }, { texte: t.enregistrer, valeur: true, primaire: true }]);
      if(ok !== true){ tour++; return null; }
      const m = modele.value.trim(), mq = marque.value.trim();
      if(!m || !mq){ dire(t.sansModele, "err"); continue; }
      if(!categorie.value){ dire(t.sansCategorie, "err"); continue; }
      const cle = (a, b) => CB.slug(a) + " " + CB.slug(b), deja = ctx.base().appareils.find(a => cle(a.marque, a.modele) === cle(mq, m));
      if(deja) return deja.id;
      const infos = { marque: mq, modele: m, categorie: categorie.value, source, ports };
      for(const k of Object.keys(mesures)) if(mesures[k].value !== "" && Number(mesures[k].value) >= 0) infos[k] = Number(mesures[k].value);
      const r = CB.fiche.element(ctx.base(), infos);
      if(!r.element){ dire(t.refus, "err"); continue; }
      if(!garder(r.element)){ dire(t.stockage, "err"); continue; }
      ctx.rechargerBase();
      return r.element.id;
    }
  }
  RBW.recherche = { hote: null, ouvrir, adresseRecherche };
})(window.RBW);

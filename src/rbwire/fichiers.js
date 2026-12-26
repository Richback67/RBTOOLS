"use strict";
// Fichiers RBWire : enregistrer / ouvrir un fichier .json, copie automatique du projet en cours dans le navigateur.
// Le fichier .json fait foi ; la copie automatique ne sert qu'à reprendre un travail interrompu (décision 8).
// Intégration à l'hôte RBTools (plus tard, comme /api/save et /api/open d'app.html) : renseigner RBW.fichiers.hote =
// { enregistrer(nom, contenu, type) -> Promise<{nom}|null>, ouvrir() -> Promise<{nom, texte}|null> }. C'est le seul point à remplacer.
// contenu : texte (projet .json, export .svg) ou Blob (export .png) ; type : {mime, ext, description} (absent : projet .json).
window.RBW = window.RBW || {};
(function(RBW){
  const CLE = "rbtools.rbwire.encours", FORMAT_COPIE = "rbtools.rbwire.encours";
  const TYPES = () => [{ description: RBW.TXT.ui.fichiers.typeFichier, accept: { "application/json": [".json"] } }];
  const typesDe = (type) => type && type.ext && type.ext !== ".json" ? [{ description: type.description || type.ext, accept: { [type.mime]: [type.ext] } }] : TYPES();
  const F = { hote: null };

  // « <titre du show ou projet> - RBWire.json » (ext : autre extension, ex. ".svg"), sans caractère interdit dans un
  // nom de fichier Windows.
  function nomFichier(projet, ext){
    const c = projet && projet.cartouche, t = c && typeof c.titreShow === "string" ? c.titreShow : "";
    const propre = t.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 120);
    return (propre || "projet") + " - RBWire" + (typeof ext === "string" ? ext : ".json");
  }

  // Téléchargement (Blob + a[download]) : fonctionne partout, y compris depuis file://.
  function telecharger(nom, contenu, type){
    const b = contenu instanceof Blob ? contenu : new Blob([contenu], { type: (type && type.mime) || "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = nom;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 30000);   // laisser le temps au téléchargement (gros PNG)
    return { nom, telecharge: true };
  }

  // Enregistre le texte : hôte RBTools, sinon fenêtre « Enregistrer sous » du navigateur (File System Access),
  // sinon téléchargement. Renvoie {nom} ou null si l'utilisateur a renoncé. Une écriture impossible lève une Error.
  // type (facultatif, exports) : {mime, ext, description} ; texte peut alors être un Blob.
  async function enregistrer(nom, texte, type){
    if(F.hote && typeof F.hote.enregistrer === "function") return F.hote.enregistrer(nom, texte, type);
    if(typeof window.showSaveFilePicker === "function"){
      let poignee = null;
      try{ poignee = await window.showSaveFilePicker({ suggestedName: nom, types: typesDe(type) }); }
      catch(e){ if(e && e.name === "AbortError") return null; poignee = null; /* refusé (cadre, politique) : téléchargement */ }
      if(poignee){
        const w = await poignee.createWritable();
        await w.write(texte); await w.close();
        return { nom: poignee.name || nom };
      }
    }
    return telecharger(nom, texte, type);
  }

  // Lit un objet File (sélecteur, glisser-déposer) : {nom, texte}.
  function lire(fichier){
    if(fichier && typeof fichier.text === "function") return fichier.text().then(texte => ({ nom: fichier.name, texte }));
    return new Promise((ok, ko) => {
      const r = new FileReader();
      r.onload = () => ok({ nom: fichier.name, texte: String(r.result) });
      r.onerror = () => ko(r.error || new Error("lecture"));
      r.readAsText(fichier, "utf-8");
    });
  }
  function parChamp(){
    return new Promise((ok, ko) => {
      const i = document.createElement("input");
      i.type = "file"; i.accept = ".json,application/json"; i.style.display = "none";
      const fin = () => setTimeout(() => i.remove(), 0);
      i.addEventListener("change", () => { const f = i.files && i.files[0]; fin(); if(!f){ ok(null); return; } lire(f).then(ok, ko); });
      i.addEventListener("cancel", () => { fin(); ok(null); });
      document.body.appendChild(i);
      i.click();
    });
  }
  // Choix d'un fichier à ouvrir : hôte, sinon sélecteur du navigateur, sinon <input type=file>. {nom, texte} ou null.
  async function ouvrir(){
    if(F.hote && typeof F.hote.ouvrir === "function") return F.hote.ouvrir();
    if(typeof window.showOpenFilePicker === "function"){
      try{
        const [p] = await window.showOpenFilePicker({ types: TYPES(), multiple: false });
        return lire(await p.getFile());
      }catch(e){ if(e && e.name === "AbortError") return null; /* refusé : champ fichier classique */ }
    }
    return parChamp();
  }

  // ---- copie automatique ---------------------------------------------------------------------------
  const estQuota = (e) => !!e && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22 || e.code === 1014);

  // Écrit le projet sous la clé CLE. infos (facultatif) : {nom: fichier d'origine, modifie: modifications non enregistrées}.
  // Renvoie "ok" | "stockage-plein" | "stockage-indisponible", sans jamais lever d'exception.
  function autosauver(stockage, projet, infos){
    if(!stockage || typeof stockage.setItem !== "function") return "stockage-indisponible";
    let texte;
    try{
      const i = infos || {};
      texte = JSON.stringify({ format: FORMAT_COPIE, date: new Date().toISOString(), nom: typeof i.nom === "string" ? i.nom : null, modifie: i.modifie !== false, projet });
    }catch(e){ return "stockage-indisponible"; }
    try{ stockage.setItem(CLE, texte); return "ok"; }
    catch(e){ return estQuota(e) ? "stockage-plein" : "stockage-indisponible"; }
  }

  // Copie automatique lisible : {projet, date, nom, modifie} ou null (absente, illisible, pas un projet RBWire).
  // Une copie illisible n'est jamais effacée ici.
  function infosReprise(stockage){
    let texte = null;
    try{ texte = stockage && typeof stockage.getItem === "function" ? stockage.getItem(CLE) : null; }catch(e){ return null; }
    if(typeof texte !== "string" || !texte) return null;
    let o;
    try{ o = CB.lireJson(texte); }catch(e){ return null; }
    if(!o || typeof o !== "object" || o.format !== FORMAT_COPIE || !o.projet || typeof o.projet !== "object") return null;
    let r;
    try{ r = RBW.projet.ouvrir(JSON.stringify(o.projet)); }catch(e){ return null; }
    if(!r || !r.projet) return null;
    return { projet: r.projet, date: typeof o.date === "string" ? o.date : null, nom: typeof o.nom === "string" ? o.nom : null, modifie: o.modifie !== false };
  }
  function reprise(stockage){ const i = infosReprise(stockage); return i ? i.projet : null; }

  // Accès protégé à localStorage (désactivé, mode privé strict, file:// selon le navigateur) : null si indisponible.
  function stockageNavigateur(){
    try{ const s = window.localStorage; s.getItem(CLE); return s; }catch(e){ return null; }
  }

  Object.assign(F, { CLE, nomFichier, enregistrer, ouvrir, lire, telecharger, autosauver, reprise, infosReprise, stockageNavigateur });
  RBW.fichiers = F;
})(window.RBW);

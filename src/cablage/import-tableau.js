"use strict";
// Un tableau (CB.tableur) devient des fiches d'appareils ou de racks. Fonctions pures ; les avis sont des codes traduits par l'éditeur.
// Une ligne = une fiche. Les ports d'un appareil : colonnes port / nombre / connecteur / signaux / sens ; les lignes suivantes
// sans marque ni modèle (ou avec les mêmes) ajoutent des ports à la même fiche.
window.CB = window.CB || {};
(function(CB){
  const MM_PAR_U = 44.45;
  // Champs reconnus et titres de colonne acceptés (comparés sans accents, majuscules ni ponctuation).
  const CHAMPS = {
    appareils: {
      marque: ["marque", "fabricant", "constructeur", "brand", "manufacturer", "make", "vendor"],
      modele: ["modele", "model", "designation", "reference", "ref", "nom", "name", "produit", "product", "equipement", "equipment", "appareil", "device", "materiel", "article", "item", "part number"],
      categorie: ["categorie", "category", "type", "famille", "family", "genre"],
      u: ["u", "hauteur u", "nombre u", "nb u", "taille u", "ru", "rack units", "height u", "rack u", "unites", "u height"],
      hauteur: ["hauteur", "height", "h"], largeur: ["largeur", "width", "l", "w"], profondeur: ["profondeur", "depth", "p", "d"],
      poids: ["poids", "weight", "masse"],
      source: ["source", "url", "lien", "link", "site", "fiche", "datasheet"],
      port: ["port", "ports", "nom port", "port name", "connexion", "entree sortie"],
      nombre: ["nombre", "nb", "nombre ports", "nb ports", "quantite ports", "count", "port count"],
      connecteur: ["connecteur", "connectique", "connector", "prise", "plug"],
      signaux: ["signaux", "signal", "signals", "format"],
      sens: ["sens", "direction", "in out", "e s", "io"],
      cote: ["place", "cote", "side", "position"]
    },
    racks: {
      nom: ["nom", "name", "modele", "model", "designation", "reference", "rack", "baie"], marque: ["marque", "fabricant", "constructeur", "brand", "manufacturer"],
      norme: ["norme", "largeur normalisee", "standard", "format", "pouces", "inches"], genre: ["type", "genre", "type rack", "categorie", "category", "kind"],
      u: ["u", "hauteur u", "hauteur utile", "nombre u", "nb u", "ru", "rack units", "height u", "unites"],
      largeur: ["largeur", "largeur exterieure", "width", "outer width", "l", "w"], hauteur: ["hauteur", "hauteur exterieure", "height", "outer height", "h"],
      profondeur: ["profondeur", "profondeur exterieure", "depth", "outer depth", "p", "d"], profondeurUtile: ["profondeur utile", "usable depth", "mounting depth"],
      poids: ["poids", "poids a vide", "weight"], chargeMax: ["charge", "charge maximale", "charge max", "max load", "load"],
      arriere: ["montants arriere", "arriere", "rear rails", "rear"], source: ["source", "url", "lien", "link"]
    }
  };
  const REQUIS = { appareils: "modele", racks: "nom" };
  const NOMBRES = ["u", "hauteur", "largeur", "profondeur", "profondeurUtile", "poids", "chargeMax", "nombre"];
  const s = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
  const cle = (v) => CB.slug(v).replace(/-/g, " ");
  // Titre sans son unité : « Poids (kg) » -> poids.
  const titre = (v) => cle(s(v).replace(/[([][^)\]]*[)\]]/g, " ")).replace(/ (mm|cm|kg|g|en)$/, "");
  const unite = (v) => { const m = /(?:^|[^a-z])(mm|cm|m|kg|g|lbs?|in|inch|inches|pouces)\W*$/i.exec(s(v)); return m ? m[1].toLowerCase() : ""; };
  const FACTEUR = { cm: 10, m: 1000, g: 0.001, lb: 0.45359, lbs: 0.45359, in: 25.4, inch: 25.4, inches: 25.4, pouces: 25.4 };

  // « 1 234,5 mm », « 2U », « 1,234.5 » -> nombre, ou null.
  function nombre(v, u){
    if(typeof v === "number") return Number.isFinite(v) ? v * (FACTEUR[u] || 1) : null;
    const t = s(v).replace(/[\s  ']/g, ""), m = /-?\d[\d.,]*/.exec(t);
    if(!m) return null;
    let n = m[0].replace(/[.,]$/, "");
    const p = n.lastIndexOf("."), q = n.lastIndexOf(",");
    if(p >= 0 && q >= 0) n = p > q ? n.replace(/,/g, "") : n.replace(/\./g, "").replace(",", ".");
    else n = n.replace(",", ".");
    const x = Number(n), suite = unite(t.slice(m.index + m[0].length));
    return Number.isFinite(x) ? x * (FACTEUR[suite || u] || 1) : null;
  }
  const oui = (v) => /^(oui|yes|o|y|x|1|vrai|true)$/i.test(s(v));

  // Ligne de titres (parmi les 15 premières) et colonne de chaque champ : {entete, colonnes: {champ: index}}.
  // entete vaut -1 si aucun titre n'est reconnu : toutes les lignes sont des données, à associer à la main.
  function reconnaitre(lignes, type){
    const champs = CHAMPS[type];
    let choix = { entete: -1, colonnes: {} }, note = 0;
    lignes.slice(0, 15).forEach((l, i) => {
      const colonnes = {}, pris = new Set(), titres = l.map(titre);
      for(const f of Object.keys(champs)) for(const a of champs[f]){
        const c = titres.findIndex((t, j) => t === a && !pris.has(j) && !(f === "hauteur" && /\bu\b/.test(cle(l[j]))));
        if(c >= 0){ colonnes[f] = c; pris.add(c); break; }
      }
      // « Hauteur (U) » : l'unité entre parenthèses décide
      if(colonnes.u === undefined){ const c = l.findIndex((t, j) => !pris.has(j) && /\(\s*R?U\s*\)/i.test(s(t))); if(c >= 0) colonnes.u = c; }
      const n = Object.keys(colonnes).length;
      if(n > note && (n >= 2 || colonnes[REQUIS[type]] !== undefined)){ note = n; choix = { entete: i, colonnes }; }
    });
    return choix;
  }

  // Élément d'une liste {id, nom} qui correspond au texte : id ou nom exact, mots identiques, puis nom qui commence pareil, puis contenu.
  function trouver(liste, texte){
    const t = cle(texte), colle = t.replace(/ /g, "");
    if(!t) return null;
    const mots = (x) => x.split(" ").sort().join(" "), l = (liste || []).map(o => ({ o, id: cle(o.id), nom: titre(o.nom), plein: cle(o.nom) }));
    const court = (r) => r.sort((a, b) => a.plein.length - b.plein.length)[0];
    for(const x of l.slice()){ const fr = CB.NOMS_FR && CB.NOMS_FR.get(x.o.nom); if(fr) l.push({ o: x.o, id: x.id, nom: titre(fr), plein: cle(fr) }); }   // interface en anglais : noms français reconnus aussi
    const r = l.find(x => x.id === t || x.nom === t || x.plein === t) || l.find(x => x.id.replace(/ /g, "") === colle || x.plein.replace(/ /g, "") === colle)
      || l.find(x => mots(x.id) === mots(t) || mots(x.plein) === mots(t)) || court(l.filter(x => x.plein.startsWith(t + " "))) || (t.length >= 4 ? court(l.filter(x => (" " + x.plein + " ").includes(" " + t + " "))) : null);
    return r ? r.o : null;
  }
  const ALIAS_CATEGORIES = { ampli: "amplificateur", amplifier: "amplificateur", speaker: "enceinte", "haut parleur": "enceinte", ecran: "moniteur", display: "moniteur", monitor: "moniteur", projector: "projecteur-video", videoprojecteur: "projecteur-video",
    switcher: "melangeur", mixer: "melangeur", regie: "melangeur", router: "routeur", matrice: "matrice-video", grille: "matrice-video", recorder: "enregistreur", player: "enregistreur", converter: "convertisseur", "media server": "serveur-media", serveur: "serveur-media",
    "console son": "console-audio", "console lumiere": "console-lumiere", "lighting console": "console-lumiere", "audio console": "console-audio", stage: "stagebox", micro: "micro-hf", hf: "micro-hf", microphone: "micro-hf", ups: "onduleur", pdu: "distribution-electrique", wifi: "point-acces", dimmer: "gradateur", scaler: "processeur-led", intercom: "station-intercom", controller: "controleur" };
  const ALIAS_CONNECTEURS = { hdmi: "hdmi-a", sdi: "bnc", jack: "jack-6-35-trs", "mini jack": "mini-jack-3-5-trs", speakon: "speakon-nl4", lc: "fibre-lc", sc: "fibre-sc", st: "fibre-st", fibre: "fibre-lc", c13: "iec-c13", c14: "iec-c14", c19: "iec-c19", c20: "iec-c20", iec: "iec-c14",
    true1: "powercon-true1", ethernet: "rj45", "cat6": "rj45", "cat5": "rj45", dp: "displayport", dvi: "dvi-d", vga: "vga-hd15", usb: "usb-a", opticalcon: "opticalcon-duo", cinch: "rca", "p17 32 tri": "p17-32a-tri", "p17 16 tri": "p17-16a-tri", "p17 32": "p17-32a-mono", "p17 16": "p17-16a-mono", prise: "schuko", secteur: "schuko" };
  const ALIAS_SIGNAUX = { "3g": "sdi-3g", "6g": "sdi-6g", "12g": "sdi-12g", hd: "sdi-hd", sd: "sdi-sd", sdi: "sdi-3g", hdmi: "hdmi-2-0", ethernet: "eth-1g", gigabit: "eth-1g", "1g": "eth-1g", "10g": "eth-10g", aes: "aes3", ligne: "audio-ligne-sym", micro: "audio-micro", "line": "audio-ligne-sym", avb: "milan-avb", dp: "dp-1-2", displayport: "dp-1-2" };
  const parAlias = (liste, alias, t) => { const id = alias[cle(t)]; return (id && (liste || []).find(o => o.id === id)) || null; };
  function connecteur(base, t, sens){
    const k = cle(t), entree = sens === "in";
    if(/^xlr( ?3)?$/.test(k)) t = entree ? "xlr3-f" : "xlr3-m";
    else if(/^xlr ?[45]$/.test(k)) t = "xlr" + k.slice(-1) + (entree ? "-f" : "-m");
    else if(k === "powercon") t = entree ? "powercon-bleu" : "powercon-gris";
    return parAlias(base.connecteurs, ALIAS_CONNECTEURS, t) || trouver(base.connecteurs, t);
  }
  const signal = (base, t) => parAlias(base.signaux, ALIAS_SIGNAUX, t) || trouver(base.signaux, t);
  function sensDe(v, nom){
    const t = cle(v);
    if(/^(in|input|entree|entrees|e|inputs)$/.test(t)) return "in";
    if(/^(out|output|sortie|sorties|s|outputs)$/.test(t)) return "out";
    if(t) return "io";
    const n = " " + cle(nom) + " ";
    return / (in|input|entree|entrees) /.test(n) ? "in" : / (out|output|sortie|sorties|pgm|aux) /.test(n) ? "out" : "io";
  }
  const coteDe = (v) => { const t = cle(v); return /^(b|bas|bottom|dessous)$/.test(t) ? "b" : /^(g|gauche|left)$/.test(t) ? "g" : /^(d|droite|right)$/.test(t) ? "d" : undefined; };

  function norme(v){
    const t = cle(v);
    if(CB.NORMES_RACK[s(v)]) return s(v);
    return !t || /19/.test(t) ? "19p" : /etsi/.test(t) ? "etsi" : /ocp|open/.test(t) ? "ocp" : /23/.test(t) ? "23p" : /10/.test(t) ? "10p" : /21/.test(t) ? "etsi" : "autre";
  }
  function genre(v){
    const t = cle(v);
    return CB.GENRES_RACK.includes(t) ? t : /flight|fly|case|valise/.test(t) ? "flight" : /mural|wall/.test(t) ? "mural" : /ouvert|open|chassis|frame/.test(t) ? "ouvert" : /meuble|desk|regie/.test(t) ? "meuble" : /baie|armoire|cabinet|enclosure/.test(t) ? "baie" : "autre";
  }

  // Convertit les lignes. opts : {type, entete, colonnes, categorie: id par défaut, mode: "garder" | "completer", idAppareil(marque, modele)}.
  // Renvoie {elements: fiches à enregistrer, nouveaux, completes, gardes, avis: [{ligne (1 = première), code, valeur?, nom?}]}.
  function convertir(base, lignes, opts){
    const { type, colonnes, entete } = opts, avis = [], fiches = new Map(), titres = entete >= 0 ? lignes[entete] || [] : [];
    const brut = (l, f) => colonnes[f] === undefined || colonnes[f] === null ? "" : l[colonnes[f]] === undefined ? "" : l[colonnes[f]];
    const nb = (l, f) => { const v = brut(l, f); if(v === "") return null; const n = nombre(v, unite(s(titres[colonnes[f]]).replace(/[)\]\s]+$/, ""))); return n !== null && n >= 0 ? Math.round(n * 1000) / 1000 : null; };
    const marques = [...new Set((base.appareils || []).map(a => a.marque).filter(Boolean))].sort((a, b) => b.length - a.length);
    const existants = new Map((base[type] || []).map(o => [cle(type === "appareils" ? (o.marque || "") + " " + (o.modele || "") : o.nom), o]));
    const ids = new Map((base[type] || []).map(o => [o.id, o]));
    let cour = null;
    lignes.forEach((l, i) => {
      if(i <= entete || !l.some(c => s(c) !== "")) return;
      const note = (code, valeur) => avis.push({ ligne: i + 1, code, valeur: valeur === undefined ? undefined : s(valeur), nom: cour ? cour.nomAffiche : undefined });
      const nomL = s(brut(l, REQUIS[type]));
      if(type === "racks"){
        cour = null;
        if(!nomL){ note("nom-manquant"); return; }
        const r = { id: CB.slug(nomL), nom: nomL, norme: norme(brut(l, "norme")), genre: genre(brut(l, "genre")), arriere: colonnes.arriere === undefined ? true : oui(brut(l, "arriere")), verifie: true };
        for(const k of ["marque", "source"]) if(s(brut(l, k))) r[k] = s(brut(l, k));
        for(const k of ["u", "largeur", "hauteur", "profondeur", "profondeurUtile", "poids", "chargeMax"]){ const v = nb(l, k); if(v) r[k] = v; }
        ajouter(r, i, { nomAffiche: nomL });
        return;
      }
      if(nomL){
        let marque = s(brut(l, "marque")), modele = nomL, douteux = false;
        const connue = marques.find(m => cle(m) === cle(marque)) || (!marque && marques.find(m => (cle(modele) + " ").startsWith(cle(m) + " ") && cle(modele) !== cle(m)));
        if(connue){ if(!marque && modele.slice(0, connue.length).toLowerCase() === connue.toLowerCase()) modele = modele.slice(connue.length).trim() || modele; marque = connue; }
        if(!marque){ marque = CB.LANG === "en" ? "Generic" : "Générique"; douteux = true; }
        const k = cle(marque + " " + modele);
        if(!cour || cour.cle !== k){
          const deja = fiches.get(k);
          if(deja) cour = deja;
          else{
            const texteCat = s(brut(l, "categorie")), cat = texteCat && (parAlias(base.categories, ALIAS_CATEGORIES, texteCat) || trouver(base.categories, texteCat));
            const e = { id: opts.idAppareil(marque, modele), marque, modele, categorie: cat ? cat.id : opts.categorie || "", ports: [] };
            cour = null;
            const c = ajouter(e, i, { cle: k, nomAffiche: marque + " " + modele });
            if(texteCat && !cat){ note("categorie-devinee", texteCat); douteux = true; }
            c.sansCategorie = !cat;
            if(s(brut(l, "source"))) e.source = s(brut(l, "source"));
            for(const f of ["u", "largeur", "profondeur", "poids"]){ const v = nb(l, f); if(v !== null && (v || f === "u")) e[f] = v; }
            const h = nb(l, "hauteur");
            if(e.u === undefined && h && h >= 30){ const n = Math.round(h / MM_PAR_U); if(n && Math.abs(h - n * MM_PAR_U) < 6) e.u = n; }
            e.verifie = !douteux && !!cat;
          }
        }
      }else if(!cour){ note("nom-manquant"); return; }
      ports(l, note);
    });
    function ajouter(e, i, o){
      const c = Object.assign({ e, ligne: i + 1, cle: cle(e.nom || "") }, o);
      if(type === "racks" && fiches.has(c.cle)){ avis.push({ ligne: i + 1, code: "doublon", nom: c.nomAffiche }); return c; }
      fiches.set(c.cle, c);
      cour = c;
      return c;
    }
    function ports(l, note){
      const nom = s(brut(l, "port")), texteC = s(brut(l, "connecteur")), texteS = s(brut(l, "signaux"));
      if(!nom && !texteC) return;
      const sens = sensDe(brut(l, "sens"), nom), c = connecteur(base, texteC || nom, sens);
      if(!c){ note("connecteur-inconnu", texteC || nom); return; }
      const signaux = [];
      for(const t of texteS.split(/[,;/|+\n]/).map(s).filter(Boolean)){ const x = signal(base, t); if(!x) note("signal-inconnu", t); else if(!signaux.includes(x.id)) signaux.push(x.id); }
      const n = Math.min(512, Math.max(1, Math.round(nb(l, "nombre") || 1))), modele = { connecteur: c.id, signaux, sens }, cote = coteDe(brut(l, "cote"));
      if(cote) modele.cote = cote;
      const liste = cour.e.ports, pris = new Set(liste.map(q => q.id)), debut = nom || c.nom.replace(/ \(.*/, "");
      for(const q of n === 1 ? [Object.assign({ id: CB.slug(debut) || "port", nom: debut }, modele)] : CB.serie(debut, n, 1, modele)){
        const racine = q.id;
        for(let k = 2; pris.has(q.id); k++) q.id = racine + "-" + k;
        pris.add(q.id); liste.push(q);
      }
    }
    const r = { elements: [], nouveaux: 0, completes: 0, gardes: 0, avis };
    const utilises = new Set();
    for(const c of fiches.values()){
      let e = c.e;
      const ancien = existants.get(c.cle) || ids.get(e.id);
      if(ancien && opts.mode !== "completer"){ r.gardes++; continue; }
      if(ancien){
        const f = Object.assign({}, e);
        delete f.verifie;
        if(f.ports && !f.ports.length) delete f.ports;
        if(c.sansCategorie) delete f.categorie;
        if(colonnes.arriere === undefined) delete f.arriere;
        if(colonnes.norme === undefined) delete f.norme;
        if(colonnes.genre === undefined) delete f.genre;
        e = Object.assign(JSON.parse(JSON.stringify(ancien)), f, { id: ancien.id });
        delete e._etat;
        if(f.u !== undefined) delete e.uAVerifier;
      }else{ const racine = e.id; for(let k = 2; utilises.has(e.id); k++) e.id = racine + "-" + k; }
      const codes = CB.valider(base, type, e);
      if(codes.length){ avis.push({ ligne: c.ligne, code: codes[0], nom: c.nomAffiche, refuse: true }); continue; }
      utilises.add(e.id);
      r.elements.push(e);
      if(ancien) r.completes++; else r.nouveaux++;
    }
    avis.sort((a, b) => a.ligne - b.ligne);
    return r;
  }

  // Modèle de tableau à remplir (séparateur de la langue et en-tête UTF-8 : s'ouvre d'un double-clic dans Excel).
  function modele(type, titres, exemples){
    const sep = CB.LANG === "en" ? "," : ";", c = (v) => /[;,"\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
    return "﻿" + [titres].concat(exemples).map(l => l.map(c).join(sep)).join("\r\n") + "\r\n";
  }
  CB.tableau = { CHAMPS, REQUIS, NOMBRES, reconnaitre, convertir, nombre, modele };
})(window.CB);

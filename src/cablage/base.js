"use strict";
// Moteur de la base d'équipements Câblage : fonctions pures exposées sur window.CB.
// Les messages sont des codes ; l'éditeur les traduit en phrases.
window.CB = window.CB || {};
(function(CB){
  // Lecture d'un JSON venu d'un fichier, d'une page ou du presse-papiers : les clés qui atteignent le prototype des objets sont écartées.
  CB.lireJson = (texte) => JSON.parse(texte, function(k, v){ return k === "__proto__" || k === "constructor" || k === "prototype" ? undefined : v; });
  CB.TYPES = ["appareils", "connecteurs", "signaux", "categories", "cables", "racks"];
  CB.DOMAINES = ["video", "audio", "reseau", "intercom", "lumiere", "electrique", "controle"];
  CB.FAMILLES = ["sdi", "hdmi", "dp", "audio-analog", "aes", "dante", "madi", "avb", "ethernet", "fibre-video", "dmx",
    "intercom-2w", "intercom-4w", "alim-230", "alim-dc", "timecode", "genlock", "usb", "serie", "vga"];
  CB.SENS = ["in", "out", "io"];
  // Racks : largeurs normalisées (mm) : `panneau` = largeur des façades, `ouverture` = passage entre montants, `pas` = hauteur
  // d'une unité. « autre » : panneau et pas donnés par la fiche.
  CB.NORMES_RACK = {
    "19p": { panneau: 482.6, ouverture: 450, pas: 44.45 }, "10p": { panneau: 254, ouverture: 222, pas: 44.45 },
    "23p": { panneau: 584.2, ouverture: 552, pas: 44.45 }, etsi: { panneau: 535, ouverture: 500, pas: 25 },
    ocp: { panneau: 537, ouverture: 528, pas: 48 }, autre: { panneau: 482.6, ouverture: 450, pas: 44.45 }
  };
  CB.GENRES_RACK = ["flight", "meuble", "baie", "ouvert", "mural", "autre"];
  // Cotes complètes d'un rack (mm) : valeurs de la fiche, sinon déduites (liste `deduites`).
  CB.cotesRack = function(r){
    r = r || {};
    const n = CB.NORMES_RACK[r.norme] || CB.NORMES_RACK["19p"], deduites = [];
    const bon = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
    const val = (k, defaut) => { if(bon(r[k])) return r[k]; deduites.push(k); return Math.round(defaut); };
    const libre = r.norme === "autre";
    const panneau = libre && bon(r.panneau) ? r.panneau : n.panneau, pas = libre && bon(r.pas) ? r.pas : n.pas;
    const ouverture = libre && bon(r.panneau) ? Math.max(panneau * 0.5, panneau - 32.6) : n.ouverture;
    const u = Math.min(100, Math.max(1, Math.round(bon(r.u) ? r.u : 1))), utileH = u * pas;
    const largeur = Math.max(panneau, val("largeur", panneau + (r.genre === "ouvert" ? 0 : 80)));
    const hauteur = Math.max(utileH, val("hauteur", utileH + (r.genre === "baie" ? 150 : 70)));
    const profondeur = val("profondeur", r.genre === "baie" ? 800 : 600);
    const profondeurUtile = Math.min(profondeur, val("profondeurUtile", r.arriere ? profondeur - Math.min(120, profondeur * 0.2) : profondeur * 0.9));
    return { panneau, ouverture, pas, u, utileH, largeur, hauteur, profondeur, profondeurUtile, deduites };
  };

  const RE_REF = /^[a-z0-9]+(-[a-z0-9]+)*$/;      // kebab-case
  const RE_APPAREIL = /^[a-z0-9.-]+$/;            // marque.modele-en-kebab
  const uValide = (u) => Number.isInteger(u) && u >= 1 && u <= 100;

  // Contrôle l'intégrité d'une origine ; renvoie la liste des problèmes (vide si tout va bien).
  // Format d'un problème : "<id fautif>: <code>[: <détail>]".
  CB.verifierOrigine = function(origine){
    const p = [];
    if(origine && origine.racks === undefined) origine = Object.assign({}, origine, { racks: [] });   // facultatif
    const tab = (t) => Array.isArray(origine && origine[t]) ? origine[t] : null;
    for(const t of CB.TYPES) if(!tab(t)) p.push("origine: structure-invalide: " + t);
    if(p.length) return p;

    const ids = {};
    for(const t of CB.TYPES){
      ids[t] = new Set();
      for(const o of origine[t]){
        if(!o || typeof o.id !== "string" || !o.id){ p.push("?: id-manquant: " + t); continue; }
        if(ids[t].has(o.id)) p.push(o.id + ": id-double");
        ids[t].add(o.id);
        if(!(t === "appareils" ? RE_APPAREIL : RE_REF).test(o.id)) p.push(o.id + ": id-invalide");
        if(typeof o.nom !== "string" && t !== "appareils") p.push(o.id + ": nom-manquant");
      }
    }
    // Éléments nuls déjà signalés ci-dessus : on les écarte pour la suite.
    const nettoie = (l) => l.filter(o => o && typeof o === "object");
    origine = Object.assign({}, origine);
    for(const t of CB.TYPES) origine[t] = nettoie(origine[t]);
    for(const k of origine.connecteurs){
      for(const b of k.accepte || []){
        const o = origine.connecteurs.find(q => q.id === b);
        if(!o) p.push(k.id + ": accepte-inconnu: " + b);
        else if(!(o.accepte || []).includes(k.id)) p.push(k.id + ": accepte-asymetrique: " + b);
      }
    }
    for(const s of origine.signaux){
      if(!CB.FAMILLES.includes(s.famille)) p.push(s.id + ": famille-invalide: " + s.famille);
      if(typeof s.niveau !== "number" || !(s.niveau >= 0)) p.push(s.id + ": niveau-invalide");
    }
    for(const c of origine.categories)
      if(!CB.DOMAINES.includes(c.domaine)) p.push(c.id + ": domaine-invalide: " + c.domaine);

    for(const r of origine.racks){
      if(!CB.NORMES_RACK[r.norme]) p.push(r.id + ": norme-invalide: " + r.norme);
      if(!CB.GENRES_RACK.includes(r.genre)) p.push(r.id + ": genre-invalide: " + r.genre);
      if(!uValide(r.u)) p.push(r.id + ": u-invalide: " + r.u);
    }

    for(const a of origine.appareils){
      if(!ids.categories.has(a.categorie)) p.push(a.id + ": categorie-inconnue: " + a.categorie);
      const vus = new Set();
      for(const port of nettoie(a.ports || [])){
        if(vus.has(port.id)) p.push(a.id + ": port-double: " + port.id);
        vus.add(port.id);
        if(!ids.connecteurs.has(port.connecteur)) p.push(a.id + ": connecteur-inconnu: " + port.connecteur);
        for(const s of port.signaux || [])
          if(!ids.signaux.has(s)) p.push(a.id + ": signal-inconnu: " + s);
        if(!CB.SENS.includes(port.sens)) p.push(a.id + ": sens-invalide: " + port.sens);
      }
    }
    for(const c of origine.cables){
      for(const k of ["connecteurA", "connecteurB"])
        if(!ids.connecteurs.has(c[k])) p.push(c.id + ": connecteur-inconnu: " + c[k]);
      for(const s of c.signaux || [])
        if(!ids.signaux.has(s)) p.push(c.id + ": signal-inconnu: " + s);
    }
    return p;
  };

  // ---------------------------------------------------------------------------
  // Modifications perso. Toutes les fonctions sont pures : elles ne modifient jamais
  // leurs arguments et renvoient de nouveaux objets.
  // ---------------------------------------------------------------------------
  const CLE_STOCKAGE = "rbtools.cablage.db.v1";
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const estObjet = (o) => !!o && typeof o === "object" && !Array.isArray(o);
  const liste = (o, t) => (estObjet(o) && Array.isArray(o[t])) ? o[t].filter(estObjet) : [];

  // Id en kebab-case : sans accents, \u00ab + \u00bb devient le mot \u00ab plus \u00bb (PoE+ -> poe-plus, SFP+ 1 -> sfp-plus-1).
  // Les fichiers de donn\u00e9es appliquent la m\u00eame r\u00e8gle (R15) : ids fournis et ids propos\u00e9s par l'\u00e9diteur concordent.
  CB.slug = function(texte){
    return String(texte == null ? "" : texte).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  };

  // Id d'une fiche d'appareil : préfixe de la marque, tiré des fiches fournies (Blackmagic Design -> blackmagic, d&b audiotechnik -> db…), puis modèle.
  let prefixes = null;
  CB.prefixeMarque = function(marque){
    if(!prefixes){
      const compte = new Map();
      for(const a of (window.CB_ORIGINE && window.CB_ORIGINE.appareils) || []){
        if(typeof a.marque !== "string" || typeof a.id !== "string" || a.id.indexOf(".") < 1) continue;
        const cle = CB.slug(a.marque), pre = a.id.slice(0, a.id.indexOf(".")), m = compte.get(cle) || new Map();
        m.set(pre, (m.get(pre) || 0) + 1); compte.set(cle, m);
      }
      prefixes = new Map([...compte].map(([cle, m]) => [cle, [...m].sort((x, y) => y[1] - x[1])[0][0]]));
    }
    const s = CB.slug(marque || "");
    return prefixes.get(s) || s;
  };
  CB.idAppareil = function(marque, modele){
    const m = CB.prefixeMarque(marque), mo = CB.slug(modele || "");
    return m && mo ? m + "." + mo : m || mo;
  };

  // Perso : { version:1, elements:{type:[objets]}, supprimes:{type:[ids]} }.
  // Clé facultative `modifies:{type:[ids]}` : ids de fiches fournies que l'utilisateur a
  // modifiées (sert à garder l'état `modifie` si la fiche fournie disparaît d'une mise à jour).
  CB.persoVide = function(){
    const p = { version: 1, elements: {}, supprimes: {} };
    for(const t of CB.TYPES){ p.elements[t] = []; p.supprimes[t] = []; }
    return p;
  };

  // Normalise un objet lu (ou copié) en perso complet ; null si la structure est inutilisable.
  function normaliser(brut){
    if(!estObjet(brut) || brut.version !== 1 || !estObjet(brut.elements) || !estObjet(brut.supprimes)) return null;
    const p = CB.persoVide();
    for(const t of CB.TYPES){
      p.elements[t] = clone(liste(brut.elements, t).filter(o => typeof o.id === "string"));
      p.supprimes[t] = Array.isArray(brut.supprimes[t]) ? brut.supprimes[t].filter(i => typeof i === "string") : [];
    }
    if(estObjet(brut.modifies)){
      p.modifies = {};
      for(const t of CB.TYPES)
        if(Array.isArray(brut.modifies[t]) && brut.modifies[t].length) p.modifies[t] = brut.modifies[t].filter(i => typeof i === "string");
    }
    return p;
  }

  // Lecture du perso stocké, avec son état :
  //   { perso, etat: 'ok' | 'vide' | 'illisible' | 'erreur-lecture', sauvegarde: clé | null }.
  // 'illisible' (JSON abîmé, version ≠ 1, structure inutilisable) : le texte brut est d'abord copié sous
  // CLE_STOCKAGE + ".illisible" (jamais écrasée : si elle existe, suffixe horodaté), puis on repart d'un perso vide.
  // `sauvegarde` vaut null si cette copie a échoué : l'appelant ne doit alors pas écraser la clé principale.
  CB.chargerPersoDetail = function(stockage){
    let brut;
    try{ brut = stockage.getItem(CLE_STOCKAGE); }
    catch(e){ return { perso: CB.persoVide(), etat: "erreur-lecture", sauvegarde: null }; }
    if(brut == null) return { perso: CB.persoVide(), etat: "vide", sauvegarde: null };
    let p = null;
    try{ p = normaliser(CB.lireJson(brut)); }catch(e){ p = null; }
    if(p) return { perso: p, etat: "ok", sauvegarde: null };
    let cle = CLE_STOCKAGE + ".illisible";
    try{
      if(stockage.getItem(cle) != null){
        const prefixe = cle + "." + new Date().toISOString().replace(/[:.]/g, "-");
        cle = prefixe;
        for(let n = 2; cle && stockage.getItem(cle) != null; n++) cle = n <= 100 ? prefixe + "-" + n : null;
      }
      if(!cle) return { perso: CB.persoVide(), etat: "illisible", sauvegarde: null };
      stockage.setItem(cle, brut);
      if(stockage.getItem(cle) !== String(brut)) cle = null;
    }catch(e){ cle = null; }
    return { perso: CB.persoVide(), etat: "illisible", sauvegarde: cle };
  };

  CB.chargerPerso = function(stockage){ return CB.chargerPersoDetail(stockage).perso; };

  CB.enregistrerPerso = function(stockage, perso){
    try{ stockage.setItem(CLE_STOCKAGE, JSON.stringify(perso)); return null; }
    catch(e){ return "stockage-plein"; }
  };

  CB.appliquer = function(origine, perso){
    const p = normaliser(perso) || CB.persoVide();
    const base = {};
    for(const t of CB.TYPES){
      const supp = new Set(p.supprimes[t]);
      const modifies = new Set((p.modifies && p.modifies[t]) || []);
      const perso_ = new Map(p.elements[t].map(o => [o.id, o]));
      const dejaVus = new Set();
      base[t] = [];
      for(const o of liste(origine, t)){
        dejaVus.add(o.id);
        if(supp.has(o.id)) continue;
        if(perso_.has(o.id)) base[t].push(Object.assign(clone(perso_.get(o.id)), { _etat: "modifie" }));
        else base[t].push(Object.assign(clone(o), { _etat: "fourni" }));
      }
      for(const o of p.elements[t]){
        if(dejaVus.has(o.id) || supp.has(o.id)) continue;
        base[t].push(Object.assign(clone(o), { _etat: modifies.has(o.id) ? "modifie" : "perso" }));
      }
    }
    return base;
  };

  CB.enregistrer = function(perso, type, element){
    if(!CB.TYPES.includes(type)) throw new Error("type-invalide");
    if(!estObjet(element) || typeof element.id !== "string" || !element.id) throw new Error("element-invalide");
    const p = normaliser(perso) || CB.persoVide();
    const e = clone(element);
    const etat = e._etat;
    delete e._etat;
    const i = p.elements[type].findIndex(o => o.id === e.id);
    if(i >= 0) p.elements[type][i] = e; else p.elements[type].push(e);
    p.supprimes[type] = p.supprimes[type].filter(x => x !== e.id);
    if(etat === "fourni" || etat === "modifie"){
      p.modifies = p.modifies || {};
      const l = p.modifies[type] || [];
      if(!l.includes(e.id)) l.push(e.id);
      p.modifies[type] = l;
    }
    return p;
  };

  // Ids des appareils et câbles qui emploient ce connecteur, ce signal ou cette catégorie.
  CB.utilisePar = function(base, type, id){
    const res = [];
    if(type === "connecteurs"){
      for(const a of liste(base, "appareils"))
        if(liste(a, "ports").some(p => p.connecteur === id)) res.push(a.id);
      for(const c of liste(base, "cables"))
        if(c.connecteurA === id || c.connecteurB === id) res.push(c.id);
    }else if(type === "signaux"){
      for(const a of liste(base, "appareils"))
        if(liste(a, "ports").some(p => Array.isArray(p.signaux) && p.signaux.includes(id))) res.push(a.id);
      for(const c of liste(base, "cables"))
        if(Array.isArray(c.signaux) && c.signaux.includes(id)) res.push(c.id);
    }else if(type === "categories"){
      for(const a of liste(base, "appareils")) if(a.categorie === id) res.push(a.id);
    }
    return res;
  };

  CB.supprimer = function(perso, base, type, id){
    if(CB.utilisePar(base, type, id).length) throw new Error("reference-utilisee");
    const p = normaliser(perso) || CB.persoVide();
    const el = liste(base, type).find(o => o.id === id);
    p.elements[type] = p.elements[type].filter(o => o.id !== id);
    if(p.modifies && p.modifies[type]) p.modifies[type] = p.modifies[type].filter(x => x !== id);
    // Une fiche purement perso est simplement retirée ; une fiche fournie est masquée.
    if((!el || el._etat !== "perso") && !p.supprimes[type].includes(id)) p.supprimes[type].push(id);
    return p;
  };

  CB.retablir = function(perso, type, id){
    const p = normaliser(perso) || CB.persoVide();
    p.elements[type] = p.elements[type].filter(o => o.id !== id);
    p.supprimes[type] = p.supprimes[type].filter(x => x !== id);
    if(p.modifies && p.modifies[type]) p.modifies[type] = p.modifies[type].filter(x => x !== id);
    return p;
  };

  CB.dupliquer = function(base, type, id){
    const el = liste(base, type).find(o => o.id === id);
    if(!el) throw new Error("element-inconnu");
    const pris = new Set(liste(base, type).map(o => o.id));
    let nouveau = id + "-copie", n = 2;
    while(pris.has(nouveau)) nouveau = id + "-copie-" + (n++);
    const c = clone(el);
    delete c._etat;
    c.id = nouveau;
    const champ = type === "appareils" ? "modele" : "nom";
    c[champ] = (typeof c[champ] === "string" ? c[champ] : id) + " (copie)";
    // Une copie n'est plus la fiche vérifiée : à vérifier, et la source de l'original ne la décrit pas.
    if(type === "appareils" || type === "racks"){ c.verifie = false; delete c.source; }
    return c;
  };

  // Série de ports : serie('SDI In', 4, 1, modele) -> sdi-in-1 ... sdi-in-4.
  CB.serie = function(prefixe, nb, debut, modele){
    const res = [];
    for(let i = 0; i < nb; i++){
      const n = debut + i;
      res.push(Object.assign({ id: CB.slug(prefixe) + "-" + n, nom: prefixe + " " + n }, clone(modele || {})));
    }
    return res;
  };

  const REQUIS = {
    appareils: ["id", "marque", "modele", "categorie"],
    connecteurs: ["id", "nom"],
    signaux: ["id", "nom", "famille"],
    categories: ["id", "nom", "domaine"],
    cables: ["id", "nom", "connecteurA", "connecteurB"],
    racks: ["id", "nom", "norme", "genre"]
  };

  // Renvoie des codes (jamais d'exception, même sur une entrée mal formée).
  CB.valider = function(base, type, element){
    const codes = [];
    const ajout = (c) => { if(!codes.includes(c)) codes.push(c); };
    if(!REQUIS[type]) return ["type-invalide"];
    if(!estObjet(element)) return ["element-invalide"];
    const vide = (v) => typeof v !== "string" || !v.trim();
    for(const ch of REQUIS[type]) if(vide(element[ch])) ajout("champ-requis:" + ch);
    if(!vide(element.id) && !(type === "appareils" ? RE_APPAREIL : RE_REF).test(element.id)) ajout("id-invalide");
    const existe = (t, i) => liste(base, t).some(o => o.id === i);
    const listeDe = (v) => Array.isArray(v) ? v : [];

    if(type === "connecteurs"){
      for(const b of listeDe(element.accepte)) if(!existe("connecteurs", b)) ajout("connecteur-inconnu");
    }else if(type === "signaux"){
      if(!vide(element.famille) && !CB.FAMILLES.includes(element.famille)) ajout("famille-invalide");
      if(typeof element.niveau !== "number" || !(element.niveau >= 0)) ajout("niveau-invalide");
    }else if(type === "categories"){
      if(!vide(element.domaine) && !CB.DOMAINES.includes(element.domaine)) ajout("domaine-invalide");
    }else if(type === "racks"){
      if(!vide(element.norme) && !CB.NORMES_RACK[element.norme]) ajout("norme-invalide");
      if(!vide(element.genre) && !CB.GENRES_RACK.includes(element.genre)) ajout("genre-invalide");
      if(!uValide(element.u)) ajout("u-invalide");
      else if(CB.NORMES_RACK[element.norme]){
        const c = CB.cotesRack(element), n = (k) => typeof element[k] === "number" && element[k] > 0;
        if(n("largeur") && element.largeur < Math.floor(c.panneau)) ajout("rack-largeur");
        if(n("hauteur") && element.hauteur < Math.floor(c.utileH)) ajout("rack-hauteur");
        if(n("profondeur") && n("profondeurUtile") && element.profondeurUtile > element.profondeur) ajout("rack-profondeur");
      }
    }else if(type === "cables"){
      for(const k of ["connecteurA", "connecteurB"])
        if(!vide(element[k]) && !existe("connecteurs", element[k])) ajout("connecteur-inconnu");
      for(const s of listeDe(element.signaux)) if(!existe("signaux", s)) ajout("signal-inconnu");
    }else{
      if(!vide(element.categorie) && !existe("categories", element.categorie)) ajout("categorie-inconnue");
      const vus = new Set();
      for(const port of listeDe(element.ports)){
        if(!estObjet(port)){ ajout("champ-requis:ports"); continue; }
        if(vide(port.id)) ajout("champ-requis:port");
        else if(vus.has(port.id)) ajout("port-double");
        else vus.add(port.id);
        if(!existe("connecteurs", port.connecteur)) ajout("connecteur-inconnu");
        for(const s of listeDe(port.signaux)) if(!existe("signaux", s)) ajout("signal-inconnu");
        if(!CB.SENS.includes(port.sens)) ajout("sens-invalide");
      }
    }
    return codes;
  };

  // Branchement d'une extrémité de câble sur une embase (R14) : chaque extrémité d'un câble nomme la fiche montée
  // sur le câble. Elle se branche sur l'embase `chassis` si celle-ci la liste dans `accepte` ; une embase sans
  // `accepte` ne reçoit que la fiche de même id (Schuko, P17, TRUE1, BNC…).
  CB.brancheSur = function(base, extremite, chassis){
    const k = liste(base, "connecteurs").find(c => c.id === chassis);
    return k && Array.isArray(k.accepte) ? k.accepte.includes(extremite) : extremite === chassis;
  };

  // Câbles du catalogue qui relient l'embase connA à l'embase connB (dans un sens ou dans l'autre).
  CB.cablesEntre = function(base, connA, connB){
    const b = (e, k) => CB.brancheSur(base, e, k);
    return liste(base, "cables").filter(c =>
      (b(c.connecteurA, connA) && b(c.connecteurB, connB)) || (b(c.connecteurB, connA) && b(c.connecteurA, connB)));
  };

  // Compatibilité d'une liaison portSource -> portDest.
  // Renvoie {etat:'ok'|'avertissement'|'incompatible', raisons:[codes]} sans jamais lever d'exception.
  // Codes, dans cet ordre stable : sens, famille, signal, debit, adaptateur.
  // Port nul / invalide : sens + famille. Signal inconnu : ignoré pour les familles (donc sans famille) ;
  // connecteur inconnu : repli sur l'égalité des ids.
  //
  // Sémantique (R12) : la liste `signaux` d'un port est une liste de CAPACITÉS (tout ce que le port sait émettre ou
  // recevoir). Sans 4e argument, la liaison est jugée sur ces capacités : un signal commun suffit pour « ok »
  // (une sortie 12G-SDI qui sait aussi sortir du 3G vers une entrée 3G : ok). Le signal réellement transporté se
  // vérifie au niveau de la liaison : avec `signal` (4e argument, facultatif), seul ce signal est jugé ; la source doit
  // le porter (sinon « signal »), la destination doit le porter ou porter un signal de la même famille (niveaux
  // comparés comme ci-dessous ; aucune famille commune : « famille »).
  // Niveaux dans une même famille : un niveau 0 (sans ordre) rend les signaux différents incomparables (« signal ») ;
  // sinon « debit » quand la source dépasse la destination. Alimentation (familles alim-*, R13) : la source est une
  // capacité, la destination une demande : « debit » seulement quand la source est INFÉRIEURE à la destination.
  // « adaptateur » : les deux embases ne s'apparient pas (accepte) ; pour une liaison d'alimentation, un câble du
  // catalogue entre les deux embases (CB.cablesEntre) suffit.
  CB.compatibilite = function(base, portSource, portDest, signal){
    const raisons = new Set();
    const src = estObjet(portSource) ? portSource : null;
    const dst = estObjet(portDest) ? portDest : null;
    if(!src || !dst){
      raisons.add("sens"); raisons.add("famille");
      return { etat: "incompatible", raisons: ["sens", "famille"] };
    }
    if(src.sens !== "out" && src.sens !== "io") raisons.add("sens");
    if(dst.sens !== "in" && dst.sens !== "io") raisons.add("sens");

    const tous = liste(base, "signaux");
    const ids = (p) => Array.isArray(p.signaux) ? p.signaux : [];
    const sigs = (l) => l.map(i => tous.find(s => s.id === i)).filter(Boolean);
    const sS = sigs(ids(src)), sD = sigs(ids(dst));
    const alim = (f) => typeof f === "string" && f.startsWith("alim-");
    let signalOk = true, famillesLien = [];
    // Meilleure famille : ok (3) > debit (2) > signal (1). paires : [[famille, signauxSource, signauxDest]].
    const juger = (paires) => {
      let meilleur = 0, retenues = [];
      for(const [f, a, b] of paires){
        const na = Math.max(...a.map(s => s.niveau)), nb = Math.max(...b.map(s => s.niveau));
        const note = ![...a, ...b].every(s => s.niveau > 0) ? 1 : (alim(f) ? na < nb : na > nb) ? 2 : 3;
        if(note > meilleur){ meilleur = note; retenues = [f]; } else if(note === meilleur) retenues.push(f);
      }
      famillesLien = retenues;
      if(meilleur === 1){ raisons.add("signal"); signalOk = false; }
      else if(meilleur === 2) raisons.add("debit");
    };
    if(signal !== undefined && signal !== null){
      const s = tous.find(x => x.id === signal);
      if(!s || !ids(src).includes(signal)){ raisons.add("signal"); signalOk = false; }
      else if(ids(dst).includes(signal)) famillesLien = [s.famille];
      else{
        const b = sD.filter(x => x.famille === s.famille);
        if(!b.length){ raisons.add("famille"); signalOk = false; }
        else juger([[s.famille, [s], b]]);
      }
    }else{
      const communs = ids(src).filter(i => ids(dst).includes(i));
      if(communs.length) famillesLien = sigs(communs).map(s => s.famille);
      else{
        const famillesD = new Set(sD.map(s => s.famille));
        const partagees = [...new Set(sS.map(s => s.famille))].filter(f => famillesD.has(f));
        if(!partagees.length){ raisons.add("famille"); signalOk = false; }
        else juger(partagees.map(f => [f, sS.filter(s => s.famille === f), sD.filter(s => s.famille === f)]));
      }
    }
    if(signalOk){
      const k = liste(base, "connecteurs").find(c => c.id === src.connecteur);
      let sansAdaptateur = k && Array.isArray(k.accepte) ? k.accepte.includes(dst.connecteur) : src.connecteur === dst.connecteur;
      if(!sansAdaptateur && famillesLien.length && famillesLien.every(alim))
        sansAdaptateur = CB.cablesEntre(base, src.connecteur, dst.connecteur).length > 0;
      if(!sansAdaptateur) raisons.add("adaptateur");
    }
    const ordre = ["sens", "famille", "signal", "debit", "adaptateur"];
    const res = ordre.filter(c => raisons.has(c));
    const grave = res.some(c => c === "sens" || c === "famille" || c === "signal");
    return { etat: grave ? "incompatible" : res.length ? "avertissement" : "ok", raisons: res };
  };
  // ---------------------------------------------------------------------------
  // Export / import. Le fichier : {format, version, date, elements, supprimes[, modifies]}.
  // ---------------------------------------------------------------------------
  const FORMAT_ECHANGE = "rbtools.cablage.db";

  CB.exporter = function(perso){
    const p = normaliser(perso) || CB.persoVide();
    for(const t of CB.TYPES) p.elements[t].forEach(o => { delete o._etat; });
    const sortie = { format: FORMAT_ECHANGE, version: 1, date: new Date().toISOString(), elements: p.elements, supprimes: p.supprimes };
    if(p.modifies && Object.keys(p.modifies).length) sortie.modifies = p.modifies;
    return JSON.stringify(sortie, null, 2);
  };

  // Forme d'un élément importé : champs connus du bon type quand ils sont présents (pas les références).
  const CHAINES = ["nom", "marque", "modele", "categorie", "famille", "domaine", "connecteurA", "connecteurB", "source", "norme", "genre"];
  const NOMBRES = ["u", "poids", "niveau", "longueur", "largeur", "hauteur", "profondeur", "profondeurUtile", "chargeMax", "panneau", "pas"];
  const listeChaines = (l) => Array.isArray(l) && l.every(i => typeof i === "string");
  function formeValide(o){
    if(!estObjet(o) || typeof o.id !== "string" || !o.id) return false;
    for(const k of CHAINES) if(k in o && typeof o[k] !== "string") return false;
    for(const k of NOMBRES) if(k in o && typeof o[k] !== "number") return false;
    if("verifie" in o && typeof o.verifie !== "boolean") return false;
    for(const k of ["accepte", "signaux"]) if(k in o && !listeChaines(o[k])) return false;
    if("ports" in o){
      if(!Array.isArray(o.ports)) return false;
      for(const p of o.ports){
        if(!estObjet(p) || typeof p.id !== "string") return false;
        for(const k of ["nom", "connecteur", "sens", "cote"]) if(k in p && typeof p[k] !== "string") return false;
        if("signaux" in p && !listeChaines(p.signaux)) return false;
      }
    }
    return true;
  }

  // Fusionne le fichier dans une copie du perso ; l'élément importé l'emporte (par type et id).
  // `ajoutes` : éléments dont l'id n'était pas dans les elements du perso (y compris ceux qui
  // étaient masqués par `supprimes` : les importer les rétablit). `remplaces` : id déjà présent.
  // `supprimes` et `modifies` du fichier sont ajoutés (union) ; un élément importé n'est jamais supprimé.
  // Les `supprimes` importés ne masquent jamais une fiche purement perso (id présent dans les elements du perso
  // et absent de `origine`, la base fournie ; sans `origine` : id du perso non marqué `modifies`).
  // `masques` : ids nouvellement ajoutés aux supprimes (avec `origine` : seulement ceux qui y existent). Sert d'aperçu : rien n'est enregistré ici.
  // Contrôle la forme (objet, id chaîne non vide, type connu, champs connus bien typés), pas les références.
  CB.importer = function(perso, texte, origine){
    let brut;
    try{ brut = CB.lireJson(texte); }catch(e){ throw new Error("json-invalide"); }
    if(!estObjet(brut) || brut.format !== FORMAT_ECHANGE || typeof brut.version !== "number" || !(brut.version >= 1))
      throw new Error("format-inconnu");
    if(brut.version > 1) throw new Error("version-future");
    if(brut.version !== 1) throw new Error("format-inconnu");
    if(!estObjet(brut.elements)) throw new Error("contenu-invalide");
    if(brut.supprimes !== undefined && !estObjet(brut.supprimes)) throw new Error("contenu-invalide");
    if(brut.modifies !== undefined && !estObjet(brut.modifies)) throw new Error("contenu-invalide");

    const idsValides = (l) => Array.isArray(l) && l.every(i => typeof i === "string" && i);
    for(const t of Object.keys(brut.elements)){
      const l = brut.elements[t];
      if(!CB.TYPES.includes(t) || !Array.isArray(l)) throw new Error("contenu-invalide");
      for(const o of l) if(!formeValide(o)) throw new Error("contenu-invalide");
    }
    for(const champ of ["supprimes", "modifies"])
      for(const t of Object.keys(brut[champ] || {}))
        if(!CB.TYPES.includes(t) || !idsValides(brut[champ][t])) throw new Error("contenu-invalide");

    const p = normaliser(perso) || CB.persoVide();
    let ajoutes = 0, remplaces = 0, masques = 0;
    for(const t of CB.TYPES){
      const union = (a, b) => a.concat(b.filter(i => !a.includes(i)));
      if(brut.modifies && brut.modifies[t] && brut.modifies[t].length){
        p.modifies = p.modifies || {};
        p.modifies[t] = union(p.modifies[t] || [], brut.modifies[t]);
      }
      const importes = new Set();
      for(const o of clone(brut.elements[t] || [])){
        delete o._etat;
        importes.add(o.id);
        const i = p.elements[t].findIndex(x => x.id === o.id);
        if(i >= 0){ p.elements[t][i] = o; remplaces++; }
        else{ p.elements[t].push(o); ajoutes++; }
        p.supprimes[t] = p.supprimes[t].filter(x => x !== o.id);
      }
      const fournis = estObjet(origine) ? new Set(liste(origine, t).map(o => o.id)) : null;
      const modifies = new Set((p.modifies && p.modifies[t]) || []);
      const purementPerso = (id) => p.elements[t].some(o => o.id === id) && (fournis ? !fournis.has(id) : !modifies.has(id));
      for(const id of (brut.supprimes && brut.supprimes[t]) || []){
        if(importes.has(id) || purementPerso(id) || p.supprimes[t].includes(id)) continue;
        p.supprimes[t].push(id);
        if(!fournis || fournis.has(id)) masques++;   // un id absent de la base fournie ne masque rien
      }
    }
    return { perso: p, ajoutes, remplaces, masques };
  };
})(window.CB);

"use strict";
// Import d'un projet d'un autre logiciel de synoptique (JSON) vers un projet RBWire. Fonctions pures : la source n'est jamais
// modifiée, rien n'est deviné en silence (déductions, pertes et ports non vérifiables vont dans le rapport),
// et aucune exception n'est levée (un code est renvoyé).
window.RBW = window.RBW || {};
(function(RBW){
  // Connecteur externe -> id de connecteur de la base. Une chaîne = correspondance directe ;
  // un objet {in, out, io} = genre choisi d'après le sens du port (XLR : entrée femelle, sortie mâle).
  const CONNECTEURS = {
    "bnc": "bnc", "hd-bnc": "hd-bnc", "rj45": "rj45", "ethercon": "ethercon", "hdmi": "hdmi-a", "displayport": "displayport",
    "usb-a": "usb-a", "usb-c": "usb-c", "iec": { in: "iec-c14", out: "iec-c13", io: "iec-c14" }, "lc": "fibre-lc", "sfp": "sfp", "db9": "db9", "db25": "db25",
    "rca": "rca", "trs-quarter": "jack-6-35-trs", "trs-eighth": "mini-jack-3-5-trs", "barrel": "dc-baril",
    "xlr-3": { in: "xlr3-f", out: "xlr3-m", io: "xlr3-f" },
    "xlr-4": { in: "xlr4-f", out: "xlr4-m", io: "xlr4-f" },
    "xlr-5": { in: "xlr5-f", out: "xlr5-m", io: "xlr5-f" },
    "powercon": { in: "powercon-bleu", out: "powercon-gris", io: "powercon-bleu" },
    "speakon": "speakon-nl4"
  };
  // Logiciel externe : ~144 px de large et ~9 px par ligne de port ; RBWire : 192 px et 16 px. Positions et tailles
  // absolues mises à l'échelle (x ×192/144, y ×16/9), consigné dans le rapport.
  const ECH_X = 192 / 144, ECH_Y = 16 / 9;
  // Connecteurs dont le choix dépend du signal : XLR-5 en DMX (convention de la base : entrée mâle, sortie femelle).
  const CONNECTEURS_DMX = { "xlr-5": { in: "dmx-xlr5-m", out: "dmx-xlr5-f", io: "dmx-xlr5-m" } };
  // Correspondances directes mais déduites quand même (consignées dans deduits).
  const CONSIGNES = ["hdmi", "speakon"];

  // Type de signal externe -> signaux de la base ; precision : le débit / la version n'est pas connu.
  const SIGNAUX = {
    "sdi": { ids: ["sdi-sd", "sdi-hd", "sdi-3g", "sdi-6g", "sdi-12g"], precision: true },
    "hdmi": { ids: ["hdmi-1-4", "hdmi-2-0"], precision: true },
    "displayport": { ids: ["dp-1-2", "dp-1-4"], precision: true },
    "ethernet": { ids: ["eth-100", "eth-1g"], precision: true },
    "analog-audio": { ids: ["audio-ligne-sym", "audio-ligne-asym", "audio-micro"], precision: true },
    "aes": { ids: ["aes3"], precision: false },
    "dante": { ids: ["eth-1g", "dante"], precision: false },
    "madi": { ids: ["madi-coax"], precision: false },
    "dmx": { ids: ["dmx512"], precision: false },
    "usb": { ids: ["usb-2", "usb-3-0"], precision: true },
    "rs422": { ids: ["serie-rs422"], precision: false },
    "rs232": { ids: ["serie-rs232"], precision: false },
    "gpio": { ids: ["gpio"], precision: false },
    "genlock": { ids: ["genlock-blackburst", "genlock-trilevel"], precision: true },
    "fiber": { ids: ["fibre-video-sm", "fibre-video-mm"], precision: true },
    "timecode": { ids: ["timecode-ltc"], precision: false }
  };

  // Connecteur déduit du type de signal quand le port n'en porte pas.
  const CONNECTEUR_PAR_SIGNAL = { sdi: "bnc", ethernet: "rj45", hdmi: "hdmi-a", usb: "usb-a" };
  const KEYS_PORT = ["id", "label", "signalType", "direction", "connectorType", "section", "networkConfig", "multiConnect", "frontConnectorType", "rearConnectorType"];
  const KEYS_NOEUD = ["id", "type", "position", "parentId", "data", "style", "width", "height"];
  const KEYS_DEVICE = ["label", "manufacturer", "modelNumber", "model", "ports", "shortName", "referenceUrl", "powerDrawW", "poeDrawW", "voltage",
    "weightKg", "heightMm", "widthMm", "depthMm", "category", "deviceType"];
  const KEYS_EDGE = ["id", "source", "target", "sourceHandle", "targetHandle", "data", "style"];
  const SENS = { input: "in", output: "out", bidirectional: "io" };
  const COTE = { in: "g", out: "d", io: "d", passage: "d" };
  const SUFFIXES = { "-in": null, "-out": null, "-front": "avant", "-rear": "arriere" };
  const CHAMPS_CONNUS = ["version", "name", "nodes", "edges", "customTemplates", "ownedGear", "printPaperId", "printOrientation",
    "titleBlock", "titleBlockLayout", "reportLayouts", "pages"];

  const objet = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const chaine = (v) => typeof v === "string" && v.trim() !== "";
  const nombre = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
  const tableau = (v) => Array.isArray(v) ? v : [];
  const Own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // Valeur présente mais inutilisable comme texte (ni absente, ni null, ni chaîne vide, ni texte).
  const illisible = (v) => v !== undefined && v !== null && !(typeof v === "string");

  function estExterne(obj){
    return objet(obj) && typeof obj.version === "number" && Array.isArray(obj.nodes) && Array.isArray(obj.edges);
  }

  // Clé de reconnaissance : minuscules, sans accents, ponctuation et espaces réduits ; « blackmagic design » -> « blackmagic ».
  function norm(s){
    let t = String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, " ").trim();
    t = t.replace(/^blackmagic design\b/, "blackmagic");
    return t;
  }
  const cleFiche = (marque, modele) => norm(marque) + "|" + norm(modele);

  function importerObjet(src, base){
    const rapport = { echelle: { x: ECH_X, y: ECH_Y }, appareils: 0, liaisons: 0, zones: 0, deduits: [], nonVerifiables: [], perdus: [], reconnus: [] };
    const projet = {
      format: "rbtools.rbwire", version: 1,
      cartouche: { titreShow: "", client: "", lieu: "", date: "", auteur: "", titreDessin: "", revision: "" },
      appareils: [], liaisons: [], zones: [], textes: [], baies: [], montages: [],
      compteurs: { appareils: 0, ports: 0, liaisons: 0, zones: 0, textes: 0 }
    };
    const perdu = (type, id, raison) => rapport.perdus.push({ type, id: id == null ? null : id, raison });
    // Pertes agrégées par clé : une entrée {type:"champ", id, raison, nombre, exemples} par clé non reprise.
    const agreg = new Map();
    const perte = (cle, raison, exemple) => {
      let e = agreg.get(cle);
      if(!e){ e = { type: "champ", id: cle, raison, nombre: 0, exemples: [] }; agreg.set(cle, e); }
      e.nombre++;
      if(exemple != null && e.exemples.length < 3 && !e.exemples.includes(exemple)) e.exemples.push(exemple);
    };
    const restes = (o, connus, prefixe, exemple) => { for(const k of Object.keys(o)) if(!connus.includes(k)) perte(prefixe + k, "non-repris", exemple); };

    // ---- nœuds : index, identifiants RBWire, position absolue ------------------------------------
    const noeuds = new Map();       // id externe -> nœud
    const idRbw = new Map();        // id externe -> id RBWire
    const aTraiter = [];
    for(const n of src.nodes){
      if(!objet(n) || !chaine(n.id)){ perdu("noeud", objet(n) && n.id != null ? String(n.id) : null, "noeud-illisible"); continue; }
      if(noeuds.has(n.id)){ perdu(String(n.type || "noeud"), n.id, "id-en-double"); continue; }
      if(n.type !== "room" && n.type !== "device"){ perdu(String(n.type || "noeud"), n.id, "type-noeud-inconnu"); continue; }
      noeuds.set(n.id, n);
      aTraiter.push(n);
    }
    // Les ancêtres peuvent aussi être des nœuds perdus : on les cherche dans toute la liste.
    const tous = new Map();
    for(const n of src.nodes) if(objet(n) && chaine(n.id) && !tous.has(n.id)) tous.set(n.id, n);

    function absolu(n){
      let x = 0, y = 0, cur = n;
      const vus = new Set();
      while(cur && !vus.has(cur.id)){
        vus.add(cur.id);
        const pos = objet(cur.position) ? cur.position : {};
        x += nombre(pos.x); y += nombre(pos.y);
        cur = chaine(cur.parentId) ? tous.get(cur.parentId) : null;
      }
      return { x: Math.round(x * ECH_X), y: Math.round(y * ECH_Y) };
    }
    const parentZone = (n) => {
      const p = chaine(n.parentId) ? noeuds.get(n.parentId) : null;
      return p && p.type === "room" ? idRbw.get(p.id) : null;
    };
    const compte = { appareils: 0, zones: 0, liaisons: 0 };
    for(const n of aTraiter) idRbw.set(n.id, n.type === "room" ? "z" + (++compte.zones) : "a" + (++compte.appareils));

    // ---- zones -----------------------------------------------------------------------------------
    for(const n of aTraiter){
      if(n.type !== "room") continue;
      const st = objet(n.style) ? n.style : {};
      const d = objet(n.data) ? n.data : {};
      const pos = absolu(n);
      restes(d, ["label"], "room.data.", idRbw.get(n.id));
      restes(n, KEYS_NOEUD, "room.", idRbw.get(n.id));
      projet.zones.push({
        id: idRbw.get(n.id), nom: chaine(d.label) ? d.label : "", x: pos.x, y: pos.y,
        l: Math.round(nombre(st.width != null ? st.width : n.width) * ECH_X), h: Math.round(nombre(st.height != null ? st.height : n.height) * ECH_Y),
        parent: parentZone(n) || null
      });
    }
    rapport.zones = projet.zones.length;
    rapport.deduits.push({ appareil: null, port: null, champ: "positions", valeur: RBW.TXT.ui.rapport.champs.echelle });

    // ---- appareils -------------------------------------------------------------------------------
    const fiches = new Map();
    for(const f of (base && Array.isArray(base.appareils)) ? base.appareils : []){
      if(!objet(f) || !f.modele) continue;
      const k = cleFiche(f.marque, f.modele);
      fiches.set(k, fiches.has(k) ? null : f);   // null : clé ambiguë, jamais reconnue
    }
    const portsExt = new Map();   // id externe de l'appareil -> Map(id de port -> port RBWire)
    let maxPort = 0;
    const INFOS = [["nomCourt", "shortName"], ["url", "referenceUrl"], ["puissanceW", "powerDrawW"], ["poeW", "poeDrawW"],
      ["tension", "voltage"], ["poidsKg", "weightKg"], ["hauteurMm", "heightMm"], ["largeurMm", "widthMm"],
      ["profondeurMm", "depthMm"], ["categorieES", "category"], ["typeES", "deviceType"]];

    for(const n of aTraiter){
      if(n.type !== "device") continue;
      const d = objet(n.data) ? n.data : {};
      const pos = absolu(n);
      const a = {
        id: idRbw.get(n.id), ref: null, marque: chaine(d.manufacturer) ? d.manufacturer : "",
        modele: chaine(d.modelNumber) ? d.modelNumber : (chaine(d.model) ? d.model : ""),
        nom: chaine(d.label) ? d.label : "", ports: [], x: pos.x, y: pos.y, zone: parentZone(n) || null
      };
      restes(d, KEYS_DEVICE, "device.data.", a.id);
      restes(n, KEYS_NOEUD, "device.", a.id);
      if(d.ports !== undefined && !Array.isArray(d.ports)) perte("device.data.ports", "non-tableau", a.id);
      const infos = {};
      for(const [cible, champ] of INFOS){
        if(d[champ] === null) perte("device.data." + champ, "valeur-nulle", a.id);   // jamais écarté en silence
        else if(d[champ] !== undefined && d[champ] !== "") infos[cible] = d[champ];
      }
      // data.model différent du modelNumber retenu : gardé dans infos (consigné), jamais perdu
      if(chaine(d.modelNumber) && chaine(d.model) && d.model !== d.modelNumber){ infos.modeleES = d.model; perte("device.data.model", "conserve-en-infos", a.id); }
      if(Object.keys(infos).length) a.infos = infos;
      if(a.modele){
        const f = fiches.get(cleFiche(a.marque, a.modele));
        if(f){ a.ref = f.id; rapport.reconnus.push({ appareil: a.id, ref: f.id }); }
      }

      const carte = new Map();
      const vus = new Set();
      tableau(d.ports).forEach((pe, i) => {
        if(!objet(pe)){ perdu("port", a.id + "#" + i, "port-illisible"); return; }
        restes(pe, KEYS_PORT, "port.", a.id);
        const note = (champ, valeur, q) => rapport.deduits.push({ appareil: a.id, port: q.id, champ, valeur, nomAppareil: a.nom, nomPort: q.nom });
        let idPort = chaine(pe.id) ? pe.id : null;
        const q = { id: null, nom: chaine(pe.label) ? pe.label : "" };
        if(idPort === null){ idPort = "x" + (i + 1); q.id = idPort; note("id", idPort, q); }
        else if(vus.has(idPort)){ const orig = idPort; let k = 2; while(vus.has(orig + "~" + k)) k++; idPort = orig + "~" + k; q.id = idPort; note("id", idPort, q); }
        q.id = idPort; vus.add(idPort);
        const m = /^p(\d+)$/.exec(idPort); if(m) maxPort = Math.max(maxPort, parseInt(m[1], 10));

        const type = chaine(pe.signalType) ? pe.signalType : null;
        let sens = typeof pe.direction === "string" && Own(SENS, pe.direction) ? SENS[pe.direction] : undefined;
        const passage = pe.direction === "passthrough";
        if(passage) sens = "passage";
        else if(!sens){ sens = "io"; note("sens", "io", q); }
        const sensConn = passage ? "io" : sens;
        q.sens = sens;

        // Connecteur : table, genre selon le sens, déduction par le signal, sinon non vérifiable.
        let inconnu = null;
        const convertir = (brut) => {
          if(chaine(brut)){
            const t = Own(CONNECTEURS, brut) ? CONNECTEURS[brut] : undefined;
            if(t === undefined){ inconnu = inconnu || brut; return null; }
            if(typeof t === "string"){ if(CONSIGNES.includes(brut)) note("connecteur", t, q); return t; }
            const choix = brut === "xlr-5" && type === "dmx" ? CONNECTEURS_DMX[brut] : t;
            const genre = choix[sensConn]; note("connecteur", genre, q);
            return genre;
          }
          const dedu = type && Own(CONNECTEUR_PAR_SIGNAL, type) ? CONNECTEUR_PAR_SIGNAL[type] : null;
          if(dedu){ note("connecteur", dedu, q); return dedu; }
          inconnu = inconnu || "(absent)"; return null;
        };
        if(passage){
          q.connecteur = null;
          q.faces = { avant: { connecteur: convertir(pe.frontConnectorType) }, arriere: { connecteur: convertir(pe.rearConnectorType) } };
        }else{
          q.connecteur = convertir(pe.connectorType);
        }
        if(inconnu !== null && inconnu !== "(absent)") q.connecteurES = inconnu;

        // Signaux.
        const s = type && Own(SIGNAUX, type) ? SIGNAUX[type] : null;
        q.signaux = s ? s.ids.slice() : [];
        if(s && s.precision) q.precision = "debit-non-precise";
        let pourquoi = null;
        if(!s){ pourquoi = { signalType: type || "(absent)" }; }
        if(inconnu !== null) pourquoi = Object.assign({ connectorType: inconnu }, pourquoi || {});
        if(pourquoi){
          q.nonVerifiable = true;
          rapport.nonVerifiables.push(Object.assign({ appareil: a.id, port: q.id }, pourquoi));
        }

        q.cote = COTE[sens]; q.masque = false; q.multiple = !!pe.multiConnect;
        if(chaine(pe.section)) q.section = pe.section;
        if(objet(pe.networkConfig)){
          const nc = pe.networkConfig, r = {};
          if(nc.ip !== undefined) r.ip = nc.ip;
          if(nc.subnetMask !== undefined) r.masque = nc.subnetMask;
          if(nc.gateway !== undefined) r.passerelle = nc.gateway;
          if(Object.keys(r).length) q.reseau = r;
        }
        a.ports.push(q);
        if(!carte.has(idPort)) carte.set(idPort, q);
      });
      portsExt.set(n.id, carte);
      projet.appareils.push(a);
    }
    rapport.appareils = projet.appareils.length;

    // Zone sans taille (style / width / height absents ou nuls) : jamais laissée à 0 × 0 en silence. Elle prend la
    // taille qui englobe son contenu (appareils, sous-zones), au moins ZONE_MIN, alignée sur la grille ; consigné.
    const sansTaille = projet.zones.filter(z => !(z.l > 0) || !(z.h > 0));
    const G = 16, ZONE_MIN = { l: 192, h: 96 }, MARGE = 16;
    const blocDe = (a) => RBW.geo && typeof RBW.geo.bloc === "function" ? RBW.geo.bloc(a, []) : { x: a.x, y: a.y, l: 192, h: 40 + 16 * a.ports.length + 8 };
    // les sous-zones d'abord (les plus profondes), pour que la zone mère les englobe une fois dimensionnées
    const profondeur = (z) => { let n = 0, p = z.parent; const vus = new Set(); while(p && !vus.has(p)){ vus.add(p); n++; const m = projet.zones.find(x => x.id === p); p = m ? m.parent : null; } return n; };
    sansTaille.sort((u, v) => profondeur(v) - profondeur(u));
    for(const z of sansTaille){
      let x1 = z.x, y1 = z.y;
      for(const a of projet.appareils) if(a.zone === z.id){ const b = blocDe(a); x1 = Math.max(x1, b.x + b.l); y1 = Math.max(y1, b.y + b.h); }
      for(const m of projet.zones) if(m.parent === z.id && m.l > 0 && m.h > 0){ x1 = Math.max(x1, m.x + m.l); y1 = Math.max(y1, m.y + m.h); }
      const arrondi = (v) => Math.ceil(v / G) * G;
      z.l = Math.max(ZONE_MIN.l, arrondi(x1 - z.x + MARGE));
      z.h = Math.max(ZONE_MIN.h, arrondi(y1 - z.y + MARGE));
      rapport.deduits.push({ appareil: null, port: null, champ: RBW.TXT.ui.rapport.champs.zone(z.nom || z.id, z.id), valeur: z.l + " × " + z.h + " px" });
    }

    // ---- liaisons --------------------------------------------------------------------------------
    // Poignée = id du port, éventuellement suffixé (-in / -out : côté ; -front / -rear : face d'un patch).
    function resoudre(idNoeud, poignee){
      const carte = portsExt.get(idNoeud);
      if(!carte || !chaine(poignee)) return { raison: "poignee-introuvable" };
      const res = (q, face) => {
        const r = { appareil: idRbw.get(idNoeud), port: q.id };
        if(face) r.face = face;
        return { ext: r };
      };
      if(carte.has(poignee)) return carte.get(poignee).sens === "passage" ? { raison: "face-patch-inconnue" } : res(carte.get(poignee), null);
      for(const suf of Object.keys(SUFFIXES)){
        if(poignee.endsWith(suf) && carte.has(poignee.slice(0, -suf.length))){
          const q = carte.get(poignee.slice(0, -suf.length));
          if(q.sens === "passage") return SUFFIXES[suf] ? res(q, SUFFIXES[suf]) : { raison: "face-patch-inconnue" };   // un patch se branche par une face
          return res(q, null);
        }
      }
      return { raison: "poignee-introuvable" };
    }
    const vusLiaison = new Set();
    for(const e of src.edges){
      if(!objet(e)){ perdu("liaison", null, "liaison-illisible"); continue; }
      const id = chaine(e.id) ? e.id : null;
      if(id !== null && vusLiaison.has(id)){ perdu("liaison", id, "id-en-double"); continue; }
      if(id !== null) vusLiaison.add(id);
      if(!portsExt.has(e.source) || !portsExt.has(e.target)){ perdu("liaison", id, "extremite-introuvable"); continue; }
      const rde = resoudre(e.source, e.sourceHandle), rvers = resoudre(e.target, e.targetHandle);
      if(!rde.ext || !rvers.ext){ perdu("liaison", id, rde.raison || rvers.raison); continue; }
      const de = rde.ext, vers = rvers.ext;
      const d = objet(e.data) ? e.data : {};
      const lid = "l" + (compte.liaisons + 1);
      restes(d, ["cableId", "signalType"], "edge.data.", lid);
      restes(e, KEYS_EDGE, "edge.", lid);
      if(objet(e.style)) for(const k of Object.keys(e.style)) perte("edge.style." + k, "non-repris", lid);
      // Numéro de câble : texte repris ; nombre repris en texte (consigné) ; autre valeur non vide : signalée.
      let cable = "";
      if(chaine(d.cableId)) cable = d.cableId;
      else if(typeof d.cableId === "number" && Number.isFinite(d.cableId)){
        cable = String(d.cableId);
        rapport.deduits.push({ appareil: null, port: null, champ: RBW.TXT.ui.rapport.champs.cable(lid), valeur: cable });
      }else if(illisible(d.cableId)) perte("edge.data.cableId", "valeur-illisible", lid);
      projet.liaisons.push({
        id: "l" + (++compte.liaisons), de, vers, signal: null,
        cable, cableRef: null, longueur: null, etiquette: "", points: []
      });
      if(chaine(d.signalType)){
        projet.liaisons[projet.liaisons.length - 1].signalES = d.signalType;
        perte("edge.data.signalType", "conserve-en-signalES", lid);
      }else if(illisible(d.signalType)) perte("edge.data.signalType", "valeur-illisible", lid);
    }
    rapport.liaisons = projet.liaisons.length;

    // Un port non « multiple » qui porte plusieurs liaisons (par face pour un patch) est ouvert en « multiple » (consigné).
    const usage = new Map();
    for(const l of projet.liaisons) for(const e of [l.de, l.vers]){
      const k = e.appareil + "|" + e.port + "|" + (e.face || "");
      usage.set(k, (usage.get(k) || 0) + 1);
    }
    for(const a of projet.appareils) for(const q of a.ports){
      if(q.multiple) continue;
      if(["", "avant", "arriere"].some(f => usage.get(a.id + "|" + q.id + "|" + f) > 1)){
        q.multiple = true;
        rapport.deduits.push({ appareil: a.id, port: q.id, champ: "multiple", valeur: true, nomAppareil: a.nom, nomPort: q.nom });
      }
    }

    // ---- cartouche, impression -------------------------------------------------------------------
    const tb = objet(src.titleBlock) ? src.titleBlock : {};
    const CART = [["titreShow", "showName"], ["lieu", "venue"], ["auteur", "designer"], ["technicien", "engineer"],
      ["date", "date"], ["titreDessin", "drawingTitle"], ["client", "company"], ["revision", "revision"]];
    for(const [cible, champ] of CART){
      if(chaine(tb[champ])) projet.cartouche[cible] = tb[champ];
      else if(illisible(tb[champ])) perte("titleBlock." + champ, "valeur-illisible", null);
    }
    restes(tb, CART.map(c => c[1]).concat(["logo", "customFields"]), "titleBlock.");
    for(const champ of ["logo", "customFields"]){
      const v = tb[champ];
      if(v != null && v !== "" && !(Array.isArray(v) && !v.length) && !(objet(v) && !Object.keys(v).length)) perdu("champ", "titleBlock." + champ, "non-repris");
    }
    if(chaine(src.printPaperId) || chaine(src.printOrientation)){
      projet.cartouche.impression = {};
      if(chaine(src.printPaperId)) projet.cartouche.impression.format = src.printPaperId.toUpperCase();
      if(chaine(src.printOrientation)) projet.cartouche.impression.orientation = src.printOrientation;
    }
    if(chaine(src.name)){
      if(!projet.cartouche.titreShow){
        projet.cartouche.titreShow = src.name;
        rapport.deduits.push({ appareil: null, port: null, champ: "cartouche.titreShow", valeur: src.name });
      }else if(src.name !== projet.cartouche.titreShow) perdu("champ", "name", "non-repris");
    }

    // ---- baies (pages d'élévation de racks) --------------------------------------------------------
    importerBaies(src, projet, base, idRbw, rapport, perdu);

    // ---- conservé tel quel -----------------------------------------------------------------------
    const imp = { source: "externe", version: src.version };
    for(const k of ["pages", "ownedGear", "customTemplates", "reportLayouts", "titleBlockLayout"]) if(src[k] !== undefined) imp[k] = src[k];
    projet.import = imp;
    for(const e of agreg.values()) rapport.perdus.push(e);
    for(const k of Object.keys(src)) if(!CHAMPS_CONNUS.includes(k)) perdu("champ", k, "non-repris");

    // ---- compteurs ---------------------------------------------------------------------------------
    projet.compteurs = { appareils: compte.appareils, ports: maxPort, liaisons: compte.liaisons, zones: compte.zones, textes: 0, baies: projet.baies.length, montages: projet.montages.length };
    return { projet, rapport };
  }

  // Baies et matériel monté : nom de la page -> groupe ; position = unité du bas, comptée depuis le bas de la baie.
  // Un appareil posé sur une étagère prend l'unité de l'étagère et son décalage. Les chevauchements du fichier sont
  // gardés : l'onglet Rack les signale.
  const GENRES_BAIE = { desktop: "meuble", wall: "mural", "wall-mount": "mural", open: "ouvert", "open-frame": "ouvert", "2-post": "ouvert", road: "flight", "road-case": "flight", flight: "flight", cabinet: "baie", floor: "baie", "4-post": "baie" };
  const ACCESSOIRES_BAIE = { shelf: "etagere", "vent-panel": "ventile", "blank-panel": "plein", blank: "plein", drawer: "tiroir", "cable-manager": "passe-cables", pdu: "prises", "patch-panel": "patch", fan: "ventilation" };
  function importerBaies(src, projet, base, idRbw, rapport, perdu){
    const liste = (v) => Array.isArray(v) ? v.filter(objet) : [], entier = (v) => Number.isInteger(v) && v >= 1, positif = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
    const montes = new Set();
    for(const page of liste(src.pages)){
      if(page.type !== "rack-elevation") continue;
      const baies = new Map(), etageres = new Map();
      const ajouter = (m) => { m.id = "m" + (projet.montages.length + 1); projet.montages.push(m); };
      for(const r of liste(page.racks)){
        if(!entier(r.heightU) || r.heightU > 100){ perdu("baie", chaine(r.id) ? r.id : null, "valeur-illisible"); continue; }
        const b = { id: "b" + (projet.baies.length + 1), nom: chaine(r.label) ? r.label : "Rack " + (projet.baies.length + 1), groupe: chaine(page.label) ? page.label : "", ref: null, modele: "",
          norme: /^10/.test(r.widthClass || "") ? "10p" : /^23/.test(r.widthClass || "") ? "23p" : "19p", genre: GENRES_BAIE[r.rackType] || "autre", u: r.heightU, arriere: true };
        if(positif(r.depthMm)) b.profondeur = r.depthMm;
        projet.baies.push(b); baies.set(r.id, b);
      }
      const face = (v) => v === "rear" ? "arriere" : "avant";
      for(const a of liste(page.accessories)){
        const b = baies.get(a.rackId);
        if(!b || !entier(a.uPosition)){ perdu("montage", chaine(a.id) ? a.id : null, b ? "valeur-illisible" : "extremite-introuvable"); continue; }
        const m = { baie: b.id, accessoire: ACCESSOIRES_BAIE[a.type] || "autre", u: a.uPosition, haut: entier(a.heightU) ? a.heightU : 1, face: face(a.face), decalage: 0 };
        if(chaine(a.label)) m.nom = a.label; else if(m.accessoire === "autre" && chaine(a.type)) m.nom = a.type;
        ajouter(m);
        if(m.accessoire === "etagere") etageres.set(a.id, m);
      }
      for(const d of liste(page.placements)){
        const b = baies.get(d.rackId), app = projet.appareils.find(a => a.id === idRbw.get(d.deviceNodeId));
        if(!b || !app || !entier(d.uPosition)){ perdu("montage", chaine(d.id) ? d.id : null, b && app ? "valeur-illisible" : "extremite-introuvable"); continue; }
        if(montes.has(app.id)){ perdu("montage", chaine(d.id) ? d.id : null, "id-en-double"); continue; }
        montes.add(app.id);
        const h = RBW.baies.hauteurAppareil(app, base), e = etageres.get(d.mountedOnShelfId), dx = objet(d.shelfOffsetMm) ? d.shelfOffsetMm.x : 0;
        const m = { baie: b.id, appareil: app.id, u: e ? e.u : d.uPosition, haut: RBW.baies.enUnites(h.mm, RBW.baies.cotes(b).pas), face: e ? e.face : face(d.face), decalage: positif(dx) ? Math.round(dx) : 0 };
        if(!h.sur){ m.aVerifier = true; rapport.deduits.push({ appareil: app.id, port: null, champ: RBW.TXT.ui.rapport.champs.hauteur, valeur: m.haut }); }
        ajouter(m);
      }
    }
  }

  function importer(texteOuObjet, base){
    try{
      let src = texteOuObjet;
      if(typeof src === "string"){
        try{ src = CB.lireJson(src); }catch(e){ return { code: "json-invalide" }; }
      }
      if(!estExterne(src)) return { code: "format-inconnu" };
      return importerObjet(JSON.parse(JSON.stringify(src)), base);
    }catch(e){
      return { code: "contenu-invalide" };
    }
  }

  RBW.importExterne = { estExterne, importer, CONNECTEURS, CONNECTEURS_DMX, SIGNAUX };
})(window.RBW);

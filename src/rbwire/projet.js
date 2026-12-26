"use strict";
// Modèle de projet RBWire : fonctions pures sur un projet (JSON simple). Chaque fonction renvoie un nouveau
// projet et n'altère jamais ses arguments ; le moteur ne lève pas d'exception sur une donnée utilisateur :
// il renvoie un code (voir RBW.TXT.codes).
window.RBW = window.RBW || {};
(function(RBW){
  const FORMAT = "rbtools.rbwire", VERSION = 1, PILE_MAX = 100;
  const TYPES_ID = { appareils: "a", ports: "p", liaisons: "l", zones: "z", textes: "t", baies: "b", montages: "m" };

  // Famille de signal -> lettre du numéro de câble ; les autres familles : « C ».
  const PREFIXES = {
    sdi: "S", hdmi: "H", dp: "D", vga: "H", ethernet: "N", dante: "N", avb: "N", "audio-analog": "A", aes: "A", madi: "A",
    "fibre-video": "F", dmx: "L", "alim-230": "P", "alim-dc": "P", "intercom-2w": "I", "intercom-4w": "I", usb: "U"
  };

  const cp = (o) => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  // Affecte v à o[k] ; une valeur undefined supprime le champ.
  const affecter = (o, k, v) => { if(v === undefined) delete o[k]; else o[k] = cp(v); };
  const objet = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const cle = (e) => e.appareil + "|" + e.port + "|" + (e.face || "");
  const fini = (v) => typeof v === "number" && Number.isFinite(v);
  const SENS = ["in", "out", "io", "passage"], COTES = ["g", "d", "b"];
  // Champs dont un projet a besoin pour rester ouvrable (voir contenuValide) : une modification qui les rendrait
  // invalides (absents, non numériques, points mal formés) est refusée avec le code « valeur-invalide ».
  const REQUIS = { x: fini, y: fini, l: fini, h: fini,
    points: (v) => Array.isArray(v) && v.every(q => objet(q) && fini(q.x) && fini(q.y)) };
  const champsValides = (champs, cles) => !champs || cles.every(k => !(k in champs) || !REQUIS[k] || REQUIS[k](champs[k]));
  const PORT_VALIDE = {
    nom: (v) => typeof v === "string", sens: (v) => SENS.includes(v), connecteur: (v) => v === null || typeof v === "string",
    signaux: (v) => Array.isArray(v) && v.every(s => typeof s === "string"), masque: (v) => typeof v === "boolean", multiple: (v) => typeof v === "boolean",
    cote: (v) => COTES.includes(v)
  };
  const INVALIDE = { code: "valeur-invalide" };

  function nouveau(){
    return {
      format: FORMAT, version: VERSION,
      cartouche: { titreShow: "", client: "", lieu: "", date: "", auteur: "", titreDessin: "", revision: "" },
      appareils: [], liaisons: [], zones: [], textes: [], baies: [], montages: [],
      compteurs: { appareils: 0, ports: 0, liaisons: 0, zones: 0, textes: 0, baies: 0, montages: 0 }
    };
  }

  // Réserve le prochain id d'un type dans p (p est déjà une copie de travail).
  function nouvelId(p, type){
    p.compteurs[type] = (p.compteurs[type] || 0) + 1;
    return TYPES_ID[type] + p.compteurs[type];
  }
  const trouverAppareil = (p, id) => p.appareils.find(a => a.id === id) || null;
  const trouverPort = (a, id) => (a && a.ports.find(q => q.id === id)) || null;
  // Côté d'un port posé : celui de la fiche s'il est donné, sinon entrées à gauche, le reste à droite.
  const coteDefaut = (sens, cote) => COTES.includes(cote) ? cote : sens === "in" ? "g" : "d";

  // ---- signaux et numéros de câble -------------------------------------------------------------
  function signalDe(base, id){ return (base && base.signaux || []).find(s => s.id === id) || null; }

  function signalParDefaut(base, portA, portB){
    const sb = (portB && portB.signaux) || [];
    let meilleur = null, niveau = -Infinity;
    for(const id of (portA && portA.signaux) || []){
      if(!sb.includes(id)) continue;
      const s = signalDe(base, id), n = s ? s.niveau || 0 : 0;
      if(n > niveau){ niveau = n; meilleur = id; }
    }
    return meilleur;
  }

  function prefixeCable(base, signalId, port){
    const id = signalId || (port && port.signaux && port.signaux[0]) || null;
    const s = id ? signalDe(base, id) : null;
    return (s && PREFIXES[s.famille]) || "C";
  }

  function numeroSuivant(p, prefixe){
    let max = 0;
    for(const l of p.liaisons){
      const m = typeof l.cable === "string" && l.cable.startsWith(prefixe) ? /^\d+$/.exec(l.cable.slice(prefixe.length)) : null;
      if(m) max = Math.max(max, parseInt(m[0], 10));
    }
    return prefixe + String(max + 1).padStart(3, "0");
  }
  const prochainNumero = (p, base, signal, port) => numeroSuivant(p, prefixeCable(base, signal, port));

  // ---- appareils et ports ----------------------------------------------------------------------
  function poserAppareil(projet, base, ficheId, opts){
    const fiche = ((base && base.appareils) || []).find(f => f.id === ficheId);
    if(!fiche) return { code: "fiche-inconnue" };
    opts = opts || {};
    const p = cp(projet), a = cp(fiche);
    delete a._etat;
    a.id = nouvelId(p, "appareils");
    a.ref = ficheId;
    a.nom = opts.nom || fiche.modele;
    a.x = opts.x || 0; a.y = opts.y || 0; a.zone = null;
    a.ports = (fiche.ports || []).map(q => Object.assign(cp(q), {
      id: nouvelId(p, "ports"), refPort: q.id, cote: coteDefaut(q.sens, q.cote), masque: false, multiple: false
    }));
    p.appareils.push(a);
    return { projet: p, id: a.id };
  }

  function appareilLibre(projet, opts){
    opts = opts || {};
    const p = cp(projet);
    const a = {
      id: nouvelId(p, "appareils"), ref: null, marque: opts.marque || "", modele: opts.modele || "",
      nom: opts.nom || opts.modele || "", ports: [], x: opts.x || 0, y: opts.y || 0, zone: null
    };
    p.appareils.push(a);
    return { projet: p, id: a.id };
  }

  // Les fonctions modifier* renvoient le nouveau projet, ou {code: "valeur-invalide"} (projet inchangé) si une
  // valeur rendrait le projet impossible à rouvrir.
  function modifierAppareil(projet, id, champs){
    if(!champsValides(champs, ["x", "y"])) return Object.assign({}, INVALIDE);
    const p = cp(projet), a = trouverAppareil(p, id);
    if(a) for(const k of Object.keys(champs || {})) if(k !== "id" && k !== "ports") affecter(a, k, champs[k]);
    return p;
  }

  function retirerLiaisons(p, vise){ p.liaisons = p.liaisons.filter(l => !vise(l.de) && !vise(l.vers)); }

  function supprimerAppareils(projet, ids){
    const p = cp(projet), set = new Set(ids || []);
    p.appareils = p.appareils.filter(a => !set.has(a.id));
    if(p.montages) p.montages = p.montages.filter(m => !set.has(m.appareil));   // l'appareil quitte aussi sa baie
    retirerLiaisons(p, e => set.has(e.appareil));
    return p;
  }

  function ajouterPort(projet, appId, port){
    const p = cp(projet), a = trouverAppareil(p, appId);
    if(!a) return { projet: p, id: null };
    const q = Object.assign({ nom: "", connecteur: null, signaux: [], sens: "io", masque: false, multiple: false }, cp(port || {}));
    q.id = nouvelId(p, "ports");
    if(!q.cote) q.cote = coteDefaut(q.sens);
    a.ports.push(q);
    return { projet: p, id: q.id };
  }

  function modifierPort(projet, appId, portId, champs){
    // undefined retire un champ facultatif du port (permis) ; une valeur d'un autre type est refusée
    if(champs && Object.keys(PORT_VALIDE).some(k => champs[k] !== undefined && !PORT_VALIDE[k](champs[k]))) return Object.assign({}, INVALIDE);
    const p = cp(projet), q = trouverPort(trouverAppareil(p, appId), portId);
    if(q) for(const k of Object.keys(champs || {})) if(k !== "id") affecter(q, k, champs[k]);
    return p;
  }

  function supprimerPort(projet, appId, portId){
    const p = cp(projet), a = trouverAppareil(p, appId);
    if(!a) return p;
    a.ports = a.ports.filter(q => q.id !== portId);
    retirerLiaisons(p, e => e.appareil === appId && e.port === portId);
    return p;
  }

  // « Mettre à jour depuis la base » : remplace les ports de l'appareil par ceux de sa fiche. Un port de la fiche
  // retrouve un port posé par refPort (id du port dans la fiche, noté à la pose), sinon par son nom normalisé ;
  // le port retrouvé garde son id (donc ses liaisons) et ses réglages propres (côté, masqué, multiple, section,
  // réseau). Les autres ports posés disparaissent avec leurs liaisons (renvoyées dans `supprimees`).
  const normNom = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const PROPRES = ["cote", "masque", "multiple", "section", "reseau"];
  function majDepuisBase(projet, base, appId){
    const a0 = trouverAppareil(projet, appId);
    if(!a0) return { code: "appareil-inconnu" };
    if(!a0.ref) return { code: "sans-reference" };
    const fiche = ((base && base.appareils) || []).find(f => f.id === a0.ref);
    if(!fiche) return { code: "fiche-inconnue" };
    const p = cp(projet), a = trouverAppareil(p, appId);
    const fp = Array.isArray(fiche.ports) ? fiche.ports : [], anciens = a.ports, pris = new Set(), lien = fp.map(() => null);
    fp.forEach((q, i) => {
      const o = anciens.find(x => !pris.has(x.id) && x.refPort !== undefined && x.refPort === q.id);
      if(o){ lien[i] = o; pris.add(o.id); }
    });
    fp.forEach((q, i) => {
      if(lien[i]) return;
      const n = normNom(q.nom), o = n ? anciens.find(x => !pris.has(x.id) && normNom(x.nom) === n) : null;
      if(o){ lien[i] = o; pris.add(o.id); }
    });
    a.ports = fp.map((q, i) => {
      const o = lien[i], r = cp(q);
      r.id = o ? o.id : nouvelId(p, "ports");
      r.refPort = q.id;
      r.cote = coteDefaut(q.sens, q.cote); r.masque = false; r.multiple = false;
      if(o) for(const k of PROPRES) if(o[k] !== undefined) r[k] = cp(o[k]);
      return r;
    });
    const garde = new Set(a.ports.map(q => q.id));
    const vise = (e) => e.appareil === appId && !garde.has(e.port);
    const supprimees = p.liaisons.filter(l => vise(l.de) || vise(l.vers));
    retirerLiaisons(p, vise);
    return { projet: p, supprimees, conserves: pris.size, ajoutes: fp.length - pris.size };
  }

  // ---- liaisons --------------------------------------------------------------------------------
  function relier(projet, base, de, vers){
    const a = trouverAppareil(projet, de && de.appareil), b = trouverAppareil(projet, vers && vers.appareil);
    const portA = trouverPort(a, de && de.port), portB = trouverPort(b, vers && vers.port);
    if(!portA || !portB) return { code: "port-inconnu" };
    if(a.id === b.id && portA.id === portB.id) return { code: "meme-port" };
    const pris = new Set();
    for(const l of projet.liaisons){ pris.add(cle(l.de)); pris.add(cle(l.vers)); }
    if((!portA.multiple && pris.has(cle(de))) || (!portB.multiple && pris.has(cle(vers)))) return { code: "port-occupe" };
    const p = cp(projet);
    const signal = signalParDefaut(base, portA, portB);
    const ex = (e) => { const r = { appareil: e.appareil, port: e.port }; if(e.face) r.face = e.face; return r; };
    const l = {
      id: nouvelId(p, "liaisons"), de: ex(de), vers: ex(vers), signal,
      cable: prochainNumero(p, base, signal, portA), cableRef: null, longueur: null, etiquette: "", points: []
    };
    p.liaisons.push(l);
    return { projet: p, id: l.id };
  }

  const CHAMPS_LIAISON = ["signal", "cable", "cableRef", "longueur", "etiquette", "points"];
  function modifierLiaison(projet, id, champs){
    if(!champsValides(champs, ["points"])) return Object.assign({}, INVALIDE);
    const p = cp(projet), l = p.liaisons.find(x => x.id === id);
    if(l) for(const k of CHAMPS_LIAISON) if(champs && k in champs) affecter(l, k, champs[k]);
    return p;
  }

  function supprimerLiaisons(projet, ids){
    const p = cp(projet), set = new Set(ids || []);
    p.liaisons = p.liaisons.filter(l => !set.has(l.id));
    return p;
  }

  // ---- zones, textes, déplacements -------------------------------------------------------------
  function ajouterZone(projet, z){
    z = z || {};
    const p = cp(projet);
    const n = { id: nouvelId(p, "zones"), nom: z.nom || "", x: z.x || 0, y: z.y || 0, l: z.l || 0, h: z.h || 0, parent: z.parent || null };
    p.zones.push(n);
    return { projet: p, id: n.id };
  }

  function ajouterTexte(projet, t){
    t = t || {};
    const p = cp(projet);
    const n = { id: nouvelId(p, "textes"), texte: t.texte || "", x: t.x || 0, y: t.y || 0 };
    p.textes.push(n);
    return { projet: p, id: n.id };
  }

  function modifierZone(projet, id, champs){
    if(!champsValides(champs, ["x", "y", "l", "h"])) return Object.assign({}, INVALIDE);
    const p = cp(projet), z = p.zones.find(x => x.id === id);
    if(z) for(const k of ["nom", "x", "y", "l", "h"]) if(champs && k in champs) affecter(z, k, champs[k]);
    return p;
  }
  function modifierTexte(projet, id, champs){
    if(!champsValides(champs, ["x", "y"])) return Object.assign({}, INVALIDE);
    const p = cp(projet), t = p.textes.find(x => x.id === id);
    if(t) for(const k of ["texte", "x", "y"]) if(champs && k in champs) affecter(t, k, champs[k]);
    return p;
  }

  // Supprime d'un coup appareils (avec leurs liaisons), liaisons, zones et textes dont l'id est dans ids.
  // Le contenu d'une zone supprimée reste en place ; les références à cette zone sont effacées.
  function supprimer(projet, ids){
    const set = new Set(ids || []);
    const p = supprimerLiaisons(supprimerAppareils(projet, ids), ids);
    p.zones = p.zones.filter(z => !set.has(z.id));
    p.textes = p.textes.filter(t => !set.has(t.id));
    for(const z of p.zones) if(set.has(z.parent)) z.parent = null;
    for(const a of p.appareils) if(set.has(a.zone)) a.zone = null;
    return p;
  }

  // Rattache chaque appareil et chaque texte (champ zone) et chaque zone (champ parent) à la plus petite zone qui
  // contient son coin haut gauche ; une zone n'a pour parent qu'une zone strictement plus grande (pas de cycle).
  // À aire égale (zones superposées, copie collée à côté de l'original), la zone actuelle de l'objet est gardée,
  // puis le plus petit numéro d'id l'emporte (z9 avant z10). Renvoie un nouveau projet.
  const numero = (id) => { const m = /\d+$/.exec(String(id)); return m ? parseInt(m[0], 10) : 0; };
  function rattacher(projet){
    const p = cp(projet);
    const aire = (z) => z.l * z.h;
    const plusPetite = (o, actuelle, filtre) => {
      let m = null;
      const avant = (z) => {
        if(aire(z) !== aire(m)) return aire(z) < aire(m);
        if((z.id === actuelle) !== (m.id === actuelle)) return z.id === actuelle;
        return numero(z.id) !== numero(m.id) ? numero(z.id) < numero(m.id) : z.id < m.id;
      };
      for(const z of p.zones){
        if(z.id === o.id || !dans(z, o) || (filtre && !filtre(z))) continue;
        if(!m || avant(z)) m = z;
      }
      return m ? m.id : null;
    };
    for(const z of p.zones) z.parent = plusPetite(z, z.parent, (m) => aire(m) > aire(z));
    for(const a of p.appareils) a.zone = plusPetite(a, a.zone);
    for(const t of p.textes) t.zone = plusPetite(t, t.zone);
    return p;
  }

  // Zones à déplacer : celles de la sélection et, récursivement, leurs sous-zones (champ parent, ou position dedans si pas rattachée).
  const dans = (z, o) => o.x >= z.x && o.x <= z.x + z.l && o.y >= z.y && o.y <= z.y + z.h;
  function deplacer(projet, ids, dx, dy){
    dx = dx || 0; dy = dy || 0;
    const p = cp(projet), m = mobiles(p, ids);
    const bouger = (o) => { o.x += dx; o.y += dy; };
    for(const z of p.zones) if(m.has(z.id)) bouger(z);
    for(const a of p.appareils) if(m.has(a.id)) bouger(a);
    for(const t of p.textes) if(m.has(t.id)) bouger(t);
    for(const l of p.liaisons){
      if(m.has(l.de.appareil) && m.has(l.vers.appareil)) for(const pt of l.points || []) bouger(pt);
    }
    return p;
  }

  // Ids (zones, appareils, textes) que deplacer(projet, ids) ferait bouger : la sélection et le contenu de ses zones.
  function mobiles(p, ids){
    const sel = new Set(ids || []);
    const zonesMues = new Set(p.zones.filter(z => sel.has(z.id)).map(z => z.id));
    for(let change = true; change;){
      change = false;
      for(const z of p.zones){
        if(zonesMues.has(z.id)) continue;
        for(const m of p.zones){
          if(zonesMues.has(m.id) && (typeof z.parent === "string" ? z.parent === m.id : dans(m, z) && m.l * m.h > z.l * z.h)){ zonesMues.add(z.id); change = true; break; }
        }
      }
    }
    // Un objet rattaché (zone = id) suit sa zone seulement ; sinon (pas rattaché) sa position décide. Une zone sans
    // parent n'est emportée par position que par une zone strictement plus grande (même règle que rattacher).
    const contenu = (o) => typeof o.zone === "string" ? zonesMues.has(o.zone) :p.zones.some(z => zonesMues.has(z.id) && dans(z, o));
    const r = new Set(zonesMues);
    for(const a of p.appareils) if(sel.has(a.id) || contenu(a)) r.add(a.id);
    for(const t of p.textes) if(sel.has(t.id) || contenu(t)) r.add(t.id);
    return r;
  }

  // ---- copier / coller -------------------------------------------------------------------------
  function copier(projet, ids){
    const sel = new Set(ids || []);
    const appareils = projet.appareils.filter(a => sel.has(a.id));
    const app = new Set(appareils.map(a => a.id));
    return cp({
      appareils,
      liaisons: projet.liaisons.filter(l => app.has(l.de.appareil) && app.has(l.vers.appareil)),
      zones: projet.zones.filter(z => sel.has(z.id)),
      textes: projet.textes.filter(t => sel.has(t.id))
    });
  }

  function coller(projet, presse, dx, dy){
    dx = dx || 0; dy = dy || 0;
    const p = cp(projet), src = cp(presse || {});
    const carte = {}, cartePorts = {}, ids = [];
    const bouger = (o) => { o.x += dx; o.y += dy; };
    for(const z of src.zones || []){ carte[z.id] = nouvelId(p, "zones"); }
    for(const z of src.zones || []){
      z.id = carte[z.id]; z.parent = carte[z.parent] || null; bouger(z); p.zones.push(z); ids.push(z.id);
    }
    for(const a of src.appareils || []){
      const ancien = a.id;
      a.id = carte[ancien] = nouvelId(p, "appareils");
      a.zone = carte[a.zone] || null;
      for(const q of a.ports){ const nq = nouvelId(p, "ports"); cartePorts[ancien + "|" + q.id] = nq; q.id = nq; }
      bouger(a); p.appareils.push(a); ids.push(a.id);
    }
    for(const t of src.textes || []){ t.id = nouvelId(p, "textes"); if(t.zone !== undefined) t.zone = carte[t.zone] || null; bouger(t); p.textes.push(t); ids.push(t.id); }
    for(const l of src.liaisons || []){
      const m = /^[A-Za-z]+/.exec(l.cable || "");
      const rem = (e) => { const r = { appareil: carte[e.appareil], port: cartePorts[e.appareil + "|" + e.port] }; if(e.face) r.face = e.face; return r; };
      l.de = rem(l.de); l.vers = rem(l.vers);
      l.id = nouvelId(p, "liaisons");
      l.cable = numeroSuivant(p, m ? m[0] : "C");
      for(const pt of l.points || []) bouger(pt);
      p.liaisons.push(l);
    }
    return { projet: p, ids };
  }

  // ---- fichier ---------------------------------------------------------------------------------
  const serialiser = (projet) => JSON.stringify(projet);

  // Vérifie la forme et complète les champs optionnels absents (sans toucher à l'ordre des clés existantes).
  const nombreOk = (v) => typeof v === "number" && Number.isFinite(v);

  function contenuValide(o){
    for(const t of ["appareils", "liaisons", "zones", "textes"]){
      if(o[t] === undefined) o[t] = [];
      if(!Array.isArray(o[t])) return false;
      const vus = new Set();
      for(const e of o[t]){
        if(!objet(e) || typeof e.id !== "string" || !e.id || vus.has(e.id)) return false;
        vus.add(e.id);
        if(t !== "liaisons" && !(nombreOk(e.x) && nombreOk(e.y))) return false;
        if(t === "zones" && !(nombreOk(e.l) && nombreOk(e.h))) return false;
      }
    }
    if(o.cartouche === undefined) o.cartouche = nouveau().cartouche;
    if(!objet(o.cartouche)) return false;
    const ports = new Set();
    for(const a of o.appareils){
      if(!Array.isArray(a.ports)) return false;
      const vus = new Set();
      for(const q of a.ports){
        if(!objet(q) || typeof q.id !== "string" || !q.id || vus.has(q.id)) return false;
        vus.add(q.id); ports.add(a.id + "|" + q.id);
      }
    }
    for(const l of o.liaisons){
      for(const e of [l.de, l.vers]) if(!objet(e) || !ports.has(e.appareil + "|" + e.port)) return false;
      if(l.points === undefined) l.points = [];
      if(!Array.isArray(l.points) || !l.points.every(pt => objet(pt) && nombreOk(pt.x) && nombreOk(pt.y))) return false;
    }
    return true;
  }

  // Les compteurs ne doivent jamais redonner un id déjà employé.
  function reparerCompteurs(o){
    if(!objet(o.compteurs)) o.compteurs = {};
    const nombre = (id, lettre) => id.startsWith(lettre) && /^\d+$/.test(id.slice(lettre.length)) ? parseInt(id.slice(lettre.length), 10) : 0;
    for(const type of Object.keys(TYPES_ID)){
      const lettre = TYPES_ID[type];
      let max = Number.isInteger(o.compteurs[type]) ? Math.max(0, o.compteurs[type]) : 0;
      if(type === "ports"){
        for(const a of o.appareils) for(const q of a.ports) max = Math.max(max, nombre(q.id, lettre));
      }else{
        for(const e of o[type] || []) max = Math.max(max, nombre(e.id, lettre));
      }
      o.compteurs[type] = max;
    }
  }

  // Champs de types inattendus (fichier modifié à la main, autre outil) : ramenés à une valeur sûre pour que les
  // panneaux et le contrôle ne lèvent jamais d'exception, et listés (jamais corrigés en silence) : renvoie
  // [{type, id, champ}]. Un port dont le sens, le connecteur ou les signaux ont été corrigés devient non vérifiable.
  function normaliser(o){
    const corr = [];
    const note = (type, id, champ) => corr.push({ type, id, champ });
    const texte = (obj, k, type, id, nul) => {
      const v = obj[k];
      if(v === undefined || typeof v === "string" || (nul && v === null)) return true;
      obj[k] = typeof v === "number" && Number.isFinite(v) ? String(v) : (nul ? null : "");
      note(type, id, k); return false;
    };
    for(const a of o.appareils){
      for(const k of ["nom", "marque", "modele"]) texte(a, k, "appareil", a.id, false);
      if(a.ref !== undefined && a.ref !== null && typeof a.ref !== "string"){ a.ref = null; note("appareil", a.id, "ref"); }
      for(const q of a.ports){
        const id = a.id + " / " + q.id;
        let douteux = false;
        texte(q, "nom", "port", id, false);
        if(q.sens !== undefined && !SENS.includes(q.sens)){ note("port", id, "sens"); q.sens = "io"; douteux = true; }
        if(q.connecteur === undefined){ /* absent : laissé tel quel */ }
        else if(!texte(q, "connecteur", "port", id, true)){ q.connecteur = null; douteux = true; }
        if(q.signaux === undefined){ /* absent : laissé tel quel */ }
        else if(!Array.isArray(q.signaux) || !q.signaux.every(s => typeof s === "string")){
          q.signaux = typeof q.signaux === "string" ? [q.signaux] : Array.isArray(q.signaux) ? q.signaux.filter(s => typeof s === "string") : [];
          note("port", id, "signaux"); douteux = true;
        }
        if(q.cote !== undefined && !COTES.includes(q.cote)){ note("port", id, "cote"); delete q.cote; }
        for(const k of ["masque", "multiple", "nonVerifiable"]) if(q[k] !== undefined && typeof q[k] !== "boolean"){ note("port", id, k); q[k] = !!q[k]; }
        for(const k of ["section", "precision", "refPort"]) if(q[k] !== undefined && typeof q[k] !== "string"){ note("port", id, k); delete q[k]; }
        if(q.reseau !== undefined && !objet(q.reseau)){ note("port", id, "reseau"); delete q.reseau; }
        if(objet(q.reseau)) for(const k of Object.keys(q.reseau)) texte(q.reseau, k, "port", id, false);
        if(q.faces !== undefined){
          if(!objet(q.faces)){ note("port", id, "faces"); delete q.faces; douteux = true; }
          else for(const f of ["avant", "arriere"]){
            if(q.faces[f] === undefined) continue;
            if(!objet(q.faces[f])){ note("port", id, "faces"); q.faces[f] = {}; douteux = true; }
            else if(!texte(q.faces[f], "connecteur", "port", id, true)){ q.faces[f].connecteur = null; douteux = true; }
          }
        }
        if(douteux) q.nonVerifiable = true;
      }
    }
    for(const l of o.liaisons){
      for(const k of ["cable", "etiquette"]) texte(l, k, "liaison", l.id, false);
      for(const k of ["signal", "cableRef", "signalES"]) texte(l, k, "liaison", l.id, true);
      if(l.longueur !== undefined && l.longueur !== null && !fini(l.longueur)){ note("liaison", l.id, "longueur"); l.longueur = null; }
      for(const e of [l.de, l.vers]) if(e.face !== undefined && e.face !== "avant" && e.face !== "arriere"){ note("liaison", l.id, "face"); delete e.face; }
    }
    for(const z of o.zones){ texte(z, "nom", "zone", z.id, false); if(z.parent !== undefined && z.parent !== null && typeof z.parent !== "string"){ note("zone", z.id, "parent"); z.parent = null; } }
    for(const t of o.textes) texte(t, "texte", "texte", t.id, false);
    if(RBW.baies) RBW.baies.normaliser(o, note);
    for(const k of Object.keys(o.cartouche)) if(k !== "impression") texte(o.cartouche, k, "cartouche", null, false);
    if(o.cartouche.impression !== undefined && !objet(o.cartouche.impression)){ note("cartouche", null, "impression"); delete o.cartouche.impression; }
    return corr;
  }

  function ouvrir(texte){
    let o;
    try{ o = CB.lireJson(texte); }catch(e){ return { code: "json-invalide" }; }
    if(!objet(o) || o.format !== FORMAT) return { code: "format-inconnu" };
    if(typeof o.version === "number" && o.version > VERSION) return { code: "version-future" };
    if(!Number.isInteger(o.version) || o.version < 1) return { code: "contenu-invalide" };
    if(!contenuValide(o)) return { code: "contenu-invalide" };
    const corrections = normaliser(o);
    reparerCompteurs(o);
    return corrections.length ? { projet: o, corrections } : { projet: o };
  }

  // ---- historique (annuler / rétablir) ---------------------------------------------------------
  // faire(projet) enregistre l'état courant (appeler aussi avec l'état initial) ; annuler() renvoie l'état
  // précédent, retablir() le suivant, null s'il n'y en a pas. Instantanés = projets sérialisés.
  // projet.import (contenu externe conservé tel quel, souvent gros et jamais modifié) n'est pas recopié dans chaque
  // instantané : il est sérialisé à part et partagé entre les instantanés tant qu'il ne change pas.
  function historique(){
    let pile = [], i = -1, dernierImport = null;
    const etat = () => {
      const s = pile[i], o = JSON.parse(s.t);
      if(s.imp !== null) o.import = JSON.parse(s.imp);   // la clé « import » (marqueur 0) garde sa place
      return o;
    };
    return {
      faire(projet){
        pile = pile.slice(0, i + 1);
        let imp = null, t;
        if(objet(projet) && projet.import !== undefined){
          const s = JSON.stringify(projet.import);
          imp = s === dernierImport ? dernierImport : s;   // même contenu : la même chaîne est partagée
          dernierImport = imp;
          t = serialiser(Object.assign({}, projet, { import: 0 }));
        }else t = serialiser(projet);
        pile.push({ t, imp });
        if(pile.length > PILE_MAX) pile.shift();
        i = pile.length - 1;
      },
      annuler(){ if(i <= 0) return null; i--; return etat(); },
      retablir(){ if(i < 0 || i >= pile.length - 1) return null; i++; return etat(); },
      // Taille en caractères des instantanés gardés (contenus d'import partagés comptés une fois).
      taille(){ const vus = new Set(); let n = 0; for(const s of pile){ n += s.t.length; if(s.imp !== null && !vus.has(s.imp)){ vus.add(s.imp); n += s.imp.length; } } return n; }
    };
  }

  RBW.projet = {
    nouveau, nouvelId, poserAppareil, appareilLibre, modifierAppareil, supprimerAppareils,
    ajouterPort, modifierPort, supprimerPort, majDepuisBase, relier, signalParDefaut, prefixeCable, prochainNumero,
    modifierLiaison, supprimerLiaisons, ajouterZone, ajouterTexte, modifierZone, modifierTexte, supprimer, rattacher,
    deplacer, mobiles: (projet, ids) => [...mobiles(projet || { zones: [], appareils: [], textes: [] }, ids)], copier, coller,
    serialiser, ouvrir, historique
  };
})(window.RBW);

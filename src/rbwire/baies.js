"use strict";
// Plans de baies RBWire : fonctions pures sur le projet (champs `baies` et `montages`). Comme dans projet.js, chaque
// fonction renvoie un nouveau projet (ou {code}) et n'altère jamais ses arguments.
//  baie    : copie d'un modèle de rack (norme, genre, u, cotes en mm…) + id, nom, groupe (emplacement), ref (id du modèle).
//  montage : { id, baie, appareil | accessoire, nom?, u: unité du bas (1 = en bas), haut: hauteur en unités de la baie,
//              face: "avant" | "arriere", decalage: mm depuis la gauche de l'ouverture vue de sa face (matériel étroit),
//              largeur?, profondeur?, poids?: valeurs imposées (sinon celles de l'appareil), aVerifier?: true }.
//              Bandeaux (accessoires patch et prises, appareils à ports de patch) : nombre de connecteurs, rangees,
//              connecteur (id de la base, facultatif) ; bandeau de prises : interrupteur "avant" | "arriere" (absent : aucun).
// Un appareil du synoptique n'est monté qu'une fois. Toutes les longueurs sont en mm.
window.RBW = window.RBW || {};
(function(RBW){
  const cp = (o) => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  const bon = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
  const U_MM = 44.45, PROFONDEUR_DEFAUT = 300, EPS = 0.5;
  const ACCESSOIRES = {
    plein: { haut: 1, profondeur: 5 }, ventile: { haut: 1, profondeur: 5 }, balai: { haut: 1, profondeur: 20 },
    "passe-cables": { haut: 1, profondeur: 80 }, etagere: { haut: 1, profondeur: 350 }, tiroir: { haut: 2, profondeur: 400 },
    prises: { haut: 1, profondeur: 60 }, patch: { haut: 1, profondeur: 100 }, ventilation: { haut: 1, profondeur: 100 }, autre: { haut: 1, profondeur: 200 }
  };
  const BANDEAUX = { patch: { nombre: 16, rangees: 1 }, prises: { nombre: 8, rangees: 1 } };
  const NOMBRE_MAX = 192, RANGEES_MAX = 8, INTERRUPTEURS = ["avant", "arriere"];
  const CHAMPS_MODELE = ["norme", "genre", "u", "marque", "largeur", "hauteur", "profondeur", "profondeurUtile", "arriere", "panneau", "pas", "poids", "chargeMax"];

  const baie = (p, id) => (p.baies || []).find(b => b.id === id) || null;
  const montage = (p, id) => (p.montages || []).find(m => m.id === id) || null;
  const appareil = (p, id) => p.appareils.find(a => a.id === id) || null;
  const montagesDe = (p, id) => (p.montages || []).filter(m => m.baie === id);
  const cotes = (b) => CB.cotesRack(b);
  const ficheDe = (base, a) => (a && a.ref && ((base && base.appareils) || []).find(f => f.id === a.ref)) || null;

  function preparer(projet){
    const p = cp(projet);
    if(!Array.isArray(p.baies)) p.baies = [];
    if(!Array.isArray(p.montages)) p.montages = [];
    return p;
  }

  // ---- baies ---------------------------------------------------------------------------------------
  function nomLibre(p, nom){
    const pris = new Set(p.baies.map(b => b.nom));
    if(!pris.has(nom)) return nom;
    const racine = nom.replace(/ \d+$/, "");
    for(let n = 2; ; n++) if(!pris.has(racine + " " + n)) return racine + " " + n;
  }
  function ajouterBaie(projet, modele, opts){
    const o = opts || {}, p = preparer(projet), m = modele || {};
    const b = { id: RBW.projet.nouvelId(p, "baies"), nom: nomLibre(p, o.nom || (m.nom || "").replace(/^(Générique|Generic) /, "") || RBW.TXT.ui.rack.baie), groupe: o.groupe || "", ref: m.id || null, modele: m.nom || "" };
    for(const k of CHAMPS_MODELE) if(m[k] !== undefined) b[k] = cp(m[k]);
    if(!CB.NORMES_RACK[b.norme]) b.norme = "19p";
    if(!(Number.isInteger(b.u) && b.u >= 1 && b.u <= 100)) return { code: "baie-invalide" };
    p.baies.push(b);
    return { projet: p, id: b.id };
  }
  // Refusé si un matériel monté n'y tient plus (moins d'unités, montants arrière retirés, largeur plus petite).
  function modifierBaie(projet, base, id, champs){
    const p = preparer(projet), b = baie(p, id);
    if(!b) return { code: "baie-inconnue" };
    for(const k of Object.keys(champs || {})){
      if(k === "id" || k === "ref") continue;
      const v = champs[k];
      if(v === undefined || v === null || v === "" && k !== "groupe" && k !== "nom") delete b[k]; else b[k] = cp(v);
    }
    const c = CB.valider({ racks: [] }, "racks", Object.assign({}, b, { id: "baie", nom: b.nom || "baie" }));
    if(c.length) return { code: c[0].startsWith("champ-requis") ? "baie-invalide" : c[0] };
    if(["u", "arriere", "norme", "panneau", "pas"].some(k => champs && k in champs)){
      const avant = preparer(projet);
      for(const m of montagesDe(p, id)){
        const r = conflit(p, base, m, m.id);
        if(r && !conflit(avant, base, m, m.id)) return { code: "baie-occupee" };
      }
    }
    return p;
  }
  function supprimerBaie(projet, id){
    const p = preparer(projet);
    p.baies = p.baies.filter(b => b.id !== id);
    p.montages = p.montages.filter(m => m.baie !== id);
    return p;
  }
  // Copie d'une baie avec ses accessoires ; les appareils (uniques) restent dans l'original.
  function dupliquerBaie(projet, id){
    const p = preparer(projet), b = baie(p, id);
    if(!b) return { code: "baie-inconnue" };
    const n = cp(b);
    n.id = RBW.projet.nouvelId(p, "baies"); n.nom = nomLibre(p, b.nom);
    p.baies.splice(p.baies.indexOf(b) + 1, 0, n);
    for(const m of montagesDe(p, id)) if(m.accessoire) p.montages.push(Object.assign(cp(m), { id: RBW.projet.nouvelId(p, "montages"), baie: n.id }));
    return { projet: p, id: n.id };
  }
  // Décale la baie d'un rang parmi celles du même groupe (sens : -1 à gauche, 1 à droite).
  function deplacerBaie(projet, id, sens){
    const p = preparer(projet), b = baie(p, id);
    if(!b) return p;
    const g = p.baies.filter(x => (x.groupe || "") === (b.groupe || "")), autre = g[g.indexOf(b) + (sens < 0 ? -1 : 1)];
    if(autre){ const i = p.baies.indexOf(b), j = p.baies.indexOf(autre); p.baies[i] = autre; p.baies[j] = b; }
    return p;
  }
  // Groupes dans l'ordre de première apparition : [{nom, baies}].
  function groupes(projet, ids){
    const r = [];
    for(const b of projet.baies || []){
      if(ids && !ids.includes(b.id)) continue;
      const nom = b.groupe || "";
      let g = r.find(x => x.nom === nom);
      if(!g) r.push(g = { nom, baies: [] });
      g.baies.push(b);
    }
    return r;
  }

  // ---- encombrement --------------------------------------------------------------------------------
  // Hauteur d'un appareil en mm : {mm, sur}. Ordre : appareil posé, mesures importées, fiche de la base, 1U par défaut.
  function hauteurAppareil(a, base){
    const f = ficheDe(base, a), i = (a && a.infos) || {};
    if(a && bon(a.u)) return { mm: a.u * U_MM, sur: !a.uAVerifier };
    if(bon(i.hauteurMm)) return { mm: i.hauteurMm, sur: true };
    if(f && bon(f.u)) return { mm: f.u * U_MM, sur: !f.uAVerifier };
    return { mm: U_MM, sur: false };
  }
  // Nombre d'unités de la baie : un équipement de n U du standard 44,45 mm garde n U dans un rack au même pas.
  const enUnites = (mm, pas) => Math.max(1, Math.ceil((mm - 3) / pas));
  const premier = (...v) => v.find(bon);
  // Encombrement d'un montage : {nom, detail, largeur, pleine, profondeur, poids, estimes: ["profondeur", "poids"]}.
  // pleine : occupe toute la largeur des façades.
  function gabarit(projet, base, m, b){
    const c = cotes(b || baie(projet, m.baie)), estimes = [];
    let nom, detail = "", l, d, kg;
    if(m.accessoire){
      const acc = ACCESSOIRES[m.accessoire] || ACCESSOIRES.autre;
      nom = m.nom || RBW.TXT.ui.rack.accessoires[m.accessoire] || RBW.TXT.ui.rack.accessoires.autre;
      l = m.largeur; d = premier(m.profondeur, acc.profondeur); kg = m.poids;
    }else{
      const a = appareil(projet, m.appareil) || {}, i = a.infos || {}, f = ficheDe(base, a) || {};
      nom = a.nom || a.modele || m.appareil;
      detail = [a.marque, a.modele].filter(Boolean).join(" ");
      if(detail === nom || a.modele === nom) detail = a.marque || "";
      l = premier(m.largeur, a.largeur, i.largeurMm, f.largeur);
      d = premier(m.profondeur, a.profondeur, i.profondeurMm, f.profondeur);
      kg = premier(m.poids, a.poids, i.poidsKg, f.poids);
      if(!bon(d)){ d = (a.ports || []).some(q => q.faces) ? ACCESSOIRES.patch.profondeur : PROFONDEUR_DEFAUT; estimes.push("profondeur"); }
      if(!bon(kg)) estimes.push("poids");
    }
    // un châssis de 420 à 450 mm dans un rack 19" porte des équerres : façade pleine largeur
    const pleine = !bon(l) || (l >= c.ouverture * 0.9 && l <= c.panneau + EPS);
    return { nom, detail, largeur: pleine ? c.panneau : l, pleine, profondeur: d, poids: bon(kg) ? kg : 0, estimes };
  }
  // Connectique d'un bandeau : {genre: "patch" | "prises", nombre, rangees, parRangee: [..], connecteur, interrupteur, fixe}, ou null
  // si ce matériel n'est pas un bandeau. fixe : appareil du câblage, le nombre est celui de ses ports de patch.
  function connectique(projet, m){
    let genre = BANDEAUX[m.accessoire] ? m.accessoire : null, nombre = m.nombre, connecteur = m.connecteur, fixe = false;
    if(m.appareil){
      const q = ((appareil(projet, m.appareil) || {}).ports || []).filter(x => x && x.faces && !x.masque);
      if(!q.length) return null;
      genre = "patch"; fixe = true; nombre = q.length;
      if(!connecteur) connecteur = (q[0].faces.avant && q[0].faces.avant.connecteur) || undefined;
    }
    if(!genre) return null;
    const n = nombre || BANDEAUX[genre].nombre, r = Math.min(n, m.rangees || BANDEAUX[genre].rangees), parRangee = [];
    for(let i = 0; i < r; i++) parRangee.push(Math.floor(n / r) + (i < n % r ? 1 : 0));
    return { genre, nombre: n, rangees: r, parRangee, connecteur: connecteur || null, interrupteur: genre === "prises" && m.interrupteur ? m.interrupteur : null, fixe };
  }
  const entier = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
  const BANDEAU_VALIDE = { nombre: (v) => entier(v, NOMBRE_MAX), rangees: (v) => entier(v, RANGEES_MAX), connecteur: (v) => typeof v === "string", interrupteur: (v) => INTERRUPTEURS.includes(v) };
  // Intervalle horizontal occupé, depuis le bord gauche des façades vu de la face du montage.
  function intervalle(c, g, decalage){
    if(g.pleine) return [0, c.panneau];
    const x = (c.panneau - c.ouverture) / 2 + (decalage || 0);
    return [x, x + g.largeur];
  }
  const croise = (a0, a1, b0, b1) => a0 < b1 - EPS && b0 < a1 - EPS;
  const memesU = (m, n) => m.u < n.u + n.haut && n.u < m.u + m.haut;
  // Un matériel peut être posé sur une étagère de la même face : les deux partagent leurs unités.
  const surEtagere = (m, n) => (m.accessoire === "etagere") !== (n.accessoire === "etagere");

  // Code du premier conflit d'un montage (placé ou envisagé), ou null. ignore : id du montage déplacé.
  function conflit(projet, base, m, ignore){
    const b = baie(projet, m.baie);
    if(!b) return "baie-inconnue";
    const c = cotes(b);
    if(!Number.isInteger(m.u) || !Number.isInteger(m.haut) || m.haut < 1 || m.u < 1 || m.u + m.haut - 1 > c.u) return "hors-baie";
    if(m.face === "arriere" && !b.arriere) return "sans-montants-arriere";
    const g = gabarit(projet, base, m, b), [x0, x1] = intervalle(c, g, m.decalage);
    if(x0 < -EPS || x1 > c.panneau + EPS || (!g.pleine && g.largeur > c.ouverture + EPS)) return "trop-large";
    for(const n of montagesDe(projet, m.baie)){
      if(n.id === ignore || n.face !== m.face || !memesU(m, n) || surEtagere(m, n)) continue;
      const [y0, y1] = intervalle(c, gabarit(projet, base, n, b), n.decalage);
      if(croise(x0, x1, y0, y1)) return "place-occupee";
    }
    return null;
  }
  // Décalages à essayer pour un matériel étroit : demandé, puis contre chaque voisin, puis bord gauche et droit.
  function decalageLibre(projet, base, m, ignore){
    if(!conflit(projet, base, m, ignore)) return m.decalage || 0;
    const b = baie(projet, m.baie);
    if(!b) return null;
    const c = cotes(b), g = gabarit(projet, base, m, b);
    if(g.pleine) return null;
    const marge = (c.panneau - c.ouverture) / 2, essais = [0, c.ouverture - g.largeur];
    for(const n of montagesDe(projet, m.baie)){
      if(n.id === ignore || n.face !== m.face || !memesU(m, n)) continue;
      const [y0, y1] = intervalle(c, gabarit(projet, base, n, b), n.decalage);
      essais.push(y1 - marge, y0 - marge - g.largeur);
    }
    const voulu = m.decalage || 0;
    for(const d of essais.filter(d => d > -EPS && d + g.largeur <= c.ouverture + EPS).sort((a, z) => Math.abs(a - voulu) - Math.abs(z - voulu)))
      if(!conflit(projet, base, Object.assign({}, m, { decalage: d }), ignore)) return Math.max(0, Math.round(d * 10) / 10);
    return null;
  }

  // ---- montages ------------------------------------------------------------------------------------
  // Montage envisagé : d = { baie, appareil | accessoire, u, face?, haut?, decalage?, nom? }. Un appareil déjà monté est déplacé.
  function esquisse(projet, base, d){
    const deja = d.id ? montage(projet, d.id) : d.appareil ? (projet.montages || []).find(m => m.appareil === d.appareil) : null;
    const b = baie(projet, d.baie) || baie(projet, deja && deja.baie);
    if(!b) return null;
    const c = cotes(b);
    let m;
    if(deja) m = cp(deja);
    else{
      m = { id: null, baie: b.id, u: 1, haut: 1, face: "avant", decalage: 0 };
      if(d.appareil){
        const h = hauteurAppareil(appareil(projet, d.appareil), base);
        m.appareil = d.appareil; m.haut = enUnites(h.mm, c.pas);
        if(!h.sur) m.aVerifier = true;
      }else{ m.accessoire = ACCESSOIRES[d.accessoire] ? d.accessoire : "autre"; m.haut = ACCESSOIRES[m.accessoire].haut; }
    }
    m.baie = b.id;
    for(const k of ["u", "face", "haut", "decalage", "nom"]) if(d[k] !== undefined) m[k] = d[k];
    return m;
  }
  function placer(projet, base, d){
    const p = preparer(projet);
    if(d.appareil && !appareil(p, d.appareil)) return { code: "appareil-inconnu" };
    const m = esquisse(p, base, d);
    if(!m) return { code: "baie-inconnue" };
    const dec = decalageLibre(p, base, m, m.id);
    if(dec === null) return { code: conflit(p, base, m, m.id) };
    m.decalage = dec;
    if(m.id) p.montages[p.montages.findIndex(x => x.id === m.id)] = m;
    else{ m.id = RBW.projet.nouvelId(p, "montages"); p.montages.push(m); }
    return { projet: p, id: m.id };
  }
  // Première position libre, en partant du haut de la baie (u cherché : le plus haut possible), ou null.
  function premierePlace(projet, base, d){
    const b = baie(projet, d.baie);
    if(!b) return null;
    for(let u = b.u; u >= 1; u--){
      const m = esquisse(projet, base, Object.assign({}, d, { u }));
      if(m && decalageLibre(projet, base, m, m.id) !== null) return u;
    }
    return null;
  }
  function modifierMontage(projet, base, id, champs){
    const p = preparer(projet), m = montage(p, id);
    if(!m) return { code: "montage-inconnu" };
    const avant = conflit(p, base, m, id), avantType = m.accessoire;
    for(const k of ["u", "haut", "face", "decalage", "nom", "largeur", "profondeur", "poids", "baie", "aVerifier", "accessoire", "nombre", "rangees", "connecteur", "interrupteur"]){
      if(!champs || !(k in champs)) continue;
      const v = champs[k];
      if(v === undefined || v === null || v === "" || v === false) delete m[k]; else m[k] = cp(v);
    }
    if(m.decalage === undefined) m.decalage = 0;
    for(const k of Object.keys(BANDEAU_VALIDE)) if(m[k] !== undefined && !BANDEAU_VALIDE[k](m[k])) return { code: "connectique-invalide" };
    if(champs && "accessoire" in champs && champs.accessoire !== avantType) for(const k of Object.keys(BANDEAU_VALIDE)) if(!(k in champs)) delete m[k];
    if(champs && champs.nombre && !("rangees" in champs) && m.rangees > champs.nombre) m.rangees = champs.nombre;
    const nb = connectique(p, m);
    if(nb && m.rangees > nb.nombre) return { code: "connectique-invalide" };
    const r = conflit(p, base, m, id);
    if(r && r !== avant) return { code: r };
    return p;
  }
  function retirer(projet, ids){
    const set = new Set(ids || []), p = preparer(projet);
    p.montages = p.montages.filter(m => !set.has(m.id));
    return p;
  }
  const aPlacer = (projet) => { const pris = new Set((projet.montages || []).map(m => m.appareil)); return projet.appareils.filter(a => !pris.has(a.id)); };

  // ---- contrôle et bilan ---------------------------------------------------------------------------
  // Points à revoir d'une baie : [{niveau: "erreur" | "avertissement" | "info", code, montage, autre?, valeur?}].
  function controler(projet, base, id){
    const b = baie(projet, id), r = [];
    if(!b) return r;
    const c = cotes(b), l = montagesDe(projet, id), g = new Map(l.map(m => [m.id, gabarit(projet, base, m, b)]));
    l.forEach((m, i) => {
      const k = conflit(projet, base, m, m.id), gm = g.get(m.id);
      if(k) r.push({ niveau: "erreur", code: k, montage: m.id });
      if(gm.profondeur > c.profondeurUtile + EPS){
        const dehors = gm.profondeur > c.profondeur;
        r.push({ niveau: dehors && !gm.estimes.includes("profondeur") ? "erreur" : "avertissement", code: "trop-profond", montage: m.id, valeur: Math.round(gm.profondeur - c.profondeurUtile) });
      }
      for(const n of l.slice(i + 1)){
        if(n.face === m.face || !memesU(m, n)) continue;
        const gn = g.get(n.id), [x0, x1] = intervalle(c, gm, m.decalage), [y0, y1] = intervalle(c, gn, n.decalage);
        if(croise(x0, x1, c.panneau - y1, c.panneau - y0) && gm.profondeur + gn.profondeur > c.profondeurUtile + EPS)
          r.push({ niveau: "avertissement", code: "profondeur-croisee", montage: m.id, autre: n.id, valeur: Math.round(gm.profondeur + gn.profondeur - c.profondeurUtile) });
      }
      if(m.aVerifier) r.push({ niveau: "info", code: "hauteur-a-verifier", montage: m.id });
    });
    const s = bilan(projet, base, id);
    if(bon(b.chargeMax) && s.poidsMateriel > b.chargeMax) r.push({ niveau: "erreur", code: "trop-lourd", valeur: Math.round(s.poidsMateriel - b.chargeMax) });
    const ordre = { erreur: 0, avertissement: 1, info: 2 };
    return r.sort((x, y) => ordre[x.niveau] - ordre[y.niveau]);
  }
  // {u, libres: unités sans rien à l'avant, libresArriere, poids: total connu (baie comprise), poidsMateriel, poidsInconnus}.
  function bilan(projet, base, id){
    const b = baie(projet, id), n = { avant: new Set(), arriere: new Set() };
    let poids = 0, inconnus = 0;
    for(const m of montagesDe(projet, id)){
      for(let u = m.u; u < m.u + m.haut; u++) if(u >= 1 && u <= b.u) (n[m.face] || n.avant).add(u);
      const g = gabarit(projet, base, m, b);
      poids += g.poids; if(g.estimes.includes("poids")) inconnus++;
    }
    const arrondi = (v) => Math.round(v * 10) / 10;
    return { u: b.u, libres: b.u - n.avant.size, libresArriere: b.arriere ? b.u - n.arriere.size : 0, poids: arrondi(poids + (bon(b.poids) ? b.poids : 0)),
      poidsMateriel: arrondi(poids), poidsInconnus: inconnus, poidsBaie: bon(b.poids) ? b.poids : 0 };
  }

  // Fichier modifié à la main : écarte ou répare ce qui empêcherait d'afficher les baies (appelé par projet.ouvrir).
  function normaliser(o, note){
    for(const t of ["baies", "montages"]){
      if(o[t] === undefined) o[t] = [];
      if(!Array.isArray(o[t])){ note("projet", null, t); o[t] = []; }
      const vus = new Set();
      o[t] = o[t].filter(e => {
        const ok = !!e && typeof e === "object" && typeof e.id === "string" && e.id && !vus.has(e.id);
        if(ok) vus.add(e.id); else note(t === "baies" ? "baie" : "montage", e && typeof e.id === "string" ? e.id : null, "id");
        return ok;
      });
    }
    for(const b of o.baies){
      for(const k of ["nom", "groupe", "modele"]) if(typeof b[k] !== "string"){ if(b[k] !== undefined) note("baie", b.id, k); b[k] = ""; }
      if(!CB.NORMES_RACK[b.norme]){ note("baie", b.id, "norme"); b.norme = "19p"; }
      if(!CB.GENRES_RACK.includes(b.genre)){ if(b.genre !== undefined) note("baie", b.id, "genre"); b.genre = "autre"; }
      if(!(Number.isInteger(b.u) && b.u >= 1 && b.u <= 100)){ note("baie", b.id, "u"); b.u = 12; }
      for(const k of ["largeur", "hauteur", "profondeur", "profondeurUtile", "panneau", "pas", "poids", "chargeMax"]) if(b[k] !== undefined && !bon(b[k])){ note("baie", b.id, k); delete b[k]; }
      b.arriere = !!b.arriere;
    }
    const ids = new Set(o.baies.map(b => b.id)), app = new Set(o.appareils.map(a => a.id)), pris = new Set();
    o.montages = o.montages.filter(m => {
      const ok = ids.has(m.baie) && (m.appareil ? app.has(m.appareil) && !pris.has(m.appareil) : typeof m.accessoire === "string") && Number.isInteger(m.u);
      if(!ok){ note("montage", m.id, "baie"); return false; }
      if(m.appareil) pris.add(m.appareil);
      if(!(Number.isInteger(m.haut) && m.haut >= 1)){ note("montage", m.id, "haut"); m.haut = 1; }
      if(m.face !== "avant" && m.face !== "arriere"){ note("montage", m.id, "face"); m.face = "avant"; }
      if(m.accessoire && !ACCESSOIRES[m.accessoire]) m.accessoire = "autre";
      if(typeof m.decalage !== "number" || !Number.isFinite(m.decalage)) m.decalage = 0;
      for(const k of ["largeur", "profondeur", "poids"]) if(m[k] !== undefined && !bon(m[k])){ note("montage", m.id, k); delete m[k]; }
      for(const k of Object.keys(BANDEAU_VALIDE)) if(m[k] !== undefined && !BANDEAU_VALIDE[k](m[k])){ note("montage", m.id, k); delete m[k]; }
      if(m.nom !== undefined && typeof m.nom !== "string"){ note("montage", m.id, "nom"); delete m.nom; }
      return true;
    });
  }

  RBW.baies = { ACCESSOIRES, NOMBRE_MAX, RANGEES_MAX, connectique, baie, montage, montagesDe, cotes, ajouterBaie, modifierBaie, supprimerBaie, dupliquerBaie, deplacerBaie, groupes,
    hauteurAppareil, enUnites, gabarit, intervalle, conflit, decalageLibre, esquisse, placer, premierePlace, modifierMontage, retirer, aPlacer, controler, bilan, normaliser };
})(window.RBW);

"use strict";
// Import d'un devis : lignes lues (PDF, Excel, CSV ou texte collé), quantités, équipements retrouvés dans la base, puis pose sans liaison.
// lignesDe / lignesTexte, analyser et poser sont pures ; ouvrir(ctx, fichier) affiche les deux fenêtres (choix du fichier, vérification).
window.RBW = window.RBW || {};
(function(RBW){
  const T = () => RBW.TXT.ui.devis;
  const TOTAL_MAX = 400, BEAUCOUP = 20;   // au-delà de 20 d'un coup (dalles, enceintes…), la ligne n'est pas cochée d'office
  const cle = (v) => CB.slug(String(v == null ? "" : v).replace(/\+/g, " plus ").replace(/[×✕]/g, "x")).replace(/-/g, " ").trim();
  const erreur = (code) => Object.assign(new Error(code), { code });

  // ---- lecture : tout devient [{cellules: [{t, x, l}]}] ---------------------------------------------------------
  const enCellules = (l) => ({ cellules: l.map((v, i) => ({ t: String(v == null ? "" : v).replace(/\s+/g, " ").trim(), x: i * 100, l: 90 })).filter(c => c.t) });
  function lignesTexte(texte){
    return String(texte).split(/\r\n|\r|\n/).map(l => enCellules(l.split(/\t| {3,}/))).filter(l => l.cellules.length);
  }
  function lignesDe(octets){
    const o = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    if(CB.pdf.est(o)) return CB.pdf.lire(o);
    const r = CB.tableur.lire(o);
    if(r.genre !== "tableau") throw erreur("pas-un-tableau");
    return r.feuilles.flatMap(f => f.lignes.map(enCellules).filter(l => l.cellules.length).map(l => Object.assign(l, { page: f.nom })));
  }

  // ---- lignes du devis --------------------------------------------------------------------------------------------
  const TITRE_QTE = /^(q|qt|qte|qtes|qty|quant|quantite|quantites|quantity|nb|nbre|nombre|units|unites|pieces)$/;
  const TITRE_NOM = /\b(designations?|descriptions?|articles?|libelles?|produits?|equipements?|equipment|materiels?|items?|references?|ref|modeles?|models?|products?|noms?|names?|intitules?|prestations?|details?)\b/;
  // Argent, personnes, en-têtes : jamais du matériel, même si un modèle y est cité.
  const JAMAIS = /\b(sous total|total|subtotal|tva|vat|ttc|remise|discount|acompte|deposit|solde|siret|siren|iban|bic|rcs|capital|telephone|tel|email|page|devis|quote|quotation|facture|invoice|client|validite|conditions|techniciens?|technicians?|regisseurs?|ingenieurs?|engineers?|operateurs?|operators?|cadreurs?|monteurs?|electriciens?|chauffeurs?|crew|labou?r|main d oeuvre|heures?|hours?|journees?|hebergement|hotel|repas|catering|deplacements?|travel|defraiements?|per diem|transports?|livraisons?|shipping|delivery|assurances?|insurance|forfaits?|frais|fees?|eco participation)\b/;
  // Première chose nommée par la désignation : accessoire, ou équipement (avec sa catégorie dans la base, "" si aucune ne convient).
  const ACCESSOIRE = new RegExp("\\b(?:" + ["cables?", "cabl(?:age|ing)s?", "cordons?", "rallonges?", "prolon\\w*", "jarretieres?", "links?", "patch", "multi", "multipaires?", "eclates?", "tourets?", "leads?", "looms?", "fibres?", "fiber", "adapta\\w*", "adapters?", "coupleurs?", "raccords?",
    "embases?", "splits?", "bagues?", "alimentations?", "transfo\\w*", "power supply", "psu", "batteries?", "chargeurs?", "piles?", "modules?", "transceivers?", "sfp", "consommables?", "consumables?", "gaffers?", "rouleaux?", "passages? de cables?", "flight ?cases?", "fly ?cases?",
    "housses?", "valises?", "sacs?", "malles?", "bags?", "cases?", "transflex", "paniers?", "panieres?", "baies?", "rack \\d+ (?:u|unites?)", "rack 19", "flexracks?", "tiroirs?", "reglettes?", "barquettes?", "boitier raccord", "boitiers? \\d+m", "boitiers? rackables?", "supports?", "kit de montage", "equerres?", "platines?", "plateaux?",
    "plaques?", "pieds?", "trepieds?", "tripods?", "tetes? fluides?", "doll(?:y|ies)", "grues?", "pan bars?", "ground spreaders?", "touch go", "tubes?", "colliers?", "crochets?", "manilles?", "elingues?", "sangles?", "guindes?", "garcettes?", "straps?", "bumpers?", "accroches?", "structures?", "ponts?", "praticables?",
    "quick triggers?", "cadres?", "frames?", "chaises?", "tabourets?", "tables?", "tapis", "optiques?", "objectifs?", "lens(?:es)?", "bati", "viseurs?", "viewfinders?", "reports? de commande", "telecommandes?", "claviers?", "souris", "keyboards?", "mouse", "casques?", "oreillettes?", "headsets?", "logiciels?", "software",
    "licen[cs]es?", "options?", "garanties?", "warranty", "ssd", "disques?", "cartes? (?:sd|memoire)", "pinceaux?", "tournevis", "visserie", "prestations?", "installations?", "montages?", "demontages?", "equipements?", "diffusion", "captation", "preparation", "periode", "divers"].join("|") + ")\\b");
  const EQUIPEMENTS = [
    [/\b(smart panels?|beltpacks?|boitiers? bolero|postes? intercom)\b/, "poste-intercom"],
    [/\b(unites? de commande camera|ccu|panneaux? de commande|pupitres?|remote panels?|control panels?|(?:advanced |smart )?panel (?:\d+|grille|videohub)|controleurs?|controllers?|stream ?deck|surfaces? de controle)\b/, "controleur"],
    [/\b(antennes?(?: \w+)? dect|interfaces? intercom)\b/, "interface-intercom"], [/\b(intercomm?s?|matrices? inter\w*)\b/, "station-intercom"],
    [/\b(cameras?|camescopes?|camcorders?|tourelles?|ptz)\b/, "camera"], [/\b(melangeurs? video|melangeurs?|switchers?|vision mixers?)\b/, "melangeur"], [/\b(enregistreurs?|recorders?|lecteurs? video)\b/, "enregistreur"],
    [/\b((?:micro )?convertisseurs?|converters?|embedd?ers?|desembedd?ers?|deports? fibre|emetteurs?(?: \w+)? fibre|recepteurs?(?: \w+)? fibre|transmetteurs?|extenders?)\b/, "convertisseur"], [/\b(distributeurs?|splitters? (?:sdi|hdmi|video))\b/, "distribution-video"],
    [/\b(grilles?(?: \w+)?(?: de commutation)?|matrices?|video ?hub|routers? video)\b/, "matrice-video"], [/\b(moniteurs?|monitors?|ecrans?|televiseurs?|tv|lcd|multiview\w*)\b/, "moniteur"], [/\b(video ?projecteurs?|projectors?|vp)\b/, "projecteur-video"],
    [/\b(media ?serveurs?|serveurs?|media servers?|ordinateurs?|laptops?|pc|mac ?books?|mac book|mac mini|computers?)\b/, "serveur-media"], [/\b(processeurs?(?: \w+)? led|scalers?|sending|led controllers?|image pro\w*)\b/, "processeur-led"],
    [/\b(encodeurs?|decodeurs?|encoders?|decoders?)\b/, "encodeur-decodeur"], [/\bdalles?|led panels?\b/, ""],
    [/\b(consoles? lumiere|lighting consoles?)\b/, "console-lumiere"], [/\b(consoles?|mixeurs?|mixers?|mixettes?)\b/, "console-audio"], [/\b(stage ?box|boitiers? de scene|rack \d+ ?in)\b/, "stagebox"], [/\b(amplis?|amplificateurs?|amplifiers?)\b/, "amplificateur"],
    [/\b(enceintes?|retours?|subs?|subwoofers?|speakers?|loudspeakers?)\b/, "enceinte"], [/\b(micros?|microphones?|recepteurs?|receivers?|systemes? hf)\b/, "micro-hf"], [/\b(interfaces?(?: \w+)? (?:audio|usb)|cartes? son)\b/, "interface-audio"], [/\b(interfaces?(?: \w+){0,3} (?:tally|gpio))\b/, "interface-gpio"],
    [/\b((?:giga )?switch(?:e?s)?)\b/, "switch"], [/\b(routeurs?|routers?)\b/, "routeur"], [/\b(points? d acces|access points?|bornes? wi ?fi)\b/, "point-acces"], [/\b(projecteurs?|lyres?|moving heads?|par led|wash|spots?)\b/, "projecteur-lumiere"], [/\b(gradateurs?|dimmers?)\b/, "gradateur"],
    [/\b(armoires?|distributions? electriques?|power distro)\b/, "distribution-electrique"], [/\b(onduleurs?|ups)\b/, "onduleur"]
  ];
  // Rayons d'un parc de location qui ne contiennent pas d'équipement à câbler.
  const RAYON_ACCESSOIRE = /^(structures?|cablages?|textes?|f cases?|flight ?cases?|amenag\w*|ventes?|consommables?|transports?|personnels?|accroches?|levage)$/;
  // -> {accessoire, categorie (null : rien de connu)}
  function nature(k){
    const a = ACCESSOIRE.exec(k);
    let meilleur = null;
    for(const [re, categorie] of EQUIPEMENTS){ const m = re.exec(k); if(m && (!meilleur || m.index < meilleur.i)) meilleur = { i: m.index, categorie }; }
    return a && (!meilleur || a.index <= meilleur.i) ? { accessoire: true, categorie: null } : { accessoire: false, categorie: meilleur ? meilleur.categorie : null };
  }

  // « 2 », « 2,00 », « x2 », « 2 pcs » -> 2 ; sinon null (« 450,50 », « 12 € »).
  function quantite(t){
    const m = /^(?:x\s*)?(\d{1,4})(?:[.,]0{1,3})?\s*(?:x|u|un|pcs?|pces?|pi[eè]ces?|unit[eé]?s?|ens|ea)?\.?$/i.exec(String(t).trim().replace(/[×✕]/g, "x"));
    const n = m ? Number(m[1]) : 0;
    return n > 0 ? n : null;
  }
  const nombreSeul = (t) => /^[\s\d.,'%€$£+-]*\d[\s\d.,'%€$£+-]*(eur|euros?|ht|ttc|usd|gbp|chf|j|h|jours?|days?|kg|w)?\.?$/i.test(t) || quantite(t) !== null;

  // Quantité d'une ligne sous la colonne « Qté » : cellule numérique qui la recouvre, sinon la plus proche.
  function sousColonne(cellules, col){
    const centre = (x) => x.x + x.l / 2;
    const c = cellules.flatMap(x => {   // « 2 3 » : deux colonnes serrées (mais « 1 050 » est un nombre)
      const m = /^\d{1,3}( \d{1,2})+$/.test(x.t) ? x.t.split(" ") : null;
      return m ? m.map((t, i) => ({ t, x: x.x + x.l * i / m.length, l: x.l / m.length })) : [x];
    });
    const v = c.filter(x => quantite(x.t) !== null).map(x => ({ x, d: Math.abs(centre(x) - centre(col)), dessus: x.x <= col.x + col.l && x.x + x.l >= col.x }))
      .filter(x => x.dessus || x.d <= 28).sort((a, b) => a.d - b.d)[0];
    return v ? quantite(v.x.t) : null;
  }
  // PDF : une rangée du tableau peut tenir sur plusieurs lignes de texte, la quantité étant en haut ou au milieu. Les lignes serrées forment
  // une rangée ; si plusieurs quantités s'y trouvent (tableau dense), chaque ligne va à la quantité du dessus, ou à la plus proche ; mais un
  // modèle de la base va à la quantité voisine qui n'en a pas encore. modele(texte) -> id ou null.
  function rangees(lignes, col, modele){
    const r = [];
    let bloc = [];
    const fusion = (l) => {
      const colonnes = [];
      for(const x of l) for(const c of x.cellules){
        const k = colonnes.find(k => k.some(d => (c.x < d.x + d.l && d.x < c.x + c.l) || Math.abs(c.x - d.x) < 4));
        if(k) k.push(c); else colonnes.push([c]);
      }
      const bord = (k) => Math.min(...k.map(c => c.x));
      return { cellules: colonnes.sort((a, b) => bord(a) - bord(b)).flat(), parties: l.map(x => x.cellules.map(c => c.t).join(" ")) };
    };
    const vider = () => {
      const n = bloc.map(l => sousColonne(l.cellules, col)), ancres = bloc.map((l, i) => i).filter(i => n[i] !== null);
      if(!ancres.length) r.push(...bloc);
      else if(ancres.length === 1) r.push(Object.assign(fusion(bloc), { nombre: n[ancres[0]] }));
      else{
        const haut = ancres[0] === 0 && bloc[0].cellules.some(c => !nombreSeul(c.t)), groupes = new Map(ancres.map(i => [i, []]));
        const m = bloc.map(l => modele(l.cellules.map(c => c.t).join(" ")));
        bloc.forEach((l, i) => {
          const dessus = ancres.filter(a => a <= i).pop(), dessous = ancres.find(a => a >= i);
          let a = haut ? dessus : ancres.slice().sort((a, b) => Math.abs(bloc[a].y - l.y) - Math.abs(bloc[b].y - l.y))[0];
          if(m[i] && a !== i && m[a] && m[a] !== m[i]){ const autre = a === dessus ? dessous : dessus; if(autre !== undefined && !m[autre]) a = autre; }
          groupes.get(a).push(l);
        });
        for(const [i, g] of groupes) r.push(Object.assign(fusion(g), { nombre: n[i] }));
      }
      bloc = [];
    };
    for(const l of lignes){
      const p = bloc[bloc.length - 1];
      if(p && (p.page !== l.page || p.y - l.y > Math.max(p.corps, l.corps) * 1.65)) vider();
      bloc.push(l);
    }
    vider();
    return r;
  }
  // ---- mise en tableau ---------------------------------------------------------------------------------------------
  const TYPES = [["designation", /^(designations?|descriptions?|libelles?|intitules?|articles?|produits?|products?|equipements?|equipment|materiels?|items?|noms?|names?|modeles?|models?|prestations?|details?)\b/],
    ["reference", /^(references?|refs?|codes?|sku|part number)\b/], ["marque", /^(marques?|brands?|fabricants?|manufacturers?|constructeurs?)\b/], ["groupe", /^(groupes?|familles?|categories?|category|types?|rayons?|groups?)\b/]];
  // Ligne d'en-tête : {quantites: [{x, l}], titres: [{type, x}], lignes: n}, ou null. Dans un PDF, les titres d'un même tableau peuvent être à des hauteurs voisines.
  function entete(lignes, i){
    const l = lignes[i], estTitre = (c) => cle(c.t).split(" ").length <= 4;
    if(!l.cellules.some(c => TITRE_NOM.test(cle(c.t)) && estTitre(c))) return null;
    let a = i, b = i;
    if(l.corps){
      const pres = (x) => x && x.page === l.page && Math.abs(x.y - l.y) <= l.corps * 1.6;
      while(pres(lignes[a - 1])) a--;
      while(pres(lignes[b + 1])) b++;
      // une ligne de données serrée contre l'en-tête n'en fait pas partie
      while(b > i && lignes[b].cellules.some(c => quantite(c.t) !== null)) b--;
      while(a < i && lignes[a].cellules.some(c => quantite(c.t) !== null)) a++;
    }
    const c = lignes.slice(a, b + 1).flatMap(x => x.cellules);
    if(c.some(x => quantite(x.t) !== null)) return null;
    const quantites = [], titres = [];
    for(const x of c){
      // deux titres serrés (« Qté Jours ») peuvent être lus d'un bloc
      const mots = cle(x.t).split(" "), total = mots.join(" ").length;
      if(mots.length > 4) continue;
      let avant = 0;
      for(const m of mots){
        const p = x.x + x.l * avant / total;
        if(TITRE_QTE.test(m)) quantites.push({ x: p, l: x.l * m.length / total });
        avant += m.length + 1;
      }
      const t = TYPES.find(t => t[1].test(mots.join(" ")));
      titres.push({ type: TITRE_QTE.test(mots[0]) ? "quantite" : t ? t[0] : "autre", x: x.x });
    }
    if(!quantites.length || !titres.some(t => t.type === "designation" || t.type === "reference") ) return null;
    return { quantites, titres: titres.sort((x, y) => x.x - y.x), de: a, a: b };
  }
  // Lignes -> [{cellules, tableau: null | {col, titres}, nombre?, parties?}] : tableaux repérés, en-têtes et pieds de page répétés retirés, colonnes séparées, rangées réunies.
  function ranger(lignes, modele){
    const blocs = [{ t: null, l: [] }], repetes = new Map(), pied = (l) => l.page + "" === l.page || !l.corps ? null : Math.round(l.y) + " " + l.cellules.map(c => c.t).join(" ");
    for(const l of lignes){ const k = pied(l); if(k){ if(!repetes.has(k)) repetes.set(k, new Set()); repetes.get(k).add(l.page); } }
    for(let i = 0; i < lignes.length; i++){
      const t = entete(lignes, i), b = blocs[blocs.length - 1];
      if(t){
        // haut de page répété avant cet en-tête (et lignes de l'en-tête déjà rangées)
        while(b.l.length && lignes[i].corps && (b.t ? b.l[b.l.length - 1].page === lignes[i].page && !blocs.some(x => x.t && x.page === lignes[i].page) : lignes.indexOf(b.l[b.l.length - 1]) >= t.de)) b.l.pop();
        blocs.push({ t, page: lignes[i].page, l: [] });
        i = t.a;
      }else b.l.push(lignes[i]);
    }
    const r = [];
    for(const b of blocs){
      if(!b.t){ r.push(...b.l.map(l => ({ cellules: l.cellules, tableau: null }))); continue; }
      const corps = b.l.filter(l => { const k = pied(l); return !k || repetes.get(k).size < 2 || b.t.quantites.some(q => sousColonne(l.cellules, q) !== null); });
      // début de chaque colonne : abscisse où commencent le plus de textes, le titre étant souvent centré ; un texte qui franchit un début est recoupé
      const parMots = (c) => c.p && c.p.reduce((s, p) => s + p.t.trim().length, 0) / c.p.length >= 3;   // certains PDF placent les lettres une à une
      const departs = [];
      corps.forEach((l, n) => { for(const c of l.cellules) for(const p of parMots(c) ? c.p : [c]){ const d = departs.find(d => Math.abs(d.x - p.x) <= 1); if(d) d.n.add(n); else departs.push({ x: p.x, n: new Set([n]) }); } });
      const titres = b.t.titres.map((t, i) => {
        const avant = i ? b.t.titres[i - 1].x : -Infinity, d = departs.filter(d => d.x <= t.x + 2 && d.x > avant + 2).sort((x, y) => y.n.size - x.n.size)[0];
        return { type: t.type, x: t.type === "quantite" || !d ? t.x : d.x, n: d ? d.n.size : 0 };
      });
      const bords = titres.filter(t => t.type !== "quantite" && t.n >= 3).map(t => t.x), finTexte = Math.min(...b.t.quantites.map(q => q.x)) - 12;
      const couper = (c) => {
        if(!c.p || c.p.length < 2) return [c];
        const g = [];
        c.p.forEach((p, i) => {
          // quantité collée au bout d'une longue désignation : la fin du texte, sous la colonne « Qté », n'a que des chiffres
          const nombre = i && p.x >= finTexte && c.p[i - 1].x < p.x && /^\s*\d{1,3}([.,]0+)?\s*$/.test(c.p.slice(i).map(q => q.t).join("")) && !/^\s*\d/.test(c.p[i - 1].t);
          if(!g.length || nombre || bords.some(x => Math.abs(x - p.x) <= 1)) g.push([p]); else g[g.length - 1].push(p);
        });
        return g.map((m, i) => ({ t: m.map(p => p.t).join("").replace(/\s+/g, " ").trim(), x: m[0].x, l: (g[i + 1] ? g[i + 1][0].x : c.x + c.l) - m[0].x })).filter(x => x.t);
      };
      const coupees = corps.map(l => Object.assign({}, l, { cellules: l.cellules.flatMap(couper) }));
      // plusieurs colonnes « Qté » (louée, préparée…) : celle qui est la mieux remplie
      const note = (q) => coupees.reduce((s, l) => { const v = l.cellules.filter(c => quantite(c.t) !== null).map(c => Math.abs(c.x + c.l / 2 - q.x - q.l / 2)); return s + (v.length ? Math.max(0, 1 - Math.min(...v) / 30) : 0); }, 0);
      const col = b.t.quantites.map(q => ({ q, n: note(q) })).sort((x, y) => y.n - x.n)[0].q;

      const tableau = { col, titres };
      r.push(...(coupees.some(l => l.corps) ? rangees(coupees, col, modele) : coupees).map(l => Object.assign({}, l, { tableau })));
    }
    return r;
  }

  // Lignes -> [{texte, nombre (null si non trouvé), entete, marque, reference, groupe, composant}] ; entete : dans un tableau avec une colonne « Qté ».
  function extraire(lignes, modele){
    const r = [];
    let enAttente = null;
    for(const l of ranger(lignes, modele || (() => null))){
      const c = l.cellules, col = l.tableau && l.tableau.col;
      const textes = c.filter(x => !nombreSeul(x.t) && /[\p{L}\d]/u.test(x.t));
      let texte = textes.map(x => x.t).join(" ").trim(), n = null;
      const champs = { designation: "", reference: "", marque: "", groupe: "" };
      if(col){
        n = l.nombre === undefined ? sousColonne(c, col) : l.nombre;
        for(const x of c){
          const t = l.tableau.titres.filter(t => t.x <= x.x + 2).pop() || l.tableau.titres[0];
          if(champs[t.type] !== undefined && (t.type === "reference" || textes.includes(x))) champs[t.type] += (champs[t.type] ? " " : "") + x.t;
        }
        texte = champs.designation || champs.reference || (champs.marque || champs.groupe ? "" : texte);
      }else{
        const i = c.findIndex(x => x === textes[0]), nums = c.map((x, k) => ({ k, n: /[.,]\d/.test(x.t) ? null : quantite(x.t) }))   // sans titre de colonne, « 450,00 » est un prix
          .filter(x => x.n !== null && x.n < 1000);
        const v = nums.filter(x => x.k < i).pop() || nums.find(x => x.k > i);
        if(v) n = v.n;
      }
      const composant = !!col && /^[.•·]\s+/.test(texte);   // « . Câble… » : élément d'un kit
      if(composant) texte = texte.replace(/^[.•·]\s+/, "");
      let m;
      if((m = /^(\d{1,3})\s*[x×✕*]\s+(.{3,})$/i.exec(texte)) || (m = /^[-•*]\s*(\d{1,3})\s*[x×✕]?\s+(.{3,})$/i.exec(texte))){ if(n === null && !col) n = Number(m[1]); if(!col) texte = m[2]; }
      else if((m = /^(.{3,}?)\s*[([]?\s*[x×✕]\s?(\d{1,3})\s*[)\]]?$/i.exec(texte)) && /[\s([][x×✕]\s?\d+\s*[)\]]?$/i.test(texte)){ if(n === null){ texte = m[1]; n = Number(m[2]); } }
      if(!/[a-zà-ÿ]{2}|[a-z]\d|\d[a-z]/i.test(texte)){
        // quantité seule (cellule centrée en hauteur) : elle va à la désignation voisine
        if(n !== null && col){ const p = r[r.length - 1]; if(p && p.nombre === null && p.entete) p.nombre = n; else enAttente = n; }
        continue;
      }
      if(n === null && enAttente !== null) n = enAttente;
      enAttente = null;
      r.push({ texte, nombre: n, entete: !!col, parties: l.parties, marque: champs.marque, reference: champs.designation ? champs.reference : "", groupe: champs.groupe, composant });
    }
    return r;
  }

  // ---- reconnaissance dans la base ------------------------------------------------------------------------------
  const ALIAS = { "blackmagic design": ["blackmagic", "bmd"], "d b audiotechnik": ["d b"], "l acoustics": ["l acoustics", "lacoustics"], "clear com": ["clearcom"], "allen heath": ["allen heath", "a h"] };
  function index(base){
    const appareils = ((base && base.appareils) || []).map(a => {
      const marque = cle(a.marque), jetons = cle(a.modele).split(" ").filter(Boolean);
      const noms = [marque].concat(ALIAS[marque] || [], marque.split(" ")[0].length >= 4 ? [marque.split(" ")[0]] : []).filter(Boolean);
      return { a, marque, noms, jetons, serre: jetons.join("") };
    });
    const frequence = new Map(), marques = new Map();
    for(const x of appareils){
      for(const j of new Set(x.jetons)) frequence.set(j, (frequence.get(j) || 0) + 1);
      if(x.marque && !/^(generique|generic)$/.test(x.marque)) marques.set(x.marque, x.noms);
    }
    const poids = (j) => (/\d/.test(j) ? 1.5 : 1) / (1 + Math.log(frequence.get(j) || 1));
    const affichees = new Map(appareils.map(x => [x.marque, x.a.marque]));
    const nomMarque = (t) => { const k = cle(t); for(const [m, noms] of marques) if(k && noms.some(n => presque(k, n))) return affichees.get(m); return t; };   // « BLACKMAGIQ » -> Blackmagic Design
    return { appareils, marques, poids, nomMarque, categories: new Map(((base && base.appareils) || []).map(a => [a.id, a.categorie])) };
  }
  // Une lettre d'écart (« Blackmagiq ») : même marque.
  function presque(a, b){
    if(a === b) return true;
    if(Math.min(a.length, b.length) < 7 || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
    if(a.length === b.length && [...a].sort().join("") === [...b].sort().join("")) return true;   // lettres interverties
    let i = 0; while(i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
  }
  // -> {sur: id | null, propositions: [id…]} ; sûr = tout le nom du modèle est écrit dans la ligne.
  const BANAL = /^(sdi|hdmi|usb|dvi|vga|audio|video|ethernet|poe|hd|uhd|4k|8k|\d{1,2}g|\d{1,2}|to|in|out|pro|mini)$/;
  function reconnaitre(texte, ix){
    const k = cle(texte), jetons = k.split(" ").filter(Boolean), avecBlancs = " " + k + " ", serres = new Set(), morceaux = new Set(), presents = new Set(jetons);
    for(let i = 0; i < jetons.length; i++){ let s = ""; for(let j = i; j < jetons.length && j < i + 12; j++){ s += jetons[j]; serres.add(s); } }
    for(const j of jetons){ const p = j.match(/[a-z]+|\d+/g) || []; for(let a = 0; a < p.length; a++) for(let b = a; b < p.length; b++) morceaux.add(p.slice(a, b + 1).join("")); }   // « constellation4k » -> constellation, 4k
    const citees = new Set();
    for(const [m, noms] of ix.marques) if(noms.some(n => avecBlancs.includes(" " + n + " ") || jetons.some(j => presque(j, n)))) citees.add(m);
    const exacts = [], proches = [];
    for(const x of ix.appareils){
      const marque = citees.has(x.marque);
      if(citees.size && !marque && ix.marques.has(x.marque)) continue;   // une autre marque est écrite
      if(!x.serre) continue;
      if(serres.has(x.serre) && (marque || (x.serre.length >= 3 && /\d/.test(x.serre) && /[a-z]/.test(x.serre)) || (x.jetons.length > 1 && x.serre.length >= 8))){ exacts.push({ x, marque }); continue; }
      // part du nom retrouvée, dans le désordre ; « 2 M/E » compte comme « 2me »
      const vus = new Set();
      for(let a = 0; a < x.jetons.length; a++){ let s = ""; for(let b = a; b < x.jetons.length && b < a + 4; b++){ s += x.jetons[b]; if(s.length >= 2 && (serres.has(s) || morceaux.has(s))) for(let c = a; c <= b; c++) vus.add(c); } }
      let eu = 0, tout = 0, chiffre = false, mot = false;
      x.jetons.forEach((j, n) => { const p = ix.poids(j); tout += p; if(vus.has(n) || (marque && jetons.some(t => presque(t, j)))){ eu += p; if(/\d/.test(j)) chiffre = true; if(/[a-z]{4}/.test(j) && presents.has(j)) mot = true; } });
      if(![...vus].some(n => !BANAL.test(x.jetons[n]))) continue;   // « SDI 4K » ne désigne aucun appareil
      if(!marque && !mot) continue;   // « 12G » seul ne désigne pas un « … 12 »
      const places = x.jetons.filter(j => !/\d/.test(j)).map(j => jetons.lastIndexOf(j)).filter(i => i >= 0);   // « HDMI vers SDI » n'est pas « SDI vers HDMI »
      const note = eu / tout + 0.02 * places.filter((p, i) => i && p > places[i - 1]).length / Math.max(1, places.length - 1);
      if(note >= 0.55 && (marque || (chiffre && note >= 0.7))) proches.push({ x, note: note + (marque ? 0.2 : 0) });
    }
    exacts.sort((a, b) => b.x.serre.length - a.x.serre.length || b.marque - a.marque);
    proches.sort((a, b) => b.note - a.note || b.x.serre.length - a.x.serre.length);
    let sur = exacts.length && !(exacts[1] && exacts[1].x.serre === exacts[0].x.serre && exacts[1].marque === exacts[0].marque) ? exacts[0].x.a.id : null;
    // « DM7 C » : peut-être « DM7 Compact », à confirmer
    if(sur){
      const x = exacts[0].x, n = x.jetons.length, i = jetons.findIndex((_, i) => x.jetons.every((j, k) => jetons[i + k] === j)), suite = i >= 0 && jetons[i + n];
      const long = suite && /^[a-z]{1,4}$/.test(suite) && ix.appareils.find(y => y.marque === x.marque && y.jetons.length === n + 1 && x.jetons.every((j, k) => y.jetons[k] === j) && y.jetons[n] !== suite && y.jetons[n].startsWith(suite));
      if(long){ sur = null; exacts.unshift({ x: long }); }
    }
    return { sur, propositions: exacts.concat(proches).slice(0, 5).map(x => x.x.a.id) };
  }

  // Premiers mots de la désignation, sans le code article : ils disent de quoi il s'agit (« … livré avec câble » reste un équipement).
  const debut = (texte) => { const m = cle(nomCourt(texte)).split(" "); while(m.length > 1 && /\d/.test(m[0]) && !/^\d+$/.test(m[0])) m.shift(); return m.slice(0, 6).join(" "); };
  // Ce qui suit « pour » nomme un autre appareil (« Récepteur fibre pour UE160 »).
  const avantPour = (t) => String(t).split(/\s(?:pour|for)\s/i)[0];
  const modeleProbable = (t) => /^[A-Z\d][A-Z\d .+-]*$/i.test(t) && /\d/.test(t) && /[a-z]/i.test(t) && t.length >= 3 && t.length <= 24;
  // Lignes -> [{texte, detail, nombre, ref, etat, coche, nom, marque, modele, categorie}] ; etat : "reconnu", "confirmer", "libre" (hors base), "ecarte" (prestation, câble…).
  function analyser(lignes, base){
    const ix = index(base), brutes = extraire(lignes, (t) => reconnaitre(t, ix).sur), tableau = brutes.some(l => l.entete), r = [];
    let precedent = null;
    brutes.forEach((l, rang) => {
      if(tableau && !l.entete) return;   // adresse, conditions… avant le tableau
      const k = debut(l.texte), nat = nature(k), suivante = brutes[rang + 1];
      const interdit = JAMAIS.test(k) || (nat.categorie === null && /^(tech|poste|inge\w*|ops?|scripte?s?|tournee|equipe|def)\b/.test(k));
      // « Kit caméra » suivi de ses composants : les composants comptent, pas le kit
      const kit = !l.composant && /^kits?\b/.test(k) && suivante && suivante.composant;
      const accessoire = nat.accessoire || kit;
      const m = interdit || accessoire ? { sur: null, propositions: [] } : reconnaitre([l.marque, l.reference, avantPour(l.texte)].filter(Boolean).join(" "), ix);
      // une proposition d'une autre nature que l'équipement décrit n'aide pas (« panneau de commande » et mélangeur de la même gamme)
      if(!m.sur && nat.categorie) m.propositions = m.propositions.filter(id => ix.categories.get(id) === nat.categorie);
      if(l.nombre === null){
        // suite de la désignation : elle peut porter le nom du modèle de la ligne au-dessus
        if(precedent && precedent.suites < 3 && !interdit && !l.reference){
          precedent.suites++;
          if(!precedent.ref && m.sur){ Object.assign(precedent, { ref: m.sur, etat: "reconnu", propositions: m.propositions, coche: precedent.nombre <= BEAUCOUP, texte: precedent.texte + " " + l.texte }); return; }
        }
        if(!m.sur || l.reference) return;   // une référence sans quantité n'est pas sortie
        r.push({ texte: l.texte, detail: "", nombre: 1, ref: m.sur, propositions: m.propositions, etat: "reconnu", coche: !tableau && !(precedent && precedent.ref === m.sur), suites: 3 });
        return;
      }
      const x = { texte: l.texte, detail: [l.marque, l.reference].filter(Boolean).join(" · "), nombre: l.nombre, ref: null, propositions: m.propositions, etat: "libre", coche: false, suites: 0 };
      if(interdit || accessoire) x.etat = "ecarte";
      else if(m.sur){ x.ref = m.sur; x.etat = "reconnu"; x.coche = true; }
      else if(RAYON_ACCESSOIRE.test(cle(l.groupe)) && nat.categorie === null) x.etat = "ecarte";
      else if(m.propositions.length){ x.ref = m.propositions[0]; x.etat = "confirmer"; x.coche = true; }
      else x.coche = tableau;
      if(!x.ref) Object.assign(x, { nom: nomCourt(l.texte), marque: ix.nomMarque(l.marque), modele: modeleProbable(l.reference) ? l.reference : "", categorie: nat.categorie || "" });
      if(x.etat === "ecarte") x.suites = 3;
      if(x.nombre > BEAUCOUP) x.coche = false;
      r.push(x); precedent = x;
      // un autre modèle cité dans la même rangée : montré à part, à cocher
      const vus = new Set([x.ref]);
      if(!interdit && !accessoire) for(const t of (l.parties || []).length > 1 ? l.parties : []){ const id = nature(debut(t)).accessoire ? null : reconnaitre(avantPour(t), ix).sur; if(id && !vus.has(id)){ vus.add(id); r.push({ texte: t, detail: "", nombre: 1, ref: id, propositions: [id], etat: "reconnu", coche: false }); } }
    });
    for(const x of r) delete x.suites;
    return r;
  }

  // Nom d'un appareil hors base : la désignation sans code article ni description.
  function nomCourt(texte){
    let t = String(texte).replace(/^(?=\S*\d)[A-Z\d][A-Z\d._/-]{2,}\s+(?=\S)/, "").split(/[,;:(]|\s[-–—]\s|\s(?:avec|livr[eé]e?s?|incluant|inclus|with|including)\s/i)[0].trim() || String(texte).trim();
    if(t.length > 40) t = t.slice(0, 41).replace(/\s+\S*$/, "").slice(0, 40);
    return t;
  }

  // ---- pose -------------------------------------------------------------------------------------------------------
  // choix : [{ref (ou null : appareil libre), nom, nombre}] -> {projet, ids} ou {code}. Rien n'est relié ; sous le dessin existant, rangé par domaine.
  const DOMAINES = ["video", "audio", "intercom", "reseau", "lumiere", "controle", "electrique", ""];
  function poser(projet, base, choix){
    const P = RBW.projet, G = RBW.geo, total = choix.reduce((n, c) => n + c.nombre, 0);
    if(!total) return { code: "devis-vide" };
    if(total > TOTAL_MAX) return { code: "devis-trop-grand" };
    const domaine = (a) => { const c = ((base && base.categories) || []).find(x => x.id === (a && a.categorie)); return c ? c.domaine : ""; };
    const combien = new Map(), noms = new Set(projet.appareils.map(a => a.nom)), rang = new Map();
    const liste = choix.map(c => { const f = c.ref && base.appareils.find(a => a.id === c.ref); return { c, f, nom: c.nom || (f ? f.modele : ""), d: DOMAINES.indexOf(domaine(f)) }; });
    for(const x of liste) combien.set(x.nom, (combien.get(x.nom) || 0) + x.c.nombre);
    liste.sort((a, b) => a.d - b.d || String(a.f ? a.f.categorie : "").localeCompare(String(b.f ? b.f.categorie : "")));
    const aLaGrille = (v) => Math.ceil(v / G.GRILLE) * G.GRILLE, PAS = G.LARGEUR_BLOC + 128, COLONNES = Math.max(4, Math.min(12, Math.ceil(Math.sqrt(total) * 1.3)));
    let gauche = 0, y = 0;
    const boites = projet.appareils.map(a => G.bloc(a)).map(b => ({ x: b.x, y: b.y + b.h })).concat(projet.zones.map(z => ({ x: z.x, y: z.y + z.h })), projet.textes.map(t => ({ x: t.x, y: t.y + 48 })));
    if(boites.length){ gauche = Math.floor(Math.min(...boites.map(b => b.x)) / G.GRILLE) * G.GRILLE; y = aLaGrille(Math.max(...boites.map(b => b.y)) + 96); }
    let p = projet, col = 0, haut = 0, d = null;
    const ids = [], rangee = () => { if(col){ y = aLaGrille(y + haut + 64); col = 0; haut = 0; } };
    for(const x of liste){
      if(d !== null && d !== x.d) rangee();
      d = x.d;
      for(let i = 0; i < x.c.nombre; i++){
        let nom = x.nom;
        if(combien.get(x.nom) > 1 || noms.has(nom)){ let n = rang.get(x.nom) || 0; do nom = x.nom + " " + (++n); while(noms.has(nom)); rang.set(x.nom, n); }
        noms.add(nom);
        const o = { nom, x: gauche + col * PAS, y }, r = x.f ? P.poserAppareil(p, base, x.f.id, o) : P.appareilLibre(p, o);
        if(r.code) return r;
        p = r.projet; ids.push(r.id);
        haut = Math.max(haut, G.bloc(p.appareils[p.appareils.length - 1]).h);
        if(++col >= COLONNES) rangee();
      }
    }
    return { projet: p, ids };
  }

  // ---- fenêtres ---------------------------------------------------------------------------------------------------
  const message = (e) => T().erreurs[e && e.code] || T().erreurs["fichier-abime"];
  // Fichier choisi ou texte collé -> {nom, lignes} ou null.
  async function demander(){
    const { h, modale } = RBW.panneaux;
    let fichier = null;
    const etat = h("span", { class: "aide", id: "devisFichier" }, T().formats);
    const champ = h("input", { type: "file", id: "devisChamp", accept: ".pdf,.xlsx,.xlsm,.xls,.csv,.tsv,.txt,.ods", hidden: true, onchange: () => { fichier = champ.files[0] || null; if(fichier) etat.textContent = fichier.name; } });
    const zone = h("textarea", { id: "devisTexte", rows: 7, placeholder: T().collerExemple, "aria-label": T().coller });
    const corps = h("div", { id: "devisChoix" }, h("p", null, T().aide), h("div", { class: "ligne-fichier" }, h("button", { onclick: () => champ.click() }, T().choisir), etat, champ), h("label", null, T().coller, zone));
    const ok = await modale(T().titre, corps, [{ texte: RBW.TXT.ui.annulerBouton, valeur: false, annuler: true }, { texte: T().analyser, valeur: true, primaire: true }]);
    if(ok !== true) return null;
    if(fichier) return { nom: fichier.name, fichier };
    return zone.value.trim() ? { nom: "", texte: zone.value } : { nom: "", vide: true };
  }
  function verifier(ctx, nom, lignes){
    const { h, modale } = RBW.panneaux, t = T(), nomDe = (a) => (a.marque ? a.marque + " " : "") + a.modele;
    const parNom = new Map(), parId = new Map(), liste = h("datalist", { id: "devisBase" });
    const indexer = () => {
      const base = ctx.base();
      parNom.clear(); parId.clear();
      for(const a of base.appareils){ parId.set(a.id, a); if(!parNom.has(cle(nomDe(a)))) parNom.set(cle(nomDe(a)), a); }
      liste.replaceChildren(...base.appareils.map(a => h("option", { value: nomDe(a) })));
    };
    indexer();
    const bilan = h("p", { id: "devisBilan", class: "bilan", role: "status" }), rangs = [];
    const compter = () => { const n = rangs.filter(x => x.coche.checked).reduce((s, x) => s + x.lire().nombre, 0); bilan.textContent = t.total(n); bilan.classList.toggle("err", n > TOTAL_MAX); };
    const rang = (l) => {
      const coche = h("input", { type: "checkbox", checked: l.coche, "aria-label": t.placer + " : " + l.texte, onchange: compter });
      const nombre = h("input", { type: "number", min: 1, max: TOTAL_MAX, value: l.nombre, "aria-label": t.quantite, onchange: compter, oninput: () => { coche.checked = true; compter(); } });
      const marque = h("span", { class: "etat " + l.etat }, t.etats[l.etat]);
      const choix = h("input", { type: "text", list: "devisBase", value: l.ref ? nomDe(parId.get(l.ref)) : "", placeholder: t.libre, "aria-label": t.equipement, onchange: () => {
        const a = parNom.get(cle(choix.value)), e = a ? "reconnu" : "libre";
        if(a) choix.value = nomDe(a);
        marque.className = "etat " + e; marque.textContent = t.etats[e]; coche.checked = true; trouver.hidden = !!a; compter();
      } });
      // hors base : chercher ses caractéristiques et l'ajouter à la base ; les autres lignes du même équipement en profitent
      const trouver = h("button", { class: "devis-trouver", hidden: !!l.ref || l.etat === "ecarte", title: t.trouverAide, onclick: async () => {
        const id = await RBW.recherche.ouvrir({ base: ctx.base, rechargerBase: ctx.rechargerBase }, { marque: l.marque || "", modele: l.modele || l.nom || "", categorie: l.categorie || "" });
        if(!id) return;
        indexer();
        const a = parId.get(id);
        for(const x of a ? rangs : []) if(x.l === l || (!x.lire().ref && x.l.etat === "libre" && cle(x.l.texte + " " + x.l.detail) === cle(l.texte + " " + l.detail))) x.mettre(a);
        compter();
      } }, t.trouver);
      const x = { l, coche, mettre: (a) => { choix.value = nomDe(a); marque.className = "etat reconnu"; marque.textContent = t.etats.reconnu; trouver.hidden = true; coche.checked = true; }, lire: () => { const a = parNom.get(cle(choix.value)); return { ref: a ? a.id : null, nom: a ? "" : choix.value.trim().slice(0, 80) || nomCourt(l.texte), nombre: Math.max(1, Math.floor(Number(nombre.value)) || 1) }; } };
      rangs.push(x);
      return h("tr", null, h("td", null, coche), h("td", null, nombre), h("td", { class: "texte" }, l.texte, l.detail ? h("span", { class: "aide" }, l.detail) : null), h("td", null, choix), h("td", null, marque, trouver));
    };
    const tableau = (l) => h("table", null, h("thead", null, h("tr", null, [t.placer, t.quantite, t.ligne, t.equipement, t.etat].map(x => h("th", null, x)))), h("tbody", null, l.map(rang)));
    const utiles = lignes.filter(l => l.etat !== "ecarte"), ecartes = lignes.filter(l => l.etat === "ecarte");
    const corps = h("div", { id: "devisCorps" }, h("p", null, t.verifier), liste, h("div", { class: "devis-liste" }, utiles.length ? tableau(utiles) : h("p", null, t.aucunReconnu),
      ecartes.length ? h("details", { open: !utiles.length }, h("summary", null, t.ecartes(ecartes.length)), tableau(ecartes)) : null), bilan);
    compter();
    return modale(nom ? t.titreDe(nom) : t.titre, corps, [{ texte: RBW.TXT.ui.annulerBouton, valeur: false, annuler: true }, { texte: t.poser, valeur: true, primaire: true }])
      .then(ok => ok === true ? rangs.filter(x => x.coche.checked).map(x => x.lire()) : null);
  }
  // ctx : {projet(), base, refus(message), poser(résultat)}
  async function ouvrir(ctx, fichier){
    const d = fichier ? { nom: fichier.name, fichier } : await demander();
    if(!d) return null;
    let lignes;
    try{
      if(d.vide) throw erreur("devis-sans-ligne");
      lignes = analyser(d.fichier ? lignesDe(await d.fichier.arrayBuffer()) : lignesTexte(d.texte), ctx.base());
      if(!lignes.length) throw erreur("devis-sans-ligne");
    }catch(e){ ctx.refus(message(e)); return null; }
    const choix = await verifier(ctx, d.nom, lignes);
    if(!choix) return null;
    const r = poser(ctx.projet(), ctx.base(), choix);
    if(r.code){ ctx.refus(message(r)); return null; }
    ctx.poser(r);
    return r.ids;
  }
  RBW.devis = { lignesDe, lignesTexte, quantite, extraire, index, reconnaitre, analyser, nomCourt, poser, ouvrir, FICHIER: /\.(pdf|xlsx|xlsm|xls|csv|tsv|txt)$/i };
})(window.RBW);

"use strict";
// Caractéristiques d'un équipement lues dans une page web, une fiche technique PDF ou un texte collé : dimensions, poids, hauteur en U
// et connecteurs. Le résultat est une proposition, toujours relue par l'utilisateur avant d'entrer dans la base.
//   CB.fiche.lignesHtml(texte) / lignesPdf(octets) / lignesTexte(texte) -> [{cellules: [texte…], x?}]
//   CB.fiche.lire(lignes, modele) -> {u, largeur, hauteur, profondeur (mm), poids (kg), ports: [{nom, nombre, connecteur, signaux, sens}]}
window.CB = window.CB || {};
(function(CB){
  const net = (t) => String(t == null ? "" : t).replace(/[\s  ]+/g, " ").replace(/[‐‑]/g, "-").trim();
  const LIGNES_MAX = 4000, PORTS_MAX = 24;

  // ---- du document aux lignes --------------------------------------------------------------------------------------
  function lignesHtml(texte){
    const d = new DOMParser().parseFromString(String(texte), "text/html"), r = [];   // document inerte : rien n'est exécuté ni chargé
    for(const e of d.querySelectorAll("script,style,noscript,svg,nav,footer,template,iframe,select,button")) e.remove();
    const BLOC = /^(P|DIV|LI|UL|OL|DL|DT|DD|TR|TABLE|TBODY|THEAD|SECTION|ARTICLE|MAIN|ASIDE|HEADER|H[1-6]|BR|HR|FIGURE|FORM|FIELDSET)$/;
    const texteDe = (n) => {
      let t = "";
      for(const c of n.childNodes) t += c.nodeType === 3 ? c.data.replace(/\s+/g, " ") : c.nodeType === 1 ? (BLOC.test(c.tagName) ? "\n" + texteDe(c) + "\n" : /^(TD|TH)$/.test(c.tagName) ? texteDe(c) + "\n" : texteDe(c)) : "";
      return t;
    };
    const lignes = (t) => t.split("\n").map(net).filter(Boolean);
    // une rangée de tableau = une ligne de plusieurs cellules ; le reste du texte, une ligne par bloc
    const marche = (n) => {
      let cour = "";
      const vider = () => { for(const t of lignes(cour)) r.push({ cellules: [t] }); cour = ""; };
      for(const c of n.childNodes){
        if(r.length > LIGNES_MAX) return;
        if(c.nodeType === 3) cour += c.data.replace(/\s+/g, " ");
        else if(c.nodeType !== 1) continue;
        else if(c.tagName === "TR" && !c.querySelector("table")){ vider(); const x = [...c.children].map(k => lignes(texteDe(k)).join("\n")).filter(Boolean); if(x.length) r.push({ cellules: x }); }
        else if(c.tagName === "DT"){ vider(); const b = c.nextElementSibling, t = lignes(texteDe(c)).join(" "); if(b && b.tagName === "DD"){ r.push({ cellules: [t, lignes(texteDe(b)).join("\n")].filter(Boolean) }); } else if(t) r.push({ cellules: [t] }); }
        else if(c.tagName === "DD" && c.previousElementSibling && c.previousElementSibling.tagName === "DT") continue;
        else if(BLOC.test(c.tagName)){ vider(); marche(c); }
        else if(c.querySelector("tr,p,div,li,dt")){ vider(); marche(c); }
        else cour += texteDe(c);
      }
      vider();
    };
    if(d.body) marche(d.body);
    return r;
  }
  function lignesPdf(octets){
    const r = [];
    for(const l of CB.pdf.lire(octets).slice(0, LIGNES_MAX)){
      const p = r[r.length - 1], c = l.cellules;
      // suite de la valeur : une seule cellule, sous la dernière colonne de la ligne précédente
      if(p && p.page === l.page && c.length === 1 && p.cellules.length > 1 && c[0].x > p.x - 6 && c[0].x < p.x + 30 && p.y - l.y < l.corps * 2.2){ p.cellules[p.cellules.length - 1] += "\n" + net(c[0].t); p.y = l.y; continue; }
      r.push({ cellules: c.map(k => net(k.t)), x: c[c.length - 1].x, page: l.page, y: l.y });
    }
    return r;
  }
  const lignesTexte = (t) => String(t).split(/\r?\n/).slice(0, LIGNES_MAX).map(l => ({ cellules: l.split(/\t+| \| |\s{3,}/).map(net).filter(Boolean) })).filter(l => l.cellules.length);

  // ---- rubriques ----------------------------------------------------------------------------------------------------
  // Lignes -> [{titre, valeur, sur}] ; sûr : « titre | valeur » d'un tableau, ou valeur placée sous un titre court.
  const TITRE = /\b(?:in|out|inputs?|outputs?|i\/o|loop|connect(?:ion|or|ivity|ique|eur)s?|connexions?|ports?|terminals?|interfaces?|sdi|hdmi|dvi|vga|displayport|dp|hdbaset|lan|ethernet|network|r[ée]seau|usb|genlock|ref(?:erence)?|sync|timecode|tally|gpi\w*|audio|mic\w*|line|aux|main|monitor|headphones?|phones|aes\w*|dante|madi|midi|dmx|control|remote|serial|rs-?\d{3}|optical|fib(?:er|re)|opt ?\d?|sfp\+?|trunk|rop|msu|power|ac|dc|entr[ée]es?|sorties?|alimentation|eing[aä]nge?|ausg[aä]nge?|anschl[uü]sse?|stromversorgung)\b/i;
  const PAS_PORT = /\b(?:format|standard|sampling|sample|resolution|compliance|package|packing|carton|in the box|included|accessor|supplied|rates?|frame|pixel|bit depth|embedded|software|language|consumption|temperature|humidity|certif|distance|length|cable (?:type|length)|indicator|latency|delay|multi rate|multiview|number of|total (?:video|audio|aux)|colou?r|level|impedance|sensitivity|gain|memory|auto.?switch|mosaic|dual-link|mode\b|filter|multi ?view mode|warranty|garantie|price|prix)/i;
  const MESURE = /\b(?:weight|mass|poids|gewicht|dimensions?|size|abmessungen|ma(?:ß|ss)e|height|width|depth|hauteur|largeur|profondeur|rack|installation|form factor)\b/i;
  function rubriques(lignes, modele){
    let l = lignes;
    // page de toute une gamme : on part du titre qui porte exactement le nom du modèle
    if(lignes.length > 700 && modele){ const k = CB.slug(modele), i = lignes.findIndex(x => x.cellules.some(c => { const s = CB.slug(c); return s === k || s.endsWith("-" + k); })); if(i > 0) l = lignes.slice(i, i + 500); }
    const r = [];
    l.forEach((x, i) => {
      const c = x.cellules;
      // « connecteur | quantité | description »
      if(c.length > 2 && /^\d{1,3}$/.test(c[1])){ r.push({ titre: c[0], valeur: c[1] + " x " + c[0] + " (" + c[2].split("\n")[0] + ")", sur: true }); return; }
      if(c.length > 1){ r.push({ titre: c.slice(0, -1).join(" ").replace(/\n/g, " "), valeur: c[c.length - 1], sur: true }); return; }
      const m = /^([^:\n]{2,40}?)\s*:\s+(.+)$/s.exec(c[0]);
      if(m){ r.push({ titre: m[1], valeur: m[2], sur: TITRE.test(m[1]) || MESURE.test(m[1]) }); return; }
      const p = l[i - 1], court = p && p.cellules.length === 1 && p.cellules[0].length <= 40 && p.cellules[0].split(" ").length <= 5 && !/[.:;,]$|^\d/.test(p.cellules[0]);
      if(court && (TITRE.test(p.cellules[0]) || MESURE.test(p.cellules[0])) && !compteur(p.cellules[0])) r.push({ titre: p.cellules[0], valeur: c[0], sur: true });
      else if(court && r.length && r[r.length - 1].suite === i - 1) r.push({ titre: "", valeur: c[0], sur: false });
      else r.push({ titre: "", valeur: c[0], sur: false });
    });
    return r;
  }

  // ---- dimensions et poids --------------------------------------------------------------------------------------------
  const nombre = (t) => { const v = Number(String(t).replace(/(\d),(\d{3})(?!\d)/g, "$1$2").replace(",", ".")); return Number.isFinite(v) ? v : null; };
  const MM = { mm: 1, cm: 10, m: 1000, in: 25.4, inch: 25.4, inches: 25.4, "\"": 25.4, "”": 25.4, "″": 25.4 };
  const UNITE = "(mm|cm|m|inch(?:es)?|in|\"|”|″)?";
  function dimensions(t, titre){
    const n = "(\\d+(?:[.,]\\d+)?)\\s*" + UNITE, axe = "\\s*(?:\\(?(?:[whdlbt]|width|height|depth|length)\\)?)?\\s*", re = new RegExp(n + axe + "[x×✕*]\\s*" + n + axe + "[x×✕*]\\s*" + n + "(?![\\d/])", "gi");
    const essais = [];
    for(const m of t.matchAll(re)){
      const fin = /^\s*\)?\s*(mm|cm|in\b|inch)/i.exec(t.slice(m.index + m[0].length)), u = (m[6] || m[4] || m[2] || (fin && fin[1]) || (/\bmm\b/i.exec(titre) || /\bcm\b/i.exec(titre) || [])[0] || "").toLowerCase();
      if(!MM[u] || u === "m") continue;
      const v = [1, 3, 5].map(i => nombre(m[i]) * (MM[(m[i + 1] || u).toLowerCase()] || MM[u]));
      if(v.every(x => x >= 8 && x <= 4000)) essais.push({ v, metrique: u === "mm" || u === "cm", i: m.index });
    }
    if(!essais.length) return null;
    const e = essais.find(x => x.metrique) || essais[0];
    // ordre annoncé : « (W x H x D) », « L x H x P », « DxWxH » ; sinon largeur, hauteur, profondeur
    const o = /\b([whdlbtp])\w*\s*[x×*/,]\s*([whdlbtp])\w*\s*[x×*/,]\s*([whdlbtp])\w*\b/i.exec(titre + " " + t.replace(/\d+(?:[.,]\d+)?\s*(?:mm|cm|inches|inch|in|")?/gi, ""));
    let ordre = ["largeur", "hauteur", "profondeur"];
    if(o){
      const fr = /[lhp]{3}/i.test(o[1] + o[2] + o[3]) && /p/i.test(o[1] + o[2] + o[3]), de = /b/i.test(o[1] + o[2] + o[3]);
      const s = (x) => ({ w: "largeur", b: "largeur", h: "hauteur", d: "profondeur", p: "profondeur", t: "profondeur", l: fr ? "largeur" : "profondeur" })[x.toLowerCase()];
      const q = [o[1], o[2], o[3]].map(s);
      if(new Set(q).size === 3 && (!de || q.includes("largeur"))) ordre = q;
    }
    const r = {};
    ordre.forEach((k, i) => r[k] = Math.round(e.v[i] * 10) / 10);
    // châssis de 19 pouces donné « largeur x profondeur x hauteur » sans le dire
    if(!o && r.largeur >= 420 && r.largeur <= 490 && r.profondeur < 280 && r.hauteur > r.profondeur && r.hauteur > 180) [r.hauteur, r.profondeur] = [r.profondeur, r.hauteur];
    return r;
  }
  function mesures(rub){
    const r = {}, exclu = /\b(?:pack\w*|shipping|carton|box|gross|brut|versand|case|stand|screen|display area|handling|max\w* load|charge)\b/i;
    const cote = { largeur: /\b(?:width|largeur|breite)\b/i, hauteur: /\b(?:height|hauteur|h(?:ö|oe)he)\b/i, profondeur: /\b(?:depth|profondeur|tiefe)\b/i };
    for(const { titre, valeur } of rub){
      const t = titre + " " + valeur;
      if(r.poids === undefined && /\b(?:weight|mass|poids|gewicht)\b/i.test(t) && !exclu.test(titre)){
        const v = valeur.split("\n").filter(x => !exclu.test(x)).join("\n"), k = /(\d+(?:[.,]\d+)?)\s*kg\b/i.exec(v), lb = /(\d+(?:[.,]\d+)?)\s*(?:lbs?|pounds)\b/i.exec(v), g = /(\d{2,5})\s*g\b/.exec(v);
        const p = k ? nombre(k[1]) : lb ? nombre(lb[1]) * 0.45359 : g ? nombre(g[1]) / 1000 : /\bkg\b/i.test(titre) ? nombre((/\d+(?:[.,]\d+)?/.exec(v) || [])[0]) : null;
        if(p && p > 0.01 && p < 2000) r.poids = Math.round(p * 1000) / 1000;
      }
      if(r.largeur === undefined && !exclu.test(titre) && !exclu.test(valeur.split("\n")[0]) && (/\b(?:dimensions?|size|abmessungen|ma(?:ß|ss)e|w\s*[x×]\s*h|h\s*[x×]\s*w|l\s*[x×]\s*[hp])\b/i.test(t) || /\d\s*mm\s*[x×]/.test(valeur))){
        const d = dimensions(valeur, titre);
        if(d) Object.assign(r, d);
        else if(/dimension|size/i.test(titre)) for(const k of Object.keys(cote)){
          const m = new RegExp(cote[k].source + "\\s*:?\\s*(\\d+(?:[.,]\\d+)?)\\s*" + UNITE, "i").exec(valeur);
          const v = m && MM[(m[2] || "").toLowerCase()] ? nombre(m[1]) * MM[m[2].toLowerCase()] : 0;
          if(v >= 8 && v <= 4000) r[k] = Math.round(v * 10) / 10;
        }
      }
      for(const k of Object.keys(cote)) if(r[k] === undefined && titre.length < 30 && cote[k].test(titre) && !exclu.test(titre)){ const m = new RegExp("^(\\d+(?:[.,]\\d+)?)\\s*" + UNITE, "i").exec(valeur), u = m && (m[2] || (/\b(mm|cm)\b/i.exec(titre) || [])[1] || "").toLowerCase(); const v = m && MM[u] ? nombre(m[1]) * MM[u] : 0; if(v >= 8 && v <= 4000) r[k] = Math.round(v * 10) / 10; }
      if(r.u === undefined){ const m = /(?:^|[^\w.])(\d{1,2})\s*-?\s*(?:RU|U)\b(?!\w)/.exec(t) || /\b(\d{1,2})\s*(?:rack units?|rack spaces?|unit[ée]s? de rack)\b/i.exec(t); if(m && Number(m[1]) >= 1 && Number(m[1]) <= 20 && (valeur.length < 12 || /\b(?:rack\w*|RU|mount\w*|height|hauteur|19)\b/i.test(t))) r.u = Number(m[1]); }
    }
    // châssis de 19 pouces dont la hauteur tombe sur un nombre de U (les mesures priment sur un « 9U » lu ailleurs)
    if(r.u && r.hauteur && Math.abs(r.hauteur - r.u * 44.45) > 30) delete r.u;
    if(r.u === undefined && r.hauteur && r.largeur >= 420 && r.largeur <= 490){ const n = Math.round(r.hauteur / 44.45); if(n >= 1 && Math.abs(r.hauteur - n * 44.45) < 7) r.u = n; }
    return r;
  }

  // ---- connecteurs --------------------------------------------------------------------------------------------------------
  const sdi = (t) => { const s = []; for(const [re, id] of [[/\b12G/i, "sdi-12g"], [/\b6G\b/i, "sdi-6g"], [/\b3G/i, "sdi-3g"], [/\b(?:HD|1[.,]5G)\b/i, "sdi-hd"], [/\bSD\b/i, "sdi-sd"]]) if(re.test(t)) s.push(id); return s.length ? s : ["sdi-3g", "sdi-hd"]; };
  const reseau = (t) => {
    const s = [/\b(?:10\s*G|10GBASE)/i.test(t) ? "eth-10g" : /\b2[.,]5\s*G/i.test(t) ? "eth-2-5g" : /gigabit|1000|\b1\s*G/i.test(t) ? "eth-1g" : "eth-100"];
    if(/\bdante\b/i.test(t)) s.push("dante");
    if(/\bPoE\+\+/i.test(t)) s.push("poe-bt3"); else if(/\bPoE\+/i.test(t)) s.push("poe-at"); else if(/\bPoE\b/i.test(t)) s.push("poe-af");
    return s;
  };
  const audio = (t, sens) => [/\bAES(?:3|\/EBU)?\b(?!50)/i.test(t) ? "aes3" : /\bmic/i.test(t) && sens !== "out" ? "audio-micro" : "audio-ligne-sym"];
  // Ordre important : le plus précis d'abord. {re, c: connecteur ou fonction(sens, texte), s: signaux, nom}
  const PRISES = [
    { re: /\bAES50\b/i, c: "ethercon", s: () => ["aes50"], nom: "AES50" }, { re: /\b(?:ultranet|P-?16)\b/i, c: "rj45", s: () => ["ultranet"], nom: "Ultranet", sens: "out" },
    { re: /\bMADI\b/i, c: (s, t) => /optical|fib|SC\b/i.test(t) ? "fibre-sc" : "bnc", s: (t) => [/optical|fib|SC\b/i.test(t) ? "madi-optique" : "madi-coax"], nom: "MADI" },
    { re: /\b(?:QSFP\w*\+?)/i, c: "qsfp", s: () => ["eth-40g"], nom: "QSFP", sens: "io" }, { re: /\bSFP(?:\+|28)|\bSFP\s*(?:10G|plus)/i, c: "sfp-plus", s: (t) => [/28/.test(t) ? "eth-25g" : "eth-10g"], nom: "SFP+", sens: "io" }, { re: /\bSFP\b/i, c: "sfp", s: () => ["eth-1g"], nom: "SFP", sens: "io" },
    { re: /\bopticalcon\b/i, c: (s, t) => /quad/i.test(t) ? "opticalcon-quad" : "opticalcon-duo", s: () => [], nom: "opticalCON", sens: "io" },
    { re: /\b(?:optical (?:fib(?:er|re)s?|ports?|outputs?)|fib(?:er|re) (?:ports?|outputs?|optic\w*)|10G optical)/i, c: "fibre-lc", s: () => [], nom: "Fibre", sens: "io" },
    { re: /\b(?:HDBaseT|digital link)\b/i, c: "rj45", s: () => ["hdbaset"], nom: "HDBaseT" },
    { re: /\bmini[- ]?HDMI|HDMI (?:type[- ]?C|mini)\b/i, c: "hdmi-c", s: () => ["hdmi-1-4"], nom: "HDMI" }, { re: /\bmicro[- ]?HDMI|HDMI (?:type[- ]?D|micro)\b/i, c: "hdmi-d", s: () => ["hdmi-1-4"], nom: "HDMI" },
    { re: /\bHDMI\b/i, c: "hdmi-a", s: (t) => [/2[.,]1/.test(t) ? "hdmi-2-1" : /1[.,][34]/.test(t) && !/2[.,]0/.test(t) ? "hdmi-1-4" : "hdmi-2-0"], nom: "HDMI" },
    { re: /\bmini ?(?:display ?port|DP)\b/i, c: "mini-displayport", s: () => ["dp-1-2"], nom: "Mini DP" }, { re: /\b(?:display ?port|DP)\b/i, c: "displayport", s: (t) => [/1[.,]4/.test(t) ? "dp-1-4" : "dp-1-2"], nom: "DP" },
    { re: /\bDVI\b/i, c: "dvi-d", s: () => ["dvi"], nom: "DVI" }, { re: /\b(?:VGA|HD-?15|D-?sub[- ]?15|15[- ]?pin D-?sub|mini D-?sub)\b/i, c: "vga-hd15", s: () => ["vga"], nom: "VGA" },
    { re: /\bUSB[- ]?C\b|\btype[- ]?C\b/i, c: "usb-c", s: () => ["usb-3-0"], nom: "USB-C", sens: "io" }, { re: /\bUSB[- ]?(?:type[- ]?)?B\b|\btype[- ]?B\b/i, c: "usb-b", s: () => ["usb-2"], nom: "USB-B", sens: "io" }, { re: /\bmicro[- ]?USB\b/i, c: "usb-micro-b", s: () => ["usb-2"], nom: "Micro USB", sens: "io" },
    { re: /\bUSB\b/i, c: "usb-a", s: (t) => [/3[.,]\d/.test(t) ? "usb-3-0" : "usb-2"], nom: "USB", sens: "io" },
    { re: /\b(?:D-?sub[- ]?25|25[- ]?pin|DB-?25)\b/i, c: "db25", s: (t) => /tally|gpi/i.test(t) ? ["gpio"] : [], nom: "DB25", sens: "io" }, { re: /\b(?:D-?sub[- ]?9|9[- ]?pin|DB-?9|DE-?9|RS-?232C?)\b/i, c: "db9", s: (t) => [/tally|gpi/i.test(t) ? "gpio" : /422/.test(t) ? "serie-rs422" : "serie-rs232"], nom: "DB9", sens: "io" },
    { re: /\bpower ?con\s*TRUE ?1|\bTRUE ?1\b/i, c: "powercon-true1", s: () => ["alim-230-16a"], nom: "Power", sens: "in", alim: true }, { re: /\bpower ?con\b/i, c: (s) => s === "out" ? "powercon-gris" : "powercon-bleu", s: () => ["alim-230-16a"], nom: "Power", sens: "in", alim: true },
    { re: /\bspeak ?on\b|\bNL4\b/i, c: (s, t) => /NL8/i.test(t) ? "speakon-nl8" : "speakon-nl4", s: () => ["audio-hp"], nom: "Speaker", sens: "out" },
    { re: /\b(?:4[- ]?pin XLR|XLR[- ]?4|XLR,? (?:x \d+,? )?4[- ]?pin)/i, c: (s) => s === "out" ? "xlr4-f" : "xlr4-m", s: (t) => /12\s*V/i.test(t) ? ["alim-dc-12v"] : [], nom: "XLR4" }, { re: /\b(?:5[- ]?pin XLR|XLR[- ]?5|XLR,? (?:x \d+,? )?5[- ]?pin)/i, c: (s) => s === "out" ? "xlr5-f" : "xlr5-m", s: (t) => /dmx/i.test(t) ? ["dmx512"] : [], nom: "XLR5" },
    { re: /\bXLR\b/i, c: (s, t) => /\bfemale\b/i.test(t) ? "xlr3-f" : /\bmale\b/i.test(t) ? "xlr3-m" : s === "out" ? "xlr3-m" : "xlr3-f", s: (t, s) => /dmx/i.test(t) ? ["dmx512"] : audio(t, s), nom: "XLR" },
    { re: /\b(?:stereo mini|mini[- ]?jack|3[.,]5\s*mm|1\/8)/i, c: "mini-jack-3-5-trs", s: (t) => [/head|phones|casque/i.test(t) ? "audio-casque" : "audio-ligne-asym"], nom: "Mini-jack" },
    { re: /\b(?:TRS|1\/4\s*-?(?:"|”|″|in|TRS|jack)|6[.,]3\d?\s*mm|jacks?\b)/i, c: "jack-6-35-trs", s: (t) => [/head|phones|casque/i.test(t) ? "audio-casque" : "audio-ligne-sym"], nom: "Jack" },
    { re: /\b(?:RCA|cinch|phono)\b/i, c: "rca", s: (t) => [/digital|s\/?p-?dif/i.test(t) ? "spdif-coax" : "audio-ligne-asym"], nom: "RCA" }, { re: /\b(?:TOSLINK|ADAT|optical S\/?PDIF)\b/i, c: "toslink", s: (t) => [/adat/i.test(t) ? "adat" : "spdif-optique"], nom: "TOSLINK" }, { re: /\bMIDI\b/i, c: "midi-din5", s: () => ["midi"], nom: "MIDI" },
    { re: /\b(?:ethercon|neutrik ethernet)\b/i, c: "ethercon", s: reseau, nom: "Ethernet", sens: "io" }, { re: /\bRJ-?12\b/i, c: "rj12", s: () => ["serie-rs422"], nom: "RJ12", sens: "io" },
    { re: /\b(?:RJ-?45|LAN|ethernet|\d+BASE-?T\w*|gigabit)\b/i, c: "rj45", s: (t) => /RS-?422/i.test(t) ? ["serie-rs422"] : reseau(t), nom: "Ethernet", sens: "io" },
    { re: /\bSDI\b/i, c: "bnc", s: sdi, nom: "SDI" },
    { re: /\b(?:genlock|G\/?L IN|black ?burst|tri-?(?:level|sync)|reference input)\b/i, c: "bnc", s: () => ["genlock-blackburst", "genlock-trilevel"], nom: "Ref", sens: "in" },
    { re: /\bword ?clock\b/i, c: "bnc", s: () => ["wordclock"], nom: "Word Clock" }, { re: /\bBNC\b/i, c: "bnc", s: () => [], nom: "BNC" },
    { re: /\b(?:IEC|C14|100\s*(?:V|VAC)?\s*(?:-|–|~|to|à)\s*240\s*V?|AC\s*(?:IN|input|100|power)|mains)/i, c: "iec-c14", s: () => ["alim-230-10a"], nom: "AC In", sens: "in", alim: true },
    { re: /\bDC\s*(?:IN\b|input|12|24|15|jack)|\b(?:12|24)\s*V\s*(?:DC|universal)/i, c: "dc-baril", s: (t) => [/24\s*V/.test(t) && !/12\s*V/.test(t) ? "alim-dc-24v" : "alim-dc-12v"], nom: "DC In", sens: "in", alim: true }
  ];
  const LETTRES = { one: 1, two: 2, three: 3, four: 4, six: 6, eight: 8, ten: 10, twelve: 12, sixteen: 16, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, dual: 2 };
  // « 2 x BNC », « BNC x 2 », « 4 lines », « 2 SDI inputs » -> 2 ; sinon null.
  function compteur(t){
    const borne = (m) => { const n = m && Number(m[1]); return n >= 1 && n <= 128 ? n : null; };
    return borne(/(?:^|[^\w.,/-])(\d{1,3})\s*[x×✕]\s*(?=[^\d\s]|\d{1,2}G|\d{2,3}-?BASE|\d+[- ]?(?:pin|bit|ch\b|channels?)|1\/4)/i.exec(t)) || borne(/[a-z+)\d]\s*[x×✕]\s*(\d{1,3})(?![\d.,]*\s*(?:mm|cm|p\b|\d|x|×))/i.exec(t)) || borne(/(?:^|[^\w.,/-])(\d{1,3})\s+(?:lines?|connectors?|ports?|inputs?|outputs?|in|out|entr[ée]es?|sorties?)\b/i.exec(t))
      || borne(/(?:^|[^\w.,/-])(\d{1,2})\s+(?=(?:(?:balanced|female|male|combo|gigabit|digital|12G|3G|6G)[- ]?)*(?:SDI|HDMI|XLR|RJ-?45|BNC|USB|SFP|DVI|ethernet|TRS|RCA)\b)/i.exec(t)) || (() => { const m = /\b(one|two|three|four|six|eight|ten|twelve|sixteen|une?|deux|trois|quatre|dual)\b\s+(?!(?:channels?|link|layer|pixels?)\b)/i.exec(t); return m ? LETTRES[m[1].toLowerCase()] : null; })();
  }
  const ENTREE = /\b(?:in|inputs?|entr[ée]es?|eing[aä]nge?|return|receive)(?![a-zé])/i, SORTIE = /\b(?:out|outputs?|sorties?|ausg[aä]nge?|thru|loop|pgm|send)(?![a-zé])/i;
  const sensDe = (t) => { const e = ENTREE.test(t), s = SORTIE.test(t); return e && s ? null : e ? "in" : s ? "out" : ""; };
  function morceaux(valeur){
    return valeur.split(/\n|;|•|\u{F0B7}|(?:,|\.|\band\b|&|\bet\b|\+)\s+(?=(?:and\s+)?\d{1,3}\s*[x×]\s*[^\d\s]|\d{1,3}\s*[x×]\s*\d+G|(?:\d{1,2}|one|two|three|four|six|eight)\s+(?:\w+[- ]){0,2}(?:SDI|HDMI|XLR|RJ-?45|BNC|USB|SFP|DVI|TRS|RCA|ports?)\b)/iu).map(net).filter(Boolean);
  }
  function ports(rub){
    const groupes = [];

    for(const { titre, valeur, sur } of rub){
      if(PAS_PORT.test(titre) || titre.length > 90) continue;
      const titreIo = TITRE.test(titre);
      for(const brut of morceaux(valeur).slice(0, 40)){
        const t = brut.replace(/\b(?:shared with|when |requires?|sold separately|optional|connecting cable|connection cable).*$/i, "");
        if(t.length < 2 || PAS_PORT.test(t.slice(0, 40)) || /^[*(]/.test(brut) || /\boption/i.test(brut)) continue;
        const n = compteur(t), prises = PRISES.map(p => ({ p, m: p.re.exec(t) })).filter(x => x.m);
        let x = prises.length ? prises.find(y => !/^(?:SDI|Ref|BNC|Ethernet|USB)$/.test(y.p.nom)) || prises[0] : null;
        if(x && n === null && prises.length > 1 && !sur) continue;
        // le connecteur est dans le titre, la valeur ne dit que le nombre ou le signal
        if(!x && titreIo && (n !== null || /^(?:yes|oui|ja|\d{1,2})$/i.test(t))){ const m = PRISES.map(p => ({ p, m: p.re.exec(titre) })).find(y => y.m); if(m) x = m; }
        if(!x) continue;
        const p = x.p, alim = p.alim && /\b(?:power|ac|dc|supply|alimentation|mains|stromversorgung|\d{2,3}\s*-\s*240|connector)\b/i.test(titre + " " + t);
        if(p.alim && !alim) continue;
        // une phrase sans nombre ne décrit pas une face arrière
        if(!(sur && titreIo) && (n === null || t.split(" ").length > 28)) continue;
        if(n === null && t.split(" ").length > 22 && !p.alim) continue;
        // sens : celui du titre, sauf si le texte compte lui-même des entrées ou des sorties
        const contexte = titre + " " + t, st = sensDe(t), sT = sensDe(titre), direction = p.alim || p.sens === "io" ? p.sens : (n !== null && st) || sT || st || p.sens || "io";
        const connecteur = typeof p.c === "function" ? p.c(direction, contexte) : p.c;
        const propre = net(titre.replace(/[<>™®]/g, "").replace(/\b(?:terminals?|connectors?|video|digital|connections?|input\/output\s*(?:->)?|camera control unit \(ccu\)|general|specifications?)(?![a-zé])/gi, "").replace(/Terminals?$/, "").replace(/^[^\p{L}\d]+/u, "").replace(/\b(?:inputs?)\b/gi, "In").replace(/\b(?:outputs?)\b/gi, "Out").replace(/[:|>-]+\s*$/, ""));
        const court = propre && propre.length <= 22 && propre.split(" ").length <= 4 && !/^(?:in|out|i\/o|in\/out)$/i.test(propre) && (valeur.length < 400 && morceaux(valeur).length < 3 || /\d$/.test(propre));
        groupes.push({ nom: court ? propre : p.nom + (p.alim ? "" : direction === "in" ? " In" : direction === "out" ? " Out" : ""), nombre: p.alim ? 1 : Math.min(128, n || 1), connecteur, signaux: p.s(contexte, direction), sens: direction, sur: !!(sur && titreIo), alim: !!p.alim, generique: p.nom });

      }
    }
    // le tableau prime sur les phrases ; une phrase ne complète que ce que le tableau ne dit pas
    const surs = groupes.filter(g => g.sur), r = [], vus = new Set(), types = new Set(surs.map(g => g.connecteur + g.signaux[0]));
    for(const g of surs.length >= 2 ? surs.concat(groupes.filter(g => !g.sur && !types.has(g.connecteur + g.signaux[0]))) : groupes){
      if(g.signaux.includes("alim-dc-12v")){ const d = r.find(x => x.cle === "alim"); if(d && d.connecteur === "dc-baril" && g.connecteur !== "dc-baril"){ d.connecteur = g.connecteur; d.nom = g.nom; continue; } g.alim = true; }
      const k = g.alim ? "alim" : CB.slug(g.nom) + "|" + g.connecteur + "|" + g.sens, jumeau = !g.sur && r.find(x => x.connecteur === g.connecteur && x.sens === g.sens && x.signaux[0] === g.signaux[0]);
      if(vus.has(k)){ const d = !g.alim && r.find(x => x.cle === k); if(d && g.nombre > d.nombre) d.nombre = g.nombre; continue; }
      if(jumeau){ if(g.nombre > jumeau.nombre && !jumeau.sur) jumeau.nombre = g.nombre; continue; }
      vus.add(k); g.cle = k; r.push(g);
      if(r.length >= PORTS_MAX) break;
    }
    return r.map(({ nom, nombre, connecteur, signaux, sens }) => ({ nom, nombre, connecteur, signaux, sens }));
  }

  function lire(lignes, modele){
    const rub = rubriques(lignes, modele);
    return Object.assign(mesures(rub), { ports: ports(rub) });
  }
  // Fiche prête pour la base ; toujours « à vérifier ». infos : {marque, modele, categorie, source, u, largeur, profondeur, poids, ports}.
  function element(base, infos){
    const COLONNES = ["marque", "modele", "categorie", "source", "u", "largeur", "profondeur", "poids", "port", "nombre", "connecteur", "signaux", "sens"], colonnes = {};
    COLONNES.forEach((c, i) => colonnes[c] = i);
    const tete = [infos.marque, infos.modele, infos.categorie, infos.source, infos.u, infos.largeur, infos.profondeur, infos.poids].map(v => v == null ? "" : v), vide = ["", "", "", "", "", "", "", ""], ports = infos.ports || [];
    const lignes = (ports.length ? ports : [null]).map((p, i) => (i ? vide : tete).concat(p ? [p.nom, p.nombre, p.connecteur, p.signaux.join(","), p.sens === "io" ? "bidirectionnel" : p.sens] : ["", "", "", "", ""]));
    const r = CB.tableau.convertir(base, lignes, { type: "appareils", entete: -1, colonnes, mode: "garder", idAppareil: CB.idAppareil }), e = r.elements[0] || null;
    if(e) e.verifie = false;
    return { element: e, existe: r.gardes > 0, avis: r.avis };
  }
  CB.fiche = { lignesHtml, lignesPdf, lignesTexte, lire, element, compteur, dimensions };
})(window.CB);

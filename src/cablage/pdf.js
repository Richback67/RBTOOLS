"use strict";
// Texte d'un PDF avec sa position, pour relire les colonnes d'un tableau (devis). Aucune image, aucun tracé ; un document scanné n'a pas de texte.
// CB.pdf.lire(octets) -> [{page, y, corps, cellules: [{t, x, l, p}]}] de haut en bas ; x et largeur l en points ; p : morceaux de texte {t, x}.
// Erreurs (champ code) : "fichier-abime", "pdf-protege", "pdf-sans-texte". Décompression : CB.tableur.inflate.
window.CB = window.CB || {};
(function(CB){
  const erreur = (code) => Object.assign(new Error(code), { code });
  const PAGES_MAX = 300;
  const latin = (o) => { let s = ""; for(let i = 0; i < o.length; i += 8192) s += String.fromCharCode.apply(null, o.subarray(i, i + 8192)); return s; };
  const octets = (s) => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
  class Nom { constructor(n){ this.n = n; } }
  class Ref { constructor(n){ this.n = n; } }
  class Mot { constructor(m){ this.m = m; } }        // opérateur ou mot clé
  const FIN = new Mot("");

  // ---- lecture des objets -------------------------------------------------------------------------------------
  const BLANC = /[\x00\t\n\f\r ]/, LIMITE = /[\x00\t\n\f\r ()<>[\]{}/%]/;
  function lecteur(t, i, sansRef){
    const L = { i: i || 0 };
    function blancs(){
      while(L.i < t.length){
        if(BLANC.test(t[L.i])) L.i++;
        else if(t[L.i] === "%") while(L.i < t.length && t[L.i] !== "\n" && t[L.i] !== "\r") L.i++;
        else break;
      }
    }
    function chaine(){
      let r = "", n = 1; L.i++;
      while(L.i < t.length){
        const c = t[L.i++];
        if(c === "\\"){
          const d = t[L.i++];
          if(d >= "0" && d <= "7"){ let o = d; while(o.length < 3 && t[L.i] >= "0" && t[L.i] <= "7") o += t[L.i++]; r += String.fromCharCode(parseInt(o, 8) & 255); }
          else if(d === "\r"){ if(t[L.i] === "\n") L.i++; }
          else if(d !== "\n" && d !== undefined) r += { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" }[d] || d;
          continue;
        }
        if(c === "(") n++; else if(c === ")" && !--n) break;
        r += c;
      }
      return r;
    }
    L.lire = function(){
      blancs();
      if(L.i >= t.length) return FIN;
      const c = t[L.i];
      if(c === "(") return chaine();
      if(c === "/"){ let j = ++L.i; while(j < t.length && !LIMITE.test(t[j])) j++; const n = t.slice(L.i, j).replace(/#([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))); L.i = j; return new Nom(n); }
      if(c === "<" && t[L.i + 1] === "<"){
        const d = new Map(); L.i += 2;
        for(;;){
          const k = L.lire();
          if(k === FIN || (k instanceof Mot && k.m === ">>")) return d;
          if(!(k instanceof Nom)) continue;
          const v = L.lire();
          if(v instanceof Mot && (v.m === ">>" || v === FIN)) return d;
          d.set(k.n, v);
        }
      }
      if(c === ">" && t[L.i + 1] === ">"){ L.i += 2; return new Mot(">>"); }
      if(c === "<"){
        let j = t.indexOf(">", L.i); if(j < 0) j = t.length;
        let h = t.slice(L.i + 1, j).replace(/[^0-9a-f]/gi, ""); if(h.length % 2) h += "0";
        L.i = j + 1;
        return h.replace(/../g, x => String.fromCharCode(parseInt(x, 16)));
      }
      if(c === "["){
        const a = []; L.i++;
        for(;;){ const v = L.lire(); if(v === FIN || (v instanceof Mot && v.m === "]")) return a; a.push(v); }
      }
      if(/[\]{})>]/.test(c)){ L.i++; return new Mot(c); }
      let j = L.i; while(j < t.length && !LIMITE.test(t[j])) j++;
      const m = t.slice(L.i, j); L.i = j;
      if(/^[+-]?(\d+\.?\d*|\.\d+)$/.test(m)){
        if(!sansRef && /^\d+$/.test(m)){ const r = /^\s+\d+\s+R(?![A-Za-z0-9])/.exec(t.slice(j, j + 24)); if(r){ L.i = j + r[0].length; return new Ref(Number(m)); } }
        return Number(m);
      }
      return m === "true" ? true : m === "false" ? false : m === "null" ? null : new Mot(m);
    };
    return L;
  }

  function document_(o){
    const t = latin(o), objets = new Map(), compacts = [];
    let racine = null, chiffre = false;
    const noter = (d) => { if(d instanceof Map){ if(d.get("Root")) racine = d.get("Root"); if(d.get("Encrypt")) chiffre = true; } };
    const re = /(?:^|[^\d])(\d{1,10})\s+\d{1,5}\s+obj\b|\btrailer\b/g;
    for(let m; (m = re.exec(t));){
      const L = lecteur(t, re.lastIndex), v = L.lire();
      if(m[1] === undefined){ noter(v); continue; }
      const x = { v };
      const s = /^\s*stream(\r\n|\n|\r)/.exec(t.slice(L.i, L.i + 40));
      if(s && v instanceof Map){
        const debut = L.i + s[0].length, n = v.get("Length");
        let fin = typeof n === "number" && /^\s*endstream/.test(t.slice(debut + n, debut + n + 20)) ? debut + n : t.indexOf("endstream", debut);
        if(fin < 0) fin = t.length;
        x.debut = debut; x.fin = fin;
        re.lastIndex = fin;
        const type = v.get("Type");
        if(type instanceof Nom && type.n === "XRef") noter(v);
        if(type instanceof Nom && type.n === "ObjStm") compacts.push(x);
      }else re.lastIndex = Math.max(re.lastIndex, L.i);
      objets.set(Number(m[1]), x);
    }
    if(chiffre) throw erreur("pdf-protege");
    const val = (v) => { for(let k = 0; v instanceof Ref && k < 20; k++){ const x = objets.get(v.n); v = x ? x.v : null; } return v; };
    const D = {
      val,
      champ: (d, k) => d instanceof Map ? val(d.get(k)) : undefined,
      nom: (d, k) => { const v = D.champ(d, k); return v instanceof Nom ? v.n : ""; },
      // Contenu décodé d'un flux (chaîne d'octets), "" si le filtre n'est pas lu.
      flux(r){
        const x = r instanceof Ref ? objets.get(r.n) : r;
        if(!x || x.debut === undefined) return "";
        let f = D.champ(x.v, "Filter"), b = o.subarray(x.debut, x.fin);
        f = (Array.isArray(f) ? f : f ? [f] : []).map(val);
        const params = [].concat(D.champ(x.v, "DecodeParms") || []).map(val);
        try{
          f.forEach((n, i) => {
            if(n.n === "FlateDecode" || n.n === "Fl"){
              b = CB.tableur.inflate(b.subarray(2));
              const p = params[i], k = D.champ(p, "Predictor");
              if(k >= 10) b = predicteur(b, (D.champ(p, "Columns") || 1) * (D.champ(p, "Colors") || 1));
            }
            else if(n.n === "ASCII85Decode" || n.n === "A85") b = ascii85(latin(b));
            else if(n.n === "ASCIIHexDecode" || n.n === "AHx") b = octets(latin(b).replace(/>[^]*/, "").replace(/\s/g, "").replace(/..?/g, h => String.fromCharCode(parseInt(h.padEnd(2, "0"), 16))));
            else throw erreur("fichier-abime");
          });
        }catch(e){ return ""; }
        return latin(b);
      }
    };
    // objets rangés dans des flux (PDF 1.5) : un objet écrit directement dans le fichier l'emporte
    const directs = new Set(objets.keys());
    for(const x of compacts){
      const s = D.flux(x), n = D.champ(x.v, "N") || 0, premier = D.champ(x.v, "First") || 0, L = lecteur(s, 0, true);
      const ou = []; for(let i = 0; i < n; i++) ou.push([L.lire(), L.lire()]);
      for(const [id, p] of ou) if(typeof id === "number" && typeof p === "number" && !directs.has(id)) objets.set(id, { v: lecteur(s, premier + p).lire() });
    }
    D.racine = racine; D.objets = objets;
    return D;
  }
  function predicteur(b, l){
    const n = Math.floor(b.length / (l + 1)), r = new Uint8Array(n * l);
    for(let y = 0; y < n; y++){
      const f = b[y * (l + 1)];
      for(let x = 0; x < l; x++){
        const a = x ? r[y * l + x - 1] : 0, h = y ? r[(y - 1) * l + x] : 0, c = x && y ? r[(y - 1) * l + x - 1] : 0;
        const p = a + h - c, pa = Math.abs(p - a), pb = Math.abs(p - h), pc = Math.abs(p - c);
        r[y * l + x] = b[y * (l + 1) + 1 + x] + [0, a, h, (a + h) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? h : c][f];
      }
    }
    return r;
  }
  function ascii85(t){
    const r = []; let g = [];
    const vider = (k) => { let v = 0; for(const x of g) v = v * 85 + x; for(let i = 0; i < k; i++) r.push(Math.floor(v / 256 ** (3 - i)) % 256); g = []; };
    for(const c of t.replace(/^\s*<~/, "")){
      if(c === "~") break;
      if(c === "z" && !g.length){ r.push(0, 0, 0, 0); continue; }
      const k = c.charCodeAt(0) - 33;
      if(k < 0 || k > 84) continue;
      g.push(k); if(g.length === 5) vider(4);
    }
    if(g.length > 1){ const n = g.length; while(g.length < 5) g.push(84); vider(n - 1); }
    return Uint8Array.from(r);
  }

  // ---- polices ------------------------------------------------------------------------------------------------
  const HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
    667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
    556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const GLYPHES = { space: " ", exclam: "!", quotedbl: "\"", numbersign: "#", dollar: "$", percent: "%", ampersand: "&", quotesingle: "'", quoteright: "’", quoteleft: "‘", parenleft: "(", parenright: ")",
    asterisk: "*", plus: "+", comma: ",", hyphen: "-", minus: "-", period: ".", slash: "/", zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
    colon: ":", semicolon: ";", less: "<", equal: "=", greater: ">", question: "?", at: "@", bracketleft: "[", backslash: "\\", bracketright: "]", underscore: "_", bar: "|", endash: "–", emdash: "—",
    bullet: "•", degree: "°", Euro: "€", quotedblleft: "“", quotedblright: "”", guillemotleft: "«", guillemotright: "»", ellipsis: "…", multiply: "×", oe: "œ", OE: "Œ", ae: "æ", AE: "Æ",
    germandbls: "ß", oslash: "ø", Oslash: "Ø", fi: "fi", fl: "fl", ff: "ff", ffi: "ffi", twosuperior: "²", threesuperior: "³", mu: "µ", nbspace: " ", nonbreakingspace: " ", trademark: "™", registered: "®" };
  const ACCENTS = { acute: "́", grave: "̀", circumflex: "̂", dieresis: "̈", tilde: "̃", cedilla: "̧", ring: "̊", caron: "̌" };
  function glyphe(n){
    if(n.length === 1) return n;
    if(Object.prototype.hasOwnProperty.call(GLYPHES, n)) return GLYPHES[n];
    const a = /^([A-Za-z])(acute|grave|circumflex|dieresis|tilde|cedilla|ring|caron)$/.exec(n);
    if(a) return (a[1] + ACCENTS[a[2]]).normalize("NFC");
    const u = /^(?:uni|u)([0-9A-F]{4,6})$/.exec(n);
    return u ? String.fromCodePoint(Math.min(parseInt(u[1], 16), 0x10FFFF)) : "";
  }
  const code = (s) => { let n = 0; for(let i = 0; i < s.length; i++) n = n * 256 + s.charCodeAt(i); return n; };
  const utf16 = (s) => { let r = ""; for(let i = 0; i + 1 < s.length; i += 2) r += String.fromCharCode(s.charCodeAt(i) * 256 + s.charCodeAt(i + 1)); return r; };
  function cmap(t){
    const m = new Map(), L = lecteur(t, 0, true); let pile = [], longueur = 0;
    for(let v; (v = L.lire()) !== FIN;){
      if(!(v instanceof Mot)){ pile.push(v); continue; }
      if(v.m === "endcodespacerange") for(const x of pile) if(typeof x === "string") longueur = Math.max(longueur, x.length);
      if(v.m === "endbfchar") for(let i = 0; i + 1 < pile.length; i += 2) if(typeof pile[i] === "string" && typeof pile[i + 1] === "string") m.set(code(pile[i]), utf16(pile[i + 1]));
      if(v.m === "endbfrange") for(let i = 0; i + 2 < pile.length; i += 3){
        const a = code(String(pile[i])), b = Math.min(code(String(pile[i + 1])), a + 65535), d = pile[i + 2];
        for(let c = a; c <= b; c++){
          if(Array.isArray(d)){ if(typeof d[c - a] === "string") m.set(c, utf16(d[c - a])); }
          else if(typeof d === "string"){ const u = utf16(d); m.set(c, u.slice(0, -1) + String.fromCharCode(u.charCodeAt(u.length - 1) + c - a)); }
        }
      }
      pile = [];
    }
    return { m, longueur };
  }
  // -> {lire(chaîne) -> [{t, l, espace}]} ; l = largeur en millièmes de corps
  function police(D, f){
    const uni = f instanceof Map && f.get("ToUnicode") instanceof Ref ? cmap(D.flux(f.get("ToUnicode"))) : null;
    if(D.nom(f, "Subtype") === "Type0"){
      const d = D.val((D.champ(f, "DescendantFonts") || [])[0]), larg = new Map(), defaut = D.champ(d, "DW") === undefined ? 1000 : D.champ(d, "DW"), w = D.champ(d, "W") || [];
      for(let i = 0; i < w.length;){
        const a = D.val(w[i]), b = D.val(w[i + 1]);
        if(Array.isArray(b)){ b.forEach((x, k) => larg.set(a + k, D.val(x))); i += 2; }
        else{ for(let c = a; c <= b && c - a < 65536; c++) larg.set(c, D.val(w[i + 2])); i += 3; }
      }
      const pas = uni && uni.longueur === 1 ? 1 : 2;
      return (s) => { const r = []; for(let i = 0; i + pas <= s.length; i += pas){ const c = code(s.substr(i, pas)); r.push({ t: uni && uni.m.has(c) ? uni.m.get(c) : "", l: larg.has(c) ? larg.get(c) : defaut, espace: pas === 1 && c === 32 }); } return r; };
    }
    const enc = D.champ(f, "Encoding"), base = enc instanceof Nom ? enc.n : D.nom(enc, "BaseEncoding");
    const table = Array.from(new TextDecoder(base === "MacRomanEncoding" ? "macintosh" : "windows-1252").decode(Uint8Array.from({ length: 256 }, (_, i) => i)));
    let n = 0;
    for(const v of D.champ(enc, "Differences") || []){ const x = D.val(v); if(typeof x === "number") n = x; else if(x instanceof Nom){ table[n++] = glyphe(x.n); } }
    const w = D.champ(f, "Widths"), premier = D.champ(f, "FirstChar") || 0, fixe = /courier|mono/i.test(D.nom(f, "BaseFont"));
    const echelle = D.nom(f, "Subtype") === "Type3" ? Math.abs((D.champ(f, "FontMatrix") || [0.001])[0]) * 1000 : 1;
    const largeur = (c) => { const x = w && D.val(w[c - premier]); return typeof x === "number" ? x * echelle : fixe ? 600 : HELV[c - 32] || 556; };
    return (s) => Array.from(s, (x) => { const c = x.charCodeAt(0); return { t: uni && uni.m.has(c) ? uni.m.get(c) : table[c] || "", l: largeur(c), espace: c === 32 }; });
  }

  // ---- texte placé ---------------------------------------------------------------------------------------------
  const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
  function contenu(D, texte, ressources, ctm, sortie, niveau, polices){
    const L = lecteur(texte, 0, true), pile = [];
    let args = [], g = { ctm, f: null, corps: 1, tc: 0, tw: 0, tz: 1, tl: 0, ts: 0 }, tm = [1, 0, 0, 1, 0, 0], tlm = tm;
    const n = (i) => typeof args[i] === "number" ? args[i] : 0;
    const ligne = (x, y) => { tlm = mul([1, 0, 0, 1, x, y], tlm); tm = tlm; };
    const avancer = (d) => { tm = mul([1, 0, 0, 1, d, 0], tm); };
    function montrer(s){
      if(!g.f || typeof s !== "string") return;
      const m0 = mul([g.corps * g.tz, 0, 0, g.corps, 0, g.ts], mul(tm, g.ctm));
      let t = "", av = 0;
      const depart = tm;
      for(const c of g.f(s)){ t += c.t; const d = (c.l / 1000 * g.corps + g.tc + (c.espace ? g.tw : 0)) * g.tz; av += d; }
      avancer(av);
      const m1 = mul(tm, g.ctm);
      if(t.trim()) sortie.push({ t, x: m0[4], y: m0[5], x2: m1[4], y2: m1[5], corps: Math.hypot(m0[2], m0[3]) || 1 });
      else if(t && depart !== tm) sortie.push({ t: " ", x: m0[4], y: m0[5], x2: m1[4], y2: m1[5], corps: Math.hypot(m0[2], m0[3]) || 1 });
    }
    for(let v; (v = L.lire()) !== FIN;){
      if(!(v instanceof Mot)){ args.push(v); if(args.length > 4096) args = []; continue; }
      switch(v.m){
        case "q": pile.push(Object.assign({}, g)); break;
        case "Q": if(pile.length) g = pile.pop(); break;
        case "cm": g.ctm = mul([n(0), n(1), n(2), n(3), n(4), n(5)], g.ctm); break;
        case "BT": tm = tlm = [1, 0, 0, 1, 0, 0]; break;
        case "Tf": {
          const r = args[0] instanceof Nom ? (D.champ(ressources, "Font") || new Map()).get(args[0].n) : null, cle = r instanceof Ref ? r.n : r;
          if(r && !polices.has(cle)) polices.set(cle, police(D, D.val(r)));
          g.f = r ? polices.get(cle) : null; g.corps = n(1); break;
        }
        case "Tc": g.tc = n(0); break;
        case "Tw": g.tw = n(0); break;
        case "Tz": g.tz = n(0) / 100; break;
        case "TL": g.tl = n(0); break;
        case "Ts": g.ts = n(0); break;
        case "Td": ligne(n(0), n(1)); break;
        case "TD": g.tl = -n(1); ligne(n(0), n(1)); break;
        case "Tm": tm = tlm = [n(0), n(1), n(2), n(3), n(4), n(5)]; break;
        case "T*": ligne(0, -g.tl); break;
        case "Tj": montrer(args[0]); break;
        case "'": ligne(0, -g.tl); montrer(args[0]); break;
        case "\"": g.tw = n(0); g.tc = n(1); ligne(0, -g.tl); montrer(args[2]); break;
        case "TJ": for(const x of Array.isArray(args[0]) ? args[0] : []){ if(typeof x === "number") avancer(-x / 1000 * g.corps * g.tz); else montrer(x); } break;
        case "Do": {
          const r = args[0] instanceof Nom ? (D.champ(ressources, "XObject") || new Map()).get(args[0].n) : null, d = D.val(r);
          if(niveau < 8 && D.nom(d, "Subtype") === "Form"){
            const m = D.champ(d, "Matrix");
            contenu(D, D.flux(r), D.champ(d, "Resources") || ressources, Array.isArray(m) && m.length === 6 ? mul(m.map(D.val), g.ctm) : g.ctm, sortie, niveau + 1, polices);
          }
          break;
        }
        case "ID": { const f = /\sEI(?=\s|$)/g; f.lastIndex = L.i; const x = f.exec(texte); L.i = x ? f.lastIndex : texte.length; break; }   // image dans la page
      }
      args = [];
    }
  }
  function pages(D){
    const r = [], vus = new Set();
    const voir = (ref, herite) => {
      const p = D.val(ref), cle = ref instanceof Ref ? ref.n : p;
      if(!(p instanceof Map) || vus.has(cle) || r.length >= PAGES_MAX) return;
      vus.add(cle);
      const h = { res: D.champ(p, "Resources") || herite.res, rot: D.champ(p, "Rotate") === undefined ? herite.rot : D.champ(p, "Rotate") };
      const enfants = D.champ(p, "Kids");
      if(Array.isArray(enfants)) for(const k of enfants) voir(k, h); else r.push({ p, res: h.res, rot: ((h.rot || 0) % 360 + 360) % 360 });
    };
    voir(D.champ(D.val(D.racine), "Pages"), { res: null, rot: 0 });
    if(!r.length) for(const x of Array.from(D.objets.values())) if(D.nom(x.v, "Type") === "Page") voir(x.v, { res: null, rot: 0 });
    return r;
  }
  // Morceaux d'une page -> lignes de cellules : un blanc plus large qu'un caractère sépare deux colonnes.
  function lignes(morceaux, page){
    const l = [];
    for(const m of morceaux.filter(m => Math.abs(m.y2 - m.y) <= Math.abs(m.x2 - m.x) * 0.1 && m.x2 >= m.x).sort((a, b) => b.y - a.y || a.x - b.x)){
      const d = l.find((x, i) => i >= l.length - 4 && Math.abs(x.y - m.y) <= Math.min(x.corps, m.corps) * 0.35);
      if(d) d.m.push(m); else if(m.t.trim()) l.push({ y: m.y, corps: m.corps, m: [m] });
    }
    return l.map(x => {
      const c = [];
      let fin = -Infinity;
      for(const m of x.m.sort((a, b) => a.x - b.x)){
        const d = c[c.length - 1], blanc = m.x - fin;
        if(!m.t.trim()){ if(d && blanc < m.corps * 0.6 && m.x2 - m.x < m.corps * 0.9){ d.t += " "; d.p[d.p.length - 1].t += " "; fin = Math.max(fin, m.x2); } continue; }
        if(!d || blanc > m.corps * 0.95) c.push({ t: m.t, x: m.x, x2: m.x2, p: [{ t: m.t, x: m.x }] });
        else if(blanc > -m.corps * 0.5 || m.t !== d.dernier){ const s = (blanc > m.corps * 0.16 ? " " : "") + m.t; d.t += s; d.p.push({ t: s, x: m.x }); d.x2 = Math.max(d.x2, m.x2); }   // texte doublé pour faire du gras : une fois
        c[c.length - 1].dernier = m.t;
        fin = Math.max(m.x2, d && blanc <= m.corps * 0.95 ? fin : -Infinity);
      }
      return { page, y: x.y, corps: x.corps, cellules: c.map(k => ({ t: k.t.replace(/\s+/g, " ").trim(), x: k.x, l: k.x2 - k.x, p: k.p })).filter(k => k.t) };
    }).filter(x => x.cellules.length);
  }
  function lire(entree){
    const o = entree instanceof Uint8Array ? entree : new Uint8Array(entree);
    let r = [];
    try{
      const D = document_(o), polices = new Map(), ps = pages(D);
      if(!ps.length) throw erreur("fichier-abime");
      ps.forEach(({ p, res, rot }, i) => {
        const c = D.val(p.get("Contents")), texte = (Array.isArray(c) ? c : [p.get("Contents")]).map(x => D.flux(x)).join("\n"), m = [];
        contenu(D, texte, res, { 0: [1, 0, 0, 1, 0, 0], 90: [0, -1, 1, 0, 0, 0], 180: [-1, 0, 0, -1, 0, 0], 270: [0, 1, -1, 0, 0, 0] }[rot] || [1, 0, 0, 1, 0, 0], m, 0, polices);
        r = r.concat(lignes(m, i + 1));
      });
    }catch(e){ throw e && e.code ? e : erreur("fichier-abime"); }
    if(r.reduce((n, l) => n + l.cellules.reduce((k, c) => k + c.t.length, 0), 0) < 10) throw erreur("pdf-sans-texte");
    return r;
  }
  CB.pdf = { lire, est: (o) => latin(o.subarray(0, 1024)).includes("%PDF-") };
})(window.CB);

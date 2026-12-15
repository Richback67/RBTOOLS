"use strict";
// Lecture des tableaux : CSV, Excel .xlsx et ancien .xls (Excel 97 à 2003), tableaux HTML enregistrés en .xls.
// Fonctions pures et synchrones, sans bibliothèque externe. Entrée : Uint8Array. Sortie : [{nom, lignes: [[texte | nombre | ""]]}].
// Seules les valeurs sont lues (une formule donne son dernier résultat). Les erreurs sont des codes (Error.message).
window.CB = window.CB || {};
(function(CB){
  const LIGNES_MAX = 20000, COLONNES_MAX = 200, OCTETS_MAX = 80e6;
  const erreur = (code) => new Error(code);

  // ---- texte -----------------------------------------------------------------------------------------
  // UTF-16 ou UTF-8 d'après l'en-tête ou le contenu ; sinon l'encodage de Windows (celui des CSV d'Excel en France).
  function decoder(o){
    if(o[0] === 0xFF && o[1] === 0xFE) return new TextDecoder("utf-16le").decode(o);
    if(o[0] === 0xFE && o[1] === 0xFF) return new TextDecoder("utf-16be").decode(o);
    try{ return new TextDecoder("utf-8", { fatal: true }).decode(o); }
    catch(e){ return new TextDecoder("windows-1252").decode(o); }
  }
  function decouperCsv(t, sep){
    const lignes = [];
    let ligne = [], champ = "", cite = false;
    const fin = () => { ligne.push(champ); champ = ""; };
    for(let i = 0; i < t.length; i++){
      const c = t[i];
      if(cite){
        if(c !== '"') champ += c;
        else if(t[i + 1] === '"'){ champ += '"'; i++; }
        else cite = false;
      }else if(c === '"' && !champ.trim()){ cite = true; champ = ""; }
      else if(c === sep) fin();
      else if(c === "\n" || c === "\r"){
        if(c === "\r" && t[i + 1] === "\n") i++;
        fin(); lignes.push(ligne); ligne = [];
        if(lignes.length > LIGNES_MAX) throw erreur("tableau-trop-grand");
      }else champ += c;
    }
    if(champ || ligne.length){ fin(); lignes.push(ligne); }
    return lignes;
  }
  // Séparateur : celui qui donne le plus de colonnes de façon régulière sur les premières lignes.
  function csv(t){
    t = t.replace(/^﻿/, "");
    const impose = /^sep=(.)\r?\n/i.exec(t);
    if(impose) return decouperCsv(t.slice(impose[0].length), impose[1]);
    const debut = t.slice(0, 20000);
    let choix = ";", note = -1;
    for(const s of [";", "\t", ",", "|"]){
      const n = decouperCsv(debut, s).slice(0, 20).map(l => l.length).filter(x => x > 1).sort((a, b) => a - b);
      const v = n.length ? n[n.length >> 1] * n.length : 0;
      if(v > note){ note = v; choix = s; }
    }
    return decouperCsv(t, choix);
  }
  function html(t){
    const d = new DOMParser().parseFromString(t, "text/html");
    return [...d.querySelectorAll("table")].map((x, i) => ({ nom: "Tableau " + (i + 1), lignes: [...x.rows].slice(0, LIGNES_MAX).map(r => [...r.cells].map(c => c.textContent.trim())) }));
  }

  // ---- décompression (RFC 1951) ------------------------------------------------------------------------
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const ORDRE = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function arbre(longueurs){
    const n = new Uint16Array(16), debut = new Uint16Array(16), symboles = new Uint16Array(longueurs.length);
    for(const l of longueurs) n[l]++;
    n[0] = 0;
    for(let i = 1; i < 16; i++) debut[i] = debut[i - 1] + n[i - 1];
    longueurs.forEach((l, s) => { if(l) symboles[debut[l]++] = s; });
    return { n, symboles };
  }
  function inflate(src, taille){
    let p = 0, tampon = 0, bits = 0, s = new Uint8Array(Math.max(1024, Math.min(taille || src.length * 4, OCTETS_MAX))), n = 0;
    const lire = (k) => {
      while(bits < k){ if(p >= src.length) throw erreur("fichier-abime"); tampon |= src[p++] << bits; bits += 8; }
      const v = tampon & ((1 << k) - 1); tampon >>>= k; bits -= k; return v;
    };
    const symbole = (a) => {
      let code = 0, premier = 0, rang = 0;
      for(let l = 1; l < 16; l++){
        code |= lire(1);
        const c = a.n[l];
        if(code - c < premier) return a.symboles[rang + code - premier];
        rang += c; premier = (premier + c) << 1; code <<= 1;
      }
      throw erreur("fichier-abime");
    };
    const place = (k) => {
      if(n + k <= s.length) return;
      if(n + k > OCTETS_MAX) throw erreur("tableau-trop-grand");
      const t = new Uint8Array(Math.max(s.length * 2, n + k)); t.set(s.subarray(0, n)); s = t;
    };
    const fixeL = [], fixeD = new Array(30).fill(5);
    for(let i = 0; i < 288; i++) fixeL.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8);
    for(let dernier = 0; !dernier;){
      dernier = lire(1);
      const type = lire(2);
      if(type === 0){
        tampon = 0; bits = 0;
        const l = src[p] | src[p + 1] << 8; p += 4;
        if(p + l > src.length) throw erreur("fichier-abime");
        place(l); s.set(src.subarray(p, p + l), n); n += l; p += l;
        continue;
      }
      if(type === 3) throw erreur("fichier-abime");
      let al, ad;
      if(type === 1){ al = arbre(fixeL); ad = arbre(fixeD); }
      else{
        const nl = lire(5) + 257, nd = lire(5) + 1, nc = lire(4) + 4, lc = new Array(19).fill(0), l = [];
        for(let i = 0; i < nc; i++) lc[ORDRE[i]] = lire(3);
        const ac = arbre(lc);
        while(l.length < nl + nd){
          const c = symbole(ac);
          if(c < 16) l.push(c);
          else{
            const v = c === 16 ? l[l.length - 1] : 0, k = c === 16 ? 3 + lire(2) : c === 17 ? 3 + lire(3) : 11 + lire(7);
            if(v === undefined) throw erreur("fichier-abime");
            for(let i = 0; i < k; i++) l.push(v);
          }
        }
        al = arbre(l.slice(0, nl)); ad = arbre(l.slice(nl, nl + nd));
      }
      for(;;){
        const c = symbole(al);
        if(c < 256){ place(1); s[n++] = c; continue; }
        if(c === 256) break;
        if(c > 285) throw erreur("fichier-abime");
        const l = LB[c - 257] + lire(LX[c - 257]), q = symbole(ad);
        if(q > 29) throw erreur("fichier-abime");
        const d = DB[q] + lire(DX[q]);
        if(d > n) throw erreur("fichier-abime");
        place(l);
        for(let i = 0; i < l; i++, n++) s[n] = s[n - d];
      }
    }
    return s.subarray(0, n);
  }

  // ---- .xlsx : archive zip de fichiers XML -----------------------------------------------------------------
  function zip(o){
    const v = new DataView(o.buffer, o.byteOffset, o.byteLength);
    let fin = -1;
    for(let i = o.length - 22; i >= Math.max(0, o.length - 65600); i--) if(v.getUint32(i, true) === 0x06054b50){ fin = i; break; }
    if(fin < 0) throw erreur("fichier-abime");
    const entrees = new Map();
    let p = v.getUint32(fin + 16, true);
    for(let i = v.getUint16(fin + 10, true); i > 0; i--){
      if(p + 46 > o.length || v.getUint32(p, true) !== 0x02014b50) throw erreur("fichier-abime");
      const ln = v.getUint16(p + 28, true);
      entrees.set(new TextDecoder().decode(o.subarray(p + 46, p + 46 + ln)), { methode: v.getUint16(p + 10, true), l: v.getUint32(p + 20, true), taille: v.getUint32(p + 24, true), ou: v.getUint32(p + 42, true) });
      p += 46 + ln + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return (nom) => {
      const e = entrees.get(nom);
      if(!e) return null;
      const d = e.ou + 30 + v.getUint16(e.ou + 26, true) + v.getUint16(e.ou + 28, true), brut = o.subarray(d, d + e.l);
      const x = e.methode === 0 ? brut : e.methode === 8 ? inflate(brut, e.taille) : null;
      if(!x) throw erreur("fichier-abime");
      return new TextDecoder().decode(x);
    };
  }
  const balises = (x, nom) => Array.from(x.getElementsByTagNameNS("*", nom));
  function xml(t){
    const d = new DOMParser().parseFromString(t, "application/xml");
    if(d.getElementsByTagName("parsererror").length) throw erreur("fichier-abime");
    return d;
  }
  // Texte d'une chaîne enrichie, sans la prononciation (rPh).
  const texteDe = (x) => balises(x, "t").filter(t => !t.closest("rPh")).map(t => t.textContent).join("");
  function colonne(ref){ let n = 0; for(const c of ref){ const k = c.charCodeAt(0) - 64; if(k < 1 || k > 26) break; n = n * 26 + k; } return n - 1; }
  function poser(lignes, l, c, v){
    if(l >= LIGNES_MAX) throw erreur("tableau-trop-grand");
    if(c < 0 || c >= COLONNES_MAX) return;
    while(lignes.length <= l) lignes.push([]);
    const r = lignes[l];
    while(r.length < c) r.push("");
    r[c] = v;
  }
  function xlsx(o){
    const lire = zip(o), classeur = lire("xl/workbook.xml");
    if(!classeur) throw erreur("pas-un-tableau");
    const liens = new Map(balises(xml(lire("xl/_rels/workbook.xml.rels") || "<x/>"), "Relationship").map(r => [r.getAttribute("Id"), r.getAttribute("Target")]));
    const partages = lire("xl/sharedStrings.xml"), chaines = partages ? balises(xml(partages), "si").map(texteDe) : [];
    return balises(xml(classeur), "sheet").map(s => {
      const id = s.getAttribute("r:id") || s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
      const cible = liens.get(id) || "", t = cible && lire(cible.startsWith("/") ? cible.slice(1) : "xl/" + cible), lignes = [];
      if(t){
        let l = -1;
        for(const r of balises(xml(t), "row")){
          l = r.getAttribute("r") ? Number(r.getAttribute("r")) - 1 : l + 1;
          let c = -1;
          for(const x of balises(r, "c")){
            c = x.getAttribute("r") ? colonne(x.getAttribute("r")) : c + 1;
            const type = x.getAttribute("t"), v = balises(x, "v")[0];
            if(type === "inlineStr") poser(lignes, l, c, texteDe(x));
            else if(v) poser(lignes, l, c, type === "s" ? chaines[Number(v.textContent)] || "" : type === "b" ? (v.textContent === "1" ? "oui" : "non") : type === "str" ? v.textContent : type === "e" ? "" : Number(v.textContent));
          }
        }
      }
      return { nom: s.getAttribute("name") || "", lignes };
    });
  }

  // ---- .xls : fichier composé OLE2 contenant un flux BIFF8 ---------------------------------------------------
  function fluxOle(o){
    const v = new DataView(o.buffer, o.byteOffset, o.byteLength), LIBRE = 0xFFFFFFFA;
    const ts = 1 << v.getUint16(30, true), tm = 1 << v.getUint16(32, true), par = ts / 4, secteur = (n) => (n + 1) * ts;
    const difat = [];
    for(let i = 0; i < 109; i++) difat.push(v.getUint32(76 + i * 4, true));
    for(let s = v.getUint32(68, true), garde = 0; s < LIBRE && garde < 10000; garde++){
      for(let i = 0; i < par - 1; i++) difat.push(v.getUint32(secteur(s) + i * 4, true));
      s = v.getUint32(secteur(s) + (par - 1) * 4, true);
    }
    const fat = [];
    for(const s of difat) if(s < LIBRE) for(let i = 0; i < par; i++) fat.push(v.getUint32(secteur(s) + i * 4, true));
    const chaine = (debut, table, t, ou, source) => {
      const r = [];
      for(let s = debut; s < LIBRE && r.length <= table.length; s = table[s]) r.push(source.subarray(ou(s), ou(s) + t));
      const x = new Uint8Array(r.reduce((a, b) => a + b.length, 0));
      let n = 0;
      for(const b of r){ x.set(b, n); n += b.length; }
      return x;
    };
    const normal = (d) => chaine(d, fat, ts, secteur, o);
    const dossier = normal(v.getUint32(48, true)), w = new DataView(dossier.buffer);
    const entrees = [];
    for(let p = 0; p + 128 <= dossier.length; p += 128){
      const l = w.getUint16(p + 64, true);
      if(l > 1) entrees.push({ nom: new TextDecoder("utf-16le").decode(dossier.subarray(p, p + l - 2)), type: dossier[p + 66], debut: w.getUint32(p + 116, true), taille: w.getUint32(p + 120, true) });
    }
    return (nom) => {
      const e = entrees.find(x => x.nom === nom && x.type === 2), racine = entrees.find(x => x.type === 5);
      if(!e) return null;
      if(e.taille >= v.getUint32(56, true)) return normal(e.debut).subarray(0, e.taille);
      const mf = normal(v.getUint32(60, true)), mv = new DataView(mf.buffer), mini = [];
      for(let i = 0; i + 4 <= mf.length; i += 4) mini.push(mv.getUint32(i, true));
      return chaine(e.debut, mini, tm, (s) => s * tm, normal(racine.debut)).subarray(0, e.taille);
    };
  }
  const latin = (b) => { let s = ""; for(const c of b) s += String.fromCharCode(c); return s; };   // BIFF8 « compressé » : octet bas d'UTF-16
  const utf16 = (b) => new TextDecoder("utf-16le").decode(b);
  // Table des chaînes : ses blocs sont coupés n'importe où ; une chaîne coupée reprend par un octet d'options.
  function tableSst(blocs){
    let b = 0, p = 8;
    const r = [], total = new DataView(blocs[0].buffer, blocs[0].byteOffset).getUint32(4, true);
    const suivant = () => { while(b < blocs.length && p >= blocs[b].length){ b++; p = 0; } return b < blocs.length; };
    const octet = () => { if(!suivant()) throw erreur("fichier-abime"); return blocs[b][p++]; };
    const mot = () => octet() | octet() << 8;
    const sauter = (n) => { while(n > 0 && suivant()){ const k = Math.min(n, blocs[b].length - p); p += k; n -= k; } };
    for(let i = 0; i < total && suivant(); i++){
      let reste = mot(), options = octet(), s = "";
      const styles = options & 8 ? mot() : 0, ext = options & 4 ? (mot() | mot() << 16) >>> 0 : 0;
      while(reste > 0){
        if(p >= blocs[b].length){ b++; p = 0; if(b >= blocs.length) throw erreur("fichier-abime"); options = blocs[b][p++]; }
        const large = options & 1 ? 2 : 1, k = Math.min(reste, Math.floor((blocs[b].length - p) / large));
        if(k < 1) throw erreur("fichier-abime");
        const m = blocs[b].subarray(p, p + k * large);
        s += large === 2 ? utf16(m) : latin(m);
        p += k * large; reste -= k;
      }
      sauter(styles * 4 + ext);
      r.push(s);
    }
    return r;
  }
  function xls(o){
    const lire = fluxOle(o), f = lire("Workbook");
    if(!f) throw erreur(lire("Book") ? "xls-trop-ancien" : lire("EncryptedPackage") ? "tableau-protege" : "pas-un-tableau");
    const v = new DataView(f.buffer, f.byteOffset, f.byteLength);
    const chaine = (p) => { const n = v.getUint16(p, true), large = f[p + 2] & 1; return large ? utf16(f.subarray(p + 3, p + 3 + 2 * n)) : latin(f.subarray(p + 3, p + 3 + n)); };
    const rk = (p) => {
      const x = v.getInt32(p, true);
      let n;
      if(x & 2) n = x >> 2; else{ const d = new DataView(new ArrayBuffer(8)); d.setInt32(4, x & ~3, true); n = d.getFloat64(0, true); }
      return x & 1 ? n / 100 : n;
    };
    const feuilles = [];
    let sst = [], cour = null, attente = null;
    for(let p = 0; p + 4 <= f.length;){
      const id = v.getUint16(p, true), l = v.getUint16(p + 2, true), d = p + 4, debut = p;
      p = d + l;
      if(id === 0x2F) throw erreur("tableau-protege");
      else if(id === 0x85){ const n = f[d + 6], large = f[d + 7] & 1; feuilles.push({ ou: v.getUint32(d, true), type: f[d + 5], nom: large ? utf16(f.subarray(d + 8, d + 8 + 2 * n)) : latin(f.subarray(d + 8, d + 8 + n)), lignes: [] }); }
      else if(id === 0xFC){
        const blocs = [f.subarray(d, d + l)];
        while(p + 4 <= f.length && v.getUint16(p, true) === 0x3C){ const k = v.getUint16(p + 2, true); blocs.push(f.subarray(p + 4, p + 4 + k)); p += 4 + k; }
        sst = tableSst(blocs);
      }else if(id === 0x809){ const g = feuilles.find(x => x.ou === debut); if(g) cour = g; }
      else if(cour && l >= 6){
        const li = v.getUint16(d, true), c = v.getUint16(d + 2, true), y = cour.lignes;
        if(id === 0xFD) poser(y, li, c, sst[v.getUint32(d + 6, true)] || "");
        else if(id === 0x203) poser(y, li, c, v.getFloat64(d + 6, true));
        else if(id === 0x27E) poser(y, li, c, rk(d + 6));
        else if(id === 0xBD) for(let i = 0; i < (l - 6) / 6; i++) poser(y, li, c + i, rk(d + 4 + i * 6 + 2));
        else if(id === 0x204) poser(y, li, c, chaine(d + 6));
        else if(id === 0x205 && !f[d + 7]) poser(y, li, c, f[d + 6] ? "oui" : "non");
        else if(id === 0x06){
          if(v.getUint16(d + 12, true) !== 0xFFFF) poser(y, li, c, v.getFloat64(d + 6, true));
          else if(f[d + 6] === 0) attente = [li, c];                                   // texte : dans l'enregistrement STRING qui suit
          else if(f[d + 6] === 1) poser(y, li, c, f[d + 8] ? "oui" : "non");
        }
      }
      if(id === 0x207 && cour && attente){ poser(cour.lignes, attente[0], attente[1], chaine(d)); attente = null; }
    }
    return feuilles.filter(x => x.type === 0).map(x => ({ nom: x.nom, lignes: x.lignes }));
  }

  // ---- entrée ------------------------------------------------------------------------------------------------
  // Le contenu décide, pas l'extension. Renvoie {genre: "json", texte} ou {genre: "tableau", feuilles} (feuilles vides écartées).
  function lire(octets){
    const o = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    let feuilles;
    try{
      if(o[0] === 0x50 && o[1] === 0x4B) feuilles = xlsx(o);
      else if(o[0] === 0xD0 && o[1] === 0xCF && o[2] === 0x11 && o[3] === 0xE0) feuilles = xls(o);
      else{
        const t = decoder(o), debut = t.replace(/^﻿/, "").trimStart();
        if(debut[0] === "{" || debut[0] === "[") return { genre: "json", texte: t };
        if(/\u0000/.test(t.slice(0, 2000))) throw erreur("pas-un-tableau");
        feuilles = /^<(!doctype|html|table|\?xml|meta|head)/i.test(debut) ? html(t) : [{ nom: "CSV", lignes: csv(t) }];
      }
    }catch(e){ throw e instanceof RangeError || e instanceof TypeError ? erreur("fichier-abime") : e; }
    for(const f of feuilles) f.lignes = f.lignes.map(l => Array.from(l, c => c === undefined || (typeof c === "number" && !Number.isFinite(c)) ? "" : typeof c === "string" ? c.trim() : c));
    feuilles = feuilles.filter(f => f.lignes.some(l => l.some(c => c !== "")));
    if(!feuilles.length) throw erreur("tableau-vide");
    return { genre: "tableau", feuilles };
  }
  CB.tableur = { lire, inflate };
})(window.CB);

"use strict";
// Propositions d'équipements à la base commune. Une proposition est un export de la base (une fiche et les connecteurs,
// signaux ou catégories personnels qu'elle emploie), compressé en un code court qui voyage dans un e-mail : « RBT1.….. ».
// Le code se colle dans « Importer », ou s'ajoute à la base fournie avec build/base-commune.ps1.
window.CB = window.CB || {};
(function(CB){
  const RE = /RBT([01])\.([A-Za-z0-9_\-\s]+)\./g;
  const b64 = (o) => { let s = ""; for(let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const octets = (t) => Uint8Array.from(atob(t.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  // Export limité à une fiche et à ses références personnelles ou modifiées.
  function construire(base, type, id){
    const p = { elements: {}, modifies: {} };
    const ajouter = (t, i) => {
      const o = (base[t] || []).find(x => x.id === i);
      if(!o || (p.elements[t] || []).some(x => x.id === i)) return;
      const e = JSON.parse(JSON.stringify(o));
      delete e._etat;
      (p.elements[t] = p.elements[t] || []).push(e);
      if(o._etat === "modifie") (p.modifies[t] = p.modifies[t] || []).push(i);
    };
    ajouter(type, id);
    const o = (p.elements[type] || [])[0];
    if(!o) return null;
    const perso = (t, i) => { const x = (base[t] || []).find(y => y.id === i); if(x && x._etat !== "fourni") ajouter(t, i); };
    if(o.categorie) perso("categories", o.categorie);
    for(const q of o.ports || []){ perso("connecteurs", q.connecteur); for(const s of q.signaux || []) perso("signaux", s); }
    return { format: "rbtools.cablage.db", version: 1, date: new Date().toISOString(), elements: p.elements, supprimes: {}, modifies: p.modifies };
  }
  async function coder(objet){
    const brut = new TextEncoder().encode(JSON.stringify(objet));
    try{
      const flux = new Blob([brut]).stream().pipeThrough(new CompressionStream("deflate-raw"));
      return "RBT1." + b64(new Uint8Array(await new Response(flux).arrayBuffer())) + ".";
    }catch(e){ return "RBT0." + b64(brut) + "."; }   // navigateur sans compression
  }
  const contient = (texte) => { RE.lastIndex = 0; return RE.test(texte); };
  // Toutes les propositions d'un texte (e-mail collé en entier, plusieurs à la suite), réunies en un seul export (texte JSON).
  function decoder(texte){
    const r = { format: "rbtools.cablage.db", version: 1, elements: {}, supprimes: {}, modifies: {} };
    let n = 0;
    for(const m of String(texte).matchAll(RE)){
      let o;
      try{ const brut = octets(m[2]); o = CB.lireJson(new TextDecoder().decode(m[1] === "1" ? CB.tableur.inflate(brut) : brut)); }
      catch(e){ throw new Error("proposition-abimee"); }
      for(const champ of ["elements", "modifies"]) for(const t of Object.keys(o[champ] || {})){
        const cle = (x) => champ === "elements" ? x.id : x, l = r[champ][t] = r[champ][t] || [];
        for(const x of o[champ][t]){ const i = l.findIndex(y => cle(y) === cle(x)); if(i >= 0) l[i] = x; else l.push(x); }
      }
      n++;
    }
    if(!n) throw new Error("proposition-absente");
    return JSON.stringify(r);
  }
  CB.proposition = { construire, coder, decoder, contient };
})(window.CB);

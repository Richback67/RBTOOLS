"use strict";
// Version anglaise : mêmes clés, mêmes fonctions et mêmes tableaux que la version française, sans français oublié.
(function(){
  // Chemins d'un objet de textes, avec le type et le nombre de paramètres des fonctions.
  function forme(o, chemin, r){
    for(const k of Object.keys(o)){
      const v = o[k], c = chemin + "." + k;
      if(v && typeof v === "object" && !Array.isArray(v)) forme(v, c, r);
      else r.push(c + " " + (typeof v === "function" ? "f" + v.length : Array.isArray(v) ? "liste" + v.length : typeof v));
    }
    return r;
  }
  const FRANCAIS = /[«»éèêàùçœ]|\b(le|la|les|des|une|sur|avec|vous|aucune?|pas|fiches?|appareils?)\b/i;
  function suspects(o, chemin, r){
    for(const k of Object.keys(o)){
      const v = o[k], c = chemin + "." + k;
      if(v && typeof v === "object") suspects(v, c, r);
      else if(typeof v === "string" && FRANCAIS.test(v)) r.push(c + " : " + v);
      else if(typeof v === "function") for(const m of v.toString().match(/"[^"]*"/g) || []) if(FRANCAIS.test(m.replace(/"(sans-|avant|arriere|prises)[^"]*"/, ""))) r.push(c + " : " + m);
    }
    return r;
  }
  test("Langue : textes anglais de RBWire complets", () => {
    const fr = forme(RBW.TEXTES.fr, "", []), en = forme(RBW.TEXTES.en, "", []);
    egal(fr.filter(x => !en.includes(x)), [], "absents en anglais");
    egal(en.filter(x => !fr.includes(x)), [], "en trop en anglais");
    egal(suspects(RBW.TEXTES.en, "", []), []);
  });
  test("Langue : textes anglais de la base d'équipements complets", () => {
    const fr = forme(CB.TEXTES.fr, "", []), en = forme(CB.TEXTES.en, "", []);
    egal(fr.filter(x => !en.includes(x)), [], "absents en anglais");
    egal(en.filter(x => !fr.includes(x)), [], "en trop en anglais");
    egal(suspects(CB.TEXTES.en, "", []), []);
  });
  test("Langue : noms anglais des données fournies", () => {
    const reste = [];
    for(const t of ["categories", "connecteurs", "signaux", "cables", "racks"]) for(const e of CB_ORIGINE[t]) if(FRANCAIS.test(CB.enAnglais(t, e.nom))) reste.push(CB.enAnglais(t, e.nom));
    for(const a of CB_ORIGINE.appareils) for(const p of a.ports) if(FRANCAIS.test(CB.enAnglais("ports", p.nom))) reste.push(CB.enAnglais("ports", p.nom));
    egal(Array.from(new Set(reste)), []);
    egal(["Vidéoprojecteur", "Enceinte"].map(n => CB.enAnglais("categories", n)), ["Video projector", "Loudspeaker"]);
    egal(["powerCON bleu (embase d'entrée, type A)", "Fibre LC duplex monomode 10 m", "Alimentation 12 V (XLR 4 broches)", "P17 32 A triphasé (3P+N+T)", "XLR3 M / F 0,5 m"].map(n => CB.enAnglais("x", n)),
      ["powerCON blue (inlet, type A)", "Single-mode fibre LC duplex 10 m", "Power 12 V (XLR 4-pin)", "CEE (P17) 32 A three-phase (3P+N+E)", "XLR3 M / F 0.5 m"]);
  });
  test("Langue : deux noms anglais ne se confondent pas", () => {
    for(const t of ["categories", "connecteurs", "signaux", "cables", "racks"]){
      const noms = CB_ORIGINE[t].map(e => CB.enAnglais(t, e.nom));
      egal(noms.filter((n, i) => noms.indexOf(n) !== i && CB_ORIGINE[t][i].nom !== CB_ORIGINE[t][noms.indexOf(n)].nom), [], t);
    }
  });
})();

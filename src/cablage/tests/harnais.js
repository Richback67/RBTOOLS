"use strict";
// Mini-harnais de test : test(), egal(), vrai(), leve(), lancerTests()
(function(){
  const liste = [];
  window.test = function(nom, fn){ liste.push({ nom, fn }); };
  window.egal = function(obtenu, attendu, msg){
    const a = JSON.stringify(obtenu), b = JSON.stringify(attendu);
    if(a !== b) throw new Error((msg ? msg + " : " : "") + "obtenu " + a + ", attendu " + b);
  };
  window.vrai = function(v, msg){ if(!v) throw new Error(msg || "valeur fausse"); };
  window.leve = function(fn, code){
    let err = null;
    try{ fn(); }catch(e){ err = e; }
    if(!err) throw new Error("aucune erreur levée" + (code ? " (attendu " + code + ")" : ""));
    if(!(err instanceof Error)) throw new Error("exception qui n'est pas une Error");
    if(code !== undefined && err.message !== code) throw new Error("erreur " + err.message + ", attendu " + code);
  };
  // Exécute tous les tests, écrit le résultat dans #resultat et #details.
  // opts.erreurs : erreurs de chargement (script absent, exception globale), comptées comme échecs ;
  // opts.minimum : nombre minimal de tests attendus (un fichier de tests non chargé ne passe pas inaperçu).
  window.lancerTests = function(opts){
    opts = opts || {};
    const echecs = (opts.erreurs || []).map(m => "chargement : " + m);
    if(opts.minimum && liste.length < opts.minimum) echecs.push("seulement " + liste.length + " tests chargés (minimum " + opts.minimum + ")");
    for(const t of liste){
      try{ t.fn(); }catch(e){ echecs.push(t.nom + " : " + (e && e.message ? e.message : e)); }
    }
    const res = document.getElementById("resultat"), det = document.getElementById("details");
    res.textContent = echecs.length ? "ECHEC : " + echecs.length + (echecs.length > 1 ? " problèmes" : " problème") + " (" + liste.length + " tests)" : "OK : " + liste.length + " tests";
    res.className = echecs.length ? "ko" : "ok";
    det.innerHTML = "";
    for(const m of echecs){ const li = document.createElement("li"); li.textContent = m; det.appendChild(li); }
    return { total: liste.length, echecs };
  };
})();

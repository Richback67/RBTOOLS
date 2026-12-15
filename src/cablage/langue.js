"use strict";
// Langue de l'interface (RBWire et base d'équipements) : même réglage et même règle que RBTools (clé rbtools.lang, sinon
// langue du système). Premier script des deux pages. « ?lang=fr » ou « ?lang=en » dans l'adresse l'emporte (essais).
window.CB = window.CB || {};
(function(CB){
  let l = (/[?&]lang=(fr|en)\b/.exec(location.search) || [])[1] || "";
  if(!l) try{ l = localStorage.getItem("rbtools.lang") || ""; }catch(e){ /* stockage indisponible */ }
  if(l !== "fr" && l !== "en") l = /^fr\b/i.test((navigator.languages && navigator.languages[0]) || navigator.language || "fr") ? "fr" : "en";
  CB.LANG = l;
  CB.LOC = l === "en" ? "en-GB" : "fr-FR";
  CB.DP = l === "en" ? ": " : " : ";   // deux-points et ses espaces
  document.documentElement.lang = l;
})(window.CB);

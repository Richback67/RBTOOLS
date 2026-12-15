"use strict";
// Fiches proposées par les utilisateurs et acceptées dans la base commune. Une fiche de même id remplace celle fournie.
// Fichier réécrit par build/base-commune.ps1 : ne pas le modifier à la main.
(function(){
  const ajouts = {
  };
  const o = window.CB_ORIGINE = window.CB_ORIGINE || {};
  for(const t of Object.keys(ajouts)){
    const l = o[t] = o[t] || [];
    for(const e of ajouts[t]){ const i = l.findIndex(x => x.id === e.id); if(i >= 0) l[i] = e; else l.push(e); }
  }
})();

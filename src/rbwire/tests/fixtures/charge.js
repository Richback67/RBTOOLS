"use strict";
// Projet synthétique « à l'échelle » (développement et essai de fluidité) : une grille Videohub 40x40 12G,
// 25 autres appareils de la base, 2 zones, 102 liaisons. Aucune donnée réelle. window.RBW_CHARGE(base) -> projet.
(function(){
  window.RBW_CHARGE = function(base, ns){
    const RBW = ns || window.RBW;
    const P = RBW.projet;
    let p = P.nouveau();
    const fam = new Map((base.signaux || []).map(s => [s.id, s.famille]));
    const sdi = (q) => (q.signaux || []).some(id => fam.get(id) === "sdi");
    const fiches = (base.appareils || []).filter(a => a.id !== "blackmagic.videohub-40x40-12g" && (a.ports || []).some(sdi))
      .sort((a, b) => a.id < b.id ? -1 : 1);
    const choix = [];
    for(let i = 0; choix.length < 25 && i < fiches.length; i += Math.max(1, Math.floor(fiches.length / 25))) choix.push(fiches[i]);
    let r = P.poserAppareil(p, base, "blackmagic.videohub-40x40-12g", { x: 1600, y: 160, nom: "GRILLE" });
    p = r.projet; const grille = r.id;
    const ids = [];
    let yG = 160, yD = 160;
    choix.forEach((f, i) => {
      const gauche = i % 2 === 0;
      const y = gauche ? yG : yD;
      r = P.poserAppareil(p, base, f.id, { x: gauche ? 0 : 3200, y, nom: "APP " + (i + 1) });
      if(r.projet){ const b = RBW.geo.bloc(r.projet.appareils.find(a => a.id === r.id), []); if(gauche) yG += b.h + 64; else yD += b.h + 64; }
      if(r.projet){ p = r.projet; ids.push(r.id); }
    });
    p = P.ajouterZone(p, { nom: "Régie", x: -64, y: 64, l: 384, h: Math.max(yG, yD) }).projet;
    p = P.ajouterZone(p, { nom: "Plateau", x: 3136, y: 64, l: 384, h: Math.max(yG, yD) }).projet;
    const app = (id) => p.appareils.find(a => a.id === id);
    const gr = app(grille);
    const entrees = gr.ports.filter(q => sdi(q) && q.sens === "in"), sorties = gr.ports.filter(q => sdi(q) && q.sens === "out");
    let ie = 0, is = 0;
    for(let tour = 0; tour < 4 && p.liaisons.length < 123; tour++){
      for(const id of ids){
        const a = app(id);
        const outs = a.ports.filter(q => sdi(q) && q.sens === "out"), ins = a.ports.filter(q => sdi(q) && q.sens === "in");
        const o = outs[tour], n = ins[tour];
        if(o && ie < entrees.length && p.liaisons.length < 123){
          const x = P.relier(p, base, { appareil: id, port: o.id }, { appareil: grille, port: entrees[ie].id });
          if(x.projet){ p = x.projet; ie++; }
        }
        if(n && is < sorties.length && p.liaisons.length < 123){
          const x = P.relier(p, base, { appareil: grille, port: sorties[is].id }, { appareil: id, port: n.id });
          if(x.projet){ p = x.projet; is++; }
        }
      }
    }
    // compléter par des liaisons directes entre appareils proches (sortie -> entrée portant un signal commun)
    for(let k = 1; k <= 24 && p.liaisons.length < 123; k++){
      for(let i = 0; i + k < ids.length && p.liaisons.length < 123; i++){
        const a = app(ids[i]), b = app(ids[i + k]);
        for(const o of a.ports.filter(q => q.sens === "out")){
          const n = b.ports.find(q => q.sens === "in" && (q.signaux || []).some(s => (o.signaux || []).includes(s)));
          if(!n) continue;
          const x = P.relier(p, base, { appareil: a.id, port: o.id }, { appareil: b.id, port: n.id });
          if(x.projet){ p = x.projet; break; }
        }
      }
    }
    return P.rattacher(p);
  };
})();

"use strict";
// Géométrie des blocs RBWire (fonctions pures) : disposition d'un appareil en bloc, points d'ancrage des ports,
// boîte englobante d'un projet. Ne dépend d'aucun DOM ; ne lève pas d'exception sur une donnée utilisateur.
window.RBW = window.RBW || {};
(function(RBW){
  const GRILLE = 16, LARGEUR_BLOC = 192, ENTETE = 40, LIGNE = 16, INTERTITRE = 16, BAS = 8;
  const BAS_VERTICAL = 64;   // hauteur des noms écrits à la verticale (5 ports du bas et plus)

  // Côté d'un port : "g", "d" ou "b" (rangée centrée sur le bord du bas ; jamais pour un port de patch, qui a deux faces).
  const coteDe = (p) => p.cote === "g" || p.cote === "d" || (p.cote === "b" && !p.faces) ? p.cote : (p.sens === "in" ? "g" : "d");
  const tab = (v) => Array.isArray(v) ? v : [];
  const cleLien = (e) => e.appareil + "|" + e.port;

  // Bloc d'un appareil. liaisons : celles du projet (un port masqué n'est visible que s'il est relié).
  // Un port de patch (faces) occupe UNE ligne de sa colonne (cote) mais porte deux ancrages : « arriere » au bord
  // gauche, « avant » au bord droit, à la même hauteur.
  function bloc(appareil, liaisons){
    const a = appareil || {};
    const x = Number(a.x) || 0, y = Number(a.y) || 0;
    const relies = new Set();
    for(const l of tab(liaisons)){
      if(!l) continue;
      if(l.de && l.de.appareil === a.id) relies.add(cleLien(l.de));
      if(l.vers && l.vers.appareil === a.id) relies.add(cleLien(l.vers));
    }
    const visibles = tab(a.ports).filter(p => p && (!p.masque || relies.has(a.id + "|" + p.id)));
    const colonnes = { g: [], d: [], b: [] };
    for(const p of visibles) colonnes[coteDe(p)].push(p);

    const lignes = [], ports = [];
    const hauteurs = { g: 0, d: 0 };
    for(const cote of ["g", "d"]){
      // regroupement par section : ordre de première apparition, ports sans section d'abord dans leur rang
      const groupes = [], index = new Map();
      for(const p of colonnes[cote]){
        const s = p.section || "";
        if(!index.has(s)){ index.set(s, groupes.length); groupes.push({ section: s, ports: [] }); }
        groupes[index.get(s)].ports.push(p);
      }
      let dy = 0;
      for(const g of groupes){
        if(g.section){ lignes.push({ type: "section", texte: g.section, cote }); dy += INTERTITRE; }
        for(const p of g.ports){
          const yy = y + ENTETE + dy + LIGNE / 2;
          // port avec une adresse IP : deux lignes (nom, puis IP à la même taille de texte, décision P7)
          const hl = p.reseau && typeof p.reseau === "object" && p.reseau.ip ? 2 * LIGNE : LIGNE;
          lignes.push({ type: "port", texte: p.nom || "", cote, id: p.id, h: hl });
          if(p.faces){
            ports.push({ id: p.id, face: "arriere", cote: "g", x: x, y: yy });
            ports.push({ id: p.id, face: "avant", cote: "d", x: x + LARGEUR_BLOC, y: yy });
          }else{
            ports.push({ id: p.id, cote, x: cote === "g" ? x : x + LARGEUR_BLOC, y: yy });
          }
          dy += hl;
        }
      }
      hauteurs[cote] = dy;
    }
    // ports du bas : écart en multiples de la grille, centrés ; noms à l'horizontale jusqu'à 4 ports, sinon à la verticale
    const nb = colonnes.b.length, vertical = nb > 4;
    const ecart = !nb ? 0 : nb === 1 ? LARGEUR_BLOC : nb <= 4 ? [96, 64, 48][nb - 2] : nb <= 6 ? 32 : nb <= 11 ? GRILLE : (LARGEUR_BLOC - GRILLE) / (nb - 1);
    const hBas = !nb ? 0 : vertical ? BAS_VERTICAL : (colonnes.b.some(p => p.reseau && typeof p.reseau === "object" && p.reseau.ip) ? 2 : 1) * LIGNE;
    const brut = ENTETE + Math.max(hauteurs.g, hauteurs.d) + BAS + hBas;
    const h = Math.ceil(brut / GRILLE) * GRILLE;
    colonnes.b.forEach((p, i) => {
      const xx = x + LARGEUR_BLOC / 2 + (i - (nb - 1) / 2) * (nb === 1 ? 0 : ecart);
      lignes.push({ type: "bas", texte: p.nom || "", cote: "b", id: p.id, x: xx - x, ecart, vertical });
      ports.push({ id: p.id, cote: "b", x: xx, y: y + h });
    });
    return { id: a.id, x, y, l: LARGEUR_BLOC, h, ports, lignes };
  }

  // Boîte englobante d'un projet (appareils, zones, textes, points manuels des liaisons) ; projet vide : tout à 0.
  function boiteEnglobante(projet){
    const p = projet || {};
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const pt = (x, y) => { if(Number.isFinite(x) && Number.isFinite(y)){ x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } };
    for(const a of tab(p.appareils)){ if(!a || typeof a !== "object") continue; const b = bloc(a, p.liaisons); pt(b.x, b.y); pt(b.x + b.l, b.y + b.h); }
    for(const z of tab(p.zones)){ if(!z) continue; pt(z.x, z.y); pt(z.x + (z.l || 0), z.y + (z.h || 0)); }
    for(const t of tab(p.textes)) if(t) pt(t.x, t.y);
    for(const l of tab(p.liaisons)) if(l) for(const q of tab(l.points)) if(q) pt(q.x, q.y);
    if(x0 === Infinity) return { x: 0, y: 0, l: 0, h: 0 };
    return { x: x0, y: y0, l: x1 - x0, h: y1 - y0 };
  }

  // Point à d px du port, dans le sens de sortie.
  const sortie = (p, d) => p.cote === "b" ? { x: p.x, y: p.y + d } : { x: p.cote === "g" ? p.x - d : p.x + d, y: p.y };

  RBW.geo = { sortie, GRILLE, LARGEUR_BLOC, ENTETE, LIGNE, INTERTITRE, bloc, boiteEnglobante };
})(window.RBW);

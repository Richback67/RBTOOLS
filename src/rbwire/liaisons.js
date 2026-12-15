"use strict";
// Liaisons RBWire : fonctions pures utilisées par l'éditeur (sens d'une nouvelle liaison, débit à préciser par appareil,
// câbles du catalogue, points de passage, milieu d'un tracé). Aucune exception sur une donnée utilisateur.
window.RBW = window.RBW || {};
(function(RBW){
  const tab = (v) => Array.isArray(v) ? v : [];
  const fini = (v) => typeof v === "number" && Number.isFinite(v);

  function extremite(projet, e){
    const a = e && tab(projet && projet.appareils).find(x => x && x.id === e.appareil);
    const q = a && tab(a.ports).find(x => x && x.id === e.port);
    return q ? RBW.controle.portVu(a, q, e.face) : null;
  }

  // Une liaison va de la source vers la destination : tracée depuis une entrée vers une sortie, elle est retournée.
  // Renvoie [de, vers] (mêmes objets, éventuellement échangés).
  function orienter(projet, de, vers){
    const a = extremite(projet, de), b = extremite(projet, vers);
    const sa = a && a.sens, sb = b && b.sens;
    if((sa === "in" && (sb === "out" || sb === "io")) || (sa === "io" && sb === "out")) return [vers, de];
    return [de, vers];
  }

  // Signaux proposés pour une liaison : ceux du port source (liste de capacités), dans l'ordre du port.
  function signauxSource(projet, l){
    const q = extremite(projet, l && l.de);
    return q ? tab(q.signaux).slice() : [];
  }

  // Câbles du catalogue entre les deux connecteurs (faces de patch comprises) : [correspondants, autres].
  function cables(base, projet, l){
    const a = extremite(projet, l && l.de), b = extremite(projet, l && l.vers);
    const tous = tab(base && base.cables);
    const bons = a && b && a.connecteur && b.connecteur ? CB.cablesEntre(base, a.connecteur, b.connecteur) : [];
    const ids = new Set(bons.map(c => c.id));
    return { correspondants: bons, autres: tous.filter(c => !ids.has(c.id)) };
  }

  // Liaisons « à préciser » d'un appareil (dans l'ordre du projet).
  function aPreciser(base, projet, appId){
    return tab(projet && projet.liaisons).filter(l => l && ((l.de && l.de.appareil === appId) || (l.vers && l.vers.appareil === appId))
      && RBW.controle.liaison(base, projet, l).etat === "a-preciser");
  }

  // Signaux qu'on peut appliquer aux liaisons à préciser d'un appareil : portés par les deux ports d'au moins une liaison.
  // [{signal, n}] trié par famille puis niveau décroissant.
  function signauxPossibles(base, projet, appId){
    const n = new Map();
    for(const l of aPreciser(base, projet, appId)){
      const a = extremite(projet, l.de), b = extremite(projet, l.vers);
      const sb = new Set(tab(b && b.signaux));
      for(const s of tab(a && a.signaux)) if(sb.has(s)) n.set(s, (n.get(s) || 0) + 1);
    }
    const sig = new Map(tab(base && base.signaux).map(s => [s.id, s]));
    return [...n].map(([signal, k]) => ({ signal, n: k })).sort((u, v) => {
      const a = sig.get(u.signal) || {}, b = sig.get(v.signal) || {};
      return String(a.famille || "").localeCompare(String(b.famille || "")) || (b.niveau || 0) - (a.niveau || 0) || u.signal.localeCompare(v.signal);
    });
  }

  // Applique signal à toutes les liaisons à préciser de l'appareil dont les deux ports portent ce signal.
  // Renvoie {projet, n (liaisons précisées), ignorees (liaisons à préciser laissées telles quelles)}.
  function preciserDebit(base, projet, appId, signal){
    const cibles = aPreciser(base, projet, appId);
    const ids = new Set();
    for(const l of cibles){
      const a = extremite(projet, l.de), b = extremite(projet, l.vers);
      if(tab(a && a.signaux).includes(signal) && tab(b && b.signaux).includes(signal)) ids.add(l.id);
    }
    if(!ids.size) return { projet, n: 0, ignorees: cibles.length };
    const p = JSON.parse(JSON.stringify(projet));
    for(const l of p.liaisons) if(ids.has(l.id)) l.signal = signal;
    return { projet: p, n: ids.size, ignorees: cibles.length - ids.size };
  }

  // Distance d'un point à un segment, et position projetée.
  function surSegment(p, a, b){
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    const x = a.x + t * dx, y = a.y + t * dy;
    return { d: Math.hypot(p.x - x, p.y - y), t };
  }
  // Position d'un point le long du tracé : {k: segment le plus proche, t: paramètre de la projection sur ce segment}.
  function rang(r, p){
    let k = 0, t = 0, d0 = Infinity;
    for(let i = 0; i + 1 < r.length; i++){ const s = surSegment(p, r[i], r[i + 1]); if(s.d < d0){ d0 = s.d; k = i; t = s.t; } }
    return { k, t };
  }

  // Nouveau point de passage pt sur une liaison dont le tracé est route : renvoie la nouvelle liste de points manuels,
  // pt inséré entre les points manuels qui l'entourent le long du tracé.
  function insererPoint(route, manuels, pt){
    const r = tab(route), m = tab(manuels).filter(q => q && fini(q.x) && fini(q.y));
    if(!pt || !fini(pt.x) || !fini(pt.y)) return m.slice();
    const nouveau = rang(r, pt);
    // rang de chaque point manuel dans le tracé (sommet confondu : début de son segment, t = 0 ; sinon projection) ;
    // sur le même segment que le nouveau point, l'ordre suit le paramètre de projection.
    let avant = 0;
    for(const q of m){
      const k = r.findIndex(s => s.x === q.x && s.y === q.y);
      const pos = k >= 0 ? { k, t: 0 } : rang(r, q);
      if(pos.k < nouveau.k || (pos.k === nouveau.k && pos.t <= nouveau.t)) avant++;
    }
    const n = m.map(q => ({ x: q.x, y: q.y }));
    n.splice(avant, 0, { x: pt.x, y: pt.y });
    return n;
  }

  // Milieu d'un tracé (à mi-longueur) : {x, y, horizontal} ; null pour un tracé vide.
  function milieu(pts){
    const r = tab(pts).filter(q => q && fini(q.x) && fini(q.y));
    if(!r.length) return null;
    if(r.length === 1) return { x: r[0].x, y: r[0].y, horizontal: true };
    let total = 0;
    for(let i = 0; i + 1 < r.length; i++) total += Math.hypot(r[i + 1].x - r[i].x, r[i + 1].y - r[i].y);
    let reste = total / 2;
    for(let i = 0; i + 1 < r.length; i++){
      const a = r[i], b = r[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y);
      if(reste <= l && l > 0){ const t = reste / l; return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), horizontal: Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) }; }
      reste -= l;
    }
    const z = r[r.length - 1];
    return { x: z.x, y: z.y, horizontal: true };
  }

  RBW.liaisons = { extremite, orienter, signauxSource, cables, aPreciser, signauxPossibles, preciserDebit, insererPoint, milieu };
})(window.RBW);

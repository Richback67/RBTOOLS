"use strict";
// Tracé des liaisons RBWire : polylignes à angles droits qui évitent les blocs (A* sur grille). Fonctions pures,
// déterministes (départage fixe : f, puis g décroissant, puis ordre d'insertion), sans exception sur donnée utilisateur.
window.RBW = window.RBW || {};
(function(RBW){
  const G = () => RBW.geo;
  const GRILLE = 16, AMORCE = 16, MARGE_OBSTACLE = 8, MARGE_CASES = 10, COUT_COUDE = 3 * GRILLE;
  const SEAU = 128;                 // côté d'un seau de l'index d'obstacles
  const CASES_MAX = 600000;         // au-delà, pas de recherche (chemin direct)
  // Plafond d'expansions pour les images de glisser seulement (options.expansionsMax = EXPANSIONS_GLISSER) : une cible
  // inatteignable sur un grand dessin ferait explorer toute la
  // grille (80 à 200 ms, une image perdue) ; au-delà : repli en L et signaler. Le tracé complet (rendu, impression,
  // liaisons()) n'a pas de plafond : une longue liaison légitime peut demander plus de 30 000 expansions.
  // Déterministe (compte d'états, pas de chronomètre).
  const EXPANSIONS_GLISSER = 30000;
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];   // 0 droite, 1 bas, 2 gauche, 3 haut

  // ---- index d'obstacles ----------------------------------------------------------------------
  // Rectangles élargis de MARGE_OBSTACLE, rangés dans des seaux de SEAU px : un point n'est testé que contre
  // les rectangles de son seau. Un point est bloqué s'il est strictement à l'intérieur d'un rectangle élargi.
  function indexer(blocs){
    const seaux = new Map(), rects = [], parId = {};
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const cle = (bx, by) => (bx + 100000) * 200003 + (by + 100000);
    for(const b of (blocs || [])){
      if(!b || !Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.l) || !Number.isFinite(b.h)) continue;
      if(b.id !== undefined) parId[b.id] = b;
      const r = { x0: b.x - MARGE_OBSTACLE, y0: b.y - MARGE_OBSTACLE, x1: b.x + b.l + MARGE_OBSTACLE, y1: b.y + b.h + MARGE_OBSTACLE, rx0: b.x, ry0: b.y, rx1: b.x + b.l, ry1: b.y + b.h };
      rects.push(r);
      x0 = Math.min(x0, r.x0); y0 = Math.min(y0, r.y0); x1 = Math.max(x1, r.x1); y1 = Math.max(y1, r.y1);
      for(let bx = Math.floor(r.x0 / SEAU); bx <= Math.floor(r.x1 / SEAU); bx++){
        for(let by = Math.floor(r.y0 / SEAU); by <= Math.floor(r.y1 / SEAU); by++){
          const k = cle(bx, by); let s = seaux.get(k);
          if(!s){ s = []; seaux.set(k, s); }
          s.push(r);
        }
      }
    }
    // exemptes : rectangles dont seule la marge est tolérée (le bloc lui-même reste bloqué).
    function bloque(px, py, exemptes){
      const s = seaux.get(cle(Math.floor(px / SEAU), Math.floor(py / SEAU)));
      if(!s) return false;
      for(let i = 0; i < s.length; i++){
        const r = s[i];
        if(px > r.x0 && px < r.x1 && py > r.y0 && py < r.y1){
          if(exemptes && exemptes.length && exemptes.includes(r)){
            if(px > r.rx0 && px < r.rx1 && py > r.ry0 && py < r.ry1) return true;
          }else return true;
        }
      }
      return false;
    }
    // Rectangles élargis qui contiennent le point.
    function contenant(px, py){
      const s = seaux.get(cle(Math.floor(px / SEAU), Math.floor(py / SEAU))), r = [];
      if(s) for(const q of s) if(px > q.x0 && px < q.x1 && py > q.y0 && py < q.y1) r.push(q);
      return r;
    }
    return { bloque, contenant, rects, parId, boite: rects.length ? { x0, y0, x1, y1 } : null };
  }

  // ---- tas binaire (f, -g, ordre d'insertion) ------------------------------------------------------
  function Tas(){
    this.f = []; this.g = []; this.q = []; this.s = []; this.n = 0; this.seq = 0;
  }
  Tas.prototype.avant = function(i, j){
    if(this.f[i] !== this.f[j]) return this.f[i] < this.f[j];
    if(this.g[i] !== this.g[j]) return this.g[i] > this.g[j];
    return this.q[i] < this.q[j];
  };
  Tas.prototype.echange = function(i, j){
    let t = this.f[i]; this.f[i] = this.f[j]; this.f[j] = t;
    t = this.g[i]; this.g[i] = this.g[j]; this.g[j] = t;
    t = this.q[i]; this.q[i] = this.q[j]; this.q[j] = t;
    t = this.s[i]; this.s[i] = this.s[j]; this.s[j] = t;
  };
  Tas.prototype.pousse = function(f, g, s){
    let i = this.n++;
    this.f[i] = f; this.g[i] = g; this.q[i] = this.seq++; this.s[i] = s;
    while(i > 0){
      const p = (i - 1) >> 1;
      if(!this.avant(i, p)) break;
      this.echange(i, p); i = p;
    }
  };
  Tas.prototype.tire = function(){   // renvoie l'état ; g de cet élément dans this.gTire
    this.gTire = this.g[0];
    const s = this.s[0], dernier = --this.n;
    if(dernier > 0){
      this.f[0] = this.f[dernier]; this.g[0] = this.g[dernier]; this.q[0] = this.q[dernier]; this.s[0] = this.s[dernier];
      let i = 0;
      for(;;){
        const a = 2 * i + 1, b = a + 1; let m = i;
        if(a < dernier && this.avant(a, m)) m = a;
        if(b < dernier && this.avant(b, m)) m = b;
        if(m === i) break;
        this.echange(i, m); i = m;
      }
    }
    return s;
  };

  // Tampons réutilisés d'une recherche à l'autre (tampons agrandis au besoin ; marque = numéro de recherche).
  const T = { marque: 0, g: null, parent: null, vu: null, etatCase: null, casesVu: null };
  function preparer(nCases){
    if(!T.g || T.g.length < nCases * 4){
      const n = Math.max(nCases, T.g ? Math.ceil(T.g.length / 4 * 1.5) : 0);
      T.g = new Float64Array(n * 4); T.parent = new Int32Array(n * 4); T.vu = new Int32Array(n * 4);
      T.etatCase = new Uint8Array(n); T.casesVu = new Int32Array(n); T.marque = 0;
    }
    return ++T.marque;
  }

  const arrondiG = (v) => Math.round(v / GRILLE);

  // A* de la case (sx, sy) vers (ex, ey) en cases ; dirDep : sens de l'amorce de départ ; dirFin : sens de l'amorce
  // d'arrivée (de la case d'arrivée vers le port). Renvoie [{cx, cy}] ou null.
  function recherche(sx, sy, ex, ey, dirDep, dirFin, index, exemptes, minCx, minCy, W, H, plafond){
    const marque = preparer(W * H);
    const { g: GS, parent, vu, etatCase, casesVu } = T;
    const idCase = (cx, cy) => (cy - minCy) * W + (cx - minCx);
    const departId = idCase(sx, sy), butId = idCase(ex, ey);
    const libre = (cx, cy, id) => {
      if(id === departId || id === butId) return true;
      if(casesVu[id] !== marque){ casesVu[id] = marque; etatCase[id] = index.bloque(cx * GRILLE, cy * GRILLE, exemptes) ? 2 : 1; }
      return etatCase[id] === 1;
    };
    if(departId === butId) return [{ cx: sx, cy: sy }];
    const tas = new Tas();
    const h = (cx, cy) => (Math.abs(cx - ex) + Math.abs(cy - ey)) * GRILLE;
    const e0 = departId * 4 + dirDep;
    GS[e0] = 0; vu[e0] = marque; parent[e0] = -1;
    tas.pousse(h(sx, sy), 0, e0);
    let expansions = 0;
    while(tas.n > 0){
      const etat = tas.tire(), g = tas.gTire;
      if(g > GS[etat]) continue;   // entrée périmée
      if(++expansions > plafond) return null;
      const id = etat >> 2, d = etat & 3;
      if(id === butId){
        const chemin = [];
        for(let s = etat; s !== -1; s = parent[s]){
          const c = s >> 2;
          chemin.push({ cx: minCx + (c % W), cy: minCy + Math.floor(c / W) });
        }
        return chemin.reverse();
      }
      const cx = minCx + (id % W), cy = minCy + Math.floor(id / W);
      for(let nd = 0; nd < 4; nd++){
        if(nd === ((d + 2) & 3)) continue;   // pas de demi-tour
        const nx = cx + DX[nd], ny = cy + DY[nd];
        if(nx < minCx || ny < minCy || nx >= minCx + W || ny >= minCy + H) continue;
        const nid = idCase(nx, ny);
        if(!libre(nx, ny, nid)) continue;
        let cout = GRILLE + (nd !== d ? COUT_COUDE : 0);
        if(nid === butId){
          if(nd === ((dirFin + 2) & 3)) continue;   // arriverait à contresens de l'amorce d'arrivée
          if(nd !== dirFin) cout += COUT_COUDE;
        }
        const ng = g + cout, ns = nid * 4 + nd;
        if(vu[ns] === marque && GS[ns] <= ng) continue;
        vu[ns] = marque; GS[ns] = ng; parent[ns] = etat;
        tas.pousse(ng + h(nx, ny), ng, ns);
      }
    }
    return null;
  }

  // Supprime doublons et points alignés intermédiaires.
  function simplifier(pts, garde){
    const r = [];
    for(const p of pts){
      if(r.length && r[r.length - 1].x === p.x && r[r.length - 1].y === p.y) continue;
      r.push({ x: p.x, y: p.y });
      while(r.length >= 3 && !(garde && garde.has(r[r.length - 2].x + "," + r[r.length - 2].y))){
        const a = r[r.length - 3], b = r[r.length - 2], c = r[r.length - 1];
        if((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) r.splice(r.length - 2, 1); else break;
      }
    }
    return r;
  }
  // Ajoute les points de q à r avec un coude (horizontal d'abord) pour garder des segments horizontaux / verticaux.
  function relier(r, q){
    const dernier = r[r.length - 1];
    if(dernier && dernier.x !== q.x && dernier.y !== q.y) r.push({ x: q.x, y: dernier.y });
    r.push(q);
  }
  function enL(a, b){
    const r = [{ x: a.x, y: a.y }];
    if(a.x !== b.x && a.y !== b.y) r.push({ x: b.x, y: a.y });
    r.push({ x: b.x, y: b.y });
    return simplifier(r);
  }

  const sensAmorce = (cote) => cote === "g" ? 2 : cote === "b" ? 1 : 0;
  const coteSur = (p) => p && (p.cote === "g" || p.cote === "b") ? p.cote : "d";

  // chemin(depart, arrivee, obstacles, options?) : obstacles = tableau de rectangles {x, y, l, h} ou index d'indexer().
  function chemin(depart, arrivee, obstacles, options){
    const opt = options || {};
    const signaler = () => { if(typeof opt.signaler === "function") opt.signaler(); };
    const dep = { x: Number(depart && depart.x), y: Number(depart && depart.y), cote: coteSur(depart) };
    const arr = { x: Number(arrivee && arrivee.x), y: Number(arrivee && arrivee.y), cote: coteSur(arrivee) };
    if(![dep.x, dep.y, arr.x, arr.y].every(Number.isFinite)) return [];
    const index = obstacles && typeof obstacles.bloque === "function" ? obstacles : indexer(Array.isArray(obstacles) ? obstacles : []);

    // Amorces : le premier point de grille à au moins AMORCE px du port, dans le sens de sortie ; s'il tombe dans le
    // corps d'un autre bloc (voisin très proche), le premier point de grille à au moins 8 px. Le segment d'amorce et le
    // petit décrochage vertical (<= 8 px) vers la case de grille ne sont pas testés contre les blocs : ils restent dans
    // la marge de 8 px du bloc voisin au pire (l'amorce de 8 px sort du port avant tout bloc distinct).
    const dansCorps = (px, py) => !!index.contenant && index.contenant(px, py).some(r => px > r.rx0 && px < r.rx1 && py > r.ry0 && py < r.ry1);
    const amorce = (p) => {
      if(p.cote === "b"){   // sortie vers le bas
        const x = arrondiG(p.x) * GRILLE, pref = Math.ceil((p.y + AMORCE) / GRILLE) * GRILLE;
        return { x, y: dansCorps(x, pref) ? Math.ceil((p.y + 8) / GRILLE) * GRILLE : pref };
      }
      return { x: amorceX(p), y: arrondiG(p.y) * GRILLE };
    };
    const amorceX = (p) => {
      const pref = p.cote === "g" ? Math.floor((p.x - AMORCE) / GRILLE) * GRILLE : Math.ceil((p.x + AMORCE) / GRILLE) * GRILLE;
      if(!dansCorps(pref, arrondiG(p.y) * GRILLE)) return pref;
      const court = p.cote === "g" ? Math.floor((p.x - 8) / GRILLE) * GRILLE : Math.ceil((p.x + 8) / GRILLE) * GRILLE;
      return court;
    };
    const pa = amorce(dep), pb = amorce(arr);
    const sCx = pa.x / GRILLE, sCy = pa.y / GRILLE, eCx = pb.x / GRILLE, eCy = pb.y / GRILLE;

    const b = index.boite;
    let minCx = Math.min(sCx, eCx), maxCx = Math.max(sCx, eCx), minCy = Math.min(sCy, eCy), maxCy = Math.max(sCy, eCy);
    if(b){
      minCx = Math.min(minCx, Math.floor(b.x0 / GRILLE)); maxCx = Math.max(maxCx, Math.ceil(b.x1 / GRILLE));
      minCy = Math.min(minCy, Math.floor(b.y0 / GRILLE)); maxCy = Math.max(maxCy, Math.ceil(b.y1 / GRILLE));
    }
    minCx -= MARGE_CASES; minCy -= MARGE_CASES; maxCx += MARGE_CASES; maxCy += MARGE_CASES;
    const W = maxCx - minCx + 1, H = maxCy - minCy + 1;
    // Cases d'amorce prises dans la marge d'un autre bloc : seule la marge est tolérée (le bloc reste bloqué).
    const exemptes = index.contenant ? index.contenant(sCx * GRILLE, sCy * GRILLE).concat(index.contenant(eCx * GRILLE, eCy * GRILLE)) : [];
    if(exemptes.length && typeof opt.chevauche === "function") opt.chevauche();
    let cases = null;
    const plafond = Number.isFinite(opt.expansionsMax) && opt.expansionsMax > 0 ? opt.expansionsMax : Infinity;
    if(W * H <= CASES_MAX) cases = recherche(sCx, sCy, eCx, eCy, sensAmorce(dep.cote), sensAmorce(arr.cote) ^ 2, index, exemptes, minCx, minCy, W, H, plafond);
    if(!cases){ signaler(); return enL(dep, arr); }

    const pts = [{ x: dep.x, y: dep.y }, dep.cote === "b" ? { x: dep.x, y: pa.y } : { x: pa.x, y: dep.y }];
    for(const c of cases) relier(pts, { x: c.cx * GRILLE, y: c.cy * GRILLE });
    relier(pts, arr.cote === "b" ? { x: arr.x, y: pb.y } : { x: pb.x, y: arr.y });
    pts.push({ x: arr.x, y: arr.y });
    return simplifier(pts);
  }

  // ---- liaisons d'un projet -----------------------------------------------------------------------
  function blocsDuProjet(projet){
    const p = projet || {};
    return (Array.isArray(p.appareils) ? p.appareils : []).filter(a => a && typeof a === "object").map(a => G().bloc(a, p.liaisons));
  }
  function ancrage(index, e){
    const b = e && index.parId[e.appareil];
    if(!b) return null;
    const cand = b.ports.filter(q => q.id === e.port);
    if(!cand.length) return null;
    const q = (e.face && cand.find(c => c.face === e.face)) || cand[0];
    return { x: q.x, y: q.y, cote: q.cote };
  }

  // liaison(projet, liaison, options?) ; options.index : index déjà construit (indexer(blocs)) ; options.signaler.
  function liaison(projet, lien, options){
    const opt = options || {};
    if(!lien) return [];
    const index = opt.index || indexer(blocsDuProjet(projet));
    const dep = ancrage(index, lien.de), arr = ancrage(index, lien.vers);
    if(!dep || !arr) return [];
    const manuels = (Array.isArray(lien.points) ? lien.points : []).filter(q => q && Number.isFinite(q.x) && Number.isFinite(q.y));
    if(!manuels.length) return chemin(dep, arr, index, opt);
    const pts = [{ x: dep.x, y: dep.y }, G().sortie(dep, AMORCE)], fin = G().sortie(arr, AMORCE);
    const garde = new Set(manuels.map(q => q.x + "," + q.y));
    for(const q of manuels) relier(pts, { x: q.x, y: q.y });
    relier(pts, fin);
    pts.push({ x: arr.x, y: arr.y });
    return simplifier(pts, garde);
  }

  // Tracé de toutes les liaisons du projet avec un seul index : { idLiaison: points }.
  function liaisons(projet, options){
    const opt = Object.assign({}, options || {});
    opt.index = opt.index || indexer(blocsDuProjet(projet));
    const r = {};
    for(const l of (projet && Array.isArray(projet.liaisons) ? projet.liaisons : [])) if(l) r[l.id] = liaison(projet, l, opt);
    return r;
  }

  RBW.trace = { indexer, chemin, liaison, liaisons, blocsDuProjet, EXPANSIONS_GLISSER };
})(window.RBW);

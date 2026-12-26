"use strict";
// Éditeur RBWire : état de l'interface (projet, sélection, vue, outil), bibliothèque, gestes à la souris et au clavier.
// Toute modification passe par appliquer() : un nouveau projet (fonctions pures de RBW.projet), un instantané
// d'historique par geste terminé, puis le rendu. Point d'entrée global : RBW.editeur.
window.RBW = window.RBW || {};
(function(RBW){
  const TX = RBW.TXT.ui, P = RBW.projet, R = RBW.rendu, PN = RBW.panneaux, F = RBW.fichiers, LI = RBW.liaisons, h = PN.h;
  const GRILLE = RBW.geo.GRILLE, ZOOM_MIN = 0.1, ZOOM_MAX = 4, HAUTEUR_FICHE = 44, DECALAGE_COLLER = 2 * GRILLE;
  // RAYON_PORT : px d'écran autour d'un point de port qui commencent une liaison ; RAYON_CIBLE : accroche à l'arrivée.
  const RAYON_PORT = 8, RAYON_CIBLE = 12, DELAI_COPIE = 2000, DUREE_BULLE = 3500;
  const $ = (id) => document.getElementById(id);
  // Dans RBTools (cadre de app.html) : nouveau projet, ouverture, enregistrement, reprise et impression sont dans la barre et
  // l'accueil de RBTools, qui pilote RBW.editeur (creer, resume, ouvrirTexte, enregistrer, imprimer, rechargerBase).
  const HEBERGE = document.documentElement.dataset.hote === "rbtools" || /[?&]hote=rbtools\b/.test(location.search);
  const aimanter = (v) => Math.round(v / GRILLE) * GRILLE;
  const tri = (a, b) => String(a).localeCompare(String(b), RBW.LOC, { sensitivity: "base", numeric: true });

  // ---- base d'équipements (fournie + modifications faites dans l'éditeur de la base) --------------
  function chargerBase(){
    let stockage = null;
    try{ stockage = window.localStorage; stockage.getItem("rbtools.cablage.db.v1"); }catch(e){ stockage = null; }
    const memoire = { getItem: () => null, setItem: () => {} };
    const origine = window.CB_ORIGINE || { connecteurs: [], signaux: [], categories: [], appareils: [], cables: [] };
    return CB.appliquer(origine, CB.chargerPerso(stockage || memoire));
  }

  // ---- état ----------------------------------------------------------------------------------------
  const S = {
    projet: P.nouveau(), base: null, hist: P.historique(),
    selection: [], vue: { x: 40, y: 40, z: 1 }, outil: "selection",
    presse: null, collages: 0, espace: false, geste: null,
    biblio: { recherche: "", domaine: "", categorie: "", marque: "", liste: [] },
    // fichier : nom du dernier fichier ouvert / enregistré ; modifie : modifications non enregistrées dans un fichier.
    nomFichier: null, modifie: false, stockage: null, copie: "ok", onglet: "biblio",
    // version : compteur de modifications ; occupe : ouverture en cours ; repriseEnCours : question « Reprendre ? » affichée
    // (dépôts de fichier ignorés, copie automatique suspendue).
    // copieGardee : copie d'un autre projet gardée à la demande (« Nouveau projet » à la reprise) jusqu'à la prochaine modification.
    version: 0, occupe: 0, repriseEnCours: false, copieGardee: false,
    // aCadrer : « Tout afficher » demandé pendant que le cadre était masqué, fait dès qu'il a une taille.
    aCadrer: false,
    // mode : onglet affiché, "cablage", "rack" ou "rapport" ; aRedessiner : câblage modifié pendant que l'onglet Rack était affiché.
    mode: "cablage", aRedessiner: ""
  };
  let svg = null;
  const EB = RBW.editeurBaies, enRack = () => S.mode === "rack", enRapport = () => S.mode === "rapport";

  function statut(texte, classe){ const s = $("statut"); s.textContent = texte || ""; s.className = "statut" + (classe ? " " + classe : ""); }

  const existe = (p, id) => p.appareils.some(x => x.id === id) || p.zones.some(x => x.id === id) || p.textes.some(x => x.id === id) || p.liaisons.some(x => x.id === id);

  function redessiner(complet){
    if(enRack() || enRapport()){
      if(complet) S.aRedessiner = "complet"; else if(!S.aRedessiner) S.aRedessiner = "partiel";
      if(enRack()) EB.rafraichir(); else rendreRapport();
      return null;
    }
    const t = R.dessiner(svg, S.projet, S.base, { vue: S.vue, selection: S.selection, complet: !!complet });
    majPoignees(); majRevoir();
    return t;
  }
  // Poignées des points de passage : seulement pour une liaison sélectionnée seule.
  function majPoignees(){
    const l = S.selection.length === 1 ? S.projet.liaisons.find(x => x.id === S.selection[0]) : null;
    R.poignees(svg, l || null);
  }
  function rendrePanneau(){ PN.afficher($("proprietes"), ctxPanneau); }
  function majBarre(){
    $("nomProjet").textContent = (S.projet.cartouche && S.projet.cartouche.titreShow) || TX.sansTitre;
    if(S.mode === "cablage") $("btnZoomVal").textContent = Math.round(S.vue.z * 100) + " %";
    for(const o of ["selection", "zone", "texte"]) $("outil" + o[0].toUpperCase() + o.slice(1)).setAttribute("aria-pressed", String(S.outil === o));
    const f = $("feuille");
    f.classList.toggle("outil-zone", S.outil === "zone"); f.classList.toggle("outil-texte", S.outil === "texte");
  }

  // Nouveau projet (geste terminé) : rattachement aux zones, instantané, rendu.
  function appliquer(p, opts){
    opts = opts || {};
    // modification refusée par le moteur ({code}) : message, projet et panneau inchangés (panneau rendu à nouveau)
    if(!p || p.code){ statut(RBW.TXT.codes[p && p.code] || RBW.TXT.codes["valeur-invalide"], "err"); rendrePanneau(); return false; }
    S.projet = P.rattacher(p);
    S.hist.faire(S.projet);
    S.selection = (opts.selection || S.selection).filter(id => existe(S.projet, id));
    redessiner();
    if(opts.panneau || opts.selection) rendrePanneau();
    majBarre();
    modifie();
  }
  // Remplace tout le projet (nouveau, démonstration, ouverture, import, reprise) : historique remis à zéro.
  // opts : {nom: fichier d'origine, modifie: modifications non enregistrées dans un fichier, copie: programmer la copie automatique}.
  function charger(p, opts){
    opts = opts || {};
    S.projet = P.rattacher(p);
    S.hist = P.historique(); S.hist.faire(S.projet);
    S.selection = []; S.presse = null;
    S.nomFichier = opts.nom || null; S.modifie = !!opts.modifie;
    EB.rafraichir({ nouveau: true });
    redessiner(true); rendrePanneau(); majBarre();
    // copie : seulement pour un projet modifié (import) ; sinon une copie en attente de l'ancien projet est abandonnée
    if(opts.copie) programmerCopie(); else{ clearTimeout(minuterieCopie); minuterieCopie = 0; }
  }
  function modifie(){ S.version++; S.modifie = true; programmerCopie(); }

  function selectionner(ids){
    S.selection = Array.from(new Set(ids)).filter(id => existe(S.projet, id));
    R.selection(svg, S.selection);
    majPoignees();
    rendrePanneau();
  }

  const ctxPanneau = {
    projet: () => S.projet, get base(){ return S.base; }, selection: () => S.selection.slice(),
    appliquer: (p, o) => appliquer(p, o), statut, supprimerSelection: () => supprimerSelection()
  };

  // ---- onglets Câblage / Rack : un seul projet, un seul historique ---------------------------------
  const MODES = { cablage: "Cablage", rack: "Rack", rapport: "Rapport" };
  const rendreRapport = () => RBW.rapport.afficher($("rpCotes"), $("rpFeuille"), { projet: ctxPanneau.projet, get base(){ return S.base; }, appliquer: ctxPanneau.appliquer, statut, aller: (c) => {
    if(c.type === "appareil") voirAppareil(c.id);
    else if(c.type === "liaison"){ mode("cablage"); allerA(c.id); }
    else{ mode("rack"); EB.selectionner(c.id); EB.toutAfficher(); }
  } });
  function mode(m){
    if(!MODES[m] || m === S.mode) return;
    abandonnerGeste(); EB.abandonner();
    S.mode = m;
    for(const k of Object.keys(MODES)){
      $("espace" + MODES[k]).hidden = m !== k;
      $("mode" + MODES[k]).setAttribute("aria-selected", String(m === k));
      document.body.classList.toggle("mode-" + k, m === k);
    }
    if(m === "rack"){ EB.rafraichir(); return; }
    if(m === "rapport"){ rendreRapport(); $("rpFeuille").scrollTop = 0; $("rpFeuille").focus(); return; }
    if(S.aRedessiner){ const complet = S.aRedessiner === "complet"; S.aRedessiner = ""; redessiner(complet); rendrePanneau(); }
    rendreFiches(true); majBarre();
    if(S.aCadrer) toutAfficher();
  }

  // ---- vue : défilement et zoom ------------------------------------------------------------------
  function appliquerVue(){ R.vue(svg, S.vue); majBarre(); }
  function zoomer(z, sx, sy){
    const r = svg.getBoundingClientRect();
    if(sx === undefined){ sx = r.width / 2; sy = r.height / 2; }
    const nz = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)), v = S.vue;
    v.x = sx - (sx - v.x) * nz / v.z; v.y = sy - (sy - v.y) * nz / v.z; v.z = nz;
    appliquerVue();
  }
  function toutAfficher(){
    const b = RBW.geo.boiteEnglobante(S.projet), r = svg.getBoundingClientRect(), marge = 40;
    S.aCadrer = !r.width || !r.height;
    if(S.aCadrer) return;
    if(!b.l && !b.h && !S.projet.appareils.length && !S.projet.zones.length && !S.projet.textes.length){ S.vue = { x: 40, y: 40, z: 1 }; appliquerVue(); return; }
    const z = Math.min(1, Math.max(ZOOM_MIN, Math.min((r.width - 2 * marge) / Math.max(b.l, 1), (r.height - 2 * marge) / Math.max(b.h, 1))));
    S.vue = { z, x: (r.width - b.l * z) / 2 - b.x * z, y: (r.height - b.h * z) / 2 - b.y * z };
    appliquerVue();
  }
  function centreVue(){
    const r = svg.getBoundingClientRect();
    return { x: (r.width / 2 - S.vue.x) / S.vue.z, y: (r.height / 2 - S.vue.y) / S.vue.z };
  }

  // ---- actions d'édition ---------------------------------------------------------------------------
  function poser(ficheId, x, y){
    const r = P.poserAppareil(S.projet, S.base, ficheId, { x: aimanter(x), y: aimanter(y) });
    if(r.code){ statut(RBW.TXT.codes[r.code] || r.code, "err"); return null; }
    appliquer(r.projet, { selection: [r.id] });
    const a = S.projet.appareils.find(x => x.id === r.id);
    statut(TX.msg.pose(a ? a.nom : ficheId), "ok");
    return r.id;
  }
  function appareilLibre(){
    const c = centreVue(), n = S.projet.appareils.length + 1;
    const r = P.appareilLibre(S.projet, { nom: TX.appareilLibreNom + " " + n, x: aimanter(c.x - RBW.geo.LARGEUR_BLOC / 2), y: aimanter(c.y - 40) });
    appliquer(r.projet, { selection: [r.id] });
    const champ = $("p-nom"); if(champ){ champ.focus(); champ.select(); }
    return r.id;
  }
  const objetsSel = () => S.selection.filter(id => !S.projet.liaisons.some(l => l.id === id));
  function supprimerSelection(){
    if(!S.selection.length) return;
    const n = S.selection.length;
    appliquer(P.supprimer(S.projet, S.selection), { selection: [] });
    statut(TX.msg.supprime(n), "ok");
  }
  function deplacerSelection(dx, dy){
    const ids = objetsSel();
    if(!ids.length) return;
    appliquer(P.deplacer(S.projet, ids, dx, dy));
  }
  function copier(){
    const ids = P.mobiles(S.projet, objetsSel());
    if(!ids.length) return false;
    S.presse = P.copier(S.projet, ids); S.collages = 0;
    statut(TX.msg.copie(ids.length));
    return true;
  }
  function coller(){
    if(!S.presse){ statut(TX.msg.presseVide); return; }
    S.collages++;
    const r = P.coller(S.projet, S.presse, DECALAGE_COLLER * S.collages, DECALAGE_COLLER * S.collages);
    appliquer(r.projet, { selection: r.ids });
    statut(TX.msg.colle(r.ids.length), "ok");
  }
  function dupliquer(){
    const ids = P.mobiles(S.projet, objetsSel());
    if(!ids.length) return;
    const r = P.coller(S.projet, P.copier(S.projet, ids), DECALAGE_COLLER, DECALAGE_COLLER);
    appliquer(r.projet, { selection: r.ids });
    statut(TX.msg.colle(r.ids.length), "ok");
  }
  // Ctrl+Z / Ctrl+Y pendant un geste (glisser, tirer une liaison, redimensionner…) : le geste est abandonné, son
  // dépôt ne s'appliquera jamais au projet annulé (ids et positions d'avant).
  function abandonnerGeste(){
    if(!S.geste) return false;
    if(image){ cancelAnimationFrame(image); image = 0; }
    S.geste = null;
    $("feuille").classList.remove("glisse");
    R.apercuLiaison(svg, null); R.rectangle(svg, null);
    return true;
  }
  function annuler(){
    const geste = abandonnerGeste();
    const p = S.hist.annuler();
    if(!p){ if(geste) redessiner(); statut(TX.msg.rien); return; }
    S.projet = p; S.selection = S.selection.filter(id => existe(p, id));
    redessiner(); rendrePanneau(); majBarre(); modifie();
  }
  function retablir(){
    const geste = abandonnerGeste();
    const p = S.hist.retablir();
    if(!p){ if(geste) redessiner(); statut(TX.msg.rienRetablir); return; }
    S.projet = p; S.selection = S.selection.filter(id => existe(p, id));
    redessiner(); rendrePanneau(); majBarre(); modifie();
  }
  // Un projet créé avec ses seules informations (titre, client…) compte aussi : il ne doit pas être perdu.
  const CHAMPS_INFOS = ["titreShow", "client", "lieu", "auteur", "titreDessin", "revision"];
  const nonVide = (p) => !!p && ((p.appareils.length || p.zones.length || p.textes.length || p.liaisons.length || (p.baies || []).length) > 0
    || CHAMPS_INFOS.some(k => !!(p.cartouche && typeof p.cartouche[k] === "string" && p.cartouche[k].trim())));
  async function nouveau(){
    if(nonVide(S.projet)){
      if(!(await PN.confirmer(TX.nouveauTitre, TX.nouveauCorps, TX.continuer, true))) return;
    }
    S.vue = { x: 40, y: 40, z: 1 };
    charger(P.nouveau());
    statut("");
  }
  // Nouveau projet depuis l'accueil de RBTools (la question « remplacer ? » y a déjà été posée). infos : champs du cartouche.
  function creer(infos){
    const p = JSON.parse(JSON.stringify(P.nouveau()));
    for(const k of Object.keys(p.cartouche)) if(infos && typeof infos[k] === "string") p.cartouche[k] = infos[k].trim();
    S.vue = { x: 40, y: 40, z: 1 };
    mode("cablage");
    charger(p, { modifie: true });
    onglet("biblio");
    copieMaintenant();
    statut(TX.msg.cree, "ok");
  }
  // Projet en cours, pour l'accueil de RBTools.
  function resume(){
    const p = S.projet, c = p.cartouche || {}, t = (k) => typeof c[k] === "string" ? c[k] : "";
    return { existe: !!nonVide(p), modifie: S.modifie, nomFichier: S.nomFichier, titre: t("titreShow"), client: t("client"), lieu: t("lieu"), date: t("date"), auteur: t("auteur"),
      appareils: p.appareils.length, liaisons: p.liaisons.length, zones: p.zones.length, baies: (p.baies || []).length };
  }
  // Fenêtre ouverte dans l'éditeur ou ouverture en cours : RBTools attend avant de lancer une action.
  const occupe = () => !!document.querySelector(".voile") || !!S.occupe || S.repriseEnCours;
  // Base d'équipements modifiée dans RBTools : bibliothèque et contrôles refaits (les appareils posés sont des copies).
  function rechargerBase(){
    S.base = chargerBase();
    rendreFiltres(); filtrerBiblio(); redessiner(true); rendrePanneau();
  }

  // ---- liaisons : création, points de passage, bulle de refus ---------------------------------------
  function bulle(texte, clientX, clientY){
    const f = $("feuille"), r = f.getBoundingClientRect();
    for(const b of f.querySelectorAll(".bulle")) b.remove();
    const b = h("div", { class: "bulle", role: "alert" }, texte);
    b.style.left = Math.max(4, Math.min(r.width - 330, clientX - r.left + 12)) + "px";
    b.style.top = Math.max(4, clientY - r.top + 12) + "px";
    f.append(b);
    setTimeout(() => b.remove(), DUREE_BULLE);
  }
  const extremite = (q) => { const e = { appareil: q.appareil, port: q.port }; if(q.face) e.face = q.face; return e; };
  // Relie deux ports (dans le sens source -> destination) ; refus : bulle près du pointeur. Renvoie l'id de la liaison ou null.
  function relierPorts(de, vers, clientX, clientY){
    const [a, b] = LI.orienter(S.projet, extremite(de), extremite(vers));
    const r = P.relier(S.projet, S.base, a, b);
    if(r.code){
      const m = RBW.TXT.codes[r.code] || r.code;
      if(clientX !== undefined) bulle(m, clientX, clientY);
      statut(m, "err");
      return null;
    }
    appliquer(r.projet, { selection: [r.id] });
    const l = S.projet.liaisons.find(x => x.id === r.id), c = R.controles(svg).get(r.id);
    if(c && c.etat !== "ok") statut(TX.msg.relieEtat(l.cable, RBW.controle.message(c, RBW.controle.contexte(S.base, S.projet, l))), c.etat === "incompatible" ? "err" : "");
    else statut(TX.msg.relie(l.cable), "ok");
    return r.id;
  }
  function modifierPoints(id, points, opts){
    appliquer(P.modifierLiaison(S.projet, id, { points: points.map(q => ({ x: q.x, y: q.y })) }), Object.assign({ panneau: true }, opts || {}));
  }
  function ajouterPoint(id, m){
    const l = S.projet.liaisons.find(x => x.id === id), route = R.route(svg, id);
    if(!l || !route) return;
    modifierPoints(id, LI.insererPoint(route, l.points, { x: aimanter(m.x), y: aimanter(m.y) }), { selection: [id] });
    statut(TX.msg.pointAjoute, "ok");
  }
  function retirerPoint(id, i){
    const l = S.projet.liaisons.find(x => x.id === id);
    if(!l || !l.points || !l.points[i]) return;
    modifierPoints(id, l.points.filter((_, k) => k !== i), { selection: [id] });
    statut(TX.msg.pointRetire, "ok");
  }

  // ---- À revoir ------------------------------------------------------------------------------------
  // Compteur (barre du haut, onglet) d'après les contrôles du dernier rendu ; la liste n'est reconstruite que si elle est affichée.
  function majRevoir(){
    let n = 0, incompatible = false;
    for(const r of R.controles(svg).values()) if(r.etat !== "ok"){ n++; if(r.etat === "incompatible") incompatible = true; }
    const b = $("btnRevoir");
    b.textContent = TX.revoir.compteur(n);
    b.classList.toggle("a-revoir", n > 0 && !incompatible); b.classList.toggle("incompatible", incompatible);
    $("ongletRevoir").textContent = TX.onglets.revoir + " (" + n + ")";
    if(S.onglet === "revoir") rendreRevoir();
  }
  function rendreRevoir(){
    const p = S.projet, liste = RBW.controle.aRevoir(S.base, p), z = $("revoirListe");
    const nom = (e) => {
      const a = p.appareils.find(x => x.id === e.appareil), q = a && a.ports.find(x => x.id === e.port);
      return (a ? a.nom || a.id : "?") + " / " + (q ? q.nom || q.id : "?");
    };
    $("revoirResume").textContent = liste.length ? TX.revoir.resume(liste.length, p.liaisons.length) : TX.revoir.vide;
    const haut = z.scrollTop;
    z.textContent = "";
    for(const x of liste){
      const l = x.liaison;
      z.append(h("div", { class: "revoir-item", tabindex: "0", role: "button", "data-liaison": l.id,
        onclick: () => allerA(l.id), onkeydown: (e) => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); allerA(l.id); } } },
        h("div", { class: "l1" }, h("span", { class: "pastille e-" + x.etat }, TX.revoir.etats[x.etat] || x.etat), h("span", { class: "num" }, l.cable || TX.revoir.sansNumero)),
        h("div", { class: "l2" }, nom(l.de) + " → " + nom(l.vers)),
        h("div", { class: "l3" }, RBW.controle.message(x, RBW.controle.contexte(S.base, p, l)))));
    }
    z.scrollTop = haut;
  }
  function onglet(nom){
    S.onglet = nom;
    $("vueBiblio").hidden = nom !== "biblio"; $("vueRevoir").hidden = nom !== "revoir";
    $("ongletBiblio").setAttribute("aria-selected", String(nom === "biblio")); $("ongletRevoir").setAttribute("aria-selected", String(nom === "revoir"));
    if(nom === "revoir") rendreRevoir(); else rendreFiches(true);
  }
  // Montre un appareil dans le câblage (depuis l'onglet Rack).
  function voirAppareil(id){
    mode("cablage");
    const a = S.projet.appareils.find(x => x.id === id), r = svg.getBoundingClientRect();
    if(!a) return;
    selectionner([id]);
    const b = RBW.geo.bloc(a, S.projet.liaisons), z = Math.max(S.vue.z, 0.6);
    S.vue = { z, x: r.width / 2 - (b.x + b.l / 2) * z, y: Math.max(40, r.height / 2 - b.h / 2 * z) - b.y * z };
    appliquerVue();
  }
  // Sélectionne une liaison et la centre à l'écran (zoom ajusté si elle ne tient pas).
  function allerA(id){
    selectionner([id]);
    const pts = R.route(svg, id);
    if(!pts || !pts.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for(const q of pts){ x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    const r = svg.getBoundingClientRect(), marge = 80;
    const ajuste = Math.min((r.width - marge) / Math.max(x1 - x0, 1), (r.height - marge) / Math.max(y1 - y0, 1));
    const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.min(Math.max(S.vue.z, 0.6), ajuste)));
    S.vue = { z, x: r.width / 2 - (x0 + x1) / 2 * z, y: r.height / 2 - (y0 + y1) / 2 * z };
    appliquerVue();
  }

  // ---- fichiers ------------------------------------------------------------------------------------
  function refus(message){
    statut(message, "err");
    PN.modale(TX.fichiers.refusTitre, h("p", { id: "refusMessage" }, message), [{ texte: TX.fermer, valeur: true, primaire: true }]);
  }
  async function confirmerRemplacement(dejaConfirme){
    if(dejaConfirme || !S.modifie || !nonVide(S.projet)) return true;
    return PN.confirmer(TX.fichiers.remplacerTitre, TX.fichiers.remplacerCorps, TX.fichiers.remplacer, true);
  }
  async function enregistrer(){
    const nom = F.nomFichier(S.projet), texte = P.serialiser(S.projet), version = S.version;
    let r;
    try{ r = await F.enregistrer(nom, texte); }catch(e){ statut(TX.fichiers.erreur((e && e.message) || String(e)), "err"); return null; }
    if(!r) return null;
    // Téléchargement : rien ne dit que le fichier a bien été gardé (téléchargement annulé, bloqué) : les modifications
    // restent signalées non enregistrées (alerte à la fermeture, copie automatique modifiée) pour ne jamais perdre de travail.
    if(S.version === version && !r.telecharge) S.modifie = false;   // une modification faite pendant l'enregistrement reste à enregistrer
    S.nomFichier = r.nom || nom;
    copieMaintenant();
    statut(r.telecharge ? TX.fichiers.telecharge(S.nomFichier) + TX.fichiers.telechargeProjet : TX.fichiers.enregistre(S.nomFichier), r.telecharge ? "" : "ok");
    return r;
  }
  async function ouvrirFichier(){
    let f;
    try{ f = await F.ouvrir(); }catch(e){ refus(TX.fichiers.lecture); return false; }
    if(!f) return false;
    return ouvrirTexte(f.nom, f.texte);
  }
  // Ouvre un texte : projet RBWire, ou projet externe (importé). Refus : message, projet en cours intact.
  // Une seule ouverture à la fois, jamais pendant la question « Reprendre ? ».
  // dejaConfirme : RBTools a déjà demandé s'il faut remplacer le projet en cours.
  async function ouvrirTexte(nom, texte, dejaConfirme){
    if(S.occupe || S.repriseEnCours){ statut(TX.fichiers.occupe, "err"); return false; }
    S.occupe++;
    try{ return await ouvrirTexteSeul(nom, texte, dejaConfirme); }finally{ S.occupe--; }
  }
  async function ouvrirTexteSeul(nom, texte, dejaConfirme){
    let obj;
    try{ obj = CB.lireJson(texte); }catch(e){ refus(RBW.TXT.codes["json-invalide"]); return false; }
    if(RBW.importExterne.estExterne(obj)) return importer(nom, obj, dejaConfirme);
    const r = P.ouvrir(texte);
    if(r.code){ refus(RBW.TXT.codes[r.code] || r.code); return false; }
    if(!(await confirmerRemplacement(dejaConfirme))) return false;
    charger(r.projet, { nom, modifie: false });
    // le fichier fait foi : la copie d'un projet précédent ne doit plus être proposée (copie modifie:false), sauf copie
    // gardée à la demande de l'utilisateur (« Nouveau projet » à la reprise : gardée jusqu'à la prochaine modification).
    if(!S.copieGardee) copieMaintenant();
    toutAfficher();
    if(r.corrections) statut(TX.fichiers.ouvert(nom) + " " + TX.fichiers.corrige(r.corrections), "err");
    else statut(TX.fichiers.ouvert(nom), "ok");
    return true;
  }
  // Devis (RBW.devis) : équipements ajoutés au projet ouvert en une seule étape (un Ctrl+Z les retire tous).
  async function importerDevis(fichier){
    if(document.querySelector(".voile") || S.occupe || S.repriseEnCours){ statut(TX.fichiers.occupe, "err"); return null; }
    S.occupe++;
    try{
      return await RBW.devis.ouvrir({ projet: () => S.projet, base: () => S.base, rechargerBase, refus, poser: (r) => {
        mode("cablage");
        appliquer(r.projet, { selection: r.ids });
        toutAfficher();
        statut(TX.devis.fait(r.ids.length), "ok");
      } }, fichier);
    }finally{ S.occupe--; }
  }
  // Équipement absent de la base : recherche, lecture de sa fiche technique et ajout à la base (RBW.recherche).
  async function trouverEquipement(){
    if(occupe()){ statut(TX.fichiers.occupe, "err"); return null; }
    const id = await RBW.recherche.ouvrir({ base: () => S.base, rechargerBase }, { modele: S.biblio.liste.length ? "" : S.biblio.recherche });
    const a = id && S.base.appareils.find(x => x.id === id);
    if(a) statut(TX.ficheWeb.ajoute(a.marque + " " + a.modele), "ok");
    return id;
  }
  async function importer(nom, obj, dejaConfirme){
    const r = RBW.importExterne.importer(obj, S.base);
    if(!r || r.code){ refus(RBW.TXT.codes[r && r.code] || TX.fichiers.lecture); return false; }
    if(!(await confirmerRemplacement(dejaConfirme))) return false;
    charger(r.projet, { nom: null, modifie: true, copie: true });
    toutAfficher();
    statut(TX.fichiers.importe(nom), "ok");
    PN.rapportImport(r.rapport, S.projet);
    return true;
  }

  // ---- impression et exports (RBW.impression) -------------------------------------------------------
  function imprimer(){
    if(document.querySelector(".voile") || S.occupe || S.repriseEnCours){ statut(TX.fichiers.occupe, "err"); return Promise.resolve(null); }
    if(enRapport()){ RBW.rapport.imprimer(ctxPanneau); return Promise.resolve("imprimer"); }
    return enRack() ? RBW.impressionBaies.fenetre(ctxPanneau) : RBW.impression.fenetre(ctxPanneau);
  }

  // ---- copie automatique ---------------------------------------------------------------------------
  let minuterieCopie = 0;
  function programmerCopie(){ clearTimeout(minuterieCopie); minuterieCopie = setTimeout(copieMaintenant, DELAI_COPIE); }
  // Pendant la question « Reprendre le projet en cours ? », la copie n'est jamais réécrite.
  function copieMaintenant(){
    clearTimeout(minuterieCopie); minuterieCopie = 0;
    if(S.repriseEnCours) return "attente";
    S.copieGardee = false;
    const r = F.autosauver(S.stockage, S.projet, { nom: S.nomFichier, modifie: S.modifie });
    S.copie = r;
    const b = $("bandeauCopie");
    if(r === "ok"){ b.hidden = true; return r; }
    b.textContent = "";
    b.append(h("span", null, TX.copie.bandeau), h("span", { class: "raison" }, " (" + (TX.copie.raisons[r] || r) + ")"));
    b.hidden = false;
    return r;
  }
  // Au démarrage : un projet laissé en cours dans le navigateur est proposé (jamais repris ni écrasé en silence).
  async function proposerReprise(){
    if(S.repriseEnCours) return false;
    S.repriseEnCours = true;
    let r;
    try{ r = await proposerRepriseSeule(); }finally{ S.repriseEnCours = false; }
    if(S.modifie) programmerCopie();   // le choix est fait : la copie peut suivre le projet affiché
    return r;
  }
  // Dans RBTools : repris sans question, l'accueil le montre dans « Projet en cours » (Reprendre ou nouveau projet).
  function reprendreHeberge(){
    const info = F.infosReprise(S.stockage);
    if(!info || !nonVide(info.projet)) return;
    charger(info.projet, { nom: info.nom, modifie: info.modifie });
    toutAfficher();
  }
  async function proposerRepriseSeule(){
    const info = F.infosReprise(S.stockage);
    // copie identique au fichier enregistré (modifie:false) : le fichier fait foi, rien à proposer
    if(!info || !info.modifie || !nonVide(info.projet)) return false;
    const U = TX.reprise, d = info.date ? new Date(info.date) : null;
    const titre = (info.projet.cartouche && info.projet.cartouche.titreShow) || info.nom || TX.sansTitre;
    const corps = h("div", { id: "repriseCorps" }, h("p", null, U.corps(titre, d && !isNaN(d) ? d.toLocaleString(RBW.LOC) : "")),
      info.modifie ? h("p", null, U.nonEnregistre) : null, h("p", { class: "aide" }, U.nouveauAide));
    const choix = await PN.modale(U.titre, corps, [{ texte: U.nouveau, valeur: "nouveau" }, { texte: U.reprendre, valeur: "reprendre", primaire: true }]);
    if(choix !== "reprendre"){ S.copieGardee = true; return false; }
    charger(info.projet, { nom: info.nom, modifie: info.modifie });
    toutAfficher();
    statut(U.repris, "ok");
    return true;
  }

  // ---- édition d'un texte en place (texte libre, titre de zone) ------------------------------------
  // nouveau (outil Texte) : {x, y} d'un texte pas encore créé ; il n'est ajouté au projet qu'à la validation d'un texte
  // non vide (un seul pas d'historique) ; Échap ou texte vide : rien n'est créé.
  function editerEnPlace(id, nouveau){
    const p = S.projet, t = nouveau ? { texte: TX.nouveauTexte, x: nouveau.x, y: nouveau.y } : p.textes.find(x => x.id === id), z = nouveau ? null : p.zones.find(x => x.id === id);
    if(!t && !z) return;
    const f = $("feuille");
    const ancien = f.querySelector(".edition-texte"); if(ancien) ancien.remove();
    const champ = t ? h("textarea", { class: "edition-texte" }) : h("input", { type: "text", class: "edition-texte" });
    champ.value = t ? t.texte || "" : z.nom || "";
    const x = (t ? t.x : z.x) * S.vue.z + S.vue.x, y = (t ? t.y : z.y) * S.vue.z + S.vue.y;
    champ.style.left = Math.max(0, x - 4) + "px"; champ.style.top = Math.max(0, y - 4) + "px";
    if(z) champ.style.width = Math.max(160, Math.min(z.l * S.vue.z, 400)) + "px";
    let fini = false;
    const fin = (garder) => {
      if(fini) return; fini = true;
      const v = champ.value; champ.remove(); svg.focus();
      if(!garder) return;
      if(nouveau){
        if(!v.trim()) return;
        const r = P.ajouterTexte(S.projet, { texte: v, x: nouveau.x, y: nouveau.y });
        appliquer(r.projet, { selection: [r.id] });
        return;
      }
      if(t){
        if(!v.trim()) appliquer(P.supprimer(S.projet, [id]), { selection: [] });
        else if(v !== t.texte) appliquer(P.modifierTexte(S.projet, id, { texte: v }), { panneau: true });
      }else if(v !== z.nom) appliquer(P.modifierZone(S.projet, id, { nom: v }), { panneau: true });
    };
    champ.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if(e.key === "Escape"){ e.preventDefault(); fin(false); }
      else if(e.key === "Enter" && !e.shiftKey){ e.preventDefault(); fin(true); }
    });
    champ.addEventListener("blur", () => fin(true));
    f.append(champ);
    champ.focus(); champ.select();
  }

  // ---- gestes à la souris sur la feuille ---------------------------------------------------------
  function cible(e){
    const g = e.target.closest && e.target.closest("[data-id]");
    if(!g || !svg.contains(g)) return null;
    return { id: g.getAttribute("data-id"), type: g.getAttribute("data-type"), role: e.target.getAttribute("data-role") || "" };
  }
  function positionDe(id){
    const p = S.projet;
    const o = p.appareils.find(x => x.id === id) || p.zones.find(x => x.id === id) || p.textes.find(x => x.id === id);
    return o ? { x: o.x, y: o.y } : { x: 0, y: 0 };
  }

  function surPointerDown(e){
    if(e.button !== 0 && e.button !== 1) return;
    // cible lue avant de quitter un champ : la validation du champ (change / blur) peut redessiner la feuille.
    const m = R.versMonde(svg, e.clientX, e.clientY), c = cible(e);
    const ed = $("feuille").querySelector(".edition-texte"); if(ed) ed.blur();
    svg.focus({ preventScroll: true });
    const commencer = (g) => { S.geste = Object.assign({ x0: e.clientX, y0: e.clientY, m0: m, bouge: false }, g); try{ svg.setPointerCapture(e.pointerId); }catch(x){ /* pointeur déjà relâché */ } e.preventDefault(); };
    if(e.button === 1 || S.espace){ commencer({ type: "defiler", vue0: Object.assign({}, S.vue) }); $("feuille").classList.add("glisse"); return; }
    if(S.outil === "zone"){ commencer({ type: "zone" }); return; }
    if(S.outil === "texte"){
      S.outil = "selection"; majBarre();
      editerEnPlace(null, { x: aimanter(m.x), y: aimanter(m.y) });   // créé à la validation seulement
      e.preventDefault();
      return;
    }
    if(c && c.role === "point" && c.type === "liaison"){
      const l = S.projet.liaisons.find(x => x.id === c.id), i = Number(e.target.getAttribute("data-index"));
      if(l && l.points && l.points[i]) commencer({ type: "point", liaison: l, index: i, points: l.points.map(q => ({ x: q.x, y: q.y })) });
      return;
    }
    // près d'un point de port : tirer une liaison (Maj : sélection, comme ailleurs)
    const port = !e.shiftKey && R.portProche(svg, m, RAYON_PORT / S.vue.z);
    if(port){ commencer({ type: "relier", de: port }); return; }
    if(c && c.role === "poignee" && c.type === "zone"){
      const z = S.projet.zones.find(x => x.id === c.id);
      if(z){ selectionner([z.id]); commencer({ type: "taille", zone: z }); }
      return;
    }
    if(c){
      if(e.shiftKey){
        const deja = S.selection.includes(c.id);
        selectionner(deja ? S.selection.filter(x => x !== c.id) : S.selection.concat(c.id));
        e.preventDefault();
        return;
      }
      if(!S.selection.includes(c.id)) selectionner([c.id]);
      if(c.type === "liaison") return;
      const ids = objetsSel();
      commencer({ type: "deplacer", ids, mobiles: new Set(P.mobiles(S.projet, ids)), ref: positionDe(c.id), dx: 0, dy: 0 });
      return;
    }
    if(e.shiftKey){ commencer({ type: "rectangle" }); return; }
    commencer({ type: "defiler", vue0: Object.assign({}, S.vue), vider: true });
    $("feuille").classList.add("glisse");
  }

  let image = 0;
  function surPointerMove(e){
    const g = S.geste;
    if(!g) return;
    if(!g.bouge && Math.abs(e.clientX - g.x0) + Math.abs(e.clientY - g.y0) < 3) return;
    g.bouge = true;
    g.dernier = { clientX: e.clientX, clientY: e.clientY };
    if(g.type === "defiler"){
      S.vue.x = g.vue0.x + e.clientX - g.x0; S.vue.y = g.vue0.y + e.clientY - g.y0;
      appliquerVue();
      return;
    }
    if(!image) image = requestAnimationFrame(etapeGeste);
  }
  function etapeGeste(){
    image = 0;
    const g = S.geste;
    if(!g || !g.dernier) return;
    const m = R.versMonde(svg, g.dernier.clientX, g.dernier.clientY);
    if(g.type === "deplacer"){
      const dx = aimanter(g.ref.x + m.x - g.m0.x) - g.ref.x, dy = aimanter(g.ref.y + m.y - g.m0.y) - g.ref.y;
      if(dx === g.dx && dy === g.dy) return;
      g.dx = dx; g.dy = dy;
      R.glisser(svg, g.mobiles, dx, dy);
    }else if(g.type === "taille"){
      const z = g.zone;
      g.l = Math.max(4 * GRILLE, aimanter(z.l + m.x - g.m0.x)); g.h = Math.max(3 * GRILLE, aimanter(z.h + m.y - g.m0.y));
      R.apercuZone(svg, Object.assign({}, z, { l: g.l, h: g.h }));
    }else if(g.type === "rectangle"){
      g.r = { x0: g.m0.x, y0: g.m0.y, x1: m.x, y1: m.y };
      R.rectangle(svg, g.r);
    }else if(g.type === "zone"){
      g.r = { x0: aimanter(g.m0.x), y0: aimanter(g.m0.y), x1: aimanter(m.x), y1: aimanter(m.y) };
      R.rectangle(svg, g.r, "apercu-zone");
    }else if(g.type === "relier"){
      const cible = R.portProche(svg, m, RAYON_CIBLE / S.vue.z);
      const meme = cible && cible.appareil === g.de.appareil && cible.port === g.de.port && cible.face === g.de.face;
      R.apercuLiaison(svg, g.de, cible && !meme ? cible : m, !!cible && !meme);
    }else if(g.type === "point"){
      const q = { x: aimanter(m.x), y: aimanter(m.y) }, v = g.points[g.index];
      if(q.x === v.x && q.y === v.y) return;
      g.points[g.index] = q; g.change = true;
      R.apercuPoints(svg, g.liaison, g.points);
    }
  }
  function surPointerUp(e){
    const g = S.geste;
    if(!g) return;
    if(image){ cancelAnimationFrame(image); image = 0; etapeGeste(); }
    S.geste = null;
    try{ svg.releasePointerCapture(e.pointerId); }catch(x){ /* déjà relâché */ }
    $("feuille").classList.remove("glisse");
    if(g.type === "defiler"){ if(!g.bouge && g.vider) selectionner([]); return; }
    if(g.type === "relier"){
      R.apercuLiaison(svg, null);
      if(!g.bouge){ selectionner([g.de.appareil]); return; }   // simple clic sur un port : l'appareil
      const cible = R.portProche(svg, R.versMonde(svg, e.clientX, e.clientY), RAYON_CIBLE / S.vue.z);
      if(cible) relierPorts(g.de, cible, e.clientX, e.clientY);
      return;
    }
    if(g.type === "point"){
      if(g.change) modifierPoints(g.liaison.id, g.points);   // sans changement, les poignées restent (double-clic)
      return;
    }
    if(g.type === "deplacer"){
      if(g.dx || g.dy) appliquer(P.deplacer(S.projet, g.ids, g.dx, g.dy));
      else if(g.bouge) redessiner();   // revenu au point de départ : effacer les tracés provisoires de l'aperçu
      return;
    }
    if(g.type === "taille"){
      if(g.bouge && g.l) appliquer(P.modifierZone(S.projet, g.zone.id, { l: g.l, h: g.h }), { panneau: true });
      else R.apercuZone(svg, g.zone);
      return;
    }
    R.rectangle(svg, null);
    if(g.type === "rectangle" && g.r){
      const x0 = Math.min(g.r.x0, g.r.x1), x1 = Math.max(g.r.x0, g.r.x1), y0 = Math.min(g.r.y0, g.r.y1), y1 = Math.max(g.r.y0, g.r.y1);
      const ids = R.boites(svg).filter(b => b.x >= x0 && b.y >= y0 && b.x + b.l <= x1 && b.y + b.h <= y1).map(b => b.id);
      selectionner(S.selection.concat(ids));
    }else if(g.type === "zone" && g.r){
      const x = Math.min(g.r.x0, g.r.x1), y = Math.min(g.r.y0, g.r.y1), l = Math.abs(g.r.x1 - g.r.x0), hh = Math.abs(g.r.y1 - g.r.y0);
      S.outil = "selection";
      if(l >= 4 * GRILLE && hh >= 3 * GRILLE){
        const r = P.ajouterZone(S.projet, { nom: TX.nouvelleZone + " " + (S.projet.zones.length + 1), x, y, l, h: hh });
        appliquer(r.projet, { selection: [r.id] });
      }else majBarre();
    }
  }
  function surDoubleClic(e){
    const c = cible(e);
    if(!c) return;
    if(c.type === "liaison"){
      if(c.role === "point") retirerPoint(c.id, Number(e.target.getAttribute("data-index")));
      else ajouterPoint(c.id, R.versMonde(svg, e.clientX, e.clientY));
      return;
    }
    if(c.type === "texte" || (c.type === "zone" && c.role === "bandeau")) editerEnPlace(c.id);
    else if(c.type === "appareil"){ const n = $("p-nom"); if(n){ n.focus(); n.select(); } }
  }
  function surMolette(e){
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    if(e.ctrlKey || e.metaKey){ zoomer(S.vue.z * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); return; }
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? r.height : 1;
    if(e.shiftKey && !e.deltaX){ S.vue.x -= e.deltaY * k; }
    else{ S.vue.x -= e.deltaX * k; S.vue.y -= e.deltaY * k; }
    appliquerVue();
  }

  // ---- clavier -------------------------------------------------------------------------------------
  const saisieActive = (e) => { const t = e.target; return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); };
  function surTouche(e){
    const ctrl = e.ctrlKey || e.metaKey, k = e.key;
    if(document.querySelector(".voile")){
      // fenêtre ouverte : Ctrl+S / Ctrl+O / Ctrl+P n'ouvrent pas non plus « Enregistrer la page » ou l'impression de l'écran
      if(ctrl && !e.altKey && /^[sop]$/i.test(k)) e.preventDefault();
      return;
    }
    // Ctrl+P : la fenêtre « Imprimer / PDF » de RBWire, pas l'impression de l'écran de l'éditeur.
    if(ctrl && !e.altKey && k.toLowerCase() === "p"){
      e.preventDefault();
      if(saisieActive(e) && e.target.blur) e.target.blur();
      imprimer();
      return;
    }
    // Ctrl+S / Ctrl+O, même depuis un champ : le champ est d'abord validé (change).
    if(ctrl && !e.altKey && (k.toLowerCase() === "s" || k.toLowerCase() === "o")){
      e.preventDefault();
      if(saisieActive(e) && e.target.blur) e.target.blur();
      if(k.toLowerCase() === "s") enregistrer(); else ouvrirFichier();
      return;
    }
    if(saisieActive(e)) return;
    if(k === "Escape" && S.geste && (S.geste.type === "relier" || S.geste.type === "point")){
      const g = S.geste; S.geste = null;
      R.apercuLiaison(svg, null);
      if(g.type === "point") redessiner();
      return;
    }
    if(enRack()){
      if(EB.touche(e)) return;
      if(!ctrl || !/^[zy]$/i.test(k)) return;   // seuls annuler et rétablir sont communs à tous les onglets
    }
    if(enRapport() && (!ctrl || !/^[zy]$/i.test(k))) return;
    // Espace et Suppr ne sont pris que si la feuille (ou rien) a le focus : ailleurs (bouton, menu) ils gardent leur rôle.
    const surFeuille = [svg, document, document.body, document.documentElement].includes(e.target);
    if(k === " " && !ctrl){ if(!surFeuille) return; if(!S.espace){ S.espace = true; $("feuille").classList.add("espace"); } e.preventDefault(); return; }
    if(ctrl){
      const l = k.toLowerCase();
      if(l === "z" && !e.shiftKey){ e.preventDefault(); annuler(); }
      else if(l === "y" || (l === "z" && e.shiftKey)){ e.preventDefault(); retablir(); }
      else if(l === "c"){ if(copier()) e.preventDefault(); }
      else if(l === "v"){ e.preventDefault(); coller(); }
      else if(l === "d"){ e.preventDefault(); dupliquer(); }
      else if(l === "a"){ e.preventDefault(); selectionner(S.projet.appareils.concat(S.projet.zones, S.projet.textes).map(o => o.id)); }
      return;
    }
    if(k === "Delete" || k === "Backspace"){ if(surFeuille && S.selection.length){ e.preventDefault(); supprimerSelection(); } return; }
    const pas = e.shiftKey ? 5 * GRILLE : GRILLE;
    const fl = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[k];
    if(fl && objetsSel().length){ e.preventDefault(); deplacerSelection(fl[0], fl[1]); return; }
    if(k === "Escape"){ S.outil = "selection"; majBarre(); selectionner([]); }
  }
  function surToucheRelachee(e){ if(e.key === " "){ S.espace = false; $("feuille").classList.remove("espace"); } }

  // ---- bibliothèque --------------------------------------------------------------------------------
  function domaineDe(a){ const c = (S.base.categories || []).find(x => x.id === a.categorie); return c ? c.domaine : ""; }
  function selectFiltre(valeurs, courant, tous, surChange){
    const s = h("select", { "aria-label": tous, onchange: (e) => surChange(e.target.value) }, h("option", { value: "" }, tous), valeurs.map(([v, n]) => h("option", { value: v }, n)));
    s.value = courant;
    return s;
  }
  function rendreFiltres(){
    const B = S.biblio, f = $("filtres"); f.textContent = "";
    const re = () => { B.defile = 0; filtrerBiblio(); };
    f.append(h("input", { type: "text", id: "recherche", placeholder: TX.recherche, "aria-label": TX.recherche, value: B.recherche, oninput: (e) => { B.recherche = e.target.value; re(); } }));
    const cats = (S.base.categories || []).slice().sort((a, b) => tri(a.nom, b.nom)).map(c => [c.id, c.nom]);
    const marques = [...new Set((S.base.appareils || []).map(a => a.marque).filter(Boolean))].sort(tri).map(m => [m, m]);
    f.append(h("div", { class: "ligne" },
      selectFiltre(CB.DOMAINES.map(d => [d, TX.domaines[d] || d]), B.domaine, TX.tous.domaine, (v) => { B.domaine = v; re(); }),
      selectFiltre(cats, B.categorie, TX.tous.categorie, (v) => { B.categorie = v; re(); })));
    f.append(selectFiltre(marques, B.marque, TX.tous.marque, (v) => { B.marque = v; re(); }));
  }
  function filtrerBiblio(){
    const B = S.biblio, tous = S.base.appareils || [];
    const q = CB.slug(B.recherche).replace(/-/g, "");
    B.liste = tous.filter(a => {
      if(q && !CB.slug((a.marque || "") + " " + (a.modele || "") + " " + a.id).replace(/-/g, "").includes(q)) return false;
      if(B.domaine && domaineDe(a) !== B.domaine) return false;
      if(B.categorie && a.categorie !== B.categorie) return false;
      if(B.marque && a.marque !== B.marque) return false;
      return true;
    }).sort((a, b) => tri((a.marque || "") + " " + (a.modele || ""), (b.marque || "") + " " + (b.modele || "")));
    $("compteur").textContent = TX.compteur(B.liste.length, tous.length);
    const z = $("fiches");
    z.scrollTop = 0;
    rendreFiches(true);
  }
  // Liste virtuelle : seules les lignes visibles existent dans le DOM.
  function rendreFiches(force){
    const B = S.biblio, z = $("fiches");
    const debut = Math.max(0, Math.floor(z.scrollTop / HAUTEUR_FICHE) - 5), fin = Math.min(B.liste.length, Math.ceil((z.scrollTop + z.clientHeight) / HAUTEUR_FICHE) + 5);
    if(!force && B.plage && B.plage[0] === debut && B.plage[1] === fin) return;
    B.plage = [debut, fin];
    z.textContent = "";
    if(!B.liste.length){ z.append(h("div", { class: "vide" }, TX.biblioVide)); return; }
    z.append(h("div", { style: "height:" + B.liste.length * HAUTEUR_FICHE + "px" }));
    const cats = new Map((S.base.categories || []).map(c => [c.id, c.nom]));
    for(let i = debut; i < fin; i++){
      const a = B.liste[i];
      z.append(h("div", { class: "fiche", draggable: "true", "data-fiche": a.id, style: "top:" + i * HAUTEUR_FICHE + "px", title: a.id,
        ondragstart: (e) => { e.dataTransfer.setData("application/x-rbwire-fiche", a.id); e.dataTransfer.setData("text/plain", a.id); e.dataTransfer.effectAllowed = "copy"; },
        ondblclick: () => { const c = centreVue(); poser(a.id, c.x - RBW.geo.LARGEUR_BLOC / 2, c.y - 40); } },
        h("div", { class: "l1" }, h("span", { class: "nom" }, ((a.marque || "") + " " + (a.modele || "")).trim() || a.id),
          a.verifie === false ? h("span", { class: "pastille p-verifier" }, TX.aVerifier) : null),
        h("div", { class: "l2" }, cats.get(a.categorie) || a.categorie || "", " · ", TX.nPorts((a.ports || []).length))));
    }
  }

  // ---- démonstration (développement) : #demo importe le projet externe synthétique des tests ----------
  function demo(){
    const fichier = location.hash === "#charge" ? "tests/fixtures/charge.js" : location.hash === "#demo" ? "tests/fixtures/externe-synthetique.js" : null;
    if(!fichier) return;
    const s = document.createElement("script");
    s.src = fichier;
    s.onload = () => {
      const p = location.hash === "#charge" ? window.RBW_CHARGE(S.base, RBW) : (RBW.importExterne.importer(window.EXTERNE_SYNTHETIQUE, S.base) || {}).projet;
      if(!p) return;
      charger(p); toutAfficher(); statut(TX.msg.demo);
    };
    document.body.append(s);
  }

  // ---- démarrage -------------------------------------------------------------------------------------
  function init(){
    svg = $("dessin");
    S.base = chargerBase();
    document.title = RBW.TXT.deuxPoints(TX.titre) + TX.sousTitre;
    document.documentElement.classList.toggle("heberge", HEBERGE);
    $("titre").append(TX.titre, h("small", null, TX.sousTitre));
    $("titreBiblio").textContent = TX.bibliotheque;
    svg.setAttribute("aria-label", TX.feuille);
    const boutons = { modeCablage: TX.modes.cablage, modeRack: TX.modes.rack, modeRapport: TX.modes.rapport, btnNouveau: TX.nouveau, btnOuvrir: TX.ouvrir, btnEnregistrer: TX.enregistrer, btnImprimer: TX.imprimer,
      btnAnnuler: TX.annuler, btnRetablir: TX.retablir, outilSelection: TX.outils.selection, outilZone: TX.outils.zone, outilTexte: TX.outils.texte,
      btnLibre: "+ " + TX.appareilLibre, btnToutAfficher: TX.toutAfficher, btnInfos: TX.infosBouton, ongletBiblio: TX.onglets.biblio };
    for(const id of Object.keys(boutons)) $(id).textContent = boutons[id];
    $("btnImprimer").title = TX.impression.bouton;
    $("btnImprimer").addEventListener("click", imprimer);
    $("btnOuvrir").title = TX.ouvrir + " (Ctrl+O)"; $("btnEnregistrer").title = TX.enregistrer + " (Ctrl+S)";
    $("btnRevoir").title = TX.revoir.titre; $("btnInfos").title = TX.infosTitre;
    $("btnOuvrir").addEventListener("click", () => ouvrirFichier());
    $("btnEnregistrer").addEventListener("click", enregistrer);
    $("btnInfos").addEventListener("click", () => PN.cartouche(ctxPanneau));
    $("btnRevoir").addEventListener("click", () => onglet("revoir"));
    $("ongletBiblio").addEventListener("click", () => onglet("biblio"));
    $("ongletRevoir").addEventListener("click", () => onglet("revoir"));
    $("btnAnnuler").title = TX.annulerTitre; $("btnRetablir").title = TX.retablirTitre;
    $("btnZoomMoins").title = TX.zoomMoins; $("btnZoomPlus").title = TX.zoomPlus; $("btnZoomVal").title = TX.zoom100;
    for(const o of ["selection", "zone", "texte"]) $("outil" + o[0].toUpperCase() + o.slice(1)).title = TX.outilsAide[o];
    $("btnNouveau").addEventListener("click", nouveau);
    $("btnAnnuler").addEventListener("click", annuler);
    $("btnRetablir").addEventListener("click", retablir);
    $("btnLibre").addEventListener("click", appareilLibre);
    for(const o of ["selection", "zone", "texte"]) $("outil" + o[0].toUpperCase() + o.slice(1)).addEventListener("click", () => { S.outil = o; majBarre(); });
    const zoom = (f) => () => enRack() ? EB.zoomer(f ? EB.zoom() * f : 1) : zoomer(f ? S.vue.z * f : 1);
    $("btnZoomMoins").addEventListener("click", zoom(1 / 1.25));
    $("btnZoomPlus").addEventListener("click", zoom(1.25));
    $("btnZoomVal").addEventListener("click", zoom(0));
    $("btnToutAfficher").addEventListener("click", () => enRack() ? EB.toutAfficher() : toutAfficher());
    for(const [id, m] of [["modeCablage", "cablage"], ["modeRack", "rack"], ["modeRapport", "rapport"]]){ $(id).title = TX.modes.aide[m]; $(id).addEventListener("click", () => mode(m)); }
    EB.init({ projet: () => S.projet, base: () => S.base, appliquer, statut, rechargerBase, voirAppareil,
      majZoom: (z) => { if(enRack()) $("btnZoomVal").textContent = Math.round(z * 100) + " %"; } });

    svg.addEventListener("pointerdown", surPointerDown);
    svg.addEventListener("pointermove", surPointerMove);
    svg.addEventListener("pointerup", surPointerUp);
    svg.addEventListener("pointercancel", surPointerUp);
    svg.addEventListener("dblclick", surDoubleClic);
    svg.addEventListener("wheel", surMolette, { passive: false });
    document.addEventListener("keydown", surTouche);
    document.addEventListener("keyup", surToucheRelachee);
    window.addEventListener("blur", () => { S.espace = false; $("feuille").classList.remove("espace"); });
    const feuille = $("feuille");
    feuille.addEventListener("dragover", (e) => { if(Array.from(e.dataTransfer.types).includes("application/x-rbwire-fiche")){ e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } });
    feuille.addEventListener("drop", (e) => {
      const id = e.dataTransfer.getData("application/x-rbwire-fiche");
      if(!id) return;
      e.preventDefault();
      const m = R.versMonde(svg, e.clientX, e.clientY);
      poser(id, m.x - RBW.geo.LARGEUR_BLOC / 2, m.y - 20);
    });
    $("fiches").addEventListener("scroll", () => rendreFiches(false));
    window.addEventListener("resize", () => { rendreFiches(false); if(S.aCadrer) toutAfficher(); });
    $("piedBiblio").append(h("button", { id: "btnDevis", title: TX.devis.boutonAide, onclick: () => importerDevis() }, TX.devis.bouton), h("button", { id: "btnTrouver", title: TX.ficheWeb.boutonAide, onclick: () => trouverEquipement() }, TX.ficheWeb.bouton), h("span", null, TX.biblioAide));
    // fichier déposé sur la page : ouvert comme par « Ouvrir » (projet RBWire ou externe)
    document.addEventListener("dragover", (e) => { if(Array.from(e.dataTransfer.types).includes("Files")){ e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } });
    document.addEventListener("drop", (e) => {
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if(!f) return;
      e.preventDefault();
      if(occupe()){ statut(TX.fichiers.occupe, "err"); return; }
      if(RBW.devis.FICHIER.test(f.name)){ importerDevis(f); return; }
      if(F.hote && typeof F.hote.deposer === "function"){ F.hote.deposer(f); return; }   // RBTools ouvre le bon outil
      F.lire(f).then(x => ouvrirTexte(x.nom, x.texte), () => refus(TX.fichiers.lecture));
    });
    window.addEventListener("beforeunload", (e) => {
      if(minuterieCopie) copieMaintenant();
      // Dans RBTools, le projet est repris tout seul depuis la copie automatique : alerte seulement si elle a échoué.
      if(S.modifie && nonVide(S.projet) && !(HEBERGE && S.copie === "ok")){ e.preventDefault(); e.returnValue = TX.fichiers.quitter; return TX.fichiers.quitter; }
    });

    S.stockage = F.stockageNavigateur();
    // impression par le menu du navigateur : la page du projet en cours (RBW.impression, « beforeprint »)
    RBW.impression.source = () => ({ projet: S.projet, base: S.base, statut, baies: enRack(), rapport: enRapport() });
    // tracés définitifs de l'éditeur réutilisés par l'impression (même projet, aucun tracé en attente)
    RBW.impression.routesEditeur = (p) => R.routesFinies(svg, p);
    rendreFiltres(); filtrerBiblio();
    charger(P.nouveau());
    if(location.hash === "#demo" || location.hash === "#charge") demo(); else if(HEBERGE) reprendreHeberge(); else proposerReprise();
  }

  RBW.editeur = {
    etat: () => S, init, appliquer, charger, selectionner, poser, appareilLibre, supprimerSelection, deplacerSelection,
    copier, coller, dupliquer, annuler, retablir, nouveau, zoomer, toutAfficher, editerEnPlace, redessiner,
    creer, resume, occupe, rechargerBase, mode, voirAppareil,
    relierPorts, ajouterPoint, retirerPoint, allerA, onglet, enregistrer, imprimer, ouvrirFichier, ouvrirTexte, importerDevis, copieMaintenant, proposerReprise
  };
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(window.RBW);

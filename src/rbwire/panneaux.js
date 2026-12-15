"use strict";
// Panneau de propriétés de RBWire (appareil, zone, texte, liaison) et fenêtres modales.
// Le panneau ne garde aucun projet : il lit ctx.projet() et pousse chaque modification par ctx.appliquer(nouveauProjet).
window.RBW = window.RBW || {};
(function(RBW){
  const T = () => RBW.TXT.ui;

  function h(tag, attrs, ...enfants){
    const e = document.createElement(tag);
    if(attrs) for(const k of Object.keys(attrs)){
      const v = attrs[k];
      if(v == null || v === false) continue;
      if(k === "class") e.className = v;
      else if(k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if(k === "value") e.value = v;
      else if(k === "checked") e.checked = !!v;
      else if(v === true) e.setAttribute(k, "");
      else e.setAttribute(k, v);
    }
    for(const c of enfants.flat()) if(c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
    return e;
  }
  const tri = (a, b) => String(a).localeCompare(String(b), RBW.LOC, { sensitivity: "base", numeric: true });

  // ---- fenêtres modales (même modèle que cablage/editeur.html) -----------------------------------
  function modale(titre, corps, boutons){
    return new Promise((resolve) => {
      const avant = document.activeElement;
      const fin = (v) => { document.removeEventListener("keydown", cle, true); voile.remove(); if(avant && avant.focus) avant.focus(); resolve(v); };
      const cle = (e) => {
        // Ctrl+S / Ctrl+O / Ctrl+P pendant une fenêtre : sans effet (ni l'éditeur, ni « Enregistrer la page » du navigateur)
        if((e.ctrlKey || e.metaKey) && !e.altKey && /^[sop]$/i.test(e.key)) e.preventDefault();   // Ctrl+P : pas l'impression du voile
        if(e.key === "Escape"){ e.stopPropagation(); fin(null); } else e.stopPropagation();
      };
      const bs = boutons.map((b) => h("button", { class: b.primaire ? "primaire" : b.danger ? "danger" : "", onclick: () => fin(b.valeur) }, b.texte));
      const voile = h("div", { class: "voile", onmousedown: (e) => { if(e.target === voile) fin(null); } },
        h("div", { class: "modale", role: "dialog", "aria-modal": "true", "aria-label": titre }, h("h3", null, titre), corps, h("div", { class: "barre" }, bs)));
      document.body.append(voile);
      document.addEventListener("keydown", cle, true);
      const i = boutons.findIndex((b) => b.annuler);   // le focus va sur « Annuler » : Entrée ne déclenche pas l'action
      bs[i >= 0 ? i : bs.length - 1].focus();
    });
  }
  async function confirmer(titre, corps, texteOk, danger){
    const r = await modale(titre, typeof corps === "string" ? h("p", null, corps) : corps, [
      { texte: T().annulerBouton, valeur: false, annuler: true },
      { texte: texteOk, valeur: true, primaire: !danger, danger: !!danger }]);
    return r === true;
  }

  // ---- outils de formulaire ----------------------------------------------------------------------
  function champ(libelle, controle, aide){
    return h("div", { class: "champ" }, h("label", null, libelle, controle), aide ? h("span", { class: "aide" }, aide) : null);
  }
  // Champ texte : la modification est poussée à « change » (un instantané d'historique par champ modifié).
  function saisie(valeur, surChange, attrs){
    return h("input", Object.assign({ type: "text", value: valeur == null ? "" : valeur, onchange: (e) => surChange(e.target.value),
      onkeydown: (e) => { if(e.key === "Enter") e.target.blur(); } }, attrs || {}));
  }

  // Liste de signaux à cocher, groupés par famille, construite à la première ouverture (ports nombreux).
  function choixSignaux(base, selection, surChange){
    const resume = h("summary", null, T().port.signauxN(selection.length));
    const options = h("div", { class: "options" });
    const det = h("details", { class: "multi" }, resume, options);
    const construire = () => {
      const fam = T().familles;
      const liste = ((base && base.signaux) || []).slice().sort((a, b) => tri(fam[a.famille] || a.famille, fam[b.famille] || b.famille) || (a.niveau - b.niveau) || tri(a.nom, b.nom));
      const cases = [];
      const filtre = h("input", { type: "text", placeholder: T().port.filtre, oninput: (e) => {
        const q = e.target.value.trim().toLowerCase();
        for(const c of cases) c.label.hidden = !!q && !c.texte.includes(q);
      } });
      options.append(filtre);
      // signaux du port absents de la base (import) : gardés et affichés
      const inconnus = selection.filter(id => !liste.some(s => s.id === id)).map(id => ({ id, nom: id, famille: "?" }));
      let groupe = null;
      for(const s of inconnus.concat(liste)){
        const g = fam[s.famille] || s.famille;
        if(g !== groupe){ groupe = g; options.append(h("div", { class: "groupe" }, g)); }
        const c = h("input", { type: "checkbox", value: s.id, checked: selection.includes(s.id), onchange: () => {
          const l = cases.filter(x => x.input.checked).map(x => x.input.value);
          resume.textContent = T().port.signauxN(l.length);
          surChange(l);
        } });
        const label = h("label", { title: s.id }, c, s.nom);
        cases.push({ input: c, label, texte: (s.nom + " " + s.id + " " + g).toLowerCase() });
        options.append(label);
      }
    };
    det.addEventListener("toggle", () => {
      if(!det.open) return;
      if(!options.firstChild) construire();
      const r = resume.getBoundingClientRect();
      const bas = window.innerHeight - r.bottom - 8, haut = r.top - 8, ouvreBas = bas >= 200 || bas >= haut;
      options.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 290)) + "px";
      options.style.maxHeight = Math.max(120, Math.min(320, ouvreBas ? bas : haut)) + "px";
      if(ouvreBas){ options.style.top = r.bottom + 2 + "px"; options.style.bottom = "auto"; }
      else{ options.style.bottom = window.innerHeight - r.top + 2 + "px"; options.style.top = "auto"; }
    });
    return det;
  }

  const FAMILLES_RESEAU = ["ethernet", "dante", "avb"];
  function estReseau(base, q){
    if(q.reseau) return true;
    const fam = new Map(((base && base.signaux) || []).map(s => [s.id, s.famille]));
    return (q.signaux || []).some(id => FAMILLES_RESEAU.includes(fam.get(id)));
  }
  // Après une modification de connecteur / signaux : un port complété n'est plus « à vérifier ».
  function nettoyerDrapeaux(q, champs){
    const n = Object.assign({}, q, champs);
    if("signaux" in champs && q.precision) champs.precision = undefined;
    if(q.nonVerifiable && n.connecteur && (n.signaux || []).length){ champs.nonVerifiable = undefined; champs.connecteurES = undefined; }
    return champs;
  }

  // ---- panneau Appareil --------------------------------------------------------------------------
  function panneauAppareil(racine, ctx, a){
    const P = RBW.projet, U = T().panneau, base = ctx.base;
    const modifA = (champs) => ctx.appliquer(P.modifierAppareil(ctx.projet(), a.id, champs));
    // Le panneau est reconstruit quand la structure change : un port qui devient (ou cesse d'être) réseau gagne
    // (ou perd) sa ligne IP. Sinon il est gardé tel quel (focus, menu de signaux ouvert, défilement).
    const modifP = (q, champs) => {
      const cur = (ctx.projet().appareils.find(x => x.id === a.id) || { ports: [] }).ports.find(x => x.id === q.id) || q;
      const avant = estReseau(base, cur);
      const p = P.modifierPort(ctx.projet(), a.id, q.id, nettoyerDrapeaux(cur, champs));
      if(p.code){ ctx.appliquer(p); return; }   // valeur refusée : message, projet inchangé
      const n = (p.appareils.find(x => x.id === a.id) || { ports: [] }).ports.find(x => x.id === q.id);
      ctx.appliquer(p, { panneau: !!n && estReseau(base, n) !== avant });
    };
    racine.append(h("h2", null, U.appareil));
    const corps = h("div", { class: "corps" });
    racine.append(corps);
    const raisons = RBW.rendu.aVerifier(a);
    if(raisons.length){
      const R = T().aVerifierRaisons;
      corps.append(h("div", { class: "raisons" }, h("strong", null, T().aVerifier), h("ul", null, raisons.map(r => h("li", null, r.code === "ref" ? R.ref : R[r.code](r.n))))));
    }
    corps.append(champ(U.nom, saisie(a.nom, (v) => modifA({ nom: v }), { id: "p-nom" })));
    const ro = !!a.ref;
    corps.append(h("div", { class: "champs2" },
      champ(U.marque, saisie(a.marque, (v) => modifA({ marque: v }), { readonly: ro })),
      champ(U.modele, saisie(a.modele, (v) => modifA({ modele: v }), { readonly: ro }))));
    corps.append(h("div", { class: "champ" }, h("span", { class: "lbl" }, U.fiche), h("span", null, a.ref || U.sansFiche)));
    if(a.ref){
      corps.append(h("div", { class: "barre" }, h("button", { id: "btnMajBase", onclick: () => majDepuisBase(ctx, a.id) }, U.majBase)), h("div", { class: "aide" }, U.majAide));
    }
    const preciser = blocPreciser(ctx, a.id);
    if(preciser) corps.append(preciser);
    corps.append(h("div", { class: "champ", style: "margin-top:10px" }, h("span", { class: "lbl" }, U.ports + " (" + (a.ports || []).length + ")")));
    corps.append(tablePorts(ctx, a, modifP));
    corps.append(h("div", { class: "barre" },
      h("button", { id: "btnAjoutPort", onclick: () => {
        const actuel = ctx.projet().appareils.find(x => x.id === a.id) || a;
        const r = P.ajouterPort(ctx.projet(), a.id, { nom: U.nouveauPort + " " + ((actuel.ports || []).length + 1), sens: "io", signaux: [] });
        ctx.appliquer(r.projet, { panneau: true });
        const l = document.querySelectorAll("#proprietes table.ports input[data-p='nom']");
        if(l.length){ l[l.length - 1].focus(); l[l.length - 1].select(); }
      } }, "+ " + U.ajouterPort)));
  }

  function tablePorts(ctx, a, modifP){
    const base = ctx.base, Pt = T().port;
    const ports = a.ports || [];
    if(!ports.length) return h("div", { class: "vide", style: "padding:6px 0" }, T().panneau.aucunPort);
    const conns = ((base && base.connecteurs) || []).slice().sort((x, y) => tri(x.nom, y.nom));
    const nomConn = (id) => { const c = conns.find(x => x.id === id); return c ? c.nom : (id || "—"); };
    const modeleConn = h("select", null, h("option", { value: "" }, Pt.choisir), conns.map(c => h("option", { value: c.id }, c.nom)));
    const tb = h("tbody");
    for(const q of ports){
      let cellConn;
      if(q.faces){
        cellConn = h("span", { class: "lecture", title: Pt.faces(nomConn(q.faces.avant && q.faces.avant.connecteur), nomConn(q.faces.arriere && q.faces.arriere.connecteur)) },
          Pt.faces(nomConn(q.faces.avant && q.faces.avant.connecteur), nomConn(q.faces.arriere && q.faces.arriere.connecteur)));
      }else{
        const courant = q.connecteur ? h("option", { value: q.connecteur }, nomConn(q.connecteur)) : null;
        const cs = h("select", { "aria-label": Pt.connecteur, "data-p": "connecteur", onchange: (e) => modifP(q, { connecteur: e.target.value || null }) },
          h("option", { value: "" }, q.connecteurES ? "(" + q.connecteurES + ")" : Pt.choisir), courant);
        cs.value = q.connecteur || "";
        // menu complet construit au premier usage (un appareil peut avoir des centaines de ports)
        const remplir = () => {
          if(cs.dataset.plein) return;
          cs.dataset.plein = "1";
          const v = cs.value, premier = cs.options[0].cloneNode(true);
          cs.textContent = ""; cs.append(premier);
          for(const o of Array.from(modeleConn.options).slice(1)) cs.append(o.cloneNode(true));
          if(v && !conns.some(c => c.id === v)) cs.append(h("option", { value: v }, v));
          cs.value = v;
        };
        cs.addEventListener("focus", remplir); cs.addEventListener("mousedown", remplir);
        cellConn = cs;
      }
      let cellSens;
      if(q.sens === "passage") cellSens = h("span", { class: "lecture" }, T().sens.passage);
      else{
        cellSens = h("select", { "aria-label": Pt.sens, "data-p": "sens", onchange: (e) => modifP(q, { sens: e.target.value }) },
          ["in", "out", "io"].map(s => h("option", { value: s }, T().sens[s])));
        cellSens.value = q.sens || "io";
      }
      const cote = h("select", { "aria-label": Pt.cote, "data-p": "cote", onchange: (e) => modifP(q, { cote: e.target.value }) },
        (q.faces ? ["g", "d"] : ["g", "d", "b"]).map(c => h("option", { value: c }, T().cotes[c])));
      cote.value = q.cote === "g" || q.cote === "d" || (q.cote === "b" && !q.faces) ? q.cote : (q.sens === "in" ? "g" : "d");
      tb.append(h("tr", { "data-port": q.id },
        h("td", null, saisie(q.nom, (v) => modifP(q, { nom: v }), { "aria-label": Pt.nom, "data-p": "nom" })),
        h("td", null, cote),
        h("td", { style: "text-align:center" }, h("input", { type: "checkbox", "aria-label": Pt.masque, "data-p": "masque", checked: !!q.masque, onchange: (e) => modifP(q, { masque: e.target.checked }) })),
        h("td", { style: "text-align:center" }, h("input", { type: "checkbox", "aria-label": Pt.multiple, "data-p": "multiple", checked: !!q.multiple, onchange: (e) => modifP(q, { multiple: e.target.checked }) })),
        h("td", null, cellConn),
        h("td", null, choixSignaux(base, (q.signaux || []).slice(), (l) => modifP(q, { signaux: l }))),
        h("td", null, cellSens),
        h("td", null, saisie(q.section, (v) => modifP(q, { section: v.trim() ? v : undefined }), { "aria-label": Pt.section, "data-p": "section" })),
        h("td", null, h("button", { class: "petit danger", title: T().panneau.supprimerPort, "aria-label": T().panneau.supprimerPort, onclick: () => {
          ctx.appliquer(RBW.projet.supprimerPort(ctx.projet(), a.id, q.id), { panneau: true });
        } }, "✕"))));
      if(estReseau(base, q)){
        const r = q.reseau || {};
        const maj = (k) => (v) => {
          const cur = ((ctx.projet().appareils.find(x => x.id === a.id) || { ports: [] }).ports.find(x => x.id === q.id) || q).reseau || {};
          const n = Object.assign({}, cur);
          if(v.trim()) n[k] = v.trim(); else delete n[k];
          modifP(q, { reseau: Object.keys(n).length ? n : undefined });
        };
        tb.append(h("tr", { class: "reseau", "data-reseau": q.id }, h("td", { colspan: "9" }, h("div", { class: "ipz" },
          h("span", null, Pt.ip), saisie(r.ip, maj("ip"), { "aria-label": Pt.ip, "data-p": "ip", placeholder: "192.168.0.10" }),
          h("span", null, Pt.masqueReseau), saisie(r.masque, maj("masque"), { "aria-label": Pt.masqueReseau, "data-p": "masque-reseau", placeholder: "255.255.255.0" }),
          h("span", null, Pt.passerelle), saisie(r.passerelle, maj("passerelle"), { "aria-label": Pt.passerelle, "data-p": "passerelle" })))));
      }
    }
    const cols = [["150px"], ["74px"], ["46px"], ["46px"], ["130px"], ["92px"], ["78px"], ["100px"], ["30px"]];
    return h("div", { class: "ports-wrap" }, h("table", { class: "ports" },
      h("colgroup", null, cols.map(c => h("col", { style: "width:" + c[0] }))),
      h("thead", null, h("tr", null, [Pt.nom, Pt.cote, Pt.masque, Pt.multiple, Pt.connecteur, Pt.signaux, Pt.sens, Pt.section, ""].map(x => h("th", null, x)))), tb));
  }

  // « Mettre à jour depuis la base » : aperçu (liaisons perdues) puis confirmation.
  async function majDepuisBase(ctx, appId){
    const M = T().maj;
    const r = RBW.projet.majDepuisBase(ctx.projet(), ctx.base, appId);
    if(r.code){ ctx.statut(RBW.TXT.codes[r.code] || r.code, "err"); return false; }
    const projet = ctx.projet();
    const nomExt = (e) => {
      const a = projet.appareils.find(x => x.id === e.appareil), q = a && a.ports.find(x => x.id === e.port);
      return (a ? a.nom || a.id : e.appareil) + " / " + (q ? q.nom || q.id : e.port);
    };
    const max = 15, s = r.supprimees;
    const corps = h("div", { id: "majCorps" }, h("p", null, M.resume(r.conserves, r.ajoutes)),
      s.length ? h("p", null, M.perte(s.length)) : h("p", null, M.aucunePerte),
      s.length ? h("ul", null, s.slice(0, max).map(l => h("li", null, (l.cable ? RBW.TXT.deuxPoints(l.cable) : "") + nomExt(l.de) + " → " + nomExt(l.vers))),
        s.length > max ? h("li", null, M.plus(s.length - max)) : null) : null);
    if(!(await confirmer(M.titre, corps, M.confirmer, s.length > 0))) return false;
    ctx.appliquer(r.projet, { panneau: true });
    const a = r.projet.appareils.find(x => x.id === appId);
    ctx.statut(M.fait(a ? a.nom : appId), "ok");
    return true;
  }

  // ---- autres panneaux ---------------------------------------------------------------------------
  function panneauZone(racine, ctx, z){
    const U = T().panneau;
    racine.append(h("h2", null, U.zone));
    racine.append(h("div", { class: "corps" },
      champ(U.nom, saisie(z.nom, (v) => ctx.appliquer(RBW.projet.modifierZone(ctx.projet(), z.id, { nom: v })), { id: "p-nom" })),
      h("div", { class: "aide" }, U.dimensions(Math.round(z.l), Math.round(z.h)))));
  }
  function panneauTexte(racine, ctx, t){
    const U = T().panneau;
    racine.append(h("h2", null, U.texte));
    racine.append(h("div", { class: "corps" }, champ(U.texteLibre, h("textarea", { id: "p-texte", rows: "4",
      // vidé : le texte est supprimé, comme dans la saisie en place
      onchange: (e) => e.target.value.trim()
        ? ctx.appliquer(RBW.projet.modifierTexte(ctx.projet(), t.id, { texte: e.target.value }))
        : ctx.appliquer(RBW.projet.supprimer(ctx.projet(), [t.id]), { selection: [] }) }, t.texte || ""))));
  }
  // ---- panneau Liaison ---------------------------------------------------------------------------
  function nomSignal(base, id){
    const s = ((base && base.signaux) || []).find(x => x.id === id);
    return s ? s.nom : T().liaison.inconnu(id);
  }
  function nomExtremite(p, e){
    const a = p.appareils.find(x => x.id === e.appareil), q = a && a.ports.find(x => x.id === e.port);
    const face = e.face ? " (" + e.face + ")" : "";
    return (a ? a.nom || a.id : "?") + " / " + (q ? q.nom || q.id : "?") + face;
  }

  // « Préciser le débit » de toutes les liaisons à préciser d'un appareil (un seul pas d'historique). null si rien à préciser.
  function blocPreciser(ctx, appId){
    const Q = T().preciser, base = ctx.base, p = ctx.projet();
    const liste = RBW.liaisons.aPreciser(base, p, appId);
    if(!liste.length) return null;
    const a = p.appareils.find(x => x.id === appId);
    const poss = RBW.liaisons.signauxPossibles(base, p, appId);
    const div = h("div", { class: "preciser", "data-appareil": appId }, h("div", { class: "lbl" }, Q.titre),
      h("div", { class: "aide" }, Q.aide(liste.length, a ? a.nom || a.id : appId)));
    if(!poss.length){ div.append(h("div", { class: "aide" }, Q.aucun)); return div; }
    const s = h("select", { "aria-label": Q.titre, "data-p": "preciser" }, poss.map(x => h("option", { value: x.signal }, Q.choix(nomSignal(base, x.signal), x.n))));
    s.value = poss.slice().sort((u, v) => v.n - u.n)[0].signal;   // par défaut : le signal qui couvre le plus de liaisons
    div.append(s, h("button", { "data-p": "preciser-ok", onclick: () => {
      const r = RBW.liaisons.preciserDebit(ctx.base, ctx.projet(), appId, s.value);
      if(r.n) ctx.appliquer(r.projet, { panneau: true });
      ctx.statut(Q.fait(r.n, r.ignorees), r.n ? "ok" : "err");
    } }, Q.bouton));
    return div;
  }

  function panneauLiaison(racine, ctx, l){
    const U = T().panneau, X = T().liaison, P = RBW.projet, p = ctx.projet(), base = ctx.base;
    const modif = (champs, opts) => ctx.appliquer(P.modifierLiaison(ctx.projet(), l.id, champs), opts);
    const r = RBW.controle.liaison(base, p, l);
    racine.append(h("h2", null, U.liaison));
    const corps = h("div", { class: "corps" });
    racine.append(corps);
    corps.append(h("div", { class: "etat-liaison e-" + r.etat, id: "p-etat" }, RBW.controle.message(r, RBW.controle.contexte(base, p, l))));
    corps.append(h("div", { class: "champ" }, h("span", { class: "lbl" }, U.liaisonDe), h("span", null, nomExtremite(p, l.de))));
    corps.append(h("div", { class: "champ" }, h("span", { class: "lbl" }, U.liaisonVers), h("span", null, nomExtremite(p, l.vers))));

    const sigs = RBW.liaisons.signauxSource(p, l);
    if(l.signal && !sigs.includes(l.signal)) sigs.push(l.signal);
    const ss = h("select", { id: "p-signal", onchange: (e) => modif({ signal: e.target.value || null }, { panneau: true }) },
      h("option", { value: "" }, X.aPreciser), sigs.map(id => h("option", { value: id }, nomSignal(base, id))));
    ss.value = l.signal || "";
    corps.append(champ(X.signal, ss, l.signalES ? X.signalES(String(l.signalES)) : null));

    const longueur = h("input", { type: "number", id: "p-longueur", min: "0", step: "0.5", value: l.longueur == null ? "" : String(l.longueur),
      onchange: (e) => {
        const v = e.target.value.trim(), n = v === "" ? null : Number(v);
        if(n === null || (Number.isFinite(n) && n >= 0)) modif({ longueur: n }); else e.target.value = l.longueur == null ? "" : String(l.longueur);
      } });
    corps.append(h("div", { class: "champs2" },
      champ(X.numero, saisie(l.cable, (v) => modif({ cable: v.trim() }), { id: "p-cable" })),
      champ(X.longueur, longueur)));

    const cs = RBW.liaisons.cables(base, p, l);
    const connu = cs.correspondants.concat(cs.autres).some(c => c.id === l.cableRef);
    const sc = h("select", { id: "p-cableRef", onchange: (e) => modif({ cableRef: e.target.value || null }) },
      h("option", { value: "" }, X.aucunCable),
      l.cableRef && !connu ? h("option", { value: l.cableRef }, X.inconnu(l.cableRef)) : null,
      cs.correspondants.length ? h("optgroup", { label: X.correspondants }, cs.correspondants.map(c => h("option", { value: c.id }, c.nom))) : null,
      cs.autres.length ? h("optgroup", { label: X.autres }, cs.autres.map(c => h("option", { value: c.id }, c.nom))) : null);
    sc.value = l.cableRef || "";
    corps.append(champ(X.cable, sc));
    corps.append(champ(X.etiquette, saisie(l.etiquette, (v) => modif({ etiquette: v }), { id: "p-etiquette" })));

    const pts = Array.isArray(l.points) ? l.points : [];
    const bp = h("div", { class: "champ" }, h("span", { class: "lbl" }, X.points + " (" + pts.length + ")"));
    if(!pts.length) bp.append(h("span", { class: "aide" }, X.aucunPoint));
    else bp.append(h("ul", { class: "points" }, pts.map((q, i) => h("li", null, Math.round(q.x) + ", " + Math.round(q.y) + " ",
      h("button", { class: "petit danger", title: X.retirerPoint, "aria-label": X.retirerPoint, onclick: () => modif({ points: pts.filter((_, k) => k !== i) }, { panneau: true }) }, "✕")))));
    bp.append(h("div", { class: "barre" }, h("button", { id: "btnRetracer", disabled: !pts.length, onclick: () => modif({ points: [] }, { panneau: true }) }, X.retracer)),
      h("div", { class: "aide" }, X.pointsAide));
    corps.append(bp);

    for(const id of new Set([l.de.appareil, l.vers.appareil])){ const b = blocPreciser(ctx, id); if(b) corps.append(b); }
  }

  // ---- fenêtres : rapport d'import, informations du projet ----------------------------------------
  function rapportImport(rapport, projet){
    const R = T().rapport, rp = rapport || {}, MAX = 200, tab = (v) => Array.isArray(v) ? v : [];
    const app = (id) => (projet.appareils || []).find(x => x.id === id);
    const nomApp = (id, repli) => { const a = app(id); return a ? a.nom || a.id : repli || id; };
    const nomPort = (aid, pid, repli) => { const a = app(aid), q = a && (a.ports || []).find(x => x.id === pid); return q ? q.nom || q.id : repli || pid; };
    const ou = (x) => x.appareil ? nomApp(x.appareil, x.nomAppareil) + (x.port ? " / " + nomPort(x.appareil, x.port, x.nomPort) : "") : R.projet;
    const lignes = (liste, fmt) => liste.length
      ? h("ul", null, liste.slice(0, MAX).map(x => h("li", null, fmt(x))), liste.length > MAX ? h("li", null, R.plus(liste.length - MAX)) : null)
      : h("p", { class: "aide" }, R.aucun);
    const section = (titre, n, liste, fmt, ouvert) => h("details", { class: "rapport", open: ouvert && liste.length > 0 }, h("summary", null, titre + " (" + n + ")"), lignes(liste, fmt));
    const perdus = tab(rp.perdus), deduits = tab(rp.deduits), nv = tab(rp.nonVerifiables), rec = tab(rp.reconnus);
    const nPerdus = perdus.reduce((s, x) => s + (x && Number.isFinite(x.nombre) ? x.nombre : 1), 0);
    const corps = h("div", { id: "rapportImport" },
      h("p", null, R.compteurs((projet.appareils || []).length, (projet.liaisons || []).length, (projet.zones || []).length)),
      (projet.baies || []).length ? h("p", null, R.baies(projet.baies.length, projet.montages.length)) : null,
      rp.echelle && (rp.echelle.x !== 1 || rp.echelle.y !== 1) ? h("p", { class: "aide" }, R.echelle(rp.echelle.x, rp.echelle.y)) : null,
      section(R.perdus, nPerdus, perdus, (x) => (R.types[x.type] || x.type || "") + " " + (x.id == null ? "" : x.id) + RBW.TXT.deuxPoints("") + (R.raisons[x.raison] || x.raison || "")
        + (Number.isFinite(x.nombre) ? " (" + R.fois(x.nombre) + (tab(x.exemples).length ? ", " + R.exemples + x.exemples.join(", ") : "") + ")" : ""), true),
      section(R.nonVerifiables, nv.length, nv, (x) => ou(x) + RBW.TXT.deuxPoints("") + [x.signalType ? R.signal + x.signalType : "", x.connectorType ? R.connecteur + x.connectorType : ""].filter(Boolean).join(", "), true),
      section(R.deduits, deduits.length, deduits, (x) => ou(x) + RBW.TXT.deuxPoints("") + x.champ + " = " + (typeof x.valeur === "string" ? x.valeur : JSON.stringify(x.valeur)), false),
      section(R.reconnus, rec.length, rec, (x) => nomApp(x.appareil) + " → " + x.ref, false));
    return modale(R.titre, corps, [{ texte: T().fermer, valeur: true, primaire: true }]);
  }

  const CHAMPS_CARTOUCHE = ["titreShow", "client", "lieu", "date", "auteur", "technicien", "titreDessin", "revision"];
  // Fenêtre « Informations du projet » : modifie projet.cartouche (les autres champs, dont impression, sont gardés).
  async function cartouche(ctx){
    const C = RBW.TXT.cartouche, c = ctx.projet().cartouche || {}, champs = {};
    const corps = h("div", { class: "cartouche", id: "cartoucheCorps" }, CHAMPS_CARTOUCHE.map(k =>
      champ(C[k], champs[k] = h("input", { type: "text", "data-c": k, value: typeof c[k] === "string" ? c[k] : "" }))));
    const attente = modale(T().infos, corps, [{ texte: T().annulerBouton, valeur: false, annuler: true }, { texte: T().valider, valeur: true, primaire: true }]);
    champs.titreShow.focus();
    if((await attente) !== true) return false;
    const p = JSON.parse(JSON.stringify(ctx.projet()));
    const n = Object.assign({}, p.cartouche || {});
    let change = false;
    for(const k of CHAMPS_CARTOUCHE){ const v = champs[k].value; if((n[k] || "") !== v){ n[k] = v; change = true; } }
    if(!change) return false;
    p.cartouche = n;
    ctx.appliquer(p);
    return true;
  }

  // ctx : { projet(), base, selection() (tableau d'ids), appliquer(projet, {panneau}), statut(texte, classe), supprimerSelection() }
  function afficher(racine, ctx){
    const haut = racine.scrollTop, cle = ctx.selection().join(",");
    racine.textContent = "";
    const sel = ctx.selection(), p = ctx.projet();
    if(!sel.length){ racine.append(h("div", { class: "placeholder" }, T().panneau.vide)); return; }
    if(sel.length > 1){
      racine.append(h("div", { class: "corps" }, h("p", null, T().panneau.multiple(sel.length)),
        h("button", { class: "danger", onclick: () => ctx.supprimerSelection() }, T().panneau.supprimer)));
      return;
    }
    const id = sel[0];
    const a = p.appareils.find(x => x.id === id), z = p.zones.find(x => x.id === id), t = p.textes.find(x => x.id === id), l = p.liaisons.find(x => x.id === id);
    if(a) panneauAppareil(racine, ctx, a);
    else if(z) panneauZone(racine, ctx, z);
    else if(t) panneauTexte(racine, ctx, t);
    else if(l) panneauLiaison(racine, ctx, l);
    if(racine.dataset.cle === cle) racine.scrollTop = haut;
    racine.dataset.cle = cle;
  }

  // Ferme les listes de signaux ouvertes quand on clique ailleurs ou qu'on fait défiler le panneau.
  document.addEventListener("click", (e) => { document.querySelectorAll("details.multi[open]").forEach(d => { if(!d.contains(e.target)) d.removeAttribute("open"); }); });
  document.addEventListener("scroll", (e) => { if(e.target.closest && e.target.closest(".options")) return; document.querySelectorAll("details.multi[open]").forEach(d => d.removeAttribute("open")); }, true);

  RBW.panneaux = { h, modale, confirmer, afficher, majDepuisBase, rapportImport, cartouche, blocPreciser };
})(window.RBW);

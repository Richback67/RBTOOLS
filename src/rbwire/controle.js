"use strict";
// Contrôle des liaisons RBWire : état de chaque liaison d'après CB.compatibilite. Fonctions pures, sans exception.
window.RBW = window.RBW || {};
(function(RBW){
  const ORDRE = ["incompatible", "avertissement", "a-preciser", "non-verifiable"];

  function trouver(projet, e){
    if(!e || !projet || !Array.isArray(projet.appareils)) return null;
    const a = projet.appareils.find(x => x.id === e.appareil);
    const q = a && Array.isArray(a.ports) ? a.ports.find(x => x.id === e.port) : null;
    return q ? { a, q } : null;
  }

  // Port de patch (sens « passage ») : vu par la face utilisée, comme un port d'entrée/sortie.
  function portVu(appareil, port, face){
    if(port && port.sens === "passage" && port.faces){
      const f = port.faces[face] || {};
      return { id: port.id, nom: port.nom, sens: "io", connecteur: f.connecteur, signaux: port.signaux };
    }
    return port;
  }

  // Port qu'on ne peut pas juger : signalé à l'import ou à la lecture, sauf si seule sa prise compte désormais (prise connue, aucun signal).
  function aveugle(q){ return !!q.nonVerifiable && !(q.connecteur && Array.isArray(q.signaux) && !q.signaux.length); }

  function sansSignaux(base, src, dst){
    if(!((src.sens === "out" || src.sens === "io") && (dst.sens === "in" || dst.sens === "io"))) return { etat: "incompatible", raisons: ["sens"] };
    const c = src.connecteur, d = dst.connecteur;
    if(!c || !d) return { etat: "non-verifiable", raisons: [] };
    const k = ((base && base.connecteurs) || []).find(x => x.id === c);
    const direct = k && Array.isArray(k.accepte) ? k.accepte.includes(d) : c === d;
    return direct || CB.cablesEntre(base, c, d).length ? { etat: "ok", raisons: [] } : { etat: "avertissement", raisons: ["adaptateur"] };
  }

  function liaison(base, projet, l){
    const de = l && trouver(projet, l.de), vers = l && trouver(projet, l.vers);
    if(!de || !vers) return { etat: "incompatible", raisons: ["extremite"] };
    const src = portVu(de.a, de.q, l.de.face), dst = portVu(vers.a, vers.q, l.vers.face);
    // Décision P2 : le sens se juge même quand un port n'est pas vérifiable (sortie -> sortie reste rouge).
    if(aveugle(de.q) || aveugle(vers.q)){
      const sensOk = (src.sens === "out" || src.sens === "io") && (dst.sens === "in" || dst.sens === "io");
      return sensOk ? { etat: "non-verifiable", raisons: [] } : { etat: "incompatible", raisons: ["sens"] };
    }
    // Port dont les signaux ne sont pas connus (port ajouté, connecteur changé) : le sens et la prise seulement.
    if(!(src.signaux || []).length || !(dst.signaux || []).length) return sansSignaux(base, src, dst);
    const r = CB.compatibilite(base, src, dst, l.signal || undefined);
    if(r.etat === "ok" && !l.signal && (de.q.precision === "debit-non-precise" || vers.q.precision === "debit-non-precise"))
      return { etat: "a-preciser", raisons: [] };
    return { etat: r.etat, raisons: r.raisons.slice() };
  }

  function aRevoir(base, projet){
    const sortie = [];
    for(const l of (projet && projet.liaisons) || []){
      const r = liaison(base, projet, l);
      if(r.etat !== "ok") sortie.push({ liaison: l, etat: r.etat, raisons: r.raisons });
    }
    return sortie.map((x, i) => ({ x, i })).sort((u, v) => ORDRE.indexOf(u.x.etat) - ORDRE.indexOf(v.x.etat) || u.i - v.i).map(o => o.x);
  }

  // Contexte du message d'une liaison : {alim: liaison d'alimentation (familles alim-*), signalChoisi: signal fixé}.
  // Sert à choisir la phrase (« debit » se lit à l'envers pour l'alimentation, « signal » sans signal choisi).
  function contexte(base, projet, l){
    const ctx = { alim: false, signalChoisi: !!(l && l.signal) };
    const de = l && trouver(projet, l.de), vers = l && trouver(projet, l.vers);
    const sigs = base && Array.isArray(base.signaux) ? base.signaux : [];
    const fam = (id) => { const s = sigs.find(x => x && x.id === id); return s ? s.famille : null; };
    const estAlim = (f) => typeof f === "string" && f.startsWith("alim-");
    if(ctx.signalChoisi) ctx.alim = estAlim(fam(l.signal));
    else if(de && vers){
      const fs = (q) => (Array.isArray(q.signaux) ? q.signaux : []).map(fam).filter(Boolean);
      const fd = new Set(fs(vers.q)), communes = fs(de.q).filter(f => fd.has(f));
      ctx.alim = communes.length > 0 && communes.every(estAlim);
    }
    return ctx;
  }

  // ctx (facultatif, voir contexte) : choisit la phrase juste pour « debit » et « signal ».
  function message(r, ctx){
    const T = RBW.TXT.controle;
    if(!r) return T.etats["non-verifiable"];
    const c = ctx || {};
    const phrase = (code) => code === "debit" && c.alim ? T.raisons.debitAlim
      : code === "signal" && ctx && !c.signalChoisi ? T.raisons.signalSansChoix : T.raisons[code];
    const phrases = (r.raisons || []).map(phrase).filter(Boolean);
    return phrases.length ? phrases.join(" ") : (T.etats[r.etat] || T.etats["non-verifiable"]);
  }

  RBW.controle = { aveugle, portVu, liaison, aRevoir, contexte, message };
})(window.RBW);

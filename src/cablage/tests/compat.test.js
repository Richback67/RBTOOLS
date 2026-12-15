"use strict";
// Tests de CB.compatibilite : sens, famille, signal, débit, adaptateur (ids réels de references.js).
(function(){
  const base = {
    connecteurs: [
      { id: "bnc", nom: "BNC" }, { id: "hd-bnc", nom: "HD-BNC" },
      { id: "hdmi-a", nom: "HDMI A" },
      { id: "xlr3-m", nom: "XLR3 mâle", accepte: ["xlr3-f"] },
      { id: "xlr3-f", nom: "XLR3 femelle", accepte: ["xlr3-m"] },
      { id: "rj45", nom: "RJ45", accepte: ["rj45", "ethercon"] },
      { id: "ethercon", nom: "etherCON", accepte: ["rj45", "ethercon"] },
      { id: "dc-baril", nom: "DC baril" }
    ],
    signaux: [
      { id: "sdi-3g", nom: "3G-SDI", famille: "sdi", niveau: 3 },
      { id: "sdi-12g", nom: "12G-SDI", famille: "sdi", niveau: 12 },
      { id: "hdmi-2-0", nom: "HDMI 2.0", famille: "hdmi", niveau: 2 },
      { id: "dante", nom: "Dante", famille: "dante", niveau: 0 },
      { id: "alim-dc-12v", nom: "DC 12 V", famille: "alim-dc", niveau: 0 },
      { id: "alim-dc-24v", nom: "DC 24 V", famille: "alim-dc", niveau: 0 }
    ],
    categories: [], appareils: [], cables: []
  };
  const port = (connecteur, signaux, sens) => ({ id: "p", nom: "P", connecteur, signaux, sens });

  test("compat : 12G vers entrée 12G en BNC", function(){
    egal(CB.compatibilite(base, port("bnc", ["sdi-12g"], "out"), port("bnc", ["sdi-12g"], "in")), { etat: "ok", raisons: [] });
  });
  test("compat : 12G vers entrée 3G : débit", function(){
    egal(CB.compatibilite(base, port("bnc", ["sdi-12g"], "out"), port("bnc", ["sdi-3g"], "in")), { etat: "avertissement", raisons: ["debit"] });
  });
  test("compat : 3G vers entrée 12G", function(){
    egal(CB.compatibilite(base, port("bnc", ["sdi-3g"], "out"), port("bnc", ["sdi-12g"], "in")), { etat: "ok", raisons: [] });
  });
  test("compat : SDI vers HDMI incompatible", function(){
    egal(CB.compatibilite(base, port("bnc", ["sdi-12g"], "out"), port("hdmi-a", ["hdmi-2-0"], "in")), { etat: "incompatible", raisons: ["famille"] });
  });
  test("compat : sortie vers sortie", function(){
    const r = CB.compatibilite(base, port("bnc", ["sdi-3g"], "out"), port("bnc", ["sdi-3g"], "out"));
    egal(r.etat, "incompatible");
    vrai(r.raisons.includes("sens"));
  });
  test("compat : entrée en source", function(){
    egal(CB.compatibilite(base, port("bnc", ["sdi-3g"], "in"), port("bnc", ["sdi-3g"], "in")).raisons, ["sens"]);
  });
  test("compat : io vers io (RJ45 Dante)", function(){
    egal(CB.compatibilite(base, port("rj45", ["dante"], "io"), port("rj45", ["dante"], "io")), { etat: "ok", raisons: [] });
  });
  test("compat : BNC vers HD-BNC, même signal : adaptateur", function(){
    egal(CB.compatibilite(base, port("bnc", ["sdi-3g"], "out"), port("hd-bnc", ["sdi-3g"], "in")), { etat: "avertissement", raisons: ["adaptateur"] });
  });
  test("compat : XLR mâle vers femelle sans adaptateur, mâle vers mâle avec", function(){
    const s = ["dante"];
    egal(CB.compatibilite(base, port("xlr3-m", s, "out"), port("xlr3-f", s, "in")).etat, "ok");
    egal(CB.compatibilite(base, port("xlr3-m", s, "out"), port("xlr3-m", s, "in")).raisons, ["adaptateur"]);
  });
  test("compat : RJ45 et etherCON sans adaptateur", function(){
    egal(CB.compatibilite(base, port("rj45", ["dante"], "io"), port("ethercon", ["dante"], "io")).etat, "ok");
    egal(CB.compatibilite(base, port("ethercon", ["dante"], "io"), port("rj45", ["dante"], "io")).etat, "ok");
  });
  test("compat : niveaux sans ordre (DC 12 V vers DC 24 V) : signal", function(){
    egal(CB.compatibilite(base, port("dc-baril", ["alim-dc-12v"], "out"), port("dc-baril", ["alim-dc-24v"], "in")), { etat: "incompatible", raisons: ["signal"] });
  });
  test("compat : même signal sans ordre reste ok", function(){
    egal(CB.compatibilite(base, port("dc-baril", ["alim-dc-12v"], "out"), port("dc-baril", ["alim-dc-12v"], "in")).etat, "ok");
  });
  test("compat : débit et adaptateur cumulés, ordre stable", function(){
    egal(CB.compatibilite(base, port("bnc", ["sdi-12g"], "out"), port("hd-bnc", ["sdi-3g"], "in")), { etat: "avertissement", raisons: ["debit", "adaptateur"] });
    egal(CB.compatibilite(base, port("bnc", ["sdi-12g"], "in"), port("hdmi-a", ["hdmi-2-0"], "out")).raisons, ["sens", "famille"]);
  });
  test("compat : entrées inconnues ou nulles sans exception", function(){
    egal(CB.compatibilite(base, null, port("bnc", ["sdi-3g"], "in")).etat, "incompatible");
    egal(CB.compatibilite(base, port("bnc", ["sdi-3g"], "out"), undefined).etat, "incompatible");
    egal(CB.compatibilite(base, port("bnc", ["inconnu"], "out"), port("bnc", ["sdi-3g"], "in")), { etat: "incompatible", raisons: ["famille"] });
    egal(CB.compatibilite(null, port("x", ["sdi-3g"], "out"), port("y", ["sdi-3g"], "in")).etat, "avertissement");
  });

  // ---- R12 : 4e argument facultatif = signal réellement transporté ----
  test("compat : signal transporté (4e argument)", function(){
    const src = port("bnc", ["sdi-3g", "sdi-12g"], "out"), dst = port("bnc", ["sdi-3g"], "in");
    egal(CB.compatibilite(base, src, dst), { etat: "ok", raisons: [] }, "sans signal : listes de capacités");
    egal(CB.compatibilite(base, src, dst, "sdi-12g"), { etat: "avertissement", raisons: ["debit"] });
    egal(CB.compatibilite(base, src, dst, "sdi-3g"), { etat: "ok", raisons: [] });
    egal(CB.compatibilite(base, src, dst, undefined), { etat: "ok", raisons: [] }, "undefined = sans signal");
    egal(CB.compatibilite(base, src, port("hdmi-a", ["hdmi-2-0"], "in"), "sdi-3g"), { etat: "incompatible", raisons: ["famille"] });
    egal(CB.compatibilite(base, port("bnc", ["sdi-3g"], "out"), port("bnc", ["sdi-12g"], "in"), "sdi-12g"), { etat: "incompatible", raisons: ["signal"] }, "la source ne porte pas ce signal");
    egal(CB.compatibilite(base, src, dst, "inconnu"), { etat: "incompatible", raisons: ["signal"] });
    egal(CB.compatibilite(base, port("dc-baril", ["alim-dc-12v"], "out"), port("dc-baril", ["alim-dc-24v"], "in"), "alim-dc-12v"), { etat: "incompatible", raisons: ["signal"] });
  });

  // ---- R13 : alimentation = capacité de la source contre demande de la destination ; câble du catalogue ----
  const alim = {
    connecteurs: [
      { id: "schuko", nom: "Schuko" },
      { id: "iec-c13", nom: "C13", accepte: ["iec-c14"] }, { id: "iec-c14", nom: "C14", accepte: ["iec-c13"] },
      { id: "p17-16a-tri", nom: "P17 16 A tri" }, { id: "p17-32a-tri", nom: "P17 32 A tri" },
      { id: "bnc", nom: "BNC" }, { id: "hd-bnc", nom: "HD-BNC" }
    ],
    signaux: [
      { id: "alim-230-10a", nom: "10 A", famille: "alim-230", niveau: 10 },
      { id: "alim-230-16a", nom: "16 A", famille: "alim-230", niveau: 16 },
      { id: "alim-400-16a-tri", nom: "16 A tri", famille: "alim-230", niveau: 0 },
      { id: "alim-400-32a-tri", nom: "32 A tri", famille: "alim-230", niveau: 0 },
      { id: "sdi-3g", nom: "3G", famille: "sdi", niveau: 3 }
    ],
    categories: [], appareils: [],
    cables: [
      { id: "iec-c13-schuko-2m", nom: "C13 / Schuko", connecteurA: "schuko", connecteurB: "iec-c13", longueur: 2, signaux: ["alim-230-10a"] },
      { id: "bnc-hdbnc", nom: "BNC / HD-BNC", connecteurA: "bnc", connecteurB: "hd-bnc", longueur: 1, signaux: ["sdi-3g"] }
    ]
  };
  test("compat : alimentation, capacité contre demande", function(){
    egal(CB.compatibilite(alim, port("schuko", ["alim-230-16a"], "out"), port("iec-c14", ["alim-230-10a"], "in")), { etat: "ok", raisons: [] }, "16 A vers appareil 10 A, câble C13 / Schuko");
    egal(CB.compatibilite(alim, port("schuko", ["alim-230-10a"], "out"), port("iec-c14", ["alim-230-16a"], "in")), { etat: "avertissement", raisons: ["debit"] }, "source 10 A pour une demande de 16 A");
    egal(CB.compatibilite(alim, port("schuko", ["alim-230-16a"], "out"), port("iec-c14", ["alim-230-10a"], "in"), "alim-230-16a"), { etat: "ok", raisons: [] });
    egal(CB.compatibilite(alim, port("p17-16a-tri", ["alim-400-16a-tri"], "out"), port("p17-32a-tri", ["alim-400-32a-tri"], "in")), { etat: "incompatible", raisons: ["signal"] }, "16 A tri / 32 A tri inchangé");
    egal(CB.compatibilite(alim, port("p17-32a-tri", ["alim-400-32a-tri"], "out"), port("p17-16a-tri", ["alim-400-16a-tri"], "in")), { etat: "incompatible", raisons: ["signal"] });
    const sansCable = Object.assign({}, alim, { cables: [] });
    egal(CB.compatibilite(sansCable, port("schuko", ["alim-230-16a"], "out"), port("iec-c14", ["alim-230-10a"], "in")).raisons, ["adaptateur"], "sans câble du catalogue : adaptateur");
  });
  test("compat : le câble du catalogue ne lève l'adaptateur que pour l'alimentation", function(){
    egal(CB.compatibilite(alim, port("bnc", ["sdi-3g"], "out"), port("hd-bnc", ["sdi-3g"], "in")).raisons, ["adaptateur"]);
  });

  // ---- R14 : extrémité de câble = fiche montée sur le câble ----
  test("cablesEntre", function(){
    egal(CB.cablesEntre(alim, "schuko", "iec-c14").map(c => c.id), ["iec-c13-schuko-2m"]);
    egal(CB.cablesEntre(alim, "iec-c14", "schuko").map(c => c.id), ["iec-c13-schuko-2m"], "dans les deux sens");
    egal(CB.cablesEntre(alim, "schuko", "iec-c13"), [], "la fiche C13 ne se branche pas dans une prise C13");
    egal(CB.cablesEntre(alim, "bnc", "hd-bnc").map(c => c.id), ["bnc-hdbnc"]);
    egal(CB.cablesEntre(null, "bnc", "bnc"), []);
    vrai(CB.brancheSur(alim, "iec-c13", "iec-c14") && CB.brancheSur(alim, "schuko", "schuko") && !CB.brancheSur(alim, "iec-c14", "iec-c14"));
  });
})();

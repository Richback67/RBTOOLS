"use strict";
// Noms anglais des données fournies (catégories, connecteurs, signaux, câbles, ports, racks). Chargé après les données :
// ne change rien en français. Les identifiants ne changent jamais, donc les projets passent d'une langue à l'autre.
// CB.NOMS_FR : nom anglais -> nom français, pour que l'import d'un tableau reconnaisse les deux langues.
(function(){
  const CATEGORIES = {
    "Caméra": "Camera", "Mélangeur vidéo": "Video switcher", "Enregistreur / lecteur vidéo": "Video recorder / player", "Convertisseur vidéo": "Video converter",
    "Distributeur / amplificateur vidéo": "Video distribution amplifier", "Matrice vidéo": "Video router (matrix)", "Moniteur / écran": "Monitor / display", "Vidéoprojecteur": "Video projector",
    "Serveur média": "Media server", "Processeur LED / scaler": "LED processor / scaler", "Encodeur / décodeur vidéo": "Video encoder / decoder", "Console de mixage audio": "Audio mixing console",
    "Stage box / rack d'entrées": "Stage box / input rack", "Processeur audio": "Audio processor", "Amplificateur": "Amplifier", "Enceinte": "Loudspeaker", "Micro / système HF": "Microphone / wireless system",
    "Interface audio": "Audio interface", "Switch réseau": "Network switch", "Routeur": "Router", "Point d'accès Wi-Fi": "Wi-Fi access point", "Poste intercom / beltpack": "Intercom station / beltpack",
    "Station / matrice intercom": "Intercom base station / matrix", "Interface intercom": "Intercom interface", "Projecteur / lyre": "Lighting fixture / moving head", "Console lumière": "Lighting console",
    "Gradateur": "Dimmer", "Nœud DMX / Art-Net / splitter": "DMX / Art-Net node / splitter", "Distribution électrique": "Power distribution", "Onduleur": "UPS", "Bloc d'alimentation": "Power supply unit",
    "Contrôleur / surface de contrôle": "Controller / control surface", "Générateur de synchro / timecode": "Sync / timecode generator", "Interface GPIO / série": "GPIO / serial interface"
  };
  // Remplacements dans l'ordre : expressions entières d'abord, mots isolés ensuite.
  const MOTS = [
    ["fibre hybride caméra", "camera hybrid fibre"], ["Fibre hybride SMPTE 311M (caméra)", "SMPTE 311M hybrid fibre (camera)"], [/\bhybride\b/g, "hybrid"],
    [/Fibre LC duplex monomode/g, "Single-mode fibre LC duplex"], [/Fibre LC duplex multimode/g, "Multimode fibre LC duplex"], [/Fibre monomode/g, "Single-mode fibre"], [/Fibre multimode/g, "Multimode fibre"],
    [/\bmonomode\b/g, "single-mode"], [/opticalCON (DUO|QUAD) \((\d) fibres LC\)/g, "opticalCON $1 ($2 LC fibres)"], 
    [/\(embase d'entrée, type A\)/g, "(inlet, type A)"], [/\(embase de sortie, type B\)/g, "(outlet, type B)"],
    [/powerCON bleu, fiche de câble \((\w+), se branche sur l'embase bleue\)/g, "powerCON blue, cable connector ($1, mates with the blue inlet)"],
    [/powerCON gris, fiche de câble \((\w+), se branche sur l'embase grise\)/g, "powerCON grey, cable connector ($1, mates with the grey outlet)"],
    [/powerCON bleu/g, "powerCON blue"], [/powerCON gris/g, "powerCON grey"], [/gris \/ bleu \(liaison\)/g, "grey / blue (link)"], [/grey \/ bleu \(liaison\)/g, "grey / blue (link)"],
    [/\(prise femelle\)/g, "(female outlet)"], [/\(embase mâle\)/g, "(male inlet)"], [/\bmâle\b/g, "male"], [/\bfemelle\b/g, "female"],
    [/monophasé/g, "single-phase"], [/triphasé/g, "three-phase"], [/\(2P\+T\)/g, "(2P+E)"], [/\(3P\+N\+T\)/g, "(3P+N+E)"], [/^P17 /g, "CEE (P17) "], [/ P17 /g, " CEE "],
    [/Alimentation DC à verrouillage/g, "Locking DC power"], [/Alimentation DC jack baril/g, "DC barrel jack"], [/\(alimentation DC\)/g, "(DC power)"], [/Alimentation secteur/g, "Mains power"], [/Alimentation DC/g, "DC power"],
    [/Alimentation (\d)/g, "Power $1"], [/\bAlimentation\b/g, "Power"], [/\(alimentation\)/g, "(power)"], [/USB-A \(alim\. appareil externe\)/g, "USB-A (external device power)"],
    [/\(jack baril verrouillé\)/g, "(locking barrel jack)"], [/\(jack verrouillable/g, "(locking jack"], [/socket verrouillable/g, "locking socket"],
    [/RJ12 \(6P6C, télécommande RS-422\)/g, "RJ12 (6P6C, RS-422 remote)"], [/PCI Express \(carte\)/g, "PCI Express (card)"], [/Euroblock \(bornier à vis enfichable\)/g, "Euroblock (pluggable screw terminal)"],
    [/Bornier à vis \(barrier strip\)/g, "Screw terminal (barrier strip)"], [/\(bornier\)/g, "(terminal block)"], [/\(casque intercom\)/g, "(intercom headset)"], [/(\d+) broches/g, "$1-pin"], [/\(optique\)/g, "(optical)"],
    [/\boptique\b/g, "optical"], [/S\/PDIF coaxial/g, "Coaxial S/PDIF"], [/\(RGB analogique\)/g, "(analogue RGB)"], [/\(analogique\)/g, "(analogue)"],
    [/Micro \(niveau micro, symétrique\)/g, "Mic (mic level, balanced)"], [/Ligne symétrique/g, "Balanced line"], [/Ligne asymétrique/g, "Unbalanced line"], [/Haut-parleur \(niveau enceinte\)/g, "Loudspeaker (speaker level)"],
    [/\(symétrique\)/g, "(balanced)"], [/Casque \/ Micro/g, "Headphones / Mic"], [/\bCasque\b/g, "Headphones"], [/\(monitoring personnel\)/g, "(personal monitoring)"], [/\(DMX bidirectionnel\)/g, "(bidirectional DMX)"],
    [/Intercom (\d) fils/g, "$1-wire intercom"], [/\(contacts secs\)/g, "(dry contacts)"], [/\(vidéo\)/g, "(video)"], [/\(série\)/g, "(serial)"], [/DB9 série/g, "DB9 serial"],
    [/DMX adaptateur/g, "DMX adapter"], [/DMX câble/g, "DMX cable"], [/Jack 6,35/g, "6.35 mm jack"], [/Mini-jack 3,5/g, "3.5 mm mini-jack"],
    [/\(panneau\)/g, "(panel)"], [/\(contrôle\)/g, "(control)"], [/\(liaison\)/g, "(link)"], [/\(stockage\)/g, "(storage)"], [/\(avant\)/g, "(front)"], [/Audio In stéréo/g, "Stereo Audio In"], [/Talkback tiers/g, "Third-party Talkback"],
    [/iPad \/ mémoire/g, "iPad / storage"], [/connecteur non précisé/g, "connector not specified"], [/adaptateur externe/g, "external adapter"], [/contact de terre/g, "earth contact"], [/mono supposé/g, "assumed single-phase"],
    [/supposé/g, "assumed"], [/\bbleu\b/g, "blue"], [/(\d),(\d)/g, "$1.$2"]
  ];
  const RACKS = [[/Meuble de régie/g, "Control room desk"], [/Coffret mural/g, "Wall cabinet"], [/\bCoffret\b/g, "Cabinet"], [/\bBaie\b/g, "Rack cabinet"], [/\(roulettes\)/g, "(castors)"], [/^Générique /, "Generic "]];
  const remplacer = (nom, regles) => regles.reduce((s, [a, b]) => typeof a === "string" ? s.split(a).join(b) : s.replace(a, b), nom);
  const CB = window.CB = window.CB || {};
  CB.enAnglais = (type, nom) => type === "categories" ? CATEGORIES[nom] || nom : remplacer(nom, type === "racks" ? RACKS : MOTS);
  CB.NOMS_FR = new Map();
  CB.traduireOrigine = function(o){
    const changer = (type, e) => { const n = CB.enAnglais(type, e.nom); if(n !== e.nom){ CB.NOMS_FR.set(n, e.nom); e.nom = n; } };
    for(const t of ["categories", "connecteurs", "signaux", "cables", "racks"]) for(const e of o[t] || []) changer(t, e);
    for(const a of o.appareils || []){ if(a.marque === "Générique") a.marque = "Generic"; for(const p of a.ports || []) changer("ports", p); }
    for(const r of o.racks || []) if(r.marque === "Générique") r.marque = "Generic";
    return o;
  };
  if(CB.LANG === "en" && window.CB_ORIGINE) CB.traduireOrigine(window.CB_ORIGINE);
})();

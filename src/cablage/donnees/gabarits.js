"use strict";
// Encombrement en baie des équipements fournis : hauteur en U, largeur et profondeur en mm, poids en kg.
// Chargé après les fichiers d'appareils : complète leurs fiches (une valeur déjà donnée par la fiche est gardée si elle n'est pas nulle).
// `u` = 0 ou absent : RBWire demande la hauteur en plaçant l'appareil. Trois provenances :
//  - page constructeur lue (Blackmagic « techspecs », Luminex) ; fractions de rack : 1/2 = 220 mm, 1/3 = 147 mm, 2/3 = 295 mm ;
//  - bibliothèque publique NetBox devicetype-library (CC0) : ATEM 1 M/E (poids), Cisco, Netgear, Ubiquiti ;
//  - A_VERIFIER : hauteur d'usage, non relue sur une page constructeur (champ `uAVerifier` de la fiche).
(function(){
  const DEMI = 220, TIERS = 147, DEUX_TIERS = 295;
  const b = "blackmagic.";
  const SUR = {
    [b + "videohub-10x10-12g"]: [1], [b + "videohub-20x20-12g"]: [1], [b + "videohub-40x40-12g"]: [2], [b + "videohub-80x80-12g"]: [4], [b + "videohub-120x120-12g"]: [6],
    [b + "smart-videohub-cleanswitch-12x12"]: [1, 0, 152], [b + "videohub-smart-control-pro"]: [1, 0, 76], [b + "videohub-master-control-pro"]: [1, 0, 76],
    [b + "atem-4-m-e-constellation-4k-plus"]: [4], [b + "atem-4-m-e-constellation-4k"]: [2], [b + "atem-2-m-e-constellation-4k"]: [1], [b + "atem-1-m-e-constellation-4k"]: [1, DEUX_TIERS, 0, 1.87],
    [b + "atem-4-m-e-constellation-hd"]: [2], [b + "atem-2-m-e-constellation-hd"]: [1], [b + "atem-1-m-e-constellation-hd"]: [1, DEUX_TIERS, 0, 1.87],
    [b + "hyperdeck-studio-4k-pro"]: [1], [b + "hyperdeck-studio-hd-pro"]: [1], [b + "hyperdeck-studio-hd-plus"]: [1, DEMI], [b + "hyperdeck-studio-hd-mini"]: [1, TIERS],
    [b + "hyperdeck-extreme-8k-hdr"]: [3, DEMI], [b + "hyperdeck-extreme-4k-hdr"]: [3, DEMI], [b + "hyperdeck-extreme-control"]: [3, DEMI], [b + "multiview-16"]: [1, 0, 152],
    "luminex.gigacore-16i": [1, 220, 296, 2.4], "luminex.gigacore-30i": [1, 0, 309, 4.56],
    "cisco.cbs350-24p-4g": [1], "cisco.cbs350-48p-4g": [1, 0, 0, 5.43], "cisco.cbs350-24t-4g": [1], "netgear.m4250-26g4xf-poe-plus": [1, 0, 0, 6.8],
    "ubiquiti.usw-pro-24-poe": [1, 0, 285, 4.4], "ubiquiti.usw-pro-24": [1, 0, 285, 3.58], "ubiquiti.usw-pro-max-24-poe": [1, 0, 325, 5.22], "ubiquiti.usw-pro-hd-24-poe": [1, 0, 400, 6.3]
  };
  const A_VERIFIER = {
    1: ["ubiquiti.dream-machine-pro", "netgear.m4250-26g4f-poe-plus", "netgear.m4250-26g4f-poe-plus-plus", "netgear.m4250-40g8f-poe-plus", "netgear.m4250-40g8xf-poe-plus",
      "netgear.m4250-40g8xf-poe-plus-plus", "netgear.m4250-12m2xf", "netgear.m4250-16xf", "aja.kumo-1616-12g", "aja.kumo-1616", "aja.fs2", "aja.fs4", "aja.ki-pro-rack",
      "yamaha.mtx3", "yamaha.mtx5-d", "yamaha.mrx7-d", "midas.m32c", "clearcom.freespeak-ii-base-ii", "clearcom.hms-4x", "sennheiser.ew-dx-em-4-dante",
      "shure.ulxd4d", "shure.ulxd4q", "shure.ad4d", "shure.ad4q", "luminex.luminode-12", "novastar.mctrl660", "novastar.mctrl660-pro", "eaton.5p1550gr-l"],
    2: ["aja.kumo-3232-12g", "aja.kumo-3232", "yamaha.px10", "yamaha.px8", "yamaha.px5", "yamaha.px3", "yamaha.xmv4280-d", "yamaha.xmv4280", "yamaha.xmv4140-d", "yamaha.xmv4140",
      "yamaha.rsio64-d", "midas.dl16", "db.d80", "db.d40", "l-acoustics.la12x", "l-acoustics.la4x", "l-acoustics.la7-16", "novastar.mctrl4k"],
    3: ["yamaha.rio1608-d2", "yamaha.rio1608-d3", "yamaha.tio1608-d2", "yamaha.tf-rack", "midas.dl32"],
    4: ["aja.kumo-6464-12g", "aja.kumo-6464"],
    5: ["yamaha.rio3224-d2", "yamaha.rio3224-d3"]
  };
  const DEMI_A_VERIFIER = ["shure.ulxd4", "shure.qlxd4", "sennheiser.ew-dx-em-2", "sennheiser.ew-dx-em-2-dante", "sennheiser.ew-d-em"];
  const parId = new Map(((window.CB_ORIGINE || {}).appareils || []).map(a => [a.id, a]));
  const inconnus = [];
  const poser = (id, u, largeur, profondeur, poids, aVerifier) => {
    const a = parId.get(id);
    if(!a){ inconnus.push(id); return; }
    for(const [k, v] of Object.entries({ u, largeur, profondeur, poids })) if(v && !a[k]) a[k] = v;
    if(aVerifier) a.uAVerifier = true;
  };
  for(const id of Object.keys(SUR)) poser(id, ...SUR[id]);
  for(const u of Object.keys(A_VERIFIER)) for(const id of A_VERIFIER[u]) poser(id, Number(u), 0, 0, 0, true);
  for(const id of DEMI_A_VERIFIER) poser(id, 1, DEMI, 0, 0, true);
  window.CB_GABARITS_INCONNUS = inconnus;   // contrôlé par les tests : toujours vide
})();

"use strict";
// Modèles de racks (baies) fournis. Chargé après references.js (qui crée CB_ORIGINE).
// Dimensions en mm, poids en kg. `norme` : largeur normalisée (voir CB.NORMES_RACK dans base.js) ; `arriere` : montants
// arrière (équipements montables par l'arrière). Une dimension absente n'est pas donnée par la source : RBWire la déduit.
// `verifie` vaut false pour les modèles génériques et quand la source donne des valeurs incomplètes ou contradictoires.
(function(){
  window.CB_ORIGINE = window.CB_ORIGINE || {};
  const racks = CB_ORIGINE.racks = CB_ORIGINE.racks || [];
  const add = (id, marque, modele, genre, norme, u, largeur, hauteur, profondeur, profondeurUtile, arriere, poids, chargeMax, source, verifie) => {
    const r = { id, nom: (marque + " " + modele).trim(), marque, genre, norme, u };
    for(const [k, v] of Object.entries({ largeur, hauteur, profondeur, profondeurUtile })) if(v) r[k] = v;
    r.arriere = !!arriere;
    if(poids) r.poids = poids;
    if(chargeMax) r.chargeMax = chargeMax;
    if(source) r.source = source;
    r.verifie = verifie;
    racks.push(r);
  };

  // ---- Racks génériques : à ajuster aux vôtres (dupliquer, puis modifier) ------------------------
  const G = "Générique";
  for(const u of [2, 4, 6, 8, 10, 12, 14, 16, 18, 20])
    add("generique-flight-" + u + "u", G, "Flight-case 19\" " + u + "U", "flight", "19p", u, 560, Math.round(u * 44.45 + 70), 600, 480, true, null, null, null, false);
  for(const u of [4, 10, 13, 16]) add("generique-regie-" + u + "u", G, "Meuble de régie 19\" " + u + "U", "meuble", "19p", u, 560, Math.round(u * 44.45 + 60), 600, 500, true, null, null, null, false);
  for(const u of [6, 9, 12, 15]) add("generique-mural-" + u + "u", G, "Coffret mural 19\" " + u + "U", "mural", "19p", u, 600, Math.round(u * 44.45 + 100), 450, 400, false, null, null, null, false);
  for(const u of [12, 24, 42, 47]) add("generique-baie-" + u + "u", G, "Baie 19\" " + u + "U 600 × 800", "baie", "19p", u, 600, Math.round(u * 44.45 + 150), 800, 700, true, null, null, null, false);
  add("generique-etsi-40", G, "Baie ETSI 21\" (40 × 25 mm)", "baie", "etsi", 40, 600, 1150, 600, 500, true, null, null, null, false);
  add("generique-ocp-42", G, "Baie Open Rack 21\" 42 OU", "baie", "ocp", 42, 600, 2200, 1070, 800, false, null, null, null, false);
  for(const u of [4, 6, 9]) add("generique-10p-" + u + "u", G, "Coffret 10\" " + u + "U", "mural", "10p", u, 312, Math.round(u * 44.45 + 60), 300, 240, false, null, null, null, false);

  // ---- Flight-cases et racks de transport ---------------------------------------------------------
  // Flyht Pro : pages Thomann. 2U, 4U, 6U : la page donne deux cotes extérieures différentes (verifie:false).
  const TH = "https://www.thomann.fr/";
  const fl = (id, modele, u, l, h, p, utile, ar, poids, page, ok) => add("flyht-pro-" + id, "Flyht Pro", modele, "flight", "19p", u, l, h, p, utile, ar, poids, null, page.startsWith("http") ? page : TH + page, ok);
  fl("2u-double-door", "Rack 2U Double Door", 2, 515, 115, 518, 450, false, 7, "flyht_pro_rack_2u_double_door.htm", false);
  fl("4u-double-door", "Rack 4U Double Door", 4, 535, 225, 590, 475, false, 10, "flyht_pro_rack_4u_double_door.htm", false);
  fl("5u-double-door-profi", "Rack 5U Double Door Profi", 5, 545, 284, 640, 490, true, 12, "flyht_pro_case_5u_double_door_profi.htm", true);
  fl("6u-double-door", "Rack 6U Double Door", 6, 515, 286, 518, 500, false, 12, "flyht_pro_rack_6u_double_door.htm", false);
  fl("8u-double-door-profi", "Rack 8U Double Door Profi", 8, 540, 410, 670, 520, true, 14, "flyht_pro_rack_8u_double_door_profi.htm", true);
  fl("12u-double-door", "Rack 12U Double Door", 12, 535, 585, 590, 485, true, 16, "https://thomannmusic.com/flyht_pro_rack_12u_double_door.htm", true);
  fl("12u-live-45-wheels", "Rack 12U Live 45 (roulettes)", 12, 530, 720, 580, 450, false, 20.48, "flyht_pro_rack_12u_live_45_wheels.htm", true);
  fl("12u-slide-shock-mount", "Rack 12U Slide Shock Mount", 12, 635, 674, 608, 500, true, 44, "flyht_pro_rack_12u_slide_shock_mount.htm", false);
  // SKB Shallow Roto : cotes de revendeurs (profondeur de rail à rail).
  add("skb-1skb-r4s", "SKB", "1SKB-R4S 4U", "flight", "19p", 4, 569, 231, 412, 272, true, 5.8, null, "https://www.woodbrass.com/en-es/19-inches-abs-rack-skb-1skb-r4s-p223483.html", false);
  add("skb-1skb-r6s", "SKB", "1SKB-R6S 6U", "flight", "19p", 6, 569, 320, 412, 272, true, 7.9, null, "https://www.bhphotovideo.com/c/product/1030300-REG/skb_1skb_r6s_6u_roto_shallow_rack.html", false);

  // ---- Racks 10 pouces ----------------------------------------------------------------------------
  const D10 = "https://computingforgeeks.com/best-10-inch-rack/";   // tableau comparatif (cotes avec poignées pour le T1)
  add("deskpi-rackmate-t0", "DeskPi", "RackMate T0", "ouvert", "10p", 4, 281, 274, 200, 200, true, null, null, D10, false);
  add("deskpi-rackmate-t1", "DeskPi", "RackMate T1", "ouvert", "10p", 8, 281, 451, 200, 200, true, null, null, D10, false);
  add("deskpi-rackmate-t1-plus", "DeskPi", "RackMate T1 Plus", "ouvert", "10p", 8, 281, 418, 260, 260, true, null, null, D10, false);
  add("deskpi-rackmate-t2", "DeskPi", "RackMate T2", "ouvert", "10p", 12, 281, 596, 260, 260, true, null, null, D10, false);
  add("digitus-dn-10-06u-b", "Digitus", "DN-10-06U-B", "mural", "10p", 6, 312, 330, 300, 240, false, null, 30, D10, false);

  // ---- Baies, châssis ouverts et coffrets du commerce ----------------------------------------------
  // Source : bibliothèque publique « devicetype-library » de NetBox (licence CC0, domaine public), dossier rack-types.
  // Pouces et livres convertis. [id, marque, modèle, genre, norme, U, largeur, hauteur, profondeur, profondeur utile,
  // montants arrière, poids, charge maximale, fiche]. Cotes impossibles de la source (plus petites que le contenu) retirées.
  const NB = "https://github.com/netbox-community/devicetype-library/blob/master/rack-types/";
  for(const [id, marque, modele, genre, norme, u, l, h, p, utile, ar, poids, charge, fiche] of [
    ["apc-ar1300", "APC", "AR1300", "baie", "19p", 42, 600, 1991, 1070, 914, 1, 125.1, 1020, "APC/AR1300"],
    ["apc-ar3100", "APC", "AR3100", "baie", "19p", 42, null, 1991, 1070, null, 1, 125, 1701, "APC/AR3100"],
    ["apc-ar3107", "APC", "AR3107", "baie", "19p", 48, 600, null, 1070, 710, 1, 138.2, 1022, "APC/AR3107"],
    ["apc-ar3150", "APC", "AR3150", "baie", "19p", 42, 750, 1991, 1070, null, 1, 156, 1701, "APC/AR3150"],
    ["apc-ar3157", "APC", "AR3157", "baie", "19p", 48, 750, null, 1070, 710, 1, 169.1, 1022, "APC/AR3157"],
    ["apc-ar3300", "APC", "AR3300", "baie", "19p", 42, null, 1991, 1200, null, 1, 134.1, 1701, "APC/AR3300"],
    ["apc-ar3350", "APC", "AR3350", "baie", "19p", 42, 750, null, 1200, 1048, 1, 161.4, 1020, "APC/AR3350"],
    ["apc-ar3357", "APC", "AR3357", "baie", "19p", 48, 750, null, 1200, 1048, 1, 185.4, 1020, "APC/AR3357"],
    ["cmo-shtk-m-18-6-8-3aaa", "CMO", "SHTK-M-18.6.8-3AAA", "baie", "19p", 18, 600, 980, 825, 655, 1, 59.3, 700, "CMO/SHTK-M-18.6.8-3AAA"],
    ["cmo-shtk-m-42-6-10-4aaa-9005", "CMO", "SHTK-M-42.6.10-4AAA-9005", "baie", "19p", 42, 600, 2048, 1050, 850, 1, 130, 1200, "CMO/SHTK-M-42.6.10-4AAA-9005"],
    ["cmo-shtk-m-42-8-8-4aaa-9005", "CMO", "SHTK-M-42.8.8-4AAA-9005", "baie", "19p", 42, 800, 2048, 825, 655, 1, 120.1, 1200, "CMO/SHTK-M-42.8.8-4AAA-9005"],
    ["cmo-shtv-1-12-7-6-43aa-t1", "CMO", "SHTV-1-12.7.6-43AA-T1", "baie", "19p", 12, 745, 775, 645, 520, 1, 90, 950, "CMO/SHTV-1-12.7.6-43AA-T1"],
    ["cmo-stk-s-33-2-1000", "CMO", "STK-S-33.2.1000", "ouvert", "19p", 33, 560, 1580, 1280, 1000, 1, 30, 380, "CMO/STK-S-33.2.1000"],
    ["cmo-stk-s-33-2-750", "CMO", "STK-S-33.2.750", "ouvert", "19p", 33, 560, 1580, 1035, 750, 1, 25, 320, "CMO/STK-S-33.2.750"],
    ["cmo-stk-s-38-2-1000", "CMO", "STK-S-38.2.1000", "ouvert", "19p", 38, 560, 1803, 1208, 1000, 1, 32, 420, "CMO/STK-S-38.2.1000"],
    ["cmo-stk-s-38-2-750", "CMO", "STK-S-38.2.750", "ouvert", "19p", 38, 560, 1803, 1035, 750, 1, 27, 350, "CMO/STK-S-38.2.750"],
    ["cmo-stk-s-42-2-1000", "CMO", "STK-S-42.2.1000", "ouvert", "19p", 42, 560, 1980, 1280, 1000, 1, 34.5, 450, "CMO/STK-S-42.2.1000"],
    ["cmo-stk-s-42-2-750", "CMO", "STK-S-42.2.750", "ouvert", "19p", 42, 560, 1980, 1035, 750, 1, 29, 400, "CMO/STK-S-42.2.750"],
    ["cmo-stk-s-45-2-1000", "CMO", "STK-S-45.2.1000", "ouvert", "19p", 45, 560, 2115, 1280, 1000, 1, 36, 480, "CMO/STK-S-45.2.1000"],
    ["cmo-stk-s-45-2-750", "CMO", "STK-S-45.2.750", "ouvert", "19p", 45, 560, 2115, 1035, 750, 1, 34, 430, "CMO/STK-S-45.2.750"],
    ["cabeus-sh-05f-18u60-45-bk", "Cabeus", "SH-05F-18U60-45-BK", "mural", "19p", 18, 600, null, 450, 300, 0, 30, 60, "Cabeus/SH-05F-18U60-45-BK"],
    ["conteg-ri7-15-60-100", "Conteg", "Ri7-15-60/100", "baie", "19p", 15, 600, 778, 1000, 990, 1, 65, null, "Conteg/RI7-15-60-100"],
    ["conteg-ri7-15-60-60", "Conteg", "Ri7-15-60/60", "baie", "19p", 15, 600, 778, 600, 590, 1, 43, null, "Conteg/RI7-15-60-60"],
    ["conteg-ri7-15-60-80", "Conteg", "Ri7-15-60/80", "baie", "19p", 15, 600, 778, 800, 790, 1, 54, null, "Conteg/RI7-15-60-80"],
    ["conteg-ri7-15-80-100", "Conteg", "Ri7-15-80/100", "baie", "19p", 15, 800, 778, 1000, 990, 1, 74, null, "Conteg/RI7-15-80-100"],
    ["conteg-ri7-15-80-80", "Conteg", "Ri7-15-80/80", "baie", "19p", 15, 800, 778, 800, 790, 1, 65, null, "Conteg/RI7-15-80-80"],
    ["conteg-ri7-21-60-100", "Conteg", "Ri7-21-60/100", "baie", "19p", 21, 600, 1045, 1000, 990, 1, 70, null, "Conteg/RI7-21-60-100"],
    ["conteg-ri7-21-60-60", "Conteg", "Ri7-21-60/60", "baie", "19p", 21, 600, 1045, 600, 590, 1, 52, null, "Conteg/RI7-21-60-60"],
    ["conteg-ri7-21-60-80", "Conteg", "Ri7-21-60/80", "baie", "19p", 21, 600, 1045, 800, 790, 1, 61, null, "Conteg/RI7-21-60-80"],
    ["conteg-ri7-21-80-100", "Conteg", "Ri7-21-80/100", "baie", "19p", 21, 800, 1045, 1000, 990, 1, 82, null, "Conteg/RI7-21-80-100"],
    ["conteg-ri7-21-80-80", "Conteg", "Ri7-21-80/80", "baie", "19p", 21, 800, 1045, 800, 790, 1, 73, null, "Conteg/RI7-21-80-80"],
    ["conteg-ri7-27-60-100", "Conteg", "Ri7-27-60/100", "baie", "19p", 27, 600, 1311, 1000, 990, 1, 77, null, "Conteg/RI7-27-60-100"],
    ["conteg-ri7-27-60-60", "Conteg", "Ri7-27-60/60", "baie", "19p", 27, 600, 1311, 600, 590, 1, 61, null, "Conteg/RI7-27-60-60"],
    ["conteg-ri7-27-60-80", "Conteg", "Ri7-27-60/80", "baie", "19p", 27, 600, 1311, 800, 790, 1, 70, null, "Conteg/RI7-27-60-80"],
    ["conteg-ri7-27-80-100", "Conteg", "Ri7-27-80/100", "baie", "19p", 27, 800, 1311, 1000, 990, 1, 90, null, "Conteg/RI7-27-80-100"],
    ["conteg-ri7-27-80-80", "Conteg", "Ri7-27-80/80", "baie", "19p", 27, 800, 1311, 800, 790, 1, 84, null, "Conteg/RI7-27-80-80"],
    ["conteg-ri7-42-60-100", "Conteg", "Ri7-42-60/100", "baie", "19p", 42, 600, 1978, 1000, 990, 1, 108, null, "Conteg/RI7-42-60-100"],
    ["conteg-ri7-42-60-120", "Conteg", "Ri7-42-60/120", "baie", "19p", 42, 600, 1978, 1200, 1190, 1, 116, null, "Conteg/RI7-42-60-120"],
    ["conteg-ri7-42-60-60", "Conteg", "Ri7-42-60/60", "baie", "19p", 42, 600, 1978, 600, 590, 1, 83, null, "Conteg/RI7-42-60-60"],
    ["conteg-ri7-42-60-80", "Conteg", "Ri7-42-60/80", "baie", "19p", 42, 600, 1978, 800, 790, 1, 94, null, "Conteg/RI7-42-60-80"],
    ["conteg-ri7-42-80-100", "Conteg", "Ri7-42-80/100", "baie", "19p", 42, 800, 1978, 1000, 990, 1, 125, null, "Conteg/RI7-42-80-100"],
    ["conteg-ri7-42-80-80", "Conteg", "Ri7-42-80/80", "baie", "19p", 42, 800, 1978, 800, 790, 1, 116, null, "Conteg/RI7-42-80-80"],
    ["conteg-ri7-45-60-100", "Conteg", "Ri7-45-60/100", "baie", "19p", 45, 600, 2111, 1000, 990, 1, 115, null, "Conteg/RI7-45-60-100"],
    ["conteg-ri7-45-60-120", "Conteg", "Ri7-45-60/120", "baie", "19p", 45, 600, 2111, 1200, 1190, 1, 123, null, "Conteg/RI7-45-60-120"],
    ["conteg-ri7-45-60-60", "Conteg", "Ri7-45-60/60", "baie", "19p", 45, 600, 2111, 600, 590, 1, 88, null, "Conteg/RI7-45-60-60"],
    ["conteg-ri7-45-60-80", "Conteg", "Ri7-45-60/80", "baie", "19p", 45, 600, 2111, 800, 790, 1, 100, null, "Conteg/RI7-45-60-80"],
    ["conteg-ri7-45-80-100", "Conteg", "Ri7-45-80/100", "baie", "19p", 45, 800, 2111, 1000, 990, 1, 130, null, "Conteg/RI7-45-80-100"],
    ["conteg-ri7-45-80-120", "Conteg", "Ri7-45-80/120", "baie", "19p", 45, 800, 2111, 1200, 1190, 1, 149, null, "Conteg/RI7-45-80-120"],
    ["conteg-ri7-45-80-80", "Conteg", "Ri7-45-80/80", "baie", "19p", 45, 800, 2111, 800, 790, 1, 120, null, "Conteg/RI7-45-80-80"],
    ["conteg-ri7-48-60-100", "Conteg", "Ri7-48-60/100", "baie", "19p", 48, 600, 2245, 1000, 990, 1, 120, null, "Conteg/RI7-48-60-100"],
    ["conteg-ri7-48-60-120", "Conteg", "Ri7-48-60/120", "baie", "19p", 48, 600, 2245, 1200, 1190, 1, 128, null, "Conteg/RI7-48-60-120"],
    ["conteg-ri7-48-60-60", "Conteg", "Ri7-48-60/60", "baie", "19p", 48, 600, 2245, 600, 590, 1, 95, null, "Conteg/RI7-48-60-60"],
    ["conteg-ri7-48-60-80", "Conteg", "Ri7-48-60/80", "baie", "19p", 48, 600, 2245, 800, 790, 1, 106, null, "Conteg/RI7-48-60-80"],
    ["conteg-ri7-48-80-100", "Conteg", "Ri7-48-80/100", "baie", "19p", 48, 800, 2245, 1000, 990, 1, 139, null, "Conteg/RI7-48-80-100"],
    ["conteg-ri7-48-80-120", "Conteg", "Ri7-48-80/120", "baie", "19p", 48, 800, 2245, 1200, 1190, 1, 157, null, "Conteg/RI7-48-80-120"],
    ["conteg-ri7-48-80-80", "Conteg", "Ri7-48-80/80", "baie", "19p", 48, 800, 2245, 800, 790, 1, 124, null, "Conteg/RI7-48-80-80"],
    ["conteg-ri7-42-80-120", "Conteg", "Ri7-42-80/120", "baie", "19p", 42, 800, 1978, 1200, 1190, 1, 143, null, "Conteg/rI7-42-80-120"],
    ["cooper-e46691n1nnnnpa", "Cooper", "E46691N1NNNNPA", "baie", "19p", 46, 610, null, 914, null, 1, null, null, "Cooper/E46691N1NNNNPA"],
    ["cyberpower-cr45u40001", "CyberPower", "CR45U40001", "ouvert", "19p", 45, 600, 2104, 1049, 1016, 1, 800, 36, "CyberPower/CR45U40001"],
    ["dkc-r5it4761pfb", "DKC", "R5IT4761PFB", "baie", "19p", 47, 600, 2200, 1000, null, 1, 131.1, 1500, "DKC/R5IT4761PFB"],
    ["dkc-r5it4781pfb", "DKC", "R5IT4781PFB", "baie", "19p", 47, 800, 2200, 1000, null, 1, 152.4, 1500, "DKC/R5IT4781PFB"],
    ["digitus-dn-19-07-u", "Digitus", "DN-19 07-U", "mural", "19p", 7, 600, null, null, null, 0, 18, 100, "Digitus/DN-19-07-U.yml"],
    ["digitus-dn-19-12-u", "Digitus", "DN-19 12-U", "mural", "19p", 12, 600, 643, 450, 350, 0, 26, 100, "Digitus/DN-19-12-U.yml"],
    ["digitus-dn-19-07u-i-od", "Digitus", "DN-19 07U-I-OD", "mural", "19p", 7, 600, null, null, null, 0, 31, 100, "Digitus/dn-19-07u-i-od.yml"],
    ["eaton-sr2000", "Eaton", "SR2000", "baie", "19p", 42, 600, 1973, 1000, 889, 1, 76.84, 499, "Eaton/SR2000"],
    ["eaton-sr4post", "Eaton", "SR4POST", "ouvert", "19p", 45, 513, 2141, 914, 914, 1, 24.49, 454, "Eaton/SR4POST"],
    ["hpe-10622-g2", "HPE", "10622 G2", "baie", "19p", 22, 600, 1116, 1112, 1075, 1, 78.5, 1360, "HPE/10622-G2"],
    ["hpe-10636-g2", "HPE", "10636 G2", "baie", "19p", 36, 600, 1748, 1112, 1075, 1, 116, 1360, "HPE/10636-G2"],
    ["hpe-10642-g1", "HPE", "10642 G1", "baie", "19p", 42, 600, 1999, 1008, 742, 1, 114.8, 908, "HPE/10642-G1"],
    ["hpe-10642-g2", "HPE", "10642 G2", "baie", "19p", 42, 600, 2006, 1112, 1075, 1, 127.5, 1360, "HPE/10642-G2"],
    ["hpe-10648-g2", "HPE", "10648 G2", "baie", "19p", 48, 600, 2299, 1112, 1075, 1, 141.5, 1360, "HPE/10648-G2"],
    ["hpe-10842-g1", "HPE", "10842 G1", "baie", "19p", 42, 800, 1999, 1008, 742, 1, 133.8, 908, "HPE/10842-G1"],
    ["hpe-10842-g2", "HPE", "10842 G2", "baie", "19p", 42, 800, 2006, 1112, 1075, 1, 157.1, 1360, "HPE/10842-G2"],
    ["hpe-10848-g2", "HPE", "10848 G2", "baie", "19p", 48, 800, 2299, 1112, 1075, 1, 165, 1360, "HPE/10848-G2"],
    ["hammond-dc4r44", "Hammond", "DC4R44", "baie", "19p", 44, 521, 2112, 914, 914, 1, 44.5, 907, "Hammond/DC4R44"],
    ["hammond-dnrr2377hdwb", "Hammond", "dnrr2377hdwb", "ouvert", "23p", 44, null, null, null, null, 0, null, null, "Hammond/DNRR2377HDWB"],
    ["hammond-h13045u48bk", "Hammond", "h13045u48bk", "ouvert", "19p", 45, null, null, null, null, 1, null, null, "Hammond/H13045U48BK"],
    ["hammond-rb-2p77b", "Hammond", "rb-2p77b", "ouvert", "19p", 44, null, null, null, null, 0, null, null, "Hammond/RB-2P77B"],
    ["hyperline-ttc-4266-sr-ral9004", "Hyperline", "ttc-4266-sr-ral9004", "baie", "19p", 42, 600, null, 600, 510, 1, 90.8, 800, "Hyperline/TTC-4266-SR-RAL9004"],
    ["hyperline-twb-1866-sr-ral9004", "Hyperline", "TWB-1866-SR-RAL9004", "mural", "19p", 18, 600, null, 600, 520, 0, 42, 103, "Hyperline/TWB-1866-SR-RAL9004"],
    ["koscab-kos-shts-9u55x45x50ds", "KOSCAB", "kos-shts-9u55x45x50ds", "mural", "19p", 9, 550, null, 450, 370, 0, 12, 30, "KOSCAB/kos-shts-9u55x45x50ds"],
    ["lenovo-1410hpb", "Lenovo", "1410HPB", "baie", "19p", 42, null, 2011, 1200, null, 1, 248, 1588, "Lenovo/1410HPB"],
    ["metalbox-mq426010", "MetalBox", "MQ426010", "baie", "19p", 42, 600, null, 1092, 710, 1, 135.1, 1500, "MetalBox/MQ426010"],
    ["metalbox-mq488012v2", "MetalBox", "MQ488012v2", "baie", "19p", 48, 800, null, 1200, 1010, 1, 173, 1500, "MetalBox/MQ488012v2"],
    ["minkels-nexpand-52u-800x1200", "Minkels", "Nexpand 52U 800x1200", "baie", "19p", 52, 800, 2422, 1200, 1000, 1, 170, 1500, "Minkels/Nexpand-52U-800x1200"],
    ["navepoint-00404147", "NavePoint", "00404147", "baie", "19p", 22, 592, 1118, 1018, null, 1, 26.1, 360, "NavePoint/00404147"],
    ["navepoint-00405927", "NavePoint", "00405927", "ouvert", "19p", 42, 584, 2007, 991, 813, 1, 14.97, 400, "NavePoint/00405927"],
    ["panduit-r2p", "Panduit", "R2P", "ouvert", "19p", 45, 516, 2134, 381, null, 0, null, 454, "Panduit/R2P"],
    ["panduit-r2p26", "Panduit", "R2P26", "ouvert", "19p", 13, 516, 709, 279, null, 0, null, 136, "Panduit/R2P26"],
    ["panduit-r2p48", "Panduit", "R2P48", "ouvert", "19p", 24, 516, 1219, 381, null, 0, null, 136, "Panduit/R2P48"],
    ["panduit-r2p6s", "Panduit", "R2P6S", "ouvert", "19p", 45, 516, 2134, 457, null, 0, null, 680, "Panduit/R2P6S"],
    ["panduit-r2p6s96", "Panduit", "R2P6S96", "ouvert", "19p", 52, 516, 2441, 457, null, 0, null, 680, "Panduit/R2P6S96"],
    ["panduit-r2p79", "Panduit", "R2P79", "ouvert", "19p", 42, 516, 2007, 381, null, 0, null, 454, "Panduit/R2P79"],
    ["panduit-r2p96", "Panduit", "R2P96", "ouvert", "19p", 52, 516, 2441, 381, null, 0, null, 454, "Panduit/R2P96"],
    ["panduit-r2p96wh", "Panduit", "R2P96WH", "ouvert", "19p", 52, 516, 2441, 381, null, 0, null, 454, "Panduit/R2P96WH"],
    ["panduit-r2ps", "Panduit", "R2PS", "ouvert", "19p", 45, 516, 2134, 381, null, 0, null, 454, "Panduit/R2PS"],
    ["panduit-r2pw", "Panduit", "R2PW", "ouvert", "23p", 45, 617, 2134, 381, null, 0, null, 454, "Panduit/R2PW"],
    ["panduit-r2pwh", "Panduit", "R2PWH", "ouvert", "19p", 45, 516, 2134, 381, null, 0, null, 454, "Panduit/R2PWH"],
    ["panduit-r4p", "Panduit", "R4P", "ouvert", "19p", 45, 591, 2134, 762, null, 1, 47.63, 1134, "Panduit/R4P"],
    ["panduit-r4p23", "Panduit", "R4P23", "ouvert", "19p", 45, 591, 2134, 584, null, 1, 45.81, 1134, "Panduit/R4P23"],
    ["panduit-r4p2396", "Panduit", "R4P2396", "ouvert", "19p", 52, 591, 2438, 584, null, 1, 50.35, 1134, "Panduit/R4P2396"],
    ["panduit-r4p23cn", "Panduit", "R4P23CN", "ouvert", "19p", 45, 591, 2134, 584, null, 1, 41.73, 1134, "Panduit/R4P23CN"],
    ["panduit-r4p23cn96", "Panduit", "R4P23CN96", "ouvert", "19p", 52, 591, 2438, 584, null, 1, 46.27, 1134, "Panduit/R4P23CN96"],
    ["panduit-r4p36", "Panduit", "R4P36", "ouvert", "19p", 45, 591, 2134, 914, null, 1, 49.44, 1134, "Panduit/R4P36"],
    ["panduit-r4p3696", "Panduit", "R4P3696", "ouvert", "19p", 52, 591, 2438, 914, null, 1, 54.43, 1134, "Panduit/R4P3696"],
    ["panduit-r4p3696wh", "Panduit", "R4P3696WH", "ouvert", "19p", 52, 591, 2438, 914, null, 1, 54.43, 1134, "Panduit/R4P3696WH"],
    ["panduit-r4p36cn", "Panduit", "R4P36CN", "ouvert", "19p", 45, 591, 2134, 914, 914, 1, 45.4, 1134, "Panduit/R4P36CN"],
    ["panduit-r4p36cn96", "Panduit", "R4P36CN96", "ouvert", "19p", 52, 591, 2438, 914, null, 1, 49.9, 1134, "Panduit/R4P36CN96"],
    ["panduit-r4p36cn96wh", "Panduit", "R4P36CN96WH", "ouvert", "19p", 52, 591, 2438, 914, null, 1, 49.9, 1134, "Panduit/R4P36CN96WH"],
    ["panduit-r4p36cnwh", "Panduit", "R4P36CNWH", "ouvert", "19p", 45, 591, 2134, 914, null, 1, 45.36, 1134, "Panduit/R4P36CNWH"],
    ["panduit-r4p36wh", "Panduit", "R4P36WH", "ouvert", "19p", 45, 591, 2134, 914, null, 1, 49.44, 1134, "Panduit/R4P36WH"],
    ["panduit-r4p42", "Panduit", "R4P42", "ouvert", "19p", 45, 591, 2134, 1054, null, 1, 50.8, 1134, "Panduit/R4P42"],
    ["panduit-r4p4296", "Panduit", "R4P4296", "ouvert", "19p", 52, 591, 2438, 1054, null, 1, 55.79, 1134, "Panduit/R4P4296"],
    ["panduit-r4p42cn", "Panduit", "R4P42CN", "ouvert", "19p", 45, 591, 2134, 1054, null, 1, 46.72, 1134, "Panduit/R4P42CN"],
    ["panduit-r4p42cn96", "Panduit", "R4P42CN96", "ouvert", "19p", 52, 591, 2438, 1054, null, 1, 51.26, 1134, "Panduit/R4P42CN96"],
    ["panduit-r4p42cnwh", "Panduit", "R4P42CNWH", "ouvert", "19p", 45, 591, 2134, 1054, null, 1, 46.72, 1134, "Panduit/R4P42CNWH"],
    ["panduit-r4p42wh", "Panduit", "R4P42WH", "ouvert", "19p", 45, 591, 2134, 1054, null, 1, 50.8, 1134, "Panduit/R4P42WH"],
    ["panduit-r4p79", "Panduit", "R4P79", "ouvert", "19p", 42, 591, 2007, 762, null, 1, 43.54, 1134, "Panduit/R4P79"],
    ["panduit-r4p96", "Panduit", "R4P96", "ouvert", "19p", 52, 591, 2438, 762, null, 1, 52.62, 1134, "Panduit/R4P96"],
    ["panduit-r4pcn", "Panduit", "R4PCN", "ouvert", "19p", 45, 591, 2134, 762, null, 1, 43.54, 1134, "Panduit/R4PCN"],
    ["panduit-r4pcn79", "Panduit", "R4PCN79", "ouvert", "19p", 42, 591, 2007, 762, 762, 1, 40, 1134, "Panduit/R4PCN79"],
    ["panduit-r4pcn96", "Panduit", "R4PCN96", "ouvert", "19p", 52, 591, 2438, 762, null, 1, 48.08, 1134, "Panduit/R4PCN96"],
    ["panduit-r4pcnwh", "Panduit", "R4PCNWH", "ouvert", "19p", 45, 591, 2134, 762, null, 1, 43.54, 1134, "Panduit/R4PCNWH"],
    ["panduit-r4pwh", "Panduit", "R4PWH", "ouvert", "19p", 45, 591, 2134, 762, null, 1, 47.63, 1134, "Panduit/R4PWH"],
    ["panduit-s8222b", "Panduit", "S8222B", "baie", "19p", 42, 800, 2026, 1269, 1069, 1, 14.97, 400, "Panduit/S8222B"],
    ["rittal-dk-5507-120", "Rittal", "DK 5507.120", "baie", "19p", 42, 797, 1999, 824, 545, 1, 107, 1500, "Rittal/DK-5507.120"],
    ["rittal-dk-5508-120", "Rittal", "DK 5508.120", "baie", "19p", 42, 597, 1999, 1024, 745, 1, 98.6, 1500, "Rittal/DK-5508.120"],
    ["rittal-dk-5509-120", "Rittal", "DK 5509.120", "baie", "19p", 42, 797, 1999, 1024, 745, 1, 113, 1500, "Rittal/DK-5509.120"],
    ["rittal-dk-5510-120", "Rittal", "DK 5510.120", "baie", "19p", 42, 597, 1999, 1224, 745, 1, 103.2, 1500, "Rittal/DK-5510.120"],
    ["rittal-dk-5511-120", "Rittal", "DK 5511.120", "baie", "19p", 42, 797, 1999, 1224, 745, 1, 116.6, 1500, "Rittal/DK-5511.120"],
    ["rittal-dk-5512-120", "Rittal", "DK 5512.120", "baie", "19p", 47, 797, 2199, 824, 545, 1, 111.8, 1500, "Rittal/DK-5512.120"],
    ["rittal-dk-5513-120", "Rittal", "DK 5513.120", "baie", "19p", 47, 597, 2199, 1024, 745, 1, 95.4, 1500, "Rittal/DK-5513.120"],
    ["rittal-dk-5514-120", "Rittal", "DK 5514.120", "baie", "19p", 47, 797, 2199, 1024, 745, 1, 120.2, 1500, "Rittal/DK-5514.120"],
    ["rittal-dk-5515-120", "Rittal", "DK 5515.120", "baie", "19p", 47, 597, 2199, 1224, 745, 1, 120.2, 1500, "Rittal/DK-5515.120"],
    ["rittal-dk-5516-120", "Rittal", "DK 5516.120", "baie", "19p", 47, 797, 2199, 1224, 745, 1, 124, 1500, "Rittal/DK-5516.120"],
    ["rittal-dk-5530-120", "Rittal", "DK 5530.120", "baie", "19p", 42, 597, 1999, 824, 545, 1, 93.4, 1500, "Rittal/DK-5530.120"],
    ["rittal-dk-5531-120", "Rittal", "DK 5531.120", "baie", "19p", 47, 597, 2199, 824, 545, 1, 96.2, 1500, "Rittal/DK-5531.120"],
    ["rittal-vx-it-5307124", "Rittal", "VX IT 5307.124", "baie", "19p", 42, 800, 2000, 800, 520, 1, 94.12, 800, "Rittal/VX-IT-5307.124"],
    ["rittal-vx-it-5312124", "Rittal", "VX IT 5312.124", "baie", "19p", 47, 800, 2200, 800, 520, 1, 101.2, 800, "Rittal/VX-IT-5312.124"],
    ["rittal-vx-it-5330123", "Rittal", "VX IT 5330.123", "baie", "19p", 42, 600, 2000, 800, 520, 1, 76.4, 1500, "Rittal/VX-IT-5330.123"],
    ["rittal-vx-it-5331113", "Rittal", "VX IT 5331.113", "baie", "19p", 47, 600, 2200, 800, 520, 1, 78, 1500, "Rittal/VX-IT-5331.113"],
    ["rittal-vx-it-5316-116", "Rittal", "VX IT 5316.116", "baie", "19p", 47, 800, 2200, 1200, 720, 1, null, null, "Rittal/vx-it-5316.116"],
    ["startech-4postrack12u", "Startech", "4 Post 12U", "ouvert", "19p", 12, 600, 638, null, 560, 1, 22.7, 544, "Startech/4-post-12u"],
    ["startech-4postrack42", "Startech", "4 Post 42U", "ouvert", "19p", 42, 600, null, null, 560, 1, 38.5, 360, "Startech/4-post-42u"],
    ["startech-4postrackbk", "Startech", "4POSTRACKBK", "ouvert", "19p", 42, null, 2000, 995, null, 1, 46.3, 450, "Startech/4POSTRACKBK"],
    ["startech-vertical6u", "Startech", "Vertical 6U", "mural", "19p", 6, 505, 282, 152, null, 0, 1.3, 90, "Startech/vertical-6u"],
    ["stengel-416176-00", "Stengel", "416176-00", "baie", "19p", 47, 798, 2276, 1200, null, 1, 206, 1500, "Stengel/416176-00"],
    ["stengel-416211-00", "Stengel", "416211-00", "baie", "19p", 42, 798, 2076, 1200, null, 1, 191, 1500, "Stengel/416211-00"],
    ["stengel-416213-00", "Stengel", "416213-00", "baie", "19p", 52, 798, 2521, 1200, null, 1, 223, 1500, "Stengel/416213-00"],
    ["stengel-436550-00", "Stengel", "436550-00", "baie", "19p", 45, 798, 2209, 1200, null, 1, 201, 1500, "Stengel/436550-00"],
    ["systeme-electric-ur3180", "Systeme Electric", "UR3180", "baie", "19p", 42, 800, null, 1070, 710, 1, 166, 1050, "Systeme Electric/UR3180"],
    ["tecnosteel-tx6242n1g2", "Tecnosteel", "TX6242N1G2", "baie", "19p", 42, 600, 2000, 1215, 1050, 1, 125, 1500, "Tecnosteel/TX6242N1G2"],
    ["vertiv-db6gcgsscfbxxx8", "Vertiv", "DB6GCGSSCFBXXX8", "baie", "19p", 42, 600, 1998, 1215, 954, 1, 117, 1500, "Vertiv/DB6GCGSSCFBXXX8"],
    ["vertiv-vr3300", "Vertiv", "VR3300", "baie", "19p", 42, 600, 1998, 1215, 954, 1, 137, 1360, "Vertiv/VR3300"],
    ["cbtf-wm18u-1032", "Wavenet", "CBTF-WM18U-1032", "mural", "23p", 18, 600, 903, 900, null, 0, null, null, "Wavenet/cbtf-wm18u-1032"]
  ]) add(id, marque, modele, genre, norme, u, l, h, p, utile, ar, poids, charge, NB + encodeURI(/\.yml$/.test(fiche) ? fiche : fiche + ".yaml"), !!(l && h && p));
})();

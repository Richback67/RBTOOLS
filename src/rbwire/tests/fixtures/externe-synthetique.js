"use strict";
// Projet externe synthétique (noms et adresses fictifs), à la structure réelle observée en version 43.
// window.EXTERNE_SYNTHETIQUE : version 43 complète ; window.EXTERNE_SYNTHETIQUE_V50 : autre version, champs absents ou en plus.
(function(){
  const P = (id, label, signalType, direction, extra) => Object.assign({ id, label, signalType, direction }, extra || {});
  const dev = (id, parentId, x, y, data) => ({ id, type: "device", position: { x, y }, parentId, data: Object.assign({
    deviceType: "generic", category: "Divers", templateId: "tpl-" + id, referenceUrl: "", ports: [] }, data) });
  const edge = (id, source, sourceHandle, target, targetHandle, signalType, cableId) => ({
    id, source, target, sourceHandle, targetHandle, data: { signalType, cableId }, style: {} });

  window.EXTERNE_SYNTHETIQUE = {
    version: 43,
    name: "Show synthétique",
    nodes: [
      { id: "room-1", type: "room", position: { x: 10, y: 10 }, data: { label: "Régie" }, style: { width: 800, height: 600 }, width: 800, height: 600 },
      { id: "room-2", type: "room", position: { x: 100, y: 50 }, data: { label: "Baie" }, style: { width: 300, height: 200 }, width: 300, height: 200, parentId: "room-1" },
      { id: "room-3", type: "room", position: { x: 1000, y: 0 }, data: { label: "Salle" }, width: 500, height: 400 },
      dev("device-1", "room-1", 20, 30, { label: "Grille Régie", manufacturer: "Blackmagic Design", modelNumber: "Videohub 40x40 12G",
        model: "Videohub 40x40 12G", shortName: "VH40", deviceType: "router", category: "Vidéo", powerDrawW: 90, voltage: "100-240V", heightMm: 44, widthMm: 483, depthMm: 250, weightKg: 4.5,
        ports: [
          P("p1793718562289-0-0", "SDI In 1", "sdi", "input"),
          P("p1793718562289-0-1", "SDI In 2", "sdi", "input"),
          P("p1793718562289-1-0", "SDI Out 1", "sdi", "output"),
          P("p1793718562289-1-1", "SDI Out 2", "sdi", "output")
        ] }),
      dev("device-2", "room-2", 10, 20, { label: "Grille Baie", manufacturer: "Blackmagic Design", modelNumber: "Smart Videohub 12G 40x40",
        model: "Smart Videohub 12G 40x40", ports: [ P("p1793718562290-0-0", "SDI In 1", "sdi", "input", { connectorType: "bnc" }) ] }),
      dev("device-3", "room-1", 400, 100, { label: "Mélangeur", manufacturer: "Acme Audio", modelNumber: "Mix 8", model: "Mix 8",
        ports: [
          P("p1793718562291-0-0", "SDI In 1", "sdi", "input", { section: "Entrées" }),
          P("p1793718562291-0-1", "Micro 1", "analog-audio", "input", { connectorType: "xlr-3", section: "Entrées" }),
          P("p1793718562291-1-0", "Main L", "analog-audio", "output", { connectorType: "xlr-3", section: "Sorties" }),
          P("p1793718562291-1-1", "Prog Out", "sdi", "output", { connectorType: "bnc", section: "Sorties" }),
          P("p1793718562291-2-0", "Fibre", "fiber", "bidirectional", { connectorType: "lc", multiConnect: true, addressable: true })
        ] }),
      dev("device-4", "room-2", 150, 60, { label: "Patch SDI", manufacturer: "", modelNumber: "", model: "", deviceType: "patch-panel",
        ports: [ P("p1793718562292-0-0", "1", "sdi", "passthrough", { frontConnectorType: "bnc", rearConnectorType: "bnc" }) ] }),
      dev("device-5", "room-3", 30, 40, { label: "Switch cœur", manufacturer: "Acme Net", modelNumber: "SW24", model: "SW24", deviceType: "switch", poeDrawW: 12,
        ports: [
          P("p1793718562293-0-0", "Port 1", "ethernet", "bidirectional", { connectorType: "rj45", networkConfig: { ip: "10.0.0.2", subnetMask: "255.255.255.0", gateway: "10.0.0.1" } }),
          P("p1793718562293-0-1", "Port 2", "ethernet", "bidirectional")
        ] }),
      dev("device-6", null, 1600, 20, { label: "Tally", manufacturer: "", modelNumber: "", model: "", deviceType: "custom",
        ports: [ P("p1793718562294-0-0", "Tally", "tally", "output", { connectorType: "terminal-block" }) ] }),
      { id: "note-1", type: "annotation", position: { x: 0, y: 0 }, data: { label: "Remarque" } }
    ],
    edges: [
      edge("e1", "device-1", "p1793718562289-1-0", "device-3", "p1793718562291-0-0", "sdi", "S022"),
      edge("e2", "device-3", "p1793718562291-1-1", "device-4", "p1793718562292-0-0-front", "sdi", "X-12"),
      edge("e3", "device-4", "p1793718562292-0-0-rear", "device-1", "p1793718562289-0-0", "sdi", "S023"),
      edge("e4", "device-5", "p1793718562293-0-0-out", "device-5", "p1793718562293-0-1-in", "ethernet", "N001"),
      edge("e5", "device-3", "p1793718562291-1-1", "device-2", "inexistant", "sdi", "S024"),
      edge("e6", "device-3", "p1793718562291-2-0", "device-ghost", "x", "fiber", "F001")
    ],
    customTemplates: [{ id: "tpl-x", label: "Modèle perso" }],
    ownedGear: [{ id: "g1", label: "Caméra stock" }],
    printPaperId: "arch-d", printOrientation: "landscape", printScale: 1,
    titleBlock: { showName: "Soirée test", venue: "Salle fictive", designer: "A. Auteur", engineer: "T. Technicien", date: "2026-01-15",
      drawingTitle: "Synoptique vidéo", company: "Client SA", revision: "B", logo: "", customFields: [] },
    titleBlockLayout: { rows: 2 },
    reportLayouts: { cables: { columns: ["id"] } },
    globalReportHeaderLayout: {}, globalReportFooterLayout: {},
    showCableIdLabels: true, showCustomLabels: false, showOwnedGearPane: false,
    pages: [{ id: "pg1", label: "Racks plateau", type: "rack-elevation",
      racks: [{ id: "rk1", label: "Rack 1", rackType: "desktop", heightU: 10, depthMm: 500, widthClass: "19in", position: { x: 0, y: 0 } }, { id: "rk2", label: "Rack 2", rackType: "inconnu", heightU: 4, depthMm: 600, widthClass: "19in" }],
      accessories: [{ id: "ac1", rackId: "rk1", type: "shelf", uPosition: 5, heightU: 1, face: "rear" }, { id: "ac2", rackId: "rk1", type: "drawer", uPosition: 1, heightU: 3, face: "front" }, { id: "ac3", rackId: "absent", type: "drawer", uPosition: 1, heightU: 1, face: "front" }],
      placements: [] }, { id: "pg2", label: "Patch", type: "patch-panel" }]
  };
  // deux premiers appareils du projet : un vissé à l'avant, un posé sur l'étagère arrière ; un montage sans appareil
  (function(){
    const p = window.EXTERNE_SYNTHETIQUE, d = p.nodes.filter(n => n.type === "device").map(n => n.id);
    p.pages[0].placements = [{ id: "pl1", rackId: "rk1", deviceNodeId: d[0], uPosition: 9, face: "front" },
      { id: "pl2", rackId: "rk1", deviceNodeId: d[1], uPosition: 6, face: "front", mountedOnShelfId: "ac1", shelfOffsetMm: { x: 60.95 } },
      { id: "pl3", rackId: "rk2", deviceNodeId: "device-absent", uPosition: 1, face: "front" }];
  })();

  // Autre version : pas de titleBlock ni de pages, un champ inconnu, des données minimales.
  window.EXTERNE_SYNTHETIQUE_V50 = {
    version: 50,
    name: "Futur",
    nodes: [
      { id: "room-9", type: "room", position: { x: 5, y: 5 }, data: { label: "Zone" }, width: 100, height: 80 },
      { id: "device-9", type: "device", position: { x: 1, y: 2 }, parentId: "room-9", data: { label: "Boîte", ports: [ { id: "px-1", label: "Out", signalType: "sdi", direction: "output" }, { label: "Sans id", direction: "weird" } ] } },
      { id: "device-10", type: "device", position: { x: 300, y: 2 } },
      { id: "device-11", type: "device", data: { label: "Orphelin", ports: "pas un tableau" }, parentId: "room-absent" }
    ],
    edges: [ { id: "e1", source: "device-9", target: "device-10", sourceHandle: "px-1", targetHandle: "px-2" } ],
    nouveauChampDeLaV50: { x: 1 }
  };
})();

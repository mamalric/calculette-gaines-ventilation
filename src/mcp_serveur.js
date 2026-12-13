#!/usr/bin/env node
/* Calculette Gaines de ventilation : serveur MCP local (transport stdio), sans dépendance.
   Il expose les outils de src/api_ia.js qui tournent partout (catalogue, exemple, calcul, débit
   réglementaire) ; la note de calcul, elle, se produit dans la page (outil gaines_note en WebMCP
   ou window.B27.note()).
   La boucle du serveur (MCP 2026-07-28 et 2025-11-25) est la partie commune des outils B27
   (src/pilotage_ia.js).
   Usage :
     node src/mcp_serveur.js                 serveur MCP
     node src/mcp_serveur.js --description   écrit la description publiée (b27-outil.json) */
"use strict";
const IA = require("./api_ia.js");
require("./pilotage_ia.js").serveurMCP({
  outil: IA.OUTIL,
  outils: IA.outils(),
  description: IA.description,
  etiquette: "gaines",
  instructions: `${IA.OUTIL.description} Commencer par gaines_catalogue et gaines_exemple pour le format ; gaines_calculer rend sections, pertes de charge, circuits et point de fonctionnement des ventilateurs ; gaines_debit donne le débit réglementaire d'un local. Chaque résumé dit s'il est conforme, cite le paragraphe du texte dans ses alertes et liste les valeurs prises par défaut (completions) : les rapporter à l'utilisateur. La note de calcul se produit dans la page ${IA.OUTIL.url} (outils WebMCP ou window.B27.note()). ${IA.OUTIL.avertissement}`
});

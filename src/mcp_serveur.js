#!/usr/bin/env node
/* Calculette Gaines de ventilation : serveur MCP local (transport stdio), sans dépendance.
   Il expose les outils de src/api_ia.js qui tournent partout (catalogue, exemple, calcul, débit
   réglementaire) et, par un pont local (127.0.0.1), ceux qui agissent sur la page ouverte dans le
   navigateur, bouton "Pilotage IA" activé (lire, modifier, charger, restaurer). La note de calcul, elle, se
   produit dans la page (outil gaines_note en WebMCP ou window.B27.note()).
   La boucle du serveur (MCP 2026-07-28 et 2025-11-25) est la partie commune des outils B27
   (src/pilotage_ia.js).
   Usage :
     node src/mcp_serveur.js                 serveur MCP (B27_PONT_PORT=0 : sans pont avec la page)
     node src/mcp_serveur.js --description   écrit la description publiée (b27-outil.json) */
"use strict";
const IA = require("./api_ia.js");
require("./pilotage_ia.js").serveurMCP({
  outil: IA.OUTIL,
  outils: IA.outils(),
  description: IA.description,
  etiquette: "gaines",
  pont: { ...IA.PONT, outils: IA.outilsPage().filter(x => IA.PONT.outils.includes(x.name)) },
  instructions: `${IA.OUTIL.description} Commencer par gaines_catalogue et gaines_exemple pour le format ; gaines_calculer rend sections, pertes de charge, circuits et point de fonctionnement des ventilateurs ; gaines_debit donne le débit réglementaire d'un local. Chaque résumé dit s'il est conforme, cite le paragraphe du texte dans ses alertes et liste les valeurs prises par défaut (completions) : les rapporter à l'utilisateur. gaines_lire, gaines_modifier, gaines_charger et gaines_restaurer agissent sur la page ouverte dans le navigateur de l'utilisateur, une fois son bouton "Pilotage IA" activé : lire avant de modifier ; pour une retouche, gaines_modifier avec les seuls champs à changer (gaines_charger remplace tout le réseau, réservé à un réseau neuf) ; puis dire à l'utilisateur ce qui a changé. La note de calcul se produit dans la page ${IA.OUTIL.url} (outils WebMCP ou window.B27.note()). ${IA.OUTIL.avertissement}`
});

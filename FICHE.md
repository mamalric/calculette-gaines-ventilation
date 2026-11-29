---
id: 2026-11-29-calculette-gaines-ventilation
nom: Calculette Gaines de ventilation
type: application
statut: actif
pitch: Sections, vitesses et pertes de charge des réseaux d'air sur synoptique, pression du ventilateur et note de calcul.
cree: 2026-11-29
maj: 2026-11-29
tags: [ventilation, aeraulique, gaines, calculette, dtu-68.3]
stack: HTML + CSS + JS vanilla, une seule page, sans build (comme la Calculette Eau froide)
lancer: start.bat (serveur local sur le port 8774)
site: https://mamalric.github.io/calculette-gaines-ventilation/
depot: https://github.com/mamalric/calculette-gaines-ventilation
---

# Calculette Gaines de ventilation

## Objectif
Donner à l'équipe CVC de B27 une calculette web, publiée sur le Hub B27 à la place de la tuile réservée "Dimensionnement Gaine de ventilation", pour dimensionner les gaines d'un réseau d'air (CTA, caisson d'extraction, VMC collective) : sections proposées ou contrôlées, vitesses, pertes de charge, circuit le plus défavorisé, pression à fournir par le ventilateur et équilibrage des bouches, avec une note de calcul à la charte B27. Même coquille, même synoptique et même pilotage par une IA que la Calculette Eau froide ; calcul selon l'annexe A du NF DTU 68.3 P1-1-1.

## État actuel
Version 1 codée et vérifiée dans l'application le 2026-11-29 : saisie sur synoptique (repris de la Calculette Eau froide, disposition automatique revue pour les ventilateurs à quatre départs), sections selon les tableaux de l'ancien standard (NR 30, NR 40, industriel), une vitesse ou une perte linéique, pertes linéaires (DTU en logement, Colebrook calé ailleurs) et singulières (annexe A du NF DTU 68.3 P1-1-1 relevée page par page), circuits les plus défavorisés, équilibrage, fuites, pression, puissance et classe SFP des ventilateurs, métré, alertes, note de calcul et pilotage par une IA (window.B27, WebMCP, serveur MCP, llms.txt). Aide au débit : arrêté de 1982, Code du travail et RSD type (art. 64.1 et 64.2). Tests : 18 sur le moteur, 10 sur le pilotage, 400 réseaux tirés au hasard. Publiée le 2026-11-29 sur GitHub Pages (dépôt public `mamalric/calculette-gaines-ventilation`, site servi depuis `main`, travail courant sur `dev`).

## Prochaine étape
Faire relire à Marius la note de l'exemple et les lectures retenues dans l'annexe A (hypothèses de la note), puis, sur son accord, brancher la tuile réservée du Hub B27 sur le site publié. Ensuite la version 2 : VMC collective (NF DTU 68.3 P1-1-2).

## Utilisation
En ligne : https://mamalric.github.io/calculette-gaines-ventilation/ ; en local : lancer `start.bat`, puis ouvrir http://localhost:8774 : onglet Projet et hypothèses, saisie sur le synoptique (bouton Exemple pour une CTA de bureaux), résultats et note de calcul (bouton Note de calcul, PDF par l'impression du navigateur). Tests : `node tests/test_aeraulique.js`, `node tests/test_ia.js`, `node tests/stress.js`.

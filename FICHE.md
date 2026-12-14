---
id: 2026-11-29-calculette-gaines-ventilation
nom: Calculette Gaines de ventilation
type: application
statut: actif
pitch: Réseaux d'air tracés sur plan et vus en 3D, sections, pertes de charge, pression du ventilateur et note de calcul.
cree: 2026-11-29
maj: 2026-12-14
tags: [ventilation, aeraulique, gaines, calculette, dtu-68.3]
stack: HTML + CSS + JS vanilla, une seule page, sans build (comme la Calculette Eau froide)
lancer: start.bat (serveur local sur le port 8774)
site: https://mamalric.github.io/calculette-gaines-ventilation/
depot: https://github.com/mamalric/calculette-gaines-ventilation
---

# Calculette Gaines de ventilation

## Objectif
Donner à l'équipe CVC de B27 une calculette web, publiée sur le Hub B27 à la place de la tuile réservée "Dimensionnement Gaine de ventilation", pour dimensionner les gaines d'un réseau d'air (CTA, caisson d'extraction, VMC collective) : sections proposées ou contrôlées, vitesses, pertes de charge, circuit le plus défavorisé, pression à fournir par le ventilateur et équilibrage des bouches, avec une note de calcul à la charte B27. Même coquille et même pilotage par une IA que la Calculette Eau froide, avec son propre tracé sur plan ; calcul selon l'annexe A du NF DTU 68.3 P1-1-1.

## État actuel
Version 1 codée et vérifiée dans l'application le 2026-11-29 : saisie sur synoptique (repris de la Calculette Eau froide, disposition automatique revue pour les ventilateurs à quatre départs), sections selon les tableaux de l'ancien standard (NR 30, NR 40, industriel), une vitesse ou une perte linéique, pertes linéaires (DTU en logement, Colebrook calé ailleurs) et singulières (annexe A du NF DTU 68.3 P1-1-1 relevée page par page), circuits les plus défavorisés, équilibrage, fuites, pression, puissance et classe SFP des ventilateurs, métré, alertes, note de calcul et pilotage par une IA (window.B27, WebMCP, serveur MCP, llms.txt). Aide au débit : arrêté de 1982, Code du travail et RSD type (art. 64.1 et 64.2). Tests : 18 sur le moteur, 10 sur le pilotage, 400 réseaux tirés au hasard. Publiée le 2026-11-29 sur GitHub Pages (dépôt public `mamalric/calculette-gaines-ventilation`, site servi depuis `main`, travail courant sur `dev`). Version 2 codée, vérifiée dans l'application et mise en ligne le 2026-11-30 : caisson de VMC collective autoréglable (NF DTU 68.3 P1-1-2), foisonnement par colonne, fuites forfaitaires, sections du tableau 1, plage de dépression de l'extracteur aux débits maximal et minimal avec le tirage thermique, exemple de VMC ; tests : 18 sur le moteur, 10 sur la VMC (dont l'annexe C du texte), 12 sur le pilotage. Version 3 codée et vérifiée le 2026-12-13, mise en ligne le 2026-12-14 : piquages à 90° ou à 45° (projet et tronçon), le 45° appliqué en divergence seulement ; tests : 21 sur le moteur, 10 sur la VMC, 14 sur le pilotage. Version 4 codée, vérifiée et mise en ligne le 2026-12-14 : tracé sur fond de plan à la place du synoptique, vue 3D et planches A3, règle de sections circulaire puis plate ; essai sur un grand réseau réel concordant avec la saisie ; 9 tests de plus sur le tracé. Synoptique 3D refait le 2026-12-14 (raccords, organes, rendu à profondeur exacte, flexible aux bouches), mis en ligne le 2026-12-14. Page ouverte pilotable depuis une session Claude ou Codex (bouton "Pilotage IA", 2026-12-14) : vérifiée en local dans le navigateur intégré, mise en ligne le 2026-12-14, à essayer dans Opera. Profil de la CTA tracé aux cotes en mm, avec feuille cotée dans les planches (2026-12-14) : vérifié en local dans un Edge sans fenêtre, à essayer par Marius ; ni commité ni publié.

## Prochaine étape
Décider avec Marius si la pose des pièces doit tenir le tracé (aujourd'hui la gaine dessinée s'en écarte jusqu'à 1,13 m). Essayer l'extension Claude et les voies Codex sur un poste sans la liaison, avant de diffuser le guide (version 10 en ligne depuis le 14/12). Marius essaie le tracé sur plan avec ses symboles et annotations (étape 2, en ligne en version 8, planche validée le 14/12). Ensuite l'étape 3, le geste de saisie, à partir d'un ou deux exemples de ce qu'il ne saurait pas tracer. Marius essaie en ligne la version 6 (pied de colonne et hauteurs par défaut), le pilotage dans Opera (bouton "Pilotage IA", autorisation d'accès local à accepter, puis une session neuve qui lit et modifie le réseau), l'éditeur de CTA aux cotes et sa feuille dans les planches, puis les règles de raccordement (tronc au plus gros débit, rectangulaire jusqu'à la centrale, couleurs des réseaux). Toujours à décider : le sort des tableaux de dimensions repris de normes sous licence, désormais en ligne sur le dépôt public. En attente : trancher la confluence à 45° et la lecture du tableau A.11 (voir le journal), faire relire les notes des deux exemples. La carte du Hub B27 est branchée en bêta depuis le 2026-11-29.

## Utilisation
En ligne : https://mamalric.github.io/calculette-gaines-ventilation/ ; en local : lancer `start.bat`, puis ouvrir http://localhost:8774 : onglet Projet et hypothèses, onglet Tracé (fond de plan, ventilateur, gaines, bouches ; boutons Exemple CTA et Exemple VMC au projet), onglet Vue 3D et planches A3, résultats et note de calcul (bouton Note de calcul, PDF par l'impression du navigateur). Pilotage depuis une session : activer le bouton "Pilotage IA" de la page ; le serveur MCP `gaines` d'une session ouverte depuis le 2026-12-14 lit, modifie, charge et restaure le réseau affiché (port local 8874). Tests : `node tests/test_aeraulique.js`, `node tests/test_vmc.js`, `node tests/test_trace.js`, `node tests/test_ia.js`, `node tests/stress.js`.

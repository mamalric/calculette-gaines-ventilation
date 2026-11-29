# Calculette Gaines de ventilation

Calculette web autonome, sans serveur ni build : `index.html` dimensionne les gaines des réseaux d'air (soufflage, reprise, extraction, air neuf, rejet) saisis sur un synoptique. Elle donne les sections, les vitesses, les pertes de charge linéaires et singulières selon l'annexe A du NF DTU 68.3 P1-1-1, le circuit le plus défavorisé, la pression et la puissance spécifique de chaque ventilateur, les fuites et le métré, puis produit la note de calcul à la charte B27.

Tests : `node tests/test_aeraulique.js`, `node tests/test_ia.js` et `node tests/stress.js`. Pilotage par une IA : `llms.txt` et `b27-outil.json`. La fiche du projet est `FICHE.md`.

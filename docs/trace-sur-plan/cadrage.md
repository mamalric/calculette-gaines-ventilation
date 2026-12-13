# Tracé des gaines sur plan : cadrage

Version validée par Marius le 2026-12-13, avec sa carte (`CARTE.pdf`, dans ce dossier).

## En une phrase

On importe les plans d'un bâtiment, on trace à la main le réseau de ventilation niveau par niveau, l'outil choisit les sections et calcule, puis imprime un synoptique 3D du réseau seul, tronçons numérotés.

## Ce que tu as décidé le 2026-12-13

1. Base : la Calculette Gaines de ventilation. Le tracé sur plan remplace son synoptique ; moteur, note de calcul et pilotage par une IA restent.
2. Sections : ta règle, circulaire jusqu'au Ø200, au-delà rectangulaire le plus plat possible, 200 de haut au plus. Seuil et hauteur réglables par projet, forçage possible sur un tronçon.
3. Premier essai : tous les niveaux d'emblée, montées et descentes comprises.
4. Fonds de plan : PDF et image. Un DWG est d'abord sorti en PDF.

## Le parcours

1. Projet et hypothèses, comme aujourd'hui : ambiance NR 30, NR 40 ou industriel, piquages à 90° ou à 45°, matériau, étanchéité.
2. Niveaux : nom, altitude, hauteur sous dalle. La toiture est un niveau.
3. Fond de plan par niveau : import, choix de la page, calage à l'échelle par deux points d'une cote connue, puis un point commun (poteau, escalier) cliqué sur chaque niveau pour les superposer.
4. CTA ou caisson posé sur son niveau, un départ par réseau : soufflage, reprise, air neuf, rejet.
5. Tracé : clic à clic, accroché à 0, 45 et 90° ; un départ pris sur une gaine fait un piquage ; on continue au niveau du dessus ou du dessous par une colonne.
6. Bouches : un clic dans la pièce, débit repris du dernier saisi ; l'antenne se tire seule, d'équerre, depuis la gaine la plus proche du réseau actif. Le symbole est toujours le même.
7. Pendant le tracé : gaines dessinées à leur largeur, section écrite sur le tronçon, alertes à leur place, aperçu 3D à côté.
8. À la fin : synoptique 3D imprimable, tableau des tronçons, note de calcul.

## Ce que ça change dans la calculette

- Le format du réseau (`noeuds`, `troncons`) reste ; les coordonnées passent en mètres avec un niveau, et les longueurs, coudes et dénivelées se lisent sur le tracé au lieu d'être saisis.
- Les réseaux sans plan (exemples CTA et VMC, réseaux écrits par une IA, fichiers déjà enregistrés) restent ouverts : ils sont placés sur une feuille sans fond par la disposition automatique actuelle, avec leurs longueurs saisies.
- Les fonds de plan sont enregistrés dans le fichier du projet et gardés dans le navigateur ; rien n'est envoyé à un serveur, même sur le site publié.
- Techniquement : la page reste sans étape de compilation ; la lecture des PDF demande d'embarquer une bibliothèque (pdf.js est la candidate, version à vérifier au codage) ; le plan et la 3D sont dessinés en vectoriel (SVG), pour que l'impression reste nette.

## Ce qu'on reprend des anciens projets

- De VentilCalc (juin 2026), en modèle d'ergonomie seulement : tracé clic à clic, coupure d'une gaine pour s'y piquer, raccord automatique à la suppression, onglets de niveaux, calage par deux points, symboles de colonne avec le sens de l'air. Deux manques à ne pas refaire : il ne traçait qu'à angle droit, et il ne gardait que le chemin du plan, perdu si le fichier bougeait.
- De Plenum, rien en code (Rust, à la charte Camaris, tourné vers la maquette IFC en APD et PRO). Il reste l'outil de maquette ; le traceur est l'outil léger d'esquisse, dans le navigateur.

## Premier jalon

Tout ce qui n'est pas "mis de côté" sur la carte, sur plusieurs niveaux. Je le monte par étapes que je vérifie moi-même (fonds et niveaux, tracé et bouches, colonnes, calcul, 3D et impression), avec une capture à chaque étape ; tu essaies quand l'ensemble tient.

Il est réussi quand :

- tu traces le réseau d'un bâtiment à plusieurs niveaux sur ses PDF sans saisir une longueur ni une section ;
- sur l'affaire d'essai, les débits, les sections et la pression du ventilateur sont cohérents avec le calcul du réseau déjà saisi, écarts expliqués ;
- le synoptique 3D imprimé en A3 se lit : aucune étiquette sur une autre, chaque tronçon retrouvé dans le tableau.

## Hypothèses retenues (à corriger si l'une ne va pas)

- La règle de sections vaut pour les tronçons de niveau ; les colonnes restent circulaires, sauf forçage.
- Quand aucun plat de 200 de haut ne suffit, l'outil monte à la hauteur suivante et le signale. La limite est le 800 x 200 (rapport de côtés de 4) : environ 2 830 m³/h en NR 30, 3 365 en NR 40 et 4 240 en industriel, valeurs extrapolées par le moteur au-delà des tableaux de l'ancien standard.
- Le synoptique 3D sort sur des feuilles A3 distinctes : soufflage avec air neuf, extraction avec rejet. Quand les étiquettes ne tiennent plus, il se découpe par niveau, puis par zone avec un plan de repérage.
- Un tronçon est numéroté d'un piquage, d'une bouche ou d'un changement de niveau au suivant ; un coude ne change pas de numéro.
- "Assez réaliste" : volumes ombrés, coudes et piquages dessinés, bouches et CTA reconnaissables, en axonométrie avec quatre angles de vue ; pas de rendu photo.
- Les longueurs sont celles du tracé et des dénivelées, sans coefficient de majoration (réglable).
- Clapets, silencieux et registres se saisissent sur le tronçon comme aujourd'hui, sans dessin à leur emprise.
- En plan, les gaines suivent ta façon de les dessiner : brides sans axe en rectangulaire, axe sans bride en circulaire, piquage droit, aucun fond coloré.

Ajoutées en codant le jalon 1 (2026-12-14), à corriger si elles gênent : aucun diamètre sous 125 mm en règle mixte (réglable), axe des gaines à 2,80 m au-dessus du plancher et ventilateur à 0,60 m, et une bouche posée à moins de 1,5 m d'un bout libre raccourcit la gaine au lieu de laisser un bout borgne.

## Mis de côté pour l'instant

- Import direct des DWG et export du tracé en DWG.
- Pièces, surfaces, poteaux et conflits.
- VMC collective tracée sur plan (le moteur la calcule déjà).
- Acoustique, isolation.

## Tranché à la validation (2026-12-13)

- L'essai se fait sur une affaire réelle au réseau très complet.
- Les piquages à 45° sont commités sur `dev` avant de commencer le traceur (commit 9f67750).

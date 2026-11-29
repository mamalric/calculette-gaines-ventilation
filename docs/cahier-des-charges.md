# Vision : Calculette Gaines de ventilation

Brouillon du 2026-11-29, discuté avec Marius le même jour (ses décisions sont en fin de document) ; reste à valider la carte du parcours avant toute ligne de code.

## En une phrase

On dessine un réseau d'air sur un synoptique (ventilateur, tronçons, bouches), l'outil propose ou contrôle les sections, calcule vitesses et pertes de charge, trouve le circuit le plus défavorisé et la pression que le ventilateur doit fournir, puis produit la note de calcul à la charte B27 ; un agent IA peut faire tout cela à la place de l'utilisateur.

## Pour qui, à quel moment

- Les chargés d'affaires CVC de B27, de l'APS au PRO : dimensionner les gaines d'une CTA, d'un caisson d'extraction ou d'une VMC collective, fixer les sections à dessiner et la pression disponible à demander au ventilateur.
- En VISA et en DET : refaire vite le calcul d'une note d'entreprise pour la contrôler.
- Aujourd'hui, le classeur de note aéraulique de l'équipe estime la perte du réseau d'une CTA d'un seul chiffre ("réseau de soufflage", "réseau de reprise", par plage de valeurs) : la calculette remplace cette estimation par un calcul tronçon par tronçon, dont la pression externe peut ensuite nourrir le bilan du ventilateur.

## Ce qu'on reprend de la Calculette Eau froide

- La coquille : en-tête avec Ouvrir, Enregistrer, Synthèse, Note de calcul ; trois onglets Projet et hypothèses, Synoptique, Résultats ; pastilles de synthèse en haut (ici : débit, pression à fournir, alertes) ; enregistrement en fichier et dans le navigateur.
- Le synoptique : niveaux superposés, tracé à angle droit de nœud à nœud, panneau Sélection à droite, couleurs par paramètre, circuit le plus défavorisé surligné. Le composant `synoptique.js` se reprend et s'adapte (nouveaux types de nœuds, couleurs par réseau).
- La note de calcul à la charte B27 (`note_b27.js`, `charte_b27.js`), ouverte dans un onglet et enregistrée en PDF par l'impression du navigateur, chaque valeur avec sa source.
- La convention de pilotage par une IA `b27-outil 1` (`docs/pilotage-ia.md` de la Calculette Eau froide) : module `src/api_ia.js`, `window.B27`, outils WebMCP, `llms.txt` et `b27-outil.json` à la racine, serveur MCP local. Outils proposés : `gaines_catalogue`, `gaines_exemple`, `gaines_calculer`, puis dans la page `gaines_lire`, `gaines_charger`, `gaines_restaurer`, `gaines_note`. Cas d'usage visé : un agent lit un plan de ventilation et remplit le synoptique.
- Les tests Node du moteur et le stress test (réseaux tirés au hasard, recalculés indépendamment).
- La tuile déjà réservée sur le Hub B27 : "Dimensionnement Gaine de ventilation" (id `dimensionnement-gaine-ventilation`, catégorie ventilation, icône `vent`).

## Ce qui change pour un réseau d'air

1. Plusieurs systèmes dans un même fichier. Un système, c'est un ventilateur (CTA double flux, caisson simple flux, extracteur de VMC) et ses réseaux : air neuf, soufflage, reprise ou extraction, rejet. Côté soufflage, le ventilateur vainc l'air neuf et le soufflage ; côté extraction, la reprise et le rejet ; s'y ajoutent ses composants internes (filtres, batteries, récupérateur).
2. Les débits s'additionnent tronçon par tronçon, sans simultanéité. Seule exception : le foisonnement en VMC collective, admis seulement pour des bouches temporisées ou asservies (humidité, CO2, présence), jamais sur une colonne qui dessert un appareil à gaz, avec un débit de dimensionnement Qdf = k x QMf + (1 - k) x Qmf (NF DTU 68.3 P1-1-1, juin 2013, § 5.1.8).
3. Les singularités pèsent lourd : coudes, tés (confluence en reprise, dérivation en soufflage), élargissements et rétrécissements, passages du rectangulaire au circulaire, piquages, té-souche, conduits de liaison flexibles, accessoires (clapet coupe-feu, registre, silencieux, batterie terminale, grille de rejet). Le synoptique étant un schéma, le té se déduit de la topologie ; les coudes se comptent par tronçon (nombre à 90° et à 45°) ; les accessoires se posent sur le tronçon avec leur perte en Pa ou leur coefficient.
4. Quatre formes de conduit : circulaire, rectangulaire, oblong, flexible. Une hauteur disponible (plénum de faux plafond) peut être imposée par tronçon ou par niveau : l'outil propose alors la section rectangulaire la plus plate admise pour le débit.
5. Le critère de dimensionnement est un choix de l'ingénieur, rappelé dans la note (voir plus bas).
6. Équilibrage : pour chaque bouche, l'excédent de pression par rapport au circuit le plus défavorisé, à casser par un registre ou par le réglage de la bouche.

## Textes de référence lus le 2026-11-29

- NF DTU 68.3 P1-1-1 (juin 2013), annexe A (normative), la méthode complète de calcul des pertes de charge :
  - A.1 : masse volumique de l'air prise à 1,2 kg/m3 ; la perte globale se calcule de la prise d'air au rejet ; d'autres valeurs sont admises si des essais selon une méthode reconnue les justifient.
  - A.2.1 : perte linéique des conduits cylindriques par une relation en débit et diamètre (Q en m3/h, D en mm, exposants 1,9 et 5), avec un coefficient k selon le conduit (tôle spiralée ou agrafée et conduits lisses, béton, flexible) ; la note du texte la dit tirée de Colebrook pour les vitesses habituelles. A.2.2 : les autres formes passent par le diamètre hydraulique (4 fois l'aire sur le périmètre).
  - A.3 : coefficients ζ en tableaux pour les élargissements et rétrécissements, coudes, confluences et dérivations, en circulaire (A.3.2), en rectangulaire (A.3.3) et pour les transformations rectangulaire et circulaire, piquage compris (A.3.4) ; quand une valeur manque, prendre l'entrée la plus défavorable du tableau.
  - A.3.5 : conduit de liaison rigide négligeable s'il fait moins de 2 m sans coude ; flexible par une formule majorante, longueur majorée de 2 m par coude ; té-souche ζ = 2 par défaut ; clapets, silencieux, organes d'équilibrage et refoulement sur rapport d'essais.
  - A.4 : effet système des singularités rapprochées et du raccordement au ventilateur ; A.5 : le calcul intègre tous les composants.
  - Formules et tableaux sont en image dans le PDF : à relire page par page au codage.
- NF DTU 68.3 P1-1-1, corps du texte : domaine limité aux bâtiments d'habitation (§ 1) ; calcul des pertes de charge obligatoire en habitat collectif, amenée et rejet compris (§ 5.1.10) ; 20 Pa à ajouter quand le rejet ne peut pas souffler vers le haut ou que l'obstacle du § 6.5.2 n'est pas respecté (§ 5.1.11) ; vitesses moyennes à ne pas dépasser, sauf étude acoustique, de 4 m/s dans la partie du logement, 5 m/s dans le collectif vertical et 6 m/s dans le collectif horizontal, limites acoustiques seulement, qui ne suffisent pas à garantir les débits (§ 5.2).
- NF DTU 68.3 P1-1-2 (juin 2013, amendement A1 de novembre 2017), VMC autoréglable simple flux : fuite du réseau comptée à chaque bouche, 12 % du débit foisonné, ou 5 % avec des accessoires à joints de classe C au minimum et une mise en oeuvre conforme (§ 5.1.5.1) ; extracteur dimensionné pour que chaque bouche reçoive, à débit mini et maxi, une pression dans sa plage d'utilisation (§ 5.1.9.2) ; tirage thermique égal à la dénivellation multipliée par 1 en zone H1, 0,85 en H2, 0,75 en H3 (§ 5.1.9.2) ; exemple de dimensionnement en annexe B.
- NF EN 1506 (septembre 2007), tableau 1 : diamètres nominaux des conduits circulaires, recommandés de 63 à 1 250 mm et complémentaires (150, 300, 355, 450, 560, 710, 900, 1 120 mm), avec l'aire et la surface latérale par mètre.
- NF EN 1505 (octobre 1998), tableau 1 : côtés des conduits rectangulaires de 100 à 2 000 mm, avec l'aire, le diamètre hydraulique, le diamètre équivalent et la surface latérale ; le tableau ne propose aucune section plus allongée qu'un rapport de 4 entre les côtés.
- NF EN 12237 (juin 2003, circulaire), NF EN 1507 (juillet 2006, rectangulaire) et NF EN 16798-3 (avril 2025, § 9.8.6 et tableau 23) : classes d'étanchéité des réseaux, qui permettraient de chiffrer un débit de fuite à partir de la surface de gaine et de la pression (option).
- NF EN 16798-3 (avril 2025), § 9.5 et tableau 16 : classes de puissance spécifique des ventilateurs (SFP), calculables à partir du débit et de la pression (option).
- FD CEN/TR 16798-4 (octobre 2017), tableau 11 : pertes de charge types des composants (bouche, silencieux, filtres, batteries, récupérateur, réseaux de soufflage et de rejet) en trois niveaux, faible, normale, importante ; valeurs par défaut quand le fabricant manque.
- Débits aux bouches : saisis par l'utilisateur, ou tirés des textes déjà codés dans la skill de notes de calcul fluides (arrêté du 24 mars 1982 modifié pour les logements, RSD type art. 64, Code du travail art. R. 4222-6) ; à relire dans leurs textes au codage.
- Ce que je n'ai pas trouvé : aucun texte de la bibliothèque ne fixe de méthode de calcul ni de vitesse limite pour les réseaux du tertiaire. La NF EN 16798-3 traite de la puissance des ventilateurs et de l'étanchéité, pas du calcul des conduits. Hors logement, la note écrit donc que la méthode du NF DTU 68.3 P1-1-1 est reprise hors de son domaine.
- Rugosité des conduits d'air (pour Colebrook-White hors logement) : recherchée sur Batipédia le 2026-11-29, dans les titres et le contenu ; aucun texte de ventilation n'en donne. Les seules valeurs trouvées sont celles des conduits de fumée (NF EN 13384-1, NF EN 13084-1), qui ne valent pas pour des gaines de ventilation. Décision de Marius : rugosité équivalente calée sur la relation du § A.2.1 du DTU (que le texte dit tirée de Colebrook). Premier calage, avec une viscosité de l'air encore à sourcer : environ 0,08 mm, à 6 % près de la relation du DTU entre 100 et 1 250 mm de diamètre et entre 2 et 8 m/s.
- Textes repérés sur Batipédia pour plus tard, à télécharger au codage de l'étape qui les demande : NF EN 14239 (août 2004), mesurage de l'aire latérale des conduits pour le facteur de fuite (option métré et débit de fuite) ; NF DTU 68.3 P1-1-4 (avril 2017), VMC double flux générale et permanente par balayage en logement ; cahier des prescriptions techniques du CSTB pour la VMC simple flux hygroréglable en habitat collectif (version 2). La FD CR 14378 citée par le DTU et la NF EN 13180 (flexibles) ne sortent sur Batipédia que citées par d'autres textes, pas comme documents.

## Critère de dimensionnement : au choix de l'ingénieur

1. Tableaux de sections de l'ancien standard de l'équipe (abaques de gaines), critère par défaut hors logement (décision du 2026-11-29) : pour chaque section, le débit admis selon trois ambiances, "ISO 30" et "ISO 40" (courbes NR 30 et NR 40, confirmé par Marius) et "industriel", en circulaire, rectangulaire et oblong. La vitesse admise croît avec la taille (de l'ordre de 3,4, 3,7 et 4,5 m/s en diamètre 200 ; 5,0, 5,9 et 7,3 m/s en diamètre 400). Règle interne, non normative : la note la présente comme telle.
2. Vitesse maximale par type de tronçon. En logement, les vitesses du NF DTU 68.3 P1-1-1 § 5.2 sont le critère par défaut et restent contrôlées dans tous les cas (sauf étude acoustique) ; ailleurs, des valeurs saisies par l'ingénieur.
3. Perte de charge linéique visée (Pa/m), méthode classique du réseau à perte linéique constante ; valeur de l'ingénieur.

Avec une hauteur imposée, l'outil retient la section la plus plate qui respecte le critère, sans dépasser le rapport de côtés de la NF EN 1505.

## Le parcours proposé

1. Projet et hypothèses : affaire et cartouche de la note ; usage (habitation, donc NF DTU 68.3, ou autre) ; critère de dimensionnement ; matériau par défaut ; zone climatique (tirage thermique en VMC) ; pertes par défaut des composants ; classe d'étanchéité (option).
2. Synoptique : poser les systèmes, tracer chaque réseau par niveau, poser les bouches et diffuseurs (débit, perte de la bouche, plage de pression en VMC), les nœuds et les accessoires ; pour chaque tronçon : longueur, forme, section imposée ou à proposer, hauteur maxi, nombre de coudes.
3. Calcul : débits cumulés (débit de fuite selon la classe d'étanchéité), section proposée ou contrôlée, vitesse, pertes linéaires (relation du DTU en logement, Colebrook-White calé sur elle ailleurs) et singulières (tableaux de l'annexe A partout), circuit le plus défavorisé de chaque réseau, pression externe et pression totale du ventilateur, puissance absorbée et classe de puissance spécifique, excédent à équilibrer par bouche. En version 2, le mode VMC collective : foisonnement, fuites forfaitaires du NF DTU 68.3 P1-1-2, tirage thermique et pression de chaque bouche à débit mini et maxi.
4. Résultats : tableau par tronçon (débit, section, diamètre hydraulique, vitesse, perte linéique, somme des ζ, pertes, pression cumulée), tableau par bouche, point de fonctionnement de chaque ventilateur, alertes (vitesse, hauteur, rapport de côtés, plage de pression des bouches, usage hors domaine du DTU), métré des gaines par section (option : mètres de circulaire, m2 de rectangulaire, pour le DPGF).
5. Note de calcul B27 avec le synoptique, les hypothèses, les sources et les résultats.
6. Pilotage par une IA, mêmes outils que la page.

## Et Plenum ?

- Plenum est l'application 3D de Marius : maquette IFC, tracé des réseaux en volume, conflits, plans, et un calcul aéraulique (débits cumulés, vitesses, pertes de charge, circuit le plus défavorisé, note). Son moteur prend Colebrook-White avec une rugosité de 0,15 mm, des coefficients de coudes et de tés présentés comme valeurs courantes sans texte, des vitesses limites de 6 et 4 m/s sans texte, et une série de diamètres sans 63, 150 et 300 mm.
- La calculette répond à un autre besoin : un outil web léger pour toute l'équipe, sans maquette ni installation, sur un schéma plutôt qu'en 3D.
- Pour ne pas faire deux fois la même chose : pas de code partagé (Rust contre JavaScript, chartes différentes), mais une seule méthode. La calculette relève une fois pour toutes les tableaux de l'annexe A du NF DTU 68.3 avec leurs sources ; Plenum pourra ensuite s'y aligner, à la demande de Marius. Un format de réseau commun pour passer un réseau de Plenum à la calculette reste pour plus tard.

## Mis de côté pour l'instant

- Désenfumage : calculette dédiée du Hub (IT 246), même si le moteur de pertes de charge pourra lui servir.
- Acoustique détaillée (atténuation du réseau, niveau sonore dans les locaux) : seules les vitesses en v1.
- Isolation et condensation des gaines, déperditions des réseaux.
- Choix d'un ventilateur sur courbe de fabricant : l'outil rend le point de fonctionnement à transmettre.

## Décisions du 2026-11-29 (Marius)

1. Première version : le réseau générique, tertiaire et logement. Le mode VMC collective (NF DTU 68.3 P1-1-2) vient en version 2.
2. Pertes linéaires : relation du NF DTU 68.3 P1-1-1 § A.2.1 en logement ; Colebrook-White hors logement. Rugosité : aucun texte trouvé sur Batipédia, donc calée sur la relation du DTU.
3. Critère par défaut hors logement : tableaux de sections de l'ancien standard (NR 30, NR 40, industriel) ; vitesses maxi et perte linéique restent au choix.
4. Formes : circulaire, rectangulaire, flexible et oblong.
5. Débits aux bouches : saisis, avec une aide réglementaire (arrêté du 24 mars 1982, RSD type art. 64, Code du travail art. R. 4222-6), textes à relire au codage.
6. Options de la première version : métré pour le DPGF, débit de fuite selon la classe d'étanchéité, puissance absorbée et classe de puissance spécifique du ventilateur.
7. Pas d'affaire de référence pour l'instant : le moteur se cale sur des réseaux d'essai (une CTA de bureaux, un réseau de logement), recalculés indépendamment comme dans le stress test de la Calculette Eau froide.

## Tranché au codage (2026-11-29)

- Carte du parcours et `id` validés par Marius, version 1 codée et vérifiée dans l'application.
- Viscosité de l'air : 1,806·10⁻⁵ kg/(m.s) pour l'air de référence de la NF EN 12599 (octobre 2026, annexe I, tableau I.1), rapportée à la masse volumique de 1,2 kg/m³ du NF DTU 68.3 P1-1-1 (§ A.1), soit 1,505·10⁻⁵ m²/s. Avec elle, la rugosité calée sur la relation du § A.2.1 vaut 0,083 mm et reproduit le DTU à 13 % près de 100 à 1 250 mm et de 2 à 8 m/s.
- Annexe A relevée page par page (31 formules, 24 tableaux) ; tableaux lus sans interpolation, entrée la plus défavorable (§ A.3). Lectures retenues là où le texte est ambigu, rappelées dans la note : "v2/S" lu v2/v (§ A.3.2.4) ; vitesse de la branche pour le tableau A.11 ; tableaux A.13 et A.15 jugés erronés, remplacés par A.12 et A.14 ; coudes rectangulaires à 45° pris à la valeur de 90° ; flexibles par la formule majorante (10⁷, 2 m par coude).
- Sections oblongues : coefficients ζ du rectangle de mêmes côtés ; dimensions prises dans les tableaux de l'ancien standard, sans norme lue.
- Tés : passage direct quand le tronçon continue dans l'axe sur le synoptique ; sans coordonnées, la branche saisie, sinon celle de plus fort débit.
- Accessoires (clapet, registre, silencieux, batterie terminale) : perte du fabricant à saisir ; silencieux par défaut au tableau 11 du FD CEN/TR 16798-4 ; un accessoire sans perte est signalé.
- Version 2, VMC collective, codée et vérifiée le 2026-11-30 (NF DTU 68.3 P1-1-2 relu, exemple de l'annexe C retrouvé). Lectures retenues, rappelées dans la note : raccordement individuel au débit maximal de ses bouches majoré de leur fuite, sans foisonnement ; tronçon de niveau en aval d'une colonne compté comme raccordement individuel ; 80 mm au moins ; plage des bouches par défaut 50 à 160 Pa (exemple du § B.3.6) ; dénivellation du tirage entre le rejet et la bouche la plus défavorisée. Bouches hygroréglables hors champ : le NF DTU 68.3 P1-1-2 vise la VMC autoréglable.

## Reste à trancher

- Aide au débit : le RSD repris est le règlement type (circulaire du 9 août 1978 modifiée, art. 64), relu le 2026-11-29 ; le RSD du département de chaque affaire reste à vérifier. La colonne avec ou sans interdiction de fumer est laissée au choix de l'ingénieur, faute d'avoir lu le texte sur l'interdiction de fumer.

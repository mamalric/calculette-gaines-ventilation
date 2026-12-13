# Journal

<!-- Dernière entrée en haut. Une entrée par session de travail ou par décision. Date au format AAAA-MM-JJ. -->

## 2026-12-14 (jalon 1 du tracé sur plan codé et vérifié)
- Accord de Marius pour coder et pour télécharger la bibliothèque des PDF : pdf.js 6.5.438 (Apache 2.0, paquet `pdfjs-dist` du registre npm, empreinte sha512 vérifiée), dans `src/vendor/` avec ses décodeurs d'images et ses polices de base.
- Écrit : `src/trace.js` (modèle), `src/traceur.js` (plan), `src/fonds.js` (PDF et images), `src/vue3d.js` (volume et planches A3), page refaite autour (onglets Tracé et Vue 3D), règle `forme: "mixte"` au moteur, schéma IA et `llms.txt`, `tests/test_trace.js`. `src/synoptique.js` supprimé.
- Essai sur un grand réseau réel (reconstruit aux positions de ses plans, hors du dépôt) : débits et longueurs identiques à la saisie, pression du ventilateur identique à 1 Pa près avec les sections saisies, un peu plus élevée avec la règle de sections. Les tronçons de tête trop chargés pour le plat de 200 sont retenus en 250 de haut et signalés.
- Hypothèses prises en codant : plus petit diamètre 125 mm en règle mixte (réglable) ; axe des gaines à 2,80 m et ventilateur à 0,60 m par défaut ; bouche posée à moins de 1,5 m d'un bout libre : la gaine s'arrête et tourne vers elle.
- Corrigé en route : moteur neuf fois plus rapide sur un grand réseau (formats et débits mémorisés), journal de l'À propos remis du plus récent au plus ancien (il annonçait la version 1).
- Vérifié à la souris dans un Edge sans fenêtre (thèmes, 600 px, impression, note, enregistrement et réouverture) ; 9, 21, 10 et 14 tests, 400 réseaux tirés au hasard. Pas essayé par Marius.
- Publié le 2026-12-14 à sa demande : versions 3 et 4 réunies en un commit, poussé sur `dev` et `main`. Le dépôt est public : le nom de l'affaire d'essai et ses chiffres ont été retirés des documents avant.

## 2026-12-13 (cadrage du tracé sur plan validé)
- Marius valide la carte et le dossier ; un réseau réel complet sert d'essai.
- Piquages à 45° commités sur `dev` à sa demande (commit réuni ensuite avec la version 4). Carte à la racine passée en version 2.
- Reste : coder le jalon 1 du tracé sur plan.

## 2026-12-13 (cadrage du tracé sur plan, à valider)
- Décisions de Marius : le tracé sur plan remplace le synoptique de cette calculette ; sections selon sa règle (circulaire jusqu'au Ø200, puis plat de 200 au plus) ; premier essai avec tous les niveaux ; fonds PDF et image.
- Écrit : `docs/trace-sur-plan/cadrage.md` et `docs/trace-sur-plan/CARTE.json` (brouillon, sans alerte). La carte à la racine n'est pas touchée : elle recevra ces étapes à la validation.
- Aucun code. Reste : validation par Marius, commit des piquages à 45° avant de coder, affaire d'essai.

## 2026-12-13 (idée de Marius : tracer le réseau sur le plan, rendu 3D)
- Au lieu du synoptique : importer un fond de plan (PDF, DWG, DXF, image), tracer à la main niveau par niveau avec forme (circulaire, rectangulaire) et angles (90, 45) déduits du tracé, poser les bouches d'un clic avec un visuel unique, dimensionner selon l'ambiance du projet (ISO 30, 40, industriel), et sortir un synoptique 3D réaliste sans murs, soufflage et extraction séparés, tronçons numérotés.
- Ancien projet retrouvé, non supprimé : `dev/2026-05-29_VentiCalc` (VentilCalc, Python et QML, en pause depuis juin 2026, sans dépôt git) : tracé sur fond de plan PDF ou image, multi-niveaux, dimensionnement automatique, vue 3D commencée. Rien n'y a été modifié.
- Rien de décidé : cadrage et carte à valider avant tout code.

## 2026-12-13 (piquages à 90° ou à 45°)
- Demande de Marius (sur un réseau réel, la pression au soufflage dépassait celle disponible avec des piquages à 90°) : choix de l'angle des piquages, `parametres.piquage` (90 par défaut) et `piquage` sur un tronçon, dans la page (hypothèses et panneau du tronçon), la note (données d'entrée et hypothèses), la synthèse, l'aide, l'À propos (v3) et le pilotage (`b27-outil.json`, `llms.txt`, API).
- Appliqué en divergence seulement (NF DTU 68.3 P1-1-1 relu en image, pages imprimées 28 à 30, 33 à 35 et 38) : formule en cos α du § A.3.2.4 en circulaire, y compris à diamètres égaux (lecture : la condition D1/D < 1 vise le cas à 90°), colonne 45° du tableau A.11 en rectangulaire. Piquage circulaire sur conduit rectangulaire : seul cas droit, 90° conservé et signalé.
- Confluences : 90° conservé, à trancher par Marius. Les formules à 45° imprimées (§ A.3.2.3) augmenteraient la perte à la reprise du réseau d'essai, les piquages circulaires en confluence perdant plus qu'à 90°. Reconstitution non vérifiée dans un texte : terme en 1,41 en (D/D1)² et non à la puissance 4, constante -1 et non +1, coefficient A en facteur ; elle reproduit la formule à 90° du texte quand cos α est nul et donnerait au contraire une perte plus faible qu'à 90°.
- Doute relevé sur l'existant, non modifié : le tableau A.11 est en V2/V1, et la figure A.12 nomme V1 la branche et V2 le passage direct ; le moteur lit vitesse de la branche sur vitesse amont. La colonne 45° hérite de cette lecture.
- Contrôles : résultats à 90° identiques à ceux d'avant sur les deux exemples et sur un réseau réel ; à 45°, résultat de ce réseau égal au recalcul à part ; 21, 10 et 14 tests, 400 réseaux tirés au hasard ; page vérifiée dans Edge sans fenêtre.
- Rien de commité ni publié. La note de calcul de l'affaire d'essai, produite à part, dit encore que la calculette ne traite que le 90° : à reprendre dans sa session.
- Retour de Marius : le synoptique est très difficile à comprendre sur un grand réseau, à revoir rapidement. Constaté : à plusieurs centaines de tronçons tout tient dans un cadre où aucun texte ne se lit, et la page annonce des dizaines d'éléments qui se chevauchent.

## 2026-12-13 (pilotage par une IA mis en commun)
- Marius demande de brancher cette calculette sur la partie commune du pilotage par une IA, comme les six autres calculettes qui l'emploient depuis le 2026-11-29 (on attendait que le travail en cours sur ses fichiers soit commité).
- `src/pilotage_ia.js` : copie identique de `_modele/_outils/pilotage-ia/pilotage_ia.js` (version du jour, dont le serveur MCP attend un outil asynchrone), chargée par la page avant `src/api_ia.js` et par Node. `src/api_ia.js` n'appelle plus que `actionsPage` et `brancherPage` de la partie commune ; ce qui dépend du calcul n'a pas changé. Messages propres gardés : angles de tracé ajoutés au synoptique, note sans réseau relié à un ventilateur.
- `src/mcp_serveur.js` tient en quelques lignes (mêmes instructions), les tests prennent le client MCP commun et un test de plus compare la copie à la copie maîtresse ; `b27-outil.json` régénéré et `llms.txt` citent `src/pilotage_ia.js`. 13 tests du pilotage passés, ainsi que test_aeraulique.js, test_vmc.js et stress.js.
- Vérifié dans Edge sans fenêtre (page ouverte depuis le disque) : aucune erreur dans la console, `window.B27` complet, exemple chargé, lu, note produite, réseau ou projet d'avant restauré.

## 2026-11-30 (mise en ligne de la version 2)
- À la demande de Marius ("Oui") : version 2 poussée sur `dev` et `main` (commit 45a6c5b), site reconstruit par GitHub Pages.
- Vérifié en ligne sur https://mamalric.github.io/calculette-gaines-ventilation/ : exemple VMC conforme, mêmes valeurs qu'en local (153 à 214 Pa au débit maximal, 127 à 203 Pa au débit minimal), exemple CTA inchangé (698 et 481 Pa), `b27-outil.json` et `llms.txt` à jour, aucune erreur dans la console.
- Reste à faire : relecture par Marius des notes des deux exemples et des lectures retenues.

## 2026-11-30 (version 2 : VMC collective)
- À la demande de Marius ("Fais la version 2 directement") : caisson de VMC collective autoréglable, selon le NF DTU 68.3 P1-1-2 (juin 2013) relu pour l'occasion (§ 5.1.1 et tableau 1, § 5.1.4 à 5.1.7, § 5.1.9.2, annexes B et C) et le foisonnement du NF DTU 68.3 P1-1-1 § 5.1.8.
- Moteur : foisonnement colonne par colonne (coefficient k selon le nombre de bouches temporisées, pas de foisonnement sur une colonne qui dessert un appareil à gaz), fuites au droit de chaque bouche (12 %, 5 % avec accessoires à joints, ou taux saisi), sections du tableau 1 (1 Pa/m et 4, 5, 6 m/s, 80 mm au moins), colonne foisonnée à diamètre constant sur ses trois niveaux les plus défavorisés, calcul au débit minimal sur les mêmes sections, plages de dépression admises par les inégalités (1) et (2) du § B.3.4 pour chaque modèle de bouche, tirage thermique selon la zone, contrôle d'une dépression choisie et pression vue par chaque bouche.
- Lectures retenues, écrites dans les hypothèses de la note : raccordement individuel au débit maximal de ses bouches majoré de leur fuite, sans foisonnement (P1-1-1 § 5.1.8 et P1-1-2 § B.3.2) ; un tronçon de niveau en aval d'une colonne est un raccordement individuel ; plage des bouches par défaut 50 à 160 Pa, valeurs de l'exemple du § B.3.6, à remplacer par celles du fabricant ; dénivellation du tirage prise entre le rejet et la bouche la plus défavorisée.
- Contrôle : l'exemple de l'annexe C (18 logements, 5 colonnes) est retrouvé (débits foisonnés par colonne, 2 778 m³/h au débit maximal, 1 418 m³/h au débit minimal).
- Page : panneau du caisson (fuites, zone, plage, dépressions choisies), champs des bouches (débit minimal, temporisation, gaz, plage), bloc de résultats VMC, note de calcul (textes, données d'entrée, tableaux des colonnes et des bouches, conclusion), bouton Exemple VMC ; le choix d'un caisson de VMC passe le bâtiment en habitation et adapte les réseaux de ses départs. Pilotage : schéma, complétion, résumé `vmc`, `gaines_exemple { type: "vmc" }`, `b27-outil.json` et `llms.txt` à jour.
- Vérifié dans l'application locale : exemple VMC sans chevauchement au synoptique, mêmes valeurs dans la page et en Node, alertes d'une dépression hors plage, fuites autre, bouche gaz, note de calcul, téléphone. Tests : 18 (moteur), 10 (VMC), 12 (pilotage), 400 réseaux tirés au hasard.
- Limite relevée : la disposition automatique ne sait pas placer deux bouches au même niveau sur un nœud de colonne quand les côtés sont pris ; l'exemple passe par une entrée de logement.
- Carte : VMC collective passe à "fait". Commit sur `dev`, rien de publié : mise en ligne sur l'accord de Marius.

## 2026-11-29 (carte du Hub B27)
- Mise à jour RSD mise en ligne à la demande de Marius ("Oui, en ligne") et vérifiée sur le site publié.
- À sa demande ("Branche la tuile du Hub B27") : la carte réservée "Dimensionnement Gaine de ventilation" du Hub (`catalogue.js`, dépôt `mamalric/b27-hub`) passe de "à venir" à bêta et ouvre le site publié ; accroche et traduction réécrites sous 140 caractères (contrôle `tests/verifier_catalogue.py`), mots-clés DTU 68.3 et CTA, entrée au journal du Hub. Poussée sur `dev` et `main` du Hub, vérifiée en ligne sur https://mamalric.github.io/b27-hub/.
- Reste à faire : relecture de la note par Marius ; version 2 (VMC collective).

## 2026-11-29 (RSD dans l'aide au débit)
- À la demande de Marius : le RSD type est ajouté à l'aide au débit, une fois son texte trouvé par la session de vérification des tables RSD (circulaire du 9 août 1978 modifiée, version consolidée de Batipédia, rangée dans la bibliothèque). Tableaux des art. 64.1 et 64.2 relus ici sur les pages du PDF (pages imprimées 31 et 32) avant de coder.
- Deux nouveaux types de local : public et occupants non salariés (art. 64.1, par occupant, colonne avec ou sans interdiction de fumer, chambre de moins de trois personnes, locaux à présence épisodique) ; sanitaires, linge et cuisines collectives (art. 64.2, avec N équipements, surface, repas servis simultanément et débits doublés sans captage). La fenêtre n'affiche que les champs utiles au local choisi.
- Lectures signalées dans le texte du résultat : signe " de la colonne fumeurs (première colonne retenue), minimum de 22 500 m³/h rattaché aux plus de 1 500 repas par déduction, arrondi de la salle de linge au multiple de 15 supérieur (note 1), RSD du département à vérifier.
- Tests : 18 sur le moteur (13 cas RSD ajoutés), 10 sur le pilotage ; vérifié dans la page locale. `b27-outil.json` et `llms.txt` mis à jour.
- Reste à faire : mise en ligne de cette mise à jour sur l'accord de Marius.

## 2026-11-29 (publication)
- À la demande de Marius ("Oui, publie") : dépôt public `mamalric/calculette-gaines-ventilation` créé sous le compte `mamalric`, premier commit poussé sur `main`, branche `dev` pour la suite, GitHub Pages activé depuis `main` (comme la Calculette Eau froide).
- Site vérifié en ligne : https://mamalric.github.io/calculette-gaines-ventilation/ ; même résultat qu'en local sur l'exemple (698 Pa et 481 Pa), `llms.txt`, `b27-outil.json` et icônes servis, aucune erreur dans la console.
- Reste à faire : relecture de la note par Marius ; tuile du Hub B27 à brancher sur son accord ; version 2 (VMC collective).

## 2026-11-29 (codage de la version 1)
- Carte du parcours et `id` validés par Marius ("Oui, on code").
- Annexe A du NF DTU 68.3 P1-1-1 relevée page par page (31 formules, 24 tableaux, 18 règles) et codée dans `src/singularites.js` : coudes, tés en divergence et en confluence (circulaires et rectangulaires), changements de section, flexibles. Points douteux du texte relevés : coefficients imprimés avec un point médian, "v2/S" au § A.3.2.4, formule de confluence à 45° incohérente, tableaux A.13 et A.15 qui paraissent recalculés sur une autre vitesse, vitesse de référence absente pour A.11 et le té-souche, k = 9·10⁶ au § A.2.1 contre 10⁷ au § A.3.5.1 pour les flexibles. Lectures retenues écrites dans les hypothèses de la note.
- Viscosité de l'air sourcée : NF EN 12599 (octobre 2026), annexe I, tableau I.1. Rugosité recalée à 0,083 mm, écart au DTU de 13 % au plus (et non 6 % comme au premier calage, fait avec une viscosité provisoire).
- Moteur `src/aeraulique.js`, données `src/donnees.js`, page, synoptique, résultats, note de calcul, pilotage par une IA (`src/api_ia.js`, `src/mcp_serveur.js`, `b27-outil.json`, `llms.txt`), icônes et aperçu. La disposition automatique du synoptique, reprise de la Calculette Eau froide, faisait se chevaucher les réseaux d'une CTA : revue (départs par le haut et par le bas, colonnes libres sur tous les niveaux), et l'exemple a un nœud par té.
- Vérifié dans l'application : exemple, synoptique, panneau, accessoires, aide au débit, fuites, usage habitation, critère de vitesse, résultats, note de calcul, window.B27, téléphone et thème sombre. Tests : 17 (moteur), 10 (pilotage, serveur MCP sous les deux versions du protocole, WebMCP simulé), 400 réseaux tirés au hasard.
- Corrigé en vérifiant : un accessoire sans perte comptait 0 Pa sans le dire (il est signalé) ; les tés d'un réseau sans coordonnées étaient tous des dérivations (la branche de plus fort débit devient le passage direct).
- Carte : 14 étapes vérifiées dans l'application passent à "fait" ; VMC collective reste à faire (version 2).
- Pas de commit, pas de dépôt, rien de publié.
- Reste à faire : relecture de la note de l'exemple et des lectures de l'annexe A par Marius ; dépôt, GitHub Pages et tuile du Hub sur son accord ; version 2 (VMC collective) ; aide au débit sans le RSD tant que son texte manque.

## 2026-11-29
- Création du projet à partir du modèle `application`, à la demande de Marius (série de calculettes lancées le même jour : chauffage et eau glacée, gaines de ventilation, eaux pluviales, bac à graisse, gaz).
- Lu : la Calculette Eau froide (cahier des charges, carte, convention de pilotage par une IA, interface en ligne), le projet Plenum (moteur aéraulique en Rust : Colebrook, coefficients et vitesses sans source), le classeur de note aéraulique de l'équipe (perte du réseau de CTA estimée d'un seul chiffre), les tableaux de sections de l'ancien standard (débit admis par section en ISO 30, ISO 40 et industriel), la tuile réservée du Hub (`dimensionnement-gaine-ventilation`).
- Textes lus dans la bibliothèque : NF DTU 68.3 P1-1-1 (juin 2013, § 1, 5.1.8 à 5.2, annexe A), NF DTU 68.3 P1-1-2 (§ 5.1.5, 5.1.9), NF EN 1505 et NF EN 1506 (tableaux 1), NF EN 16798-3 (avril 2025, § 9.5, 9.8.6), FD CEN/TR 16798-4 (tableau 11). Aucun texte trouvé qui fixe une méthode ou des vitesses pour le tertiaire.
- Vision proposée dans `docs/cahier-des-charges.md`, carte du parcours version 1 en brouillon. Rien n'est codé.
- Décisions de Marius le même jour : réseau générique (tertiaire et logement) d'abord, VMC collective en version 2 ; pertes linéaires par la relation du DTU en logement et par Colebrook-White ailleurs ; critère par défaut hors logement : tableaux de l'ancien standard ("ISO 30" et "ISO 40" désignent les courbes NR 30 et NR 40) ; formes circulaire, rectangulaire, oblong et flexible ; débits saisis avec une aide réglementaire ; options métré, débit de fuite et puissance du ventilateur ; pas d'affaire de référence, réseaux d'essai.
- Rugosité des conduits d'air cherchée sur Batipédia (titres et contenu) : aucun texte de ventilation n'en donne, seulement des conduits de fumée (NF EN 13384-1, NF EN 13084-1). Repli voulu par Marius : rugosité calée sur la relation du DTU § A.2.1, environ 0,08 mm au premier calage (viscosité de l'air encore à sourcer), à 6 % près de 100 à 1 250 mm et de 2 à 8 m/s. Repérés pour plus tard, non téléchargés : NF EN 14239 (août 2004), NF DTU 68.3 P1-1-4 (avril 2017), cahier du CSTB sur la VMC hygroréglable en collectif.
- Vision et carte mises à jour (carte version 1, toujours en brouillon, sans alerte).
- Reste à faire : faire valider la carte et l'`id` proposé (`2026-11-29-calculette-gaines-ventilation`), puis coder.

# Journal

<!-- Dernière entrée en haut. Une entrée par session de travail ou par décision. Date au format AAAA-MM-JJ. -->

## 2026-12-14 (centrale : raccords superposés)

- Demande de Marius (relayée par la session des notes de calcul) : la vue ne dessinait pas les raccords superposés d'une centrale comme le fabricant les préconise ; les deux gaines restaient l'une sur l'autre.
- Au départ d'une centrale dessinée, deux raccords qui se recouvrent en plan et dont les gaines sont tracées à part se désaxent chacun vers son tracé (rectangulaire, rectangulaire vers rond, rond). Longueur : la face la plus inclinée à 30°. Au-delà d'un côté droit (NF EN 1505, figure 5 b), la pièce dévoie et n'est pas figurée dans la norme.
- Piège à son : longueur 0 (case décochée dans l'éditeur de la centrale) = aucun, sans alerte de perte non saisie. Rien de saisi : un piège d'un mètre, comme avant.
- Publié à la demande de Marius.

## 2026-12-14 (passage jour / nuit animé)

- Demande de Marius : l'animation de la Bible technique, ajoutée à la charte et recopiée par `copier.py --tout`. Publié à sa demande.

## 2026-12-14 (charte séparée des réglages propres)

- Demande de Marius, pour qu'un changement de la charte touche toutes les applications d'une commande : `src/style.css`, `src/charte.js` et `src/reseau.css` sont des copies identiques de `_modele/_outils/charte/`, à ne plus modifier ici. Les règles propres sont dans la feuille de l'outil, ses icônes dans `src/icones.js`. Le choix clair ou sombre est commun à tous les outils.
- Apparence inchangée (style calculé de chaque élément comparé avant et après).

## 2026-12-14 (boutons en icônes, publiés)

- Demande de Marius pour toute la série : Ouvrir, Enregistrer, Synthèse et Note de calcul réduits à leur icône (nom au survol), plus de rotation au survol, icône processeur et IA à quatre états pour le pilotage quand la page est reliée.
- Tests passés ; publiés sur sa demande.

## 2026-12-14 (exemples du guide, version 10 publiée)

- Retour de Marius : les exemples étaient banals, plus rapides à faire à la main. Remplacés par sept tâches longues (reporter des débits, équiper tout le réseau, comparer des solutions, passer sous un faux plafond, recopier une fiche de centrale, saisir une VMC, préparer les tableaux), à copier.
- Choisies d'après les fonctions offertes à l'assistant ; aucune n'a été essayée dans une vraie conversation. Jugés très bons par Marius, publiés sur sa demande (dev et main).

## 2026-12-14 (version 9 publiée)

- Publiée sur la demande de Marius (dev et main) : guide pour débutants, extension Claude et accroche corrigée ; page en ligne et fichier à télécharger vérifiés.
- En attente : la pose des pièces doit-elle tenir le tracé (Marius verra plus tard).

## 2026-12-14 (guide réécrit pour des débutants)

- Demande de Marius : le guide doit accompagner des personnes à l'aise ni avec Node.js ni avec une ligne de commande, ne pas valoir que pour Claude, et ne pas parler de `start.bat`.
- Aucune commande à taper : pour l'application Claude, extension à double-cliquer `pilotage-calculette-gaines.mcpb` (Node.js fourni par l'application, documentation Anthropic) ; pour ChatGPT (Codex), une demande à copier, ou le formulaire "MCP servers" de l'application (documentation OpenAI), avec l'installation de Node.js pas à pas.
- Nouveaux : `outils/faire_extension.py`, `tests/test_extension.py` (l'extension est à jour et son serveur calcule depuis l'archive extraite).
- Non essayé : l'installation de l'extension dans l'application Claude et les deux voies Codex. À faire sur un poste sans la liaison avant de diffuser le guide.
- Une extension installée ne se met pas à jour seule : après une évolution de ses modules, la refabriquer et la réinstaller.

## 2026-12-14 (accroche dans le vide, signalée par Marius ; cause de fond à décider)

- Corrigé (en local, avec la version 9) : l'accroche de saisie et les sections se posaient sur le trait de saisie, masqué depuis la version 7 ; elles se posent sur la gaine dessinée.
- Cause de fond, non corrigée : la pose des pièces allonge la gaine quand une pièce ne rentre pas dans la longueur tracée et ne rattrape pas l'écart en travers. Sur le réseau d'essai, la gaine dessinée s'écarte du tracé jusqu'à 1,13 m, et des bouches sortent au-delà du point tracé. Sources : départ de la centrale, antennes (module et flexible de 1 m), tronçons très courts. Ce défaut est apparu sur le plan avec la version 7, publiée sans contrôle de cet écart.
- Proposé à Marius : le tracé fait foi (bouches et colonnes à leur place, flexible raccourci, pas de longueur droite imposée quand la place manque, alerte sur ce qui ne tient pas). En attente de sa réponse.

## 2026-12-14 (guide du pilotage par une IA)

- Marius demande que le guide du bouton "Pilotage IA" soit dans la calculette. Version 9 : un bouton "?" à côté ouvre le mode d'emploi (installation sur un poste, mise en route, états du bouton, exemples de demandes, précautions).
- Liaison essayée de bout en bout sur une copie de travail (port à part) : connexion, lecture, modification, restauration, refus tant qu'une fenêtre est ouverte, liaison gardée après rechargement.
- Pas encore publiée : en attente de l'accord de Marius.

## 2026-12-14 (symboles et annotations du tracé, étape 2)

- Planche de 9 points (aujourd'hui, proposé, dessin validé) montrée à Marius : "tout oui", croisement A (la gaine du dessous reste coupée), appliquer et publier.
- Symboles dans `src/symboles.js`, posés sur les pièces de la 3D : emboîtement circulaire en trait caché, diffuseurs sur plénum (tracés repris des blocs de bibliothèque de Marius, mis à l'échelle du piquage), grille et flèches d'air, MR, clapet de colonne, piège à son. Flèche de traversée et étiquettes dans `src/traceur.js` : la section seule, sans répétition à portée de vue ; numéro et débit au clic.
- Au passage, deux défauts corrigés : un repère de bouche se posait sur le piège à son de la prise d'air neuf ; une bouche au bout d'une antenne très courte n'était plus reliée à sa pièce.
- Tests passés (6 pour la vue en plan). Publié en version 8 (`dev` et `main`) à la demande de Marius.

## 2026-12-14 (tracé sur plan aux vraies pièces)

- À la demande de Marius (le tracé ne ressemblait pas à la 3D), l'onglet Tracé dessine les pièces de la 3D vues de dessus, au trait : coudes, tés, culottes, transformations, flexibles, brides, clapets, pièges à son et CTA à leurs cotes, lignes cachées retirées, axe en trait mixte des conduits circulaires (`src/plan2d.js`, `tests/test_plan2d.js`). Les gestes de saisie ne changent pas ; on clique désormais sur la pièce dessinée. Pendant un glisser, la gaine reprend son tracé simple.
- Étapes suivantes convenues : 2. symboles et annotations aux conventions de dessin (planche à valider avant) ; 3. geste de saisie, à partir d'exemples de ce que Marius ne saurait pas tracer.
- Tests passés. Publié en version 7 (`dev` et `main`) à la demande de Marius.

## 2026-12-14 (pied de colonne et hauteurs par défaut, signalés par la session des notes de calcul)

- Pied de colonne : un rectangulaire qui devait tourner passait par le rond (transformation, col, transformation) avant le coude, inconstructible. Il change maintenant en une seule pièce sur la verticale, droit vers la section d'après tournée comme il faut (`preparer`, `src/assemblage3d.js`). Quand la section ne change pas, c'est une transformation 600 x 200 vers 200 x 600, faces planes.
- Réseau tracé chargé sans hauteur : l'axe est posé à la hauteur du niveau (`hg`, 2,80 m à défaut), 0,60 m pour un ventilateur, et la valeur prise est signalée (`src/api_ia.js`, `src/trace.js`). Une hauteur 0 écrite reste respectée.
- Tests passés. Publié en version 6 (`dev` et `main`) à la demande de Marius, confirmée dans la session de la calculette.

## 2026-12-14 (mise en ligne : synoptique 3D, profil de CTA aux cotes, pilotage de la page)

- Marius demande de commiter, pousser et fusionner pour essayer en ligne. Commit unique sur `dev` pour les deux sessions du jour (mêmes fichiers), `main` avancé sur `dev`.
- Part en ligne avec : le synoptique 3D et la bible des raccords (déjà sur `dev`), pas encore tous essayés par Marius ; les tableaux de dimensions tirés de normes sous licence, dont le sort reste à trancher.
- Tests passés avant le commit : 24 aéraulique, 5 catalogue, 7 CTA, 16 IA, 24 tracé, 10 VMC, 400 réseaux au hasard.

## 2026-12-14 (profil de la CTA tracé aux cotes)

- Demande de Marius : dessiner le profil de la CTA en tapant la longueur de chaque trait en orthogonal (clic de départ, direction à la souris, valeur en mm, Entrée, jusqu'à fermeture), puis la profondeur, puis les piquages comme avant.
- Fait : la grille de cases de 250 mm et le curseur de profondeur sont remplacés (`src/editeur_cta.js`, `src/cta.js`). Entrée sans valeur va à l'aplomb du départ ; les flèches du clavier donnent aussi la direction ; retour arrière (ou Ctrl+Z) annule le dernier trait et rouvre un contour fermé ; un clic sur le départ ferme ; un trait qui croise, touche ou recouvre le contour est refusé ; Échap abandonne un retracé. Cotes affichées sur le plan, profondeur saisie en mm.
- Données : `cta.contour` (sommets `[x, z]` en mm). L'ancien `profil` en cases et le volume longueur, largeur, hauteur restent lus (ce dernier désormais aux cotes exactes) ; les piquages déjà posés gardent leur place.
- Vue 3D : un seul volume au profil exact, cotes écrites quand l'arête a la place ; dimensions dans la fiche au clic. Planches : une feuille de plus par CTA dessinée (vue de face et vue de dessus cotées, piquages posés, échelle). Le calcul ne dépend que des piquages et du piège à son, pas du volume : inchangé.
- Vérifié : tests passés (7 nouveaux dans `tests/test_cta.js`, 1 de plus sur le tracé) ; parcours complet à la souris et au clavier dans un Edge sans fenêtre (L aux cotes tapées, profondeur 950, quatre piquages, vue 3D, plein écran, planche, ancien profil en cases, thème sombre, 600 px), sans erreur de console. Pas essayé par Marius.
- Choix à confirmer par Marius : la feuille CTA ajoutée aux planches ; un clic ailleurs que sur le départ ne trace rien tant qu'aucune longueur n'est tapée.
- Travaillé dans le même dépôt que la session du pilotage, sans conflit. Rien de commité, poussé ni mis en ligne.

## 2026-12-14 (pilotage : retouche ciblée et lecture courte)

- Constat de l'essai précédent : pour changer une valeur, la session devait relire tout le réseau, le réécrire et le renvoyer, avec un risque de perte à la recopie. Marius a demandé la correction le même jour.
- `gaines_modifier` : seuls les nœuds, tronçons et paramètres donnés changent (null retire une section imposée), avec ajouts et suppressions, tout ou rien ; champ inconnu ou valeur du mauvais type refusés. Sur un réseau tracé, longueur, coudes et branche donnés deviennent des valeurs imposées (sinon le tracé les recalculait en silence), et un nœud ajouté doit porter x et y (sinon la page redisposait tout le dessin).
- `gaines_lire` rend par défaut l'essentiel (ventilateurs, locaux, une ligne par tronçon, alertes), le réseau entier avec `detail: "complet"`. Mesuré : 17 000 vers 2 800 caractères sur l'exemple CTA, 91 000 vers 21 000 sur un réseau de 122 nœuds.
- Vérifié : tests passés (dont 16 IA et 7 sur le pont) ; dans le navigateur intégré, sur une copie temporaire à ports à part, débit et diamètre changés à l'écran sans autre effet. Une session ouverte avec l'ancien serveur et qui tient le lien refuse la nouvelle commande : le message dit de la fermer.
- Rien de commité, poussé ni mis en ligne.

## 2026-12-14 (page ouverte pilotée depuis une session Claude ou Codex)

- Demande de Marius : en ouvrant sa calculette dans le navigateur, qu'une session Claude ou Codex la voie et la pilote. `window.B27`, WebMCP et le serveur MCP existants ne liaient pas la page ouverte à une session. Conception proposée puis validée par Marius le jour même, essai en local.
- Cause trouvée d'abord : `cacheScope` valait "global", que Claude Code refuse : aucun outil ne se chargeait. Passé à "public".
- Construit dans la partie commune (`src/pilotage_ia.js`) : le serveur MCP écoute en plus sur `127.0.0.1:8874` et la page s'y connecte par `fetch` quand le bouton "Pilotage IA" de l'en-tête est activé (éteint par défaut, mémorisé). Outils ajoutés au serveur : `gaines_lire`, `gaines_charger`, `gaines_restaurer`.
- Plusieurs sessions : la première tient le port, les autres passent par elle et la remplacent. Plusieurs onglets : le dernier utilisé reçoit. Gardes : écoute locale, adresse et origine contrôlées (`https://mamalric.github.io`, `http://localhost:8774`), modification refusée quand une fenêtre de la page est ouverte.
- Un chargement fait par la session s'annule par Ctrl+Z, garde le niveau affiché quand le réseau est le même, et s'annonce par un message. Pied de page et `llms.txt` disent que la session lit la saisie quand le bouton est activé.
- Vérifié : tests passés (24 aéraulique, 23 tracé, 5 catalogue, 15 IA, 10 VMC, 6 sur le pont) ; dans le navigateur intégré, lecture puis débit d'une bouche changé par un serveur MCP à part (1 750 vers 2 250 m³/h à l'écran), relais entre deux serveurs, reprise après arrêt du premier, aller-retour du réseau à l'identique, annulation, rechargement de page. Défaut corrigé à l'essai : "IA : bloquée" affiché à tort sur la page locale.
- Pas vérifié : l'essai dans Opera par Marius avec une session neuve (la connexion du `claude` en ligne de commande avait expiré) ; la page en ligne sur github.io, qui demandera l'autorisation d'accès local du navigateur ; un grand réseau (la lecture de l'exemple pèse déjà 17 000 caractères).
- Rien de commité, poussé ni mis en ligne ; rien déclaré dans Codex.

## 2026-12-14 (règles R23 et R26 à R31 codées : sections et dessin des raccords)

- Relevé de Marius sur les captures du réseau d'essai, classé par cause, puis validé : "la plus plate possible" supprimée ; partie droite d'au moins une fois le diamètre et 200 mm ; piquage transformé au-delà du Ø355, seuil réglable par projet.
- Sections (le calcul change) : la plus compacte, jamais plus haute que large, 1:3 au plus (`rapportMax`) ; hauteur au moins égale au piquage rond reçu plus 20 mm, sur la longueur de même section (`piquageRondMax` 355) .
- Dessin : tronc au plus gros débit (à 5 % près, celui qui file droit, sinon celui qui va le plus loin) ; piquage du côté de sa destination ; rectangulaire né à plat, plus de section vrillée (passage par le rond) ; longueurs de même section réunies ; longueur droite minimale.
- Réseau d'essai, avant puis après : droits de moins de 10 cm 186 puis 2 ; droits sur chant 13 puis 0 ; raccords traversés à plus de 7 m/s 4 puis 0 ; rectangulaires au-delà de 1:3 20 puis 0 ; soufflage 781 puis 741 Pa. 200 réseaux au hasard : traversées 79 puis 66, aucune pièce refusée.
- Tests : 24 aéraulique, 21 tracé, 5 catalogue, 14 IA, 10 VMC ; 400 réseaux au hasard calculés sans erreur ; page vérifiée sans écran (vue, plein écran, planches, note).
- Option "la plus plate admise" retirée partout (demande de Marius) : un projet enregistré qui la portait passe à la plus compacte.
- Règle de Marius, qui remplace le seuil de 6 m (R30 réécrite, `rectCourt` retiré) : en remontant d'une bouche vers la centrale, une fois en rectangulaire on y reste, colonnes comprises. Réseau d'essai : aucun retour au rond (calcul et dessin), 43 tronçons rectangulaires, soufflage 779 Pa.
- Éditeur de CTA refait à la demande de Marius (saisie trop longue) : profil dessiné sur une grille de 250 mm, profondeur, vue 3D tournante, piquages posés au clic sur les faces (plusieurs par face), flèches montrant où part chaque gaine, pivot sur le plan (`src/cta.js`, `src/editeur_cta.js`). Chaque gaine part de sa face, contourne le caisson et rejoint son tracé ; transformation puis piège à son au piquage.
- Couleurs des réseaux (Marius) : soufflage magenta, reprise vert, air neuf bleu ; rejet et extraction inchangés.
- Boucles introduites par la règle du tronc corrigées : à section égale le conduit droit reste le principal ; une bouche dans l'axe se pique à l'opposé du virage.
- Reste : traversées entre soufflage et reprise superposés au même endroit du tracé (R20). Commité et poussé sur `dev` à la demande de Marius ; rien sur `main`.

## 2026-12-14 (bible des raccords et règles d'usage)

- Flexible aux bouches : 1 m par défaut à chaque bouche (hypothèse de Marius), compté droit, sans les 2 m par coude du NF DTU 68.3 P1-1-1 § A.3.5.1. L'exemple passe de 698 à 699 Pa au soufflage et de 481 à 482 Pa à l'extraction. Un réseau enregistré avec 0 le garde.
- Flexible au plus fin (formule du DTU gardée, choix de Marius) : quand la bouche d'une antenne tracée a une autre hauteur que la gaine, longueur développée d'une courbe en S au rayon de 1,5 diamètre (hypothèse : piquage latéral du plénum), sans coude rigide ; alerte au-delà de la longueur admise ; sinon 1 m.
- Demande de Marius : plus aucune pièce ni raccordement irréalisable ; une bible paramétrique des pièces comme seule source, puis des règles d'usage écrites en français et traduites en code.
- `src/catalogue.js` : 25 pièces (NF EN 1505 et 1506, formules, tableaux de combinaisons, niveaux normalisée, complémentaire, sur mesure, refusée). `bible.html` les montre et les règle ; `src/regles.js` porte les règles numérotées, à valider.
- Vue 3D branchée sur la bible (demande de Marius) : `src/assemblage3d.js` pose les pièces du catalogue bout à bout, chaque partie droite visant son point tracé ; une pièce ne se déforme jamais, la gaine s'allonge ; une bouche se raccorde par gaine rigide, flexible et plénum, sans coude ; reprise, extraction et rejet sous le soufflage ; un décroché de moins de 30 cm est absorbé.
- Mesure avant et après, sur le réseau d'essai : traversées de gaines 114 puis 11, pièces hors bible 0, pièces refusées 0 ; sur 200 réseaux tirés au hasard : traversées 138 puis 79, pièces refusées 0, 26 départs plus gros que le conduit signalés et agrandis avant le piquage.
- Reste : les 11 traversées du réseau d'essai, près des colonnes et du caisson ; le dessin absorbe des décrochés que le calcul compte encore comme des coudes.
- Demande de Marius, pour faire ses captures de ce qui cloche : vue 3D en plein écran (bouton au-dessus du synoptique), qu'on tourne, déplace et zoome ; un clic sur une pièce donne sa fiche (tronçon, nom, cotes). La scène de `src/vue3d.js` est partagée avec la vue d'image et les planches.
- Décision de Marius : flexible de 1 m par défaut, jusqu'à 2 m si la géométrie l'impose (`flexBoucheMax`) ; au-delà, la gaine rigide parcourt le reste de la descente, au calcul comme au dessin (information, pas une alerte). R01 réécrite.
- Longueur de flexible dans les textes : 2 m par bouche en habitat (NF DTU 68.3 P1-1-2 § 7.4.4, P1-1-4 § 5.1.1.1 et 7.4.4), 3 m avec deux coudes au plus en maison individuelle double flux (P1-1-4 § 5.1.1.2) ; en ERP, pour un flexible M1 reliant des terminaux dans le même local, 6 m, et 3 m aux diamètres intérieurs de 315 mm et plus (arrêté du 25 juin 1980, art. CH 32 § 1, rédaction du 29 juillet 2025).
- Défaut de la vue précédente (bouts des coudes inclinés de 14 mm sur un Ø250) disparu avec le branchement.
- Avant toute mise en ligne : les tableaux de combinaisons viennent de normes sous licence, à trancher.

## 2026-12-14 (synoptique 3D : raccords, organes et bugs de tracé)
- Retour de Marius sur les vues du réseau d'essai : rendu à améliorer (flexibles, raccords, tés, culottes, transformations, modules, clapets coupe-feu), conformité à la norme, bugs de tracé.
- Causes trouvées : le tri des faces "à la peinture" faisait traverser le caisson par les gaines ; les quatre réseaux partaient du même point ; soufflage et reprise superposés au tracé se mélangeaient ; une dérivation était deux coudes croisés ; aucun accessoire n'était dessiné.
- Nouveau rendu à profondeur par pixel (`src/rendu3d.js`) et bibliothèque de pièces (`src/pieces3d.js`) : coude, té, piquage droit ou à 45°, culotte, transformation, bouchon, brides, flexible, clapet coupe-feu, module de débit, silencieux, registre, batterie, bouche, grille, caisson. Raccords circulaires d'après les exemples de la NF EN 1506 (septembre 2007) ; les symboles de la NF EN 12792 (décembre 2003) valent pour les schémas, pas pour cette vue.
- Ajouté : réglage "Flexible aux bouches" (0 par défaut), compté par la formule du NF DTU 68.3 P1-1-1 § A.3.5.1 et cité dans la note ; types d'accessoires module de débit constant et variable.
- Vérifié : 12, 21, 10 et 14 tests ; page dans un Edge sans fenêtre (vue 3D, clic sur une pièce, planches en 5 s pour 16 feuilles, note) ; planche des 20 pièces à faire valider. Rien de commité ni publié.
- Retours de Marius sur la version locale, corrigés : des raccords qui n'existent pas (deux colonnes fondues en une puis séparées sur 20 cm ; dans ma reconstruction d'essai, des colonnes redescendant à travers la CTA) ; un module de débit constant est une cartouche dans la gaine, sans boîtier ni moteur (bague de couleur seule) ; entre circulaire et rectangulaire, une seule pièce de transformation : le conduit garde sa forme s'il la garde après le raccord (seul le piquage se transforme), et se transforme avant s'il repart dans l'autre.
- Aussi : colonnes d'une même trémie dessinées côte à côte ; petite branche à côté d'un gros coude en piquage sur une longueur droite ; décrochés de moins de 30 cm absorbés et parties droites trop courtes allongées pour le dessin ; coude vertical cintré sur la hauteur. 14 tests sur le tracé.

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

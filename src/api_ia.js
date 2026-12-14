/* Calculette Gaines de ventilation : pilotage par une IA, selon la convention commune des
   calculettes B27 "b27-outil 1" (prototypée sur la Calculette Eau froide, docs/pilotage-ia.md de
   ce projet-là). Ce fichier décrit les outils (nom, rôle, schéma JSON des entrées), complète un
   réseau saisi par un agent (valeurs par défaut), lance le moteur et rend un résumé fait pour être
   lu par un agent : conformité, valeurs clés en unités explicites, alertes qui citent le texte de
   référence, hypothèses. Il sert aussi la page (valeurs par défaut des composants, exemple, aide au
   débit réglementaire).
   Sans dépendance ni accès au DOM : le même fichier sert à la page (window.B27_IA, exposé en
   window.B27 et en outils WebMCP), au serveur MCP (src/mcp_serveur.js), à la description publiée
   (b27-outil.json) et aux tests (Node). Actions de la page, window.B27, WebMCP et boucle du
   serveur MCP : partie commune des outils B27 (src/pilotage_ia.js, chargée avant ce fichier). */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const charge = (fichier, global) => { if (racine && racine[global]) return racine[global]; try { return enNode ? require(fichier) : null; } catch (e) { return null; } };
  const A = charge("./aeraulique.js", "AERAU");
  const DON = charge("./donnees.js", "DONNEES_GV");
  const C = charge("./pilotage_ia.js", "PILOTAGE_IA");   // partie commune du pilotage par une IA

  const CONVENTION = C.CONVENTION;
  const OUTIL = {
    id: "calculette-gaines-ventilation",
    nom: "Calculette Gaines de ventilation",
    version: "1",
    url: "https://mamalric.github.io/calculette-gaines-ventilation/",
    description: "Dimensionnement des gaines des réseaux d'air (CTA, caissons d'extraction ou d'insufflation, bouches, prises d'air neuf, rejets) : sections proposées ou contrôlées (NF EN 1506, NF EN 1505, oblongs), vitesses, pertes de charge linéaires et singulières selon l'annexe A du NF DTU 68.3 P1-1-1 (juin 2013), circuit le plus défavorisé, pression, puissance et classe SFP de chaque ventilateur (NF EN 16798-3), fuites par classe d'étanchéité, métré.",
    avertissement: "Outil d'aide au dimensionnement à usage professionnel : il ne remplace pas le jugement de l'ingénieur, qui vérifie les hypothèses et signe la note."
  };
  const arr = (x, d = 3) => x == null || !isFinite(x) ? null : Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
  const copie = x => JSON.parse(JSON.stringify(x == null ? {} : x));

  /* ------------------------------------------------------------------ composants par défaut */
  // FD CEN/TR 16798-4 (octobre 2017), tableau 11 : pertes de charge types, au niveau choisi
  function composantsDefaut(appareil, niveau) {
    const C = DON.COMPOSANTS, n = niveau || "normale";
    const c = (cle, cote, nom) => ({ nom: nom || C[cle].nom, cote, pa: C[cle].pa[n], ref: cle });
    if (appareil === "caisson" || appareil === "vmc") return [];
    if (appareil === "insufflation") return [c("filtre_f7", "soufflage"), c("batterie_chaude", "soufflage")];
    return [c("filtre_f7", "soufflage", "Filtre F7, air neuf"), c("recuperateur_h2", "soufflage", "Récupérateur de chaleur, côté air neuf"), c("batterie_chaude", "soufflage"), c("batterie_froide", "soufflage"),
      c("filtre_f7", "extraction", "Filtre, air repris"), c("recuperateur_h2", "extraction", "Récupérateur de chaleur, côté air repris")];
  }

  /* ------------------------------------------------------------------ schéma du réseau */
  const ENUM_RESEAU = Object.keys(A.RESEAUX), ENUM_APPAREIL = Object.keys(A.APPAREILS);
  function schema() {
    return {
      type: "object",
      description: "Réseau d'air ramifié (arbre) : un ou plusieurs ventilateurs (type source), des nœuds de dérivation, des bouches (type groupe : bouches de soufflage, de reprise ou d'extraction, prises d'air neuf, rejets) et les tronçons qui les relient. Chaque tronçon qui part d'un ventilateur porte son réseau (soufflage, reprise, extraction, air_neuf, rejet) ; les tronçons en aval en héritent. Les coordonnées x et y sont facultatives : sans elles, ou sans plan = 1, la page place le réseau sur un plan vierge en gardant les longueurs saisies. Avec plan = 1, x et y sont des mètres sur le plan et les longueurs et coudes se mesurent sur le tracé.",
      required: ["noeuds", "troncons"],
      properties: {
        projet: { type: "string", description: "Nom de l'affaire." },
        plan: { type: "integer", enum: [1], description: "Présent quand le réseau est tracé en plan : x et y des nœuds en mètres (y vers le bas), longueur et coudes de chaque tronçon mesurés sur le tracé (sommets pts, hauteurs des nœuds, altitudes des niveaux), sauf lonMan et coudesMan." },
        parametres: {
          type: "object",
          properties: {
            usage: { type: "string", enum: ["habitation", "tertiaire"], default: "tertiaire", description: "habitation : domaine du NF DTU 68.3 P1-1-1 (vitesses du § 5.2 contrôlées, pertes linéaires du § A.2.1) ; tertiaire : méthode reprise hors domaine, Colebrook-White calé sur le DTU." },
            critere: { type: "string", enum: ["abaque", "vitesse", "perte"], default: "abaque", description: "Critère de dimensionnement : abaque (débit admis par section, ancien standard de l'équipe, selon ambiance), vitesse (vitesses maximales), perte (perte linéique visée)." },
            ambiance: { type: "string", enum: ["nr30", "nr40", "industriel"], default: "nr30", description: "Ambiance des locaux pour le critère abaque (courbes NR 30, NR 40, ou industriel)." },
            perteCible: { type: "number", default: 1, description: "Perte linéique visée en Pa/m (critère perte)." },
            vitesses: { type: "object", description: "Vitesses maximales en m/s hors logement (critère vitesse) : principal, colonne, terminal. En logement, celles du NF DTU 68.3 P1-1-1 § 5.2 s'appliquent (6, 5, 4 m/s).", properties: { principal: { type: "number" }, colonne: { type: "number" }, terminal: { type: "number" } } },
            forme: { type: "string", enum: ["circulaire", "mixte", "rectangulaire", "oblong"], default: "circulaire", description: "Forme par défaut des gaines. mixte : circulaire jusqu'au diamètre seuil, au-delà rectangulaire la plus compacte de hauteur plat au plus, plus haute si un piquage rond l'exige ; en remontant vers le ventilateur, une fois en rectangulaire on y reste, les autres colonnes en circulaire." },
            seuil: { type: "number", default: 200, description: "Forme mixte : plus grand diamètre circulaire sur les parties horizontales, mm." },
            plat: { type: "number", default: 200, description: "Forme mixte : hauteur des gaines rectangulaires, mm." },
            dmin: { type: "number", default: 125, description: "Forme mixte : plus petit diamètre posé, mm." },
            rapportMax: { type: "number", default: 3, description: "Rectangulaire : rapport des côtés au plus (3 : règle d'usage ; les tableaux de la NF EN 1505 vont à 4)." },
            piquageRondMax: { type: "number", default: 355, description: "Forme mixte : un rectangulaire grandit en hauteur pour recevoir un piquage rond jusqu'à ce diamètre, mm ; au-delà le piquage se transforme." },
            coefLongueur: { type: "number", default: 1, description: "Réseau tracé : coefficient appliqué aux longueurs mesurées." },
            hauteurMax: { type: "number", default: 0, description: "Hauteur disponible en mm (0 : sans limite)." },
            materiau: { type: "string", enum: ["lisse", "beton"], default: "lisse", description: "Conduits : tôle ou lisses (k = 3e6), béton (k = 5e6), NF DTU 68.3 P1-1-1 § A.2.1." },
            rayon: { type: "string", default: "standard", description: "Géométrie des coudes (voir gaines_catalogue, rayons)." },
            flexBouche: { type: "number", default: 1, description: "Longueur de flexible au raccordement de chaque bouche, m (1 par défaut, 0 : aucun ; longueur développée réelle quand la bouche d'un réseau tracé a une autre hauteur que la gaine), prise sur la longueur de l'antenne, calculée par NF DTU 68.3 P1-1-1 § A.3.5.1, sans majoration pour coude." },
            flexBoucheMax: { type: "number", default: 2, description: "Longueur de flexible admise au plus quand la géométrie l'impose, m (2 par défaut). Au-delà, la gaine rigide parcourt le reste de la descente." },
            piquage: { type: "integer", enum: [90, 45], default: 90, description: "Angle des piquages des tés, en degrés. 45 ne change que la branche piquée en divergence (soufflage, rejet) : NF DTU 68.3 P1-1-1 § A.3.2.4 en circulaire, tableau A.11 en rectangulaire. En confluence (reprise, extraction, air neuf) et pour un piquage circulaire sur conduit rectangulaire, les pertes à 90° sont conservées et signalées." },
            etancheite: { type: ["string", "null"], default: null, description: "Classe d'étanchéité des réseaux (voir gaines_catalogue) ; null : fuites non comptées." },
            niveauComposants: { type: "string", enum: ["faible", "normale", "importante"], default: "normale", description: "Niveau des pertes par défaut des bouches et composants (FD CEN/TR 16798-4, tableau 11)." },
            rendement: { type: "number", default: 0.5, description: "Rendement global par défaut des ventilateurs (puissance absorbée)." },
            etages: { type: "array", description: "Niveaux du bas vers le haut, altitude du plancher en m.", items: { type: "object", required: ["nom", "altitude"], properties: { nom: { type: "string" }, altitude: { type: "number" }, hg: { type: "number", description: "Hauteur de l'axe des gaines au-dessus du plancher, m (défaut 2,8)." } } } }
          }
        },
        noeuds: {
          type: "array",
          items: {
            type: "object", required: ["id", "type"],
            properties: {
              id: { type: "string" }, nom: { type: "string" },
              type: { type: "string", enum: ["source", "noeud", "groupe"], description: "source : ventilateur ; noeud : dérivation ou coude ; groupe : bouche, prise d'air neuf ou rejet (extrémité)." },
              appareil: { type: "string", enum: ENUM_APPAREIL, description: "Ventilateur : cta (double flux), caisson (extraction simple flux), insufflation, vmc (caisson de VMC collective autoréglable de logements, NF DTU 68.3 P1-1-2 : foisonnement par colonne, fuites forfaitaires, sections du tableau 1, dépression de l'extracteur aux débits maximal et minimal)." },
              fuites: { type: "string", enum: ["neuf", "joints", "autre"], default: "neuf", description: "Ventilateur vmc : fuites comptées au droit de chaque bouche (NF DTU 68.3 P1-1-2 § 5.1.5.1). neuf : 12 % du débit foisonné ; joints : 5 % (accessoires à joints de classe C au moins sur tout le réseau) ; autre : tauxFuite (démarche qualité sur l'étanchéité)." },
              tauxFuite: { type: "number", minimum: 0, description: "Ventilateur vmc, fuites autre : taux de fuite en % du débit foisonné de chaque bouche." },
              zone: { type: "string", enum: ["H1", "H2", "H3"], description: "Ventilateur vmc : zone climatique du tirage thermique (§ 5.1.9.2 : 1, 0,85 ou 0,75 Pa par mètre de dénivellation entre le rejet et la bouche la plus défavorisée). Absente : tirage non compté." },
              dpMin: { type: "number", description: "Ventilateur ou bouche de VMC : bas de la plage de pression d'utilisation des bouches, Pa (fabricant). Défaut 50 Pa, valeur de l'exemple du § B.3.6 du NF DTU 68.3 P1-1-2." },
              dpMax: { type: "number", description: "Ventilateur ou bouche de VMC : haut de la plage de pression d'utilisation des bouches, Pa (fabricant). Défaut 160 Pa, valeur de l'exemple du § B.3.6." },
              pvmc1: { type: "number", description: "Ventilateur vmc : dépression choisie au débit maximal, Pa. Contrôlée contre l'inégalité (1) du § B.3.4 ; rend la pression vue par chaque bouche." },
              pvmc2: { type: "number", description: "Ventilateur vmc : dépression choisie au débit minimal, Pa. Contrôlée contre l'inégalité (2) du § B.3.4." },
              composants: { type: "array", description: "Ventilateur : composants internes { nom, cote (soufflage ou extraction), pa }. Absent : valeurs par défaut du tableau 11 du FD CEN/TR 16798-4.", items: { type: "object", properties: { nom: { type: "string" }, cote: { type: "string", enum: ["soufflage", "extraction"] }, pa: { type: "number" } } } },
              rendement: { type: "number", description: "Ventilateur : rendement global." },
              cta: { type: "object", description: "CTA : contour (profil vu de face : sommets [x, z] en mm, côtés horizontaux ou verticaux, sans croisement ; l'ancien profil en cases de 250 mm, \"i,k\", reste lu), profondeur en mm, tour (0, 90, 180 ou 270 sur le plan) et branches : { soufflage, reprise, air_neuf, rejet } : { face (x+, x-, y+, y-, z+, z-), pos [x, y, z] en mm, forme (circulaire ou rectangulaire), d ou l et h (piquage, mm), piegeL (longueur du piège à son, mm ; 0 : pas de piège sur ce piquage), piegePa (sa perte de charge, Pa) }. Chaque piquage reçoit une transformation à la section du réseau puis, sauf piegeL à 0, un piège à son. Deux piquages superposés dont les gaines sont tracées côte à côte reçoivent une transformation désaxée.", properties: { contour: { type: "array", items: { type: "array", items: { type: "number" } } }, profil: { type: "array", items: { type: "string" } }, profondeur: { type: "number" }, tour: { type: "number", enum: [0, 90, 180, 270] }, branches: { type: "object", additionalProperties: { type: "object", properties: { face: { type: "string", enum: ["x+", "x-", "y+", "y-", "z+", "z-"] }, pos: { type: "array", items: { type: "number" } }, forme: { type: "string", enum: ["circulaire", "rectangulaire"] }, d: { type: "number" }, l: { type: "number" }, h: { type: "number" }, piegeL: { type: "number" }, piegePa: { type: "number" } } } } } },
              debit: { type: "number", description: "Bouche : débit en m3/h (VMC : débit maximal de la bouche). Prise d'air neuf ou rejet : facultatif (par défaut le débit du côté du ventilateur)." },
              debitMin: { type: "number", description: "Bouche de VMC bi-débit : débit minimal en m3/h. Absent : débit unique." },
              temporisee: { type: "boolean", description: "Bouche de VMC dont le débit de pointe est temporisé (20 à 30 min) : entre dans le foisonnement de sa colonne (NF DTU 68.3 P1-1-1 § 5.1.8)." },
              gaz: { type: "boolean", description: "Bouche de VMC raccordée à un appareil à gaz : pas de foisonnement dans sa colonne (NF DTU 68.3 P1-1-1 § 5.1.8)." },
              nombre: { type: "integer", minimum: 1, description: "Bouche : nombre de bouches identiques." },
              perte: { type: "number", description: "Bouche : perte propre en Pa (fabricant). Absente : tableau 11 du FD CEN/TR 16798-4. Non utilisée en VMC : la bouche est contrôlée par sa plage de pression (dpMin, dpMax)." },
              rejetVertical: { type: "boolean", description: "Rejet en logement : false si le jet ne peut pas être dirigé vers le haut (+20 Pa, NF DTU 68.3 P1-1-1 § 5.1.11)." },
              logement: { type: "boolean", description: "Nœud en logement : entrée de logement, l'aval est la partie individuelle (4 m/s)." },
              etage: { type: "integer", minimum: 0, description: "Indice du niveau dans parametres.etages." },
              hauteur: { type: "number", description: "Hauteur de l'axe au-dessus du plancher, m. Non donnée sur un réseau tracé : parametres.etages.hg du niveau (2,80 m à défaut), 0,60 m pour un ventilateur." },
              x: { type: "number" }, y: { type: "number" }
            }
          }
        },
        troncons: {
          type: "array",
          items: {
            type: "object", required: ["id", "de", "vers"],
            properties: {
              id: { type: "string" }, de: { type: "string", description: "Nœud côté ventilateur." }, vers: { type: "string" },
              longueur: { type: "number", description: "Longueur développée en m. Réseau tracé (plan = 1) : recalculée d'après le tracé." },
              pts: { type: "array", description: "Réseau tracé : sommets intermédiaires { x, y } des coudes du tronçon, en mètres.", items: { type: "object", properties: { x: { type: "number" }, y: { type: "number" } } } },
              lonMan: { type: "number", description: "Réseau tracé : longueur imposée à la place de la longueur mesurée, m." },
              coudesMan: { type: "object", description: "Réseau tracé : coudes imposés à la place de ceux du tracé.", properties: { c90: { type: "integer" }, c45: { type: "integer" } } },
              brancheMan: { type: "string", enum: ["direct", "derivation"], description: "Réseau tracé : passage direct ou dérivation imposé à la place de la géométrie." },
              reseau: { type: "string", enum: ENUM_RESEAU, description: "Sur un tronçon qui part du ventilateur seulement." },
              forme: { type: "string", enum: ["circulaire", "rectangulaire", "oblong", "flexible"] },
              d: { type: "number", description: "Diamètre imposé, mm." }, l: { type: "number", description: "Largeur imposée, mm." }, h: { type: "number", description: "Hauteur imposée, mm." },
              hauteurMax: { type: "number", description: "Hauteur disponible sur ce tronçon, mm." },
              ambiance: { type: "string", enum: ["nr30", "nr40", "industriel"] },
              coudes90: { type: "integer", minimum: 0 }, coudes45: { type: "integer", minimum: 0 },
              piquage: { type: "integer", enum: [90, 45], description: "Angle du piquage à l'origine du tronçon (sa dérivation sur le tronçon qui l'alimente), en degrés. Absent : parametres.piquage." },
              branche: { type: "string", enum: ["direct", "derivation"], description: "Té à l'origine du tronçon : passage direct ou dérivation. Déduit du tracé quand les nœuds ont des coordonnées ; sans coordonnées : la valeur saisie (si une branche du nœud en porte une, les autres sont des dérivations), sinon la branche de plus fort débit est le passage direct." },
              accessoires: { type: "array", items: { type: "object", properties: { nom: { type: "string" }, pa: { type: "number", description: "Perte en Pa (fabricant)." }, zeta: { type: "number" } } } }
            }
          }
        }
      }
    };
  }

  /* ------------------------------------------------------------------ complétion */
  function completer(entree) {
    const r = copie(entree), ajouts = [], erreurs = [];
    r.parametres = Object.assign(copie(A.PARAMETRES_DEFAUT), r.parametres || {});
    for (const k of Object.keys(A.PARAMETRES_DEFAUT)) if (!entree.parametres || entree.parametres[k] === undefined) ajouts.push(`parametres.${k} = ${JSON.stringify(A.PARAMETRES_DEFAUT[k])} (défaut)`);
    if (!Array.isArray(r.parametres.etages) || !r.parametres.etages.length) { r.parametres.etages = [{ nom: "RDC", altitude: 0 }]; ajouts.push("parametres.etages = RDC à 0 m (défaut)"); }
    const verif = (val, liste, nom) => { if (val != null && !liste.includes(val)) erreurs.push(`${nom} : ${JSON.stringify(val)} inconnu ; valeurs admises : ${liste.join(", ")}.`); };
    const p = r.parametres;
    verif(p.usage, ["habitation", "tertiaire"], "parametres.usage"); verif(p.critere, ["abaque", "vitesse", "perte"], "parametres.critere");
    verif(p.ambiance, ["nr30", "nr40", "industriel"], "parametres.ambiance"); verif(p.forme, ["circulaire", "mixte", "rectangulaire", "oblong"], "parametres.forme");
    verif(p.materiau, Object.keys(DON.K_DTU).filter(k => k !== "flexible"), "parametres.materiau");
    verif(p.piquage, [90, 45], "parametres.piquage");
    if (p.etancheite != null) verif(p.etancheite, Object.keys(DON.ETANCHEITE.classes), "parametres.etancheite");
    r.noeuds = Array.isArray(r.noeuds) ? r.noeuds : []; r.troncons = Array.isArray(r.troncons) ? r.troncons : [];
    const ids = new Set();
    let vmc = false, sansHauteur = 0;
    for (const n of r.noeuds) {
      if (!n.id) { erreurs.push("Un nœud sans id."); continue; }
      if (ids.has(n.id)) erreurs.push(`Nœud ${n.id} en double.`); ids.add(n.id);
      verif(n.type, ["source", "noeud", "groupe"], `noeuds[${n.id}].type`);
      if (n.etage == null) n.etage = 0;
      // réseau tracé : sans hauteur donnée, l'axe du niveau, comme à l'outil Tracé (jamais au ras du plancher)
      if (n.hauteur == null && r.plan) { n.hauteur = n.type === "source" ? 0.6 : charge("./trace.js", "TRACE").hauteurAxe(r, n.etage); sansHauteur++; }
      if (n.type === "source") {
        if (!n.appareil) { n.appareil = "cta"; ajouts.push(`${n.id}.appareil = cta (défaut)`); }
        verif(n.appareil, ENUM_APPAREIL, `noeuds[${n.id}].appareil`);
        if (n.cta && n.cta.contour != null) { const K = charge("./cta.js", "CTA"), e = K && K.controler(n.cta.contour); if (e) erreurs.push(`noeuds[${n.id}].cta.${e}`); }
        if (!Array.isArray(n.composants)) { n.composants = composantsDefaut(n.appareil, p.niveauComposants); ajouts.push(`${n.id}.composants : valeurs du FD CEN/TR 16798-4 tableau 11 (${n.composants.map(c => c.nom + " " + c.pa + " Pa").join(", ") || "aucun"})`); }
        if (!n.nom) n.nom = n.id;
        if (n.appareil === "vmc") {
          verif(n.fuites, ["neuf", "joints", "autre"], `noeuds[${n.id}].fuites`); verif(n.zone, ["H1", "H2", "H3"], `noeuds[${n.id}].zone`);
          if (!n.fuites) { n.fuites = "neuf"; ajouts.push(`${n.id}.fuites = neuf : 12 % du débit foisonné de chaque bouche (NF DTU 68.3 P1-1-2 § 5.1.5.1)`); }
          if (n.fuites === "autre" && !(Number(n.tauxFuite) >= 0)) { n.tauxFuite = 12; ajouts.push(`${n.id}.tauxFuite = 12 % (défaut)`); }
          if (n.dpMin == null || n.dpMax == null) ajouts.push(`${n.id} : plage de pression des bouches ${n.dpMin ?? DON.VMC.plageExemple[0]} à ${n.dpMax ?? DON.VMC.plageExemple[1]} Pa (exemple du § B.3.6, à remplacer par celle du fabricant)`);
          if (!n.zone) ajouts.push(`${n.id} : tirage thermique non compté (zone absente)`);
          vmc = true;
        }
      }
      if (n.type === "groupe") n.seul = true;
    }
    if (sansHauteur) ajouts.push(`hauteur absente sur ${sansHauteur} nœud(s) du réseau tracé : axe des gaines du niveau (parametres.etages.hg, 2,80 m à défaut), ventilateurs à 0,60 m (à vérifier)`);
    const tids = new Set();
    for (const t of r.troncons) {
      if (!t.id) { erreurs.push("Un tronçon sans id."); continue; }
      if (tids.has(t.id)) erreurs.push(`Tronçon ${t.id} en double.`); tids.add(t.id);
      if (!ids.has(t.de)) erreurs.push(`Tronçon ${t.id} : nœud de départ ${t.de} inconnu.`);
      if (!ids.has(t.vers)) erreurs.push(`Tronçon ${t.id} : nœud d'arrivée ${t.vers} inconnu.`);
      if (t.longueur == null && !r.plan) { t.longueur = 5; ajouts.push(`${t.id}.longueur = 5 m (défaut)`); }
      if (t.reseau != null) verif(t.reseau, ENUM_RESEAU, `troncons[${t.id}].reseau`);
      if (t.forme != null) verif(t.forme, ["circulaire", "rectangulaire", "oblong", "flexible"], `troncons[${t.id}].forme`);
      if (t.piquage != null) verif(t.piquage, [90, 45], `troncons[${t.id}].piquage`);
      const a = r.noeuds.find(n => n.id === t.de);
      if (a && a.type === "source" && !t.reseau) {
        const deja = new Set(r.troncons.filter(u => u.de === a.id && u.reseau).map(u => u.reseau));
        const ordre = (A.APPAREILS[a.appareil] || A.APPAREILS.cta).reseaux;
        t.reseau = ordre.find(x => !deja.has(x)) || ordre[0];
        ajouts.push(`${t.id}.reseau = ${t.reseau} (déduit de l'ordre des départs : à vérifier)`);
      }
    }
    if (vmc && (!entree.parametres || entree.parametres.usage === undefined)) {
      p.usage = "habitation";
      const i = ajouts.indexOf(`parametres.usage = ${JSON.stringify(A.PARAMETRES_DEFAUT.usage)} (défaut)`);
      ajouts.splice(i < 0 ? ajouts.length : i, i < 0 ? 0 : 1, "parametres.usage = habitation (VMC collective de logements)");
    }
    // réseau tracé : longueurs, coudes et tés se lisent sur la géométrie
    if (r.plan && !erreurs.length && r.noeuds.every(n => n.x != null && n.y != null)) charge("./trace.js", "TRACE").deriver(r);
    return { reseau: r, ajouts, erreurs };
  }

  /* ------------------------------------------------------------------ résumé pour un agent */
  function resume(r, res, complement) {
    const c = complement || { ajouts: [], erreurs: [] };
    const nom = id => { const n = r.noeuds.find(x => x.id === id); return n ? (n.nom || n.id) : id; };
    const hautes = res.alertes.filter(a => a.niveau === "haute");
    const erreurs = [...c.erreurs, ...res.erreurs];
    const conforme = !erreurs.length && !hautes.length;
    const ventilateurs = [];
    for (const s of Object.values(res.systemes)) for (const [cote, x] of Object.entries(s.cotes))
      ventilateurs.push({ id: s.id, nom: s.nom, appareil: s.appareil, cote, q_m3h: arr(x.q, 1), p_reseaux_pa: arr(x.pReseau, 1), circuits: x.details.map(d => ({ reseau: d.reseau, p_pa: arr(d.p, 1), bouche: nom(d.noeud) })), p_composants_pa: arr(x.pComposants, 1), p_totale_pa: arr(x.pTotale, 1), rendement: x.rendement, puissance_kw: arr(x.puissance != null ? x.puissance / 1000 : null), sfp_w_par_m3s: arr(x.sfp, 0), classe_sfp: x.classeSfp });
    const plage = w => w && w[0] <= w[1] + 1e-9 ? [arr(w[0], 1), arr(w[1], 1)] : null;
    const vmc = Object.values(res.systemes).filter(s => s.vmc).map(s => { const v = s.vmc; return {
      id: s.id, nom: s.nom, fuites: v.mode, taux_fuite_pct: arr(v.taux * 100, 1), zone: v.zone,
      q_debit_max_m3h: arr(v.Q1, 1), q_debit_min_m3h: arr(v.Q2, 1),
      depression_admise_debit_max_pa: plage(v.w1), depression_admise_debit_min_pa: plage(v.w2), depression_constante_pa: plage(v.wc),
      depression_choisie_pa: v.pvmc1 != null || v.pvmc2 != null ? { debit_max: v.pvmc1, debit_min: v.pvmc2 } : null,
      rejet_pa: arr(v.rejet, 1),
      colonnes: v.colonnes.map(c => ({ nom: c.nom, bouches: c.nb, temporisees: c.N, k: c.k, gaz: c.gaz, q_max_m3h: arr(c.qMax, 1), q_foisonne_m3h: arr(c.qFoisonne, 1) })),
      bouches: v.bouches.map(x => ({ id: x.id, nom: x.nom, colonne: x.colonne ? (v.colonnes.find(c => c.cle === x.colonne) || {}).nom || x.colonne : null, q_max_m3h: arr(x.QM, 1), q_min_m3h: arr(x.Qm, 1), q_foisonne_m3h: arr(x.Qdf, 1), fuite_m3h: arr(x.fuite, 2),
        dp_reseau_debit_max_pa: arr(x.DP1, 1), dp_reseau_debit_min_pa: arr(x.DP2, 1), plage_bouche_pa: [x.dpMin, x.dpMax],
        ...(x.dpBouche1 ? { dp_bouche_debit_max_pa: x.dpBouche1.map(y => arr(y, 1)), ok_debit_max: x.ok1 } : {}), ...(x.dpBouche2 ? { dp_bouche_debit_min_pa: x.dpBouche2.map(y => arr(y, 1)), ok_debit_min: x.ok2 } : {}) }))
    }; });
    const motVmc = v => `${v.nom} : dépression admise ${v.depression_admise_debit_max_pa ? v.depression_admise_debit_max_pa.join(" à ") + " Pa" : "aucune"} au débit maximal, ${v.depression_admise_debit_min_pa ? v.depression_admise_debit_min_pa.join(" à ") + " Pa" : "aucune"} au débit minimal`;
    const verdict = erreurs.length ? `Réseau invalide : ${erreurs[0]}` :
      (ventilateurs.length ? ventilateurs.map(v => `${v.nom} ${v.cote} ${v.q_m3h} m3/h sous ${v.p_totale_pa} Pa`).join(" ; ") : "Aucun réseau raccordé à un ventilateur") +
      (vmc.length ? " ; " + vmc.map(motVmc).join(" ; ") : "") +
      (hautes.length ? ` ; ${hautes.length} alerte(s) à traiter.` : " ; aucune alerte bloquante.");
    return {
      conforme, verdict,
      methode: { pertes_singulieres: "NF DTU 68.3 P1-1-1 (juin 2013), annexe A", pertes_lineaires: res.methode === "dtu" ? "NF DTU 68.3 P1-1-1 § A.2.1" : `Colebrook-White, rugosité calée sur le § A.2.1 : ${arr(A.CALAGE.eps * 1000, 4)} mm`, critere: r.parametres.critere, usage: r.parametres.usage },
      ventilateurs,
      ...(vmc.length ? { vmc } : {}),
      troncons: r.troncons.filter(t => res.troncons[t.id]).map(t => { const x = res.troncons[t.id]; return { id: t.id, de: t.de, vers: t.vers, reseau: x.reseau, q_m3h: arr(x.q, 1), fuite_m3h: arr(x.fuite, 2), section: x.section ? A.libelle(x.section) : null, regle: x.regle, v_ms: arr(x.v, 2), R_pa_par_m: arr(x.R, 3), L_m: x.L, dp_lineaire_pa: arr(x.dpLin, 2), singulieres: x.singulieres.map(z => ({ nom: z.nom, zeta: arr(z.zeta, 3), dp_pa: arr(z.dp, 2) })), dp_pa: arr(x.dp, 2) }; }),
      bouches: r.noeuds.filter(n => res.noeuds[n.id]).map(n => { const x = res.noeuds[n.id]; return { id: n.id, nom: n.nom || n.id, reseau: x.reseau, q_m3h: arr(x.q, 1), perte_pa: arr(x.perte, 1), p_circuit_pa: arr(x.p, 1), a_equilibrer_pa: arr(x.exces, 1) }; }),
      metre: res.metre.map(m => ({ section: m.section, forme: m.forme, longueur_m: arr(m.L, 2), surface_m2: arr(m.surface, 2), reseaux: m.reseaux })),
      fuites: res.fuites ? { classe: res.fuites.classe, total_m3h: arr(res.fuites.total, 2) } : null,
      alertes: res.alertes.map(a => ({ niveau: a.niveau, texte: a.texte, cible: a.cible })),
      hypotheses: res.hypotheses,
      erreurs, completions: c.ajouts
    };
  }
  function calculer(entree) {
    const c = completer(entree || {});
    const resultat = A.calculer(c.reseau);
    return { reseau: c.reseau, resultat, resume: resume(c.reseau, resultat, c) };
  }

  /* ------------------------------------------------------------------ exemples : CTA de bureaux R+1, VMC collective */
  function exemple(type) {
    if (type === "vmc") return exempleVmc();
    return {
      projet: "Exemple, bureaux R+1",
      parametres: { usage: "tertiaire", critere: "abaque", ambiance: "nr30", forme: "circulaire", etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3.5 }, { nom: "Terrasse", altitude: 7 }] },
      noeuds: [
        { id: "V1", nom: "CTA bureaux", type: "source", appareil: "cta", etage: 2 },
        { id: "AN", nom: "Prise d'air neuf", type: "groupe", etage: 2 },
        { id: "RJ", nom: "Rejet", type: "groupe", etage: 2 },
        { id: "S1", type: "noeud", etage: 2 }, { id: "S2", type: "noeud", etage: 1 }, { id: "S3", type: "noeud", etage: 0 }, { id: "N1", type: "noeud", etage: 1 },
        { id: "B1", nom: "Bureau 1", type: "groupe", etage: 1, debit: 300 },
        { id: "B2", nom: "Bureau 2", type: "groupe", etage: 1, debit: 300 },
        { id: "B3", nom: "Réunion", type: "groupe", etage: 1, debit: 450 },
        { id: "B4", nom: "Accueil", type: "groupe", etage: 0, debit: 400 },
        { id: "B5", nom: "Bureau 3", type: "groupe", etage: 0, debit: 300 },
        { id: "R1", type: "noeud", etage: 2 }, { id: "R2", type: "noeud", etage: 1 }, { id: "R3", type: "noeud", etage: 0 }, { id: "N2", type: "noeud", etage: 1 },
        { id: "G1", nom: "Reprise bureaux", type: "groupe", etage: 1, debit: 600 },
        { id: "G2", nom: "Reprise réunion", type: "groupe", etage: 1, debit: 450 },
        { id: "G3", nom: "Reprise accueil", type: "groupe", etage: 0, debit: 400 },
        { id: "G4", nom: "Reprise bureau 3", type: "groupe", etage: 0, debit: 300 }
      ],
      troncons: [
        { id: "T1", de: "V1", vers: "S1", reseau: "soufflage", longueur: 6, coudes90: 1 },
        { id: "T2", de: "S1", vers: "S2", longueur: 3.5, coudes90: 1 },
        { id: "T3", de: "S2", vers: "S3", longueur: 3.5, coudes90: 1, branche: "direct" },
        { id: "T4", de: "S2", vers: "B1", longueur: 4 },
        { id: "T5", de: "S2", vers: "N1", longueur: 6 },
        { id: "T6", de: "N1", vers: "B2", longueur: 2, coudes90: 1 },
        { id: "T7", de: "N1", vers: "B3", longueur: 6, coudes90: 1, branche: "direct" },
        { id: "T8", de: "S3", vers: "B4", longueur: 5, branche: "derivation" },
        { id: "T9", de: "S3", vers: "B5", longueur: 10, coudes90: 1, branche: "derivation" },
        { id: "T10", de: "V1", vers: "R1", reseau: "reprise", longueur: 6, coudes90: 1 },
        { id: "T11", de: "R1", vers: "R2", longueur: 3.5, coudes90: 1 },
        { id: "T12", de: "R2", vers: "R3", longueur: 3.5, coudes90: 1, branche: "direct" },
        { id: "T13", de: "R2", vers: "N2", longueur: 4 },
        { id: "T14", de: "N2", vers: "G1", longueur: 2 },
        { id: "T15", de: "N2", vers: "G2", longueur: 6, coudes90: 1, branche: "direct" },
        { id: "T16", de: "R3", vers: "G3", longueur: 5, branche: "derivation" },
        { id: "T17", de: "R3", vers: "G4", longueur: 9, coudes90: 1, branche: "derivation" },
        { id: "T18", de: "V1", vers: "AN", reseau: "air_neuf", longueur: 2 },
        { id: "T19", de: "V1", vers: "RJ", reseau: "rejet", longueur: 2 }
      ]
    };
  }

  // VMC collective autoréglable d'un immeuble R+4 de logements T3 : une colonne de cuisines à débit de pointe
  // temporisé (105 et 45 m3/h, arrêté du 24 mars 1982 modifié, art. 3 et 4), une colonne de salles d'eau, chaque
  // logement y raccordant sa salle de bains (30 m3/h) et son WC (15 m3/h) ; caisson et rejet en terrasse.
  function exempleVmc() {
    const etages = ["RDC", "R+1", "R+2", "R+3", "R+4", "Terrasse"].map((nom, i) => ({ nom, altitude: 3 * i }));
    const noeuds = [
      { id: "V1", nom: "Caisson VMC", type: "source", appareil: "vmc", etage: 5, fuites: "neuf", zone: "H1" },
      { id: "RJ", nom: "Rejet", type: "groupe", etage: 5, hauteur: 1 },
      { id: "HA", nom: "Colonne cuisines", type: "noeud", etage: 5 }, { id: "HB", nom: "Colonne salles d'eau", type: "noeud", etage: 5 }
    ];
    const troncons = [
      { id: "T1", de: "V1", vers: "HA", reseau: "extraction", longueur: 3, coudes90: 1 },
      { id: "T2", de: "HA", vers: "HB", longueur: 6, branche: "direct" },
      { id: "TR", de: "V1", vers: "RJ", reseau: "rejet", longueur: 1 }
    ];
    let k = 2;
    for (const [c, tete] of [["A", "HA"], ["B", "HB"]]) {
      let haut = tete;
      for (let e = 4; e >= 0; e--) {
        const nd = c + e, ln = e === 4 ? 1 : 3;
        noeuds.push({ id: nd, type: "noeud", etage: e, hauteur: 2.5 });
        // té de colonne : la colonne passe tout droit, le raccordement d'étage part en dérivation
        troncons.push({ id: "T" + (++k), de: haut, vers: nd, longueur: ln, ...(haut === tete ? { branche: c === "A" ? "derivation" : undefined, coudes90: 1 } : { branche: "direct" }) });
        const der = e > 0 ? { branche: "derivation" } : {};
        haut = nd;
        if (c === "A") {
          noeuds.push({ id: "CU" + e, nom: "Cuisine " + etages[e].nom, type: "groupe", etage: e, hauteur: 2.2, debit: 105, debitMin: 45, temporisee: true });
          troncons.push({ id: "T" + (++k), de: nd, vers: "CU" + e, longueur: 2.5, coudes90: 1, ...der });
          continue;
        }
        // salle de bains et WC d'un même logement : un raccordement individuel, puis un té dans le logement
        const lg = "L" + e;
        noeuds.push({ id: lg, nom: "Logement " + etages[e].nom, type: "noeud", etage: e, hauteur: 2.5, logement: true },
          { id: "SB" + e, nom: "Salle de bains " + etages[e].nom, type: "groupe", etage: e, hauteur: 2.2, debit: 30 },
          { id: "WC" + e, nom: "WC " + etages[e].nom, type: "groupe", etage: e, hauteur: 2.2, debit: 15 });
        troncons.push({ id: "T" + (++k), de: nd, vers: lg, longueur: 1.5, ...der },
          { id: "T" + (++k), de: lg, vers: "SB" + e, longueur: 1.5, coudes90: 1, branche: "derivation" },
          { id: "T" + (++k), de: lg, vers: "WC" + e, longueur: 3, coudes90: 1, branche: "direct" });
      }
    }
    for (const t of troncons) if (t.branche === undefined) delete t.branche;
    return { projet: "Exemple, VMC collective de 5 logements T3", parametres: { usage: "habitation", etages }, noeuds, troncons };
  }

  /* ------------------------------------------------------------------ catalogue */
  function catalogue() {
    const SING = charge("./singularites.js", "SINGULARITES_GV");
    return {
      textes_reference: { pertes_de_charge: A.SOURCE, dimensions: "NF EN 1506 (septembre 2007), NF EN 1505 (octobre 1998)", etancheite: DON.ETANCHEITE.source, ventilateurs: DON.SFP.source, composants: DON.COMPOSANTS.source },
      reseaux: Object.entries(A.RESEAUX).map(([id, x]) => ({ id, nom: x.nom, sens: x.sens === "aller" ? "l'air s'éloigne du ventilateur" : "l'air revient au ventilateur", cote_du_ventilateur: x.cote })),
      appareils: Object.entries(A.APPAREILS).map(([id, x]) => ({ id, nom: x.nom, composants_par_defaut: composantsDefaut(id, "normale") })),
      diametres_mm: A.DIAMETRES,
      rectangles_mm: A.RECT_EN1505.map(s => [s.l, s.h]),
      oblongs_mm: DON.ANCIEN.circulaire.flatMap(x => (x.oblongs || []).map(o => [o[0], o[1]])),
      ambiances: Object.entries(A.NOM_AMBIANCE).map(([id, nom]) => ({ id, nom })),
      vitesses_logement_ms: DON.VITESSES_DTU,
      classes_etancheite: Object.entries(DON.ETANCHEITE.classes).map(([id, c]) => ({ id, facteur: `${c.K} x p^${DON.ETANCHEITE.exposant} l/(s.m2)` })),
      classes_sfp: DON.SFP.classes,
      rayons_coudes: SING ? SING.RAYONS : [],
      piquages_degres: [90, 45],
      vmc_collective: { source: DON.VMC.source, sections_tableau_1: DON.VMC.tableau1, vitesses_max_ms: DON.VMC.vitesses, perte_max_pa_par_m: DON.VMC.perteMax,
        foisonnement: "NF DTU 68.3 P1-1-1 § 5.1.8 : " + DON.VMC.foisonnement.map(f => (f.nMax == null ? "au-delà" : "N <= " + f.nMax) + " : k = " + f.k).join(" ; "),
        fuites: DON.VMC.fuites, entrees_air_pa: DON.VMC.entreesAir, tirage_pa_par_m: DON.VMC.tirage, plage_bouches_exemple_pa: DON.VMC.plageExemple },
      composants_tableau_11: Object.entries(DON.COMPOSANTS).filter(([k]) => k !== "source").map(([id, c]) => ({ id, nom: c.nom, pa: c.pa }))
    };
  }

  /* ------------------------------------------------------------------ débit réglementaire */
  const DEB = DON.DEBITS;
  function debitReglementaire(o) {
    o = o || {};
    if (!DEB) return { ok: false, texte: "Données réglementaires indisponibles." };
    return DEB.calculer(o);
  }
  function formulaireDebit(usage) { return DEB ? DEB.formulaire(usage) : ""; }

  /* ------------------------------------------------------------------ outils */
  const sansEntree = { type: "object", properties: {}, additionalProperties: false };
  function outils() {
    return [
      { name: "gaines_catalogue", title: "Catalogue des sections, réseaux et classes", lieu: "partout", lecture: true,
        description: "Rend les réseaux (soufflage, reprise, extraction, air neuf, rejet), les appareils et leurs composants par défaut, les diamètres (NF EN 1506), rectangles (NF EN 1505) et oblongs, les ambiances, les classes d'étanchéité et de puissance spécifique, les géométries de coudes. À lire avant de saisir un réseau.",
        inputSchema: sansEntree, executer: () => catalogue() },
      { name: "gaines_exemple", title: "Exemple de réseau", lieu: "partout", lecture: true,
        description: "Rend un réseau complet au format attendu par gaines_calculer, modèle à recopier : type cta (défaut), CTA double flux de bureaux sur deux niveaux, soufflage, reprise, air neuf et rejet ; type vmc, VMC collective autoréglable d'un immeuble R+4 de logements (colonne de cuisines temporisées, colonne de salles de bains et WC, caisson et rejet en terrasse).",
        inputSchema: { type: "object", properties: { type: { type: "string", enum: ["cta", "vmc"], default: "cta" } }, additionalProperties: false }, executer: a => exemple(a && a.type) },
      { name: "gaines_calculer", title: "Dimensionner les gaines (NF DTU 68.3 P1-1-1, annexe A)", lieu: "partout", lecture: true,
        description: "Dimensionne les gaines du réseau : débits, sections proposées ou contrôlées, vitesses, pertes linéaires et singulières, circuit le plus défavorisé de chaque réseau, pression, puissance et classe SFP de chaque ventilateur, excédent à équilibrer par bouche, fuites et métré. VMC collective (appareil vmc) : foisonnement par colonne, fuites forfaitaires, sections du tableau 1 et plages de dépression admises pour l'extracteur aux débits maximal et minimal (NF DTU 68.3 P1-1-2, annexe B), dans le champ vmc. Rend conforme, verdict, alertes citées, hypothèses et valeurs prises par défaut. Ne modifie rien.",
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schema() } }, executer: a => calculer(a && a.reseau).resume },
      { name: "gaines_debit", title: "Débit réglementaire d'un local", lieu: "partout", lecture: true,
        description: "Rend le débit d'air réglementaire d'un local, avec l'article du texte : pièce de service d'un logement (arrêté du 24 mars 1982 modifié, art. 3 et 4), local de travail pour le personnel (Code du travail art. R. 4222-6), local recevant des personnes sans activité salariée (règlement sanitaire départemental type, art. 64.1), sanitaires, linge ou cuisine collective (art. 64.2). Le RSD repris est le règlement type : celui du département peut différer. Valeurs admises : voir le schéma d'entrée.",
        inputSchema: DEB ? DEB.schema : sansEntree, executer: a => debitReglementaire(a) }
    ];
  }
  function outilsPage() {
    return [
      { name: "gaines_lire", title: "Lire le réseau de la page", lieu: "page", lecture: true,
        description: "Rend l'essentiel du réseau affiché dans la page (celui que l'utilisateur a saisi) : ventilateurs avec débits et pressions, locaux avec leur id et leur débit, tronçons avec section, vitesse et longueur, alertes. detail complet : le réseau entier et le résumé détaillé, lourd, à ne demander que pour le recopier.",
        inputSchema: { type: "object", properties: { detail: { type: "string", enum: ["essentiel", "complet"], default: "essentiel" } }, additionalProperties: false } },
      { name: "gaines_modifier", title: "Modifier le réseau de la page", lieu: "page", lecture: false,
        description: "Change seulement ce qui est demandé dans le réseau de la page, sans toucher au reste du tracé : à préférer à gaines_charger pour toute retouche. Nœuds et tronçons désignés par leur id, avec les seuls champs à changer (mêmes noms que dans gaines_charger ; null retire un champ, par exemple une section imposée). Réseau tracé : longueur, coudes90, coudes45 et branche deviennent des valeurs imposées (lonMan, coudesMan, brancheMan) et un nœud ajouté doit porter x et y. Tout ou rien. Rend la liste des modifications, le verdict et les alertes ; gaines_restaurer revient en arrière.",
        inputSchema: { type: "object", additionalProperties: false, properties: {
          noeuds: { type: "array", items: { type: "object", required: ["id"], properties: { id: { type: "string" }, debit: { type: "number" }, nom: { type: "string" } } } },
          troncons: { type: "array", items: { type: "object", required: ["id"], properties: { id: { type: "string" }, d: { type: ["number", "null"] }, l: { type: ["number", "null"] }, h: { type: ["number", "null"] }, longueur: { type: "number" } } } },
          parametres: { type: "object" }, projet: { type: "string" },
          ajouter: { type: "object", properties: { noeuds: { type: "array", items: { type: "object" } }, troncons: { type: "array", items: { type: "object" } } } },
          supprimer: { type: "object", properties: { noeuds: { type: "array", items: { type: "string" } }, troncons: { type: "array", items: { type: "string" } } } } } } },
      { name: "gaines_charger", title: "Charger un réseau dans la page", lieu: "page", lecture: false,
        description: "Remplace le réseau de la page par celui donné, le place sur le plan s'il n'est pas tracé (plan = 1), recalcule et rend le résumé. Le réseau remplacé reste récupérable par gaines_restaurer.",
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schema() } } },
      { name: "gaines_restaurer", title: "Restaurer le réseau d'avant", lieu: "page", lecture: false, description: "Remet dans la page le réseau qu'avait remplacé le dernier gaines_charger.", inputSchema: sansEntree },
      { name: "gaines_note", title: "Note de calcul", lieu: "page", lecture: true,
        description: "Produit la note de calcul à la charte B27 (page de garde, hypothèses, synoptique 3D, tableaux, conclusion) pour le réseau de la page, à imprimer en PDF depuis le navigateur. Option affaire : champs de la page de garde (projet, lieu, phase, numero, reference, date, indice, moa, moaAdresse, archi, archiAdresse, etabli, verifie). L'indice ne change qu'à une nouvelle diffusion.",
        inputSchema: { type: "object", properties: {
          affaire: { type: "object", additionalProperties: { type: "string" }, description: "Champs de la page de garde à reprendre (ils restent enregistrés dans la page)." },
          sortie: { type: "string", enum: ["ouvrir", "telecharger", "html", "resume"], default: "ouvrir", description: "ouvrir : nouvel onglet ; telecharger : fichier .html ; html : rend le HTML complet ; resume : titre, nom de fichier et sommaire seulement." } } } }
    ];
  }
  const publie = C.publie;   // forme publiée (b27-outil.json, tools/list), sans executer
  /* Pont entre le serveur MCP et la page ouverte (bouton "Pilotage IA") : port local propre à cette
     calculette, pages admises et outils de la page qu'une session peut appeler. */
  const PONT = { port: 8874, origines: ["https://mamalric.github.io", "http://localhost:8774", "http://127.0.0.1:8774"],
    outils: ["gaines_lire", "gaines_modifier", "gaines_charger", "gaines_restaurer"], ouvrir: "http://localhost:8774/index.html, lancée par start.bat" };
  function description() {
    return {
      convention: CONVENTION, ...OUTIL,
      pages: [{ url: OUTIL.url, titre: "Dimensionnement des gaines de ventilation", api: "window.B27", webmcp: true }],
      moteurs: [
        { fichier: "src/api_ia.js", global: "B27_IA", node: "require('./src/api_ia.js')", role: "outils, schémas, calcul et résumé" },
        { fichier: "src/pilotage_ia.js", global: "PILOTAGE_IA", node: "require('./src/pilotage_ia.js')", role: "partie commune du pilotage par une IA des outils B27 (window.B27, WebMCP, serveur MCP)" },
        { fichier: "src/aeraulique.js", global: "AERAU", node: "require('./src/aeraulique.js')", role: "moteur aéraulique" },
        { fichier: "src/trace.js", global: "TRACE", node: "require('./src/trace.js')", role: "tracé sur plan : longueurs, coudes et tés lus sur la géométrie" },
        { fichier: "src/donnees.js", global: "DONNEES_GV", node: "require('./src/donnees.js')", role: "valeurs relevées dans les textes, avec leurs sources" },
        { fichier: "src/singularites.js", global: "SINGULARITES_GV", node: "require('./src/singularites.js')", role: "coefficients ζ de l'annexe A du NF DTU 68.3 P1-1-1" }
      ],
      mcp: { transport: "stdio", commande: "node src/mcp_serveur.js", versions: ["2026-07-28", "2025-11-25"],
        page: { outils: PONT.outils, adresse: `http://127.0.0.1:${PONT.port}`, origines: PONT.origines, activation: "bouton Pilotage IA de la page" } },
      outils: [...outils().map(publie), ...outilsPage().map(publie)]
    };
  }

  /* ------------------------------------------------------------------ lecture courte et retouches */
  // l'essentiel pour parler du réseau et désigner ce qu'on change : une ligne par tronçon
  function essentiel(r, s) {
    const niveaux = ((r.parametres || {}).etages || []).map(e => e.nom);
    const res = s || { troncons: [], bouches: [], ventilateurs: [], alertes: [] };
    const tr = Object.fromEntries(res.troncons.map(t => [t.id, t]));
    const q = Object.fromEntries(res.bouches.map(b => [b.id, b]));
    const p = r.parametres || {};
    return {
      projet: r.projet, trace_sur_plan: !!r.plan,
      niveaux: niveaux.map((nom, etage) => ({ etage, nom })),
      reglages: { usage: p.usage, critere: p.critere, ambiance: p.ambiance, forme: p.forme },
      conforme: res.conforme, verdict: res.verdict,
      ventilateurs: res.ventilateurs.map(v => ({ id: v.id, nom: v.nom, cote: v.cote, q_m3h: v.q_m3h, p_totale_pa: v.p_totale_pa })),
      locaux: r.noeuds.filter(n => n.type === "groupe").map(n => ({ id: n.id, nom: n.nom || n.id, reseau: q[n.id] && q[n.id].reseau, niveau: niveaux[n.etage || 0], debit_m3h: q[n.id] ? q[n.id].q_m3h : n.debit, ...(n.debit == null ? {} : { saisi: n.debit }), ...(n.nombre > 1 ? { nombre: n.nombre } : {}) })),
      troncons: r.troncons.map(t => { const x = tr[t.id] || {}; return `${t.id} : ${t.de} > ${t.vers}, ${x.reseau || t.reseau || "?"}, ${x.section || "sans section"}${t.d || t.l ? " (imposée)" : ""}, ${x.v_ms ?? "?"} m/s, ${t.longueur} m`; }),
      alertes: res.alertes.map(a => `${a.niveau} : ${a.texte}`),
      pour_le_reste: "gaines_lire avec detail complet : réseau entier et détail du calcul."
    };
  }
  const num = x => x != null && x !== "" && isFinite(Number(x));
  function reglesModification() {
    const s = schema().properties, parametres = { ...s.parametres.properties };
    for (const k of Object.keys(A.PARAMETRES_DEFAUT)) if (!parametres[k]) parametres[k] = {};
    return {
      listes: { noeuds: s.noeuds.items.properties, troncons: s.troncons.items.properties },
      objets: { parametres }, simples: { projet: s.projet },
      // réseau tracé : longueurs, coudes et tés se mesurent sur le plan ; une valeur donnée les impose
      traduire: (r, liste, t, c) => {
        if (liste !== "troncons" || !r.plan) return c;
        const x = { ...c };
        if (x.longueur !== undefined) { x.lonMan = x.longueur; delete x.longueur; }
        if (x.branche !== undefined) { x.brancheMan = x.branche; delete x.branche; }
        if (x.coudes90 !== undefined || x.coudes45 !== undefined) {
          x.coudesMan = { c90: x.coudes90 !== undefined ? x.coudes90 || 0 : t.coudes90 || 0, c45: x.coudes45 !== undefined ? x.coudes45 || 0 : t.coudes45 || 0 };
          delete x.coudes90; delete x.coudes45;
        }
        return x;
      },
      // sans x ni y sur un réseau tracé, la page redisposerait tout le dessin
      verifier: (r, ajoutes) => !r.plan ? [] : r.noeuds.filter(n => (ajoutes.noeuds || []).includes(n.id) && !(num(n.x) && num(n.y))).map(n => `${n.id} : réseau tracé, donner x et y (mètres sur le plan) au nœud ajouté.`)
    };
  }

  /* ------------------------------------------------------------------ dans la page
     Actions de la page (lire, charger, restaurer, note), window.B27 et WebMCP : partie commune
     (src/pilotage_ia.js). La page fournit reseau(), resultat(), installer(r, disposer), pret(),
     affaire(champs), note(), cle, versionTrace et, pour le pont, bouton et surCommande. */
  function actionsPage(page) {
    return C.actionsPage({ page, completer, resumer: resume, cle: "reseau", essentiel, modification: reglesModification(),
      messages: {
        coudes: n => `${n} angle${n > 1 ? "s" : ""} de tracé ajouté${n > 1 ? "s" : ""} au tracé : tronçon${n > 1 ? "s" : ""} de longueur nulle, sans coude compté ni effet sur le calcul.`,
        noteVide: () => ["Rien à mettre dans la note : chargez d'abord un réseau relié à un ventilateur."]
      } });
  }
  function brancherPage(page) {
    return C.brancherPage({
      outil: OUTIL, prefixe: "gaines_", cle: "reseau", decrire: description,
      outils: outils(), outilsPage: outilsPage(), actions: actionsPage(page),
      pont: page.bouton ? { port: PONT.port, outils: PONT.outils, bouton: page.bouton, surCommande: page.surCommande } : null,
      aide: `Calculette pilotable : B27.outils() liste les outils, B27.appeler(nom, entree) en lance un ; raccourcis B27.exemple() ou B27.exemple("vmc"), B27.calculer(reseau), B27.charger(reseau), B27.lire(), B27.note(). Description complète : B27.decrire() ou ${OUTIL.url}b27-outil.json.`,
      raccourcis: { catalogue, exemple, calculer: reseau => calculer(reseau).resume }
    });
  }

  const API = { CONVENTION, OUTIL, schema, completer, resume, calculer, exemple, catalogue, composantsDefaut, debitReglementaire, formulaireDebit,
    outils, outilsPage, publie, description, actionsPage, brancherPage, essentiel, PONT };
  if (enNode) module.exports = API;
  else racine.B27_IA = API;
})(typeof window !== "undefined" ? window : this);

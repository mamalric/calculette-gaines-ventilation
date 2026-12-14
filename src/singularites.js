/* Calculette Gaines de ventilation : pertes de charge singulières.
   Coefficients ζ de l'annexe A (normative) du NF DTU 68.3 P1-1-1 (juin 2013), relevés page par page
   (pages imprimées 25 à 43). La perte vaut ΔP = ζ · ½ · ρ · V² (§ A.3.1), avec la vitesse de la branche
   que le texte désigne pour chaque cas (champ vRef).
   Règle du § A.3 : quand la valeur cherchée tombe entre deux entrées d'un tableau, on prend les entrées
   les plus proches qui donnent le ζ le plus défavorable (le texte ne prévoit pas d'interpolation).
   Hors du tableau, on prend l'entrée de bord et on le signale.
   Lectures retenues là où le texte imprimé est ambigu : voir HYPOTHESES en bas de fichier. */
(function (racine) {
  "use strict";

  const SOURCE = "NF DTU 68.3 P1-1-1 (juin 2013), annexe A";
  const src = (par, quoi) => `${SOURCE}, ${par}${quoi ? " (" + quoi + ")" : ""}`;

  /* ------------------------------------------------------------------ tableaux relevés
     valeurs[i][j] : i suit le premier axe (lignes), j le second (colonnes) ; null = case vide ou tiret. */
  const T = {
    // A.1 (p. 27) : rétrécissement conique circulaire, ζ2 selon (D2/D1)², vitesse aval V2
    A1: { axes: [[0.2, 0.4, 0.6, 0.8]], valeurs: [0.08, 0.08, 0.06, 0.02] },
    // A.2 (p. 28) : coudes circulaires, ζ selon r/D (lignes) et angle (colonnes), vitesse dans le coude
    A2: { axes: [[0.5, 0.7, 1], [30, 45, 60, 75, 90]], valeurs: [
      [0.54, 0.73, 0.95, 1.09, 1.22],
      [0.25, 0.33, 0.43, 0.50, 0.57],
      [0.12, 0.17, 0.22, 0.25, 0.29]] },
    // A.4 (p. 30) : élargissement rectangulaire sur une dimension, ζ selon An/A1 et angle, vitesse amont
    A4: { axes: [[0.06, 0.1, 0.25, 0.5, 1], [15, 22.5, 30, 45]], valeurs: [
      [0.56, 0.71, 0.86, 1.00], [0.53, 0.69, 0.82, 0.93], [0.42, 0.60, 0.68, 0.69], [0.24, 0.35, 0.37, 0.38], [0, 0, 0, 0]] },
    // A.5 (p. 31) : élargissement rectangulaire sur les deux dimensions, ζ selon A1/A2 et angle (dernière colonne : 30° et plus)
    A5: { axes: [[0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6], [5, 10, 15, 20, 30]], valeurs: [
      [0.20, 0.45, 0.80, 1.05, 1.10], [0.18, 0.40, 0.75, 0.95, 1.00], [0.16, 0.37, 0.67, 0.85, 0.90], [0.14, 0.33, 0.60, 0.76, 0.80],
      [0.13, 0.30, 0.53, 0.67, 0.70], [0.12, 0.26, 0.47, 0.58, 0.63], [0.10, 0.23, 0.40, 0.52, 0.54], [0.07, 0.16, 0.30, 0.38, 0.40],
      [0.05, 0.12, 0.20, 0.26, 0.27], [0, 0.08, 0.14, 0.17, 0.18]] },
    // A.6 (p. 32) : rétrécissement rectangulaire sur une dimension, ζ selon An/A1 et angle, vitesse amont
    A6: { axes: [[1, 2, 4, 6, 10], [15, 22.5, 30, 45]], valeurs: [
      [0, 0, 0, 0], [0.20, 0.24, 0.28, 0.54], [0.64, 0.88, 1.12, 2.78], [1.44, 1.98, 2.53, 6.56], [5.00, 6.50, 8.02, 19.10]] },
    // A.7 (p. 33) : coefficient C1 du coude rectangulaire à rayon selon H/W (dernière entrée : 1 et plus)
    A7: { axes: [[0.25, 0.5, 0.75, 1]], valeurs: [1.3, 1.2, 1.1, 1.0] },
    // A.8 (p. 33) : coefficient C1 du coude rectangulaire à angle vif selon H/W
    A8: { axes: [[0.25, 0.5, 0.75, 1]], valeurs: [1.1, 1.07, 1.04, 1.0] },
    // A.9 (p. 34) : confluence rectangulaire à 90°, conduit direct (1), ζ1 selon qv2/qv3 et A2/A1, vitesse V1
    A9: { axes: [[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], [0.5, 0.66, 0.75, 1, 1.33, 2]], valeurs: [
      [1.0, 0.7, 0.3, 0.2, 0, 0], [1.0, 0.7, 0.3, 0.2, 0, 0], [0.9, 0.6, 0.3, 0.2, 0, 0], [0.7, 0.4, 0.2, 0.2, 0, 0],
      [0.5, 0.3, 0.1, 0.1, 0, 0], [0.2, 0.2, 0.1, 0, 0, 0], [0, 0.1, 0.1, 0, 0, 0], [-0.4, -0.4, -0.4, -0.4, -0.4, -0.6],
      [-0.6, -0.5, -0.4, -0.5, -0.8, -1.0], [-0.8, -0.7, -0.6, -0.6, -1.0, -1.0]] },
    // A.10 (p. 34) : confluence rectangulaire à 90°, conduit confluent (2), ζ2 selon qv2/qv3 et A2/A1, vitesse V2
    A10: { axes: [[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], [0.25, 0.33, 0.5, 0.66, 1, 1.33, 2]], valeurs: [
      [-1.2, -0.6, -0.6, -1.0, null, -1.2, null], [-0.4, 0, -0.2, -0.5, -0.5, -0.8, -1.6], [0.4, 0.4, 0, -0.1, -0.4, -0.4, -0.9],
      [1.6, 1.2, 0.2, 0.1, -0.1, -0.2, -0.5], [null, null, 0.4, 0.3, 0, 0, -0.2], [null, null, 0.7, 0.6, 0.3, 0.2, 0],
      [null, null, 1.0, 0.9, 0.5, 0.3, 0.2], [null, null, 1.5, 1.4, 0.8, 0.4, 0.3], [null, null, 2.0, 2.0, 1.2, 0.4, 0.4],
      [null, null, null, null, null, 0.4, 0.4]] },
    // A.11 (p. 35) : dérivation rectangulaire à arêtes vives, ζ selon V2/V1 et angle (90, 60, 45)
    A11: { axes: [[0.5, 1, 2, 3], [45, 60, 90]], valeurs: [[2.0, 3.1, 4.5], [0.43, 0.77, 1.5], [0.45, 0.47, 0.74], [0.54, 0.58, 0.62]] },
    // A.12 (p. 36) : agrandissement de circulaire à rectangulaire, ζ selon An/A1 et angle, vitesse amont
    A12: { axes: [[0.06, 0.1, 0.25, 0.5, 1], [15, 22.5, 30, 45]], valeurs: [
      [0.65, 0.77, 0.88, 0.95], [0.64, 0.75, 0.84, 0.89], [0.52, 0.58, 0.62, 0.64], [0.30, 0.33, 0.33, 0.33], [0, 0, 0, 0]] },
    // A.14 (p. 37) : rétrécissement de circulaire à rectangulaire, ζ selon An/A1 et angle, vitesse amont
    A14: { axes: [[1, 2, 4, 6, 10], [15, 22.5, 30, 45]], valeurs: [
      [0, 0, 0, 0], [0.20, 0.22, 0.24, 0.49], [0.70, 0.88, 1.12, 2.72], [1.49, 1.98, 2.52, 6.51], [5.05, 6.50, 8.05, 19.06]] },
    // A.16 (p. 38) : piquage circulaire sur conduit rectangulaire, branche latérale, ζ1 selon A1/A et Q1/Q, vitesse V1
    A16: { axes: [[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9], [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]], valeurs: [
      [1.58, 0.94, 0.83, 0.79, 0.77, 0.76, 0.76, 0.76, 0.75], [4.20, 1.58, 1.10, 0.94, 0.87, 0.83, 0.80, 0.79, 0.78],
      [8.63, 2.67, 1.58, 1.20, 1.03, 0.94, 0.88, 0.85, 0.83], [14.85, 4.20, 2.25, 1.58, 1.27, 1.10, 1.00, 0.94, 0.90],
      [22.87, 6.19, 3.13, 2.07, 1.58, 1.32, 1.16, 1.06, 0.99], [32.68, 8.63, 4.20, 2.67, 1.96, 1.58, 1.35, 1.20, 1.10],
      [44.30, 11.51, 5.48, 3.38, 2.41, 1.89, 1.58, 1.38, 1.24], [57.71, 14.85, 6.95, 4.20, 2.94, 2.25, 1.84, 1.58, 1.40],
      [72.92, 18.63, 8.63, 5.14, 3.53, 2.67, 2.14, 1.81, 1.58]] },
    // A.17 (p. 39) : piquage circulaire sur conduit rectangulaire, branche rectiligne aval, ζ2 selon A2/A et Q2/Q, vitesse V2
    A17: { axes: [[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9], [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]], valeurs: [
      [0.04, null, null, null, null, null, null, null, null], [0.98, 0.04, null, null, null, null, null, null, null],
      [3.48, 0.31, 0.04, null, null, null, null, null, null], [7.55, 0.98, 0.18, 0.04, null, null, null, null, null],
      [13.18, 2.03, 0.49, 0.13, 0.04, null, null, null, null], [20.38, 3.48, 0.98, 0.31, 0.10, 0.04, null, null, null],
      [29.15, 5.32, 1.64, 0.60, 0.23, 0.09, 0.04, null, null], [39.48, 7.55, 2.47, 0.98, 0.42, 0.18, 0.08, 0.04, null],
      [51.37, 10.17, 3.48, 1.46, 0.67, 0.33, 0.15, 0.07, 0.04]] }
  };

  /* Lecture d'un tableau selon le § A.3 : entrées exactes, sinon les deux entrées qui encadrent la valeur
     sur chaque axe et le ζ le plus défavorable (le plus grand) parmi les cases retenues.
     Retourne { zeta, hors } ; hors = true si une valeur sort du tableau ou ne tombe que sur des cases vides. */
  function indices(axe, x) {
    const n = axe.length, eps = 1e-9;
    for (let i = 0; i < n; i++) if (Math.abs(axe[i] - x) < eps) return { i: [i], hors: false };
    if (x < axe[0]) return { i: [0], hors: true };
    if (x > axe[n - 1]) return { i: [n - 1], hors: true };
    for (let i = 0; i < n - 1; i++) if (x > axe[i] && x < axe[i + 1]) return { i: [i, i + 1], hors: false };
    return { i: [n - 1], hors: true };
  }
  function lire(tab, x, y) {
    const a = indices(tab.axes[0], x);
    if (tab.axes.length === 1) return { zeta: Math.max(...a.i.map(i => tab.valeurs[i])), hors: a.hors };
    const b = indices(tab.axes[1], y);
    const vals = [];
    for (const i of a.i) for (const j of b.i) { const v = tab.valeurs[i][j]; if (v != null) vals.push(v); }
    if (vals.length) return { zeta: Math.max(...vals), hors: a.hors || b.hors };
    // cases vides : la case remplie la plus proche (en rang dans le tableau), la plus défavorable à égalité
    const fi = rang(tab.axes[0], x), fj = rang(tab.axes[1], y);
    let best = null, dmin = Infinity;
    tab.valeurs.forEach((ligne, i) => ligne.forEach((v, j) => {
      if (v == null) return;
      const d = Math.hypot(i - fi, j - fj);
      if (d < dmin - 1e-9 || (Math.abs(d - dmin) < 1e-9 && v > best)) { dmin = d; best = v; }
    }));
    return { zeta: best, hors: true };
  }
  function rang(axe, x) {   // position fractionnaire de x dans l'axe
    if (x <= axe[0]) return 0;
    for (let i = 0; i < axe.length - 1; i++) if (x <= axe[i + 1]) return i + (x - axe[i]) / (axe[i + 1] - axe[i]);
    return axe.length - 1;
  }

  /* ------------------------------------------------------------------ géométrie (mêmes formules que aeraulique.js) */
  const rond = s => s.forme === "circulaire" || s.forme === "flexible" || !s.forme;
  function aire(s) {
    if (s.forme === "rectangulaire") return s.l * s.h / 1e6;
    if (s.forme === "oblong") { const a = Math.max(s.l, s.h), b = Math.min(s.l, s.h); return (Math.PI * b * b / 4 + b * (a - b)) / 1e6; }
    return Math.PI * s.d * s.d / 4e6;
  }
  function perimetre(s) {
    if (s.forme === "rectangulaire") return 2 * (s.l + s.h) / 1e3;
    if (s.forme === "oblong") { const a = Math.max(s.l, s.h), b = Math.min(s.l, s.h); return (Math.PI * b + 2 * (a - b)) / 1e3; }
    return Math.PI * s.d / 1e3;
  }
  const diam = s => rond(s) ? s.d : 4000 * aire(s) / perimetre(s);   // mm, diamètre ou diamètre hydraulique (§ A.2.2)
  const vit = (s, q) => q / 3600 / aire(s);
  const borne = z => Math.min(10, Math.max(-5, z));                    // § A.3.2.3 : ζ ramené entre -5 et 10

  /* ------------------------------------------------------------------ coudes */
  const RAYONS = [
    { id: "standard", nom: "Coude à rayon r = D (r/D = 1)", rD: 1 },
    { id: "moyen", nom: "Coude à rayon moyen (r/D = 0,7)", rD: 0.7 },
    { id: "court", nom: "Coude à rayon court (r/D = 0,5)", rD: 0.5 },
    { id: "vif", nom: "Coude à angle vif", rD: 0.5, vif: true }
  ];
  const ANGLE_TRANSFO = 30;   // angle retenu pour les transformations rectangulaires (tableaux A.4, A.6, A.12, A.14)

  // ζ d'un coude, rapporté à la vitesse dans le coude
  function coude(s, angle, rayonId) {
    const r = RAYONS.find(x => x.id === rayonId) || RAYONS[0];
    if (rond(s)) {
      // § A.3.2.2, tableau A.2 ; pas de coude circulaire à angle vif dans le texte : r/D = 0,5, entrée la plus défavorable
      const l = lire(T.A2, r.rD, angle);
      const approx = r.vif ? "pas de coude circulaire à angle vif dans le NF DTU 68.3 : valeur du rayon r/D = 0,5 (tableau A.2)."
        : l.hors ? `angle de ${angle}° hors du tableau A.2 (30 à 90°) : entrée de bord retenue.` : false;
      return { zeta: l.zeta, vRef: "troncon", source: src("§ A.3.2.2, tableau A.2", `r/D = ${String(r.rD).replace(".", ",")}`), approx };
    }
    // rectangulaire (et oblong, traité comme un rectangle de mêmes côtés) : § A.3.3.2, à 90° seulement
    const hw = Math.min(s.l, s.h) / Math.max(s.l, s.h);   // côté le plus défavorable : C1 décroît avec H/W
    if (r.vif) {
      const c1 = lire(T.A8, hw).zeta;
      return { zeta: 1.188 * c1, vRef: "troncon", source: src("§ A.3.3.2 b, tableau A.8", "angle vif, ζ = 1,188 C1"), approx: false };
    }
    const c1 = lire(T.A7, hw).zeta;
    return { zeta: 0.21 * c1 / Math.pow(r.rD, 2.5), vRef: "troncon", source: src("§ A.3.3.2 a, tableau A.7", `R0/Dh = ${String(r.rD).replace(".", ",")}, ζ = 0,21 C1 / (R0/Dh)^2,5`), approx: false };
  }

  /* ------------------------------------------------------------------ tés
     o = { sens: "aller" (divergence) | "retour" (confluence), branche: "direct" | "derivation",
           angle : angle du piquage, 90 (défaut) ou 45, qui ne joue que sur la dérivation,
           sCommun, qCommun : tronçon commun (côté ventilateur), sBranche, qBranche : la branche calculée,
           freres : [{ s, q, branche }] autres branches du même nœud }
     Retourne { nom, zeta, vRef: "commun" | "branche", source, approx }, plus piquage45: true quand la
     valeur à 45° est appliquée, ou garde90: "confluence" | "rectangulaire" quand 45° est demandé et que
     la valeur à 90° est conservée. */
  const GARDE_90 = {
    confluence: "piquage à 45° demandé, pertes à 90° conservées : les formules de confluence à 45° du § A.3.2.3, telles qu'imprimées, sont douteuses, et la confluence rectangulaire (§ A.3.3.3) n'est donnée qu'à 90°.",
    rectangulaire: "piquage à 45° demandé, valeur à 90° conservée : le NF DTU 68.3 ne donne qu'un cas de piquage circulaire sur conduit rectangulaire, droit (§ A.3.4.3, figure A.17)."
  };
  function te(o) {
    const sC = o.sCommun, sB = o.sBranche, qC = o.qCommun, qB = o.qBranche;
    const freres = (o.freres || []).filter(f => f && f.s);
    const vC = vit(sC, qC), vB = vit(sB, qB);
    const direct = o.branche === "direct";
    const a45 = !direct && Number(o.angle) === 45;
    let r;
    if (o.sens === "aller") {
      if (rond(sC)) {
        if (direct) {
          // § A.3.2.4, branche rectiligne : ζ = 0,4 (1 - v2/v)², vitesse amont commune
          r = { nom: "Té, passage direct (divergence)", zeta: 0.4 * Math.pow(1 - vB / vC, 2), vRef: "commun", source: src("§ A.3.2.4", "divergence, branche rectiligne") };
        } else if (a45) {
          // § A.3.2.4, branche latérale, 0 < α < 60° : ζ = A' (1 + x² - 2 x cos α), vitesse de la branche V1 ;
          // à diamètres égaux aussi (la condition D1/D < 1 est lue comme visant le cas à 90°)
          const x = vB / vC, ap = x <= 0.8 ? 1 : 0.9;
          r = { nom: "Té, dérivation à 45° (divergence)", zeta: ap * (1 + x * x - 2 * x * Math.cos(Math.PI / 4)), vRef: "branche", source: src("§ A.3.2.4", "divergence à 45°, branche latérale"), piquage45: true };
        } else {
          // § A.3.2.4, branche latérale à 90° : cas 1 si D1/D < 1, cas 2 à diamètres égaux ; vitesse de la branche V1
          const x = vB / vC, ap = x <= 0.8 ? 1 : 0.9, egal = diam(sB) >= diam(sC) - 0.5;
          r = { nom: "Té, dérivation (divergence)", zeta: egal ? ap * (0.34 + x * x) : ap * (1 + x * x), vRef: "branche",
            source: src("§ A.3.2.4", egal ? "divergence à 90°, diamètres égaux" : "divergence à 90°, branche latérale") };
          if (egal && x > 2) r.approx = "rapport des vitesses au-delà de 2, limite d'emploi de la formule du § A.3.2.4.";
        }
      } else if (direct) {
        // § A.3.4.3, tableau A.17 : branche rectiligne aval d'un conduit rectangulaire, vitesse V2
        const l = lire(T.A17, aire(sB) / aire(sC), qB / qC);
        r = { nom: "Té, passage direct (divergence)", zeta: l.zeta, vRef: "branche", source: src("§ A.3.4.3, tableau A.17", "branche rectiligne") };
        if (l.hors) r.approx = "valeurs hors du tableau A.17 (vitesse aval plus forte que la vitesse amont, ou rapport hors bornes) : case la plus proche retenue.";
      } else if (rond(sB)) {
        // § A.3.4.3, tableau A.16 : piquage circulaire sur conduit rectangulaire, vitesse du piquage V1
        const l = lire(T.A16, aire(sB) / aire(sC), qB / qC);
        r = { nom: "Té, piquage (divergence)", zeta: l.zeta, vRef: "branche", source: src("§ A.3.4.3, tableau A.16", "piquage circulaire sur conduit rectangulaire") };
        if (l.hors) r.approx = "rapports hors du tableau A.16 : entrée de bord retenue.";
        if (a45) r.garde90 = "rectangulaire";
      } else {
        // § A.3.3.4, tableau A.11 : dérivation rectangulaire à arêtes vives, colonne 90° ou 45°
        const l = lire(T.A11, vB / vC, a45 ? 45 : 90);
        r = { nom: a45 ? "Té, dérivation à 45° (divergence)" : "Té, dérivation (divergence)", zeta: l.zeta, vRef: "branche", source: src("§ A.3.3.4, tableau A.11", `dérivation rectangulaire à ${a45 ? 45 : 90}°`) };
        if (a45) r.piquage45 = true;
        if (l.hors) r.approx = "rapport des vitesses hors du tableau A.11 (0,5 à 3) : entrée de bord retenue.";
      }
    } else {
      // confluences
      if (rond(sC)) {
        // § A.3.2.3, confluence circulaire à 90°, vitesse de la branche aval commune V
        if (direct) {
          const a = Math.min(1, Math.max(0, (qC - qB) / qC));   // débit des piquages / débit commun
          r = { nom: "Té, passage direct (confluence)", zeta: borne(1.55 * a - a * a), vRef: "commun", source: src("§ A.3.2.3", "confluence à 90°, branche rectiligne") };
        } else {
          const a = qB / qC, k = diam(sB) / diam(sC);
          const A = k < 0.5 ? 1 : k <= 0.75 ? 0.75 : 0.65;    // tableau A.3
          r = { nom: "Té, piquage (confluence)", zeta: borne(A * (a * a * (Math.pow(1 / k, 4) - 2) + 4 * a - 1)), vRef: "commun", source: src("§ A.3.2.3, tableau A.3", "confluence à 90°, branche latérale") };
        }
      } else {
        // § A.3.3.3, tableaux A.9 (conduit direct, vitesse V1) et A.10 (conduit confluent, vitesse V2)
        const laterales = freres.filter(f => f.branche !== "direct");
        const directF = freres.find(f => f.branche === "direct");
        if (direct) {
          const aLat = laterales.reduce((u, f) => u + aire(f.s), 0) || aire(sC) - aire(sB);
          const l = lire(T.A9, Math.min(1, Math.max(0, (qC - qB) / qC)), aLat / aire(sB));
          r = { nom: "Té, passage direct (confluence)", zeta: l.zeta, vRef: "branche", source: src("§ A.3.3.3, tableau A.9", "confluence rectangulaire, conduit direct") };
          if (l.hors) r.approx = "rapports hors du tableau A.9 : entrée de bord retenue.";
          if (laterales.length > 1) r.approx = (r.approx ? r.approx + " " : "") + "plusieurs piquages au même nœud : sections des piquages cumulées.";
        } else {
          const a1 = directF ? aire(directF.s) : aire(sC);
          const l = lire(T.A10, qB / qC, aire(sB) / a1);
          r = { nom: "Té, piquage (confluence)", zeta: l.zeta, vRef: "branche", source: src("§ A.3.3.3, tableau A.10", "confluence rectangulaire, conduit confluent") };
          if (l.hors) r.approx = "rapports hors du tableau A.10 ou case vide : case remplie la plus proche retenue.";
          if (!directF) r.approx = (r.approx ? r.approx + " " : "") + "pas de passage direct au nœud : section du tronçon commun prise pour celle du conduit direct.";
        }
      }
    }
    // confluences : le 45° n'est pas appliqué (voir GARDE_90)
    if (a45 && o.sens === "retour") r.garde90 = "confluence";
    // formes mêlées que le texte ne traite pas : formule circulaire avec le diamètre hydraulique, ou tableau rectangulaire
    const horsForme = rond(sC) ? !rond(sB) : (o.sens === "retour" ? rond(sB) : direct && rond(sB));
    if (horsForme && !r.approx) r.approx = rond(sC) ? "branche non circulaire sur un tronçon circulaire : diamètre hydraulique pris pour diamètre." : "branche circulaire sur un tronçon rectangulaire : cas lu dans le tableau des conduits rectangulaires.";
    if (r.approx === undefined) r.approx = false;
    return r;
  }

  /* ------------------------------------------------------------------ changements de section
     o = { sAmont, sAval } dans le sens de l'air. Retourne null sans changement, sinon
     { nom, zeta, vRef: "amont" | "aval", source, approx }. */
  function changement(o) {
    const s1 = o.sAmont, s2 = o.sAval;
    if (!s1 || !s2) return null;
    const a1 = aire(s1), a2 = aire(s2);
    if (rond(s1) === rond(s2) && Math.abs(a1 - a2) < 1e-6 * Math.max(a1, a2)
      && (rond(s1) || (Math.abs(s1.l - s2.l) < 0.5 && Math.abs(s1.h - s2.h) < 0.5) || (Math.abs(s1.l - s2.h) < 0.5 && Math.abs(s1.h - s2.l) < 0.5))) return null;
    const elarg = a2 > a1;
    let r;
    if (rond(s1) && rond(s2)) {
      if (elarg) {
        // § A.3.2.1 b, élargissement conique (formule admise aussi sous 45°), vitesse amont V1
        r = { nom: "Élargissement", zeta: 1.12 * Math.pow(1 - a1 / a2, 2), vRef: "amont", source: src("§ A.3.2.1 b", "élargissement conique") };
      } else {
        // § A.3.2.1 b, rétrécissement conique d'angle au plus 45°, tableau A.1, vitesse aval V2
        const x = a2 / a1, l = lire(T.A1, x);
        r = { nom: "Réduction", zeta: l.zeta, vRef: "aval", source: src("§ A.3.2.1 b, tableau A.1", "rétrécissement conique") };
        if (l.hors && x < 0.2) r.approx = "rapport des sections sous 0,2, hors du tableau A.1 : entrée de bord retenue.";
      }
    } else if (!rond(s1) && !rond(s2)) {
      const uneDim = Math.abs(s1.l - s2.l) < 0.5 || Math.abs(s1.h - s2.h) < 0.5;   // une seule dimension change (largeur ou hauteur)
      if (elarg) {
        const l = uneDim ? lire(T.A4, a1 / a2, ANGLE_TRANSFO) : lire(T.A5, a1 / a2, ANGLE_TRANSFO);
        r = { nom: "Élargissement", zeta: l.zeta, vRef: "amont", source: src(uneDim ? "§ A.3.3.1.1 a, tableau A.4" : "§ A.3.3.1.1 b, tableau A.5", uneDim ? "sur une dimension, 30°" : "sur deux dimensions, 30° et plus") };
        if (l.hors && a1 / a2 < 0.06) r.approx = "rapport des sections hors du tableau : entrée de bord retenue.";
      } else if (uneDim) {
        const l = lire(T.A6, a1 / a2, ANGLE_TRANSFO);
        r = { nom: "Réduction", zeta: l.zeta, vRef: "amont", source: src("§ A.3.3.1.2 b, tableau A.6", "sur une dimension, 30°") };
        if (l.hors) r.approx = "rapport des sections au-delà de 10, hors du tableau A.6 : entrée de bord retenue.";
      } else {
        // § A.3.3.1.2 a : ζ2 = 0,5 (1 - A2/A1), vitesse aval
        r = { nom: "Réduction", zeta: 0.5 * (1 - a2 / a1), vRef: "aval", source: src("§ A.3.3.1.2 a", "rétrécissement sur deux dimensions") };
      }
    } else {
      // passage entre circulaire et rectangulaire : tableaux A.12 (agrandissement) et A.14 (rétrécissement), vitesse amont
      const l = elarg ? lire(T.A12, a1 / a2, ANGLE_TRANSFO) : lire(T.A14, a1 / a2, ANGLE_TRANSFO);
      r = { nom: elarg ? "Transformation, agrandissement" : "Transformation, réduction", zeta: l.zeta, vRef: "amont",
        source: src(elarg ? "§ A.3.4.1, tableau A.12" : "§ A.3.4.2, tableau A.14", "transformation circulaire et rectangulaire, 30°") };
      if (l.hors && (elarg ? a1 / a2 < 0.06 : a1 / a2 > 10)) r.approx = "rapport des sections hors du tableau : entrée de bord retenue.";
    }
    if (r.approx === undefined) r.approx = false;
    return r.zeta > 0 ? r : null;
  }

  /* ------------------------------------------------------------------ flexibles
     § A.3.5.1 et A.3.5.2 : formule majorante ΔP = 10^7 · Q^1,9 / D^5 · L, longueur majorée de 2 m par coude
     (Q en m3/h, D en mm, L en m). Retourne la perte du tronçon en Pa. */
  function flexible(dmm, q, L, nbCoudes) {
    if (!(dmm > 0) || !(q > 0)) return 0;
    return 1e7 * Math.pow(q, 1.9) / Math.pow(dmm, 5) * ((L || 0) + 2 * (nbCoudes || 0));
  }

  const HYPOTHESES = [
    "Pertes singulières : coefficients ζ de l'annexe A du NF DTU 68.3 P1-1-1, lus sans interpolation ; entre deux entrées d'un tableau, l'entrée la plus défavorable (§ A.3).",
    "Tés : piquages à 90° ; branche \"directe\" quand le tronçon continue dans l'axe du tronçon qui l'alimente sur le tracé (sans coordonnées : la branche saisie, sinon celle de plus fort débit), dérivation sinon.",
    "Divergence circulaire, branche rectiligne (§ A.3.2.4) : le texte imprime \"v2/S\" ; on lit le rapport des vitesses v2/v.",
    "Dérivation rectangulaire (tableau A.11) : le texte ne précise pas la vitesse de référence ; on prend celle de la branche, comme au tableau A.16 dont les valeurs sont voisines.",
    "Transformations : angle de 30° pour les tableaux rectangulaires ; réductions circulaires coniques d'angle au plus 45° (tableau A.1) ; passages de rectangulaire à circulaire lus dans les tableaux A.12 et A.14, les tableaux A.13 et A.15 du texte paraissant erronés.",
    "Coudes rectangulaires : coefficient C1 pris pour le rapport des côtés le plus défavorable ; le texte ne traite que les coudes à 90°, la même valeur est retenue à 45° (entrée la plus proche, § A.3). Sections oblongues traitées comme des rectangles de mêmes côtés.",
    "Flexibles : formule majorante des § A.3.5.1 et A.3.5.2 (10⁷ au lieu de 9·10⁶ du § A.2.1), longueur majorée de 2 m par coude. Le flexible de raccordement des bouches est compté droit, sans cette majoration."
  ];

  /* Hypothèses de la note. Sans piquage à 45° demandé, la liste de base. Sinon la ligne des tés est
     remplacée : o = { appliques : nombre de piquages calculés à 45°, confluence et rectangulaire :
     nombre de piquages demandés à 45° qui gardent la valeur à 90° }. */
  function hypotheses(o) {
    const h = HYPOTHESES.slice();
    if (!o || !(o.appliques || o.confluence || o.rectangulaire)) return h;
    const i = h.findIndex(x => x.startsWith("Tés :"));
    const s = n => n > 1 ? "s" : "";
    const l = [h[i].replace("Tés : piquages à 90° ;", "Tés : piquages à 90° ou à 45° selon le réglage du projet et des tronçons ;")];
    if (o.appliques) l.push(`Piquages à 45° (${o.appliques} piquage${s(o.appliques)} en divergence) : conduit circulaire, ζ = A' (1 + (v1/v)² - 2 (v1/v) cos 45°) du § A.3.2.4, appliqué aussi à diamètres égaux (le cas D1/D = 1 n'est écrit qu'à 90°) ; dérivation rectangulaire, colonne 45° du tableau A.11. La branche rectiligne d'un conduit circulaire ne dépend pas de l'angle. Les raccords à 45° sont à prescrire au CCTP et à reporter sur les plans.`);
    if (o.confluence) l.push(`Confluences (reprise, extraction, air neuf) : ${o.confluence} piquage${s(o.confluence)} à 45° calculé${s(o.confluence)} avec les pertes à 90°. Les formules à 45° du § A.3.2.3 telles qu'imprimées sont douteuses (pour un piquage de faible débit, la branche latérale y perd plus qu'à 90°) et la confluence rectangulaire (§ A.3.3.3) n'est donnée qu'à 90°.`);
    if (o.rectangulaire) l.push(`Piquages circulaires sur conduit rectangulaire : ${o.rectangulaire} piquage${s(o.rectangulaire)} à 45° calculé${s(o.rectangulaire)} avec la valeur à 90°, seul cas donné (§ A.3.4.3).`);
    h.splice(i, 1, ...l);
    return h;
  }

  const API = { SOURCE, T, RAYONS, ANGLE_TRANSFO, HYPOTHESES, GARDE_90, hypotheses, lire, coude, te, changement, flexible };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (racine) racine.SINGULARITES_GV = API;
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : null);

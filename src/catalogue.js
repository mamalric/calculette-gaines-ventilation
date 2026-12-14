/* Bible des raccords : la seule source des pièces de ventilation dessinées (demande du 2026-12-14).
   Chaque pièce est paramétrique : ses paramètres, ce que la norme admet (controle), ses cotes, ses
   raccordements (ports) et son volume. Un raccord qui n'est pas ici ne se dessine pas ; une pièce
   "refusée" ne se construit pas.
   Unités : millimètres dans le catalogue, mètres dans le maillage. Repère de la pièce : origine au point
   de croisement des axes, l'air va vers +x, les piquages partent vers +y, z vers le haut.
   Sources : NF EN 1506 (septembre 2007) pour le circulaire, NF EN 1505 (octobre 1998) pour le
   rectangulaire. Ce qu'aucune des deux ne cote est marqué "usage" (pièce courante, cotes de dessin)
   ou "fabricant" (encombrement indicatif). */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const P = enNode ? require("./pieces3d.js") : racine.PIECES3D;
  const { add, sub, mul, unit, Z } = P;

  /* ------------------------------------------------------------------ dimensions normalisées */
  const D_REC = [63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250];   // EN 1506, tableau 1
  const D_COMP = [150, 300, 355, 450, 560, 710, 900, 1120];
  const DIAMETRES = [...D_REC, ...D_COMP].sort((a, b) => a - b);

  // EN 1505, tableau 1 : pour chaque grand côté, les petits côtés admis
  const RECT = {
    200: [100, 150, 200], 250: [100, 150, 200, 250], 300: [100, 150, 200, 250, 300], 400: [100, 150, 200, 250, 300, 400],
    500: [150, 200, 250, 300, 400, 500], 600: [150, 200, 250, 300, 400, 500, 600], 800: [200, 250, 300, 400, 500, 600, 800],
    1000: [250, 300, 400, 500, 600, 800, 1000], 1200: [300, 400, 500, 600, 800, 1000, 1200], 1400: [400, 500, 600, 800, 1000, 1200],
    1600: [400, 500, 600, 800, 1000, 1200], 1800: [500, 600, 800, 1000, 1200], 2000: [500, 600, 800, 1000, 1200]
  };
  const COTES_RECT = [100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000];

  // EN 1506, tableaux 4 (tés et piquages) et 5 (transformations) : pour chaque grand diamètre, les petits
  // admis ; R = dimensions recommandées, A = dimensions complémentaires
  const lire = txt => { const t = {}; for (const l of txt.trim().split("\n")) { const [d, ...reste] = l.trim().split(/\s+/); t[d] = Object.fromEntries(reste.map(x => [x.slice(1), x[0]])); } return t; };
  const T4 = lire(`
    80 R63 R80
    100 R63 R80 R100
    125 R80 R100 R125
    150 A80 A100 A125 A150
    160 R80 R100 R125 A150 R160
    200 R80 R100 R125 A150 R160 R200
    250 R80 R100 R125 A150 R160 R200 R250
    300 A100 A125 A150 A160 A200 A250 A300
    315 R100 R125 A150 R160 R200 R250 A300 R315
    355 A160 A200 A250 A300 A315 A355
    400 R160 R200 R250 A300 R315 A355 R400
    450 A200 A250 A300 A315 A355 A400 A450
    500 R200 R250 A300 R315 A355 R400 A450 R500
    560 A250 A300 A315 A355 A400 A450 A500 A560
    630 R250 A300 R315 A355 R400 A450 R500 A560 R630
    710 A315 A355 A400 A450 A500 A560 A630 A710
    800 R315 A355 R400 A450 R500 A560 R630 A710 R800
    900 A400 A450 A500 A560 A630 A710 A800 A900
    1000 R400 A450 R500 A560 R630 A710 R800 A900 R1000
    1120 A500 A560 A630 A710 A800 A900 A1000 A1120
    1250 R500 A560 R630 A710 R800 A900 R1000 A1120 R1250`);
  const T5 = lire(`
    80 R63
    100 R63 R80
    125 R63 R80 R100
    150 A80 A100 A125
    160 R80 R100 R125 A150
    200 R100 R125 A150 R160
    250 R125 A150 R160 R200
    300 A150 A160 A200 A250
    315 R160 R200 R250
    355 A200 A250 A300 A315
    400 R250 A300 R315 A355
    450 A300 A315 A355 A400
    500 A355 R400 A450
    560 A400 A450 A500
    630 A450 R500 A560
    710 A500 A560 A630
    800 A560 R630 A710
    900 A630 A710 A800
    1000 R710 R800 A900
    1120 A800 A900 A1000
    1250 A900 R1000`);

  const NIVEAUX = ["normalisée", "complémentaire", "sur mesure", "refusée"];
  function avis() {
    const a = { niveau: "normalisée", messages: [] };
    a.au_moins = (niveau, message) => { if (NIVEAUX.indexOf(niveau) > NIVEAUX.indexOf(a.niveau)) a.niveau = niveau; if (message) a.messages.push(message); return a; };
    a.refus = message => a.au_moins("refusée", message);
    return a;
  }
  const diametre = (a, d, nom) => {
    if (D_COMP.includes(d)) a.au_moins("complémentaire", `${nom} ${d} : diamètre complémentaire (NF EN 1506, tableau 1).`);
    else if (!D_REC.includes(d)) a.au_moins("sur mesure", `${nom} ${d} : diamètre hors du tableau 1 de la NF EN 1506.`);
  };
  const cotes = (a, x, y, nom) => {
    const g = Math.max(x, y), p = Math.min(x, y);
    if (!(RECT[g] || []).includes(p)) a.au_moins("sur mesure", `${nom} ${x} x ${y} : section hors du tableau 1 de la NF EN 1505.`);
  };
  const combinaison = (a, table, numero, grand, petit) => {
    const v = (table[grand] || {})[petit];
    if (v === "A") a.au_moins("complémentaire", `${grand} avec ${petit} : combinaison complémentaire (NF EN 1506, tableau ${numero}).`);
    else if (!v) a.au_moins("sur mesure", `${grand} avec ${petit} : combinaison absente du tableau ${numero} de la NF EN 1506.`);
  };

  /* ------------------------------------------------------------------ outils de dessin */
  const M = v => v / 1000;
  const X = [1, 0, 0], Y = [0, 1, 0];
  const rond = d => ({ l: M(d), h: M(d), rond: true });
  const rect = (l, h) => ({ l: M(l), h: M(h), rond: false });
  const pt = (x, y = 0, z = 0) => [M(x), M(y), M(z)];
  const port = (nom, pos, dir, section) => ({ nom, pos, dir, section });
  const D = d => ({ d });
  const R = (a, b) => ({ a, b });
  const tang = deg => Math.tan(deg * Math.PI / 360);   // tan(angle / 2)
  const BLEU = "#2b7bba", JOINT = "#1f5a88";

  // Extrémité d'une pièce : bride pour le rectangulaire, jonc pour le circulaire
  function bout(m, pos, dir, s) {
    const piece = m.piece(JOINT, { joint: s.rond ? "rond" : "bride" });
    if (s.rond) P.droit(m, add(pos, dir, -0.008), pos, P.gonfle(s, 0.004), piece, { fond0: false });
    else P.droit(m, add(pos, dir, -0.012), pos, P.gonfle(s, 0.018), piece, { fond0: true, fond1: true, cote: Math.abs(dir[2]) > 0.9 ? Y : unit(P.cross(dir, Z)) });
  }
  // Segment de p0 à p1, section s0 puis s1, sans vrille : largeur horizontale
  const seg = (m, p0, p1, s0, s1, piece, o = {}) => P.droit(m, p0, p1, s0, piece, { s1: s1 || s0, ...o });
  // Coude d'angle alpha dans le plan horizontal, rayon d'axe r, tangentes de longueur t = r.tan(alpha / 2) au point O
  function cintre(m, O, deg, r, s, piece) {
    const v = [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180), 0], t = r * tang(deg);
    const pts = P.arc(O, X, v, t);
    P.tube(m, droitsAuBout(P.reperes(pts), X, v), pts.map(() => s), piece);
    return { v, t, debut: pts[0], fin: pts[pts.length - 1] };
  }

  // Les sections d'extrémité d'un tube courbe sont perpendiculaires à l'axe exact du raccordement (et non à la
  // première corde de l'arc), sans quoi la pièce voisine ne s'ajusterait pas
  function droitsAuBout(rep, t0, t1) {
    for (const [r, t] of [[rep[0], t0], [rep[rep.length - 1], t1]]) {
      r.t = t; r.c = unit(sub(r.c, mul(t, P.dot(r.c, t)))); r.u = unit(P.cross(r.c, t));
    }
    return rep;
  }

  /* ------------------------------------------------------------------ paramètres */
  const pD = (id, nom, def) => ({ id, nom, unite: "mm", valeurs: DIAMETRES, def });
  const pC = (id, nom, def) => ({ id, nom, unite: "mm", valeurs: COTES_RECT, def });
  const pA = { id: "angle", nom: "Angle", unite: "°", valeurs: [90, 45, 30, 15], def: 90 };
  const pC0 = (id, nom) => ({ id, nom, unite: "mm", valeurs: [0, ...COTES_RECT], def: 0 });
  const pL = (def, max = 3000) => ({ id: "L", nom: "Longueur", unite: "mm", min: 100, max, pas: 50, def });
  const pForme = (valeurs, nom = "Forme") => ({ id: "forme", nom, valeurs, def: valeurs[0] });
  const pPetit = (id, nom, def, max, pas = 5) => ({ id, nom, unite: "mm", min: 0, max, pas, def });

  /* ------------------------------------------------------------------ les pièces */
  const PIECES = [
    { id: "droit_circ", famille: "Circulaire", nom: "Conduit droit", statut: "norme", source: "NF EN 1506 (septembre 2007), tableau 1",
      formules: ["L : longueur effective"], params: [pD("d", "Diamètre", 250), pL(600)],
      controle: p => { const a = avis(); diametre(a, p.d, "Ø"); return a; },
      cotes: p => [["L", p.L]],
      ports: p => [port("amont", pt(-p.L / 2), [-1, 0, 0], D(p.d)), port("aval", pt(p.L / 2), X, D(p.d))],
      dessiner: (m, p) => seg(m, pt(-p.L / 2), pt(p.L / 2), rond(p.d), null, m.piece(BLEU)) },

    { id: "coude_circ", famille: "Circulaire", nom: "Coude", statut: "norme", source: "NF EN 1506 (septembre 2007), § 5.3, tableau 3, figures 2 et 3",
      formules: ["rm = 100 si d1 ≤ 100, sinon rm = d1", "l = rm x tan(angle / 2)"], params: [pD("d", "Diamètre", 250), pA],
      controle: p => { const a = avis(); diametre(a, p.d, "Ø"); if (![90, 45, 30, 15].includes(p.angle)) a.refus("Angle de coude : 90, 45, 30 ou 15°."); return a; },
      cotes: p => { const rm = Math.max(100, p.d); return [["rm", rm], ["l", rm * tang(p.angle)]]; },
      ports: p => { const l = Math.max(100, p.d) * tang(p.angle), v = [Math.cos(p.angle * Math.PI / 180), Math.sin(p.angle * Math.PI / 180), 0];
        return [port("amont", pt(-l), [-1, 0, 0], D(p.d)), port("aval", mul(v, M(l)), v, D(p.d))]; },
      dessiner: (m, p) => cintre(m, pt(0), p.angle, M(Math.max(100, p.d)), rond(p.d), m.piece(BLEU)) },

    { id: "te_circ", famille: "Circulaire", nom: "Té", statut: "norme", source: "NF EN 1506 (septembre 2007), § 5.4.3, tableau 4, figures 5 et 6",
      formules: ["embouti : l1 > 0,5 d3 + r, l3 > 0,5 d1 + r, r ≥ 10", "conique : l1 > 0,5 d3 + s, l3 > 0,5 d1 + s, s > 0,15 d3", "cotes de dessin : la valeur minimale + 10 mm"],
      params: [pD("d1", "Conduit d1", 315), pD("d3", "Piquage d3", 200), pForme(["embouti", "conique"])],
      controle: p => controlePiquage(p),
      cotes: p => { const k = congeTe(p); return [[p.forme === "conique" ? "s" : "r", k], ["l1", 0.5 * p.d3 + k + 10], ["l3", 0.5 * p.d1 + k + 10]]; },
      ports: p => { const k = congeTe(p), l1 = 0.5 * p.d3 + k + 10, l3 = 0.5 * p.d1 + k + 10;
        return [port("amont", pt(-l1), [-1, 0, 0], D(p.d1)), port("aval", pt(l1), X, D(p.d1)), port("piquage", pt(0, l3), Y, D(p.d3))]; },
      dessiner: (m, p) => { const k = congeTe(p), l1 = 0.5 * p.d3 + k + 10, l3 = 0.5 * p.d1 + k + 10, piece = m.piece(BLEU);
        seg(m, pt(-l1), pt(l1), rond(p.d1), null, piece); selle(m, p.d1, p.d3, Y, l3, k, piece, p.forme === "conique"); } },

    { id: "piquage_circ", famille: "Circulaire", nom: "Piquage sur conduit", statut: "norme", source: "NF EN 1506 (septembre 2007), § 5.4.2, tableau 4, figure 4",
      formules: ["embouti : l3 > 0,5 d + r, r ≥ 10", "conique : l3 > 0,5 d + s, s > 0,15 d3", "cotes de dessin : la valeur minimale + 10 mm"],
      params: [pD("d1", "Conduit d", 315), pD("d3", "Piquage d3", 160), pForme(["embouti", "conique"])],
      controle: p => controlePiquage(p),
      cotes: p => { const k = congeTe(p); return [[p.forme === "conique" ? "s" : "r", k], ["l3", 0.5 * p.d1 + k + 10], ["emprise sur le conduit", p.d3 + 2 * k]]; },
      ports: p => { const k = congeTe(p), e = 0.5 * p.d3 + k + 10, l3 = 0.5 * p.d1 + k + 10;
        return [port("amont", pt(-e), [-1, 0, 0], D(p.d1)), port("aval", pt(e), X, D(p.d1)), port("piquage", pt(0, l3), Y, D(p.d3))]; },
      dessiner: (m, p) => { const k = congeTe(p), e = 0.5 * p.d3 + k + 10, l3 = 0.5 * p.d1 + k + 10;
        seg(m, pt(-e), pt(e), rond(p.d1), null, m.piece("#9fb8cc")); selle(m, p.d1, p.d3, Y, l3, k, m.piece(BLEU), p.forme === "conique"); } },

    { id: "te_45", famille: "Circulaire", nom: "Té avec piquage à 45°", statut: "usage", source: "NF EN 1506 (septembre 2007), figure 7 a (figurée, non cotée)",
      formules: ["piquage incliné dans le sens de l'air", "emprise du piquage sur le conduit = d3 / sin 45°"], params: [pD("d1", "Conduit d1", 315), pD("d3", "Piquage d3", 200)],
      controle: p => controlePiquage(p),
      cotes: p => { const k = cotes45(p); return [["amont", k.am], ["aval", k.av], ["piquage, sur son axe", k.lb]]; },
      ports: p => { const k = cotes45(p), u = unit([1, 1, 0]);
        return [port("amont", pt(-k.am), [-1, 0, 0], D(p.d1)), port("aval", pt(k.av), X, D(p.d1)), port("piquage", mul(u, M(k.lb)), u, D(p.d3))]; },
      dessiner: (m, p) => { const k = cotes45(p), u = unit([1, 1, 0]), piece = m.piece(BLEU);
        seg(m, pt(-k.am), pt(k.av), rond(p.d1), null, piece); selle(m, p.d1, p.d3, u, k.lb, 0, piece); } },

    { id: "croix_circ", famille: "Circulaire", nom: "Croix", statut: "usage", source: "NF EN 1506 (septembre 2007), figure 7 b (figurée, non cotée)",
      formules: ["cotes reprises du té embouti : l1 = 0,5 d3 + r + 10, l3 = 0,5 d1 + r + 10"], params: [pD("d1", "Conduit d1", 315), pD("d3", "Piquages d3", 160)],
      controle: p => controlePiquage({ ...p, forme: "embouti" }),
      cotes: p => [["l1", 0.5 * p.d3 + 20], ["l3", 0.5 * p.d1 + 20]],
      ports: p => { const l1 = 0.5 * p.d3 + 20, l3 = 0.5 * p.d1 + 20;
        return [port("amont", pt(-l1), [-1, 0, 0], D(p.d1)), port("aval", pt(l1), X, D(p.d1)), port("piquage gauche", pt(0, l3), Y, D(p.d3)), port("piquage droit", pt(0, -l3), [0, -1, 0], D(p.d3))]; },
      dessiner: (m, p) => { const l1 = 0.5 * p.d3 + 20, l3 = 0.5 * p.d1 + 20, piece = m.piece(BLEU);
        seg(m, pt(-l1), pt(l1), rond(p.d1), null, piece); selle(m, p.d1, p.d3, Y, l3, 10, piece); selle(m, p.d1, p.d3, [0, -1, 0], l3, 10, piece); } },

    { id: "transfo_circ", famille: "Circulaire", nom: "Transformation (réduction)", statut: "norme", source: "NF EN 1506 (septembre 2007), § 5.4.5, tableau 5, figure 8",
      formules: ["concentrique : l = (d1 - d2) / (2 tan(angle / 2))", "excentrique : l = (d1 - d2) / tan(angle)", "15° < angle < 60° (jusqu'à 90° embouti, d1 ≤ 315)"],
      params: [pD("d1", "Diamètre d1", 315), pD("d2", "Diamètre d2", 250), { id: "angle", nom: "Angle", unite: "°", min: 16, max: 89, pas: 1, def: 30 }, pForme(["concentrique", "excentrique"]),
        { id: "dy", nom: "Déport de l'axe", unite: "mm", min: -1500, max: 1500, pas: 25, def: 0 }],
      controle: p => { const a = avis(); diametre(a, p.d1, "d1"); diametre(a, p.d2, "d2");
        if (p.d2 > p.d1 || (p.d2 === p.d1 && !p.dy)) return a.refus("d2 doit être plus petit que d1.");
        const max = p.d1 <= 315 ? 90 : 60;
        if (!(p.angle > 15 && p.angle < max)) a.refus(`Angle admis : plus de 15° et moins de ${max}° (NF EN 1506, figure 8).`);
        if (p.d2 < p.d1) combinaison(a, T5, 5, p.d1, p.d2);
        return a; },
      cotes: p => [["l", lTransfoCirc(p)], ...(p.dy ? [["déport", Math.abs(p.dy)]] : [])],
      ports: p => { const l = lTransfoCirc(p);
        return [port("grand côté", pt(-l / 2), [-1, 0, 0], D(p.d1)), port("petit côté", pt(l / 2, axeCirc(p)), X, D(p.d2))]; },
      dessiner: (m, p) => { const l = lTransfoCirc(p);
        cone(m, pt(-l / 2), pt(l / 2, axeCirc(p)), rond(p.d1), rond(p.d2), m.piece(BLEU)); } },

    { id: "bouchon_circ", famille: "Circulaire", nom: "Bouchon", statut: "norme", source: "NF EN 1506 (septembre 2007), § 5.4.6, figure 9",
      formules: ["diamètres du tableau 1"], params: [pD("d", "Diamètre", 250)],
      controle: p => { const a = avis(); diametre(a, p.d, "Ø"); return a; },
      cotes: () => [["épaisseur dessinée", 60]],
      ports: p => [port("amont", pt(-60), [-1, 0, 0], D(p.d))],
      dessiner: (m, p) => seg(m, pt(-60), pt(0), rond(p.d), null, m.piece(BLEU), { fond1: true }) },

    { id: "droit_rect", famille: "Rectangulaire", nom: "Conduit droit", statut: "norme", source: "NF EN 1505 (octobre 1998), tableau 1",
      formules: ["L : longueur effective, a : largeur, b : hauteur"], params: [pC("a", "Largeur a", 500), pC("b", "Hauteur b", 200), pL(1200)],
      controle: p => { const a = avis(); cotes(a, p.a, p.b, "Section"); return a; },
      cotes: p => [["L", p.L]],
      ports: p => [port("amont", pt(-p.L / 2), [-1, 0, 0], R(p.a, p.b)), port("aval", pt(p.L / 2), X, R(p.a, p.b))],
      dessiner: (m, p) => seg(m, pt(-p.L / 2), pt(p.L / 2), rect(p.a, p.b), null, m.piece(BLEU)) },

    { id: "coude_rect", famille: "Rectangulaire", nom: "Coude", statut: "norme", source: "NF EN 1505 (octobre 1998), § 5.1, figure 3",
      formules: ["a : côté dans le plan du coude, r : rayon intérieur ≥ 100", "l = (0,5 a + r) x tan(angle / 2) + e, avec e ≥ 25", "grandes dimensions : aubes directrices (annexe B)"],
      params: [pC("a", "Côté dans le plan a", 500), pC("b", "Hauteur b", 200), pA, { id: "r", nom: "Rayon intérieur r", unite: "mm", min: 0, max: 600, pas: 25, def: 100 }],
      controle: p => { const a = avis(); cotes(a, p.a, p.b, "Section"); if (p.r < 100) a.refus("Rayon intérieur d'au moins 100 mm (NF EN 1505, figure 3)."); if (!(p.angle > 0 && p.angle <= 90)) a.refus("Coude de 90° au plus."); return a; },
      cotes: p => [["r", p.r], ["e", 25], ["l", (0.5 * p.a + p.r) * tang(p.angle) + 25]],
      ports: p => { const l = (0.5 * p.a + p.r) * tang(p.angle) + 25, v = [Math.cos(p.angle * Math.PI / 180), Math.sin(p.angle * Math.PI / 180), 0];
        return [port("amont", pt(-l), [-1, 0, 0], R(p.a, p.b)), port("aval", mul(v, M(l)), v, R(p.a, p.b))]; },
      dessiner: (m, p) => { const s = rect(p.a, p.b), piece = m.piece(BLEU), c = cintre(m, pt(0), p.angle, M(0.5 * p.a + p.r), s, piece);
        seg(m, add(c.debut, X, -0.025), c.debut, s, null, piece); seg(m, c.fin, add(c.fin, c.v, 0.025), s, null, piece); } },

    { id: "coude_transfo_rect", famille: "Rectangulaire", nom: "Coude de transformation à 90°", statut: "norme", source: "NF EN 1505 (octobre 1998), figure 3 c",
      formules: ["r ≥ 100, rayon extérieur = c + r", "l1 = 0,5 c + r + e (vers l'entrée)", "l2 = 0,5 a + r + e (vers la sortie)"],
      params: [pC("a", "Entrée a", 600), pC("c", "Sortie c", 400), pC("b", "Hauteur b", 200), { id: "r", nom: "Rayon intérieur r", unite: "mm", min: 0, max: 600, pas: 25, def: 100 }],
      controle: p => { const a = avis(); cotes(a, p.a, p.b, "Entrée"); cotes(a, p.c, p.b, "Sortie"); if (p.r < 100) a.refus("Rayon intérieur d'au moins 100 mm (NF EN 1505, figure 3)."); if (p.a === p.c) a.au_moins("sur mesure", "Entrée et sortie égales : prendre le coude simple."); return a; },
      cotes: p => [["r", p.r], ["l1", 0.5 * p.c + p.r + 25], ["l2", 0.5 * p.a + p.r + 25]],
      ports: p => { const l1 = 0.5 * p.c + p.r + 25, l2 = 0.5 * p.a + p.r + 25;
        return [port("amont", pt(-l1), [-1, 0, 0], R(p.a, p.b)), port("aval", pt(0, l2), Y, R(p.c, p.b))]; },
      dessiner: (m, p) => { const l1 = 0.5 * p.c + p.r + 25, l2 = 0.5 * p.a + p.r + 25, piece = m.piece(BLEU), n = 12;
        // centre de cintrage : au coin intérieur ; la largeur passe de a à c le long du quart de tour
        const O = pt(-l1 + 25, l2 - 25), stations = [];
        for (let i = 0; i <= n; i++) { const t = i / n * Math.PI / 2, w = p.a + (p.c - p.a) * i / n, rm = M(p.r + w / 2);
          stations.push({ p: add(add(O, X, rm * Math.sin(t)), Y, -rm * Math.cos(t)), c: [Math.sin(t), -Math.cos(t), 0], u: Z, l: w, h: p.b }); }
        loft(m, stations, piece);
        const pts = stations.map(q => q.p);
        seg(m, pt(-l1), pts[0], rect(p.a, p.b), null, piece); seg(m, pts[n], pt(0, l2), rect(p.c, p.b), null, piece); } },

    { id: "derivation_rect", famille: "Rectangulaire", nom: "Dérivation sur paroi latérale", statut: "norme", source: "NF EN 1505 (octobre 1998), § 5.2, figure 4, tableau 2",
      formules: ["arrondi de rayon r, ou pan coupé à 45° de côté f, du côté d'où vient l'air", "e ≥ 25", "r et f minimaux selon la largeur a du piquage (tableau 2)"],
      params: [pC("A", "Conduit, largeur", 800), pC("B", "Conduit, hauteur", 200), pC("a", "Piquage a", 300), pC("b", "Piquage b", 200), pForme(["arrondi", "pan coupé"])],
      controle: p => { const a = avis(); cotes(a, p.A, p.B, "Conduit"); cotes(a, p.a, p.b, "Piquage"); if (p.b > p.B) a.refus("Le piquage est plus haut que la paroi qui le reçoit."); return a; },
      cotes: p => { const t = tableau2(p.a); return [["r", t.r], ["f", t.f], ["e", 25], ["emprise sur le conduit", p.a + (p.forme === "arrondi" ? t.r : t.f)]]; },
      ports: p => { const k = derivation(p);
        return [port("amont", pt(k.x0), [-1, 0, 0], R(p.A, p.B)), port("aval", pt(k.x1), X, R(p.A, p.B)), port("piquage", pt(0, k.l), Y, R(p.a, p.b))]; },
      dessiner: (m, p) => { const k = derivation(p), piece = m.piece(BLEU), h = p.B / 2;
        seg(m, pt(k.x0), pt(k.x1), rect(p.A, p.B), null, piece);
        // le piquage est évasé côté amont seulement : on dessine ses deux parois et son fond
        const stations = [], n = p.forme === "arrondi" ? 8 : 1, y0 = p.A / 2 - 5, y1 = p.A / 2 + k.k;
        for (let i = 0; i <= n; i++) { const f = i / n, y = y0 + (y1 - y0) * f, ev = p.forme === "arrondi" ? k.k * (1 - Math.sin(f * Math.PI / 2)) : k.k * (1 - f);
          stations.push({ p: pt(-ev / 2, y), c: X, u: Z, l: p.a + ev, h: Math.min(p.b, p.B - 4) }); }
        stations.push({ p: pt(0, k.l), c: X, u: Z, l: p.a, h: Math.min(p.b, p.B - 4) });
        loft(m, stations, piece); } },

    { id: "piquage_rond_rect", famille: "Rectangulaire", nom: "Piquage circulaire sur conduit rectangulaire", statut: "norme", source: "NF EN 1505 (octobre 1998), figure 7",
      formules: ["10 ≤ r ≤ 25", "le collet (d3 + 2 r) tient dans la paroi qui le reçoit"],
      params: [pC("A", "Conduit, largeur", 600), pC("B", "Conduit, hauteur", 250), pD("d3", "Piquage d3", 160), { id: "r", nom: "Congé r", unite: "mm", min: 0, max: 50, pas: 5, def: 15 }],
      controle: p => { const a = avis(); cotes(a, p.A, p.B, "Conduit"); diametre(a, p.d3, "d3");
        if (p.r < 10 || p.r > 25) a.refus("Congé compris entre 10 et 25 mm (NF EN 1505, figure 7).");
        if (p.d3 + 2 * p.r > p.B) a.refus(`Le piquage et son collet (${p.d3 + 2 * p.r} mm) dépassent la paroi de ${p.B} mm.`); return a; },
      cotes: p => [["r", p.r], ["saillie", p.r + emboitement(p.d3)], ["emprise sur le conduit", p.d3 + 2 * p.r]],
      ports: p => { const e = 0.5 * p.d3 + p.r + 10, l = p.A / 2 + p.r + emboitement(p.d3);
        return [port("amont", pt(-e), [-1, 0, 0], R(p.A, p.B)), port("aval", pt(e), X, R(p.A, p.B)), port("piquage", pt(0, l), Y, D(p.d3))]; },
      dessiner: (m, p) => { const e = 0.5 * p.d3 + p.r + 10, l = p.A / 2 + p.r + emboitement(p.d3), piece = m.piece(BLEU);
        seg(m, pt(-e), pt(e), rect(p.A, p.B), null, m.piece("#9fb8cc"));
        collet(m, p.A / 2, p.d3, p.r, piece); seg(m, pt(0, p.A / 2), pt(0, l), rond(p.d3), null, piece); } },

    { id: "transfo_rect", famille: "Rectangulaire", nom: "Transformation entre rectangulaires", statut: "norme", source: "NF EN 1505 (octobre 1998), § 5.3, figure 5",
      formules: ["angle : le plus grand entre deux faces opposées, < 60°", "l = plus grand écart de côté / (2 tan(angle / 2)) + 2 e, avec e ≥ 25",
        "déport : écart des deux axes en largeur ; jusqu'à un côté droit c'est l'excentrique de la figure 5 ; au-delà la pièce dévoie (non figurée dans la norme) et sa face la plus inclinée fait l'angle choisi"],
      params: [pC("a", "Côté 1, largeur", 800), pC("b", "Côté 1, hauteur", 200), pC("c", "Côté 2, largeur", 500), pC("d", "Côté 2, hauteur", 200), { id: "angle", nom: "Angle", unite: "°", min: 10, max: 75, pas: 5, def: 30 },
        { id: "dy", nom: "Déport de l'axe", unite: "mm", min: -1500, max: 1500, pas: 25, def: 0 }],
      controle: p => { const a = avis(); cotes(a, p.a, p.b, "Côté 1"); cotes(a, p.c, p.d, "Côté 2");
        if (p.a === p.c && p.b === p.d && !p.dy) a.refus("Les deux sections sont identiques.");
        if (!(p.angle > 0 && p.angle < 60)) a.refus("Angle de moins de 60° (NF EN 1505, figure 5)."); return a; },
      cotes: p => [["e", 25], ["l", lDesaxee(p) + 50], ...(p.dy ? [["déport", Math.abs(p.dy)]] : [])],
      ports: p => { const l = lDesaxee(p) + 50;
        return [port("côté 1", pt(-l / 2), [-1, 0, 0], R(p.a, p.b)), port("côté 2", pt(l / 2, p.dy || 0), X, R(p.c, p.d))]; },
      dessiner: (m, p) => { const l = lDesaxee(p) + 50, piece = m.piece(BLEU), s0 = rect(p.a, p.b), s1 = rect(p.c, p.d), dy = p.dy || 0;
        seg(m, pt(-l / 2), pt(-l / 2 + 25), s0, null, piece); seg(m, pt(l / 2 - 25, dy), pt(l / 2, dy), s1, null, piece);
        loft(m, [{ p: pt(-l / 2 + 25), c: [0, -1, 0], u: Z, l: p.a, h: p.b }, { p: pt(l / 2 - 25, dy), c: [0, -1, 0], u: Z, l: p.c, h: p.d }], piece); } },

    { id: "transfo_rect_circ", famille: "Rectangulaire", nom: "Transformation rectangulaire et circulaire", statut: "norme", source: "NF EN 1505 (octobre 1998), § 5.3, figure 6",
      formules: ["angle < 60°", "l = plus grand écart / (2 tan(angle / 2)) + e + lp, avec e ≥ 25", "100 mm au moins pour passer du carré au rond (cote de dessin)"],
      params: [pC("a", "Largeur a", 400), pC("b", "Hauteur b", 200), pD("d2", "Diamètre d2", 250), { id: "angle", nom: "Angle", unite: "°", min: 10, max: 75, pas: 5, def: 30 },
        { id: "dy", nom: "Déport de l'axe", unite: "mm", min: -1500, max: 1500, pas: 25, def: 0 }],
      controle: p => { const a = avis(); cotes(a, p.a, p.b, "Section"); diametre(a, p.d2, "d2"); if (!(p.angle > 0 && p.angle < 60)) a.refus("Angle de moins de 60° (NF EN 1505, figure 6)."); return a; },
      cotes: p => [["e", 25], ["lp", emboitement(p.d2)], ["l", lRectCirc(p)], ...(p.dy ? [["déport", Math.abs(p.dy)]] : [])],
      ports: p => { const l = lRectCirc(p);
        return [port("rectangulaire", pt(-l / 2), [-1, 0, 0], R(p.a, p.b)), port("circulaire", pt(l / 2, p.dy || 0), X, D(p.d2))]; },
      dessiner: (m, p) => { const l = lRectCirc(p), lp = emboitement(p.d2), piece = m.piece(BLEU), dy = p.dy || 0;
        seg(m, pt(-l / 2), pt(-l / 2 + 25), rect(p.a, p.b), null, piece); cone(m, pt(-l / 2 + 25), pt(l / 2 - lp, dy), rect(p.a, p.b), rond(p.d2), piece); seg(m, pt(l / 2 - lp, dy), pt(l / 2, dy), rond(p.d2), null, piece); } },

    { id: "culotte_rect", famille: "Rectangulaire", nom: "Culotte franche (deux coudes accolés)", statut: "usage", source: "non figurée dans la NF EN 1505 ; chaque branche suit les cotes du coude (figure 3)",
      formules: ["a = a1 + a2 : les deux branches se partagent la largeur d'entrée", "chaque branche est un coude de rayon intérieur r ≥ 100"],
      params: [pC("a1", "Branche gauche a1", 400), pC("a2", "Branche droite a2", 400), pC("b", "Hauteur b", 200), { id: "r", nom: "Rayon intérieur r", unite: "mm", min: 0, max: 600, pas: 25, def: 100 }],
      controle: p => { const a = avis(); cotes(a, p.a1 + p.a2, p.b, "Entrée"); cotes(a, p.a1, p.b, "Branche gauche"); cotes(a, p.a2, p.b, "Branche droite"); if (p.r < 100) a.refus("Rayon intérieur d'au moins 100 mm (NF EN 1505, figure 3)."); return a; },
      cotes: p => [["a", p.a1 + p.a2], ["l1", 0.5 * p.a1 + p.r + 25], ["l2", 0.5 * p.a2 + p.r + 25]],
      ports: p => { const k = culotte(p);
        return [port("amont", pt(-25), [-1, 0, 0], R(p.a1 + p.a2, p.b)), port("gauche", pt(k.r1, k.y1), Y, R(p.a1, p.b)), port("droite", pt(k.r2, -k.y2), [0, -1, 0], R(p.a2, p.b))]; },
      dessiner: (m, p) => { const piece = m.piece(BLEU), n = 10;
        seg(m, pt(-25), pt(0), rect(p.a1 + p.a2, p.b), null, piece);
        for (const [w, s, y] of [[p.a1, 1, p.a2 / 2], [p.a2, -1, -p.a1 / 2]]) {
          const rm = p.r + w / 2, rep = [];
          for (let i = 0; i <= n; i++) { const t = i / n * Math.PI / 2; rep.push({ p: pt(rm * Math.sin(t), y + s * rm * (1 - Math.cos(t))), t: [Math.cos(t), s * Math.sin(t), 0], c: [s * Math.sin(t), -Math.cos(t), 0], u: Z }); }
          P.tube(m, rep, rep.map(() => rect(w, p.b)), piece);
          seg(m, pt(rm, y + s * rm), pt(rm, y + s * (rm + 25)), rect(w, p.b), null, piece);
        } } },

    { id: "bouchon_rect", famille: "Rectangulaire", nom: "Bouchon", statut: "usage", source: "non figuré dans la NF EN 1505",
      formules: ["tôle de fond à la section du conduit"], params: [pC("a", "Largeur a", 400), pC("b", "Hauteur b", 200)],
      controle: p => { const a = avis(); cotes(a, p.a, p.b, "Section"); return a; },
      cotes: () => [["épaisseur dessinée", 60]],
      ports: p => [port("amont", pt(-60), [-1, 0, 0], R(p.a, p.b))],
      dessiner: (m, p) => seg(m, pt(-60), pt(0), rect(p.a, p.b), null, m.piece(BLEU), { fond1: true }) },

    { id: "flexible", famille: "Terminaux et organes", nom: "Flexible", statut: "fabricant", source: "cintrage de dessin : rayon à l'axe de 1,5 diamètre",
      formules: ["longueur développée L = arc + partie droite", "la longueur admise relève des règles d'usage, pas du catalogue"],
      params: [pD("d", "Diamètre", 160), pL(800, 3000), { id: "angle", nom: "Coude", unite: "°", min: 0, max: 90, pas: 15, def: 90 }],
      controle: p => { const a = avis(); diametre(a, p.d, "Ø"); if (1.5 * p.d * p.angle * Math.PI / 180 > p.L + 0.5) a.refus("Trop court pour faire ce coude sans pincer le flexible."); return a; },
      cotes: p => [["rayon", 1.5 * p.d], ["développé", p.L]],
      ports: p => { const k = souple(p);
        return [port("amont", pt(0), [-1, 0, 0], D(p.d)), port("aval", k.fin, k.v, D(p.d))]; },
      dessiner: (m, p) => { const k = souple(p), n = Math.max(4, Math.round(p.L / 32)), pts = [];
        for (let i = 0; i <= n; i++) pts.push(P.abscisse(k.chemin, M(p.L) * i / n).p);
        P.tube(m, droitsAuBout(P.reperes(pts), X, k.v), pts.map((_, i) => { const x = M(p.d) * (i % 2 && i < n ? 0.84 : 1); return { l: x, h: x, rond: true }; }), m.piece(BLEU, { clair: 0.12 })); } },

    { id: "bouche_plenum", famille: "Terminaux et organes", nom: "Bouche ou diffuseur sur plénum", statut: "fabricant", source: "encombrement indicatif",
      formules: ["plénum à piquage latéral, façade carrée en plafond"], params: [pD("d", "Piquage", 160), { id: "f", nom: "Façade", unite: "mm", min: 300, max: 600, pas: 25, def: 400 }],
      controle: p => { const a = avis(); diametre(a, p.d, "Ø"); if (p.d > p.f - 100) a.refus("Piquage trop gros pour ce plénum."); return a; },
      cotes: p => [["plénum", p.f - 80], ["hauteur", p.d + 80]],
      ports: p => [port("piquage", pt(-(p.f - 80) / 2 - 40), [-1, 0, 0], D(p.d))],
      dessiner: (m, p) => { const c = p.f - 80, h = p.d + 80;
        P.pave(m, pt(0), X, Y, Z, M(c), M(c), M(h), m.piece("#c9d3da"));
        P.pave(m, pt(0, 0, -h / 2 - 20), X, Y, Z, M(p.f), M(p.f), M(40), m.piece(BLEU, { clair: 0.15 }));
        seg(m, pt(-c / 2 - 40), pt(-c / 2), rond(p.d), null, m.piece(BLEU)); } },

    ...["clapet", "module", "modulev", "registre", "silencieux", "batterie"].map(genre => ({
      id: "organe_" + genre, famille: "Terminaux et organes", nom: P.ORGANES[genre].nom.replace(" (dans la gaine)", ""), statut: "fabricant",
      source: genre === "module" ? "cartouche glissée dans la gaine circulaire : rien n'en dépasse ; encombrement indicatif" : "encombrement indicatif ; la pièce a la section du conduit",
      formules: ["posé sur une partie droite, à la section du conduit"],
      params: [pD("d", "Diamètre", genre === "module" ? 160 : 250), pC0("a", "Ou largeur a (0 : circulaire)"), pC0("b", "Et hauteur b"),
        ...(genre === "silencieux" ? [{ id: "long", nom: "Longueur", unite: "mm", min: 300, max: 3000, pas: 50, def: 1000 }] : [])],
      controle: p => { const a = avis();
        if (p.a && p.b) { cotes(a, p.a, p.b, "Section"); if (genre === "module") a.refus("Un module à cartouche ne se glisse que dans une gaine circulaire."); }
        else { diametre(a, p.d, "Ø"); if (genre === "module" && p.d > 250) a.au_moins("sur mesure", "Au-delà du Ø250, vérifier que le module existe chez le fabricant."); }
        return a; },
      cotes: p => [["longueur", p.long || P.ORGANES[genre].L * 1000]],
      ports: p => { const l = (p.long || P.ORGANES[genre].L * 1000) / 2 + 100, q = p.a && p.b ? R(p.a, p.b) : D(p.d); return [port("amont", pt(-l), [-1, 0, 0], q), port("aval", pt(l), X, q)]; },
      dessiner: (m, p) => { const l = (p.long || P.ORGANES[genre].L * 1000) / 2 + 100, s = p.a && p.b ? rect(p.a, p.b) : rond(p.d);
        seg(m, pt(-l), pt(l), s, null, m.piece("#9fb8cc"));
        P.organe(m, genre, pt(0), X, s, (p.long || P.ORGANES[genre].L * 1000) / 1000, 1, undefined, [0, 1, 0]); } })),

    { id: "flexible_s", famille: "Terminaux et organes", nom: "Flexible en S vers une bouche plus basse", statut: "fabricant", source: "cintrage de dessin : rayon à l'axe de 1,5 diamètre",
      formules: ["chute ≤ 2 rayons : deux arcs, développé = 2 r x acos(1 - chute / 2 r)", "au-delà : deux quarts de tour et une partie verticale"],
      params: [pD("d", "Diamètre", 125), { id: "chute", nom: "Chute", unite: "mm", min: 100, max: 1000, pas: 50, def: 300 }],
      controle: p => { const a = avis(); diametre(a, p.d, "Ø"); if (!(p.chute > 0)) a.refus("Sans chute, prendre le flexible droit."); return a; },
      cotes: p => { const k = courbeFlexible(p.d, p.chute / 1000); return [["rayon", 1.5 * p.d], ["développé", k.L * 1000], ["portée horizontale", k.avance * 1000]]; },
      ports: p => { const k = courbeFlexible(p.d, p.chute / 1000); return [port("amont", pt(0), [-1, 0, 0], D(p.d)), port("aval", pt(k.avance * 1000, 0, -p.chute), X, D(p.d))]; },
      dessiner: (m, p) => {
        const k = courbeFlexible(p.d, p.chute / 1000), r = M(1.5 * p.d), h = M(p.chute), a = h > 2 * r ? Math.PI / 2 : Math.acos(1 - h / (2 * r)), n = 8, pts = [];
        for (let i = 0; i <= n; i++) pts.push([r * Math.sin(a * i / n), 0, -r * (1 - Math.cos(a * i / n))]);
        for (let i = n; i >= 0; i--) pts.push([k.avance - r * Math.sin(a * i / n), 0, -h + r * (1 - Math.cos(a * i / n))]);
        const chemin = P.nettoyer(pts), total = P.longueur(chemin), np = Math.max(4, Math.round(total / 0.032)), q = [];
        for (let i = 0; i <= np; i++) q.push(P.abscisse(chemin, total * i / np).p);
        P.tube(m, droitsAuBout(P.reperes(q), X, X), q.map((_, i) => { const x = M(p.d) * (i % 2 && i < np ? 0.84 : 1); return { l: x, h: x, rond: true }; }), m.piece(BLEU, { clair: 0.12 })); } },

    { id: "grille", famille: "Terminaux et organes", nom: "Grille de prise d'air ou de rejet", statut: "fabricant", source: "encombrement indicatif",
      formules: ["cadre et lames, plus grands que la gaine de 140 mm"], params: [pD("d", "Diamètre", 315), pC0("a", "Ou largeur a (0 : circulaire)"), pC0("b", "Et hauteur b")],
      controle: p => { const a = avis(); if (p.a && p.b) cotes(a, p.a, p.b, "Section"); else diametre(a, p.d, "Ø"); return a; },
      cotes: p => { const k = cadre(p); return [["largeur", k.l], ["hauteur", k.h]]; },
      ports: p => [port("amont", pt(0), [-1, 0, 0], p.a && p.b ? R(p.a, p.b) : D(p.d))],
      dessiner: (m, p) => { const k = cadre(p);
        seg(m, pt(0), pt(40), p.a && p.b ? rect(p.a, p.b) : rond(p.d), null, m.piece(BLEU));   // manchette
        seg(m, pt(40), pt(140), rect(k.l, k.h), null, m.piece(BLEU, { clair: 0.15 }), { fond0: true });
        const n = Math.max(3, Math.round(k.h / 110));
        for (let i = 0; i < n; i++) P.pave(m, pt(150, 0, k.h * ((i + 0.5) / n - 0.5)), X, Y, Z, M(50), M(k.l * 0.94), M(k.h / n * 0.55), m.piece(BLEU, { clair: -0.15 })); } },

    { id: "caisson", famille: "Terminaux et organes", nom: "Caisson de traitement d'air ou d'extraction", statut: "fabricant", source: "encombrement indicatif ; chaque départ sort par sa propre manchette",
      formules: ["dimensionné sur les piquages qu'il porte"],
      params: [{ id: "l", nom: "Longueur", unite: "mm", min: 600, max: 6000, pas: 100, def: 1600 }, { id: "p", nom: "Largeur", unite: "mm", min: 600, max: 4000, pas: 100, def: 1000 }, { id: "h", nom: "Hauteur", unite: "mm", min: 400, max: 3000, pas: 100, def: 1300 }],
      controle: () => avis(),
      cotes: p => [["longueur", p.l], ["largeur", p.p], ["hauteur", p.h]],
      ports: () => [],
      dessiner: (m, p) => {
        if (p.profil) return prisme(m, p);
        P.pave(m, pt(0), X, Y, Z, M(p.l), M(p.p), M(p.h), m.piece("#7b868d", { clair: 0.1 }));
        P.pave(m, pt(0, 0, -p.h / 2 - 50), X, Y, Z, M(p.l * 0.96), M(p.p * 0.96), M(100), m.piece("#4d545a"));
        const n = Math.max(2, Math.min(4, Math.round(p.l / 600)));
        for (let i = 0; i < n; i++) for (const s of [-1, 1]) P.pave(m, pt(p.l * ((i + 0.5) / n - 0.5), s * p.p / 2), X, Y, Z, M(p.l / n * 0.82), M(25), M(p.h * 0.72), m.piece("#8e999f", { clair: 0.15 })); } }
  ];

  /* Caisson au profil tracé (CTA dessinée, src/cta.js) : les deux profils en pavés, les autres faces sur la
     profondeur, et un socle sous les faces les plus basses. Cotes en mm autour du centre de l'encombrement. */
  function prisme(m, p) {
    const corps = m.piece("#7b868d", { clair: 0.1 }), y = p.p / 2;
    const quad = (n, a, b, c, d) => { m.tri(a, b, c, n, n, n, corps); m.tri(a, c, d, n, n, n, corps); };
    for (const s of [-1, 1]) for (const q of p.profil.paves) quad([0, s, 0], pt(q.x0, s * y, q.z0), pt(q.x1, s * y, q.z0), pt(q.x1, s * y, q.z1), pt(q.x0, s * y, q.z1));
    for (const f of p.profil.faces) {
      const x = f.face[0] === "x", sens = f.face[1] === "+" ? 1 : -1, point = (a, yy) => (x ? pt(f.plan, yy, a) : pt(a, yy, f.plan));
      quad(x ? [sens, 0, 0] : [0, 0, sens], point(f.a0, -y), point(f.a1, -y), point(f.a1, y), point(f.a0, y));
    }
    const dessous = p.profil.faces.filter(f => f.face === "z-"), bas = Math.min(...dessous.map(f => f.plan)), socle = m.piece("#4d545a");
    for (const f of dessous) if (f.plan === bas) P.pave(m, pt((f.a0 + f.a1) / 2, 0, bas - 50), X, Y, Z, M((f.a1 - f.a0) * 0.96), M(p.p * 0.96), M(100), socle);
  }

  /* ------------------------------------------------------------------ calculs partagés */
  // Courbe du flexible vers une bouche plus basse de "chute" mètres : longueur développée et portée horizontale
  function courbeFlexible(dmm, chute) {
    const r = 1.5 * dmm / 1000;
    if (chute > 2 * r) return { L: Math.PI * r + chute - 2 * r, avance: 2 * r };
    const a = Math.acos(1 - chute / (2 * r));
    return { L: 2 * r * a, avance: 2 * r * Math.sin(a) };
  }
  // Flexible pendu au bout d'une gaine verticale : partie droite puis un quart de tour ; chute qu'il couvre avec la longueur L (m)
  function flexiblePendu(dmm, L) {
    const r = 1.5 * dmm / 1000;
    return { L, chute: L - r * (Math.PI / 2 - 1), avance: r };
  }
  function cadre(p) { const l = p.a && p.b ? p.a : p.d, h = p.a && p.b ? p.b : p.d; return { l: Math.max(400, l + 140), h: Math.max(400, h + 140) }; }
  function emboitement(d) { return d <= 315 ? 25 : d <= 800 ? 50 : 100; }   // EN 1506, tableau 2
  function congeTe(p) { return p.forme === "conique" ? Math.ceil((0.15 * p.d3 + 5) / 5) * 5 : 10; }
  function controlePiquage(p) {
    const a = avis();
    diametre(a, p.d1, "d1"); diametre(a, p.d3, "d3");
    if (p.d3 > p.d1) return a.refus(`Piquage Ø${p.d3} plus gros que le conduit Ø${p.d1} : aucune pièce de ce type.`);
    combinaison(a, T4, 4, p.d1, p.d3);
    return a;
  }
  function cotes45(p) {
    const s = Math.SQRT2, emprise = p.d3 * s, coupe = p.d1 / 2 * s;   // longueur jusqu'à la paroi, sur l'axe incliné
    return { am: Math.max(60, p.d3 / s * 0.5 + 40), av: p.d1 / 2 + emprise / 2 + 40, lb: coupe + p.d3 / 2 + 60 };
  }
  function tableau2(a) {   // EN 1505, tableau 2
    return a <= 300 ? { r: 100, f: 100 } : a <= 400 ? { r: 150, f: 125 } : a <= 600 ? { r: 150, f: 150 } : { r: 150, f: 200 };
  }
  function derivation(p) {
    const t = tableau2(p.a), k = p.forme === "arrondi" ? t.r : t.f;
    return { k, x0: -p.a / 2 - k - 25, x1: p.a / 2 + 25, l: p.A / 2 + k + 25 };
  }
  function lTransfoCirc(p) {
    const e = Math.max(1, p.d1 - p.d2);
    if (p.dy) return Math.max(e / (2 * tang(p.angle)), (Math.abs(p.dy) + (p.d1 - p.d2) / 2) / Math.tan(p.angle * Math.PI / 180));
    return p.forme === "excentrique" ? e / Math.tan(p.angle * Math.PI / 180) : e / (2 * tang(p.angle));
  }
  // axe du petit côté : le déport demandé, sinon celui de la forme excentrique
  const axeCirc = p => p.dy || (p.forme === "excentrique" ? -(p.d1 - p.d2) / 2 : 0);
  function lTransfo(da, db, angle) { return Math.max(Math.abs(da), Math.abs(db)) / (2 * tang(angle)); }
  // transformation entre rectangulaires : avec un déport, la face la plus inclinée fait au plus l'angle choisi
  function lDesaxee(p) {
    const l = lTransfo(p.a - p.c, p.b - p.d, p.angle);
    return p.dy ? Math.max(l, (Math.abs(p.dy) + Math.abs(p.a - p.c) / 2) / Math.tan(p.angle * Math.PI / 180)) : l;
  }
  function lRectCirc(p) {
    const devoie = p.dy ? (Math.abs(p.dy) + Math.abs(p.a - p.d2) / 2) / Math.tan(p.angle * Math.PI / 180) : 0;
    return Math.max(100, lTransfo(p.a - p.d2, p.b - p.d2, p.angle), devoie) + 25 + emboitement(p.d2);
  }
  function culotte(p) {
    const r1 = p.r + p.a1 / 2, r2 = p.r + p.a2 / 2;
    return { r1, r2, y1: p.a2 / 2 + r1 + 25, y2: p.a1 / 2 + r2 + 25 };
  }
  function souple(p) {
    const r = M(1.5 * p.d), a = p.angle * Math.PI / 180, droit = Math.max(0, M(p.L) - r * a);
    const chemin = [[0, 0, 0], [droit, 0, 0]], n = 12;
    if (a > 0) for (let i = 1; i <= n; i++) { const t = a * i / n; chemin.push([droit + r * Math.sin(t), 0, -r * (1 - Math.cos(t))]); }
    else chemin[1] = [M(p.L), 0, 0];
    const pts = P.nettoyer(chemin), v = a > 0 ? [Math.cos(a), 0, -Math.sin(a)] : [1, 0, 0];
    return { chemin: pts, fin: pts[pts.length - 1], v };
  }

  // Tube de p0 à p1 dont les sections restent perpendiculaires à l'axe x (transformations, excentriques)
  function cone(m, p0, p1, s0, s1, piece) {
    const c = [0, -1, 0];
    P.tube(m, [{ p: p0, t: X, c, u: Z }, { p: p1, t: X, c, u: Z }], [s0, s1], piece);
  }
  // Tubulure d'axe u sur un conduit circulaire d'axe x : elle naît sur sa paroi (selle), jamais à l'intérieur.
  // k : évasement au pied (congé ou cône), L : distance du point de croisement des axes au bout de la tubulure
  function selle(m, d1, d3, u, L, k, piece, conique) {
    const R = M(d1) / 2, rb = M(d3) / 2, e1 = unit(P.cross(Z, u)), n = 40;
    const pied = [];   // stations [avancée depuis la paroi, rayon]
    for (let i = 0; i <= 4; i++) {
      const f = i / 4;
      pied.push(conique ? [M(k) * f, rb + M(k) * (1 - f)] : [M(k) * Math.sin(f * Math.PI / 2), rb + M(k) * (1 - Math.sin(f * Math.PI / 2)) ** 1]);
    }
    const anneaux = [...pied, null].map(st => Array.from({ length: n }, (_, j) => {
      const t = j / n * 2 * Math.PI, radial = add(mul(e1, Math.cos(t)), Z, Math.sin(t)), rho = st ? st[1] : rb, off = mul(radial, rho);
      const paroi = (Math.sign(u[1]) * Math.sqrt(Math.max(0, R * R - off[2] * off[2])) - off[1]) / u[1];
      return { p: add(off, u, st ? paroi + st[0] : M(L)), n: radial };
    }));
    for (let i = 0; i + 1 < anneaux.length; i++) for (let j = 0; j < n; j++) {
      const a = anneaux[i][j], b = anneaux[i][(j + 1) % n], c = anneaux[i + 1][(j + 1) % n], d = anneaux[i + 1][j];
      m.tri(a.p, b.p, c.p, a.n, b.n, c.n, piece); m.tri(a.p, c.p, d.p, a.n, c.n, d.n, piece);
    }
  }
  // Faces planes et arêtes vives entre des sections rectangulaires successives : [{ p, c, u, l, h }]
  function loft(m, stations, piece) {
    const coins = st => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(st.p, st.c, i * M(st.l) / 2), st.u, j * M(st.h) / 2));
    for (let i = 0; i + 1 < stations.length; i++) {
      const A = coins(stations[i]), B = coins(stations[i + 1]);
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4, n = unit(P.cross(sub(B[k], A[j]), sub(B[j], A[k])));
        m.tri(A[j], A[k], B[k], n, n, n, piece); m.tri(A[j], B[k], B[j], n, n, n, piece);
      }
    }
  }
  function collet(m, face, d3, r, piece) {
    seg(m, pt(0, face), pt(0, face + r), rond(d3 + 2 * r), rond(d3), piece);
  }

  /* ------------------------------------------------------------------ porte d'entrée unique */
  const parId = new Map(PIECES.map(p => [p.id, p]));
  const defauts = id => Object.fromEntries(parId.get(id).params.map(q => [q.id, q.def]));

  /* Contrôle une pièce et rend ses cotes et ses raccordements. Rien n'est rendu d'une pièce refusée. */
  function piece(id, valeurs) {
    const def = parId.get(id);
    if (!def) return { niveau: "refusée", messages: [`Pièce inconnue : ${id}.`], cotes: [], ports: [] };
    const p = { ...defauts(id), ...valeurs };
    const a = def.controle(p);
    const ok = a.niveau !== "refusée";
    return { def, p, niveau: a.niveau, messages: a.messages, cotes: ok ? def.cotes(p) : [], ports: ok ? def.ports(p) : [] };
  }
  /* Volume d'une pièce dans un maillage de pieces3d. Refuse de construire ce que controle refuse. */
  function construire(m, id, valeurs) {
    const x = piece(id, valeurs);
    if (x.niveau === "refusée") return x;
    x.def.dessiner(m, x.p);
    if (!/^(bouche|flexible|grille|caisson)/.test(x.def.id)) for (const q of x.ports) bout(m, q.pos, q.dir, q.section.d ? rond(q.section.d) : rect(q.section.a, q.section.b));
    return x;
  }

  const API = { PIECES, piece, construire, defauts, emboitement, courbeFlexible, flexiblePendu, DIAMETRES, COTES_RECT, RECT, T4, T5, NIVEAUX };
  if (enNode) module.exports = API;
  else racine.CATALOGUE = API;
})(typeof window !== "undefined" ? window : this);

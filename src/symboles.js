/* Calculette Gaines de ventilation : les conventions de dessin du plan. Là où la vue de dessus d'une pièce de
   la 3D se lit mal (terminal, organe, emboîtement), son symbole la remplace, posé sur la pièce, à sa place et
   à ses cotes. Les conduits et les raccords gardent leurs arêtes. Sans DOM.
   Sources du dessin : blocs de bibliothèque "diffuseur rond Ø125 sur plénum", soufflage et reprise (mis à
   l'échelle du piquage) ; longueur d'emboîtement des raccords circulaires reprise du catalogue, où sa source
   est citée. */
(function (racine) {
  "use strict";
  const enNode = typeof module === "object" && module.exports;
  const C = enNode ? require("./catalogue.js") : racine.CATALOGUE;

  const ALLER = { soufflage: true, rejet: true };              // l'air s'éloigne du ventilateur
  const CONDUIT = /^(droit_circ|organe_module)$/;              // les pièces dans lesquelles un raccord s'emboîte
  const n3 = v => Math.round(v * 1000) / 1000;
  const horizontal = d => Math.abs(d[2]) < 0.3;

  /* Repère d'un symbole dans le plan : a suit la direction u, b sa gauche (mètres, repère de la 3D, y vers le haut) */
  function repere(O, u, z) {
    const L = Math.hypot(u[0], u[1]) || 1, ux = u[0] / L, uy = u[1] / L;
    const pt = (a, b) => [O[0] + ux * a - uy * b, O[1] + uy * a + ux * b, z];
    return { pt, u: [ux, uy],
      // le même point dans le repère du plan (y vers le bas), pour les surfaces pleines et les textes
      plan: (a, b) => [n3(O[0] + ux * a - uy * b), n3(-(O[1] + uy * a + ux * b))] };
  }
  const ligne = (r, ...p) => p.map(([a, b]) => r.pt(a, b));
  const cadre = (r, a0, a1, b0, b1) => ligne(r, [a0, b0], [a1, b0], [a1, b1], [a0, b1], [a0, b0]);
  const cercle = (r, a, b, R) => {
    const n = Math.max(12, Math.min(48, Math.round(2 * Math.PI * R / 0.012))), out = [];
    for (let i = 0; i <= n; i++) { const t = 2 * Math.PI * i / n; out.push(r.pt(a + R * Math.cos(t), b + R * Math.sin(t))); }
    return out;
  };
  const surface = (r, pts) => "M" + pts.map(([a, b]) => r.plan(a, b).join(" ")).join("L") + "Z";
  const boite = (r, a0, a1, b0, b1) => surface(r, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]);

  // Flèche d'air ondulée et pleine, de la queue "a0" à la pointe "a1", à la hauteur b
  function fleche(r, a0, a1, b) {
    const l = a1 - a0, s = Math.sign(l), h = Math.min(0.022, Math.abs(l) * 0.09), n = 16, dessus = [], dessous = [];
    const p = Math.min(0.09, Math.abs(l) * 0.32), corps = 1 - p * 0.7 / Math.abs(l);   // la hampe va jusqu'au fond de la pointe
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = b + h * Math.sin(t * 2 * Math.PI), e = 0.002 + 0.008 * t;
      dessus.push([a0 + l * corps * t, y + e]); dessous.unshift([a0 + l * corps * t, y - e]);
    }
    return surface(r, [...dessus, [a1 - s * p, b + h * 1.7], [a1, b], [a1 - s * p, b - h * 1.7], ...dessous]);
  }

  /* ------------------------------------------------------------------ diffuseurs (blocs en mm, piquage Ø125) */
  const CERCLES = [143, 138, 130, 92, 87.5, 58, 53.5, 25.5, 21];
  // une des quatre flèches de chaque bloc ; les autres s'en déduisent par quarts de tour
  const PALE = {
    souff: [[112, -111], [118, -126], [128, -134], [147, -135], [159, -147], [164, -159], [155, -156], [182, -182], [181, -144], [178, -153], [169, -151], [159, -130], [144, -123], [126, -123], [115, -118]],
    repr: [[182, -183], [176, -168], [166, -160], [148, -159], [135, -148], [130, -135], [139, -138], [112, -112], [113, -150], [116, -141], [125, -143], [135, -164], [150, -171], [168, -171], [179, -176]]
  };
  function diffuseur(q, rs, z) {
    const P = q.ports[0], k = (P.section.d || 125) / 125, m = v => v * k / 1000;
    const u = [-P.dir[0], -P.dir[1]], centre = [P.p[0] + u[0] * m(231), P.p[1] + u[1] * m(231), P.p[2]];
    const r = repere(centre, u, z), pale = PALE[ALLER[rs] || rs === "insufflation" ? "souff" : "repr"];
    const pleins = [0, 1, 2, 3].map(i => {
      const c = [1, 0, -1, 0][i], s = [0, 1, 0, -1][i];
      return surface(r, pale.map(([x, y]) => [m(x * c - y * s), m(x * s + y * c)]));
    });
    return {
      traits: CERCLES.map(R => cercle(r, 0, 0, m(R))),
      caches: [cadre(r, m(-168), m(140), m(-141), m(141)), ligne(r, [m(-168), m(-62)], [m(-231), m(-62)], [m(-231), m(62)], [m(-168), m(62)])],
      pleins,
      contour: boite(r, m(-168), m(140), m(-141), m(141)) + boite(r, m(-231), m(-168), m(-62), m(62)),
      bouche: { x: n3(centre[0]), y: n3(-centre[1]), ux: r.u[0], uy: -r.u[1], k }
    };
  }

  /* ------------------------------------------------------------------ prise d'air et rejet : grille et sens de l'air */
  function grille(q, rs, z) {
    const P = q.ports[0], v = q.valeurs, rect = v.a && v.b;
    const w = (rect ? (Math.abs(q.Y[2]) < 0.7 ? v.a : v.b) : v.d) / 1000;
    const W = Math.max(0.4, (rect ? v.a : v.d) / 1000 + 0.14);    // cadre du catalogue
    const u = [-P.dir[0], -P.dir[1]], r = repere(P.p, u, z), pas = W / 5;
    const traits = [ligne(r, [0, -w / 2], [0.04, -w / 2]), ligne(r, [0, w / 2], [0.04, w / 2]), ligne(r, [0, -w / 2], [0, w / 2]), cadre(r, 0.04, 0.14, -W / 2, W / 2)];
    for (let i = 0; i < 5; i++) { const b = -W / 2 + pas * i + pas * 0.2; traits.push(ligne(r, [0.14, b], [0.19, b + pas * 0.5])); }
    const sort = ALLER[rs];
    return { traits, pleins: [-0.27, 0, 0.27].map(k => fleche(r, sort ? 0.22 : 0.49, sort ? 0.49 : 0.22, k * W)),
      contour: boite(r, 0, 0.04, -w / 2, w / 2) + boite(r, 0.04, 0.19, -W / 2, W / 2),
      grille: { x: r.plan(0.09, 0)[0], y: r.plan(0.09, 0)[1], ux: r.u[0], uy: -r.u[1], l: W } };
  }

  /* ------------------------------------------------------------------ emboîtement d'un raccord dans un conduit */
  function emboitements(q, z, voisin) {
    const caches = [];
    for (const P of q.ports) {
      const autre = voisin(q, P);
      if (!autre || CONDUIT.test(autre.id) || !horizontal(P.dir) || !P.section.d) continue;
      const e = C.emboitement(P.section.d) / 1000, d = P.section.d / 1000;
      const r = repere(P.p, [-P.dir[0], -P.dir[1]], z);
      caches.push(ligne(r, [e, -d / 2], [e, d / 2]));
    }
    return caches;
  }

  /* ------------------------------------------------------------------ module de régulation : cartouche dans le conduit */
  function module_(q, z, voisin) {
    const [a, b] = q.ports, d = a.section.d / 1000;
    const u = [b.p[0] - a.p[0], b.p[1] - a.p[1]], l = Math.hypot(u[0], u[1]);
    const r = repere([(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2, a.p[2]], u, z);
    const L = Math.min(0.14, l * 0.7), h = d * 0.43, x = l / 2;
    // repère "MR" du côté du bas (ou de la droite) du plan
    let [tx, ty] = [-r.u[1], r.u[0]];
    if (ty > 0.01 || (Math.abs(ty) <= 0.01 && tx < 0)) { tx = -tx; ty = -ty; }
    let angle = Math.atan2(-r.u[1], r.u[0]) * 180 / Math.PI;
    if (angle > 90.5) angle -= 180; if (angle < -89.5) angle += 180;
    const c = r.plan(0, 0);
    return {
      traits: [ligne(r, [-x, -d / 2], [x, -d / 2]), ligne(r, [-x, d / 2], [x, d / 2]), ligne(r, [-x, -d / 2], [-x, d / 2]), ligne(r, [x, -d / 2], [x, d / 2])],
      caches: [cadre(r, -L / 2, L / 2, -h, h), ligne(r, [-L / 2, -h], [L / 2, h]), ...emboitements(q, z, voisin)],
      axe: [ligne(r, [-x, 0], [-L / 2 - 0.015, 0]), ligne(r, [L / 2 + 0.015, 0], [x, 0])],
      contour: boite(r, -x, x, -d / 2, d / 2),
      texte: { x: c[0], y: c[1], nx: tx, ny: -ty, ecart: d / 2, angle: n3(angle), texte: "MR" }
    };
  }

  /* ------------------------------------------------------------------ clapet coupe-feu sur colonne, vu de dessus */
  function clapet(q) {
    const sec = q.ports[0].section, a = (sec.d || sec.a) / 1000, b = (sec.d || sec.b) / 1000;
    const r = repere(q.O, q.Y, 1e3);                             // "a" suit la largeur, côté du mécanisme
    const forme = e => (sec.d ? cercle(r, 0, 0, a / 2 + e) : cadre(r, -a / 2 - e, a / 2 + e, -b / 2 - e, b / 2 + e));
    const bord = a / 2 + 0.065, m = Math.max(0.07, (b + 0.07) * 0.3);
    return {
      traits: [forme(0.065), forme(0.035), forme(0),
        ligne(r, [-a / 2, -0.012], [a / 2, -0.012]), ligne(r, [-a / 2, 0.012], [a / 2, 0.012]),
        cercle(r, -a / 2 + 0.035, 0, 0.008), cercle(r, a / 2 - 0.035, 0, 0.008),
        cadre(r, bord, bord + 0.02, -0.04, 0.04), cadre(r, bord + 0.02, bord + 0.1, -m, m),
        cercle(r, bord + 0.06, m * 0.45, 0.014), cadre(r, bord + 0.04, bord + 0.08, -m - 0.02, -m)],
      contour: boite(r, -bord, bord, -(sec.d ? a : b) / 2 - 0.065, (sec.d ? a : b) / 2 + 0.065) + boite(r, bord, bord + 0.1, -m, m),
      emprise: { r, a: bord, b: (sec.d ? a : b) / 2 + 0.065 }
    };
  }

  /* ------------------------------------------------------------------ piège à son : baffles et sens de l'air */
  function silencieux(q, rs, z) {
    const [p0, p1] = q.ports, sec = p0.section, rect = !sec.d;
    const w = (rect ? (Math.abs(q.Y[2]) < 0.7 ? sec.a : sec.b) : sec.d) / 1000;
    const L = (q.valeurs.long || 1000) / 1000, W = rect ? w + 0.2 : w + 2 * Math.max(0.1, w * 0.3);
    const u = [p1.p[0] - p0.p[0], p1.p[1] - p0.p[1]], x = Math.hypot(u[0], u[1]) / 2;
    const r = repere([(p0.p[0] + p1.p[0]) / 2, (p0.p[1] + p1.p[1]) / 2, p0.p[2]], u, z);
    const s = ALLER[rs] ? 1 : -1, h = W / 2;                     // sens de l'air le long de la pièce
    const [dedans, dehors] = rect ? [h * 0.22, h * 0.69] : [w / 2, h - 0.02];
    const traits = [cadre(r, -L / 2, L / 2, -h, h), ligne(r, [-L / 2, -h - 0.015], [-L / 2, h + 0.015]), ligne(r, [L / 2, -h - 0.015], [L / 2, h + 0.015])];
    for (const [a0, a1] of [[-x, -L / 2], [L / 2, x]]) traits.push(ligne(r, [a0, -w / 2], [a1, -w / 2]), ligne(r, [a0, w / 2], [a1, w / 2]));
    traits.push(ligne(r, [-x, -w / 2], [-x, w / 2]), ligne(r, [x, -w / 2], [x, w / 2]));
    let graine = 7; const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
    const points = [];
    for (const cote of [1, -1]) {
      const R = (dehors - dedans) / 2, milieu = cote * (dedans + dehors) / 2;
      const nez = -s * (L / 2 - 0.04), fin = s * (L / 2 - 0.03), centre = nez + s * R;
      const forme = [r.pt(fin, milieu - R)];
      for (let i = 0; i <= 12; i++) { const t = -Math.PI / 2 + Math.PI * i / 12; forme.push(r.pt(centre - s * R * Math.cos(t), milieu + R * Math.sin(t))); }
      forme.push(r.pt(fin, milieu + R), r.pt(fin, milieu - R));
      traits.push(forme);
      const n = Math.min(260, Math.round(Math.abs(fin - centre) * 2 * R * 2500));
      for (let i = 0; i < n; i++) {
        const a = centre + (fin - centre) * (0.02 + 0.96 * hasard()), b = milieu + R * 1.8 * (hasard() - 0.5), e = 0.004;
        points.push(surface(r, [[a - e, b], [a, b - e], [a + e, b], [a, b + e]]));
      }
    }
    const lf = Math.min(0.55, L * 0.6);
    return { traits, pleins: [fleche(r, -s * lf / 2, s * lf / 2, 0)], grain: points.join(""),
      contour: boite(r, -x, x, -w / 2, w / 2) + boite(r, -L / 2, L / 2, -h, h) };
  }

  /* La convention de la pièce q, vue dans le plan ; null : ses arêtes suffisent. "z" : dessus de la pièce,
     "voisin(q, port)" : la pièce raccordée à ce port. Rend { remplace, traits, caches, axe, pleins, grain,
     contour, texte, bouche, grille, emprise }, les traits en polylignes du repère de la 3D. */
  function de(q, z, voisin) {
    const P = q.ports || [], plat = P.length && horizontal(P[0].dir);
    let s = null;
    if (q.id === "droit_circ") return { remplace: false, caches: emboitements(q, z, voisin) };
    if (q.id === "bouche_plenum" && plat) s = diffuseur(q, q.rs, z);
    else if (q.id === "grille" && plat) s = grille(q, q.rs, z);
    else if (q.id === "organe_module" && plat && P[0].section.d) s = module_(q, z, voisin);
    else if (q.id === "organe_clapet" && P.length && Math.abs(P[0].dir[2]) > 0.9) s = clapet(q);
    else if (q.id === "organe_silencieux" && plat) s = silencieux(q, q.rs, z);
    return s ? { remplace: true, ...s } : null;
  }

  const API = { de };
  if (enNode) module.exports = API;
  else racine.SYMBOLES = API;
})(typeof window !== "undefined" ? window : this);

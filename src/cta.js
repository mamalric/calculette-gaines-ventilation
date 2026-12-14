/* Calculette Gaines de ventilation : géométrie d'une CTA dessinée. Le profil est un ensemble de cases (vue de
   face, de 250 mm de côté), extrudé sur la profondeur ; chaque piquage est posé sur une face. Coordonnées de la
   CTA en mm : x le long du profil, z vers le haut (depuis le coin bas gauche de la grille), y en profondeur
   depuis le milieu ; "tour" la fait pivoter sur le plan par quarts de tour. Sans DOM. */
(function (racine) {
  "use strict";
  const MAILLE = 250;
  const FACES = { "x+": "bout droit", "x-": "bout gauche", "z+": "dessus", "z-": "dessous", "y-": "avant", "y+": "arrière" };
  const AXE = { x: 0, y: 1, z: 2 };

  const cle = (i, k) => i + "," + k;
  const cases = c => new Set(c.profil || []);
  const rectangle = (nx, nz) => { const l = []; for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) l.push(cle(i, k)); return l; };

  /* La CTA dessinée, ou null. Un volume saisi en longueur, largeur, hauteur devient un profil rectangulaire. */
  function lire(cta) {
    if (!cta) return null;
    let profil = cta.profil, profondeur = Number(cta.profondeur) || 0;
    if (!(profil && profil.length) && cta.longueur > 0 && cta.hauteur > 0) {
      profil = rectangle(Math.max(1, Math.round(cta.longueur / MAILLE)), Math.max(1, Math.round(cta.hauteur / MAILLE)));
      profondeur = profondeur || Number(cta.largeur) || 1000;
    }
    if (!(profil && profil.length)) return null;
    return { profil, profondeur: profondeur || 1000, tour: ((Number(cta.tour) || 0) % 360 + 360) % 360, branches: cta.branches || {} };
  }

  function boite(c) {
    let i0 = Infinity, i1 = -Infinity, k0 = Infinity, k1 = -Infinity;
    for (const s of c.profil) { const [i, k] = s.split(",").map(Number); i0 = Math.min(i0, i); i1 = Math.max(i1, i); k0 = Math.min(k0, k); k1 = Math.max(k1, k); }
    return { x0: i0 * MAILLE, x1: (i1 + 1) * MAILLE, z0: k0 * MAILLE, z1: (k1 + 1) * MAILLE, P: c.profondeur };
  }
  const centre = c => { const b = boite(c); return [(b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2]; };

  /* Découpage en pavés : les colonnes de cases voisines de même étendue sont réunies */
  function paves(c) {
    const col = new Map();
    for (const s of c.profil) { const [i, k] = s.split(",").map(Number); if (!col.has(i)) col.set(i, []); col.get(i).push(k); }
    const out = [];
    for (const i of [...col.keys()].sort((a, b) => a - b)) {
      const l = col.get(i).sort((a, b) => a - b);
      for (let a = 0, b = 0; a < l.length; a = b + 1) {
        for (b = a; b + 1 < l.length && l[b + 1] === l[b] + 1; b++);
        const voisin = out.find(p => p.i1 === i - 1 && p.k0 === l[a] && p.k1 === l[b]);
        if (voisin) voisin.i1 = i; else out.push({ i0: i, i1: i, k0: l[a], k1: l[b] });
      }
    }
    return out.map(p => ({ x0: p.i0 * MAILLE, x1: (p.i1 + 1) * MAILLE, z0: p.k0 * MAILLE, z1: (p.k1 + 1) * MAILLE }));
  }

  /* Les faces du volume, hormis les deux profils : des rectangles sur la profondeur, d'un seul tenant */
  function cotes(c) {
    const S = cases(c), segs = [];
    for (const s of S) {
      const [i, k] = s.split(",").map(Number);
      if (!S.has(cle(i + 1, k))) segs.push({ face: "x+", plan: (i + 1) * MAILLE, a: k });
      if (!S.has(cle(i - 1, k))) segs.push({ face: "x-", plan: i * MAILLE, a: k });
      if (!S.has(cle(i, k + 1))) segs.push({ face: "z+", plan: (k + 1) * MAILLE, a: i });
      if (!S.has(cle(i, k - 1))) segs.push({ face: "z-", plan: k * MAILLE, a: i });
    }
    segs.sort((p, q) => p.face.localeCompare(q.face) || p.plan - q.plan || p.a - q.a);
    const out = [];
    for (const s of segs) {
      const der = out[out.length - 1];
      if (der && der.face === s.face && der.plan === s.plan && der.a1 === s.a * MAILLE) der.a1 += MAILLE;
      else out.push({ face: s.face, plan: s.plan, a0: s.a * MAILLE, a1: (s.a + 1) * MAILLE });
    }
    return out;
  }
  const remplie = (c, x, z) => cases(c).has(cle(Math.floor(x / MAILLE), Math.floor(z / MAILLE)));
  const borne = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));

  /* Point de la face "face" le plus proche de pos, gardé à "marge" des bords ; null si la face n'existe pas */
  function surFace(c, face, pos, marge = 0) {
    const P = c.profondeur, m = marge;
    if (face[0] === "y") {
      let mieux = null, d = Infinity;
      for (const p of paves(c)) {
        const q = [borne(pos[0], p.x0 + m, p.x1 - m), face === "y+" ? P / 2 : -P / 2, borne(pos[2], p.z0 + m, p.z1 - m)], e = Math.hypot(q[0] - pos[0], q[2] - pos[2]);
        if (e < d) { d = e; mieux = q; }
      }
      // à cheval sur deux pavés du même profil : la position demandée est gardée
      if (remplie(c, pos[0] - m, pos[2] - m) && remplie(c, pos[0] + m, pos[2] + m) && remplie(c, pos[0] - m, pos[2] + m) && remplie(c, pos[0] + m, pos[2] - m)) return [pos[0], mieux[1], pos[2]];
      return mieux;
    }
    let mieux = null, d = Infinity;
    for (const s of cotes(c)) {
      if (s.face !== face) continue;
      const long = face[0] === "x" ? 2 : 0;
      const q = [0, borne(pos[1], -P / 2 + m, P / 2 - m), 0];
      q[face[0] === "x" ? 0 : 2] = s.plan; q[long] = borne(pos[long], s.a0 + m, s.a1 - m);
      const e = Math.hypot(q[0] - pos[0], q[1] - pos[1], q[2] - pos[2]);
      if (e < d) { d = e; mieux = q; }
    }
    return mieux;
  }

  // Milieu de la plus grande face de ce côté, décalé de "rang" piquages quand il y en a déjà
  function milieu(c, face, rang = 0) {
    const b = boite(c), o = centre(c);
    let q;
    if (face[0] === "y") q = [o[0], 0, o[2]];
    else {
      const s = cotes(c).filter(x => x.face === face).sort((x, y) => (y.a1 - y.a0) - (x.a1 - x.a0))[0];
      q = [o[0], 0, o[2]];
      if (s) { q[face[0] === "x" ? 0 : 2] = s.plan; q[face[0] === "x" ? 2 : 0] = (s.a0 + s.a1) / 2; }
    }
    if (rang) { const pas = (rang % 2 ? 1 : -1) * Math.ceil(rang / 2) * 900; q[face[0] === "y" ? 0 : 1] += face[0] === "y" ? pas : Math.max(-b.P / 2 + 200, Math.min(b.P / 2 - 200, pas)); }
    return surFace(c, face, q) || q;
  }

  /* ------------------------------------------------------------------ passage au plan */
  function tourner(v, tour) {
    const a = tour * Math.PI / 180, ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a));
    return [ca * v[0] - sa * v[1] || 0, sa * v[0] + ca * v[1] || 0, v[2] || 0];
  }
  const normaleLocale = face => { const n = [0, 0, 0]; n[AXE[face[0]]] = face[1] === "+" ? 1 : -1; return n; };
  const normale = (c, face) => tourner(normaleLocale(face), c.tour);
  // Écart d'un point de la CTA à son centre, dans le repère du plan, en mètres
  const monde = (c, pos, g = 1) => { const o = centre(c); return tourner([(pos[0] - o[0]) * g / 1000, pos[1] * g / 1000, (pos[2] - o[2]) * g / 1000], c.tour); };
  // La face tournée vers une direction du plan
  function faceVers(c, dir) {
    const v = tourner(dir, -c.tour), abs = v.map(Math.abs), k = abs.indexOf(Math.max(...abs));
    return "xyz"[k] + (v[k] >= 0 ? "+" : "-");
  }
  /* Les piquages de chaque réseau demandé : ceux qui sont posés, les autres sur la face où part leur gaine */
  function piquages(c, departs) {
    const out = {}, pris = {};
    for (const r of Object.keys(departs)) {
      const b = c.branches[r] || {};
      if (b.face && b.pos) { out[r] = { face: b.face, pos: surFace(c, b.face, b.pos) || milieu(c, b.face), pose: true }; pris[b.face] = (pris[b.face] || 0) + 1; }
    }
    for (const [r, dir] of Object.entries(departs)) {
      if (out[r]) continue;
      const face = dir ? faceVers(c, dir) : "z+";
      out[r] = { face, pos: milieu(c, face, pris[face] || 0), pose: false };
      pris[face] = (pris[face] || 0) + 1;
    }
    return out;
  }

  const API = { MAILLE, FACES, lire, boite, centre, paves, cotes, remplie, surFace, milieu, tourner, normale, normaleLocale, monde, faceVers, piquages, rectangle };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.CTA = API;
})(typeof window !== "undefined" ? window : this);

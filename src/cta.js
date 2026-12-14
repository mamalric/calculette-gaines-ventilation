/* Calculette Gaines de ventilation : géométrie d'une CTA dessinée. Le profil (vue de face) est un contour en
   équerre tracé aux cotes, en mm, extrudé sur la profondeur ; chaque piquage est posé sur une face. Coordonnées
   de la CTA en mm : x le long du profil, z vers le haut, y en profondeur depuis le milieu ; "tour" la fait
   pivoter sur le plan par quarts de tour. Un profil enregistré en cases de 250 mm (ancien format) ou un volume
   saisi en longueur, largeur, hauteur restent lus. Sans DOM. */
(function (racine) {
  "use strict";
  const MAILLE = 250;   // côté d'une case de l'ancien format
  const LONG_MIN = 10, LONG_MAX = 30000;
  const FACES = { "x+": "bout droit", "x-": "bout gauche", "z+": "dessus", "z-": "dessous", "y-": "avant", "y+": "arrière" };
  const AXE = { x: 0, y: 1, z: 2 };
  const DIRS = { d: [1, 0], g: [-1, 0], h: [0, 1], b: [0, -1] };

  const cle = (i, k) => i + "," + k;
  const rectangle = (nx, nz) => { const l = []; for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) l.push(cle(i, k)); return l; };
  const meme = (a, b) => a[0] === b[0] && a[1] === b[1];
  const uniques = l => [...new Set(l)].sort((a, b) => a - b);

  /* ------------------------------------------------------------------ le contour */
  // Sommets d'un contour fermé, sans point répété ni sommet au milieu d'un côté
  function simplifier(pts) {
    let l = pts.filter((p, i) => !meme(p, pts[(i + 1) % pts.length]));
    for (let i = 0; i < l.length && l.length > 2; i++) {
      const a = l[(i + l.length - 1) % l.length], b = l[i], c = l[(i + 1) % l.length];
      if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) { l.splice(i, 1); i = -1; }
    }
    return l;
  }
  // Partie commune de deux traits d'équerre (chacun est son propre rectangle englobant), ou null
  function commun(a, b, c, d) {
    const x0 = Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0])), x1 = Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0]));
    const z0 = Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1])), z1 = Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1]));
    return x0 <= x1 && z0 <= z1 ? [x0, z0, x1, z1] : null;
  }
  const estPoint = (c, p) => c[0] === p[0] && c[2] === p[0] && c[1] === p[1] && c[3] === p[1];

  /* Un trait de plus au bout d'une ligne ouverte. points : sommets déjà posés, le premier est le départ ;
     dir : "d", "g", "h" ou "b" ; longueur en mm. Rend { points, ferme } (fermé : le départ n'est pas répété)
     ou { erreur }. */
  function trait(points, dir, longueur) {
    const v = DIRS[dir], L = Math.round(Number(longueur));
    if (!points.length || !v) return { erreur: "Poser d'abord le point de départ." };
    if (!(L >= LONG_MIN && L <= LONG_MAX)) return { erreur: `Longueur entre ${LONG_MIN} et ${LONG_MAX} mm.` };
    const S = points[0], P = points[points.length - 1], Q = [P[0] + v[0] * L, P[1] + v[1] * L], ferme = points.length > 2 && meme(Q, S);
    for (let i = 0; i + 1 < points.length; i++) {
      const c = commun(P, Q, points[i], points[i + 1]);
      if (!c) continue;
      if (i === points.length - 2) { if (estPoint(c, P)) continue; return { erreur: "Ce trait revient sur le précédent." }; }
      if (i === 0 && ferme && estPoint(c, S)) continue;
      return { erreur: "Ce trait croise ou touche le contour." };
    }
    return { points: ferme ? points.slice() : points.concat([Q]), ferme };
  }

  // Ferme la ligne en un trait, ou en deux traits d'équerre, sans la croiser
  function fermeture(points) {
    if (points.length < 3) return { erreur: "Tracer au moins deux traits avant de fermer." };
    const S = points[0], P = points[points.length - 1];
    const vers = (a, b) => (a[0] !== b[0] ? [b[0] > a[0] ? "d" : "g", Math.abs(b[0] - a[0])] : [b[1] > a[1] ? "h" : "b", Math.abs(b[1] - a[1])]);
    const chemins = P[0] === S[0] || P[1] === S[1] ? [[S]] : [[[S[0], P[1]], S], [[P[0], S[1]], S]];
    for (const chemin of chemins) {
      let r = { points, ferme: false };
      for (const cible of chemin) {
        const [dir, L] = vers(r.points[r.points.length - 1], cible);
        r = trait(r.points, dir, L);
        if (r.erreur) break;
      }
      if (!r.erreur && r.ferme) return r;
    }
    return { erreur: "Le contour ne peut pas se fermer sans se croiser : annuler un trait." };
  }

  /* Ce qui empêche une liste de sommets d'être un contour, ou null */
  function controler(contour) {
    if (!Array.isArray(contour) || contour.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(v => Number.isFinite(Number(v))))) return "contour : liste de sommets [x, z] en mm attendue.";
    const l = simplifier(contour.map(p => [Math.round(Number(p[0])), Math.round(Number(p[1]))]));
    if (l.length < 4) return "contour : quatre côtés au moins.";
    const n = l.length;
    for (let i = 0; i < n; i++) if (l[i][0] !== l[(i + 1) % n][0] && l[i][1] !== l[(i + 1) % n][1]) return "contour : chaque côté doit être horizontal ou vertical.";
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const c = commun(l[i], l[(i + 1) % n], l[j], l[(j + 1) % n]);
      if (!c) continue;
      if (j === i + 1 && estPoint(c, l[j])) continue;
      if (i === 0 && j === n - 1 && estPoint(c, l[0])) continue;
      return "contour : il se croise ou se touche.";
    }
    return null;
  }

  // Aire signée : positive quand les sommets tournent dans le sens inverse des aiguilles (vu de face)
  const aire = pts => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  // Normale sortante du côté i d'un contour, dans le plan du profil
  function dehors(pts, i, sens = aire(pts) >= 0 ? 1 : -1) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
    return [sens * dz / L || 0, -sens * dx / L || 0];
  }
  // Le même contour, son coin bas gauche à l'origine
  function normaliser(pts) {
    const x0 = Math.min(...pts.map(p => p[0])), z0 = Math.min(...pts.map(p => p[1]));
    return pts.map(p => [p[0] - x0, p[1] - z0]);
  }

  /* ------------------------------------------------------------------ découpage en pavés */
  // Pavés d'une surface donnée par les abscisses de ses côtés et un test "ce point est dedans"
  function decouper(xs, zs, dedans) {
    const out = [];
    for (let i = 0; i + 1 < xs.length; i++) {
      for (let a = 0, b = 0; a + 1 < zs.length; a = b + 1) {
        b = a;
        if (!dedans((xs[i] + xs[i + 1]) / 2, (zs[a] + zs[a + 1]) / 2)) continue;
        while (b + 2 < zs.length && dedans((xs[i] + xs[i + 1]) / 2, (zs[b + 1] + zs[b + 2]) / 2)) b++;
        const voisin = out.find(p => p.x1 === xs[i] && p.z0 === zs[a] && p.z1 === zs[b + 1]);
        if (voisin) voisin.x1 = xs[i + 1]; else out.push({ x0: xs[i], x1: xs[i + 1], z0: zs[a], z1: zs[b + 1] });
      }
    }
    return out;
  }
  function pavesContour(pts) {
    const dedans = (x, z) => {
      let n = 0;
      pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if (a[0] === b[0] && a[0] > x && z > Math.min(a[1], b[1]) && z < Math.max(a[1], b[1])) n++; });
      return n % 2 === 1;
    };
    return decouper(uniques(pts.map(p => p[0])), uniques(pts.map(p => p[1])), dedans);
  }
  function pavesCases(profil) {
    const S = new Set(profil), ik = profil.map(s => s.split(",").map(Number));
    return decouper(uniques(ik.flatMap(([i]) => [i * MAILLE, (i + 1) * MAILLE])), uniques(ik.flatMap(([, k]) => [k * MAILLE, (k + 1) * MAILLE])),
      (x, z) => S.has(cle(Math.floor(x / MAILLE), Math.floor(z / MAILLE))));
  }

  /* La CTA dessinée, ou null. contour vaut null quand un ancien profil en cases est fait de plusieurs
     morceaux ou percé : ses pavés le décrivent quand même. */
  function lire(cta) {
    if (!cta) return null;
    let paves = null, contour = null, profondeur = Number(cta.profondeur) || 0;
    if (cta.contour && !controler(cta.contour)) {
      contour = simplifier(cta.contour.map(p => [Math.round(Number(p[0])), Math.round(Number(p[1]))]));
      paves = pavesContour(contour);
    } else if (cta.profil && cta.profil.length) paves = pavesCases(cta.profil);
    else if (cta.longueur > 0 && cta.hauteur > 0) {
      const L = Math.round(cta.longueur), H = Math.round(cta.hauteur);
      contour = [[0, 0], [L, 0], [L, H], [0, H]];
      paves = pavesContour(contour);
      profondeur = profondeur || Number(cta.largeur) || 0;
    }
    if (!paves || !paves.length) return null;
    const c = { paves, contour, profondeur: profondeur || 1000, tour: ((Number(cta.tour) || 0) % 360 + 360) % 360, branches: cta.branches || {} };
    if (!contour) c.contour = boucle(c);
    return c;
  }

  function boite(c) {
    return { x0: Math.min(...c.paves.map(p => p.x0)), x1: Math.max(...c.paves.map(p => p.x1)), z0: Math.min(...c.paves.map(p => p.z0)), z1: Math.max(...c.paves.map(p => p.z1)), P: c.profondeur };
  }
  const centre = c => { const b = boite(c); return [(b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2]; };
  const paves = c => c.paves;

  const remplie = (c, x, z) => c.paves.some(p => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1);
  // Le rectangle est entièrement dans le profil
  const couvert = (c, x0, z0, x1, z1) => Math.abs(c.paves.reduce((s, p) => s + Math.max(0, Math.min(x1, p.x1) - Math.max(x0, p.x0)) * Math.max(0, Math.min(z1, p.z1) - Math.max(z0, p.z0)), 0) - (x1 - x0) * (z1 - z0)) < 0.5;

  /* Les faces du volume, hormis les deux profils : des rectangles sur la profondeur, d'un seul tenant */
  function cotes(c) {
    if (c._cotes) return c._cotes;
    const xs = uniques(c.paves.flatMap(p => [p.x0, p.x1])), zs = uniques(c.paves.flatMap(p => [p.z0, p.z1]));
    const plein = (i, k) => i >= 0 && k >= 0 && i + 1 < xs.length && k + 1 < zs.length && remplie(c, (xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2);
    const segs = [];
    for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) {
      if (!plein(i, k)) continue;
      if (!plein(i + 1, k)) segs.push({ face: "x+", plan: xs[i + 1], a0: zs[k], a1: zs[k + 1] });
      if (!plein(i - 1, k)) segs.push({ face: "x-", plan: xs[i], a0: zs[k], a1: zs[k + 1] });
      if (!plein(i, k + 1)) segs.push({ face: "z+", plan: zs[k + 1], a0: xs[i], a1: xs[i + 1] });
      if (!plein(i, k - 1)) segs.push({ face: "z-", plan: zs[k], a0: xs[i], a1: xs[i + 1] });
    }
    segs.sort((p, q) => p.face.localeCompare(q.face) || p.plan - q.plan || p.a0 - q.a0);
    const out = [];
    for (const s of segs) {
      const der = out[out.length - 1];
      if (der && der.face === s.face && der.plan === s.plan && der.a1 === s.a0) der.a1 = s.a1; else out.push(s);
    }
    Object.defineProperty(c, "_cotes", { value: out });
    return out;
  }
  // Le contour relu sur les faces, quand le profil est d'un seul tenant et sans trou
  function boucle(c) {
    const bouts = cotes(c).map(s => (s.face[0] === "x" ? [[s.plan, s.a0], [s.plan, s.a1]] : [[s.a0, s.plan], [s.a1, s.plan]]));
    const chez = new Map();
    bouts.forEach((b, i) => b.forEach(p => { const k = p.join(); if (!chez.has(k)) chez.set(k, []); chez.get(k).push(i); }));
    if ([...chez.values()].some(l => l.length !== 2)) return null;
    const pts = [], vus = new Set();
    for (let i = 0, p = bouts[0][0]; !vus.has(i);) {
      vus.add(i); pts.push(p);
      p = meme(bouts[i][0], p) ? bouts[i][1] : bouts[i][0];
      i = chez.get(p.join()).find(j => j !== i);
    }
    if (vus.size !== bouts.length) return null;
    let l = simplifier(pts);
    if (aire(l) < 0) l.reverse();
    // part du coin le plus bas, puis le plus à gauche
    const i = l.reduce((m, p, k) => (p[1] < l[m][1] || (p[1] === l[m][1] && p[0] < l[m][0]) ? k : m), 0);
    return l.slice(i).concat(l.slice(0, i));
  }

  const borne = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));

  /* Point de la face "face" le plus proche de pos, gardé à "marge" des bords ; null si la face n'existe pas */
  function surFace(c, face, pos, marge = 0) {
    const P = c.profondeur, m = marge;
    if (face[0] === "y") {
      let mieux = null, d = Infinity;
      for (const p of c.paves) {
        const q = [borne(pos[0], p.x0 + m, p.x1 - m), face === "y+" ? P / 2 : -P / 2, borne(pos[2], p.z0 + m, p.z1 - m)], e = Math.hypot(q[0] - pos[0], q[2] - pos[2]);
        if (e < d) { d = e; mieux = q; }
      }
      // à cheval sur deux pavés du même profil : la position demandée est gardée
      if (remplie(c, pos[0], pos[2]) && couvert(c, pos[0] - m, pos[2] - m, pos[0] + m, pos[2] + m)) return [pos[0], mieux[1], pos[2]];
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

  /* Les cotes à écrire sur le volume : les côtés du profil, sur ses deux faces, et la profondeur.
     Chacune a ses extrémités a et b, le point de son texte, et la normale de la face qui la porte (null :
     toujours montrée), en coordonnées de la CTA. */
  function aretesCotees(c) {
    const P = c.profondeur / 2, out = [], b = boite(c);
    const cotesProfil = c.contour
      ? c.contour.map((a, i) => ({ a, b: c.contour[(i + 1) % c.contour.length], n: dehors(c.contour, i) }))
      : cotes(c).map(s => (s.face[0] === "x" ? { a: [s.plan, s.a0], b: [s.plan, s.a1], n: [s.face === "x+" ? 1 : -1, 0] } : { a: [s.a0, s.plan], b: [s.a1, s.plan], n: [0, s.face === "z+" ? 1 : -1] }));
    for (const y of [-P, P]) for (const s of cotesProfil) {
      const long = Math.abs(s.b[0] - s.a[0]) + Math.abs(s.b[1] - s.a[1]), ecart = 110;
      out.push({ a: [s.a[0], y, s.a[1]], b: [s.b[0], y, s.b[1]], p: [(s.a[0] + s.b[0]) / 2 + s.n[0] * ecart, y, (s.a[1] + s.b[1]) / 2 + s.n[1] * ecart], n: [0, y < 0 ? -1 : 1, 0], long, texte: String(long) });
    }
    // la profondeur, sur une arête du bas, à droite
    const coin = c.paves.filter(p => p.x1 === b.x1).sort((p, q) => p.z0 - q.z0)[0];
    out.push({ a: [b.x1, -P, coin.z0], b: [b.x1, P, coin.z0], p: [b.x1 + 130, 0, coin.z0 - 90], n: null, long: c.profondeur, texte: "P " + c.profondeur });
    return out;
  }
  /* Une ligne de cote en SVG, en coordonnées d'écran : a et b les extrémités du côté, n la normale unitaire
     vers l'extérieur, ecart la distance de la ligne, t la hauteur du texte. Couleur : currentColor. */
  function svgCote(a, b, n, texte, ecart, t) {
    const f = v => Math.round(v * 100) / 100, vers = (p, d) => [p[0] + n[0] * d, p[1] + n[1] * d];
    const A = vers(a, ecart), B = vers(b, ecart), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], k = t * 0.25;
    const trait = (p, q) => `M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}`;
    const bout = p => trait([p[0] - (u[0] + n[0]) * k, p[1] - (u[1] + n[1]) * k], [p[0] + (u[0] + n[0]) * k, p[1] + (u[1] + n[1]) * k]);
    const m = vers([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ecart + t * 0.75), debout = Math.abs(u[0]) < Math.abs(u[1]);
    return `<path d="${trait(vers(a, ecart * 0.2), vers(a, ecart + k))}${trait(vers(b, ecart * 0.2), vers(b, ecart + k))}${trait(A, B)}${bout(A)}${bout(B)}" fill="none" stroke="currentColor" stroke-width="${f(t * 0.07)}"/>` +
      `<text x="${f(m[0])}" y="${f(m[1])}" font-size="${f(t)}" text-anchor="middle" dominant-baseline="middle" fill="currentColor"${debout ? ` transform="rotate(-90 ${f(m[0])} ${f(m[1])})"` : ""}>${texte}</text>`;
  }
  // "2400 x 1800 mm, profondeur 1000 mm"
  const dimensions = c => { const b = boite(c); return `${b.x1 - b.x0} x ${b.z1 - b.z0} mm, profondeur ${c.profondeur} mm`; };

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

  const API = { MAILLE, LONG_MIN, LONG_MAX, FACES, DIRS, lire, boite, centre, paves, cotes, remplie, surFace, milieu, tourner, normale, normaleLocale, monde, faceVers, piquages, rectangle,
    simplifier, trait, fermeture, controler, aire, dehors, normaliser, aretesCotees, dimensions, svgCote };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.CTA = API;
})(typeof window !== "undefined" ? window : this);

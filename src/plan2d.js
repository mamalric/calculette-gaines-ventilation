/* Calculette Gaines de ventilation : la vue en plan des pièces posées. Les mêmes pièces que la 3D, vues de
   dessus et dessinées au trait : arêtes et contours, lignes cachées retirées, axe en trait mixte des conduits
   circulaires. Les terminaux, les organes et les emboîtements suivent les conventions de src/symboles.js,
   posées sur la pièce : le plan ne peut pas diverger de la 3D. Coordonnées rendues en mètres, dans le repère
   du plan (x vers la droite, y vers le bas). */
(function (racine) {
  "use strict";
  const enNode = typeof module === "object" && module.exports;
  const V = enNode ? require("./vue3d.js") : racine.VUE3D;
  const R3D = enNode ? require("./rendu3d.js") : racine.RENDU3D;
  const SY = enNode ? require("./symboles.js") : racine.SYMBOLES;

  const PIXELS = 3e6, MAXI = 90;   // finesse du relevé des lignes cachées : points au mètre
  const EPS = 0.015;               // m : en deçà, deux surfaces sont à la même hauteur
  const PLI = 0.8;                 // cosinus : au-delà de 37°, une arête vive
  const ROND = /^(droit_circ|coude_circ|transfo_circ|flexible|te_circ|te_45|culotte_circ)/;
  const CONVEXE = /^(droit|transfo|bouchon|organe|caisson|bouche|grille)/;
  const f = v => Math.round(v * 1000) / 1000;

  // Arêtes à dessiner d'une pièce : bords, plis de plus de 37° et silhouettes (les deux faces du même côté)
  function aretes(v, tris) {
    const carte = new Map(), cle = i => Math.round(v[i] * 1e4) + "," + Math.round(v[i + 1] * 1e4) + "," + Math.round(v[i + 2] * 1e4);
    for (const t of tris) {
      const o = 9 * t;
      const ux = v[o + 3] - v[o], uy = v[o + 4] - v[o + 1], uz = v[o + 5] - v[o + 2];
      const wx = v[o + 6] - v[o], wy = v[o + 7] - v[o + 1], wz = v[o + 8] - v[o + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, L = Math.hypot(nx, ny, nz);
      if (L < 1e-10) continue;
      const n = [nx / L, ny / L, nz / L], k = [cle(o), cle(o + 3), cle(o + 6)];
      for (let j = 0; j < 3; j++) {
        const a = j, b = (j + 1) % 3, c = (j + 2) % 3;
        if (k[a] === k[b]) continue;
        const sens = k[a] < k[b], id = sens ? k[a] + "|" + k[b] : k[b] + "|" + k[a];
        let e = carte.get(id);
        if (!e) carte.set(id, e = { a: o + 3 * (sens ? a : b), b: o + 3 * (sens ? b : a), faces: [] });
        // de quel côté de l'arête, vu de dessus, se trouve la face
        const dx = v[e.b] - v[e.a], dy = v[e.b + 1] - v[e.a + 1], l = Math.hypot(dx, dy);
        const d = l > 1e-6 ? (dx * (v[o + 3 * c + 1] - v[e.a + 1]) - dy * (v[o + 3 * c] - v[e.a])) / l : 0;
        e.faces.push({ n, cote: Math.abs(d) < 2e-4 ? 0 : Math.sign(d) });
      }
    }
    const out = [];
    for (const e of carte.values()) {
      if (Math.hypot(v[e.b] - v[e.a], v[e.b + 1] - v[e.a + 1]) < 1e-3) continue;   // arête verticale : un point
      const F = e.faces;
      let dessinee = F.length === 1;
      for (let i = 0; i < F.length && !dessinee; i++) for (let j = i + 1; j < F.length && !dessinee; j++) {
        const p = F[i], q = F[j];
        if (!p.cote && !q.cote) continue;   // entre deux faces vues sur la tranche
        const pli = Math.abs(p.n[0] * q.n[0] + p.n[1] * q.n[1] + p.n[2] * q.n[2]) < PLI;
        dessinee = !p.cote || !q.cote || p.cote === q.cote || pli;
      }
      if (dessinee) out.push([[v[e.a], v[e.a + 1], v[e.a + 2]], [v[e.b], v[e.b + 1], v[e.b + 2]]]);
    }
    return out;
  }

  // Axe d'un conduit circulaire, d'après ses extrémités : droit, en courbe aux coudes, en antenne aux tés
  function axe(q) {
    const P = q.ports;
    if (!ROND.test(q.id) || !P || P.length < 2) return [];
    const [a, b] = [P[0].p, P[1].p];
    if (P.length > 2) {
      const c = P[2].p, dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / l2));
      return [[a, b], [[a[0] + dx * t, a[1] + dy * t, c[2]], c]];
    }
    const d = P[0].dir, e = P[1].dir;
    if (!d || !e) return [[a, b]];
    const det = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(det) < 0.2) return [[a, b]];
    const s = ((b[0] - a[0]) * e[1] - (b[1] - a[1]) * e[0]) / det, m = [a[0] + d[0] * s, a[1] + d[1] * s, (a[2] + b[2]) / 2];
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, u = 1 - t;
      pts.push([0, 1, 2].map(k => u * u * a[k] + 2 * u * t * m[k] + t * t * b[k]));
    }
    return pts.slice(1).map((p, i) => [pts[i], p]);
  }

  // Contour d'une pièce vue de dessus, pour masquer le fond et porter la sélection : une seule boucle quand
  // la pièce est convexe, sinon ses triangles, sans les doublons du dessus et du dessous
  function emprise(id, v, normales, tris) {
    const c = x => Math.round(x * 100) / 100, pts = [];
    // les faces tournées vers le haut suffisent à couvrir ce qu'on voit d'une pièce fermée
    const dessus = tris.filter(t => normales[9 * t + 2] + normales[9 * t + 5] + normales[9 * t + 8] > 0.02);
    for (const t of dessus.length ? dessus : tris) for (let j = 0; j < 3; j++) pts.push([c(v[9 * t + 3 * j]), c(-v[9 * t + 3 * j + 1])]);
    if (CONVEXE.test(id)) {
      pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const tourne = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const moitie = liste => { const h = []; for (const p of liste) { while (h.length > 1 && tourne(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
      const h = [...moitie(pts), ...moitie(pts.slice().reverse())];
      return h.length < 3 ? "" : "M" + h.map(p => p[0] + " " + p[1]).join("L") + "Z";
    }
    const vus = new Set(), d = [];
    for (let i = 0; i < pts.length; i += 3) {
      const [a, b, e] = [pts[i], pts[i + 1], pts[i + 2]], s = (b[0] - a[0]) * (e[1] - a[1]) - (e[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(s) < 1e-4) continue;
      const k = [a, b, e].map(p => p[0] + " " + p[1]).sort().join();
      if (vus.has(k)) continue;
      vus.add(k);
      // tous dans le même sens : le remplissage les réunit sans trou
      const [x, y] = s > 0 ? [b, e] : [e, b];
      d.push(`M${a[0]} ${a[1]}L${x[0]} ${x[1]} ${y[0]} ${y[1]}Z`);
    }
    return d.join("");
  }

  // Un flexible garde son contour ondulé, sans les plis en travers : de loin, ils le noirciraient
  function sansPlis(q, aretes_) {
    const A = axe(q);
    if (!A.length) return aretes_;
    return aretes_.filter(([a, b]) => {
      const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      let pres = null;
      for (const [c, d] of A) { const e = Math.hypot(x - (c[0] + d[0]) / 2, y - (c[1] + d[1]) / 2); if (!pres || e < pres.e) pres = { e, c, d }; }
      const ux = pres.d[0] - pres.c[0], uy = pres.d[1] - pres.c[1], vx = b[0] - a[0], vy = b[1] - a[1];
      return Math.abs(ux * vx + uy * vy) > 0.35 * Math.hypot(ux, uy) * Math.hypot(vx, vy);
    });
  }

  /* Le niveau "etage" vu de dessus. Rend { pieces, couverts, propres, sources, bouches, grilles, textes, droites, toucher, sur } ; null s'il n'y
     a rien. couverts : les tronçons dessinés ; propres : ceux qui ont leurs pièces à eux (les autres, de même
     section à la suite, sont réunis à la pièce d'un voisin, citée dans sa liste "lies"). */
  function plan(reseau, resultat, etage) {
    const sc = V.scene(reseau, resultat, { etage, ecart: 1, grossir: 1, reseaux: null, sections: false });
    if (!sc) return null;
    const { m, posees } = sc, v = m.v;
    const tris = posees.map(() => []), de = new Int32Array(m.p.length);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let t = 0; t < m.p.length; t++) {
      const i = m.pieces[m.p[t]].ref;
      tris[i].push(t); de[t] = i;
      for (let j = 0; j < 3; j++) {
        const x = v[9 * t + 3 * j], y = -v[9 * t + 3 * j + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    x0 -= 0.2; y0 -= 0.2; x1 += 0.2; y1 += 0.2;
    // relevé des hauteurs vues de dessus
    const E = Math.min(MAXI, Math.sqrt(PIXELS / ((x1 - x0) * (y1 - y0))));
    const r = R3D.rasteriser({ v, n: m.n, p: de, pieces: posees }, posees, { cam: V.camera(0, 90), ech: E, ox: -x0 * E, oy: -y0 * E, largeur: (x1 - x0) * E, hauteur: (y1 - y0) * E, k: 1 });
    const { W, H, zb, pb } = r;
    const case_ = (x, y) => [Math.floor((x - x0) * E), Math.floor((-y - y0) * E)];
    // une arête se voit si, à son point, la surface relevée tout autour ou d'un côté n'est pas au-dessus d'elle
    const libre = (x, y, z) => {
      const [i, j] = case_(x, y);
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const c = i + a, d = j + b;
        if (c < 0 || d < 0 || c >= W || d >= H || zb[d * W + c] >= -z - EPS) return true;
      }
      return false;
    };
    // un axe se voit sur sa propre pièce (dont la surface le domine) et là où rien n'est au-dessus
    const axeLibre = (ref, x, y, z) => {
      const [i, j] = case_(x, y);
      if (i < 0 || j < 0 || i >= W || j >= H) return true;
      const k = pb[j * W + i];
      return !k || k - 1 === ref || zb[j * W + i] >= -z - EPS;
    };
    // portions visibles d'un segment, ajoutées au chemin
    const tracer = (chemin, a, b, voit) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy);
      const n = Math.max(1, Math.ceil(L * E)), pt = t => `${f(a[0] + dx * t)} ${f(-(a[1] + dy * t))}`;
      let debut = null;
      for (let i = 0; i <= n; i++) {
        const t = i / n, ok = voit(a[0] + dx * t, a[1] + dy * t, a[2] + dz * t);
        if (ok && debut == null) debut = t;
        if (debut != null && (!ok || i === n)) {
          const fin = ok ? t : (i - 1) / n;
          if ((fin - debut) * L > 0.004) chemin.push(`M${pt(debut)}L${pt(fin)}`);
          debut = null;
        }
      }
    };

    // la pièce raccordée à un port : celle qui a un port au même point
    const ou = p => p.map(c => Math.round(c * 100)).join(), joints = new Map();
    posees.forEach(q => { for (const p of q.ports || []) { const k = ou(p.p); if (!joints.has(k)) joints.set(k, []); joints.get(k).push(q); } });
    const voisin = (q, port) => (joints.get(ou(port.p)) || []).find(x => x !== q) || null;
    const symboles = posees.map((q, i) => {
      let z = -Infinity;
      for (const t of tris[i]) for (let j = 0; j < 3; j++) z = Math.max(z, v[9 * t + 3 * j + 2]);
      return SY.de(q, z, voisin);
    });
    // sous un clapet vu de dessus, les cadres des conduits de la même colonne ne s'ajoutent pas aux siens
    const couvre = new Map();
    posees.forEach((q, i) => {
      const e = symboles[i] && symboles[i].emprise;
      if (!e) return;
      const o = e.r.pt(0, 0), [ux, uy] = e.r.u;
      const dedans = p => Math.abs((p[0] - o[0]) * ux + (p[1] - o[1]) * uy) <= e.a + 0.01 && Math.abs((p[1] - o[1]) * ux - (p[0] - o[0]) * uy) <= e.b + 0.01;
      for (const port of q.ports) { const x = voisin(q, port); if (x) couvre.set(x, dedans); }
    });

    // arêtes de toutes les pièces ; deux arêtes superposées vues de dessus n'en font qu'une, la plus haute
    const vues = new Map(), arrondi = p => Math.round(p[0] * 500) + "," + Math.round(p[1] * 500);
    posees.forEach((q, i) => {
      if (symboles[i] && symboles[i].remplace) return;
      // la collerette d'un conduit rond n'est pas une arête du plan
      const vives = aretes(v, tris[i].filter(t => m.pieces[m.p[t]].joint !== "rond")), cache = couvre.get(q);
      for (const [a, b] of q.id === "flexible" ? sansPlis(q, vives) : vives) {
        if (cache && cache(a) && cache(b)) continue;
        const ka = arrondi(a), kb = arrondi(b), k = ka < kb ? ka + "|" + kb : kb + "|" + ka, deja = vues.get(k);
        if (!deja || a[2] + b[2] > deja.z) vues.set(k, { i, a, b, z: a[2] + b[2] });
      }
    });
    const pieces = posees.map(q => ({ id: q.id, t: q.t, rs: q.rs, genre: q.genre || null, noeuds: q.noeuds || [], lies: q.lies || [], plein: "", traits: [], axe: [], caches: [], pleins: "", grain: "" }));
    for (const e of vues.values()) tracer(pieces[e.i].traits, e.a, e.b, libre);
    const textes = [];
    posees.forEach((q, i) => {
      const s = symboles[i], piece = pieces[i];
      for (const [a, b] of axe(q)) tracer(piece.axe, a, b, (x, y, z) => axeLibre(i, x, y, z));
      if (s) {
        // les traits d'un symbole se cachent comme des arêtes : un conduit qui passe au-dessus les coupe
        for (const [liste, chemin] of [[s.traits, piece.traits], [s.caches, piece.caches], [s.axe, piece.axe]])
          for (const l of liste || []) for (let j = 1; j < l.length; j++) tracer(chemin, l[j - 1], l[j], libre);
        piece.pleins = (s.pleins || []).join("");
        piece.grain = s.grain || "";
        if (s.texte) textes.push({ ...s.texte, rs: q.rs, t: q.t });
      }
      piece.plein = s && s.contour ? s.contour : emprise(q.id, v, m.n, tris[i]);
      for (const k of ["traits", "axe", "caches"]) piece[k] = piece[k].join("");
    });

    // emprise des ventilateurs, pour les saisir sur tout leur volume
    const sources = {};
    posees.forEach((q, i) => {
      if (q.genre !== "caisson") return;
      for (const id of q.noeuds || []) {
        const s = sources[id] || (sources[id] = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
        for (const t of tris[i]) for (let j = 0; j < 3; j++) {
          const x = v[9 * t + 3 * j], y = -v[9 * t + 3 * j + 1];
          s.x0 = Math.min(s.x0, x); s.x1 = Math.max(s.x1, x); s.y0 = Math.min(s.y0, y); s.y1 = Math.max(s.y1, y);
        }
      }
    });

    // les bouches et les grilles dessinées : où poser leur débit ou leur nom
    const bouches = {}, grilles = {}, groupes = new Set(reseau.noeuds.filter(n => n.type === "groupe").map(n => n.id));
    // une antenne très courte est réunie au tronçon d'avant : la bouche se retrouve alors par ses tronçons
    const bouts = new Map();
    for (const t of reseau.troncons) for (const id of [t.de, t.vers]) if (groupes.has(id)) bouts.set(t.id, id);
    posees.forEach((q, i) => {
      const s = symboles[i];
      if (!s || (!s.bouche && !s.grille)) return;
      const direct = (q.noeuds || []).filter(id => groupes.has(id));
      const ids = direct.length ? direct : [q.t, ...(q.lies || [])].map(t => bouts.get(t)).filter(Boolean);
      for (const id of ids) { if (s.bouche) bouches[id] = s.bouche; if (s.grille) grilles[id] = s.grille; }
    });

    // les parties droites dessinées de chaque tronçon, mises bout à bout : pour y écrire sa section
    const droites = {};
    for (const q of posees) {
      if (!q.t || !/^droit/.test(q.id) || Math.abs(q.ports[0].dir[2]) > 0.3) continue;
      const [a, b] = [q.ports[0].p, q.ports[1].p].map(p => ({ x: p[0], y: -p[1] }));
      const l = droites[q.t] || (droites[q.t] = []);
      const prend = s => {                                         // bout à bout et dans le même axe
        for (const [p, autre] of [[a, b], [b, a]]) for (const k of [0, 1]) {
          if (Math.hypot(s[k].x - p.x, s[k].y - p.y) > 0.01) continue;
          const ux = s[1].x - s[0].x, uy = s[1].y - s[0].y;
          if (Math.abs(ux * (b.y - a.y) - uy * (b.x - a.x)) > 0.01 * Math.hypot(ux, uy)) continue;
          s[k] = autre; return true;
        }
        return false;
      };
      if (!l.some(prend)) l.push([a, b]);
    }

    // la pièce vue sous le point (x, y), à "tol" mètres près
    const sous = (x, y, tol) => {
      const i = Math.floor((x - x0) * E), j = Math.floor((y - y0) * E), n = Math.max(1, Math.round(tol * E));
      for (let d = 0; d <= n; d++) for (let b = -d; b <= d; b++) for (let a = -d; a <= d; a++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== d) continue;
        const c = i + a, l = j + b;
        if (c < 0 || l < 0 || c >= W || l >= H) continue;
        const k = pb[l * W + c];
        if (k && posees[k - 1].t) return posees[k - 1];
      }
      return null;
    };
    // son tronçon
    const toucher = (x, y, tol) => { const q = sous(x, y, tol); return q ? q.t : null; };
    // le point de son axe au plus près : où marquer l'accroche
    const sur = (x, y, tol) => {
      const q = sous(x, y, tol);
      if (!q) return null;
      let pres = null;
      for (let i = 1; i < q.ports.length; i++) {
        const a = q.ports[0].p, b = q.ports[i].p, dx = b[0] - a[0], dy = -(b[1] - a[1]), l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y + a[1]) * dy) / l2)), px = a[0] + dx * t, py = -a[1] + dy * t;
        const d = Math.hypot(x - px, y - py);
        if (!pres || d < pres.d) pres = { d, x: px, y: py };
      }
      return { t: q.t, p: pres ? { x: pres.x, y: pres.y } : { x, y } };
    };
    const propres = new Set(posees.map(q => q.t).filter(Boolean));
    return { pieces, couverts: new Set([...propres, ...posees.flatMap(q => q.lies || [])]), propres, sources, bouches, grilles, textes, droites, toucher, sur };
  }

  const API = { plan, aretes, axe };
  if (enNode) module.exports = API;
  else racine.PLAN2D = API;
})(typeof window !== "undefined" ? window : this);

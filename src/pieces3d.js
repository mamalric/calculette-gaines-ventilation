/* Calculette Gaines de ventilation : outils de volume de la bible des raccords (src/catalogue.js) : maillage,
   tubes, pavés, chemins et organes. Les pièces elles-mêmes, leurs cotes et leurs sources sont au catalogue.
   Repère du maillage : mètres, z vers le haut. Sans DOM. */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;

  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norme = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => { const n = norme(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  const Z = [0, 0, 1];

  const meme = (a, b) => a.rond === b.rond && Math.abs(a.l - b.l) < 1e-3 && Math.abs(a.h - b.h) < 1e-3;
  const gonfle = (s, e) => ({ l: s.l + 2 * e, h: s.h + 2 * e, rond: s.rond });

  /* ------------------------------------------------------------------ maillage */
  function maillage() {
    const m = { v: [], n: [], p: [], pieces: [] };
    m.piece = (couleur, o = {}) => { m.pieces.push({ couleur, t: o.t, ref: o.ref, clair: o.clair || 0, genre: o.genre, joint: o.joint }); return m.pieces.length - 1; };
    m.tri = (a, b, c, na, nb, nc, p) => { m.v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); m.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]); m.p.push(p); };
    return m;
  }

  // Angles du contour : 24 points, les 4 coins du rectangle à leur place exacte
  function angles(s) {
    const a = [];
    for (let j = 0; j < 24; j++) a.push(j * Math.PI / 12);
    if (s && !s.rond) {
      const c = Math.atan2(s.h, s.l);
      for (const coin of [c, Math.PI - c, Math.PI + c, 2 * Math.PI - c]) {
        let k = 0;
        for (let j = 1; j < 24; j++) if (Math.abs(a[j] - coin) < Math.abs(a[k] - coin)) k = j;
        a[k] = coin;
      }
      a.sort((x, y) => x - y);
    }
    return a;
  }
  function contour(s, a) {
    return a.map(t => {
      const c = Math.cos(t), si = Math.sin(t);
      if (s.rond) return [c * s.l / 2, si * s.h / 2];
      const k = Math.min(s.l / 2 / (Math.abs(c) || 1e-9), s.h / 2 / (Math.abs(si) || 1e-9));
      return [c * k, si * k];
    });
  }

  /* Repères le long d'un chemin : la largeur reste horizontale dans un coude vertical (transport parallèle) */
  function reperes(pts, cote0) {
    const n = pts.length, d = [];
    for (let i = 1; i < n; i++) d.push(unit(sub(pts[i], pts[i - 1])));
    let c = cote0;
    if (!c) {
      const h = d.find(x => Math.hypot(x[0], x[1]) > 0.3);
      c = h ? unit(cross(h, Z)) : [1, 0, 0];
    }
    return pts.map((p, i) => {
      const t = i === 0 ? d[0] : i === n - 1 ? d[n - 2] : unit(add(d[i - 1], d[i]));
      let q = sub(c, mul(t, dot(c, t)));
      if (norme(q) < 0.2) q = cross(t, Math.abs(t[2]) > 0.9 ? [0, 1, 0] : Z);
      c = unit(q);
      return { p, t, c, u: unit(cross(c, t)) };
    });
  }

  /* Tube le long de repères, une section par repère (transformation et passage rectangulaire-circulaire compris) */
  function tube(m, rep, sections, piece, o = {}) {
    const ref = sections.find(s => !s.rond) || sections[0], a = angles(ref), ronde = sections.every(s => s.rond);
    const anneaux = rep.map((r, i) => contour(sections[i], a).map(([x, y]) => add(add(r.p, r.c, x), r.u, y)));
    for (let i = 0; i + 1 < rep.length; i++) {
      const A = anneaux[i], B = anneaux[i + 1];
      for (let j = 0; j < a.length; j++) {
        const k = (j + 1) % a.length;
        let na, nb, nc, nd;
        if (ronde) { na = unit(sub(A[j], rep[i].p)); nb = unit(sub(A[k], rep[i].p)); nc = unit(sub(B[k], rep[i + 1].p)); nd = unit(sub(B[j], rep[i + 1].p)); }
        else {
          let n = cross(sub(B[k], A[j]), sub(B[j], A[k]));
          if (norme(n) < 1e-9) n = cross(sub(B[j], A[j]), sub(A[k], A[j]));
          na = nb = nc = nd = unit(n);
        }
        m.tri(A[j], A[k], B[k], na, nb, nc, piece);
        m.tri(A[j], B[k], B[j], na, nc, nd, piece);
      }
    }
    for (const [i, sens, voulu] of [[0, -1, o.fond0], [rep.length - 1, 1, o.fond1]]) {
      if (!voulu) continue;
      const n = mul(rep[i].t, sens), A = anneaux[i];
      for (let j = 0; j < a.length; j++) m.tri(rep[i].p, A[j], A[(j + 1) % a.length], n, n, n, piece);
    }
  }
  // Pièce droite de p0 à p1 (section s0, puis s1 en bout)
  function droit(m, p0, p1, s0, piece, o = {}) {
    if (norme(sub(p1, p0)) < 1e-4) return;
    tube(m, reperes([p0, p1], o.cote), [s0, o.s1 || s0], piece, o);
  }
  // Pavé orienté : centre c, axes unitaires, demi-dimensions
  function pave(m, c, ax, ay, az, dx, dy, dz, piece) {
    const P = (i, j, k) => add(add(add(c, ax, i * dx / 2), ay, j * dy / 2), az, k * dz / 2);
    const faces = [[ax, [P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)]], [mul(ax, -1), [P(-1, 1, -1), P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1)]],
      [ay, [P(1, 1, -1), P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1)]], [mul(ay, -1), [P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)]],
      [az, [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)]], [mul(az, -1), [P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1), P(-1, -1, -1)]]];
    for (const [n, q] of faces) { m.tri(q[0], q[1], q[2], n, n, n, piece); m.tri(q[0], q[2], q[3], n, n, n, piece); }
  }

  /* ------------------------------------------------------------------ chemins */
  // Arc de la direction u vers la direction v, tangent aux deux, au coin V : points de V - u.t à V + v.t
  function arc(V, u, v, t) {
    const alpha = Math.acos(Math.max(-1, Math.min(1, dot(u, v))));
    if (alpha < 0.05 || alpha > 3.1) return [add(V, u, -t), add(V, v, t)];
    const R = t / Math.tan(alpha / 2), a = add(V, u, -t), w = unit(sub(v, mul(u, Math.cos(alpha))));
    const k = Math.max(2, Math.ceil(alpha / (Math.PI / 14))), out = [];
    for (let j = 0; j <= k; j++) { const f = j / k * alpha; out.push(add(add(a, u, R * Math.sin(f)), w, R * (1 - Math.cos(f)))); }
    return out;
  }
  // Points sans doublon ni sommet aligné
  function nettoyer(pts) {
    const out = [];
    for (const p of pts) if (!out.length || norme(sub(p, out[out.length - 1])) > 1e-3) out.push(p);
    for (let i = out.length - 2; i > 0; i--) if (dot(unit(sub(out[i], out[i - 1])), unit(sub(out[i + 1], out[i]))) > 0.999) out.splice(i, 1);
    return out;
  }
  const longueur = pts => pts.reduce((s, p, i) => (i ? s + norme(sub(p, pts[i - 1])) : 0), 0);
  // Point et direction à l'abscisse s d'un chemin
  function abscisse(pts, s) {
    for (let i = 1; i < pts.length; i++) {
      const L = norme(sub(pts[i], pts[i - 1]));
      if (s <= L || i === pts.length - 1) { const d = unit(sub(pts[i], pts[i - 1])); return { p: add(pts[i - 1], d, Math.max(0, Math.min(L, s))), d, i }; }
      s -= L;
    }
    return { p: pts[0], d: [1, 0, 0], i: 1 };
  }
  /* ------------------------------------------------------------------ organes */
  const ORGANES = {
    clapet: { nom: "Clapet coupe-feu", couleur: "#b5322b", L: 0.35 },
    module: { nom: "Module de débit constant (dans la gaine)", couleur: "#d79a1e", L: 0.14 },
    modulev: { nom: "Module de débit variable", couleur: "#2a9d8f", L: 0.5 },
    silencieux: { nom: "Silencieux", couleur: "#8c99a5", L: 1.0 },
    registre: { nom: "Registre de réglage", couleur: "#3d4449", L: 0.18 },
    batterie: { nom: "Batterie terminale", couleur: "#c2703d", L: 0.35 },
    autre: { nom: "Accessoire", couleur: "#70797f", L: 0.3 }
  };
  // Nature d'un accessoire : son type, sinon ce que dit son nom (réseaux saisis ou écrits par une IA)
  function genre(a) {
    if (a.type && a.type !== "autre" && ORGANES[a.type]) return a.type;
    const n = String(a.nom || "").toLowerCase();
    if (/coupe[- ]?feu|clapet cf\b|\bccf\b/.test(n)) return "clapet";
    if (/d[eé]bit variable|\bvav\b/.test(n)) return "modulev";
    if (/d[eé]bit constant|\bmr\b|\bcav\b|module de r[eé]gul|r[eé]gulateur de d[eé]bit/.test(n)) return "module";
    if (/silencieux|pi[eè]ge [aà] sons?/.test(n)) return "silencieux";
    if (/registre/.test(n)) return "registre";
    if (/batterie/.test(n)) return "batterie";
    return "autre";
  }
  // Organe de longueur L centré en p, dans l'axe d
  function organe(m, sorte, p, d, sec, L, g, t, cote) {
    const o = ORGANES[sorte] || ORGANES.autre;
    const c = cote || (Math.abs(d[2]) > 0.9 ? [1, 0, 0] : unit(cross(d, Z))), u = unit(cross(d, c));
    const a = add(p, d, -L / 2), b = add(p, d, L / 2), B = { fond0: true, fond1: true, cote: c };
    const piece = (coul, extra) => m.piece(coul, { t, genre: sorte, ...extra });
    const bords = (s, e) => { const q = piece("#3d4449"); for (const [x, y] of [[a, add(a, d, e)], [add(b, d, -e), b]]) droit(m, x, y, s, q, B); };
    if (sorte === "clapet") {
      // tunnel, ses deux brides et le servomoteur sur le côté (sur le dessus seulement jamais)
      const corps = gonfle(sec, 0.035 * g);
      droit(m, a, b, corps, piece("#6a7278"), B);
      bords(gonfle(sec, 0.065 * g), 0.04);
      pave(m, add(p, c, corps.l / 2 + 0.07 * g), d, c, u, L * 0.75, 0.13 * g, Math.max(0.14, corps.h * 0.6), piece(o.couleur));
    } else if (sorte === "module") {
      // cartouche glissée dans la gaine : rien ne dépasse, une bague de couleur à fleur la repère
      droit(m, a, b, gonfle(sec, 0.004), piece(o.couleur, { clair: 0.05 }), { cote: c });
    } else if (sorte === "modulev") {
      const corps = gonfle(sec, 0.04 * g);
      droit(m, a, b, corps, piece(o.couleur, { clair: 0.05 }), B);
      bords(gonfle(sec, 0.055 * g), 0.03);
      pave(m, add(add(p, c, corps.l / 2 + 0.035 * g), u, corps.h * 0.1), d, c, u, L * 0.55, 0.07 * g, 0.11 * g, piece("#3d4449"));
    } else if (sorte === "silencieux") {
      const corps = sec.rond ? gonfle(sec, Math.max(0.1, sec.l * 0.3)) : { l: sec.l + 0.2 * g, h: sec.h + 0.2 * g, rond: false };
      droit(m, a, b, corps, piece(o.couleur, { clair: 0.1 }), B);
      bords(gonfle(corps, 0.015 * g), 0.05);
    } else if (sorte === "registre") {
      droit(m, a, b, gonfle(sec, 0.025 * g), piece(o.couleur, { clair: 0.15 }), B);
      const q = piece("#c9302c"), x = add(p, c, sec.l / 2 + 0.03 * g);
      pave(m, add(x, c, 0.03), d, c, u, 0.04, 0.08, 0.04, q);
      pave(m, add(add(x, c, 0.07), d, 0.06), d, c, u, 0.18, 0.025, 0.025, q);
    } else if (sorte === "batterie") {
      const corps = gonfle(sec, 0.09 * g);
      droit(m, a, b, corps, piece(o.couleur, { clair: 0.1 }), B);
      for (const [k, coul] of [[-0.3, "#c9302c"], [0.3, "#2b6fb5"]]) {
        const x = add(add(p, d, L * k), c, corps.l / 2);
        droit(m, x, add(x, c, 0.18), { l: 0.05 * g, h: 0.05 * g, rond: true }, piece(coul), { fond1: true });
      }
    } else droit(m, a, b, gonfle(sec, 0.05 * g), piece(o.couleur, { clair: 0.1 }), B);
  }

  const API = { add, sub, mul, dot, cross, norme, unit, Z, meme, gonfle, maillage, reperes, tube, droit, pave, arc,
    nettoyer, longueur, abscisse, ORGANES, genre, organe };
  if (enNode) module.exports = API;
  else racine.PIECES3D = API;
})(typeof window !== "undefined" ? window : this);

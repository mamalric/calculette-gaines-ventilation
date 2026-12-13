/* Calculette Gaines de ventilation : le réseau seul en axonométrie, sans murs (cadrage du 2026-12-13).
   Gaines en volumes ombrés (rondes ou rectangulaires, coudes cintrés, brides), bouches et ventilateurs,
   tronçons numérotés sans qu'aucun numéro en recouvre un autre. Rend du SVG en texte : la même fonction
   sert à l'aperçu à l'écran, aux planches A3 imprimées, à la note de calcul et aux tests (sans DOM). */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const T = enNode ? require("./trace.js") : racine.TRACE;

  const COULEURS = { soufflage: "#2b7bba", reprise: "#7a4fa3", extraction: "#c0761a", air_neuf: "#2f8f5b", rejet: "#8a5a3c" };
  const NOMS = { soufflage: "Soufflage", reprise: "Reprise", extraction: "Extraction", air_neuf: "Air neuf", rejet: "Rejet" };
  const GRIS = "#8d9499";

  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norme = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => { const n = norme(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const n2 = v => Math.round(v * 100) / 100;

  function teinte(hex, k) {   // k > 0 éclaircit vers le blanc, k < 0 assombrit
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const m = c.map(v => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
    return "#" + m.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
  }

  function camera(azimut, elevation) {
    const a = azimut * Math.PI / 180, e = elevation * Math.PI / 180;
    const f = [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), -Math.sin(e)];
    const droite = [Math.cos(a), -Math.sin(a), 0];
    const haut = cross(droite, f);
    const lumiere = unit(add(add([-f[0] * 0.55, -f[1] * 0.55, -f[2] * 0.55], haut, 0.8), droite, -0.45));
    return { f, droite, haut, lumiere, projeter: p => [dot(p, droite), -dot(p, haut), dot(p, f)] };
  }

  function dimensions(section) {   // largeur, hauteur en mètres, forme ronde ou non
    if (!section) return { l: 0.1, h: 0.1, rond: true };
    if (section.d) return { l: section.d / 1000, h: section.d / 1000, rond: true };
    return { l: section.l / 1000, h: section.h / 1000, rond: false };
  }

  /* Ligne d'axe d'un tronçon : coudes cintrés, longues parties recoupées (pour l'ordre de dessin) */
  function axe(points, rayon, pas) {
    const p = points.filter((x, i) => !i || norme(sub(x, points[i - 1])) > 1e-6);
    if (p.length < 2) return p;
    const lisse = [p[0]];
    for (let i = 1; i < p.length - 1; i++) {
      const u = unit(sub(p[i], p[i - 1])), v = unit(sub(p[i + 1], p[i]));
      const ang = Math.acos(Math.max(-1, Math.min(1, dot(u, v))));
      if (ang < 0.1 || ang > 3) { lisse.push(p[i]); continue; }
      const t = Math.tan(ang / 2);
      const coupe = Math.min(rayon * t, norme(sub(p[i], p[i - 1])) * 0.45, norme(sub(p[i + 1], p[i])) * 0.45);
      const a = add(p[i], u, -coupe), b = add(p[i], v, coupe), k = Math.max(2, Math.round(ang / (Math.PI / 8)));
      for (let j = 0; j <= k; j++) {   // Bézier quadratique entre les deux tangentes
        const s = j / k;
        lisse.push(add(add([a[0] * (1 - s) * (1 - s), a[1] * (1 - s) * (1 - s), a[2] * (1 - s) * (1 - s)], p[i], 2 * s * (1 - s)), b, s * s));
      }
    }
    lisse.push(p[p.length - 1]);
    const out = [lisse[0]], joints = [0];
    let cumul = 0;
    for (let i = 1; i < lisse.length; i++) {
      const L = norme(sub(lisse[i], lisse[i - 1]));
      if (L < 1e-6) continue;
      const k = Math.max(1, Math.ceil(L / pas));
      for (let j = 1; j <= k; j++) {
        out.push(add(lisse[i - 1], sub(lisse[i], lisse[i - 1]), j / k));
        cumul += L / k;
        if (cumul >= 1.45) { joints.push(out.length - 1); cumul = 0; }
      }
    }
    joints.push(out.length - 1);
    out.joints = new Set(joints);
    return out;
  }

  /* Faces d'une gaine le long de son axe */
  function balayer(pts, dim, couleur, cam, faces, o) {
    if (pts.length < 2) return;
    const n = pts.length, dirs = [];
    for (let i = 1; i < n; i++) dirs.push(unit(sub(pts[i], pts[i - 1])));
    const cotes = dirs.map(d => (Math.hypot(d[0], d[1]) > 0.05 ? unit(cross(d, [0, 0, 1])) : null));
    for (let i = 0; i < cotes.length; i++) if (!cotes[i]) cotes[i] = cotes[i - 1] || cotes.slice(i + 1).find(Boolean) || [1, 0, 0];
    const profil = [];
    if (dim.rond) for (let j = 0; j < 10; j++) { const a = j / 10 * 2 * Math.PI; profil.push([Math.cos(a) * dim.l / 2, Math.sin(a) * dim.h / 2]); }
    else profil.push([-dim.l / 2, -dim.h / 2], [dim.l / 2, -dim.h / 2], [dim.l / 2, dim.h / 2], [-dim.l / 2, dim.h / 2]);
    const anneaux = pts.map((P, i) => {
      const k = Math.min(i, n - 2), d = dirs[k], cote = cotes[k], dessus = unit(cross(cote, d));
      const bis = i > 0 && i < n - 1 ? unit(add(dirs[i - 1], dirs[i])) : d;
      const d0 = i > 0 && i < n - 1 ? dirs[i - 1] : d, c0 = i > 0 && i < n - 1 ? cotes[i - 1] : cote, h0 = unit(cross(c0, d0));
      return profil.map(([x, y]) => {
        const off = i > 0 && i < n - 1 ? add([c0[0] * x, c0[1] * x, c0[2] * x], h0, y) : add([cote[0] * x, cote[1] * x, cote[2] * x], dessus, y);
        const den = dot(d0, bis), s = Math.abs(den) > 0.2 ? -dot(off, bis) / den : 0;
        return add(add(P, off), d0, s);
      });
    });
    const m = profil.length;
    for (let i = 0; i < n - 1; i++) {
      const centre = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2, (pts[i][2] + pts[i + 1][2]) / 2];
      for (let j = 0; j < m; j++) {
        const q = [anneaux[i][j], anneaux[i][(j + 1) % m], anneaux[i + 1][(j + 1) % m], anneaux[i + 1][j]];
        const g = [0, 1, 2].map(k => (q[0][k] + q[1][k] + q[2][k] + q[3][k]) / 4);
        let nml = unit(cross(sub(q[2], q[0]), sub(q[3], q[1])));
        if (dot(nml, sub(g, centre)) < 0) nml = [-nml[0], -nml[1], -nml[2]];
        if (dot(nml, cam.f) > -0.001) continue;   // face tournée vers l'arrière
        const lum = Math.max(0, dot(nml, cam.lumiere));
        const traits = [];
        if (!dim.rond) traits.push([0, 3], [1, 2]);   // arêtes vives d'une gaine rectangulaire
        const brides = [];
        if (o.brides && pts.joints) { if (pts.joints.has(i)) brides.push([0, 1]); if (pts.joints.has(i + 1)) brides.push([3, 2]); }
        faces.push({ q, z: dot(g, cam.f), fill: teinte(couleur, 0.62 - 0.62 * (1 - lum) - (lum < 0.25 ? 0.12 : 0)), bord: teinte(couleur, -0.35), traits, brides, t: o.t });
      }
    }
    for (const [i, sens] of [[0, -1], [n - 1, 1]]) {
      if (!(i === 0 ? o.boucheDebut : o.boucheFin)) continue;
      const d = dirs[Math.min(i, n - 2)], nml = [d[0] * sens, d[1] * sens, d[2] * sens];
      if (dot(nml, cam.f) > -0.001) continue;
      faces.push({ q: anneaux[i], z: dot(pts[i], cam.f) - 0.001, fill: teinte(couleur, 0.25), bord: teinte(couleur, -0.35), traits: [], brides: [], contour: true, t: o.t });
    }
  }

  /* Pavé droit (bouche, caisson) centré en c */
  function pave(c, dx, dy, dz, couleur, cam, faces, clair = 0.45, id) {
    const P = (i, j, k) => [c[0] + i * dx / 2, c[1] + j * dy / 2, c[2] + k * dz / 2];
    const F = [
      [[1, 0, 0], [P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)]], [[-1, 0, 0], [P(-1, 1, -1), P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1)]],
      [[0, 1, 0], [P(1, 1, -1), P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1)]], [[0, -1, 0], [P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)]],
      [[0, 0, 1], [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)]], [[0, 0, -1], [P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1), P(-1, -1, -1)]]
    ];
    for (const [nml, q] of F) {
      if (dot(nml, cam.f) > -0.001) continue;
      const lum = Math.max(0, dot(nml, cam.lumiere));
      const g = [0, 1, 2].map(k => (q[0][k] + q[1][k] + q[2][k] + q[3][k]) / 4);
      faces.push({ q, z: dot(g, cam.f) - 0.02, fill: teinte(couleur, clair - 0.5 * (1 - lum)), bord: teinte(couleur, -0.45), traits: [], brides: [], contour: true, t: id });
    }
  }

  // Angle de vue qui laisse le réseau le plus grand dans une feuille en largeur
  function meilleurAzimut(reseau, largeur, hauteur, ecart) {
    const etages = (reseau.parametres || {}).etages || [];
    const P = reseau.noeuds.filter(n => n.x != null).map(n => [n.x, -n.y, (Number((etages[n.etage || 0] || {}).altitude) || 0) * ecart + (n.hauteur || 0)]);
    let best = 45, ech = -1;
    for (const a of [30, 60, 120, 150, 210, 240, 300, 330]) {
      const cam = camera(a, 30), q = P.map(cam.projeter), u = q.map(x => x[0]), v = q.map(x => x[1]);
      const e = Math.min(largeur / Math.max(1, Math.max(...u) - Math.min(...u)), hauteur / Math.max(1, Math.max(...v) - Math.min(...v)));
      if (e > ech * 1.001) { ech = e; best = a; }
    }
    return best;
  }

  /* ------------------------------------------------------------------ rendu */
  function rendu(reseau, resultat, opts = {}) {
    const o = Object.assign({ azimut: 45, elevation: 30, ecart: 1, reseaux: null, etage: null, largeur: 400, hauteur: 260, numeros: true, sections: false, niveaux: true, police: 2.6, zone: null, grossir: 1 }, opts);
    if (o.azimut === "auto") o.azimut = meilleurAzimut(reseau, o.largeur, o.hauteur, o.ecart);
    const cam = camera(o.azimut, o.elevation);
    const R = (resultat && resultat.troncons) || {};
    const etages = (reseau.parametres || {}).etages || [{ nom: "RDC", altitude: 0 }];
    const altNiveau = i => Number((etages[i || 0] || {}).altitude) || 0;
    const monde = p => [p.x, -p.y, altNiveau(p.etage) * o.ecart + (p.z - altNiveau(p.etage))];
    const faces = [], ancres = [], ids = [];
    const garde = r => !o.reseaux || o.reseaux.includes(r);
    const sources = new Set(), terminaux = new Map();
    for (const t of reseau.troncons) {
      const rs = (R[t.id] && R[t.id].reseau) || T.reseauDe(reseau, t);
      if (!rs || !garde(rs)) continue;
      const a = T.noeud(reseau, t.de), b = T.noeud(reseau, t.vers);
      if (!a || !b || a.x == null || b.x == null) continue;
      let pts = T.chemin(reseau, t);
      if (o.etage != null) {
        const ea = a.etage || 0, eb = b.etage || 0;
        if (ea !== o.etage && eb !== o.etage) continue;
        if (ea !== eb) {   // colonne vue d'un seul niveau : un tronçon de colonne et, à l'arrivée, sa partie horizontale
          const sur = pts.filter(p => p.etage === o.etage), autre = pts.find(p => p.etage !== o.etage);
          if (!sur.length || !autre) continue;
          const bout = sur[0].z === pts[0].z && ea === o.etage ? sur[0] : sur[0];
          const vers = { x: bout.x, y: bout.y, z: bout.z + Math.sign(autre.z - bout.z) * 1.2, etage: o.etage };
          pts = ea === o.etage ? [sur[sur.length - 1], vers] : [vers, ...sur];
        }
      }
      if (o.zone) {
        const m = pts[Math.floor(pts.length / 2)], m2 = pts[Math.max(0, Math.floor(pts.length / 2) - 1)];
        const cx = (m.x + m2.x) / 2, cy = (m.y + m2.y) / 2;
        if (cx < o.zone.x0 || cx >= o.zone.x1 || cy < o.zone.y0 || cy >= o.zone.y1) continue;
      }
      const sec = R[t.id] && R[t.id].section, vraie = dimensions(sec), dim = { l: vraie.l * o.grossir, h: vraie.h * o.grossir, rond: vraie.rond };
      const couleur = COULEURS[rs] || GRIS;
      const ligne = axe(pts.map(monde), Math.max(dim.l, 0.2), 0.9);
      balayer(ligne, dim, couleur, cam, faces, { brides: !dim.rond, t: t.id, boucheDebut: false, boucheFin: b.type === "noeud" && !T.enfants(reseau, b.id).length });
      ids.push(t.id);
      // ancre du numéro : milieu de la plus longue partie droite
      const droit = pts.map(monde);
      let best = null;
      for (let i = 1; i < droit.length; i++) { const L = norme(sub(droit[i], droit[i - 1])); if (!best || L > best.L) best = { L, p: add(droit[i - 1], sub(droit[i], droit[i - 1]), 0.5) }; }
      if (best) ancres.push({ id: t.id, p: best.p, rs, texte: t.id.replace(/^T/, "") + (o.sections && sec ? " · " + (sec.d ? "Ø" + sec.d : sec.l + "x" + sec.h) : "") });
      if (a.type === "source") sources.add(a.id);
      if (b.type === "groupe" && (o.etage == null || (b.etage || 0) === o.etage)) terminaux.set(b.id, { n: b, rs });
    }
    const pointNoeud = n => monde({ x: n.x, y: n.y, z: T.altitude(reseau, n), etage: n.etage || 0 });
    for (const { n, rs } of terminaux.values()) {
      const p = pointNoeud(n), c = COULEURS[rs] || GRIS;
      pave(add(p, [0, 0, -0.16]), 0.45, 0.45, 0.1, c, cam, faces, 0.2);
      pave(add(p, [0, 0, -0.06]), 0.22, 0.22, 0.12, c, cam, faces, 0.55);
    }
    const noms = [];
    for (const id of sources) {
      const n = T.noeud(reseau, id);
      if (o.etage != null && (n.etage || 0) !== o.etage) continue;
      const p = pointNoeud(n);
      pave(p, 1.8, 1.1, 1.0, "#6f7a80", cam, faces, 0.55);
      noms.push({ p: add(p, [0, 0, 0.9]), texte: n.nom || n.id });
    }
    if (!faces.length) return { svg: "", ids: [], etiquettes: 0, chevauchements: 0 };

    // cadrage
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const f of faces) { f.s = f.q.map(cam.projeter); for (const [u, v] of f.s) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } }
    const marge = o.police * 4;
    const ech = Math.min((o.largeur - 2 * marge) / Math.max(1, u1 - u0), (o.hauteur - 2 * marge) / Math.max(1, v1 - v0));
    const ox = (o.largeur - (u1 - u0) * ech) / 2 - u0 * ech, oy = (o.hauteur - (v1 - v0) * ech) / 2 - v0 * ech;
    const ecran = p => { const [u, v] = cam.projeter(p); return [u * ech + ox, v * ech + oy]; };
    const trait = Math.max(0.04, Math.min(0.22, ech * 0.012));
    const s = [];

    // plan de chaque niveau : un simple contour au sol, pour situer les gaines
    if (o.niveaux) {
      const tous = reseau.noeuds.filter(n => n.x != null);
      const x0 = Math.min(...tous.map(n => n.x)) - 1.5, x1 = Math.max(...tous.map(n => n.x)) + 1.5;
      const y0 = Math.min(...tous.map(n => n.y)) - 1.5, y1 = Math.max(...tous.map(n => n.y)) + 1.5;
      const vus = new Set(tous.filter(n => o.etage == null || (n.etage || 0) === o.etage).map(n => n.etage || 0));
      for (const i of [...vus].sort((a, b) => a - b)) {
        const z = altNiveau(i) * o.ecart;
        const c = [[x0, -y0, z], [x1, -y0, z], [x1, -y1, z], [x0, -y1, z]].map(ecran);
        s.push(`<polygon points="${c.map(p => n2(p[0]) + "," + n2(p[1])).join(" ")}" fill="#7f8a94" fill-opacity="0.045" stroke="#9aa3aa" stroke-width="${n2(trait * 0.9)}" stroke-dasharray="${n2(trait * 9)} ${n2(trait * 6)}"/>`);
        const g = c.reduce((m, p) => (p[0] < m[0] ? p : m), c[0]);
        s.push(`<text x="${n2(Math.max(2, g[0]))}" y="${n2(Math.max(o.police * 1.4, Math.min(o.hauteur - o.police * 0.4, g[1] - o.police * 0.4)))}" font-size="${n2(o.police * 1.15)}" font-weight="700" fill="#6b747b">${esc((etages[i] || {}).nom || "")}</text>`);
      }
    }

    faces.sort((a, b) => b.z - a.z);
    for (const f of faces) {
      const P = f.q.map((_, i) => [f.s[i][0] * ech + ox, f.s[i][1] * ech + oy]);
      const d = P.map(p => n2(p[0]) + "," + n2(p[1])).join(" ");
      s.push(`<polygon points="${d}" fill="${f.fill}" stroke="${f.contour ? f.bord : f.fill}" stroke-width="${n2(trait * (f.contour ? 0.8 : 1))}" stroke-linejoin="round"${f.t && o.interactif ? ` data-t="${esc(f.t)}"` : ""}/>`);
      const ligne = (i, j, ep) => s.push(`<line x1="${n2(P[i][0])}" y1="${n2(P[i][1])}" x2="${n2(P[j][0])}" y2="${n2(P[j][1])}" stroke="${f.bord}" stroke-width="${n2(ep)}" stroke-linecap="round"/>`);
      for (const [i, j] of f.traits) ligne(i, j, trait * 0.8);
      for (const [i, j] of f.brides) ligne(i, j, trait * 1.5);
    }

    // numéros : posés au plus près de leur tronçon, jamais l'un sur l'autre
    const boites = [], grille = new Map(), C = o.police * 4;
    const cases = b => { const out = []; for (let i = Math.floor(b[0] / C); i <= Math.floor(b[2] / C); i++) for (let j = Math.floor(b[1] / C); j <= Math.floor(b[3] / C); j++) out.push(i + ":" + j); return out; };
    const libre = b => b[0] >= 0.5 && b[1] >= 0.5 && b[2] <= o.largeur - 0.5 && b[3] <= o.hauteur - 0.5 && cases(b).every(k => (grille.get(k) || []).every(q => b[2] <= q[0] || b[0] >= q[2] || b[3] <= q[1] || b[1] >= q[3]));
    const poser = b => { boites.push(b); for (const k of cases(b)) { if (!grille.has(k)) grille.set(k, []); grille.get(k).push(b); } };
    for (const n of noms) {
      const [x, y] = ecran(n.p), w = n.texte.length * o.police * 0.66, h = o.police * 1.4;
      poser([x - w / 2, y - h, x + w / 2, y]);
      s.push(`<text x="${n2(x)}" y="${n2(y - o.police * 0.3)}" font-size="${n2(o.police * 1.1)}" font-weight="700" text-anchor="middle" fill="#333" stroke="#fff" stroke-width="${n2(o.police * 0.25)}" paint-order="stroke">${esc(n.texte)}</text>`);
    }
    let poses = 0, manques = 0;
    if (o.numeros) {
      const lignes = [], textes = [];
      for (const a of ancres) {
        const [x, y] = ecran(a.p), h = o.police * 1.35, w = Math.max(h, a.texte.length * o.police * 0.56 + o.police * 0.7);
        let boite = null, bx = x, by = y;
        for (let k = 0; k < 60 && !boite; k++) {
          const r = k * o.police * 0.9, nb = k ? Math.max(8, Math.round(2 * Math.PI * r / (o.police * 1.6))) : 1;
          for (let j = 0; j < nb; j++) {
            const ang = -Math.PI / 4 + j / nb * 2 * Math.PI, cx = x + r * Math.cos(ang), cy = y + r * Math.sin(ang);
            const b = [cx - w / 2 - 0.15, cy - h / 2 - 0.15, cx + w / 2 + 0.15, cy + h / 2 + 0.15];
            if (libre(b)) { boite = b; bx = cx; by = cy; break; }
          }
        }
        if (!boite) { manques++; continue; }
        poser(boite); poses++;
        const c = COULEURS[a.rs] || GRIS;
        if (Math.hypot(bx - x, by - y) > o.police * 0.8) lignes.push(`<line x1="${n2(x)}" y1="${n2(y)}" x2="${n2(bx)}" y2="${n2(by)}" stroke="#444" stroke-width="${n2(o.police * 0.05)}"/><circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(o.police * 0.14)}" fill="#222"/>`);
        textes.push(`<g${o.interactif ? ` data-t="${esc(a.id)}"` : ""}><rect x="${n2(bx - w / 2)}" y="${n2(by - h / 2)}" width="${n2(w)}" height="${n2(h)}" rx="${n2(h / 2)}" fill="#fff" stroke="${c}" stroke-width="${n2(o.police * 0.09)}"/><text x="${n2(bx)}" y="${n2(by + o.police * 0.35)}" font-size="${n2(o.police)}" font-weight="700" text-anchor="middle" fill="#1b1b1b">${esc(a.texte)}</text></g>`);
      }
      s.push(...lignes, ...textes);
    }
    return { svg: s.join(""), ids, azimut: o.azimut, reseaux: [...new Set(ancres.map(a => a.rs))], etiquettes: poses, manques, chevauchements: compterChevauchements(boites), echelle: ech };
  }
  function compterChevauchements(b) {
    let k = 0;
    const t = [...b].sort((p, q) => p[0] - q[0]);
    for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length && t[j][0] < t[i][2]; j++) if (t[j][1] < t[i][3] && t[j][3] > t[i][1]) k++;
    return k;
  }

  /* ------------------------------------------------------------------ planches A3 */
  const GROUPES = [
    { cle: "souffle", titre: "Soufflage et air neuf", reseaux: ["soufflage", "air_neuf"] },
    { cle: "repris", titre: "Reprise, extraction et rejet", reseaux: ["reprise", "extraction", "rejet"] }
  ];
  const svgDoc = (w, h, corps) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="Calibri,'Segoe UI',Arial,sans-serif">${corps}</svg>`;

  // Une feuille : cadre, vue, légende et cartouche
  function feuille(vue, info) {
    const W = 420, H = 297, m = 8, bas = 24;
    const s = [`<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>`, `<rect x="${m}" y="${m}" width="${W - 2 * m}" height="${H - 2 * m}" fill="none" stroke="#222" stroke-width="0.35"/>`];
    s.push(`<svg x="${m}" y="${m}" width="${W - 2 * m}" height="${H - 2 * m - bas}" viewBox="0 0 ${W - 2 * m} ${H - 2 * m - bas}">${vue}</svg>`);
    const y = H - m - bas;
    s.push(`<line x1="${m}" y1="${y}" x2="${W - m}" y2="${y}" stroke="#222" stroke-width="0.35"/><line x1="${W - m - 150}" y1="${y}" x2="${W - m - 150}" y2="${H - m}" stroke="#222" stroke-width="0.35"/>`);
    let x = m + 4;
    for (const r of info.reseaux) {
      s.push(`<rect x="${x}" y="${y + 9}" width="7" height="4" rx="1" fill="${COULEURS[r]}"/><text x="${x + 9}" y="${y + 12.4}" font-size="3.6" fill="#222">${NOMS[r]}</text>`);
      x += 14 + NOMS[r].length * 2;
    }
    s.push(`<text x="${m + 4}" y="${y + 20}" font-size="3" fill="#555">Axonométrie du réseau seul${info.grossir > 1 ? ", gaines grossies " + String(info.grossir).replace(".", ",") + " fois" : ""}. Les numéros renvoient au tableau des tronçons.</text>`);
    const c = W - m - 146;
    s.push(`<text x="${c}" y="${y + 6}" font-size="4.4" font-weight="700" fill="#222">${esc(info.projet || "Synoptique aéraulique")}</text>`,
      `<text x="${c}" y="${y + 12.5}" font-size="3.8" fill="#222">Synoptique 3D : ${esc(info.titre)}</text>`,
      `<text x="${c}" y="${y + 19}" font-size="3.2" fill="#555">${esc([info.phase, info.date, info.indice != null && info.indice !== "" ? "indice " + info.indice : null, info.etabli].filter(Boolean).join(" · "))}</text>`,
      `<text x="${W - m - 3}" y="${y + 19}" font-size="3.6" font-weight="700" text-anchor="end" fill="#222">Planche ${info.n} / ${info.total}</text>`);
    return svgDoc(W, H, s.join(""));
  }

  /* Planches : un groupe de réseaux par feuille ; découpé par niveau quand les numéros ne tiennent plus,
     puis par zone. Rend [{ titre, svg, ids, chevauchements }]. */
  function planches(reseau, resultat, o = {}) {
    const max = o.max || 70;
    const R = (resultat && resultat.troncons) || {};
    const etages = (reseau.parametres || {}).etages || [];
    const grossir = o.grossir || 1.5;
    const azimut = o.azimut && o.azimut !== "auto" ? o.azimut : meilleurAzimut(reseau, 404, 257, Math.max(o.ecart || 1, 2));
    const base = { azimut, ecart: o.ecart || 1, largeur: 404, hauteur: 257, police: 2.7, grossir };
    const listes = [];
    for (const g of GROUPES) {
      const tous = reseau.troncons.filter(t => R[t.id] && g.reseaux.includes(R[t.id].reseau));
      if (!tous.length) continue;
      const presents = g.reseaux.filter(r => tous.some(t => R[t.id].reseau === r));
      if (tous.length <= max) { listes.push({ titre: g.titre, reseaux: presents, opts: { reseaux: g.reseaux, ecart: Math.max(base.ecart, 1) } }); continue; }
      listes.push({ titre: g.titre + ", ensemble", reseaux: presents, opts: { reseaux: g.reseaux, numeros: false, ecart: Math.max(base.ecart, 2) } });
      etages.forEach((e, i) => {
        const ici = tous.filter(t => { const a = T.noeud(reseau, t.de), b = T.noeud(reseau, t.vers); return (a.etage || 0) === i || (b.etage || 0) === i; });
        if (!ici.length) return;
        const zones = [];
        const couper = (liste, zone, prof) => {
          if (liste.length <= max * 1.3 || prof > 3) { zones.push({ zone, liste }); return; }
          const c = liste.map(t => { const a = T.noeud(reseau, t.de), b = T.noeud(reseau, t.vers); return { t, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; });
          const etendX = Math.max(...c.map(p => p.x)) - Math.min(...c.map(p => p.x)), etendY = Math.max(...c.map(p => p.y)) - Math.min(...c.map(p => p.y));
          const k = etendX >= etendY ? "x" : "y", vals = c.map(p => p[k]).sort((a, b) => a - b), med = vals[Math.floor(vals.length / 2)];
          couper(c.filter(p => p[k] < med).map(p => p.t), { ...zone, [k + "1"]: Math.min(zone[k + "1"], med) }, prof + 1);
          couper(c.filter(p => p[k] >= med).map(p => p.t), { ...zone, [k + "0"]: Math.max(zone[k + "0"], med) }, prof + 1);
        };
        couper(ici, { x0: -1e9, x1: 1e9, y0: -1e9, y1: 1e9 }, 0);
        zones.forEach((z, k) => listes.push({ titre: `${g.titre}, ${e.nom}${zones.length > 1 ? ` (zone ${k + 1} sur ${zones.length})` : ""}`, reseaux: presents, opts: { reseaux: g.reseaux, etage: i, zone: zones.length > 1 ? z.zone : null } }));
      });
    }
    const a = o.affaire || {};
    return listes.map((l, i) => {
      const nb = reseau.troncons.filter(t => R[t.id] && l.opts.reseaux.includes(R[t.id].reseau)).length;
      const vue = rendu(reseau, resultat, { ...base, ...l.opts, sections: l.opts.numeros !== false && (l.opts.etage != null || nb <= 45) });
      return { titre: l.titre, ids: vue.ids, chevauchements: vue.chevauchements, manques: vue.manques || 0,
        svg: feuille(vue.svg, { titre: l.titre, grossir, reseaux: l.reseaux.filter(r => !vue.reseaux || vue.reseaux.includes(r)), projet: a.projet || reseau.projet, phase: a.phase, date: a.date, indice: a.indice, etabli: a.etabli, n: i + 1, total: listes.length }) };
    });
  }

  const API = { rendu, planches, svgDoc, meilleurAzimut, COULEURS, NOMS, GROUPES };
  if (enNode) module.exports = API;
  else racine.VUE3D = API;
})(typeof window !== "undefined" ? window : this);

/* Calculette Gaines de ventilation : le réseau seul en axonométrie, sans murs (cadrage du 2026-12-13).
   Les pièces sont posées par src/assemblage3d.js d'après la bible des raccords (src/catalogue.js) ; ce module
   les dessine à profondeur exacte, réseau par réseau, avec les numéros des
   tronçons sans qu'aucun en recouvre un autre. Rend du SVG en texte : la même fonction sert à l'aperçu à
   l'écran, aux planches A3 imprimées, à la note de calcul et aux tests (sans DOM). */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const T = enNode ? require("./trace.js") : racine.TRACE;
  const P = enNode ? require("./pieces3d.js") : racine.PIECES3D;
  const R3D = enNode ? require("./rendu3d.js") : racine.RENDU3D;
  const C = enNode ? require("./catalogue.js") : racine.CATALOGUE;
  const AS = enNode ? require("./assemblage3d.js") : racine.ASSEMBLAGE3D;
  const K = enNode ? require("./cta.js") : racine.CTA;
  const { add, sub, mul, dot, cross, norme, unit, Z } = P;

  const COULEURS = { soufflage: "#c4258f", reprise: "#2f8f5b", extraction: "#c0761a", air_neuf: "#2b7bba", rejet: "#8a5a3c" };
  const NOMS = { soufflage: "Soufflage", reprise: "Reprise", extraction: "Extraction", air_neuf: "Air neuf", rejet: "Rejet" };
  const GRIS = "#8d9499";
  const ORDRE = ["soufflage", "reprise", "air_neuf", "rejet", "extraction"];

  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const n2 = v => Math.round(v * 100) / 100;

  function camera(azimut, elevation) {
    const a = azimut * Math.PI / 180, e = elevation * Math.PI / 180;
    const f = [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), -Math.sin(e)];
    const droite = [Math.cos(a), -Math.sin(a), 0];
    const haut = cross(droite, f);
    const lumiere = unit(add(add([-f[0] * 0.55, -f[1] * 0.55, -f[2] * 0.55], haut, 0.8), droite, -0.45));
    return { f, droite, haut, lumiere, projeter: p => [dot(p, droite), -dot(p, haut), dot(p, f)] };
  }


  // Angle de vue qui laisse le réseau le plus grand dans une feuille en largeur
  function meilleurAzimut(reseau, largeur, hauteur, ecart) {
    const etages = (reseau.parametres || {}).etages || [];
    const pts = reseau.noeuds.filter(n => n.x != null).map(n => [n.x, -n.y, (Number((etages[n.etage || 0] || {}).altitude) || 0) * ecart + (n.hauteur || 0)]);
    let best = 45, ech = -1;
    for (const a of [30, 60, 120, 150, 210, 240, 300, 330]) {
      const cam = camera(a, 30), q = pts.map(cam.projeter), u = q.map(x => x[0]), v = q.map(x => x[1]);
      const e = Math.min(largeur / Math.max(1, Math.max(...u) - Math.min(...u)), hauteur / Math.max(1, Math.max(...v) - Math.min(...v)));
      if (e > ech * 1.001) { ech = e; best = a; }
    }
    return best;
  }

  /* ------------------------------------------------------------------ du tracé aux pièces */
  // Couleurs du catalogue remplacées par celle du réseau ; les organes gardent les leurs
  const teinte = (couleur, reseau) => {
    if (couleur === "#2b7bba" || couleur === "#9fb8cc") return reseau;
    if (couleur !== "#1f5a88") return couleur;
    return "#" + [1, 3, 5].map(i => Math.round(parseInt(reseau.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, "0")).join("");
  };

  // Volume d'une pièce posée, ajouté au maillage
  function dessiner(m, q, g, ref) {
    const tmp = P.maillage(), x = C.construire(tmp, q.id, q.valeurs);
    if (x.niveau === "refusée") return;
    const e = q.echelle || g, B = [q.X, q.Y, q.Z];
    const tourne = (a, i) => [0, 1, 2].map(k => B[0][k] * a[i] + B[1][k] * a[i + 1] + B[2][k] * a[i + 2]);
    const place = (a, i) => add(q.O, tourne(a, i), e);
    const coul = COULEURS[q.rs] || GRIS;
    const nouvelles = tmp.pieces.map((p, i) => m.piece(teinte(p.couleur, coul), { t: q.t, ref, clair: p.clair, joint: p.joint, genre: i ? undefined : q.genre || undefined }));
    for (let k = 0; k < tmp.p.length; k++) {
      const o = 9 * k;
      m.tri(place(tmp.v, o), place(tmp.v, o + 3), place(tmp.v, o + 6), tourne(tmp.n, o), tourne(tmp.n, o + 3), tourne(tmp.n, o + 6), nouvelles[tmp.p[k]]);
    }
  }

  /* ------------------------------------------------------------------ scène : les pièces posées et leur maillage */
  // Plan de chaque niveau montré : un simple contour au sol, pour situer les gaines
  function sols(reseau, o) {
    const tous = reseau.noeuds.filter(n => n.x != null), etages = (reseau.parametres || {}).etages || [{ nom: "RDC", altitude: 0 }];
    if (!tous.length) return [];
    const x0 = Math.min(...tous.map(n => n.x)) - 1.5, x1 = Math.max(...tous.map(n => n.x)) + 1.5;
    const y0 = Math.min(...tous.map(n => n.y)) - 1.5, y1 = Math.max(...tous.map(n => n.y)) + 1.5;
    const vus = new Set(tous.filter(n => o.etage == null || (n.etage || 0) === o.etage).map(n => n.etage || 0));
    return [...vus].sort((a, b) => a - b).map(i => {
      const z = (Number((etages[i] || {}).altitude) || 0) * o.ecart;
      return { nom: (etages[i] || {}).nom || "", coins: [[x0, -y0, z], [x1, -y0, z], [x1, -y1, z], [x0, -y1, z]] };
    });
  }

  function scene(reseau, resultat, opts = {}) {
    const o = Object.assign({ ecart: 1, reseaux: null, etage: null, sections: false, zone: null, grossir: 1 }, opts);
    const R = (resultat && resultat.troncons) || {};
    const etages = (reseau.parametres || {}).etages || [{ nom: "RDC", altitude: 0 }];
    const altNiveau = i => Number((etages[i || 0] || {}).altitude) || 0;
    const monde = p => [p.x, -p.y, altNiveau(p.etage) * o.ecart + (p.z - altNiveau(p.etage))];
    const garde = r => !o.reseaux || o.reseaux.includes(r);

    const segs = [], ancres = [], ids = [];
    for (const t of reseau.troncons) {
      const rs = (R[t.id] && R[t.id].reseau) || T.reseauDe(reseau, t);
      if (!rs || !garde(rs)) continue;
      const a = T.noeud(reseau, t.de), b = T.noeud(reseau, t.vers);
      if (!a || !b || a.x == null || b.x == null) continue;
      // le réseau est toujours assemblé en entier ; la vue d'un niveau ou d'une zone n'en montre que les pièces
      const chemin = T.chemin(reseau, t), w = P.nettoyer(chemin.map(monde));
      if (w.length < 2) continue;
      let vu = o.etage == null || (a.etage || 0) === o.etage || (b.etage || 0) === o.etage;
      if (vu && o.zone) {
        const p = chemin[Math.floor(chemin.length / 2)], p2 = chemin[Math.max(0, Math.floor(chemin.length / 2) - 1)];
        const cx = (p.x + p2.x) / 2, cy = (p.y + p2.y) / 2;
        vu = cx >= o.zone.x0 && cx < o.zone.x1 && cy >= o.zone.y0 && cy < o.zone.y1;
      }
      segs.push({ t, rs, pts: w, section: R[t.id] && R[t.id].section, flex: R[t.id] && R[t.id].flex, q: R[t.id] && R[t.id].q });
      if (vu) ids.push(t.id);
    }
    if (!ids.length) return null;

    const asm = AS.assembler(reseau, segs, o);
    // bande d'altitude d'un niveau : ses gaines, sa colonne et ses bouches
    let bas = -Infinity, haut = Infinity;
    if (o.etage != null) {
      bas = altNiveau(o.etage) * o.ecart - 0.6;
      const dessus = etages.map((_, i) => altNiveau(i) * o.ecart).filter(z => z > altNiveau(o.etage) * o.ecart + 0.1);
      if (dessus.length) haut = Math.min(...dessus) - 0.6;
    }
    const montres = new Set(ids);
    const posees = asm.pieces.filter(q => (q.t == null || montres.has(q.t) || (q.lies || []).some(id => montres.has(id))) && q.O[2] >= bas && q.O[2] < haut);
    const m = P.maillage();
    posees.forEach((q, i) => dessiner(m, q, o.grossir, i));

    // ancre du numéro : milieu de la plus longue partie droite du tronçon
    const longues = new Map();
    for (const q of posees) {
      if (!q.t) continue;
      const L = q.ports.length > 1 ? norme(sub(q.ports[1].p, q.ports[0].p)) : 0, der = longues.get(q.t);
      if (!der || (/^droit|^flexible/.test(q.id) && L > der.L)) longues.set(q.t, { L: /^droit|^flexible/.test(q.id) ? L : 0, p: q.O, rs: q.rs });
    }
    for (const s of segs) {
      const x = longues.get(s.t.id), sec = s.section;
      if (x && montres.has(s.t.id)) ancres.push({ id: s.t.id, p: x.p, rs: s.rs, texte: s.t.id.replace(/^T/, "") + (o.sections && sec ? " · " + (sec.d ? "Ø" + sec.d : sec.l + "x" + sec.h) : "") });
    }
    const noms = posees.filter(q => q.id === "caisson" && q.nom).map(q => ({ p: add(q.O, Z, q.valeurs.h / 2000 + 0.45), texte: q.nom }));
    const cotees = posees.flatMap(q => q.cotees || []);
    if (!m.p.length) return null;
    return { m, posees, ancres, noms, cotees, ids, asm, etages, altNiveau, sols: sols(reseau, o), croisements: AS.croisements(posees, o.grossir).length };
  }

  /* ------------------------------------------------------------------ rendu en SVG */
  function rendu(reseau, resultat, opts = {}) {
    const o = Object.assign({ azimut: 45, elevation: 30, ecart: 1, reseaux: null, etage: null, largeur: 400, hauteur: 260, numeros: true, sections: false, niveaux: true, police: 2.6, zone: null, grossir: 1 }, opts);
    if (o.azimut === "auto") o.azimut = meilleurAzimut(reseau, o.largeur, o.hauteur, o.ecart);
    const res = o.res || Math.max(1.5, Math.min(8, 2400 / o.largeur));
    const cam = camera(o.azimut, o.elevation);
    const sc = scene(reseau, resultat, o);
    if (!sc) return { svg: "", ids: [], etiquettes: 0, chevauchements: 0, organes: [], genres: [], nomenclature: [], refus: [], alertes: [], croisements: 0, choisir: () => null };
    const { m, posees, ancres, noms, cotees, ids, asm, etages, altNiveau, croisements } = sc;

    // cadrage
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < m.v.length; i += 3) {
      const x = m.v[i], y = m.v[i + 1], z = m.v[i + 2];
      const u = x * cam.droite[0] + y * cam.droite[1] + z * cam.droite[2], v = -(x * cam.haut[0] + y * cam.haut[1] + z * cam.haut[2]);
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const marge = o.police * 4;
    const ech = Math.min((o.largeur - 2 * marge) / Math.max(1, u1 - u0), (o.hauteur - 2 * marge) / Math.max(1, v1 - v0));
    const ox = (o.largeur - (u1 - u0) * ech) / 2 - u0 * ech, oy = (o.hauteur - (v1 - v0) * ech) / 2 - v0 * ech;
    const ecran = p => { const [u, v] = cam.projeter(p); return [u * ech + ox, v * ech + oy]; };
    const trait = Math.max(0.04, Math.min(0.22, ech * 0.012));
    const s = [];

    // plan de chaque niveau : un simple contour au sol, pour situer les gaines
    if (o.niveaux) {
      for (const sol of sc.sols) {
        const c = sol.coins.map(ecran);
        s.push(`<polygon points="${c.map(p => n2(p[0]) + "," + n2(p[1])).join(" ")}" fill="#7f8a94" fill-opacity="0.045" stroke="#9aa3aa" stroke-width="${n2(trait * 0.9)}" stroke-dasharray="${n2(trait * 9)} ${n2(trait * 6)}"/>`);
        const g = c.reduce((q, p) => (p[0] < q[0] ? p : q), c[0]);
        s.push(`<text x="${n2(Math.max(2, g[0]))}" y="${n2(Math.max(o.police * 1.4, Math.min(o.hauteur - o.police * 0.4, g[1] - o.police * 0.4)))}" font-size="${n2(o.police * 1.15)}" font-weight="700" fill="#6b747b">${esc(sol.nom)}</text>`);
      }
    }

    const r = R3D.rasteriser(m, m.pieces, { cam, ech, ox, oy, largeur: o.largeur, hauteur: o.hauteur, k: res });
    const px = R3D.image(r, m.pieces, { ech, k: res, trait: res >= 1.8 ? 2 : 1 });
    const c = R3D.cadre(r);
    if (c) s.push(`<image x="${n2(c.x / res)}" y="${n2(c.y / res)}" width="${n2(c.l / res)}" height="${n2(c.h / res)}" preserveAspectRatio="none" href="${R3D.encoder(px, r.W, c)}"/>`);
    // tronçon sous un point de la vue (clic à l'écran)
    const choisir = (x, y) => {
      const cx = Math.round(x * res), cy = Math.round(y * res);
      for (let d = 0; d <= 4 * res; d++) for (let j = -d; j <= d; j++) for (const [a, b] of [[cx + j, cy - d], [cx + j, cy + d], [cx - d, cy + j], [cx + d, cy + j]]) {
        if (a < 0 || b < 0 || a >= r.W || b >= r.H) continue;
        const piece = r.pb[b * r.W + a];
        if (piece && m.pieces[piece - 1].t) return m.pieces[piece - 1].t;
      }
      return null;
    };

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
          const ray = k * o.police * 0.9, nb = k ? Math.max(8, Math.round(2 * Math.PI * ray / (o.police * 1.6))) : 1;
          for (let j = 0; j < nb; j++) {
            const ang = -Math.PI / 4 + j / nb * 2 * Math.PI, cx = x + ray * Math.cos(ang), cy = y + ray * Math.sin(ang);
            const b = [cx - w / 2 - 0.15, cy - h / 2 - 0.15, cx + w / 2 + 0.15, cy + h / 2 + 0.15];
            if (libre(b)) { boite = b; bx = cx; by = cy; break; }
          }
        }
        if (!boite) { manques++; continue; }
        poser(boite); poses++;
        const coul = COULEURS[a.rs] || GRIS;
        if (Math.hypot(bx - x, by - y) > o.police * 0.8) lignes.push(`<line x1="${n2(x)}" y1="${n2(y)}" x2="${n2(bx)}" y2="${n2(by)}" stroke="#444" stroke-width="${n2(o.police * 0.05)}"/><circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(o.police * 0.14)}" fill="#222"/>`);
        textes.push(`<g${o.interactif ? ` data-t="${esc(a.id)}"` : ""}><rect x="${n2(bx - w / 2)}" y="${n2(by - h / 2)}" width="${n2(w)}" height="${n2(h)}" rx="${n2(h / 2)}" fill="#fff" stroke="${coul}" stroke-width="${n2(o.police * 0.09)}"/><text x="${n2(bx)}" y="${n2(by + o.police * 0.35)}" font-size="${n2(o.police)}" font-weight="700" text-anchor="middle" fill="#1b1b1b">${esc(a.texte)}</text></g>`);
      }
      s.push(...lignes, ...textes);
    }
    // cotes d'une CTA dessinée : seulement là où l'arête est assez longue à l'écran pour porter son nombre
    for (const c of cotees) {
      if (c.n && dot(c.n, cam.f) > -0.05) continue;
      const a = ecran(c.a), b = ecran(c.b), [x, y] = ecran(c.p), h = o.police, w = c.texte.length * o.police * 0.56;
      const boite = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < w * 1.15 || !libre(boite)) continue;
      poser(boite);
      s.push(`<text x="${n2(x)}" y="${n2(y + h * 0.35)}" font-size="${n2(h)}" text-anchor="middle" fill="#1b1b1b" stroke="#fff" stroke-width="${n2(h * 0.25)}" paint-order="stroke">${c.texte}</text>`);
    }
    const genres = [...new Set(posees.map(q => q.genre).filter(Boolean))];
    return { svg: s.join(""), ids, azimut: o.azimut, reseaux: [...new Set(ancres.map(a => a.rs))], genres, organes: genres.filter(g => P.ORGANES[g] || g === "flexible"),
      nomenclature: posees.map(q => ({ id: q.id, t: q.t, genre: q.genre, niveau: q.niveau, valeurs: q.valeurs })), refus: asm.refus, alertes: asm.alertes, croisements,
      etiquettes: poses, manques, chevauchements: compterChevauchements(boites), echelle: ech, choisir, ecran };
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
    const pastille = (couleur, nom, yl) => {
      s.push(`<rect x="${n2(x)}" y="${yl - 3}" width="6" height="3.6" rx="0.8" fill="${couleur}"/><text x="${n2(x + 7.5)}" y="${yl}" font-size="3.3" fill="#222">${esc(nom)}</text>`);
      x += 12 + nom.length * 1.55;
    };
    for (const r of info.reseaux) pastille(COULEURS[r], NOMS[r], y + 7);
    x = m + 4;
    for (const g of info.organes || []) if (P.ORGANES[g]) pastille(P.ORGANES[g].couleur, P.ORGANES[g].nom, y + 13.5);
    if ((info.organes || []).includes("flexible")) pastille("#8fb8d6", "Flexible", y + 13.5);
    const legende = info.dessin || `Axonométrie du réseau seul${info.grossir > 1 ? ", gaines grossies " + String(info.grossir).replace(".", ",") + " fois" : ""}. Organes à leur encombrement indicatif. Reprise, extraction et rejet sont dessinés sous le soufflage. Les numéros renvoient au tableau des tronçons.`;
    s.push(`<text x="${m + 4}" y="${y + 21}" font-size="2.9" fill="#555">${esc(legende)}</text>`);
    const c = W - m - 146;
    s.push(`<text x="${c}" y="${y + 6}" font-size="4.4" font-weight="700" fill="#222">${esc(info.projet || "Synoptique aéraulique")}</text>`,
      `<text x="${c}" y="${y + 12.5}" font-size="3.8" fill="#222">${esc(info.document || "Synoptique 3D")} : ${esc(info.titre)}</text>`,
      `<text x="${c}" y="${y + 19}" font-size="3.2" fill="#555">${esc([info.phase, info.date, info.indice != null && info.indice !== "" ? "indice " + info.indice : null, info.etabli].filter(Boolean).join(" · "))}</text>`,
      `<text x="${W - m - 3}" y="${y + 19}" font-size="3.6" font-weight="700" text-anchor="end" fill="#222">Planche ${info.n} / ${info.total}</text>`);
    return svgDoc(W, H, s.join(""));
  }

  /* Vue d'une CTA dessinée : son profil vu de face et vu de dessus, aux cotes tracées, avec les piquages posés.
     Rend le contenu de la zone de dessin d'une feuille (404 x 257) et l'échelle retenue. */
  function planCta(reseau, R, n, c) {
    const b = K.boite(c), o = K.centre(c), P = c.profondeur;
    const ech = [10, 20, 25, 50, 100, 200].find(k => (b.x1 - b.x0) / k <= 130 && (b.z1 - b.z0) / k <= 165 && P / k <= 165) || 500;
    const s = [], t = 3.2, f = n2;
    const vue = cx => ({ X: x => cx + (x - o[0]) / ech, Z: z => 130 - (z - o[2]) / ech, Y: y => 130 - y / ech });
    const face = vue(105), dessus = vue(303);
    const rect = (x0, y0, x1, y1, attr) => s.push(`<rect x="${f(Math.min(x0, x1))}" y="${f(Math.min(y0, y1))}" width="${f(Math.abs(x1 - x0))}" height="${f(Math.abs(y1 - y0))}" ${attr}/>`);
    const trait = (x0, y0, x1, y1) => s.push(`<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}" stroke="#222" stroke-width="0.4"/>`);
    const texte = (x, y, mot, ancre = "middle", taille = t, gras = 400) => s.push(`<text x="${f(x)}" y="${f(y)}" font-size="${taille}" font-weight="${gras}" text-anchor="${ancre}" fill="#222">${esc(mot)}</text>`);
    s.push('<g color="#222">');
    for (const p of c.paves) rect(face.X(p.x0), face.Z(p.z0), face.X(p.x1), face.Z(p.z1), 'fill="#eef1f3"');
    for (const q of K.cotes(c)) {
      if (q.face[0] === "x") trait(face.X(q.plan), face.Z(q.a0), face.X(q.plan), face.Z(q.a1));
      else trait(face.X(q.a0), face.Z(q.plan), face.X(q.a1), face.Z(q.plan));
    }
    rect(dessus.X(b.x0), dessus.Y(-P / 2), dessus.X(b.x1), dessus.Y(P / 2), 'fill="#eef1f3" stroke="#222" stroke-width="0.4"');
    // les décrochés du dessus, vus en plan
    for (const x of new Set(K.cotes(c).filter(q => q.face === "z+").flatMap(q => [q.a0, q.a1]))) if (x > b.x0 && x < b.x1) trait(dessus.X(x), dessus.Y(-P / 2), dessus.X(x), dessus.Y(P / 2));
    // cotes du profil, puis largeur et profondeur en plan
    const contour = c.contour;
    if (contour) contour.forEach((a, i) => {
      const q = contour[(i + 1) % contour.length], d = K.dehors(contour, i);
      s.push(K.svgCote([face.X(a[0]), face.Z(a[1])], [face.X(q[0]), face.Z(q[1])], [d[0], -d[1]], String(Math.abs(q[0] - a[0]) + Math.abs(q[1] - a[1])), 11, t));
    });
    s.push(K.svgCote([dessus.X(b.x0), dessus.Y(-P / 2)], [dessus.X(b.x1), dessus.Y(-P / 2)], [0, 1], String(b.x1 - b.x0), 11, t));
    s.push(K.svgCote([dessus.X(b.x1), dessus.Y(-P / 2)], [dessus.X(b.x1), dessus.Y(P / 2)], [1, 0], String(P), 11, t));
    // les piquages posés : de face sur la face regardée, en manchette sur les autres
    for (const rs of Object.keys(c.branches)) {
      const br = c.branches[rs];
      if (!br || !br.face || !br.pos || !COULEURS[rs]) continue;
      const pos = K.surFace(c, br.face, br.pos) || K.milieu(c, br.face);
      const tron = reseau.troncons.find(u => u.de === n.id && u.reseau === rs), sec = tron && R[tron.id] && R[tron.id].section;
      const d = br.forme === "circulaire" && br.d > 0 ? { d: Number(br.d) } : br.forme === "rectangulaire" && br.l > 0 && br.h > 0 ? { l: Number(br.l), h: Number(br.h) } : sec || { d: 355 };
      const l = d.d || d.l, h = d.d || d.h, coul = COULEURS[rs], nom = NOMS[rs] + " " + (d.d ? "Ø" + d.d : d.l + "x" + d.h), axe = br.face[0], sens = br.face[1] === "+" ? 1 : -1;
      const plein = `fill="${coul}" fill-opacity="0.35" stroke="${coul}" stroke-width="0.5"`, cache = `fill="none" stroke="${coul}" stroke-width="0.5" stroke-dasharray="1.6 1.2"`;
      const forme = (x, y, lx, ly, attr) => (d.d ? s.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(l / 2 / ech)}" ${attr}/>`) : rect(x - lx / 2 / ech, y - ly / 2 / ech, x + lx / 2 / ech, y + ly / 2 / ech, attr));
      const S = 150 / ech;   // saillie dessinée d'une manchette
      if (axe === "y") {
        forme(face.X(pos[0]), face.Z(pos[2]), l, h, sens < 0 ? plein : cache);
        texte(face.X(pos[0]), face.Z(pos[2]) + h / 2 / ech + t + 0.5, nom + (sens > 0 ? " (arrière)" : ""));
        const y = dessus.Y(sens * P / 2);
        rect(dessus.X(pos[0]) - l / 2 / ech, y, dessus.X(pos[0]) + l / 2 / ech, y - sens * S, plein);
      } else if (axe === "x") {
        const xf = face.X(pos[0]), xd = dessus.X(pos[0]);
        rect(xf, face.Z(pos[2]) - h / 2 / ech, xf + sens * S, face.Z(pos[2]) + h / 2 / ech, plein);
        texte(xf - sens * 1.5, face.Z(pos[2]) + t * 0.35, nom, sens > 0 ? "end" : "start");
        rect(xd, dessus.Y(pos[1]) - l / 2 / ech, xd + sens * S, dessus.Y(pos[1]) + l / 2 / ech, plein);
      } else {
        const zf = face.Z(pos[2]);
        rect(face.X(pos[0]) - l / 2 / ech, zf, face.X(pos[0]) + l / 2 / ech, zf - sens * S, plein);
        texte(face.X(pos[0]), zf + (sens > 0 ? t + 0.8 : -1.6), nom);
        forme(dessus.X(pos[0]), dessus.Y(pos[1]), l, h, sens > 0 ? plein : cache);
        texte(dessus.X(pos[0]), dessus.Y(pos[1]) + h / 2 / ech + t + 0.5, nom + (sens < 0 ? " (dessous)" : ""));
      }
    }
    s.push("</g>");
    texte(105, 14, "Vue de face", "middle", 4.6, 700);
    texte(303, 14, "Vue de dessus", "middle", 4.6, 700);
    texte(202, 250, `${n.nom || n.id} : ${K.dimensions(c)}. Cotes en millimètres, échelle 1:${ech}.`, "middle", 3.6);
    return { vue: s.join(""), echelle: ech };
  }

  /* Planches : un groupe de réseaux par feuille ; découpé par niveau quand les numéros ne tiennent plus,
     puis par zone. Rend [{ titre, svg, ids, chevauchements }]. */
  function planches(reseau, resultat, o = {}) {
    const max = o.max || 70;
    const R = (resultat && resultat.troncons) || {};
    const etages = (reseau.parametres || {}).etages || [];
    const grossir = o.grossir || 1.5;
    const azimut = o.azimut && o.azimut !== "auto" ? o.azimut : meilleurAzimut(reseau, 404, 257, Math.max(o.ecart || 1, 2));
    const base = { azimut, ecart: o.ecart || 1, largeur: 404, hauteur: 257, police: 2.7, grossir, res: o.res || 8 };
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
    // une feuille de plus par CTA dessinée
    const ctas = listes.length ? reseau.noeuds.filter(n => n.type === "source" && (n.appareil || "cta") === "cta").map(n => ({ n, c: K.lire(n.cta) })).filter(x => x.c) : [];
    const total = listes.length + ctas.length;
    const cartouche = (titre, i) => ({ titre, projet: a.projet || reseau.projet, phase: a.phase, date: a.date, indice: a.indice, etabli: a.etabli, n: i + 1, total });
    const feuilles = listes.map((l, i) => {
      const nb = reseau.troncons.filter(t => R[t.id] && l.opts.reseaux.includes(R[t.id].reseau)).length;
      const vue = rendu(reseau, resultat, { ...base, ...l.opts, sections: l.opts.numeros !== false && (l.opts.etage != null || nb <= 45) });
      return { titre: l.titre, ids: vue.ids, chevauchements: vue.chevauchements, manques: vue.manques || 0, organes: vue.organes,
        svg: feuille(vue.svg, { ...cartouche(l.titre, i), grossir, reseaux: l.reseaux.filter(r => !vue.reseaux || vue.reseaux.includes(r)), organes: vue.organes }) };
    });
    ctas.forEach((x, k) => {
      const titre = "CTA, profil et cotes" + (ctas.length > 1 ? " (" + (x.n.nom || x.n.id) + ")" : ""), p = planCta(reseau, R, x.n, x.c);
      feuilles.push({ titre, ids: [], chevauchements: 0, manques: 0, organes: [],
        svg: feuille(p.vue, { ...cartouche("profil et cotes" + (ctas.length > 1 ? " (" + (x.n.nom || x.n.id) + ")" : ""), listes.length + k), reseaux: Object.keys(COULEURS).filter(r => (x.c.branches[r] || {}).face), dessin: "Vue de la CTA à l'échelle 1:" + p.echelle + ". Trait interrompu : piquage sur une face cachée.", document: "CTA" }) });
    });
    return feuilles;
  }

  const API = { rendu, scene, camera, planches, svgDoc, meilleurAzimut, COULEURS, NOMS, GROUPES };
  if (enNode) module.exports = API;
  else racine.VUE3D = API;
})(typeof window !== "undefined" ? window : this);

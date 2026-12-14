/* Calculette Gaines de ventilation : modèle géométrique du tracé sur plan (cadrage du 2026-12-13,
   docs/trace-sur-plan). Sans DOM : la page, le pilotage par une IA et les tests s'en servent.

   Un réseau "plan" (reseau.plan = 1) garde le format { noeuds, troncons } du moteur, avec :
   - noeuds : x, y en mètres (x vers la droite, y vers le bas, comme à l'écran), etage, hauteur
     (axe de la gaine au-dessus du plancher) ;
   - troncons : pts = sommets intermédiaires d'un tronçon de niveau (les coudes) ; un tronçon dont les
     deux noeuds ne sont pas au même niveau est une colonne.
   La longueur, les coudes et le passage direct des tés se lisent sur le tracé (deriver) ; lonMan et
   coudesMan les remplacent quand l'ingénieur les saisit. */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const EPS = 0.02;            // deux points à moins de 2 cm sont confondus
  const HG = 2.8;              // hauteur d'axe par défaut au-dessus du plancher, m

  const r2 = v => Math.round(v * 100) / 100;
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const unite = (dx, dy, dz = 0) => { const n = Math.hypot(dx, dy, dz); return n < 1e-9 ? null : { x: dx / n, y: dy / n, z: dz / n }; };
  const scalaire = (u, v) => u.x * v.x + u.y * v.y + (u.z || 0) * (v.z || 0);

  const noeud = (r, id) => r.noeuds.find(n => n.id === id);
  const parent = (r, id) => r.troncons.find(t => t.vers === id);
  const enfants = (r, id) => r.troncons.filter(t => t.de === id);
  const niveau = (r, i) => ((r.parametres || {}).etages || [])[i || 0] || { nom: "RDC", altitude: 0 };
  const hauteurAxe = (r, i) => { const h = Number(niveau(r, i).hg); return h > 0 ? h : HG; };
  const altitude = (r, n) => (Number(niveau(r, n.etage).altitude) || 0) + (Number(n.hauteur) || 0);
  const colonne = (r, t) => { const a = noeud(r, t.de), b = noeud(r, t.vers); return !!a && !!b && (a.etage || 0) !== (b.etage || 0); };

  function nouvelId(liste, prefixe) {
    let k = liste.length + 1;
    const pris = new Set(liste.map(x => x.id));
    while (pris.has(prefixe + k)) k++;
    return prefixe + k;
  }
  // Réseau (soufflage, reprise...) d'un tronçon : celui du tronçon qui part du ventilateur
  function reseauDe(r, t) {
    let x = t, k = 0;
    while (x && k++ < 2000) { const n = noeud(r, x.de); if (n && n.type === "source") return x.reseau || "soufflage"; x = parent(r, x.de); }
    return null;
  }

  /* ------------------------------------------------------------------ géométrie d'un tronçon */
  // Points 3D du ventilateur vers la bouche : { x, y, z, etage }
  function chemin(r, t) {
    const a = noeud(r, t.de), b = noeud(r, t.vers);
    if (!a || !b || a.x == null || b.x == null) return [];
    const za = altitude(r, a), zb = altitude(r, b), P = (p, z, etage) => ({ x: p.x, y: p.y, z, etage });
    const pts = [P(a, za, a.etage || 0)];
    if ((a.etage || 0) !== (b.etage || 0)) {
      // colonne : verticale à l'aplomb du départ, puis à l'horizontale au niveau d'arrivée
      if (dist(a, b) > EPS) pts.push(P(a, zb, b.etage || 0));
    } else if (a.type === "source") {
      // au départ d'un ventilateur : la gaine rejoint d'abord sa hauteur, puis court à l'horizontale
      if (Math.abs(zb - za) > EPS) pts.push(P(a, zb, a.etage || 0));
      for (const p of t.pts || []) pts.push(P(p, zb, a.etage || 0));
    } else {
      for (const p of t.pts || []) pts.push(P(p, za, a.etage || 0));
      const d = pts[pts.length - 1];
      if (Math.abs(zb - za) > EPS && dist(d, b) > EPS) pts.push(P(b, za, a.etage || 0));
    }
    pts.push(P(b, zb, b.etage || 0));
    return pts.filter((p, i) => !i || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y, p.z - pts[i - 1].z) > 1e-6);
  }
  function directions(pts) {
    const d = [];
    for (let i = 1; i < pts.length; i++) { const u = unite(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z); if (u) d.push(u); }
    return d;
  }
  // Coude entre deux directions : 0, 45 ou 90 degrés (un retour compte deux coudes à 90)
  function coudeEntre(u, v) {
    const a = Math.acos(Math.max(-1, Math.min(1, scalaire(u, v)))) * 180 / Math.PI;
    if (a < 20) return { c90: 0, c45: 0 };
    if (a < 67.5) return { c90: 0, c45: 1 };
    if (a <= 135) return { c90: 1, c45: 0 };
    return { c90: 2, c45: 0 };
  }
  function mesurer(r, t) {
    const pts = chemin(r, t), d = directions(pts);
    let L = 0, c90 = 0, c45 = 0;
    for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    for (let i = 1; i < d.length; i++) { const c = coudeEntre(d[i - 1], d[i]); c90 += c.c90; c45 += c.c45; }
    // coude au noeud d'origine quand une seule gaine en repart (pied ou tête de colonne, raccord simple)
    const a = noeud(r, t.de), am = a && a.type !== "source" ? parent(r, t.de) : null;
    if (am && d.length && enfants(r, t.de).length === 1) {
      const da = directions(chemin(r, am));
      if (da.length) { const c = coudeEntre(da[da.length - 1], d[0]); c90 += c.c90; c45 += c.c45; }
    }
    return { L, c90, c45 };
  }
  // Sorties d'un noeud : passage direct (dans l'axe de l'arrivée) ou dérivation
  function branches(r, id) {
    const am = parent(r, id), sorties = enfants(r, id);
    if (!am || sorties.length < 2) return null;
    const da = directions(chemin(r, am)), axe = da[da.length - 1];
    let direct = null, meilleur = Math.cos(20 * Math.PI / 180);
    for (const t of sorties) {
      const d = directions(chemin(r, t))[0];
      if (axe && d && scalaire(axe, d) > meilleur) { meilleur = scalaire(axe, d); direct = t.id; }
    }
    return Object.fromEntries(sorties.map(t => [t.id, t.id === direct ? "direct" : "derivation"]));
  }
  // Reporte sur les tronçons ce que dit le tracé : longueur, coudes, passage direct des tés
  function deriver(r) {
    if (!r.plan) return r;
    const coef = Number((r.parametres || {}).coefLongueur) > 0 ? Number(r.parametres.coefLongueur) : 1;
    for (const t of r.troncons) {
      const m = mesurer(r, t);
      t.longueur = t.lonMan != null ? t.lonMan : r2(m.L * coef);
      const c = t.coudesMan || m;
      if (c.c90) t.coudes90 = c.c90; else delete t.coudes90;
      if (c.c45) t.coudes45 = c.c45; else delete t.coudes45;
      delete t.branche;
    }
    for (const n of r.noeuds) {
      const b = branches(r, n.id);
      // brancheMan : passage direct retenu à la mise au plan d'un réseau saisi sans géométrie
      if (b) for (const t of enfants(r, n.id)) t.branche = t.brancheMan || b[t.id];
    }
    return r;
  }

  /* ------------------------------------------------------------------ accroches */
  // Direction ramenée à un multiple de 45 degrés, longueur au pas
  function accrocher(depuis, vers, pas = 0.05, libre = false) {
    let dx = vers.x - depuis.x, dy = vers.y - depuis.y, L = Math.hypot(dx, dy);
    if (L < 1e-9) return { x: depuis.x, y: depuis.y };
    const ang = libre ? Math.atan2(dy, dx) : Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
    if (!libre) L = dx * Math.cos(ang) + dy * Math.sin(ang);
    if (pas > 0) L = Math.round(L / pas) * pas;
    return { x: depuis.x + L * Math.cos(ang), y: depuis.y + L * Math.sin(ang) };
  }
  // Point le plus proche sur les gaines d'un niveau : { t, i (segment), p, d, s, l }
  function segmentProche(r, etage, p, filtre) {
    let best = null;
    for (const t of r.troncons) {
      if (colonne(r, t) || (noeud(r, t.de).etage || 0) !== etage || (filtre && !filtre(t))) continue;
      const c = chemin(r, t);
      for (let i = 1; i < c.length; i++) {
        const a = c[i - 1], b = c[i], l = dist(a, b);
        if (l < 1e-6) continue;
        const s = Math.max(0, Math.min(l, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l));
        const q = { x: a.x + (b.x - a.x) * s / l, y: a.y + (b.y - a.y) * s / l };
        const d = dist(p, q);
        if (!best || d < best.d) best = { t, i, p: q, d, s, l, a, b };
      }
    }
    return best;
  }
  function noeudProche(r, etage, p, rayon, filtre) {
    let best = null;
    for (const n of r.noeuds) {
      if ((n.etage || 0) !== etage || (filtre && !filtre(n))) continue;
      const d = dist(p, n);
      if (d <= rayon && (!best || d < best.d)) best = { n, d };
    }
    return best ? best.n : null;
  }

  /* ------------------------------------------------------------------ opérations sur le réseau */
  const COPIES = ["forme", "d", "l", "h", "hauteurMax", "ambiance", "critere", "materiau", "rayon"];

  // Pose un noeud au point p d'un tronçon de niveau (sur son segment i) et rend son id
  function couper(r, tid, p, i) {
    const t = r.troncons.find(x => x.id === tid);
    if (!t || colonne(r, t)) return null;
    const a = noeud(r, t.de), b = noeud(r, t.vers), c = chemin(r, t);
    if (dist(p, a) < 0.05) return a.id;
    if (dist(p, b) < 0.05) return b.id;
    if (i == null) {
      let md = Infinity;
      for (let k = 1; k < c.length; k++) {
        const u = c[k - 1], v = c[k], l = dist(u, v);
        if (l < 1e-6) continue;
        const s = Math.max(0, Math.min(l, ((p.x - u.x) * (v.x - u.x) + (p.y - u.y) * (v.y - u.y)) / l));
        const d = Math.hypot(u.x + (v.x - u.x) * s / l - p.x, u.y + (v.y - u.y) * s / l - p.y);
        if (d < md) { md = d; i = k; }
      }
    }
    const id = nouvelId(r.noeuds, "N"), n = { id, type: "noeud", etage: a.etage || 0, hauteur: (a.type === "source" ? b.hauteur : a.hauteur) || 0, x: r2(p.x), y: r2(p.y) };
    r.noeuds.push(n);
    const sommets = c.slice(1, -1).map(q => ({ x: q.x, y: q.y }));
    const utile = q => dist(q, n) > 0.05 && dist(q, a) > EPS && dist(q, b) > EPS;
    const avant = sommets.slice(0, i - 1).filter(utile), apres = sommets.slice(i - 1).filter(utile);
    const t2 = { id: nouvelId(r.troncons, "T"), de: id, vers: t.vers };
    for (const k of COPIES) if (t[k] != null) t2[k] = t[k];
    if (t.lonMan != null) {
      const total = mesurer(r, t).L;
      let avantL = 0;
      for (let k = 1; k < i; k++) avantL += dist(c[k - 1], c[k]);
      avantL += dist(c[i - 1], p);
      const part = total > 0 ? avantL / total : 0.5;
      t2.lonMan = r2(t.lonMan * (1 - part)); t.lonMan = r2(t.lonMan - t2.lonMan);
    }
    t.vers = id;
    t.pts = avant; t2.pts = apres;
    r.troncons.splice(r.troncons.indexOf(t) + 1, 0, t2);
    return id;
  }

  // Retire les sommets confondus ou alignés d'un tronçon
  function simplifier(r, t) {
    if (colonne(r, t)) { delete t.pts; return; }
    const a = noeud(r, t.de), b = noeud(r, t.vers), pts = [a, ...(t.pts || []), b];
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const p = out[out.length - 1], q = pts[i], s = pts[i + 1];
      const u = unite(q.x - p.x, q.y - p.y), v = unite(s.x - q.x, s.y - q.y);
      if (!u || dist(p, q) < EPS) continue;
      if (v && scalaire(u, v) > 0.9999) continue;
      out.push(q);
    }
    t.pts = out.slice(1).map(q => ({ x: r2(q.x), y: r2(q.y) }));
    if (t.pts.length && dist(t.pts[t.pts.length - 1], b) < EPS) t.pts.pop();
  }

  const boutLibre = (r, n) => n.type === "noeud" && !!parent(r, n.id) && !enfants(r, n.id).length;

  // Trace depuis le noeud "depuis" par les points donnés ; rend { noeud, troncon } de l'arrivée
  function tracer(r, depuis, points, o = {}) {
    const a = noeud(r, depuis);
    if (!a || !points.length || a.type === "groupe") return null;
    const fin = points[points.length - 1], milieu = points.slice(0, -1).map(p => ({ x: r2(p.x), y: r2(p.y) }));
    if (boutLibre(r, a) && !colonne(r, parent(r, a.id))) {
      const t = parent(r, a.id);
      t.pts = [...(t.pts || []), { x: a.x, y: a.y }, ...milieu];
      a.x = r2(fin.x); a.y = r2(fin.y);
      simplifier(r, t);
      return { noeud: a, troncon: t };
    }
    const n = { id: nouvelId(r.noeuds, "N"), type: "noeud", etage: a.etage || 0, hauteur: a.type === "source" ? hauteurAxe(r, a.etage) : a.hauteur || 0, x: r2(fin.x), y: r2(fin.y) };
    r.noeuds.push(n);
    const t = { id: nouvelId(r.troncons, "T"), de: a.id, vers: n.id, pts: milieu };
    if (a.type === "source") t.reseau = o.reseau || "soufflage";
    r.troncons.push(t);
    simplifier(r, t);
    return { noeud: n, troncon: t };
  }

  // Colonne d'un niveau vers le voisin (sens +1 ou -1) depuis un noeud ; rend le noeud d'arrivée
  function monter(r, id, sens, o = {}) {
    const a = noeud(r, id), etages = r.parametres.etages;
    if (!a || a.type === "groupe") return null;
    const e = (a.etage || 0) + sens;
    if (e < 0 || e >= etages.length) return null;
    const am = a.type === "source" ? null : parent(r, id);
    if (am && colonne(r, am) && (noeud(r, am.de).etage || 0) === e) return noeud(r, am.de);
    const deja = enfants(r, id).find(t => (noeud(r, t.vers).etage || 0) === e && (a.type !== "source" || reseauDe(r, t) === o.reseau));
    if (deja) return noeud(r, deja.vers);
    const n = { id: nouvelId(r.noeuds, "N"), type: "noeud", etage: e, hauteur: hauteurAxe(r, e), x: a.x, y: a.y };
    r.noeuds.push(n);
    const t = { id: nouvelId(r.troncons, "T"), de: id, vers: n.id };
    if (a.type === "source") t.reseau = o.reseau || "soufflage";
    r.troncons.push(t);
    return n;
  }

  // Bouche posée en p : l'antenne se tire seule, d'équerre, depuis la gaine la plus proche du réseau actif
  function poserBouche(r, etage, p, o = {}) {
    const rs = o.reseau || "soufflage", src = o.source ? noeud(r, o.source) : null;
    const actif = t => reseauDe(r, t) === rs && (!src || sourceDe(r, t.vers) === src);
    const cand = [];
    // jonction à coude : on part du point q dans l'axe u de la gaine, puis d'équerre jusqu'à la bouche
    const coude = (q, u) => {
      const s = (p.x - q.x) * u.x + (p.y - q.y) * u.y, c = { x: q.x + u.x * s, y: q.y + u.y * s };
      const travers = dist(c, p);
      return { d: Math.abs(s) + travers, pts: s > 0.1 && travers > 0.1 ? [c, p] : [p], recul: s < -0.1 };
    };
    for (const t of r.troncons) {
      if (colonne(r, t) || (noeud(r, t.de).etage || 0) !== etage || !actif(t)) continue;
      const c = chemin(r, t), fin = noeud(r, t.vers), libre = boutLibre(r, fin);
      for (let i = 1; i < c.length; i++) {
        const a = c[i - 1], b = c[i], l = dist(a, b);
        if (l < 1e-6) continue;
        const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }, s = (p.x - a.x) * u.x + (p.y - a.y) * u.y;
        const q = { x: a.x + u.x * s, y: a.y + u.y * s };
        if (s > 0.1 && s < l - 0.1 && dist(q, p) > 0.1) cand.push({ d: dist(q, p), t: t.id, i, q, pts: [p] });
        // près d'un bout libre : la gaine s'arrête là et tourne vers la bouche, sans laisser de bout borgne
        if (i === c.length - 1 && libre && s > 0.3 && s < l - 0.1 && l - s <= 1.5 && dist(q, p) > 0.1) cand.push({ d: dist(q, p) - 0.002, n: fin.id, recul: q, pts: [p] });
        if (i === c.length - 1 && libre) { const k = coude(b, u); if (!k.recul) cand.push({ d: k.d - 0.001, n: fin.id, pts: k.pts }); }
      }
    }
    for (const n of r.noeuds) {
      if ((n.etage || 0) !== etage || n.type !== "noeud") continue;
      const am = parent(r, n.id);
      if (am && colonne(r, am) && actif(am) && !enfants(r, n.id).length) {
        const d = Math.abs(p.x - n.x) + Math.abs(p.y - n.y);
        const c = Math.abs(p.x - n.x) > Math.abs(p.y - n.y) ? { x: p.x, y: n.y } : { x: n.x, y: p.y };
        cand.push({ d, n: n.id, pts: dist(c, n) > 0.1 && dist(c, p) > 0.1 ? [c, p] : [p] });
      }
    }
    if (!cand.length && src && (src.etage || 0) === etage) {
      const c = Math.abs(p.x - src.x) > Math.abs(p.y - src.y) ? { x: p.x, y: src.y } : { x: src.x, y: p.y };
      cand.push({ d: dist(src, p), n: src.id, pts: dist(c, src) > 0.1 && dist(c, p) > 0.1 ? [c, p] : [p] });
    }
    if (!cand.length) return null;
    const best = cand.reduce((m, x) => (x.d < m.d ? x : m));
    if (best.recul) { const n = noeud(r, best.n); n.x = r2(best.recul.x); n.y = r2(best.recul.y); }
    const depuis = best.n || couper(r, best.t, best.q, best.i);
    const res = tracer(r, depuis, best.pts, { reseau: rs });
    if (!res) return null;
    enBouche(res.noeud, o);
    return res;
  }
  function enBouche(n, o = {}) {
    n.type = "groupe"; n.seul = true;
    if (o.debit > 0) n.debit = o.debit;
    if (o.nom) n.nom = o.nom;
    return n;
  }
  function sourceDe(r, id) {
    let x = parent(r, id), k = 0;
    while (x && k++ < 2000) { const n = noeud(r, x.de); if (n && n.type === "source") return n; x = parent(r, x.de); }
    return noeud(r, id) && noeud(r, id).type === "source" ? noeud(r, id) : null;
  }

  // Noeuds du sous-arbre (noeud compris)
  function sousArbre(r, id) {
    const out = new Set([id]), pile = [id];
    while (pile.length) for (const t of enfants(r, pile.pop())) if (!out.has(t.vers)) { out.add(t.vers); pile.push(t.vers); }
    return out;
  }
  // Recoud les deux tronçons d'un noeud devenu inutile
  function fusionner(r, id) {
    const n = noeud(r, id);
    if (!n || n.type !== "noeud" || n.logement || n.nom) return false;
    const am = parent(r, id), av = enfants(r, id);
    if (!am || av.length !== 1 || colonne(r, am) || colonne(r, av[0])) return false;
    const t = av[0];
    if (COPIES.some(k => (am[k] ?? null) !== (t[k] ?? null)) || t.piquage != null || (t.accessoires || []).length) return false;
    if (am.lonMan != null || t.lonMan != null) {
      if (am.lonMan == null) am.lonMan = r2(mesurer(r, am).L);
      am.lonMan = r2(am.lonMan + (t.lonMan != null ? t.lonMan : mesurer(r, t).L));
    }
    if (am.coudesMan || t.coudesMan) { const a = am.coudesMan || mesurer(r, am), b = t.coudesMan || mesurer(r, t); am.coudesMan = { c90: a.c90 + b.c90, c45: a.c45 + b.c45 }; }
    am.pts = [...(am.pts || []), { x: n.x, y: n.y }, ...(t.pts || [])];
    am.vers = t.vers;
    r.troncons.splice(r.troncons.indexOf(t), 1);
    r.noeuds.splice(r.noeuds.indexOf(n), 1);
    simplifier(r, am);
    return true;
  }
  // Supprime un tronçon (avec ce qu'il alimente) ou un noeud ; rend le nombre d'éléments retirés
  function supprimer(r, sel) {
    let racineId = null, amont = null;
    if (sel.type === "troncon") { const t = r.troncons.find(x => x.id === sel.id); if (!t) return 0; racineId = t.vers; amont = t.de; }
    else { const n = noeud(r, sel.id); if (!n) return 0; racineId = n.id; const t = parent(r, n.id); amont = t ? t.de : null; }
    const ids = sousArbre(r, racineId);
    r.noeuds = r.noeuds.filter(n => !ids.has(n.id));
    r.troncons = r.troncons.filter(t => !ids.has(t.de) && !ids.has(t.vers));
    let a = amont;
    // un bout de colonne ou d'antenne resté sans suite s'efface aussi
    while (a) {
      const n = noeud(r, a), t = n && parent(r, a);
      if (!n || n.type !== "noeud" || !t || enfants(r, a).length || !colonne(r, t)) break;
      r.noeuds = r.noeuds.filter(x => x !== n); r.troncons = r.troncons.filter(x => x !== t); a = t.de;
    }
    if (a) fusionner(r, a);
    return ids.size;
  }

  /* ------------------------------------------------------------------ déplacements */
  // Noeuds empilés avec celui-ci par des colonnes (ils bougent ensemble)
  function pile(r, id) {
    const out = new Set([id]);
    let ajoute = true;
    while (ajoute) {
      ajoute = false;
      for (const t of r.troncons) {
        if (!colonne(r, t)) continue;
        const a = noeud(r, t.de), b = noeud(r, t.vers);
        if (dist(a, b) > EPS) continue;
        if (out.has(t.de) !== out.has(t.vers)) { out.add(t.de); out.add(t.vers); ajoute = true; }
      }
    }
    return [...out].map(i => noeud(r, i));
  }
  // Déplace un noeud en gardant les angles des segments voisins
  function deplacerNoeud(r, id, p) {
    const n0 = noeud(r, id);
    if (!n0) return;
    const dx = p.x - n0.x, dy = p.y - n0.y;
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return;
    const liste = pile(r, id), ids = new Set(liste.map(n => n.id));
    for (const t of r.troncons) {
      if (colonne(r, t)) continue;
      for (const bout of ["de", "vers"]) {
        if (!ids.has(t[bout])) continue;
        const n = noeud(r, t[bout]), autre = noeud(r, t[bout === "de" ? "vers" : "de"]);
        const pts = t.pts || (t.pts = []);
        const i = bout === "de" ? 0 : pts.length - 1;
        const v = pts.length ? pts[i] : autre;
        const nx = n.x + dx, ny = n.y + dy;
        const horizontal = Math.abs(v.y - n.y) < EPS, vertical = Math.abs(v.x - n.x) < EPS;
        if (pts.length) { if (horizontal) v.y = r2(ny); else if (vertical) v.x = r2(nx); }
        else if (!ids.has(autre.id)) {
          // pas de sommet à déplacer : on crée un coude pour rester d'équerre
          if (horizontal && Math.abs(dy) > EPS) pts.push({ x: r2(autre.x), y: r2(ny) });
          else if (vertical && Math.abs(dx) > EPS) pts.push({ x: r2(nx), y: r2(autre.y) });
        }
      }
    }
    for (const n of liste) { n.x = r2(n.x + dx); n.y = r2(n.y + dy); }
    for (const t of r.troncons) if (ids.has(t.de) || ids.has(t.vers)) simplifier(r, t);
  }
  // Déplace le segment i d'un tronçon perpendiculairement à lui-même
  function deplacerSegment(r, tid, i, delta) {
    const t = r.troncons.find(x => x.id === tid);
    if (!t || colonne(r, t)) return;
    const c = chemin(r, t);
    if (i < 1 || i >= c.length) return;
    const u = unite(c[i].x - c[i - 1].x, c[i].y - c[i - 1].y);
    if (!u) return;
    const k = delta.x * -u.y + delta.y * u.x, d = { x: -u.y * k, y: u.x * k };
    if (Math.abs(d.x) < 1e-9 && Math.abs(d.y) < 1e-9) return;
    const a = noeud(r, t.de), b = noeud(r, t.vers);
    const pts = t.pts || (t.pts = []);
    // le ventilateur ne bouge pas avec un segment : on le double d'un sommet
    if (i === 1 && a.type === "source") { pts.unshift({ x: a.x, y: a.y }); i++; }
    const p0 = i >= 2 ? pts[i - 2] : null, p1 = i <= pts.length ? pts[i - 1] : null;
    if (p0) { p0.x = r2(p0.x + d.x); p0.y = r2(p0.y + d.y); }
    if (p1) { p1.x = r2(p1.x + d.x); p1.y = r2(p1.y + d.y); }
    if (!p0) deplacerNoeud(r, a.id, { x: a.x + d.x, y: a.y + d.y });
    if (!p1) deplacerNoeud(r, b.id, { x: b.x + d.x, y: b.y + d.y });
    simplifier(r, t);
  }

  /* ------------------------------------------------------------------ numérotation */
  // T1, T2... du ventilateur vers les bouches, branche par branche ; rend { ancien: nouveau }
  function numeroter(r) {
    const ordre = [], vus = new Set();
    const rang = t => (t.branche === "direct" ? 0 : 1);
    const RESEAUX = ["air_neuf", "soufflage", "reprise", "extraction", "rejet"];
    const visiter = t => {
      if (vus.has(t.id)) return;
      vus.add(t.id); ordre.push(t);
      enfants(r, t.vers).sort((a, b) => rang(a) - rang(b)).forEach(visiter);
    };
    for (const s of r.noeuds.filter(n => n.type === "source"))
      enfants(r, s.id).sort((a, b) => RESEAUX.indexOf(a.reseau) - RESEAUX.indexOf(b.reseau)).forEach(visiter);
    for (const t of r.troncons) if (!vus.has(t.id)) ordre.push(t);
    const corr = {};
    ordre.forEach((t, i) => { corr[t.id] = "T" + (i + 1); });
    for (const t of ordre) t.id = corr[t.id];
    r.troncons = ordre;
    return corr;
  }

  /* ------------------------------------------------------------------ mise au plan d'un réseau sans plan */
  // Réseau saisi sur l'ancien synoptique, lu dans un fichier ou écrit par une IA : placé sur une feuille sans fond.
  // Directions reprises des positions quand il y en a, longueurs en mètres prises des longueurs saisies.
  function mettreAuPlan(r) {
    if (r.plan) return r;
    const synoptique = r.trace != null || r.noeuds.some(n => n.x != null);
    const orig = Object.fromEntries(r.noeuds.map(n => [n.id, { x: n.x, y: n.y }]));
    const debits = {};
    const debitAval = id => {
      if (debits[id] != null) return debits[id];
      debits[id] = 0;
      const n = noeud(r, id);
      let q = n && n.type === "groupe" ? (Number(n.debit) || 0) * (Number(n.nombre) || 1) : 0;
      for (const t of enfants(r, id)) q += debitAval(t.vers);
      return (debits[id] = q);
    };
    const octant = (dx, dy) => { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 2)) * Math.PI / 2; return { x: Math.round(Math.cos(a)), y: Math.round(Math.sin(a)) }; };
    // passage direct des tés, comme le moteur le lisait avant la mise au plan : sur les anciennes positions,
    // sinon la branche saisie, sinon la branche de plus fort débit
    const direct = {};
    for (const n of r.noeuds) {
      const am = parent(r, n.id), sorties = enfants(r, n.id);
      if (!am || !sorties.length) continue;
      const a = orig[am.de], c = orig[n.id];
      for (const t of sorties) {
        const b = orig[t.vers];
        if (a.x != null && c.x != null && b.x != null) direct[t.id] = Math.sign(c.x - a.x) === Math.sign(b.x - c.x) && Math.sign(c.y - a.y) === Math.sign(b.y - c.y);
        else if (sorties.some(u => u.branche === "direct" || u.branche === "derivation")) direct[t.id] = t.branche === "direct";
        else direct[t.id] = sorties.every(u => u === t || debitAval(t.vers) >= debitAval(u.vers) - 1e-9);
      }
    }
    let decalage = 0;
    const places = new Set();
    for (const s of r.noeuds.filter(n => n.type === "source")) {
      s.x = decalage; s.y = 0; places.add(s.id);
      const departs = enfants(r, s.id);
      const file = departs.map((t, i) => ({ t, dir: null, i }));
      const CAPS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
      let xmax = decalage;
      while (file.length) {
        const { t, dir, i } = file.shift();
        if (places.has(t.vers)) continue;
        places.add(t.vers);
        const a = noeud(r, t.de), b = noeud(r, t.vers);
        const L = Number(t.longueur) > 0 ? Number(t.longueur) : 3;
        let u = dir;
        const oa = orig[a.id], ob = orig[b.id];
        const vertical = (a.etage || 0) !== (b.etage || 0);
        if (!vertical) {
          if (synoptique && oa.x != null && ob.x != null && (oa.x !== ob.x || oa.y !== ob.y)) u = octant(ob.x - oa.x, ob.y - oa.y);
          else if (!u) u = CAPS[i % 4];
        }
        if (vertical) { b.x = a.x; b.y = a.y; }
        else { b.x = r2(a.x + u.x * L); b.y = r2(a.y + u.y * L); }
        xmax = Math.max(xmax, b.x);
        let k = 0;
        for (const e of enfants(r, b.id)) {
          const droit = direct[e.id] || enfants(r, b.id).length === 1;
          const base = u || dir || CAPS[0];
          file.push({ t: e, dir: droit ? base : (k++ % 2 ? { x: base.y, y: -base.x } : { x: -base.y, y: base.x }), i: k });
        }
      }
      decalage = r2(xmax + 8);
    }
    for (const n of r.noeuds) {
      if (!places.has(n.id)) { n.x = decalage; n.y = 0; decalage += 2; }
      if (n.hauteur == null) n.hauteur = n.type === "source" ? 0.6 : hauteurAxe(r, n.etage);
      delete n.seul;
      if (n.type === "groupe") n.seul = true;
    }
    for (const t of r.troncons) {
      t.lonMan = Number(t.longueur) || 0;
      t.coudesMan = { c90: Number(t.coudes90) || 0, c45: Number(t.coudes45) || 0 };
      t.pts = [];
      delete t.brancheMan;
      if (direct[t.id] !== undefined) t.branche = direct[t.id] ? "direct" : "derivation"; else delete t.branche;
    }
    r.plan = 1;
    delete r.trace;
    // le passage direct retenu à la mise au plan prime sur la géométrie reconstituée
    for (const t of r.troncons) if (t.branche) t.brancheMan = t.branche;
    return deriver(r);
  }

  const API = { EPS, HG, noeud, parent, enfants, reseauDe, sourceDe, altitude, hauteurAxe, colonne, chemin, directions, mesurer, branches,
    deriver, accrocher, segmentProche, noeudProche, boutLibre, couper, simplifier, tracer, monter, poserBouche, enBouche,
    sousArbre, fusionner, supprimer, pile, deplacerNoeud, deplacerSegment, numeroter, mettreAuPlan, nouvelId };
  if (enNode) module.exports = API;
  else racine.TRACE = API;
})(typeof window !== "undefined" ? window : this);

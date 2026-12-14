/* Calculette Gaines de ventilation : le réseau assemblé à partir de la bible des raccords (src/catalogue.js).
   On part du ventilateur et on pose les pièces bout à bout, chacune à ses cotes. La gaine s'allonge quand
   une pièce ne rentre pas dans la longueur tracée ; une pièce ne se déforme jamais. Ce module ne dessine
   rien : il rend la liste des pièces posées, avec leur repère et leurs raccordements. Sans DOM. */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const T = enNode ? require("./trace.js") : racine.TRACE;
  const P = enNode ? require("./pieces3d.js") : racine.PIECES3D;
  const C = enNode ? require("./catalogue.js") : racine.CATALOGUE;
  const K = enNode ? require("./cta.js") : racine.CTA;
  const { add, sub, mul, dot, cross, norme, unit, Z } = P;

  const MINI = 0.2;   // partie droite minimale entre deux raccords, m ; et au moins une fois le diamètre ou la largeur

  /* ------------------------------------------------------------------ sections, en millimètres */
  const rond = s => s.d != null;
  const enSection = s => (!s ? { d: 100 } : s.d ? { d: s.d } : { l: s.l, h: s.h });
  const meme = (a, b) => rond(a) === rond(b) && (rond(a) ? a.d === b.d : a.l === b.l && a.h === b.h);
  const aire = s => (rond(s) ? Math.PI / 4 * s.d * s.d : s.l * s.h);
  const hydraulique = s => (rond(s) ? s.d : 2 * s.l * s.h / (s.l + s.h));
  const standard = d => C.DIAMETRES.find(x => x >= d - 0.5) || C.DIAMETRES[C.DIAMETRES.length - 1];
  const rondDe = s => (rond(s) ? s : { d: standard(hydraulique(s)) });
  const droiteMini = (ctx, sec) => Math.max(MINI, (rond(sec) ? sec.d : sec.l) / 1000) * ctx.g;
  // axe horizontal en travers d'une direction horizontale : la largeur d'un rectangulaire posé à plat
  const aPlat = v => { const k = cross(Z, v); return norme(k) > 1e-6 ? net(unit(k)) : [1, 0, 0]; };

  /* ------------------------------------------------------------------ repères */
  // Rotation de v autour de l'axe unitaire k (Rodrigues)
  const tourner = (v, k, a) => add(add(mul(v, Math.cos(a)), cross(k, v), Math.sin(a)), k, dot(k, v) * (1 - Math.cos(a)));
  const net = v => v.map(x => (Math.abs(x) < 1e-9 ? 0 : x));
  const angleEntre = (u, v) => Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180 / Math.PI;
  // cur : { p: position en m, u: sens de l'air, s: axe de la largeur, sec: section en mm }
  const copie = c => ({ p: c.p, u: c.u, s: c.s, sec: c.sec });
  const haut = c => cross(c.u, c.s);

  /* Orientation dominante du tracé, à 45° près : un bâtiment de biais garde ses angles droits */
  function orientation(segs) {
    let x = 0, y = 0;
    for (const s of segs) for (let i = 1; i < s.pts.length; i++) {
      const d = sub(s.pts[i], s.pts[i - 1]), l = Math.hypot(d[0], d[1]), a = 8 * Math.atan2(d[1], d[0]);
      x += l * Math.cos(a); y += l * Math.sin(a);
    }
    return Math.hypot(x, y) > 0 ? Math.atan2(y, x) / 8 : 0;
  }
  /* Tronçon tracé ramené à des parties droites à 45° près (horizontales) ou verticales ; un décroché de
     moins de 30 cm est absorbé. Chaque partie garde le point tracé qu'elle vise : la pose ne dérive pas. */
  function jambes(pts, repere = 0) {
    const out = [], net_ = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = net_[net_.length - 1], b = pts[i], c = pts[i + 1];
      if (norme(sub(b, a)) < 1e-4) continue;
      if (c && norme(sub(c, b)) > 1e-4 && dot(unit(sub(b, a)), unit(sub(c, b))) > 0.999) continue;
      net_.push(b);
    }
    if (net_.length < 2) net_.push(pts[pts.length - 1]);
    pts = net_;
    for (let i = 1; i < pts.length; i++) {
      const d = sub(pts[i], pts[i - 1]);
      if (norme(d) < 1e-4) continue;
      let dir, len;
      if (Math.abs(d[2]) > Math.hypot(d[0], d[1])) { dir = [0, 0, Math.sign(d[2])]; len = Math.abs(d[2]); }
      else {
        const a = repere + Math.round((Math.atan2(d[1], d[0]) - repere) / (Math.PI / 4)) * Math.PI / 4;
        dir = net([Math.cos(a), Math.sin(a), 0]); len = Math.hypot(d[0], d[1]);
        if (len < 0.3) continue;
      }
      const der = out[out.length - 1];
      if (der && dot(der.dir, dir) > 0.99) { der.len += len; der.fin = pts[i]; } else out.push({ dir, len, fin: pts[i] });
    }
    if (out.length) return out;
    // tronçon tout entier plus court que 30 cm : absorbé, sans coude ; sa direction ne sert qu'à choisir le côté d'un piquage
    const d = sub(pts[pts.length - 1], pts[0]);
    const a = repere + Math.round((Math.atan2(d[1], d[0]) - repere) / (Math.PI / 4)) * Math.PI / 4;
    const dir = Math.abs(d[2]) > Math.hypot(d[0], d[1]) ? [0, 0, Math.sign(d[2])] : net([Math.cos(a), Math.sin(a), 0]);
    return [{ dir, len: norme(d), fin: pts[pts.length - 1], court: true }];
  }

  /* ------------------------------------------------------------------ pose d'une pièce */
  /* Pose la pièce id : son raccordement numéro "entree" vient sur le point q, ses axes locaux sur X (et Y
     donné, Z = X x Y). Rend ses raccordements en mètres. "ctx.essai" : on calcule sans rien enregistrer. */
  function poser(ctx, id, valeurs, q, X, Y, entree = 0, genre) {
    const x = C.piece(id, valeurs), g = ctx.g / 1000, Zl = cross(X, Y);
    if (x.niveau === "refusée") { if (!ctx.essai) ctx.refus.push({ id, valeurs, t: ctx.t, motifs: x.messages }); return null; }
    const tourne = v => add(add(mul(X, v[0]), Y, v[1]), Zl, v[2]);
    const local = v => mul(tourne(v), g * 1000);
    const O = sub(q, x.ports.length ? local(x.ports[entree].pos) : [0, 0, 0]);
    const ports = x.ports.map(o => ({ p: add(O, local(o.pos)), dir: net(unit(tourne(o.dir))), section: o.section }));
    if (!ctx.essai) ctx.pieces.push({ id, valeurs: x.p, O, X, Y, Z: Zl, t: ctx.t, rs: ctx.rs, genre, ports, niveau: x.niveau, noeuds: ctx.noeuds, lies: ctx.absorbes ? [...(ctx.lies || []), ...ctx.absorbes] : ctx.lies });
    return { O, ports };
  }
  // Longueur entre le point de croisement et le raccordement numéro i d'une pièce, m
  const cote = (ctx, id, valeurs, i = 0) => { const x = C.piece(id, valeurs); return x.ports.length ? norme(x.ports[i].pos) * ctx.g : 0; };

  /* Une seule pièce de transformation de la section courante vers la section "vers" */
  function piecesTransfo(a, b) {
    if (rond(a) && rond(b)) return { id: "transfo_circ", v: { d1: Math.max(a.d, b.d), d2: Math.min(a.d, b.d), angle: 30 }, inverse: a.d < b.d };
    if (!rond(a) && !rond(b)) return { id: "transfo_rect", v: { a: a.l, b: a.h, c: b.l, d: b.h, angle: 30 }, inverse: false };
    const r = rond(a) ? b : a, c = rond(a) ? a : b;
    return { id: "transfo_rect_circ", v: { a: r.l, b: r.h, d2: c.d, angle: 30 }, inverse: rond(a) };
  }
  const longueurTransfo = (ctx, a, b) => { if (meme(a, b)) return 0; const k = piecesTransfo(a, b); return cote(ctx, k.id, k.v, 0) + cote(ctx, k.id, k.v, 1); };
  function transition(ctx, cur, vers, deport = 0) {
    if (meme(cur.sec, vers) && !deport) return;
    if (rond(cur.sec) && !rond(vers) && Math.abs(cur.u[2]) < 0.7) cur.s = aPlat(cur.u);
    const k = piecesTransfo(cur.sec, vers), e = k.inverse ? 1 : 0;
    if (deport) k.v.dy = k.inverse ? -deport : deport;   // le déport se donne dans le sens de l'air
    const x = poser(ctx, k.id, k.v, cur.p, k.inverse ? mul(cur.u, -1) : cur.u, cur.s, e, "transformation");
    if (x) cur.p = x.ports[1 - e].p;
    cur.sec = vers;
  }

  /* Coude vers la direction v (45 ou 90°) */
  function piecesCoude(cur, v, sec = cur.sec) {
    const angle = Math.round(angleEntre(cur.u, v) / 45) * 45, e = unit(sub(v, mul(cur.u, dot(cur.u, v))));
    if (rond(sec)) return { id: "coude_circ", v: { d: sec.d, angle }, angle, e };
    const dansLePlan = Math.abs(dot(cur.s, e)) > 0.7;   // le côté qui tourne est la largeur, sinon la hauteur
    return { id: "coude_rect", v: { a: dansLePlan ? sec.l : sec.h, b: dansLePlan ? sec.h : sec.l, angle }, angle, e };
  }
  const cintrage = d => { const r = 1.5 * d / 1000; return angle => r * angle * Math.PI / 180; };
  const longueurCoude = (ctx, cur, v, sec) => {
    if (dot(cur.u, v) > 0.99) return 0;
    const k = piecesCoude(cur, v, sec);
    return ctx.souple ? 1.5 * rondDe(sec || cur.sec).d / 1000 * ctx.g * Math.tan(k.angle * Math.PI / 360) : cote(ctx, k.id, k.v, 0);
  };
  function coude(ctx, cur, v, but) {
    if (dot(cur.u, v) > 0.99) return;
    const angle = angleEntre(cur.u, v);
    if (angle > 100) {   // retour ou 135° : en deux coudes
      const perp = sub(v, mul(cur.u, dot(cur.u, v)));
      // demi-tour : il se fait à plat, du côté où se trouve la suite du tracé
      let w = norme(perp) > 0.2 ? net(unit(perp)) : null;
      if (!w) { w = Math.abs(cur.u[2]) < 0.7 ? net(unit(cross(Z, cur.u))) : cur.s; if (but && dot(w, but) < 0) w = mul(w, -1); }
      coude(ctx, cur, w); droit(ctx, cur, droiteMini(ctx, cur.sec)); coude(ctx, cur, v);
      return;
    }
    const k = piecesCoude(cur, v);
    // un flexible se cintre dans le plan x, z de la pièce : son axe z local vient à l'opposé du virage
    const d = rondDe(cur.sec).d;
    const x = ctx.souple ? poser(ctx, "flexible", { d, L: cintrage(d)(k.angle) * 1000, angle: k.angle }, cur.p, cur.u, cross(mul(k.e, -1), cur.u), 0, "flexible")
      : poser(ctx, k.id, k.v, cur.p, cur.u, k.e, 0, "coude");
    const axe = unit(cross(cur.u, k.e));
    if (x) cur.p = x.ports[1].p;
    cur.s = net(unit(tourner(cur.s, axe, k.angle * Math.PI / 180)));
    cur.u = v;
  }
  /* Gaine horizontale : on nomme largeur le côté horizontal (la section, elle, ne change pas) */
  function aplomb(cur) {
    if (rond(cur.sec) || Math.abs(cur.u[2]) > 0.7 || Math.abs(haut(cur)[2]) > 0.7) return;
    cur.s = net(cross(cur.u, cur.s));
    cur.sec = { l: cur.sec.h, h: cur.sec.l };
  }
  /* En colonne, avant de repartir à l'horizontale : la largeur doit se trouver en travers de la nouvelle
     direction. Un rectangulaire ne se vrille jamais : une seule transformation, sur la verticale, amène à la
     section d'après (cible) tournée comme il faut. Jamais d'aller et retour par le rond. Rend vrai quand la
     cible est atteinte. */
  function preparer(ctx, cur, v, cible) {
    if (Math.abs(cur.u[2]) < 0.7 || Math.abs(v[2]) > 0.7) return false;
    const s = aPlat(v);
    if (rond(cur.sec)) { cur.s = s; return false; }
    if (cur.sec.l === cur.sec.h || Math.abs(dot(cur.s, s)) > 0.7) return false;
    const vise = cible || cur.sec;
    // la largeur est encore dans l'autre sens : dans ce repère, la section visée se lit hauteur puis largeur
    transition(ctx, cur, rond(vise) ? vise : { l: vise.h, h: vise.l });
    cur.s = s; cur.sec = vise;
    return !!cible;
  }

  /* Partie droite, en longueurs courantes (brides tous les 1,5 m en rectangulaire) */
  function droit(ctx, cur, longueur) {
    if (longueur < 0.004) return;
    const n = Math.max(1, Math.ceil(longueur / (rond(cur.sec) ? 3 : 1.5) - 0.02)), L = longueur / n;
    for (let i = 0; i < n; i++) {
      const v = { L: L * 1000 / ctx.g };
      const x = ctx.souple ? poser(ctx, "flexible", { d: rondDe(cur.sec).d, L: v.L, angle: 0 }, cur.p, cur.u, cur.s, 0, "flexible")
        : poser(ctx, rond(cur.sec) ? "droit_circ" : "droit_rect", rond(cur.sec) ? { d: cur.sec.d, ...v } : { a: cur.sec.l, b: cur.sec.h, ...v }, cur.p, cur.u, cur.s, 0, ctx.souple ? "flexible" : null);
      cur.p = x ? x.ports[1].p : add(cur.p, cur.u, L);
    }
  }

  /* ------------------------------------------------------------------ organes sur les parties droites */
  const valeursOrgane = sec => (rond(sec) ? { d: sec.d, a: 0, b: 0 } : { a: sec.l, b: sec.h });
  // ctx.long : longueur du piège à son saisie sur la CTA, quand il se pose plus loin que le piquage
  const enLong = (ctx, genre) => (genre === "silencieux" && ctx.long ? { long: ctx.long } : {});
  const longueurOrgane = (ctx, genre) => 2 * cote(ctx, "organe_" + genre, { d: 160, ...enLong(ctx, genre) });
  // Partie droite de longueur donnée portant des organes : en tête, à un plancher (clapet) ou en bout (module)
  function droitAvec(ctx, cur, longueur, organes, plans) {
    if (!organes.length) return droit(ctx, cur, longueur);
    const places = [];
    let tete = 0, queue = longueur;
    for (const genre of organes) {
      const l = longueurOrgane(ctx, genre);
      let x = null;
      if (genre === "clapet" && Math.abs(cur.u[2]) > 0.7) {
        const z = plans.find(p => (p - cur.p[2]) * cur.u[2] > l / 2 && (p - cur.p[2]) * cur.u[2] < longueur - l / 2);
        if (z != null) x = (z - cur.p[2]) * cur.u[2] - l / 2;
      }
      if (x == null) { if (genre === "module" || genre === "modulev") { queue -= l; x = queue; } else { x = tete; tete += l; } }
      places.push({ genre, x: Math.max(0, Math.min(longueur - l, x)), l });
    }
    places.sort((a, b) => a.x - b.x);
    let fait = 0;
    for (const o of places) {
      const debut = Math.max(fait, o.x);
      droit(ctx, cur, debut - fait);
      const sec = o.genre === "module" && !rond(cur.sec) ? null : cur.sec;
      if (!sec) { if (!ctx.essai) ctx.refus.push({ id: "organe_module", t: ctx.t, motifs: ["Gaine rectangulaire : pas de module à cartouche."] }); droit(ctx, cur, o.l); }
      else {
        const x = poser(ctx, "organe_" + o.genre, { ...valeursOrgane(sec), ...enLong(ctx, o.genre) }, cur.p, cur.u, cur.s, 0, o.genre);
        cur.p = x ? x.ports[1].p : add(cur.p, cur.u, o.l);
      }
      fait = debut + o.l;
    }
    droit(ctx, cur, longueur - fait);
  }

  /* ------------------------------------------------------------------ parcours d'un tronçon */
  /* Pose un tronçon de la position courante jusqu'à son noeud d'arrivée. legs : parties droites tracées ;
     reserve : place à laisser avant le noeud pour son raccord. */
  function suivre(ctx, cur, legs, cible, reserve, organes, plans) {
    let fait = false;
    const passer = () => { if (!fait) { transition(ctx, cur, cible); fait = true; } };
    const repartition = legs.map(() => []);
    for (const genre of organes) {
      let i = 0;
      if (genre === "silencieux" && ctx.piegeSur != null) i = Math.min(ctx.piegeSur, legs.length - 1);
      else if (genre === "clapet") { const v = legs.findIndex(j => Math.abs(j.dir[2]) > 0.7); i = v < 0 ? 0 : v; }
      else if (genre === "module" || genre === "modulev") i = legs.length - 1;
      else legs.forEach((j, k) => { if (j.len > legs[i].len) i = k; });
      repartition[i].push(genre);
    }
    for (let i = 0; i < legs.length; i++) {
      const j = legs[i];
      if (!j.court && dot(j.dir, cur.u) < 0.99) {
        if (preparer(ctx, cur, j.dir, fait ? null : cible)) fait = true;
        // le circulaire qui passe en rectangulaire se transforme avant le coude
        if (!fait && rond(cur.sec) && !rond(cible)) passer();
        const suivante = legs[i + 1];
        coude(ctx, cur, j.dir, sub((suivante || j).fin, cur.p));
        aplomb(cur);
      }
      // la transformation se fait avant le premier coude quand le circulaire passe en rectangulaire
      if (!fait && (i > 0 || j.len > 0.01 || legs.length === 1 || (rond(cur.sec) && !rond(cible)))) passer();
      const suite = legs[i + 1];
      const sec = fait ? cur.sec : cible;
      const apres = suite ? longueurCoude(ctx, cur, suite.dir, sec) : reserve;
      const besoin = repartition[i].reduce((s, g) => s + longueurOrgane(ctx, g), 0);
      const nul = j.len < 0.01 && !besoin;
      const mini = droiteMini(ctx, cur.sec);
      droitAvec(ctx, cur, nul ? mini : Math.max(mini, besoin, j.court ? 0 : dot(sub(j.fin, cur.p), j.dir) - apres), repartition[i], plans);
    }
    passer();
  }

  /* ------------------------------------------------------------------ raccords de dérivation */
  /* Choisit les pièces d'un noeud à plusieurs départs. Rend la place à prendre avant le noeud et la
     fonction qui les pose, laquelle rend le repère de départ de chaque tronçon. */
  function raccord(ctx, cur, fils) {
    const u = cur.u, S = cur.sec, t = haut(cur);
    const cotes = [cur.s, mul(cur.s, -1), t, mul(t, -1)];
    const droits = fils.filter(f => dot(f.jambes[0].dir, u) > 0.99).sort((a, b) => b.q - a.q);
    const direct = droits[0] || null;
    // côté du conduit où part un tronçon : sa première direction, sinon l'endroit où son tracé se trouve
    const travers = v => sub(v, mul(u, dot(u, v)));
    const vers = q => cotes.reduce((a, b) => (dot(q, b) > dot(q, a) ? b : a));
    const lateral = f => {
      const q = travers(f.jambes[0].dir);
      if (norme(q) >= 0.2) return vers(q);
      const ailleurs = f.jambes.map(j => travers(sub(j.fin, cur.p))).find(w => norme(w) > 0.15);
      return ailleurs ? vers(ailleurs) : null;
    };

    // deux départs opposés sans passage direct : culotte en rectangulaire, té égal en circulaire
    if (!direct && fils.length === 2) {
      const e = fils.map(lateral);
      if (e[0] && e[1] && dot(e[0], e[1]) < -0.99 && Math.abs(e[0][2]) < 0.1) {
        if (!rond(S) && Math.abs(u[2]) < 0.7 && Math.abs(dot(cur.s, e[0])) > 0.7 && fils.every(f => !rond(f.sec))) {
          const [a1, a2] = fils.map(f => f.sec.l), M = { l: a1 + a2, h: S.h };
          const li = longueurTransfo(ctx, S, M);
          return { entree: li + 0.025 * ctx.g + (0.1 + Math.max(a1, a2) / 2000) * ctx.g, faire() {
            transition(ctx, cur, M);
            const x = poser(ctx, "culotte_rect", { a1, a2, b: M.h }, cur.p, u, e[0], 0, "culotte");
            return fils.map((f, i) => ({ f, cur: { p: x ? x.ports[1 + i].p : cur.p, u: e[i], s: net(tourner(cur.s, unit(cross(u, e[0])), (i ? -1 : 1) * Math.PI / 2)), sec: { l: i ? a2 : a1, h: M.h } } }));
          } };
        }
        const M = { d: Math.max(standard(rond(S) ? S.d : hydraulique(S)), ...fils.map(f => rondDe(f.sec).d)) };
        const v = { d1: M.d, d3: M.d, forme: "embouti" };
        return { entree: longueurTransfo(ctx, S, M) + cote(ctx, "te_circ", v, 2), faire() {
          transition(ctx, cur, M);
          const x = poser(ctx, "te_circ", v, cur.p, e[0], mul(u, -1), 2, "té");
          return fils.map((f, i) => ({ f, cur: { p: x ? x.ports[i ? 0 : 1].p : cur.p, u: e[i], s: net(unit(cross(e[i], Z))), sec: M } }));
        } };
      }
    }

    // le conduit principal est celui qui porte le plus de débit (à 5 % près, celui qui file droit) ;
    // le petit se pique sur le gros, jamais l'inverse ; on écarte ceux qui repartent en arrière
    const avals = fils.filter(f => dot(f.jambes[0].dir, u) > -0.5);
    const fort = (avals.length ? avals : fils).reduce((a, b) => (b.q > a.q ? b : a));
    // à débits voisins : celui qui file droit, sinon celui qui va le plus loin dans le sens du conduit (les
    // départs se rangent selon leur destination, pour ne pas se croiser)
    const voisins = (avals.length ? avals : fils).filter(f => f.q >= 0.95 * fort.q);
    const avance = f => dot(sub(ctx.loin(f, f.jambes[0].dir), cur.p), u);
    // à section égale rien n'est étranglé : celui qui file droit reste le principal, sans demi-tour inutile
    const suite = direct && (voisins.includes(direct) || aire(direct.sec) >= aire(fort.sec) - 1) ? direct : voisins.reduce((a, b) => (avance(b) > avance(a) ? b : a), fort);
    const tourne = dot(suite.jambes[0].dir, u) < 0.99;
    const piques = fils.filter(f => f !== suite).sort((a, b) => a.q - b.q);
    // le raccord garde la section qui arrive : rien de ce qui le traverse n'y est étranglé
    let M = S;
    if (rond(suite.sec) !== rond(S)) {
      const autre = rond(suite.sec) ? { d: Math.max(suite.sec.d, standard(hydraulique(S))) } : suite.sec;
      if (aire(autre) >= 0.75 * aire(S)) M = autre;   // le rond équivalent d'un carré fait 79 % de son aire
    }
    if (rond(M)) {
      const gros = Math.max(0, ...piques.filter(f => rond(f.sec)).map(f => f.sec.d));
      if (gros > M.d) { M = { d: gros }; if (!ctx.essai) ctx.alertes.push(`Tronçon ${ctx.t} : un départ Ø${gros} est plus gros que le conduit, agrandi avant le piquage.`); }
    }
    let alterne = 0;
    const choix = piques.map(f => {
      const v1 = f.jambes[0].dir;
      // côté du piquage : vers sa destination ; s'il est dans l'axe, devant comme derrière, à l'opposé de celle du principal
      let e = null;
      if (Math.abs(dot(v1, u)) > 0.99) { const q = travers(sub(ctx.loin(f, u), ctx.loin(suite, u))); if (norme(q) > 0.15) e = vers(q); }
      e = e || lateral(f) || cotes[alterne++ % 2];
      const axe = net(unit(cross(u, e)));
      if (rond(M)) {
        const d3 = rond(f.sec) ? f.sec.d : Math.min(M.d, standard(Math.sqrt(4 * aire(f.sec) / Math.PI)));
        // piquage incliné : demandé à 45°, ou départ tracé à 45° dans le sens de l'air
        const incline = Math.abs(angleEntre(u, v1) - 45) < 5 || (f.angle45 && Math.abs(dot(v1, u)) < 0.2);
        if (incline) {
          const vers = net(unit(add(u, e)));
          return { f, id: "te_45", v: { d1: M.d, d3 }, e, genre: "piquage", depart: vers, s: net(tourner(cur.s, axe, Math.PI / 4)), sec: { d: d3 } };
        }
        const id = (C.T4[M.d] || {})[d3] ? "te_circ" : "piquage_circ";
        return { f, id, v: { d1: M.d, d3, forme: "embouti" }, e, genre: id === "te_circ" ? "té" : "piquage", depart: e, s: net(tourner(cur.s, axe, Math.PI / 2)), sec: { d: d3 } };
      }
      const large = Math.abs(dot(e, cur.s)) > 0.7, A = large ? M.l : M.h, B = large ? M.h : M.l;
      const s = net(tourner(cur.s, axe, Math.PI / 2));
      // piquage rond direct jusqu'au diamètre admis et s'il tient dans la paroi ; au-delà, il se transforme
      if (rond(f.sec) && f.sec.d <= ctx.rondMax && f.sec.d + 20 <= B) return { f, id: "piquage_rond_rect", v: { A, B, d3: f.sec.d, r: Math.max(10, Math.min(15, (B - f.sec.d) / 2)) }, e, genre: "piquage", depart: e, s, sec: f.sec };
      // dimensions du départ : a le long du conduit, b en travers ; le départ reste posé à plat
      const l = rond(f.sec) ? f.sec.d : f.sec.l, h = rond(f.sec) ? f.sec.d : f.sec.h;
      const w = f.jambes.map(j => j.dir).find(v => Math.abs(v[2]) < 0.5);
      // le long du conduit : la hauteur depuis une colonne, ou par le dessus quand le départ repart dans l'axe
      const debout = Math.abs(u[2]) > 0.7 || (Math.abs(e[2]) > 0.7 && w && Math.abs(dot(w, u)) > 0.7);
      const a = debout ? h : l, b = Math.min(B, debout ? l : h);
      const largeur = Math.abs(e[2]) < 0.7 ? aPlat(e) : debout ? aPlat(w) : u;
      return { f, id: "derivation_rect", v: { A, B, a, b, forme: "arrondi" }, e, genre: "piquage", depart: e, s: largeur, sec: debout ? { l: b, h: a } : { l: a, h: b } };
    });
    const li = longueurTransfo(ctx, S, M);
    // les piquages se répartissent autour du noeud si le conduit continue, sinon tous en amont de lui
    const longueurs = choix.map(k => [cote(ctx, k.id, k.v, 0), cote(ctx, k.id, k.v, 1)]);
    const total = longueurs.reduce((q, [a, b]) => q + a + b, 0);
    // si le principal tourne au noeud, tous les piquages et son coude prennent place avant lui
    const avant = !longueurs.length ? 0 : tourne ? total + longueurCoude(ctx, { u, s: cur.s, sec: M }, suite.jambes[0].dir, M)
      : suite === direct ? Math.max(longueurs[0][0], total / 2) : total - longueurs[longueurs.length - 1][1];
    return { entree: li + avant, faire() {
      transition(ctx, cur, M);
      const departs = choix.map(k => {
        const x = poser(ctx, k.id, k.v, cur.p, u, k.e, 0, k.genre);
        if (x) cur.p = x.ports[1].p;
        return { f: k.f, cur: { p: x ? x.ports[2].p : cur.p, u: k.depart, s: k.s, sec: k.sec } };
      });
      return [...departs, { f: suite, cur: copie(cur) }];
    } };
  }

  /* Un tronçon va d'un raccord au suivant : des longueurs de même section à la suite, sans départ entre
     elles, n'en font qu'une. */
  function fusionner(reseau, segs) {
    const aval = new Map();
    for (const s of segs) { if (!aval.has(s.t.de)) aval.set(s.t.de, []); aval.get(s.t.de).push(s); }
    const forme = s => (s.section ? s.section.forme : "") + JSON.stringify(enSection(s.section));
    const colle = (a, b) => (T.noeud(reseau, a.t.vers) || {}).type === "noeud" && reseau.troncons.filter(t => t.de === a.t.vers).length === 1
      && a.rs === b.rs && forme(a) === forme(b) && !b.coupeDebut;
    const pris = new Set(), suivant = s => { const f = aval.get(s.t.vers) || []; return f.length === 1 && colle(s, f[0]) ? f[0] : null; };
    for (const s of segs) if (suivant(s)) pris.add(suivant(s));
    return segs.filter(s => !pris.has(s)).map(s => {
      let r = s;
      for (let x = suivant(s); x; x = suivant(x)) {
        r = Object.assign({}, r, {
          t: Object.assign({}, x.t, { id: r.t.id, de: r.t.de, accessoires: [...(r.t.accessoires || []), ...(x.t.accessoires || [])] }),
          pts: [...r.pts, ...x.pts.slice(1)], flex: x.flex, q: x.q, absorbes: [...(r.absorbes || []), x.t.id]
        });
      }
      return r;
    });
  }

  /* ------------------------------------------------------------------ assemblage du réseau */
  /* segs : { t, rs, source, pts (monde), section, flex, couleur } ; rend { pieces, refus, alertes } */
  function assembler(reseau, segs, o) {
    const g = o.grossir || 1;
    const rondMax = (reseau.parametres || {}).piquageRondMax;
    const ctx = { g, pieces: [], refus: [], alertes: [], essai: false, t: null, rs: null, noeuds: [], lies: null, souple: false, rondMax: rondMax == null || rondMax === "" ? 355 : Number(rondMax) };
    segs = fusionner(reseau, segs);
    const par = new Map(segs.map(s => [s.t.id, s])), aval = new Map();
    for (const s of segs) { if (!aval.has(s.t.de)) aval.set(s.t.de, []); aval.get(s.t.de).push(s); }
    const lfProjet = Number((reseau.parametres || {}).flexBouche) || 0;
    const etages = (reseau.parametres || {}).etages || [{ altitude: 0 }];
    const plans = etages.map(e => (Number(e.altitude) || 0) * o.ecart);
    const angleProjet = (reseau.parametres || {}).piquage;
    const repere = orientation(segs);
    const prepare = s => ({ s, sec: enSection(s.section), q: s.q != null ? s.q : aire(enSection(s.section)), jambes: jambes(s.pts.map(p => add(p, Z, niveau(s.rs))), repere),
      angle45: Number(s.t.piquage == null || s.t.piquage === "" ? angleProjet : s.t.piquage) === 45 });
    // une hauteur par réseau : la reprise, l'extraction et le rejet passent sous le soufflage
    const plusHaut = Math.max(0.1, ...segs.map(s => { const k = enSection(s.section); return (rond(k) ? k.d : k.h) / 1000 * g; }));
    const niveau = rs => (["reprise", "extraction", "rejet"].includes(rs) && segs.some(s => ["soufflage", "air_neuf"].includes(s.rs)) ? -(plusHaut + 0.15) : 0);
    // où va un départ : on le suit (par le plus gros ensuite) jusqu'à la première partie qui quitte l'axe donné
    ctx.loin = (f, axe) => {
      let x = f;
      for (let k = 0; k < 8; k++) {
        const j = x.jambes.find(j => Math.abs(dot(j.dir, axe)) < 0.5);
        if (j) return j.fin;
        const fils = (aval.get(x.s.t.vers) || []).map(prepare);
        if (!fils.length) break;
        x = fils.reduce((a, b) => (b.q > a.q ? b : a));
      }
      return x.jambes[x.jambes.length - 1].fin;
    };
    const vus = new Set();
    // deux noeuds reliés par moins de 60 cm forment une même jonction : leurs raccords se touchent sans se traverser
    const chef = new Map(), racineDe = x => (chef.has(x) ? racineDe(chef.get(x)) : x);
    for (const s of segs) {
      const long = s.pts.reduce((q, p, i) => (i ? q + norme(sub(p, s.pts[i - 1])) : 0), 0);
      const a = racineDe(s.t.de), b = racineDe(s.t.vers);
      if (long < 0.6 && a !== b) chef.set(b, a);
    }

    function troncon(f, cur) {
      const s = f.s, t = s.t;
      if (vus.has(t.id)) return;
      vus.add(t.id);
      ctx.t = t.id; ctx.rs = s.rs; ctx.noeuds = [racineDe(t.de), racineDe(t.vers)];
      ctx.absorbes = s.absorbes || null;
      ctx.souple = !!(s.section && s.section.forme === "flexible");
      const n = T.noeud(reseau, t.vers) || { type: "noeud" };
      const fils = (aval.get(t.vers) || []).filter(x => !vus.has(x.t.id)).map(prepare);
      const terminal = !fils.length && !(reseau.troncons.some(x => x.de === t.vers));
      const organes = (t.accessoires || []).map(a => P.genre(a)).filter(k => k !== "autre" && !(f.piege && k === "silencieux"));
      // piège à son de la CTA reporté sur une partie droite plus loin, faute de place au piquage
      ctx.piegeSur = f.piegeSur != null ? f.piegeSur : null;
      ctx.long = f.piegeSur != null ? f.piege : null;
      if (f.piegeSur != null) organes.push("silencieux");
      const legs = f.jambes.map(j => ({ ...j }));

      const bouche = terminal && n.type === "groupe" && s.rs !== "air_neuf" && s.rs !== "rejet";
      let reserve = 0, plan = null, flex = null;
      const essai = () => { const c = copie(cur), av = ctx.essai; ctx.essai = true; suivre(ctx, c, legs, f.sec, 0, organes, plans); ctx.essai = av; return c; };
      if (bouche) {
        const lf = lfProjet > 0 && !ctx.souple ? (s.flex ? s.flex.L : Math.min(lfProjet, legs.reduce((q, j) => q + j.len, 0))) : 0;
        let chute = 0, monte = false, pendu = 0;
        const der = legs[legs.length - 1], d = rondDe(f.sec).d;
        const maxi = Math.max(lfProjet, Number((reseau.parametres || {}).flexBoucheMax) || 2);
        const vertical = lf && legs.length > 1 && Math.abs(der.dir[2]) > 0.7;
        if (vertical && der.len <= 0.099) legs.pop();   // quelques centimètres : le flexible les reprend
        else if (vertical) {
          monte = der.dir[2] > 0;
          // hors de portée du flexible : la partie verticale reste en gaine rigide, il n'en prend que le bas
          if (C.courbeFlexible(d, der.len).L > maxi + 0.005) pendu = maxi - 1.5 * d / 1000 * g * (Math.PI / 2 - 1);
          else { chute = der.len; legs.pop(); }
        }
        flex = { lf, chute, monte, pendu, maxi };
        if (pendu) reserve = pendu + longueurTransfo(ctx, f.sec, rondDe(f.sec));
        else if (chute) {
          const c = essai();
          reserve = cote(ctx, "flexible_s", { d: rondDe(c.sec).d, chute: chute * 1000 / g }, 1) + longueurTransfo(ctx, c.sec, rondDe(c.sec));
        } else if (lf) { const c = essai(); reserve = lf + longueurTransfo(ctx, c.sec, rondDe(c.sec)); }
      } else if (fils.length === 1) {
        const c = essai();
        const v = fils[0].jambes[0];
        if (!v.court && dot(c.u, v.dir) < 0.99) reserve = longueurCoude(ctx, c, v.dir, c.sec);
      } else if (fils.length > 1) {
        const c = essai(), av = ctx.essai;
        ctx.essai = true; reserve = raccord(ctx, c, fils).entree; ctx.essai = av;
      }

      suivre(ctx, cur, legs, f.sec, reserve, organes, plans);

      if (bouche) {
        if (flex.lf) {
          transition(ctx, cur, rondDe(cur.sec));
          const d = cur.sec.d;
          const vers = legs.map(j => j.dir).reverse().find(v => Math.abs(v[2]) < 0.5) || [1, 0, 0];
          // pendu : partie droite puis un quart de tour du flexible jusqu'à la bouche
          const x = flex.pendu ? poser(ctx, "flexible", { d, L: flex.maxi * 1000 / g, angle: 90 }, cur.p, cur.u, cross(mul(vers, -1), cur.u), 0, "flexible")
            : flex.chute ? poser(ctx, "flexible_s", { d, chute: flex.chute * 1000 / g }, cur.p, cur.u, mul(cross(Z, cur.u), flex.monte ? -1 : 1), 0, "flexible")
            : poser(ctx, "flexible", { d, L: flex.lf * 1000 / g, angle: 0 }, cur.p, cur.u, cur.s, 0, "flexible");
          if (x) { cur.p = x.ports[1].p; if (flex.pendu) cur.u = vers; }
        }
        const d = rondDe(cur.sec).d;
        transition(ctx, cur, { d });
        // sans flexible, une bouche atteinte à la verticale se raccorde par un coude
        if (Math.abs(cur.u[2]) > 0.7) coude(ctx, cur, legs.map(j => j.dir).reverse().find(v => Math.abs(v[2]) < 0.5) || [1, 0, 0]);
        poser(ctx, "bouche_plenum", { d, f: Math.max(400, d + 100) }, cur.p, cur.u, cross(Z, cur.u), 0, "bouche");
        return;
      }
      if (terminal) {
        const v = rond(cur.sec) ? { d: cur.sec.d, a: 0, b: 0 } : { a: cur.sec.l, b: cur.sec.h };
        if (n.type === "groupe") poser(ctx, "grille", v, cur.p, cur.u, cur.s, 0, "grille");
        else poser(ctx, rond(cur.sec) ? "bouchon_circ" : "bouchon_rect", v, cur.p, cur.u, cur.s, 0, "bouchon");
        return;
      }
      if (!fils.length) return;
      if (fils.length === 1) { troncon(fils[0], copie(cur)); return; }
      plan = raccord(ctx, cur, fils);
      ctx.lies = fils.map(x => x.s.t.id);   // le raccord se montre avec chacun des départs
      const departs2 = plan.faire();
      ctx.lies = null;
      for (const d of departs2) { ctx.t = t.id; ctx.rs = s.rs; troncon(d.f, d.cur); }
    }

    /* D'un piquage à la gaine tracée : on sort de la face, on contourne le caisson s'il le faut, on rejoint la
       première partie droite du tracé et on arrive à son bout dans son sens. */
    /* libre : la gaine finit sur sa grille, rien à rejoindre en travers. Un écart le long d'un axe que la suite
       du tracé parcourt se rattrape de lui-même. */
    function itineraire(cur, n_, jambes_, centre, demi, libre) {
      const d = rondDe(cur.sec).d / 1000 * ctx.g, r = 1.5 * d, [j0, ...reste] = jambes_, d0 = j0.dir;
      const legs = [];
      let pos = cur.p;
      const aller = (dir, l) => {
        if (l < 1e-6) return;
        pos = add(pos, dir, l);
        const der = legs[legs.length - 1];
        if (der && dot(der.dir, dir) > 0.99) { der.len += l; der.fin = pos; } else legs.push({ dir, len: l, fin: pos });
      };
      const emprise = axe => Math.abs(axe[0]) * demi[0] + Math.abs(axe[1]) * demi[1] + Math.abs(axe[2]) * demi[2] + d;
      aller(n_, droiteMini(ctx, cur.sec) + r);
      if (dot(n_, d0) < -0.5) aller(Math.abs(d0[2]) > 0.7 ? [1, 0, 0] : [0, 0, 1], emprise(Math.abs(d0[2]) > 0.7 ? [1, 0, 0] : [0, 0, 1]));
      const ecarts = () => {
        const reste_ = sub(j0.fin, pos), perp = sub(reste_, mul(d0, dot(reste_, d0)));
        return libre ? [] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => ({ a, v: dot(perp, a) }))
          .filter(x => Math.abs(x.v) > Math.max(0.3, 2 * r) && !reste.some(j => Math.abs(dot(j.dir, x.a)) > 0.7 && dot(sub(j.fin, pos), j.dir) > 1.5 + 2 * r));
      };
      // avant de revenir vers le tracé, on dépasse le caisson
      const devant = dot(sub(pos, centre), d0);
      if (ecarts().length && devant < emprise(d0)) aller(d0, emprise(d0) - devant + r);
      const comps = ecarts().sort((a, b) => Math.abs(a.a[2]) - Math.abs(b.a[2]));
      for (const x of comps) aller(mul(x.a, Math.sign(x.v)), Math.abs(x.v));
      const l = dot(sub(j0.fin, pos), d0);
      if (l > 1e-6) aller(d0, l);
      else if (dot(legs[legs.length - 1].dir, d0) < 0.99) legs.push({ dir: d0, len: 0, fin: j0.fin });
      return [...legs, ...reste];
    }

    /* Piquages superposés (l'un au-dessus de l'autre sur la même face) dont les gaines sont tracées côte à côte : la
       transformation de chaque piquage se désaxe pour rejoindre sa gaine. Sans cela les deux gaines resteraient l'une sur
       l'autre et la vue en plan n'en montrerait qu'une. Au-delà de ce que des coudes savent faire, l'itinéraire s'en
       charge. Rend, par départ, l'écart horizontal entre l'axe du piquage et le tracé. */
    function desaxements(liste, q, dessin, centre, g_) {
      const out = new Map(), infos = [];
      for (const f of liste) {
        const k = q[f.s.rs], n_ = K.normale(dessin, k.face), j = f.jambes.find(x => Math.abs(x.dir[2]) < 0.5);
        if (!j || Math.abs(n_[2]) > 0.7 || dot(j.dir, n_) < 0.99) continue;   // ne part pas droit devant la face : rien à désaxer
        const p = add(centre, K.monde(dessin, k.pos, g_)), travers = net(unit(cross(Z, n_)));
        const large = sec => (rond(sec) ? sec.d : sec.l) / 1000 * ctx.g;
        infos.push({ f, face: k.face, travers, axe: dot(p, travers), trace: dot(j.fin, travers),
          piquage: large(f.piquage || f.sec), gaine: large(f.sec), seuil: Math.max(0.3, 3 * rondDe(f.sec).d / 1000 * ctx.g) });
      }
      for (const a of infos) {
        const separes = infos.some(b => b !== a && b.face === a.face && Math.abs(a.axe - b.axe) < (a.piquage + b.piquage) / 2 &&
          Math.abs(a.trace - b.trace) >= (a.gaine + b.gaine) / 2 - 0.05);
        const e = a.trace - a.axe;
        if (separes && Math.abs(e) > 0.02 && Math.abs(e) <= a.seuil) out.set(a.f, mul(a.travers, e));
      }
      return out;
    }

    // départs des ventilateurs : un caisson, chaque gaine sortant par sa manchette, côte à côte
    const departs = new Map();
    for (const s of segs) if (!s.coupeDebut && (T.noeud(reseau, s.t.de) || {}).type === "source") { if (!departs.has(s.t.de)) departs.set(s.t.de, []); departs.get(s.t.de).push(prepare(s)); }
    for (const [id, liste] of departs) {
      const centre = liste[0].s.pts[0], n = T.noeud(reseau, id);
      // CTA : volume et piquages de la fiche du fabricant ; chaque départ porte sa transformation puis son piège à son
      const cta = (n.appareil || "cta") === "cta" ? n.cta || {} : null;
      if (cta) for (const f of liste) {
        const b = (cta.branches || {})[f.s.rs] || {};
        f.piquage = b.forme === "circulaire" && b.d > 0 ? { d: Number(b.d) } : b.forme === "rectangulaire" && b.l > 0 && b.h > 0 ? { l: Number(b.l), h: Number(b.h) } : null;
        // longueur saisie à 0 : pas de piège à son sur ce piquage ; rien de saisi : un piège d'un mètre
        f.piege = b.piegeL != null && b.piegeL !== "" && Number(b.piegeL) === 0 ? 0 : Number(b.piegeL) > 0 ? Number(b.piegeL) : 1000;
      }
      // CTA dessinée : son profil extrudé, et chaque gaine part de son piquage, sur sa face
      const dessin = cta ? K.lire(n.cta) : null;
      if (dessin) {
        const g_ = g, T_ = dessin.tour, b = K.boite(dessin), P_ = dessin.profondeur;
        const tour = v => K.tourner(v, T_);
        ctx.t = liste[0].s.t.id; ctx.rs = liste[0].s.rs; ctx.noeuds = [id];
        // le volume : un seul caisson, au profil tracé ; les cotes écrites restent les cotes réelles
        const o0 = K.centre(dessin), ux = x => (x - o0[0]) * g_, uz = z => (z - o0[2]) * g_;
        const profil = { paves: K.paves(dessin).map(p => ({ x0: ux(p.x0), x1: ux(p.x1), z0: uz(p.z0), z1: uz(p.z1) })),
          faces: K.cotes(dessin).map(s => { const x = s.face[0] === "x"; return { face: s.face, plan: (x ? ux : uz)(s.plan), a0: (x ? uz : ux)(s.a0), a1: (x ? uz : ux)(s.a1) }; }) };
        const cotees = K.aretesCotees(dessin).map(a => ({ texte: a.texte, n: a.n && tour(a.n), a: add(centre, K.monde(dessin, a.a, g_)), b: add(centre, K.monde(dessin, a.b, g_)), p: add(centre, K.monde(dessin, a.p, g_)) }));
        if (!ctx.essai) ctx.pieces.push({ id: "caisson", valeurs: { l: (b.x1 - b.x0) * g_, p: P_ * g_, h: (b.z1 - b.z0) * g_, profil }, O: add(centre, K.monde(dessin, o0, g_)),
          X: tour([1, 0, 0]), Y: tour([0, 1, 0]), Z, t: null, rs: null, genre: "caisson", ports: [], nom: n.nom || id, noeuds: [id], echelle: 1, cotees, dimensions: K.dimensions(dessin) });
        const dir = tour([(b.x1 - b.x0) * g_ / 2000, P_ * g_ / 2000, (b.z1 - b.z0) * g_ / 2000]).map(Math.abs);
        const departs_ = {};
        for (const f of liste) departs_[f.s.rs] = (f.jambes.find(j => j.len >= 0.9 || Math.abs(j.dir[2]) < 0.7) || f.jambes[0]).dir;
        const q = K.piquages(dessin, departs_);
        const deports = desaxements(liste, q, dessin, centre, g_);
        for (const f of liste) {
          const k = q[f.s.rs], n_ = K.normale(dessin, k.face), w = f.jambes.find(j => Math.abs(j.dir[2]) < 0.5);
          const cur = { p: add(centre, K.monde(dessin, k.pos, g_)), u: n_, s: aPlat(Math.abs(n_[2]) > 0.7 ? (w ? w.dir : [1, 0, 0]) : n_), sec: f.piquage || f.sec };
          ctx.t = f.s.t.id; ctx.rs = f.s.rs; ctx.noeuds = [racineDe(f.s.t.de), racineDe(f.s.t.vers)];
          // déport de la transformation, en mm de la pièce, vers la gaine tracée
          const e = deports.get(f), deport = e ? Math.round(dot(e, cur.s) / ctx.g * 1000) : 0;
          transition(ctx, cur, f.sec, deport);
          const x = f.piege ? poser(ctx, "organe_silencieux", { ...valeursOrgane(cur.sec), long: f.piege }, cur.p, cur.u, cur.s, 0, "silencieux") : null;
          if (x) cur.p = x.ports[1].p;
          f.piegeSur = null;
          f.jambes = itineraire(cur, n_, f.jambes, centre, dir, (f.s.rs === "air_neuf" || f.s.rs === "rejet") && !reseau.troncons.some(t => t.de === f.s.t.vers));
          troncon(f, cur);
        }
        continue;
      }
      // une montée ou descente plus courte que le caisson se fait dedans : le départ sort à plat, à la bonne hauteur
      for (const f of liste) if (f.jambes.length > 1 && Math.abs(f.jambes[0].dir[2]) > 0.7 && f.jambes[0].len < 0.9) { f.jambes.shift(); f.hauteur = f.jambes[0].fin[2]; }
      const groupes = new Map();
      for (const f of liste) { const k = f.jambes[0].dir.map(Math.round).join(); if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(f); }
      // la longueur de la CTA suit l'axe de ses départs horizontaux
      const horizontaux = liste.map(f => f.jambes[0].dir).filter(v => Math.abs(v[2]) < 0.7);
      const enX = horizontaux.filter(v => Math.abs(v[0]) >= Math.abs(v[1])).length * 2 >= horizontaux.length;
      const saisi = k => (cta && Number(cta[k]) > 0 ? Number(cta[k]) / 2000 : 0);
      const niveaux = liste.filter(f => Math.abs(f.jambes[0].dir[2]) < 0.7).map(f => niveau(f.s.rs));
      const decal = niveaux.length ? (Math.min(...niveaux) + Math.max(...niveaux)) / 2 : 0;
      const places = [];
      let demiL = saisi(enX ? "longueur" : "largeur") || 0.8, demiP = saisi(enX ? "largeur" : "longueur") || 0.5, demiH = saisi("hauteur") || 0.65;
      for (const groupe of groupes.values()) {
        const v = groupe[0].jambes[0].dir;
        const w = groupe.map(f => f.jambes.find(j => Math.abs(j.dir[2]) < 0.5)).find(x => x);
        const travers = Math.abs(v[2]) > 0.7 ? net(unit(cross(w ? w.dir : [1, 0, 0], Z))) : net(unit(cross(Z, v)));
        const cote_ = q => (rond(q) ? q.d : Math.max(q.l, q.h));
        const large = f => (Math.max(cote_(f.sec), f.piquage ? cote_(f.piquage) : 0) + (f.piege ? 200 : 0)) / 1000 * g;
        let x = -(groupe.reduce((q, f) => q + large(f), 0) + 0.2 * (groupe.length - 1)) / 2;
        // les départs se rangent selon leur destination, pour ne pas se croiser
        const rang = f => dot(sub(ctx.loin(f, v), centre), travers);
        groupe.sort((a, b) => rang(a) - rang(b));
        for (const f of groupe) {
          const ecart = mul(travers, x + large(f) / 2);
          x += large(f) + 0.2;
          places.push({ f, v, ecart, s: Math.abs(v[2]) > 0.7 ? net(unit(cross(w ? w.dir : [1, 0, 0], Z))) : net(unit(cross(Z, v))) });
          demiL = Math.max(demiL, Math.abs(ecart[0]) + large(f) / 2 + 0.05);
          demiP = Math.max(demiP, Math.abs(ecart[1]) + large(f) / 2 + 0.05);
          if (Math.abs(v[2]) < 0.7) demiH = Math.max(demiH, large(f) / 2 + Math.abs(niveau(f.s.rs) - decal) + 0.05);
        }
      }
      ctx.t = liste[0].s.t.id; ctx.rs = liste[0].s.rs; ctx.noeuds = [id];
      const boite = { l: demiL * 2000, p: demiP * 2000, h: demiH * 2000 };
      if (!ctx.essai) ctx.pieces.push({ id: "caisson", valeurs: boite, O: add(centre, Z, decal), X: [1, 0, 0], Y: [0, 1, 0], Z, t: null, rs: null, genre: "caisson", ports: [], nom: n.nom || id, noeuds: [id], echelle: 1 });
      for (const q of places) {
        const v = q.v, vertical = Math.abs(v[2]) > 0.7, face = vertical ? demiH : Math.abs(v[0]) > 0.5 ? demiL : demiP;
        const cur = { p: add(add(add(centre, v, face), q.ecart), Z, vertical ? decal : niveau(q.f.s.rs)), u: v, s: q.s, sec: q.f.piquage || q.f.sec };
        if (q.f.hauteur != null) cur.p[2] = q.f.hauteur;
        ctx.t = q.f.s.t.id; ctx.rs = q.f.s.rs; ctx.noeuds = [racineDe(q.f.s.t.de), racineDe(q.f.s.t.vers)];
        transition(ctx, cur, q.f.sec);
        if (q.f.piege) {
          // le piège à son suit la transformation ; une première partie trop courte le renvoie plus loin
          const jambes_ = q.f.jambes, besoin = 2 * cote(ctx, "organe_silencieux", { d: 160, long: q.f.piege }) + droiteMini(ctx, cur.sec);
          const coude_ = 1.5 * rondDe(cur.sec).d / 1000 * ctx.g;
          const place = (j, i) => (i === 0 ? dot(sub(j.fin, cur.p), j.dir) - (jambes_.length > 1 ? coude_ : 0) : j.len - coude_ - (i < jambes_.length - 1 ? coude_ : 0));
          const i = jambes_.findIndex((j, k) => place(j, k) >= besoin);
          if (i > 0) q.f.piegeSur = i;
          else {
            const x = poser(ctx, "organe_silencieux", { ...valeursOrgane(cur.sec), long: q.f.piege }, cur.p, cur.u, cur.s, 0, "silencieux");
            if (x) cur.p = x.ports[1].p;
          }
        }
        troncon(q.f, cur);
      }
    }
    // gaines coupées par une vue (ou orphelines) : posées à leur place tracée
    for (const s of segs) if (!vus.has(s.t.id) && !reseau.troncons.some(t => t.vers === s.t.de)) {
      const f = prepare(s);
      troncon(f, { p: add(s.pts[0], Z, niveau(s.rs)), u: f.jambes[0].dir, s: net(unit(cross(Z, Math.abs(f.jambes[0].dir[2]) > 0.7 ? [1, 0, 0] : f.jambes[0].dir))), sec: f.sec });
    }
    return { pieces: ctx.pieces, refus: ctx.refus, alertes: ctx.alertes };
  }

  /* Gaines qui se traversent : paires de tronçons sans noeud commun dont les axes sont trop proches */
  function croisements(pieces, g) {
    const axes = [];
    for (const q of pieces) for (const o of q.ports) {
      const s = o.section, r = (s.d ? s.d : Math.min(s.a, s.b)) / 2000 * g;
      if (q.t) axes.push({ a: q.O, b: o.p, r, t: q.t, rs: q.rs, id: q.id, noeuds: q.noeuds });
    }
    const k = x => Math.max(0, Math.min(1, x));
    const distance = (p1, q1, p2, q2) => {
      const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
      let s = den > 1e-9 ? k((b * f - c * e) / den) : 0, t = (b * s + f) / (e || 1);
      if (t < 0) { t = 0; s = k(-c / (a || 1)); } else if (t > 1) { t = 1; s = k((b - c) / (a || 1)); }
      return norme(sub(add(p1, d1, s), add(p2, d2, t)));
    };
    const cases = new Map(), vus = new Map();
    axes.forEach((x, i) => {
      const x0 = Math.floor(Math.min(x.a[0], x.b[0]) / 2), x1 = Math.floor(Math.max(x.a[0], x.b[0]) / 2), y0 = Math.floor(Math.min(x.a[1], x.b[1]) / 2), y1 = Math.floor(Math.max(x.a[1], x.b[1]) / 2);
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) {
        const c = a + ":" + b;
        if (!cases.has(c)) cases.set(c, []);
        for (const j of cases.get(c)) {
          const y = axes[j];
          if (x.t === y.t || x.noeuds.some(n => y.noeuds.includes(n))) continue;
          const cle = x.t < y.t ? x.t + "|" + y.t : y.t + "|" + x.t;
          if (!vus.has(cle) && distance(x.a, x.b, y.a, y.b) < x.r + y.r - 0.01) vus.set(cle, [x, y]);
        }
        cases.get(c).push(i);
      }
    });
    return [...vus.values()];
  }

  const API = { assembler, croisements, jambes, orientation, fusionner };
  if (enNode) module.exports = API;
  else racine.ASSEMBLAGE3D = API;
})(typeof window !== "undefined" ? window : this);

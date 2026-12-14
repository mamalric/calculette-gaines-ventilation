/* Calculette Gaines de ventilation : moteur de calcul aéraulique.
   Un fichier sans DOM, chargé par la page (global AERAU) et par Node (require), qui prend un réseau
   (ventilateurs, nœuds, bouches, tronçons) et rend, tronçon par tronçon : débit, section proposée
   ou contrôlée, vitesse, pertes de charge linéaires et singulières ; par bouche : pression du
   circuit et excédent à équilibrer ; par ventilateur : débit, pression externe et totale,
   puissance absorbée et classe de puissance spécifique ; plus les fuites, le métré et les alertes.

   Méthode (décisions de Marius du 2026-11-29, docs/cahier-des-charges.md) :
   - pertes singulières : coefficients ζ de l'annexe A (normative) du NF DTU 68.3 P1-1-1 (juin 2013),
     partout (src/singularites.js) ;
   - pertes linéaires : relation du § A.2.1 en logement (domaine du DTU) ; Colebrook-White ailleurs,
     avec une rugosité équivalente calée sur cette relation (aucun texte ne donne la rugosité d'une
     gaine de ventilation : recherche Batipédia du 2026-11-29) ;
   - sections : NF EN 1506 (circulaire), NF EN 1505 (rectangulaire), tableaux de l'ancien standard
     de l'équipe (débit admis par section en NR 30, NR 40 et industriel, oblong compris) ;
   - fuites : classes d'étanchéité (NF EN 12237, NF EN 1507, NF EN 16798-3) ; ventilateur : puissance
     spécifique (NF EN 16798-3 § 9.5) ; composants : FD CEN/TR 16798-4, tableau 11.
   Les valeurs relevées dans les textes sont dans src/donnees.js et src/singularites.js, chacune
   avec sa source. */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const charge = (fichier, global) => { if (racine && racine[global]) return racine[global]; try { return enNode ? require(fichier) : null; } catch (e) { return null; } };
  const DON = charge("./donnees.js", "DONNEES_GV");
  const SING = charge("./singularites.js", "SINGULARITES_GV");
  const CAT = charge("./catalogue.js", "CATALOGUE");   // cotes des pièces, dont la courbe du flexible

  const SOURCE = "NF DTU 68.3 P1-1-1 (juin 2013), annexe A (normative)";
  const RHO = 1.2;                       // kg/m3, NF DTU 68.3 P1-1-1 § A.1 (dans tous les cas)
  const NU = DON.AIR.viscosite;          // m2/s, viscosité cinématique de l'air (donnees.js, source citée)
  const K_DTU = DON.K_DTU;               // § A.2.1 : coefficient k selon le conduit

  /* ------------------------------------------------------------------ formats */
  const FORMATS = {};   // un formateur par nombre de décimales : toLocaleString le recrée à chaque appel
  function fmt(x, d) {
    if (x == null || !isFinite(x)) return "-";
    return (FORMATS[d] || (FORMATS[d] = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }))).format(Number(x));
  }
  const num = (x, d = 0) => { const v = Number(x); return isFinite(v) ? v : d; };

  /* ------------------------------------------------------------------ réseaux */
  const RESEAUX = {
    soufflage: { nom: "Soufflage", court: "SOUF", sens: "aller", cote: "soufflage", terminal: "bouche" },
    reprise: { nom: "Reprise", court: "REP", sens: "retour", cote: "extraction", terminal: "bouche" },
    extraction: { nom: "Extraction", court: "EXT", sens: "retour", cote: "extraction", terminal: "bouche" },
    air_neuf: { nom: "Air neuf", court: "AN", sens: "retour", cote: "soufflage", terminal: "prise" },
    rejet: { nom: "Rejet", court: "REJ", sens: "aller", cote: "extraction", terminal: "rejet" }
  };
  // aller : l'air s'éloigne du ventilateur (divergences aux tés) ; retour : il y revient (confluences)
  // reseaux : départs du ventilateur, dans l'ordre où on les trace
  const APPAREILS = {
    cta: { nom: "Centrale de traitement d'air (double flux)", court: "CTA", lettre: "CTA", reseaux: ["soufflage", "reprise", "air_neuf", "rejet"] },
    caisson: { nom: "Caisson d'extraction (simple flux)", court: "Caisson", lettre: "EXT", reseaux: ["extraction", "rejet"] },
    insufflation: { nom: "Caisson d'insufflation (simple flux)", court: "Caisson", lettre: "INS", reseaux: ["air_neuf", "soufflage"] },
    vmc: { nom: "Caisson de VMC collective autoréglable (NF DTU 68.3 P1-1-2)", court: "VMC", lettre: "VMC", reseaux: ["extraction", "rejet"] }
  };

  /* ------------------------------------------------------------------ géométrie (en mm dans les
     données, en m dans les calculs). Formes : circulaire { d }, rectangulaire { l, h } (l largeur,
     h hauteur), oblong { l, h } (ovale plat : deux demi-cercles de diamètre h et une partie droite),
     flexible { d } (conduit flexible circulaire, NF DTU 68.3 P1-1-1 § A.3.5.1). */
  function aire(s) {
    if (!s) return 0;
    if (s.forme === "rectangulaire") return s.l * s.h / 1e6;
    if (s.forme === "oblong") { const a = Math.max(s.l, s.h), b = Math.min(s.l, s.h); return (Math.PI * b * b / 4 + b * (a - b)) / 1e6; }
    return Math.PI * s.d * s.d / 4e6;
  }
  function perimetre(s) {
    if (!s) return 0;
    if (s.forme === "rectangulaire") return 2 * (s.l + s.h) / 1e3;
    if (s.forme === "oblong") { const a = Math.max(s.l, s.h), b = Math.min(s.l, s.h); return (Math.PI * b + 2 * (a - b)) / 1e3; }
    return Math.PI * s.d / 1e3;
  }
  // Diamètre hydraulique en m : 4 A / P (NF DTU 68.3 P1-1-1 § A.2.2)
  const dh = s => { const p = perimetre(s); return p > 0 ? 4 * aire(s) / p : 0; };
  const circulaire = s => s && (s.forme === "circulaire" || s.forme === "flexible");
  function libelle(s) {
    if (!s) return "-";
    if (s.forme === "rectangulaire") return `${Math.round(s.l)} x ${Math.round(s.h)}`;
    if (s.forme === "oblong") return `${Math.round(s.l)} x ${Math.round(s.h)} ob.`;
    return `Ø ${Math.round(s.d)}${s.forme === "flexible" ? " flex." : ""}`;
  }
  const vitesse = (s, q) => { const a = aire(s); return a > 0 ? q / 3600 / a : 0; };   // q en m3/h
  const pdyn = v => RHO * v * v / 2;

  /* ------------------------------------------------------------------ pertes linéaires (Pa/m) */
  // NF DTU 68.3 P1-1-1 § A.2.1 : ΔP = k Q^1,9 / D^5 L (Q en m3/h, D en mm). Pour une autre forme
  // (§ A.2.2), D est le diamètre hydraulique ; la relation, écrite pour un conduit cylindrique, est
  // appliquée à la vitesse réelle du conduit : Q est le débit qui donne cette vitesse dans un
  // cylindre de diamètre Dh (hypothèse de lecture, rappelée dans la note).
  function rDTU(s, q, k) {
    const D = dh(s), v = vitesse(s, q);
    if (D <= 0 || v <= 0) return 0;
    const qEq = v * Math.PI * D * D / 4 * 3600;
    return k * Math.pow(qEq, 1.9) / Math.pow(D * 1000, 5);
  }
  // Colebrook-White (coefficient de frottement λ), résolu par itérations depuis Swamee-Jain.
  function lambda(re, eps, D) {
    if (re <= 0 || D <= 0) return 0;
    if (re < 2300) return 64 / re;
    const r = eps / (3.7 * D);
    let l = 0.25 / Math.pow(Math.log10(r + 5.74 / Math.pow(re, 0.9)), 2);
    for (let i = 0; i < 40; i++) { const x = -2 * Math.log10(r + 2.51 / (re * Math.sqrt(l))); l = 1 / (x * x); }
    return l;
  }
  function rColebrook(s, q, eps) {
    const D = dh(s), v = vitesse(s, q);
    if (D <= 0 || v <= 0) return 0;
    return lambda(v * D / NU, eps, D) / D * pdyn(v);
  }
  /* Rugosité équivalente calée sur la relation du DTU (k des conduits lisses) : celle qui la reproduit
     au mieux, en moindres carrés des logarithmes, de 100 à 1 250 mm et de 2 à 8 m/s. */
  const CALAGE = (() => {
    const pts = [];
    for (const d of [100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250]) for (const v of [2, 3, 4, 5, 6, 7, 8]) pts.push({ d, v });
    const ecart = eps => pts.reduce((t, p) => {
      const s = { forme: "circulaire", d: p.d }, q = p.v * aire(s) * 3600;
      return t + Math.pow(Math.log(rColebrook(s, q, eps) / rDTU(s, q, K_DTU.lisse.k)), 2);
    }, 0);
    let a = 1e-6, b = 1e-3;   // recherche du minimum par section dorée
    const g = (Math.sqrt(5) - 1) / 2;
    let c = b - g * (b - a), d = a + g * (b - a), fc = ecart(c), fd = ecart(d);
    for (let i = 0; i < 80; i++) {
      if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = ecart(c); }
      else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = ecart(d); }
    }
    const eps = (a + b) / 2;
    let max = 0;
    for (const p of pts) { const s = { forme: "circulaire", d: p.d }, q = p.v * aire(s) * 3600; max = Math.max(max, Math.abs(rColebrook(s, q, eps) / rDTU(s, q, K_DTU.lisse.k) - 1)); }
    return { eps, ecartMax: max };
  })();
  /* Perte linéique d'un tronçon. methode : "dtu" (logement) ou "colebrook" (ailleurs). Le flexible
     suit toujours la formule majorante du § A.3.5.1 (calculée à part, voir perteFlexible). */
  function perteLineique(s, q, methode, materiau) {
    const k = (K_DTU[materiau] || K_DTU.lisse).k;
    if (methode === "dtu") return rDTU(s, q, k);
    // Colebrook calé sur le k des conduits lisses ; un béton garde la relation du DTU (k propre)
    if (materiau && materiau !== "lisse") return rDTU(s, q, k);
    return rColebrook(s, q, CALAGE.eps);
  }

  /* ------------------------------------------------------------------ sections candidates */
  const DIAMETRES = [...DON.EN1506.recommandes, ...DON.EN1506.complementaires].sort((a, b) => a - b);
  const RECT_EN1505 = DON.EN1505.sections.map(([l, h]) => ({ forme: "rectangulaire", l, h }));

  /* Débit admis par l'ancien standard pour une section et une ambiance (nr30, nr40, industriel), en
     m3/h, ou null si la section n'y figure pas. Hors des tableaux, la vitesse admise de la section
     la plus proche (plus petite ou plus grande) est reprise : extrapolation signalée. */
  // débit admis d'une section : mémorisé, un grand réseau le redemande des milliers de fois
  const ADMIS = new Map();
  function debitAncien(s, amb) {
    const k = amb + "|" + s.forme + "|" + s.d + "|" + s.l + "|" + s.h;
    if (!ADMIS.has(k)) ADMIS.set(k, debitTableau(s, amb));
    return ADMIS.get(k);
  }
  function debitTableau(s, amb) {
    const A = DON.ANCIEN;
    const col = { nr30: 0, nr40: 1, industriel: 2 }[amb];
    if (col == null) return null;
    if (s.forme === "rectangulaire") {
      const l = Math.max(s.l, s.h), h = Math.min(s.l, s.h);
      const e = A.rectangulaire.find(x => x.l === l && x.h === h);
      if (e) return { q: e.q[col], exact: true };
      return extrapole(A.rectangulaire.map(x => ({ s: { forme: "rectangulaire", l: x.l, h: x.h }, q: x.q[col] })), s);
    }
    if (s.forme === "oblong") {
      for (const x of A.circulaire) for (const o of x.oblongs || []) if (o[0] === Math.max(s.l, s.h) && o[1] === Math.min(s.l, s.h)) return { q: x.q[col], exact: true };
      return extrapole(A.circulaire.map(x => ({ s: { forme: "circulaire", d: x.d }, q: x.q[col] })), s);
    }
    const e = A.circulaire.find(x => x.d === s.d);
    if (e) return { q: e.q[col], exact: true };
    return extrapole(A.circulaire.map(x => ({ s: { forme: "circulaire", d: x.d }, q: x.q[col] })), s);
  }
  function extrapole(liste, s) {
    // vitesse admise de l'entrée du tableau dont l'aire est la plus proche
    const a = aire(s);
    let m = null;
    for (const x of liste) { const ax = aire(x.s); if (!m || Math.abs(Math.log(ax / a)) < Math.abs(Math.log(m.a / a))) m = { a: ax, v: x.q / 3600 / ax }; }
    return m ? { q: m.v * a * 3600, exact: false } : null;
  }

  function candidats(forme, ctx) {
    if (forme === "rectangulaire") {
      const L = ctx.critere === "abaque" ? DON.ANCIEN.rectangulaire.map(x => ({ forme: "rectangulaire", l: x.l, h: x.h })) : [];
      const vus = new Set(L.map(x => x.l + "x" + x.h));
      for (const r of RECT_EN1505) if (!vus.has(r.l + "x" + r.h)) { L.push(r); vus.add(r.l + "x" + r.h); }
      return L.filter(x => !(ctx.hauteurMax > 0) || x.h <= ctx.hauteurMax);
    }
    if (forme === "oblong") {
      const L = [];
      for (const x of DON.ANCIEN.circulaire) for (const o of x.oblongs || []) L.push({ forme: "oblong", l: o[0], h: o[1] });
      return L.filter(x => !(ctx.hauteurMax > 0) || x.h <= ctx.hauteurMax);
    }
    // circulaire : en abaque, les diamètres des tableaux de l'ancien standard dans leur plage, la série NF EN 1506 au-delà
    let D = DIAMETRES;
    if (ctx.critere === "abaque") {
      const anc = DON.ANCIEN.circulaire.map(x => x.d), dmin = Math.min(...anc), dmax = Math.max(...anc);
      D = DIAMETRES.filter(d => d < dmin || d > dmax || anc.includes(d));
    }
    // VMC collective : pas de diamètre plus petit que la première ligne du tableau 1 du NF DTU 68.3 P1-1-2 (80 mm)
    if (ctx.critere === "vmc") D = D.filter(d => d >= DON.VMC.tableau1.terminal[0][0]);
    return D.map(d => ({ forme, d })).filter(x => !(ctx.hauteurMax > 0) || x.d <= ctx.hauteurMax);
  }

  /* Une section tient-elle le débit q (m3/h) selon le critère ? Rend { ok, regle, limite, extrapole } */
  function tient(s, q, ctx) {
    const v = vitesse(s, q);
    if (ctx.critere === "abaque") {
      const x = debitAncien(s, ctx.ambiance);
      if (!x) return { ok: false };
      return { ok: q <= x.q + 1e-9, qAdmis: x.q, extrapole: !x.exact, regle: `${NOM_AMBIANCE[ctx.ambiance]}, ${fmt(x.q, 0)} m³/h admis${x.exact ? "" : " (hors tableau, vitesse de la section voisine)"}` };
    }
    if (ctx.critere === "vmc") {
      // NF DTU 68.3 P1-1-2 § 5.1.1 : tableau 1 pour ses diamètres, sinon 1 Pa/m et la vitesse maximale de la partie du réseau
      const lignes = DON.VMC.tableau1[ctx.type] || DON.VMC.tableau1.principal, vM = DON.VMC.vitesses[ctx.type] || 6;
      const ligne = s.forme === "circulaire" ? lignes.find(l => l[0] === s.d) : null;
      if (ligne) return { ok: q <= ligne[1] + 1e-9, qAdmis: ligne[1], regle: `NF DTU 68.3 P1-1-2, tableau 1 : ${fmt(ligne[1], 0)} m³/h au plus` };
      const R = rDTU(s, q, K_DTU.lisse.k);
      return { ok: R <= DON.VMC.perteMax + 1e-9 && v <= vM + 1e-9, regle: `1 Pa/m et ${fmt(vM, 0)} m/s au plus (NF DTU 68.3 P1-1-2 § 5.1.1)` };
    }
    if (ctx.critere === "perte") {
      const R = perteLineique(s, q, ctx.methode, ctx.materiau);
      return { ok: R <= ctx.perteCible + 1e-9, regle: `perte linéique ${fmt(ctx.perteCible, 2)} Pa/m au plus` };
    }
    return { ok: v <= ctx.vMax + 1e-9, regle: `vitesse ${fmt(ctx.vMax, 1)} m/s au plus${ctx.vSource ? " (" + ctx.vSource + ")" : ""}` };
  }
  const NOM_AMBIANCE = { nr30: "NR 30", nr40: "NR 40", industriel: "industriel" };

  /* Section proposée : la plus petite qui tient (aire, puis périmètre). En rectangulaire, jamais plus haute
     que large, et rapport des côtés limité (1:3 par défaut, règle d'usage du projet ; les tableaux de la
     NF EN 1505 vont à 1:4). */
  const RAPPORT = 3;
  const tenable = (s, ctx) => s.forme !== "rectangulaire" || (s.l >= s.h && s.l / s.h <= (ctx.rapportMax || RAPPORT) + 1e-9);
  function proposer(forme, q, ctx) {
    const L = candidats(forme === "flexible" ? "flexible" : forme, ctx).filter(s => tenable(s, ctx));
    const ok = L.map(s => ({ s, t: tient(s, q, ctx) })).filter(x => x.t.ok);
    if (!ok.length) return null;
    ok.sort((a, b) => (aire(a.s) - aire(b.s)) || (perimetre(a.s) - perimetre(b.s)));
    return ok[0];
  }

  /* Règle "mixte" : circulaire jusqu'au diamètre seuil (200 mm), au-delà rectangulaire la plus compacte, dans la
     hauteur de la règle (200 mm) ; si aucune ne tient, la hauteur admise suivante est prise et signalée. Une
     hauteur disponible saisie (projet ou tronçon) prime. */
  function proposerMixte(q, ctx, seuil, plat, dmin) {
    const lim = ctx.hauteurMax > 0 ? ctx.hauteurMax : 0;
    let rond = proposer("circulaire", q, ctx);
    // plancher de diamètre : on ne descend pas sous le plus petit conduit que le projet veut poser
    if (rond && rond.s.d < dmin) {
      const g = candidats("circulaire", ctx).find(x => x.d >= dmin);
      if (g) rond = { s: g, t: tient(g, q, ctx) };
    }
    if (rond && rond.s.d <= seuil) return rond;
    return proposerRect(q, ctx, plat) || rond;
  }
  // le rectangulaire le plus compact dans la hauteur de la règle, à défaut la hauteur admise suivante
  function proposerRect(q, ctx, plat) {
    const lim = ctx.hauteurMax > 0 ? ctx.hauteurMax : 0, haut = lim ? Math.min(plat, lim) : plat;
    const pr = proposer("rectangulaire", q, { ...ctx, hauteurMax: haut });
    if (pr) return pr;
    for (let h = haut + 50; h <= (lim || 2000); h += 50) {
      const x = proposer("rectangulaire", q, { ...ctx, hauteurMax: h });
      if (x) return { s: x.s, t: x.t, depasse: true };
    }
    return null;
  }

  /* Deux reprises de la règle mixte sur l'ensemble du réseau, après le choix tronçon par tronçon.
     1. En remontant d'une bouche vers le ventilateur, une fois en rectangulaire on y reste : tout tronçon
        qui mène à un rectangulaire l'est aussi, colonnes comprises.
     2. Un rectangulaire qui reçoit un piquage rond est au moins assez haut pour lui et son collet (NF EN 1505,
        figure 7 : congé de 10 mm au moins), sur toute la longueur de même section ; au-delà du diamètre
        admis (355 par défaut), le piquage se transforme et la gaine garde sa hauteur.
     out : les tronçons dimensionnés ; amont(id) et suite(id) : le tronçon qui précède, et ceux qui suivent. */
  function reprendreMixte(out, ids, amont, suite, p, majuscules) {
    const libre = id => out[id] && out[id].mixte && !out[id].impose && out[id].section;
    const plat = id => libre(id) && out[id].section.forme === "rectangulaire";
    const rond = id => id != null && out[id] && out[id].section && out[id].section.forme === "circulaire";
    const principal = id => suite(id).reduce((a, b) => (a == null || out[b].q > out[a].q ? b : a), null);
    // suite de tronçons rectangulaires le long du conduit principal, à partir de son premier
    const suiteDe = (id, garde) => { const l = [id]; for (let x = principal(id); x != null && plat(x) && (!garde || garde(x)); x = principal(x)) l.push(x); return l; };

    const connu = new Map();
    const meneAuRect = id => {
      if (connu.has(id)) return connu.get(id);
      connu.set(id, false);
      let aval = false;
      for (const f of suite(id)) aval = meneAuRect(f) || aval;
      if (aval && libre(id) && out[id].section.forme === "circulaire") {
        const pr = proposerRect(out[id].q, out[id].ctx, num(p.plat, 200));
        if (pr) { out[id].section = pr.s; out[id].regle = pr.t.regle; out[id].depasse = !!pr.depasse; }
      }
      const r = aval || !!(out[id] && out[id].section && out[id].section.forme === "rectangulaire");
      connu.set(id, r);
      return r;
    };
    ids.forEach(meneAuRect);

    const admis = num(p.piquageRondMax, 355);
    const meme = (a, b) => a.l === b.l && a.h === b.h;
    const vus = new Set();
    for (const id of ids) {
      if (!plat(id) || vus.has(id)) continue;
      const a = amont(id);
      if (a != null && plat(a) && principal(a) === id && meme(out[a].section, out[id].section)) continue;   // pas le premier de sa longueur
      const l = suiteDe(id, x => meme(out[x].section, out[id].section));
      l.forEach(x => vus.add(x));
      let d = 0;
      for (const x of l) for (const f of suite(x)) if (f !== principal(x) && rond(f) && out[f].section.d <= admis) d = Math.max(d, out[f].section.d);
      if (!d || out[id].section.h >= d + 20) continue;
      const q = Math.max(...l.map(x => out[x].q)), ctx = out[id].ctx;
      const choix = candidats("rectangulaire", { ...ctx, hauteurMax: ctx.hauteurMax }).filter(s => s.h >= d + 20 && tenable(s, ctx) && tient(s, q, ctx).ok)
        .sort((x, y) => (aire(x) - aire(y)) || (perimetre(x) - perimetre(y)))[0];
      if (!choix) continue;   // la hauteur disponible ne le permet pas : le piquage se transformera
      for (const x of l) { out[x].section = choix; out[x].regle = `${tient(choix, out[x].q, out[x].ctx).regle} ; hauteur pour recevoir le piquage Ø${d}`; out[x].depasse = false; }
    }
  }

  // Piquage d'une CTA saisi d'après la fiche du fabricant : { forme: "circulaire", d } ou { forme: "rectangulaire", l, h } en mm, sinon null
  function piquageCta(b) {
    if (b && b.forme === "circulaire" && num(b.d) > 0) return { forme: "circulaire", d: num(b.d) };
    if (b && b.forme === "rectangulaire" && num(b.l) > 0 && num(b.h) > 0) return { forme: "rectangulaire", l: num(b.l), h: num(b.h) };
    return null;
  }

  /* ------------------------------------------------------------------ fuites et ventilateur */
  // Facteur de fuite d'une classe d'étanchéité, l/(s.m2), sous la pression p (Pa) : f = K p^0,65
  function facteurFuite(classe, p) {
    const c = DON.ETANCHEITE.classes[classe];
    return c ? c.K * Math.pow(Math.max(0, p), DON.ETANCHEITE.exposant) : 0;
  }
  // Coefficient de foisonnement selon le nombre de dispositifs temporisés d'une colonne (NF DTU 68.3 P1-1-1 § 5.1.8)
  function kFoisonnement(N) {
    for (const x of DON.VMC.foisonnement) if (x.nMax == null || N <= x.nMax) return x.k;
    return 1;
  }
  function classeSFP(sfp) {   // sfp en W/(m3/s)
    for (const c of DON.SFP.classes) if (c.max == null || sfp < c.max || (c.maxInclus && sfp <= c.max)) return c.classe;
    return null;
  }

  /* ------------------------------------------------------------------ calcul du réseau */
  function calculer(reseau) {
    const p = Object.assign({}, PARAMETRES_DEFAUT, reseau.parametres || {});
    const alertes = [], erreurs = [], hypotheses = [];
    const alerte = (niveau, texte, cible) => alertes.push({ niveau, texte, cible: cible || null });
    const noeuds = reseau.noeuds || [], troncons = reseau.troncons || [];
    const parId = Object.fromEntries(noeuds.map(n => [n.id, n]));
    const amont = {}, aval = {};
    for (const n of noeuds) aval[n.id] = [];
    for (const t of troncons) {
      if (!parId[t.de] || !parId[t.vers]) { erreurs.push(`Tronçon ${t.id} : extrémité inconnue.`); continue; }
      if (amont[t.vers]) erreurs.push(`Nœud ${t.vers} alimenté par deux tronçons (${amont[t.vers].id} et ${t.id}) : un réseau d'air se décrit en arbre depuis le ventilateur.`);
      amont[t.vers] = t; aval[t.de].push(t);
    }
    const logement = p.usage === "habitation";
    const methode = logement ? "dtu" : "colebrook";
    const niveauComp = p.niveauComposants || "normale";
    const res = { troncons: {}, noeuds: {}, systemes: {}, critiques: {}, alertes, erreurs, hypotheses, metre: [], methode, rugosite: CALAGE, parametres: p };

    // Système et réseau de chaque tronçon (hérités du tronçon qui part du ventilateur)
    const infos = {};
    const sources = noeuds.filter(n => n.type === "source");
    if (!sources.length) erreurs.push("Aucun ventilateur : le réseau part d'une CTA ou d'un caisson (nœud de type source).");
    const visites = new Set();
    for (const s of sources) {
      for (const t0 of aval[s.id]) {
        const type = RESEAUX[t0.reseau] ? t0.reseau : null;
        if (!type) alerte("haute", `Tronçon ${t0.id} : réseau non précisé (soufflage, reprise, extraction, air neuf ou rejet) ; soufflage retenu.`, t0.id);
        const pile = [{ t: t0, parent: null }];
        while (pile.length) {
          const { t, parent } = pile.pop();
          if (visites.has(t.id)) { erreurs.push(`Boucle au tronçon ${t.id}.`); continue; }
          visites.add(t.id);
          infos[t.id] = { t, parent, systeme: s.id, reseau: type || "soufflage", enfants: aval[t.vers] || [] };
          for (const e of aval[t.vers] || []) pile.push({ t: e, parent: t });
        }
      }
    }
    for (const t of troncons) if (!infos[t.id] && parId[t.de] && parId[t.vers]) alerte("moyenne", `Tronçon ${t.id} : relié à aucun ventilateur, hors calcul.`, t.id);

    // Bouches : débit (m3/h) et perte propre (Pa) ; prises d'air neuf et rejets prennent le débit du côté
    const terminaux = noeuds.filter(n => n.type === "groupe" && amont[n.id] && infos[amont[n.id].id]);
    const reseauDe = id => infos[amont[id].id].reseau, systemeDe = id => infos[amont[id].id].systeme;
    const qTerm = {};
    for (const n of terminaux) {
      const r = reseauDe(n.id);
      if (r === "air_neuf" || r === "rejet") continue;
      const q = num(n.debit) * Math.max(1, Math.round(num(n.nombre, 1)));
      if (!(q > 0)) alerte("haute", `${n.nom || n.id} : débit non saisi.`, n.id);
      qTerm[n.id] = q;
    }
    for (const n of noeuds) if (n.type === "groupe" && aval[n.id].length) erreurs.push(`${n.nom || n.id} : une bouche est une extrémité, elle n'alimente rien.`);
    for (const n of noeuds) if (n.type === "noeud" && amont[n.id] && infos[amont[n.id].id] && !aval[n.id].length) alerte("moyenne", `Nœud ${n.nom || n.id} en bout de ligne : à transformer en bouche, ou à supprimer.`, n.id);

    // Sous-arbres : bouches desservies par chaque tronçon
    const desservies = {};
    const sousTerm = t => {
      if (desservies[t.id]) return desservies[t.id];
      const out = [];
      const n = parId[t.vers];
      if (n && n.type === "groupe") out.push(n.id);
      for (const e of aval[t.vers] || []) out.push(...sousTerm(e));
      return (desservies[t.id] = out);
    };
    for (const id in infos) sousTerm(infos[id].t);

    // Type de tronçon pour les vitesses : colonne (change de niveau), partie individuelle (en aval
    // d'une entrée de logement, ou une seule bouche desservie), principal sinon.
    const dansLogement = {};
    for (const id in infos) {
      let x = infos[id], dedans = false, k = 0;
      while (x && k++ < 1000) { if (parId[x.t.de] && parId[x.t.de].logement) { dedans = true; break; } x = x.parent ? infos[x.parent.id] : null; }
      dansLogement[id] = dedans;
    }
    // un tronçon de niveau en aval d'une colonne (raccordement d'étage)
    const sousColonne = t => {
      let x = infos[t.id] && infos[t.id].parent, k = 0;
      while (x && k++ < 1000) { if ((parId[x.de].etage || 0) !== (parId[x.vers].etage || 0)) return true; x = infos[x.id] && infos[x.id].parent; }
      return false;
    };
    const typeTroncon = t => {
      const a = parId[t.de], b = parId[t.vers];
      if ((a.etage || 0) !== (b.etage || 0)) return "colonne";
      if (infos[t.id] && RESEAUX[infos[t.id].reseau].terminal !== "bouche") return "principal";   // air neuf, rejet
      if (infos[t.id] && estVmc(infos[t.id].systeme) && sousColonne(t)) return "terminal";        // VMC : raccordement d'étage sur une colonne
      if (dansLogement[t.id] || (desservies[t.id] || []).length <= 1) return "terminal";
      return "principal";
    };

    // VMC collective (NF DTU 68.3 P1-1-2) : foisonnement colonne par colonne et fuites forfaitaires au droit
    // de chaque bouche. Débit d'un tronçon qui ne dessert qu'une bouche : débit maximal sans foisonnement
    // (raccordement individuel, NF DTU 68.3 P1-1-1 § 5.1.8) ; au-delà : débits foisonnés.
    const estVmc = sid => !!(parId[sid] && parId[sid].appareil === "vmc");
    const altitudeDe = n => { const e = (p.etages || [])[n.etage || 0]; return (e ? num(e.altitude) : 0) + num(n.hauteur); };
    const vmc = {}, qTermColl = {}, bouchesVmc = {};
    const colonneDe = id => {   // colonne d'une bouche : la première suite de tronçons verticaux en remontant vers le ventilateur
      let x = amont[id], haut = null, k = 0;
      const liste = [];
      while (x && infos[x.id] && k++ < 1000) {
        if (typeTroncon(x) === "colonne") { haut = x; liste.push(x.id); }
        else if (haut) break;
        x = amont[x.de];
      }
      return haut ? { haut, liste } : null;
    };
    if (!reseau._scenario) for (const s of sources.filter(x => x.appareil === "vmc")) {
      const V = DON.VMC;
      const mode = s.fuites === "joints" ? "joints" : s.fuites === "autre" ? "autre" : "neuf";
      const taux = mode === "autre" ? Math.max(0, num(s.tauxFuite, 12)) / 100 : V.fuites[mode];
      const info = vmc[s.id] = { mode, taux, bouches: [], colonnes: {} };
      for (const b of terminaux.filter(n => systemeDe(n.id) === s.id && RESEAUX[reseauDe(n.id)].terminal === "bouche")) {
        const nb = Math.max(1, Math.round(num(b.nombre, 1)));
        const QM = num(b.debit) * nb, Qm = (num(b.debitMin) > 0 ? Math.min(num(b.debitMin), num(b.debit)) : num(b.debit)) * nb;
        const col = colonneDe(b.id);
        const x = { id: b.id, nom: b.nom || b.id, nb, QM, Qm, tempo: !!b.temporisee && Qm < QM - 1e-9, gaz: !!b.gaz, colonne: col ? col.haut.id : null,
          dpMin: num(b.dpMin, num(s.dpMin, V.plageExemple[0])), dpMax: num(b.dpMax, num(s.dpMax, V.plageExemple[1])) };
        if (b.temporisee && !(num(b.debitMin) > 0)) alerte("info", `${x.nom} : bouche temporisée sans débit minimal saisi, comptée à débit unique.`, b.id);
        info.bouches.push(x); bouchesVmc[b.id] = x;
        if (col) {
          const g = info.colonnes[col.haut.id] || (info.colonnes[col.haut.id] = { cle: col.haut.id, nom: (parId[col.haut.de] && parId[col.haut.de].nom) || `colonne ${col.haut.id}`, troncons: new Set(), bouches: [] });
          g.bouches.push(x); col.liste.forEach(i => g.troncons.add(i));
        }
      }
      for (const g of Object.values(info.colonnes)) {
        g.N = g.bouches.filter(x => x.tempo).reduce((u, x) => u + x.nb, 0);
        g.gaz = g.bouches.some(x => x.gaz);
        g.k = g.gaz ? 1 : kFoisonnement(g.N);
      }
      for (const x of info.bouches) {
        x.k = x.colonne ? info.colonnes[x.colonne].k : 1;
        x.Qdf = x.tempo ? x.k * x.QM + (1 - x.k) * x.Qm : x.QM;   // NF DTU 68.3 P1-1-1 § 5.1.8 ; P1-1-2 § 5.1.4
        x.fuite = info.taux * x.Qdf;                                // P1-1-2 § 5.1.5.1
        qTerm[x.id] = x.QM + x.fuite;
        qTermColl[x.id] = x.Qdf + x.fuite;
      }
    }
    const profondeur = id => { let x = infos[id], k = 0; while (x && x.parent && k < 1000) { k++; x = infos[x.parent.id]; } return k; };
    const qServi = id => {
      const d = desservies[id] || [];
      if (d.length === 1 || (estVmc(infos[id].systeme) && typeTroncon(infos[id].t) === "terminal")) return d.reduce((u, n) => u + (qTerm[n] || 0), 0);   // partie individuelle : sans foisonnement
      return d.reduce((u, n) => u + (qTermColl[n] != null ? qTermColl[n] : (qTerm[n] || 0)), 0);
    };

    // Contexte de dimensionnement d'un tronçon
    const ctxDe = (t, type) => {
      const x = infos[t.id], enVmc = !!(x && estVmc(x.systeme));
      const versBouches = enVmc && RESEAUX[x.reseau].terminal === "bouche";
      const critere = t.critere || (enVmc ? "vmc" : p.critere);   // VMC : tableau 1, et 1 Pa/m au rejet
      const vT = logement || enVmc ? DON.VITESSES_DTU : p.vitesses;
      const vMax = num(vT[type], DON.VITESSES_DTU[type]);
      return {
        critere, type, vmc: enVmc, ambiance: t.ambiance || p.ambiance, perteCible: num(p.perteCible, 1), methode: enVmc ? "dtu" : methode, materiau: t.materiau || p.materiau,
        vMax, vSource: logement || enVmc ? "NF DTU 68.3 P1-1-1 § 5.2" : "valeur du projet",
        hauteurMax: num(t.hauteurMax, num(p.hauteurMax, 0)), rapportMax: num(p.rapportMax, RAPPORT)
      };
    };

    let sansPiege = {};   // CTA dont le piège à son n'a pas de perte saisie
    // Boucle des fuites : les fuites changent les débits, donc les sections et les pressions
    const classe = p.etancheite && DON.ETANCHEITE.classes[p.etancheite] ? p.etancheite : null;
    let fuites = {}, R = {};
    const iterations = classe ? 6 : 1;
    for (let it = 0; it < iterations; it++) {
      R = dimensionner(fuites);
      if (!classe) break;
      const nouv = {};
      let ecart = 0;
      for (const id in R) {
        const x = R[id];
        const f = estVmc(x.systeme) ? 0 : facteurFuite(classe, x.pStatique) * x.surface * 3.6;   // m3/h ; VMC : fuites forfaitaires
        nouv[id] = f; ecart = Math.max(ecart, Math.abs(f - (fuites[id] || 0)));
      }
      fuites = nouv;
      if (ecart < 0.05) break;
    }

    function dimensionner(fuites) {
      const out = {};
      sansPiege = {};
      // débits : bouches desservies + fuites de ce tronçon et de l'aval
      const qFuite = {};
      const sommeFuites = t => {
        if (qFuite[t.id] != null) return qFuite[t.id];
        let f = fuites[t.id] || 0;
        for (const e of aval[t.vers] || []) f += sommeFuites(e);
        return (qFuite[t.id] = f);
      };
      const qDe = {};
      for (const id in infos) {
        const t = infos[id].t;
        qDe[id] = qServi(id);
      }
      // air neuf et rejet : débit du côté (soufflage, extraction) du même ventilateur, fuites comprises
      const totaux = {};
      for (const s of sources) totaux[s.id] = { soufflage: 0, extraction: 0 };
      for (const id in infos) {
        const x = infos[id];
        if (x.parent) continue;
        const r = RESEAUX[x.reseau];
        if (x.reseau === "soufflage" || x.reseau === "reprise" || x.reseau === "extraction") totaux[x.systeme][r.cote] += qDe[id] + sommeFuites(x.t);
      }
      for (const n of terminaux) {
        const r = reseauDe(n.id);
        if (r !== "air_neuf" && r !== "rejet") continue;
        const cote = RESEAUX[r].cote, s = systemeDe(n.id);
        const memes = terminaux.filter(m => reseauDe(m.id) === r && systemeDe(m.id) === s);
        const q = num(n.debit) > 0 ? num(n.debit) : totaux[s][cote] / memes.length;
        qTerm[n.id] = q;
      }
      for (const id in infos) qDe[id] = qServi(id) + sommeFuites(infos[id].t);

      const parTroncon = {};
      for (const id in infos) {
        const x = infos[id], t = x.t, q = qDe[id], type = typeTroncon(t);
        // règle mixte du projet : les colonnes restent circulaires, sauf forme choisie sur le tronçon
        const voulue = t.forme || p.forme || "circulaire";
        const mixte = voulue === "mixte" && !(estVmc(x.systeme));
        const forme = voulue === "mixte" ? "circulaire" : voulue;
        const ctx = ctxDe(t, type);
        let s = null, regle = "", impose = false, ext = false, depasse = false;
        if (sectionImposee(t)) {
          s = sectionImposee(t); impose = true;
          const c = tient(s, q, ctx);
          regle = c.ok ? "imposée" : "imposée, au-delà du critère";
          ext = !!c.extrapole;
        } else if (q > 0) {
          const pr = mixte ? proposerMixte(q, ctx, type === "colonne" ? Infinity : num(p.seuil, 200), num(p.plat, 200), num(p.dmin, 125)) : proposer(forme, q, ctx);
          if (pr) { s = pr.s; regle = pr.t.regle; ext = !!pr.t.extrapole; depasse = !!pr.depasse; }
        }
        parTroncon[id] = { id, reseau: x.reseau, systeme: x.systeme, type, q, qFuite: sommeFuites(t), fuite: fuites[id] || 0, section: s, mixte, impose, regle, extrapole: ext, depasse, ctx, formeVoulue: forme, L: num(t.longueur) };
      }
      const enAmont = {};
      for (const id in parTroncon) for (const e of aval[infos[id].t.vers] || []) enAmont[e.id] = id;
      reprendreMixte(parTroncon, Object.keys(parTroncon), id => enAmont[id], id => (aval[infos[id].t.vers] || []).map(e => e.id).filter(e => parTroncon[e]), p);
      for (const id in parTroncon) {
        const o = parTroncon[id], s = o.section, q = o.q, ctx = o.ctx;
        const flexible = s && s.forme === "flexible";
        let r = 0;
        if (s && q > 0) r = flexible ? 0 : perteLineique(s, q, ctx.methode, ctx.materiau);
        const { mixte, formeVoulue, ...reste } = o;
        out[id] = { ...reste, forme: s ? s.forme : formeVoulue, v: s ? vitesse(s, q) : null, aire: s ? aire(s) : null, dh: s ? dh(s) : null, R: r, surface: s ? perimetre(s) * o.L : 0 };
      }
      // VMC : colonne foisonnée à diamètre constant sur ses trois niveaux les plus défavorisés (NF DTU 68.3 P1-1-1 § 5.1.8)
      for (const sid in vmc) for (const g of Object.values(vmc[sid].colonnes)) {
        if (!(g.k < 1)) continue;
        const bas = [...g.troncons].map(id => out[id]).filter(o => o && o.section).sort((a, b) => profondeur(b.id) - profondeur(a.id)).slice(0, 3);
        const libres = bas.filter(o => !o.impose);
        if (!libres.length) continue;
        const grand = bas.reduce((m, o) => (aire(o.section) > aire(m.section) ? o : m), bas[0]).section;
        for (const o of libres) {
          if (aire(o.section) >= aire(grand) - 1e-12) continue;
          o.section = { ...grand }; o.forme = grand.forme;
          o.regle = "diamètre constant sur les trois niveaux les plus défavorisés (NF DTU 68.3 P1-1-1 § 5.1.8)";
          o.v = vitesse(o.section, o.q); o.aire = aire(o.section); o.dh = dh(o.section);
          o.R = perteLineique(o.section, o.q, o.ctx.methode, o.ctx.materiau);
          o.surface = perimetre(o.section) * o.L;
        }
      }
      // pertes : linéaires, flexibles, singulières (coudes, té ou changement de section à l'entrée, accessoires)
      for (const id in out) {
        const o = out[id], t = infos[id].t, s = o.section;
        o.singulieres = [];
        let coudePris = 0;   // coude du tracé que le flexible remplace
        delete o.flex;
        if (!s || !(o.q > 0)) { o.dpLin = 0; o.dpSing = 0; o.dp = 0; continue; }
        if (s.forme === "flexible") {
          const nc = num(t.coudes90) + num(t.coudes45);
          o.dpLin = SING.flexible(s.d, o.q, o.L, nc);
          o.R = o.L > 0 ? o.dpLin / o.L : 0;
        } else {
          o.dpLin = o.R * o.L;
          // flexible de raccordement de la bouche : la dernière longueur de l'antenne (NF DTU 68.3 P1-1-1 § A.3.5.1)
          const fin = reseau.noeuds.find(n => n.id === t.vers);
          if (num(p.flexBouche) > 0 && fin && fin.type === "groupe" && !["air_neuf", "rejet"].includes(infos[id].reseau)) {
            const d = s.d || 2 * s.l * s.h / (s.l + s.h), dep = reseau.noeuds.find(n => n.id === t.de);
            // chute connue : bouche et gaine à des hauteurs différentes, au même niveau, sur une antenne mesurée sur le tracé
            // (une longueur saisie à la main dit que la géométrie ne fait pas foi)
            const chute = reseau.plan && t.lonMan == null && dep && dep.type !== "source" && (dep.etage || 0) === (fin.etage || 0) ? Math.abs(num(dep.hauteur) - num(fin.hauteur)) : 0;
            // longueur courante, et maximum quand la géométrie l'impose : au-delà, la gaine rigide descend d'abord
            const maxi = Math.max(num(p.flexBouche), num(p.flexBoucheMax) || 2);
            let courbe = chute > 0.099 ? CAT.courbeFlexible(d, chute) : null, pendu = false;
            if (courbe && courbe.L > maxi + 0.005) { courbe = CAT.flexiblePendu(d, maxi); pendu = true; }
            const lf = courbe ? courbe.L : Math.min(num(p.flexBouche), o.L);
            const couvre = pendu ? courbe.chute : courbe ? chute : 0;   // part de la chute prise par le flexible
            const rigide = courbe ? Math.max(0, o.L - couvre - courbe.avance) : o.L - lf;
            const dpF = SING.flexible(d, o.q, lf, 0);
            o.flex = { L: lf, chute, avance: courbe ? courbe.avance : lf, descente: pendu ? chute - couvre : 0, sous: chute > 0 && num(dep.hauteur) > num(fin.hauteur) };
            if (courbe && !pendu && o.L - chute > 0.01) coudePris = 1;   // pendu : la gaine rigide garde son coude
            o.dpLin = o.R * rigide;
            o.singulieres.push({ nom: `Flexible de raccordement, ${fmt(lf, 1)} m`, dp: dpF, source: "NF DTU 68.3 P1-1-1 § A.3.5.1" });
          }
        }
        const pd = pdyn(o.v);
        // coudes du tronçon
        for (const [cle, angle] of [["coudes90", 90], ["coudes45", 45]]) {
          const n = Math.round(num(t[cle])) - (cle === "coudes90" ? coudePris : 0);
          if (n > 0 && s.forme !== "flexible") {
            const z = SING.coude(s, angle, t.rayon || p.rayon || "standard");
            o.singulieres.push({ nom: `${n} coude${n > 1 ? "s" : ""} à ${angle}°`, zeta: z.zeta * n, dp: z.zeta * n * pd, source: z.source, approx: z.approx });
          }
        }
        // raccord à l'entrée du tronçon, côté ventilateur : té (divergence ou confluence) ou changement de section
        const par = infos[id].parent;
        if (par && out[par.id] && out[par.id].section) {
          const op = out[par.id], freres = infos[par.id].enfants;
          const sens = RESEAUX[o.reseau].sens;
          if (freres.length > 1) {
            const qId = i => (out[i] ? out[i].q : 0);
            const autres = freres.filter(f => f.id !== id).map(f => ({ s: out[f.id] && out[f.id].section, q: qId(f.id), branche: brancheDe(f, par, qId) }));
            const z = SING.te({ sens, branche: brancheDe(t, par, qId), angle: anglePiquage(t), sCommun: op.section, sBranche: s, qCommun: op.q, qBranche: o.q, freres: autres });
            const x = { nom: z.nom, zeta: z.zeta, dp: z.zeta * pdyn(z.vRef === "commun" ? op.v : o.v), vRef: z.vRef, source: z.source, approx: z.approx };
            if (z.piquage45) x.piquage45 = true;
            if (z.garde90) {
              x.garde90 = z.garde90;
              // saisi sur le tronçon : signalé sur lui ; réglage du projet : une seule alerte pour tous
              if (Number(t.piquage) === 45) x.approx = (x.approx ? x.approx + " " : "") + SING.GARDE_90[z.garde90];
            }
            o.singulieres.push(x);
          } else {
            // dans le sens de l'air : du tronçon parent vers celui-ci à l'aller, de celui-ci vers le parent au retour
            const aller = sens === "aller";
            const z = SING.changement({ sAmont: aller ? op.section : s, sAval: aller ? s : op.section });
            const vAmont = aller ? op.v : o.v, vAval = aller ? o.v : op.v;
            if (z && z.zeta > 0) o.singulieres.push({ nom: z.nom, zeta: z.zeta, dp: z.zeta * pdyn(z.vRef === "amont" ? vAmont : vAval), vRef: z.vRef, source: z.source, approx: z.approx });
          }
        }
        // CTA : sur chaque piquage, la transformation à la section du réseau puis le piège à son
        const br = raccordCta(t, infos[id]);
        let piegeCta = false;
        if (br) {
          const aller = RESEAUX[o.reseau].sens === "aller", piq = br.piquage;
          if (piq && libelle(piq) !== libelle(s)) {
            const z = SING.changement({ sAmont: aller ? piq : s, sAval: aller ? s : piq });
            const vPiq = vitesse(piq, o.q), vAmont = aller ? vPiq : o.v, vAval = aller ? o.v : vPiq;
            if (z && z.zeta > 0) o.singulieres.push({ nom: "Transformation au piquage de la CTA", zeta: z.zeta, dp: z.zeta * pdyn(z.vRef === "amont" ? vAmont : vAval), vRef: z.vRef, source: z.source, approx: z.approx });
          }
          // la perte saisie sur la CTA l'emporte sur un silencieux posé en accessoire sur ce tronçon : compté une fois
          if (br.piegePa !== "" && num(br.piegePa, NaN) >= 0) { o.singulieres.push({ nom: "Piège à son de la CTA", dp: num(br.piegePa), source: "valeur du fabricant" }); piegeCta = true; }
          else if (!br.sansPiege && !(t.accessoires || []).some(estPiege)) (sansPiege[br.cta] = sansPiege[br.cta] || new Set()).add(RESEAUX[o.reseau].nom.toLowerCase());
        }
        // accessoires posés sur le tronçon
        o.sansPerte = [];
        for (const a of t.accessoires || []) {
          if (piegeCta && estPiege(a)) continue;
          const vide = x => x == null || x === "";
          const pa = vide(a.pa) ? NaN : num(a.pa, NaN), z = vide(a.zeta) ? NaN : num(a.zeta, NaN);
          if (!isFinite(pa) && !isFinite(z)) { o.sansPerte.push(a.nom || "accessoire"); continue; }
          if (isFinite(pa)) o.singulieres.push({ nom: a.nom || "accessoire", dp: pa, source: a.source || "valeur du fabricant ou du projet" });
          else if (isFinite(z)) o.singulieres.push({ nom: a.nom || "accessoire", zeta: z, dp: z * pd, source: a.source || "valeur du fabricant ou du projet" });
        }
        o.dpSing = o.singulieres.reduce((u, x) => u + x.dp, 0);
        o.dp = o.dpLin + o.dpSing;
      }
      // pressions statiques (pour les fuites) : la plus forte pression du circuit en aval du tronçon
      for (const id in out) {
        const o = out[id];
        let pmax = 0;
        for (const nid of desservies[id]) {
          let pc = perteTerminal(parId[nid], reseauDe(nid)), x = amont[nid];
          while (x) { const ox = out[x.id]; if (ox) pc += ox.dp; if (x.id === id) break; x = amont[x.de]; }
          pmax = Math.max(pmax, pc);
        }
        o.pStatique = pmax;
      }
      return out;
    }

    function estPiege(a) { return a.type === "silencieux" || /silencieux|pi[eè]ge [aà] sons?/i.test(a.nom || ""); }
    // Premier tronçon au départ d'une CTA : le piquage et le piège à son saisis d'après la fiche du fabricant
    function raccordCta(t, info) {
      const n = parId[t.de];
      if (info.parent || !n || n.type !== "source" || (n.appareil || "cta") !== "cta") return null;
      const b = ((n.cta || {}).branches || {})[info.reseau] || {};
      const sans = b.piegeL != null && b.piegeL !== "" && Number(b.piegeL) === 0;
      return { cta: n.id, piquage: piquageCta(b), piegePa: sans || b.piegePa == null ? "" : b.piegePa, sansPiege: sans };
    }

    // Perte propre d'une bouche, d'une prise d'air neuf ou d'un rejet (Pa)
    function perteTerminal(n, r) {
      if (bouchesVmc[n.id]) return 0;   // VMC : la bouche se vérifie par sa plage de pression (P1-1-2 § B.3.3)
      if (num(n.perte, NaN) >= 0) return num(n.perte);
      const comp = r === "air_neuf" || r === "rejet" ? DON.COMPOSANTS.entree_sortie : DON.COMPOSANTS.bouche;
      let pt = comp.pa[niveauComp];
      if (r === "rejet" && logement && n.rejetVertical === false) pt += 20;   // NF DTU 68.3 P1-1-1 § 5.1.11
      return pt;
    }
    // Angle du piquage à l'origine du tronçon : sa propre saisie, sinon le réglage du projet
    function anglePiquage(t) {
      const a = t.piquage == null || t.piquage === "" ? p.piquage : t.piquage;
      return Number(a) === 45 ? 45 : 90;
    }
    function brancheDe(t, par, qDeId) {
      // passage direct : le tronçon continue dans l'axe du tronçon qui l'alimente ; dérivation sinon.
      // Sans coordonnées : la branche saisie, sinon la branche de plus fort débit est le passage direct.
      // réseau tracé sur plan : le passage direct est lu sur la géométrie (src/trace.js)
      if (reseau.plan && t.branche) return t.branche === "direct" ? "direct" : "derivation";
      const a = parId[par.de], n = parId[par.vers], b = parId[t.vers];
      if (!a || !n || !b || a.x == null || b.x == null || n.x == null) {
        const fr = (infos[par.id] && infos[par.id].enfants) || [];
        if (fr.some(f => f.branche === "direct" || f.branche === "derivation")) return t.branche === "direct" ? "direct" : "derivation";
        if (!qDeId || fr.length < 2) return "derivation";
        const best = fr.reduce((m, f) => (qDeId(f.id) > qDeId(m.id) + 1e-9 ? f : m), fr[0]);
        return best.id === t.id ? "direct" : "derivation";
      }
      const ux = Math.sign(n.x - a.x), uy = Math.sign(n.y - a.y), vx = Math.sign(b.x - n.x), vy = Math.sign(b.y - n.y);
      return ux === vx && uy === vy ? "direct" : "derivation";
    }

    // Résultats par tronçon
    for (const id in R) res.troncons[id] = R[id];
    for (const s of sources) {
      if (sansPiege[s.id]) alerte("info", `${s.nom || s.id} : perte de charge du piège à son non saisie (${[...sansPiege[s.id]].join(", ")}), non comptée ; à reprendre de la fiche du fabricant.`, s.id);
    }

    // Circuits : du ventilateur à chaque bouche ; excédent à équilibrer
    for (const n of terminaux) {
      const r = reseauDe(n.id), s = systemeDe(n.id);
      let pc = perteTerminal(n, r), x = amont[n.id];
      const chemin = [];
      while (x) { chemin.unshift(x.id); if (R[x.id]) pc += R[x.id].dp; x = amont[x.de]; }
      res.noeuds[n.id] = { q: qTerm[n.id], perte: perteTerminal(n, r), p: pc, chemin, reseau: r, systeme: s };
      const cle = s + ":" + r;
      if (!res.critiques[cle] || pc > res.critiques[cle].p) res.critiques[cle] = { systeme: s, reseau: r, noeud: n.id, p: pc, troncons: chemin };
    }
    for (const id in res.noeuds) {
      const x = res.noeuds[id], c = res.critiques[x.systeme + ":" + x.reseau];
      x.exces = c ? c.p - x.p : 0;
    }

    // Ventilateurs : côté soufflage (air neuf + soufflage) et côté extraction (reprise ou extraction + rejet)
    for (const s of sources) {
      const app = APPAREILS[s.appareil] ? s.appareil : "cta";
      const sys = { id: s.id, nom: s.nom || s.id, appareil: app, cotes: {} };
      for (const cote of ["soufflage", "extraction"]) {
        const nets = Object.keys(RESEAUX).filter(r => RESEAUX[r].cote === cote);
        const crit = nets.map(r => res.critiques[s.id + ":" + r]).filter(Boolean);
        if (!crit.length) continue;
        const principal = cote === "soufflage" ? "soufflage" : (res.critiques[s.id + ":reprise"] ? "reprise" : "extraction");
        let q = 0;
        for (const id in R) if (R[id].systeme === s.id && !infos[id].parent && R[id].reseau === principal) q += R[id].q;
        if (!q) for (const id in R) if (R[id].systeme === s.id && !infos[id].parent && RESEAUX[R[id].reseau].cote === cote) q = Math.max(q, R[id].q);
        const pReseau = crit.reduce((u, c) => u + c.p, 0);
        const composants = (s.composants || []).filter(c => (c.cote || "soufflage") === cote && num(c.pa) > 0);
        const pComp = composants.reduce((u, c) => u + num(c.pa), 0);
        const pTot = pReseau + pComp;
        const eta = num(s.rendement, num(p.rendement, 0.5));
        const P = eta > 0 ? q / 3600 * pTot / eta : null;
        const sfp = P != null && q > 0 ? P / (q / 3600) : null;
        sys.cotes[cote] = { q, pReseau, details: crit.map(c => ({ reseau: c.reseau, p: c.p, noeud: c.noeud })), composants, pComposants: pComp, pTotale: pTot, rendement: eta, puissance: P, sfp, classeSfp: sfp != null ? classeSFP(sfp) : null };
      }
      res.systemes[s.id] = sys;
      if (!Object.keys(sys.cotes).length) alerte("moyenne", `${sys.nom} : aucun réseau raccordé.`, s.id);
    }

    // VMC collective : vérification aux débits maximal et minimal (NF DTU 68.3 P1-1-2 § 5.1.6, 5.1.7, annexe B)
    for (const sid in vmc) analyserVmc(sid);
    function analyserVmc(sid) {
      const s = parId[sid], V = DON.VMC, info = vmc[sid], sys = res.systemes[sid];
      if (!info.bouches.length || !sys) return;
      // débit minimal : mêmes sections, débit minimal de chaque bouche majoré des fuites (§ 5.1.7, annexe C § C.4.2)
      const copie = JSON.parse(JSON.stringify(reseau));
      copie._scenario = "min";
      copie.parametres = Object.assign({}, copie.parametres || {}, { etancheite: null });
      for (const t of copie.troncons) {
        const o = R[t.id];
        if (!o || o.systeme !== sid || !o.section) continue;
        const sc = o.section;
        t.forme = sc.forme;
        if (sc.forme === "rectangulaire" || sc.forme === "oblong") { t.l = sc.l; t.h = sc.h; delete t.d; } else { t.d = sc.d; delete t.l; delete t.h; }
      }
      for (const n of copie.noeuds) {
        const x = bouchesVmc[n.id];
        if (x && info.bouches.includes(x)) { n.debit = x.Qm * (1 + info.taux); n.nombre = 1; delete n.debitMin; }
      }
      const rMin = calculer(copie);
      // pertes du réseau de chaque bouche jusqu'au rejet, sans la bouche ni le caisson (§ B.3.3)
      const rejets = Object.keys(res.noeuds).filter(id => res.noeuds[id].systeme === sid && res.noeuds[id].reseau === "rejet");
      const rej1 = rejets.length ? Math.max(...rejets.map(id => res.noeuds[id].p)) : 0;
      const rej2 = rejets.length ? Math.max(...rejets.map(id => (rMin.noeuds[id] ? rMin.noeuds[id].p : 0))) : 0;
      if (!rejets.length) alerte("info", `${s.nom || sid} : rejet non décrit, sa perte de charge n'est pas comptée.`, sid);
      const nRejet = rejets.length ? parId[rejets[0]] : s;
      for (const x of info.bouches) {
        const ch = res.noeuds[x.id] ? res.noeuds[x.id].chemin : [];
        x.chemin1 = ch.reduce((u, id) => u + (R[id] ? R[id].dp : 0), 0);
        x.chemin2 = ch.reduce((u, id) => u + (rMin.troncons[id] ? rMin.troncons[id].dp : 0), 0);
        x.DP1 = x.chemin1 + rej1; x.DP2 = x.chemin2 + rej2;
      }
      const coef = V.tirage[s.zone] || 0;
      const familles = {};
      for (const x of info.bouches) (familles[x.dpMin + "-" + x.dpMax] || (familles[x.dpMin + "-" + x.dpMax] = [])).push(x);
      const extreme = (l, k, plus) => l.reduce((m, x) => (plus ? x[k] > m[k] : x[k] < m[k]) ? x : m, l[0]);
      const F = Object.values(familles).map(l => {
        const d1 = extreme(l, "DP1", true), f1 = extreme(l, "DP1", false), d2 = extreme(l, "DP2", true), f2 = extreme(l, "DP2", false);
        const h = altitudeDe(nRejet) - altitudeDe(parId[d1.id]), T = coef * h, Tp = Math.max(T, 0), Tn = Math.max(-T, 0);
        return { dpMin: l[0].dpMin, dpMax: l[0].dpMax, nb: l.length, d1, f1, d2, f2, h, T,
          w1: [d1.DP1 + V.entreesAir + l[0].dpMin + Tn, l[0].dpMax + f1.DP1 - Tp],     // inégalité (1) du § B.3.4
          w2: [d2.DP2 + l[0].dpMin + Tn, l[0].dpMax + f2.DP2 - Tp] };                // inégalité (2) du § B.3.4
      });
      const inter = ws => [Math.max(...ws.map(w => w[0])), Math.min(...ws.map(w => w[1]))];
      const w1 = inter(F.map(f => f.w1)), w2 = inter(F.map(f => f.w2)), wc = inter([w1, w2]);
      const Q1 = info.bouches.reduce((u, x) => u + x.Qdf + x.fuite, 0), Q2 = info.bouches.reduce((u, x) => u + x.Qm * (1 + info.taux), 0);
      const pv1 = num(s.pvmc1, NaN), pv2 = num(s.pvmc2, NaN);
      const Tmax = Math.max(0, ...F.map(f => f.T)), Tmin = Math.max(0, ...F.map(f => -f.T));
      for (const x of info.bouches) {
        if (isFinite(pv1)) { x.dpBouche1 = [pv1 - x.DP1 - V.entreesAir - Tmin, pv1 - x.DP1 + Tmax]; x.ok1 = x.dpBouche1[0] >= x.dpMin - 1e-9 && x.dpBouche1[1] <= x.dpMax + 1e-9; }
        if (isFinite(pv2)) { x.dpBouche2 = [pv2 - x.DP2 - Tmin, pv2 - x.DP2 + Tmax]; x.ok2 = x.dpBouche2[0] >= x.dpMin - 1e-9 && x.dpBouche2[1] <= x.dpMax + 1e-9; }
      }
      const nom = s.nom || sid, r0 = v => fmt(v, 0);
      if (w1[0] > w1[1] + 1e-9) alerte("haute", `${nom} : au débit maximal, il faudrait plus de ${r0(w1[0])} Pa à l'extracteur pour la bouche la plus défavorisée et moins de ${r0(w1[1])} Pa pour la plus favorisée : aucune dépression ne convient. Agrandir les tronçons qui mènent à la bouche la plus défavorisée (NF DTU 68.3 P1-1-2, § B.3.5).`, sid);
      if (w2[0] > w2[1] + 1e-9) alerte("haute", `${nom} : au débit minimal, il faudrait plus de ${r0(w2[0])} Pa à l'extracteur et moins de ${r0(w2[1])} Pa : aucune dépression ne convient (NF DTU 68.3 P1-1-2, § B.3.4 et B.3.5).`, sid);
      if (w1[0] <= w1[1] + 1e-9 && w2[0] <= w2[1] + 1e-9 && wc[0] > wc[1] + 1e-9) alerte("info", `${nom} : pas de dépression constante commune aux deux débits ; extracteur à courbe adaptée, en vérifiant les déséquilibres entre colonnes (§ B.3.6).`, sid);
      if (isFinite(pv1) && (pv1 < w1[0] - 1e-9 || pv1 > w1[1] + 1e-9)) alerte("haute", `${nom} : ${r0(pv1)} Pa au débit maximal, hors de la plage admise (${r0(w1[0])} à ${r0(w1[1])} Pa, § B.3.4).`, sid);
      if (isFinite(pv2) && (pv2 < w2[0] - 1e-9 || pv2 > w2[1] + 1e-9)) alerte("haute", `${nom} : ${r0(pv2)} Pa au débit minimal, hors de la plage admise (${r0(w2[0])} à ${r0(w2[1])} Pa, § B.3.4).`, sid);
      for (const g of Object.values(info.colonnes)) {
        if (g.k >= 1) continue;
        const bas = [...g.troncons].filter(id => R[id] && R[id].section).sort((a, b) => profondeur(b) - profondeur(a)).slice(0, 3);
        const secs = new Set(bas.map(id => libelle(R[id].section)));
        if (secs.size > 1) alerte("moyenne", `${g.nom} : diamètre variable sur les trois niveaux les plus défavorisés (${[...secs].join(", ")}, sections imposées) alors que ses débits sont foisonnés : proscrit (NF DTU 68.3 P1-1-1 § 5.1.8).`, g.cle);
      }
      // côté extraction du ventilateur : dépression à fournir au débit maximal (borne basse de l'inégalité (1))
      const fD = F.reduce((m, f) => (f.w1[0] > m.w1[0] ? f : m), F[0]);
      const ext = sys.cotes.extraction;
      if (ext) {
        ext.q = Q1;
        ext.pReseau = fD.d1.DP1;
        ext.details = [{ reseau: "extraction", p: fD.d1.chemin1, noeud: fD.d1.id }, ...(rejets.length ? [{ reseau: "rejet", p: rej1, noeud: rejets[0] }] : [])];
        ext.composants = [{ nom: "Entrées d'air et passages de transit (NF DTU 68.3 P1-1-2 § 5.1.6.1)", pa: V.entreesAir }, { nom: `Bouche la plus défavorisée, bas de sa plage (${r0(fD.dpMin)} à ${r0(fD.dpMax)} Pa)`, pa: fD.dpMin }];
        if (fD.T < 0) ext.composants.push({ nom: "Tirage thermique contraire (VMC inversée, § 5.1.9.2)", pa: -fD.T });
        ext.pComposants = ext.composants.reduce((u, c) => u + c.pa, 0);
        ext.pTotale = fD.w1[0];
        ext.puissance = ext.rendement > 0 ? Q1 / 3600 * ext.pTotale / ext.rendement : null;
        ext.sfp = ext.puissance != null && Q1 > 0 ? ext.puissance / (Q1 / 3600) : null;
        ext.classeSfp = ext.sfp != null ? classeSFP(ext.sfp) : null;
      }
      sys.vmc = { mode: info.mode, taux: info.taux, zone: s.zone || null, Q1, Q2, familles: F, w1, w2, wc, pvmc1: isFinite(pv1) ? pv1 : null, pvmc2: isFinite(pv2) ? pv2 : null,
        bouches: info.bouches, colonnes: Object.values(info.colonnes).map(g => ({ cle: g.cle, nom: g.nom, N: g.N, k: g.k, gaz: g.gaz, nb: g.bouches.length,
          qFoisonne: g.bouches.reduce((u, x) => u + x.Qdf, 0), qMax: g.bouches.reduce((u, x) => u + x.QM, 0) })), rejet: rej1, rejetMin: rej2 };
    }

    // Alertes
    for (const id in R) {
      const o = R[id], t = infos[id].t;
      if (o.flex && o.flex.descente > 0) alerte("info", `Tronçon ${id} : la bouche est à ${fmt(o.flex.chute, 2)} m ${o.flex.sous ? "sous" : "au-dessus de"} la gaine ; la gaine rigide en parcourt ${fmt(o.flex.descente, 2)} m, le flexible de ${fmt(o.flex.L, 2)} m au plus fait le reste.`, id);
      if (!o.section) { if (o.q > 0) alerte("haute", `Tronçon ${id} : aucune section ${NOM_FORME[o.forme] || ""} ne tient ${fmt(o.q, 0)} m³/h selon le critère${o.ctx.hauteurMax > 0 ? ` avec ${fmt(o.ctx.hauteurMax, 0)} mm de hauteur au plus` : ""} : section à imposer.`, id); continue; }
      if (logement || estVmc(o.systeme)) {
        const lim = DON.VITESSES_DTU[o.type];
        if (o.v > lim + 1e-9) alerte("haute", `Tronçon ${id} : ${fmt(o.v, 2)} m/s, au-delà des ${fmt(lim, 0)} m/s du NF DTU 68.3 P1-1-1 § 5.2 (${NOM_TYPE_DTU[o.type]}), sauf étude acoustique.`, id);
      } else if (o.impose && !tient(o.section, o.q, o.ctx).ok) alerte("moyenne", `Tronçon ${id} : section imposée ${libelle(o.section)} au-delà du critère du projet (${tient(o.section, o.q, o.ctx).regle || "critère"}), ${fmt(o.v, 2)} m/s.`, id);
      if (o.section.forme === "rectangulaire") {
        const rap = Math.max(o.section.l, o.section.h) / Math.min(o.section.l, o.section.h);
        if (rap > o.ctx.rapportMax + 1e-9) alerte("moyenne", `Tronçon ${id} : rapport des côtés ${fmt(rap, 1)}, au-delà de ${fmt(o.ctx.rapportMax, 1)} (limite du projet ; les tableaux de la NF EN 1505 vont à 4).`, id);
      }
      if (o.ctx.hauteurMax > 0 && o.impose) {
        const h = o.section.forme === "rectangulaire" || o.section.forme === "oblong" ? o.section.h : o.section.d;
        if (h > o.ctx.hauteurMax + 1e-9) alerte("haute", `Tronçon ${id} : ${fmt(h, 0)} mm de haut pour ${fmt(o.ctx.hauteurMax, 0)} mm disponibles.`, id);
      }
      // lignes douteuses de l'ancien standard, notées hauteur x largeur
      if (o.ctx.critere === "abaque" && o.section.forme === "rectangulaire" && DON.ANCIEN.douteux.includes(`${Math.min(o.section.l, o.section.h)}x${Math.max(o.section.l, o.section.h)}`))
        alerte("info", `Tronçon ${id} : la ligne ${libelle(o.section)} des tableaux de l'ancien standard paraît erronée (débits incohérents avec les sections voisines) : à vérifier.`, id);
      if (classe) {
        const c = DON.ETANCHEITE.classes[classe], lim = o.section.forme === "rectangulaire" ? (RESEAUX[o.reseau].sens === "aller" ? c.rectangulaire.positive.classe_pression_1 : c.rectangulaire.negative) : (RESEAUX[o.reseau].sens === "aller" ? c.circulaire.positive : c.circulaire.negative);
        if (lim && o.pStatique > lim) alerte("info", `Tronçon ${id} : ${fmt(o.pStatique, 0)} Pa, au-delà de la pression limite de la classe ${classe} (${fmt(lim, 0)} Pa${o.section.forme === "rectangulaire" ? ", classe de pression 1 de la NF EN 1507" : ", NF EN 12237"}).`, id);
      }
      if (o.depasse) alerte("moyenne", `Tronçon ${id} : aucune section de ${fmt(num(p.plat, 200), 0)} mm de haut au plus ne tient ${fmt(o.q, 0)} m³/h ; ${libelle(o.section)} retenue.`, id);
      if (o.extrapole) alerte("info", `Tronçon ${id} : section ${libelle(o.section)} hors des tableaux de l'ancien standard ; débit admis extrapolé à la vitesse de la section voisine.`, id);
      for (const z of o.singulieres) if (z.approx) alerte("info", `Tronçon ${id}, ${z.nom} : ${z.approx}`, id);
      for (const a of o.sansPerte || []) alerte("moyenne", `Tronçon ${id} : ${a} sans perte de charge saisie, compté pour 0 Pa (valeur du fabricant à saisir).`, id);
      const fils = infos[id].enfants.map(e => R[e.id]).filter(x => x && x.section);
      for (const f of fils) if (aire(f.section) > aire(o.section) * 1.0001 && !f.impose && !o.impose) alerte("info", `Tronçon ${f.id} plus grand que le tronçon ${id} qui l'alimente (critère appliqué tronçon par tronçon).`, f.id);
    }
    if (sources.some(x => (x.appareil || "cta") === "cta")) hypotheses.push("CTA : sur chaque piquage, pièce de transformation à la section du réseau puis piège à son quand il y en a un (perte du fabricant à saisir) ; piquages et volume saisis d'après la fiche du fabricant.");
    if ((p.forme || "") === "mixte") hypotheses.push(`Sections : circulaire jusqu'au diamètre ${fmt(num(p.seuil, 200), 0)}, au-delà rectangulaire la plus compacte, ${fmt(num(p.plat, 200), 0)} mm de haut au plus et rapport des côtés de 1 à ${fmt(num(p.rapportMax, 3), 1)} ; plus haute quand un piquage rond l'exige, jusqu'au Ø${fmt(num(p.piquageRondMax, 355), 0)}, au-delà le piquage se transforme ; en remontant vers le ventilateur, une fois en rectangulaire on y reste, colonnes comprises ; les autres colonnes en circulaire ; aucun diamètre sous ${fmt(num(p.dmin, 125), 0)} mm.`);
    if (!logement) hypotheses.push(`Bâtiment autre qu'un logement : le NF DTU 68.3 P1-1-1 vise les bâtiments d'habitation (§ 1) ; sa méthode de pertes singulières (annexe A) est reprise hors de son domaine, faute d'autre texte.`);
    // Piquages à 45° : comptés sur les résultats ; ceux du réglage du projet restés à 90° font une seule alerte
    const tes = Object.values(R).flatMap(o => o.singulieres.map(z => ({ id: o.id, z })));
    const piq45 = { appliques: tes.filter(x => x.z.piquage45).length };
    for (const cas of ["confluence", "rectangulaire"]) {
      const l = tes.filter(x => x.z.garde90 === cas);
      piq45[cas] = l.length;
      const herites = l.filter(x => Number(infos[x.id].t.piquage) !== 45);
      if (herites.length) alerte("info", `${herites.length} piquage${herites.length > 1 ? "s" : ""} (${herites.slice(0, 5).map(x => x.id).join(", ")}${herites.length > 5 ? "..." : ""}) : ${SING.GARDE_90[cas]}`);
    }
    res.piquages = piq45;
    hypotheses.push(...SING.hypotheses(piq45));
    if (Object.keys(vmc).length) {
      const taux = [...new Set(Object.values(vmc).map(v => fmt(v.taux * 100, 0) + " %"))].join(", ");
      const zones = [...new Set(Object.keys(vmc).map(id => parId[id].zone).filter(z => DON.VMC.tirage[z]))];
      hypotheses.push("VMC collective : NF DTU 68.3 P1-1-2. Débit maximal (§ 5.1.6) : débits foisonnés majorés des fuites, 20 Pa d'entrées d'air et de passages de transit pour la bouche la plus défavorisée ; débit minimal (§ 5.1.7) : débit minimal de chaque bouche majoré des fuites (annexe C, § C.4.2). Dépression à fournir par l'extracteur selon les inégalités du § B.3.4, pertes du réseau comptées de la bouche au rejet, sans la bouche ni le caisson.");
      hypotheses.push("Foisonnement colonne par colonne (NF DTU 68.3 P1-1-1 § 5.1.8) pour les bouches bi-débit temporisées de 20 à 30 min ; raccordements individuels sans foisonnement ; colonne comptant une bouche raccordée à un appareil à gaz, ou bouche hors colonne : pas de foisonnement.");
      hypotheses.push(`Fuites du réseau de VMC : ${taux} du débit de chaque bouche (NF DTU 68.3 P1-1-2 § 5.1.5.1).`);
      hypotheses.push("Sections de la VMC : tableau 1 du NF DTU 68.3 P1-1-2 (1 Pa/m, 4, 5 et 6 m/s selon la partie du réseau) ; hors du tableau, 1 Pa/m et la vitesse maximale ; pas de diamètre inférieur à 80 mm, première ligne du tableau (choix de l'outil). Raccordement individuel au débit maximal de la bouche, sans foisonnement (NF DTU 68.3 P1-1-1 § 5.1.8), majoré de sa fuite (§ B.3.2 : perte linéaire comptée avec le taux de fuite). Pertes linéaires par la relation du NF DTU 68.3 P1-1-1 § A.2.1.");
      hypotheses.push("Plage de pression d'utilisation des bouches : valeurs du fabricant (annexe E) ; à défaut 50 à 160 Pa, valeurs de l'exemple du § B.3.6.");
      hypotheses.push(zones.length ? `Tirage thermique (§ 5.1.9.2) : zone ${zones.join(", ")}, dénivellation entre le rejet et la bouche la plus défavorisée ; il réduit la dépression admise (ou l'augmente en VMC inversée).` : "Tirage thermique non pris en compte (zone climatique non choisie) ; le § 5.1.9.2 recommande de le compter, surtout dans les immeubles hauts.");
    }
    hypotheses.push(logement
      ? "Pertes linéaires : NF DTU 68.3 P1-1-1 § A.2.1 (k = 3·10⁶ pour les conduits lisses), appliquée aux sections non circulaires par leur diamètre hydraulique (§ A.2.2) à la vitesse réelle."
      : `Pertes linéaires : Colebrook-White, rugosité équivalente ${fmt(CALAGE.eps * 1000, 3)} mm calée sur la relation du NF DTU 68.3 P1-1-1 § A.2.1 (écart de ${fmt(CALAGE.ecartMax * 100, 0)} % au plus de 100 à 1 250 mm et de 2 à 8 m/s) ; aucun texte ne donne la rugosité d'une gaine de ventilation.`);

    // Métré : longueurs droites par section (raccords non comptés)
    const met = {};
    for (const id in R) {
      const o = R[id]; if (!o.section || !(o.L > 0)) continue;
      const cle = libelle(o.section);
      const m = met[cle] || (met[cle] = { section: cle, forme: o.section.forme, L: 0, surface: 0, reseaux: new Set(), tri: aire(o.section) });
      m.L += o.L; m.surface += o.surface; m.reseaux.add(RESEAUX[o.reseau].nom);
    }
    res.metre = Object.values(met).map(m => ({ ...m, reseaux: [...m.reseaux] })).sort((a, b) => (a.forme > b.forme ? 1 : a.forme < b.forme ? -1 : 0) || a.tri - b.tri);
    res.fuites = classe ? { classe, total: Object.values(R).reduce((u, o) => u + o.fuite, 0) } : null;
    return res;
  }
  const NOM_FORME = { circulaire: "circulaire", rectangulaire: "rectangulaire", oblong: "oblongue", flexible: "flexible", mixte: "circulaire puis rectangulaire" };
  const NOM_TYPE_DTU = { terminal: "partie individuelle du réseau", colonne: "partie verticale du conduit collectif", principal: "partie horizontale du conduit collectif" };

  function sectionImposee(t) {
    const f = t.forme;
    if ((f === "rectangulaire" || f === "oblong") && num(t.l) > 0 && num(t.h) > 0) return { forme: f, l: num(t.l), h: num(t.h) };
    if ((f === "circulaire" || f === "flexible" || !f) && num(t.d) > 0) return { forme: f || "circulaire", d: num(t.d) };
    return null;
  }

  const PARAMETRES_DEFAUT = {
    usage: "tertiaire", critere: "abaque", ambiance: "nr30", perteCible: 1, forme: "circulaire", materiau: "lisse",
    seuil: 200, plat: 200, dmin: 125, coefLongueur: 1, hauteurMax: 0, etancheite: null, niveauComposants: "normale", rendement: 0.5, rayon: "standard", piquage: 90, flexBouche: 1, flexBoucheMax: 2, rapportMax: 3, piquageRondMax: 355,
    vitesses: { principal: 6, colonne: 5, terminal: 4 }
  };

  const API = { SOURCE, RHO, NU, RESEAUX, APPAREILS, NOM_AMBIANCE, NOM_FORME, PARAMETRES_DEFAUT, CALAGE, DIAMETRES, RECT_EN1505,
    fmt, aire, perimetre, dh, libelle, vitesse, pdyn, rDTU, rColebrook, lambda, perteLineique, debitAncien, candidats, tient, proposer,
    facteurFuite, classeSFP, kFoisonnement, sectionImposee, calculer };
  if (enNode) module.exports = API;
  else racine.AERAU = API;
})(typeof window !== "undefined" ? window : this);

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

  const SOURCE = "NF DTU 68.3 P1-1-1 (juin 2013), annexe A (normative)";
  const RHO = 1.2;                       // kg/m3, NF DTU 68.3 P1-1-1 § A.1 (dans tous les cas)
  const NU = DON.AIR.viscosite;          // m2/s, viscosité cinématique de l'air (donnees.js, source citée)
  const K_DTU = DON.K_DTU;               // § A.2.1 : coefficient k selon le conduit

  /* ------------------------------------------------------------------ formats */
  function fmt(x, d) {
    if (x == null || !isFinite(x)) return "-";
    return Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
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
  const APPAREILS = {
    cta: { nom: "Centrale de traitement d'air (double flux)", court: "CTA", lettre: "CTA" },
    caisson: { nom: "Caisson d'extraction (simple flux)", court: "Caisson", lettre: "EXT" },
    insufflation: { nom: "Caisson d'insufflation (simple flux)", court: "Caisson", lettre: "INS" }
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
  function debitAncien(s, amb) {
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
    if (ctx.critere === "perte") {
      const R = perteLineique(s, q, ctx.methode, ctx.materiau);
      return { ok: R <= ctx.perteCible + 1e-9, regle: `perte linéique ${fmt(ctx.perteCible, 2)} Pa/m au plus` };
    }
    return { ok: v <= ctx.vMax + 1e-9, regle: `vitesse ${fmt(ctx.vMax, 1)} m/s au plus${ctx.vSource ? " (" + ctx.vSource + ")" : ""}` };
  }
  const NOM_AMBIANCE = { nr30: "NR 30", nr40: "NR 40", industriel: "industriel" };

  /* Section proposée : la plus petite qui tient (aire, puis périmètre) ; en rectangulaire "plate",
     la moins haute qui tient (puis la moins large), sans dépasser le rapport de côtés de 4 des
     tableaux de la NF EN 1505. */
  function proposer(forme, q, ctx) {
    const L = candidats(forme === "flexible" ? "flexible" : forme, ctx)
      .filter(s => s.forme !== "rectangulaire" || Math.max(s.l, s.h) / Math.min(s.l, s.h) <= 4 + 1e-9);
    const ok = L.map(s => ({ s, t: tient(s, q, ctx) })).filter(x => x.t.ok);
    if (!ok.length) return null;
    const plate = (forme === "rectangulaire" || forme === "oblong") && ctx.rectangle === "plate";
    ok.sort((a, b) => plate ? (a.s.h - b.s.h) || (aire(a.s) - aire(b.s)) : (aire(a.s) - aire(b.s)) || (perimetre(a.s) - perimetre(b.s)));
    return ok[0];
  }

  /* ------------------------------------------------------------------ fuites et ventilateur */
  // Facteur de fuite d'une classe d'étanchéité, l/(s.m2), sous la pression p (Pa) : f = K p^0,65
  function facteurFuite(classe, p) {
    const c = DON.ETANCHEITE.classes[classe];
    return c ? c.K * Math.pow(Math.max(0, p), DON.ETANCHEITE.exposant) : 0;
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
    const typeTroncon = t => {
      const a = parId[t.de], b = parId[t.vers];
      if ((a.etage || 0) !== (b.etage || 0)) return "colonne";
      if (dansLogement[t.id] || (desservies[t.id] || []).length <= 1) return "terminal";
      return "principal";
    };

    // Contexte de dimensionnement d'un tronçon
    const ctxDe = (t, type) => {
      const critere = t.critere || p.critere;
      const vT = logement ? DON.VITESSES_DTU : p.vitesses;
      const vMax = num(vT[type], DON.VITESSES_DTU[type]);
      return {
        critere, ambiance: t.ambiance || p.ambiance, perteCible: num(p.perteCible, 1), methode, materiau: t.materiau || p.materiau,
        vMax, vSource: logement ? "NF DTU 68.3 P1-1-1 § 5.2" : "valeur du projet",
        hauteurMax: num(t.hauteurMax, num(p.hauteurMax, 0)), rectangle: p.rectangle || "compacte"
      };
    };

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
        const f = facteurFuite(classe, x.pStatique) * x.surface * 3.6;   // m3/h
        nouv[id] = f; ecart = Math.max(ecart, Math.abs(f - (fuites[id] || 0)));
      }
      fuites = nouv;
      if (ecart < 0.05) break;
    }

    function dimensionner(fuites) {
      const out = {};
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
        qDe[id] = desservies[id].reduce((s, n) => s + (qTerm[n] || 0), 0);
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
      for (const id in infos) qDe[id] = desservies[id].reduce((s, n) => s + (qTerm[n] || 0), 0) + sommeFuites(infos[id].t);

      for (const id in infos) {
        const x = infos[id], t = x.t, q = qDe[id], type = typeTroncon(t);
        const forme = t.forme || p.forme || "circulaire";
        const ctx = ctxDe(t, type);
        let s = null, regle = "", impose = false, ext = false;
        if (sectionImposee(t)) {
          s = sectionImposee(t); impose = true;
          const c = tient(s, q, ctx);
          regle = c.ok ? "imposée" : "imposée, au-delà du critère";
          ext = !!c.extrapole;
        } else if (q > 0) {
          const pr = proposer(forme, q, ctx);
          if (pr) { s = pr.s; regle = pr.t.regle; ext = !!pr.t.extrapole; }
        }
        const v = s ? vitesse(s, q) : null;
        const flexible = s && s.forme === "flexible";
        let r = 0;
        if (s && q > 0) r = flexible ? 0 : perteLineique(s, q, methode, ctx.materiau);
        out[id] = { id, reseau: x.reseau, systeme: x.systeme, type, q, qFuite: sommeFuites(t), fuite: fuites[id] || 0, section: s, forme: s ? s.forme : forme, impose, regle, extrapole: ext, ctx,
          v, aire: s ? aire(s) : null, dh: s ? dh(s) : null, R: r, L: num(t.longueur), surface: s ? perimetre(s) * num(t.longueur) : 0 };
      }
      // pertes : linéaires, flexibles, singulières (coudes, té ou changement de section à l'entrée, accessoires)
      for (const id in out) {
        const o = out[id], t = infos[id].t, s = o.section;
        o.singulieres = [];
        if (!s || !(o.q > 0)) { o.dpLin = 0; o.dpSing = 0; o.dp = 0; continue; }
        if (s.forme === "flexible") {
          const nc = num(t.coudes90) + num(t.coudes45);
          o.dpLin = SING.flexible(s.d, o.q, o.L, nc);
          o.R = o.L > 0 ? o.dpLin / o.L : 0;
        } else o.dpLin = o.R * o.L;
        const pd = pdyn(o.v);
        // coudes du tronçon
        for (const [cle, angle] of [["coudes90", 90], ["coudes45", 45]]) {
          const n = Math.round(num(t[cle]));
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
            const z = SING.te({ sens, branche: brancheDe(t, par, qId), sCommun: op.section, sBranche: s, qCommun: op.q, qBranche: o.q, freres: autres });
            o.singulieres.push({ nom: z.nom, zeta: z.zeta, dp: z.zeta * pdyn(z.vRef === "commun" ? op.v : o.v), vRef: z.vRef, source: z.source, approx: z.approx });
          } else {
            // dans le sens de l'air : du tronçon parent vers celui-ci à l'aller, de celui-ci vers le parent au retour
            const aller = sens === "aller";
            const z = SING.changement({ sAmont: aller ? op.section : s, sAval: aller ? s : op.section });
            const vAmont = aller ? op.v : o.v, vAval = aller ? o.v : op.v;
            if (z && z.zeta > 0) o.singulieres.push({ nom: z.nom, zeta: z.zeta, dp: z.zeta * pdyn(z.vRef === "amont" ? vAmont : vAval), vRef: z.vRef, source: z.source, approx: z.approx });
          }
        }
        // accessoires posés sur le tronçon
        o.sansPerte = [];
        for (const a of t.accessoires || []) {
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

    // Perte propre d'une bouche, d'une prise d'air neuf ou d'un rejet (Pa)
    function perteTerminal(n, r) {
      if (num(n.perte, NaN) >= 0) return num(n.perte);
      const comp = r === "air_neuf" || r === "rejet" ? DON.COMPOSANTS.entree_sortie : DON.COMPOSANTS.bouche;
      let pt = comp.pa[niveauComp];
      if (r === "rejet" && logement && n.rejetVertical === false) pt += 20;   // NF DTU 68.3 P1-1-1 § 5.1.11
      return pt;
    }
    function brancheDe(t, par, qDeId) {
      // passage direct : le tronçon continue dans l'axe du tronçon qui l'alimente ; dérivation sinon.
      // Sans coordonnées : la branche saisie, sinon la branche de plus fort débit est le passage direct.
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

    // Alertes
    for (const id in R) {
      const o = R[id], t = infos[id].t;
      if (!o.section) { if (o.q > 0) alerte("haute", `Tronçon ${id} : aucune section ${NOM_FORME[o.forme] || ""} ne tient ${fmt(o.q, 0)} m³/h selon le critère${o.ctx.hauteurMax > 0 ? ` avec ${fmt(o.ctx.hauteurMax, 0)} mm de hauteur au plus` : ""} : section à imposer.`, id); continue; }
      if (logement) {
        const lim = DON.VITESSES_DTU[o.type];
        if (o.v > lim + 1e-9) alerte("haute", `Tronçon ${id} : ${fmt(o.v, 2)} m/s, au-delà des ${fmt(lim, 0)} m/s du NF DTU 68.3 P1-1-1 § 5.2 (${NOM_TYPE_DTU[o.type]}), sauf étude acoustique.`, id);
      } else if (o.impose && !tient(o.section, o.q, o.ctx).ok) alerte("moyenne", `Tronçon ${id} : section imposée ${libelle(o.section)} au-delà du critère du projet (${tient(o.section, o.q, o.ctx).regle || "critère"}), ${fmt(o.v, 2)} m/s.`, id);
      if (o.section.forme === "rectangulaire") {
        const rap = Math.max(o.section.l, o.section.h) / Math.min(o.section.l, o.section.h);
        if (rap > 4 + 1e-9) alerte("moyenne", `Tronçon ${id} : rapport des côtés ${fmt(rap, 1)}, au-delà de 4 (aucune section aussi allongée dans les tableaux de la NF EN 1505).`, id);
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
      if (o.extrapole) alerte("info", `Tronçon ${id} : section ${libelle(o.section)} hors des tableaux de l'ancien standard ; débit admis extrapolé à la vitesse de la section voisine.`, id);
      for (const z of o.singulieres) if (z.approx) alerte("info", `Tronçon ${id}, ${z.nom} : ${z.approx}`, id);
      for (const a of o.sansPerte || []) alerte("moyenne", `Tronçon ${id} : ${a} sans perte de charge saisie, compté pour 0 Pa (valeur du fabricant à saisir).`, id);
      const fils = infos[id].enfants.map(e => R[e.id]).filter(x => x && x.section);
      for (const f of fils) if (aire(f.section) > aire(o.section) * 1.0001 && !f.impose && !o.impose) alerte("info", `Tronçon ${f.id} plus grand que le tronçon ${id} qui l'alimente (critère appliqué tronçon par tronçon).`, f.id);
    }
    if (!logement) hypotheses.push(`Bâtiment autre qu'un logement : le NF DTU 68.3 P1-1-1 vise les bâtiments d'habitation (§ 1) ; sa méthode de pertes singulières (annexe A) est reprise hors de son domaine, faute d'autre texte.`);
    hypotheses.push(...SING.HYPOTHESES);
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
  const NOM_FORME = { circulaire: "circulaire", rectangulaire: "rectangulaire", oblong: "oblongue", flexible: "flexible" };
  const NOM_TYPE_DTU = { terminal: "partie individuelle du réseau", colonne: "partie verticale du conduit collectif", principal: "partie horizontale du conduit collectif" };

  function sectionImposee(t) {
    const f = t.forme;
    if ((f === "rectangulaire" || f === "oblong") && num(t.l) > 0 && num(t.h) > 0) return { forme: f, l: num(t.l), h: num(t.h) };
    if ((f === "circulaire" || f === "flexible" || !f) && num(t.d) > 0) return { forme: f || "circulaire", d: num(t.d) };
    return null;
  }

  const PARAMETRES_DEFAUT = {
    usage: "tertiaire", critere: "abaque", ambiance: "nr30", perteCible: 1, forme: "circulaire", materiau: "lisse",
    rectangle: "compacte", hauteurMax: 0, etancheite: null, niveauComposants: "normale", rendement: 0.5, rayon: "standard",
    vitesses: { principal: 6, colonne: 5, terminal: 4 }
  };

  const API = { SOURCE, RHO, NU, RESEAUX, APPAREILS, NOM_AMBIANCE, NOM_FORME, PARAMETRES_DEFAUT, CALAGE, DIAMETRES, RECT_EN1505,
    fmt, aire, perimetre, dh, libelle, vitesse, pdyn, rDTU, rColebrook, lambda, perteLineique, debitAncien, candidats, tient, proposer,
    facteurFuite, classeSFP, sectionImposee, calculer };
  if (enNode) module.exports = API;
  else racine.AERAU = API;
})(typeof window !== "undefined" ? window : this);

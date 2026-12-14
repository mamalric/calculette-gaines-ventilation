// Tests du moteur aéraulique : node tests/test_aeraulique.js
// Chaque valeur attendue est recalculée ici à partir du texte (formule ou case de tableau citée),
// sans passer par le code testé.
const assert = require("assert");
const A = require("../src/aeraulique.js");
const S = require("../src/singularites.js");
const D = require("../src/donnees.js");
const IA = require("../src/api_ia.js");

let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);
const c = d => ({ forme: "circulaire", d });
const r = (l, h) => ({ forme: "rectangulaire", l, h });
const pd = v => 0.5 * 1.2 * v * v;   // § A.3.1, rho = 1,2 (§ A.1)

test("géométrie : sections, périmètres, diamètre hydraulique (§ A.1, § A.2.2)", () => {
  proche(A.aire(c(200)), Math.PI * 0.01, 1e-12);
  proche(A.perimetre(c(200)), Math.PI * 0.2, 1e-12);
  proche(A.aire(r(400, 200)), 0.08, 1e-12);
  proche(A.dh(r(400, 200)), 2 * 0.4 * 0.2 / 0.6, 1e-12, "Dh = 2HW/(H+W)");
  proche(A.dh(c(315)), 0.315, 1e-12);
  const o = { forme: "oblong", l: 490, h: 130 };
  proche(A.aire(o), (Math.PI * 130 * 130 / 4 + 130 * 360) / 1e6, 1e-12);
  assert.strictEqual(A.libelle(r(400, 200)), "400 x 200");
  assert.strictEqual(A.libelle(c(250)), "Ø 250");
});

test("pertes linéaires : relation du § A.2.1 en circulaire", () => {
  const q = 500, R = A.perteLineique(c(250), q, "dtu", "lisse");
  proche(R, 3e6 * Math.pow(q, 1.9) / Math.pow(250, 5), 1e-9);
  proche(A.perteLineique(c(250), q, "dtu", "beton"), 5e6 * Math.pow(q, 1.9) / Math.pow(250, 5), 1e-9);
});

test("pertes linéaires : section rectangulaire par son diamètre hydraulique, à la vitesse réelle", () => {
  const s = r(400, 200), q = 1000, v = q / 3600 / 0.08, dh = 2 * 400 * 200 / 600;
  const qEq = v * Math.PI * Math.pow(dh / 1000, 2) / 4 * 3600;
  proche(A.perteLineique(s, q, "dtu", "lisse"), 3e6 * Math.pow(qEq, 1.9) / Math.pow(dh, 5), 1e-9);
});

test("Colebrook-White : rugosité calée sur le DTU, écart borné", () => {
  assert.ok(A.CALAGE.eps > 1e-6 && A.CALAGE.eps < 1e-3, "rugosité plausible " + A.CALAGE.eps);
  assert.ok(A.CALAGE.ecartMax < 0.15, "écart max " + A.CALAGE.ecartMax);
  for (const [d, v] of [[160, 3], [400, 5], [800, 7]]) {
    const s = c(d), q = v * A.aire(s) * 3600;
    const rc = A.perteLineique(s, q, "colebrook", "lisse"), rd = A.perteLineique(s, q, "dtu", "lisse");
    assert.ok(Math.abs(rc / rd - 1) <= A.CALAGE.ecartMax + 1e-9, `${d} mm ${v} m/s`);
  }
  // Colebrook : contrôle indépendant de λ pour Re = 1e5, conduit lisse (formule implicite vérifiée)
  const re = 1e5, l = A.lambda(re, 0, 0.3);
  proche(1 / Math.sqrt(l), -2 * Math.log10(2.51 / (re * Math.sqrt(l))), 1e-9);
});

test("ancien standard : débits admis lus dans les tableaux, sections choisies", () => {
  const x = D.ANCIEN.circulaire.find(e => e.d === 250);
  assert.deepStrictEqual(x.q, [650, 730, 910]);
  assert.strictEqual(A.debitAncien(c(250), "nr30").q, 650);
  assert.strictEqual(A.debitAncien(c(250), "nr40").q, 730);
  const ctx = { critere: "abaque", ambiance: "nr30", hauteurMax: 0 };
  assert.strictEqual(A.proposer("circulaire", 700, ctx).s.d, 315, "700 m3/h en NR 30 : Ø 315 (Ø 250 admet 650)");
  assert.strictEqual(A.proposer("circulaire", 650, ctx).s.d, 250, "pile au débit admis");
  const pr = A.proposer("circulaire", 300, ctx).s.d;
  assert.ok(D.ANCIEN.circulaire.some(e => e.d === pr), "diamètre des tableaux dans leur plage");
});

test("critère de vitesse : la plus petite section sous la vitesse fixée", () => {
  const ctx = { critere: "vitesse", vMax: 4, hauteurMax: 0, methode: "colebrook", materiau: "lisse" };
  const p = A.proposer("circulaire", 1000, ctx);
  assert.strictEqual(p.s.d, 300, "Ø 300 : 3,93 m/s ; Ø 250 : 5,66 m/s");
  assert.ok(A.vitesse(p.s, 1000) <= 4);
  const pr = A.proposer("rectangulaire", 1000, { ...ctx, hauteurMax: 200 });
  assert.ok(pr.s.h <= 200 && A.vitesse(pr.s, 1000) <= 4 && Math.max(pr.s.l, pr.s.h) / Math.min(pr.s.l, pr.s.h) <= 4);
});

test("coudes : tableau A.2 et coudes rectangulaires (§ A.3.3.2)", () => {
  assert.strictEqual(S.coude(c(250), 90, "standard").zeta, 0.29);   // r/D = 1, 90°
  assert.strictEqual(S.coude(c(250), 45, "standard").zeta, 0.17);
  assert.strictEqual(S.coude(c(250), 90, "court").zeta, 1.22);      // r/D = 0,5
  proche(S.coude(r(400, 200), 90, "standard").zeta, 0.21 * 1.2, 1e-12, "C1 = 1,2 pour H/W = 0,5");
  proche(S.coude(r(400, 200), 90, "court").zeta, 0.21 * 1.2 / Math.pow(0.5, 2.5), 1e-12);
  proche(S.coude(r(400, 200), 90, "vif").zeta, 1.188 * 1.07, 1e-12);
  proche(S.coude(r(300, 200), 90, "standard").zeta, 0.21 * 1.2, 1e-12, "H/W = 0,67 : entrée 0,5, la plus défavorable");
});

test("lecture des tableaux selon le § A.3 : sans interpolation, entrée la plus défavorable", () => {
  assert.deepStrictEqual(S.lire(S.T.A16, 0.2, 0.1), { zeta: 4.2, hors: false });
  assert.strictEqual(S.lire(S.T.A16, 0.25, 0.15).zeta, 8.63, "cases encadrantes : 4,20 ; 1,58 ; 8,63 ; 2,67");
  assert.strictEqual(S.lire(S.T.A1, 0.5).zeta, 0.08);
  assert.strictEqual(S.lire(S.T.A1, 0.1).hors, true);
  assert.strictEqual(S.lire(S.T.A17, 0.5, 0.8).zeta, 0.04, "case vide : case remplie la plus proche");
});

test("tés circulaires : formules des § A.3.2.3 et A.3.2.4", () => {
  // confluence à 90°, branche latérale : ζ = A (a² ((D/D1)^4 - 2) + 4a - 1), A du tableau A.3
  const a = 500 / 2000, k = 250 / 400, A3 = 0.75;
  const zl = S.te({ sens: "retour", branche: "derivation", sCommun: c(400), qCommun: 2000, sBranche: c(250), qBranche: 500 });
  proche(zl.zeta, A3 * (a * a * (Math.pow(1 / k, 4) - 2) + 4 * a - 1), 1e-12);
  assert.strictEqual(zl.vRef, "commun");
  // confluence, branche rectiligne : ζ = 1,55 a - a², a = débit des piquages / débit commun
  const zd = S.te({ sens: "retour", branche: "direct", sCommun: c(400), qCommun: 2000, sBranche: c(355), qBranche: 1500 });
  proche(zd.zeta, 1.55 * 0.25 - 0.0625, 1e-12);
  // bornes du § A.3.2.3 : ζ ramené entre -5 et 10
  const zb = S.te({ sens: "retour", branche: "derivation", sCommun: c(800), qCommun: 2000, sBranche: c(100), qBranche: 1800 });
  assert.strictEqual(zb.zeta, 10);
  // divergence, branche latérale : ζ = A' (1 + (v1/v)²) à 90°, rapportée à la vitesse de la branche
  const v = 2000 / 3600 / A.aire(c(400)), v1 = 500 / 3600 / A.aire(c(250)), x = v1 / v;
  const zv = S.te({ sens: "aller", branche: "derivation", sCommun: c(400), qCommun: 2000, sBranche: c(250), qBranche: 500 });
  proche(zv.zeta, (x <= 0.8 ? 1 : 0.9) * (1 + x * x), 1e-12);
  assert.strictEqual(zv.vRef, "branche");
  // diamètres égaux : cas 2, ζ = A' (0,34 + (v1/v)²)
  const ze = S.te({ sens: "aller", branche: "derivation", sCommun: c(250), qCommun: 600, sBranche: c(250), qBranche: 300 });
  proche(ze.zeta, 1 * (0.34 + 0.25), 1e-12);
  // divergence, branche rectiligne : ζ = 0,4 (1 - v2/v)², vitesse amont commune
  const zr = S.te({ sens: "aller", branche: "direct", sCommun: c(400), qCommun: 2000, sBranche: c(400), qBranche: 1000 });
  proche(zr.zeta, 0.4 * 0.25, 1e-12);
  assert.strictEqual(zr.vRef, "commun");
});

test("tés rectangulaires : tableaux A.9, A.10, A.11, A.16, A.17", () => {
  const p = S.te({ sens: "aller", branche: "derivation", sCommun: r(600, 300), qCommun: 3000, sBranche: c(200), qBranche: 300 });
  // A1/A = 0,0314/0,18 = 0,17 ; Q1/Q = 0,1 : entre les lignes 0,1 et 0,2 de la colonne 0,1 : max(1,58 ; 4,20)
  assert.strictEqual(p.zeta, 4.2);
  const d = S.te({ sens: "aller", branche: "derivation", sCommun: r(600, 300), qCommun: 3000, sBranche: r(300, 200), qBranche: 600 });
  // V2/V1 = (600/0,06)/(3000/0,18) = 0,6 : entre 0,5 et 1 à 90° : max(4,5 ; 1,5)
  assert.strictEqual(d.zeta, 4.5);
  const cf = S.te({ sens: "retour", branche: "derivation", sCommun: r(600, 300), qCommun: 3000, sBranche: r(400, 200), qBranche: 1500, freres: [{ s: r(400, 200), q: 1500, branche: "direct" }] });
  assert.strictEqual(cf.zeta, 0, "A.10 : qv2/qv3 = 0,5 ; A2/A1 = 1");
  const cd = S.te({ sens: "retour", branche: "direct", sCommun: r(600, 300), qCommun: 3000, sBranche: r(400, 200), qBranche: 1500, freres: [{ s: r(400, 200), q: 1500, branche: "derivation" }] });
  assert.strictEqual(cd.zeta, 0.1, "A.9 : qv2/qv3 = 0,5 ; A2/A1 = 1");
});

test("piquages à 45° : divergence circulaire (§ A.3.2.4) et dérivation rectangulaire (tableau A.11)", () => {
  const te = o => S.te(Object.assign({ sens: "aller", branche: "derivation", sCommun: c(400), qCommun: 2000, sBranche: c(250), qBranche: 500 }, o));
  const vit = (q, d) => q / 3600 / (Math.PI * d * d / 4e6), cos45 = Math.SQRT2 / 2;
  // branche latérale : ζ = A' (1 + x² - 2 x cos α), x = v1/v ; A' = 1 jusqu'à x = 0,8, 0,9 au-delà ; vitesse de la branche
  const x = vit(500, 250) / vit(2000, 400), z = te({ angle: 45 });
  assert.ok(x <= 0.8);
  proche(z.zeta, 1 + x * x - 2 * x * cos45, 1e-12);
  assert.strictEqual(z.vRef, "branche");
  assert.strictEqual(z.piquage45, true);
  assert.ok(/45°/.test(z.nom) && /45°/.test(z.source));
  assert.ok(z.zeta < te({ angle: 90 }).zeta, "moins qu'à 90°");
  const x2 = vit(1500, 250) / vit(2000, 400);
  assert.ok(x2 > 0.8);
  proche(te({ angle: 45, qBranche: 1500 }).zeta, 0.9 * (1 + x2 * x2 - 2 * x2 * cos45), 1e-12);
  // diamètres égaux : même formule (lecture retenue)
  const x3 = vit(500, 400) / vit(2000, 400);
  proche(te({ angle: 45, sBranche: c(400) }).zeta, 1 + x3 * x3 - 2 * x3 * cos45, 1e-12);
  // branche rectiligne : indépendante de l'angle
  assert.strictEqual(te({ angle: 45, branche: "direct" }).zeta, te({ angle: 90, branche: "direct" }).zeta);
  assert.strictEqual(te({ angle: 45, branche: "direct" }).piquage45, undefined);
  // sans angle : 90°
  assert.deepStrictEqual(te({}), te({ angle: 90 }));
  // rectangulaire : V2/V1 = 0,6, entre 0,5 et 1, colonne 45° : max(2,0 ; 0,43)
  const d = te({ angle: 45, sCommun: r(600, 300), qCommun: 3000, sBranche: r(300, 200), qBranche: 600 });
  assert.strictEqual(d.zeta, 2.0);
  assert.strictEqual(d.piquage45, true);
});

test("piquages à 45° : pertes à 90° conservées en confluence et au piquage sur conduit rectangulaire", () => {
  const cas = [
    { sens: "retour", branche: "derivation", sCommun: c(400), qCommun: 2000, sBranche: c(250), qBranche: 500 },
    { sens: "retour", branche: "derivation", sCommun: r(600, 300), qCommun: 3000, sBranche: r(400, 200), qBranche: 1500 },
    { sens: "aller", branche: "derivation", sCommun: r(600, 300), qCommun: 3000, sBranche: c(200), qBranche: 300 }
  ];
  for (const o of cas) {
    const a = S.te(Object.assign({ angle: 90 }, o)), b = S.te(Object.assign({ angle: 45 }, o));
    assert.strictEqual(b.zeta, a.zeta, b.nom);
    assert.strictEqual(b.piquage45, undefined);
    assert.strictEqual(a.garde90, undefined);
    assert.strictEqual(b.garde90, o.sens === "retour" ? "confluence" : "rectangulaire");
  }
  assert.strictEqual(S.te(Object.assign({ angle: 45 }, cas[0], { branche: "direct" })).garde90, undefined);
});

test("piquages à 45° dans un réseau : réglage du projet, tronçon par tronçon, et rien de changé à 90°", () => {
  const calc = f => { const e = IA.exemple(); if (f) f(e); return A.calculer(IA.completer(e).reseau); };
  const tes = x => Object.values(x.troncons).flatMap(o => o.singulieres.filter(z => /^Té/.test(z.nom)).map(z => ({ id: o.id, reseau: o.reseau, nom: z.nom, dp: z.dp })));
  const base = calc(), a90 = calc(e => { e.parametres.piquage = 90; }), a45 = calc(e => { e.parametres.piquage = 45; });
  for (const id in base.troncons) assert.strictEqual(a90.troncons[id].dp, base.troncons[id].dp, id);
  assert.deepStrictEqual(a90.hypotheses, base.hypotheses);
  assert.ok(base.hypotheses.some(h => h.startsWith("Tés : piquages à 90° ;")));
  assert.deepStrictEqual(base.piquages, { appliques: 0, confluence: 0, rectangulaire: 0 });

  const deriv = tes(base).filter(t => /dérivation|piquage/.test(t.nom));
  const aller = deriv.filter(t => t.reseau === "soufflage" || t.reseau === "rejet");
  assert.ok(aller.length && deriv.length > aller.length, "l'exemple a des piquages des deux sens");
  assert.strictEqual(a45.piquages.appliques, aller.length);
  assert.strictEqual(a45.piquages.confluence, deriv.length - aller.length);
  for (const id in base.troncons) {
    if (aller.some(t => t.id === id)) assert.ok(a45.troncons[id].dp < base.troncons[id].dp, id);
    else assert.strictEqual(a45.troncons[id].dp, base.troncons[id].dp, id);
  }
  assert.ok(a45.hypotheses.some(h => /^Piquages à 45°/.test(h)) && a45.hypotheses.some(h => /^Confluences .* 90°/.test(h)));
  assert.strictEqual(a45.alertes.filter(x => /pertes à 90° conservées/.test(x.texte)).length, 1, "une seule alerte pour le réglage du projet");

  // un tronçon à 45° dans un projet à 90°, puis l'inverse
  const un = aller[0].id, seul = calc(e => { e.troncons.find(t => t.id === un).piquage = 45; });
  for (const id in base.troncons) assert.strictEqual(seul.troncons[id].dp, (id === un ? a45 : base).troncons[id].dp, id);
  const sauf = calc(e => { e.parametres.piquage = 45; e.troncons.find(t => t.id === un).piquage = 90; });
  for (const id in base.troncons) assert.strictEqual(sauf.troncons[id].dp, (id === un ? base : a45).troncons[id].dp, id);
  // demandé sur un tronçon en confluence : signalé sur ce tronçon
  const ret = deriv.find(t => t.reseau === "reprise").id;
  const g = calc(e => { e.troncons.find(t => t.id === ret).piquage = 45; });
  assert.ok(g.alertes.some(x => x.cible === ret && /confluence à 45°/.test(x.texte)));
  assert.strictEqual(g.troncons[ret].dp, base.troncons[ret].dp);
});

test("changements de section : § A.3.2.1, A.3.3.1, A.3.4", () => {
  const e = S.changement({ sAmont: c(315), sAval: c(400) });
  proche(e.zeta, 1.12 * Math.pow(1 - Math.pow(315 / 400, 2), 2), 1e-12);
  assert.strictEqual(e.vRef, "amont");
  const red = S.changement({ sAmont: c(400), sAval: c(250) });   // (D2/D1)² = 0,39 : entre 0,2 et 0,4 du tableau A.1
  assert.strictEqual(red.zeta, 0.08); assert.strictEqual(red.vRef, "aval");
  assert.strictEqual(S.changement({ sAmont: r(600, 300), sAval: r(300, 300) }).zeta, 0.28, "A.6, An/A1 = 2, 30°");
  proche(S.changement({ sAmont: r(600, 400), sAval: r(400, 300) }).zeta, 0.5 * (1 - 0.12 / 0.24), 1e-12, "§ A.3.3.1.2 a");
  assert.strictEqual(S.changement({ sAmont: c(400), sAval: c(400) }), null);
  assert.strictEqual(S.changement({ sAmont: r(400, 200), sAval: r(400, 200) }), null);
});

test("flexibles : formule majorante du § A.3.5.1, 2 m par coude", () => {
  proche(S.flexible(160, 150, 3, 1), 1e7 * Math.pow(150, 1.9) / Math.pow(160, 5) * 5, 1e-9);
});

test("ventilateur : SFP et classes (NF EN 16798-3)", () => {
  for (const cl of D.SFP.classes) if (cl.max != null) assert.ok(A.classeSFP(cl.max - 1) != null);
  assert.strictEqual(A.classeSFP(0), D.SFP.classes[0].classe);
});

test("réseau d'exemple : débits conservés, pressions et SFP cohérents", () => {
  const { reseau, resultat: res, resume } = IA.calculer(IA.exemple());
  assert.deepStrictEqual(res.erreurs, []);
  assert.ok(!res.alertes.some(a => a.niveau === "haute"), JSON.stringify(res.alertes));
  // conservation : débit d'un tronçon = somme des débits des tronçons qui en partent (sans fuite)
  for (const t of reseau.troncons) {
    const o = res.troncons[t.id]; if (!o) continue;
    const fils = reseau.troncons.filter(u => u.de === t.vers && res.troncons[u.id]);
    if (fils.length) proche(o.q, fils.reduce((s, u) => s + res.troncons[u.id].q, 0), 1e-6, t.id);
  }
  // pertes d'un tronçon = linéaire + singulières, ζ appliqué à la pression dynamique de sa vitesse de référence
  for (const id in res.troncons) {
    const o = res.troncons[id];
    proche(o.dp, o.dpLin + o.singulieres.reduce((s, z) => s + z.dp, 0), 1e-9, id);
    for (const z of o.singulieres) if (z.nom.startsWith("1 coude")) proche(z.dp, z.zeta * pd(o.v), 1e-9, id);
  }
  // ventilateur : pression totale = réseaux + composants ; P = q Δp / η ; SFP = P / q
  for (const s of Object.values(res.systemes)) for (const x of Object.values(s.cotes)) {
    proche(x.pTotale, x.pReseau + x.pComposants, 1e-9);
    proche(x.puissance, x.q / 3600 * x.pTotale / x.rendement, 1e-9);
    proche(x.sfp, x.puissance / (x.q / 3600), 1e-9);
    assert.strictEqual(x.classeSfp, A.classeSFP(x.sfp));
  }
  // circuit le plus défavorable : la plus forte pression des bouches du réseau
  const souf = res.critiques["V1:soufflage"];
  const pBouches = Object.values(res.noeuds).filter(x => x.reseau === "soufflage").map(x => x.p);
  proche(souf.p, Math.max(...pBouches), 1e-9);
  assert.ok(resume.ventilateurs.length === 2 && resume.conforme);
});

test("fuites : classe A plus forte que classe D, débits majorés vers le ventilateur", () => {
  const e = IA.exemple();
  e.parametres.etancheite = "A";
  const a = IA.calculer(e).resultat;
  e.parametres.etancheite = "D";
  const d = IA.calculer(e).resultat;
  assert.ok(a.fuites.total > d.fuites.total && d.fuites.total > 0);
  const sans = IA.calculer(IA.exemple()).resultat;
  assert.ok(a.troncons.T1.q > sans.troncons.T1.q, "débit au ventilateur majoré des fuites");
  // loi de fuite : f = K p^0,65 en l/(s.m²)
  proche(A.facteurFuite("A", 100), D.ETANCHEITE.classes.A.K * Math.pow(100, 0.65), 1e-12);
});

test("logement : relation du DTU, vitesses du § 5.2 et rejet non vertical (+20 Pa, § 5.1.11)", () => {
  const e = IA.exemple();
  e.parametres.usage = "habitation";
  const x = IA.calculer(e);
  assert.strictEqual(x.resultat.methode, "dtu");
  const t = e.troncons.find(u => u.id === "T5"); t.d = 125; t.forme = "circulaire";
  const y = IA.calculer(e).resultat;
  assert.ok(y.alertes.some(a => a.niveau === "haute" && /§ 5\.2/.test(a.texte)), "vitesse au-delà du § 5.2");
  const rj = e.noeuds.find(u => u.id === "RJ");
  const p1 = IA.calculer(e).resultat.noeuds.RJ.perte;
  rj.rejetVertical = false;
  proche(IA.calculer(e).resultat.noeuds.RJ.perte, p1 + 20, 1e-9);
});

test("aide au débit : arrêté du 24 mars 1982 et Code du travail R. 4222-6", () => {
  assert.strictEqual(D.DEBITS.calculer({ mode: "travail", categorie: "bureaux", occupants: 12 }).q, 300);
  assert.strictEqual(D.DEBITS.calculer({ mode: "logement", pieces: 4, piece: "cuisine" }).q, 120);
});

test("aide au débit : RSD type, art. 64.1 et 64.2 (tableaux relus)", () => {
  const q = o => D.DEBITS.calculer(o).q;
  assert.strictEqual(q({ mode: "rsd_64_1", local_rsd: "bureaux", occupants: 10 }), 180, "18 par occupant, interdiction de fumer");
  assert.strictEqual(q({ mode: "rsd_64_1", local_rsd: "reunion", occupants: 10, fumer: "autorise" }), 300, "30 sans interdiction");
  assert.strictEqual(q({ mode: "rsd_64_1", local_rsd: "ens_premier", occupants: 25, fumer: "autorise" }), 375, "signe \" : première colonne");
  assert.strictEqual(q({ mode: "rsd_64_1", local_rsd: "heb_chambre" }), 30, "note 1 : par local");
  assert.strictEqual(q({ mode: "rsd_64_1", local_rsd: "episodique", surface: 50 }), 18, "0,1 l/s par m²");
  assert.strictEqual(q({ mode: "rsd_64_2", piece_rsd: "col_groupes", equipements: 4 }), 90, "30 + 15 N");
  assert.strictEqual(q({ mode: "rsd_64_2", piece_rsd: "col_lavabos", equipements: 6 }), 40, "10 + 5 N");
  assert.strictEqual(q({ mode: "rsd_64_2", piece_rsd: "col_sdb_wc" }), 60);
  assert.strictEqual(q({ mode: "rsd_64_2", piece_rsd: "linge", surface: 13 }), 75, "65 arrondi au multiple de 15 (note 1)");
  assert.strictEqual(q({ mode: "rsd_64_2", piece_rsd: "cuisine", repas: 100 }), 2500);
  assert.strictEqual(q({ mode: "rsd_64_2", piece_rsd: "cuisine", repas: 160 }), 3750, "minimum de la note 2");
  assert.strictEqual(q({ mode: "rsd_64_2", piece_rsd: "cuisine", repas: 600 }), 10000, "minimum de la note 3");
  assert.strictEqual(q({ mode: "rsd_64_2", piece_rsd: "cuisine", repas: 2000, captage: false }), 45000, "note 4, doublé sans captage");
  assert.strictEqual(D.DEBITS.calculer({ mode: "rsd_64_1", local_rsd: "bureaux" }).ok, false, "occupants manquants");
  assert.deepStrictEqual(D.DEBITS.champs({ mode: "rsd_64_2", piece_rsd: "col_lavabos" }), ["mode", "piece_rsd", "equipements"]);
});

// réseau en peigne : une CTA, un tronc, des branches ; q = débit de la bouche de chaque branche
function peigne(longueurs, debits, params) {
  const noeuds = [{ id: "CTA", type: "source", appareil: "cta" }], troncons = [];
  let prec = "CTA";
  longueurs.forEach((L, i) => {
    noeuds.push({ id: "N" + i, type: "noeud" });
    troncons.push({ id: "P" + i, de: prec, vers: "N" + i, longueur: L });
    prec = "N" + i;
    if (debits[i] > 0) {
      noeuds.push({ id: "B" + i, type: "groupe", debit: debits[i] });
      troncons.push({ id: "A" + i, de: prec, vers: "B" + i, longueur: 2 });
    }
  });
  return { noeuds, troncons, parametres: Object.assign({}, A.PARAMETRES_DEFAUT, { forme: "mixte", critere: "vitesse" }, params) };
}

test("sections : rectangulaire jamais sur chant, rapport des côtés de 3 au plus, réglable", () => {
  const ctx = { critere: "vitesse", vMax: 4, hauteurMax: 200, methode: "colebrook", materiau: "lisse" };
  const s = A.proposer("rectangulaire", 1500, ctx);
  assert.ok(!s || (s.s.l >= s.s.h && s.s.l / s.s.h <= 3), "1:3 par défaut");
  assert.strictEqual(A.proposer("rectangulaire", 2000, ctx), null, "200 mm de haut : 600 au plus, soit 1 728 m3/h à 4 m/s");
  assert.strictEqual(A.proposer("rectangulaire", 2000, { ...ctx, rapportMax: 4 }).s.l, 800, "1:4 admis si le projet le demande");
});

test("sections : la gaine reçoit les piquages ronds sur toute sa longueur de même section", () => {
  const res = A.calculer(peigne([8, 8, 8, 8], [150, 900, 900, 900], {}));
  const o = id => res.troncons[id];
  for (const i of [0, 1]) if (o("P" + i).section.forme === "rectangulaire") {
    const piq = o("A" + i).section.d;
    if (piq && piq <= 355) assert.ok(o("P" + i).section.h >= piq + 20, `P${i} : ${o("P" + i).section.h} mm pour un piquage Ø${piq}`);
  }
  const sans = A.calculer(peigne([8, 8, 8, 8], [150, 900, 900, 900], { piquageRondMax: 0 }));
  assert.ok(Object.values(sans.troncons).some(x => x.section.forme === "rectangulaire" && x.section.h <= 200), "piquages transformés : la gaine garde sa hauteur");
});

test("sections : en remontant vers le ventilateur, une fois en rectangulaire on y reste", () => {
  // tronc P0, P1, P2 ; P1 imposé court et peu chargé ne doit pas redevenir circulaire entre deux rectangulaires
  const res = A.calculer(peigne([4, 4, 4, 4], [1000, 20, 900, 100], {}));
  const forme = id => res.troncons[id].section.forme;
  assert.strictEqual(forme("A3"), "circulaire", "au bout : rond");
  for (const id in res.troncons) {
    if (forme(id) !== "rectangulaire") continue;
    for (let i = Number(id.slice(1)) - 1; i >= 0 && id[0] === "P"; i--) assert.strictEqual(forme("P" + i), "rectangulaire", "P" + i + " mène à " + id);
  }
  // une branche rectangulaire au bout : tout ce qui la relie au ventilateur l'est aussi
  const loin = peigne([4, 4, 4], [20, 20, 1500], {});
  const r2 = A.calculer(loin).troncons;
  assert.strictEqual(r2.A2.section.forme, "rectangulaire");
  for (const id of ["P0", "P1", "P2"]) assert.strictEqual(r2[id].section.forme, "rectangulaire", id);
});

console.log(`${n} tests passés`);

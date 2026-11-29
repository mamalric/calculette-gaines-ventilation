// Tests de la VMC collective (NF DTU 68.3 P1-1-2) : node tests/test_vmc.js
// Cas de l'annexe C du texte : 18 logements, cuisines bi-débit temporisées 135 / 45 m3/h et salles de
// bains à 30 m3/h, réparties en 5 colonnes A à E (tableau C.1), réseau à joints (5 % de fuites).
const assert = require("assert");
const A = require("../src/aeraulique.js");
const D = require("../src/donnees.js");

let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);

// colonnes du tableau C.1 : [nom, cuisines temporisées, salles de bains à débit fixe]
const COLONNES = [["A", 4, 0], ["B", 3, 5], ["C", 4, 4], ["D", 2, 6], ["E", 5, 3]];
function reseauAnnexeC(options = {}) {
  const etages = [0, 1, 2, 3, 4, 5].map(i => ({ nom: i === 5 ? "Terrasse" : i ? "R+" + i : "RDC", altitude: 3 * i }));
  const noeuds = [{ id: "V", nom: "Caisson VMC", type: "source", appareil: "vmc", etage: 5, fuites: "joints", ...options.source },
    { id: "RJ", nom: "Rejet", type: "groupe", etage: 5, hauteur: 1 }];
  const troncons = [{ id: "TR", de: "V", vers: "RJ", reseau: "rejet", longueur: 1 }];
  let amontH = "V", k = 0;
  COLONNES.forEach(([c, nC, nS], i) => {
    const h = "H" + c;
    noeuds.push({ id: h, nom: "Colonne " + c, type: "noeud", etage: 5 });
    troncons.push({ id: "T" + (++k), de: amontH, vers: h, longueur: 4, ...(i === 0 ? { reseau: "extraction" } : {}) });
    amontH = h;
    // bouches réparties sur les cinq niveaux, du haut vers le bas, deux par niveau au plus
    const bouches = [...Array(nC).fill("cuisine"), ...Array(nS).fill("sdb")];
    const parNiveau = [4, 3, 2, 1, 0].map((e, j) => bouches.filter((_, i) => i % 5 === j));
    let haut = h;
    for (let e = 4; e >= 0; e--) {
      const lot = parNiveau[4 - e];
      if (!lot.length) break;
      const nd = c + e;
      noeuds.push({ id: nd, type: "noeud", etage: e });
      troncons.push({ id: "T" + (++k), de: haut, vers: nd, longueur: 3 });
      haut = nd;
      for (const genre of lot) {
        const b = `${c}${e}${genre[0]}${k}`;
        noeuds.push(genre === "cuisine" ? { id: b, nom: "Cuisine", type: "groupe", etage: e, hauteur: 2.2, debit: 135, debitMin: 45, temporisee: true }
          : { id: b, nom: "Salle de bains", type: "groupe", etage: e, hauteur: 2.2, debit: 30 });
        troncons.push({ id: "T" + (++k), de: nd, vers: b, longueur: 2, coudes90: 1 });
      }
    }
  });
  return { parametres: { usage: "habitation", etages, ...options.parametres }, noeuds, troncons };
}

test("coefficient de foisonnement (NF DTU 68.3 P1-1-1 § 5.1.8)", () => {
  assert.deepStrictEqual([1, 3, 4, 5, 6, 12].map(A.kFoisonnement), [1, 1, 0.8, 0.6, 0.5, 0.5]);
});

test("annexe C : foisonnement par colonne, débits du ventilateur aux débits maximal et minimal", () => {
  const r = A.calculer(reseauAnnexeC());
  assert.deepStrictEqual(r.erreurs, []);
  const v = r.systemes.V.vmc;
  assert.ok(v, "analyse VMC présente");
  const col = Object.fromEntries(v.colonnes.map(c => [c.nom.slice(-1), c]));
  // tableau C.1 : N, k et débit foisonné de chaque colonne
  assert.deepStrictEqual(COLONNES.map(([c]) => [col[c].N, col[c].k]), [[4, 0.8], [3, 1], [4, 0.8], [2, 1], [5, 0.6]]);
  const qCol = COLONNES.map(([c]) => col[c].qFoisonne + (D.VMC ? 0 : 0));
  const attendu = { A: 468, B: 555, C: 588, D: 450, E: 585 };
  COLONNES.forEach(([c, nC, nS], i) => proche(qCol[i], attendu[c], 1e-9, "colonne " + c));
  // § C.4 : débit maximal 2 646 x 1,05 = 2 778 m3/h ; débit minimal (18 x 45 + 18 x 30) x 1,05 = 1 418 m3/h
  proche(v.Q1, 2646 * 1.05, 1e-9, "débit maximal");
  proche(v.Q2, (18 * 45 + 18 * 30) * 1.05, 1e-9, "débit minimal");
  proche(r.troncons.TR.q, 2646 * 1.05, 1e-6, "le rejet passe le débit foisonné");
  proche(r.troncons.T1.q, 2646 * 1.05, 1e-6, "départ du caisson");
});

test("raccordement individuel sans foisonnement, colonne foisonnée", () => {
  const r = A.calculer(reseauAnnexeC());
  const v = r.systemes.V.vmc, b = v.bouches.find(x => x.nom === "Cuisine" && x.colonne && x.k === 0.8);
  const t = Object.values(r.troncons).find(o => r.noeuds[b.id] && o.id === r.noeuds[b.id].chemin.slice(-1)[0]);
  proche(t.q, 135 + 0.05 * (0.8 * 135 + 0.2 * 45), 1e-9, "débit maximal de la bouche et sa fuite");
  assert.strictEqual(t.type, "terminal");
});

test("raccordement d'étage d'un logement : partie individuelle, sans foisonnement", () => {
  const IA = require("../src/api_ia.js");
  const e = IA.exemple("vmc");
  for (const n of e.noeuds) if (/^SB/.test(n.id)) Object.assign(n, { debitMin: 15, temporisee: true });
  const r = A.calculer(IA.completer(e).reseau);
  const cB = r.systemes.V1.vmc.colonnes.find(c => c.nom === "Colonne salles d'eau");
  assert.strictEqual(cB.k, 0.6);
  const t = Object.values(r.troncons).find(o => o.id && e.troncons.find(x => x.id === o.id && x.vers === "L4"));
  assert.strictEqual(t.type, "terminal");
  proche(t.q, 30 + 15 + 0.12 * ((0.6 * 30 + 0.4 * 15) + 15), 1e-9, "débits maximaux des bouches du logement et leurs fuites");
});

test("sections selon le tableau 1 du NF DTU 68.3 P1-1-2", () => {
  const r = A.calculer(reseauAnnexeC());
  for (const o of Object.values(r.troncons)) {
    if (o.reseau !== "extraction" || !o.section) continue;
    assert.strictEqual(o.ctx.critere, "vmc");
    const lignes = D.VMC.tableau1[o.type], l = lignes.find(x => x[0] === o.section.d);
    if (l) assert.ok(o.q <= l[1] + 1e-9, `${o.id} : ${o.q} m3/h en Ø ${o.section.d}`);
    else assert.ok(o.R <= 1 + 1e-9 && o.v <= D.VMC.vitesses[o.type] + 1e-9, `${o.id} hors tableau`);
    assert.ok(o.v <= D.VMC.vitesses[o.type] + 1e-9);
  }
});

test("dépression de l'extracteur : inégalités (1) et (2) du § B.3.4", () => {
  const r = A.calculer(reseauAnnexeC());
  const v = r.systemes.V.vmc, B = v.bouches;
  const DP1d = Math.max(...B.map(x => x.DP1)), DP1f = Math.min(...B.map(x => x.DP1));
  const DP2d = Math.max(...B.map(x => x.DP2)), DP2f = Math.min(...B.map(x => x.DP2));
  proche(v.w1[0], DP1d + 20 + 50, 1e-9); proche(v.w1[1], 160 + DP1f, 1e-9);
  proche(v.w2[0], DP2d + 50, 1e-9); proche(v.w2[1], 160 + DP2f, 1e-9);
  assert.ok(B.every(x => x.DP2 < x.DP1), "pertes plus faibles au débit minimal");
  // la pression du ventilateur côté extraction est la borne basse de (1)
  proche(r.systemes.V.cotes.extraction.pTotale, v.w1[0], 1e-9);
  proche(r.systemes.V.cotes.extraction.q, v.Q1, 1e-9);
  // bouches : pertes du réseau sans la bouche (§ B.3.3)
  for (const x of B) proche(r.noeuds[x.id].perte, 0, 0);
});

test("fuites : 12 % en réseau neuf, 5 % avec accessoires à joints (§ 5.1.5.1)", () => {
  const v12 = A.calculer(reseauAnnexeC({ source: { fuites: "neuf" } })).systemes.V.vmc;
  proche(v12.Q1, 2646 * 1.12, 1e-9);
  const vA = A.calculer(reseauAnnexeC({ source: { fuites: "autre", tauxFuite: 30 } })).systemes.V.vmc;
  proche(vA.Q2, 1350 * 1.3, 1e-9);
});

test("bouche raccordée à un appareil à gaz : pas de foisonnement dans sa colonne", () => {
  const e = reseauAnnexeC();
  e.noeuds.find(x => x.nom === "Cuisine" && x.id.startsWith("E")).gaz = true;
  const v = A.calculer(e).systemes.V.vmc;
  const cE = v.colonnes.find(c => c.nom === "Colonne E");
  assert.strictEqual(cE.k, 1);
  proche(cE.qFoisonne, 5 * 135 + 3 * 30, 1e-9);
});

test("tirage thermique : réduit la dépression admise (§ 5.1.9.2)", () => {
  const sans = A.calculer(reseauAnnexeC()).systemes.V.vmc;
  const avec = A.calculer(reseauAnnexeC({ source: { zone: "H1" } })).systemes.V.vmc;
  const f = avec.familles[0];
  assert.ok(f.h > 0);
  proche(f.T, 1 * f.h, 1e-9, "1 Pa par mètre en zone H1");
  proche(avec.w1[1], sans.w1[1] - f.T, 1e-9);
  proche(avec.w1[0], sans.w1[0], 1e-9);
});

test("pressions du caisson saisies : contrôle et alerte", () => {
  const r0 = A.calculer(reseauAnnexeC());
  const w = r0.systemes.V.vmc.w1, w2 = r0.systemes.V.vmc.w2;
  const bon = A.calculer(reseauAnnexeC({ source: { pvmc1: (w[0] + w[1]) / 2, pvmc2: (w2[0] + w2[1]) / 2 } }));
  assert.ok(!bon.alertes.some(a => a.niveau === "haute"), JSON.stringify(bon.alertes));
  const mauvais = A.calculer(reseauAnnexeC({ source: { pvmc1: w[0] - 30 } }));
  assert.ok(mauvais.alertes.some(a => a.niveau === "haute" && /§ B\.3\.4/.test(a.texte)));
  assert.ok(mauvais.systemes.V.vmc.bouches.some(x => x.ok1 === false));
});

console.log(`${n} tests passés`);

/* Vue en plan des pièces : node tests/test_plan2d.js */
const assert = require("assert");
const P2 = require("../src/plan2d.js");

let n = 0;
const test = (nom, f) => { f(); n++; console.log("ok - " + nom); };
const rond = d => ({ d }), plat = (l, h) => ({ l, h });

// Réseau à sections imposées, vu en plan
function vue(noeuds, liens) {
  const r = { plan: 1, parametres: { etages: [{ nom: "RDC", altitude: 0 }] }, noeuds: noeuds.map(([id, x, y, z, type]) => ({ id, type: type || "noeud", etage: 0, x, y, hauteur: z == null ? 2.8 : z })), troncons: [] };
  const res = { troncons: {} };
  liens.forEach(([de, vers, section, pts], i) => { r.troncons.push({ id: "T" + i, de, vers, pts: pts || [] }); res.troncons["T" + i] = { reseau: "soufflage", section, q: 100 }; });
  return P2.plan(r, res, 0);
}
// segments d'un chemin "M x y L x y"
const segments = d => (d.match(/M[^M]+/g) || []).map(s => s.slice(1).split("L").map(p => p.split(" ").map(Number)));
const traitsDe = (p, t) => p.pieces.filter(q => q.t === t).flatMap(q => segments(q.traits));

test("un conduit circulaire a ses deux génératrices à son diamètre et un axe ; un rectangulaire n'a pas d'axe", () => {
  for (const [section, demi, avecAxe] of [[rond(250), 0.125, true], [plat(400, 200), 0.2, false]]) {
    const p = vue([["a", 0, 0], ["b", 6, 0]], [["a", "b", section]]);
    const longs = traitsDe(p, "T0").filter(([a, b]) => Math.abs(a[1] - b[1]) < 0.01 && Math.abs(b[0] - a[0]) > 0.5);
    assert.ok(longs.some(([a]) => Math.abs(a[1] + demi) < 0.01) && longs.some(([a]) => Math.abs(a[1] - demi) < 0.01), "les deux bords à " + demi + " m de l'axe");
    assert.ok(!longs.some(([a]) => Math.abs(a[1]) < demi - 0.02), "aucune arête au milieu du conduit");
    assert.strictEqual(p.pieces.some(q => q.axe), avecAxe);
  }
});

test("ligne cachée : sous un conduit qui passe au-dessus, les arêtes du plus bas s'interrompent", () => {
  const p = vue([["a", 0, 0, 2], ["b", 6, 0, 2], ["c", 3, -3, 3], ["d", 3, 3, 3]], [["a", "b", plat(400, 200)], ["c", "d", plat(600, 200)]]);
  const bas = traitsDe(p, "T0").filter(([a, b]) => Math.abs(a[1] - b[1]) < 0.01);
  assert.ok(bas.length, "le conduit du dessous est dessiné");
  assert.ok(!bas.some(([a, b]) => Math.min(a[0], b[0]) < 2.9 && Math.max(a[0], b[0]) > 3.1), "une arête traverse le conduit du dessus");
  assert.ok(traitsDe(p, "T1").some(([a, b]) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(b[1] - a[1]) > 0.5), "le conduit du dessus reste entier");
});

test("saisie : le tronçon de la pièce sous le curseur, et rien à côté", () => {
  const p = vue([["a", 0, 0], ["b", 6, 0]], [["a", "b", plat(600, 200)]]);
  assert.strictEqual(p.toucher(3, 0.25, 0.02), "T0");
  assert.strictEqual(p.toucher(3, 0.6, 0.02), null);
});

test("les tronçons réunis à la suite comptent comme dessinés ; la bouche se repère sur sa pièce", () => {
  const p = vue([["a", 0, 0], ["b", 3, 0], ["c", 6, 0, 2.5, "groupe"]], [["a", "b", rond(160)], ["b", "c", rond(160)]]);
  assert.ok(p.couverts.has("T0") && p.couverts.has("T1"), "les deux tronçons sont couverts");
  assert.ok(p.bouches.c && Math.abs(p.bouches.c.x - 6) < 0.6 && Math.abs(p.bouches.c.y) < 0.6, "bouche repérée");
  assert.ok(p.pieces.every(q => q.plein.startsWith("M") || !q.plein), "emprises en chemins");
});

console.log(`${n} tests passés`);

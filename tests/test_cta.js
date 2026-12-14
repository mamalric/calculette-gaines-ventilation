/* Profil de CTA tracé aux cotes (src/cta.js) : node tests/test_cta.js */
const assert = require("assert");
const K = require("../src/cta.js"), IA = require("../src/api_ia.js");
let n = 0;
const test = (nom, f) => { f(); n++; console.log("ok - " + nom); };
// trace une suite de traits depuis un départ ; rend le dernier résultat
const tracer = (depart, traits) => traits.reduce((r, [d, l]) => { assert.ok(!r.erreur && !r.ferme, "trait refusé : " + r.erreur); return K.trait(r.points, d, l); }, { points: [depart], ferme: false });
const L = [["d", 2430], ["h", 870], ["g", 1320], ["h", 770], ["g", 1110], ["b", 1640]];
const trie = paves => paves.map(p => [p.x0, p.x1, p.z0, p.z1]).sort((a, b) => a[0] - b[0] || a[2] - b[2]);

test("un L aux cotes tapées se referme en revenant au départ", () => {
  const r = tracer([500, 300], L);
  assert.strictEqual(r.ferme, true);
  assert.deepStrictEqual(K.normaliser(K.simplifier(r.points)), [[0, 0], [2430, 0], [2430, 870], [1110, 870], [1110, 1640], [0, 1640]]);
  const c = K.lire({ contour: K.normaliser(r.points), profondeur: 935 });
  assert.deepStrictEqual(trie(K.paves(c)), [[0, 1110, 0, 1640], [1110, 2430, 0, 870]]);
  assert.strictEqual(K.dimensions(c), "2430 x 1640 mm, profondeur 935 mm");
  assert.deepStrictEqual(K.cotes(c).map(s => s.face).sort(), ["x+", "x+", "x-", "z+", "z+", "z-"]);
});

test("un contour qui se croise, se touche ou revient sur lui-même est refusé", () => {
  const bas = tracer([0, 0], [["d", 1000], ["h", 500]]);
  assert.match(K.trait(bas.points, "b", 200).erreur, /revient sur le précédent/);
  assert.match(tracer([0, 0], [["d", 1000], ["h", 500], ["g", 500], ["b", 600]]).erreur, /croise ou touche/);
  assert.match(tracer([0, 0], [["d", 1000], ["h", 500], ["g", 500], ["b", 500]]).erreur, /croise ou touche/, "toucher un côté est refusé");
  assert.match(tracer([0, 0], [["d", 1000], ["h", 500], ["g", 1000], ["b", 800]]).erreur, /croise ou touche/, "dépasser le départ est refusé");
  for (const l of [0, -100, 5, "abc", 40000]) assert.match(K.trait([[0, 0]], "d", l).erreur, /Longueur entre/);
  assert.match(K.controler([[0, 0], [1000, 0], [1000, 500], [-200, 500], [-200, -200], [500, -200], [500, 700], [0, 700]]), /croise/);
  assert.match(K.controler([[0, 0], [1000, 500], [0, 500]]), /quatre côtés|horizontal ou vertical/);
  assert.strictEqual(K.lire({ contour: [[0, 0], [1000, 700], [0, 700], [0, 1]] }), null);
});

test("fermer le contour ajoute un ou deux traits d'équerre, sans le croiser", () => {
  const un = K.fermeture(tracer([0, 0], [["d", 1000], ["h", 500], ["g", 1000]]).points);
  assert.ok(un.ferme && un.points.length === 4);
  const deux = K.fermeture(tracer([0, 0], [["d", 1000], ["h", 500], ["g", 400]]).points);
  assert.ok(deux.ferme && K.controler(deux.points) === null);
  assert.match(K.fermeture([[0, 0], [1000, 0]]).erreur, /deux traits/);
});

test("des traits dans le prolongement ne font qu'un côté", () => {
  const r = tracer([0, 0], [["d", 500], ["d", 500], ["h", 600], ["g", 1000], ["b", 300], ["b", 300]]);
  assert.ok(r.ferme);
  assert.deepStrictEqual(K.simplifier(r.points), [[0, 0], [1000, 0], [1000, 600], [0, 600]]);
});

test("les réseaux enregistrés avec l'ancien profil en cases sont relus à l'identique", () => {
  const c = K.lire({ profil: [...K.rectangle(8, 4).map(s => { const [i, k] = s.split(",").map(Number); return (i + 4) + "," + (k + 1); }), "6,5", "7,5"], profondeur: 1000 });
  assert.deepStrictEqual([K.boite(c).x0, K.boite(c).x1, K.boite(c).z0, K.boite(c).z1], [1000, 3000, 250, 1500]);
  assert.deepStrictEqual(c.contour, [[1000, 250], [3000, 250], [3000, 1250], [2000, 1250], [2000, 1500], [1500, 1500], [1500, 1250], [1000, 1250]]);
  // en deux morceaux : pas de contour, mais les pavés restent
  const deux = K.lire({ profil: ["0,0", "3,0"], profondeur: 800 });
  assert.strictEqual(deux.contour, null);
  assert.strictEqual(K.paves(deux).length, 2);
  // troué
  const trou = K.lire({ profil: K.rectangle(3, 3).filter(s => s !== "1,1") });
  assert.strictEqual(trou.contour, null);
  assert.strictEqual(K.remplie(trou, 375, 375), false);
  // volume saisi en longueur, largeur, hauteur : aux cotes exactes
  assert.strictEqual(K.dimensions(K.lire({ longueur: 1930, largeur: 910, hauteur: 1180 })), "1930 x 1180 mm, profondeur 910 mm");
});

test("un piquage reste sur une face du profil, sans déborder dans un décroché", () => {
  const c = K.lire({ contour: [[0, 0], [2430, 0], [2430, 870], [1110, 870], [1110, 1640], [0, 1640]], profondeur: 935 });
  assert.deepStrictEqual(K.surFace(c, "x+", [2430, 0, 1500], 180), [2430, 0, 690]);
  const q = K.surFace(c, "y+", [1200, 0, 1200], 180);
  assert.ok(q[1] === 467.5 && K.remplie(c, q[0] - 180, q[2] - 180) && K.remplie(c, q[0] + 180, q[2] + 180) && !(q[0] + 180 > 1110 && q[2] + 180 > 870), q.join());
});

test("un contour croisé envoyé par une IA est refusé avec son motif", () => {
  const r = IA.exemple("cta");
  r.noeuds[0].cta = { contour: [[0, 0], [1000, 0], [1000, 500], [-200, 500], [-200, -200], [500, -200], [500, 700], [0, 700]] };
  assert.ok(JSON.stringify(IA.completer(r).erreurs).includes("se croise"));
  r.noeuds[0].cta = { contour: [[0, 0], [1600, 0], [1600, 1100], [0, 1100]], profondeur: 900 };
  assert.deepStrictEqual(IA.completer(r).erreurs, []);
});
console.log(n + " tests passés");

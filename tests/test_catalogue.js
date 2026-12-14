// Bible des raccords : node tests/test_catalogue.js
// Chaque pièce se construit, ses raccordements tombent exactement là où le volume s'arrête, et ce que la
// norme refuse ne se construit pas.
const assert = require("assert");
const P = require("../src/pieces3d.js");
const C = require("../src/catalogue.js");

let n = 0;
const test = (nom, f) => { f(); n++; console.log("ok", nom); };
const sommets = m => { const v = []; for (let i = 0; i < m.v.length; i += 3) v.push([m.v[i], m.v[i + 1], m.v[i + 2]]); return v; };

// Aux raccordements : de la matière au plan du port, à la bonne dimension, et rien au-delà
function verifier(id, valeurs) {
  const m = P.maillage(), x = C.construire(m, id, valeurs);
  if (x.niveau === "refusée") { assert.strictEqual(m.p.length, 0, `${id} refusée mais construite`); return false; }
  const v = sommets(m);
  assert.ok(v.length && v.every(q => q.every(Number.isFinite)), `${id} : volume vide ou non fini`);
  for (const port of x.ports) {
    const s = port.section, demi = (s.d ? s.d : Math.hypot(s.a, s.b)) / 2000;
    const zone = v.map(q => { const r = P.sub(q, port.pos), le = P.dot(r, port.dir); return { le, travers: P.norme(P.sub(r, P.mul(port.dir, le))) }; }).filter(q => q.travers <= demi + 0.03);
    const depasse = Math.max(...zone.map(q => q.le));
    assert.ok(depasse <= 0.006, `${id} ${JSON.stringify(x.p)} : matière ${Math.round(depasse * 1000)} mm au-delà du port ${port.nom}`);
    assert.ok(zone.some(q => Math.abs(q.le) < 0.015 && q.travers >= (s.d ? s.d / 2000 : Math.min(s.a, s.b) / 2000) - 0.005), `${id} ${JSON.stringify(x.p)} : rien au port ${port.nom}`);
  }
  return true;
}

test("chaque pièce se construit avec ses valeurs par défaut", () => {
  for (const p of C.PIECES) assert.ok(verifier(p.id, {}), `${p.id} : ${C.piece(p.id, {}).messages.join(" ")}`);
});

test("paramètres tirés au hasard : une pièce est juste, ou refusée avec son motif", () => {
  let graine = 20261214;
  const alea = () => ((graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648);
  let construites = 0, refusees = 0;
  for (const def of C.PIECES) for (let i = 0; i < 60; i++) {
    const v = {};
    for (const q of def.params) v[q.id] = q.valeurs ? q.valeurs[Math.floor(alea() * q.valeurs.length)] : q.min + q.pas * Math.floor(alea() * (Math.floor((q.max - q.min) / q.pas) + 1));
    if (verifier(def.id, v)) construites++;
    else { refusees++; assert.ok(C.piece(def.id, v).messages.length, `${def.id} refusée sans motif`); }
  }
  console.log("   ", construites, "construites,", refusees, "refusées");
});

test("ce que les normes refusent ne se construit pas", () => {
  const refus = (id, v) => { const m = P.maillage(), x = C.construire(m, id, v); assert.strictEqual(x.niveau, "refusée", id + " " + JSON.stringify(v)); assert.strictEqual(m.p.length, 0); };
  refus("te_circ", { d1: 160, d3: 250 });
  refus("piquage_circ", { d1: 200, d3: 315 });
  refus("transfo_circ", { d1: 250, d2: 315 });
  refus("transfo_circ", { d1: 500, d2: 400, angle: 75 });
  refus("coude_rect", { r: 50 });
  refus("piquage_rond_rect", { B: 200, d3: 200 });
  refus("derivation_rect", { B: 200, b: 300 });
  refus("transfo_rect", { a: 400, c: 400, b: 200, d: 200 });
  refus("flexible", { d: 315, L: 300, angle: 90 });
});

test("un piquage naît sur la paroi du conduit : rien ne pénètre à l'intérieur", () => {
  for (const id of ["te_circ", "piquage_circ", "te_45", "croix_circ"]) for (const d1 of [160, 315, 630]) for (const d3 of [100, 160, d1]) {
    const m = P.maillage(), x = C.construire(m, id, { d1, d3 });
    assert.notStrictEqual(x.niveau, "refusée");
    const dedans = Math.min(...sommets(m).map(q => Math.hypot(q[1], q[2])));
    assert.ok(dedans >= d1 / 2000 - 0.002, `${id} ${d1}/${d3} : matière à ${Math.round(dedans * 1000)} mm de l'axe`);
  }
});

test("cotes des normes : rayons, longueurs et niveaux", () => {
  const cote = (id, v, nom) => C.piece(id, v).cotes.find(c => c[0] === nom)[1];
  assert.strictEqual(cote("coude_circ", { d: 80 }, "rm"), 100);
  assert.strictEqual(cote("coude_circ", { d: 250 }, "rm"), 250);
  assert.ok(Math.abs(cote("coude_circ", { d: 250, angle: 45 }, "l") - 103.55) < 0.1);
  assert.ok(Math.abs(cote("coude_rect", { a: 500, r: 100 }, "l") - 375) < 0.001);
  assert.ok(Math.abs(cote("transfo_circ", { d1: 315, d2: 250, angle: 30 }, "l") - 121.3) < 0.1);
  assert.strictEqual(C.piece("te_circ", { d1: 315, d3: 200 }).niveau, "normalisée");
  assert.strictEqual(C.piece("te_circ", { d1: 355, d3: 200 }).niveau, "complémentaire");
  assert.strictEqual(C.piece("te_circ", { d1: 630, d3: 125 }).niveau, "sur mesure");
});

console.log(n, "tests réussis.");

/* Tracé sur plan (src/trace.js) et vue 3D (src/vue3d.js) : node tests/test_trace.js */
const assert = require("assert");
const T = require("../src/trace.js"), V = require("../src/vue3d.js"), A = require("../src/aeraulique.js"), IA = require("../src/api_ia.js");
let n = 0;
const test = (nom, f) => { f(); n++; console.log("ok - " + nom); };
const neuf = () => ({ plan: 1, parametres: { ...JSON.parse(JSON.stringify(A.PARAMETRES_DEFAUT)), forme: "mixte", etages: [{ nom: "RDC", altitude: 0, hg: 2.8 }, { nom: "R+1", altitude: 3, hg: 2.8 }] },
  noeuds: [{ id: "V1", nom: "CTA", type: "source", appareil: "cta", etage: 0, x: 0, y: 0, hauteur: 0.6, composants: [] }], troncons: [] });
const tron = (r, i) => r.troncons.find(t => t.id === i);

test("un tracé en équerre donne la longueur et le coude, montée au départ comprise", () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 8, y: 0 }, { x: 8, y: 4 }], { reseau: "soufflage" });
  T.deriver(r);
  assert.strictEqual(r.troncons.length, 1);
  assert.strictEqual(r.troncons[0].longueur, 14.2);   // 2,2 m de montée, puis 8 et 4 m
  assert.strictEqual(r.troncons[0].coudes90, 2);
});

test("une bouche tire son antenne d'équerre et crée un piquage", () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 10, y: 0 }], { reseau: "soufflage" });
  T.poserBouche(r, 0, { x: 4, y: 2 }, { reseau: "soufflage", debit: 60 });
  T.deriver(r);
  const bouche = r.noeuds.find(x => x.type === "groupe"), antenne = r.troncons.find(t => t.vers === bouche.id);
  assert.strictEqual(antenne.longueur, 2);
  assert.strictEqual(antenne.branche, "derivation");
  const piquage = r.noeuds.find(x => x.id === antenne.de);
  assert.strictEqual(piquage.x, 4);
  assert.strictEqual(piquage.hauteur, 2.8);           // à la hauteur de la gaine, pas à celle du ventilateur
});

test("près d'un bout libre, la gaine s'arrête et tourne vers la bouche", () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 10, y: 0 }], { reseau: "soufflage" });
  T.poserBouche(r, 0, { x: 9, y: 2 }, { reseau: "soufflage", debit: 60 });
  T.deriver(r);
  assert.strictEqual(r.troncons.length, 1);
  assert.strictEqual(r.noeuds.filter(x => x.type === "noeud").length, 0);
  assert.strictEqual(r.troncons[0].longueur, 13.2);
});

test("une colonne monte au niveau voisin et sa hauteur compte", () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 6, y: 0 }], { reseau: "soufflage" });
  const haut = T.monter(r, r.troncons[0].vers, 1, { reseau: "soufflage" });
  T.tracer(r, haut.id, [{ x: 10, y: 0 }], { reseau: "soufflage" });
  T.deriver(r);
  const colonne = r.troncons.find(t => t.vers === haut.id);
  assert.strictEqual(haut.etage, 1);
  assert.strictEqual(colonne.longueur, 3);
});

test("la règle mixte : circulaire, puis rectangulaire plate, jamais sous le plus petit diamètre", () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 20, y: 0 }], { reseau: "soufflage" });
  T.poserBouche(r, 0, { x: 5, y: 2 }, { reseau: "soufflage", debit: 30 });
  T.poserBouche(r, 0, { x: 12, y: 2 }, { reseau: "soufflage", debit: 900 });
  T.deriver(r); T.numeroter(r);
  const res = A.calculer(r), sections = Object.values(res.troncons).map(x => x.section).filter(Boolean);   // le bout sans bouche n'en a pas
  assert(sections.some(s => s.d === 125), "antenne de 30 m3/h en Ø125");
  assert(sections.some(s => s.forme === "rectangulaire" && s.h <= 200), "tronc plat de 200 au plus");
  assert(!sections.some(s => s.d && (s.d > 200 || s.d < 125)), "pas de rond hors des bornes");
});

test("la suppression d'une gaine emporte ce qu'elle alimente", () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 10, y: 0 }], { reseau: "soufflage" });
  T.poserBouche(r, 0, { x: 4, y: 2 }, { reseau: "soufflage", debit: 60 });
  T.supprimer(r, { type: "troncon", id: r.troncons.find(t => t.de === "V1").id });
  assert.strictEqual(r.troncons.length, 0);
  assert.strictEqual(r.noeuds.length, 1);
});

test("un réseau saisi sans plan garde ses longueurs, ses coudes et son résultat", () => {
  for (const type of ["cta", "vmc"]) {
    const avant = IA.completer(IA.exemple(type)).reseau, apres = JSON.parse(JSON.stringify(avant));
    const a = A.calculer(avant);
    T.mettreAuPlan(apres); T.deriver(apres);
    const b = A.calculer(apres);
    for (const t of avant.troncons) {
      const u = tron(apres, t.id);
      assert.strictEqual(u.longueur, t.longueur, `${type} ${t.id} longueur`);
      assert.strictEqual(b.troncons[t.id].dp.toFixed(3), a.troncons[t.id].dp.toFixed(3), `${type} ${t.id} perte`);
    }
  }
});

test("un réseau tracé donné à une IA est mesuré sur son tracé", () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 10, y: 0 }], { reseau: "soufflage" });
  T.poserBouche(r, 0, { x: 4, y: 2 }, { reseau: "soufflage", debit: 60 });
  for (const t of r.troncons) delete t.longueur;
  const c = IA.completer(r);
  assert.deepStrictEqual(c.erreurs, []);
  assert(c.reseau.troncons.every(t => t.longueur > 0));
});

test("planches : chaque tronçon numéroté une fois, aucune étiquette sur une autre", () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 30, y: 0 }], { reseau: "soufflage" });
  for (let x = 3; x < 28; x += 3) T.poserBouche(r, 0, { x, y: 2 }, { reseau: "soufflage", debit: 40 });
  T.deriver(r); T.numeroter(r);
  const planches = V.planches(r, A.calculer(r), {});
  assert(planches.length >= 1);
  assert(planches.every(p => !p.chevauchements && !p.manques));
});
console.log(n + " tests passés");

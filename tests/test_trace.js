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

test("la règle mixte : circulaire, puis rectangulaire, jamais sous le plus petit diamètre", () => {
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

// réseau d'essai des pièces : un tronc, une dérivation, deux bouches, des accessoires
const desPieces = () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 12, y: 0 }], { reseau: "soufflage" });
  T.poserBouche(r, 0, { x: 6, y: 2.5 }, { reseau: "soufflage", debit: 300 });
  T.poserBouche(r, 0, { x: 12, y: -2 }, { reseau: "soufflage", debit: 150 });
  T.deriver(r);
  r.troncons[0].accessoires = [{ nom: "Clapet coupe-feu", pa: 20 }, { nom: "Piège à sons", pa: 30 }];
  r.troncons[r.troncons.length - 1].accessoires = [{ type: "module", nom: "Module de débit constant", pa: 80 }];
  return r;
};

test("à chaque noeud sa pièce, et les accessoires saisis sont dessinés", () => {
  const r = desPieces(), v = V.rendu(r, A.calculer(r), { largeur: 400, hauteur: 260, numeros: false, res: 2 });
  for (const g of ["té", "coude", "transformation", "clapet", "silencieux", "module", "flexible", "bouche"]) assert.ok(v.genres.includes(g), g + " absent : " + v.genres.join(", "));
  assert.deepStrictEqual(v.refus, [], "aucune pièce refusée");
  assert.ok(v.svg.includes("data:image/png;base64,"));
  const touches = new Set();
  for (let x = 0; x < 400; x += 4) for (let y = 0; y < 260; y += 4) { const id = v.choisir(x, y); if (id) touches.add(id); }
  assert.ok(touches.size >= 3, "un clic doit retrouver les tronçons : " + [...touches].join(", "));
});

test("le flexible aux bouches est compté dans la perte de charge et dessiné", () => {
  const r = desPieces(), sans = A.calculer(r);
  r.parametres.flexBouche = 1.5;
  const avec = A.calculer(r);
  const flex = Object.values(avec.troncons).filter(t => t.singulieres.some(z => /^Flexible de raccordement/.test(z.nom)));
  assert.strictEqual(flex.length, 2, "une antenne par bouche");
  for (const t of flex) assert.ok(t.dp > sans.troncons[t.id].dp, "le flexible perd plus que la gaine lisse qu'il remplace");
  assert.ok(V.rendu(r, avec, { numeros: false, res: 2 }).genres.includes("flexible"));
});

test("bouche plus basse que la gaine : flexible à la longueur de sa courbe, sans coude rigide", () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 10, y: 0 }], { reseau: "soufflage" });
  T.poserBouche(r, 0, { x: 4, y: 2 }, { reseau: "soufflage", debit: 60 });
  const bouche = r.noeuds.find(x => x.type === "groupe"), antenne = r.troncons.find(t => t.vers === bouche.id);
  const calcul = h => { bouche.hauteur = h; T.deriver(r); return A.calculer(r).troncons[antenne.id]; };
  const meme = calcul(2.8);
  assert.strictEqual(meme.flex.L, 1);                                  // chute inconnue : le mètre admis
  const bas = calcul(2.5), d = bas.section.d, R = 1.5 * d / 1000;
  const angle = Math.acos(1 - 0.3 / (2 * R));
  assert.ok(Math.abs(bas.flex.L - 2 * R * angle) < 1e-9, "courbe en S : " + bas.flex.L);
  assert.ok(bas.flex.L > 0.3 && bas.flex.L < 1);
  assert.ok(!bas.singulieres.some(z => /coude/.test(z.nom)), "le flexible prend la descente : " + bas.singulieres.map(z => z.nom).join(", "));
  const entre = calcul(1.6);                                           // entre 1 et 2 m : admis, sans alerte
  assert.ok(entre.flex.L > 1 && entre.flex.L <= 2 && !entre.flex.descente, "flexible de " + entre.flex.L);
  assert.ok(!A.calculer(r).alertes.some(a => /flexible/.test(a.texte)));
  const loin = calcul(0.3);                                            // hors de portée : le rigide descend d'abord
  assert.ok(Math.abs(loin.flex.L - 2) < 1e-9 && loin.flex.descente > 0.5, JSON.stringify(loin.flex));
  assert.ok(A.calculer(r).alertes.some(a => a.niveau === "info" && /la gaine rigide en parcourt/.test(a.texte)), "descente rigide signalée");
  const v = V.rendu(r, A.calculer(r), { numeros: false, res: 2 });
  assert.deepStrictEqual(v.refus, []);
  const souple = v.nomenclature.filter(q => q.genre === "flexible");
  assert.ok(souple.length === 1 && souple[0].valeurs.L <= 2000.5 && souple[0].valeurs.angle === 90, JSON.stringify(souple));
});

test("deux colonnes d'une même trémie : côte à côte, sans erreur avec les flexibles", () => {
  const r = neuf();
  r.parametres.flexBouche = 1;
  const a = T.monter(r, "V1", 1, { reseau: "soufflage" });
  for (const x of [6, -6]) { T.tracer(r, a.id, [{ x, y: 0 }], { reseau: "soufflage" }); }
  const bouts = r.noeuds.filter(n => n.etage === 1 && !T.enfants(r, n.id).length);
  for (const n of bouts) T.enBouche(n, { debit: 200 });
  // le second départ du ventilateur monte dans la même trémie, jusqu'à son propre noeud
  const haut = { id: "N90", type: "noeud", etage: 1, hauteur: 2.8, x: a.x, y: a.y }, fin = { id: "N91", type: "groupe", seul: true, etage: 1, hauteur: 2.8, x: 0, y: 5, debit: 150 };
  r.noeuds.push(haut, fin);
  r.troncons.push({ id: "T90", de: "V1", vers: "N90", reseau: "soufflage" }, { id: "T91", de: "N90", vers: "N91" });
  T.deriver(r);
  const v = V.rendu(r, A.calculer(r), { numeros: false, res: 2 });
  assert.ok(v.genres.includes("flexible") && v.svg.includes("data:image/png"), v.genres.join(", "));
});

// Nombre de pièces d'un genre dans la vue d'un réseau dont les sections sont imposées
function vueDe(noeuds, liens, parametres = {}) {
  const r = { plan: 1, parametres: { etages: [{ nom: "RDC", altitude: 0 }], ...parametres }, noeuds: noeuds.map(([id, x, y]) => ({ id, type: "noeud", etage: 0, x, y, hauteur: 1 })), troncons: [] };
  const res = { troncons: {} };
  liens.forEach(([de, vers, section], i) => { r.troncons.push({ id: "T" + i, de, vers }); res.troncons["T" + i] = { reseau: "soufflage", section }; });
  const v = V.rendu(r, res, { numeros: false, res: 1 });
  assert.deepStrictEqual(v.refus, []);
  return v;
}
const compter = (genre, noeuds, liens) => vueDe(noeuds, liens).nomenclature.filter(p => p.genre === genre).length;
const rond = d => ({ forme: "circulaire", d }), plat = (l, h) => ({ forme: "rectangulaire", l, h });
const te = [["a", 0, 0], ["b", 3, 0], ["c", 6, 0], ["d", 3, 3]];

test("rond et rectangle : une seule transformation, du côté qui change de forme", () => {
  // conduit circulaire qui continue circulaire : seul le piquage rectangulaire se transforme
  assert.strictEqual(compter("transformation", te, [["a", "b", rond(355)], ["b", "c", rond(355)], ["b", "d", plat(400, 150)]]), 1);
  // conduit circulaire qui repart en rectangulaire : transformé avant le raccord, piquage rectangulaire direct
  assert.strictEqual(compter("transformation", te, [["a", "b", rond(355)], ["b", "c", plat(600, 200)], ["b", "d", plat(600, 200)]]), 1);
});

// Pièces posées (repère compris) pour un réseau à sections et débits imposés
function pose(noeuds, liens, parametres = {}) {
  const AS = require("../src/assemblage3d.js"), poser = AS.assembler;
  let asm;
  AS.assembler = (...a) => (asm = poser(...a));
  const r = { plan: 1, parametres: { etages: [{ nom: "RDC", altitude: 0 }], ...parametres }, noeuds: noeuds.map(([id, x, y, z, type]) => ({ id, type: type || "noeud", etage: 0, x, y, hauteur: z == null ? 1 : z })), troncons: [] };
  const res = { troncons: {} };
  liens.forEach(([de, vers, section, q], i) => { r.troncons.push({ id: "T" + i, de, vers }); res.troncons["T" + i] = { reseau: "soufflage", section, q: q || 100 }; });
  const v = V.rendu(r, res, { numeros: false, res: 1, grossir: 1 });
  AS.assembler = poser;
  assert.deepStrictEqual(v.refus, []);
  return asm.pieces;
}
const aPlat = pieces => pieces.filter(p => p.id === "droit_rect" && Math.abs(p.ports[0].dir[2]) < 0.5).every(p => Math.abs(p.Y[2]) < 0.5 || p.valeurs.a === p.valeurs.b);
// un rectangulaire change de sens ou de section en une pièce : jamais d'aller et retour par le rond
const sansRond = pieces => !pieces.some(p => p.id === "transfo_rect_circ");

test("tronc : le principal porte le plus de débit, aucun raccord n'est plus petit que ce qui le traverse", () => {
  // 1 080 m3/h arrivent ; 65 filent tout droit en Ø125, 1 015 tournent en 500x200
  const p = pose([["a", 0, 0], ["b", 3, 0], ["c", 6, 0], ["d", 3, 4]], [["a", "b", plat(600, 200), 1080], ["b", "c", rond(125), 65], ["b", "d", plat(500, 200), 1015]]);
  const piquages = p.filter(x => /piquage|^te_|derivation/.test(x.id));
  assert.strictEqual(piquages.length, 1);
  assert.strictEqual(piquages[0].id, "piquage_rond_rect", "le petit se pique sur le gros");
  assert.strictEqual(piquages[0].valeurs.d3, 125);
  assert.ok(p.some(x => x.id === "coude_rect"), "le principal tourne");
});

test("pied de colonne : une seule transformation sur la verticale, puis le coude, sans détour par le rond", () => {
  // colonne 400x250, puis départ en travers : vers un carré, un autre rectangle, ou la même section
  const pied = (suite, x, y) => pose([["a", 0, 0, 4], ["b", 3, 0, 4], ["c", 3, 0, 1], ["d", x, y, 1]], [["a", "b", plat(400, 250), 900], ["b", "c", plat(400, 250), 900], ["c", "d", suite, 600]]);
  for (const suite of [plat(250, 250), plat(300, 200), plat(400, 250)]) for (const [x, y] of [[3, 4], [6, 0]]) {
    const p = pied(suite, x, y), t = p.filter(q => /^transfo/.test(q.id));
    assert.ok(sansRond(p), "détour par le rond vers " + suite.l + "x" + suite.h);
    assert.ok(t.length <= 1, t.length + " transformations vers " + suite.l + "x" + suite.h);
    assert.ok(aPlat(p), "sur chant vers " + suite.l + "x" + suite.h);
  }
});

test("à plat : un rectangulaire horizontal n'est jamais posé sur chant ni vrillé, colonne comprise", () => {
  const colonne = [["a", 0, 0, 4], ["b", 3, 0, 4], ["c", 3, 0, 1], ["d", 3, 4, 1], ["e", 6, 0, 4]];
  const p = pose(colonne, [["a", "b", plat(600, 200), 900], ["b", "c", plat(600, 200), 600], ["c", "d", plat(600, 200), 600], ["b", "e", plat(400, 200), 300]]);
  assert.ok(aPlat(p), "sur chant");
  assert.ok(sansRond(p), "détour par le rond");
});

test("un tronçon va d'un raccord au suivant : les petites longueurs à la suite n'en font qu'une", () => {
  const suite = [["a", 0, 0], ["b", 0.2, 0], ["c", 0.4, 0], ["d", 0.73, 0], ["e", 0.78, 0], ["f", 4, 0]];
  const p = pose(suite, ["ab", "bc", "cd", "de", "ef"].map(l => [l[0], l[1], rond(125), 65]));
  const droits = p.filter(x => x.id === "droit_circ");
  assert.strictEqual(droits.length, 2, "4 m en deux longueurs de 3 m au plus : " + droits.map(x => x.valeurs.L).join(", "));
});

test("entre deux raccords : une fois le diamètre, 200 mm au moins", () => {
  const p = pose([["a", 0, 0], ["b", 3, 0], ["c", 3, 0.6], ["d", 6, 0.6]], [["a", "b", rond(400), 900], ["b", "c", rond(400), 900], ["c", "d", rond(400), 900]]);
  for (const x of p.filter(q => q.id === "droit_circ")) assert.ok(x.valeurs.L >= 399, "droit de " + x.valeurs.L + " mm");
});

test("colonnes de même sens : les départs se rangent selon leur destination", () => {
  // deux descentes d'un même noeud, l'une repart vers l'avant, l'autre vers l'arrière
  const n = [["a", 0, 0, 4], ["b", 4, 0, 4], ["c", 4, 0, 3], ["d", 8, 0, 3], ["e", 4, 0, 3.01], ["f", 1, 0, 3]];
  const p = pose(n, [["a", "b", rond(450), 3000], ["b", "c", rond(355), 1525], ["c", "d", rond(355), 1525], ["b", "e", rond(355), 1490], ["e", "f", rond(355), 1490]]);
  const x = id => p.find(q => q.t === id && q.id === "coude_circ" && Math.abs(q.ports[0].dir[2]) > 0.7);
  assert.ok(x("T1") && x("T3"), "un coude au pied de chaque colonne");
  const haut = id => p.find(q => q.t === id && q.id === "droit_circ" && Math.abs(q.ports[0].dir[2]) > 0.7).O[0];
  assert.ok(haut("T1") > haut("T3"), "celui qui va vers l'avant descend devant : " + haut("T1") + " / " + haut("T3"));
});

test("CTA : sur chaque piquage, transformation, piège à son puis réseau, au dessin et au calcul", () => {
  const r = neuf();
  T.tracer(r, "V1", [{ x: 14, y: 0 }], { reseau: "soufflage" });
  T.poserBouche(r, 0, { x: 14, y: 2.5 }, { reseau: "soufflage", debit: 900 });
  r.noeuds[0].hauteur = 2.8;
  T.deriver(r);
  const sans = A.calculer(r), id = r.troncons[0].id;
  assert.ok(sans.alertes.some(a => /piège à son non saisie/.test(a.texte)), "perte non saisie signalée");
  r.noeuds[0].cta = { longueur: 2000, largeur: 900, hauteur: 1250, branches: { soufflage: { forme: "rectangulaire", l: 600, h: 400, piegeL: 1250, piegePa: 30 } } };
  const avec = A.calculer(r), noms = avec.troncons[id].singulieres.map(z => z.nom);
  assert.ok(noms.includes("Transformation au piquage de la CTA") && noms.includes("Piège à son de la CTA"), noms.join(", "));
  assert.ok(avec.troncons[id].dp >= sans.troncons[id].dp + 30);
  // un silencieux déjà saisi sur le tronçon n'est pas compté deux fois
  r.troncons[0].accessoires = [{ type: "silencieux", nom: "Silencieux", pa: 50 }];
  assert.strictEqual(A.calculer(r).troncons[id].singulieres.filter(z => /Silencieux|Piège/.test(z.nom)).length, 1);
  const AS = require("../src/assemblage3d.js"), poser = AS.assembler;
  let asm;
  AS.assembler = (...a) => (asm = poser(...a));
  V.rendu(r, A.calculer(r), { numeros: false, res: 1, grossir: 1 });
  AS.assembler = poser;
  assert.deepStrictEqual(asm.refus, []);
  const suite = asm.pieces.filter(q => q.t === id).map(q => q.id);
  assert.deepStrictEqual(suite.slice(0, 2), ["transfo_rect", "organe_silencieux"], suite.join(", "));   // piquage rectangulaire, réseau rectangulaire
  assert.strictEqual(suite.filter(x => x === "organe_silencieux").length, 1);
  assert.strictEqual(asm.pieces.find(q => q.id === "organe_silencieux").valeurs.long, 1250);
  const caisson = asm.pieces.find(q => q.id === "caisson").valeurs;
  assert.deepStrictEqual([caisson.l, caisson.p, caisson.h], [2000, 900, 1250]);
});

test("CTA dessinée : chaque gaine part de son piquage, sur sa face, et rejoint son tracé", () => {
  const K = require("../src/cta.js"), AS = require("../src/assemblage3d.js");
  const profil = [...K.rectangle(8, 4), "2,4", "3,4"];   // un caisson et sa bosse sur le dessus
  for (const face of ["x+", "x-", "y+", "y-", "z+"]) for (const tour of [0, 90]) {
    const r = neuf();
    T.tracer(r, "V1", [{ x: 14, y: 0 }], { reseau: "soufflage" });
    T.poserBouche(r, 0, { x: 14, y: 2.5 }, { reseau: "soufflage", debit: 900 });
    r.noeuds[0].cta = { profil, profondeur: 1000, tour, branches: { soufflage: { face, pos: K.milieu(K.lire({ profil, profondeur: 1000 }), face) } } };
    T.deriver(r);
    const poser = AS.assembler;
    let asm;
    AS.assembler = (...a) => (asm = poser(...a));
    V.rendu(r, A.calculer(r), { numeros: false, res: 1, grossir: 1, ecart: 1 });
    AS.assembler = poser;
    assert.deepStrictEqual(asm.refus, [], face + " " + tour);
    const caissons = asm.pieces.filter(q => q.id === "caisson");
    assert.strictEqual(caissons.length, 1, "un seul volume, au profil dessiné");
    assert.strictEqual(caissons[0].valeurs.profil.paves.length, 3, "le profil en trois pavés");
    const premier = asm.pieces.find(q => q.t && q.ports.length), n = K.normale(K.lire(r.noeuds[0].cta), face);
    const dir = premier.ports[1].p.map((v, i) => v - premier.ports[0].p[i]), l = Math.hypot(...dir);
    assert.ok(dir.reduce((s, v, i) => s + v * n[i], 0) / l > 0.99, "sort de la face " + face + " tournée de " + tour);
    const bouche = asm.pieces.find(q => q.genre === "bouche").O;
    assert.ok(Math.abs(bouche[0] - 14) < 0.6 && Math.abs(Math.abs(bouche[1]) - 2.5) < 0.6, face + " " + tour + " : bouche en " + bouche.map(v => v.toFixed(2)));
  }
});

test("CTA : deux piquages superposés se désaxent vers leurs gaines tracées côte à côte ; piegeL 0 : pas de piège", () => {
  const AS = require("../src/assemblage3d.js");
  const contour = [[0, 0], [2000, 0], [2000, 1500], [0, 1500]], branche = (z, extra) => ({ face: "x+", pos: [2000, 0, z], forme: "rectangulaire", l: 600, h: 400, ...extra });
  const monter = (ecart, piegeL) => {
    const r = neuf();
    r.noeuds[0].cta = { contour, profondeur: 1100, tour: 0, branches: { soufflage: branche(450, piegeL === 0 ? { piegeL } : {}), reprise: branche(1100, piegeL === 0 ? { piegeL } : {}) } };
    T.tracer(r, "V1", [{ x: 6, y: ecart }, { x: 14, y: ecart }], { reseau: "soufflage" });
    T.poserBouche(r, 0, { x: 14, y: ecart + 2.5 }, { reseau: "soufflage", debit: 2500 });

    T.tracer(r, "V1", [{ x: 6, y: -ecart }, { x: 14, y: -ecart }], { reseau: "reprise" });
    T.poserBouche(r, 0, { x: 14, y: -ecart - 2.5 }, { reseau: "reprise", debit: 2500 });
    T.deriver(r);
    const poser = AS.assembler;
    let asm;
    AS.assembler = (...a) => (asm = poser(...a));
    V.rendu(r, A.calculer(r), { numeros: false, res: 1, grossir: 1, ecart: 1 });
    AS.assembler = poser;
    assert.deepStrictEqual(asm.refus, []);
    return { asm, r };
  };
  const { asm, r } = monter(0.45);
  const desaxees = asm.pieces.filter(q => /^transfo_/.test(q.id) && q.valeurs.dy);
  assert.deepStrictEqual(desaxees.map(q => Math.abs(q.valeurs.dy)), [450, 450], "les deux transformations se désaxent");
  // selon le sens de l'air, la sortie de la pièce est son premier ou son second raccordement : on prend le plus éloigné du caisson
  const fins = desaxees.map(q => q.ports.reduce((a, b) => (b.p[0] > a.p[0] ? b : a)).p[1] - r.noeuds[0].y).sort((a, b) => a - b);
  assert.ok(Math.abs(fins[0] + 0.45) < 0.01 && Math.abs(fins[1] - 0.45) < 0.01, "chacune arrive sur sa gaine : " + fins.map(v => v.toFixed(2)));
  assert.strictEqual(asm.pieces.filter(q => q.id === "organe_silencieux").length, 2, "rien de saisi : un piège par piquage");
  assert.strictEqual(monter(0.45, 0).asm.pieces.filter(q => q.id === "organe_silencieux").length, 0, "longueur 0 : aucun piège");
});

test("CTA tracée en L aux cotes : la 3D, les cotes et la planche suivent le contour et la profondeur", () => {
  const K = require("../src/cta.js"), AS = require("../src/assemblage3d.js");
  const contour = [[0, 0], [2430, 0], [2430, 870], [1110, 870], [1110, 1640], [0, 1640]], cta = { contour, profondeur: 935, branches: {} };
  const c = K.lire(cta);
  for (const [rs, face] of [["soufflage", "x+"], ["reprise", "z+"], ["air_neuf", "x-"], ["rejet", "y+"]]) cta.branches[rs] = { face, pos: K.milieu(K.lire(cta), face), forme: "circulaire", d: 355 };
  const r = neuf();
  r.noeuds[0].cta = cta;
  T.tracer(r, "V1", [{ x: 14, y: 0 }], { reseau: "soufflage" });
  T.poserBouche(r, 0, { x: 14, y: 2.5 }, { reseau: "soufflage", debit: 900 });
  T.deriver(r); T.numeroter(r);
  const poser = AS.assembler;
  let asm;
  AS.assembler = (...a) => (asm = poser(...a));
  const vue = V.rendu(r, A.calculer(r), { numeros: false, res: 8, grossir: 1, ecart: 1 });
  AS.assembler = poser;
  assert.deepStrictEqual(asm.refus, []);
  const caisson = asm.pieces.find(q => q.id === "caisson");
  assert.deepStrictEqual([caisson.valeurs.l, caisson.valeurs.p, caisson.valeurs.h], [2430, 935, 1640]);
  assert.strictEqual(caisson.dimensions, "2430 x 1640 mm, profondeur 935 mm");
  assert.ok(c.contour.length === 6 && vue.svg.length > 0);
  const planches = V.planches(r, A.calculer(r), { affaire: {} }), feuille = planches[planches.length - 1];
  assert.strictEqual(feuille.titre, "CTA, profil et cotes");
  for (const cote of ["2430", "870", "1320", "770", "1110", "1640", "935"]) assert.ok(feuille.svg.includes(">" + cote + "</text>"), "cote " + cote + " sur la planche");
  assert.ok(feuille.svg.includes("profondeur 935 mm") && feuille.svg.includes("Soufflage Ø355"));
  assert.ok(planches[0].svg.includes("Planche 1 / " + planches.length), "la feuille CTA compte dans le total");
});

test("chaque bouche est dessinée à sa hauteur, quel que soit l'écart avec la gaine", () => {
  for (const h of [2.8, 2.75, 2.7, 2.5, 1.6, 0.3, 3.4]) {
    const r = neuf();
    T.tracer(r, "V1", [{ x: 8, y: 0 }], { reseau: "soufflage" });
    T.poserBouche(r, 0, { x: 8, y: 2.5 }, { reseau: "soufflage", debit: 100 });
    r.noeuds.find(x => x.type === "groupe").hauteur = h;
    T.deriver(r);
    const P = require("../src/pieces3d.js"), AS = require("../src/assemblage3d.js"), poser = AS.assembler;
    let pieces;
    AS.assembler = (...a) => { const x = poser(...a); pieces = x.pieces; return x; };
    V.rendu(r, A.calculer(r), { numeros: false, res: 1 });
    AS.assembler = poser;
    const z = pieces.find(q => q.genre === "bouche").O[2];
    assert.ok(Math.abs(z - h) < 0.15, "bouche à " + h + " m dessinée à " + z.toFixed(2));
    assert.ok(pieces.filter(q => q.genre === "flexible").every(q => q.valeurs.L == null || q.valeurs.L <= 2000.5));
  }
});

test("raccords courts : un décroché plus court que les coudes est absorbé, un vrai dévoiement est dessiné", () => {
  const trace = y => [["a", 0, 0], ["b", 3, 0], ["c", 3, y], ["d", 6, y]];
  const liens = [["a", "b", plat(600, 150)], ["b", "c", plat(600, 150)], ["c", "d", plat(600, 150)]];
  assert.strictEqual(compter("coude", trace(0.12), liens), 0);
  assert.strictEqual(compter("coude", trace(2), liens), 2);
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

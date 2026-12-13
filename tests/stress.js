// Test de robustesse : node tests/stress.js [nombre de réseaux]
// Réseaux tirés au hasard (formes, critères, usages, fuites, sections imposées, accessoires) :
// aucun plantage, débits conservés, pertes finies et positives hors confluences, pression du
// ventilateur égale au circuit le plus défavorisé, sections tenant le critère quand elles sont proposées.
const assert = require("assert");
const A = require("../src/aeraulique.js");
const IA = require("../src/api_ia.js");

let graine = 20261129;
const alea = () => ((graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648);
const choix = l => l[Math.floor(alea() * l.length)];
const N = Number(process.argv[2]) || 400;

function reseauAuHasard() {
  const appareil = choix(["cta", "caisson", "insufflation"]);
  const reseaux = { cta: ["soufflage", "reprise", "air_neuf", "rejet"], caisson: ["extraction", "rejet"], insufflation: ["air_neuf", "soufflage"] }[appareil];
  const etages = [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }, { nom: "R+2", altitude: 6 }];
  const noeuds = [{ id: "V", type: "source", appareil, etage: 2 }], troncons = [];
  let k = 0;
  const branche = (de, reseau, profondeur, premier) => {
    const terminal = reseau === "air_neuf" || reseau === "rejet" || profondeur === 0 || alea() < 0.25;
    const id = "N" + (++k), etage = Math.max(0, Math.min(2, (noeuds.find(x => x.id === de).etage) - (alea() < 0.3 ? 1 : 0)));
    const t = { id: "T" + k, de, vers: id, longueur: Math.round(alea() * 120) / 10, coudes90: Math.floor(alea() * 3), coudes45: alea() < 0.2 ? 1 : 0 };
    if (premier) t.reseau = reseau;
    if (alea() < 0.3) t.forme = choix(["circulaire", "rectangulaire", "oblong", "flexible"]);
    if (alea() < 0.1) { if (t.forme === "rectangulaire" || t.forme === "oblong") { t.l = choix([300, 400, 500]); t.h = choix([150, 200, 250]); } else t.d = choix([125, 160, 200, 250, 315]); }
    if (alea() < 0.1) t.accessoires = [{ nom: "Registre", pa: Math.round(alea() * 30) }];
    if (alea() < 0.1) t.hauteurMax = choix([200, 250, 300]);
    troncons.push(t);
    if (terminal) { noeuds.push({ id, type: "groupe", etage, debit: reseau === "air_neuf" || reseau === "rejet" ? undefined : Math.round(30 + alea() * 900), nombre: alea() < 0.1 ? 2 : 1 }); return; }
    noeuds.push({ id, type: "noeud", etage });
    const nb = 1 + Math.floor(alea() * 3);
    for (let i = 0; i < nb; i++) branche(id, reseau, profondeur - 1, false);
  };
  for (const r of reseaux) branche("V", r, 3, true);
  // piquages à 45° sur certains tronçons, sans tirage au sort pour garder les mêmes réseaux
  troncons.forEach((t, i) => { if (i % 5 === 2) t.piquage = 45; else if (i % 7 === 3) t.piquage = 90; });
  const parametres = {
    piquage: k % 2 ? 45 : 90, usage: choix(["habitation", "tertiaire"]), critere: choix(["abaque", "vitesse", "perte"]), ambiance: choix(["nr30", "nr40", "industriel"]),
    forme: choix(["circulaire", "rectangulaire", "oblong"]), rectangle: choix(["compacte", "plate"]), etancheite: choix([null, "A", "B", "C", "D"]),
    rayon: choix(["standard", "moyen", "court", "vif"]), niveauComposants: choix(["faible", "normale", "importante"]), etages
  };
  return { parametres, noeuds, troncons };
}

let alertes = 0, sansSection = 0;
const causes = {};
for (let i = 0; i < N; i++) {
  const e = reseauAuHasard();
  let x;
  try { x = IA.calculer(e); } catch (err) { console.error(JSON.stringify(e)); throw err; }
  const { reseau, resultat: r } = x;
  assert.deepStrictEqual(r.erreurs, [], JSON.stringify(r.erreurs));
  for (const t of reseau.troncons) {
    const o = r.troncons[t.id]; if (!o) continue;
    if (!o.section) { sansSection++; const c = `${o.forme}, critère ${o.ctx.critere}${o.ctx.hauteurMax > 0 ? ", hauteur " + o.ctx.hauteurMax + " mm" : ""}`; causes[c] = (causes[c] || 0) + 1; continue; }
    assert.ok(isFinite(o.dp) && isFinite(o.v) && o.v > 0, `tronçon ${t.id} réseau ${i}`);
    assert.ok(o.dpLin >= 0, "perte linéaire positive");
    for (const z of o.singulieres) assert.ok(isFinite(z.dp), z.nom);
    for (const z of o.singulieres) if (!/confluence/.test(z.nom)) assert.ok(z.dp >= 0, `${z.nom} ${z.dp}`);
    const fils = reseau.troncons.filter(u => u.de === t.vers && r.troncons[u.id]);
    if (fils.length) assert.ok(o.q >= fils.reduce((s, u) => s + r.troncons[u.id].q, 0) - 1e-6, "débit amont au moins la somme des débits aval");
    if (!o.impose && o.ctx.critere !== "abaque") assert.ok(A.tient(o.section, o.q, o.ctx).ok, "section proposée tenant le critère");
  }
  for (const s of Object.values(r.systemes)) for (const c of Object.values(s.cotes)) {
    assert.ok(isFinite(c.pTotale) && c.pTotale >= c.pComposants - 1e-9);
    assert.ok(Math.abs(c.pReseau - c.details.reduce((u, d) => u + d.p, 0)) < 1e-6);
  }
  for (const [cle, cr] of Object.entries(r.critiques)) {
    const ps = Object.values(r.noeuds).filter(b => b.reseau === cr.reseau && `${cr.systeme}:${b.reseau}` === cle).map(b => b.p);
    if (ps.length) assert.ok(Math.abs(cr.p - Math.max(...ps)) < 1e-6, "circuit critique = bouche la plus défavorisée");
  }
  alertes += r.alertes.length;
}
console.log(`${N} réseaux calculés sans erreur ; ${sansSection} tronçon(s) sans section admise (signalés en alerte) ; ${alertes} alertes au total.`);
if (sansSection) console.log("Sans section :", Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([c, k]) => `${c} (${k})`).join(" ; "));

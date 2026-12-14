// Tests du pilotage par une IA : node tests/test_ia.js
// Module des outils (src/api_ia.js), description publiée (b27-outil.json) et serveur MCP
// (src/mcp_serveur.js) piloté comme le ferait un client : ancienne poignée de main initialize,
// puis MCP 2026-07-28 sans état ; outils de la page simulés (WebMCP et window.B27).
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const IA = require("../src/api_ia.js");
const A = require("../src/aeraulique.js");
let n = 0;
async function test(nom, f) { await f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);

// Client MCP et en-tête _meta de la partie commune des outils B27 (src/pilotage_ia.js).
const C = require("../src/pilotage_ia.js");
const client = () => C.clientMCP(path.join(__dirname, "..", "src", "mcp_serveur.js"));
const META = C.META_MCP;
const OUTILS = ["gaines_catalogue", "gaines_exemple", "gaines_calculer", "gaines_debit"];

(async () => {
  await test("exemple : conforme, deux côtés de CTA, mêmes pressions que la page", () => {
    const r = IA.calculer(IA.exemple()).resume;
    assert.strictEqual(r.conforme, true, r.verdict);
    assert.deepStrictEqual(r.ventilateurs.map(v => v.cote), ["soufflage", "extraction"]);
    proche(r.ventilateurs[0].p_totale_pa, 699, 0.5, "soufflage");
    proche(r.ventilateurs[1].p_totale_pa, 482, 0.5, "extraction");
    assert.ok(r.troncons.every(t => t.section), "une section par tronçon");
    assert.ok(r.hypotheses.some(h => /hors de son domaine/.test(h)), "domaine du DTU rappelé hors logement");
  });
  await test("exemple VMC : conforme, foisonnement, plages de dépression dans le résumé", () => {
    const r = IA.calculer(IA.exemple("vmc")).resume;
    assert.strictEqual(r.conforme, true, r.verdict);
    assert.strictEqual(r.vmc.length, 1);
    const v = r.vmc[0], cu = v.colonnes.find(c => c.nom === "Colonne cuisines");
    assert.deepStrictEqual([cu.temporisees, cu.k], [5, 0.6]);
    proche(v.q_debit_max_m3h, (5 * (0.6 * 105 + 0.4 * 45) + 5 * 45) * 1.12, 0.05, "débit maximal");
    proche(v.q_debit_min_m3h, (5 * 45 + 5 * 45) * 1.12, 0.05, "débit minimal");
    assert.ok(v.depression_admise_debit_max_pa && v.depression_admise_debit_min_pa, "plages non vides");
    proche(r.ventilateurs[0].p_totale_pa, v.depression_admise_debit_max_pa[0], 0.05, "pression du caisson : borne basse au débit maximal");
    assert.ok(/dépression admise/.test(r.verdict));
    assert.ok(r.troncons.every(t => !/^Ø (63|50)$/.test(t.section)), "pas de diamètre sous 80 mm");
    assert.deepStrictEqual(IA.composantsDefaut("vmc"), []);
  });
  await test("VMC : départs du caisson déduits, usage habitation et fuites par défaut signalés", () => {
    const e = IA.exemple("vmc");
    delete e.parametres.usage; delete e.noeuds[0].fuites;
    for (const t of e.troncons) delete t.reseau;
    const c = IA.completer(e);
    assert.deepStrictEqual(c.erreurs, []);
    assert.strictEqual(c.reseau.parametres.usage, "habitation");
    assert.deepStrictEqual(c.reseau.troncons.filter(t => t.de === "V1").map(t => t.reseau), ["extraction", "rejet"]);
    assert.ok(c.ajouts.some(a => /usage = habitation/.test(a)) && c.ajouts.some(a => /fuites = neuf/.test(a)));
    const f = IA.completer({ ...IA.exemple("vmc"), noeuds: IA.exemple("vmc").noeuds.map((n, i) => i ? n : { ...n, fuites: "parfois" }) });
    assert.ok(f.erreurs.some(x => /parfois/.test(x) && /joints/.test(x)));
  });
  await test("réseau incomplet : erreurs lisibles, rien n'est inventé", () => {
    const r = IA.calculer({ parametres: { critere: "magique" }, noeuds: [{ id: "V", type: "source" }, { id: "B", type: "groupe" }], troncons: [{ id: "T1", de: "V", vers: "X" }] }).resume;
    assert.strictEqual(r.conforme, false);
    assert.ok(r.erreurs.some(e => /magique/.test(e) && /abaque/.test(e)), "valeur inconnue, avec les valeurs admises");
    assert.ok(r.erreurs.some(e => /X inconnu/.test(e)));
    assert.ok(r.completions.some(c => /longueur = 5/.test(c)), "valeurs par défaut signalées");
  });
  await test("bouche sans débit : alerte haute, non conforme", () => {
    const e = IA.exemple(); delete e.noeuds.find(x => x.id === "B2").debit;
    const r = IA.calculer(e).resume;
    assert.strictEqual(r.conforme, false);
    assert.ok(r.alertes.some(a => a.niveau === "haute" && /débit non saisi/.test(a.texte)));
  });
  await test("réseaux déduits des départs d'un ventilateur, signalés", () => {
    const c = IA.completer({ noeuds: [{ id: "V", type: "source", appareil: "caisson" }, { id: "B", type: "groupe", debit: 90 }, { id: "R", type: "groupe" }], troncons: [{ id: "T1", de: "V", vers: "B", longueur: 3 }, { id: "T2", de: "V", vers: "R", longueur: 1 }] });
    assert.deepStrictEqual(c.erreurs, []);
    assert.deepStrictEqual(c.reseau.troncons.map(t => t.reseau), ["extraction", "rejet"]);
    assert.ok(c.ajouts.some(a => /à vérifier/.test(a)));
    const r = A.calculer(c.reseau);
    proche(r.troncons.T2.q, 90, 1e-9, "le rejet prend le débit extrait");
  });
  await test("aide au débit", () => {
    assert.strictEqual(IA.debitReglementaire({ mode: "logement", pieces: 4, piece: "cuisine" }).q, 120);
    assert.strictEqual(IA.debitReglementaire({ mode: "travail", categorie: "reunion", occupants: 10 }).q, 300);
  });
  await test("schémas : l'exemple n'emploie que des valeurs admises", () => {
    const s = IA.schema(), p = s.properties.parametres.properties, ex = IA.exemple();
    for (const k of ["usage", "critere", "ambiance", "forme"]) assert.ok(p[k].enum.includes(ex.parametres[k]), k);
    const reseaux = s.properties.troncons.items.properties.reseau.enum;
    for (const t of ex.troncons) if (t.reseau) assert.ok(reseaux.includes(t.reseau), t.id);
    for (const o of IA.description().outils) assert.ok(/^gaines_[a-z_]+$/.test(o.name) && o.description && o.inputSchema.type === "object", o.name);
    assert.ok(IA.catalogue().rayons_coudes.length >= 3);
  });
  await test("partie commune : copie identique à la copie maîtresse des outils B27", () => {
    const ok = C.copieAJour(path.join(__dirname, "..", "src", "pilotage_ia.js"));
    if (ok === null) { console.log("   (copie maîtresse absente de ce poste : comparaison sautée)"); return; }
    assert.ok(ok, "recopier : python _modele/_outils/pilotage-ia/copier.py <dossier>");
  });
  await test("b27-outil.json à jour (node src/mcp_serveur.js --description > b27-outil.json)", () => {
    const publie = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "b27-outil.json"), "utf8"));
    assert.deepStrictEqual(publie, JSON.parse(JSON.stringify(IA.description())));
  });
  await test("serveur MCP, ancienne poignée de main (clients 2025-11-25)", async () => {
    const c = client();
    const ini = await c.demander("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    assert.strictEqual(ini.result.protocolVersion, "2025-11-25");
    assert.ok(ini.result.capabilities.tools && ini.result.serverInfo.name === "calculette-gaines-ventilation" && ini.result.instructions);
    c.notifier("notifications/initialized");
    const l = await c.demander("tools/list");
    assert.deepStrictEqual(l.result.tools.map(t => t.name), OUTILS);
    assert.ok(l.result.tools.every(t => t.annotations.readOnlyHint === true && !("lieu" in t)));
    const ex = await c.demander("tools/call", { name: "gaines_exemple", arguments: {} });
    const r = await c.demander("tools/call", { name: "gaines_calculer", arguments: { reseau: ex.result.structuredContent } });
    assert.strictEqual(r.result.isError, false);
    assert.deepStrictEqual(JSON.parse(r.result.content[0].text), r.result.structuredContent, "texte = JSON du contenu structuré");
    proche(r.result.structuredContent.ventilateurs[0].p_totale_pa, 699, 0.5);
    const mauvais = await c.demander("tools/call", { name: "gaines_calculer", arguments: { reseau: { noeuds: [], troncons: [{ id: "T", de: "A", vers: "B" }] } } });
    assert.strictEqual(mauvais.result.isError, true, "réseau invalide signalé à l'agent");
    const deb = await c.demander("tools/call", { name: "gaines_debit", arguments: { mode: "travail", categorie: "bureaux", occupants: 4 } });
    assert.strictEqual(deb.result.structuredContent.q, 100);
    const inconnu = await c.demander("tools/call", { name: "gaines_note", arguments: {} });
    assert.strictEqual(inconnu.error.code, -32602, "outil de la page absent du serveur");
    const methode = await c.demander("resources/list");
    assert.strictEqual(methode.error.code, -32601);
    const fin = await c.fermer();
    assert.strictEqual(fin.code, 0, "fin propre à la fermeture de stdin");
    assert.ok(!fin.recus.some(m => m.id === undefined), "aucune réponse à une notification");
  });
  await test("serveur MCP 2026-07-28 : server/discover, _meta à chaque requête", async () => {
    const c = client();
    const d = await c.demander("server/discover", {});
    assert.deepStrictEqual(d.result.supportedVersions, ["2026-07-28"]);
    assert.strictEqual(d.result.resultType, "complete");
    assert.ok(d.result._meta["io.modelcontextprotocol/serverInfo"].name === "calculette-gaines-ventilation");
    const l = await c.demander("tools/list", { _meta: META });
    assert.strictEqual(l.result.resultType, "complete");
    assert.strictEqual(l.result.tools.length, OUTILS.length);
    const r = await c.demander("tools/call", { name: "gaines_calculer", arguments: { reseau: IA.exemple() }, _meta: META });
    assert.strictEqual(r.result.resultType, "complete");
    assert.strictEqual(r.result.structuredContent.conforme, true);
    const v = await c.demander("tools/list", { _meta: { ...META, "io.modelcontextprotocol/protocolVersion": "2099-01-01" } });
    assert.strictEqual(v.error.code, -32022);
    assert.deepStrictEqual(v.error.data, { supported: ["2026-07-28"], requested: "2099-01-01" });
    await c.fermer();
  });
  await test("WebMCP : outils déclarés par registerTool et exécutés comme window.B27", async () => {
    // navigateur simulé : document.modelContext (brouillon W3C) et une page minimale
    const declares = [];
    global.document = { modelContext: { registerTool: o => { declares.push(o); } } };
    const stock = {};
    global.localStorage = { getItem: k => (k in stock ? stock[k] : null), setItem: (k, v) => { stock[k] = String(v); } };
    let reseau = { parametres: {}, noeuds: [{ id: "V1", type: "source", appareil: "cta", x: 0, y: -75 }], troncons: [] }, resultat = A.calculer(reseau);
    const page = { cle: "essai", versionTrace: 3, reseau: () => reseau, resultat: () => resultat, pret: () => !!resultat && Object.keys(resultat.troncons).length > 0,
      installer: (r, disposer) => { reseau = r; if (disposer) r.noeuds.forEach((x, i) => { x.x = i * 180; x.y = -75; }); resultat = A.calculer(r); return 0; },
      affaire: () => {}, note: () => { throw new Error("pas de note hors navigateur"); } };
    const B27 = IA.brancherPage(page);
    try {
      assert.deepStrictEqual(declares.map(o => o.name), [...OUTILS, "gaines_lire", "gaines_charger", "gaines_restaurer", "gaines_note"]);
      assert.strictEqual(B27.webmcp, 8);
      assert.ok(declares.every(o => typeof o.execute === "function" && o.inputSchema && typeof o.annotations.readOnlyHint === "boolean"));
      assert.strictEqual(declares.find(o => o.name === "gaines_charger").annotations.readOnlyHint, false);
      const vide = await B27.appeler("gaines_note", {});
      assert.strictEqual(vide.ok, false, "pas de note sans réseau");
      const ch = await declares.find(o => o.name === "gaines_charger").execute({ reseau: IA.exemple() });
      assert.strictEqual(ch.ok, true); assert.strictEqual(ch.disposition, "automatique");
      proche(ch.resume.ventilateurs[0].q_m3h, 1750, 1e-9);
      assert.ok(JSON.parse(stock.essai_avant_ia).noeuds.length === 1, "réseau remplacé gardé");
      const re = await B27.appeler("gaines_restaurer", {});
      assert.strictEqual(re.ok, true); assert.strictEqual(reseau.noeuds.length, 1, "réseau d'avant remis");
      assert.strictEqual(B27.lire().reseau.noeuds.length, 1);
      await assert.rejects(B27.appeler("eau_froide_cvc_calculer", {}), /inconnu ici/);
    } finally { delete global.document; delete global.localStorage; delete global.B27; }
  });
  await test("piquages : 90° par défaut, 45° accepté, autre angle refusé, visible dans le résumé", () => {
    const d = IA.completer(IA.exemple());
    assert.strictEqual(d.reseau.parametres.piquage, 90);
    assert.ok(d.ajouts.includes("parametres.piquage = 90 (défaut)"));
    const e = IA.exemple(); e.parametres.piquage = 45;
    const r = IA.calculer(e).resume;
    assert.ok(r.troncons.some(t => t.singulieres.some(z => /dérivation à 45°/.test(z.nom))));
    assert.ok(r.hypotheses.some(h => /^Piquages à 45°/.test(h)));
    assert.ok(r.ventilateurs[0].p_totale_pa < 699 && Math.abs(r.ventilateurs[1].p_totale_pa - 482) < 0.5);
    const f = IA.exemple(); f.parametres.piquage = 30; f.troncons[1].piquage = 60;
    const c = IA.completer(f);
    assert.ok(c.erreurs.some(x => /parametres\.piquage/.test(x) && /90, 45/.test(x)));
    assert.ok(c.erreurs.some(x => /troncons\[T2\]\.piquage/.test(x)));
    const s = IA.schema().properties;
    assert.deepStrictEqual(s.parametres.properties.piquage.enum, [90, 45]);
    assert.deepStrictEqual(s.troncons.items.properties.piquage.enum, [90, 45]);
    assert.deepStrictEqual(IA.catalogue().piquages_degres, [90, 45]);
  });
  console.log(`${n} tests passés`);
})().catch(e => { console.error(e); process.exit(1); });

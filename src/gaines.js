/* Calculette Gaines de ventilation : la page. Relie le tracé sur plan (src/traceur.js, src/trace.js),
   la vue 3D (src/vue3d.js), le moteur (src/aeraulique.js) et les panneaux. Le calcul se refait à chaque modification. */
(function () {
  "use strict";
  const A = window.AERAU, DON = window.DONNEES_GV, SING = window.SINGULARITES_GV, IA = window.B27_IA;
  const T = window.TRACE, V = window.VUE3D, F = window.FONDS;
  const fmt = A.fmt;
  const CLE = "calculette_gv";
  const $ = id => document.getElementById(id);
  const message = CHARTE.message;
  const esc = CHARTE.esc;
  const COULEURS = V.COULEURS;
  const typeTerminal = id => { const r = reseauNoeud(id); return r === "air_neuf" ? "prise" : r === "rejet" ? "rejet" : "bouche"; };

  /* ---------------- modèle */
  function vierge() {
    return {
      projet: "", plan: 1,
      parametres: { ...JSON.parse(JSON.stringify(A.PARAMETRES_DEFAUT)), forme: "mixte", etages: [{ nom: "RDC", altitude: 0, hg: T.HG }, { nom: "R+1", altitude: 3, hg: T.HG }] },
      noeuds: [], troncons: []
    };
  }
  // Réseau complété et, s'il vient de l'ancien synoptique ou d'un agent, mis au plan
  function adopter(r) {
    r.parametres = Object.assign(JSON.parse(JSON.stringify(A.PARAMETRES_DEFAUT)), r.parametres || {});
    if (!r.parametres.etages || !r.parametres.etages.length) r.parametres.etages = [{ nom: "RDC", altitude: 0 }];
    r.noeuds = r.noeuds || []; r.troncons = r.troncons || [];
    if (!r.plan || r.noeuds.some(n => n.x == null || n.y == null)) { delete r.plan; T.mettreAuPlan(r); }
    return T.deriver(r);
  }
  let reseau = adopter(charger() || vierge());
  let resultat = null;
  function charger() {
    try { const s = localStorage.getItem(CLE); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function memoriser() {
    try { localStorage.setItem(CLE, JSON.stringify(reseau)); } catch (e) { /* stockage indisponible */ }
  }
  const P = () => reseau.parametres;
  const noeud = id => reseau.noeuds.find(n => n.id === id);
  const nomNoeud = id => { const n = noeud(id); return n ? (n.nom || n.id) : id; };
  const sources = () => reseau.noeuds.filter(n => n.type === "source");
  // Réseau d'un tronçon : celui du tronçon qui part du ventilateur
  function reseauDe(t) {
    let x = t, k = 0;
    while (x && k++ < 1000) { const n = noeud(x.de); if (n && n.type === "source") return x.reseau || "soufflage"; x = reseau.troncons.find(u => u.vers === x.de); }
    return null;
  }
  const reseauNoeud = id => { const t = reseau.troncons.find(u => u.vers === id); return t ? reseauDe(t) : null; };
  // Ventilateur dont dépend un nœud, en remontant le réseau
  function sourceDe(id) {
    let x = reseau.troncons.find(u => u.vers === id), k = 0;
    while (x && k++ < 1000) { const n = noeud(x.de); if (n && n.type === "source") return n; x = reseau.troncons.find(u => u.vers === x.de); }
    return null;
  }
  const enVmc = id => { const s = sourceDe(id); return !!(s && s.appareil === "vmc"); };
  const reseauxDe = app => (A.APPAREILS[app || "cta"] || A.APPAREILS.cta).reseaux;

  /* ---------------- tracé sur plan */
  const annules = [], refaits = [];
  const instantane = () => JSON.stringify({ n: reseau.noeuds, t: reseau.troncons, p: reseau.parametres });
  function avant() {
    const x = instantane();
    if (annules[annules.length - 1] === x) return;
    annules.push(x); if (annules.length > 80) annules.shift();
    refaits.length = 0; boutonsAnnuler();
  }
  function revenir(de, vers) {
    if (!de.length) return;
    vers.push(instantane());
    const x = JSON.parse(de.pop());
    reseau.noeuds = x.n; reseau.troncons = x.t; reseau.parametres = x.p;
    if (trc.sel && !(trc.sel.type === "noeud" ? noeud(trc.sel.id) : reseau.troncons.find(t => t.id === trc.sel.id))) trc.sel = null;
    trc.trait = null;
    parametres(); recalculer(); panneau(); boutonsAnnuler();
  }
  function boutonsAnnuler() { $("bAnnuler").disabled = !annules.length; $("bRefaire").disabled = !refaits.length; }

  let reseauActif = "soufflage";
  const reseauxPossibles = () => { const l = new Set(); for (const s of sources()) for (const r of reseauxDe(s.appareil)) l.add(r); return l.size ? [...l] : reseauxDe("cta"); };
  function listeReseaux() {
    const l = reseauxPossibles();
    if (!l.includes(reseauActif)) reseauActif = l[0];
    $("reseauActif").innerHTML = l.map(k => `<option value="${k}" ${k === reseauActif ? "selected" : ""}>${esc(A.RESEAUX[k].nom)}</option>`).join("");
    $("pastilleActif").style.background = COULEURS[reseauActif];
  }
  function activer(r) { reseauActif = r; listeReseaux(); trc.dessiner(); }
  $("reseauActif").addEventListener("change", e => { activer(e.target.value); trc.aide(); });

  let teintes = null;   // couleur de chaque tronçon selon l'affichage choisi
  const trc = new Traceur($("plan"), {
    reseau: () => reseau,
    resultat: () => resultat,
    fond: id => F.lire(id),
    actif: () => reseauActif,
    activer,
    couleur: t => teintes && teintes[t.id],
    alerte: id => alerteDe(id),
    avant,
    modifie: () => { numeroter(); recalculer(); panneau(); },
    // pendant le glisser, les sections restent celles du dernier calcul : on recalcule au relâcher
    deplace: () => { T.deriver(reseau); trc.dessiner(); },
    selection: () => { panneau(); recalculer(false); },
    message,
    aide: x => { $("aideMode").textContent = x; },
    debit: () => Number($("debitBouche").value) || 0,
    nomBouche: rs => {
      if (rs === "air_neuf") return "Prise d'air neuf";
      if (rs === "rejet") return "Rejet";
      const k = reseau.noeuds.filter(x => x.type === "groupe" && reseauNoeud(x.id) === rs).length + 1;
      return ({ soufflage: "Soufflage ", reprise: "Reprise ", extraction: "Extraction " })[rs] + k;
    },
    outilChange: nom => document.querySelectorAll("#outilsTrace [data-outil]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.outil === nom))),
    niveauChange: () => { ongletsNiveaux(); },
    poserVentilateur: (etage, p) => {
      avant();
      const k = sources().length + 1, app = k === 1 ? "cta" : "caisson";
      const n = { id: T.nouvelId(reseau.noeuds, "V"), nom: (app === "cta" ? "CTA " : "Caisson ") + k, type: "source", appareil: app, composants: IA.composantsDefaut(app, P().niveauComposants), etage, hauteur: 0.6, x: p.x, y: p.y };
      reseau.noeuds.push(n);
      trc.sel = { type: "noeud", id: n.id };
      trc.choisirOutil("gaine");
      listeReseaux(); recalculer(); panneau();
      message(`${n.nom} posé : partez de lui pour tracer chaque réseau.`);
    },
    calage: (i, a, b) => {
      const fond = (P().etages[i] || {}).fond, d = Math.hypot(b.x - a.x, b.y - a.y);
      if (!fond || d < 1e-6) return;
      $("calageActuel").textContent = `Longueur actuelle : ${fmt(d, 2)} m.`;
      $("calageDistance").value = "";
      $("dlgCalage").showModal();
      $("formCalage").onsubmit = e => {
        e.preventDefault();
        const reel = Number(String($("calageDistance").value).replace(",", "."));
        if (!(reel > 0)) return;
        const k = reel / d;
        avant();
        fond.ox = a.x - (a.x - fond.ox) * k; fond.oy = a.y - (a.y - fond.oy) * k; fond.mpp *= k; fond.cale = true;
        // les autres fonds de même taille, pas encore calés, prennent la même échelle
        let memes = 0;
        for (const e2 of P().etages) if (e2.fond && e2.fond !== fond && !e2.fond.cale && e2.fond.w === fond.w) { e2.fond.mpp = fond.mpp; e2.fond.cale = true; memes++; }
        $("dlgCalage").close();
        trc.choisirOutil("selection"); memoriser(); ongletsNiveaux(); trc.cadrer();
        message(`Fond calé : ${fmt(fond.w * fond.mpp, 1)} m de large.` + (memes ? ` Même échelle reprise sur ${memes} autre${memes > 1 ? "s" : ""} niveau${memes > 1 ? "x" : ""}.` : ""));
      };
    },
    repere: (i, p) => {
      const fond = (P().etages[i] || {}).fond;
      if (!fond) { message("Ce niveau n'a pas de fond de plan."); return; }
      avant();
      const autres = P().etages.some((e, k) => k !== i && e.fond && e.fond.repere);
      if (!P().repere || !autres) {
        P().repere = { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 };
        message("Point commun posé. Cliquez le même point sur les autres niveaux.");
      } else {
        fond.ox += P().repere.x - p.x; fond.oy += P().repere.y - p.y;
        message("Fond superposé sur le point commun.");
      }
      fond.repere = true;
      memoriser(); trc.dessiner(); ongletsNiveaux();
    }
  });
  // Numéros T1, T2... du ventilateur vers les bouches, en gardant la sélection
  function numeroter() {
    T.deriver(reseau);
    const t = trc.sel && trc.sel.type === "troncon" ? reseau.troncons.find(x => x.id === trc.sel.id) : null;
    T.numeroter(reseau);
    if (t) trc.sel = { type: "troncon", id: t.id };
  }
  function alerteDe(id) {
    if (!resultat) return null;
    const a = resultat.alertes.filter(x => x.cible === id && x.niveau !== "info");
    if (a.some(x => x.niveau === "haute")) return "haute";
    if (a.length) return "moyenne";
    return null;
  }

  /* ---------------- calcul */
  function recalculer(sauver = true) {
    T.deriver(reseau);
    resultat = A.calculer(reseau);
    teintes = colorer();
    listeReseaux();
    trc.dessiner();
    resultats();
    resultatSelection();
    vue3D();
    if (sauver) memoriser();
  }

  /* ---------------- couleurs du plan */
  let affichage = "reseau";
  try { affichage = localStorage.getItem("calculette_gv_affichage") || "reseau"; } catch (e) { /* rien */ }
  $("affichage").value = affichage;
  if ($("affichage").value !== affichage) { affichage = "reseau"; $("affichage").value = affichage; }
  $("affichage").addEventListener("change", () => {
    affichage = $("affichage").value;
    try { localStorage.setItem("calculette_gv_affichage", affichage); } catch (e) { /* rien */ }
    teintes = colorer(); trc.dessiner();
  });
  const degre = x => { const c = [[47, 143, 91], [212, 165, 20], [188, 63, 56]], t = Math.max(0, Math.min(1, x)); const [a, b, u] = t < 0.5 ? [c[0], c[1], t * 2] : [c[1], c[2], (t - 0.5) * 2]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * u)).join(",")})`; };
  function colorer() {
    const leg = $("legendeSyn");
    const reseaux = () => { const vus = new Set(reseau.troncons.map(reseauDe).filter(Boolean)); return Object.keys(A.RESEAUX).filter(r => vus.has(r)).map(r => `<span class="item-leg"><span class="pastille-leg" style="background:${COULEURS[r]}"></span>${A.RESEAUX[r].nom}</span>`).join("") || `<span class="vide">Pas encore de réseau.</span>`; };
    if (affichage === "reseau" || !resultat) { leg.innerHTML = reseaux(); return null; }
    const out = {};
    if (affichage === "critique") {
      for (const t of reseau.troncons) out[t.id] = "#b9c0c4";
      for (const c of Object.values(resultat.critiques)) for (const id of c.troncons) out[id] = "#d0461f";
      leg.innerHTML = `<span class="item-leg"><span class="pastille-leg" style="background:#d0461f"></span>Circuit le plus défavorisé de chaque réseau, jusqu'à sa bouche</span>`;
      return out;
    }
    const val = {};
    for (const t of reseau.troncons) {
      const x = resultat.troncons[t.id];
      if (!x || !(x.q > 0)) continue;
      if (affichage === "section") { if (x.section) val[t.id] = A.aire(x.section); }
      else if (affichage === "vitesse") { if (x.v != null) val[t.id] = x.v; }
      else if (x.section) val[t.id] = x.R;
    }
    const vs = Object.values(val);
    if (!vs.length) { leg.innerHTML = `<span class="vide">Pas encore de résultat à afficher.</span>`; return null; }
    const lo = Math.min(...vs), hi = Math.max(...vs);
    for (const id in val) out[id] = degre(hi - lo > 1e-9 ? (val[id] - lo) / (hi - lo) : 0.5);
    const txt = v => affichage === "section" ? fmt(v * 1e4, 0) + " cm²" : affichage === "vitesse" ? fmt(v, 1) + " m/s" : fmt(v, 2) + " Pa/m";
    leg.innerHTML = `<span class="item-leg">${esc(txt(lo))}<span class="barre-degrade" style="background:linear-gradient(90deg,${degre(0)},${degre(0.5)},${degre(1)})"></span>${esc(txt(hi))}</span><span class="vide">du plus faible au plus fort</span>`;
    return out;
  }
  function voir(sel) {
    CHARTE.montrerOnglet("reseau");
    requestAnimationFrame(() => trc.selectionner(sel));
  }
  $("bVoirCritique").addEventListener("click", () => {
    if (affichage !== "critique") { $("affichage").value = "critique"; $("affichage").dispatchEvent(new Event("change")); }
    CHARTE.montrerOnglet("reseau");
  });
  for (const tab of ["tabTroncons", "tabBouches", "bilan", "tabVentil", "blocVmc"]) $(tab).addEventListener("click", e => {
    const tr = e.target.closest("tr[data-t], tr[data-n]");
    if (!tr) return;
    voir(tr.dataset.t ? { type: "troncon", id: tr.dataset.t } : { type: "noeud", id: tr.dataset.n });
  });

  /* ---------------- panneau de sélection */
  function champ(lib, html, aide, pleine) {
    html = html.replace(/^<(input|select)/, `<$1 aria-label="${esc(lib)}"`);
    return `<div class="fld${pleine ? " pleine" : ""}"><span class="intitule"${aide ? ` data-aide="${aide}"` : ""}>${lib}</span>${html}</div>`;
  }
  const opt = (v, lib, cur) => `<option value="${v}" ${String(cur) === String(v) ? "selected" : ""}>${esc(lib)}</option>`;
  const ACCESSOIRES = [
    ["clapet", "Clapet coupe-feu"], ["module", "Module de débit constant"], ["modulev", "Module de débit variable"], ["registre", "Registre d'équilibrage"], ["silencieux", "Silencieux"], ["batterie", "Batterie terminale"], ["autre", "Autre"]
  ];
  function paDefautAccessoire(type) {
    const c = type === "silencieux" ? DON.COMPOSANTS.silencieux : null;
    return c ? c.pa[P().niveauComposants || "normale"] : null;
  }
  function blocTroncon(t) {
    const r = reseauDe(t), depuisSource = (noeud(t.de) || {}).type === "source";
    const calc = T.mesurer(reseau, t);
    const formes = [["", "Par défaut (" + A.NOM_FORME[P().forme || "circulaire"] + ")"], ["circulaire", "Circulaire"], ["rectangulaire", "Rectangulaire"], ["oblong", "Oblong"], ["flexible", "Flexible"]];
    const f = t.forme || "";
    const fe = f || P().forme || "circulaire";
    let h = `<section class="sel-bloc"><h3>Tronçon ${esc(t.id)} <span class="sel-de">${esc(nomNoeud(t.de))} vers ${esc(nomNoeud(t.vers))}</span></h3><div class="grid2">`;
    if (depuisSource) {
      const cur = t.reseau || "soufflage", liste = [...reseauxDe(noeud(t.de).appareil)];
      if (!liste.includes(cur)) liste.push(cur);
      h += champ("Réseau", `<select data-t="reseau">${liste.map(k => opt(k, A.RESEAUX[k].nom, cur)).join("")}</select>`, "reseau", true);
    }
    else if (r) h += champ("Réseau", `<div class="valeur-fixe"><span class="pastille-leg" style="background:${COULEURS[r]}"></span>${A.RESEAUX[r].nom}</div>`, "reseau");
    h += champ("Longueur (m)", `<input type="number" min="0" step="0.5" data-t="longueur" value="${t.lonMan ?? ""}" placeholder="${fmt(calc.L, 1)} (tracé)">`, "longueurTrace");
    h += champ("Forme", `<select data-t="forme">${formes.map(([k, l]) => opt(k, l, f)).join("")}</select>`, "forme");
    if (fe === "rectangulaire" || fe === "oblong") h += champ("Largeur imposée (mm)", `<input type="number" min="0" step="10" data-t="l" value="${t.l ?? ""}" placeholder="auto">`) + champ("Hauteur imposée (mm)", `<input type="number" min="0" step="10" data-t="h" value="${t.h ?? ""}" placeholder="auto">`);
    else if (fe !== "mixte") h += champ("Diamètre imposé (mm)", `<select data-t="d"><option value="">Automatique</option>${A.DIAMETRES.map(d => opt(d, "Ø " + d, t.d || "")).join("")}</select>`);
    if (fe !== "flexible") h += champ("Hauteur disponible (mm)", `<input type="number" min="0" step="10" data-t="hauteurMax" value="${t.hauteurMax ?? ""}" placeholder="${P().hauteurMax > 0 ? P().hauteurMax + " (projet)" : "sans limite"}">`, "hauteur");
    if (P().critere === "abaque" && !enVmc(t.vers)) h += champ("Ambiance", `<select data-t="ambiance">${opt("", "Projet (" + A.NOM_AMBIANCE[P().ambiance] + ")", t.ambiance || "")}${["nr30", "nr40", "industriel"].map(k => opt(k, A.NOM_AMBIANCE[k], t.ambiance || "")).join("")}</select>`, "ambiance");
    if (!depuisSource) h += champ("Piquage à l'origine", `<select data-t="piquage">${opt("", "Projet (" + (Number(P().piquage) === 45 ? 45 : 90) + "°)", t.piquage || "")}${opt("90", "À 90°", t.piquage || "")}${opt("45", "À 45°", t.piquage || "")}</select>`, "piquage");
    h += champ("Coudes à 90°", `<input type="number" min="0" step="1" data-t="coudes90" value="${t.coudesMan ? t.coudesMan.c90 : ""}" placeholder="${calc.c90} (tracé)">`, "coudes") +
      champ("Coudes à 45°", `<input type="number" min="0" step="1" data-t="coudes45" value="${t.coudesMan ? t.coudesMan.c45 : ""}" placeholder="${calc.c45} (tracé)">`, "coudes");
    h += `</div><div class="acc-liste">` + (t.accessoires || []).map((a, i) =>
      `<div class="acc-ligne"><select data-acc="${i}" data-k="type" aria-label="Accessoire">${ACCESSOIRES.map(([k, l]) => opt(k, l, window.PIECES3D.genre(a))).join("")}</select>` +
      `<input type="number" min="0" step="1" data-acc="${i}" data-k="pa" value="${a.pa ?? ""}" aria-label="Perte de charge (Pa)" placeholder="Pa"><span class="unite">Pa</span>` +
      `<button type="button" class="bouton-icone petit" data-acc-suppr="${i}" data-ico="corbeille" aria-label="Retirer l'accessoire"></button></div>`).join("") +
      `<button type="button" class="btn sec petit" data-acc-ajout data-ico="plus">Accessoire</button></div><div id="selRes"></div></section>`;
    return h;
  }
  function blocSource(n) {
    const s = resultat && resultat.systemes[n.id];
    let h = `<div class="grid2">` + champ("Appareil", `<select data-n="appareil">${Object.entries(A.APPAREILS).map(([k, x]) => opt(k, x.nom, n.appareil || "cta")).join("")}</select>`, null, true) +
      champ("Rendement global", `<input type="number" min="0.05" max="1" step="0.05" data-n="rendement" value="${n.rendement ?? ""}" placeholder="${fmt(P().rendement, 2)} (projet)">`, "rendement");
    if (n.appareil === "vmc") {
      const V = DON.VMC, w = s && s.vmc, f = n.fuites || "neuf";
      h += champ("Fuites du réseau", `<select data-n="fuites">${opt("neuf", "Réseau neuf : 12 %", f)}${opt("joints", "Accessoires à joints (classe C) : 5 %", f)}${opt("autre", "Autre taux (démarche qualité)", f)}</select>`, "fuitesVmc", true);
      if (f === "autre") h += champ("Taux de fuite (%)", `<input type="number" min="0" step="1" data-n="tauxFuite" value="${n.tauxFuite ?? ""}" placeholder="12">`, "fuitesVmc");
      h += champ("Tirage thermique", `<select data-n="zone">${opt("", "Non compté", n.zone || "")}${["H1", "H2", "H3"].map(z => opt(z, "Zone " + z, n.zone || "")).join("")}</select>`, "zoneVmc") +
        champ("Plage des bouches, bas (Pa)", `<input type="number" min="0" step="5" data-n="dpMin" value="${n.dpMin ?? ""}" placeholder="${V.plageExemple[0]} (exemple)">`, "plageVmc") +
        champ("Plage des bouches, haut (Pa)", `<input type="number" min="0" step="5" data-n="dpMax" value="${n.dpMax ?? ""}" placeholder="${V.plageExemple[1]} (exemple)">`, "plageVmc") +
        champ("Dépression au débit maximal (Pa)", `<input type="number" min="0" step="5" data-n="pvmc1" value="${n.pvmc1 ?? ""}" placeholder="${w ? plageTxt(w.w1, "") : "à choisir"}">`, "pvmc") +
        champ("Dépression au débit minimal (Pa)", `<input type="number" min="0" step="5" data-n="pvmc2" value="${n.pvmc2 ?? ""}" placeholder="${w ? plageTxt(w.w2, "") : "à choisir"}">`, "pvmc") + `</div>` +
        `<p class="hint">Caisson de VMC : la pression donnée est la dépression qu'il doit fournir à son réseau, ses pertes internes non comprises (NF DTU 68.3 P1-1-2 § B.3.3). Plage admise et pression vue par chaque bouche : onglet Résultats.</p>`;
      if (s) h += Object.entries(s.cotes).map(([cote, x]) => `<dl class="det"><dt>Côté ${cote}</dt><dd><b>${fmt(x.q, 0)} m³/h</b> sous <b>${fmt(x.pTotale, 0)} Pa</b></dd><dt>Puissance absorbée</dt><dd>${x.puissance != null ? fmt(x.puissance / 1000, 2) + " kW" : "-"}${x.classeSfp ? ", " + esc(x.classeSfp) : ""}</dd></dl>`).join("");
      return h;
    }
    h += `</div>`;
    if ((n.appareil || "cta") === "cta") h += `</section><section class="sel-bloc"><h3>Volume et piquages <span class="sel-de">fiche du fabricant</span></h3><p class="hint">${esc(resumeCta(n))}</p>` +
      `<button type="button" class="btn sec petit" data-cta data-ico="regle">Modifier la CTA</button>`;
    h += `</section><section class="sel-bloc"><h3>Composants <span class="sel-de">pertes internes du ventilateur</span></h3><div class="comp-liste">` +
      (n.composants || []).map((c, i) => `<div class="acc-ligne"><input type="text" data-comp="${i}" data-k="nom" value="${esc(c.nom)}" aria-label="Composant"><select data-comp="${i}" data-k="cote" aria-label="Côté">${opt("soufflage", "soufflage", c.cote)}${opt("extraction", "extraction", c.cote)}</select><input type="number" min="0" step="5" data-comp="${i}" data-k="pa" value="${c.pa ?? ""}" aria-label="Perte (Pa)"><span class="unite">Pa</span><button type="button" class="bouton-icone petit" data-comp-suppr="${i}" data-ico="corbeille" aria-label="Retirer le composant"></button></div>`).join("") +
      `<button type="button" class="btn sec petit" data-comp-ajout data-ico="plus">Composant</button></div><p class="hint">Valeurs par défaut du tableau 11 du FD CEN/TR 16798-4 (pertes ${esc(P().niveauComposants || "normale")}s) ; à remplacer par celles du fabricant.</p>`;
    if (s) h += Object.entries(s.cotes).map(([cote, x]) => `<dl class="det"><dt>Côté ${cote}</dt><dd><b>${fmt(x.q, 0)} m³/h</b> sous <b>${fmt(x.pTotale, 0)} Pa</b></dd><dt>Réseau / composants</dt><dd>${fmt(x.pReseau, 0)} Pa + ${fmt(x.pComposants, 0)} Pa</dd><dt>Puissance absorbée</dt><dd>${x.puissance != null ? fmt(x.puissance / 1000, 2) + " kW" : "-"}${x.classeSfp ? ", " + esc(x.classeSfp) : ""}</dd></dl>`).join("");
    return h;
  }
  /* ---------------- éditeur de CTA : profil dessiné, piquages posés sur les faces (src/editeur_cta.js) */
  function resumeCta(n) {
    const c = window.CTA.lire(n.cta);
    if (!c) return "CTA non dessinée. Sur chaque piquage : transformation, piège à son, réseau.";
    const poses = reseauxDe("cta").filter(r => (c.branches[r] || {}).face).map(r => `${A.RESEAUX[r].nom.toLowerCase()} (${window.CTA.FACES[c.branches[r].face]})`);
    return `Profil${c.contour ? " de " + c.contour.length + " côtés" : ""}, ${window.CTA.dimensions(c)} ; ${poses.length ? "posés : " + poses.join(", ") : "piquages placés d'après le tracé"}.`;
  }
  // Direction dans laquelle part la gaine tracée de chaque réseau, dans le repère de la vue 3D (y vers le haut du plan)
  function departCta(n, reseauId) {
    const t = reseau.troncons.find(u => u.de === n.id && u.reseau === reseauId);
    if (!t) return { depart: null, taille: "non tracé" };
    const pts = T.chemin(reseau, t);
    let depart = null;
    for (let i = 1; i < pts.length; i++) {
      const d = [pts[i].x - pts[i - 1].x, pts[i - 1].y - pts[i].y, pts[i].z - pts[i - 1].z], l = Math.hypot(...d);
      if (l < 0.05) continue;
      depart = depart || d.map(v => v / l);
      if (Math.abs(d[2]) / l < 0.7 || l >= 0.9) { depart = d.map(v => v / l); break; }
    }
    const s = resultat && resultat.troncons[t.id] && resultat.troncons[t.id].section;
    return { depart, taille: s ? (s.d ? "Ø " + fmt(s.d, 0) : `${fmt(s.l, 0)} x ${fmt(s.h, 0)}`) : "" };
  }
  function ouvrirCta(n) {
    avant();
    n.cta = n.cta || {};
    $("ctaNom").textContent = n.nom || n.id;
    CHARTE.poserIcones($("dlgCta"));
    $("dlgCta").showModal();
    window.EDITEUR_CTA.monter($("ctaCorps"), { cta: n.cta, reseaux: reseauxDe("cta").map(r => ({ id: r, nom: A.RESEAUX[r].nom, couleur: V.COULEURS[r], ...departCta(n, r) })), change: recalculer });
    CHARTE.poserIcones($("ctaCorps"));
    recalculer();
  }
  $("btnCtaFermer").addEventListener("click", () => $("dlgCta").close());
  $("dlgCta").addEventListener("close", () => { $("ctaCorps").innerHTML = ""; panneauGarde(); });

  function panneau() {
    const el = $("panneau"), sel = trc.sel;
    if (!sel) {
      el.innerHTML = `<p class="vide" style="margin-top:0">Cliquez un élément du plan pour le modifier.</p>
        <ol class="vide pas-a-pas"><li>Choisir le niveau, importer son fond de plan (PDF ou image), caler l'échelle sur une cote connue, puis le point commun à tous les niveaux.</li><li>Poser le ventilateur.</li><li>Choisir le réseau actif (soufflage, reprise, air neuf, rejet) et tracer à l'outil Gaine ; Page haut ou bas pose une colonne.</li><li>À l'outil Bouche, cliquer dans chaque pièce : l'antenne se tire seule.</li></ol>
        <p class="vide">Longueurs, coudes et sections se lisent sur le tracé. Raccourcis : G gaine, B bouche, S ou Échap sélection, Suppr efface, Ctrl+Z annule, molette zoome.</p>`;
      return;
    }
    const ALERTES = `<ul class="alertes sel-alertes" id="selAlertes"></ul>`;
    let t = null, n = null;
    if (sel.type === "troncon") {
      t = reseau.troncons.find(x => x.id === sel.id);
      if (!t) { trc.sel = null; return panneau(); }
      el.innerHTML = ALERTES + blocTroncon(t) + `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer le tronçon</button>`;
    } else {
      n = noeud(sel.id);
      if (!n) { trc.sel = null; return panneau(); }
      const nomEt = (P().etages[n.etage] || {}).nom || "";
      const tt = n.type === "groupe" ? typeTerminal(n.id) : null;
      const titre = n.type === "source" ? "Ventilateur" : n.type === "groupe" ? { bouche: "Bouche", prise: "Prise d'air neuf", rejet: "Rejet" }[tt] : "Nœud";
      let h = ALERTES + `<section class="sel-bloc"><h3>${titre} <span class="sel-de">${esc(nomEt)}</span></h3><div class="grid2">` +
        champ("Nom", `<input type="text" data-n="nom" value="${esc(n.nom || "")}">`, null, true);
      if (n.type === "source") h += `</div>` + blocSource(n);
      else {
        if (n.type === "groupe") {
          const r = resultat && resultat.noeuds[n.id], vm = tt === "bouche" && enVmc(n.id), src = vm ? sourceDe(n.id) : null;
          if (tt === "bouche") {
            h += champ(vm ? "Débit maximal (m³/h)" : "Débit (m³/h)", `<div class="ligne"><input type="number" min="0" step="5" data-n="debit" value="${n.debit ?? ""}"><button type="button" class="btn sec petit" data-debit data-ico="vent" title="Débit réglementaire selon le local">Aide</button></div>`, "debit") +
              champ("Nombre", `<input type="number" min="1" step="1" data-n="nombre" value="${n.nombre || 1}">`, "nombre");
            if (vm) h += champ("Débit minimal (m³/h)", `<input type="number" min="0" step="5" data-n="debitMin" value="${n.debitMin ?? ""}" placeholder="débit unique">`, "debitMin") +
              champ("Plage, bas (Pa)", `<input type="number" min="0" step="5" data-n="dpMin" value="${n.dpMin ?? ""}" placeholder="${src.dpMin ?? DON.VMC.plageExemple[0]} (caisson)">`, "plageVmc") +
              champ("Plage, haut (Pa)", `<input type="number" min="0" step="5" data-n="dpMax" value="${n.dpMax ?? ""}" placeholder="${src.dpMax ?? DON.VMC.plageExemple[1]} (caisson)">`, "plageVmc") +
              `<label class="case pleine"><input type="checkbox" data-n="temporisee" ${n.temporisee ? "checked" : ""}> <span data-aide="temporisee">Débit de pointe temporisé (20 à 30 min)</span></label>` +
              `<label class="case pleine"><input type="checkbox" data-n="gaz" ${n.gaz ? "checked" : ""}> <span data-aide="gaz">Raccordée à un appareil à gaz</span></label>`;
          } else h += champ("Débit (m³/h)", `<input type="number" min="0" step="10" data-n="debit" value="${n.debit ?? ""}" placeholder="${r ? fmt(r.q, 0) : ""} (ventilateur)">`, "debitAN");
          const defaut = tt === "bouche" ? DON.COMPOSANTS.bouche : DON.COMPOSANTS.entree_sortie;
          if (!vm) h += champ("Perte de la bouche (Pa)", `<input type="number" min="0" step="1" data-n="perte" value="${n.perte ?? ""}" placeholder="${defaut.pa[P().niveauComposants || "normale"]} (défaut)">`, "perteBouche");
          if (tt === "rejet" && P().usage === "habitation") h += `<label class="case pleine"><input type="checkbox" data-n="rejetVertical" ${n.rejetVertical === false ? "" : "checked"}> <span data-aide="rejet">Rejet vertical, vers le haut</span></label>`;
        } else {
          if (T.boutLibre(reseau, n)) h += champ("Type", `<select data-n="type"><option value="noeud" selected>Bout de gaine</option><option value="groupe">Bouche</option></select>`);
          if (P().usage === "habitation") h += `<label class="case pleine"><input type="checkbox" data-n="logement" ${n.logement ? "checked" : ""}> <span data-aide="logement">Entrée de logement</span></label>`;
        }
        h += champ("Hauteur de l'axe (m)", `<input type="number" step="0.1" data-n="hauteur" value="${n.hauteur || 0}">`, "hauteurNoeud") + `</div>`;
        t = reseau.troncons.find(x => x.vers === n.id);
      }
      h += `</section>`;
      if (t) h += blocTroncon(t);
      if (n.type !== "source" || sources().length > 1) h += `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer</button>`;
      el.innerHTML = h;
      el.querySelectorAll("[data-n]").forEach(inp => inp.addEventListener(inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input", () => {
        const k = inp.dataset.n;
        if (inp.type === "checkbox") { if (k === "rejetVertical") n[k] = inp.checked; else n[k] = inp.checked; }
        else if (k === "type") { if (inp.value === "groupe") { avant(); T.enBouche(n, { debit: Number($("debitBouche").value) || 0 }); recalculer(); panneauGarde(); } return; }
        else if (k === "appareil") { changerAppareil(n, inp.value); return; }
        else if (k === "fuites") { n.fuites = inp.value; recalculer(); panneauGarde(); return; }
        else if (k === "zone") { if (inp.value) n.zone = inp.value; else delete n.zone; }
        else if (["debit", "perte", "rendement", "debitMin", "tauxFuite", "dpMin", "dpMax", "pvmc1", "pvmc2"].includes(k)) { if (inp.value === "") delete n[k]; else n[k] = Math.max(0, Number(inp.value) || 0); }
        else if (k === "nombre") n.nombre = Math.max(1, Math.round(Number(inp.value) || 1));
        else if (k === "hauteur") n.hauteur = Number(inp.value) || 0;
        else n[k] = inp.value;
        recalculer();
      }));
      el.querySelectorAll("[data-comp]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
        const c = n.composants[Number(inp.dataset.comp)], k = inp.dataset.k;
        c[k] = k === "pa" ? Math.max(0, Number(inp.value) || 0) : inp.value;
        recalculer();
      }));
      el.querySelectorAll("[data-comp-suppr]").forEach(b => b.addEventListener("click", () => { n.composants.splice(Number(b.dataset.compSuppr), 1); recalculer(); panneauGarde(); }));
      const bc = el.querySelector("[data-comp-ajout]");
      if (bc) bc.addEventListener("click", () => { (n.composants = n.composants || []).push({ nom: "Composant", cote: "soufflage", pa: 50 }); recalculer(); panneauGarde(); });
      const bt = el.querySelector("[data-cta]");
      if (bt) bt.addEventListener("click", () => ouvrirCta(n));
      const bd = el.querySelector("[data-debit]");
      if (bd) bd.addEventListener("click", () => ouvrirDebit(n));
    }
    if (t) lierTroncon(el, t);
    const b = el.querySelector("[data-action=supprimer]");
    if (b) b.addEventListener("click", () => trc.supprimer());
    CHARTE.poserIcones(el); CHARTE.poserAides(el);
  }
  // Changement d'appareil : réseaux des départs et composants adaptés ; une VMC collective est en habitation
  function changerAppareil(n, app) {
    const avant = n.appareil || "cta", liste = reseauxDe(app), dits = [];
    n.appareil = app;
    if (app === "vmc") n.composants = [];
    else if (avant === "vmc") n.composants = IA.composantsDefaut(app, P().niveauComposants);
    const deja = new Set();
    for (const t of reseau.troncons.filter(u => u.de === n.id)) {
      if (liste.includes(t.reseau) && !deja.has(t.reseau)) { deja.add(t.reseau); continue; }
      const r = liste.find(x => !deja.has(x)) || liste[0];
      if (r !== t.reseau) dits.push(`${t.id} en ${A.RESEAUX[r].nom.toLowerCase()}`);
      t.reseau = r; deja.add(r);
    }
    if (app === "vmc" && P().usage !== "habitation") { P().usage = "habitation"; parametres(); dits.push("bâtiment en habitation (NF DTU 68.3 P1-1-2)"); }
    critere(); recalculer(); panneauGarde();
    if (dits.length) message(`${A.APPAREILS[app].court} : ${dits.join(", ")}.`);
  }
  function panneauGarde() { const el = $("panneau"), y = el.scrollTop; panneau(); el.scrollTop = y; }
  function lierTroncon(el, t) {
    el.querySelectorAll("[data-t]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
      const k = inp.dataset.t, v = inp.value;
      if (k === "longueur") { if (v === "") delete t.lonMan; else t.lonMan = Math.max(0, Number(v) || 0); }
      else if (["coudes90", "coudes45"].includes(k)) {
        const c = t.coudesMan || T.mesurer(reseau, t);
        t.coudesMan = { c90: c.c90, c45: c.c45 };
        t.coudesMan[k === "coudes90" ? "c90" : "c45"] = Math.max(0, Math.round(Number(v) || 0));
        if (v === "") delete t.coudesMan;
      }
      else if (["l", "h", "d", "hauteurMax"].includes(k)) { if (v === "" || !(Number(v) > 0)) delete t[k]; else t[k] = Number(v); }
      else if (k === "forme") { if (v) t.forme = v; else delete t.forme; delete t.d; delete t.l; delete t.h; recalculer(); panneauGarde(); return; }
      else if (k === "ambiance") { if (v) t.ambiance = v; else delete t.ambiance; }
      else if (k === "piquage") { if (v) t.piquage = Number(v); else delete t.piquage; }
      else if (k === "reseau") { t.reseau = v; recalculer(); panneauGarde(); return; }
      else t[k] = v;
      recalculer();
    }));
    el.querySelectorAll("[data-acc]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
      const a = t.accessoires[Number(inp.dataset.acc)], k = inp.dataset.k;
      if (k === "pa") { if (inp.value === "") delete a.pa; else a.pa = Math.max(0, Number(inp.value) || 0); }
      else { a.type = inp.value; a.nom = (ACCESSOIRES.find(x => x[0] === inp.value) || [, "Accessoire"])[1]; if (a.pa == null) { const d = paDefautAccessoire(inp.value); if (d != null) a.pa = d; } recalculer(); panneauGarde(); return; }
      recalculer();
    }));
    el.querySelectorAll("[data-acc-suppr]").forEach(b => b.addEventListener("click", () => { t.accessoires.splice(Number(b.dataset.accSuppr), 1); recalculer(); panneauGarde(); }));
    const ba = el.querySelector("[data-acc-ajout]");
    if (ba) ba.addEventListener("click", () => { (t.accessoires = t.accessoires || []).push({ type: "clapet", nom: "Clapet coupe-feu", pa: null }); recalculer(); panneauGarde(); message("Saisir la perte de charge de l'accessoire (Pa), donnée par son fabricant."); });
  }
  function resultatSelection() {
    if (!trc.sel) return;
    let t = null;
    if (trc.sel.type === "troncon") t = reseau.troncons.find(x => x.id === trc.sel.id);
    else t = reseau.troncons.find(x => x.vers === trc.sel.id);
    const ul = $("selAlertes");
    if (ul && resultat) {
      const ids = new Set([trc.sel.id, t && t.id, t && t.vers].filter(Boolean));
      const al = resultat.alertes.filter(a => ids.has(a.cible));
      ul.innerHTML = al.map(a => `<li class="${a.niveau === "info" ? "info" : a.niveau}">${esc(a.texte)}</li>`).join("");
      ul.hidden = !al.length;
    }
    const div = $("selRes");
    if (!div) return;
    const x = t && resultat.troncons[t.id];
    if (!x || !(x.q > 0)) { div.innerHTML = `<p class="vide">Pas encore de bouche en aval.</p>`; return; }
    const lignes = [
      ["Débit", `<b>${fmt(x.q, 0)} m³/h</b>${x.qFuite > 0.05 ? ` dont ${fmt(x.qFuite, 1)} de fuites` : ""}`],
      ["Section", x.section ? `<b>${esc(A.libelle(x.section))}</b>, ${esc(x.regle)}` : "aucune ne convient"],
      ["Vitesse", `${fmt(x.v, 2)} m/s`],
      ["Diamètre hydraulique", x.dh ? `${fmt(x.dh * 1000, 0)} mm` : "-"],
      ["Perte linéique", `${fmt(x.R, 2)} Pa/m, ${fmt(x.dpLin, 1)} Pa`],
      ...x.singulieres.map(z => [esc(z.nom), `${z.zeta != null ? "ζ " + fmt(z.zeta, 2) + ", " : ""}${fmt(z.dp, 1)} Pa`]),
      ["Perte du tronçon", `<b>${fmt(x.dp, 1)} Pa</b>`]
    ];
    div.innerHTML = `<dl class="det">${lignes.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
  }

  /* ---------------- aide au débit réglementaire (fenêtre) */
  let debitNoeud = null;
  function ouvrirDebit(n) {
    debitNoeud = n;
    $("debitCible").textContent = n.nom || n.id;
    $("debitCorps").innerHTML = IA.formulaireDebit ? IA.formulaireDebit(P().usage) : "";
    const corps = $("debitCorps");
    const maj = () => {
      const o = lireFormDebit(corps), utiles = DON.DEBITS && DON.DEBITS.champs ? DON.DEBITS.champs(o) : null;
      if (utiles) corps.querySelectorAll("[data-f]").forEach(x => { const fld = x.closest(".fld"); if (fld) fld.hidden = !utiles.includes(x.dataset.f); });
      const r = IA.debitReglementaire(o);
      corps.querySelector("#debitRes").innerHTML = r.ok ? `<b>${fmt(r.q, 0)} m³/h</b> : ${esc(r.texte)}` : `<span class="vide">${esc(r.texte)}</span>`;
      corps.querySelector("#debitOk").disabled = !r.ok;
      corps.querySelector("#debitOk").dataset.q = r.ok ? r.q : "";
    };
    corps.addEventListener("input", maj); corps.addEventListener("change", maj);
    corps.querySelector("#debitOk").addEventListener("click", e => {
      const q = Number(e.currentTarget.dataset.q);
      if (q > 0 && debitNoeud) { debitNoeud.debit = q; $("dlgDebit").close(); recalculer(); panneauGarde(); message(`Débit de ${fmt(q, 0)} m³/h reporté.`); }
    });
    maj();
    CHARTE.poserIcones(corps);
    $("dlgDebit").showModal();
  }
  function lireFormDebit(corps) {
    const o = {};
    corps.querySelectorAll("[data-f]").forEach(x => { o[x.dataset.f] = x.type === "number" ? Number(x.value) : x.value; });
    return o;
  }
  $("btnDebitFermer").addEventListener("click", () => $("dlgDebit").close());

  /* ---------------- résultats */
  const chiffre = (val, lib) => `<div class="chiffre"><div class="val">${val}</div><div class="lib">${lib}</div></div>`;
  const plageOk = w => !!w && w[0] <= w[1] + 1e-9;
  const plageTxt = (w, u = " Pa") => plageOk(w) ? `${fmt(w[0], 0)} à ${fmt(w[1], 0)}${u}` : "aucune";
  const bouchesVmc = () => new Set(Object.values(resultat.systemes).flatMap(s => s.vmc ? s.vmc.bouches.map(x => x.id) : []));
  // Lignes du bloc VMC, communes à la page et à la note
  function lignesVmc(v) {
    const d1 = new Set(v.familles.map(f => f.d1)), f1 = new Set(v.familles.map(f => f.f1)), nomCol = Object.fromEntries(v.colonnes.map(c => [c.cle, c.nom]));
    const colonnes = v.colonnes.map(c => [c.nom, String(c.nb), String(c.N), fmt(c.k, 1) + (c.gaz ? " (gaz)" : ""), fmt(c.qMax, 0), fmt(c.qFoisonne, 0)]);
    const bouches = v.bouches.map(x => [x.nom + (d1.has(x) ? " (la plus défavorisée)" : f1.has(x) ? " (la plus favorisée)" : ""), x.colonne ? nomCol[x.colonne] || x.colonne : "-",
      fmt(x.QM, 0), fmt(x.Qm, 0), fmt(x.Qdf, 0), fmt(x.fuite, 1), fmt(x.DP1, 0), fmt(x.DP2, 0), `${fmt(x.dpMin, 0)} à ${fmt(x.dpMax, 0)}`,
      ...(v.pvmc1 != null ? [plageTxt(x.dpBouche1, "") + (x.ok1 ? "" : " hors plage")] : []), ...(v.pvmc2 != null ? [plageTxt(x.dpBouche2, "") + (x.ok2 ? "" : " hors plage")] : [])]);
    const tetesB = ["Bouche", "Colonne", "Q max (m³/h)", "Q min (m³/h)", "Q foisonné (m³/h)", "Fuite (m³/h)", "Réseau, débit max (Pa)", "Réseau, débit min (Pa)", "Plage (Pa)",
      ...(v.pvmc1 != null ? [`Bouche à ${fmt(v.pvmc1, 0)} Pa (Pa)`] : []), ...(v.pvmc2 != null ? [`Bouche à ${fmt(v.pvmc2, 0)} Pa, débit min (Pa)`] : [])];
    const f0 = v.familles.reduce((m, f) => (f.w1[0] > m.w1[0] ? f : m), v.familles[0]);
    const commun = plageOk(v.wc) ? `Une dépression constante de ${plageTxt(v.wc)} convient aux deux débits.` : plageOk(v.w1) && plageOk(v.w2) ? "Pas de dépression constante commune aux deux débits : caisson à courbe adaptée, en vérifiant les déséquilibres entre colonnes (§ B.3.6)." : "";
    const tirage = v.zone ? `Tirage thermique en zone ${v.zone} : ${fmt(f0.T, 1)} Pa sur ${fmt(f0.h, 1)} m de dénivellation entre le rejet et la bouche la plus défavorisée (§ 5.1.9.2).` : "Tirage thermique non compté (zone climatique non choisie).";
    const texte = `Débit maximal ${fmt(v.Q1, 0)} m³/h (débits foisonnés et fuites de ${fmt(v.taux * 100, 0)} %), débit minimal ${fmt(v.Q2, 0)} m³/h. Dépression admise à l'entrée du réseau : ${plageTxt(v.w1)} au débit maximal, ${plageTxt(v.w2)} au débit minimal (NF DTU 68.3 P1-1-2, inégalités du § B.3.4). ${commun} ${tirage}`;
    return { colonnes, bouches, tetesB, texte, f0 };
  }
  function blocVmc(s) {
    const v = s.vmc, L = lignesVmc(v);
    const cl = v.colonnes.map((c, i) => `<tr data-t="${esc(c.cle)}">${L.colonnes[i].map((x, j) => `<td${j ? ' class="d"' : ""}>${esc(x)}</td>`).join("")}</tr>`).join("");
    const bl = v.bouches.map((x, i) => `<tr data-n="${esc(x.id)}" class="${x.ok1 === false || x.ok2 === false ? "haute" : ""}">${L.bouches[i].map((y, j) => `<td${j > 1 ? ' class="d"' : ""}>${esc(y)}</td>`).join("")}</tr>`).join("");
    return `<h3 class="sous-titre">${esc(s.nom)}</h3><div class="chiffres">${chiffre(fmt(v.Q1, 0) + " m³/h", "débit maximal")}${chiffre(fmt(v.Q2, 0) + " m³/h", "débit minimal")}${chiffre(plageTxt(v.w1), "dépression admise, débit maximal")}${chiffre(plageTxt(v.w2), "dépression admise, débit minimal")}</div>
      <p class="hint">${esc(L.texte)}</p>
      <div class="tableau"><table class="res"><thead><tr><th>Colonne</th><th class="d">Bouches</th><th class="d">Temporisées</th><th class="d">k</th><th class="d">Q max (m³/h)</th><th class="d">Q foisonné (m³/h)</th></tr></thead><tbody>${cl || `<tr><td colspan="6" class="vide">Aucune colonne : bouches non foisonnées.</td></tr>`}</tbody></table></div>
      <div class="tableau"><table class="res"><thead><tr>${L.tetesB.map((x, j) => `<th${j > 1 ? ' class="d"' : ""}>${esc(x)}</th>`).join("")}</tr></thead><tbody>${bl}</tbody></table></div>
      <p class="hint">Coefficient k de foisonnement selon le nombre de bouches temporisées de la colonne (NF DTU 68.3 P1-1-1 § 5.1.8) ; Qdf = k QM + (1 - k) Qm. Pertes du réseau comptées de la bouche au rejet, sans la bouche ni le caisson (§ B.3.3). Au débit maximal, la dépression doit dépasser la perte de la bouche la plus défavorisée, plus 20 Pa d'entrées d'air et le bas de sa plage, et rester sous la perte de la plus favorisée plus le haut de sa plage ; au débit minimal, même règle sans les entrées d'air.</p>`;
  }
  function resultats() {
    const r = resultat;
    const sys = Object.values(r.systemes);
    const ch = [];
    for (const s of sys) for (const [cote, x] of Object.entries(s.cotes)) ch.push(chiffre(`${fmt(x.q, 0)} m³/h<br>${fmt(x.pTotale, 0)} Pa`, `${esc(s.nom)}, ${cote}`));
    $("chiffres").innerHTML = ch.join("") || `<p class="vide">Pas encore de réseau raccordé à un ventilateur.</p>`;
    const al = [...r.erreurs.map(t => ({ niveau: "haute", texte: t })), ...r.alertes];
    $("alertes").innerHTML = al.length ? al.map(a => `<li class="${a.niveau === "info" ? "info" : a.niveau}">${esc(a.texte)}</li>`).join("") : `<li class="ok">Aucune alerte : sections, vitesses et hauteurs respectent le critère du projet.</li>`;

    // ventilateurs
    const lv = [];
    for (const s of sys) for (const [cote, x] of Object.entries(s.cotes))
      lv.push(`<tr data-n="${s.id}"><td>${esc(s.nom)}</td><td>${cote}</td><td class="d">${fmt(x.q, 0)}</td><td class="d">${x.details.map(d => `${A.RESEAUX[d.reseau].court} ${fmt(d.p, 0)}`).join(" + ")}</td><td class="d">${fmt(x.pComposants, 0)}</td><td class="d"><b>${fmt(x.pTotale, 0)}</b></td><td class="d">${x.puissance != null ? fmt(x.puissance / 1000, 2) : "-"}</td><td class="d">${x.sfp != null ? fmt(x.sfp, 0) : "-"}</td><td>${esc(x.classeSfp || "-")}</td></tr>`);
    $("tabVentil").innerHTML = `<thead><tr><th>Ventilateur</th><th>Côté</th><th class="d">Débit (m³/h)</th><th class="d">Réseaux (Pa)</th><th class="d">Composants (Pa)</th><th class="d">Pression (Pa)</th><th class="d">Puissance (kW)</th><th class="d">SFP (W/(m³/s))</th><th>Classe</th></tr></thead><tbody>${lv.join("") || `<tr><td colspan="9" class="vide">Aucun ventilateur raccordé.</td></tr>`}</tbody>`;
    const vmcs = sys.filter(s => s.vmc);
    $("aideVentil").textContent = `Pression totale = circuits les plus défavorisés des réseaux du côté (air neuf et soufflage, ou reprise et rejet) + composants internes. Puissance absorbée = débit x pression / rendement ; classe de puissance spécifique selon la NF EN 16798-3 (avril 2025), tableau 16.` +
      (vmcs.length ? " Caisson de VMC : débit maximal, sous la plus petite dépression admise à ce débit (perte du réseau de la bouche la plus défavorisée jusqu'au rejet, 20 Pa d'entrées d'air et bas de la plage de la bouche, NF DTU 68.3 P1-1-2 § B.3.4)." : "");
    $("panVmc").hidden = !vmcs.length;
    $("blocVmc").innerHTML = vmcs.map(blocVmc).join("");

    // circuits
    const crit = Object.values(r.critiques);
    $("bilan").innerHTML = crit.length ? crit.map(c => {
      const s = r.systemes[c.systeme];
      const lignes = c.troncons.map(id => { const x = r.troncons[id]; return x ? `<tr data-t="${id}"><td>${id}</td><td>${esc(x.section ? A.libelle(x.section) : "-")}</td><td class="d">${fmt(x.q, 0)}</td><td class="d">${fmt(x.v, 2)}</td><td class="d">${fmt(x.dpLin, 1)}</td><td class="d">${fmt(x.dpSing, 1)}</td><td class="d">${fmt(x.dp, 1)}</td></tr>` : ""; }).join("");
      const nb = r.noeuds[c.noeud];
      return `<h3 class="sous-titre"><span class="pastille-leg" style="background:${COULEURS[c.reseau]}"></span>${esc(s ? s.nom : c.systeme)}, ${A.RESEAUX[c.reseau].nom.toLowerCase()} : ${fmt(c.p, 0)} Pa jusqu'à ${esc(nomNoeud(c.noeud))}</h3><div class="tableau"><table class="res"><thead><tr><th>Tronçon</th><th>Section</th><th class="d">Q (m³/h)</th><th class="d">v (m/s)</th><th class="d">Linéaire (Pa)</th><th class="d">Singulières (Pa)</th><th class="d">Total (Pa)</th></tr></thead><tbody>${lignes}<tr data-n="${c.noeud}"><td colspan="6">${esc(nomNoeud(c.noeud))} (perte propre)</td><td class="d">${fmt(nb.perte, 0)}</td></tr></tbody></table></div>`;
    }).join("") : `<p class="vide">Pas encore de circuit.</p>`;

    // tronçons
    const lt = reseau.troncons.map(t => {
      const x = r.troncons[t.id]; if (!x) return "";
      const sz = x.singulieres.reduce((u, z) => u + (z.zeta || 0), 0);
      return `<tr data-t="${t.id}" class="${alerteDe(t.id) || ""}"><td>${t.id}</td><td><span class="pastille-leg" style="background:${COULEURS[x.reseau]}"></span>${A.RESEAUX[x.reseau].court}</td><td>${esc(nomNoeud(t.de))} &rarr; ${esc(nomNoeud(t.vers))}</td><td class="d">${fmt(x.q, 0)}</td><td>${esc(x.section ? A.libelle(x.section) : "-")}</td><td class="d">${fmt(x.v, 2)}</td><td class="d">${fmt(x.R, 2)}</td><td class="d">${fmt(x.L, 1)}</td><td class="d">${fmt(x.dpLin, 1)}</td><td class="d">${fmt(sz, 2)}</td><td class="d">${fmt(x.dpSing, 1)}</td><td class="d"><b>${fmt(x.dp, 1)}</b></td></tr>`;
    }).join("");
    $("tabTroncons").innerHTML = `<thead><tr><th>Tronçon</th><th>Réseau</th><th>De, vers</th><th class="d">Q (m³/h)</th><th>Section</th><th class="d">v (m/s)</th><th class="d">R (Pa/m)</th><th class="d">L (m)</th><th class="d">ΔP lin. (Pa)</th><th class="d">Σ ζ</th><th class="d">ΔP sing. (Pa)</th><th class="d">ΔP (Pa)</th></tr></thead><tbody>${lt || `<tr><td colspan="12" class="vide">Pas encore de tronçon.</td></tr>`}</tbody>`;

    // bouches
    const auto = bouchesVmc();
    const lb = reseau.noeuds.filter(n => n.type === "groupe" && r.noeuds[n.id]).map(n => {
      const x = r.noeuds[n.id], a = auto.has(n.id);
      return `<tr data-n="${n.id}" class="${alerteDe(n.id) || ""}"><td>${esc(n.nom || n.id)}</td><td><span class="pastille-leg" style="background:${COULEURS[x.reseau]}"></span>${A.RESEAUX[x.reseau].court}</td><td class="d">${fmt(x.q, 0)}</td><td class="d">${a ? "-" : fmt(x.perte, 0)}</td><td class="d">${fmt(x.p, 0)}</td><td class="d">${a ? "bouche autoréglable" : x.exces > 0.5 ? fmt(x.exces, 0) : "circuit défavorisé"}</td></tr>`;
    }).join("");
    $("tabBouches").innerHTML = `<thead><tr><th>Bouche</th><th>Réseau</th><th class="d">Q (m³/h)</th><th class="d">Perte propre (Pa)</th><th class="d">Circuit (Pa)</th><th class="d">À équilibrer (Pa)</th></tr></thead><tbody>${lb || `<tr><td colspan="6" class="vide">Pas encore de bouche.</td></tr>`}</tbody>`;

    // métré
    $("tabMetre").innerHTML = `<thead><tr><th>Section</th><th>Réseaux</th><th class="d">Longueur (m)</th><th class="d">Surface (m²)</th></tr></thead><tbody>${r.metre.map(m => `<tr><td>${esc(m.section)}</td><td>${esc(m.reseaux.join(", "))}</td><td class="d">${fmt(m.L, 1)}</td><td class="d">${fmt(m.surface, 1)}</td></tr>`).join("") || `<tr><td colspan="4" class="vide">Pas encore de gaine.</td></tr>`}</tbody>`;
    const hyp = [...r.hypotheses, "Métré : longueurs mesurées sur le tracé (ou saisies), raccords non comptés ; surface = périmètre x longueur.",
      r.fuites ? `Fuites : classe ${r.fuites.classe}, ${fmt(r.fuites.total, 1)} m³/h en tout, comptées dans les débits.` : "Fuites des réseaux non comptées (aucune classe d'étanchéité choisie)."];
    $("hypotheses").innerHTML = hyp.map(h => `<li>${esc(h)}</li>`).join("");
    resumer(al);
  }
  function resumer(al) {
    const nH = al.filter(a => a.niveau === "haute").length, nM = al.filter(a => a.niveau === "moyenne").length;
    const p = [];
    const cotes = [];
    for (const s of Object.values(resultat.systemes)) for (const [cote, x] of Object.entries(s.cotes)) cotes.push({ s, cote, x });
    if (cotes.length) {
      const q = cotes.filter(c => c.cote === "soufflage").reduce((u, c) => u + c.x.q, 0) || cotes.reduce((u, c) => Math.max(u, c.x.q), 0);
      p.push({ etat: "ok", ico: "vent", texte: `${fmt(q, 0)} m³/h`, titre: cotes.map(c => `${c.s.nom}, ${c.cote} : ${fmt(c.x.q, 0)} m³/h`).join(" ; ") });
      const pm = cotes.reduce((u, c) => Math.max(u, c.x.pTotale), 0);
      p.push({ etat: "ok", ico: "ventilateur", texte: `${fmt(pm, 0)} Pa`, titre: "Pression totale la plus forte d'un ventilateur : " + cotes.map(c => `${c.s.nom} ${c.cote} ${fmt(c.x.pTotale, 0)} Pa`).join(", ") });
    } else p.push({ etat: "attente", ico: "vent", texte: "Débit", titre: "Pas encore de bouche reliée au ventilateur", onglet: "reseau" });
    if (reseau.troncons.length) p.push(nH ? { etat: "ko", ico: "echec", texte: `${nH} alerte${nH > 1 ? "s" : ""}` } : nM ? { etat: "ambre", ico: "attention", texte: `${nM} point${nM > 1 ? "s" : ""} d'attention` } : { etat: "ok", ico: "succes", texte: "Aucune alerte" });
    CHARTE.resume(p);
  }

  /* ---------------- paramètres et niveaux */
  function parametres() {
    const p = P();
    $("pUsage").value = p.usage; $("pCritere").value = p.critere; $("pAmbiance").value = p.ambiance; $("pPerte").value = p.perteCible;
    $("pForme").value = p.forme; $("pSeuil").value = p.seuil; $("pPlat").value = p.plat; $("pDmin").value = p.dmin; $("pRapport").value = p.rapportMax; $("pPiqueMax").value = p.piquageRondMax; $("fMixte").hidden = p.forme !== "mixte"; $("pHauteur").value = p.hauteurMax > 0 ? p.hauteurMax : "";
    $("pMateriau").value = p.materiau;
    $("pRayon").innerHTML = SING.RAYONS.map(r => opt(r.id, r.nom, p.rayon || "standard")).join("");
    $("pPiquage").value = Number(p.piquage) === 45 ? "45" : "90";
    $("pFlex").value = p.flexBouche > 0 ? p.flexBouche : "";
    $("pEtancheite").innerHTML = opt("", "Fuites non comptées", p.etancheite || "") + Object.keys(DON.ETANCHEITE.classes).map(k => opt(k, "Classe " + k, p.etancheite || "")).join("");
    $("pNiveau").value = p.niveauComposants; $("pRendement").value = p.rendement;
    critere();
    niveaux();
  }
  function critere() {
    const p = P(), hab = p.usage === "habitation";
    $("fAmbiance").hidden = p.critere !== "abaque";
    $("fPerte").hidden = p.critere !== "perte";
    const v = hab ? DON.VITESSES_DTU : p.vitesses;
    $("fVitesses").innerHTML = p.critere === "vitesse" || hab ? `<div class="grid3">${[["principal", "Réseau principal"], ["colonne", "Colonne"], ["terminal", "Partie terminale"]].map(([k, l]) =>
      `<div class="fld"><label for="pV_${k}">${l}</label><div class="ligne"><input id="pV_${k}" data-v="${k}" type="number" step="0.5" min="0.5" value="${v[k]}" ${hab ? "disabled" : ""}><span class="unite">m/s</span></div></div>`).join("")}</div>` : "";
    $("fVitesses").querySelectorAll("[data-v]").forEach(inp => inp.addEventListener("input", () => { p.vitesses[inp.dataset.v] = Number(inp.value) || 0; recalculer(); }));
    $("aideCritere").textContent = (hab ? "Logement : vitesses du NF DTU 68.3 P1-1-1 § 5.2 (4 m/s dans le logement, 5 m/s en colonne collective, 6 m/s en collectif horizontal), contrôlées dans tous les cas sauf étude acoustique. " : "Hors logement, aucun texte ne fixe de vitesse : le critère est un choix de l'ingénieur, rappelé dans la note. ") +
      (p.critere === "abaque" ? "Débit admis par section selon l'ambiance, tableaux de l'ancien standard de l'équipe (règle interne)." : p.critere === "perte" ? "Plus petite section dont la perte linéique reste sous la valeur visée." : hab ? "" : "Plus petite section dont la vitesse reste sous la limite du type de tronçon.") +
      (sources().some(n => n.appareil === "vmc") ? " VMC collective : sections du tableau 1 du NF DTU 68.3 P1-1-2 (1 Pa/m), quel que soit ce critère." : "");
  }
  const lies = { pSeuil: "seuil", pPlat: "plat", pDmin: "dmin", pRapport: "rapportMax", pPiqueMax: "piquageRondMax", pUsage: "usage", pCritere: "critere", pAmbiance: "ambiance", pPerte: "perteCible", pForme: "forme", pHauteur: "hauteurMax", pMateriau: "materiau", pRayon: "rayon", pPiquage: "piquage", pFlex: "flexBouche", pEtancheite: "etancheite", pNiveau: "niveauComposants", pRendement: "rendement" };
  for (const [id, k] of Object.entries(lies)) $(id).addEventListener($(id).tagName === "SELECT" ? "change" : "input", e => {
    const v = e.target.value;
    P()[k] = e.target.type === "number" || k === "piquage" ? (v === "" ? 0 : Number(v) || 0) : (k === "etancheite" && !v ? null : v);
    if (k === "usage" || k === "critere") critere();
    if (k === "forme") $("fMixte").hidden = v !== "mixte";
    recalculer(); panneau();
  });
  function niveaux() {
    const et = P().etages;
    $("listeEtages").innerHTML = et.map((e, i) => `<tr><td><input type="text" data-e="${i}" data-k="nom" value="${esc(e.nom)}" aria-label="Nom du niveau"></td>
      <td><input type="number" step="0.1" data-e="${i}" data-k="altitude" value="${e.altitude}" aria-label="Altitude"></td>
      <td><input type="number" step="0.1" min="0" data-e="${i}" data-k="hg" value="${e.hg ?? T.HG}" aria-label="Hauteur des gaines"></td></tr>`).reverse().join("");
    $("listeEtages").querySelectorAll("input").forEach(inp => inp.addEventListener("input", () => {
      const i = Number(inp.dataset.e), e = et[i], k = inp.dataset.k;
      if (k === "hg") {   // les noeuds posés à l'ancienne hauteur suivent
        const avantH = e.hg ?? T.HG, h = Number(inp.value) || 0;
        for (const n of reseau.noeuds) if ((n.etage || 0) === i && n.type !== "source" && Math.abs((n.hauteur || 0) - avantH) < 1e-6) n.hauteur = h;
        e.hg = h;
      } else e[k] = k === "altitude" ? Number(inp.value) || 0 : inp.value;
      recalculer(); ongletsNiveaux();
    }));
    ongletsNiveaux();
  }
  function ajouterNiveau() {
    const et = P().etages, der = et[et.length - 1];
    avant();
    et.push({ nom: "R+" + et.length, altitude: Math.round(((der ? der.altitude : 0) + 3) * 10) / 10, hg: der ? der.hg ?? T.HG : T.HG });
    niveaux(); recalculer();
  }
  $("bAjoutEtage").addEventListener("click", ajouterNiveau);
  $("bRetireEtage").addEventListener("click", () => {
    const et = P().etages;
    if (et.length <= 1) return;
    const i = et.length - 1;
    if (reseau.noeuds.some(n => n.etage === i)) { message("Ce niveau porte encore des éléments : les déplacer d'abord."); return; }
    avant(); et.pop(); if (trc.niveau >= et.length) trc.niveau = et.length - 1; niveaux(); recalculer();
  });

  /* ---------------- onglets des niveaux et fonds de plan */
  function ongletsNiveaux() {
    const et = P().etages;
    if (trc.niveau >= et.length) trc.niveau = et.length - 1;
    const occupes = new Set(reseau.noeuds.map(n => n.etage || 0));
    $("ongletsNiveaux").innerHTML = et.map((e, i) => `<button type="button" role="tab" aria-selected="${i === trc.niveau}" data-niveau="${i}" title="${e.fond ? "Fond : " + esc(e.fond.nom) + (e.fond.cale ? ", calé" : ", échelle à caler") : "Pas de fond de plan"}">${esc(e.nom)}${occupes.has(i) ? " •" : ""}${e.fond && !e.fond.cale ? " !" : ""}</button>`).join("");
    const fond = et[trc.niveau].fond;
    for (const id of ["bCaler", "bRepere", "bRetirerFond", "opacite"]) $(id).disabled = !fond;
    if (fond) $("opacite").value = fond.opacite ?? 0.55;
    $("bMonter").disabled = trc.niveau >= et.length - 1; $("bDescendre").disabled = trc.niveau <= 0;
  }
  $("ongletsNiveaux").addEventListener("click", e => {
    const b = e.target.closest("[data-niveau]");
    if (!b) return;
    if (trc.trait) trc.terminer();
    trc.allerNiveau(Number(b.dataset.niveau));
  });
  $("bNiveauPlus").addEventListener("click", ajouterNiveau);
  $("bFond").addEventListener("click", () => $("fichierFond").click());
  async function poserFond(image, nom) {
    const i = trc.niveau, et = P().etages[i];
    const id = F.nouvelId();
    const ok = await F.ecrire(id, image.data);
    const modele = P().etages.map(e => e.fond).find(x => x && x.cale && x.w === image.w);
    const mpp = modele ? modele.mpp : 50 / image.w;
    let ox = 0, oy = 0;
    if (et.fond) { ox = et.fond.ox; oy = et.fond.oy; }
    avant();
    et.fond = { id, nom, w: image.w, h: image.h, mpp, ox, oy, opacite: 0.55, cale: !!modele };
    memoriser(); ongletsNiveaux(); trc.cadrer();
    if (!ok) message("Fond affiché, mais le navigateur refuse de le garder : enregistrez le projet dans un fichier.");
    else if (modele) message("Fond posé à l'échelle des autres niveaux. Vérifiez une cote, puis le point commun.");
    else { message("Fond posé. Calez l'échelle : deux clics sur une cote connue."); trc.choisirOutil("caler"); }
  }
  async function importerFond(fichier) {
    try {
      if (/\.pdf$/i.test(fichier.name) || fichier.type === "application/pdf") {
        message("Lecture du PDF...");
        const pdf = await F.ouvrirPdf(fichier);
        if (pdf.pages === 1) return await poserFond(await pdf.rendre(1), fichier.name);
        $("listePages").innerHTML = "";
        $("dlgPages").showModal();
        for (let k = 1; k <= Math.min(pdf.pages, 40); k++) {
          if (!$("dlgPages").open) return;
          const v = await pdf.rendre(k, 320);
          const bt = document.createElement("button");
          bt.type = "button"; bt.innerHTML = `<img src="${v.data}" alt=""><span>Page ${k}</span>`;
          bt.addEventListener("click", async () => { $("dlgPages").close(); poserFond(await pdf.rendre(k), `${fichier.name}, page ${k}`); });
          $("listePages").appendChild(bt);
        }
      } else await poserFond(await F.depuisImage(fichier), fichier.name);
    } catch (err) { console.error(err); message(err.message && /start\.bat|illisible/i.test(err.message) ? err.message : "Ce fond de plan n'a pas pu être lu."); }
  }
  $("fichierFond").addEventListener("change", e => {
    const f = e.target.files[0]; e.target.value = "";
    if (f) importerFond(f);
  });
  $("plan").addEventListener("dragover", e => e.preventDefault());
  $("plan").addEventListener("drop", e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) importerFond(f); });
  $("btnPagesFermer").addEventListener("click", () => $("dlgPages").close());
  $("btnCalageFermer").addEventListener("click", () => { $("dlgCalage").close(); trc.choisirOutil("selection"); });
  $("bCaler").addEventListener("click", () => trc.choisirOutil("caler"));
  $("bRepere").addEventListener("click", () => trc.choisirOutil("repere"));
  $("bRetirerFond").addEventListener("click", () => { const e = P().etages[trc.niveau]; if (!e.fond) return; avant(); delete e.fond; memoriser(); ongletsNiveaux(); trc.dessiner(); });
  $("opacite").addEventListener("input", e => { const f = P().etages[trc.niveau].fond; if (f) { f.opacite = Number(e.target.value); trc.dessiner(); memoriser(); } });
  $("dessous").addEventListener("change", e => { trc.dessous = e.target.checked; trc.dessiner(); });

  /* ---------------- outils du tracé */
  document.querySelectorAll("#outilsTrace [data-outil]").forEach(b => b.addEventListener("click", () => { trc.choisirOutil(b.dataset.outil); $("plan").focus(); }));
  $("bMonter").addEventListener("click", () => { trc.monter(1); ongletsNiveaux(); $("plan").focus(); });
  $("bDescendre").addEventListener("click", () => { trc.monter(-1); ongletsNiveaux(); $("plan").focus(); });
  $("bAnnuler").addEventListener("click", () => revenir(annules, refaits));
  $("bRefaire").addEventListener("click", () => revenir(refaits, annules));
  $("bCadrer").addEventListener("click", () => trc.cadrer());
  document.addEventListener("keydown", e => {
    if ($("onglet-reseau").hidden || document.querySelector("dialog[open]") || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); revenir(e.shiftKey ? refaits : annules, e.shiftKey ? annules : refaits); return; }
    if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); revenir(refaits, annules); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") { if (trc.trait) trc.abandonner(); else if (trc.outil !== "selection") trc.choisirOutil("selection"); else trc.selectionner(null); }
    else if (e.key === "Enter") { if (trc.trait) { e.preventDefault(); trc.terminer(); } }
    else if (e.key === "Backspace" && trc.trait) { e.preventDefault(); trc.retirerPoint(); }
    else if (e.key === "Delete" || e.key === "Backspace") { if (trc.sel) { e.preventDefault(); trc.supprimer(); } }
    else if (e.key === "PageUp") { e.preventDefault(); trc.monter(1); ongletsNiveaux(); }
    else if (e.key === "PageDown") { e.preventDefault(); trc.monter(-1); ongletsNiveaux(); }
    else if (k === "g") trc.choisirOutil("gaine");
    else if (k === "b") trc.choisirOutil("bouche");
    else if (k === "s") trc.choisirOutil("selection");
    else if (e.key === " ") { trc.espace = true; e.preventDefault(); }
  });
  document.addEventListener("keyup", e => { if (e.key === " ") trc.espace = false; });

  /* ---------------- fichiers */
  // parIA : chargement par une session IA : Ctrl+Z y revient, et la vue reste en place quand c'est
  // le même réseau, modifié (plus de la moitié de ses nœuds retrouvés)
  function remplacer(r, parIA) {
    const retrouves = reseau.noeuds.filter(n => (r.noeuds || []).some(m => m.id === n.id && m.type === n.type)).length;
    const meme = !!parIA && retrouves > reseau.noeuds.length / 2, niveau = trc.niveau;
    if (parIA) avant(); else { annules.length = 0; refaits.length = 0; }
    reseau = adopter(r);
    trc.sel = null; trc.trait = null; trc.niveau = 0;
    boutonsAnnuler();
    const s = reseau.noeuds.find(n => n.type === "source");
    if (s) { trc.sel = { type: "noeud", id: s.id }; trc.niveau = s.etage || 0; }
    if (meme) trc.niveau = Math.min(niveau, reseau.parametres.etages.length - 1);
    initAffaire();
    parametres(); recalculer(); panneau(); ongletsNiveaux();
    if (!meme) { if (!$("onglet-reseau").hidden) trc.cadrer(); else cadre = false; }
    F.charger(P().etages.map(e => e.fond && e.fond.id)).then(() => trc.dessiner());
  }
  $("bNouveau").addEventListener("click", () => { if (confirm("Effacer le réseau en cours ?")) remplacer(vierge()); });
  function chargerExemple(type) {
    if (reseau.troncons.length && !confirm("Remplacer le réseau en cours par l'exemple ?")) return;
    remplacer(IA.completer(IA.exemple(type)).reseau);
  }
  $("bExemple").addEventListener("click", () => chargerExemple("cta"));
  $("bExempleVmc").addEventListener("click", () => chargerExemple("vmc"));
  $("bEnregistrer").addEventListener("click", () => {
    const fonds = {};
    for (const e of P().etages) if (e.fond && F.lire(e.fond.id)) fonds[e.fond.id] = F.lire(e.fond.id);
    const blob = new Blob([JSON.stringify({ format: "calculette-gaines-ventilation 2", ...reseau, fonds }, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (reseau.projet || "reseau").replace(/[\\/:*?"<>|]+/g, "_") + " - gaines de ventilation.json";
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("bOuvrir").addEventListener("click", () => $("fichier").click());
  $("fichier").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      const r = JSON.parse(await f.text());
      if (!Array.isArray(r.noeuds) || !Array.isArray(r.troncons)) throw new Error();
      for (const [id, data] of Object.entries(r.fonds || {})) await F.ecrire(id, data);
      delete r.format; delete r.fonds; remplacer(r);
    } catch (err) { console.error(err); message("Ce fichier n'est pas un réseau de la calculette."); }
  });

  /* ---------------- vue 3D et planches */
  function options3D() {
    const reseaux = $("v3Reseaux").value, niv = $("v3Niveau").value;
    return { reseaux: reseaux === "tous" ? null : (V.GROUPES.find(g => g.cle === reseaux) || {}).reseaux, etage: niv === "" ? null : Number(niv),
      azimut: $("v3Angle").value === "auto" ? "auto" : Number($("v3Angle").value), ecart: Number($("v3Ecart").value), grossir: Number($("v3Grossir").value),
      numeros: $("v3Numeros").checked, sections: $("v3Sections").checked, niveaux: $("v3Sols").checked };
  }
  let vueCourante = null;
  function vue3D() {
    const sel = $("v3Niveau"), cur = sel.value;
    sel.innerHTML = `<option value="">Tous les niveaux</option>` + P().etages.map((e, i) => `<option value="${i}">${esc(e.nom)}</option>`).join("");
    sel.value = [...sel.options].some(o => o.value === cur) ? cur : "";
    if (!$("onglet-vue3d").hidden) {
      const svg = $("vue3d"), L = Math.max(320, svg.clientWidth || 900), H = Math.max(320, svg.clientHeight || 560);
      // au-delà de 200 tronçons à l'écran, les numéros couvrent le dessin : on choisit un niveau, ou les planches
      const o = options3D(), nb = reseau.troncons.filter(t => { const x = resultat && resultat.troncons[t.id]; if (!x || (o.reseaux && !o.reseaux.includes(x.reseau))) return false; return o.etage == null || [t.de, t.vers].some(i => ((noeud(i) || {}).etage || 0) === o.etage); }).length;
      const trop = o.numeros && nb > 200;
      const r = V.rendu(reseau, resultat, { ...o, numeros: o.numeros && !trop, sections: o.sections && !trop, largeur: L, hauteur: H, police: 11, interactif: true, res: Math.min(3, 1.5 * (window.devicePixelRatio || 1)) });
      vueCourante = { choisir: r.choisir, L, H };
      svg.setAttribute("viewBox", `0 0 ${L} ${H}`);
      svg.innerHTML = r.svg || `<text x="${L / 2}" y="${H / 2}" text-anchor="middle" font-size="14" fill="#777">Tracez un réseau pour le voir en volume.</text>`;
      $("v3Info").textContent = trop ? `${nb} tronçons à l'écran : les numéros sont masqués. Choisir un niveau pour les lire, ou imprimer les planches.` : r.manques ? `${r.manques} numéros sans place à cette échelle : ils sont répartis sur les planches.` : "";
    }
    apercu3D();
  }
  function apercu3D() {
    const svg = $("apercu3d");
    const voulu = $("voirApercu").checked && reseau.troncons.length > 0;
    svg.style.display = voulu ? "" : "none";
    if (!voulu || $("onglet-reseau").hidden) return;
    const L = svg.clientWidth || 320, H = svg.clientHeight || 220;
    const r = V.rendu(reseau, resultat, { largeur: L, hauteur: H, police: 9, numeros: false, azimut: "auto", ecart: 1.6, grossir: 1.5, res: 2 });
    svg.setAttribute("viewBox", `0 0 ${L} ${H}`);
    svg.innerHTML = r.svg;
  }
  for (const id of ["v3Reseaux", "v3Niveau", "v3Angle", "v3Ecart", "v3Grossir", "v3Numeros", "v3Sections", "v3Sols"]) $(id).addEventListener("change", vue3D);
  $("voirApercu").addEventListener("change", apercu3D);
  // clic : sur un numéro, ou sur une pièce de la vue
  $("vue3d").addEventListener("click", e => {
    const g = e.target.closest("[data-t]");
    let id = g && g.dataset.t;
    if (!id && vueCourante) {
      const c = $("vue3d").getBoundingClientRect(), k = Math.min(c.width / vueCourante.L, c.height / vueCourante.H);
      id = vueCourante.choisir((e.clientX - c.left - (c.width - vueCourante.L * k) / 2) / k, (e.clientY - c.top - (c.height - vueCourante.H * k) / 2) / k);
    }
    if (id) voir({ type: "troncon", id });
  });
  // Plein écran : la même scène, qu'on tourne et zoome à la main ; les filtres choisis là-bas restent sur la page
  function pleinEcran() {
    if (!resultat || !reseau.troncons.length) { message("Rien à montrer : tracez d'abord le réseau."); return; }
    let filtres = false;
    const ok = window.VISIONNEUSE3D.ouvrir({
      scene: () => V.scene(reseau, resultat, options3D()),
      listes: { reseaux: $("v3Reseaux"), niveau: $("v3Niveau") },
      filtrer: (r, n) => { $("v3Reseaux").value = r; $("v3Niveau").value = n; filtres = true; },
      ferme: () => { if (filtres) vue3D(); },
      surTroncon: id => voir({ type: "troncon", id }),
      azimut: options3D().azimut
    });
    if (!ok) message("Ce navigateur n'a pas WebGL 2 : la vue plein écran n'est pas disponible.");
  }
  $("bPlein").addEventListener("click", pleinEcran);
  const secCourte = s => s ? (s.d ? "Ø" + s.d : s.l + "x" + s.h) : "-";
  // Planches A3 et tableau des tronçons, dans un nouvel onglet à imprimer
  function planches() {
    if (!resultat || !reseau.troncons.length) { message("Rien à imprimer : tracez d'abord le réseau."); return; }
    // l'onglet s'ouvre tout de suite (sinon le navigateur le bloque), les volumes se calculent ensuite
    const w = window.open("", "_blank");
    if (!w) { message("Le navigateur a bloqué l'onglet : autorisez les fenêtres pour cette page."); return; }
    w.document.write("<!doctype html><meta charset=\"utf-8\"><title>Planches</title><p style=\"font:16px Calibri,sans-serif;padding:2em\">Préparation des planches...</p>");
    setTimeout(() => ecrirePlanches(w), 60);
  }
  function ecrirePlanches(w) {
    const o = options3D(), feuilles = V.planches(reseau, resultat, { affaire: reseau.affaire, azimut: o.azimut, grossir: o.grossir });
    const pages = feuilles.map(p => `<section class="page">${p.svg}</section>`);
    for (const g of V.GROUPES) {
      const lignes = reseau.troncons.filter(t => resultat.troncons[t.id] && g.reseaux.includes(resultat.troncons[t.id].reseau)).map(t => { const x = resultat.troncons[t.id]; return [t.id.replace(/^T/, ""), A.RESEAUX[x.reseau].court, secCourte(x.section), fmt(x.q, 0), fmt(x.v, 1), fmt(x.L, 1), fmt(x.dp, 1)]; });
      const PAR = 58;
      for (let i = 0; i < lignes.length; i += PAR * 3) {
        const cols = [0, 1, 2].map(k => lignes.slice(i + k * PAR, i + (k + 1) * PAR)).filter(c => c.length);
        pages.push(`<section class="page tableau"><h1>${esc((reseau.affaire || {}).projet || reseau.projet || "Réseaux aérauliques")}</h1><h2>Tronçons : ${esc(g.titre.toLowerCase())}</h2><div class="colonnes">${cols.map(c => `<table><thead><tr><th>N°</th><th>Réseau</th><th>Section</th><th>m³/h</th><th>m/s</th><th>m</th><th>Pa</th></tr></thead><tbody>${c.map(l => `<tr>${l.map(v => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`).join("")}</div></section>`);
      }
    }
    w.document.open();
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc((reseau.affaire || {}).projet || "Synoptique aéraulique")} : synoptique 3D</title><style>
      @page{size:A3 landscape;margin:0}body{margin:0;background:#777;font-family:Calibri,'Segoe UI',Arial,sans-serif}
      .page{width:420mm;height:296.6mm;margin:8px auto;background:#fff;overflow:hidden;break-after:page}.page>svg{display:block;width:100%;height:100%}
      .tableau{padding:10mm;box-sizing:border-box;color:#222}.tableau h1{font-size:14pt;margin:0}.tableau h2{font-size:11pt;margin:1mm 0 3mm;font-weight:600}
      .colonnes{display:flex;gap:6mm;align-items:flex-start}table{border-collapse:collapse;width:129mm;font-size:8.5pt}th{text-align:right;border-bottom:.4mm solid #222;padding:.5mm 1mm}td{text-align:right;border-bottom:.1mm solid #bbb;padding:.25mm 1mm}
      th:nth-child(2),td:nth-child(2),th:nth-child(3),td:nth-child(3){text-align:left}
      .barre{position:fixed;top:8px;right:8px}.barre button{font:inherit;padding:6px 14px}
      @media print{body{background:#fff}.page{margin:0}.barre{display:none}}</style></head><body><div class="barre"><button onclick="print()">Imprimer ou enregistrer en PDF (A3 paysage)</button></div>${pages.join("")}</body></html>`);
    w.document.close();
  }
  $("bPlanches").addEventListener("click", planches);

  /* ---------------- note de calcul */
  const NB = window.NOTE_B27;
  function initAffaire() {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    if (!reseau.affaire.projet && reseau.projet) reseau.affaire.projet = reseau.projet;
    const change = k => { if (k === "projet") reseau.projet = reseau.affaire.projet; memoriser(); };
    NB.formulaireAffaire($("formAffaire"), reseau.affaire, change, ["projet", "lieu", "etabli", "indice"]);
    NB.formulaireAffaire($("formNote"), reseau.affaire, change, ["phase", "numero", "reference", "date", "moa", "moaAdresse", "archi", "archiAdresse", "verifie"]);
  }
  // Réglage des piquages, en clair : projet, tronçons qui s'en écartent, 45° réellement calculés
  function textePiquages() {
    const projet = Number(P().piquage) === 45 ? 45 : 90, autre = projet === 45 ? 90 : 45;
    const ecarts = reseau.troncons.filter(t => resultat.troncons[t.id] && Number(t.piquage) === autre);
    let x = `${projet}°` + (ecarts.length ? ` ; ${autre}° sur ${ecarts.length} tronçon${ecarts.length > 1 ? "s" : ""} (${ecarts.slice(0, 8).map(t => t.id).join(", ")}${ecarts.length > 8 ? "..." : ""})` : "");
    const q = resultat.piquages, gardes = q.confluence + q.rectangulaire;
    if (q.appliques || gardes) x += ` ; ${q.appliques} piquage${q.appliques > 1 ? "s" : ""} calculé${q.appliques > 1 ? "s" : ""} à 45°` + (gardes ? `, ${gardes} avec les pertes à 90° faute de valeur sûre à 45°` : "");
    return x;
  }
  function note() {
    const r = resultat, p = P(), a = reseau.affaire;
    const n = new NoteB27(a, "Réseaux aérauliques", "gaines");
    const hab = p.usage === "habitation";
    const sys = Object.values(r.systemes), vmcs = sys.filter(s => s.vmc);
    n.titre1("Objet");
    n.para("La présente note dimensionne les gaines des réseaux d'air de l'opération : débits, sections, vitesses, pertes de charge linéaires et singulières, circuit le plus défavorisé de chaque réseau et pression que doit fournir chaque ventilateur, avec l'excédent de pression à équilibrer à chaque bouche." +
      (vmcs.length ? " Pour la VMC collective autoréglable, elle vérifie aussi, aux débits maximal et minimal, la plage de dépression que doit fournir l'extracteur pour que chaque bouche reste dans sa plage de fonctionnement." : ""));
    const cles = [];
    for (const s of sys) for (const [cote, x] of Object.entries(s.cotes)) cles.push([fmt(x.q, 0), "m³/h", `${s.nom}, ${cote}`], [fmt(x.pTotale, 0), "Pa", `pression totale, ${cote}`]);
    if (cles.length) n.chiffresCles(cles.slice(0, 4));

    n.titre1("Hypothèses et méthode");
    n.titre2("Textes de référence");
    n.puces([
      "NF DTU 68.3 P1-1-1 (juin 2013), installations de ventilation mécanique, règles générales de calcul : annexe A (normative), calcul des pertes de charge des réseaux ; § 5.2, vitesses dans les conduits.",
      ...(vmcs.length ? ["NF DTU 68.3 P1-1-2 (juin 2013), VMC autoréglable simple flux : débit foisonné (§ 5.1.4), fuites (§ 5.1.5), sections (§ 5.1.1, tableau 1), débits maximal et minimal (§ 5.1.6 et 5.1.7), tirage thermique (§ 5.1.9.2), dépression de l'extracteur (annexe B) ; foisonnement selon le NF DTU 68.3 P1-1-1 § 5.1.8."] : []),
      "NF EN 1506 (septembre 2007) et NF EN 1505 (octobre 1998) : dimensions des conduits circulaires et rectangulaires en tôle.",
      ...(p.etancheite ? [`${DON.ETANCHEITE.source} : classes d'étanchéité des réseaux.`] : []),
      `${DON.SFP.source} : classes de puissance spécifique des ventilateurs.`,
      `${DON.COMPOSANTS.source} : pertes de charge types des composants, quand le fabricant ne les donne pas.`
    ]);
    if (!hab) n.encadre("Le bâtiment n'est pas un logement : le NF DTU 68.3 P1-1-1 vise les installations de ventilation des bâtiments d'habitation (§ 1). Sa méthode de calcul des pertes de charge est reprise ici hors de son domaine, faute d'autre texte de référence pour ce calcul.", "Domaine", "info");
    n.titre2("Données d'entrée");
    const crit = p.critere === "abaque" ? `débit admis par section, ambiance ${A.NOM_AMBIANCE[p.ambiance]} (tableaux de l'ancien standard, règle interne)` : p.critere === "perte" ? `perte linéique visée ${fmt(p.perteCible, 2)} Pa/m` : hab ? "vitesses du NF DTU 68.3 P1-1-1 § 5.2" : `vitesses maximales du projet : ${fmt(p.vitesses.principal, 1)} m/s en réseau principal, ${fmt(p.vitesses.colonne, 1)} en colonne, ${fmt(p.vitesses.terminal, 1)} en partie terminale`;
    n.tableau(["Donnée", "Valeur", "Origine"], [
      ["Bâtiment", hab ? "Habitation" : "Tertiaire ou autre usage", "programme"],
      ["Critère de dimensionnement", crit + (vmcs.length ? " ; VMC collective : tableau 1 du NF DTU 68.3 P1-1-2, 1 Pa/m au plus" : ""), vmcs.length ? "choix de l'ingénieur ; NF DTU 68.3 P1-1-2 § 5.1.1" : "choix de l'ingénieur"],
      ["Forme par défaut", A.NOM_FORME[p.forme], "choix du projet"],
      ["Hauteur disponible", p.hauteurMax > 0 ? fmt(p.hauteurMax, 0) + " mm" : "sans limite", "plans"],
      ["Piquages des tés", textePiquages(), "choix du projet"],
      ...(p.flexBouche > 0 ? [["Flexible de raccordement des bouches", `${fmt(p.flexBouche, 1)} m au bout de chaque antenne, pris sur sa longueur, sans majoration pour coude ; jusqu'à ${fmt(Math.max(p.flexBouche, p.flexBoucheMax || 2), 1)} m quand la bouche est à une autre hauteur que la gaine`, "hypothèse de calcul ; NF DTU 68.3 P1-1-1 § A.3.5.1"]] : []),
      ["Masse volumique de l'air", "1,2 kg/m³", "NF DTU 68.3 P1-1-1 § A.1"],
      ["Étanchéité des réseaux", p.etancheite ? "classe " + p.etancheite : "fuites non comptées", "choix du projet"],
      ["Pertes des composants par défaut", { faible: "faibles", normale: "normales", importante: "importantes" }[p.niveauComposants], "FD CEN/TR 16798-4, tableau 11"],
      ["Rendement global des ventilateurs", fmt(p.rendement, 2), "hypothèse, à remplacer par celui du fabricant"],
      ...vmcs.flatMap(s => {
        const src = noeud(s.id) || {}, v = s.vmc, V = DON.VMC, fab = src.dpMin != null && src.dpMax != null;
        return [[`${s.nom} : fuites`, `${fmt(v.taux * 100, 0)} % du débit foisonné de chaque bouche` + (v.mode === "joints" ? " (accessoires à joints de classe C)" : v.mode === "autre" ? " (démarche qualité)" : " (réseau neuf)"), "NF DTU 68.3 P1-1-2 § 5.1.5.1"],
          [`${s.nom} : plage des bouches`, `${fmt(src.dpMin ?? V.plageExemple[0], 0)} à ${fmt(src.dpMax ?? V.plageExemple[1], 0)} Pa`, fab ? "fabricant" : "exemple du § B.3.6, à remplacer par celle du fabricant"],
          [`${s.nom} : tirage thermique`, v.zone ? "zone " + v.zone + ", " + fmt(V.tirage[v.zone], 2) + " Pa/m" : "non compté", "NF DTU 68.3 P1-1-2 § 5.1.9.2"]];
      })
    ], { largeurs: [30, 42, 28] });
    n.tableau(["Niveau", "Altitude du plancher (m)"], p.etages.map(e => [e.nom, fmt(e.altitude, 2)]).reverse(), { droite: [1], largeurs: [50, 50] });
    n.titre2("Méthode");
    n.puces([
      "Débit de chaque tronçon : somme des débits des bouches qu'il dessert" + (p.etancheite ? ", augmentée des fuites du réseau en aval (facteur de fuite de la classe, sous la pression du tronçon, sur la surface de gaine)." : ".") + " L'air neuf prend le débit de soufflage du ventilateur, le rejet son débit de reprise ou d'extraction.",
      "Section : la plus petite de la série normalisée (NF EN 1506, NF EN 1505) qui respecte le critère de dimensionnement, ou la section imposée sur le tronçon.",
      ...r.hypotheses.filter(h => !/^Bâtiment autre/.test(h)),   // le domaine a son encadré plus haut
      "Pertes singulières : ΔP = ζ ρ v² / 2, coefficients ζ de l'annexe A du NF DTU 68.3 P1-1-1 (coudes, tés en divergence ou en confluence, changements de section) ; accessoires (clapets, silencieux, registres) à leur perte de charge donnée.",
      "Circuit d'une bouche : somme des pertes des tronçons du ventilateur à la bouche et de la perte propre de la bouche. Pression du ventilateur : circuits les plus défavorisés des réseaux de chaque côté, plus les composants internes.",
      "Puissance absorbée : P = qv Δp / η ; puissance spécifique SFP = P / qv, classée selon la NF EN 16798-3, tableau 16."
    ]);

    n.titre1("Synoptique");
    for (const g of V.GROUPES) {
      const nb = reseau.troncons.filter(t => r.troncons[t.id] && g.reseaux.includes(r.troncons[t.id].reseau)).length;
      if (!nb) continue;
      const haut = nb > 60 ? 170 : 130;
      const vue = V.rendu(reseau, r, { reseaux: g.reseaux, largeur: 180, hauteur: haut, police: 2.2, azimut: "auto", ecart: nb > 60 ? 2 : 1.4, grossir: 1.5, numeros: nb <= 90, sections: nb <= 30 });
      n.figureSvg(V.svgDoc(180, haut, vue.svg), `${g.titre} : axonométrie du réseau seul, gaines grossies 1,5 fois.` + (nb <= 90 ? " Les numéros renvoient aux tableaux des tronçons." : " Les numéros des tronçons figurent sur les planches A3 jointes."));
    }

    n.titre1("Résultats", true);
    n.titre2("Ventilateurs");
    const lv = [];
    for (const s of sys) for (const [cote, x] of Object.entries(s.cotes))
      lv.push([s.nom, cote, fmt(x.q, 0), fmt(x.pReseau, 0), fmt(x.pComposants, 0), fmt(x.pTotale, 0), x.puissance != null ? fmt(x.puissance / 1000, 2) : "-", x.classeSfp || "-"]);
    n.tableau(["Ventilateur", "Côté", "Q (m³/h)", "Réseaux (Pa)", "Composants (Pa)", "Pression (Pa)", "P abs. (kW)", "Classe SFP"], lv, { droite: [2, 3, 4, 5, 6], largeurs: [18, 11, 11, 12, 13, 12, 11, 12] });
    for (const s of sys) {
      const comp = (noeud(s.id).composants || []).filter(c => Number(c.pa) > 0);
      if (comp.length) n.tableau(["Composant de " + s.nom, "Côté", "Perte (Pa)"], comp.map(c => [c.nom, c.cote, fmt(Number(c.pa), 0)]), { droite: [2], largeurs: [50, 25, 25] });
    }
    for (const s of vmcs) {
      const L = lignesVmc(s.vmc);
      n.titre2(`VMC collective : ${s.nom}`);
      n.para(L.texte);
      if (L.colonnes.length) n.tableau(["Colonne", "Bouches", "Temporisées", "k", "Q max (m³/h)", "Q foisonné (m³/h)"], L.colonnes, { droite: [1, 2, 3, 4, 5], legende: "Foisonnement par colonne (NF DTU 68.3 P1-1-1 § 5.1.8) : Qdf = k QM + (1 - k) Qm pour les bouches temporisées." });
      n.tableau(L.tetesB, L.bouches, { droite: L.tetesB.map((_, j) => j).filter(j => j > 1), legende: "Pertes du réseau de chaque bouche jusqu'au rejet, sans la bouche ni le caisson (NF DTU 68.3 P1-1-2 § B.3.3), aux débits maximal et minimal." });
    }
    n.titre2("Circuits les plus défavorisés");
    for (const c of Object.values(r.critiques)) {
      const s = r.systemes[c.systeme];
      const lignes = c.troncons.map(id => { const x = r.troncons[id]; return [id, x.section ? A.libelle(x.section) : "-", fmt(x.q, 0), fmt(x.v, 2), fmt(x.dpLin, 1), fmt(x.dpSing, 1), fmt(x.dp, 1)]; });
      lignes.push([nomNoeud(c.noeud), "perte propre", "", "", "", "", fmt(r.noeuds[c.noeud].perte, 0)]);
      n.tableau(["Tronçon", "Section", "Q (m³/h)", "v (m/s)", "Linéaire (Pa)", "Singulières (Pa)", "Total (Pa)"], lignes, { droite: [2, 3, 4, 5, 6], legende: `${s ? s.nom : ""}, ${A.RESEAUX[c.reseau].nom.toLowerCase()} : ${fmt(c.p, 0)} Pa jusqu'à ${nomNoeud(c.noeud)}.` });
    }
    n.titre2("Tronçons");
    n.tableau(["Tronçon", "Réseau", "Q (m³/h)", "Section", "v (m/s)", "R (Pa/m)", "L (m)", "Σ ζ", "ΔP (Pa)"],
      reseau.troncons.filter(t => r.troncons[t.id]).map(t => { const x = r.troncons[t.id]; return [t.id, A.RESEAUX[x.reseau].court, fmt(x.q, 0), x.section ? A.libelle(x.section) : "-", fmt(x.v, 2), fmt(x.R, 2), fmt(x.L, 1), fmt(x.singulieres.reduce((u, z) => u + (z.zeta || 0), 0), 2), fmt(x.dp, 1)]; }),
      { droite: [2, 4, 5, 6, 7, 8] });
    n.titre2("Bouches et équilibrage");
    n.tableau(["Bouche", "Réseau", "Q (m³/h)", "Perte propre (Pa)", "Circuit (Pa)", "À équilibrer (Pa)"],
      (auto => reseau.noeuds.filter(x => x.type === "groupe" && r.noeuds[x.id]).map(x => { const b = r.noeuds[x.id], a = auto.has(x.id); return [x.nom || x.id, A.RESEAUX[b.reseau].court, fmt(b.q, 0), a ? "-" : fmt(b.perte, 0), fmt(b.p, 0), a ? "autoréglable" : b.exces > 0.5 ? fmt(b.exces, 0) : "-"]; }))(bouchesVmc()),
      { droite: [2, 3, 4, 5], legende: "Excédent de pression de chaque bouche par rapport au circuit le plus défavorisé de son réseau, à reprendre par un registre ou le réglage de la bouche." });
    n.titre2("Métré des gaines");
    n.tableau(["Section", "Réseaux", "Longueur (m)", "Surface (m²)"], r.metre.map(m => [m.section, m.reseaux.join(", "), fmt(m.L, 1), fmt(m.surface, 1)]), { droite: [2, 3], legende: "Longueurs mesurées sur le tracé ou saisies, raccords non comptés." });
    const al = [...r.erreurs, ...r.alertes.filter(x => x.niveau !== "info").map(x => x.texte)];
    if (al.length) n.encadre(al.join(" "), "Points d'attention", "info");

    n.titre1("Conclusion");
    const concl = [];
    for (const s of sys) for (const [cote, x] of Object.entries(s.cotes)) concl.push(`${s.nom}, côté ${cote} : **${fmt(x.q, 0)} m³/h sous ${fmt(x.pTotale, 0)} Pa**${x.puissance != null ? ` (puissance absorbée ${fmt(x.puissance / 1000, 2)} kW, ${x.classeSfp || "classe SFP non définie"})` : ""}`);
    for (const s of vmcs) concl.push(`${s.nom} : dépression admise **${plageTxt(s.vmc.w1)} au débit maximal**, ${plageTxt(s.vmc.w2)} au débit minimal${plageOk(s.vmc.wc) ? `, dépression constante possible de ${plageTxt(s.vmc.wc)}` : ""}`);
    if (concl.length) n.encadre(concl.join(" ; ") + ". Point de fonctionnement à transmettre au fabricant ; sections des gaines selon les tableaux de résultats." + (al.length ? "" : " Aucune alerte sur les sections, les vitesses ni les hauteurs."), "Retenu", "ok");
    return n;
  }
  $("bNote").addEventListener("click", () => { if (!resultat || !reseau.troncons.length) { message("Rien à mettre dans la note : saisissez d'abord le réseau."); return; } note().ouvrir(); });

  /* ---------------- synthèse, à propos, aides */
  function synthese() {
    const r = resultat, p = P(), a = reseau.affaire || {};
    const L = [];
    L.push(`Gaines de ventilation${a.projet ? " : " + a.projet : ""}${a.lieu ? " (" + a.lieu + ")" : ""}`);
    L.push(`${p.usage === "habitation" ? "Habitation" : "Tertiaire"} ; pertes de charge selon le NF DTU 68.3 P1-1-1, annexe A ; critère : ${p.critere === "abaque" ? "débit admis par section " + A.NOM_AMBIANCE[p.ambiance] : p.critere === "perte" ? fmt(p.perteCible, 2) + " Pa/m" : "vitesses maximales"}.`);
    if (r.piquages.appliques + r.piquages.confluence + r.piquages.rectangulaire) L.push(`Piquages : ${textePiquages()}.`);
    L.push("");
    for (const s of Object.values(r.systemes)) for (const [cote, x] of Object.entries(s.cotes)) L.push(`${s.nom}, côté ${cote} : ${fmt(x.q, 0)} m³/h sous ${fmt(x.pTotale, 0)} Pa (réseaux ${fmt(x.pReseau, 0)} Pa, composants ${fmt(x.pComposants, 0)} Pa)${x.puissance != null ? ", " + fmt(x.puissance / 1000, 2) + " kW, " + (x.classeSfp || "") : ""}.`);
    for (const s of Object.values(r.systemes)) if (s.vmc) L.push(`${s.nom}, VMC collective : ${lignesVmc(s.vmc).texte}`);
    L.push("");
    L.push("Tronçons (débit, section, vitesse, perte) :");
    for (const t of reseau.troncons) { const x = r.troncons[t.id]; if (x && x.q > 0) L.push(`- ${t.id} (${A.RESEAUX[x.reseau].court}), ${nomNoeud(t.de)} vers ${nomNoeud(t.vers)} : ${fmt(x.q, 0)} m³/h, ${x.section ? A.libelle(x.section) : "sans section"}, ${fmt(x.v, 2)} m/s, ${fmt(x.dp, 1)} Pa`); }
    const al = [...r.erreurs, ...r.alertes.filter(x => x.niveau !== "info").map(x => x.texte)];
    if (al.length) { L.push(""); L.push("Points d'attention :"); al.forEach(t => L.push("- " + t)); }
    return L.join("\n");
  }
  const APROPOS = {
    versions: [{ v: "v13", date: "2026-12-14", titre: "Centrale : raccords superposés",
      texte: "Deux raccords l'un au-dessus de l'autre dont les gaines sont tracées côte à côte reçoivent une transformation désaxée. Une case par raccord permet de dire qu'il n'a pas de piège à son." },
      { v: "v12", date: "2026-12-14", titre: "Passage jour / nuit animé",
        texte: "Le passage du thème clair au thème sombre s'ouvre en cercle depuis le bouton et le soleil et la lune se remplacent, comme dans la Bible technique. Le choix est désormais commun à tous les outils." },
      { v: "v11", date: "2026-12-14", titre: "Boutons en icônes",
        texte: "En haut de la page, Ouvrir, Enregistrer, Synthèse et Note de calcul ne montrent plus que leur icône (le nom s'affiche au survol), le pilotage par une IA a sa propre icône, dont la couleur et la pastille disent l'état, et les boutons ne tournent plus au survol. Le guide du pilotage a son icône et montre les états du bouton." },
      { v: "v10", date: "2026-12-14", titre: "Guide : des demandes qui font gagner du temps",
        texte: "Les exemples à demander à l'assistant sont des tâches longues à la main (reporter des débits, équiper tout le réseau, comparer des solutions, recopier une fiche, préparer les tableaux), chacune avec son bouton \"Copier\"." },
      { v: "v9", date: "2026-12-14", titre: "Guide du pilotage par une IA",
        texte: "Un bouton \"?\" à côté de \"Pilotage IA\" ouvre le mode d'emploi : installation pas à pas sans commande à taper (fichier à double-cliquer pour Claude), mise en route, états du bouton, exemples de demandes et précautions. Corrigé : l'accroche de saisie et les sections se posent sur les gaines dessinées, et non plus sur le trait de saisie masqué." },
      { v: "v8", date: "2026-12-14", titre: "Symboles et annotations du tracé",
        texte: "Conventions de dessin sur l'onglet Tracé : raccord circulaire en trait caché dans le conduit, sans barre ; diffuseurs de soufflage et de reprise sur plénum, à l'échelle du piquage ; grille de prise d'air et de rejet avec le sens de l'air et son nom ; module de régulation en cartouche dans le conduit, repéré MR ; clapet coupe-feu de colonne avec sa lame et son mécanisme ; flèche de traversée des colonnes dans le sens de l'air ; piège à son avec ses baffles. Les gaines ne portent plus que leur section ; le numéro du tronçon, son débit et sa vitesse se lisent en le cliquant, le débit d'une bouche reste écrit à côté d'elle." },
      { v: "v7", date: "2026-12-14", titre: "Tracé sur plan aux vraies pièces",
        texte: "L'onglet Tracé dessine les pièces de la vue 3D, vues de dessus et au trait : coudes, tés, culottes, transformations, flexibles, brides, clapets, pièges à son et CTA à leurs cotes, gaines du dessous masquées, axe en trait mixte sur les conduits circulaires. Le plan et la 3D viennent de la même bibliothèque et ne peuvent plus différer. Les gestes de saisie ne changent pas ; on clique sur la pièce dessinée, et la gaine reprend un trait simple pendant qu'on la glisse." },
      { v: "v6", date: "2026-12-14", titre: "Pied de colonne et hauteurs par défaut",
        texte: "En pied de colonne, un rectangulaire qui doit tourner change en une seule pièce sur la verticale avant le coude, sans détour par le rond. Un réseau tracé chargé par une IA sans hauteur est posé à la hauteur d'axe de son niveau (2,80 m à défaut), à 0,60 m pour un ventilateur, et la valeur prise est signalée." },
      { v: "v5", date: "2026-12-14", titre: "Synoptique 3D : raccords et organes",
        texte: "CTA : un éditeur où l'on trace son profil vu de face, trait après trait, la longueur de chacun tapée en millimètres, puis la profondeur ; vue en trois dimensions cotée et planche de la CTA, et où l'on pose les quatre piquages sur les faces ; reprise en vert, soufflage en magenta, air neuf en bleu ; sur chaque piquage, transformation, piège à son puis réseau, au dessin comme au calcul. Sections : en circulaire puis rectangulaire, la section la plus compacte (l'option \"la plus plate admise\" est retirée), 1:3 au plus entre les côtés, assez haute pour les piquages ronds jusqu'au Ø355, et, une fois en rectangulaire, rectangulaire jusqu'au ventilateur. Dessin : le conduit principal est celui qui porte le plus de débit, les départs se rangent selon leur destination, un rectangulaire reste à plat. Les raccords viennent d'une bible paramétrique calée sur les normes (NF EN 1506 en circulaire, NF EN 1505 en rectangulaire), consultable sur la page bible.html : aucune pièce hors de ses cotes n'est dessinée. Les accessoires saisis sont dessinés : clapet coupe-feu, module de débit constant ou variable, silencieux, registre, batterie. Flexible de 1 m à chaque bouche, à la longueur réelle de sa courbe quand la bouche est plus basse, jusqu'à 2 m au plus, compté dans la perte de charge. Reprise, extraction et rejet sont dessinés sous le soufflage ; rendu à profondeur exacte. La vue se met en plein écran pour la tourner, la déplacer et zoomer, et un clic sur une pièce donne sa fiche (tronçon, nom, cotes). Pilotage IA : avec le bouton de l'en-tête, éteint par défaut, une session Claude ou Codex de ce poste lit le réseau affiché et le modifie, valeur par valeur." },
      { v: "v4", date: "2026-12-14", titre: "Tracé sur plan et synoptique 3D",
        texte: "Le synoptique est remplacé par le tracé sur fond de plan (PDF ou image), niveau par niveau : gaines à leur largeur, colonnes, bouches avec antenne tirée seule ; longueurs, coudes et passage direct des tés lus sur le tracé. Règle de sections circulaire puis rectangulaire plate. Vue 3D du réseau seul et planches A3 aux tronçons numérotés." },
      { v: "v3", date: "2026-12-13", titre: "Piquages à 45°",
        texte: "Piquages à 90° ou à 45°, au choix pour le projet et tronçon par tronçon : en divergence (soufflage, rejet), formule du § A.3.2.4 en conduit circulaire et colonne 45° du tableau A.11 en rectangulaire ; en confluence (reprise, extraction, air neuf), les pertes à 90° sont conservées." },
      { v: "v2", date: "2026-11-30", titre: "VMC collective",
        texte: "Caisson de VMC collective autoréglable (NF DTU 68.3 P1-1-2) : foisonnement colonne par colonne, fuites forfaitaires au droit des bouches, sections du tableau 1, colonnes foisonnées à diamètre constant sur leurs trois niveaux les plus défavorisés, plage de dépression de l'extracteur aux débits maximal et minimal avec le tirage thermique, contrôle d'une dépression choisie ; exemple de VMC." },
      { v: "v1", date: "2026-11-29", titre: "Première version",
      texte: "Réseaux d'air saisis sur un synoptique par niveaux (CTA, caissons, bouches, prises d'air neuf et rejets) ; sections proposées ou imposées en circulaire, rectangulaire, oblong et flexible ; pertes de charge selon l'annexe A du NF DTU 68.3 P1-1-1 ; circuit le plus défavorisé, pression, puissance et classe SFP de chaque ventilateur ; fuites par classe d'étanchéité ; métré ; note de calcul à la charte B27 ; pilotage par une IA." }],
    outil: [["Domaine", "réseaux de ventilation mécanique ; NF DTU 68.3 P1-1-1 pour l'habitation, sa méthode reprise ailleurs ; VMC collective autoréglable selon le NF DTU 68.3 P1-1-2"], ["Contrôle du moteur", "node tests/test_aeraulique.js ; node tests/test_vmc.js"]],
    methode: `<p><b>Pertes linéaires.</b> En logement, relation du NF DTU 68.3 P1-1-1 § A.2.1 (k = 3·10⁶ pour les conduits lisses, 5·10⁶ en béton, 9·10⁶ en flexible). Ailleurs, Colebrook-White avec une rugosité équivalente de ${fmt(A.CALAGE.eps * 1000, 3)} mm, calée sur cette relation : aucun texte ne donne la rugosité d'une gaine. Diamètre hydraulique pour les sections non circulaires (§ A.2.2).</p>
      <p><b>Pertes singulières.</b> Coefficients ζ de l'annexe A : coudes, tés en divergence (soufflage, rejet) ou en confluence (reprise, extraction, air neuf), élargissements et rétrécissements, passages du rectangulaire au circulaire ; conduits flexibles par la formule majorante du § A.3.5.1.</p>
      <p><b>Piquages à 45°.</b> Ils ne changent que la branche piquée d'une divergence : ζ = A' (1 + (v1/v)² - 2 (v1/v) cos α) du § A.3.2.4 en conduit circulaire (appliqué aussi à diamètres égaux, cas que le texte n'écrit qu'à 90°), colonne 45° du tableau A.11 en rectangulaire. Le piquage circulaire sur conduit rectangulaire (§ A.3.4.3) n'est donné que droit. En confluence, les formules à 45° du § A.3.2.3 telles qu'imprimées sont douteuses : les pertes à 90° sont conservées et signalées.</p>
      <p><b>Sections.</b> Diamètres de la NF EN 1506, côtés de la NF EN 1505 (rapport des côtés de 1:3 au plus par défaut), oblongs et débits admis par section de l'ancien standard (NR 30, NR 40, industriel). Hauteur disponible : la section ne la dépasse pas.</p>
      <p><b>VMC collective.</b> NF DTU 68.3 P1-1-2 : débit foisonné de chaque bouche temporisée selon le nombre de bouches temporisées de sa colonne (NF DTU 68.3 P1-1-1 § 5.1.8), fuites de 12 % (5 % avec des accessoires à joints) au droit de chaque bouche, sections du tableau 1 (1 Pa/m). La dépression de l'extracteur est encadrée aux débits maximal et minimal par les inégalités du § B.3.4, pour les bouches la plus défavorisée et la plus favorisée de chaque modèle, tirage thermique compris (§ 5.1.9.2).</p>
      <p><b>Ventilateur.</b> Pression totale = circuits les plus défavorisés de chaque côté + composants internes (tableau 11 du FD CEN/TR 16798-4 par défaut). Puissance absorbée et classe SFP selon la NF EN 16798-3 (§ 9.5, tableau 16).</p>`,
    sources: [
      ["Pertes de charge", "NF DTU 68.3 P1-1-1 (juin 2013), annexe A (normative)"],
      ["Vitesses en logement", "NF DTU 68.3 P1-1-1, § 5.2"],
      ["VMC collective", "NF DTU 68.3 P1-1-2 (juin 2013), § 5.1 et annexe B ; foisonnement : NF DTU 68.3 P1-1-1, § 5.1.8"],
      ["Dimensions", "NF EN 1506 (septembre 2007), tableau 1 ; NF EN 1505 (octobre 1998), tableau 1"],
      ["Débits admis par section", "tableaux de l'ancien standard (règle interne)"],
      ["Étanchéité", DON.ETANCHEITE.source],
      ["Ventilateurs", DON.SFP.source],
      ["Composants", DON.COMPOSANTS.source]
    ]
  };
  const AIDES_PAGE = {
    usage: { titre: "Bâtiment", texte: "<p>Le NF DTU 68.3 P1-1-1 vise les installations de ventilation des bâtiments d'habitation (§ 1). En logement, ses vitesses (§ 5.2) sont contrôlées et sa relation de pertes linéaires (§ A.2.1) s'applique.</p><p>Ailleurs, aucun texte ne fixe de méthode : celle de l'annexe A est reprise, Colebrook-White pour les pertes linéaires, et le critère de dimensionnement est un choix de l'ingénieur.</p>" },
    critere: { titre: "Critère de dimensionnement", texte: "<p><b>Débit admis par section</b> : tableaux de l'ancien standard de l'équipe, selon l'ambiance des locaux (NR 30, NR 40, industriel). Règle interne, présentée comme telle dans la note.</p><p><b>Vitesse maximale</b> : par type de tronçon (réseau principal, colonne, partie terminale).</p><p><b>Perte linéique visée</b> : plus petite section dont la perte reste sous la valeur, en Pa/m.</p>" },
    ambiance: { titre: "Ambiance", texte: "<p>Courbe de bruit visée dans les locaux desservis : NR 30 (dite ISO 30) pour les locaux calmes, NR 40 pour les autres, industriel pour les locaux techniques. Le tableau donne le débit admis par section pour chacune.</p>" },
    perte: { titre: "Perte linéique visée", texte: "<p>Perte de charge par mètre de gaine droite à ne pas dépasser, en Pa/m. Valeur de l'ingénieur : aucun texte ne la fixe.</p>" },
    forme: { titre: "Forme", texte: "<p>Circulaire (NF EN 1506), rectangulaire (NF EN 1505), oblong (sections de l'ancien standard) ou flexible (conduit de liaison, formule majorante du NF DTU 68.3 P1-1-1 § A.3.5.1, 2 m de plus par coude).</p>" },
    hauteur: { titre: "Hauteur disponible", texte: "<p>Hauteur que la gaine ne doit pas dépasser (plénum de faux plafond), en mm. Vide : sans limite. Sur un tronçon, elle remplace celle du projet.</p>" },
    materiau: { titre: "Conduits", texte: "<p>Coefficient k de la relation des pertes linéaires du NF DTU 68.3 P1-1-1 § A.2.1 : conduits en tôle spiralée, agrafée et autres conduits lisses, ou béton. Les conduits flexibles se choisissent comme forme, tronçon par tronçon.</p>" },
    rayon: { titre: "Coudes", texte: "<p>Géométrie des coudes comptés sur les tronçons, qui fixe leur coefficient ζ dans les tableaux de l'annexe A du NF DTU 68.3 P1-1-1.</p>" },
    flexBouche: { titre: "Flexible aux bouches", texte: "<p>Longueur de conduit flexible au bout de chaque antenne qui aboutit à une bouche : 1 m par défaut, 0 pour aucun. Il va jusqu'à 2 m quand la géométrie l'impose. Il est compté droit, sans les 2 m que le DTU ajoute par coude : hypothèse retenue, le flexible servant justement à prendre la courbe. Quand la bouche a une autre hauteur que la gaine (hauteur de l'axe, d'au moins 0,1 m d'écart), la longueur est celle de la courbe réelle jusqu'à elle, au rayon de 1,5 diamètre ; si elle dépasse 2 m, la gaine rigide parcourt le reste de la descente, ce qui est signalé. La longueur est prise sur la longueur tracée, dessinée en flexible et calculée par la formule majorante du NF DTU 68.3 P1-1-1 § A.3.5.1.</p><p>En VMC, le NF DTU 68.3 limite les flexibles à 2 m par bouche desservie en habitat collectif (P1-1-2 § 7.4.4, P1-1-4 § 5.1.1.1), à 3 m en maison individuelle en double flux (P1-1-4 § 5.1.1.2).</p>" },
    piquage: { titre: "Piquages", texte: "<p>Angle du piquage à l'origine d'un tronçon qui quitte la ligne droite : 90° (piquage droit) ou 45°. Le réglage du projet vaut pour tous ; un tronçon peut porter le sien.</p><p>Le 45° réduit la perte de la branche piquée au soufflage et au rejet (NF DTU 68.3 P1-1-1, § A.3.2.4 et tableau A.11). En reprise, extraction et air neuf, les pertes à 90° sont conservées : les formules à 45° du § A.3.2.3 sont douteuses. Un piquage circulaire sur conduit rectangulaire n'est donné que droit.</p><p>Des piquages à 45° retenus au calcul sont à prescrire au CCTP et à reporter sur les plans.</p>" },
    etancheite: { titre: "Classe d'étanchéité", texte: "<p>Classe visée pour les réseaux. Le débit de fuite de chaque tronçon (facteur de fuite de la classe, sous la pression du tronçon, multiplié par sa surface) s'ajoute aux débits. Sans classe, les fuites ne sont pas comptées.</p>" },
    niveau: { titre: "Pertes des composants", texte: "<p>Niveau des pertes de charge par défaut des bouches, prises d'air, rejets et composants (FD CEN/TR 16798-4, tableau 11 : faibles, normales, importantes). La valeur du fabricant, quand on l'a, se saisit sur l'élément.</p>" },
    rendement: { titre: "Rendement global", texte: "<p>Rendement du ventilateur et de son moteur, pour la puissance absorbée P = qv Δp / η. Hypothèse à remplacer par la valeur du fabricant.</p>" },
    longueurTrace: { titre: "Longueur", texte: "<p>Lue sur le tracé : parties horizontales et dénivelées. Une valeur saisie la remplace (tronçon non tracé à l'échelle, réseau saisi sans plan).</p>" },
    mixte: { titre: "Circulaire puis rectangulaire", texte: "<p>Circulaire jusqu'au diamètre seuil ; au-delà, rectangulaire la plus compacte dans la hauteur indiquée, au rapport des côtés limité (1:3 : règle d'usage, les tableaux de la NF EN 1505 vont à 1:4). En remontant d\'une bouche vers le ventilateur, une fois en rectangulaire on y reste, colonnes comprises ; les autres colonnes restent circulaires. Quand aucune section ne tient dans la hauteur, la suivante est prise et signalée.</p><p>Un rectangulaire qui reçoit un piquage rond est au moins assez haut pour lui et son collet (NF EN 1505, figure 7), sur toute la longueur de même section ; au-delà du diamètre indiqué, le piquage se transforme.</p>" },
    reseau: { titre: "Réseau", texte: "<p>Chaque départ du ventilateur est un réseau : soufflage et rejet (l'air s'éloigne du ventilateur, divergences aux tés), reprise, extraction et air neuf (l'air y revient, confluences). Les tronçons en aval prennent le réseau de leur départ.</p>" },
    coudes: { titre: "Coudes", texte: "<p>Lus sur le tracé (45 ou 90°), coude au pied et en tête de colonne compris. Une valeur saisie remplace le tracé. Leur ζ suit la géométrie choisie dans les hypothèses.</p>" },
    debit: { titre: "Débit de la bouche", texte: "<p>Débit soufflé ou repris par la bouche, en m³/h. Le bouton Aide le calcule selon le local (arrêté du 24 mars 1982 en logement, règlement sanitaire départemental ou Code du travail ailleurs).</p>" },
    debitAN: { titre: "Débit", texte: "<p>Vide : la prise d'air neuf prend le débit de soufflage du ventilateur, le rejet son débit de reprise ou d'extraction (fuites comprises). Une valeur saisie le remplace.</p>" },
    nombre: { titre: "Nombre", texte: "<p>Bouches identiques desservies depuis ce point : le débit est multiplié par ce nombre.</p>" },
    perteBouche: { titre: "Perte de la bouche", texte: "<p>Perte de charge de la bouche à son débit, donnée par son fabricant. Vide : valeur du tableau 11 du FD CEN/TR 16798-4 au niveau choisi dans les hypothèses.</p>" },
    rejet: { titre: "Rejet vertical", texte: "<p>NF DTU 68.3 P1-1-1 § 5.1.11 : quand le rejet ne peut pas souffler vers le haut (ni être orienté favorablement), 20 Pa s'ajoutent au calcul.</p>" },
    logement: { titre: "Entrée de logement", texte: "<p>Tout ce que dessert ce nœud est la partie individuelle du réseau : 4 m/s au plus (NF DTU 68.3 P1-1-1 § 5.2). Sans entrée de logement, un tronçon qui ne dessert qu'une bouche est compté comme partie individuelle.</p>" },
    hauteurNoeud: { titre: "Hauteur", texte: "<p>Hauteur de l'axe de la gaine au-dessus du plancher de son niveau, en mètres. Elle compte dans les longueurs des colonnes et dans la vue 3D.</p>" },
    fuitesVmc: { titre: "Fuites du réseau de VMC", texte: "<p>NF DTU 68.3 P1-1-2 § 5.1.5.1 : les fuites se comptent au droit de chaque bouche, 12 % de son débit foisonné en réseau neuf, 5 % quand tout le réseau est en accessoires à joints de classe C au moins, mis en oeuvre selon l'annexe C du NF DTU 68.3 P1-1-1. Avec une démarche qualité sur l'étanchéité, saisir le taux qui en découle.</p>" },
    zoneVmc: { titre: "Tirage thermique", texte: "<p>NF DTU 68.3 P1-1-2 § 5.1.9.2 : 1 Pa par mètre de dénivellation en zone H1, 0,85 en H2, 0,75 en H3, entre le rejet et la bouche la plus défavorisée. Il aide l'extracteur et réduit la dépression admise ; recommandé surtout dans les immeubles hauts.</p>" },
    plageVmc: { titre: "Plage des bouches", texte: "<p>Pressions entre lesquelles la bouche autoréglable tient son débit, données par son fabricant (annexe E). À défaut, 50 à 160 Pa, valeurs de l'exemple du § B.3.6. Une bouche d'un autre modèle porte la sienne : chaque modèle forme son couple de bouches la plus défavorisée et la plus favorisée (§ B.3.3).</p>" },
    pvmc: { titre: "Dépression choisie", texte: "<p>Dépression du caisson retenue à l'entrée de son réseau, au débit maximal ou minimal. La calculette la contrôle contre la plage admise (§ B.3.4) et rend la pression vue par chaque bouche, à comparer à sa plage. Vide : seule la plage admise est donnée.</p>" },
    debitMin: { titre: "Débit minimal", texte: "<p>Bouche bi-débit : débit de base, en m³/h (arrêté du 24 mars 1982 modifié, art. 4 pour la cuisine). Vide : bouche à débit unique.</p>" },
    temporisee: { titre: "Débit de pointe temporisé", texte: "<p>Bouche dont le débit de pointe revient seul au débit de base après 20 à 30 min : elle entre dans le foisonnement de sa colonne (NF DTU 68.3 P1-1-1 § 5.1.8).</p>" },
    gaz: { titre: "Appareil à gaz", texte: "<p>Bouche qui assure aussi l'évacuation d'un appareil à gaz : pas de foisonnement dans sa colonne (NF DTU 68.3 P1-1-1 § 5.1.8).</p>" }
  };

  /* ---------------- démarrage */
  CHARTE.poserIcones();
  CHARTE.initTheme();
  CHARTE.initAide(AIDES_PAGE);
  CHARTE.initModales({ apropos: APROPOS, synthese });
  // guide du pilotage par une IA : le "?" à côté du bouton "Pilotage IA"
  $("btnGuideIA").addEventListener("click", () => $("dlgGuideIA").showModal());
  $("btnGuideIAFermer").addEventListener("click", () => $("dlgGuideIA").close());
  // le bouton "Copier" d'une phrase à donner à l'assistant ; son libellé le confirme (un message resterait sous le guide)
  for (const b of $("dlgGuideIA").querySelectorAll("[data-copier]")) b.addEventListener("click", async () => {
    const texte = $(b.dataset.copier), libelle = b.lastChild, avant = libelle.textContent;
    try { await navigator.clipboard.writeText(texte.textContent); libelle.textContent = "Copié"; }
    catch (e) { getSelection().selectAllChildren(texte); libelle.textContent = "Ctrl+C pour copier"; }
    setTimeout(() => { libelle.textContent = avant; }, 2500);
  });
  initAffaire();
  { const s = reseau.noeuds.find(n => n.type === "source"); if (s) { trc.sel = { type: "noeud", id: s.id }; trc.niveau = s.etage || 0; } }
  let cadre = false;
  parametres();
  boutonsAnnuler();
  trc.choisirOutil("selection");
  recalculer(false);
  panneau();
  ongletsNiveaux();
  CHARTE.initOnglets("calculette_gv_onglet", id => {
    if (id === "reseau") requestAnimationFrame(() => { if (!cadre) { cadre = true; trc.cadrer(); } else trc.dessiner(); apercu3D(); });
    if (id === "vue3d") requestAnimationFrame(vue3D);
  });
  F.charger(P().etages.map(e => e.fond && e.fond.id)).then(() => trc.dessiner());

  /* ---------------- pilotage par une IA : window.B27 et outils WebMCP (src/api_ia.js) */
  function affaireIA(champs) {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    for (const [k] of NB.CHAMPS_AFFAIRE) if (champs[k] != null) reseau.affaire[k] = String(champs[k]);
    if (champs.projet != null) reseau.projet = reseau.affaire.projet;
    memoriser(); initAffaire();
  }
  IA.brancherPage({
    cle: CLE, versionTrace: null,
    reseau: () => reseau, resultat: () => resultat,
    installer: r => { remplacer(r, true); return 0; },
    bouton: $("bPilotage"),
    surCommande: (nom, res) => { if (nom !== "gaines_lire" && res && res.ok) message(`Réseau ${nom === "gaines_restaurer" ? "restauré" : "modifié"} par la session IA. Ctrl+Z pour revenir.`); },
    pret: () => !!(resultat && reseau.troncons.length),
    affaire: affaireIA,
    note: () => note()
  });
})();

/* Calculette Gaines de ventilation : la page. Relie le synoptique (src/synoptique.js), le moteur
   (src/aeraulique.js) et les panneaux. Le calcul se refait à chaque modification. */
(function () {
  "use strict";
  const A = window.AERAU, DON = window.DONNEES_GV, SING = window.SINGULARITES_GV, IA = window.B27_IA;
  const fmt = A.fmt;
  const CLE = "calculette_gv";
  const $ = id => document.getElementById(id);
  const message = CHARTE.message;
  const esc = CHARTE.esc;
  const H = Synoptique.HAUTEUR_NIVEAU;
  const yNiv = i => -(i * H + H / 2);
  const COULEURS = { soufflage: "#2b7bba", reprise: "#7a4fa3", extraction: "#c0761a", air_neuf: "#2f8f5b", rejet: "#8a5a3c" };

  /* ---------------- modèle */
  function vierge() {
    return {
      projet: "",
      parametres: { ...JSON.parse(JSON.stringify(A.PARAMETRES_DEFAUT)), etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }] },
      noeuds: [{ id: "V1", nom: "CTA 1", type: "source", appareil: "cta", composants: IA.composantsDefaut("cta", "normale"), etage: 0, hauteur: 0, x: 0, y: yNiv(0) }],
      troncons: [], trace: Synoptique.VERSION_TRACE
    };
  }
  let reseau = charger() || vierge();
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

  /* ---------------- synoptique */
  const PICTOS = {
    bouche: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 9h10M7 12h10M7 15h10" stroke="currentColor" stroke-width="1.5"/>',
    prise: '<path d="M3 12h13M11 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 4v16" stroke="currentColor" stroke-width="2"/>',
    rejet: '<path d="M8 12h13M16 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 4v16" stroke="currentColor" stroke-width="2"/>'
  };
  const typeTerminal = id => { const r = reseauNoeud(id); return r === "air_neuf" ? "prise" : r === "rejet" ? "rejet" : "bouche"; };
  const syn = new Synoptique($("synoptique"), {
    reseau: () => reseau,
    modifie: () => { recalculer(); },
    selection: () => { panneau(); recalculer(false); },
    barre: document.querySelector(".outils"),
    coloration: () => colorer(),
    aide: $("aideMode"),
    nomGroupe: "bouche",
    message,
    lettre: n => ({ cta: "C", caisson: "E", insufflation: "I", vmc: "V" })[n.appareil] || "V",
    pictogramme: n => `<g style="color:${COULEURS[reseauNoeud(n.id)] || "currentColor"}">${PICTOS[typeTerminal(n.id)]}</g>`,
    nouveauGroupe: n => {
      const r = reseauNoeud(n.id), k = reseau.noeuds.filter(x => x.type === "groupe" && reseauNoeud(x.id) === r).length;
      n.seul = true;
      n.nom = r === "air_neuf" ? "Prise d'air neuf" : r === "rejet" ? "Rejet" : (r === "soufflage" ? "Soufflage " : r === "reprise" ? "Reprise " : "Extraction ") + k;
      if (r !== "air_neuf" && r !== "rejet" && n.debit == null) n.debit = 100;
    },
    nouveauTroncon: (t, a, b) => {
      const dz = Math.abs(altitude(a) - altitude(b));
      t.longueur = dz > 0 ? Math.round(dz * 10) / 10 : 5;
      if (a.type === "source") {
        const deja = new Set(reseau.troncons.filter(u => u.de === a.id).map(u => u.reseau));
        const ordre = reseauxDe(a.appareil);
        t.reseau = ordre.find(r => !deja.has(r)) || ordre[0];
      }
    },
    etiquette: t => {
      const r = resultat && resultat.troncons[t.id];
      if (!r || !(r.q > 0)) return { lignes: [t.id], niveau: null };
      const niveau = alerteDe(t.id) || "ok";
      return { lignes: [`${t.id}  ${r.section ? A.libelle(r.section) : "sans section"}`, `${fmt(r.q, 0)} m³/h  ${r.v != null ? fmt(r.v, 1) + " m/s" : ""}`], niveau };
    },
    critique: () => {
      if (affichage !== "critique" || !resultat) return null;
      const ids = new Set(); let n = null;
      for (const c of Object.values(resultat.critiques)) { c.troncons.forEach(x => ids.add(x)); if (!n) n = c.noeud; }
      return { troncons: ids, noeud: n };
    },
    etatNoeud: n => {
      if (!resultat) return null;
      if (n.type === "source") {
        const s = resultat.systemes[n.id]; if (!s) return null;
        const c = Object.values(s.cotes).map(x => `${fmt(x.pTotale, 0)} Pa`).join(" / ");
        return c ? { niveau: alerteDe(n.id), texte: c } : null;
      }
      const r = resultat.noeuds[n.id];
      if (!r || n.type !== "groupe") return null;
      return { niveau: alerteDe(n.id), texte: `${fmt(r.q, 0)} m³/h, ${fmt(r.p, 0)} Pa` };
    }
  });
  function altitude(n) { const e = (P().etages || [])[n.etage || 0]; return (e ? Number(e.altitude) || 0 : 0) + (Number(n.hauteur) || 0); }
  function alerteDe(id) {
    if (!resultat) return null;
    const a = resultat.alertes.filter(x => x.cible === id && x.niveau !== "info");
    if (a.some(x => x.niveau === "haute")) return "haute";
    if (a.length) return "moyenne";
    return null;
  }

  /* ---------------- calcul */
  function recalculer(sauver = true) {
    resultat = A.calculer(reseau);
    syn.dessiner();
    resultats();
    resultatSelection();
    if (sauver) memoriser();
  }

  /* ---------------- couleurs du synoptique */
  let affichage = "reseau";
  try { affichage = localStorage.getItem("calculette_gv_affichage") || "reseau"; } catch (e) { /* rien */ }
  $("affichage").value = affichage;
  if ($("affichage").value !== affichage) { affichage = "reseau"; $("affichage").value = affichage; }
  $("affichage").addEventListener("change", () => {
    affichage = $("affichage").value;
    try { localStorage.setItem("calculette_gv_affichage", affichage); } catch (e) { /* rien */ }
    syn.dessiner();
  });
  function colorer() {
    const leg = $("legendeSyn");
    if (affichage === "critique" || !resultat) { leg.innerHTML = affichage === "critique" ? `<span class="pastille-leg" style="background:var(--moyenne)"></span>Circuit le plus défavorisé de chaque réseau, jusqu'à sa bouche` : ""; return null; }
    const vt = {};
    let c;
    if (affichage === "reseau") {
      const vus = new Set(), tr = {};
      for (const t of reseau.troncons) { const r = reseauDe(t); if (r) { tr[t.id] = COULEURS[r]; vus.add(r); } }
      leg.innerHTML = Object.keys(A.RESEAUX).filter(r => vus.has(r)).map(r => `<span class="item-leg"><span class="pastille-leg" style="background:${COULEURS[r]}"></span>${A.RESEAUX[r].nom}</span>`).join("") || `<span class="vide">Pas encore de réseau.</span>`;
      return { troncons: tr, noeuds: {} };
    }
    if (affichage === "section") {
      const ai = {};
      for (const t of reseau.troncons) { const r = resultat.troncons[t.id]; if (r && r.section) { const l = A.libelle(r.section); vt[t.id] = l; ai[l] = A.aire(r.section); } }
      c = Synoptique.gradue(vt, (a, b) => ai[a] - ai[b]);
    } else if (affichage === "vitesse") {
      for (const t of reseau.troncons) { const r = resultat.troncons[t.id]; if (r && r.v != null && r.q > 0) vt[t.id] = r.v; }
      c = Synoptique.degrade(vt, v => fmt(v, 1) + " m/s");
    } else {
      for (const t of reseau.troncons) { const r = resultat.troncons[t.id]; if (r && r.q > 0 && r.section) vt[t.id] = r.R; }
      c = Synoptique.degrade(vt, v => fmt(v, 2) + " Pa/m");
    }
    leg.innerHTML = c.barre ? `<span class="item-leg">${esc(c.barre[0])}<span class="barre-degrade" style="background:${Synoptique.DEGRADE}"></span>${esc(c.barre[1])}</span><span class="vide">du plus faible au plus fort</span>` : c.legende.map(([coul, lib]) => `<span class="item-leg"><span class="pastille-leg" style="background:${coul}"></span>${esc(String(lib))}</span>`).join("") || `<span class="vide">Pas encore de résultat à afficher.</span>`;
    return { troncons: c.couleurs, noeuds: {} };
  }
  $("bVoirCritique").addEventListener("click", () => {
    if (affichage !== "critique") { $("affichage").value = "critique"; $("affichage").dispatchEvent(new Event("change")); }
    CHARTE.montrerOnglet("reseau");
  });
  for (const tab of ["tabTroncons", "tabBouches", "bilan", "tabVentil", "blocVmc"]) $(tab).addEventListener("click", e => {
    const tr = e.target.closest("tr[data-t], tr[data-n]");
    if (!tr) return;
    syn.selectionner(tr.dataset.t ? { type: "troncon", id: tr.dataset.t } : { type: "noeud", id: tr.dataset.n });
    CHARTE.montrerOnglet("reseau");
  });

  /* ---------------- panneau de sélection */
  function champ(lib, html, aide, pleine) {
    html = html.replace(/^<(input|select)/, `<$1 aria-label="${esc(lib)}"`);
    return `<div class="fld${pleine ? " pleine" : ""}"><span class="intitule"${aide ? ` data-aide="${aide}"` : ""}>${lib}</span>${html}</div>`;
  }
  const opt = (v, lib, cur) => `<option value="${v}" ${String(cur) === String(v) ? "selected" : ""}>${esc(lib)}</option>`;
  const ACCESSOIRES = [
    ["clapet", "Clapet coupe-feu"], ["registre", "Registre d'équilibrage"], ["silencieux", "Silencieux"], ["batterie", "Batterie terminale"], ["autre", "Autre"]
  ];
  function paDefautAccessoire(type) {
    const c = type === "silencieux" ? DON.COMPOSANTS.silencieux : null;
    return c ? c.pa[P().niveauComposants || "normale"] : null;
  }
  function blocTroncon(t) {
    const r = reseauDe(t), depuisSource = (noeud(t.de) || {}).type === "source";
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
    h += champ("Longueur (m)", `<input type="number" min="0" step="0.5" data-t="longueur" value="${t.longueur ?? ""}">`);
    h += champ("Forme", `<select data-t="forme">${formes.map(([k, l]) => opt(k, l, f)).join("")}</select>`, "forme");
    if (fe === "rectangulaire" || fe === "oblong") h += champ("Largeur imposée (mm)", `<input type="number" min="0" step="10" data-t="l" value="${t.l ?? ""}" placeholder="auto">`) + champ("Hauteur imposée (mm)", `<input type="number" min="0" step="10" data-t="h" value="${t.h ?? ""}" placeholder="auto">`);
    else h += champ("Diamètre imposé (mm)", `<select data-t="d"><option value="">Automatique</option>${A.DIAMETRES.map(d => opt(d, "Ø " + d, t.d || "")).join("")}</select>`);
    if (fe !== "flexible") h += champ("Hauteur disponible (mm)", `<input type="number" min="0" step="10" data-t="hauteurMax" value="${t.hauteurMax ?? ""}" placeholder="${P().hauteurMax > 0 ? P().hauteurMax + " (projet)" : "sans limite"}">`, "hauteur");
    if (P().critere === "abaque" && !enVmc(t.vers)) h += champ("Ambiance", `<select data-t="ambiance">${opt("", "Projet (" + A.NOM_AMBIANCE[P().ambiance] + ")", t.ambiance || "")}${["nr30", "nr40", "industriel"].map(k => opt(k, A.NOM_AMBIANCE[k], t.ambiance || "")).join("")}</select>`, "ambiance");
    h += champ("Coudes à 90°", `<input type="number" min="0" step="1" data-t="coudes90" value="${t.coudes90 || 0}">`, "coudes") +
      champ("Coudes à 45°", `<input type="number" min="0" step="1" data-t="coudes45" value="${t.coudes45 || 0}">`, "coudes");
    h += `</div><div class="acc-liste">` + (t.accessoires || []).map((a, i) =>
      `<div class="acc-ligne"><select data-acc="${i}" data-k="type" aria-label="Accessoire">${ACCESSOIRES.map(([k, l]) => opt(k, l, a.type || "autre")).join("")}</select>` +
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
    h += `</section><section class="sel-bloc"><h3>Composants <span class="sel-de">pertes internes du ventilateur</span></h3><div class="comp-liste">` +
      (n.composants || []).map((c, i) => `<div class="acc-ligne"><input type="text" data-comp="${i}" data-k="nom" value="${esc(c.nom)}" aria-label="Composant"><select data-comp="${i}" data-k="cote" aria-label="Côté">${opt("soufflage", "soufflage", c.cote)}${opt("extraction", "extraction", c.cote)}</select><input type="number" min="0" step="5" data-comp="${i}" data-k="pa" value="${c.pa ?? ""}" aria-label="Perte (Pa)"><span class="unite">Pa</span><button type="button" class="bouton-icone petit" data-comp-suppr="${i}" data-ico="corbeille" aria-label="Retirer le composant"></button></div>`).join("") +
      `<button type="button" class="btn sec petit" data-comp-ajout data-ico="plus">Composant</button></div><p class="hint">Valeurs par défaut du tableau 11 du FD CEN/TR 16798-4 (pertes ${esc(P().niveauComposants || "normale")}s) ; à remplacer par celles du fabricant.</p>`;
    if (s) h += Object.entries(s.cotes).map(([cote, x]) => `<dl class="det"><dt>Côté ${cote}</dt><dd><b>${fmt(x.q, 0)} m³/h</b> sous <b>${fmt(x.pTotale, 0)} Pa</b></dd><dt>Réseau / composants</dt><dd>${fmt(x.pReseau, 0)} Pa + ${fmt(x.pComposants, 0)} Pa</dd><dt>Puissance absorbée</dt><dd>${x.puissance != null ? fmt(x.puissance / 1000, 2) + " kW" : "-"}${x.classeSfp ? ", " + esc(x.classeSfp) : ""}</dd></dl>`).join("");
    return h;
  }
  function panneau() {
    const el = $("panneau"), sel = syn.sel;
    if (!sel) {
      el.innerHTML = `<p class="vide" style="margin-top:0">Cliquez un élément du synoptique pour le modifier.</p>
        <p class="vide">Pour saisir : outil Tracer, puis partez du ventilateur et tracez de nœud en nœud, à angle droit ; chaque départ du ventilateur est un réseau (soufflage, reprise, air neuf, rejet), à choisir sur son premier tronçon. Un nœud en bout de ligne devient une bouche par le bouton "En bouche". Le bouton "Ventilateur" ajoute une autre CTA ou un autre caisson. Glisser le bord haut d'un niveau l'agrandit. Suppr efface l'élément, Échap arrête un tracé.</p>`;
      return;
    }
    const ALERTES = `<ul class="alertes sel-alertes" id="selAlertes"></ul>`;
    let t = null, n = null;
    if (sel.type === "troncon") {
      t = reseau.troncons.find(x => x.id === sel.id);
      if (!t) { syn.sel = null; return panneau(); }
      el.innerHTML = ALERTES + blocTroncon(t) + `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer le tronçon</button>`;
    } else {
      n = noeud(sel.id);
      if (!n) { syn.sel = null; return panneau(); }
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
          h += champ("Type", `<select data-n="type"><option value="noeud" selected>Nœud</option><option value="groupe">Bouche</option></select>`);
          if (P().usage === "habitation") h += `<label class="case pleine"><input type="checkbox" data-n="logement" ${n.logement ? "checked" : ""}> <span data-aide="logement">Entrée de logement</span></label>`;
        }
        h += champ("Hauteur (m)", `<input type="number" step="0.1" data-n="hauteur" value="${n.hauteur || 0}">`, "hauteurNoeud") + `</div>`;
        t = reseau.troncons.find(x => x.vers === n.id);
      }
      h += `</section>`;
      if (t) h += blocTroncon(t);
      if (n.type !== "source" || sources().length > 1) h += `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer</button>`;
      el.innerHTML = h;
      el.querySelectorAll("[data-n]").forEach(inp => inp.addEventListener(inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input", () => {
        const k = inp.dataset.n;
        if (inp.type === "checkbox") { if (k === "rejetVertical") n[k] = inp.checked; else n[k] = inp.checked; }
        else if (k === "type") { if (inp.value === "groupe") { n.seul = true; if (!syn.transformer(n.id, "groupe")) { delete n.seul; inp.value = n.type; } else panneauGarde(); } return; }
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
      const bd = el.querySelector("[data-debit]");
      if (bd) bd.addEventListener("click", () => ouvrirDebit(n));
    }
    if (t) lierTroncon(el, t);
    const b = el.querySelector("[data-action=supprimer]");
    if (b) b.addEventListener("click", () => syn.supprimer(sel));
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
      if (k === "longueur") t.longueur = Math.max(0, Number(v) || 0);
      else if (["coudes90", "coudes45"].includes(k)) t[k] = Math.max(0, Math.round(Number(v) || 0));
      else if (["l", "h", "d", "hauteurMax"].includes(k)) { if (v === "" || !(Number(v) > 0)) delete t[k]; else t[k] = Number(v); }
      else if (k === "forme") { if (v) t.forme = v; else delete t.forme; delete t.d; delete t.l; delete t.h; recalculer(); panneauGarde(); return; }
      else if (k === "ambiance") { if (v) t.ambiance = v; else delete t.ambiance; }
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
    if (!syn.sel) return;
    let t = null;
    if (syn.sel.type === "troncon") t = reseau.troncons.find(x => x.id === syn.sel.id);
    else t = reseau.troncons.find(x => x.vers === syn.sel.id);
    const ul = $("selAlertes");
    if (ul && resultat) {
      const ids = new Set([syn.sel.id, t && t.id, t && t.vers].filter(Boolean));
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
    const hyp = [...r.hypotheses, "Métré : longueurs développées saisies, raccords non comptés ; surface = périmètre x longueur.",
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
    $("pForme").value = p.forme; $("pRectangle").value = p.rectangle; $("pHauteur").value = p.hauteurMax > 0 ? p.hauteurMax : "";
    $("pMateriau").value = p.materiau;
    $("pRayon").innerHTML = SING.RAYONS.map(r => opt(r.id, r.nom, p.rayon || "standard")).join("");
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
  const lies = { pUsage: "usage", pCritere: "critere", pAmbiance: "ambiance", pPerte: "perteCible", pForme: "forme", pRectangle: "rectangle", pHauteur: "hauteurMax", pMateriau: "materiau", pRayon: "rayon", pEtancheite: "etancheite", pNiveau: "niveauComposants", pRendement: "rendement" };
  for (const [id, k] of Object.entries(lies)) $(id).addEventListener($(id).tagName === "SELECT" ? "change" : "input", e => {
    const v = e.target.value;
    P()[k] = e.target.type === "number" ? (v === "" ? 0 : Number(v) || 0) : (k === "etancheite" && !v ? null : v);
    if (k === "usage" || k === "critere") critere();
    recalculer(); panneau();
  });
  function niveaux() {
    const et = P().etages;
    $("listeEtages").innerHTML = et.map((e, i) => `<tr><td><input type="text" data-e="${i}" data-k="nom" value="${esc(e.nom)}" aria-label="Nom du niveau"></td>
      <td><input type="number" step="0.1" data-e="${i}" data-k="altitude" value="${e.altitude}" aria-label="Altitude"></td></tr>`).reverse().join("");
    $("listeEtages").querySelectorAll("input").forEach(inp => inp.addEventListener("input", () => {
      const e = et[Number(inp.dataset.e)];
      e[inp.dataset.k] = inp.dataset.k === "altitude" ? Number(inp.value) || 0 : inp.value;
      recalculer();
    }));
  }
  $("bAjoutEtage").addEventListener("click", () => {
    const et = P().etages, der = et[et.length - 1];
    et.push({ nom: "R+" + et.length, altitude: Math.round(((der ? der.altitude : 0) + 3) * 10) / 10 });
    niveaux(); recalculer(); syn.cadrer();
  });
  $("bRetireEtage").addEventListener("click", () => {
    const et = P().etages;
    if (et.length <= 1) return;
    const i = et.length - 1;
    if (reseau.noeuds.some(n => n.etage === i)) { message("Ce niveau porte encore des éléments : les déplacer d'abord."); return; }
    et.pop(); niveaux(); recalculer(); syn.cadrer();
  });

  /* ---------------- bouche et ventilateur */
  document.querySelector('.outils [data-action="seul"]').addEventListener("click", () => {
    if (!syn.possibles().seul.ok) return;
    const n = noeud(syn.sel.id);
    n.seul = true;
    if (!syn.transformer(n.id, "groupe")) { delete n.seul; return; }
    panneauGarde();
  });
  document.querySelector('.outils [data-action="compteur"]').addEventListener("click", () => {
    const k = sources().length + 1;
    let x = 0;
    for (const n of reseau.noeuds) x = Math.max(x, syn.emprise(n).x1);
    const n = { id: syn.nouvelId("V", reseau.noeuds.filter(m => /^V\d+$/.test(m.id))), nom: "Ventilateur " + k, type: "source", appareil: "caisson", composants: IA.composantsDefaut("caisson", P().niveauComposants), etage: 0, hauteur: 0, x: Math.round((x + 180) / 10) * 10, y: syn.yNiveau(0) };
    reseau.noeuds.push(n);
    syn.sel = { type: "noeud", id: n.id };
    recalculer(); panneau(); syn.cadrer();
    message(`${n.nom} ajouté à droite : choisissez son appareil, puis tracez ses réseaux depuis lui.`);
  });

  /* ---------------- fichiers */
  $("bCadrer").addEventListener("click", () => syn.cadrer());
  function remplacer(r) {
    reseau = r;
    reseau.parametres = Object.assign(JSON.parse(JSON.stringify(A.PARAMETRES_DEFAUT)), reseau.parametres || {});
    if (!reseau.parametres.etages || !reseau.parametres.etages.length) reseau.parametres.etages = [{ nom: "RDC", altitude: 0 }];
    syn.normaliser(); syn.sel = null;
    { const s = reseau.noeuds.find(n => n.type === "source"); if (s) syn.sel = { type: "noeud", id: s.id }; }
    initAffaire();
    parametres(); recalculer(); panneau();
    if (!$("onglet-reseau").hidden) syn.cadrer(); else cadre = false;
  }
  $("bNouveau").addEventListener("click", () => { if (confirm("Effacer le réseau en cours ?")) remplacer(vierge()); });
  function chargerExemple(type) {
    if (reseau.troncons.length && !confirm("Remplacer le réseau en cours par l'exemple ?")) return;
    const r = IA.completer(IA.exemple(type)).reseau;
    reseau = r; syn.disposer(); remplacer(r);
  }
  $("bExemple").addEventListener("click", () => chargerExemple("cta"));
  $("bExempleVmc").addEventListener("click", () => chargerExemple("vmc"));
  $("bEnregistrer").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ format: "calculette-gaines-ventilation 1", ...reseau }, null, 1)], { type: "application/json" });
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
      delete r.format; remplacer(r);
    } catch (err) { message("Ce fichier n'est pas un réseau de la calculette."); }
  });

  /* ---------------- note de calcul */
  const NB = window.NOTE_B27;
  function initAffaire() {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    if (!reseau.affaire.projet && reseau.projet) reseau.affaire.projet = reseau.projet;
    const change = k => { if (k === "projet") reseau.projet = reseau.affaire.projet; memoriser(); };
    NB.formulaireAffaire($("formAffaire"), reseau.affaire, change, ["projet", "lieu", "etabli", "indice"]);
    NB.formulaireAffaire($("formNote"), reseau.affaire, change, ["phase", "numero", "reference", "date", "moa", "moaAdresse", "archi", "archiAdresse", "verifie"]);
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
      ["Forme par défaut", A.NOM_FORME[p.forme] + (p.forme !== "circulaire" ? (p.rectangle === "plate" ? ", la plus plate admise" : ", la plus compacte") : ""), "choix du projet"],
      ["Hauteur disponible", p.hauteurMax > 0 ? fmt(p.hauteurMax, 0) + " mm" : "sans limite", "plans"],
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
    syn.cadrer();
    n.figureSvg(NB.copieSynoptique($("synoptique")), "Synoptique des réseaux : tronçon, section, débit et vitesse ; débit et pression du circuit à chaque bouche.");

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
    n.tableau(["Section", "Réseaux", "Longueur (m)", "Surface (m²)"], r.metre.map(m => [m.section, m.reseaux.join(", "), fmt(m.L, 1), fmt(m.surface, 1)]), { droite: [2, 3], legende: "Longueurs développées saisies, raccords non comptés." });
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
    versions: [{ v: "v1", date: "2026-11-29", titre: "Première version",
      texte: "Réseaux d'air saisis sur un synoptique par niveaux (CTA, caissons, bouches, prises d'air neuf et rejets) ; sections proposées ou imposées en circulaire, rectangulaire, oblong et flexible ; pertes de charge selon l'annexe A du NF DTU 68.3 P1-1-1 ; circuit le plus défavorisé, pression, puissance et classe SFP de chaque ventilateur ; fuites par classe d'étanchéité ; métré ; note de calcul à la charte B27 ; pilotage par une IA." },
      { v: "v2", date: "2026-11-30", titre: "VMC collective",
        texte: "Caisson de VMC collective autoréglable (NF DTU 68.3 P1-1-2) : foisonnement colonne par colonne, fuites forfaitaires au droit des bouches, sections du tableau 1, colonnes foisonnées à diamètre constant sur leurs trois niveaux les plus défavorisés, plage de dépression de l'extracteur aux débits maximal et minimal avec le tirage thermique, contrôle d'une dépression choisie ; exemple de VMC." }],
    outil: [["Domaine", "réseaux de ventilation mécanique ; NF DTU 68.3 P1-1-1 pour l'habitation, sa méthode reprise ailleurs ; VMC collective autoréglable selon le NF DTU 68.3 P1-1-2"], ["Contrôle du moteur", "node tests/test_aeraulique.js ; node tests/test_vmc.js"]],
    methode: `<p><b>Pertes linéaires.</b> En logement, relation du NF DTU 68.3 P1-1-1 § A.2.1 (k = 3·10⁶ pour les conduits lisses, 5·10⁶ en béton, 9·10⁶ en flexible). Ailleurs, Colebrook-White avec une rugosité équivalente de ${fmt(A.CALAGE.eps * 1000, 3)} mm, calée sur cette relation : aucun texte ne donne la rugosité d'une gaine. Diamètre hydraulique pour les sections non circulaires (§ A.2.2).</p>
      <p><b>Pertes singulières.</b> Coefficients ζ de l'annexe A : coudes, tés en divergence (soufflage, rejet) ou en confluence (reprise, extraction, air neuf), élargissements et rétrécissements, passages du rectangulaire au circulaire ; conduits flexibles par la formule majorante du § A.3.5.1.</p>
      <p><b>Sections.</b> Diamètres de la NF EN 1506, côtés de la NF EN 1505 (rapport 4 au plus), oblongs et débits admis par section de l'ancien standard (NR 30, NR 40, industriel). Hauteur disponible : la section ne la dépasse pas.</p>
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
    rectangle: { titre: "Section choisie", texte: "<p><b>La plus compacte</b> : la plus petite section qui convient. <b>La plus plate admise</b> : la moins haute qui convient, pour passer en faux plafond, sans dépasser un rapport de 4 entre les côtés.</p>" },
    hauteur: { titre: "Hauteur disponible", texte: "<p>Hauteur que la gaine ne doit pas dépasser (plénum de faux plafond), en mm. Vide : sans limite. Sur un tronçon, elle remplace celle du projet.</p>" },
    materiau: { titre: "Conduits", texte: "<p>Coefficient k de la relation des pertes linéaires du NF DTU 68.3 P1-1-1 § A.2.1 : conduits en tôle spiralée, agrafée et autres conduits lisses, ou béton. Les conduits flexibles se choisissent comme forme, tronçon par tronçon.</p>" },
    rayon: { titre: "Coudes", texte: "<p>Géométrie des coudes comptés sur les tronçons, qui fixe leur coefficient ζ dans les tableaux de l'annexe A du NF DTU 68.3 P1-1-1.</p>" },
    etancheite: { titre: "Classe d'étanchéité", texte: "<p>Classe visée pour les réseaux. Le débit de fuite de chaque tronçon (facteur de fuite de la classe, sous la pression du tronçon, multiplié par sa surface) s'ajoute aux débits. Sans classe, les fuites ne sont pas comptées.</p>" },
    niveau: { titre: "Pertes des composants", texte: "<p>Niveau des pertes de charge par défaut des bouches, prises d'air, rejets et composants (FD CEN/TR 16798-4, tableau 11 : faibles, normales, importantes). La valeur du fabricant, quand on l'a, se saisit sur l'élément.</p>" },
    rendement: { titre: "Rendement global", texte: "<p>Rendement du ventilateur et de son moteur, pour la puissance absorbée P = qv Δp / η. Hypothèse à remplacer par la valeur du fabricant.</p>" },
    reseau: { titre: "Réseau", texte: "<p>Chaque départ du ventilateur est un réseau : soufflage et rejet (l'air s'éloigne du ventilateur, divergences aux tés), reprise, extraction et air neuf (l'air y revient, confluences). Les tronçons en aval prennent le réseau de leur départ.</p>" },
    coudes: { titre: "Coudes", texte: "<p>Coudes du tronçon, comptés sur les plans : le synoptique est un schéma, ses angles ne sont pas des coudes réels. Leur ζ suit la géométrie choisie dans les hypothèses.</p>" },
    debit: { titre: "Débit de la bouche", texte: "<p>Débit soufflé ou repris par la bouche, en m³/h. Le bouton Aide le calcule selon le local (arrêté du 24 mars 1982 en logement, règlement sanitaire départemental ou Code du travail ailleurs).</p>" },
    debitAN: { titre: "Débit", texte: "<p>Vide : la prise d'air neuf prend le débit de soufflage du ventilateur, le rejet son débit de reprise ou d'extraction (fuites comprises). Une valeur saisie le remplace.</p>" },
    nombre: { titre: "Nombre", texte: "<p>Bouches identiques desservies depuis ce point : le débit est multiplié par ce nombre.</p>" },
    perteBouche: { titre: "Perte de la bouche", texte: "<p>Perte de charge de la bouche à son débit, donnée par son fabricant. Vide : valeur du tableau 11 du FD CEN/TR 16798-4 au niveau choisi dans les hypothèses.</p>" },
    rejet: { titre: "Rejet vertical", texte: "<p>NF DTU 68.3 P1-1-1 § 5.1.11 : quand le rejet ne peut pas souffler vers le haut (ni être orienté favorablement), 20 Pa s'ajoutent au calcul.</p>" },
    logement: { titre: "Entrée de logement", texte: "<p>Tout ce que dessert ce nœud est la partie individuelle du réseau : 4 m/s au plus (NF DTU 68.3 P1-1-1 § 5.2). Sans entrée de logement, un tronçon qui ne dessert qu'une bouche est compté comme partie individuelle.</p>" },
    hauteurNoeud: { titre: "Hauteur", texte: "<p>Hauteur du point au-dessus du plancher de son niveau, en mètres.</p>" },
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
  reseau.parametres = Object.assign(JSON.parse(JSON.stringify(A.PARAMETRES_DEFAUT)), reseau.parametres || {});
  initAffaire();
  parametres();
  syn.normaliser();
  if (!syn.sel) { const s = reseau.noeuds.find(n => n.type === "source"); if (s) syn.sel = { type: "noeud", id: s.id }; }
  recalculer(false);
  panneau();
  let cadre = false;
  CHARTE.initOnglets("calculette_gv_onglet", id => { if (id === "reseau" && !cadre) { cadre = true; requestAnimationFrame(() => syn.cadrer()); } });

  /* ---------------- pilotage par une IA : window.B27 et outils WebMCP (src/api_ia.js) */
  function affaireIA(champs) {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    for (const [k] of NB.CHAMPS_AFFAIRE) if (champs[k] != null) reseau.affaire[k] = String(champs[k]);
    if (champs.projet != null) reseau.projet = reseau.affaire.projet;
    memoriser(); initAffaire();
  }
  IA.brancherPage({
    cle: CLE, versionTrace: Synoptique.VERSION_TRACE,
    reseau: () => reseau, resultat: () => resultat,
    installer: (r, disposer) => { reseau = r; const k = disposer ? syn.disposer() : 0; remplacer(r); return k; },
    pret: () => !!(resultat && reseau.troncons.length),
    affaire: affaireIA,
    note: () => note()
  });
})();

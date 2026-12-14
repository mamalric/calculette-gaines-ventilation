/* Page de la bible des raccords : galerie des pièces, fiche réglable et vue en volume, règles d'usage */
(function () {
  "use strict";
  const C = window.CATALOGUE, P = window.PIECES3D, R3D = window.RENDU3D, H = window.CHARTE;
  const $ = id => document.getElementById(id);
  const n1 = v => String(Math.round(v * 10) / 10).replace(".", ",");
  const STATUT = { norme: ["ok", "Cotée par la norme"], usage: ["ambre", "Cotes de dessin"], fabricant: ["neutre", "Encombrement indicatif"] };
  const NIVEAU = { "normalisée": "ok", "complémentaire": "ok", "sur mesure": "attente", "refusée": "ko" };

  function camera(azimut, elevation) {
    const a = azimut * Math.PI / 180, e = elevation * Math.PI / 180;
    const f = [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), -Math.sin(e)];
    const droite = [Math.cos(a), -Math.sin(a), 0], haut = P.cross(droite, f);
    const lumiere = P.unit(P.add(P.add([-f[0] * 0.55, -f[1] * 0.55, -f[2] * 0.55], haut, 0.8), droite, -0.45));
    return { f, droite, haut, lumiere };
  }

  // Volume d'une pièce en image, avec la distance de son centre à chacun de ses raccordements
  function dessin(id, valeurs, azimut, elevation, largeur, hauteur, cotes) {
    const m = P.maillage(), x = C.construire(m, id, valeurs);
    if (x.niveau === "refusée") return { x, svg: "" };
    const cam = camera(azimut, elevation), uv = p => [P.dot(p, cam.droite), -P.dot(p, cam.haut)];
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < m.v.length; i += 3) {
      const [u, v] = uv([m.v[i], m.v[i + 1], m.v[i + 2]]);
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const marge = cotes ? 34 : 6;
    const ech = Math.min((largeur - 2 * marge) / Math.max(0.05, u1 - u0), (hauteur - 2 * marge) / Math.max(0.05, v1 - v0));
    const ox = (largeur - (u1 - u0) * ech) / 2 - u0 * ech, oy = (hauteur - (v1 - v0) * ech) / 2 - v0 * ech;
    const k = 2, r = R3D.rasteriser(m, m.pieces, { cam, ech, ox, oy, largeur, hauteur, k });
    const c = R3D.cadre(r);
    let svg = c ? `<image x="${c.x / k}" y="${c.y / k}" width="${c.l / k}" height="${c.h / k}" href="${R3D.encoder(R3D.image(r, m.pieces, { ech, k, trait: 2 }), r.W, c)}"/>` : "";
    if (cotes) {
      const ecran = p => { const [u, v] = uv(p); return [u * ech + ox, v * ech + oy]; };
      const o = ecran([0, 0, 0]);
      for (const q of x.ports) {
        const [a, b] = ecran(q.pos), l = P.norme(q.pos) * 1000;
        if (l < 1) continue;
        const s = q.section, texte = `${n1(l)} · ${s.d ? "Ø" + s.d : s.a + " x " + s.b}`;
        const dx = a - o[0], dy = b - o[1], n = Math.hypot(dx, dy) || 1;
        const tx = Math.max(52, Math.min(largeur - 52, a + dx / n * 20)), ty = Math.max(12, Math.min(hauteur - 6, b + dy / n * 16));
        svg += `<line x1="${o[0]}" y1="${o[1]}" x2="${a}" y2="${b}" stroke="#c0392b" stroke-width="1" stroke-dasharray="5 3"/><circle cx="${a}" cy="${b}" r="3" fill="#c0392b"/>`
          + `<text x="${tx}" y="${ty}" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1e2220" stroke="#fff" stroke-width="3" paint-order="stroke">${texte}</text>`;
      }
      svg += `<circle cx="${o[0]}" cy="${o[1]}" r="3" fill="#1e2220"/>`;
    }
    return { x, svg };
  }

  /* ------------------------------------------------------------------ fiche */
  // les pièces cintrées se lisent mieux d'en haut
  const angle = id => (id.startsWith("coude") || id === "culotte_rect" ? [0, 62] : id === "bouche_plenum" ? [40, 32] : [215, 35]);
  let choisie = C.PIECES[0].id, valeurs = {}, [az, el] = angle(C.PIECES[0].id);

  function vue() {
    const d = dessin(choisie, valeurs, az, el, 540, 320, true);
    $("vue").innerHTML = d.svg ? `<svg viewBox="0 0 540 320" font-family="Inter,'Segoe UI',Arial,sans-serif">${d.svg}</svg>`
      : `<svg viewBox="0 0 540 320"><text x="270" y="164" font-size="15" text-anchor="middle" fill="#bc3f38">Pièce non réalisable : rien n'est dessiné.</text></svg>`;
  }
  function fiche() {
    const x = C.piece(choisie, valeurs), def = C.PIECES.find(p => p.id === choisie);
    $("nom").innerHTML = `${H.esc(def.nom)} <span class="droite"><span class="badge ${STATUT[def.statut][0]}">${STATUT[def.statut][1]}</span></span>`;
    $("verdict").innerHTML = `<div class="verdict ${NIVEAU[x.niveau]}"><div><div class="v-titre">Pièce ${x.niveau}</div>${x.messages.map(t => `<div class="v-sous">${H.esc(t)}</div>`).join("")}</div></div>`;
    $("cotes").innerHTML = x.cotes.length ? x.cotes.map(([nom, v]) => `<tr><td class="g">${H.esc(nom)}</td><td>${n1(v)}</td></tr>`).join("") : `<tr><td class="g">Aucune cote : pièce refusée.</td></tr>`;
    $("formules").innerHTML = def.formules.map(t => `<li>${H.esc(t)}</li>`).join("") + `<li><b>Source :</b> ${H.esc(def.source)}</li>`;
    vue();
  }
  function reglages() {
    const def = C.PIECES.find(p => p.id === choisie), v = { ...C.defauts(choisie), ...valeurs };
    $("reglages").innerHTML = def.params.map(q => `<div class="champ"><label for="p_${q.id}">${H.esc(q.nom)}${q.unite ? " (" + q.unite + ")" : ""}</label>${q.valeurs
      ? `<select id="p_${q.id}" data-p="${q.id}">${q.valeurs.map(o => `<option${o === v[q.id] ? " selected" : ""} value="${o}">${o}</option>`).join("")}</select>`
      : `<input type="number" id="p_${q.id}" data-p="${q.id}" min="${q.min}" max="${q.max}" step="${q.pas}" value="${v[q.id]}">`}</div>`).join("");
  }
  function choisir(id) {
    choisie = id; valeurs = {}; [az, el] = angle(id);
    document.querySelectorAll(".vignette").forEach(b => b.setAttribute("aria-pressed", b.dataset.id === id));
    reglages(); fiche();
  }
  $("reglages").addEventListener("input", ev => {
    const q = C.PIECES.find(p => p.id === choisie).params.find(x => x.id === ev.target.dataset.p);
    if (!q) return;
    const nombre = !q.valeurs || typeof q.valeurs[0] === "number";
    if (ev.target.value === "") return;
    valeurs[q.id] = nombre ? Number(ev.target.value) : ev.target.value;
    fiche();
  });
  document.querySelectorAll("[data-az]").forEach(b => b.addEventListener("click", () => { [az, el] = b.dataset.az === "piece" ? angle(choisie) : [+b.dataset.az, +b.dataset.el]; vue(); }));

  // Glisser pour tourner
  let prise = null, attente = false;
  $("vue").addEventListener("pointerdown", ev => { prise = { x: ev.clientX, y: ev.clientY, az, el }; $("vue").setPointerCapture(ev.pointerId); });
  $("vue").addEventListener("pointerup", () => { prise = null; });
  $("vue").addEventListener("pointermove", ev => {
    if (!prise) return;
    az = prise.az - (ev.clientX - prise.x) * 0.5;
    el = Math.max(-89.9, Math.min(89.9, prise.el + (ev.clientY - prise.y) * 0.4));
    if (!attente) { attente = true; requestAnimationFrame(() => { attente = false; vue(); }); }
  });

  /* ------------------------------------------------------------------ galerie et règles */
  const familles = [...new Set(C.PIECES.map(p => p.famille))];
  $("galerie").innerHTML = familles.map(f => `<h3 class="famille">${H.esc(f)}</h3><div class="vignettes">${C.PIECES.filter(p => p.famille === f).map(p =>
    `<button type="button" class="vignette" data-id="${p.id}" aria-pressed="false"><img alt="" data-img="${p.id}"><b>${H.esc(p.nom)}</b><span class="badge ${STATUT[p.statut][0]}">${STATUT[p.statut][1]}</span></button>`).join("")}</div>`).join("");
  for (const p of C.PIECES) {
    const d = dessin(p.id, {}, ...angle(p.id), 220, 130, false);
    document.querySelector(`[data-img="${p.id}"]`).src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 130">${d.svg}</svg>`);
  }
  $("galerie").addEventListener("click", ev => { const b = ev.target.closest(".vignette"); if (b) choisir(b.dataset.id); });

  const ORIGINE = { marius: ["ok", "Donnée par toi"], texte: ["neutre", "Tirée d'un texte"], proposee: ["ambre", "À valider"] };
  const sujets = [...new Set(window.REGLES.map(r => r.sujet))];
  $("regles").innerHTML = `<tr><th class="g">N°</th><th class="g">Règle</th><th class="g">Origine</th><th class="g">Source et portée</th></tr>` + sujets.map(s => `<tr class="sujet"><td colspan="4">${H.esc(s)}</td></tr>`
    + window.REGLES.filter(r => r.sujet === s).map(r => `<tr><td class="n">${r.id}</td><td>${H.esc(r.texte)}</td><td><span class="badge ${ORIGINE[r.origine][0]}">${ORIGINE[r.origine][1]}</span></td><td class="src">${H.esc(r.source)}</td></tr>`).join("")).join("");

  H.poserIcones();
  H.initTheme();
  H.initOnglets("calculette_gv_onglet_bible");
  choisir(choisie);
})();

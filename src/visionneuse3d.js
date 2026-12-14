/* Calculette Gaines de ventilation : la vue 3D en plein écran, qu'on tourne, déplace et zoome à la main.
   Mêmes pièces et mêmes couleurs que la vue du tableau (VUE3D.scene), dessinées par la carte graphique
   (WebGL 2) : ombrage identique, arêtes marquées là où la pièce, la profondeur ou l'orientation changent.
   Un clic sur une pièce donne sa fiche (tronçon, nom, cotes), pour la désigner sur une capture. */
(function (racine) {
  "use strict";
  const V = racine.VUE3D, C = racine.CATALOGUE;
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const nb = (x, n = 2) => String(Math.round(x * 10 ** n) / 10 ** n).replace(".", ",");

  /* ------------------------------------------------------------------ programmes graphiques */
  const SOMMETS = `#version 300 es
    in vec3 aPos; in vec3 aNor; in vec3 aCol; in float aClair; in float aId; in float aRef;
    uniform vec3 uDroite, uHaut, uF, uCible; uniform vec2 uEch; uniform float uProf;
    out vec3 vNor; out vec3 vCol; flat out float vClair; flat out float vId; flat out float vRef;
    void main() {
      vec3 p = aPos - uCible;
      gl_Position = vec4(dot(p, uDroite) * uEch.x, dot(p, uHaut) * uEch.y, dot(p, uF) / uProf, 1.0);
      vNor = aNor; vCol = aCol; vClair = aClair; vId = aId; vRef = aRef;
    }`;
  const COULEURS = `#version 300 es
    precision highp float;
    in vec3 vNor; in vec3 vCol; flat in float vClair; flat in float vId; flat in float vRef;
    uniform vec3 uF, uLum; uniform float uChoix;
    layout(location = 0) out vec4 oCouleur; layout(location = 1) out vec4 oPiece; layout(location = 2) out vec4 oNormale;
    void main() {
      vec3 n = normalize(vNor);
      if (dot(n, uF) > 0.0) n = -n;
      float l = max(0.0, dot(n, uLum)), q = vClair + 0.62 * l - (l < 0.25 ? 0.12 : 0.0);
      vec3 c = q >= 0.0 ? vCol + (1.0 - vCol) * q : vCol * (1.0 + q);
      if (abs(vRef - uChoix) < 0.5) c = mix(c, vec3(1.0, 0.82, 0.1), 0.65);
      oCouleur = vec4(c, 1.0);
      oPiece = vec4(mod(vId, 256.0) / 255.0, floor(vId / 256.0) / 255.0, 0.0, 1.0);
      oNormale = vec4(n * 0.5 + 0.5, 1.0);
    }`;
  const ECRAN = `#version 300 es
    void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const ARETES = `#version 300 es
    precision highp float;
    uniform sampler2D tCouleur, tPiece, tNormale, tProf; uniform float uSeuil; uniform int uLarg;
    out vec4 o;
    int piece(ivec2 p) { vec2 c = texelFetch(tPiece, p, 0).rg; return int(c.r * 255.0 + 0.5) + 256 * int(c.g * 255.0 + 0.5); }
    void main() {
      ivec2 p = ivec2(gl_FragCoord.xy), max_ = textureSize(tPiece, 0) - 1;
      int a = piece(p);
      if (a == 0) { o = vec4(0.0); return; }
      float z = texelFetch(tProf, p, 0).r; vec3 n = texelFetch(tNormale, p, 0).rgb * 2.0 - 1.0;
      bool trait = false;
      ivec2 pas[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
      for (int i = 0; i < 4; i++) {
        ivec2 q = clamp(p + pas[i] * uLarg, ivec2(0), max_);
        int b = piece(q); float zq = texelFetch(tProf, q, 0).r;
        if (b != a) { if (z <= zq + 1e-6) trait = true; continue; }
        if (zq - z > uSeuil) trait = true;
        if (i == 0 || i == 2) { vec3 m = texelFetch(tNormale, q, 0).rgb * 2.0 - 1.0; if (dot(n, m) < 0.8) trait = true; }
      }
      vec3 c = texelFetch(tCouleur, p, 0).rgb;
      o = vec4(trait ? c * 0.55 : c, 1.0);
    }`;

  function programme(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  /* ------------------------------------------------------------------ état */
  let dom = null, gl = null, prog = null, progAretes = null, vao = null, tampons = [], cible = null;
  let source = null, sc = null, attente = false;
  const vue = { az: 45, el: 30, ech: 40, c: [0, 0, 0], choix: -1, centre: [0, 0, 0], rayon: 10 };

  function construire() {
    const el = document.createElement("div");
    el.className = "vis3d"; el.hidden = true; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Synoptique 3D en plein écran");
    el.innerHTML = `<div class="vis3d-barre">
        <label class="affichage">Réseaux <select data-v="reseaux"></select></label>
        <label class="affichage">Niveau <select data-v="niveau"></select></label>
        <span class="vis3d-groupe"><button type="button" class="btn sec petit" data-angle="0,90">Dessus</button><button type="button" class="btn sec petit" data-angle="0,0">Face</button><button type="button" class="btn sec petit" data-angle="90,0">Côté</button><button type="button" class="btn sec petit" data-angle="45,30">Axonométrie</button></span>
        <button type="button" class="btn sec petit" data-v="recadrer" data-ico="cadrer">Tout voir</button>
        <label class="coche"><input type="checkbox" data-v="numeros" checked> Numéros</label>
        <label class="coche"><input type="checkbox" data-v="sols" checked> Planchers</label>
        <span class="vis3d-aide">Glisser : tourner. Molette : zoomer. Clic droit ou Maj : déplacer. Clic : fiche de la pièce.</span>
        <button type="button" class="btn petit" data-v="fermer" data-ico="fermer">Fermer</button>
      </div>
      <div class="vis3d-zone"><canvas data-v="fond"></canvas><canvas data-v="scene"></canvas><canvas data-v="dessus"></canvas><div class="vis3d-fiche" hidden></div></div>`;
    document.body.appendChild(el);
    if (racine.CHARTE) racine.CHARTE.poserIcones(el);
    const q = n => el.querySelector(`[data-v="${n}"]`);
    dom = { el, zone: el.querySelector(".vis3d-zone"), fond: q("fond"), scene: q("scene"), dessus: q("dessus"), fiche: el.querySelector(".vis3d-fiche"), reseaux: q("reseaux"), niveau: q("niveau"), numeros: q("numeros"), sols: q("sols") };

    gl = dom.scene.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) return;
    prog = programme(gl, SOMMETS, COULEURS);
    progAretes = programme(gl, ECRAN, ARETES);

    q("fermer").addEventListener("click", fermer);
    q("recadrer").addEventListener("click", () => { cadrer(); demander(); });
    for (const b of el.querySelectorAll("[data-angle]")) b.addEventListener("click", () => {
      const [az, elv] = b.dataset.angle.split(",").map(Number);
      tourner(az, elv, vue.choix >= 0 ? sc.posees[vue.choix].O : null);
      if (vue.choix < 0) cadrer();
      demander();
    });
    for (const c of [dom.numeros, dom.sols]) c.addEventListener("change", demander);
    for (const s of [dom.reseaux, dom.niveau]) s.addEventListener("change", () => {
      source.filtrer(dom.reseaux.value, dom.niveau.value);
      charger(); cadrer(); demander();
    });
    gestes();
    addEventListener("resize", () => { if (!dom.el.hidden) demander(); });
    addEventListener("keydown", e => { if (e.key === "Escape" && !dom.el.hidden) fermer(); });
    document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && !dom.el.hidden && dom.plein) fermer(); });
  }

  /* ------------------------------------------------------------------ la scène dans la carte graphique */
  function charger() {
    sc = source.scene();
    vue.choix = -1; dom.fiche.hidden = true;
    for (const b of tampons) gl.deleteBuffer(b);
    tampons = [];
    if (vao) gl.deleteVertexArray(vao);
    vao = null;
    if (!sc) return;
    const m = sc.m, n = m.p.length * 3;
    const col = new Uint8Array(n * 3), clair = new Float32Array(n), id = new Float32Array(n), ref = new Float32Array(n);
    const teintes = m.pieces.map(p => [1, 3, 5].map(i => parseInt(p.couleur.slice(i, i + 2), 16)));
    for (let t = 0; t < m.p.length; t++) {
      const k = m.p[t], p = m.pieces[k];
      for (let j = 3 * t; j < 3 * t + 3; j++) { col.set(teintes[k], 3 * j); clair[j] = p.clair || 0; id[j] = k + 1; ref[j] = p.ref; }
    }
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const attribut = (nom, donnees, taille, type, normalise) => {
      const b = gl.createBuffer(), loc = gl.getAttribLocation(prog, nom);
      tampons.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, donnees, gl.STATIC_DRAW);
      if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, taille, type, normalise, 0, 0); }
    };
    attribut("aPos", new Float32Array(m.v), 3, gl.FLOAT, false);
    attribut("aNor", new Float32Array(m.n), 3, gl.FLOAT, false);
    attribut("aCol", col, 3, gl.UNSIGNED_BYTE, true);
    attribut("aClair", clair, 1, gl.FLOAT, false);
    attribut("aId", id, 1, gl.FLOAT, false);
    attribut("aRef", ref, 1, gl.FLOAT, false);
    sc.n = n;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < m.v.length; i++) { const k = i % 3; if (m.v[i] < lo[k]) lo[k] = m.v[i]; if (m.v[i] > hi[k]) hi[k] = m.v[i]; }
    vue.centre = lo.map((x, k) => (x + hi[k]) / 2);
    vue.rayon = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 1;
  }

  // Textures de travail à la taille de l'image
  function preparerCible(W, H) {
    if (cible && cible.W === W && cible.H === H) return;
    if (cible) { for (const t of cible.textures) gl.deleteTexture(t); gl.deleteFramebuffer(cible.fb); }
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const texture = (interne, format, type, point) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, interne, W, H, 0, format, type, null);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, point, gl.TEXTURE_2D, t, 0);
      return t;
    };
    const textures = [0, 1, 2].map(i => texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.COLOR_ATTACHMENT0 + i));
    textures.push(texture(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.DEPTH_ATTACHMENT));
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    cible = { W, H, fb, textures };
  }

  /* ------------------------------------------------------------------ dessin */
  const demander = () => { if (!attente) { attente = true; requestAnimationFrame(() => { attente = false; dessiner(); }); } };
  function taille() {
    const w = dom.zone.clientWidth, h = dom.zone.clientHeight, d = racine.devicePixelRatio || 1;
    // image calculée plus fine que l'écran, pour des arêtes nettes sur les captures (16 millions de points au plus)
    const k = Math.min(Math.max(2, d), Math.sqrt(16e6 / Math.max(1, w * h)));
    return { w, h, d, k };
  }
  const prof = () => vue.rayon + Math.hypot(vue.c[0] - vue.centre[0], vue.c[1] - vue.centre[1], vue.c[2] - vue.centre[2]) + 1;
  // Point du monde vers l'écran (pixels de la zone)
  function projeteur(w, h) {
    const cam = V.camera(vue.az, vue.el);
    return p => { const q = add(p, vue.c, -1); return [w / 2 + dot(q, cam.droite) * vue.ech, h / 2 - dot(q, cam.haut) * vue.ech]; };
  }

  function dessiner() {
    if (dom.el.hidden || !gl) return;
    const { w, h, d, k } = taille(), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
    if (dom.scene.width !== W || dom.scene.height !== H) { dom.scene.width = W; dom.scene.height = H; }
    const cam = V.camera(vue.az, vue.el);
    if (sc) {
      preparerCible(W, H);
      gl.bindFramebuffer(gl.FRAMEBUFFER, cible.fb);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
      gl.useProgram(prog);
      const u = n => gl.getUniformLocation(prog, n);
      gl.uniform3fv(u("uDroite"), cam.droite); gl.uniform3fv(u("uHaut"), cam.haut); gl.uniform3fv(u("uF"), cam.f); gl.uniform3fv(u("uLum"), cam.lumiere);
      gl.uniform3fv(u("uCible"), vue.c); gl.uniform2f(u("uEch"), 2 * vue.ech / w, 2 * vue.ech / h); gl.uniform1f(u("uProf"), prof()); gl.uniform1f(u("uChoix"), vue.choix);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, sc.n);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (sc) {
      gl.useProgram(progAretes);
      ["tCouleur", "tPiece", "tNormale", "tProf"].forEach((nom, i) => {
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, cible.textures[i]);
        gl.uniform1i(gl.getUniformLocation(progAretes, nom), i);
      });
      // saut de profondeur marqué à partir de 5 cm, ou de 5 pixels quand on est loin
      gl.uniform1f(gl.getUniformLocation(progAretes, "uSeuil"), Math.max(0.05, 5 / (vue.ech * k)) / (2 * prof()));
      gl.uniform1i(gl.getUniformLocation(progAretes, "uLarg"), Math.max(1, Math.round(k / d)));
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);
    }
    calques(w, h, d);
  }

  // Planchers sous la scène, numéros des tronçons et noms des caissons par-dessus
  function calques(w, h, d) {
    const toiles = [dom.fond, dom.dessus].map(t => {
      if (t.width !== Math.round(w * d) || t.height !== Math.round(h * d)) { t.width = Math.round(w * d); t.height = Math.round(h * d); }
      const g = t.getContext("2d");
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
      return g;
    });
    const [fond, dessus] = toiles, ecran = projeteur(w, h);
    if (!sc) { dessus.fillStyle = "#777"; dessus.font = "15px Inter, Calibri, sans-serif"; dessus.textAlign = "center"; dessus.fillText("Rien à montrer avec ces filtres.", w / 2, h / 2); return; }
    if (dom.sols.checked) for (const sol of sc.sols) {
      const c = sol.coins.map(ecran);
      fond.beginPath(); c.forEach((p, i) => (i ? fond.lineTo(p[0], p[1]) : fond.moveTo(p[0], p[1]))); fond.closePath();
      fond.fillStyle = "rgba(127,138,148,0.05)"; fond.fill();
      fond.setLineDash([8, 5]); fond.strokeStyle = "#9aa3aa"; fond.lineWidth = 1; fond.stroke(); fond.setLineDash([]);
      const g = c.reduce((q, p) => (p[0] < q[0] ? p : q), c[0]);
      fond.fillStyle = "#6b747b"; fond.font = "700 13px Inter, Calibri, sans-serif"; fond.fillText(sol.nom, Math.max(4, g[0]), Math.max(16, g[1] - 6));
    }
    dessus.textAlign = "center"; dessus.textBaseline = "middle"; dessus.lineJoin = "round";
    const prises = [];
    const poser = (p, texte, police, couleur, force) => {
      const [x, y] = ecran(p);
      if (x < 0 || y < 0 || x > w || y > h) return;
      dessus.font = police;
      const l = dessus.measureText(texte).width + 8, b = [x - l / 2, y - 9, x + l / 2, y + 9];
      if (!force && prises.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return;
      prises.push(b);
      dessus.strokeStyle = "#fff"; dessus.lineWidth = 4; dessus.strokeText(texte, x, y);
      dessus.fillStyle = couleur; dessus.fillText(texte, x, y);
    };
    for (const n of sc.noms) poser(n.p, n.texte, "700 13px Inter, Calibri, sans-serif", "#222", true);
    const avant = V.camera(vue.az, vue.el).f;
    for (const c of sc.cotees) {
      if (c.n && c.n[0] * avant[0] + c.n[1] * avant[1] + c.n[2] * avant[2] > -0.05) continue;
      const a = ecran(c.a), b = ecran(c.b);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 34) poser(c.p, c.texte, "600 11px Inter, Calibri, sans-serif", "#1b1b1b");
    }
    if (!dom.numeros.checked) return;
    const choisi = vue.choix >= 0 ? sc.posees[vue.choix].t : null;
    for (const a of [...sc.ancres].sort((x, y) => (y.id === choisi) - (x.id === choisi))) poser(a.p, a.texte, (a.id === choisi ? "700 14px" : "600 12px") + " Inter, Calibri, sans-serif", a.id === choisi ? "#000" : "#22303a");
  }

  /* ------------------------------------------------------------------ caméra */
  function cadrer() {
    if (!sc) return;
    const { w, h } = taille(), cam = V.camera(vue.az, vue.el), v = sc.m.v;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < v.length; i += 3) {
      const a = v[i] * cam.droite[0] + v[i + 1] * cam.droite[1] + v[i + 2] * cam.droite[2];
      const b = v[i] * cam.haut[0] + v[i + 1] * cam.haut[1] + v[i + 2] * cam.haut[2];
      if (a < u0) u0 = a; if (a > u1) u1 = a; if (b < v0) v0 = b; if (b > v1) v1 = b;
    }
    vue.ech = 0.92 * Math.min(w / Math.max(0.5, u1 - u0), h / Math.max(0.5, v1 - v0));
    vue.c = add(add(vue.centre, cam.droite, (u0 + u1) / 2 - dot(vue.centre, cam.droite)), cam.haut, (v0 + v1) / 2 - dot(vue.centre, cam.haut));
  }
  // Nouvelle direction de vue ; le point "pivot" reste à sa place à l'écran
  function tourner(az, el, pivot) {
    const avant = V.camera(vue.az, vue.el);
    vue.az = az; vue.el = Math.max(-90, Math.min(90, el));
    if (!pivot) return;
    const apres = V.camera(vue.az, vue.el), q = add(pivot, vue.c, -1);
    vue.c = add(add(add(pivot, apres.droite, -dot(q, avant.droite)), apres.haut, -dot(q, avant.haut)), apres.f, -dot(q, avant.f));
  }
  function deplacer(dx, dy) {
    const cam = V.camera(vue.az, vue.el);
    vue.c = add(add(vue.c, cam.droite, -dx / vue.ech), cam.haut, dy / vue.ech);
  }
  // Zoom qui garde en place le point sous le curseur
  function zoomer(x, y, facteur) {
    const { w, h } = taille(), cam = V.camera(vue.az, vue.el), avant = vue.ech;
    vue.ech = Math.max(2, Math.min(4000, vue.ech * facteur));
    const k = 1 / avant - 1 / vue.ech;
    vue.c = add(add(vue.c, cam.droite, (x - w / 2) * k), cam.haut, -(y - h / 2) * k);
  }

  /* Pièce sous le point (x, y) de l'écran : un rayon contre tous les triangles */
  function viser(x, y) {
    if (!sc) return null;
    const { w, h } = taille(), cam = V.camera(vue.az, vue.el), v = sc.m.v, f = cam.f;
    const o = add(add(add(vue.c, cam.droite, (x - w / 2) / vue.ech), cam.haut, -(y - h / 2) / vue.ech), f, -2 * prof());
    let best = Infinity, tri = -1;
    for (let t = 0; t < sc.m.p.length; t++) {
      const i = 9 * t;
      const ax = v[i], ay = v[i + 1], az = v[i + 2];
      const e1x = v[i + 3] - ax, e1y = v[i + 4] - ay, e1z = v[i + 5] - az;
      const e2x = v[i + 6] - ax, e2y = v[i + 7] - ay, e2z = v[i + 8] - az;
      const px = f[1] * e2z - f[2] * e2y, py = f[2] * e2x - f[0] * e2z, pz = f[0] * e2y - f[1] * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-12 && det < 1e-12) continue;
      const tx = o[0] - ax, ty = o[1] - ay, tz = o[2] - az, a = (tx * px + ty * py + tz * pz) / det;
      if (a < 0 || a > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, b = (f[0] * qx + f[1] * qy + f[2] * qz) / det;
      if (b < 0 || a + b > 1) continue;
      const d = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (d > 0 && d < best) { best = d; tri = t; }
    }
    return tri < 0 ? null : { point: add(o, f, best), ref: sc.m.pieces[sc.m.p[tri]].ref };
  }

  // Cotes principales d'une pièce posée, en clair
  function cotes(q) {
    if (q.id === "caisson") return q.dimensions || "";
    const p = q.valeurs || {}, l = [];
    if (p.d1 != null) l.push("Ø" + p.d1 + (p.d3 != null ? ", piquage Ø" + p.d3 : p.d2 != null ? " vers Ø" + p.d2 : ""));
    else if (p.A != null) l.push(p.A + "x" + p.B + (p.a != null ? ", départ " + p.a + "x" + p.b : ", piquage Ø" + p.d3));
    else if (p.a1 != null) l.push("départs de " + p.a1 + " et " + p.a2 + ", hauteur " + p.b);
    else if (p.a && p.b) l.push(p.a + "x" + p.b + (p.c != null && p.d != null ? " vers " + p.c + "x" + p.d : p.d2 != null ? " vers Ø" + p.d2 : ""));
    else if (p.d != null) l.push("Ø" + p.d);
    if (p.angle && /coude|flexible/.test(q.id)) l.push(nb(p.angle, 0) + "°");
    if (p.L != null) l.push("longueur " + nb(p.L / 1000) + " m");
    if (p.chute != null) l.push("chute " + nb(p.chute / 1000) + " m");
    return l.join(", ");
  }
  function fiche(ref) {
    vue.choix = ref;
    if (ref < 0) { dom.fiche.hidden = true; return; }
    const q = sc.posees[ref], def = C.PIECES.find(x => x.id === q.id), tronc = q.t ? "Tronçon " + q.t.replace(/^T/, "") : q.nom || "Départ";
    dom.fiche.innerHTML = `<b>${esc(tronc)}</b> · ${esc(def ? def.nom : q.id)}<br><span>${esc([cotes(q), q.niveau].filter(Boolean).join(" · "))} · ${esc(q.id)}</span>` +
      (q.t ? `<button type="button" class="btn sec petit">Voir sur le plan</button>` : "");
    dom.fiche.hidden = false;
    const b = dom.fiche.querySelector("button");
    if (b) b.addEventListener("click", () => { fermer(); source.surTroncon(q.t); });
  }

  /* ------------------------------------------------------------------ souris, stylet, doigts */
  function gestes() {
    const z = dom.dessus, doigts = new Map();
    let geste = null;
    const ici = e => { const r = z.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    z.addEventListener("contextmenu", e => e.preventDefault());
    z.addEventListener("pointerdown", e => {
      e.preventDefault();
      z.setPointerCapture(e.pointerId);
      doigts.set(e.pointerId, ici(e));
      const [x, y] = ici(e), deplace = e.button !== 0 || e.shiftKey || e.ctrlKey;
      const sous = deplace ? null : viser(x, y);
      geste = { x, y, x0: x, y0: y, deplace, bouge: false, pivot: sous ? sous.point : null, ref: sous ? sous.ref : -1, clic: e.button === 0 };
    });
    z.addEventListener("pointermove", e => {
      if (!doigts.has(e.pointerId) || !geste) return;
      const p = ici(e);
      if (doigts.size === 2) {   // deux doigts : pincer pour zoomer, glisser pour déplacer
        const autre = [...doigts].find(([id]) => id !== e.pointerId)[1], avant = doigts.get(e.pointerId);
        const d0 = Math.hypot(avant[0] - autre[0], avant[1] - autre[1]), d1 = Math.hypot(p[0] - autre[0], p[1] - autre[1]);
        zoomer((p[0] + autre[0]) / 2, (p[1] + autre[1]) / 2, d1 / Math.max(1, d0));
        deplacer((p[0] - avant[0]) / 2, (p[1] - avant[1]) / 2);
        geste.bouge = true;
      } else {
        const dx = p[0] - geste.x, dy = p[1] - geste.y;
        if (!geste.bouge && Math.hypot(p[0] - geste.x0, p[1] - geste.y0) < 4) return;
        geste.bouge = true;
        if (geste.deplace) deplacer(dx, dy);
        else tourner(vue.az - dx * 0.35, vue.el + dy * 0.35, geste.pivot || vue.c);
        geste.x = p[0]; geste.y = p[1];
      }
      doigts.set(e.pointerId, p);
      demander();
    });
    const fin = e => {
      doigts.delete(e.pointerId);
      if (geste && !geste.bouge && geste.clic && e.type === "pointerup") { fiche(geste.ref); demander(); }
      if (!doigts.size) geste = null;
    };
    z.addEventListener("pointerup", fin);
    z.addEventListener("pointercancel", fin);
    z.addEventListener("wheel", e => {
      e.preventDefault();
      const [x, y] = ici(e);
      zoomer(x, y, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)));
      demander();
    }, { passive: false });
  }

  /* ------------------------------------------------------------------ ouverture */
  /* s : { scene() (VUE3D.scene), listes: { reseaux, niveau } (les listes de la page), filtrer(reseaux, niveau),
     ferme(), surTroncon(id), azimut ("auto" ou degrés) }. Rend faux si le navigateur n'a pas WebGL 2. */
  function ouvrir(s) {
    if (!dom) construire();
    if (!gl) return false;
    source = s;
    for (const [sel, de] of [[dom.reseaux, s.listes.reseaux], [dom.niveau, s.listes.niveau]]) { sel.innerHTML = de.innerHTML; sel.value = de.value; }
    dom.el.hidden = false;
    document.body.style.overflow = "hidden";
    dom.plein = false;
    const plein = dom.el.requestFullscreen && dom.el.requestFullscreen();
    if (plein) plein.then(() => { dom.plein = true; cadrer(); demander(); }).catch(() => {});
    charger();
    vue.az = typeof s.azimut === "number" ? s.azimut : 45; vue.el = 30;
    cadrer(); demander();
    return true;
  }
  function fermer() {
    if (dom.el.hidden) return;
    dom.el.hidden = true;
    document.body.style.overflow = "";
    if (document.fullscreenElement) document.exitFullscreen();
    if (source && source.ferme) source.ferme();
  }

  // etat() et viser() servent aux essais
  racine.VISIONNEUSE3D = { ouvrir, fermer: () => dom && fermer(), etat: () => ({ ...vue, pieces: sc ? sc.posees.length : 0 }), viser };
})(typeof window !== "undefined" ? window : this);

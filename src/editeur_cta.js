/* Calculette Gaines de ventilation : l'éditeur de CTA. À gauche le profil, dessiné à la souris sur une grille ;
   à droite le volume en 3D, qu'on tourne et sur les faces duquel on pose les piquages. La géométrie est celle
   de src/cta.js. Global EDITEUR_CTA. */
(function () {
  "use strict";
  const K = window.CTA;
  const NX = 16, NZ = 9, PX = 20;   // grille du profil : cases et pixels par case
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const produit = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const scal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const unite = a => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  const rvb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  /* o : { cta (modifié en place), reseaux: [{ id, nom, couleur, depart: [x,y,z] | null, taille: texte }], change() } */
  function monter(corps, o) {
    const cta = o.cta, vue = { az: -55, el: 28, actif: o.reseaux.length ? o.reseaux[0].id : null };
    cta.branches = cta.branches || {};
    // un volume jamais dessiné : un profil de départ, à modifier
    const deja = K.lire(cta);
    cta.profil = deja ? deja.profil.slice() : K.rectangle(8, 4).map(s => { const [i, k] = s.split(",").map(Number); return (i + 4) + "," + (k + 1); });
    cta.profondeur = deja ? deja.profondeur : 1000;
    cta.tour = deja ? deja.tour : 0;
    for (const k of ["longueur", "largeur", "hauteur"]) delete cta[k];
    const modele = () => K.lire(cta);

    corps.innerHTML = `<div class="cta-ed">
      <div class="cta-profil">
        <span class="intitule">Profil vu de face : glisser pour dessiner, partir d'une case pleine pour effacer</span>
        <canvas class="cta-grille" width="${NX * PX + 1}" height="${NZ * PX + 1}" aria-label="Profil de la CTA"></canvas>
        <label class="cta-curseur">Profondeur <input type="range" min="500" max="2500" step="250" value="${cta.profondeur}"><b></b></label>
        <button type="button" class="btn sec petit" data-tour data-ico="echange">Pivoter sur le plan</button>
      </div>
      <div class="cta-volume">
        <canvas class="cta-3d" aria-label="CTA en trois dimensions : choisir un réseau puis cliquer une face"></canvas>
        <div class="cta-noms"></div>
        <span class="cta-mode">Choisir un réseau ci-dessous, puis cliquer une face. Glisser dans le vide pour tourner, glisser un piquage pour le déplacer. Les flèches montrent où part chaque gaine tracée.</span>
      </div></div>
      <div class="cta-liste"></div>`;
    const grille = corps.querySelector(".cta-grille"), toile = corps.querySelector(".cta-3d"), noms = corps.querySelector(".cta-noms"), liste = corps.querySelector(".cta-liste");
    const curseur = corps.querySelector("input[type=range]"), lu = corps.querySelector(".cta-curseur b");

    /* ---------------- le profil */
    const g2 = grille.getContext("2d");
    function dessinerGrille() {
      const css = getComputedStyle(document.documentElement), S = new Set(cta.profil);
      g2.clearRect(0, 0, grille.width, grille.height);
      for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) {
        if (!S.has(i + "," + k)) continue;
        g2.fillStyle = "#98a4ac"; g2.fillRect(i * PX, (NZ - 1 - k) * PX, PX, PX);
      }
      g2.strokeStyle = css.getPropertyValue("--ligne").trim() || "#d9d6cc"; g2.lineWidth = 1; g2.beginPath();
      for (let i = 0; i <= NX; i++) { g2.moveTo(i * PX + 0.5, 0); g2.lineTo(i * PX + 0.5, NZ * PX); }
      for (let k = 0; k <= NZ; k++) { g2.moveTo(0, k * PX + 0.5); g2.lineTo(NX * PX, k * PX + 0.5); }
      g2.stroke();
      lu.textContent = (cta.profondeur / 1000).toLocaleString("fr-FR", { minimumFractionDigits: 2 }) + " m";
    }
    let pinceau = null;
    const caseSous = e => {
      const r = grille.getBoundingClientRect(), i = Math.floor((e.clientX - r.left) * grille.width / r.width / PX), k = NZ - 1 - Math.floor((e.clientY - r.top) * grille.height / r.height / PX);
      return i >= 0 && i < NX && k >= 0 && k < NZ ? i + "," + k : null;
    };
    const peindre = c => {
      if (!c) return;
      const S = new Set(cta.profil);
      if (pinceau.efface) { if (S.size > 1) S.delete(c); } else S.add(c);
      cta.profil = [...S]; dessinerGrille(); dessiner3d();
    };
    grille.addEventListener("pointerdown", e => { const c = caseSous(e); if (!c) return; grille.setPointerCapture(e.pointerId); pinceau = { efface: cta.profil.includes(c) }; peindre(c); });
    grille.addEventListener("pointermove", e => { if (pinceau) peindre(caseSous(e)); });
    grille.addEventListener("pointerup", () => { if (pinceau) { pinceau = null; ranger(); liste_(); o.change(); } });
    curseur.addEventListener("input", () => { cta.profondeur = Number(curseur.value); dessinerGrille(); dessiner3d(); });
    curseur.addEventListener("change", () => { ranger(); liste_(); o.change(); });
    corps.querySelector("[data-tour]").addEventListener("click", () => { cta.tour = (cta.tour + 90) % 360; dessiner3d(); liste_(); o.change(); });
    // après un changement de volume, les piquages posés restent sur une face existante
    function ranger() {
      const c = modele();
      for (const b of Object.values(cta.branches)) {
        if (!b.face || !b.pos) continue;
        const q = K.surFace(c, b.face, b.pos);
        if (q) b.pos = q; else b.pos = K.milieu(c, b.face);
      }
      dessiner3d();
    }

    /* ---------------- la vue 3D */
    const gl = toile.getContext("webgl", { antialias: true, preserveDrawingBuffer: true });
    let prog, tampon;
    if (gl) {
      const ombre = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      prog = gl.createProgram();
      gl.attachShader(prog, ombre(gl.VERTEX_SHADER, "attribute vec3 p; attribute vec3 c; uniform vec3 r, u, f; uniform vec2 e; uniform float d; varying vec3 v; void main() { v = c; gl_Position = vec4(dot(p, r) * e.x, dot(p, u) * e.y, dot(p, f) * d, 1.0); }"));
      gl.attachShader(prog, ombre(gl.FRAGMENT_SHADER, "precision mediump float; varying vec3 v; void main() { gl_FragColor = vec4(v, 1.0); }"));
      gl.linkProgram(prog);
      tampon = gl.createBuffer();
    }
    let cam = null;
    function camera() {
      const a = vue.az * Math.PI / 180, h = vue.el * Math.PI / 180;
      const f = [-Math.cos(h) * Math.sin(a), Math.cos(h) * Math.cos(a), -Math.sin(h)], r = unite(produit(f, [0, 0, 1])), u = produit(r, f);
      return { f, r, u };
    }
    // taille en mm d'un piquage à l'écran : la sienne, sinon une taille moyenne
    const taille = b => (b.forme === "circulaire" && b.d > 0 ? { rond: true, l: b.d, h: b.d } : b.forme === "rectangulaire" && b.l > 0 && b.h > 0 ? { rond: false, l: b.l, h: b.h } : { rond: b.forme !== "rectangulaire", l: 350, h: 350 });
    // repère d'une face, dans la CTA : largeur horizontale quand c'est possible
    const axes = face => (face[0] === "x" ? [[0, 1, 0], [0, 0, 1]] : face[0] === "y" ? [[1, 0, 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0]]);
    function piquagesPoses() {
      const c = modele(), deps = {};
      for (const x of o.reseaux) deps[x.id] = x.depart;
      return { c, q: K.piquages(c, deps) };
    }

    function dessiner3d() {
      if (!gl) return;
      const c = modele(), { q } = piquagesPoses(), o0 = K.centre(c);
      const lignes = [], tri = [];
      const vers = p => K.tourner([p[0] - o0[0], p[1], p[2] - o0[2]], c.tour);
      const lumiere = unite([0.35, -0.55, 0.75]);
      const teinte = (col, n) => col.map(x => Math.min(1, x * (0.62 + 0.45 * Math.max(0, scal(n, lumiere)))));
      const triangle = (a, b, d, col) => { for (const p of [a, b, d]) tri.push(...p, ...col); };
      const quad = (a, b, d, e, col) => { triangle(a, b, d, col); triangle(a, d, e, col); };
      const trait = (a, b, col) => lignes.push(...a, ...col, ...b, ...col);
      const P = c.profondeur / 2, gris = [0.80, 0.83, 0.85], noir = [0.30, 0.34, 0.37];
      for (const s of K.cotes(c)) {
        const n = K.normale(c, s.face), x = s.face[0] === "x";
        const pt = (a, y) => vers(x ? [s.plan, y, a] : [a, y, s.plan]);
        const a = pt(s.a0, -P), b = pt(s.a1, -P), d = pt(s.a1, P), e = pt(s.a0, P);
        quad(a, b, d, e, teinte(gris, n));
        for (const [u, v] of [[a, b], [b, d], [d, e], [e, a]]) trait(u, v, noir);
      }
      for (const face of ["y-", "y+"]) {
        const n = K.normale(c, face), y = face === "y+" ? P : -P;
        for (const p of K.paves(c)) quad(vers([p.x0, y, p.z0]), vers([p.x1, y, p.z0]), vers([p.x1, y, p.z1]), vers([p.x0, y, p.z1]), teinte(gris, n));
      }
      // les piquages : une manchette qui sort de la face
      for (const x of o.reseaux) {
        const k = q[x.id], b = cta.branches[x.id] || {}, t = taille(b), [u, v] = axes(k.face).map(w => K.tourner(w, c.tour)), n = K.normale(c, k.face);
        const base = vers(k.pos), saillie = vue.actif === x.id ? 260 : 180, col = rvb(x.couleur), N = t.rond ? 24 : 4;
        const tour = i => { const a = t.rond ? 2 * Math.PI * i / N : Math.PI / 4 + i * Math.PI / 2, s = t.rond ? 1 : Math.SQRT2; return plus(plus(base, u, Math.cos(a) * t.l / 2 * s), v, Math.sin(a) * t.h / 2 * s); };
        for (let i = 0; i < N; i++) {
          const a = tour(i), bb = tour(i + 1), a2 = plus(a, n, saillie), b2 = plus(bb, n, saillie);
          const m = unite(plus(plus(a, bb), base, -2));
          quad(a, bb, b2, a2, teinte(col, m));
          triangle(plus(base, n, saillie), a2, b2, teinte(col.map(z => z * (x.id === vue.actif ? 1.15 : 0.9)), n));
          trait(a2, b2, x.id === vue.actif ? [0.1, 0.1, 0.1] : noir); trait(a, bb, noir);
        }
      }
      // les flèches : où part chaque gaine tracée
      const B = K.boite(c), rayon = Math.hypot(B.x1 - B.x0, B.z1 - B.z0, B.P) / 2;
      for (const x of o.reseaux) {
        if (!x.depart) continue;
        const d = unite(x.depart), col = rvb(x.couleur), cote = unite(Math.abs(d[2]) > 0.9 ? [1, 0, 0] : produit(d, [0, 0, 1]));
        const a = plus([0, 0, 0], d, rayon + 250), b = plus(a, d, 450);
        for (let i = -2; i <= 2; i++) trait(plus(a, cote, i * 6), plus(b, cote, i * 6), col);
        triangle(plus(b, d, 180), plus(b, cote, 90), plus(b, cote, -90), col);
      }
      const dpr = window.devicePixelRatio || 1, W = toile.clientWidth, H = toile.clientHeight;
      if (toile.width !== Math.round(W * dpr)) { toile.width = Math.round(W * dpr); toile.height = Math.round(H * dpr); }
      const k = camera(), ech = Math.min(W, H * 1.35) / (2 * (rayon + 800)) * 1.05;
      cam = { ...k, ech, W, H, rayon };
      gl.viewport(0, 0, toile.width, toile.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
      const loc = n => gl.getUniformLocation(prog, n);
      gl.uniform3fv(loc("r"), k.r); gl.uniform3fv(loc("u"), k.u); gl.uniform3fv(loc("f"), k.f);
      gl.uniform2f(loc("e"), 2 * ech / W, 2 * ech / H); gl.uniform1f(loc("d"), 1 / 20000);
      const lot = (data, mode) => {
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
        for (const [n, dec] of [["p", 0], ["c", 12]]) { const a = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, dec); }
        gl.drawArrays(mode, 0, data.length / 6);
      };
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1); lot(tri, gl.TRIANGLES); gl.disable(gl.POLYGON_OFFSET_FILL);
      lot(lignes, gl.LINES);
      // noms des piquages, posés sur la vue quand leur face est visible
      noms.innerHTML = o.reseaux.map(x => {
        const k2 = q[x.id], n = K.normale(c, k2.face);
        if (scal(n, k.f) > -0.05) return "";
        const [px, py] = ecran(plus(vers(k2.pos), n, 300));
        return `<span style="left:${px}px;top:${py}px;border-color:${x.couleur}">${esc(x.nom)}</span>`;
      }).join("");
    }
    const ecran = p => [cam.W / 2 + scal(p, cam.r) * cam.ech, cam.H / 2 - scal(p, cam.u) * cam.ech];

    /* Ce qui est sous la souris : la face la plus proche et le point visé, en coordonnées de la CTA */
    function viser(e) {
      const r = toile.getBoundingClientRect(), sx = (e.clientX - r.left - cam.W / 2) / cam.ech, sy = -(e.clientY - r.top - cam.H / 2) / cam.ech;
      const c = modele(), o0 = K.centre(c), depart = plus(plus(plus([0, 0, 0], cam.r, sx), cam.u, sy), cam.f, -20000);
      const O = plus(K.tourner(depart, -c.tour), [o0[0], 0, o0[2]]), D = K.tourner(cam.f, -c.tour);
      let mieux = null;
      const essai = (face, axe, plan, dedans) => {
        if (scal(K.normaleLocale(face), D) >= -1e-6) return;
        const t = (plan - O[axe]) / D[axe];
        if (!(t > 0) || (mieux && t >= mieux.t)) return;
        const p = plus(O, D, t);
        if (dedans(p)) mieux = { t, face, pos: p };
      };
      const P = c.profondeur / 2;
      essai("y-", 1, -P, p => K.remplie(c, p[0], p[2]));
      essai("y+", 1, P, p => K.remplie(c, p[0], p[2]));
      for (const s of K.cotes(c)) essai(s.face, s.face[0] === "x" ? 0 : 2, s.plan, p => Math.abs(p[1]) <= P && p[s.face[0] === "x" ? 2 : 0] >= s.a0 && p[s.face[0] === "x" ? 2 : 0] <= s.a1);
      return mieux;
    }
    // le piquage sous la souris, s'il y en a un (sa manchette est visée près de son centre à l'écran)
    function piquageSous(e) {
      const r = toile.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, { c, q } = piquagesPoses(), o0 = K.centre(c);
      let mieux = null;
      for (const res of o.reseaux) {
        const k = q[res.id], n = K.normale(c, k.face);
        if (scal(n, cam.f) > -0.05) continue;
        const t = taille(cta.branches[res.id] || {}), [px, py] = ecran(plus(K.tourner([k.pos[0] - o0[0], k.pos[1], k.pos[2] - o0[2]], c.tour), n, 180));
        const d = Math.hypot(px - x, py - y);
        if (d < Math.max(12, Math.max(t.l, t.h) / 2 * cam.ech) && (!mieux || d < mieux.d)) mieux = { d, id: res.id };
      }
      return mieux && mieux.id;
    }
    function poser(id, e) {
      const t = viser(e);
      if (!t) return false;
      const c = modele(), b = cta.branches[id] = cta.branches[id] || {}, s = taille(b), pas = 125;
      const q = t.pos.map(v => Math.round(v / pas) * pas);
      b.face = t.face; b.pos = K.surFace(c, t.face, q, Math.min(s.l, s.h) / 2) || t.pos;
      dessiner3d();
      return true;
    }
    let geste = null;
    toile.addEventListener("pointerdown", e => {
      toile.setPointerCapture(e.pointerId);
      const id = piquageSous(e);
      if (id) { vue.actif = id; liste_(); dessiner3d(); }
      geste = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, piquage: id, bouge: false };
    });
    toile.addEventListener("pointermove", e => {
      if (!geste) return;
      if (Math.hypot(e.clientX - geste.x0, e.clientY - geste.y0) > 4) geste.bouge = true;
      if (!geste.bouge) return;
      if (geste.piquage) poser(geste.piquage, e);
      else { vue.az += (e.clientX - geste.x) * 0.5; vue.el = Math.max(-89, Math.min(89, vue.el + (e.clientY - geste.y) * 0.4)); dessiner3d(); }
      geste.x = e.clientX; geste.y = e.clientY;
    });
    toile.addEventListener("pointerup", e => {
      if (!geste) return;
      const fait = geste.bouge ? !!geste.piquage : !geste.piquage && vue.actif && poser(vue.actif, e);
      // posé : on passe au réseau suivant qui ne l'est pas
      if (fait && !geste.bouge) { const suivant = o.reseaux.find(x => !(cta.branches[x.id] || {}).face); if (suivant) vue.actif = suivant.id; }
      geste = null;
      if (fait) { liste_(); dessiner3d(); o.change(); }
    });

    /* ---------------- un piquage par ligne */
    function liste_() {
      const { q } = piquagesPoses();
      const nombre = (r, k, v, aide, nom) => `<input type="number" min="0" step="${k === "piegePa" ? 5 : 25}" data-r="${r}" data-k="${k}" value="${v > 0 || (k === "piegePa" && v === 0) ? v : ""}" placeholder="${aide}" aria-label="${esc(nom)}">`;
      liste.innerHTML = o.reseaux.map(x => {
        const b = cta.branches[x.id] || {}, k = q[x.id], f = b.forme || "";
        return `<div class="cta-ligne${vue.actif === x.id ? " actif" : ""}"><button type="button" data-choix="${x.id}"><i style="background:${x.couleur}"></i>${esc(x.nom)}</button>` +
          `<span class="cta-face-nom">${k.pose ? K.FACES[k.face] : "à poser"}</span>` +
          `<select data-r="${x.id}" data-k="forme" aria-label="${esc(x.nom)} : forme"><option value="">Comme le réseau</option><option value="circulaire"${f === "circulaire" ? " selected" : ""}>Rond</option><option value="rectangulaire"${f === "rectangulaire" ? " selected" : ""}>Rectangulaire</option></select>` +
          `<span class="cta-dims">${f === "circulaire" ? "Ø " + nombre(x.id, "d", b.d, "Ø", x.nom + " : diamètre") : f === "rectangulaire" ? nombre(x.id, "l", b.l, "largeur", x.nom + " : largeur") + " x " + nombre(x.id, "h", b.h, "hauteur", x.nom + " : hauteur") : `<span class="vide">${esc(x.taille || "")}</span>`}</span>` +
          `<span class="cta-pa">Piège à son ${nombre(x.id, "piegePa", b.piegePa, "Pa", x.nom + " : perte du piège à son")} Pa</span></div>`;
      }).join("");
      liste.querySelectorAll("[data-choix]").forEach(bt => bt.addEventListener("click", () => { vue.actif = bt.dataset.choix; liste_(); dessiner3d(); }));
      liste.querySelectorAll("[data-r]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
        const b = cta.branches[inp.dataset.r] = cta.branches[inp.dataset.r] || {}, k = inp.dataset.k;
        if (inp.value === "") delete b[k]; else b[k] = k === "forme" ? inp.value : Math.max(0, Number(inp.value) || 0);
        if (k === "forme") liste_();
        dessiner3d(); o.change();
      }));
    }

    dessinerGrille(); liste_();
    requestAnimationFrame(dessiner3d);
    return { redessiner: dessiner3d, etat: () => ({ ...vue, piquages: piquagesPoses().q }) };
  }

  window.EDITEUR_CTA = { monter };
})();

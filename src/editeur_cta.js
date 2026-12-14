/* Calculette Gaines de ventilation : l'éditeur de CTA. À gauche le profil vu de face, tracé aux cotes : un clic
   pose le départ, la souris donne la direction, la longueur se tape en mm et Entrée trace le trait, jusqu'à
   refermer le contour ; puis la profondeur. À droite le volume en 3D, qu'on tourne et sur les faces duquel on
   pose les piquages. La géométrie est celle de src/cta.js. Global EDITEUR_CTA. */
(function () {
  "use strict";
  const K = window.CTA;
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
    const modele = () => K.lire(cta);

    corps.innerHTML = `<div class="cta-ed">
      <div class="cta-profil">
        <span class="intitule">Profil vu de face, tracé aux cotes en millimètres</span>
        <div class="cta-plan">
          <svg tabindex="0" role="application" aria-label="Plan du profil de la CTA"></svg>
          <span class="cta-saisie" hidden><input type="text" inputmode="numeric" autocomplete="off" aria-label="Longueur du trait en millimètres"> mm</span>
        </div>
        <span class="cta-aide" role="status"></span>
        <div class="cta-boutons">
          <button type="button" class="btn sec petit" data-annuler>Annuler le dernier trait</button>
          <button type="button" class="btn sec petit" data-fermer>Fermer le contour</button>
          <button type="button" class="btn sec petit" data-retracer>Retracer le profil</button>
          <button type="button" class="btn sec petit" data-garder>Garder l'ancien profil</button>
        </div>
        <div class="cta-boutons">
          <label class="cta-prof">Profondeur <input type="number" min="100" max="30000" step="10" placeholder="1000" value="${Number(cta.profondeur) || (modele() ? modele().profondeur : "")}"> mm</label>
          <button type="button" class="btn sec petit" data-tour data-ico="echange">Pivoter sur le plan</button>
        </div>
      </div>
      <div class="cta-volume">
        <canvas class="cta-3d" aria-label="CTA en trois dimensions : choisir un réseau puis cliquer une face"></canvas>
        <div class="cta-noms"></div>
        <span class="cta-mode">Choisir un réseau ci-dessous, puis cliquer une face. Glisser dans le vide pour tourner, glisser un piquage pour le déplacer. Les flèches montrent où part chaque gaine tracée.</span>
      </div></div>
      <div class="cta-liste"></div>`;
    const toile = corps.querySelector(".cta-3d"), noms = corps.querySelector(".cta-noms"), liste = corps.querySelector(".cta-liste");
    const plan = corps.querySelector(".cta-plan svg"), saisie = corps.querySelector(".cta-saisie"), champ = saisie.querySelector("input"), aide = corps.querySelector(".cta-aide");
    const prof = corps.querySelector(".cta-prof input");
    const bouton = nom => corps.querySelector(`[data-${nom}]`);

    /* ---------------- le profil */
    // trace : null quand le contour est fermé, sinon les sommets déjà posés (le premier est le départ)
    let trace = modele() ? null : [], dir = "d", souris = null, message = "", cadre = null;
    const dim = () => ({ w: plan.clientWidth || 440, h: plan.clientHeight || 340 });
    const ecranPlan = p => { const { w, h } = dim(); return [w / 2 + (p[0] - cadre.x) * cadre.s, h / 2 - (p[1] - cadre.z) * cadre.s]; };
    const planEcran = (x, y) => { const { w, h } = dim(); return [cadre.x + (x - w / 2) / cadre.s, cadre.z - (y - h / 2) / cadre.s]; };
    // les traits montrés : ceux qu'on trace, sinon ceux du contour
    function sommets() {
      if (trace) return trace;
      const c = modele();
      return c && c.contour ? c.contour : [];
    }
    // cadre la vue sur les points ; au moins 3 m de large, de la place pour les cotes
    function cadrer(force) {
      const { w, h } = dim(), c = !trace && modele(), b = c && K.boite(c);
      const pts = b ? [[b.x0, b.z0], [b.x1, b.z1]] : sommets();
      if (!pts.length) { cadre = { x: 0, z: 0, s: Math.min(w / 4000, h / 3000) }; return; }
      if (!force && cadre && pts.every(p => { const [x, y] = ecranPlan(p); return x > 45 && x < w - 45 && y > 45 && y < h - 45; })) return;
      const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      const large = c ? Math.max(x1 - x0, 500) : Math.max((x1 - x0) * 1.5, 3000), haut = c ? Math.max(z1 - z0, 400) : Math.max((z1 - z0) * 1.5, 2200);
      cadre = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, s: Math.min((w - 110) / large, (h - 100) / haut) };
    }
    // longueur qui amène à l'aplomb du départ dans la direction montrée, ou 0
    function aplomb() {
      if (!trace || trace.length < 2) return 0;
      const v = K.DIRS[dir], S = trace[0], P = trace[trace.length - 1], l = (S[0] - P[0]) * v[0] + (S[1] - P[1]) * v[1];
      return l >= K.LONG_MIN ? l : 0;
    }
    const tapee = () => (champ.value.trim() === "" ? null : Number(champ.value.trim().replace(",", ".")));
    function dessinerPlan() {
      if (!cadre) cadrer(true);
      const { w, h } = dim(), s = [], pts = sommets(), t = 12, f = v => Math.round(v * 10) / 10;
      plan.setAttribute("viewBox", `0 0 ${w} ${h}`);
      // quadrillage de 500 mm, pour juger les proportions
      const [gx0, gz1] = planEcran(0, 0), [gx1, gz0] = planEcran(w, h);
      let d = "";
      if (cadre.s * 500 > 8) {
        for (let x = Math.ceil(gx0 / 500) * 500; x <= gx1; x += 500) d += `M${f(ecranPlan([x, 0])[0])} 0V${h}`;
        for (let z = Math.ceil(gz0 / 500) * 500; z <= gz1; z += 500) d += `M0 ${f(ecranPlan([0, z])[1])}H${w}`;
      }
      s.push(`<path class="grille" d="${d}"/>`);
      const c = modele();
      if (!trace && c) for (const p of c.paves) { const [x0, y0] = ecranPlan([p.x0, p.z1]), [x1, y1] = ecranPlan([p.x1, p.z0]); s.push(`<rect class="plein" x="${f(x0)}" y="${f(y0)}" width="${f(x1 - x0)}" height="${f(y1 - y0)}"/>`); }
      // les traits et leurs cotes, vers l'extérieur du contour
      const ferme = !trace, n = ferme ? pts.length : pts.length - 1, sens = pts.length > 2 && K.aire(pts) < 0 ? -1 : 1;
      if (ferme && c && !c.contour) for (const q of K.cotes(c)) {
        const a = q.face[0] === "x" ? [q.plan, q.a0] : [q.a0, q.plan], b = q.face[0] === "x" ? [q.plan, q.a1] : [q.a1, q.plan], [ax, ay] = ecranPlan(a), [bx, by] = ecranPlan(b);
        s.push(`<line class="trait" x1="${f(ax)}" y1="${f(ay)}" x2="${f(bx)}" y2="${f(by)}"/>`);
      }
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length], [ax, ay] = ecranPlan(a), [bx, by] = ecranPlan(b), nm = K.dehors(pts, i, sens);
        s.push(`<line class="trait" x1="${f(ax)}" y1="${f(ay)}" x2="${f(bx)}" y2="${f(by)}"/>`);
        s.push(K.svgCote([ax, ay], [bx, by], [nm[0], -nm[1]], String(Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])), 14, t));
      }
      let bulle = false;
      if (trace && trace.length) {
        const S = trace[0], P = trace[trace.length - 1], [sx, sy] = ecranPlan(S), [px, py] = ecranPlan(P), v = K.DIRS[dir];
        if (trace.length > 1) s.push(`<path class="aplomb" d="M${f(sx)} 0V${h}M0 ${f(sy)}H${w}"/>`);
        // le trait en cours : la longueur tapée, sinon l'aplomb du départ, sinon jusqu'à la souris
        const lu = tapee(), al = aplomb(), vise = souris ? Math.max(0, Math.round(((souris[0] - P[0]) * v[0] + (souris[1] - P[1]) * v[1]) / 10) * 10) : 0;
        const L = lu != null ? lu : al && (!vise || Math.abs(vise - al) * cadre.s < 14) ? al : vise || 600;
        const essai = K.trait(trace, dir, L), [qx, qy] = ecranPlan([P[0] + v[0] * L, P[1] + v[1] * L]);
        if (L > 0) s.push(`<line class="vise${lu != null && essai.erreur ? " refus" : ""}" x1="${f(px)}" y1="${f(py)}" x2="${f(qx)}" y2="${f(qy)}"/><circle class="bout" cx="${f(qx)}" cy="${f(qy)}" r="3"/>`);
        s.push(`<circle class="depart" cx="${f(sx)}" cy="${f(sy)}" r="6"/><circle class="plume" cx="${f(px)}" cy="${f(py)}" r="4"/>`);
        champ.placeholder = al ? String(al) : "longueur";
        const mx = Math.max(52, Math.min(w - 52, (px + qx) / 2 + (v[0] ? 0 : 52))), my = Math.max(16, Math.min(h - 16, (py + qy) / 2 + (v[1] ? 0 : 22)));
        saisie.style.left = mx + "px"; saisie.style.top = my + "px";
        bulle = true;
      }
      saisie.hidden = !bulle;
      plan.innerHTML = s.join("");
      // les boutons et la consigne suivent l'état du tracé
      const ancien = !!modele();
      bouton("annuler").hidden = !(trace ? trace.length : c && c.contour);
      bouton("fermer").hidden = !(trace && trace.length > 2);
      bouton("retracer").hidden = !!trace;
      bouton("garder").hidden = !(trace && ancien);
      const fleches = { d: "vers la droite", g: "vers la gauche", h: "vers le haut", b: "vers le bas" };
      aide.classList.toggle("refus", !!message);
      aide.textContent = message || (!trace ? (c.contour ? "Contour fermé. Indiquer la profondeur, puis poser les piquages sur la vue 3D." : "Ancien profil en plusieurs morceaux : le retracer pour le modifier.")
        : !trace.length ? "Cliquer pour poser le point de départ."
          : `Montrer la direction à la souris (${fleches[dir]}), taper la longueur en mm, puis Entrée.` + (aplomb() ? " Entrée sans rien taper : jusqu'à l'aplomb du départ." : ""));
    }
    // le clavier reste au plan tant qu'on trace (Entrée, retour arrière, Échap)
    const dansLeChamp = () => { if (!saisie.hidden) champ.focus({ preventScroll: true }); else if (trace) plan.focus({ preventScroll: true }); };
    function redessiner(recadrer) { cadrer(recadrer); dessinerPlan(); dansLeChamp(); }
    // le contour vient d'être refermé : il remplace l'ancien volume, les piquages gardent leur place relative
    function adopter(pts) {
      const l = K.simplifier(pts), erreur = K.controler(l);
      if (erreur) { message = erreur; return redessiner(); }
      const avant = modele(), contour = K.normaliser(l);
      if (avant) {
        const b = K.boite(avant);
        for (const br of Object.values(cta.branches)) if (br.pos) br.pos = [br.pos[0] - b.x0, br.pos[1], br.pos[2] - b.z0];
      }
      cta.contour = contour;
      if (avant && !cta.profondeur) cta.profondeur = avant.profondeur;
      cta.tour = cta.tour || 0;
      for (const k of ["profil", "longueur", "largeur", "hauteur"]) delete cta[k];
      trace = null; message = ""; champ.value = "";
      ranger(); liste_(); o.change();
      redessiner(true);
      prof.focus(); prof.select();
    }
    function tracer() {
      const lu = tapee(), L = lu != null ? lu : aplomb();
      if (!L && lu == null) { message = "Taper la longueur du trait en mm."; return dessinerPlan(); }
      const r = K.trait(trace, dir, L);
      if (r.erreur) { message = r.erreur; champ.select(); return dessinerPlan(); }
      message = ""; champ.value = ""; souris = null;
      if (r.ferme) return adopter(r.points);
      trace = r.points;
      redessiner();
    }
    function annuler() {
      message = ""; champ.value = ""; souris = null;
      if (trace) trace = trace.slice(0, -1);
      else { const c = modele(); if (!c || !c.contour) return; trace = c.contour.slice(); }   // rouvre le contour : le dernier côté est retiré
      redessiner();
    }
    function souslaSouris(e) {
      const r = plan.getBoundingClientRect();
      return planEcran(e.clientX - r.left, e.clientY - r.top);
    }
    function orienter() {
      if (!souris || !trace || !trace.length) return;
      const P = trace[trace.length - 1], dx = souris[0] - P[0], dz = souris[1] - P[1];
      if (Math.hypot(dx, dz) * cadre.s > 6) dir = Math.abs(dx) >= Math.abs(dz) ? (dx >= 0 ? "d" : "g") : dz >= 0 ? "h" : "b";
    }
    plan.addEventListener("pointermove", e => {
      if (!trace) return;
      souris = souslaSouris(e); orienter(); dessinerPlan();
      // après un clic ailleurs, survoler le plan rend le clavier à la longueur (sans le prendre à un autre champ)
      if (!/^(INPUT|SELECT)$/.test(document.activeElement.tagName)) dansLeChamp();
    });
    plan.addEventListener("pointerdown", e => {
      e.preventDefault();   // la saisie garde le clavier
      if (!trace || e.button !== 0) return;
      const p = souslaSouris(e);
      message = "";
      if (!trace.length) { trace = [[Math.round(p[0] / 10) * 10, Math.round(p[1] / 10) * 10]]; champ.value = ""; souris = null; dir = "d"; dessinerPlan(); return dansLeChamp(); }
      souris = p;
      // un clic sur le départ referme le contour ; ailleurs, il valide la longueur tapée
      const S = trace[0];
      if (trace.length > 2 && Math.hypot(p[0] - S[0], p[1] - S[1]) * cadre.s < 10) { const r = K.fermeture(trace); if (r.erreur) message = r.erreur; else return adopter(r.points); }
      else { orienter(); if (tapee() != null) return tracer(); }
      dessinerPlan(); dansLeChamp();
    });
    champ.addEventListener("input", () => { champ.value = champ.value.replace(/[^0-9.,]/g, ""); message = ""; dessinerPlan(); });
    const clavier = e => {
      const fleche = { ArrowRight: "d", ArrowLeft: "g", ArrowUp: "h", ArrowDown: "b" }[e.key];
      if (e.key === "Enter") { e.preventDefault(); if (trace && trace.length) tracer(); }
      else if (fleche && trace) { e.preventDefault(); dir = fleche; souris = null; message = ""; dessinerPlan(); }
      else if ((e.key === "Backspace" && champ.value === "") || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")) { e.preventDefault(); if (!e.repeat) annuler(); }   // touche maintenue : un seul trait
      else if (e.key === "Escape") {
        // Échap vide la saisie, puis abandonne le tracé en cours ; sinon il ferme la fenêtre
        if (champ.value !== "") champ.value = "";
        else if (trace && modele()) trace = null;
        else if (trace && trace.length) trace = [];
        else return;
        e.preventDefault(); e.stopPropagation(); message = ""; redessiner(true);
      }
    };
    champ.addEventListener("keydown", clavier);
    plan.addEventListener("keydown", clavier);
    bouton("annuler").addEventListener("click", annuler);
    bouton("fermer").addEventListener("click", () => { const r = K.fermeture(trace); if (r.erreur) { message = r.erreur; dessinerPlan(); dansLeChamp(); } else adopter(r.points); });
    bouton("retracer").addEventListener("click", () => { trace = []; message = ""; champ.value = ""; redessiner(true); });
    bouton("garder").addEventListener("click", () => { trace = null; message = ""; champ.value = ""; redessiner(true); });

    /* ---------------- la profondeur et l'orientation */
    function profondeur() {
      const v = Math.round(Number(prof.value));
      if (!(v >= 100 && v <= K.LONG_MAX)) return false;
      cta.profondeur = v;
      return true;
    }
    prof.addEventListener("input", () => { if (profondeur()) dessiner3d(); });
    prof.addEventListener("change", () => { if (!profondeur()) prof.value = modele() ? modele().profondeur : cta.profondeur || ""; ranger(); liste_(); o.change(); });
    prof.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); prof.blur(); } });
    bouton("tour").addEventListener("click", () => { cta.tour = ((cta.tour || 0) + 90) % 360; dessiner3d(); liste_(); o.change(); });
    // après un changement de volume, les piquages posés restent sur une face existante
    function ranger() {
      const c = modele();
      if (c) for (const b of Object.values(cta.branches)) {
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
      return { c, q: c ? K.piquages(c, deps) : {} };
    }

    function dessiner3d() {
      if (!gl) return;
      const c = modele();
      if (!c) { cam = null; gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); noms.innerHTML = `<p class="cta-vide">Le volume apparaît quand le contour est refermé.</p>`; return; }
      const { q } = piquagesPoses(), o0 = K.centre(c);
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
      // noms des piquages, posés sur la vue quand leur face est visible, puis les cotes là où il reste de la place
      const prises = [];
      const libre = (px, py, l) => prises.every(q => Math.abs(q[0] - px) * 2 >= q[2] + l || Math.abs(q[1] - py) >= 16);
      let html = o.reseaux.map(x => {
        const k2 = q[x.id], n = K.normale(c, k2.face);
        if (scal(n, k.f) > -0.05) return "";
        const [px, py] = ecran(plus(vers(k2.pos), n, 300));
        prises.push([px, py, x.nom.length * 6.5 + 14]);
        return `<span style="left:${px}px;top:${py}px;border-color:${x.couleur}">${esc(x.nom)}</span>`;
      }).join("");
      for (const a of K.aretesCotees(c)) {
        if (a.n && scal(K.tourner(a.n, c.tour), k.f) > -0.05) continue;
        const [ax, ay] = ecran(vers(a.a)), [bx, by] = ecran(vers(a.b)), [px, py] = ecran(vers(a.p)), l = a.texte.length * 6.5 + 8;
        if (Math.hypot(bx - ax, by - ay) <= 24) continue;
        // au milieu du côté, sinon glissée le long de celui-ci
        const place = [0, 0.3, -0.3, 0.45, -0.45].map(g => [px + (bx - ax) * g, py + (by - ay) * g]).find(p => libre(p[0], p[1], l));
        if (!place) continue;
        prises.push([place[0], place[1], l]);
        html += `<span class="cote" style="left:${place[0]}px;top:${place[1]}px">${a.texte}</span>`;
      }
      noms.innerHTML = html;
    }
    const ecran = p => [cam.W / 2 + scal(p, cam.r) * cam.ech, cam.H / 2 - scal(p, cam.u) * cam.ech];

    /* Ce qui est sous la souris : la face la plus proche et le point visé, en coordonnées de la CTA */
    function viser(e) {
      if (!cam) return null;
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
      if (!cam) return null;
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
          `<span class="cta-face-nom">${k && k.pose ? K.FACES[k.face] : "à poser"}</span>` +
          `<select data-r="${x.id}" data-k="forme" aria-label="${esc(x.nom)} : forme"><option value="">Comme le réseau</option><option value="circulaire"${f === "circulaire" ? " selected" : ""}>Rond</option><option value="rectangulaire"${f === "rectangulaire" ? " selected" : ""}>Rectangulaire</option></select>` +
          `<span class="cta-dims">${f === "circulaire" ? "Ø " + nombre(x.id, "d", b.d, "Ø", x.nom + " : diamètre") : f === "rectangulaire" ? nombre(x.id, "l", b.l, "largeur", x.nom + " : largeur") + " x " + nombre(x.id, "h", b.h, "hauteur", x.nom + " : hauteur") : `<span class="vide">${esc(x.taille || "")}</span>`}</span>` +
          `<span class="cta-pa"><label><input type="checkbox" data-r="${x.id}" data-k="piege"${b.piegeL === 0 ? "" : " checked"} aria-label="${esc(x.nom)} : un piège à son sur ce piquage"> Piège à son</label>` +
          (b.piegeL === 0 ? "" : ` ${nombre(x.id, "piegePa", b.piegePa, "Pa", x.nom + " : perte du piège à son")} Pa`) + `</span></div>`;
      }).join("");
      liste.querySelectorAll("[data-choix]").forEach(bt => bt.addEventListener("click", () => { vue.actif = bt.dataset.choix; liste_(); dessiner3d(); }));
      liste.querySelectorAll("[data-r]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
        const b = cta.branches[inp.dataset.r] = cta.branches[inp.dataset.r] || {}, k = inp.dataset.k;
        if (k === "piege") { if (inp.checked) delete b.piegeL; else b.piegeL = 0; }
        else if (inp.value === "") delete b[k]; else b[k] = k === "forme" ? inp.value : Math.max(0, Number(inp.value) || 0);
        if (k === "forme" || k === "piege") liste_();
        dessiner3d(); o.change();
      }));
    }

    liste_();
    requestAnimationFrame(() => { dessiner3d(); redessiner(true); });
    return { redessiner: () => { dessiner3d(); redessiner(true); }, etat: () => ({ ...vue, trace: trace && trace.slice(), dir, piquages: piquagesPoses().q }) };
  }

  window.EDITEUR_CTA = { monter };
})();

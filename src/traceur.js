/* Calculette Gaines de ventilation : le tracé sur plan (cadrage du 2026-12-13). Une vue en plan par niveau,
   en mètres : fond de plan calé, les pièces de la 3D vues de dessus (src/plan2d.js), colonnes avec leur flèche
   de traversée dans le sens de l'air, bouches au symbole toujours identique. Pendant un glisser, et tant qu'un
   tronçon n'a pas de pièces, la gaine est tracée à sa largeur. Il ne calcule rien : il modifie le réseau par
   src/trace.js et rend la main à la page. */
(function (racine) {
  "use strict";
  const T = racine.TRACE, V = racine.VUE3D, P2 = racine.PLAN2D;
  const NS = "http://www.w3.org/2000/svg";
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const f = v => Math.round(v * 1000) / 1000;
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const ALLER = { soufflage: true, rejet: true };   // l'air s'éloigne du ventilateur

  class Traceur {
    constructor(svg, o) {
      this.svg = svg; this.o = o;
      this.niveau = 0; this.outil = "selection"; this.sel = null; this.trait = null; this.souris = null; this.mesure = [];
      this.vue = { cx: 15, cy: 8, w: 40 };
      this.dessous = false;
      svg.setAttribute("tabindex", "0");
      svg.addEventListener("pointerdown", e => this.appuyer(e));
      svg.addEventListener("pointermove", e => this.glisser(e));
      svg.addEventListener("pointerup", e => this.lacher(e));
      svg.addEventListener("pointerleave", () => { this.souris = null; this.apercu(); });
      svg.addEventListener("dblclick", e => { e.preventDefault(); if (this.trait) this.terminer(); });
      svg.addEventListener("contextmenu", e => { e.preventDefault(); if (this.trait) this.terminer(); });
      svg.addEventListener("wheel", e => this.molette(e), { passive: false });
      new ResizeObserver(() => this.dessiner()).observe(svg);
    }
    get r() { return this.o.reseau(); }
    get etages() { return this.r.parametres.etages; }
    get px() { return this.vue.w / Math.max(100, this.svg.clientWidth || 800); }   // mètres par pixel

    /* ---------------- vue */
    cadre() {
      const W = Math.max(100, this.svg.clientWidth || 800), H = Math.max(100, this.svg.clientHeight || 500);
      const h = this.vue.w * H / W;
      this.svg.setAttribute("viewBox", `${f(this.vue.cx - this.vue.w / 2)} ${f(this.vue.cy - h / 2)} ${f(this.vue.w)} ${f(h)}`);
    }
    monde(e) {
      const m = this.svg.getScreenCTM();
      if (!m) return { x: 0, y: 0 };
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      return { x: p.x, y: p.y };
    }
    emprise() {
      const xs = [], ys = [];
      const fond = (this.etages[this.niveau] || {}).fond;
      if (fond) { xs.push(fond.ox, fond.ox + fond.w * fond.mpp); ys.push(fond.oy, fond.oy + fond.h * fond.mpp); }
      else for (const n of this.r.noeuds) if (n.x != null) { xs.push(n.x); ys.push(n.y); }
      return xs.length ? { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } : { x0: 0, x1: 30, y0: 0, y1: 18 };
    }
    cadrer() {
      const b = this.emprise(), W = Math.max(100, this.svg.clientWidth || 800), H = Math.max(100, this.svg.clientHeight || 500);
      this.vue = { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, w: Math.max(8, (b.x1 - b.x0) * 1.08, (b.y1 - b.y0) * 1.08 * W / H) };
      this.dessiner();
    }
    molette(e) {
      e.preventDefault();
      const p = this.monde(e), k = Math.pow(1.0015, e.deltaY);
      const w = Math.max(2, Math.min(600, this.vue.w * k)), r = w / this.vue.w;
      this.vue = { cx: p.x + (this.vue.cx - p.x) * r, cy: p.y + (this.vue.cy - p.y) * r, w };
      this.cadre();
      clearTimeout(this.rezoom); this.rezoom = setTimeout(() => this.dessiner(), 90);
    }
    allerNiveau(i) {
      this.niveau = Math.max(0, Math.min(this.etages.length - 1, i));
      if (this.sel && !this.surNiveau(this.sel)) this.selectionner(null);
      this.dessiner();
      this.o.niveauChange && this.o.niveauChange();
    }
    surNiveau(sel) {
      if (sel.type === "noeud") { const n = T.noeud(this.r, sel.id); return !!n && (n.etage || 0) === this.niveau; }
      const t = this.r.troncons.find(x => x.id === sel.id);
      return !!t && [t.de, t.vers].some(i => (T.noeud(this.r, i).etage || 0) === this.niveau);
    }
    choisirOutil(nom) {
      if (this.trait) this.terminer();
      this.outil = nom; this.mesure = []; this.svg.dataset.outil = nom;
      this.apercu(); this.aide();
      this.o.outilChange && this.o.outilChange(nom);
    }
    aide() {
      const t = {
        selection: "Cliquer un élément pour le modifier ; glisser une gaine ou une bouche pour la déplacer, le fond pour se promener. Suppr efface, Ctrl+Z annule.",
        gaine: this.trait ? "Clic : point suivant (Maj : angle libre). Double-clic ou Entrée : terminer. Retour arrière : ôter le dernier point. Page haut ou bas : colonne." : "Partir d'un ventilateur, d'un nœud ou d'une gaine du réseau actif.",
        bouche: "Cliquer dans la pièce : l'antenne se tire seule, d'équerre, depuis la gaine la plus proche du réseau actif.",
        ventilateur: "Cliquer à l'emplacement du ventilateur (CTA ou caisson).",
        caler: this.mesure.length ? "Cliquer le second point de la cote." : "Cliquer les deux extrémités d'une cote connue du fond de plan.",
        repere: "Cliquer un point commun à tous les niveaux (poteau, cage d'escalier) : les fonds s'y superposent."
      }[this.outil];
      this.o.aide && this.o.aide(t || "");
    }
    selectionner(sel) {
      this.sel = sel;
      if (sel && !this.surNiveau(sel)) {
        const id = sel.type === "noeud" ? sel.id : (this.r.troncons.find(x => x.id === sel.id) || {}).vers;
        const n = id && T.noeud(this.r, id);
        if (n) this.niveau = n.etage || 0;
        this.o.niveauChange && this.o.niveauChange();
      }
      this.dessiner();
      this.o.selection();
    }

    /* ---------------- les pièces du niveau, les mêmes que la 3D */
    // Elles ne se recalculent que si le réseau change. Sur un grand réseau, le calcul passe après l'affichage :
    // les anciennes pièces restent à l'écran, les gaines neuves sont tracées à leur largeur en attendant.
    pieces() {
      if (this.saisie && this.saisie.etat) return null;   // pendant un glisser : le tracé simple suit la souris
      const res = this.o.resultat(), r = this.r;
      if (!P2 || !res) return null;
      const cle = this.niveau + JSON.stringify([r.parametres, r.noeuds, r.troncons]), c = this.cache;
      if (c && c.cle === cle) return c.plan;
      const calculer = () => {
        const debut = Date.now();
        let plan = null;
        try { plan = P2.plan(this.r, this.o.resultat(), this.niveau); } catch (e) { console.warn("vue en plan des pièces :", e); }
        this.cache = { cle, niveau: this.niveau, plan };
        this.duree = Date.now() - debut;
      };
      if (!(this.duree > 150)) { calculer(); return this.cache.plan; }
      clearTimeout(this.differe);
      this.differe = setTimeout(() => { calculer(); this.dessiner(); }, 60);
      return c && c.niveau === this.niveau ? c.plan : null;
    }

    /* ---------------- ce qui est sous le curseur */
    dimensions(tid) {
      const res = this.o.resultat(), x = res && res.troncons[tid], s = x && x.section;
      if (!s) return { l: 0.1, rond: true, s: null };
      return { l: (s.d || s.l) / 1000, rond: !!s.d, s };
    }
    /* Ce qui se saisit sous le point. Quand les pièces sont dessinées, seul ce qui se voit s'accroche : le
       trait de saisie, masqué, peut passer à côté de la gaine qui en est issue. "dessin" : où marquer l'accroche. */
    toucher(p) {
      const r = this.r, tol = 9 * this.px, ici = n => (n.etage || 0) === this.niveau;
      const plan = this.cache && this.cache.niveau === this.niveau ? this.cache.plan : null;
      for (const n of r.noeuds) {
        if (!ici(n)) continue;
        if (n.type === "source") {
          const b = plan && plan.sources[n.id];
          if (b ? p.x >= b.x0 - tol && p.x <= b.x1 + tol && p.y >= b.y0 - tol && p.y <= b.y1 + tol : Math.abs(p.x - n.x) <= Math.max(0.85, tol) && Math.abs(p.y - n.y) <= Math.max(0.5, tol)) return { type: "noeud", id: n.id };
        }
        if (n.type === "groupe") {
          const ou = (plan && (plan.bouches[n.id] || plan.grilles[n.id])) || n;
          if (dist(p, ou) <= Math.max(0.28, tol)) return { type: "noeud", id: n.id, dessin: { x: ou.x, y: ou.y } };
        }
      }
      // un noeud de raccordement ne se saisit que là où une pièce est dessinée
      const touche = n => r.troncons.filter(t => t.de === n.id || t.vers === n.id);
      const n = T.noeudProche(r, this.niveau, p, tol, x => x.type === "noeud" && (!plan || !!plan.sur(x.x, x.y, tol) || !touche(x).some(t => plan.couverts.has(t.id))));
      if (n) return { type: "noeud", id: n.id };
      // la pièce dessinée sous le curseur désigne son tronçon, même quand elle s'écarte du trait de saisie
      const vue = plan && plan.sur(p.x, p.y, tol / 2);
      if (vue) {
        // une pièce peut réunir plusieurs tronçons à la suite : celui dont le trait passe au plus près
        const reunis = [vue.t, ...plan.pieces.filter(q => q.t === vue.t).flatMap(q => q.lies).filter(i => !plan.propres.has(i))];
        const s = T.segmentProche(r, this.niveau, p, t => reunis.includes(t.id));
        if (s) return { type: "troncon", id: s.t.id, i: s.i, p: s.p, dessin: vue.p };
      }
      // le trait de saisie ne compte que pour les tronçons qui ne sont pas dessinés
      const s = T.segmentProche(r, this.niveau, p, t => !plan || !plan.couverts.has(t.id));
      if (s && s.d <= Math.max(this.dimensions(s.t.id).l / 2, tol)) return { type: "troncon", id: s.t.id, i: s.i, p: s.p };
      return null;
    }
    // point de départ d'un tracé : ventilateur, noeud ou gaine du réseau actif
    depart(p) {
      const h = this.toucher(p), r = this.r;
      if (!h) return null;
      if (h.type === "noeud") {
        const n = T.noeud(r, h.id);
        if (n.type === "source") return { id: n.id, p: { x: n.x, y: n.y } };
        const am = T.parent(r, n.id), rs = am && T.reseauDe(r, am);
        if (n.type === "groupe") { this.o.message("Une bouche est une extrémité : partir de la gaine qui l'alimente."); return false; }
        if (rs && rs !== this.o.actif()) this.o.activer(rs);
        return { id: n.id, p: { x: n.x, y: n.y } };
      }
      const t = r.troncons.find(x => x.id === h.id), rs = T.reseauDe(r, t);
      if (rs && rs !== this.o.actif()) this.o.activer(rs);
      return { coupe: h.id, i: h.i, p: h.p };
    }
    // point suivant du tracé : angle à 45 degrés, aligné sur les noeuds voisins
    accroche(p, libre) {
      const dernier = this.trait.points.length ? this.trait.points[this.trait.points.length - 1] : this.trait.depart.p;
      const q = T.accrocher(dernier, p, 0.05, libre), tol = 8 * this.px;
      if (!libre) {
        const horiz = Math.abs(q.y - dernier.y) < 1e-6, vert = Math.abs(q.x - dernier.x) < 1e-6;
        for (const n of this.r.noeuds) {
          if (horiz && Math.abs(n.x - q.x) < tol) { q.x = n.x; break; }
          if (vert && Math.abs(n.y - q.y) < tol) { q.y = n.y; break; }
        }
      }
      return q;
    }
    aligner(p) {   // bouches en rangée
      const q = { x: Math.round(p.x * 20) / 20, y: Math.round(p.y * 20) / 20 }, tol = 8 * this.px;
      for (const n of this.r.noeuds) {
        if ((n.etage || 0) !== this.niveau || n.type !== "groupe") continue;
        if (Math.abs(n.x - p.x) < tol) q.x = n.x;
        if (Math.abs(n.y - p.y) < tol) q.y = n.y;
      }
      return q;
    }

    /* ---------------- gestes */
    appuyer(e) {
      this.svg.focus({ preventScroll: true });
      const p = this.monde(e);
      if (e.button === 1 || (e.button === 0 && this.espace)) { this.tirer = { x: e.clientX, y: e.clientY, cx: this.vue.cx, cy: this.vue.cy }; this.svg.setPointerCapture(e.pointerId); e.preventDefault(); return; }
      if (e.button !== 0) return;
      if (this.outil === "selection") {
        const h = this.toucher(p);
        this.svg.setPointerCapture(e.pointerId);
        if (!h) { this.tirer = { x: e.clientX, y: e.clientY, cx: this.vue.cx, cy: this.vue.cy, vide: true }; return; }
        this.saisie = { h, p, x: e.clientX, y: e.clientY, etat: null };
        this.selectionner({ type: h.type, id: h.id });
        return;
      }
      if (this.outil === "gaine") return this.clicGaine(p, e);
      if (this.outil === "bouche") return this.clicBouche(p);
      if (this.outil === "ventilateur") { this.o.poserVentilateur(this.niveau, this.aligner(p)); return; }
      if (this.outil === "caler") {
        this.mesure.push(p);
        if (this.mesure.length === 2) { const [a, b] = this.mesure; this.mesure = []; this.o.calage(this.niveau, a, b); }
        this.dessiner(); this.aide(); return;
      }
      if (this.outil === "repere") { this.o.repere(this.niveau, p); }
    }
    glisser(e) {
      const p = this.monde(e);
      this.souris = { p, maj: e.shiftKey };
      if (this.tirer) {
        const k = this.px;
        if (Math.abs(e.clientX - this.tirer.x) + Math.abs(e.clientY - this.tirer.y) > 3) this.tirer.bouge = true;
        this.vue.cx = this.tirer.cx - (e.clientX - this.tirer.x) * k; this.vue.cy = this.tirer.cy - (e.clientY - this.tirer.y) * k;
        this.cadre(); return;
      }
      if (this.saisie) {
        const s = this.saisie;
        if (!s.etat && Math.abs(e.clientX - s.x) + Math.abs(e.clientY - s.y) < 5) return;
        const r = this.r;
        if (!s.etat) { this.o.avant(); s.etat = JSON.stringify({ n: r.noeuds, t: r.troncons }); }
        const e0 = JSON.parse(s.etat); r.noeuds = e0.n; r.troncons = e0.t;
        const d = { x: Math.round((p.x - s.p.x) * 20) / 20, y: Math.round((p.y - s.p.y) * 20) / 20 };
        if (s.h.type === "noeud") { const n = T.noeud(r, s.h.id); T.deplacerNoeud(r, n.id, { x: n.x + d.x, y: n.y + d.y }); }
        else T.deplacerSegment(r, s.h.id, s.h.i, d);
        this.o.deplace();
        return;
      }
      if (this.outil !== "selection" && !this.attente) this.attente = requestAnimationFrame(() => { this.attente = null; this.apercu(); });
    }
    lacher() {
      if (this.tirer) { const t = this.tirer; this.tirer = null; if (t.vide && !t.bouge && this.sel) this.selectionner(null); return; }
      if (this.saisie) { const s = this.saisie; this.saisie = null; if (s.etat) this.o.modifie(); }
    }
    clicGaine(p, e) {
      if (!this.trait) {
        const d = this.depart(p);
        if (d === false) return;
        if (!d) {
          if (!this.r.noeuds.some(n => n.type === "source")) { this.o.message("Posez d'abord le ventilateur (outil Ventilateur)."); return; }
          this.o.message("Partir d'un ventilateur, d'un nœud ou d'une gaine du réseau actif."); return;
        }
        this.trait = { depart: d, points: [] };
        this.aide(); this.apercu(); return;
      }
      const q = this.accroche(p, e.shiftKey), dernier = this.trait.points.length ? this.trait.points[this.trait.points.length - 1] : this.trait.depart.p;
      if (dist(q, dernier) < Math.max(0.15, 6 * this.px)) { this.terminer(); return; }
      const boucle = T.segmentProche(this.r, this.niveau, q, t => T.reseauDe(this.r, t) === this.o.actif());
      if (boucle && boucle.d < 0.05) { this.o.message("Un réseau d'air se trace en arbre : on ne referme pas une gaine sur une autre."); return; }
      this.trait.points.push(q);
      this.apercu(); this.aide();
    }
    // Inscrit le tracé en cours dans le réseau et rend le noeud d'arrivée
    inscrire() {
      const tr = this.trait;
      if (!tr) return null;
      this.trait = null;
      if (!tr.points.length) return tr.depart.id || null;
      const r = this.r;
      this.o.avant();
      const id = tr.depart.id || T.couper(r, tr.depart.coupe, tr.depart.p, tr.depart.i);
      const res = id && T.tracer(r, id, tr.points, { reseau: this.o.actif() });
      if (!res) return null;
      this.o.modifie();
      return res.noeud.id;
    }
    terminer() { this.inscrire(); this.apercu(); this.aide(); this.dessiner(); }
    abandonner() { this.trait = null; this.apercu(); this.aide(); }
    retirerPoint() { if (!this.trait) return; if (this.trait.points.length) this.trait.points.pop(); else this.trait = null; this.apercu(); this.aide(); }
    // Colonne vers le niveau voisin, depuis le tracé en cours ou le noeud sélectionné, puis on continue à tracer
    monter(sens) {
      const vers = this.niveau + sens;
      if (vers < 0 || vers >= this.etages.length) { this.o.message("Pas de niveau " + (sens > 0 ? "au-dessus" : "au-dessous") + " : ajoutez-le dans les niveaux."); return; }
      let id = null;
      if (this.trait) {
        if (this.trait.points.length) id = this.inscrire();
        else { const d = this.trait.depart; this.trait = null; if (d.id) id = d.id; else { this.o.avant(); id = T.couper(this.r, d.coupe, d.p, d.i); } }
      } else if (this.sel && this.sel.type === "noeud") id = this.sel.id;
      if (!id) { this.o.message("Partez d'un tracé en cours ou d'un nœud sélectionné."); return; }
      this.o.avant();
      const n = T.monter(this.r, id, sens, { reseau: this.o.actif() });
      if (!n) { this.o.message("Une bouche ne porte pas de colonne."); return; }
      this.niveau = vers; this.sel = null;
      this.outil = "gaine"; this.svg.dataset.outil = "gaine";
      this.o.outilChange && this.o.outilChange("gaine");
      this.trait = { depart: { id: n.id, p: { x: n.x, y: n.y } }, points: [] };
      this.o.modifie();
      this.o.niveauChange && this.o.niveauChange();
      this.aide();
    }
    clicBouche(p) {
      const r = this.r, q = this.aligner(p);
      const bout = T.noeudProche(r, this.niveau, p, Math.max(0.25, 9 * this.px), n => T.boutLibre(r, n));
      this.o.avant();
      if (bout) { T.enBouche(bout, { debit: this.o.debit(), nom: this.o.nomBouche(T.reseauDe(r, T.parent(r, bout.id))) }); this.o.modifie(); return; }
      const res = T.poserBouche(r, this.niveau, q, { reseau: this.o.actif(), debit: this.o.debit(), nom: this.o.nomBouche(this.o.actif()) });
      if (!res) { this.o.message("Tracez d'abord une gaine de ce réseau sur ce niveau, ou montez-y par une colonne."); return; }
      this.o.modifie();
    }
    supprimer() {
      if (!this.sel) return;
      const n = this.sel.type === "noeud" ? T.noeud(this.r, this.sel.id) : null;
      const racineId = n ? n.id : (this.r.troncons.find(t => t.id === this.sel.id) || {}).vers;
      if (!racineId) return;
      const nb = T.sousArbre(this.r, racineId).size;
      if (nb > 1 && !confirm(`Supprimer ${n ? n.nom || "cet élément" : "ce tronçon"} et les ${nb - 1} élément${nb > 2 ? "s" : ""} qu'il alimente ?`)) return;
      this.o.avant();
      T.supprimer(this.r, this.sel);
      this.sel = null;
      this.o.modifie(); this.o.selection();
    }

    /* ---------------- dessin */
    // Ligne d'axe d'un tronçon sur ce niveau, coudes cintrés
    ligne(pts, rayon) {
      if (pts.length < 2) return "";
      let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const a = pts[i - 1], p = pts[i], b = pts[i + 1], la = dist(a, p), lb = dist(p, b);
        const c = Math.min(rayon, la * 0.5, lb * 0.5);
        if (!(c > 0)) { d += ` L${f(p.x)} ${f(p.y)}`; continue; }
        d += ` L${f(p.x + (a.x - p.x) * c / la)} ${f(p.y + (a.y - p.y) * c / la)} Q${f(p.x)} ${f(p.y)} ${f(p.x + (b.x - p.x) * c / lb)} ${f(p.y + (b.y - p.y) * c / lb)}`;
      }
      const z = pts[pts.length - 1];
      return d + ` L${f(z.x)} ${f(z.y)}`;
    }
    horizontaux(i) {
      const r = this.r, out = [];
      for (const t of r.troncons) {
        const a = T.noeud(r, t.de), b = T.noeud(r, t.vers);
        if (!a || !b || a.x == null) continue;
        const ea = a.etage || 0, eb = b.etage || 0;
        if (ea === i && eb === i) out.push({ t, pts: [a, ...(t.pts || []), b], a, b });
        else if (ea !== eb && eb === i && dist(a, b) > T.EPS) out.push({ t, pts: [a, b], a, b });   // partie horizontale d'une colonne reprise
      }
      return out;
    }
    dessiner() {
      const r = this.r;
      if (!r || !r.parametres) return;
      this.cadre();
      const px = this.px, s = [];
      const et = this.etages[this.niveau] || {};
      // fond de plan
      const fond = et.fond, data = fond && this.o.fond(fond.id);
      if (data) s.push(`<image href="${data}" x="${f(fond.ox)}" y="${f(fond.oy)}" width="${f(fond.w * fond.mpp)}" height="${f(fond.h * fond.mpp)}" opacity="${fond.opacite ?? 0.55}" preserveAspectRatio="none"/>`);
      // le niveau du dessous, en filigrane
      if (this.dessous && this.niveau > 0) for (const h of this.horizontaux(this.niveau - 1)) s.push(`<path d="${this.ligne(h.pts, 0.2)}" fill="none" stroke="#8a929a" stroke-opacity="0.45" stroke-width="${f(Math.max(this.dimensions(h.t.id).l, 2 * px))}"/>`);

      const liste = this.horizontaux(this.niveau);
      const actif = this.o.actif();
      const plan = this.pieces();
      const bords = [], interieurs = [], details = [], halos = [];
      const trait = 1.4 * px;
      for (const h of liste) {
        if (plan && plan.couverts.has(h.t.id)) continue;   // ses pièces sont dessinées
        const rs = T.reseauDe(r, h.t), dim = this.dimensions(h.t.id), w = Math.max(dim.l, 2.6 * px);
        const couleur = this.o.couleur(h.t) || V.COULEURS[rs] || "#666";
        const d = this.ligne(h.pts, Math.max(w, 0.15));
        const op = rs && rs !== actif && this.outil !== "selection" ? 0.45 : 1;
        if (this.sel && this.sel.type === "troncon" && this.sel.id === h.t.id) halos.push(`<path d="${d}" class="halo" stroke-width="${f(w + 9 * px)}"/>`);
        const alerte = this.o.alerte(h.t.id);
        if (alerte) halos.push(`<path d="${d}" class="halo-alerte ${alerte}" stroke-width="${f(w + 7 * px)}"/>`);
        bords.push(`<path d="${d}" fill="none" stroke="${couleur}" stroke-width="${f(w)}" stroke-linejoin="round" opacity="${op}"/>`);
        if (w > 3.4 * px) interieurs.push(`<path d="${d}" class="ame" stroke-width="${f(w - 2 * trait)}"/>`);
        if (dim.s && w > 9 * px) {
          if (dim.rond) details.push(`<path d="${d}" fill="none" stroke="${couleur}" stroke-width="${f(0.8 * px)}" stroke-dasharray="${f(10 * px)} ${f(3 * px)} ${f(2 * px)} ${f(3 * px)}" opacity="${op}"/>`);
          else {   // brides : deux cadres aux extrémités et tous les 1,5 m
            for (let k = 1; k < h.pts.length; k++) {
              const a = h.pts[k - 1], b = h.pts[k], L = dist(a, b);
              if (L < 0.3) continue;
              const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, demi = w / 2 + 0.018;
              const marge = Math.min(Math.max(w, 0.15), L / 2);
              for (let q = marge; q <= L - marge + 1e-6; q += 1.5) for (const dec of [0, 0.03]) {
                const x = a.x + ux * (q + dec), y = a.y + uy * (q + dec);
                details.push(`<line x1="${f(x - uy * demi)}" y1="${f(y + ux * demi)}" x2="${f(x + uy * demi)}" y2="${f(y - ux * demi)}" stroke="${couleur}" stroke-width="${f(0.9 * px)}" opacity="${op}"/>`);
              }
            }
          }
        }
        // bout libre : la gaine se ferme
        if (T.boutLibre(r, h.b) && w > 3.4 * px) {
          const a = h.pts[h.pts.length - 2], b = h.b, L = dist(a, b) || 1, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
          details.push(`<line x1="${f(b.x - uy * w / 2)}" y1="${f(b.y + ux * w / 2)}" x2="${f(b.x + uy * w / 2)}" y2="${f(b.y - ux * w / 2)}" stroke="${couleur}" stroke-width="${f(trait)}"/>`);
        }
      }
      if (plan) s.push(...this.dessinerPieces(plan));
      s.push(...halos, ...bords, ...interieurs, ...details);
      s.push(...this.colonnes(plan), ...this.terminaux(plan), ...this.etiquettes(liste, plan));
      s.push(`<g class="apercu-trace"></g>`);
      if (this.mesure.length) s.push(`<circle cx="${f(this.mesure[0].x)}" cy="${f(this.mesure[0].y)}" r="${f(5 * px)}" class="repere-point"/>`);
      const repere = r.parametres.repere;
      if (repere && this.outil === "repere") s.push(`<g class="repere-point"><circle cx="${f(repere.x)}" cy="${f(repere.y)}" r="${f(8 * px)}" fill="none" stroke-width="${f(1.5 * px)}"/><path d="M${f(repere.x - 14 * px)} ${f(repere.y)}h${f(28 * px)}M${f(repere.x)} ${f(repere.y - 14 * px)}v${f(28 * px)}" stroke-width="${f(1.2 * px)}"/></g>`);
      s.push(...this.echelle());
      this.svg.innerHTML = s.join("");
      this.apercu();
    }
    // Les pièces : un fond blanc qui masque le plan, la sélection et les alertes, puis les arêtes et les axes
    dessinerPieces(plan) {
      const r = this.r, px = this.px, actif = this.o.actif(), fonds = [], marques = [], groupes = new Map();
      const choisi = this.sel && this.sel.type === "troncon" ? this.sel.id : null, alertes = new Map();
      const alerte = i => { if (!alertes.has(i)) alertes.set(i, this.o.alerte(i)); return alertes.get(i); };
      for (const q of plan.pieces) {
        fonds.push(q.plein);
        if (q.t) {
          const ids = [q.t, ...q.lies.filter(i => !plan.propres.has(i))];
          const a = ids.map(alerte).includes("haute") ? "haute" : ids.map(alerte).find(Boolean);
          if (a) marques.push(`<path d="${q.plein}" class="alerte-piece ${a}"/>`);
          if (ids.includes(choisi)) marques.push(`<path d="${q.plein}" class="halo-piece" stroke-width="${f(6 * px)}"/>`);
        }
        const couleur = (q.t && this.o.couleur({ id: q.t })) || V.COULEURS[q.rs] || "#4a5258";
        const op = q.rs && q.rs !== actif && this.outil !== "selection" ? 0.45 : 1;
        const cle = couleur + "|" + op;
        let g = groupes.get(cle);
        if (!g) groupes.set(cle, g = { couleur, op, traits: [], axes: [], caches: [], pleins: [], grain: [] });
        g.traits.push(q.traits); g.axes.push(q.axe); g.caches.push(q.caches); g.pleins.push(q.pleins); g.grain.push(q.grain);
      }
      const s = [`<path d="${fonds.join("")}" class="masque"/>`, ...marques];
      for (const g of groupes.values()) {
        s.push(`<path d="${g.traits.join("")}" class="arete" stroke="${g.couleur}" stroke-width="${f(1.1 * px)}" opacity="${g.op}"/>`);
        const axes = g.axes.join("");
        if (axes && this.vue.w < 60) s.push(`<path d="${axes}" class="arete" stroke="${g.couleur}" stroke-width="${f(0.8 * px)}" stroke-dasharray="${f(10 * px)} ${f(3 * px)} ${f(2 * px)} ${f(3 * px)}" opacity="${g.op}"/>`);
        const caches = g.caches.join(""), pleins = g.pleins.join(""), grain = g.grain.join("");
        if (caches && this.vue.w < 60) s.push(`<path d="${caches}" class="arete cache" stroke="${g.couleur}" stroke-width="${f(0.9 * px)}" stroke-dasharray="${f(4 * px)} ${f(3 * px)}" opacity="${g.op}"/>`);
        if (grain && this.vue.w < 25) s.push(`<path d="${grain}" fill="${g.couleur}" opacity="${g.op * 0.5}"/>`);
        if (pleins) s.push(`<path d="${pleins}" class="plein" fill="${g.couleur}" opacity="${g.op}"/>`);
      }
      // les repères des organes ("MR"), à côté de leur conduit
      if (this.vue.w < 45) for (const t of plan.textes) {
        const taille = 10.5 * px, loin = t.ecart + 3 * px + taille * 0.4;
        const x = t.x + t.nx * loin, y = t.y + t.ny * loin;
        s.push(`<text transform="translate(${f(x)} ${f(y)}) rotate(${t.angle})" y="${f(taille * 0.35)}" class="repere" font-size="${f(taille)}" fill="${V.COULEURS[t.rs] || "#4a5258"}" text-anchor="middle">${t.texte}</text>`);
      }
      return s;
    }
    colonnes(plan) {
      const r = this.r, px = this.px, s = [], points = new Map();
      for (const t of r.troncons) {
        const a = T.noeud(r, t.de), b = T.noeud(r, t.vers);
        if (!a || !b || (a.etage || 0) === (b.etage || 0)) continue;
        const rs = T.reseauDe(r, t) || "soufflage", aller = !!ALLER[rs], l = this.dimensions(t.id).l;
        for (const [n, autre, depuisVentilateur] of [[a, b, true], [b, a, false]]) {
          if ((n.etage || 0) !== this.niveau) continue;
          const p = depuisVentilateur ? n : a;
          const cle = p.x + ";" + p.y + ";" + rs;
          const x = points.get(cle) || { p: { x: p.x, y: p.y }, rs, l, haut: null, bas: null, ids: [], noeuds: [] };
          x.noeuds.push(n.id);
          // sortant : l'air quitte ce niveau par ce côté
          const sortant = depuisVentilateur ? aller : !aller;
          x[(autre.etage || 0) > this.niveau ? "haut" : "bas"] = { sortant, vers: (this.etages[autre.etage || 0] || {}).nom || "" };
          x.l = Math.max(x.l, l); x.ids.push(t.id);
          points.set(cle, x);
        }
      }
      for (const c of points.values()) {
        const R = Math.max(c.l / 2, 0.16, 7 * px), coul = V.COULEURS[c.rs], { x, y } = c.p;
        const choisi = this.sel && this.sel.type === "troncon" && c.ids.includes(this.sel.id);
        // la colonne dessinée en pièces se passe du rond : restent ses flèches de traversée
        const enPieces = plan && r.troncons.some(t => plan.couverts.has(t.id) && (c.ids.includes(t.id) || c.noeuds.includes(t.de) || c.noeuds.includes(t.vers)));
        if (!enPieces) s.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(R)}" class="colonne${choisi ? " choisi" : ""}" stroke="${coul}" stroke-width="${f((choisi ? 3 : 1.6) * px)}"/>`);
        // flèche de traversée d'un seul trait ; montante si l'air monte, de la droite vers le haut
        const ex = 0.43, ey = -0.903, h = Math.max(R * 2.3, 24 * px);
        const monte = c.haut ? c.haut.sortant : !c.bas.sortant, sens = monte ? 1 : -1;
        const dx = ex * sens, dy = ey * sens, nx = -dy, ny = dx;
        const p = (long, travers) => `${f(x + dx * long * h + nx * travers * h)} ${f(y + dy * long * h + ny * travers * h)}`;
        s.push(`<path d="M${p(-1, 0)}L${p(1, 0)}L${p(0.76, -0.065)}L${p(0.763, 0)}M${p(-1, 0)}L${p(-1, -0.065)}L${p(-0.765, 0)}" class="traversee" stroke="${coul}" stroke-width="${f(1.3 * px)}"/>`);
        if (this.vue.w < 45) for (const [info, cote] of [[c.haut, 1], [c.bas, -1]]) {
          if (!info) continue;
          const tx = x + ex * h * cote, ty = y + ey * h * cote;
          s.push(`<text x="${f(tx + 5 * px * cote)}" y="${f(ty + (cote > 0 ? -3 : 11) * px)}" class="petit" font-size="${f(10 * px)}" text-anchor="${cote > 0 ? "start" : "end"}">${info.sortant ? "vers" : "de"} ${esc(info.vers)}</text>`);
        }
      }
      return s;
    }
    // Bouches, prises, rejets et ventilateurs : symboles fixes
    terminaux(plan) {
      const r = this.r, px = this.px, s = [];
      for (const n of r.noeuds) {
        if ((n.etage || 0) !== this.niveau || n.x == null) continue;
        const choisi = this.sel && this.sel.type === "noeud" && this.sel.id === n.id;
        if (n.type === "groupe") {
          const am = T.parent(r, n.id), rs = (am && T.reseauDe(r, am)) || "soufflage", c = V.COULEURS[rs];
          const a = Math.max(0.2, 6.5 * px);
          const bouche = plan && plan.bouches[n.id], grille = plan && plan.grilles[n.id], alerte = this.o.alerte(n.id);
          if (bouche || grille) {
            const g = bouche || grille, demi = bouche ? 0.2 * bouche.k : Math.max(0.2, grille.l / 2);
            if (alerte) s.push(`<circle cx="${f(g.x)}" cy="${f(g.y)}" r="${f(demi * 1.25)}" class="alerte-point ${alerte}"/>`);
            if (choisi) s.push(`<circle cx="${f(g.x)}" cy="${f(g.y)}" r="${f(demi * 1.35)}" class="halo-point" stroke-width="${f(1.2 * px)}"/>`);
            // le débit d'une bouche au-delà d'elle, à l'opposé de son raccordement ; le nom d'une grille à côté
            if (bouche && this.vue.w < 38 && n.debit) {
              const tx = g.x + g.ux * (demi + 4 * px), ty = g.y + g.uy * (demi + 4 * px);
              const ancre = Math.abs(g.ux) < 0.5 ? "middle" : g.ux > 0 ? "start" : "end";
              s.push(`<text x="${f(tx)}" y="${f(ty + (g.uy > 0.5 ? 9 : g.uy < -0.5 ? 0 : 3.5) * px)}" class="petit" font-size="${f(9.5 * px)}" text-anchor="${ancre}">${esc(n.debit)} m³/h</text>`);
            }
            if (grille && this.vue.w < 60) {
              const enLong = Math.abs(g.ux) > 0.7;
              s.push(`<text x="${f(enLong ? g.x : g.x + demi + 6 * px)}" y="${f(enLong ? g.y - demi - 6 * px : g.y)}" class="etiquette" font-size="${f(10.5 * px)}" stroke-width="${f(3 * px)}" text-anchor="${enLong ? "middle" : "start"}">${esc(n.nom || n.id)}</text>`);
            }
          } else {
            // pas de pièce posée (pendant un déplacement) : le repère simple
            if (choisi) s.push(`<circle cx="${f(n.x)}" cy="${f(n.y)}" r="${f(a * 2.1)}" class="halo-point" stroke-width="${f(1.2 * px)}"/>`);
            s.push(`<rect x="${f(n.x - a)}" y="${f(n.y - a)}" width="${f(2 * a)}" height="${f(2 * a)}" class="bouche${alerte ? " " + alerte : ""}" stroke="${c}" stroke-width="${f(1.4 * px)}"/>`);
          }
        } else if (n.type === "source" && plan && plan.sources[n.id]) {
          const b = plan.sources[n.id], w = b.x1 - b.x0, x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2;
          if (choisi) s.push(`<rect x="${f(b.x0 - 4 * px)}" y="${f(b.y0 - 4 * px)}" width="${f(w + 8 * px)}" height="${f(b.y1 - b.y0 + 8 * px)}" class="halo-point" stroke-width="${f(1.2 * px)}"/>`);
          s.push(`<text x="${f(x)}" y="${f(y + 4 * px)}" class="etiquette" font-size="${f(Math.min(12 * px, w / 5))}" stroke-width="${f(3 * px)}" text-anchor="middle">${esc(n.nom || n.id)}</text>`);
        } else if (n.type === "source") {
          const w = Math.max(1.6, 26 * px), h = w * 0.56;
          if (choisi) s.push(`<rect x="${f(n.x - w / 2 - 4 * px)}" y="${f(n.y - h / 2 - 4 * px)}" width="${f(w + 8 * px)}" height="${f(h + 8 * px)}" class="halo-point" stroke-width="${f(1.2 * px)}"/>`);
          s.push(`<rect x="${f(n.x - w / 2)}" y="${f(n.y - h / 2)}" width="${f(w)}" height="${f(h)}" class="caisson" stroke-width="${f(1.6 * px)}"/>`,
            `<text x="${f(n.x)}" y="${f(n.y + 4 * px)}" class="nom" font-size="${f(Math.min(12 * px, w / 6))}" text-anchor="middle">${esc(n.nom || n.id)}</text>`);
        } else if (choisi) s.push(`<circle cx="${f(n.x)}" cy="${f(n.y)}" r="${f(6 * px)}" class="halo-point" stroke-width="${f(1.2 * px)}"/>`);
      }
      return s;
    }
    etiquettes(liste, plan) {
      const res = this.o.resultat(), px = this.px, s = [], boites = [];
      if (!res || this.vue.w > 90) return s;
      const tri = [...liste].sort((a, b) => ((res.troncons[b.t.id] || {}).q || 0) - ((res.troncons[a.t.id] || {}).q || 0));
      // les débits écrits sous les bouches aussi
      for (const b of this.r.noeuds) if (b.type === "groupe" && (b.etage || 0) === this.niveau) { const d = Math.max(0.2, 6.5 * px); boites.push([b.x - 22 * px, b.y - d, b.x + 22 * px, b.y + d + 13 * px]); }
      // les colonnes et leur niveau d'arrivée gardent leur place
      for (const t of this.r.troncons) {
        const a = T.noeud(this.r, t.de), b = T.noeud(this.r, t.vers);
        if (!a || !b || (a.etage || 0) === (b.etage || 0)) continue;
        const p = (a.etage || 0) === this.niveau ? a : (b.etage || 0) === this.niveau ? a : null;
        if (p) boites.push([p.x - 12 * px, p.y - 30 * px, p.x + 34 * px, p.y + 12 * px]);
      }
      const ecrites = new Map();
      for (const h of tri) {
        const x = res.troncons[h.t.id];
        if (!x) continue;
        // sur la partie droite dessinée ; sur le trait de saisie tant que le tronçon n'est pas dessiné
        let best = null;
        const droites = plan && plan.couverts.has(h.t.id) ? plan.droites[h.t.id] || [] : h.pts.slice(1).map((p, k) => [h.pts[k], p]);
        for (const [a, b] of droites) { const L = dist(a, b); if (!best || L > best.L) best = { L, a, b }; }
        if (!best) continue;
        // la section seule, comme sur un plan ; le numéro du tronçon et son débit se lisent en le cliquant
        const texte = x.section ? (x.section.d ? "Ø" + x.section.d : x.section.l + " x " + x.section.h) : "?";
        const taille = 11 * px, w = texte.length * taille * 0.55;
        if (w > best.L * 1.1) continue;
        // une même section d'un même réseau ne se répète pas à portée de vue
        const cleSection = x.reseau + "|" + texte, ici = { x: (best.a.x + best.b.x) / 2, y: (best.a.y + best.b.y) / 2 };
        if ((ecrites.get(cleSection) || []).some(p => dist(p, ici) < Math.max(5, this.vue.w * 0.3))) continue;
        let ang = Math.atan2(best.b.y - best.a.y, best.b.x - best.a.x) * 180 / Math.PI;
        if (ang > 90.5) ang -= 180; if (ang < -89.5) ang += 180;
        const mx = (best.a.x + best.b.x) / 2, my = (best.a.y + best.b.y) / 2, ecart = this.dimensions(h.t.id).l / 2 + 4 * px;
        const rad = ang * Math.PI / 180, nx = Math.sin(rad), ny = -Math.cos(rad);
        const cx = mx + nx * ecart, cy = my + ny * ecart;
        const bw = Math.abs(Math.cos(rad)) * w + Math.abs(Math.sin(rad)) * taille, bh = Math.abs(Math.sin(rad)) * w + Math.abs(Math.cos(rad)) * taille;
        const b = [cx + nx * taille / 2 - bw / 2, cy + ny * taille / 2 - bh / 2, cx + nx * taille / 2 + bw / 2, cy + ny * taille / 2 + bh / 2];
        if (boites.some(q => b[0] < q[2] && q[0] < b[2] && b[1] < q[3] && q[1] < b[3])) continue;
        boites.push(b);
        if (!ecrites.has(cleSection)) ecrites.set(cleSection, []);
        ecrites.get(cleSection).push(ici);
        s.push(`<text transform="translate(${f(cx)} ${f(cy)}) rotate(${f(ang)})" class="etiquette" font-size="${f(taille)}" stroke-width="${f(3 * px)}" text-anchor="middle">${esc(texte)}</text>`);
      }
      return s;
    }
    echelle() {
      const px = this.px, vb = this.svg.viewBox.baseVal;
      const x0 = this.vue.cx - this.vue.w / 2, H = this.vue.w * Math.max(100, this.svg.clientHeight || 500) / Math.max(100, this.svg.clientWidth || 800);
      const y1 = this.vue.cy + H / 2;
      const pas = [0.5, 1, 2, 5, 10, 20, 50].find(v => v / px >= 60) || 100;
      const x = x0 + 14 * px, y = y1 - 14 * px;
      return [`<path d="M${f(x)} ${f(y - 4 * px)}v${f(4 * px)}h${f(pas)}v${f(-4 * px)}" class="barre" stroke-width="${f(1.4 * px)}"/>`, `<text x="${f(x + pas / 2)}" y="${f(y - 6 * px)}" class="petit" font-size="${f(11 * px)}" text-anchor="middle">${String(pas).replace(".", ",")} m</text>`];
    }
    // Ce qui suit le curseur : tracé en cours, antenne proposée
    apercu() {
      const g = this.svg.querySelector(".apercu-trace");
      if (!g) return;
      const px = this.px, s = [], actif = this.o.actif(), c = V.COULEURS[actif] || "#333";
      if (this.trait) {
        const pts = [this.trait.depart.p, ...this.trait.points];
        const curseur = this.souris && this.accroche(this.souris.p, this.souris.maj);
        if (curseur) pts.push(curseur);
        s.push(`<path d="${this.ligne(pts, 0)}" fill="none" stroke="${c}" stroke-width="${f(2.5 * px)}" stroke-dasharray="${f(7 * px)} ${f(4 * px)}"/>`);
        for (const p of pts.slice(0, -1)) s.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(3.5 * px)}" fill="${c}"/>`);
        if (curseur && pts.length > 1) {
          const a = pts[pts.length - 2], L = dist(a, curseur);
          s.push(`<circle cx="${f(curseur.x)}" cy="${f(curseur.y)}" r="${f(4 * px)}" fill="none" stroke="${c}" stroke-width="${f(1.5 * px)}"/>`,
            `<text x="${f(curseur.x + 10 * px)}" y="${f(curseur.y - 8 * px)}" class="etiquette" font-size="${f(11.5 * px)}" stroke-width="${f(3 * px)}">${L.toFixed(2).replace(".", ",")} m</text>`);
        }
      } else if (this.souris && this.outil === "gaine") {
        const h = this.toucher(this.souris.p);
        if (h) { const p = h.dessin || h.p || T.noeud(this.r, h.id); s.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(7 * px)}" fill="none" stroke="${c}" stroke-width="${f(2 * px)}"/>`); }
      } else if (this.souris && this.outil === "bouche") {
        const q = this.aligner(this.souris.p), copie = JSON.parse(JSON.stringify({ plan: 1, parametres: this.r.parametres, noeuds: this.r.noeuds, troncons: this.r.troncons }));
        const res = T.poserBouche(copie, this.niveau, q, { reseau: actif });
        if (res) {
          const t = res.troncon, a = T.noeud(copie, t.de);
          s.push(`<path d="${this.ligne([a, ...(t.pts || []), res.noeud], 0)}" fill="none" stroke="${c}" stroke-width="${f(1.8 * px)}" stroke-dasharray="${f(5 * px)} ${f(3 * px)}"/>`);
        }
        const a = Math.max(0.2, 6.5 * px);
        s.push(`<rect x="${f(q.x - a)}" y="${f(q.y - a)}" width="${f(2 * a)}" height="${f(2 * a)}" fill="none" stroke="${c}" stroke-width="${f(1.4 * px)}" opacity="0.8"/>`);
      } else if (this.souris && this.outil === "ventilateur") {
        const q = this.aligner(this.souris.p);
        s.push(`<rect x="${f(q.x - 0.8)}" y="${f(q.y - 0.45)}" width="1.6" height="0.9" fill="none" stroke="#555" stroke-width="${f(1.5 * px)}" stroke-dasharray="${f(5 * px)} ${f(3 * px)}"/>`);
      } else if (this.souris && this.outil === "caler" && this.mesure.length) {
        s.push(`<line x1="${f(this.mesure[0].x)}" y1="${f(this.mesure[0].y)}" x2="${f(this.souris.p.x)}" y2="${f(this.souris.p.y)}" class="barre" stroke-width="${f(1.5 * px)}"/>`);
      }
      g.innerHTML = s.join("");
    }
  }
  racine.Traceur = Traceur;
})(this);

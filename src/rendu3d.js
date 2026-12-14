/* Calculette Gaines de ventilation : rendu en volume à profondeur exacte.
   Chaque pixel garde la pièce la plus proche : une gaine ne traverse plus un caisson ni une autre gaine.
   Les arêtes sont tracées là où la pièce, la profondeur ou l'orientation changent. Sans dépendance, sans DOM
   (la page encode l'image par un canvas, les tests et les scripts par zlib). */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;

  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const melange = (v, k) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));

  /* maillage : { v: [x,y,z...], n: [x,y,z...], p: [pièce par triangle] } ; pieces : [{ couleur, clair }]
     vue : { cam: { f, droite, haut, lumiere }, ech, ox, oy, largeur, hauteur, k (pixels par unité) } */
  function rasteriser(maillage, pieces, vue) {
    const k = vue.k, W = Math.max(1, Math.round(vue.largeur * k)), H = Math.max(1, Math.round(vue.hauteur * k)), N = W * H;
    const zb = new Float32Array(N).fill(Infinity), pb = new Int32Array(N), lb = new Uint8Array(N), nb = new Int8Array(3 * N);
    const { f, droite, haut, lumiere } = vue.cam, v = maillage.v, nv = maillage.n;
    const E = vue.ech * k, OX = vue.ox * k, OY = vue.oy * k;
    const sx = new Float64Array(3), sy = new Float64Array(3), sz = new Float64Array(3), sl = new Float64Array(3), sn = new Float64Array(9);
    for (let t = 0; t < maillage.p.length; t++) {
      for (let j = 0; j < 3; j++) {
        const i = t * 9 + j * 3, x = v[i], y = v[i + 1], z = v[i + 2];
        sx[j] = (x * droite[0] + y * droite[1] + z * droite[2]) * E + OX;
        sy[j] = -(x * haut[0] + y * haut[1] + z * haut[2]) * E + OY;
        sz[j] = x * f[0] + y * f[1] + z * f[2];
        let a = nv[i], b = nv[i + 1], c = nv[i + 2];
        if (a * f[0] + b * f[1] + c * f[2] > 0) { a = -a; b = -b; c = -c; }
        sn[j * 3] = a; sn[j * 3 + 1] = b; sn[j * 3 + 2] = c;
        sl[j] = Math.max(0, a * lumiere[0] + b * lumiere[1] + c * lumiere[2]);
      }
      const aire = (sx[1] - sx[0]) * (sy[2] - sy[0]) - (sx[2] - sx[0]) * (sy[1] - sy[0]);
      if (Math.abs(aire) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(sx[0], sx[1], sx[2]))), x1 = Math.min(W - 1, Math.ceil(Math.max(sx[0], sx[1], sx[2])));
      const y0 = Math.max(0, Math.floor(Math.min(sy[0], sy[1], sy[2]))), y1 = Math.min(H - 1, Math.ceil(Math.max(sy[0], sy[1], sy[2])));
      const inv = 1 / aire, piece = maillage.p[t] + 1;
      for (let y = y0; y <= y1; y++) {
        const py = y + 0.5;
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const w0 = ((sx[1] - px) * (sy[2] - py) - (sx[2] - px) * (sy[1] - py)) * inv;
          const w1 = ((sx[2] - px) * (sy[0] - py) - (sx[0] - px) * (sy[2] - py)) * inv;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-7 || w1 < -1e-7 || w2 < -1e-7) continue;
          const z = w0 * sz[0] + w1 * sz[1] + w2 * sz[2], i = y * W + x;
          if (!(z < zb[i] - 1e-4)) continue;   // à égalité, la première pièce posée reste : pas de scintillement
          zb[i] = z; pb[i] = piece;
          lb[i] = Math.min(255, (w0 * sl[0] + w1 * sl[1] + w2 * sl[2]) * 255) | 0;
          for (let c = 0; c < 3; c++) nb[3 * i + c] = (w0 * sn[c] + w1 * sn[3 + c] + w2 * sn[6 + c]) * 127 | 0;
        }
      }
    }
    return { W, H, k, zb, pb, lb, nb };
  }

  // Image RGBA : aplats ombrés, fond transparent, arêtes en plus sombre
  function image(r, pieces, vue) {
    const { W, H, zb, pb, lb, nb } = r, N = W * H;
    const bord = new Uint8Array(N), seuil = Math.max(0.05, 5 / (vue.ech * vue.k));
    const marquer = (i, j) => {
      const a = pb[i], b = pb[j];
      if (a !== b) { bord[zb[i] <= zb[j] ? i : j] = 1; return; }
      if (!a) return;
      if (Math.abs(zb[i] - zb[j]) > seuil) { bord[zb[i] <= zb[j] ? i : j] = 1; return; }
      if (nb[3 * i] * nb[3 * j] + nb[3 * i + 1] * nb[3 * j + 1] + nb[3 * i + 2] * nb[3 * j + 2] < 12900) bord[i] = 1;   // plus de 37°
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (x + 1 < W) marquer(i, i + 1);
      if (y + 1 < H) marquer(i, i + W);
    }
    const teintes = pieces.map(p => {
      const c = rgb(p.couleur), clair = p.clair || 0, lut = new Uint8Array(256 * 3);
      for (let l = 0; l < 256; l++) {
        const lum = l / 255, q = clair + 0.62 * lum - (lum < 0.25 ? 0.12 : 0);
        for (let j = 0; j < 3; j++) lut[3 * l + j] = melange(c[j], q);
      }
      return { lut, trait: c.map(v => melange(v, -0.45)) };
    });
    const px = new Uint8ClampedArray(4 * N), gras = (vue.trait || 2) >= 2;
    for (let i = 0; i < N; i++) {
      let a = pb[i], trait = bord[i] === 1;
      // trait épais : le voisin de droite ou du dessous marqué déborde sur ce pixel de la même pièce
      if (gras && a && !trait && ((i % W) + 1 < W && bord[i + 1] && pb[i + 1] === a || i + W < N && bord[i + W] && pb[i + W] === a)) trait = true;
      if (!a) continue;
      const t = teintes[a - 1], o = 4 * i;
      if (trait) { px[o] = t.trait[0]; px[o + 1] = t.trait[1]; px[o + 2] = t.trait[2]; }
      else { const l = 3 * lb[i]; px[o] = t.lut[l]; px[o + 1] = t.lut[l + 1]; px[o + 2] = t.lut[l + 2]; }
      px[o + 3] = 255;
    }
    return px;
  }

  // Cadre utile de l'image (on n'encode que lui)
  function cadre(r) {
    const { W, H, pb } = r;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (pb[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, l: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function pngNode(px, l, h) {
    const zlib = require("zlib"), brut = Buffer.alloc(h * (4 * l + 1));
    const source = Buffer.from(px.buffer, px.byteOffset, px.byteLength);
    for (let y = 0; y < h; y++) source.copy(brut, y * (4 * l + 1) + 1, y * 4 * l, (y + 1) * 4 * l);
    const bloc = (type, data) => {
      const b = Buffer.alloc(12 + data.length);
      b.writeUInt32BE(data.length, 0); b.write(type, 4, "ascii"); data.copy(b, 8);
      let c = 0xffffffff;
      for (let i = 4; i < 8 + data.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
      b.writeUInt32BE((c ^ 0xffffffff) >>> 0, 8 + data.length);
      return b;
    };
    const tete = Buffer.alloc(13);
    tete.writeUInt32BE(l, 0); tete.writeUInt32BE(h, 4); tete[8] = 8; tete[9] = 6;
    const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc("IHDR", tete), bloc("IDAT", zlib.deflateSync(brut, { level: 4 })), bloc("IEND", Buffer.alloc(0))]);
    return "data:image/png;base64," + png.toString("base64");
  }
  function encoder(px, W, c) {
    const out = new Uint8ClampedArray(4 * c.l * c.h);
    for (let y = 0; y < c.h; y++) out.set(px.subarray(4 * ((c.y + y) * W + c.x), 4 * ((c.y + y) * W + c.x + c.l)), 4 * c.l * y);
    if (typeof document === "undefined") return pngNode(out, c.l, c.h);
    const toile = document.createElement("canvas");
    toile.width = c.l; toile.height = c.h;
    toile.getContext("2d").putImageData(new ImageData(out, c.l, c.h), 0, 0);
    return toile.toDataURL("image/png");
  }

  const API = { rasteriser, image, cadre, encoder };
  if (enNode) module.exports = API;
  else racine.RENDU3D = API;
})(typeof window !== "undefined" ? window : this);

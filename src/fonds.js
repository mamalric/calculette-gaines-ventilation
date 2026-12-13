/* Calculette Gaines de ventilation : les fonds de plan. Images gardées dans le navigateur (IndexedDB) et dans le
   fichier du projet ; les PDF sont lus sur place par pdf.js (src/vendor, Apache 2.0). Rien n'est envoyé. */
(function (racine) {
  "use strict";
  const BASE = "calculette_gv", TABLE = "fonds", COTE = 3600;   // grand côté d'un fond rendu, en pixels
  const cache = new Map();
  let base = null, pdfjs = null;

  function ouvrir() {
    if (base) return base;
    base = new Promise((ok, ko) => {
      const d = indexedDB.open(BASE, 1);
      d.onupgradeneeded = () => d.result.createObjectStore(TABLE);
      d.onsuccess = () => ok(d.result);
      d.onerror = () => ko(d.error);
    });
    return base;
  }
  async function ecrire(id, data) {
    cache.set(id, data);
    try {
      const db = await ouvrir();
      await new Promise((ok, ko) => { const t = db.transaction(TABLE, "readwrite"); t.objectStore(TABLE).put(data, id); t.oncomplete = ok; t.onerror = () => ko(t.error); });
      return true;
    } catch (e) { return false; }   // stockage refusé ou plein : le fond reste pour la session
  }
  // Charge en mémoire les fonds dont on a besoin, pour un dessin immédiat
  async function charger(ids) {
    const manquants = ids.filter(id => id && !cache.has(id));
    if (!manquants.length) return;
    try {
      const db = await ouvrir();
      await Promise.all(manquants.map(id => new Promise(ok => {
        const q = db.transaction(TABLE).objectStore(TABLE).get(id);
        q.onsuccess = () => { if (q.result) cache.set(id, q.result); ok(); };
        q.onerror = () => ok();
      })));
    } catch (e) { /* pas de stockage */ }
  }
  const lire = id => cache.get(id) || null;
  const nouvelId = () => "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function enImage(canvas) {
    let data = canvas.toDataURL("image/png");
    if (data.length > 3.5e6) data = canvas.toDataURL("image/jpeg", 0.9);
    return { data, w: canvas.width, h: canvas.height };
  }
  function toile(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.round(w); c.height = Math.round(h);
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    return { c, x };
  }
  function depuisImage(fichier) {
    return new Promise((ok, ko) => {
      const url = URL.createObjectURL(fichier), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 5000 / Math.max(img.naturalWidth, img.naturalHeight));
        const { c, x } = toile(img.naturalWidth * k, img.naturalHeight * k);
        x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(enImage(c));
      };
      img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Image illisible.")); };
      img.src = url;
    });
  }
  async function ouvrirPdf(fichier) {
    if (location.protocol === "file:") throw new Error("La lecture des PDF demande le serveur local : ouvrir la calculette par start.bat.");
    if (!pdfjs) {
      pdfjs = await import("./vendor/pdf.min.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("src/vendor/pdf.worker.min.mjs", document.baseURI).href;
    }
    const ici = d => new URL("src/vendor/" + d, document.baseURI).href;
    // décodeurs des images des plans (JBIG2, JPEG 2000) et polices de base, servis avec la page
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()), isEvalSupported: false, wasmUrl: ici("wasm/"), standardFontDataUrl: ici("standard_fonts/") }).promise;
    async function rendre(numero, cote = COTE) {
      const page = await doc.getPage(numero), v1 = page.getViewport({ scale: 1 });
      const vue = page.getViewport({ scale: cote / Math.max(v1.width, v1.height) });
      const { c, x } = toile(vue.width, vue.height);
      await page.render({ canvas: c, canvasContext: x, viewport: vue }).promise;
      return enImage(c);
    }
    return { pages: doc.numPages, rendre };
  }

  racine.FONDS = { ecrire, charger, lire, nouvelId, depuisImage, ouvrirPdf };
})(this);

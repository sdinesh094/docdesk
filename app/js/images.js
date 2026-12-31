// Logo, signature and picture clean-up. Everything happens on this machine.
const Img = {
  load(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('This picture could not be opened. Use a PNG, JPG, WebP or SVG file.')); i.src = src; }); },
  read(file) { return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('This file could not be read.')); r.readAsDataURL(file); }); },
  canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; },
  // Any picture file -> PNG, no larger than needed for sharp print.
  async open(file, max = 2000) {
    if (!/^image\//.test(file.type) && !/\.(png|jpe?g|webp|svg|gif|bmp)$/i.test(file.name || '')) throw new Error('This is not a picture. Use a PNG, JPG, WebP or SVG file.');
    const svg = /svg/i.test(file.type) || /\.svg$/i.test(file.name || '');
    const i = await this.load(await this.read(file));
    let w = i.naturalWidth || 1000, h = i.naturalHeight || 1000; const k = svg ? max / Math.max(w, h) : Math.min(1, max / Math.max(w, h)); w *= k; h *= k;
    const c = this.canvas(w, h); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  },
  // trim: cut empty edges. clear: make the background see-through, starting from the edges so white parts inside the logo stay.
  async tidy(src, {trim = true, clear = false, max = 1200} = {}) {
    const i = await this.load(src), w = i.naturalWidth, h = i.naturalHeight, c = this.canvas(w, h), g = c.getContext('2d', {willReadFrequently: true});
    g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, w, h), p = d.data;
    const at = (x, y) => (y * w + x) * 4, bg = this.background(p, w, h);
    const isBg = o => p[o + 3] < 12 || (bg && p[o + 3] > 200 && Math.abs(p[o] - bg[0]) + Math.abs(p[o + 1] - bg[1]) + Math.abs(p[o + 2] - bg[2]) < 36);
    if (clear && bg) {
      const seen = new Uint8Array(w * h), q = []; const push = (x, y) => { const n = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && !seen[n] && isBg(n * 4)) { seen[n] = 1; q.push(n); } };
      for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); } for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
      while (q.length) { const n = q.pop(), x = n % w, y = (n - x) / w; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
      const far = 442; // soften the edge pixels next to what was removed, so no pale outline is left
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const n = y * w + x; if (seen[n]) continue; if ((x && seen[n - 1]) || (x < w - 1 && seen[n + 1]) || (y && seen[n - w]) || (y < h - 1 && seen[n + w])) { const o = n * 4, k = Math.hypot(p[o] - bg[0], p[o + 1] - bg[1], p[o + 2] - bg[2]) / far; p[o + 3] = Math.min(p[o + 3], Math.round(255 * clamp(k * 2.2, 0, 1))); } }
      for (let n = 0; n < seen.length; n++) if (seen[n]) p[n * 4 + 3] = 0;
      g.putImageData(d, 0, 0);
    }
    let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
    if (trim) {
      const row = y => { for (let x = 0; x < w; x++) if (!isBg(at(x, y))) return true; return false; }, col = x => { for (let y = y0; y <= y1; y++) if (!isBg(at(x, y))) return true; return false; };
      while (y0 < h && !row(y0)) y0++; if (y0 >= h) { y0 = 0; } else { while (y1 > y0 && !row(y1)) y1--; while (x0 < w && !col(x0)) x0++; while (x1 > x0 && !col(x1)) x1--; }
    }
    const sw = x1 - x0 + 1, sh = y1 - y0 + 1, k = Math.min(1, max / Math.max(sw, sh)), o = this.canvas(sw * k, sh * k), og = o.getContext('2d');
    og.imageSmoothingQuality = 'high'; og.drawImage(c, x0, y0, sw, sh, 0, 0, o.width, o.height);
    return {img: o.toDataURL('image/png'), w: o.width, h: o.height, cut: sw < w || sh < h, plain: !!bg};
  },
  // The background colour, if the four corners agree. null = see-through or no plain background.
  background(p, w, h) {
    const c = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => { const o = (y * w + x) * 4; return [p[o], p[o + 1], p[o + 2], p[o + 3]]; });
    const solid = c.filter(v => v[3] > 200); if (solid.length < 3) return null;
    const a = solid[0]; return solid.every(v => Math.abs(v[0] - a[0]) + Math.abs(v[1] - a[1]) + Math.abs(v[2] - a[2]) < 45) ? a : null;
  },
  async blob(src, type = 'image/png', max = 1400) { const i = await this.load(src), k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = this.canvas(i.naturalWidth * k, i.naturalHeight * k), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, type)); }
};

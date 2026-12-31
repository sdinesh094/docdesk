// Builds the finished PDF. The preview on screen shows this same PDF, so what you see is what prints.
pdfMake.vfs = {}; pdfMake.fonts = {};
for (const f in FONTS) { pdfMake.fonts[f] = {}; for (const s of ['normal', 'bold', 'italics', 'bolditalics']) { const n = f + '-' + s; pdfMake.vfs[n] = FONTS[f].files[s]; pdfMake.fonts[f][s] = n; } }

const footerHeight = (doc, co) => { const img = doc.footer && co.footerImg; return img ? footerImgSize(co, 500).h + 14 : 0; };
const footerImgSize = (co, w) => { const i = co.footerImg, h = Math.min(46, w * i.h / i.w); return {h, w: h * i.w / i.h}; };
function letterDef(doc, co, content, final) {
  const P = PAPER[doc.paper] || PAPER.LETTER, W = P.w, H = P.h, first = doc.header === 'first', art = headerPdf(co, doc.paper), top = co.layout.height, plain = MARGIN;
  const size = clamp(+doc.size || 10, 8, 14), font = FONTS[doc.font] ? doc.font : co.layout.font, F = FONTS[font], lh = k => k / (F.asc + F.desc), fh = footerHeight(doc, co), text = doc.footer ? (doc.footerText || '').trim() : '';
  const bottom = (text || doc.numbers || fh ? 50 : 44) + fh, images = {}; if (co.logo?.img) images.logo = co.logo.img; if (fh) images.foot = co.footerImg.img;
  const small = 8.5, line = s => runs(s, font).map(r => ({text: r.t, font: r.f}));
  return {W, H, top, plain, bottom, first, def: {
    info: {title: doc.title || 'Document', author: co.name || 'DocDesk', creator: 'DocDesk', producer: 'DocDesk'}, compress: true, images,
    pageSize: {width: W, height: H}, pageMargins: [MARGIN, first ? plain : top, MARGIN, bottom],
    background: p => first && p > 1 ? null : {stack: art.map(a => ({...copy(a), style: 'dd'}))}, // drawn on the full page, so no part of it can be cut off
    footer: (p, n) => { // measured from the top of the footer area
      const s = []; if (fh) { const z = footerImgSize(co, 500); s.push({style: 'dd', image: 'foot', width: z.w, height: z.h, absolutePosition: {x: (W - z.w) / 2, y: bottom - 22 - z.h}}); }
      const y = bottom - 38 - fh; if (text) s.push({style: 'dd', text: line(text), fontSize: small, color: '#5a6470', lineHeight: 1, absolutePosition: {x: MARGIN, y}});
      if (doc.numbers) { const t = `Page ${p} of ${n}`; s.push({style: 'dd', text: t, fontSize: small, color: '#5a6470', lineHeight: 1, noWrap: true, absolutePosition: {x: W - MARGIN - widthOf(t, font, small, false), y}}); }
      return s.length ? {stack: s} : null;
    },
    content: [...(first ? [{text: ' ', fontSize: 1, lineHeight: 1, margin: [0, Math.max(0, top - plain - 1.4), 0, 0]}] : []), ...content],
    defaultStyle: {font, fontSize: size, lineHeight: lh(1.46), color: '#222222'},
    styles: {dd: {}, h1: {fontSize: size * 1.7, bold: true, color: co.layout.accent, lineHeight: lh(1.28), margin: [0, size * .5, 0, size * .8]}, h2: {fontSize: size * 1.15, bold: true, color: co.layout.accent, margin: [0, size * .5, 0, size * .3]}, h3: {fontSize: size, bold: true, margin: [0, size * .3, 0, size * .2]}},
    // never leave a heading alone at the bottom of a page
    pageBreakBefore: (n, after) => n.headlineLevel === 1 && n.startPosition.top > H * .4 && !after.some(x => x.style !== 'dd' && (x.text || x.table || x.ul || x.ol || x.image))
  }};
}
// pdfmake reports some problems outside its promise, so listen for them while it works.
const renderDef = def => new Promise((ok, no) => {
  const bad = e => { end(); no(e.reason || e.error || new Error('The page could not be drawn.')); }, end = () => { removeEventListener('error', bad); removeEventListener('unhandledrejection', bad); };
  addEventListener('error', bad); addEventListener('unhandledrejection', bad);
  try { pdfMake.createPdf(def).getBuffer(b => { end(); ok(new Uint8Array(b)); }); } catch (e) { end(); no(e); }
});

async function buildPdf(doc, co, {final = false} = {}) {
  if (doc.kind === 'pdf') return buildFromPdf(doc, co, final);
  const font = FONTS[doc.font] ? doc.font : co.layout.font, W = PAPER[doc.paper].w, vals = {...autoBlanks(co), ...Object.fromEntries(Object.entries(doc.blanks || {}).filter(([, v]) => String(v).trim()))};
  const body = toPdf(doc.html || '', {vals, font, size: clamp(+doc.size || 10, 8, 14), accent: co.layout.accent, width: W - 2 * MARGIN, final});
  return renderDef(letterDef(doc, co, body.length ? body : [' '], final).def);
}
// ---- Someone else's PDF under our letterhead ----
const openPdf = bytes => pdfjsLib.getDocument({data: bytes.slice(), isEvalSupported: false}).promise;
// Finds the printed area of each page, so empty margins do not waste space. Boxes are fractions of the page: {x, y, w, h}, y from the top.
async function printedAreas(bytes) {
  const pdf = await openPdf(bytes), out = [];
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const pg = await pdf.getPage(n), v1 = pg.getViewport({scale: 1}), v = pg.getViewport({scale: Math.min(1.2, 700 / v1.width)}), c = Img.canvas(v.width, v.height), g = c.getContext('2d', {willReadFrequently: true});
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await pg.render({canvasContext: g, viewport: v}).promise;
      const d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const o = (y * c.width + x) * 4; if (d[o] < 246 || d[o + 1] < 246 || d[o + 2] < 246) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      const pad = 3, W = c.width, H = c.height; out.push({w: v1.width, h: v1.height, box: x1 < 0 ? null : {x: Math.max(0, x0 - pad) / W, y: Math.max(0, y0 - pad) / H, w: (Math.min(W, x1 + pad) - Math.max(0, x0 - pad)) / W, h: (Math.min(H, y1 + pad) - Math.max(0, y0 - pad)) / H}});
      pg.cleanup();
    }
  } finally { pdf.destroy(); }
  return out;
}
const FULL = {x: 0, y: 0, w: 1, h: 1};
// Same crop for pages of the same size, so text stays the same size from page to page.
function cropFor(doc, i) {
  const s = doc.pdf, p = s.pages[i]; if (s.crop?.[i]) return s.crop[i]; if (s.crop?.all) return s.crop.all; if (s.trim === false) return FULL;
  const same = s.pages.filter((q, j) => Math.abs(q.w - p.w) < 2 && Math.abs(q.h - p.h) < 2 && q.box).map(q => q.box); if (!same.length) return FULL;
  const x = Math.min(...same.map(b => b.x)), r = Math.max(...same.map(b => b.x + b.w)), bt = p.box || FULL; return {x, w: r - x, y: bt.y, h: bt.h};
}
// Comments, stamps, form entries and signatures sit on top of a page. Copy their picture into the page so they are not lost.
function flattenNotes(src, page) {
  const {PDFName, PDFDict, PDFArray, PDFRef, PDFStream} = PDFLib, ctx = src.context; let list; try { list = page.node.Annots(); } catch { return 0; } if (!list) return 0;
  const num = a => a.asArray().map(x => ctx.lookup(x).asNumber()), ops = []; let lost = 0;
  for (let i = 0; i < list.size(); i++) try {
    const a = ctx.lookup(list.get(i), PDFDict), sub = a.get(PDFName.of('Subtype'))?.toString(); if (sub === '/Link' || sub === '/Popup') continue;
    const fl = a.get(PDFName.of('F')), f = fl ? ctx.lookup(fl).asNumber() : 0; if (f & 2 || f & 32) continue;
    let ref = ctx.lookup(a.get(PDFName.of('AP')))?.get?.(PDFName.of('N')), ap = ctx.lookup(ref);
    if (ap instanceof PDFDict) { const st = a.get(PDFName.of('AS')); ref = st && ap.get(st); ap = ref && ctx.lookup(ref); if (st?.toString() === '/Off' && !ap) continue; }
    if (!(ap instanceof PDFStream) || !(ref instanceof PDFRef)) { if (!(sub === '/Widget' && !a.get(PDFName.of('V')))) lost++; continue; }
    const r = num(ctx.lookup(a.get(PDFName.of('Rect')), PDFArray)), bb = num(ctx.lookup(ap.dict.get(PDFName.of('BBox')), PDFArray)), mm = ap.dict.get(PDFName.of('Matrix')), m = mm ? num(ctx.lookup(mm, PDFArray)) : [1, 0, 0, 1, 0, 0];
    const pts = [[bb[0], bb[1]], [bb[2], bb[1]], [bb[0], bb[3]], [bb[2], bb[3]]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]), lo = k => Math.min(...pts.map(p => p[k])), hi = k => Math.max(...pts.map(p => p[k]));
    const sx = (Math.max(r[0], r[2]) - Math.min(r[0], r[2])) / (hi(0) - lo(0) || 1), sy = (Math.max(r[1], r[3]) - Math.min(r[1], r[3])) / (hi(1) - lo(1) || 1), tx = Math.min(r[0], r[2]) - lo(0) * sx, ty = Math.min(r[1], r[3]) - lo(1) * sy;
    ap.dict.set(PDFName.of('Type'), PDFName.of('XObject')); ap.dict.set(PDFName.of('Subtype'), PDFName.of('Form'));
    const key = page.node.newXObject('DDNote', ref); ops.push(`q ${sx} 0 0 ${sy} ${tx} ${ty} cm ${key} Do Q`);
  } catch { lost++; }
  if (ops.length) { page.node.normalize(); const s = ctx.register(ctx.stream('q')), e = ctx.register(ctx.stream('Q ' + ops.join('\n'))); page.node.wrapContentStreams(s, e); }
  return lost;
}
async function buildFromPdf(doc, co, final) {
  const s = doc.pdf, count = s?.pages?.length || 0, L = letterDef(doc, co, count ? s.pages.map((_, i) => ({text: ' ', fontSize: 1, lineHeight: 1, ...(i ? {pageBreak: 'before'} : {})})) : [' '], final);
  L.def.content = count ? s.pages.map((_, i) => ({text: ' ', fontSize: 1, lineHeight: 1, ...(i ? {pageBreak: 'before'} : {})})) : [{text: ' '}];
  const base = await renderDef(L.def); if (!count) return base;
  const {PDFDocument, PDFName, PDFString, PDFDict, PDFArray} = PDFLib, out = await PDFDocument.load(base, {updateMetadata: false}), src = await loadSource(s.bytes), pages = src.getPages();
  try { if (src.getForm().getFields().length) src.getForm().updateFieldAppearances(); } catch {}
  for (let i = 0; i < count; i++) {
    const pg = pages[i], rot = ((pg.getRotation().angle % 360) + 360) % 360, bx = pg.getCropBox(), c = cropFor(doc, i), withHead = !L.first || i === 0;
    flattenNotes(src, pg);
    // the crop is given for the page as you see it; turn it back into the page's own directions
    const f = rot === 90 ? {x: c.y, y: c.x, w: c.h, h: c.w} : rot === 180 ? {x: 1 - c.x - c.w, y: c.y, w: c.w, h: c.h} : rot === 270 ? {x: 1 - c.y - c.h, y: 1 - c.x - c.w, w: c.h, h: c.w} : {x: c.x, y: 1 - c.y - c.h, w: c.w, h: c.h};
    const box = {left: bx.x + f.x * bx.width, bottom: bx.y + f.y * bx.height, right: bx.x + (f.x + f.w) * bx.width, top: bx.y + (f.y + f.h) * bx.height};
    const w = box.right - box.left, h = box.top - box.bottom, turned = rot === 90 || rot === 270, vw = turned ? h : w, vh = turned ? w : h;
    const m = rot === 90 ? [0, -1, 1, 0, -box.bottom, box.right] : rot === 180 ? [-1, 0, 0, -1, box.right, box.top] : rot === 270 ? [0, 1, -1, 0, box.top, -box.left] : [1, 0, 0, 1, -box.left, -box.bottom];
    const emb = await out.embedPage(pg, box, m), top = withHead ? L.top : L.plain, fullPage = c.w > .97 && c.h > .97, side = fullPage ? 18 : MARGIN, bw = L.W - 2 * side, bh = L.H - top - (fullPage && !doc.footer && !doc.numbers ? 18 : L.bottom);
    const fit = q => { const cc = cropFor(doc, q), pp = s.pages[q], t2 = !L.first || q === 0 ? L.top : L.plain; return Math.min(1, bw / (cc.w * pp.w), (L.H - t2 - L.bottom) / (cc.h * pp.h)); };
    const like = s.pages.map((q, j) => j).filter(j => Math.abs(s.pages[j].w - s.pages[i].w) < 2 && Math.abs(s.pages[j].h - s.pages[i].h) < 2), k = Math.min(1, bw / vw, bh / vh, ...(fullPage ? [] : like.map(fit)));
    const dw = vw * k, dh = vh * k, x = fullPage ? side + (bw - dw) / 2 : clamp(c.x * L.W, side, L.W - side - dw), y = L.H - top - dh, target = out.getPage(i);
    target.drawPage(emb, {x, y, xScale: k, yScale: k});
    if (!rot) carryLinks(src, pg, out, target, box, x, y, k);
  }
  return out.save({useObjectStreams: false});
}
function carryLinks(src, pg, out, target, box, x, y, k) {
  const {PDFName, PDFString, PDFHexString, PDFDict, PDFArray} = PDFLib; let list; try { list = pg.node.Annots(); } catch { return; } if (!list) return;
  for (let i = 0; i < list.size(); i++) try {
    const a = src.context.lookup(list.get(i), PDFDict), act = src.context.lookup(a.get(PDFName.of('A'))), u = act && src.context.lookup(act.get(PDFName.of('URI'))); if (!u) continue;
    const url = u.decodeText ? u.decodeText() : u.asString(); if (!/^(https?:|mailto:|tel:)/i.test(url)) continue;
    const r = src.context.lookup(a.get(PDFName.of('Rect')), PDFArray).asArray().map(v => src.context.lookup(v).asNumber()); if (r[0] < box.left || r[2] > box.right || r[1] < box.bottom || r[3] > box.top) continue;
    const ref = out.context.register(out.context.obj({Type: 'Annot', Subtype: 'Link', Border: [0, 0, 0], Rect: [x + (r[0] - box.left) * k, y + (r[1] - box.bottom) * k, x + (r[2] - box.left) * k, y + (r[3] - box.bottom) * k], A: {Type: 'Action', S: 'URI', URI: PDFString.of(url)}})); target.node.addAnnot(ref);
  } catch {}
}
async function loadSource(bytes) {
  try { return await PDFLib.PDFDocument.load(bytes, {updateMetadata: false}); }
  catch (e) { throw new Error(/encrypt/i.test(e.message) ? 'This PDF is locked with a password. Open it, save an unlocked copy, then upload that.' : 'This PDF could not be opened. Try saving it again from the program that made it.'); }
}
async function importPdf(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!String.fromCharCode(...bytes.subarray(0, 1024)).includes('%PDF')) throw new Error('This is not a PDF file.');
  const src = await loadSource(bytes); if (src.getPageCount() > 200) throw new Error('This PDF has more than 200 pages. Split it into smaller files first.');
  let lost = 0; for (const p of src.getPages()) lost += flattenNotes(src, p);
  return {name: file.name, bytes, pages: await printedAreas(bytes), trim: true, crop: {}, lost};
}
// ---- Preview ----
const Preview = {
  seq: 0,
  async show(bytes, box, label) {
    const me = ++this.seq, pdf = await openPdf(bytes), list = [];
    try {
      const wide = Math.min(box.clientWidth || 600, 760), dpr = Math.min(2, window.devicePixelRatio || 1);
      for (let n = 1; n <= pdf.numPages; n++) {
        if (me !== this.seq) return null;
        const pg = await pdf.getPage(n), v = pg.getViewport({scale: wide * dpr / pg.getViewport({scale: 1}).width}), c = Img.canvas(v.width, v.height);
        c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Page ${n} of ${pdf.numPages}`); await pg.render({canvasContext: c.getContext('2d'), viewport: v}).promise; list.push(c);
        if (n === 30) break;
      }
      if (me !== this.seq) return null; box.replaceChildren(...list); return pdf.numPages;
    } finally { pdf.destroy(); }
  }
};

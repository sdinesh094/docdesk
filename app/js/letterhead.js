// The letterhead: where each part sits, how it is drawn on screen (SVG) and in the PDF.
// Sizes are in points (72 = 1 inch). x runs from 0 (left page margin) to 1 (right page margin), so one layout fits both US Letter and A4.
const PAPER = {LETTER: {w: 612, h: 792, name: 'US Letter'}, A4: {w: 595.28, h: 841.89, name: 'A4'}};
const MARGIN = 54, FALLBACK = 'Plain Sans';
const PARTS = {logo: 'Logo', name: 'Company name', address: 'Address', contact: 'Phone, email, website', extra: 'Extra line'};
const T = (x, y, o = {}) => ({on: true, x, y, size: 9.5, bold: false, color: '#222222', align: 'left', flow: 'stack', font: '', gap: 13, ...o});
const base = (height, blocks, more = {}) => ({height, font: 'Open Sans', accent: '#17324f', blocks: {extra: T(0, 0, {on: false, size: 8.5}), ...blocks}, line: {on: false, y: height - 14, color: '#17324f', size: 1, wide: false}, band: {on: false, height: 14, color: '#17324f'}, ...more});
const PRESETS = [
  {id: 'columns', name: 'Three columns', layout: base(95, {logo: {on: true, x: 0, y: 24, h: 39, align: 'left'}, name: T(.3623, 38.5, {size: 10, bold: true}), address: T(.3623, 51.5), contact: T(.8012, 38.5), extra: T(.3623, 77.5, {on: false, size: 8.5})})},
  {id: 'left', name: 'Logo and name left', layout: base(104, {logo: {on: true, x: 0, y: 26, h: 44, align: 'left'}, name: T(.112, 45, {size: 15, bold: true, color: '#17324f'}), address: T(.112, 60, {flow: 'row', size: 9}), contact: T(1, 38.5, {align: 'right', size: 9}), extra: T(.112, 73, {on: false, size: 8.5})}, {line: {on: true, y: 84, color: '#17324f', size: 1, wide: false}})},
  {id: 'centre', name: 'Centred', layout: base(134, {logo: {on: true, x: .5, y: 22, h: 42, align: 'center'}, name: T(.5, 81, {size: 13, bold: true, align: 'center', color: '#17324f'}), address: T(.5, 95, {align: 'center', flow: 'row', size: 9}), contact: T(.5, 108, {align: 'center', flow: 'row', size: 9}), extra: T(.5, 121, {on: false, align: 'center', size: 8.5})})},
  {id: 'right', name: 'Logo on the right', layout: base(100, {logo: {on: true, x: 1, y: 26, h: 42, align: 'right'}, name: T(0, 38.5, {size: 13, bold: true, color: '#17324f'}), address: T(0, 53, {flow: 'row', size: 9}), contact: T(0, 66, {flow: 'row', size: 9}), extra: T(0, 79, {on: false, size: 8.5})})},
  {id: 'band', name: 'Colour strip', layout: base(108, {logo: {on: true, x: 0, y: 34, h: 40, align: 'left'}, name: T(1, 47, {size: 13, bold: true, align: 'right', color: '#17324f'}), address: T(1, 61, {align: 'right', flow: 'row', size: 9}), contact: T(1, 74, {align: 'right', flow: 'row', size: 9}), extra: T(1, 87, {on: false, align: 'right', size: 8.5})}, {band: {on: true, height: 14, color: '#17324f'}})},
  {id: 'slim', name: 'Slim, one row', layout: base(78, {logo: {on: true, x: 0, y: 20, h: 26, align: 'left'}, name: T(.075, 38, {size: 12, bold: true}), address: T(1, 31, {align: 'right', flow: 'row', size: 8}), contact: T(1, 43, {align: 'right', flow: 'row', size: 8}), extra: T(.075, 49, {on: false, size: 8})}, {line: {on: true, y: 58, color: '#c9ced6', size: .8, wide: false}})}
];
const COLOR = /^#[0-9a-f]{6}$/i;
// Every layout, whether dragged, restored from a backup or suggested by Claude, passes through here.
function cleanLayout(l, was) {
  const w = was || PRESETS[0].layout, n = (v, lo, hi, d) => { const f = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? parseFloat(v) : NaN; return Number.isFinite(f) ? clamp(Math.round(f * 1e4) / 1e4, lo, hi) : d; };
  const col = (v, d) => COLOR.test(v) ? v.toLowerCase() : d, one = (v, set, d) => set.includes(v) ? v : d, b = (v, d) => typeof v === 'boolean' ? v : d;
  l = l && typeof l === 'object' ? l : {};
  const out = {height: n(l.height, 40, 260, w.height), font: one(l.font, Object.keys(FONTS), w.font), accent: col(l.accent, w.accent), blocks: {}};
  for (const k of Object.keys(PARTS)) {
    const v = l.blocks?.[k] || {}, d = w.blocks[k];
    out.blocks[k] = {on: b(v.on, d.on), x: n(v.x, -.12, 1.12, d.x), y: n(v.y, 0, 250, d.y), align: one(v.align, ['left', 'center', 'right'], d.align)};
    if (k === 'logo') out.blocks[k].h = n(v.h, 8, 200, d.h);
    else Object.assign(out.blocks[k], {size: n(v.size, 6, 40, d.size), gap: n(v.gap, 7, 48, d.gap), bold: b(v.bold, d.bold), color: col(v.color, d.color), flow: one(v.flow, ['stack', 'row'], d.flow), font: v.font === '' ? '' : one(v.font, Object.keys(FONTS), d.font)});
  }
  const li = l.line || {}, ba = l.band || {};
  out.line = {on: b(li.on, w.line.on), y: n(li.y, 0, 256, w.line.y), color: col(li.color, w.line.color), size: n(li.size, .3, 8, w.line.size), wide: b(li.wide, w.line.wide)};
  out.band = {on: b(ba.on, w.band.on), height: n(ba.height, 2, 200, w.band.height), color: col(ba.color, w.band.color)};
  return out;
}
const web = u => { u = String(u || '').trim(); return u ? (/^https?:\/\//i.test(u) ? u : 'https://' + u) : ''; };
function partLines(co, k) {
  const c = v => String(v || '').trim();
  if (k === 'name') return c(co.name) ? [{t: c(co.name)}] : [];
  if (k === 'address') return c(co.address).split('\n').map(s => s.trim()).filter(Boolean).map(t => ({t}));
  if (k === 'extra') return c(co.extra).split('\n').map(s => s.trim()).filter(Boolean).map(t => ({t}));
  return [c(co.phone) && {t: c(co.phone), link: 'tel:' + c(co.phone).replace(/[^\d+]/g, '')}, c(co.email) && {t: c(co.email), link: 'mailto:' + c(co.email)}, c(co.website) && {t: c(co.website).replace(/^https?:\/\//i, '').replace(/\/$/, ''), link: web(co.website)}].filter(Boolean);
}
const has = {}; for (const f in FONTS) has[f] = c => { for (const [a, b] of FONTS[f].has) { if (c < a) return false; if (c <= b) return true; } return false; };
// Split text into runs, borrowing a font for characters the chosen one lacks (such as the rupee sign in Open Sans).
function runs(text, font) {
  const out = []; for (const ch of text) { const c = ch.codePointAt(0), f = c < 33 || c === 0xad || has[font](c) ? font : has[FALLBACK](c) ? FALLBACK : font; const l = out[out.length - 1]; if (l && (l.f === f || /\s/.test(ch))) l.t += ch; else out.push({t: ch, f}); } return out;
}
const missing = text => [...new Set([...String(text)].filter(ch => { const c = ch.codePointAt(0); return c > 32 && c !== 0xad && c !== 0x200b && !has[FALLBACK](c) && !has['Open Sans'](c); }))];
const ruler = document.createElement('canvas').getContext('2d');
const css = (f, bold) => `${bold ? 700 : 400} 100px "DD ${f}"`;
const widthOf = (t, font, size, bold) => runs(t, font).reduce((w, r) => { ruler.font = css(r.f, bold); return w + ruler.measureText(r.t).width; }, 0) * size / 100;
const SEP = '   |   ';

// Works out every line and box. Used by the screen, the PDF and the overlap check, so they always agree.
function measure(co, paper) {
  const L = co.layout, W = PAPER[paper].w, X = f => MARGIN + f * (W - 2 * MARGIN), out = {W, text: [], boxes: {}, logo: null};
  for (const k of Object.keys(PARTS)) {
    const b = L.blocks[k]; if (!b?.on) continue;
    const at = w => X(b.x) - (b.align === 'right' ? w : b.align === 'center' ? w / 2 : 0);
    if (k === 'logo') { if (!co.logo?.img) continue; const w = b.h * co.logo.w / co.logo.h; out.logo = out.boxes.logo = {x: at(w), y: b.y, w, h: b.h}; continue; }
    const lines = partLines(co, k); if (!lines.length) continue;
    const font = b.font || L.font; let left = 1e9, right = -1e9, last = b.y; const top = b.y - b.size * .8;
    const put = (parts, y) => {
      const w = parts.reduce((s, p) => s + (p.w = widthOf(p.t, font, b.size, b.bold)), 0); let x = at(w); left = Math.min(left, x); right = Math.max(right, x + w); last = y;
      for (const p of parts) { let px = x; for (const r of runs(p.t, font)) { const rw = widthOf(r.t, r.f, b.size, b.bold); out.text.push({k, t: r.t, x: px, y, w: rw, font: r.f, size: b.size, bold: b.bold, color: p.sep ? '#9aa1ab' : b.color, link: p.link}); px += rw; } x += p.w; }
    };
    if (b.flow === 'row') put(lines.flatMap((p, i) => i ? [k === 'address' || k === 'extra' ? {t: ', '} : {t: SEP, sep: true}, p] : [p]), b.y); else lines.forEach((p, i) => put([p], b.y + i * b.gap));
    out.boxes[k] = {x: left, y: top, w: right - left, h: last + b.size * .24 - top};
  }
  return out;
}
function problems(co, paper) {
  const m = measure(co, paper), ks = Object.keys(m.boxes), P = {...PARTS, contact: 'Contact details'}, out = [];
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const a = m.boxes[ks[i]], b = m.boxes[ks[j]]; if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1) out.push(`${P[ks[i]]} overlaps ${P[ks[j]].toLowerCase()}.`); }
  for (const k of ks) { const b = m.boxes[k]; if (b.x < 17 || b.x + b.w > m.W - 17 || b.y < 8) out.push(`${P[k]} is too close to the paper edge, so a printer may cut it off.`); if (b.y + b.h > co.layout.height - 2) out.push(`${P[k]} runs into the document text. Move the “text starts here” line down.`); }
  return out;
}
const svgText = t => `<text x="${t.x.toFixed(2)}" y="${t.y.toFixed(2)}" font-family="'DD ${t.font}'" font-size="${t.size}" font-weight="${t.bold ? 700 : 400}" fill="${t.color}" xml:space="preserve">${esc(t.t)}</text>`;
function headerArt(co, paper) {
  const L = co.layout, m = measure(co, paper), W = m.W; let s = '';
  if (L.band.on) s += `<rect width="${W}" height="${L.band.height}" fill="${L.band.color}"/>`;
  if (m.logo) s += `<image href="${co.logo.img}" x="${m.logo.x}" y="${m.logo.y}" width="${m.logo.w}" height="${m.logo.h}"/>`;
  s += m.text.map(svgText).join('');
  if (L.line.on) s += `<rect x="${L.line.wide ? 0 : MARGIN}" y="${L.line.y}" width="${L.line.wide ? W : W - 2 * MARGIN}" height="${L.line.size}" fill="${L.line.color}"/>`;
  return {s, m};
}
const headerSvg = (co, paper, height) => { const h = height || co.layout.height, a = headerArt(co, paper); return `<svg class="lh" viewBox="0 0 ${a.m.W} ${h}" role="img" aria-label="Letterhead of ${esc(co.name)}">${a.s}</svg>`; };
// The same thing as PDF drawing instructions.
function headerPdf(co, paper) {
  const L = co.layout, m = measure(co, paper), W = m.W, at = (x, y) => ({absolutePosition: {x, y}}), out = [];
  if (L.band.on) out.push({canvas: [{type: 'rect', x: 0, y: 0, w: W, h: L.band.height, color: L.band.color}], ...at(0, 0)});
  if (m.logo) out.push({image: 'logo', width: m.logo.w, height: m.logo.h, ...at(m.logo.x, m.logo.y)});
  for (const t of m.text) out.push({text: t.t, font: t.font, fontSize: t.size, bold: t.bold, color: t.color, link: t.link, lineHeight: 1, noWrap: true, preserveLeadingSpaces: true, preserveTrailingSpaces: true, ...at(t.x, t.y - FONTS[t.font].asc * t.size)});
  if (L.line.on) out.push({canvas: [{type: 'rect', x: 0, y: 0, w: L.line.wide ? W : W - 2 * MARGIN, h: L.line.size, color: L.line.color}], ...at(L.line.wide ? 0 : MARGIN, L.line.y)});
  return out;
}
const newCompany = (o = {}) => ({id: 'co' + uid(), name: '', address: '', phone: '', email: '', website: '', extra: '', logo: null, sign: null, footerText: '', footerImg: null, paper: 'LETTER', layout: copy(PRESETS[0].layout), updated: Date.now(), ...o});
async function loadFonts() {
  const jobs = []; for (const f in FONTS) for (const [st, w, s] of [['normal', '400', 'normal'], ['bold', '700', 'normal'], ['italics', '400', 'italic'], ['bolditalics', '700', 'italic']]) { const ff = new FontFace('DD ' + f, unb64(FONTS[f].files[st]), {weight: w, style: s}); document.fonts.add(ff); jobs.push(ff.load()); }
  await Promise.all(jobs);
}

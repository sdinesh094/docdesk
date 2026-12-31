// Makes a document from the information in a text file or PDF.
const FILES = '.txt,.md,.text,.pdf,text/plain,application/pdf';
async function readFile(file, co) {
  const u = new Uint8Array(await file.arrayBuffer()), head = String.fromCharCode(...u.subarray(0, 1024)), name = file.name || 'your file';
  if (!u.length) throw new Error('This file is empty.');
  if (head.includes('%PDF')) return {name, pdf: true, bytes: u, ...await readPdf(u, co)};
  if (head.startsWith('PK') || head.startsWith('\u00d0\u00cf')) throw new Error('This looks like a Word or Excel file. In Word, choose File, Save as, PDF, and upload that. You can also copy the text and paste it into a document.');
  if (head.startsWith('{\\rtf')) throw new Error('This is a rich text file. Save it as plain text or PDF, then upload that.');
  let t; if (u[0] === 0xff && u[1] === 0xfe) t = new TextDecoder('utf-16le').decode(u); else if (u[0] === 0xfe && u[1] === 0xff) t = new TextDecoder('utf-16be').decode(u);
  else try { t = new TextDecoder('utf-8', {fatal: true}).decode(u); } catch { t = new TextDecoder('windows-1252').decode(u); }
  if (/\u0000/.test(t)) throw new Error('This is not a text file or a PDF.');
  t = t.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').trim(); if (!t) throw new Error('This file is empty.');
  return {name, pdf: false, text: t, html: fromText(t), footer: ''};
}

// ---- Reading the words of a PDF, with their headings, lists and tables ----
async function readPdf(bytes, co) {
  await loadSource(bytes); // gives a clear message for locked or broken files
  const pdf = await openPdf(bytes), pages = [], count = pdf.numPages; let odd = 0;
  try {
    for (let n = 1; n <= count; n++) {
      const pg = await pdf.getPage(n), v = pg.getViewport({scale: 1}), tc = await pg.getTextContent(); await pg.getOperatorList(); const fonts = {};
      const font = f => fonts[f] ||= (() => { try { const o = pg.commonObjs.get(f), s = o.name || ''; return {b: !!(o.bold || o.black) || /bold|black|heavy|semibd|demi/i.test(s), i: !!o.italic || /ital|obliq/i.test(s)}; } catch { return {b: false, i: false}; } })();
      const items = tc.items.filter(i => i.str && i.str.trim()).map(i => { i.str = i.str.replace(/[\uf0b7\uf0a7\uf0d8]/g, '•').replace(/[\ue000-\uf8ff\ufffd\u0000-\u0008]/g, () => { odd++; return '□'; }); const m = pdfjsLib.Util.transform(v.transform, i.transform); return {s: i.str, x: m[4], y: m[5], w: i.width, size: Math.hypot(m[2], m[3]), f: i.fontName, level: Math.abs(m[1]) < .02 * Math.hypot(m[0], m[1]), ...font(i.fontName)}; }).filter(i => i.level && i.size > 2).sort((a, b) => a.y - b.y || a.x - b.x);
      const lines = []; for (const it of items) { const l = lines.find(l => Math.abs(l.y - it.y) < Math.max(l.size, it.size) * .4); if (l) { l.items.push(it); l.size = Math.max(l.size, it.size); } else lines.push({y: it.y, size: it.size, items: [it]}); }
      for (const l of lines) {
        l.items.sort((a, b) => a.x - b.x); l.segs = []; l.page = n; l.at = l.y / v.height; l.W = v.width;
        for (const it of l.items) { const s = l.segs[l.segs.length - 1], gap = s ? it.x - s.r : 0; if (s && gap < l.size * 1.5) { const sp = gap > l.size * .14 && !/\s$/.test(s.t) && !/^\s/.test(it.s) ? ' ' : ''; s.t += sp + it.s; s.runs.push({t: sp + it.s, b: it.b, i: it.i}); s.r = Math.max(s.r, it.x + it.w); } else l.segs.push({x: it.x, r: it.x + it.w, t: it.s, runs: [{t: it.s, b: it.b, i: it.i}]}); }
        // a bullet or number standing in front of its text belongs to it
        if (l.segs.length > 1 && /^\s*([•▪●◦‣·○■–\-*o\uf0b7\uf0a7]|\(?(\d{1,2}|[a-z])[.)])\s*$/i.test(l.segs[0].t)) { const [a, c, ...rest] = l.segs; l.segs = [{x: a.x, r: c.r, t: a.t.trim() + ' ' + c.t, runs: [{t: a.t.trim() + ' ', b: a.runs[0].b}, ...c.runs], tx: c.x}, ...rest]; }
        l.x = l.segs[0].x; l.r = l.segs[l.segs.length - 1].r; l.t = l.segs.map(s => s.t.trim()).join('\t'); l.b = l.items.every(i => i.b); l.f = l.items.every(i => i.f === l.items[0].f && !i.i) ? n + l.items[0].f : '';
      }
      lines.sort((a, b) => a.y - b.y); pages.push(lines); pg.cleanup();
    }
  } finally { pdf.destroy(); }
  const every = pages.flat(), sizes = {}, chars = every.reduce((s, l) => s + l.t.length, 0); if (chars < 12 * count || odd > chars * .2) return {text: '', html: '', footer: '', scanned: true, count};
  for (const l of every) { const k = Math.round(l.size * 2) / 2; sizes[k] = (sizes[k] || 0) + l.t.length; }
  const body = +Object.entries(sizes).sort((a, b) => b[1] - a[1])[0][0], norm = s => s.toLowerCase().replace(/^https?:\/\//, '').replace(/[\s,.|]+/g, ' ').trim();
  // Leave out page numbers, lines repeated on every page, and our own letterhead if it is already in the file.
  const mine = new Set(co ? [co.name, co.phone, co.email, co.website, co.extra, co.address.split('\n').join(' '), ...co.address.split('\n')].filter(Boolean).map(norm) : []), seen = {}, key = l => norm(l.t) + '@' + Math.round(l.at * 60);
  for (const p of pages) for (const k of new Set(p.map(key))) seen[k] = (seen[k] || 0) + 1;
  const foot = [], lines = pages.flatMap(p => p.filter(l => {
    if (l.at > .85 || l.at < .1) { l.segs = l.segs.filter(s => !/^\s*(page\s*)?\d+(\s*(of|\/)\s*\d+)?\s*$/i.test(s.t)); if (!l.segs.length) return false; l.t = l.segs.map(s => s.t.trim()).join('\t'); }
    if (l.at < .25 && l.segs.every(s => mine.has(norm(s.t)))) return false;
    const again = count > 1 && seen[key(l)] >= Math.max(2, count * .6); if (l.at > .88 && (again || l.size < body * .93)) { if (!foot.includes(l.t)) foot.push(l.t); return false; } return !(again && l.at < .16);
  }));
  // the font most lines use on each page; a short line in another font is a heading
  const usual = {}; for (const l of every) if (l.f) { const u = usual[l.page] ||= {}; u[l.f] = (u[l.f] || 0) + l.t.length; }
  for (const l of every) { const u = Object.entries(usual[l.page] || {}).sort((a, b) => b[1] - a[1])[0]; l.other = !!(l.f && u && u[0] !== l.f); }
  const out = shape(lines, body); if (!out.text) return {text: '', html: '', footer: '', scanned: true, count};
  return {...out, odd, footer: foot.join('  ').replace(/\t/g, '  ').slice(0, 200), count};
}
function shape(lines, body) {
  if (!lines.length) return {html: '', text: ''};
  const left = Math.min(...lines.map(l => l.x)), most = Math.max(...lines.map(l => l.r)), dys = {};
  // where lines end: seen from the long lines, or from the paper when every line is short
  const right = lines.filter(l => l.r > most - body * 3).length > 2 && most > lines[0].W * .7 ? most : Math.max(most, lines[0].W - left), pair = l => /^\p{L}[^:]{1,34}:\s/u.test(l.t);
  lines.forEach((l, i) => { const p = lines[i - 1]; if (p && p.page === l.page && Math.abs(p.size - l.size) < .6) { const d = Math.round((l.y - p.y) * 2) / 2; if (d < l.size * 2.1 && d > l.size * .95) dys[d] = (dys[d] || 0) + 1; } });
  const top = Math.max(0, ...Object.values(dys)), pitch = Math.min(...Object.entries(dys).filter(([, n]) => n >= top * .5).map(([d]) => +d), body * 1.7) || body * 1.3;
  const html = [], text = [], runs2 = (rs, plain) => { const m = []; for (const r of rs) { const q = m[m.length - 1]; if (q && (plain || !r.t.trim() || (q.b === r.b && q.i === r.i))) q.t += r.t; else m.push({...r}); } return m.map(r => { const [, a, core, z] = r.t.match(/^([\s\u0001]*)([^]*?)([\s\u0001]*)$/); let s = esc(core); if (!plain && core) { if (r.i) s = `<em>${s}</em>`; if (r.b) s = `<strong>${s}</strong>`; } return a + s + z; }).join('').replace(/[ \t]+/g, ' ').trim(); };
  const near = (a, b, k = 1.3) => a.page === b.page ? b.y - a.y < Math.max(pitch, Math.max(a.size, b.size) * 1.15) * k : false, first = l => (l.segs[0].t.trim().match(/^\S+/) || [''])[0].length * l.size * .5;
  const wraps = (a, b) => !(pair(a) && pair(b)) && (a.r + a.size * .25 + first(b) > right - 2 || (a.r > left + (right - left) * .97)), LIST = /^\s*(?:([•▪●◦‣·○■–\-*\uf0b7\uf0a7])|\(?(\d{1,2}|[a-z])[.)])\s+(?=\S)/i;
  const isHead = (l, i) => { if (l.segs.length > 1 || l.t.length > 90) return false; if (l.size > body * 1.18) return true; const n = lines[i + 1], p = lines[i - 1]; const own = x => x.b || x.other; return own(l) && !/[.,;:]$/.test(l.t.trim()) && l.t.trim().length > 2 && (!n || !own(n) || !near(l, n)) && !(p && near(p, l, 1.05) && !own(p) && wraps(p, l)); };
  for (let i = 0; i < lines.length;) {
    const l = lines[i];
    if (l.segs.length > 1) { // columns: a table, or a signature block
      const cols = [], rows = [], place = s => { let c = cols.find(c => s.x < c.r + 2 && s.r > c.x - 2); if (!c) { c = {x: s.x, r: s.r}; cols.push(c); } c.x = Math.min(c.x, s.x); c.r = Math.max(c.r, s.r); return c; };
      // Rows with space between them (tight = false) can hold wrapped lines, and labels centred beside two lines of text.
      const step = Math.min(pitch, body * 1.6), wide = []; for (let k = i, q = null; k < lines.length && (k === i || lines[k].page === q.page) && (k === i || lines[k].y - q.y < Math.max(pitch * 4, body * 5)) && k < i + 60; k++) { if (lines[k].segs.length > 1) { if (q) wide.push(lines[k].y - q.y); q = lines[k]; } else if (!q) break; }
      wide.sort((a, b) => a - b); const tight = wide.length > 0 && wide[wide.length >> 1] < step * 1.2; let last = l, j = i, row = null; const lead = () => Math.min(...cols.map(c => c.x)), inFirst = s => s.x < lead() + body * .8;
      for (; j < lines.length; j++) {
        const m = lines[j], gap = m.page === last.page ? m.y - last.y : 1e3, one = m.segs.length === 1, n = lines[j + 1];
        if (j > i && (m.page !== last.page ? one : gap > Math.max(pitch * 4, body * 5))) break;
        if (one) { const sg = m.segs[0], c = cols.find(c => Math.abs(c.x - sg.x) < body * .8); if (!c || isHead(m, j) || m.t.match(LIST)) break; const near1 = gap < step * 1.2, nextJoins = n && n.page === m.page && n.y - m.y < step * .95 && n.segs.length === 1 && Math.abs(n.segs[0].x - sg.x) > body;
          if (inFirst(sg)) { const second = [...cols].sort((a, b) => a.x - b.x)[1]; if ((second && sg.r > second.x) || (!near1 && !nextJoins) || (tight && !/^[a-z(]/.test(m.t.trim()) && !(n && n.page === m.page && n.segs.length > 1 && n.y - m.y < step * 1.2))) break; } else if (!near1 && !nextJoins && gap > step * 2.6) break; }
        const starts = !row || m.page !== last.page || gap > step * 1.2 || (tight && !one && inFirst(m.segs[0])) || (!one && row.first && inFirst(m.segs[0]) && gap > step * .95);
        if (starts) { row = {b: m.b, cells: [], first: false}; rows.push(row); }
        for (const sg of m.segs) { const c = place(sg), cell = row.cells.find(q => q[0] === c); if (cell) cell[1].push(sg.runs); else row.cells.push([c, [sg.runs]]); if (inFirst(sg)) row.first = true; }
        row.b = row.b && m.b; last = m;
      }
      cols.sort((a, b) => a.x - b.x);
      // a heading on the left and its numbers on the right are one column if no row has both
      for (let k = 0; k < cols.length - 1;) { const a = cols[k], z = cols[k + 1]; if (rows.length > 1 && !rows.some(r => r.cells.some(q => q[0] === a) && r.cells.some(q => q[0] === z))) { for (const r of rows) for (const q of r.cells) if (q[0] === z) q[0] = a; a.r = Math.max(a.r, z.r); cols.splice(k + 1, 1); } else k++; }
      const grid = rows.map(r => cols.map(c => r.cells.filter(q => q[0] === c).flatMap(q => q[1]))), str = c => c.map(r => r.map(x => x.t).join('').trim()).join(' '), sign = grid.findIndex(r => r.every(c => /signature|signed|sign here/i.test(str(c))));
      if (sign >= 0) html.push(`<table class="sign plain"><tbody><tr>${cols.map((_, k) => `<td>${grid.slice(0, sign).map(r => runs2(r[k].flat())).filter(Boolean).join('<br>')}<hr>${grid.slice(sign).map(r => runs2(r[k].flat())).filter(Boolean).join('<br>')}</td>`).join('')}</tr></tbody></table>`);
      else { const th = rows.length > 1 && rows[0].b && !rows[1].b && !rows.slice(1).every(r => r.cells[0] && r.cells[0][1][0].every(x => x.b)); html.push(`<table${rows.length === 1 ? ' class="plain"' : ''}><tbody>${grid.map((r, k) => `<tr>${r.map(c => { const h = c.map(x => runs2(x, th && !k)).join(' ') || '<br>'; return th && !k ? `<th>${h}</th>` : `<td>${h}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`); }
      text.push(grid.map(r => r.map(str).join('\t')).join('\n')); i = j; continue;
    }
    if (isHead(l, i)) { let j = i + 1, rs = [...l.segs[0].runs]; while (j < lines.length && isHead(lines[j], j) && lines[j].size > body * 1.18 && Math.abs(lines[j].size - l.size) < .5 && near(l, lines[j], 1.3) && wraps(lines[j - 1], lines[j])) { rs.push({t: ' '}, ...lines[j].segs[0].runs); j++; } const h = l.size > body * 1.45 ? 'h1' : 'h2'; html.push(`<${h}>${runs2(rs, true)}</${h}>`); text.push(rs.map(r => r.t).join('')); i = j; continue; }
    const mk = l.t.match(LIST);
    if (mk) {
      const ol = !mk[1], items = []; let j = i, lastI = l, tag = ol ? 'ol' : 'ul', start = ol && /\d/.test(mk[2]) ? +mk[2] : 1;
      const cut = rs => { let n = mk0.length; const o = []; for (const r of rs) { if (n >= r.t.length) { n -= r.t.length; continue; } o.push({...r, t: r.t.slice(n)}); n = 0; } return o; }; let mk0;
      for (; j < lines.length; j++) { const m = lines[j], q = m.segs.length === 1 && m.t.match(LIST); if (q && !q[1] === ol && !isHead(m, j) && (j === i || m.page !== lastI.page || m.y - lastI.y < pitch * 2.6)) { mk0 = m.segs[0].t.match(LIST)?.[0] || ''; items.push(cut(m.segs[0].runs)); } else if (!q && items.length && m.segs.length === 1 && near(lastI, m, 1.25) && m.x > l.x + 3 && !isHead(m, j)) items[items.length - 1].push({t: ' '}, ...m.segs[0].runs); else break; lastI = m; }
      if (items.length) { html.push(`<${tag}${start > 1 ? ` start="${start}"` : ''}>${items.map(x => `<li>${runs2(x)}</li>`).join('')}</${tag}>`); text.push(items.map((x, k) => (ol ? `${start + k}. ` : '- ') + x.map(r => r.t).join('')).join('\n')); i = j; continue; }
    }
    let rs = [...l.segs[0].runs], tx = l.segs[0].t.trim(), j = i + 1, a = l; const mid = (left + right) / 2, al = Math.abs((l.x + l.r) / 2 - mid) < 4 && l.x > left + (right - left) * .1 ? 'center' : l.r > right - 3 && l.x > mid ? 'right' : '';
    for (; j < lines.length; j++) { const m = lines[j]; if (m.segs.length > 1 || isHead(m, j) || m.t.match(LIST) || Math.abs(m.size - a.size) > 1) break; const flow = wraps(a, m), over = m.page !== a.page && flow && !/[.!?:]$/.test(a.t.trim()); if (!near(a, m, 1.22) && !over) break; rs.push({t: flow || over ? ' ' : '\u0001'}, ...m.segs[0].runs); tx += (flow || over ? ' ' : '\n') + m.segs[0].t.trim(); a = m; }
    html.push(`<p${al ? ` style="text-align:${al}"` : ''}>${runs2(rs).replace(/\s*\u0001\s*/g, '<br>')}</p>`); text.push(tx); i = j;
  }
  return {html: cleanHtml(html.join('')), text: text.join('\n\n')};
}
// Pictures of the pages, for a scanned PDF that Claude has to read by eye.
async function pagePictures(bytes, max = 4) {
  const pdf = await openPdf(bytes), out = []; try { for (let n = 1; n <= Math.min(max, pdf.numPages); n++) { const pg = await pdf.getPage(n), v1 = pg.getViewport({scale: 1}), v = pg.getViewport({scale: 1300 / Math.max(v1.width, v1.height)}), c = Img.canvas(v.width, v.height), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await pg.render({canvasContext: g, viewport: v}).promise; out.push(await new Promise(r => c.toBlob(r, 'image/jpeg', .85))); } } finally { pdf.destroy(); } return out;
}

// ---- Finding details such as "Start date: 1 February 2027" and matching them to a document's blanks ----
const ALSO = {
  candidate_name: 'candidate|name|full name|employee|employee name|applicant|applicant name|offer to|to|new hire', candidate_address: 'address|home address|employee address|residential address|current address|mailing address',
  job_title: 'position|role|title|designation|job|job role|post|position title', start_date: 'joining date|date of joining|doj|start|starting date|start on|commencement date|joining|effective date|starts|from', end_date: 'end|finish date|until|ends|expiry date|completion date',
  pay: 'salary|compensation|ctc|annual salary|base salary|base pay|annual pay|remuneration|wage|wages|pay rate|rate|hourly rate|package|annual compensation|annual ctc|gross salary|monthly salary', hours: 'working hours|work hours|hours of work|hours per week|weekly hours|schedule|work schedule|shift',
  place_of_work: 'location|work location|office|office location|workplace|place|job location|work place|based in|site', reports_to: 'manager|reporting to|reporting manager|supervisor|reports|report to|line manager|hiring manager',
  reply_by: 'respond by|accept by|acceptance deadline|deadline|offer valid until|valid until|offer expiry|offer expires|expires|reply before|response deadline|last date to accept|offer valid till|sign by|return by', main_duties: 'duties|responsibilities|job description|role summary|about the role|key responsibilities|job duties|description|main responsibilities|what you will do|job summary',
  today: 'date|letter date|offer date|date of letter', client_name: 'client|customer|customer name|party|buyer|name', client_address: 'address|customer address', agreement_date: 'date|contract date|dated|date of agreement', services: 'service|scope|scope of work|description of services|work|deliverables|description', fee_item: 'item', fee_amount: 'fee|fees|price|amount|total|cost|contract value|value|rate', fee_due: 'payment due|due|due date|payment terms|payment|when due',
  confidentiality_terms: 'confidentiality|confidential information|nda', ownership_terms: 'ownership|intellectual property|ip', liability_terms: 'liability', ending_terms: 'termination|ending|notice|notice period|cancellation', governing_law: 'law|jurisdiction|laws|applicable law',
  product_name: 'product|name|title', one_line_summary: 'summary|tagline|description|overview|about', benefit_1: 'benefit|first benefit|feature 1|feature', benefit_2: 'second benefit|feature 2', benefit_3: 'third benefit|feature 3', plan_1_price: 'price|cost',
  recipient_name: 'to|name|recipient|addressee|attention|attn', recipient_address: 'address', your_name: 'from|signed by|sender|signatory|regards', company_name: 'company|employer|organisation|organization', company_email: 'reply to|contact email', company_phone: 'contact phone'
};
for (const k in ALSO) ALSO[k] = ALSO[k].split('|');
const words = s => s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const KNOWN = new Set(Object.entries(ALSO).flatMap(([k, v]) => [k.replace(/_/g, ' '), ...v]));
function detailsIn(text) {
  const out = [], loose = []; let cur = null, gap = true;
  for (const raw of text.split('\n')) {
    const s = raw.replace(/\*\*/g, '').replace(/^\s*#+\s*/, '').trimEnd(); if (!s.trim()) { if (cur && cur.value) cur = null; gap = true; continue; }
    const alone = gap && !/[:=\t]/.test(s) && s.trim().split(/\s+/).length <= 4 && KNOWN.has(words(s)); gap = false; if (alone && !(cur && !cur.value)) { cur = {label: s.trim(), value: ''}; out.push(cur); continue; }
    const m = s.match(/^\s*(?:[-*•]\s+)?(\p{L}[\p{L}\p{N} .'’\/&()#-]{0,44}?)\s*(?:([:=])(?!\/\/)\s*|\t+|\s{3,}|\s+[–—-]\s+)(.*)$/u), lab = m && m[1].trim(), k = lab && words(lab);
    const good = m && !/^(dear|hi|hello|note|re|subject|http|https|ps)\b/i.test(lab) && lab.split(/\s+/).length <= 6 && (KNOWN.has(k) || (m[2] && !/[.!?]\s/.test(lab)) || (/\t/.test(s) && !/\t/.test(m[3])));
    if (good) { cur = {label: lab, value: m[3].replace(/\t+/g, ' ').trim()}; out.push(cur); }
    else if (cur) cur.value += (cur.value ? '\n' : '') + s.trim().replace(/^[-*]\s+/, '• ');
    else loose.push(s.trim());
  }
  return {found: out.filter(d => d.value), loose};
}
// Works out what would go where, without changing anything.
function matchDetails(text, html) {
  const {found, loose} = detailsIn(text), keys = blanksIn(html), set = {}, extra = [], left = [], used = new Set(), take = (d, k) => { set[k] = d.value; used.add(d); };
  const pass = test => { for (const d of found) { if (used.has(d)) continue; const w = words(d.label), k = keys.find(k => !(k in set) && test(k, w)); if (k) take(d, k); } };
  pass((k, w) => k.replace(/_/g, ' ') === w); pass((k, w) => ALSO[k]?.includes(w));
  pass((k, w) => { const a = k.split('_'), b = w.split(' '); return b.length > 1 && a.length > 1 && a.every(x => b.includes(x)); });
  const table = [...parse(html).querySelectorAll('table')].find(t => t.rows.length > 2 && [...t.rows].every(r => r.cells.length === 2 && r.cells[0].querySelector('strong,b')));
  for (const d of found) if (!used.has(d)) (table && d.value.length < 300 && !/^(company|employer|company name|email|phone|website)$/.test(words(d.label)) ? extra : left).push(d);
  return {set, extra, unused: [...left.map(d => `${d.label}: ${d.value}`), ...loose]};
}
function withRows(html, extra) {
  if (!extra.length) return html; const root = parse(html), t = [...root.querySelectorAll('table')].find(t => t.rows.length > 2 && [...t.rows].every(r => r.cells.length === 2 && r.cells[0].querySelector('strong,b'))); if (!t) return html;
  for (const d of extra) { const r = t.rows[t.rows.length - 1].cloneNode(true); r.cells[0].innerHTML = `<strong>${esc(d.label)}</strong>`; r.cells[1].innerHTML = esc(d.value).replace(/\n/g, '<br>'); t.rows[t.rows.length - 1].after(r); } return root.innerHTML;
}
const guessKind = (name, text) => { const s = (name + ' ' + text.slice(0, 4000)).toLowerCase(), n = re => (s.match(re) || []).length, score = {'t-offer': n(/offer|candidate|salary|ctc|\bjoin(s|ing)?\b|job title|position|designation|employment|reports? to|probation|\blakhs?\b|\blpa\b|hired?\b|engineer|developer/g), 't-contract': n(/agreement|contract|client|scope of work|liability|governing law|supplier|services/g), 't-product': n(/product|pricing|features?|benefits?|plans?\b/g)}, [k, v] = Object.entries(score).sort((a, b) => b[1] - a[1])[0]; return v >= 2 ? k : 't-letter'; };
const looksFinished = t => { const w = t.split(/\s+/).length, prose = t.split('\n').filter(l => l.split(/\s+/).length > 11).length; return w > 70 && prose >= 3 && /\b(dear|sincerely|regards|hereby|pleased to|this agreement|we are|we will)\b/i.test(t); };

// The question after an upload: what should happen with this file? Resolves with the choice, or null.
function askFile(f, {co, doc}) {
  return new Promise(done => {
    const d = document.createElement('dialog'), mine = Store.all('docs').filter(x => x.template), kinds = [...TEMPLATES, ...mine]; d.className = 'wide';
    let kind = doc ? null : guessKind(f.name, f.text), how = '', touched = false; const shapeHtml = () => doc ? doc.html : kinds.find(k => k.id === kind).html, label = () => doc ? 'this document' : kinds.find(k => k.id === kind).title.toLowerCase();
    d.innerHTML = `<h2>Create a document from “${esc(f.name)}”</h2>
      ${f.scanned ? '<p class="warn">This PDF is a scan, which is a picture of the words. DocDesk cannot read it by itself. Claude can, or you can keep the pages as they are.</p>' : `<label class="field"><span>What DocDesk read from your file. You can correct it here.</span><textarea id="ff-text" rows="8" spellcheck="false">${esc(f.text)}</textarea></label>${f.odd ? `<p class="warn">${f.odd} character${f.odd > 1 ? 's' : ''} in this PDF could not be read. Look for □ and correct ${f.odd > 1 ? 'them' : 'it'}.</p>` : ''}`}
      ${doc ? '' : `<label class="field"><span>What do you want to make?</span><select id="ff-kind">${kinds.map(k => `<option value="${esc(k.id)}" ${k.id === kind ? 'selected' : ''}>${esc(k.title)}</option>`).join('')}</select></label>`}
      <div class="picks" role="radiogroup" id="ff-how"></div><div class="acts"><button id="ff-no">Cancel</button><button class="main" id="ff-ok">Create document</button></div>`;
    document.body.append(d); const text = () => $('#ff-text', d)?.value ?? '';
    const draw = () => {
      const want = $('#ff-want', d)?.value || '', m = f.scanned ? null : matchDetails(text(), shapeHtml()), n = m ? Object.keys(m.set).length : 0;
      if (!touched) how = f.scanned ? (AI.ready() ? 'claude' : 'pages') : looksFinished(text()) ? 'words' : n >= 2 ? 'fill' : AI.ready() ? 'claude' : 'words';
      const one = (k, title, sub, off) => `<label class="pick ${off ? 'off' : ''}"><input type="radio" name="ff" value="${k}" ${how === k ? 'checked' : ''} ${off ? 'disabled' : ''}><span><strong>${title}</strong><small>${sub}</small></span></label>`;
      const list = a => a.slice(0, 8).map(esc).join(', ') + (a.length > 8 ? ` and ${a.length - 8} more` : '');
      $('#ff-how', d).innerHTML = (f.scanned ? '' : one('fill', `Fill my details into ${doc ? 'this document' : 'the ' + esc(label())}`, n ? `Found ${n}: ${list(Object.keys(m.set).map(labelOf))}.${m.extra.length ? ` Added as extra rows: ${list(m.extra.map(e => e.label))}.` : ''}${m.unused.length ? ` <b>Not used:</b> ${esc(m.unused.slice(0, 3).map(s => s.length > 60 ? s.slice(0, 60) + '…' : s).join('; '))}${m.unused.length > 3 ? ` and ${m.unused.length - 3} more lines` : ''}` : ''}` : 'No matching details found. This works when the file has lines like “Start date: 1 February 2027”.', !n)
        + one('words', 'Use my text exactly as it is', `Your words go on the letterhead${doc ? ' and replace the text here' : ''}. You can still edit them.`))
        + one('claude', `Let Claude write ${doc ? 'this document' : 'the ' + esc(label())} from it`, AI.ready() ? 'For notes in any form. The file’s text is sent to Claude. You check the result before keeping it.' : esc(AI.why()), !AI.ready())
        + (f.pdf ? one('pages', 'Keep the PDF pages as they are', 'Only adds your letterhead at the top. The words cannot be edited.') : '');
      if (how === 'claude') { const x = document.createElement('label'); x.className = 'field'; x.innerHTML = '<span>Anything else to tell Claude? You can leave this empty.</span><textarea id="ff-want" rows="2" placeholder="Keep it to one page and friendly"></textarea>'; $('#ff-how', d).append(x); $('#ff-want', d).value = want; }
      $$('[name=ff]', d).forEach(r => r.onchange = () => { how = r.value; touched = true; draw(); $(`[name=ff][value=${how}]`, d)?.focus(); }); $('#ff-ok', d).textContent = doc ? 'Use the file' : 'Create document';
    };
    const end = v => { d.close(); d.remove(); done(v); }; draw(); if ($('#ff-text', d)) $('#ff-text', d).oninput = debounce(draw, 250); if ($('#ff-kind', d)) $('#ff-kind', d).onchange = e => { kind = e.target.value; draw(); };
    $('#ff-no', d).onclick = () => end(null); d.addEventListener('cancel', e => { e.preventDefault(); end(null); });
    $('#ff-ok', d).onclick = () => { const t = text().trim(); if (how !== 'pages' && !f.scanned && !t) return $('#ff-text', d).focus(); end({how, kind, text: t, html: t === f.text ? f.html : fromText(t), footer: t === f.text ? f.footer : '', match: how === 'fill' ? matchDetails(t, shapeHtml()) : null, want: $('#ff-want', d)?.value.trim() || '', name: kinds.find(k => k.id === kind)?.title}); };
    d.showModal(); $('#ff-ok', d).focus();
  });
}
const uploadError = e => { console.error(e); toast(e.message || 'This file could not be read.'); };
// Documents page: make a new document from a file.
async function createFrom(file, co) {
  let f; try { toast('Reading your file…'); f = await readFile(file, co); $('#toast').textContent = ''; } catch (e) { return uploadError(e); }
  const c = await askFile(f, {co}); if (!c) return; const plain = f.name.replace(/\.[^.]+$/, ''), t = [...TEMPLATES, ...Store.all('docs')].find(x => x.id === c.kind); let d;
  if (c.how === 'pages') { try { const p = await importPdf(file); d = newDoc(co, {title: plain, kind: 'pdf', pdf: p, numbers: false, footer: false}); if (p.lost) toast('Some notes or stamps in this PDF could not be copied. Check the preview.'); } catch (e) { return uploadError(e); } }
  else {
    const from = t.template ? {header: t.header, footer: t.footer, footerText: t.footerText, numbers: t.numbers, font: t.font, size: t.size} : {};
    if (c.how === 'words') d = newDoc(co, {...from, title: plain, html: c.html, ...(c.footer ? {footer: true, footerText: c.footer} : {})});
    else if (c.how === 'fill') { const who = c.match.set.candidate_name || c.match.set.client_name || c.match.set.recipient_name || c.match.set.product_name; d = newDoc(co, {...from, title: c.name + (who ? ', ' + who.split('\n')[0].slice(0, 50) : ''), html: withRows(t.html, c.match.extra), blanks: c.match.set}); }
    else { d = newDoc(co, {...from, title: plain, html: t.html, ai: true, aiWant: c.want, source: f.scanned ? null : {name: f.name, text: c.text}}); App.job = {id: d.id, want: c.want, kind: c.name, pics: f.scanned ? await pagePictures(f.bytes) : []}; }
  }
  await Store.put('docs', d); go('doc-' + d.id); if (c.how === 'fill') { const n = blanksIn(d.html).filter(k => !d.blanks[k] && !autoBlanks(co)[k]).length; toast(n ? `${n} blank${n > 1 ? 's' : ''} still to fill in. They are marked yellow.` : 'Every blank is filled in.'); }
}

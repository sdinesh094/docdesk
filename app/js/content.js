// The words of a document: cleaning pasted text, blanks such as {{candidate_name}}, and turning it all into PDF content.
const BLANK = /\{\{\s*([\p{L}\p{N}_][\p{L}\p{N}_ \-]*?)\s*\}\}/gu;
const keyOf = s => s.trim().toLowerCase().replace(/[ \-]+/g, '_');
const labelOf = k => { const s = k.replace(/_/g, ' '); return s[0].toUpperCase() + s.slice(1); };
const TAGS = ['p', 'div', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'br', 'hr', 'a', 'img', 'blockquote', 'span', 'sup', 'sub'];
const parse = html => new DOMParser().parseFromString(html, 'text/html').body;

function cleanHtml(html) {
  const root = parse(DOMPurify.sanitize(String(html || ''), {ALLOWED_TAGS: TAGS, ALLOWED_ATTR: ['href', 'src', 'colspan', 'style', 'class', 'align', 'data-w', 'alt', 'start'], ALLOW_DATA_ATTR: false, ADD_ATTR: ['data-w']}));
  for (const el of $$('*', root)) {
    const al = el.style.textAlign || el.getAttribute('align') || '', cls = [...el.classList].filter(c => /^(plain|page|small|sign)$/.test(c));
    for (const a of [...el.attributes]) if (!['href', 'src', 'colspan', 'data-w', 'alt', 'start'].includes(a.name)) el.removeAttribute(a.name);
    if (/^(center|right|justify)$/.test(al)) el.style.textAlign = al;
    if (cls.length) el.className = cls.join(' ');
    if (el.tagName === 'IMG' && !/^data:image\/(png|jpeg);base64,/.test(el.getAttribute('src') || '')) el.remove();
    if (el.tagName === 'A' && !/^(https?:|mailto:|tel:)/i.test(el.getAttribute('href') || '')) el.replaceWith(...el.childNodes);
  }
  for (const e of $$('p,div,h1,h2,h3', root)) if (!e.childNodes.length) e.remove();
  return root.innerHTML;
}
// Text copied from Word, Google Docs, a web page or an AI chat.
function cleanPaste(html) {
  html = html.replace(/<!--\[if !supportLists\]-->([\s\S]*?)<!--\[endif\]-->/gi, (m, x) => `<span data-mark="${esc(x.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim())}"></span>`).replace(/<!\[if !supportLists\]>([\s\S]*?)<!\[endif\]>/gi, (m, x) => `<span data-mark="${esc(x.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim())}"></span>`);
  const root = parse(html); $$('style,script,meta,link,title,xml,head', root).forEach(e => e.remove());
  const swap = (el, tag) => { const n = document.createElement(tag); n.append(...el.childNodes); if (el.style?.textAlign) n.style.textAlign = el.style.textAlign; el.replaceWith(n); return n; };
  // Word lists arrive as ordinary paragraphs with a marker in front
  let list = null, prev = null;
  for (const p of $$('p[class*="MsoList"],p[style*="mso-list"]', root)) {
    const mk = $('[data-mark]', p), mark = mk?.getAttribute('data-mark') || ''; mk?.remove(); const tag = /^\(?([0-9]+|[a-z]|[ivx]+)[.)]/i.test(mark) ? 'ol' : 'ul';
    const joined = list && list.tagName.toLowerCase() === tag && prev === p.previousElementSibling;
    const li = document.createElement('li'); li.append(...p.childNodes);
    if (!joined) { list = document.createElement(tag); p.before(list); } list.append(li); p.remove(); prev = list;
  }
  for (const p of $$('p,div', root)) { if (/MsoTitle/.test(p.className)) swap(p, 'h1'); }
  for (const h of $$('h4,h5,h6', root)) swap(h, 'h3');
  for (const el of $$('b,strong,span,font', root)) {
    const w = el.style.fontWeight, i = el.style.fontStyle === 'italic', u = /underline/.test(el.style.textDecoration || el.style.textDecorationLine), heavy = w === 'bold' || +w >= 600, inHead = el.closest('h1,h2,h3');
    if (/^(B|STRONG)$/.test(el.tagName)) { if (w === 'normal' || (w && +w < 600)) el.replaceWith(...el.childNodes); continue; }
    let box = el; const wrap = t => { const n = document.createElement(t); n.append(...box.childNodes); box.append(n); box = n; };
    if (heavy && !inHead) wrap('strong'); if (i) wrap('em'); if (u && !el.closest('a')) wrap('u');
    el.replaceWith(...el.childNodes);
  }
  for (const li of $$('li', root)) { const only = li.children.length === 1 && li.firstElementChild; if (only && only.tagName === 'P') only.replaceWith(...only.childNodes); }
  let out = cleanHtml(root.innerHTML).replace(/<div>/g, '<p>').replace(/<\/div>/g, '</p>');
  const r2 = parse(out); $$('p', r2).forEach(p => { if (!p.textContent.trim() && !$('img,br', p)) p.remove(); else if ($('p,ul,ol,table,h1,h2,h3', p)) p.replaceWith(...p.childNodes); }); $$('span', r2).forEach(s => s.replaceWith(...s.childNodes));
  return r2.innerHTML;
}
const looksMarkdown = t => /^#{1,4}\s|^\s*[-*•]\s+\S|\*\*[^*\n]+\*\*|^\|.+\|\s*$|^\s*\d+[.)]\s+\S/m.test(t);
// Lines broken at a fixed width belong together. Short lines, such as an address, stay on their own lines.
const joinLines = a => a.length > 1 && a.slice(0, -1).every(l => l.length > 54) ? a.join(' ') : a.join('<br>');
const capsHead = s => s.length < 70 && /\p{Lu}{4}/u.test(s) && s === s.toUpperCase() && !/[.,;:]$/.test(s);
function markdown(t) {
  const inl = s => esc(s).replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*|__([^_{}]+)__/g, (m, a, b) => `<strong>${a || b}</strong>`).replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  const L = t.replace(/\r/g, '').split('\n'), out = []; let i = 0, m;
  while (i < L.length) {
    const s = L[i];
    if (!s.trim()) { i++; continue; }
    if ((m = s.match(/^(#{1,6})\s+(.*)/))) { const n = Math.min(3, m[1].length); out.push(`<h${n}>${inl(m[2].replace(/\*\*/g, ''))}</h${n}>`); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(s)) { out.push('<hr>'); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(s)) { const rows = []; while (i < L.length && /^\s*\|.*\|\s*$/.test(L[i])) { if (!/^[\s|:\-]+$/.test(L[i])) rows.push(L[i].trim().slice(1, -1).split('|').map(c => inl(c.trim()))); i++; } out.push(`<table><tbody>${rows.map((r, j) => `<tr>${r.map(c => j ? `<td>${c}</td>` : `<th>${c}</th>`).join('')}</tr>`).join('')}</tbody></table>`); continue; }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(s)) { const ol = /^\s*\d/.test(s), re = ol ? /^\s*\d+[.)]\s+(.*)/ : /^\s*[-*•]\s+(.*)/, items = []; while (i < L.length && ((m = L[i].match(re)) || (items.length && /^\s{2,}\S/.test(L[i])))) { if (m) items.push(inl(m[1])); else items[items.length - 1] += ' ' + inl(L[i].trim()); i++; } const no = ol ? parseInt(s) : 1; if (ol && items.length === 1 && s.trim().length < 70 && !/[.,;:!?]$/.test(s.trim())) { out.push(`<h2>${no}. ${items[0]}</h2>`); continue; } out.push(`<${ol ? 'ol' + (no > 1 ? ` start="${no}"` : '') : 'ul'}>${items.map(x => `<li>${x}</li>`).join('')}</${ol ? 'ol' : 'ul'}>`); continue; }
    const para = []; while (i < L.length && L[i].trim() && !/^(#{1,6}\s|\s*\||\s*[-*•]\s|\s*\d+[.)]\s)/.test(L[i])) para.push(inl(L[i++].trim())); if (!para.length) para.push(inl(L[i++])); out.push(para.length === 1 && capsHead(para[0]) ? `<h2>${para[0]}</h2>` : `<p>${joinLines(para)}</p>`);
  }
  return cleanHtml(out.join(''));
}
const plainText = t => t.replace(/\r/g, '').split(/\n{2,}/).filter(s => s.trim()).map(p => capsHead(p.trim()) ? `<h2>${esc(p.trim())}</h2>` : `<p>${joinLines(p.trim().split('\n').map(l => esc(l.trim())))}</p>`).join('');
const fromText = t => looksMarkdown(t) ? markdown(t) : plainText(t);

function blanksIn(html) { const t = parse(html).textContent, out = []; for (const m of t.matchAll(BLANK)) { const k = keyOf(m[1]); if (!out.includes(k)) out.push(k); } return out; }
// Blanks the app can fill by itself.
const autoBlanks = co => ({company_name: co.name, company_address: co.address, company_phone: co.phone, company_email: co.email, company_website: co.website, today: longDate()});

const BLOCK = /^(P|DIV|H1|H2|H3|UL|OL|TABLE|HR|IMG|BLOCKQUOTE)$/;
// Turns the edited text into pdfmake content. final = the version that is downloaded: empty blanks print as a line to fill in by hand.
function toPdf(html, {vals, font, size, accent, width, final}) {
  const root = parse(cleanHtml(html)); root.normalize();
  const lead = f => 1.46 / (FONTS[f].asc + FONTS[f].desc), S = size;
  const split = (t, st) => runs(t, font).map(r => r.f === font ? {text: r.t, ...st} : {text: r.t, ...st, font: r.f});
  const run = (n, st) => {
    if (n.nodeType === 3) {
      const t = n.data.replace(/[ \t\r\n]+/g, ' '), out = []; let i = 0;
      for (const m of t.matchAll(BLANK)) {
        if (m.index > i) out.push(...split(t.slice(i, m.index), st));
        const k = keyOf(m[1]), v = String(vals[k] ?? '').trim();
        if (v) out.push(...split(v, st)); else out.push(final ? {text: '____________________', ...st, bold: false} : {text: '\u00a0' + labelOf(k) + '\u00a0', ...st, background: '#ffe07a'});
        i = m.index + m[0].length;
      }
      if (i < t.length) out.push(...split(t.slice(i), st));
      return out;
    }
    if (n.nodeType !== 1) return [];
    if (n.tagName === 'BR') return [{text: '\n', ...st}];
    const s = {...st}, g = n.tagName;
    if (g === 'B' || g === 'STRONG') s.bold = true; if (g === 'I' || g === 'EM') s.italics = true;
    if (g === 'U') s.decoration = 'underline'; if (g === 'S') s.decoration = 'lineThrough'; if (g === 'SUP') s.sup = true; if (g === 'SUB') s.sub = true;
    if (g === 'A') { s.link = n.getAttribute('href'); s.color = '#1a4fc4'; }
    return [...n.childNodes].flatMap(c => run(c, s));
  };
  const rule = (c = '#222222', w = .8) => ({table: {widths: ['*'], body: [['']]}, layout: {hLineWidth: i => i ? w : 0, vLineWidth: () => 0, hLineColor: () => c, paddingTop: () => 0, paddingBottom: () => 0, paddingLeft: () => 0, paddingRight: () => 0}});
  const walk = (el, inh, w, cell) => {
    const out = [], al = el.style?.textAlign || inh, tag = el.tagName; let buf = [];
    const flush = () => {
      while (buf.length && /^\s*$/.test(buf[0].text) && !/\n|\u00a0/.test(buf[0].text)) buf.shift();
      if (buf.length > 1 && buf[buf.length - 1].text === '\n') buf.pop();
      if (buf.length && !buf[0].text.startsWith('\n')) buf[0] = {...buf[0], text: buf[0].text.replace(/^ +/, '')};
      const txt = buf.map(r => r.text).join('');
      if (buf.length && (txt.trim() || /\n|\u00a0/.test(txt))) {
        const o = {text: txt === '\n' ? ' ' : buf, alignment: al || 'left'};
        if (/^H[123]$/.test(tag)) { o.style = tag.toLowerCase(); o.headlineLevel = 1; }
        else { if (el.classList?.contains('small')) { o.fontSize = S * .85; o.color = '#5a6470'; } if (!cell) o.margin = [0, 0, 0, S * .8]; }
        out.push(o);
      }
      buf = [];
    };
    for (const c of el.childNodes) {
      if (c.nodeType === 8) continue;
      const block = c.nodeType === 1 && (BLOCK.test(c.tagName) || c.querySelector('p,div,h1,h2,h3,ul,ol,table,hr,img'));
      if (!block) { buf.push(...run(c, {})); continue; }
      flush(); const g = c.tagName;
      if (g === 'HR') out.push(c.classList.contains('page') ? {text: '', pageBreak: 'after'} : cell ? {...rule(), margin: [0, S * 2.4, 0, 2]} : {...rule('#c9ced6', .8), margin: [0, S * .3, 0, S]});
      else if (g === 'IMG') out.push({image: c.getAttribute('src'), width: Math.max(8, w * clamp(+c.dataset.w || 60, 5, 100) / 100), alignment: al || 'left', margin: [0, 2, 0, cell ? 2 : S * .8]});
      else if (g === 'UL' || g === 'OL') {
        const items = []; for (const li of c.children) { if (li.tagName === 'LI') { const b = walk(li, al, w - 16, true); items.push(b.length === 1 ? {...b[0], margin: [0, 0, 0, S * .3]} : {stack: b.length ? b : [' '], margin: [0, 0, 0, S * .3]}); } else if (/^(UL|OL)$/.test(li.tagName)) { const d = document.createElement('div'); d.append(li.cloneNode(true)); const sub = walk(d, al, w - 16, true); const last = items.pop(); items.push({stack: [...(last ? [last] : []), ...sub]}); } }
        if (items.length) out.push({[g.toLowerCase()]: items, ...(g === 'OL' && c.getAttribute('start') ? {start: +c.getAttribute('start') || 1} : {}), margin: [0, 0, 0, cell ? 0 : S * .5]});
      }
      else if (g === 'TABLE') out.push(table(c, w, al, cell));
      else out.push(...walk(c, al, w, cell));
    }
    flush(); return out;
  };
  const table = (t, w, al, cell) => {
    const rows = [...t.rows], n = Math.max(1, ...rows.map(r => [...r.cells].reduce((s, d) => s + (d.colSpan || 1), 0))), plain = t.classList.contains('plain'), sign = t.classList.contains('sign'), gap = plain ? 24 : 10;
    if (!rows.length) return {text: ' '};
    // give wordy columns more room
    const need = Array(n).fill(1); for (const r of rows) { let i = 0; for (const d of r.cells) { const cs = d.colSpan || 1; if (cs === 1) { const len = d.textContent.trim().length, word = Math.max(0, ...d.textContent.split(/\s+/).map(x => x.length)); need[i] = Math.max(need[i], Math.sqrt(Math.max(len, 6)) * 3, word); } i += cs; } }
    const sum = need.reduce((a, b) => a + b), wd = plain ? Array.from({length: n}, (_, i) => (w - gap * (n - 1)) / n + (i < n - 1 ? gap : 0)) : need.map(x => w * (.35 / n + .65 * x / sum));
    const body = rows.map(r => { const out = []; for (const d of r.cells) { const i = out.length, cs = Math.min(d.colSpan || 1, n - i), cw = wd.slice(i, i + cs).reduce((a, b) => a + b, 0) - (i + cs < n ? gap : 0), b = walk(d, al, cw, true), th = d.tagName === 'TH'; out.push({stack: b.length ? b : [' '], ...(th ? {bold: true} : {}), ...(cs > 1 ? {colSpan: cs} : {})}); for (let x = 1; x < cs; x++) out.push(''); } while (out.length < n) out.push(' '); return out; });
    const head = !plain && rows.length > 1 && [...rows[0].cells].every(x => x.tagName === 'TH');
    return {table: {widths: wd.map((x, i) => x - (i < n - 1 ? gap : 0)), body, dontBreakRows: true, headerRows: head ? 1 : 0, keepWithHeaderRows: head ? 1 : 0}, ...(sign ? {unbreakable: true} : {}), margin: [0, S * .2, 0, cell ? 0 : S * 1.1],
      layout: {hLineWidth: i => plain ? 0 : head && i === 1 ? 1 : .6, vLineWidth: () => 0, hLineColor: i => head && i === 1 ? accent : '#cfd5dc', paddingTop: () => plain ? 1 : 5, paddingBottom: () => plain ? 1 : 5, paddingLeft: () => 0, paddingRight: i => i < n - 1 ? gap : 0}};
  };
  return walk(root, undefined, width);
}

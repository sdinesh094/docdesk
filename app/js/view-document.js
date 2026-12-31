// The document list, and the document editor with its live PDF preview.
const newDoc = (co, o = {}) => ({id: 'doc' + uid(), title: 'Untitled document', company: co.id, kind: 'text', html: '', paper: co.paper, header: 'all', footer: !!(co.footerText || co.footerImg), footerText: co.footerText || '', numbers: true, font: '', size: 10, blanks: {}, ai: false, pdf: null, template: false, updated: Date.now(), ...o});
// A small drawing of a page: the real letterhead with the shape of the text below it.
function pageArt(co, html) {
  const art = headerArt(co, co.paper), W = art.m.W, bw = W - 2 * MARGIN, acc = co.layout.accent; let y = co.layout.height + 4, s = '';
  const bar = (x, w, h, c) => { s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(4, h / 2)}" fill="${c}"/>`; };
  for (const el of parse(html || '').children) {
    if (y > 560) break; const n = el.textContent.length, t = el.tagName;
    if (/^H[1-3]$/.test(t)) { y += 6; bar(MARGIN, Math.min(bw, n * (t === 'H1' ? 9 : 7)), t === 'H1' ? 17 : 11, acc); y += t === 'H1' ? 30 : 22; }
    else if (t === 'TABLE') { for (const r of el.rows) { const w = bw / r.cells.length; [...r.cells].forEach((d, i) => bar(MARGIN + i * w, Math.min(w - 20, 40 + d.textContent.length * 4), 8, '#c4c4bf')); y += 15; s += `<rect x="${MARGIN}" y="${y}" width="${bw}" height="1" fill="#cfd5dc"/>`; y += 9; if (y > 560) break; } y += 8; }
    else if (/^[UO]L$/.test(t)) { for (const li of el.children) { s += `<circle cx="${MARGIN + 5}" cy="${y + 4}" r="3.4" fill="#a9a9a3"/>`; bar(MARGIN + 18, Math.min(bw - 18, li.textContent.length * 7 + 90), 8, '#d5d5d0'); y += 18; } y += 6; }
    else { const L = clamp(Math.ceil(n / 85), 1, 4); for (let i = 0; i < L; i++) { bar(MARGIN, i === L - 1 ? Math.min(bw, Math.max(70, (n % 85) * 5.4)) : bw, 8, '#d5d5d0'); y += 16; } y += 9; }
  }
  return `<svg viewBox="0 0 ${W} 600" aria-hidden="true"><rect width="${W}" height="600" fill="#fff"/>${art.s}${s}</svg>`;
}
function viewDocuments() {
  const v = $('#view'); v.className = ''; const cos = Store.all('companies').sort((a, b) => a.name.localeCompare(b.name));
  if (!cos.length) return go('letterheads');
  const co = Store.get('companies', App.lastCo) || cos[0], mine = Store.all('docs').filter(d => d.template).sort((a, b) => a.title.localeCompare(b.title)), docs = Store.all('docs').filter(d => !d.template).sort((a, b) => b.updated - a.updated);
  const sheet = (id, art, title, about, rm) => `<div class="sheet"><button data-new="${esc(id)}">${art}<strong>${esc(title)}</strong><small>${esc(about)}</small></button>${rm ? `<button class="rm" data-rm="${esc(id)}" aria-label="Delete template ${esc(title)}">Delete</button>` : ''}</div>`;
  v.innerHTML = `<section class="desk pad"><div class="row"><h1 class="grow">New document</h1><label class="row"><span>Letterhead</span><select id="h-co">${cos.map(c => `<option value="${esc(c.id)}" ${c.id === co.id ? 'selected' : ''}>${esc(c.name || 'No name yet')}</option>`).join('')}</select></label></div>
    <div class="drop big" id="h-drop"><strong>Upload a text file or PDF with your information</strong><span>DocDesk creates the document from it, such as an offer letter, on the ${esc(co.name || 'chosen')} letterhead.</span><button class="main" id="h-up">Choose a file</button></div>
    <h2 class="or">Or start from a page</h2><div class="sheets">${TEMPLATES.map(t => sheet(t.id, pageArt(co, t.html), t.title, t.about)).join('')}${mine.map(t => sheet(t.id, pageArt(co, t.html), t.title, 'Your template', true)).join('')}</div></section>
  <section class="pad"><div class="row"><h2 class="grow">Your documents</h2>${docs.length > 5 ? '<input id="h-find" style="max-width:260px" placeholder="Find a document" aria-label="Find a document">' : ''}</div><ul class="docs" id="h-list"></ul></section>`;
  const list = () => { const q = ($('#h-find')?.value || '').toLowerCase(), hit = docs.filter(d => (d.title + ' ' + (Store.get('companies', d.company)?.name || '') + ' ' + Object.values(d.blanks || {}).join(' ')).toLowerCase().includes(q)); $('#h-list').innerHTML = hit.map(d => `<li data-id="${esc(d.id)}"><button class="open" data-act="open"><strong>${esc(d.title)}</strong><small>${esc(Store.get('companies', d.company)?.name || 'Letterhead deleted')}, ${esc(when(d.updated))}${d.kind === 'pdf' ? ', from a PDF' : ''}</small></button><button data-act="copy">Copy</button><button data-act="del">Delete</button></li>`).join('') || `<li>${docs.length ? 'Nothing matches that.' : 'Nothing here yet. Pick a page above to start.'}</li>`; };
  list(); if ($('#h-find')) $('#h-find').oninput = list;
  const up = f => createFrom(f, co); $('#h-up').onclick = async () => { const f = await pickFile(FILES); if (f) up(f); }; dropZone($('#h-drop'), up);
  $('#h-co').onchange = e => { App.lastCo = e.target.value; Store.kv('last-company', App.lastCo); viewDocuments(); };
  v.onclick = async e => {
    const n = e.target.closest('[data-new]'), rm = e.target.closest('[data-rm]'), a = e.target.closest('[data-act]');
    if (rm) { const t = Store.get('docs', rm.dataset.rm); if (t && await ask({title: `Delete the template “${t.title}”?`, text: 'Documents already made from it stay.', ok: 'Delete', danger: true})) { await Store.del('docs', t.id); viewDocuments(); } return; }
    if (n) {
      const id = n.dataset.new, t = TEMPLATES.find(x => x.id === id) || Store.get('docs', id); if (!t) return; const {html, header, footer, footerText, numbers, font, size} = t;
      const d = newDoc(co, t.template ? {title: t.title, html, header, footer, footerText, numbers, font, size} : {title: t.title, html});
      await Store.put('docs', d); return go('doc-' + d.id);
    }
    if (!a) return; const d = Store.get('docs', a.closest('[data-id]').dataset.id); if (!d) return;
    if (a.dataset.act === 'open') go('doc-' + d.id);
    else if (a.dataset.act === 'copy') { const c = {...copy(d), id: 'doc' + uid(), title: d.title + ' (copy)', updated: Date.now()}; await Store.put('docs', c); go('doc-' + c.id); }
    else if (await ask({title: `Delete “${d.title}”?`, text: 'PDFs you already downloaded stay where they are.', ok: 'Delete', danger: true})) { await Store.del('docs', d.id); viewDocuments(); }
  };
}

function viewDocument(id) {
  const doc = Store.get('docs', id); if (!doc) return go('documents');
  const v = $('#view'); v.className = 'edit'; const co = () => Store.get('companies', doc.company);
  let proposal = null, look = 'new', ctl = null, savedRange = null, img = null, curPage = 0, dead = false;
  const save = debounce(async () => { doc.updated = Date.now(); await saving(Store.put('docs', doc)); }, 400); leaving(() => { dead = true; Preview.seq++; ctl?.abort(); if (save.pending()) save.now(); document.removeEventListener('selectionchange', onSel); CSS.highlights?.delete('blank'); });
  const cos = Store.all('companies').sort((a, b) => a.name.localeCompare(b.name));
  v.innerHTML = `<div class="dbar"><input id="title" aria-label="Document name" value="${esc(doc.title)}">${doc.kind === 'text' ? '<button id="b-tpl">Save as template</button>' : ''}${AI.hosted() ? '' : '<button id="b-print">Open to print</button>'}<button class="main" id="b-pdf">Download PDF</button></div>
  <div class="tabs"><button data-tab="edit" aria-pressed="true">Edit</button><button data-tab="view" aria-pressed="false">Preview</button></div>
  <div class="split" data-tab="edit"><section class="work" aria-label="Edit">
    <div class="row"><label class="row grow"><span>Letterhead</span><select id="d-co" class="grow">${co() ? '' : '<option value="">Pick a letterhead</option>'}${cos.map(c => `<option value="${esc(c.id)}" ${c.id === doc.company ? 'selected' : ''}>${esc(c.name || 'No name yet')}</option>`).join('')}</select></label><a class="btn" id="d-colink" href="#letterhead-${esc(doc.company)}">Edit letterhead</a></div>
    <div class="row"><div class="seg" role="group" aria-label="Paper"><button data-set="paper" data-val="LETTER">US Letter</button><button data-set="paper" data-val="A4">A4</button></div><div class="seg" role="group" aria-label="Letterhead on"><button data-set="header" data-val="all">Every page</button><button data-set="header" data-val="first">First page only</button></div></div>
    <details class="more"><summary>Footer, page numbers${doc.kind === 'text' ? ', font and text size' : ''}</summary><div class="stack">
      <div class="row"><label class="tick"><input type="checkbox" id="d-footer" ${doc.footer ? 'checked' : ''}>Footer</label><input id="d-ftext" class="grow" style="width:auto" placeholder="Footer text" aria-label="Footer text" value="${esc(doc.footerText)}"></div>
      <label class="tick"><input type="checkbox" id="d-nums" ${doc.numbers ? 'checked' : ''}>Page numbers</label>
      ${doc.kind === 'text' ? `<div class="two"><label class="field"><span>Font</span><select id="d-font"><option value="">Same as the letterhead</option>${Object.keys(FONTS).map(f => `<option ${doc.font === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label><label class="field"><span>Text size</span><select id="d-size">${[9, 9.5, 10, 10.5, 11, 12].map(n => `<option ${+doc.size === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>` : ''}</div></details>
    <div id="body" class="stack"></div>
  </section><section class="look desk" aria-label="Preview"><div class="info"><b id="p-info">Making the preview…</b><span id="p-side"></span></div><div id="pages"></div></section></div>`;
  const ed = () => $('#ed');

  // preview
  const current = () => proposal && look === 'new' ? {...doc, html: proposal.html} : doc;
  const paint = async () => {
    const c = co(), me = paint.n = (paint.n || 0) + 1; if (!c) { $('#p-info').textContent = 'Pick a letterhead to see the page.'; $('#pages').textContent = ''; return; }
    try {
      const bytes = await buildPdf(current(), c); if (dead || me !== paint.n) return; const n = await Preview.show(bytes, $('#pages')); if (n === null || dead) return;
      const bad = missing(parse(current().html || '').textContent + Object.values(doc.blanks || {}).join('')); const warn = bad.length ? ` These characters cannot be printed: ${bad.slice(0, 8).join(' ')}` : '';
      $('#p-info').textContent = `${n} page${n > 1 ? 's' : ''}, ${PAPER[doc.paper].name}.${warn}`; $('#p-info').className = warn ? 'warn' : ''; v.dataset.ready = String((+v.dataset.ready || 0) + 1);
    } catch (e) { if (!dead && me === paint.n) { console.error(e); $('#p-info').textContent = 'The preview could not be made. ' + (e.message || ''); } }
  };
  const preview = debounce(paint, 450), changed = () => { save(); preview(); };
  const ro = new ResizeObserver(debounce(() => { if (!dead && $('#pages')?.clientWidth && Math.abs($('#pages').clientWidth - (ro.w || 0)) > 40) { ro.w = $('#pages').clientWidth; preview.now(); } }, 200)); ro.observe($('#pages')); leaving(() => ro.disconnect());

  // settings
  const segs = () => $$('[data-set]', v).forEach(b => b.setAttribute('aria-pressed', doc[b.dataset.set] === b.dataset.val));
  $('#title').oninput = e => { doc.title = e.target.value.trim() || 'Untitled document'; save(); };
  $('#d-co').onchange = e => { doc.company = e.target.value; App.lastCo = doc.company; Store.kv('last-company', doc.company); $('#d-colink').href = '#letterhead-' + doc.company; body(); changed(); };
  v.onclick = e => {
    const s = e.target.closest('[data-set]'), t = e.target.closest('[data-tab]'); if (s && s.tagName === 'BUTTON') { doc[s.dataset.set] = s.dataset.val; segs(); changed(); }
    if (t && t.tagName === 'BUTTON') { $('.split').dataset.tab = t.dataset.tab; $$('.tabs button').forEach(b => b.setAttribute('aria-pressed', b === t)); if (t.dataset.tab === 'view') preview.now(); }
  };
  $('#d-footer').onchange = e => { doc.footer = e.target.checked; changed(); if (doc.footer && !doc.footerText) $('#d-ftext').focus(); };
  $('#d-ftext').oninput = e => { doc.footerText = e.target.value; if (e.target.value.trim() && !doc.footer) { doc.footer = true; $('#d-footer').checked = true; } changed(); };
  $('#d-nums').onchange = e => { doc.numbers = e.target.checked; changed(); };
  if ($('#d-font')) { $('#d-font').onchange = e => { doc.font = e.target.value; edFont(); changed(); }; $('#d-size').onchange = e => { doc.size = +e.target.value; changed(); }; }
  const edFont = () => { if (ed()) ed().style.fontFamily = `"DD ${doc.font || co()?.layout.font || 'Open Sans'}", sans-serif`; };

  // finished file
  async function finish() {
    if (!co()) { toast('Pick a letterhead first.'); return null; } sync();
    if (doc.kind === 'pdf' && !doc.pdf) { toast('Choose a PDF first.'); return null; }
    if (doc.kind === 'text') {
      const auto = autoBlanks(co()), open = blanksIn(doc.html).filter(k => !String(doc.blanks[k] ?? auto[k] ?? '').trim());
      if (open.length && !await ask({title: `${open.length} blank${open.length > 1 ? 's are' : ' is'} still empty`, text: `${open.slice(0, 6).map(labelOf).join(', ')}${open.length > 6 ? ' and more' : ''}. ${open.length > 1 ? 'They will print as lines' : 'It will print as a line'} to fill in by hand.`, ok: 'Continue anyway', cancel: 'Go back and fill in'})) return null;
    }
    return buildPdf(doc, co(), {final: true});
  }
  const work = async (b, fn) => { b.disabled = true; try { await fn(); } catch (e) { console.error(e); toast('The PDF could not be made. ' + (e.message || '')); } finally { b.disabled = false; } };
  $('#b-pdf').onclick = e => work(e.currentTarget, async () => { const u8 = await finish(); if (u8) await saveFile(fileName(doc.title) + '.pdf', new Blob([u8], {type: 'application/pdf'})); });
  if ($('#b-print')) $('#b-print').onclick = e => work(e.currentTarget, async () => { const u8 = await finish(); if (!u8) return; const u = URL.createObjectURL(new Blob([u8], {type: 'application/pdf'})); if (!window.open(u, '_blank')) toast('The window was blocked. Download the PDF and print it from there.'); setTimeout(() => URL.revokeObjectURL(u), 600000); });
  if ($('#b-tpl')) $('#b-tpl').onclick = async () => { sync(); const r = await ask({title: 'Save as template', text: 'The wording is saved and the filled-in blanks are left empty, ready for the next document.', fields: [{name: 'name', label: 'Template name', value: doc.title}], ok: 'Save template'}); if (!r?.name) return; await Store.put('docs', {...copy(doc), id: 'tpl' + uid(), title: r.name, blanks: {}, template: true, updated: Date.now()}); toast('Template saved. It is on the Documents page.'); };

  // ---------- content: text ----------
  const sync = () => { const e = ed(); if (e && !proposal) { const n = cleanHtml(e.innerHTML); if (n !== doc.html) { doc.html = n; return true; } } return false; };
  function body() {
    const b = $('#body'); if (doc.kind === 'pdf') return pdfBody(b);
    b.innerHTML = `<div class="drop slim" id="up-drop"><span><strong>Upload your information</strong><small>Text file or PDF. DocDesk puts it into this document.</small></span><button id="up-btn">Choose a file</button></div><div id="ai-wrap"></div><fieldset id="bl" hidden><legend>Fill in the blanks</legend><div class="blanks" id="bl-list"></div><div id="bl-auto"></div></fieldset>
      <div><div class="tools" id="tools" role="toolbar" aria-label="Text tools"><select id="t-style" aria-label="Text style"><option value="p">Normal text</option><option value="h1">Title</option><option value="h2">Heading</option><option value="h3">Small heading</option></select>
      <button data-c="bold" aria-label="Bold"><b>B</b></button><button data-c="italic" aria-label="Italic"><i>I</i></button><button data-c="underline" aria-label="Underline"><u>U</u></button><button data-c="insertUnorderedList">List</button><button data-c="insertOrderedList">1. List</button>
      <select id="t-align" aria-label="Line up text"><option value="justifyLeft">Left</option><option value="justifyCenter">Centre</option><option value="justifyRight">Right</option><option value="justifyFull">Both sides</option></select>
      <button data-x="blank">Add blank</button><button data-x="table">Table</button><button data-x="sign">Signature lines</button><button data-x="mysign">My signature</button><button data-x="pic">Picture</button><button data-x="link">Link</button><button data-x="line">Line</button><button data-x="page">New page</button><button data-c="removeFormat">Clear style</button><button data-c="undo">Undo</button><button data-c="redo">Redo</button><div class="ctx" id="ctx"></div></div>
      <div class="ed" id="ed" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Document text" spellcheck="true"></div></div>`;
    const e = ed(); e.innerHTML = cleanHtml(doc.html); edFont(); document.execCommand('defaultParagraphSeparator', false, 'p'); aiBox(); blanks(true); mark(); tools(); record();
    e.addEventListener('input', () => { lift(); mark(); typed(); });
    e.addEventListener('beforeinput', ev => { if (ev.inputType === 'historyUndo') { ev.preventDefault(); undo(); } if (ev.inputType === 'historyRedo') { ev.preventDefault(); redo(); } });
    e.addEventListener('paste', ev => {
      const cd = ev.clipboardData, f = [...cd.files].find(x => /^image\//.test(x.type)), h = cd.getData('text/html'), t = cd.getData('text/plain'); ev.preventDefault();
      if (f && !h) return addPicture(f);
      const rich = h && /<(b|strong|i|em|u|h[1-6]|ul|ol|li|table|a|p|br|span)\b/i.test(h); let out = rich ? cleanPaste(h) : fromText(t);
      if (rich && t && looksMarkdown(t) && !/<(strong|h[1-6]|ul|ol|table|li)\b/i.test(out)) out = markdown(t);
      if (/^<p>[^]*<\/p>$/.test(out) && out.indexOf('<p>', 3) < 0) out = out.slice(3, -4); put(out);
    });
    e.addEventListener('keydown', ev => { const k = ev.key.toLowerCase(); if ((ev.ctrlKey || ev.metaKey) && (k === 'z' || k === 'y')) { ev.preventDefault(); k === 'y' || ev.shiftKey ? redo() : undo(); return; } if (ev.key === 'Tab') { const td = cell(); if (!td) return; ev.preventDefault(); const all = [...td.closest('table').querySelectorAll('td,th')], i = all.indexOf(td) + (ev.shiftKey ? -1 : 1); if (i === all.length) { rowAdd(td); return; } if (all[i]) caret(all[i]); } });
    e.addEventListener('click', ev => pickImg(ev.target.tagName === 'IMG' ? ev.target : null));
    dropZone(e, f => /^image\//.test(f.type) ? addPicture(f) : upload(f)); dropZone($('#up-drop'), upload); $('#up-btn').onclick = async () => { const f = await pickFile(FILES); if (f) upload(f); };
  }
  const typed = debounce(() => { if (proposal) return; record(); if (sync()) { blanks(); changed(); } }, 300);
  leaving.first(() => { if (doc.kind === 'text' && sync()) { doc.updated = Date.now(); saving(Store.put('docs', doc)); } });
  function mark() { if (!CSS.highlights || !window.Highlight) return; const h = new Highlight(), w = document.createTreeWalker(ed(), NodeFilter.SHOW_TEXT); while (w.nextNode()) for (const m of w.currentNode.data.matchAll(BLANK)) { const r = new Range(); r.setStart(w.currentNode, m.index); r.setEnd(w.currentNode, m.index + m[0].length); h.add(r); } CSS.highlights.set('blank', h); }
  function blanks(force) {
    const ks = blanksIn(proposal && look === 'new' ? proposal.html : doc.html), auto = co() ? autoBlanks(co()) : {}, sig = ks.join(); $('#bl').hidden = !ks.length; if (!force && blanks.sig === sig) return; blanks.sig = sig;
    const one = k => { const val = doc.blanks[k] ?? ''; return `<label class="field ${val || auto[k] ? '' : 'empty'} ${val.length > 60 ? 'wide' : ''}"><span>${esc(labelOf(k))}</span><textarea id="bl-${esc(k)}" data-b="${esc(k)}" rows="1" placeholder="${esc(String(auto[k] || '').split('\n')[0])}">${esc(val)}</textarea></label>`; };
    const own = ks.filter(k => !auto[k]), given = ks.filter(k => auto[k]);
    $('#bl-list').innerHTML = own.map(one).join(''); $('#bl-auto').innerHTML = given.length ? `<details class="more"><summary>Filled in for you: ${esc(given.map(labelOf).join(', '))}</summary><div class="blanks">${given.map(one).join('')}</div></details>` : '';
    $$('[data-b]', v).forEach(t => { const grow = () => { t.style.height = '42px'; if (t.scrollHeight > 44) t.style.height = Math.min(160, t.scrollHeight + 2) + 'px'; }; grow(); t.oninput = () => { grow(); if (t.value) doc.blanks[t.dataset.b] = t.value; else delete doc.blanks[t.dataset.b]; t.parentElement.classList.toggle('empty', !t.value && !auto[t.dataset.b]); changed(); }; });
  }

  // Information from a file, put into this document.
  async function upload(file) {
    if (proposal) return toast('Keep or drop Claude’s version first.'); if (!co()) return toast('Pick a letterhead first.'); sync(); let f; try { toast('Reading your file…'); f = await readFile(file, co()); $('#toast').textContent = ''; } catch (e) { return uploadError(e); }
    const c = await askFile(f, {co: co(), doc}); if (!c || dead) return; const was = copy({html: doc.html, blanks: doc.blanks, footer: doc.footer, footerText: doc.footerText, kind: doc.kind, pdf: doc.pdf, numbers: doc.numbers}), redraw = () => { body(); $('#d-footer').checked = doc.footer; $('#d-ftext').value = doc.footerText; changed(); };
    const undoIt = msg => toast(msg, 'Undo', () => { if (dead) return; const kind = doc.kind; Object.assign(doc, was); if (kind !== doc.kind) { Store.put('docs', doc); route(); } else redraw(); });
    if (c.how === 'claude') { doc.ai = true; doc.source = f.scanned ? null : {name: f.name, text: c.text}; doc.aiWant = c.want; aiBox(); return run(false, {want: c.want, shape: doc.html, pics: f.scanned ? await pagePictures(f.bytes) : []}); }
    if (c.how === 'pages') { try { doc.pdf = await importPdf(file); } catch (e) { return uploadError(e); } doc.kind = 'pdf'; doc.numbers = false; await Store.put('docs', doc); route(); return undoIt('Your PDF pages are now on the letterhead.'); }
    if (c.how === 'words') { doc.html = c.html; if (c.footer) { doc.footer = true; doc.footerText = c.footer; } redraw(); return undoIt('Your text is in the document.'); }
    doc.html = cleanHtml(withRows(doc.html, c.match.extra)); doc.blanks = {...doc.blanks, ...c.match.set}; redraw(); const n = blanksIn(doc.html).filter(k => !doc.blanks[k] && !autoBlanks(co())[k]).length; undoIt(n ? `Details filled in. ${n} blank${n > 1 ? 's' : ''} still empty.` : 'Details filled in. No blanks left.');
  }

  // ---------- toolbar ----------
  const inEd = () => { const s = getSelection(); return s.rangeCount && ed()?.contains(s.anchorNode) ? s : null; };
  const el = () => { const s = inEd(); if (!s) return null; const n = s.anchorNode; return n.nodeType === 1 ? n : n.parentElement; };
  const cell = () => el()?.closest('td,th'), caret = n => { const r = new Range(); r.selectNodeContents(n); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  const back = () => { const now = inEd()?.getRangeAt(0).cloneRange() || (savedRange && ed().contains(savedRange.startContainer) ? savedRange : null); ed().focus(); if (now) { const s = getSelection(); s.removeAllRanges(); s.addRange(now); } else caret(ed()); };
  const NEST = 'p>ul,p>ol,p>p,p>table,p>h1,p>h2,p>h3,p>div,p>hr';
  // Browsers sometimes nest blocks inside a paragraph. Lift them out, and keep the cursor where it was.
  function lift() { const e = ed(); if (!$(NEST, e)) return; const s = getSelection(), keep = inEd() && [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset]; for (let i = 0; i < 50 && $(NEST, e); i++) { const b = $(NEST, e), p = b.parentNode, tail = document.createElement('p'); while (b.nextSibling) tail.append(b.nextSibling); p.after(b); if (tail.childNodes.length) b.after(tail); if (!p.childNodes.length) p.remove(); } if (keep && e.contains(keep[0]) && e.contains(keep[2])) s.setBaseAndExtent(...keep); }
  const BLK = /^(P|DIV|H1|H2|H3|UL|OL|TABLE|HR|BLOCKQUOTE)$/, blank = n => !n.textContent.trim() && !$('img,hr,table', n);
  // Puts words at the cursor, or whole blocks (paragraphs, tables, lines) between the blocks around it.
  function put(html) {
    back(); const box = document.createElement('div'); box.innerHTML = html;
    if (![...box.children].some(c => BLK.test(c.tagName))) { document.execCommand('insertHTML', false, html); lift(); mark(); typed(); return; }
    const s = getSelection(), r = s.getRangeAt(0); r.deleteContents(); const td = cell(), root = td && !$('table', box) ? td : ed(), nodes = [...box.childNodes].filter(n => n.nodeType === 1 || n.textContent.trim()), end = nodes[nodes.length - 1], li = el()?.closest('li');
    let at = r.startContainer; if (at === root) at = root.childNodes[r.startOffset] || root.lastChild; else while (at && at.parentNode !== root) at = at.parentNode;
    if (li && nodes.every(n => /^[UO]L$/.test(n.tagName))) { const items = nodes.flatMap(n => [...n.children]); li.after(...items); if (blank(li)) li.remove(); caret(items[items.length - 1]); lift(); mark(); typed(); return; }
    if (!at) root.append(...nodes);
    else if (at.nodeType === 1 && /^(P|H[123]|DIV)$/.test(at.tagName)) {
      if (blank(at)) at.replaceWith(...nodes);
      else { const t = new Range(); t.selectNodeContents(at); t.setStart(r.startContainer, r.startOffset); const rest = at.cloneNode(false); rest.append(t.extractContents()); at.after(...nodes); if (!blank(rest)) end.after(rest); if (blank(at)) at.remove(); }
    } else at.after(...nodes);
    if (!td && /^(TABLE|HR)$/.test(end.tagName) && !end.nextElementSibling) { const x = document.createElement('p'); x.innerHTML = '<br>'; end.after(x); caret(x); } else caret(/^(TABLE|HR)$/.test(end.tagName) ? end.nextElementSibling || root : end);
    lift(); sizes(); mark(); typed();
  }
  // Undo and redo that cover typing, tables, pictures and Claude's changes.
  const hist = {past: [], next: [], now: null};
  const spot = () => { const s = inEd(); return s ? path(s.focusNode, s.focusOffset) : null; }, snap = () => ({html: ed().innerHTML.replace(/ class="sel"/g, ''), at: spot()});
  const record = () => { const n = snap(); if (!hist.now) { hist.now = n; return; } if (n.html !== hist.now.html) { hist.past.push(hist.now); if (hist.past.length > 200) hist.past.shift(); hist.next = []; } hist.now = n; };
  function travel(from, to) { if (proposal) return; record(); if (!from.length) return; to.push(hist.now); hist.now = from.pop(); img = null; ed().innerHTML = hist.now.html; ed().focus(); try { let n = ed(); const a = hist.now.at; for (const i of a.slice(0, -1)) n = n.childNodes[i]; getSelection().collapse(n, a[a.length - 1]); } catch { caret(ed()); } mark(); ctx(true); if (sync()) { blanks(); changed(); } }
  const undo = () => travel(hist.past, hist.next), redo = () => travel(hist.next, hist.past);
  function onSel() { const s = inEd(); if (!s) return; savedRange = s.getRangeAt(0).cloneRange(); const n = el(), h = n.closest('h1,h2,h3'); $('#t-style').value = h && ed().contains(h) ? h.tagName.toLowerCase() : 'p'; for (const c of ['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList']) $(`[data-c="${c}"]`, v)?.classList.toggle('on', document.queryCommandState(c)); $('#t-align').value = ['justifyCenter', 'justifyRight', 'justifyFull'].find(c => document.queryCommandState(c)) || 'justifyLeft'; ctx(); scope(); }
  function tools() {
    document.removeEventListener('selectionchange', onSel); document.addEventListener('selectionchange', onSel);
    $('#tools').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
    $$('[data-c]', v).forEach(b => b.onclick = () => { if (b.dataset.c === 'undo') return undo(); if (b.dataset.c === 'redo') return redo(); back(); document.execCommand(b.dataset.c); lift(); typed(); onSel(); });
    $('#t-style').onchange = e => { const t = e.target.value; back(); document.execCommand('formatBlock', false, t); lift(); typed(); }; $('#t-align').onchange = e => { const t = e.target.value; back(); document.execCommand(t); typed(); };
    const X = {
      blank: async () => { const r = await ask({title: 'Add a blank', text: 'A blank is a gap you fill in each time, such as a name or a date.', fields: [{name: 'n', label: 'What goes here?', hint: 'Candidate name'}], ok: 'Add'}); const k = r?.n.replace(/[^\p{L}\p{N} _-]/gu, ''); if (k?.trim()) put(`{{${esc(keyOf(k))}}}`); },
      table: async () => { const r = await ask({title: 'Add a table', fields: [{name: 'c', label: 'Columns', value: '3'}, {name: 'r', label: 'Rows, with the heading row', value: '4'}], ok: 'Add'}); if (!r) return; const c = clamp(parseInt(r.c) || 3, 1, 8), n = clamp(parseInt(r.r) || 4, 1, 60); put(`<table><tbody>${Array.from({length: n}, (_, i) => `<tr>${(i || n === 1 ? '<td><br></td>' : '<th><br></th>').repeat(c)}</tr>`).join('')}</tbody></table>`); },
      sign: () => put(SIGN('For {{company_name}}', 'For {{other_party}}')),
      mysign: () => { const s = co()?.sign; if (!s) return toast('Add your signature picture to the letterhead first.', 'Go there', () => go('letterhead-' + doc.company)); put(`<img src="${s.img}" data-w="${cell() ? 60 : 28}" style="width:${cell() ? 60 : 28}%" alt="Signature">`); sizes(); typed(); },
      pic: async () => { const f = await pickFile('image/*'); if (f) addPicture(f); },
      link: async () => { const s = savedRange && !savedRange.collapsed ? savedRange.toString() : '', r = await ask({title: 'Add a link', fields: [{name: 't', label: 'Words to show', value: s}, {name: 'u', label: 'Web or email address', hint: 'www.example.com'}], ok: 'Add'}); if (!r?.u) return; const u = /^(https?:|mailto:|tel:)/i.test(r.u) ? r.u : r.u.includes('@') ? 'mailto:' + r.u : 'https://' + r.u; put(`<a href="${esc(u)}">${esc(r.t || r.u)}</a>`); },
      line: () => put('<hr>'), page: () => put('<hr class="page">')
    };
    $$('[data-x]', v).forEach(b => b.onclick = () => X[b.dataset.x]());
  }
  async function addPicture(f) { try { const src = await Img.open(f, 1600); put(`<p><img src="${src}" data-w="60" style="width:60%" alt=""></p>`); } catch (e) { toast(e.message); } }
  const sizes = () => $$('img', ed()).forEach(i => { i.style.width = (i.dataset.w || 60) + '%'; });
  const rowAdd = td => { const tr = td.closest('tr'), n = tr.cloneNode(true); $$('td,th', n).forEach(c => { const d = document.createElement('td'); d.innerHTML = '<br>'; c.replaceWith(d); }); tr.after(n); caret(n.cells[0]); typed(); };
  function pickImg(i) { img?.classList.remove('sel'); img = i; img?.classList.add('sel'); ctx(true); }
  function ctx(force) {
    const box = $('#ctx'); if (!box) return; const td = cell(), mode = img ? 'img' : td ? 'td' : ''; if (!force && box.dataset.mode === mode) return; box.dataset.mode = mode;
    if (img) { const w = +img.dataset.w || 60; box.innerHTML = `<label class="row" style="flex:1 1 200px"><span>Picture size</span><input type="range" class="grow" style="width:auto" min="8" max="100" value="${w}" id="im-w"></label><button id="im-rm">Remove picture</button>`; $('#im-w').oninput = e => { img.dataset.w = e.target.value; img.style.width = e.target.value + '%'; typed(); }; $('#im-rm').onclick = () => { img.remove(); img = null; ctx(true); typed(); }; return; }
    if (!td) { box.innerHTML = ''; return; }
    box.innerHTML = '<span>Table:</span><button data-t="r+">Add row</button><button data-t="c+">Add column</button><button data-t="r-">Delete row</button><button data-t="c-">Delete column</button><button data-t="b">Lines on or off</button><button data-t="x">Delete table</button>';
    $$('[data-t]', box).forEach(b => b.onclick = () => { back(); const td = cell(); if (!td) return; const tb = td.closest('table'), i = td.cellIndex, k = b.dataset.t;
      if (k === 'r+') return rowAdd(td); if (k === 'c+') for (const r of tb.rows) { const c = r.cells[Math.min(i, r.cells.length - 1)], n = document.createElement(c.tagName); n.innerHTML = '<br>'; c.after(n); }
      if (k === 'r-') { const r = td.closest('tr'); if (tb.rows.length > 1) r.remove(); else tb.remove(); } if (k === 'c-') { if (tb.rows[0].cells.length > 1) for (const r of tb.rows) r.cells[i]?.remove(); else tb.remove(); }
      if (k === 'b') tb.classList.toggle('plain'); if (k === 'x') tb.remove(); typed(); ctx(true); });
  }

  // ---------- Claude ----------
  let part = null; // the selected part, as positions inside the text
  const top = n => { while (n && n.parentNode !== ed()) n = n.parentNode; return n; };
  function pickPart() {
    if (!savedRange || savedRange.collapsed || !ed().contains(savedRange.commonAncestorContainer)) return null; const r = savedRange.cloneRange(), c = r.commonAncestorContainer, one = (c.nodeType === 1 ? c : c.parentElement).closest('p,li,td,th,h1,h2,h3'), inline = one && ed().contains(one);
    if (!inline) { const a = r.startContainer === ed() ? ed().childNodes[r.startOffset] : top(r.startContainer), z = r.endContainer === ed() ? ed().childNodes[r.endOffset - 1] : top(r.endContainer); if (!a || !z) return null; r.setStartBefore(a); r.setEndAfter(z); }
    if (!r.toString().trim()) return null; const d = document.createElement('div'); d.append(r.cloneContents()); return {r, inline, html: cleanHtml(d.innerHTML)};
  }
  const path = (n, o) => { const p = [o]; while (n !== ed()) { p.unshift([...n.parentNode.childNodes].indexOf(n)); n = n.parentNode; } return p; };
  function withPart(pt, html) { const c = ed().cloneNode(true), find = p => { let n = c; for (const i of p.slice(0, -1)) n = n.childNodes[i]; return [n, p[p.length - 1]]; }, r = new Range(); r.setStart(...find(pt.a)); r.setEnd(...find(pt.z)); r.deleteContents(); let h = html; if (pt.inline) { const b = parse(html); if (b.children.length === 1 && /^(P|LI|H[123])$/.test(b.firstElementChild.tagName) && !b.firstElementChild.nextSibling) h = b.firstElementChild.innerHTML; } r.insertNode(document.createRange().createContextualFragment(h)); return cleanHtml(c.innerHTML); }
  const scope = () => { const s = $('#aiw-scope'); if (s) s.textContent = savedRange && !savedRange.collapsed && savedRange.toString().trim() ? 'Only the part you selected will change.' : ''; };
  function aiBox(busy, err) {
    const w = $('#ai-wrap'); if (!w) return; const want = $('#aiw-want')?.value ?? doc.aiWant ?? '', has = !!parse(doc.html).textContent.trim();
    if (proposal) {
      w.innerHTML = `<div class="box claude"><p><strong>${busy ? 'Claude is writing…' : 'Claude’s version is ready.'}</strong> ${busy ? '' : 'Check every fact before you send it.'}${proposal.cut ? ' It stopped early because the text is long.' : ''}</p><div class="row">${busy ? '<button id="aiw-stop">Stop</button>' : `<div class="seg" role="group"><button data-look="old" aria-pressed="${look === 'old'}">Before</button><button data-look="new" aria-pressed="${look === 'new'}">After</button></div><button class="main" id="aiw-keep">Keep it</button><button id="aiw-drop">Go back to mine</button>`}</div></div>`;
      $('#aiw-stop')?.addEventListener('click', () => ctl?.abort());
      if (!busy) { $$('[data-look]', w).forEach(b => b.onclick = () => { look = b.dataset.look; showEd(); aiBox(); }); $('#aiw-keep').onclick = () => { doc.html = proposal.html; endAi(); record(); toast('Kept.', 'Undo', () => { if (!dead) undo(); }); }; $('#aiw-drop').onclick = () => endAi(); }
      return;
    }
    w.innerHTML = `<label class="tick"><input type="checkbox" id="aiw-on" ${doc.ai ? 'checked' : ''}>Let Claude write or change the text</label>${doc.ai ? `<div class="box claude"><label class="field"><span>Tell Claude what you need</span><textarea id="aiw-want" rows="3" placeholder="Write an offer letter for a part-time designer, with a three-month trial period">${esc(want)}</textarea></label><div class="row"><button class="main" id="aiw-new">Write a new one</button>${has ? '<button id="aiw-edit">Change my text</button>' : ''}<small id="aiw-scope"></small></div>${doc.source ? `<div class="row"><small>Claude also reads your file: ${esc(doc.source.name)}</small><button class="quiet" id="aiw-nofile">Remove file</button></div>` : ''}${err ? `<p class="warn">${esc(err)}</p>` : ''}<small>${AI.ready() ? 'Your request, this document’s text and the file above, if there is one, are sent to Claude when you press a button. Values you typed in the blanks are not sent.' : esc(AI.why())}</small></div>` : ''}`;
    $('#aiw-on').onchange = e => { doc.ai = e.target.checked; save(); aiBox(); };
    if (!doc.ai) return; $('#aiw-want').oninput = e => { doc.aiWant = e.target.value; save(); };
    $('#aiw-nofile')?.addEventListener('click', () => { doc.source = null; save(); aiBox(); }); $('#aiw-new').onclick = () => run(false); $('#aiw-edit')?.addEventListener('click', () => run(true)); scope();
  }
  function showEd() { const e = ed(), p = !!proposal; e.contentEditable = p ? 'false' : 'true'; $('#tools').hidden = p; e.innerHTML = p && look === 'new' ? proposal.html : cleanHtml(doc.html); sizes(); mark(); blanks(); if (!proposal?.busy) preview(); }
  function endAi() { proposal = null; part = null; savedRange = null; showEd(); aiBox(); blanks(true); changed(); }
  async function run(edit, job) {
    const want = job ? job.want || `Write the ${job.kind || doc.title} using the facts in the file.` : $('#aiw-want').value.trim() || (doc.source && !edit ? `Write the ${doc.title} using the facts in the file.` : ''); if (!want) return $('#aiw-want').focus(); if (!AI.ready()) return aiBox(false, AI.why()); sync();
    const pk = edit ? pickPart() : null; part = pk && {a: path(pk.r.startContainer, pk.r.startOffset), z: path(pk.r.endContainer, pk.r.endOffset), inline: pk.inline, html: pk.html};
    const live = part ? ed().cloneNode(true) : null; ctl = new AbortController(); proposal = {html: doc.html, busy: true}; look = 'new'; const mine = proposal; aiBox(true); showEd(); const src = part;
    const place = t => { const h = AI.html(t); if (!src) return h; ed().innerHTML = live.innerHTML; return withPart(src, h); };
    try {
      let lastT = 0; const r = await AI.ask(AI.writePrompt({want, html: edit ? (part ? part.html : doc.html) : '', part: !!part, co: co() || newCompany(), title: job?.kind || doc.title, source: part ? '' : doc.source?.text, shape: job?.shape, pictures: !!job?.pics?.length}), {signal: ctl.signal, images: job?.pics || [], onText: t => { if (dead || proposal !== mine || src || Date.now() - lastT < 250) return; lastT = Date.now(); ed().innerHTML = AI.html(t.replace(/<[^>]*$/, '')); mark(); }});
      if (dead || proposal !== mine) return; const html = place(r.text); if (!parse(html).textContent.trim()) throw new Error('Claude sent nothing usable back. Try again.');
      proposal = {html, cut: r.cut}; showEd(); aiBox();
    } catch (e) { if (dead) return; proposal = null; part = null; showEd(); aiBox(false, e.stopped ? '' : e.message); }
  }

  // ---------- content: a PDF ----------
  function pdfBody(b) {
    const s = doc.pdf, n = s?.pages.length || 0; curPage = Math.min(curPage, Math.max(0, n - 1));
    b.innerHTML = `<div class="drop" id="drop"><strong>${s ? esc(s.name) : 'Drop a PDF here'}</strong>${s ? `<small>${n} page${n > 1 ? 's' : ''}. The words stay exactly as they are.</small>` : ''}<button id="b-choose">${s ? 'Use another PDF' : 'Choose a PDF'}</button></div>
      ${s ? `<h2>What to keep from each page</h2><p>Drag the blue edges to cut off an old letterhead or empty space.</p><div class="row"><label class="row"><span>Page</span><select id="c-page">${s.pages.map((_, i) => `<option value="${i}" ${i === curPage ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>${n > 1 ? `<label class="row"><span>Cut</span><select id="c-scope"><option value="one">this page only</option><option value="all">all pages the same</option></select></label>` : ''}</div>
      <div class="crop" id="crop"></div><div class="row"><button id="c-auto">Cut empty edges for me</button><button id="c-full">Keep whole pages</button></div><h2>Need to change the words?</h2><div class="row"><button id="c-words">Turn this PDF into text I can edit</button></div>` : ''}`;
    const load = async f => { try { toast('Reading your PDF…'); doc.pdf = await importPdf(f); $('#toast').textContent = ''; if (doc.pdf.lost) toast('Some notes or stamps in this PDF could not be copied. Check the preview.'); if (/^Untitled/.test(doc.title)) { doc.title = f.name.replace(/\.pdf$/i, ''); $('#title').value = doc.title; } curPage = 0; pdfBody(b); changed(); } catch (e) { toast(e.message); } };
    $('#b-choose').onclick = async () => { const f = await pickFile('application/pdf,.pdf'); if (f) load(f); }; dropZone($('#drop'), load);
    if (!s) return; const sc = () => $('#c-scope')?.value || 'one';
    $('#c-words').onclick = async () => { try { toast('Reading your PDF…'); const f = await readPdf(s.bytes, co()); if (f.scanned) return toast('This PDF is a scan, so its words cannot be read here.'); doc.kind = 'text'; doc.html = f.html; if (f.footer) { doc.footer = true; doc.footerText = f.footer; } await Store.put('docs', doc); route(); toast('Your words are ready to edit.', 'Undo', () => { doc.kind = 'pdf'; Store.put('docs', doc); route(); }); } catch (e) { uploadError(e); } };
    $('#c-page').onchange = e => { curPage = +e.target.value; cropper(); };
    $('#c-auto').onclick = () => { s.crop = {}; s.trim = true; cropper(); changed(); }; $('#c-full').onclick = () => { s.crop = {}; s.trim = false; cropper(); changed(); };
    async function cropper() {
      const box = $('#crop'), at = curPage, pdf = await openPdf(s.bytes); let c; try { const pg = await pdf.getPage(at + 1), v1 = pg.getViewport({scale: 1}), vp = pg.getViewport({scale: 860 / v1.width}); c = Img.canvas(vp.width, vp.height); await pg.render({canvasContext: c.getContext('2d'), viewport: vp}).promise; } finally { pdf.destroy(); }
      if (dead || at !== curPage || !document.contains(box)) return; box.innerHTML = '<div class="cut" tabindex="0" role="group" aria-label="Part of the page to keep">' + ['t', 'b', 'l', 'r'].map(x => `<i data-e="${x}"></i>`).join('') + '</div>'; box.prepend(c);
      const cut = $('.cut', box); let r = {...cropFor(doc, at)}, d = null; const show = () => { cut.style.cssText = `left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%`; }; show();
      const store = () => { s.crop = s.crop || {}; if (sc() === 'all') s.crop = {all: {...r}}; else s.crop[at] = {...r}; changed(); };
      box.onpointerdown = e => { const g = e.target.closest('[data-e]')?.dataset.e || (e.target === cut ? 'm' : ''); if (!g) return; e.preventDefault(); d = {g, x: e.clientX, y: e.clientY, r: {...r}}; box.setPointerCapture(e.pointerId); };
      box.onpointermove = e => { if (!d) return; const dx = (e.clientX - d.x) / box.clientWidth, dy = (e.clientY - d.y) / box.clientHeight, q = d.r, m = .04; if (d.g === 't') { r.y = clamp(q.y + dy, 0, q.y + q.h - m); r.h = q.y + q.h - r.y; } if (d.g === 'b') r.h = clamp(q.h + dy, m, 1 - q.y); if (d.g === 'l') { r.x = clamp(q.x + dx, 0, q.x + q.w - m); r.w = q.x + q.w - r.x; } if (d.g === 'r') r.w = clamp(q.w + dx, m, 1 - q.x); if (d.g === 'm') { r.x = clamp(q.x + dx, 0, 1 - q.w); r.y = clamp(q.y + dy, 0, 1 - q.h); } show(); };
      box.onpointerup = box.onpointercancel = () => { if (d) { d = null; store(); } };
      cut.onkeydown = e => { const k = {ArrowUp: ['y', -1], ArrowDown: ['y', 1], ArrowLeft: ['x', -1], ArrowRight: ['x', 1]}[e.key]; if (!k) return; e.preventDefault(); const [a, z] = k, dim = a === 'y' ? 'h' : 'w'; if (e.shiftKey) r[dim] = clamp(r[dim] + z * .005, .04, 1 - r[a]); else { const end = r[a] + r[dim]; r[a] = clamp(r[a] + z * .005, 0, end - .04); r[dim] = end - r[a]; } show(); store(); };
      if ($('#c-scope')) $('#c-scope').onchange = () => { if (sc() === 'all') store(); };
    }
    cropper();
  }
  const woke = () => { if (doc.kind === 'text' && !proposal) aiBox(); }; document.addEventListener('claude-ready', woke); leaving(() => document.removeEventListener('claude-ready', woke));
  segs(); body(); if (ed()) sizes(); preview.now();
  if (App.job?.id === doc.id) { const j = App.job; App.job = null; run(false, {...j, shape: doc.html}); }
}

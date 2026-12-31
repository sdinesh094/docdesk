// Letterheads: the list, and the editor where every part can be dragged, resized, recoloured or handed to Claude.
function viewLetterheads() {
  const v = $('#view'); v.className = '';
  const cos = Store.all('companies').sort((a, b) => a.name.localeCompare(b.name));
  v.innerHTML = `<section class="desk pad" style="min-height:100%"><div class="row"><h1 class="grow">Letterheads</h1><button class="main" id="b-addco">Add a company</button></div>
    <div class="cards">${cos.map(c => `<div class="card" data-id="${esc(c.id)}"><a href="#letterhead-${esc(c.id)}" aria-label="Edit ${esc(c.name)}">${headerSvg(c, c.paper)}</a><div class="row"><h2>${esc(c.name || 'No name yet')}</h2><a class="btn" href="#letterhead-${esc(c.id)}">Edit</a><button data-act="copy">Copy</button><button data-act="del">Delete</button></div></div>`).join('') || '<p>No letterhead yet. Add your company to begin.</p>'}</div></section>`;
  $('#b-addco').onclick = addCompany;
  v.onclick = async e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const co = Store.get('companies', b.closest('[data-id]').dataset.id);
    if (b.dataset.act === 'copy') { const n = {...copy(co), id: 'co' + uid(), name: co.name + ' (copy)', updated: Date.now()}; await Store.put('companies', n); go('letterhead-' + n.id); return; }
    const used = Store.all('docs').filter(d => d.company === co.id).length;
    if (Store.all('companies').length < 2) return toast('Keep at least one letterhead. Add another company first.');
    if (await ask({title: `Delete the ${co.name || 'unnamed'} letterhead?`, text: used ? `${used} document${used > 1 ? 's use' : ' uses'} it. They stay, but you will need to pick another letterhead for them.` : 'This cannot be undone.', ok: 'Delete', danger: true})) { await Store.del('companies', co.id); viewLetterheads(); }
  };
}
async function addCompany() {
  const r = await ask({title: 'Add a company', fields: [{name: 'name', label: 'Company name'}], ok: 'Add'}); if (!r) return;
  const c = newCompany({name: r.name}); await Store.put('companies', c); go('letterhead-' + c.id);
}

function viewLetterhead(id) {
  const co = Store.get('companies', id); if (!co) return go('letterheads');
  const v = $('#view'); v.className = '';
  let sel = 'logo', past = [], next = [], last = JSON.stringify(co.layout), guides = [], proposal = null, look = 'new', ctl = null;
  const save = debounce(async () => { co.updated = Date.now(); await saving(Store.put('companies', co)); }, 350); leaving(() => save.pending() && save.now());
  v.innerHTML = `
  <section class="desk pad pin">
    <div class="row" style="max-width:min(860px,96vh);margin:0 auto 12px"><h1 class="grow" id="lh-title">${esc(co.name || 'New letterhead')}</h1><button id="b-undo">Undo</button><button id="b-redo">Redo</button></div>
    <div class="stage" id="stage"></div>
    <div class="under"><p id="lh-note"></p><div class="seg" role="group" aria-label="Paper"><button data-paper="LETTER">US Letter</button><button data-paper="A4">A4</button></div></div>
  </section>
  <section class="pad cols">
    <div class="stack"><h2>Company details</h2>
      <label class="field"><span>Company name</span><input id="f-name" value="${esc(co.name)}"></label>
      <label class="field"><span>Address, one line per row</span><textarea id="f-address" rows="2">${esc(co.address)}</textarea></label>
      <div class="two"><label class="field"><span>Phone</span><input id="f-phone" value="${esc(co.phone)}"></label><label class="field"><span>Email</span><input id="f-email" value="${esc(co.email)}"></label></div>
      <label class="field"><span>Website</span><input id="f-website" value="${esc(co.website)}"></label>
      <label class="field"><span>Extra line, such as a registration number or slogan</span><input id="f-extra" value="${esc(co.extra)}"></label>
      <h2>Logo</h2><div class="logo" id="logo-box"></div>
      <h2>Used in documents</h2>
      <div class="two"><label class="field"><span>Usual footer text</span><input id="f-footerText" value="${esc(co.footerText)}"></label><label class="field"><span>Colour of headings</span><input type="color" id="f-accent" value="${co.layout.accent}"></label></div>
      <div class="row" id="extra-pics"></div>
    </div>
    <div class="stack"><h2>Layout</h2><div class="presets" id="presets"></div>
      <h2>Change one part</h2><div class="chips" id="chips"></div><div class="box" id="part"></div>
    </div>
    <div class="stack"><h2>Let Claude fix it</h2><div class="box claude" id="ai"></div></div>
  </section>`;
  const stage = $('#stage'), shown = () => proposal && look === 'new' ? {...co, layout: proposal.layout} : co;

  function draw() {
    const c = shown(), L = c.layout, {s, m} = headerArt(c, co.paper), W = m.W, H = Math.max(L.height + 96, 170), lock = !!proposal;
    const fake = Array.from({length: Math.floor((H - L.height - 14) / 15)}, (_, i) => `<rect x="${MARGIN}" y="${L.height + 8 + i * 15}" width="${(W - 2 * MARGIN) * [.34, .97, .93, .98, .6, .95][i % 6]}" height="5" rx="2.5" fill="#e6e6e3"/>`).join('');
    const hits = lock ? '' : Object.entries(m.boxes).map(([k, b]) => `<rect data-part="${k}" tabindex="0" role="button" aria-label="${PARTS[k]}. Use the arrow keys to move it." x="${b.x - 4}" y="${b.y - 3}" width="${b.w + 8}" height="${b.h + 6}"/>`).join('');
    const b = !lock && m.boxes[sel], pick = b ? `<rect class="sel" x="${b.x - 4}" y="${b.y - 3}" width="${b.w + 8}" height="${b.h + 6}"/><rect data-grip="${sel}" x="${b.x + b.w}" y="${b.y + b.h - 1}" width="9" height="9" rx="2"/>` : '';
    const edge = lock ? '' : `<g data-height="1"><rect x="0" y="${L.height - 7}" width="${W}" height="14" fill="transparent"/><path d="M0 ${L.height}H${W}" stroke="#1f5fe0" stroke-width=".8" stroke-dasharray="5 4"/><g transform="translate(${W - 150} ${L.height - 8})"><rect width="132" height="16" rx="8" fill="#1f5fe0"/><text x="66" y="11.4" text-anchor="middle" font-size="9.5" font-family="'DD DM Sans',sans-serif" fill="#fff">Document text starts here</text></g></g>`;
    stage.classList.toggle('lock', lock);
    stage.innerHTML = `<svg viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${fake}${s}${edge}${hits}${pick}${guides.map(g => g.x != null ? `<path class="guide" d="M${g.x} 0V${H}"/>` : `<path class="guide" d="M0 ${g.y}H${W}"/>`).join('')}</svg>`;
    const p = problems(c, co.paper); $('#lh-note').textContent = p[0] || 'Drag any part to move it. Drag its corner square to resize it.'; $('#lh-note').classList.toggle('warn', !!p[0]);
    $('#b-undo').disabled = !past.length || lock; $('#b-redo').disabled = !next.length || lock;
  }
  const drawSoon = () => { if (!drawSoon.q) drawSoon.q = requestAnimationFrame(() => { drawSoon.q = 0; draw(); }); };
  const commit = () => { const n = JSON.stringify(co.layout); if (n !== last) { past.push(last); if (past.length > 100) past.shift(); next = []; last = n; } save(); draw(); };
  const step = (from, to) => { if (!from.length || proposal) return; to.push(last); last = from.pop(); co.layout = JSON.parse(last); save(); all(); };
  const setLayout = l => { co.layout = cleanLayout(l, co.layout); commit(); all(); };
  $('#b-undo').onclick = () => step(past, next); $('#b-redo').onclick = () => step(next, past);
  const keys = e => { if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range') return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); step(past, next); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); step(next, past); } };
  document.addEventListener('keydown', keys); leaving(() => { document.removeEventListener('keydown', keys); ctl?.abort(); });

  // dragging
  let drag = null; const pt = e => { const svg = $('svg', stage), r = svg.getBoundingClientRect(), k = svg.viewBox.baseVal.width / r.width; return {x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k}; };
  stage.addEventListener('pointerdown', e => {
    if (e.button || proposal) return; const g = e.target.closest('[data-grip]'), p = e.target.closest('[data-part]'), h = e.target.closest('[data-height]'); if (!g && !p && !h) return;
    e.preventDefault(); const k = g?.dataset.grip || p?.dataset.part; if (k && k !== sel) { sel = k; panel(); }
    const m = measure(co, co.paper); drag = {mode: g ? 'size' : p ? 'move' : 'height', k, at: pt(e), was: copy(co.layout), box: k && m.boxes[k], m}; stage.setPointerCapture(e.pointerId); draw();
  });
  stage.addEventListener('pointermove', e => {
    if (!drag) return; const q = pt(e), dx = q.x - drag.at.x, dy = q.y - drag.at.y, W = drag.m.W, was = drag.was; guides = [];
    if (drag.mode === 'height') co.layout.height = clamp(Math.round(was.height + dy), 40, 260);
    else {
      const b = co.layout.blocks[drag.k], w = was.blocks[drag.k], bx = drag.box;
      if (drag.mode === 'size') { const k = clamp(1 + Math.max(dx / bx.w, dy / bx.h), .2, 6); if (drag.k === 'logo') b.h = clamp(Math.round(w.h * k * 2) / 2, 8, 200); else { b.size = clamp(Math.round(w.size * k * 4) / 4, 6, 40); b.gap = clamp(Math.round(w.gap * b.size / w.size * 4) / 4, 7, 48); } }
      else {
        let nx = dx, ny = dy; const near = (mine, theirs, lim = 4) => { let best = null; for (const a of mine) for (const t of theirs) if (Math.abs(t - a) < lim && (!best || Math.abs(t - a) < Math.abs(best.d))) best = {d: t - a, t}; return best; };
        const others = Object.entries(drag.m.boxes).filter(([k]) => k !== drag.k), lines = drag.m.text.filter(t => t.k !== drag.k).map(t => t.y);
        const sx = near([bx.x + dx, bx.x + bx.w + dx], [MARGIN, W - MARGIN, ...others.flatMap(([, o]) => [o.x, o.x + o.w])]) || near([bx.x + bx.w / 2 + dx], [W / 2, ...others.map(([, o]) => o.x + o.w / 2)]);
        const sy = drag.k === 'logo' ? near([bx.y + dy, bx.y + bx.h + dy], [...others.flatMap(([, o]) => [o.y, o.y + o.h]), ...lines], 3) : near([w.y + dy], [...lines, ...(drag.m.logo ? [drag.m.logo.y + drag.m.logo.h] : [])], 3);
        if (sx) { nx += sx.d; guides.push({x: sx.t}); } if (sy) { ny += sy.d; guides.push({y: sy.t}); }
        b.x = clamp(w.x + nx / (W - 2 * MARGIN), -.12, 1.12); b.y = clamp(w.y + ny, 0, 250);
      }
    }
    drawSoon();
  });
  const drop = () => { if (!drag) return; drag = null; guides = []; co.layout = cleanLayout(co.layout, co.layout); commit(); panel(); };
  stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);
  stage.addEventListener('focusin', e => { const p = e.target.closest?.('[data-part]')?.dataset.part; if (p && p !== sel && !drag) { sel = p; panel(); draw(); $(`[data-part="${p}"]`, stage)?.focus(); } });
  stage.addEventListener('keydown', e => {
    const p = e.target.closest?.('[data-part]')?.dataset.part, d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key]; if (!p || !d) return; e.preventDefault();
    const b = co.layout.blocks[p], n = e.shiftKey ? 10 : 1; b.x = clamp(b.x + d[0] * n / (PAPER[co.paper].w - 2 * MARGIN), -.12, 1.12); b.y = clamp(b.y + d[1] * n, 0, 250); commit(); $(`[data-part="${p}"]`, stage)?.focus();
  });
  v.onclick = e => { const p = e.target.closest('[data-paper]'); if (p) { co.paper = p.dataset.paper; save(); papers(); draw(); } };
  const papers = () => $$('[data-paper]', v).forEach(b => b.setAttribute('aria-pressed', b.dataset.paper === co.paper));

  // details
  for (const k of ['name', 'address', 'phone', 'email', 'website', 'extra', 'footerText']) $('#f-' + k).addEventListener('input', e => {
    co[k] = e.target.value; if (k === 'extra' && e.target.value.trim() && !co.layout.blocks.extra.on) { co.layout.blocks.extra.on = true; commit(); chips(); } if (k === 'name') $('#lh-title').textContent = co.name || 'New letterhead'; save(); drawSoon(); presetsSoon();
  });
  $('#f-accent').addEventListener('input', e => { co.layout.accent = e.target.value; save(); }); $('#f-accent').addEventListener('change', commit);

  // logo
  async function useLogo(file, opt) {
    try {
      const src = file ? await Img.open(file) : co.logo.src, o = {trim: true, clear: false, ...(co.logo ? {trim: co.logo.trim, clear: co.logo.clear} : {}), ...opt}, r = await Img.tidy(src, o);
      co.logo = {src, ...o, img: r.img, w: r.w, h: r.h}; co.layout.blocks.logo.on = true; commit(); logoBox(); chips(); presets();
      if (file) toast(r.cut ? 'Logo added. The empty edges were cut off.' : 'Logo added.');
    } catch (e) { toast(e.message); }
  }
  function logoBox() {
    const l = co.logo;
    $('#logo-box').innerHTML = `<div class="pic">${l ? `<img src="${l.img}" alt="Your logo">` : '<small>No logo</small>'}</div><div class="stack" style="gap:4px"><div class="row"><button id="b-logo">${l ? 'Change logo' : 'Add your logo'}</button>${l ? '<button class="quiet" id="b-nologo">Remove</button>' : ''}</div>${l ? `<label class="tick"><input type="checkbox" id="c-trim" ${l.trim ? 'checked' : ''}>Cut off empty edges</label><label class="tick"><input type="checkbox" id="c-clear" ${l.clear ? 'checked' : ''}>Make the background see-through</label>` : '<small>PNG, JPG, WebP or SVG. You can also drop the file here.</small>'}</div>`;
    $('#b-logo').onclick = async () => { const f = await pickFile('image/*,.svg'); if (f) useLogo(f); };
    if (l) { $('#b-nologo').onclick = () => { co.logo = null; commit(); logoBox(); presets(); }; $('#c-trim').onchange = e => useLogo(null, {trim: e.target.checked}); $('#c-clear').onchange = e => useLogo(null, {clear: e.target.checked}); }
  }
  dropZone($('#logo-box'), f => useLogo(f));
  function pics() {
    const one = (k, name) => `<div class="row">${co[k] ? `<span class="logo"><span class="pic" style="width:120px;height:46px"><img src="${co[k].img}" alt="${name}"></span></span>` : ''}<button data-pic="${k}">${co[k] ? 'Change' : 'Add'} ${name}</button>${co[k] ? `<button class="quiet" data-nopic="${k}">Remove</button>` : ''}</div>`;
    $('#extra-pics').innerHTML = one('sign', 'signature picture') + one('footerImg', 'footer picture');
    $$('[data-pic]', v).forEach(b => b.onclick = async () => { const f = await pickFile('image/*,.svg'); if (!f) return; try { const k = b.dataset.pic, r = await Img.tidy(await Img.open(f), {trim: true, clear: k === 'sign', max: k === 'sign' ? 900 : 1800}); co[k] = {img: r.img, w: r.w, h: r.h}; save(); pics(); } catch (e) { toast(e.message); } });
    $$('[data-nopic]', v).forEach(b => b.onclick = () => { co[b.dataset.nopic] = null; save(); pics(); });
  }

  // layout presets and single parts
  const presets = () => { $('#presets').innerHTML = PRESETS.map(p => `<button data-preset="${p.id}">${headerSvg({...co, layout: p.layout}, co.paper, 134)}${p.name}</button>`).join(''); $$('[data-preset]', v).forEach(b => b.onclick = () => { if (proposal) return; const p = PRESETS.find(x => x.id === b.dataset.preset), l = copy(p.layout); l.accent = co.layout.accent; l.font = co.layout.font; l.blocks.extra.on = !!co.extra.trim() && co.layout.blocks.extra.on; setLayout(l); }); };
  const presetsSoon = debounce(presets, 400);
  const NAMES = {...PARTS, line: 'Line', band: 'Colour strip'}, partOf = k => co.layout.blocks[k] || co.layout[k];
  const chips = () => { $('#chips').innerHTML = Object.entries(NAMES).map(([k, n]) => `<button data-chip="${k}" aria-pressed="${k === sel}" class="${partOf(k).on ? '' : 'off'}">${n}</button>`).join(''); $$('[data-chip]', v).forEach(b => b.onclick = () => { sel = b.dataset.chip; panel(); draw(); }); };
  function panel() {
    chips(); const b = partOf(sel), sl = (k, label, lo, hi, st) => `<label class="slide"><span>${label}</span><output>${+(+b[k]).toFixed(1)}</output><input type="range" id="p-${k}" data-k="${k}" min="${lo}" max="${hi}" step="${st}" value="${b[k]}"></label>`, seg = (k, opts) => `<div class="seg" role="group">${opts.map(([val, n]) => `<button data-set="${k}" data-val="${val}" aria-pressed="${b[k] === val}">${n}</button>`).join('')}</div>`;
    const color = `<label class="tick"><input type="color" id="p-color" value="${b.color || '#222222'}">Colour</label>`;
    let s = `<label class="tick"><input type="checkbox" id="p-on" ${b.on ? 'checked' : ''}>Show ${NAMES[sel].toLowerCase()}</label>`;
    if (sel === 'logo') s += sl('h', 'Height', 12, 120, .5) + `<div class="row"><span>Line up by its</span>${seg('align', [['left', 'Left'], ['center', 'Middle'], ['right', 'Right']])}</div>`;
    else if (sel === 'line') s += sl('y', 'Distance from the top', 4, 240, 1) + sl('size', 'Thickness', .3, 8, .1) + `<div class="row">${color}<label class="tick"><input type="checkbox" id="p-wide" ${b.wide ? 'checked' : ''}>Edge to edge</label></div>`;
    else if (sel === 'band') s += sl('height', 'Height', 2, 160, 1) + `<div class="row">${color}</div><small>Many office printers leave a thin white edge around the page, so the strip may not reach the very edge of the paper.</small>`;
    else s += sl('size', 'Text size', 6, 32, .25) + (sel === 'name' ? '' : sl('gap', 'Space between lines', 7, 30, .25)) + `<div class="row">${color}<label class="tick"><input type="checkbox" id="p-bold" ${b.bold ? 'checked' : ''}>Bold</label></div><div class="row">${seg('align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']])}${sel === 'name' ? '' : seg('flow', [['stack', 'Under each other'], ['row', 'Side by side']])}</div><label class="field"><span>Font</span><select id="p-font"><option value="">Same as the rest (${esc(co.layout.font)})</option>${Object.keys(FONTS).map(f => `<option ${b.font === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label>`;
    s += `<label class="field"><span>Main font of this letterhead</span><select id="p-main">${Object.keys(FONTS).map(f => `<option ${co.layout.font === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label>`;
    const box = $('#part'); box.innerHTML = s;
    $$('[data-k]', box).forEach(i => { i.oninput = () => { b[i.dataset.k] = +i.value; if (i.dataset.k === 'size' && b.gap && !(sel === 'line')) { b.gap = Math.max(b.gap, Math.round(b.size * 1.2 * 4) / 4); } i.previousElementSibling.textContent = +(+i.value).toFixed(1); drawSoon(); }; i.onchange = () => { commit(); }; });
    $$('[data-set]', box).forEach(i => i.onclick = () => { if (i.dataset.set === 'align') { const m = measure(co, co.paper).boxes[sel], W = PAPER[co.paper].w - 2 * MARGIN; if (m) b.x = clamp((m.x - MARGIN + (i.dataset.val === 'right' ? m.w : i.dataset.val === 'center' ? m.w / 2 : 0)) / W, -.12, 1.12); } b[i.dataset.set] = i.dataset.val; commit(); panel(); });
    const on = (id, k, get) => { const el = $('#p-' + id, box); if (el) { el.oninput = () => { b[k] = get(el); drawSoon(); }; el.onchange = () => { b[k] = get(el); commit(); chips(); }; } };
    on('on', 'on', e => e.checked); on('color', 'color', e => e.value); on('bold', 'bold', e => e.checked); on('wide', 'wide', e => e.checked); on('font', 'font', e => e.value);
    $('#p-main').onchange = e => { co.layout.font = e.target.value; commit(); presets(); panel(); };
  }

  // Claude
  let pic = null;
  function ai(busy, err) {
    const box = $('#ai'), want = $('#ai-want')?.value || '';
    if (proposal) {
      box.innerHTML = `<p><strong>Claude’s version is ready.</strong> ${esc(proposal.note)}</p><div class="row"><div class="seg" role="group"><button data-look="old" aria-pressed="${look === 'old'}">Before</button><button data-look="new" aria-pressed="${look === 'new'}">After</button></div></div><div class="row"><button class="main" id="ai-keep">Keep it</button><button id="ai-drop">Go back to mine</button></div>`;
      $$('[data-look]', box).forEach(b => b.onclick = () => { look = b.dataset.look; draw(); ai(); });
      $('#ai-keep').onclick = () => { const l = proposal.layout; proposal = null; setLayout(l); ai(); toast('New layout saved.', 'Undo', () => step(past, next)); }; $('#ai-drop').onclick = () => { proposal = null; draw(); ai(); };
      return;
    }
    box.innerHTML = `<label class="field"><span>What should change?</span><textarea id="ai-want" rows="3" placeholder="Make the logo bigger and put the contact details in one line under it">${esc(want)}</textarea></label>
      <div class="row"><button class="main" id="ai-go" ${busy ? 'disabled' : ''}>${busy ? 'Working…' : 'Change the layout'}</button><button id="ai-tidy" ${busy ? 'disabled' : ''}>Just tidy it up</button>${busy ? '<button id="ai-stop">Stop</button>' : ''}</div>
      <div class="row"><button id="ai-pic" ${busy ? 'disabled' : ''}>Copy the layout from a picture</button>${pic ? `<small>${esc(pic.name)} added</small><button class="quiet" id="ai-nopic">Remove</button>` : ''}</div>
      ${err ? `<p class="warn">${esc(err)}</p>` : ''}<small>${AI.ready() ? 'Your company details and the layout are sent to Claude when you press a button. Claude moves and restyles the parts. It does not redraw your logo.' : esc(AI.why())}</small>`;
    $('#ai-go').onclick = () => { const w = $('#ai-want').value.trim(); if (!w && !pic) return $('#ai-want').focus(); run(w || 'Follow the layout in the picture.'); };
    $('#ai-tidy').onclick = () => run('Tidy this letterhead so it looks professional: fix overlaps, line parts up, even out the spacing and sizes. Keep the general arrangement.');
    $('#ai-stop')?.addEventListener('click', () => ctl?.abort());
    $('#ai-pic').onclick = async () => { if (!AI.ready()) return ai(false, AI.why()); if (!await AI.canSee()) return ai(false, 'Pictures cannot be sent to Claude in this view. Describe the layout in words instead.'); const f = await pickFile('image/*'); if (f) { try { pic = {name: f.name, blob: await Img.blob(await Img.open(f, 1400))}; ai(); } catch (e) { toast(e.message); } } };
    $('#ai-nopic')?.addEventListener('click', () => { pic = null; ai(); });
  }
  async function run(want) {
    if (!AI.ready()) return ai(false, AI.why());
    ai(true); ctl = new AbortController(); const mine = ctl;
    try {
      const {text} = await AI.ask(AI.layoutPrompt({want, co, paper: co.paper, picture: !!pic}), {images: pic ? [pic.blob] : [], signal: mine.signal}), j = AI.json(text), l = cleanLayout(j.layout || j, co.layout);
      if (!document.contains(stage)) return;
      const m = measure({...co, layout: l}, co.paper), low = Math.max(0, ...Object.values(m.boxes).map(b => b.y + b.h), l.line.on ? l.line.y + l.line.size : 0, l.band.on ? l.band.height : 0); l.height = clamp(Math.max(l.height, Math.ceil(low + 10)), 40, 260);
      proposal = {layout: l, note: typeof j.note === 'string' ? j.note.slice(0, 200) : ''}; look = 'new'; draw(); ai(); stage.scrollIntoView({block: 'center', behavior: 'smooth'});
    } catch (e) { if (document.contains(stage)) ai(false, e.stopped ? '' : e.message); }
  }
  const all = () => { papers(); panel(); draw(); $('#f-accent').value = co.layout.accent; };
  const woke = () => { if (!proposal && !$('#ai-stop')) ai(); }; document.addEventListener('claude-ready', woke); leaving(() => document.removeEventListener('claude-ready', woke));
  logoBox(); pics(); presets(); all(); ai();
}
function dropZone(el, fn) {
  el.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); el.classList.add('over'); } });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', e => { el.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); e.stopPropagation(); fn(f); } });
}

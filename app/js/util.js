// Small helpers used everywhere.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const copy = o => typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o));
const debounce = (fn, ms) => { let t; const f = (...a) => { clearTimeout(t); t = setTimeout(() => { t = 0; fn(...a); }, ms); }; f.now = (...a) => { clearTimeout(t); t = 0; return fn(...a); }; f.pending = () => !!t; return f; };
const longDate = (d = new Date()) => d.toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'});
const when = t => { if (!t) return 'sample'; const d = new Date(t), n = new Date(), same = d.toDateString() === n.toDateString(); return same ? 'Today, ' + d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}) : d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}); };
const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fileName = s => (String(s || '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Document');
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

function toast(msg, action, fn) {
  const t = $('#toast'); t.textContent = ''; clearTimeout(toast.t);
  const s = document.createElement('span'); s.textContent = msg; t.append(s);
  if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { t.textContent = ''; fn(); }; t.append(b); }
  toast.t = setTimeout(() => { t.textContent = ''; }, action ? 9000 : 4500);
}
// One dialog for questions. Resolves with the field values, or null when cancelled.
function ask({title, text = '', fields = [], ok = 'OK', cancel = 'Cancel', danger = false}) {
  return new Promise(done => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}${fields.map(f => `<label class="field"><span>${esc(f.label)}</span><input name="${esc(f.name)}" id="ask-${esc(f.name)}" value="${esc(f.value || '')}" placeholder="${esc(f.hint || '')}" autocomplete="off"></label>`).join('')}<div class="acts">${cancel ? `<button type="button" data-x>${esc(cancel)}</button>` : ''}<button class="main${danger ? ' danger' : ''}" value="ok">${esc(ok)}</button></div></form>`;
    document.body.append(d);
    $('form', d).addEventListener('submit', e => { e.preventDefault(); const out = {}; fields.forEach(f => { out[f.name] = $(`[name="${f.name}"]`, d).value.trim(); }); end(out); });
    const end = v => { d.close(); d.remove(); done(v); };
    if (cancel) $('[data-x]', d).onclick = () => end(null);
    d.addEventListener('cancel', e => { e.preventDefault(); end(null); });
    d.showModal();
    ($('input', d) || $('.main', d)).focus(); $('input', d)?.select();
  });
}
function pickFile(accept) {
  return new Promise(done => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.style.display = 'none'; document.body.append(i); i.onchange = () => { done(i.files[0] || null); i.remove(); }; i.oncancel = () => { done(null); i.remove(); }; i.click(); });
}

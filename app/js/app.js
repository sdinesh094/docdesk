// Start-up, moving between screens, saving files, settings and backups.
const VERSION = '1.1', App = {lastCo: '', gone: [], first: [], job: null};
const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
const leaving = fn => App.gone.push(fn); leaving.first = fn => App.first.push(fn);
let savingN = 0;
async function saving(p) { savingN++; const s = $('#saved'); s.textContent = 'Saving…'; try { await p; if (!--savingN) s.textContent = Store.lasting ? 'Saved' : 'Not kept after you close this page'; } catch (e) { savingN--; console.error(e); s.textContent = ''; toast('This could not be saved. Your disk may be full. Make a backup now.'); } }
const leave = () => { for (const f of [...App.first, ...App.gone]) try { f(); } catch (e) { console.error(e); } App.gone = []; App.first = []; };
function route() {
  leave(); if ($('#toast button')) $('#toast').textContent = '';
  const h = location.hash.slice(1), nav = /^letterhead/.test(h) ? 'letterheads' : 'documents';
  $$('[data-nav]').forEach(a => a.dataset.nav === nav ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#saved').textContent = Store.lasting ? '' : 'Not kept after you close this page'; const v = $('#view'); v.onclick = null; v.scrollTop = 0; delete v.dataset.ready;
  if (h.startsWith('doc-')) viewDocument(h.slice(4)); else if (h.startsWith('letterhead-')) viewLetterhead(h.slice(11)); else if (h === 'letterheads') viewLetterheads(); else viewDocuments();
}
async function saveFile(name, blob) {
  if (AI.hosted()) {
    const d = await window.claude.use('downloads').catch(() => null); if (!d) return toast('Downloads are not available in this view. Open DocDesk in the Claude app.');
    try { await d.save({filename: name, data: blob}); toast(`${name} saved.`); return true; } catch (e) { toast(e.code === 'declined' ? 'Not downloaded.' : e.code === 'rate_limited' ? 'A download is already waiting for your answer.' : 'This view cannot save files. Open DocDesk in a browser on your computer.'); return false; }
  }
  const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast(`${name} is in your Downloads folder.`); return true;
}
const backupName = () => `DocDesk backup ${isoDay()}.json`;
async function backupTo(dir) { const f = await dir.getFileHandle(backupName(), {create: true}), w = await f.createWritable(); await w.write(Store.backup()); await w.close(); await Store.kv('last-backup', Date.now()); }
async function openSettings() {
  for (const f of App.first) f(); // include what was typed a moment ago
  const d = document.createElement('dialog'), dir = await Store.kv('backup-folder').catch(() => null), last = await Store.kv('last-backup'), folders = !AI.hosted() && 'showDirectoryPicker' in window;
  d.innerHTML = `<h2>Backup and settings</h2>
    <section><h3>Backup</h3><p>${Store.lasting ? 'Your letterheads, documents and templates are saved on this computer only. A backup is one file that holds all of them.' : 'This view cannot keep your work after you close it. Save a backup file before you leave.'}${last ? ` Last backup: ${esc(when(last))}.` : ''}</p>
      <div class="row">${folders ? `<button class="main" id="s-now">${dir ? `Back up to “${esc(dir.name)}”` : 'Pick a folder and back up'}</button>${dir ? '<button id="s-folder">Change folder</button>' : ''}` : ''}<button id="s-file" ${folders ? '' : 'class="main"'}>Save a backup file</button><button id="s-restore">Restore a backup</button></div></section>
    <section><h3>Claude</h3>${AI.hosted() ? `<p>${AI.view ? 'Here, Claude runs on your own Claude account, so no key is needed. It counts towards your Claude usage.' : 'Claude is not available in this view.'}</p>` : `<p>Only needed if you want Claude to write text or fix layouts. Get a key at <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">platform.claude.com</a>. It is charged separately from a Claude subscription.</p>
      <label class="field"><span>API key</span><input type="password" id="s-key" autocomplete="off" placeholder="${AI.key ? 'A key is saved. Paste a new one to replace it' : 'sk-ant-…'}"></label><label class="field"><span>Model</span><select id="s-model">${[...new Set([AI.model, ...AI.models])].map(m => `<option ${m === AI.model ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
      <div class="row"><button id="s-check">Check and save key</button>${AI.key ? '<button id="s-forget">Remove key</button>' : ''}</div><p id="s-msg" role="status"></p><small>The key is kept on this computer. It is never put in a backup.</small>`}</section>
    <div class="acts"><small style="margin-right:auto;align-self:center">DocDesk version ${VERSION}</small><button id="s-close">Close</button></div>`;
  document.body.append(d); d.showModal(); const end = () => { d.close(); d.remove(); }; $('#s-close', d).onclick = end; d.addEventListener('cancel', e => { e.preventDefault(); end(); });
  const toFolder = async h => { try { if (!h) { h = await window.showDirectoryPicker({mode: 'readwrite', id: 'docdesk'}); await Store.kv('backup-folder', h); } else if (await h.queryPermission({mode: 'readwrite'}) !== 'granted' && await h.requestPermission({mode: 'readwrite'}) !== 'granted') return toast('DocDesk was not allowed to use that folder.'); await backupTo(h); end(); toast(`Backed up to “${h.name}”.`); } catch (e) { if (e.name !== 'AbortError') { console.error(e); toast('The backup could not be written there. Pick another folder.'); } } };
  if ($('#s-now', d)) $('#s-now', d).onclick = () => toFolder(dir); if ($('#s-folder', d)) $('#s-folder', d).onclick = () => toFolder(null);
  $('#s-file', d).onclick = async () => { if (await saveFile(backupName(), new Blob([Store.backup()], {type: 'application/json'}))) await Store.kv('last-backup', Date.now()); };
  $('#s-restore', d).onclick = async () => { const f = await pickFile('.json,application/json'); if (!f) return; leave(); try { const r = await Store.restore(await f.text()); end(); history.replaceState(null, '', '#documents'); route(); toast(`${r.n} item${r.n === 1 ? '' : 's'} restored.${r.kept ? ` ${r.kept} newer one${r.kept === 1 ? '' : 's'} on this computer kept.` : ''}`); } catch (e) { end(); route(); toast(e.message); } };
  if ($('#s-check', d)) {
    const msg = (t, bad) => { $('#s-msg', d).textContent = t; $('#s-msg', d).className = bad ? 'warn' : ''; };
    $('#s-check', d).onclick = async () => { const k = $('#s-key', d).value.trim() || AI.key; if (!k) return $('#s-key', d).focus(); msg('Checking…'); try { const ms = await AI.check(k); AI.key = k; AI.models = ms.length ? ms : AI.models; await Store.kv('claude-key', k); $('#s-key', d).value = ''; const s = $('#s-model', d), cur = s.value; s.innerHTML = AI.models.map(m => `<option>${esc(m)}</option>`).join(''); s.value = AI.models.includes(cur) ? cur : AI.models[0]; AI.model = s.value; await Store.kv('claude-model', AI.model); msg('The key works and is saved.'); document.dispatchEvent(new Event('claude-ready')); } catch (e) { msg(e.message, true); } };
    $('#s-model', d).onchange = e => { AI.model = e.target.value; Store.kv('claude-model', AI.model); }; if ($('#s-forget', d)) $('#s-forget', d).onclick = async () => { AI.key = ''; await Store.kv('claude-key', null); end(); document.dispatchEvent(new Event('claude-ready')); toast('Key removed.'); };
  }
}
async function firstRun() {
  if (Store.all('companies').length || await Store.kv('seeded')) return;
  const s = SEED.company, src = s.logo || await Img.open(new File([s.logoSvg], 'logo.svg', {type: 'image/svg+xml'})), r = await Img.tidy(src, {trim: true}), {logoSvg, logo, ...rest} = s;
  const co = newCompany({...rest, updated: 0, logo: {src, trim: true, clear: false, img: r.img, w: r.w, h: r.h}}); await Store.put('companies', co);
  const {template, ...d} = SEED.doc; await Store.put('docs', newDoc(co, {html: TEMPLATES.find(t => t.id === template).html, footer: true, updated: 0, ...d})); await Store.kv('seeded', true);
}
(async () => {
  try {
    await loadFonts(); await Store.open(); App.lastCo = (await Store.kv('last-company')) || ''; await firstRun(); if (!Store.all('companies').length) await Store.put('companies', newCompany({name: 'My company'}));
    addEventListener('hashchange', route); $('#b-settings').onclick = openSettings; addEventListener('pagehide', () => { for (const f of App.first) f(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) for (const f of App.first) f(); });
    route(); await AI.start(); document.dispatchEvent(new Event('claude-ready'));
  } catch (e) { console.error(e); $('#view').innerHTML = `<p class="wait">DocDesk could not start. ${esc(e.message || '')}</p>`; }
})();

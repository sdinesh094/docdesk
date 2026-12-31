// Everything is saved in this browser profile, on this machine (IndexedDB).
const Store = {
  db: null, mem: {companies: new Map(), docs: new Map(), kv: new Map()}, lasting: false,
  async open() {
    try {
      this.db = await new Promise((ok, no) => {
        const r = indexedDB.open('docdesk', 1); const t = setTimeout(() => no(new Error('timeout')), 4000);
        r.onupgradeneeded = () => { for (const s of ['companies', 'docs']) r.result.createObjectStore(s, {keyPath: 'id'}); r.result.createObjectStore('kv'); };
        r.onsuccess = () => { clearTimeout(t); ok(r.result); }; r.onerror = () => { clearTimeout(t); no(r.error); };
      });
      this.lasting = true;
      for (const s of ['companies', 'docs']) for (const v of await this.tx(s, 'readonly', o => o.getAll())) this.mem[s].set(v.id, v);
      navigator.storage?.persist?.().catch(() => {});
    } catch { this.db = null; this.lasting = false; }
  },
  tx(store, mode, fn) { return new Promise((ok, no) => { const t = this.db.transaction(store, mode), r = fn(t.objectStore(store)); if (mode === 'readonly') r.onsuccess = () => ok(r.result); else t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || r?.error); }); },
  all(s) { return [...this.mem[s].values()]; },
  get(s, id) { return this.mem[s].get(id); },
  async put(s, v) { this.mem[s].set(v.id, v); if (this.db) await this.tx(s, 'readwrite', o => o.put(v)); },
  async del(s, id) { this.mem[s].delete(id); if (this.db) await this.tx(s, 'readwrite', o => o.delete(id)); },
  async kv(k, v) {
    if (v === undefined) return this.db ? this.tx('kv', 'readonly', o => o.get(k)).catch(() => undefined) : this.mem.kv.get(k);
    this.mem.kv.set(k, v); if (this.db) await this.tx('kv', 'readwrite', o => v === null ? o.delete(k) : o.put(v, k));
  },
  // A backup is one file with every letterhead, document and template. The Claude key is never in it.
  backup() {
    const pack = (k, v) => v instanceof Uint8Array ? {__bytes: b64(v)} : v;
    return JSON.stringify({app: 'docdesk', version: 1, made: new Date().toISOString(), companies: this.all('companies'), docs: this.all('docs')}, pack);
  },
  async restore(text) {
    let d; try { d = JSON.parse(text, (k, v) => v && typeof v === 'object' && typeof v.__bytes === 'string' ? unb64(v.__bytes) : v); } catch { throw new Error('This file could not be read. Choose a DocDesk backup file.'); }
    if (d?.app !== 'docdesk' || !Array.isArray(d.companies) || !Array.isArray(d.docs)) throw new Error('This is not a DocDesk backup file.');
    let n = 0, kept = 0;
    for (const s of ['companies', 'docs']) for (const v of d[s]) {
      if (!v || typeof v.id !== 'string') continue;
      const mine = this.get(s, v.id);
      if (mine && (mine.updated || 0) > (v.updated || 0)) { kept++; continue; }
      if (s === 'companies') v.layout = cleanLayout(v.layout, PRESETS[0].layout); else if (v.html) v.html = cleanHtml(v.html);
      await this.put(s, v); n++;
    }
    return {n, kept};
  }
};

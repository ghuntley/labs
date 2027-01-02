// Caches that outlive a set but not the session. Each entry remembers the last chapter that used it;
// `trim()` runs between chapters and lets go of whatever has gone unused for longer than `keep`.
// Pure bookkeeping, so it can be tested without a browser.

export class Residency {
  constructor() { this.epoch = 0; this.entries = new Map(); }

  // e: { key, value, used, busy, deps: Set<key>, free(value), order }
  entry(key, make) {
    let e = this.entries.get(key);
    if (!e) { e = { key, value: undefined, used: this.epoch, busy: 0, deps: new Set(), free: null, order: 0, ...make() }; this.entries.set(key, e); }
    this.touch(e);
    return e;
  }
  touch(e) {
    e.used = this.epoch;
    for (const d of e.deps) { const c = this.entries.get(d); if (c) this.touch(c); }
    return e;
  }
  // Synchronous value built on first use.
  get(key, make, free, order = 0) { return this.entry(key, () => ({ value: make(), free, order })).value; }
  peek(key) { const e = this.entries.get(key); return e && !e.busy ? e.value : undefined; }

  // Asynchronous value. `make(e)` may record dependencies in e.deps. Failures are not cached.
  load(key, make, free, order = 0) {
    const e = this.entry(key, () => ({ free, order }));
    if (!e.promise) {
      e.busy = 1;
      e.promise = (async () => make(e))().then(v => { e.value = v; e.busy = 0; this.touch(e); return v; }, err => { e.busy = 0; if (this.entries.get(key) === e) this.entries.delete(key); throw err; });
    }
    return e.promise;
  }

  // Start a new chapter and drop what the last `keep` chapters did not use. `keep = 0` drops everything idle.
  trim(keep = 1) {
    this.epoch++;
    for (const e of this.entries.values()) if (e.busy) this.touch(e);
    // Anything a surviving entry depends on survives with it.
    const held = new Set();
    const hold = e => { for (const d of e.deps) if (!held.has(d)) { held.add(d); const c = this.entries.get(d); if (c) hold(c); } };
    for (const e of this.entries.values()) if (this.epoch - e.used <= keep) hold(e);
    const gone = [...this.entries.values()].filter(e => this.epoch - e.used > keep && !held.has(e.key)).sort((a, b) => b.order - a.order);
    for (const e of gone) {
      this.entries.delete(e.key);
      try { e.free?.(e.value); } catch (err) { console.warn('rescue: release failed', e.key, err); }
    }
    return gone.map(e => e.key);
  }
  drop(key) { const e = this.entries.get(key); if (!e || e.busy) return; this.entries.delete(key); e.free?.(e.value); }
  count(prefix = '') { let n = 0; for (const k of this.entries.keys()) if (k.startsWith(prefix)) n++; return n; }
}

// Hear about every chapter change, including those after this act has finished. The shell trims the
// shared asset cache between chapters, directly or through the renderer. Older shells without the
// `onTrim` hook get their `trim` wrapped. Returns false when there is nothing to listen to.
export function followTrim(assets, fn) {
  if (typeof assets?.onTrim === 'function') { assets.onTrim(keep => fn(keep)); return true; }
  if (!assets || typeof assets.trim !== 'function') return false;
  const tag = Symbol.for('mx.rescue.trim');
  try {
    let list = assets[tag];
    if (!list) {
      const inner = assets.trim; list = new Set();
      const outer = function (keep, ...rest) {
        for (const f of list) { try { f(keep); } catch (err) { console.warn('rescue: trim failed', err); } }
        return inner.call(this, keep, ...rest);
      };
      assets.trim = outer;
      if (assets.trim !== outer) return false;
      Object.defineProperty(assets, tag, { value: list });
    }
    list.add(fn);
    return true;
  } catch { return false; }
}

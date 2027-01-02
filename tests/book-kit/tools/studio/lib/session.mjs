// One browser page running a game under the studio runtime.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { HOME, withTimeout, packFns, log, sleep } from './util.mjs';
import { serve } from './server.mjs';
import { launch, launchCached, adoptGpuFlags } from './browser.mjs';

const BOOT = fs.readFileSync(path.join(HOME, 'page/boot.js'), 'utf8');
const NOISE = /Failed to load resource|net::ERR_|WebSocket|\/realtime\/|\/sdk\/labs|favicon|AudioContext was not allowed|GPU stall due to ReadPixels|Automatic fallback to software WebGL/i;

export const dataBuf = d => Buffer.from(d.slice(d.indexOf(',') + 1), 'base64');

// Shared server and browser for a batch of sessions.
export async function openStage({ root, slug, adapter, meta = {}, gfx = 'webgl', gl, baseline, commit, timeout = 600, verbose, query, mounts = {}, env, args, url }) {
  const m = { ...mounts };
  if (adapter) m['/__studio/game/'] = path.dirname(adapter);
  const server = await serve({ root, mounts: m });
  if (gfx === 'webgpu') await adoptGpuFlags(root);
  let browser = null, dyn = null;
  if (meta.dynQuery) dyn = (await import(pathToFileURL(adapter).href)).query;
  const stage = {
    root, slug, adapter, meta, gfx, baseline, commit, server, timeout: timeout * 1000, verbose, extra: query, url,
    async browser() {
      if (browser) { const b = await browser.catch(() => null); if (b?.isConnected()) return b; }
      if (!browser || browser.done) { const o = { gfx, gl, env, args }; const p = (browser = (async () => (!url && (await launchCached(o))) || launch(o))()); p.then(() => (p.done = true), () => (p.done = true)); }
      return browser;
    },
    async reset() { const b = browser; browser = null; await (await b?.catch(() => null))?.close().catch(() => {}); },
    query(tier, shot) {
      const p = new URLSearchParams(dyn ? dyn({ tier, gfx, shot, baseline }) : meta.query ?? 'trailer=1');
      if (tier && meta.tierParam !== '') for (const k of (meta.tierParam || 'q').split(',')) p.set(k, meta.tiers?.[tier] || tier);
      if (gfx && gfx !== 'auto' && !p.has('gfx')) p.set('gfx', gfx);
      // A game's own backend switch, separate from the kit's ?gfx.
      if (meta.gfxParam && gfx) { const v = meta.gfxValues ? meta.gfxValues[gfx] : gfx; if (v) p.set(meta.gfxParam, v); }
      for (const q of [query, shot?.query]) if (q) for (const [k, v] of new URLSearchParams(typeof q === 'string' ? q.replace(/^[?&]/, '') : q)) p.set(k, v);
      return p.toString();
    },
    async close() { await stage.reset(); await server.close(); },
  };
  return stage;
}

export class Session {
  constructor(stage, { tier = 'high', w = 1280, h = 720, dpr = 1, touch = false, query, mode = 'still', own } = {}) {
    Object.assign(this, { stage, tier, w, h, dpr, touch, query: query ?? stage.query(tier), mode, own, used: 0, errors: [], warnings: [], missing: [], bytes: 0, files: new Map() });
  }
  get key() { return Session.key(this); }
  static key(o) { return [o.tier, o.w, o.h, o.dpr, o.touch, o.query].join('|'); }

  async open() {
    const st = this.stage;
    this.browser = this.own ? (await launchCached(this.own)) || (await launch(this.own)) : await st.browser();
    const cfg = { seed: 7, clock: !!st.meta.clock }, init = `window.__studioCfg=${JSON.stringify(cfg)};\n${BOOT}`;
    if (this.browser.cached) { this.context = await this.browser.open({ origin: st.server.origin, w: this.w, h: this.h, dpr: this.dpr, touch: this.touch, init }); this.page = this.context.page; }
    else {
      this.context = await this.browser.newContext({ viewport: { width: this.w, height: this.h }, deviceScaleFactor: this.dpr, ...(this.touch ? { hasTouch: true, isMobile: true } : {}) });
      await this.context.addInitScript(init);
      this.page = await this.context.newPage();
    }
    const p = this.page;
    p.setDefaultTimeout(st.timeout);
    this.dead = null;
    this.crash = new Promise((_, rej) => { this._die = e => { this.dead = e; rej(e); }; }); this.crash.catch(() => {});
    p.on('crash', () => this._die(Object.assign(new Error('browser page crashed (out of memory?)'), { crash: true })));
    p.on('pageerror', e => { this.errors.push(String(e.message || e).slice(0, 500)); if (st.verbose) log('  pageerror', e.stack || e); });
    p.on('console', m => {
      const t = m.type(), x = m.text();
      if (st.verbose) log(`  [${t}]`, x.slice(0, 1000));
      if (NOISE.test(x)) return;
      if (t === 'error') this.errors.push(x.slice(0, 500)); else if (t === 'warning' && this.warnings.length < 50) this.warnings.push(x.slice(0, 300));
    });
    p.on('response', r => {
      const u = new URL(r.url()); if (u.pathname.startsWith('/__studio/')) return;
      if (r.status() >= 400) { if (!NOISE.test(u.pathname) && !u.pathname.startsWith('/realtime')) this.missing.push(`${r.status()} ${u.pathname}`); return; }
      const n = +(r.headers()['content-length'] || 0); this.bytes += n; this.files.set(u.pathname, n);
    });
    const base = st.meta.path || `/games/${st.slug}/`;
    const url = (st.url || (this.context.origin || st.server.origin) + base) + '?' + this.query;
    this.url = url;
    const t0 = Date.now();
    await this.guard(p.goto(url, { waitUntil: 'load', timeout: st.timeout }), 'page load');
    const rc = { slug: st.slug, tier: this.tier, gfx: st.gfx, baseline: st.baseline, commit: st.commit, mode: this.mode, base, hook: st.meta.hook, bootMs: Math.min(st.timeout, 300000) - 5000, adapter: st.adapter ? `/__studio/game/${path.basename(st.adapter)}` : null };
    this.info = await this.guard(p.evaluate(async rc => (await import('/__studio/page/runtime.mjs')).start(rc), rc), 'game start', Math.min(st.timeout, 300000));
    this.bootMs = Date.now() - t0; this.bootBytes = this.bytes;
    if (st.gfx === 'webgpu' && this.info.backend !== 'gpu') this.fellBack = true;
    return this;
  }
  guard(p, what, ms = this.stage.timeout) {
    if (this.dead) return Promise.reject(this.dead);
    return withTimeout(Promise.race([p, this.crash]), ms, what).catch(e => {
      const msg = String(e.message || e).replace(/^page\.evaluate: /, '').replace(/\n\s+at [\s\S]*$/, '');
      const err = new Error(msg); err.timeout = e.timeout; err.crash = e.crash || /crash|Target .*closed|has been closed/i.test(msg);
      err.fatal = /until condition not met|no actor|unknown action|unrecognised description|camera needs/.test(msg);
      throw err;
    });
  }
  call(name, ...args) { return this.callT(this.stage.timeout, name, ...args); }
  callT(ms, name, ...args) { return this.guard(this.page.evaluate(([n, a]) => window.studio.api[n](...a), [name, args]), name, ms); }
  run(fn, arg) { return this.call('run', fn.toString(), arg); }
  take() { const r = { errors: [...new Set(this.errors)], warnings: [...new Set(this.warnings)], missing: [...new Set(this.missing)] }; this.errors = []; this.warnings = []; this.missing = []; return r; }

  async load(shot, o) { this.used++; this.mark = this.bytes; return this.call('open', packFns(shot), { attempt: this.attempt || 0, ...o }); }
  async screenshot({ type = 'image/jpeg', quality = 0.92 } = {}) {
    const png = type === 'image/png';
    if (this.context.screenshot) return this.guard(this.context.screenshot({ type, quality }), 'screenshot');
    return this.guard(this.page.screenshot({ type: png ? 'png' : 'jpeg', ...(png ? {} : { quality: Math.round(quality * 100) }), timeout: this.stage.timeout, animations: 'allow', caret: 'hide' }), 'screenshot');
  }
  async still(o = {}) {
    const r = await this.call('still', o);
    r.image = r.data ? dataBuf(r.data) : await this.screenshot(o); delete r.data;
    return r;
  }
  async frame(i, o = {}) { const r = await this.call('clipStill', i, o); return r.data ? dataBuf(r.data) : this.screenshot(o); }
  async close() {
    await withTimeout(this.context?.close() || Promise.resolve(), 15000, 'close').catch(() => {});
    if (this.own) await withTimeout(this.browser?.close() || Promise.resolve(), 15000, 'close').catch(() => {});
  }
}

// Runs jobs over a pool of sessions with retries. job: { id, view: {tier,w,h,dpr,touch,query} }.
export async function pool(stage, jobs, work, { parallel = 2, retries = 2, reuse, onFail, ownBrowser, mode, memLimit } = {}) {
  const queue = jobs.map(j => ({ job: j, tries: 0 }));
  const results = new Map();
  let active = 0;
  const worker = async wi => {
    let s = null;
    const drop = async () => { const x = s; s = null; await x?.close(); };
    if (wi) await sleep(wi * 1500);
    while (queue.length) {
      if (wi > 0 && memLimit && active > 0 && memLimit()) { await drop(); if (active > 0) { await sleep(3000); if (memLimit()) break; } continue; }
      // Prefer a job that fits the open page.
      let k = s ? queue.findIndex(q => Session.key(q.job.view) === s.key) : 0; if (k < 0) k = 0;
      const q = queue.splice(k, 1)[0];
      active++;
      try {
        const limit = reuse ?? s?.info?.reuse ?? 10;
        if (s && (s.key !== Session.key(q.job.view) || s.used >= limit || s.dead)) await drop();
        if (!s) { s = new Session(stage, { ...q.job.view, mode, own: ownBrowser }); await s.open(); }
        s.attempt = q.tries;
        results.set(q.job.id, await work(s, q.job, q.tries));
      } catch (e) {
        const logs = s?.take();
        await drop();
        q.tries++;
        if (!e.fatal && q.tries <= retries) { log(`  retry ${q.job.id} (${q.tries}/${retries}): ${e.message.split('\n')[0].slice(0, 200)}`); queue.push(q); await sleep(1000 * q.tries); }
        else { const r = { id: q.job.id, failed: e.message, ...(logs || {}) }; results.set(q.job.id, r); onFail?.(q.job, e, r); }
      } finally { active--; }
    }
    await drop();
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(parallel, jobs.length)) }, (_, i) => worker(i)));
  return results;
}

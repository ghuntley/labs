// Shared runtime behind beasts/index.js and people/index.js.
import { CAST } from '../../core/vocab.js';
import '../../core/known.js';
import { Figure } from './figure.js';
import { prepare, release, lodJob } from './mesh.js';
import { detailTexture } from './detail.js';
import { buildModel, variantsOf } from '../build/index.js';
import { meta } from './clips.js';
import { createCrowd } from './crowd.js';
import { prepareFur } from './fur.js';
import { createHeroes } from '../hero/index.js';

const systems = new WeakMap();
const FAMILY = new Set(['pig', 'dronkey']);

export function getSystem(R) {
  let s = systems.get(R); if (s) return s;
  const cache = new Map(), jobs = []; let epoch = 0, lastWork = 0;
  const det = R?.q?.detail ?? 3;
  detailTexture(det >= 2 ? 256 : 128);
  // Baked hero models need an asset loader; without one (tests, tools) everyone comes from the generator.
  const heroes = R?.assets?.buffer && R.assets.texture && !R.noHeroes && !globalThis.S3_NO_HEROES ? createHeroes(R) : null;
  s = {
    R, cache, furOn: new Set(), heroes,
    // A hero model that fails to load is replaced by the generated one.
    fallback(fig) { if (fig.disposed) return; const e = this.get(fig.id, fig.costume, fig.seed); e.refs++; fig.entry = e; fig.mount(e.model); },
    key(id, costume, seed) { const n = variantsOf(id, costume); return n > 1 ? `${id}:${costume}:${((seed || 1) - 1 + n * 1000) % n}` : `${id}:${costume}`; },
    detailFor(id) { const q = R?.q?.detail ?? 3; return q <= 0 ? 0.45 : q === 1 ? 0.65 : q === 2 ? 0.85 : 1; },
    get(id, costume, seed) {
      const key = this.key(id, costume, seed); let e = cache.get(key);
      if (!e) { const v = +(key.split(':')[2] || 0); e = { model: prepare(buildModel(id, costume, { detail: this.detailFor(id), variant: v })), refs: 0, used: epoch, key }; cache.set(key, e); }
      e.used = epoch; return e;
    },
    crowd: (n, o) => createCrowd(R, n, o),
    // LODs are built a slice at a time so a crowd of new figures never stalls a frame.
    queueLod(m) { if (!m.lods && !m.lodJob) { m.lodJob = lodJob(m); jobs.push(m); } },
    work() {
      if (!jobs.length) return; const t0 = performance.now(); if (t0 - lastWork < 8) return;
      while (jobs.length && performance.now() - t0 < 1.5) { const m = jobs[0]; if (!m.lodJob || m.lodJob.next().done) { m.lodJob = null; jobs.shift(); } }
      lastWork = performance.now();
    },
    async load(id, costume, seed = 1) {
      if (heroes?.has(id, costume)) { try { await heroes.load(id, costume); return; } catch { /* fall through to the generator */ } }
      prepareFur(R, this.get(id, costume, seed).model); },
    release(fig) { if (fig.entry) { fig.entry.refs--; fig.entry = null; } },
    trim() { heroes?.trim(); epoch++; for (const [k, e] of cache) if (e.refs <= 0 && epoch - e.used > 1) { release(e.model); cache.delete(k); } },
  };
  systems.set(R, s); return s;
}

export function parse(id) {
  const [base, co] = String(id).split(':'); const def = CAST[base] ? base : 'townsman'; const list = CAST[def][3];
  return [def, co && list.includes(co) ? co : list[0]];
}

export function createShared(R, owner) {
  const sys = getSystem(R);
  if (owner === 'people') sys.shared = true;
  return {
    sys,
    async preload(ids = []) {
      const load = async (b, c, seed) => { try { await sys.load(b, c, seed); } catch (e) { console.error('cast preload ' + b + ':' + c, e); } await new Promise(r => setTimeout(r, 0)); };
      const list = ids.map(parse);
      const baked = list.filter(([b, c]) => sys.heroes?.has(b, c)), fetched = Promise.all(baked.map(([b, c]) => load(b, c, 1)));
      for (const [b, c] of list) if (!sys.heroes?.has(b, c)) await load(b, c, 1);
      await fetched;
      // Extras usually come in groups and pigs and Dronkeys as families. Build a few more now, within a budget, to spare hitches later.
      if (R?.capture) return;
      const t0 = performance.now(), budget = (R?.q?.detail ?? 3) >= 2 ? 400 : 200;
      for (const [b] of list) if (FAMILY.has(b)) for (const c of CAST[b][3]) if (!sys.cache.has(sys.key(b, c, 1)) && performance.now() - t0 < budget) await load(b, c, 1);
      for (let v = 2; v <= 4; v++) for (const [b, c] of list) if (variantsOf(b, c) >= v && !sys.cache.has(sys.key(b, c, v)) && performance.now() - t0 < budget) await load(b, c, v);
    },
    create(id, o = {}) {
      const [b, c] = parse(id), fig = new Figure(sys, b, c, { ...o, height: CAST[b][1] });
      fig.nominal = CAST[b][1];
      if (!o.generated && sys.heroes?.has(b, c)) { fig.mount(sys.heroes.model(b, c)); return fig; }
      const e = sys.get(b, c, o.seed ?? o.actor?.seed ?? 1); e.refs++; fig.entry = e; fig.mount(e.model);
      return fig;
    },
    crowd: (n, o = {}) => sys.crowd(n, o),
    async ready() { await sys.heroes?.ready(); },
    trim() { if (owner === 'people' || !sys.shared) sys.trim(); },
    clipMeta: meta,
  };
}

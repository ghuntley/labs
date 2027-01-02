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

const systems = new WeakMap();

export function getSystem(R) {
  let s = systems.get(R); if (s) return s;
  const cache = new Map(), jobs = []; let epoch = 0, lastWork = 0;
  const det = R?.q?.detail ?? 3;
  detailTexture(det >= 2 ? 256 : 128);
  s = {
    R, cache,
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
    async load(id, costume) { prepareFur(R, this.get(id, costume, 1).model); },
    release(fig) { if (fig.entry) { fig.entry.refs--; fig.entry = null; } },
    trim() { epoch++; for (const [k, e] of cache) if (e.refs <= 0 && epoch - e.used > 1) { release(e.model); cache.delete(k); } },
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
    async preload(ids = []) { for (const id of ids) { const [b, c] = parse(id); try { await sys.load(b, c); } catch (e) { console.error('cast preload ' + id, e); } await new Promise(r => setTimeout(r, 0)); } },
    create(id, o = {}) {
      const [b, c] = parse(id), fig = new Figure(sys, b, c, { ...o, height: CAST[b][1] });
      fig.nominal = CAST[b][1];
      const e = sys.get(b, c, o.seed ?? o.actor?.seed ?? 1); e.refs++; fig.entry = e; fig.mount(e.model);
      return fig;
    },
    crowd: (n, o = {}) => sys.crowd(n, o),
    async ready() {},
    trim() { if (owner === 'people' || !sys.shared) sys.trim(); },
    clipMeta: meta,
  };
}

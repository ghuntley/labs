// Terrain worker: fetches source tiles and synthesises quadtree tiles.
import { buildTile, prepareWorld, tileFrame, PAD } from './field.js';
import { SourceStore, plan } from './sources.js';
import { PackStore, packLayers } from './packs.js';

let world, cfg;
const store = new SourceStore();
const packs = new PackStore(async (id) => {
  const r = await fetch(new URL(`../data/sites/${id}.bin`, import.meta.url));
  if (!r.ok) throw new Error(String(r.status));
  return r.arrayBuffer();
});
const cancelled = new Set(), live = new Set();
const ready = [];
let busy = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const demTexels = () => cfg.S * 1.5, imgTexels = () => cfg.C - 2 * PAD;

function schedule(job) {
  ready.push(job);
  if (!busy) { busy = true; setTimeout(drain, 0); }
}
function drain() {
  ready.sort((a, b) => a.prio - b.prio);
  const job = ready.shift();
  if (job) {
    live.delete(job.id);
    if (cancelled.delete(job.id)) postMessage({ type: 'cancelled', id: job.id });
    else {
      try { run(job); } catch (err) { postMessage({ type: 'error', id: job.id, message: String(err?.stack || err) }); }
    }
  }
  if (ready.length) setTimeout(drain, 0); else busy = false;
}

async function gather(job) {
  const fr = (job.fr = tileFrame(job.face, job.level, job.x, job.y));
  const ids = cfg.packs === false ? [] : packs.wanted(fr);
  const waits = [];
  if (job.stream && store.available) {
    job.pd = plan('dem', fr, demTexels());
    job.pi = plan('img', fr, imgTexels());
    const es = [...(job.pd ? store.entries(job.pd, job.prio) : []), ...(job.pi ? store.entries(job.pi, job.prio) : [])];
    job.entries = es;
    const pending = es.filter((e) => e.state === 'wait' || e.state === 'load');
    if (pending.length && job.wait > 0) waits.push(Promise.race([Promise.all(pending.map((e) => e.done)), sleep(job.wait)]));
  }
  if (waits.length) await Promise.all(waits);
  job.packs = [];
  if (ids.length && (!job.stream || !settledOk(job))) {
    const got = await Promise.all(ids.map((id) => packs.get(id).done));
    job.packs = got.filter(Boolean);
  }
  schedule(job);
}
const settledOk = (job) => store.available && (job.entries || []).every((e) => e.state === 'ok' || e.state === 'empty');

function run(job) {
  const layers = { dem: [], img: [] };
  let complete = true;
  const local = packLayers(job.packs, job.fr, cfg);
  if (job.stream) {
    for (const [kind, p] of [['dem', job.pd], ['img', job.pi]]) {
      if (!p) { if (!job.entries && plan(kind, job.fr, kind === 'dem' ? demTexels() : imgTexels())) complete = false; continue; }
      const q = store.cachedPlan(p);
      if (!q || q.z !== p.z) complete = false;
      const m = q && store.mosaic(q);
      if (m) {
        // A much blurrier stand-in lets synthesis fill in, as offline would.
        if (p.z - q.z > 2) m.floor = Math.max(m.floor, m.res / 4);
        layers[kind].push(m);
      }
    }
  }
  const streamed = !!layers.img[0];
  for (const kind of ['dem', 'img']) {
    const s = layers[kind][0];
    if (!s) layers[kind] = local[kind];
    else if (!complete) layers[kind] = [s, ...local[kind].filter((l) => l.res < s.res * 0.75)];
  }
  const t = buildTile(world, job, layers, job.parent, cfg);
  t.type = 'tile'; t.id = job.id; t.complete = complete; t.streamed = streamed;
  const xfer = [t.verts.buffer, t.heights.buffer, t.rel.buffer, t.ctex.buffer];
  if (t.settle) xfer.push(t.settle.buffer);
  if (t.trees) xfer.push(t.trees.buffer);
  postMessage(t, xfer);
  if (!complete && !job.final) {
    // Tell the main thread once the late data has landed.
    const tell = () => postMessage({ type: 'late', id: job.id });
    if (job.entries) Promise.all(job.entries.map((e) => e.done)).then((es) => { if (es.every((e) => e.state === 'ok' || e.state === 'empty')) tell(); else setTimeout(tell, 20000); });
    else setTimeout(tell, 20000);
  }
}

onmessage = ({ data: m }) => {
  if (m.type === 'init') {
    cfg = m.cfg;
    world = prepareWorld(m.world);
    store.limit = cfg.sourceCache || 48;
    postMessage({ type: 'ready' });
  } else if (m.type === 'build') { live.add(m.id); gather(m); }
  else if (m.type === 'cancel') { if (live.has(m.id)) cancelled.add(m.id); }
  else if (m.type === 'pack') packs.get(m.id);
  else if (m.type === 'prefetch') {
    if (!store.available) return;
    for (const t of m.tiles) {
      const fr = tileFrame(t.face, t.level, t.x, t.y);
      const pd = plan('dem', fr, demTexels()), pi = plan('img', fr, imgTexels());
      if (pd) store.entries(pd, 1e6 + t.level);
      if (pi) store.entries(pi, 1e6 + t.level);
    }
  }
};

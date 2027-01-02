// Analyses a set's geometry off the main thread.
import { makeSpace, occupyWith, runJob } from './study.js';

let space = null, batch = 0;
const queue = [];
let busy = false;

function pump() {
  busy = false;
  const m = queue.shift(); if (!m) return;
  if (m.batch === batch) {
    let r = null; const t = performance.now();
    try { r = runJob(m.job, space); } catch (e) { postMessage({ batch, id: m.id, error: String(e?.message || e) }); }
    if (r) {
      for (const k of ['src', 'A', 'B', 'S']) if (r[k]) r[k] = r[k].slice();
      const tr = ['src', 'index', 'A', 'B', 'S', 'K', 'K2'].filter(k => r[k]).map(k => r[k].buffer);
      postMessage({ batch, id: m.id, r, ms: performance.now() - t }, tr);
    } else postMessage({ batch, id: m.id, r: null, ms: performance.now() - t });
  }
  if (queue.length) { busy = true; setTimeout(pump, 0); } else space = null;
}

onmessage = ({ data: m }) => {
  if (m.cancel) { batch = m.batch; queue.length = 0; space = null; return; }
  batch = m.batch; queue.length = 0;
  const t = performance.now();
  space = makeSpace(m.box);
  m.solid.forEach((s, i) => { for (const M of s.M) occupyWith(space, s.P, s.I, M, i); });
  postMessage({ batch, filled: performance.now() - t });
  m.jobs.forEach((job, id) => queue.push({ batch, id, job }));
  if (!busy) { busy = true; setTimeout(pump, 0); }
};

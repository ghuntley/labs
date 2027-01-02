// Keeps a projection of the present and an optional what-if beside it.
import { T } from '../core/tuning.js';
import { projector } from '../core/project.js';
import { pack } from '../core/codec.js';
import { clone } from '../core/sim.js';

// Import maps do not reach workers. Fetch the worker's modules through the
// stamped URLs and link them as blobs, dependencies first.
const GRAPH = ['../core/tuning.js', '../core/galaxy.js', '../core/sim.js', '../core/codec.js', '../core/project.js', './oracle-worker.js'];
async function spawn() {
  const url = s => import.meta.resolve ? import.meta.resolve(s) : new URL(s, import.meta.url).href;
  const texts = await Promise.all(GRAPH.map(s => fetch(url(s)).then(r => { if (!r.ok) throw new Error(s); return r.text(); })));
  const blobs = {};
  GRAPH.forEach((s, i) => {
    const code = texts[i].replace(/from '[^']*\/([\w-]+\.js)'/g, (_, n) => `from '${blobs[n]}'`);
    blobs[s.split('/').pop()] = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  });
  return new Worker(blobs['oracle-worker.js'], { type: 'module' });
}

export class Oracle {
  constructor({ runs = T.projRuns, sync = false } = {}) {
    this.runs = runs; this.id = 0; this.jobs = {}; this.base = null; this.alt = null; this.rev = 0; this.from = null;
    if (!sync && typeof Worker !== 'undefined') {
      this.booting = true;
      const fall = () => { this.booting = false; this.w?.terminate(); this.w = null; for (const j of Object.values(this.jobs)) j.P = projector(j.s, j.o); };
      spawn().then(w => {
        this.booting = false; this.w = w;
        w.onmessage = ({ data }) => this.take(data.slot, data.id, data.P);
        w.onerror = e => { e.preventDefault?.(); fall(); };
        for (const [slot, j] of Object.entries(this.jobs)) w.postMessage({ slot, id: j.id, s: pack(j.s), o: j.o });
      }, fall);
    }
  }
  start(slot, s, o) {
    const id = ++this.id, j = this.jobs[slot] = { id, s, o };
    if (this.w) this.w.postMessage({ slot, id, s: pack(s), o });
    else if (!this.booting) j.P = projector(s, o);
  }
  stop(slot) { delete this.jobs[slot]; this.w?.postMessage({ slot }); }
  take(slot, id, P) {
    const j = this.jobs[slot]; if (!j || j.id !== id) return;
    P.key = id; P.final = P.done >= P.runs;
    // Keep a finished older projection on screen until the new one is usable.
    if (slot === 'base' && this.base?.final && this.base.key !== id && !P.final && P.done < Math.min(6, P.runs)) return;
    this[slot] = P; this.rev++;
    if (P.final) delete this.jobs[slot];
  }
  project(sim, seed = 1) {
    this.from = clone(sim); this.seed = seed; this.alt = null; this.whatIf = null; this.stop('alt');
    this.start('base', this.from, { runs: this.runs, seed });
  }
  compare(whatIf) {
    this.whatIf = whatIf; this.alt = null; this.rev++;
    if (!whatIf || !this.from) { this.stop('alt'); return; }
    this.start('alt', this.from, { runs: this.runs, seed: this.seed, whatIf });
  }
  clear() { this.stop('base'); this.stop('alt'); this.base = this.alt = this.from = this.whatIf = null; this.rev++; }
  get busy() { return !!this.jobs.base || !!this.jobs.alt; }
  stale(sim) { return !this.from || sim.year < this.from.year || sim.year - this.from.year >= T.projRefreshYears || sim.doctrine !== this.from.doctrine || sim.crisis !== this.from.crisis || sim.pending !== this.from.pending; }
  update(budget = T.projBudgetMs) {
    if (this.w || this.booting) return;
    const e = Object.entries(this.jobs).at(-1); if (!e) return;
    const [slot, j] = e, end = performance.now() + budget, before = j.P.done;
    while (performance.now() < end && !j.P.work(40));
    if (j.P.done > before) this.take(slot, j.id, j.P);
  }
  finish() { for (const [slot, j] of Object.entries(this.jobs)) { j.P.work(1e9); this.take(slot, j.id, j.P); } }
}

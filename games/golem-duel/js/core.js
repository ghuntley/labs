// Drives the compiled duel: loads it, steps it, and draws it with WebGPU where that exists.
import { Game, Instance, runJob } from '../engine/game.js';
import { T } from './tuning.js';

export const ACT = { left: 0, right: 1, ahead: 2, back: 3, roll: 4, strike: 5, restart: 6, begin: 7, lookLeft: 8, lookRight: 9, stick: 10 };
export const bit = (name) => 1 << ACT[name];

const base = new URL('../', import.meta.url);
export const assetUrl = (path) => new URL(path, base).href;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function unpack(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export async function fetchBytes(path, { tries = 3, signal } = {}) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(assetUrl(path), { signal });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return await unpack(new Uint8Array(await r.arrayBuffer()));
    } catch (e) {
      if (signal?.aborted || i + 1 >= tries) throw e;
      await sleep(700 * (i + 1));
    }
  }
}

export async function loadModule() {
  const b = await fetchBytes('game.wasm');
  if (!b) throw new Error('The game could not be loaded.');
  return WebAssembly.compile(b);
}

/** A WebGPU device, or null. Software adapters are too slow to play on and are refused unless asked for. */
export async function openGpu({ software = false } = {}) {
  try {
    if (!navigator.gpu || !isSecureContext) return null;
    let adapter = await navigator.gpu.requestAdapter(software ? { forceFallbackAdapter: true } : { powerPreference: 'high-performance' });
    if (!adapter && software) adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return null;
    const info = adapter.info ?? {};
    const soft = !!(info.isFallbackAdapter ?? adapter.isFallbackAdapter) || /swiftshader/i.test(`${info.architecture} ${info.description} ${info.vendor}`);
    if (soft && !software) return null;
    return { device: await adapter.requestDevice(), adapter };
  } catch { return null; }
}

export class Duel {
  constructor(module, { seed = 1, level = 1 } = {}) {
    this.module = module;
    this.game = new Game(module, { seed: BigInt(seed), level, voice: 'none' });
    this.game.drops = true;
    this.game.tell('duel host 1\nduel feed 1');
    this.n = this.game.numbers();
  }
  tell(...cmds) {
    this.game.tell(cmds.map((c) => `duel ${c}`).join('\n'));
    return this.read();
  }
  step(held = 0, lx = 0, ly = 0, px = 0, py = 0) {
    this.game.step({ held, look: [lx, ly], point: [px, py], wheel: 0 });
    return this.game.heard;
  }
  read() { return (this.n = this.game.numbers()); }
}

/** The 3D view. */
export class View3D {
  static async open(duel, gpu, canvas, opts) {
    const { Host } = await import('../engine/host.js');
    return new View3D(Host, duel, gpu, canvas, opts);
  }
  constructor(Host, duel, gpu, canvas, { onLost = () => {}, live = true, adaptive = false } = {}) {
    Object.assign(this, { kind: '3d', duel, canvas, device: gpu.device, pending: 0, loaded: 0, asked: 0, workers: [], failed: null, adaptive, work: 0, measuring: false, news: performance.now(), abort: new AbortController() });
    this.host = new Host(gpu.device, canvas, (p) => {
      if (this.closed) return;
      if (p.memory) this.fail(Object.assign(new Error(p.text), { memory: true }));
      else if (!this.ready) this.fail(new Error(p.text));
    });
    this.host.beside = live;
    this.onLost = onLost;
    duel.game.drops = false;
    duel.game.flush = (s) => this.host.run(s);
    gpu.device.lost.then((info) => { if (!this.closed) this.fail(new Error(info.message || 'graphics lost')); });
  }
  fail(e) {
    this.failed ??= e;
    if (this.ready && !this.lost) { this.lost = true; this.onLost(e); }
  }
  pump() {
    if (this.closed) return 0;
    const g = this.duel.game;
    for (const { i, path } of g.wants()) {
      this.asked++; this.pending++;
      fetchBytes(`assets/${path}`, { signal: this.abort.signal }).catch(() => null).then((b) => {
        if (this.closed) return;
        this.news = performance.now();
        // The engine's own surface pictures are optional.
        if (!b && !path.startsWith('engine/')) this.fail(new Error(`Missing ${path}`));
        try { g.give(i, b); } catch (e) { this.fail(e); }
        this.loaded++; this.pending--;
        this.pump();
      });
    }
    const most = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    for (;;) {
      let w = this.workers.find((x) => !x.busy);
      if (!w && this.workers.length >= most) break;
      const job = g.job();
      if (!job) break;
      if (!w && !this.noWorkers) { try { w = this.spawn(); } catch { this.noWorkers = true; } }
      if (!w) { this.inline(job); continue; }
      w.busy = job; this.pending++;
      w.postMessage({ job });
    }
    if (!this.pending && this.ready && this.workers.length && !this.resting) {
      this.resting = setTimeout(() => { this.resting = 0; if (!this.pending) this.dismiss(); }, 4000);
    }
    return this.pending;
  }
  inline(job) {
    try { this.helper ??= new Instance(this.duel.module); this.duel.game.jobDone(runJob(this.helper, job)); } catch (e) { this.fail(e); }
  }
  spawn() {
    const w = new Worker(new URL('../engine/worker.js', import.meta.url), { type: 'module' });
    w.postMessage({ module: this.duel.module });
    const giveUp = () => {
      this.noWorkers = true;
      this.workers = this.workers.filter((x) => x !== w);
      w.terminate();
      if (w.busy) { this.pending--; const job = w.busy; w.busy = null; if (!this.closed) this.inline(job); }
      this.pump();
    };
    w.onmessage = ({ data }) => {
      if (data.init) { giveUp(); return; }
      w.busy = null; this.pending--;
      this.news = performance.now();
      if (this.closed) return;
      if (data.error) this.fail(new Error(data.error));
      else try { this.duel.game.jobDone(data.result); } catch (e) { this.fail(e); }
      this.pump();
    };
    w.onerror = (e) => { e.preventDefault?.(); giveUp(); };
    this.workers.push(w);
    return w;
  }
  dismiss() { for (const w of this.workers) w.terminate(); this.workers = []; this.helper = null; }
  async settle(progress) {
    this.news = performance.now();
    while (this.pump() > 0 && !this.failed) {
      progress?.(this.asked ? this.loaded / this.asked : 0);
      await sleep(30);
      if (this.closed) throw new Error('closed');
      if (performance.now() - this.news > T.loadPatienceMs) throw new Error('Loading stalled');
    }
    if (this.failed) throw this.failed;
    const why = this.duel.game.problem();
    if (why) throw new Error(why);
  }
  size() {
    const k = Math.min(devicePixelRatio || 1, T.maxPixelRatio);
    return [Math.max(1, Math.round(innerWidth * k)), Math.max(1, Math.round(innerHeight * k))];
  }
  draw(between = 1, fixed = null) {
    const [w, h] = fixed ?? this.size();
    const stream = this.duel.game.draw(w, h, between);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.host.run(stream);
  }
  frame(between, ms) {
    this.pump();
    this.draw(between);
    if (!this.adaptive || !(ms > 0 && ms < 1500)) return;
    if (!this.measuring) {
      this.measuring = true;
      const from = performance.now();
      this.device.queue.onSubmittedWorkDone().then(() => { this.work = performance.now() - from; }, () => {}).then(() => { this.measuring = false; });
    }
    this.duel.game.took(ms, this.work);
  }
  async warm(progress, fixed) {
    this.device.pushErrorScope('out-of-memory');
    await this.settle(progress);
    for (let i = 0; i < 8; i++) {
      this.draw(1, fixed);
      await this.host.done();
      if (this.closed) throw new Error('closed');
      if (!this.pump()) break;
      await this.settle(progress);
    }
    const short = await this.device.popErrorScope();
    if (short) throw Object.assign(new Error('out of graphics memory'), { memory: true });
    if (this.failed) throw this.failed;
    this.dismiss();
    this.ready = true;
  }
  async still(fixed) {
    this.draw(1, fixed);
    if (this.pump()) { await this.settle(); this.draw(1, fixed); }
    await this.host.done();
    const why = this.duel.game.problem();
    if (why) throw new Error(why);
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.abort.abort();
    clearTimeout(this.resting);
    this.dismiss();
    try { this.host.clear(); } catch { /* already gone */ }
    try { this.device.destroy(); } catch { /* already gone */ }
  }
}

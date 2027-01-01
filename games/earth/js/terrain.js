// Quadtree level of detail over the six cube faces.
import { T } from './tuning.js';
import { cubeDir, surface, tileSpan, tileSizeM, dirCube, dist, dot, sub, len, clamp, tileAt } from './geo.js';
import { G, GV } from './field.js';

export const splitDist = (level, k = T.splitFactor) => tileSizeM(level) * k;

class Node {
  constructor(face, level, x, y, parent) {
    Object.assign(this, { face, level, x, y, parent });
    this.key = `${face}/${level}/${x}/${y}`;
    this.state = 'empty'; // empty | loading | ready
    this.children = null;
    this.used = 0;
    this.born = 0;
    const span = tileSpan(level), s0 = -1 + x * span, t0 = -1 + y * span;
    this.n = cubeDir(face, s0 + span / 2, t0 + span / 2);
    this.size = tileSizeM(level);
    const h0 = parent?.data ? parent.data.hmin : 0, h1 = parent?.data ? parent.data.hmax : 3000;
    this.setBounds(surface(this.n, (h0 + h1) / 2), this.size * 0.75 + (h1 - h0) / 2, h0, h1);
  }
  setBounds(c, r, h0, h1) { this.c = c; this.r = r; this.h0 = h0; this.h1 = h1; }
}

export class Terrain {
  constructor({ gpu, workers, cfg, stream = true, now = () => performance.now() / 1000 }) {
    this.gpu = gpu; this.workers = workers; this.cfg = cfg; this.stream = stream; this.now = now;
    this.roots = [0, 1, 2, 3, 4, 5].map((f) => new Node(f, 0, 0, 0, null));
    this.jobs = new Map(); this.nextId = 1;
    this.inbox = [];
    this.count = 0;
    this.frame = 0;
    this.draw = [];
    this.k = cfg.split || T.splitFactor;
    this.maxLevel = cfg.maxLevel || T.maxLevel;
    this.minLevel = 2;
    this.instant = false;
    this.byId = new Map();
    this.fading = new Set();
    this.allowUpgrade = true;
    this.stats = { built: 0, streamed: 0, pending: 0 };
    workers.forEach((w, i) => { w.load = 0; w.idx = i; w.onmessage = (e) => this.receive(w, e.data); });
  }
  workerFor(n) {
    // Keep a neighbourhood on one worker so its source cache stays warm.
    const sh = Math.max(0, n.level - (n.level > 12 ? 12 : 8));
    const h = n.level < 6 ? n.face + n.x * 3 + n.y * 7 : (n.face * 31 + (n.x >> sh) * 17 + (n.y >> sh) * 13);
    let w = this.workers[(h >>> 0) % this.workers.length];
    if (!this.stream || n.level < 5 || w.load > 8) w = this.workers.reduce((a, b) => (b.load < a.load ? b : a));
    return w;
  }
  request(n, prio, urgent, upgrade = false) {
    const id = this.nextId++;
    const w = this.workerFor(n);
    w.load++;
    this.jobs.set(id, { n, w, upgrade });
    if (upgrade) n.upgrading = id; else { n.state = 'loading'; n.job = id; }
    w.postMessage({
      type: 'build', id, face: n.face, level: n.level, x: n.x, y: n.y, prio,
      parent: n.parent ? n.parent.data.heights : null, stream: this.stream,
      wait: this.instant ? 20000 : upgrade ? 15000 : urgent ? T.streamUrgentWaitMs : T.streamWaitMs,
      final: upgrade, from: upgrade ? n.data.heights : null,
    });
  }
  receive(w, m) {
    if (m.type === 'late') { const n = this.byId.get(m.id); this.byId.delete(m.id); if (n && n.state === 'ready' && n.dataId === m.id) n.stale = true; return; }
    const job = this.jobs.get(m.id);
    if (!job) return;
    this.jobs.delete(m.id); w.load--;
    if (m.type === 'tile') this.inbox.push({ job, m });
    else {
      if (m.type === 'error') { console.warn('terrain', m.message); job.n.failed = true; }
      if (job.upgrade) job.n.upgrading = 0; else job.n.state = 'empty';
    }
  }
  upload(budgetMs) {
    const t0 = performance.now();
    let k = 0;
    this.inbox.sort((a, b) => a.job.n.level - b.job.n.level);
    while (this.inbox.length && (this.instant || k === 0 || (performance.now() - t0 < budgetMs && k < T.maxUploadsPerFrame))) {
      const { job, m } = this.inbox.shift();
      const n = job.n;
      k++;
      if (n.dead) continue;
      let prev = null;
      if (job.upgrade) {
        n.upgrading = 0;
        if (n.split || !m.complete) { if (m.complete) n.stale = true; continue; }
        // Descendants were fitted to the old surface; none are on screen.
        this.dropChildren(n);
        this.endFade(n);
        prev = n.gpu; n.gpu = null; this.count--;
      }
      n.data = { heights: m.heights, hmin: m.hmin, hmax: m.hmax, center: m.center, radius: m.radius, T1: m.T1, T2: m.T2, n: m.n, box: m.box };
      n.gpu = this.gpu.create(m);
      if (prev) {
        if (this.instant || !m.settle || this.frame - n.used > 2) { this.gpu.settle?.(n.gpu); this.gpu.destroy(prev); }
        else { n.fade = { prev, t0: this.time || 0 }; n.fadeK = 1; this.fading.add(n); }
      }
      n.setBounds(m.center, m.radius, m.hmin, m.hmax);
      n.state = 'ready'; n.complete = m.complete; n.dataId = m.id; n.stale = false;
      if (!m.complete) { this.byId.set(m.id, n); if (this.byId.size > 2000) this.byId.delete(this.byId.keys().next().value); }
      this.count++; this.stats.built++; if (m.streamed) this.stats.streamed++;
    }
  }
  endFade(n) {
    if (!n.fade) return;
    this.gpu.settle?.(n.gpu); this.gpu.destroy(n.fade.prev);
    n.fade = null; this.fading.delete(n);
  }
  release(n) { if (n.gpu) { this.gpu.destroy(n.gpu); n.gpu = null; this.count--; } }
  dropChildren(n) {
    if (!n.children) return;
    for (const c of n.children) { this.dropChildren(c); this.endFade(c); this.release(c); c.dead = true; for (const id of [c.job, c.upgrading]) if (id && this.jobs.has(id)) this.jobs.get(id).w.postMessage({ type: 'cancel', id }); }
    n.children = null; n.split = false;
  }

  // Distance used both for splitting and (per vertex) for morphing.
  nodeDist(n, cam) {
    const d = n.data;
    if (!d || n.level < 3) return Math.max(0, dist(n.c, cam) - n.r);
    const x = cam[0] - d.center[0], y = cam[1] - d.center[1], z = cam[2] - d.center[2], b = d.box;
    let s = 0;
    for (let a = 0; a < 3; a++) {
      const A3 = a === 0 ? d.T1 : a === 1 ? d.T2 : d.n;
      const v = x * A3[0] + y * A3[1] + z * A3[2];
      const e = v < b[a * 2] ? b[a * 2] - v : v > b[a * 2 + 1] ? v - b[a * 2 + 1] : 0;
      s += e * e;
    }
    return Math.sqrt(s);
  }

  update(cam, frustum, dt) {
    this.frame++;
    this.time = (this.time || 0) + dt;
    this.upload(T.uploadBudgetMs);
    for (const n of this.fading) { n.fadeK = 1 - clamp((this.time - n.fade.t0) / T.upgradeSec, 0, 1); if (n.fadeK <= 0) this.endFade(n); }
    this.cam = cam;
    const draw = (this.draw = []);
    const want = [];
    const camLen = len(cam);
    const visit = (n) => {
      n.used = this.frame;
      if (n.state !== 'ready') { if (n.state === 'empty' && !n.failed) want.push([n, -1]); return; }
      const d = this.nodeDist(n, cam);
      const visible = n.level < 2 || this.visible(n, cam, camLen, frustum);
      if (!visible) return;
      const sd = splitDist(n.level, this.k);
      const split = n.level < this.maxLevel && (n.level < this.minLevel || d < sd);
      if (split && !n.fade) {
        if (!n.children) n.children = [0, 1, 2, 3].map((i) => new Node(n.face, n.level + 1, n.x * 2 + (i & 1), n.y * 2 + (i >> 1), n));
        let all = true;
        for (const c of n.children) {
          c.used = this.frame;
          if (c.state !== 'ready') { all = false; if (c.state === 'empty' && !c.failed) want.push([c, d / n.size + n.level * 0.01]); }
        }
        if (all) {
          if (!n.split) { n.split = true; n.splitAt = this.instant || n.level < this.minLevel ? -1e9 : this.time; }
          for (const c of n.children) visit(c);
          return;
        }
      } else if (n.split) n.split = false;
      if (n.stale && !n.upgrading && !n.fade && this.stream && this.allowUpgrade && n.level >= this.minLevel && this.jobs.size < this.workers.length * 4) {
        n.stale = false; this.request(n, 2 + d / n.size, false, true);
      }
      // arrival ramp for late children
      const p = n.parent;
      n.arrive = p ? clamp((this.time - p.splitAt) / T.arrivalSec, 0, 1) : 1;
      n.d = d;
      draw.push(n);
    };
    for (const r of this.roots) visit(r);
    want.sort((a, b) => a[1] - b[1]);
    const cap = this.workers.length * (this.stream ? 10 : 2);
    if (this.frame % 20 === 0) for (const [id, j] of this.jobs) {
      // abandon work for places we have left behind
      if (!j.cancelled && j.n.level > 3 && this.frame - j.n.used > 120) { j.cancelled = true; j.w.postMessage({ type: 'cancel', id }); if (j.upgrade) j.n.stale = true; }
    }
    for (const [n, prio] of want) {
      if (this.jobs.size >= cap) break;
      this.request(n, prio, prio < T.streamUrgentRatio);
    }
    this.stats.pending = want.length + this.jobs.size + this.inbox.length;
    draw.sort((a, b) => a.d - b.d);
    if (this.count > (this.cfg.cache || T.cacheTiles) && this.frame % 30 === 0) this.evict();
    return draw;
  }
  // Loaded leaves near a point, ignoring the view frustum (for shadows).
  casters(center, radius) {
    const out = [];
    const visit = (n) => {
      if (n.state !== 'ready' || dist(n.c, center) > radius + n.r) return;
      if (n.split && n.children && n.children.every((c) => c.state === 'ready')) { n.children.forEach(visit); return; }
      const p = n.parent;
      n.arrive = p ? clamp((this.time - p.splitAt) / T.arrivalSec, 0, 1) : 1;
      out.push(n);
    };
    this.roots.forEach(visit);
    return out;
  }
  visible(n, cam, camLen, frustum) {
    // horizon
    const R = 6356000;
    const hc = Math.sqrt(Math.max(0, camLen * camLen - R * R));
    const top = 6378137 + Math.max(n.h1, 0) + 500;
    const ht = Math.sqrt(top * top - R * R);
    const v = sub(n.c, cam), dc = len(v);
    if (dc - n.r > hc + ht) return false;
    if (frustum) for (let i = 0; i < frustum.length; i++) {
      const f = frustum[i];
      if (f[0] * v[0] + f[1] * v[1] + f[2] * v[2] + f[3] < -n.r) return false;
    }
    return true;
  }
  evict() {
    const cands = [];
    const walk = (n) => {
      if (!n.children) return;
      const last = Math.max(...n.children.map((c) => c.used));
      if (last < this.frame - 90 && n.level >= this.minLevel) cands.push([last, n]);
      else n.children.forEach(walk);
    };
    this.roots.forEach(walk);
    cands.sort((a, b) => a[0] - b[0]);
    const target = (this.cfg.cache || T.cacheTiles) * 0.8;
    for (const [, n] of cands) { if (this.count <= target) break; this.dropChildren(n); }
  }
  get settled() { return this.frame > 2 && this.stats.pending === 0; }

  // Height of the finest loaded surface under geodetic normal n.
  heightAt(n, fallback = 0) {
    const { face, s, t } = dirCube(n);
    let node = this.roots[face];
    if (node.state !== 'ready') return fallback;
    let u = (s + 1) / 2, v = (t + 1) / 2;
    while (node.children && node.split !== undefined) {
      const i = u >= 0.5 ? 1 : 0, j = v >= 0.5 ? 1 : 0, c = node.children[j * 2 + i];
      if (c.state !== 'ready') break;
      node = c; u = u * 2 - i; v = v * 2 - j;
    }
    return sampleGrid(node.data.heights, u, v);
  }
  levelAt(n) {
    const { face, s, t } = dirCube(n);
    let node = this.roots[face], u = (s + 1) / 2, v = (t + 1) / 2;
    while (node.children) {
      const i = u >= 0.5 ? 1 : 0, j = v >= 0.5 ? 1 : 0, c = node.children[j * 2 + i];
      if (c.state !== 'ready') break;
      node = c; u = u * 2 - i; v = v * 2 - j;
    }
    return node.level;
  }
  warm(id) { if (!this.stream) for (const w of this.workers) w.postMessage({ type: 'pack', id }); }
  prefetch(n, from = 4, to = 16) {
    if (!this.stream) return;
    const groups = new Map();
    for (let l = from; l <= Math.min(to, this.maxLevel); l++) {
      const c = tileAt(n, l), lim = 2 ** l;
      const rr = l > 12 ? 1 : 0;
      for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
        const t = { face: c.face, level: l, x: clamp(c.x + dx, 0, lim - 1), y: clamp(c.y + dy, 0, lim - 1) };
        const w = this.workerFor(t);
        if (!groups.has(w)) groups.set(w, []);
        groups.get(w).push(t);
      }
    }
    for (const [w, tiles] of groups) w.postMessage({ type: 'prefetch', tiles });
  }
}

export function sampleGrid(h, u, v) {
  const fx = clamp(u, 0, 1) * G, fy = clamp(v, 0, 1) * G;
  const i = Math.min(G - 1, fx | 0), j = Math.min(G - 1, fy | 0), a = fx - i, b = fy - j, o = j * GV + i;
  // match the (0,0)-(1,1) diagonal
  return a >= b ? h[o] + (h[o + 1] - h[o]) * a + (h[o + GV + 1] - h[o + 1]) * b
    : h[o] + (h[o + GV] - h[o]) * b + (h[o + GV + 1] - h[o + GV]) * a;
}

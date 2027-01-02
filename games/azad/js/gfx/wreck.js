// The remains of destroyed pieces: chunks of the piece itself, in its own
// materials, thrown across the board and left to settle for a moment.
import * as THREE from './three.js';
import { T } from '../tuning.js';
import { fracture, scatter, tumble } from '../fracture.js';
import { info, surface, brokenDepth, CHUNKS } from './models.js';

const cut = new Map();
/** The fractured form of a model, worked out once and kept. */
function form(name, count) {
  const key = name + ':' + count; let f = cut.get(key); if (f) return f;
  const md = info(name); if (!md) return null;
  const A = md.geo.attributes;
  let seed = 7; for (let i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) | 0;
  const r = fracture({ P: A.position.array, N: A.normal.array, C: A.aCol.array, X: A.aSrf.array, I: md.geo.index.array }, count, seed);
  const g = new THREE.BufferGeometry();
  for (const [k, a, w] of [['position', r.P, 3], ['normal', r.N, 3], ['aCol', r.C, 4], ['aSrf', r.X, 4], ['aChunk', r.K, 2]]) g.setAttribute(k, new THREE.BufferAttribute(a, w));
  f = { geo: g, chunks: r.chunks }; cut.set(key, f); return f;
}

export class Wrecks {
  constructor(board, fx) {
    this.board = board; this.fx = fx; this.root = new THREE.Group(); this.live = []; this.pool = [];
    this.todo = new Set(); this.wait = 0; this.ground = (x, z) => board.groundAt(x, z); this.p = new THREE.Vector3();
  }
  get count() { return this.fx.k >= 0.8 ? Math.min(CHUNKS, T.chunks) : Math.round(T.chunks * 0.6); }
  get cap() { return this.fx.k >= 0.8 ? 6 : 3; }

  /** Asks for a model's fracture ahead of time, so that its first death costs nothing. */
  want(name) { const k = name + ':' + this.count; if (!cut.has(k)) this.todo.add(name); this.warm ||= this.heater(name); }

  take() {
    if (this.pool.length) return this.pool.pop();
    const mat = surface({ grain: 'fine', coat: true, broken: true, params: { side: THREE.DoubleSide } });
    const m = new THREE.Mesh(undefined, mat); m.customDepthMaterial = brokenDepth(mat);
    m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  // A speck drawn for a few frames under the board compiles the shaders early.
  heater(name) {
    const f = form(name, this.count); if (!f) return null;
    const m = this.take(), w = { m, n: 0 }; m.geometry = f.geo; m.material.userData.u.uChunkT.value.fill(0); this.root.add(m);
    m.onBeforeRender = () => { w.n = 2; m.onBeforeRender = () => {}; };
    return w;
  }

  /**
   * Breaks model `name` standing at `at`. o: { tint, yaw, scale, dir, lift, power, heat, flash }.
   * Returns the colours of its parts, or null when too much is already flying.
   */
  burst(name, at, o) {
    if (this.live.length >= this.cap) return null;
    const f = form(name, this.count); if (!f) return null;
    const m = this.take(), u = m.material.userData.u; m.geometry = f.geo;
    u.uTint.value.copy(o.tint); u.uDim.value = 1; u.uEmit.value = 1; u.uChunkT.value.fill(0);
    f.chunks.forEach((c, i) => u.uChunkC.value.set(c.c, i * 3));
    const body = scatter(f.chunks, [at.x, at.y, at.z], o.yaw, o.scale, { dir: o.dir, lift: o.lift, power: o.power ?? T.burstMps, life: T.debrisS });
    const w = { m, u, body, t: 0, scale: o.scale, heat: new THREE.Color(o.heat), flash: o.flash ?? 1, dust: 0 };
    this.live.push(w); this.root.add(m); this.pose(w);
    return f.chunks.map(c => { const k = c.srf[2], t = o.tint; return new THREE.Color(c.col[0] * (1 - k + k * t.r), c.col[1] * (1 - k + k * t.g), c.col[2] * (1 - k + k * t.b)); });
  }
  pose(w) {
    const Q = w.u.uChunkQ.value, P = w.u.uChunkT.value;
    w.body.forEach((b, i) => { Q.set(b.q, i * 4); P[i * 4] = b.x; P[i * 4 + 1] = b.y - (1 - b.s) * b.rest; P[i * 4 + 2] = b.z; P[i * 4 + 3] = w.scale * b.s * (2 - b.s); });
    const fl = Math.max(0, 1 - w.t / (T.flashMs / 1000)) * w.flash;
    w.u.uFlash.value.setRGB(fl * 0.9, fl * 0.7, fl * 0.5);
    w.u.uHeat.value.copy(w.heat).multiplyScalar(Math.exp(-w.t / T.emberS) * (0.35 + 0.65 * w.flash));
    w.u.uEmit.value = Math.max(0, 1 - w.t * 1.5);
    w.u.uDim.value = 1 - Math.min(0.3, w.t * 0.3);
  }
  free(w) { this.root.remove(w.m); this.pool.push(w.m); }
  clear() { for (const w of this.live) this.free(w); this.live = []; }
  /** Forgets materials made for another quality. */
  reset() {
    this.clear(); if (this.warm?.m) this.free(this.warm); this.warm = null;
    for (const m of this.pool.splice(0)) { m.material.dispose(); m.customDepthMaterial.dispose(); }
  }
  update(dt, idle = true) {
    if (this.warm?.m && this.warm.n > 1) { this.free(this.warm); this.warm.m = null; }
    if (idle && this.todo.size && !this.live.length && (this.wait -= dt) <= 0) { this.wait = 1; const n = this.todo.values().next().value; this.todo.delete(n); form(n, this.count); }
    if (!this.live.length) return;
    const opt = { g: T.debrisG, bounce: T.debrisBounce, sink: T.debrisSinkS };
    this.live = this.live.filter(w => {
      w.t += dt; let any = false;
      for (const b of w.body) {
        const hit = tumble(b, dt, this.ground, opt);
        if (hit && w.dust < 5) { w.dust++; this.fx.puff(this.p.set(b.x, b.y - b.rest, b.z), 0x8a8078, { n: 2, size: 0.4, a: 0.2, life: 0.7, speed: 0.6 }); }
        if (b.t < b.life) any = true;
      }
      if (!any) { this.free(w); return false; }
      this.pose(w); return true;
    });
  }
}

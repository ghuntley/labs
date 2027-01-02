// Shadows of local lamps and of the light on a face, all kept in one depth atlas.
// What stands still is drawn once into a second atlas and copied back whenever something moves
// through the light. The lights that drive the atlas never enter the scene, so the number of
// shadowed lamps has no bearing on shader programs.
import * as THREE from '../vendor/three.js';
import { fitBodyView, packer } from './bodies.js';

export const SH_STRIDE = 8; // texels per shadow view in the light table
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _vp = new THREE.Vector4(), _s = new THREE.Sphere(), _up = new THREE.Vector3();
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
// Faces of an omni lamp, in the order the shader picks them: +x -x +y -y +z -z.
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const OMNI_TAN = 1.08; // a little overlap so that filtering never leaves the tile

function depthTarget(w, h, compare) {
  const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  if (compare) { d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; } else d.minFilter = d.magFilter = THREE.NearestFilter;
  const rt = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: d, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  rt.texture.name = 'gfx:shadows';
  return rt;
}

// One view into the atlas, dressed as a light three's shadow pass understands.
function view(i, rect, W, H) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10), frustum = new THREE.Frustum(), matrix = new THREE.Matrix4();
  const ext = new THREE.Vector2(W / rect[2], H / rect[2]), vp = new THREE.Vector4(rect[0] / rect[2], rect[1] / rect[2], 1, 1);
  const shadow = { camera, matrix, map: null, mapSize: new THREE.Vector2(rect[2], rect[2]), autoUpdate: false, needsUpdate: true,
    getFrameExtents: () => ext, getViewportCount: () => 1, getViewport: () => vp, getCamera: () => camera, getFrustum: () => frustum, updateMatrices() {} };
  return { i, rect, camera, frustum, matrix, light: { shadow, isSpotLight: true, name: 'gfx:shadow' }, shadow, tan: 1, near: 0.1, far: 10, soft: 1, bias: 1, size: 0.05, known: 0, body: 0, most: 0.03 };
}

function aim(v, pos, dir, tan, near, far) {
  const c = v.camera;
  c.position.copy(pos); _up.set(0, 1, 0); if (Math.abs(dir.y) > 0.99) _up.set(0, 0, 1);
  c.up.copy(_up); c.lookAt(_v.copy(pos).add(dir)); c.updateMatrixWorld(true);
  c.fov = 2 * Math.atan(tan) * 180 / Math.PI; c.near = near; c.far = far; c.aspect = 1; c.updateProjectionMatrix();
  _m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  v.frustum.setFromProjectionMatrix(_m); v.matrix.multiplyMatrices(BIAS, _m);
  v.tan = tan; v.near = near; v.far = far;
}

const moved = (a, e) => { for (let i = 0; i < 16; i++) if (Math.abs(a[i] - e[i]) > 1e-5) return true; return false; };

export class ShadowAtlas {
  // cfg: { w, h, face, big: [n, px], omni: [n, px per face], small: [n, px], budget }
  constructor(R, G, cfg) {
    Object.assign(this, { R, G, cfg });
    const r = this.r = R.renderer;
    const max = r.capabilities.maxTextureSize || 4096;
    this.W = Math.min(cfg.w, max); this.H = Math.min(cfg.h, max);
    this.rt = depthTarget(this.W, this.H, true);
    this.cache = cfg.cache ? depthTarget(this.W, this.H, false) : null;
    for (const t of [this.rt, this.cache]) if (t) { r.setRenderTarget(t); r.clear(true, true, false); }
    r.setRenderTarget(null);
    G.tShade.value = this.rt.depthTexture;

    const k = this.W / cfg.w, place = packer(this.W, this.H);
    let n = 0;
    const take = px => { px = Math.floor(px * k); const at = place(px); return at ? view(n++, [at[0], at[1], px], this.W, this.H) : null; };
    this.views = []; this.slots = [];
    const add = (kind, px, faces) => {
      const vs = []; for (let i = 0; i < faces; i++) { const v = take(px); if (!v) return null; vs.push(v); }
      this.views.push(...vs);
      const s = { kind, views: vs, first: vs[0].i, cur: null, k: 0, at: new THREE.Vector3(), dir: new THREE.Vector3(), sig: '', drawn: false, age: 0, had: false, stale: true, tan: 0, near: 0, far: 0 };
      return s;
    };
    this.face = cfg.face ? add('face', cfg.face, 1) : null;
    this.bodies = [];
    for (const [kind, spec] of [['spot', cfg.big], ['spot', cfg.small], ['body', cfg.body], ['omni', cfg.omni], ['omni', cfg.omni2]]) if (spec) for (let i = 0; i < spec[0]; i++) { const s = add(kind, spec[1], kind === 'omni' ? 6 : 1); if (s) { s.px = spec[1]; (kind === 'body' ? this.bodies : this.slots).push(s); } }
    this.count = n;

    this.still = []; this.movers = []; this.frame = 0; this.force = true; this.draws = 0; this.gen = 0;
    this.root = { visible: true, layers: new THREE.Layers(), children: [], isMesh: false };
    this.only = null; this.mode = 0; this.faceJob = null;

    const clear = r.clear.bind(r);
    r.clear = (c, d, s) => {
      if (!this.only) return clear(c, d, s);
      const st = r.state, [x0, y0, px] = this.only;
      if (this.mode === 2) return; // drawn over the cached depth
      _vp.set(x0, y0, px, px); st.setScissorTest(true); st.scissor(_vp); st.buffers.depth.setMask(true);
      clear(false, true, false); st.setScissorTest(false);
    };
    const sm = this.sm = r.shadowMap, stock = this.stock = sm.render;
    sm.render = (lights, scene, camera) => {
      if (scene === R.scene && this.pending) { this.pending = false; this.flush(camera); }
      return stock.call(sm, lights, scene, camera);
    };
  }

  // ---------------------------------------------------------------- casters
  // Sorts what casts shadows into things that stand still and things that move.
  gather() {
    const still = this.still, movers = this.movers; still.length = movers.length = 0;
    let sig = 0;
    const visit = (o, dyn) => {
      if (!o.visible) return;
      const u = o.userData, d = dyn || !!u.dynamic;
      if (o.isMesh && o.castShadow && o.geometry && o.material && !u.noShadow) {
        let s = o.__gq;
        const e = o.matrixWorld.elements;
        if (!s || s.gen !== this.gen) s = o.__gq = { gen: this.gen, m: new Float64Array(e), moves: !!o.isSkinnedMesh || !!u.moves || (d && !!this.R.movesInShader?.(o)), c: new THREE.Vector3(), r: 0, g: null, ver: -1 };
        if (!s.moves) {
          if (moved(s.m, e) || (s.g && s.g !== o.geometry) || (o.isInstancedMesh && s.ver >= 0 && s.ver !== o.instanceMatrix.version)) { s.moves = true; this.dirty = true; }
        }
        const ver = o.isInstancedMesh ? o.instanceMatrix.version : o.geometry.attributes.position?.version ?? 0;
        if (s.g !== o.geometry || s.moves || s.ver !== ver || (o.isInstancedMesh && s.n !== o.count)) {
          if (!s.moves && s.g === o.geometry) { s.moves = true; this.dirty = true; }
          this.bound(o, s); s.g = o.geometry; s.ver = ver; s.n = o.count;
        }
        if (s.moves) movers.push(o); else { still.push(o); sig = (sig * 31 + o.id) % 1000003; }
      }
      const ch = o.children; for (let i = 0; i < ch.length; i++) visit(ch[i], d);
    };
    visit(this.R.scene, false);
    sig += still.length * 7919;
    if (sig !== this.sig || this.dirty) { this.sig = sig; this.dirty = false; for (const s of this.slots) s.stale = true; }
  }
  bound(o, s) {
    if (!o.frustumCulled || o.isSkinnedMesh) {
      if (o.isSkinnedMesh) { const b = o.skeleton?.bones[0]; s.c.setFromMatrixPosition((b || o).matrixWorld); s.r = 2.2; } else s.r = Infinity;
      return;
    }
    const src = o.isInstancedMesh || o.isBatchedMesh ? o : o.geometry;
    if (!src.boundingSphere) src.computeBoundingSphere();
    if (!src.boundingSphere) { s.r = Infinity; return; }
    _s.copy(src.boundingSphere).applyMatrix4(o.matrixWorld); s.c.copy(_s.center); s.r = _s.radius;
  }
  pick(list, v, out, minR = 0) {
    out.length = 0;
    const cp = v.camera.position;
    for (let i = 0; i < list.length; i++) {
      const o = list[i], s = o.__gq;
      if (s.r !== Infinity) {
        if (s.r < minR) continue;
        _s.center.copy(s.c); _s.radius = s.r;
        if (!v.frustum.intersectsSphere(_s)) continue;
        if (s.r * v.rect[2] < 1.5 * cp.distanceTo(s.c) * v.tan) continue; // under a texel or two
      }
      out.push(o);
    }
    return out;
  }

  draw(v, target, list, cam, mode) {
    if (!list.length && mode === 2) return;
    v.shadow.map = target; v.shadow.needsUpdate = true;
    const held = this.held ||= [];
    for (const o of list) if (o.children.length) { held.push(o, o.children); o.children = NONE; }
    this.root.children = list; this.only = v.rect; this.mode = mode;
    this.list[0] = v.light;
    try { this.stock.call(this.sm, this.list, this.root, cam); } finally { this.only = null; this.mode = 0; this.root.children = NONE; for (let i = 0; i < held.length; i += 2) held[i].children = held[i + 1]; held.length = 0; }
    this.draws += list.length;
  }
  copy(v) {
    const r = this.r, gl = r.getContext(), st = r.state, [x, y, p] = v.rect;
    const a = r.properties.get(this.cache).__webglFramebuffer, b = r.properties.get(this.rt).__webglFramebuffer;
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, a); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b);
    st.setScissorTest(false);
    gl.blitFramebuffer(x, y, x + p, y + p, x, y, x + p, y + p, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    st.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---------------------------------------------------------------- lamps
  release(s) { if (s.cur) s.cur.shade = null; s.cur = null; s.k = 0; s.drawn = false; s.stale = true; s.had = false; }

  // Chooses which lamps hold tiles. `want` is sorted, most important first.
  assign(want, step) {
    const keep = new Set();
    const free = { spot: 0, omni: 0 };
    for (const s of this.slots) free[s.kind]++;
    for (const L of want) { const k = L.spot ? 'spot' : 'omni'; if (free[k] > 0) { free[k]--; keep.add(L); } }
    for (const s of this.slots) {
      if (!s.cur) continue;
      if (keep.has(s.cur) && !s.cur.dead) s.k = Math.min(1, s.k + step);
      else { s.k -= step * 1.5; if (s.k <= 0 || s.cur.dead || !s.cur.want) this.release(s); }
    }
    for (const L of keep) {
      if (L.shade) continue;
      const k = L.spot ? 'spot' : 'omni', s = this.slots.find(q => !q.cur && q.kind === k);
      if (!s) continue;
      s.cur = L; L.shade = s; s.k = step >= 1 || L.dynamic ? 1 : Math.min(1, step); s.stale = true; s.drawn = false; s.had = false; s.age = 0;
    }
  }
  fit(s, L, coneCos) {
    const near = L.near ?? (L.spot ? (L.gobo && (L.through || L.at) ? Math.min(L.range * 0.8, L.gd + 0.15) : 0.1) : 0.12);
    const far = Math.max(near + 0.5, L.range);
    const tan = L.spot ? Math.tan(Math.min(1.45, Math.acos(coneCos))) : OMNI_TAN;
    if (!s.stale && s.at.distanceToSquared(L.wp) < 1e-8 && (!L.spot || s.dir.distanceToSquared(L.wd) < 1e-8) && s.tan === tan && s.near === near && s.far === far) return;
    const shifted = s.drawn && (s.at.distanceToSquared(L.wp) >= 1e-8 || (L.spot && s.dir.distanceToSquared(L.wd) >= 1e-8));
    if (shifted) s.roams = this.frame;
    s.at.copy(L.wp); s.dir.copy(L.wd); s.tan = tan; s.near = near; s.far = far; s.stale = true;
    if (L.spot) aim(s.views[0], L.wp, L.wd, tan, near, far);
    else s.views.forEach((v, i) => aim(v, L.wp, _up2.set(...FACES[i]), tan, near, far));
    const T = this.R.tune, size = L.radius ?? (L.gobo ? T.shadowSizeWindowM : L.spot ? T.shadowSizeSpotM : T.shadowSizeOmniM);
    for (const v of s.views) { v.soft = L.soft ?? 1; v.bias = 1; v.size = size; v.most = L.spot ? T.shadowMostUv : Math.min(T.shadowMostUv, 0.035); }
  }

  // ---------------------------------------------------------------- shadows of people alone
  // picks: [{ lamp: { L }, centre, r, bodies: [{ meshes }] }]
  castBodies(picks, step) {
    const keep = new Map(picks.map(p => [p.lamp.L, p]));
    for (const s of this.bodies) {
      if (!s.cur) continue;
      const p = keep.get(s.cur);
      if (p) { s.k = Math.min(1, s.k + step); s.pick = p; }
      else { s.k -= step * 1.5; if (s.k <= 0 || s.cur.dead || !s.cur.want || s.cur.shade) { s.cur.cast = null; s.cur = null; s.k = 0; s.pick = null; } }
    }
    for (const [L, p] of keep) {
      if (L.cast) continue;
      const s = this.bodies.find(q => !q.cur); if (!s) break;
      s.cur = L; L.cast = s; s.k = Math.min(1, step); s.pick = p;
    }
    const T = this.R.tune;
    for (const s of this.bodies) {
      if (!s.cur) continue;
      const L = s.cur, p = s.pick, v = s.views[0];
      _v.fromArray(p.centre); const d = Math.max(0.3, _v.distanceTo(L.wp));
      const { tan, near } = fitBodyView(d, p.r);
      aim(v, L.wp, _up2.fromArray(p.centre).sub(L.wp).normalize(), tan, near, Math.max(near + 1, L.range));
      v.soft = L.soft ?? 1; v.bias = 2; v.size = L.radius ?? (L.gobo ? T.shadowSizeWindowM * 1.5 : T.shadowSizeBodyM); v.known = d + p.r * 0.25; v.body = 1; v.most = T.shadowMostBodyUv;
      s.list = []; for (const b of p.bodies) for (const m of b.meshes) s.list.push(m);
    }
  }
  // The light on a face: only `casters` throw shadow.
  setFace(pos, at, radius, casters, soft) {
    const s = this.face; if (!s) return false;
    if (!pos) { this.faceJob = null; s.drawn = false; return false; }
    const d = pos.distanceTo(at), v = s.views[0];
    aim(v, pos, _up2.subVectors(at, pos).normalize(), radius / Math.max(0.2, d), Math.max(0.05, d - 1.2), d + 2.5);
    v.soft = soft; v.bias = 0.6; s.drawn = true;
    this.faceJob = casters;
    return true;
  }

  // ---------------------------------------------------------------- drawing
  begin() { this.pending = true; this.frame++; this.list ||= [null]; this.a ||= []; this.b ||= []; }
  flush(cam) {
    const r = this.r, prev = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel();
    const sm = this.sm, auto = sm.autoUpdate, en = sm.enabled; sm.autoUpdate = true; sm.enabled = true;
    this.draws = 0;
    try {
      const live = this.slots.filter(s => s.cur);
      if (live.length) {
        this.gather();
        live.sort((p, q) => (p.drawn - q.drawn) || (q.age - p.age));
        let budget = this.force ? 1e9 : this.cfg.budget;
        for (const s of live) {
          s.age++;
          const roam = !this.cache || (s.roams && this.frame - s.roams < 30);
          if (budget <= 0 && s.drawn && s.roams !== this.frame) continue;
          let any = false;
          for (const v of s.views) {
            const mv = this.pick(this.movers, v, this.b);
            if (roam) {
              if (!s.stale && !mv.length && !v.had) continue;
              this.draw(v, this.rt, this.pick(this.still, v, this.a).concat(mv), cam, 1); v.had = mv.length > 0; v.cached = false; any = true; budget--;
              continue;
            }
            if (s.stale || !v.cached) { this.draw(v, this.cache, this.pick(this.still, v, this.a), cam, 1); v.cached = true; v.fresh = true; budget--; }
            if (v.fresh || mv.length || v.had) { this.copy(v); this.draw(v, this.rt, mv, cam, 2); v.had = mv.length > 0; v.fresh = false; any = true; if (mv.length) budget -= 0.5; }
          }
          s.stale = false; s.drawn = true; s.age = any ? 0 : 1;
        }
      }
      for (const s of this.bodies) if (s.cur) this.draw(s.views[0], this.rt, s.list, cam, 1);
      if (this.faceJob) this.drawFace(cam);
    } finally {
      sm.autoUpdate = auto; sm.enabled = en; this.force = false;
      r.setRenderTarget(prev, face, mip);
    }
  }
  // Close-ups take the surfaces facing the light, so that a shadow starts where it is cast.
  drawFace(cam) {
    const v = this.face.views[0], list = this.fl ||= [], sides = this.sides ||= [], off = this.off ||= [];
    list.length = 0;
    for (const root of this.faceJob) root.traverseVisible(o => {
      if (!o.isMesh || !o.material || o.userData.noShadow) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.colorWrite === false || m.isShaderMaterial) return;
      if (!o.castShadow) { if (!o.isSkinnedMesh) return; o.castShadow = true; off.push(o); }
      if (!Array.isArray(o.material) && m.shadowSide == null) { m.shadowSide = m.side; sides.push(m); }
      list.push(o);
    });
    this.inFace = true;
    try { this.draw(v, this.rt, list, cam, 1); } finally { this.inFace = false; for (const m of sides) m.shadowSide = null; for (const o of off) o.castShadow = false; sides.length = off.length = 0; }
  }

  // Writes every view into the light table from texel `base`.
  upload(D, base) {
    const put = (v, k) => {
      const o = (base + v.i * SH_STRIDE) * 4, [x, y, p] = v.rect;
      D.set(v.matrix.elements, o);
      D[o + 16] = x / this.W; D[o + 17] = y / this.H; D[o + 18] = p / this.W; D[o + 19] = p / this.H;
      // metres per texel at one metre, near, far, softness
      D[o + 20] = 2 * v.tan / p; D[o + 21] = v.near; D[o + 22] = v.far; D[o + 23] = v.soft;
      D[o + 24] = 1 / p; D[o + 25] = v.bias; D[o + 26] = k; D[o + 27] = 0;
      D[o + 28] = v.size; D[o + 29] = v.known; D[o + 30] = v.body; D[o + 31] = v.most;
    };
    for (const s of this.bodies) if (s.cur) put(s.views[0], s.k);
    for (const s of this.slots) if (s.cur) for (const v of s.views) put(v, s.k);
    if (this.face && this.faceJob) put(this.face.views[0], 1);
  }
  clear() { for (const s of this.bodies) { if (s.cur) s.cur.cast = null; s.cur = null; s.k = 0; s.pick = null; s.list = null; } for (const s of this.slots) { this.release(s); s.roams = 0; for (const v of s.views) { v.cached = v.had = false; } } this.faceJob = null; this.gen++; this.still.length = this.movers.length = 0; this.force = true; }
  dispose() { this.rt.depthTexture.dispose(); this.rt.dispose(); if (this.cache) { this.cache.depthTexture.dispose(); this.cache.dispose(); } }
}
const _up2 = new THREE.Vector3(), NONE = [];

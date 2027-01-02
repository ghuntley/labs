// One depth atlas holding the sun cascades and the shadow views of local lights.
import * as THREE from '../three.gpu.js';
import { TUNE } from './tuning.js';
import { vec4 } from '../tsl.js';
import { infoOf } from './hints.js';

export const VIEW_STRIDE = 7;   // mat4 (world -> atlas uv + depth), tile rect, params, depth params (near, far, inset, source size)
export const SUN_VIEWS = 5;     // four cascades and one close-up view
export const MAX_VIEWS = SUN_VIEWS + 6 * 6;
const FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
const _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _v = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Sphere();

export function cascadeSplits(near, far, n, lambda = TUNE.cascadeSplitLambda) {
  const out = [];
  for (let i = 1; i <= n; i++) { const t = i / n, lg = near * Math.pow(far / near, t), un = near + (far - near) * t; out.push(un + (lg - un) * lambda); }
  return out;
}


export class ShadowAtlas {
  constructor(renderer, F, buf, base) {
    this.r = renderer; this.F = F; this.buf = buf; this.base = base;
    this.cascades = Math.min(4, F.cascades | 0); this.px = F.shadowPx || 0; this.localMax = F.localShadows | 0; this.localPx = F.localPx || 256;
    this.enabled = this.px > 0 && (this.cascades > 0 || this.localMax > 0);
    this.views = []; this.locals = new Map(); this.calls = 0; this.splits = [0, 0, 0, 0]; this.range = 0; this.fixed = false;
    const px = this.enabled ? this.px : 4;
    // Layout: cascades in a 2-wide grid, local tiles in rows beneath.
    const cols = this.cascades > 1 ? 2 : 1, rows = Math.ceil(this.cascades / cols);
    const localTiles = this.localMax * 6;
    let W = this.enabled ? Math.max(px * cols, this.localMax ? Math.min(4096, this.localPx * 6) : 0) : 4;
    if (W > 8192) W = 8192;
    // A dense close-up view for the nearest character sits under the cascades, with local tiles beside it.
    this.insetPx = this.enabled && this.cascades ? Math.min(F.inset | 0, W) : 0;
    const top = rows * px, lp = this.localPx;
    this.insetTile = this.insetPx ? [0, top, this.insetPx] : null; this.sunH = top + this.insetPx;
    this.localTiles = [];
    const beside = Math.floor((W - this.insetPx) / lp), perRow = Math.max(1, Math.floor(W / lp));
    for (let y = 0; y + lp <= this.insetPx; y += lp) for (let x = 0; x < beside && this.localTiles.length < localTiles; x++) this.localTiles.push([this.insetPx + x * lp, top + y, lp]);
    for (let i = 0; this.localTiles.length < localTiles; i++) this.localTiles.push([(i % perRow) * lp, this.sunH + Math.floor(i / perRow) * lp, lp]);
    const last = this.localTiles[this.localTiles.length - 1];
    const H = this.enabled ? Math.max(4, this.sunH, last ? last[1] + lp : 0) : 4;
    this.W = W; this.H = H;
    this.depth = new THREE.DepthTexture(W, H); this.depth.name = 'kit shadow atlas';
    this.depth.compareFunction = THREE.LessEqualCompare; this.depth.minFilter = this.depth.magFilter = THREE.LinearFilter;
    this.rt = new THREE.RenderTarget(W, H, { count: 0, depthBuffer: true }); this.rt.depthTexture = this.depth;
    this.tiles = [];
    for (let i = 0; i < this.cascades; i++) this.tiles.push([(i % cols) * px, Math.floor(i / cols) * px, px]);
    this.sunTiles = []; this.inset = null;
    this.cams = Array.from({ length: this.cascades ? this.cascades + 1 : 0 }, () => { const c = new THREE.OrthographicCamera(); c.coordinateSystem = THREE.WebGPUCoordinateSystem; return c; });
    this.mat = new THREE.NodeMaterial(); this.mat.colorNode = vec4(0, 0, 0, 1); this.mat.isShadowPassMaterial = true; this.mat.fog = false; this.mat.blending = THREE.NoBlending; this.mat.name = 'kit shadow';
    this.clearScene = null; this.cleared = false; this.dirtyAll = true; this.free = Array.from({ length: this.localMax }, (_, i) => i);
    this.fn = (object, scene, camera, geometry, material, group, lightsNode, clip, passId) => {
      if (!object.castShadow && !this.anyOnly) return;
      const fl = infoOf(object).flags;
      if (!(object.castShadow || fl.shadowOnly) || fl.fx || fl.noShadow || material._kit?.noCast) return;
      if (material.transparent && !material.alphaTest && !material._kit?.cast) return;
      this.r.renderObject(object, scene, camera, geometry, material, group, lightsNode, clip, passId);
    };
  }

  writeView(i, cam, tile, texelWorld, bias, extra = 0, inset = 0, source = 0) {
    const [x, y, s] = tile, W = this.W, H = this.H;
    // NDC -> atlas uv (v down)
    _b.set(0.5 * s / W, 0, 0, (x + 0.5 * s) / W, 0, -0.5 * s / H, 0, (y + 0.5 * s) / H, 0, 0, 1, 0, 0, 0, 0, 1);
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).premultiply(_b);
    const o = this.base + i * VIEW_STRIDE;
    this.buf.mat(o, _m); this.buf.set(o + 4, x / W, y / H, (x + s) / W, (y + s) / H); this.buf.set(o + 5, texelWorld, bias, extra, s / W); this.buf.set(o + 6, cam.near, cam.far, inset, source);
  }

  // Fits cascades to the camera, or one stable view to `bounds` for interiors.
  // `focus` { center, radius } adds a dense view around a nearby character, searched first.
  fitSun(camera, sunDir, sun, bounds, focus = null) {
    this.sunViews = 0; this.inset = null; if (!this.cascades || sun.shadow === false || sun.intensity <= 0) return;
    const up = Math.abs(sunDir.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const place = (i, tile, center, radius, back, inset = 0) => {
      const cam = this.cams[i], texel = 2 * radius / tile[2];
      cam.up.copy(up); cam.position.set(0, 0, 0); cam.lookAt(_v.copy(sunDir).negate()); cam.updateMatrixWorld(true);
      _c.copy(center).applyMatrix4(cam.matrixWorldInverse);
      _c.x = Math.round(_c.x / texel) * texel; _c.y = Math.round(_c.y / texel) * texel;
      cam.left = _c.x - radius; cam.right = _c.x + radius; cam.bottom = _c.y - radius; cam.top = _c.y + radius;
      cam.near = -_c.z - radius - back; cam.far = -_c.z + radius; cam.updateProjectionMatrix();
      this.sunTiles[i] = tile;
      this.writeView(i, cam, tile, texel, texel * TUNE.shadowBiasTexels / (cam.far - cam.near), radius, inset);
    };
    let base = 0;
    if (focus && this.insetTile) { place(0, this.insetTile, focus.center, focus.radius, bounds ? 40 : TUNE.cascadePadM, 1); base = 1; this.inset = focus; }
    if (bounds) {
      const b = new THREE.Box3(new THREE.Vector3(bounds[0], bounds[1], bounds[2]), new THREE.Vector3(bounds[3], bounds[4], bounds[5])); b.getBoundingSphere(_s);
      // A tight oriented box beats a sphere for a fixed interior.
      const cam = this.cams[base]; cam.up.copy(up); cam.position.set(0, 0, 0); cam.lookAt(_v.copy(sunDir).negate()); cam.updateMatrixWorld(true);
      const lb = new THREE.Box3();
      for (let k = 0; k < 8; k++) lb.expandByPoint(_c.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).applyMatrix4(cam.matrixWorldInverse));
      const half = Math.max(lb.max.x - lb.min.x, lb.max.y - lb.min.y) / 2 + 0.5; lb.getCenter(_c);
      cam.left = _c.x - half; cam.right = _c.x + half; cam.bottom = _c.y - half; cam.top = _c.y + half; cam.near = -lb.max.z - 40; cam.far = -lb.min.z + 1; cam.updateProjectionMatrix();
      // one fixed view may use the whole cascade block
      const tile = this.cascades >= 3 ? [0, 0, this.px * 2] : this.tiles[0], texel = 2 * half / tile[2]; this.sunTiles[base] = tile;
      this.writeView(base, cam, tile, texel, texel * TUNE.shadowBiasTexels / (cam.far - cam.near), half);
      this.splits = [1e6, 1e6, 1e6, 1e6]; this.sunViews = base + 1; this.fixed = true; this.range = 1e6;
      return;
    }
    this.fixed = false;
    const n = Math.max(1, Math.min(this.cascades, sun.cascades || this.cascades)), near = Math.max(camera.near, 0.1), far = Math.min(camera.far, sun.range || 80);
    const splits = cascadeSplits(Math.max(near, 0.5), far, n); this.range = far;
    const tanV = Math.tan((camera.fov || 50) * Math.PI / 360) / (camera.zoom || 1), tanH = tanV * (camera.aspect || 1), k2 = tanV * tanV + tanH * tanH;
    let prev = near;
    for (let i = 0; i < n; i++) {
      const a = i ? prev * (1 - TUNE.cascadeBlend) : near, f = splits[i];
      // bounding sphere of the frustum slice
      let zc = 0.5 * (f + a) * (1 + k2), rad;
      if (zc > f) { zc = f; rad = f * Math.sqrt(k2); } else rad = Math.sqrt((f - zc) ** 2 + f * f * k2);
      rad = Math.ceil(rad * 4) / 4;
      const c = new THREE.Vector3(0, 0, -zc).applyMatrix4(camera.matrixWorld);
      place(base + i, this.tiles[i], c, rad, TUNE.cascadePadM);
      this.splits[i] = f; prev = f;
    }
    for (let i = n; i < 4; i++) this.splits[i] = far;
    this.sunViews = base + n;
  }

  // Chooses which local lights get shadow views.
  assignLocals(lights, focus = null) {
    const score = h => (h.score || h.power) * (this.locals.has(h) ? 1.5 : 1);
    const want = this.localMax ? lights.filter(h => h.shadow && !h.baked && h.power > 0 && !h.isFlash).sort((a, b) => score(b) - score(a)).slice(0, this.localMax) : [];
    for (const [h, L] of this.locals) if (!want.includes(h)) { this.free.push(L.slot); this.locals.delete(h); h.shadowSlot = -1; }
    for (const h of want) if (!this.locals.has(h)) {
      const slot = this.free.shift(), single = h.type === 'spot' || h.type === 'area' || h.shadow === 'down';
      const cams = Array.from({ length: single ? 1 : 6 }, () => { const c = new THREE.PerspectiveCamera(90, 1, 0.1, 10); c.coordinateSystem = THREE.WebGPUCoordinateSystem; return c; });
      this.locals.set(h, { slot, cams, cube: !single, key: '', first: SUN_VIEWS + slot * 6 }); h.shadowSlot = SUN_VIEWS + slot * 6; h.shadowCube = !single;
    }
    this.pending = [];
    for (const [h, L] of this.locals) {
      const p = h.world, d = h.worldDir;
      const near = Math.max(TUNE.localShadowNearM, Math.min(h.desc.near || Math.min(h.radius, 0.3), h.range * 0.2));
      let fov = L.cube ? 96 : h.type === 'spot' ? Math.min(150, h.angle * 360 / Math.PI + 4) : 130;
      // In a tight close-up the whole tile goes to the subject.
      let aim = null;
      if (focus?.tight && h.shadow !== 'static' && h.shadow !== 'down') {
        const dist = p.distanceTo(focus.center), need = 2 * Math.asin(Math.min(1, focus.radius * 1.6 / Math.max(dist, 1e-3))) * 180 / Math.PI;
        if (dist > focus.radius * 1.5 && need < fov * 0.8 && (L.cube || _c.subVectors(focus.center, p).normalize().dot(d) > Math.cos(fov * Math.PI / 360))) { aim = focus.center; fov = Math.max(need, 8); }
      }
      L.aimed = !!aim; h.shadowCube = L.cube && !aim;
      const key = `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)},${d.x.toFixed(3)},${d.y.toFixed(3)},${d.z.toFixed(3)},${h.range},${h.angle}${aim ? aim.x.toFixed(3) + fov.toFixed(1) : ''}`;
      (aim ? [L.cams[0]] : L.cams).forEach((c, i) => {
        c.fov = fov; c.near = near; c.far = Math.max(near * 2, h.range); c.position.copy(p);
        if (L.cube && !aim) { c.up.fromArray(FACES[i][1]); c.lookAt(_v.fromArray(FACES[i][0]).add(p)); }
        else { if (aim) _c.subVectors(aim, p).normalize(); else if (h.type === 'spot' || h.type === 'area') _c.copy(d); else _c.set(0, -1, 0); c.up.set(0, 1, 0); if (Math.abs(_c.y) > 0.99) c.up.set(0, 0, 1); c.lookAt(_v.copy(p).add(_c)); }
        c.updateMatrixWorld(true); c.updateProjectionMatrix();
        const texel = 2 * Math.tan(fov * Math.PI / 360) / this.localPx;   // world size per metre of distance
        this.writeView(L.first + i, c, this.localTiles[L.slot * 6 + i], texel, near, Math.min(4, Math.max(1.5, 1.5 + h.radius * 10)), aim ? 1 : 0, h.radius);
      });
      if (key !== L.key || this.dirtyAll || h.shadow !== 'static') this.pending.push({ h, L, key, moved: key !== L.key });
    }
  }

  draw(scene, cam, tile) {
    const [x, y, s] = tile; this.rt.viewport.set(x, y, s, s); this.rt.scissor.set(x, y, s, s); this.rt.scissorTest = true;
    this.r.setRenderTarget(this.rt); this.r.render(scene, cam);
  }

  render(scene, { all = false, sunOnly = false } = {}) {
    if (!this.enabled) return;
    const r = this.r, before = r.info.render.drawCalls;
    const prev = { rt: r.getRenderTarget(), ac: r.autoClear, bg: scene.background, bgn: scene.backgroundNode, om: scene.overrideMaterial, fn: r.getRenderObjectFunction(), mw: scene.matrixWorldAutoUpdate, mrt: r.getMRT(), op: r.opaque, tr: r.transparent };
    r.setMRT(null); r.opaque = r.transparent = true; scene.background = null; scene.backgroundNode = null; scene.overrideMaterial = this.mat;
    r.setRenderObjectFunction(this.fn); r.autoClear = false; scene.matrixWorldAutoUpdate = false;
    const todo = sunOnly ? [] : (this.pending || []);
    const full = all || this.dirtyAll || !this.cleared;
    // Local views refresh together; cached 'static' ones survive while only the sun cascades move.
    const redrawLocals = !sunOnly && (full || todo.length > 0);
    if (redrawLocals || (!this.locals.size) || full) {
      this.rt.scissorTest = false; this.rt.viewport.set(0, 0, this.W, this.H); r.setRenderTarget(this.rt); r.clear(false, true, false); this.cleared = true;
      if (sunOnly) for (const L of this.locals.values()) L.key = '';
    } else this.clearSunTiles();
    for (let i = 0; i < (this.sunViews || 0); i++) this.draw(scene, this.cams[i], this.sunTiles[i]);
    if (redrawLocals) for (const [h, L] of this.locals) { L.cams.forEach((c, i) => { if (!L.aimed || !i) this.draw(scene, c, this.localTiles[L.slot * 6 + i]); }); const p = todo.find(t => t.h === h); if (p) L.key = p.key; }
    this.rt.scissorTest = false; this.rt.viewport.set(0, 0, this.W, this.H);
    if (!sunOnly) this.dirtyAll = false; else this.dirtyAll = true;
    r.setRenderObjectFunction(prev.fn); scene.overrideMaterial = prev.om; scene.background = prev.bg; scene.backgroundNode = prev.bgn; scene.matrixWorldAutoUpdate = prev.mw;
    r.autoClear = prev.ac; r.opaque = prev.op; r.transparent = prev.tr; r.setMRT(prev.mrt); r.setRenderTarget(prev.rt);
    this.calls = r.info.render.drawCalls - before;
  }

  // Overwrites the cascade region with far depth so cached local tiles survive.
  clearSunTiles() {
    if (!this.cascades) return;
    if (!this.clearScene) {
      const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthFunc: THREE.AlwaysDepth, depthWrite: true, fog: false });
      const g = new THREE.PlaneGeometry(2, 2); const q = new THREE.Mesh(g, m); q.frustumCulled = false;
      this.clearScene = new THREE.Scene(); this.clearScene.add(q); this.clearCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.position.z = -0.99999;
    }
    this.r.setRenderObjectFunction(null);
    const clear = (w, y, h) => { this.rt.viewport.set(0, y, w, h); this.rt.scissor.set(0, y, w, h); this.rt.scissorTest = true; this.r.setRenderTarget(this.rt); this.r.render(this.clearScene, this.clearCam); };
    clear(this.W, 0, this.sunH - this.insetPx); if (this.inset) clear(this.insetPx, this.sunH - this.insetPx, this.insetPx);
    this.r.setRenderObjectFunction(this.fn);
  }

  invalidate() { this.dirtyAll = true; }
  dispose() { this.rt.dispose(); this.depth.dispose(); this.mat.dispose(); for (const h of this.locals.keys()) h.shadowSlot = -1; this.locals.clear(); }
}

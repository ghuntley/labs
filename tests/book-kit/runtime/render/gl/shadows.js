// Sun cascades and local light shadows packed into one depth atlas. The driving lights never enter
// the scene, so the number of shadows has no effect on shader programs.
import * as THREE from '../../three.gl.js';
import { G, SHADOW_BASE, SHADOW_TEXELS, MAX_CASCADES, MAX_SHADOW_TILES } from './glsl.js';
import { TUNE } from '../tuning.js';
import { clamp } from '../../core/util.js';

function depthTarget(w, h) {
  const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  d.format = THREE.DepthFormat; d.minFilter = d.magFilter = THREE.LinearFilter; d.compareFunction = THREE.LessEqualCompare;
  const rt = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: d, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  rt.texture.name = 'kit:shadows';
  return rt;
}

// Practical split scheme.
export function cascadeSplits(n, near, far, lambda = TUNE.cascadeLambda) {
  const s = [near];
  for (let i = 1; i <= n; i++) { const t = i / n; s.push(lambda * near * Math.pow(far / near, t) + (1 - lambda) * (near + (far - near) * t)); }
  return s;
}
// Smallest sphere around a symmetric frustum slice.
export function sliceSphere(n, f, tanX, tanY) {
  const k = tanX * tanX + tanY * tanY;
  let c = 0.5 * (f + n) * (1 + k);
  if (c > f) c = f;
  return { c, r: Math.sqrt((f - c) * (f - c) + f * f * k) };
}

const FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export function createShadows(renderer, ctx) {
  const S = { atlas: null, cascades: [], slots: [], assigned: new Map(), frame: 0, calls: 0, dirty: true, queue: [] };
  let layout = '', tile = 0, f = null, clearing = null;
  const empty = depthTarget(4, 4), dummy = new THREE.Scene();
  const clearAll = rt => { const p = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.clear(true, true, false); renderer.setRenderTarget(p); };
  clearAll(empty); ctx.U.kitShadowMap.value = empty.depthTexture;

  const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _c = new THREE.Vector3(), _up = new THREE.Vector3(), _o = new THREE.Vector3(), _f = new THREE.Vector3(), _vp = new THREE.Vector4(), _eye = new THREE.Vector3();

  function makeTile(i, rect, ortho) {
    const cam = ortho ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100) : new THREE.PerspectiveCamera(60, 1, TUNE.localShadowNearM, 50);
    const t = { i, rect, cam, matrix: new THREE.Matrix4(), frustum: new THREE.Frustum(), drawn: false, bias: 0, nbias: 0, radius: 1.5 };
    const ext = new THREE.Vector2(S.atlas.width / rect[2], S.atlas.height / rect[2]), vp = new THREE.Vector4(rect[0] / rect[2], rect[1] / rect[2], 1, 1);
    const shadow = { map: S.atlas, mapSize: new THREE.Vector2(rect[2], rect[2]), camera: cam, autoUpdate: true, needsUpdate: true, matrix: t.matrix,
      getFrameExtents: () => ext, getViewportCount: () => 1, getViewport: () => vp, getCamera: () => cam, getFrustum: () => t.frustum,
      updateMatrices() { cam.updateMatrixWorld(); _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); t.frustum.setFromProjectionMatrix(_m); t.matrix.multiplyMatrices(BIAS, _m); } };
    t.light = { shadow, isPointLight: false, name: 'kit:shadow' };
    return t;
  }
  function upload(t) {
    const o = SHADOW_BASE + t.i * SHADOW_TEXELS, W = S.atlas.width, H = S.atlas.height;
    ctx.data.set(t.matrix.elements, o * 4);
    ctx.put(o + 4, t.rect[0] / W, t.rect[1] / H, t.rect[2] / W, t.rect[2] / H);
    ctx.put(o + 5, t.bias, t.nbias, t.radius / t.rect[2], 1.5 / t.rect[2]);
    ctx.dirty = true;
  }

  // Atlas: a 2x2 (or smaller) arrangement of full tiles. Local lights share what the cascades leave.
  S.configure = (feat, { sun = true, cascades = 0, fixed = false, local = 0 } = {}) => {
    f = feat;
    const nc = !f.shadow || !sun ? 0 : fixed ? 1 : Math.min(cascades || f.cascades, f.cascades, MAX_CASCADES);
    const nl = f.shadow ? Math.min(local, f.localShadows) : 0;
    const key = `${f.shadow}:${nc}:${nl > 0}:${fixed}`;
    S.fixed = fixed;
    if (key === layout) return;
    layout = key; S.blocks = null; S.maxLocal = 0; S.cascades = []; S.slots = []; S.assigned.clear(); S.queue = []; S.dirty = true;
    ctx.get(G.SUN)[3] = 0;
    const blocks = nc + (nl ? 1 : 0);
    if (!blocks) { S.atlas?.dispose(); S.atlas = null; ctx.U.kitShadowMap.value = empty.depthTexture; return; }
    let size = f.shadow, cols, rows;
    if (blocks === 1) { cols = 1; rows = 1; } else if (blocks === 2) { cols = 2; rows = 1; } else { cols = blocks > 4 ? 3 : 2; rows = 2; }
    const maxT = renderer.capabilities.maxTextureSize; size = Math.min(size, Math.floor(maxT / cols));
    if (blocks > 4) size = Math.min(size, 1536);
    if (!S.atlas || S.atlas.width !== size * cols || S.atlas.height !== size * rows) { S.atlas?.dispose(); S.atlas = depthTarget(size * cols, size * rows); }
    tile = size; clearAll(S.atlas); ctx.U.kitShadowMap.value = S.atlas.depthTexture;
    const block = k => [(k % cols) * tile, Math.floor(k / cols) * tile, tile];
    for (let i = 0; i < nc; i++) S.cascades.push(makeTile(i, block(i), true));
    if (nl) {
      // Each local block is cut into a 4x4 grid of quarter tiles; hand out in that unit.
      S.free = [];
      for (let b = nc; b < cols * rows; b++) { const [bx, by] = block(b), u = tile / 4; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) S.free.push([bx + x * u, by + y * u, u]); }
      S.blocks = []; for (let b = nc; b < cols * rows; b++) S.blocks.push(block(b));
    }
    S.maxLocal = nl ? f.localShadows : 0;
  };

  function fitCascade(t, center, radius, dir, soft, back) {
    const cam = t.cam, size = t.rect[2];
    radius = Math.ceil(radius * 4) / 4;
    _up.set(0, 1, 0); if (Math.abs(dir.y) > 0.99) _up.set(0, 0, 1);
    _m.lookAt(_o.set(0, 0, 0), _c.copy(dir).negate(), _up); _mi.copy(_m).invert();
    const texel = (2 * radius) / size;
    _c.copy(center).applyMatrix4(_mi);
    _c.x = Math.round(_c.x / texel) * texel; _c.y = Math.round(_c.y / texel) * texel; _c.z = Math.round(_c.z / 4) * 4;
    _c.applyMatrix4(_m);
    const dist = radius + back;
    cam.position.copy(_c).addScaledVector(dir, dist); cam.up.copy(_up); cam.lookAt(_c);
    cam.left = -radius; cam.right = radius; cam.top = radius; cam.bottom = -radius; cam.near = 0.5; cam.far = dist + radius + 4; cam.updateProjectionMatrix();
    t.nbias = texel * TUNE.shadowNormalBiasTexels;
    t.bias = (texel * TUNE.shadowDepthBiasTexels) / (cam.far - cam.near);
    t.radius = clamp((TUNE.shadowPenumbraM * soft) / texel, 1.25, 6);
    t.texel = texel;
  }

  S.updateSun = (camera, dir, { range = 80, soft = 1, bounds = null, force = false } = {}) => {
    S.frame++;
    const n = S.cascades.length; if (!n) return;
    if (S.fixed && bounds) {
      const b = new THREE.Box3(new THREE.Vector3(bounds[0], bounds[1], bounds[2]), new THREE.Vector3(bounds[3], bounds[4], bounds[5])).getBoundingSphere(new THREE.Sphere());
      fitCascade(S.cascades[0], b.center, b.radius * 1.05, dir, soft, 40); S.queue.push(S.cascades[0]); return;
    }
    camera.getWorldPosition(_eye); camera.getWorldDirection(_f);
    const e = camera.projectionMatrix.elements, tanX = (1 + Math.abs(e[8])) / e[0], tanY = (1 + Math.abs(e[9])) / e[5];
    const far = Math.min(range, camera.far), splits = cascadeSplits(n, Math.max(TUNE.cascadeNearM, camera.near), far);
    if (n === 1) splits[1] = Math.min(far, 40);
    for (let i = 0; i < n; i++) {
      const t = S.cascades[i];
      const every = i < 1 || force || S.dirty ? 1 : TUNE.farCascadeEveryFrames * i;
      if (every > 1 && t.drawn && (S.frame + i) % every) continue;
      let s;
      if (camera.isOrthographicCamera) s = { c: (splits[i] + splits[i + 1]) / 2, r: Math.hypot(tanX, tanY, (splits[i + 1] - splits[i]) / 2) };
      else s = sliceSphere(i === 0 ? 0 : splits[i] * 0.9, splits[i + 1], tanX, tanY);
      fitCascade(t, _eye.clone().addScaledVector(_f, s.c), s.r * 1.08, dir, soft, TUNE.shadowBackM);
      S.queue.push(t);
    }
  };

  // Give atlas space to the most important shadowed local lights.
  S.assign = (lights, eye, force = false) => {
    if (!S.maxLocal || !S.atlas || !S.blocks) { S.assigned.clear(); return; }
    const cands = lights.filter(l => l.shadow && !l.baked && l.power > 0 && !l.isFlash);
    const score = l => (l.score || l.power) * (S.assigned.has(l) ? 1.5 : 1) * (l.shadow === 'static' ? 1 : 1.1);
    cands.sort((a, b) => score(b) - score(a));
    const pick = []; let cubes = 0, units = 0; const cap = S.blocks.length * 16;
    for (const l of cands) {
      if (pick.length >= S.maxLocal) break;
      const cube = (l.type === 'point' || l.type === 'tube') && l.shadow !== 'down';
      if (cube && cubes >= f.cubeShadows && f.cubeShadows > 0) continue;
      const realCube = cube && f.cubeShadows > 0, need = realCube ? 6 : 1;
      if (units + need > cap) continue;
      units += need; if (realCube) cubes++; pick.push({ l, cube: realCube });
    }
    const sig = pick.map(p => p.l.uid + (p.cube ? 'c' : 's')).sort().join();
    if (sig !== S.sig || S.dirty) {
      S.sig = sig; S.assigned.clear();
      // largest first: use half tiles when everything fits
      const big = units * 4 <= cap, per = big ? 2 : 1;
      const spots = [];
      for (const [bx, by] of S.blocks) { const u = (tile / 4) * per, k = 4 / per; for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) spots.push([bx + x * u, by + y * u, u]); }
      if (pick.length === 1 && !pick[0].cube) spots[0] = S.blocks[0];
      let ti = MAX_CASCADES, si = 0;
      for (const p of pick.sort((a, b) => a.l.uid - b.l.uid)) {
        const cnt = p.cube ? 6 : 1; if (ti + cnt > MAX_SHADOW_TILES) break;
        const tiles = []; for (let k = 0; k < cnt; k++) tiles.push(makeTile(ti + k, spots[si++], false));
        S.assigned.set(p.l, { tile: ti, cube: p.cube, tiles, key: '' }); ti += cnt;
      }
    }
    for (const [l, a] of S.assigned) {
      const key = `${l.world.x},${l.world.y},${l.world.z},${l.worldDir.x},${l.worldDir.y},${l.worldDir.z},${l.range},${l.angle}`;
      if (l.shadow === 'static' && a.key === key && !force) continue;
      a.key = key;
      a.tiles.forEach((t, k) => {
        const cam = t.cam; let fov;
        cam.position.copy(l.world);
        if (a.cube) { _c.fromArray(FACES[k][0]); cam.up.fromArray(FACES[k][1]); fov = 96; }
        else {
          if (l.type === 'spot') { _c.copy(l.worldDir); fov = Math.min(150, (l.angle * 360) / Math.PI + 4); }
          else if (l.type === 'area') { _c.copy(l.worldDir); fov = 130; }
          else { _c.set(0, -1, 0); fov = 130; }
          cam.up.set(0, 1, 0); if (Math.abs(_c.y) > 0.99) cam.up.set(0, 0, 1);
        }
        cam.lookAt(_f.copy(l.world).add(_c));
        cam.fov = fov; cam.near = Math.max(TUNE.localShadowNearM, Math.min(l.radius, 0.3)); cam.far = l.range; cam.updateProjectionMatrix();
        const texelAt1 = (2 * Math.tan((fov * Math.PI) / 360)) / t.rect[2];
        t.nbias = texelAt1 * 2.0; t.bias = 0.0004 * (0.1 / cam.near) * 0.5 + 0.00005;
        t.radius = clamp(1.5 + l.radius * 10, 1.5, 4);
        S.queue.push(t);
      });
    }
  };
  S.of = l => S.assigned.get(l) || null;

  S.render = (scene, camera) => {
    S.calls = 0;
    if (!S.queue.length || !S.atlas) { S.queue = []; return; }
    const sm = renderer.shadowMap, en = sm.enabled, au = sm.autoUpdate, ty = sm.type, clear = renderer.clear, stock = sm.render;
    const before = renderer.info.render.calls;
    renderer.clear = function () {
      if (!clearing) return clear.apply(this, arguments);
      const st = renderer.state; _vp.set(clearing[0], clearing[1], clearing[2], clearing[2]);
      st.setScissorTest(true); st.scissor(_vp); st.buffers.depth.setMask(true);
      clear.call(this, false, true, false); st.setScissorTest(false);
    };
    sm.enabled = true; sm.autoUpdate = true; sm.type = THREE.PCFShadowMap;
    ctx.inShadow = true;
    try {
      // three.js only draws shadow casters from inside a render call
      sm.render = function () { for (const t of S.queue) { clearing = t.rect; stock.call(sm, [t.light], scene, camera); upload(t); t.drawn = true; } clearing = null; };
      const prev = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(empty);
      try { renderer.render(dummy, camera); } finally { renderer.setRenderTarget(prev); renderer.autoClear = ac; }
    } finally { sm.render = stock; clearing = null; ctx.inShadow = false; renderer.clear = clear; sm.enabled = en; sm.autoUpdate = au; sm.type = ty; }
    S.queue = []; S.dirty = false;
    S.calls = renderer.info.render.calls - before;
    ctx.get(G.SUN)[3] = S.cascades.every(t => t.drawn) ? S.cascades.length : 0;
  };
  S.invalidate = () => { S.dirty = true; };
  S.reset = () => { S.atlas = null; layout = ''; S.cascades = []; S.assigned.clear(); S.blocks = null; clearAll(empty); ctx.U.kitShadowMap.value = empty.depthTexture; };
  S.bytes = () => (S.atlas ? S.atlas.width * S.atlas.height * 5 : 0);
  S.dispose = () => { S.atlas?.dispose(); empty.dispose(); };
  return S;
}

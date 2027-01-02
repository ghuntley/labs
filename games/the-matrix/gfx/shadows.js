// Sun cascades and shadow-casting spots, all packed into one depth atlas. The lights that drive
// the atlas never enter the scene, so which shadows a set uses has no effect on shader programs.
import * as THREE from '../vendor/three.module.min.js';
import { G, SH_TILES, SH_STRIDE, SH_SPOT0, SH_FACE } from './shaders.js';

const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _c = new THREE.Vector3(), _f = new THREE.Vector3(), _up = new THREE.Vector3(), _o = new THREE.Vector3(), _sph = new THREE.Sphere(), _vp = new THREE.Vector4();

function depthTarget(w, h) {
  const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  d.minFilter = d.magFilter = THREE.LinearFilter; d.compareFunction = THREE.LessEqualCompare;
  const rt = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: d, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  rt.texture.name = 'mx:shadowAtlas';
  return rt;
}

export function createShadows(R, globals) {
  const r3 = R.renderer; let sm, stock;
  const data = globals.U.mxSh.value;
  const empty = depthTarget(4, 4);
  let atlas = null, tile = 0, layoutKey = '', pending = [], clearing = null, cfg = null;
  // Stands in for the scene when a tile takes only some casters.
  const only = new THREE.Group();
  const sides = [];

  const S = {
    sun: [], spots: [], dir: new THREE.Vector3(0.4, 0.8, 0.3).normalize(), color: new THREE.Color(), intensity: 0,
    bounds: null, fixed: false, range: 80, soft: 1, strength: 1, shadowed: new Map(), frame: 0, ready: false,
    get texture() { return (atlas || empty).depthTexture; },
  };

  const bindEmpty = () => {
    r3.setRenderTarget(empty); r3.clear(true, true, false); r3.setRenderTarget(null);
    globals.U.mxShadow.value = empty.depthTexture;
  };
  bindEmpty();

  // three.js clears the whole target per light; limit that to the tile being drawn.
  const clear = r3.clear;
  r3.clear = function (...a) {
    if (!clearing) return clear.apply(this, a);
    const st = r3.state; _vp.set(clearing[0], clearing[1], clearing[2], clearing[2]);
    st.setScissorTest(true); st.scissor(_vp); st.buffers.depth.setMask(true);
    clear.call(this, false, true, false);
    st.setScissorTest(false);
  };
  // three.js builds a new shadow map object when a lost context comes back.
  function wrap() { sm = r3.shadowMap; stock = sm.render; sm.render = render; }
  function render(lights, scene, camera) {
    if (pending.length && scene === R.scene && atlas) {
      const list = pending; pending = [];
      const auto = sm.autoUpdate, en = sm.enabled; sm.autoUpdate = true; sm.enabled = true;
      // These may be drawn from inside the mirrored pass; what that pass leaves out still casts.
      const resume = S.suspend?.();
      try {
        for (const t of list) {
          if (t.casters) { drawFace(t, camera); continue; }
          clearing = t.rect; t.light.shadow.needsUpdate = true;
          try { S.figures?.shadow(t); stock.call(sm, [t.light], scene, camera); } finally { clearing = null; S.figures?.end(); }
          upload(t);
        }
      } finally { resume?.(); }
      sm.autoUpdate = auto; sm.enabled = en;
      S.ready = true;
      globals.get(G.SUN)[3] = S.sun.every(t => t.drawn) ? S.sun.length : 0;
    }
    return stock.call(this, lights, scene, camera);
  }
  wrap();

  // Close-ups want the surfaces facing the light, so that a nose shadow starts at the nose.
  function drawFace(t, camera) {
    clearing = t.rect; t.light.shadow.needsUpdate = true;
    only.children = t.casters;
    for (const r of t.casters) r.traverseVisible(o => {
      const m = o.isMesh && o.castShadow && !Array.isArray(o.material) ? o.material : null;
      if (m && m.shadowSide == null) { m.shadowSide = m.side; sides.push(m); }
    });
    try { stock.call(sm, [t.light], only, camera); }
    finally { clearing = null; only.children = []; for (const m of sides) m.shadowSide = null; sides.length = 0; }
    upload(t);
  }

  function makeTile(i, light, rect) {
    const sh = light.shadow;
    sh.mapSize.set(rect[2], rect[2]); sh.map = atlas; sh.autoUpdate = false;
    const ext = new THREE.Vector2(atlas.width / rect[2], atlas.height / rect[2]);
    const vp = new THREE.Vector4(rect[0] / rect[2], rect[1] / rect[2], 1, 1);
    sh.getFrameExtents = () => ext; sh.getViewport = () => vp;
    return { i, light, rect, shadow: sh, drawn: false, bias: 0, nbias: 0, radius: 1.5, src: null };
  }
  function upload(t) {
    const o = t.i * SH_STRIDE * 4, W = atlas.width, H = atlas.height;
    data.set(t.shadow.matrix.elements, o);
    data[o + 16] = t.rect[0] / W; data[o + 17] = t.rect[1] / H; data[o + 18] = t.rect[2] / W; data[o + 19] = t.rect[2] / H;
    data[o + 20] = t.bias; data[o + 21] = t.nbias; data[o + 22] = t.radius / t.rect[2]; data[o + 23] = 1 / t.rect[2];
    t.drawn = true;
  }

  function ensureAtlas(need) {
    const q = R.q;
    const max = r3.capabilities.maxTextureSize || 4096;
    let size = Math.min(q.shadows, 2048, Math.floor(max / 2));
    let cols = q.cascades > 1 || q.spotShadows ? 2 : 1, rows = q.cascades > 2 || (q.cascades > 1 && q.spotShadows) ? 2 : 1;
    // handhelds allocate only the tiles this set uses
    if (q.handheld) { cols = need > 1 ? 2 : 1; rows = need > 2 ? 2 : 1; }
    // the face shadow gets a strip of its own beside the rest
    const strip = q.faceShadow ? Math.min(q.faceShadow, size) : 0;
    if (strip && size * cols + strip > max) size = Math.floor((max - strip) / cols / 256) * 256;
    const key = `${size}:${cols}:${rows}:${strip}`;
    if (key === layoutKey && atlas) return;
    atlas?.dispose(); atlas = depthTarget(size * cols + strip, size * rows); tile = size; layoutKey = key; S.strip = strip; S.cols = cols; S.rows = rows;
    r3.setRenderTarget(atlas); clear.call(r3, true, true, false); r3.setRenderTarget(null);
    globals.U.mxShadow.value = atlas.depthTexture;
  }
  const cell = k => [(k % 2) * tile, Math.floor(k / 2) * tile, tile];

  Object.assign(S, {
    // Choose how many cascades and spots this set uses. Never touches shader programs.
    configure({ sun = true, cascades = 1, spots = 0, fixed = false, bounds = null, range = 80 } = {}) {
      cfg = { sun, cascades, spots, fixed, bounds, range }; S.face = null;
      const q = R.q; S.fixed = fixed; S.bounds = bounds; S.range = range; S.cascades = cascades;
      S.sun = []; S.spots = []; S.shadowed.clear(); S.on = sun; pending = []; S.ready = false;
      globals.get(G.SUN)[3] = 0;
      if (!q.shadows) { if (atlas) { atlas.dispose(); atlas = null; layoutKey = ''; } globals.U.mxShadow.value = empty.depthTexture; return; }
      const n = !sun ? 0 : fixed ? 1 : Math.min(cascades, q.cascades, 3);
      const ns = Math.min(spots, q.spotShadows, SH_FACE - SH_SPOT0);
      if (!n && !ns) return;
      ensureAtlas(n + (ns ? 1 : 0));
      for (let i = 0; i < n; i++) {
        const l = new THREE.DirectionalLight(); l.name = 'mx:sun' + i; l.castShadow = true;
        S.sun.push(makeTile(i, l, cell(i)));
      }
      // spots share the last cell of the atlas
      const rows = S.rows, last = cell(rows * S.cols - 1), half = tile / 2;
      for (let i = 0; i < ns; i++) {
        const l = new THREE.SpotLight(0xffffff, 1, 20, 0.6, 0.5, 2); l.castShadow = true; l.shadow.camera.near = 0.12;
        const rect = ns === 1 ? last : [last[0] + (i % 2) * half, last[1] + (i >> 1) * half, half];
        S.spots.push(makeTile(SH_SPOT0 + i, l, rect));
      }
    },
    // Make room for shadowed spots added after the set was built.
    reserveSpots(n) {
      const want = Math.min(n, R.q.spotShadows);
      if (want <= S.spots.length || !R.q.shadows) return;
      S.configure({ sun: S.on, cascades: S.cascades ?? 3, spots: want, fixed: S.fixed, bounds: S.bounds, range: S.range });
    },

    setSun(dir, color, intensity, soft = 1, strength = 1) {
      S.dir.copy(dir).normalize(); S.color.copy(color); S.intensity = intensity; S.soft = soft; S.strength = strength;
      const g = globals.get(G.SUN); g[0] = S.dir.x; g[1] = S.dir.y; g[2] = S.dir.z;
      globals.set(G.SUNC, color.r * intensity, color.g * intensity, color.b * intensity, strength);
    },

    fit(t, center, radius, depthBack) {
      const l = t.light, cam = t.shadow.camera, size = t.rect[2];
      _up.set(0, 1, 0); if (Math.abs(S.dir.y) > 0.99) _up.set(0, 0, 1);
      _m.lookAt(_o.set(0, 0, 0), _f.copy(S.dir).negate(), _up); _mi.copy(_m).invert();
      // snap to texels in light space
      const texel = (2 * radius) / size;
      _c.copy(center).applyMatrix4(_mi);
      _c.x = Math.round(_c.x / texel) * texel; _c.y = Math.round(_c.y / texel) * texel;
      _c.applyMatrix4(_m);
      const back = radius + depthBack;
      l.target.position.copy(_c); l.position.copy(_c).addScaledVector(S.dir, back);
      l.updateMatrixWorld(); l.target.updateMatrixWorld();
      cam.up.copy(_up);
      if (cam.right !== radius || cam.far !== back + radius) { cam.left = -radius; cam.right = radius; cam.top = radius; cam.bottom = -radius; cam.near = 0.5; cam.far = back + radius; cam.updateProjectionMatrix(); }
      t.nbias = texel * 1.6;
      t.bias = (texel * 0.8) / (cam.far - cam.near) + 0.00004;
      // penumbra of roughly 2.5 cm * softness, in texels
      t.radius = THREE.MathUtils.clamp((0.025 * S.soft) / texel, 1.2, 5);
      t.texel = texel;
    },

    update(camera, force) {
      S.frame++;
      const n = S.sun.length;
      if (!n || S.intensity <= 0) { if (!n) globals.get(G.SUN)[3] = 0; return; }
      if (S.fixed && S.bounds) {
        const r = S.bounds.getBoundingSphere(_sph);
        S.fit(S.sun[0], r.center, Math.min(r.radius, 60), 30); queue(S.sun[0]);
      } else {
        camera.getWorldDirection(_f); const fwd = _f.clone();
        const radii = n === 1 ? [Math.min(S.range, 22)] : n === 2 ? [8, Math.min(S.range, 45)] : [5.5, 18, S.range];
        for (let i = 0; i < n; i++) {
          const t = S.sun[i], r = radii[i];
          // far cascades refresh less often
          const every = i === 0 || force || R.capture ? 1 : i === 1 ? 2 : 4;
          if (every > 1 && (S.frame + i) % every !== 0 && t.drawn) continue;
          S.fit(t, camera.position.clone().addScaledVector(fwd, r * 0.6), r, 120);
          queue(t);
        }
      }
    },

    // Give pooled shadowed spots to the most important shadow-casting lights.
    assign(lights, camera, time) {
      S.shadowed.clear();
      if (!S.spots.length) return S.shadowed;
      const cands = lights.list.filter(l => l.castShadow && !l.baked && (l.kind === 'spot' || l.castShadow === 'down') && l.visible && l.intensity > 0 && l.parent);
      for (const l of cands) { lights.eval(l, time); l.sscore = (l.intensity * l.equiv * l.priority) / (9 + l.wpos.distanceToSquared(camera.position)) * (S.spots.some(s => s.src === l) ? 1.5 : 1); }
      cands.sort((a, b) => b.sscore - a.sscore);
      const pick = cands.slice(0, S.spots.length);
      for (const s of S.spots) if (!pick.includes(s.src)) s.src = null;
      for (const l of pick) if (!S.spots.some(s => s.src === l)) S.spots.find(s => !s.src).src = l;
      for (const s of S.spots) {
        const l = s.src; if (!l) continue;
        const L = s.light, isSpot = l.kind === 'spot';
        L.distance = l.distance; L.angle = isSpot ? Math.min(l.angle, 1.35) : 1.2;
        L.position.copy(l.wpos);
        if (isSpot) L.target.position.copy(l.wpos).add(l.wdir); else L.target.position.copy(l.wpos).add(_o.set(0, -1, 0.01));
        s.shadow.camera.up.set(0, 1, 0); if (Math.abs(L.target.position.y - L.position.y) > 0.98) s.shadow.camera.up.set(0, 0, 1);
        L.updateMatrixWorld(); L.target.updateMatrixWorld();
        s.bias = 0.0003; s.nbias = 0.004 * Math.tan(L.angle) * (1024 / s.rect[2]); s.radius = THREE.MathUtils.clamp(1.5 + l.radius * 12, 1.5, 4);
        S.shadowed.set(l, s.i);
        queue(s);
      }
      return S.shadowed;
    },
    // Fit the face shadow around `centre` as seen from `from`. Returns its tile index, or -1.
    // casters: roots drawn into it. soft: penumbra radius in metres.
    faceShadow(from, centre, radius, casters, soft = 0.004) {
      if (!R.q.faceShadow || !R.q.shadows || !casters.length) return -1;
      if (!atlas || !S.strip) { const was = atlas; ensureAtlas(1); if (was && cfg) S.configure(cfg); }
      if (!S.face) {
        const l = new THREE.SpotLight(0xffffff, 1, 5, 0.4, 0.5, 2); l.castShadow = true; l.name = 'mx:face';
        S.face = makeTile(SH_FACE, l, [S.cols * tile, 0, S.strip]);
      }
      const t = S.face, L = t.light, d = Math.max(0.3, from.distanceTo(centre));
      L.angle = Math.min(1.3, Math.asin(Math.min(0.95, radius / d)));
      L.distance = d + radius * 1.5;
      const cam = t.shadow.camera, near = Math.max(0.05, d - radius * 1.6);
      if (cam.near !== near) { cam.near = near; cam.updateProjectionMatrix(); }
      L.position.copy(from); L.target.position.copy(centre);
      _f.subVectors(centre, from).normalize();
      if (Math.abs(_f.y) > 0.98) t.shadow.camera.up.set(0, 0, 1); else t.shadow.camera.up.set(0, 1, 0);
      L.updateMatrixWorld(); L.target.updateMatrixWorld();
      const texel = (2 * d * Math.tan(L.angle)) / t.rect[2], n = t.shadow.camera.near, f = L.distance;
      // depth per metre at the subject
      const dz = (n * f) / ((f - n) * d * d);
      t.bias = dz * texel * 1.5; t.nbias = texel * 1.5 + 0.0006;
      t.radius = THREE.MathUtils.clamp(soft / texel, 1.5, 14);
      t.casters = casters; t.texel = texel; S.faceUsed = true;
      queue(t);
      return SH_FACE;
    },
    queued: () => pending.length > 0,
    // Draw queued tiles now, outside a scene render.
    flush(camera) {
      if (!pending.length) return;
      R.scene.updateMatrixWorld();
      sm.render([], R.scene, camera);
    },
    reset() { wrap(); S.face = null; atlas = null; layoutKey = ''; pending = []; S.sun = []; S.spots = []; S.shadowed.clear(); bindEmpty(); },
    dispose() { atlas?.dispose(); empty.dispose(); },
  });
  function queue(t) { if (!pending.includes(t)) pending.push(t); }
  return S;
}

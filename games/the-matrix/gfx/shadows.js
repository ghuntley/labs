// Sun with stabilised cascades, plus a small pool of shadow-casting spot lights.
import * as THREE from '../vendor/three.module.min.js';
import { G } from './shaders.js';

const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _c = new THREE.Vector3(), _f = new THREE.Vector3(), _up = new THREE.Vector3(), _o = new THREE.Vector3();

export function createShadows(R, globals) {
  const group = new THREE.Group(); group.name = 'mx:shadows';
  const S = {
    group, sun: [], spots: [], dir: new THREE.Vector3(0.4, 0.8, 0.3).normalize(), color: new THREE.Color(), intensity: 0,
    bounds: null, fixed: false, range: 80, soft: 1, strength: 1, shadowed: new Set(), frame: 0, depth: 200,

    // (Re)build the light rig. Called between sets so programs compile once.
    configure({ sun = true, cascades = 1, spots = 0, fixed = false, bounds = null, range = 80 } = {}) {
      for (const l of [...S.sun, ...S.spots]) { l.shadow?.map?.dispose(); l.shadow && (l.shadow.map = null); l.dispose?.(); }
      group.clear(); S.sun = []; S.spots = []; S.shadowed.clear();
      const q = R.q; S.fixed = fixed; S.bounds = bounds; S.range = range;
      const n = !sun ? 0 : q.shadows ? Math.max(1, fixed ? 1 : Math.min(cascades, q.cascades)) : 1;
      for (let i = 0; i < n; i++) {
        const l = new THREE.DirectionalLight(0xffffff, 0);
        l.name = 'mx:sun' + i; l.castShadow = q.shadows > 0;
        const size = i === 0 ? q.shadows : Math.min(q.shadows, 2048) >> (q.shadows > 2048 || i > 1 ? 1 : 0);
        if (q.shadows) l.shadow.mapSize.set(size, size);
        l.shadow.autoUpdate = true;
        group.add(l, l.target); S.sun.push(l);
      }
      for (let i = 0; i < Math.min(spots, q.spotShadows); i++) {
        const l = new THREE.SpotLight(0xffffff, 0, 20, 0.6, 0.5, 2);
        l.castShadow = true; const size = q.detail >= 4 ? 2048 : 1024; l.shadow.mapSize.set(size, size);
        l.shadow.bias = -0.0004; l.shadow.normalBias = 0.03; l.shadow.camera.near = 0.15; l.shadow.radius = 2;
        l.userData.src = null; group.add(l, l.target); S.spots.push(l);
      }
      globals.get(G.SUN)[3] = n;
    },

    setSun(dir, color, intensity, soft = 1, strength = 1) {
      S.dir.copy(dir).normalize(); S.color.copy(color); S.intensity = intensity; S.soft = soft; S.strength = strength;
      S.sun.forEach((l, i) => { l.color.copy(color); l.intensity = i === 0 ? intensity : 0; l.shadow.intensity = strength; });
      globals.set(G.SUN, S.dir.x, S.dir.y, S.dir.z, S.sun.length);
    },

    fit(l, center, radius, depthBack) {
      const cam = l.shadow.camera, size = l.shadow.mapSize.x;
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
      l.shadow.normalBias = texel * 1.5;
      l.shadow.bias = -(texel * 0.6) / (cam.far - cam.near) - 0.00005;
      // penumbra of roughly 2 cm * softness, in texels
      l.shadow.radius = THREE.MathUtils.clamp((0.025 * S.soft) / texel, 1.0, 6);
    },

    update(camera, force) {
      S.frame++;
      const n = S.sun.length;
      if (n) {
        if (!S.sun[0].castShadow) { S.sun[0].position.copy(S.dir); S.sun[0].target.position.set(0, 0, 0); }
        else if (S.fixed && S.bounds) {
          const r = S.bounds.getBoundingSphere(new THREE.Sphere());
          S.fit(S.sun[0], r.center, Math.min(r.radius, 60), 30);
          globals.set(G.CASC, S.sun[0].shadow.camera.far, 0, 0, 0);
        } else {
          camera.getWorldDirection(_f); const fwd = _f.clone();
          const radii = n === 1 ? [Math.min(S.range, 22)] : n === 2 ? [9, Math.min(S.range, 45)] : [6, 20, S.range];
          for (let i = 0; i < n; i++) {
            const l = S.sun[i], r = radii[i];
            // far cascades refresh less often
            const every = i === 0 || force || R.capture ? 1 : i === 1 ? 2 : 4;
            l.shadow.autoUpdate = false;
            if (every > 1 && (S.frame + i) % every !== 0 && l.shadow.map) continue;
            const c = camera.position.clone().addScaledVector(fwd, r * 0.6);
            S.fit(l, c, r, 120);
            l.shadow.needsUpdate = true;
          }
          globals.set(G.CASC, S.sun[0].shadow.camera.far * 0.25, 0, 0, 0);
        }
      }
    },

    // Give pooled shadowed spots to the most important shadow-casting lights.
    assign(lights, camera, time) {
      S.shadowed.clear();
      if (!S.spots.length) return S.shadowed;
      const cands = lights.list.filter(l => l.castShadow && !l.baked && (l.kind === 'spot' || l.castShadow === 'down') && l.visible && l.intensity > 0 && l.parent);
      for (const l of cands) { lights.eval(l, time); l.sscore = (l.intensity * l.priority) / (9 + l.wpos.distanceToSquared(camera.position)) * (S.spots.some(s => s.userData.src === l) ? 1.5 : 1); }
      cands.sort((a, b) => b.sscore - a.sscore);
      const pick = cands.slice(0, S.spots.length);
      for (const s of S.spots) if (!pick.includes(s.userData.src)) s.userData.src = null;
      for (const l of pick) if (!S.spots.some(s => s.userData.src === l)) S.spots.find(s => !s.userData.src).userData.src = l;
      for (const s of S.spots) {
        const l = s.userData.src;
        if (!l) { s.intensity = 0; s.shadow.autoUpdate = false; continue; }
        s.shadow.autoUpdate = true; S.shadowed.add(l);
        s.color.copy(l.power); s.intensity = 1; s.distance = l.distance;
        const isSpot = l.kind === 'spot';
        s.angle = isSpot ? Math.min(l.angle, 1.4) : 1.2; s.penumbra = isSpot ? l.penumbra : 0.6;
        s.position.copy(l.wpos);
        if (isSpot) s.target.position.copy(l.wpos).add(l.wdir); else s.target.position.copy(l.wpos).add(_o.set(0, -1, 0.01));
        s.updateMatrixWorld(); s.target.updateMatrixWorld();
      }
      return S.shadowed;
    },
  };
  return S;
}

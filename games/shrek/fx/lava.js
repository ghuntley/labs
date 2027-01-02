// Lava: a slow crusted flow with glowing cracks, bubbling bursts, embers and light from below.
import * as THREE from '../vendor/three.module.min.js';
import { regionBox, regionDist, polyDist } from '../nature/field.js';
import { clamp, spline } from '../engine/math.js';
import { ember, plume, spatter } from './kit.js';
import { TUNE } from './tune.js';

const tex = { value: null };
let loading = null;
export function loadLava(R) {
  if (!tex.value) { const t = new THREE.DataTexture(new Uint8Array([140, 120, 120, 255]), 1, 1); t.needsUpdate = true; tex.value = t; }
  return (loading ||= Promise.resolve(R.assets?.texture('assets/fx/lava.webp', { repeat: true, aniso: 8 })).then(t => { if (t) tex.value = t; }).catch(e => console.warn('lava', e)));
}

const FRAG_HEAD = `uniform sampler2D lTex; uniform vec4 lA, lB; uniform vec3 lTint; uniform vec4 lBurst[4]; varying vec4 vL;
vec3 lRamp(float h){
  h = clamp(h, 0., 1.3);
  vec3 c = mix(vec3(.08, .006, 0.), vec3(.4, .045, 0.), smoothstep(0., .35, h));
  c = mix(c, vec3(1., .14, 0.), smoothstep(.3, .7, h));
  c = mix(c, vec3(2.2, .45, 0.), smoothstep(.65, 1., h));
  return mix(c, vec3(3.2, 1.1, .04), smoothstep(.95, 1.3, h));
}`;

export function createLava(R, F, K, o = {}) {
  loadLava(R);
  const lvl = R.q.level, world = F.world, T = world?.terrain;
  const y0 = o.y ?? (o.path?.[0]?.length === 3 ? o.path[0][1] : 0);
  const b = world?.bounds || [-50, 0, -50, 50, 0, 50];
  const box = regionBox(o, [b[0], b[2], b[3], b[5]]);
  const W = box[2] - box[0], D = box[3] - box[1], size = Math.max(W, D);
  const scale = o.scale ?? clamp(size / 60, .35, 1.6);

  // geometry with per-vertex shore distance and flow coordinates
  const pos = [], al = [], idx = [];
  let len = 0, P3 = null;
  if (o.path) {
    P3 = o.path.map(p => [p[0], p.length === 3 ? p[1] : y0, p[p.length - 1]]);
    for (let i = 1; i < P3.length; i++) len += Math.hypot(P3[i][0] - P3[i - 1][0], P3[i][1] - P3[i - 1][1], P3[i][2] - P3[i - 1][2]);
    const n = clamp(Math.ceil(len / 1.5), 4, 400), m = 6, w = (o.width || 6) / 2;
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = spline(P3, t), a = spline(P3, Math.max(0, t - .5 / n)), e = spline(P3, Math.min(1, t + .5 / n));
      let dx = e[0] - a[0], dz = e[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      for (let j = 0; j <= m; j++) {
        const s = j / m * 2 - 1, x = c[0] - dz * s * w, z = c[2] + dx * s * w;
        pos.push(x, c[1] + (1 - s * s) * .1 * w * .3, z); al.push(s * w, t * len, (1 - Math.abs(s)) * w, 0);
        if (i < n && j < m) { const k = i * (m + 1) + j, k2 = k + m + 1; idx.push(k, k + 1, k2, k + 1, k2 + 1, k2); }
      }
    }
  } else {
    const lim = [8, 24, 48, 80, 96][lvl], cs = Math.max(size / lim, .25), nx = Math.max(1, Math.ceil(W / cs)), nz = Math.max(1, Math.ceil(D / cs));
    const shaped = !o.area && regionBox(o, null), shore = Math.min(6, Math.min(W, D) * .25);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      let x = box[0] + W * i / nx, z = box[1] + D * j / nz;
      const rd = shaped ? -regionDist(o, x, z) : Math.min(x - box[0], box[2] - x, z - box[1], box[3] - z);
      let s = shaped || o.rim ? rd : 1e3;
      if (T) s = Math.min(s, (y0 - T.height(x, z)) * 3);
      pos.push(x, y0, z); al.push(x, z, Math.min(s, shore * 4), 0);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i, k2 = k + nx + 1;
      if ([k, k + 1, k2, k2 + 1].every(c => al[c * 4 + 2] < -cs)) continue;
      idx.push(k, k2, k + 1, k + 1, k2, k2 + 1);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(al, 4));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  if (!P3) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }

  const flow = o.flow || (P3 ? [0, 1.2] : [.25, .1]);
  const bursts = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -99, 0));
  const crust = o.crust ?? TUNE.lavaCrust, glowK = (o.glow ?? 1) * TUNE.lavaGlow;
  const uni = {
    lTex: tex, lA: { value: new THREE.Vector4(1 / (20 * scale), glowK, crust, Math.min(5, Math.min(W, D) * .2) * (o.rim === false ? 0 : 1)) },
    lB: { value: new THREE.Vector4(flow[0], flow[1], lvl >= 2 ? .08 * scale : 0, 0) }, lTint: { value: new THREE.Color(o.color ?? 0xffffff) }, lBurst: { value: bursts },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: .85, metalness: 0, side: P3 ? THREE.DoubleSide : THREE.FrontSide });
  R.shade?.(mat, 'lava' + (lvl >= 2 ? 1 : 0), sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aL; varying vec4 vL; uniform vec4 lB;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = aL; transformed.y += (sin(position.x * .35 + gSun.w * .6) + sin(position.z * .27 - gSun.w * .45)) * lB.z * smoothstep(0., 4., aL.z);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
      .replace('#include <map_fragment>', `
        float lt = gSun.w; vec2 lq = vL.xy * lA.x, lf = lB.xy * lA.x * lt;
        float lshore = lA.w > 0. ? 1. - smoothstep(0., lA.w, vL.z) : 0.;
        if (vL.z < -1.5) discard;
        vec4 lw = texture2D(gNoise, lq * .23 + lf * .3);
        vec2 lwarp = (lw.rg - .5) * .35;
        float macro = texture2D(gNoise, lq * .11 - lf * .2 + .37).r;
        vec3 t1 = texture2D(lTex, lq - lf + lwarp).rgb;
        float heat = t1.r, plate = t1.g, rel = t1.b;
        ${lvl >= 2 ? `vec3 t2 = texture2D(lTex, lq * 2.3 - lf * 3.1 - lwarp * 1.5 + .5).rgb;
        heat = heat * .75 + t2.r * .35; plate = min(plate, t2.g * 1.3 + .12); rel = rel * .7 + t2.b * .3;` : ''}
        float burst = 0.;
        for (int i = 0; i < 4; i++) { vec4 B = lBurst[i]; float age = lt - B.z; if (age < 0. || age > 3.) continue; float d = length(gWP.xz - B.xy) / B.w; burst += exp(-d * d * 2.) * (1. - age / 3.); }
        float cover = lA.z + (.5 - macro) * 1.3 + lshore * .6 - burst;
        float crustK = smoothstep(1. - cover - .2, 1. - cover + .4, t1.g);
        // molten skin: deep red with bright seams where plates pull apart
        float zone = smoothstep(.42, .62, macro);
        float seam = (1. - smoothstep(0., .2, plate)) * zone;
        float h = .3 + heat * (.45 + .3 * zone) + seam * .55 + (macro - .5) * .5 + burst * .5;
        h *= .92 + .08 * sin(lt * .8 + macro * 12.);
        float edgeGlow = (1. - smoothstep(0., .3, plate - (1. - cover))) * crustK;
        diffuseColor.rgb = mix(vec3(.05, .01, 0.), vec3(.045, .035, .032) * (.5 + rel), crustK);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.7, .95, crustK);')
      .replace('#include <normal_fragment_maps>', lvl >= 2 ? `{
        float hh = (rel * .6 + crustK * .5) * .12 / (lA.x * 14.);
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        vec3 gr = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2); normal = normalize(abs(det) * normal - gr); }` : '')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = lRamp(h * (1. - crustK * .6) + edgeGlow * .2) * (1. - crustK * .5) * lA.y * lTint;');
  }, uni);
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'lava'; mesh.userData.noGi = true; mesh.receiveShadow = false;
  F.root.add(mesh);

  // underlight
  const big = Math.min(W, D) > 12 || P3;
  const under = o.under !== false && (big || o.under) ? (Array.isArray(o.under) ? o.under : [.9, .16, .02, 10]) : null;
  if (under) { R.underY = y0; R.underGlow = under; R.underAt = P3 ? null : [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, Math.max(W, D) / 2]; R.underBox = box; }

  // a random open point near the camera
  const cam = R.camera.position;
  function spot(reach = 45) {
    for (let i = 0; i < 8; i++) {
      let x, y = y0, z;
      if (P3) {
        const r = polyDist(P3, cam.x, cam.z), s = clamp(r.s + K.rr(-reach, reach), 0, len), c = spline(P3, s / len), w = (o.width || 6) * .3;
        x = c[0] + K.rr(-w, w); y = c[1]; z = c[2] + K.rr(-w, w);
      } else {
        const cx = clamp(cam.x, box[0], box[2]), cz = clamp(cam.z, box[1], box[3]);
        x = clamp(cx + K.rr(-reach, reach), box[0], box[2]); z = clamp(cz + K.rr(-reach, reach), box[1], box[3]);
        if (size < reach * 2) { x = K.rr(box[0], box[2]); z = K.rr(box[1], box[3]); }
        if (regionDist(o, x, z) > -Math.min(1, size * .1)) continue;
        if (T && T.height(x, z) > y0 - .1) continue;
      }
      return [x, y, z];
    }
    return null;
  }

  const lamps = [];
  // wide bodies light their surroundings through the underlight; lamps would shine through floors above them
  if (o.light !== false && TUNE.on.lights && !(under && !P3 && size > 60 && o.light !== true)) {
    const n = P3 ? clamp(Math.round(len / 15), 1, 6) : clamp(Math.round(W * D / 300), 1, 6);
    for (let i = 0; i < n; i++) {
      let p;
      if (P3) p = spline(P3, (i + .5) / n);
      else { const a = i * 2.4, q = n === 1 ? 0 : .3; p = [(box[0] + box[2]) / 2 + Math.cos(a) * W * q, y0, (box[1] + box[3]) / 2 + Math.sin(a) * D * q]; }
      const r = clamp(size / Math.sqrt(n), 8, 40);
      lamps.push(R.addLight({ pos: [p[0], p[1] + Math.min(4, r * .2), p[2]], color: o.color ?? '#ff5a18', intensity: (o.intensity ?? 1) * r * r * .06, range: r * 1.6, flicker: .25, halo: .6, glow: true }));
    }
  }
  const hz = lvl >= 2 ? F.hazeHandle(6) : null;

  let acc = 0, sacc = 0, bacc = .5, bi = 0;
  const S = clamp(scale, .5, 1.5) * (o.fxScale ?? 1), dens = o.fx === false ? 0 : (o.rate ?? 1) * Math.max(.3, K.q);
  const H = {
    object: mesh, y: y0,
    set(p = {}) {
      if (p.y !== undefined) { mesh.position.y = p.y - y0; H.y = p.y; if (under) R.underY = p.y; }
      if (p.glow !== undefined) uni.lA.value.y = p.glow * TUNE.lavaGlow;
      if (p.crust !== undefined) uni.lA.value.z = p.crust;
      if (p.flow) { uni.lB.value.x = p.flow[0]; uni.lB.value.y = p.flow[1]; }
      return H;
    },
    burst(p, k = 1) {
      p ||= spot(); if (!p) return;
      const y = p[1] + mesh.position.y; bursts[bi].set(p[0], p[2], R.time, 3 * S * k); bi = (bi + 1) % 4;
      K.keep = true; spatter(K, p[0], y, p[2], S * k * 1.3); K.keep = false;
    },
    levelAt(x, z) { if (P3) { const r = polyDist(P3, x, z); return r.d < (o.width || 6) / 2 ? spline(P3, clamp(r.s / len))[1] + mesh.position.y : null; } return regionDist(o, x, z) <= 0 ? H.y : null; },
    update(dt) {
      if (!dens || !mesh.visible) return;
      const dx = Math.max(box[0] - cam.x, 0, cam.x - box[2]), dz = Math.max(box[1] - cam.z, 0, cam.z - box[3]);
      if (Math.hypot(dx, dz) > 150) return;
      const reach = 40 + Math.max(0, cam.y - H.y), area = clamp(W * D / 600, .25, 1.5), dy = mesh.position.y;
      K.keep = true;
      for (acc += dt * 16 * dens * area; acc >= 1; acc--) { const p = spot(reach); if (p) ember(K, p[0], p[1] + dy, p[2], 3 * S, 3, 4); }
      for (sacc += dt * 1.6 * dens * area; sacc >= 1; sacc--) { const p = spot(reach * 1.5); if (p) { const m = plume(K, p[0], p[1] + dy + 1, p[2], 3.5 * S, '#4a3c3c', .14, 2, 8); m.r = .5; m.g = .25; m.b = .2; m.r1 = .3; m.g1 = .25; m.b1 = .27; } }
      if ((bacc -= dt * dens * area) <= 0) { bacc = K.rr(.6, 2); K.keep = false; H.burst(spot(reach), K.rr(.6, 1.4)); }
      K.keep = false;
      if (hz) { const f = R.camera.getWorldDirection(tmp); hz.set([clamp(cam.x + f.x * 20, box[0], box[2]), H.y + 3, clamp(cam.z + f.z * 20, box[1], box[3])], Math.min(12, size * .4)); }
    },
    remove() {
      if (!mesh.parent) return;
      mesh.removeFromParent(); g.dispose(); mat.dispose(); lamps.forEach(l => l.remove()); hz?.remove();
      if (under && R.underGlow === under) { R.underGlow = null; R.underY = undefined; R.underAt = null; }
      F.drop(H);
    },
  };
  return H;
}
const tmp = new THREE.Vector3();

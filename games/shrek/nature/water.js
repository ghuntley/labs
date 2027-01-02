// Water surfaces: swamp, pond, stream, river, puddle, mud and waterfall.
import * as THREE from '../vendor/three.module.min.js';
import { U, NOISE_GLSL, UNIFORMS_GLSL, FOG_GLSL } from '../gfx/shared.js';
import { spline, clamp } from '../engine/math.js';
import { regionBox, regionDist, waterLevel } from './field.js';
import { TUNE } from './tune.js';

// shallow, deep, clarity (m to mostly opaque), waves, scale, speed, foam, scum, reflect
export const WATERS = {
  swamp: { shallow: '#4a4a22', deep: '#141a0c', clarity: .7, waves: .12, scale: .16, speed: .15, foam: 0, scum: .6, scumCol: '#6a7a24', refl: 1, rough: .06 },
  pond: { shallow: '#5a6a48', deep: '#16281e', clarity: 1.4, waves: .16, scale: .2, speed: .25, foam: .1, scum: .12, scumCol: '#5a7028', refl: 1, rough: .05 },
  stream: { shallow: '#7a9a80', deep: '#1e4a44', clarity: 1.6, waves: .45, scale: .45, speed: 1.4, foam: .7, scum: 0, refl: .8, rough: .08, caustics: 1, flow: 1 },
  river: { shallow: '#5a8070', deep: '#14343a', clarity: 2.4, waves: .4, scale: .22, speed: 1.6, foam: .5, scum: 0, refl: .9, rough: .08, caustics: .7, flow: 1 },
  puddle: { shallow: '#6a5a44', deep: '#3a3024', clarity: .25, waves: .05, scale: .6, speed: .2, foam: 0, scum: 0, refl: 1, rough: .04 },
  mud: { shallow: '#4a3620', deep: '#2e2012', clarity: .05, waves: .5, scale: .35, speed: .03, foam: 0, scum: 0, refl: .35, rough: .22, mud: 1 },
};

const MAXR = TUNE.maxRipples;

export function createWater(R) {
  const rip = { value: Array.from({ length: MAXR }, () => new THREE.Vector4(0, 0, -99, 0)) };
  let ri = 0, tex = null, bodies = [];
  const load = () => (tex ||= Promise.all([R.assets.texture('assets/nature/water_n.webp', { repeat: true }), R.assets.texture('assets/nature/scum.webp', { repeat: true })]));
  let T = [U.gNoise.value, U.gNoise.value];
  const ready = () => load().then(t => { T = t; for (const b of bodies) if (b.uni) { b.uni.wN.value = t[0]; b.uni.wS.value = t[1]; } }).catch(e => console.warn('water', e));

  function ripple(pos, k = 1) {
    if (!TUNE.on.ripples || !pos) return;
    const x = pos.x ?? pos[0], z = pos.z ?? pos[pos.length === 2 ? 1 : 2];
    rip.value[ri] = rip.value[ri].set(x, z, R.time, clamp(k, .1, 4)); ri = (ri + 1) % MAXR;
  }

  function material(spec, W) {
    const lvl = R.q.level, flow = !!spec.path;
    const uni = {
      wN: { value: T[0] }, wS: { value: T[1] }, wRip: rip,
      wA: { value: new THREE.Color(spec.shallow || spec.color || W.shallow) }, wB: { value: new THREE.Color(spec.deep || spec.color || W.deep) }, wC: { value: new THREE.Color(spec.scumColor || W.scumCol || '#5a7028') },
      wK: { value: new THREE.Vector4(spec.clarity ?? W.clarity, spec.waves ?? W.waves, W.scale * (spec.scale || 1), spec.speed ?? W.speed) },
      wF: { value: new THREE.Vector4(spec.foam ?? W.foam, spec.scum ?? W.scum, spec.reflect ?? W.refl, W.mud ? 1 : 0) },
      wDir: { value: new THREE.Vector2(...(spec.flow || [.8, .6])).normalize() },
      rTex: R.reflections.tex, rMat: R.reflections.texM, rOn: { value: 0 },
    };
    if (spec.color && !spec.deep) uni.wB.value.multiplyScalar(.35);
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: spec.rough ?? W.rough, metalness: 0, transparent: true, depthWrite: false, premultipliedAlpha: true });
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    const nr = lvl >= 2 ? MAXR : lvl ? 6 : 0;
    R.shade(m, `water${flow ? 'f' : ''}${W.mud ? 'm' : ''}`, sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; varying vec4 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vW; uniform sampler2D wN, wS, rTex; uniform mat4 rMat; uniform float rOn; uniform vec3 wA, wB, wC; uniform vec4 wK, wF; uniform vec2 wDir; uniform vec4 wRip[${MAXR}];`)
        .replace('#include <map_fragment>', `
        float tm = gSun.w, depth = max(vW.x, 0.), edge = vW.y;
        vec2 wp = gWP.xz;
        ${flow ? 'vec2 fdir = normalize(vW.zw + 1e-5);' : 'vec2 fdir = wDir;'}
        float sp = wK.w * ${flow ? '(.6 + .8 * (1. - abs(edge)))' : '1.'};
        vec2 q = wp * wK.z;
        vec3 n1, n2; float foamT;
        ${flow ? `// two-phase flow mapping
        float p0 = fract(tm * .25), p1 = fract(tm * .25 + .5), bl = abs(p0 * 2. - 1.);
        vec2 mv = fdir * sp * wK.z * 4.;
        n1 = mix(texture2D(wN, q - mv * p0).xyz, texture2D(wN, q - mv * p1 + .37).xyz, bl);
        n2 = mix(texture2D(wN, q * 2.3 - mv * 2.9 * p0 + .5).xyz, texture2D(wN, q * 2.3 - mv * 2.9 * p1 + .11).xyz, bl);`
        : `n1 = texture2D(wN, q + fdir * tm * sp * .05).xyz; n2 = texture2D(wN, q * 1.9 - vec2(fdir.y, -fdir.x) * tm * sp * .06 + .3).xyz;`}
        foamT = n1.z * .6 + n2.z * .4;
        float dist = length(vViewPosition);
        vec2 dn = ((n1.xy + n2.xy) - 1.) * wK.y * 2. * mix(1., .45, smoothstep(20., 120., dist));
        float ring = 0.;
        ${nr ? '' : '#if 0\n'} for (int i = 0; i < ${Math.max(nr, 1)}; i++) {
          vec4 rp = wRip[i]; float age = tm - rp.z; if (age < 0. || age > ${TUNE.rippleLifeSec.toFixed(1)} || rp.w <= 0.) continue;
          vec2 d = wp - rp.xy; float l = length(d), front = age * (.9 + rp.w * .5) * ${W.mud ? '.35' : '1.'};
          float x = l - front; if (abs(x) > 1.2) continue;
          float env = exp(-x * x * 5.) * (1. - age / ${TUNE.rippleLifeSec.toFixed(1)}) * min(rp.w, 2.);
          float w = sin(x * 16.) * env; dn += d / max(l, 1e-3) * w * .5; ring += env * max(0., sin(x * 16.));
        }
        ${nr ? '' : '#endif'}
        // scum and duckweed gather near banks
        float scum = 0.; vec3 scumC = wC;
        if (wF.y > 0.) {
          vec2 sq = wp + dn * .05 + fdir * tm * .01;
          float patchN = texture2D(wS, sq * .045).g, patch2 = texture2D(wS, sq * .17 + .3).g;
          float cover = patchN * .65 + patch2 * .35 + (1. - smoothstep(0., 1.2, depth)) * .18 + (wF.y - .5) * .5;
          float weed = texture2D(wS, sq * .55).r, weed2 = texture2D(wS, sq * .23 + .5).r;
          float lodk = smoothstep(10., 40., dist);
          float body = smoothstep(.56, .68, cover);
          scum = mix(max(body * (.55 + .45 * weed), weed * smoothstep(.42, .6, cover)), smoothstep(.45, .7, cover) * .8, lodk);
          scum *= 1. - clamp(ring * 2., 0., 1.);
          scumC = wC * (.55 + .6 * mix(weed2, .5, lodk)) * (.8 + .4 * patch2);
        }
        float foam = 0.;
        if (wF.x > 0.) {
          float shore = 1. - smoothstep(0., .35, depth);
          float lap = .5 + .5 * sin(depth * 22. - tm * 2. + n1.x * 6.);
          foam = smoothstep(.75 - wF.x * .35, .95 - wF.x * .3, foamT + shore * (.35 + lap * .25)) * wF.x;
          ${flow ? 'float streak = texture2D(wS, vec2(dot(wp, fdir) * .08 - tm * sp * .08, edge * .6)).b; foam = max(foam, smoothstep(.72, .9, streak + foamT * .25) * wF.x * .6); foam = max(foam, smoothstep(.6, 1., abs(edge)) * smoothstep(.4, .7, foamT) * wF.x);' : ''}
        }
        foam = max(foam, smoothstep(.5, 1.2, ring) * foamT * ${W.mud ? '0.' : '.5'});
        float absorb = 1. - exp(-depth / max(wK.x, .01) * 1.6);
        vec3 bodyC = mix(wA, wB, absorb);
        ${W.mud ? 'float swirl = texture2D(wS, wp * .12 + dn * .3).g; bodyC = mix(wA, wB, smoothstep(.3, .7, swirl)); dn += (texture2D(wS, wp * .3).gb - .5) * .25;' : ''}
        diffuseColor.rgb = mix(mix(bodyC, scumC, scum), vec3(.85), foam);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .8, scum), .6, foam);')
        .replace('#include <normal_fragment_maps>', `
        vec3 wnrm = normalize(vec3(dn.x, 1., dn.y) ); wnrm = normalize(mix(wnrm, vec3(0., 1., 0.), max(scum, foam) * .7));
        normal = normalize(mat3(viewMatrix) * wnrm);`)
        .replace('#include <lights_fragment_end>', `
        if (rOn > 0.) { vec4 rc = rMat * vec4(gWP, 1.); vec2 ruv = rc.xy / rc.w + dn * vec2(.06, .1); radiance = textureLod(rTex, clamp(ruv, .002, .998), ${W.mud ? '3.' : '.5'} + scum * 3.).rgb; }
        radiance *= wF.z;
        #include <lights_fragment_end>`)
        .replace('#include <opaque_fragment>', `
        float cover = max(scum, foam);
        float fres = .02 + .98 * pow(1. - saturate(dot(normal, geometryViewDir)), 5.);
        float soft = smoothstep(0., ${W.mud ? '.04' : '.12'}, depth) ${flow ? '* (1. - smoothstep(.85, 1., abs(edge)))' : '* (1. - smoothstep(.7, 1., edge))'};
        float alpha = max(max(absorb, ${W.mud ? '1.' : '.25'}), cover);
        vec3 spec = min(totalSpecular, vec3(30.));
        // premultiplied: the bed shows through what the surface neither reflects nor absorbs
        float A = 1. - (1. - alpha) * (1. - fres * wF.z);
        vec3 C = totalDiffuse * alpha + spec * (1. - cover * .7);
        gl_FragColor = vec4(C * soft, A * soft);`)
        .replace('#include <premultiplied_alpha_fragment>', '')
        .replace('#include <fog_fragment>', '{ vec4 gf = gFogAt(cameraPosition, gWP); gl_FragColor.rgb = mix(gl_FragColor.rgb, gf.rgb * gl_FragColor.a, gf.a); }');
    }, uni);
    return { m, uni };
  }

  function surfaceGeometry(spec, field, W) {
    const lvl = R.q.level, pos = [], aw = [], idx = [];
    const ground = (x, z) => (field ? field.height(x, z) : (spec.y ?? 0) - (spec.depth ?? 1));
    if (spec.path) {
      const P3 = spec.path.map(p => [p[0], p.length === 3 ? p[1] : spec.y ?? ground(p[0], p[1]) + (spec.lift ?? .15), p[p.length - 1]]);
      let len = 0; for (let i = 1; i < P3.length; i++) len += Math.hypot(P3[i][0] - P3[i - 1][0], P3[i][2] - P3[i - 1][2]);
      const n = clamp(Math.ceil(len / (lvl >= 2 ? 1 : 2.5)), 4, 600), across = lvl >= 2 ? 8 : 4, w = (spec.width || 4) / 2;
      let prevY = Infinity;
      for (let i = 0; i <= n; i++) {
        const t = i / n, c = spline(P3, t), a = spline(P3, Math.max(0, t - .5 / n)), b = spline(P3, Math.min(1, t + .5 / n));
        let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        let y = c[1]; if (spec.y === undefined && spec.path[0].length !== 3) { y = Math.min(prevY, ground(c[0], c[2]) + (spec.lift ?? .15)); prevY = y; }
        const ww = w * (1 + .12 * Math.sin(t * len * .3));
        for (let j = 0; j <= across; j++) {
          const e = j / across * 2 - 1, x = c[0] - dz * e * ww * 1.15, z = c[2] + dx * e * ww * 1.15;
          const d = field?.T ? Math.max(y - ground(x, z), 0) : (spec.depth ?? .6) * (1 - e * e);
          pos.push(x, y, z); aw.push(spec.depth !== undefined || !field?.T ? (spec.depth ?? .6) * (1 - e * e * .9) : Math.max(d, .25 * (1 - Math.abs(e))), e, dx, dz);
          if (i < n && j < across) { const k = i * (across + 1) + j, k2 = k + across + 1; idx.push(k, k + 1, k2, k + 1, k2 + 1, k2); }
        }
      }
    } else {
      const y = spec.y ?? 0, b = regionBox(spec, field ? [field.x0, field.z0, field.x0 + field.w, field.z0 + field.d] : [-20, -20, 20, 20]);
      const w = b[2] - b[0], d = b[3] - b[1], lim = [16, 32, 64, 96, 128][lvl], cs = Math.max(Math.max(w, d) / lim, Math.min(.5, Math.max(w, d) / 12));
      const nx = Math.max(1, Math.ceil(w / cs)), nz = Math.max(1, Math.ceil(d / cs)), shaped = !spec.area && (spec.disc || spec.poly || spec.ellipse || spec.circle);
      const hasT = field?.T && spec.depth === undefined;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = b[0] + w * i / nx, z = b[1] + d * j / nz, rd = shaped ? regionDist(spec, x, z) : -Math.min(x - b[0], b[2] - x, z - b[1], b[3] - z);
        const rim = Math.min(1.5, Math.min(w, d) * .2);
        let dep = hasT ? y - ground(x, z) : (spec.depth ?? (spec.kind === 'puddle' ? .15 : 1.5));
        let e = 0;
        if (!hasT) { e = spec.hard ? 0 : clamp(1 + rd / rim); if (spec.area && !spec.soft && Math.max(w, d) > 30) e = 0; dep *= 1 - e * .8; }
        else if (shaped) e = clamp(1 + rd / Math.min(rim, 1));
        if (spec.kind === 'puddle' && !hasT) { const wob = Math.sin(x * 3.1 + z * 1.7) * .5 + Math.sin(z * 4.3 - x * 2.3) * .3; e = clamp(1 + (rd + wob * rim * .5) / rim); }
        pos.push(x, y, z); aw.push(dep, e, 0, 0);
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = j * (nx + 1) + i, k2 = k + nx + 1, c4 = [k, k + 1, k2, k2 + 1];
        if (c4.every(c => aw[c * 4] < -.05) || (shaped && c4.every(c => aw[c * 4 + 1] >= 1))) continue;
        idx.push(k, k2, k + 1, k + 1, k2, k2 + 1);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(aw, 4));
    const nr = new Float32Array(pos.length); for (let i = 1; i < nr.length; i += 3) nr[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
    g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }

  function waterfall(spec) {
    // { from:[x,y,z], to:[x,y,z] } or { pos, height, yaw }, width
    const w = spec.width || 4; let a = spec.from, b = spec.to;
    if (!a) { const p = spec.pos || spec.at || [0, 0, 0], yaw = spec.yaw || 0, h = spec.height || 8; b = [p[0], p[1], p[2]]; a = [p[0] - Math.sin(yaw) * h * .15, p[1] + h, p[2] - Math.cos(yaw) * h * .15]; }
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = new THREE.Vector3(B.x - A.x, 0, B.z - A.z); const run = dir.length(); if (run < .01) dir.set(0, 0, 1); dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x), H = A.y - B.y, pos = [], uv = [], idx = [], n = 20, m = 8;
    for (let layer = 0; layer < 3; layer++) {
      const base = pos.length / 3;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const t = i / n, e = j / m - .5, out = Math.max(run, H * .12) * Math.sqrt(t) + layer * .12 - (i === 0 ? .6 : 0);
        const p = A.clone().addScaledVector(dir, out).addScaledVector(side, e * w * (1 + t * .25) * (1 - layer * .12)); p.y = A.y - H * t + (i === 0 ? .05 : 0);
        p.addScaledVector(dir, Math.sin(e * 3.14 + 1.57) * .3 * w * .2);
        pos.push(p.x, p.y, p.z); uv.push(j / m + layer * .37, t, layer);
        if (i < n && j < m) { const k = base + i * (m + 1) + j; idx.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, wN: { value: T[0] }, wS: { value: T[1] }, uCol: { value: new THREE.Color(spec.color || '#cfe4e8') }, uDim: { value: new THREE.Vector2(w, H) } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 aUv; varying vec3 vU; varying vec3 vP; void main(){ vU = aUv; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `${NOISE_GLSL}${UNIFORMS_GLSL}${FOG_GLSL}
        uniform sampler2D wN, wS; uniform vec3 uCol; uniform vec2 uDim; varying vec3 vU; varying vec3 vP;
        void main(){
          float t = gSun.w, x = vU.x - vU.z * .37;
          float fall = vU.y * uDim.y; float sp = 1.5 + vU.y * 3.;
          vec2 q = vec2(vU.x * uDim.x * .35, fall * .06 - t * (.5 + vU.z * .13));
          float s1 = texture2D(wS, vec2(q.y, q.x)).b, s2 = texture2D(wS, vec2(q.y * 2.1 - t * .4, q.x * 2.3 + .4)).b, f = texture2D(wN, vec2(q.x, fall * .15 - t * sp * .3)).b;
          float body = s1 * .5 + s2 * .35 + f * .3;
          float edge = smoothstep(0., .18, x + (s1 - .5) * .2) * smoothstep(1., .82, x + (s2 - .5) * .2);
          float a = edge * smoothstep(.25, .7, body + .25 + vU.y * .2) * (vU.z > .5 ? .55 : .85) * smoothstep(1., .93, vU.y);
          vec3 light = gAmb.rgb * 1.6 + gSunCol.rgb * .22;
          vec3 c = mix(uCol * .45, vec3(1.), smoothstep(.4, .9, body + vU.y * .3)) * light;
          gl_FragColor = vec4(gApplyFog(c, cameraPosition, vP), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 2; mesh.userData.noGi = true; mesh.userData.foot = B.toArray();
    return { mesh, spec, fall: true, uni: mat.uniforms };
  }

  function make(spec, field) {
    ready();
    let body;
    if (spec.kind === 'waterfall' || spec.kind === 'falls') body = waterfall(spec);
    else {
      const W = WATERS[spec.kind] || WATERS.pond, { m, uni } = material(spec, W), g = surfaceGeometry(spec, field, W);
      const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.name = 'water:' + (spec.kind || 'pond'); mesh.userData.noGi = true;
      body = { mesh, spec, uni, W };
      const bb = g.boundingBox, size = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
      if (!spec.path && TUNE.on.reflect && spec.mirror !== false && (spec.mirror || (size > 6 && !W.mud)) && g.index.count) {
        R.addReflection(mesh, { external: true, y: spec.y ?? 0, min: spec.mirror ? 2 : W.flow ? 3 : 2, weight: () => { const c = R.camera.position, dx = Math.max(bb.min.x - c.x, 0, c.x - bb.max.x), dz = Math.max(bb.min.z - c.z, 0, c.z - bb.max.z), d = Math.hypot(dx, dz); return d > 80 ? 0 : Math.min(2, size / 20) / (1 + d / 10); } });
      }
      if (W.caustics && !spec.path && spec.caustics !== false) { U.gWater.value.x = spec.y ?? 0; U.gMisc.value.w = W.caustics; }
      else if (W.caustics && spec.path && spec.caustics !== false && spec.y !== undefined) { U.gWater.value.x = spec.y; U.gMisc.value.w = W.caustics; }
      mesh.onBeforeRender = () => { uni.rOn.value = R.reflections.active(mesh) ? 1 : 0; };
    }
    body.field = field; bodies.push(body);
    body.mesh.userData.dispose = () => { body.mesh.geometry.dispose(); body.mesh.material.dispose(); body.mesh.userData.reflection?.remove(); bodies = bodies.filter(b => b !== body); body.mesh.removeFromParent(); };
    return body.mesh;
  }
  const levelAt = (x, z) => { for (const b of bodies) { if (b.fall) continue; const y = waterLevel(b.spec, x, z, b.field?.T); if (y !== null) return { y, body: b }; } return null; };

  // Wakes and idle rings from anyone standing in water.
  const track = new Map();
  function update(dt, g) {
    if (!g || !bodies.length || !TUNE.on.ripples) return;
    for (const a of g.actors.values()) {
      if (!a.visible || a.gone) continue;
      const w = levelAt(a.pos[0], a.pos[2]); let s = track.get(a);
      if (!w || a.pos[1] > w.y + .1 || a.pos[1] < w.y - a.h * 2.5) { if (s) track.delete(a); continue; }
      const k = clamp(a.r * 2.2, .3, 3);
      if (!s) { track.set(a, s = { x: a.pos[0], z: a.pos[2], t: 0 }); ripple(a.pos, k * 1.5); continue; }
      s.t += dt; const d = Math.hypot(a.pos[0] - s.x, a.pos[2] - s.z);
      if (d > TUNE.rippleEveryM * Math.max(.6, k) || s.t > TUNE.rippleIdleSec) { ripple(a.pos, d > .2 ? k : k * .5); s.x = a.pos[0]; s.z = a.pos[2]; s.t = 0; }
    }
  }
  return { make, ripple, update, levelAt, ready, get bodies() { return bodies; }, clear() { for (const b of [...bodies]) b.mesh.userData.dispose(); track.clear(); for (const r of rip.value) r.w = 0; } };
}

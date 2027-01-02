// Manhattan seen from the top of a tower: a turned grid of blocks, lit windows and moving traffic.
import * as THREE from './three.js';
import { patch } from './materials.js';
import { rng } from '../util.js';

const AV = 150, ST = 64;
const TONES = [0x9a8e7c, 0x7a6a5c, 0x8a5a48, 0xa8a49a, 0x6e7078, 0x5a6a78, 0x4a5a68, 0xb0a48c, 0x707a80];

// `fall` sinks the streets and raises a canyon of towers to drop through.
export function vista(density = 1, fall = false) {
  const TURN = fall ? 0.3 : 0.42, BASE = fall ? -480 : -190;
  const r = rng(1986), cs = Math.cos(TURN), sn = Math.sin(TURN);
  const pos = [], nor = [], col = [], uv = [], info = [], idx = [], C = new THREE.Color();
  const W = (a, b) => [a * cs - b * sn, a * sn + b * cs];
  const quad = (P, n, T, I, shade = [1, 1, 1, 1]) => {
    const o = pos.length / 3;
    P.forEach((p, k) => { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); col.push(C.r, C.g, C.b, shade[k]); uv.push(T[k][0], T[k][1]); info.push(I[0], I[1], I[2], I[3]); });
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  // A prism on the grid. style: 0 masonry, 1 glass, 2 ribbon, 3 plain roof clutter, 4 floodlit crown, 5 beacon.
  const prism = (a, b, w, d, y0, y1, I, taper = 1) => {
    const c = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]) => [i, j]);
    const at = ([i, j], y, k) => { const [x, z] = W(a + i * w / 2 * k, b + j * d / 2 * k); return [x, BASE + y, z]; };
    const lo = c.map(q => at(q, y0, 1)), hi = c.map(q => at(q, y1, taper));
    const s0 = 0.45 + 0.55 * Math.min(1, y0 / 60), s1 = 0.6 + 0.4 * Math.min(1, y1 / 60);
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4, ex = lo[m][0] - lo[k][0], ez = lo[m][2] - lo[k][2], l = Math.hypot(ex, ez);
      let nx = -ez / l, nz = ex / l, ny = (1 - taper) * (k % 2 ? w : d) / 2 / Math.max(1, y1 - y0); const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      // faces turned away from every camera position are never seen
      if (nz * -lo[k][2] + nx * -lo[k][0] < -200 * Math.abs(nx)) continue;
      quad([lo[k], lo[m], hi[m], hi[k]], [nx, ny, nz], [[0, y0], [l, y0], [l * (0.5 + taper / 2), y1], [l * (0.5 - taper / 2), y1]], [I[0], I[1], l, y1], [s0, s0, s1, s1]);
    }
    if (taper > 0.2) quad(hi, [0, 1, 0], [[0, 0], [w, 0], [w, d], [0, d]], [I[0], I[1] === 4 ? 3 : I[1], w, y1]);
  };
  const tower = (a, b, w, d, h, far) => {
    const seed = r(), glass = h > 70 && r() < (fall ? 0.3 : 0.45), style = glass ? 1 : r() < (fall ? 0.15 : 0.3) ? 2 : 0;
    const tone = glass ? r.pick([0x4a5a68, 0x5a6a78, 0x3e4a58, 0x6a6458, 0x50686a]) : r.pick(TONES);
    C.set(tone).multiplyScalar(r.range(0.8, 1.15));
    const I = [seed, style];
    if (h > 80 && !glass) { // setbacks
      const h1 = h * r.range(0.55, 0.75), h2 = h * 0.9;
      prism(a, b, w, d, 0, h1, I); prism(a, b, w * 0.72, d * 0.72, h1, h2, I);
      const crown = r() < (fall ? 0.08 : 0.3); prism(a, b, w * 0.5, d * 0.5, h2, h, [seed, crown ? 4 : style]);
      if (crown && r() < 0.6) prism(a, b, w * 0.4, d * 0.4, h, h + w * 0.6, [seed, 4], 0.05);
      else if (!far) prism(a, b, 1.2, 1.2, h, h + 22, [seed, 3], 0.4);
    } else {
      prism(a, b, w, d, 0, h, I);
      if (h > 100 && r() < (fall ? 0.05 : 0.15)) prism(a, b, w * 1.01, d * 1.01, h, h + 5, [seed, 4]);
      else if (!far) { C.set(0x55555a); prism(a + r.range(-w, w) * 0.15, b, w * 0.35, d * 0.4, h, h + r.range(3, 7), [seed, 3]); if (r() < 0.5) { C.set(0x5a4030); prism(a - w * 0.3, b + d * 0.2, 4, 4, h, h + 7, [seed, 3]); } }
    }
    if (h > 120 && glass && (!fall || r() < 0.2)) { C.set(0xff2010); prism(a, b, 2.5, 2.5, h + 5, h + 7.5, [seed, 5]); }
  };
  // Where the tall clusters stand, in world x and z.
  const cluster = (x, z) => Math.max(Math.exp(-(((x - 260) / 420) ** 2 + ((z + 900) / 380) ** 2)), 0.8 * Math.exp(-(((x + 520) / 380) ** 2 + ((z + 1500) / 400) ** 2)), 0.5 * Math.exp(-(((x + 100) / 500) ** 2 + ((z + 500) / 250) ** 2)));
  const reach = density < 0.5 ? 2200 : 3000, step = density < 0.5 ? 1.6 : 1;
  const park = (a, b) => a > -620 && a < -170 && b < -1250 && b > -2600;
  if (fall) {
    const at = (x, z, w, h) => tower(x * cs + z * sn, -x * sn + z * cs, w, w, h, false);
    for (let i = 0; i < 18; i++) {
      const side = i % 2 ? 1 : -1, k = i >> 1, z = -90 - k * 55, x = side * (60 + (k % 3) * 55 - z * 0.12 + r() * 15);
      at(x, z, 34 + r() * 16, 520 - k * 12 - r() * 90);
    }
    for (let i = 0; i < 40; i++) at(-900 + i * 46 + r() * 20, -600 - r() * 500, 40 + r() * 30, 250 + r() * 260);
  }
  for (let i = -24; i <= 24; i++) for (let j = -60; j <= 10; j++) {
    const a0 = i * AV, b0 = j * ST, [x, z] = W(a0 + AV / 2, b0 + ST / 2), dist = Math.hypot(x, z);
    if (z > (fall ? 100 : -150) || dist > reach || Math.abs(x) > -z * 1.5 + 250 || park(a0 + AV / 2, b0 + ST / 2)) continue;
    const far = dist > 1300, k = cluster(x, z);
    let a = a0 + 14;
    while (a < a0 + AV - 30) {
      let w = Math.min(a0 + AV - 14 - a, r.range(18, 40 + k * 40) * step * (far ? 1.5 : 1)); if (a0 + AV - 14 - a - w < 16) w = a0 + AV - 14 - a;
      const d = ST - 18 - (far ? 0 : r.range(0, 8));
      let h = 14 + r() * 26 + k * (30 + r() ** 1.5 * 130) + (r() < 0.06 ? 50 + r() * 50 : 0);
      // nothing crowds the view from the deck
      if (!fall) h = Math.min(h, 175 - Math.max(0, 800 - dist) * 0.2);
      if (!far || r() < 0.8) tower(a + w / 2, b0 + ST / 2, w - 1.5, d, h, far);
      a += w;
    }
  }
  // the Chrysler crown
  if (!fall) {
    const x = 300, z = -1000, a = x * cs + z * sn, b = -x * sn + z * cs;
    C.set(0xa8a8a4); prism(a, b, 40, 40, 0, 90, [0.3, 0]); prism(a, b, 30, 30, 90, 130, [0.3, 0]);
    C.set(0xc0c4c8); for (let i = 0; i < 6; i++) prism(a, b, 26 - i * 4, 26 - i * 4, 130 + i * 8, 140 + i * 8, [0.5, 6], 0.75);
    prism(a, b, 3, 3, 180, 215, [0.5, 6], 0.05);
  }
  // the ground: streets, park and the far shore
  C.set(0x3a3a3c);
  const G = 3100, gq = [[-G, G], [G, G], [G, -G], [-G, -G]];
  quad(gq.map(([a, b]) => { const [x, z] = W(a, b); return [x, BASE, z]; }), [0, 1, 0], gq, [0, 9, 0, 0]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aB', new THREE.Float32BufferAttribute(info, 4)); geo.setIndex(idx); geo.computeBoundingSphere();
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 'vista', {
    noZone: true, uniforms: { uLit: { value: fall ? 0.6 : 1 } }, vhead: 'attribute vec4 aB; varying vec4 vB; varying vec2 vFU;', vbegin: 'vB = aB; vFU = uv;',
    fhead: `varying vec4 vB; varying vec2 vFU; uniform float uNight; uniform float uLit; uniform vec3 uPaneSky; uniform vec3 uPaneLow;
      float vh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float band(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }`,
    color: `
      float st = floor(vB.y + .5), sd = vB.x; vec3 em = vec3(0.); float rgh = .85; vec3 wn_ = normalize(vWN);
      float nt = smoothstep(.2, .9, uNight);
      vec3 sodium = vec3(1., .55, .2);
      if (st > 8.5) {
        vec2 g = vFU; float px = max(fwidth(g.x), fwidth(g.y));
        vec2 cell = vec2(${AV}., ${ST}.), q = mod(g, cell); vec2 e = min(q, cell - q);
        float av = 1. - smoothstep(12., 14. + px, e.x), str = 1. - smoothstep(7., 9. + px, e.y);
        float road = max(av, str);
        bool park = g.x > -620. && g.x < -170. && g.y < -1250. && g.y > -2600.;
        float nz_ = texture2D(uNoise, g * .004).r;
        if (park) { diffuseColor.rgb = vec3(.05, .09, .04) * (.6 + .8 * nz_); em = sodium * step(.985, vh(floor(g / 6.))) * .8 * (1. - smoothstep(3., 8., px)); }
        else {
          diffuseColor.rgb = mix(vec3(.1, .095, .09), vec3(.05), road) * (.7 + .6 * nz_);
          float lod = smoothstep(4., 16., px);
          // lamps along the kerbs and traffic in the lanes
          float lampA = (1. - smoothstep(0., 3. + px, length(vec2(abs(e.x - 11.), abs(mod(g.y, 24.) - 12.))))) * av;
          float lampS = (1. - smoothstep(0., 3. + px, length(vec2(abs(e.y - 6.), abs(mod(g.x, 30.) - 15.))))) * str;
          float lane = sign(q.x - cell.x * .5), t = g.y + uTime * 14. * lane;
          float carA = step(.72, vh(vec2(floor(t / 9.), floor(g.x / cell.x + .5) + lane * 7.))) * band(e.x, 2., 6., px * .5) * band(fract(t / 9.), .2, .7, .1 + px / 9.);
          float dir = sign(q.y - cell.y * .5), t2 = g.x + uTime * 10. * dir;
          float carS = step(.8, vh(vec2(floor(t2 / 10.), floor(g.y / cell.y + .5)))) * band(e.y, 0., 3., px * .5) * band(fract(t2 / 10.), .2, .7, .1 + px / 10.);
          vec3 near_ = sodium * (road * .22 + (lampA + lampS) * 2.5) + mix(vec3(1., .9, .7), vec3(1., .12, .06), step(0., lane)) * carA * 4. + vec3(1., .7, .5) * carS * 2.5;
          vec3 far_ = sodium * (av * .5 + str * .25) + vec3(1., .6, .3) * step(.8, vh(floor(g / 18.))) * .7;
          em = mix(near_, far_, lod) * (.5 + .7 * nz_);
        }
      } else if (st > 5.5) { // steel crown
        diffuseColor.rgb = vec3(.5); rgh = .3;
        float arch = band(fract(vFU.x / 4.), .3, .7, .1) * band(fract(vFU.y / 8.), .2, .6, .1);
        em = vec3(1., .92, .8) * (.25 + arch * 1.8);
      } else if (st > 4.5) { em = vec3(1., .08, .03) * 12. * (.3 + .7 * step(.5, fract(uTime * .5 + sd))); diffuseColor.rgb *= .3; }
      else if (st > 3.5) { em = mix(vec3(1., .75, .45), vec3(.8, .9, 1.), step(.6, sd)) * (.25 + .3 * band(fract(vFU.x / 3.), .2, .8, .15)); }
      else if (st > 2.5 || wn_.y > .7) {
        float rn = texture2D(uNoise, vW.xz * .02).g;
        diffuseColor.rgb = mix(vec3(.09, .09, .1), diffuseColor.rgb * .6, .4) * (.6 + .8 * rn);
        vec2 rc = floor(vFU / 5.); em = sodium * step(.93, vh(rc + sd * 91.)) * .5 * band(fract(vFU.x / 5.), .3, .7, .1) * band(fract(vFU.y / 5.), .3, .7, .1) + sodium * .012;
      } else {
        vec2 sz = st < .5 ? vec2(3., 3.6) : st < 1.5 ? vec2(3.2, 3.8) : vec2(4., 3.6);
        float cols = max(1., floor(vB.z / sz.x)); vec2 g = vec2(vFU.x / vB.z * cols, vFU.y / sz.y);
        vec2 fw = fwidth(g), id = floor(g), q = fract(g); float px = max(fw.x, fw.y);
        vec4 o = st < .5 ? vec4(.25, .75, .28, .82) : st < 1.5 ? vec4(.06, .94, .12, .92) : vec4(.03, .97, .3, .8);
        float cover = (o.y - o.x) * (o.w - o.z);
        float win = band(q.x, o.x, o.y, fw.x * .7 + .01) * band(q.y, o.z, o.w, fw.y * .7 + .01);
        float aa = smoothstep(.25, .8, px); win = mix(win, cover, aa);
        float top = step(vFU.y, vB.w - 2.); win *= top;
        float occ = .12 + .38 * fract(sd * 7.13);
        float fl = vh(vec2(id.y, sd * 311.)), grp = vh(vec2(floor(id.x / (st < .5 ? 1. : 3.)), id.y) + sd * 517.);
        float on = step(1. - occ, st < .5 ? grp : mix(grp, fl, .4)) * (.35 + 1.1 * vh(id + sd * 77.));
        vec3 wc = st < .5 ? mix(vec3(1., .6, .28), vec3(1., .8, .55), fract(sd * 3.7)) : mix(vec3(1., .78, .5), vec3(.72, .86, 1.), step(.45, fract(sd * 5.3)));
        wc = mix(wc, vec3(.6, .75, 1.), step(.93, vh(id * 1.3 + sd)) * .8);
        // further off, whole groups of windows stand in for single ones
        vec2 g2 = g / 3.; float aa2 = smoothstep(.4, 1.2, px / 3.);
        float on2 = mix(step(1. - occ, vh(floor(g2) + sd * 131.)) * (.5 + vh(floor(g2) + 7.)), occ * .9, aa2);
        float lit = mix(on, on2, aa);
        em = wc * lit * win * (st < .5 ? 2.6 : 1.5) * uLit;
        em += sodium * .16 * diffuseColor.rgb * exp(-vFU.y / 14.) * 4.;
        em += vec3(1., .7, .4) * (1. - smoothstep(2., 5., vFU.y)) * step(.4, vh(vec2(floor(vFU.x / 8.), sd))) * .8;
        vec3 wall = diffuseColor.rgb * (.85 + .3 * vh(vec2(id.x, sd))) * (st < .5 ? 1. : .7);
        vec3 vd = normalize(vW - cameraPosition), rf = reflect(vd, wn_);
        vec3 sky = mix(uPaneLow, uPaneSky, smoothstep(-.2, .6, rf.y + (vh(id + sd) - .5) * .3 * (1. - aa)));
        float fr = .15 + .6 * pow(1. - abs(dot(vd, wn_)), 3.);
        em = em * nt + sky * win * fr * (st > .5 && st < 1.5 ? 1.1 : .6) * (1. - nt);
        diffuseColor.rgb = mix(wall, vec3(.03, .035, .04), win) * mix(1., .25, nt);
        rgh = mix(.85, .35, win);
      }
      if (st > 2.5) { em *= nt; diffuseColor.rgb *= mix(1., .3, nt); }`,
    rough: 'roughnessFactor = rgh;',
    light: 'reflectedLight.indirectDiffuse *= mix(1., .3, nt); reflectedLight.directDiffuse *= mix(1., .25, nt); reflectedLight.indirectSpecular *= mix(1., .2, nt); reflectedLight.directSpecular *= mix(1., .2, nt); reflectedLight.indirectDiffuse += em;',
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.userData.own = true; mesh.userData.ownMat = true; mesh.matrixAutoUpdate = false;
  return mesh;
}

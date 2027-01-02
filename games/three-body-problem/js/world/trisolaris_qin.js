// Qin I: thirty million soldiers drawn up as the circuits of a computer.
import * as THREE from '../gfx/three.js';
import { shader, fxMesh, FOG, Fleet, U } from './common.js';
import { FOG_GLSL } from '../gfx/mats.js';
import { COMMON } from '../gfx/glsl.js';
import { rng } from '../util.js';

const HALF = 1200, CZ = -1500;
// kinds of company
const MEM = 0, ADD_ = 1, REG = 2, LOGIC = 3, STORE = 4, SHOW = 5, IO = 6;

// Lays out every company: [x, z, w, d, kind, seed, height]. Coordinates in units of the half field, +z toward the pyramid.
export function layout() {
  const R = rng(221), out = [];
  const add = (x0, z0, x1, z1, kind, nx = 1, nz = 1, gap = 0.006, h = 1) => {
    const w = (x1 - x0) / nx, d = (z1 - z0) / nz, grp = R();
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push([(x0 + (i + 0.5) * w) * HALF, CZ + (z0 + (j + 0.5) * d) * HALF, (w - gap) * HALF, (d - gap) * HALF, kind, R(), grp, h]);
  };
  // the heart: five legions
  add(-0.24, -0.24, -0.03, -0.1, ADD_, 3, 4, 0.006, 1.5);   // adders
  add(0.03, -0.24, 0.24, -0.06, REG, 6, 6, 0.005, 1.4);     // registers
  add(-0.24, -0.08, -0.1, 0.1, LOGIC, 2, 3, 0.008, 1.7);    // control
  add(-0.09, -0.08, 0.09, 0.1, LOGIC, 3, 3, 0.006, 2.2);    // the core itself
  add(0.1, -0.04, 0.24, 0.1, ADD_, 2, 5, 0.005, 1.5);
  add(-0.24, 0.12, 0.24, 0.24, REG, 12, 3, 0.005, 1.3);     // stack
  // cache ring
  for (let i = 0; i < 8; i++) {
    const a = (i < 4 ? -0.465 : 0.03) + (i % 4) * 0.11, b = a + 0.1;
    add(a, -0.46, b, -0.29, i % 2 ? MEM : REG, 2, 4, 0.006, 1.2); add(a, 0.29, b, 0.46, i % 2 ? REG : MEM, 2, 4, 0.006, 1.2);
  }
  for (let i = 0; i < 5; i++) { const a = -0.275 + i * 0.112, b = a + 0.102; add(-0.46, a, -0.29, b, MEM, 4, 2, 0.006, 1.2); add(0.29, a, 0.46, b, ADD_, 3, 3, 0.006, 1.2); }
  // outer banks
  const bank = (x0, z0, x1, z1, nx, nz) => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const w = (x1 - x0) / nx, d = (z1 - z0) / nz, X = x0 + i * w, Z = z0 + j * d, r = R();
      if (r < 0.62) add(X + 0.008, Z + 0.008, X + w - 0.008, Z + d - 0.008, MEM, 2, 4, 0.007);
      else if (r < 0.82) add(X + 0.008, Z + 0.008, X + w - 0.008, Z + d - 0.008, MEM, 4, 2, 0.007);
      else if (r < 0.93) add(X + 0.008, Z + 0.008, X + w - 0.008, Z + d - 0.008, IO, 3, 3, 0.01, 1.3);
      else add(X + 0.012, Z + 0.012, X + w - 0.012, Z + d - 0.012, LOGIC, 3, 2, 0.01, 1.5);
    }
  };
  bank(-0.98, -0.98, -0.53, 0.74, 3, 10); bank(-0.47, -0.98, -0.03, -0.53, 3, 3); bank(0.03, -0.98, 0.47, -0.53, 3, 3);
  bank(-0.47, 0.53, -0.03, 0.74, 3, 2); bank(0.03, 0.53, 0.47, 0.74, 3, 2); bank(0.53, -0.2, 0.98, 0.74, 3, 6);
  // scholars in long rows
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) add(0.54 + i * 0.148, -0.97 + j * 0.185, 0.54 + i * 0.148 + 0.135, -0.97 + j * 0.185 + 0.17, STORE, 1, 6, 0.008, 0.8);
  // the display nearest the pyramid
  add(-0.6, 0.8, 0.6, 0.97, SHOW, 24, 3, 0.006, 1.1);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s * (0.7 + i * 0.1); add(x - 0.04, 0.8, x + 0.04, 0.97, IO, 2, 3, 0.008); }
  return out;
}

const LIFT = 'float lift(vec2 p, float up, float s){ return up * (40. + 500. * smoothstep(-300., -2600., p.y)) * (.6 + .4 * sin(p.x * .004 + uTime * .3)) * (.7 + .6 * s); }';

const PATTERN = `void pattern(float kind, float sd, float grp, float live, vec2 q, vec2 f, vec2 p, vec2 sz, out vec3 hi, out vec3 lo, out float bit, out float mean){
          vec3 black = vec3(.022, .02, .022), white = vec3(.6, .57, .5), gold = vec3(.75, .45, .08);
          hi = white; lo = black;
          // squads of the formation; each squad answers as one bit
          vec2 sq = floor(q / 9. + 50.), id = sq + floor(sd * 97.);
          float tick = floor(uT * (.5 + grp * 1.5) + sd * 10.) * step(.01, live);
          float wave = .5 + .5 * sin(length(p) * 26. - uT * 4. + grp * 6.);
          if (kind < .5) { // memory: orderly words, a few coloured
            // each company holds one word, written as bars across its ranks
            float word = hash12(vec2(sd * 91., tick * step(.6, hash12(vec2(grp, floor(uT * .7))))));
            float along = sz.x > sz.y ? f.x : f.y, nb = 6.;
            bit = step(word * .8 + .1, hash12(vec2(floor(along * nb), sd * 37.)));
            mean = .9 - word * .8;
            float hue = hash12(vec2(grp, 7.)); if (hue > .9) hi = vec3(.62, .42, .1); else if (hue > .84) hi = vec3(.14, .28, .4);
          } else if (kind < 1.5) { // adders: carries rippling along the rows
            float run = sq.x - floor(uT * 8.) * step(.01, live);
            bit = step(.5, hash12(vec2(floor(run / 2.), sq.y + sd * 50.))); mean = .5; hi = mix(white, gold, .65);
          } else if (kind < 2.5) { // registers: whole bars set and cleared
            float t2 = floor(uT * 3. + sd * 9.) * step(.01, live);
            bit = step(.45, hash12(vec2(sd * 71., t2 + floor(f.y * 2.)))); mean = bit; hi = mix(white, vec3(.9, .5, .2), .35 + .4 * live);
          } else if (kind < 3.5) { // logic, restless as burning powder
            float t3 = floor(uT * 6.) * step(.01, live);
            mean = mix(.25 + .5 * sd, wave, live); bit = step(hash12(id * 1.3 + t3), mean); hi = mix(vec3(.85, .6, .3), vec3(1., .42, .1), live * .8);
          } else if (kind < 4.5) { // scholars over pale paper
            bit = step(.25, hash12(id)); mean = .75; hi = vec3(.72, .64, .46); lo = vec3(.2, .13, .08);
          } else if (kind < 5.5) { // display: a green bar of progress, red on a fault
            float prog = fract(uT * .05) * live; bit = step(p.x / 1.2 + .5, max(prog, .04)); mean = bit;
            hi = mix(vec3(.08, .6, .12), vec3(.9, .06, .03), uS.z); lo = vec3(.03, .05, .035);
            if (uS.z > .1) { bit = step(abs(p.x), .2) * step(.5, fract(uTime * 1.5)); mean = bit; }
          } else { bit = mod(floor(sq.x / 2.) + floor(sq.y / 2.), 2.); mean = .5; hi = vec3(.6, .16, .08); }
}`;

export function humanComputer(S, H) {
  S.need.add('tb_qinman'); S.need.add('tb_standard'); S.need.add('hewn');
  S.after(() => {
    const L = layout(), y0 = -H, lo = S.k.lo;
    const u = { uS: { value: new THREE.Vector4() }, uT: { value: 0 }, uSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uKey: U.uKey };
    const fogU = { uFogC: { value: S.R.scene.fog.color }, uFog: { value: new THREE.Vector2(0.0002, 0.001) } };

    // ---- the parade ground: trodden earth, the pale roads of the bus, cavalry and their dust
    const gm = shader(S, FOG + `uniform vec4 uS; uniform float uT; uniform vec3 uSun, uAmb;
      void main(){
        vec2 p = (vW.xz - vec2(0., ${CZ}.)) / ${HALF}.; float r = max(abs(p.x), abs(p.y));
        float aa = max(fwidth(p.x), fwidth(p.y)), live = uS.y * (1. - uS.z);
        float n = texture2D(tC, vW.xz * .0011).r, n2 = texture2D(tN, vW.xz * .013).r;
        vec3 earth = vec3(.20, .145, .095) * (.75 + .5 * n) * (.9 + .2 * n2);
        // main roads
        float bx = min(min(abs(p.x) - .022, abs(abs(p.x) - .5) - .02), 1.), bz = min(min(abs(abs(p.y) - .5) - .02, abs(p.y - .77) - .018), abs(abs(p.y) - .265) - .012 + step(.47, abs(p.x)));
        bx = min(bx, abs(abs(p.x) - .265) - .012 + step(.47, abs(p.y)));
        if (r < .25) bx = 1.;
        float road = 1. - smoothstep(-aa, aa, min(bx, bz));
        bool vert = bx < bz; float along = vert ? p.y : p.x, across = vert ? p.x : p.y;
        float lane = floor(across * 260.), dir = mod(lane, 2.) * 2. - 1.;
        float ride = along * 90. - dir * uT * (.6 + 4. * live) + hash12(vec2(lane, 1.)) * 9.;
        float rider = step(mix(.86, .6, live), hash12(vec2(floor(ride), lane))) * smoothstep(.5, .25, abs(fract(ride) - .5)) * smoothstep(.5, .2, abs(fract(across * 260.) - .5));
        rider = mix(rider, mix(.05, .16, live), sat(aa * 400. - .3));
        float dust = texture2D(tC, vec2(along * 4. - dir * uT * .03, across * 20.)).r;
        vec3 rc = vec3(.34, .26, .17) * (.8 + .45 * dust);
        rc = mix(rc, vec3(.05, .035, .03), rider * .85);
        float pulse = pow(.5 + .5 * sin(along * 30. * dir - uT * 5.), 8.) * live;
        vec3 c = mix(earth, rc, road);
        // survey lines pegged out before the army arrives, and left behind after
        vec2 g = abs(fract(p * 8.) - .5); float peg = (1. - smoothstep(0., aa * 8. + .004, .5 - max(g.x, g.y))) * .25;
        c *= 1. - peg * (1. - road);
        vec3 lit = c * (uSun * .8 + uAmb);
        lit += vec3(1., .62, .25) * pulse * road * .5;
        float edge = 1. - smoothstep(1., 1.12, r + (n - .5) * .08);
        gl_FragColor = vec4(mix(lit, fogged(lit), .6), edge * mix(.55, 1., sat(uS.x * 2.)));
      }`, { ...u, ...fogU }, { transparent: true, depthWrite: false });
    const ground = S.add(fxMesh(new THREE.PlaneGeometry(2800, 2800).rotateX(-Math.PI / 2), gm, 1)); ground.position.set(0, y0 + 1, CZ);

    // ---- companies, each a solid mass of ranks
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry(); g.index = box.index; g.setAttribute('position', box.attributes.position); g.setAttribute('normal', box.attributes.normal);
    const A = new Float32Array(L.length * 4), B = new Float32Array(L.length * 4);
    L.forEach((c, i) => { A.set(c.slice(0, 4), i * 4); B.set(c.slice(4, 8), i * 4); });
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = L.length;
    const cm = new THREE.ShaderMaterial({
      uniforms: { ...u, ...fogU, uTime: U.uTime, tC: U.tCloud, tN: U.tNoise },
      vertexShader: `attribute vec4 iA, iB; uniform vec4 uS; uniform float uTime; varying vec3 vW, vN, vP; varying vec4 vA, vB; ${LIFT}
        void main(){ vA = iA; vB = iB; vN = normal;
          vec2 p = (iA.xy - vec2(0., ${CZ}.)) / ${HALF}.; float r = max(abs(p.x), abs(p.y));
          float on = smoothstep(0., 1., clamp((uS.x * 1.3 - r - iB.y * .08) * 6., 0., 1.));
          vec3 sz = vec3(iA.z, 2.2 * iB.w, iA.w) * vec3(1., on, 1.);
          vP = position * sz; vec3 w = vec3(iA.x, ${(y0 + 1).toFixed(1)}, iA.y) + vP * step(.001, on);
          w.y += lift(iA.xy, uS.w, iB.y); w.xz += (vec2(iB.y, fract(iB.y * 7.)) - .5) * uS.w * 200.;
          vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: COMMON + FOG_GLSL + "varying vec3 vW;\n" + FOG + `uniform vec4 uS; uniform float uT, uTime; uniform vec3 uSun, uAmb, uKey; uniform sampler2D tC, tN;
        varying vec3 vN, vP; varying vec4 vA, vB;
        ${PATTERN}
        // share of a cell covered by a centred box of half size b, filtered
        float cells(vec2 q, vec2 b){ vec2 w = fwidth(q) + 1e-4; vec2 a = q - w * .5, c = q + w * .5;
          vec2 i = (floor(c) * 2. * b + clamp(fract(c) - .5 + b, vec2(0.), 2. * b)) - (floor(a) * 2. * b + clamp(fract(a) - .5 + b, vec2(0.), 2. * b)); i /= w; return i.x * i.y; }
        void main(){
          float kind = vB.x, sd = vB.y, grp = vB.z, live = uS.y * (1. - uS.z);
          vec2 f = vP.xz / vA.zw + .5, p = (vW.xz - vec2(0., ${CZ}.)) / ${HALF}.;
          vec3 hi, lo; float bit, mean; pattern(kind, sd, grp, live, vP.xz, f, p, vA.zw, hi, lo, bit, mean);
          vec3 terra = vec3(.16, .085, .05), red = vec3(.42, .04, .025);
          vec2 fw = fwidth(vP.xz / 9.); float farK = sat(max(fw.x, fw.y) * 1.4 - .35);
          float v = mix(bit, mean, farK * (kind < .5 ? .4 : kind > 1.5 && kind < 2.5 || kind > 4.5 && kind < 5.5 ? 0. : .85));
          vec3 flag = mix(lo, hi, v);
          // a border of officers in red or black
          vec2 e = (min(f, 1. - f)) * vA.zw; float edge = min(e.x, e.y), ew = fwidth(edge) + .01;
          float rim = (1. - smoothstep(2. - ew, 2. + ew, edge)) * min(1., 3. / ew);
          vec3 rimC = kind > 2.5 && kind < 3.5 || kind > .5 && kind < 1.5 ? red : kind > 3.5 && kind < 4.5 ? vec3(.1, .16, .12) : terra * .6;
          vec3 alb; float diff;
          vec3 Lk = normalize(uKey);
          if (vN.y > .5) {
            vec2 q = vP.xz / vec2(4., 6.);
            float men = cells(q, vec2(.36, .26));
            float shad = cells(q + Lk.xz * .25, vec2(.36, .3));
            vec3 soil = vec3(.17, .12, .08) * (1. - .6 * shad);
            alb = mix(soil, mix(flag, rimC, rim * .7), mix(men, .75, sat(fwidth(q.y) - .3)));
            alb *= .88 + .24 * hash12(floor(q)) * (1. - sat(fwidth(q.x) * 2.));
            diff = .55 + .45 * Lk.y;
          } else {
            float s = abs(vN.x) > .5 ? vP.z : vP.x, hgt = vP.y / (7. * vB.w);
            float men = cells(vec2(s / 3., .5), vec2(.34, .6));
            alb = mix(terra * .35, mix(terra, mix(flag, rimC, .7), step(.62, hgt)), men) * (.5 + .5 * hgt);
            diff = max(dot(vN, Lk), 0.);
          }
          // shadows of passing cloud
          float cl = .72 + .28 * smoothstep(.38, .55, texture2D(tC, vW.xz * .00035 + uTime * .004).r);
          vec3 c = alb * (uSun * diff * cl + uAmb);
          if (kind > 2.5 && kind < 3.5) c += hi * v * live * .25;
          if (kind > 4.5 && kind < 5.5) c += hi * v * .35;
          float fault = exp(-length(p - vec2(-.19, .06)) * 22.) * uS.z;
          c = c * (1. - uS.z * .3) + vec3(2.5, .25, .08) * fault * (.6 + .4 * sin(uTime * 8.));
          gl_FragColor = vec4(mix(c, fogged(c), .6), 1.);
        }`,
    });
    S.add(fxMesh(g, cm, 0));

    // ---- cast shadows of the companies on the ground
    const sg = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    sg.index = pl.index; sg.setAttribute('position', pl.attributes.position); sg.setAttribute('iA', g.attributes.iA); sg.setAttribute('iB', g.attributes.iB); sg.instanceCount = L.length;
    const sm = new THREE.ShaderMaterial({ uniforms: { ...u, uTime: U.uTime }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 iA, iB; uniform vec4 uS; uniform vec3 uKey; varying float vO;
        void main(){ vec2 p = (iA.xy - vec2(0., ${CZ}.)) / ${HALF}.; float r = max(abs(p.x), abs(p.y));
          vO = clamp((uS.x * 1.3 - r - iB.y * .08) * 6., 0., 1.) * (1. - sat1(uS.w * 8.));
          vec2 off = -uKey.xz / max(uKey.y, .25) * 2.2 * iB.w;
          vec2 w = iA.xy + position.xz * (iA.zw + abs(off)) + off * .5;
          gl_Position = projectionMatrix * viewMatrix * vec4(w.x, ${(y0 + 1.6).toFixed(1)}, w.y, 1.); }`.replace('void main', 'float sat1(float x){return clamp(x,0.,1.);}\nvoid main'),
      fragmentShader: 'varying float vO; void main(){ gl_FragColor = vec4(0., 0., 0., .5 * vO); }' });
    S.add(fxMesh(sg, sm, 2));

    // ---- files of soldiers standing proud of the nearer companies, each holding up a flag
    {
      const cap = S.R.q.look === 0 ? 0 : lo ? 6000 : 24000, F1 = [], F2 = [], F3 = [];
      const order = L.filter(c => c[1] > CZ - 350).sort((m, n) => n[1] - m[1]);
      // thin the files with distance so that the budget reaches the heart
      let area = 0; for (const c of order) area += c[2] * c[3];
      const pitch = Math.max(6, Math.sqrt(area / Math.max(cap, 1) / 2.5));
      if (cap) for (const c of order) {
        const nx = Math.max(1, Math.floor(c[2] / (pitch * 2.5))), nz = Math.max(1, Math.floor(c[3] / pitch));
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = ((i + 0.5) / nx - 0.5) * c[2], z = ((j + 0.5) / nz - 0.5) * c[3]; F1.push(c[0], c[1], c[2], c[3]); F2.push(c[4], c[5], c[6], c[7]); F3.push(x, z, c[2] / nx, pitch); }
      }
      if (F3.length) {
        // a file seen as one hedge of bodies under a row of raised flags: [x, y, part]
        const P = [], I = [];
        const quad = (x0, x1, ya, yb, part, z = 0) => { const o = P.length / 4; P.push(x0, ya, 0, part, x1, ya, 0, part, x1, yb, z, part, x0, yb, z, part); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
        quad(-0.5, 0.5, 0, 0.55, 0); quad(-0.5, 0.5, 0.55, 1, 1); quad(-0.5, 0.5, 1, 0.9, 2, 1);
        const rg = new THREE.InstancedBufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.length / 4 * 3), 3));
        rg.setAttribute('aQ', new THREE.Float32BufferAttribute(P, 4)); rg.setIndex(I);
        rg.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(F1), 4)); rg.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(F2), 4)); rg.setAttribute('iF', new THREE.InstancedBufferAttribute(new Float32Array(F3), 4));
        rg.instanceCount = F3.length / 4;
        const rm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...u, ...fogU, uTime: U.uTime, tC: U.tCloud },
          vertexShader: COMMON + `attribute vec4 aQ, iA, iB, iF; uniform vec4 uS; uniform float uT, uTime; uniform sampler2D tC; varying vec3 vW, vC; varying vec3 vQ; ${LIFT} ${PATTERN}
            void main(){ vec2 p0 = (iA.xy - vec2(0., ${CZ}.)) / ${HALF}.; float r = max(abs(p0.x), abs(p0.y));
              float on = clamp((uS.x * 1.3 - r - iB.y * .08) * 6., 0., 1.), live = uS.y * (1. - uS.z);
              vec2 at = iA.xy + iF.xy; vec3 hi, lo; float bit, mean;
              pattern(iB.x, iB.y, iB.z, live, iF.xy, iF.xy / iA.zw + .5, (at - vec2(0., ${CZ}.)) / ${HALF}., iA.zw, hi, lo, bit, mean);
              float hgt = min(iF.w * .6, 5.) * on, wav = sin(uTime * 6. + at.x * .3 + at.y) * (.3 + live);
              vec3 w = vec3(at.x + aQ.x * iF.z * .96, ${(y0 + 1).toFixed(1)} + 2.2 * iB.w * on + aQ.y * hgt, at.y - aQ.z * hgt * .45 + (aQ.w > .5 ? wav * .4 : 0.));
              w.y += lift(iA.xy, uS.w, iB.y); w.xz += (vec2(iB.y, fract(iB.y * 7.)) - .5) * uS.w * 200.;
              float cl = .72 + .28 * smoothstep(.38, .55, texture2D(tC, at * .00035 + uTime * .004).r);
              vC = (aQ.w < .5 ? vec3(.13, .075, .05) : mix(lo, hi, bit)) * cl; vC *= aQ.w > 1.5 ? 1.15 : aQ.w > .5 ? .8 : .5 + aQ.y;
              vQ = vec3(aQ.x * iF.z / 3., aQ.y, aQ.w); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
          fragmentShader: COMMON + FOG_GLSL + "varying vec3 vW;\n" + FOG + `uniform vec3 uSun, uAmb; varying vec3 vC; varying vec3 vQ;
            void main(){ float fw = fwidth(vQ.x), s = abs(fract(vQ.x) - .5);
              float gapw = vQ.z < .5 ? .28 : .36; if (fw < .5 && s > gapw + (vQ.z < .5 && vQ.y > .42 ? -.12 : 0.)) discard;
              vec3 c = vC * (uSun * .8 + uAmb); gl_FragColor = vec4(mix(c, fogged(c), .6), 1.); }` });
        S.add(fxMesh(rg, rm, 0));
      }
    }

    // ---- war standards over every legion, streaming in one wind
    const R = rng(4), poles = [];
    L.forEach((c, i) => { if (i % (lo ? 14 : 7) === 0 || c[4] === LOGIC && i % 3 === 0) poles.push(c); });
    for (let i = 0; i <= 24; i++) for (const s of [-1, 1]) { const t = (i / 24 * 2 - 1) * HALF; poles.push([t, CZ + s * (HALF + 25), 0, 0, 9, R(), 0, 2], [s * (HALF + 25), CZ + t, 0, 0, 9, R(), 0, 2]); }
    const fg = new THREE.InstancedBufferGeometry(), fp = [], fi = [];
    // pole and a cloth of 6x2 quads; z of the attribute marks cloth
    fp.push(-0.6, 0, 0, 0.6, 0, 0, 0.6, 1, 0, -0.6, 1, 0); fi.push(0, 1, 2, 0, 2, 3);
    for (let j = 0; j <= 2; j++) for (let i = 0; i <= 6; i++) { fp.push(i / 6, j / 2, 1); if (i < 6 && j < 2) { const a = 4 + j * 7 + i; fi.push(a, a + 1, a + 8, a, a + 8, a + 7); } }
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setIndex(fi);
    const PA = new Float32Array(poles.length * 4), PC = new Float32Array(poles.length * 3), col = new THREE.Color();
    const FC = { [MEM]: 0x8a1410, [ADD_]: 0xd89a20, [REG]: 0xe8e0d0, [LOGIC]: 0xc02010, [STORE]: 0x2a5a48, [SHOW]: 0x2a8a3a, [IO]: 0x1c3a6a, 9: 0x5a1210 };
    poles.forEach((c, i) => { PA.set([c[0] - c[2] / 2, c[1] + c[3] / 2, (c[4] === 9 ? 60 : 30 + c[7] * 12), c[5]], i * 4); col.set(c[4] === MEM && c[6] > 0.6 ? 0x16141a : FC[c[4]]); PC.set([col.r, col.g, col.b], i * 3); });
    fg.setAttribute('iP', new THREE.InstancedBufferAttribute(PA, 4)); fg.setAttribute('iC', new THREE.InstancedBufferAttribute(PC, 3)); fg.instanceCount = poles.length;
    const fm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...u, ...fogU, uTime: U.uTime },
      vertexShader: `attribute vec4 iP; attribute vec3 iC; uniform vec4 uS; uniform float uTime; varying vec3 vW, vC; varying float vF; ${LIFT}
        void main(){ vec2 p = (iP.xy - vec2(0., ${CZ}.)) / ${HALF}.; float r = min(max(abs(p.x), abs(p.y)), 1.);
          float on = clamp((uS.x * 1.3 - r) * 6., 0., 1.), h = iP.z * on; vec3 w = vec3(iP.x, ${(y0).toFixed(1)}, iP.y);
          if (position.z > .5) { float wv = sin(position.x * 6. - uTime * 7. + iP.w * 40.) * position.x;
            w += vec3(position.x * h * .42, h * (.55 + position.y * .43 + position.x * .12 * (1. - position.y)), wv * h * .08); vC = iC; vF = .75 + .35 * wv; if (position.x < .2) vC = mix(iC, vec3(.8, .6, .2), .0); }
          else { w += vec3(position.x * h * .025, position.y * h, 0.); vC = vec3(.05, .04, .03); vF = 1.; }
          w.y += lift(iP.xy, uS.w, iP.w); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`.replace(' if (position.x < .2) vC = mix(iC, vec3(.8, .6, .2), .0);', ''),
      fragmentShader: COMMON + FOG_GLSL + "varying vec3 vW;\n" + FOG + 'uniform vec3 uSun, uAmb; varying vec3 vC; varying float vF; void main(){ vec3 c = vC * vF * (uSun * .75 + uAmb * 1.2); gl_FragColor = vec4(mix(c, fogged(c), .6), 1.); }' });
    S.add(fxMesh(fg, fm, 0));

    // ---- the vanguard at the foot of the pyramid: single soldiers in open order
    const per = lo ? 10 : 16, rows = lo ? 8 : 14, blocks = 8, n = per * rows * blocks;
    const F = new Fleet('tb_qinman', n, { shadow: false }), Std = new Fleet('tb_standard', blocks * 2, { shadow: false }); S.fleets.push(F, Std); S.group.add(F.mesh, Std.mesh);
    const P = [];
    for (let b = 0; b < blocks; b++) for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) {
      const bx = (b - blocks / 2) * 62 + 31 + (b < blocks / 2 ? -14 : 14);
      P.push([bx + (i - per / 2) * (48 / per), -150 - j * (110 / rows) * 0.9 - 20, R(), (b + (j >> 2)) % 2 ? 0x24201e : 0xd8d0c0]);
    }
    // blocks torn from the pyramid
    const Bk = new Fleet('hewn', 160, { shadow: false }); S.fleets.push(Bk); S.group.add(Bk.mesh);
    const BP = Array.from({ length: 160 }, () => [R.range(-300, 300), R.range(-400, 100), R.range(0, 1), R.range(2, 14)]);
    let last = -1; const tmp = new THREE.Color();
    S.ticks.push((dt, t) => {
      const f = S.lv('formation'), up = S.lv('syzygy'), Mo = S.R.mood;
      u.uT.value += dt * (1 - S.lv('lockup')); u.uS.value.set(f, S.lv('computing'), S.lv('lockup'), up);
      u.uSun.value.set(Mo.sun).multiplyScalar(Mo.sunK * 0.62);
      u.uAmb.value.set(Mo.top).lerp(tmp.set(Mo.hor), 0.5).lerp(tmp.set(0xffffff), 0.25).multiplyScalar(0.55 + Mo.amb * 0.6);
      fogU.uFog.value.set(Mo.fog, Mo.fall);
      S.carry = up * 25;
      if (f !== last || up > 0) {
        last = f; F.begin(); Std.begin();
        if (f > 0) {
          for (const [x, z, q, c] of P) if (q < f) F.add(x, y0 + up * (30 + q * 60), z, 0, c, 2.2, up * q * 3, up * 2);
          for (let b = 0; b < blocks * 2; b++) { const k = b >> 1, x = (k - blocks / 2) * 62 + 31 + (k < blocks / 2 ? -14 : 14) + (b % 2 ? 27 : -27); if (f > 0.3) Std.add(x, y0 + up * 50, -165, 0, b % 2 ? 0x8a1410 : 0x18161a, 4); }
        }
        F.end(); Std.end();
      }
      Bk.mesh.visible = up > 0;
      if (up > 0) { Bk.begin(); BP.forEach(([x, z, q, s], i) => { const near = i < 30; Bk.add(near ? x * 0.1 : x, near ? 10 + up * (10 + q * 30) : -H + up * (60 + q * 200) + Math.sin(t + i) * 2, near ? z * 0.1 - 10 : z, t * 0.1 + i, 0x808080, near ? s * 0.16 : s * 0.8, t * 0.2 * q + i, i); }); Bk.end(); }
    });
  });
}

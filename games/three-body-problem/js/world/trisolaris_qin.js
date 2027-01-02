// Qin I: thirty million soldiers drawn up as the circuits of a computer.
import * as THREE from '../gfx/three.js';
import { shader, fxMesh, FOG, Fleet, U } from './common.js';
import { TX } from './trisolaris_kit.js';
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

// Metres of ground each drawn soldier stands on, and the height of his flag.
const PITCH = 3.2, TALL = PITCH * 2.4;

const COMMONQ = `uniform vec4 uS; uniform float uT, uTime;
float lift(vec2 p, float up, float s){ return up * (40. + 500. * smoothstep(-300., -2600., p.y)) * (.6 + .4 * sin(p.x * .004 + uTime * .3)) * (.7 + .6 * s); }
vec2 field(vec2 w){ return (w - vec2(0., ${CZ}.)) / ${HALF}.; }
float arrived(vec4 A, vec4 B){ vec2 p = field(A.xy); return clamp((uS.x * 1.3 - max(abs(p.x), abs(p.y)) - B.y * .08) * 6., 0., 1.); }
vec3 carried(vec3 w, vec4 A, vec4 B){ w.y += lift(A.xy, uS.w, B.y); w.xz += (vec2(B.y, fract(B.y * 7.)) - .5) * uS.w * 200.; return w; }`;

// Which flag each soldier holds up. q: metres from the company's centre, f: 0..1 across it, id: the soldier.
const PATTERN = `void pattern(float kind, float sd, float grp, float live, vec2 q, vec2 f, vec2 p, vec2 sz, vec2 id, out vec3 hi, out vec3 lo, out float bit, out float mean){
  vec3 black = vec3(.035, .032, .034), white = vec3(.66, .61, .52);
  hi = white; lo = black;
  float me = hash12(id + sd * 113.), me2 = hash12(id * 1.7 + sd * 57. + 3.);
  vec2 sq = floor(id / 4.), sid = sq + floor(sd * 97.);
  float go = step(.01, live);
  // surging waves that cross the whole field
  float wave = .5 + .5 * sin(length(p) * 22. - uT * 3.2 + sin(p.x * 7. + p.y * 5.) * 1.5);
  if (kind < .5) { // memory: each man holds several coloured flags
    float tick = floor(uT * (.4 + grp) + sd * 10.) * go;
    float word = hash12(vec2(sd * 91., tick * step(.6, hash12(vec2(grp, floor(uT * .7))))));
    float along = sz.x > sz.y ? f.x : f.y, nb = 8.;
    float bar = step(word * .8 + .1, hash12(vec2(floor(along * nb), sd * 37.)));
    float row = step(.25, hash12(vec2(floor(id.y / 3.), sd * 13.)));
    float k = mix(bar * (.6 + .4 * row), smoothstep(.3, .7, wave) * (.4 + .6 * bar) + .15 * wave, live * .6);
    mean = k; bit = step(me, k * .94 + .03);
    float hue = hash12(vec2(grp, 7.));
    vec3 dye = hue > .75 ? vec3(.55, .36, .1) : hue > .5 ? vec3(.1, .2, .36) : hue > .25 ? vec3(.42, .09, .05) : vec3(.14, .28, .16);
    if (hash12(vec2(grp, 3.)) > .6 && hash12(vec2(floor(along * nb), sd)) > .35) hi = dye;
  } else if (kind < 1.5) { // adders: carries rippling along the rows
    float run = sq.x - floor(uT * 8.) * go;
    mean = step(.5, hash12(vec2(floor(run / 2.), sq.y + sd * 50.))) * .9 + .05; bit = step(me, mean); hi = mix(white, vec3(.7, .48, .16), .6);
  } else if (kind < 2.5) { // registers: whole bars set and cleared
    float t2 = floor(uT * 3. + sd * 9.) * go;
    mean = step(.45, hash12(vec2(sd * 71., t2 + floor(f.y * 3.)))) * .9 + .05; bit = step(me, mean); hi = mix(white, vec3(.75, .5, .25), .3 + .3 * live);
  } else if (kind < 3.5) { // logic, restless as burning powder
    float t3 = floor(uT * 7. + me2 * 3.) * go;
    float pr = mix(.3 + .4 * sd, .1 + .8 * wave, live); mean = step(hash12(sid * 1.3 + t3), pr) * .8 + .1;
    bit = step(hash12(id + t3), mean); hi = mix(vec3(.75, .6, .4), vec3(.95, .5, .16), live * .7);
  } else if (kind < 4.5) { // scholars over pale paper
    mean = .6; bit = step(.4, me); hi = vec3(.6, .54, .4); lo = vec3(.16, .12, .09);
  } else if (kind < 5.5) { // display: a green bar of progress, red on a fault
    float prog = fract(uT * .05) * live; mean = step(p.x / 1.2 + .5, max(prog, .06));
    hi = mix(vec3(.12, .5, .1), vec3(.8, .06, .03), uS.z); lo = vec3(.04, .045, .04);
    if (uS.z > .1) mean = step(abs(p.x), .2) * step(.5, fract(uTime * 1.5));
    else if (p.y > .915 && live > .5) { // lesser indicators in every colour
      float ind = hash12(vec2(sd * 31., floor(uT * 1.5 + sd * 5.)));
      mean = step(.4, ind); hi = ind > .8 ? vec3(.7, .5, .1) : ind > .6 ? vec3(.12, .3, .6) : vec3(.6, .15, .08);
    }
    bit = step(me, mean * .95 + .015);
  } else { mean = mod(floor(sq.x / 2.) + floor(sq.y / 2.), 2.) * .85 + .07; bit = step(me, mean); hi = vec3(.5, .14, .08); }
  hi *= .8 + .35 * me2;
}`;

// Whether a soldier stands in this cell: lanes between squads and a ragged edge.
const STAND = `float stands(vec2 id, vec2 n, vec4 B){
  vec2 e = min(id, n - 1. - id); float edge = min(e.x, e.y), h = hash12(id + B.y * 71.);
  float lane = (mod(id.x + floor(B.y * 5.), 12.) < 1. && n.x > 14. ? 0. : 1.) * (mod(id.y + floor(B.y * 9.), 10.) < 1. && n.y > 12. ? 0. : 1.);
  if (B.x > 3.5 && B.x < 4.5) lane *= step(.5, mod(id.y, 2.));
  return lane * step(edge < .5 ? .3 : .03, h);
}`;

const LIGHTQ = `uniform vec3 uSun, uAmb, uKey; uniform sampler2D tC, tN;
float cloudShade(vec2 w){ return .7 + .3 * smoothstep(.38, .55, texture2D(tC, w * .00035 + uTime * .004).r); }
// air between the eye and the far ranks
vec3 afar(vec3 c, vec3 w){ float d = length(w - cameraPosition); c = mix(c, fogged(c), .6); return mix(c, uFogC * 1.05, (1. - exp(-max(d - 150., 0.) * .0002)) * .4); }
vec3 fault(vec3 c, vec2 p, float kind, float v, float live, vec3 hi){
  if (kind > 2.5 && kind < 3.5) c += hi * v * live * .12;
  if (kind > 4.5 && kind < 5.5) c += hi * v * .22;
  float f = exp(-length(p - vec2(-.19, .06)) * 22.) * uS.z;
  return c * (1. - uS.z * .3) + vec3(2.5, .25, .08) * f * (.6 + .4 * sin(uTime * 8.));
}
const vec3 ARMOUR = vec3(.13, .09, .07);`;

const ROADS = `float roads(vec2 p, out float bx, out float bz){
  bx = min(abs(p.x) - .022, abs(abs(p.x) - .5) - .02); bz = min(min(abs(abs(p.y) - .5) - .02, abs(p.y - .77) - .018), abs(abs(p.y) - .265) - .012 + step(.47, abs(p.x)));
  bx = min(bx, abs(abs(p.x) - .265) - .012 + step(.47, abs(p.y)));
  if (max(abs(p.x), abs(p.y)) < .25) bx = 1.;
  return min(bx, bz);
}`;

const inst = (base, attrs, n) => {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index;
  for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
  for (const k in attrs) g.setAttribute(k, attrs[k].isBufferAttribute ? attrs[k] : new THREE.InstancedBufferAttribute(attrs[k][0], attrs[k][1]));
  g.instanceCount = n; return g;
};

export function humanComputer(S, H) {
  S.need.add('hewn');
  S.after(() => {
    const L = layout(), y0 = -H, lo = S.k.lo, look = S.R.q.look, Y = (y0 + 0.6).toFixed(1);
    // the vanguard drawn up at the foot of the pyramid
    for (let b = 0; b < 8; b++) { const x = (b - 4) * 62 + 31 + (b < 4 ? -14 : 14); L.push([x, -215, 50, 90, b % 2 ? REG : MEM, (b * 0.37 + 0.11) % 1, 0.3 + b * 0.05, 1]); }
    const u = { uS: { value: new THREE.Vector4() }, uT: { value: 0 }, uSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uKey: U.uKey };
    const fogU = { uFogC: { value: S.R.scene.fog.color }, uFog: { value: new THREE.Vector2(0.0002, 0.001) } };
    const all = { ...u, ...fogU, uTime: U.uTime, tC: U.tCloud, tN: U.tNoise, tHost: { value: TX.host }, tRanks: { value: TX.ranks } };
    const HEAD = COMMON + FOG_GLSL + 'varying vec3 vW;\n' + FOG + COMMONQ + LIGHTQ;

    // ---- the parade ground: trodden earth, the pale roads of the bus and the cavalry on them
    const gm = shader(S, FOG + `uniform vec4 uS; uniform float uT; uniform vec3 uSun, uAmb; uniform sampler2D tEarth; ${ROADS}
      void main(){
        vec2 p = (vW.xz - vec2(0., ${CZ}.)) / ${HALF}.; float r = max(abs(p.x), abs(p.y));
        float aa = max(fwidth(p.x), fwidth(p.y)), live = uS.y * (1. - uS.z);
        float n = texture2D(tC, vW.xz * .0011).r, n2 = texture2D(tN, vW.xz * .013).r;
        float grit = dot(texture2D(tEarth, vW.xz * .02).rgb, vec3(.33)) * .6 + dot(texture2D(tEarth, vW.xz * .0031 + .3).rgb, vec3(.33)) * .4;
        grit = clamp(grit * 3., .5, 1.6);
        vec3 earth = vec3(.19, .14, .095) * (.75 + .5 * n) * (.9 + .2 * n2) * grit;
        float bx, bz, rd = roads(p, bx, bz);
        float road = 1. - smoothstep(-aa - .002, aa + .002, rd + (n2 - .5) * .004);
        bool vert = bx < bz; float along = vert ? p.y : p.x, across = vert ? p.x : p.y;
        // ruts worn along the road
        float rut = texture2D(tN, vec2(along * 3., across * 160.)).g;
        float lane = floor(across * 420.), dir = mod(floor(lane / 3.), 2.) * 2. - 1.;
        float ride = along * 260. - dir * uT * (.3 + 5. * live) * (.8 + .4 * hash12(vec2(lane, 2.))) + hash12(vec2(lane, 1.)) * 9.;
        vec2 rc2 = vec2(fract(ride) - .5, fract(across * 420.) - .5);
        float troop = step(mix(.8, .45, live), hash12(vec2(floor(ride / 14.), floor(lane / 3.))));
        float rider = troop * step(.35, hash12(vec2(floor(ride), lane))) * smoothstep(.5, .3, length(rc2 * vec2(1.1, 1.6)));
        rider = mix(rider, troop * .14, sat(aa * 900. - .3));
        float dust = texture2D(tC, vec2(along * 4. - dir * uT * .03, across * 20.)).r;
        vec3 rc = vec3(.29, .225, .155) * (.8 + .4 * dust) * (.85 + .3 * rut) * mix(1., grit, .6);
        rc = mix(rc, vec3(.045, .032, .026), rider * .9);
        vec3 c = mix(earth, rc, road);
        float pulse = pow(.5 + .5 * sin(along * 30. * dir - uT * 5.), 8.) * live;
        vec3 lit = c * (uSun * .75 + uAmb) + vec3(1., .62, .25) * pulse * road * .18;
        float edge = 1. - smoothstep(1., 1.1, r + (n - .5) * .08);
        gl_FragColor = vec4(mix(lit, fogged(lit), .6), edge * mix(.5, 1., sat(uS.x * 2.)));
      }`, { ...u, ...fogU, tEarth: { value: TX.scree } }, { transparent: true, depthWrite: false });
    const ground = S.add(fxMesh(new THREE.PlaneGeometry(2800, 2800).rotateX(-Math.PI / 2), gm, 1)); ground.position.set(0, y0 + 0.4, CZ);

    const A = new Float32Array(L.length * 4), B = new Float32Array(L.length * 4);
    L.forEach((c, i) => { A.set(c.slice(0, 4), i * 4); B.set(c.slice(4, 8), i * 4); });
    const iA = new THREE.InstancedBufferAttribute(A, 4), iB = new THREE.InstancedBufferAttribute(B, 4);
    const pl = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

    // ---- each company seen from above: men, flags and the shadows they throw
    const cm = new THREE.ShaderMaterial({ uniforms: all, transparent: true, depthWrite: false,
      vertexShader: COMMON + COMMONQ + `attribute vec4 iA, iB; varying vec3 vW; varying vec2 vP; varying vec4 vA, vB; varying float vOn;
        void main(){ vA = iA; vB = iB; vOn = arrived(iA, iB);
          vP = position.xz * (iA.zw + 16.); vec3 w = carried(vec3(iA.x + vP.x, ${Y}, iA.y + vP.y), iA, iB);
          vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); if (vOn <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: HEAD + PATTERN + STAND + `uniform sampler2D tHost; varying vec2 vP; varying vec4 vA, vB; varying float vOn;
        void main(){
          float kind = vB.x, live = uS.y * (1. - uS.z);
          vec2 n = max(floor(vA.zw / ${PITCH.toFixed(2)}), 1.), q = (vP + vA.zw * .5) / ${PITCH.toFixed(2)}, id = floor(q);
          float fw = max(fwidth(q.x), fwidth(q.y));
          vec2 in_ = min(q, n - q); float inside = sat(min(in_.x, in_.y) / max(fw, .05) + .5);
          vec3 Lk = normalize(uKey);
          // shadow thrown past the company
          vec2 off = -Lk.xz / max(Lk.y, .3) * 1.1, qs = q - off, is = min(qs, n - qs);
          float thrown = smoothstep(-.6, .6, min(is.x, is.y));
          vec2 uv = q / 8. + floor(vB.y * 8.) / 8.;
          vec3 T = texture2D(tHost, uv).rgb, Ts = texture2D(tHost, uv - off * .06).rgb;
          float near = 1. - sat(fw * 1.5 - .4);
          float here = mix(.86, (inside > .5 ? stands(id, n, vB) : 0.), near);
          float arrive = mix(vOn, step(hash12(id + 9.), vOn), near);
          here *= arrive * mix(inside, 1., near);
          vec2 f = clamp(q / n, 0., 1.), p = field(vA.xy + vP);
          vec3 hi, lo; float bit, mean; pattern(kind, vB.y, vB.z, live, vP, f, p, vA.zw, id, hi, lo, bit, mean);
          float v = mix(mean, bit, 1. - sat(fw * 1.2 - .5));
          vec3 flag = mix(lo, hi, v);
          float fg = sat(T.g * mix(1.25, 1., near)), bg = min(T.r, 1. - fg), body = bg * here, cloth = fg * here, cover = sat(body + cloth);
          float cl = cloudShade(vW.xz);
          float diff = .7 + .5 * Lk.y;
          vec3 man = (ARMOUR * bg * T.b * 1.6 + flag * fg * (.6 + T.b * .8)) * here / max(cover, 1e-3);
          vec3 c = fault(man * (uSun * diff * cl + uAmb), p, kind, v, live, hi);
          float sh = mix(max(thrown, inside) * .7, sat((Ts.r + Ts.g) * 1.3) * .7 * max(thrown, inside) + inside * .2, near) * vOn;
          float a = cover + (1. - cover) * sh;
          gl_FragColor = vec4(afar(c, vW) * cover / max(a, 1e-3) + vec3(.01, .01, .015) * (1. - cover / max(a, 1e-3)), a);
        }` });
    S.add(fxMesh(inst(pl, { iA, iB }, L.length), cm, 2));

    // ---- ranks standing in the nearer companies
    const cap = look === 0 ? 0 : lo ? 9000 : 40000;
    if (cap) {
      const order = L.filter(c => c[1] > CZ - 400).sort((m, n) => n[1] - m[1]);
      // ranks thin out with distance from the pyramid; each card is cut into runs of a few men
      const RUN = 8, F1 = [], F2 = [], F3 = [];
      let budget = cap;
      const want = order.map(c => { const d = Math.max(0, -c[1] - 200), gap = 1 + Math.floor(d / 260); return [c, gap, Math.ceil(Math.floor(c[3] / PITCH) / gap) * Math.ceil(Math.floor(c[2] / PITCH) / RUN)]; });
      const total = want.reduce((s, w) => s + w[2], 0), thin = Math.max(1, total / cap);
      for (const [c, gap0] of want) {
        const nx = Math.floor(c[2] / PITCH), nz = Math.floor(c[3] / PITCH), gap = Math.max(1, Math.round(gap0 * thin));
        for (let j = nz - 1; j >= 0 && budget > 0; j -= gap) for (let i = 0; i < nx; i += RUN) {
          F1.push(c[0], c[1], c[2], c[3]); F2.push(c[4], c[5], c[6], c[7]); F3.push(i, j, Math.min(RUN, nx - i), gap); budget--;
        }
      }
      const card = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
      const rm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: all,
        vertexShader: COMMON + COMMONQ + `attribute vec4 iA, iB, iF; varying vec3 vW; varying vec2 vQ; varying vec4 vA, vB, vF;
          void main(){ vA = iA; vB = iB; vF = iF; float on = arrived(iA, iB);
            vQ = vec2(iF.x + position.x * iF.z, position.y);
            vec2 at = iA.xy - iA.zw * .5 + vec2(vQ.x, iF.y + .5) * ${PITCH.toFixed(2)};
            float h = ${TALL.toFixed(2)} * on;
            vec3 w = carried(vec3(at.x, ${Y} + position.y * h, at.y - position.y * h * .35), iA, iB);
            vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); if (on <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
        fragmentShader: HEAD + PATTERN + STAND + `uniform sampler2D tRanks; varying vec2 vQ; varying vec4 vA, vB, vF;
          void main(){
            float live = uS.y * (1. - uS.z), row = floor(hash12(vec2(vF.y, vB.y)) * 2.);
            float sway = sin(uTime * (3. + 5. * live) + vQ.x * 1.7 + vF.y) * (.02 + .06 * live) * smoothstep(.6, 1., vQ.y);
            vec2 uv = vec2((vQ.x + sway + floor(vB.y * 16. + vF.y * 5.)) / 16., (row + clamp(1. - vQ.y, .01, .99)) * .5);
            vec3 T = texture2D(tRanks, uv).rgb;
            float fw = fwidth(vQ.x), cov = T.r + T.g;
            vec2 n = max(floor(vA.zw / ${PITCH.toFixed(2)}), 1.), id = vec2(floor(vQ.x + .2), vF.y);
            float cut = mix(.45, .2, sat(fw * 1.5));
            if (cov < cut || stands(id, n, vB) < .5) discard;
            vec2 q = (id + .5) * ${PITCH.toFixed(2)} - vA.zw * .5, p = field(vA.xy + q);
            vec3 hi, lo; float bit, mean; pattern(vB.x, vB.y, vB.z, live, q, (id + .5) / n, p, vA.zw, id, hi, lo, bit, mean);
            float v = mix(bit, mean, sat(fw - .5));
            vec3 Lk = normalize(uKey);
            float fl = sat(T.g / max(cov, 1e-3) * mix(1., 1.8, sat(fw)));
            vec3 alb = mix(ARMOUR * 1.5, mix(lo, hi, v), fl) * (.4 + T.b * 1.1);
            // men deep in the ranks stand in one another's shade
            float deep = mix(.55, 1., sat(vQ.y * 1.6)) * (vF.y > n.y - 1.5 ? 1.15 : .9);
            float diff = (.6 + .5 * sat(Lk.z * .8 + .5)) * deep;
            vec3 c = fault(alb * (uSun * diff * cloudShade(vW.xz) + uAmb * deep), p, vB.x, v, live, hi);
            gl_FragColor = vec4(afar(c, vW), 1.);
          }` });
      S.add(fxMesh(inst(card, { iA: [new Float32Array(F1), 4], iB: [new Float32Array(F2), 4], iF: [new Float32Array(F3), 4] }, F3.length / 4), rm, 0));
    }

    // ---- standards over the legions and pennants over the companies, all in one wind
    const R = rng(4), poles = [];
    L.forEach((c, i) => {
      const big = i % 9 === 0 || c[4] === LOGIC && i % 3 === 0;
      if (big) poles.push([c[0] - c[2] / 2, c[1] + c[3] / 2, 22 + c[7] * 5, c[5], c[4] === MEM && c[6] > 0.5 ? 9 : c[4]]);
      const k = lo ? i % 2 : 1 + (i % 2);
      for (let j = 0; j < k; j++) poles.push([c[0] + R.range(-0.5, 0.5) * c[2], c[1] + R.range(-0.5, 0.5) * c[3], R.range(11, 15), R(), R() < 0.5 ? c[4] : 8]);
    });
    for (let i = 0; i <= 40; i++) for (const s of [-1, 1]) { const t = (i / 40 * 2 - 1) * HALF; poles.push([t, CZ + s * (HALF + 25), 40, R(), 9], [s * (HALF + 25), CZ + t, 40, R(), 9]); }
    const fp = [], fi = [], NX = lo ? 3 : 6;
    fp.push(-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0); fi.push(0, 1, 2, 0, 2, 3);
    for (let j = 0; j <= 2; j++) for (let i = 0; i <= NX; i++) { fp.push(i / NX, j / 2, 1); if (i < NX && j < 2) { const a = 4 + j * (NX + 1) + i; fi.push(a, a + 1, a + NX + 2, a, a + NX + 2, a + NX + 1); } }
    const fb = new THREE.BufferGeometry(); fb.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fb.setIndex(fi);
    const PA = new Float32Array(poles.length * 4), PC = new Float32Array(poles.length * 3), col = new THREE.Color();
    const FC = { [MEM]: 0x7a1c14, [ADD_]: 0xb08030, [REG]: 0xc8c0b0, [LOGIC]: 0x9a2414, [STORE]: 0x34503e, [SHOW]: 0x3a6a34, [IO]: 0x2a3a5a, 8: 0x8a2a1a, 9: 0x1c1a1e };
    poles.forEach((c, i) => { PA.set(c.slice(0, 4), i * 4); col.set(FC[c[4]]).multiplyScalar(0.8 + c[3] * 0.4); PC.set([col.r, col.g, col.b], i * 3); });
    const fm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: all,
      vertexShader: COMMON + COMMONQ + `attribute vec4 iP; attribute vec3 iC; varying vec3 vW, vC, vU;
        void main(){ vec2 p = field(iP.xy); float r = min(max(abs(p.x), abs(p.y)), 1.);
          float on = clamp((uS.x * 1.3 - r) * 6., 0., 1.), h = iP.z * on; vec3 w = vec3(iP.x, ${Y}, iP.y);
          float small = step(h, 18. * on + .01);
          if (position.z > .5) {
            float x = position.x, len = h * mix(.36, .45, small), tall = h * mix(.22, .16, small);
            float wv = sin(x * 7. - uTime * 8. + iP.w * 40. + position.y) * x + sin(x * 13. - uTime * 12. + iP.w * 9.) * x * .4;
            float taper = mix(1., mix(.75, .1, small), x);
            w += vec3(x * len, h - tall * (.5 + (.5 - position.y) * taper) - x * x * tall * .3, wv * len * .12 + x * len * .3);
            vC = iC; vU = vec3(x, position.y, 1. - small);
          } else { w += vec3(position.x * max(h * .018, .25), position.y * h, 0.); vC = vec3(.06, .045, .035); vU = vec3(0., 0., -1.); }
          w.y += lift(iP.xy, uS.w, iP.w); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: HEAD + `varying vec3 vC, vU;
        void main(){ vec3 c = vC; float f = 1.;
          if (vU.z > -.5) {
            if (vU.z > .5 && vU.x > 1. - .25 * (1. - abs(vU.y * 2. - 1.))) discard; // swallow tail
            f = .8 + .3 * sin(vU.x * 7. - uTime * 8. + vU.y + vW.x * .1);
            if (vU.z > .5) { float rim = step(min(min(vU.y, 1. - vU.y), vU.x * 1.6), .12); c = mix(c, vec3(.5, .36, .14), rim * .7); }
          }
          c *= f * (uSun * .7 * cloudShade(vW.xz) + uAmb * 1.1); gl_FragColor = vec4(afar(c, vW), 1.); }` });
    S.add(fxMesh(inst(fb, { iP: [PA, 4], iC: [PC, 3] }, poles.length), fm, 0));

    // ---- dust raised by the cavalry and by thirty million feet
    if (look > 0) {
      const dm = shader(S, FOG + `uniform vec4 uS; uniform float uT; uniform vec3 uSun, uAmb; uniform float uH; ${ROADS}
        void main(){ vec2 p = (vW.xz - vec2(0., ${CZ}.)) / ${HALF}.; float bx, bz, rd = roads(p - vec2(.012, .004) * uH, bx, bz);
          float live = uS.y * (1. - uS.z);
          vec2 w = vW.xz * .0022 + vec2(-uTime * .012, uTime * .004) + uH;
          float n = texture2D(tC, w).r * .65 + texture2D(tC, w * 3.7).g * .35;
          float a = (1. - smoothstep(-.01, .05 + uH * .03, rd)) * (.25 + .75 * live) + .18 * live;
          a *= smoothstep(.35, .75, n) * uS.x * (1. - smoothstep(.95, 1.1, max(abs(p.x), abs(p.y))));
          vec3 c = vec3(.42, .33, .24) * (uSun * .7 + uAmb);
          gl_FragColor = vec4(mix(c, fogged(c), .6), a * .3); }`, { ...u, ...fogU, uH: { value: 0 } }, { transparent: true, depthWrite: false });
      for (let i = 0; i < (lo ? 1 : 2); i++) {
        const m = i ? dm.clone() : dm; if (i) { m.uniforms = { ...dm.uniforms, uH: { value: 1 } }; }
        const o = S.add(fxMesh(new THREE.PlaneGeometry(2700, 2700).rotateX(-Math.PI / 2), m, 3)); o.position.set(0, y0 + 8 + i * 14, CZ);
      }
    }

    // blocks torn from the pyramid
    const Bk = new Fleet('hewn', 160, { shadow: false }); S.fleets.push(Bk); S.group.add(Bk.mesh);
    const BP = Array.from({ length: 160 }, () => [R.range(-300, 300), R.range(-400, 100), R.range(0, 1), R.range(2, 14)]);
    const tmp = new THREE.Color();
    S.ticks.push((dt, t) => {
      const f = S.lv('formation'), up = S.lv('syzygy'), Mo = S.R.mood;
      u.uT.value += dt * (1 - S.lv('lockup')); u.uS.value.set(f, S.lv('computing'), S.lv('lockup'), up);
      u.uSun.value.set(Mo.sun).multiplyScalar(Mo.sunK * 0.62);
      u.uAmb.value.set(Mo.top).lerp(tmp.set(Mo.hor), 0.5).lerp(tmp.set(0xffffff), 0.25).multiplyScalar(0.55 + Mo.amb * 0.6);
      fogU.uFog.value.set(Mo.fog, Mo.fall);
      S.carry = up * 25;
      Bk.mesh.visible = up > 0;
      if (up > 0) { Bk.begin(); BP.forEach(([x, z, q, s], i) => { const near = i < 30; Bk.add(near ? x * 0.1 : x, near ? 10 + up * (10 + q * 30) : -H + up * (60 + q * 200) + Math.sin(t + i) * 2, near ? z * 0.1 - 10 : z, t * 0.1 + i, 0x808080, near ? s * 0.16 : s * 0.8, t * 0.2 * q + i, i); }); Bk.end(); }
    });
  });
}

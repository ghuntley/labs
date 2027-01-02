// Journeys through open space, across the face of a proton, and inside an accelerator.
import { PI, N, THREE, rng, shader, fxMesh, ADD, Fleet, U } from './common.js';
import { Geo, TX, need } from './redcoast_kit.js';
import { vn } from './redcoast_land.js';

function course(S, mood, over) {
  S.setMood(mood, over); S.zone(-50, -6000, 50, 50); S.start(0, 0, N, { fy: 0 });
  S.L.amb = 'space'; S.L.surface = 'none'; S.refl = null; S.castShadow = false; S.style('none', 0);
  S.cam('open', [30, 15, 50], [0, 0, -300], 60);
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), C = (c, k = 1) => ({ value: new THREE.Color(c).multiplyScalar(k) });

// Fine streaks of dust that stream past the flyer for ever.
function stream(S, n, c, { spread = 70, len = 320, streak = 3, gain = 1, clear = 6 } = {}) {
  S.after(() => {
    const R = rng(5), m = Math.round(n * Math.max(0.4, S.dens)), G = new Geo();
    for (let i = 0; i < m; i++) { const p = [R(), R(), R()], s = R(), b = G.k; for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) G.v(...p, s, 0, 0, u, v); G.q(b, b + 1, b + 2, b + 3); }
    const mat = new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uC: C(c, gain), uK: { value: new THREE.Vector4(spread, len, streak, clear) } },
      vertexShader: `uniform vec4 uK; varying vec2 vU; varying float vA;
        void main(){ vec3 b = vec3(uK.x * 2., uK.x * 1.4, uK.y); vec3 p = mod(position * b - cameraPosition, b) - b * .5; p.z -= uK.y * .42;
          float d = length(p); vec3 w = cameraPosition + p; vec3 side = normalize(cross(vec3(0., 0., 1.), p));
          float wd = max(.035, d * .0016) * (.6 + normal.x);
          w += side * uv.x * wd; w.z += uv.y * uK.z * (.5 + normal.x);
          vU = uv; vA = (1. - smoothstep(uK.y * .4, uK.y * .9, d)) * smoothstep(uK.w, uK.w * 3., length(p.xy)) * (.3 + normal.x * .7);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: 'uniform vec3 uC; varying vec2 vU; varying float vA; void main(){ float a = (1. - abs(vU.x)) * sin(vU.y * 3.1416); gl_FragColor = vec4(uC * a * a * vA, 1.); }' });
    S.add(fxMesh(G.build(), mat));
  });
}
// The band of the galaxy, drawn once around the whole sky.
function galaxy(S, { gain = 1, tilt = [0.5, 0.3, 0.8], a = 0x8090c0, b = 0xd0a080 } = {}) {
  need(S, 'deck');
  S.after(() => {
    const m = shader(S, `uniform vec3 uAx, uA, uB; uniform float uG; uniform sampler2D tD;
      void main(){ vec3 d = normalize(vL); float h = dot(d, uAx); vec3 t1 = normalize(cross(uAx, vec3(0., 1., .3))), t2 = cross(uAx, t1);
        vec2 p = vec2(atan(dot(d, t2), dot(d, t1)) / 6.2832, h);
        float n = texture2D(tD, p * vec2(3., 1.2)).g, n2 = texture2D(tD, p * vec2(9., 3.)).b, n3 = texture2D(tD, p * vec2(5., 2.) + .3).g;
        float core = exp(-pow(abs(p.x - .1) * 5., 2.));
        float band = exp(-abs(h + (n - .5) * .25) * (7. - core * 3.));
        float dust = smoothstep(.45, .7, n3 + n2 * .3 - .1) * exp(-abs(h) * 16.);
        vec3 c = mix(uA, uB, sat(core + (n - .5))) * band * (.25 + n * 1.3) * (.6 + n2 * .8) * (1. - dust * .85) * (1. + core * 1.5);
        vec2 g = floor(p * vec2(2400., 400.)); float s = hash12(g); c += vec3(.8, .85, 1.) * step(.985, s) * band * (s - .985) * 40.;
        gl_FragColor = vec4(c * uG, 1.); }`, { uAx: { value: V3(...tilt).normalize() }, uA: C(a), uB: C(b), uG: { value: gain }, tD: { value: TX.deck } }, { ...ADD, side: THREE.BackSide });
    const o = S.add(fxMesh(new THREE.SphereGeometry(6000, 32, 16), m, -5)); S.ticks.push((dt, t, cam) => o.position.copy(cam.position));
  });
}

// ---------------------------------------------------------------- worlds
const NOISE3 = `
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fb3(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= .5; } return s / .9375; }
`;
// A planet lit from `sun`. o: air colour, airK thickness, bump relief, ring [inner, outer] in radii, earth.
function planet(S, name, x, y, z, r, sun, { air = 0x000000, airK = 0, airH = 0.06, bump = 0, gain = 1, tilt = [0, 0, 0.2], spin = 0.01, turn = 0, ring, dusk = 0xff6030, wrap = 0.1, drift = 0, tint = [1, 1, 1] } = {}) {
  const earth = name === 'earth'; need(S, name, ...(earth ? ['earth_data'] : []));
  const h = { x, y, z, r };
  S.after(() => {
    const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.set(...tilt, 'ZXY'); S.add(grp); h.obj = grp;
    const L = { value: V3(0, 0, 1) }, seg = S.k.lo ? 40 : r > 60 ? 96 : 64;
    const u = { tP: { value: TX[name] }, tE: { value: TX.earth_data || null }, uL: L, uAir: C(air), uDusk: C(dusk), uK: { value: new THREE.Vector4(gain, airK, bump, wrap) }, uRing: { value: new THREE.Vector4(ring ? ring[0] : 0, ring ? ring[1] : 0, 0, 0) }, uC: { value: V3(x, y, z) }, uUp: { value: V3(0, 1, 0).applyEuler(grp.rotation) }, uRad: { value: r }, uTint: { value: V3(...tint) } };
    const m = shader(S, RING + `uniform sampler2D tP, tE; uniform vec3 uL, uAir, uDusk, uC, uUp; uniform vec4 uK, uRing; uniform float uRad; uniform vec3 uTint;
      void main(){ vec2 uv = vec2(vU.x, 1. - vU.y); vec3 n = normalize(vN), V = normalize(cameraPosition - vW);
        vec3 alb = texture2D(tP, uv).rgb * uTint; float geo = dot(n, uL);
        if (uK.z > 0.) { vec2 e = vec2(1.5 / 1024., 1.5 / 512.); float h0 = luma(alb), hx = luma(texture2D(tP, uv + vec2(e.x, 0.)).rgb), hy = luma(texture2D(tP, uv + vec2(0., e.y)).rgb);
          vec3 T = normalize(cross(uUp, n) + 1e-5), B = cross(n, T); n = normalize(n - (T * (hx - h0) - B * (hy - h0)) * uK.z); }
        float l = sat((dot(n, uL) + uK.w) / (1. + uK.w)) * smoothstep(-.12 - uK.w, .12, geo);
        vec3 lit = mix(vec3(1.), uDusk, (1. - smoothstep(-.05, .35, geo)) * uK.y * .8);
        vec3 c;
        ${earth ? `vec3 E = texture2D(tE, uv).rgb; vec2 cu = uv + vec2(uTime * .0015, 0.); float cl = texture2D(tE, cu).r, cs = texture2D(tE, cu + vec2(.004, .002)).r;
          alb *= vec3(1.1, 1.15, 1.3) * 1.3;
          float spec = pow(sat(dot(reflect(-uL, n), V)), 60.) * E.b * (1. - cl);
          c = alb * l * lit * (1. - cs * .5) + vec3(1., .9, .75) * spec * 1.5;
          c += vec3(1., .7, .35) * E.g * smoothstep(.1, -.2, geo) * .8 * (1. - cl * .7);
          c = mix(c, vec3(1.) * l * lit * 1.1, cl * .92);` : 'c = alb * l * lit;'}
        ${ring ? `float dn = dot(uL, uUp); vec3 q = vW - uC; float t = -dot(q, uUp) / dn; if (t > 0.) { float rr = length(q + uL * t) / uRad; c *= 1. - ringA((rr - uRing.x) / (uRing.y - uRing.x)) * .8; }` : ''}
        float fr = pow(1. - sat(dot(normalize(vN), V)), 2.5);
        c = c * uK.x + uAir * uK.y * (fr * .9 + .06) * smoothstep(-.25, .5, geo) * mix(uDusk, vec3(1.), smoothstep(-.1, .4, geo));
        c += alb * .012;
        gl_FragColor = vec4(c, 1.); }`, u);
    const body = fxMesh(new THREE.SphereGeometry(r, seg, seg >> 1), m, 0); body.rotation.y = turn; grp.add(body);
    if (airK > 0) {
      const R2 = r * (1 + airH);
      const am = shader(S, `uniform vec3 uL, uAir, uDusk, uC; uniform vec4 uK; uniform float uRad;
        void main(){ vec3 V = normalize(vW - cameraPosition); vec3 q = uC - cameraPosition; float t = dot(q, V); vec3 p = cameraPosition + V * t - uC; float d = length(p) / uRad;
          float hgt = max(d - 1., 0.) / ${airH.toFixed(3)}; float a = exp(-hgt * 4.5) * smoothstep(1., .7, hgt) * smoothstep(.9, 1., d);
          float s = dot(normalize(p), uL); float day = smoothstep(-.35, .4, s), fwd = pow(sat(dot(V, uL)), 8.);
          vec3 c = mix(uDusk, uAir, smoothstep(-.15, .35, s)) * (day + fwd * 1.5);
          gl_FragColor = vec4(c * a * uK.y * 1.6, 1.); }`, u, { ...ADD, side: THREE.BackSide });
      grp.add(fxMesh(new THREE.SphereGeometry(R2, 64, 32), am, 2));
    }
    if (ring) {
      const rm = shader(S, RING + `uniform vec3 uL, uC, uUp; uniform vec4 uRing; uniform float uRad;
        void main(){ float rr = length(vL.xy) / uRad, t = (rr - uRing.x) / (uRing.y - uRing.x), a = ringA(t);
          vec3 q = vW - uC; float b = dot(q, uL), cc = dot(q, q) - uRad * uRad; float sh = b < 0. ? smoothstep(-.02, .06, -(b * b - cc) / (uRad * uRad)) : 1.;
          vec3 V = normalize(cameraPosition - vW); float fwd = pow(sat(dot(-V, uL)), 4.);
          vec3 col = mix(vec3(.55, .47, .38), vec3(.95, .86, .72), ringN(t * 7.)) * (.35 + .9 * abs(dot(uL, uUp)) + .25) * (1. + fwd * 1.5 * (1. - a));
          gl_FragColor = vec4(col * (.03 + sh * 1.1), a * .92); }`, u, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const o = fxMesh(new THREE.RingGeometry(r * ring[0], r * ring[1], 128, 1), rm, 1); o.rotation.x = -PI / 2; grp.add(o);
    }
    S.ticks.push((dt, t, cam) => {
      grp.position.z = z + Math.min(0, cam.position.z) * drift; u.uC.value.copy(grp.position);
      L.value.copy(sun).sub(grp.position).normalize(); body.rotation.y += dt * spin;
    });
  });
  return h;
}
const RING = `float ringN(float t){ float i = floor(t), f = fract(t); return mix(hash12(vec2(i, 3.)), hash12(vec2(i + 1., 3.)), f * f * (3. - 2. * f)); }
float ringA(float t){ if (t < 0. || t > 1.) return 0.;
  float a = t < .22 ? .25 : t < .62 ? .95 : t < .68 ? .06 : t < .93 ? .7 : .0; if (abs(t - .86) < .008) a = .1; if (abs(t - .975) < .006) a = .5;
  return a * (.55 + .45 * ringN(t * 90.)) * (.75 + .25 * ringN(t * 23.)) * smoothstep(0., .05, t); }\n`;

// The sun with a quarter cut away: core, radiation zone with its nested mirrors, convection zone, photosphere and corona.
function cutSun(S, x, y, z, r, face) {
  need(S, 'sun');
  S.after(() => {
    const grp = new THREE.Group(); grp.position.set(x, y, z); grp.lookAt(face); grp.rotateY(PI / 4 + 0.35); S.add(grp);
    const outer = new THREE.Group(); outer.rotation.z = 0.18; grp.add(outer);
    const seg = S.k.lo ? 48 : 96;
    const skin = shader(S, NOISE3 + `uniform sampler2D tS;
      void main(){ vec3 p = normalize(vL), n = normalize(vN), V = normalize(cameraPosition - vW); float mu = sat(dot(n, V));
        float g = luma(texture2D(tS, vec2(vU.x, 1. - vU.y)).rgb), f = ${S.k.lo ? '.5' : 'fb3(p * 26. + uTime * .15)'};
        vec3 c = mix(vec3(1., .32, .05), vec3(1., .78, .42), sat(g * 2.2 + (f - .5) * 1.2));
        gl_FragColor = vec4(c * (.45 + 1.1 * pow(mu, .6)) * (.7 + g * .8), 1.); }`, { tS: { value: TX.sun } });
    // the quarter between -x and +z is cut away
    outer.add(fxMesh(new THREE.SphereGeometry(r, seg, seg >> 1, PI * 0.5, PI * 1.5), skin, 0));
    const sect = shader(S, NOISE3 + `uniform float uRad;
      void main(){ vec2 p = vL.xy / uRad; float d = length(p), a = atan(p.y, p.x); vec3 c;
        float n = fb3(vec3(p * 9., uTime * .1));
        if (d < .25) { c = mix(vec3(4., 3.6, 2.8), vec3(3., 1.9, .8), smoothstep(0., .25, d)) * (.9 + n * .3); }
        else if (d < .7) { float t = (d - .25) / .45; c = mix(vec3(2.2, 1.2, .4), vec3(1.3, .5, .1), t) * (.75 + .4 * n);
          // nested energy mirrors, each ringing as the signal crosses it
          float s = t * 9., i = floor(s), f = abs(fract(s) - .5), w = fwidth(s);
          float line = smoothstep(.06 + w, .0, f), wave = exp(-pow((fract(uTime * .25) * 1.4 - t) * 6., 2.));
          c = c * (.8 + .3 * hash12(vec2(i, 1.))) + vec3(1., .85, .6) * line * (.5 + wave * 3.);
          c += vec3(1., .7, .4) * pow(.5 + .5 * sin(a * 90. + i), 8.) * .12; }
        else { float t = (d - .7) / .3; vec2 q = vec2(a * 14., t * 3. - uTime * .25);
          float cell = fb3(vec3(q.x, q.y, uTime * .05)), cell2 = fb3(vec3(a * 40., t * 8. - uTime * .4, 3.));
          float pl = smoothstep(.35, .7, cell * .7 + cell2 * .4);
          c = mix(vec3(.55, .1, .02), vec3(2., .75, .15), pl) * (1.15 - t * .4); }
        c += vec3(1.5, 1., .6) * (smoothstep(.012, 0., abs(d - .7)) + smoothstep(.01, 0., abs(d - .25))) * .8;
        c += vec3(2., .9, .4) * smoothstep(.975, 1., d);
        gl_FragColor = vec4(c * .5, 1.); }`, { uRad: { value: r } }, { side: THREE.DoubleSide });
    const half = new THREE.CircleGeometry(r, seg >> 1, -PI / 2, PI);
    const f1 = fxMesh(half, sect, 0); f1.rotation.y = PI; outer.add(f1); // toward -x
    const f2 = fxMesh(half, sect, 0); f2.rotation.y = -PI / 2; outer.add(f2); // toward +z
    // corona and prominences
    const cor = shader(S, `uniform float uK; void main(){ vec2 p = (vU * 2. - 1.) * 3.; float d = length(p), a = atan(p.y, p.x);
        vec2 dir = p / max(d, 1e-3); float rays = texture2D(tC, dir * .35 + .5).g * .6 + texture2D(tN, dir * 1.3 + d * .02 - uTime * .003).r * .4;
        float h = max(d - 1., 0.); float g = exp(-h * 6.) * 1.2 + exp(-h * 2.2) * .4 * (.4 + smoothstep(.3, .8, rays));
        float prom = smoothstep(.62, .8, texture2D(tN, dir * .9 + vec2(0., h * .8 - uTime * .02)).g) * exp(-h * 9.);
        vec3 c = vec3(1., .62, .3) * g + vec3(1.6, .4, .15) * prom * 1.5;
        gl_FragColor = vec4(c * smoothstep(3., 2., d) * uK, 1.); }`, { uK: { value: 0.45 } }, ADD);
    const halo = S.add(fxMesh(new THREE.PlaneGeometry(r * 6, r * 6), cor, 1));
    S.ticks.push((dt, t, cam) => {
      // left behind as the flight goes on
      const k = Math.max(0, -cam.position.z - 20); grp.position.set(x - k * 3, y, z + k * 1.5); grp.lookAt(cam.position); grp.rotateY(PI / 4 + 0.35);
      halo.position.copy(grp.position); halo.quaternion.copy(cam.quaternion); });
  });
}
// Shells of the sun's interior that the signal breaks out through, one after another.
function shells(S, list) {
  S.after(() => {
    for (const [z, r, c, k] of list) {
      const m = shader(S, `uniform vec3 uC; uniform float uK; void main(){ vec3 n = normalize(vN), V = normalize(cameraPosition - vW); float f = 1. - abs(dot(n, V));
        vec2 p = vL.xy; float d = length(p); float rip = pow(.5 + .5 * sin(d * .35 - uTime * 5.), 6.);
        float hex = texture2D(tN, p * .01 + uTime * .01).b; float web = smoothstep(.55, .75, hex);
        float a = (pow(f, 4.) * .8 + rip * .05 + web * .03) * smoothstep(60., 200., d);
        float near = smoothstep(10., 80., length(vW - cameraPosition));
        gl_FragColor = vec4(uC * a * near * uK, 1.); }`, { uC: C(c), uK: { value: k } }, { ...ADD, side: THREE.DoubleSide });
      const g = new THREE.SphereGeometry(r, 64, 24, 0, PI * 2, 0, 0.9).rotateX(-PI / 2), o = S.add(fxMesh(g, m, 2)); o.position.z = z + r;
      S.ticks.push((dt, t, cam) => { o.visible = cam.position.z > z - r * 0.5; });
    }
  });
}
// A belt of tumbling rock.
function belt(S, n, z0, z1, sun) {
  S.after(() => {
    const m = Math.round(n * Math.max(0.35, S.dens)), g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, v = V3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = 0.7 + 0.5 * vn(v.x * 1.7 + 5, v.y * 1.7 + v.z * 1.3) + 0.15 * vn(v.x * 5 + v.z * 3, v.y * 5); P.setXYZ(i, v.x * k * 1.3, v.y * k * 0.8, v.z * k); }
    g.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({ uniforms: { uS: { value: sun } },
      vertexShader: `varying vec3 vN; varying vec3 vW; varying float vS; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vS = fract(instanceMatrix[3].x * .37); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uS; varying vec3 vN; varying vec3 vW; varying float vS; void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); n = normalize(mix(n, normalize(vN), .5)); float l = max(dot(n, normalize(uS - vW)), 0.); vec3 a = mix(vec3(.2, .18, .16), vec3(.34, .29, .25), vS); gl_FragColor = vec4(a * (l * 1.8 + .03), 1.); }` });
    const o = new THREE.InstancedMesh(g, mat, m), R = rng(9), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < m; i++) {
      let x, y; do { x = R.range(-400, 400); y = (R() + R() + R() - 1.5) * 30 - 45; } while (Math.abs(x) < 45 && Math.abs(y) < 34);
      const s = 0.3 + R() ** 6 * 5; o.setMatrixAt(i, M.compose(V3(x, y, R.range(z0, z1)), q.setFromEuler(e.set(R() * 6, R() * 6, R() * 6)), V3(s, s, s)));
    }
    o.name = 'fx'; o.frustumCulled = false; S.add(o);
  });
}
// The front of the broadcast, spreading ahead of the flyer as faint nested arcs.
function wavefront(S, c) {
  S.after(() => {
    const m = shader(S, `uniform vec3 uC; void main(){ vec2 p = vU * 2. - 1.; float d = length(p), a = atan(p.y, p.x); float s = 0.;
      for (int i = 0; i < 4; i++) { float t = fract(uTime * .22 + float(i) * .25); float r = .25 + t * .75; s += exp(-abs(d - r) * 90.) * sin(t * PI) ; }
      float br = .55 + .45 * sin(a * 3. + uTime * .3) * sin(a * 5. - 1.);
      gl_FragColor = vec4(uC * s * br * .07, 1.); }`, { uC: C(c) }, { ...ADD, side: THREE.DoubleSide });
    const o = S.add(fxMesh(new THREE.PlaneGeometry(500, 500), m, 2)); S.ticks.push((dt, t, cam) => o.position.set(cam.position.x * 0.5, cam.position.y * 0.5, cam.position.z - 330));
  });
}

export const SPACE = {
  space(S) {
    course(S, 'ideatic', { az: 20, el: 15, sun: '#fff0d8', sunK: 2.5, nebula: 0.12, stars: 1.6, glow: '#30281c', top: '#010103', hor: '#050508', gnd: '#020203', bloom: 0.07, exp: 1.15, sat: 1.05, tint: [[0.97, 0.99, 1.04], [1.03, 1.0, 0.97]] });
    galaxy(S, { gain: 0.07, tilt: [0.45, 0.8, 0.35] });
    // The course bends away from the sun, which stays off to the left with its layers laid open.
    // Each world keeps pace for a while and then falls behind, so that one holds the frame at a time.
    const sunAt = V3(-900, 90, -1500), light = V3(-1600, 600, 500);
    cutSun(S, sunAt.x, sunAt.y, sunAt.z, 330, V3(0, 0, -100));
    shells(S, [[-70, 420, 0xffb060, 0.4]]);
    planet(S, 'mercury', 62, -30, -130, 7, light, { bump: 2.5, gain: 1.6, wrap: 0 });
    planet(S, 'venus', 120, -30, -250, 22, light, { air: 0xffd9a0, airK: 0.8, airH: 0.06, gain: 1.0, wrap: 0.25, dusk: 0xff9040 });
    planet(S, 'earth', -150, -40, -420, 38, light, { air: 0x3a80ff, airK: 1.3, airH: 0.07, gain: 1.6, turn: 2.2, tilt: [0.2, 0, 0.35], spin: 0.02, drift: 0.3 });
    planet(S, 'moon', -85, -5, -470, 8, light, { bump: 2.5, gain: 1.5, wrap: 0, drift: 0.3 });
    planet(S, 'mars', 120, -40, -600, 22, light, { air: 0xff9060, airK: 0.35, airH: 0.04, bump: 2, gain: 1.3, tilt: [0.3, 0, 0.4], turn: 1, drift: 0.4 });
    belt(S, 260, -360, -440, light);
    planet(S, 'jupiter', 380, 60, -1150, 190, light, { air: 0xd8b090, airK: 0.3, airH: 0.025, gain: 1.25, wrap: 0.08, tilt: [0.12, 0, -0.08], turn: 4.2, spin: 0.015, drift: -0.9 });
    planet(S, 'saturn', -150, 420, -2400, 120, light, { air: 0xe0c898, airK: 0.3, airH: 0.025, gain: 1.3, ring: [1.25, 2.35], tilt: [0.38, 0, 0.3], drift: 0.8 });
    stream(S, 400, 0xffc890, { gain: 0.35, streak: 4 });
    wavefront(S, 0xffa850);
    S.avatar = 'signal';
    S.cam('open', [40, 12, 40], [-300, 40, -700], 60);
  },
  membrane(S) {
    course(S, 'ideatic', { az: 150, el: 22, sun: '#c8d8ff', sunK: 2.2, nebula: 0.15, glow: '#18243c', top: '#010206', hor: '#060a14', gnd: '#030408', stars: 1.6, bloom: 0.07, exp: 1.2, sat: 1.0 });
    S.need.add('etcher'); need(S, 'circuit_data', 'deck');
    galaxy(S, { gain: 0.06, tilt: [-0.6, 0.7, 0.4], a: 0x7088c0, b: 0xa0a0c0 });
    const sunDir = V3(-0.75, 0.2, -0.62).normalize(), world = V3(1100, 480, -2600);
    S.after(() => {
      const lo = S.k.lo;
      // The proton, unfolded: a mirror in which the circuits are being written.
      const m = shader(S, `uniform sampler2D tDie, tD; uniform vec3 uSun, uPl; uniform float uFront;
        vec3 env(vec3 R){ float s = sat(dot(R, uSun)); vec3 c = mix(vec3(.05, .07, .12), vec3(.005, .008, .016), sat(R.y * 3.));
          c += vec3(1., .8, .6) * (pow(s, 600.) * 3. + pow(s, 40.) * .15 + pow(s, 6.) * .03);
          vec3 pd = normalize(uPl - vW); float pr = dot(R, pd); c += vec3(.5, .36, .28) * smoothstep(.975, .985, pr) * .5 * sat(dot(normalize(R - pd * pr), uSun) + .3);
          return c; }
        void main(){ vec2 p = vW.xz; vec3 V = normalize(vW - cameraPosition); float d = length(vW - cameraPosition);
          vec2 uv = p / 260.; vec3 A = texture2D(tDie, uv).rgb;
          vec2 uv2 = mat2(0., 1., -1., 0.) * p / 1900. + .3; vec3 B = texture2D(tDie, uv2).rgb;
          float nearK = 1. - smoothstep(150., 700., d), midK = 1. - smoothstep(900., 2600., d);
          ${lo ? 'vec3 F = vec3(0.);' : 'vec3 F = texture2D(tDie, p / 37. + .5).rgb * (1. - smoothstep(40., 160., d));'}
          // districts of the die, some still blank mirror ahead of the etching front
          vec2 cell = floor(p / 130.); float h = hash12(cell), h2 = hash12(floor(p / 520.) + 7.);
          float front = uFront - abs(p.x) * .6 + 120. + (h - .5) * 200. + (texture2D(tD, p * .0007).g - .5) * 900.;
          float done = smoothstep(front - 10., front + 10., p.y), edge = exp(-abs(p.y - front) * .05);
          float e = 1.5 / 2048.; float hx = texture2D(tDie, uv + vec2(e, 0.)).g - A.g, hz = texture2D(tDie, uv + vec2(0., e)).g - A.g;
          vec3 N = normalize(vec3(-hx * 1.5 * nearK * done, 1., -hz * 1.5 * nearK * done));
          vec3 R = reflect(V, N); float fr = .25 + .75 * pow(1. - sat(-V.y), 4.);
          vec3 mirror = env(R) * (.3 + fr * .8);
          // written matter is darker, brushed, faintly iridescent
          vec3 irid = .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + h2 * .6 + d * .0006 + A.g * .4)); irid = mix(vec3(.55, .65, .8), irid, .35);
          float lines = mix(B.r * .8, max(A.r, B.r * .35), nearK) * midK + F.r * .25, blocks = mix(B.g, A.g, nearK) * midK;
          vec3 sub = vec3(.012, .016, .024) + irid * blocks * .05 + env(R) * (.12 + blocks * .25) * irid;
          float flow = pow(.5 + .5 * sin((p.x * .7 + p.y) * .02 - uTime * 2.5 + h * 6.28), 10.);
          float flow2 = pow(.5 + .5 * sin(p.y * .004 + p.x * .003 - uTime * 1.2 + h2 * 6.), 16.);
          vec3 tint = mix(vec3(.25, .6, 1.), vec3(.75, .85, 1.), h2);
          // keep the lane under the course quieter so that the marks stand out
          float lane = mix(.45, 1., smoothstep(20., 90., abs(p.x)));
          vec3 c = sub + vec3(.5, .55, .62) * lines * .10 + tint * lines * (.10 + flow * .9 + flow2 * .8) * lane * (.35 + .65 * step(.25, h));
          c += vec3(.8, .9, 1.) * (A.b * nearK + B.b * (1. - nearK) * midK) * (.25 + .5 * step(.7, fract(h + floor(uTime * 2.) * .37))) * lane;
          c = mix(mirror, c, done) + vec3(1., .75, .5) * edge * (.25 + lines * 2.5) * lane;
          c = mix(c, vec3(.03, .04, .07), smoothstep(1200., 4200., d));
          gl_FragColor = vec4(c, 1.); }`, { tDie: { value: TX.circuit_data }, tD: { value: TX.deck }, uSun: { value: sunDir }, uPl: { value: world }, uFront: { value: -300 } });
      const o = S.add(fxMesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-PI / 2), m, 0)); o.position.y = -32;
      // the etching fleet, each ship laying a glowing track behind it
      const n = Math.round(110 * Math.max(0.4, S.dens)), F = new Fleet('etcher', n, { shadow: false }), R = rng(3);
      const P = Array.from({ length: n }, (_, i) => { const far = i > n * 0.4; return [(R() < 0.5 ? -1 : 1) * (far ? R.range(60, 900) : R.range(48, 260)), R.range(0, 1400), R.range(15, 45), R.range(0, 1), far]; });
      S.fleets.push(F); S.group.add(F.mesh);
      const G = new Geo(); for (let i = 0; i < n; i++) { const b = G.k; for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1], [-2, 0], [2, 0], [2, 1], [-2, 1]]) G.v(0, 0, 0, 0, 1, 0, u, v); G.q(b, b + 1, b + 2, b + 3); G.q(b + 4, b + 5, b + 6, b + 7); }
      const tg = G.build(), tm = new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 vU; void main(){ bool beam = abs(vU.x) > 1.5; float x = beam ? (abs(vU.x) - 1.5) : abs(vU.x); float a = beam ? .9 : pow(1. - vU.y, 2.) * (1. - x); vec3 c = beam ? vec3(.6, .85, 1.) * 2. : mix(vec3(1., .7, .4) * 2.5, vec3(.2, .5, 1.), smoothstep(0., .25, vU.y)); gl_FragColor = vec4(c * a, 1.); }' });
      S.add(fxMesh(tg, tm, 2)); const arr = tg.attributes.position.array;
      // beams that hold the membrane up from below show at the horizon as pillars of light
      S.ticks.push((dt, t, cam, fx) => {
        o.position.z = cam.position.z; m.uniforms.uFront.value = -300 + Math.min(0, cam.position.z) * 0.75; F.begin();
        P.forEach(([x, z0, v, q, far], i) => {
          const span = 1400, z = cam.position.z + 150 - ((((z0 + t * v + cam.position.z * 0.6) % span) + span) % span), y = -32 + (far ? 14 : 7) + q * 4, s = far ? 3 : 1.4;
          F.add(x, y, z, PI, 0x808080, s);
          const w = far ? 2.2 : 0.9, L = 120 + q * 160, b = i * 24, bw = far ? 0.8 : 0.3;
          arr.set([x - w, -31.8, z, x + w, -31.8, z, x + w, -31.8, z + L, x - w, -31.8, z + L, x - bw, y, z, x + bw, y, z, x + bw, -32, z, x - bw, -32, z], b);
          if (fx && i < 16) fx.sprite(x, -31.5, z, 5, 0xffc890, 1.2);
        });
        tg.attributes.position.needsUpdate = true; F.end();
      });
    });
    planet(S, 'mars', world.x, world.y, world.z, 420, world.clone().add(V3(-4000, 1500, 2500)), { air: 0x90a8c0, airK: 0.5, airH: 0.03, bump: 1.5, gain: 0.8, tint: [0.55, 0.75, 1.25], drift: 1, tilt: [0.3, 0, 0.5] });
    S.after(() => {
      const m = shader(S, 'void main(){ float d = length(vU * 2. - 1.); float c = exp(-d * 9.) * 3. + exp(-d * 3.) * .25 + smoothstep(.06, .05, d) * 8.; gl_FragColor = vec4(vec3(1., .82, .62) * c * smoothstep(1., .6, d), 1.); }', {}, ADD);
      const o = S.add(fxMesh(new THREE.PlaneGeometry(2400, 2400), m, 1)); S.ticks.push((dt, t, cam) => { o.position.copy(cam.position).addScaledVector(sunDir, 5000); o.quaternion.copy(cam.quaternion); });
    });
    stream(S, 300, 0x90b8ff, { gain: 0.4 }); S.avatar = 'etcher';
  },
  collider(S) {
    course(S, 'void', { fog: 0.002, fall: 0.0005, fogC: '#04060a', top: '#020308', hor: '#05080f', glow: '#203050', stars: 0, sun: '#a0b8ff', sunK: 1.2, bloom: 0.07, exp: 1.3, sat: 1.0, wet: 0 });
    S.L.amb = 'hum';
    S.layer('lock', () => {}, { rate: 0.8 });
    S.after(() => tunnel(S));
    stream(S, 260, 0x80a0ff, { spread: 40, gain: 0.5, streak: 6 }); S.avatar = 'sophon'; S.cam('open', [14, 8, 40], [0, 0, -200], 65);
  },
};

// ---------------------------------------------------------------- inside the accelerator
// One 48 m bay of magnet, repeated down the bore. Light is worked out in the shader from the lamps of every bay.
function tunnel(S) {
  const BAY = 48, RAD = 46, lo = S.k.lo, G = new Geo({ aM: 2 });
  // aM: x = kind (0 steel, 1 copper, 2 lamp, 3 painted, 4 dark iron), y = glow or tint seed
  const col = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
  const quad = (A, B, Cc, D, c, kind, g = 0) => {
    const u = V3(...B).sub(V3(...A)), v = V3(...D).sub(V3(...A)), n = u.cross(v).normalize(), b = G.k;
    for (const P of [A, B, Cc, D]) { G.v(P[0], P[1], P[2], n.x, n.y, n.z, 0, 0, c); G.e('aM', kind, g); } G.q(b, b + 1, b + 2, b + 3);
  };
  const pol = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
  // a block in polar coordinates
  const seg = (a0, a1, r0, r1, z0, z1, c, kind, g = 0, n = 1) => {
    for (let i = 0; i < n; i++) {
      const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n;
      quad(pol(p, r0, z0), pol(p, r0, z1), pol(q, r0, z1), pol(q, r0, z0), c, kind, g);
      quad(pol(p, r0, z1), pol(p, r1, z1), pol(q, r1, z1), pol(q, r0, z1), c, kind, g);
      quad(pol(q, r0, z0), pol(q, r1, z0), pol(p, r1, z0), pol(p, r0, z0), c, kind, g);
    }
    quad(pol(a0, r0, z0), pol(a0, r1, z0), pol(a0, r1, z1), pol(a0, r0, z1), c, kind, g); quad(pol(a1, r0, z1), pol(a1, r1, z1), pol(a1, r1, z0), pol(a1, r0, z0), c, kind, g);
  };
  const pipe = (a, r, rad, z0, z1, c, kind, n = 8) => { const [cx, cy] = pol(a, r, 0); for (let i = 0; i < n; i++) { const p = i / n * PI * 2, q = (i + 1) / n * PI * 2, P = (t, z) => [cx + Math.cos(t) * rad, cy + Math.sin(t) * rad, z]; quad(P(p, z0), P(q, z0), P(q, z1), P(p, z1), c, kind); } };
  const R = rng(4), steel = col(0x8a9098), iron = col(0x3a3e46), blue = col(0x2a3c5c), red = col(0x5a2a26), copper = col(0xa86838), yel = col(0x8a7020), N8 = 16, st = PI * 2 / N8;
  // outer vessel
  for (let i = 0; i < 32; i++) { const p = i / 32 * PI * 2, q = (i + 1) / 32 * PI * 2; quad(pol(p, RAD + 12, 0), pol(p, RAD + 12, BAY), pol(q, RAD + 12, BAY), pol(q, RAD + 12, 0), col(0x50545a), 4); }
  // dipole: long laminated yoke in two halves with a gap
  for (let i = 0; i < N8; i++) {
    const a = i * st, gapA = 0.03;
    if (i % 4 === 0) { // service channel with pipes and cable
      for (let j = 0; j < (lo ? 2 : 5); j++) pipe(a + 0.06 + j * 0.065, RAD + 7 + (j % 2) * 2, j === 2 ? 1.5 : 0.7 + (j % 3) * 0.25, 0, BAY, [steel, copper, col(0x20242a), col(0x6a7a8a), steel][j], j === 1 ? 1 : 0, lo ? 5 : 8);
      for (let z = 4; z < BAY; z += 12) seg(a + 0.02, a + st - 0.02, RAD + 9, RAD + 10, z, z + 0.8, iron, 4);
      seg(a + st * 0.42, a + st * 0.58, RAD + 4.6, RAD + 5, 10, 26, col(0xffffff), 2, 1);
      continue;
    }
    const lam = lo ? 3 : 9;
    for (let j = 0; j < lam; j++) { const z = 6 + j * 30 / lam; seg(a + gapA, a + st - gapA, RAD + (j % 2) * 0.5, RAD + 9, z, z + 30 / lam - 0.35, i % 2 ? blue : col(0x30446a), 3, 0, lo ? 1 : 2); }
    seg(a + gapA * 2, a + st - gapA * 2, RAD - 0.6, RAD, 8, 34, steel, 0, 0, lo ? 1 : 2);
    if (!lo) for (let j = 0; j < 4; j++) seg(a + st * 0.5 - 0.012, a + st * 0.5 + 0.012, RAD - 1.1, RAD - 0.6, 10 + j * 7, 11 + j * 7, iron, 4);
  }
  // quadrupole between the dipoles: four poles wound with copper
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4;
    seg(a - 0.3, a + 0.3, RAD - 3, RAD + 10, 39, 47, red, 3, 0, 3); seg(a - 0.16, a + 0.16, RAD - 5, RAD - 3, 40, 46, steel, 0, 0, 2);
    for (let j = 0; j < (lo ? 2 : 5); j++) for (const s of [-1, 1]) seg(a + s * 0.3 + (s > 0 ? 0 : -0.16), a + s * 0.3 + (s > 0 ? 0.16 : 0), RAD - 1 + j * 1.8, RAD + 0.4 + j * 1.8, 38.5, 47.5, copper, 1);
    seg(a + PI / 4 - 0.2, a + PI / 4 + 0.2, RAD + 2, RAD + 3, 42.6, 43.4, col(0xffffff), 2, 2);
  }
  for (const z of [0, 37]) seg(0, PI * 2, RAD + 1, RAD + 12, z, z + 1.6, iron, 4, 0, 32);
  for (let i = 0; i < 24; i++) if (i % 2) seg(i / 24 * PI * 2, (i + 1) / 24 * PI * 2, RAD + 0.8, RAD + 1, 0.2, 1.4, yel, 3);
  for (let i = 0; i < (lo ? 6 : 20); i++) { const a = R() * PI * 2; seg(a, a + R.range(0.03, 0.08), RAD + R.range(8, 10.5), RAD + 12, R.range(2, 30), R.range(31, 36), col(R.pick([0x5a6068, 0x707880, 0x404850])), 0); }

  const count = lo ? 12 : 18, geo = G.build();
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uLock: { value: 0 }, tN: U.tNoise },
    vertexShader: `attribute vec2 aM; varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vM; varying float vI;
      void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normal; vC = color; vM = aM; vI = floor(w.z / ${BAY}. + .01); gl_Position = projectionMatrix * viewMatrix * w; }`,
    vertexColors: true,
    fragmentShader: `uniform float uTime, uLock; uniform sampler2D tN; varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vM; varying float vI;
      void main(){ vec3 V = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, V) < 0.) n = -n; float d = length(cameraPosition - vW);
        float ang = atan(vW.y, vW.x); vec3 cold = vec3(.55, .72, 1.), hot = vec3(1., .12, .06);
        // the lock travels down the bore, bay by bay
        float lk = uLock > .99 ? 1. : smoothstep(0., .15, uLock * 1.3 - fract(vI * .13) * .3) * step(.001, uLock);
        vec3 lc = mix(cold, hot, lk); float alarm = mix(1., .55 + .45 * sin(uTime * 5. + vI), lk);
        vec3 c;
        if (vM.x > 1.5 && vM.x < 2.5) c = (vM.y > 1.5 ? mix(vec3(1., .6, .25), hot, lk) : lc) * 2.4 * alarm;
        else {
          vec2 q = vec2(ang * 8., vW.z * .15); float gr = texture2D(tN, q).r, gr2 = texture2D(tN, q * vec2(1., 6.) + vW.xy * .05).g;
          vec3 alb = vC * (.7 + .5 * gr) * (.85 + .3 * gr2);
          float z = mod(vW.z, ${BAY}.); vec3 acc = vec3(.012, .016, .024) * alb * 2.; float gloss = vM.x < .5 ? 60. : vM.x < 1.5 ? 30. : vM.x < 3.5 ? 24. : 10., ks = vM.x < 1.5 ? 1.2 : vM.x < 3.5 ? .35 : .15;
          for (int k = -1; k <= 1; k++) for (int j = 0; j < 4; j++) {
            float a = float(j) * 1.5708 + .196; vec3 lp = vec3(cos(a) * ${(RAD + 2).toFixed(1)}, sin(a) * ${(RAD + 2).toFixed(1)}, vW.z - z + 18. + float(k) * ${BAY}.);
            vec3 L = lp - vW; float dl = length(L); L /= dl; float at = 340. / (dl * dl + 200.) * (1. + lk * 5.);
            acc += alb * lc * max(dot(n, L), 0.) * at * alarm + mix(vec3(1.), alb * 2., step(vM.x, 1.5)) * lc * pow(max(dot(reflect(-L, n), V), 0.), gloss) * ks * at * alarm;
          }
          // bunches of particles light the walls as they pass
          float run = exp(-abs(mod(vW.z + uTime * 260., 240.) - 120.) * .08) * (1. - lk);
          acc += (alb + .04) * vec3(.3, .5, 1.) * run * max(dot(n, -normalize(vec3(vW.xy, 0.))), .2) * 1.6;
          c = acc;
        }
        gl_FragColor = vec4(mix(c, mix(vec3(.004, .007, .014), vec3(.02, .002, .002), uLock), 1. - exp(-d * .005)), 1.); }` });
  const o = new THREE.InstancedMesh(geo, m, count), M = new THREE.Matrix4(); o.name = 'fx'; o.frustumCulled = false; S.add(o);
  // the far end of the bore, where the beams meet
  const end = shader(S, 'uniform float uLock; void main(){ float d = length(vU * 2. - 1.); vec3 c = mix(vec3(.35, .55, 1.), vec3(1., .1, .05), uLock); gl_FragColor = vec4(c * (exp(-d * 7.) * 1.5 + exp(-d * 2.5) * .12) * (1. - d * .9), 1.); }', { uLock: m.uniforms.uLock }, ADD);
  const far = S.add(fxMesh(new THREE.PlaneGeometry(160, 160), end, 1));
  let at = null;
  S.ticks.push((dt, t, cam, fx) => {
    const L = S.lv('lock'); m.uniforms.uLock.value = L;
    const b = Math.floor(cam.position.z / BAY) + 2;
    if (b !== at) { at = b; for (let i = 0; i < count; i++) o.setMatrixAt(i, M.makeTranslation(0, 0, (b - i) * BAY)); o.instanceMatrix.needsUpdate = true; }
    far.position.set(0, 0, cam.position.z - (count - 4) * BAY);
    if (fx && L < 1) for (let i = 0; i < 10; i++) { const a = i * 2.4, r = 33 + (i % 3) * 3, z = cam.position.z - 600 + ((t * 320 + i * 97) % 600); fx.beam(Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r, Math.sin(a) * r, z - 40, 0.25, i % 2 ? 0x70a8ff : 0xffc080, 1.6 * (1 - L)); }
  });
}

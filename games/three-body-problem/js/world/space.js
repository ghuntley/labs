// Journeys through open space, across the face of a proton, and inside an accelerator.
import { PI, N, THREE, rng, shader, fxMesh, ADD, globe, starfield, Fleet } from './common.js';

function course(S, mood, over) {
  S.setMood(mood, over); S.zone(-50, -6000, 50, 50); S.start(0, 0, N, { fy: 0 });
  S.L.amb = 'space'; S.L.surface = 'none'; S.refl = null; S.castShadow = false; S.style('none', 0);
  S.cam('open', [30, 15, 50], [0, 0, -300], 60);
}
const gauss = R => R() + R() + R() - 1.5;
// Motes that stream past the flyer for ever.
function stream(S, n, c, spread = 80, len = 400) {
  S.after(() => {
    const R = rng(5), pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = R();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.ShaderMaterial({ ...ADD, uniforms: { uC: { value: new THREE.Color(c) }, uK: { value: new THREE.Vector2(spread, len) } },
      vertexShader: `uniform vec2 uK; varying float vA; void main(){ vec3 b = vec3(uK.x * 2., uK.x * 1.4, uK.y); vec3 p = mod(position * b - cameraPosition, b) - b * .5; p.z -= uK.y * .4; vA = 1. - smoothstep(uK.y * .3, uK.y * .9, -p.z); gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + p, 1.); gl_PointSize = clamp(500. / -p.z, 1., 12.); }`,
      fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ float r = max(0., 1. - length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(uC * r * r * vA * 1.5, 1.); }' });
    const o = new THREE.Points(g, m); o.frustumCulled = false; o.name = 'fx'; S.add(o);
  });
}

export const SPACE = {
  space(S) {
    course(S, 'ideatic', { az: 20, el: 15, sun: '#fff0d8', sunK: 2.5, nebula: 0.5, glow: '#4060a0' });
    const sun = globe(S, 0, 0, 900, 500, { kind: 3, c: 0xffc060, c2: 0xff5010 });
    globe(S, -160, -40, -180, 30, { kind: 2, c: 0xd8b080, c2: 0x8a6030, air: 0xffd090 });
    globe(S, 150, 30, -300, 22, { kind: 0, air: 0x4080ff });
    globe(S, -120, 40, -380, 14, { kind: 2, c: 0xc06030, c2: 0x602010, air: 0xff8050 });
    globe(S, 260, -30, -640, 150, { kind: 1, c: 0xd8b890, c2: 0x8a5a38, air: 0xc8a080 });
    globe(S, -500, 100, -1100, 120, { kind: 1, c: 0xe0d0a0, c2: 0xa08858, air: 0xe0d0a0 });
    S.after(() => {
      const m = shader(S, 'void main(){ float r = length(vL.xy); float b = texture2D(tN, vec2(r * .02, .5)).r; gl_FragColor = vec4(vec3(.8, .7, .55) * (.3 + b), smoothstep(150., 170., r) * smoothstep(280., 260., r) * .8); }', {}, { transparent: true, side: THREE.DoubleSide, depthWrite: false });
      const o = S.add(fxMesh(new THREE.RingGeometry(150, 280, 96), m)); o.position.set(-500, 100, -1100); o.rotation.set(-1.2, 0.3, 0);
    });
    starfield(S, 3000, (R, p, c) => { p[0] = gauss(R) * 200; p[1] = gauss(R) * 20; p[2] = -470 + gauss(R) * 40; c.set(0x8a7a68); }, { size: 1.5, gain: 0.8 });
    stream(S, 1500, 0xffc080);
    S.tick((dt, t, cam, fx) => { if (!fx) return; fx.sprite(sun.x, sun.y, sun.z - 400, 900, 0xff8030, 0.8); for (let i = 0; i < 6; i++) { const u = (t * 0.3 + i / 6) % 1; fx.sprite(0, 0, 300 - u * 900, 40 + u * 300, 0xffb060, (1 - u) * 0.08, 2); } });
    S.avatar = 'signal';
  },
  membrane(S) {
    course(S, 'ideatic', { az: 150, el: 30, sun: '#a0c8ff', nebula: 0.6, glow: '#2080c0', stars: 1.5 });
    S.need.add('etcher');
    S.after(() => {
      const m = shader(S, `uniform float uP;
        float trace(vec2 p, float s){ vec2 q = p / s, id = floor(q), f = fract(q) - .5; float h = hash12(id + s);
          float a = h < .5 ? abs(f.y) : abs(f.x); if (h > .8) a = min(abs(f.x), abs(f.y)); if (h > .9) a = abs(length(f) - .3);
          float w = max(.04, fwidth(q.x)); return smoothstep(w + .03, w * .5, a) * min(1., .08 / w + .2); }
        void main(){ vec2 p = vW.xz; float d = length(vW - cameraPosition);
          float big = trace(p, 40.), mid = trace(p + 7., 10.), fine = trace(p + 3., 2.5);
          vec2 blk = floor(p / 160.); float h = hash12(blk);
          float lit = smoothstep(uP - 500., uP + 100., vW.z) * .8 + .2;
          float pulse = pow(.5 + .5 * sin((p.x + p.y) * .05 - uTime * 3. + h * 20.), 8.);
          vec3 col = mix(vec3(.1, .6, 1.), vec3(1., .6, .2), step(.7, h));
          vec3 c = vec3(.01, .02, .04) + col * (big * 1.2 + mid * .6 + fine * .3) * lit * (.5 + pulse * 2.);
          c += vec3(.05, .15, .3) * texture2D(tC, p * .002).r * .5;
          gl_FragColor = vec4(c * exp(-d * .0008), 1.); }`, { uP: { value: 0 } });
      const o = S.add(fxMesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-PI / 2), m, 0)); o.position.y = -32;
      const n = Math.round(80 * Math.max(0.4, S.dens)), F = new Fleet('etcher', n, { shadow: false }), R = rng(3), P = Array.from({ length: n }, () => [(R() < 0.5 ? -1 : 1) * R.range(45, 400), R.range(0, 900), R.range(20, 40)]);
      S.fleets.push(F); S.group.add(F.mesh);
      S.ticks.push((dt, t, cam, fx) => {
        o.position.z = cam.position.z; m.uniforms.uP.value = cam.position.z; F.begin();
        P.forEach(([x, z0, v], i) => { const z = cam.position.z + 100 - ((z0 + t * v + cam.position.z) % 900 + 900) % 900, X = x + Math.sin(t * 0.3 + i) * 10; F.add(X, -26, z, PI, 0x808080, 1.5); if (fx && i < 14) { fx.beam(X, -27, z, X, -32, z, 0.3, 0x60d0ff, 2); fx.sprite(X, -31.5, z, 4, 0x80e0ff, 1.5); } });
        F.end();
      });
    });
    globe(S, 900, 500, -2500, 400, { kind: 2, c: 0xa08060, c2: 0x403028, air: 0xff9060 });
    stream(S, 800, 0x60c0ff); S.avatar = 'etcher';
  },
  collider(S) {
    course(S, 'void', { fog: 0.004, fall: 0.0005, fogC: '#05080f', top: '#020308', hor: '#05080f', glow: '#2060ff', stars: 0, sun: '#80a0ff' });
    S.L.amb = 'hum';
    S.layer('lock', () => {}, { rate: 0.8 });
    S.after(() => {
      // the beam pipe, endless in both directions
      const m = shader(S, `uniform float uLock;
        void main(){ float a = atan(vL.y, vL.x), z = vW.z; float d = length(vW - cameraPosition);
          float seg = fract(z / 24.), id = floor(z / 24.);
          float rib = smoothstep(.06, .0, abs(seg - .5)) + smoothstep(.02, 0., abs(seg - .1));
          float lane = smoothstep(.08, 0., abs(fract(a * 1.2732) - .5));
          float run = pow(.5 + .5 * sin(z * .05 + uTime * 12. + floor(a * 1.2732) * 2.), 12.);
          vec3 col = mix(vec3(.15, .45, 1.), vec3(1., .15, .1), uLock);
          vec3 c = vec3(.02, .025, .035) * (1. + rib * 3.) + col * (rib * .8 + lane * run * 3. * (1. - uLock)) + col * step(.93, hash12(vec2(id, floor(a * 4.)))) * .15;
          gl_FragColor = vec4(c * exp(-d * .004), 1.); }`, { uLock: { value: 0 } }, { side: THREE.BackSide });
      const g = new THREE.CylinderGeometry(48, 48, 1600, 48, 1, true).rotateX(PI / 2), o = S.add(fxMesh(g, m, 0));
      S.ticks.push((dt, t, cam, fx) => {
        o.position.z = cam.position.z - 600; const L = S.lv('lock'); m.uniforms.uLock.value = L;
        if (fx && L < 1) for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 20 + (i % 4) * 6, z = cam.position.z - 500 + ((t * 300 + i * 97) % 500); fx.beam(Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r, Math.sin(a) * r, z - 30, 0.3, i % 2 ? 0x60a0ff : 0xff6080, 2 * (1 - L)); }
      });
    });
    stream(S, 1200, 0x80a0ff, 45); S.avatar = 'sophon'; S.cam('open', [20, 10, 40], [0, 0, -200], 65);
  },
};

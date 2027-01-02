// Wind over the bluff and the cloud of ash it throws back.
import { bag, rnd, puff } from './common.js';
import { poses } from './poses.js';

const VS = `attribute vec4 aP; attribute vec2 aS; varying vec2 vUv; varying vec2 vS; varying float vSeed;
void main(){ vUv = uv; vS = aS; vSeed = aP.w; vec4 mv = viewMatrix * vec4(aP.xyz, 1.); float c = cos(aP.w * 6. + aS.y * 2.), s = sin(aP.w * 6. + aS.y * 2.);
  mv.xy += mat2(c, s, -s, c) * position.xy * aS.x; gl_Position = projectionMatrix * mv; }`;
const FS = `uniform sampler2D uN; uniform vec3 uC; varying vec2 vUv; varying vec2 vS; varying float vSeed;
void main(){ vec2 q = vUv - .5; float r = length(q) * 2.; float n = texture2D(uN, vUv * .5 + vSeed * 7.).r * .65 + texture2D(uN, vUv * 1.3 + vSeed * 3.).g * .35;
  float a = (1. - smoothstep(.2, 1., r + (n - .5) * .9)) * (1. - smoothstep(.75, 1., r)) * vS.y; if (a < .004) discard;
  gl_FragColor = vec4(uC * (.7 + .5 * n + .25 * q.y), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export default function (S, g) {
  const { THREE, G } = S.kit, B = bag(S);
  poses(S);
  let cloud = null, emit = 0; const list = [];
  const N = S.v.q.mat > 1 ? 420 : 180;
  return {
    load() {
      if (g.sc.id !== 'cliff') return;
      const geo = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1);
      geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
      const P = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage), A = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aP', P); geo.setAttribute('aS', A); geo.instanceCount = 0;
      cloud = B.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, uniforms: { uN: G.uNoise, uC: { value: new THREE.Color(0.62, 0.6, 0.57) } } })));
      cloud.frustumCulled = false; cloud.renderOrder = 5; cloud.userData = { P, A };
    },
    cue(name) {
      if (name === 'ash') emit = 2.6;
      if (name === 'slam') for (let i = 0; i < 6; i++) puff(S, [0.6 + rnd(0.2), 0.8, -0.9], [rnd(0.4), 0.3, rnd(0.4)], { s: 0.1, s2: 0.4, a: 0.2, life: 1 });
    },
    update(dt) {
      if (!cloud) return;
      const w = g.cast.walter, me = g.me, gust = g.vars.gust || 0.4;
      // grit and seed heads streaming inland
      if (Math.random() < dt * 30 * gust) { const c = S.v.cam.position; puff(S, [c.x + rnd(8), me.y + Math.random() * 2.5, c.z - 4 + rnd(8)], [0.8 + rnd(0.5), rnd(0.3), 5 + gust * 6], { c: [0.9, 0.85, 0.7], s: 0.025, s2: 0.025, a: 0.6, life: 2, drag: 0 }); }
      if (emit > 0) {
        emit -= dt; const src = g.up(w, 0, 1.75, 0.55), n = Math.ceil(dt * N * 0.45);
        for (let i = 0; i < n && list.length < N; i++) {
          const fine = Math.random() < 0.3;
          list.push({ x: src[0] + rnd(0.05), y: src[1] + rnd(0.05), z: src[2] + rnd(0.05), vx: rnd(0.6), vy: 0.3 + Math.random() * 0.8, vz: -1.5 - Math.random(), t: 0, life: 3 + Math.random() * 2.5, s: fine ? 0.03 : 0.15, s2: fine ? 0.04 : 1.2 + Math.random() * 1.3, a: fine ? 0.9 : 0.32, seed: Math.random() });
        }
      }
      const { P, A } = cloud.userData; let k = 0;
      for (const p of list) {
        p.t += dt; if (p.t > p.life) continue; list[k] = p;
        // thrown seaward, then carried back across the Dude
        const tx = (me.x - w.x) * 1.6 + Math.sin(p.seed * 40 + p.t * 2) * 0.8, tz = 3.2 + p.seed * 2.5, e = Math.min(1, dt * 2.2);
        p.vx += (tx - p.vx) * e; p.vz += (tz - p.vz) * e; p.vy += ((-0.15 + Math.cos(p.seed * 30 + p.t) * 0.4) - p.vy) * e;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const u = p.t / p.life;
        P.setXYZW(k, p.x, p.y, p.z, p.seed); A.setXY(k, p.s + (p.s2 - p.s) * Math.sqrt(u), p.a * Math.min(1, u * 10) * (1 - u * u)); k++;
      }
      list.length = k; cloud.geometry.instanceCount = k; P.needsUpdate = A.needsUpdate = true;
    },
    dispose() { B.free(); },
  };
}

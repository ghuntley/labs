// Wind over the bluff and the cloud of ash it throws back.
import { bag, rnd, puff } from './common.js';
import { loadPoses } from './poses.js';

const VS = `attribute vec4 aP; attribute vec2 aS; varying vec2 vUv; varying vec2 vS; varying float vSeed;
void main(){ vUv = uv; vS = aS; vSeed = aP.w; vec4 mv = viewMatrix * vec4(aP.xyz, 1.); float c = cos(aP.w * 6. + aS.y * 2.), s = sin(aP.w * 6. + aS.y * 2.);
  // drawn a little toward the eye so that puffs wrap round bodies, and thinned out near the lens
  vS.y *= smoothstep(.6, 2.4, -mv.z); mv.z += min(aS.x * .45, max(-mv.z - .5, 0.));
  mv.xy += mat2(c, s, -s, c) * position.xy * aS.x; gl_Position = projectionMatrix * mv; }`;
const FS = `uniform sampler2D uN; uniform vec3 uC; varying vec2 vUv; varying vec2 vS; varying float vSeed;
void main(){ vec2 q = vUv - .5; float r = length(q) * 2.; float n = texture2D(uN, vUv * .5 + vSeed * 7.).r * .65 + texture2D(uN, vUv * 1.3 + vSeed * 3.).g * .35;
  float a = (1. - smoothstep(.1, 1., r + (n - .5) * .8)) * (1. - smoothstep(.7, 1., r)) * vS.y; if (a < .004) discard;
  gl_FragColor = vec4(uC * (.7 + .5 * n + .3 * q.y), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export default function (S, g) {
  const { THREE, G } = S.kit, B = bag(S);
  let cloud = null, emit = 0, tip = 0; const list = [];
  const N = S.v.q.mat > 1 ? 420 : 200, src = new THREE.Vector3();
  return {
    async load() {
      await loadPoses(S);
      if (g.sc.id !== 'cliff') return;
      const geo = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1);
      geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
      const P = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage), A = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aP', P); geo.setAttribute('aS', A); geo.instanceCount = 0;
      cloud = B.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, uniforms: { uN: G.uNoise, uC: { value: new THREE.Color(0.7, 0.68, 0.65) } } })));
      cloud.frustumCulled = false; cloud.renderOrder = 5; cloud.userData = { P, A };
      // a deeper, bluer Pacific than the bright sky would otherwise mirror
      for (const o of S.v.world.children) {
        const u = o.material?.uniforms; if (!u?.uSea || !u.uDeep) continue;
        u.uDeep.value.setRGB(0.025, 0.13, 0.24); u.uSkyI = { value: u.uSkyI.value * 0.6 }; u.uHor.value.multiplyScalar(0.6); u.uZen.value.multiplyScalar(0.9);
        o.material.fragmentShader = o.material.fragmentShader.replace('if (uSea > 0.5) fr *= 0.75;', 'if (uSea > 0.5) fr *= 0.55;').replace('smoothstep(0.2, 1.3, depth)', 'smoothstep(0.4, 2.2, depth)');
        o.material.needsUpdate = true;
      }
      const w0 = G.uWind.value.clone(); G.uWind.value.set(0.6, 2.6); B.undo(() => G.uWind.value.copy(w0));
    },
    cue(name) {
      if (name === 'ash') emit = 2.4;
      if (name === 'slam') for (let i = 0; i < 6; i++) puff(S, [0.6 + rnd(0.2), 0.8, -0.9], [rnd(0.4), 0.3, rnd(0.4)], { s: 0.1, s2: 0.4, a: 0.2, life: 1 });
    },
    update(dt) {
      if (!cloud) return;
      const w = g.cast.walter, me = g.me, gust = g.vars.gust || 0.4;
      // grit and seed heads streaming inland
      if (Math.random() < dt * 30 * gust) { const c = S.v.cam.position; puff(S, [c.x + rnd(8), me.y + Math.random() * 2.5, c.z - 4 + rnd(8)], [0.8 + rnd(0.5), rnd(0.3), 5 + gust * 6], { c: [0.9, 0.85, 0.7], s: 0.025, s2: 0.025, a: 0.6, life: 2, drag: 0 }); }
      // the can tips forward as it is emptied
      const H = S.fig('walter')?.held;
      tip += ((w.anim === 'late_scatter' ? Math.max(0, (w.v.k || 0) - 0.35) / 0.65 : 0) * 1.9 - tip) * Math.min(1, dt * 8);
      if (H?.mid && H.at) { H.obj.rotation.x = tip; src.copy(H.mid).applyQuaternion(H.obj.quaternion); H.obj.position.copy(H.at).add(H.mid).sub(src); }
      if (emit > 0) {
        emit -= dt; const n = Math.ceil(dt * N * 0.38);
        let o = g.up(w, 0, 1.75, 0.55); if (H?.obj) { H.obj.getWorldPosition(src); o = [src.x, src.y, src.z]; }
        for (let i = 0; i < n && list.length < N; i++) {
          const fine = Math.random() < 0.3;
          list.push({ x: o[0] + rnd(0.06), y: o[1] + rnd(0.06), z: o[2] + rnd(0.06), vx: rnd(0.8), vy: 0.4 + Math.random() * 1.0, vz: -1.6 - Math.random() * 1.2, t: 0, life: 2 + Math.random() * 1.8, s: fine ? 0.02 : 0.16, s2: fine ? 0.03 : 0.8 + Math.random() * 1.0, a: fine ? 0.8 : 0.2 * 420 / N, seed: Math.random() });
        }
      }
      const { P, A } = cloud.userData; let k = 0;
      const dx = me.x - w.x, dz = me.z - w.z, dl = Math.hypot(dx, dz) || 1;
      for (const p of list) {
        p.t += dt; if (p.t > p.life) continue; list[k] = p;
        // thrown seaward, then carried back across the Dude
        const sp = 2.6 + p.seed * 2.4, sw = Math.sin(p.seed * 40 + p.t * 2) * 1.3;
        const tx = dx / dl * sp - dz / dl * sw, tz = dz / dl * sp + dx / dl * sw, e = Math.min(1, dt * 3.5);
        p.vx += (tx - p.vx) * e; p.vz += (tz - p.vz) * e; p.vy += ((me.y + 1.5 - p.y) * 1.2 + Math.cos(p.seed * 30 + p.t) * 0.6 - p.vy) * e;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const u = p.t / p.life;
        P.setXYZW(k, p.x, p.y, p.z, p.seed); A.setXY(k, p.s + (p.s2 - p.s) * Math.min(1, Math.sqrt(u * 2.2)), p.a * Math.min(1, u * 10) * (1 - u) * (1 - u * 0.5)); k++;
      }
      list.length = k; cloud.geometry.instanceCount = k; P.needsUpdate = A.needsUpdate = true;
    },
    dispose() { B.free(); },
  };
}

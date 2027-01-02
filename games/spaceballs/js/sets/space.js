// Open space: the sky belongs to the renderer; this adds drifting dust for a sense of speed and optional scenery.
import * as THREE from '../gfx/three.js';
import { tier } from '../fleet/surf.js';
import { bank } from '../fleet/feel.js';
import { rng, fbm } from '../core/util.js';
import { warpTunnel, free } from './fx.js';

// Specks fixed in the world and wrapped around the camera, stretched along its motion.
function dust(n, box) {
  const r = rng(21), g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(n * 4); for (let i = 0; i < A.length; i++) A[i] = r();
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
  const u = { uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uK: { value: new THREE.Vector2(box, 1) } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 iA; uniform vec3 uCam, uVel; uniform vec2 uK; varying vec3 vQ;
      void main(){ vec3 p = mod(iA.xyz * uK.x - uCam, uK.x) - uK.x * .5; float d = length(p);
        vec4 a = viewMatrix * vec4(uCam + p, 1.), b = viewMatrix * vec4(uCam + p + uVel, 1.);
        vec2 dir = b.xy / max(-b.z, .1) - a.xy / max(-a.z, .1); float l = length(dir); dir = l > 1e-5 ? dir / l : vec2(0., 1.);
        vec4 c = mix(a, b, position.y); float s = max(-c.z, .1) * (.0016 + iA.w * .0016);
        c.xy += vec2(-dir.y, dir.x) * position.x * s + dir * (position.y * 2. - 1.) * s;
        vQ = vec3(position.xy, smoothstep(uK.x * .5, uK.x * .25, d) * smoothstep(2., 8., d) * (.25 + iA.w * .6) * uK.y);
        gl_Position = projectionMatrix * c; }`,
    fragmentShader: 'varying vec3 vQ; void main(){ float a = (1. - abs(vQ.x)) * vQ.z; gl_FragColor = vec4(vec3(.7, .78, 1.) * a, 1.); }',
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.u = u; return mesh;
}

function rocks(B) {
  const r = rng(8), out = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const mat = new THREE.MeshStandardMaterial({ color: 0x6a625c, roughness: 0.95, flatShading: true, vertexColors: true });
  for (let k = 0; k < 3; k++) {
    const g = new THREE.IcosahedronGeometry(1, tier().detail ? 3 : 1), P = g.attributes.position, col = [];
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); const f = fbm(p.x * 1.3 + p.z * 0.7 + k * 9, p.y * 1.3 - p.z, k, 4);
      p.multiplyScalar(0.6 + f * 0.9); P.setXYZ(i, p.x * 1.3, p.y * 0.8, p.z); const c = 0.5 + f; col.push(c, c * 0.95, c * 0.9);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const n = tier().detail ? 90 : 40, im = new THREE.InstancedMesh(g, mat, n);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = r.range(200, 900); p.set(Math.cos(a) * d, Math.sin(a) * d * 0.6, r.range(-800, 2400));
      const z = 3 + r() ** 3 * 40; im.setMatrixAt(i, M.compose(p, q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)), s.setScalar(z)));
    }
    im.frustumCulled = false; B.root.add(im); out.push(im);
  }
  return { dispose() { out.forEach(i => { i.geometry.dispose(); i.dispose(); }); mat.dispose(); } };
}

export default async (B, def) => {
  const T = tier(), trash = [], st = bank({ warp: 0.8, plaid: 0.6 });
  const d = T.maps && !def.clear ? dust(T.detail ? 500 : 200, 140) : null;
  if (d) { B.root.add(d); trash.push(free(d)); }
  if (def.rocks) trash.push(rocks(B));
  let planet = null, tun = null;
  const fake = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, scale: 1.4, st: { shield: 1, open: 0, air: 1 }, o: {}, visible: true, model: def.backdrop, id: 'backdrop' };
  if (def.backdrop && B.V.lib.models[def.backdrop]) {
    planet = await B.V.lib.models[def.backdrop](B.V, fake);
    planet.root.position.set(-1800, -900, 4800); planet.root.scale.setScalar(1.4); B.root.add(planet.root); trash.push(planet);
  }
  const last = new THREE.Vector3(), vel = new THREE.Vector3(), tmp = new THREE.Vector3(); let first = true;
  return {
    reset() { st.reset(); first = true; },
    update(dt, g) {
      const fx = g.props.get('fx')?.st || {}, cam = B.R.cam.position;
      const plaid = fx.plaid || 0; st.step({ warp: Math.max(fx.warp || 0, def.hyper || 0, plaid), plaid }, dt);
      if (st.warp > 0.01 && !tun) { tun = warpTunnel(400, 4000); B.root.add(tun); trash.push(free(tun)); }
      if (tun) { tun.position.copy(cam); tun.userData.set(st.warp, st.plaid); }
      if (d) {
        if (dt > 0) { tmp.subVectors(cam, last); if (first || B.V.cut || tmp.length() > 60) vel.set(0, 0, 0); else vel.lerp(tmp.divideScalar(dt), 0.3); last.copy(cam); first = false; }
        const u = d.material.uniforms;
        u.uCam.value.copy(cam); u.uVel.value.copy(vel).multiplyScalar(0.03).clampLength(0, 6); u.uK.value.y = (fx.dust ?? 1) * 0.5 * (1 - st.warp);
      }
      planet?.update?.(dt, fake, B.V);
    },
    dispose() { for (const t of trash) t.dispose?.(); },
  };
};

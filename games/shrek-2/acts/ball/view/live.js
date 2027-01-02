// Props whose look is driven every frame: crowds, ropes and a few procedural effects.
import { THREE, halos, free, rng } from './base.js';
export async function crowd(V, p) {
  const d = p.data, n = Math.max(1, Math.round(d.n * (V.q.crowd ?? 1)));
  const c = await V.people.crowd(n, { ...d, kind: d.kind, area: d.area, y: d.y || 0, mood: d.mood, face: d.face });
  const g = new V.THREE.Group(); if (!c?.object) return g;
  g.add(c.object); let m = d.mood; c.mood?.(m);
  g.userData.fixed = true;
  g.userData.update = (dt, data) => { if (data.mood !== m) { m = data.mood; c.mood?.(m); } c.update?.(dt); };
  g.addEventListener('removed', () => c.dispose?.());
  return g;
}
const end = e => (typeof e === 'function' ? e() : e.uid ? e.chest : e.pos || e);
// A hanging chain of real links.
function chainRope(V, p) {
  const T = V.THREE, d = p.data, g = new T.Group(), L = d.width * 4.5;
  const geo = new T.TorusGeometry(L * 0.28, L * 0.1, 5, 10).scale(1, 1.7, 1), mat = V.R.material('iron', { tint: '#5a5858', scale: 0.5 });
  const a = new T.Vector3().fromArray(end(d.a)), b = new T.Vector3().fromArray(end(d.b)), n = Math.min(160, Math.max(2, Math.round(a.distanceTo(b) / (L * 0.75))));
  const mesh = new T.InstancedMesh(geo, mat, n); mesh.frustumCulled = false; mesh.castShadow = true; g.add(mesh);
  const u = new T.Vector3(), dir = new T.Vector3(), Y = new T.Vector3(0, 1, 0), q = new T.Quaternion(), tw = new T.Quaternion().setFromAxisAngle(Y, Math.PI / 2), q2 = new T.Quaternion(), m = new T.Matrix4(), one = new T.Vector3(1, 1, 1);
  g.userData.fixed = true;
  g.userData.update = () => {
    a.fromArray(end(d.a)); b.fromArray(end(d.b)); q.setFromUnitVectors(Y, dir.subVectors(b, a).normalize()); q2.copy(q).multiply(tw);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; u.lerpVectors(a, b, t); u.y -= (d.sag || 0) * 4 * t * (1 - t); mesh.setMatrixAt(i, m.compose(u, i % 2 ? q2 : q, one)); }
    mesh.instanceMatrix.needsUpdate = true;
  };
  g.userData.update();
  g.addEventListener('removed', () => { geo.dispose(); mesh.dispose(); });
  return g;
}
export function rope(V, p) {
  if (p.data.chain) return chainRope(V, p);
  const T = V.THREE, d = p.data, g = new T.Group(), n = d.n || 1, seg = d.sag ? 8 : 1;
  const geo = new T.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0), mat = new T.MeshStandardMaterial({ color: d.color, roughness: 0.9 });
  const mesh = new T.InstancedMesh(geo, mat, n * seg); mesh.frustumCulled = false; g.add(mesh);
  const a = new T.Vector3(), b = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3(), dir = new T.Vector3(), Y = new T.Vector3(0, 1, 0), q = new T.Quaternion(), m = new T.Matrix4(), sc = new T.Vector3();
  g.userData.fixed = true;
  const pt = (t, o, k) => { o.lerpVectors(a, b, t); o.y -= (d.sag || 0) * 4 * t * (1 - t); if (n > 1) { const an = (k / n) * 6.283; o.x += Math.cos(an) * d.spread * (0.4 + t); o.z += Math.sin(an) * d.spread * (0.4 + t); } return o; };
  g.userData.update = () => {
    a.fromArray(end(d.a)); b.fromArray(end(d.b)); let i = 0;
    for (let k = 0; k < n; k++) for (let s = 0; s < seg; s++) { pt(s / seg, u, k); pt((s + 1) / seg, v, k); dir.subVectors(v, u); const l = dir.length() || 1e-3; q.setFromUnitVectors(Y, dir.divideScalar(l)); mesh.setMatrixAt(i++, m.compose(u, q, sc.set(d.width, l, d.width))); }
    mesh.instanceMatrix.needsUpdate = true;
  };
  g.userData.update();
  g.addEventListener('removed', () => { geo.dispose(); mat.dispose(); mesh.dispose(); });
  return g;
}

// ------------------------------------------------------------ procedural props

const owned = (g, ...o) => { for (const x of o) { x.userData.own = true; g.add(x); } g.addEventListener('removed', () => free(g)); return g; };
const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

// Pinocchio's growing nose, running along +Z for data.len metres.
export function nose(V, p) {
  const g = new THREE.Group(), m = V.R.material('wood_light', { tint: '#c89868', scale: 0.3 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 1, 10).rotateX(Math.PI / 2).translate(0, 0, 0.5), m);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), m);
  shaft.userData.keepUv = true; shaft.castShadow = tip.castShadow = true; g.add(shaft, tip);
  g.userData.update = (dt, d) => { const l = Math.max(0.02, d.len || 0.1); shaft.scale.z = l; tip.position.z = l; };
  g.userData.update(0, p.data); g.addEventListener('removed', () => { shaft.geometry.dispose(); tip.geometry.dispose(); }); return g;
}

// A checked cloth stretched between two holders and drawn back by data.pull metres.
export function blanket(V, p) {
  const g = new THREE.Group(), [w, , d] = p.size3 || [3, 0.1, 1], geo = new THREE.PlaneGeometry(w, d, 16, 4), base = geo.attributes.position.array.slice();
  const m = V.R.material('fabric', { tint: '#c04848', double: true }), mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; mesh.frustumCulled = false; mesh.userData.keepUv = true; g.add(mesh);
  g.addEventListener('removed', () => geo.dispose());
  let last = -1;
  g.userData.update = (dt, data) => {
    const k = data.pull || 0; if (Math.abs(k - last) < 0.005) return; last = k;
    const a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) { const x = base[i * 3], y = base[i * 3 + 1], u = 1 - Math.abs(x) / (w / 2); a.setXYZ(i, x, y * (0.5 + 0.5 * u) - 0.1 * u, 0.03 * Math.sin(x * 9 + y * 5) - k * Math.min(1, u * 1.25)); }
    a.needsUpdate = true; geo.computeVertexNormals();
  };
  g.userData.update(0, p.data); return g;
}

// A falling column of scalding milk.
export function milkfall(V, p) {
  const [w, h] = p.size3 || [3, 20, 3], g = new THREE.Group(), R = V.R;
  const geo = new THREE.CylinderGeometry(w * 0.32, w * 0.5, h, 24, 16, true).translate(0, h / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...R.uniforms, uH: { value: h } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float s2Time; uniform float uH; varying vec2 vU; varying float vF; void main(){ vU = vec2(uv.x, position.y / uH); vec3 p = position;
      float a = uv.x * 6.2832; p.xz *= 1. + .12 * sin(a * 5. + p.y * .9 + s2Time * 9.) + .08 * sin(a * 3. - p.y * 1.7 - s2Time * 13.);
      vec4 mv = modelViewMatrix * vec4(p, 1.); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${R.glsl.uniforms} varying vec2 vU; varying float vF; void main(){
      float n = texture2D(s2Noise, vec2(vU.x * 3., vU.y * .6 + s2Time * 1.6)).r, n2 = texture2D(s2Noise, vec2(vU.x * 7., vU.y * 1.3 + s2Time * 2.4)).g;
      float a = smoothstep(.15, .7, vF + (n - .5) * .6) * smoothstep(0., .15, vU.y) * smoothstep(1., .92, vU.y);
      vec3 c = vec3(1., .97, .92) * (s2Ambient * 1.6 + s2SunColor * .35 + .25) * (.75 + .5 * n2);
      gl_FragColor = vec4(c, a * .92);${OUT}
    }`,
  });
  const mesh = new THREE.Mesh(geo, m); mesh.userData.gfx = true; mesh.renderOrder = 15;
  return owned(g, mesh);
}

// A roiling ball of enchanted fire.
export function fireball(V, p) {
  const R = V.R, g = new THREE.Group(), col = new THREE.Color(p.data.color || '#a070ff'), r = (p.size3?.[0] || 3) / 2;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...R.uniforms, uC: { value: col } },
    vertexShader: `uniform float s2Time; varying vec3 vP; varying float vF; void main(){ vP = position; vec3 p = position * (1. + .1 * sin(position.x * 4. + s2Time * 14.) * sin(position.y * 5. + s2Time * 11.));
      vec4 mv = modelViewMatrix * vec4(p, 1.); vF = max(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)), 0.); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${R.glsl.uniforms} uniform vec3 uC; varying vec3 vP; varying float vF; void main(){
      float n = texture2D(s2Noise, vP.xy * .25 + vec2(s2Time * .7, -s2Time * 1.1)).r + texture2D(s2Noise, vP.zy * .4 - s2Time).g;
      vec3 c = mix(uC * (1.2 + n), mix(uC, vec3(1.), .6) * 4., smoothstep(.8, 1.4, vF * n * 1.2)); gl_FragColor = vec4(c, 1.);${OUT}
    }`,
  });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.8, 3), m); core.userData.gfx = true;
  g.add(halos(R, [[0, 0, 0, r * 3.5, col]], { k: 0.8 }));
  return owned(g, core);
}

// Soft puffs gathered into a heart.
export function heartcloud(V, p) {
  const R = V.R, g = new THREE.Group(), r = rng(77), n = 150, pos = [], cor = [], dat = [], idx = [];
  const edge = t => [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)];
  for (let i = 0; i < n; i++) {
    const [x, y] = edge((i / n) * 6.2832), k = i % 4 ? r.range(0.92, 1.04) : r.range(0.3, 0.8), s = r.range(0.45, 0.8) * (i % 4 ? 1 : 1.3), ph = r() * 6.28, z = r.range(-0.3, 0.3);
    for (let j = 0; j < 4; j++) { pos.push((x * k) / 16 * 2.8, 2.5 + ((y + 2) * k) / 16 * 2.6, z); cor.push(j & 1 ? 1 : -1, j & 2 ? 1 : -1); dat.push(s, ph, i % 4 ? 0.5 : 0.15); }
    const b = i * 4; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('cor', new THREE.Float32BufferAttribute(cor, 2)); geo.setAttribute('dat', new THREE.Float32BufferAttribute(dat, 3)); geo.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...R.uniforms, uC: { value: new THREE.Color(p.data.color || '#ff9cc8') } }, transparent: true, depthWrite: false,
    vertexShader: `uniform float s2Time; attribute vec2 cor; attribute vec3 dat; varying vec2 vU; varying vec3 vD; void main(){ vU = cor; vD = dat;
      vec3 p = position + vec3(sin(s2Time + dat.y), cos(s2Time * .8 + dat.y * 2.), 0.) * .08; vec4 mv = modelViewMatrix * vec4(p, 1.);
      mv.xy += cor * dat.x * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${R.glsl.uniforms} uniform vec3 uC; varying vec2 vU; varying vec3 vD; void main(){
      float n = texture2D(s2Noise, vU * .2 + vD.y + s2Time * .02).r; float a = smoothstep(1., .1, length(vU) + (n - .5) * .5) * vD.z;
      gl_FragColor = vec4(uC * (.9 + .5 * vU.y * .5 + n * .4), a);${OUT}
    }`,
  });
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.userData.gfx = true; mesh.renderOrder = 16;
  return owned(g, mesh);
}

// The temple idol and the riding horse.
import * as THREE from '../gfx/three.js';
import { rig } from './rig.js';
import { SU } from './surf.js';
import { opts, odometer } from './craft.js';
import { F, ON, bank, seg } from './feel.js';

const NOISE = `float fh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
float ff(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * fn(p); p = p * 2.03 + 7.1; a *= .5; } return s; }`;

// A tongue of fire that turns about its own axis to face the eye. Both eyes share one draw.
function flames(spots, w, h) {
  const P = [], C = [], I = [];
  spots.forEach((s, i) => {
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x, y, i); C.push(...s); }
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const u = { sTime: SU.sTime, uF: { value: new THREE.Vector4(w, h, 0, 0) } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aC; uniform vec4 uF; varying vec3 vQ;
      void main(){ vec4 c = modelViewMatrix * vec4(aC, 1.); float k = length(modelMatrix[0].xyz);
        vec3 up = normalize(mat3(modelViewMatrix) * vec3(0., 1., .45)); vec3 side = normalize(cross(up, normalize(-c.xyz)));
        c.xyz += side * position.x * uF.x * k * (.5 + .5 * uF.z) + up * position.y * uF.y * k * uF.z;
        vQ = position; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform float sTime; uniform vec4 uF; varying vec3 vQ; ${NOISE}
      void main(){ vec2 p = vQ.xy; float o = vQ.z * 7.3;
        float n = ff(vec2(p.x * 2. + o, p.y * 3. - sTime * 3.)), n2 = ff(vec2(p.x * 4. + o, p.y * 6. - sTime * 5.));
        float shape = (1. - p.y) * .8 - abs(p.x + (n - .5) * .8 * p.y);
        float v = clamp(shape * 2. + (n - .5) * 1.4 + (n2 - .5) * .6 - p.y * .5, 0., 1.) * smoothstep(0., .15, p.y) * smoothstep(1., .7, abs(p.x));
        vec3 c = mix(vec3(.8, .1, .02), vec3(1., .5, .1), smoothstep(.1, .5, v)); c = mix(c, vec3(1., .85, .5), smoothstep(.6, 1., v));
        gl_FragColor = vec4(c * v * uF.w, 1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.userData.u = u;
  return mesh;
}

export async function statue(V, p) {
  const R = await rig('fleet/statue', opts('statue', p, { surf: { unit: 2, grime: 1, dust: 0.4, dustC: 0x8a8070, low: 0.5, dao: 0.6, relief: 1 }, lodK: 12 }));
  const P = R.parts, M = R.md.meta.marks, S = bank({ door: F.idolDoorS, eyes: F.idolEyesS });
  const fire = flames(['eyeL', 'eyeR'].map(k => [M[k][0], M[k][1] - 0.2, M[k][2] - 0.05]), 0.42, 1.7);
  R.root.add(fire);
  let light = null;
  const mid = new THREE.Vector3(0, M.eyeL[1], M.eyeL[2] + 1.2);
  return {
    root: R.root, rig: R,
    dispose() { light?.off(); fire.geometry.dispose(); fire.material.dispose(); R.dispose(); },
    update(dt, p, V) {
      S.step(p.st, dt); const t = V.time, calm = V.opts?.motion ?? 1, fl = ON.flicker ? V.opts?.flash ?? 1 : 0;
      R.u.uK3.value.x = p.y;
      // the slab grinds back into the robe and then rises
      const d = S.door, moving = d > 0.01 && d < 0.99 ? 1 : 0, r = P.door.userData.rest;
      P.door.position.set(r.x + Math.sin(t * F.idolShakeHz) * F.idolShakeM * moving * calm, r.y + seg(d, 0.15, 1) * F.idolDoorM, r.z - seg(d, 0, 0.2) * 0.35);
      P.door.visible = d < 0.999;
      R.chan[3] = seg(d, 0.1, 0.8);
      const e = S.eyes, k = 1 + F.flameK * fl * (Math.sin(t * F.flameHz) * 0.6 + Math.sin(t * F.flameHz * 2.3 + 1) * 0.4);
      P.eyes.visible = fire.visible = e > 0.01; R.chan[1] = e * k;
      fire.userData.u.uF.value.z = e; fire.userData.u.uF.value.w = 2.2 * e * k;
      if (e > 0.01 && !light && V.R?.fxLight) light = V.R.fxLight(0xff6020, 0, F.flameLightM * p.scale);
      if (light) { if (e <= 0.01) { light.off(); light = null; } else { light.i = F.flameLightK * e * k; R.root.localToWorld(light.pos.copy(mid)); } }
      R.lod(V, p);
    },
  };
}

// ------------------------------------------------------------------ horse
// Move the weights out of the edge channel into skin attributes, once per geometry.
function skinned(g) {
  if (g.attributes.skinIndex) return g;
  const E = g.attributes.aEdge.array, n = E.length / 4, I = new Uint16Array(n * 4), W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const w = Math.min(1, Math.max(0, E[i * 4 + 2])); I[i * 4] = Math.round(E[i * 4]); I[i * 4 + 1] = Math.round(E[i * 4 + 1]); W[i * 4] = w; W[i * 4 + 1] = 1 - w; }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4));
  g.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1e4), 4));
  return g;
}

// One leg through a stride. u in 0..1; the hoof is on the ground for the first `duty` of it.
// Returns [swing, bend]: swing -1 (back) .. 1 (forward), bend 0..1 while the leg recovers.
export function stride(u, duty = 0.4) {
  u -= Math.floor(u);
  if (u < duty) return [1 - 2 * (u / duty), 0];
  const v = (u - duty) / (1 - duty), e = v * v * (3 - 2 * v);
  return [-1 + 2 * e, Math.sin(v * Math.PI)];
}
// Footfall offsets: a four-beat walk and a transverse gallop.
const LEGS = [['hL', 0, 0, false], ['hR', 0.5, 0.1, false], ['fL', 0.25, 0.38, true], ['fR', 0.75, 0.48, true]];

export async function horse(V, p) {
  const R = await rig('fleet/horse', opts('horse', p, { own: false, surf: { unit: 0.5, grime: 0.5, dust: 0.1, rim: 1.5 } }));
  const part = R.parts.body, old = part.userData.mesh, def = R.md.meta.bones;
  const geos = R.md.meta.parts.body.lod.map((_, i) => skinned(R.md.geo('body', i)));
  const B = {}, list = def.map(([n]) => (B[n] = Object.assign(new THREE.Bone(), { name: n })));
  def.forEach(([, par, x, y, z], i) => { const o = par < 0 ? [0, 0, 0, 0, 0] : def[par]; list[i].position.set(x - o[2], y - o[3], z - o[4]); if (par >= 0) list[par].add(list[i]); });
  const mesh = new THREE.SkinnedMesh(geos[0], R.mat);
  mesh.add(list[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  part.remove(old); part.add(mesh); part.userData.mesh = mesh;
  let seed = 0; for (const c of String(p?.id || '')) seed = (seed * 31 + c.charCodeAt(0)) % 997;
  const S = bank({ gallop: F.gaitS }), od = odometer();
  let ph = (seed % 100) / 100, walk = 0, rider = null, look = 0;
  const rest = list[0].position.y;
  return {
    root: R.root, rig: R, bones: B,
    dispose() { mesh.skeleton.dispose(); R.dispose(); },
    update(dt, p, V) {
      S.step(p.st, dt); od.step(p, dt);
      const t = V.time + seed, idle = ON.idle ? 1 : 0;
      const auto = od.v > F.gallopMinMS ? 1 : 0, gal = Math.min(1, Math.max(S.gallop, auto));
      walk += ((od.v > F.walkMinMS ? 1 : 0) - walk) * Math.min(1, dt / F.gaitS * 2);
      const amp = Math.max(gal, walk), hz = F.walkHz + (F.gallopHz - F.walkHz) * gal;
      // keep step with the rider's own bobbing when there is one
      if ((look -= dt) <= 0) { look = 0.5; rider = null; for (const [a, b] of V.bodies || []) if (a.attach?.on === p) { rider = b.an; break; } }
      if (gal > 0.5 && typeof rider?.t === 'number') ph = rider.t * 7 / Math.PI / 2; else ph += dt * hz;
      const a = ph * Math.PI * 2;
      for (const [n, w0, g0, fore] of LEGS) {
        const [sw, bend] = stride(ph + (gal > 0.5 ? g0 : w0), 0.62 - 0.24 * gal), k = F.strideRad * amp * (0.55 + 0.45 * gal);
        // +x rotation carries a hanging leg backward
        B[n].rotation.x = -sw * k * (fore ? 1 : 0.85);
        B[n + '2'].rotation.x = (fore ? 1 : -0.6) * bend * F.kneeRad * amp;
        B[n + '3'].rotation.x = bend * 0.9 * amp;
      }
      const bob = Math.abs(Math.sin(a * 2)) * F.gallopBobM * gal + Math.sin(a * 2) * 0.012 * walk * (1 - gal);
      B.root.position.y = rest + bob - 0.03 * gal;
      B.root.rotation.x = Math.sin(a) * F.gallopPitchRad * gal;
      B.hips.rotation.x = Math.sin(a + 1) * 0.04 * gal; B.chest.rotation.x = -Math.sin(a + 1) * 0.03 * gal;
      const br = Math.sin(t * F.breathHz * 6.283) * idle;
      B.chest.scale.set(1 + br * 0.008, 1 + br * 0.006, 1);
      const nod = Math.sin(a + 0.6) * F.nodRad * amp * (0.5 + gal * 0.5), toss = Math.max(0, Math.sin(t * 0.7) - 0.85) * 6 * idle * (1 - amp);
      B.neck.rotation.set(0.12 * gal + nod + br * 0.015 + toss * 0.08, Math.sin(t * 0.31) * 0.12 * idle * (1 - amp), 0);
      B.neck2.rotation.x = nod * 0.5;
      B.head.rotation.set(-nod * 0.8 - 0.1 * gal + Math.sin(t * 9) * 0.06 * toss, 0, Math.sin(t * 7) * 0.08 * toss);
      const swish = Math.sin(t * 1.7) * Math.max(0, Math.sin(t * 0.45)) * idle;
      B.tail.rotation.set(0.05 + 0.55 * gal + Math.sin(a) * 0.1 * amp, 0, swish * F.tailRad);
      B.tail2.rotation.set(-0.25 * gal + Math.sin(a - 1) * 0.25 * amp, 0, Math.sin(t * 1.7 - 0.8) * Math.max(0, Math.sin(t * 0.45)) * idle * F.tailRad * 1.5);
      // the rig still swaps geometry on the mesh it made; follow it
      R.lod(V, p); mesh.geometry = old.geometry;
    },
  };
}

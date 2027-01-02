// A silver hunter-cased pocket watch lying in an open hand. It is built large, with a dial of radius 1,
// so that the camera can come as close as it likes. Watch and hand were modelled in Blender.
import * as THREE from '../../vendor/three.js';
import { smooth } from '../../core/util.js';
import { TAU, H, circle } from '../act3/geo.js';
import { L, watchTime, tickAngle } from './reel.js';
import { T } from './tuning.js';
import { glows, lit } from './kit.js';
import { bundle, map, pbr, studio } from './models.js';

export const look = ['warm', {
  sky: 'none', fog: 0, fogMax: 0, fogCol: [0, 0, 0], sunI: 0, haze: 0, vol: 0, wet: 0,
  amb: [0.012, 0.014, 0.008], gnd: [0.008, 0.007, 0.004], envI: 0.05, spec: 1, exp: 1.2, bloom: 0.12, lampCast: 0, coolCast: 0, tame: 0,
  mid: [0.98, 1.1, 0.74], shadow: [0.85, 1.1, 0.85], high: [1.0, 1.06, 0.86], olive: 1, vig: 1.0, rim: [0.02, 0.02, 0.01], rimL: 0.1, fill: [0, 0, 0], ao: 1, con: 1.18, sat: 1.05, knee: 0.5,
}];
export const looks = {
  dial: ['warm', { ...look[1], mid: [0.86, 1.15, 0.7], high: [0.98, 1.08, 0.78], shadow: [0.7, 1.15, 0.85], exp: 1.0 }],
};

let shared = null; // the watch's meshes, for the small copy in the doctor's hand

export function loadWatch() { return shared ||= bundle('watch', false); }
export function dropWatch() { shared = null; }

// Per shot: where the key light stands, what it falls on, how strong and how wide; `face` dims the enamel
// and `fall` is how far the light dies away across the dial, as when a lid shades one side.
const KEYS = {
  watch: { pos: [4.6, 3.8, 4.8], at: [1.3, 0.3, 0], i: 36, angle: 0.34, face: 0.7, fall: [-0.9, 0.6, 0.35] },
  dial: { pos: [3.0, 2.6, 4.0], at: [0.4, -0.2, 0], i: 16, angle: 0.2, face: 0.85, fall: [-0.7, 0.25, 0.2] },
  palm: { pos: [3.0, 5.0, 5.5], at: [0.6, 0.5, 0], i: 42, angle: 0.42, face: 0.7, fall: [-0.9, 0.6, 0.4] },
};

export async function build(P) {
  const { D } = P;
  const big = [512, 1024, 2048, 2048, 2048][D.lv], mid = Math.min(big, 1024), lin = { srgb: false, max: mid };
  const [W, Hd, wc, wn, wm, dc, dn, dm, sc, sn, hc, hn, hm] = await Promise.all([
    loadWatch(), bundle('hand', D.lo),
    map(D, 'watch_c', { max: mid }), D.min ? null : map(D, 'watch_n', { srgb: false, max: big }), map(D, 'watch_m', lin),
    map(D, 'dial', { max: big }), D.min ? null : map(D, 'dial_n', lin), D.min ? null : map(D, 'dial_m', lin),
    map(D, 'seconds', { max: mid }), D.min ? null : map(D, 'seconds_n', lin),
    map(D, 'hand_c', { max: mid }), D.min ? null : map(D, 'hand_n', lin), D.min ? null : map(D, 'hand_m', lin),
  ]);
  D.end(dropWatch);
  const rig = P.group([0, 0, 0]);
  const shadows = D.R.q.shadows > 0;
  const put = (B, name, mat, parent, at) => {
    const n = D.lo && B.has(name + '~') ? name + '~' : name;
    const me = D.mesh(B.geo(n), mat, parent, { at }); me.castShadow = me.receiveShadow = shadows; me.name = 'act6:' + name; return me;
  };

  // what the silver mirrors: a broad warm lamp high on the right, a barred window, the glow of the hand below
  const env = studio(D, {
    top: [0.05, 0.055, 0.04], bottom: [0.02, 0.014, 0.008],
    cards: [
      { at: [14, 10, 12], size: [12, 8], color: [3.6, 3.2, 2.4] },
      { at: [4, 16, 14], size: [16, 3], color: [1.6, 1.5, 1.1] },
      { at: [-16, 4, 8], size: [6, 14], color: [0.5, 0.65, 0.6], bars: 4 },
      { at: [10, -12, 10], size: [10, 4], color: [0.8, 0.6, 0.35] },
      { at: [0, 0, -20], size: [30, 30], color: [0.25, 0.14, 0.08] },
      { at: [-6, 18, -4], size: [8, 8], color: [0.9, 0.8, 0.6] },
      { at: [18, -2, -6], size: [4, 16], color: [1.4, 1.1, 0.7] },
    ],
  });
  const metal = pbr(D, { c: wc, n: wn, m: wm, envMap: env, envMapIntensity: 1, finish: { kind: 'none' } });
  if (!env) { metal.metalnessMap = null; metal.metalness = 0.3; }
  const enamel = (c, n, m) => pbr(D, { c, n, m, roughness: 0.3, vertexColors: true, envMap: env, envMapIntensity: 0.5, emissive: 0xffffff, emissiveMap: c, emissiveIntensity: D.min ? 0.3 : 0.015, finish: { kind: 'none' }, ...(D.hi ? { physical: { clearcoat: 0.6, clearcoatRoughness: 0.12 } } : {}) });

  const watch = D.group(rig);
  put(W, 'case', metal, watch);
  const { hinge, hook, chain, crown, lid } = W.meta;
  const hg = D.group(watch); hg.rotation.z = crown;
  const cover = put(W, 'lid', metal, hg, hinge); cover.rotation.y = -lid;
  const faces = [enamel(dc, dn, dm), enamel(sc, sn, null)];
  const discs = [put(W, 'dial', faces[0], watch), put(W, 'sub', faces[1], watch, [0, L.subY, -0.03])];
  for (const d of discs) { d.castShadow = false; d.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(d.geometry.attributes.position.count * 3).fill(1), 3)); }
  const shadeFace = ([x0, x1, low]) => { for (const d of discs) {
    const p = d.geometry.attributes.position, c = d.geometry.attributes.color;
    for (let i = 0; i < p.count; i++) { const s = smooth((p.getX(i) + (p.getY(i) + d.position.y) * 0.35 - x0) / (x1 - x0)), v = low + (1 - low) * s; c.setXYZ(i, v, v, v); }
    c.needsUpdate = true;
  } };

  // hands of the watch, each with a soft shadow laid on the dial
  const shade = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }); D.end(() => shade.dispose());
  const pointer = (name, at, lift) => {
    const h = put(W, name, metal, watch, at); h.castShadow = false;
    const s = new THREE.Mesh(h.geometry, shade); s.position.set(at[0] - lift * 0.8, at[1] - lift * 0.7, at[2] - lift + 0.004); s.renderOrder = 1; watch.add(s);
    return a => { h.rotation.z = s.rotation.z = -a; };
  };
  const hour = pointer('hour', [0, 0, 0.035], 0.035), minute = pointer('minute', [0, 0, 0.055], 0.055), second = pointer('second', [0, L.subY, -0.014], 0.016);

  // clasp and chain
  const clasp = put(W, 'clasp', metal, watch, hook); clasp.rotation.set(0, 0.5, -0.12, 'ZYX');
  const links = new THREE.InstancedMesh(W.geo(D.lo ? 'link~' : 'link'), metal, chain.length - 1);
  const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i], b = chain[i + 1]; d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); o.quaternion.setFromUnitVectors(up, d); o.rotateY(i % 2 ? 1.3 : 0.2); o.updateMatrix(); links.setMatrixAt(i, o.matrix);
  }
  links.castShadow = shadows; links.userData.own = true; links.frustumCulled = false; watch.add(links); D.end(() => links.dispose());

  // the crystal
  if (!D.min) {
    const gm = pbr(D, { color: 0x000000, roughness: 0.06, metalness: 0, envMap: env, envMapIntensity: 1.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, finish: { kind: 'none' } });
    const g = put(W, 'glass', gm, watch, [0, 0, 0.09]); g.castShadow = g.receiveShadow = false; g.renderOrder = 3;
  }

  // the hand
  const skin = pbr(D, { c: hc, n: hn, m: hm, roughness: 0.5, envMap: env, envMapIntensity: 0.3, finish: { kind: 'skin', sss: 1.2, trans: 0.25, rim: 0.15, fill: 0, grime: 0, wear: 0 } });
  skin.normalScale.set(0.9, 0.9);
  put(Hd, 'hand', skin, rig);

  // darkness behind, with a few lamps far out of focus
  const back = new THREE.MeshBasicMaterial({ color: 0x020201, side: THREE.BackSide }); D.end(() => back.dispose());
  P.mesh(new THREE.SphereGeometry(60, 16, 8), back);
  const r = P.r, far = [];
  for (let i = 0; i < 10; i++) far.push([r.range(-14, 14), r.range(-8, 10), r.range(-30, -16), r.range(1.5, 3.5), lit(r() < 0.7 ? 0xffa850 : 0x80a0a0, r.range(0.03, 0.08))]);
  glows(P, far, { fog: 0 });

  const K = KEYS.watch;
  const key = P.light(K.pos, { target: K.at, color: 0xffe0b0, intensity: K.i, range: 30, angle: K.angle, penumbra: 1, shadow: true, cast: false, haze: 0, vol: 0, priority: 3, near: 1 });
  P.light([-5, 3, 5], { color: 0xa8b090, intensity: 2.5, range: 25, cast: false, haze: 0 });
  P.light([4, -3, -3], { color: 0xffa060, intensity: 10, range: 20, cast: false, haze: 0, lv: 1 });

  let cur = null;
  P.tick((t, u, sh) => {
    const k = KEYS[sh.id] || K;
    if (k !== cur) { cur = k; key.set({ pos: k.pos, target: k.at, intensity: k.i * T.watchKey, angle: k.angle }); for (const f of faces) f.color.setRGB(k.face * 0.95, k.face, k.face * 0.85); shadeFace(k.fall); }
    const s = watchTime(t);
    second(tickAngle(s) / 60 * TAU);
    const mins = 59 + s / 60;
    minute(mins / 60 * TAU); hour((11 + mins / 60) / 12 * TAU);
    const a = T.handSwayRad * (T.calmMotion + (1 - T.calmMotion) * (D.R.settings?.motion ?? 1));
    rig.rotation.set(Math.sin(t * 1.3) * a, Math.sin(t * 0.9 + 1) * a * 1.4, Math.sin(t * 0.7) * a * 0.5);
    rig.position.y = Math.sin(t * 1.7) * a;
  });
}

// The same watch at its true size, for the doctor's hand. The dial faces +Z.
export async function smallWatch(P, s = 0.033) {
  const { D } = P, g = new THREE.Group(), inner = D.group(g); inner.scale.setScalar(s);
  const metal = new THREE.MeshStandardMaterial({ color: 0xc0bcb0, metalness: D.min ? 0 : 0.8, roughness: 0.35, emissive: 0x14120e });
  metal.userData.finish = { kind: 'none' };
  const face = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.85, 0.7) });
  D.end(() => { metal.dispose(); face.dispose(); });
  map(D, 'dial', { max: 128 }).then(t => { face.map = t; face.needsUpdate = true; }).catch(() => {});
  try {
    const W = await loadWatch();
    const add = (n, m, parent = inner) => { const me = D.mesh(W.geo(n + '~'), m, parent); me.castShadow = false; return me; };
    add('case', metal); add('dial', face); add('sub', face).position.set(0, L.subY, -0.01);
    const hg = D.group(inner); hg.rotation.z = W.meta.crown;
    const c = add('lid', metal, hg); c.position.set(...W.meta.hinge); c.rotation.y = -W.meta.lid * 1.1;
    add('minute', metal).position.z = 0.05;
  } catch (e) {
    P.part(q => {
      q.m('metal#c8c8c0'); q.at(0, 0, 0, { rx: H }, () => q.lathe([[0, -0.5], [0.9, -0.4], [1.17, -0.15], [1.12, 0.1], [1.0, 0.1], [1.0, 0]], 0, 0, 0, { seg: 20 }));
      q.m('glow#e8e0c8*0.8'); q.poly(circle(1, 20), 0.02);
    }, { parent: inner, shadow: false });
  }
  g.visible = false; P.root.add(g);
  return g;
}

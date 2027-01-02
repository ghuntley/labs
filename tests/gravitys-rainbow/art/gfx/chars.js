// Exercises set.attach with the kinds of material a character pipeline brings.
//   ?set=demo&scene=/tests/gravitys-rainbow/art/gfx/chars.js
import * as T from '/games/gravitys-rainbow/js/gfx/three.js';
import { Fn, float, vec3, vec4, uniform, texture, uv, dot, max, mix, normalWorld, normalView, positionViewDirection, diffuseColor, positionLocal } from '/games/gravitys-rainbow/js/vendor/three.tsl.js';

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const strands = () => canvasTex(256, 256, (g, w, h) => {
  for (let i = 0; i < 160; i++) {
    const x = rnd() * w, len = h * (0.6 + rnd() * 0.4), v = 150 + rnd() * 105;
    const gr = g.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, `rgba(${v},${v},${v},1)`); gr.addColorStop(0.7, `rgba(${v},${v},${v},.8)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.strokeStyle = gr; g.lineWidth = 1 + rnd() * 2.5; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + (rnd() - 0.5) * 20, len / 2, x + (rnd() - 0.5) * 30, len); g.stroke();
  }
});
const pores = () => {
  const t = canvasTex(256, 256, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { im.data[i * 4] = 128 + (rnd() - 0.5) * 50; im.data[i * 4 + 1] = 128 + (rnd() - 0.5) * 50; im.data[i * 4 + 2] = 250; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
  }, false); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(6, 6); return t;
};
const iris = () => canvasTex(128, 128, (g, w) => {
  g.fillStyle = '#e8e0d8'; g.fillRect(0, 0, w, w);
  const r = g.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, 30); r.addColorStop(0, '#000'); r.addColorStop(0.3, '#000'); r.addColorStop(0.35, '#6a7a50'); r.addColorStop(0.9, '#2c3a28'); r.addColorStop(1, '#e8e0d8');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});

// A rough head: enough form to judge light on a face.
function headGeo() {
  const g = new T.SphereGeometry(0.1, 64, 48), p = g.attributes.position, v = new T.Vector3();
  const bump = (x, y, z, r, a) => { const d = Math.hypot(v.x - x, v.y - y, v.z - z) / r; return a * Math.exp(-d * d); };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); v.multiply(new T.Vector3(0.8, 1.15, 1));
    if (v.y < 0) v.x *= 1 + v.y * 2.2;
    let o = 0;
    for (const s of [-1, 1]) { o += bump(s * 0.032, 0.012, 0.09, 0.018, -0.012) + bump(s * 0.03, 0.035, 0.09, 0.02, 0.006) + bump(s * 0.045, -0.02, 0.075, 0.025, 0.006); }
    o += bump(0, -0.015, 0.1, 0.016, 0.028) + bump(0, 0.01, 0.1, 0.012, 0.01) + bump(0, -0.055, 0.09, 0.018, 0.008) + bump(0, -0.09, 0.07, 0.025, 0.012);
    v.addScaledVector(v.clone().normalize(), o); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}

class WrapModel extends T.PhysicalLightingModel {
  direct(a, b) { super.direct(a, b); a.reflectedLight.directDiffuse.addAssign(diffuseColor.rgb.mul(a.lightColor).mul(dot(normalView, a.lightDirection).add(0.5).div(1.5).saturate().sub(dot(normalView, a.lightDirection).max(0))).mul(vec3(1, 0.3, 0.2)).mul(0.3)); }
}
class CustomSkin extends T.MeshPhysicalNodeMaterial {
  constructor(p) { super(p); this.myParam = uniform(0.5); this.extra = { tag: 'kept' }; }
  setupLightingModel() { return new WrapModel(this.useClearcoat, this.useSheen); }
}

export default async function (H) {
  const E = H.engine, set = H.set, first = Object.values(H.shots)[0];
  const q = new URLSearchParams(location.search);
  const cam = new T.Vector3(...first.pos), f = new T.Vector3(...first.at).sub(cam).setY(0).normalize(), side = new T.Vector3(-f.z, 0, f.x);
  const at = q.get('at') ? new T.Vector3(...q.get('at').split(',').map(Number)) : cam.clone().addScaledVector(f, 2.2).setY(0);
  const yaw = Math.atan2(-f.x, -f.z);
  const hairT = strands(), poreT = pores(), irisT = iris(), hg = headGeo();
  const checks = [];
  const check = (n, ok) => { checks.push([n, !!ok]); if (!ok) console.error('check failed: ' + n); };

  const bust = (x, skin, hair, eye, coat) => {
    const g = new T.Group(), add = (geo, m, px, py, pz, s) => { const o = new T.Mesh(geo, m); o.position.set(px, py, pz); if (s) o.scale.set(...s); g.add(o); return o; };
    add(new T.CapsuleGeometry(0.16, 0.5, 8, 24), coat, 0, 1.12, 0, [1.2, 1, 0.7]);
    add(new T.CylinderGeometry(0.05, 0.058, 0.16, 24), skin, 0, 1.5, -0.005);
    add(hg, skin, 0, 1.65, 0);
    for (const s of [-1, 1]) {
      const eg = new T.SphereGeometry(0.0125, 32, 24); eg.rotateY(-Math.PI / 2);
      const uvA = eg.attributes.uv, pa = eg.attributes.position; for (let i = 0; i < pa.count; i++) uvA.setXY(i, 0.5 + pa.getX(i) / 0.025, 0.5 + pa.getY(i) / 0.025);
      add(eg, eye, s * 0.032, 1.662, 0.078);
      add(new T.SphereGeometry(0.02, 16, 12), skin, s * 0.08, 1.645, 0, [0.4, 1.4, 0.9]);
    }
    const cap = new T.MeshStandardNodeMaterial({ color: 0x2a1a10, roughness: 0.6 });
    add(new T.SphereGeometry(0.104, 32, 16, 0, Math.PI * 2, 0, 1.25), cap, 0, 1.665, -0.012, [0.82, 1.12, 1.02]);
    // hair cards
    const cards = [], m4 = new T.Matrix4(), e = new T.Euler(), qq = new T.Quaternion();
    for (let i = 0; i < 90; i++) {
      const a = rnd() * Math.PI * 2, el = 0.2 + rnd() * 1.1, c = new T.PlaneGeometry(0.05, 0.11, 1, 3); c.translate(0, -0.04, 0);
      const front = Math.cos(a) > 0.5; if (front) c.scale(1, 0.6, 1);
      e.set(-0.5 - el * 0.5, a, (rnd() - 0.5) * 0.5, 'YXZ'); qq.setFromEuler(e);
      const r = Math.cos(el) * 0.1;
      m4.compose(new T.Vector3(Math.sin(a) * r * 0.82, 1.67 + Math.sin(el) * 0.115, Math.cos(a) * r - 0.01), qq, new T.Vector3(1, 1, 1));
      c.applyMatrix4(m4); cards.push(c);
    }
    const pos = [], nor = [], uvs = [], idx = []; let n = 0;
    for (const c of cards) { pos.push(...c.attributes.position.array); nor.push(...c.attributes.normal.array); uvs.push(...c.attributes.uv.array); for (const i of c.index.array) idx.push(i + n); n += c.attributes.position.count; }
    const hm = new T.BufferGeometry(); hm.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); hm.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); hm.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); hm.setIndex(idx);
    add(hm, hair, 0, 0, 0);
    g.position.copy(at).addScaledVector(side, x); g.rotation.y = yaw + 0.35; E.scene.add(g);
    return g;
  };

  // 1 stock physical features
  const s1 = new T.MeshSSSNodeMaterial({ color: 0xc89878, roughness: 0.45, normalMap: poreT, normalScale: new T.Vector2(0.3, 0.3) }); s1.name = 'skin';
  s1.thicknessColorNode = vec3(0.9, 0.3, 0.2); s1.thicknessScaleNode = float(3);
  const h1 = new T.MeshPhysicalNodeMaterial({ color: 0x6a4428, map: hairT, roughness: 0.4, anisotropy: 0.8, anisotropyRotation: Math.PI / 2, alphaTest: 0.4, alphaToCoverage: true, side: T.DoubleSide });
  const e1 = new T.MeshPhysicalNodeMaterial({ map: irisT, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03 });
  const c1 = new T.MeshPhysicalNodeMaterial({ color: 0x3a3f4a, roughness: 0.85, sheen: 1, sheenRoughness: 0.5, sheenColor: new T.Color(0.5, 0.5, 0.6) });
  const b1 = bust(-0.45, s1, h1, e1, c1); const u1 = set.attach(b1);
  check('node material kept', b1.children[0].material === c1);

  // 2 built-in shading, soft blended hair, transmissive cornea
  const s2 = new T.MeshStandardNodeMaterial({ color: 0xb08068, roughness: 0.45, normalMap: poreT, normalScale: new T.Vector2(0.3, 0.3) }); s2.userData.shade = 'skin';
  const h2 = new T.MeshStandardNodeMaterial({ color: 0x8a6038, map: hairT, roughness: 0.35, side: T.DoubleSide, alphaTest: 0.4 }); h2.userData.shade = 'hair'; h2.userData.softAlpha = true;
  const e2 = new T.MeshStandardMaterial({ map: irisT, roughness: 0.4 }); e2.userData.shade = 'eye';
  const c2 = new T.MeshStandardMaterial({ color: 0x5a2a24, roughness: 0.9 }); c2.userData.shade = 'cloth';
  const b2 = bust(0, s2, h2, e2, c2); set.attach(b2);
  c2.opacity = 0.99; E.frame(0); check('classic edits mirrored', b2.children[0].material.opacity === 0.99);

  // 3 custom subclass, hooks, cyclic userData, late child
  const s3 = new CustomSkin({ color: 0x8a5c44, roughness: 0.5 }); s3.userData.self = s3;
  const h3 = new T.MeshStandardNodeMaterial({ color: 0x201810, map: hairT, roughness: 0.4, transparent: true, depthWrite: false, side: T.DoubleSide });
  h3.userData.direct = (l, acc, s) => { l.base(); acc.diffuse.addAssign(s.albedo.mul(l.color).mul(0.05)); };
  const e3 = new T.MeshPhysicalNodeMaterial({ map: irisT, roughness: 0.05, transmission: 0.6, thickness: 0.005, ior: 1.4 });
  const c3 = new T.NodeMaterial(); c3.userData.noAttach = false;
  const F = set.field;
  c3.colorNode = Fn(() => { const acc = F.irradiance(normalWorld, false).toVar(); F.each(l => { acc.addAssign(l.color.mul(dot(normalWorld, l.L).max(0))); }); return vec3(0.1, 0.16, 0.1).mul(acc).mul(1 / Math.PI); })();
  const b3 = bust(0.45, s3, h3, e3, c3); set.attach(b3);
  check('subclass kept', b3.children[1].material === s3 && s3.extra.tag === 'kept');
  const late = new T.Mesh(new T.TorusGeometry(0.07, 0.02, 8, 24), new T.MeshLambertNodeMaterial({ color: 0x777766 })); late.rotation.x = Math.PI / 2; late.position.y = 1.47; b3.add(late);
  check('late child lit', !!late.material._gr);
  const frag = new T.NodeMaterial(); frag.fragmentNode = vec4(F.reflection(normalWorld, 0.2), 1);
  const fm = new T.Mesh(new T.SphereGeometry(0.03, 24, 16), frag); fm.position.set(0.1, 1.3, 0.13); b3.add(fm);
  const glow = new T.Mesh(new T.SphereGeometry(0.012), new T.MeshBasicNodeMaterial({ color: 0xff4020 })); glow.position.set(-0.1, 1.3, 0.13); b3.add(glow);

  // instanced crowd behind
  const crowd = new T.InstancedMesh(new T.CapsuleGeometry(0.2, 1.2, 4, 10), new T.MeshStandardNodeMaterial({ color: 0x555048, roughness: 0.8 }), 6);
  for (let i = 0; i < 6; i++) crowd.setMatrixAt(i, new T.Matrix4().makeTranslation(at.clone().addScaledVector(f, 2.5 + (i % 2)).addScaledVector(side, (i - 2.5) * 1.1).setY(0.8)));
  E.scene.add(crowd); const uc = set.attach(crowd); check('crowd uses volume', uc.figure.volume);
  crowd.visible = q.has('crowd');

  // detach and reattach
  const tmp = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1), new T.MeshStandardNodeMaterial()); E.scene.add(tmp);
  const ut = set.attach(tmp); ut.detach(); check('detach', !set.figures.has(ut.figure)); tmp.removeFromParent();

  const look = (x, d, fov, dy = 0) => { const t = at.clone().addScaledVector(side, x).setY(1.62 + dy), p = t.clone().addScaledVector(f, -d); p.y += 0.03; return { pos: p.toArray(), at: t.toArray(), fov }; };
  let L = null; const off = () => { L?.stop(); L = null; };
  console.log('[bench] checks', checks.filter(c => c[1]).length + '/' + checks.length);
  return { shots: {
    row: { ...look(0, 1.9, 40, -0.1), before: off },
    a: { ...look(-0.45, 0.7, 35), before: off }, b: { ...look(0, 0.7, 35), before: off }, c: { ...look(0.45, 0.7, 35), before: off },
    lit: { ...look(0, 1.9, 40, -0.1), before: () => { off(); L = E.light({ pos: at.clone().addScaledVector(side, 1.2).addScaledVector(f, -0.6).setY(2), color: 0xffd0a0, power: 8, range: 8 }); } },
    back: { ...look(0, 1.9, 40, -0.1), before: () => { off(); L = E.light({ pos: at.clone().addScaledVector(f, 0.8).addScaledVector(side, 0.4).setY(1.9), color: 0xc0d8ff, power: 8, range: 8 }); } },
  } };
}

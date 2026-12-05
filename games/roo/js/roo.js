// Procedural kangaroo: lathe-sculpted body parts on a joint hierarchy, shell
// fur, pose blending with spring hit reactions, and feet/tail grounding.
import * as THREE from "three";

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Smooth lathe from [radius, y] control points (ascending y, r≈0 at the ends).
function lathe(profile, { sx = 1, sz = 1, seg = 30, steps = 44 } = {}) {
  const curve = new THREE.CatmullRomCurve3(profile.map(([r, y]) => new THREE.Vector3(r, y, 0)));
  const pts = curve.getPoints(steps).map((p) => new THREE.Vector2(Math.max(p.x, 0.0004), p.y));
  const g = new THREE.LatheGeometry(pts, seg);
  g.scale(sx, 1, sz);
  return g;
}

// Push vertices along their normals: fn(p) -> metres.
function sculpt(g, fn) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = fn(v);
    if (d) p.setXYZ(i, v.x + n.getX(i) * d, v.y + n.getY(i) * d, v.z + n.getZ(i) * d);
  }
  g.computeVertexNormals();
  return g;
}

// Vertex colours: fn(p, n) -> THREE.Color.
function paint(g, fn) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const c = new Float32Array(p.count * 3), v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const col = fn(v.fromBufferAttribute(p, i), w.fromBufferAttribute(n, i));
    c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}

const gauss = (d, s) => Math.exp(-(d * d) / (s * s));

// Shell fur: layer 0 is the solid undercoat, layers 1..n are offset shells
// that discard per-strand. Colour comes from vertex colours, so the
// materials are shared by every roo.
const furCache = new Map();
function furMaterial(layer, layers) {
  const key = `${layer}/${layers}`;
  if (furCache.has(key)) return furCache.get(key);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const f = layer / layers;
  m.onBeforeCompile = (s) => {
    s.uniforms.uLayer = { value: f };
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uLayer;\nvarying vec3 vFurP;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvFurP = position;\ntransformed += objectNormal * uLayer * 0.013;\ntransformed.y -= uLayer * uLayer * 0.004;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uLayer;\nvarying vec3 vFurP;\nfloat furHash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }",
      )
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\nfloat strand = furHash(floor(vFurP * 220.0));\nif (uLayer > 0.0 && strand < uLayer * 1.05) discard;\ndiffuseColor.rgb *= mix(0.62, 1.1, uLayer) * mix(0.92, 1.06, strand);",
      );
  };
  m.customProgramCacheKey = () => "fur" + key;
  furCache.set(key, m);
  return m;
}

const JOINTS = [
  "hips", "chest", "neck", "head", "jaw", "earL", "earR",
  "shL", "shR", "elL", "elR", "paL", "paR",
  "thL", "thR", "knL", "knR", "anL", "anR",
  "t0", "t1", "t2", "t3", "t4", "t5", "t6",
];

// Rest-relative poses. Each joint is [x, y, z] Euler radians.
const BASE = {
  hips: [-0.12, 0, 0], chest: [0.08, 0, 0], neck: [-0.25, 0, 0], head: [0.55, 0, 0], jaw: [0, 0, 0],
  earL: [-0.1, 0.2, 0.28], earR: [-0.1, -0.2, -0.28],
  shL: [-0.35, 0, 0.12], shR: [-0.35, 0, -0.12], elL: [-0.9, 0, 0], elR: [-0.9, 0, 0], paL: [0.9, 0, 0], paR: [0.9, 0, 0],
  thL: [-1.05, 0, 0.06], thR: [-1.05, 0, -0.06], knL: [2.15, 0, 0], knR: [2.15, 0, 0], anL: [-1.0, 0, 0], anR: [-1.0, 0, 0],
  t0: [-0.75, 0, 0], t1: [0.18, 0, 0], t2: [0.2, 0, 0], t3: [0.2, 0, 0], t4: [0.12, 0, 0], t5: [0.05, 0, 0], t6: [0.05, 0, 0],
};

const P = (o) => ({ ...BASE, ...o });
export const POSES = {
  stand: P({}),
  // Arms up in front of the chest, chin tucked, ears pinned: ready to go.
  guard: P({
    hips: [-0.2, 0, 0], chest: [0.12, 0, 0], head: [0.7, 0, 0],
    shL: [-1.15, 0.2, 0.25], shR: [-1.15, -0.2, -0.25], elL: [-1.35, 0, 0], elR: [-1.35, 0, 0], paL: [0.5, 0, 0], paR: [0.5, 0, 0],
    earL: [-0.6, 0.3, 0.6], earR: [-0.6, -0.3, -0.6],
  }),
  // Chest puffed, arms flexed wide: the absolute-unit pose.
  puff: P({
    hips: [0.02, 0, 0], chest: [-0.22, 0, 0], neck: [-0.4, 0, 0], head: [0.35, 0, 0],
    shL: [-0.5, 0, 0.95], shR: [-0.5, 0, -0.95], elL: [-1.9, 0, 0], elR: [-1.9, 0, 0], paL: [1.0, 0, 0], paR: [1.0, 0, 0],
    earL: [0.1, 0, 0.15], earR: [0.1, 0, -0.15],
  }),
  // Head turned away in profile, arms hanging, too good for you.
  sideeye: P({
    hips: [-0.05, 0, 0], chest: [0.02, 0.2, 0], neck: [-0.3, 0.35, 0], head: [0.4, 0.9, 0.1],
    shL: [-0.15, 0, 0.08], shR: [-0.15, 0, -0.08], elL: [-0.7, 0, 0], elR: [-0.7, 0, 0],
    earL: [0.0, 0.5, 0.1], earR: [-0.3, -0.4, -0.5],
  }),
  // Reaching forward to wrap both arms round your forearm.
  grab: P({
    hips: [-0.3, 0, 0], chest: [0.25, 0, 0], head: [0.75, 0, 0],
    shL: [-1.35, -0.25, 0.1], shR: [-1.35, 0.25, -0.1], elL: [-0.9, 0, 0], elR: [-0.9, 0, 0], paL: [0.8, 0, 0], paR: [0.8, 0, 0],
    earL: [-0.5, 0.3, 0.5], earR: [-0.5, -0.3, -0.5],
  }),
  // Raised for a raking swipe.
  swipeUp: P({
    hips: [-0.15, 0, 0], chest: [-0.05, 0.25, 0],
    shL: [-2.5, 0, 0.35], shR: [-0.9, 0, -0.2], elL: [-0.7, 0, 0], elR: [-1.3, 0, 0], paL: [1.0, 0, 0],
    earL: [-0.6, 0.3, 0.6], earR: [-0.6, -0.3, -0.6],
  }),
  swipeDown: P({
    hips: [-0.35, 0, 0], chest: [0.3, -0.3, 0], head: [0.75, -0.1, 0],
    shL: [-0.7, 0, -0.2], shR: [-1.0, 0, -0.2], elL: [-0.3, 0, 0], elR: [-1.2, 0, 0], paL: [0.2, 0, 0],
    earL: [-0.6, 0.3, 0.6], earR: [-0.6, -0.3, -0.6],
  }),
  // Lean back onto the tail, legs coiled: the big one is coming.
  lean: P({
    hips: [-0.5, 0, 0], chest: [0.25, 0, 0], neck: [-0.1, 0, 0], head: [0.6, 0, 0],
    shL: [-0.9, 0, 0.5], shR: [-0.9, 0, -0.5], elL: [-1.4, 0, 0], elR: [-1.4, 0, 0],
    thL: [-1.45, 0, 0.12], thR: [-1.45, 0, -0.12], knL: [2.4, 0, 0], knR: [2.4, 0, 0], anL: [-0.5, 0, 0], anR: [-0.5, 0, 0],
    t0: [-0.55, 0, 0], t1: [0.28, 0, 0], t2: [0.25, 0, 0], t3: [0.15, 0, 0], t4: [0.05, 0, 0],
    earL: [-0.8, 0.3, 0.7], earR: [-0.8, -0.3, -0.7],
  }),
  // Both feet driven out, balanced on the tail.
  kick: P({
    hips: [-0.75, 0, 0], chest: [0.3, 0, 0], neck: [-0.05, 0, 0], head: [0.55, 0, 0],
    shL: [-0.5, 0, 0.9], shR: [-0.5, 0, -0.9], elL: [-1.1, 0, 0], elR: [-1.1, 0, 0],
    thL: [-0.85, 0, 0.08], thR: [-0.85, 0, -0.08], knL: [0.2, 0, 0], knR: [0.2, 0, 0], anL: [0.4, 0, 0], anR: [0.4, 0, 0],
    t0: [-0.45, 0, 0], t1: [0.3, 0, 0], t2: [0.25, 0, 0], t3: [0.15, 0, 0], t4: [0.05, 0, 0],
    earL: [-0.9, 0.3, 0.8], earR: [-0.9, -0.3, -0.8],
  }),
  // Airborne hop: legs swept back, tail out as a counterweight.
  hop: P({
    hips: [0.45, 0, 0], chest: [0.05, 0, 0], neck: [-0.4, 0, 0], head: [0.6, 0, 0],
    shL: [-0.6, 0, 0.1], shR: [-0.6, 0, -0.1], elL: [-1.2, 0, 0], elR: [-1.2, 0, 0],
    thL: [-0.1, 0, 0.05], thR: [-0.1, 0, -0.05], knL: [0.6, 0, 0], knR: [0.6, 0, 0], anL: [0.5, 0, 0], anR: [0.5, 0, 0],
    t0: [-0.45, 0, 0], t1: [-0.05, 0, 0], t2: [0.0, 0, 0], t3: [0.05, 0, 0], t4: [0.05, 0, 0], t5: [0.05, 0, 0], t6: [0.05, 0, 0],
  }),
  stagger: P({
    hips: [-0.35, 0, 0.1], chest: [-0.1, 0.3, 0.15], neck: [-0.5, 0.2, 0], head: [0.1, 0.5, 0.4], jaw: [0.35, 0, 0],
    shL: [-0.2, 0, 0.8], shR: [-0.4, 0, -0.6], elL: [-0.4, 0, 0], elR: [-0.6, 0, 0],
    earL: [0.4, 0, 0.9], earR: [0.3, 0, -1.0],
  }),
  ko: P({
    hips: [-0.1, 0, 0.2], chest: [-0.2, 0, 0.2], neck: [-0.6, 0, 0], head: [-0.2, 0.7, 0.3], jaw: [0.5, 0, 0],
    shL: [-0.3, 0, 1.4], shR: [-0.2, 0, -1.3], elL: [-0.2, 0, 0], elR: [-0.3, 0, 0], paL: [0.2, 0, 0], paR: [0.2, 0, 0],
    thL: [-1.4, 0, 0.5], thR: [-1.0, 0, -0.4], knL: [1.0, 0, 0], knR: [1.6, 0, 0], anL: [-0.2, 0, 0], anR: [-0.6, 0, 0],
    t0: [-0.9, 0, 0], earL: [0.8, 0, 1.0], earR: [0.8, 0, -1.0],
  }),
};

export class Roo {
  constructor(spec, { furLayers = 6 } = {}) {
    this.spec = spec;
    this.root = new THREE.Group();
    this.fall = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.fall);
    this.fall.add(this.body);
    this.root.scale.setScalar(spec.scale ?? 1);
    this.j = {};
    this.cur = {};
    this.spring = { head: [0, 0, 0], chest: [0, 0, 0], vh: [0, 0, 0], vc: [0, 0, 0] };
    this.air = 0;
    this.blinkT = 2;
    this.furLayers = furLayers;
    this.markers = [];
    this.build();
    for (const k of JOINTS) this.cur[k] = [...BASE[k]];
    this.apply();
  }

  part(geom, parent, { fur = true, shadow = true } = {}) {
    const mesh = new THREE.Mesh(geom, furMaterial(0, this.furLayers));
    mesh.castShadow = shadow;
    parent.add(mesh);
    if (fur) {
      for (let i = 1; i <= this.furLayers; i++) {
        const s = new THREE.Mesh(geom, furMaterial(i, this.furLayers));
        s.renderOrder = i;
        mesh.add(s);
      }
    }
    return mesh;
  }

  joint(name, parent, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    this.j[name] = g;
    return g;
  }

  marker(parent, x, y, z, tail = false) {
    const m = new THREE.Object3D();
    m.position.set(x, y, z);
    m.userData.tail = tail;
    parent.add(m);
    this.markers.push(m);
  }

  build() {
    const s = this.spec;
    const fur = new THREE.Color(s.fur), light = new THREE.Color(s.belly), dark = new THREE.Color(s.dark);
    const c = new THREE.Color();
    const muscle = s.muscle ?? 1;
    // Lighter on the front and underside, darker along the back.
    const coat = (p, n, extra = 0) => {
      c.copy(fur).lerp(light, smooth(-0.1, 0.8, n.z) * 0.75 + smooth(0, -0.9, n.y) * 0.2);
      return c.lerp(dark, smooth(-0.3, -0.95, n.z) * 0.35 + extra);
    };
    const glossy = (color, rough = 0.35) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    const claw = glossy(s.claw ?? 0x1b1714, 0.4);

    const hips = this.joint("hips", this.body, 0, 0.62, 0);
    this.part(paint(sculpt(lathe([[0.001, -0.25], [0.12, -0.23], [0.195, -0.12], [0.205, 0.0], [0.19, 0.14], [0.165, 0.26], [0.12, 0.33], [0.001, 0.36]], { sz: 0.95 }),
      (p) => 0.025 * gauss(p.y + 0.05, 0.12) * smooth(0.05, 0.2, p.z)), (p, n) => coat(p, n)), hips);

    const chest = this.joint("chest", hips, 0, 0.24, 0.01);
    this.part(paint(sculpt(lathe([[0.001, -0.16], [0.15, -0.12], [0.165, 0.03], [0.16, 0.16], [0.13, 0.27], [0.085, 0.35], [0.06, 0.39], [0.001, 0.42]], { sx: 1.05, sz: 0.88 }),
      // Pecs and lats: a muscular roo.
      (p) => muscle * (0.028 * gauss(p.y - 0.16, 0.07) * gauss(Math.abs(p.x) - 0.07, 0.06) * smooth(0.05, 0.14, p.z)
        + 0.015 * gauss(p.y - 0.12, 0.1) * smooth(0.1, 0.17, Math.abs(p.x)))),
    (p, n) => coat(p, n)), chest);

    const neck = this.joint("neck", chest, 0, 0.34, 0.03);
    this.part(paint(lathe([[0.001, -0.05], [0.068, -0.035], [0.055, 0.07], [0.05, 0.15], [0.001, 0.19]]), (p, n) => coat(p, n)), neck);

    // Head: long deer-like skull, tapering muzzle, dark nose.
    const head = this.joint("head", neck, 0, 0.15, 0.0);
    head.scale.setScalar(1.3);
    const hg = lathe([[0.001, -0.07], [0.045, -0.062], [0.07, -0.03], [0.074, 0.01], [0.066, 0.05], [0.053, 0.1], [0.043, 0.15], [0.036, 0.19], [0.022, 0.214], [0.001, 0.222]], { sx: 0.8, sz: 0.95 });
    hg.rotateX(Math.PI / 2);
    sculpt(hg, (p) => 0.008 * gauss(p.z - 0.04, 0.03) * smooth(0, 0.05, p.y));
    paint(hg, (p, n) => coat(p, n).lerp(dark, smooth(0.15, 0.21, p.z) * 0.8).lerp(light, smooth(-0.02, -0.05, p.y) * 0.25));
    this.part(hg, head);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 14), glossy(0x14100e, 0.25));
    nose.scale.set(1.15, 0.75, 0.65);
    nose.position.set(0, 0.008, 0.207);
    head.add(nose);
    const eyeMat = glossy(s.eye ?? 0x1a0d08, 0.08);
    if (s.eyeGlow) { eyeMat.emissive = new THREE.Color(s.eyeGlow); eyeMat.emissiveIntensity = 0; }
    this.eyeMat = eyeMat;
    this.lids = [];
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 18, 14), eyeMat);
      eye.position.set(side * 0.047, 0.028, 0.075);
      head.add(eye);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0185, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: dark.clone().lerp(fur, 0.4), roughness: 0.9 }));
      lid.position.copy(eye.position);
      lid.rotation.x = -0.4;
      head.add(lid);
      this.lids.push(lid);
      // Heavy brow ridge, angled into a scowl.
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.03, 4, 10), new THREE.MeshStandardMaterial({ color: dark, roughness: 0.9 }));
      brow.position.set(side * 0.045, 0.05, 0.08);
      brow.rotation.set(0, 0, Math.PI / 2 + side * (s.scowl ?? 0.35));
      head.add(brow);
    }
    const whisk = [];
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const y = -0.004 - i * 0.006, z = 0.18 - i * 0.008;
      whisk.push(side * 0.025, y, z, side * (0.1 + i * 0.012), y - 0.02 + i * 0.012, z - 0.03);
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.Float32BufferAttribute(whisk, 3));
    head.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0xd8d2c8, transparent: true, opacity: 0.6 })));

    const jaw = this.joint("jaw", head, 0, -0.035, 0.03);
    const jg = lathe([[0.001, -0.02], [0.028, 0.0], [0.026, 0.08], [0.018, 0.14], [0.001, 0.16]], { sx: 0.9, sz: 0.55 });
    jg.rotateX(Math.PI / 2);
    this.part(paint(jg, (p, n) => coat(p, n).lerp(light, 0.3)), jaw);
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), new THREE.MeshStandardMaterial({ color: 0x5a2228, roughness: 0.6 }));
    mouth.scale.set(0.9, 0.3, 3);
    mouth.position.set(0, 0.008, 0.08);
    jaw.add(mouth);
    for (const side of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.014, 6), new THREE.MeshStandardMaterial({ color: 0xf2ead8 }));
      t.position.set(side * 0.006, 0.012, 0.15);
      jaw.add(t);
    }

    // Ears: tall, flattened, dark tips and a darker inner cup.
    for (const [name, side] of [["earL", 1], ["earR", -1]]) {
      const ear = this.joint(name, head, -side * 0.042, 0.055, -0.025);
      const eg = lathe([[0.001, 0], [0.03, 0.02], [0.044, 0.07], [0.04, 0.13], [0.024, 0.18], [0.001, 0.205]], { sz: 0.3 });
      this.part(paint(eg, (p, n) => coat(p, n).lerp(dark, smooth(0.14, 0.2, p.y) * 0.85)), ear, { shadow: true });
      const inner = new THREE.Mesh(lathe([[0.001, 0.015], [0.024, 0.035], [0.032, 0.08], [0.028, 0.13], [0.001, 0.18]], { sz: 0.18 }), new THREE.MeshStandardMaterial({ color: s.innerEar ?? 0x8e6e66, roughness: 0.8 }));
      inner.position.z = 0.009;
      ear.add(inner);
    }

    // Arms: muscular forearms, curled paws, black claws.
    for (const [L, side] of [["L", 1], ["R", -1]]) {
      const sh = this.joint("sh" + L, chest, side * 0.115, 0.25, 0.06);
      this.part(paint(sculpt(lathe([[0.001, -0.22], [0.036, -0.2], [0.044, -0.12], [0.054, -0.04], [0.05, 0.02], [0.001, 0.045]]),
        (p) => muscle * 0.01 * gauss(p.y + 0.08, 0.05) * smooth(0, 0.04, p.z)), (p, n) => coat(p, n)), sh);
      const el = this.joint("el" + L, sh, 0, -0.2, 0);
      this.part(paint(sculpt(lathe([[0.001, -0.25], [0.028, -0.235], [0.034, -0.18], [0.048, -0.09], [0.056, -0.035], [0.046, 0.01], [0.001, 0.03]]),
        (p) => muscle * 0.012 * gauss(p.y + 0.05, 0.04)), (p, n) => coat(p, n, smooth(-0.15, -0.24, p.y) * 0.3)), el);
      const pa = this.joint("pa" + L, el, 0, -0.235, 0);
      this.part(paint(lathe([[0.001, -0.065], [0.03, -0.05], [0.037, -0.02], [0.032, 0.005], [0.001, 0.015]], { sz: 0.75 }), (p, n) => coat(p, n, 0.45)), pa);
      for (let i = 0; i < 5; i++) {
        const cl = new THREE.Mesh(new THREE.ConeGeometry(0.0055, 0.032, 6), claw);
        cl.position.set((i - 2) * 0.013, -0.068, 0.012);
        cl.rotation.set(Math.PI - 0.6, 0, (i - 2) * 0.12);
        pa.add(cl);
      }
    }

    // Legs: huge thighs, long shins, long flat feet with a big toe claw.
    for (const [L, side] of [["L", 1], ["R", -1]]) {
      const th = this.joint("th" + L, hips, side * 0.1, -0.08, 0.0);
      this.part(paint(sculpt(lathe([[0.001, -0.37], [0.065, -0.34], [0.1, -0.24], [0.13, -0.1], [0.135, 0.0], [0.1, 0.08], [0.001, 0.11]], { sx: 0.8, sz: 1.15 }),
        (p) => muscle * 0.02 * gauss(p.y + 0.12, 0.08) * smooth(0.0, 0.1, p.z)), (p, n) => coat(p, n)), th);
      const kn = this.joint("kn" + L, th, 0, -0.33, 0);
      this.part(paint(lathe([[0.001, -0.45], [0.035, -0.43], [0.04, -0.3], [0.05, -0.1], [0.06, 0.0], [0.001, 0.045]], { sz: 0.85 }), (p, n) => coat(p, n, smooth(-0.3, -0.45, p.y) * 0.3)), kn);
      const an = this.joint("an" + L, kn, 0, -0.43, 0);
      const fg = lathe([[0.001, -0.05], [0.04, -0.035], [0.043, 0.05], [0.036, 0.15], [0.028, 0.25], [0.016, 0.3], [0.001, 0.32]], { sx: 0.9, sz: 0.65 });
      fg.rotateX(Math.PI / 2);
      fg.translate(0, -0.02, 0);
      this.part(paint(fg, (p, n) => coat(p, n, 0.25 + smooth(0.15, 0.3, p.z) * 0.4)), an);
      const toe = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.05, 7), claw);
      toe.rotation.x = Math.PI / 2 + 0.3;
      toe.position.set(0, -0.03, 0.33);
      an.add(toe);
      this.marker(an, 0, -0.045, -0.03);
      this.marker(an, 0, -0.04, 0.32);
    }

    // Tail: thick at the base, tapering over seven segments.
    let parent = hips, r0 = 0.095;
    for (let i = 0; i < 7; i++) {
      const t = this.joint("t" + i, parent, 0, i === 0 ? -0.17 : 0, i === 0 ? -0.1 : -0.14);
      const r1 = r0 * 0.82;
      const tg = lathe([[0.001, -0.05], [r0 * 0.9, -0.035], [r0, 0.0], [(r0 + r1) / 2, 0.07], [r1, 0.14], [r1 * 0.85, 0.17], [0.001, 0.185]], { sz: 1.05 });
      tg.rotateX(-Math.PI / 2);
      this.part(paint(tg, (p, n) => coat(p, n, i > 4 ? 0.2 : 0)), t, { fur: i < 5 });
      parent = t;
      r0 = r1;
    }
    this.marker(parent, 0, -0.01, -0.15, true);
    this.marker(head, 0, 0.0, -0.07);
    this.marker(chest, 0, 0.15, -0.14);
    this.marker(hips, 0, -0.1, -0.18);

    this.accessories(s.wear ?? []);
  }

  accessories(wear) {
    const j = this.j;
    const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
    for (const w of wear) {
      if (w === "singlet") {
        const g = lathe([[0.18, -0.12], [0.2, 0.02], [0.185, 0.16], [0.16, 0.25], [0.12, 0.29]], { sx: 1.06, sz: 0.9, seg: 36 });
        j.chest.add(new THREE.Mesh(g, std(0x1d2f6b, { side: THREE.DoubleSide })));
      }
      if (w === "hivis") {
        const g = lathe([[0.235, -0.2], [0.2, 0.0], [0.205, 0.15], [0.17, 0.27], [0.12, 0.32]], { sx: 1.07, sz: 0.92, seg: 36 });
        g.translate(0, 0.12, 0);
        j.chest.add(new THREE.Mesh(g, std(0xff7a00, { emissive: 0x401a00, side: THREE.DoubleSide })));
        for (const y of [0.0, 0.1]) {
          const b = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.008, 6, 40), std(0xe8e8e8, { metalness: 0.8, roughness: 0.2 }));
          b.rotation.x = Math.PI / 2;
          b.scale.set(1.06, 0.92, 1);
          b.position.y = y;
          j.chest.add(b);
        }
      }
      if (w === "apron") {
        const a = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.55, 24, 1, true, -0.9, 1.8), std(0x0d6b3a, { side: THREE.DoubleSide }));
        a.position.set(0, 0.0, 0.0);
        j.hips.add(a);
        const bib = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.2, 0.25, 24, 1, true, -0.6, 1.2), a.material);
        bib.position.set(0, 0.12, 0.0);
        j.chest.add(bib);
      }
      if (w === "chain") {
        const ch = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.009, 8, 40), std(0xffc93c, { metalness: 1, roughness: 0.25 }));
        ch.rotation.x = Math.PI / 2 - 0.5;
        ch.position.set(0, 0.32, 0.03);
        j.chest.add(ch);
      }
      if (w === "sweatband") {
        const b = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 30), std(0xd81b1b));
        b.position.set(0, 0.04, 0.0);
        b.rotation.x = Math.PI / 2 + 0.3;
        j.head.add(b);
      }
      if (w === "corkhat") {
        const hat = new THREE.Group();
        hat.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.07, 24), std(0x7a5a33)));
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.008, 32), std(0x7a5a33));
        brim.position.y = -0.03;
        hat.add(brim);
        this.corks = [];
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          const pivot = new THREE.Group();
          pivot.position.set(Math.cos(a) * 0.15, -0.03, Math.sin(a) * 0.15);
          const string = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.06, 4), std(0x222222));
          string.position.y = -0.03;
          const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.03, 8), std(0xc89a5a));
          cork.position.y = -0.07;
          pivot.add(string, cork);
          hat.add(pivot);
          this.corks.push(pivot);
        }
        hat.position.set(0, 0.08, -0.01);
        hat.rotation.x = -0.25;
        j.head.add(hat);
      }
    }
  }

  // Pull joints toward `target` at `rate` (1/s), add procedural life, ground.
  pose(target, dt, rate = 10) {
    const k = 1 - Math.exp(-rate * dt);
    for (const name of JOINTS) {
      const c = this.cur[name], t = target[name] ?? BASE[name];
      c[0] += (t[0] - c[0]) * k; c[1] += (t[1] - c[1]) * k; c[2] += (t[2] - c[2]) * k;
    }
  }

  hit(dx, power) {
    const s = this.spring;
    s.vh[0] -= power * 9; s.vh[1] += dx * power * 14; s.vh[2] += dx * power * 8;
    s.vc[0] -= power * 4; s.vc[1] += dx * power * 5;
  }

  update(dt, time, { breathe = 1, air = 0, glow = 0 } = {}) {
    const s = this.spring;
    for (const [p, v] of [[s.head, s.vh], [s.chest, s.vc]]) {
      for (let i = 0; i < 3; i++) {
        v[i] += (-90 * p[i] - 11 * v[i]) * dt;
        p[i] += v[i] * dt;
      }
    }
    this.blinkT -= dt;
    const blink = this.blinkT < 0.12 ? 1 : 0;
    if (this.blinkT < 0) this.blinkT = 1.5 + Math.random() * 3.5;
    for (const lid of this.lids) lid.rotation.x = blink ? 0.9 : -0.4;
    if (this.eyeMat.emissive) this.eyeMat.emissiveIntensity = glow * (0.8 + 0.4 * Math.sin(time * 12));
    this.apply(time, breathe, s);
    if (this.corks) this.corks.forEach((c, i) => { c.rotation.z = Math.sin(time * 9 + i) * 0.5; c.rotation.x = Math.cos(time * 7 + i * 2) * 0.4; });
    this.ground(air);
  }

  apply(time = 0, breathe = 1, s = this.spring) {
    for (const name of JOINTS) {
      const c = this.cur[name];
      this.j[name].rotation.set(c[0], c[1], c[2]);
    }
    const b = Math.sin(time * 2.2) * breathe;
    this.j.chest.rotation.x += b * 0.025 + s.chest[0];
    this.j.chest.rotation.y += s.chest[1];
    this.j.chest.scale.set(1 + b * 0.012, 1, 1 + b * 0.02);
    this.j.head.rotation.x += s.head[0];
    this.j.head.rotation.y += s.head[1];
    this.j.head.rotation.z += s.head[2];
    this.j.earL.rotation.z += Math.max(0, Math.sin(time * 1.3) - 0.9) * 2.5;
    this.j.earR.rotation.y += Math.max(0, Math.sin(time * 1.7 + 2) - 0.9) * 2.5;
    for (let i = 1; i < 7; i++) this.j["t" + i].rotation.y = Math.sin(time * 1.6 - i * 0.5) * 0.05 * i;
  }

  // Keep the lowest foot (or the tail, when it's planted) on the ground.
  ground(air) {
    this.body.position.y = 0;
    this.root.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    let min = Infinity;
    for (const m of this.markers) min = Math.min(min, m.getWorldPosition(v).y - this.root.position.y);
    this.body.position.y = (-min + 0.005) / this.root.scale.y + air;
  }
}

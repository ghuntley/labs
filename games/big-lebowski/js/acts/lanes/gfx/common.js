// Runtime graphics shared by the alley chapters: a key light on the subject, clear sight lines,
// coloured balls, a filling glass, parked cars and a few one-off objects.
import { THREE, lit, mesh, pbr, canvasTex, dispose, propMesh, carMesh, loadProps, clearGlass, matQuality, G } from '../../../app/kit.js';
import { ballMaterial } from '../../../bowl/look.js';
import { installPoses } from './poses.js';
import * as ART from '../art.js';

export { THREE, lit, mesh, pbr, canvasTex, dispose, propMesh, carMesh, loadProps };

export function rng(seed = 1) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Collects what a module makes so it can all be freed together.
export function kitbag(S) {
  const list = [], mats = new Map(), lights = [], shared = [];
  const B = {
    add(o) { list.push(o); return S.add(o); },
    keep(o) { list.push(o); return o; },
    mat(c, o) { const k = c + JSON.stringify(o || {}); if (!mats.has(k)) mats.set(k, lit(c, o)); return mats.get(k); },
    box: (w, h, d, c, x = 0, y = 0, z = 0, o) => mesh(new THREE.BoxGeometry(w, h, d), c.isMaterial ? c : B.mat(c, o), x, y, z),
    cyl: (r0, r1, h, c, x = 0, y = 0, z = 0, o, seg = 18) => mesh(new THREE.CylinderGeometry(r1, r0, h, seg), c.isMaterial ? c : B.mat(c, o), x, y, z),
    ball: (r, c, x = 0, y = 0, z = 0, o, seg = 16) => mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg >> 1)), c.isMaterial ? c : B.mat(c, o), x, y, z),
    group(...kids) { const G = new THREE.Group(); if (kids.length) G.add(...kids); return G; },
    async pbr(geo, name, tint, x = 0, y = 0, z = 0) { const m = await pbr(geo, name, tint); m.position.set(x, y, z); return m; },
    light(p, c, i, r, k = 'fill') { const l = S.v.addLight(p, c, i, r, k); lights.push(l); return l; },
    own(m) { shared.push(m); return m; },
    free() {
      for (const o of list) dispose(o, true);
      for (const m of mats.values()) m.dispose();
      for (const m of shared) m.dispose?.();
      for (const l of lights) S.v.removeLight(l);
      list.length = lights.length = shared.length = 0;
    },
  };
  return B;
}

// Nobody stands across the face a scripted single is about.
function unclutter(S, g) {
  const sub = g.cam?.subject; if (!sub || S.cine) return;
  const p = S.pos, a = S.at, fx = a.x - p.x, fz = a.z - p.z, L = Math.hypot(fx, fz) || 1;
  for (const id in S.figs) {
    const F = S.figs[id]; if (F.a === sub || F.a.hidden || F.f.animal) continue;
    const px = F.head.x - p.x, pz = F.head.z - p.z, t = (px * fx + pz * fz) / L, off = Math.abs(px * fz - pz * fx) / L;
    if (t > -0.3 && t < L - 0.35 && off < 0.28 + t * 0.2 && Math.abs(F.head.y - (p.y + (a.y - p.y) * t / L)) < 0.6) F.f.root.visible = false;
  }
}

// g.vars.key = { i, c, side, up, dist, r }
function keyLight(S, g, B, st, dt) {
  const K = g.vars.key;
  if (!K) { if (st.key) st.key.off = true; return; }
  st.key ||= B.light([0, 0, 0], K.c || '#ffd8b0', 0, K.r || 7, 'fill');
  const L = st.key, at = S.shot?.who && !g.cam ? S.headOf(S.shot.who) : S.at, p = S.pos;
  let dx = p.x - at.x, dz = p.z - at.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const d = Math.min(K.dist || 2, Math.max(0.8, l)), s = K.side ?? 0.9;
  L.off = false; L.c = K.c || '#ffd8b0'; L.r = K.r || 7;
  L.i += (K.i - L.i) * (dt ? 1 - Math.exp(-4 * dt) : 1); if (!st.lit) { L.i = K.i; st.lit = true; }
  L.p = [at.x + dx * d - dz * s, at.y + (K.up ?? 0.6), at.z + dz * d + dx * s];
}

// g.vars.tint = [r, g, b] multiplies the grade.
function tint(S, g, st) {
  const u = S.v.post?.u?.uTint; if (!u) return;
  const T = g.vars.tint; if (!T && !st.tinted) return;
  const base = S.v.ins?.tint || S.v.look?.tint || [1, 1, 1], k = T || [1, 1, 1];
  u.value.setRGB(base[0] * k[0], base[1] * k[1], base[2] * k[2]); st.tinted = !!T;
}

// g.vars.room = { r, g, b, k } recolours and dims the room's own light, smoothly.
function room(S, g, st) {
  const R = g.vars.room, v = S.v; if (!R || !v.ins) return;
  if (st.ins !== v.ins) { st.ins = v.ins; st.base = { a: G.uBake.value.clone(), b: G.uBake2.value.clone(), k: v.lightK, e: v.scene.environmentIntensity }; }
  const B = st.base, k = R.k ?? 1;
  G.uBake.value.setRGB(B.a.r * R.r * k, B.a.g * R.g * k, B.a.b * R.b * k);
  G.uBake2.value.setRGB(B.b.r * R.r * k, B.b.g * R.g * k, B.b.b * R.b * k);
  v.lightK = B.k * k; v.scene.environmentIntensity = B.e * k;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
// Where something held in both hands sits.
export function handsOf(S, id, out) {
  const f = S.fig(id); if (!f || f.animal) return null;
  if (f.ballPos?.(out)) return out;
  f.bonePos('handR', out); f.bonePos('handL', _w);
  if (_w.distanceTo(out) < 0.5) out.lerp(_w, 0.5);
  out.y += 0.06; return out;
}

// ---------------------------------------------------------------- objects
function ballObj(B, p, S, cache) {
  const c = p.data.c || '#27406e', lv = matQuality.level;
  cache.geo ||= B.own(new THREE.SphereGeometry(0.109, lv >= 2 ? 40 : 20, lv >= 2 ? 28 : 14));
  const m = new THREE.Mesh(cache.geo, cache[c] ||= B.own(ballMaterial(c))); m.userData.keep = true; m.castShadow = true;
  const G = B.group(m);
  G.userData.update = (dt, p) => {
    m.position.set(0, p.data.lift || 0, 0);
    if (p.data.hold) { if (handsOf(S, p.data.hold, _v)) { G.position.copy(_v); m.position.y = 0; } }
    m.rotation.set(p.data.spin || 0, p.data.turn || 0, 0);
  };
  return G;
}

// A tumbler: p.data.fill 0..1, color, pour (colour of the stream), from (0..2 bottle), tilt, swirl.
function glassObj(B) {
  const G = new THREE.Group();
  const prof = [[0, 0], [0.037, 0], [0.038, 0.002], [0.043, 0.1], [0.0405, 0.1], [0.035, 0.014], [0, 0.014]].map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), B.own(clearGlass(0x0a0c0c, 0.1))); glass.renderOrder = 3; glass.userData.m = 1; B.own(glass.geometry);
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.0355, 0.08, 24), lit('#c8a888', { roughness: 0.25 }));
  const ice = B.group(...[[0.013, 0, 0.01], [-0.014, 0.008, 0.004], [0.002, 0.014, -0.015]].map(([x, y, z], i) => { const c = B.box(0.022, 0.022, 0.022, '#dfe8ea', x, y, z, { roughness: 0.12 }); c.rotation.set(i, i * 2, 0.4); return c; }));
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.16, 8), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.75 })); stream.position.y = 0.13;
  const hand = new THREE.Group(); G.add(liq, ice, glass, stream, hand);
  const src = [['bottle_v', 0.29], ['bottle_k', 0.29], ['carton', 0.2]].map(([n, h]) => { const o = new THREE.Group(), m = propMesh(n, { shadow: false }); m.position.y = -h; o.add(m); hand.add(o); return o; });
  let a = 0;
  G.userData.update = (dt, p) => {
    const D = p.data, f = D.fill || 0;
    liq.visible = f > 0.01; liq.scale.y = Math.max(0.01, f); liq.position.y = 0.015 + 0.04 * f; liq.material.color.set(D.color || '#c8a888');
    a += dt * (D.swirl || 0) * 8; ice.rotation.y = a; ice.position.y = 0.03 + 0.062 * f; ice.visible = D.ice !== false;
    src.forEach((o, i) => (o.visible = D.from === i));
    const t = D.tilt || 0; hand.position.set(0, 0.21, -0.09 + t * 0.08); hand.rotation.x = 0.7 + t * 1.3;
    stream.visible = !!D.pour; if (D.pour) stream.material.color.set(D.pour);
  };
  return G;
}

// A car with its lamps off.
function parked(p) { const c = carMesh(p.data.car, !!p.data.lit); return c; }

// A desk telephone without its handset.
function phoneObj(B, p) {
  const col = p.data.c || '#cbbd9c', o = { roughness: 0.35 };
  const base = B.box(0.2, 0.06, 0.2, col, 0, 0.03, 0, o), top = B.box(0.17, 0.05, 0.12, col, 0, 0.075, -0.03, o); top.rotation.x = 0.25;
  const keys = B.box(0.08, 0.012, 0.07, '#2a2622', 0, 0.066, 0.06, o); keys.rotation.x = 0.2;
  const G = B.group(base, top, keys, B.box(0.03, 0.03, 0.05, col, -0.07, 0.11, -0.04, o), B.box(0.03, 0.03, 0.05, col, 0.07, 0.11, -0.04, o));
  const hs = propMesh('handset', { shadow: false }); hs.rotation.set(0, 0, Math.PI / 2); const hold = B.group(hs); hs.position.x = 0.11; hold.position.set(0, 0.14, -0.04); hold.rotation.x = Math.PI / 2; G.add(hold);
  G.userData.update = (dt, p) => { hold.visible = !p.data.off; };
  return G;
}

// A flat painted card: p.data.art names a painter in `art`, w and h in metres.
function cardObj(B, p, art) {
  const { w = 0.3, h = 0.2, glow = 0, px = 512 } = p.data, fn = art[p.data.art] || (() => {});
  const tex = canvasTex(px, Math.round(px * h / w), (x, W, H) => fn(x, W, H, p.data.v ?? 1, p.data));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow ? lit('#ffffff', { map: tex, glow, side: THREE.DoubleSide, transparent: !!p.data.alpha }) : lit('#ffffff', { map: tex, side: THREE.DoubleSide, roughness: 0.8, transparent: !!p.data.alpha }));
  m.castShadow = false; let v = p.data.v;
  const G = B.group(m);
  G.userData.update = (dt, p) => { if (p.data.v !== v) { v = p.data.v; tex.redraw((x, W, H) => { x.clearRect(0, 0, W, H); fn(x, W, H, v, p.data); }); } };
  return G;
}

// A notice on a wooden easel, facing +Z.
function easelObj(B, p, art) {
  const G = new THREE.Group(), wood = B.mat('#6a4424', { roughness: 0.6 });
  for (const s of [-1, 1]) { const l = B.box(0.04, 1.8, 0.04, wood, s * 0.36, 0.9, 0); l.rotation.z = s * 0.08; l.rotation.x = -0.12; G.add(l); }
  const back = B.box(0.04, 1.8, 0.04, wood, 0, 0.88, -0.3); back.rotation.x = 0.3; G.add(back);
  const board = B.group(B.box(0.96, 0.68, 0.03, '#a87a48', 0, 0, 0, { roughness: 0.9 }), B.box(1.0, 0.04, 0.08, wood, 0, -0.35, 0.03));
  const c = cardObj(B, { data: { w: 0.9, h: 0.6, art: p.data.art, v: p.data.v, ...p.data.more } }, art); c.position.z = 0.018; board.add(c);
  board.position.set(0, 1.35, -0.02); board.rotation.x = -0.12; G.add(board);
  G.userData.update = (dt, p) => c.userData.update(dt, { data: { ...p.data.more, v: p.data.v } });
  return G;
}

// A brick phone lying in someone's hands. p.data: hold, buzz 0..1, lit.
function brickObj(B, S) {
  const m = propMesh('cellphone', { shadow: false }); m.position.y = -0.1;
  const inner = B.group(m); inner.rotation.x = -1.2;
  const led = B.ball(0.008, '#ff3020', 0, 0.2, 0.03, { glow: 4 }, 8); m.add(led);
  const G = B.group(inner); let t = 0;
  G.userData.update = (dt, p) => {
    t += dt; const f = p.data.hold && S.fig(p.data.hold), a = p.data.hold && S.g.who(p.data.hold);
    if (f && a) {
      f.bonePos('handR', _v); f.bonePos('handL', _w); _v.lerp(_w, 0.5);
      G.position.set(_v.x, _v.y + 0.05, _v.z); G.rotation.set(0, a.ry + 0.5, 0);
    }
    const k = p.data.buzz || 0; inner.position.set(Math.sin(t * 90) * 0.006 * k, Math.abs(Math.sin(t * 70)) * 0.006 * k, 0); inner.rotation.z = Math.sin(t * 80) * 0.08 * k;
    led.visible = k > 0 && (t * 6) % 1 < 0.6;
  };
  return G;
}

// A painted patch on the ground: p.data.art, w, h, opacity.
function patchObj(B, p, art) {
  const { w = 1, h = 1, px = 256 } = p.data, fn = art[p.data.art] || (() => {});
  const tex = canvasTex(px, Math.round(px * h / w), (x, W, H) => fn(x, W, H, p.data.v ?? 1, p.data));
  const mat = lit('#ffffff', { map: tex, transparent: true, depthWrite: false, roughness: p.data.rough ?? 0.5, opacity: p.data.o ?? 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.renderOrder = 1;
  return B.group(m);
}

// A sign on a post, facing +Z.
function signObj(B, p, art) {
  const { w = 0.5, h = 0.65, y = 1.7 } = p.data;
  const c = cardObj(B, { data: { w, h, art: p.data.art, px: 256 } }, art); c.position.set(0, y, 0.03);
  return B.group(B.cyl(0.025, 0.025, y + h / 2, '#8a8c8e', 0, (y + h / 2) / 2, 0, { metalness: 0.6, roughness: 0.5 }, 8), B.box(w, h, 0.012, '#9a9a98', 0, y, 0.022, { metalness: 0.5 }), c, B.cyl(0.22, 0.18, 0.08, '#2a2a2a', 0, 0.04, 0));
}

// Wraps a chapter's module with the shared pieces.
export function chapter(make = () => ({})) {
  return (S, g) => {
    const B = kitbag(S), st = {}, cache = {}, m = make(S, g, B) || {};
    return {
      ...m, art: { ...ART, ...m.art },
      async load(S, g) {
        await installPoses();
        const need = new Set(m.need || []);
        for (const id in g.props) { const p = g.props[id]; if (p.data.car) need.add(p.data.car); if (p.model === '@glass') ['bottle_v', 'bottle_k', 'carton'].forEach(n => need.add(n)); if (p.model === '@phone') need.add('handset'); if (p.model === '@brick') need.add('cellphone'); }
        if (need.size) await loadProps([...need]);
        await m.load?.(S, g);
      },
      build: { ball: p => ballObj(B, p, S, cache), glass: () => B.keep(glassObj(B)), parked: p => parked(p), phone: p => B.keep(phoneObj(B, p)), card: p => B.keep(cardObj(B, p, ART)), easel: p => B.keep(easelObj(B, p, ART)), brick: () => B.keep(brickObj(B, S)), peanut: () => { const n = B.ball(0.012, '#c89050', 0, 0.01, 0, { roughness: 0.8 }, 10); n.scale.set(1.6, 0.8, 1); const m2 = B.ball(0.011, '#c08848', 0.016, 0.01, 0, { roughness: 0.8 }, 10); return B.keep(B.group(n, m2)); }, patch: p => B.keep(patchObj(B, p, ART)), sign: p => B.keep(signObj(B, p, ART)), ...m.build },
      after(dt, S, g) { unclutter(S, g); keyLight(S, g, B, st, dt); tint(S, g, st); room(S, g, st); m.after?.(dt, S, g); },
      dispose(S, g) { if (st.base && st.ins === S.v.ins) { G.uBake.value.copy(st.base.a); G.uBake2.value.copy(st.base.b); S.v.lightK = st.base.k; S.v.scene.environmentIntensity = st.base.e; } m.dispose?.(S, g); B.free(); },
    };
  };
}
export default chapter();

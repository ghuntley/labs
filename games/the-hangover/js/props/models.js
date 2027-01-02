// Hand items and free-standing shared models.
import * as THREE from '../../vendor/three.js';
import { MODEL_SIZE } from '../core/catalog.js';
import { ITEM_DATA } from './itemdata.js';
import { MODEL_DATA } from './modeldata.js';
import { instance } from './store.js';
import { LAMP } from './mats.js';
import { PT } from './tuning.js';

const ITEM_FILE = 'assets/props/items.glb', MODEL_FILE = 'assets/props/models.glb', LABELS = 'assets/props/labels.webp';
const BALLOONS = ['#c8202a', '#e8b030', '#e8e4dc', '#d86a90', '#3a6ab0', '#7a3a90'];
// What each model breaks into, and how heavy it is.
export const STUFF = {
  champagne_bottle: ['glass', '#1c3a24', 1.5], bottle_empty: ['glass', '#2a4020', 0.5], bottle_pins: ['glass', '#1c3a24', 8], chips_pile: ['chips', null, 0.5], cards_house: ['cards', null, 0.1],
  pizza_box: ['paper', '#e0d4bc', 0.5], balloon: ['pop', null, 0.1], cone: ['plastic', '#e8561a', 3], barrier: ['wood', '#e8e6e0', 15], trash_can: ['metal', '#2e4a3a', 20], hydrant: ['metal', '#d8a81c', 150],
  statue: ['stone', '#e0dcd4', 400], chair_burnt: ['wood', '#2a201a', 20], wedding_chair: ['wood', '#d8c090', 5], high_chair: ['wood', '#c8a078', 7], luggage: ['plastic', '#34485e', 12], luggage_flat: ['plastic', '#34485e', 12],
  mattress: ['soft', '#e8e4da', 30], snapshot: ['paper', '#f0f0f0', 0.01], slot_machine: ['glass', '#6a1420', 120], car_seat: ['plastic', '#3a3e46', 5], stroller: ['metal', '#4a6a5a', 10],
};
const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

// An invisible stand-in that gives callers the right bounds before the mesh arrives.
const ghosts = new Map(); let ghostMat = null;
function ghost(key, b) {
  let g = ghosts.get(key);
  if (!g) {
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b, 3));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])); g.computeBoundingSphere(); g.userData.shared = true; ghosts.set(key, g);
  }
  ghostMat ||= new THREE.MeshBasicMaterial({ visible: false });
  const m = new THREE.Mesh(g, ghostMat); m.visible = false; m.userData.hgIgnore = true; m.name = 'bounds'; return m;
}

export class Models {
  constructor(R, store, mats) { this.R = R; this.store = store; this.mats = mats; this.live = new Set(); this.g = null; }

  files(id) { return Object.hasOwn(ITEM_DATA, id) ? ITEM_FILE : Object.hasOwn(MODEL_DATA, id) ? MODEL_FILE : null; }
  has(id) { return !!this.files(id); }
  tex() { return this.store.texture(LABELS); }
  load(id) { const f = this.files(id); if (!f) return Promise.resolve(); const e = this.store.file(f); e.pin = f === ITEM_FILE; return Promise.all([e.p, this.tex().p]); }

  bind(small) {
    const M = this.mats, tex = this.tex().tex;
    const kit = small ? M.kit({ wear: 0.35, dirt: 0.2, grime: 8, bump: 0.6, dust: 0, held: 0.8 }) : M.kit({ wear: 0.5, dirt: 0.35, grime: 2.5 });
    const decal = tex ? M.decal('labels', tex, { dirt: 0.08 }) : kit;
    const glass = M.glass({ color: '#c8d8dc', opacity: 0.12 });
    return g => (g === 'decal' ? decal : g === 'glass' ? glass : g === 'stone' ? M.kit({ wear: 0, dirt: 0.3, grime: 1.5, bump: 0.5, scatter: 0.3 })
      : g === 'linen' ? M.kit({ wear: 0, dirt: 0, dust: 0, bump: 0.6, scatter: 0.5, double: true, gain: PT.linenGain }) : kit);
  }

  // Calls fn(node) once the file and labels are in.
  when(id, fn) {
    const e = this.store.file(this.files(id)), t = this.tex();
    const go = () => { const n = e.nodes[id]; if (n) fn(n); else if (e.gltf) console.warn('props: missing', id); };
    if (e.gltf && t.tex) go(); else this.store.track(Promise.all([e.p, t.p]).then(go));
  }

  // ------------------------------------------------------------ items
  item(id) {
    const d = Object.hasOwn(ITEM_DATA, id) && ITEM_DATA[id]; if (!d) return null;
    const root = new THREE.Group(); root.name = 'item:' + id;
    root.userData.item = id; root.userData.grip = d[0]; root.userData.radius = d[1];
    let gone = false, g = null;
    this.when(id, n => {
      if (gone) return; g?.removeFromParent();
      const { root: o } = instance(n, this.bind(true), { shadow: Math.max(d[5] - d[2], d[6] - d[3], d[7] - d[4]) > 0.08 }); root.add(o);
    });
    if (!root.children.length) root.add(g = ghost(id, d.slice(2)));
    root.userData.dispose = () => { gone = true; root.removeFromParent(); };
    return root;
  }

  // ------------------------------------------------------------ models
  // Which mesh serves a thing: luggage asked for in a flat size lies open.
  pick(t) {
    const s = t.def?.size;
    if (t.model === 'luggage' && (t.state === 'flat' || t.state === 'open' || (s && s[1] < Math.min(s[0], s[2])))) return 'luggage_flat';
    return t.model;
  }

  create(t) {
    const id = this.pick(t), b = MODEL_DATA[id]; if (!b) return null;
    const root = new THREE.Group(); root.name = 'model:' + t.model;
    const inner = new THREE.Group(); root.add(inner);
    const seed = hash(t.data?.seed ?? t.id ?? id), st = STUFF[id] || ['wood', '#6a4a30', 40];
    const o = { id, t, root, inner, seed, time: seed * 20, ready: false, gone: false, hinges: [], wheels: [], sways: [], lungs: [], open: 0, last: null, dist: 0 };
    Object.assign(root.userData, { model: t.model, stuff: st[0], color: st[1], mass: st[2], bounds: b });

    // fit an explicitly requested size
    const want = t.def?.size, cat = MODEL_SIZE[t.model];
    if (want && cat && id === t.model && want.some((v, i) => Math.abs(v - cat[i]) > cat[i] * 0.05)) {
      const k = want.map((v, i) => v / cat[i]), lo = Math.min(...k), hi = Math.max(...k);
      if (hi / lo < 1.5 || t.data?.stretch !== true) inner.scale.setScalar(k[1]); else inner.scale.set(...k);
    }
    if (t.data?.size) inner.scale.setScalar(t.data.size);

    let g = null;
    this.when(id, n => { if (o.gone) return; g?.removeFromParent(); this.build(o, n); });
    if (!o.ready) inner.add(g = ghost(id, b));
    this.live.add(o);
    return { root, model: o, update: (dt, th) => this.update(o, dt, th || o.t), dispose: () => this.dispose(o) };
  }

  build(o, n) {
    const { t, id } = o, M = this.mats, base = this.bind(false);
    let bind = base;
    if (id === 'balloon') {
      const col = t.data?.color ?? BALLOONS[Math.floor(o.seed * BALLOONS.length)];
      o.root.userData.color = col;
      const pm = M.paint({ color: col, metal: 0.15, rough: 0.25 }); bind = g => (g === 'paint' ? pm : base(g));
    } else if (id === 'barrier' || id === 'slot_machine') {
      o.lamps = this.blinker(); bind = g => (g === 'kit' ? o.lamps.mat : base(g));
    }
    const b = MODEL_DATA[id];
    const { root: mesh, parts } = instance(n, bind, { shadow: Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) > 0.2 });
    o.inner.add(mesh); o.mesh = mesh; o.parts = parts;
    for (const p of Object.values(parts)) {
      const u = p.userData;
      if (u.hinge) o.hinges.push({ p, axis: new THREE.Vector3(...u.hinge), max: u.angle, rest: (u.rest || 0) / u.angle });
      if (u.wheel) o.wheels.push(p);
      if (u.sway) o.sways.push(p);
      if (u.breathe) o.lungs.push(p);
      if (u.stick) o.stick = p;
      if (u.harness) o.harness = p;
    }
    // decals on small loose things still want a shadow on the floor
    if (id === 'cards_house' || id === 'chips_pile') mesh.traverse(m => { if (m.isMesh) m.castShadow = true; });
    if (id === 'snapshot') o.glint = this.glint(o.inner);
    o.ready = true; this.update(o, 0, t, true);
  }

  // One shared material whose first switchable lamp blinks.
  blinker() {
    if (!this.blink) { const u = { value: Object.assign(new Array(16).fill(0), { [LAMP.always]: 2, [LAMP.screen]: 1.3, [LAMP.a]: 3 }) }; this.blink = { u, mat: this.mats.kit({ lamps: u, wear: 0.5, dirt: 0.35, grime: 2.5 }), time: 0 }; }
    return this.blink;
  }
  frame(dt, g) {
    if (g) this.g = g;
    if (this.blink) { const B = this.blink; B.time += dt; const calm = (this.R.settings?.flash ?? 1) < 0.5; B.u.value[LAMP.a] = calm ? 2 : 0.4 + 3.5 * (0.5 + 0.5 * Math.sin(B.time * 5)); }
  }

  glint(parent) {
    if (!this.glintTex) {
      const S = 64, d = new Uint8Array(S * S * 4);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, r = Math.hypot(u, v);
        const a = Math.min(1, Math.exp(-r * 7) + (Math.exp(-Math.abs(u) * 40) + Math.exp(-Math.abs(v) * 40)) * Math.max(0, 1 - r) * 0.8);
        d.set([255, 255, 255, a * 255], (y * S + x) * 4);
      }
      const tx = this.glintTex = new THREE.DataTexture(d, S, S); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true;
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glintTex, color: new THREE.Color(3, 2.7, 2.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.position.set(0.04, 0.03, -0.02); s.userData.hgIgnore = true; s.raycast = () => {}; s.renderOrder = 5; parent.add(s); return s;
  }

  // Is a baby buckled into this seat?
  occupied(t) {
    if (t.data?.occupied !== undefined) return !!t.data.occupied;
    if (String(t.id).startsWith('carseat:')) return true;
    const A = (t.g || this.g)?.actors; if (!A) return false;
    for (const a of A.values()) if (a.ride?.host === t && a.visible !== false) return true;
    return false;
  }

  update(o, dt, t, snap) {
    o.t = t; if (!o.ready) return;
    o.time += dt; const motion = this.R.settings?.motion ?? 1;
    if (o.hinges.length) {
      const asked = t.state === 'open' ? 1 : +t.open || 0, shut = t.state === 'closed' || t.state === 'shut';
      for (const h of o.hinges) {
        const want = shut ? 0 : asked > 0 ? Math.min(1, asked) : h.rest;
        h.k = snap || h.k === undefined ? want : h.k + (want - h.k) * (1 - Math.exp(-PT.lidSwingPerSec * dt));
        h.p.quaternion.setFromAxisAngle(h.axis, h.k * h.max);
      }
      if (o.stick) { // lean the stick from its foot to the underside of the lid
        const h = o.hinges[0], a = h.k * h.max, r = o.stick.position.x - h.p.position.x;
        const dx = r * Math.cos(a) - r, dy = r * Math.sin(a), len = Math.hypot(dx, dy);
        o.stick.visible = a > 0.08; o.stick.scale.y = Math.max(len, 0.01); o.stick.rotation.z = Math.atan2(-dx, dy);
      }
    }
    if (o.wheels.length && t.pos) {
      let v = t.speed || 0;
      if (!v && o.last && dt > 0) { const d = Math.hypot(t.pos[0] - o.last[0], t.pos[2] - o.last[1]); if (d < 1) v = d / dt; }
      o.last = [t.pos[0], t.pos[2]]; o.dist += v * dt;
      for (const w of o.wheels) w.rotation.x = o.dist / w.userData.wheel;
    }
    for (const p of o.sways) { const k = p.userData.sway * motion; p.rotation.set(Math.sin(o.time * 0.9) * k, 0, Math.sin(o.time * 0.63 + 1) * k); }
    for (const p of o.lungs) { const k = Math.sin(o.time * 1.3) * p.userData.breathe; p.scale.set(1 + k, 1 + k * 1.5, 1); }
    if (o.harness) o.harness.visible = this.occupied(t);
    if (o.glint) {
      const u = (o.time % PT.glintEverySec) / PT.glintEverySec, k = Math.exp(-(((u - 0.15) / 0.07) ** 2));
      const cam = this.R.camera, far = cam ? Math.min(3, Math.max(1, cam.position.distanceTo(o.root.position) / 4)) : 1;
      o.glint.scale.setScalar((0.05 + 0.22 * k) * far); o.glint.material.opacity = 0.35 + 0.65 * k; o.glint.material.rotation = o.time * 0.8;
    }
  }

  dispose(o) { o.gone = true; this.live.delete(o); o.root.removeFromParent(); o.glint?.material.dispose(); }
}

// The cast: bodies, costumes, faces and the things they hold.
import * as THREE from '../gfx/three.js';
import { loadBody, trimBodies, skinMaterial, uniforms } from './body.js';
import { CAST } from '../core/vocab.js';
import { T } from '../core/tuning.js';
import { clamp, damp, lerp } from '../core/util.js';
import { ROSTER, pick } from './roster.js';
import { heldProp, loadProps, driveProp } from './props.js';
import { K as TUNE } from './tune.js';
import { headFor, loadHead, dropHeads, behead, Head } from './head.js';

export { heldProp };
const ready = new Map(), failed = new Set();
const path = n => 'cast/' + n;
const withHead = (n, d) => { const h = headFor(n); if (!h || (d.head && !d.head.gone)) return d; return loadHead(h).then(H => { d.head = H; return d; }, e => { console.warn(e.message); return d; }); };
const fetchBody = n => loadBody(path(n)).then(d => withHead(n, d)).then(d => { ready.set(n, d); return d; }).catch(e => { if (!failed.has(n)) console.warn(e.message); failed.add(n); return null; });

// Load bodies ahead of need. ids are 'kind' or 'kind:costume'.
export async function preload(ids, V) {
  const names = new Set();
  for (const id of ids) { const [kind, c = ''] = id.split(':'); for (const e of entries(kind, c)) names.add(e.b); }
  await Promise.all([loadProps(), ...[...names].map(fetchBody)]);
  for (const n of trimBodies([...names].map(path), V?.R.q.detail ? T.bodiesKept : T.bodiesKeptLow)) ready.delete(n.slice(5));
  dropHeads(new Set([...ready.values()].filter(d => d.head).map(d => d.head.name)));
}
function entries(kind, c) { const r = ROSTER[kind] || ROSTER.extra, e = r[c] ?? r['']; return [].concat(e.mix || e); }

// Build a body for an actor, or return null and keep loading.
// A Body is { root, height, def, bones, extra, bone(name), socket(name), worldOf(name, v3), setFace(shape, v), hit(k), update(dt, actor, V), wear(costume), dispose() }.
export function create(actor, V) {
  let e = actor.o?.body ? { b: actor.o.body, ...actor.o.look } : pick(actor.kind, actor.costume, actor.seed, actor.g?.setId);
  if (failed.has(e.b)) e = pick('extra', '', actor.seed);
  const def = ready.get(e.b);
  if (!def || def.gone) { if (!failed.has(e.b)) fetchBody(e.b); return null; }
  return new Body(def, actor, e, V);
}

const _v = new THREE.Vector3(), _c = new THREE.Color();
const num = v => (v === true ? 1 : +v || 0);

class Body {
  constructor(def, actor, e, V) {
    this.def = def; this.actor = actor; this.e = e; this.o = e; this.kind = actor.kind; this.costume = actor.costume; this.V = V;
    this.style = e.style || def.meta.style || actor.kind;
    def.users++;
    const q = V?.R?.q || { detail: 1, shadow: 1 };
    this.crowd = !!actor.o?.extra; this.low = !q.detail;
    const u = this.u = uniforms(def);
    if (e.dye !== undefined) { _c.set(e.dye).multiplyScalar(e.dyeK || 3.2); u.uDye.value.set(_c.r, _c.g, _c.b, 1); }
    if (e.tint !== undefined) u.uTint.value.set(e.tint);
    u.uGlowC.value.set(e.glow ?? def.meta.glow ?? 0xffc050);
    this.cheap = this.crowd && this.low;
    const cut = this.geo = (def.head && !def.head.gone && !this.crowd && behead(def, def.head)) || def, bare = cut !== def;
    if (bare) u.uSkinT = { value: new THREE.Vector3(...def.head.m.tint) };
    this.mats = [skinMaterial(def, u, false, this.cheap, bare)]; if (def.hair) this.mats.push(skinMaterial(def, u, true, this.cheap, bare));
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner);
    this.mesh = new THREE.SkinnedMesh(cut.g, def.hair ? this.mats : this.mats[0]);
    this.height = actor.h * (e.h || 1);
    this.scale = this.height / def.h;
    // props keep their true size on most bodies; small folk and toys get smaller ones
    const toy = actor.scale || 1, nat = this.height / toy;
    this.propK = (def.meta.propK || ((nat > 1.4 ? 1 : Math.max(0.3, nat / 1.4)) * toy) / this.scale) * (def.meta.propS || 1);
    this.mesh.scale.setScalar(this.scale);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.inner.add(this.mesh); this.held = {}; this.flash = 0; this.t = (actor.seed || 0) * 10;
    this.extra = {}; this.sockets = {}; this.B = {};
    // channels the animator writes and reads
    this.drive = { talk: 0, visor: 0, tongue: 0, glow: 0, squash: 0, blade: null, ears: 0, wag: 0, alarm: 0, lamp: 1, recoil: 0, fire: 0 };
    this.st = {}; this.see = false; this.lod = 0; this.lights = [];
    const J = def.J; u.uFlat.value.set(1, 0, J[20 * 3 + 1] * 1.1, J[20 * 3]);
  }
  // The animator supplies the skeleton layout.
  rig(names, par) {
    const def = this.def, J = def.J, all = Array.from(J);
    this.bones = names.map((n, i) => { const b = new THREE.Bone(); b.name = n; this.B[n] = b; const p = par[i]; b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2])); return b; });
    this.bones.forEach((b, i) => { if (par[i] >= 0) this.bones[par[i]].add(b); });
    for (const [n, p, x, y, z] of def.extra) {
      const b = new THREE.Bone(); b.name = n; b.position.set(x - all[p * 3], y - all[p * 3 + 1], z - all[p * 3 + 2]);
      b.userData.rest = b.position.clone(); this.bones[p].add(b); this.bones.push(b); this.B[n] = this.extra[n] = b; all.push(x, y, z);
    }
    this.rest = Float32Array.from(all);
    this.mesh.add(this.bones[0]); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones));
    if (def.coatG && !this.crowd) {
      const m = skinMaterial(def, this.u, 'coat'); this.mats.push(m);
      this.coat = new THREE.SkinnedMesh(def.coatG, m); this.coat.frustumCulled = false; this.coat.scale.copy(this.mesh.scale);
      this.inner.add(this.coat); this.coat.bind(this.mesh.skeleton, this.mesh.bindMatrix);
    }
    if (this.geo !== def) { this.head = new Head(def.head, this); this.mats.push(...this.head.mats); }
    this.makeSockets();
    this.apply(0, this.actor, true);
  }
  at(i) { return _v.fromArray(this.rest, i * 3); }
  // A point given in model space, hung from a bone.
  pin(name, bone, x, y, z) {
    const b = typeof bone === 'number' ? this.bones[bone] : this.B[bone]; if (!b) return null;
    const i = this.bones.indexOf(b), k = new THREE.Group(); k.name = name;
    k.position.set(x - this.rest[i * 3], y - this.rest[i * 3 + 1], z - this.rest[i * 3 + 2]); b.add(k); this.sockets[name] = k; return k;
  }
  makeSockets() {
    const J = this.def.J, e = this.def.eye, hs = this.def.meta.hs || 1, S = this.def.sock;
    const j = i => [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]];
    for (const [s, g, h, f] of [['R', -1, 15, 16], ['L', 1, 9, 10]]) {
      const [x, y, z] = j(h), L = Math.abs(J[f * 3] - x);
      const o = S['hand' + s];
      const k = o ? this.pin('hand' + s, o[0], o[1], o[2], o[3]) : this.pin('hand' + s, h, x + g * L * 0.82, y - L * 0.36, z + L * 0.05);
      // prop space: +y leaves the fist on the thumb side, +z runs out through the knuckles
      k.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, g, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(g, 0, 0)));
    }
    const c2 = j(3), hp = j(0);
    const dflt = { head: [5, 0, e[1] + 0.16 * hs, e[2] - 0.08 * hs], eyes: [5, 0, e[1], e[2] + 0.02 * hs], mouth: [5, 0, e[1] - 0.075 * hs, e[2] + 0.04 * hs],
      chest: [3, 0, c2[1] + 0.05, c2[2] + 0.16], back: [3, 0, c2[1] + 0.05, c2[2] - 0.14], belt: [0, 0.17, hp[1] + 0.08, hp[2] + 0.05], top: [5, 0, this.def.h + 0.1, e[2] - 0.08 * hs] };
    for (const [n, [b, x, y, z]] of Object.entries({ ...dflt, ...S })) if (!this.sockets[n]) this.pin(n, b, x, y, z);
  }
  bone(n) { return this.B[n]; }
  // Attachment points: handR, handL, head, top, eyes, mouth, chest, back, belt, and for what is held: muzzle, tip, grip2.
  socket(n) {
    if (n === 'muzzle' || n === 'tip' || n === 'grip2' || n === 'fx') {
      for (const s of ['R', 'L']) { const p = this.held[s]?.o.userData.sockets; if (p && (p[n] || p.tip)) return p[n] || p.tip; }
      return this.sockets.handR || this.root;
    }
    return this.sockets[n] || this.B[n] || this.B.chest2 || this.root;
  }
  worldOf(n, out) { return (this.sockets[n] || this.B[n] || (n === 'muzzle' || n === 'tip' ? this.socket(n) : this.root)).getWorldPosition(out); }
  setFace(shape, v) { if (this.head) { const i = this.head.face.at[shape]; if (i !== undefined) this.head.W[i] = v; return; } const i = this.def.face?.at[shape]; if (i !== undefined) this.u.uFace.value[i] = v; }
  hit(k = 1) { this.flash = k; this.flinch = k; }
  // Costumes that share a body change in place.
  wear(c) {
    const e = pick(this.kind, c, this.actor.seed, this.actor.g?.setId);
    if (e.b !== this.e.b) { fetchBody(e.b); return false; }
    this.e = this.o = e; this.costume = c; this.style = e.style || this.def.meta.style || this.kind;
    if (e.dye !== undefined) { _c.set(e.dye).multiplyScalar(e.dyeK || 3.2); this.u.uDye.value.set(_c.r, _c.g, _c.b, 1); } else this.u.uDye.value.w = 0;
    return true;
  }
  ease(k, v, dt, rate = 10, snap) { const s = this.st; return (s[k] = snap || s[k] === undefined ? v : damp(s[k], v, rate, dt)); }

  update(dt, a, V) { this.apply(dt, a, false, V); }
  apply(dt, a, snap, V = this.V) {
    const u = this.u, d = this.drive, st = a.st || {}, fx = a.fx || {}, X = this.extra, e = this.e, m = this.def.meta;
    const frozen = num(fx.frozen);
    if (frozen < 0.5) this.t += dt;
    const t = this.t;
    this.flash = Math.max(0, this.flash - dt * 8);
    const flashK = V?.opts?.flash ?? 1;
    // ---- effects over the whole body
    const holo = this.ease('holo', num(fx.holo ?? e.holo), dt, 8, snap), ghost = this.ease('ghost', num(fx.ghost ?? e.ghost), dt, 6, snap);
    const gold = this.ease('gold', num(fx.gold ?? e.gold), dt, 5, snap), dis = clamp(num(fx.dissolve), 0, 1);
    u.uFx.value.set((this.flash * TUNE.hitFlash + num(fx.flash) * TUNE.fxFlash) * flashK, num(fx.chrome ?? e.chrome), holo, t);
    u.uFx2.value.set(dis, ghost, gold, this.ease('soot', num(fx.soot), dt, 8, snap));
    if (fx.tint !== undefined) u.uTint.value.set(fx.tint || 0xffffff);
    const glow = this.ease('glow', Math.max(num(st.glow), d.glow, e.aura || 0), dt, 8, snap);
    const singe = this.ease('singe', num(st.singed), dt, 12, snap);
    const ringOn = a.held?.R === 'ring' || a.held?.L === 'ring';
    u.uFx3.value.set(this.ease('frozen', frozen, dt, 6, snap), glow * (ringOn ? TUNE.glowRing : TUNE.glowBody), singe, d.talk);
    if (dis > 0 && !st.glow && !d.glow) u.uGlowC.value.set(e.glow ?? 0x80c0ff); else u.uGlowC.value.set(e.glow ?? m.glow ?? (this.kind === 'helmet' ? 0x40ff60 : 0xffc050));
    const see = holo > 0.02 || ghost > 0.02 || gold > 0.02;
    if (see !== this.see) { this.see = see; for (const mt of this.mats) { if (mt.userData.keepBlend) continue; mt.transparent = see; mt.depthWrite = !see || gold > 0.5; mt.needsUpdate = true; } }
    this.mesh.castShadow = !see && dis < 0.6 && !(this.lod && this.crowd);
    this.mesh.visible = dis < 0.999;

    // ---- state channels
    const flat = this.ease('flat', num(st.flat), dt, 18, snap); u.uFlat.value.y = flat;
    if (this.def.sways) { const dr = this.ease('drape', d.drape || 0, dt, 6, snap); u.uDrape.value.x = dr; u.uDrape.value.y = dr > 0.8 ? TUNE.drapeSagM * dr : 0; }
    const sq = this.ease('squash', clamp(num(st.squash) + d.squash * (V?.opts?.motion ?? 1), -0.6, 1.2), dt, 20, snap);
    const sy = 1 - sq * TUNE.squashK, sx = 1 / Math.sqrt(Math.max(0.3, sy));
    this.inner.scale.set(sx, sy, sx);
    // some performers wear the hat they are handed
    const given = m.wearHat && (a.held?.L === 'hat' || a.held?.R === 'hat' || d.propL === 'hat');
    const hatless = num(st.hatless) > 0.5 || (m.wearHat && !given);
    if (X.hat) X.hat.scale.setScalar(hatless ? 1e-4 : 1);
    if (X.under) X.under.scale.setScalar(hatless ? 1 : 1e-4);
    if (m.hideEars) for (const n of ['earL0', 'earR0']) if (X[n]) X[n].scale.setScalar(hatless ? 1 : 1e-4);
    if (X.frizz) { X.frizz.scale.setScalar(singe > 0.5 ? 1 : 1e-4); if (X.locks) X.locks.scale.setScalar(singe > 0.5 ? 1e-4 : 1); }
    // a tongue cannot come out through a closed visor
    const visor = this.ease('visor', clamp(Math.max(num(st.visor ?? e.visor ?? m.visor ?? 0), num(st.tongue) > 0.1 ? 1 : 0), 0, 1), dt, 16, snap);
    d.visor = visor;
    if (X.visor) { const [ax, ang, lift = 0, back = 0, shrink = 0] = m.visorRig || [1, -1.3]; X.visor.rotation.x = ang * visor * ax; if (shrink) X.visor.scale.setScalar(1 - shrink * visor); X.visor.position.y = X.visor.userData.rest.y + lift * visor; X.visor.position.z = X.visor.userData.rest.z - back * visor; }
    const tongue = this.ease('tongue', Math.max(num(st.tongue), d.tongue), dt, 14, snap); d.tongueK = tongue;
    if (X.tongue) {
      const L = m.tongue || 0.06; X.tongue.scale.setScalar(tongue < 0.03 ? 1e-4 : 0.5 + 0.5 * tongue);
      X.tongue.position.z = X.tongue.userData.rest.z + L * tongue; X.tongue.position.y = X.tongue.userData.rest.y - L * 0.12 * tongue;
      X.tongue.rotation.x = 0.25 * tongue + Math.sin(t * 9) * 0.06 * tongue;
    }
    // lamps
    const sleep = num(st.sleep), alarm = Math.max(num(st.alarm), d.alarm), scan = num(st.scan);
    const L1 = m.lamp || [1, 0.7, 0.3, 1.5], L2 = m.lamp2 || [1, 0.1, 0.05, 0];
    let k1 = L1[3] * d.lamp * (m.lampTalk ? 0.7 + d.talk * 0.8 : 1);
    if (sleep) k1 *= 0.12 + 0.08 * Math.sin(t * 1.5);
    const strobe = (hz, lo) => lerp(0.6, Math.sin(t * hz) > 0 ? 1 : lo, flashK);
    if (alarm) u.uLamp.value.set(1, 0.12, 0.05, 1.5 + 2.5 * strobe(16, 0.2));
    else if (scan) u.uLamp.value.set(0.3, 1, 0.5, 2.5);
    else u.uLamp.value.set(L1[0], L1[1], L1[2], k1 + glow * 2);
    const blink = alarm ? 5 * strobe(14, 0.06) : sleep ? 1.2 + Math.sin(t * 1.6) : L2[3];
    if (sleep && !alarm) u.uLamp2.value.set(0.3, 0.5, 1, blink); else u.uLamp2.value.set(L2[0], L2[1], L2[2], blink);
    u.uScr.value.set(alarm ? 1 : sleep ? 2 : scan ? 3 : 0, d.talk, scan, flashK);
    if (X.beacon) { const on = this.ease('beacon', alarm || sleep ? 1 : 0, dt, 10, snap); X.beacon.scale.setScalar(Math.max(1e-4, on)); X.beacon.rotation.y = alarm ? t * 12 : 0; }
    this.scanBeam(scan, t);

    // ---- distance
    let far = this.far || 0;
    if (V && !snap) {
      const cam = a.feed ? null : V.R.cam.position, p = this.root.position;
      const dist = cam ? Math.hypot(cam.x - p.x, cam.y - p.y, cam.z - p.z) / Math.max(0.5, this.height / 1.75) * (50 / (V.R.cam.fov || 50)) : 0;
      const lim = (this.crowd ? TUNE.lodCrowdM : TUNE.lodM) * (this.low ? 0.6 : 1);
      const lod = this.def.lo && (dist > lim * (this.lod ? 0.9 : 1.05) || (this.cheap && dist > 2)) ? 1 : 0;
      if (lod !== this.lod) { this.lod = lod; this.mesh.geometry = lod ? this.geo.lo : this.geo.g; }
      far = this.far = dist;
      if (this.coat) this.coat.visible = !lod && dist < TUNE.furM && this.mesh.visible;
    }

    this.head?.update(dt, { dist: far, singe, hat: !!X.hat && !hatless, snap });

    // ---- what is held
    for (const s of ['R', 'L']) {
      let want = a.held?.[s] || d['prop' + s] || null; const cur = this.held[s];
      if (m.wearHat && want === 'hat') want = null;
      if ((cur?.id || null) !== want) {
        if (cur) { cur.o.removeFromParent(); this.dropLight(cur); }
        this.held[s] = want ? { id: want, o: heldProp(want, true), t: 0 } : null;
        if (want) { const o = this.held[s].o; this.socket('hand' + s).add(o); o.scale.setScalar(this.propK * (m.wearHat && want === 'cane' ? TUNE.showCaneK : 1)); if (s === 'L') o.scale.x *= -1; }
      }
      const h = this.held[s];
      if (h) { h.t += dt; driveProp(h, dt, { blade: st.blade ?? d.blade ?? 1, glow, t, fire: d.fire, recoil: d.recoil, snap, a }); this.light(h, V, a); }
    }
  }
  // Blades and lamps throw light on what is near, through the renderer's pool of lights.
  light(h, V, a) {
    const L = h.o.userData.light; if (!V?.R?.lights || a.feed) return;
    const i = L && h.o.visible ? L.i * (h.k ?? 1) * Math.min(1, this.propK * this.scale) * (0.92 + 0.08 * Math.sin(this.t * 31)) : 0;
    if (i <= 0.01) { this.dropLight(h); return; }
    // hidden actors are not updated, so the light asks for itself
    if (!h.light) h.light = { pos: new THREE.Vector3(), color: L.color, v: 0, get i() { return a.visible === false ? 0 : this.v; }, range: (L.range || 6) * this.propK * this.scale, flicker: !!L.flicker, fx: true, pri: 0.6, haze: 0.4 };
    if (!V.R.lights.includes(h.light)) V.R.lights.push(h.light);
    (h.o.userData.sockets.mid || h.o).getWorldPosition(h.light.pos); h.light.v = i;
  }
  dropLight(h) { const l = this.V?.R?.lights; if (h.light && l) { const i = l.indexOf(h.light); if (i >= 0) l.splice(i, 1); } }
  scanBeam(on, t) {
    if (!on) { if (this.beam) this.beam.visible = false; return; }
    if (!this.beam) {
      const g = new THREE.ConeGeometry(0.5, 2.2, 20, 1, true).translate(0, -1.1, 0).rotateX(-Math.PI / 2);
      this.beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1, 0.5), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      this.socket('eyes').add(this.beam);
    }
    this.beam.visible = true; this.beam.scale.set(1, 0.12, 1); this.beam.rotation.x = Math.sin(t * 4) * 0.35;
  }
  dispose() {
    for (const s of ['R', 'L']) if (this.held[s]) this.dropLight(this.held[s]);
    if (this.beam) { this.beam.geometry.dispose(); this.beam.material.dispose(); }
    this.head?.dispose();
    this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton?.dispose(); this.def.users--;
  }
}

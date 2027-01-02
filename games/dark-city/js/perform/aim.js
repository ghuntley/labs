// Acts fitted to the moment: which take to play, and turning or reaching toward what an act is aimed at.
// Mixed into Figure.
import * as THREE from '../vendor/three.js';
import { clamp, smooth, wrap } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { handFrame } from './limbs.js';
import { readTop, lookFrom } from './fit.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a3 = V(), b3 = V(), c3 = V(), f3 = V(), n3 = V(), e3 = V(), q3 = Q(), qh = Q(), box = new THREE.Box3(), FM = new THREE.Matrix4(), used = new WeakMap();
// Acts that look for something to meet when none was named.
const SEEKS_WALL = /^(knock|openDoor|push|pull|tear|pry|reach)$/, SEEKS_ONE = { give: 1.8, inject: 1.6, shove: 1.6 };

// Acts that turn the trunk toward their target, and those whose hand goes to it: [side, from, in, out, to, grip]
const TURNS = /^(reach|give|point|knock|openDoor|push|pull|punch|stab|slash|shove|throw|shoot|tuneThrow|tuneLift|tuneSlam|inject|tear|pry|smash|wave|pickUp|pound)$/;
const TOUCHES = {
  reach: ['R', 0.05, 0.3, 0.65, 0.95, 'reach'], give: ['R', 0.05, 0.3, 0.65, 0.95, 'give'], knock: ['R', 0.05, 0.22, 0.8, 0.97, 'knock'],
  openDoor: ['R', 0.05, 0.3, 0.75, 0.97, 'reach'], inject: ['R', 0.05, 0.3, 0.75, 0.97, 'reach'], pickUp: ['R', 0.1, 0.4, 0.55, 0.9, 'reach'],
  push: ['LR', 0.05, 0.3, 0.7, 0.95, 'push'], shove: ['LR', 0.1, 0.35, 0.55, 0.9, 'push'], pull: ['LR', 0.05, 0.28, 0.6, 0.95, 'reach'],
  pound: ['R', 0.25, 0.36, 0.7, 0.95, 'pound'], tear: ['LR', 0.05, 0.28, 0.5, 0.8, 'reach'], pry: ['LR', 0.05, 0.25, 0.8, 0.97, 'reach'],
  point: ['R', 0.05, 0.25, 0.72, 0.95, 'point'],
};
const lerpTo = (a, b, t) => a + (b - a) * t;
const env = (u, a, b, c, d) => smooth((u - a) / (b - a)) * (1 - smooth((u - c) / (d - c)));
// How far the body has yet to turn toward what it is facing.
const turning = s => { const me = s.actor; return me?.faceTo != null && Number.isFinite(me.faceTo) ? wrap(me.faceTo - me.yaw) : 0; };
// The item of a search the player has just used.
function justUsed(task, me, g) {
  let U = used.get(task); if (!U) used.set(task, U = { seen: new Set(), last: null });
  const face = me.faceTo ?? me.yaw; let best = 1e9, pick = null, fresh = false;
  for (const it of task.items) {
    if (!it.done || it.at == null) continue;
    const isNew = !U.seen.has(it); U.seen.add(it);
    let q; try { q = g.pos(it.at); } catch { continue; }
    const d = Math.hypot(q[0] - me.p[0], q[2] - me.p[2]); if (d > 3.5) continue;
    const off = Math.abs(wrap(Math.atan2(q[0] - me.p[0], q[2] - me.p[2]) - face)), score = d + off * 2 + (isNew ? 0 : 10);
    if (score < best) { best = score; pick = it; fresh = isNew; }
  }
  if (fresh || !U.last) U.last = pick;
  else if (U.last) { const q = g.pos(U.last.at); if (Math.hypot(q[0] - me.p[0], q[2] - me.p[2]) > 3.5) U.last = pick; }
  return U.last;
}

export class Aim {
  // Another take of an act, when the moment calls for one.
  actFor(name, c, o) {
    // something handed over in the same moment has not reached the hand yet
    const held = this.slots.handR?.id || this.state?.actor?.held;
    if (name === 'smash' && !held) return this.clip('pound', 'act');
    const n = this.anims.takes?.[name];
    if (n > 1) { const i = o.take ?? Math.floor(this.rand() * n); if (i) return this.clip(name + '_' + i, 'act') || null; }
    return null;
  }

  // Finds what an act meets in the built set: the real surface of the thing named, or whatever stands before the body.
  aimFind(a, s) {
    const W = this.world; if (!W || !T.autoFit || a.target || (s.actor?.hands && Object.keys(s.actor.hands).length)) return;
    const kind = (TOUCHES[a.c.name] || TOUCHES[a.name])?.[5]; if (!kind || kind === 'point') return;
    const K = this.height / 1.8, me = s.actor, g = s.game, task = g?.task;
    const item = me && me === g?.me && task?.items ? justUsed(task, me, g) : null;
    // look from where the body is turning to face
    const m = FM.makeRotationY(turning(s)).premultiply(this.root.matrixWorld), e = m.elements, inv = new THREE.Matrix4().copy(m).invert();
    const toW = (x, y, z) => (a.aimAt = V().set(x, y, z).applyMatrix4(m));
    const chest = this.joint('upperChest', a3).y * this.scale;
    if (a.at) {
      const at = a.at.isVector3 ? a.at.toArray() : a.at; if (!at || at.length < 3) return;
      const p = b3.set(at[0], at[1], at[2]).applyMatrix4(inv);
      // the nearest part of the thing itself
      if (a.thing?.isObject3D) {
        let got = false; box.makeEmpty();
        a.thing.updateWorldMatrix(true, true);
        a.thing.traverse(o => {
          if (got) return;
          const h = o.userData.anchors?.handle || o.userData.anchors?.receiver;
          if (h && kind === 'reach') { a.aimAt = o.localToWorld(V().set(h[0], h[1], h[2])); got = true; return; }
          if (o.isMesh && o.geometry && !o.userData.fx && !o.isInstancedMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); }
        });
        if (!got && !box.isEmpty()) {
          const size = box.getSize(c3);
          if (Math.max(size.x, size.y, size.z) > 0.5 && Math.max(size.x, size.z) < 12) {
            const from = V().set(0, clamp(chest - 0.15, 0.5, 1.4), 0).applyMatrix4(m), q = box.clampPoint(from, V());
            if (size.y > 0.6) q.y = clamp(from.y, box.min.y + 0.1, box.max.y - 0.1); else q.y = box.max.y;
            a.aimAt = q;
          } else if (Math.max(size.x, size.y, size.z) <= 0.5) { a.aimAt = box.getCenter(V()); a.aimAt.y = lerpTo(a.aimAt.y, box.max.y, 0.6); }
        }
        if (a.aimAt) p.copy(a.aimAt).applyMatrix4(inv);
      }
      // settle onto what is really there
      const d = Math.hypot(p.x, p.z);
      if (d > 0.2 && d < 2.2) {
        const wx = e[12] + (at[0] - e[12]) * 0.5, wz = e[14] + (at[2] - e[14]) * 0.5, P = W.patch(wx, e[13] + 1, wz, 1.4, 1.3, 1.4), L = lookFrom(P, m);
        const ux = p.x / d, uz = p.z / d, y = clamp(p.y, 0.1, 2.4), wy = clamp(y, 0.6, 1.85 * K);
        const wall = L.along(ux * 0.15, wy, uz * 0.15, ux, uz, d);
        const top = L.down(p.x - ux * 0.03, p.z - uz * 0.03, y + 0.2, y - 0.35);
        if (wall != null && y > 0.6 && (top == null || Math.abs(top - y) > 0.15)) { a.wall = true; toW(ux * (wall + 0.13), wy, uz * (wall + 0.13)); }
        else if (top != null && top > 0.25) { a.flat = true; toW(p.x, top + 0.02, p.z); }
      }
    } else if (SEEKS_ONE[a.name] && this.cast.live) {
      let best = SEEKS_ONE[a.name], who = null;
      for (const o of this.cast.live) {
        if (o === this || o.asset.shared || !o.root.visible || o.dead) continue;
        o.bone(a.name === 'inject' ? 'brow' : 'chest', c3);
        // someone set down in the same moment may not have been drawn there yet
        const oa = o.state?.actor; if (oa?.p && o.root.parent === this.root.parent) { c3.x += oa.p[0] - o.root.position.x; c3.y += oa.p[1] - o.root.position.y; c3.z += oa.p[2] - o.root.position.z; }
        const q = c3.applyMatrix4(inv), d = Math.hypot(q.x, q.z);
        if (d < best && q.z > -0.1 && Math.abs(q.y - chest) < 1.2 && (a.name !== 'inject' || o.cur?.lie || o.cur?.shut || o.state?.asleep)) { best = d; who = o; }
      }
      if (who) { a.target = who; return; }
    } else if (kind === 'pound') {
      const L = lookFrom(W.patch(e[12], e[13] + 0.9, e[14], 1, 0.8, 1), m), top = readTop(L, 0.55, 1.2, 0.15, 0.8);
      if (top && top.edge < 0.6 * K) { a.flat = true; toW(-0.2 * K, top.h, top.edge + 0.06); }
      return;
    } else if (SEEKS_WALL.test(a.name) && !this.cur?.seat && this.curName !== 'work' && !(a.name === 'pull' && (me?.held || this.slots.handR?.id))) {
      // what the player has just used
      let dir = null;
      if (item) {
        const one = g.actors?.get?.(item.at);
        if (one) { // a person: only a shove or a push goes to them
          const o = this.stage?.figs?.get(one.id)?.fig;
          if (o && (a.name === 'push' || a.name === 'pull') && Math.hypot(one.p[0] - me.p[0], one.p[2] - me.p[2]) < 1.5) a.target = o;
          return;
        }
        const q = g.pos(item.at); if (Math.hypot(q[0] - me.p[0], q[2] - me.p[2]) > 0.15) dir = V().set(q[0], q[1], q[2]).applyMatrix4(inv);
      }
      if (a.name === 'reach' && !dir && !(task && /^(find|solve)$/.test(task.b?.k || ''))) return;
      const L = lookFrom(W.patch(e[12], e[13] + 1, e[14], 1.6, 1.1, 1.6), m);
      // staging that has turned the actor elsewhere knows better than the item's mark
      let ux = 0, uz = 1; if (dir && Math.abs(Math.atan2(dir.x, dir.z)) < 1.2) { const d = Math.hypot(dir.x, dir.z); ux = dir.x / d; uz = dir.z / d; }
      // a guess is only worth following when the hand can get there
      const y = kind === 'knock' ? clamp(chest + 0.25 * K, 0.9, 1.75) : clamp(chest - 0.1, 0.8, 1.45), far = T.guessReachM * K;
      let hit = null;
      for (const dy of [0, -0.2, 0.15]) { const d = L.along(ux * 0.1, y + dy, uz * 0.1, ux, uz, far); if (d != null && (hit == null || d < hit)) hit = d; }
      if (hit != null) { if (hit + 0.1 > 0.32) { const o = kind === 'knock' ? 0.14 * K : 0; a.wall = true; toW(ux * (hit + 0.08) - uz * o, y, uz * (hit + 0.08) + ux * o); } }
      else if (a.name === 'reach' || a.name === 'pull') {
        for (let d = 0.25; d < far - 0.1; d += 0.05) { const t = L.down(ux * d, uz * d, 1.3, 0.5); if (t != null) { a.flat = true; toW(ux * (d + 0.12), t + 0.02, uz * (d + 0.12)); break; } }
      }
      // with nothing else there, a push or a pull is meant for whoever stands just ahead
      if (!a.aimAt && hit == null && (a.name === 'push' || a.name === 'pull') && this.cast.live) {
        let best = 1.5;
        for (const o of this.cast.live) {
          if (o === this || o.asset.shared || !o.root.visible || o.dead) continue;
          const q = o.bone('chest', c3).applyMatrix4(inv), d = Math.hypot(q.x, q.z);
          if (d < best && q.z > 0.3 && Math.abs(q.x) < q.z * 0.6 && Math.abs(q.y - chest) < 1) { best = d; a.target = o; }
        }
      }
    }
    // something on the floor nearby is picked up from a crouch
    if (a.name === 'reach' && !this.cur && this.moveW < 0.3) {
      const P = this.aimPoint(a, c3);
      if (P && P.y * this.scale < 0.5 * K && Math.hypot(P.x, P.z) * this.scale < T.pickUpM * K) { const c = this.clip('pickUp', 'act'); if (c) { a.c = c; a.name = 'pickUp'; a.mask = null; } }
    }
  }

  // Where the current act is aimed, in body space. Null when it is not aimed.
  aimPoint(a, out) {
    if (a.target?.bone && !a.target.dead) {
      const o = a.target, kind = TOUCHES[a.c.name]?.[5] || TOUCHES[a.name]?.[5];
      if (kind === 'give') { o.bone('chest', out); this.root.localToWorld(b3.set(0, out.y - this.root.matrixWorld.elements[13], 0)); out.lerp(b3, 0.45); out.y -= 0.2; }
      else if (kind === 'point') o.bone('chest', out);
      else if (a.name === 'inject') o.bone('brow', out);
      else o.bone(kind === 'push' ? 'chest' : 'upperArmL', out);
      if (kind === 'reach' && a.name !== 'inject') { o.bone('upperArmR', b3); this.root.getWorldPosition(c3); if (b3.distanceToSquared(c3) < out.distanceToSquared(c3)) out.copy(b3); }
    } else if (a.aimAt) out.copy(a.aimAt);
    else if (a.at) { if (a.at.isVector3) out.copy(a.at); else if (a.at.length >= 3) out.set(a.at[0], a.at[1], a.at[2]); else return null; }
    else return null;
    if (!Number.isFinite(out.x + out.y + out.z)) return null;
    return this.root.worldToLocal(out).divideScalar(this.scale);
  }

  // Before the head is aimed: turn and lean into an aimed act.
  aimBody(dt, s) {
    const a = this.acting; if (!a) return;
    if (!a.aimed) { a.aimed = true; this.aimFind?.(a, s); }
    if (!(a.at || a.target || a.aimAt) || !TURNS.test(a.name)) return;
    const P = this.aimPoint(a, a.P ||= V()); a.hasP = !!P; if (!P) return;
    const ph = a.t / a.c.dur, w = env(ph, 0, 0.3, 0.7, 1) * a.w * (this.cur?.lie ? 0 : 1);
    if (w <= 0.001) return;
    const yaw = Math.atan2(P.x, P.z), soon = wrap(yaw - turning(s)); // where it will lie once the body has turned
    if (Math.abs(soon) > 2.4) { a.hasP = false; return; }
    const T_ = TOUCHES[a.c.name] || TOUCHES[a.name], touches = T_ && T_[5] !== 'point';
    // a step in, when that would bring the target within reach
    if (touches && !this.cur && this.moveW < 0.3 && T.reachStepM > 0 && this.world) {
      if (a.step == null) {
        const d = Math.hypot(P.x, P.z) * this.scale, need = d - (T_[5] === 'knock' || T_[5] === 'push' ? 0.52 : 0.62) * (this.height / 1.8);
        a.step = need > 0.04 && need < T.reachStepM * 2.2 && Math.abs(soon) < 0.9 ? Math.min(need, T.reachStepM) : 0;
      }
      if (a.step > 0) {
        const k = (a.step * w) / this.scale, d = Math.hypot(P.x, P.z) || 1;
        this.feetKeep();
        const h = this.bones[0].position; h.x += (P.x / d) * k; h.z += (P.z / d) * k; h.y -= k * 0.12;
        // the leading foot goes with the body
        const F = this._feet[P.x > 0.1 ? 0 : 1], lift = Math.sin(Math.PI * clamp(w, 0, 1)) * 0.06;
        F.p.x += (P.x / d) * k * 1.5; F.p.z += (P.z / d) * k * 1.5; F.p.y += lift;
        this.feetBack();
      }
    }
    this.bend(0, clamp(wrap(yaw), -1.2, 1.2) * 0.45 * w, 0);
    if (touches) {
      this.chain(this.B.upperChest, q3, a3);
      const d = a3.distanceTo(P) - this.armLen() * 0.95, low = clamp((a3.y - P.y) * 0.5, 0, 0.4);
      // no straining after what is plainly out of reach
      const hope = 1 - 0.6 * smooth((d * this.scale - 0.5) / 0.8);
      let lean = (clamp(d * 1.6, 0, T.reachLeanRad) * hope + low * (this.cur ? 0.3 : a.name === 'pickUp' ? 0.2 : 0.6) * hope) * w;
      if (T_[5] === 'knock') lean *= 0.4;
      if (T_[5] === 'pound') {
        // a blow on a table comes down from the shoulder; the head stays near where it was framed
        const dip = clamp((a3.y - P.y) * this.scale - 0.4, 0, 0.4) * w;
        if (!this.cur && this.moveW < 0.3) { this.feetKeep(); this.bones[0].position.y -= (dip * 0.4) / this.scale; this.feetBack(); }
        lean = Math.min(Math.max(lean, dip * 0.8), T.poundLeanRad * w);
        this.shrug('R', -0.2 * w, 0.1 * w);
        this.bend(lean, 0, 0); this.rot(this.B.neck, -lean * 0.4, 0, 0); this.rot(this.B.head, -lean * 0.4, 0, 0);
        return;
      }
      this.bend(lean, 0, 0); this.rot(this.B.neck, -lean * 0.4, 0, 0);
    }
  }

  // After the head is aimed: the hand goes to the target.
  aimHands(dt, s) {
    const a = this.acting; if (!a?.hasP) return;
    const T_ = TOUCHES[a.c.name] || TOUCHES[a.name]; if (!T_) return;
    const [sides, i0, i1, o0, o1, kind] = T_, ph = a.t / a.c.dur, w = env(ph, i0, i1, o0, o1) * Math.min(1, a.w * 1.5);
    if (w <= 0.001) return;
    const P = a.P, k = this.hip / 0.974;
    for (const sd of sides) {
      const sg = sd === 'L' ? 1 : -1;
      this.chain(this.B['upperArm' + sd], q3, a3);
      c3.copy(P); if (sides.length > 1) c3.x += sg * 0.14 * k;
      b3.subVectors(c3, a3); const d = b3.length(); b3.divideScalar(d || 1);
      const arm = this.armLen() * (kind === 'pound' ? 1.15 : 1.05);
      e3.set(sg * 0.5, -1, -0.2);
      if (kind === 'point') { c3.copy(a3).addScaledVector(b3, arm * 0.9); f3.copy(b3); n3.set(-sg * 0.8, -0.6, 0).normalize(); }
      else {
        // out of reach, the hand still goes that way
        const far = clamp((d - arm * 1.3) / (arm * 0.8), 0, 1);
        if (d > arm) c3.copy(a3).addScaledVector(b3, arm - far * arm * 0.15);
        if (kind === 'give') { c3.addScaledVector(b3, -0.08 * k); f3.copy(b3); n3.set(-sg * 0.3, 1, 0).normalize(); }
        else if (kind === 'push') { f3.set(0, 1, 0.2).normalize(); n3.copy(b3); }
        else if (kind === 'knock') { c3.addScaledVector(b3, -(0.04 + 0.06 * Math.max(0, Math.sin(ph * Math.PI * 10))) * k); f3.set(b3.x * 0.5, 1, b3.z * 0.5).normalize(); n3.set(b3.x - sg * 0.4, 0, b3.z).normalize(); e3.set(sg * 0.8, -1, 0); }
        else if (kind === 'pound') { c3.y += 0.03 * k; f3.set(-sg * 0.2, -0.7, 1).normalize(); n3.set(-sg, -0.3, -0.1).normalize(); }
        else if (a.wall && far < 0.5) { f3.set(-sg * 0.15, 1, 0.15).normalize(); n3.set(b3.x, 0, b3.z).normalize(); }
        else if (a.flat && far < 0.5) { f3.set(b3.x, -0.25, b3.z).normalize(); n3.set(0, -1, 0.1).normalize(); }
        else if (a.name === 'inject') { c3.addScaledVector(b3, -0.1 * k); f3.copy(b3); n3.set(-sg, 0, 0); }
        else { f3.copy(b3); n3.set(-sg * 0.3, -1, 0.2).normalize(); }
      }
      this.armTo(sd, c3, w, handFrame(sd, f3, n3, qh), e3);
    }
  }
}

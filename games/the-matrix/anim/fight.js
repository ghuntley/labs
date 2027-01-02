// Presentation of combat that the simulation leaves open. Mixed into Animator.
// - Paired moves combat declines to stage itself: counters on opponents who stay standing, and
//   throws sideways or back over the shoulder.
// - Strikes that land on the body they hit.
// - Holds that keep both bodies in contact.
// Nothing here writes to the simulation.
import { clamp, lerp, damp, smooth, wrap } from './math.js';
import { B, HEAD, NECK } from './skeleton.js';
import { CLIP_META, rootAt } from './meta.js';
import { TUNE as T } from './tuning.js';

const links = new WeakMap();
const _v = [0, 0, 0], _w = [0, 0, 0], _t = [0, 0, 0];
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
const THROWS = ['throw_hip', 'throw_side', 'throw_shoulder'];
const REEL = /^(hit_|stagger)/;
export const SPENT = { clip: '' };

// Where combat is about to throw `e`, worked out the way combat chooses it.
function throwYaw(g, by, e) {
  const c = g.combat, dir = by.f.dirIn, M = c.tune?.melee || {};
  let other = null, od = 6;
  for (const x of c.foes?.(by) || []) if (x !== e && x.f && x.visible !== false && !x.f.untargetable && !x.f.hidden) { const d = flat(x.pos, e.pos); if (d < od) { od = d; other = x; } }
  if (other && !dir) return yawTo(e.pos, other.pos);
  let best = (M.wallSlamM ?? 2.6) + 1, wall = null;
  for (let i = 0; i < 8; i++) {
    const an = (i / 8) * Math.PI * 2, h = g.world?.raycast?.([e.pos[0], e.pos[1] + 1, e.pos[2]], [Math.sin(an), 0, Math.cos(an)], best, 'walk');
    if (h && Math.abs(h.normal[1]) < 0.5 && !h.col?.src?.clip) { best = h.t; wall = an; }
  }
  if (wall !== null && (!dir || dir[0] * Math.sin(wall) + dir[2] * Math.cos(wall) > 0.3)) return wall;
  return dir ? Math.atan2(dir[0], dir[2]) : yawTo(e.pos, by.pos);
}

// The authored throw closest to a direction relative to the thrower's facing.
export function throwFor(rel) {
  let best = null, bd = 1e9;
  for (const n of THROWS) {
    const d = CLIP_META[n]?.dir; if (d === undefined) continue;
    for (const flip of [false, true]) {
      if (flip && Math.abs(Math.sin(d)) < 0.1) continue;
      const err = wrap(rel - (flip ? -d : d));
      if (Math.abs(err) < bd) { bd = Math.abs(err); best = { clip: n, flip, err }; }
    }
  }
  return best;
}

// Holds: who holds whom, and how far apart.
const HOLDS = { choke: { by: 1, d: 0.75 }, grab: { by: 1, d: 0.75 }, choke_rear: { by: 1, d: 0.35, rear: 1 }, choked: { by: 0, d: 0.75 }, choked_rear: { by: 0, d: 0.35, rear: 1 } };
const holdOf = o => HOLDS[o.act && !o.act.upper ? o.act.clip : ''] || (!o.act || o.act.upper || o.act.clip === 'struggle' ? HOLDS[o.base] : null);

export const fight = {
  // ------------------------------------------------------------ holds
  // The other half of a choke hold, if one is close.
  holdPartner(a) {
    const me = holdOf(a), g = this.ctx.g; if (!me || !g?.actors || !T.autoPair) return null;
    const known = a.f?.grabbing || a.f?.grabBy;
    if (known && holdOf(known)) return known;
    let best = null, bd = 1.5;
    for (const o of g.actors.values()) {
      if (o === a || o.removed || o.visible === false) continue;
      const h = holdOf(o); if (!h || h.by === me.by) continue;
      const d = flat(o.pos, a.pos); if (d < bd && Math.abs(o.pos[1] - a.pos[1]) < 0.8) { bd = d; best = o; }
    }
    return best;
  },
  // A choke staged from behind, both facing the same way, becomes the rear hold.
  holdBase(a, name) {
    this.holder = null;
    if (!HOLDS[name] && !(a.act && HOLDS[a.act.clip])) return name;
    const o = (this.holder = this.holdPartner(a)); if (!o) return name;
    if ((name === 'choke' || name === 'choked') && Math.abs(wrap((o.yaw || 0) - (a.yaw || 0))) < 1.0) {
      const by = name === 'choke' ? a : o, v = name === 'choke' ? o : a;
      if (Math.abs(wrap(yawTo(by.pos, v.pos) - (by.yaw || 0))) < 1.0 && this.clip(name + '_rear')) return name + '_rear';
    }
    return name;
  },
  holdNow() {
    const c = this.actClip;
    if (c && this.actW > 0.5) return c.name === 'grab' ? (this.actT >= c.m.hits[0] ? HOLDS.grab : null) : /^struggle_(choked|rear)$/.test(c.name) ? HOLDS[this.baseName] : null;
    return HOLDS[this.baseName] || null;
  },
  // The holder closes or opens the gap of a hold.
  placeHold(a, dt, o) {
    const p = this.holder, H = p && !p.removed && this.holdNow();
    let on = false;
    if (H) {
      if (H.by) {
        const d = flat(a.pos, p.pos) || 1, O = this.lib.live.get(p), want = H.d * (this.k + (O?.k || 1)) / 2;
        const gap = clamp(d - want, -0.3, T.holdShiftMaxM), yaw = yawTo(a.pos, p.pos);
        this.toModel(a.pos[0] + Math.sin(yaw) * gap, this.rp[1], a.pos[2] + Math.cos(yaw) * gap, _w, 0);
        const F = (this.holdAt3 ||= [0, 0, 0]); F[0] = _w[0]; F[1] = _w[2]; F[2] = H.rear ? 0 : clamp(wrap(yaw - (a.yaw || 0)), -0.8, 0.8);
        on = true;
      }
    }
    this.holdW = this.fresh ? (H ? 1 : 0) : clamp((this.holdW || 0) + (H ? dt : -dt) / 0.2, 0, 1);
    this.holdMove = this.fresh ? (on ? 1 : 0) : clamp((this.holdMove || 0) + (on ? dt : -dt) / 0.2, 0, 1);
    if (H) { this.holdP = p; this.holdK = H; }
    if (this.holdMove <= 0 || !this.holdAt3) return false;
    const w = smooth(this.holdMove), F = this.holdAt3; o[0] = F[0] * w; o[1] = F[1] * w; o[2] = F[2] * w; return true;
  },
  // Hands of a hold stay on the other body.
  fitHold(P) {
    const w = smooth(this.holdW || 0), O = w > 0.01 && this.holdP && this.lib.live.get(this.holdP);
    if (!O || O.fresh || this.lod > 1) return;
    const H = this.holdK, sk = this.sk, os = O.sk;
    const there = (b, x, y, z, out) => { os.point(out, 0, b, x, y, z); O.toWorld(out[0], out[1], out[2], out, 0); return this.toModel(out[0], out[1], out[2], out, 0); };
    const pull = (i, t, keep = 1) => {
      const L = sk.limbs[i], e = L.e * 3, G = i ? this.gripR : this.gripL;
      sk.point(_v, 0, L.e, G[0], G[1], G[2]);
      let dx = t[0] - _v[0], dy = t[1] - _v[1], dz = t[2] - _v[2]; const l = Math.hypot(dx, dy, dz), m = (l > 0.3 ? 0.3 / l : 1) * w * keep;
      sk.ikSwing(P, i, sk.wp[e] + dx * m, sk.wp[e + 1] + dy * m, sk.wp[e + 2] + dz * m);
    };
    const k = O.k;
    if (H.by && !H.rear) {
      // facing each other: my left hand on their right side
      pull(0, there(NECK, -0.07 * k, 0.03 * k, 0.04 * k, _t)); pull(1, there(NECK, 0.07 * k, 0.03 * k, 0.04 * k, _t));
    } else if (H.by) {
      pull(1, there(NECK, 0.1 * k, 0.02 * k, 0.07 * k, _t)); pull(0, there(HEAD, 0.02 * k, 0.1 * k, -0.12 * k, _t));
    } else if (!H.rear) {
      pull(0, there(B.handR, 0.02 * k, 0, 0.03 * k, _t)); pull(1, there(B.handL, -0.02 * k, 0, 0.03 * k, _t));
    } else {
      const len = os.limbs[1].lb;
      pull(0, there(B.foreArmR, -len * 0.75, 0, 0.04 * k, _t)); pull(1, there(B.foreArmR, -len * 0.3, 0, 0.04 * k, _t));
    }
  },

  // The pairing this animator stages for combat move `mv` of `by`, or null.
  linkFor(by) {
    const f = by?.f, mv = f?.mv, src = by?.act, g = this.ctx.g;
    if (!mv || !src || !g?.combat || !T.autoPair) return null;
    if (links.has(mv)) return links.get(mv);
    let L = null;
    const e = mv.target, c = this.clip(src.clip), ef = e?.f;
    const free = !mv.pair && c && ef && 'pair' in ef && ef.state === 'held' && ef.heldBy === by && g.combat.tune?.on?.paired !== false &&
      e.grounded !== false && by.grounded !== false && e.mode === 'ground' && by.mode === 'ground' && Math.abs(e.pos[1] - by.pos[1]) < 0.4 && flat(e.pos, by.pos) < 2.6;
    if (free) {
      const y0 = yawTo(by.pos, e.pos), A = ef.arch || {};
      if (c.m.up && mv.m?.counter && this.clip(c.m.up)) {
        const tough = (A.boss || A.role === 'agent' || A.role === 'duelist') && ef.guardMax;
        if (tough || A.noLaunch) L = { kind: 'reel', clip: c, vclip: this.clip(c.m.up), alt: this.clip(c.m.pair), flip: false, off: 0 };
      } else if (src.clip === 'throw_hip' && mv.held === e) {
        const pick = throwFor(wrap(throwYaw(g, by, e) - y0)), tc = pick && this.clip(pick.clip);
        if (tc && this.clip(tc.m.pair)) L = { kind: 'throw', clip: tc, vclip: this.clip(tc.m.pair), flip: pick.flip, off: clamp(pick.err, -0.8, 0.8) };
      }
      if (L) Object.assign(L, { by, e, mv, src, last: L.clip.m.hits[L.clip.m.hits.length - 1], yaw: y0, at: [by.pos[0], by.pos[1], by.pos[2]], w: 0 });
    }
    links.set(mv, L);
    return L;
  },

  // Victim half of a staged pair. Returns a stand-in act or null.
  linkedAct(a, dt) {
    const f = a.f; let V = this.vic;
    // the generic reaction a finished recovery stood in for stays hidden
    if (this.spent) { if (a.act === this.spent) return SPENT; this.spent = null; }
    if (f.state === 'held' && f.heldBy?.f?.mv) {
      const L = this.linkFor(f.heldBy);
      if (L && L.e === a) {
        if (!V || V.link !== L) V = this.vic = { link: L, by: L.by, src: L.src, clip: L.vclip, last: L.last, free: false, w: 0, rate: 1, since: 0, pos: [0, 0, 0],
          act: { clip: L.vclip.name, t: 0, dur: L.vclip.dur, speed: 1, hold: true, upper: false, fade: 0.08, seq: 'v' + L.src.seq, root: false, ended: false, mirror: L.flip } };
        V.act.t = L.src.t; V.act.speed = L.src.speed || 1; V.w = Math.min(1, V.w + dt * 7);
        L.yaw = L.by.yaw + L.off; L.at[0] = L.by.pos[0]; L.at[1] = L.by.pos[1]; L.at[2] = L.by.pos[2];
        return V.act;
      }
    }
    if (!V?.link) return null;
    const L = V.link, act = a.act;
    if (!V.free) {
      const landed = V.act.t > V.last - 0.3 && act;
      const downed = a.alive === false || f.state === 'down';
      if (landed && L.kind === 'throw' && downed && act.clip === 'thrown') {
        V.free = true; V.rate = clamp(V.act.speed, 1, 1.5);
        // settle onto the direction combat really chose
        const real = wrap((a.yaw || 0) + Math.PI), want = L.yaw + (L.flip ? -1 : 1) * (CLIP_META[L.clip.name]?.dir || 0);
        V.fix = clamp(wrap(real - want), -1.2, 1.2);
      } else if (landed && L.kind === 'reel' && !downed && f.state === 'hurt' && REEL.test(act.clip)) {
        V.free = true; V.rate = clamp((V.clip.dur - V.last) / Math.max(0.3, f.dur || 0.75), 1, 2);
      } else if (landed && L.kind === 'reel' && downed && L.alt?.m.h && /^(knockdown|death_back|death_spin)$/.test(act.clip)) {
        V.free = true; V.rate = 1.2; V.clip = L.alt; V.act.clip = L.alt.name; V.act.dur = L.alt.dur; V.act.seq += 'd';
      } else { this.vic = null; return null; }
      V.after = act; V.act.t = Math.max(V.act.t, V.last);
    }
    const keep = act === V.after || (!act && !V.clip.m.h && a.alive !== false && f.state === 'idle' && !(a.speed > 0.5));
    if (!keep || (a.alive === false && !V.clip.m.h)) { this.vic = null; return null; }
    V.after = act;
    V.since += dt;
    V.act.t = Math.min(V.clip.dur, V.act.t + dt * V.rate);
    V.act.ended = V.act.t >= V.clip.dur;
    if (V.act.ended && !V.clip.m.h) { this.vic = null; if (act) { this.spent = act; return SPENT; } return null; }
    return V.act;
  },

  // Place a staged pair in the world. Fills o = [x, y, z, yaw] with offsets in this body's frame.
  placeLink(a, dt, o) {
    const V = this.vic;
    if (V?.link) {
      const L = V.link, d = V.clip.m.pd || 1, w = smooth(V.w);
      let yaw = L.yaw;
      if (V.fix) yaw += V.fix * smooth(V.since / 0.3);
      const vy = yaw + Math.PI;
      rootAt(V.clip.name, V.act.t, _t);
      const tx = (L.flip ? -_t[0] : _t[0]), tz = _t[2], cs = Math.cos(vy), sn = Math.sin(vy);
      let x = L.at[0] + Math.sin(yaw) * d + tx * cs + tz * sn, z = L.at[2] + Math.cos(yaw) * d - tx * sn + tz * cs, y = L.at[1];
      if (V.free) {
        // hand the body back to where the simulation carries it
        const u = smooth((V.act.t - V.last) / (L.kind === 'throw' ? 0.5 : 0.6));
        x = lerp(x, this.rp[0], u); z = lerp(z, this.rp[2], u);
        if (L.kind !== 'throw' || a.grounded !== false) y = lerp(y, this.rp[1], L.kind === 'throw' ? 1 : u);
      }
      this.toModel(x, y, z, _w, 0);
      o[0] = _w[0] * w; o[1] = clamp(_w[1], -1, 1) * w; o[2] = _w[2] * w; o[3] = wrap(vy - (a.yaw || 0)) * w;
      return true;
    }
    const L = this.link;
    if (L && this.act === L.src && L.off) { L.w = Math.min(1, L.w + dt * 6); o[0] = o[1] = o[2] = 0; o[3] = L.off * smooth(L.w); return true; }
    return false;
  },

  // ------------------------------------------------------------ contact
  // Who a strike is meant for.
  strikeTarget(a) {
    const mv = a.f?.mv;
    if (mv) return mv.o?.radius || mv.m?.radius ? null : mv.target || null;
    if (a.f && this.act?.seq === a.f.seq) return null;
    const g = this.ctx.g; if (!g?.actors || !a.pos) return null;
    let best = null, bd = 2.2;
    for (const o of g.actors.values()) {
      if (o === a || o.removed || o.visible === false || Math.abs(o.pos[1] - a.pos[1]) > 1) continue;
      const d = flat(o.pos, a.pos); if (d > bd || d < 0.3) continue;
      if (Math.abs(wrap(yawTo(a.pos, o.pos) - (a.yaw || 0))) > 0.6) continue;
      bd = d; best = o;
    }
    return best;
  },

  // Work out how far this blow is from the body it is aimed at, and carry the striker part of the way.
  aimStrike(a, dt) {
    const S = (this.blow ||= { act: null, tgt: null, i: -1, d: [0, 0, 0], b: [0, 0, 0], w: 0, limb: -1 });
    if (this.fresh) { S.act = null; S.b[0] = S.b[2] = 0; }
    const c = this.actClip, H = c?.m.hit;
    let w = 0;
    if (T.contact && H && this.actW > 0.5 && this.lod < 2 && !this.staged) {
      if (S.act !== this.act) { S.act = this.act; S.tgt = this.strikeTarget(a); S.i = -1; S.d[0] = S.d[1] = S.d[2] = 0; S.mv = a.f?.mv; }
      const hits = c.m.hits, t = this.actT;
      let i = 0; while (i < hits.length - 1 && t > (hits[i] + hits[i + 1]) / 2) i++;
      const h = hits[i], pre = Math.min(T.contactInSec, i ? (h - hits[i - 1]) / 2 : h), post = Math.min(T.contactOutSec, i < hits.length - 1 ? (hits[i + 1] - h) / 2 : c.dur - h);
      w = t < h ? smooth(1 - (h - t) / Math.max(0.02, pre)) : 1 - smooth((t - h - 0.04) / Math.max(0.03, post - 0.04));
      const o = S.tgt, O = o && this.lib.live.get(o);
      if (!o || o.removed || (S.mv && S.mv.target !== o && t < h - 0.05)) { S.tgt = null; w = 0; }
      else if (w > 0 && (t <= h + 0.01 || S.i !== i)) {
        const [li, x, y, z] = H[i], k = this.k, sx = (this.actFlip ? -x : x) * k, sy = y * k - this.liftOff, sz = z * k;
        // the target's axis, from its animated body when there is one
        let ax = o.pos[0], az = o.pos[2], base = o.pos[1], top = (o.height || 1.8) * 0.9;
        if (O && !O.fresh && O.sk) {
          const wp = O.sk.wp; O.toWorld(wp[0], wp[1], wp[2], _v, 0); O.toWorld(wp[HEAD * 3], wp[HEAD * 3 + 1], wp[HEAD * 3 + 2], _w, 0);
          const u = clamp((sy / k - 0.9) / 0.6, 0, 1);
          ax = lerp(_v[0], _w[0], u); az = lerp(_v[2], _w[2], u); top = _w[1] - base;
          if (y < 0.75) {
            // low kicks go for the nearer leg
            let bd = 1e9;
            for (const b of [B.shinL, B.shinR]) {
              const f = y < 0.35 ? 0.6 : y > 0.55 ? -0.3 : 0, j = b * 3, n = j + 3;
              O.toWorld(lerp(wp[j], wp[n], f), 0, lerp(wp[j + 2], wp[n + 2], f), _t, 0);
              const d = flat(_t, this.rp); if (d < bd) { bd = d; ax = _t[0]; az = _t[2]; }
            }
          }
        }
        this.toModel(ax, base, az, _v, 0);
        const dist = Math.hypot(_v[0], _v[2]) || 1, ux = _v[0] / dist, uz = _v[2] / dist;
        const low = y < 0.75, air = !!c.m.air;
        // blows keep their height on the target's frame; low kicks stay low
        const scale = clamp(top / 1.5, 0.7, 1.25);
        const ty = _v[1] + (air ? clamp(sy - _v[1], 0.5 * scale, top + 0.02) : low ? y * scale : Math.min(top + 0.03, y * scale));
        const gap = (low ? 0.05 : y > 1.42 ? 0.07 : 0.1) * scale + (li < 2 ? 0.06 : li < 4 ? 0.05 : 0.03) * k;
        let dx = _v[0] - ux * gap - sx, dy = ty - sy, dz = _v[2] - uz * gap - sz;
        // keep some of the authored sideways line
        const along = dx * ux + dz * uz, lx = dx - ux * along, lz = dz - uz * along;
        const fade = 1 - smooth((along - T.contactRangeM) / 0.4);
        const al = clamp(along, -0.25, T.contactRangeM) * fade;
        dx = ux * al + lx * 0.7 * fade; dz = uz * al + lz * 0.7 * fade; dy = clamp(dy, -0.25, 0.25) * 0.8 * fade;
        S.d[0] = dx; S.d[1] = dy; S.d[2] = dz; S.i = i;
        S.limb = this.actFlip ? li ^ 1 : li;
      }
    }
    S.w = w;
    // the body takes most of a long reach, all of it for elbows and knees
    const share = S.limb >= 4 ? 1 : 0.65, cap = T.contactLungeM;
    let bx = S.d[0] * share, bz = S.d[2] * share; const bl = Math.hypot(bx, bz); if (bl > cap) { bx *= cap / bl; bz *= cap / bl; }
    S.bx = bx * w; S.bz = bz * w;
    const r = w > 0 ? 60 : 14;
    S.b[0] = damp(S.b[0], S.bx, r, dt); S.b[2] = damp(S.b[2], S.bz, r, dt);
    return S;
  },

  // Steer the striking limb the rest of the way.
  landStrike(P) {
    const S = this.blow; if (!S || S.w <= 0.01 || S.limb < 0 || S.limb > 3) return;
    const sk = this.sk, L = sk.limbs[S.limb], e = L.e * 3, w = S.w;
    const dx = (S.d[0] - S.b[0]) * w, dy = S.d[1] * w, dz = (S.d[2] - S.b[2]) * w;
    const l = Math.hypot(dx, dy, dz), m = l > 0.3 ? 0.3 / l : 1;
    sk.ikSwing(P, S.limb, sk.wp[e] + dx * m, sk.wp[e + 1] + dy * m, sk.wp[e + 2] + dz * m);
  },
};

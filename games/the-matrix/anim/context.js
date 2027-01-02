// Context-aware clip choice mixed into Animator: posture variants, weapon variants,
// paired victims driven by combat, and finding a partner for two-person clips.
import { clamp, wrap } from './math.js';
import { TUNE as T } from './tuning.js';

export const FIGHT = /^(fight_|guard|stance_)/;
export const GUNBASE = /^(pistol_|rifle_|smg_|dual_|minigun_|aim_hold|cover_)/;
const PHONES = /^(cellphone|handset)$/;
// Standing upper-body loops that stay seated when chosen by someone fixed in a seat.
const KEEP_SEAT = /^(offer_hands|phone_talk|smoke|cry|struggle|hands_up|hands_head|arms_crossed|talk|listen|type|operate|bound)/;
const PARTNER = { handshake: /^handshake$/, give: /^take$/, take: /^give$/, embrace: /^embrace$/, kiss: /^kiss$/ };
const ONEHAND = { palm: 'one_palm', backfist: 'one_flick', jab: 'one_flick', jab2: 'one_flick', cross: 'one_palm', one_inch: 'one_inch1' };
// Getting to one's feet from each posture.
const FROM = { kneel: 'kneel_up', floor: 'floor_up', sit: 'stand_up', sitbound: 'stand_up', down: 'get_up', lie: 'bed_up', chair: 'chair_up' };

// Posture class of a clip.
export function postureOf(c) {
  if (!c) return 'stand';
  const n = c.name, k = c.m.kind;
  if (n === 'sit_bound') return 'sitbound';
  if (k === 'sit' || k === 'floor' || k === 'lie' || k === 'chair' || k === 'down' || k === 'kneel') return k;
  if (n === 'bound') return 'bound';
  if (FIGHT.test(n)) return 'fight';
  return 'stand';
}
export const isSeated = p => p === 'sit' || p === 'sitbound';
export const isLow = p => p !== 'stand' && p !== 'fight' && p !== 'bound';
const altFor = (alt, p) => alt[p] || (p === 'sitbound' || p === 'floor' ? alt.sit : p === 'down' ? alt.lie : null);

// The move that carries a body between two postures when a script switches directly: [clip, rate].
function shiftFor(from, to) {
  const p = postureOf(from), q = postureOf(to), up = s => s === 'stand' || s === 'fight';
  if (up(p) && to.name === 'kneel') return ['kneel_down', 1];
  if (up(p) && to.name === 'down') return ['knockdown', 1.3];
  if (up(p) && q === 'sit' && /^sit(_[2-5]|_f[2-5]?|_nervous|_talk|_talk_f|_type|_table)?$/.test(to.name)) return ['sit_down', 1.2];
  if (!up(q)) return null;
  if (from.name === 'kneel' || from.name === 'kneel_both') return ['kneel_up', 1.2];
  if (p === 'down') return /front/.test(from.name) ? ['get_up_front', 1.3] : q === 'fight' ? ['get_up_f', 1.1] : ['get_up', 1.3];
  if (from.name === 'sit_floor' || from.name === 'meditate') return ['floor_up', 1.2];
  if (p === 'sit' && !/drive|ride/.test(from.name)) return ['stand_up', 1.2];
  return null;
}

// Interchangeable loops, so a crowd does not move as one.
const CROWD = {
  sit: ['sit_5', 'sit_3', 'sit', 'sit_2', 'sit_4', 'sit_nervous'], sit_f: ['sit_f', 'sit_f2', 'sit_f3', 'sit_f4', 'sit_f5'],
  sit_eat: ['sit_eat', 'sit_eat2'],
  dance: ['dance', 'dance3', 'dance2_m'], dance2_m: ['dance2_m', 'dance3', 'dance'], dance_f: ['dance_f', 'dance3_f', 'dance2'], dance2: ['dance2', 'dance3_f', 'dance_f'],
  dead_back: ['dead_back', 'dead_back2', 'dead_back3', 'dead_back4'], dead_front: ['dead_front', 'dead_front2'],
};
const EXTRAS = /^(civilian|cop|bigcop|guard|soldier|pilot|child)/;
// Loops each body plays at its own pace.
export const AMBIENT = /^(idle|sit|lie|kneel|meditate|arms_crossed|hands_hips|lean_wall|dance|type|operate|hang|fight_idle|listen|phone_talk|smoke|cower|stunned|dead)/;
const FIDGETS = {
  m: ['fid_look', 'fid_neck', 'fid_head', 'fid_face', 'fid_arms', 'fid_look2', 'fid_head2', 'fid_hair_m', 'fid_cough', 'fid_breath', 'fid_dust'],
  f: ['fid_hair', 'fid_look_f', 'fid_face', 'fid_look_f2', 'fid_head_f', 'fid_neck_f', 'fid_breath_f'],
  sm: ['fid_sit_look', 'fid_sit_head', 'fid_sit_face', 'fid_sit_think', 'fid_sit_neck', 'fid_sit_hair', 'fid_sit_shrug'],
  sf: ['fid_sit_look_f', 'fid_sit_face_f', 'fid_sit_think_f', 'fid_sit_hair_f', 'fid_sit_head_f'],
  // quieter ones for reserved characters and for anyone in a conversation
  qm: ['fid_look', 'fid_look2', 'fid_breath'], qf: ['fid_look_f', 'fid_look_f2', 'fid_breath_f'], qsm: ['fid_sit_look', 'fid_sit_think'], qsf: ['fid_sit_look_f', 'fid_sit_think_f'],
  hm: ['fid_breath'], hf: ['fid_breath_f'],
};

export const context = {
  crowdFor(a, name) {
    const l = CROWD[name];
    if (!l || !T.variety || a.data?.vary === false) return name;
    // diners of any cast eat out of step; otherwise only extras change
    if (name !== 'sit_eat' && !EXTRAS.test(a.cast || 'civilian')) return name;
    if (a === this.ctx.g?.player) return name;
    const v = l[(this.seed + name.length) % l.length];
    return this.clip(v) ? v : name;
  },
  fidgetsFor(a, baseName) {
    const g = this.build === 'f' ? 'f' : 'm';
    const seated = /^sit(_[2-5]|_f[2-5]?|_nervous)?$/.test(baseName);
    if (!seated && baseName !== this.style.idle) return null;
    if (a.held && (a.held.handR || a.held.handL)) return null;
    // in a framed shot nobody looks about by themselves
    if (!a.lookAt && this.inShot(a)) return seated ? null : FIDGETS['h' + g];
    const quiet = this.style.fidget < 0.6 || !!a.lookAt || !!this.ctx.g?.line;
    return FIDGETS[(quiet ? 'q' : '') + (seated ? 's' : '') + g];
  },
  // Play the move between postures instead of melting from one into the other.
  autoShift(a, from, to, act) {
    const g = this.ctx.g;
    if (!T.autoShift || act || !from || !to || this.fresh || this.lod > 1 || this.moving || a.data?.shift === false) return false;
    if (g && (g.skipping || this.cutT < 0.15)) return false;
    if (from.m.air || to.m.air || this.wasAir || this.seatOver || a.mode === 'fly' || a.ragdoll) return false;
    // a one-shot that just ended, or was cut short, has already moved the body
    if (this.actClip && this.actMode === 'full') return false;
    const s = shiftFor(from, to); if (!s) return false;
    return this.play(s[0], 0.15, { rate: s[1], shift: true, base: to.name });
  },
  // Which hand holds a phone: 0 left, 1 right, -1 none.
  phoneHand(a) { const h = a.held; if (!h) return -1; return PHONES.test(h.handR || '') ? 1 : PHONES.test(h.handL || '') ? 0 : -1; },

  // Adjust a resolved base clip for posture memory, weapons and build.
  adaptBase(a, name) {
    const gun = this.gun, raw = this.clip(a.base);
    this.baseFlip = false; this.seatOver = null;
    // stay seated when a fixed, seated actor is given a standing upper-body loop
    if (T.keepSeat && a.mode === 'fixed' && this.seatMem && KEEP_SEAT.test(a.base || '') && raw) {
      const alt = raw.m.alt && altFor(raw.m.alt, postureOf(this.seatMem));
      if (alt && this.clip(alt)) return alt;
      this.seatOver = raw;
      if (a.base === 'phone_talk' && this.phoneHand(a) === 0) this.baseFlip = true;
      return this.seatMem.name;
    }
    if (raw?.m.alt?.bound && this.wasBound) return raw.m.alt.bound;
    if (name === 'sit_drive' && (a.data?.seat ?? 0) >= 0.7 && this.clip('ride')) return 'ride';
    if (gun) {
      const k = gun.kind;
      if (name === 'pistol_idle' && (k === 'dual' || k === 'smg')) return gun.idle;
      if ((name === 'rifle_idle' || name === 'rifle_aim') && k === 'minigun') return name === 'rifle_aim' && this.aiming ? 'minigun_fire' : gun.idle;
      if (name === 'cover_idle') {
        if (this.aiming && a.base !== 'cover_idle') return gun.aim;
        if (k === 'dual') return 'cover_dual';
        if (gun.grip) return 'cover_rifle';
      }
    }
    if (a.f && !gun) name = this.stanceFor(a, name);
    if (name === 'dance' && this.build === 'f') name = 'dance_f';
    if (name === 'dance2' && this.build !== 'f') name = 'dance2_m';
    if (CROWD[name]) {
      // decided once per stay; a body that fell in view keeps the pose it fell in
      if (this.crowdOf !== name || this.fresh) { this.crowdOf = name; this.crowdAs = !this.fresh && this.actClip?.m.end === name ? name : this.crowdFor(a, name); }
      name = this.crowdAs;
    } else this.crowdOf = null;
    if (name === 'phone_talk' && this.phoneHand(a) === 0) this.baseFlip = true;
    return name;
  },
  rememberBase(a, c) {
    const p = postureOf(c);
    if (!this.seatOver) {
      if (isSeated(p) && !/^(struggle|sit_offer)/.test(c.name)) this.seatMem = c;
      else if (!(a.mode === 'fixed' && KEEP_SEAT.test(a.base || ''))) this.seatMem = null;
    }
    if (c && c.name === 'bound') this.wasBound = true; else if (c && !/^struggle/.test(c.name)) this.wasBound = false;
    if (isLow(p)) { this.lastLow = p; this.lastLowC = c.name; this.lastLowT = 0; (this.lastLowAt ||= [0, 0])[0] = this.rp[0]; this.lastLowAt[1] = this.rp[2]; }
  },
  // Posture an incoming one-shot should adapt to.
  postureNow(a) {
    const p = postureOf(this.base);
    if (isLow(p) || p === 'bound' || p === 'fight') return p;
    if (this.lastLow && this.lastLowT < T.postureMemorySec && Math.hypot(this.rp[0] - this.lastLowAt[0], this.rp[2] - this.lastLowAt[1]) < 1) return this.lastLow;
    return p;
  },

  resolveAct(name, a) {
    this.actFlip = false; this.partner = null; this.link = null;
    const act = a.act, gun = this.gun;
    let c = this.clip(name);
    // a caller may prefer a variant the library does not list
    const pref = act?.alt && this.clip(act.alt);
    if (pref) { c = pref; name = act.alt; }
    if (!c) return this.lib.fallback(name);
    if (name === 'throw_hip' && a.f?.mv) { const L = this.linkFor(a); if (L && L.src === act) { this.link = L; c = L.clip; this.actFlip = L.flip; } }
    // weapons
    if (gun) {
      if (/^(pistol|rifle|smg|dual)_fire$/.test(name)) {
        let f = gun.fire;
        if (this.baseName === 'aim_hold') f = 'aim_hold_fire';
        else if (gun.kind === 'dual') { this.dualSide = a.f?.hand !== undefined && act?.root === false ? !!a.f.hand : !this.dualSide; if (this.dualSide) f = 'dual_fire2'; }
        else if (gun.kind === 'pistol' && name !== 'pistol_fire') f = name;
        if (gun.kind === 'minigun') f = 'minigun_fire';
        c = this.pick(f, name);
      } else if (name === 'reload' || name === 'rifle_reload') {
        if (gun.kind === 'dual') c = this.pick('dual_reload', name);
        else if (gun.grip) c = this.pick('rifle_reload', name);
      }
    }
    this.diveWait = false;
    if (name === 'dive_shoot' && act?.root === false) {
      const d = a.f?.state === 'dive' ? this.diveFor(a, a.f.ddir) : null;
      if (d) c = d; else { this.diveWait = true; this.diveFrom = [this.rp[0], this.rp[2]]; } // scripts start moving on the next step
    }
    // a cartwheel a script carries through a gunfight leaves the floor
    if (name === 'cartwheel' && T.aerial && act?.root === false && a.mode === 'fixed' && !(a.f && act.seq === a.f.seq) && this.clip('cartwheel_air')) {
      c = this.clip('cartwheel_air'); this.actFlip = this.aerialSide(a) < 0;
    }
    // a body already rising has no time to gather
    if (name === 'takeoff' && (a.mode === 'fly' || a.grounded === false) && act?.root === false) c = this.pick('takeoff_air', name);
    if (ONEHAND[name] && (this.baseName === 'guard_one' || (a.f && this.ctx.g?.combat?.can?.(a, 'onehand')))) c = this.pick(ONEHAND[name], name);

    this.whirlTo = 0; this.fallFrom = 0;
    if (a.f && !pref) { const r = this.reactFor(name, c, a); if (r !== c || this.jolt) return r; } else this.jolt = false;
    if (name === 'struggle' && /^choked/.test(this.baseName)) return this.pick(this.baseName === 'choked_rear' ? 'struggle_rear' : 'struggle_choked', name);
    // posture
    const was = this.postureNow(a);
    if ((name === 'stand_up' || name === 'get_up') && FROM[was]) c = this.pick(was === 'down' && /front/.test(this.lastLowC || '') ? 'get_up_front' : FROM[was], name);
    if (c.m.alt) {
      let alt = null;
      // a body moved off its seat or bed no longer belongs in it
      const p = isLow(was) && !isLow(postureOf(this.base)) && Math.hypot(this.rp[0] - this.lastLowAt[0], this.rp[2] - this.lastLowAt[1]) > T.postureMemoryM ? postureOf(this.base) : was;
      if (c.m.alt.over) { const o = this.findPartner(a, 2.2, true); if (o) { alt = c.m.alt.over; this.partner = o; } }
      else if (p === 'fight') alt = c.m.alt.fight;
      else if (p !== 'stand' && !(p === 'floor' && !c.m.alt.floor && /spasm|struggle|electro/.test(name))) alt = altFor(c.m.alt, p);
      else if (p === 'stand' && c.m.alt.fight && this.stanceHold > 0) alt = c.m.alt.fight;
      if (alt) c = this.pick(alt, c.name);
    }
    if (act?.loop && !c.loop) c = this.pick(c.name + '_loop', c.name);
    if (c.m.meet && !this.partner) this.partner = this.findPartner(a, T.meetRangeM, false, PARTNER[name]);
    if (c.m.flip && a.held?.handL && !a.held?.handR) this.actFlip = true;
    const shown = this.act || act;
    if (shown?.mirror !== undefined && !/^dive_shoot_[fb]$/.test(c.name)) this.actFlip = !!shown.mirror;
    if (name === 'phone_answer') this.phoneT = T.phoneHoldSec + 2;
    if (name === 'phone_hangup') this.phoneT = -1;
    return c;
  },

  // Which way the chest faces through an aerial cartwheel: +1 the actor's left, -1 the right.
  // The player, who fires throughout, faces whoever is being shot at. Others turn away from a wall close by.
  aerialSide(a) {
    const g = this.ctx.g, w = this.ctx.world || g?.world; if (!a.pos) return 1;
    const yaw = a.yaw || 0, lx = Math.cos(yaw), lz = -Math.sin(yaw);
    const o = g?.combat?.nearest?.(a, 30), s = o?.pos ? (o.pos[0] - a.pos[0]) * lx + (o.pos[2] - a.pos[2]) * lz : 0;
    const foe = Math.abs(s) > 0.5 ? Math.sign(s) : 0;
    if (foe && a === g.player) return foe;
    if (w?.raycast) {
      const room = s => { let r = 0; for (const f of [0.5, 2.5]) { const o = [a.pos[0] + Math.sin(yaw) * f, a.pos[1] + 1.2, a.pos[2] + Math.cos(yaw) * f]; r += w.raycast(o, [lx * s, 0, lz * s], 3, 'walk')?.t ?? 3; } return r / 2; };
      const l = room(1), r = room(-1);
      if (Math.min(l, r) < T.aerialWallM && Math.abs(l - r) > 0.5) return l > r ? 1 : -1;
    }
    return foe || 1;
  },

  // The airborne shooting pose that matches the direction of travel.
  diveFor(a, v) {
    if (!v || Math.hypot(v[0], v[2]) < 0.3) return null;
    const d = wrap(Math.atan2(v[0], v[2]) - (a.yaw || 0));
    if (Math.abs(d) < 0.8) return this.clip('dive_shoot_f');
    if (Math.abs(d) > 2.35) return this.clip('dive_shoot_b');
    this.actFlip = d > 0; return this.clip('dive_shoot_r');
  },

  // Nearest actor in front who could share a two-person clip.
  findPartner(a, range, lying, re) {
    const g = this.ctx.g; if (!g?.actors || !a.pos) return null;
    const fx = Math.sin(a.yaw || 0), fz = Math.cos(a.yaw || 0);
    let best = null, bs = 1e9;
    for (const o of g.actors.values()) {
      if (o === a || o.removed || o.visible === false) continue;
      const op = postureOf(this.clip(o.base));
      const low = op === 'lie' || op === 'chair' || op === 'down';
      if (lying !== low) continue;
      const at = lying ? o.eye || o.pos : o.pos;
      const dx = at[0] - a.pos[0], dz = at[2] - a.pos[2], d = Math.hypot(dx, dz);
      if (d > range || d < 0.05 || Math.abs(o.pos[1] - a.pos[1]) > 1.2) continue;
      const facing = (dx * fx + dz * fz) / d, match = re && o.act && re.test(o.act.clip);
      if (facing < (match ? -0.2 : 0.3)) continue;
      // an exchange needs someone taking part, or being looked at
      if ((re === PARTNER.give || re === PARTNER.take) && !match) continue;
      const s = d - (match ? 2 : 0) - (a.lookAt === o ? 1 : 0) + (1 - facing);
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  },

  // Combat holds a victim while the attacker plays a paired clip: show the matching half.
  pairedAct(a, dt) {
    const f = a.f; let V = this.vic;
    if (!T.autoPair || !f) { this.vic = null; return null; }
    // combat stages most pairs itself; cover the ones it leaves open
    if ('pair' in f) return this.linkedAct(a, dt);
    if (f.state === 'held' && f.heldBy?.f?.mv) {
      const by = f.heldBy, mv = by.f.mv, src = by.act && this.clip(by.act.clip);
      if (src?.m.pair && mv.target === a && /_v$/.test(src.m.pair)) {
        const vc = this.clip(src.m.pair);
        if (vc && (!V || V.src !== by.act)) V = this.vic = { by, src: by.act, clip: vc, last: src.m.hits[src.m.hits.length - 1], act: { clip: vc.name, t: 0, dur: vc.dur, speed: 1, hold: true, upper: false, fade: 0.08, seq: 'v' + by.act.seq, root: false, ended: false }, free: false, w: 0 };
        if (V && V.src === by.act) { V.act.t = by.act.t; V.act.speed = by.act.speed || 1; V.w = Math.min(1, V.w + dt * 6); return V.act; }
      }
    }
    if (!V) return null;
    if (!V.free) {
      const downed = a.alive === false || f.state === 'down';
      const reached = V.act.t > V.last - 0.25 - Math.max(0, dt - 1 / 60) * V.act.speed;
      if (reached && V.clip.m.h && downed && V.clip.name !== 'throw_hip_v') { V.free = true; V.after = a.act; V.act.t = Math.max(V.act.t, V.last); }
      else { this.vic = null; return null; }
    }
    if (a.act !== V.after && !(a.alive === false && V.act.t < V.last + 0.1)) { this.vic = null; return null; }
    V.after = a.act;
    V.act.t = Math.min(V.clip.dur, V.act.t + dt * clamp(V.act.speed, 0.8, 1.4));
    V.act.ended = V.act.t >= V.clip.dur;
    V.w = Math.max(0, V.w - dt * 2.5);
    return V.act;
  },

  // Is this actor on a call?
  onCall(a, dt) {
    const side = this.phoneHand(a);
    if (side < 0 || !T.autoPhone || a.data?.phone === false) { this.phoneT = 0; return -1; }
    if (a.data?.phone === true) return side;
    const L = this.ctx.g?.line;
    if (this.phoneT < 0) { if (!L && a.act?.clip !== 'phone_hangup') this.phoneT = 0; return -1; }
    if (a.held[side ? 'handR' : 'handL'] === 'handset') return side;
    const remote = L && !L.actorRef && (L.radio || L.vo) && (a === this.ctx.g.player || this.phoneT > 0);
    if (L && (a.speaking || remote || (this.phoneT > 0 && L.radio))) this.phoneT = Math.max(this.phoneT, T.phoneHoldSec);
    else this.phoneT = Math.max(0, this.phoneT - dt);
    return this.phoneT > 0 ? side : -1;
  },
};

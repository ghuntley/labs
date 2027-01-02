// How bodies answer blows in combat. Mixed into Animator.
// Picks the reaction that fits the blow that landed, shows the impact through hit stop,
// lands falls with their sound, and eases the instant turns combat makes.
import { clamp, lerp, damp, smooth, wrap, frames } from './math.js';
import { TUNE as T } from './tuning.js';

// Character of each blow, seen from the one taking it face on.
// side: +1 drives the victim toward their left, -1 toward their right.
// kind: line (straight to the head), push (straight to the chest), fold (into the gut), up, down, sweep, leg.
const BLOW = {
  jab: ['line'], jab2: ['line'], cross: ['line'], superman: ['line'], headbutt: ['line'],
  hook: ['line', 1], backfist: ['line', -1], one_flick: ['line', -1], elbow: ['line', -1], knifehand: ['line', -1], pistol_whip: ['line', -1],
  kick_round: ['push', -1], kick_high: ['line', -1], kick_spin: ['line', 1],
  palm: ['push'], one_palm: ['push'], one_inch: ['push'], one_inch1: ['push'], charge_punch: ['push'], shove: ['push'],
  kick_side: ['push'], flying_kick: ['push'], jump_kick: ['push'], crane_kick: ['push'], wall_kick: ['push'],
  kick_front: ['fold'], knee: ['fold'], kick_low: ['leg'],
  uppercut: ['up'], hammer: ['down'], kick_axe: ['down'], sweep: ['sweep'], ground_pound: ['push'],
};
const MULTI = { flurry: n => (n ? ['push'] : ['line']), combo3: (n, i) => (n ? ['line', 1] : i === 1 ? ['line', -1] : ['line']) };
// Telegraph for the blow an opponent is about to throw: [light, heavy].
const WIND = {
  jab: ['windup_l'], hook: ['windup_l', 'windup_l_h'], backfist: ['windup_l'], uppercut: ['windup_low'], hammer: ['windup_high'],
  kick_front: ['windup_kick', 'windup_kick_h'], knee: ['windup_kick'], kick_low: ['windup_kick', 'windup_sweep'],
  kick_round: ['windup_kick_h', 'windup_kick_h'], kick_high: ['windup_kick_h', 'windup_kick_h'], kick_axe: ['windup_kick', 'windup_kick_h'],
  kick_side: ['windup_side', 'windup_side'], flying_kick: ['windup_rush', 'windup_rush'], kick_spin: ['windup_spin', 'windup_spin'],
  sweep: ['windup_sweep', 'windup_sweep'], shove: ['windup_grab', 'windup_rush'], grab: ['windup_grab', 'windup_grab'],
  jump_kick: ['windup_rush', 'windup_rush'], superman: ['windup_rush', 'windup_rush'], ground_pound: ['windup_high'],
};
export const REACTS = /^(hit_|stagger|knockdown|launched|thrown|death_|guard_break|wall_slam)/;
const STRUCK = /^(hit_|stagger|knockdown|launched|death_|guard_break|wall_slam|block_|parry_)/;
const DIVE_UP = { dive_shoot_f: 'dive_up_f', dive_shoot_b: 'dive_up_b', dive_shoot_r: 'dive_up_r', dive_shoot: 'dive_up_r' };

export const react = {
  // The blow that just landed on this actor, if any.
  blowTaken(a) {
    const h = this.lib.blows?.get(a), g = this.ctx.g;
    if (!h || !g || g.time - h.t > 0.25) return null;
    return h;
  },
  // One of several, never the same twice running.
  vary(key, list) {
    const seen = (this.seen ||= {}); let i = Math.floor(this.rand() * list.length);
    if (list.length > 1 && list[i] === seen[key]) i = (i + 1 + Math.floor(this.rand() * (list.length - 1))) % list.length;
    return (seen[key] = list[i]);
  },

  // Another take of the same move, when the library has one.
  retake(name, c) {
    const l = (this.lib.takes ||= {})[name] ||= [name, ...[2, 3, 4, 5].map(k => `${name}_v${k}`).filter(v => this.clip(v))];
    return l.length > 1 ? this.pick(this.vary(name, l), name) : c;
  },

  // Choose the clip shown for a combat one-shot. May set actFlip and whirlTo.
  reactFor(name, c, a) {
    const f = a.f, act = a.act;
    this.wasJolt = this.jolt; this.whirlTo = 0; this.fallFrom = 0; this.jolt = false;
    if (!T.variety || !f || !act || act.seq !== f.seq || act !== this.act) return c;
    const prev = this.prevClip;

    if (name === 'windup_light' || name === 'windup_heavy') {
      const p = f.pending, w = p?.m && WIND[p.m.clip];
      const v = w && w[name === 'windup_heavy' ? 1 : 0];
      const r = v ? this.pick(v, name) : c;
    return /^(hit_|stagger)/.test(r.name) ? this.retake(r.name, r) : r;
    }
    if (name === 'kip_up' && f.diveLanded && f.state === 'dive' && prev && DIVE_UP[prev.name]) {
      this.actFlip = this.prevFlip; return this.pick(DIVE_UP[prev.name], name);
    }
    if (name === 'get_up') return (!this.lastLow || this.lastLow === 'down') && !/front/.test(this.lastLowC || '') ? this.pick('get_up_f', name) : c;
    if (!REACTS.test(name)) return c === this.clip(name) && c.m.hit && !act.hold ? this.retake(name, c) : c;
    if (a.alive === false && f.def?.deathClip === name) return c;
    // struck while lying on the floor: the body jolts where it lies
    const lying = prev?.m.h && prev.m.thud && this.actT > prev.m.thud - 0.05;
    if (lying && (/^(hit_|stagger)/.test(name) && f.state === 'held' || this.wasJolt && /^(knockdown|death_)/.test(name))) {
      this.actFlip = this.prevFlip; this.fallFrom = 2; this.jolt = true; return prev;
    }
    // put back down before getting off the floor
    if (prev?.m.start === 'down' && this.out.p[1] < 0.45 && /^(knockdown|death_back|death_spin)$/.test(name) && !f.def?.deathClip) {
      this.fallFrom = 2; this.jolt = true; return this.pick('knockdown', name);
    }

    const h = this.blowTaken(a), kind = h?.blow, side = h?.side || 0, shot = h?.kind === 'bullet';
    const twist = side ? 'twist' : kind;
    let v = null;
    switch (name) {
      case 'hit_face': case 'hit_head_l': case 'hit_head_r':
        if (side) v = side > 0 ? 'hit_head_l' : 'hit_head_r';
        else if (kind === 'up') v = 'hit_face';
        else if (kind === 'line') v = this.vary('head', h.flurry ? ['hit_face', 'hit_head_l', 'hit_face2', 'hit_head_r'] : ['hit_face', 'hit_face2', 'hit_face', name]);
        else if (name === 'hit_face') v = this.vary('head', ['hit_face', 'hit_face2']);
        break;
      case 'hit_body':
        v = kind === 'push' ? this.vary('body', ['hit_body3', 'hit_body3', 'hit_body']) : kind === 'fold' ? 'hit_body' : kind === 'leg' ? 'hit_body' : this.vary('body', ['hit_body', 'hit_body2', 'hit_body3']);
        break;
      case 'hit_gut': if (kind === 'leg') v = 'hit_leg'; break;
      case 'hit_shot': {
        // turn away from the side the round struck
        if (h?.head) v = 'hit_face';
        else if (h && h.lat !== undefined && Math.abs(h.lat) > 0.08 && this.rand() < 0.7) v = h.lat > 0 ? 'hit_shot2' : 'hit_shot';
        else if (h?.low && this.rand() < 0.6) v = 'hit_shot3';
        else v = this.vary('shot', ['hit_shot', 'hit_shot2', 'hit_shot3']);
        break;
      }
      case 'hit_heavy': case 'stagger': {
        const set = name === 'stagger' ? ['stagger', 'stagger2', 'stagger3'] : ['hit_heavy', 'hit_heavy2', 'hit_heavy3'];
        if (twist === 'twist') { v = set[1]; this.actFlip = side > 0; }
        else if (kind === 'fold' || kind === 'down' || kind === 'leg') v = set[2];
        else if (kind === 'sweep') v = set[0];
        else if (kind === 'up' || kind === 'line') v = set[0];
        else if (kind === 'push') v = this.vary(name, [set[0], set[2]]);
        else v = this.vary(name, set);
        break;
      }
      case 'wall_slam': v = this.vary(name, ['wall_slam', 'wall_slam2']); break;
      case 'knockdown':
        if (act.t > 0.3) {
          // already down, or coming down out of a juggle
          if (act.t >= act.dur - 0.05 && prev?.m.h && prev.m.end) { this.actFlip = this.prevFlip; this.whirlTo = this.whirl; this.fallFrom = 2; return prev; }
          this.fallFrom = 1; break;
        }
        if (kind === 'sweep') v = 'knockdown_swept';
        else if (kind === 'down') v = 'knockdown_drop';
        else if (side) { v = 'knockdown_spin'; this.actFlip = side > 0; }
        else if (a.alive === false && this.rand() < 0.4) this.whirlTo = (this.rand() - 0.5) * 1.2;
        break;
      case 'death_back':
        if (f.def?.deathClip || h?.clip) break;
        if (kind === 'down') v = 'death_back2';
        else if (kind === 'sweep') v = 'death_back2';
        else if (h && !shot && (h.tier === 'heavy' || h.tier === 'medium' && kind === 'push' || kind === 'up')) v = 'death_back3';
        else if (shot) v = this.vary('death', ['death_back', 'death_back2', 'death_back4', 'death_front', 'death_back5', 'death_back6', 'death_front3']);
        else v = this.vary('death', ['death_back', 'death_back2', 'death_back4', 'death_front', 'death_back5', 'death_back6']);
        // corpses should not all lie in a row
        this.whirlTo = (this.rand() - 0.5) * T.corpseSpreadRad * 2;
        if (v && v !== 'death_back' && v !== 'death_front') this.actFlip = this.rand() < 0.5;
        break;
      case 'death_spin':
        if (side > 0) this.actFlip = true;
        break;
      case 'death_front':
        if (!f.def?.deathClip && !h?.clip && h?.head && this.rand() < 0.5) v = 'death_back2';
        break;
    }
    // deaths in a crowd take turns across bodies too
    if (v && /^death/.test(v) && v === this.lib.lastDeath && name === 'death_back') v = v === 'death_back4' ? 'death_back' : 'death_back4';
    if (v && /^death/.test(v)) this.lib.lastDeath = v;
    const r = v ? this.pick(v, name) : c;
    return /^(hit_|stagger)/.test(r.name) ? this.retake(r.name, r) : r;
  },

  // Called when a new one-shot starts, after its clip is chosen.
  startReact(a, act, c) {
    const f = a.f; this.lead = 0; this.leadTo = 0; this.sync = 0; this.carry = null; this.whirl0 = this.whirl || 0;
    if (!c || !act) return;
    const own = f && act.seq === f.seq;
    if (own && T.impactLeadSec > 0 && f.stop > 0 && STRUCK.test(c.name) && (act.t || 0) < 0.05 + Math.max(0, this.rdt - 1 / 60) * (act.speed || 1)) this.leadTo = T.impactLeadSec * (f.stop > 0.09 ? 1.3 : 1);
    const thud = c.m.thud;
    if (own && thud && f.thud > 0 && !this.fallFrom && !/death_knees/.test(c.name)) {
      // land the body with combat's thud
      const at = f.thud * (act.speed || 1) + (act.t || 0);
      this.sync = clamp(at, thud / 1.45, thud * 1.3);
    }
    if (thud && !own && !this.vic && /^(launched|thrown|knockdown)/.test(c.name) && a.mode === 'fixed') this.carry = { t: act.t || 0, still: 0, on: false, done: false, give: 0, y: this.rp[1], top: this.rp[1] };
  },

  // Adjust the clip time of a reaction.
  reactTime(a, act, c, t, dt) {
    const f = a.f, m = c.m;
    if (this.jolt) return Math.min(c.dur, m.thud + 0.08 + t * 1.5);
    if (this.sync) {
      const s = this.sync, k = m.thud;
      t = t < s ? (t / s) * k : k + ((t - s) / (c.dur - s)) * (c.dur - k);
    }
    if (this.leadTo) {
      // through hit stop the struck body is already giving way
      const frozen = f && f.stop > 0;
      if (frozen) this.lead = Math.min(this.leadTo, this.lead + this.rdt * 2.5);
      else { this.lead = Math.max(0, this.lead - dt * 0.35); if (this.lead <= 0 && t > 0.02) this.leadTo = 0; }
      t = Math.min(c.dur, t + this.lead);
    }
    const C = this.carry;
    if (C) t = this.carryTime(a, act, c, t, dt, C);
    return t;
  },

  // A body a script hurls through the air stays up while it travels and lands when it stops.
  carryTime(a, act, c, t, dt, C) {
    const thud = c.m.thud, v = this.rawV || 0, sp = act.speed || 1;
    if (!C.on && !C.done) {
      const late = t - Math.max(0, dt - 1 / 60) * sp >= 0.25;
      if (v > 2 && !late) { C.on = true; C.t = t; }
      else if (late) { this.carry = null; return t; }
      else return t;
    }
    const apex = thud * 0.47, near = thud * 0.9;
    if (C.on) {
      C.top = Math.max(C.top, this.rp[1]);
      C.still = v < 0.6 ? C.still + dt : 0;
      if (C.floor === undefined) {
        // a throw that begins in the air comes all the way down
        const gr = this.ctx.world?.ground?.(this.rp[0], this.rp[1], this.rp[2], 0.1);
        C.floor = gr && C.y - gr.y > 0.2 && C.y - gr.y < 4 ? gr.y : C.y;
      }
      const rise = C.top - C.floor, falling = this.rp[1] < C.top - 0.03;
      if (C.still > 0.03) { C.on = false; C.done = true; }
      else if (falling && rise > 0.1) {
        // come down with the carrier
        const u = clamp((C.top - this.rp[1]) / rise, 0, 1);
        C.t = Math.max(C.t, Math.min(lerp(apex, near, u), C.t + dt * 2));
      } else if (C.t < apex) C.t = Math.min(apex, C.t + dt * Math.max(sp, 1.3));
      else if (C.t < thud * 0.7) C.t += (thud * 0.7 - C.t) * (1 - Math.exp(-2 * dt));
    }
    if (C.done) C.t = Math.min(c.dur, C.t + dt * (C.t < thud ? Math.max(1.8, sp) : Math.max(1.2, sp)));
    return C.t;
  },

  // Turning laid over a fall: bodies spun by a blow come to rest askew and unwind as they rise.
  whirlNow(a, dt) {
    const c = this.actClip, m = c?.m;
    let w = this.whirl || 0;
    if (c && m.thud && this.actW > 0.5) {
      if (this.fallFrom) w = this.whirl0;
      else {
        const goal = (m.whirl ? (this.actFlip ? -m.whirl : m.whirl) : 0) + (this.whirlTo || 0), u = clamp(this.actT / (m.thud * 1.1), 0, 1);
        w = lerp(this.whirl0, goal, 1 - (1 - u) * (1 - u));
      }
    } else if (w) {
      if (c && m.start && this.actW > 0.5) w = this.whirl0 * (1 - smooth((this.actT / c.dur - 0.2) / 0.6));
      else w = Math.abs(w) < 0.01 ? 0 : damp(w, 0, 8, dt);
    }
    this.whirl = w;
    return w;
  },

  // Combat turns fighters instantly. Carry that turn through a few frames instead.
  // Returns true when it handled this frame's turn.
  easeTurn(a, dt) {
    const f = a.f;
    if (!T.easeTurns || !f || f.puppet || this.fresh || a.mode !== 'ground' || this.ctx.g?.cine || this.staged || this.vic || this.link) { this.snapT = 0; return false; }
    const d = this.dyaw;
    const own = this.act && this.act.seq === f.seq;
    if (Math.abs(d) > T.turnEaseMinRad + T.turnFastRadPerSec * (frames(dt) - 1) / 60 && (own || this.actClip) && !(this.actClip?.name === 'wall_kick')) {
      const lag = wrap(this.lag - d);
      this.lag = lag; this.turning = false;
      for (const ft of this.feet) { ft.planted = false; ft.lock = false; ft.w = 0; ft.step = -1; }
      // a strike must face its target by the time it lands
      const mv = f.mv, left = mv && mv.hits ? mv.hits[0] - mv.t : 0;
      this.snapT = this.snapDur = clamp(mv ? left * 0.9 : T.turnEaseSec, 0.05, 0.2);
      this.snap0 = lag;
      return true;
    }
    if (this.snapT > 0) {
      this.snap0 -= d;
      this.snapT = Math.max(0, this.snapT - dt);
      const u = this.snapT / this.snapDur;
      this.lag = this.snap0 * u * u;
      return true;
    }
    return false;
  },

  // Stance for fighters combat gives no stance of their own.
  stanceFor(a, name) {
    const f = a.f;
    if (!T.variety || !f || f.hero || !f.arch || f.def?.stance || f.arch.stance || this.gun) return name;
    if (name !== 'fight_idle' && name !== 'fight_idle_b') return name;
    const r = f.arch.role;
    if (r !== 'brawler' && r !== 'gunner') return name;
    if (this.style.fight !== 'fight_idle') return this.style.fight;
    const v = /heavy/.test(a.type || '') || this.style.idle === 'idle_heavy' ? 'fight_idle_brawl2' : name === 'fight_idle_b' ? 'fight_idle_brawl2' : 'fight_idle_brawl';
    return this.clip(v) ? v : name;
  },
};

// Remember what struck whom.
export function noteBlow(lib, g, e) {
  const t = e.target; if (!t?.pos) return;
  const src = e.src, mv = src?.f?.mv;
  const h = { t: g.time, kind: e.kind, tier: e.tier, head: !!e.head, clip: e.clip, blow: null, side: 0 };
  if (e.kind === 'melee' || e.kind === 'finisher') {
    let clip = src?.act?.clip;
    const O = src && lib.live.get(src);
    if (O?.actClip && O.act === src.act) clip = O.actClip.m.of || O.actClip.name;
    if (mv?.m?.clip && (!clip || !BLOW[clip] && !MULTI[clip])) clip = mv.m.clip;
    if (!BLOW[clip] && !MULTI[clip] && BLOW[e.move]) clip = e.move;
    let b = BLOW[clip];
    if (MULTI[clip] && mv) { b = MULTI[clip](mv.hi >= mv.hits.length, mv.hi - 1); h.flurry = clip === 'flurry'; }
    if (b) { h.blow = b[0]; h.side = (b[1] || 0) * (O?.actFlip ? -1 : 1); }
  } else if (e.point) {
    // where on the body the round struck, in the frame the victim will face
    const yaw = src?.pos ? Math.atan2(src.pos[0] - t.pos[0], src.pos[2] - t.pos[2]) : t.yaw || 0;
    h.lat = (e.point[0] - t.pos[0]) * Math.cos(yaw) - (e.point[2] - t.pos[2]) * Math.sin(yaw);
    h.low = e.point[1] - t.pos[1] < (t.height || 1.8) * 0.62;
  }
  lib.blows.set(t, h);
}

// The camera lives in the simulation so scripted shots behave the same in tests.
import { TUNE } from './tune.js';
import { Stroll, headUnit } from './stroll.js';
import { Director } from './director.js';
import { Ring } from './ring.js';
import { viewFov } from './layout.js';
import { clamp, mix, mix3, follow, follow3, followAngle, dist, flat, sub, unit, along, offset, heading, ease, spline, EASE, angle, toSegment } from './math.js';

// [distance in head heights, look drop in head heights, fov, angle off the eyeline]
const FRAMING = { extreme: [2.4, 0, 28, 0.2], close: [4.3, 0.28, 30, 0.35], medium: [6.6, 0.85, 36, 0.45], full: [16, 3, 40, 0.5], wide: [30, 2.5, 48, 0.6], low: [7.6, 1.0, 40, 0.5], high: [12, 1.8, 42, 0.5] };

// [frame height in head units, share of it the eyes sit above centre, fov, angle off the eyeline]
const LENS = { extreme: [1.2, 0.03, 24, 0.2], close: [1.95, 0.12, 26, 0.38], over: [3.0, 0.14, 26, 0], medium: [3.2, 0.17, 30, 0.48], low: [3.8, 0.17, 36, 0.5] };
const unit1 = a => Math.max(0.04, a.info?.rig === 'own' ? a.headSize * 0.8 : mix(a.headSize, headUnit(a), 0.5));

// Looking down past a much bigger partner shows mostly their back.
export const canOver = (a, b) => { const up = b.eye[1] - a.eye[1]; return up < (b.r * b.size > 0.4 ? 0.3 : 0.6) && up > -1.1; };

// How far to raise subjects on a tall screen, in half views.
export const tallLift = g => (g.cine ? 0 : TUNE.tallLift * clamp((1.1 - (g.aspect || 1.78)) / 0.5));

export class Camera {
  constructor(g) { this.g = g; this.pos = [0, 2, -6]; this.look = [0, 1.5, 0]; this.fov = TUNE.camFovDeg; this.roll = 0; this.focus = 6; this.blur = 0; this.yaw = 0; this.pitch = -0.18; this.cuts = 0; this.takes = 0; this.stroll = new Stroll(this); this.ring = new Ring(this); this.director = new Director(g); this.reset(); }
  // The heading that pushing forward means.
  get steerYaw() { return this.mode === 'follow' ? this.stroll.steerYaw() : this.yaw; }
  // Keep another character in view during play, as when fleeing something huge. { side, dist } Returns the camera; watch(null) ends it.
  watch(who, o = {}) {
    const opts = { ...this.opts, watch: who ? this.g.actor(who) : null, watchSide: o.side, watchDist: o.dist };
    if (this.mode === 'follow') this.follow(opts); else { this.opts = opts; if (this.back) this.back.opts = { ...this.back.opts, ...opts, blend: this.back.opts.blend }; }
    return this;
  }
  reset() { Object.assign(this, { mode: 'follow', opts: {}, target: null, shotNow: null, blendNow: null, driver: null, pivot: null, trauma: 0, sway: 0, shake: [0, 0, 0], idle: 0, group: null, cur: undefined, back: null, brawling: 0, pal: null, palT: 0, lean: 0, tilt: 0, watchSd: 1, watchT: 0, lit: { light: undefined, subject: null, kind: '' }, sceneLight: undefined }); this.stroll.reset(); this.ring.reset(); this.director.reset(); }
  get forward() { return unit(sub(this.look, this.pos)); }
  snap() { return { pos: [...this.pos], look: [...this.look], fov: this.fov, roll: this.roll }; }
  cut(sec = 0) { if (sec > 0) this.blendNow = { from: this.snap(), t: 0, dur: sec }; else { this.blendNow = null; this.cuts++; } }
  point(t, up) { const s = this.g.spot(t); if (s.actor && up === undefined) return s.actor.eye; return [s.pos[0], s.pos[1] + (up || 0), s.pos[2]]; }
  finish() { this.takes++; this.back = null; this.lit = { light: undefined, subject: null, kind: '' }; this.stroll.drop(); const d = this.shotNow?.done; if (d) { this.shotNow.done = null; d(false); } this.shotNow = null; }

  // Gameplay camera. { dist, height, shoulder, fov, yaw, pitch, blend, target, fixedYaw, watch }
  follow(o = {}) {
    const was = this.mode; this.finish();
    this.opts = { ...o, blend: 0, snap: false }; this.mode = 'follow'; this.driver = null; this.blur = 0; this.roll = 0;
    this.target = o.target ? this.g.actor(o.target) : null;
    const a = this.target || this.g.player;
    if (a && (o.snap || was !== 'follow')) { this.yaw = o.yaw ?? a.yaw; this.pitch = o.pitch ?? -0.18; this.pivot = null; this.cur = undefined; }
    else if (o.yaw !== undefined) this.yaw = o.yaw;
    this.cut(o.blend); if (!o.blend) this.update(0, 0);
    return this;
  }
  // Light for the shot in progress. Every kind of shot takes `light` (described in gfx/README.md, or false) and `subject`
  // (an actor or several). g.cam.light(desc, subject) sets them for the current shot; g.cam.light(desc, subject, true) for the rest of the scene.
  light(desc, subject, lasting = false) {
    if (lasting) this.sceneLight = desc; else this.lit.light = desc;
    if (subject !== undefined) this.lit.subject = this.cast(subject);
    return this;
  }
  cast(s) { return s == null ? null : [].concat(s).map(a => this.g.actor(a)).filter(Boolean); }
  dress(o, kind) { this.lit = { light: o.light, subject: this.cast(o.subject), kind: o.kind || kind }; }
  // What the picture is about, for lighting it: { mode, kind, cine, subjects: [actor], light, cut }.
  staging(free = false) {
    const g = this.g, s = free ? null : this.shotNow, W = !free && this.mode === 'follow' ? this.stroll.on : null;
    let who = free ? null : this.lit.subject, mode = free ? 'lens' : this.mode;
    if (W) { mode = 'stroll'; who ||= W.seen || W.cast; }
    else if (mode === 'follow') who ||= [this.target || g.player];
    else if (!who) {
      who = [].concat(s?.on || s?.track || s?.ride || []).map(a => (typeof a === 'string' ? g.actor(a) : a)).filter(a => a?.eye);
      if (!who.length) {
        const far = dist(this.pos, this.look), sp = g.line?.by;
        who = [...g.actors.values()].filter(a => a.visible && dist(a.eye, this.pos) < Math.max(far * 1.6, far + 4) && this.spread(a, this.pos, this.look, this.fov) < 0.95)
          .map(a => [a, this.spread(a, this.pos, this.look, this.fov) + Math.abs(dist(a.eye, this.pos) - far) / Math.max(1, far) - (a === sp ? 0.8 : 0) - (a === g.player ? 0.4 : 0)])
          .sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]);
      }
    }
    return { mode, kind: this.lit.kind || (W ? (W.one ? (W.kind === 'near' ? 'close' : 'medium') : 'two') : mode), cine: !!g.cine, subjects: who.filter(a => a && !a.gone && a.visible), light: this.lit.light !== undefined ? this.lit.light : this.sceneLight, take: this.takes };
  }
  // { from, at, fov, roll, to: { from, at, fov, roll }, path: [points], dur, blend, ease, track, blur, focus, ride: actor, rel: [r,u,f], light, subject }
  shot(o) {
    this.finish(); this.dress(o, 'shot');
    const P = (v, d) => (v === undefined ? [...d] : this.point(v));
    const a = { pos: P(o.from, this.pos), look: P(o.at, this.look), fov: o.fov ?? 40, roll: o.roll ?? 0 };
    const b = o.to ? { pos: P(o.to.from, a.pos), look: P(o.to.at, a.look), fov: o.to.fov ?? a.fov, roll: o.to.roll ?? a.roll } : a;
    const s = this.shotNow = { kind: 'shot', a, b, t: 0, dur: o.dur || 0, ease: ease(o.ease || 'inOut'), path: o.path?.map(p => this.point(p)), track: o.track ?? (o.at !== undefined && this.g.spot(o.at).actor) ?? null, ride: o.ride && this.g.actor(o.ride), rel: o.rel, focus: o.focus, on: o.on || null };
    s.auto = !s.on && !s.track && o.focus === undefined;
    const who = [].concat(s.on || []).filter(w => w?.eye);
    if (TUNE.keepInFrame && o.hold !== false && who.length && who.length <= 3 && !who.some(w => w.info?.neck) && !s.track && !s.ride && !s.path && (!o.to || dist(a.look, b.look) < 0.01)) {
      s.who = who; s.home = this.centre(who); s.pan = [0, 0, 0]; s.wide = 1;
      // Subjects that start outside the frame were left there on purpose.
      if (who.some(w => this.spread(w, b.pos, b.look, b.fov) > 1.15)) s.who = null;
      else { s.fit = this.need(who, b.pos, b.look, b.fov); if (o.kind && o.kind !== 'cover' && o.kind !== 'shot') s.slack = Math.max(0, s.fit - (who.length > 1 ? 0.95 : 1.15)); }
    }
    this.mode = 'shot'; this.driver = null; this.blur = o.blur ?? (s.auto ? TUNE.shotBlur : 0.5); this.cut(o.blend);
    return this.begin(s);
  }
  begin(s) { const p = this.g.later(done => { s.done = done; }); this.update(0, 0); if (!s.dur) { s.done = null; return Promise.resolve(true); } return p; }
  // Frame a character: extreme | close | medium | full | wide | low | high | over | two
  // { with, side, angle, zoom, dur, push, blend, track, fov, blur, axis } `axis` is a world direction the camera should stay on.
  frame(who, kind = 'medium', o = {}) {
    const a = this.g.actor(who); if (!a) return Promise.resolve(false);
    const b = o.with ? this.g.actor(o.with) : null, hs = Math.max(0.05, a.headSize);
    let side = o.side ?? 1;
    if (b && o.axis) { const l = offset([0, 0, 0], heading(a.pos, b.pos), -1, 0, 0); side = l[0] * o.axis[0] + l[2] * o.axis[2] >= 0 ? 1 : -1; }
    if (b && !o.axis && o.side === undefined && kind === 'two') { const l = offset([0, 0, 0], heading(a.pos, b.pos), -1, 0, 0), ya = this.facing(a), yb = this.facing(b); if ((Math.sin(ya) + Math.sin(yb)) * l[0] + (Math.cos(ya) + Math.cos(yb)) * l[2] < -0.8) side = -1; }
    let best = this.compose(a, b, kind, side, o);
    if (!o.noclip && o.angle === undefined && best.cost > 0.25) {
      const tries = kind === 'over' || kind === 'two' ? [['two', side, 1.0], ['two', side, 1.6], ['two', side, 2.0], ['medium', side], ['medium', side, 0.9], ['medium', side, 1.3], ['close', side], ['medium', -side]] : [[kind, side, 0.95], [kind, side, 1.3], [kind, side, 1.6], [kind, -side], [kind, -side, 1.2], [kind, side, 0.2], [kind, -side, 0.2], ...(b && kind === 'medium' ? [['close', side], ['close', side, 0.8]] : []), [kind, side, 2.1], [kind, -side, 2.1]];
      if (kind === 'over') tries.splice(0, 2);
      if (b && /full|wide|high|low/.test(kind)) tries.push(['two', side], ['medium', side, 1.3]);
      for (const [k, sd, an] of tries) { const c = this.compose(a, b, k, sd, { ...o, angle: an === undefined ? undefined : an * sd }); c.cost += (sd === side ? 0.05 : 0.2) + (k !== kind && tries.length > 6 ? 0.15 : 0);
        if (k !== 'two' && !a.info?.neck) c.cost += Math.max(0, Math.abs(angle(heading(a.pos, c.pos) - this.facing(a))) - 1.3) * 1.6; if (c.cost < best.cost) best = c; if (best.cost < 0.25) break; }
    }
    // A chosen angle gives way when something stands in front of it.
    else if (!o.noclip && !o.fixed && o.angle !== undefined && best.cost > TUNE.angleYieldCost && !a.info?.neck) {
      const A = o.angle, was = best.cost;
      for (const an of [A + Math.sign(A || 1) * 0.4, -A, A - Math.sign(A || 1) * 0.4, -A - Math.sign(A || 1) * 0.4, A + Math.sign(A || 1) * 0.7, -A - Math.sign(A || 1) * 0.7]) {
        const c = this.compose(a, b, kind, side, { ...o, angle: an }); c.cost += 0.25 + (Math.sign(an) !== Math.sign(A) ? 0.1 : 0);
        if (c.cost < best.cost && c.cost < was) best = c; if (best.cost < 0.5) break;
      }
    }
    let { pos, look, fov } = best;
    if (!o.noclip) {
      const dir = sub(pos, look), l = Math.hypot(...dir), hit = this.g.world.ray(look, unit(dir), l, true);
      if (hit) { const d = Math.max(Math.min(l, hs * 2), hit.t - 0.15); pos = along(look, unit(dir), d); fov = clamp(2 * Math.atan(Math.tan(fov / 114.6) * l / d) * 57.3, fov, Math.max(fov, 62)); }
      const gy = this.g.world.base(pos[0], pos[2]); if (gy !== null && pos[1] < gy + 0.15) pos[1] = gy + 0.15;
    }
    const push = o.push ?? (o.dur ? 0.08 : 0);
    return this.shot({ from: pos, at: look, fov: o.fov ?? fov, dur: o.dur, blend: o.blend, ease: 'linear', to: push ? { from: mix3(pos, look, push) } : undefined, track: o.track, on: best.kind === 'two' && b ? [a, b] : a, light: o.light, subject: o.subject, kind: best.kind, blur: o.blur ?? (/wide|full/.test(kind) ? 0.2 : /close|extreme|over/.test(best.kind) ? 0.75 : 0.55) });
  }
  canOver(a, b) { return canOver(a, b); }
  // The way someone faces, or is turning to face.
  facing(a) { const F = a.facing; return F === null || F === undefined || a.goal ? a.yaw : typeof F === 'number' ? F : heading(a.pos, this.g.spot(F).pos); }
  compose(a, b, kind, side, o) {
    const eye = a.eye, hs = Math.max(0.05, a.headSize), quad = a.info?.rig === 'own';
    let yaw = b ? heading(a.pos, b.pos) : a.yaw;
    // Don't shoot the back of someone's head when they aren't facing their partner.
    if (b && kind !== 'two' && kind !== 'over') { const off = angle(yaw - a.yaw); if (Math.abs(off) > 1.2) yaw = a.yaw + Math.sign(off) * 0.6; }
    let pos, look, fov;
    const gap = b ? flat(a.pos, b.pos) : 0;
    if ((a.info?.neck || b?.info?.neck) && !(a.info?.neck && b?.info?.neck) && !(a.info?.neck && (/full|wide/.test(kind) || b?.mount?.on === a))) { const G = this.giant(a, b, kind, side, o); if (G) return G; }
    // Someone lying on their back is best seen from above and toward their feet.
    const down = a.info?.rig === 'biped' && eye[1] - a.pos[1] - (a.data?.seat || 0) < a.h * a.size * 0.4 && /lie|sleep|stargaze|knock|launch|collapse|faint/.test((a.act?.hold ? a.act.clip : '') + a.stance) && a.stance !== 'lie_front';
    if (down && !(kind === 'two' && b)) {
      const [d, drop, f] = FRAMING[kind] || FRAMING.medium, dd = d * hs * (o.zoom ?? 1) * (kind === 'high' ? 0.8 : 1.1);
      look = offset(eye, a.yaw, 0, 0, Math.min(drop, 3) * hs * 0.8); fov = f;
      const an = o.angle ?? 0.5 * side, el = kind === 'high' ? 1.25 : kind === 'low' ? 0.35 : 0.85;
      pos = offset(look, a.yaw + an, 0, Math.sin(el) * dd, Math.cos(el) * dd);
      return this.judge(a, b, kind === 'over' ? 'medium' : kind, pos, look, fov, o);
    }
    const asp = this.g.aspect || 1.78, tall = asp < 1, z = o.zoom ?? 1;
    // Cutscenes are letterboxed, so compose inside what is left.
    const open = this.g.cine ? (tall ? 0.88 : 0.82) : 1;
    const across = Math.min(1.9, asp);
    if (kind === 'over' && b && (gap < 0.9 * (a.r + b.r) || gap > 4.2 || a.info.neck || b.info.neck || tall || !canOver(a, b))) kind = 'medium';
    if (kind === 'over' && b) {
      // Past the partner's shoulder. The lens goes where the near edge of their head and shoulder cuts in
      // at a set share of the frame, whatever their size.
      const be = b.eye, u = unit1(a), bq = b.info.rig === 'own';
      const bulk = bq ? b.headSize * 1.05 : Math.max(b.headSize * 0.8, Math.min(b.r * b.size, b.headSize * 1.5));
      const bc = offset(be, b.yaw, 0, 0, bq ? -b.info.eye[1] * b.k * 0.4 : -b.headSize * 0.25);
      const yb = heading(bc, eye), L = Math.max(0.6, flat(bc, eye)), H = u * LENS.over[0] * z / open;
      const back = clamp(bulk * 3.4, 0.8, 2.2), lead = 0.2;
      let off = bulk * 1.5;
      for (let i = 0; i < 3; i++) {
        fov = clamp(2 * Math.atan(H / 2 / Math.hypot(L + back, off)) * 57.3, 18, 46);
        const want = Math.atan(Math.tan(fov / 114.6) * across * (TUNE.overEdge + lead));
        let lo = 0, hi = bulk * 6 + 2;
        for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2, r = Math.hypot(m, back); if (Math.atan2(m, back) - Math.atan2(m, L + back) - Math.asin(Math.min(1, bulk / r)) < want) lo = m; else hi = m; }
        off = (lo + hi) / 2;
      }
      // Between partners of unlike height the lens comes partway toward the speaker's.
      const lift = clamp((eye[1] - be[1]) * 0.3, -0.3, 0.3);
      pos = offset([bc[0], be[1], bc[2]], yb, off * side, b.headSize * 0.15 + lift, -back);
      const span = 2 * Math.tan(fov / 114.6) * dist(pos, eye);
      look = [eye[0], eye[1] - span * open * LENS.over[1] + (quad ? u * 0.25 : 0), eye[2]];
      // Give the speaker room on the side they look toward.
      const right = offset([0, 0, 0], heading(pos, look), 1, 0, 0), toB = Math.sign((bc[0] - eye[0]) * right[0] + (bc[2] - eye[2]) * right[2]) || 1;
      look = along(look, right, toB * span * across * lead / 2);
    } else if (kind === 'two' && b) {
      const be = b.eye, ua = unit1(a), ub = unit1(b), big = Math.max(ua, ub), mid = mix3(eye, be, 0.5);
      const crown = c => c.eye[1] + c.headSize * (c.info?.rig === 'own' ? 1.15 : 0.85), top = Math.max(crown(a), crown(b));
      const bot = Math.max(Math.min(a.pos[1], b.pos[1]), Math.min(eye[1], be[1]) - big * (o.feel > 0.3 ? 1.2 : 1.6));
      look = [mid[0], (top + bot) / 2, mid[2]]; fov = 32;
      // Favour the face of the one the shot is about.
      const an = o.angle ?? (tall ? 0.95 : o.feel !== undefined ? (b.r * b.size > a.r * a.size * 1.2 ? 1.35 : 1.1) : 1.2), sa = Math.abs(an);
      const t = Math.tan((tall ? viewFov(fov, asp) : fov) / 114.6), aspect = tall ? asp : Math.min(1.78, asp), sep = flat(eye, be);
      const girth = c => Math.max(unit1(c) * 1.25, Math.min(c.r * c.size, c.headSize * 2) * 1.5), width = sep * Math.abs(Math.sin(sa)) + girth(a) + girth(b);
      const d = Math.max(big * 4.5, width / (2 * t * aspect), (top - bot) * 1.08 / open / (2 * t)) * z + sep * Math.abs(Math.cos(sa)) * 0.25;
      pos = down ? offset(look, yaw + side * an, 0, d * 0.6, d * 0.8) : offset(look, yaw + side * an, 0, big * 0.25, d);
      if (tall) look[1] -= tallLift(this.g) * 0.8 * t * d;
    } else if (LENS[kind] && !a.info?.neck) {
      const [heads, below, f, ang] = LENS[kind], u = unit1(a);
      let H = u * heads * z * (quad && heads < 2.5 ? 1.35 : 1);
      if (kind !== 'extreme' && kind !== 'close') H = Math.min(H, Math.max(a.h * a.size * (kind === 'low' ? 1.0 : 0.85), u * 2.4) * z);
      fov = f; const span = H / open; let dd = span / (2 * Math.tan(f / 114.6));
      // In tight quarters come closer on a wider lens, keeping the same frame.
      const facingB = b && Math.abs(angle(heading(a.pos, b.pos) - a.yaw)) < 1.2;
      if (facingB && o.angle === undefined) { const room = Math.max(flat(eye, b.pos) * 0.95, span * 1.1); if (dd > room) { dd = Math.max(room, span / (2 * Math.tan(44 / 114.6))); fov = 2 * Math.atan(span / 2 / dd) * 57.3; } }
      const t = Math.tan(fov / 114.6);
      const snug = kind === 'close' || kind === 'extreme';
      // A long muzzle hangs below the eyes; keep it in a close shot.
      look = [eye[0], eye[1] - H * below + (quad ? u * (snug ? 0.05 : 0.4) : 0), eye[2]];
      if (quad) look = offset(look, a.yaw, 0, 0, -(snug ? 0.05 : 0.3) * a.info.eye[1] * a.k * a.size);
      let an = o.angle ?? ang * side;
      if (facingB && o.angle === undefined) {
        // Swing out far enough that the partner stays out of the frame.
        const L = Math.max(0.3, flat(eye, b.pos)), clear = Math.atan2(b.r * b.size + 0.15, L) + Math.atan(t * 1.5);
        if (dd > L - b.r * 1.5) an = side * clamp(Math.max(ang, clear), ang, 1.2);
      }
      // Look from the partner's height, a little.
      const tilt = dd * (snug ? 0.1 : 0.18), rise = facingB ? clamp((b.eye[1] - eye[1]) * 0.3, -tilt, tilt) : 0;
      pos = offset(look, yaw + an, 0, kind === 'low' ? -dd * 0.3 : u * (snug ? 0.2 : 0.35) + rise, dd);
      if (!tall && o.centre !== true) {
        // Room on the side the face is turned to.
        const right = offset([0, 0, 0], heading(pos, look), 1, 0, 0), fy = facingB ? heading(eye, b.eye) : this.facing(a);
        const lean = clamp((Math.sin(fy) * right[0] + Math.cos(fy) * right[2]) * 1.8, -1, 1) * span * across * (kind === 'extreme' ? 0.04 : 0.08);
        look = along(look, right, lean); pos = along(pos, right, lean);
      }
    } else {
      const [d, drop, f, ang] = FRAMING[kind] || FRAMING.medium;
      let dd = d * hs * (o.zoom ?? 1), dr = drop * hs;
      if (quad && !a.info?.neck && /close|medium|low/.test(kind)) { dd *= 1.2; dr -= hs * 0.3; }
      const giant = !!a.info?.neck;
      if (!giant && (kind === 'medium' || kind === 'low')) { const cap = Math.max(a.h * a.size * (kind === 'low' ? 1.4 : 1.25), hs * (kind === 'low' ? 5.4 : 4.8)) * (o.zoom ?? 1); if (dd > cap) { dr *= (cap / dd) ** 1.5; dd = cap; } }
      if (kind === 'full' || kind === 'wide') { const body = a.h * a.size; dd = (giant ? body * (kind === 'full' ? 2.6 : 4) : Math.max(dd * 0.8, body * (kind === 'full' ? 2.1 : 4.2))) * (o.zoom ?? 1); dr = Math.max(0, (eye[1] - a.pos[1]) - body * (kind === 'full' ? 0.52 : 0.6)); }
      look = [eye[0], eye[1] - dr, eye[2]]; fov = f;
      if (giant) look = offset(a.pos, a.yaw, 0, a.h * a.size * 0.45, a.h * a.size * 0.3);
      if (quad && !a.info.neck) { const back = (kind === 'full' || kind === 'wide' ? 0.8 : kind === 'medium' ? 0.3 : 0.1) * (a.info.eye[1] * a.k * a.size); look = offset(look, a.yaw, 0, 0, -back); }
      let an = o.angle ?? ang * side;
      if (b && o.angle === undefined) {
        // Swing out far enough that the partner stays out of the frame.
        const L = Math.max(0.3, flat(eye, b.pos)), clear = Math.atan2(b.r * b.size + 0.15, L) + Math.atan(Math.tan(f / 114.6) * 1.5);
        if (giant) an = side * 0.85; else if (dd > L - b.r * 1.5) an = side * clamp(Math.max(ang, clear), ang, 1.25);
      }
      pos = offset(look, yaw + an, 0, kind === 'low' ? -dd * 0.35 : kind === 'high' ? dd * 0.5 : hs * 0.1, dd);
      if (giant) pos[1] = Math.max(pos[1], a.pos[1] + hs * 0.6);
    }
    return this.judge(a, b, kind, pos, look, fov, o);
  }
  // Shots with a giant: her head fills the frame, and a small partner shares it from over their shoulder or beside hers.
  giant(a, b, kind, side, o) {
    const big = a.info?.neck ? a : b, small = big === a ? b : a, M = big.muzzle, k = M.k, z = o.zoom ?? 1;
    if (small?.mount?.on === big) return null;
    const se = small?.eye, near = small && dist(se, M.at) < 16 * Math.max(0.6, k);
    if (big !== a && !near) return null;
    const face = near ? heading(M.at, se) : Math.atan2(M.dir[0], M.dir[2]);   // from the giant toward the partner
    const asp = Math.min(1.9, this.g.aspect || 1.78), floor = (near ? Math.min(small.pos[1], big.pos[1]) : big.pos[1]);
    const fitD = (w, h, fov) => { const t = Math.tan(viewFov(fov, asp) / 114.6); return Math.max(h / (2 * t), w / (2 * t * asp)); };
    let pos, look, fov = 36, out = kind;
    const place = (c, yaw, d, up) => { const p = offset(c, yaw, 0, up, d); p[1] = Math.max(p[1], floor + 0.4); return p; };
    if (near && (kind === 'two' || kind === 'over' || kind === 'full' || kind === 'wide')) {
      const sh = small.h * small.size, gap = flat(se, M.at);
      if ((kind === 'over' && big === a) || (kind === 'two' && o.angle === undefined && gap > 2.5 * k && big !== a)) {
        // Low behind the small one, looking up into the giant's face.
        // Step back until the lens holds everything from the small one's knees to the giant's horns.
        const low = [small.pos[0], small.pos[1] + sh * 0.2, small.pos[2]], high = [M.back[0], Math.max(M.at[1], M.back[1]) + 1.9 * k, M.back[2]];
        let back = Math.max(2.4, sh * 2.4) * z;
        for (let i = 0; i < 8; i++, back *= 1.15) {
          pos = place(se, face + (o.angle ?? 0.5 * side), back, -sh * 0.1);
          const el = q => Math.atan2(q[1] - pos[1], flat(q, pos)), e0 = el(low), e1 = Math.max(el(high), el(M.at) + 0.15), mid = (e0 + e1) / 2;
          const u = unit(mix3(unit(sub(low, pos)), unit(sub(M.at, pos)), 0.55)), yaw = Math.atan2(u[0], u[2]);
          look = along(pos, [Math.sin(yaw) * Math.cos(mid), Math.sin(mid), Math.cos(yaw) * Math.cos(mid)], dist(pos, M.at));
          const sep = Math.abs(angle(heading(pos, low) - heading(pos, M.at)));
          fov = Math.max((e1 - e0) * 57.3 * 1.12, 2 * Math.atan(Math.tan(Math.min(1.3, sep / 2 + 0.25)) / asp) * 57.3);
          if (fov <= 60) break;
        }
        fov = clamp(fov, 44, 68); out = 'two';
      } else {
        // Three-quarter profile of both heads.
        fov = 40; const c = mix3(se, M.at, 0.5), top = Math.max(M.at[1] + 1.5 * k, se[1] + 0.5), bot = Math.min(small.pos[1], M.at[1] - 1.3 * k);
        look = [c[0], (top + bot) / 2, c[2]];
        const wide = kind === 'wide' ? 2 : kind === 'full' ? 1.4 : 1;
        const d = fitD((gap + 3.6 * k) * 1.05, (top - bot) * 1.2, fov) * z * wide;
        pos = place(look, face + (o.angle ?? 1.15 * side), d, d * 0.02); out = 'two';
      }
    } else if (big === a) {
      const [w, h, f, an] = { extreme: [2.6, 2.2, 30, 0.35], close: [4.8, 4, 32, 0.55], medium: [6.5, 5.5, 36, 0.6], low: [7, 6, 42, 0.55], high: [8, 7, 42, 0.6] }[kind] || [6.5, 5.5, 36, 0.6];
      fov = f; look = [M.at[0], M.at[1] - (kind === 'medium' || kind === 'low' ? 0.4 : 0.1) * k, M.at[2]];
      const d = fitD(w * k, h * k, fov) * z, yaw = face + (o.angle ?? an * side);
      pos = place(look, yaw, d, kind === 'low' ? -d * 0.4 : kind === 'high' ? d * 0.5 : -d * 0.05);
    } else {
      // The small one, seen from beside the giant's jaw and a little above.
      const hs = Math.max(0.05, small.headSize), [d0, drop, f] = FRAMING[kind] || FRAMING.medium;
      const d = Math.min(d0, 8) * hs * 0.9 * z; fov = Math.max(f, 32);
      look = [se[0], se[1] - Math.min(drop, 1.5) * hs, se[2]];
      const yaw = face + Math.PI + (o.angle ?? 0.6 * side);
      pos = place(look, yaw, d, d * 0.22);
      if (dist(pos, M.tip) < 1.6 * k) pos = place(look, face + Math.PI + 1.15 * side, d, d * 0.2);
    }
    const R = this.judge(a, small && big === a ? null : b, out, pos, look, fov, o);
    if (big === a && small) { const q = toSegment(small.pos[0], small.pos[2], look, pos); if (out !== 'two' && q.t > 0.2 && q.d < small.r + 0.4) R.cost += 0.5; }
    return R;
  }
  judge(a, b, kind, pos, look, fov, o) {
    const hs = Math.max(0.05, a.headSize); let cost = 0;
    if (!o.noclip) {
      const dir = sub(pos, look), l = Math.hypot(...dir) || 1, hit = this.g.world.ray(look, unit(dir), l, true);
      if (hit) cost += 1.5 * (1 - hit.t / l) + 0.1;
      const W = this.g.world, eye = a.eye;
      if (W.veiled) { cost += W.veiled(eye, pos) * 0.8; if (b && kind === 'two') cost += W.veiled(b.eye, pos) * 0.5; }
      // Both faces of a two-shot should be seen.
      if (b && kind === 'two' && !hit && !W.clear(pos, b.eye, true) && !W.clear(b.eye, pos, true)) cost += 0.6;
      for (const c of this.g.actors.values()) {
        if (c === a || !c.visible || c.mount?.on === a || a.mount?.on === c || (c === b && (kind === 'two' || kind === 'over'))) continue;
        const rad = c.r * c.size;
        if (c === b) {
          // The partner shouldn't crowd the edge of a single.
          const fw = unit([-dir[0], 0, -dir[2]]), tan = Math.tan(fov / 114.6) * Math.min(1.8, this.g.aspect || 1.78); let worst = 0;
          for (const [p, rr] of [[c.pos, rad * 1.2], [c.eye, Math.max(c.headSize, rad * 0.8)]]) {
            const v = sub(p, pos), z = v[0] * fw[0] + v[2] * fw[2], x = Math.abs(v[0] * fw[2] - v[2] * fw[0]), half = tan * Math.max(z, 0);
            if (z > 0 && z < l + rr && x - rr < half) worst = Math.max(worst, (0.3 + 0.7 * clamp((half - (x - rr)) / (rr + half * 0.5))) * (z < rr ? 0.6 : 1));
          }
          cost += worst; continue;
        }
        const r = toSegment(c.pos[0], c.pos[2], look, pos);
        if (r.t > 0.05) {
          const y = mix(look[1], pos[1], r.t), reachR = rad + hs * 0.4;
          if (r.d < reachR && y > c.pos[1] && y < c.pos[1] + c.h * c.size) { cost += 1 - r.d / reachR * 0.6; continue; }
        }
        // A bystander looming in the foreground.
        if (rad > 0.15 && rad < 2.5) {
          const fw = unit([-dir[0], 0, -dir[2]]), v = sub(c.pos, pos), z = v[0] * fw[0] + v[2] * fw[2];
          if (z > -rad && z < l * 0.6) {
            const half = Math.tan(fov / 114.6) * Math.min(1.8, this.g.aspect || 1.78) * Math.max(z, 0.1), x = Math.abs(v[0] * fw[2] - v[2] * fw[0]);
            const y = pos[1] - dir[1] * clamp(z / l), ch = c.h * c.size;
            if (x - rad < half * 0.85 && y > c.pos[1] - half * 0.4 && y < c.pos[1] + ch + half * 0.4) cost += 0.3 + 0.5 * clamp((half - (x - rad)) / (half + rad));
          }
        }
      }
    }
    return { pos, look, fov, cost, kind };
  }
  // How much bystanders block or crowd a view, 0..1. `mine(c)` names those who belong in it.
  crowd(pos, look, fov, mine) {
    const dir = sub(look, pos), l = Math.hypot(dir[0], dir[2]); if (l < 0.1) return 0;
    const fx = dir[0] / l, fz = dir[2] / l, tan = Math.tan(fov / 114.6) * Math.min(1.8, this.g.aspect || 1.78); let worst = 0;
    for (const c of this.g.actors.values()) {
      if (!c.visible || c.h * c.size < 0.5 || c.info.neck || c.mount || mine(c)) continue;
      const rad = c.r * c.size, long = c.info.build === 'quad' ? c.info.eye[1] * c.k * c.size : 0;
      for (const s of long ? [-0.8, 0, 0.9] : [0]) {
        const x0 = c.pos[0] + Math.sin(c.yaw) * long * s - pos[0], z0 = c.pos[2] + Math.cos(c.yaw) * long * s - pos[2], z = x0 * fx + z0 * fz;
        if (Math.hypot(x0, z0) < rad + 0.5 && pos[1] < c.pos[1] + c.h * c.size + 0.3 && pos[1] > c.pos[1] - 0.5) return 1;
        if (z < -rad || z > l - rad * 0.5) continue;
        const x = Math.abs(x0 * fz - z0 * fx), half = tan * Math.max(z, 0.1), y = pos[1] + dir[1] * clamp(z / l), ch = c.h * c.size;
        if (y < c.pos[1] - half * 0.4 || y > c.pos[1] + ch + half * 0.4) continue;
        if (x < rad + 0.15) return 1;
        if (z < l * 0.7 && x - rad < half * 0.85) worst = Math.max(worst, 0.35 + 0.5 * clamp((half - (x - rad)) / (half + rad)));
      }
    }
    return worst;
  }
  // Fit several subjects (actors or points) into one clear shot, trying angles round `yaw` (from the subjects toward the lens).
  // { yaw, spread, fov, zoom, lift, blend, dur, push, body } Returns the shot's promise.
  cover(list, o = {}) {
    const V = this.fit(list, o); if (!V) return Promise.resolve(false);
    const who = list.map(t => this.g.spot(t).actor).filter(Boolean);
    const up = tallLift(this.g); if (up) V.look = [V.look[0], V.look[1] - up * 0.8 * Math.tan(viewFov(V.fov, this.g.aspect) / 114.6) * dist(V.pos, V.look), V.look[2]];
    return this.shot({ from: V.pos, at: V.look, fov: V.fov, blend: o.blend, dur: o.dur, to: o.push ? { from: mix3(V.pos, V.look, o.push) } : undefined, on: who.length ? who : undefined, light: o.light, subject: o.subject, kind: 'cover', blur: o.blur ?? 0.3 });
  }
  fit(list, o = {}) {
    const g = this.g, W = g.world, S = list.filter(t => t != null).map(t => { const s = g.spot(t), a = s.actor;
      if (!a) { const r = o.r ?? 0.4; return { e: [...s.pos], w: r, top: s.pos[1] + r, bot: s.pos[1] - r }; }
      const e = a.eye, hs = Math.max(0.08, a.headSize); return { a, e, w: Math.max(hs * 1.3, Math.min(a.r * a.size, hs * 2.5)), top: e[1] + hs * 1.2, bot: Math.max(a.pos[1], e[1] - hs * (o.body ?? 3)) }; });
    if (!S.length) return null;
    const first = S.find(s => s.a)?.a, yaw0 = o.yaw ?? (first ? first.yaw + 0.6 : heading(S[0].e, this.pos));
    const fov = o.fov ?? 40, asp = g.aspect || 1.78, t = Math.tan(viewFov(fov, asp) / 114.6);
    let best = null;
    for (const k of o.tries || [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, 3.14]) {
      const yaw = yaw0 + k, f = [Math.sin(yaw), 0, Math.cos(yaw)], r = [f[2], 0, -f[0]];
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = -1e9, bot = 1e9;
      for (const s of S) { const x = s.e[0] * r[0] + s.e[2] * r[2], z = s.e[0] * f[0] + s.e[2] * f[2]; x0 = Math.min(x0, x - s.w); x1 = Math.max(x1, x + s.w); z0 = Math.min(z0, z); z1 = Math.max(z1, z); top = Math.max(top, s.top); bot = Math.min(bot, s.bot); }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, look = [r[0] * cx + f[0] * cz, (top + bot) / 2, r[2] * cx + f[2] * cz];
      const d = Math.max(0.8, (x1 - x0) * 1.15 / (2 * t * asp), (top - bot) * 1.25 / (2 * t)) * (o.zoom ?? 1) + (z1 - z0) / 2;
      let pos = along(look, f, d), fv = fov, cost = Math.abs(k) * 0.15; pos[1] += (o.lift ?? 0.12) * d;
      const dir = unit(sub(pos, look)), l = dist(pos, look), hit = W.ray(look, dir, l + 0.2, true);
      if (hit) { const nd = Math.max(0.4, hit.t - 0.25); pos = along(look, dir, nd); fv = clamp(2 * Math.atan(Math.tan(fov / 114.6) * l / nd) * 57.3, fov, 68); cost += 0.3 + 2.5 * (1 - nd / l); }
      const gy = W.base(pos[0], pos[2]); if (gy !== null && pos[1] < gy + 0.3) pos[1] = gy + 0.3;
      for (const s of S) { if (!W.clear(s.e, pos, true)) cost += 0.8; cost += (W.veiled?.(s.e, pos) || 0) * 0.6; }
      cost += this.crowd(pos, look, fv, c => S.some(s => s.a === c || s.a?.mount?.on === c || c.mount?.on === s.a && s.a)) * 0.9;
      if (!best || cost < best.cost) best = { pos, look, fov: fv, cost };
      if (cost < 0.25) break;
    }
    return best;
  }
  // Circle a subject. Angles relative to its facing.
  orbit(who, o = {}) {
    this.finish(); this.dress(o, 'orbit'); const s0 = this.g.spot(who), base = o.abs ? 0 : s0.yaw || 0, h = s0.actor?.h || 1.8;
    const s = this.shotNow = { kind: 'orbit', on: s0.actor || s0, t: 0, dur: o.dur ?? 4, ease: ease(o.ease || 'inOut'), a0: base + (o.from ?? 0), a1: base + (o.to ?? Math.PI), r0: o.radius ?? h * 2.2, r1: o.radiusTo ?? o.radius ?? h * 2.2, h0: o.height ?? h * 0.8, h1: o.heightTo ?? o.height ?? h * 0.8, up: o.up ?? h * 0.6, f0: o.fov ?? 45, f1: o.fovTo ?? o.fov ?? 45 };
    this.mode = 'shot'; this.driver = null; this.blur = o.blur ?? 0.3; this.cut(o.blend);
    return this.begin(s);
  }
  // fn(cam, dt) writes cam.pos, cam.look, cam.fov.
  drive(fn, o = {}) { this.finish(); this.dress(o, 'drive'); this.mode = 'drive'; this.driver = fn; this.blur = o.blur ?? 0; this.cut(o.blend); this.update(0, 0); return this; }
  // Depth along the view axis of whoever the shot is about.
  subject(s, pos, look, fov) {
    const f = unit(sub(look, pos)), depth = p => (p[0] - pos[0]) * f[0] + (p[1] - pos[1]) * f[1] + (p[2] - pos[2]) * f[2];
    if (s.on) { const L = [].concat(s.on).filter(a => !a.gone); if (!L.length) return 0; const d = L.reduce((n, a) => n + depth(a.eye || a.pos || a), 0) / L.length; return d > 0.05 ? d : 0; }
    const g = this.g, reach = Math.tan(fov / 114.6) * 0.9, far = dist(pos, look); let best = 0, bs = Infinity;
    for (const a of g.actors.values()) {
      if (!a.visible) continue;
      const e = a.eye, d = depth(e); if (d < 0.3 || d > Math.max(far * 1.6, far + 4)) continue;
      const off = Math.sqrt(Math.max(0, dist(e, pos) ** 2 - d * d)) / (d * reach); if (off > 1) continue;
      const k = off + Math.abs(d - far) / far - (a.line ? 0.8 : 0) - (a === g.player ? 0.4 : 0); if (k < bs) { bs = k; best = d; }
    }
    return best;
  }
  centre(who) { const c = [0, 0, 0]; for (const w of who) { const e = w.eye; for (let i = 0; i < 3; i++) c[i] += e[i] / who.length; } return c; }
  // Where a head sits in the frame: 0 centre, 1 at the edge.
  spread(w, pos, look, fov, pad = 0) {
    const f = unit(sub(look, pos)), r = unit([-f[2], 0, f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const asp = this.g.aspect || 1.78, t = Math.tan(viewFov(fov, asp) / 114.6), d = sub(w.eye, pos), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
    if (z < 0.05) return 9;
    const m = w.headSize * pad;
    return Math.max((Math.abs(d[0] * r[0] + d[2] * r[2]) + Math.max(m, pad ? Math.min(w.r * w.size, w.headSize * 2) * pad * 1.6 : 0)) / (z * t * asp), (Math.abs(d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) + m * 0.8) / (z * t));
  }
  need(who, pos, look, fov) { let n = 0; for (const w of who) n = Math.max(n, this.spread(w, pos, look, fov, 0.7)); return n; }
  // Follow subjects that wander toward the edge, and open the lens a little when they don't fit.
  hold(s, pos, look, fov, rdt) {
    const who = s.who.filter(w => !w.gone && w.visible); if (who.length < s.who.length) return [pos, look, fov];
    const moved = sub(this.centre(who), s.home), far = Math.hypot(...moved), L = dist(pos, look);
    if (far > 0.05 && far < Math.max(6, L * 1.5)) {
      const now = this.need(who, pos, look, fov), k = clamp((now - Math.max(0.75, s.fit)) / 0.4);
      s.want = Math.max(s.want || 0, k);
      s.pan = follow3(s.pan, moved.map(v => v * s.want), TUNE.keepInFrameRate, rdt);
    }
    const at = [look[0] + s.pan[0], look[1] + s.pan[1], look[2] + s.pan[2]];
    // Give ground when they come toward the lens.
    const gap = dist(pos, at);
    if (gap < L * 0.7) { const back = along(at, unit(sub(pos, look)), L * 0.7); if (this.g.world.clear(at, back, true)) pos = mix3(pos, back, clamp((L * 0.7 - gap) / (L * 0.3))); }
    const n = this.need(who, pos, at, fov), wide = clamp(n / ((who.length > 1 ? 0.95 : 1.15) + (s.slack || 0)), 1, who.length > 1 ? 1.45 : 1.2);
    s.wide = s.t <= rdt + 1e-6 ? wide : follow(s.wide, wide, 3, rdt);
    return [pos, at, s.wide > 1.001 ? Math.min(Math.max(fov, 70), 2 * Math.atan(Math.tan(fov / 114.6) * s.wide) * 57.3) : fov];
  }
  kick(v) { this.trauma = clamp(this.trauma + v); }

  update(dt, rdt = dt) {
    const g = this.g; let { pos, look, fov, roll } = this;
    if (this.mode === 'follow') {
      const a = this.target || g.player, W = a && this.stroll.update(rdt);
      if (W) { ({ pos, look, fov } = W.view); roll = 0; }
      else if (a) {
        const o = this.opts, inp = g.input, h = a.h * a.size, k = clamp(h / 1.8, 0.25, 6);
        if (inp.lookX || inp.lookY) this.idle = 0; else this.idle += rdt;
        this.yaw -= inp.lookX; this.pitch = clamp(this.pitch - inp.lookY, TUNE.camPitchMin, TUNE.camPitchMax);
        const W = o.watch && !o.watch.gone && o.watch.visible && o.watch !== a && !this.group ? o.watch : null;
        let tilt = 0, widen = 0;
        if (W) {
          if (o.watchSide === undefined && (this.watchT = (this.watchT || 0) - rdt) <= 0) {
            // Keep to whichever side has room for the lens.
            this.watchT = 0.5; const h0 = heading(a.pos, W.pos), piv = [a.pos[0], a.pos[1] + h * TUNE.camHeightFrac, a.pos[2]], len = o.watchDist ?? (o.dist ?? TUNE.camDistM * Math.pow(k, 0.8)) * TUNE.watchBackMul;
            const room = sd => { const y = h0 + sd * TUNE.watchSideRad, b = [-Math.sin(y), 0.15, -Math.cos(y)], hit = g.world.ray(piv, b, len, true); return (hit ? hit.t / len : 1) - (g.world.veiled?.(piv, along(piv, b, len)) || 0) * 0.6; };
            const now = this.watchSd || 1, here = room(now); if (here < 0.7 && room(-now) > here + 0.35) this.watchSd = -now;
          }
          const to = heading(a.pos, W.pos) + (o.watchSide ?? this.watchSd ?? 1) * TUNE.watchSideRad;
          if (!this.pivot) this.yaw = to; else if (this.idle > 1 || g.auto) this.yaw = followAngle(this.yaw, to, TUNE.watchTurnRate, rdt);
        }
        if (o.fixedYaw !== undefined) this.yaw = followAngle(this.yaw, o.fixedYaw, 4, rdt);
        else if (!W && this.idle > TUNE.camAutoTurnDelaySec && a.speed > 1 && inp.y > 0.3 && o.autoTurn !== false) this.yaw = followAngle(this.yaw, a.yaw, TUNE.camAutoTurnRate * 0.6, rdt);
        let want = [a.pos[0], a.pos[1] + (o.height ?? h * TUNE.camHeightFrac), a.pos[2]], far = o.dist ?? TUNE.camDistM * Math.pow(k, 0.8) * (a.info.build === 'ogre' ? 1.15 : 1);
        // In a brawl the camera comes down and frames the pair trading blows.
        const fighting = this.group ? 1 : 0; this.brawling = !this.pivot ? fighting : follow(this.brawling, fighting, TUNE.fightEaseRate, rdt);
        const bw = this.brawling; let lens = o.fov ?? TUNE.camFovDeg;
        if (bw > 0.005) ({ want, far, fov: lens } = this.ring.frame(a, want, far, k, rdt));
        if (W) far = o.watchDist ?? far * (W.info.neck ? TUNE.watchBackMul : TUNE.watchSmallBackMul);
        // Lean toward whoever is talking with the hero, and step aside when the hero hides them.
        const sp = g.line?.by && g.line.by !== a ? g.line.by : g.line?.by === a ? a.glance : null;
        if (TUNE.talkLean && sp && !W && !this.group && !sp.gone && sp.visible && !sp.mount && !sp.info.neck && flat(sp.pos, a.pos) < 10) { this.pal = sp; this.palT = 1.5; } else this.palT = (this.palT || 0) - rdt;
        const pal = this.palT > 0 && this.pal && !this.pal.gone && !this.group ? this.pal : null;
        this.lean = !this.pivot ? 0 : follow(this.lean || 0, pal ? 1 : 0, 2, rdt);
        if (this.pal && this.lean > 0.01 && !this.pal.gone) {
          const q = this.pal.pos, sp2 = flat(q, a.pos), w = TUNE.talkLean * this.lean;
          want = [mix(want[0], q[0], w), want[1], mix(want[2], q[2], w)];
          if (pal && this.idle > 2 && o.fixedYaw === undefined && o.autoTurn !== false && sp2 > 1) {
            const off = angle(heading(a.pos, q) - this.yaw);
            if (Math.abs(off) < 0.5) this.yaw -= (off >= 0 ? 1 : -1) * (0.5 - Math.abs(off)) * Math.min(1, 1.5 * rdt) * (a.speed < 0.5 ? 1 : 0.3);
          }
        }
        this.far = !rdt || this.farNow === undefined || !this.pivot ? far : follow(this.farNow, far, 3, rdt); this.farNow = this.far;
        this.pivot = !this.pivot || !rdt || dist(this.pivot, want) > 10 * k ? want : [follow(this.pivot[0], want[0], 20, rdt), follow(this.pivot[1], want[1], TUNE.camFollowRate * 0.6, rdt), follow(this.pivot[2], want[2], 20, rdt)];
        const pitch = clamp(this.pitch - TUNE.fightPitchRad * bw, TUNE.camPitchMin, TUNE.camPitchMax), cp = Math.cos(pitch), f = [Math.sin(this.yaw) * cp, Math.sin(pitch), Math.cos(this.yaw) * cp];
        let piv = this.pivot; const sh = (o.shoulder ?? mix(TUNE.camShoulderM, TUNE.fightShoulderM, bw)) * k;
        if (sh) { const r = [-Math.cos(this.yaw) * Math.sign(sh), 0, Math.sin(this.yaw) * Math.sign(sh)], hit = g.world.ray(piv, r, Math.abs(sh) + 0.2, true); piv = along(piv, r, hit ? Math.max(0, hit.t - 0.2) : Math.abs(sh)); }
        const back = f.map(v => -v), hit = g.world.ray(piv, back, this.far + 0.3, true), d = hit ? Math.max(0.4 * k, hit.t - 0.3) : this.far;
        this.cur = !rdt || this.cur === undefined || d < this.cur ? d : follow(this.cur, d, 4, rdt);
        pos = along(piv, back, this.cur); look = along(pos, f, 10); roll = 0;
        let tf = lens + (this.fovKick || 0);
        if (W) {
          // Tilt up and open the lens until both fit.
          const el = q => Math.atan2(q[1] - pos[1], flat(q, pos)), e = W.info.neck ? W.muzzle.at : W.eye, top = el([e[0], e[1] + W.headSize * 0.6, e[2]]), bot = el(a.pos);
          const mid = mix(bot, top, TUNE.watchBias), half = Math.max(top - mid, mid - bot);
          tilt = clamp(mid - pitch, -0.1, 0.4); widen = clamp(half * 114.6 * 1.15, tf, Math.max(tf, TUNE.watchFovMaxDeg)) - tf;
        }
        tf += widen; tilt -= Math.atan(tallLift(g) * Math.tan(viewFov(tf, g.aspect) / 114.6));
        this.tilt = !rdt ? tilt : follow(this.tilt, tilt, 3, rdt);
        if (Math.abs(this.tilt) > 1e-3) { const q = pitch + this.tilt, cq = Math.cos(q); look = along(pos, [Math.sin(this.yaw) * cq, Math.sin(q), Math.cos(this.yaw) * cq], 10); } fov = rdt ? follow(this.fov, tf, 6, rdt) : tf; this.focus = this.cur;
      }
    } else if (this.mode === 'shot' && this.shotNow) {
      const s = this.shotNow; s.t += rdt; const u = s.dur ? s.ease(clamp(s.t / s.dur)) : 1;
      if (s.kind === 'orbit') { const c = s.on.pos, an = mix(s.a0, s.a1, u), r = mix(s.r0, s.r1, u); pos = [c[0] + Math.sin(an) * r, c[1] + mix(s.h0, s.h1, u), c[2] + Math.cos(an) * r]; look = [c[0], c[1] + s.up, c[2]]; fov = mix(s.f0, s.f1, u); roll = 0; }
      else {
        pos = s.path ? spline(s.path, u) : mix3(s.a.pos, s.b.pos, u); look = mix3(s.a.look, s.b.look, u); fov = mix(s.a.fov, s.b.fov, u); roll = mix(s.a.roll, s.b.roll, u);
        if (s.ride && s.rel) pos = s.ride.at(...s.rel);
        if (s.track) { const p = this.point(s.track); look = s.sm = s.sm && rdt ? follow3(s.sm, p, 7, rdt) : p; }
        else if (s.who) [pos, look, fov] = this.hold(s, pos, look, fov, rdt);
      }
      this.focus = s.focus ?? dist(pos, look);
      if (s.on || s.auto) { const f = this.subject(s, pos, look, fov); if (f) this.focus = f; }
      if (s.done && s.t >= s.dur) { const d = s.done; s.done = null; d(true); }
    } else if (this.mode === 'drive' && this.driver) { this.driver(this, dt, rdt); ({ pos, look, fov, roll } = this); this.focus = dist(pos, look); }
    const B = this.blendNow;
    if (B) {
      B.t += rdt; const u = EASE.smooth(clamp(B.t / B.dur)), l = dist(pos, look);
      look = mix3(along(B.from.pos, unit(sub(B.from.look, B.from.pos)), l), look, u); pos = mix3(B.from.pos, pos, u); fov = mix(B.from.fov, fov, u); roll = mix(B.from.roll, roll, u);
      if (B.t >= B.dur) this.blendNow = null;
    }
    Object.assign(this, { pos, look, fov, roll });
    this.trauma = Math.max(0, this.trauma - TUNE.shakeDecayPerSec * rdt);
    const q = this.trauma ** 2, t = g.clock, w = this.sway * 0.012;
    this.shake = [Math.sin(t * 41) * q * TUNE.shakeMaxM + Math.sin(t * 0.8) * w, Math.sin(t * 47 + 1) * q * TUNE.shakeMaxM + Math.sin(t * 1.1 + 2) * w, Math.sin(t * 33 + 2) * q * TUNE.shakeMaxRad];
  }
}

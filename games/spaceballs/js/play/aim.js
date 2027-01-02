// Gunnery from a fixed view: hit targets, or miss them on purpose. See README.md.
import { clamp, damp, lerp, vadd, vsub, vnorm, vdist, vcross, v3 } from '../core/util.js';
import { FEEL, SWITCH, hpBar, activity, done, lose, fire, temp, dressed, sweep, say, has, cue, later, win, isTouch, shapeStick, streakRate, quip, crowd, hint, flub, sdist, stop, mood, strike, gate, refuse } from './util.js';

const A = FEEL.aim;

const STYLES = {
  gun: { fx: 'laser', sfx: 'laser', color: 0xff4030, travel: A.travelS },
  cannon: { fx: 'laser', sfx: 'laserBig', color: 0x60ff70, travel: 0.2, gap: 0.55, big: 2 },
  scope: { sfx: 'cork', color: 0xd02050, travel: A.lobS, lob: 'jam', impact: 'splat', boom: 'splat', gap: 0.8, hitSfx: 'splat', overlay: 'scope' },
  zap: { fx: 'zap', sfx: 'zap', color: 0x40ff60, travel: 0, act: 'groin' },
  gold: { fx: 'zapGold', sfx: 'zap', color: 0xffc040, travel: 0 },
  toss: { sfx: 'whoosh', color: 0xd02050, travel: 0.4, lob: 'jam', impact: 'splat', boom: 'splat', hitSfx: 'splat' },
  pie: { sfx: 'whoosh', color: 0xfff0d0, travel: 0.45, lob: 'pie', impact: 'foam', boom: 'splat', gap: 0.5, hitSfx: 'splat' },
};
const PRESETS = {
  warning: { style: 'cannon', miss: true, need: 4 },
  jam: { style: 'scope', lock: 1.0, single: true, wobble: 0.03 },
  schwartz: { style: 'zap', single: true },
};
const WIDE = ['That one hit a passing moon.', 'Somewhere, a satellite is offended.', 'Bold choice of target.', 'The void felt that.'];
const OOPS = ['That was the ship. The actual ship.', 'Insurance will hear of this.'];
const NEARQ = ['Perfectly menacing.', 'Across the nose. Textbook.', 'A warning with style.'];

export const aim = activity({
  id: 'aim', buttons: { a: 'Fire' }, stick: true, aim: true, hint: 'Aim and fire.', presets: PRESETS,
  init(g, s, o) {
    s.style = o.style || (o.fx === 'zap' ? 'zap' : o.fx === 'zapGold' ? 'gold' : o.fx === 'splat' ? 'toss' : o.miss || o.sfx === 'laserBig' ? 'cannon' : 'gun');
    s.S = STYLES[s.style] || STYLES.gun;
    Object.assign(s, { cx: 0, cy: 0, rx: 0, ry: 0, cool: 0, got: 0, shots: 0, list: [], lobs: [], oops: 0, streak: 0, lockK: 0, kick: 0, needed: 0, pend: 0, idleFire: 0 });
    if (o.cam) g.cam.shot(o.cam);
    const add = s.add = t => {
      if (Array.isArray(t)) t = { at: t };
      const spec = t.isActor || t.isProp || typeof t === 'string' ? { thing: g.thing(t) } : t;
      let th;
      if (spec.thing) th = g.thing(spec.thing);
      else if (!spec.model && !spec.shape && !spec.item && !spec.build) th = dressed(g, s, o.miss ? 'beacon' : spec.look || o.look || 'target', { size: [1, 1, 1], color: 0xff5030, ...spec });
      else th = temp(g, s, 'tgt', { shape: spec.model ? undefined : 'orb', size: [1, 1, 1], color: 0xff5030, ...spec });
      const it = { th, spec, hp: spec.hp || o.hp || 1, x: th.x, y: th.y, z: th.z, ph: g.rand() * 6, born: s.t, flinch: 0, own: !spec.thing };
      it.max = it.hp; s.needed += it.hp; s.list.push(it); th.data && (th.data.it = it); return it;
    };
    (o.targets || []).forEach(add); s.need = o.need || s.list.length; s.spawnT = 0;
    s.shooter = o.shooter ? g.thing(o.shooter, true) : o.from ? g.thing(o.from, true) : null;
    if (s.shooter && !s.shooter.isActor) s.shooter = null;
    s.scale = o.scale || 1;
    s.color = o.color ?? s.S.color;
    s.lockS = o.lock ? (o.lock === true ? A.lockS : o.lock) : 0;
    if (o.label || s.S.lob) g.activity.buttons = { a: o.label || 'Launch' };
    if (!o.hint) { if (o.miss) g.hint('Warning shots only! Fire close to the target without hitting it.', 6); else if (s.lockS) g.hint('Hold the sight on the target to lock on, then fire.', 6); }
    // how far away the action is
    const first = s.list[0]; s.depth = first ? vdist(g.cam.pos, this.pt(first)) : o.range || 80;
    if (o.fit !== false) this.fit(g, s);
    s.overlay = o.overlay ?? s.S.overlay ?? null;
  },
  pt: it => (it.th.isActor ? (it.spec.off ? it.th.rel(...it.spec.off) : it.spec.low ? v3(it.th.x, it.th.y + it.th.h * 0.48, it.th.z) : it.th.chest) : it.spec.off ? it.th.rel(...it.spec.off) : it.spec.mark ? it.th.mark(it.spec.mark) : it.th),

  // Keep every target reachable, whatever the shape of the screen.
  fit(g, s) {
    if (!s.list.length || g.cam.mode === 'drive') return;
    const C = g.cam, pts = [];
    for (const it of s.list) { const p = this.pt(it), m = it.spec.move || [0, 0, 0]; pts.push(v3(p.x, p.y, p.z)); if (it.spec.move) for (const k of [-1, 1]) pts.push(v3(p.x + m[0] * k, p.y + m[1] * k, p.z + m[2] * k)); }
    const worst = () => Math.max(...pts.map(p => { const c = C.project(p); return c.z <= 0 ? 9 : Math.max(Math.abs(c.x), Math.abs(c.y)); }));
    if (worst() <= 0.9) return;
    const pos = { ...C.pos }, at0 = { ...C.at }, fov0 = C.fov;
    const mid = pts.reduce((a, p) => vadd(a, p, 1 / pts.length), v3());
    const dist = vdist(pos, at0) || 10;
    let at = vadd(pos, vnorm(vsub(mid, pos)), dist), fov = fov0;
    C.at = at;
    const cap = g.aspect < 1.3 ? 100 / lerp(1.45, 1, clamp((g.aspect - 0.45) / 0.85, 0, 1)) : 90;
    for (let i = 0; i < 30 && worst() > A.fitMarginNdc && fov < cap; i++) { fov = Math.min(cap, fov + 3); C.fov = fov; }
    // still too wide: let the view pan after the cursor
    s.pan = worst() > 0.92 ? { pos, at, fov, base: vnorm(vsub(at, pos)), dist, x: 0, y: 0 } : null;
    C.at = at0; C.fov = fov0;
    s.cam0 = { pos, at: at0, fov: fov0, s: C.s, mode: C.mode };
    g.cam.drive((c, dt) => {
      c.pos = pos; c.fov = fov;
      if (!s.pan) { c.at = at; return; }
      const P = s.pan, f = P.base, r = vnorm(vcross(f, v3(0, 1, 0))), u = vcross(r, f);
      P.x = damp(P.x, P.x + (Math.abs(s.cx) > 0.5 ? (s.cx - Math.sign(s.cx) * 0.5) * 2.2 * dt : 0) + (P.pull || 0) * dt, 10, dt);
      P.x = clamp(P.x, -1.2, 1.2);
      c.at = vadd(pos, vnorm(vadd(vadd(f, r, P.x), u, P.y)), dist);
    }, 0.4);
  },

  radius(g, s, it, I) {
    const o = s.o;
    if (it.spec.r) return it.spec.r;
    if (o.miss) return (o.assist || A.oopsNdc) * (g.assist ? 0.8 : 1);
    let r = o.assist || A.assistNdc;
    if (SWITCH.aimAssist) r *= g.assist ? 1.5 : isTouch(I) ? A.touchAssistK : I.device === 'pad' ? A.padAssistK : I.pointer ? 0.85 : 1.15;
    return r;
  },
  // Distance on screen, in the units the original used.
  gapTo(g, c, x, y) { return Math.hypot((c.x - x) * g.aspect * 0.6, c.y - y); },

  move(g, s, dt, I) {
    const touch = isTouch(I);
    // on touch screens the whole picture is the trigger
    const stick = !(touch && s.o.touchStick !== true);
    if (g.activity.stick !== stick) g.activity.stick = stick;
    if (I.pointer && !I.x && !I.y) {
      if (touch || I.hit.a || s.fresh === undefined) { s.cx = I.ax; s.cy = I.ay; }
      else { s.cx = damp(s.cx, I.ax, A.pointerPerS, dt); s.cy = damp(s.cy, I.ay, A.pointerPerS, dt); }
      s.fresh = false; s.byStick = false;
    } else if (I.x || I.y) {
      s.byStick = true;
      let [x, y] = g.auto ? [I.x, I.y] : shapeStick(I.x, I.y, I.device === 'keys' ? 1 : A.stickCurve);
      let sp = A.stickNdcPerS;
      if (!g.auto && SWITCH.aimAssist && s.near && !s.o.miss && s.near.d < s.near.r * 1.3) sp *= A.frictionK;
      s.cx = clamp(s.cx + x * sp * dt / Math.max(0.6, g.aspect * 0.75), -0.95, 0.95); s.cy = clamp(s.cy + y * sp * 1.1 * dt, -0.9, 0.9);
    }
    if (s.byStick && !g.auto && SWITCH.aimAssist && s.near && !s.o.miss && s.near.d < s.near.r * 1.5) {
      const k = A.magnetPerS * (I.x || I.y ? 0.4 : 1) * (g.assist ? 1.5 : 1);
      s.cx = damp(s.cx, s.near.c.x, k, dt); s.cy = damp(s.cy, s.near.c.y, k, dt);
    }
    // the on-screen Fire button picks a target for touch players
    if (touch && !I.pointer && (I.hit.a || I.down.a || s.lockS) && s.near) {
      let tx = s.near.c.x, ty = s.near.c.y;
      if (s.o.miss) { const off = (A.sweetNdc * 0.85) / g.aspect; tx += tx > 0 ? -off : off; }
      if (I.hit.a && !s.lockS) { s.cx = tx; s.cy = ty; } else { s.cx = damp(s.cx, tx, 8, dt); s.cy = damp(s.cy, ty, 8, dt); }
    }
  },

  update(g, s, dt, I) {
    const o = s.o; s.cool -= dt; s.kick = damp(s.kick, 0, A.kickPerS, dt);
    if (o.spawn && (s.spawnT -= dt) <= 0 && s.list.filter(i => !i.done).length < (o.alive || 3) && s.got + s.pend < s.need) {
      s.spawnT = o.every || 1; const t = o.spawn(g, s); if (t) { const it = s.add(t); it.life = o.life || 5; it.spawned = true; }
    }
    this.move(g, s, dt, I);
    const wob = (o.wobble || 0) * (g.assist ? 0.5 : 1);
    const cx = s.rx = s.cx + Math.sin(s.t * 2.3) * wob, cy = s.ry = s.cy + Math.cos(s.t * 1.7) * wob;
    s.marks = [];
    let best = null, near = null;
    for (const it of s.list) {
      it.flinch = Math.max(0, it.flinch - dt * 3);
      if (it.done) continue;
      if (it.th.gone) { it.done = true; continue; }
      const sp = it.spec;
      if (sp.move) { const [ax, ay, az, f = 1] = sp.move, q = Math.sin(s.t * f + it.ph); it.th.x = it.x + ax * q; it.th.y = it.y + ay * Math.cos(s.t * f * 0.7 + it.ph); it.th.z = it.z + az * q; }
      if (sp.path) this.along(g, s, it, dt);
      sp.update?.(g, s, it, dt);
      if (it.life !== undefined && !it.doomed && (it.life -= dt * (g.assist ? 0.6 : 1) / g.diff.time) <= 0) { it.done = true; it.escaped = true; cue(s, 'escape', { at: { ...this.pt(it) } }); it.th.remove(); say(g, s, 'escape'); continue; }
      const p = this.pt(it), c = g.cam.project(p); it.c = c; it.w = p;
      if (c.z <= 0) { s.marks.push({ at: p, kind: o.miss ? 'ally' : 'foe', edge: true }); continue; }
      const friendly = o.miss || sp.avoid;
      s.marks.push({ at: p, kind: friendly ? 'ally' : 'target', edge: true });
      const d = this.gapTo(g, c, cx, cy), r = this.radius(g, s, it, I);
      it.r = r; it.sd = sdist(g, c.x, c.y, cx, cy);
      if (it.doomed) continue;
      const e = { it, d, p, c, r, sd: it.sd };
      if (d < r && (!best || d < best.d)) best = e;
      if (!sp.avoid && (!near || d < near.d)) near = e;
    }
    s.near = near; s.best = best;
    if (s.pan) { s.pan.pull = 0; if (near && Math.abs(near.c.x) > 0.85 && !s.list.some(i => !i.done && i.c && Math.abs(i.c.x) < 0.85)) s.pan.pull = Math.sign(near.c.x) * 1.2; }

    // lock on
    if (s.lockS) {
      const was = s.lockK >= 1;
      s.lockK = clamp(s.lockK + (best ? dt / s.lockS * (g.assist ? 1.5 : 1) : -dt * A.lockDecayPerS), 0, 1);
      if (best && !was && gate(s, 'lockTick', 0.15)) g.sfx('tick', { vol: 0.3, rate: 0.8 + s.lockK });
      if (!was && s.lockK >= 1) { g.sfx('accept', { vol: 0.6 }); say(g, s, 'lock'); cue(s, 'lock'); }
      if (s.lockK >= 1 && !best && near && (g.assist || isTouch(I))) best = near;
    }
    let zone = null;
    if (o.miss && near) { const outer = (o.near || A.nearNdc) * (g.assist ? 1.25 : 1); zone = best ? 'bad' : near.sd < outer ? (near.sd < A.sweetNdc * win(g) + 0.05 ? 'sweet' : 'near') : 'far'; }
    s.zone = zone;
    s.reticle = { x: cx, y: cy, lock: o.miss ? zone === 'bad' : !!best && (!s.lockS || s.lockK >= 1) };

    const single = o.single ?? false;
    const trig = I.hit.a || (!single && I.down.a && s.cool <= -(o.gap ? 0 : A.repeatS - A.gapS) && !(isTouch(I) && I.pointer && s.S.lob));
    if (trig && s.cool <= 0 && s.got + s.pend < s.need) {
      if (s.lockS && s.lockK < 1 && best) { refuse(g, s); flub(g, s, 'Wait for the lock before firing.'); if (!s.toldLock) { s.toldLock = 1; hint(g, s, 'Hold steady until the lock closes.', 2.5); } }
      else this.shoot(g, s, best, near, cx, cy);
    }
    this.fly(g, s, dt);
    if (s.shooter && !s.shooter.fixed && o.turn !== false && !['sit', 'drive'].includes(s.shooter.loop)) s.shooter.face(vadd(g.cam.pos, g.cam.ray(cx, cy), s.depth));

    s.count = `${s.got}/${s.need}`;
    s.bars = [];
    if (s.lockS) s.bars.push(hpBar(o.lockLabel || 'Lock', s.lockK, s.lockK >= 1 ? '#6dff7a' : '#60b0ff'));
    if (o.time) {
      const T = o.time * g.diff.time; s.bars.push(hpBar('Time', 1 - s.t / T, s.t / T > 0.75 ? '#ff5a4a' : '#ffb040'));
      if (T - s.t < 5 && gate(s, 'clock', 1)) g.sfx('tick', { vol: 0.5 });
      if (s.t > T && !s.pend) return lose(g, s, 'Cut! Too slow.', s.got / s.need * 0.5);
    }
    const left = s.list.some(i => !i.done);
    if (s.got >= s.need || (!o.spawn && !o.miss && !left && s.list.length && !s.pend)) {
      const k = o.miss ? 1 - s.oops * 0.15 - (s.wide || 0) * 0.05 : Math.min(s.needed || s.need, Math.max(s.need, s.hitsLanded || 0)) / Math.max(1, s.shots) + 0.2;
      return done(g, s, k, { t: s.style === 'toss' ? 0.3 : s.S.lob ? 1.2 : 0.7 });
    }
    if (!s.need && !o.spawn) return done(g, s, 1, { t: 0 });
  },

  along(g, s, it, dt) {
    const P = it.pts ||= it.spec.path.map(p => g.pos(p)); it.u = (it.u || 0) + dt / (it.spec.dur || 6);
    const u = it.spec.loop === false ? Math.min(1, it.u) : (it.u % 2 > 1 ? 2 - it.u % 2 : it.u % 2), f = u * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f));
    if (i < 0) return; const a = P[i], b = P[i + 1], k = f - i;
    it.th.x = lerp(a.x, b.x, k); it.th.y = lerp(a.y, b.y, k); it.th.z = lerp(a.z, b.z, k);
  },

  muzzle(g, s) {
    const o = s.o;
    if (o.from) { const t = g.thing(o.from, true); return t?.isActor ? t.rel(0.25, t.h * 0.72, 0.5) : g.cam.P(o.from); }
    if (s.shooter) return s.shooter.rel(0.25, s.shooter.h * 0.72, 0.5);
    s.side = -(s.side || 1);
    const d = clamp(s.depth * 0.04, 0.8, 20);
    return vadd(g.cam.pos, g.cam.ray(s.S.lob ? 0 : s.side * 0.5, -1.05), d * 2);
  },

  shoot(g, s, best, near, cx, cy) {
    const o = s.o, S = s.S;
    s.cool = o.gap || S.gap || A.gapS; s.shots++; s.kick = 1;
    const from = this.muzzle(g, s), ray = g.cam.ray(cx, cy);
    const depth = near ? vdist(g.cam.pos, near.p) : s.depth;
    let to = best ? { x: best.p.x, y: best.p.y, z: best.p.z } : vadd(g.cam.pos, ray, o.miss || near ? depth : o.range || 80);
    if (!best && g.set.floor !== null && !o.miss) { const far = vadd(g.cam.pos, ray, o.range || Math.max(80, depth * 1.5)); const f = g.world.cast(g.cam.pos, far, 'shot'); if (f < 1 && f > 0.02) to = vadd(g.cam.pos, ray, (o.range || Math.max(80, depth * 1.5)) * f); else if (ray.y < -0.01) { const t = (g.world.ground(g.cam.pos.x, g.cam.pos.z) - g.cam.pos.y) / ray.y; if (t > 0 && t < (o.range || 200)) to = vadd(g.cam.pos, ray, t); } }
    const lob = o.lob ?? (o.fx && o.fx !== 'splat' ? null : S.lob);
    const shot = { from, to, t: 0, T: o.travel ?? (lob ? S.travel || A.lobS : o.fx && o.fx !== 'laser' ? 0 : S.travel), it: best?.it, near: near?.it, zone: s.zone, lob, cx, cy, d: best?.d ?? 1, p: { ...from } };
    if (lob) { shot.T = Math.max(shot.T, 0.3); shot.prop = dressed(g, s, typeof lob === 'string' ? lob : 'jam', { at: from, size: [1, 1, 1] }); shot.prop.data.shot = shot; shot.size = clamp(depth * 0.025, 0.15, 30) * (o.lobScale || 1); }
    g.sfx(lob && o.sfx === 'splat' ? 'whoosh' : o.sfx || S.sfx, { vol: 0.8 });
    if (s.shooter) strike(s.shooter, o.shootAct || (S.fx?.startsWith('zap') ? 'cast' : 'shoot'), 0.03, { upper: true });
    if (!lob) {
      const fx = o.fx || S.fx || 'laser';
      if (fx === 'laser') { g.fx('muzzle', { at: from, color: s.color, scale: s.scale }); if (o.beam) g.fx('laser', { at: from, to, color: s.color, scale: s.scale }); }
      else g.fx(fx, { at: from, to, color: o.color, scale: s.scale });
      shot.beam = fx !== 'laser' || o.beam;
    }
    g.shake(S.big ? 0.18 : 0.08);
    cue(s, 'shot', { from, x: cx, y: cy });
    if (shot.it && !o.miss && !shot.it.spec.avoid) { shot.it.incoming = (shot.it.incoming || 0) + 1; if (shot.it.incoming >= shot.it.hp) { shot.it.doomed = true; s.pend++; } }
    if (o.miss && (shot.zone === 'sweet' || shot.zone === 'near')) { s.pend++; shot.counts = true; }
    if (s.lockS) s.lockK = 0;
    say(g, s, 'fire');
    if (shot.T <= 0) this.land(g, s, shot); else s.lobs.push(shot);
  },
  fly(g, s, dt) {
    if (!s.lobs.length) return;
    for (const b of s.lobs) {
      b.t += dt; const u = Math.min(1, b.t / b.T);
      if (b.it && !b.it.th.gone) { const p = this.pt(b.it); b.to = { x: p.x, y: p.y, z: p.z }; }
      const e = u;
      b.p = v3(lerp(b.from.x, b.to.x, e), lerp(b.from.y, b.to.y, e), lerp(b.from.z, b.to.z, e));
      if (b.lob) { b.p.y += Math.sin(u * Math.PI) * vdist(b.from, b.to) * 0.08; Object.assign(b.prop, { x: b.p.x, y: b.p.y, z: b.p.z }); b.prop.roll += dt * 9; b.prop.pitch += dt * 7; }
      if (u >= 1) { b.dead = true; b.prop?.remove(); this.land(g, s, b); }
    }
    s.lobs = s.lobs.filter(b => !b.dead);
  },
  coast(g, s, dt) { s.kick = damp(s.kick, 0, A.kickPerS, dt); this.fly(g, s, dt); for (const it of s.list) it.flinch = Math.max(0, it.flinch - dt * 3); },

  land(g, s, b) {
    const o = s.o, S = s.S, sc = s.scale, to = b.to;
    s.last = b.it?.th || null; s.lastAt = to;
    if (o.miss) {
      if (b.it) {
        s.oops++; s.streak = 0; b.it.flinch = 1;
        g.shake(0.35); g.fx('sparks', { at: to, scale: sc * 1.5 }); g.fx('impact', { at: to, scale: sc }); g.sfx('bonk', { vol: 0.7 }); g.sfx('ricochet', { vol: 0.5 });
        if (b.it.th.isActor) { b.it.th.do('hit'); mood(b.it.th, 'outrage'); }
        cue(s, 'oops', { at: to }); say(g, s, 'oops'); o.onOops?.(g, s, b.it.th);
        if (!has(s, 'oops')) quip(g, s, OOPS);
        crowd(g, s, 'gasp', 0.35); flub(g, s, 'Aim for the band around the target, not the target.');
        if (o.oopsMax && s.oops >= o.oopsMax && !o.soft) lose(g, s, 'Cut! That was meant to be a warning.');
      } else if (b.counts) {
        s.pend--; s.got++; s.streak++;
        const sweet = b.zone === 'sweet';
        g.award(sweet ? 200 : 150, 'near'); g.fx(o.boom || 'explode', { at: to, scale: sc * 0.5 }); g.sfx('explode', { vol: 0.5 }); g.sfx('good', { vol: 0.35, rate: streakRate(s.streak) });
        if (sweet) g.emit('rate', { r: 'perfect', streak: g.streak });
        if (b.near) { b.near.flinch = 0.6; if (b.near.th.isActor) { b.near.th.do('startle'); mood(b.near.th, 'panic'); } }
        g.shake(0.15); cue(s, 'near', { at: to, sweet });
        s.last = b.near?.th; say(g, s, 'hit');
        if (!has(s, 'hit') && sweet && s.got % 2 === 1) quip(g, s, NEARQ);
      } else { s.wide = (s.wide || 0) + 1; this.whiff(g, s, to); }
      return;
    }
    const it = b.it;
    if (!it) return this.whiff(g, s, to);
    if (it.spec.avoid) {
      s.oops++; it.flinch = 1; g.fx('bonk', { at: to, scale: sc }); g.sfx('bonk'); g.shake(0.25);
      if (it.th.isActor) { it.th.do('hit'); mood(it.th, 'outrage'); }
      cue(s, 'oops', { at: to }); say(g, s, 'oops'); it.spec.onHit?.(g, s, it.th); return;
    }
    it.incoming--; it.flinch = 1; s.hitsLanded = (s.hitsLanded || 0) + 1; s.streak++;
    g.fx(o.impact || S.impact || 'sparks', { at: to, scale: sc * (b.lob ? 1.5 : 1), color: b.lob ? s.color : undefined });
    if (S.hitSfx) g.sfx(S.hitSfx, { vol: 0.9 }); else g.sfx('tick', { vol: 0.5, rate: streakRate(s.streak) * 1.2 });
    cue(s, 'hit', { at: to, it });
    it.spec.onHit?.(g, s, it.th);
    if (--it.hp <= 0) {
      it.done = true; s.got++; if (it.doomed) s.pend--;
      const bull = b.d < 0.05;
      g.award(bull ? 200 : 150, 'hit');
      if (bull && !isTouch(s.I) && gate(s, 'bull', 1.5)) g.emit('rate', { r: 'perfect', streak: g.streak });
      stop(g, FEEL.stopLightS); g.shake(0.2);
      if (it.th.isActor) { const act = it.spec.act || o.act || (o.style && S.act) || 'knock'; it.th.do(act); mood(it.th, 'pain', 2, 3); g.fx(act === 'groin' ? 'stars' : 'bonk', { at: it.th.head }); if (act === 'knock') later(s, 0.4, () => g.sfx('thud', { vol: 0.6 })); }
      else if (it.th.temp && !it.spec.keep) {
        g.fx(o.boom || S.boom || 'explode', { at: to, scale: sc * (b.lob ? 1.5 : 0.6), color: b.lob ? s.color : undefined });
        if (!b.lob) g.sfx(s.depth > 60 ? 'explode' : 'pop', { vol: 0.6 });
        cue(s, 'kill', { at: to, size: Math.max(...it.th.size) * it.th.scale }); it.th.remove();
      } else { g.fx(o.boom || (b.lob ? 'splat' : 'impact'), { at: to, scale: sc * (b.lob ? 2 : 1), color: b.lob ? s.color : undefined }); cue(s, 'kill', { at: to, size: sc }); }
      o.onHit?.(g, s, it.th); say(g, s, 'hit');
    } else { if (it.th.isActor) it.th.do('hit'); say(g, s, 'chip'); }
  },
  whiff(g, s, to) {
    s.streak = 0; s.wide = s.o.miss ? s.wide : (s.wide || 0) + 1;
    if (g.set.floor !== null) { g.fx(s.S.lob ? 'splat' : 'impact', { at: to, scale: s.scale * 0.7 }); if (gate(s, 'rico', 0.5)) g.sfx(s.S.lob ? 'splat' : 'ricochet', { vol: 0.35 }); }
    else if (s.S.lob) g.sfx('slideDown', { vol: 0.35 });
    else g.fx('puff', { at: to, scale: s.scale });
    cue(s, 'whiff', { at: to }); say(g, s, 'miss');
    if (!has(s, 'miss') && s.wide % 3 === 0) quip(g, s, WIDE);
    flub(g, s, s.o.miss ? 'Fire inside the glowing band around the target.' : 'The sight turns red when you are on target.');
  },

  bot(g, s, I, dt) {
    const it = s.list.find(i => !i.done && !i.doomed && !i.spec.avoid); if (!it) return;
    const c = g.cam.project(this.pt(it));
    let tx = c.x, ty = c.y;
    if (s.o.miss) {
      const r = Math.max(A.sweetNdc * 0.85, ((it.spec.r || s.o.assist || A.oopsNdc) / 0.6) + 0.06), off = Math.min(r, (s.o.near || A.nearNdc) * 0.8);
      tx = c.x + (c.x > 0 ? -off : off) / g.aspect;
      if (Math.abs(tx) > 0.9) { tx = c.x; ty = c.y + (c.y > 0 ? -off : off); }
    }
    tx = clamp(tx, -0.92, 0.92); ty = clamp(ty, -0.88, 0.88);
    const sp = A.stickNdcPerS, kx = sp / Math.max(0.6, g.aspect * 0.75), ky = sp * 1.1, rate = g.quick ? 12 : 3;
    I.x = clamp((tx - s.cx) * rate / kx * 1.5, -1, 1); I.y = clamp((ty - s.cy) * rate / ky * 1.5, -1, 1);
    I.x = clamp(I.x, -Math.abs(tx - s.cx) / (kx * dt), Math.abs(tx - s.cx) / (kx * dt)); I.y = clamp(I.y, -Math.abs(ty - s.cy) / (ky * dt), Math.abs(ty - s.cy) / (ky * dt));
    if (Math.abs(I.x) < 1e-3) I.x = 0; if (Math.abs(I.y) < 1e-3) I.y = 0;
    const tol = Math.min(0.06, (it.spec.r || 0.16) * 0.5);
    s.settle = Math.hypot(tx - s.cx, ty - s.cy) < tol + 0.02 ? (s.settle || 0) + dt : 0;
    if (s.settle > (g.quick ? 0 : 0.35) && s.cool <= 0 && (!s.lockS || s.lockK >= 1) && (g.quick || s.t > 0.6)) { I.press('a'); s.settle = 0; }
  },
  end(g, s) {
    sweep(s, true);
    if (s.cam0 && g.cam.mode === 'drive') { if (s.cam0.s && s.cam0.mode === 'shot') { g.cam.s = s.cam0.s; g.cam.begin('shot', 0.4); } else g.cam.shot({ pos: s.cam0.pos, at: s.cam0.at, fov: s.cam0.fov, blend: 0.4 }); }
  },
});

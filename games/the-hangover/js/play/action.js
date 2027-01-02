// Slapstick action: dodging, scuffling, sneaking and hauling.
import { P, FEEL, ease, begin, done, lose, good, bad, impact, actor, keepCam, duelCam, pips, ring, arc, chevron, flick, track, rr } from './kit.js';
import { clamp, flat, headingTo, wrapAngle, toward, turnToward, offset } from '../core/math.js';

const MOVES = {
  swing: { wind: 'brawl_idle', hit: 'swing_wild', sound: 'whoosh', land: 'bonk', react: 'hit_face', dirs: ['l', 'r', 'd'], gap: 1.7 },
  punch: { wind: 'brawl_idle', hit: 'haymaker', sound: 'whoosh', land: 'punch', react: 'hit_face', dirs: ['l', 'r', 'd'], gap: 1.3 },
  zap: { wind: 'aim', hit: 'press', sound: 'taser', land: 'zap', react: 'zap', dirs: ['l', 'r'], gap: 4, fx: 'zap' },
  grab: { wind: 'threaten', hit: 'grab', sound: 'whoosh', land: 'grab', react: 'stagger', dirs: ['l', 'r', 'd'], gap: 1.3 },
  swipe: { wind: 'stalk', hit: 'swipe', sound: 'tiger_growl', land: 'hit', react: 'recoil', dirs: ['l', 'r'], gap: 2.4 },
  throw: { wind: 'threaten', hit: 'throw', sound: 'whoosh', land: 'bonk', react: 'hit_gut', dirs: ['l', 'r', 'd'], gap: 4 },
};
const ANG = { l: Math.PI, r: 0, d: Math.PI / 2, u: -Math.PI / 2 };
const safe = (g, p) => (g.world.blocked(p[0], p[1], p[2], 0.25) ? null : p);

export async function dodge(g, spec) {
  const me = actor(g, spec.actor) || g.me, foes = [].concat(spec.from || []).map(id => actor(g, id)).filter(Boolean);
  const kind = MOVES[spec.kind] ? spec.kind : foes[0]?.creature ? 'swipe' : 'swing', M = MOVES[kind];
  const n = g.quick ? 1 : spec.count || 5, lives = (spec.lives || 3) + (g.easy ? 2 : 0), back = keepCam(g), canLose = !!(spec.lives || spec.strict || spec.noFail) && !spec.forgiving;
  const end = begin(g, spec, '', 'Dodge the way the arrow points, or press {use}');
  const home = me ? [...me.pos] : [0, 0, 0];
  if (me && foes[0]) {
    const f = foes[0];
    if (flat(me.pos, f.pos) > M.gap * 1.8 || flat(me.pos, f.pos) < 0.8) { const p = safe(g, offset(me.pos, headingTo(me.pos, f.pos), 0, 0, M.gap)); if (p && !f.fixed) { if (g.quick || flat(me.pos, f.pos) > 12) f.place(p); else await f.run(p, { limit: 3 }); } }
    me.turn(f, true); f.turn(me, true); duelCam(g, me, f, { cam: spec.cam, back: 0.45, dist: 4 });
  }
  const r = await g.minigame({
    kind: 'dodge', buttons: ['use'], tap: true, labels: { use: spec.label || 'Dodge' }, state: { i: 0, hits: 0, perfect: 0, phase: 'rest', left: 0.6, foe: foes[0], dir: 'l' },
    step(s, dt, g, inp) {
      s.left -= dt; const f = flick(s, inp), press = inp.take('use') || inp.take('back');
      if (s.phase === 'rest') {
        if (s.left > 0 && !g.quick) return;
        if (s.i >= n) return s;
        s.foe = foes.length ? foes[s.i % foes.length] : null; s.dir = g.rand.pick(M.dirs);
        s.last = spec.scripted && s.i === n - 1;
        s.wind = s.left = g.quick ? 0.05 : Math.max(P.dodgeMinWindupSec, P.dodgeWindupSec - s.i * 0.05) * ease(g, spec, s.hits) * (s.i === 0 ? 1.25 : 1);
        s.phase = 'wind'; s.moved = '';
        if (s.foe) { if (me) s.foe.turn(me); s.foe.setPose(M.wind); }
        g.sound(M.sound === 'whoosh' ? 'tick' : M.sound, { at: s.foe || undefined });
        return;
      }
      if (s.phase === 'wind') {
        if ((f || press) && !s.moved) {
          const ok = press || f === s.dir || (f !== 'u' && s.dir !== 'd' && f === 'd') || g.easy;
          s.moved = f && f !== 'u' ? f : s.dir; s.ok = !!ok; s.early = s.left;
          if (me) { me.play(s.moved === 'd' ? 'duck' : s.moved === 'l' ? 'dodge_l' : 'dodge_r'); if (s.moved !== 'd') { const p = safe(g, me.at(s.moved === 'l' ? -0.7 : 0.7, 0, 0)); if (p) me.glide(p, 0.2, { ease: 'out' }); } }
          g.sound('whoosh', { vol: 0.6 });
          s.left = Math.min(s.left, 0.18);
        }
        if (s.left > 0) return;
        s.phase = 'rest'; s.left = P.dodgeRestSec; s.i++;
        if (s.foe) { s.foe.setPose('idle'); s.foe.play(M.hit, { from: 0.25 }); }
        if (M.fx && me) g.effect(M.fx, { pos: me.chest, dir: s.foe ? [me.pos[0] - s.foe.pos[0], 0, me.pos[2] - s.foe.pos[2]] : undefined });
        let hit = !s.ok || s.last;
        if (hit && !s.last && s.i === 1 && FEEL.firstMiss && n > 2 && !s.moved) { hit = false; s.spared = true; g.note('Close one!', 1.2); }
        if (hit) {
          if (me) { me.play(M.react); impact(g, me.chest, s.last ? 1.4 : 1); }
          g.sound(M.land === 'hit' ? 'punch' : M.land); g.grade({ hurt: 0.6 }, true); g.grade({ hurt: 0 });
          if (s.last) { g.slow(0.35, 0.5); spec.onHit?.(g, s.i, true); s.left = 1.2; }
          else { s.hits++; s.left += P.dodgeMercySec * 0.5; spec.onHit?.(g, s.i, false); if (s.hits >= lives && canLose) return { lost: true }; }
        } else {
          const perfect = s.ok && s.early <= P.dodgePerfectSec * 1.6;
          if (perfect) { s.perfect++; if (s.i === n) g.slow(0.4, 0.35); }
          if (s.ok) good(g, perfect); else g.sound('whoosh');
          spec.onDodge?.(g, s.i);
        }
        if (me) g.after(0.4, () => { if (!me.gone && g.ui.game === s) me.glide(home, 0.3); });
      }
    },
    bot(s, inp) { if (s.phase === 'wind' && !s.moved && s.left < 0.25) inp.tap('use'); },
    end() { for (const f of foes) if (f.pose === M.wind) f.setPose('idle'); },
    draw(c, w, h, s, ui) {
      if (canLose) pips(c, ui, 'top', Math.max(0, lives - s.hits), lives, ui.ink.hot, 'diamond');
      else ui.bar('top', spec.label || 'Dodge', s.i / n, { text: `${s.i}/${n}`, w: 220 });
      if (s.phase !== 'wind' || s.moved) return;
      const p = (s.foe && ui.project(s.foe.eye || s.foe.at(0, 1.5))) || [w / 2, h * 0.4], u = 1 - s.left / s.wind;
      const x = clamp(p[0], 90, w - 90), y = clamp(p[1] - 60, 90, h - 120);
      ring(c, x, y, 34, 'rgba(0,0,0,.4)', 8, 'rgba(20,10,8,.55)'); arc(c, x, y, 34, 1 - u, u > 0.6 ? ui.ink.hot : ui.ink.gold, 6);
      const a = ANG[s.dir], k = 1 + Math.sin(s.t * 20) * 0.08;
      chevron(c, x + Math.cos(a) * 4, y + Math.sin(a) * 4, 15 * k, a, '#fff', 6);
      chevron(c, x + Math.cos(a) * 62, y + Math.sin(a) * 62, 18 * k, a, ui.ink.gold, 6);
    },
  });
  end(); back();
  if (r.lost) return lose(g, spec, spec.fail || 'You took one hit too many.', { hits: lives });
  return done(g, 1 - r.hits / Math.max(3, n) - (n - r.perfect) * 0.03, { hits: r.hits });
}

// ---------------------------------------------------------------- scuffle
export async function scuffle(g, spec) {
  const me = g.me, foes = (spec.foes || []).map(id => actor(g, id)).filter(Boolean);
  const goal = spec.goal || 'win', sec = g.quick ? 0.4 : spec.sec || (goal === 'win' ? 0 : 15);
  if (!me || !foes.length) return done(g, 1);
  const maxHp = P.scuffleHp + (g.easy ? 3 : 0);
  const end = begin(g, spec, goal === 'win' ? 'Shove them off' : goal === 'escape' ? 'Break free and run' : 'Hold them off', '{use} to shove, {back} to dodge');
  const pals = g.party.filter(p => p !== me && !p.fixed && !p.stay);
  for (const p of pals) p.stop();
  const r = await g.minigame({
    kind: 'scuffle', walk: true, buttons: ['use', 'back'], labels: { use: spec.label || 'Shove', back: 'Dodge' },
    state: { hp: maxHp, cool: 0, dash: 0, safe: 0, downs: 0, foes: foes.map((a, i) => ({ a, hp: spec.hp || P.scuffleFoeHp, st: 'wait', t: 1 + i * 0.8, side: i % 2 ? 1 : -1 })) },
    setup(s) { for (const f of s.foes) { f.a.stop(); f.a.solid = false; } if (goal === 'escape' && spec.to !== undefined) g.ui.pins = [{ at: spec.to }]; },
    step(s, dt, g, inp) {
      s.cool -= dt; s.dash -= dt; s.safe -= dt;
      const up = s.foes.filter(f => f.st !== 'down');
      const near = up.slice().sort((p, q) => me.distTo(p.a) - me.distTo(q.a))[0];
      if (inp.take('back') && s.dash < -0.3) {
        s.dash = 0.25; s.safe = 0.45; const [mx, mz] = g.moveDir(), l = Math.hypot(mx, mz);
        s.dv = l > 0.1 ? [mx / l, mz / l] : [-Math.sin(me.heading), -Math.cos(me.heading)]; me.play('dodge_l', { sec: 0.4 }); g.sound('whoosh');
      }
      if (s.dash > 0) { me.pos[0] += s.dv[0] * 9 * dt; me.pos[2] += s.dv[1] * 9 * dt; g.world.push(me.pos, me.radius); }
      if (inp.take('use')) s.buf = 0.2; s.buf = (s.buf || 0) - dt;
      if (s.buf > 0 && s.cool <= 0) {
        s.buf = 0; s.cool = P.scuffleCooldownSec;
        const reach = P.scuffleReachM + (FEEL.magnet ? P.scuffleMagnetM : 0);
        if (near && me.distTo(near.a) < reach) {
          me.turn(near.a, true); const d = me.distTo(near.a);
          if (d > 1.1) { const k = (d - 1.1) / d; me.pos[0] += (near.a.pos[0] - me.pos[0]) * k; me.pos[2] += (near.a.pos[2] - me.pos[2]) * k; }
          me.play(g.rand.pick(['shove', 'shove', 'punch', 'slap']), { sec: 0.45 });
          strike(near, near.st === 'wind' ? 2 : 1);
        } else { me.play('shove', { sec: 0.4 }); g.sound('whoosh', { vol: 0.5 }); }
      }
      function strike(f, dmg) {
        f.hp -= g.quick ? 9 : dmg; impact(g, f.a.chest, dmg > 1 ? 1.2 : 0.8); g.sound(g.rand.pick(['punch', 'shove', 'bonk', 'slap']));
        if (dmg > 1) { good(g, true); g.note('Counter!', 0.9); }
        const h = headingTo(me.pos, f.a.pos), to = g.world.free(offset(f.a.pos, h, 0, 0, P.scuffleKnockM));
        if (f.hp <= 0 && goal === 'win') { f.st = 'down'; s.downs++; f.a.setPose('idle'); f.a.play('knockdown'); g.sound('body_fall'); g.effect('dust', { pos: to }); g.points(80, 'down'); if (s.downs === s.foes.length) g.slow(0.35, 0.6); }
        else { f.st = 'hurt'; f.t = 0.9; f.hp = Math.max(1, f.hp); f.a.setPose('idle'); f.a.play('stagger'); f.a.glide(to, 0.25, { ease: 'out' }); }
      }
      let busy = up.filter(f => f.st === 'wind' || f.st === 'close').length;
      for (const f of up) {
        const a = f.a, d = me.distTo(a); f.t -= dt;
        if (f.st === 'hurt') { if (f.t <= 0) { f.st = 'wait'; f.t = g.rand.range(0.4, 1.2); } continue; }
        a.heading = turnToward(a.heading, headingTo(a.pos, me.pos), 8 * dt);
        const step = (sp, side = 0) => { const h = headingTo(a.pos, me.pos); a.pos[0] += (Math.sin(h) * sp + Math.cos(h) * side) * dt; a.pos[2] += (Math.cos(h) * sp - Math.sin(h) * side) * dt; a.speed = Math.abs(sp) + Math.abs(side); g.world.push(a.pos, a.radius); a.settle(); };
        a.speed = 0;
        if (f.st === 'wait') {
          if (d > 3.4) step(3.2); else if (d < 2) step(-1.5); else step(0, f.side * 0.9);
          if (a.pose !== 'brawl_idle' && !a.creature) a.setPose('brawl_idle');
          if (f.t <= 0 && busy < P.scuffleTokens + (s.hp > 3 && up.length > 2 ? 1 : 0)) { f.st = 'close'; f.t = 3; busy++; }
        } else if (f.st === 'close') {
          if (d > 1.5) step(4); else { f.st = 'wind'; f.wind = f.t = P.scuffleWindupSec * ease(g, spec); g.sound('tick'); a.play('haymaker', { sec: f.wind * 2 }); }
          if (f.t <= 0) { f.st = 'wait'; f.t = 0.5; }
        } else if (f.st === 'wind' && f.t <= 0) {
          f.st = 'wait'; f.t = g.rand.range(1, 2);
          if (d < 2.3 && s.safe <= 0) {
            s.hp--; s.safe = 1; me.play('hit_face', { sec: 0.5 }); impact(g, me.chest); g.sound('punch'); g.sound('oof'); g.grade({ hurt: 0.7 }, true); g.grade({ hurt: 0 });
            if (s.hp <= 0) { if (spec.forgiving) s.hp = 1; else return { lost: true }; }
          } else if (s.dash > -0.3) good(g, true);
        }
      }
      // friends pile in now and then
      if ((s.help = (s.help ?? 3) - dt) <= 0 && pals.length && up.length) {
        s.help = 3.5 / (1 + g.assist); const p = g.rand.pick(pals), f = up[up.length - 1];
        if (!p.guest && !p.fixed) g.side(async () => { await p.run(f.a, { near: 1.2, limit: 1.5 }); if (g.ui.game === s && f.st !== 'down' && p.distTo(f.a) < 2.2) { p.turn(f.a, true); p.play('shove'); if (f.hp > 1 || goal !== 'win') strike(f, 1); } });
      }
      if (goal === 'win' && !s.foes.some(f => f.st !== 'down')) { s.over = (s.over || 0) + dt; if (s.over > (g.quick ? 0 : 0.8)) return s; }
      if (goal === 'escape' && spec.to !== undefined && g.near(spec.to, spec.r || 2.5)) return s;
      if (sec) { g.meter('hold', goal === 'win' ? 'Time' : 'Hold on', goal === 'win' ? 1 - s.t / sec : s.t / sec); if (s.t >= sec) return goal === 'survive' || g.quick ? s : { lost: true, why: 'You ran out of time.' }; }
    },
    bot(s, inp, g, dt) {
      if (goal === 'escape' && spec.to !== undefined) { g.botGo(spec.to, s, 1); return; }
      const f = s.foes.filter(f => f.st !== 'down').sort((p, q) => me.distTo(p.a) - me.distTo(q.a))[0]; if (!f) return;
      if (g.quick) me.place(f.a.at(0, 0, 1));
      if (f.st === 'wind' && f.t < 0.2 && goal !== 'win') inp.tap('back');
      else if (g.botGo(f.a, s, 1.6) || me.distTo(f.a) < 2.4) inp.tap('use');
    },
    end(s) { for (const f of s.foes) { f.a.speed = 0; f.a.solid = true; if (f.st !== 'down') f.a.setPose('idle'); } g.ui.pins = []; },
    draw(c, w, h, s, ui) {
      pips(c, ui, 'top', s.hp, maxHp, ui.ink.hot, 'diamond');
      for (const f of s.foes) {
        if (f.st === 'down') continue; const p = ui.project([f.a.pos[0], f.a.eye[1] + 0.45, f.a.pos[2]]); if (!p) continue;
        if (f.st === 'wind') { ring(c, p[0], p[1] - 14, 16, null, 0, 'rgba(30,5,5,.7)'); arc(c, p[0], p[1] - 14, 16, f.t / f.wind, ui.ink.hot, 5); rr(c, p[0] - 2.5, p[1] - 23, 5, 11, 2, '#fff'); ring(c, p[0], p[1] - 7, 3, null, 0, '#fff'); }
        else if (goal === 'win') for (let i = 0; i < f.hp; i++) ring(c, p[0] + (i - (f.hp - 1) / 2) * 12, p[1], 4, 'rgba(0,0,0,.6)', 1.5, ui.ink.gold);
      }
    },
  });
  end(); g.regroup();
  return r.lost ? lose(g, spec, r.why || 'They got the better of you.') : done(g, 0.4 + 0.6 * r.hp / maxHp, { downs: r.downs });
}

// ---------------------------------------------------------------- sneak
export async function sneak(g, spec) {
  const me = g.me; if (!me || spec.to === undefined) return done(g, 1, { seen: 0 });
  const lim = g.gaitLimit, gait = me.gait; g.gaitLimit = 'sneak'; me.gait = 'sneak';
  const watchers = (spec.watchers || []).map(w => ({ ...w, a: actor(g, w.actor), i: 0, wait: 0, lvl: 0, range: w.range || P.sneakRangeM, fov: w.fov || P.sneakFov })).filter(w => w.a);
  const end = begin(g, spec, 'Sneak past', watchers.length ? 'Stay out of their sight. {alt} makes a distraction' : '');
  g.ui.pins = [{ at: spec.to }];
  for (const p of g.party) if (p !== me) p.gait = 'sneak';
  const r = await g.minigame({
    kind: 'sneak', walk: true, buttons: watchers.length ? ['alt'] : [], labels: { alt: 'Distract' }, tap: false, state: { watchers, seen: 0, top: 0, tricks: spec.tricks ?? 2 },
    step(s, dt, g, inp) {
      if (inp.take('alt') && watchers.length) {
        if (s.tricks > 0) { s.tricks--; const w = watchers.slice().sort((p, q) => me.distTo(p.a) - me.distTo(q.a))[0]; const at = w.a.at(3, 0, -4); g.sound(spec.noise || 'glass_break', { pos: at }); g.effect('puff', { pos: at }); for (const o of watchers) if (o.a.distTo(w.a) < 8) { o.lure = 4; o.a.halt(); o.a.turn(headingTo(me.pos, o.a.pos)); o.lvl = 0; } me.play('throw', { upper: true }); g.note('Over there!', 1.4); }
        else g.sound('ui_no');
      }
      s.top = 0;
      for (const w of watchers) {
        const a = w.a;
        if (w.lure > 0) { w.lure -= dt; continue; }
        if (w.path?.length && !a.trip && (w.wait -= dt) <= 0) { w.i = (w.i + 1) % w.path.length; w.wait = w.pause ?? 1.5; a.walk(w.path[w.i]); }
        if (w.sweep && !a.trip) { w.base ??= a.heading; a.heading = w.base + Math.sin(s.t * 0.8) * w.sweep; }
        const d = flat(a.pos, me.pos), off = Math.abs(wrapAngle(headingTo(a.pos, me.pos) - a.heading));
        const sees = !g.quick && d < w.range && (off < w.fov / 2 || d < 1) && g.world.sees(a.eye, me.chest);
        w.lvl = clamp(w.lvl + (sees ? dt / (P.sneakNoticeSec * ease(g, spec)) * (1.5 - d / w.range) : -dt / P.sneakForgetSec));
        if (sees && !w.alert && w.lvl > 0.25) { w.alert = true; g.sound('tick', { rate: 0.7 }); }
        if (w.lvl < 0.1) w.alert = false;
        s.top = Math.max(s.top, w.lvl);
        if (w.lvl >= 1) {
          s.seen++; g.sound('sting_comic'); a.play('point', { upper: true }); a.turn(me);
          if (spec.strict || spec.noFail) return { lost: true, by: a };
          // caught: sent back to the last safe spot
          g.note(spec.caught || 'Spotted! Back you go.', 2); w.lvl = 0; for (const o of watchers) o.lvl = 0;
          me.place(s.check || s.start); g.fx.fade = 0.8; g.fadeIn(0.4); s.route = null;
          if (spec.onSeen) g.side(() => spec.onSeen(g, a));
        }
      }
      s.start ||= [...me.pos];
      if (s.top === 0 && (s.ck = (s.ck || 0) + dt) > 4 && watchers.every(w => flat(w.a.pos, me.pos) > w.range)) { s.ck = 0; s.check = [...me.pos]; }
      if (g.near(spec.to, spec.r || 1.5)) return s;
    },
    bot(s, inp) {
      const danger = watchers.find(w => w.lvl > 0.3);
      if (danger && s.tricks > 0) { inp.tap('alt'); return; }
      if (danger && (s.waited = (s.waited || 0) + 0.016) < 6) return;
      if (s.t > 60) { for (const w of watchers) w.lure = 5; }
      g.botGo(spec.to, s, 0.8);
    },
    end() { g.gaitLimit = lim; me.gait = gait; for (const p of g.party) if (p.gait === 'sneak') p.gait = ''; g.ui.pins = []; for (const w of watchers) w.a.halt(); },
    draw(c, w, h, s, ui) {
      if (!watchers.length) return;
      ui.bar('top', s.top > 0.05 ? 'Being noticed' : 'Unseen', s.top, { color: ui.ink.hot, text: `Distractions ${s.tricks}`, w: 260 });
      for (const o of watchers) {
        const a = o.a, base = ui.project([a.pos[0], a.pos[1] + 0.05, a.pos[2]]); if (!base) continue;
        c.beginPath(); c.moveTo(base[0], base[1]); let ok = true;
        for (let i = 0; i <= 8; i++) { const q = ui.project(offset(a.pos, a.heading - o.fov / 2 + o.fov * i / 8, 0, 0.05, o.range)); if (!q) { ok = false; break; } c.lineTo(q[0], q[1]); }
        if (ok) { c.closePath(); c.fillStyle = o.lure > 0 ? 'rgba(111,211,199,.12)' : `rgba(255,${200 - o.lvl * 120 | 0},80,${0.14 + o.lvl * 0.2})`; c.fill(); c.strokeStyle = 'rgba(255,220,150,.35)'; c.lineWidth = 1.5; c.stroke(); }
        const p = ui.project([a.pos[0], a.eye[1] + 0.4, a.pos[2]]);
        if (p && o.lvl > 0.02) { ring(c, p[0], p[1], 12, null, 0, 'rgba(0,0,0,.6)'); arc(c, p[0], p[1], 12, o.lvl, ui.ink.hot, 4); }
      }
    },
  });
  end();
  return r.lost ? lose(g, spec, `${r.by?.name || 'Someone'} spotted you.`, { seen: 1 }) : done(g, 1 - r.seen * 0.25, { seen: r.seen });
}

// ---------------------------------------------------------------- haul
export async function haul(g, spec) {
  const me = g.me, t = actor(g, spec.thing);
  const path = (spec.path || (spec.to !== undefined ? [spec.to] : [])).map(p => [...g.where(p).pos]);
  if (!me || !path.length) { if (t && path.length) t.place(path[path.length - 1]); return done(g, 1); }
  const body = t || me, back = keepCam(g);
  const was = t?.solid; if (t) { t.solid = false; t.sync?.(); }
  const pts = [[...body.pos]]; for (const p of path) pts.push(...(spec.direct ? [p] : g.world.route(pts[pts.length - 1], p, 0.3)));
  const seg = []; let total = 0; for (let i = 1; i < pts.length; i++) { const l = flat(pts[i - 1], pts[i]); seg.push(l); total += l; }
  const at = d => { let i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++]; const k = seg[i] ? clamp(d / seg[i]) : 1, A = pts[i], B = pts[i + 1]; return { p: [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k], h: headingTo(A, B) }; };
  const end = begin(g, spec, 'Move it carefully', 'Push gently with {move}. Ease off before it gets loud');
  const crew = (spec.crew || g.party.filter(p => p !== me && !p.fixed && !p.stay)).map(id => actor(g, id)).filter(Boolean);
  for (const c of crew) c.stop();
  const bumps = Array.from({ length: Math.max(1, Math.floor(total / 5)) }, (_, i) => total * (i + 0.6) / (Math.floor(total / 5) + 1 || 1));
  const speed = (spec.speed || P.haulMps) * Math.max(1, total / 30);
  if (t) { g.cam.chase({ target: t, dist: 4.2, blend: 0.5, swing: 2 }); me.setPose('push'); }
  const r = await g.minigame({
    kind: 'haul', buttons: ['use'], labels: { use: spec.label || 'Push' }, state: { d: 0, v: 0, noise: 0, peak: 0, wakes: 0, stop: 0 },
    step(s, dt, g, inp) {
      const safeV = Math.min(0.95, P.haulSafe * ease(g, spec, s.wakes) * 0.95); s.safeV = safeV;
      let want = clamp(Math.max(inp.y, Math.hypot(inp.x, inp.y) * 0.9, inp.held.use ? 0.6 : 0));
      if (s.stop > 0) { s.stop -= dt; want = 0; }
      s.v = toward(s.v, want, dt * 2.5);
      const before = s.d; s.d = Math.min(total, s.d + s.v * speed * dt * (g.quick ? 200 : 1));
      const k = (spec.noise || 1);
      s.noise = clamp(s.noise + (s.v > safeV ? (s.v - safeV + 0.15) * P.haulNoiseRise * 2 * k : -P.haulNoiseFall * (s.v < 0.1 ? 1.5 : 0.6)) * dt);
      for (const b of bumps) if (before < b && s.d >= b && !g.quick) { s.noise = clamp(s.noise + s.v * 0.35 * k); g.sound(spec.bump || 'bump', { vol: 0.3 + s.v * 0.6 }); g.shake(0.1 * s.v); }
      s.peak = Math.max(s.peak, s.noise);
      if (s.noise > 0.7 && !s.warned) { s.warned = true; g.sound(spec.warn || 'heartbeat'); spec.onWarn?.(g); }
      if (s.noise < 0.4) s.warned = false;
      if (s.noise >= 1) {
        s.wakes++; if (spec.strict || spec.noFail) return { lost: true };
        s.stop = 1.5; s.noise = 0.5; bad(g); g.shake(0.3); g.note(spec.oops || 'Too loud! Hold still.', 1.6); if (spec.onWake) g.side(() => spec.onWake(g));
      }
      const { p, h } = at(s.d);
      body.pos = p; if (s.v > 0.02 || !s.t) body.heading = s.placed ? turnToward(body.heading, h, 4 * dt) : h; s.placed = true;
      if (t) { t.speed = s.v * speed; const q = offset(p, body.heading, 0, 0, -((t.size?.[2] || 1) / 2 + 0.45)); me.pos = q; me.heading = body.heading; me.speed = s.v * speed; }
      else me.speed = s.v * speed;
      crew.forEach((c, i) => { if (c.guest) return; c.pos = offset(p, body.heading, (i % 2 ? -1 : 1) * 0.95, 0, -0.3 - (i >> 1)); c.heading = body.heading; c.speed = s.v * speed; });
      spec.onStep?.(g, s);
      if (s.d >= total) return s;
    },
    bot(s, inp) { inp.y = s.noise > 0.6 ? 0 : (s.safeV || 0.6) * 0.95; },
    end() { me.speed = 0; if (me.pose === 'push') me.setPose('idle'); for (const c of crew) c.speed = 0; if (t) { t.speed = 0; t.solid = was; t.sync?.(); } me.place(g.world.free(me.pos)); for (const c of crew) c.place(g.world.free(c.pos)); },
    draw(c, w, h, s, ui) {
      track(c, ui, spec.label || 'Careful', s.v, 0.05, s.safeV || 0.6, { text: `${Math.round(100 * s.d / Math.max(0.1, total))}%` });
      ui.bar('top', spec.meter || 'Noise', s.noise, { color: s.noise > 0.7 ? ui.ink.hot : ui.ink.gold, text: s.noise > 0.7 ? 'Ease off!' : '' });
      for (const b of bumps) if (b > s.d && b - s.d < 6) { const q = ui.project(at(b).p); if (q) chevron(c, q[0], q[1], 10, -Math.PI / 2, ui.ink.hot, 4); }
    },
  });
  end(); g.regroup(); back();
  return r.lost ? lose(g, spec, spec.fail || 'You made too much noise.') : done(g, 1 - r.wakes * 0.25 - r.peak * 0.2);
}

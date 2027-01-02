// Reusable set-piece mechanics, reached as g.games.<name>(spec). Each resolves when finished
// and has an autopilot. See play/README.md.
import { viewFov } from '../engine/layout.js';
import { clamp, mix3, follow, followAngle, flat, dist, heading, ahead, offset, along, sub, unit, pathLength, alongPath, turn } from '../engine/math.js';

export function makeGames(g, sys) {
  const soft = () => [0.7, 1, 1.25][g.level] ?? 1;
  const lim = (sec, q = 1.5) => (g.quick ? Math.min(sec, q) : sec);
  const tick = (s, key, every) => { const k = Math.floor(s.t / every); if (s[key] === k) return false; s[key] = k; return true; };
  const award = (q, base = 200) => { g.score(Math.round(base * (0.5 + q))); if (q > 0.85) g.stats.perfect++; return q; };
  const pts = list => list.map(p => g.pos(p));

  const G = {
    // Gather things lying around. { items: [at | {at, model, label}], text, label, model, need, use, time, onGet(g, i, n), r }
    async collect(o) {
      const items = o.items.map((it, i) => { const d = isSpec(it) ? it : { at: it }; const id = `loot${g.seq++}`; const model = d.model ?? o.model ?? 'keepsake';
        return { ...d, i, id, prop: model ? g.addProp(id, { model, at: d.at, size: d.size || o.size || [0.4, 0.4, 0.4], data: { glow: true } }) : null }; });
      const need = o.need || items.length; let n = 0, left = [...items];
      const got = it => { left = left.filter(x => x !== it); n++; if (it.prop) g.removeProp(it.prop); g.sound(o.sound || 'pickup', { rate: 1 + Math.min(n, 10) * 0.06 }); g.fx('sparkle', { at: it.at, up: 0.5 }); g.score(25); g.counter(o.label || '', n, need); o.onGet?.(g, it.i, n); };
      const stopT = o.time ? g.timer(o.time * (g.level === 0 ? 1.5 : 1), o.onTime, o.timeLabel) : null;
      g.counter(o.label || '', 0, need);
      try {
        if (o.use) { const map = {}; for (const it of items) map[it.id] = { at: it.at, label: it.label || o.use, anim: o.anim || 'pick_up', r: o.r, score: 0, do: () => got(it) };
          while (n < need) { const k = await g.pick(map, { text: o.text, hint: o.hint }); const it = map[k]; delete map[k]; await it.do(); } }
        else {
          g.unskip(); g.goal(o.text || '', null, o);
          await g.job(() => { for (const it of [...left]) if (n < need && g.near(it.at, o.r ?? 1.3 * clamp(g.player?.pace || 1, 0.4, 3))) got(it); g.ui.marks = o.marks === false ? [] : left.map(it => ({ at: it.at })); return n >= need; },
            { kind: 'collect', bot: (i, j) => { const it = [...left].sort((a, b) => g.player.distTo(a.at) - g.player.distTo(b.at))[0]; if (it) g.botGo(it.at, j); }, end: () => { g.ui.marks = []; } });
        }
      } finally { stopT?.(); for (const it of left) if (it.prop) g.removeProp(it.prop); g.counter(null); g.ui.goal = ''; }
      return n;
    },

    // Keep a wobbling needle centred. { text, label, dur, drift, onUpdate(s, g, dt), actor, strict }
    balance(o = {}) {
      const dur = lim(o.dur || 8), k = (o.drift || 1) * soft();
      return g.minigame({ kind: 'balance', buttons: [], state: { x: 0, v: 0.3, p: 0, slips: 0, text: o.text || 'Keep steady with {move}' },
        update(s, dt, g, i) {
          s.v += ((Math.sin(s.t * 1.7) + Math.sin(s.t * 2.9 + 1)) * 0.9 * k + s.x * 1.2 * k + i.x * 4) * dt; s.v *= Math.exp(-1.5 * dt); s.x += s.v * dt;
          if (Math.abs(s.x) > 1) { s.slips++; s.x *= 0.5; s.v = 0; s.p = Math.max(0, s.p - 0.15); g.shake(0.3); g.sound('creak'); o.onSlip?.(g, s); if (o.strict && s.slips > 3) g.fail(o.failText || 'You lost your balance.'); }
          s.p += dt / dur * (Math.abs(s.x) < 0.6 ? 1 : 0.4);
          s.bars = [{ label: o.label || 'Balance', v: (clamp(s.x, -1, 1) + 1) / 2, lo: 0.2, hi: 0.8 }, { label: o.goalLabel || 'Progress', v: s.p }];
          o.onUpdate?.(s, g, dt); if (s.p >= 1) return { q: award(clamp(1 - s.slips * 0.25)), slips: s.slips };
        },
        bot(s, i) { i.x = clamp(-s.x * 3 - s.v * 1.5, -1, 1); } });
    },

    // Hold to fill, release inside the zone. { text, label, rounds, zone: [lo, hi], rate, action, onRound(g, i, q), onUpdate }
    charge(o = {}) {
      const rounds = g.quick ? 1 : o.rounds || 1, act = o.action || 'use';
      return g.minigame({ kind: 'charge', buttons: [act], labels: { [act]: o.button || 'Hold' }, state: { v: 0, n: 0, sum: 0, on: false, cool: 0, text: o.text || `Hold {${act}} and let go in the green` },
        update(s, dt, g, i) {
          const z = o.zone || [0.65, 0.85], w = (z[1] - z[0]) * (g.level === 0 ? 0.4 : 0), lo = z[0] - w, hi = Math.min(1, z[1] + w);
          if (s.cool > 0 && (s.cool -= dt) <= 0) s.v = 0;
          if (s.cool <= 0) {
            if (i.held[act]) { s.on = true; s.v = Math.min(1.05, s.v + dt * (o.rate || 0.7)); }
            if (s.on && (!i.held[act] || s.v > 1)) {
              s.on = false;
              if (s.v >= lo && s.v <= hi) { const q = 1 - Math.abs(s.v - (lo + hi) / 2) / (hi - lo); s.sum += q; g.sound(o.sound || 'prompt_hit'); o.onRound?.(g, s.n, q); s.n++; }
              else { g.sound('prompt_miss'); o.onMiss?.(g, s.v); s.misses = (s.misses || 0) + 1; if (s.misses > 4) { s.misses = 0; s.sum += 0.3; o.onRound?.(g, s.n, 0.3); s.n++; } }
              s.cool = 0.5;
            }
          } else s.v = follow(s.v, 0, 8, dt);
          s.bars = [{ label: (o.label || 'Power') + (rounds > 1 ? `  ${s.n}/${rounds}` : ''), v: clamp(s.v), lo, hi }];
          o.onUpdate?.(s, g, dt); if (s.n >= rounds) return { q: award(s.sum / rounds) };
        },
        bot(s, i) { const z = o.zone || [0.65, 0.85]; if (s.cool <= 0 && s.v < (z[0] + z[1]) / 2) i.press(act); else i.release(act); } });
    },

    // Keep a wandering value inside a moving band. { text, label, dur, action, onUpdate }
    steady(o = {}) {
      const dur = lim(o.dur || 7), act = o.action || 'use';
      return g.minigame({ kind: 'steady', buttons: [act], labels: { [act]: o.button || 'Hold' }, state: { v: 0.3, vel: 0, p: 0, good: 0, c: 0.5, text: o.text || `Hold {${act}} to rise, let go to fall` },
        update(s, dt, g, i) {
          const half = (o.width || 0.16) / soft(); s.c = o.center ? o.center(s.t) : 0.5 + 0.28 * Math.sin(s.t * (o.wander || 0.7));
          s.vel = clamp(s.vel + ((i.held[act] || i.y > 0.3) ? 2.2 : -1.8) * dt, -0.9, 0.9); s.v = clamp(s.v + s.vel * dt); if (s.v === 0 || s.v === 1) s.vel = 0;
          s.inside = Math.abs(s.v - s.c) < half; if (s.inside) { s.p += dt / dur; s.good += dt; }
          s.bars = [{ label: o.label || 'Steady', v: s.v, lo: clamp(s.c - half), hi: clamp(s.c + half) }, { label: o.goalLabel || 'Progress', v: s.p }];
          o.onUpdate?.(s, g, dt); if (s.p >= 1) return { q: award(clamp(s.good / s.t * 1.3)) };
        },
        bot(s, i) { if (s.v + s.vel * 0.25 < s.c) i.press(act); else i.release(act); } });
    },

    // Hit the beats. { text, bpm, beats: n | [actions], actions, onBeat(g, i, hit), onUpdate, strict }
    rhythm(o = {}) {
      const acts = o.actions || ['use'], spb = 60 / (o.bpm || 100), n = g.quick ? 3 : o.beats?.length || o.beats || 12;
      const notes = Array.from({ length: n }, (_, k) => ({ t: 1.5 + k * spb * (o.pattern ? 1 : 1) + (o.pattern ? o.pattern[k % o.pattern.length] * spb : 0), a: Array.isArray(o.beats) ? o.beats[k % o.beats.length] : acts[(o.order ? o.order[k % o.order.length] : (k * 7 >> 1)) % acts.length], r: 0 }));
      const win = 0.2 / soft();
      return g.minigame({ kind: 'rhythm', real: true, buttons: acts, labels: o.labels, state: { hits: 0, text: o.text || 'Press as each note reaches the ring', lane: { notes, acts, lead: 1.6 } },
        update(s, dt, g, i) {
          for (const a of acts) if (i.take(a)) { const nt = notes.find(x => !x.r && x.a === a && Math.abs(x.t - s.t) < win); if (nt) { nt.r = Math.abs(nt.t - s.t) < win * 0.45 ? 2 : 1; s.hits++; g.sound(o.sound || 'drum', { rate: 1 + (notes.indexOf(nt) % 4) * 0.12 }); o.onBeat?.(g, notes.indexOf(nt), nt.r); } }
          notes.forEach((nt, k) => { if (!nt.r && s.t - nt.t > win) { nt.r = -1; o.onBeat?.(g, k, 0); } });
          o.onUpdate?.(s, g, dt);
          if (s.t > notes.at(-1).t + 0.6) { const q = s.hits / n; if (o.need && q < o.need && g.level > 0) g.fail(o.failText || 'You lost the beat.'); return { q: award(q, 300), hits: s.hits }; }
        },
        bot(s, i) { for (const nt of notes) if (!nt.r && Math.abs(nt.t - s.t) < 0.03) i.tap(nt.a); } });
    },

    // Tug of war or shoving match: mash to win ground. { text, label, pull, onUpdate(s) s.p in 0..1 }
    tug(o = {}) {
      const act = o.action || 'use';
      return g.minigame({ kind: 'tug', buttons: [act], labels: { [act]: o.button || 'Pull' }, state: { p: o.start ?? 0.4, text: o.text || `Tap {${act}} quickly!` },
        update(s, dt, g, i) {
          const tire = 1 + s.t * 0.08;   // never a dead end
          if (i.take(act)) { s.p += 0.045 * tire; if (tick(s, 'snd', 0.25)) g.sound(o.sound || 'cloth'); }
          if (i.assist && i.held[act]) s.p += 0.22 * tire * dt;
          s.p -= (o.pull || 0.12) * soft() * dt; s.p = clamp(s.p, 0.03, 1); if (g.quick) s.p += dt;
          s.bars = [{ label: o.label || 'Heave!', v: s.p }]; o.onUpdate?.(s, g, dt);
          if (s.p >= 1) { g.sound('prompt_hit'); return { q: award(clamp(1.4 - s.t / 8)) }; }
        },
        bot(s, i) { if (tick(s, 'b', 0.12)) i.tap(act); } });
    },

    // Aim a cursor at targets in the world and throw, swat or shoot. { targets: [at | {at, prop, move}], need, text, from, onHit(g, i, pos), onShot, time, projectile }
    aim(o) {
      const T = o.targets.map((t, i) => ({ i, ...(isSpec(t) ? t : { at: t }) }));
      const need = Math.min(T.length, g.quick ? 1 : o.need || T.length), act = o.action || 'hit';
      for (const t of T) { t.pos = g.pos(t.at); t.base = [...t.pos]; if (t.model || o.model) t.obj = g.addProp(`tgt${g.seq++}`, { model: t.model || o.model, pos: t.pos, size: o.size || [0.6, 0.6, 0.6] }); }
      const cam = o.cam; if (cam) g.cam.shot({ ...cam, blend: cam.blend ?? 0.5 });
      return g.minigame({ kind: 'aim', buttons: [act], labels: { [act]: o.button || 'Throw' }, state: { n: 0, shots: 0, cool: 0, text: o.text || `Aim and press {${act}}`, cursor: { x: 0, y: 0, r: 0.07 }, targets: T },
        update(s, dt, g, i) {
          // cursor lives in a plane through the targets, facing the camera
          const c = g.cam, f = c.forward, r = unit([-f[2], 0, f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
          const live = T.filter(t => !t.hit); for (const t of live) { if (t.move) { t.pos = t.move(s.t, t.base, t.i); if (t.obj) t.obj.pos = [...t.pos]; } }
          const depth = live.length ? live.reduce((a, t) => a + dist(c.pos, t.pos), 0) / live.length : 10, th = Math.tan(viewFov(c.fov, g.aspect) * Math.PI / 360);
          const toScreen = p => { const d = sub(p, c.pos), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; return [(d[0] * r[0] + d[2] * r[2]) / (z * th * g.aspect), (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * th)]; };
          s.screen = toScreen;
          let best = null, bd = (o.radius || 0.16) / soft() * (i.assist ? 1.4 : 1);
          for (const t of live) { const [x, y] = toScreen(t.pos), d = Math.hypot((x - i.cx) * g.aspect, y - i.cy); if (d < bd) { bd = d; best = t; } }
          Object.assign(s.cursor, { x: i.cx, y: i.cy, lock: !!best, marks: live.map(t => toScreen(t.pos)) });
          if (s.cool > 0 && (s.cool -= dt) <= 0) s.v = 0;
          if ((i.take(act) || i.take('use')) && s.cool <= 0) {
            s.cool = o.cool ?? 0.45; s.shots++;
            const to = best ? [...best.pos] : along(along(along(c.pos, f, depth), r, i.cx * th * g.aspect * depth), u, i.cy * th * depth);
            const from = o.from ? g.pos(o.from) : g.player ? g.player.at(0.3, g.player.h * 0.8, 0.4) : along(c.pos, f, 1);
            if (g.player && o.anim !== null) g.player.play(o.anim || 'throw', { dur: 0.45, upper: true });
            g.sound(o.sound || 'whoosh'); o.onShot?.(g, from, to);
            const ball = o.projectile === null ? null : g.addProp(`shot${g.seq++}`, { model: o.projectile || 'ball', pos: from, size: [0.25, 0.25, 0.25] });
            if (best) best.hit = true;
            const land = () => { if (ball) g.removeProp(ball); if (best) { s.n++; g.fx(o.fx || 'bonk', { pos: to }); g.sound(o.hitSound || 'bonk', { pos: to }); if (best.obj) g.removeProp(best.obj); g.score(40); o.onHit?.(g, best.i, to, best); } else { g.fx('dust', { pos: to }); o.onMiss?.(g, to); } };
            if (ball) g.arc(ball, to, o.flight ?? 0.4, { height: o.arc ?? 0.8 }).then(land); else land();
          }
          g.counter(o.label || 'Hits', s.n, need);
          if (s.n >= need) return { q: award(clamp(need / Math.max(1, s.shots))) };
          if (o.time && s.t > o.time) { if (o.failText) g.fail(o.failText); return { q: award(s.n / need * 0.6) }; }
        },
        bot(s, i) { const t = T.find(t => !t.hit); if (!t || !s.screen || s.t < 0.6) return; const [x, y] = s.screen(t.pos); i.cx = follow(i.cx, x, 10, 1 / 30); i.cy = follow(i.cy, y, 10, 1 / 30); if (Math.hypot(i.cx - x, i.cy - y) < 0.05) i.tap(act); },
        end() { g.counter(null); for (const t of T) if (t.obj) g.removeProp(t.obj); if (cam && !o.keepCam) g.cam.follow({ blend: 0.5 }); } });
    },

    // Run, slide or fly along a path, steering around obstacles. The actor is carried along.
    // { path, speed, width, mode: 'run'|'slide'|'fly', obstacles: [{ d | at 0..1, x -1..1, kind, model, w }], pickups, every, actor, chaser, text, onHit, onUpdate, cam, lives }
    course(o) {
      const P = pts(o.path), L = pathLength(P), W = o.width ?? 3, a = g.actor(o.actor) || g.player, fly = o.mode === 'fly', H = o.height ?? 3;
      const speed = (o.speed || 9) * (g.quick ? 4 : 1), obs = [];
      const add = (d, x, y, kind, model) => { const q = alongPath(P, d), pos = offset(q.pos, q.yaw, x * W, fly ? y * H : 0, 0); if (!fly) pos[1] = g.world.heightAt(pos[0], pos[2], q.pos[1] + 2);
        const good = kind === 'get', m = model || (good ? o.pickup || 'keepsake' : o.obstacle || 'rock_big');
        obs.push({ d, x, y, kind, pos, w: good ? 0.9 : o.ow || 1.0, prop: g.addProp(`ob${g.seq++}`, { model: m, pos, yaw: q.yaw, size: good ? [0.5, 0.5, 0.5] : [1.6, kind === 'low' ? 0.7 : 1.8, 1.2], data: { glow: good } }) }); };
      for (const b of o.obstacles || []) add(b.d ?? b.at * L, b.x || 0, b.y || 0, b.kind || 'block', b.model);
      for (const b of o.pickups || []) add(b.d ?? b.at * L, b.x || 0, b.y || 0, 'get', b.model);
      if (o.every) { let k = 0; for (let d = o.every * 1.5; d < L - o.every; d += o.every, k++) { const lane = g.rand.int(-1, 1) * 0.7; add(d, lane, fly ? g.rand.range(-0.6, 0.6) : 0, !fly && o.lows && k % 3 === 2 ? 'low' : 'block'); add(d + o.every / 2, -lane, 0, 'get'); } }
      const mode = a.mode, stance = a.stance; a.stop(); a.mode = 'fixed'; a.stance = o.pose || (fly ? 'fly' : o.mode === 'slide' ? 'slide' : 'run');
      const chaser = o.chaser && g.actor(o.chaser), cmode = chaser?.mode; if (chaser) { chaser.mode = 'fixed'; chaser.stance = o.chaserPose || 'run'; }
      const lives = o.lives ?? 0;
      const res = g.minigame({ kind: 'course', buttons: fly ? ['roar'] : ['jump', 'roar'], labels: { roar: 'Boost', jump: 'Jump' }, state: { d: 0, x: 0, y: 0, jy: 0, vy: 0, hits: 0, got: 0, slowT: 0, boost: 0, gap: o.gap || 10, text: o.text },
        init(s) { g.cam.drive((c, dt) => { const q = alongPath(P, s.d), back = alongPath(P, Math.max(0, s.d - (o.camBack || 6 * clamp(a.pace, 0.5, 4)))), C = o.cam || {};
          const want = s.d < 1 ? offset(a.pos, q.yaw, 0, C.up ?? a.h * 1.6, -(C.back ?? 6 * clamp(a.pace, 0.5, 4))) : offset(along(a.pos, ahead(q.yaw), -(C.back ?? 6 * clamp(a.pace, 0.5, 4))), back.yaw, 0, C.up ?? a.h * 1.6, 0);
          c.pos = s.init ? follow3_(c.pos, want, dt) : want; c.look = offset(a.pos, q.yaw, 0, a.h * 0.7, 6); c.fov = 62 + s.boost * 8; s.init = true; }, { blend: 0.4 }); },
        update(s, dt, g, i) {
          s.x = clamp(s.x + i.x * dt * 1.8, -1, 1);
          if (fly) s.y = clamp(s.y + i.y * dt * 1.6, -1, 1);
          else { if ((i.take('jump') || i.take('use')) && s.jy <= 0) { s.vy = 7; g.sound('jump'); a.play('jump'); } s.vy -= 20 * dt; s.jy = Math.max(0, s.jy + s.vy * dt); }
          if (i.take('roar') && s.boost <= 0 && (s.bc || 0) <= 0) { s.boost = 1; s.bc = 3; g.sound('whoosh_big'); }
          s.boost = Math.max(0, s.boost - dt); s.bc = (s.bc || 0) - dt; s.slowT -= dt;
          const v = speed * (s.slowT > 0 ? 0.55 : 1) * (1 + s.boost * 0.4) * (fly ? 1 : 1 + i.y * 0.15);
          const d0 = s.d; s.d = Math.min(L, s.d + v * dt);
          const q = alongPath(P, s.d), p = offset(q.pos, q.yaw, s.x * W, fly ? s.y * H : 0, 0);
          if (!fly) p[1] = g.world.heightAt(p[0], p[2], q.pos[1] + 2) + s.jy;
          const prevRoll = a.roll; a.pos = p; a.yaw = followAngle(a.yaw, q.yaw, 8, dt); a.speed = fly || o.mode === 'slide' ? 0 : v; a.roll = follow(prevRoll, -i.x * (fly ? 0.5 : 0.12), 5, dt);
          for (const b of obs) if (!b.done && b.d > d0 - 0.01 && b.d <= s.d) {
            b.done = true; const near = Math.abs(b.x - s.x) * W < b.w + a.r * 0.6 && (!fly || Math.abs(b.y - s.y) * H < b.w + 0.8);
            if (!near) continue;
            if (b.kind === 'get') { s.got++; g.removeProp(b.prop); g.score(20); g.sound('pickup', { rate: 1 + (s.got % 8) * 0.07 }); g.fx('sparkle', { pos: b.pos }); o.onGet?.(g, s); }
            else if (!(b.kind === 'low' && s.jy > 0.5)) { s.hits++; s.slowT = 0.8; s.gap -= 3; g.shake(0.5); g.sound('crash_body'); g.fx('bonk', { pos: a.chest }); b.prop.smash({ dir: ahead(q.yaw) }); o.onHit?.(g, s, b); if (lives && s.hits >= lives + (g.level === 0 ? 3 : 0)) g.fail(o.failText || 'One bump too many.'); }
          }
          s.gap = Math.min(o.gap || 10, s.gap + dt * 0.8);
          if (chaser) { const c = alongPath(P, Math.max(0, s.d - s.gap)); chaser.pos = c.pos; if (!fly) chaser.pos[1] = g.world.heightAt(c.pos[0], c.pos[2], c.pos[1] + 2); chaser.yaw = c.yaw; chaser.speed = v; }
          for (const e of o.events || []) if (!e.fired && s.d >= (e.d ?? e.at * L)) { e.fired = true; e.do(g, s); }
          s.bars = [{ label: o.label || '', v: s.d / L }]; if (s.t > 4) s.text = '';
          o.onUpdate?.(s, g, dt);
          if (s.d >= L) return { q: award(clamp(1 - s.hits * 0.2), 300), hits: s.hits, got: s.got };
        },
        bot(s, i) {
          const nx = obs.filter(b => !b.done && b.kind !== 'get' && b.d - s.d < 14).sort((p, q) => p.d - q.d)[0]; let tx = s.x * 0.98;
          if (nx) { if (nx.kind === 'low') { if (nx.d - s.d < 3) i.tap('jump'); } else if (Math.abs(nx.x - s.x) * W < 2) tx = nx.x > 0 ? -0.8 : 0.8; else tx = s.x; }
          i.x = clamp((tx - s.x) * 4, -1, 1); if (fly) i.y = clamp(-s.y * 2 + (nx ? (nx.y > 0 ? -1 : 1) : 0), -1, 1);
        },
        end() { for (const b of obs) g.removeProp(b.prop); for (const e of o.events || []) e.fired = false; a.mode = mode === 'fixed' && !o.stay ? 'walk' : mode; a.stance = stance; a.roll = 0; a.speed = 0; if (chaser) { chaser.mode = cmode; chaser.speed = 0; chaser.stance = 'idle'; } if (!o.keepCam) g.cam.follow({ blend: 0.6, snap: false }); } });
      return res;
    },

    // Free run to a goal with pursuers. { to, chasers: [actor | who], from, speed, text, time, failText, gap }
    async flee(o) {
      const p = g.player, list = (o.chasers || []).map((c, i) => (typeof c === 'string' && !g.actor(c) ? g.add(c, o.from?.[i] || p.at((i - 1) * 1.5, 0, -(o.gap || 10)), { id: `chaser${i}` }) : g.actor(c)));
      const made = list.filter(c => /^chaser\d/.test(c.id));
      if (!g.can('run')) g.kit.add('run');
      let caught = 0; const sp = (o.speed || 4.6) * soft();
      const stop = g.every(dt => { for (const c of list) { const d = flat(c.pos, p.pos); c.mode = 'walk';
        const v = sp * (d > 16 ? 1.5 : d < 5 ? 0.85 : 1) * (caught > 0 ? 0.3 : 1); if (d > 0.8) { c.yaw = turn(c.yaw, heading(c.pos, p.pos), 6 * dt); c.speed = v; c.dir = ahead(c.yaw); c.pos = along(c.pos, c.dir, v * dt); g.world.push(c.pos, c.r); c.settle(dt); }
        if (d < c.r + p.r + 0.3 && caught <= 0) { if (o.gentle) { caught = 2; g.shake(0.4); g.sound('bonk'); o.onCatch?.(g, c); } else if (!g.auto) g.fail(o.failText || 'Caught!'); } } caught -= dt; });
      for (const c of list) c.brain = () => true;
      const t = o.time ? g.timer(o.time, null, o.timeLabel) : null;
      g.music(o.music || 'chase', { energy: 0.9 });
      for (const w of o.via || []) await g.reach(w, { text: o.text, r: o.r || 3, keep: true });
      await g.reach(o.to, { text: o.text || 'Run!', r: o.r || 2.5 });
      stop(); t?.(); for (const c of list) { c.brain = null; c.speed = 0; } if (!o.keep) for (const c of made) c.remove();
      return { q: award(1) };
    },

    // Sneak to a goal past watchers. { to, watchers: [{ actor | who, path: [a, b], at, yaw, sweep }], range, cone, text, onSeen }
    async sneak(o) {
      const p = g.player; g.kit.add('sneak'); p.sneaking = true;
      const W = (o.watchers || []).map((w, i) => { const a = w.actor ? g.actor(w.actor) : g.add(w.who || 'guard', w.at || w.path[0], { id: `watch${i}`, held: w.held }); return { ...w, a, k: 0, yaw0: a.yaw, made: !w.actor }; });
      let alarm = 0, t = 0; const range = (o.range || 9) * (g.level === 0 ? 0.8 : 1), cone = o.cone || 0.7;
      g.hint(o.hint || 'Stay out of sight. {sneak} toggles sneaking.', 5); g.meter('Suspicion', 0);
      const stop = g.every(dt => { t += dt; let seen = false;
        for (const w of W) { if (w.path && !w.a.goal) { w.wait = (w.wait ?? 1) - dt; if (w.wait <= 0) { w.k = (w.k + 1) % w.path.length; w.a.walk(w.path[w.k]); w.wait = w.pause ?? 1.5; } } else if (!w.path) w.a.yaw = w.yaw0 + Math.sin(t * 0.6 + w.yaw0) * (w.sweep ?? 0.8);
          const d = flat(w.a.pos, p.pos), off = Math.abs(Math.atan2(Math.sin(heading(w.a.pos, p.pos) - w.a.yaw), Math.cos(heading(w.a.pos, p.pos) - w.a.yaw)));
          if (d < range * (p.sneaking ? 0.75 : 1.2) && (off < cone || d < 1.8) && g.world.clear(w.a.eye, p.chest)) seen = true; }
        alarm = clamp(alarm + (seen && !g.auto ? dt * 1.1 * soft() : -dt * 0.4)); g.meter('Suspicion', alarm, { color: '#e0603a' });
        if (alarm >= 1) { if (o.onSeen) { alarm = 0; o.onSeen(g); } else g.fail(o.failText || 'You were spotted!'); } });
      for (const w of o.via || []) await g.reach(w, { text: o.text, r: 2.5, keep: true });
      await g.reach(o.to, { text: o.text || 'Sneak past', r: o.r || 2 });
      stop(); g.meter(null); p.sneaking = false; for (const w of W) { w.a.stop(); if (w.made && !o.keep) w.a.remove(); }
      return { q: award(1) };
    },

    // Avoid telegraphed blasts on the ground while doing something else. Returns stop().
    // { every, radius, warn, dmg, fx, sound, from, until, onHit, area }
    hazard(o = {}) {
      let t = o.delay ?? 1.5, hp = o.lives || 5; const live = [], R = o.radius || 2.5, max = hp;
      if (o.lives) g.meter(o.label || 'Nerve', 1);
      const stop = g.every(dt => {
        const p = g.player; if (!p || !g.free) return;
        if ((t -= dt) <= 0) { t = (o.every || 2.5) / soft() * g.rand.range(0.8, 1.2);
          const pos = o.pick ? g.pos(o.pick(g)) : along(p.pos, p.dir, p.speed * 0.6); pos[1] = g.world.heightAt(pos[0], pos[2], p.pos[1] + 1);
          const h = { pos, r: R, t: 0, dur: (o.warn || 1.3) / Math.sqrt(soft()), kind: o.kind || 'fire' }; live.push(h); sys.hazards.push(h); o.onWarn?.(g, h); g.sound(o.warnSound || 'fire_whoosh', { pos, vol: 0.6 }); }
        for (const h of [...live]) if ((h.t += dt) >= h.dur) {
          live.splice(live.indexOf(h), 1); sys.hazards.splice(sys.hazards.indexOf(h), 1);
          g.fx(o.fx || 'fire_burst', { pos: h.pos, scale: R / 2, from: o.from && g.pos(o.from) }); g.sound(o.sound || 'explosion_small', { pos: h.pos }); g.shake(0.35);
          if (flat(h.pos, p.pos) < R * 0.9 && !g.auto) { hp--; g.post.hurt = 0.8; g.postGoal.hurt = 0; p.play('hit_big', { dur: 0.6 }); o.onHit?.(g, hp); if (o.lives) { g.meter(o.label || 'Nerve', hp / max); if (hp <= 0) g.fail(o.failText || 'Singed!'); } }
        }
      });
      return () => { stop(); for (const h of live) sys.hazards.splice(sys.hazards.indexOf(h), 1); if (o.lives) g.meter(null); };
    },

    // Walk together while a conversation plays; companions lead or follow. { path, with: [actors], lines, lead, text }
    async stroll(o) {
      const P = o.path, pals = (o.with || []).map(w => g.actor(w)).filter(Boolean); let done = !o.lines;
      if (o.lines) g.also(async () => { await g.talk(o.lines, { cam: false, look: false, gap: o.gap ?? 0.35 }); done = true; });
      const was = sys.walkOnly; if (o.walk !== false) sys.walkOnly = true;
      pals.forEach((a, i) => { if (!(o.lead && i === 0)) a.follow(g.player, { gap: 1.2, side: i % 2 ? -1.8 : 1.8 }); });
      for (let i = 0; i < P.length; i++) {
        if (o.lead && pals[0]) pals[0].walk(P[i], { speed: 2.2 });
        await g.reach(P[i], { text: o.text || '', r: o.r || 3, keep: true });
        await o.each?.(g, i);
      }
      g.ui.goal = '';
      if (!done && o.waitForLines !== false) { if (o.lead && pals[0]) pals[0].turn(g.player); await g.until(() => done); }
      for (const a of pals) { a.follow(null); } sys.walkOnly = was;
    },

    // A string of timed prompts, each followed by its payoff. [{ label, action, kind, then, before }]
    async sequence(steps, o = {}) {
      let sum = 0;
      for (const [i, s] of steps.entries()) { await s.before?.(g, i); const r = await g.prompt({ ...o, ...s }); sum += r === 'perfect' ? 1 : r === 'good' ? 0.7 : 0; await s.then?.(g, r, i); }
      return { q: sum / Math.max(1, steps.length) };
    },

    // Repeatable search: look through several spots for the right one. { spots: {key: {at, label, right, do}}, text }
    async search(o) {
      const left = { ...o.spots }; let tries = 0;
      for (;;) { const k = await g.pick(left, { text: o.text, hint: o.hint, auto: Object.keys(left).find(k => left[k].right) }); const s = left[k]; delete left[k]; tries++;
        await s.do?.(g); if (s.right || !Object.keys(left).length) { g.ui.goal = ''; return { key: k, q: award(clamp(1.2 - tries * 0.2)) }; } }
    },

    // Carry something from A to B, slower on foot. { from, to, prop, model, text, label, dropLabel, speed }
    async carry(o) {
      const p = g.player, item = o.prop ? g.prop(o.prop) : o.model ? g.addProp(`carry${g.seq++}`, { model: o.model, at: o.from, size: o.size || [0.6, 0.6, 0.6] }) : null;
      await g.use(o.from, o.label || 'Pick up', { text: o.text, anim: 'pick_up' });
      item?.show(false); if (o.hold) p.hold(o.hold); const st = p.stance; p.stance = o.pose || 'carry'; sys.speedMul = o.speed || 0.7; o.onLift?.(g);
      await g.use(o.to, o.dropLabel || 'Put down', { text: o.toText || o.text, anim: 'put_down', r: o.r });
      p.stance = st; sys.speedMul = 1; if (o.hold) p.hold(null);
      if (item) { if (o.prop || o.leave) item.set({ pos: g.pos(o.place || o.to), visible: true }); else g.removeProp(item); }
      g.score(60); return item;
    },
  };
  return G;
}
const isSpec = t => t && typeof t === 'object' && !Array.isArray(t) && Object.hasOwn(t, 'at') && !('yaw' in t && Object.keys(t).every(k => ['at', 'yaw', 'up'].includes(k)));
const follow3_ = (a, b, dt) => mix3(a, b, 1 - Math.exp(-6 * dt));

// 14. Autobahn
import lines from './lines/autobahn.js';
import { K } from './tuning.js';
import { seatCam, roam, talk, pick, act, pose, sip, single, pair, rel, named, ride, shot, bed, fadeIn, fadeOut, hush, clamp, damp, lerp, PI, game, help, bar, dot, panel, spot, near, react, driving } from './lib.js';
import { steady } from './play.js';
import * as art from './art.js';

const gfx = () => import('./gfx/autobahn.js');

// Flip through a crate of records until the right sleeve turns up.
function flip(g, o) {
  const N = art.RECORDS.length, remarks = { 0: 'rec1', 2: 'rec2' };
  return game(g, {
    kind: 'flip', mode: 'move', buttons: { act: 'Take' }, goal: 'Find the Autobahn record', cam: o.cam,
    help: help('A / D to flip through, Space to pull one out', 'Swipe to flip, tap Take', 'Stick to flip, A to take'),
    start(g, G) { G.i = 0; G.rep = 0; G.seen = new Set(); G.wrong = 0; show(G); },
    update(dt, inp, g, G) {
      G.rep -= dt; G.dwell += dt; let d = inp.dir === 'right' || inp.dir === 'down' ? 1 : inp.dir === 'left' || inp.dir === 'up' ? -1 : 0;
      if (!d && Math.abs(inp.x || 0) > 0.5 && G.rep <= 0) d = Math.sign(inp.x);
      if (d) {
        G.rep = inp.dir ? 0.35 : K.flipRepeatSec; const j = clamp(G.i + d, 0, N - 1);
        if (j !== G.i) { G.i = j; g.sfx('paper', 0.5, 0.8 + g.rand() * 0.3); show(G); o.onFlip?.(g, j, d); if (j === N - 1 && !G.found) { G.found = true; g.sfx('reveal', 0.5); g.goal('That’s the one. Pull it out'); } }
        else g.sfx('tick', 0.3);
      }
      if (remarks[G.i] && !G.seen.has(G.i) && G.dwell > 0.5) { G.seen.add(G.i); g.say(remarks[G.i], { now: true }); }
      if (inp.press && G.t > 0.3) {
        if (G.i === N - 1) { G.hit(G.wrong ? 1 : 2, 'That’s the one'); return G.result(); }
        G.wrong++; g.sfx('deny', 0.5); g.toast('No matching shirts on that one.');
      }
      g.hud.track = { label: `${art.RECORDS[G.i][0]}`, draw(c, w, h, C) { const cw = w / N; for (let i = 0; i < N; i++) bar(c, i * cw + 2, i === G.i ? 2 : h * 0.3, cw - 4, i === G.i ? h - 4 : h * 0.7, i === G.i ? C.cream : art.RECORDS[i][2], 3); } };
    },
    auto: (g, G) => (G.t < 1 || (g.speaking && G.t < 12) ? {} : G.i < N - 1 ? (G.rep <= 0 && G.dwell > (remarks[G.i] ? 0.8 : 0.2) ? { dir: 'right' } : {}) : { press: G.dwell > 0.6 }),
  });
  function show(G) { G.dwell = 0; const [a, b] = art.RECORDS[G.i]; g.hud.panel = panel('rec' + G.i, `${G.i + 1} / ${N}`, art.record(G.i), { text: `${a} · ${b}`, wide: true }); }
}

// The drive home: steer round what litters the road and keep an eye on the mirror.
function cruise(g, o) {
  const D = { ...g.x.drive, end: -125 }, car = g.p('car'), bug = g.p('bug'), half = K.driveHalfRoadM - 0.6, narrow = 3.9;
  const glances = [0.1, 0.4, 0.68];
  return game(g, {
    kind: 'cruise', mode: 'drive', buttons: { act: 'Mirror' }, goal: 'Drive home',
    help: help('A / D to steer, hold Space to check the mirror', 'Steer with your left thumb, hold Mirror to look back', 'Stick to steer, hold A to check the mirror'),
    cam: { chase: 'car', dist: 7.5, h: 2.6 },
    skip() { car.x = 1.5; car.z = D.end; car.ry = PI; car.v = 0; },
    start(g, G) {
      Object.assign(G, { x: car.x, z: car.z, v: 8, vx: 0, gi: 0, gl: null, look: false, mercy: 0, gap: 60, chase: g.cam, seen: 0, hz: [] });
      G.chase = { chase: 'car', dist: 7.5, h: 2.6 };
      G.back = shot(() => ({ pos: [car.x - 0.2, 1.7, car.z + 2.8], at: [lerp(car.x, bug.x, 0.7), 0.9, bug.z], fov: 24 }));
      let k = 0;
      for (let z = D.z0 - 70; z > D.end + 20; z -= K.hazardGapM * (0.8 + g.rand() * 0.4)) {
        if (Math.abs(z - 150) < 14 || Math.abs(z + 60) < 14) continue;
        const lane = [-3.2, 0, 3.2][Math.floor(g.rand() * 3)], kind = k % 3 === 2 ? 'slow' : 'cones';
        const id = 'hz' + k++;
        if (kind === 'slow') g.prop(id, k % 2 ? 'sedan' : 'sedan2', [lane, z, PI]);
        else g.prop(id, '@cones', [lane, z, 0]);
        G.hz.push({ id, x: lane, z, kind, p: g.p(id) });
      }
      g.vars.traffic = true;
    },
    update(dt, inp, g, G) {
      const prog = (D.z0 - G.z) / (D.z0 - D.end);
      // glancing
      if (inp.press) G.tap = 1.6; G.tap = (G.tap || 0) - dt;
      const want = !!inp.held || !!inp.altHeld || G.tap > 0;
      if (want !== G.look) { G.look = want; g.camera(want ? G.back : G.chase); g.sfx('whoosh', 0.2, 1.4); g.vars.mirror = want; }
      if (!G.gl && G.gi < glances.length && prog > glances[G.gi]) { G.gl = { t: 0, seen: 0 }; g.sfx('warn', 0.5); g.goal('Something behind you. Check the mirror'); }
      if (G.gl) {
        G.gl.t += dt; if (G.look) G.gl.seen += dt;
        if (G.gl.seen > K.glanceNeedSec) { G.hit(G.gl.t < 3 ? 2 : 1, 'Spotted'); g.say('mirror' + (G.gi + 1), { now: true }); G.gi++; G.gl = null; g.goal('Drive home'); }
        else if (G.gl.t > K.glanceWindowSec * g.ease) { G.miss('Lost sight of it'); g.say('mirror' + (G.gi + 1), { now: true }); G.gi++; G.gl = null; g.goal('Drive home'); }
      }
      // steering; the car wanders while you look away
      const target = (inp.y || 0) < -0.3 ? K.driveCruiseMps * 0.6 : (inp.y || 0) > 0.5 && !inp.thumb ? K.driveMaxMps : K.driveCruiseMps;
      G.v = damp(G.v, target, 1.2, dt);
      const drift = G.look ? Math.sin(G.t * 0.9) * K.glanceDriftMps + 0.6 : 0;
      G.vx = damp(G.vx, (inp.x || 0) * K.driveSteerMps + drift, K.driveSteerRespPerSec, dt);
      G.x += G.vx * dt; G.z -= G.v * dt;
      const lim = G.z < D.turn - 60 ? narrow : half;
      if (Math.abs(G.x) > lim) { G.x = clamp(G.x, -lim, lim); if (Math.abs(G.vx) > 2 && G.mercy <= 0) { g.sfx('bump', 0.5); g.shake(0.2); G.mercy = 0.6; } G.vx = 0; }
      G.mercy -= dt;
      for (const h of G.hz) {
        if (h.kind === 'slow') { h.z -= 7 * dt; h.p.z = h.z; h.p.v = 7; }
        if (!h.hit && Math.abs(h.z - G.z) < (h.kind === 'slow' ? 4.2 : 1.8) && Math.abs(h.x - G.x) < K.hazardHitM + 0.4) {
          h.hit = true; G.v *= K.bumpSlowMul; g.shake(0.5); g.rumble(0.6, 150);
          if (h.kind === 'slow') { g.sfx('crunch', 0.7); g.sfx('horn', 0.6); G.vx = (G.x < h.x ? -1 : 1) * 6; h.p.x += (G.x < h.x ? 1 : -1) * 0.8; g.burst('spark', [G.x, 0.6, G.z - 2], { n: 14 }); }
          else { g.sfx('thud', 0.8); g.sfx('clank', 0.4, 1.4); h.p.data.hit = 1; }
          if (G.mercy <= 0) G.miss(h.kind === 'slow' ? 'Fender bender' : 'Cones!'); G.mercy = K.mercySec;
        }
        if (!h.passed && h.z > G.z + 4) { h.passed = true; if (!h.hit) { g.award(15); if (Math.abs(h.x - G.x) < 3) { g.award(15); g.sfx('whoosh', 0.3); } } }
      }
      car.x = G.x; car.z = G.z; car.v = G.v; car.steer = G.vx / K.driveSteerMps; car.ry = PI - G.vx * 0.022; car.rz = damp(car.rz, G.vx * 0.006, 6, dt);
      // the tail
      G.gap = damp(G.gap, G.gi || G.gl ? K.tailGapM - G.gi * 4 : 70, 0.8, dt);
      bug.x = damp(bug.x, G.x * 0.6 + Math.sin(G.t * 0.5), 1.5, dt); bug.z = G.z + G.gap; bug.ry = PI; bug.v = G.v;
      g.loop('engine', 0.45, 0.8 + G.v / 30); g.hud.speed = Math.round(G.v * 2.237);
      g.vars.gap = G.gap; g.vars.bugX = bug.x - G.x;
      const gl = G.gl;
      g.hud.track = { label: gl ? 'Check the mirror!' : G.look ? 'Rear-view mirror' : 'Keep an eye out', pips: [G.gi, 3], draw(c, w, h, C) {
        const mw = w * 0.5, x0 = w * 0.25; bar(c, x0, 3, mw, h - 6, gl ? C.rust : 'rgba(120,150,180,.35)', 12);
        c.fillStyle = 'rgba(40,40,44,.8)'; c.beginPath(); c.moveTo(x0 + mw * 0.2, h - 5); c.lineTo(x0 + mw * 0.46, h * 0.4); c.lineTo(x0 + mw * 0.54, h * 0.4); c.lineTo(x0 + mw * 0.8, h - 5); c.fill();
        const s = clamp(30 / G.gap, 0.3, 1.6) * h * 0.16; dot(c, w / 2 - (bug.x - G.x) * 6, h * 0.55, s, '#4a90e0');
        if (gl) bar(c, x0 + 8, h - 9, (mw - 16) * (gl.seen / K.glanceNeedSec), 5, C.cream, 2);
      } };
      if (G.z <= D.end) { if (G.gi < 3) g.say('mirror3', { now: true }); return G.result(); }
    },
    auto(g, G) {
      let tx = 1.5; const h = G.hz.filter(h => !h.hit && h.z < G.z + 3 && h.z > G.z - 40).sort((a, b) => b.z - a.z)[0];
      if (h && Math.abs(h.x - tx) < 2.6) tx = h.x > 0 ? h.x - 3.2 : h.x + 3.2;
      if (h && Math.abs(h.x - G.x) >= 2.6) tx = G.x;
      return { x: clamp((tx - G.x) * 0.8, -1, 1), held: !!G.gl && G.gl.t > 0.5 };
    },
    end(g, r, G) { for (const h of G.hz || []) g.drop(h.id); g.vars.mirror = false; g.vars.traffic = false; car.rz = 0; car.steer = 0; for (let i = 1; i <= 3; i++) g.block('mirror' + i); },
  });
}

export default {
  lines,
  scenes: [
    {
      id: 'loft', title: 'Knox Harrington', set: 'loft', look: 'dusk', music: 'avant', amb: 'gallery', gfx,
      me: ['dude_cardigan', 'start'],
      cast: { knox: ['seat1', 'sitRead', { hold: 'notebook' }], maude: ['back', 'idle', { model: 'maude_day', hidden: true }] },
      need: ['late_crate', 'late_sculpture', 'late_canvas', 'late_record', 'drink', 'handset', 'bottle_v', 'bottle_k', 'carton'],
      *run(g) {
        const me = g.me, knox = g.a('knox'), maude = g.a('maude');
        // dressing placed off the shared anchors
        g.prop('crate', 'late_crate', g.rel('records', 0, 0.75, PI));
        const midp = g.pos('mid');
        const free = (dx, dz) => g.w.free(g.rel(midp, dx, dz), 1.1);
        // the built loft has art of its own
        const built = g.has('sculpt');
        if (!built) g.setInside('warm');
        const sc = built ? g.rel('sculpt', 0, 1.3, PI) : g.prop('sculpt', 'late_sculpture', { ...free(-3.2, -2.5), ry: 0.6 }, { solid: [0.35, 0.35, 1] });
        const cv = built ? g.rel('art', 0, 2.6, PI) : g.prop('canvas', 'late_canvas', { ...free(3.4, -1.5), ry: midp.ry - 0.9 }, { solid: [0.6, 0.3, 1] });
        g.camera(named(g, 'wide', { push: 0.1, sec: 6 }));
        const by = built ? g.w.free(g.rel('seat1', 0.9, 1.8)) : spot(g, 'seat2', 0, 1.0);
        yield 2.5;
        g.camera(null);
        yield g.go(by, 'See who’s in', { r: 2.2 });
        me.place(by);
        me.face(knox, true);
        g.mark('knox');
        const K1 = () => single('knox', { from: 'me', a: built ? -0.5 : 0.4 }), D1 = (f = 'knox') => single('me', { from: f, a: built && f === 'knox' ? 0.5 : -0.4 }), M1 = () => single('maude', { from: 'me', a: 0.4 });
        yield talk(g, 'knox', {
          0: [built ? named(g, 'seats', { fov: 46 }) : pair('me', 'knox'), () => { knox.pose('sit').hold(null); }], 1: [K1(), act('knox', 'offerUp')],
          2: [() => { me.sit('seat2', 'sitSlouch'); }, built ? named(g, 'seats', { fov: 40 }) : pair('me', 'knox', { side: -1 })], 3: [K1(), act('knox', 'point')],
        });
        yield 0.5; me.stand(spot(g, 'seat2', 0, 0.8));
        g.mark('bar');
        yield roam(g, [
          { at: 'bar', label: 'Fix yourself a drink' },
          { at: spot(g, sc, 0, 1.3, PI), label: 'Study the sculpture', opt: true, line: 'find1', *do() { me.face(sc); g.camera(rel(g, sc, [1.6, 1.8, 2.6], [0, 1.4, 0], { fov: 45, safe: true })); yield g.talk('find1'); g.camera(null); } },
          { at: built ? 'art' : spot(g, cv, 0, 1.5, PI), label: 'Study the painting', opt: true, line: 'find2', *do() { me.face(cv); g.camera(built ? rel(g, cv, [1.0, 1.9, 4.6], [0, 2.0, 0], { fov: 50 }) : rel(g, cv, [1.2, 1.6, 2.8], [0, 1.5, 0], { fov: 45, safe: true })); yield g.talk('find2'); g.camera(null); } },
        ], { goal: 'The bar’s just there' });
        me.place('bar', 'pour');
        const bottles = ['bottle_v', 'bottle_k', 'carton']; me.hold(bottles[0]);
        yield g.mix({ goal: 'Mix a White Russian', cam: single('me', { a: 1.3, d: 2.2, h: 0.1, fov: 45, drop: 0.35 }), onPart(g, i) { if (bottles[i]) me.hold(bottles[i]); } });
        me.pose('idle').hold('drink'); g.sfx('ice');
        yield talk(g, 'who', { 0: single('knox', { a: 0.3, d: 2.4 }), 1: [() => me.face(knox, true), D1()], 2: K1(), 3: [D1(), sip('me')], 4: [K1(), pose('knox', 'sitLaugh')] });
        knox.pose('sit');
        // Maude sweeps in
        g.mark('maude');
        const here = g.w.free(g.rel('talk2', 0, 0));
        maude.place(near(g, 'talk', 'back', 8)).show(); g.sfx('door', 0.6);
        const w = maude.walk('talk', { speed: 2.2 });
        me.walk(here, { speed: 1.8 });
        const eye = g.up(near(g, 'talk', 'back', -3, 1.2), 0, 1.6, 0);
        g.camera(shot(() => ({ pos: eye, at: [maude.x, maude.y + 1.4, maude.z], fov: 40, dof: 0.4 })));
        yield g.till(() => w.done, 4.5);
        maude.place('talk'); me.place(here); me.face(maude, true); maude.face(me, true);
        const two = () => pair('me', 'maude');
        yield talk(g, 'maude', { 0: two(), 1: [D1('maude'), act('me', 'shrug')], 2: M1(), 3: [D1('maude'), act('me', 'point')], 4: [M1(), pose('maude', 'arms')], 5: [two(), pose('maude', 'idle')] });
        yield talk(g, 'uli', { 0: M1(), 1: [single('me', { from: 'maude', a: -0.3, d: 1.4, fov: 30 }), act('me', 'doubletake')], 2: M1(), 3: [() => { maude.face(knox); }, single('maude', { from: 'knox', a: 0.5, d: 2.4 })], 4: [() => { maude.face(me); maude.act('point', 1.4); }, two()] });
        g.mark('records');
        yield g.use('records', 'Look through the records', { goal: 'Find the Autobahn album' });
        me.hold(null).place('records', 'search');
        for (const b of ['rec1', 'rec2']) g.block(b);
        g.vars.flip = 0;
        yield flip(g, { cam: rel(g, 'records', [-0.4, 1.35, 0.05], [-0.4, 0.78, 0.8], { fov: 50, dof: 0.3 }), onFlip(g, j) { g.vars.flip = j; } });
        g.vars.flip = null;
        g.quiet(); me.pose('inspect').hold('late_record'); g.setMusic('techno'); g.sfx('reveal');
        yield g.read('Autobahn', 'Nagelbett, 1978. Three men in identical red shirts, staring down a motorway.', { art: art.sleeve, say: 'rec3', kind: 'screen' });
        g.mark('theory');
        maude.place(near(g, me, 'mid', 1.8)); me.pose('idle').face(maude, true);
        yield talk(g, 'theory', {
          0: two(), 1: D1('maude'), 2: [M1(), pose('maude', 'hips')], 3: D1('maude'),
          giggle() { knox.pose('sitLaugh'); g.sfx('laugh', 0.5, 1.3); g.camera(single('knox', { a: 0.2, d: 2.2 })); return (function* () { yield 1.3; })(); },
          4: [D1('maude'), act('me', 'point')], 5: [M1(), pose('maude', 'idle')],
        });
        yield talk(g, 'money', { 0: M1() });
        yield pick(g, [['complex', 2, { 0: [D1('maude'), act('me', 'shrug')], 1: [two(), act('me', 'facepalm')] }], ['honest', 1, { 0: D1('maude'), 1: M1() }]], { who: 'maude' });
        g.mark('phone');
        yield talk(g, 'phone', {
          0: [M1(), () => { knox.stand(spot(g, 'phone', 0.6, 0)); knox.hold('handset').pose('phone'); g.sfx('phone', 0.7); }],
          1: [single('knox', { a: 0.5, d: 2.6 }), () => { knox.face(maude, true); }],
          2: M1(), 3: [D1('maude'), act('me', 'facepalm')], 4: M1(), 5: single('me', { from: 'maude', a: -0.3, d: 1.3, fov: 30 }),
        });
        knox.hold(null).pose('idle'); maude.walk('phone', { speed: 2.4 });
        g.camera(single('me', { a: 0.5, d: 2.6, fov: 40, push: -0.8, sec: 6 }));
        yield 1.5; maude.place('phone', 'phone').hold('handset'); knox.walk(spot(g, 'phone', 1, -0.3));
        yield g.say('italian'); me.act('shrug'); yield 1; yield fadeOut(g);
      },
    },
    {
      id: 'doctor', title: 'A thorough check-up', set: 'doctor', look: 'day', inside: 'fluor', amb: 'room', gfx,
      cams: { close: { pos: [0.95, 1.52, 1.15], at: [0.42, 1.5, -0.2], fov: 23, dof: 0.9 }, knee: { pos: [1.15, 1.25, 1.75], at: [0.2, 1.0, 0.25], fov: 46, dof: 0.4 } },
      opts: { ins: { bake: [0.8, 0.92, 1.1], lamp: [0.85, 0.95, 1.05] }, look: { sat: 0.8, tint: [0.96, 1, 1.06] } },
      me: ['dude_cardigan', 'patient', 'sitExam', { hold: 'phones', eyes: true }], cast: { doctor: ['doc', 'idle'] }, need: ['late_reflex', 'clipboard'],
      *run(g) {
        const me = g.me, doc = g.a('doctor');
        g.camera(named(g, 'close', { push: 0.1, sec: 8 })); fadeIn(g, 0.8);
        yield 1; g.say('doc');
        g.mark('breathe');
        yield g.charge({ goal: 'Breathe for the doctor', verb: 'Breathe in', n: 2, sec: K.breathSec, band: [0.6, 0.9], under: 'Shallow', over: 'Too deep',
          onFill(g, v) { me.v.b = v; g.vars.breath = v; }, onHit() { g.sfx('heartbeat', 0.5); g.burst('breath', g.up(me, 0, 1.2, 0.2), { n: 4 }); } });
        me.tilt[0] = 0; yield hush(g, 5);
        me.v.b = 0; me.v.k = 0;
        // the Dude's right knee, and where the doctor stands to tap it
        const knee = g.rel(me, -0.17, 0.45), by = g.rel(me, -0.75, 0.85); by.ry = Math.atan2(knee.x - by.x, knee.z - by.z);
        g.camera('side'); yield doc.walk(by, { speed: 1.3 }); doc.place(by, 'late_tap').hold('late_reflex');
        doc.v.at = [0, me.y + 0.52, Math.hypot(knee.x - by.x, knee.z - by.z)]; doc.v.k = 0.6;
        g.say('doc2'); g.camera('knee');
        g.mark('reflex');
        for (let i = 0; i < 2; i++) {
          g.tween(doc.v, { k: 1 }, 0.4); yield 0.8 + g.rand() * 0.8;
          yield g.tween(doc.v, { k: 0 }, 0.08, 'in'); g.sfx('tick', 0.8, 0.6); g.sfx('bump', 0.3, 1.6); g.tween(doc.v, { k: 0.6 }, 0.3);
          const r = yield react(g, 'Kick', { goal: 'Reflex test', sec: K.reflexSec, good: 'Good reflexes', bad: 'Sluggish' });
          if (r.ok) { g.sfx('boing', 0.25, 1.5); g.over(0.5, u => { me.v.k = Math.sin(Math.min(1, u * 1.0) * PI) ** 0.6; }, 'linear'); }
        }
        doc.pose('idle');
        yield hush(g, 4);
        doc.hold('clipboard').walk('doc'); g.camera('close'); yield 1.2;
        g.mark('complete');
        yield talk(g, 'doc3', {
          0: 'close', 1: [named(g, 'close', { fov: 21 }), () => { me.shut(false).hold(null); me.act('point', 1.4); }],
          *snap() { doc.place('doc2').face(me, true); doc.hold(null).pose('hands'); g.camera(single('doctor', { from: 'me', a: 0.3, d: 1.6, h: -0.3 })); yield 0.5; g.sfx('slap', 0.9, 1.5); g.shake(0.15); yield 0.5; },
          2: [named(g, 'close', { fov: [24, 17], sec: 3 }), () => { me.feel('fear'); }],
        });
        me.feel('fear'); g.sfx('dun', 0.6); yield 0.7; g.fadeV = 1; g.sfx('scratch', 0.6); yield 0.6;
      },
    },
    {
      id: 'drive', title: 'The blue Beetle', set: 'boulevard', look: 'day', music: 'road', amb: 'city', gfx, open: true,
      opts: { shadowExt: 40, look: { fog: 0.0016, smog: 0.4 } },
      me: ['dude_cardigan', 'start', 'drive', { seat: ['car', 0] }],
      props: { car: ['torino_wreck', 'start'], bug: ['beetle', [1, 0, 370, PI]], bin: ['late_dumpster', 'bin'] },
      need: ['late_cone', 'sedan', 'sedan2', 'taxi', 'wvan'],
      *run(g) {
        const me = g.me, car = g.p('car'), bug = g.p('bug'), bin = g.p('bin');
        g.camera(ride('car', [1.75, 1.2, 0.75], [0.4, 1.12, -0.3], 38, { dof: 0.4 }));
        const roll = g.tick(dt => { car.z -= 8 * dt; car.v = 8; });
        car.z += 40; bed(g, 'engine', 0.3, 0.9);
        yield g.say('drive'); roll(); bed(g, 'engine', 0);
        g.mark('cruise');
        yield cruise(g, {});
        yield hush(g, 3);
        // coffee in the lap
        g.mark('swerve');
        g.camera(ride('car', [1.75, 1.2, 0.75], [0.4, 1.12, -0.3], 38, { dof: 0.4 }));
        let v = 12, x = car.x;
        const keep = g.tick(dt => { car.z -= v * dt; car.v = v; });
        g.sfx('splat'); g.burst('coffee', g.up(car, 0.4, 1.0, 0), { n: 20, s: 0.6 }); g.say('drop', { now: true }); g.shake(0.4); me.act('flinch', 1);
        yield 1.3; keep();
        g.setMusic('chase'); g.say('swerve'); g.sfx('horn'); g.sfx('skid');
        const z0 = car.z, end = g.pos('crash'), span = z0 - (end.z + 22);
        bug.hide();
        yield steady(g, {
          kind: 'swerve', sec: K.swerveSec * 0.8, pull: K.swervePullPerSec, push: K.swervePushPerSec, zone: K.swerveZone, goal: 'Wrestle the car straight', label: 'Hot coffee!', verb: 'fight the wheel', slip: 'Swerving!', done: 'Nearly had it',
          cam: shot(() => ({ pos: [car.x * 0.6, 2.6, car.z + 8], at: [car.x * 0.8, 1, car.z - 6], fov: 55 })),
          onKick() { g.sfx(g.rand() < 0.5 ? 'horn' : 'skid', 0.5); },
          onSlip() { g.shake(0.3); g.burst('smoke', [car.x, 0.3, car.z + 2], { n: 6 }); },
          onMove(g, p, inside, dt, G) {
            const u = Math.min(1, G.t / (K.swerveSec * 0.8)); x = damp(x, 0.6 + p * 2.8, 6, dt);
            car.x = x; car.z = z0 - span * u; car.v = span / (K.swerveSec * 0.8); car.ry = PI - p * 0.3; car.rz = p * 0.05; car.steer = p;
            g.loop('engine', 0.5, 1.3); if (Math.abs(p) > 0.5 && g.rand() < 0.2) g.burst('smoke', [car.x, 0.2, car.z + 2], { n: 2, s: 0.8 });
          },
        });
        // into the bin
        g.setMusic(null); g.camera('crash'); g.sfx('skid'); car.rz = 0; car.steer = 0;
        const sx = car.x, sz = car.z, sr = car.ry;
        yield g.over(1.5, u => { car.x = lerp(sx, end.x, u); car.z = lerp(sz, end.z, u); car.ry = lerp(sr, end.ry - 2 * PI * Math.round((end.ry - sr) / (2 * PI)), u); car.v = 14; }, 'linear');
        car.v = 0; g.sfx('crash'); g.sfx('clang', 0.9, 0.7); g.shake(0.9); g.freeze(90); g.slow(0.6, 0.4);
        const hitAt = g.up(car, 0, 0.8, 2.6); g.burst('glass', hitAt, { n: 30 }); g.burst('paper', g.up(bin, 0, 1.4, 0), { n: 30, s: 2 }); g.burst('dust', hitAt, { n: 16, s: 1.5 });
        bin.move([bin.x + 0.5, bin.z - 1.3], { sec: 0.5, ease: 'out', ry: bin.ry + 0.6 });
        g.over(0.8, u => { car.rx = Math.sin(u * 14) * 0.04 * (1 - u); });
        g.effect('steam', 'steam', g.up(car, 0, 1, 2), { s: 1.6 });
        yield 2.5;
        g.mark('after');
        g.camera(rel(g, car, [1.8, 1.2, 0.6], [0.4, 1.12, -0.3], { fov: 38, dof: 0.5 }));
        yield talk(g, 'crash');
        g.sfx('cardoor'); me.stand('out'); me.face(0, true); me.act('headshake');
        g.camera(rel(g, me, [1.0, 1.75, 2.6], [0, 1.5, 0], { fov: 40, dof: 0.4 }));
        yield 1; yield talk(g, 'gone'); yield 0.8; yield fadeOut(g);
      },
    },
    {
      id: 'homework', title: 'The Louisiana Purchase', set: 'cabin', look: 'day', amb: 'suburb', quiet: true,
      me: ['dude_cardigan', 'driver', 'sitCar'], need: ['sheet'],
      *run(g) {
        driving(g, 0, 'suburb');
        g.camera(seatCam('me')); yield 1;
        g.mark('search');
        yield g.mash({ goal: 'Something’s wedged in the seat', verb: 'Dig it out', sec: 1.6, sfx: 'crinkle', done: 'Got it', onFill(g, v) { g.me.tilt[1] = -v * 0.15; } });
        g.me.tilt[1] = 0; g.me.hold('sheet'); g.sfx('paper');
        const B = g.block('homework');
        yield g.read('Found in the seat', 'A crumpled page of ninth-grade history.', { art: art.homework, kind: 'hand', say: [B[0]] });
        g.hud.panel = panel('hw', '', art.homework);
        g.setMusic('noir');
        yield talk(g, [B[1]], { 0: seatCam('me', true, 0.6) });
        g.hud.panel = null; yield 1; yield fadeOut(g);
      },
    },
  ],
};

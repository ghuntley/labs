// 8. The Ringer
import lines from './lines/ringer.js';
import { EASE, HELP, K, PI, act, bed, cam, clamp, cover, cut, damp, dampAngle, driving, endure, extra, facing, fadeIn, fadeOut, game, grade, headOf,
  heard, help, key, later, lengthOf, lerp, mid, one, part, pick, roam, say, shot, talk, view, wrap } from './lib.js';
import { Cruise, Wrestle, trafficPlan } from './road.js';

const gfx = () => import('./gfx/common.js');
const roadGfx = () => import('./gfx/road.js');
const MOON = { sun: [35, 150], sunCol: [0.45, 0.6, 1.0], sunI: 1.0, env: 0.65, exp: 1.8, fill: [0.1, 0.14, 0.26], fog: 0.006, fogCol: [0.012, 0.02, 0.045], tint: [0.9, 0.98, 1.15], moon: 1 };
const HERO = { data: { lit: true, hero: true } };

// ------------------------------------------------------------------ in the cabin
// Walter drives on the left (x < 0), the Dude rides on the right.
function seat(who, o = {}) {
  let c = null;
  return shot((dt, g, S) => {
    const a = g.who(who);
    if (!c || (S && !c.real) || c.held !== a.held) {
      const H = headOf(g, who, S), s = H[0] < 0 ? -1 : 1;
      c = { real: !!S, pos: [a.held === 'cellphone' ? H[0] - s * 0.05 : -s * 0.1 + H[0] * 0.5, H[1] + 0.03, -2.0], at: [H[0], H[1] - 0.08, H[2]], t: 0, held: a.held };
    }
    c.t += dt; const u = o.push ? EASE.inOut(clamp(c.t / (o.sec || 6), 0, 1)) * o.push : 0;
    return { pos: c.pos, at: c.at, fov: (o.fov || 26) * (1 - u), dof: 0.5 };
  });
}
const BOTH = () => cam([0, 1.1, -2.6], [0, 0.95, -0.3], 32, { dof: 0.3 });
const cabinCams = () => {
  const D = seat('me'), W = seat('walter');
  return { D, W, Dt: seat('me', { fov: 20 }), Wt: seat('walter', { fov: 20 }), B: BOTH(), by: { dude: D, walter: W, uli: D } };
};

function* ring(g) { g.sfx('cellphone', 0.7); yield 0.9; }
function answer(g) { const me = g.me; g.p('phone').hide(); me.hold('cellphone').pose('sitCarPhone'); g.sfx('click', 0.6); }
function hangUp(g) { const me = g.me; me.hold(null).pose('sitCar'); g.p('phone').show(); g.sfx('hangup', 0.6); }

// Keep Walter quiet while the kidnapper talks. Each time he draws breath, shush him.
function hush(g, block, plan, C) {
  const me = g.me, w = g.a('walter'), len = lengthOf(g, block);
  return game(g, {
    kind: 'hush', mode: 'tap', buttons: { act: 'Shush' }, goal: 'Keep Walter quiet on the call', help: HELP.tap('shush Walter whenever he winds up'), cam: C.B,
    start(g, G) { G.talk = say(g, block, plan, { now: true }); G.next = 0.4; G.wind = -1; G.calm = 0; G.n = 0; G.win = K.hushWindowSec * g.window; },
    update(dt, inp, g, G) {
      G.calm -= dt;
      if (G.calm <= 0 && me.over) me.overlay(null);
      if (G.wind < 0) {
        if ((G.next -= dt) <= 0 && (G.t < len - 0.5 || G.n < 2)) { G.wind = 0; G.n++; w.look('me'); w.feel('outraged'); w.act('point', 1.2); g.sfx('warn', 0.5); g.hud.prompt = 'Shush Walter!'; }
        else if (inp.press) g.sfx('tick', 0.3);
      } else {
        G.wind += dt;
        if (inp.press) {
          G.hit(G.wind < G.win * 0.5 ? 2 : 1, 'Shushed'); G.wind = -1; G.next = K.hushEverySec * (0.8 + g.rand() * 0.4); G.calm = 0.7;
          me.overlay('shush'); me.look('walter'); w.look('none'); w.feel('irritated'); w.act('no', 0.8); g.sfx('whoosh', 0.4, 1.4); g.hud.prompt = '';
          g.after(0.7, () => me.look('none'));
        } else if (G.wind > G.win) {
          G.miss('Walter butted in'); G.wind = -1; G.next = K.hushEverySec; w.act('fist', 1); w.feel(null); g.sfx('jab', 0.6); g.sfx('horn', 0.3); g.shake(0.25); me.act('flinch', 0.7); g.hud.prompt = '';
        }
      }
      g.hud.track = { kind: 'bar', label: G.wind >= 0 ? 'Walter’s about to speak!' : 'Listen to the caller', v: G.wind >= 0 ? 1 - G.wind / G.win : 1, calm: true, kick: G.wind >= 0 ? 1 : 0 };
      if ((G.talk.done && G.wind < 0 && G.n >= 2) || G.t > len + 6) return G.result();
    },
    auto: (g, G) => ({ press: G.wind > 0.35 }),
    skip() { say(g, block, plan); },
    end() { me.overlay(null); me.look('none'); w.look(null); w.feel(null); },
  });
}

// ------------------------------------------------------------------ outside
function chaseCam(car, o = {}) {
  let x = null, yaw = car.ry;
  return shot((dt, g, S) => {
    if (x === null || Math.abs(x - car.x) > 8) { x = car.x; yaw = car.ry; }
    x = damp(x, car.x, 5, dt); yaw = dampAngle(yaw, car.ry, 3, dt);
    const sp = clamp((car.v - 15) / 20, 0, 1), d = (o.d || K.driveCamDistM) + sp, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const px = x - fx * d, pz = car.z - fz * d;
    return { pos: [px, Math.max(car.y, g.w.height(px, pz)) + (o.h || K.driveCamHeightM), pz], at: [car.x + fx * 8, car.y + 0.6, car.z + fz * 8], fov: 58 + sp * 8 * (S ? S.opts.motion : 1), roll: -(car.steer || 0) * 0.015 };
  });
}
const FLEET = ['sedan', 'sedan2', 'taxi', 'sedan', 'sedan2', 'wvan'];

// Weave up the freeway. o: { from, to, exit, goal, label }
function freeway(g, o) {
  const car = g.p('car'), R = g.x.road, ramp = g.route('exit');
  const end = o.exit ? R.exit : o.to;
  return game(g, {
    kind: 'freeway', mode: 'drive', buttons: { act: 'Floor it' }, goal: o.goal, cam: chaseCam(car),
    help: help('A / D to steer, W or Space to floor it, S to brake', 'Steer with your thumb. Hold Floor it for speed.', 'Stick to steer, RT or A to floor it'),
    start(g, G) {
      const plan = trafficPlan(g.rand, R.lanes, o.from, end + (o.exit ? 120 : 40));
      // traffic moves on while we catch it, so start it further back
      plan.forEach((c, i) => { c.z = o.from - (o.from - c.z) * (1 - c.v / K.driveCruiseMps); c.p = g.prop('t' + i, FLEET[i % FLEET.length], [c.x, 0.04, c.z, PI], { data: { lit: true } }); });
      G.C = new Cruise({ x: car.x, z: o.from, lo: R.lanes[0] - 1.2, hi: R.lanes[3] + 1.2, ease: g.ease, traffic: plan });
      G.near = 0; G.off = null;
      if (o.exit) g.vars.guide = true;
    },
    update(dt, inp, g, G) {
      const C = G.C;
      if (G.off !== null) { // committed to the ramp
        G.off += C.v * dt; C.v = damp(C.v, 20, 1, dt);
        const q = ramp.at(G.off); car.x = damp(car.x, q.x, 4, dt); car.z = q.z; car.ry = dampAngle(car.ry, q.ry, 5, dt); car.v = C.v; car.steer = damp(car.steer, 0.3, 3, dt);
        for (const c of C.traffic) { c.z -= c.v * dt; c.p.z = c.z; }
        g.loop('engine', 0.45, 0.8 + C.v / 30); g.hud.speed = Math.round(C.v * 2.237);
        if (G.off > G.off0 + 90) return G.result();
        return;
      }
      if (o.exit && C.z < R.ramp) C.hi = lerp(R.lanes[3] + 1.2, R.edge + 5, clamp((R.ramp - C.z) / 160, 0, 1));
      for (const e of C.step(dt, inp)) {
        if (e.k === 'bump') { g.shake(0.5); g.rumble(0.6, 150); g.sfx('crunch', 0.7); g.sfx('horn', 0.6); g.burst('spark', [(C.x + e.c.x) / 2, 0.6, C.z - 2], { n: 16 }); if (e.scored) G.miss('Fender bender'); }
        else if (e.k === 'scrape') { g.shake(0.25); g.sfx('bump', 0.5); g.burst('spark', [C.x + e.side, 0.5, C.z], { n: 8 }); }
        else if (e.k === 'near') { G.near++; g.sfx('passby', 0.5); g.award(25); if (G.near % 3 === 1) G.hit(2, 'Clean pass'); else G.hits++; }
        else { g.award(10); g.sfx('whoosh', 0.2, 0.8); }
      }
      for (const c of C.traffic) { c.p.x = damp(c.p.x, c.x, 4, dt); c.p.z = c.z; c.p.v = c.v; c.p.hidden = Math.abs(c.z - C.z) > 260; }
      Object.assign(car, { x: C.x, z: C.z, y: 0.04, v: C.v, steer: C.vx / K.driveSteerMps, ry: PI - C.vx * 0.018 });
      car.rz = damp(car.rz, C.vx * 0.005, 6, dt);
      g.loop('engine', 0.5, 0.8 + C.v / 30); g.hud.speed = Math.round(C.v * 2.237);
      g.meter(o.label || 'North on the 405', (o.from - C.z) / (o.from - end));
      if (o.exit && C.z < R.ramp + 60 && !G.told) { G.told = true; g.goal('Take the Simi Valley Road exit on the right'); g.hint(help('Steer right onto the ramp', 'Steer right onto the ramp')); g.sfx('goal', 0.5); }
      if (C.z <= end) {
        if (!o.exit) return G.result();
        const made = C.x > R.lanes[3] - 1.5;
        if (made) G.hit(C.x > R.edge ? 2 : 1, 'Made the exit');
        else { G.miss('Missed it!'); say(g, 'exit', {}, { now: true }); g.sfx('skid', 0.8); g.shake(0.4); }
        G.off = G.off0 = ramp.project(car).s; g.hint('');
      }
    },
    auto(g, G) { const C = G.C; return C.auto(o.exit && C.z < R.ramp + 40 ? [R.edge + 2] : R.lanes, o.exit && C.z < R.ramp + 150 ? R.lanes[3] : undefined); },
    skip() { car.z = end; },
    end(g, r, G) { for (const c of G.C.traffic) c.p.remove(); car.rz = 0; car.steer = 0; g.vars.guide = false; },
  });
}

// Keeps the car rolling along the country road between games.
function roller(g) {
  const car = g.p('car'), M = g.vars.roll = { v: K.throwSpeedMps, want: K.throwSpeedMps, x: car.x, on: true, yaw: 0, sway: 0, t: 0, limit: -1e9 };
  g.tick(dt => {
    if (!M.on) return;
    M.t += dt; M.v = damp(M.v, car.z < M.limit ? 1 : M.want, 1.5, dt); car.z -= M.v * dt;
    const px = car.x; car.x = damp(car.x, M.x + Math.sin(M.t * 2.2) * M.sway, 3, dt); const vx = (car.x - px) / Math.max(dt, 1e-3);
    car.v = M.v; car.ry = PI - clamp(vx * 0.03, -0.3, 0.3) + M.yaw; car.steer = clamp(vx / 6, -1, 1); car.y = Math.max(0.05, g.w.height(car.x, car.z));
    car.rz = damp(car.rz, clamp(vx * 0.012, -0.08, 0.08), 6, dt);
    bed(g, 'engine', M.v > 0.5 ? 0.4 : 0, 0.7 + M.v / 25);
  });
  return M;
}

// Throw the ringer as the car crosses the middle of the bridge.
function toss(g, M) {
  const car = g.p('car'), R = g.x.road, mid = (R.b0 + R.b1) / 2, span = (R.b0 - R.b1);
  return game(g, {
    kind: 'toss', mode: 'tap', buttons: { act: 'Throw' }, goal: 'Throw the ringer off the bridge', help: HELP.tap('throw in the middle of the bridge'),
    cam: shot(() => ({ pos: [car.x - 5, 3.4, car.z + 8], at: [car.x - 1.5, 0.3, car.z - 6], fov: 55 })),
    start(g, G) { car.z = mid + K.throwSpeedMps * 3.2; M.v = M.want = K.throwSpeedMps; G.z0 = car.z; g.hud.marks = [{ x: -6, y: 1, z: mid, h: 1 }]; },
    update(dt, inp, g, G) {
      const err = (car.z - mid) / M.v, win = K.throwGoodMs / 1000 * g.window;
      if (car.z < R.b0 && !G.on) { G.on = true; g.sfx('thud', 0.5); g.shake(0.15); }
      g.loop('roll', G.on ? 0.5 : 0, 1.4);
      g.hud.prompt = Math.abs(err) < win ? 'Now!' : '';
      const L = G.z0 - (mid - span), at = z => (G.z0 - z) / L;
      g.hud.track = { kind: 'zone', label: 'Throw', pos: at(car.z), lo: at(mid + win * M.v), hi: at(mid - win * M.v), sweet: at(mid) };
      if ((inp.press && G.t > 0.3) || err < -win * 1.5) {
        const q = inp.press ? grade(err, K.throwPerfectMs, K.throwGoodMs, g.window) : 0;
        if (q) G.hit(q, q === 2 ? 'Perfect drop' : 'Close enough'); else G.miss(err > 0 ? 'Too early' : 'Too late');
        return G.result({ q });
      }
    },
    auto: () => ({ press: car.z - mid < 1 }),
  });
}

// Fight the wheel from the passenger seat until the car reaches the crash.
function wrestle(g, M) {
  const car = g.p('car'), R = g.x.road, stop = R.crash + 28;
  return game(g, {
    kind: 'wrestle', mode: 'move', buttons: {}, goal: 'Wrestle the car straight', help: HELP.lr('fight the wheel'), cam: chaseCam(car, { d: 7, h: 2.4 }),
    start(g, G) {
      G.W = new Wrestle({ ease: g.ease, window: g.window, rand: g.rand }); G.z0 = car.z; G.warn = 0;
      M.want = clamp((car.z - stop) / K.wrestleSec, 7, 18); say(g, 'wheel', {}, { now: true });
    },
    update(dt, inp, g, G) {
      const { ok, jolt } = G.W.step(dt, inp.x || 0);
      if (jolt) { g.sfx('skid', 0.5, 0.9 + g.rand() * 0.3); g.shake(0.2); g.rumble(0.3, 100); }
      M.x = 0.8 + G.W.pos * K.wrestleSpanM; M.yaw = -G.W.vel * 0.12;
      car.data.dust = Math.abs(car.x) > R.half - 0.6 || Math.abs(G.W.vel) > 1.2;
      G.warn -= dt;
      if (Math.abs(G.W.pos) > 0.85 && G.warn <= 0) { G.warn = 1.8; G.miss('Off the road!'); g.sfx('crunch', 0.5); g.shake(0.35); g.burst('earth', g.up(car, 0, 0.3, 1), { n: 10 }); }
      g.loop('roll', ok ? 0.1 : 0.5, 1.6);
      g.hud.track = { kind: 'balance', label: 'Hold it straight', pos: G.W.pos / 2 + 0.5, lo: 0.5 - G.W.zone / 2, hi: 0.5 + G.W.zone / 2, prog: (G.z0 - car.z) / (G.z0 - stop) };
      if (car.z <= stop || G.t > K.wrestleSec + 4) { const k = G.W.out / G.t; G.hit(k < 0.4 ? 2 : 1, k < 0.4 ? 'Held it together' : 'Held on, barely'); return G.result(); }
    },
    auto: (g, G) => ({ x: G.W.auto() }),
    end() { M.yaw = 0; car.data.dust = false; g.block('wheel'); },
  });
}

const CABIN = { set: 'cabin', look: 'night', amb: 'car', gfx, me: ['dude_jacket', 'rider', 'sitCar', { fixed: true }], cast: { walter: ['driver', 'drive', { model: 'walter_camo', fixed: true }] } };
const CABPROPS = { phone: ['cellphone', [0.02, 0.33, -0.45, 0.4], { rx: -PI / 2 }], case: ['case', [0.45, 0.34, 0.75, 0.3], { rx: -PI / 2 }] };

export default {
  lines,
  spare: ['royal', 'exit'],
  scenes: [
    {
      id: 'handover', title: 'The handover', set: 'manor', look: 'night', tags: ['library'], music: 'heist', amb: 'hall', gfx,
      me: ['dude_jacket', [0.5, 2.0, 0]], cast: { brandt: [[-0.4, 1.5, 0], 'idle'] },
      need: ['case', 'cellphone'],
      *run(g) {
        const me = g.me, br = g.a('brandt'); key(g, 0.2, '#ffc890'); me.v.grime = 0.25;
        g.camera(cam([0.3, 1.5, 11.5], [0, 1.4, 2], 45, { to: [0.3, 1.5, 12.2], sec: 10 })); fadeIn(g, 1);
        br.walk([-0.5, 8.5], { speed: 1.3, direct: true }); me.walk([0.6, 8.0], { speed: 1.3, direct: true });
        yield talk(g, part(g, 'brief', 0, 1), { keep: true });
        br.place(facing(g, [-0.6, 6.5], [0.7, 6.2])); me.place(facing(g, [0.7, 6.2], [-0.6, 6.5]));
        const C = cover(g, 'me', 'brandt', { side: 1, d: 1.9 });
        yield talk(g, part(g, 'brief', 1), { by: C.by, 0: act('brandt', 'point'), 1: [C.ta, act('me', 'shrug')], keep: true });
        g.mark('case');
        br.walk('cabinet', { speed: 1.8 }); g.after(2.5, () => br.hold('case')); g.camera(null);
        yield roam(g, [
          { at: 'cabinet2', label: 'Collect the ransom', r: 1.8 },
          { at: [0, 1.2], label: 'Listen at the study door', opt: true, r: 1.5, do: function* () { g.sfx('groan', 0.25, 0.8); g.toast('Muffled opera and what might be sobbing. Best not knock.'); yield 1.6; } },
          { at: [1.2, 10.3], label: 'Check the grandfather clock', opt: true, r: 1.4, do: function* () { g.sfx('gong', 0.3); me.act('flinch'); g.toast('Running a little fast. Like everyone tonight.'); yield 1.4; } },
        ], { goal: 'Follow Brandt to the ransom' });
        br.place(facing(g, [3.1, 2.2], [1.8, 3.0])).hold('case'); me.place(facing(g, [1.8, 3.0], [3.1, 2.2]));
        const K2 = cover(g, 'me', 'brandt', { side: -1, d: 1.9 });
        g.camera(K2.w); yield 0.6;
        yield g.press('Take the case', { goal: 'One million dollars, allegedly' });
        br.hold(null); me.hold('case'); g.sfx('take', 0.7); g.sfx('clank', 0.3, 1.3);
        yield talk(g, 'case', { by: K2.by, 0: [K2.w, act('brandt', 'offerUp')], 1: [K2.tb, act('brandt', 'offerUp'), () => g.sfx('dun', 0.4)], 2: [K2.ta, act('me', 'flinch')], 3: [K2.B({ d: 1.4, fov: 28, push: 0.15 }), () => g.sfx('dun', 0.5, 0.9)], keep: true });
        br.pose('idle');
        me.walk([0, 14], { speed: 1.5 }); g.camera(view(g, 'back')); yield 2;
        yield fadeOut(g, 0.8);
      },
    },
    {
      id: 'pickup', title: 'Sobchak Security', set: 'early_sobchak', look: 'night', music: 'caper', amb: 'city', gfx,
      me: ['dude_jacket', 'start', 'drive', { seat: ['car', 0], fixed: true }],
      cast: { walter: ['walter', 'idle', { model: 'walter_camo', hold: 'ringer', fixed: true }], x1: extra('patron', [-15, -8.6, 0.4], 'lean') },
      props: { car: ['torino', [4, 24, PI]], van: ['wvan', 'van'] }, need: ['ringer'],
      *run(g) {
        const me = g.me, w = g.a('walter'), car = g.p('car'); key(g, 0.25, '#ffd8a8');
        w.place([-6.2, 0.15, -8.4, 0.2]);
        g.camera(cam([8, 2.2, 20], [-8, 2.4, -8], 55, { to: [6, 2.0, 16], sec: 6 })); fadeIn(g, 1);
        bed(g, 'engine', 0.3, 0.9); car.v = 8;
        const path = g.route([[4, 24], [3, 14], [-1, 6], [-5.6, 1], [-6, -4.2]]);
        yield g.over(5, u => { const q = path.at(u * path.len); Object.assign(car, { x: q.x, z: q.z, ry: q.ry }); car.v = 8 * (1 - u); }, 'out');
        car.place([-6, -4.2, PI]); car.v = 0; bed(g, 'engine', 0.15, 0.7);
        g.mark('pickup');
        // Walter marches up to the driver's window
        const side = g.rel(car, 1.55, -0.2, -PI / 2);
        g.camera(cam([-10.5, 1.6, -1.0], [-6.8, 1.4, -6.5], 45));
        yield w.walk([[-7.6, -7.2], side], { speed: 1.8, face: car });
        w.place(side);
        const W = cam([-7.3, 1.3, -2.0], [-7.6, 1.5, -4.0], 42, { dof: 0.4 }), D = cam([-8.4, 1.3, -4.9], [-6.4, 1.15, -3.9], 34, { dof: 0.4 });
        me.look('walter'); w.look('me');
        yield talk(g, 'pickup', { 0: [cam([-9.6, 1.5, -2.2], [-7, 1.3, -4.1], 45), later(1.5, () => g.camera(W))], 1: [W, act('walter', 'offerUp')], 2: [D, () => w.hide()], keep: true });
        g.camera(cam([-10.5, 1.6, -1.0], [-6.8, 1.3, -4.5], 45)); w.show();
        yield g.press('Scoot over', { goal: 'Walter insists on driving' });
        yield cut(g, () => { me.board('car', 1); w.hold(null).board('car', 0); me.look(null); w.look(null); g.sfx('cardoor', 0.8); g.camera(cam([2, 1.4, 6], [-6, 1, -3], 45)); });
        bed(g, 'engine', 0.35, 1.1); g.sfx('skid', 0.4);
        yield g.over(1.0, u => { car.z = -4.2 + u * 4; car.x = -6 + u * 1.5; car.ry = PI - u * 1.2; });
        const out2 = g.route([[-4.5, -0.2], [-1, 1.5], [3, 8], [4, 20], [6, 34]]);
        g.over(3.5, u => { const q = out2.at(u * out2.len); Object.assign(car, { x: q.x, z: q.z, ry: q.ry }); car.v = 10; }, 'in');
        g.setMusic('road'); yield 2.4; yield fadeOut(g, 0.6);
      },
    },
    {
      id: 'north', title: 'North on the 405', set: 'freeway', look: 'night', opts: { look: { fog: 0.0035, exp: 1.7 } }, music: 'road', amb: 'freeway', gfx: roadGfx,
      me: ['dude_jacket', 'start', 'sitCar', { seat: ['car', 1] }], cast: { walter: ['start', 'drive', { model: 'walter_camo', seat: ['car', 0] }] },
      props: { car: ['torino', 'start', HERO] }, need: FLEET, vars: { beam: 'car', beamI: 120 },
      *run(g) {
        const car = g.p('car');
        g.camera(shot(() => ({ pos: [car.x + 4.5, 1.4, car.z + 5], at: [car.x - 1, 1.2, car.z - 6], fov: 50 }))); fadeIn(g, 0.8);
        bed(g, 'engine', 0.4, 1.4); car.v = K.driveCruiseMps;
        const go = g.tick(dt => { car.z -= K.driveCruiseMps * dt; });
        g.banner('The 405 North', 'Waiting for the call');
        yield 2.5; go(); bed(g, 'engine', 0);
        g.mark('drive');
        yield freeway(g, { from: car.z, to: -150, goal: 'Head north and wait for the call' });
        g.camera(chaseCam(car)); g.tick(dt => { car.z -= car.v * dt; });
        yield fadeOut(g, 0.8);
      },
    },
    {
      ...CABIN, id: 'calls', title: 'The calls', music: 'tension',
      props: { ...CABPROPS, laundry: ['early_laundry', [0.42, 0.47, -0.7, 0], { hidden: true }] }, need: ['cellphone'],
      vars: { drive: { speed: 27, road: 'freeway', traffic: 1, fill: 1.8, lights: 1.2 } },
      *run(g) {
        const me = g.me, w = g.a('walter'), C = cabinCams(), L = g.p('laundry');
        driving(g, 27, 'freeway'); key(g, 0.1, '#ffd0a0', { dist: 1.2, side: 0.5, up: 0.3 });
        g.camera(C.B); fadeIn(g, 0.6); yield 0.8;
        g.mark('laundry');
        yield g.press('Open the ringer', { goal: 'See what’s in Walter’s case' });
        g.sfx('click', 0.8); L.show(); me.pose('sitCarLap');
        const LAP = cam([0.02, 1.27, -0.8], [0.42, 0.55, -0.68], 58, { dof: 0.2 });
        yield talk(g, 'undies', { by: C.by, 0: [LAP, later(1.6, () => g.camera(C.D))], 1: act('walter', 'nod'),
          2: [C.Dt, later(2.5, () => { L.hide(); me.pose('sitCar'); g.sfx('click', 0.7); }, true)], 3: act('walter', 'point'), keep: true });
        g.mark('million');
        yield talk(g, 'million', { by: C.by, 0: [C.B, act('walter', 'shrug')], 1: [C.Dt, act('me', 'doubletake')], 2: [seat('walter', { push: 0.2 }), act('walter', 'point')], 3: [C.Dt, act('me', 'slam')], 4: act('walter', 'point'), keep: true });
        g.mark('call1');
        g.camera(C.B); yield ring(g); g.sfx('cellphone', 0.7);
        yield g.press('Answer the phone', { goal: 'The kidnappers are calling', sec: 4 });
        answer(g); me.look('none');
        yield talk(g, 'call1', { by: C.by, 0: C.B, 2: act('me', 'nod'), keep: true });
        yield talk(g, 'us', { 0: [C.Dt, () => { g.sfx('sting', 0.4); me.feel('panic'); }], keep: true });
        yield pick(g, [['driver', 2, { 0: [C.D, act('me', 'shrug')], keep: true }], ['royal', 0, { 0: [C.D, act('me', 'facepalm')], keep: true }]], { who: 'me', prompt: 'Cover your slip', sec: 9 });
        me.feel(null);
        yield talk(g, 'shutup', { by: C.by, 0: [C.Dt, act('me', 'flinch')], 1: [C.B, act('walter', 'fist'), () => g.shake(0.2)], 2: C.Dt, 3: act('me', 'no'), keep: true });
        g.sfx('hangup', 0.8); g.sfx('beep', 0.4); me.pose('sitCar'); me.look(null);
        yield talk(g, part(g, 'hungup', 0, 1), { by: C.by, 0: [C.D, act('me', 'shake')], keep: true });
        hangUp(g);
        g.mark('call2');
        g.camera(C.B);
        yield endure(g, part(g, 'hungup', 1), { 0: act('walter', 'shrug') }, { goal: 'Get a grip while you wait for them to call back', how: 'breathe', verb: 'Breathe', label: 'Nerves', every: 1.4, good: 'Zen again', ok: 'Still twitchy', onJab: () => me.act('shake', 0.7) });
        yield 0.8; yield ring(g);
        yield talk(g, 'call2', { by: C.by, 0: [C.W, () => g.sfx('cellphone', 0.5)], 1: act('me', 'point'), 2: [C.Wt, act('walter', 'shrug')], keep: true });
        answer(g); me.look('none');
        yield hush(g, part(g, 'funny', 0, 1), {}, C);
        yield talk(g, part(g, 'funny', 1), { 0: [C.Dt, act('me', 'headshake')], keep: true });
        hangUp(g); me.look(null);
        yield fadeOut(g, 0.6);
      },
    },
    {
      id: 'exit', title: 'The exit', set: 'freeway', look: 'night', opts: { look: { fog: 0.0035, exp: 1.7 } }, music: 'road', amb: 'freeway', gfx: roadGfx,
      me: ['dude_jacket', 'start', 'sitCar', { seat: ['car', 1] }], cast: { walter: ['start', 'drive', { model: 'walter_camo', seat: ['car', 0] }] },
      props: { car: ['torino', [4.35, 200, PI], HERO] }, need: FLEET, vars: { beam: 'car', beamI: 120 },
      *run(g) {
        fadeIn(g, 0.6); g.mark('exit');
        yield freeway(g, { from: 200, exit: true, goal: 'Find the Simi Valley Road exit', label: 'To the exit' });
        const car = g.p('car'), ramp = g.route('exit'); let d = ramp.project(car).s;
        g.camera(chaseCam(car)); g.tick(dt => { d += 20 * dt; const q = ramp.at(d); Object.assign(car, { x: q.x, z: q.z, ry: q.ry, v: 20 }); });
        yield heard(g, 3); yield fadeOut(g, 0.8);
      },
    },
    {
      ...CABIN, id: 'plan', title: 'The master plan', look: 'dark', music: 'heist',
      props: { ...CABPROPS }, need: ['cellphone', 'case'],
      vars: { drive: { speed: 18, road: 'country', traffic: 0, fill: 2.2, lights: 1 } },
      *run(g) {
        const me = g.me, w = g.a('walter'), C = cabinCams();
        driving(g, 18, 'country'); key(g, 0.14, '#8aa8ff', { dist: 1.2, side: 0.6, up: 0.4 });
        g.camera('road'); fadeIn(g, 0.8); yield 1.8;
        g.mark('plan');
        yield talk(g, part(g, 'plan', 0, 4), { by: C.by, 0: [C.B, act('walter', 'nod')], 1: act('me', 'shrug'), 2: [seat('walter', { push: 0.2 }), act('walter', 'fist')], 3: [seat('me', { fov: 22, push: 0.15 }), act('me', 'clap')], keep: true });
        g.camera(C.B);
        yield endure(g, part(g, 'plan', 4), { 0: act('walter', 'point') }, { goal: 'Sit through another war story', how: 'tune Walter out', verb: 'Tune out', label: 'Patience', good: 'Serenely elsewhere', ok: 'Heard every word' });
        g.mark('call3');
        g.setMusic('tension');
        yield ring(g); answer(g); me.look('none');
        yield hush(g, 'call3', {}, C);
        hangUp(g); me.look(null);
        yield talk(g, 'nohand', { by: C.by, 0: [C.B, () => w.look('me')], 1: [C.Dt, act('me', 'shrug')], 2: [C.W, act('walter', 'headshake')], 3: [C.Dt, act('me', 'slam'), () => g.shake(0.2)], keep: true });
        driving(g, 14, 'country');
        yield talk(g, part(g, 'throw', 0, 2), { by: C.by, 0: [C.B, act('walter', 'point')], 1: [C.D, act('me', 'no')], keep: true });
        yield fadeOut(g, 0.3);
      },
    },

    {
      id: 'bridge', title: 'The bridge', set: 'early_canyon', look: 'dark', opts: { look: MOON, shadowExt: 24 }, tags: ['fence'], music: 'chase', amb: 'night', gfx: roadGfx,
      me: ['dude_jacket', 'start', 'sitCar', { seat: ['car', 1], fixed: true }],
      cast: { walter: ['start', 'drive', { model: 'walter_camo', seat: ['car', 0], fixed: true }], rider: ['start', 'sitBike', { model: 'kiefer', hidden: true, fixed: true }] },
      props: { car: ['torino', 'start', HERO], ringer: ['@decoy', 'start', { hidden: true, s: 1.6 }], bike: ['early_bike', [-8, 0, 0, PI], { hidden: true, data: { lit: true, bike: true } }] },
      need: ['case', 'parcel', 'torino_wreck'], vars: { beam: 'car' },
      *run(g) {
        const me = g.me, w = g.a('walter'), car = g.p('car'), R = g.x.road, M = roller(g), rg = g.p('ringer');
        const moon = (i = 0.12, o = {}) => key(g, i, '#90b0ff', { dist: 2.5, r: 10, ...o });
        const on = (eye, at, fov) => shot(() => ({ pos: g.up(car, ...eye), at: g.up(car, ...at), fov, dof: 0.2 }));
        const WIND = on([0.1, 1.32, 2.6], [0.1, 1.08, -0.3], 30), WALT = on([0.6, 1.3, 2.2], [0.45, 1.08, -0.3], 28), DUDE = on([-0.5, 1.3, 2.2], [0.0, 1.05, -0.3], 28);
        moon();
        car.z = 245; M.v = M.want = 6;
        g.camera(cam([-3, 1.2, 215], () => [car.x, 1, car.z], 45, { dof: 0 })); fadeIn(g, 0.4);
        yield 1.2;
        g.camera(chaseCam(car));
        yield talk(g, part(g, 'throw', 2), { keep: true });
        g.mark('toss');
        const r = yield toss(g, M);
        // out it goes
        const [x0, , z0] = g.up(car, 1.0, 1.1, -0.2), mid = (R.b0 + R.b1) / 2;
        rg.place([x0, 1.1, z0, 0]).show(); g.sfx('whoosh', 0.8);
        moon(0.6, { c: '#c0d0ff', dist: 2 });
        const z1 = r.q ? mid : z0 - 8, y1 = g.w.height(-9, z1), wet = y1 < -4, yE = wet ? -4.2 : y1;
        g.camera(shot(() => ({ pos: [rg.x - 1.5, Math.max(rg.y + 1.6, yE + 3), rg.z + 4.2], at: [rg.x, Math.max(rg.y, yE + 0.5), rg.z], fov: 55, dof: 0 })));
        g.slow(0.8, 0.6);
        yield rg.move([-9, yE, z1, 1], { sec: 1.5, arc: 3, spin: 9 });
        g.sfx(wet ? 'splashbig' : 'thud', 0.8); g.burst(wet ? 'splash' : 'dust', [-9, yE, z1], { n: 24, s: 2 });
        rg.hide(); yield 0.5;

        // Walter bails
        g.mark('bail');
        car.z = R.b1 - 10; M.v = M.want = 4.5; M.limit = 30;
        g.camera(WALT); moon(0.2, { dist: 1.5, side: 0.4, up: 0.2, r: 5 }); bed(g, 'wind', 0.35);
        const lunge = () => { me.mount('car', -0.22, -0.12, -0.28, 0, 'sitLunge'); me.v.wheel = [0.64, 0.95, 0.5]; };
        yield talk(g, part(g, 'roll', 0, 3), { 0: [WALT, () => { g.sfx('cardoor', 0.8); g.shake(0.2); w.act('point'); }],
          1: [DUDE, () => { lunge(); M.sway = 0.5; }],
          2: [WALT, () => { me.hide(); w.hold('parcel').pose('sitBail'); }], keep: true });
        lunge(); me.show(); w.hold('parcel').pose('sitBail'); M.sway = 0.5;
        g.camera(WIND);
        yield g.press('Grab the wheel', { goal: 'Walter is letting go', sec: 3 });
        g.sfx('skid', 0.6); g.shake(0.4);
        yield talk(g, part(g, 'roll', 3), { 0: [on([1.9, 1.35, 0.9], [0.4, 1.05, -0.2], 34), () => me.hide()], keep: true });
        me.show(); bed(g, 'wind', 0); M.sway = 0; M.limit = -1e9; M.x = 1.85;
        // the roll
        const from = g.rel(car, 1.2, -0.3);
        w.stand([from.x, from.z, PI / 2]); w.hold(null).pose('lieRoll');
        moon(0.7, { dist: 2, up: 1.2 });
        g.camera(shot(() => ({ pos: [w.x - 2.6, 1.0, w.z - 3.2], at: [w.x, 0.4, w.z], fov: 50, dof: 0 })));
        g.sfx('thud', 0.9); g.shake(0.3); g.burst('dust', [from.x, 0.3, from.z], { n: 16, s: 1.5 });
        yield g.over(1.6, u => { w.b.x = lerp(from.x, -3.2, u); w.b.z = from.z - u * 5; w.v.spin = u * 14; }, 'out');
        w.pose('lieFront'); w.b.ry = PI;
        g.camera(cam([w.x - 1.8, 0.8, w.z - 3], [w.x, 0.4, w.z], 45, { dof: 0 }));
        for (let i = 0; i < 3; i++) { g.sfx('gunshot', 0.25, 0.7); g.burst('muzzle', [w.x, 0.3, w.z - 1.2], { n: 1, s: 0.25 }); yield 0.25; }
        moon();
        g.mark('wheel');
        yield wrestle(g, M);
        g.quiet();
        // into the pole
        M.on = false; bed(g, 'engine', 0.4, 1.3);
        const [px, pz] = R.pole, end = [px - 1.6, pz + 2.3], sx = car.x, sz = car.z, ry0 = car.ry, ry1 = Math.atan2(end[0] - sx, end[1] - sz);
        moon(0.5, { dist: 4, up: 2, r: 14 }); g.vars.beamI = 90;
        g.camera(shot(() => ({ pos: [car.x - 6, 2.0, car.z - 3.5], at: [car.x + 0.5, 1.0, car.z - 0.8], fov: 52, dof: 0 })));
        g.sfx('skid', 0.9); car.data.dust = true;
        let broke = false;
        yield g.over(1.8, u => {
          car.x = lerp(sx, end[0], u * u * 0.4 + u * 0.6); car.z = lerp(sz, end[1], u); car.ry = ry0 + wrap(ry1 - ry0) * Math.min(1, u * 2); car.v = 14; car.y = Math.max(0, g.w.height(car.x, car.z));
          if (!broke && car.x > 10) { broke = true; g.tag('fence', false); g.tag('broken'); g.sfx('smash', 0.8); g.burst('dust', [11, 0.8, car.z], { n: 20, s: 2 }); }
        }, 'linear');
        g.tag('fence', false); g.tag('broken');
        car.v = 0; car.rz = 0; car.data.dust = false; bed(g, 'engine', 0);
        g.sfx('crash', 1); g.sfx('glass', 0.7); g.shake(0.9); g.rumble(1, 300); g.freeze(80);
        g.burst('glass', g.up(car, 0, 1, 2.5), { n: 16 }); g.burst('spark', g.up(car, 0, 0.8, 2.6), { n: 16 });
        car.model = 'torino_wreck';
        g.effect('steam', 'smoke', g.up(car, 0, 1.1, 2.2), { s: 0.5 });
        g.vars.beamI = 60;
        yield 1.4;
        // the getaway
        g.mark('gone');
        g.setMusic(null);
        const bike = g.p('bike'), rider = g.a('rider');
        moon(0.3); me.stand([3.5, R.crash - 2, PI]); me.hold('case'); g.sfx('cardoor', 0.7);
        bike.place([-1.5, 0.05, R.crash + 40, PI]).show(); rider.mount('bike', 0, 0, 0, 0, 'sitBike').show();
        bed(g, 'bike', 0.5, 1.1);
        let bz = bike.z; const ride = g.tick(dt => { bz -= (bz > R.crash - 30 ? 22 : 9) * dt; bike.z = bz; bike.x = -1.5; if (bz < R.z1) { bike.hide(); rider.hide(); } });
        g.camera(cam([2.5, 1.3, R.crash - 8], [0, 1.2, R.crash + 10], 50, { dof: 0 }));
        yield 1.6; g.sfx('passby', 0.8, 1.3); yield 0.6;
        me.place([1.5, R.crash - 6, PI]); me.overlay('waveCase');
        g.camera(shot(() => ({ pos: [me.x + 1.2, 1.6, me.z - 4], at: [me.x, 1.6, me.z], fov: 45 })));
        me.run([1.2, R.crash - 30], { speed: 3.6, direct: true });
        const AWAY = shot(() => ({ pos: [me.x + 1.6, 1.8, me.z + 4.5], at: [-1, 1.0, me.z - 40], fov: 45 }));
        yield talk(g, 'gone', { 0: later(2.2, () => g.camera(AWAY)), 1: [() => { me.stop(); me.overlay(null); me.pose('deflated'); bed(g, 'bike', 0.1); }, one('me', { a: 0.4, d: 2.2, fov: 36, free: true })], keep: true });
        me.stop(); me.overlay(null); ride(); bike.hide(); rider.hide(); bed(g, 'bike', 0);
        // aftermath
        const z = me.z;
        me.pose('idle');
        w.place([0.2, z + 5, PI], 'idle'); w.v.dust = 0.12; w.v.grime = 0.6; w.gait = 'limp';
        g.camera(cam([0.8, 1.6, z - 3.6], [0.7, 1.5, z], 40, { dof: 0.3 }));
        yield w.walk([0.2, z + 0.2], { speed: 1.6, direct: true, face: PI });
        w.place([0.2, z + 0.2, PI]); me.look('none'); w.look('none');
        yield talk(g, 'bowl', { 0: [cam([0.7, 1.6, z - 3.0], [0.7, 1.55, z], 36, { dof: 0.4 }), act('walter', 'brush')], keep: true });
        me.act('nod', 1.2); g.setMusic('mellow'); yield 1.8;
        yield fadeOut(g, 1.5);
      },
    },
  ],
};

// 15. Is This Your Homework?
import lines from './lines/larry.js';
import { K } from './tuning.js';
import { seatCam, roam, talk, say, pick, act, pose, look, single, pair, rel, named, shot, cam, bed, fadeIn, fadeOut, hush, clamp, damp, lerp, PI, game, help, bar, dot, panel, extra, forever, driving, key, grade, metronome, toward } from './lib.js';
import { heave } from './play.js';
import * as art from './art.js';

const gfx = () => import('./gfx/larry.js');
// A true Valley night: black sky, hard cool light on the players, warm windows behind.
const NIGHT = { look: { skyI: 0.45, exp: 1.4, sunI: 0.35, sunCol: [0.8, 0.85, 1.0], env: 0.55, fog: 0.004, fogCol: [0.018, 0.018, 0.022], city: [0.03, 0.022, 0.02], stars: 0.1, moon: 0, lightK: 2.0, fill: [0.1, 0.1, 0.12], con: 1.14 } };
const ARROW = { left: '◀', right: '▶', up: '▲', down: '▼' };

// Follow Marty's figures with the matching direction while Walter tries to get your attention.
function recital(g, o) {
  const M = o.clock, marty = g.a('marty'), walter = g.a('walter'), me = g.me;
  const FIG = { left: [1, -1.3], right: [0, 1.2], up: [3, 0], down: [2, -0.4] };
  const order = o.order;
  return game(g, {
    kind: 'recital', mode: 'move', buttons: { act: o.hush ? 'Shush' : 'Nod' }, goal: o.goal,
    help: o.hush ? help('Arrows to follow the dance, Space to shush Walter', 'Swipe to follow the dance, tap Shush for Walter', 'Stick to follow the dance, A to shush Walter') : help('Arrows to follow Marty’s moves', 'Swipe to follow Marty’s moves', 'Stick to follow Marty’s moves'),
    cam: o.cam,
    start(g, G) {
      const b0 = Math.ceil(M.beat) + 3;
      G.notes = order.map((d, i) => ({ d, b: b0 + i * 3, done: 0, hush: o.hush && i % 3 === 2 }));
      G.len = (b0 + order.length * 3 - 1);
      if (o.say) say(g, o.say, o.plan || {}, { now: true });
      G.heat = 0.2;
    },
    skip() { if (o.say) g.say(o.say); },
    update(dt, inp, g, G) {
      const now = M.beat, win = K.danceWindowMs / 1000 * g.window;
      let d = inp.dir && FIG[inp.dir] ? inp.dir : null;
      for (const n of G.notes) {
        const err = (now - n.b) * M.spb;
        if (!n.shown && err > -1.6) {
          n.shown = true;
          if (n.hush) { g.sfx('warn', 0.4); walter.act('fist', 1.5).pose('sitAngry'); g.cue('glare'); }
          else { const [m, x] = FIG[n.d]; marty.v.m = m; marty.move([x, 0.6, -4.2, 0], { sec: 1.4 }); g.cue('figure', n.d); }
        }
        if (n.done) continue;
        if (Math.abs(err) <= win) {
          const ok = n.hush ? inp.press : d === n.d || (inp.press && (!o.hush || inp.thumb || g.assist));
          if (ok) {
            n.done = Math.max(1, grade(err, K.dancePerfectMs, K.danceWindowMs, g.window));
            if (n.hush) { G.hit(n.done, 'Shhh'); me.act('no', 0.8); walter.pose('sit'); G.heat = 0.2; }
            else { G.hit(n.done, n.done === 2 ? 'Profound' : 'Moving'); me.act('nod', 0.7); g.sfx('chime', 0.2, 1 + (n.b % 4) * 0.12); }
            d = null; break;
          }
        } else if (err > win) {
          n.done = -1;
          if (n.hush) { G.miss('Too loud, Walter'); G.heat = 1; g.sfx('murmur', 0.4); o.stare?.(true); g.after(2, () => o.stare?.(false)); walter.pose('sit'); }
          else { G.misses++; g.judge(0, 'Lost the thread'); }
        }
      }
      const sec = now * M.spb;
      g.hud.track = { label: o.hush ? 'Follow the dance · shush on the red marks' : 'Follow the dance', draw(c, w, h, C) {
        const hx = 40, lead = 2.4; bar(c, 0, h * 0.3, w, h * 0.4, C.dim);
        c.strokeStyle = C.cream; c.lineWidth = 3; c.beginPath(); c.arc(hx, h / 2, h * 0.42, 0, 7); c.stroke();
        c.font = `800 ${h * 0.42}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (const n of G.notes) {
          const u = (n.b * M.spb - sec) / lead; if (u > 1 || u < -0.15 || n.done > 0) continue;
          const x = hx + u * (w - hx);
          if (n.hush) { bar(c, x - h * 0.4, h * 0.1, h * 0.8, h * 0.8, C.rust, 6); c.fillStyle = '#fff'; c.fillText('!', x, h / 2 + 1); }
          else { dot(c, x, h / 2, h * 0.36, n.done < 0 ? C.dim : C.mustard); c.fillStyle = '#1c0f08'; c.fillText(ARROW[n.d], x, h / 2 + 1); }
        }
      } };
      if (now > G.len && !(g.speaking && now < G.len + 16)) return G.result();
    },
    auto(g, G) { const n = G.notes.find(n => !n.done && Math.abs((M.beat - n.b) * M.spb) < 0.03); return n ? (n.hush ? { press: true } : { dir: n.d }) : {}; },
    end() { walter.pose('sit'); },
  });
}

// Stare Larry down. Nothing happens, however long you hold.
function stare(g, i) {
  return game(g, {
    kind: 'stare', mode: 'hold', buttons: { act: 'Stare' }, goal: ['Hold his gaze', 'Hold his gaze. Harder', 'Out-stare the boy'][i],
    help: help('Hold Space to stare him down', 'Hold to stare him down', 'Hold A to stare him down'), points: 0,
    cam: named(g, 'larry', { fov: [34, 24], sec: 4 }),
    start(g, G) { G.v = 0; },
    update(dt, inp, g, G) {
      if (inp.held || inp.press) G.v += dt / (K.stareSec * (1 + i * 0.2)); else G.v = Math.max(0, G.v - dt * 0.3);
      g.hud.track = { label: 'Larry’s resolve', draw(c, w, h, C) {
        bar(c, 0, h * 0.15, w, h * 0.3, C.dim); bar(c, 0, h * 0.15, w, h * 0.3, C.rust);
        bar(c, 0, h * 0.6, w, h * 0.25, C.dim); bar(c, 0, h * 0.6, w * Math.min(1, G.v), h * 0.25, C.teal);
      } };
      if (G.v >= 1 || G.t > K.stareMaxSec + 4) { g.emit('judge', { q: 1, label: ['Nothing.', 'Still nothing.', 'Not even a blink.'][i] }); g.award(10); return G.result(); }
    },
    auto: () => ({ held: true }),
  });
}

// Where each blow lands on the Corvette: [stand dx, dz], dent [fx, fy, fz], kind.
const BLOWS = [
  [[1.5, 1.3], [0.5, 0.7, 0.6], 'hood'], [[1.5, 0.6], [0.4, 0.85, 0.25], 'glass'], [[1.5, -0.2], [0.9, 0.8, -0.1], 'glass'], [[1.5, -0.6], [0.95, 0.45, -0.2], 'door'],
  [[1.3, -1.8], [0.5, 0.7, -0.75], 'hood'], [[0.3, -3.0], [0, 0.5, -1], 'light'], [[-1.5, -0.8], [-0.5, 0.95, -0.3], 'glass'], [[-1.5, 1.2], [-0.6, 0.6, 0.8], 'light'],
];
function strike(g, car, at, kind, q, r = 0.65) {
  const k = [0.07, 0.14, 0.22][q];
  (g.vars.dents[car.id] ||= []).push({ at, kind, k, r });
  const p = g.up(car, at[0] * 0.9, 0.25 + at[1] * 1.0, at[2] * 2.2);
  g.cue('blow', { id: car.id, p, q, kind });
  g.sfx(kind === 'glass' ? 'smash' : kind === 'light' ? 'glass' : 'crunch', 0.6 + q * 0.2, 0.9 + g.rand() * 0.2); g.sfx('clang', 0.3 + q * 0.2, 0.8 + g.rand() * 0.3);
  if (kind === 'glass' || kind === 'light') g.burst('glass', p, { n: 20 + q * 20, s: 1.2 }); else g.burst('spark', p, { n: 4 + q * 5 });
  g.shake(K.smashShake * (0.4 + q * 0.35)); g.freeze(K.smashHitStopMs * (0.5 + q * 0.4)); g.rumble(0.3 + q * 0.3, 120);
  const s = Math.sign(at[0]) || 1;
  g.over(0.6, u => { car.rz = Math.sin(u * 16) * 0.035 * (1 - u) * s * (0.5 + q * 0.4); car.y = Math.abs(Math.sin(u * 9)) * 0.02 * (1 - u); }, 'linear');
}

// Try, mostly in vain, to keep the owner off the Torino.
function shield(g) {
  const car = g.p('car'), me = g.me, own = g.a('neighbor');
  // three stations along the street side; the camera looks north, so screen right is +X (the car's tail)
  const Z = [1.9, 0, -1.9], AT = [[0.6, 0.7, 0.7], [0.5, 0.85, 0.1], [0.6, 0.7, -0.7]], KIND = ['hood', 'glass', 'hood'];
  const spot = (i, off = 1.55) => g.rel(car, off, Z[i], 0);
  return game(g, {
    kind: 'shield', mode: 'move', buttons: {}, goal: 'Keep him off your car',
    help: help('A / D to jump in his way', 'Swipe left or right to jump in his way', 'Stick to jump in his way'),
    cam: rel(g, car, [5.6, 2.0, -2.2], [1.5, 1.0, -0.2], { fov: 46, dof: 0 }),
    skip() { for (let i = 0; i < 3; i++) (g.vars.dents.car ||= []).push({ at: AT[i], kind: KIND[i], k: 0.12, r: 0.7 }); },
    start(g, G) { Object.assign(G, { at: 1, i: 0, gap: 0.8, th: null, x: me.x }); me.pose('late_shield'); own.pose('late_heave'); own.v.k = 0; },
    update(dt, inp, g, G) {
      const d = inp.dir === 'left' ? -1 : inp.dir === 'right' ? 1 : 0;
      if (d) { const to = clamp(G.at + d, 0, 2); if (to !== G.at) { G.at = to; g.sfx('whoosh', 0.4); } }
      const p = spot(G.at, 1.45); me.b.x = damp(me.x, p.x, 3 / K.shieldMoveSec, dt); me.b.z = damp(me.z, p.z, 10, dt); me.b.ry = 0; me.tilt[1] = clamp((p.x - me.x) * 0.15, -0.2, 0.2);
      if (!G.th) {
        own.v.k = damp(own.v.k, 0, 6, dt);
        if ((G.gap -= dt) <= 0) {
          if (G.i >= K.shieldBlows) return G.result();
          const lane = G.i === 3 ? 1 : (G.at + 1 + Math.floor(g.rand() * 2)) % 3;
          G.th = { lane, t: 0, win: K.shieldWarnSec * g.ease * (G.i === 3 ? 0.8 : 1) };
          g.sfx('warn', 0.5); own.pose('late_heave'); own.v.hit = 0;
          if (G.i === 1) g.say('shield2', { now: true }); if (G.i === 3) g.say('shield3', { now: true });
        }
      } else {
        const T = G.th; T.t += dt; const u = Math.min(1, T.t / T.win), q = spot(T.lane, 2.1);
        own.b.x = damp(own.x, q.x + 1.1, 8, dt); own.b.z = damp(own.z, q.z, 8, dt); own.b.ry = toward(own.b, spot(T.lane, 0)); own.v.k = u;
        g.hud.marks = [{ ...spot(T.lane, 0.5), h: 1.6 }];
        if (u >= 1) {
          own.v.hit = 0.01; g.over(0.12, u => { own.v.hit = Math.max(0.01, u); }, 'in'); g.after(0.5, () => { own.v.hit = 0; own.v.k = 0; }); g.hud.marks = null;
          // the windscreen always goes
          if (G.at === T.lane && G.i !== 3) { G.hit(1, 'Back off!'); g.sfx('whoosh'); g.sfx('clang', 0.3, 1.5); me.act('shove', 0.6); own.move(spot(T.lane, 3.2), { sec: 0.3 }); }
          else { G.miss(KIND[T.lane] === 'glass' ? 'The glass!' : 'My car!'); strike(g, car, AT[T.lane], KIND[T.lane], 2, 0.8); me.act('recoil', 0.7); if (G.at === T.lane) G.at = 0; }
          G.th = null; G.i++; G.gap = 0.7;
        }
      }
      g.hud.track = { kind: 'dodge', label: 'Guard your car', lanes: 3, at: G.at, warn: G.th ? G.th.lane : -1, u: G.th ? G.th.t / G.th.win : 0, pips: [G.i, K.shieldBlows] };
    },
    auto: (g, G) => (G.th && G.th.t > 0.3 && G.th.lane !== G.at && Math.floor(G.t * 6) !== G.last ? ((G.last = Math.floor(G.t * 6)), { dir: G.th.lane < G.at ? 'left' : 'right' }) : {}),
    end() { me.tilt[1] = 0; me.pose('idle'); own.pose('idle'); own.v.hit = 0; g.block('shield2'); g.block('shield3'); },
  });
}

export default {
  lines,
  scenes: [
    {
      id: 'recital', title: 'Marty’s recital', set: 'theater', look: 'night', inside: 'stage', music: 'recital', amb: 'theater', gfx,
      me: ['dude_cardigan', 'dude', 'sit'],
      cast: {
        donny: ['donny', 'sit'], walter: ['start', 'idle', { model: 'walter_suit', hidden: true }], marty: ['stage', 'late_modern', { model: 'marty_dance', look: 'none' }],
        a0: extra('patron', 'aud0', 'sit'), a1: extra('patron2', 'aud1', 'sit'), a2: extra('woman', 'aud2', 'sit'), a3: extra('man2', 'aud3', 'sit'), a4: extra('bowler2', 'aud5', 'sit'), a5: extra('patron', 'aud4', 'sit'),
      },
      *run(g) {
        const me = g.me, donny = g.a('donny'), walter = g.a('walter'), marty = g.a('marty');
        const clock = metronome(g, 'recital'), crowd = ['a0', 'a1', 'a2', 'a3', 'a4'];
        const glare = on => crowd.forEach(id => g.a(id).look(on ? 'walter' : null));
        g.vars.dance = true;
        const idleDance = forever(g, function* () { yield 3; if (!g.game && g.vars.dance) { marty.v.m = Math.floor(g.rand() * 5); marty.move([(g.rand() - 0.5) * 2.4, 0.6, -4.3, (g.rand() - 0.5)], { sec: 2.5 }); } });
        g.camera(named(g, 'stagewide', { push: 0.15, sec: 6 })); fadeIn(g, 1.2); yield 2.5;
        yield g.read('Tonight’s programme', 'A dance quintet. For one.', { art: art.programme, sec: 8 });
        g.mark('dance');
        const over = cam([-0.2, 2.5, 4.2], [0, 1.6, -4], 28, { dof: 0 });
        yield recital(g, { clock, goal: 'Appreciate Marty’s dance', order: ['left', 'up', 'right', 'down', 'up'], cam: over });
        yield talk(g, 'recital', { 0: ['donny', look('donny', 'me')] });
        donny.look(null);
        // Walter arrives late
        g.mark('walter');
        walter.place([2.48, 0.36, 3.3, -PI / 2]).show();
        g.camera('front'); walter.walk([1.3, 2.4], { speed: 1.2, direct: true }); yield 1.2;
        walter.sit('walter'); g.sfx('creak', 0.5);
        const W = { by: { walter: 'walter', dude: 'dude', donny: 'donny' } };
        yield talk(g, 'lead', { ...W, 0: 'front', 3: ['front', act('walter', 'no')] });
        yield talk(g, 'father', { ...W, 0: 'front', 2: [named(g, 'walter', { fov: [32, 26], sec: 0.4 }), () => { glare(true); walter.act('fist', 1.2); }], 3: ['dude', () => glare(false)], 4: 'front' });
        g.mark('hush');
        yield recital(g, { clock, hush: true, stare: glare, goal: 'Watch the dance and keep Walter quiet', order: ['right', 'left', 'up', 'down', 'right', 'up', 'left', 'down', 'up'], cam: over, say: 'plan', plan: { 2: ['front', () => { glare(true); g.sfx('murmur', 0.5); }], 3: [over, () => glare(false)] } });
        glare(false);
        yield talk(g, 'hush', { 0: ['front', act('me', 'point')] });
        // the finale
        g.mark('finale');
        g.vars.dance = false; idleDance.stop();
        marty.place('stage'); marty.v.m = 1; g.camera('stage'); g.sfx('whoosh', 0.5, 0.6); g.cue('wind');
        yield 2.2; marty.v.m = 3; g.setMusic(null); yield 1.2;
        marty.pose('bow'); g.sfx('applause', 0.35); crowd.forEach(id => g.a(id).act('clap', 2));
        yield g.press('Applaud', { sec: 4, cam: 'front' });
        me.act('clap', 1.5); donny.act('clap', 1.5); g.sfx('applause', 0.5); yield 1.5;
        g.fadeV = 1; me.stand('talk1'); marty.place('talk2', 'idle').look(null); walter.hide(); donny.hide(); crowd.forEach(id => g.a(id).hide()); g.a('a5').hide();
        g.setInside({ bakeI: 1.0, lampI: 1.3 });
        g.camera(pair('me', 'marty', { d: 2.2 })); g.fade(0, 0.6); yield 0.6;
        yield talk(g, 'marty', { 0: single('marty', { from: 'me', a: 0.5 }), 1: [single('me', { from: 'marty', a: -0.5 }), act('me', 'nod')] });
        marty.feel('joy'); yield 0.8; yield fadeOut(g);
      },
    },
    {
      id: 'street', title: 'Radford Avenue', set: 'radford', look: 'night', opts: NIGHT, music: 'sneak', amb: 'night', gfx,
      me: ['dude_cardigan', 'start', 'sitCar', { seat: ['car', 1] }],
      cast: { walter: ['start', 'drive', { model: 'walter_suit', seat: ['car', 0] }], donny: ['start', 'sitCar', { seat: ['car', 3] }], pilar: ['pilar', 'idle', { hidden: true }] },
      props: { car: ['torino_wreck', 'arrive'], vette: ['vette', 'vette', { solid: [0.95, 2.3, 1.2] }] }, need: ['case'],
      *run(g) {
        const me = g.me, walter = g.a('walter'), car = g.p('car'), home = g.pos('car');
        key(g, 0.35, '#e8ecff');
        g.camera('street'); bed(g, 'engine', 0.3, 0.8);
        yield g.over(4.5, u => { car.x = lerp(45, home.x, u); car.z = lerp(-2.5, home.z, clamp((u - 0.5) * 2, 0, 1)); car.v = 12 * (1 - u); }, 'out');
        car.v = 0; bed(g, 'engine', 0); g.vars.parked = true; g.sfx('cardoor');
        me.stand([2.6, -7.4]); walter.stand([1.6, -7.0]).hold('case'); me.face('vette', true); walter.face('vette', true);
        g.camera(cam([-1, 1.2, 1.5], [-2.5, 0.7, -4.3], 40, { to: [-3.5, 1.1, 1.0], sec: 8 }));
        g.mark('vette');
        yield talk(g, 'vette', { 0: [cam([1.2, 1.3, 1.2], [-0.2, 1.0, -6], 46)], 1: [() => { me.place([2.8, -6.9]).face('walter', true); walter.face('me', true); }, single('walter', { from: 'me', a: 0.75, d: 2.2, free: true }), act('walter', 'nod')] });
        walter.walk([0.6, -12.8], { speed: 1.3, face: 'door' });
        g.mark('lawn');
        yield roam(g, [
          { at: 'door', label: 'Ring the bell', r: 1.8 },
          { at: 'gnome', label: 'Eye the gnome', opt: true, line: 'find1', *do() { g.camera(cam([-3.6, 0.7, -10.3], [-4.5, 0.35, -11.5], 40, { dof: 0.7 })); yield g.talk('find1'); g.camera(null); } },
          { at: [7.2, -6.6], label: 'Check on Donny', say: 'find2', opt: true, r: 2 },
        ], { goal: 'Go up to the front door' });
        g.sfx('doorbell'); me.place('door2'); walter.place('door');
        yield 1; g.sfx('door'); g.a('pilar').show();
        yield talk(g, 'door', { 0: [() => { walter.place([2.25, 0.3, -14.9, 0]).face('pilar', true); }, cam([0.7, 1.9, -13.3], [1.95, 1.75, -16.0], 44), act('walter', 'nod')] });
        yield fadeOut(g);
      },
    },
    {
      id: 'house', title: 'The Sellers house', set: 'sellers', look: 'night', inside: 'night', amb: 'room', gfx,
      opts: { ins: { lampI: 1.0, bakeI: 0.3, exp: 1.0, con: 1.12 } },
      me: ['dude_cardigan', 'in2'], cast: { walter: ['in1', 'idle', { model: 'walter_suit', hold: 'case' }], pilar: ['pilar'], digby: ['lung', 'lie', { fixed: true }], larry: ['hall', 'idle', { hidden: true, look: 'none', mood: 'flat' }] },
      props: { bellows: ['late_bellows', 'bellows'] }, need: ['sheet'],
      *run(g) {
        const me = g.me, walter = g.a('walter'), pilar = g.a('pilar'), larry = g.a('larry');
        bed(g, 'breath', 0.35, 0.7); g.vars.lung = true;
        g.camera(named(g, 'deep', { push: 0.1, sec: 10 })); fadeIn(g, 0.8);
        walter.walk([0.1, 2.6], { speed: 1, face: 'lung' }); me.walk([0.9, 2.9], { speed: 1, face: 'lung' }); pilar.walk([-0.6, 0.0], { speed: 1, face: 'walter' });
        yield 2;
        g.mark('lung');
        const two = cam([0.2, 1.55, 0.6], [0.5, 1.55, 2.8], 45, { dof: 0.5 });
        yield talk(g, 'lung', {
          0: [two, look('walter', 'me')],
          *bellow() { walter.look(null); g.camera(named(g, 'lung', { push: 0.15, sec: 3 })); yield 1.8; },
          1: [cam([0.9, 1.6, 0.9], [0.1, 1.6, 2.6], 40, { dof: 0.5 }), () => { walter.hold(null); g.prop('case', 'case', [-0.2, 2.5, 0.4]); walter.act('wave'); }],
          2: [cam([0.9, 1.6, 1.9], [-0.6, 1.5, 0], 40, { dof: 0.5 }), () => { pilar.act('offerUp'); g.after(2, () => pilar.face('hall')); }],
          3: [() => { walter.place('visit'); walter.face('lung', true); }, cam([0.2, 1.35, -2.2], [0.9, 1.6, -1.3], 50)],
        });
        // settle in
        walter.hold(null); g.prop('case', 'case', [-1.3, 0.0, -0.25, 0.3]);
        walter.sit('sofa1'); me.sit('sofa2', 'sitSlouch'); g.sfx('crinkle', 0.6); g.sfx('squeal', 0.15, 0.5);
        g.camera('deep');
        larry.place([-3.6, -3.1, PI / 2]).show(); pilar.place('hall2');
        larry.gait = 'walkSlow';
        const w = larry.walk(['hall', [-0.6, -2.0], [0.9, -0.4], [1.1, 0.6]], { speed: 1.5 });
        pilar.walk([0.6, -0.6], { speed: 1.2 });
        yield g.till(() => w.done, 4);
        larry.sit('larry', 'sitStiff'); pilar.place([0.9, -0.5]).face('walter', true);
        g.mark('larry');
        yield talk(g, 'arrive', { 0: single('pilar', { from: 'walter', a: 0.3 }), 1: ['walter', act('walter', 'nod')] });
        pilar.walk([[-0.6, -2.0], 'hall', [-4, -3.1]], { speed: 1.6 }); g.after(4, () => pilar.hide());
        g.setMusic('noir');
        const round = function* (i) {
          g.camera('larry');
          yield pick(g, [[`good${i + 1}`, 2, { 0: ['dude', pose('me', 'sitForward')], 1: 'sofa' }, 'Good cop'], [`bad${i + 1}`, 1, { 0: ['dude', pose('me', 'sitAngry'), act('me', 'point')], 1: 'walter' }, 'Bad cop']], { who: 'larry', prompt: 'How do you play it?' });
          me.pose('sit');
          yield stare(g, i);
        };
        g.mark('q1');
        walter.hold('sheet').pose('sitForward').overlay('offer');
        g.hud.panel = panel('hw', '', art.homework);
        const aside = n => { const c = g.camNamed(n); return { ...c, at: [c.at[0], c.at[1], c.at[2] + Math.sign(c.at[0] - c.pos[0]) * 0.28] }; };
        yield talk(g, 'q1', { 0: [aside('walter'), () => g.after(2.5, () => { if (g.talking && g.hud.panel) g.camera(aside('larry')); })], 1: [() => { g.hud.panel = null; }, named(g, 'walter', { fov: [34, 28], sec: 3 })] });
        g.hud.panel = null;
        yield round(0);
        g.mark('q2');
        yield talk(g, 'q2', { 0: 'sofa', 1: ['dude', look('me', 'walter')] });
        me.look(null);
        yield round(1);
        g.mark('nam');
        yield talk(g, 'nam', { 0: named(g, 'walter', { fov: [34, 26], sec: 5 }), 1: ['sofa', pose('me', 'sitSlouch')], 2: 'walter', 3: ['sofa', pose('me', 'sitAngry')], 4: 'walter' });
        me.pose('sit');
        yield round(2);
        g.mark('planb');
        yield talk(g, 'kill', { 0: ['sofa', act('walter', 'point'), () => g.after(3, () => { if (g.talking) g.camera('lung'); })] });
        g.camera('larryclose'); yield 1.5;
        walter.overlay(null).hold(null); g.sfx('click'); g.sfx('thud', 0.5);
        yield talk(g, 'planb', {
          0: ['walter', pose('walter', 'sitAngry')],
          1: [() => { g.drop('case'); walter.stand('in1').face('larry', true); me.stand([1.3, 4.3]).face('walter', true); }, single('walter', { from: 'larry', a: 0.35, d: 2.2 }), act('walter', 'point')],
        });
        g.sfx('slam'); g.camera('larry'); yield 1.2; yield fadeOut(g, 0.5);
      },
    },
    {
      id: 'vette', title: 'Plan B', set: 'radford', look: 'night', opts: NIGHT, music: 'tension', amb: 'night', gfx,
      me: ['dude_cardigan', 'door2'], cast: { walter: ['door', 'idle', { model: 'walter_suit' }], larry: ['window', 'idle', { look: 'none', mood: 'flat' }], neighbor: ['owner', 'idle', { hidden: true }] },
      props: { car: ['torino_wreck', 'car'], vette: ['vette', 'vette'] }, need: ['crowbar', 'late_jacket'],
      *run(g) {
        const dude = g.me, walter = g.a('walter'), own = g.a('neighbor'), vette = g.p('vette'), car = g.p('car');
        g.vars.dents = {}; g.vars.parked = true; key(g, 0.4, '#e8ecff', { r: 10, dist: 3, up: 1.2 });
        walter.face(0, true);
        g.camera(shot(() => ({ pos: [walter.x - 1.2, 1.5, walter.z + 3.6], at: [walter.x, 1.5, walter.z], fov: 42, dof: 0.4 })));
        walter.walk([0.5, -7.5], { speed: 1.5 }); dude.walk([1.6, -9], { speed: 1.4 });
        yield talk(g, 'out');
        walter.walk([[5.5, -6.2], g.rel(car, 0, -3.3)], { speed: 2.2 });
        g.camera(null);
        yield g.go('watch', 'Follow Walter', { r: 2.5 });
        dude.place('watch');
        walter.place(g.rel(car, 0, -3.3)); g.camera(rel(g, car, [3.5, 1.5, -6], [0, 1.1, -3], { fov: 42 }));
        g.sfx('clank'); g.prop('jacket', 'late_jacket', g.rel(car, 1.2, -3.4, 1)); walter.hold('crowbar').act('pick', 0.8); yield 1.2;
        g.camera('side');
        const stand = i => { const [dx, dz] = BLOWS[i][0], p = g.rel(vette, dx, dz), [, at] = BLOWS[i], t = g.rel(vette, at[0] * 0.9, at[2] * 2.2); return { ...p, ry: toward(p, t) }; };
        walter.place(stand(0)); walter.face('window', true); walter.pose('late_heave'); walter.v.k = 0.8;
        g.setMusic('brawl');
        g.camera(rel(g, walter, [-1.2, 1.6, 3.0], [0, 1.6, 0], { fov: 42 }));
        yield talk(g, 's1');
        g.camera('window'); yield 1.4;
        g.mark('smash');
        const cams = [rel(g, vette, [1.6, 1.3, 5.0], [0.9, 1.1, 0.9], { fov: 45 }), rel(g, vette, [2.6, 1.1, -4.2], [1.0, 1.1, -0.3], { fov: 46 }), rel(g, vette, [4.4, 1.4, -3.4], [0.6, 1.1, -2.2], { fov: 48 }), rel(g, vette, [-1.8, 1.5, 5.0], [-0.9, 1.1, 0.4], { fov: 48 })];
        const camFor = i => cams[i < 2 ? 0 : i < 4 ? 1 : i < 6 ? 2 : 3];
        walter.place(stand(0));
        yield heave(g, {
          kind: 'smash', n: K.smashBlows, verb: 'Swing', label: 'Swing the crowbar', goal: 'As Walter: teach Larry a lesson', great: 'Crunch!', good: 'Dent', weak: 'Tink', recover: 0.9,
          onReady(g, i) { walter.place(stand(i)); walter.pose('late_heave'); walter.v.k = 0; walter.v.hit = 0; const c = camFor(i); if (g.cam !== c) g.camera(c); if (i === 3) g.say('s2'); if (i === 6) g.say('s3'); },
          onWind(g, v) { walter.v.k = v; },
          onBlow(g, i, q) {
            walter.v.k = 0; walter.v.hit = 0.01; g.over(0.12, u => { walter.v.hit = Math.max(0.01, u); }, 'in');
            const [, at, kind] = BLOWS[i]; g.after(0.08, () => strike(g, vette, at, kind, q));
            if (i === 1) g.loop('siren', 0.12, 1.6);
            if (i === 4) g.after(0.4, () => { if (g.game) g.camera('window'); });
          },
        });
        if (!g.vars.dents.vette) g.vars.dents.vette = BLOWS.map(([, at, kind]) => ({ at, kind, k: 0.14, r: 0.65 }));
        walter.pose('idle'); walter.v.hit = 0; g.quiet();
        yield talk(g, 's4', { 0: single('dude', { from: 'vette', a: 0.4 }) });
        // the owner
        g.mark('owner');
        own.place([9, 6, 0]).show();
        walter.place(g.rel(vette, 1.8, -1.5)).face('owner2', true);
        yield talk(g, 'owner', {
          0: [() => own.run('owner2'), shot(() => ({ pos: [0.5, 1.5, -1.5], at: [own.x, 1.4, own.z], fov: 34 }))],
          1: [() => { own.place(g.rel(walter, 0, 1.4, PI)); }, pair('walter', 'neighbor', { d: 2.4 }), act('walter', 'shrug')],
          2: [() => { walter.hold(null); own.hold('crowbar'); own.face(car); }, single('neighbor', { from: 'car', a: 0.5, d: 2 })],
        });
        own.run(g.rel(car, 2.6, 2.5)); dude.run(g.rel(car, 1.45, 0));
        g.camera(rel(g, car, [5.6, 2.0, -2.2], [1.5, 1.0, -0.2], { fov: 46, dof: 0 }));
        g.say('shield1'); yield 1.8;
        dude.place(g.rel(car, 1.45, 0, PI / 2), 'idle'); walter.place([5.0, -6.8, 1.2], 'cower');
        own.place(g.rel(car, 2.6, 2.5)).face(car, true);
        g.mark('shield');
        yield shield(g);
        g.quiet(); g.setMusic(null);
        g.effect('steam', 'steam', g.up(car, 0, 1, 1.8), { s: 1 });
        dude.pose('sad').face(car); g.sfx('wahwah', 0.4); yield 2; yield fadeOut(g);
      },
    },
    {
      id: 'burgers', title: 'Smooth sailing', set: 'cabin', look: 'night', amb: 'car', tags: ['smashed'],
      me: ['dude_cardigan', 'rider', 'sitCar', { hold: 'burger', look: 'none', mood: 'weary' }],
      cast: { walter: ['driver', 'drive', { model: 'walter_suit', look: 'none', mood: 'weary' }], donny: ['rear2', 'sitCar', { hold: 'burger', mood: 'joy' }] },
      *run(g) {
        driving(g, 12, 'city'); bed(g, 'wind', 0.4);
        g.camera('front'); fadeIn(g, 1); yield 2.5;
        g.mark('burger');
        yield g.press('Take a grim bite', { sec: 6 });
        g.me.act('eat', 1.5); g.sfx('munch', 0.6); yield 2;
        g.a('donny').act('eat', 1.2); g.sfx('munch', 0.6); yield 1;
        yield talk(g, 'drive', { 0: seatCam('donny') });
        g.camera('front');
        yield 2.5; yield fadeOut(g, 1.2);
      },
    },
  ],
};

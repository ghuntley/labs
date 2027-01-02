// 20. Brother Shamus
import lines from './lines/dafino.js';
import { HELP, K, PI, act, attach, bed, cam, clamp, cover, cut, facing, fadeIn, fadeOut, game, heard, help, key, later, lerp, one, part, pose, roam, say, shot,
  talk } from './lib.js';
import * as art from './art.js';

const gfx = () => import('./gfx/common.js');

// Haul on the locked door handle while Da Fino cranks a dead engine.
function rattle(g) {
  const car = g.p('bug'), me = g.me, y0 = car.y;
  return game(g, {
    kind: 'rattle', mode: 'move', buttons: { act: 'Yank' }, goal: 'Get him out of the car', help: help('A / D back and forth, or Space, to rattle the door', 'Swipe back and forth or tap Yank', 'Rock the stick or press A'),
    start(g, G) { G.v = 0; G.side = 0; G.kick = 0; G.crank = 0; G.n = 0; g.block('lock'); },
    update(dt, inp, g, G) {
      const s = Math.abs(inp.x || 0) > 0.5 ? Math.sign(inp.x) : 0; let hit = false;
      if (s && s !== G.side) { G.side = s; hit = true; }
      if (inp.press) hit = true;
      if (hit) { G.v += K.rattlePerYank * g.ease; G.kick = 1; g.sfx('rattle', 0.6, 0.9 + g.rand() * 0.3); me.act('swipe', 0.4); g.rumble(0.2, 40); G.n++; }
      else if (inp.held) G.v += dt * K.rattleHoldPerSec;
      G.v = Math.max(0, G.v - dt * 0.04);
      if ((G.crank -= dt) <= 0) { G.crank = K.crankSec; g.sfx('sputter', 0.7); g.burst('smoke', g.up(car, 0, 0.4, -2.1), { n: 8, s: 0.6 }); if (G.n > 2 && !G.said) { G.said = true; say(g, 'lock', {}, { now: true }); } }
      G.kick = Math.max(0, G.kick - dt * 5); car.rz = Math.sin(G.t * 40) * 0.02 * G.kick; car.y = y0 + (G.crank > K.crankSec - 0.6 ? Math.sin(G.t * 60) * 0.006 : 0);
      g.hud.track = { kind: 'bar', label: 'Rattle the handle', v: G.v };
      if (G.v >= 1) { G.hit(G.t < 6 ? 2 : 1, 'He’s coming out'); return G.result(); }
    },
    auto: (g, G) => ({ x: Math.floor(G.t * 4) % 2 ? 1 : -1 }),
    end(g) { car.rz = 0; car.y = y0; },
  });
}

// A detective's stare-down: hold his gaze while he squirms and tries to look away.
function stare(g) {
  const me = g.me, df = g.a('dafino'), len = K.stareSec;
  return game(g, {
    kind: 'stare', mode: 'hold', buttons: { act: 'Stare' }, goal: 'Stare Da Fino down', help: HELP.hold('hold his gaze'),
    start(g, G) { G.v = 0.2; G.next = 1; G.kick = 0; G.n = 0; me.pose('arms'); df.pose('nervous'); df.look('me'); me.look('dafino'); },
    update(dt, inp, g, G) {
      if ((G.next -= dt) <= 0) {
        G.next = 1.3 + g.rand() * 0.6; G.kick = 1; G.v -= (inp.held ? 0.03 : 0.12) / g.ease;
        df.act(['wipe', 'shrug', 'flinch', 'brush'][G.n++ % 4], 0.9); g.sfx('jab', 0.3, 1.2); df.look(G.n % 2 ? 'none' : 'me');
      }
      G.kick = Math.max(0, G.kick - dt * 3);
      if (inp.press) G.v += 0.04;
      G.v = clamp(G.v + (inp.held ? K.stareGainPerSec * g.ease : -K.stareDrainPerSec) * dt, 0, 1);
      g.vars.stare = G.v; df.tilt[0] = -0.08 * G.v;
      g.hud.track = { kind: 'bar', label: 'Hold the stare', v: G.v, calm: true, kick: G.kick };
      if (G.v >= 1 || G.t > len * 3) { G.hit(G.t < len + 1.5 ? 2 : 1, G.t < len + 1.5 ? 'He blinked first' : 'He’ll talk'); return G.result(); }
    },
    auto: () => ({ held: true }),
    end() { df.tilt[0] = 0; df.look(null); me.look(null); g.vars.stare = 0; },
  });
}

export default {
  lines,
  scenes: [
    {
      id: 'stakeout', title: 'The blue Bug', set: 'court', look: 'night', music: 'noir', amb: 'night', gfx,
      me: ['dude', 'stoop'], cast: { dafino: ['far', 'drive', { seat: ['bug', 0], fixed: true }], walter: ['arrive', 'drive', { seat: ['van', 0], hidden: true }], dog: ['arrive', 'bark', { hidden: true }] },
      props: { bug: ['beetle', 'far', { solid: [0.8, 2.0, 1.2] }], van: ['wvan', 'arrive', { hidden: true }], news: ['early_news', 'far', { hidden: true }], cups: ['early_cups', 'far', { hidden: true }] },
      need: ['photo', 'early_cups'],
      *run(g) {
        const me = g.me, df = g.a('dafino'), car = g.p('bug'), van = g.p('van');
        key(g, 0.22, '#ffc890');
        const fair = art.photo('fair'), farm = art.photo('farm');
        attach(g, 'news', car, 0.52, 0.86, -0.08, PI / 2); g.p('news').show();
        attach(g, 'cups', car, -0.28, 0.93, 0.5, 0); g.p('cups').show();
        // a couple more that rolled out onto the kerb
        g.prop('cups2', 'early_cups', [31.9, 13.3, 0.4], { s: 1.3 });
        g.camera(cam([0.9, 1.5, 1.5], [0, 1.4, -5.5], 45, { to: [0.7, 1.5, 2.6], sec: 4 })); fadeIn(g, 0.8); g.sfx('door', 0.6);
        me.gait = 'walkFast'; me.walk([0, -1.5, 0], { speed: 1.6 }); yield 2.8; g.camera(null);
        yield g.go('curb', 'Head down to the street', { r: 2.5 });
        me.place([1.0, 13.6, PI / 2]);
        const long = cam([17, 1.5, 18.6], [32, 0.85, 14.4], 13, { fov: [16, 12], sec: 4 });
        g.camera(long); yield 1;
        yield talk(g, 'spot', { 0: [long, later(1.4, () => g.camera(one('me', { a: -0.5, d: 1.8 })))] });
        g.mark('march');
        g.setMusic('caper');
        say(g, 'march');
        const spotA = [32.5, 15.75, PI];
        let honk = false;
        yield g.go([29.5, 16.6], 'March down to the Beetle', { r: 3, mul: 1.3, each: () => { if (!honk && me.x > 20) { honk = true; g.sfx('sputter', 0.6); g.burst('smoke', g.up(car, 0, 0.4, -2.1), { n: 10, s: 0.7 }); } } });
        yield heard(g, 3); g.quiet(); me.gait = 'walk';
        yield cut(g, () => { me.place(spotA); g.camera(cam([30.2, 1.5, 17.4], [32.2, 1.15, 14.9], 45)); });
        g.mark('door');
        yield talk(g, 'door', { 0: [cam([31.3, 1.3, 16.5], [32.2, 1.12, 14.9], 40), act('me', 'knock')], keep: true });
        g.camera(cam([29.6, 1.6, 17.8], [32.2, 1.0, 15], 45));
        yield rattle(g);
        yield heard(g, 2);
        // out he pops
        g.p('news').hide(); g.sfx('cardoor', 0.8);
        const D0 = [32.6, 15.8], M0 = [31.0, 16.3];
        df.stand(facing(g, D0, M0)); df.fixed = false; df.pose('handsUp'); me.place(facing(g, M0, D0));
        me.act('recoil', 0.8); g.shake(0.25); g.setMusic(null);
        const C = cover(g, 'me', 'dafino', { side: -1, d: 2.0, swing: 0.5 });
        const by = C.by;
        yield talk(g, 'who', { by, 0: [C.w, () => g.sfx('sting', 0.4)], 1: C.cb, 2: act('me', 'point'), keep: true });
        yield talk(g, 'shamus', { by, 0: [C.cb, pose('dafino', 'plead')], 1: [C.ta, act('me', 'doubletake')], keep: true });
        g.setMusic('sneak');
        yield talk(g, 'snoop', { by, 0: [C.cb, pose('dafino', 'idle'), act('dafino', 'shrug')], 1: C.ta, 2: [C.B({ push: 0.15, sec: 7 }), act('dafino', 'clap')], keep: true });
        g.mark('lady');
        yield talk(g, 'lady', { by, 0: act('me', 'no'), 1: act('dafino', 'no'), 2: [C.ta, act('me', 'point')], keep: true });
        // a look over the suspect's car while he catches his breath
        g.camera(null); df.place(facing(g, [34.6, 16.6], me), 'nervous');
        yield roam(g, [
          { at: '$dafino', label: 'Lean on Da Fino', r: 1.8 },
          { at: [32.0, 12.9], label: 'Peek at the passenger seat', opt: true, r: 1.5, line: 'find1', pre: () => me.place([33.3, 12.8, -0.6]), plan: { 0: cam([31.9, 1.35, 13.45], [31.5, 1.0, 14.1], 55) } },
          { at: [30.4, 16.0], label: 'Check the tyres', opt: true, r: 1.4, line: 'find2', pre: () => me.place([31.3, 16.0, -2.5]), plan: { 0: [cam([28.6, 0.9, 17.4], [30.9, 0.75, 15.5], 50), act('me', 'kick')] } },
        ], { goal: 'Find out who Da Fino works for' });
        me.place(facing(g, M0, D0)); df.place(facing(g, D0, M0), 'idle');
        g.vars.stare = 0;
        g.camera(shot((dt, g) => { const u = g.vars.stare || 0; return { pos: [lerp(30.6, 31.4, u), 1.6, lerp(17.8, 17.2, u)], at: [32.6, 1.55, 15.8], fov: 34, dof: 0.5 }; }));
        yield stare(g);
        df.pose('idle');
        yield talk(g, 'client', { by, 0: [C.w, pose('me', 'arms')], 1: C.tb, 2: [C.ca, pose('me', 'idle'), act('me', 'shrug')], keep: true });
        g.mark('photo');
        yield talk(g, 'fawn', { by, 0: [C.cb, later(3, () => { df.hold('photo'); df.act('offerUp', 1.2); }, true)], keep: true });
        df.hold(null); me.hold('photo').pose('read'); g.sfx('reveal', 0.5); g.camera(C.A({ d: 1.6, h: -0.2, fov: 32 })); yield 0.8;
        yield g.read('Fawn Knudsen', 'A snapshot from a county fair in Minnesota. The prize ribbon is new. The face is very familiar.', { art: fair });
        yield talk(g, 'photo', { by, 0: [C.A({ d: 1.6, h: -0.25, fov: 32 }), pose('me', 'idle')], 1: act('dafino', 'nod'), keep: true });
        yield talk(g, part(g, 'farm', 0, 1), { by, 0: act('dafino', 'offerUp'), keep: true });
        yield g.read('The Knudsen farm', 'Just past Moorhead, Minnesota. Flat, grey and very far from Malibu.', { art: farm });
        yield talk(g, part(g, 'farm', 1), { by, 0: [C.ta, pose('me', 'idle'), later(3, () => { me.hold(null); df.hold('photo'); }, true)], keep: true });
        me.hold(null); df.hold(null);
        yield talk(g, 'gone', { by, 0: C.w, 1: act('dafino', 'gasp'), 2: act('me', 'shrug'), keep: true });
        g.mark('van');
        // Walter's van comes up the street
        const w = g.a('walter'), dog = g.a('dog');
        van.place([75, 18.4, -PI / 2]).show(); w.show(); dog.scale = 1.4; dog.mount('van', -0.45, 1.12, 1.85, 0, 'bark').show();
        bed(g, 'engine', 0.25, 0.9); van.v = 8;
        van.move([27.5, 19.2, -PI / 2], { sec: 9, ease: 'out' }); g.after(9, () => { van.v = 0; bed(g, 'engine', 0.12, 0.7); });
        yield talk(g, 'partner', { by, 0: [C.w, () => { df.walk(facing(g, [32.1, 16.0], me), { speed: 0.8 }); }], 1: [C.A(), act('me', 'shrug')],
          2: [C.B({ d: 1.6 }), act('dafino', 'cheerOnce'), later(2, () => { g.sfx('horn', 0.7); g.sfx('bark', 0.7); })], keep: true });
        van.place([27.5, 19.2, -PI / 2]); van.v = 0;
        g.sfx('bark', 0.8); g.after(0.5, () => g.sfx('bark', 0.7, 1.1));
        me.face(van); g.camera(cam([21.5, 1.7, 16.6], [26.5, 1.35, 19.2], 40, { to: [22.3, 1.7, 17.0], sec: 3 })); yield 2.2; me.face(df, true);
        yield talk(g, 'bye', { 0: [C.A({ d: 1.6, fov: 32 }), act('me', 'no')], keep: true });
        me.walk([[29.5, 17.4], [27.6, 17.6]], { speed: 1.5 }); df.act('wave', 1.4);
        g.camera(cam([35.5, 1.7, 17.0], [28, 1.3, 18.2], 45)); g.sfx('bark', 0.6);
        yield 2.4; me.hide(); g.sfx('cardoor', 0.8);
        bed(g, 'engine', 0.3, 1.1); van.v = 6; van.move([-20, 20.5], { sec: 6, ease: 'in' });
        yield 2.4; yield fadeOut(g, 1.2);
      },
    },
  ],
};

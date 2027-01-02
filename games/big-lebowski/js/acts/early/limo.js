// 11. New Information
import lines from './lines/limo.js';
import { HELP, K, PI, act, bed, cam, clamp, cover, driving, facing, fadeIn, fadeOut, game, help, key, later, lengthOf, lerp, one, part, pose, say, shot, sip,
  talk, view } from './lib.js';
import * as art from './art.js';

const gfx = () => import('./gfx/common.js');

// Framings inside the limousine. The rear bench is at z = 1.55, the facing bench at z = -0.95.
const DUDE = (o = {}) => cam([o.x ?? -0.12, o.y ?? 1.16, o.z ?? 0.05], [o.ax ?? 0.28, o.ay ?? 1.05, 1.55], o.fov || 40, { dof: 0.5, ...(o.push ? { to: [o.x ?? -0.12, o.y ?? 1.16, (o.z ?? 0.05) + o.push], sec: o.sec || 6 } : {}) });
const TIGHT = (o = {}) => DUDE({ fov: 31, ay: 1.1, ...o });
const PAIR = (o = {}) => cam([o.x ?? 0.12, o.y ?? 1.18, o.z ?? 0.75], [o.ax ?? 0, o.ay ?? 1.0, -0.95], o.fov || 50, { dof: 0.4, ...(o.push ? { to: [o.x ?? 0.12, o.y ?? 1.18, (o.z ?? 0.75) - o.push], sec: o.sec || 6 } : {}) });
const LEB = (o = {}) => PAIR({ x: 0.0, ax: 0.42, ay: 1.05, fov: 32, ...o });
const BRANDT = (o = {}) => PAIR({ x: -0.3, ax: -0.42, ay: 1.03, fov: 32, ...o });
const TONY = (o = {}) => cam([o.x ?? 0.35, 1.2, o.z ?? -4.3], [-0.4, 1.08, -2.25], o.fov || 24, { dof: 0.4 });

// Being hauled across the street: keep the drink level.
function carry(g, from, to) {
  const me = g.me, ch = g.a('chauffeur');
  return game(g, {
    kind: 'haul', mode: 'move', buttons: {}, goal: 'Don’t spill the drink', help: HELP.lr('keep the glass level'),
    start(g, G) { Object.assign(G, { pos: 0, vel: 0, u: 0, next: 0.8, spilt: 0, dir: 1, sp: Math.hypot(to[0] - from[0], to[1] - from[1]) / K.haulSec }); me.overlay('raise'); me.gait = 'stagger'; ch.overlay('grab'); },
    update(dt, inp, g, G) {
      const half = clamp(K.bluffZone * g.window, 0.25, 0.7);
      if ((G.next -= dt) <= 0) { G.next = 1.1 + g.rand() * 0.7; G.dir = -G.dir; G.vel += G.dir * 1.1 / g.ease; g.sfx('cloth', 0.6); g.shake(0.15); }
      G.vel += (Math.sin(G.t * 1.7) * 1.2 / g.ease + (inp.x || 0) * K.bluffPushPerSec * 1.3) * dt;
      G.vel *= Math.exp(-1.8 * dt); G.pos = clamp(G.pos + G.vel * dt, -1, 1); if (Math.abs(G.pos) >= 1) G.vel *= -0.4;
      const ok = Math.abs(G.pos) < half;
      if (!ok) { G.spilt += dt; if (Math.floor(G.t * 6) !== G.k) { G.k = Math.floor(G.t * 6); g.burst('milk', g.up(me, -0.3, 1.75, 0.1), { n: 3, s: 0.3 }); } }
      G.u = Math.min(1, G.u + dt / K.haulSec);
      const x = lerp(from[0], to[0], G.u), z = lerp(from[1], to[1], G.u), ry = Math.atan2(to[0] - from[0], to[1] - from[1]);
      Object.assign(me.b, { x, z, ry, speed: G.sp, y: g.w.height(x, z) }); me.tilt[1] = -G.pos * 0.12;
      const [cx, , cz] = g.up(me, 0.55, 0, 0.35);
      Object.assign(ch.b, { x: cx, z: cz, ry: ry - 0.5, speed: G.sp, y: g.w.height(cx, cz) });
      g.hud.track = { kind: 'balance', label: 'Keep the glass level', pos: G.pos / 2 + 0.5, lo: 0.5 - half / 2, hi: 0.5 + half / 2, prog: G.u };
      if (G.u >= 1) { G.hit(G.spilt < 1 ? 2 : 1, G.spilt < 1 ? 'Not a drop' : 'Mostly intact'); return G.result(); }
    },
    auto: (g, G) => ({ x: clamp(-G.pos * 4 - G.vel * 2, -1, 1) }),
    end() { me.tilt[1] = 0; me.overlay(null); ch.overlay(null); me.gait = 'walk'; me.b.speed = ch.b.speed = 0; },
  });
}

// Keep the bluff aloft between saying too little and saying far too much.
function bluff(g, blocks, o = {}) {
  const me = g.me, leb = g.a('lebowski'), br = g.a('brandt');
  const total = blocks.reduce((s, b) => s + lengthOf(g, b), 0);
  return game(g, {
    kind: 'bluff', mode: 'move', buttons: { act: 'Sip' }, goal: o.goal || 'Keep the bluff going',
    help: help('A / D to balance the bluff. Space to buy time with a sip.', 'Steer the bluff with your thumb. Sip to buy time.', 'Stick to balance the bluff, A to sip'),
    start(g, G) {
      Object.assign(G, { pos: 0, vel: 0, i: 0, cur: null, gap: 0.3, out: 0, warn: 0, jolt: 1.8, sips: 2, calm: 0, slip: 0, done: 0, conf: 0.7, side: 1 });
      g.vars.bluff = G; me.pose('sitForward');
    },
    update(dt, inp, g, G) {
      const half = clamp(K.bluffZone * g.window * (1 - G.i * 0.05), 0.25, 0.7);
      if (!G.cur || G.cur.done) {
        if (G.cur) { G.cur = null; G.i++; G.gap = 0.35; if (G.out < 0.8) G.hit(2, 'Convincing'); else if (G.out < 2.5) G.hit(1, 'Plausible-ish'); else G.miss('Shaky'); G.out = 0; }
        if (G.i >= blocks.length) return G.result({ solid: G.misses === 0 && G.perfect >= Math.ceil(blocks.length / 2) });
        if ((G.gap -= dt) <= 0) {
          G.cur = say(g, blocks[G.i]);
          g.camera(G.i % 2 ? DUDE({ x: -0.45, fov: 36, push: 0.2, sec: 5 }) : DUDE({ x: 0.05, fov: 42, push: 0.2, sec: 5 }));
        }
      }
      G.done += dt;
      if ((G.jolt -= dt) <= 0) {
        G.jolt = 1.6 + g.rand() * 1.2; G.side = g.rand() < 0.5 ? -1 : 1;
        if (G.calm <= 0) { G.vel += G.side * K.bluffJoltPerSec / g.ease; g.sfx('jab', 0.35); leb.act(G.side > 0 ? 'point' : 'headshake', 1); br.act('flinch', 0.7); }
      }
      if (inp.press) {
        if (G.sips > 0 && G.calm <= 0) { G.sips--; G.calm = 2; sip('me')(g); g.toast('Buying time'); }
        else g.sfx('deny', 0.3);
      }
      G.calm -= dt;
      const drift = (Math.sin(G.t * 1.1 + 1) + Math.sin(G.t * 2.3) * 0.6) * K.bluffDriftPerSec * 1.5 / g.ease * (G.calm > 0 ? 0.2 : 1);
      if (G.calm > 0) G.vel -= G.pos * 3 * dt;
      G.vel += (drift + (inp.x || 0) * K.bluffPushPerSec * 1.3) * dt;
      G.vel *= Math.exp(-1.9 * dt); G.pos = clamp(G.pos + G.vel * dt, -1, 1); if (Math.abs(G.pos) >= 1) G.vel *= -0.3;
      const ok = Math.abs(G.pos) < half;
      G.warn -= dt;
      if (ok) G.conf = Math.min(1, G.conf + K.bluffGainPerSec * dt);
      else {
        G.out += dt; G.conf = Math.max(0.05, G.conf - K.bluffDrainPerSec * dt);
        if (G.warn <= 0) {
          G.warn = 3; me.act('flinch', 0.7); g.sfx('jab', 0.5, 0.8);
          const b = G.pos < 0 ? 'slip' : 'slip2';
          if (G.slip < 2) { G.slip++; say(g, b, { 0: [G.pos < 0 ? LEB() : BRANDT(), later(1.6, () => g.camera(DUDE({ fov: 38 })))] }); }
          else g.judge(0, G.pos < 0 ? 'Too vague' : 'Overexplaining');
        }
      }
      me.tilt[1] = -G.pos * 0.06; me.feel(ok ? 'scheming' : 'flustered');
      g.meter('Credibility', G.conf);
      g.count(`Sips left: ${G.sips}`);
      g.hud.track = { kind: 'balance', label: ok ? 'Sounding sure' : G.pos < 0 ? 'Too vague' : 'Overexplaining', pos: G.pos / 2 + 0.5, lo: 0.5 - half / 2, hi: 0.5 + half / 2, prog: Math.min(1, G.done / (total + 1)), pips: [G.i, blocks.length] };
    },
    auto: (g, G) => ({ x: clamp(-G.pos * 4 - G.vel * 2, -1, 1) }),
    skip(g) { for (const b of blocks) g.block(b); return { solid: true }; },
    end() { me.tilt[1] = 0; me.feel(null); g.vars.bluff = null; },
  });
}

export default {
  lines,
  spare: ['slip', 'slip2', 'waffle', 'waffle2'],
  scenes: [
    {
      id: 'tony', title: 'Riding with Tony', set: 'limo', look: 'day', music: 'easy', amb: 'car', gfx,
      me: ['dude', 'back', 'sitSlouch', { hold: 'drink', fixed: true }], cast: { tony: ['driver', 'drive', { fixed: true }] },
      vars: { drive: { speed: 13, road: 'city', traffic: 0.8, follow: 'beetle', followGap: 22 } },
      *run(g) {
        const me = g.me, t = g.a('tony');
        driving(g, 13, 'city'); key(g, 0.12, '#fff0e0');
        const by = { tony: TONY(), dude: DUDE({ fov: 46 }) };
        g.camera(view(g, 'wide', 0.15, 8)); fadeIn(g, 0.8);
        yield 1;
        yield talk(g, 'joke', { by, 0: [view(g, 'wide', 0.15, 8), later(3.5, () => g.camera(cam([0.5, 1.22, -0.9], [-0.38, 1.05, -2.25], 40, { dof: 0.4 })))], 1: [TONY({ x: 0.75, z: -2.75, fov: 48 }), act('tony', 'laughOnce'), () => t.look([0.6, -1.5])], 2: [DUDE({ fov: 44 }), act('me', 'laughOnce')], keep: true });
        g.mark('laugh');
        // laugh along with the driver
        me.pose('sitLaugh');
        yield g.rhythm({ bpm: 110, n: 6, every: 1, verb: 'Laugh along', goal: 'Laugh along with Tony', cam: DUDE({ x: -0.4, fov: 44 }),
          onHit: (g, i) => { g.sfx('laugh', 0.35, 0.9 + i * 0.04); if (i % 2) t.act('laughOnce', 1); me.act(i % 3 ? 'laughOnce' : 'slap', 0.8); },
          onMiss: () => me.act('cough', 0.7) });
        me.pose('sitSlouch'); sip('me')(g);
        g.mark('dumps');
        yield talk(g, 'dumps', { by, 0: [DUDE({ push: 0.25, sec: 6 }), act('me', 'shrug')], 1: act('tony', 'wave'), 2: [DUDE({ fov: 48 }), act('me', 'toast')],
          3: [cam([0.3, 1.25, 0.6], [-0.2, 1.0, -3], 55), () => { driving(g, 0, 'city'); g.sfx('brake', 0.3); }], keep: true });
        yield fadeOut(g, 0.6);
      },
    },
    {
      id: 'curb', title: 'The blue Bug', set: 'court', look: 'day', amb: 'suburb', gfx,
      me: ['dude', [1.5, 12.4, PI], 'idle', { hold: 'drink' }],
      cast: { tony: ['car', 'drive', { seat: ['limo', 0], fixed: true }], chauffeur: [[-6, 16.2], 'idle', { hidden: true, fixed: true }] },
      props: { limo: ['stretch', [4.5, 14.5, PI / 2], { solid: [1, 3.9, 1.3] }], limo2: ['stretch', [-60, 17.5, PI / 2]], bug: ['beetle', 'far'] },
      *run(g) {
        const me = g.me, t = g.a('tony'), ch = g.a('chauffeur'), l2 = g.p('limo2');
        g.p('limo2').hide();
        g.camera(cam([-2.5, 1.6, 10.6], [3, 1.2, 14], 50)); fadeIn(g, 0.6); g.sfx('cardoor', 0.7);
        me.walk([3.5, 12.5], { speed: 1.3, direct: true, face: 0.6 }); yield 1.6;
        me.place([4.7, 12.7, 0.55]); t.look('me');
        const T = cam([6.6, 1.3, 12.5], [5.65, 1.12, 14.1], 36, { dof: 0.5 }), D = one('me', { bear: 1.2, a: 0, d: 1.9, fov: 36, turn: false, free: true });
        const bug = cam([16, 1.4, 18.8], [32, 0.8, 14.4], 14, { fov: [16, 12], sec: 4 });
        g.mark('bug');
        yield talk(g, 'bug', { by: { tony: T, dude: D }, 0: act('tony', 'point'), 1: act('me', 'doubletake'), 2: [bug, () => { me.face(PI / 2, true); g.setMusic('sneak'); }], keep: true });
        g.camera(null);
        yield g.go([12, 17.2], 'Get a better look at the Bug', { r: 1.8, mul: 1.2 });
        me.place([11.5, 17.2, PI / 2]);
        g.mark('grab');
        // the second limousine slides up behind
        l2.place([-24, 18.4, PI / 2]).show(); l2.v = 12; bed(g, 'engine', 0.3, 0.9);
        l2.move([3.5, 18.4, PI / 2], { sec: 2.2, ease: 'out' }); g.after(2.2, () => { l2.v = 0; bed(g, 'engine', 0.12, 0.7); });
        ch.place([7.6, 17.6, PI / 2]);
        const W = cam([15.5, 1.5, 19.8], [8.5, 1.2, 17.4], 48);
        yield talk(g, part(g, 'grab', 0, 1), { 0: [W, later(1.5, () => { g.sfx('cardoor', 0.7); ch.show().run([10.8, 17.4], { direct: true }); }, true)], keep: true });
        l2.place([3.5, 18.4, PI / 2]); ch.show().place(facing(g, [10.8, 17.5], me), 'grab'); me.face(ch, true); me.act('recoil', 0.8); g.sfx('cloth', 0.8); g.shake(0.3); g.setMusic('caper');
        const C = cover(g, 'me', 'chauffeur', { side: -1, d: 2.1, free: true });
        yield talk(g, part(g, 'grab', 1), { by: C.by, 0: [C.w, pose('chauffeur', 'grab')], 1: [C.A({ d: 2.4, fov: 42, drop: 0.05 }), pose('me', 'raise')], keep: true });
        me.pose('idle'); ch.pose('idle');
        g.camera(shot((dt, g) => ({ pos: [me.x - 2.6, 1.6, me.z + 2.0], at: [me.x, 1.4, me.z], fov: 48, k: 6 })));
        yield carry(g, [11.5, 17.2], [6.5, 20.2]);
        g.camera(cam([9, 1.5, 22.3], [3, 1.0, 19], 50));
        me.walk([2.5, 19.9], { speed: 2.4, direct: true }); yield 1.5; me.hide(); g.sfx('thud', 0.6); g.sfx('cardoor', 0.9);
        ch.walk([4.6, 19.9], { speed: 2.4, direct: true }); yield 1.0; ch.hide(); g.sfx('cardoor', 0.7);
        bed(g, 'engine', 0.35, 1.1); l2.v = 6; l2.move([60, 19, PI / 2], { sec: 6, ease: 'in' });
        yield 1.4; yield fadeOut(g, 0.7);
      },
    },
    {
      id: 'bluff', title: 'The bluff', set: 'limo', look: 'day', tags: ['second'], amb: 'car', gfx,
      me: ['dude', 'back', 'sitForward', { hold: 'drink', fixed: true }],
      cast: { lebowski: ['front', 'sit', { model: 'lebowski_coat', fixed: true }], brandt: ['front2', 'sit', { fixed: true }], chauffeur: ['driver', 'drive', { fixed: true }] },
      props: { gauze: ['early_gauze', [0.3, 0.66, 1.12, PI], { hidden: true, rx: 0.6 }] }, need: ['envelope'],
      vars: { drive: { speed: 12, road: 'city', traffic: 0.7, sway: 0.6 } },
      *run(g) {
        const me = g.me, leb = g.a('lebowski'), br = g.a('brandt');
        driving(g, 12, 'city'); key(g, 0.16, '#f4f0ea', { dist: 1.2, side: 0.6, up: 0.2 });
        me.look('lebowski'); leb.look('me'); br.look('me');
        const by = { dude: DUDE(), lebowski: LEB(), brandt: BRANDT() };
        const shake = k => () => g.shake(k);
        // flat on the seat, glass still upright
        me.place('back', 'slump');
        g.camera(DUDE({ fov: 50, roll: 0.12 })); fadeIn(g, 0.4); g.sfx('thud', 0.7); g.shake(0.35);
        yield 0.9; me.pose('sitForward'); me.act('shake', 0.8); yield 0.6;
        g.mark('talk');
        yield talk(g, 'talk', { by, 0: [PAIR(), act('lebowski', 'point')], 1: act('brandt', 'shrug'), 2: [LEB({ fov: 28 }), pose('lebowski', 'sitForward')], 3: [TIGHT(), act('me', 'shrug')],
          4: [LEB({ push: 0.3 }), act('lebowski', 'slam'), shake(0.2)], 5: act('brandt', 'nod'), keep: true });
        yield talk(g, 'fine', { by, 0: act('me', 'no'), 1: PAIR(), 2: [LEB({ fov: 27 }), act('lebowski', 'fist'), shake(0.3)], keep: true });
        yield talk(g, 'we', { by, 0: act('me', 'shrug'), 1: [LEB({ fov: 26 }), () => g.sfx('sting', 0.3)], 2: [TIGHT(), act('me', 'no')], keep: true });
        g.mark('bluff');
        g.setMusic('heist');
        g.block('slip'); g.block('slip2');
        const r = yield bluff(g, ['stall1', 'stall2', 'stall3', 'stall4']);
        g.quiet();
        yield talk(g, 'blather', { 0: [LEB(), act('lebowski', 'shrug')], keep: true });
        const i = yield g.choose([{ text: g.block('theory').find(e => e.k === 'say').text, q: 2 }, { text: g.block('waffle').find(e => e.k === 'say').text, q: 0 }], { who: 'lebowski', prompt: 'Commit to the bluff', sec: r.solid ? 10 : 7 });
        if (i === 0) yield talk(g, 'theory', { 0: [DUDE({ push: 0.3, sec: 4 }), act('me', 'point')], 1: [TIGHT({ fov: 27 }), act('me', 'slam')], end: [PAIR({ push: 0.2, sec: 2 }), () => g.setMusic(null)], keep: true });
        else {
          yield talk(g, 'waffle', { 0: [DUDE(), act('me', 'facepalm')], keep: true });
          yield talk(g, 'waffle2', { 0: [TIGHT({ fov: 27 }), act('me', 'slam')], keep: true });
          g.camera(PAIR()); g.setMusic(null); yield 1.4;
        }
        g.mark('case');
        g.setMusic('heist');
        yield talk(g, part(g, 'case', 0, 3), { by, 0: [DUDE({ push: 0.2 }), act('me', 'shrug')], 1: [DUDE({ x: -0.45, fov: 38 }), act('me', 'point')], 2: [TIGHT(), act('me', 'point'), later(5, () => g.camera(PAIR({ push: 0.2, sec: 3 })))], keep: true });
        g.setMusic(null);
        yield talk(g, part(g, 'case', 3), { by, 0: [LEB({ fov: 28 }), pose('lebowski', 'sit')], 1: act('brandt', 'headshake'), keep: true });
        yield talk(g, 'cash', { by, 0: [DUDE({ fov: 44 }), pose('me', 'sitSlouch'), later(1, sip('me'))], 1: [DUDE({ x: -0.4 }), act('me', 'shrug')], 2: [LEB({ fov: 27 }), () => g.sfx('dun', 0.4)], 3: act('me', 'nod'), keep: true });
        g.mark('envelope');
        g.setMusic('tension');
        br.hold('envelope');
        yield talk(g, part(g, 'envelope', 0, 1), { 0: [PAIR({ x: 0.4 }), act('brandt', 'offerUp')], keep: true });
        br.hold(null); me.hold('envelope').pose('sitRead'); g.sfx('paper', 0.7);
        yield talk(g, part(g, 'envelope', 1, 3), { by, 0: [LEB({ push: 0.3, sec: 8 }), later(4, () => g.camera(DUDE({ fov: 38 })))], 1: [LEB({ fov: 28 }), pose('lebowski', 'sitForward')], keep: true });
        g.camera(cam([0.1, 1.25, 0.55], [0.3, 0.75, 1.3], 40, { dof: 0.5 }));
        yield g.scrub({ verb: 'Open', goal: 'Open the envelope', n: 8, sfx: 'rip', done: 'Opened', onFill: (g, v) => { if (v > 0.6 && g.p('gauze').hidden) { me.hold(null); g.p('gauze').show(); } } });
        me.hold(null); g.p('gauze').show();
        g.camera(cam([0.2, 1.15, 0.5], [0.3, 0.7, 1.12], 36, { dof: 0.6 })); g.sfx('sting', 0.7); g.flash(0.15);
        yield 1.3;
        yield g.read('Inside the envelope', 'A wad of gauze, and at one end the faintest glint of green polish.', { art: art.gauze });
        me.feel('fear'); me.act('gasp', 1);
        yield talk(g, part(g, 'envelope', 3), { 0: [TIGHT({ fov: 28, push: 0.2 }), later(2.5, () => g.camera(LEB({ push: 0.4, sec: 4 })))],
          1: [LEB({ fov: 24, y: 1.05 }), act('lebowski', 'fist'), shake(0.5), () => { g.sfx('dun', 0.6); br.act('flinch', 1); }], keep: true });
        g.camera(TIGHT({ fov: 26 })); me.act('gasp', 1); yield 1.2;
        yield fadeOut(g, 0.5);
      },
    },
  ],
};

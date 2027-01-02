// 16. Garden Party
import lines from './lines/treehorn.js';
import { K } from './tuning.js';
import { roam, talk, pick, act, pose, sip, single, rel, named, shot, cam, swim, bed, fadeIn, fadeOut, cutaway, hush, clamp, PI, game, help, bar, extra, idle, key, spot, panel } from './lib.js';
import { pound, steady } from './play.js';
import * as art from './art.js';

const gfx = () => import('./gfx/treehorn.js');

// Frames the whole arc of the toss from beside it, tilting up a little as she rises.
const tossCam = (g, dx, dz) => { const c = g.pos('toss'); return shot(() => ({ pos: [c.x + dx, c.y + 1.3, c.z + dz], at: [c.x, c.y + 2.2 + (g.vars.toss?.h || 0) * 0.6, c.z], fov: 52, dof: 0 })); };

// Heave the blanket in slow motion.
function toss(g) {
  return game(g, {
    kind: 'toss', mode: 'tap', buttons: { act: 'Heave' }, goal: 'Join in the blanket toss',
    help: help('Space as the blanket dips to heave again', 'Tap Heave as the blanket dips', 'A as the blanket dips'),
    start(g, G) { G.i = 0; G.ph = 0.55; G.amp = 0.7; G.live = false; },
    update(dt, inp, g, G) {
      G.ph += dt / K.tossSec;
      const u = G.ph % 1, win = 0.13 * g.window, err = Math.min(u, 1 - u);
      g.vars.toss = { h: 4 * u * (1 - u) * G.amp, k: u < 0.5 ? 1 - u * 2 : 0 };
      if (u > 0.5) G.live = true;
      if (inp.press && G.live) {
        if (err < win * 1.6) { const q = err < win * 0.6 ? 2 : 1; G.hit(q, q === 2 ? 'Sky high!' : 'Up she goes'); G.amp = q === 2 ? 1.15 : 0.95; }
        else { G.miss('Out of step'); G.amp = 0.55; }
        G.i++; G.live = false; G.ph = 0; g.sfx('cloth'); g.sfx('whoosh', 0.5, 0.6); g.sfx('cheer', 0.3, 0.7);
        if (G.i === 1) { g.say('toss'); g.camera(tossCam(g, 4.6, -4.2)); }
        if (G.i === 2) g.camera(tossCam(g, -4.4, 4.0));
      } else if (G.live && u > win * 1.6 && u < 0.5) { G.live = false; G.amp = 0.6; G.i++; G.miss('Late heave'); }
      const near = err < win * 1.6 && G.live;
      g.hud.track = { label: near ? 'Heave!' : 'Wait for the dip', pips: [G.i, K.tossCount], draw(c, w, h, C) {
        bar(c, 0, h * 0.35, w, h * 0.3, C.dim); bar(c, w * (1 - win * 1.6), h * 0.25, w * win * 1.6, h * 0.5, C.avocado); bar(c, 0, h * 0.25, w * win * 1.6, h * 0.5, C.avocado);
        c.fillStyle = C.cream; c.beginPath(); c.arc(u * w, h * 0.8 - 4 * u * (1 - u) * h * 0.6, h * 0.16, 0, 7); c.fill();
      } };
      if (G.i >= K.tossCount && u > 0.6) return G.result();
    },
    auto: (g, G) => ({ press: G.live && G.ph % 1 > 0.98 }),
    end() { g.block('toss'); },
  });
}

// The pencil rubbing. Freeze whenever footsteps sound on the stair.
function rub(g) {
  return game(g, {
    kind: 'rub', mode: 'drag', buttons: { act: 'Shade' }, goal: 'Shade in the notepad',
    help: help('A / D back and forth, or drag. Stop when you hear footsteps', 'Rub back and forth. Stop when you hear footsteps', 'Stick left and right. Stop when you hear footsteps'),
    cam: cam([4, 1.3, -8.2], [4.3, 1.5, -6.55], 42, { dof: 0.6 }),
    start(g, G) { Object.assign(G, { v: 0, side: 0, acc: 0, next: 3, alert: 0, caught: false, n: 0 }); },
    update(dt, inp, g, G) {
      let add = 0; const s = Math.sign(Math.abs(inp.x || 0) > 0.4 ? inp.x : 0);
      if (s && s !== G.side) { G.side = s; add = 1; }
      if (inp.press) add = 1;
      G.acc += Math.abs(inp.pdx || 0) + Math.abs(inp.pdy || 0); if (G.acc > 0.12) { G.acc = 0; add = 1; }
      if (G.alert > 0) {
        G.alert -= dt;
        if ((G.step -= dt) <= 0) { G.step = 0.45; g.sfx('step', 0.8, 0.8); }
        if (add && G.alert < 1.3 && !G.caught) { G.caught = true; G.miss('Shh!'); g.shake(0.15); }
        if (G.alert <= 0) { if (!G.caught) G.hit(1, 'All clear'); g.me.look(null); g.camera(G.cam); G.next = 3 + g.rand() * 2; }
      } else {
        if (add) { G.v = Math.min(1, G.v + add / K.sneakStrokes * g.ease); g.sfx('scrub', 0.5, 1.3); g.vars.rub = (g.vars.rub || 0) + 1; }
        if ((G.next -= dt) <= 0 && G.n < 2 && G.v < 0.85) { G.n++; G.alert = 2; G.step = 0; G.caught = false; g.sfx('creak', 0.7); g.me.look('stairtop'); g.camera('stair'); }
      }
      const step = Math.round(G.v * 46); if (g.hud.panel?.key !== 'rub' + step) g.hud.panel = panel('rub' + step, '', (c, w, h) => art.doodle(c, w, h, step / 46));
      g.hud.track = { label: G.alert > 0 ? 'Footsteps! Freeze' : 'Rub back and forth', draw(c, w, h, C) { bar(c, 0, h * 0.3, w, h * 0.4, G.alert > 0 ? 'rgba(212,88,42,.5)' : C.dim); bar(c, 0, h * 0.3, w * G.v, h * 0.4, G.alert > 0 ? C.rust : C.mustard); } };
      if (G.v >= 1) { G.hit(G.misses ? 1 : 2, 'There it is'); return G.result(); }
    },
    auto: (g, G) => (G.alert > 0 ? {} : { x: Math.floor(G.t * 6) % 2 ? 1 : -1 }),
    end() { g.me.look(null); },
  });
}

export default {
  lines,
  scenes: [
    {
      id: 'door', title: 'Fortifying the door', set: 'bungalow', look: 'night', inside: 'night', amb: 'room', tags: ['tidy', 'holes', 'brace'], gfx,
      me: ['dude_cardigan', 'brace', 'kneelHammer', { hold: 'mallet' }],
      cast: { woo: ['outside', 'idle', { hidden: true }], blond: ['outside', 'idle', { hidden: true }] },
      need: ['plank', 'late_nail', 'chair'],
      *run(g) {
        const me = g.me, woo = g.a('woo'), blond = g.a('blond'), b = g.pos('brace');
        // how far ahead the door is; the built set swings its own door
        const fx = Math.sin(b.ry), fz = Math.cos(b.ry), D = g.x.door;
        const reach = D ? clamp((D.hinge[0] - b.x) * fx + (D.hinge[2] - b.z) * fz, 0.7, 1.8) : clamp(g.w.ray(b.x, b.z, fx, fz, 2.5, 1.5), 0.8, 1.6);
        const pz = reach - 0.23, top = D ? 0.09 : 0.04;
        g.vars.brace = { ...b, reach, pz, top };
        if (D) g.vars.door = 0; else g.prop('plank', 'plank', g.rel(b, 0, pz));
        me.place(g.rel(b, 0, pz - 0.6));
        g.effect('fill', 'light', g.up(b, 0.8, 1.8, -0.8), { c: '#ffc890', i: 0.25, r: 5, kind: 'fill' });
        me.v.phone = 1; me.v.k = 0;
        const low = rel(g, b, [-0.95, 0.3, reach - 0.2], [0, 0.65, pz - 0.45], { fov: 60, dof: 0.3 });
        const side = rel(g, b, [-1.6, 0.9, pz - 0.5], [0, 0.6, pz - 0.3], { fov: 48, safe: true });
        g.camera(low); fadeIn(g, 0.8); yield 1;
        g.mark('hammer');
        const calls = ['call1', 'call2', 'call3', 'call4']; let ci = 0, lift = 0;
        g.say(calls[ci++]);
        yield pound(g, {
          kind: 'hammer', n: K.nails * K.blowsPerNail, verb: 'Hammer', label: 'Nail down the brace', goal: 'Nail a brace behind the door', done: 'Fortified',
          onStrike(g, p, q, n) {
            lift = 1; g.vars.nails = p; g.sfx('hammer', 0.6 + q * 0.2, 0.9 + g.rand() * 0.2); g.shake(0.08 + q * 0.05); g.rumble(0.3, 50);
            g.burst('dust', g.up(b, (g.rand() - 0.5) * 0.7, top, pz), { n: 3, s: 0.25 });
            if (p > ci / 4.2 && ci < 4) { g.say(calls[ci++], { now: ci === 4 }); if (ci === 2) g.camera(side); if (ci === 4) g.camera(low); }
          },
          each(dt) { lift = Math.max(0, lift - dt * 3.5); me.v.k = Math.sin(lift * PI); },
        });
        for (const c of calls) g.block(c);
        g.vars.nails = 1; me.v.k = 0;
        if (ci < 4) g.say('call4');
        yield hush(g, 8);
        g.camera(side);
        yield talk(g, 'call5');
        me.v.phone = 0; g.sfx('hangup'); me.hold(null);
        // wedge the chair
        g.mark('chair');
        me.stand(g.rel(b, -0.9, -0.3)); me.face(g.rel(b, 0, reach), true); g.camera(rel(g, b, [1.3, 1.5, -1.8], [-0.3, 0.9, 0.4], { fov: 50, safe: true }));
        yield g.press('Wedge a chair under the knob');
        const chair = g.prop('chair', 'chair', g.rel(b, 0, reach - 0.55), { rx: 0.35, dy: 0.08 }); g.sfx('thud', 0.6); g.sfx('creak', 0.5);
        me.act('brush', 1.2);
        yield talk(g, 'brace', { 0: [() => me.face(g.rel(b, 1.0, -1.2), true), single('me', { a: 0.3, d: 1.8 })] });
        yield 0.8;
        // and it opens outward
        g.mark('thugs');
        g.camera(rel(g, b, [0.9, 1.6, -2.6], [-0.1, 1.15, reach], { fov: 50, safe: true }));
        g.sfx('click'); yield 0.3; g.sfx('creak'); g.sfx('door');
        if (D) { g.vars.door = 1; g.vars.doorRate = 2.5; } else g.flash(0.25);
        g.tween(chair, { rx: 1.5 }, 0.5, 'in'); chair.move(g.rel(b, -0.9, reach - 0.7), { sec: 0.5, ease: 'in', dy: 0.2 });
        g.after(0.5, () => { g.sfx('thud'); g.sfx('clank', 0.4); g.shake(0.2); });
        const inA = spot(g, b, 0.45, reach - 0.75, PI), inB = spot(g, b, -0.4, reach - 0.5, PI);
        if (D) { woo.place('outside').show(); blond.place(g.rel('outside', 0.6, -0.6)).show(); woo.walk(inA, { direct: true }); blond.walk(inB, { direct: true }); }
        else { woo.place(inA).show(); blond.place(inB).show(); }
        me.walk(spot(g, b, -0.7, -0.9), { speed: 1.5 }); me.act('recoil', 0.8);
        g.setMusic('heist'); yield 1.2;
        me.place(spot(g, b, -0.5, -1.5)); me.face(woo, true); woo.place(inA).face(me, true); blond.place(inB).face(me, true);
        yield talk(g, 'thugs', {
          0: single('woo', { from: 'me', a: 0.4 }), 1: [single('blond', { from: 'me', a: -0.4 }), pose('blond', 'arms')], 2: single('woo', { from: 'me', a: 0.3, d: 1.4, fov: 30 }),
          3: [single('me', { from: 'woo', a: -0.4 }), act('me', 'shrug')],
        });
        g.fadeV = 1; g.sfx('thud', 0.5); yield 0.5;
      },
    },
    {
      id: 'beach', title: 'The beach party', set: 'beach', look: 'night', music: 'exotica', amb: 'party', gfx,
      opts: { look: { skyI: 0.4, exp: 1.5, sunI: 0.2, env: 0.6, fog: 0.006, fogCol: [0.02, 0.016, 0.016], city: [0.04, 0.022, 0.014], moon: 0, stars: 0.3, sat: 1.1, lightK: 1.8, bloom: 0.25 } },
      me: ['dude_cardigan', 'start'], names: { woman2: 'Party guest', man2: 'Party guest', woman: 'Party guest' },
      cast: {
        woman2: ['toss', 'late_flung', { model: 'guest2', rate: 0.4 }],
        t0: extra('guest', [3.6, 4, -PI / 2], 'late_toss'), t1: extra('bowler4', [0.4, 4, PI / 2], 'late_toss'), t2: extra('man2', [2, 5.6, PI], 'late_toss'), t3: extra('guest2', [2, 2.4, 0], 'late_toss'),
        man2: ['g1', 'idle', { model: 'guest', name: 'Party guest', hold: 'beer' }], woman: ['g2', 'idle', { model: 'patron2', name: 'Party guest', hold: 'drink' }],
        x0: extra('guest', 'x0', 'dance'), x1: extra('guest2', 'x1', 'dance2'), x2: extra('bowler3', 'x2', 'dance3'), x3: extra('dancer2', 'x3', 'dance'),
        x5: extra('guest', 'x5', 'idle', { hold: 'beer' }), x6: extra('guest2', 'x6', 'laugh'), x8: extra('bowler2', 'x8', 'dance2'),
        x4: extra('patron', 'x4', 'dance3'), x7: extra('patron2', 'x7', 'dance'), x9: extra('guest', 'x9', 'dance2'),
        x10: extra('guest2', [-7, 4.4, 0.3], 'dance3'), x11: extra('patron', [-10.5, 9.5, 1.9], 'dance2'), x12: extra('bowler4', [-16, 12.9, 0.6], 'sitGround'), x13: extra('guest', [4.2, 20.1, 2.9], 'sitGround'),
        x14: extra('patron2', [12.4, 8.4, -1.9], 'pour', { hold: 'bottle_v' }), x15: extra('guest', [15.2, 0.6, -1.2], 'idle', { hold: 'drink' }),
        treehorn: ['hostfrom', 'idle', { hidden: true, hold: 'drink' }],
      },
      need: ['beer', 'drink', 'bottle_v'],
      *run(g) {
        const me = g.me, fl = g.a('woman2'), th = g.a('treehorn'), c = g.pos('toss'), crew = ['t0', 't1', 't2', 't3'].map(i => g.a(i));
        bed(g, 'waves', 0.3); bed(g, 'fire', 0.2);
        g.vars.toss = { h: 0, k: 0 }; g.vars.tossAt = [c.x, c.y, c.z];
        let ph = 0;
        g.tick(dt => {
          if (g.game?.kind !== 'toss') { ph = (ph + dt / K.tossSec) % 1; g.vars.toss = { h: 4 * ph * (1 - ph) * 0.8, k: ph < 0.5 ? 1 - ph * 2 : 0 }; }
          const T = g.vars.toss; fl.b.x = c.x; fl.b.z = c.z; fl.b.y = c.y + 1.0 + T.k * 0.85 - 0.3 * (1 - Math.min(1, T.h * 3)) + T.h * K.tossApexM; fl.b.ry += dt * 0.35; fl.v.k = Math.min(1, T.h * 1.5);
          for (const a of crew) a.v.k = T.k;
        });
        idle(g, ['x5', 'x6', 'x15', 'man2', 'woman'], ['drink', 'laughOnce', 'nod'], 3);
        for (const id in g.cast) if (id[0] === 'x') g.cast[id].rate = 0.6; // the party drifts in slow motion
        g.camera(tossCam(g, 3.6, 5.0));
        fadeIn(g, 2); yield 3;
        g.mark('toss');
        yield toss(g);
        yield hush(g, 3);
        g.camera(named(g, 'wide', { to: [9.5, 3.0, -7], sec: 8 })); yield 3.5;
        key(g, 0.25, '#ffb070');
        g.mark('mingle');
        me.place([18, 1, -PI / 2]);
        yield roam(g, [
          { at: [3, 9.5], label: 'Head for the bonfire', r: 2.5 },
          { at: '$man2', label: 'Nod at the friendly guest', say: 'find1', opt: true, r: 3 },
          { at: [6.5, -1.2], label: 'Eye the tiki torch', say: 'find2', opt: true, r: 2.5 },
          { at: '$woman', label: 'Talk to the guest at the bar', say: 'find3', opt: true, r: 3 },
        ], { goal: 'Find your host' });
        g.mark('host');
        me.place('meet').hide(); g.a('x8').hide(); g.a('x2').hide();
        th.place([-3.2, 13.5]).show(); th.walk('host', { speed: 1.1 });
        g.camera(cam([2.4, 2.5, 6.4], [-2.2, 2.35, 11], 34, { dof: 0.5 }));
        yield 3;
        me.show(); th.place('host');
        yield talk(g, 'welcome', { 0: [single('treehorn', { from: 'me', a: 0.5, d: 2.6, push: 0.5, free: true }), act('treehorn', 'toast')] });
        yield 0.8; yield fadeOut(g, 1);
      },
    },
    {
      id: 'house', title: 'Treehorn’s place', set: 'beachhouse', look: 'night', inside: 'night', music: 'exotica', amb: 'room', gfx, tags: ['rug'],
      opts: { ins: { lampI: 0.75, bakeI: 0.35, amb: 0.06, exp: 1.05, haze: 0.008, glow: 0.0015, bloom: 0.2 } },
      me: ['dude_cardigan', 'enter2'],
      cams: {
        dude: { pos: [-2.3, 1.25, -3.7], at: [-3.2, 1.1, -5.9], fov: 26, dof: 0.6 },
        dudeclose: { pos: [-2.75, 1.2, -4.5], at: [-3.2, 1.15, -5.95], fov: 28, dof: 0.8 },
        dudeside: { pos: [-4.6, 1.15, -4.3], at: [-3.2, 1.1, -5.9], fov: 27, dof: 0.6 },
        host: { pos: [-3.0, 1.15, -5.3], at: [-1.6, 1.5, -3.0], fov: 32, dof: 0.6 },
        host2: { pos: [-3.3, 1.15, -5.3], at: [-4.6, 1.5, -2.6], fov: 30, dof: 0.6 },
        over: { pos: [-3.75, 1.45, -6.3], at: [-1.7, 1.35, -3.0], fov: 40, dof: 0.5 },
        two: { pos: [0.6, 1.5, -1.0], at: [-2.6, 1.0, -4.6], fov: 42, dof: 0.2 },
        stair: { pos: [4.5, 3.0, 3.5], at: [9.2, 2.6, 0.2], fov: 48 },
        trio: { pos: [-3.1, 1.0, -5.5], at: [-1.6, 1.6, -3.0], fov: 46, dof: 0.4 },
        under: { pos: [-3.25, -0.3, -3.95], at: [-3.5, 0.55, -4.12], fov: 58, dof: 0 },
      },
      cast: { treehorn: ['enter'], woo: ['thug1', 'arms', { hidden: true }], blond: ['thug2', 'arms', { hidden: true }] },
      props: { pad: ['notepad', 'pad'] }, need: ['drink', 'handset', 'pencil', 'sheet', 'bottle_v'],
      *run(g) {
        const me = g.me, th = g.a('treehorn'), woo = g.a('woo'), blond = g.a('blond');
        g.camera(cam([-6.5, 1.5, 8.7], [-1.5, 1.0, -3], 58, { to: [-4.5, 1.4, 8.6], sec: 12, dof: 0 }));
        th.walk([[6, 0], 'way1'], { speed: 1.4 }); me.walk([[6.5, 1], [3.5, -0.5]], { speed: 1.3 });
        fadeIn(g, 1); yield 4;
        yield cutaway(g, () => { th.place('bar', 'pour').hold('bottle_v'); me.place('pit'); g.camera('two'); });
        g.mark('pad');
        yield talk(g, 'pad', { 0: [single('me', { a: 0.5, d: 2.4 }), act('me', 'peek')], 1: 'bar', 2: [() => { me.sit('dude', 'sitSlouch'); }, 'dude'] });
        th.place('host', 'idle').hold('drink');
        g.camera('host');
        yield talk(g, 'biz', {
          0: 'dude', 1: 'over', 2: 'dudeclose', 3: [() => { th.walk('give', { speed: 1.2 }); }, 'two'],
          4: [() => { th.place('give').hold(null).act('offerUp'); me.hold('drink'); g.sfx('ice'); }, single('treehorn', { from: 'me', a: 0.5, d: 1.8, h: -0.3 })],
          5: [() => { th.place('host'); }, 'host', act('treehorn', 'point')],
        });
        g.camera('host');
        yield pick(g, [['jab', 2, { 0: ['dude', sip('me')] }], ['nod', 1, { 0: ['dude', act('me', 'shrug')] }]], { who: 'treehorn' });
        th.walk('host2', { speed: 1.3 });
        yield talk(g, 'future', { 0: 'two', 1: ['dudeside', sip('me')], 2: [() => th.place('host2'), 'host2', act('treehorn', 'laughOnce')] });
        g.mark('bunny');
        yield talk(g, 'bunny', { 0: 'host2', 1: 'dude', 2: ['host2', act('treehorn', 'no')], 3: ['dudeside', pose('me', 'sitForward')], 4: 'two', 5: named(g, 'host2', { fov: [30, 22], sec: 6 }), 6: ['dude', act('me', 'shrug')] });
        me.pose('sitSlouch');
        // the call
        g.mark('phone');
        g.sfx('phone'); th.look('phone'); yield 1;
        yield talk(g, 'phone', {
          0: 'host2',
          1: [() => { th.look(null).place('phone', 'phone').hold('handset'); }, cam([4.2, 1.7, -5.2], [6.6, 1.5, -7.9], 40, { dof: 0.5 })],
          2: [() => { th.hold('sheet').pose('idle').face(me, true); g.sfx('rip', 0.6); g.sfx('hangup', 0.5); }, single('treehorn', { a: 0.3, d: 2.4 })],
        });
        th.hold(null).place([9.2, 3.2, PI]); g.camera('stair');
        th.walk(['stairtop'], { speed: 1.8, direct: true }); yield 3.2; th.hide(); g.sfx('door', 0.4);
        // the rubbing
        g.mark('sneak');
        g.setMusic('sneak'); me.hold(null).stand('dudestand'); me.gait = 'sneak';
        g.say('sneak');
        yield g.use('barfront', 'Inspect the notepad', { goal: 'Sneak over to Treehorn’s notepad', r: 1.8 });
        me.gait = 'walk'; me.place('barfront', 'write').hold('pencil');
        yield rub(g);
        g.camera('sneak');
        yield g.read('Treehorn’s secret note', 'A bowling pin. Sticking its tongue out.', { art: art.doodle, say: 'doodle', kind: 'hand' });
        g.sfx('door', 0.6); g.sfx('step'); me.hold(null).act('gasp', 0.6); g.setMusic('exotica');
        yield cutaway(g, () => { me.sit('dude', 'sitSlouch').hold('drink'); th.place('host', 'idle').show(); g.camera('host'); });
        g.mark('deal');
        yield talk(g, 'back', { 0: 'host', 1: ['dude', act('me', 'shrug')], 2: ['host', act('treehorn', 'offerUp')] });
        yield pick(g, [['refill', 2, { 0: ['dudeclose', act('me', 'toast')] }], ['refill2', 1, { 0: ['dude', act('me', 'offerUp')] }]], { who: 'treehorn' });
        me.hold(null); th.place(g.rel('phone', -1.2, 0), 'pour').hold('bottle_v');
        yield talk(g, 'deal', {
          0: [cam([3.6, 1.7, -5.6], [5.4, 1.4, -8], 40, { dof: 0.5 }), () => g.sfx('pour', 0.6)],
          1: [() => { me.hold('drink'); th.place('host', 'idle').hold(null); }, 'dudeside', sip('me')],
          2: ['dude', act('me', 'laughOnce')], 3: [swim('dudeclose', 0.4), sip('me')],
          4: [swim('dude', 0.8), () => { g.setMusic(null); g.tween(g.grade, { mem: 0.3 }, 5); }],
        });
        // the room swims
        g.mark('woozy');
        me.hold(null).stand([-1.9, -4.9, 0.3]); th.hide(); me.feel('dazed'); g.setAmb('drone'); bed(g, 'hum', 0.3, 0.6);
        const sway = swim(shot(() => ({ pos: [-1.5, 1.55, -2.9], at: [me.x, 1.45, me.z], fov: 46, dof: 0.6 })), g => 1 + (g.vars.woozy || 0));
        yield steady(g, {
          kind: 'woozy', sec: K.woozySec, pull: K.woozyDriftPerSec, push: K.woozyPushPerSec, zone: 0.4, goal: 'Stay on your feet', label: 'That was a strong drink', verb: 'keep upright', slip: 'Whoa…', done: 'Still… mostly up', cam: sway,
          onMove(g, x, inside, dt, G) { me.tilt[1] = -x * 0.12; me.b.x = -1.9 + x * 0.3; g.vars.woozy = G.t / K.woozySec + Math.abs(x) * 0.5; g.grade.mem = 0.3 + g.vars.woozy * 0.3; g.grade.dof = 0.4 + Math.abs(x) * 0.6; },
          onKick() { g.sfx('heartbeat', 0.5); },
        });
        g.grade.dof = 0; me.tilt[1] = 0.05;
        const W = c => swim(c, 1.3);
        yield talk(g, 'woozy', {
          0: [() => { me.sit('dude', 'sitSlouch'); me.tilt[1] = 0.08; }, W('dudeclose')],
          1: [() => { th.place('host').show(); woo.show(); blond.show(); }, W('trio')],
          2: W('dude'),
        });
        // onto the glass
        g.mark('fall');
        me.tilt[1] = 0; me.stand([-1.9, -4.1, -PI / 2]); th.place('host2'); g.camera(W(cam([-3.0, 1.4, -1.3], [-2.7, 0.9, -4.2], 55)));
        yield g.over(1.1, u => { me.tilt[0] = u * 1.3; }, 'in');
        me.tilt[0] = 0; me.place('fall', 'lieGlass'); g.vars.fallen = true; g.tag('rug', false);
        g.sfx('thud'); g.sfx('clink', 0.8); g.shake(0.5); bed(g, 'hum', 0.15, 0.5);
        const [tx, ty, tz] = g.x.table;
        g.camera(named(g, 'under', { fov: [58, 50], sec: 10 }));
        g.effect('under', 'light', [tx + 0.1, ty - 0.1, tz + 0.9], { c: '#ffd0a0', i: 0.25, r: 4, kind: 'fill' });
        th.place([tx - 0.75, tz - 0.8], 'idle').face([tx - 0.3, tz], true); woo.place([tx - 1.15, tz + 0.1], 'idle').face([tx, tz], true); blond.place([tx - 0.1, tz - 0.85], 'idle').face([tx - 0.3, tz], true);
        for (const a of [th, woo, blond]) a.look('me');
        g.tween(g.grade, { mem: 0.6, sat: 0.8 }, 8);
        yield 1;
        yield talk(g, 'rug', { 1: () => { g.fade(0.6, 4); } });
        me.shut(true); g.sfx('dream', 0.6); yield fadeOut(g, 2);
      },
    },
  ],
};

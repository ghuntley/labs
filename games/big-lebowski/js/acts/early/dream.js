// 7. High and Dry
import lines from './lines/dream.js';
import { K, LATE, PI, act, bed, cam, clamp, cut, damp, facing, fadeIn, fadeOut, forever, game, help, key, later, lerp, one, part, roam, say, shot, talk } from './lib.js';
import * as art from './art.js';

const gfx = () => import('./gfx/dream.js');
const home = () => import('./gfx/common.js');
const SKY = { sky: 'afterglow', sun: [10, 200], sunCol: [0.75, 0.7, 1.0], sunI: 1.1, env: 0.7, skyI: 0.22, skyTint: [0.4, 0.6, 1.4], desat: 0, smog: 0.6, smogH: 0.05, smogCol: [0.3, 0.13, 0.08], fog: 0.0004, fogCol: [0.02, 0.035, 0.1], fogOwn: 1, fogMix: 0.3, disc: 0, exp: 1.4, sat: 1.15, bloom: 0.22, lamps: 1, memory: 0.15 };

// The path Maude's rug weaves through the sky.
const pathX = d => Math.sin(d / 160) * 15 + Math.sin(d / 71 + 1) * 5;
const pathY = d => Math.sin(d / 120 + 2) * 6 + Math.sin(d / 53) * 2;

function chase(g) {
  const F = g.vars.fly, me = g.me;
  let cx = me.x, cy = me.y;
  return shot((dt, g, S) => {
    cx = damp(cx, me.x, 3, dt); cy = damp(cy, me.y, 3, dt);
    if (Math.abs(cx - me.x) > 8) { cx = me.x; cy = me.y; }
    const boost = clamp((F.v - K.flySpeedMps) / (K.flyBoostMps - K.flySpeedMps), 0, 1);
    return { pos: [cx * 0.9 + me.x * 0.1, cy + 2.4, K.flyCamDistM + boost], at: [me.x, me.y - 0.4, -14], fov: 62 + boost * 8 * (S ? S.opts.motion : 1), roll: -F.vx * 0.006 };
  });
}

// Follow the rug through rings of light, or (`stars`) swoop low along a trail of stars.
function flight(g, o = {}) {
  const F = g.vars.fly, me = g.me, stars = !!o.stars, N = stars ? K.flyStars : K.flyRings, gap = stars ? K.flyStarGapM : K.flyRingGapM, R = stars ? K.flyStarM : K.flyRingM;
  const cols = ['#ffc860', '#ff80c0', '#70d0ff'];
  return game(g, {
    kind: stars ? 'swoop' : 'flight', mode: 'move', buttons: { act: 'Soar' }, goal: stars ? 'Swoop low and gather the stars' : 'Fly after the rug', cam: chase(g),
    help: help(`WASD to steer ${stars ? 'through the stars' : 'through the rings'}. Hold Space to soar.`, `Steer ${stars ? 'through the stars' : 'through the rings'}. Hold Soar for speed.`, 'Stick to steer. Hold A to soar.'),
    start(g, G) {
      Object.assign(G, { rings: [], i: 0, said: {}, streak: 0, boost: 0, sw: 0 });
      for (let i = 0; i < N; i++) {
        const d = F.d + 100 + i * gap, at = [pathX(d) + (stars ? Math.sin(i * 0.9) * 3 : 0), pathY(d), F.d - d, 0];
        G.rings.push({ d, p: g.prop('ring' + i, stars ? '@star' : '@ring', at, { data: { r: R, c: cols[i % 3] } }) });
      }
      g.block('near'); g.block('far');
      if (stars) g.tween(F, { alt: K.flyDiveM }, 6);
    },
    update(dt, inp, g, G) {
      const soar = inp.held || inp.run;
      if (inp.press) g.sfx('whoosh', 0.4, 0.8);
      G.boost = Math.max(0, G.boost - dt);
      F.want = soar || G.boost > 0 ? K.flyBoostMps : K.flySpeedMps;
      F.vx = damp(F.vx, (inp.x || 0) * K.flyStrafeMps, K.flyRespPerSec, dt); F.vy = damp(F.vy, (inp.y || 0) * K.flyClimbMps, K.flyRespPerSec, dt);
      me.b.x = clamp(me.x + F.vx * dt, -K.flySpanM, K.flySpanM); me.b.y = clamp(me.y + F.vy * dt, -K.flyRiseM, K.flyRiseM);
      const pose = soar || G.boost > 0 ? 'fly' : 'swim'; G.sw -= dt; if (me.anim !== pose && G.sw <= 0) { me.pose(pose); G.sw = 0.8; }
      // the rug keeps just ahead; clean flying closes the gap
      const want = clamp(K.flyLeadM - G.streak * 3 + Math.min(G.misses, 5) * 2 - (soar ? 5 : 0), 12, 48);
      F.lead = damp(F.lead, want, 0.8, dt);
      for (const r of G.rings) r.p.z = F.d - r.d;
      const r = G.rings[G.i];
      if (r && r.p.z >= -1) {
        const e = Math.hypot(me.x - r.p.x, me.y + 0.5 - r.p.y), lim = R * (stars ? 1 : 1.25) * g.window;
        if (stars) r.p.hide(); else r.p.data.gone = true;
        if (e < lim) {
          G.streak++; G.boost = stars ? 0.6 : 1.2;
          if (!stars || G.streak % 3 === 0) G.hit(e < R * 0.45 || stars ? 2 : 1, G.streak > 2 ? `${G.streak} in a row` : 'Gaining'); else { G.hits++; g.award(15); }
          g.sfx(stars ? 'chime' : 'sparkle', 0.5, 1 + (G.streak % 8) * 0.06); g.rumble(0.15, 50);
          if (stars) g.cue('pop', [r.p.x, r.p.y, -8]); else g.cue('sparkle', [r.p.x, r.p.y, -2]);
          if (!stars && G.streak >= 3 && !G.said.near) { G.said.near = 1; say(g, 'near'); }
        } else {
          G.streak = 0;
          if (stars) { G.misses++; g.sfx('tick', 0.3); } else G.miss('Drifted wide');
          if (!G.said.far && !g.vars.saidFar && (G.misses >= 2 || stars)) { G.said.far = g.vars.saidFar = 1; say(g, 'far'); }
        }
        G.i++;
        if (!stars && G.i === 6 && !G.said.near) { G.said.near = 1; say(g, 'near'); }
        if (stars && G.i === 8 && !g.vars.saidFar) { g.vars.saidFar = 1; say(g, 'far'); }
      }
      const nx = G.rings[G.i];
      g.hud.marks = nx && !stars ? [{ x: nx.p.x, y: nx.p.y, z: nx.p.z, h: 0 }] : [];
      g.count(`${stars ? 'Stars' : 'Rings'} ${G.hits} / ${N}`);
      g.meter('Closing in', 1 - (F.lead - 12) / 36);
      g.hud.track = { kind: 'bar', label: stars ? 'Low over the rooftops' : 'Over the city', v: G.i / N };
      if (G.i >= N) { G.end_ = (G.end_ || 0) + dt; if (G.end_ > 1.2) return G.result(); }
    },
    auto(g, G) {
      const r = G.rings[G.i]; if (!r) return {};
      return { x: clamp((r.p.x - me.x) * 0.25 - F.vx * 0.05, -1, 1), y: clamp((r.p.y - me.y - 0.5) * 0.35 - F.vy * 0.05, -1, 1), held: G.i % 5 === 4 };
    },
    end(g, r, G) { for (const q of G.rings) q.p.remove(); F.want = K.flySpeedMps; F.vx = F.vy = 0; me.pose('fly'); },
  });
}

// Steer the giant ball down the lane from inside it, through the arrows and round stray pins.
function rolling(g) {
  const L = g.x.lane, ball = g.p('shell'), me = g.me, half = L.half - K.ballRadiusM * 0.6;
  return game(g, {
    kind: 'roll', mode: 'move', buttons: { act: 'Push' }, goal: 'Steer for the pocket',
    help: help('A / D to steer through the arrows and round stray pins. Hold Space to push on.', 'Steer through the arrows, round the pins. Hold Push for speed.', 'Stick to steer. Hold A to push on.'),
    cam: shot((dt, g) => ({ pos: [ball.x * 0.6, 6.2, ball.z + 11], at: [ball.x * 0.8, 0.2, ball.z - 14], fov: 60, roll: (g.vars.roll?.vx || 0) * -0.015 })),
    start(g, G) {
      g.vars.roll = Object.assign(G, { v: K.ballSpeedMps, vx: 0, marks: [], obs: [], i: 0, gut: 0, gt: 0, d: 0, slow: 0 });
      const xs = [0, -2.4, -1, 2.2, 2.8, 0.5, -2.6, -1.5, 1.8, 2.6, -0.5, -2, 0.8], n = K.ballMarks, gap = (L.len - 60) / (n - 1);
      for (let i = 0; i < n; i++) {
        const x = xs[i % xs.length], z = -30 - i * gap;
        G.marks.push(g.prop('mk' + i, '@mark', [x, 0.06, z, 0], { data: { c: i === n - 1 ? '#ffc040' : '#40d0ff' } }));
        if (i > 2 && i < n - 1 && i % 2) G.obs.push(g.prop('ob' + i, 'pin', [x > 0 ? x - 4 : x + 4, 0, z, 0], { s: 9 }));
      }
      ball.place([0, K.ballRadiusM, 0, 0]); ball.show(); me.show().pose('tumble');
    },
    update(dt, inp, g, G) {
      G.slow -= dt;
      G.v = damp(G.v, K.ballSpeedMps * (inp.held ? 1.35 : 1) * (G.gut || G.slow > 0 ? 0.7 : 1), 2, dt);
      // the spin of the ball keeps pulling it off line
      const pull = Math.sin(G.d / 23) * 1.5 / g.ease + Math.sin(G.d / 9) * 0.5;
      G.vx = damp(G.vx, (inp.x || 0) * K.ballSteerMps + pull, 5, dt);
      ball.x += G.vx * dt; G.d += G.v * dt; ball.z = -G.d;
      const lim = L.half + 0.4;
      if (Math.abs(ball.x) > lim - 0.6) {
        if (!G.gut) { G.gut = 1; g.sfx('gutter', 0.8); g.shake(0.3); G.miss('Gutter!'); }
        ball.x = clamp(ball.x, -lim, lim);
        if ((G.gt += dt) > 1.2) { ball.x *= 0.6; G.vx = 0; G.gut = 0; G.gt = 0; g.sfx('boing', 0.5); }
      } else if (Math.abs(ball.x) < half - 0.5) { G.gut = 0; G.gt = 0; }
      ball.y = damp(ball.y, G.gut ? K.ballRadiusM - 0.6 : K.ballRadiusM, 8, dt);
      ball.data.spin = (ball.data.spin || 0) - G.v * dt * K.ballSpinPerM; ball.data.lean = -G.vx * 0.08;
      Object.assign(me.b, { x: ball.x, y: ball.y - 0.98, z: ball.z, ry: PI });
      g.loop('roll', 0.6, 0.5 + G.v / 30);
      if (G.d > 90 && !G.said) { G.said = 1; say(g, 'steer'); }
      for (const o of G.obs) if (!o.data.hit && Math.abs(o.z - ball.z) < 1.8 && Math.abs(o.x - ball.x) < (K.ballRadiusM + 0.5) * K.hurtMul) {
        o.data.hit = true; G.slow = 1; G.miss('Clipped a pin'); g.sfx('pin', 0.9, 0.6); g.shake(0.4); g.rumble(0.4);
        const x0 = o.x, z0 = o.z, sd = Math.sign(o.x - ball.x) || 1;
        g.over(1.2, u => { o.x = x0 + sd * u * 8; o.z = z0 - u * 14; o.y = Math.sin(u * PI) * 5; o.rz = -sd * u * 8; }, 'linear');
      }
      const m = G.marks[G.i];
      if (m && ball.z <= m.z) {
        const e = Math.abs(ball.x - m.x);
        if (e < 1.9 * g.window) { G.hit(e < 0.8 ? 2 : 1, 'On line'); g.sfx('chime', 0.5, 1 + (G.i % 8) * 0.05); g.burst('glint', [m.x, 1, m.z], { n: 20, s: 3 }); }
        else G.miss('Off line');
        m.hide(); G.i++;
      }
      g.hud.track = { kind: 'balance', label: G.gut ? 'In the gutter' : 'Find the line', pos: 0.5 + ball.x / lim / 2, lo: m ? 0.5 + (m.x - 1.9) / lim / 2 : 0.4, hi: m ? 0.5 + (m.x + 1.9) / lim / 2 : 0.6, prog: G.d / L.len };
      if (G.d >= L.len - 3) return G.result({ x: ball.x });
    },
    auto(g, G) { const m = G.marks[G.i], tx = m ? m.x : 0.8; return { x: clamp((tx - ball.x) * 0.8 - G.vx * 0.15, -1, 1) }; },
    skip: { x: 0.8 },
    end(g, r, G) { for (const m of [...G.marks, ...G.obs]) m.remove(); g.block('steer'); },
  });
}

export default {
  lines,
  scenes: [
    {
      id: 'nap', title: 'Eighty-seven playoffs', set: 'bungalow', look: 'dusk', inside: 'warm', amb: 'room', gfx: home,
      me: ['dude_raglan', 'lie', 'lie', { hold: 'phones', fixed: true, eyes: true }],
      cast: { maude: ['door', 'idle', { hidden: true, fixed: true }], h1: ['door', 'idle', { model: 'helper', hidden: true, fixed: true }], h2: ['door', 'idle', { model: 'helper2', hidden: true, fixed: true }] },
      props: { rug: ['rug2', 'rug'], tape: ['early_walkman', [0.6, 0.05, 0.05, 0.4], { rx: -PI / 2, s: 1.6 }], pager: ['beeper', [0.8, 0.04, 0.4, -0.5], { rx: -PI / 2, s: 1.8 }] },
      *run(g) {
        const me = g.me, m = g.a('maude'), h1 = g.a('h1'), h2 = g.a('h2');
        key(g, 0.15, '#ffd0a0');
        const top = cam([-0.1, 2.75, 0.45], [-0.1, 0, 0.2], 62, { to: [-0.1, 2.2, 0.1], at2: [-0.1, 0, -0.1], sec: 8 });
        g.camera(top); fadeIn(g, 1.2);
        g.sfx('click', 0.6); bed(g, 'murmur', 0.12, 1.2);
        // bowling on the tape
        forever(g, function* () { yield 2.5 + g.rand() * 2; if (g.vars.hush) return; g.sfx('bowlrelease', 0.25); yield 1.2; g.sfx('pins', 0.3); });
        yield 1.5;
        yield talk(g, 'nap', { 0: cam([0.1, 1.3, -0.15], [-0.1, 0.15, -0.3], 45), keep: true });
        g.mark('listen');
        g.camera(cam([0.9, 1.5, 0.9], [0.25, 0.1, 0.0], 50, { dof: 0.4 }));
        yield g.timing({ verb: 'Cheer', n: 4, goal: 'Cheer along with the old strikes', period: 1300, width: 1.4, onHit: () => { g.sfx('strike', 0.6); g.sfx('cheer', 0.3); me.act('fist', 0.8); }, onMiss: () => g.sfx('gutter', 0.5) });
        g.camera(top); yield 1;
        // shadows fall across the rug
        g.sfx('creak', 0.6); g.sfx('step', 0.6);
        m.show().place(facing(g, [-0.1, -1.35], [-0.1, -0.3])); h1.show().place(facing(g, [-0.75, -1.05], [-0.1, -0.2])); h2.show().place(facing(g, [0.55, -1.05], [-0.1, -0.2]));
        for (const a of [m, h1, h2]) a.look([-0.1, 0.2, -0.33, 0]);
        h1.pose('arms'); h2.pose('hips');
        g.vars.hush = true; bed(g, 'murmur', 0); g.sfx('scratch', 0.5);
        yield 1.2; me.shut(false);
        const up = cam([-0.1, 0.4, 0.5], [-0.1, 1.35, -1.2], 62);
        yield talk(g, 'intrude', { 0: [cam([0.0, 1.2, -0.05], [-0.1, 0.15, -0.33], 45), later(1.3, () => g.camera(up))], keep: true });
        g.camera(up); yield 1.2;
        h1.place(facing(g, [-0.55, -0.75], [-0.1, -0.3]), 'kneel');
        g.camera(cam([-0.1, 0.4, -0.1], [-0.5, 1.0, -0.7], 65, { fov: [65, 50], sec: 0.6 }));
        yield 0.5; h1.act('punch', 0.8); yield 0.35;
        g.sfx('punch', 1); g.shake(0.8); g.flash(0.6); g.freeze(90);
        yield g.fade(1, 0.15); g.sfx('dream', 0.7); yield 1.2;
      },
    },
    {
      id: 'flight', title: 'Over the city', set: 'overcity', look: 'dusk', opts: { look: SKY }, music: 'dream', amb: 'wind', gfx,
      me: ['dude', [0, 0, 0, PI], 'fly', { fixed: true }], cast: { maude: [[0, 0, -30, PI], 'sitGround', { fixed: true, hidden: true }] },
      props: { rug: ['@rug', [0, 0, -30, PI], { hidden: true }], ball: ['@ball', [0, 0, 0, 0], { hidden: true, s: 0.15, data: { red: true, glow: 0.35 } }] },
      *run(g) {
        const me = g.me, m = g.a('maude'), rug = g.p('rug'), ball = g.p('ball');
        const F = g.vars.fly = { d: 0, v: 20, want: K.flySpeedMps, alt: 120, glow: 0, vx: 0, vy: 0, lead: 40, wind: 0.5 };
        me.b.air = true; m.b.air = true;
        g.tick(dt => {
          F.v = damp(F.v, F.want, 1.5, dt); F.d += F.v * dt;
          const rd = F.d + F.lead, px = rug.x;
          rug.x = pathX(rd) + (F.rx || 0); rug.y = pathY(rd) + (F.ry || 0) + Math.sin(g.time * 1.5) * 0.3; rug.z = -F.lead;
          rug.rz = damp(rug.rz, clamp(-(rug.x - px) / Math.max(dt, 1e-3) * 0.04, -0.4, 0.4), 3, dt);
          if (!F.fall) {
            me.tilt[1] = damp(me.tilt[1], -F.vx / K.flyStrafeMps * K.flyBankRad, 5, dt); me.tilt[0] = damp(me.tilt[0], -F.vy / K.flyClimbMps * 0.35, 5, dt);
            me.b.ry = PI - F.vx * 0.015;
          }
          if (!ball.hidden) { const [x, y, z] = g.up(me, -0.35, 0.55, 1.15); Object.assign(ball, { x, y, z }); ball.data.turn = g.time; }
          bed(g, 'wind', 0.25 + F.v / 150, 0.8 + F.v / 80);
        });
        m.mount('rug', 0, 0.02, 0.2, 0, 'sitGround');
        // fireworks in the dark, then the lights come up
        me.hide();
        g.camera(cam([0, 4, 8], [0, -6, -60], 60, { to: [0, 6, 10], at2: [0, -14, -60], sec: 6 }));
        fadeIn(g, 1);
        for (let i = 0; i < 4; i++) { g.cue('fw', [(i % 2 ? 1 : -1) * (8 + i * 6), 6 + (i % 3) * 7, -90 - i * 8, 1.6, i]); g.sfx('fireworks', 0.5); yield 0.7; }
        g.tween(F, { glow: 1 }, 3); g.vars.fireworks = true;
        yield 1.5;
        me.show().place([0, -6, 0, PI]); me.b.air = true;
        me.move([0, 0, 0, PI], { sec: 2.5, ease: 'out' });
        g.camera(shot((dt, g) => ({ pos: [me.x + 1.0, me.y + 1.6, me.z - 3.4], at: [me.x, me.y + 0.4, me.z], fov: 50 })));
        yield talk(g, 'fly', { keep: true });
        rug.show(); m.show(); F.lead = 60; g.tween(F, { lead: 30 }, 3);
        g.camera(shot((dt, g) => ({ pos: [me.x - 1.5, me.y + 2.2, me.z + 5], at: [rug.x * 0.6, rug.y, rug.z], fov: 50 })));
        yield talk(g, 'chase', { keep: true });
        g.mark('chase');
        yield flight(g);
        g.quiet();
        // a moment alongside, seen from ahead
        g.mark('swoop');
        F.lead = 9; me.b.x = pathX(F.d + 9) + 4; me.b.y = pathY(F.d + 9); me.jumped = true;
        m.look('me');
        g.camera(shot((dt, g) => ({ pos: [rug.x + 3, rug.y + 2.2, rug.z - 7], at: [rug.x + 1.5, rug.y + 0.3, rug.z + 4], fov: 55 })));
        g.cue('fw', [rug.x - 50, rug.y + 25, rug.z + 160, 2.2, 3]); g.sfx('fireworks', 0.4);
        yield 3.5; m.look(null); g.tween(F, { lead: 30 }, 3);
        yield flight(g, { stars: true });
        g.quiet(); g.tween(F, { alt: 110 }, 3);
        g.mark('ball');
        // something heavy in the hand
        g.camera(shot((dt, g) => ({ pos: [me.x + 0.9, me.y + 1.3, me.z - 3.2], at: [me.x + 0.15, me.y + 0.55, me.z - 0.7], fov: 48 })));
        yield 0.4; ball.show(); g.sfx('boing', 0.5); g.burst('glint', g.up(me, -0.3, 0.6, 1.1), { n: 16 });
        g.tween(F, { lead: 120, ry: 20 }, 8, 'in');
        yield talk(g, part(g, 'ball', 0, 2), { 1: [null, () => { g.tween(ball, { s: 0.26 }, 2.5); g.tween(F, { alt: 100 }, 3, 'in'); g.sfx('creak', 0.6, 0.6); F.fall = true; g.over(2.5, u => { me.tilt[0] = u * 0.5; me.tilt[1] = -u * 0.3; }); }], keep: true });
        g.vars.fireworks = false; g.setMusic(null); g.sfx('whoosh', 1, 0.6);
        say(g, part(g, 'ball', 2));
        F.want = 60; F.wind = 2; me.pose('tumble'); ball.hide();
        g.camera(shot((dt, g) => ({ pos: [me.x + 2, me.y + 5, me.z + 3], at: [me.x, me.y, me.z - 2], fov: 65, roll: g.time * 0.3 })));
        yield g.over(3.2, u => { F.alt = lerp(100, 25, u); me.tilt[0] = 0.5 + u * 4; }, 'in');
        yield fadeOut(g, 0.6); g.quiet();
      },
    },
    {
      id: 'lane', title: 'Inside the ball', set: 'dream', look: 'dream', music: 'dream', amb: 'void', gfx,
      me: ['dude', 'ret', 'idle', { fixed: true }], camDist: 5,
      props: { giant: ['@ball', [8.5, 6.6, 10, 0], { s: 3.0, data: { big: true, c: '#b0a0ff', glow: 0.5 } }], shell: ['@shell', [0, 1.6, 0, 0], { s: 1.6, hidden: true }] },
      need: ['pin'],
      *run(g) {
        const me = g.me, L = g.x.lane, giant = g.p('giant'), ball = g.p('shell'), [rx, ry] = L.ret;
        key(g, 0.5, '#ffe8d8', { dist: 3, r: 12 });
        const pins = L.pins.map(([x, z], i) => g.prop('pin' + i, 'pin', [x, 0, z, 0], { s: 12 }));
        giant.y = ry + 2.75; giant.z = 8; giant.data.turn = 0.3;
        g.camera(cam([rx + 1.2, ry + 5.5, 46], [rx, ry + 1.8, 26], 50, { to: [rx + 1.0, ry + 4.5, 44], sec: 4 })); fadeIn(g, 1);
        g.sfx('ballreturn', 0.9, 0.5); bed(g, 'roll', 0.5, 0.5);
        g.over(3.5, u => { giant.z = lerp(8, 26, u); giant.data.spin = u * 6; }, 'out');
        yield 3.5; bed(g, 'roll', 0); g.sfx('clank', 0.7, 0.5);
        g.camera(null);
        yield g.go([rx, 32], 'Take a closer look', { r: 1.2 });
        me.place([rx, ry, 32, PI]);
        yield talk(g, 'giant', { 0: cam([rx + 3.0, ry + 0.8, 35.5], [rx - 0.3, ry + 2.2, 28], 58, { to: [rx + 2.5, ry + 0.9, 34.8], sec: 4 }), keep: true });
        g.mark('giant');
        // the ball comes for him
        g.camera(shot((dt, g) => ({ pos: [rx + 5, ry + 4, me.z + 9], at: [rx, ry + 1.8, me.z - 4], fov: 55, k: 5 })));
        me.face(0, true);
        yield game(g, {
          kind: 'flee', mode: 'hold', buttons: { act: 'Run' }, goal: 'Outrun the giant ball', help: help('Keep pressing Space to run', 'Keep tapping Run', 'Keep pressing A to run'),
          start(g, G) { G.u = 0; G.k = 0; me.gait = 'run'; bed(g, 'roll', 0.7, 0.5); },
          update(dt, inp, g, G) {
            if (inp.press) G.k = 1; G.k = Math.max(0, G.k - dt * 2);
            G.u += dt * (0.1 + (inp.held ? 0.08 : 0) + G.k * 0.12);
            me.b.z = 32 + Math.min(G.u, 1.3) * 14; me.b.speed = 2 + G.k * 3; giant.z = lerp(26, me.z - 3.0, Math.min(1, G.t / 5.5) ** 1.5); giant.data.spin += dt * 2;
            g.hud.track = { kind: 'bar', label: 'Run!', v: Math.min(1, G.u) };
            if (G.t > 5.5) { G.hit(G.u > 1 ? 2 : 1, G.u > 1 ? 'Valiant effort' : 'Swallowed'); return G.result(); }
          },
          auto: (g, G) => ({ press: Math.floor(G.t * 8) !== Math.floor((G.t - g.dt) * 8) }),
          end() { me.b.speed = 0; me.gait = 'walk'; bed(g, 'roll', 0); },
        });
        g.sfx('bonk', 0.8, 0.6); g.flash(0.4); g.shake(0.5);
        yield cut(g, () => { giant.hide(); ball.show(); me.place([0, K.ballRadiusM - 0.98, 0, PI], 'tumble'); me.b.air = true; g.camera(cam([3.5, 2.6, -4.5], [0, 1.6, 0], 50)); }, 0.3);
        const spin = g.tick(dt => { ball.data.spin = (ball.data.spin || 0) - dt * 1.5; });
        yield talk(g, 'inside', { keep: true });
        spin();
        g.mark('roll');
        g.setMusic('lounge');
        const r = yield rolling(g);
        // strike
        ball.x = r.x ?? 0.8; ball.z = -L.len + 3; ball.y = K.ballRadiusM; me.hide();
        g.camera(cam([4, 5, -L.len + 24], [0, 3, -L.len - 3], 50));
        g.over(1.2, u => { ball.z = -L.len + 3 - u * 16; ball.data.spin = (ball.data.spin || 0) - 0.1; }, 'linear');
        yield 0.15; g.sfx('strike', 1, 0.7); g.sfx('boom', 0.5); g.shake(0.7); g.slow(0.8, 0.4); g.flash(0.3);
        const off = Math.abs(ball.x - 0.8), keepN = off < 1.5 ? 0 : off < 3 ? 2 : 4;
        pins.forEach((p, i) => {
          if (i >= 10 - keepN && keepN) return;
          const dx = p.x - ball.x, a = [p.x + dx * 3 + (g.rand() - 0.5) * 6, 0, p.z - 6 - g.rand() * 8];
          const x0 = p.x, z0 = p.z, h = 3 + g.rand() * 6, sp = 4 + g.rand() * 6;
          g.over(1.6, u => { p.x = lerp(x0, a[0], u); p.z = lerp(z0, a[2], u); p.y = Math.sin(u * PI) * h; p.rx = -u * sp; p.rz = u * sp * 0.6; }, 'linear');
        });
        g.judge(keepN ? 1 : 2, keepN ? `${10 - keepN} pins` : 'Strike!');
        yield 1.8; yield fadeOut(g, 0.5);
      },
    },
    {
      id: 'wake', title: 'Bare boards', set: 'bungalow', look: 'night', inside: 'night', opts: LATE, amb: 'room', gfx: home,
      me: ['dude_raglan', 'lie', 'lie', { fixed: true, eyes: true }],
      props: { pager: ['beeper', [-1.3, 1.07, -3.0, -0.5], { rx: -PI / 2, s: 1.8 }], tape: ['early_walkman', [0.7, 0.02, -0.3, 0.4], { rx: -PI / 2, s: 1.4 }] }, need: ['beeper'],
      *run(g) {
        const me = g.me, pg = g.p('pager'); key(g, 0.2, '#ffc890');
        g.effect('blink', 'glow', [-1.3, 1.15, -3.05], { c: '#ff3020', i: 1.5, s: 0.2 });
        let beeping = true;
        forever(g, function* () { if (beeping) { g.sfx('beeper', 0.5); g.over(0.4, u => { pg.ry = -0.5 + Math.sin(u * 40) * 0.08; }); } yield 1.6; });
        g.camera(cam([0.2, 1.4, 0.0], [-0.1, 0.15, -0.3], 48, { to: [0.1, 2.0, 0.3], sec: 5 })); fadeIn(g, 1.5);
        yield 1.2; me.shut(false);
        yield talk(g, 'wake', { keep: true });
        g.mark('wake');
        yield g.mash({ verb: 'Get up', goal: 'Peel yourself off the floor', sec: 3, sfx: 'cloth', done: 'Upright. Ish.', cam: cam([1.4, 1.6, 1.6], [-0.1, 0.4, 0.2], 50), onFill: (g, v) => { const p = v < 0.5 ? 'lie' : 'recline'; if (me.anim !== p) me.pose(p); } });
        me.pose('sitGround');
        yield talk(g, 'gone', { 0: [cam([0.6, 2.6, 1.9], [-0.1, 0.3, 0.2], 60), act('me', 'shrug')], keep: true });
        me.stand([-0.3, 0.6, PI / 2]); me.act('getup', 1.2); g.camera(null); yield 0.8;
        yield roam(g, [
          { at: 'bar', label: 'Grab the pager', r: 1.1, take: true },
          { at: [-1.3, 0.8], label: 'Check under where the rug was', opt: true, r: 0.8, do: function* () { me.act('shrug', 1.2); g.toast('Just floorboards. Very clean floorboards.'); yield 1.2; } },
          { at: [-0.4, 2.0], label: 'Check the front door', opt: true, r: 0.9, do: function* () { g.sfx('rattle', 0.5); me.act('headshake', 1); g.toast('Unlocked. Of course it’s unlocked.'); yield 1.2; } },
        ], { goal: 'Find that beeping pager' });
        me.place('bar');
        beeping = false; g.effect('blink', null); pg.hide(); me.hold('beeper'); g.sfx('click', 0.6);
        yield g.read('Pager', 'A summons from the Lebowski residence. The courier is wanted.', { art: art.pager, kind: 'screen' });
        yield talk(g, 'beeper', { 0: [() => me.face(0.5, true), one('me', { a: 0.3, d: 1.8 }), act('me', 'headshake')], keep: true });
        g.setMusic('heist'); yield 0.8; yield fadeOut(g, 0.8);
      },
    },
  ],
};

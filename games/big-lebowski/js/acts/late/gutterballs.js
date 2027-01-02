// 17. Gutterballs
import lines from './lines/gutterballs.js';
import { K } from './tuning.js';
import { talk, act, shot, cam, named, fadeIn, fadeOut, clamp, damp, lerp, PI, game, help, bar, dot, extra, grade, metronome, EASE } from './lib.js';
import { BOWL } from '../../core/moves.js';

const gfx = () => import('./gfx/gutterballs.js');
const DREAM = { set: 'gutterballs', look: 'night', inside: 'stage', gfx, opts: { sun: [55, 25], ins: { sun: 0, amb: 0.35, exp: 1.1, haze: 0, glow: 0.001, bloom: 0.18, sat: 1.1, con: 1.1 }, shadowExt: 16 } };
const DIRS = ['left', 'down', 'up', 'right'], ARROW = ['◀', '▼', '▲', '▶'], HUE = ['#e86a8a', '#5ab0e8', '#e8c040', '#7ad08a'];

function clock(g) { const M = metronome(g, 'psych'); g.tick(() => { g.vars.beat = M.beat; }); g.vars.beat = M.beat; return M; }

// Steps in time with the music. chart: [[beat, lane]].
function steps(g, M, o) {
  const lanes = o.lanes || 4;
  return game(g, {
    kind: o.kind || 'dance', mode: lanes > 1 ? 'move' : 'tap', buttons: { act: o.verb || 'Step' }, goal: o.goal, cam: o.cam,
    help: lanes > 1 ? help('Arrow keys on the beat (Space works too)', 'Swipe or tap Step on the beat', 'D-pad or stick on the beat') : help(`Space on the beat to ${o.verb.toLowerCase()}`, `Tap on the beat to ${o.verb.toLowerCase()}`, `A on the beat to ${o.verb.toLowerCase()}`),
    start(g, G) {
      const b0 = Math.ceil((M.beat + 3) / 4) * 4;
      G.notes = o.chart.map(([b, l = 0], i) => ({ b: b0 + b, l, i, done: 0 })); G.b0 = b0; G.last = G.notes[G.notes.length - 1].b + 2; G.combo = 0; G.best = 0; G.pulse = 0; G.said = {};
    },
    update(dt, inp, g, G) {
      const now = M.beat, win = K.danceWindowMsG / 1000 * g.window;
      let lane = lanes > 1 && inp.dir ? DIRS.indexOf(inp.dir) : -1;
      if (inp.press || lane >= 0) {
        const n = G.notes.find(n => !n.done && Math.abs((now - n.b) * M.spb) <= win);
        if (n) {
          let q = Math.max(1, grade((now - n.b) * M.spb, K.dancePerfectMsG, K.danceWindowMsG, g.window));
          if (lane >= 0 && lane !== n.l) q = 1;
          n.done = q; G.combo++; G.best = Math.max(G.best, G.combo); G.hits++; if (q === 2) G.perfect++;
          G.pulse = 1; g.award((q === 2 ? 30 : 15) + Math.min(20, G.combo * 2)); g.chill(q === 2 ? 0.02 : 0.01);
          if (q === 2) g.stats.perfect++; else g.stats.good++;
          g.sfx(q === 2 ? 'perfect' : 'hit', 0.5, G.combo);
          if (G.combo % 4 === 0) g.emit('judge', { q: 2, label: `${G.combo} in a row` });
          g.vars.combo = G.combo; g.cue('step', { l: n.l, q, i: n.i });
          o.onStep?.(g, n.i, q, n.l, G);
        } else if (G.t > 1) { g.sfx('tick', 0.3); }
      }
      for (const n of G.notes) if (!n.done && (now - n.b) * M.spb > win) {
        n.done = -1; G.misses++; G.combo = 0; g.vars.combo = 0; g.stats.miss++; g.chill(-0.02); g.sfx('miss', 0.35);
        if (G.misses % 3 === 1) g.emit('judge', { q: 0, label: 'Off the beat' });
        o.onStep?.(g, n.i, 0, n.l, G);
      }
      o.each?.(dt, g, G, now - G.b0);
      G.pulse = Math.max(0, G.pulse - dt * 4);
      const lead = K.danceLeadSec / M.spb, beatK = 1 - (now % 1);
      g.hud.track = { label: G.combo > 2 ? `${o.label || 'Keep time'} · ${G.combo} in a row` : o.label || 'Keep time', draw(c, w, h, C) {
        const hx = 44; bar(c, 0, h * 0.28, w, h * 0.44, C.dim);
        for (let b = Math.ceil(now); b < now + lead; b++) bar(c, hx + (b - now) / lead * (w - hx), h * 0.2, 2, h * 0.6, b % 4 ? C.dim : 'rgba(246,232,200,.5)', 1);
        c.strokeStyle = G.pulse > 0.2 ? C.mustard : C.cream; c.lineWidth = 3 + G.pulse * 4; c.beginPath(); c.arc(hx, h / 2, h * (0.36 + beatK * 0.06), 0, 7); c.stroke();
        c.font = `800 ${h * 0.4}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (const n of G.notes) {
          const u = (n.b - now) / lead; if (u > 1 || u < -0.12 || n.done > 0) continue;
          const x = hx + u * (w - hx); dot(c, x, h / 2, h * 0.33, n.done < 0 ? C.dim : lanes > 1 ? HUE[n.l] : C.mustard);
          if (lanes > 1) { c.fillStyle = '#1c0f08'; c.fillText(ARROW[n.l], x, h / 2 + 1); }
        }
      } };
      if (now > G.last) { const r = G.hits / G.notes.length; g.emit('judge', { q: r > 0.8 ? 2 : 1, label: r > 0.8 ? 'Showstopper' : 'The show goes on' }); return G.result({ best: G.best }); }
    },
    auto: (g, G) => { const n = G.notes.find(n => !n.done && Math.abs((M.beat - n.b) * M.spb) < 0.025); return n ? (lanes > 1 ? { dir: DIRS[n.l] } : { press: true }) : {}; },
    end() { g.vars.combo = 0; },
  });
}

// Be the ball. Steer through stars, around stray pins, and roll through the hoops.
function glide(g, M) {
  const L = g.x.lane, me = g.me, len = K.glideLenM;
  return game(g, {
    kind: 'glide', mode: 'move', buttons: { act: 'Roll' }, goal: 'Glide down the lane',
    help: help('A / D to steer, Space to barrel roll through hoops', 'Steer with your thumb, tap Roll in the hoops', 'Stick to steer, A to barrel roll'),
    cam: shot((dt, g) => ({ pos: [L.x + g.vars.gx * 0.6, 1.15, me.z + 3.6], at: [L.x + g.vars.gx * 0.8, 0.6, me.z - 10], fov: 62 + (g.vars.boost || 0) * 8 })),
    skip() { me.place([L.x, 0.05, -len, PI]); },
    start(g, G) {
      Object.assign(G, { d: Math.max(0, -me.z), x: 0, vx: 0, roll: 0, boost: 0, got: 0, items: [], said: 0, camI: 0 });
      // a weaving trail of stars, with pins to avoid and hoops to roll through
      let d = 30, k = 0;
      while (d < len - 25) {
        const ph = k * 1.7;
        if (k % 4 === 3) { G.items.push({ k: 'hoop', d: d + 6, x: 0 }); d += 22; }
        else {
          for (let i = 0; i < 6; i++) G.items.push({ k: 'star', d: d + i * 3.5, x: Math.sin(ph + i * 0.45) * 1.2 });
          const side = Math.sin(ph + 1.2) > 0 ? -1 : 1;
          if (k > 0) G.items.push({ k: 'pin', d: d + 10, x: side * 1.0 });
          d += 30;
        }
        k++;
      }
      g.vars.items = G.items; g.vars.gx = 0; g.vars.spin = 0;
    },
    update(dt, inp, g, G) {
      G.boost = Math.max(0, G.boost - dt * 0.5);
      const v = K.glideMps + G.boost * K.glideBoostMps; G.d += v * dt;
      G.vx = damp(G.vx, (inp.x || 0) * K.glideSteerMps, K.glideRespPerSec, dt);
      G.x = clamp(G.x + G.vx * dt, -K.glideHalfM, K.glideHalfM);
      if (inp.press && G.roll <= 0) { G.roll = K.glideRollSec; g.sfx('whoosh', 0.6); if (!G.said) { G.said = 1; g.say('roll', { now: true }); } }
      G.roll = Math.max(0, G.roll - dt);
      g.vars.spin = G.roll > 0 ? EASE.inOut(1 - G.roll / K.glideRollSec) * 2 * PI : G.vx * 0.06;
      me.b.x = L.x + G.x; me.b.z = -G.d; me.b.y = 0.05 + Math.sin(G.t * 2) * 0.04 + (G.roll > 0 ? Math.sin((1 - G.roll / K.glideRollSec) * PI) * 0.3 : 0);
      g.vars.gx = G.x; g.vars.boost = G.boost; g.loop('roll', 0.25, 0.8 + G.boost * 0.3);
      for (const it of G.items) {
        if (it.done || it.d > G.d + 0.6) continue;
        it.done = true; const dx = Math.abs(it.x - G.x), p = [L.x + it.x, 0.6, -it.d];
        if (it.k === 'star') { if (dx < K.glidePickM * Math.min(1.3, g.ease)) { it.hit = true; G.got++; g.award(10); g.sfx('chime', 0.25, 1 + (G.got % 8) * 0.08); g.burst('glint', p, { n: 6 }); } }
        else if (it.k === 'pin') {
          if (dx < K.glideHurtM + 0.3) { it.hit = true; G.miss('Clipped a pin'); g.sfx('pin'); g.shake(0.3); G.boost = 0; }
          else g.award(10);
        } else if (G.roll > 0 || g.assist) { it.hit = true; G.hit(2, 'Far out'); G.boost = 1; g.burst('confetti', p, { n: 30 }); g.sfx('sparkle', 0.6); }
        else { G.miss('Forgot to roll'); }
      }
      // a change of angle now and then
      const seg = Math.floor(G.d / 60);
      if (seg !== G.camI) {
        G.camI = seg;
        g.camera(seg === 2 ? shot(() => ({ pos: [L.x + g.vars.gx * 0.5, 0.55, me.z + 2.6], at: [L.x + g.vars.gx * 0.8, 0.7, me.z - 10], fov: 68 })) : seg === 4 ? shot(() => ({ pos: [L.x + 1.2, 2.6, me.z + 4.5], at: [me.x, 0.3, me.z - 7], fov: 58 })) : G.cam);
        if (seg === 3 && !G.said) { G.said = 1; g.say('roll'); }
      }
      const next = G.items.find(i => !i.done && i.k === 'hoop'), soon = next && next.d - G.d < 14;
      g.hud.track = { label: soon ? 'Roll now!' : `Stars ${G.got}`, draw(c, w, h, C) {
        bar(c, 0, h - 8, w, 5, C.dim); bar(c, 0, h - 8, w * G.d / len, 5, C.teal);
        const cx = w / 2, s = w * 0.12; bar(c, cx - s * 1.8, 4, s * 3.6, h - 18, soon ? 'rgba(232,169,44,.5)' : C.dim);
        for (const it of G.items) if (!it.done && it.d - G.d < 30 && it.k !== 'star') dot(c, cx + it.x * s, (h - 10) / 2, it.k === 'hoop' ? 10 : 6, it.k === 'hoop' ? C.mustard : C.rust);
        dot(c, cx + G.x * s, (h - 10) / 2, 8, C.cream);
      } };
      if (G.d >= len) { G.hit(G.got > 30 ? 2 : 1, `${G.got} stars`); return G.result({ stars: G.got }); }
    },
    auto(g, G) {
      const n = G.items.find(i => !i.done && i.k !== 'pin'); if (!n) return { x: -G.x };
      return { x: clamp((n.x - G.x) * 3, -1, 1), press: n.k === 'hoop' && n.d - G.d < 4 };
    },
    end() { g.vars.spin = 0; g.vars.boost = 0; g.vars.items = null; g.block('roll'); },
  });
}

// Run for your hair.
function flee(g) {
  const X = g.x.void.x, me = g.me, foes = ['uli', 'kiefer', 'franz'].map(i => g.a(i)), len = K.chaseLenM;
  return game(g, {
    kind: 'flee', mode: 'move', buttons: { act: 'Jump' }, goal: 'Run from the shears',
    help: help('A / D to dodge, Space to jump the low bars', 'Steer with your thumb, tap Jump', 'Stick to dodge, A to jump'),
    cam: shot(() => ({ pos: [X + g.vars.cx * 0.6, 4.6, me.z - 8.5], at: [X + g.vars.cx * 0.7, 0.6, me.z + 5], fov: 60 })),
    start(g, G) {
      Object.assign(G, { d: 0, x: 0, vx: 0, gap: K.chaseGapM, y: 0, vy: 0, buf: 0, air: 0, obs: [], snip: 0, mercy: 0, caught: 0 });
      let k = 0;
      for (let d = 30; d < len - 20; d += 16 + g.rand() * 6, k++) {
        if (k % 3 === 2) G.obs.push({ k: 'bar', d, x: 0, w: K.chaseHalfM + 1 });
        else { const x = [-2.6, 0, 2.6][Math.floor(g.rand() * 3)]; G.obs.push({ k: 'pin', d, x, w: 1.1 }); G.obs.push({ k: 'star', d, x: x === 0 ? 2.6 : 0, w: 1 }); }
      }
      g.vars.obs = G.obs; g.vars.cx = 0; me.gait = 'run'; foes.forEach(f => { f.gait = 'run'; f.pose('idle').overlay('late_hold'); });
      g.say('run1', { now: true });
    },
    update(dt, inp, g, G) {
      G.d += K.chaseMps * dt; G.mercy -= dt;
      // running toward +Z, screen right is world -X
      G.vx = damp(G.vx, -(inp.x || 0) * K.chaseSteerMps, 10, dt); G.x = clamp(G.x + G.vx * dt, -K.chaseHalfM, K.chaseHalfM);
      if (inp.press || inp.dir === 'up') G.buf = K.bufferMs / 1000; else G.buf -= dt;
      if (G.buf > 0 && G.y <= 0) { G.buf = 0; G.vy = 4 * K.chaseJumpM / K.chaseJumpSec; g.sfx('whoosh', 0.5); }
      if (G.vy || G.y > 0) { G.vy -= 8 * K.chaseJumpM / K.chaseJumpSec ** 2 * dt; G.y = Math.max(0, G.y + G.vy * dt); if (G.y <= 0) G.vy = 0; }
      me.b.x = X + G.x; me.b.z = G.d; me.b.y = G.y; me.b.ry = G.vx * 0.05; me.b.speed = K.chaseMps; me.b.air = G.y > 0;
      g.vars.cx = G.x;
      G.gap = Math.max(0, G.gap - K.chaseGainMps / g.ease * dt);
      for (const o of G.obs) {
        if (o.done || o.d > G.d) continue; o.done = true;
        const inX = Math.abs(o.x - G.x) < o.w;
        if (o.k === 'star') { if (inX) { o.hit = true; G.gap = Math.min(14, G.gap + K.chaseBoostM); g.award(25); g.sfx('chime', 0.4); g.burst('glint', [X + o.x, 1, o.d], { n: 10 }); } continue; }
        let low = inX && (o.k === 'pin' || G.y < K.chaseClearM);
        // a jump a moment late still clears a bar
        if (low && o.k === 'bar') {
          if (o.late && G.vy > 0) low = false;
          else if (G.y <= 0 && G.d - o.d < K.chaseCoyoteMs / 1000 * K.chaseMps) { o.late = true; o.done = false; continue; }
        }
        if (low) { o.hit = true; G.gap -= K.chaseTripM; G.miss('Tripped'); g.sfx(o.k === 'pin' ? 'pins' : 'thud', 0.7); g.shake(0.4); g.rumble(0.5, 120); }
        else { g.award(15); if (o.k === 'bar') { G.hits++; g.emit('judge', { q: 1, label: 'Cleared' }); } }
      }
      if (G.gap < K.chaseCatchM && G.mercy <= 0) {
        G.caught++; G.mercy = 2; G.gap = 6; g.sfx('snip'); g.sfx('snip', 0.8, 1.2); g.shake(0.5); G.miss('Snip!'); g.burst('dust', [me.x, 1.7, me.z], { n: 10, s: 0.5 });
        if (G.caught >= K.chaseStrikes && !g.assist) { g.fail('They got your hair. And your ball.'); return; }
      }
      foes.forEach((f, i) => {
        const off = [1.5, -1.7, 3.2][i], back = Math.min(4.5, 1.2 + G.gap * 0.3); f.b.x = damp(f.x, X + clamp(G.x + off, -5, 5), 3, dt); f.b.z = G.d - back - (i ? 0.8 : 0); f.b.y = 0; f.b.ry = 0; f.b.speed = K.chaseMps;
        f.v.k = 0.5 + 0.5 * Math.sin(G.t * 9 + i);
      });
      if ((G.snip -= dt) <= 0) { G.snip = 0.35; g.sfx('snip', clamp(1.1 - G.gap / 10, 0.15, 0.9), 0.9 + g.rand() * 0.3); }
      if (G.d > len * 0.35 && !G.s2) { G.s2 = 1; g.say('run2'); }
      if (G.d > len * 0.68 && !G.s3) { G.s3 = 1; g.say('run3'); }
      g.vars.gap = G.gap; g.vars.run = G.d / len;
      const n = G.obs.find(o => !o.done && o.k !== 'star'), warn = n && n.d - G.d < 12 ? n : null;
      g.hud.track = { label: warn ? (warn.k === 'bar' ? 'Jump!' : 'Dodge!') : 'Distance to the shears', draw(c, w, h, C) {
        const u = clamp(G.gap / 14, 0, 1); bar(c, 0, h * 0.3, w, h * 0.4, C.dim); bar(c, 0, h * 0.3, w * u, h * 0.4, u < 0.35 ? C.rust : C.avocado);
        dot(c, 12, h / 2, h * 0.25, C.rust); dot(c, Math.max(30, w * u - 10), h / 2, h * 0.25, C.cream);
      } };
      if (G.d >= len) { G.hit(G.caught ? 1 : 2, 'Escaped… sort of'); return G.result(); }
    },
    auto(g, G) {
      const n = G.obs.find(o => !o.done && o.k !== 'star' && o.d - G.d < 14); if (!n) return {};
      if (n.k === 'bar') return { press: n.d - G.d < 2.2 && G.y <= 0 };
      const s = G.obs.find(o => o.k === 'star' && o.d === n.d); return { x: clamp(-(s.x - G.x) * 2, -1, 1) };
    },
    end() { me.b.speed = 0; me.b.y = 0; me.b.air = false; foes.forEach(f => { f.b.speed = 0; }); g.vars.obs = null; g.block('run2'); g.block('run3'); },
  });
}

const chart = (s, every = 2) => [...s].map((c, i) => [i * every, 'ldur'.indexOf(c)]).filter(n => n[1] >= 0);

export default {
  lines,
  scenes: [
    {
      ...DREAM, id: 'titles', title: 'The dark', amb: 'void', me: null, vars: { isle: 'titles' }, quiet: true,
      *run(g) {
        g.camera(cam([1200, 0, 6], [1200, 0, 0], 40, { dof: 0 }));
        g.vars.title = 0; yield 1.5;
        yield talk(g, 'dark');
        g.mark('titles');
        yield g.press('Open your eyes');
        g.setMusic('psych'); g.sfx('dream');
        const M = clock(g);
        g.vars.title = 1; g.over(3.5, u => { g.vars.tu = u; }, 'out3'); yield 3.5;
        g.vars.title = 2; yield g.over(2.5, u => { g.vars.tu = u; }, 'out');
        g.mark('knock');
        yield steps(g, M, { kind: 'knock', lanes: 1, verb: 'Strike', label: 'Strike on the beat', goal: 'Roll the opening credits', chart: [[0], [2], [4], [6], [7], [8]], onStep(g, i, q) { g.vars.knocks = i + 1; if (q) g.sfx('pins', 0.5, 1 + i * 0.05); } });
        g.vars.title = 3; g.sfx('strike'); g.flash(0.3); yield g.over(3, u => { g.vars.tu = u; }, 'out');
        yield fadeOut(g, 0.8);
      },
    },
    {
      ...DREAM, id: 'shoes', title: 'The shoe counter', music: 'psych', amb: 'void', vars: { isle: 'hall' },
      me: ['dude_bowl', 'start'], cast: { man: ['clerk', 'idle', { model: 'shoeman', name: 'Attendant' }] }, need: ['late_shoes'],
      *run(g) {
        const me = g.me, man = g.a('man'); clock(g);
        g.camera(named(g, 'hall', { keep: true, dof: 0 })); fadeIn(g, 1.5); yield 2;
        g.mark('hall');
        yield g.go('hallend', 'Walk out of the dark', { r: 2, mul: 1.6 });
        yield fadeOut(g, 0.5);
        g.vars.isle = 'shoes'; me.place('guest'); man.face(PI, true).pose('reach');
        const far = g.camNamed('pyramid');
        g.camera(cam([200, 1.7, 4.4], [200, 2.0, 0], 45, { to: far.pos, at2: far.at, sec: 8, fov: [45, far.fov], dof: 0 }));
        g.fade(0, 0.6); yield 8.5;
        g.mark('shoes');
        const B = g.block('shoes').filter(e => e.k === 'say');
        const rev = (c) => [() => g.tag('crag', true), c], fwd = c => [() => g.tag('crag', false), c];
        yield talk(g, [B[0]], { 0: rev(cam([200.0, 2.2, 1.2], [200.3, 1.5, 3.1], 42, { dof: 0.5, to: [200.0, 2.1, 1.5], sec: 4 })) });
        man.face(0, true).pose('idle');
        yield talk(g, [B[1], B[2]], { 0: fwd('clerk'), 1: rev(cam([200.0, 1.7, 1.2], [200.3, 1.55, 3.1], 36, { dof: 0.6 })) });
        g.tag('crag', false);
        man.act('offerUp'); g.prop('shoes', 'late_shoes', [199.8, 1.02, 2.0, 0.3]); g.sfx('thud', 0.4);
        g.camera(cam([200.0, 1.45, 2.9], [199.8, 1.1, 2.0], 40, { dof: 0.7 }));
        yield g.press('Take the golden shoes');
        g.sfx('sparkle'); g.burst('glint', [199.8, 1.1, 2.0], { n: 20 }); g.drop('shoes'); yield 0.8;
        yield fadeOut(g, 0.6);
      },
    },
    {
      ...DREAM, id: 'number', title: 'The big number', music: 'psych', amb: 'void', tags: ['throne'], vars: { isle: 'stair', form: 'ranks' },
      me: ['dude_bowl', 'stair0'],
      cast: {
        maude: ['throne', 'sitChair', { model: 'maude_valkyrie', hold: 'trident' }],
        d0: extra('dancer', [597.8, -4.6, 0.5], 'chorus'), d1: extra('dancer', [602.2, -4.6, -0.5], 'chorus'), d2: extra('dancer2', [597.3, -2.6, 0.8], 'chorus'), d3: extra('dancer2', [602.7, -2.6, -0.8], 'chorus'),
      },
      need: ['late_ball'],
      *run(g) {
        const me = g.me, maude = g.a('maude'), M = clock(g), S = g.x.stair, X = g.x.stage.x, crew = ['d0', 'd1', 'd2', 'd3'].map(i => g.a(i));
        const onStair = z => [S.x, (Math.max(0, -z) / S.run + 0.5) * S.rise, z, 0];
        me.place(onStair(-18));
        // golden shoes coming down out of the stars
        let z = -18, tz = -18;
        const walk = g.tick(dt => { const z0 = z; z = damp(z, tz, 4, dt); const [x, y] = onStair(z); me.b.x = x; me.b.y = y; me.b.z = z; me.b.speed = Math.abs(z - z0) / dt > 0.25 ? 1.6 : 0; });
        tz = -16.5;
        g.camera(shot(() => ({ pos: [S.x + 0.4, me.y + 0.1, me.z + 1.6], at: [S.x, me.y + 0.25, me.z], fov: 45, dof: 0.4 }))); fadeIn(g, 0.8); yield 1.8;
        g.mark('climb');
        g.say('stairs');
        yield steps(g, M, {
          kind: 'climb', lanes: 1, verb: 'Step', label: 'Step in time', goal: 'Come down the endless stair', chart: Array.from({ length: K.climbSteps }, (_, i) => [i * 2]),
          cam: shot(() => ({ pos: [S.x - 0.5, me.y + 1.5, me.z + 3.4], at: [S.x - 0.2, me.y + 1.3, me.z - 1], fov: 52 })),
          onStep(g, i, q) {
            tz += q ? 1.3 : 0.8; if (q === 2) g.burst('glint', [me.x, me.y + 0.1, me.z], { n: 5 });
            if (i === 4) g.camera(shot(() => ({ pos: [S.x + 1.2, me.y + 0.9, me.z + 2.6], at: [S.x, me.y + 1.3, me.z], fov: 50 })));
            if (i === 7) g.camera(shot(() => ({ pos: [S.x, me.y + 5, me.z - 6], at: [S.x, me.y - 1, me.z + 6], fov: 55 })));
          },
        });
        walk(); me.b.speed = 0;
        yield fadeOut(g, 0.5);
        g.vars.isle = 'stage'; me.place('stage');
        g.camera(cam([X, 6, 12], [X, 1.5, -6], 48, { to: [X, 3.0, 6.5], at2: [X, 1.4, -7], sec: 6, dof: 0 })); g.fade(0, 0.6); yield 5;
        g.mark('maude');
        yield talk(g, 'maude', {
          0: cam([X + 0.6, 1.7, -6.6], [X, 1.85, -9.9], 40, { dof: 0.5, to: [X + 0.4, 1.75, -7.3], sec: 4 }),
          1: [cam([X - 0.8, 1.7, -0.3], [X, 1.6, 2], 40, { dof: 0.5 }), act('me', 'point')],
          2: [() => { maude.stand('queen').hold(null); g.sfx('gong', 0.5); }, cam([X, 1.5, -2.6], [X, 1.5, -5.5], 50, { dof: 0.3 }), act('maude', 'fist')],
        });
        // the dance
        g.mark('dance');
        me.place([X - 0.7, 0, 0, 0.3], 'dance'); maude.place([X + 0.7, 0, 0, -0.3], 'dance2');
        const moves = ['dance', 'dance3', 'strut', 'dance2'];
        const cams = [
          cam([X, 1.7, 5], [X, 1.3, -1], 52, { dof: 0 }),
          shot(() => { const a = Math.sin(g.time * 0.4) * 0.9; return { pos: [X + Math.sin(a) * 4, 1.3, Math.cos(a) * 4], at: [X, 1.3, -0.5], fov: 55 }; }),
          cam([X - 2.5, 3.6, 5.5], [X, 0.8, -0.5], 55, { dof: 0 }),
        ];
        const top = shot((dt, g, St) => { const a = (g.vars.beat || 0) * 0.03 * (St ? St.opts.motion : 1); return { pos: [X + Math.sin(a) * 0.8, 14, Math.cos(a) * 0.8], at: [X, 0, 0], fov: 52 }; });
        const react = (g, i, q, l, G) => {
          if (q) { if (i % 2 === 0 && !g.vars.over) me.pose(moves[l]); if (q === 2 && i % 4 === 0) g.burst('glint', [me.x, 1.8, me.z], { n: 8 }); }
          else if (i % 3 === 0) me.act('stumble', 0.6);
          if (G.combo >= K.comboForPraise && !g.vars.praised) { g.vars.praised = 1; g.say('praise', { drop: true }); }
          if (G.misses >= 3 && !g.vars.scolded && !g.speaking) { g.vars.scolded = 1; g.say('scold'); }
        };
        g.vars.form = 'wings';
        crew.forEach((d, i) => d.place([X + (i % 2 ? 1 : -1) * (2.3 + (i >> 1) * 1.2), 0, -2.2 + (i >> 1) * 0.8, i % 2 ? -0.4 : 0.4], 'kickline'));
        yield steps(g, M, { goal: 'Keep time with Maude', label: 'Dance', chart: chart('lrlrududllrruudd'), cam: cams[0], onStep: react,
          each(dt, g, G, b) { const c = cams[clamp(Math.floor(b / 12), 0, 2)]; if (g.cam !== c) { g.camera(c); if (c === cams[2]) { g.vars.form = 'ring'; crew.forEach(d => d.pose('chorus')); } } } });
        // from above
        g.mark('top');
        g.vars.form = 'flower'; g.vars.over = true; g.tag('throne', false); crew.forEach(d => d.hide());
        g.camera(top); g.say('top', { now: true });
        me.place([X - 0.22, 0, 0, PI / 2], 'waltz'); maude.place([X + 0.22, 0, 0, -PI / 2], 'waltz');
        const forms = ['flower', 'star', 'spiral', 'wheel'];
        yield steps(g, M, { kind: 'kaleido', goal: 'Turn the kaleidoscope', label: 'Waltz', chart: chart('udl.r.u.d.lrudlr'), cam: top, onStep: react,
          each(dt, g, G, b) { g.vars.form = forms[clamp(Math.floor(b / 8), 0, 3)]; } });
        if (!g.vars.praised) g.say('praise');
        g.block('praise'); g.block('scold');
        // the delivery
        g.mark('bowl');
        g.vars.over = false; g.tag('throne', true);
        g.vars.form = 'aisle'; crew.forEach((d, i) => d.show().place([X + (i % 2 ? 2.2 : -2.2), 0, 0.5 - (i >> 1) * 3, i % 2 ? -PI / 2 : PI / 2], 'chorus'));
        me.place([X, 0, 5, PI], 'idle'); maude.place([X + 1.1, 0, 4.6, -1.9], 'bowlHold').hold('late_ball');
        yield talk(g, 'bowl', { 0: cam([X - 1.2, 1.6, 2.4], [X + 0.6, 1.45, 4.8], 45, { dof: 0.5 }), 1: [() => { maude.hold(null).pose('idle'); me.hold('late_ball').pose('bowlHold'); }, cam([X + 0.3, 1.0, 2.6], [X, 1.55, 5], 48)] });
        me.pose('late_raise'); me.v.k = 0;
        yield g.charge({ goal: 'Raise the ball to the stars', verb: 'Raise', sec: 1.6, band: [0.6, 0.95], cam: cam([X, 0.7, 2.4], [X, 1.75, 5], 55, { dof: 0 }),
          onFill(g, v) { me.v.k = Math.max(me.v.k, Math.min(1, v * 1.4)); g.vars.raise = me.v.k; } });
        g.vars.raise = 1; me.v.k = 1; g.sfx('sparkle'); g.burst('glint', [X, 2.3, 5], { n: 24 }); yield 0.8;
        maude.place([X + 0.3, 0, 5.6, PI], 'late_partner'); maude.v.k = 0; me.pose('bowlReady'); me.v.style = 'showboat';
        g.camera(cam([X + 1.6, 1.1, -0.5], [X, 0.9, 3.8], 52, { dof: 0.2 }));
        yield g.press('Let it roll');
        me.act('bowl', BOWL.sec); g.slow(1.2, 0.5);
        g.over(BOWL.releaseSec, u => { maude.b.z = 5.6 - u * BOWL.approachM * 0.9; maude.v.k = u; }, 'inOut');
        yield BOWL.releaseSec; g.sfx('bowlrelease'); me.hold(null);
        const ball = g.prop('ball', 'late_ball', [X - BOWL.release[0], 0, 5 - BOWL.release[2], PI]); ball.move([X, 0, -16], { sec: 1.6, ease: 'linear' });
        g.camera(cam([X + 0.6, 0.25, -4], [X, 0.5, 2], 50, { dof: 0.4 })); yield 0.9;
        g.flash(0.4); yield fadeOut(g, 0.4);
      },
    },
    {
      ...DREAM, id: 'glide', title: 'Down the lane', music: 'psych', amb: 'void', vars: { isle: 'lane', gx: 0, spin: 0 },
      me: ['dude_bowl', [800, 0.05, 0, PI], 'glide', { mood: 'joy' }], need: ['late_pin'],
      *run(g) {
        const me = g.me, M = clock(g), L = g.x.lane;
        me.b.air = true;
        g.camera(shot(() => ({ pos: [L.x + 1.8, 0.75, me.z - 1.3], at: [me.x, 0.4, me.z - 0.3], fov: 50, dof: 0.3 })));
        me.b.z = 4; const pre = g.tick(dt => { me.b.z -= 5 * dt; });
        fadeIn(g, 0.8); yield 0.8; yield g.say('glide'); pre();
        g.mark('glide');
        yield glide(g, M);
        // the pins
        g.mark('pins'); yield;
        const z0 = me.z, x0 = me.x;
        g.camera(shot(() => ({ pos: [me.x + 0.5, 0.6, me.z - 2.2], at: [me.x, 0.45, me.z - 0.5], fov: 50 })));
        me.feel('panic');
        const run = g.over(3.2, u => { me.b.z = lerp(z0, -L.len + 1.5, u); me.b.x = lerp(x0, L.x, u); }, 'in');
        g.after(1.6, () => g.camera(shot(() => ({ pos: [me.x, 1.2, me.z + 3], at: [L.x, 1.6, -L.len - 2], fov: 60 }))));
        g.say('pins', { now: true });
        yield run;
        g.vars.struck = true; g.cue('strike'); g.sfx('strike'); g.sfx('boom', 0.6); g.shake(0.8); g.flash(0.5); g.slow(1.5, 0.35);
        me.hide(); g.camera(cam([L.x + 1.5, 1.4, -L.len + 8], [L.x, 2.2, -L.len - 3], 58, { dof: 0 }));
        g.setMusic(null); yield 2.5; yield fadeOut(g, 0.8);
      },
    },
    {
      ...DREAM, id: 'chase', title: 'A little trim', amb: 'drone', vars: { isle: 'void', cx: 0 },
      me: ['dude_final', 'void0'],
      cast: { uli: ['foe1', 'late_hold', { model: 'uli_red' }], kiefer: ['foe2', 'late_hold', { model: 'kiefer_red' }], franz: ['foe3', 'late_hold', { model: 'franz_red' }] },
      need: ['late_shearblade', 'late_pin'],
      *run(g) {
        const me = g.me, X = g.x.void.x, foes = ['uli', 'kiefer', 'franz'].map(i => g.a(i));
        const snip = g.tick(() => foes.forEach((f, i) => { f.v.k = 0.5 + 0.5 * Math.sin(g.time * 5 + i * 2); }));
        g.camera(cam([X, 1.6, -0.6], [X, 1.4, -5.5], 52, { to: [X, 1.6, -1.4], sec: 6 })); fadeIn(g, 1.5);
        g.sfx('snip'); yield 0.5; g.sfx('snip'); yield 1;
        g.mark('shears');
        const on = i => { const f = foes[i]; return cam(g.up(f, 0.4, 1.6, 2.6), g.up(f, -0.3, 1.55, 0.2), 46, { dof: 0.5 }); };
        yield talk(g, 'shears', { 0: [on(0), () => g.sfx('snip')], 1: [on(1), () => g.sfx('snip')], 2: [on(2), () => g.sfx('snip', 1, 0.7)], 3: [cam([X + 0.3, 1.65, -1.7], [X, 1.6, 0], 40, { dof: 0.5 }), () => me.pose('late_hair')] });
        snip();
        g.mark('run');
        g.setMusic('chase'); me.pose('idle').face(0, true);
        yield flee(g);
        // headlights
        g.setMusic(null); g.vars.lights = 1; g.sfx('horn'); g.sfx('skid');
        me.place([X, 0, K.chaseLenM, 0], 'cower'); foes.forEach(f => f.hide());
        g.camera(cam([X + 1.4, 1.7, K.chaseLenM - 3], [X, 1.4, K.chaseLenM + 8], 50));
        yield 0.7;
        g.camera(cam([X + 0.4, 1.5, K.chaseLenM + 2.6], [X, 1.4, K.chaseLenM], 45));
        g.over(1.5, u => { g.vars.lights = 1 + u * 3; g.grade.exp = 1 + u * 3; });
        yield 1.4; g.flash(0.8); g.fadeV = 1; yield 0.6;
      },
    },
  ],
};

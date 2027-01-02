// Beneath the city: captivity, the duel and its aftermath. The chamber belongs to another act, so every
// place and camera here is measured from its marks, and its extra fittings are used only when present.
import { lerp, smooth, yawTo, dist2 } from '../../../core/util.js';
import { restage, cmds, say, over, place, face, look, pose, act, hold, show, hide, cam, set, sfx, fx, music, all, seq, clue, post, shake, flash, debris, strain, lift, heard, swap, fadeIn,
  low, look2, mood, actor, quiet, off, between, before, put, go2, fly2, fx2, debris2, lookAt2, maybe, anyShot, markOf, view, cu, ms, pair, headOf, later } from '../stage.js';

const white = [{ fade: 1, dur: 0.6, color: 0xfff0d8 }];
const fromWhite = [{ fade: 1, dur: 0, color: 0xfff0d8 }, { fade: 0, dur: 1, bg: true }];

// ---------------------------------------------------------------- measured from the slab
// +z runs toward the feet and the way in; +x is the doctor's side.
const S = (x, z, y = 0, turn = 0) => off('slab', x, y, z, turn);
const at = (x, z, y = 0) => { const p = S(x, z, y); return g => { const q = p(g), c = g.pos('slab'); q[3] = yawTo(q, c); return q; }; };
const hall = (from, to, o = {}) => view('slab', from, { fit: false, ...o, to });
// The captive's face, seen from above and a little toward the feet.
const brow = (from = [0.25, 0.6, 0.7], o = {}) => ({ fn(g, t) {
  const a = g.me, h = headOf(a), u = smooth(t / (o.dur || 6)), k = 1 - (o.push ?? 0.15) * u, c = Math.cos(a.yaw), s = Math.sin(a.yaw);
  const P = (x, y, z) => [h[0] + x * c + z * s, h[1] + y, h[2] - x * s + z * c];
  const q = o.to ? from.map((v, i) => lerp(v, o.to[i], u)) : from.map(v => v * k), w = o.jolt ? (g.task?.kick || 0) * 0.03 : 0;
  return { pos: P(q[0] + Math.sin(t * 40) * w, q[1], q[2]), at: P(...(o.at || [0, 0.03, -0.02])), fov: o.fov ?? 32, ap: o.ap ?? 0.6, roll: lerp(o.roll || 0, o.roll2 ?? o.roll ?? 0, u) };
} });
// From the captive's eyes.
const eyes = (who, o = {}) => ({ fn(g, t) {
  const h = headOf(g.me), b = headOf(g.actor(who)), u = smooth(t / (o.dur || 6));
  return { pos: [h[0], h[1] + 0.25, h[2]], at: [b[0], b[1] - (o.drop ?? 0.2), b[2]], fov: lerp(o.fov ?? 50, (o.fov ?? 50) * (1 - (o.push ?? 0.1)), u), ap: 0.3, roll: o.roll || 0 };
} });
// A profile across the pillow, the doctor beyond.
const across = (o = {}) => brow([-0.85, 0.05, 0.3], { at: [0.2, 0.14, 0], fov: 40, push: 0.15, ...o });

const ring = [0, 1, 2, 3, 4, 5, 6, 7].map(i => 'c' + i);
const all8 = (f, ids = ring) => ids.map((id, i) => f(id, i));
const crowd = anyShot('ranks', hall([1.5, 1.2, 1.5], [1.0, 1.6, 0.5], { at: [-4, 2.5, 9], fov: 58, ap: 0.1 }));
const overAll = hall([5, 6.5, 7.5], [3.5, 5, 6], { at: [0, 0.8, 0], dur: 8, fov: 52, ap: 0.05 });
const DOCSIDE = S(0.9, -0.6, 0, -1.57);
const ease = (p, dur) => ({ post: p, dur, bg: true });

const struggle = quiet((g, v) => { if (g.fast) return; g.me.tremble = 0.5 + v * 1.5; g.me.tune = 0; g.me.overlay = null; g.post.vignette = v * 0.5; }, 0.15);
const browAt = (x, y, z) => g => { const h = headOf(g.me); return [h[0] + x, h[1] + y, h[2] + z]; };

// ---------------------------------------------------------------- the duel
// Keeps both fighters in frame from whichever side is clear of pillars.
function arena(a, b, o = {}) {
  let base = null, last = -1;
  return { fn(g, t, rig) {
    const h = g.actor(a).head(), k = g.actor(b).head(), d = Math.max(2, dist2(h, k)), yaw = yawTo(h, k), dist = d * (o.k ?? 0.75) + 2;
    const v = lerp(0.4, 0.6, g.task?.v ?? 0.5), c = h.map((x, i) => lerp(x, k[i], v) - (i === 1 ? 0.3 : 0));
    const P = (ang, r = dist) => [c[0] + Math.sin(ang) * r, c[1] + (o.up ?? 0.2), c[2] + Math.cos(ang) * r];
    if (base === null || t < last) {
      let bs = -1;
      for (const s of [2.1, -2.1, 2.3, -2.3, 1.9, -1.9, 2.6, -2.6]) {
        const p = P(yaw + s), q = rig.fit(g, c, p, 0.4), sc = dist2(q, c) / dist + (g.world.clear(q, h, 'cam') ? 1 : 0) + (g.world.clear(q, k, 'cam') ? 1 : 0) - Math.abs(Math.abs(s) - 2.1) * 0.2;
        if (sc > bs) { bs = sc; base = yaw + s; }
      }
    }
    last = t;
    return { pos: rig.fit(g, c, P(base + Math.sin(t * 0.2) * 0.08), 0.3), at: c, fov: 55, ap: 0.1, roll: o.roll || 0 };
  } };
}
const strainOf = quiet((g, v) => { if (g.fast) return; g.me.tremble = 0.5 + v * 1.5; g.me.overlay = null; if (g.things.dais) g.things.dais.v = 0.6 + v; if (g.things.slab && !g.things.slab.scale) g.things.slab.v = v * 0.45; g.post.aberration = v * 0.5; }, 0.6);
const fall = (x, z, n = 24) => [debris2(S(x, z, 12), 'stone', n, 0.5, { spread: 3 }), fx2('dust', S(x, z, 6), 3), sfx('debris'), shake(0.4)];
const topple = i => [set('col' + i, 1, 0.8, { ease: 'in', bg: true }), g => { const c = g.things['col' + i]; if (c.body) c.body.on = false; }, fx('dust', 'col' + i, 3)];
const rising = { fn(g, t) {
  const h = g.me.p, k = g.actor('book').p, c = h.map((x, i) => lerp(x, k[i], 0.5) + (i === 1 ? 1.5 : 0)), u = smooth(t / 4.5), ang = 1.3 + u * 0.4, r = lerp(10, 14, u);
  return { pos: [c[0] + Math.sin(ang) * r, Math.max(1, c[1] - 1.5 - u * 4), c[2] + Math.cos(ang) * r], at: c, fov: 58, ap: 0.05, roll: 0.1 * u };
} };

// ---------------------------------------------------------------- afterwards
const M = (x, z, y = 0, turn = 0) => off('mid', x, y, z, turn); // +z toward the machine's heart
const wake = (g, v) => { if (g.things.dais) g.things.dais.v = Math.max(g.things.dais.v, 0.25 + v * 1.1); if (!g.fast) g.post.exposure = 1 + v * 0.15; };
// Behind John, looking past him at the engine wherever it stands.
const command = { fn(g, t, rig) {
  const h = g.me.head(), e = g.pos('engine'), yaw = yawTo(h, e), u = smooth(t / 8), d = dist2(h, e);
  const ang = yaw + Math.PI + 0.4 - u * 0.2, r = lerp(4.0, 5.0, u);
  const pos = rig.fit(g, h, [h[0] + Math.sin(ang) * r, h[1] - 0.9 + u * 0.8, h[2] + Math.cos(ang) * r], 0.3);
  const k = Math.min(1, 10 / Math.max(d, 1));
  return { pos, at: [lerp(h[0], e[0], k), h[1] + 2.0 + u * 2.5, lerp(h[2], e[2], k)], fov: 62, ap: 0.1 };
} };
const ascend = { fn(g, t) {
  const h = headOf(g.me), u = smooth(t / 4), ang = g.me.yaw + 0.7 + u * 0.8, r = lerp(3.5, 8, u);
  return { pos: [h[0] + Math.sin(ang) * r, Math.max(0.8, h[1] - 1.2 - u * 2), h[2] + Math.cos(ang) * r], at: [h[0], h[1] - 0.5, h[2]], fov: 55, ap: 0.15 };
} };
const gate = (x, z, y = 0) => g => off(markOf(g, 'gate', 'start'), x, y, z)(g);
const away = (d, x = 0) => g => { const p = between('mid', 'start', 0, x)(g); return [p[0] + Math.sin(p[3]) * d, p[1], p[2] + Math.cos(p[3]) * d, p[3]]; };

export default {
  'remember/captive': s => restage(s, {
    set: { cast: { ...s.cast, keeper: ['stranger2', 'leverF'], s2: ['stranger3', 't2'] },
      init: [put('s1', at(-1.2, 0.2)), put('hand', at(2.8, 2.6)), put('sleep', at(-2.6, 2.4)), put('s2', at(-3.0, -0.6)), put('book', at(0.3, 3.2)), put('schreber', at(5.0, 1.0)),
        mood('me', 'fear'), mood('schreber', 'guilty'), look('s1', 'me'), look('hand', 'me'), look('sleep', 'me')] },
    beats: {
      0: cmds({ fade: 1, dur: 0 }, post({ blur: 0.9, vignette: 0.8 }, 0), cam(eyes('s1', { fov: 60 })), sfx('heartbeat'), ease({ blur: 0, vignette: 0.2 }, 3.5), fadeIn(1.5), 1.8,
        cam(brow(undefined, { push: 0.15, dur: 3 })), 1.8,
        cam(overAll), 2.8, 'evolved:1-3', shake(0.3),
        go2('book', at(-0.2, 2.5), { speed: 0.5 }), 'evolved:4-6', maybe('ranks', 0, 2),
        go2('schreber', S(1.8, 0.2), { speed: 1.1, gait: 'limp' }), sfx('creak', 'schreber'), 'evolved:7',
        pose('book', 'command'), 'evolved:8', pose('book'),
        cam('lever'), face('keeper', 'lever'), act('keeper', 'pull'), 0.35, all(set('lever', 1, 0.45, { ease: 'in' }), seq(0.4, sfx('switchThrow'))),
        { freeze: true }, sfx('clockStop'), sfx('machineStop'), set('engine', 0, 3, { bg: true }), maybe('dais', 0.5, 3), shake(0.3), 0.6,
        cam('clock'), set('clock', 0, 3.5, { bg: true, sfx: 'grind' }), 2.6, cam('engine'), 2.2),
      1: b => ({ ...b, cam: brow([0.45, 0.6, 0.75], { to: [-0.4, 0.6, 0.8], dur: 6, jolt: true, roll: 0.1, roll2: -0.1 }), each: struggle, pre: [put('schreber', DOCSIDE), face('schreber', 'me'), look('schreber', 'me'), put('s1', at(-2.6, 1.0)), put('hand', at(3.0, 3.0)), put('book', at(0.4, 3.0))] }),
      2: cmds(actor('me', { tremble: 0.4 }), post({ vignette: 0.2 }, 0.5), put('schreber', DOCSIDE), look('schreber', 'me'), look('me', 'schreber'), 'what:1-3',
        hold('schreber', 'syringe'), 'what:4',
        cam(across({ push: 0.2, dur: 3 })), pose('schreber'), act('schreber', 'inject'), 0.9,
        sfx('inject'), actor('me', { tremble: 1.5 }), ease({ aberration: 0.6, warp: 0.4 }, 0.6), look('me', null), 'what:5',
        ease({ dream: 0.4, exposure: 1.1, warp: 0.1, aberration: 0.3 }, 2.5), actor('me', { tremble: 0.5 }), 'what:6', fx2('imprint', browAt(0, 0.1, 0), 1.5), sfx('whooshMemory'), white),
    },
    say: {
      evolved: {
        1: [cu('s1', 'me', { ang: -0.6, dist: 1.3, up: -0.3, push: 0.15 }), act('s1', 'reach')],
        2: cu('sleep', 'me', { ang: -0.4, dist: 1.1, up: -0.1, push: 0.2, dur: 2, roll: -0.08 }),
        3: [hall([2.0, 1.5, 4.0], [1.0, 1.6, 4.3], { at: [-4, 1.8, 7.5], at2: [-6, 2.0, 6], dur: 3, fov: 50, roll: 0.08, ap: 0.1 }), sfx('alienClick'), all8(id => strain(id, 0.5)), maybe('dais', 1.4, 0.5)],
        4: [ms('book', 'me', { ang: 0.6, dist: 2.4, up: -0.7, fov: 46, push: 0.2, dur: 7 }), all8(id => strain(id, 0)), maybe('dais', 1, 1.5)],
        5: [crowd, pose('book', 'command')],
        6: [cu('book', 'me', { ang: 0.4, dist: 1.2, up: -0.3, push: 0.2, dur: 4 }), pose('book'), maybe('ranks', 1, 1.5)],
        7: [hall([-0.6, 1.9, 1.6], [-0.4, 1.9, 1.4], { look: 'schreber', lift: -0.3, fov: 40, ap: 0.4 }), face('book', 'schreber')],
        8: [low('book', { from: 'me', ang: 0.5, dist: 2.2, up: -1.0, push: 0.3, dur: 3, roll: 0.1, seek: true }), shake(0.3)],
      },
      what: {
        1: brow([0.35, 0.6, 0.7], { push: 0.15, dur: 3 }),
        2: cu('schreber', 'me', { ang: 0.5, dist: 1.3, up: -0.35, push: 0.15, dur: 6 }),
        3: [cu('book', 'schreber', { ang: -0.4, dist: 1.3, up: -0.3, push: 0.15 }), face('book', 'schreber')],
        4: [hall([-0.7, 1.45, 0.5], [-0.55, 1.45, 0.3], { at: [0.7, 1.45, -0.6], fov: 40, ap: 0.5 }), pose('schreber', 'holdUp')],
        5: [brow([0.15, 0.6, 0.65], { push: 0.2, dur: 1.5, roll: 0.12, fov: 28 }), shake(0.4)],
        6: across({ push: 0.25, dur: 3 }),
      },
    },
  }),

  'duel/below': s => restage(s, {
    set: { init: [...[].concat(s.init || []), set('clock', 0, 0), set('lever', 1, 0), maybe('dais', 0.6, 0), mood('me', 'defiant'), put('book', at(0, 3.0)), put('hand', at(-2.5, 2.2)), show('hand')] },
    beats: {
      0: cmds(fromWhite, cam(brow([0.1, 0.6, 0.65], { push: 0.15, dur: 2, fov: 26 })), 1.0, strain('me', 0.8), sfx('tuneCharge'), 'free:1'),
      1: b => ({ ...b, cam: brow([1.5, 1.0, 2.0], { to: [-1.3, 0.8, 2.0], at: [0, 0, 0.5], dur: 5, fov: 50, roll: 0.12, roll2: -0.08, jolt: true, ap: 0.3 }), each: strainOf,
        steps: [[sfx('creak'), fx('arc', 'slab', 1)], [sfx('groan'), fx('sparks', 'slab', 1), act('hand', 'recoil')]] }),
      2: cmds(actor('me', { fixed: false, tremble: 0, tuning: 0 }), post({ aberration: 0 }, 0.3), put('me', S(0, 2.0), { pose: null }), put('book', at(0, 6.5)), put('hand', at(-3, 5)),
        cam(hall([3.2, 0.6, 5.5], [3.8, 0.8, 6.5], { at: [0, 1.3, 1.5], dur: 2.5, fov: 52, roll: 0.08 })),
        set('slab', 1, 0.4, { bg: true }), debris2(S(0, 0, 1), 'metal', 24), shake(0.7), fx('shockwave', 'me', 4), act('me', 'tuneBurst'), sfx('tunePush'), maybe('dais', 1.5, 0.5),
        act('hand', 'knockdown'), fly2('hand', S(-6, 9), 0.8, { ease: 'out', land: true, bg: true }),
        pose('book', 'float'), fly2('book', g => { const p = g.pos('far'); p[1] += 3; return p; }, 1.6, { arc: 3, bg: true }), 1.4,
        cam(low('me', { ang: 0.5, dist: 3.2, seek: true, push: -0.2, dur: 2.5 })), set('engine', 2, 2, { bg: true }), sfx('machineStart'), set('clock', 1, 3, { bg: true }), maybe('dais', 1, 2), 1.6, hide('hand')),
      3: b => ({ ...b, traps: b.traps.map(t => ({ ...t, cmds: [...t.cmds, fx('dust', t.at, 3), debris(t.at, 'stone', 16, 0.3)] })) }),
      4: cmds(hide(['f1', 'f2', 'f3', 'f4', 'f5']), face('me', 'schreber'), 'free:2'),
      5: b => ({ ...b, begin: [actor('schreber', { tremble: 1 })], steps: [fx('sparks', 'schreber', 1), [sfx('creak', 'schreber'), fx('arc', 'schreber', 1)]] }),
      6: cmds(put('me', before('schreber', 'mid', 2.2)), look2('me', 'schreber'), actor('schreber', { tremble: 0 }), cam(ms('schreber', 'me', { ang: 0.6, dist: 2.6 })),
        debris('schreber', 'metal', 16), fx('sparks', 'schreber', 1.5), sfx('crash', 'schreber'), swap('schreber', 'schreber'), pose('schreber'), act('schreber', 'stumble'), 0.8, 'freed',
        go2('schreber', off('side', 4, 0, -3), { speed: 2.5 })),
      7: cmds(place('me', 'mid'), put('schreber', off('side', 4, 0, -3)), face('schreber', 'me'), cam(hall([1.6, 1.0, 11.5], [1.3, 1.2, 10.8], { at: [0, 3, -3], at2: [0, 1.6, -1.5], dur: 2.5, fov: 52 })),
        fly2('book', S(0, -1.5), 1.8, { land: true, ease: 'out' }), fx2('dust', S(0, -1.5, 0.3), 2), sfx('thud', 'book'), pose('book', 'command'), look2('me', 'book'), 'book1'),
      8: b => ({ ...b, steps: [[over('shield'), fall(4, 8)], [over('book2'), fall(0, 5, 30), sfx('collapse'), shake(0.6), topple(2), maybe('dais', 1.6, 1)]] }),
      9: cmds(heard, actor('book', { fixed: true }), put('book', S(0, 0)), put('me', S(0, 10, 0, Math.PI)), look2('me', 'book'), cam(arena('me', 'book')), pose('book', 'command'), pose('me', 'tuneStrain'), sfx('tuneCharge'), 1.0),
      10: b => ({ ...b, cam: arena('me', 'book', { roll: 0.06 }), steps: [[fall(0, 5, 30), sfx('collapse'), topple(3)], [fx2('shockwave', S(0, 5, 2), 5), sfx('crash'), topple(4)]] }),
      11: cmds(cam(rising), pose('me', 'float'), pose('book', 'float'), sfx('collapse'), shake(1), debris2(S(0, 5, 20), 'stone', 40, 1), fx2('shockwave', S(0, 5, 2), 8),
        all(lift('me', 30, 4.5, { ease: 'in' }), lift('book', 34, 4.5, { ease: 'in' }), seq(0.5, say('rise', { cam: rising }))), flash(1, 0xa0c0ff)),
    },
    say: {
      free: { 1: brow([0.3, 0.6, 0.7], { push: 0.2, dur: 2.5, roll: 0.1, fov: 30 }), 2: ms('schreber', 'me', { ang: 0.4, roll: -0.08, push: 0.15 }) },
      freed: { 1: cu('schreber', 'me', { ang: 0.5 }) },
      book1: { 1: low('book', { from: 'me', ang: 0.35, dist: 2.6, push: 0.25, dur: 4, roll: -0.08, seek: true }), 2: cu('me', 'book', { ang: -0.35, up: -0.25, push: 0.2, dur: 3 }) },
    },
  }),

  'dawn/after': s => restage(s, {
    set: { init: [put('schreber', M(-4.5, -1.5), { pose: 'sitGround' }), mood('schreber', 'weary'), mood('me', 'weary')] },
    beats: {
      0: cmds({ fade: 1, dur: 0 }, cam('vast'), fadeIn(1.5), sfx('debris', null, 0.5), 2.0, cam('main'), 2.5),
      2: cmds(put('me', before('schreber', 'mid', 1.8)), look2('me', 'schreber'), cam(pair('me', 'schreber', { dist: 3.6, up: 0 })), pose('schreber'), act('schreber', 'getUp'), 1.3,
        'won:1-2', music('sorrow'), 'won:3-5', clue('Emma is gone', 'Her memories burned with the vault. Somewhere above, she has woken as someone else.'),
        cam(cu('me', 'schreber', { ang: -0.5, dist: 1.2, push: 0.12, dur: 3 })), mood('me', 'grief'), 2.4, mood('me', 'firm'), 'plan', look('me', null), strain('me', 0)),
      4: b => ({ ...b, stay: true, cam: command, time: 4, each: wake, pre: [place('me', 'foot'), face('me', 'engine'), put('schreber', S(4, 6)), face('schreber', 'me')],
        begin: [sfx('machineStart'), sfx('rise'), act('schreber', 'gasp')], steps: [[sfx('grind'), shake(0.2), fx2('spiral', S(0, 0, 0.5), 4)], [sfx('clockStart'), set('clock', 1, 2, { bg: true }), fx('arc', 'engine', 5)], [sfx('rumble'), shake(0.35), fx2('spiral', S(0, 0, 1), 5)]] }),
      5: cmds(music('wonder'), cam(ascend), pose('me', 'floatTune'), sfx('tuneLift'), fx2('spiral', S(0, 1, 1), 5), ease({ exposure: 1.3 }, 3),
        all(fly2('me', S(0, 0, 6), 3.5), seq(0.5, fx2('shockwave', S(0, 0, 0.5), 5))), flash(0.8, 0xffe0b0), { fade: 1, dur: 0.6, color: 0xffe0b0 }),
    },
    say: {
      won: {
        1: [ms('schreber', 'me', { ang: 0.5, dist: 2.0, push: 0.15 }), act('schreber', 'laugh')],
        2: cu('me', 'schreber', { ang: -0.45, dist: 1.2 }),
        3: cu('schreber', 'me', { ang: 0.45, dist: 1.2, push: 0.1 }),
        4: cu('me', 'schreber', { ang: -0.4, dist: 1.05, push: 0.15, dur: 3 }),
        5: [cu('schreber', 'me', { ang: 0.4, dist: 1.05, push: 0.15 }), later(1.5, act('schreber', 'shake'))],
      },
      plan: {
        1: pair('me', 'schreber', { dist: 3.6, up: -0.2 }),
        2: [cu('me', 'schreber', { ang: -0.6, dist: 1.3, up: -0.15, push: 0.15 }), lookAt2('me', g => g.aim('engine'))],
        3: [cu('me', 'engine', { ang: 0.4, dist: 1.4, up: -0.3, orbit: 0.3, push: 0.15, dur: 6 }), face('me', 'engine'), strain('me', 0.4)],
      },
    },
  }),

  'dawn/where': s => restage(s, {
    set: { init: [put('schreber', M(-2.2, 1.0)), face('schreber', 'me'), mood('me', 'calm'), mood('schreber', 'curious'), maybe('dais', 1.2, 0), set('engine', 1.2, 0)] },
    beats: {
      0: { pace: 0.8 },
      1: cmds(put('me', away(6)), put('schreber', away(1.5, -1.2)), face('schreber', 'me'), 'where:1',
        cam(cu('me', null, { ang: 0.5, dist: 1.3, push: 0.1, dur: 2 })), 0.8, face('me', 'schreber'), 0.7, 'where:2',
        cam(cu('schreber', 'me', { ang: -0.4, dist: 1.3, push: 0.1, dur: 3 })), mood('schreber', 'smile'), act('schreber', 'nod'), 1.8,
        cam(view(away(0), [1.5, 1.4, -3], { at: [0, 2.0, 12], to: [1.2, 1.8, -1.5], dur: 6, fov: 50, ap: 0.1 })), go2('me', gate(0, 0), { speed: 1.4 }), 3.5, { fade: 1, dur: 1.2 }),
    },
    say: { where: {
      1: view(away(6), [0.9, 1.7, 1.4], { look: 'schreber', lift: -0.25, to: [0.8, 1.7, 1.1], fov: 30, ap: 0.4 }),
      2: cu('me', 'schreber', { ang: 0.4, dist: 1.1, push: 0.15, dur: 3 }),
    } },
  }),
};

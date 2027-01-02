// What the player does in every beat of the story.
import { add, sub, madd, scale, norm, dist, len, mix3, qlook, qtoward, smooth, acc, qrot } from './math.js';
import { FOES } from './tuning.js';
import { onRing } from './places.js';

// ---- shorthand
const talk = (o) => ({ t: 'talk', ...o });
const wait = (dur, o) => ({ t: 'wait', dur, ...o });
const go = (at, o) => ({ t: 'go', at, ...o });
const get = (kind, at, o) => ({ t: 'collect', kind, at, ...o });
const use = (kind, at, label, o) => ({ t: 'use', kind, at, label, ...o });
const meet = (who, label, o) => ({ t: 'use', who: [].concat(who), label, ...o });
const shoot = (kind, at, o) => ({ t: 'shoot', kind, at, ...o });
const look = (at, label, o) => ({ t: 'look', at, label, ...o });
const watch = (who, label, o) => ({ t: 'look', who, label, ...o });
const hook = (at, label, o) => ({ t: 'hook', at, label, ...o });
const grab = (who, label, o) => ({ t: 'hook', who, label, pull: true, ...o });
const fight = (waves, o) => ({ t: 'fight', waves: Array.isArray(waves[0][0]) ? waves : [waves], ...o });
const hold = (dur, o) => ({ t: 'hold', dur, ...o });
const work = (label, beats = 10, o) => ({ t: 'work', label, beats, ...o });
const ride = (path, dur, o) => ({ t: 'ride', path, dur, ...o });
const until = (fn, o) => ({ t: 'until', fn, ...o });
const act = fn => ({ t: 'until', fn: c => { fn(c); return true; } });

/** A loose gathering on and around a raft. */
const huddle = (names, at, o = {}) => Object.fromEntries(names.split(' ').map((n, i) => { const a = i * 2.4 + 0.4, R = 3 + (i % 3) * 1.6; return [n, { at, off: [Math.cos(a) * R * 1.3, ((i * 7) % 5) * 0.6, Math.sin(a) * R * 0.8], ...o }]; }));
const crew = (names, at, o = {}) => Object.fromEntries(names.split(' ').map(n => [n, at ? { at, ...o } : { ...o }]));
const NINE = 'clave grad merril jiovan glory alfin jayan jinny';
const SEVEN = 'clave grad merril alfin jayan jinny';
const EIGHT = SEVEN + ' minya';
const without = (s, ...x) => s.split(' ').filter(n => !x.includes(n)).join(' ');
const HUNT = ['harpoon', 'bow'];
const WAR = ['bolt', 'pod', 'bow'];

/** A scripted actor that is not a person. */
function actor(c, key, kind, at, o = {}) {
  const def = FOES[kind] || { name: o.name || kind, hp: 100, speed: 20, r: o.r || 5, kit: [], mass: 20 };
  const b = c.sim.spawn({ def: { ...def, kit: [], ai: 'idle' }, team: 9, p: c.at(at), face: o.face ? c.at(o.face) : c.me.p, name: o.name || def.name, ai: 'idle', x: { kind, passive: true, noHook: true, ghost: true, fixed: true, keep: true, ...o } });
  if (o.to) { b.dest = c.at(o.to); b.pace = o.pace || 1; }
  if (o.speed) b.speed = o.speed;
  c.s[key] = b; return b;
}
const glide = (b, to, speed, dt) => { const d = sub(to, b.p), l = len(d); if (l < 0.01) { b.v = [0, 0, 0]; return true; } const s = Math.min(l, speed * dt); b.v = scale(d, s / dt / l); b.p = madd(b.p, d, s / l); qtoward(b.q, qlook(d), 2 * dt); return l - s < 0.01; };
const fx = (c, k, o) => c.ev('fx', { fx: k, ...o });
const wander = (A, sp = 0.5) => (c, b, t) => add(b.home, [Math.sin(t * sp + b.id) * A, Math.sin(t * sp * 1.3 + b.id * 2) * A * 0.6, Math.cos(t * sp * 0.8 + b.id) * A]);
/** Background fighters for battles the player watches or joins. */
function skirmishers(c, n, ctr, R, kinds = ['carther', 'navy']) {
  c.s.crowd = [];
  for (let i = 0; i < n; i++) {
    const k = kinds[i % 2], p = madd(ctr, c.r.dir(), R * c.r.range(0.4, 1));
    const b = c.sim.spawn({ foe: k, team: 5 + (i % 2), p: c.w.free(p, 3), x: { range: 400, mount: 'pod', noMark: true, noHook: true, dmgMul: 0.3, floor: 0.3, crowd: true } });
    c.s.crowd.push(b);
  }
}
/** A point off the trunk, ahead of the player along the bark. */
const offBark = (da, dy, off) => c => { const tr = c.w.tr, p = c.me.p, a = Math.atan2(p[2] - tr.z, p[0] - tr.x) + da, r = tr.r + off; return [tr.x + Math.cos(a) * r, p[1] + dy, tr.z + Math.sin(a) * r]; };
/** A point in front of a moving player. */
const before = (d, up = 0) => c => add(madd(c.me.p, len(c.me.v) > 5 ? norm(c.me.v) : qrot(c.me.q, [0, 0, -1]), d), [0, up, 0]);
const NAVY = (n, at, o = {}) => ['navy', n, at, { look: 'navy', mount: 'pod', ...o }];
/** Companions take up arms for one fight in a quieter moment, or put them away. */
function arm(c, gun, n = 99) {
  let i = 0;
  for (const k in c.cast) {
    const b = c.cast[k]; if (i++ >= n) break;
    if (gun) { Object.assign(b, { ai: 'strafe', noTarget: false, passive: false, follow: c.me.id, dest: null, hold: null, kit: [gun], ammo: [999], wi: 0 }); }
    else { Object.assign(b, { ai: 'idle', noTarget: true, passive: true }); b.brain.target = 0; b.brain.wind = 0; b.tele = 0; }
  }
}
const tow = (c, path, speed, L = 95) => { const m = c.s.moby; m.route = path.map(p => c.at(p)); m.leg = 0; m.pace2 = speed; c.tether = { b: m, L }; };
function towing(c, dt) {
  const m = c.s.moby; if (!m?.route) return;
  const to = m.route[Math.min(m.leg, m.route.length - 1)];
  const wob = add(to, [0, Math.sin(c.time * 0.7) * 30, Math.cos(c.time * 0.5) * 30]);
  glide(m, wob, m.pace2, dt);
  if (dist(m.p, to) < 60 && m.leg < m.route.length - 1) m.leg++;
  // keep the line taut
  const d = sub(m.p, c.me.p), l = len(d), L = c.tether.L;
  if (l > L) { acc(c.me.p, d, (l - L) * Math.min(1, dt * 3) / l); }
  // the line draws the rider out to the flank
  const side = qrot(m.q, [1, 0.35, 0]); acc(c.me.v, side, 6 * dt);
}
const ahead = (n, gap, spread) => c => {
  const out = [], pts = [c.me.p, ...c.s.moby.route]; let d = gap;
  for (let k = 0; k < pts.length - 1 && out.length < n; k++) { const L = dist(pts[k], pts[k + 1]); for (; d < L && out.length < n; d += gap) out.push(madd(mix3(pts[k], pts[k + 1], d / L), c.r.dir(), spread)); d -= L; }
  return out;
};

const KENDY = { place: 'orbit', as: 'kendy', frame: 'eye', kit: ['maser'], music: 'kendy', at: 'start', face: 'look', speed: 0 };
const SEATS = { s1: [5, -1.45, -2.5], s2: [-5, -1.45, -2.5], copilot: [1.2, -1.45, -20], pilot: [-1.2, -1.45, -20], s3: [5, -1.45, 0], s4: [-5, -1.45, 0], s5: [5, -1.45, 2.5], s6: [-5, -1.45, 2.5] };
// those at the controls sit forward; everyone else takes a side seat, where they can be seen
const seats = (cast, helm = 0) => Object.fromEntries(cast.split(' ').filter(Boolean).map((n, i) => { const k = i < helm ? ['copilot', 'pilot'][i] : ['s1', 's2', ...(helm < 2 ? ['copilot'] : []), ...(helm < 1 ? ['pilot'] : []), 's3', 's4', 's5', 's6'][i - helm]; return [n, { at: k, exact: true, pose: 'sit', fixed: true, lookAt: SEATS[k] }]; }));
const cabin = (as, cast, o = {}, helm = 0) => ({ place: 'cabin', as, frame: 'climber', speed: 5, at: [0, -0.2, 1.6], face: 'win', cast: seats(cast, helm), kit: [], noLine: true, ...o });

export const STAGES = [
  // 0 Discipline
  { base: { ...KENDY, kit: [] },
    scan: { hint: 'look', do: [look(['grove', 'ponds', 'skimmer'], 'Survey', { r: 90, dur: 1.6, kind: 'scan' })] },
    gold: { do: [look('gold', "Goldblatt's World", { r: 140, dur: 2.5 })] },
    contact: { kit: ['maser'], hint: 'fire', do: [shoot('signal', 'carm', { hp: 120, r: 40, label: 'CARM', move: wander(60, 0.4) })] },
    trace: { do: [look('carm', 'Tracking', { r: 50, dur: 6, cone: 10, move: (c, b, t) => onRing(3.4 + Math.sin(t * 0.5) * 0.6, 1 + Math.sin(t * 0.8) * 0.08, Math.cos(t * 0.7) * 0.06) })] },
    call: { kit: ['maser'], do: [shoot('signal', ['carm2', 'carm3', 'carm4'], { hp: 60, r: 40, label: 'Hail' })] },
  },
  // 1 Quinn Tuft
  { base: { place: 'tuft', as: 'gavving', frame: 'climber', kit: ['harpoon'], music: 'tuft' },
    climb: { hint: 'move', cast: { harp: { at: 'top', off: [-6, 4, 4] }, laython: { at: 'top', off: [8, 6, -6] } }, fx: { wind: 1 }, do: [go('top', { r: 10 }), look('far', 'The far tuft', { r: 200, dur: 1.5, goal: 'Look up at the far tuft' })] },
    windward: { hint: 'jet', cast: { laython: { at: 'wind', pace: 0.7 }, harp: {} }, fx: { wind: 1 }, do: [go(['wind1', 'wind2', 'wind'], { r: 12 })] },
    spot: { cast: crew('harp laython'), fx: { wind: 1 }, setup: c => actor(c, 'bird', 'swordbird', 'sky', { to: 'sky2', speed: 14, fixed: false }), do: [watch('bird', 'Swordbird', { dur: 3 })] },
    anchor: { hint: 'hook', cast: crew('harp laython', null, { fight: 'espear' }), fx: { wind: 1 }, music: 'battle',
      do: [hook('anchor', 'Anchor your line', { goal: 'Anchor your line to the trunk' }), fight([['swordbird', 1, 'sky2', { floor: 0.7, hp: 1000 }]], { goal: 'Harpoon the swordbird' })] },
    fight: { cast: crew('harp laython', null, { fight: 'espear' }), fx: { wind: 1 }, music: 'battle', hint: 'dash',
      do: [fight([['swordbird', 1, 'arena', { floor: 0.3, hp: 1500 }]])],
      won: c => { const l = c.cast.laython; l.follow = 0; l.ai = 'idle'; l.dest = add(l.p, [200, 150, 300]); l.speed = 40; l.ghost = true; fx(c, 'shake', { amp: 1 }); } },
    musrum: { env: 'dusk', cast: crew('harp'), at: 'wind', face: 'mus1', do: [fight([[['musrum', 3, 'mus1', { spread: 30, hp: 50 }]], [['musrum', 1, 'mus2', { hp: 60 }], ['musrum', 1, 'mus3', { hp: 60 }]]])] },
    scientist: { place: 'commons', as: 'grad', at: 'sciFront', face: 'sci', kit: [], music: 'calm', cast: { scientist: { at: 'sci', exact: true } },
      do: [talk(), get('reader', [[39, 13, 19]], { label: 'Reader', goal: 'Take the reader' }), get('cassette', [[38, 15, 22], [39, 12, 22], [40, 15, 18]], { label: 'Cassette', goal: 'Gather the cassettes' })] },
    commons: { place: 'commons', at: 'start', face: 'look', kit: [], music: 'calm', cast: { harp: {}, ...crew('clave jayan king mayrin', 'side') }, do: [go(['t1', 't2', 'front'], { r: 5 })] },
    report: { place: 'commons', at: 'front', face: 'chair', kit: [], music: 'calm', cast: { chairman: { at: 'chair', exact: true }, harp: { at: [4, -7, -52], exact: true }, ...crew('clave jayan', 'side') }, do: [go('front', { r: 6 }), talk()] },
  },
  // 2 Leavetaking
  { base: { place: 'commons', as: 'gavving', frame: 'climber', kit: [], music: 'calm' },
    funeral: { at: 't3', face: 'pit', cast: { scientist: { at: [46, -15, -128], exact: true }, harp: { at: [36, -13, -114], exact: true }, ...crew('jayan jinny chairman', [34, -16, -126]), king: { at: [50, -12, -118], exact: true } },
      do: [go('rites', { r: 6 }), talk(), use('copter', [[50, -18, -122], [52, -16, -126], [47, -19, -120]], 'Kick a copter plant', { goal: 'Kick the copter plants loose', each: (c, b) => fx(c, 'copters', { p: b.p }) })] },
    gather: { at: 'front', face: 'side', cut: true, cast: crew(NINE, 'side2'), do: [get('pack', ['gear1', 'gear2', 'gear3', 'gear4'], { label: 'Gear' })] },
    ascend: { place: 'tuft', env: 'dusk', at: 'top', face: 'up1', kit: ['harpoon'], cast: crew(NINE), music: 'tuft', hint: 'skim',
      do: [get('foliage', c => c.at('top'), { spread: 25, count: 3, label: 'Foliage', goal: 'Fill your pack with foliage' }), go('up1', { r: 12, goal: 'Climb the trunk' }),
        hold(14, { label: 'Drillbits on the wind', goal: 'Fend off the drillbits', first: 0.5, every: 2.2, cap: 4, spawn: [['drillbit', 2, offBark(-0.7, 10, 70), { spread: 15 }], ['drillbit', 2, offBark(-0.5, 40, 80), { spread: 15 }]] }),
        go(['up2', 'up3'], { r: 12, goal: 'Climb the trunk' })] },
    alfin: { place: 'tuft', env: 'night', at: 'up3', face: 'up2', kit: ['harpoon'], cast: { ...crew(without(NINE, 'alfin', 'clave'), 'up3'), clave: { at: c => c.w.on(0.3, 320, 14) }, alfin: { at: 'up2', exact: true } },
      do: [go('up2', { r: 14, goal: 'Go back down for Alfin' }), act(c => { c.cast.alfin.follow = c.me.id; c.cast.alfin.dest = null; }), go('up3', { r: 14, goal: 'Bring Alfin up to the others' })] },
  },
  // 3 The Trunk
  { base: { place: 'trunk', as: 'gavving', frame: 'climber', kit: ['harpoon'], music: 'tuft' },
    catch: { cast: { ...crew(without(NINE, 'glory'), 'c3', { pace: 0.5 }), glory: { at: 'c2', pace: 0.45 } }, hint: 'hook',
      do: [go('c1', { r: 14 }), act(c => { const g = c.cast.glory; g.dest = null; g.pose = 'flail'; c.s.slip = true; fx(c, 'alarm'); }),
        grab('glory', 'Catch Glory', { goal: 'Catch Glory with your line', then: c => { c.s.slip = false; } })],
      tick: (c, dt) => { const g = c.cast.glory; if (c.s.slip && g.p[1] > -150) { g.p[1] -= 5 * dt; g.p[2] += 1.5 * dt; } } },
    water: { at: 'c2', face: 'e1', cast: crew(NINE), do: [go(['e1', 'water'], { r: 14 })], won: c => fx(c, 'splash', { p: c.me.p }) },
    mark: { at: 'water', face: 'mark', cast: crew(NINE, 'mark'), do: [go('mark', { r: 14 }), use('carve', ['q1', 'q2', 'q3', 'q4'], 'Carve the Q', { hold: 1, snd: 'chop' })] },
    dumbo: { at: 'mark', face: 'den', music: 'battle', cast: { ...crew(without(NINE, 'glory'), null, { fight: 'espear' }), glory: { at: 'hole', exact: true, pose: 'flail', warp: true } },
      do: [go('den', { r: 30 }), fight([['dumbo', 1, 'hole', { hp: 800, x: { keepAt: 25 } }]], { goal: 'Bind the nose-arm and bring it down' }),
        act(c => { c.cast.glory.follow = c.me.id; c.cast.glory.pose = ''; })] },
    camp: { at: 'denSide', face: 'denIn', env: 'dusk', music: 'calm', cast: crew(NINE, 'denIn'), do: [go('denSide', { r: 10 }), talk(), look('east', 'A distant pond', { r: 80, dur: 2, goal: 'Look east for the pond' })] },
    night: { at: 'denSide', face: 'denIn', env: 'night', music: 'calm', cast: crew(NINE, 'denIn'), do: [talk()] },
  },
  // 4 Flashers and Fan Fungus
  { base: { place: 'high', as: 'gavving', frame: 'climber', speed: 19, kit: ['harpoon'], music: 'tuft' },
    morning: { cast: { ...crew(without(NINE, 'alfin')), alfin: { at: 'l1', pace: 0.6 } }, do: [go('l1', { r: 12 })] },
    leap: { at: 'l1', face: 'out1', cast: { ...crew(without(NINE, 'alfin'), 'l1'), alfin: { at: 'out1', pace: 0.4 } }, hint: 'drift', do: [go(['out1', 'out2', 'back'], { r: 14 })] },
    flashers: { at: 'back', face: 'flock', cast: crew(NINE), setup: c => { for (let i = 0; i < 10; i++) { const b = actor(c, 'fl' + i, 'flasher', madd(c.at('flock'), c.r.dir(), 20), { wander: 30 }); b.brain.home = [...c.at('flock')]; } },
      do: [go('flock', { r: 25 }), look('holes', 'Bored wood', { r: 14, dur: 2 }),
        fight([[['mite', 4, 'holes', { spread: 12 }]], [['mite', 5, 'holes', { spread: 16 }]]], { goal: 'Drive back the borer swarm', overlap: 1, begin: c => arm(c, 'espear') })] },
    shells: { at: 'flock', face: 'shells', cast: crew(NINE, null, { fight: 'espear' }), do: [go('shells', { r: 25 }), fight([['shell', 2, 's1'], ['shell', 2, 's2'], ['shell', 2, 's3']])] },
    fungus: { at: 'shells', face: 'fans', cast: crew(NINE, 'fans'), do: [go('fans', { r: 20 }), get('fungus', ['f0', 'f1', 'f2', 'f3'], { label: 'Fan fungus' })] },
    burn: { at: 'fans', face: 'mark', kit: ['torch', 'harpoon'], cast: crew(NINE, 'mark'), do: [go('mark', { r: 25 }), shoot('hair', ['h1', 'h2', 'h3', 'h4'], { hp: 40, r: 4, only: 'torch', label: "Old-man's-hair" })] },
  },
  // 5 Memories
  { base: { ...KENDY, kit: [] },
    signal: { do: [look('carm', 'Main drive', { r: 60, dur: 4, kind: 'flame', move: (c, b, t) => onRing(3.0 + Math.min(t, 30) * 0.04) })] },
    arrive: { env: 'memory', fx: { memory: 1 }, do: [look('t3', 'T3', { r: 80, dur: 2, kind: 'star' }), look('voy', 'Unseen companion', { r: 100, dur: 2.5 })] },
    ring: { env: 'memory', fx: { memory: 1 }, kit: ['maser'], do: [shoot('signal', ['grove', 'ponds', 'gold'], { hp: 80, r: 60, label: 'Spectrum' })] },
    survey: { place: 'survey', as: 'quinn', frame: 'carm', kit: [], music: 'wonder', fx: { memory: 1 }, hint: 'roll', do: [go(['a', 'b', 'c', 'd', 'e'], { r: 30 })] },
    gap: { do: [look(['gap1', 'gap2', 'gap3', 'gap4'], 'Corrupted record', { r: 70, dur: 1.2 })] },
  },
  // 6 Middle Ground
  { base: { place: 'median', as: 'gavving', frame: 'flier', kit: HUNT, music: 'tuft' },
    tend: { as: 'minya', kit: ['fire', 'bow'], cast: crew('sal smitta'), do: [shoot('hair', ['h1', 'h2', 'h3', 'h4'], { hp: 50, r: 4, label: "Old-man's-hair" })] },
    triune: { as: 'minya', kit: ['fire', 'bow'], music: 'battle', cast: crew('sal smitta', null, { fight: 'earrow' }),
      setup: c => { c.s.kid = c.foe('trikid', c.at('tri'), { x: { wander: 40, noTarget: true, invuln: true, noMark: true, floor: 0.9 } }); },
      do: [fight([[['triune', 1, 'tri', { floor: 0.4, boss: true, hp: 700 }]], [['triune', 2, 'triFight', { floor: 0.4, hp: 450 }]]])], won: c => { c.s.kid.ai = 'flee'; c.s.kid.team = 9; } },
    drift: { at: 'low', face: 'd1', cast: crew(NINE), do: [go('d1', { r: 14 }),
        fight([[['musrum', 3, offBark(0.4, 30, 70), { spread: 25, hp: 50 }]], [['shell', 3, offBark(-0.3, 40, 12), { spread: 10 }], ['musrum', 2, offBark(0.2, 50, 80), { spread: 20, hp: 50 }]]], { goal: 'Hunt for the expedition', overlap: 1, begin: c => arm(c, 'espear', 3) }),
        go(['d2', 'mark'], { r: 14, goal: 'Drift up toward the median', begin: c => arm(c, '') })] },
    jiovan: { at: 'mark', face: 'camp', music: 'calm', cast: { ...crew(without(NINE, 'jiovan'), 'fire'), jiovan: { at: 'fire', off: [5, 2, 4] } },
      do: [go('camp', { r: 16 }), get('kindling', 'camp', { spread: 30, count: 3, label: 'Dry fungus', goal: 'Gather dry fungus for the fire' }), use('mark', 'fire', 'Feed the fire', { hold: 1.2, goal: 'Feed the fire' })] },
    vote: { at: 'camp', face: 'fire', music: 'calm', cast: crew(NINE, 'fire'), do: [talk(), use('vote', c => [c.rel(-6, 0, 10), c.rel(6, 0, 10)], '', { pick: true, labels: ['Vote to go on', 'Vote to go home'], goal: 'Cast your vote', reach: 4 })] },
    doubt: { as: 'minya', at: 'above', face: 'hand', music: 'tense', cast: { smitta: { at: 'above' }, sal: { at: 's1' } }, do: [talk()] },
  },
  // 7 The Checker's Hand
  { base: { place: 'median', as: 'gavving', frame: 'flier', kit: HUNT, music: 'battle' },
    stalk: { as: 'minya', at: 'above', face: 's1', kit: ['bow'], music: 'tense', cast: { ...crew('sal smitta thanya denisse'), ...crew('clave jiovan merril', 'hand', { lookAt: [0, 0, -100] }) }, do: [go(['s1', 's2', 's3'], { r: 10 })] },
    chop: { at: 'hand', face: 'k4', music: 'tense', cast: crew(NINE, 'hand'), do: [use('carve', ['k1', 'k2', 'k3', 'k4'], 'Cut the fungus', { hold: 0.9, snd: 'chop' })], won: c => { c.fx.fire = c.at('blaze'); } },
    battle: { at: 'stand', face: 'raid', cast: crew(without(NINE, 'jiovan'), null, { fight: 'espear' }), fx: { fire: 'blaze' },
      do: [fight([[['triunesq', 3, 'raid']], [['smitta', 1, 'raid', { look: 'smitta', boss: true }], ['triunesq', 2, 'raid']], [['sal', 1, 'battle', { look: 'sal', boss: true }], ['triunesq', 2, 'raid']]])] },
    quake: { at: 'battle', face: 'hand', cast: crew(without(NINE, 'jiovan'), null, { fight: 'espear' }), fx: { fire: 'blaze', quake: 1 },
      do: [hold(18, { at: 'hand', r: 60, label: 'Hold your ground', spawn: [['triunesq', 2, 'raid']] }), fight([['triunesq', 1, 'battle', { look: 'minya', name: 'Minya', hp: 200, floor: 0.3, boss: true }]], { goal: 'Duel the last warrior', stay: true })] },
    jump: { at: 'hand', face: 'meat', cast: crew(without(NINE, 'jiovan', 'glory'), 'hand'), fx: { fire: 'blaze', quake: 1.5 }, linger: 9,
      do: [get('meat', 'meat', { label: 'Supplies' }), act(c => { for (const k in c.cast) { const b = c.cast[k]; b.follow = 0; b.dest = madd(c.at('out'), c.r.dir(), 30); b.speed = 35; } }), { t: 'away', from: [0, 0, -100], d: 300, dir: [0, 0, 1], label: 'Get clear of the tree', goal: 'Get clear of the tree' }],
      won: c => {
        c.fx.split = 0.001; c.fx.quake = 0; fx(c, 'split'); Object.assign(c.me, { ghost: true, kit: [], ammo: [], wi: 0, ballistic: true, noJet: true, noLine: true, line: null });
        for (const b of c.sim.bodies) if (b.lore) c.sim.remove(b);
        const out = norm([c.me.p[0], 0, c.me.p[2] + 100]); c.s.out = out;
        let i = 0;
        for (const k in c.cast) { const b = c.cast[k]; Object.assign(b, { follow: 0, dest: null, wander: 0, ghost: true, fixed: true, gaze: [0, 0, -100], lookAt: [0, 0, -100], pose: i % 3 === 2 ? 'flail' : 'float', berth: [[-9, -5, 16], [11, -3, 20], [-17, 2, 28], [6, -8, 24], [19, 4, 34], [-5, 6, 38], [-22, -8, 40]][i % 7] }); i++; }
      },
      after: (c, dt) => {
        c.fx.split += dt; const me = c.me, out = c.s.out, far = dist(me.p, [0, 0, -100]);
        // the blast carries everyone outward, far enough to see both halves go
        acc(me.v, sub(scale(out, Math.max(12, Math.min(90, (850 - far) * 0.4))), me.v), Math.min(1, dt * 1.5));
        qtoward(me.q, qlook(sub([0, 0, -100], me.p)), 2.2 * dt);
        const q = qlook(scale(out, -1));
        for (const k in c.cast) { const b = c.cast[k]; if (!b.berth) continue; const to = add(me.p, qrot(q, [b.berth[0], b.berth[1] + Math.sin(c.fx.split + b.id) * 1.5, -b.berth[2]])), d = sub(to, b.p), l = len(d);
          acc(b.p, add(me.v, scale(d, Math.min(1.5, 80 / (l + 1)))), dt); b.v = [0, 0, 0]; qtoward(b.q, qlook(sub([0, 0, -100], b.p)), 2 * dt); }
      } },
  },
  // 8 Quinn Tribe
  { base: { place: 'drift', as: 'gavving', frame: 'flier', kit: HUNT, music: 'tense' },
    escape: { hint: 'jet', also: ['mite'], do: [go(['g1', 'g2', 'g3', 'g4'], { r: 18 })],
      tick: (c, dt) => { if ((c.s.d = (c.s.d || 0) - dt) <= 0 && c.state === 'play') { c.s.d = 1.6; c.foe('debris', c.rel(c.r.range(-40, 40), c.r.range(-30, 30), 120), { x: { noMark: true } });
        if (c.sim.bodies.filter(b => b.kind === 'mite').length < 3) c.foe('mite', c.rel(c.r.range(-30, 30), c.r.range(-20, 20), 70), { x: { dmgMul: 0.6 } }); } } },
    reach: { as: 'grad', at: 'g4', face: 'clave', cast: { clave: { at: 'clave', exact: true, pose: 'limp' }, alfin: { at: 'g3', exact: true } },
      do: [until((c, t, dt) => { t.v = (t.v || 0) + (len(c.me.v) < 6 && t.time > 1.5 ? dt / 1.5 : 0); if (t.time < 1.5) c.me.in.roll += 3 * dt; c.meter = { label: 'Stop spinning: let go and steady yourself', v: Math.min(1, t.v) }; return t.v >= 1; }, { goal: 'Steady your spin' }),
        go('clave', { r: 10, goal: 'Jet over to Clave' })] },
    explain: { as: 'grad', at: [110, -38, -190], face: 'clave', music: 'sorrow', cast: { clave: { at: 'clave' }, alfin: { at: 'clave' } }, do: [talk()] },
    gather: { as: 'grad', at: 'clave', face: 'j1', music: 'sorrow', cast: { clave: { at: 'clave' }, alfin: { at: 'clave' }, jayan: { at: 'j1', exact: true, pose: 'flail' }, jinny: { at: 'j2', exact: true, pose: 'flail' }, merril: { at: 'j3', exact: true } }, do: [grab(['jayan', 'jinny', 'merril'], 'Pull in')] },
    minya: { at: 'meat', face: 'meet', music: 'tense', cast: { minya: { at: 'meet', exact: true } }, do: [go(c => mix3(c.at('meat'), c.at('meet'), 0.8), { r: 8 }), talk(), get('sword', c => c.rel(0, -1, 6), { label: "Minya's sword", goal: 'Accept her sword' })] },
    recruit: { at: 'meat', face: 'clave', music: 'sorrow', cast: { minya: {}, ...crew(SEVEN, 'clave') }, do: [go('clave', { r: 14 })] },
  },
  // 9 The Raft
  { base: { place: 'raft', as: 'gavving', frame: 'flier', kit: ['bow'], music: 'sorrow' },
    parley: { cast: huddle(EIGHT, 'camp'), do: [talk()] },
    shoot: { as: 'clave', frame: 'raft', at: 'start', face: 'bark', cast: huddle(without(EIGHT, 'clave') + ' gavving', 'camp'),
      setup: c => actor(c, 'bark', 'raft', 'bark', { r: 6, fixed: true, name: 'Sheet of bark' }),
      do: [wait(6), shoot('target', 'bark', { hp: 80, r: 7, label: 'Sheet of bark' }), { t: 'hook', who: 'bark', label: 'Haul in the bark', dur: 4, hint: 'hook', goal: 'Hook the bark and haul it in', stay: true }],
      tick: (c, dt) => { const b = c.s.bark; if (b.held > 0) b.p = mix3(c.at('bark'), c.at('bark2'), smooth(b.held / 4)); } },
    raft: { cast: huddle(EIGHT, 'raft'), setup: c => actor(c, 'bark', 'raft', 'bark2', { r: 6, fixed: true }), do: [go('raft', { r: 8 }), use('knot', ['r1', 'r2', 'r3'], 'Make fast', { hold: 0.8, reach: 3 })] },
    watch: { env: 'night', at: 'raft', face: 'watch', cast: { ...huddle(SEVEN, 'raft'), minya: { at: 'watch', exact: true } }, setup: c => actor(c, 'bark', 'raft', 'bark2', { r: 6, fixed: true }), do: [go('watch', { r: 9 }), talk()] },
    shadow: { env: 'night', as: 'grad', at: 'raft', face: 'moby', music: 'tense', cast: huddle(without(EIGHT, 'grad') + ' gavving', 'raft'), setup: c => { actor(c, 'bark', 'raft', 'bark2', { r: 6, fixed: true }); actor(c, 'moby', 'moby', 'moby', { to: 'moby2', speed: 10 }); }, do: [watch('moby', 'Something vast', { dur: 3 })] },
  },
  // 10 The Moby
  { base: { place: 'moby', as: 'gavving', frame: 'flier', kit: ['bow', 'harpoon'], music: 'battle' },
    record: { place: 'raft', at: [27, 16, -32], face: 'raft', music: 'sorrow', cast: huddle(EIGHT, 'raft'), setup: c => actor(c, 'bark', 'raft', 'bark2', { r: 6, fixed: true }), do: [talk()] },
    read: { place: 'raft', as: 'grad', at: 'raft', face: 'moby2', kit: [], music: 'tense', cast: huddle(without(EIGHT, 'grad') + ' gavving', 'raft'), setup: c => { actor(c, 'bark', 'raft', 'bark2', { r: 6, fixed: true }); actor(c, 'moby', 'moby', 'moby2', { wander: 30 }); },
      do: [use('cassette', c => [c.rel(-5, 1, 8), c.rel(-2, 3, 9), c.rel(2, 3, 9), c.rel(5, 1, 8)], '', { labels: ['Medicine', 'Life forms', 'Cosmology', 'Old records'], reach: 2.5, need: 4, each: (c, b) => { if (b.idx === 1) c.ev('note', { text: 'Life forms: moby' }); } })] },
    provoke: { cast: crew(EIGHT, null, { fight: 'earrow' }), do: [fight([['moby', 1, 'moby', { hp: 1800, floor: 0.5, x: { noCharge: true, keepAt: 90 } }]], { stay: true })],
      won: c => { const m = c.boss; m.ai = 'idle'; m.passive = true; m.team = 9; } },
    hook: { cast: crew(EIGHT, null, { fight: 'earrow' }), setup: c => { const m = actor(c, 'moby', 'moby', [-60, 20, -110], { wander: 40, speed: 10 }); m.r = 16; },
      do: [{ t: 'hook', who: 'moby', label: "Harpoon the moby's tail", dur: 1, stay: true, hint: 'hook' }, fight([[['mobyhand', 2, null, { R: 50 }]], [['mobyhand', 3, null, { R: 50 }]], [['mobyhand', 3, null, { R: 50 }]]], { goal: 'Cut away the harpoon fingers', begin: c => { c.tether = { b: c.s.moby, L: 110 }; } })],
      tick: (c, dt) => { if (c.tether) { const sp = len(c.me.v); if (sp > 30) c.me.v = scale(c.me.v, 30 / sp); } },
      won: c => { c.s.moby.wander = 0; c.d.tick = null; tow(c, ['m1', 'm2'], 40); }, after: towing },
    ride: { music: 'wonder', freeJet: true, cast: crew(EIGHT), setup: c => { actor(c, 'moby', 'moby', [85, 10, -30], { face: 'm1' }); tow(c, ['m1', 'm2', 'm3', 'm4', 'm5'], 38); }, tick: towing,
      do: [get('mote', ahead(10, 150, 18), { need: 6, r: 10, max: 50, label: 'Slipstream', goal: 'Ride the slipstream behind the moby' })] },
    cloud: { place: 'storm', music: 'wonder', freeJet: true, fx: { storm: 1 }, cast: crew(EIGHT), setup: c => { actor(c, 'moby', 'moby', [70, 0, 0], { face: 'a' }); tow(c, ['a', 'b', 'c', 'd'], 40); }, tick: towing,
      do: [get('drop', ahead(14, 90, 16), { need: 8, r: 10, max: 45, label: 'Water' })] },
    cut: { place: 'storm', at: 'c', face: 'd', freeJet: true, fx: { storm: 1 }, cast: crew(EIGHT), setup: c => { actor(c, 'moby', 'moby', [1570, -70, 35], { face: 'd' }); tow(c, ['d', 'e', [3000, -200, 0]], 40); }, tick: (c, dt) => { if (c.tether) towing(c, dt); else glide(c.s.moby, [4000, 0, 0], 60, dt); },
      do: [wait(3), work('Saw through the line', 8, { then: c => { c.tether = null; fx(c, 'snap'); } })] },
  },
  // 11 The Cotton-Candy Jungle
  { base: { place: 'jungle', as: 'gavving', frame: 'flier', kit: HUNT, music: 'battle' },
    carm: { as: 'lawri', frame: 'gunner', kit: [], music: 'tense', fx: { heat: 1 }, all: true, setup: c => { for (const k of ['h1', 'h2', 'h3', 'h4']) actor(c, k, 'carther', k, { look: 'carther', fixed: true, r: 6 }); },
      do: [ride(['start', 'c1', 'c2', 'c3'], 40, { look: [0, -30, 0], turn: 0.3 }), watch(['h1', 'h2', 'h3', 'h4'], 'Heat trace', { dur: 0.8, cone: 8, goal: 'Mark the heat traces under the leaves' })] },
    raid: { as: 'lawri', frame: 'gunner', kit: undefined, at: 'c3', face: 'look', fx: { heat: 1 }, all: true, setup: c => skirmishers(c, 10, [-50, 80, -50], 90),
      do: [ride(['c3', 'c4', 'c5', 'c1'], 40), fight([[['carther', 3, null, { R: 60, mount: 'pod', look: 'carther' }]], [['carther', 4, null, { R: 60, mount: 'pod', look: 'carther' }]], [['carther', 4, null, { R: 60, mount: 'pod', look: 'carther' }]]], { max: 60, overlap: 1, goal: 'Drive off the Carther riders' })] },
    fall: { at: 'sky', face: 'crash', frame: 'raft', cast: crew(EIGHT), music: 'tense', setup: c => { actor(c, 'bark', 'raft', 'sky', { r: 6, fixed: true }); actor(c, 'carm', 'carm', [-200, 200, 0], { wander: 120, speed: 30 }); skirmishers(c, 6, [-200, 150, 0], 70); },
      tick: c => { const b = c.s.bark, f = norm(sub(c.at('crash'), c.me.p)); b.q = qlook([f[0], f[1] * 0.6, f[2]]); b.p = add(c.me.p, qrot(b.q, [0, -2.6, -1.5])); }, do: [ride(['sky', 'f1', 'f2', 'crash'], 32, { look: 'crash', turn: 0.4, harry: [['salmon', 2, before(80), { spread: 25 }]], harryAfter: 9, harryEvery: 5, harryCap: 4, harryMax: 8 })] },
    birds: { at: 'crash', face: 'hide', cast: crew(without(EIGHT, 'clave'), null, { fight: 'espear' }), do: [fight([[['salmon', 3, null, { R: 60 }]], [['salmon', 4, null, { R: 60 }]]])] },
    clave: { at: 'crash', face: 'clave', music: 'tense', cast: { ...crew(without(EIGHT, 'clave')), clave: { at: 'clave', exact: true, pose: 'limp' } }, do: [meet('clave', 'Hold Clave still', { hold: 2.5 })] },
    hide: { at: 'crash', face: 'plug', music: 'tense', cast: crew(without(EIGHT, 'grad', 'jayan')),
      do: [get('foliage', 'hide', { spread: 20, count: 3, label: 'Covering fronds', goal: 'Gather fronds to hide the raft' }), shoot('plug', 'plug', { hp: 150, r: 5, label: 'Plug bush', goal: 'Cut open the plug bush' })] },
  },
  // 12 The Copsik Runners
  { base: { place: 'tunnels', as: 'grad', frame: 'climber', kit: [], music: 'jungle' },
    captive: { at: 'guest', face: 'kara', cast: { kara: { at: 'kara', exact: true }, ...crew('lizeth debby ilsa', 'court') }, do: [talk()] },
    eat: { at: 'guest', face: 'kara', cast: { kara: { at: 'kara', exact: true }, ...crew('lizeth debby ilsa', 'court') }, do: [get('bird', 'meal', { label: 'Salmon bird' })] },
    word: { at: 'guest', face: 'kara', cast: { kara: { at: 'kara', exact: true }, ...crew('lizeth debby ilsa', 'court') },
      do: [use('reader', c => c.rel(0, -0.5, 3), 'Search the cassettes', { hold: 1.5 }), use('brazier', [[-10, -4, -70], [10, 4, -72], [0, 8, -64]], 'Plan a decoy fire', { goal: 'Mark places for decoy fires', reach: 5 })] },
    follow: { as: 'gavving', kit: HUNT, music: 'tense', cast: { ...crew('merril minya alfin jinny'), jayan: { at: 'spy', exact: true } }, fx: { guide: ['start', 't1', 't2', 't3', 'spy'] },
      do: [go(['t1', 't2', 'spy'], { r: 5 })] },
    ambush: { as: 'gavving', at: 'ambush', face: 't2', kit: HUNT, music: 'battle', cast: crew('merril minya alfin jinny jayan', null, { fight: 'espear' }),
      setup: c => { c.s.silver = c.foe('silver', 't2', { look: 'silver', x: { invuln: true, noCharge: true, keepAt: 12, dmgMul: 0.3 } }); c.boss = c.s.silver; },
      do: [hold(16, { label: 'Resist', spawn: [['navy', 1, 't2', { look: 'navy' }]], cap: 2 })], won: c => { c.fx.drowsy = 0.01; }, after: (c, dt) => { c.fx.drowsy = Math.min(1, c.fx.drowsy + dt * 0.25); } },
  },
  // 13 The Scientist's Apprentice
  { base: { place: 'london', as: 'gavving', frame: 'bound', kit: [], music: 'london' },
    net: { cast: crew('minya grad guard', null), fx: { net: 1 }, setup: c => { actor(c, 'carm', 'carm', 'start', { fixed: true }); for (const k in c.cast) c.cast[k].ghost = true; },
      tick: c => carryOn(c), do: [ride(['start', 'a1'], 40, { look: 'dock', turn: 0.3 }), talk()] },
    talk: { at: 'a1', face: 'dock', cast: crew('minya grad guard'), fx: { net: 1 }, setup: c => { actor(c, 'carm', 'carm', 'a1', { fixed: true }); for (const k in c.cast) c.cast[k].ghost = true; },
      tick: c => carryOn(c), all: true, do: [ride(['a1', 'a2'], 30, { look: [0, 600, -120], turn: 0.3 }), look([0, 1500, -120], 'London Tree', { r: 150, dur: 2 })] },
    dock: { at: 'dock2', face: [238, -37, -116], cast: { lawri: { at: [239, -37.5, -116], exact: true }, grad: { at: [236, -37.5, -114], exact: true }, minya: { at: [242, -37.5, -118], exact: true }, guard: { at: [244, -37.5, -121], exact: true } },
      setup: c => actor(c, 'carm', 'carm', [222, -34.5, -112], { fixed: true, face: [222, -33, -200] }), do: [talk()], won: c => { fx(c, 'shake', { amp: 1 }); c.fx.drowsy = 0.01; }, after: (c, dt) => { c.fx.drowsy = Math.min(1, c.fx.drowsy + dt * 0.3); } },
    aboard: cabin('grad', 'pilot lawri', { fx: { view: 'day' }, do: [use('btnBlue', 'c1', 'Blue: motion', { reach: 2.5 }), use('btnYellow', 'c2', 'Yellow: doors', { reach: 2.5 }), use('reader', 'c4', 'Read the entry on Gold', { reach: 2.5, hold: 1.5 })] }, 1),
    citadel: { place: 'citadel', as: 'grad', frame: 'gunner', kit: [], at: 'arc1', face: 'arc2', music: 'wonder', do: [ride(['arc1', 'arc2', 'arc3', 'arc4'], 34, { look: [0, 0, 40], turn: 0.5 })] },
  },
  // 14 Treemouth and Citadel
  { base: { place: 'lower', as: 'minya', frame: 'climber', kit: [], music: 'london' },
    klance: { place: 'citadel', as: 'grad', at: 'dock', face: 'lab', cast: { klance: { at: 'lab', exact: true }, lawri: { at: [-8, -7.5, 38], exact: true }, pilot: { at: 'dock' } }, do: [go('lab', { r: 7 }), talk()] },
    examine: { at: 'start', face: 'gate', cast: { dloris: { at: 'gate', exact: true }, ...crew('jinny jayan ilsa', 't1') }, do: [go('gate', { r: 7 }), talk()], won: c => { for (const k of ['jayan', 'ilsa']) c.cast[k].dest = c.at('exam'); } },
    heln: { at: 'gate', face: 'mess', cast: { heln: { at: 'mess2', exact: true, look: 'red1' }, jinny: { look: 'red2' } }, do: [go('mess', { r: 5 }), get('meal', c => add(c.at('mess2'), [-2, 0, 1]), { label: 'Stew' })] },
    dine: { place: 'citadel', as: 'grad', at: 'dock', face: 'table', env: 'dusk', cast: { klance: { at: 'table', off: [3, 0, 2] }, lawri: { at: 'table', off: [-3, 0, 2] } }, do: [go('table', { r: 6 }), talk()] },
  },
  // 15 London Tree
  { base: { place: 'lower', as: 'minya', frame: 'climber', kit: [], music: 'london' },
    pedal: { place: 'london', as: 'gavving', frame: 'bound', at: 'winch', face: 'winchLook', cast: { horse: { at: [215, -37.0, -125.7], exact: true, fixed: true, pose: 'pedal', look: 'red3', lookAt: [215, -37.0, -140] }, guard: { at: [210.5, -37.3, -124.5], exact: true } }, do: [work('Pedal', 14)] },
    pump: { place: 'citadel', as: 'grad', at: 'pump', face: 'res', env: 'dusk', cast: { lawri: { at: 'pump' } }, setup: c => actor(c, 'carm', 'carm', 'dock', { fixed: true }),
      do: [work('Pump water', 12), look('ghost', 'The Blue Ghost', { r: 120, dur: 2, goal: 'Look for the Blue Ghost' })] },
    storm: cabin('grad', 'klance', { fx: { view: 'day' }, do: [use('btnGreen', 'c3', 'Read outside pressure', { reach: 2.5, hold: 1.5 }), use('btnBlue', 'c1', 'Check fuel', { reach: 2.5 }), use('btnRed', 'c5', 'The red control', { reach: 2.5, each: c => c.ev('note', { text: 'Red stays untouched. For now.' }) })] }),
    karal: { at: 't2', face: 'f1', cast: { karal: { at: 'f3', exact: true } }, do: [get('crop', ['f1', 'f2', 'f4'], { label: 'Weeds', goal: 'Pull weeds in the crop rows' }), meet('karal', 'Speak with Karal', { goal: 'Speak with Karal' })] },
    jinny: { place: 'london', frame: 'flier', at: 'edge', face: 'leap', music: 'tense', freeJet: true, cast: { jinny: { at: 'leap', exact: true, pose: 'flail', look: 'red2' }, dloris: {} },
      tick: (c, dt) => { const j = c.cast.jinny; if (j && !j.follow && c.bt < 40) { j.dest = null; acc(j.p, [-3, -2, 6], dt); } },
      do: [grab('jinny', 'Catch Jinny', { hint: 'hook' }), go('edge', { r: 14, goal: 'Bring Jinny back' })] },
  },
  // 16 Rumblings of Mutiny
  { base: { place: 'jungle', as: 'clave', frame: 'flier', kit: [], music: 'jungle' },
    barracks: { place: 'lower', as: 'gavving', frame: 'climber', at: 'b2', face: 'b1', env: 'nightIn', music: 'tense', cast: { alfin: { at: 'b1', exact: true, look: 'red4' }, horse: { at: [-44, 12, 53], exact: true, look: 'red3' } }, do: [talk()] },
    heal: { at: 'muster', face: 'flower', kit: ['harpoon', 'bow'], cast: { merril: { at: 'muster' } }, do: [go(c => [c.rel(40, 20, 60), c.rel(-40, 40, 120)], { r: 12, goal: 'Test your healed leg' }),
        fight([[['salmon', 3, null, { R: 60 }]], [['salmon', 4, null, { R: 60 }]]], { goal: 'Hunt salmon birds with Merril', overlap: 1, begin: c => arm(c, 'espear') }),
        meet('merril', 'Hear Merril out', { goal: 'Hear Merril out', begin: c => arm(c, '') })] },
    fires: { at: 'muster', face: 'fire1', cast: { kara: {} }, do: [use('brazier', ['fire1', 'fire2', 'fire3', 'fire4'], 'Fan the fire', { hold: 1, stay: true, s: 3 })] },
    heart: { place: 'tunnels', frame: 'climber', at: 'court', face: 't4', cast: { kara: { at: 'h1' } }, do: [go(['t4', 'h1'], { r: 6 }), look('heart', 'The jungle heart', { r: 8, dur: 2.5 })] },
    plot: { place: 'lower', as: 'grad', frame: 'climber', at: 'hall', face: 'ex', music: 'tense', cast: { minya: { at: 'ex', exact: true, look: 'red1' }, jinny: { at: 'ex2', exact: true, look: 'red2' }, dloris: { at: [30, 0, 7], exact: true } }, do: [go('ex2', { r: 5 }), talk()] },
  },
  // 17 When Birnam Wood
  { base: { place: 'jungle', as: 'clave', frame: 'rider', kit: WAR, music: 'war' },
    bloom: { frame: 'flier', kit: [], at: 'muster', face: 'flower', cast: { kara: { at: 'muster' } }, fx: { bloom: 0 }, tick: (c, dt) => { c.fx.bloom = Math.min(1, c.fx.bloom + dt / 12); }, do: [look('flower', 'The silver flower', { r: 80, dur: 4 })], won: c => { c.fx.plume = 1; fx(c, 'shake', { amp: 0.6 }); } },
    muster: { frame: 'flier', kit: [], at: 'muster', face: 'hide', cast: { merril: { at: 'hide', exact: true } }, do: [meet('merril', 'Fetch Merril'), act(c => { c.cast.merril.follow = c.me.id; }), get('pack', 'muster', { spread: 30, count: 3, label: 'Bolts and crossbow', goal: 'Arm yourself' })] },
    elevator: { place: 'citadel', as: 'grad', frame: 'bound', kit: [], at: 'lift', face: [500, 200, 1800], music: 'tense', cast: { ordon: { at: 'lift', exact: true, fixed: true, ghost: true } },
      setup: c => actor(c, 'car', 'liftcar', 'lift', { fixed: true }), tick: c => { c.s.car.p = add(c.me.p, [0, -2.5, 0]); c.cast.ordon.p = add(c.me.p, [-0.9, -0.6, 1.9]); },
      all: true, do: [ride(['lift', 'lift2'], 26), look([500, 200, 1800], 'The jungle', { r: 200, dur: 2 })] },
    launch: { at: 'muster', face: 'launch', cast: crew('merril anthon debby', null, { mount: 'pod' }), fx: { plume: 1, flock: 1 }, freeJet: true,
      do: [go(['launch', [300, 400, -500], [380, 520, -620]], { r: 25 })] },
    push: cabin('grad', 'lawri', { fx: { view: 'day', quake: 0.3 }, music: 'tense', do: [talk()] }, 1),
    stop: cabin('grad', '', { fx: { view: 'day', quake: 0.5 }, cast: { lawri: { at: 's1', exact: true, pose: 'limp', fixed: true } }, do: [use('btnBlue', 'c1', 'Cut the main drive', { reach: 2.5, hold: 1.5, each: c => { c.fx.quake = 0; } }), use('btnYellow', 'c2', 'Seal the airlock', { reach: 2.5 })] }),
  },
  // 18 The War of London Tree
  { base: { place: 'citadel', as: 'clave', frame: 'rider', kit: WAR, music: 'war' },
    approach: { at: 'approach', face: 'front', speed: 26, cast: crew('merril anthon debby', null, { fight: 'ebolt', mount: 'pod' }), setup: c => { skirmishers(c, 8, [0, 30, 150], 100); actor(c, 'carm', 'carm', 'dock', { fixed: true }); },
      do: [go(['a1', 'a2'], { r: 22 }), fight([[['navy', 4, 'front', { look: 'navy', mount: 'pod' }]], [['navy', 4, 'below', { look: 'navy', mount: 'pod' }], ['navysnipe', 1, 'above', { look: 'navy' }]], [['navy', 3, 'front', { look: 'navy', mount: 'pod' }], ['navyheavy', 1, 'front', { look: 'navy' }]]], { goal: 'Break through the Navy line' })] },
    cable: { at: 'front', face: 'cab', cast: crew('merril', null, { fight: 'ebolt', mount: 'pod' }), setup: c => { skirmishers(c, 6, [0, 30, 150], 100); actor(c, 'carm', 'carm', 'dock', { fixed: true }); c.foe('silver', 'above', { look: 'silver', x: { invuln: true, noCharge: true, dmgMul: 0.6, noMark: true } }); },
      do: [shoot('cable', ['cab', 'cab2'], { hp: 200, r: 4, label: 'Elevator cable', harry: [NAVY(2, [50, -90, 50], { spread: 20 }), NAVY(2, [50, 100, 50], { spread: 20 })], harryAfter: 2, harryEvery: 7, harryCap: 3, harryMax: 6 })] },
    defend: { as: 'grad', frame: 'gunner', kit: undefined, at: [8, 14, 60], face: 'front', fx: { heat: 1 }, setup: c => { c.me.hp = c.me.max = 700; },
      do: [fight([[['navy', 4, 'front', { look: 'navy', mount: 'pod', spread: 30 }]], [['navy', 3, 'a2', { look: 'navy', mount: 'pod' }], ['navyheavy', 1, 'front', { look: 'navy' }]], [['navy', 4, 'front', { look: 'navy', mount: 'pod', spread: 40 }], ['navysnipe', 2, 'a2', { look: 'navy' }]]], { overlap: 1, open: [0, 20, 70] })] },
    wheel: { place: 'london', as: 'gavving', frame: 'bound', kit: [], at: 'winch', face: [214.6, -35.8, -127.5], cast: { alfin: { at: [215, -37.0, -125.7], exact: true, fixed: true, look: 'red4', pose: 'pedal', lookAt: [215, -37.0, -140] }, horse: { at: [212.8, -37.0, -125.7], exact: true, fixed: true, look: 'red3', pose: 'pedal', lookAt: [212.8, -37.0, -140] }, patry: { at: [210.5, -37.3, -124.5], exact: true } },
      setup: c => actor(c, 'car', 'liftcar', 'fallFrom', { fixed: true, r: 8 }), tick: (c, dt) => { const b = c.s.car; c.s.u = ((c.s.u || 0) + dt / 14) % (c.state === 'play' ? 1 : 2); b.p = mix3(c.at('fallFrom'), c.at('fallTo'), Math.min(1, c.s.u * c.s.u)); },
      do: [work('Pedal', 8), watch('car', 'Falling car', { dur: 1.5, cone: 12, goal: 'Spot the falling elevator car' })] },
    captain: cabin('grad', 'lawri anthon debby clave merril', { fx: { view: 'day' }, music: 'tense' }),
    liftoff: { as: 'grad', frame: 'carm', kit: undefined, at: [8, 10, 60], face: 'front', cast: { clave: { at: [40, 20, 110], exact: true }, merril: { at: [-40, 30, 120], exact: true }, debby: { at: 'lab', off: [0, 10, 0] }, anthon: { at: [60, -10, 90], exact: true } },
      setup: c => { c.foe('silver', 'above', { look: 'silver', x: { invuln: true, noCharge: true, dmgMul: 0.5, noMark: true } }); },
      do: [{ t: 'collect', who: ['clave', 'merril', 'debby', 'anthon'], board: true, r: 6, harry: [NAVY(3, 'a2', { spread: 30 })], harryAfter: 3, harryEvery: 8, harryCap: 4, harryMax: 9 }, go('a2', { r: 30, goal: 'Cast off' })] },
  },
  // 19 The Silver Man
  { base: { place: 'london', as: 'grad', frame: 'carm', kit: undefined, music: 'war' },
    laundry: { place: 'lower', as: 'minya', frame: 'climber', kit: [], at: 'w2', face: 'w1', music: 'tense', cast: { karal: { at: [-44, -9, -1], exact: true }, ilsa: { at: 'w1', exact: true, look: 'red5' }, jayan: { at: 'wash', look: 'red2' } },
      do: [talk(), get('sword', [-42, -10, 0], { label: "Officer's sword", goal: 'Take the fallen sword' })] },
    revolt: { place: 'lower', as: 'minya', frame: 'climber', kit: ['bow'], at: 'w2', face: 'hall', cast: { ilsa: { fight: 'earrow', look: 'red5' }, jayan: { fight: 'espear', look: 'red2' }, dloris: { at: [10, -6, -10], exact: true } },
      do: [fight([[['overseer', 2, 'hall', { look: 'overseer' }]], [['overseer', 3, 'hall', { look: 'overseer' }]], [['overseer', 3, 'hall', { look: 'overseer' }]]]), meet('dloris', 'Confront Dloris', { goal: 'Confront Dloris' })] },
    descend: { at: 'high', face: 'mid', freeJet: true, do: [go('mid', { r: 30 }),
        fight([[NAVY(4, offBark(-0.2, -90, 110), { spread: 35 })], [NAVY(4, offBark(-0.3, -110, 120), { spread: 35 }), ['navyheavy', 1, offBark(-0.3, -110, 120), { look: 'navy' }]]], { goal: 'Clear the Navy from your path', overlap: 1, max: 60 }),
        go(['low', 'dock'], { r: 30, goal: 'Fly down to the docks' })] },
    choose: { as: 'gavving', frame: 'flier', kit: ['bow'], at: 'dock2', face: [236, -34, -100], cast: { alfin: { at: [240, -37.5, -110], exact: true, look: 'red4' }, horse: { at: [239, -37.5, -102], exact: true, look: 'red3' } },
      setup: c => actor(c, 'carm', 'carm', [200, -15, -60], { fixed: true }),
      do: [fight([[['navy', 3, 'out', { look: 'navy', mount: 'pod' }]], [['navy', 3, 'out', { look: 'navy', mount: 'pod' }], ['navysnipe', 1, 'out', { look: 'navy' }]]], { goal: 'Hold off the Navy' }), act(c => { c.cast.horse.dest = [200, -15, -60]; }), go([200, -15, -60], { r: 12, goal: 'Run for the CARM' })] },
    search: { at: [200, -15, -60], face: 'mouth2', do: [go(['mouth2', 'mouth', 'under'], { r: 40, harry: [NAVY(3, before(130, 30), { spread: 30 }), ['navyheavy', 1, before(130, 30), { look: 'navy' }]], harryAfter: 3, harryEvery: 6, harryCap: 4, harryMax: 10 })] },
    rescue: { at: 'under', face: 'j1', cast: { jayan: { at: 'j1', exact: true, look: 'red2' }, jinny: { at: 'j2', exact: true, look: 'red2' }, minya: { at: 'j3', exact: true, look: 'red1' }, ilsa: { at: 'j4', exact: true, look: 'red5' } },
      do: [{ t: 'spin', label: 'Roll to throw off the silver man', goal: 'Roll hard to throw off the silver man', hint: 'roll', then: c => fx(c, 'shake', { amp: 0.5 }) },
        { t: 'collect', who: ['jayan', 'jinny', 'minya', 'ilsa'], board: true, r: 8, fall: [0, -1.5, 0], goal: 'Catch the falling', begin: c => { for (let i = 0; i < 4; i++) c.foe('navy', madd(c.at('navy'), c.r.dir(), 30), { look: 'navy', mount: 'pod' }); } },
        fight([[['navy', 4, 'navy', { look: 'navy', mount: 'pod' }], ['navyheavy', 2, 'navy', { look: 'navy' }]], [['navy', 4, 'navy', { look: 'navy', mount: 'pod' }], ['navyheavy', 2, 'navy', { look: 'navy' }]]], { goal: 'Cover the escape', max: 70, overlap: 1 })] },
  },
  // 20 The Position of Scientist's Apprentice
  { base: { place: 'cabin', as: 'grad', frame: 'climber', speed: 5, kit: [], music: 'space', fx: { view: 'space' } },
    burn: cabin('grad', 'lawri minya clave anthon', { fx: { view: 'burn', quake: 1.2 }, music: 'war', do: [work('Hold on', 10)] }),
    adrift: cabin('grad', 'lawri minya clave anthon gavving', { fx: { view: 'space' }, do: [use('btnGreen', 'c3', 'Check the ship', { reach: 2.5 }), look([0, -3, -30], 'The Smoke Ring', { r: 6, dur: 2, goal: 'Look back at the Smoke Ring' })] }),
    mark: cabin('grad', 'lawri clave', { fx: { view: 'space' }, do: [use('btnYellow', 'lockc', 'Open the outer door', { reach: 3 }), wait(1.5), use('btnYellow', 'lockc', 'Open the inner door', { reach: 3, each: c => { c.stageCast({ ...seats('lawri clave'), mark: { at: [0, 0, 8], exact: true, look: 'silver' } }, true); } })] }),
    leak: cabin('grad', 'lawri gavving clave', { fx: { view: 'space' }, music: 'tense', do: [talk(), use('btnYellow', 'c2', 'Chill the cabin', { reach: 2.5, hold: 1.5, each: c => { c.fx.cold = 1; } })] }),
    voice: cabin('grad', 'lawri gavving clave', { fx: { view: 'space', cold: 1 }, do: [use('btnWhite', 'c4', 'Wake the voice', { reach: 2.5 }), talk(), use('btnBlue', 'c1', 'Begin the burn', { reach: 2.5, hold: 1.5 })] }),
  },
  // 21 Go for Gold
  { base: { place: 'cabin', as: 'grad', frame: 'climber', speed: 5, kit: [], music: 'space', fx: { view: 'space', cold: 1 } },
    uplink: { ...KENDY, fx: {}, do: [shoot('lock', [2.6, 3.1, 3.7, 4.2].map((a, i) => onRing(a, 1 + (i % 2 ? 0.06 : -0.06), i % 2 ? 0.08 : -0.06)), { hp: 80, r: 35, label: 'Lock', move: wander(50, 0.6) })] },
    breath: cabin('grad', 'lawri jinny mark merril', { fx: { view: 'space', cold: 1 }, music: 'tense', do: [use('seam', ['l1', 'l2', 'l3'], 'Breathe on the seam', { reach: 3, each: c => c.ev('note', { text: 'The mist hangs still.' }) }), use('seam', 'leak', 'Breathe on the window seam', { reach: 3.5, each: c => fx(c, 'mist', { p: c.at('leak') }) })] }),
    seal: cabin('grad', 'lawri jinny mark merril clave', { fx: { view: 'space', cold: 1 }, music: 'tense', do: [0, 1, 2].flatMap(() => [get('gourd', 'hold', { label: 'Gourd of sludge' }), use('seam', 'leak', 'Pack the crack', { reach: 3.5, hold: 1 })]) }),
    kendy: cabin('grad', 'lawri clave mark merril', { fx: { view: 'space', kendy: 1 }, music: 'kendy' }),
    refuse: cabin('grad', 'lawri clave mark merril', { fx: { view: 'space', kendy: 1 }, music: 'kendy', do: [talk(), use('btnWhite', 'c4', 'Refuse the order', { reach: 2.5, hold: 2 })], after: (c, dt) => { c.fx.kendy = Math.max(0, c.fx.kendy - dt * 0.12); } }),
  },
  // 22 Citizens' Tree
  { base: { place: 'home', as: 'grad', frame: 'carm', kit: [], music: 'home' },
    reentry: { place: 'reentry', as: 'lawri', speed: 70, freeJet: true, music: 'war', fx: { reentry: 1 }, tick: (c, dt) => { acc(c.me.v, [0, 0, -30], dt); }, do: [go(['a', 'b', 'c', 'd', 'e', 'f'], { r: 60 })] },
    arrive: { do: [go('rest', { r: 30 }), talk()] },
    pond: { frame: 'flier', at: [170, 100, 520], face: 'pond', cast: crew('mark lawri merril minya gavving clave'), setup: c => { for (let i = 0; i < 8; i++) actor(c, 'wb' + i, 'waterbird', madd(c.at('pond'), c.r.dir(), 30), { wander: 40 }); },
      do: [get('gourd', ['p1', 'p2', 'p3', 'p4'], { label: 'Fill a squeezegourd' })] },
    decide: { at: 'choose', face: 'optTree', do: [talk(), go('optTree', { r: 25, goal: 'Fly toward the tree' })] },
    land: { at: 'optTree', face: 'land', do: [go('land', { r: 25 }), act(c => { c.fx.landed = true; }), shoot('blaze', ['f1', 'f2', 'f3', 'f4'], { hp: 60, r: 5, label: 'Fire', goal: 'Beat out the fires', begin: c => { c.me.kit = ['jet']; c.me.ammo = [999]; c.me.wi = 0; } })] },
    home: { as: 'gavving', frame: 'flier', at: 'camp', face: 'copter', cast: huddle('minya grad lawri clave anthon merril jayan jinny mark debby ilsa', 'copter'), setup: c => actor(c, 'carm', 'carm', [-385, -16, -85], { fixed: true, face: [-300, -16, -60] }),
      do: [use('copter', [[-422, -11, -44], [-418, -12, -60], [-406, -11, -50]], 'Loose the copter plants', { each: (c, b) => fx(c, 'copters', { p: b.p }) }), talk()] },
    waits: { ...KENDY, kit: [], linger: 3 },
  },
];

function carryOn(c) {
  const b = c.s.carm, d = norm(sub(c.at('dock'), c.me.p));
  b.q = qlook(d); b.p = add(c.me.p, qrot(b.q, [0, -4.2, 0]));
  let i = 0; for (const k in c.cast) { const o = c.cast[k]; o.fixed = true; o.p = add(c.me.p, qrot(b.q, [[-3, 3, 0][i % 3], -0.5, [-3, -2, -6][i % 3]])); i++; }
}

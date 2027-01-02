// Library integrity and runtime behaviour of the animator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { rig, loadAnim, fakeFig } from './harness.mjs';
import { CLIPS, CAST, FACES, HANDS, HAND_PROPS, EMOTIONS } from '../../../games/the-matrix/core/vocab.js';
import { META } from '../../../games/the-matrix/anim/clips.gen.js';
import { CLIP_META, rootAt, rootDelta, playRoot, playPair, pairSpot, eventAt } from '../../../games/the-matrix/anim/meta.js';
import { Pose, Skel, B, NB, BODY, CH } from '../../../games/the-matrix/anim/skeleton.js';
import { qangle } from '../../../games/the-matrix/anim/math.js';
import { HAND_POSES, PROP_GRIP } from '../../../games/the-matrix/anim/hands.js';
import { STYLES, EMO_TALK, styleFor } from '../../../games/the-matrix/anim/style.js';
import { MASKS } from '../../../games/the-matrix/anim/blend.js';
import { TUNE } from '../../../games/the-matrix/anim/tuning.js';
import { createAnim } from '../../../games/the-matrix/anim/index.js';

const A = await loadAnim(), C = A.lib.clips, sk = new Skel();
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const sub = (a, b) => a.map((x, i) => x - b[i]);
const joints = (n, t) => { sk.fk(C[n].sample(t, new Pose())); return Object.fromEntries(BODY.map((b, i) => [b, Array.from(sk.wp.subarray(i * 3, i * 3 + 3))])); };
const maxTurn = (a, b) => { let m = 0; for (let i = 0; i < NB; i++) m = Math.max(m, qangle(a.q, i * 4, b.q, i * 4)); return m; };
const finite = an => an.fin.q.every(Number.isFinite) && an.fin.p.every(Number.isFinite);
const LINE = { who: 'civilian', text: 'Listen to me, there is something you need to understand about this place.', emo: 'determined', int: 0.9, dir: 'test' };
const stairs = Array.from({ length: 8 }, (_, i) => ({ box: [0, 0.09 * (i + 1), 1 + i * 0.35, 3, 0.18 * (i + 1), 0.35] }));
const withRig = async (o, fn) => { const r = await rig(o); try { await fn(r); } finally { r.done(); } };

// ---------------------------------------------------------------- library
test('every vocabulary clip exists and matches its metadata', () => {
  for (const [n, v] of Object.entries(CLIPS)) {
    const m = META[n]; assert.ok(C[n] && m, `missing ${n}`);
    assert.equal(m.loop, v.loop, n); assert.equal(m.hold, v.hold, n);
    assert.deepEqual(m.hits, v.hits, `${n} contact times`);
    if (!v.loop) assert.ok(Math.abs(m.dur - v.dur) < 0.01, `${n} duration`);
  }
  for (const [n, m] of Object.entries(META)) {
    assert.ok(C[n], n); assert.ok(Math.abs(C[n].dur - m.dur) < 0.002, n); assert.equal(C[n].loop, m.loop, n);
    for (const h of m.hits) assert.ok(h > 0 && h < m.dur, n);
    for (const [t] of m.events || []) assert.ok(t >= 0 && t <= m.dur, n);
    if (m.move !== undefined) assert.ok(m.move >= 0 && Number.isFinite(m.move), n);
    if (m.cancel !== undefined) assert.ok(m.cancel >= (m.hits.at(-1) ?? 0) && m.cancel <= m.dur, n);
    if (m.pair) assert.ok(META[m.pair.clip], `${n} pair`);
  }
});

test('clip references, faces, hands and styles resolve', () => {
  for (const c of Object.values(C)) {
    const m = c.m;
    for (const r of [m.start, m.end, m.pair, ...Object.values(m.alt || {})]) if (r) assert.ok(C[r], `${c.name} -> ${r}`);
    if (m.face) assert.ok(FACES.includes(m.face), `${c.name} face ${m.face}`);
    if (m.mask) assert.ok(MASKS[m.mask], c.name);
    if (m.holdAt !== undefined) assert.ok(m.holdAt > 0 && m.holdAt < c.dur, c.name);
  }
  for (const h of HANDS) assert.ok(HAND_POSES[h], h);
  for (const p of HAND_PROPS) assert.ok(HAND_POSES[PROP_GRIP[p]], p);
  for (const e of EMOTIONS) assert.ok(e in EMO_TALK, e);
  for (const [id, d] of Object.entries(CAST)) {
    if (!id.startsWith('civilian')) assert.ok(STYLES[id], id);
    for (const cos of d[3]) { const s = styleFor(id, cos, d[2], 1); for (const k of ['idle', 'walk', 'fight', 'sit']) if (s[k]) assert.ok(C[s[k]], `${id} ${s[k]}`); }
  }
});

test('clips are finite, loops close, and bodies stay above the floor', () => {
  const p = new Pose(), q = new Pose();
  for (const c of Object.values(C)) {
    c.decode();
    assert.ok(c.q.every(Number.isFinite) && c.p.every(Number.isFinite), c.name);
    if (c.loop) { c.frame(0, p); c.frame(c.n - 1, q); assert.ok(maxTurn(p, q) < 0.05 && dist(p.p, q.p) < 0.01, `${c.name} loop seam`); }
    if (c.m.air) continue;
    const floor = c.m.kind === 'lie' ? c.m.seat : 0;
    if (/lie_down|bed_up/.test(c.name)) continue;
    for (let i = 0; i < c.n; i += 2) {
      sk.fk(c.frame(i, p));
      for (let b = 0; b < NB; b++) assert.ok(sk.wp[b * 3 + 1] > floor - 0.1, `${c.name} ${BODY[b]} under the floor at ${(i / c.rate).toFixed(2)}`);
    }
  }
});

test('transitions meet the poses they join', () => {
  for (const c of Object.values(C)) {
    const { start, end, mask } = c.m;
    if (end && !mask) assert.ok(dist(c.frame(c.n - 1).p, C[end].frame(0).p) < 0.1, `${c.name} end`);
    if (start) assert.ok(dist(c.frame(0).p, C[start].frame(0).p) < 0.1, `${c.name} start`);
  }
});

test('sampling interpolates smoothly between frames', () => {
  const c = C.cross, a = c.sample(0.1, new Pose()), b = c.sample(0.1 + 0.25 / c.rate, new Pose()), d = c.sample(0.1 + 0.5 / c.rate, new Pose());
  assert.ok(maxTurn(a, b) > 0 && maxTurn(a, d) > maxTurn(a, b));
});

test('strikes reach forward at contact', () => {
  for (const [n, m] of Object.entries(META)) {
    if (!m.at || !/^(hand|foot)/.test(m.limb)) continue;
    const j = joints(n, m.hits[0]);
    assert.ok(dist(j[m.limb], m.at) < 0.05, `${n} contact point`);
    assert.ok(m.reach > 0.55, `${n} reach ${m.reach}`);
  }
});

test('paired moves make contact at their documented spacing', () => {
  let n = 0;
  for (const [name, m] of Object.entries(META)) {
    if (!m.pair?.clip.endsWith('_v')) continue; n++;
    const a = joints(name, m.hits[0])[m.limb], v = Object.values(joints(m.pair.clip, m.hits[0]));
    const gap = Math.min(...v.map(p => dist(a, [-p[0], p[1], m.pair.dist - p[2]])));
    assert.ok(gap < 0.3, `${name} misses by ${gap.toFixed(2)}`);
  }
  assert.ok(n >= 8);
});

test('gait speeds match the travel of planted feet', () => {
  const p = new Pose();
  for (const c of Object.values(C)) {
    if (!c.m.v) continue;
    const d = c.m.dir || 0, N = 60; let sum = 0, k = 0, prev = null;
    for (let i = 0; i <= N; i++) {
      sk.fk(c.sample((c.dur * i) / N, p));
      const cur = ['toeL', 'toeR'].map((b, s) => [sk.wp[B[b] * 3], sk.wp[B[b] * 3 + 2], p.c[CH.plantL + s]]);
      if (prev) for (let s = 0; s < 2; s++) if (cur[s][2] > 0.9 && prev[s][2] > 0.9) { sum -= ((cur[s][0] - prev[s][0]) * Math.sin(d) + (cur[s][1] - prev[s][1]) * Math.cos(d)) / (c.dur / N); k++; }
      prev = cur;
    }
    assert.ok(k > 5 && Math.abs(sum / k - c.m.v) < c.m.v * 0.1, `${c.name}: ${sum / k} vs ${c.m.v}`);
  }
});

test('assets fit the budget', () => {
  const dir = resolve(import.meta.dirname, '../../../games/the-matrix/assets/anim');
  assert.ok(readdirSync(dir).reduce((s, f) => s + statSync(resolve(dir, f)).size, 0) < 6 * 2 ** 20);
});

// ---------------------------------------------------------------- metadata helpers
test('root motion and pairing helpers', () => withRig({ at: [1, 0, 1, Math.PI / 2] }, async r => {
  const m = CLIP_META.flying_kick;
  assert.ok(Math.abs(rootAt('flying_kick', m.dur)[2] - m.travel[2]) < 0.02);
  assert.ok(rootDelta(r.a, 'flying_kick', 0, m.dur)[0] > m.move * 0.9);
  playRoot(r.a, 'flying_kick', { dist: 2 }); r.step(m.dur + 0.1);
  assert.ok(Math.abs(r.a.pos[0] - 3) < 0.05, `moved to ${r.a.pos}`);
  const o = r.add('b'); playPair(r.a, o.a, 'finisher_a');
  const spot = pairSpot(r.a, 'finisher_a');
  assert.ok(dist(o.a.pos, spot) < 1e-6 && o.a.act.clip === 'finisher_a_v');
  r.step(2.6);
  assert.ok(Math.abs(dist(o.a.pos, spot) - CLIP_META.finisher_a_v.move) < 0.1);
  o.a.stopAnim(); playPair(r.a, o.a, 'choke'); assert.equal(r.a.base, 'choke'); assert.equal(o.a.base, 'choked');
  assert.equal(eventAt('give', 'give'), 0.6);
  const y = r.a.yaw; playRoot(r.a, 'turn_l'); r.step(0.8); assert.ok(Math.abs(r.a.yaw - y - Math.PI / 2) < 0.02);
}));

// ---------------------------------------------------------------- locomotion
test('planted feet do not slide across speeds and body sizes', async () => {
  for (const [v, k, cast] of [[1.6, 1, 'civilian'], [3.6, 1, 'civilian'], [5.6, 1, 'trinity'], [1.2, 0.7, 'child'], [2.5, 1.1, 'dozer']]) await withRig({ k, cast }, r => {
    r.drive(v); r.step(1);
    let slide = 0, n = 0, prev = null;
    r.after = () => { const p = r.at('toeL'), on = r.an.feet[0].lock && r.an.fin.c[CH.plantL] > 0.9; if (on && prev) { slide += Math.hypot(p[0] - prev[0], p[2] - prev[2]) * 60; n++; } prev = on ? p : null; };
    r.step(2);
    assert.ok(n > 10 && slide / n < 0.1, `${cast} at ${v}: ${slide / n} m/s over ${n}`);
  });
});

test('strafing and backpedalling move the legs along the path', async () => {
  for (const dir of [[1, 0, 0], [-1, 0, 0], [0, 0, -1]]) await withRig({}, r => {
    r.drive(1.5, dir); r.step(1);
    let lo = 9, hi = -9;
    r.after = () => { const d = dot(sub(r.at('footL'), r.a.pos), dir); lo = Math.min(lo, d); hi = Math.max(hi, d); };
    r.step(1.5); assert.ok(hi - lo > 0.4, `stride ${hi - lo}`);
  });
});

test('stopping and turning settle the feet', () => withRig({}, r => {
  r.a.walk([0, 0, 3]); r.step(3.5);
  assert.ok(Math.abs(r.at('footL')[2] - r.at('footR')[2]) < 0.25);
  r.a.turn(1.6); r.step(0.1); assert.ok(Math.abs(r.an.lag) > 0.2, 'body trails the turn');
  r.step(2); assert.ok(Math.abs(r.an.lag) < 0.05);
  assert.ok(dot(r.dir('head'), [Math.sin(1.6), 0, Math.cos(1.6)]) > 0.8);
}));

test('feet follow stairs and slopes', async () => {
  await withRig({ colliders: [{ box: [1, 0.1, 0, 2, 0.2, 4] }], at: [0, 0.2, 0, 0] }, r => {
    r.step(1); assert.ok(r.at('footL')[1] - r.at('footR')[1] > 0.12, 'one foot on the step');
  });
  await withRig({ colliders: [{ ramp: [0, 0, 0, 4, 1.2, 4] }], at: [0, 0.6, 0, 0] }, r => {
    r.step(1); assert.ok(r.dir('footL')[1] > 0.15, 'foot tilts with the slope');
  });
  await withRig({ colliders: stairs }, r => {
    r.drive(1.3); let worst = 0, jump = 0, prev = null;
    r.after = () => {
      for (const b of ['toeL', 'toeR']) { const p = r.at(b); worst = Math.max(worst, r.g.world.ground(p[0], r.a.pos[1], p[2], 0.45, 0).y - p[1]); }
      const y = r.at('hips')[1]; if (prev !== null) jump = Math.max(jump, Math.abs(y - prev)); prev = y;
    };
    r.step(2.5); assert.ok(r.a.pos[1] > 1); assert.ok(worst < 0.08, `penetration ${worst}`); assert.ok(jump < 0.1, `body pops ${jump}`);
  });
});

test('falling and landing are automatic', () => withRig({}, r => {
  r.step(0.2); r.a.pos[1] = 4; r.a.grounded = false; r.step(0.3); assert.equal(r.an.full, 'air');
  r.step(2); let landed = false;
  r.a.pos[1] = 4; r.a.grounded = false; r.step(1.5, () => { if (/land/.test(r.an.auto?.clip.name || '')) landed = true; });
  assert.ok(landed);
}));

// ---------------------------------------------------------------- actions
test('every clip plays through the runtime without breaking', () => withRig({}, r => {
  r.step(0.1);
  for (const [n, m] of Object.entries(CLIP_META)) {
    if (m.loop) { r.a.stopAnim(); r.a.pose(n); r.step(0.1, null, 1 / 30); }
    else { r.a.pose(null); r.a.anim(n); r.step(Math.min(m.dur, 0.6), null, 1 / 20); }
    assert.ok(finite(r.an), n);
  }
  r.a.stopAnim(); r.a.anim('mystery_punch'); r.step(0.1); assert.ok(r.an.actClip, 'fallback for unknown strikes');
  r.a.anim('nonsense'); r.step(0.1); assert.ok(finite(r.an));
}));

test('strikes respond at once and transitions stay continuous', () => withRig({ spawn: { base: 'fight_idle' } }, r => {
  r.step(0.5); const h0 = r.at('handL');
  r.a.anim('jab'); r.step(0.05); assert.ok(dist(h0, r.at('handL')) > 0.05, 'moves within 50 ms');
  r.step(CLIP_META.jab.hits[0] - 0.05); assert.ok(dist(r.at('handL'), CLIP_META.jab.at) < 0.12);
  const before = r.an.fin.clone(); r.a.anim('kick_round'); r.step();
  assert.ok(maxTurn(before, r.an.fin) < 1.2);
}));

test('scrubbing a held clip follows act.t', () => withRig({}, r => {
  r.step(0.2); r.a.anim('matrix_dodge', { speed: 0.0001, hold: true }); r.a.act.t = 1.1; r.step(0.5);
  assert.ok(r.at('head')[1] < 1.1, 'deep lean');
  r.a.act.t = 0; r.step(0.1); assert.ok(r.at('head')[1] > 1.4);
}));

test('upper-body and additive layers keep the legs walking', () => withRig({}, r => {
  r.drive(2); r.step(0.6);
  r.a.anim('wave'); r.step(0.5); assert.equal(r.an.actMode, 'sideR'); assert.ok(r.at('handR')[1] > 1.5);
  r.a.anim('hit_face'); r.step(0.05); assert.equal(r.an.actMode, 'add');
  r.a.hold('pistol'); r.a.anim('pistol_fire'); r.step(0.05); assert.equal(r.an.actMode, 'upper');
}));

test('hold:true freezes gestures and strikes at their key pose', () => withRig({}, r => {
  r.step(0.2); r.a.anim('cross', { hold: true }); r.step(1.5);
  assert.ok(r.at('handR')[2] > 0.6);
  r.a.anim('point', { hold: true }); r.step(2); assert.ok(Math.abs(r.an.actT - C.point.m.holdAt) < 1e-6);
}));

// ---------------------------------------------------------------- procedural
test('look-at turns the head and nods ride on top', () => withRig({}, r => {
  r.a.look([3, 1.6, 3]); r.step(1.2);
  const d0 = r.dir('head'); assert.ok(dot(d0, unit([1, 0, 1])) > 0.95);
  r.a.anim('nod'); r.step(0.22); const d1 = r.dir('head');
  assert.ok(d1[1] < d0[1] - 0.2 && d1[1] > d0[1] - 0.5, `nod ${d1[1] - d0[1]}`);
  r.step(1); assert.ok(dot(r.dir('head'), d0) > 0.98);
}));

test('weapons aim where asked, standing, seated and lying', async () => {
  for (const [w, base] of [['pistol', 'idle'], ['rifle', 'idle'], ['pistol', 'sit'], ['pistol', 'down'], ['dual', 'kneel']]) await withRig({ spawn: { base, mode: base === 'idle' ? 'ground' : 'fixed', held: w === 'dual' ? { handR: 'pistol', handL: 'pistol' } : { handR: w } } }, r => {
    r.step(0.2); const to = [3, 2, 4]; r.a.aim = { to, w: 1 }; r.step(1);
    const err = () => dot(r.dir('handR', [-1, 0, 0]), unit(sub(to, r.at('handR'))));
    assert.ok(err() > 0.93, `${w} ${base}: ${err()}`);
    if (w === 'rifle') assert.ok(dist(r.at('handL'), r.at('handR')) < 0.45, 'support hand on the rifle');
    r.a.anim(w === 'rifle' ? 'rifle_fire' : 'pistol_fire', { upper: true }); r.step(0.6); assert.ok(err() > 0.93);
    if (base === 'sit') assert.ok(r.at('hips')[1] < 0.7);
  });
});

test('hand IK reaches its target', () => withRig({}, r => {
  r.step(0.2); const t = [-0.3, 1.3, 0.4]; r.a.ik.handR = t; r.step(0.6);
  assert.ok(dist(r.at('handR'), t) < 0.12);
  r.a.ik = {}; r.step(0.6); assert.ok(r.at('handR')[1] < 1.1);
}));

test('flinches move the body and recover', () => withRig({}, r => {
  r.step(0.5); const h = r.at('head'); r.a.flinch = { dir: [0, 0, -1], k: 1, seq: 1 }; r.step(0.1);
  assert.ok(r.at('head')[2] < h[2] - 0.03); r.step(1.5); assert.ok(dist(r.at('head'), h) < 0.06);
}));

test('ragdolls fall, settle and hand back', async () => {
  await withRig({}, r => {
    r.step(0.3); r.a.ragdoll = { impulse: [0, 2, -4], t: 0 }; r.step(4);
    assert.ok(r.at('hips')[1] < 0.3 && r.at('head')[1] > 0.03 && r.at('hips')[2] < -0.5); assert.ok(r.an.ragdoll.asleep);
    r.a.ragdoll = null; r.step(1); assert.ok(r.at('head')[1] > 1.5);
  });
  await withRig({ colliders: stairs, at: [0, 1.08, 2.75, Math.PI] }, r => {
    r.step(0.3); r.a.ragdoll = { impulse: [0, 1.5, -3], t: 0 }; r.step(1.2); let top = 0;
    r.after = () => { top = Math.max(top, r.an.ragdoll.x[1] - r.an.ragdoll.ground[0]); }; r.step(5);
    assert.ok(top < 0.6 && r.an.ragdoll.asleep, `restless on stairs ${top}`);
  });
  await withRig({ colliders: stairs, at: [0, 0.72, 2.05, Math.PI] }, r => {
    r.step(0.3); r.a.alive = false; r.a.anim('death_front'); r.step(3); assert.ok(r.an.ragW > 0.9, 'deaths settle on uneven ground');
  });
});

test('faces blend, blink and speak', () => withRig({ cast: 'tank' }, r => {
  r.step(0.2); r.a.emote('angry'); r.step(0.05); assert.ok(r.fig.face.angry > 0 && r.fig.face.angry < 0.9);
  r.step(1); assert.ok(r.fig.face.angry > 0.95);
  let blink = 0; r.after = () => { blink = Math.max(blink, r.fig.face.blink || 0); }; r.step(9); assert.ok(blink > 0.5);
  let mouth = 0; const vis = new Set(); r.after = () => { mouth = Math.max(mouth, r.fig.mouth); vis.add(r.fig.vis); };
  r.g.say({ ...LINE }, { actor: 'a' }); r.step(1.5);
  assert.ok(mouth > 0.3 && vis.size > 2); assert.ok(/^talk/.test(r.an.upClip?.name || ''), 'gestures while speaking');
}));

test('finger poses follow actor.hands and held props', () => withRig({}, r => {
  r.step(0.2); r.a.hands.R = 'fist'; r.step(0.5); assert.ok(r.an.hand[9] > 0.95);
  r.a.hands.R = null; r.a.hold('briefcase'); r.step(0.8); assert.ok(Math.abs(r.an.hand[9] - HAND_POSES.grip[2]) < 0.05); assert.equal(r.an.propClip.name, 'carry_side');
}));

// ---------------------------------------------------------------- context
test('characters have their own bearing', async () => {
  const seen = new Set();
  for (const cast of ['smith', 'morpheus', 'cypher', 'oracle', 'trinity']) await withRig({ cast }, r => { r.step(0.1); seen.add(r.an.baseKey); });
  assert.equal(seen.size, 5);
});

test('poses put the eyes where the simulation expects them', async () => {
  for (const base of ['idle', 'sit', 'sit_talk', 'lie', 'lie_front', 'lie_chair', 'down', 'dead_back', 'kneel', 'sit_floor', 'meditate']) await withRig({ spawn: { mode: 'fixed', base } }, r => {
    r.step(0.1); assert.ok(dist(r.an.eyeW, r.a.eye) < 0.22, `${base}: ${dist(r.an.eyeW, r.a.eye)}`);
  });
  await withRig({ k: 0.8, spawn: { mode: 'fixed', base: 'sit', data: { seat: 0.6 } } }, r => { r.step(0.1); assert.ok(Math.abs(r.at('hips')[1] - 0.7) < 0.06); });
});

test('clips adapt to posture', async () => {
  await withRig({ spawn: { mode: 'fixed', base: 'sit' } }, r => {
    r.step(0.2); r.a.pose('offer_hands'); r.step(0.5); assert.equal(r.an.baseKey, 'sit_offer');
    r.a.pose('phone_talk'); r.step(0.6); assert.equal(r.an.baseKey, 'sit'); assert.ok(dist(r.at('handR'), r.at('head')) < 0.25);
    r.a.pose('sit'); r.step(0.4); r.a.anim('spasm'); r.step(0.3); assert.equal(r.an.actClip.name, 'spasm_sit');
    r.a.anim('drink'); r.step(1); assert.ok(r.at('hips')[1] < 0.7 && dist(r.at('handR'), r.at('head')) < 0.35);
  });
  await withRig({ spawn: { mode: 'fixed', base: 'lie_chair' } }, r => { r.step(0.2); r.a.anim('spasm', { loop: true }); r.step(0.2); assert.equal(r.an.actClip.name, 'spasm_chair_loop'); });
  for (const [from, ask, want] of [['kneel', 'get_up', 'kneel_up'], ['kneel', 'stand_up', 'kneel_up'], ['sit', 'get_up', 'stand_up'], ['down', 'stand_up', 'get_up'], ['dead_front', 'get_up', 'get_up_front'], ['sit_floor', 'stand_up', 'floor_up']]) await withRig({ spawn: { base: from } }, r => {
    r.step(0.2); r.a.pose(null); r.a.anim(ask); r.step(0.05); assert.equal(r.an.actClip.name, want);
  });
  await withRig({ spawn: { base: 'fight_idle' } }, r => { r.step(0.2); r.a.anim('come_on'); r.step(0.05); assert.equal(r.an.actClip.name, 'come_on_f'); });
});

test('weapons pick matching clips', async () => {
  await withRig({ spawn: { held: { handR: 'pistol', handL: 'pistol' } } }, r => {
    r.step(0.2); assert.equal(r.an.baseKey, 'dual_idle');
    r.a.anim('pistol_fire'); r.step(0.05); const a = r.an.actClip.name; r.a.anim('pistol_fire'); r.step(0.05);
    assert.ok(/^dual_fire/.test(a) && a !== r.an.actClip.name, 'alternating hands');
    r.a.anim('reload'); r.step(0.05); assert.equal(r.an.actClip.name, 'dual_reload');
    r.a.anim('dive_shoot', { root: false }); r.a.ctrl = (a, dt) => { a.pos[0] += 5 * dt; }; r.step(0.1); assert.equal(r.an.actClip.name, 'dive_shoot_r'); assert.ok(r.an.actFlip);
  });
  await withRig({ spawn: { held: { handR: 'deagle' } } }, r => { r.step(0.1); r.a.anim('pistol_fire'); r.step(0.05); assert.equal(r.an.actClip.name, 'deagle_fire'); });
});

test('a held phone comes to the ear during a call', () => withRig({ spawn: { held: { handL: 'cellphone' } } }, r => {
  r.step(0.5); assert.ok(r.at('handL')[1] < 1.2);
  r.g.say({ ...LINE }, { actor: 'a' }); r.step(1); assert.ok(dist(r.at('handL'), r.at('head')) < 0.25);
  r.a.look([3, 1.6, 2]); r.step(1); assert.ok(dist(r.at('handL'), r.at('head')) < 0.25, 'stays at the ear while looking');
}));

test('two-person gestures meet in the middle', async () => {
  await withRig({}, r => {
    const o = r.add('b', 'morpheus', [0.3, 0, 1.3, Math.PI]); r.step(0.2); r.a.anim('handshake'); o.a.anim('handshake'); r.step(0.8);
    assert.ok(dist(r.at('middle1R'), o.at('middle1R')) < 0.15);
  });
  await withRig({}, r => {
    const o = r.add('b', 'trinity', [0, 0, 0.8, Math.PI]); r.step(0.2); r.a.anim('embrace', { hold: true }); o.a.anim('embrace', { hold: true }); r.step(3.5);
    assert.ok(Math.abs(dist(r.at('hips'), o.at('hips')) - 0.36) < 0.1);
  });
  await withRig({ cast: 'trinity' }, r => {
    const o = r.add('b', 'neo', [0.7, 0, 0.6, 0], { mode: 'fixed', base: 'lie_chair' }); r.a.turn(o.a.eye, true); r.step(0.2); r.a.anim('kiss'); r.step(1.3);
    assert.equal(r.an.actClip.name, 'kiss_over'); assert.ok(dist(r.an.eyeW, o.an.eyeW) < 0.35, `${dist(r.an.eyeW, o.an.eyeW)}`);
  });
});

test('combat victims play their half of a paired move', () => withRig({ spawn: { base: 'fight_idle' } }, r => {
  const o = r.add('b', 'cop', [0, 0, 1.2, Math.PI]); o.a.f = { state: 'held', heldBy: r.a }; r.a.f = { state: 'attack', mv: { target: o.a } };
  r.step(0.1); r.a.anim('finisher_a', { root: false }); r.step(0.6);
  assert.equal(o.an.actClip.name, 'finisher_a_v'); assert.ok(Math.abs(o.an.actT - r.a.act.t) < 1e-6);
  r.step(0.6); o.a.f.state = 'down'; o.a.anim('knockdown', { hold: true, root: false }); r.step(1.5);
  assert.equal(o.an.actClip.name, 'finisher_a_v'); assert.ok(o.at('hips')[1] < 0.35);
  o.a.f.state = 'getup'; o.a.anim('get_up', { root: false }); r.step(0.1); assert.equal(o.an.actClip.name, 'get_up');
}));

test('juggled bodies stay airborne and carried lift is not doubled', () => withRig({}, r => {
  r.a.f = { state: 'air' }; r.a.ctrl = () => {}; r.step(0.1);
  r.a.anim('launched', { hold: true, root: false }); r.step(2); assert.ok(r.at('hips')[1] > 0.7);
  r.a.f.state = 'down'; r.step(1); assert.ok(r.at('hips')[1] < 0.35);
  r.a.stopAnim(); r.a.f = { state: 'attack' }; r.step(0.5);
  r.a.anim('crane_kick', { root: false }); r.step(0.5); const solo = r.at('hips')[1];
  r.a.pos[1] = 0.4; r.step(0.05); assert.ok(r.at('hips')[1] < solo + 0.15, `${solo} -> ${r.at('hips')[1]}`);
}));

test('flight follows velocity', () => withRig({ at: [0, 5, 0, 0], spawn: { mode: 'fly' } }, r => {
  r.step(0.3); assert.equal(r.an.baseKey, 'fly_hover');
  r.a.ctrl = (a, dt) => { a.vel = [0, 10, 10]; a.speed = 14; a.pos[1] += 10 * dt; a.pos[2] += 10 * dt; }; r.step(1.5);
  assert.equal(r.an.baseKey, 'fly'); assert.ok(r.dir('hips', [0, 1, 0])[1] > 0.5);
}));

// ---------------------------------------------------------------- housekeeping
test('distant figures update less often', () => withRig({}, r => {
  r.step(0.1); r.ctx.dist = TUNE.lodFarM + 10; let n = 0; const ev = r.an.evaluate.bind(r.an); r.an.evaluate = (...a) => { n++; ev(...a); };
  r.step(1); assert.ok(n > 5 && n <= 20, `${n} updates`);
}));

test('bare figures, missing context and disposal are safe', async t => {
  t.mock.method(console, 'warn', () => {});
  const fig = fakeFig(); for (const b of Object.keys(fig.bones)) if (/[123][LR]$|eye|toe/.test(b)) delete fig.bones[b];
  const actor = { pos: [0, 0, 0], yaw: 0, speed: 2, base: 'idle' }, an = A.bind(fig, actor);
  for (let i = 0; i < 10; i++) an.update(i ? 1 / 60 : 0, actor);
  an.update(1 / 60, actor, { ground: () => 0 }); an.reset(); an.update(1, actor, {});
  assert.ok(finite(an)); an.dispose(); assert.ok(!A.lib.live.has(actor)); an.update(0.1, actor);
  const empty = await createAnim({ assets: { buffer: async () => { throw new Error('offline'); } } });
  const e = empty.bind(fakeFig(), actor); e.update(1 / 60, actor, {}); assert.ok(finite(e)); empty.dispose();
});

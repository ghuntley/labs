// Library integrity and runtime behaviour of the animator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { rig, scene, loadAnim, fakeFig, assets, PACE } from './harness.mjs';
import { CLIPS, CAST, FACES, HANDS, HAND_PROPS, EMOTIONS } from '../../../games/the-matrix/core/vocab.js';
import { META } from '../../../games/the-matrix/anim/clips.gen.js';
import { CLIP_META, rootAt, rootDelta, playRoot, playPair, pairSpot, eventAt, throwFor } from '../../../games/the-matrix/anim/meta.js';
import { Pose, Skel, B, NB, BODY, CH } from '../../../games/the-matrix/anim/skeleton.js';
import { qangle, qrot } from '../../../games/the-matrix/anim/math.js';
import { HAND_POSES, PROP_GRIP } from '../../../games/the-matrix/anim/hands.js';
import { STYLES, EMO_TALK, styleFor } from '../../../games/the-matrix/anim/style.js';
import { MASKS } from '../../../games/the-matrix/anim/blend.js';
import { TUNE } from '../../../games/the-matrix/anim/tuning.js';
import { createAnim } from '../../../games/the-matrix/anim/index.js';
import { VESSELS } from '../../../games/the-matrix/anim/props.js';
import { inflate } from '../../../games/the-matrix/anim/codec.js';
import { readFileSync } from 'node:fs';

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
    for (const r of [m.start, m.end, m.pair, m.up, ...Object.values(m.alt || {})]) if (r) assert.ok(C[r], `${c.name} -> ${r}`);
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
  assert.ok(readdirSync(dir).reduce((s, f) => s + statSync(resolve(dir, f)).size, 0) < 10 * 2 ** 20);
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

// ---------------------------------------------------------------- combat integration
const withScene = async (name, fn) => { const s = await scene(name); try { await fn(s); } finally { s.done(); } };
const track = (s, a) => { const seen = []; return { seen, each: () => { const n = s.shown(a()); if (n && seen.at(-1) !== n) seen.push(n); } }; };

test('variants combat asks for are listed', () => {
  for (const n of 'one_palm one_flick one_inch1 dive_shoot_f dive_shoot_b takeoff_air deagle_fire aim_hold_fire dual_fire2 shotgun_fire dual_reload'.split(' ')) assert.ok(META[n] && C[n], n);
});

test('no joint jumps between frames of a clip', () => {
  const p = new Pose();
  for (const c of Object.values(C)) {
    if (c.loop || /spasm|electro/.test(c.name)) continue;
    c.decode(); let prev = null;
    for (let i = 0; i < c.n; i++) {
      sk.fk(c.frame(i, p));
      if (prev) for (let b = 0; b < NB; b++) assert.ok(qangle(prev, b * 4, sk.wq, b * 4) * (c.rate / 60) < 1.5, `${c.name} ${BODY[b]} at ${(i / c.rate).toFixed(2)}`);
      prev = sk.wq.slice();
    }
  }
});

test('counters have a victim half that ends standing', () => withRig({}, r => {
  for (const n of ['counter_a', 'counter_b', 'counter_c']) {
    const m = META[n], v = META[m.pair.stand];
    assert.ok(v && v.kind === 'paired' && !v.hold && !v.end, n);
    const a = joints(n, m.hits[0])[m.limb], gap = Math.min(...Object.values(joints(m.pair.stand, m.hits[0])).map(p => dist(a, [-p[0], p[1], m.pair.dist - p[2]])));
    assert.ok(gap < 0.3, `${n} misses by ${gap}`);
    assert.ok(joints(m.pair.stand, v.dur).hips[1] > 0.75, `${n} ends standing`);
  }
  const o = r.add('b'); playPair(r.a, o.a, 'counter_a', { stand: true }); assert.equal(o.a.act.clip, 'counter_a_up_v');
}));

test('throws carry the victim the way they say', () => withRig({}, r => {
  assert.equal(throwFor(0.2).clip, 'throw_hip');
  assert.equal(throwFor(Math.PI).clip, 'throw_shoulder');
  assert.deepEqual([throwFor(1.5).clip, throwFor(1.5).flip, throwFor(-1.5).flip], ['throw_side', false, true]);
  const o = r.add('b');
  for (const n of ['throw_hip', ...META.throw_hip.throws]) {
    r.a.place([0, 0, 0, 0]); o.a.stopAnim(); playPair(r.a, o.a, n); r.step(META[META[n].pair.clip].dur + 0.1);
    const d = META[n].dir, along = o.a.pos[0] * Math.sin(d) + o.a.pos[2] * Math.cos(d);
    assert.ok(along > 2, `${n} carried ${along}`);
  }
}));

test('combat counters on duelists and throws over the shoulder are staged', async () => {
  for (const [i, n] of [[2, 'counter_a'], [0, 'counter_b'], [1, 'counter_c']]) await withScene('duel:' + i, async s => {
    const t = track(s, () => s.S.e); let low = 9; await s.step(2.4, () => { t.each(); low = Math.min(low, s.at(s.S.e, 'hips')[1]); });
    assert.ok(t.seen.includes(n + '_up_v'), t.seen.join()); assert.ok(low > 0.4 && s.at(s.S.e, 'hips')[1] > 0.7);
    assert.ok(dist(s.at(s.S.e, 'hips'), [s.S.e.pos[0], s.at(s.S.e, 'hips')[1], s.S.e.pos[2]]) < 0.3, 'handed back to the simulation');
  });
  for (const [deg, n, flip] of [[180, 'throw_shoulder', false], [100, 'throw_side', false], [-110, 'throw_side', true]]) await withScene('throw:' + deg, async s => {
    await s.step(0.8); assert.equal(s.shown(s.S.a), n); assert.equal(s.shown(s.S.e), n + '_v'); assert.equal(s.an(s.S.e).actFlip, flip);
    await s.step(1.3); const h = s.at(s.S.e, 'hips');
    assert.ok(h[1] < 0.4 && Math.hypot(h[0] - s.S.e.pos[0], h[2] - s.S.e.pos[2]) < 0.6, `${n} lands at ${h} for ${s.S.e.pos}`);
  });
});

test('airborne strikes keep their baked height in combat', () => withScene('flykick', async s => {
  let top = 0, lift = 0; await s.step(1, () => { const an = s.an(s.S.a); if (an.actClip?.name === 'flying_kick') { top = Math.max(top, an.fin.p[1]); lift = Math.max(lift, an.liftOff); } });
  assert.ok(top > 1.4 && lift === 0, `${top} ${lift}`);
}));

test('reactions and telegraphs fit the blow', async () => {
  for (const [name, want] of [['hit:hook', 'hit_head_l'], ['knock:sweep', 'knockdown_swept'], ['knock:kick_round', 'knockdown_spin'], ['knock:kick_axe', 'knockdown_drop'], ['windup:kick_round', 'windup_kick_h']]) await withScene(name, async s => {
    const t = track(s, () => s.S.e); await s.step(1.3, t.each); assert.ok(t.seen.includes(want), `${name}: ${t.seen.join()}`);
  });
  await withScene('knock:kick_round', async s => {
    await s.step(1.8); assert.ok(Math.abs(s.an(s.S.e).whirl) > 1, 'spun askew');
    await s.step(2.5); assert.ok(Math.abs(s.an(s.S.e).whirl) < 0.05, 'square again on rising');
  });
});

test('impacts show through hit stop and bodies struck on the floor stay down', () => withRig({ spawn: { base: 'fight_idle' } }, r => {
  r.a.f = { state: 'hurt', seq: -1, stop: 0.1 }; r.step(0.2);
  const own = (clip, o) => { r.a.anim(clip, { root: false, ...o }); r.a.f.seq = r.a.act.seq; };
  own('hit_heavy'); r.a.act.speed = 0.02;
  for (let i = 0; i < 4; i++) r.an.update(0.0003, r.a, r.ctx);
  assert.ok(r.an.actT > 0.03, `lead ${r.an.actT}`);
  r.a.f.stop = 0; r.a.act.speed = 1; r.step(0.5); assert.ok(Math.abs(r.an.actT - r.a.act.t) < 1e-6);
  r.a.f.state = 'down'; r.a.f.thud = 0.35; own('knockdown', { hold: true }); r.step(0.35, (_, dt) => { r.a.f.thud -= dt; });
  assert.ok(Math.abs(r.an.actT - C.knockdown.m.thud) < 0.03, 'lands with the thud');
  r.a.f.thud = 0; r.step(1); r.a.f.state = 'getup'; own('get_up'); r.step(0.1); assert.equal(r.an.actClip.name, 'get_up_f');
  r.a.f.state = 'down'; own('knockdown', { hold: true }); r.step(0.1); assert.ok(r.at('hips')[1] < 0.4);
}));

test('instant combat turns are eased', () => withScene('snap', async s => {
  let lag = 0, at = 1; await s.step(0.8, () => { const an = s.an(s.S.a); lag = Math.max(lag, Math.abs(an.lag)); if ((an.actClip?.m.of || an.actClip?.name) === 'cross' && an.actT >= META.cross.hits[0] && at === 1) at = Math.abs(an.lag); });
  assert.ok(lag > 0.5 && at < 0.15, `${lag} ${at}`);
}));

test('strikes are steered onto their target', async () => {
  const gap = async on => {
    TUNE.contact = on; let d;
    try { await withRig({ spawn: { base: 'fight_idle' } }, r => { const o = r.add('b', 'cop', [0.15, 0, 1.3, Math.PI], { base: 'fight_idle' }); r.step(0.3); r.a.anim('cross'); r.step(META.cross.hits[0] + 0.02); d = dist(r.at('handR'), o.at('head')); }); }
    finally { TUNE.contact = true; }
    return d;
  };
  const off = await gap(false), on = await gap(true); assert.ok(on < off - 0.1, `${off} -> ${on}`);
});

test('holds keep hands on the throat', async () => {
  await withScene('hold', async s => { await s.step(0.8); assert.ok(dist(s.at(s.S.a, 'handR'), s.at(s.S.b, 'neck')) < 0.25); await s.step(0.4); assert.equal(s.shown(s.S.b), 'struggle_choked'); });
  await withScene('hold:rear', async s => { await s.step(0.5); assert.equal(s.shown(s.S.a), 'choke_rear'); assert.equal(s.shown(s.S.b), 'choked_rear'); });
});

test('bodies hurled by a script stay up while carried', () => withRig({}, r => {
  r.step(0.2); r.a.anim('knockdown', { hold: true }); r.g.leap(r.a, [0, 0, -5], 1.2, { arc: 0.8, face: false });
  r.step(0.8); assert.ok(r.an.actT < C.knockdown.m.thud && r.at('hips')[1] > 0.4, `${r.an.actT}`);
  r.step(1.2); assert.ok(r.at('hips')[1] < 0.35);
}));

// ---------------------------------------------------------------- acting
test('switching posture directly plays the move between', async () => {
  await withRig({}, r => {
    r.step(0.3); r.a.pose('kneel'); r.step(0.1); assert.equal(r.an.auto?.clip.name, 'kneel_down');
    r.step(1.5); assert.ok(!r.an.auto); r.a.pose(null); r.step(0.1); assert.equal(r.an.auto?.clip.name, 'kneel_up');
  });
  await withRig({ spawn: { data: { shift: false } } }, r => { r.step(0.3); r.a.pose('kneel'); r.step(0.1); assert.ok(!r.an.auto); });
});

test('crowds vary and feelings show in the posture', async () => {
  await withRig({}, r => {
    const os = Array.from({ length: 8 }, (_, i) => r.add('c' + i, 'civilian', [i * 2 + 2, 0, 0, 0], { base: 'sit', mode: 'fixed' }));
    const fixed = r.add('x', 'civilian', [0, 0, 5, 0], { base: 'sit', mode: 'fixed', data: { vary: false } });
    r.step(0.1); assert.ok(new Set(os.map(o => o.an.baseKey)).size > 1); assert.equal(fixed.an.baseKey, 'sit');
  });
  await withRig({ cast: 'tank' }, r => { r.a.data.glance = false; r.step(0.5); const y = r.dir('head')[1]; r.a.emote('grief', 1); r.step(3); assert.ok(r.dir('head')[1] < y - 0.03); });
});

test('vessels reach the lips and receivers the ear', async () => {
  const grip = r => { const d = r.dir('handR', r.an.gripR), h = r.at('handR'); return h.map((v, i) => v + d[i]); };
  const mark = (r, m) => { const d = r.dir('head', m), h = r.at('head'); return h.map((v, i) => v + d[i]); };
  for (const base of ['idle', 'sit']) {
    const reach = {};
    for (const v of ['glass_drink', 'bottle']) await withRig({ spawn: { base, mode: base === 'sit' ? 'fixed' : 'ground', held: { handR: v } } }, r => {
      r.step(0.2); r.a.anim('drink'); r.step(1); reach[v] = dist(grip(r), mark(r, r.an.marks.mouth));
      assert.ok(Math.abs(reach[v] - VESSELS[v].rim) < 0.08, `${v} ${base}: ${reach[v]}`);
    });
    assert.ok(reach.bottle > reach.glass_drink + 0.08);
  }
  await withRig({ spawn: { held: { handR: 'handset' } } }, r => {
    r.step(1); const E = r.an.marks.ear; assert.ok(r.an.recOn > 0.9 && dist(grip(r), mark(r, [-E[0], E[1], E[2]])) < 0.16);
  });
});

test('gait bases settle into their idle and jumping IK targets glide', () => withRig({ spawn: { base: 'rifle_run', held: { handR: 'rifle' } } }, r => {
  r.drive(3); r.step(0.8); r.drive(0);
  let prev = r.an.out.clone(), worst = 0; r.after = () => { worst = Math.max(worst, maxTurn(prev, r.an.out)); prev.copy(r.an.out); };
  r.step(0.6); assert.ok(worst < 0.5, `${worst}`); r.after = null;
  r.a.ik.handL = r.a.at(-0.3, 1.2, 0.4); r.step(0.5); const h = r.at('handL');
  r.a.ik.handL = r.a.at(-0.4, 1.7, 0.3); r.step(); assert.ok(dist(h, r.at('handL')) < 0.25);
}));

// ---------------------------------------------------------------- found in play
const worstStep = (r, bones = ['handL', 'handR', 'head']) => {
  let prev = null; const W = { max: 0 };
  r.after = () => { const now = bones.map(b => r.at(b)); if (prev) now.forEach((p, i) => { W.max = Math.max(W.max, dist(p, prev[i])); }); prev = now; };
  return W;
};
const wristBend = (an, i) => { const L = an.sk.limbs[i]; return Math.acos(Math.min(1, dot(qrot([0, 0, 0], 0, an.fin.q, L.e * 4, ...L.db), L.db))); };

test('a body cracking apart is held open and trembles', async () => {
  const open = r => { const l = r.at('handL'), h = r.at('handR'); return l[0] - h[0] > 1.2 && l[1] > 1.2 && h[1] > 1.2; };
  // however the moment is staged: bare, with a borrowed clip, or with hands flung out by IK
  for (const stage of [() => {}, a => a.anim('burst_out', { from: 0.25, speed: 0.3, fade: 0.2 }), a => { a.ik.handL = a.at(-0.9, 1.3, 0.1); a.ik.handR = a.at(0.9, 1.35, 0.1); a.look(a.at(0, 1.9, 2)); }]) await withRig({ cast: 'smith' }, r => {
    r.step(0.2); stage(r.a); r.a.effect('cracks', 1); r.step(0.6);
    assert.equal(r.an.cur.name, 'torn'); assert.ok(open(r), 'arms flung wide');
    assert.ok(r.dir('upperChest')[1] > 0.15, 'chest forward');
    const up = r.dir('head')[1]; assert.ok(up > 0.05 && up < 0.35, `head only a little back: ${up}`);
    let shake = 0, prev = r.at('handL'); r.after = () => { const p = r.at('handL'); shake += dist(p, prev); prev = p; }; r.step(0.5); r.after = null;
    assert.ok(shake > 0.1, `tremor ${shake}`);
    r.a.stopAnim(); r.a.ik = {}; r.a.look(null); r.a.effect('cracks', 0); r.step(1); assert.ok(!r.an.strainOn && !open(r), 'lets go');
  });
  await withRig({ cast: 'smith' }, r => {
    r.step(0.2); r.a.anim('spasm', { loop: true }); r.a.effect('cracks', 0.2); r.step(0.5); assert.equal(r.an.cur.name, 'spasm_loop');
    r.a.effect('cracks', 1); r.step(0.5); assert.equal(r.an.cur.name, 'torn');
  });
  await withRig({ cast: 'neo' }, r => { r.step(0.2); r.a.anim('burst_out'); r.step(0.4); assert.equal(r.an.cur.name, 'burst_out'); assert.ok(!r.an.strainW); });
  await withRig({ spawn: { mode: 'fixed', base: 'sit' } }, r => { r.a.effect('cracks', 1); r.step(0.5); assert.ok(!r.an.strainOn, 'seated bodies keep their seat'); });
});

test('a cartwheel carried by a script is airborne', async () => {
  assert.equal(C.cartwheel_air.dur, C.cartwheel.dur); assert.ok(!CLIP_META.cartwheel_air);
  await withRig({ cast: 'trinity', colliders: [{ box: [1.8, 2, 0, 0.4, 4, 20] }] }, r => {
    r.step(0.1); r.a.mode = 'fixed'; r.a.anim('cartwheel', { dur: 1, root: false, hold: true });
    let low = 9, top = 0, over = false;
    r.after = () => { if (r.an.actT > 0.25 && r.an.actT < 0.65) { low = Math.min(low, r.at('handL')[1], r.at('handR')[1], r.at('footL')[1], r.at('footR')[1]); top = Math.max(top, r.at('hips')[1]); if (r.at('head')[1] < r.at('hips')[1]) over = true; } };
    r.step(0.95, (_, dt) => { r.a.pos[2] += 3.5 * dt; });
    assert.equal(r.an.actClip.name, 'cartwheel_air'); assert.ok(r.an.actFlip, 'faces away from the wall');
    assert.ok(low > 0.2 && top > 1.15 && over, `low ${low} top ${top}`);
  });
  await withRig({}, r => { r.step(0.1); r.a.anim('cartwheel'); r.step(0.1); assert.equal(r.an.actClip.name, 'cartwheel'); });
});

test('legs follow the ground scripts cover', async () => {
  await withRig({}, r => {
    r.drive(3); r.step(0.5); let lo = 1; r.after = () => { lo = Math.min(lo, r.an.moveW); }; r.step(0.5); assert.equal(lo, 1, 'the gait holds full weight');
  });
  await withRig({}, r => {
    // arriving at speed: the body halts and so do the legs
    r.step(0.1); r.a.run([0, 0, 8], { within: 3, direct: true }); while (r.a.goal) r.step();
    assert.ok(r.a.speed > 2); r.step(0.25); assert.ok(r.a.speed > 0 && r.an.moveW === 0, 'no running on the spot');
  });
  await withRig({ spawn: { mode: 'fixed' } }, r => {
    // a script that understates its pace
    r.step(0.1); r.step(1.5, (_, dt) => { r.a.pos[2] += 5 * dt; r.a.speed = 3; r.a.moveDir = [0, 0, 1]; });
    assert.ok(r.an.rawSpeed > 4.5, `${r.an.rawSpeed}`);
  });
  await withRig({}, r => {
    r.step(0.2); r.a.walk([0.2, 0, -4], { direct: true }); let d = 0; r.after = () => { d = Math.max(d, Math.abs(r.an.dir)); }; r.step(0.6);
    assert.ok(d <= TUNE.setOffWarpRad + 1e-6, `sets off forward: ${d}`);
  });
  await withRig({ spawn: { mode: 'fixed', base: 'walk' } }, r => {
    r.step(0.3); assert.equal(r.an.moveW, 1); const p = r.an.phase; r.step(0.5); assert.equal(r.an.phase, p, 'posed mid-stride');
  });
  await withRig({}, r => { r.step(0.1); r.a.anim('stumble'); r.a.run([0, 0, 10], { direct: true, speed: 5 }); r.step(0.2); assert.equal(r.an.actMode, 'upper'); });
});

test('phone calls and pointing stay continuous', async () => {
  await withRig({ spawn: { base: 'phone_talk', held: { handR: 'handset' } } }, r => {
    r.step(0.5); const W = worstStep(r); r.a.anim('phone_hangup'); r.a.pose(null); r.step(0.05);
    assert.ok(dist(r.at('handR'), r.at('head')) < 0.3, 'hanging up starts at the ear'); r.step(1.3); assert.ok(W.max < 0.12, `${W.max}`);
  });
  await withRig({ spawn: { mode: 'fixed', base: 'sit', held: { handR: 'cellphone' } } }, async r => {
    r.step(0.3); r.a.anim('phone_answer'); r.step(1.1);
    const W = worstStep(r); while (r.a.act && r.a.act.t < r.a.act.dur - 0.02) r.step();
    r.a.stopAnim(); r.a.pose('phone_talk'); r.step(0.5);
    assert.ok(W.max < 0.08 && dist(r.at('handR'), r.at('head')) < 0.3, `${W.max}`);
  });
  await withRig({}, r => {
    const t = [0.5, 1.5, 6]; r.a.look(t); r.step(0.5); r.a.anim('point', { hold: true }); r.step(0.8);
    const W = worstStep(r, ['handR']); r.step(1.5, (s, dt) => { r.a.lookAt[1] += 12 * dt; r.a.lookAt[2] -= 3.8 * dt; });
    assert.ok(W.max < 0.06, `${W.max}`); assert.ok(r.at('handR')[1] > r.at('head')[1], 'follows a target overhead');
  });
});

test('a body moved off its seat convulses standing', async () => {
  for (const [hop, want] of [[0, 'spasm_sit'], [0.9, 'spasm']]) await withRig({ spawn: { mode: 'fixed', base: 'sit' } }, r => {
    r.step(0.2); r.a.place([hop, 0, 0]); r.a.pose(null); r.a.anim('spasm'); r.step(0.05); assert.equal(r.an.actClip.name, want);
  });
});

test('contact between bodies is fitted to them', async () => {
  await withRig({ cast: 'tank' }, r => {
    const o = r.add('b', 'trinity', [0, 0, 0.38, Math.PI]); r.step(0.3); const W = worstStep(r);
    r.a.anim('embrace'); o.a.anim('embrace'); r.step(1.3);
    const back = o.at('upperChest')[2];
    for (const s of 'LR') { const h = r.at('middle1' + s), e = r.at('foreArm' + s); assert.ok(h[2] > back + 0.05 && h[2] < back + 0.25 && Math.abs(h[0]) < 0.2, `hand ${s} on the back: ${h}`); assert.ok(Math.abs(e[0]) > 0.15, `elbow ${s} outside: ${e}`); }
    r.step(1.6); assert.ok(W.max < 0.1, `${W.max}`);
  });
  await withRig({ cast: 'courier' }, r => {
    const o = r.add('b', 'neo', [0.3, 0, 1.5, Math.PI], { mode: 'fixed', base: 'sit' }); r.step(0.3);
    r.a.anim('give'); o.a.anim('take'); r.step(0.58); assert.ok(dist(r.at('middle1R'), o.at('middle1R')) < 0.1, `${dist(r.at('middle1R'), o.at('middle1R'))}`);
    r.step(1); assert.ok(Math.abs(r.at('hips')[2]) < 0.1, 'steps back');
  });
  await withRig({ spawn: { mode: 'fixed', base: 'kneel' } }, r => {
    const o = r.add('b', 'neo', [0, 0, 1, Math.PI], { mode: 'fixed', base: 'sit_floor' }); r.step(0.3);
    r.a.anim('take'); o.a.anim('give'); r.step(0.58); assert.ok(dist(r.at('middle1R'), o.at('middle1R')) < 0.12, `${dist(r.at('middle1R'), o.at('middle1R'))}`);
  });
  await withRig({}, r => { r.a.look([0, 0.85, 0.65]); r.step(0.4); r.a.anim('take'); r.step(0.55); assert.ok(dist(r.at('middle1R'), [0, 0.89, 0.65]) < 0.15, 'takes what is looked at'); });
  await withRig({ cast: 'trinity' }, r => {
    const o = r.add('b', 'neo', [0.7, 0, 0.6, 0], { mode: 'fixed', base: 'lie_chair' }); r.a.turn(o.a.eye, true); r.step(0.3); r.a.anim('kiss'); r.step(1.4);
    const mouth = an => an.toWorld(...an.sk.point([0, 0, 0], 0, B.head, ...an.marks.mouth), [0, 0, 0], 0);
    assert.ok(dist(mouth(r.an), mouth(o.an)) < 0.06, `kiss ${dist(mouth(r.an), mouth(o.an))}`);
  });
  await withRig({ cast: 'smith' }, r => {
    const o = r.add('b', 'neo', [0, 0, 0.35, 0]); r.step(0.2); r.a.pose('choke'); o.a.pose('choked'); r.step(0.5);
    let worst = 0; r.after = () => { worst = Math.max(worst, wristBend(r.an, 0), wristBend(r.an, 1)); }; r.step(1.2);
    assert.equal(r.an.baseKey, 'choke_rear'); assert.ok(worst < 1.2, `wrist ${worst}`);
    const e = r.at('foreArmR'), h = r.at('handR'), n = o.at('neck'), u = (n[0] - e[0]) / (h[0] - e[0]);
    assert.ok(u > 0 && u < 1 && e[2] + (h[2] - e[2]) * u > n[2] + 0.04, 'forearm across the throat');
  });
});

test('glasses are pinched at the corners of the frame', () => withRig({ cast: 'smith' }, r => {
  r.step(0.3); const W = worstStep(r); r.a.anim('glasses_off'); r.step(0.5);
  for (const s of 'LR') assert.ok(dist(r.at('index3' + s), r.at('eye' + s)) < 0.1, `${s}: ${dist(r.at('index3' + s), r.at('eye' + s))}`);
  assert.ok(dist(r.at('index3R'), r.at('thumb3R')) < 0.06);
  r.step(0.8); assert.ok(W.max < 0.12, `${W.max}`);
  // a pair carried up to the face sits square between the hands
  r.after = null;
  const G = r.fig.root.constructor, sock = new G(), obj = new G(), inner = new G();
  sock.position.set(-0.08, -0.03, 0); sock.quaternion.set(0.5, 0.5, -0.5, 0.5); r.fig.bones.handR.add(sock); sock.add(obj); obj.add(inner);
  inner.position.set(0.03, 0.02, 0.05); obj.userData = { inner, hold: 'pinch' }; r.ctx.held.handR = { id: 'glasses', obj }; r.a.hold('glasses');
  r.a.anim('glasses_on'); r.step(0.65);
  r.fig.root.updateMatrixWorld(true); const v = inner.localToWorld(inner.position.clone().set(0.06, 0, 0.02)).toArray();
  assert.ok(dist(v, r.an.toWorld(...r.an.glassAt, [0, 0, 0], 0)) < 0.01, `${v}`);
  r.step(0.8); assert.equal(obj.position.length(), 0);
}));

test('the fallen stop talking', () => withRig({}, r => {
  r.step(0.2); r.g.say({ ...LINE }, { actor: 'a' }); r.step(0.3);
  r.a.alive = false; r.a.anim('death_back', { hold: true }); r.step(1);
  let mouth = 0; r.after = () => { mouth = Math.max(mouth, r.fig.mouth); }; r.step(0.5); assert.ok(r.a.speaking && mouth < 0.02, `${mouth}`);
}));

// ---------------------------------------------------------------- devices
const UNEVEN = [1, 3, 2, 1, 5, 2, 2, 6];
const paced = async (list, fn) => { PACE.list = list; try { await fn(); } finally { PACE.list = null; } };

test('motion holds up at 30 fps and with uneven frames', async () => {
  for (const list of [[2], [3], UNEVEN]) await paced(list, async () => {
    const tag = list.join();
    await withRig({}, r => {
      r.drive(3.6); r.step(1);
      let slide = 0, n = 0, prev = null;
      r.after = (_, dt) => { const p = r.at('toeL'), on = r.an.feet[0].lock && r.an.fin.c[CH.plantL] > 0.9; if (on && prev) { slide += Math.hypot(p[0] - prev[0], p[2] - prev[2]) / dt; n++; } prev = on ? p : null; };
      r.step(4); assert.ok(n > 4 && slide / n < 0.1, `${tag}: slide ${slide / n} over ${n}`);
      r.after = null; r.drive(0); r.step(1.5); assert.ok(Math.abs(r.at('footL')[2] - r.at('footR')[2]) < 0.25, tag);
      const h = r.at('head'); r.a.flinch = { dir: [0, 0, -1], k: 1, seq: 1 }; let back = 0;
      r.after = () => { back = Math.max(back, h[2] - r.at('head')[2]); }; r.step(0.4); r.after = null; r.step(1.5);
      assert.ok(back > 0.02 && back < 0.4 && dist(r.at('head'), h) < 0.06, `${tag}: flinch ${back}`);
      r.a.ragdoll = { impulse: [0, 2, -4], t: 0 }; r.step(5);
      assert.ok(finite(r.an) && r.at('hips')[1] < 0.3 && r.at('hips')[2] < h[2] - 0.5 && r.an.ragdoll.asleep, `${tag}: ragdoll`);
    });
    await withRig({ colliders: stairs }, r => {
      r.drive(5); let off = 0; r.after = () => { off = Math.min(off, r.an.stepOff); }; r.step(0.6);
      assert.ok(off < -0.1, `${tag}: stairs glide ${off}`);
    });
    await withRig({ spawn: { base: 'fight_idle' } }, r => {
      // an ordinary fast turn is not mistaken for a snap; a snap still is
      r.a.f = { state: 'attack', seq: -1 }; r.step(0.2); r.a.anim('kick_round', { root: false, speed: 0.5 }); r.a.f.seq = r.a.act.seq;
      let lag = 0; r.after = () => { lag = Math.max(lag, Math.abs(r.an.lag)); };
      r.step(0.3, (_, dt) => { r.a.yaw += 22 * dt; }); assert.ok(lag < 0.01, `${tag}: turn treated as snap`);
      r.a.yaw += 2.5; r.step(0.1); assert.ok(lag > 0.05, `${tag}: snap eased`);
    });
    for (const [name, want] of [['duel:2', 'counter_a_up_v'], ['throw:180', 'throw_shoulder_v'], ['knock:sweep', 'knockdown_swept']]) await withScene(name, async s => {
      const t = track(s, () => s.S.e); await s.step(1.6, () => { t.each(); assert.ok(finite(s.an(s.S.e)) && finite(s.an(s.S.a))); });
      assert.ok(t.seen.includes(want), `${tag} ${name}: ${t.seen.join()}`);
    });
    await withRig({}, r => {
      r.step(0.2); r.ctx.dist = TUNE.lodFarM + 10; let n = 0; const ev = r.an.evaluate.bind(r.an); r.an.evaluate = (...a) => { n++; ev(...a); };
      r.step(2); assert.ok(n >= 20 && n <= 34, `${tag}: ${n} distant updates`);
    });
  });
});

test('hitches, pauses and bad frame times are survived', () => withRig({ spawn: { held: { handR: 'pistol' } } }, r => {
  r.drive(4); r.a.aim = { yaw: 0.5, pitch: 0.2, w: 1 }; r.step(0.5);
  r.a.anim('pistol_fire'); r.a.flinch = { dir: [1, 0, 0], k: 1, seq: 1 };
  for (const dt of [0, -1, NaN, undefined, 1e-6, 0.25, 5, 0.1, 0]) { r.an.update(dt, r.a, r.ctx); assert.ok(finite(r.an), `dt ${dt}`); }
  r.a.ragdoll = { impulse: [3, 3, 0], t: 0 };
  for (let i = 0; i < 40; i++) { r.an.update(i % 2 ? 0.25 : 0.004, r.a, r.ctx); assert.ok(finite(r.an)); }
}));

test('phones get the same animation as desktops', async () => {
  const low = await createAnim({ assets, tier: 'low' });
  await withRig({}, r => {
    const an = low.bind(fakeFig(), r.a); r.ctx.dist = 10; let n = 0; const ev = an.evaluate.bind(an); an.evaluate = (...a) => { n++; ev(...a); };
    for (let i = 0; i < 30; i++) an.update(1 / 30, r.a, r.ctx);
    assert.equal(an.lod, 0); assert.equal(n, 30);
  });
  // decoded frames from earlier chapters are handed back
  for (const c of Object.values(low.lib.clips)) c.decode();
  await low.preload(['counter_a']); await low.preload(['counter_a']);
  const held = Object.values(low.lib.clips).reduce((s, c) => s + c.bytes, 0);
  assert.ok(held <= TUNE.decodedMobileMB * 1048576 && low.lib.get('counter_a_up_v').q && low.sample('kick_axe', 0.2));
  low.dispose(); assert.ok(Object.values(low.lib.clips).every(c => !c.q));
});

test('packs load without DecompressionStream and avoid APIs Safari lacks', async () => {
  const buf = await assets.buffer('assets/anim/core.mxa'), native = await inflate(buf);
  const D = globalThis.DecompressionStream; globalThis.DecompressionStream = undefined;
  try { assert.deepEqual(Buffer.from(await inflate(buf)), Buffer.from(native)); } finally { globalThis.DecompressionStream = D; }
  const dir = resolve(import.meta.dirname, '../../../games/the-matrix/anim');
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const src = readFileSync(resolve(dir, f), 'utf8');
    assert.ok(!/\(\?<[=!]|requestIdleCallback|deviceMemory|OffscreenCanvas|\.findLast|\.toSorted|\.toReversed|Object\.groupBy|withResolvers|structuredClone|document\.|window\./.test(src), f);
  }
});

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

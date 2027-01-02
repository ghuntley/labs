// node --test tests/big-lebowski/anim/anim.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cast, mod } from '../cast/harness.mjs';
import { line, speak, prepare, listen, hush, run, boxes, FLOOR, sofa, table, place } from './talk.mjs';

const { A, make } = await cast(1);
await A.loadMoves('m'); await A.loadMoves('f');
const C = await mod('cast/index.js');
const { LIB, bank, sample, extra } = await mod('cast/anim/clips.js');
const { Pose } = await mod('cast/anim/skeleton.js');
const { STYLES, styleOf, readLine, HEAR } = await mod('cast/anim/styles.js');
const { ROOMS } = await mod('cast/anim/rooms.js');
const { MANNER } = await mod('cast/anim/manner.js');
const { MOVES } = await mod('cast/anim/animator.js');
const { MOODS } = await mod('core/moods.js');
const { fresh } = await mod('cast/anim/acting.js');

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const finite = f => [...f.an.pose.q, ...f.an.pose.p, ...f.an.pose.c].every(Number.isFinite);
const body = async (id, move = 'idle', key = id) => { const f = await make(id); f.an.reseed(key); f.play(move, 0); f.update(1 / 30); return f; };
/** How far the hands travel from the chest while `fn` runs. */
function travel(f, fn) {
  let sum = 0, last = null, jump = 0;
  fn(() => {
    const P = f.an.P, c = P.at('upperChest'), now = [0, 1].map(i => P.at(i ? 'handR' : 'handL').map((v, k) => v - c[k]));
    if (last) for (let i = 0; i < 2; i++) { const d = dist(now[i], last[i]); sum += d; jump = Math.max(jump, d); }
    last = now;
  });
  return { sum, jump };
}

test('every clip decodes and every style finds performances', () => {
  const P = new Pose();
  for (const k in LIB.clips) {
    const c = LIB.clips[k]; assert.ok(c.n >= 2 && c.fps > 0, k);
    for (const t of [0, c.dur / 2, c.dur]) { sample(c, t, P, 1); assert.ok([...P.q, ...P.p, ...P.c].every(Number.isFinite), k); }
    if (c.group) { assert.ok(Array.isArray(c.k) && Number.isFinite(c.e), k); assert.ok(extra(c, c.dur / 2, 0) >= 0); }
  }
  for (const s of 'mf') {
    for (const [n, S] of Object.entries(STYLES)) {
      assert.ok(S.use.some(g => bank(s, 'talk.' + g).length), `${s} ${n}`);
      assert.ok(bank(s, 'hear.' + HEAR[n]).length || bank(s, 'hear.calm').length);
    }
    for (const g of ['idle.calm', 'hear.calm', 'nod.yes', 'nod.no', 'fidget.stand', 'fidget.sit', 'do.shrug', 'do.chuckle', 'do.laugh']) assert.ok(bank(s, g).length, `${s} ${g}`);
    assert.ok(Object.keys(LIB.bank[s]).filter(k => k.startsWith('talk.')).reduce((n, k) => n + LIB.bank[s][k].length, 0) > 80, `${s} has many ways to talk`);
  }
  for (const m in MOODS) assert.ok(STYLES[styleOf(m)], m);
  for (const who in MANNER) for (const g of MANNER[who].act?.use || []) assert.ok(bank('m', 'talk.' + g).length, `${who} ${g}`);
  for (const n in ROOMS) assert.ok(MOVES[n], `room for ${n}`);
});

test('the manner of a line follows its mood and direction', () => {
  assert.equal(readLine(line('furious')).name, 'angry');
  assert.equal(readLine(line('calm', undefined, { note: 'whispering across the table' })).name, 'hush');
  assert.ok(readLine(line('furious')).amp > readLine(line('weary')).amp);
});

test('speakers gesture and settle again', async () => {
  for (const [id, mv] of [['walter', 'idle'], ['maude', 'idle'], ['donny', 'sit'], ['walter', 'sitForward'], ['dude', 'sitSlouch']]) {
    const f = await body(id, mv);
    assert.equal(C.acting(f, mv, f.perf), mv);
    hush(f, 1); f.an.act.fidgetIn = 99;
    const still = travel(f, e => run(f, 4, e));
    const said = travel(f, e => speak(f, line('excited'), e));
    assert.ok(said.sum > still.sum + 0.5, `${id} ${mv} gestures (${said.sum.toFixed(2)} against ${still.sum.toFixed(2)})`);
    assert.ok(said.jump < 0.3, `${id} ${mv} moves smoothly (${said.jump.toFixed(3)})`);
    hush(f, 2); assert.equal(f.an.act.w, 0); assert.ok(finite(f));
    f.dispose();
  }
  const f = await body('dude'); assert.equal(C.acting(f, 'bowlReady'), null); f.dispose();
});

test('the same line plays the same way, and two people differ', async () => {
  const play = async key => { fresh({}); const f = await body('donny', 'idle', key); speak(f, line('warm')); const c = f.an.act.voice.c?.name; f.dispose(); return c; };
  assert.equal(await play('a'), await play('a'));
  fresh({});
  const a = await body('man', 'idle', 'one'), b = await body('man', 'idle', 'two');
  assert.ok(a.an.act.bed.c !== b.an.act.bed.c || Math.abs(a.an.act.bed.t - b.an.act.bed.t) > 0.1);
  speak(a, line('warm', undefined, { dur: 1.5 })); speak(b, line('warm', undefined, { dur: 1.5 }));
  assert.notEqual(a.an.act.voice.c, b.an.act.voice.c);
  a.dispose(); b.dispose();
});

test('bodies prepare before a cued line and listeners react', async () => {
  const f = await body('brandt'); hush(f, 0.5);
  const l = line('earnest'); prepare(f, l, 0.8);
  assert.ok(f.an.act.att[10] > 0.5 && f.an.act.w > 0.2, 'ready');
  const c = f.an.act.voice.c; speak(f, l); assert.ok(f.an.act.mine.includes(c));
  hush(f, 1);
  let n = 0;
  for (let i = 0; i < 8; i++) { let hit = false; listen(f, line(i % 2 ? 'warm' : 'amused', undefined, { key: 'k' + i }), () => { if (f.an.act.nodT >= 0 || f.an.act.acc.c) hit = true; }); n += hit; hush(f, 0.3); }
  assert.ok(n >= 2, `reacts now and then (${n})`);
  f.dispose();
});

test('a hand holding something leaves the talking to the other', async () => {
  const THREE = await mod('gfx/three.js'), g = new THREE.Group(), b = new THREE.BoxGeometry(0.086, 0.1, 0.086); b.translate(0, 0.05, 0); g.add(new THREE.Mesh(b));
  const { propNow } = await mod('cast/anim/holding.js');
  for (const mv of ['idle', 'sit']) {
    const f = await body('walter', mv); f.carry('drink', g); f.setOverlay(f.gripOver); hush(f, 1);
    let worst = 1; speak(f, line('angry'), () => { worst = Math.min(worst, propNow(f.an.P, f.held.info).up[1]); });
    assert.ok(worst > 0.9, `${mv}: the drink stays level (${worst})`);
    f.dispose();
  }
});

test('every handled move survives conversation', async () => {
  const f = await body('dude');
  for (const n in ROOMS) {
    f.play(n, 0); speak(f, line('furious', undefined, { dur: 1, key: n }), null, 0.1); assert.ok(finite(f), n);
    listen(f, line('laugh', undefined, { dur: 1.3, key: n + '!' }), null, true, 0.1); assert.ok(finite(f), n);
  }
  f.play('idle', 0); hush(f, 0.5); f.play('point', 0.15, { restart: true }); run(f, 1.3); f.play('idle', 0.3); run(f, 0.5); assert.ok(finite(f));
  f.move(); f.speed = 1.2; speak(f, line('calm', undefined, { dur: 1.5 })); assert.ok(finite(f));
  f.dispose();
});

test('heads stay near where cameras expect them', async () => {
  const H = JSON.parse(fs.readFileSync(new URL('./heads.json', import.meta.url)));
  const off = [];
  for (const id in H) {
    const f = await body(id);
    for (const n in H[id]) {
      f.play(n, 0, { restart: true }); const s = [0, 0, 0];
      for (let i = 0; i < 30; i++) { f.update(0.1); const h = f.an.P.at('head'); for (let k = 0; k < 3; k++) s[k] += h[k] / 30; }
      // a real slump or lean carries the head further in depth than the old upright sitters did; cameras follow it
      const o = H[id][n], sat = /^sit/.test(n) && !/Ground|Bed/.test(n);
      const d = sat ? Math.max(Math.abs(s[0] - o[0]) * 1.6, Math.abs(s[1] - o[1]) * 1.4, Math.abs(s[2] - o[2]) * 0.8) : dist(s, o);
      if (d > (/talk|rant|Angry|proud/.test(n) ? 0.25 : sat ? 0.2 : 0.14)) off.push(`${id} ${n} ${d.toFixed(2)} [${s.map((v, k) => (v - H[id][n][k]).toFixed(2))}]`);
    }
    f.dispose();
  }
  assert.deepEqual(off, []);
});

const { WAYS } = await mod('cast/anim/seats.js');
const { survey } = await mod('cast/anim/contact.js');
const moveOf = w => (/^bar/.test(w) ? 'sitStool' : /^throne/.test(w) ? 'sitChair' : /^ride/.test(w) ? 'sitCar' : /^wheel/.test(w) ? 'drive' : WAYS[w].table ? 'sitTable' : 'sit');

test('the survey finds seats, backs, armrests and tables', () => {
  const R = survey(boxes(FLOOR, [-0.3, 0, -0.3, 0.3, 0.47, 0.25], [-0.3, 0, -0.36, 0.3, 0.9, -0.25], [0.3, 0, -0.3, 0.38, 0.68, 0.2], ...table(0.75, 0.35)), 0.45);
  assert.ok(Math.abs(R.seat - 0.47) < 0.01 && Math.abs(R.back + 0.25) < 0.01 && Math.abs(R.backTop - 0.43) < 0.02);
  assert.ok(R.rest[0] && !R.rest[1] && Math.abs(R.rest[0].y - 0.68) < 0.01);
  assert.ok(Math.abs(R.table.y - 0.75) < 0.01 && Math.abs(R.table.z - 0.35) < 0.01);
  assert.equal(survey(boxes(FLOOR), 0.45).seat, null);
});

test('every way of sitting holds together on every build', async () => {
  for (const id of ['walter', 'maude', 'donny']) {
    const f = await body(id);
    for (const w in WAYS) for (const mirror of [0, 1]) {
      const mv = moveOf(w); place(f, mv === 'sit' ? sofa() : []);
      f.params = { posture: w, mirror }; f.play(mv, 0, { restart: true }); run(f, 0.2, null, 0.1);
      assert.ok(finite(f), `${id} ${w}`); assert.equal(f.an.seat.style, w);
      const P = f.an.P, h = P.at('head');
      assert.ok(Math.abs(h[0]) < 0.15 && h[2] > -0.3 && h[2] < 0.4, `${id} ${w}: head at ${h}`);
      for (const b of ['footL', 'footR']) assert.ok(P.at(b)[1] > P.ankle - 0.03, `${id} ${w}: ${b} above the floor`);
      for (let i = 0; i < 2; i++) {
        const g = P.grip(i), T = f.an.seat.table;
        if (T && g[2] > T.z + 0.03) assert.ok(g[1] > T.y - 0.02 || g[1] < T.y - 0.12, `${id} ${w}: hand ${i} inside the table (${g})`);
      }
    }
    f.dispose();
  }
});

test('sitters use the table in front of them and differ from one another', async () => {
  const f = await body('walter', 'idle'); place(f, [...sofa(), ...table(0.75, 0.32)]); f.play('sit', 0); run(f, 0.5);
  assert.ok(WAYS[f.an.seat.style].table, f.an.seat.style);
  const on = [0, 1].filter(i => { const g = f.an.P.grip(i); return g[2] > 0.32 && g[1] > 0.74 && g[1] < 0.86; });
  assert.ok(on.length >= 1, 'a hand rests on the table');
  let low = 9; speak(f, line('angry'), () => { for (let i = 0; i < 2; i++) { const g = f.an.P.grip(i); if (g[2] > 0.36 && g[1] > 0.68) low = Math.min(low, g[1]); } });
  assert.ok(low > 0.72, `gestures stay above the table (${low})`);
  f.dispose();
  const seen = new Set(), d = await body('dude', 'idle');
  for (let i = 0; i < 12; i++) { place(d, sofa(), { spot: 's' + i }); d.play('sit', 0, { restart: true }); d.update(0.03); seen.add(d.an.seat.style + d.an.seat.flip); }
  assert.ok(seen.size >= 4, `variety (${[...seen]})`);
  // left alone long enough, a sitter shifts smoothly
  d.an.act.fidgetIn = 1e9; d.an.act.acc.c = null; d.an.act.accW = 0;
  d.an.seat.next = 0.1; const was = d.an.seat.style;
  const t = travel(d, e => run(d, 2.5, e));
  assert.notEqual(d.an.seat.style, was); assert.ok(t.jump < 0.08, `shifts smoothly (${t.jump})`);
  d.dispose();
});

test('a seated drinker rests the glass on the table', async () => {
  const THREE = await mod('gfx/three.js'), g = new THREE.Group(), b = new THREE.BoxGeometry(0.086, 0.1, 0.086); b.translate(0, 0.05, 0); g.add(new THREE.Mesh(b));
  const { propNow } = await mod('cast/anim/holding.js');
  const f = await body('dude', 'idle'); place(f, [...sofa(), ...table(0.76, 0.3)]);
  f.carry('drink', g); f.setOverlay(f.gripOver); f.play('sit', 0); run(f, 0.5);
  const h = f.held.info, now = propNow(f.an.P, h), foot = now.at[1] - (h.L - h.top);
  assert.ok(Math.abs(foot - 0.76) < 0.03 && now.up[1] > 0.98, `glass foot at ${foot}`);
  f.setOverlay('drink'); run(f, 0.8); f.setOverlay(f.gripOver); run(f, 1);
  assert.ok(Math.abs(propNow(f.an.P, h).at[1] - now.at[1]) < 0.03, 'and puts it back');
  f.dispose();
});

const { skinOf, CORE } = await mod('cast/anim/skin.js');
const { STROKES, strokeAt, measure } = await mod('cast/anim/shape.js');
const LEGS = [...CORE, 'shinL', 'shinR'];

test('resting hands touch what they rest on', async () => {
  const bad = [];
  for (const id of ['walter', 'dude', 'donny', 'maude']) {
    const f = await body(id), P = f.an.P, K = skinOf(P); f.an.act.fidgetIn = 1e9;
    for (const w in WAYS) {
      const mv = moveOf(w); if (mv === 'drive' || mv === 'sitChair') continue;
      place(f, mv === 'sit' ? sofa() : []); f.params = { posture: w }; f.play(mv, 0, { restart: true }); run(f, 0.2, null, 0.1);
      const T = f.an.seat.table;
      WAYS[w].arms.forEach((a, i) => {
        const g = P.grip(i), wr = P.at(i ? 'handR' : 'handL'), el = P.at(i ? 'foreArmR' : 'foreArmL'), say = m => bad.push(`${id} ${w} ${a}: ${m}`);
        if (/^(lap|lap2|lapLow|knee|knee2|rest|belly|ankle|shin|over|over2)$/.test(a)) {
          const d = K.dist(P, g, LEGS), dw = K.dist(P, wr, LEGS);
          if (d > 0.03) say(`floats ${d.toFixed(3)}`); if (d < -0.04 || dw < -0.03) say(`sinks ${d.toFixed(3)} ${dw.toFixed(3)}`);
        } else if (/^hang/.test(a)) {
          let d = 9; for (let u = 0; u <= 1; u += 0.1) d = Math.min(d, K.dist(P, el.map((v, k) => v + (wr[k] - v) * u), LEGS));
          if (d > K.fore + 0.02 || d < -0.01) say(`forearm ${d.toFixed(3)} off the thigh`);
        } else if (T && /^(fore|fore2|edge|fist)$/.test(a)) {
          if (g[1] - T.y > 0.09 || g[1] - T.y < -0.02) say(`${(g[1] - T.y).toFixed(3)} above the table`);
        }
      });
    }
    f.dispose();
  }
  assert.deepEqual(bad, []);
});

test('gestures keep to one hand, land on beats and suit the speaker', async () => {
  assert.ok(strokeAt([1], 0.85) < 0 && strokeAt([1], 1) > 0.99 && strokeAt([1], 3) === 0);
  for (const S of [...Object.values(STYLES), ...Object.values(MANNER).map(m => m.act || {})]) for (const h of S.hit || []) assert.ok(STROKES[h], h);
  assert.ok(measure(bank('m', 'talk.angry')[0]).hand.some(Boolean));
  const share = async (id, mood) => {
    fresh({}); const f = await body(id, 'idle'); place(f, sofa()); f.params = { posture: 'square' }; f.play('sit', 0); hush(f, 0.5);
    let on = 0, both = 0, n = 0, high = -9, hits = 0, inside = 9; const P = f.an.P, K = skinOf(P);
    for (let k = 0; k < 5; k++) {
      let hit = false;
      speak(f, line(mood, undefined, { key: 'g' + k }), () => {
        const a = f.an.act, up = a.arm.filter(v => v > 0.9).length; n++; if (up) on++; if (up > 1) both++; if (a.voice.hit) hit = true;
        for (let i = 0; i < 2; i++) if (a.arm[i] > 0.9) { const g = P.grip(i); high = Math.max(high, g[1] - P.at(i ? 'upperArmR' : 'upperArmL')[1]); inside = Math.min(inside, K.dist(P, g)); }
      });
      hits += hit; hush(f, 1.5);
    }
    f.dispose(); return { on: on / n, both: both / n, high, hits, inside };
  };
  const w = await share('walter', 'angry'), d = await share('dude', 'mellow');
  assert.ok(w.on > 0.6 && w.both < 0.25 && w.hits >= 2, `walter ${JSON.stringify(w)}`);
  assert.ok(d.on < w.on * 0.8 && d.high < w.high, `dude ${JSON.stringify(d)}`);
  assert.ok(w.inside > -0.02 && d.inside > -0.02, `hands stay out of the body ${w.inside} ${d.inside}`);
});

const { STANCES, HABIT } = await mod('cast/anim/stance.js');

test('people stand with their weight on one leg and their hands at rest', async () => {
  for (const r in HABIT) for (const n of HABIT[r]) assert.ok(STANCES[n], `${r} ${n}`);
  const bad = [];
  for (const id of ['dude', 'walter', 'donny', 'maude']) {
    const f = await body(id), P = f.an.P, K = skinOf(P); f.an.act.fidgetIn = 1e9;
    if (HABIT[id]) assert.ok(HABIT[id].includes(f.an.stance.cur.name));
    for (const n in STANCES) {
      f.params = { stance: n }; f.play('idle', 0, { restart: true }); run(f, 0.4, null, 0.1);
      assert.ok(finite(f), n); assert.equal(f.an.stance.cur.name, n);
      const S = STANCES[n], rise = P.at('thighL')[1] - P.at('thighR')[1];
      if (S.load >= 0.8 && rise < 0.012) bad.push(`${id} ${n}: hips level (${rise.toFixed(3)})`);
      if (Math.abs(P.at('footL')[1] - P.ankle) > 0.01) bad.push(`${id} ${n}: foot off the floor`);
      f.an.stance.kind.forEach((k, i) => {
        const d = K.dist(P, P.grip(i));
        if (/hip|belly|thumb/.test(k) && (d > 0.035 || d < -0.04)) bad.push(`${id} ${n} ${k}: ${d.toFixed(3)}`);
        if (k === 'hang' && d < -0.02) bad.push(`${id} ${n} hang: ${d.toFixed(3)}`);
      });
    }
    f.dispose();
  }
  assert.deepEqual(bad, []);
});

test('feet stay planted through talk and step when the weight shifts or the body turns', async () => {
  fresh({}); const f = await body('walter'); const P = f.an.P; f.an.act.fidgetIn = 1e9; f.an.stance.next = 1e9;
  f.params = { stance: 'planted' }; f.play('idle', 0, { restart: true }); hush(f, 0.5);
  const a = P.at('footL'); let slide = 0, hips = [9, -9], on = 0, both = 0, n = 0;
  for (let k = 0; k < 3; k++) speak(f, line('angry', undefined, { key: 's' + k }), () => {
    slide = Math.max(slide, dist(a, P.at('footL'))); const z = P.at('hips')[2]; hips = [Math.min(hips[0], z), Math.max(hips[1], z)];
    const up = f.an.act.arm.filter(v => v > 0.9).length; n++; if (up) on++; if (up > 1) both++;
  });
  assert.ok(slide < 0.005, `feet slide ${slide}`);
  assert.ok(hips[1] - hips[0] > 0.01, 'the hips take part');
  assert.ok(on / n > 0.6 && both / n < 0.3, `one hand leads (${on / n}, ${both / n})`);
  hush(f, 1.5);
  // shifting weight
  f.params = {}; const st = f.an.stance; st.asked = undefined; st.take('slump', true, false);
  let lift = 0; const t = travel(f, e => run(f, 2.5, g => { e(g); lift = Math.max(lift, P.at('footL')[1] - P.ankle, P.at('footR')[1] - P.ankle); }));
  assert.ok(lift > 0.015 && t.jump < 0.1, `steps over (${lift}, ${t.jump})`);
  assert.ok(P.at('thighR')[1] > P.at('thighL')[1]);
  // turning on the spot
  const world = () => { const p = P.at('footR'), c = Math.cos(f.root.rotation.y), s = Math.sin(f.root.rotation.y); return [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s]; };
  const w0 = world(); f.root.rotation.y = 0.1; run(f, 0.1);
  assert.ok(dist(w0, world()) < 0.005, 'a small turn leaves the foot where it was');
  for (let i = 0; i < 30; i++) { f.root.rotation.y += 0.04; f.update(1 / 30); }
  run(f, 1.5); assert.ok(finite(f) && Math.abs(P.at('footR')[1] - P.ankle) < 0.05);
  f.dispose();
});

test('called gestures aim at whoever is looked at and leave the eyes on them', async () => {
  const THREE = await mod('gfx/three.js');
  const f = await body('walter'), P = f.an.P; f.an.act.fidgetIn = 1e9;
  f.look = new THREE.Vector3(2, 1.6, 2); hush(f, 1);
  f.play('point', 0.15, { restart: true }); run(f, 0.5);
  const g = P.grip(0), s = P.at('upperArmL');
  assert.ok(g[0] - s[0] > 0.1 && g[2] - s[2] > 0.15, `points left with the left hand (${g})`);
  run(f, 1); f.play('idle', 0.3); run(f, 0.5);
  const d0 = P.dir('head', 0, 0, 1); let low = 0, side = 0;
  f.play('nod', 0.15, { restart: true }); run(f, 1, () => { const d = P.dir('head', 0, 0, 1); low = Math.min(low, d[1] - d0[1]); side = Math.max(side, Math.abs(d[0] - d0[0])); });
  assert.ok(low < -0.1 && side < 0.15, `nods while looking (${low}, ${side})`);
  for (const base of ['idle', 'sit']) for (const n of ['point', 'fist', 'shrug', 'nod', 'no', 'headshake', 'clap', 'laughOnce', 'offerUp']) {
    f.play(base, 0); run(f, 0.2, null, 0.1);
    if (base === 'sit') f.setOverlay(n); else f.play(n, 0.15, { restart: true });
    run(f, 1.2, null, 0.05); assert.ok(finite(f), `${base} ${n}`); f.setOverlay(null);
  }
  f.dispose();
});

test('a slump curves the back, bends the knees and keeps the chin down', async () => {
  const THREE = await mod('gfx/three.js');
  const f = await body('dude'), P = f.an.P; f.an.act.fidgetIn = 1e9;
  const pitch = b => -Math.asin(P.dir(b, 0, 0, 1)[1]);
  for (const w of ['sprawl', 'slouch', 'lounge2', 'drape']) {
    place(f, sofa()); f.look = null; f.params = { posture: w }; f.play('sitSlouch', 0, { restart: true }); run(f, 0.4, null, 0.1);
    for (const s of 'LR') assert.ok(dist(P.at('thigh' + s), P.at('foot' + s)) / P.legLen < 0.86, `${w}: knee ${s} bent`);
    assert.ok(pitch('upperChest') - pitch('spine') > 0.45 && pitch('chest') > pitch('spine') && pitch('upperChest') > pitch('chest'), `${w}: the back curves`);
    assert.ok(pitch('head') > -0.05, `${w}: chin down (${pitch('head')})`);
    f.look = new THREE.Vector3(1, 1.5, 1.5); run(f, 1, null, 0.1);
    assert.ok(pitch('head') > -0.12, `${w}: chin down while looking (${pitch('head')})`);
    assert.ok(P.at('head')[2] > P.at('neck')[2] + 0.04, `${w}: neck carried forward`);
  }
  f.dispose();
});

test('speakers turn partway with the torso and keep the head within reach of the body', async () => {
  const THREE = await mod('gfx/three.js');
  const yaw = (P, b) => { const d = P.dir(b, 1, 0, 0); return Math.atan2(-d[2], d[0]); };
  for (const [id, mv, a] of [['walter', 'sit', -1.3], ['dude', 'sitSlouch', 1.2], ['walter', 'idle', 1.3]]) {
    fresh({}); const f = await body(id); f.an.act.fidgetIn = 1e9;
    if (mv !== 'idle') { place(f, sofa()); f.params = { posture: mv === 'sit' ? 'square' : 'slouch' }; }
    f.play(mv, 0, { restart: true }); hush(f, 0.5);
    const P = f.an.P, h = P.at('head'), was = yaw(P, 'upperChest');
    f.look = new THREE.Vector3(h[0] + Math.sin(a) * 1.5, h[1] + 0.08, h[2] + Math.cos(a) * 1.5);
    let neck = 0, most = 0;
    speak(f, line('angry', undefined, { dur: 2.5 }), () => { const d = yaw(P, 'head'); neck = Math.max(neck, Math.abs(d - yaw(P, 'upperChest'))); most = Math.max(most, Math.abs(d)); });
    assert.ok((yaw(P, 'upperChest') - was) * Math.sign(a) > 0.15, `${id} ${mv}: the torso turns (${yaw(P, 'upperChest') - was})`);
    assert.ok(neck < 1.0, `${id} ${mv}: neck ${neck}`);
    if (mv !== 'idle') assert.ok(most < 1.1 && most > 0.5, `${id} ${mv}: head ${most}`);
    f.dispose();
  }
});

test('empty hands fall into a cascade from forefinger to little finger', async () => {
  const { cascade, fingerPose, HAND_POSES } = await mod('cast/anim/hands.js');
  const c = Float32Array.from([0.2, 0.3, 0.1, 0.4, 0.35, 1, 0.4, 0.5, 0.1, 0.9, 0.95, 1, 0.5, 0.8]);
  cascade(c, 0); cascade(c, 1);
  for (let i = 1; i < 4; i++) assert.ok(c[i + 1] > c[i], `cascade ${c}`);
  assert.ok(c[5] <= 0.41);
  assert.ok(c[8] < 0.2 && c[9] > 0.8, 'a point survives');
  const q = new Float32Array(60);
  for (const n in HAND_POSES) for (const s of [0, 1]) for (const k of [0, 0.5, 1]) assert.ok(fingerPose(q, HAND_POSES[n], 0, s, k).every(Number.isFinite), n);
  for (const mv of ['idle', 'sit']) {
    fresh({}); const f = await body('dude', mv); f.an.act.fidgetIn = 1e9; f.params = mv === 'idle' ? { stance: 'loose' } : { posture: 'slouch' }; f.play(mv, 0, { restart: true }); hush(f, 0.5);
    const k = f.an.pose.c;
    for (const o of [0, 7]) assert.ok(k[o + 4] - k[o + 1] > 0.1 && k[o + 5] < 0.5, `${mv}: idle fingers ${Array.from(k.slice(o, o + 7))}`);
    let flat = 0, n = 0;
    speak(f, line('warm'), () => { for (let i = 0; i < 2; i++) if (f.an.act.arm[i] > 0.9) { n++; if ((k[i * 7 + 2] + k[i * 7 + 3]) / 2 < 0.15 || k[i * 7 + 5] > 0.6) flat++; } });
    assert.ok(flat <= n * 0.1, `${mv}: stiff fingers in ${flat} of ${n}`);
    f.dispose();
  }
});

test('at the corner of a table the hands and the glass find its top', async () => {
  const THREE = await mod('gfx/three.js'), g = new THREE.Group(), b = new THREE.BoxGeometry(0.086, 0.1, 0.086); b.translate(0, 0.05, 0); g.add(new THREE.Mesh(b));
  const { propNow } = await mod('cast/anim/holding.js');
  const top = [-0.04, 0.72, 0.34, 1.2, 0.76, 1.1];
  const R = survey(boxes(FLOOR, ...sofa(0.43), top), 0.45);
  assert.ok(Math.abs(R.table.x0 + 0.04) < 0.06 && R.table.x1 > 0.6);
  const f = await body('dude'); f.an.act.fidgetIn = 1e9; place(f, [...sofa(0.43), top]);
  f.carry('drink', g); f.setOverlay(f.gripOver); f.params = { posture: 'forearms' }; f.play('sitTable', 0); run(f, 0.5);
  const P = f.an.P, cup = propNow(P, f.held.info).at, l = P.grip(0);
  for (const q of [cup, l]) assert.ok(q[0] > top[0] && q[2] > top[2] && q[1] > 0.74 && q[1] < 0.9, `on the table (${q})`);
  assert.ok(l[0] > cup[0] + 0.08, 'side by side');
  assert.ok(P.at('hips')[2] > 0 && P.at('hips')[0] > 0.02, `drawn up to it (${P.at('hips')})`);
  f.dispose();
});

const vessel = async (w, h) => { const THREE = await mod('gfx/three.js'), g = new THREE.Group(), b = new THREE.BoxGeometry(w, h, w); b.translate(0, h / 2, 0); g.add(new THREE.Mesh(b)); return g; };
const act = (f, n) => { if (f.an.cur.mv.seat) f.setOverlay(n); else { f.setOverlay(null); f.play(n, 0.15, { restart: true }); } };

test('a drink rises upright, meets the lips wherever the head is turned, and comes back', async () => {
  const THREE = await mod('gfx/three.js'), { propNow } = await mod('cast/anim/holding.js'), { rimNow, lipOf, course } = await mod('cast/anim/sip.js');
  assert.equal(course(0, 1.6).up, 0); assert.equal(course(0.8, 1.6).up, 1); assert.ok(course(1.6, 1.6).up < 1e-6);
  for (const [id, n, w, h, mv] of [['dude', 'drink', 0.086, 0.1, 'sitSlouch'], ['walter', 'beer', 0.062, 0.23, 'sit'], ['walter', 'beer', 0.062, 0.23, 'idle'], ['maude', 'soda', 0.09, 0.19, 'sitTable']]) {
    const f = await body(id), P = f.an.P; f.an.act.fidgetIn = 1e9;
    f.carry(n, await vessel(w, h)); f.setOverlay(f.gripOver);
    if (mv !== 'idle') place(f, sofa()); f.play(mv, 0, { restart: true });
    f.look = new THREE.Vector3(1.2, 1.3, 1.2); hush(f, 0.8);
    const H = f.held.info, home = propNow(P, H).at, C = course(0, 1.6);
    act(f, 'drink');
    let worst = 0, jump = 0, last = home, early = 1, turned = 0;
    run(f, 1.6, (f, t) => {
      const now = propNow(P, H); jump = Math.max(jump, dist(now.at, last)); last = now.at;
      if (t < C.a * 0.4) early = Math.min(early, now.up[1]);
      if (t > C.a + 0.05 && t < C.end - 0.05) { worst = Math.max(worst, dist(rimNow(P, H), lipOf(P, H))); const d = P.dir('head', 0, 0, 1); turned = Math.atan2(d[0], d[2]); }
    });
    assert.ok(worst < 0.01, `${id} ${n} ${mv}: rim ${worst} off the lips`);
    assert.ok(early > 0.97, `${id} ${n} ${mv}: lifted upright (${early})`);
    assert.ok(jump < 0.12, `${id} ${n} ${mv}: smooth (${jump})`);
    assert.ok(turned > 0.15, `${id} ${n} ${mv}: still half turned to company (${turned})`);
    if (mv === 'idle') f.play('idle', 0.3); f.setOverlay(f.gripOver); run(f, 0.8);
    assert.ok(dist(propNow(P, H).at, home) < 0.06, `${id} ${n} ${mv}: set down again`);
    for (const g of ['toast', 'drink']) { act(f, g); run(f, 0.6); f.setOverlay(f.gripOver); if (mv === 'idle') f.play('idle', 0.3); run(f, 0.5); assert.ok(finite(f)); }
    f.dispose();
  }
});

test('a slammed fist lands on what is there', async () => {
  const { landing } = await mod('cast/anim/beats.js');
  for (const [mv, B, on] of [['sit', [...sofa(), ...table()], 'table'], ['sit', sofa(), 'thigh'], ['sitChair', [], 'rest'], ['idle', [[-1, 0, 0.3, 1, 0.9, 1]], 'table']]) {
    const f = await body('walter'), P = f.an.P; f.an.act.fidgetIn = 1e9; place(f, B); f.play(mv, 0, { restart: true }); hush(f, 0.5);
    act(f, 'slam'); run(f, 0.5);
    const L = landing(P, f.an.A, 1), d = dist(P.grip(1), L.p);
    assert.equal(L.on, on); assert.ok(d < 0.09, `${mv} ${on}: ${d}`);
    f.dispose();
  }
  const f = await body('donny');
  for (const base of ['idle', 'sit']) for (const n of ['flinch', 'gasp', 'facepalm', 'eat', 'slam']) {
    f.play(base, 0); run(f, 0.2, null, 0.1); act(f, n); run(f, 0.6, null, 0.05); assert.ok(finite(f), `${base} ${n}`);
    if (n === 'facepalm') assert.ok(dist(f.an.P.grip(1), f.an.P.F('brow')) < 0.1, 'hand on the brow');
    run(f, 1, null, 0.1); f.setOverlay(null);
  }
  f.dispose();
});

test('emphatic gestures made standing reach chest height', async () => {
  fresh({}); const f = await body('walter', 'angry'), P = f.an.P; f.an.act.fidgetIn = 1e9; hush(f, 0.5);
  let sum = 0, n = 0;
  for (let k = 0; k < 3; k++) speak(f, line('furious', undefined, { key: 'e' + k }), () => { for (let i = 0; i < 2; i++) if (f.an.act.arm[i] > 0.9) { sum += P.grip(i)[1] - P.at(i ? 'upperArmR' : 'upperArmL')[1]; n++; } });
  assert.ok(n > 50 && sum / n > -0.15, `mean height from the shoulder ${sum / n}`);
  hush(f, 1); f.perf.mood = 'furious'; f.play('fist', 0.15, { restart: true }); let low = 9;
  run(f, 0.6, (f, t) => { if (t > 0.25) low = Math.min(low, Math.max(P.grip(0)[1], P.grip(1)[1]) - P.at('upperArmR')[1]); });
  assert.ok(low > -0.12, `fist ${low}`);
  f.dispose();
});

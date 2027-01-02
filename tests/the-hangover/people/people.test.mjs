// The cast's data and motion, checked without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { PEOPLE, CLIPS as CAT, FACES, MARKS, ITEMS } from '../../../games/the-hangover/js/core/catalog.js';
import { decode, inflateJS } from '../../../games/the-hangover/js/people/pack.js';
import { B, NB, NT, BONES, PAR, Frame } from '../../../games/the-hangover/js/people/rig.js';
import { Library } from '../../../games/the-hangover/js/people/motion.js';
import { Animator } from '../../../games/the-hangover/js/people/anim.js';
import { ACTS, MANNER, TALK, HOLDS, FIDGETS } from '../../../games/the-hangover/js/people/acting.js';
import { Face, EXPR, SHAPES, lipTrack } from '../../../games/the-hangover/js/people/face.js';
import { CLIP_INFO } from '../../../games/the-hangover/js/people/clips.js';
import { FEEL } from '../../../games/the-hangover/js/people/tuning.js';

const CLIPS = { ...CAT, ...CLIP_INFO };
const dir = fileURLToPath(new URL('../../../games/the-hangover/assets/people/', import.meta.url));
const raw = f => { const b = inflateSync(readFileSync(dir + f)); return new Uint8Array(b.buffer, b.byteOffset, b.length).slice(); };
const read = f => decode(raw(f));
const cast = JSON.parse(readFileSync(dir + 'cast.json', 'utf8'));
const lib = new Library(read('anims.bin'));
const entries = Object.entries(cast.cast).flatMap(([who, set]) => Object.entries(set).flatMap(([look, e]) => [].concat(e).map(x => ({ who, look, ...x }))));

function frame(who, look) {
  const e = entries.find(x => x.who === who && (!look || x.look === look)), b = read(`b/${[].concat(e.b)[0]}.bin`), h = read(`h/${[].concat(e.h)[0]}.bin`);
  return new Frame(b.J, b.h, b.fit, h.fit);
}
const actor = (o = {}) => ({ pos: [0, 0, 0], heading: 0, speed: 0, pose: 'idle', gait: '', act: null, hands: {}, marks: {}, reach: {}, data: {}, seat: null, line: null, ...o });
const run = (an, a, sec, ctx = {}) => { for (let t = 0; t < sec; t += 1 / 30) { if (a.act) a.act.t = Math.min(a.act.sec, a.act.t + 1 / 30); an.update(1 / 30, a, ctx); } };
const eye = an => an.rig.at([0, 0, 0], B.head, ...an.F.eye);
const finite = (an, what) => { for (let i = 0; i < NB * 4; i++) if (!Number.isFinite(an.rig.q[i])) assert.fail(`${what}: bad rotation on ${BONES[i >> 2]}`); for (let i = 0; i < 3; i++) assert.ok(Number.isFinite(an.rig.wp[i]) && Math.abs(an.rig.wp[i]) < 4, `${what}: root ${an.rig.wp[i]}`); };

test('every person and look has a head and a body', () => {
  assert.deepEqual(cast.bones, BONES); assert.deepEqual(cast.par, PAR);
  for (const who in PEOPLE) for (const look of PEOPLE[who].looks) assert.ok(cast.cast[who]?.[look], `${who}:${look} missing`);
  const seen = new Set();
  for (const e of entries) for (const [k, v] of [['h', e.h], ['b', e.b]]) for (const id of [].concat(v)) {
    const key = `${k}/${id}`; if (seen.has(key)) continue; seen.add(key);
    for (const f of [key + '.bin']) assert.ok(existsSync(dir + f), f);
    const pk = read(key + '.bin');
    for (const f of [pk.tex || key + '.webp', pk.nTex || key + '_n.webp', pk.hairTex, pk.cTex, pk.base && `h/${pk.base}.bin`, pk.fib, ...(pk.hd || []), ...(pk.files || [])]) if (f) assert.ok(existsSync(dir + f), f);
    if (k === 'b') assert.equal(pk.J.length, NB * 3);
    for (const m of pk.mesh) {
      const I = pk.v[m.k + '.i'], J = pk.v[m.k + '.j'];
      assert.equal(I.length, m.tris * 3); assert.ok(I.every(i => i < m.n), key);
      if (m.lod) assert.ok(pk.v[m.k + '.l'].every(i => i < m.n), key + ' lod');
      if (m.mid) { assert.ok(pk.v[m.k + '.d'].every(i => i < m.n), key + ' mid'); assert.ok(m.mid < 9000, `${key} ${m.k}: ${m.mid} triangles on phones`); }
      assert.ok(J.every(j => j < NB), key + ' joints');
      for (const s of m.sh || []) assert.ok(SHAPES.includes(s), s);
    }
  }
});

test('the fallback inflater agrees with zlib', () => {
  const f = `h/${[].concat(entries[0].h)[0]}.bin`, z = new Uint8Array(readFileSync(dir + f));
  assert.deepEqual(inflateJS(z), raw(f));
});

test('every clip, expression, mark and item is covered', async () => {
  for (const c in CLIPS) { assert.ok(ACTS[c], `clip ${c}`); assert.ok(CLIPS[c].sec > 0, `length of ${c}`); }
  for (const f of FACES) assert.ok(EXPR[f], `face ${f}`);
  for (const i of ITEMS) assert.ok(HOLDS[i], `hold for ${i}`);
  for (const f of FIDGETS) assert.ok(ACTS[f] && CLIPS[f]);
  const srcs = [];
  for (const c in ACTS) { const d = ACTS[c]; if (d.src && typeof d.src !== 'function') srcs.push(...[].concat(d.src)); if (d.face) assert.ok(EXPR[d.face], d.face); if (d.still) assert.ok(ACTS[d.still]); }
  for (const m of Object.values(MANNER)) { srcs.push(...[].concat(m.idle || [], m.sit || [], m.dance || [], (m.gaits || []).map(g => g[0]), Object.values(m.talk || {}).flat())); }
  srcs.push(...Object.values(TALK).flat());
  for (const s of srcs) assert.ok(lib.get(s), `motion ${s}`);
  for (const c in CLIP_INFO) { assert.ok(CAT[c] && CLIP_INFO[c].hit < CLIPS[c].sec); }
  const src = ['gear.js', 'index.js'].map(f => readFileSync(new URL(`../../../games/the-hangover/js/people/${f}`, import.meta.url), 'utf8')).join('');
  for (const m of MARKS) assert.ok(src.includes(`'${m}'`), `mark ${m}`);
});

test('every clip poses every build without breaking', () => {
  FEEL.on.fidget = false;
  for (const who of ['phil', 'alan', 'tracy', 'kid'].filter(w => cast.cast[w])) {
    const F = frame(who), an = new Animator(lib, F, { who, fem: PEOPLE[who].build === 'f', build: PEOPLE[who].build, seed: 5 });
    an.chestAt = [0, 1, 0.3];
    for (const c in CLIPS) {
      const info = CLIPS[c]; an.reset();
      const a = actor({ hands: { R: 'beer' } });
      if (info.loop) { a.pose = c; if (/walk|jog|run|sneak|limp|push|drag/.test(c)) a.speed = 1.5; run(an, a, 0.4); finite(an, c); a.speed = 0; run(an, a, 0.3); }
      else { run(an, a, 0.1); a.act = { clip: c, t: 0, sec: info.sec, rate: 1, hold: info.hold, loop: false, upper: info.upper, n: 1 }; for (let i = 0; i < 6; i++) { run(an, a, info.sec / 6); finite(an, `${who} ${c}`); } }
      finite(an, `${who} ${c}`);
      if (who === 'phil' && !info.loop) { a.pose = 'sit'; a.seat = 0.45; a.fixed = true; a.act = { ...a.act, t: 0, n: 2, upper: true }; run(an, a, info.sec * 0.5); finite(an, `seated ${c}`); }
    }
  }
  FEEL.on.fidget = true;
});

test('eyes land where the camera looks for them', () => {
  FEEL.on.fidget = false;
  for (const who of ['phil', 'alan', 'doug', 'tracy'].filter(w => cast.cast[w])) {
    const F = frame(who), k = F.k, an = new Animator(lib, F, { who, seed: 2 });
    const at = (o, want, tol = 0.16) => { an.reset(); run(an, actor(o), 0.5); const e = eye(an); assert.ok(Math.abs(e[1] - want[0]) < tol, `${who} ${o.pose || o.act?.clip}: eye height ${e[1].toFixed(2)}, wanted ${want[0].toFixed(2)}`); if (want[1] != null) assert.ok(Math.abs(e[2] - want[1]) < 0.25, `${who} ${o.pose || o.act?.clip}: eye depth ${e[2].toFixed(2)}, wanted ${want[1].toFixed(2)}`); };
    at({ pose: 'idle' }, [F.h * 0.93, 0], 0.1);
    for (const seat of [0.45, 0.6]) for (const pose of ['sit', 'sit_table', 'sit_talk', 'sit_cuffed']) at({ pose, seat, fixed: true }, [seat + 0.78 * k, 0]);
    for (const pose of ['sit_drive', 'sit_ride']) at({ pose, seat: 0.3, fixed: true }, [0.3 + 0.78 * k, 0]);
    at({ pose: 'sit_floor', seat: 0, fixed: true }, [0.8 * k, 0]);
    for (const pose of ['lie', 'lie_front', 'lie_couch']) at({ pose, seat: 0.02, fixed: true }, [0.22, -0.65 * k], 0.2);
    at({ pose: 'down' }, [0.25, -0.6 * k]);
    for (const pose of ['kneel', 'cower', 'crouch']) at({ pose }, [1.15 * k], 0.2);
    for (const c in CLIPS) if (CLIPS[c].hold && c !== 'lie_down') at({ act: { clip: c, t: CLIPS[c].sec, sec: CLIPS[c].sec, hold: true, done: true, n: 1 } }, [0.25, -0.6 * k]);
  }
  FEEL.on.fidget = true;
});

test('getting up remembers which way the body lay, and strikes land on time', () => {
  const F = frame('phil'), an = new Animator(lib, F, { who: 'phil', seed: 1 }), a = actor();
  run(an, a, 0.2);
  a.act = { clip: 'fall_front', t: 0, sec: 1.2, hold: true, n: 1 }; run(an, a, 1.3); a.act.done = true;
  a.act = { clip: 'get_up', t: 0, sec: 2, n: 2 }; run(an, a, 0.1);
  assert.equal(an.act.name, 'get_up_front');
  run(an, a, 1.7); assert.ok(eye(an)[1] > 1.5);
  an.reset(); a.act = null; run(an, a, 0.3);
  a.act = { clip: 'punch', t: 0, sec: 0.6, n: 3 }; let best = 0, when = 0;
  for (let i = 0; i < 36; i++) { a.act.t += 1 / 60; an.update(1 / 60, a, {}); const z = an.rig.wp[B.handR * 3 + 2]; if (z > best) { best = z; when = a.act.t; } }
  assert.ok(Math.abs(when - 0.25) < 0.08, `punch lands at ${when}`);
});

test('walking follows speed and gaze follows its target', () => {
  const F = frame('phil'), an = new Animator(lib, F, { who: 'phil', seed: 1 }), a = actor({ speed: 1.5 });
  run(an, a, 1); assert.ok(an.moveW > 0.9);
  a.speed = 0; run(an, a, 1); assert.ok(an.moveW < 0.05);
  a.gaze = [3, 1.6, 1]; a.gazePoint = () => a.gaze; run(an, a, 1.5); assert.ok(an.yaw > 0.8);
  a.reach = { R: [-0.2, 1.3, 0.45] }; run(an, a, 1); const p = an.rig.grip([0, 0, 0], 1); assert.ok(Math.hypot(p[0] + 0.2, p[1] - 1.3, p[2] - 0.45) < 0.12);
});

test('faces speak, blink and emote', () => {
  const f = new Face(3); f.bind(SHAPES); const open = SHAPES.indexOf('open'), blink = SHAPES.indexOf('blink');
  let blinked = 0; for (let i = 0; i < 400; i++) blinked = Math.max(blinked, f.update(1 / 30, 'neutral', 1, null, 0, 0, null, 0)[blink]);
  assert.ok(blinked > 0.7);
  const line = { text: 'Where is the car?', t: 0.3, sec: 1.5, viseme: 'aa', mood: 'neutral', power: 2 };
  for (let i = 0; i < 10; i++) f.update(1 / 30, 'neutral', 1, null, 0, 0.8, line, 0);
  assert.ok(f.w[open] > 0.25 && f.w[open] < 0.6);
  line.viseme = 'oo'; for (let i = 0; i < 15; i++) f.update(1 / 30, 'neutral', 1, null, 0, 0.8, line, 0);
  assert.ok(f.w[SHAPES.indexOf('oo')] > 0.25);
  assert.ok(lipTrack('mama mia').list.some(v => v.v === 'mm'));
  assert.equal(NT, 22);
});

test('generic people vary with their seed and match their voice', async () => {
  const { resolve, wanted } = await import('../../../games/the-hangover/js/people/casting.js');
  for (const who of ['man', 'woman', 'teen']) {
    const look = PEOPLE[who].looks[0], seen = new Set();
    for (let s = 0; s < 20; s++) seen.add(JSON.stringify(resolve(cast, who, look, s)));
    assert.ok(seen.size > 8, `${who} varies`);
    assert.deepEqual(resolve(cast, who, look, 4), resolve(cast, who, look, 4));
    assert.ok(wanted(cast, who).length >= 2);
  }
  for (let s = 0; s < 10; s++) { assert.ok(resolve(cast, 'teen', 'school', s, { voice: 'teen2' }).f); assert.ok(!resolve(cast, 'teen', 'school', s, { voice: 'teen1' }).f); }
  const a = resolve(cast, 'man', 'guest', 1), b = resolve(cast, 'man', 'guest', 1, { taken: new Set([a.h]) });
  assert.notEqual(a.h, b.h);
  assert.ok(resolve(cast, 'nobody', 'x', 1).h);
});

test('crowds: pinned extras stay put, sit at the right height and play any clip', async () => {
  const { Throng, Bakery, KINDS, CB, samplePose } = await import('../../../games/the-hangover/js/people/extras.js');
  const pk = read('crowd.bin'), bk = new Bakery(lib, pk.frames);
  assert.ok(existsSync(dir + 'crowd.webp'));
  for (const k in KINDS) for (const f of [...KINDS[k].wear.map(w => w[0]), KINDS[k].staff].filter(Boolean)) {
    const m = pk.figs[f]; assert.ok(m, f); assert.ok(m.tris < 2600, `${f} has ${m.tris} triangles`);
    const J = pk.v[m.k + '.j'], W = pk.v[m.k + '.w'];
    for (let i = 0; i < m.n; i++) { assert.ok(J[i * 4] < CB); if (W[i * 3]) assert.ok(J[i * 4 + 1] < CB); }
  }
  const T = new Throng(12, { kind: 'casino', area: [0, 0, 10, 10], y: 0.5, seed: 3 });
  assert.ok(T.list.every(e => e.pos[1] === 0.5 && e.pos[0] >= 0 && e.pos[0] <= 10));
  const clips = ['idle', 'talk', 'clap', 'cheer', 'deal', 'sit', 'sit_table', 'sit_eat', 'sit_talk', 'wave', 'nonsense'];
  clips.forEach((c, i) => T.set(i, [i, 1, 2], 0.5, c));
  assert.equal(T.list[4].fig, 'm_deal');
  for (let i = 0; i < 100; i++) T.update(0.05, () => 1.3);
  clips.forEach((c, i) => assert.deepEqual([T.list[i].pos, T.list[i].heading], [[i, 1, 2], 0.5]));
  T.set(99, [0, 0, 0], 0, 'idle');
  const out = new Float32Array(CB * 12), hipY = (fr, c, seat) => { samplePose(bk.get(fr, c, seat), 0.5, out, 0); const J = bk.F[fr].J; return out[4] * J[0] + out[5] * J[1] + out[6] * J[2] + out[7]; };
  assert.equal(T.seat, 0.6); assert.equal(new Throng(1, { kind: 'wedding' }).seat, 0.45);
  for (const fr of ['m', 'f']) {
    assert.ok(Math.abs(hipY(fr, 'sit', 0.6) - hipY(fr, 'sit', 0.45) - 0.15) < 0.03);
    for (const c of [...clips, 'walk', 'dance', 'knockdown', 'lie']) { const b = bk.get(fr, c, 0.45, 1); assert.ok(b.m.every(Number.isFinite), c); }
    assert.ok(bk.get(fr, 'walk').speed > 0.7);
  }
});

test('crowds: loose extras stroll inside their area', async () => {
  const { Throng } = await import('../../../games/the-hangover/js/people/extras.js');
  const T = new Throng(20, { kind: 'street', area: [-10, -10, 10, 10], seed: 2 }), start = T.list.map(e => [...e.pos]);
  for (let i = 0; i < 400; i++) T.update(0.05, () => 1.3);
  assert.ok(T.list.some((e, i) => Math.hypot(e.pos[0] - start[i][0], e.pos[2] - start[i][2]) > 2));
  assert.ok(T.list.every(e => Math.abs(e.pos[0]) < 12 && Math.abs(e.pos[2]) < 12));
  const S = new Throng(30, { kind: 'street', area: [15, -220, 20, 220], seed: 2 });
  for (let i = 0; i < 200; i++) S.update(0.05, () => 1.3, 100 + i * 0.5);
  assert.ok(S.list.every(e => Math.abs(e.pos[2] - 200) < FEEL.crowdWrapM + 5 && e.pos[0] > 13 && e.pos[0] < 22));
});

test('every head speaks with the same restraint', async () => {
  const { decodeMesh } = await import('../../../games/the-hangover/js/people/model.js');
  const { measureMouth } = await import('../../../games/the-hangover/js/people/face.js');
  const heads = [...new Set(entries.flatMap(e => [].concat(e.h)))];
  for (const h of heads) {
    let pk = read(`h/${h}.bin`); while (pk.base) pk = read(`h/${pk.base}.bin`);
    const m = decodeMesh(pk, pk.mesh.find(x => x && !x.alpha));
    const gape = pk.gape || measureMouth(m.attrs.ppM.array, m.shapes, pk.fit);
    assert.ok(gape.open !== 0.016 && gape.open > 0.005 && gape.open < 0.04, `${h}: mouth opens ${gape.open}`);
    const f = new Face(1); f.bind(m.shapes.list.map(s => s.name), gape, !!pk.real);
    const parted = (viseme, mood, face) => {
      f.snap = true; const w = f.update(1 / 30, face, 1, null, 0, 1, { text: 'ha', t: 0.5, sec: 2, viseme, mood, power: 3 }, 0);
      return ['open', 'oo', 'ee', 'sneer'].reduce((s, n) => s + w[SHAPES.indexOf(n)] * gape[n], 0);
    };
    const aa = parted('aa', 'neutral', 'neutral');
    assert.ok(aa > FEEL.mouthOpenM * 0.6 && aa < FEEL.mouthOpenM * 1.3, `${h}: aa ${aa}`);
    for (const v of ['aa', 'oo', 'ee']) assert.ok(parted(v, 'shouting', 'shocked') < (pk.real ? 0.024 : 0.02), `${h}: shouted ${v}`);
  }
});

test('aligned speech drives every viseme, closes on M and moves the brows', async () => {
  const { VISEMES, estimateTrack, lipsState, sampleLips } = await import('../../../games/the-hangover/js/core/lips.js');
  const { VISEME } = await import('../../../games/the-hangover/js/people/speech.js');
  const pk = read('h/phil.bin'); assert.ok(pk.real, 'phil has a fitted head');
  const names = pk.mesh[0].sh, at = (w, n) => w[SHAPES.indexOf(n)];
  const gap = w => Object.entries(pk.gape).reduce((s, [n, g]) => s + at(w, n) * g, 0);
  const hold = (vis, mood = 'neutral', face = 'neutral', have = names, real = true) => {
    const tr = estimateTrack('hello', 2), i = VISEMES.indexOf(vis); tr.segs = [{ t0: 0, t1: 2, i, v: vis }]; tr.env.fill(0.8); tr.beats = [];
    const f = new Face(2); f.bind(have, real ? pk.gape : null, real);
    return f.update(1 / 30, face, 1, null, 0, 0.8, { text: 'hello', t: 1, sec: 2, mood, power: 3, lips: sampleLips(tr, 1, lipsState(tr)) }, 0);
  };
  const seen = new Set();
  for (const v of VISEMES) {
    assert.ok(VISEME[v], v); const w = hold(v); assert.ok(w.every(Number.isFinite), v);
    seen.add(Array.from(w, x => x.toFixed(2)).join());
    assert.ok(gap(hold(v, 'shouting', 'shocked')) < 0.026, `shouted ${v} ${gap(hold(v, 'shouting', 'shocked'))}`);
    assert.ok(hold(v, 'neutral', 'neutral', SHAPES.slice(0, 20), false).every(Number.isFinite));
  }
  assert.equal(seen.size, VISEMES.length);
  assert.ok(gap(hold('aa')) > 0.007 && gap(hold('aa')) < 0.016, `aa ${gap(hold('aa'))}`);
  assert.ok(gap(hold('PP', 'neutral', 'shocked')) < 0.003 && at(hold('PP'), 'mm') > 0.8);
  assert.ok(at(hold('U'), 'oo') > 0.2 && at(hold('FF'), 'ff') > 0.4);
  // a whole line, with a listener
  const text = 'Where the hell is my car, man? I really need that car!', tr = estimateTrack(text, 4), line = { id: 'x', text, t: 0, sec: 4, mood: 'excited', power: 3, lips: lipsState(tr) };
  const f = new Face(3), o = new Face(4); f.bind(names, pk.gape, true); o.bind(names, pk.gape, true);
  let nod = 0, heard = 0;
  for (let t = 0; t < 4; t += 1 / 30) { line.t = t; sampleLips(tr, t, line.lips); f.update(1 / 30, 'grin', 1, null, 0, 0.5, line, 0, { yaw: 0 }); nod = Math.max(nod, Math.abs(f.nod) + Math.abs(f.tilt)); heard = Math.max(heard, at(o.update(1 / 30, 'neutral', 1, null, 0, 0, null, 0, { yaw: 0, heard: line }), 'smileL')); }
  assert.ok(nod > 0.01, 'the head beats'); assert.ok(heard > 0.05, 'the listener reacts');
});

test('seated hands rest on the table, the lap or the wheel', async () => {
  const THREE = await import('../../../games/the-hangover/vendor/three.js');
  const { findTable, findWheel } = await import('../../../games/the-hangover/js/people/around.js');
  const room = new THREE.Group(), top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 1), new THREE.MeshStandardMaterial());
  top.position.set(5, 0.74, 3); top.rotation.y = 1; room.add(top);
  // a sitter 0.4 m from the edge, facing the table
  const h = 1, pos = [5 - Math.sin(h) * 0.9, 0, 3 - Math.cos(h) * 0.9], table = findTable([room], null, pos, h, 0.45);
  assert.ok(table && Math.abs(table.y - 0.76) < 0.005, JSON.stringify(table));
  assert.ok(Math.abs(table.edge[0] - 0.4) < 0.04 && Math.abs(table.edge[1] - 0.4) < 0.04);
  assert.equal(findTable([room], null, pos, h + Math.PI, 0.45), null);

  const live = new THREE.Group(), root = new THREE.Group(), steer = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.16)), host = { id: 'car' };
  steer.position.set(0.4, 0.86, 0.53); root.add(steer); live.add(root); root.userData.car = { t: host, root, ready: true, parts: { steer } };
  const wheel = findWheel(live, host, [0.4, 0.2, 0.1], 0);
  assert.ok(Math.abs(wheel.y - 0.66) < 1e-6 && Math.abs(wheel.z - 0.43) < 1e-6);

  for (const who of ['phil', 'alan', 'tracy']) {
    const an = new Animator(lib, frame(who), { who, seed: 4 }); let t = table;
    an.around = { table: () => t, wheel: () => wheel };
    const grips = o => { an.reset(); run(an, actor({ seat: 0.45, fixed: true, ...o }), 0.5); return [0, 1].map(s => an.rig.grip([0, 0, 0], s)); };
    for (const g of grips({ pose: 'sit_table' })) assert.ok(g[1] > 0.75 && g[1] < 0.83 && g[2] > 0.4, `${who} table hand ${g}`);
    t = null;
    for (const g of grips({ pose: 'sit_table' })) assert.ok(g[1] > 0.5 && g[1] < 0.75, `${who} lap hand ${g}`);
    for (const g of grips({ pose: 'sit_drive', seat: 0.3, ride: { host } })) assert.ok(Math.abs(Math.hypot(g[0], g[1] - wheel.y) - wheel.r) < 0.05 && Math.abs(g[2] - wheel.z) < 0.08, `${who} wheel hand ${g}`);
  }
});

test('crowded scenes spend detail and shadows on the nearest and most important', async () => {
  const { budget } = await import('../../../games/the-hangover/js/people/detail.js');
  const fig = (d, rank, o = {}) => ({ dist: d, real: d, seen: true, rank, star: false, lod: 0, casts: false, groomed: rank === 0, ...o });
  const L = [fig(3, 0), fig(3.5, 2), fig(8, 2), fig(7, 0), fig(7, 2, { star: true }), fig(4, 0, { seen: false }), fig(10, 0, { seen: false })];
  for (let i = 0; i < 12; i++) L.push(fig(5 + i, i % 3));
  budget(L, 2);
  assert.deepEqual(L.slice(0, 4).map(f => [f.wantFar, f.wantCast]), [[0, true], [0, true], [1, false], [0, true]]);
  assert.ok(L[4].wantCast && !L[6].wantCast);
  const two = [fig(4, 0, { seen: false }), fig(10, 0, { seen: false })]; budget(two, 2); assert.ok(two[0].wantCast && !two[1].wantCast);
  assert.ok(L.filter(f => !f.wantFar).length <= FEEL.fullDetailMax[2] && L.filter(f => f.wantCast).length <= FEEL.shadowMax[2]);
  assert.ok(L.filter(f => f.wantSoft).length <= FEEL.softHairMax[2]);
  budget(L, 0); assert.ok(L.every(f => !f.wantCast && !f.wantSoft));
});

test('the carrier and satchel fit the body that wears them', async () => {
  const { decodeMesh } = await import('../../../games/the-hangover/js/people/model.js');
  const { buildGear, chestFit } = await import('../../../games/the-hangover/js/people/gear.js');
  for (const who of ['alan', 'assistant', 'phil']) {
    const e = entries.find(x => x.who === who), pk = read(`b/${[].concat(e.b)[0]}.bin`), m = decodeMesh(pk, pk.mesh[0]), F = frame(who), at = chestFit(F, m);
    assert.ok(at[2] > F.front - 0.05 && at[2] < Math.max(F.front, F.belly) + 0.12, `${who}: chest socket at ${at[2]}`);
    for (const g of ['carrier', 'satchel']) {
      const geo = buildGear(F, { [g]: 1 }, at, m);
      assert.ok(geo.attributes.position.array.every(Number.isFinite) && geo.index.count > 300, `${who} ${g}`);
    }
  }
});

test('hands follow the grip each item declares', async () => {
  const { GRIPS, holdOf, learnGrip } = await import('../../../games/the-hangover/js/people/holds.js');
  const src = new URL('../../../games/the-hangover/js/props/itemdata.js', import.meta.url);
  if (existsSync(src)) { const { ITEM_DATA } = await import(src); for (const id in ITEM_DATA) if (GRIPS[id]) assert.equal(GRIPS[id][0], ITEM_DATA[id][0], `grip of ${id}`); }
  assert.equal(learnGrip('mystery', 'hang', 0.02, [-0.1, -0.4, -0.2, 0.1, 0, 0.2]).hang, true);
  assert.equal(holdOf('mystery').grip, 'hang'); delete HOLDS.mystery;
  const an = new Animator(lib, frame('phil'), { who: 'phil', seed: 1 });
  run(an, actor({ hands: { R: 'map' } }), 0.5);
  const l = an.rig.grip([0, 0, 0], 0), r = an.rig.grip([0, 0, 0], 1);
  assert.ok(an.itemAt.w > 0.9 && Math.abs(l[0] - r[0] - 0.34) < 0.06, 'both hands on the edges of a map');
});

test('crowds: staff wear one livery and keep to their posts', async () => {
  const { Throng } = await import('../../../games/the-hangover/js/people/extras.js');
  for (const kind of ['staff', 'waiter', 'valet']) {
    const T = new Throng(8, { kind, area: [0, 0, 20, 20], seed: 4 });
    assert.equal(T.kind, kind);
    assert.ok(T.list.every(e => /wait|valet|deal/.test(e.fig) && !e.lead));
    assert.ok(new Set(T.list.filter(e => /valet/.test(e.fig)).map(e => e.t1)).size <= 1);
  }
  assert.equal(new Throng(1, { kind: 'tourist', dress: 'valet' }).kind, 'valet');
});

test('eyes jump in saccades, scan a face and blink quickly shut', async () => {
  const { Gaze } = await import('../../../games/the-hangover/js/people/gaze.js');
  const { rng } = await import('../../../games/the-hangover/js/people/rig.js');
  const G = new Gaze(rng(4));
  G.jump(0.05, 0); const small = G.dur; G.jump(0.4, 0); assert.ok(G.dur > small && G.dur < 0.15, 'longer saccades take longer');
  G.hold = 9; for (let i = 0; i < 12; i++) G.move(1 / 60, 0, 0); assert.ok(Math.abs(G.x - 0.4) < 1e-6);
  const spots = new Set(); G.hold = 0;
  for (let i = 0; i < 60 * 30; i++) { G.move(1 / 60, 1, 0); if (G.jumped) { spots.add(G.spot); assert.ok(Math.abs(G.tx) < 0.05 && G.ty > -0.09 && G.ty < 0.02); } }
  assert.ok(spots.size >= 3, 'the gaze visits eyes and mouth');
  G.startBlink(); const L = []; for (let i = 0; i < 40; i++) L.push(G.lids(1 / 100));
  const shut = L.indexOf(1), open = L.findIndex((b, i) => i > shut && b < 0.05);
  assert.ok(shut > 3 && shut < 12 && open - shut > shut, `blink closes at ${shut}, opens by ${open}`);
});

test('real strand grooms grow from their guides', async () => {
  const { growFibres, bindFibres } = await import('../../../games/the-hangover/js/people/fibres.js');
  const { decodeMesh } = await import('../../../games/the-hangover/js/people/model.js');
  for (const h of ['phil', 'alan']) {
    const pk = read(`h/${h}.bin`); assert.ok(pk.fib?.startsWith('hd/'), h + ' has a strand groom for desktop tiers');
    assert.ok(pk.mesh.find(m => m.alpha).under, 'cards remain beneath the strands');
    const g = read(pk.fib), F = growFibres(g, 0.2), P = F.attrs.position.array;
    const want = g.sets.reduce((s, x) => s + x.n * 0.2, 0); assert.ok(Math.abs(F.strands - want) < want * 0.05 + 5);
    assert.ok(P.every(Number.isFinite)); assert.ok(F.index.array.every(i => i < P.length / 3));
    for (let i = 0; i < P.length; i += 3) assert.ok(Math.abs(P[i + 1] - pk.fit.eye[1]) < 0.6 && Math.abs(P[i]) < 0.4, 'strands stay on the head');
    const W = F.attrs.skinWeight.array; for (let i = 0; i < W.length; i += 4) assert.equal(W[i] + W[i + 1], 255);
    const b = bindFibres(F, decodeMesh(pk, pk.mesh[0]));
    if (h === 'alan') { const n = F.follow.reduce((s, x) => s + x, 0); assert.ok(b.to.filter(i => i >= 0).length > n * 0.8, 'beard strands follow the face'); }
  }
});

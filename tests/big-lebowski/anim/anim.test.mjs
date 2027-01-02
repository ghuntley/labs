// node --test tests/big-lebowski/anim/anim.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cast, mod } from '../cast/harness.mjs';
import { line, speak, prepare, listen, hush, run } from './talk.mjs';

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
      const d = dist(s, H[id][n]); if (d > (/talk|rant|Angry|proud/.test(n) ? 0.25 : 0.14)) off.push(`${id} ${n} ${d.toFixed(2)} [${s.map((v, k) => (v - H[id][n][k]).toFixed(2))}]`);
    }
    f.dispose();
  }
  assert.deepEqual(off, []);
});

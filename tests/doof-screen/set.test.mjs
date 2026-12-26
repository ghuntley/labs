import test from 'node:test';
import assert from 'node:assert/strict';
import { BAR, BEAT, CALLS, END, HZ, RED, battery, buy, deck, multiplier, nudge, onBeat,
  parts, price, reward, startSet, step, sweet, switchMeme } from '../../games/doof-screen/set.js';
import { formats } from '../../games/progress.js';

const stock = formats['doof-screen'].initial;
const set = (changes = {}, seed = 17) => startSet({ ...stock.upgrades, ...changes }, seed);
const steer = s => Math.abs(s.tilt + .22 * s.speed) > .18 ? -Math.sign(s.tilt + .22 * s.speed) : 0;
function run(s, control, ticks = END) {
  for (let i = 0; !s.end && i < ticks; i++) step(s, control(s));
  return s;
}

test('one minute, five phases, every animation, both variants and no repeated targets', () => {
  const calls = new Set();
  assert.equal(END / HZ, 60);
  for (let seed = 0; seed < 40; seed++) {
    const s = set({}, seed);
    assert.deepEqual(s.bars, set({}, seed).bars);
    assert.equal(s.bars.length, CALLS);
    s.bars.forEach(({ call, id, phase }, i) => {
      assert.equal(phase, Math.floor(i/6));
      assert.notEqual(s.bars[i-1]?.id, id);
      assert.ok(deck[id].calls.includes(call));
      calls.add(call);
    });
    assert.equal(s.bars.filter(b => b.bank !== null).length, 6);
  }
  assert.deepEqual([...calls].sort(), ['Bounce','Breakdown','Camera pan','Drop','Fakeout','Groove','Hype','Laser peak']);
});

test('tap and hold have inertia; opposite pressure arrests a lean; tape damps it', () => {
  const s = set(), taped = set({ tape: 3 });
  for (const u of [s,taped]) {
    nudge(u, 1); assert.equal(u.tilt, 0); assert.ok(u.speed > 0);
    run(u, () => 0, 40);
  }
  assert.ok(s.tilt > taped.tilt && taped.tilt > 0);
  const lean = s.tilt;
  run(s, () => -1, 30); assert.ok(s.speed < 0 && s.tilt < lean);
  const pushed = run(set(), () => 1, 50);
  assert.ok(!sweet(pushed)); assert.equal(multiplier(pushed), 1);
  assert.ok(sweet(s)); assert.equal(multiplier(s), 2);
});

test('bass, crowd and wind disturbances move an unattended rig; a sustained shove can crash it', () => {
  const s = set();
  assert.deepEqual(new Set(s.bars.map(b => b.event)), new Set(['','Bass drop','Gust','Surge']));
  run(s, () => 0); assert.ok(s.bonks > 0); assert.ok(s.end);
  for (const sign of [-1, 1]) {
    const crashed = run(set(), () => sign);
    assert.equal(crashed.end, 'crash'); assert.equal(crashed.bonks, 1);
    assert.equal(Math.sign(crashed.tilt), sign);
  }
});

test('one red excursion costs one heart, breaks a combo, rebounds and grants recovery time', () => {
  const s = set();
  switchMeme(s, s.cue.id);
  for (let n = 1; n <= 3; n++) {
    s.tilt = RED; s.speed = 0;
    step(s); assert.equal(s.bonks, n); assert.equal(s.streak, 0); assert.equal(s.longest, 1);
    if (n < 3) {
      assert.ok(!s.end); run(s, () => 0, Math.ceil(s.recoverySec * HZ));
      assert.equal(s.bonks, n); assert.ok(s.tilt < .7 && s.speed < 0);
    }
  }
  assert.equal(s.end, 'bonks'); assert.ok(s.juice < 85);
});

test('Perfect window wraps the pulse, Good works between beats; every switch changes pixels but pays only once', () => {
  for (const offset of [0, 12, 13, 30, 47, 48, 59]) {
    const s = set(); s.tick = 2*BEAT + offset; s.juice = 40;
    const perfect = offset <= 12 || offset >= 48;
    assert.equal(onBeat(s), perfect);
    switchMeme(s, s.cue.id);
    assert.equal(s.hit, perfect ? 'Perfect' : 'Good');
    assert.equal(s.score, perfect ? 360 : 240);
    assert.equal(s.juice, perfect ? 43 : 40);
    const score = s.score;
    for (let id = 0; id < 4; id++) { switchMeme(s, id); assert.equal(s.live, id); }
    assert.equal(s.score, score); assert.equal(s.hits, 1); assert.equal(s.mates, 1);
  }
});

test('three matches build the multiplier, wrong and missed calls reset current streak only', () => {
  const s = set();
  for (let i=0; i<3; i++) { switchMeme(s, s.cue.id); run(s, steer, BAR); }
  assert.equal(s.mates, 2); assert.equal(s.streak, 3); assert.equal(multiplier(s), 4);
  switchMeme(s, (s.cue.id+1)%4); assert.equal(s.streak, 0); assert.equal(s.hit, '');
  switchMeme(s, s.cue.id); assert.equal(s.streak, 1); assert.equal(s.mates, 2);
  run(s, steer, BAR*2);
  assert.equal(s.streak, 0); assert.equal(s.longest, 3); assert.equal(s.hits, 4);
});

test('upright doubles score, longer poles and brighter panels increase both passive and called hype', () => {
  const s = set(), off = set(), rig = set({ pole: 1, panels: 1 });
  off.tilt = .6;
  for (const u of [s, off, rig]) switchMeme(u, u.cue.id);
  assert.equal(s.score, 2*off.score); assert.ok(rig.score > s.score * 1.28);
  for (const u of [s, rig]) run(u, () => 0, 90);
  assert.ok(rig.hype > s.hype * 1.28);
});

test('battery drains, indicators are percentages, a caught bank charges only once and never overfills', () => {
  const s = set({ bank: 2 });
  assert.equal(s.capacity, 130); assert.equal(battery(s), 100);
  run(s, steer, BAR*4); assert.ok(battery(s) < 100 && s.bank !== null);
  s.tilt = s.bank; const charge = s.juice;
  step(s); step(s); assert.equal(s.catches, 1); assert.equal(s.bank, null);
  assert.ok(s.juice > charge + 11 && s.juice < charge + 12);
  s.juice = 129; switchMeme(s, s.cue.id); assert.equal(s.juice, 130);
  const flat = run(set(), steer); assert.equal(flat.end, 'battery'); assert.equal(flat.juice, 0);
  assert.ok(flat.tick < END);
});

test('stock is winnable, even at 4 control decisions per second; results freeze at sunrise', () => {
  for (const levels of [0, 3]) for (let seed=0;seed<16;seed++) {
    const s = set({ pole: levels, tape: levels, panels: levels, bank: levels }, seed);
    let input = 0;
    run(s, u => {
      if (u.tick%BAR === 0) switchMeme(u, u.cue.id);
      if (u.tick%30 === 0) input = steer(u);
      return input;
    });
    assert.equal(s.end, 'sunrise'); assert.equal(s.longest, CALLS);
    assert.equal(s.mates, 15); assert.equal(s.perfect, CALLS);
    assert.equal(s.score, Math.floor(s.hype)+1000);
    assert.ok(s.score <= 150000 && s.earned > 240);
    const frozen = structuredClone(s);
    nudge(s, 1); step(s, -1); switchMeme(s, 0);
    assert.deepEqual(s, frozen);
  }
});

test('only completed sets pay, records never decrease, purchases are immutable and cap at level three', () => {
  const s = set(); assert.equal(reward(stock, s), stock);
  run(s, () => 1);
  const payout = reward(stock, s);
  assert.equal(payout.credits, 30); assert.equal(payout.best, s.score);
  assert.deepEqual(buy(payout, 'tape').upgrades, { ...stock.upgrades, tape: 1 });
  assert.equal(buy(stock,'pole'), stock); assert.equal(buy(payout,'bogus'), payout);
  const rich = { ...stock, credits: 1e6, best: 99000, streak: 30 };
  assert.deepEqual(reward(rich, s), rich);
  let next = rich;
  for (const [id] of parts) {
    for (let n=0; n<3; n++) {
      const prev = next; next = buy(prev, id);
      assert.equal(next.credits, prev.credits - price(n)); assert.equal(next.upgrades[id], n+1);
      assert.ok(formats['doof-screen'].valid(next));
    }
    assert.equal(buy(next,id), next);
  }
});

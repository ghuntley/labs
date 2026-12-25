import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { layout, block, height, ground, upcoming, overlap, contact, truckX, phase, LANE, LIP, HEIGHT,
  OPEN, DECK, ROOF, PERIOD } from '../../games/gapshift/js/course.js';
import { racer, TICK, step, TOP, moveFor, comboName, unsafe, score } from '../../games/gapshift/js/race.js';
import { encode, decode, interpolate } from '../../games/gapshift/js/net.js';
import { registry } from '../../services/realtime/registry.mjs';

const mode = registry.get('gapshift').liveModes['convoy-v1'];
const approx = (a,b,epsilon = 1e-6) => assert.ok(Math.abs(a - b) < epsilon, `${a} ≠ ${b}`);
function run(input, until, count = 1600, epoch = 0) {
  const r = racer();
  for (let i = 1; i <= count && !r.crash && !until(r); i++) step(r, input(r,i), epoch + i * TICK);
  return r;
}
const tow = r => ({ tuck: !r.green && !r.launch, jump: r.green && !r.armed });
test('seeded sectors are independent of seeks, seams, order and eviction', () => {
  const a = block(3);
  for (let i = 0; i < 60; i++) {
    const c = block(i);
    assert.deepEqual(layout(i), c);
    assert.equal(c.gates.length, i % 3 === 2 ? 2 : 1);
    assert.equal(!!c.kicker, c.gates.length === 1);
    assert.equal(c.bales.length, 3);
    for (const g of c.gates) {
      assert.deepEqual(upcoming(g.s - 40), g);
      assert.equal(height(g.s - 15), height(g.s + 15));
      approx(ground(g.s - LIP - .000001, g.x), HEIGHT);
      approx(ground(g.s + LIP + .000001, g.x), HEIGHT);
      assert.equal(ground(g.s - LIP - .1, g.x + 1.4), 0);
      assert.ok(g.width <= .85 && g.width >= .4);
      if (g.index >= 10) assert.equal(g.width, .4);
    }
  }
  assert.deepEqual(block(3), a);
  assert.deepEqual(layout(2 ** 32 + 43), block(2 ** 32 + 43));
  assert.notEqual(layout(2 ** 32 + 43).gates[0].offset, layout(43).gates[0].offset);
});
test('opposed moving interiors intersect for the analytic window, including off-axis and wrap', () => {
  for (const id of [0, 2, 4, 10, 48]) for (const g of block(id).gates) {
    approx(phase(g, g.offset + 100 * PERIOD), 0);
    approx(overlap(g,g.offset).width, g.width);
    approx(truckX(g,g.offset+.2,1) + truckX(g,g.offset+.2,-1), g.x*2);
    for (const dx of [-.71,0,.67]) for (let i = -55; i <= 55; i++) {
      const t = g.offset + i * .0101, x = g.x + dx;
      const inside = [-1,1].every(l => Math.abs(x - truckX(g, t, l)) < OPEN/2);
      assert.equal(overlap(g,t,x).margin > 0, inside);
      approx(overlap(g,t,x).width, g.width - 2*Math.abs(dx)/g.speed);
    }
  }
});
test('both lanes reject cabs, bulkheads and vertical clipping, not open air', () => {
  const g = upcoming(0);
  for (const lane of [-1,1]) {
    const r = { s: g.s + LANE * lane, x:g.x, air:1.8 };
    assert.equal(contact(g,g.offset,r), '');
    assert.equal(contact(g,g.offset-g.width/2-1/g.speed,r), 'Cab strike');
    assert.equal(contact(g,g.offset+g.width/2,r), 'Bulkhead');
    assert.equal(contact(g,g.offset,{...r,air:DECK}), 'Deck strike');
    assert.equal(contact(g,g.offset,{...r,air:ROOF-1.89}), 'Canopy strike');
  }
});
test('no input misses, tow builds charge, releasing on green makes a clean boosted flight at any start phase', () => {
  assert.match(run(() => ({}), () => false).reason, /Too slow/);
  for (let i = 0; i < 96; i++) {
    let signalled = false, v = 0;
    const r = run(p => {
      if (p.green && !p.armed) { signalled = true; assert.equal(p.charge, 1); assert.ok(p.tow); v = p.v; }
      return tow(p);
    }, p => p.cleared, 1550, 1740000000 + (i * PERIOD / 96));
    assert.ok(signalled && r.cleared === 1, `phase ${i}: ${r.reason}`);
    assert.ok(r.v > v && r.v <= TOP && r.boost && r.margin > 0 && r.bank > 0);
  }
});
test('no brake control, S and down mean flip; neither speed nor charge respond to a brake field', async () => {
  const input = await readFile(new URL('../../games/skyspine/js/input.js', import.meta.url), 'utf8');
  assert.match(input, /KeyS: 'flip', ArrowDown: 'flip', KeyF: 'flip'/);
  assert.doesNotMatch(input, /brak/i);
  assert.doesNotMatch(await readFile(new URL('../../games/gapshift/index.html', import.meta.url), 'utf8'), /brak/i);
  const normal = run(tow, p => p.s > 80);
  const other = run(p => ({...tow(p), brake:true, flip:true}), p => p.s > 80);
  assert.deepEqual(normal, other);
});
test('a release pops once and a full tuck increases jump height', () => {
  const tap = run((p,i) => ({jump:i === 1}), p => p.vy < 0);
  const charged = run((p,i) => ({tuck:i < 100, jump:i === 100}), p => p.vy < 0);
  assert.ok(tap.flight && tap.air > .7 && charged.air > tap.air * 1.8);
  const miss = run((p,i) => ({tuck:true, steer:i < 60 ? 0 : 1}), () => false);
  assert.equal(miss.reason, 'Off the road');
});
test('direction at tap picks each family; rotation stays independent from tricks', () => {
  const r = racer();
  assert.deepEqual([{}, {tuck:true}, {stickY:-1}, {steer:-1}, {steer:1}].map(k => moveFor(r,k,true)),
    ['backflip','frontflip','frontflip','corkLeft','corkRight']);
  const list = Array.from({length:6}, () => (r.lastTrick = moveFor(r,{},false)));
  assert.deepEqual(list, ['tailwhip','barspin','tabletop','superman','noHander','nacNac']);
  assert.equal(moveFor(r,{stickY:1},false),'noHander');
  assert.equal(moveFor(r,{stickY:-1},false),'barspin');
  assert.equal(moveFor(r,{steer:1},false),'superman');
  assert.equal(moveFor({...r,lastTrick:'tabletop'},{steer:-1},false),'nacNac');
  const stunt = run(p => ({...tow(p), flip:true, trick:true}), p => p.cleared);
  assert.equal(stunt.bonus,'Tunnel stunt');
  assert.ok(stunt.chain >= 16 && stunt.bank > 10000 && score(stunt) > stunt.bank);
});
test('a kicker supports double flips but a late committed flip bails without banking', () => {
  const r = run(p => p.s > 138 ? { flip:true } : tow(p), p => p.s > 170 && !p.flight, 2400);
  assert.equal(r.bonus,'Double Backflip');
  assert.equal(r.chain,2);
  assert.equal(comboName(['tailwhip','backflip','backflip']), 'Tailwhip + Double Backflip');
  assert.ok(unsafe({flip:'frontflip',flipPhase:0.5}));
  const late = run((p,i) => ({ jump:i === 1, flipTap:i === 42 ? {} : null }), () => false);
  assert.equal(late.reason, 'Upside down');
  assert.equal(late.points,0);
});
test('the staggered convoys remain hittable down to 0.40s even with stunt boosts', () => {
  const r = run(p => {
    const d = p.gate.s - p.s;
    return { ...tow(p), trick:true, steer:d < 49 && d > -11 ? (p.gate.x-p.x)*1.25 : -p.x*.75 };
  }, p => p.cleared === 100, 180000);
  assert.equal(r.cleared,100, `${r.reason} at ${r.s}`);
  assert.ok(r.s > 18000);
});
test('the closed 8-seat wire format accepts full chains, wraps identical flips, rejects clocks and rewinds', () => {
  const r = run(p => ({...tow(p), flip:true, trick:true}), p => p.flip && p.trick);
  const packet = encode(r,1), o = decode(packet);
  assert.equal(mode.max, 8); assert.ok(mode.validate(packet));
  for (const k of ['s','air','x','v','phase','flipPhase']) approx(o[k],r[k],.006);
  assert.equal(o.trick,'tailwhip'); assert.equal(o.flip,'backflip');
  assert.ok(JSON.stringify({...packet,run:99999999,s:Number.MAX_SAFE_INTEGER}).length <= 256);
  for (const change of [{clock:1},{trick:'forged'},{s:1},{air:0},{flipPhase:1001},{v:4000},{crash:1}]) {
    assert.equal(mode.validate({...packet,...change},packet),false);
  }
  const retry = encode(racer(),2);
  assert.ok(mode.validate(retry,packet));
  assert.equal(interpolate(o,decode(retry),.3).s, 0);
  const pose = interpolate({...o,flipPhase:.96},{...o,flipPhase:.04},.5);
  assert.ok(pose.flipPhase < .001 || pose.flipPhase > .999);
});

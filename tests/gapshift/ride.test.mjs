import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { layout, block, height, ground, upcoming, overlap, contact, truckX, passAt, phase, LANES, LANE, LIP, HEIGHT,
  OPEN, DECK, ROOF, GRIP, HALF, REACH, door } from '../../games/gapshift/js/course.js';
import { racer, TICK, step, TOP, moveFor, comboName, unsafe, score } from '../../games/gapshift/js/race.js';
import { encode, decode, interpolate } from '../../games/gapshift/js/net.js';
import { registry } from '../../services/realtime/registry.mjs';

const mode = registry.get('gapshift').liveModes['convoy-v1'];
const approx = (a,b,epsilon = 1e-6) => assert.ok(Math.abs(a - b) < epsilon, `${a} ≠ ${b}`);
function run(input, until, count = 1600, epoch = 0, start = {}) {
  const r = Object.assign(racer(epoch), start);
  for (let i = 1; i <= count && !r.crash && !until(r); i++) step(r, input(r,i), epoch + i * TICK);
  return r;
}
const tow = r => ({ tuck: !r.green && !r.armed, jump: r.green });
const truck = /^(Cab strike|Bulkhead|Deck strike|Side frame|Canopy strike|Wheel strike|Axle strike|Chassis strike)$/;
function wreck(r) {
  assert.equal(r.crash, 1);
  assert.match(r.reason, truck);
  assert.ok(Math.abs(r.s - r.gate.s) <= REACH + TOP*TICK, `contact at ${r.s}`);
  assert.equal(r.v, 0);
  assert.equal(r.cleared, 0);
  assert.equal(r.points, 0);
}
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
      if (g.index < 3) assert.equal(g.width, [.52,.44,.38][g.index]);
      else assert.ok(g.width >= .32 && g.width <= .36);
      assert.ok(g.speed > 21 && g.radius >= .30 && g.radius <= .45);
      if (g.index >= 3) assert.equal(g.radius, .30);
    }
  }
  const openings = [0,1,2].flatMap(i => block(i).gates);
  for (const [i, g] of openings.slice(1).entries()) {
    assert.ok(g.speed > openings[i].speed);
    assert.notEqual(g.beat, openings[i].beat);
    assert.notEqual(g.tow, openings[i].tow);
    assert.ok(Math.abs(g.x - openings[i].x) > .6);
  }
  assert.deepEqual(block(3), a);
  assert.deepEqual(layout(2 ** 32 + 43), block(2 ** 32 + 43));
  assert.notEqual(layout(2 ** 32 + 43).gates[0].offset, layout(43).gates[0].offset);
});
test('opposed moving interiors intersect once for the analytic window, including off-axis', () => {
  assert.deepEqual(LANES, [-1,1]);
  for (const id of [0, 2, 4, 10, 48]) for (const g of block(id).gates) {
    approx(phase(g, g.offset + 100 * g.beat), 100 * g.beat);
    approx(overlap(g,g.offset).width, g.width);
    approx(truckX(g,g.offset+.2,1) - truckX(g,g.offset+.2,-1), .4*g.speed*g.direction);
    assert.equal(overlap(g,g.offset,g.x+GRIP+g.radius+.01).width, 0);
    for (const dx of [-.61,0,.67]) for (let i = -55; i <= 55; i++) {
      const t = g.offset + i * .0101, x = g.x + dx;
      const inside = [-1,1].every(l => Math.abs(x - truckX(g, t, l)) < OPEN/2);
      assert.equal(overlap(g,t,x).margin > 0, inside);
      approx(overlap(g,t,x).width, OPEN/g.speed - 2*Math.abs(g.lead + g.direction*dx/g.speed));
    }
  }
});
test('each semi has solid ends, cab, sliding side frames, deck, roof and running gear', () => {
  for (const g of [upcoming(0), block(2).gates[1]]) for (const lane of [-1,1]) {
    const r = { s: g.s + LANE * lane, x:g.x, air:1.9 };
    const at = u => g.offset + lane*g.lead - u/g.speed;
    assert.equal(contact(g,at(0),r), '');
    assert.equal(contact(g,at(10),r), 'Cab strike');
    for (const side of [-1,1]) {
      assert.equal(contact(g,at(side*7),r), 'Bulkhead');
      const frame = { ...r, s:r.s + side*HALF, x:g.x + side*(g.radius+.01) };
      assert.equal(contact(g,at(0),frame), 'Side frame');
      assert.equal(contact(g,at(0),{ ...frame, x:g.x + side*(g.radius-.01) }), '');
      approx(Math.abs(door(g,g.x,lane*g.direction,side)), GRIP + g.radius);
    }
    assert.equal(contact(g,at(0),{...r,air:DECK}), 'Deck strike');
    assert.equal(contact(g,at(0),{...r,air:ROOF-1.92}), 'Canopy strike');
    assert.equal(contact(g,at(-4),{...r,s:r.s+lane*2.2,air:0}), 'Wheel strike');
    assert.equal(contact(g,at(-4),{...r,air:0}), 'Axle strike');
    assert.equal(contact(g,at(0),{...r,air:0}), 'Chassis strike');
    assert.equal(contact(g,at(0),{...r,air:5}), '');
    assert.equal(contact(g,at(0),{...r,s:g.s-6}), '');
  }
});
test('one server-clock pass has no leading or trailing trucks, even at the former cab spacing', () => {
  const g = upcoming(0), epoch = 1740000000;
  const at = passAt(g, epoch);
  approx(passAt(g, at - .01), at);
  for (const lane of LANES) {
    const gate = { ...g, at }, r = { s: g.s + LANE * lane, x: g.x, air: 0 };
    const centre = at + lane * g.lead;
    assert.equal(contact(gate, centre, r), 'Chassis strike');
    for (const dx of [-19.5, 19.5, 60]) {
      const t = centre + dx / g.speed;
      approx(truckX(gate, t, lane), g.x + lane * g.direction * dx, 1e-5);
      assert.equal(contact(gate, t, r), '');
    }
  }
});
test('riders on the same clock beat see one continuous pass regardless of release or steering', () => {
  const epoch = 1740000000, a = racer(epoch), b = racer(epoch);
  let at, last;
  for (let i = 1; !b.crash && i < 800; i++) {
    const t = epoch + i*TICK;
    step(a, tow(a), t);
    step(b, { tuck:true, steer:Math.sin(i/13)*.1 }, t);
    at ??= a.gate.at;
    approx(a.gate.at, at);
    approx(b.gate.at, at);
    const pos = LANES.map(lane => truckX(a.gate, t, lane));
    if (last) assert.ok(pos[0] >= last[0] && pos[1] <= last[1]);
    last = pos;
  }
  assert.ok(a.armed && !a.crash);
  wreck(b);
});
test('a frame sweeping across the bike between two clear samples still hits', () => {
  const g = upcoming(0), t = g.offset - g.lead;
  const a = {s:g.s-5, x:g.x+.6, air:2}, b = {...a,s:g.s-LANE};
  assert.equal(contact(g,t-.1,a), '');
  assert.equal(contact(g,t,b), '');
  assert.equal(contact(g,t,b,a,.1), 'Side frame');
});
test('held, wiggled or unpowered runs hit real trucks; the clock never pulls the bike to a slot', () => {
  wreck(run(() => ({}), () => false));
  const g = upcoming(0), speeds = new Set(), signals = new Set();
  for (let i = 0; i < 96; i++) {
    const epoch = 1740000000 + i*g.beat/96;
    const held = run((p,n) => {
      if (n === 260) speeds.add(`${p.s}:${p.v}`);
      assert.ok(!p.armed);
      return { tuck:true, steer:Math.sin(n/13)*.13 };
    }, () => false, 1200, epoch);
    wreck(held);
    let v = 0, go;
    const r = run((p,n) => {
      if (p.green && !go) { go = n; signals.add(n); assert.equal(p.charge, 1); assert.ok(p.tow); }
      if (p.launch) v = p.v;
      const jump = n === go + 24; // react after 200 ms
      return { tuck:!jump && !p.armed, jump };
    }, p => p.cleared, 1550, epoch);
    assert.ok(go && r.cleared === 1, `phase ${i}: ${r.reason}`);
    assert.ok(r.v > v && r.v <= TOP && r.boost && r.margin > 0 && r.bank > 0);
  }
  assert.equal(speeds.size, 1);
  assert.ok(signals.size > 60);
});
test('real release sweep: every green tick clears, red on either side hits the moving frame; no second shot', () => {
  const gates = [0,1,2,3].flatMap(i => block(i).gates);
  for (const g of gates) {
    // Start under full tow, beyond any bales on a short approach.
    const start = { gate:g, s:g.s - 54, x:g.x, v:g.tow, charge:1 };
    const epoch = g.offset - 81/g.tow + .125 + .201;
    const trail = [];
    run((p,i) => { trail[i] = {...p,combo:[]}; return {tuck:true}; }, p => p.launch, 1200, epoch, start);
    const first = trail.findIndex(p => p?.green), last = trail.findLastIndex(p => p?.green);
    assert.ok(first > 1);
    approx((last-first+1)*TICK,g.width,TICK);
    const times = [];
    for (let i = first-10; i <= last+10; i++) {
      const green = i >= first && i <= last;
      assert.equal(trail[i].green, green);
      const r = run((p,j) => {
        if (j > 1) assert.ok(!p.green && !p.tow);
        if (p.s < g.s && p.s + p.v*TICK >= g.s) times.push((i+j-2)*TICK + (g.s-p.s)/p.v);
        return { jump:j === 1 || j === 20, tuck:j > 1 && j < 20 };
      }, p => p.cleared, 1200, epoch+(i-1)*TICK, trail[i]);
      if (green) assert.equal(r.cleared, 1, `gap ${g.index+1} tick ${i}: ${r.reason}`);
      else {
        wreck(r);
        assert.match(r.reason, /Bulkhead|Cab strike/);
        assert.equal(Math.sign(r.s-g.s), i < first ? 1 : -1, 'early coasts into far rear, late meets near front');
      }
    }
    approx(times[0] - times.at(-1), (times.length-1)*TICK/2);
  }
});
test('centred and charged clears, lateral drift clips either jamb, bad height hits deck, roof or far lip', () => {
  for (const x of [-.48, .48]) {
    const r = run((p,i) => ({ ...tow(p), steer: i < 13 ? Math.sign(x) : 0 }), p => p.cleared);
    wreck(r);
    assert.equal(r.reason, 'Side frame');
    assert.ok(Math.abs(r.x-x) < .01);
  }
  // The first truck is already behind the bars when this turn reaches
  // the edge of the line. The far truck must still stop the rider.
  let go;
  const drift = run((p,i) => {
    if (p.green) go ??= i;
    const jump = i === go + 30;
    return { jump, tuck:!jump && !p.armed, steer:p.s > p.gate.s-9 ? 1 : 0 };
  }, p => p.cleared);
  wreck(drift);
  assert.equal(drift.reason, 'Side frame');
  assert.ok(drift.s > drift.gate.s + LANE);
  const g = upcoming(0), d = LIP + .01;
  const fly = (v, pop) => run(() => ({}), p => p.cleared, 500, g.offset-d/v,
    { gate:g, s:g.s-d, v, armed:true, pop });
  assert.equal(fly(18,1).cleared, 1);
  assert.equal(fly(18,.15).reason, 'Deck strike');
  assert.equal(fly(17,1).reason, 'Ramp lip');
  assert.equal(fly(23,1).reason, 'Canopy strike');
  // Dropping the tow before charging arrives long after both trucks have
  // left. No invisible following cab, and no credit for an empty road.
  const late = run((p,i) => ({tuck:i < 50,jump:i === 50}), p => p.cleared, 2500);
  assert.equal(late.reason, 'Missed window');
  assert.equal(late.cleared, 0);
  assert.equal(late.points, 0);
});
test('missing the next tow after the kicker meets a real truck on the second crossing', () => {
  const r = run(p => p.cleared ? {} : tow(p), () => false, 5000);
  assert.equal(r.cleared, 1);
  assert.equal(r.gate.index, 1);
  assert.match(r.reason, truck);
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
  const charged = run((p,i) => ({tuck:i < 100, jump:i === 100}), p => p.vy < 0, 400, 0, { s:195 });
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
test('100 changing lines and release rhythms remain reachable with human reaction time and stunt boosts', () => {
  let cue;
  const r = run((p,i) => {
    const d = p.gate.s - p.s;
    if (!p.green) cue = null;
    else cue ??= i;
    const jump = cue && i - cue === 21;
    return { jump, tuck:!jump && !p.armed, trick:true, steer:d < 55 && d > -10 ? (p.gate.x-p.x)*.92 : -p.x*.86 };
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

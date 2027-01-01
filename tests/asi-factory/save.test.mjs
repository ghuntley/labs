import test from 'node:test';
import assert from 'node:assert/strict';
import { Writer, Reader, packLayout, unpackLayout } from '../../games/asi-factory/js/codec.js';
import { EMPTY, validSave, decode, hasRun, hasR, LIMITS, MAX_CODE, MAX_SECS } from '../../games/asi-factory/js/record.js';
import { toSave, fromSave, encode, warm, roomLeft, fits } from '../../games/asi-factory/js/save.js';
import { Sim } from '../../games/asi-factory/js/sim.js';
import { R } from '../../games/asi-factory/js/tuning.js';
import { I, B, T, RI, ITEMS } from '../../games/asi-factory/js/data.js';
import { rng, GROUND } from '../../games/asi-factory/js/map.js';
import { SCENES, stage } from '../../games/asi-factory/js/stage.js';

const bytes = d => Buffer.byteLength(JSON.stringify(d));

test('bit writer round-trips fixed and variable integers', () => {
  const r = rng(4), vals = Array.from({ length: 500 }, (_, i) => (i < 20 ? i : Math.floor(r() * 100000)));
  const w = new Writer();
  for (const v of vals) w.vput(v, 3).put(v & 1023, 10).put(v & 1, 1);
  const rd = new Reader(w.done());
  for (const v of vals) { assert.equal(rd.vget(3), v); assert.equal(rd.get(10), v & 1023); assert.equal(rd.get(1), v & 1); }
  assert.ok(!rd.bad && rd.left < 6);
  const bad = new Reader('AAAA'); bad.vget(); assert.ok(bad.bad);
});

test('random layouts, loops and crossings survive packing', () => {
  const r = rng(11);
  for (let n = 0; n < 30; n++) {
    const belts = new Map(), blds = [];
    for (let i = 0; i < 300; i++) {
      const c = Math.floor(r() * 4096), d = Math.floor(r() * 4);
      belts.set(c, [d, r() < 0.1 ? (d + 1 + 2 * (i & 1)) % 4 : -1]);
    }
    [[100, 0], [101, 1], [165, 2], [164, 3]].forEach(([c, d]) => belts.set(c, [d, -1]));
    for (let i = 0; i < 40; i++) { const k = 1 + Math.floor(r() * 13); blds.push([i * 90, k, i & 3, hasR(k) ? i % 14 : -1, hasR(k)]); }
    const out = unpackLayout(packLayout(blds, belts), LIMITS);
    assert.deepEqual(out.blds, blds.map(b => b.slice(0, 4)));
    assert.deepEqual([...out.belts].sort((a, b) => a[0] - b[0]), [...belts].sort((a, b) => a[0] - b[0]));
  }
});

test('staged checkpoints are valid and round-trip exactly', () => {
  for (const [name, d] of Object.entries(SCENES)) {
    assert.ok(validSave(d), name);
    assert.ok(bytes(d) < 3072);
    const s = fromSave(d), L = decode(d.map);
    assert.equal(s.list.length - 1, L.blds.length, `${name}: every building restored`);
    assert.equal(s.beltList.length, L.belts.size);
    assert.deepEqual(toSave(s), d);
    const st = stage(name, { near: true, warm: 4 });
    assert.ok(validSave(toSave(st)));
  }
  assert.ok(validSave(toSave(stage('final', { warm: 1 }))));
});

test('a checkpoint keeps research, fleets in flight and career', () => {
  const s = new Sim(2);
  const fresh = toSave(s);
  assert.ok(validSave(fresh) && hasRun(fresh) && !hasRun(EMPTY));
  s.study(T.photonics); s.stock[I.d1] = 10; s.run(9);
  const d = toSave(s, { best: 900, wins: 2, top: 4 });
  assert.equal(d.stock[I.d1], 10 - s.prog[T.photonics]);
  assert.deepEqual([d.best, d.wins, d.top, d.v], [900, 2, 4, 2]);
  const back = fromSave(d);
  assert.equal(back.research, T.photonics); assert.equal(back.prog[T.photonics], s.prog[T.photonics]);

  const w = fromSave(SCENES.war);
  assert.ok(w.study(T.aegis));
  w.prog[w.research] = 7;
  const res = w.reserve;
  w.launch(8, res);
  const again = fromSave(toSave(w));
  assert.equal(again.research, w.research, 'post-awakening research survives');
  assert.equal(again.prog[w.research], 7);
  assert.deepEqual(again.reserve, res);
});

test('warming a loaded base fills belts without changing progress', () => {
  const s = fromSave(SCENES.mid), before = toSave(s);
  warm(s, 12);
  assert.deepEqual(toSave(s), before);
  assert.ok(s.lanes.some(l => l.items.length));
  assert.equal(s.events.length, 0);
});

test('the validator is closed and bounded', () => {
  const d = SCENES.war;
  for (const bad of [null, [], {}, 1, 'x', { ...d, mute: 1 }]) assert.equal(validSave(bad), false);
  for (const [k, v] of Object.entries(d)) if (typeof v === 'number') for (const bad of [-1, '1', 1.5, Infinity, Number.MAX_SAFE_INTEGER]) assert.equal(validSave({ ...d, [k]: bad }), false, k);
  for (const patch of [{ mask: 2 }, { doc: 0 }, { tech: 0 }, { won: 50 }, { mask: 0xffff }, { stock: [1] }, { stock: d.stock.map(() => 10000) },
    { map: 'not valid!' }, { map: 'A'.repeat(MAX_CODE + 1) }, { map: d.map + 'AAAA' }, { map: d.map.slice(0, 20) }, { res: 1, prog: 0 }, { res: 0, prog: 3 }])
    assert.equal(validSave({ ...d, ...patch }), false, JSON.stringify(patch).slice(0, 40));
  assert.equal(decode(packLayout([[500, B.fab, 0, RI.lattice, true]], new Map())), null);
  assert.equal(decode(packLayout([[500, B.gate, 0, I.swarm, true]], new Map())), null);
  assert.equal(decode(packLayout([[500, 15, 0, -1, false]], new Map())), null);
  // garbage never throws
  const r = rng(3), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  for (let i = 0; i < 300; i++) {
    const code = [...d.map].map(ch => (r() < 0.02 ? A[Math.floor(r() * 64)] : ch)).join('');
    if (validSave({ ...d, map: code })) fromSave({ ...d, map: code }).step();
  }
});

test('the largest checkpoint fits the 3 KiB slot and building stops in time', () => {
  const max = { v: 3, secs: MAX_SECS, tech: 1048575, res: 0, prog: 0, doc: 3, mask: 65535, won: MAX_SECS, awake: MAX_SECS,
    stock: ITEMS.map(() => R.stockCap), map: 'x'.repeat(MAX_CODE), best: MAX_SECS, wins: 99999, top: 4 };
  assert.ok(bytes(max) <= 3072, `${bytes(max)} bytes`);
  // worst case: scattered single belts
  const s = new Sim(0, { free: true }), r = rng(8);
  for (let i = 0; i < 20000 && roomLeft(s); i++) {
    const x = Math.floor(r() * 64), y = Math.floor(r() * 64);
    if (s.open(x, y) && s.map.ground[y * 64 + x] === GROUND) { if (i % 5) s.putBelt(x, y, i & 3); else s.add(B.gate, x, y, 0, I.plate); }
  }
  assert.ok(encode(s).length <= MAX_CODE && fits(s));
  assert.ok(validSave(toSave(s)));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { STORY } from '../../games/electric-sheep-fps/core/story.js';
import { level, LEVELS } from '../../games/electric-sheep-fps/core/levels.js';
import { Level } from '../../games/electric-sheep-fps/core/world.js';

const walk = (steps, f) => { for (const s of steps) { f(s); for (const o of s.opts || s.qs || []) walk(o.steps, f); } };

test('every mark, zone and door the script names exists and can be reached', () => {
  const bad = [];
  for (const ch of STORY) {
    if (!ch.n) continue;
    for (const sc of ch.scenes) {
      const L = level(sc.level, sc.variant), ids = new Set(sc.cast.map(c => c.id));
      const all = [...sc.steps, ...sc.looks.flatMap(l => l.steps)];
      walk(all, s => { if (s.t === 'do' && s.cmd === 'put') ids.add(s.args[0].split('=')[0]); if (s.t === 'do' && s.cmd === 'open') L.setDoor(s.args[0], false); });
      const where = `ch${ch.n} ${L.id}`;
      const start = L.marks[sc.at]; if (!start) { bad.push(`${where}: no start ${sc.at}`); continue; }
      if (!L.free(start.x, start.z, 0.3)) bad.push(`${where}: start ${sc.at} blocked`);
      const need = (n, reach) => {
        const m = L.marks[n]; if (!m) { bad.push(`${where}: no mark ${n}`); return; }
        if (reach && !L.path(start.x, start.z, m.x, m.z)) bad.push(`${where}: cannot reach ${n} from ${sc.at}`);
        if (reach && !L.free(m.x, m.z, 0.3)) bad.push(`${where}: ${n} blocked`);
      };
      for (const c of sc.cast) need(c.at);
      for (const l of sc.looks) need(l.at, true);
      walk(all, s => {
        if (s.t === 'do') {
          if (s.cmd === 'open' || s.cmd === 'close') { if (!L.doors[s.args[0]]) bad.push(`${where}: no door ${s.args[0]}`); L.setDoor(s.args[0], s.cmd === 'open'); }
          if (['move', 'leave', 'put'].includes(s.cmd)) need(s.args[1]);
          return;
        }
        const go = n => { if (n && !ids.has(n)) need(n, true); };
        if (s.t === 'go' || s.t === 'use' || s.t === 'task') go(s.at);
        if (s.t === 'seek') s.at.forEach(go);
        if (s.t === 'fight') { const z = L.zones[s.zone || '-']; if (!z) bad.push(`${where}: no zone ${s.zone}`); else for (const p of z) if (!L.free(p.x, p.z, 0.3)) bad.push(`${where}: spawn ${p.x},${p.z} in ${s.zone || '-'} blocked`); }
      });
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('rooms never overlap', () => {
  for (const id of LEVELS()) {
    const [a, b] = id.split(':'); const R = level(a, b).rooms;
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const p = R[i], q = R[j];
      assert.ok(Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0) < 1e-3 || Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0) < 1e-3, `${id}: rooms ${p.name || i} and ${q.name || j} overlap`);
    }
  }
});

test('walls stop bodies and sight; doors open', () => {
  const L = new Level('t'); L.room(0, 0, 4, 4); L.room(4, 0, 8, 4); L.door('d', 'x', 4, 1, 3); L.block(1, 3, 2, 3.5, 1); L.build();
  const p = { x: 2, y: 0, z: 2 }; L.move(p, 5, 0); assert.ok(p.x < 4);
  assert.equal(L.sees(2, 1.5, 2, 6, 1.5, 2), false);
  assert.equal(L.path(2, 2, 6, 2), null);
  L.setDoor('d', true);
  assert.ok(L.sees(2, 1.5, 2, 6, 1.5, 2)); assert.ok(L.path(2, 2, 6, 2));
  L.move(p, 4, 0); assert.ok(p.x > 5);
  assert.ok(L.sees(1.5, 1.5, 2, 1.5, 1.5, 3.9), 'over low cover'); assert.ok(!L.sees(1.5, 0.5, 2, 1.5, 0.5, 3.9), 'low cover blocks');
  assert.ok(Math.abs(L.ray(2, 1.5, 2, 0, -1, 0) - 1.5) < 1e-6); assert.ok(Math.abs(L.ray(2, 1.5, 2, 0, 1, 0) - 1.5) < 1e-6);
});

test('stairs carry bodies between floors', () => {
  const L = new Level('t'); L.room(0, 0, 4, 4, { link: 1 }); L.stairs(4, 1, 10, 3, 'x', 0, 3, { link: 1 }); L.room(10, 0, 14, 4, { link: 1, y: 3 }); L.build();
  assert.equal(L.floorAt(7, 2), 1.5); assert.ok(L.path(2, 2, 12, 2));
  assert.ok(Math.abs(L.ray(7, 3, 2, 0, -1, 0) - 1.5) < 1e-6);
});

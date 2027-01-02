// The rooms on Earth: their pictures ship, their marks can be reached and their sitters have seats.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';

const J = '../../games/three-body-problem/js/';
const { SCENES, walk } = await import(J + 'campaign.js');
const { buildSet } = await import(J + 'world/sets.js');
const { INTERIORS } = await import(J + 'world/interiors.js');
const { ART } = await import(J + 'gfx/interiors_index.js');
const { BOUNDS } = await import(J + 'gfx/modelindex.js');
const dir = new URL('../../games/three-body-problem/assets/interiors/', import.meta.url);
const scenes = SCENES.filter(s => INTERIORS[s.set]);

test('every indexed picture ships, within budget', () => {
  let bytes = 0;
  for (const n in ART) { const f = new URL(n + '.webp', dir); assert.ok(existsSync(f), n); bytes += statSync(f).size; }
  assert.equal(readdirSync(dir).length, Object.keys(ART).length);
  assert.ok(bytes < 8e6, `${bytes} bytes`);
});

test('places the player must walk to can be reached', () => {
  for (const s of scenes) {
    const { L } = buildSet(s), st = L.spots.start;
    if (L.seated || s.o.seated) continue;
    const from = L.stand(st.x, st.z);
    walk(s.beats, b => {
      const names = b.k === 'go' || b.k === 'use' ? [b.arg] : b.k === 'find' && !b.seated ? b.items.map(i => i.at) : [];
      for (const n of names) {
        const q = L.spots[n]; if (!q) continue;
        const end = L.path(from.x, from.z, q.x, q.z).at(-1);
        assert.ok(Math.hypot(end.x - q.x, end.z - q.z) < Math.max(q.r || 0, 2.1), `${s.key}: ${n} out of reach`);
      }
    });
  }
});

test('everyone seated has something to sit on', () => {
  const under = (S, x, z) => S.props.some(p => { const b = BOUNDS[p.name]; return b[4] * p.s > 0.35 && b[4] * p.s < 1.5 && (p.y || 0) < 0.3 && Math.hypot(p.x - x, p.z - z) < Math.max(0.45, Math.max(b[3] - b[0], b[5] - b[2]) * p.s * 0.55); });
  for (const s of scenes) {
    if (s.set === 'heli') continue; // benches built into the cabin
    const S = buildSet(s);
    for (const q of Object.values(S.L.spots)) if (q.pose === 'sit') assert.ok(under(S, q.x - Math.sin(q.a) * 0.25, q.z - Math.cos(q.a) * 0.25), `${s.key}: ${q.name} sits on air`);
    for (const e of S.L.extras) if (e.clip === 'sit') assert.ok(under(S, e.x - Math.sin(e.a) * 0.27, e.z - Math.cos(e.a) * 0.27), `${s.key}: ${e.body} sits on air`);
  }
});

test('the dry build names every model the visible one uses', async () => {
  const { headlessView } = await import('./headless.mjs'); const { view } = await headlessView('min');
  const seen = new Set();
  for (const s of scenes) {
    if (seen.has(s.set)) continue; seen.add(s.set);
    const dry = new Set(buildSet(s).props.map(p => p.name));
    for (const p of buildSet(s, view.R).props) assert.ok(dry.has(p.name), `${s.key}: ${p.name} is only placed when drawn`);
  }
});

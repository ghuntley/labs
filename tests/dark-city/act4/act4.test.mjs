// Act 4: every scene is staged, keeps its gameplay, and its cameras hold up on refined and base sets alike.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync, readdirSync } from 'node:fs';
import { Game, botInput } from '../../../games/dark-city/js/core/game.js';
import { sets, story, baseSets } from '../../../games/dark-city/js/story/content.js';
import { lines } from '../../../games/dark-city/js/story/index.js';
import { Rig } from '../../../games/dark-city/js/view/camera.js';
import { buildSet } from '../../../games/dark-city/js/core/kit.js';
import act4 from '../../../games/dark-city/js/acts/act4/index.js';

const CHAPTERS = ['interrogation', 'glass', 'syringe', 'canal', 'edge', 'remember', 'duel', 'dawn'];
// The same world with only this act's own sets refined.
const plain = { ...baseSets, ...Object.fromEntries(Object.keys(act4.sets).map(id => [id, sets[id]])) };

test('every scene of act 4 is staged', () => {
  const want = CHAPTERS.flatMap(c => story[c].scenes.map(s => `${c}/${s.id}`));
  assert.deepEqual(want.filter(k => !act4.scenes[k]), []);
  assert.deepEqual(Object.keys(act4.scenes).filter(k => !want.includes(k)), []);
});

test('rebuilt sets keep the marks, things and shots of the originals', () => {
  const lost = [];
  for (const c of CHAPTERS) for (const s of story[c].scenes) {
    if (!act4.sets[s.set]) continue;
    const a = buildSet(baseSets[s.set], s.opts || {}), b = buildSet(sets[s.set], s.opts || {});
    for (const kind of ['marks', 'things', 'shots']) for (const n in a[kind]) if (!b[kind][n]) lost.push(`${s.set} ${kind}.${n}`);
  }
  assert.deepEqual([...new Set(lost)], []);
});

function shoot(id, world, pick) {
  const g = new Game({ sets: world, lines, voice: { dur: () => 0.6, say() {}, stop() {} } });
  g.botPick = pick; g.start(story[id]);
  const rig = new Rig(), dt = 1 / 20; let n = 0, shots = 0;
  while (!g.ended && n++ < 20 * 900) {
    const inp = botInput(g); g.update(dt, inp); g.events.length = 0;
    if (g.leaving) continue;
    let v;
    try { v = rig.update(g, dt, inp); } catch (e) { throw new Error(`${id}/${g.scene.id}#${g.bi}: ${e.stack}`); }
    if (rig.mode === 'shot') shots++;
    assert.ok([...v.pos, ...v.at, v.fov].every(Number.isFinite), `${id}/${g.scene.id}#${g.bi}: camera at ${v.pos} -> ${v.at}`);
  }
  assert.ok(g.ended, `${id} stopped in ${g.scene.id}#${g.bi}`);
  assert.equal(g.warps, undefined);
  assert.ok(shots > 0);
}
for (const id of CHAPTERS) {
  test(`${id}: cameras run through the chapter`, () => { shoot(id, sets, 0); shoot(id, sets, 1); });
  test(`${id}: cameras run on the base versions of shared sets`, () => { shoot(id, plain, 0); shoot(id, plain, 1); });
}

test('assets stay within 10 MB', () => {
  const dir = new URL('../../../games/dark-city/assets/act4/', import.meta.url);
  const size = readdirSync(dir).reduce((s, f) => s + statSync(new URL(f, dir)).size, 0);
  assert.ok(size < 10 * 1024 * 1024, `${size} bytes`);
});

test('staging keeps every kind of play and every line', async () => {
  const { default: orig } = await import('../../../games/dark-city/js/story/act4.js?fresh');
  const kinds = s => [...new Set(s.beats.map(b => b.k))].filter(k => k !== 'cut' && k !== 'do').sort();
  const spoken = s => { const out = new Set(); const walk = (o, grp) => {
    if (typeof o === 'string') { const [k, r] = o.split(':'); if (grp[k] && (r === undefined || /^\d+(-\d+)?$/.test(r))) { const [a, b] = (r || `1-${grp[k].length}`).split('-').map(Number); for (let i = a; i <= (b || a); i++) out.add(`${k}:${i}`); } }
    else if (o && typeof o === 'object') for (const v of Object.values(o)) walk(v, grp);
  }; walk(s.beats, lines(s.ch)); return out; };
  for (const ch of orig) ch.scenes.forEach((s, i) => {
    const now = story[ch.id].scenes[i], where = `${ch.id}/${s.id}`;
    assert.equal(now.id, s.id, where);
    assert.deepEqual(kinds(now).filter(k => kinds(s).includes(k)), kinds(s), where);
    const heard = spoken({ ...now, ch: ch.id });
    assert.deepEqual([...spoken({ ...s, ch: ch.id })].filter(l => !heard.has(l)), [], where);
  });
});

test('people sit on the bench in the baths even when it has a solid body', () => {
  const b = baseSets.baths;
  const solid = { ...b, build: (k, o) => { b.build(k, o); for (const n of ['benchS', 'benchS2']) { const [x, y, z] = k.marks[n].p; k.block(x, y, z, 0.8, 0.45, 0.5); } } };
  const scene = story.syringe.scenes.findIndex(s => s.id === 'baths');
  for (const baths of [sets.baths, b, solid]) {
    const g = new Game({ sets: { ...plain, baths }, lines, voice: { dur: () => 0.6, say() {}, stop() {} } });
    g.start(story.syringe, { scene, beat: 2 });
    const doc = g.actor('schreber'), y = n => g.where(n).p[1];
    for (let i = 0; i < 400 && g.me.pose !== 'sit'; i++) g.update(0.05, botInput(g));
    assert.equal(g.me.pose, 'sit');
    assert.ok(Math.abs(doc.p[1] - y('benchS')) < 0.2 && Math.abs(g.me.p[1] - y('benchS2')) < 0.2, `seated at ${doc.p[1]}, ${g.me.p[1]}`);
    g.skip(); g.update(0.05, botInput(g));
    assert.ok(!doc.fixed && !g.me.fixed, 'free to move once they stand');
  }
});

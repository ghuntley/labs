// What lore, clues and crafts look like in the world.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { C, chapters, index } from './load.mjs';
import { token, workbench, craftLook } from '../../games/stormlight/core/craft.js';
import { Mission, stageEnv } from '../../games/stormlight/core/mission.js';
import { newSave } from '../../games/stormlight/core/rpg.js';
import { parsePack } from '../../games/stormlight/js/assets.js';
import { cueFor } from '../../games/stormlight/js/audio.js';

const load = async n => { const b = readFileSync(new URL(`../../games/stormlight/assets/${n}.slk`, import.meta.url)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

test('things appear only where their name and place suit them', () => {
  assert.equal(token('door', 'Guarded door', 'chamber', true), 'glow');
  assert.equal(token('weapon', 'Carved knife', 'chasm', true), 'knife');
  assert.equal(token('weapon', 'Ten heartbeats', 'plains'), 'glow');
  assert.equal(token('statue', "Gavilar's statue", 'depths', true), 'statue');
  assert.equal(token('fire', 'Cook fire', 'warcamp', true), 'fire');
  assert.equal(token('fire', 'The Thrill', 'plains'), 'glow');
  assert.equal(token('furniture', 'The Azish throne', 'palace', true), 'throne');
  assert.equal(token('clothing', 'The man in white', 'depths', true), 'glow');
  assert.equal(token('book', 'Anything', 'sky'), 'glow');
});

test('crafts are acted out to suit the work', () => {
  assert.equal(workbench({ skill: 'sketch', obj: 'Draw the pattern in ink' }, 'chamber'), 'desk');
  assert.equal(workbench({ skill: 'rhythm', obj: 'Attune the rhythms' }, 'plains'), 'glow');
  assert.equal(workbench({ skill: 'rhythm', obj: 'Play the drums at the feast' }, 'palace'), 'instrument');
  assert.ok(craftLook({ skill: 'heal', obj: 'Treat the wounded in the field' }, 'plains', true).patient);
  assert.ok(!craftLook({ skill: 'heal', obj: 'Assist Lirin with the wounded' }, 'chamber', true).patient);
  assert.equal(craftLook({ skill: 'train', obj: 'Work through spear forms' }, 'warcamp').held, 'spear');
  assert.equal(craftLook({ skill: 'lightweave', obj: 'Raise an army of light' }, 'battlefield').fx, 'weave');
});

test('every model and clip chosen exists', async () => {
  const [P, A] = await Promise.all([load('props'), load('anims')]);
  const model = (m, why) => assert.ok(m === 'glow' || P.models[m], `${m} for ${why}`);
  const clip = c => assert.ok(!c || c === 'strike' || A.clips[c], c);
  for (const i of C.arcs.all) {
    const ch = chapters[index[i].id];
    ch.details.forEach((d, k) => model(token(d.prop, d.title, stageEnv(ch.beats[Math.min(ch.beats.length - 1, Math.floor((k / ch.details.length) * ch.beats.length))], ch)), d.title));
    for (const b of ch.beats) {
      const env = stageEnv(b, ch);
      for (const it of b.items || []) model(token(it.prop, it.name, env, true), it.name);
      if (b.type === 'gather') assert.notEqual(token(b.prop, b.item, env, true), 'glow', b.item);
      if (b.type !== 'craft') continue;
      model(workbench(b, env), b.obj);
      for (const beside of [true, false]) { const W = craftLook(b, env, beside); clip(W.pose); clip(W.act); if (W.held) model(W.held, b.obj); assert.ok(cueFor({ type: 'step', fx: W.fx, n: 1 }, { x: 0, z: 0 })); }
    }
  }
});

test('a patient lies waiting and each step of a craft is announced', () => {
  const m = new Mission(chapters['wok-053'], C, newSave(), { arc: 'all', from: 3 });
  assert.equal(m.g.npc.pose, 'down');
  m.interact({ kind: 'goal' }); while (m.ui?.kind === 'lines') m.act('skip');
  assert.equal(m.g.work.pose, 'kneel'); m.act('auto');
  const e = m.events.find(e => e.type === 'step'); assert.equal(e.fx, 'tend'); assert.equal(e.n, 0);
  const s = new Mission(chapters['wok-003'], C, newSave(), { arc: 'all', from: 1 }); assert.equal(s.g.prop, 'book');
});

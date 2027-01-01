import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CLASSES, COMMON, FOES, BUFFS, TRINKETS, BOONS, SCROLLS, UPGRADES } from '../../games/orc-gladiators/js/data.js';
import { heroLook, LOOKS } from '../../games/orc-gladiators/js/looks.js';
import { hasIcon } from '../../games/orc-gladiators/js/icons.js';
import { SFX, SONGS } from '../../games/orc-gladiators/js/sounds.js';
import { VOICE, SPEAKERS } from '../../games/orc-gladiators/js/voice.js';
import { Cues, songFor, lineFor, classLine, CAPTIONS } from '../../games/orc-gladiators/js/cues.js';
import { Arena } from '../../games/orc-gladiators/js/sim.js';
import { decodeMesh } from '../../games/orc-gladiators/js/mesh.js';

const dir = new URL('../../games/orc-gladiators/', import.meta.url);
const head = n => { const b = gunzipSync(readFileSync(new URL(`assets/${n}.bin`, dir))); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()); };

test('shipped files stay within budget and every import resolves', () => {
  const files = [];
  const walk = u => { for (const d of readdirSync(u, { withFileTypes: true })) d.isDirectory() ? walk(new URL(d.name + '/', u)) : files.push(new URL(d.name, u)); };
  walk(dir);
  const total = files.reduce((n, f) => n + statSync(f).size, 0);
  assert.ok(total < 13e6, `${total} bytes`);
  for (const f of files.filter(f => f.pathname.endsWith('.js')))
    for (const [, spec] of readFileSync(f, 'utf8').matchAll(/(?:from |import\()'(\.[^']+)'/g)) assert.ok(statSync(new URL(spec, f)).isFile(), `${spec} in ${f.pathname}`);
});

test('the hub package carries every module the shared rules import', () => {
  const nix = readFileSync(new URL('../../packages/realtime.nix', import.meta.url), 'utf8'), seen = new Set();
  const visit = name => {
    if (seen.has(name)) return; seen.add(name);
    assert.ok(nix.includes(`games/orc-gladiators/js/${name}`), name);
    const src = readFileSync(new URL(`js/${name}`, dir), 'utf8');
    assert.doesNotMatch(src, /from 'three'|document\.|window\./);
    for (const [, dep] of src.matchAll(/from '\.\/([^']+)'/g)) visit(dep);
  };
  for (const [, m] of readFileSync(new URL('../../services/realtime/orc-gladiators.mjs', import.meta.url), 'utf8').matchAll(/orc-gladiators\/js\/([^']+)'/g)) visit(m);
  assert.ok(seen.size >= 6);
});

test('every look names baked parts', () => {
  const parts = Object.fromEntries(['orc', 'arms', 'human', 'wolf', 'spider', 'ogre', 'colossus'].map(n => {
    for (const s of 'anm') assert.ok(statSync(new URL(`assets/${n}_${s}.webp`, dir)).size > 1000);
    return [n, new Set(head(n).parts.map(p => p.name))];
  }));
  const looks = [...Object.values(LOOKS)];
  for (const c of CLASSES) for (let w = 0; w < 3; w++) for (let a = 0; a < 3; a++) looks.push(heroLook(c.id, w, a));
  for (const [k, f] of Object.entries(FOES)) assert.ok(LOOKS[f.look || k] || LOOKS[f.model], k);
  for (const l of looks) {
    for (const p of l.parts || []) assert.ok(parts[l.model].has(p), `${l.model}.${p}`);
    for (const p of [l.R, l.L, l.shield]) if (p) assert.ok(parts.arms.has(p), p);
  }
});

test('every baked vertex has a usable normal and tangent', () => {
  for (const name of ['orc', 'arms', 'human', 'wolf', 'spider', 'ogre', 'colossus']) {
    const b = gunzipSync(readFileSync(new URL(`assets/${name}.bin`, dir)));
    const { head, index, nrm, tan, skin } = decodeMesh(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    assert.equal(index.length, head.ni);
    for (let i = 0; i < head.nv; i++) {
      const n = Math.hypot(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]), t = Math.hypot(tan[i * 4], tan[i * 4 + 1], tan[i * 4 + 2]);
      if (!(n > 0.9 && n < 1.1 && t > 0.9 && t < 1.1)) assert.fail(`${name} vertex ${i}: normal ${n}, tangent ${t}`);
      if (skin && skin.sw[i * 4] + skin.sw[i * 4 + 1] + skin.sw[i * 4 + 2] + skin.sw[i * 4 + 3] < 250) assert.fail(`${name} vertex ${i} is unweighted`);
    }
  }
});

test('everything has an icon', () => {
  const ids = [...CLASSES.flatMap(c => ['c_' + c.id, ...c.abilities.map(a => a.id)]), ...COMMON.map(a => a.id), ...Object.values(BUFFS).map(b => b.icon),
    ...[...TRINKETS, ...BOONS, ...SCROLLS].map(x => x.id), ...Object.keys(UPGRADES), ...Object.values(FOES).map(f => 'f_' + f.model)];
  for (const id of ids) assert.ok(hasIcon(id), id);
});

test('sounds and lines referenced by the game exist', () => {
  const src = ['cues.js', 'main.js', 'hud.js'].map(f => readFileSync(new URL('js/' + f, dir), 'utf8')).join('\n');
  for (const [, n] of src.matchAll(/(?:sound\.play|sound\?\.|[^.]add)\('(\w+)'/g)) assert.ok(SFX[n], n);
  for (const n in CAPTIONS) assert.ok(SFX[n], n);
  for (const n in SONGS) assert.ok(statSync(new URL(`assets/${n}.mp3`, dir)).size > 1e5);
  for (const [k, f] of Object.entries(FOES)) if (f.boss) assert.ok(VOICE['boss_' + k], k);
  CLASSES.forEach((_, i) => assert.ok(VOICE[classLine(i)]));
  for (const l of Object.values(VOICE).flat()) assert.ok(SPEAKERS[l[3]] && l[1] > 0.3 && l[2]);

  const heard = new Set(), said = new Set(), songs = new Set();
  for (let cls = 0; cls < 4; cls++) {
    const sim = new Arena({ seed: 20 + cls, quick: true }), me = sim.addHero(cls, { pilot: true }); sim.fillBots();
    const teles = new Map(), g = { sim, me, teleAt: id => teles.get(id) }, cues = new Cues();
    while (sim.phase !== 'won' && sim.phase !== 'lost' && sim.t < 400) {
      sim.step(); for (const q of sim.teles) teles.set(q.id, q);
      const ev = sim.events.splice(0); songs.add(songFor(sim));
      for (const c of cues.frame(g, ev, 0.05)) { assert.ok(SFX[c.name], c.name); assert.ok(c.vol > 0 && Math.abs(c.pan) <= 1 && c.rate > 0.5); heard.add(c.name); }
      for (const e of ev) { const l = lineFor(g, e); if (l) { assert.ok(VOICE[l[0]], l[0]); said.add(l[0]); } }
    }
  }
  for (const s of songs) assert.ok(SONGS[s]);
  assert.equal(songs.size, 3);
  for (const n of ['gate', 'horn', 'flesh', 'bow', 'zap', 'clear', 'victory', 'levelup']) assert.ok(heard.has(n), n);
  assert.ok(said.has('victory') && said.has('boss_warden'));
});

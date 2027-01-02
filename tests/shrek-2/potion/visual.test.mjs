// Act 2 assets and coverage: every model finds its materials and textures, and composition keeps faces in frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Game, flush } from '../../../games/shrek-2/core/game.js';
import { autoplay, makeEnv } from '../../../games/shrek-2/core/autoplay.js';
import { project } from '../../../games/shrek-2/core/layout.js';
import { MATDEFS } from '../../../games/shrek-2/acts/potion/view/matdefs.js';
import { TRAFFIC } from '../../../games/shrek-2/acts/potion/view/traffic.js';
import { stages } from '../../../games/shrek-2/acts/potion/index.js';
import * as D from '../../../games/shrek-2/acts/potion/lib/director.js';

const A = new URL('../../../games/shrek-2/assets/potion/', import.meta.url).pathname;
const glb = f => { const b = readFileSync(join(A, f)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };
const size = d => readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);

test('assets stay inside the 24 MB budget', () => { const mb = size(A) / 1e6; assert.ok(mb <= 24, `${mb.toFixed(1)} MB`); });

test('every model material and texture exists', () => {
  const kits = {}; for (const f of readdirSync(A)) if (f.endsWith('.glb')) kits[f.slice(0, -4)] = glb(f);
  const has = n => assert.ok(existsSync(join(A, 'tex', n + '.webp')), `missing texture ${n}`);
  for (const [k, d] of Object.entries(MATDEFS)) {
    if (d.tex) [d.tex, d.tex + '_n', d.tex + '_r'].forEach(has);
    if (d.atlas) has(d.atlas);
    if (d.x === 'scan') [d.atlas + '_n', d.atlas + '_r'].forEach(has);
  }
  for (const [k, j] of Object.entries(kits)) {
    for (const m of j.materials || []) assert.ok(MATDEFS[m.extras?.pot], `${k}: material ${m.extras?.pot}`);
    for (const [m] of j.scenes[0].extras?.inst || []) {
      const [kit, n] = m.includes('/') ? m.split('/') : [k, 'part_' + m];
      assert.ok(kits[kit]?.nodes.some(x => x.name === n), `${k}: instance of missing ${m}`);
    }
  }
  for (const s of Object.values(stages)) for (const a of s.assets || []) assert.ok(existsSync(new URL('../../../games/shrek-2/' + a, import.meta.url)), a);
});

test('traffic maps are well formed', () => {
  for (const [st, [, , w, h, , runs]] of Object.entries(TRAFFIC)) {
    assert.ok(stages[st], st);
    assert.equal(runs.split(',').reduce((s, n) => s + parseInt(n, 36), 0), w * h, st);
  }
});

test('composed singles leave room in front of the face', async () => {
  const g = new Game(makeEnv(), { headless: true, auto: false, quiet: true, aspect: 16 / 9 });
  let done = false;
  await g.start({ id: 't', lines: {}, scenes: [{ id: 's', stage: 'meadow', run: async g => {
    D.direct(g);
    const a = g.spawn('fiona', [0, 0, 0, 0]), b = g.spawn('harold', [0, 0, 2.5, Math.PI]);
    for (const k of ['close', 'medium', 'ots']) {
      D.cover(g, a, k, { from: b });
      const qa = project(g, D.eyes(a), 1600, 900), qb = project(g, D.eyes(b), 1600, 900);
      assert.ok(Math.abs(qa[0] - 800) > 30 && Math.abs(qa[0] - 800) < 450, `${k} off centre: ${qa[0]}`);
      assert.ok(Math.sign(qa[0] - 800) === -Math.sign(qb[0] - qa[0]), `${k} looks into the open side`);
      if (k === 'ots') assert.equal(g.cam.shotState.kind, 'ots');
    }
    done = true;
  } }] });
  for (let i = 0; i < 30 && !done; i++) { g.step(1 / 30); await flush(); }
  assert.ifError(g.error); assert.ok(done);
});

test('conversations use over-the-shoulder coverage', async () => {
  const kinds = new Set();
  await autoplay('impostor', { each: g => { if (g.cam.shotState?.kind) kinds.add(g.cam.shotState.kind); } });
  assert.ok(kinds.has('ots'), [...kinds].join());
});

test('recorded light and air sources are well formed', () => {
  const ok = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
  for (const f of readdirSync(A)) if (f.endsWith('.glb')) {
    const X = glb(f).scenes[0].extras || {};
    for (const s of X.spill || []) assert.ok(ok(s.pos) && (!s.to || ok(s.to)) && s.range > 0 && s.power > 0 && /^#[0-9a-f]{6}$/i.test(s.color), `${f}: spill ${JSON.stringify(s)}`);
    for (const s of X.air || []) assert.ok(ok(s.pos) && s.size > 0 && ['halo', 'vapour', 'mote', 'ember'].includes(s.kind || 'halo'), `${f}: air ${JSON.stringify(s)}`);
  }
});

test('parade fans face the road', async () => {
  let seen = 0;
  await autoplay('impostor', { quick: true, scene: 0, single: true, each: g => {
    if (seen || !g.actor('fan0')) return;
    const a = g.mark('start'), b = g.mark('end'), dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz);
    for (const f of g.actors.values()) if (/^fan\d/.test(f.id)) {
      const t = ((f.pos[0] - a[0]) * dx + (f.pos[2] - a[2]) * dz) / L, cx = a[0] + dx / L * t - f.pos[0], cz = a[2] + dz / L * t - f.pos[2];
      assert.ok(Math.sin(f.yaw) * cx + Math.cos(f.yaw) * cz > 0, `${f.id} faces away`); seen++;
    }
  } });
  assert.ok(seen > 5);
});

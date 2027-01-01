import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { buildModels } from '../../games/bending-sim/js/models.js';
import { Renderer, LOOKS } from '../../games/bending-sim/js/render.js';
import { View } from '../../games/bending-sim/js/view.js';
import { Fx } from '../../games/bending-sim/js/fx.js';
import { SFX, SONGS, renderSfx, renderSong, songLen, streakRate } from '../../games/bending-sim/js/synth.js';
import { cueFor } from '../../games/bending-sim/js/cues.js';
import { Battle, CAUSES } from '../../games/bending-sim/js/battle.js';
import { Bot } from '../../games/bending-sim/js/bot.js';
import { MAPS, SKIRMISH } from '../../games/bending-sim/js/maps.js';
import { RX, DT, W, H } from '../../games/bending-sim/js/sim.js';
import { TECH, UNIT_IDS, F } from '../../games/bending-sim/js/tuning.js';
import { HURTS } from '../../games/bending-sim/js/arena.js';
import { LIMITS } from '../../games/bending-sim/js/records.js';
import { ACTIONS, DEFAULT_KEYS, keyLabel } from '../../games/bending-sim/js/input.js';
import { icon } from '../../games/bending-sim/js/icons.js';
import * as C from '../../games/bending-sim/js/content.js';

const dir = new URL('../../games/bending-sim/', import.meta.url);
const src = p => readFileSync(new URL(p, dir), 'utf8');
const rms = a => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length); };
const peak = a => { let m = 0; for (const v of a) { if (!Number.isFinite(v)) return NaN; if (Math.abs(v) > m) m = Math.abs(v); } return m; };

test('shipped files stay small, every import resolves and nothing loads from elsewhere', () => {
  const files = [];
  const walk = u => { for (const d of readdirSync(u, { withFileTypes: true })) d.isDirectory() ? walk(new URL(d.name + '/', u)) : files.push(new URL(d.name, u)); };
  walk(dir);
  assert.ok(files.reduce((n, f) => n + statSync(f).size, 0) < 1.5e6);
  for (const f of files.filter(f => /\.(js|css|html)$/.test(f.pathname))) {
    const s = readFileSync(f, 'utf8');
    for (const [, spec] of s.matchAll(/(?:from |import\(|new URL\()'(\.[^']+)'/g)) assert.ok(statSync(new URL(spec, f)).isFile(), `${spec} in ${f.pathname}`);
    if (!f.pathname.endsWith('.js')) for (const [, spec] of s.matchAll(/(?:url\(|(?:src|href)=")([^)"']+)/g)) assert.ok(statSync(new URL(spec, f)).isFile(), spec);
    assert.ok(!/https?:\/\//.test(s), f.pathname);
  }
  for (const [, id] of (src('js/main.js') + src('js/hud.js') + src('js/menus.js')).matchAll(/\$\('([\w-]+)'\)/g)) assert.ok((src('index.html') + src('js/menus.js')).includes(`id="${id}"`), id);
});

test('the hub package carries every shared module, and those avoid engine-specific maths', () => {
  const nix = readFileSync(new URL('../../packages/realtime.nix', import.meta.url), 'utf8'), seen = new Set();
  const visit = name => {
    if (seen.has(name)) return; seen.add(name);
    assert.ok(nix.includes(`games/bending-sim/js/${name}`), name);
    const s = src(`js/${name}`);
    assert.ok(!/Math\.(sin|cos|exp|pow|hypot|random|log|atan2?)\(|\bwindow\b|\bdocument\b/.test(s), name);
    for (const [, dep] of s.matchAll(/from '\.\/([^']+)'/g)) visit(dep);
  };
  for (const [, m] of readFileSync(new URL('../../services/realtime/bending-sim.mjs', import.meta.url), 'utf8').matchAll(/bending-sim\/js\/([^']+)'/g)) visit(m);
  assert.ok(seen.size >= 10);
});

test('every technique, reaction, invader and cause has words, an icon and a key', () => {
  assert.equal(RX.length, 23); assert.equal(LIMITS.codex, (1 << RX.length) - 1); assert.equal(LIMITS.levels, MAPS.length);
  for (const r of RX) assert.equal(C.RX_TEXT[r]?.length, 3, r);
  for (const t of TECH) { assert.equal(C.TECH_TEXT[t.id][0], t.name); assert.ok(icon(t.id).includes('<path') || icon(t.id).includes('<circle'), t.id); }
  for (const k of UNIT_IDS) assert.ok(C.UNIT_TEXT[k]);
  for (const c of CAUSES) assert.ok(C.CAUSE_TEXT[c]);
  for (const h of HURTS.slice(1)) assert.ok(C.HURT_TEXT[h], h);
  for (const m of [...MAPS, SKIRMISH]) { assert.ok(LOOKS[m.sky] && SONGS[m.music]); for (const f of m.forges) assert.ok(C.WEAK_TEXT[f.hint]); }
  assert.equal(new Set(Object.values(DEFAULT_KEYS)).size, ACTIONS.length);
  assert.equal(keyLabel('Digit3'), '3');
  assert.equal(C.callsign('abc'), C.callsign('abc'));
  for (const k of ['minus', 'plus', 'fast', 'ping', 'book', 'pause', 'temple', 'ascend', 'forge', 'lock', 'star', 'mute', 'sound']) assert.notEqual(icon(k), icon('nope'), k);
});

test('models are finite and within budget', () => {
  const models = buildModels(); let tris = 0;
  for (const [k, v] of Object.entries(models)) {
    assert.ok(v.length > 0 && v.length % 33 === 0, k);
    assert.ok(v.every(Number.isFinite), k);
    tris += v.length / 33;
  }
  assert.ok(tris < 80000, `${tris} triangles`);
  for (const k of [...UNIT_IDS, ...LOOKS.flatMap(l => l.trees), 'temple', 'adept', 'ruin', 'forge3']) assert.ok(models[k], k);
});

// The real renderer over a do-nothing GL context.
function stubRenderer(w = 1280, h = 720) {
  const gl = new Proxy({}, { get: (_, k) => typeof k === 'string' && /^[A-Z_0-9]+$/.test(k) ? 1 : k === 'getProgramInfoLog' || k === 'getShaderInfoLog' ? () => '' : () => ({}) });
  const R = new Renderer({ getContext: () => gl }, { quality: 1 });
  R.resize(w, h, 1);
  return R;
}

test('the camera frames the whole valley in both orientations and picking round-trips', () => {
  for (const [w, h] of [[1280, 720], [390, 844], [844, 390]]) {
    const R = stubRenderer(w, h), V = new View(R);
    V.reset(new Battle(MAPS[0])); V.frame(0.016);
    for (const [x, z] of [[18, 46], [64, 40], [103, 52], [10, 10], [118, 70]]) {
      const [sx, sy] = R.project(x, R.heightAt(x, z), z);
      assert.ok(sx > 0 && sx < w && sy > 0 && sy < h, `${w}x${h} shows ${x},${z}`);
      const p = R.pick(sx, sy);
      assert.ok(p.hit && Math.hypot(p.x - x, p.z - z) < 3, `${w}x${h} picks ${x},${z}`);
    }
    V.zoomBy(100, 30, 30); assert.equal(V.tzoom, F.camMaxZoom);
    V.pan(-1e4, -1e4); assert.ok(V.tcx > 0 && V.tcz > 0);
    V.zoomBy(1e-3); assert.deepEqual([V.tzoom, V.tcx, V.tcz], [1, W / 2, H / 2]);
  }
});

test('a battle presents cleanly, and shake and flash turn fully off', () => {
  const R = stubRenderer(), V = new View(R, { shake: 1, flash: 1 });
  const b = new Battle(MAPS[5], { seed: 2, first: 0.5, ward: 0, forgeMul: 0.2 });
  const bots = [0, 1].map(i => { b.addPlayer(i); return new Bot(b, i, { skill: 1, rest: 0.3 }); });
  UNIT_IDS.forEach((k, i) => b.spawn(k, 40 + i * 6, 60));
  V.reset(b); V.cursor = { x: 50, y: 40, on: true, r: 3, tech: 2 }; V.routes = [b.nav.route(20, 20)]; V.guide = MAPS[5].guide[0];
  const heard = new Set();
  const feed = e => { V.handle(e); for (const known of [true, false]) { const c = cueFor(e, known); if (c) { assert.ok(SFX[c[0]], c[0]); heard.add(c[0]); } } };
  for (let i = 0; i < 300; i++) {
    if (i === 100) { b.harmony = 100; b.tryAscend(0); b.sim.strike(60, 60, 0); b.sim.cloud.fill(2); }
    if (i === 200) for (const k of [0, 1, 2]) b.volley(60, 40, 0, k, 2, 15);
    for (const bot of bots) bot.update(DT);
    b.step(); b.events.splice(0).forEach(feed);
    if (i % 3 === 0) { V.frame(0.15); for (let j = 0; j < R.np * 16; j++) if (!Number.isFinite(R.pbuf[j])) assert.fail('particle is not finite'); }
  }
  RX.forEach((_, r) => feed({ k: 'rx', r, x: 50, y: 40, o: 0 }));
  CAUSES.forEach(cause => feed({ k: 'kill', id: 1, kind: 'grunt', x: 50, y: 40, cause, o: 0 }));
  for (const k of ['plate', 'razed', 'fshock', 'unward', 'leak', 'link', 'shatter', 'frozen', 'land', 'dig', 'torch', 'zap', 'primed', 'ready', 'over', 'refuse']) feed({ k, i: 0, x: 50, y: 40, x2: 55, y2: 44, dmg: 5, e1: 0, e2: 2, hard: true, won: true });
  V.frame(0.05);
  assert.ok(heard.size > 15 && V.trauma > 0);
  V.prefs = { shake: 0, flash: 0 }; V.shake(1); V.frame(0.016);
  assert.ok(R.cam.sx === 0 && R.cam.sy === 0 && R.cam.roll === 0 && R.post.flash === 0);
});

test('particles are pooled and expire', () => {
  const fx = new Fx(50);
  fx.debris(0, 0, 0, 200); assert.equal(fx.n, 50);
  for (let i = 0; i < 60; i++) fx.update(0.05);
  assert.equal(fx.n, 0);
});

test('sound effects are finite, audible and unclipped', () => {
  for (const t of TECH) assert.ok(SFX[t.id]);
  for (const [, n] of src('js/main.js').matchAll(/sound\.(?:play|bed)\('(\w+)'/g)) assert.ok(SFX[n], n);
  for (const k in SFX) for (let v = 0; v < SFX[k][0]; v++) {
    const a = renderSfx(k, v, 16000), p = peak(a);
    assert.ok(p <= 1 && p > 0.1 && rms(a) > 0.005, `${k} peak ${p}`);
  }
  assert.ok(streakRate(3) > streakRate(0));
});

test('score stems are layered and loop on whole bars', () => {
  const s = renderSong(5, 8000);
  assert.deepEqual(Object.keys(s), ['calm', 'war', 'soar']);
  for (const [k, [l, r]] of Object.entries(s)) {
    assert.ok(Math.abs(l.length / 8000 - songLen(5)) < 0.01 && l.length === r.length);
    assert.ok(peak(l) <= 1 && rms(l) > 0.02, `${k} rms ${rms(l)}`);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { register } from 'node:module';
import { SFX, VARIANTS, SR, renderSfx, renderStem, renderSurf } from '../../games/html-fishgame/js/synth.js';
import { Cues, CAPTIONS } from '../../games/html-fishgame/js/cues.js';
import { Game } from '../../games/html-fishgame/js/sim.js';
import { Pilot, Angler } from '../../games/html-fishgame/js/bot.js';
import { SPECIES, GUNS, UPGRADES, ODDITIES } from '../../games/html-fishgame/js/content.js';
import { MOVES, FOE_STATES, dims } from '../../games/html-fishgame/js/foes.js';
import { POSES } from '../../games/html-fishgame/js/net.js';
import { ICON, GUN_ICON, fishIcon } from '../../games/html-fishgame/js/icons.js';
import { genAll, genNoise, LAYERS } from '../../games/html-fishgame/js/gfx/texgen.js';

const dir = new URL('../../games/html-fishgame/', import.meta.url);
const three = new URL('../../games/skyspine/vendor/three.module.min.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : n(s, c); }`));
const gfx = n => import(new URL(`js/gfx/${n}.js`, dir).href);
const rms = a => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length); };
const finite = geo => { for (const v of geo.attributes.position.array) if (!Number.isFinite(v)) return false; return true; };

test('shipped files stay small and every import resolves', () => {
  const files = [];
  const walk = u => { for (const d of readdirSync(u, { withFileTypes: true })) d.isDirectory() ? walk(new URL(d.name + '/', u)) : files.push(new URL(d.name, u)); };
  walk(dir);
  assert.ok(files.reduce((n, f) => n + statSync(f).size, 0) < 2e6);
  for (const f of files.filter(f => f.pathname.endsWith('.js')))
    for (const [, spec] of readFileSync(f, 'utf8').matchAll(/(?:from |import\()'(\.[^']+)'/g)) assert.ok(statSync(new URL(spec, f)).isFile(), `${spec} in ${f.pathname}`);
  const nix = readFileSync(new URL('../../packages/realtime.nix', import.meta.url), 'utf8');
  for (const [, m] of readFileSync(new URL('../../services/realtime/html-fishgame.mjs', import.meta.url), 'utf8').matchAll(/html-fishgame\/js\/([^']+)'/g)) {
    assert.ok(nix.includes(`games/html-fishgame/js/${m}`)); assert.doesNotMatch(readFileSync(new URL(`js/${m}`, dir), 'utf8'), /^import /m);
  }
});

test('every sound is audible, finite and every cue names a real sound', () => {
  for (const n of SFX) for (let v = 0; v < (VARIANTS[n] || 1); v++) {
    const b = renderSfx(n, v); let pk = 0; for (const x of b) { assert.ok(Number.isFinite(x)); pk = Math.max(pk, Math.abs(x)); }
    assert.ok(pk > 0.02 && pk <= 1.01 && rms(b) > 0.002, `${n} ${pk}`);
  }
  for (const n of Object.keys(CAPTIONS)) assert.ok(SFX.includes(n), n);
  const src = ['cues.js', 'main.js', 'audio.js', 'worker.js'].map(f => readFileSync(new URL('js/' + f, dir), 'utf8')).join('\n');
  for (const [, n] of src.matchAll(/(?:this\.p|this\.s|this\.play|sound\.play|\bF)\('(\w+)'/g)) assert.ok(SFX.includes(n), n);
  const heard = new Set(), cues = new Cues(n => { assert.ok(SFX.includes(n), n); heard.add(n); });
  const g = new Game({ seed: 4 }), b = new Pilot({ remoteShop: true }), a = new Angler(g, 0);
  for (let i = 0; i < 60 * 240; i++) { const d = g.step(1 / 60, b.drive(g, 1 / 60)); a.step(d); cues.update(g, d); for (const e of g.events.splice(0)) cues.event(e, g); }
  for (const n of ['cast', 'plop', 'bite', 'hook', 'reel', 'yank', 'rise', 'pistol', 'hit', 'kill', 'coin', 'buy']) assert.ok(heard.has(n), n);
});

test('music stems loop at equal length', () => {
  const lens = ['calm', 'fight'].map(k => { const [l, r] = renderStem(k); assert.ok(rms(l) > 0.02 && rms(r) > 0.02); assert.ok(l.every(Number.isFinite)); return l.length; });
  assert.equal(lens[0], lens[1]); assert.ok(lens[0] > SR * 10);
  assert.ok(rms(renderSurf(2)[0]) > 0.005);
});

test('textures and icons generate', () => {
  const t = genAll(32); assert.equal(t.length, 32 * 32 * 4 * LAYERS); assert.equal(genNoise(16).length, 16 * 16 * 4);
  for (const u of Object.values(UPGRADES)) assert.ok(ICON[u.icon]);
  for (const o of ODDITIES) assert.ok(ICON[o.id]);
  assert.equal(GUN_ICON.length, GUNS.length);
  for (const s of SPECIES) for (const h of [false, true]) assert.doesNotMatch(fishIcon(s, h), /undefined|NaN/, s.id);
});

test('every creature builds and animates through every state', async () => {
  const { FishView } = await gfx('fishanim');
  for (const s of SPECIES) {
    const v = new FishView(s.i, { detail: 0.5 }); assert.ok(finite(v.M.geo), s.id);
    const d = dims(s); v.setScale(s.len, d.size / s.len);
    const f = { x: 0, y: 0, z: 0, yaw: 0, t: 0.2, dur: 1, moving: 1, flash: 0.05, wind: 0.6, ...d };
    for (const st of FOE_STATES) for (const move of st === 'wind' || st === 'act' ? Object.keys(MOVES) : [undefined]) {
      v.update({ ...f, st, move }, 1 / 30);
      for (const b of Object.values(v.b)) assert.ok(Number.isFinite(b.position.y + b.rotation.x + b.scale.x), `${s.id} ${st} ${move}`);
    }
    // getting up turns smoothly out of the lying pose
    v.wasUp = false; v.update({ ...f, st: 'twitch', yaw: 1.2, t: 0.7 }, 1 / 60);
    v.update({ ...f, st: 'rise', yaw: 0, t: 0 }, 1 / 60);
    assert.ok(Math.abs(v.root.rotation.y - 1.2) < 0.01, `${s.id} snaps round on rising`);
    v.update({ ...f, st: 'rise', yaw: 0, t: 5 }, 1 / 60);
    assert.equal(v.root.rotation.y, 0);
    if (!v.crab) {
      // raised arms spread outward, clear of the face
      Object.assign(v.pose, { aLx: -2.4, aRx: -2.4, aLz: 0.9, aRz: 0.9, twist: 0, roll: 0, spin: 0, shake: 0 }); v.mv = 0; v.stand(1);
      v.root.rotation.set(0, 0, 0); v.inner.rotation.set(0, 0, 0); v.root.updateMatrixWorld(true);
      const at = n => v.b[n].matrixWorld.elements[12];
      assert.ok(at('foreL') > at('armL') && at('foreR') < at('armR'), `${s.id} arms cross overhead`);
    }
    v.dispose();
  }
});

test('guns, rods and people build and pose', async () => {
  const { gunModel } = await gfx('guns'), { Person, LOOKS } = await gfx('people'), { ViewModel, bobberGeo, RODS } = await gfx('viewmodel');
  for (const G of GUNS) assert.ok(finite(gunModel(G.id).geo), G.id);
  for (let i = 0; i < 5; i++) assert.ok(finite(bobberGeo(i)));
  const mae = new Person('mae', { detail: 0.5 });
  for (const g of ['wave', 'cheer', 'give', 'no', 'duck']) { mae.gesture(g, 1); mae.updateKeeper(0.1, { x: 1, y: 1, z: 3 }, true); }
  const p = new Person(LOOKS.length - 1, { detail: 0.5 });
  POSES.forEach((pose, i) => { p.updateAngler({ x: i * 0.1, y: 0, z: 0, yaw: 0, pitch: 0.2, pose, gun: i % 5, firing: true }, 1 / 30); assert.ok(Number.isFinite(p.tip.x + p.tip.y), pose); });
  const vm = new ViewModel(null), g = new Game({ seed: 1, skipIntro: true }), b = new Pilot({ shop: false });
  g.save.g = 31; g.force = [{ id: 'snapper', hostile: true }];
  for (let i = 0; i < 60 * 14; i++) { g.step(1 / 60, b.drive(g, 1 / 60)); for (const e of g.events.splice(0)) if (e.type === 'shot') vm.fire(e.gun); if (i % 3 === 0) vm.update(g, 0.05, { dx: 0.01, dy: 0, aspect: 1.7 }); }
  for (let i = 0; i < RODS.length; i++) vm.buildRod(i);
  for (let i = 0; i < 5; i++) { g.equip(i); g.p.held = 'gun'; g.p.ammo[i] = 0; g.reload(); for (let k = 0; k < 10; k++) { g.p.reloadT -= GUNS[i].reloadS / 10; vm.fire(i); vm.update(g, 0.05, { dx: 0, dy: 0, aspect: 0.5 }); } }
});

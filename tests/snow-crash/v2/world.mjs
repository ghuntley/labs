// Runs the game's real views in Node against a renderer that draws nothing.
// Used by the inventory scripts and by seam.test.mjs.
import fs from 'node:fs';
import module from 'node:module';
import { game, headless } from './common.mjs';

// Wraps exported functions of a game module so that calls to them are reported.
// Must run before the module is first imported.
export function watch(rel, names, report) {
  const hooks = globalThis.__scWatch ||= {};
  hooks[rel] = report;
  module.registerHooks({
    load(url, ctx, next) {
      if (!url.endsWith('/snow-crash/' + rel)) return next(url, ctx);
      let s = fs.readFileSync(new URL(url), 'utf8');
      for (const n of names) {
        const a = `export function ${n}(`, b = `export const ${n} = `;
        if (s.includes(a)) s = s.replace(a, `function ${n}__raw(`);
        else if (s.includes(b)) s = s.replace(b, `const ${n}__raw = `);
        else throw new Error(`${rel} has no ${n}`);
        s += `\nexport function ${n}(...a) { const done = globalThis.__scWatch['${rel}']('${n}', a); const r = ${n}__raw(...a); done?.(r); return r; }\n`;
      }
      return { format: 'module', source: s, shortCircuit: true };
    },
  });
}

export async function world(level = 'high', { w = 1280, h = 720 } = {}) {
  headless();
  const THREE = await game('js/gfx/three.js');
  const { QUALITY } = await game('js/gfx/quality.js');
  const { MOODS } = await game('js/gfx/sky.js');
  const { LOOK } = await game('js/gfx/mats.js');
  const { Kit } = await game('js/gfx/kit.js');
  const { View } = await game('js/view/all.js');
  const { rng } = await game('core/util.js');
  const { Bot } = await game('core/bot.js');

  const R = {
    canvas: null, scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(60, w / h, 0.1, 4000), auto: level,
    cssW: w, cssH: h, h, dyn: 1, time: 0, focus: new THREE.Vector3(), lens: { dist: 10, depth: 2, aperture: 0, play: false },
    fx: { blur: 0, hurt: 0, flash: 0, fade: 0, glitch: 0, snow: 0, mono: 0, thermal: 0, warp: 0 }, extra: [], frames: 0,
    setQuality(l) { this.level = l; this.q = { ...QUALITY[l] }; const [pom, range, shadow, bevels, tier, dress] = this.q.look; Object.assign(LOOK, { pom, range, shadow, bevels, tier, dress, level: l }); },
    resize(cw, ch) { this.cssW = cw; this.cssH = ch; },
    setMood(name, over = {}) { this.mood = { ...MOODS[name], ...over, name }; },
    makeWater() { const o = new THREE.Object3D(); o.userData.follow = () => {}; return o; },
    setBounce(c) { this.bounce = c; },
    lightStage(s) { this.stage = s; this.scene.add(s.group); },
    render(dt) { this.time += dt; this.frames++; },
    onLost() {},
  };
  R.setQuality(level);

  // Surface area per material, measured just before the merged geometry is built.
  const build = Kit.prototype.build;
  Kit.prototype.build = function (group, o) {
    const area = {};
    for (const b of this.b.values()) {
      const k = typeof b.mat === 'number' ? 'glow' : b.mat, P = b.p, I = b.i; let s = 0;
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i] * 3, c = I[i + 1] * 3, d = I[i + 2] * 3;
        const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
        s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      }
      area[k] = (area[k] || 0) + s;
    }
    this.area = area; this.tris = [...this.b.values()].reduce((t, b) => t + b.i.length / 3, 0);
    return build.call(this, group, o);
  };

  const V = new View(R);
  await V.load();
  let bot = null;
  return {
    THREE, R, V,
    async enter(g) { Math.random = rng(g.seed + 5); bot = new Bot(); V.cine = null; await V.enter(g); V.render(1 / 60); return V.v; },
    // Plays on with the scripted player.
    run(sec, dt = 1 / 30) {
      const g = V.g;
      for (let t = 0; t < sec; t += dt) {
        g.update(dt, bot.read(g, dt));
        for (const e of g.events.splice(0)) V.handle(e);
        V.render(dt);
      }
    },
  };
}

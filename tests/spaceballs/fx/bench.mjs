// The effects engine on a stand-in renderer, for running without a browser.
import * as THREE from '../../../games/spaceballs/js/gfx/three.js';
import { Effects } from '../../../games/spaceballs/js/fx/index.js';
import { Renderer } from '../../../games/spaceballs/js/gfx/renderer.js';
import { resolveLook } from '../../../games/spaceballs/js/gfx/looks.js';
import { Game } from '../../../games/spaceballs/js/core/game.js';
import { flush } from '../../../games/spaceballs/js/core/run.js';
import { content } from '../../../games/spaceballs/js/core/content.js';

export function bench(k = 1) {
  const U = v => ({ value: v });
  const R = {
    q: { fx: k, bloom: 4, detail: 1 }, scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(50, 1.7, 0.1, 12000), h: 720,
    sun: new THREE.DirectionalLight(0xffffff, 2), hemi: new THREE.HemisphereLight(0xffffff, 0, 0.5), sunDir: new THREE.Vector3(0, 1, 0),
    pool: [1, 2, 3, 4].map(() => new THREE.PointLight()), lights: [], fxLights: [], flashes: [], flashed: 0, time: 0, dim: 1, sky: { u: { uFlash: U(0) }, starDim: 1 },
    post: { grade: { uExp: U(1), uFx5: U(new THREE.Vector4()), uTintFx: U(new THREE.Vector4()), uShock: U([0, 1, 2].map(() => new THREE.Vector4())) } },
    flashLight(p, c, i, r, life) { if (!Number.isFinite(i + r + p.x + life)) throw new Error('bad flash'); R.flashed++; Renderer.prototype.flashLight.call(R, p, c, i, r, life); },
    fxLight(color, i, range) { const l = { pos: new THREE.Vector3(), color: new THREE.Color(color), i, range, off: () => { const n = R.fxLights.indexOf(l); if (n >= 0) R.fxLights.splice(n, 1); } }; R.fxLights.push(l); return l; },
  };
  for (const m of ['clearFlashes', 'ageFlashes', 'updateLights']) R[m] = Renderer.prototype[m];
  R.cam.position.set(0, 2, -6); R.cam.lookAt(0, 1, 0); R.cam.updateMatrixWorld();
  const V = { R, opts: { flash: 1, motion: 1, shake: 1 }, focus: new THREE.Vector3(), body: () => null };
  const fx = V.fx = new Effects(V); fx.strict = true;
  const load = (g, def, o) => { fx.clear(); V.g = g; fx.enter({ root: new THREE.Group(), def }, resolveLook(g.look, o?.env || def.env), g); };
  return { R, V, fx, load };
}

// How much is being drawn, after checking that every number is finite.
export function drawn(fx, what = '') {
  const F = fx.fx; let n = 0;
  for (const b of [F.glow, F.soft, F.icon]) {
    const c = b.g.instanceCount; n += c;
    for (const a of b.attrs) for (let i = 0; i < c * 4; i++) if (!Number.isFinite(a.array[i])) throw new Error(`${what}: bad ${b.kind} sprite`);
  }
  const r = F.rib.mesh.visible ? F.rib.g.drawRange.count : 0; n += r / 6;
  for (let i = 0; i < (r / 6) * 6; i++) if (!Number.isFinite(F.rib.P[i])) throw new Error(`${what}: bad ribbon`);
  for (const m of F.vol.live) if (m.visible) { n++; if (!Number.isFinite(m.position.x + m.scale.y + m.u.uA.value + m.u.uR.value.x)) throw new Error(`${what}: bad volume`); }
  for (const l of F.R.fxLights) if (!Number.isFinite(l.i + l.range + l.pos.x)) throw new Error(`${what}: bad light`);
  return n + F.debris.list.length + F.scars.list.length + (F.warp.active ? 1 : 0) + [...fx.live.values()].filter(L => L.w).length;
}

export async function stage(set = 'studio', k = 1) {
  const B = bench(k);
  const g = new Game({ id: 't', scenes: [{ id: 's', set, run: () => new Promise(() => {}) }] }, { ...content, lines: {}, strict: true, load: B.load });
  g.start(0); await flush(); await flush();
  B.g = g;
  B.tick = (secs, dt = 1 / 30, each) => { for (let t = 0; t < secs; t += dt) { g.step(dt, {}); for (const e of g.events) { if (e.type === 'fx') B.fx.play(e); B.fx.event(e, g); } g.events.length = 0; B.fx.update(dt, g); each?.(); } };
  B.tick(0.2);
  return B;
}

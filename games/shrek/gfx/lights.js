// Many authored lights share a small fixed pool of real lights, so shaders never recompile.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tune.js';

const HIDDEN = 31;
const flick = (t, s) => Math.sin(t * 1.0 + s) * .5 + Math.sin(t * 2.31 + s * 1.7) * .3 + Math.sin(t * 5.17 + s * .3) * .2;

export function createLights(R) {
  const list = [], flashes = [], pool = [], spots = [];
  const wp = new THREE.Vector3(), wt = new THREE.Vector3(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
  let flashClock = [];

  function setBudget(n, level) {
    for (const l of [...pool, ...spots]) { l.removeFromParent(); l.target?.removeFromParent(); l.dispose?.(); }
    pool.length = spots.length = 0;
    for (let i = 0; i < n; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.userData.pool = true; R.scene.add(l); pool.push(l); }
    const ns = [0, 1, 2, 2, 3][level];
    for (let i = 0; i < ns; i++) {
      const l = new THREE.SpotLight(0xffffff, 0, 20, .6, .5, 2); l.userData.pool = true;
      if (i === 0 && level >= 3) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.0005; l.shadow.normalBias = .03; l.shadow.autoUpdate = false; }
      R.scene.add(l, l.target); spots.push(l);
    }
    for (const e of list) e.slot = null;
  }

  function add(d = {}) {
    const spot = d.type === 'spot';
    const l = spot ? new THREE.SpotLight(d.color ?? 0xffc080, d.intensity ?? 30, d.range ?? d.distance ?? 20, d.angle ?? .6, d.penumbra ?? .5, d.decay ?? 2)
      : new THREE.PointLight(d.color ?? 0xffb060, d.intensity ?? 12, d.range ?? d.distance ?? 12, d.decay ?? 2);
    if (d.pos?.isVector3) l.position.copy(d.pos); else l.position.fromArray(d.pos || [0, 3, 0]);
    l.layers.set(HIDDEN);
    const parent = d.parent || R.scene;
    if (spot) { const t = d.target || d.to || [l.position.x, l.position.y - 5, l.position.z]; if (t.isVector3) l.target.position.copy(t); else l.target.position.fromArray(t); parent.add(l.target); }
    parent.add(l);
    const e = { l, d, spot, seed: list.length * 1.37 + Math.random() * (R.capture ? 0 : 10), w: 0, pos: new THREE.Vector3(), k: 1, score: 0, on: false, col: new THREE.Color(), flicker: d.flicker === true ? 1 : +d.flicker || 0, prio: d.priority || 1 };
    l.userData.gfx = e; l.remove = ((orig) => function (...a) { if (a.length) return orig.apply(this, a); drop(e); return this; })(l.remove);
    list.push(e);
    return l;
  }
  function drop(e) { const i = list.indexOf(e); if (i >= 0) list.splice(i, 1); e.l.removeFromParent(); if (e.spot) e.l.target.removeFromParent(); }

  function flash(pos, color = 0xffa050, intensity = 30, dur = .2, range = 12) {
    const k = R.settings.flash ?? 1; if (k <= 0 || !pos) return;
    const now = R.time; flashClock = flashClock.filter(t => now - t < 1 && now >= t);
    const lim = flashClock.length >= TUNE.flashMaxPerSec ? .35 : 1; flashClock.push(now);
    if (flashes.length > 6) flashes.shift();
    flashes.push({ pos: pos.isVector3 ? pos.clone() : new THREE.Vector3().fromArray(pos), col: new THREE.Color(color), i: intensity * k * lim, t: 0, dur: Math.max(.03, dur), range });
  }

  const live = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === R.scene) return true; } return false; };
  const active = [], halos = [], passing = [];
  // Intensity and reach a lamp has in this mood, without flicker.
  function power(e, look) {
    const l = e.l; let i = l.intensity, r = l.distance;
    if (!e.d.dynamic && look) {
      const hot = l.color.g < l.color.r * .15 && l.color.b < l.color.r * .15, rk = (look.lampReach ?? 1) * (hot ? look.hotReach ?? 1 : 1);
      i *= (look.lampK ?? 1) * (hot ? look.hotK ?? 1 : 1);
      if (rk !== 1 && r > 0) r = Math.max(Math.min(r, 6), r * rk);
    }
    else if (e.flicker && !e.d.passing && look?.fireK) { i *= look.fireK; r *= Math.sqrt(look.fireK); }
    return [i, r];
  }

  function update(dt, cam, focus, snap, haloK, look) {
    const gain = look?.lampK ?? 1, reach = look?.lampReach ?? 1, sat = look?.lampSat ?? 1;
    fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const fk = (R.settings.flash ?? 1) * .7 + .3;
    for (const e of list) {
      const l = e.l; e.vis = l.intensity > 0 && live(l);
      if (!e.vis) { e.score = 0; continue; }
      l.updateWorldMatrix(true, false); e.pos.setFromMatrixPosition(l.matrixWorld);
      const r = l.distance || 15; sph.set(e.pos, r);
      const d = Math.min(e.pos.distanceTo(focus), e.pos.distanceTo(cam.position));
      e.score = (l.intensity * e.prio) / (4 + d * d) * (fr.intersectsSphere(sph) ? 1 : .05) * (e.on ? 1.3 : 1);
      if (d > r + 60) e.score = 0;
      e.k = e.flicker && TUNE.on.flicker ? 1 + flick(R.time * TUNE.flickerHz, e.seed) * TUNE.flickerDepth * e.flicker * fk : 1;
    }
    for (let i = flashes.length - 1; i >= 0; i--) if ((flashes[i].t += dt) >= flashes[i].dur) flashes.splice(i, 1);
    const nf = Math.min(flashes.length, Math.max(1, pool.length >> 1));
    const cand = list.filter(e => e.score > 0).sort((a, b) => b.score - a.score);
    // In pooled moods, strong lamps hung high throw their light down in a cone.
    const down = look?.down || 0, floor = R.uniforms?.gGnd.value.w || 0;
    const hangs = e => down > 0 && !e.spot && !e.d.dynamic && e.l.intensity >= 100 && e.pos.y - floor > 7;
    const S = cand.filter(e => e.spot || hangs(e)).sort((a, b) => (b.d.shadow ? 1 : 0) - (a.d.shadow ? 1 : 0) || (b.spot ? 1 : 0) - (a.spot ? 1 : 0)).slice(0, spots.length);
    const Pn = cand.filter(e => !S.includes(e)).slice(0, pool.length - nf);
    const chosen = new Set([...S, ...Pn]);
    for (const e of list) { e.on = chosen.has(e); e.w = snap || !e.vis ? (e.on ? 1 : 0) : e.on ? Math.min(1, e.w + dt * TUNE.lightFadePerSec) : 0; }
    active.length = 0; halos.length = 0; passing.length = 0;
    const put = (L, e) => {
      const l = e.l; L.position.copy(e.pos); L.color.copy(l.color); L.intensity = l.intensity * e.k * e.w; L.distance = l.distance; L.decay = l.decay;
      if (e.d.dynamic && e.flicker && !e.d.passing && look?.fireK) { L.intensity *= look.fireK; L.distance *= Math.sqrt(look.fireK); }
      if (!e.d.dynamic) {
        // deep red lamps (embers, cracks) can be held tighter than the rest
        const hot = look && l.color.g < l.color.r * .15 && l.color.b < l.color.r * .15, rk = reach * (hot ? look.hotReach ?? 1 : 1);
        L.intensity *= gain * (hot ? look.hotK ?? 1 : 1);
        // shorter reach gathers the same lamp into a pool; small lamps keep their size
        if (rk !== 1 && l.distance > 0) L.distance = Math.max(Math.min(l.distance, 6), l.distance * rk);
        if (sat !== 1) { const c = L.color, g = c.r * .2126 + c.g * .7152 + c.b * .0722; c.setRGB(Math.max(0, g + (c.r - g) * sat), Math.max(0, g + (c.g - g) * sat), Math.max(0, g + (c.b - g) * sat)); }
      }
      if (e.flicker && TUNE.on.flicker) L.position.x += flick(R.time * 5, e.seed + 3) * .03 * e.flicker;
      active.push(L); if (e.d.passing || e.d.keep) passing.push(L);
      const h = (e.d.halo ?? (e.spot ? 0 : 1)) * haloK;
      if (h > 0) halos.push({ pos: L.position, r: Math.min(8, (l.distance || 10) * .6), col: e.col.copy(l.color).multiplyScalar(L.intensity * .0016 * h) });
    };
    pool.forEach((L, i) => {
      if (i < Pn.length) put(L, Pn[i]);
      else if (i - Pn.length < nf) { const f = flashes[flashes.length - 1 - (i - Pn.length)], u = 1 - f.t / f.dur; L.position.copy(f.pos); L.color.copy(f.col); L.intensity = f.i * u * u; L.distance = f.range; L.decay = 2; active.push(L); passing.push(L); }
      else { L.intensity = 0; L.distance = .01; }
    });
    spots.forEach((L, i) => {
      const e = S[i];
      if (!e) { L.intensity = 0; L.distance = .01; return; }
      put(L, e);
      if (e.spot) { e.l.target.updateWorldMatrix(true, false); L.target.position.copy(wt.setFromMatrixPosition(e.l.target.matrixWorld)); L.angle = e.l.angle; L.penumbra = e.l.penumbra; }
      else { L.target.position.set(e.pos.x, floor, e.pos.z); L.angle = down; L.penumbra = .8; L.distance = Math.max(L.distance, (e.pos.y - floor) * 2.2); }
      L.target.updateMatrixWorld();
      if (L.castShadow) { L.shadow.autoUpdate = !!e.d.shadow; L.shadow.intensity = e.d.shadow ? 1 : 0; if (!L.shadow.map) L.shadow.needsUpdate = true; L.shadow.camera.far = L.distance || 30; }
    });
  }
  return {
    add, flash, update, setBudget, power, list, active, halos, pool, passing,
    clear() { for (const e of [...list]) drop(e); flashes.length = 0; },
    clearFlashes() { flashes.length = 0; },
  };
}

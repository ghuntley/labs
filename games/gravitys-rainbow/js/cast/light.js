// The light on one face, solved once a frame: an exposure gain and colour balance for the whole face,
// and a soft key gathered out of flat ambient light whose shadows over brow, nose and lips are baked.
import * as THREE from '../gfx/three.js';
import { lumJS, clamp, sstep } from '../gfx/common.js';
import { lightAt } from '../gfx/light.js';
import { LOOK as T } from './tuning.js';
import { LIGHT_SLOTS } from './shade.js';

const INV_PI = 1 / Math.PI;
const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _f = new THREE.Vector3(), _x = new THREE.Vector3(), _F = new THREE.Vector3(), _d = new THREE.Vector3(), _own = new THREE.Vector3(), _k = new THREE.Vector3();
const _q = new THREE.Quaternion(), _la = { dir: new THREE.Vector3(), col: [0, 0, 0] };
const L3 = v => lumJS(v.x, v.y, v.z);
const faceW = c => { const t = clamp(c * 0.5 + 0.5, 0, 1); return 0.03 + 0.77 * t * t * (1.4 - 0.4 * t); };

/** Lights of a scene without a baked set. */
function plainLights(engine) {
  const o = { amb: [0, 0, 0], up: [0, 0, 0], dirs: [] };
  engine.scene.traverse(l => {
    if (!l.isLight || !l.visible || l.intensity <= 0) return;
    const c = [l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity];
    if (l.isHemisphereLight) { const g = [l.groundColor.r, l.groundColor.g, l.groundColor.b].map(v => v * l.intensity); for (let i = 0; i < 3; i++) { o.amb[i] += (c[i] + g[i]) / 2; o.up[i] += (c[i] - g[i]) / 2; } }
    else if (l.isAmbientLight) for (let i = 0; i < 3; i++) o.amb[i] += c[i];
    else if (l.isDirectionalLight) o.dirs.push({ dir: new THREE.Vector3().setFromMatrixPosition(l.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(l.target.matrixWorld)).normalize(), col: c });
  });
  return o;
}

export class FaceLight {
  constructor(engine, head, tone) {
    this.E = engine; this.head = head; this.tone = Math.max(lumJS(tone.r, tone.g, tone.b), 0.03);
    this.u = Array.from({ length: LIGHT_SLOTS }, () => new THREE.Vector4());
    this.u[0].set(1, 1, 1, 0.5); this.u[1].set(0.3, 0.3, 0.3, 0.3); this.u[2].set(0.5, 0.6, 0.6, 1); this.u[3].set(1, 0, 0.85, 1); this.u[4].set(0, 0, 0, 0.5);
    this.side = null; this.shape = 1;
  }

  /** handle: what set.attach returned. */
  solve(handle, snap = false, dt = 1 / 30) {
    const E = this.E, set = E.set, W = set?.world, fig = handle?.figure, L = handle?.light;
    this.head.getWorldPosition(_p); this.head.getWorldQuaternion(_q);
    _c.setFromMatrixPosition(E.camera.matrixWorld).sub(_p).normalize();
    _f.set(0, 0, 1).applyQuaternion(_q); _x.set(1, 0, 0).applyQuaternion(_q);
    _F.copy(_f).lerp(_c, 0.5).addScaledVector(_f, 0.01).normalize();

    const amb = [0, 0, 0], dir = [0, 0, 0], fill = [0, 0, 0]; let dtot = 0; _d.set(0, 0, 0); _own.set(0, 0, 0);
    const add = (d, c, k = 1) => {
      const w = faceW(d.dot(_F)) * INV_PI * k, l = lumJS(c[0], c[1], c[2]) * INV_PI * k;
      for (let i = 0; i < 3; i++) dir[i] += c[i] * w;
      _d.addScaledVector(d, l); dtot += l;
    };
    let rim = 0.5;
    if (fig && W && L) {
      const c0 = L.c0.value, cx = L.cx.value, cy = L.cy.value, cz = L.cz.value;
      ['x', 'y', 'z'].forEach((a, i) => { amb[i] = Math.max(0, c0[a] + cx[a] * _F.x + cy[a] * _F.y + cz[a] * _F.z) * INV_PI; });
      const a0 = Math.max(L3(c0), 1e-5); _own.set(L3(cx), L3(cy), L3(cz)).multiplyScalar(L3(c0) / a0 * INV_PI);
      const key = L.key.value, fl = L.fill.value;
      if (E.q.level > 0) {
        add(L.keyDir.value, [key.x, key.y, key.z]);
        for (let i = 0; i < 3; i++) fill[i] = fl.getComponent(i) * INV_PI * T.fill * 0.6;
      } else for (let i = 0; i < 3; i++) amb[i] += key.getComponent(i) * Math.max(0, L.keyDir.value.dot(_F)) * INV_PI + fl.getComponent(i) * 0.5 * INV_PI;
      if (W.hasSun) add(W.sunDir, W.sunCol, clamp(fig.cur?.[12] ?? 1, 0, 1));
      for (const l of E.gfx?.lights?.active || []) if (l.diffuse > 0 && lightAt(l, _p, _la) > 0) add(_la.dir, _la.col);
      rim = clamp(L3(L.rim.value) / Math.max(fig.level || 0.5, 0.3), 0, 1.5) * 0.8;
    } else {
      const now = E.time;
      if (!E._castPlain || E._castPlain.set !== set || now - E._castPlain.t > 1) E._castPlain = { ...plainLights(E), set, t: now };
      const o = E._castPlain;
      for (let i = 0; i < 3; i++) amb[i] = Math.max(0, o.amb[i] + o.up[i] * _F.y) * INV_PI;
      for (const d of o.dirs) add(d.dir, d.col);
      if (!o.dirs.length && lumJS(...amb) < 1e-4) amb.fill(0.3);
    }
    const aL = lumJS(...amb), dL = lumJS(...dir), fL = lumJS(...fill), tot = aL + dL + fL;
    const coh = dtot > 1e-6 ? _d.length() / dtot : 0;
    const frontal = coh > 0 ? sstep(0.75, 0.97, _d.dot(_c) / _d.length()) : 0;
    const shaped = dL * sstep(0.3, 0.8, coh) * (1 - 0.6 * frontal), flat = 1 - shaped / Math.max(tot, 1e-6);
    const shapeK = T.shape * this.shape * (T.shapeLit + (1 - T.shapeLit) * sstep(0.2, 0.75, flat));

    // Which side the soft key comes from: the scene's own light where that is clearly to one side,
    // otherwise the side turned away from the camera.
    _own.addScaledVector(_d, 0.8);
    const cx = _c.dot(_x), side = 2 * _own.dot(_x) / (aL + dtot + 1e-5) - 1.2 * cx - 0.05;
    let s = clamp(side * 4, -1, 1);
    if (this.side !== null && !snap) s = this.side + (s - this.side) * (1 - Math.exp(-dt * 3));
    this.side = s;
    const wl = Math.max(s, 0), wr = Math.max(-s, 0), wt = 1 - Math.abs(s);
    _k.set(0.75 * (wl - wr), 0.65 * (wl + wr) + 0.9 * wt, 0.62 * (wl + wr) + 0.6 * wt).normalize().applyQuaternion(_q);
    const seen = wl * (1.17 + 0.75 * cx) + wr * (1.17 - 0.75 * cx) + wt * (1.2 - 0.3 * cx * cx);

    // exposure and balance
    const expo = (E.gfx?.baseExposure || 1) * Math.max(0.05, E.fx?.exposure?.value ?? 1);
    const ref = [0, 1, 2].map(i => amb[i] + dir[i] + fill[i]), rl = Math.max(lumJS(...ref), 1e-5);
    const r = Math.max(rl * expo, 1e-4) / T.meterTarget;
    const lv = clamp(r ** -(r > 1 ? T.meterPress : T.meterLift), T.meterMin, T.meterMax) * clamp((0.32 / this.tone) ** 0.25, 0.92, 1.5);
    const ch = ref.map(v => v / rl), cast = Math.max(...ch) - Math.min(...ch), amt = T.balance * (0.6 + 0.4 * sstep(0.1, 1, cast));
    const g = ch.map(v => clamp(1 / Math.max(v, 0.12), 0.35, 3.5) ** amt), gl = Math.max(lumJS(ch[0] * g[0], ch[1] * g[1], ch[2] * g[2]), 1e-3);

    const u = this.u;
    u[0].set(g[0] / gl * lv, g[1] / gl * lv, g[2] / gl * lv, shapeK);
    u[1].set(amb[0], amb[1], amb[2], Math.max(tot, 1e-3));
    u[2].set(_k.x, _k.y, _k.z, expo);
    u[3].set(wl, wr, 1 / (1 + (seen - 1) * 0.8), 1);
    u[4].set(fill[0], fill[1], fill[2], rim);
  }
}

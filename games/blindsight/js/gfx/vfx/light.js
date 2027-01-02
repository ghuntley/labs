// The light that reaches a puff of vapour: baked light where a place has it, the scene's lamps otherwise.
import * as THREE from '../three.js';
import { lightAt, makeSample, field } from '../core/lighting.js';
import { hub } from '../core/hub.js';
import { VFX } from './tuning.js';

const S = makeSample(), P = new THREE.Vector3(), C = new THREE.Color(), F = new THREE.Vector3();
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const makeLight = () => ({ amb: [0, 0, 0], key: [0, 0, 0], dir: [0, 1, 0] });

export class LightProbe {
  constructor(R) { this.R = R; this.cache = new Map(); this.t = 0; this.lamps = []; this.extra = []; this.torch = { on: false, p: new THREE.Vector3(), d: new THREE.Vector3(), c: [0, 0, 0] }; }
  clear() { this.cache.clear(); this.lamps = []; this.extra = []; this.t = 0; }

  step(dt) {
    const R = this.R; this.t += dt;
    if (this.t > VFX.lightRefreshS * 4 || this.provider !== field.provider) { this.cache.clear(); this.t = 0; this.provider = field.provider; }
    // lamps that move: flashes and anything the effects themselves carry
    this.lamps.length = 0;
    for (const f of R.flashes || []) if (f.life > 0) this.lamps.push({ x: f.pos.x, y: f.pos.y, z: f.pos.z, r: f.color.r * f.i * f.life / f.max, g: f.color.g * f.i * f.life / f.max, b: f.color.b * f.i * f.life / f.max, range: f.range });
    for (const l of this.extra) if (l.i > 0) this.lamps.push({ x: l.pos.x, y: l.pos.y, z: l.pos.z, r: l.c.r * l.i, g: l.c.g * l.i, b: l.c.b * l.i, range: l.range });
    const T = this.torch, o = R.env?.o;
    T.on = !!(R.torch?.visible && R.torchI > 0);
    if (T.on) {
      T.p.set(0.25, -0.2, 0.1).applyMatrix4(R.cam.matrixWorld); R.cam.getWorldDirection(T.d);
      const k = R.torchI * (R.torchK ?? 1) * VFX.torchGain; C.copy(R.torch.color);
      T.c[0] = C.r * k; T.c[1] = C.g * k; T.c[2] = C.b * k;
    }
    this.inside = !!(o?.noSky || o?.inside);
  }

  // Steady light at a point, cached on a coarse grid.
  at(x, y, z) {
    const q = VFX.lightCellM, k = `${Math.round(x / q)},${Math.round(y / q)},${Math.round(z / q)}`;
    let L = this.cache.get(k);
    if (!L) { if (this.cache.size > 400) this.cache.clear(); L = this.sample(x, y, z, makeLight()); this.cache.set(k, L); }
    return L;
  }

  sample(x, y, z, out) {
    const R = this.R, o = R.env?.o || {}, inside = !!(o.noSky || o.inside);
    let ar = 0, ag = 0, ab = 0, kr = 0, kg = 0, kb = 0, dx = 0, dy = 0, dz = 0;
    const key = (x1, y1, z1, r, g, b) => { const w = lum(r, g, b) + 1e-6; dx += x1 * w; dy += y1 * w; dz += z1 * w; kr += r; kg += g; kb += b; };
    const lamp = (l, share) => {
      const ex = l.pos.x - x, ey = l.pos.y - y, ez = l.pos.z - z, d = Math.max(0.3, Math.hypot(ex, ey, ez)), range = l.range || 12;
      if (d > range) return;
      const win = Math.max(0, 1 - (d / range) ** 4) ** 2, i = (l.i || 0) * (l.k ?? 1) * (R.dim ?? 1) * win / Math.pow(d, 1.5) * share * VFX.lampGain;
      C.set(l.color); key(ex / d, ey / d, ez / d, C.r * i, C.g * i, C.b * i);
    };
    let sun = 1;
    const s = field.provider ? lightAt(P.set(x, y, z), S, { fx: true }) : null;
    if (s && s.on) {
      const sh = s.sh, g = VFX.ambientGain;
      ar = sh[0] * g; ag = sh[1] * g; ab = sh[2] * g;
      // the directional part of the harmonics joins the key
      const lx = lum(sh[3], sh[4], sh[5]), ly = lum(sh[6], sh[7], sh[8]), lz = lum(sh[9], sh[10], sh[11]), ll = Math.hypot(lx, ly, lz);
      if (ll > 1e-4) {
        const nx = lx / ll, ny = ly / ll, nz = lz / ll, e = [0, 1, 2].map(c => Math.max(0, sh[3 + c] * nx + sh[6 + c] * ny + sh[9 + c] * nz) * g);
        key(nx, ny, nz, e[0] * 1.4, e[1] * 1.4, e[2] * 1.4); ar = Math.max(0, ar - e[0] * 0.5); ag = Math.max(0, ag - e[1] * 0.5); ab = Math.max(0, ab - e[2] * 0.5);
      }
      for (const k of s.keys || []) key(k.dir[0], k.dir[1], k.dir[2], k.col[0], k.col[1], k.col[2]);
      sun = s.sun ?? 1;
      const keep = hub.services.light?.G?.uBsGain?.value?.z || 0;
      if (keep > 0) for (const l of R.lights || []) if (!l.off && !l.fill && !l.vfx) lamp(l, keep);
    } else {
      const h = R.hemi, hi = h.intensity, env = R.scene.environmentIntensity ?? 1, L = R.env?.L;
      ar = (h.color.r * 0.6 + h.groundColor.r * 0.4) * hi; ag = (h.color.g * 0.6 + h.groundColor.g * 0.4) * hi; ab = (h.color.b * 0.6 + h.groundColor.b * 0.4) * hi;
      if (L?.zen) { const e = env * 1.6; ar += (L.zen.r + L.hor.r) * 0.5 * e; ag += (L.zen.g + L.hor.g) * 0.5 * e; ab += (L.zen.b + L.hor.b) * 0.5 * e; }
      ar *= VFX.ambientGain; ag *= VFX.ambientGain; ab *= VFX.ambientGain;
      for (const l of R.lights || []) if (!l.off && !l.fill && !l.vfx) lamp(l, 1);
      if (inside) sun = 0.5;
    }
    const si = (R.sun?.intensity || 0) * sun;
    if (si > 0) key(R.sunDir.x, R.sunDir.y, R.sunDir.z, R.sun.color.r * si, R.sun.color.g * si, R.sun.color.b * si);
    const dl = Math.hypot(dx, dy, dz);
    if (dl > 1e-6) { out.dir[0] = dx / dl; out.dir[1] = dy / dl; out.dir[2] = dz / dl; } else { out.dir[0] = 0; out.dir[1] = 1; out.dir[2] = 0; }
    const m = VFX.minAmbient;
    out.amb[0] = Math.max(m, ar); out.amb[1] = Math.max(m, ag); out.amb[2] = Math.max(m, ab);
    out.key[0] = kr; out.key[1] = kg; out.key[2] = kb;
    return out;
  }

  // Steady light plus whatever moves this frame.
  live(x, y, z, out) {
    const b = this.at(x, y, z);
    let kr = b.key[0], kg = b.key[1], kb = b.key[2];
    const w0 = lum(kr, kg, kb) + 1e-6; let dx = b.dir[0] * w0, dy = b.dir[1] * w0, dz = b.dir[2] * w0;
    for (const l of this.lamps) {
      const ex = l.x - x, ey = l.y - y, ez = l.z - z, d = Math.max(0.4, Math.hypot(ex, ey, ez)); if (d > l.range) continue;
      const i = Math.max(0, 1 - (d / l.range) ** 4) ** 2 / Math.pow(d, 1.5), w = lum(l.r, l.g, l.b) * i;
      kr += l.r * i; kg += l.g * i; kb += l.b * i; dx += ex / d * w; dy += ey / d * w; dz += ez / d * w;
    }
    const T = this.torch;
    if (T.on) {
      F.set(x - T.p.x, y - T.p.y, z - T.p.z); const d = Math.max(0.5, F.length()); F.multiplyScalar(1 / d);
      const c = F.dot(T.d), cone = Math.min(1, Math.max(0, (c - 0.82) / 0.12));
      if (cone > 0) { const i = cone / Math.pow(d, 1.2), w = lum(T.c[0], T.c[1], T.c[2]) * i; kr += T.c[0] * i; kg += T.c[1] * i; kb += T.c[2] * i; dx -= F.x * w; dy -= F.y * w; dz -= F.z * w; }
    }
    const dl = Math.hypot(dx, dy, dz) || 1;
    out.amb[0] = b.amb[0]; out.amb[1] = b.amb[1]; out.amb[2] = b.amb[2];
    out.key[0] = kr; out.key[1] = kg; out.key[2] = kb;
    out.dir[0] = dx / dl; out.dir[1] = dy / dl; out.dir[2] = dz / dl;
    return out;
  }
}

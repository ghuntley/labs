// Tuning for how fleet models and set machinery move. Units are in the names.
export const F = {
  // state channels that jump (prop.set) glide to their target over this long; tweened channels pass straight through
  doorS: 0.7, hatchS: 0.8, ladderS: 1.4, gearS: 1.2, leverS: 0.25, thrustS: 0.5, hyperS: 0.6, jamS: 0.5, bayS: 2.5, morphS: 6, explodeS: 4, miscS: 0.6,
  // a change smaller than this in one frame counts as a tween and is followed exactly
  jumpMin: 0.2,
  // overshoot on doors and levers (share of travel)
  overshootK: 0.06,
  // idle life
  radarTurnRadS: 0.5, hoverBobM: 0.03, hoverBobHz: 0.7, engineFlickerK: 0.08, engineFlickerHz: 23,
  merchSpinRadS: 1.8, merchBobM: 0.08, merchBobHz: 0.5, merchHoverM: 0.75,
  planetSpinRadS: 0.004, cloudSpinRadS: 0.007,
  // level of detail: switch to the light mesh beyond this many model radii
  lodRadii: 14, lodHystK: 0.15,
  // small craft and props
  lidS: 0.6, lidOpenRad: 1.85, hatchOpenRad: 1.9, flagHz: 9, flagRad: 0.25, wheelRM: 0.14, wheelMaxM: 2,
  // the idol
  idolDoorS: 1.5, idolEyesS: 0.5, idolDoorM: 1.75, idolShakeM: 0.015, idolShakeHz: 31, flameHz: 11, flameK: 0.25, flameLightK: 14, flameLightM: 9,
  // horse gait: the rider's bob in anim/loops.js runs at |sin(t * 7)|, so the stride keeps step with it
  gallopHz: 2.23, walkHz: 1.1, breathHz: 0.35, gaitS: 0.4, strideRad: 0.62, kneeRad: 1.1, gallopBobM: 0.05, gallopPitchRad: 0.06,
  nodRad: 0.12, tailRad: 0.3, walkMinMS: 0.4, gallopMinMS: 5,
  // vacuum
  vacShakeM: 1.2, vacShakeHz: 9, bagSwellK: 0.9,
  // cabin dressing
  dangleK: 30, dangleDamp: 2.5, dangleShake: 40, bobbleHz: 2.2, bobbleRad: 0.12, curtainS: 0.8, scopeDropM: 1.3,
  // shadow coverage for capital ships
  shadowMaxM: 1400, shadowMinM: 30,
};
export const ON = { ease: true, overshoot: true, idle: true, flicker: true, lod: true, autoShadow: true };

// Follows a state channel. Jumps are eased over `secs`; gradual changes pass through.
export class Ease {
  constructor(secs = F.miscS, over = 0) { this.secs = secs; this.over = over; this.v = undefined; this.t = 1; this.from = 0; this.to = 0; this.last = 0; }
  step(target, dt) {
    target = +target || 0;
    if (this.v === undefined || !ON.ease) { this.v = this.to = this.last = target; this.t = 1; return this.v; }
    if (target !== this.last) {
      if (Math.abs(target - this.last) >= F.jumpMin && this.secs > 0) { this.from = this.v; this.to = target; this.t = 0; }
      else if (this.t < 1) this.to = target;
      else this.v = this.to = target;
      this.last = target;
    }
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.secs);
      const u = this.t; let e = u * u * (3 - 2 * u);
      if (this.over && ON.overshoot) { const c = this.over * 17, q = u - 1; e = 1 + (c + 1) * q * q * q + c * q * q; }
      this.v = this.t >= 1 ? this.to : this.from + (this.to - this.from) * e;
    }
    return this.v;
  }
  snap(v) { this.v = this.to = this.last = v; this.t = 1; return v; }
}

// A bank of eased channels for one object. spec: { name: [secs, overshoot] }
export function bank(spec) {
  const E = {}, out = {};
  for (const k in spec) { const s = spec[k]; E[k] = Array.isArray(s) ? new Ease(s[0], s[1]) : new Ease(s); }
  out.step = (st, dt) => { for (const k in E) out[k] = E[k].step(st?.[k] ?? 0, dt); return out; };
  out.reset = () => { for (const k in E) E[k].v = undefined; };
  return out;
}
export const seg = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lin = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));

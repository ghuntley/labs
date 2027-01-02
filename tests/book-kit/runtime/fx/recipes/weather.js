import { arr } from '../draw.js';
import { vec } from '../util.js';
import { TUNE } from '../tuning.js';

const R = {};

// Light arriving on small airborne particles, as outgoing radiance per unit albedo.
function ambient(fx, out, k = 1) {
  const L = fx.light.global, sh = L.sh;
  for (let c = 0; c < 3; c++) out[c] = (Math.max(0, sh[c] + sh[6 + c] * 0.5) + L.key[c] * 0.45 + L.col2[c] * 0.4) / Math.PI * k;
  return out;
}

// fields: [{ kind, share, box, fall, wind, ... }]
function weather({ channels = {}, fields, gust = 0, extra, books = [] }) {
  return {
    loop: true, size: 30, set: 'weather', noCull: true, fadeOut: TUNE.weatherFadeS, channels, books, scaleByRadius: false,
    start(e) {
      const fx = e.fx, total = fx.q.weather * (e.o.density ?? 1);
      e.state.f = fields.filter(f => (f.min ?? 0) <= fx.q.detail && !(f.splash && e.o.splashes === false)).map(f => {
        const box = e.o.area ? arr(vec(e.o.area)) : f.box || [TUNE.weatherBoxM, TUNE.weatherBoxM * 0.6, TUNE.weatherBoxM];
        const vol = e.o.area ? Math.min(1.5, (box[0] * box[2]) / (28 * 28)) : 1;
        const d = fx.field({ ...f, box, count: Math.max(8, total * f.share * vol), color: e.o.color != null ? e.color : f.color, color2: e.o.color != null ? e.color : f.color2, shelter: e.o.shelter, seed: e.seed + fields.indexOf(f) });
        d.center = [0, 0, 0]; d.spec = f; return d;
      });
      e.state.wind = e.o.wind ? vec(e.o.wind) : null;
      e.state.next = 3;
      place(e, 0);
    },
    update(e, dt) { place(e, dt); extra?.(e, dt, amount(e)); },
    dispose(e) { for (const f of e.state.f || []) e.fx.dropField(f); },
  };
  function amount(e) { return (e.amount ?? e.intensity) * e.fade; }
  function place(e, dt) {
    const fx = e.fx, k = amount(e), w = e.state.wind || fx.windV, cam = fx.cam;
    const g = 1 + gust * (Math.sin(e.age * 0.7) * 0.5 + Math.sin(e.age * 1.9 + 1) * 0.3);
    for (const f of e.state.f) {
      const s = f.spec, b = f.box;
      f.amount = Math.min(1, k * (s.k ?? 1)) * e.opacity; f.time = e.age; f.hidden = e.hidden;
      if (e.o.area) f.center = arr(e.pos);
      else { // lead the camera so most particles are in view
        const ahead = b[0] * 0.3; f.center[0] = cam.pos[0] - cam.back[0] * ahead; f.center[2] = cam.pos[2] - cam.back[2] * ahead; f.center[1] = cam.pos[1] + b[1] * (s.lift ?? 0.25);
      }
      const gy = fx.groundFn(f.center[0], f.center[2]); f.floor = e.o.floor ?? gy;
      if (s.splash && !Number.isFinite(f.floor)) f.amount = 0;
      const wk = (s.wind ?? 1) * g;
      f.vel[0] = w.x * wk + (s.drift?.[0] || 0) * g; f.vel[1] = -(s.fall || 0) + w.y * wk; f.vel[2] = w.z * wk + (s.drift?.[2] || 0) * g;
      for (let i = 0; i < 3; i++) f.offset[i] += f.vel[i] * dt;
      ambient(fx, f.light, s.bright ?? 1);
    }
  }
}

const rain = (o = {}) => [
  { kind: 'rain', share: 0.55, box: [22, 14, 22], size: 0.006, len: 0.022, fall: 9, wind: 1, opacity: 0.32, color: [0.8, 0.85, 0.95], bright: 1.6, catch: 1.5, ...o },
  { kind: 'rain', share: 0.3, box: [50, 26, 50], size: 0.014, len: 0.03, fall: 9, wind: 1, opacity: 0.22, color: [0.8, 0.85, 0.95], bright: 1.5, min: 1, ...(o.far || {}) },
  { kind: 'splash', splash: true, share: 0.06, box: [16, 1, 16], size: 0.07, swayHz: 3.5, opacity: 0.5, color: [0.85, 0.9, 1], bright: 1.6, min: 1 },
  { kind: 'ripple', splash: true, share: 0.05, box: [16, 1, 16], size: 0.16, swayHz: 1.8, opacity: 0.35, color: [0.85, 0.9, 1], bright: 1.8, min: 1 },
];
R.rain = weather({ channels: { rain: 1 }, fields: rain(), gust: 0.3 });
R.drizzle = weather({ channels: { rain: 0.3 }, fields: rain({ share: 0.3, size: 0.004, len: 0.015, fall: 5, opacity: 0.25 }) });
R.storm = weather({ channels: { rain: 1 }, gust: 0.6, fields: rain({ share: 0.8, fall: 11, wind: 1.5, drift: [4, 0, 1], len: 0.028, opacity: 0.38, far: { share: 0.4, fall: 11, wind: 1.5, drift: [4, 0, 1] } }),
  extra(e, dt, k) {
    if (e.o.lightning === false || k < 0.4) return;
    if ((e.state.next -= dt) > 0) return;
    e.state.next = e.rand.range(5, 12);
    const a = e.rand() * 6.283, d = e.rand.range(50, 110), c = e.fx.camPos, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, g = e.fx.groundFn(x, z);
    e.child('lightning', { pos: [x, Number.isFinite(g) ? g : c.y - 10, z], height: 70, debris: false, mark: false, smoke: false });
  } });

const snow = (o = {}) => [
  { kind: 'snow', share: 0.5, box: [16, 10, 16], size: 0.016, sizeVar: 0.6, fall: 1.1, wind: 0.8, sway: 0.35, swayHz: 1.2, opacity: 0.9, color: [0.95, 0.97, 1], bright: 1.3, ...o },
  { kind: 'snow', share: 0.4, box: [40, 20, 40], size: 0.035, sizeVar: 0.5, fall: 1.2, wind: 0.8, sway: 0.5, swayHz: 1, opacity: 0.8, color: [0.95, 0.97, 1], bright: 1.3, min: 1, ...o, ...(o.share ? { share: o.share * 0.7 } : {}) },
];
R.snow = weather({ channels: { snow: 1 }, fields: snow(), gust: 0.4 });
R.blizzard = weather({ channels: { snow: 1, fog: 0.5 }, gust: 0.5, fields: snow({ fall: 2.5, wind: 2, drift: [9, 0, 3], len: 0.02, share: 0.6, opacity: 0.8 }) });
R.ash = weather({ channels: { ash: 1 }, fields: [{ kind: 'ash', share: 0.25, box: [18, 10, 18], size: 0.018, fall: 0.6, wind: 1, sway: 0.5, swayHz: 1, opacity: 0.8, color: [0.12, 0.12, 0.12], color2: [0.4, 0.4, 0.4] }] });
R.ember_storm = weather({ channels: { ash: 0.5 }, fields: [{ kind: 'ember', share: 0.12, box: [20, 10, 20], size: 0.02, fall: -0.6, wind: 1.2, sway: 0.6, swayHz: 1.5, blink: 6, len: 0.02, glow: 5, color: [1, 0.35, 0.06], color2: [1, 0.6, 0.15] }] });
R.firefly_field = weather({ fields: [{ kind: 'firefly', share: 0.03, box: [24, 3, 24], lift: 0, size: 0.06, fall: 0, wind: 0.1, sway: 1.2, swayHz: 0.5, blink: 1.5, glow: 5, color: [0.7, 1, 0.25] }] });
R.motes = weather({ fields: [{ kind: 'mote', share: 0.1, box: [12, 8, 12], size: 0.008, fall: 0.03, wind: 0.3, sway: 0.3, swayHz: 0.4, opacity: 0.6, color: [1, 1, 1], bright: 2.5 }] });

export default R;

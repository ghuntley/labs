// Acoustic spaces. Each is a synthetic stereo impulse response built from a few numbers.
import { rng } from '../core/util.js';

// sec: decay time, pre: pre-delay s, damp: 0 bright .. 1 dark, wet: send level, early: [count, spread s, level],
// echo: [delay s, level] discrete slap, low: low-frequency build-up
export const SPACES = {
  none: null,
  car: { sec: 0.18, pre: 0.002, damp: 0.7, wet: 0.35, early: [8, 0.012, 0.8] },
  small: { sec: 0.4, pre: 0.004, damp: 0.6, wet: 0.5, early: [10, 0.02, 0.7] },
  room: { sec: 0.65, pre: 0.008, damp: 0.55, wet: 0.6, early: [12, 0.03, 0.6] },
  office: { sec: 0.8, pre: 0.01, damp: 0.5, wet: 0.6, early: [12, 0.035, 0.6] },
  club: { sec: 1.1, pre: 0.014, damp: 0.7, wet: 0.6, early: [12, 0.05, 0.5] },
  corridor: { sec: 1.3, pre: 0.006, damp: 0.4, wet: 0.75, early: [16, 0.06, 0.8], flutter: 0.011 },
  hall: { sec: 2.2, pre: 0.022, damp: 0.5, wet: 0.85, early: [14, 0.08, 0.6] },
  bath: { sec: 2.8, pre: 0.015, damp: 0.15, wet: 1.0, early: [18, 0.07, 0.9] },
  tile: { sec: 1.0, pre: 0.004, damp: 0.2, wet: 0.75, early: [12, 0.025, 0.9] },
  lab: { sec: 1.6, pre: 0.012, damp: 0.3, wet: 0.75, early: [14, 0.05, 0.7] },
  street: { sec: 1.5, pre: 0.03, damp: 0.6, wet: 0.5, early: [6, 0.12, 0.5], echo: [0.14, 0.35] },
  alley: { sec: 1.4, pre: 0.012, damp: 0.45, wet: 0.7, early: [10, 0.06, 0.8], echo: [0.07, 0.5], flutter: 0.023 },
  open: { sec: 0.9, pre: 0.05, damp: 0.7, wet: 0.25, early: [3, 0.2, 0.3], echo: [0.23, 0.2] },
  tunnel: { sec: 3.2, pre: 0.02, damp: 0.5, wet: 1.0, early: [16, 0.1, 0.7], echo: [0.19, 0.4] },
  subway: { sec: 2.6, pre: 0.025, damp: 0.35, wet: 0.9, early: [16, 0.1, 0.7], echo: [0.16, 0.35] },
  underworld: { sec: 5.0, pre: 0.045, damp: 0.6, wet: 1.1, early: [14, 0.18, 0.6], echo: [0.31, 0.35] },
  frozen: { sec: 2.4, pre: 0.06, damp: 0.55, wet: 0.7, early: [4, 0.2, 0.5], echo: [0.27, 0.45] },
  void: { sec: 4.5, pre: 0.08, damp: 0.75, wet: 0.8, early: [0, 0, 0], swell: 0.25 },
  memory: { sec: 3.0, pre: 0.04, damp: 0.45, wet: 0.9, early: [6, 0.1, 0.3], swell: 0.12 },
};

// Looks, ambiences and likely other names.
const ALIAS = {
  dry: 'none', off: 'none', silence: 'none', outdoor: 'open', outside: 'open', exterior: 'open', rooftop: 'open', roof: 'open', beach: 'open', sea: 'open',
  river: 'open', dawn: 'open', day: 'open', night: 'street', rain: 'street', city: 'street', midnight: 'frozen', interior: 'room', inside: 'room', dim: 'room',
  warm: 'room', home: 'room', apartment: 'room', hotel: 'corridor', hallway: 'corridor', stairwell: 'corridor', stairs: 'corridor', lobby: 'hall',
  bar: 'club', theatre: 'hall', large: 'hall', church: 'hall', cathedral: 'underworld', cave: 'underworld', cavern: 'underworld', chamber: 'underworld',
  bathroom: 'tile', bathhouse: 'bath', pool: 'bath', aquarium: 'bath', canal: 'tunnel', sewer: 'tunnel', train: 'car', cell: 'tile',
  space: 'void', dream: 'memory', flashback: 'memory', warehouse: 'hall', station: 'subway', precinct: 'office',
};

export function spaceFor(kind) {
  if (kind === null || kind === undefined || kind === false) return 'none';
  const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  if (has(SPACES, kind)) return kind;
  return has(ALIAS, kind) ? ALIAS[kind] : 'room';
}

// Returns [left, right] Float32Arrays, energy-normalised.
export function impulse(kind, rate, maxSec = 6) {
  const S = SPACES[kind]; if (!S) return null;
  const sec = Math.min(S.sec, maxSec), pre = Math.floor(S.pre * rate), n = Math.floor(sec * rate);
  const out = [new Float32Array(pre + n), new Float32Array(pre + n)];
  for (let c = 0; c < 2; c++) {
    const r = rng(`${kind}${c}`), d = out[c];
    // two bands decaying at different rates
    const kLo = Math.exp(-6.9 / (sec * rate)), kHi = Math.exp(-6.9 / (sec * (1 - 0.75 * S.damp) * rate));
    const a = 1 - Math.exp(-2 * Math.PI * (1400 - 700 * S.damp) / rate);
    const rise = Math.max(1, (S.swell || 0.01 + sec * 0.008) * rate);
    let lo = 0, eLo = 1, eHi = 1;
    for (let i = 0; i < n; i++) {
      const w = r() * 2 - 1; lo += a * (w - lo);
      const g = i < rise ? i / rise : 1;
      d[pre + i] = (lo * 1.8 * eLo + (w - lo) * 0.7 * eHi) * g;
      eLo *= kLo; eHi *= kHi;
    }
    let e = 0; for (let i = pre; i < d.length; i++) e += d[i] * d[i];
    const norm = 1 / Math.sqrt(e || 1); for (let i = pre; i < d.length; i++) d[i] *= norm;
    const [cnt, spread, lvl] = S.early;
    const tap = (t, g) => { const i = pre + Math.floor(t * rate); for (let k = 0; k < 24 && i + k < d.length; k++) d[i + k] += g * Math.exp(-k / 5) * (k % 2 ? 0.6 : 1) * 0.5; };
    for (let i = 0; i < cnt; i++) tap(0.002 + r() * spread, lvl * 0.5 * (1 - i / (cnt + 4)) * (r() < 0.5 ? -1 : 1));
    if (S.flutter) for (let i = 1; i < 14; i++) tap(S.flutter * i + c * 0.0007, 0.25 * Math.exp(-i / 5));
    if (S.echo) for (let i = 1; i <= 3; i++) {
      const at = pre + Math.floor((S.echo[0] * i + c * 0.004) * rate), g = S.echo[1] * 0.12 / i;
      for (let k = 0; k < rate * 0.02 && at + k < d.length; k++) d[at + k] += (r() * 2 - 1) * g * Math.exp(-k / (rate * 0.005));
    }
    const f = Math.floor(n * 0.1); for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f;
  }
  return out;
}

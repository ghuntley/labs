// Room acoustics: generated impulse responses and the mapping from sets to presets.
import { rng } from '../core/util.js';

// rt: decay seconds, pre: predelay s, damp: high-frequency decay ratio, er: early reflection spread s, wet, size
export const REVERBS = {
  dry: { rt: 0.25, pre: 0.004, damp: 0.5, er: 0.012, wet: 0.08 },
  small: { rt: 0.4, pre: 0.006, damp: 0.45, er: 0.015, wet: 0.16 },
  room: { rt: 0.7, pre: 0.01, damp: 0.5, er: 0.025, wet: 0.2 },
  office: { rt: 0.55, pre: 0.012, damp: 0.4, er: 0.03, wet: 0.16 },
  wood: { rt: 0.9, pre: 0.012, damp: 0.55, er: 0.03, wet: 0.22 },
  corridor: { rt: 1.1, pre: 0.008, damp: 0.55, er: 0.02, wet: 0.24, flutter: 0.011 },
  hall: { rt: 2.4, pre: 0.025, damp: 0.6, er: 0.06, wet: 0.3 },
  tile: { rt: 1.6, pre: 0.012, damp: 0.8, er: 0.03, wet: 0.28 },
  tunnel: { rt: 3.2, pre: 0.03, damp: 0.5, er: 0.08, wet: 0.34, flutter: 0.09 },
  metal: { rt: 1.3, pre: 0.01, damp: 0.85, er: 0.03, wet: 0.26, ring: 1 },
  cabin: { rt: 0.3, pre: 0.003, damp: 0.6, er: 0.008, wet: 0.14 },
  outdoor: { rt: 1.2, pre: 0.06, damp: 0.35, er: 0.15, wet: 0.12, slap: [0.11, 0.23, 0.37] },
  open: { rt: 0.8, pre: 0.08, damp: 0.3, er: 0.2, wet: 0.06, slap: [0.19] },
  cave: { rt: 4.5, pre: 0.05, damp: 0.4, er: 0.12, wet: 0.36 },
  shaft: { rt: 2.8, pre: 0.015, damp: 0.7, er: 0.04, wet: 0.32, flutter: 0.045, ring: 1 },
  void: { rt: 3.5, pre: 0.04, damp: 0.7, er: 0.1, wet: 0.22 },
};

const NAMED = { elevator: 'shaft', stairwell: 'shaft', warehouse: 'hall', cathedral: 'hall', church: 'hall', large: 'hall', medium: 'room', none: 'dry',
  street: 'outdoor', alley: 'outdoor', city: 'outdoor', outside: 'outdoor', exterior: 'outdoor', interior: 'room', bathroom: 'tile', sewer: 'cave', subway: 'tunnel', ship: 'metal', car: 'cabin' };
const preset = n => (typeof n !== 'string' ? null : REVERBS[n] ? n : NAMED[n] || null);

const BY_AMB = { room: 'room', hotel: 'corridor', city_night: 'outdoor', city_day: 'outdoor', rain: 'outdoor', storm: 'outdoor', wind_high: 'open', club: 'hall',
  office: 'office', hum: 'tile', ship: 'metal', ship_alarm: 'metal', sewer: 'cave', pod_field: 'cave', wasteland: 'open', void: 'void', dojo: 'wood', crowd: 'outdoor',
  restaurant: 'room', apartment: 'small', lobby: 'hall', sprinklers: 'hall', subway: 'tunnel', market: 'outdoor', helicopter: 'open', car: 'cabin', code: 'void' };
const BY_LOOK = { interrogation: 'tile', lobby: 'hall', subway: 'tunnel', dojo: 'wood', construct: 'void', 'real-world': 'metal', alarm: 'metal', pod: 'cave', rooftop: 'open',
  office: 'office', oracle: 'small', 'warm-interior': 'small', wasteland: 'open', club: 'hall', code: 'void' };

// -> {name, wet}
export function reverbFor(def, amb, look) {
  const env = def?.env || {}, r = env.reverb;
  let name = preset(r) || preset(r?.preset);
  // Stepping out onto a ledge of an interior set.
  if (name && env.interior && amb === 'wind_high' && def.ambience && def.ambience !== amb) name = 'open';
  if (!name) {
    // 'hum' says nothing about the room, so the set's own ambience or look decides.
    if (amb === 'hum') amb = (def?.ambience && def.ambience !== 'hum' && def.ambience) || (BY_LOOK[look] ? null : amb);
    name = BY_AMB[amb] || BY_LOOK[look] || (env.interior ? 'room' : 'outdoor');
    if (env.interior && (name === 'outdoor' || name === 'open')) name = BY_LOOK[look] || 'room';
    if (def?.bounds && env.interior && (name === 'room' || name === 'metal')) {
      const [x0, y0, z0, x1, y1, z1] = def.bounds, w = x1 - x0, d = z1 - z0, h = y1 - y0;
      if (name === 'room' && Math.max(w, d) > 3 * Math.min(w, d)) name = 'corridor';
      else if (name === 'room' && w * d > 900 && h > 8) name = 'hall';
      else if (name === 'metal' && w * d < 120) name = 'cabin';
    }
  }
  let wet = REVERBS[name].wet;
  if (typeof r === 'number') wet = Math.max(0, Math.min(1, r)) * 0.5;
  else if (r && typeof r.wet === 'number') wet = r.wet;
  return { name, wet };
}

export function impulse(ctx, name) {
  const R = REVERBS[name] || REVERBS.room, sr = ctx.sampleRate, len = Math.floor(sr * Math.min(5, R.rt * 1.1 + R.pre + 0.05));
  const buf = ctx.createBuffer(2, len, sr), rand = rng(name.length * 977 + Math.floor(R.rt * 100));
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c), p0 = Math.floor(R.pre * sr);
    let lp = 0, lp2 = 0;
    const kLo = Math.exp(-6.9 / (R.rt * sr)), kHi = Math.exp(-6.9 / (R.rt * R.damp * sr));
    let eLo = 1, eHi = 1;
    const build = sr * Math.min(0.08, R.er * 1.5);
    for (let i = p0; i < len; i++) {
      const n = rand() * 2 - 1;
      lp += (n - lp) * 0.12; lp2 += (n - lp2) * 0.6;
      const t = i - p0, on = t < build ? (t / build) ** 1.5 : 1;
      d[i] = (lp * 2.2 * eLo + (lp2 - lp) * eHi) * on * (R.slap ? 0.35 : 1);
      eLo *= kLo; eHi *= kHi;
    }
    for (let k = 0; k < 14; k++) {
      const i = p0 + Math.floor((0.002 + rand() * R.er) * sr);
      if (i < len - 8) { const a = (0.9 - k * 0.05) * (rand() < 0.5 ? -1 : 1) * 2.5; for (let j = 0; j < 6; j++) d[i + j] += a * Math.exp(-j * 0.7); }
    }
    if (R.slap) for (const s of R.slap) { const i = Math.floor((s + c * 0.007) * sr); for (let j = 0; j < 400 && i + j < len; j++) d[i + j] += (rand() * 2 - 1) * 3 * Math.exp(-j / 90); }
    if (R.flutter) { const f = Math.floor(R.flutter * sr); for (let i = f; i < len; i++) d[i] += d[i - f] * 0.35; }
    if (R.ring) for (const hz of [410, 1130, 1870]) { const f = Math.floor(sr / (hz * (1 + c * 0.01))); for (let i = f; i < len; i++) d[i] += d[i - f] * 0.25; }
    let e = 0; for (let i = 0; i < len; i++) e += d[i] * d[i];
    const g = 1 / Math.sqrt(e || 1), fade = Math.floor(len * 0.1);
    for (let i = 0; i < len; i++) d[i] *= g * (i > len - fade ? (len - i) / fade : 1);
  }
  return buf;
}

// MATERIALS / SURFACES -> footstep and impact family
export function surfaceOf(s) {
  if (!s) return 'concrete';
  s = String(s);
  if (/metal|chrome|brass|copper|corrugated|grate/.test(s)) return 'metal';
  if (/wood|tatami/.test(s)) return 'wood';
  if (/carpet|fabric|curtain|leather|rubber/.test(s)) return 'carpet';
  if (/glass|mirror/.test(s)) return 'glass';
  if (/tile|marble|terrazzo|granite|linoleum/.test(s)) return 'tile';
  if (/dirt|gravel|foliage|scorched/.test(s)) return 'dirt';
  if (/paper|cardboard/.test(s)) return 'carpet';
  if (/water|flesh|organic/.test(s)) return 'water';
  return 'concrete';
}
export const IMPACT = { concrete: 'impact_concrete', stone: 'impact_concrete', brick: 'impact_concrete', plaster: 'impact_concrete', dirt: 'impact_concrete',
  wood: 'impact_wood', paper: 'impact_wood', fabric: 'impact_wood', carpet: 'impact_wood', metal: 'impact_metal', glass: 'impact_glass', tile: 'impact_concrete', flesh: 'impact_flesh', water: 'splash' };

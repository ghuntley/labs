// Automatic footsteps and the way a body colours a sound. Pure logic.
import { MIX } from './tuning.js';
import { CHARACTERS } from '../core/ids.js';

// surface class -> footstep family
export const FAMILY = { stone: 'stone', tile: 'tile', wood: 'wood', metal: 'metal', glass: 'tile', carpet: 'soft', fabric: 'soft', flesh: 'soft', paper: 'soft',
  dirt: 'dirt', grass: 'grass', mud: 'mud', food: 'mud', sand: 'sand', snow: 'snow', water: 'water' };
export const family = s => FAMILY[s] || (/wood|plank|bark/.test(s) ? 'wood' : /grass|moss|leaf|foliage|hay/.test(s) ? 'grass' : /dirt|gravel|forest/.test(s) ? 'dirt'
  : /carpet|rug|velvet|cloth/.test(s) ? 'soft' : /iron|steel|gold|brass|metal/.test(s) ? 'metal' : /marble|tile/.test(s) ? 'tile' : /mud/.test(s) ? 'mud' : /sand/.test(s) ? 'sand' : /snow/.test(s) ? 'snow' : 'stone');

const STILL = /^(sit|lie|sleep|ride|fly|hover|swim|tread|hang|climb|shimmy|swing|zipline|carried|knocked_out|writhe|fall|kneel|trapped)/;
const MUTE = new Set(['dove', 'mermaid', 'dronkey']);

/** How a body sounds: { kind: 'foot'|'hoof'|'paw'|'giant'|'hop', pitch, gain, voice, h } */
export function body(a) {
  if (!a) return { kind: 'foot', pitch: 1, gain: 1, voice: 'm', h: 1.8 };
  const def = CHARACTERS[a.char] || {}, h = a.height || def.height || 1.8, look = a.look || '';
  const human = /human|ball/.test(look), heavy = def.build === 'heavy' && !human;
  let kind = 'foot';
  if (h > 6) kind = 'giant';
  else if (a.char === 'donkey' || a.char === 'horse') kind = 'hoof';
  else if (a.char === 'puppy' || (a.char === 'puss' && look === 'noboots') || a.char === 'wolf') kind = 'paw';
  else if (a.char === 'frog') kind = 'hop';
  else if (a.char === 'pig') kind = 'hoof';
  const pitch = Math.max(0.6, Math.min(1.7, (1.8 / Math.max(0.2, h)) ** 0.28)) * (heavy ? 0.88 : 1);
  const gain = Math.max(0.35, Math.min(1.5, (h / 1.8) ** 0.5)) * (heavy ? 1.25 : 1) * (kind === 'paw' ? 0.6 : 1);
  const voice = h < 0.5 || a.char === 'kid' || a.char === 'redhood' || a.char === 'pinocchio' || a.char === 'elf' ? 's' : def.build === 'f' ? 'f' : heavy && !/harold|lord|chef|muffinman/.test(a.char) ? 'h' : 'm';
  const armor = /armor|helmet|visor/.test(look) || (a.char === 'guard' && look !== 'traffic');
  return { kind, pitch, gain, voice, h, heavy, armor };
}

/** Which clip family and playback for one footfall. */
export function footfall(b, surface, run) {
  const f = family(surface), soft = f === 'soft' || f === 'sand' || f === 'snow' || f === 'grass' || f === 'mud' || f === 'water';
  if (b.kind === 'giant') return { clip: 'giant_step', rate: 1, gain: 1.3 };
  if (b.kind === 'hop') return { clip: 'step_mud', rate: 1.8, gain: 0.4 };
  if (b.kind === 'hoof' && !soft) return { clip: 'hoof', rate: b.pitch * (f === 'wood' ? 0.85 : 1), gain: b.gain * 0.9 };
  return { clip: 'step_' + f, rate: b.pitch * (run ? 1.06 : 1), gain: b.gain * (run ? 1.35 : 1) };
}

/** Watches actors and reports footfalls and landings. */
export class Steps {
  constructor() { this.seen = new Map(); this.quiet = new Map(); }
  clear() { this.seen.clear(); this.quiet.clear(); }
  /** An explicit step for this actor silences the automatic ones for a while. */
  hush(a, now) { if (a) this.quiet.set(a, now + 1.5); }
  /** -> [{ a, run, land }] for this frame. */
  update(g, dt, ear, now) {
    const out = []; if (!(dt > 0)) return out;
    const hero = g.body?.() || g.player, live = [];
    for (const list of [g.actors, g.peers]) for (const a of list?.values() || []) {
      if (a.gone || !a.visible || a.mount || a.data?.silent || MUTE.has(a.char) || a.mode === 'fly') continue;
      const d = Math.hypot(a.pos[0] - ear[0], a.pos[2] - ear[2]), k = a.k || 1;
      if (a !== hero && d > MIX.stepFarM * Math.max(1, k)) continue;
      live.push([a === hero ? -1 : d, a]);
    }
    live.sort((p, q) => p[0] - q[0]);
    for (const [, a] of live.slice(0, MIX.maxSteppers)) {
      let s = this.seen.get(a);
      if (!s || s.w !== a.warped) { s = { x: a.pos[0], y: a.pos[1], z: a.pos[2], w: a.warped, acc: 0.4, air: 0, vy: 0 }; this.seen.set(a, s); continue; }
      const k = a.k || 1, dist = Math.hypot(a.pos[0] - s.x, a.pos[2] - s.z), vy = (a.pos[1] - s.y) / dt;
      s.x = a.pos[0]; s.y = a.pos[1]; s.z = a.pos[2];
      if (dist > 3 * Math.max(1, k) + 20 * k * dt) continue;
      const v = dist / dt; let grounded = a.grounded !== false;
      if (a.mode !== 'ground') { // scripted movement: only count it along the floor
        if (v < MIX.stepMinMps * k) continue;
        const gr = g.world?.ground?.(a.pos[0], a.pos[1], a.pos[2], 0.3);
        if (!gr || Math.abs(gr.y - a.pos[1]) > 0.25 * Math.max(1, k)) continue;
        grounded = true; s.surface = gr.surface;
      } else s.surface = null;
      if (!grounded) { s.air += dt; s.vy = Math.min(s.vy, vy); continue; }
      if (s.air > 0.25 && -s.vy > MIX.landMinMps * Math.sqrt(k) && a.mode === 'ground') out.push({ a, land: -s.vy });
      s.air = 0; s.vy = 0;
      if (v < MIX.stepMinMps * k || STILL.test(a.pose || '') || a.alive === false) { s.acc = Math.min(s.acc, 0.6); continue; }
      if ((this.quiet.get(a) || 0) > now) continue;
      const run = v > MIX.runMps * k, quad = a.rig === 'quad';
      const stride = (run ? MIX.strideRunM : MIX.strideM) * Math.max(0.25, (a.height || 1.8) / 1.8) * (quad ? 0.6 : 1) * (a.height > 6 ? 0.6 : 1);
      s.acc += dist / Math.max(0.18, stride);
      if (s.acc >= 1) { s.acc = Math.min(0.5, s.acc - 1); out.push({ a, run, surface: s.surface || a.surface, sneak: !!a.crouch || /sneak|tiptoe|crouch/.test(a.pose || '') }); }
    }
    if (this.seen.size > 60) for (const a of this.seen.keys()) if (a.gone) this.seen.delete(a);
    return out;
  }
}

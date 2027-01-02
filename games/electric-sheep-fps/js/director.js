// Turns the state of a chapter into what the view draws and the ear hears. Shared by play and capture.
import { T, FOES } from '../core/tuning.js';
import { looksIn } from '../core/game.js';
import { clamp, wrap } from '../core/util.js';

export const sceneLooks = g => [...looksIn(g.sc), ...(g.flight?.R.rider ? [g.flight.R.rider] : []), g.sc.me];
export const loadScene = (view, g) => view.load(g.L, g.sc.look, sceneLooks(g), g.flight, g.sc.me);
export const isTalking = g => !!g.line && !g.line.carried && !g.aside;
const TV = new Set(['buster', 'amanda', 'announcer', 'klugman', 'param']);

// Seconds a loud cue is given before the next line.
export const BEATS = { ring: 1.6, alarm: 0.8, knock: 0.9, laser: 0.8, clatter: 0.7, powerdown: 0.9, zap: 0.6, rock: 0.4, hangup: 0.5, chime: 0.8, caw: 0.9, faintv: 1, door: 0.5, tvoff: 0.5, panel: 0.4 };

export function fightMood(g, a) {
  if (g.sc.music === 'mercer' || g.sc.music === 'tomb') return g.sc.music;
  if (a.s.foes.every(k => FOES[k].soft)) return 'tense';
  return a.s.foes.some(k => FOES[k].boss) ? 'finale' : 'action';
}

// The sound for a story event: [name, options] or null.
export function storyCue(e) {
  switch (e.t) {
    case 'sfx': return [e.id === 'laser' ? 'shot' : e.id];
    case 'fx': return { xray: ['xray'], glint: ['glint'], decay: ['decay'], bloom: ['bloom'], dark: ['dark'], light: ['tvon'], silence: ['dark', { v: 0.4 }], dim: ['dark', { v: 0.5 }] }[e.id] || null;
    case 'bounty': return [e.n > 0 ? 'cash' : 'use'];
    case 'give': return ['fuse'];
    case 'hurt': return ['hurt'];
    case 'door': return ['door'];
    case 'use': return ['use'];
    case 'chose': case 'choice': return ['ui'];
    case 'done': return e.a.type === 'go' ? ['good', { v: 0.6 }] : ['done'];
    case 'reading': return [e.ok ? 'good' : 'bad'];
    case 'verdict': return [e.ok ? 'done' : 'deny'];
    case 'task': return { start: ['charge', { d: e.k.need }], flash: ['flash'], ok: ['good', { i: e.k.i }], miss: ['bad'], done: { pulse: ['stasis'], jam: ['xray'], mercy: ['shot'], burn: ['laser'], spare: ['swap'] }[e.kind] || null }[e.e] || null;
    case 'fly': return e.e === 'gate' ? ['gate'] : null;
    case 'end': return ['chapter'];
  }
  return null;
}

// What a story event does to the picture.
export function storyFx(view, g, e) {
  const p = g.sim.p;
  switch (e.t) {
    case 'fx': if (e.id === 'xray') view.mood.xray = 1; if (e.id === 'glint') view.flash('#ffe0a0', 0.12); if (e.id === 'bloom') view.flash('#ffd890', 0.3); break;
    case 'hurt': view.hurtK = 1; view.shake(0.6); break;
    case 'use': if (!g.sim.arm) view.hands.reach = 1; break;
    case 'sfx':
      if (e.id === 'laser') {
        const r = g.cast.get('resch'), v = g.cast.get('garland') || g.cast.get('luba'), i = g.cast.get('irmgard');
        if (r && v) view.shot(r, { x: v.x, y: v.y + 1.2, z: v.z });
        else if (i) view.shot(i, { x: p.x + 0.8, y: p.y + 1.8, z: p.z + 0.3 });
        else view.flash('#ff4a28', 0.3);
      }
      if (e.id === 'alarm') view.flash('#ff3020', 0.12);
      if (e.id === 'zap' || e.id === 'powerdown') view.flash('#80c0ff', 0.15);
      break;
    case 'task':
      if (e.e !== 'done') break;
      if (e.kind === 'pulse' || e.kind === 'jam') view.pulse(p.x, p.y, p.z, '#80d0ff', 12);
      if (e.kind === 'mercy' || e.kind === 'burn') { const t = g.aimAt(e.k.at); if (t) view.onSim({ t: 'fire', id: 'laser', color: '#ff4a28', ends: [{ x: t.x, y: t.y, z: t.z, hit: true }] }, g.sim); }
      if (e.kind === 'catch' || e.kind === 'scan') view.flash('#ffd890', 0.1);
      break;
    case 'fly': if (e.e === 'gate') view.flash('#ffc870', 0.06); break;
    case 'retry': view.snap = true; view.fade = 0.8; break;
  }
}

// Where the eye is drawn during a conversation.
export function focusOf(g) {
  const l = g.speaking, p = g.sim.p, ok = c => c && !c.animal && c.pose !== 'dead' && Math.hypot(c.x - p.x, c.z - p.z) < 30;
  if (g.fx.xray && g.xrayT > 0 && g.cast.get('roy')) return g.aimAt('roy');
  if (g.act?.type === 'test') { const c = [...g.cast.values()][0]; return c ? g.aimAt(c.id) : null; }
  if (!l && g.choice?.kind !== 'choice') return null;
  if (l?.wire) {
    if (TV.has(l.who)) { const m = g.tags.has('pristv2') && g.L.marks.tvspot ? 'tvspot' : g.L.marks.tv ? 'tv' : null; const t = m && g.aimAt(m); if (t && Math.hypot(t.x - p.x, t.z - p.z) < 8) return t; }
    return null;
  }
  const c = l && g.cast.get(l.who);
  if (ok(c)) { g.lastFocus = c.id; return g.aimAt(c.id); }
  const prev = g.cast.get(g.lastFocus); if (ok(prev)) return g.aimAt(prev.id);
  let best = null, bd = 12; for (const o of g.cast.values()) { if (!ok(o) || /^(v\d|guard|cop)/.test(o.id)) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; best = o; } }
  return best ? g.aimAt(best.id) : null;
}
// In flight the view turns to the passenger once they speak and stays with them through the replies,
// for as long as the player is riding along or has let go of the controls.
export function glance(g, tall) {
  const f = g.flight, l = g.speaking; if (!f?.R.rider) return 0;
  if (l && !l.wire && f.R.rider.startsWith(l.who)) f.heard = true;
  if (!l || !(f.R.ride || f.idleT > 2.5) || !f.heard) return 0;
  return tall ? -1.3 : -1.15;
}
// Ease the view toward a point.
export function follow(sim, t, dt, k = T.followPerSec) {
  const p = sim.p, yaw = Math.atan2(t.x - p.x, t.z - p.z), pitch = Math.atan2(t.y - 0.12 - sim.eyeY, Math.hypot(t.x - p.x, t.z - p.z)), f = 1 - Math.exp(-k * dt);
  p.yaw += wrap(yaw - p.yaw) * f; p.pitch += (clamp(pitch, -0.6, 0.6) - p.pitch) * f;
}

export function stage(g, o = {}) {
  const l = g.speaking, a = g.act, k = a?.task, talk = isTalking(g);
  const targets = a && !a.arrived && a.type !== 'fight' ? g.targets() : [];
  for (const t of g.lying()) if (!targets.some(q => q.id === t.id)) targets.push(t);
  let lower = talk && g.sim.arm ? 1 : 0;
  if (k?.kind === 'spare') lower = k.k; else if (k && !k.aim) lower = 0.7;
  const speaker = l && !l.inner && !l.wire ? l.who : null;
  return { sim: g.sim, cast: g.cast, fx: g.fx, flight: g.flight, tags: g.tags, taken: g.taken, targets: k?.mode === 'scan' ? targets.filter(t => t.kind === 'prop') : targets,
    speaker, mouth: o.mouth || null, lower, lowerRate: k?.kind === 'spare' ? 12 : 5, burn: k?.kind === 'burn' ? k.k : 0, zoom: (talk || a?.type === 'test') && speaker && g.cast.has(speaker) ? T.talkZoom : a?.type === 'test' ? T.talkZoom : 1, ...o };
}

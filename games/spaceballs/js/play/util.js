// Helpers shared by activities.
import { clamp, damp } from '../core/util.js';

export const K = {
  flySteer: 1.5, flyLag: 6, aimSpeed: 1.6, aimAssist: 0.16, fireGapS: 0.35, foeGapS: 1.8, foeWindS: 0.7, boltMps: 22, heroHp: 100,
  swingS: 0.42, parryS: 0.35, dodgeS: 0.45, reachM: 2.1, laneLeadS: 1.4,
};
export const hpBar = (label, v, color = '#5ad06a') => ({ label, v: clamp(v, 0, 1), color });
export const grade = k => (k >= 0.85 ? 'perfect' : k >= 0.55 ? 'good' : 'ok');
export function finish(g, k) { return g.rate(grade(k), 3); }
// Damage the hero inside an activity. Returns true when out.
export function damage(g, s, n) {
  s.hp -= n * g.diff.hurt * (g.assist ? 0.6 : 1); g.hurt(0.5); g.sfx('thud', { vol: 0.6 });
  if (s.hp <= 0) { s.hp = 0; if (s.o.soft) { s.hp = 1; return false; } g.fail(s.o.fail || 'Cut! Somebody call the stunt double.'); return true; }
  return false;
}
// Move a screen cursor with stick or pointer.
export function cursor(s, I, dt, speed = K.aimSpeed) {
  if (I.pointer && !I.x && !I.y) { s.cx = damp(s.cx, I.ax, 25, dt); s.cy = damp(s.cy, I.ay, 25, dt); }
  else { s.cx = clamp(s.cx + I.x * speed * dt, -0.95, 0.95); s.cy = clamp(s.cy + I.y * speed * 1.3 * dt, -0.9, 0.9); }
}
export const fire = I => I.down.a || I.hit.a;
let n = 0; export const uid = p => `${p}_${++n}`;
export function temp(g, s, id, o) { const p = g.prop(uid(id), o); (s.temps ||= []).push(p); return p; }
export function actor(g, s, id, cast, at, o) { const a = g.spawn(uid(id), cast, at, o); (s.temps ||= []).push(a); return a; }
export function sweep(s, keep) { for (const t of s.temps || []) if (!t.gone && !(keep && t.isActor)) t.remove(); s.temps = []; }
export const say = (g, s, k) => { const b = s.o.barks?.[k]; if (b) g.bark(b); s.o.on?.[k]?.(g, s); };

// Beats shared by the DuLoc chapters.
import { clamp, flat, heading, mix3, offset, prop, safeCam, sub, unit } from '../swamp/kit/index.js';

export const mood = (g, m, id) => g.cue('crowd', { id, mood: m });
export const at = (x, z, yaw) => (yaw === undefined ? [x, 0, z] : [x, 0, z, yaw]);

// A cue card held up for the crowd.
export function cueCard(g, a, texts) {
  const c = prop(g, 'card' + g.seq++, 'k_card', a.at(0, a.h + 0.1, 0.3), [1.3, 0.6, 0.05], { data: { texts }, visible: false });
  g.every(() => { c.pos = a.at(0, a.h + 0.05, 0.35); c.rot[1] = a.yaw; });
  c.say = (i, sound) => { c.visible = true; c.state = i; a.play('hold_up', { dur: 1.5 }); if (sound) g.sound(sound); };
  c.hide = () => { c.visible = false; };
  return c;
}

// Dragon, driven by script.
export function dragon(g, where, o = {}) { const D = g.add('dragon', where, { mode: 'fixed', solid: false, ...o }); if (o.look) D.look(o.look); return D; }
export function fly(g, D, to, o = {}) {
  const p = g.pos(to), a = [...D.pos], d = flat(a, p), dur = o.dur ?? Math.max(0.5, d / (o.speed || 12));
  D.turn(null); if (o.pose !== null) D.pose(o.pose || 'fly');
  const y0 = D.yaw, y1 = o.yaw ?? heading(a, p), dy = Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0));
  return g.tween(dur, u => { D.pos = mix3(a, p, u); if (o.arc) D.pos[1] += Math.sin(u * Math.PI) * o.arc; D.yaw = y0 + dy * Math.min(1, u * 3); }, o.ease || 'inOut');
}
export function loom(g, D, a, gap = 3.5, up = 1.6) {
  const H = { gap, up }; D.look(a); D.data.wings = 0.1;
  const put = () => { const e = a.eye; D.data.head = offset(e, heading(e, D.pos), 0, H.up, H.gap + 1); };
  put(); const stop = g.every(put);
  H.stop = () => { stop(); delete D.data.head; delete D.data.wings; };
  return H;
}

// Keep a tiny hero on a tabletop.
export const pen = (g, a, [x0, z0, x1, z1]) => g.every(() => { if (a.mode === 'walk') { a.pos[0] = clamp(a.pos[0], x0, x1); a.pos[2] = clamp(a.pos[2], z0, z1); } });

// Two-shot from a chosen side, sized to fit both.
export function twoShot(g, a, b, o = {}) {
  const A = a.eye, B = b.eye, m = mix3(A, B, 0.5), span = Math.max(1.5, Math.hypot(...sub(A, B)));
  const yaw = o.yaw ?? heading(A, B) + (o.side ?? 1) * 1.57, d = (o.d ?? span * 1.3 + 1.5);
  m[1] -= o.drop ?? 0.3;
  return g.cam.shot({ from: safeCam(g, m, offset(m, yaw, 0, o.up ?? 0.3, d)), at: m, fov: o.fov ?? 45, blend: o.blend ?? 0, on: [a, b], blur: 0.3 });
}
export const toward = (a, b) => unit(sub(b, a));

export const TIDY = [
  { label: 'Trample the flowerbed', model: 'k_flowers', anim: 'stomp_once', sound: 'mud_squelch', fx: 'petals' },
  { label: 'Flick a souvenir doll', model: 'dl_doll', scale: 1.4, anim: 'swat', sound: 'bonk', fx: 'bonk', gone: 'fly' },
  { label: 'Scuff the spotless paving', model: 'k_dust', data: { color: '#5a4030' }, anim: 'kick', sound: 'mud_squelch', fx: 'mud_splash', gone: 'keep' },
];
export const CAMP = [
  { label: 'Gather kindling', model: 'c_firewood', scale: 0.7, anim: 'pick_up', sound: 'wood_crack', fx: 'chips' },
  { label: 'Kick a stone into place', model: 'k_rock', size: [0.4, 0.3, 0.4], anim: 'kick', sound: 'thud', fx: 'dust', gone: 'fly' },
  { label: 'Pick some herbs', model: 'k_flowers', data: { color: '#a8c060' }, anim: 'pluck', sound: 'pop', fx: 'leaves' },
];
export const MILL = [
  { label: 'Sniff the sack', model: 'sack', scale: 0.8, anim: 'sniff', sound: 'sniff', fx: 'dust', gone: 'keep' },
  { label: 'Nudge the bucket', model: 'bucket', anim: 'headbutt', sound: 'knock', fx: 'dust', gone: 'fly' },
  { label: 'Nibble the straw', model: 'c_straw_pile', scale: 0.5, anim: 'eat', sound: 'chomp', fx: 'leaves', gone: 'keep' },
];

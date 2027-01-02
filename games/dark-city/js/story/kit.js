// Recurring pieces of staging.
import { sfx, post, flash, seq, all, side, ride, cam, set } from '../core/dsl.js';
import { SEATS } from '../sets/common.js';

export const mem = (at, title, text) => ({ at, title, text });
export const sit = (is, at, pose = 'sit') => [is, at, { pose }];
export const hid = (is, at, o = {}) => (at === undefined ? { at: is, hide: true } : { is, at, hide: true, ...o });
export const sl = (is, at, pose) => ({ is, at, asleep: true, ...(pose ? { pose } : {}) });
export const chime = () => [sfx('clockChime'), 1.2];

// A telephone that keeps ringing until answered.
export const ring = (n = 8) => side(g => { g.ringing = true; }, ...Array.from({ length: n }, () => [g => { if (g.ringing && !g.fast) g.sfx('phoneRing', g.things.phone?.pos); }, 2.6]).flat());
export const answer = [{ hush: true }, sfx('phonePick'), { upper: ['me', 'holdPhone'] }];
export const hangUp = { upper: ['me', null] };

// A flash of remembered images over the present.
export function glimpse(pics, lines, o = {}) {
  const each = o.each || 1.1;
  const reel = pics.map(p => [{ vision: p }, flash(0.25, 0xffe8c0), each]).flat();
  return [sfx('whooshMemory'), flash(0.6, 0xfff0d0), post({ memory: 1, [o.fx || 'memory']: 1 }, 0.2),
    lines ? all(seq(reel, { vision: pics[pics.length - 1] }), seq(lines)) : seq(reel),
    { vision: null }, flash(0.3), post({ memory: 0, [o.fx || 'memory']: 0 }, 0.6)];
}

// Riders in a car.
export const board = (who, seat = 'drive', car = 'car') => ride(who, car, SEATS[seat], seat === 'drive' ? 'sitDrive' : 'sit');
// Conversation in a moving car, cutting between angles.
export function drive(group, n, shots = ['hood', 'side', 'chase', 'sideL', 'rear'], speed = 11) {
  const on = {}; for (let i = 1; i <= n; i++) on[i] = cam(shots[(i - 1) % shots.length]);
  return [g => { g.things.car.cruise = speed; }, { say: group, on }];
}
export const cruise = g => { const c = g.things.car; c.tick = (t, dt) => { if (t.cruise) { t.pos[2] += t.cruise * dt; t.speed = t.cruise; if (t.pos[2] > 330) { t.pos[2] -= 280; g.cam.n++; for (const a of g.actors.values()) a.warped++; } } else t.speed = 0; }; };

// A close look at something held in the hand.
export const inspect = (pic, ...cmds) => [sfx('paper', null, 0.6), { vision: pic, inset: true }, ...(cmds.length ? cmds.flat() : [2.5]), { vision: null }];
export const slide = i => [sfx('slide'), set('screen', i, 0)];

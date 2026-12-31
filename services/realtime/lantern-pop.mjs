import { start, shoot } from '../../games/lantern-pop/js/rules.js';
import { T } from '../../games/lantern-pop/js/tuning.js';

// Seats increase monotonically. Releasing an intermediate seat cannot skip
// the next guest or transfer a previous player's points to a new occupant.
function handoff(w, now) {
  const here = w.players.filter(p => p.online);
  w.active = (here.find(p => p.seatId > w.active) ?? here[0])?.seatId ?? 0;
  w.turn++;
  w.angle = T.initialMrad;
  w.swap = false;
  w.until = here.length > 1 ? now + T.turnMs : 0;
}
function presence(w, seats, now) {
  const players = w.players.filter(p => seats.some(s => s.seatId === p.seatId));
  for (const old of w.players) if (!players.includes(old) && old.points) {
    w.left.push(old);
    if (w.left.length > T.maxSeats) w.earlier += w.left.shift().points;
  }
  for (const { seatId, online } of seats) {
    let p = players.find(p => p.seatId === seatId);
    if (!p) {
      const coat = [0, 1, 2, 3].find(i => !players.some(q => q.coat === i));
      players.push(p = { seatId, coat, points: 0 });
    }
    p.online = online;
  }
  w.players = players;
  const here = players.filter(p => p.online);
  if (!here.some(p => p.seatId === w.active)) handoff(w, now);
  else if (here.length === 1) w.until = 0;
  else if (!w.until) w.until = now + T.turnMs;
}
export function lanternRoom(exact, integer) {
  return {
    max: T.maxSeats,
    validate: s => exact(s, 'turn', 'angle', 'swap', 'action') && integer(s.turn, 1) &&
      integer(s.angle, -T.angleLimitMrad, T.angleLimitMrad) && typeof s.swap === 'boolean' &&
      ['aim', 'shoot', 'retry'].includes(s.action),
    shared: {
      initial: () => ({ game: start(), turn: 0, active: 0, players: [], left: [], earlier: 0, last: null }),
      presence,
      tick(w, now) {
        if (!w.until || now < w.until) return false;
        handoff(w, now); // pass, never charge an idle player a heart
        return true;
      },
      reduce(w, s, prev, { seatId, now }) {
        // A whole turn has one nonce, including for the lone player. Latest-only
        // input carries the absolute swap choice so coalescing can never eat it.
        if (s.turn !== w.turn || w.active !== seatId) return null;
        if (s.action === 'retry') {
          if (w.game.lives) return null;
          w.game = start();
          for (const p of w.players) p.points = 0;
          w.left = []; w.earlier = 0; w.last = null;
          w.active = seatId - 1; // the player pressing retry opens the new stage
          handoff(w, now);
        } else if (!w.game.lives) return null;
        else if (s.action === 'aim') {
          w.angle = s.angle;
          w.swap = s.swap;
        } else {
          const result = shoot(w.game, s.angle, s.swap);
          w.game = result.g;
          w.players.find(p => p.seatId === seatId).points += result.points;
          w.last = { seatId, turn: w.turn, angle: s.angle, swap: s.swap };
          handoff(w, now);
        }
        return w;
      },
    },
  };
}

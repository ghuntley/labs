// Six O'Clock Menace: a shared city for up to eight skaters. Movement is
// client-reported; the hub referees the rotating street events.
import { LIVE_MODE, BOARD, MAX_SEATS, SCORE_MAX, validState, validEvent, validSave, createReferee, setSeats, tickReferee, contribute } from '../../games/skate-1997/js/rules.js';

export function skate1997(exact, integer) {
  return {
    liveModes: {
      [LIVE_MODE]: {
        max: MAX_SEATS,
        validate: s => validState(s),
        validateEvent: (e, prev) => validEvent(e, prev),
        shared: {
          initial: seed => createReferee(seed),
          presence: (w, seats, now) => setSeats(w, seats.filter(s => s.online).map(s => s.seatId), now),
          tick: (w, now) => tickReferee(w, now),
          reduce(w, s, prev, { seatId, now }) { contribute(w, seatId, s, now); return w; },
        },
      },
    },
    boards: { [BOARD]: ({ score, stats }) => integer(score, 0, SCORE_MAX) && exact(stats) },
    slots: { auto: { 1: validSave } },
  };
}

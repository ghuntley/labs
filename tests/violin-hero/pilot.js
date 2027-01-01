// Test fixtures for a page opened with ?debug. The game's own bot decides
// what to play; every decision reaches the game as an ordinary key event.
export function pilot(w, { skill = 1, crescendo = true } = {}) {
  const B = w.bow, r = B.run;
  if (!r || r.piloted) return false;
  r.piloted = true;
  const K = B.input.keys;
  const key = (type, code) => w.dispatchEvent(new w.KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
  const tap = code => { key('keydown', code); key('keyup', code); };
  let now = -1e9; const held = [0, 0, 0, 0];
  const io = {
    press: l => { if (held[l]++ === 0) key('keydown', K['s' + l]); },
    release: l => { if (held[l] > 0 && --held[l] === 0) key('keyup', K['s' + l]); },
    bow: d => tap(d < 0 ? K.bowL : K.bowR),
    vibrato: on => key(on ? 'keydown' : 'keyup', K.vib),
    crescendo: () => tap(K.cresc),
  };
  const bot = r.pilot = new B.Bot(r.e, { skill, io, seed: 5, crescendo });
  bot.eager = true;
  const update = r.e.update.bind(r.e);
  let busy = false;
  r.e.update = t => {
    if (!busy && r.piloted && t > now && !r.paused && B.input.enabled) { busy = true; now = t; bot.update(t); busy = false; }
    update(t);
  };
  return true;
}

// Play most of a piece instantly, then carry on in real time near the end.
export function rush(w, left = 2) {
  const B = w.bow, r = B.run, e = r.e, to = r.sc.length - left;
  const on = e.on, was = r.piloted; r.piloted = false;
  B.input.clear(); e.clear(); e.on = () => {};
  const bot = new B.Bot(e, { skill: 1 });
  for (let t = Math.max(0, e.t); t < to; t += 1 / 60) { bot.update(t); e.update(t); }
  e.clear(); e.on = on;
  B.seek(to);
  if (r.pilot) { r.pilot.i = e.next; r.pilot.q = []; }
  r.piloted = was;
}

// Leave the hub and wind the local quartet forward to the final bars.
export function hurry(w, left = 2) {
  const B = w.bow, E = B.ens, r = B.run;
  B.link.leave();
  const shift = E.w.end - E.now() - 2500 - left * 1000;
  if (shift <= 0) return;
  E.w.start -= shift; E.w.end -= shift; E.w.next -= shift; E.start = E.w.start;
  r.e.skipTo(E.t);
  if (r.pilot) { r.pilot.i = r.e.next; r.pilot.q = []; }
}

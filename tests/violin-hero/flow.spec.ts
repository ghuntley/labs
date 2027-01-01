import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Plays with real key events, taking advice from the game's own bot.
const pilot = registerCustomAction('pilot', async (_d, w: any) => {
  const B = w.bow, r = B.run;
  if (!r || r.piloted) return;
  r.piloted = true;
  if (B.ens && !B.ens.first) B.ens.first = B.ens.round;
  const K = B.input.keys, held = [0, 0, 0, 0];
  const key = (type: string, code: string) => w.dispatchEvent(new w.KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
  const tap = (code: string) => { key('keydown', code); key('keyup', code); };
  const io = {
    press: (l: number) => { if (held[l]++ === 0) key('keydown', K['s' + l]); },
    release: (l: number) => { if (held[l] > 0 && --held[l] === 0) key('keyup', K['s' + l]); },
    bow: (d: number) => tap(d < 0 ? K.bowL : K.bowR),
    vibrato: (on: boolean) => key(on ? 'keydown' : 'keyup', K.vib),
    crescendo: () => tap(K.cresc),
  };
  const bot = (r.pilot = new B.Bot(r.e, { skill: 1, io }));
  const update = r.e.update.bind(r.e);
  let busy = false, now = -1e9;
  r.e.update = (t: number) => {
    if (!busy && r.piloted && t > now && !r.paused && B.input.enabled) { busy = true; now = t; bot.update(t); busy = false; }
    update(t);
  };
  if (!r.live) { const t = r.e.notes[0].t - 0.5; B.seek(t); }
});

const flag = registerCustomAction('flag', async (_d, w: any, n: number) => { w.bow.run.flag = n; });

// Pieces last nearly two minutes; play the middle instantly.
const rush = registerCustomAction('rush', async (_d, w: any) => {
  const B = w.bow, r = B.run, e = r.e, to = r.sc.length - 1.5, on = e.on;
  r.flag = 2; r.piloted = false;
  B.input.clear(); e.clear(); e.on = () => {};
  const bot = new B.Bot(e, { skill: 1 });
  for (let t = Math.max(0, e.t); t < to; t += 1 / 60) { bot.update(t); e.update(t); }
  e.clear(); e.on = on; B.seek(to);
  r.pilot.i = e.next; r.pilot.q = []; r.piloted = true;
});

// Start the retry with the crowd on its last legs.
const doom = registerCustomAction('doom', async (_d, w: any) => {
  const B = w.bow, r = B.run;
  r.flag = 3; r.e.crowd = 0.02; B.seek(r.e.notes[0].t - 0.3);
});

const hurry = registerCustomAction('hurry', async (_d, w: any) => {
  const B = w.bow, E = B.ens, r = B.run;
  r.flag = 4; B.link.leave();
  const shift = E.w.end - E.now() - 3500;
  E.w.start -= shift; E.w.end -= shift; E.w.next -= shift; E.start = E.w.start;
  r.e.skipTo(E.t); r.pilot.i = r.e.next; r.pilot.q = [];
});

const esc = { PressKey: { code: 27 } };
export const perform_fail_then_join_a_quartet = actions(() => {
  const u = ui.current, c = u.c, or = (a: any) => a ?? 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.modal === 'learnMenu') return [or(c.skipLesson)];
  if (u.screen === 'title') return [or(!u.online ? null : u.plays === 0 ? c.play : c.live)];
  if (u.screen === 'setlist') {
    if (u.plays >= 2 && !u.liveSet) return [or(c.setBack)];
    if (u.level !== 'hard') return [or(u.hard)];
    return [or(c.go)];
  }
  if (u.screen === 'paused') return [u.flag === 0 ? flag(1) : or(c.resume)];
  if (u.mode === 'live') {
    if (u.screen !== 'play') return ['Wait'];
    if (!u.piloted) return [u.net === 'open' || u.net === 'live' || u.first ? pilot() : 'Wait'];
    if (u.round === u.first && u.flag === 0 && u.t > 0.5) return [hurry()];
    return ['Wait'];
  }
  if (u.screen === 'play') {
    if (u.plays === 1) return [u.flag ? 'Wait' : doom()];
    if (!u.piloted) return [pilot()];
    if (u.flag === 0) return [u.hits >= 6 ? esc : 'Wait'];
    if (u.flag === 1) return [u.hits >= 8 ? rush() : 'Wait'];
    return ['Wait'];
  }
  if (u.screen === 'results') return [or(u.plays === 1 ? c.again : c.toSet)];
  return ['Wait'];
});

export const bows_by_hand_with_real_keys = eventually(() => ui.current.mode === 'solo' && ui.current.bowing === 'maestro' && ui.current.hits >= 5 && ui.current.miss === 0).within(30, 'seconds');
export const pauses_and_resumes = eventually(() => ui.current.screen === 'play' && ui.current.flag >= 1 && ui.current.mode === 'solo').within(40, 'seconds');
export const finishing_banks_stars = eventually(() => ui.current.screen === 'results' && ui.current.finalStars === 5 && ui.current.stars === 5 && ui.current.plays === 1).within(55, 'seconds');
export const retry_starts_clean = eventually(() => ui.current.plays === 1 && ui.current.screen === 'play' && ui.current.score === 0).within(65, 'seconds');
export const losing_the_crowd_ends_the_show = eventually(() => ui.current.screen === 'results' && ui.current.heading === 'Cut short' && ui.current.plays === 2).within(75, 'seconds');
export const joins_the_live_quartet = eventually(() => ui.current.mode === 'live' && ((ui.current.net === 'open' && ui.current.mates === 2) || (ui.current.net === 'live' && ui.current.peers > 0))).within(85, 'seconds');
export const reaches_the_standings = eventually(() => ui.current.mode === 'live' && ui.current.screen === 'results' && ui.current.rows === 4).within(100, 'seconds');
export const encore_moves_to_the_next_piece = eventually(() => ui.current.mode === 'live' && ui.current.screen === 'play' && ui.current.first > 0 && ui.current.round > ui.current.first && ui.current.song === 'tango').within(115, 'seconds');

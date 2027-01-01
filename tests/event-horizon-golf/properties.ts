import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const golf_listed_once = always(() => ui.current.listed);
export const course_locks_touch_and_buttons_are_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.tappable));

export const exactly_the_right_screens_are_open = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const want: Record<string, string> = { title: 'title', play: 'hud', done: 'hud,holeDone', paused: 'hud,pause', final: 'final' };
  return want[u.screen] === u.open.join(',');
});

export const strokes_stay_within_the_cap = always(() => {
  const u = ui.current;
  if (!u.ready || u.screen === 'title' || !u.phase) return true;
  return Number.isInteger(u.strokes) && u.strokes >= 0 && u.strokes <= u.cap && u.cap >= 7 && u.cap <= 9 &&
    u.shownStrokes === u.strokes && u.hole >= 1 && u.hole <= 9 && u.shards <= 3;
});

export const controls_match_the_phase = always(() => {
  const u = ui.current;
  if (!u.ready || u.screen !== 'play') return true;
  if (!['intro', 'aim', 'fly', 'settle', 'over', 'wait', 'final'].includes(u.phase)) return false;
  if (u.flightPad && u.phase !== 'fly') return false;
  if (u.aimed && u.phase !== 'aim') return false;
  return u.power >= 0 && u.power <= 100;
});

export const scorecards_add_up = always(() => {
  const u = ui.current;
  if (u.screen === 'done') {
    if (!(u.points >= 0 && u.points <= 1900 && u.strokes >= 1)) return false;
    return u.mode !== 'tour' || (u.card === u.hole && u.cardCells === u.card);
  }
  if (u.screen === 'final') return u.finalCells === 9 && u.tourPoints >= 0 && u.tourPoints <= 17100;
  return true;
});

export const standings_only_in_multiplayer = always(() => {
  const u = ui.current;
  if (!u.ready || u.screen === 'title') return !u.tally;
  const multi = u.mode === 'live' || u.mode === 'match';
  return u.side === multi && (multi || !u.tally) && u.live >= 0 && u.live <= 8 && u.rows <= 8;
});

export const comfort_sliders_in_range = always(() => !ui.current.ready || ui.current.effects.every(v => v >= 0 && v <= 100));

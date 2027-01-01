import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const E = 69, F = 70, H = 72, R = 82, ESC = 27, M = 77;

// Run with ?quick=1. Read the help, set off, honk, change station, pause
// and resume, take the first job, spend the reward, check the map and head home.
export const first_job_then_upgrade = actions(() => {
  const u = ui.current, b = u.buttons;
  const press = (a: typeof b.play) => [a || 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.screen === 'title') {
    if (u.runs > 0) return ['Wait'];
    return press(u.play === 'Hit the road' && !u.panelText ? b.tHelp : b.play);
  }
  if (u.screen === 'menu') return press(b.close);
  if (u.screen === 'paused') {
    if (u.perks) return press(u.tab === 'jobs' ? b.quit : u.jobs);
    if (u.done) return press(u.tab === 'garage' ? u.buy : u.garage);
    return press(b.close);
  }
  if (u.done) return [key(u.perks ? M : ESC)];
  if (u.job) return ['Wait'];
  if (!u.honks) return [key(H)];
  if (!u.station) return [key(R)];
  if (u.mode === 'foot') return [key(F)];
  if (!u.ctx) return ['Wait'];
  return [key(u.visited ? E : ESC)];
});

export const help_opens_from_title = eventually(() => ui.current.screen === 'menu' && ui.current.panelText.includes('Driving')).within(20, 'seconds');
export const play_starts_behind_the_wheel = eventually(() => ui.current.screen === 'play' && ui.current.mode === 'drive').within(25, 'seconds');
export const horn_and_radio_respond = eventually(() => ui.current.honks > 0 && ui.current.station === 1).within(30, 'seconds');
export const job_giver_offers_work = eventually(() => ui.current.ctx === 'Start').within(40, 'seconds');
export const job_begins = eventually(() => ui.current.job === 'tiffin' && ui.current.objective === 'Tiffin Express').within(50, 'seconds');
export const job_pays_out = eventually(() => ui.current.done === 1 && ui.current.cash >= 1800).within(85, 'seconds');
export const upgrade_is_bought = eventually(() => ui.current.perks > 0).within(95, 'seconds');
export const progress_shows_on_title = eventually(() => ui.current.screen === 'title' && ui.current.play === 'Continue').within(110, 'seconds');

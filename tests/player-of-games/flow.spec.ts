import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: play the opening encounter of the story and make a choice,
// then win a stage of the Grand Cycle and draft a study, then sit at the live table.
const done = (u: typeof ui.current) => u.runs;
export const story_cycle_and_live = actions(() => {
  const u = ui.current, c = u.clicks, go = (a: any) => [a || 'Wait'];
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return go(c.quit || u.close);
  if (u.screen === 'title') return go(done(u) === 0 ? c.play : done(u) === 1 ? c.cycle : done(u) === 2 ? c.live : null);
  if (u.mode === 'story') {
    if (u.sheet) return go(c.go);
    if (u.talk === 'choice') return go(c.pause2);
    return go(c.skip);
  }
  if (u.mode === 'cycle') {
    if (u.sheet === 'prep') return go(u.runs === 2 ? c.alt1 : u.days > 0 && u.prep[0] ? u.prep[0] : c.go);
    if (u.sheet === 'draft' || u.sheet === 'event') return go(u.pick[0] || c.go);
    return go(c.go);
  }
  if (u.mode === 'live') return go(u.sheet === 'live' ? c.go : null);
  return ['Wait'];
});
export const story_opens = eventually(() => ui.current.ch === 'shoot' && ui.current.talk === '1').within(25, 'seconds');
export const encounter_is_played = eventually(() => ui.current.kind === 'tactics' && ui.current.screen === 'play').within(35, 'seconds');
export const encounter_ends = eventually(() => ui.current.mode === 'story' && ui.current.sheet === 'result').within(50, 'seconds');
export const a_choice_is_offered = eventually(() => ui.current.talk === 'choice' && ui.current.choices >= 2).within(55, 'seconds');
export const preparation_is_spent = eventually(() => ui.current.mode === 'cycle' && ui.current.sheet === 'prep' && ui.current.days === 0).within(60, 'seconds');
export const cycle_stage_is_won = eventually(() => ui.current.mode === 'cycle' && ui.current.sheet === 'result' && ui.current.won).within(85, 'seconds');
export const a_study_is_drafted = eventually(() => ui.current.sheet === 'draft').within(90, 'seconds');
export const second_stage_opens = eventually(() => ui.current.runs === 2 && ui.current.mode === 'cycle' && (ui.current.sheet === 'event' || ui.current.sheet === 'prep')).within(95, 'seconds');
export const live_table_waits = eventually(() => ui.current.mode === 'live' && ui.current.screen === 'play' && ui.current.net === 'waiting').within(110, 'seconds');

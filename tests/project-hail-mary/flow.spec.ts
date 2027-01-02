import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: answer the computer and solve the first puzzle of the story,
// learn Eridian words on the workbench, then finish a whole shift of joint missions.
export const story_workbench_and_crew = actions(() => {
  const u = ui.current, c = u.clicks, go = (a: any) => [a || 'Wait'];
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return go(c.quit || u.close);
  if (u.screen === 'title') return go(u.cleared === 0 ? c.play : u.cleared === 1 ? c.free : u.runs < 3 ? c.live : null);
  if (u.mode === 'story') {
    if (u.sheet) return go(c.go);
    if (u.talk === 'choice') return go(u.pick[0]);
    if (u.cleared > 0) return go(c.pause2);
    return go(c.skip);
  }
  if (u.mode === 'free') {
    if (u.sheet === 'free') return go(u.cleared > 1 ? c.back : u.vocab || c['resume-free'] || u.tab1);
    return go(c.go);
  }
  if (u.mode === 'live') {
    if (u.sheet === 'result') return go(u.solved >= 5 ? c.alt1 : c.go);
    return go(c.go);
  }
  return ['Wait'];
});
export const story_opens = eventually(() => ui.current.ch === 'wake' && ui.current.talk === '1').within(25, 'seconds');
export const a_choice_is_offered = eventually(() => ui.current.talk === 'choice' && ui.current.choices >= 2).within(35, 'seconds');
export const first_puzzle_is_briefed = eventually(() => ui.current.mode === 'story' && ui.current.sheet === 'brief').within(45, 'seconds');
export const expedition_is_played = eventually(() => ui.current.kind === 'path' && ui.current.screen === 'play').within(50, 'seconds');
export const expedition_is_solved = eventually(() => ui.current.cleared >= 1).within(60, 'seconds');
export const story_can_continue = eventually(() => ui.current.screen === 'title' && ui.current.play.includes('Continue')).within(65, 'seconds');
export const conversation_is_played = eventually(() => ui.current.mode === 'free' && ui.current.kind === 'talk').within(75, 'seconds');
export const conversation_is_won = eventually(() => ui.current.mode === 'free' && ui.current.sheet === 'result' && ui.current.title === 'Solved').within(85, 'seconds');
export const words_are_remembered = eventually(() => ui.current.screen === 'title' && /[1-9]\d* Eridian words/.test(ui.current.record)).within(90, 'seconds');
export const crew_waits_for_a_partner = eventually(() => ui.current.mode === 'live' && ui.current.net === 'waiting').within(100, 'seconds');
export const crew_solves_together = eventually(() => ui.current.mode === 'live' && ui.current.solved >= 1 && ui.current.title === 'Solved together').within(105, 'seconds');
export const shift_is_completed = eventually(() => ui.current.card.includes('Shift complete')).within(115, 'seconds');

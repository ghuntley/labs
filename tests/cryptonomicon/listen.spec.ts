import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min: turn on listening mode and let the cast carry the prologue to its first operation.
export const listen_through_the_prologue = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  if (!u.listening && u.mode === 'explore') return [{ PressKey: { code: 76 } }];
  if (u.talk && u.talkStep === 1 && u.nowWho === 'narr' && u.lineClicks[1]) return [u.lineClicks[1], 'Wait', 'Wait'];
  return ['Wait'];
});
export const narrator_opens_the_chapter = eventually(() => ui.current.voice === 'narr').within(30, 'seconds');
export const a_character_answers = eventually(() => ui.current.voice === 'wiley' || ui.current.voice === 'shaftoe').within(60, 'seconds');
export const the_page_turns_itself = eventually(() => ui.current.step >= 1).within(80, 'seconds');
export const listening_reaches_the_operation = eventually(() => ui.current.cardKind === 'brief').within(140, 'seconds');

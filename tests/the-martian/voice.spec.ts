import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min&beat=1.log6: listen through a conversation, answer when
// asked, and hear the outcome notes.
let heard = new Set<string>(), paused = false, logged = false, asked = 0;
export const listen_through_a_conversation = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.voice) heard.add(u.voice);
  if (u.dialog) {
    if (u.voice === '1/s') { logged = true; return [u.close || 'Wait']; }
    // ask once, then give the line time to start
    if (u.entries[0] && asked++ % 40 === 0) return [u.entries[0]];
    return ['Wait'];
  }
  if (u.screen === 'title') return [c.solo || 'Wait'];
  if (u.screen === 'paused') { paused = true; return [c.resume || 'Wait']; }
  if (u.card) return [u.voice.includes('/n') ? c['go-card'] || 'Wait' : 'Wait'];
  if (heard.has('1.log6/i1') && !paused) return [c.pause || 'Wait'];
  if (heard.has('1.log6/i3') && !logged) return [c.logbtn || 'Wait'];
  if (u.choices.length && heard.has(u.line)) return [u.choices[0]];
  return ['Wait'];
});
export const briefing_is_spoken = eventually(() => ui.current.voice === '1.log6/b').within(50, 'seconds');
export const dialogue_advances_by_itself = eventually(() => ui.current.voice === '1.log6/i1' && ui.current.speaker === 'watney').within(80, 'seconds');
export const the_choice_is_spoken = eventually(() => ui.current.voice.startsWith('1.log6/o2.')).within(100, 'seconds');
export const notes_are_read_aloud = eventually(() => ui.current.voice === '1.log6/n0' && ui.current.saying > 0).within(170, 'seconds');

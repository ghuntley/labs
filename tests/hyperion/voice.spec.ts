import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min: listen to the opening line, let it flow into the prelude,
// then open a conversation and hear it move on by itself.
export const listen_to_the_cast = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.dialog) return [or(u.close)];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'select') return [or(c.oleg || c.priest)];
  if (u.screen === 'paused') return [or(c.tochapters)];
  if (u.scene === 0 && !u.talk && u.playing) return [or(c.pause)];
  if (u.talk && u.asking) return [or(c.choice)];
  return ['Wait'];
});
export const opening_line_is_spoken = eventually(() => ui.current.voice === 'on' && ui.current.clip === 'balcony.0' && ui.current.who === 'The Consul').within(40, 'seconds');
export const speech_flows_into_play = eventually(() => ui.current.playing && ui.current.scene === 0 && ui.current.state === 'live' && ui.current.voice === 'off').within(60, 'seconds');
export const the_consul_acts_his_line = eventually(() => ui.current.clip === 'balcony.0' && ui.current.mood === 'resolve').within(40, 'seconds');
export const speakers_act_in_frame = eventually(() => ui.current.clip === 'oleg.0' && ui.current.mood === 'think' && ui.current.face >= 0).within(100, 'seconds');
export const dialogue_moves_on_by_itself = eventually(() => ui.current.voice === 'on' && ui.current.clip === 'oleg.1').within(100, 'seconds');

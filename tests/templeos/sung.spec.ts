import { actions, eventually, extract } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min: hear God greet and answer at the oracle, then hear a hymn sung and God's reply to its rating.
const memo = extract(({ document: d, window: w }) => {
  const m = ((w as any).__sung ||= { greeted: false, spoke: false, sang: false, hushed: false, replied: false });
  const b = d.body?.dataset ?? {}, roll = (d.querySelector('.roll') as HTMLElement | null)?.dataset ?? {}, sing = d.getElementById('jb-sing')?.getAttribute('aria-pressed');
  if (b.app === 'oracle' && b.voice === 'god' && d.querySelector('#answer .greet')) m.greeted = true;
  if (b.voice === 'god' && d.querySelector('#answer .words span.now')) m.spoke = true;
  if (roll.sung) m.sang = true;
  if (m.sang && sing === 'false' && !roll.sung) m.hushed = true;
  if (m.hushed && b.voice === 'god' && /^God says/.test(d.querySelector('.reward')?.textContent ?? '')) m.replied = true;
  return { ...m, tab: d.querySelector('[data-ask=words]')?.getAttribute('aria-selected') === 'true' };
});
const find = registerCustomAction('findProgram', async (d, _w, q: string) => {
  const f = d.getElementById('l-find') as HTMLInputElement; f.value = q; f.dispatchEvent(new Event('input'));
  (d.querySelector(`#l-grid .tile[data-id=${q}]`) as HTMLElement | null)?.click();
});
export const hear_god_and_the_hymns = actions(() => {
  const u = ui.current, c = u.clicks, m = memo.current, one = (a: any) => [a || 'Wait'];
  if (!u.ready || u.loading || m.replied) return ['Wait'];
  if (u.dialog) return one(u.close);
  if (u.launcher) return [find(m.spoke ? 'jukebox' : 'oracle')];
  if (u.screen === 'title') return one(c.browse);
  if (u.app === 'oracle') return m.spoke ? one(c['app-menu']) : !m.greeted || u.answer === 'words' ? ['Wait'] : m.tab ? one(c.okay) : one(c.words);
  if (u.app === 'jukebox') return !u.hymn ? one(c['jb-play']) : !m.sang ? ['Wait'] : !m.hushed ? one(u.singing === 'true' ? c['jb-sing'] : null) : u.reward ? ['Wait'] : one(c.praise);
  return ['Wait'];
});
export const god_greets_at_the_oracle = eventually(() => memo.current.greeted).within(30, 'seconds');
export const god_speaks_many_words = eventually(() => memo.current.spoke).within(45, 'seconds');
export const a_hymn_is_sung = eventually(() => memo.current.sang).within(60, 'seconds');
export const vocals_can_be_turned_off = eventually(() => memo.current.hushed).within(70, 'seconds');
export const god_answers_a_high_rating = eventually(() => memo.current.replied).within(80, 'seconds');

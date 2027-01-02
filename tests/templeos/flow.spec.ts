import { actions, eventually, extract } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: follow the tour through the shell, the oracle, AfterEgypt,
// the library and the JukeBox, win Talons, compose in Psalmody, browse files, go home.
const memo = extract(({ document: d, window: w }) => {
  const m = ((w as any).__flow ||= { live: false, ran: false, asked: false, egypt: false, read: false, heard: false, flew: false, composed: false, filed: false, home: false, spoke: false, narrated: false });
  const b = d.body?.dataset ?? {}, r = d.getElementById('result')?.dataset ?? {}, seals = Number(b.seals ?? 0);
  if (/^Live/.test(d.getElementById('net')?.textContent ?? '')) m.live = true;
  if (b.voice && d.getElementById('subs')?.hidden === false) m.spoke = true;
  if (b.app === 'library' && b.voice === 'guide') m.narrated = true;
  if (seals >= 1) m.ran = true;
  if (seals >= 2) m.asked = true;
  if (b.screen === 'result' && b.prog === 'egypt' && r.won === '1') m.egypt = true;
  if (seals >= 4) m.read = true;
  if (seals >= 5) m.heard = true;
  if (b.screen === 'result' && b.prog === 'talons' && r.won === '1') m.flew = true;
  if (seals >= 7) m.composed = true;
  if (seals >= 8) m.filed = true;
  if (m.filed && b.screen === 'title' && /8\/50 seals/.test(d.getElementById('record')?.textContent ?? '')) m.home = true;
  return { ...m, seals };
});
const find = registerCustomAction('findProgram', async (d, _w, q: string) => {
  const f = d.getElementById('l-find') as HTMLInputElement; f.value = q; f.dispatchEvent(new Event('input'));
  (d.querySelector(`#l-grid .tile[data-id=${q}]`) as HTMLElement | null)?.click();
});

export const follow_the_tour = actions(() => {
  const u = ui.current, c = u.clicks, m = memo.current, one = (a: any) => [a || 'Wait'];
  if (!u.ready || u.loading || m.home) return ['Wait'];
  if (u.dialog) return one(u.close);
  if (u.launcher) return [find(m.composed ? 'files' : 'psalmody')];
  if (u.screen === 'title') return one(c.play);
  if (u.screen === 'paused') return one(c.quit);
  if (u.screen === 'hub') return one(!m.live || !m.spoke ? 'Wait' : m.filed ? c['b-pause'] : m.flew ? c['b-menu'] : c.tour);
  if (u.screen === 'result') return one(u.prog === 'talons' ? c['r-menu'] : c['r-next']);
  if (u.screen === 'app') {
    const done = { shell: m.ran, oracle: m.asked, library: m.read, jukebox: m.heard, psalmody: m.composed, files: m.filed }[u.app as string];
    if (u.app === 'library' && !m.narrated) return ['Wait'];
    if (done) return one(u.app === 'psalmody' ? c['app-menu'] : c['app-close']);
    if (u.app === 'shell') return one(u.typed ? c['term-run'] : c.lesson);
    if (u.app === 'oracle') return one(c.okay);
    if (u.app === 'jukebox') return one(u.hymn ? 'Wait' : c['jb-play']);
    if (u.app === 'psalmody') return one(u.notes.startsWith('Play(') ? c['ps-play'] : c['ps-inspire']);
    if (u.app === 'files') return one(c.dir);
  }
  return ['Wait'];
});
export const joins_the_live_temple = eventually(() => memo.current.live).within(25, 'seconds');
export const the_guide_speaks_with_subtitles = eventually(() => memo.current.spoke).within(25, 'seconds');
export const the_library_is_read_aloud = eventually(() => memo.current.narrated).within(75, 'seconds');
export const runs_holyc = eventually(() => memo.current.ran).within(35, 'seconds');
export const consults_the_oracle = eventually(() => memo.current.asked).within(45, 'seconds');
export const finishes_afteregypt = eventually(() => memo.current.egypt).within(60, 'seconds');
export const reads_and_listens = eventually(() => memo.current.read && memo.current.heard).within(75, 'seconds');
export const wins_talons = eventually(() => memo.current.flew).within(95, 'seconds');
export const composes_and_browses = eventually(() => memo.current.composed && memo.current.filed).within(105, 'seconds');
export const progress_shows_on_the_title = eventually(() => memo.current.home).within(115, 'seconds');

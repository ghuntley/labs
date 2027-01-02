import { actions, eventually, extract } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min: read a library page, reload and continue there; then start a game, reload and continue it.
const memo = extract(({ document: d, window: w }) => {
  const stage = Number(new URLSearchParams(w.location.search).get('stage') ?? 0), b = d.body?.dataset ?? {};
  let kept: any = {}; try { kept = JSON.parse(w.localStorage.getItem('templeos.place-v1') || '{}'); } catch { /* none */ }
  return { stage, kept: kept.run?.id ?? '', page: kept.apps?.library ?? '', settled: !!d.getElementById('labs-open') || w.performance.now() > 12000, back: (b.app === 'library' && d.getElementById('doc')?.dataset.doc === 'charter') || (b.screen === 'paused' && b.prog === 'elephant' && /^Welcome back/.test(d.getElementById('p-title')?.textContent ?? '')) };
});
const find = registerCustomAction('findProgram', async (d, _w, q: string) => {
  const f = d.getElementById('l-find') as HTMLInputElement; f.value = q; f.dispatchEvent(new Event('input'));
  (d.querySelector(`#l-grid .tile[data-id=${q}]`) as HTMLElement | null)?.click();
});
const pick = registerCustomAction('pickPage', async d => { (d.querySelector('[data-doc=charter]') as HTMLElement).click(); });
const reload = registerCustomAction('reloadAt', async (_d, w, stage: number) => { w.location.replace(`?q=min&stage=${stage}`); });
export const leave_and_return = actions(() => {
  const u = ui.current, c = u.clicks, m = memo.current, one = (a: any) => [a || 'Wait'];
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return one(u.close);
  if (u.launcher) return [find(m.stage ? 'elephant' : 'library')];
  if (m.stage === 0) return u.screen === 'title' ? one(c.browse) : u.app !== 'library' ? ['Wait'] : u.doc !== 'charter' ? [pick()] : m.page === 'charter' ? [reload(1)] : ['Wait'];
  if (u.screen === 'title') return one(m.settled ? c.continue : null);
  if (m.stage === 1) return m.back ? one(c['app-menu']) : m.kept === 'elephant' ? [reload(2)] : ['Wait'];
  return ['Wait'];
});
export const returns_to_the_same_page = eventually(() => memo.current.stage >= 2 || (memo.current.stage === 1 && memo.current.back)).within(30, 'seconds');
export const returns_to_the_same_run = eventually(() => memo.current.stage === 2 && memo.current.back).within(80, 'seconds');

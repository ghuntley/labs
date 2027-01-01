import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const vis = (e: Element | null | undefined) => !!e && e.getClientRects().length > 0;
  const click = (e: Element | null | undefined, fx = 0.5, fy = 0.5) => {
    if (!e || !vis(e) || (e as HTMLButtonElement).disabled) return undefined;
    const r = e.getBoundingClientRect(), point = { x: r.left + r.width * fx, y: r.top + r.height * fy };
    if (point.x < 0 || point.y < 0 || point.x > w.innerWidth || point.y > w.innerHeight) return undefined;
    if (e.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(e as HTMLElement) } };
    return undefined;
  };
  const all = (sel: string) => Array.from(d.querySelectorAll<HTMLElement>(sel));
  const links = d.querySelectorAll('a[href="/games/chrono-fantasy/"]');
  const ds = d.body?.dataset ?? {};
  const n = (k: string) => Number(ds[k] || 0);
  const canvas = el('game') as HTMLCanvasElement | null;
  const screen = ds.screen && ds.screen !== 'boot' ? ds.screen : '';
  const ids = ['new-game', 'continue-game', 'quick-raid', 'open-help', 'open-settings', 'pick-lyra', 'pick-hob', 'dlg-skip', 'dlg-box', 'narrate', 'objective', 'btn-menu', 'btn-live', 'b-auto', 'b-speed', 'b-pause', 'continue', 'resume', 'retry', 'again', 'leave', 'quit', 'raid-go', 'opt-text', 'confirm-new'];
  const cmds = all('#b-list .item').filter(vis);
  const rows = all('#b-party .prow');
  const hp = rows.map(r => (r.querySelector('.nums span')?.textContent ?? '').split('/').map(Number));
  const win = d.querySelector('#panel > .win');
  const box = win?.getBoundingClientRect();
  const chips = all('#hud-right button, #b-tools button, #objective').filter(vis);
  const labs = d.querySelector('#labs-panel[open]');
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Aeon Requiem'),
    entry: click(links[0]),
    hasLink: links.length > 0,
    screen,
    locked: !!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none',
    title: vis(el('title')), hud: vis(el('hud')), battle: vis(el('battle')), ending: vis(el('ending')),
    panel: ds.panel ?? '', panelShown: vis(el('panel')),
    panelFits: !box || (box.left >= -1 && box.top >= -1 && box.right <= w.innerWidth + 1 && box.bottom <= w.innerHeight + 1),
    tappable: chips.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    dlg: ds.dlg ?? '', dlgShown: vis(el('dialog')), dlgText: el('dlg-text')?.textContent ?? '',
    choices: all('#choices .item').filter(vis).length,
    stage: n('stage'), map: ds.map ?? '', gold: n('gold'), level: n('level'), party: n('party'),
    x: n('x'), y: n('y'), walking: ds.walking === '1',
    live: ds.live === '1', peers: n('peers'), mates: n('mates'), liveText: el('live-text')?.textContent ?? '',
    fight: ds.fight ?? '', coop: ds.coop === '1', wins: n('wins'), cmds: n('cmds'), loads: n('loads'), errors: n('errors'),
    objective: el('obj-text')?.textContent ?? '',
    rows: rows.length, hp,
    auto: el('b-auto')?.getAttribute('aria-pressed') === 'true',
    tab: d.querySelector('[data-tab][aria-selected="true"]')?.getAttribute('data-tab') ?? '',
    labs: !!labs,
    width: w.innerWidth,
    b: Object.fromEntries(ids.map(i => [i, click(el(i))])),
    close: click(d.querySelector('#panel [data-close]')),
    tabs: Object.fromEntries(all('[data-tab]').map(t => [t.dataset.tab!, click(t)])),
    cmd: Object.fromEntries(cmds.map(c => [c.dataset.key!, click(c)])),
    cmdList: cmds.filter(c => !c.classList.contains('off')).map(c => click(c)).filter(Boolean),
    first: click(cmds[0]),
    choice: click(d.querySelector('#choices .item')),
    ground: click(canvas, 0.5, 0.35),
    side: click(canvas, 0.35, 0.5),
  };
});

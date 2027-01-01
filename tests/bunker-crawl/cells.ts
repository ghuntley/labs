import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const some = (sel: string, n = 8) => [...d.querySelectorAll(sel)].map(click).filter(Boolean).slice(0, n);
  const here = w.location.pathname.startsWith('/games/bunker-crawl/');
  const links = d.querySelectorAll('a[href="/games/bunker-crawl/"]');
  const ds = d.body?.dataset ?? ({} as DOMStringMap);
  const hud = el('hud')?.dataset ?? ({} as DOMStringMap);
  const sheet = el('sheet')?.dataset ?? ({} as DOMStringMap);
  const canvas = el('scene') as HTMLCanvasElement | null;
  const dialog = d.querySelector('dialog[open]');
  const clicks: Record<string, any> = {};
  for (const id of ['play', 'coop', 'quick', 'newHero', 'help', 'settings', 'mute', 'createGo', 'createNext', 'createBack', 'reroll', 'descend', 'plan', 'planGo', 'campCoop', 'campBack',
    'pause', 'resume', 'quit', 'pauseSheet', 'respawn', 'giveUp', 'again', 'home', 'resSheet', 'openGear', 'openSkills', 'sheetClose', 'autoBuild', 'learn', 'equip', 'equipBest', 'ab0', 'abDodge']) clicks[id] = click(el(id));
  clicks.node = click(d.querySelector('#sheet .node.can'));
  clicks.cell = click(d.querySelector('#sheet .grid .cell'));
  clicks.navSkills = click(d.querySelector('#campNav [data-tab=skills]'));
  const buttons = here ? [...d.querySelectorAll<HTMLElement>('#app button, dialog[open]:not(#labs-panel) button')].filter(b => b.getClientRects().length) : [];
  const wallet = [...d.querySelectorAll<HTMLElement>('.wallet')].flatMap(n => ['scrip', 'scrap', 'gilt'].map(k => Number(n.dataset[k])));
  const num = (v?: string) => Number(v || 0);
  const text = (id: string) => el(id)?.textContent || '';
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' || (links.length === 1 && links[0].textContent === 'Trickle Down'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: here ? ds.screen || '' : '',
    mode: ds.mode || '',
    failed: /went wrong|needs WebGL/.test(text('loadMsg')),
    panels: ['title', 'create', 'camp', 'hud', 'paused', 'dead', 'result'].filter(shown),
    sheet: shown('sheet'),
    dialog: !!dialog,
    close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks,
    options: here ? some('#sheet .sbody button, #sheet .detail button, #createBody button, #planBody button, #campNav button', 10) : [],
    tabs: here ? some('#sheet .tab, #createTabs .tab', 11) : [],
    locked: !here || (!!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none'),
    small: buttons.filter(b => b.offsetWidth < 43 || b.offsetHeight < 43).map(b => b.id || b.className).slice(0, 3),
    spill: buttons.filter(b => !b.closest('.tabs') && (b.getBoundingClientRect().right > w.innerWidth + 30 || b.getBoundingClientRect().left < -30)).length,
    garbled: here && /\bNaN\b|undefined|\[object/.test(d.getElementById('app')?.innerText || ''),
    run: num(hud.run), state: hud.state || '', kills: num(hud.kills), floor: num(hud.floor), lv: num(hud.lv), open: hud.open === '1',
    hp: num(hud.hp), maxHp: num(hud.maxhp), live: num(hud.live), allies: num(hud.allies),
    crewRows: el('crewList')?.children.length || 0,
    feed: el('feed')?.children.length || 0,
    goal: text('goal'),
    tab: sheet.tab || '', free: num(sheet.free), attr: num(sheet.attr), bag: num(sheet.bag),
    wallet,
    total: num(el('total')?.dataset.v), shownTotal: Number(text('total').replace(/[^0-9]/g, '')),
    stats: el('stats')?.children.length || 0,
    campFloor: num(el('camp')?.dataset.floor),
  };
});

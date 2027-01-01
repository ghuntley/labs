import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const click = (n: Element | null | undefined) => {
    if (!n || !n.getClientRects().length) return null;
    const r = n.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return n.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { fingerprint: getFingerprint(n), point } } : null;
  };
  const q = (s: string) => click(d.querySelector(s));
  const ds = d.body?.dataset ?? {};
  const num = (k: string) => Number(ds[k] ?? 0);
  const links = d.querySelectorAll('a[href="/games/barking-bestie/"]');
  const app = (w as any).bestie, g = app?.screen === 'play' ? app.g : null, s = g?.s;
  const stage = el('stage');
  const tabs = Array.from(d.querySelectorAll<HTMLElement>('#tabs [data-tab]'));
  const live = Array.from(d.querySelectorAll('#panel button:not(.off)')).map(click).filter(Boolean);
  const text = (el('panel')?.textContent ?? '') + (el('res')?.textContent ?? '') + (el('quick')?.textContent ?? '');
  let sane = true;
  if (g) {
    const st = g.st;
    sane = [s.kibble, s.treats, s.woof, s.res[0], s.res[1], s.claws, s.drool, s.chew, st.bite, st.grit, st.power, st.tough, g.a.hp, g.a.hype].every((v: number) => Number.isFinite(v) && v > -1e-6)
      && g.a.hp <= 1.0001 && g.a.hype <= 100.001 && s.woof >= 1 && s.alloc.every((v: number) => v >= 0) && s.lv.every((v: number) => v >= 0 && Number.isFinite(v));
  }
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' || (links.length === 1 && links[0].textContent === 'My Barking Bestie'),
    hasLink: links.length === 1, entry: click(links[0]),
    ready: w.location.pathname === '/games/barking-bestie/' && !!ds.screen,
    screen: ds.screen ?? '', tab: ds.tab ?? '', mode: ds.mode ?? '', net: ds.net ?? '', modal: ds.modal === '1',
    boss: num('boss'), best: num('best'), pups: num('pups'), zone: num('zone'), peers: num('peers'), kills: num('kills'),
    title: shown('title'), hud: shown('console') && shown('deck') && shown('top'), modalShown: shown('modal'),
    sane, garbled: !!g && /NaN|undefined|Infinity|\[object/.test(text),
    gearOk: !g || s.eq.every((e: number, i: number) => e < 0 || (s.item[e] >= 0 && (e < 72 ? e % 6 === i : i === 5))),
    owned: g ? s.item.filter((v: number) => v >= 0).length : 0,
    selected: tabs.filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.dataset.tab).join(),
    tabs: tabs.length, tabsEarned: !g || tabs.every(t => t.dataset.tab === 'log' || g.has(t.dataset.tab)),
    fill: el('panel')?.children.length ?? 0,
    used: g ? g.used(0) : 0, barks: s?.n.barks ?? 0, skills: s?.skills ?? 0, bought: g ? s.shop.reduce((a: number, b: number) => a + b, 0) : 0,
    woof: s?.woof ?? 1, canRebirth: !!g && g.canRebirth(), odds: g ? g.bossOdds() : 0, treats: s?.treats ?? 0,
    piloted: !!app?.bot, phase: (w as any).phase ?? 0, foe: !!g?.a.foe, fast: (app?.speed ?? 1) > 1, raid: !!app?.crew?.()?.raid, howled: !!app?.crew?.()?.left('howl'), windup: !!g?.a.foe && g.a.foe.wind > 0, saved: !!app?.hasSave,
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    anyTab: tabs.map(click).filter(Boolean), live: live.slice(0, 12),
    t: Object.fromEntries(['train', 'invade', 'hunt', 'gear', 'rebirth', 'shop', 'pack'].map(k => [k, q(`#tabs [data-tab="${k}"]`)])),
    c: {
      cont: click(el('continueBtn')), start: click(el('newBtn')), go: click(el('startBtn')), breed: q('[data-breed="3"]'), how: click(el('howBtn')),
      fight: click(el('qFight')), menu: click(el('menuBtn')), close: click(el('mClose')), yes: click(el('confirmYes')), resume: click(el('resumeBtn')), quit: click(el('quitBtn')),
      plus: q('[data-a="p0"]'), plus2: q('[data-a="p1"]'), split: q('[data-a="split"]'), reborn: q('[data-a="reborn"]'), buy: q('[data-a="shop1"]'), bark: q('[data-m="bark"]'), howl: q('[data-a="howlBtn"]'), call: q('[data-a="callRaid"]'), join: q('[data-a="joinRaid"]'),
    },
  };
});

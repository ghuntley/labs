import { actions, eventually, extract } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick&auto&online: fail the first service, retry and earn
// stars, move on to the second kitchen, try local co-op, then join a live
// kitchen, drop to a local one and carry on into the next service.
const close = registerCustomAction('closeKitchen', async (_d, w: any) => { w.oc.finish(); });
const hurry = registerCustomAction('hurry', async (_d, w: any) => { const K = w.oc.K; if (K && !K.over) K.t = Math.max(K.t, K.len - 0.2); });
const unplug = registerCustomAction('unplug', async (_d, w: any) => {
  const net = w.oc.net, from = net.mirror;
  if (!from) return;
  net.stopped = true; net.drop(); net.goLocal(from);
});

export const fail_retry_advance_then_go_online = actions(() => {
  const u = ui.current, c = u.c, or = (a: any) => a ?? 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.modal === 'pauseMenu') return [or(c.resume)];
  if (u.modal === 'briefMenu') return [or(c.cook)];
  if (u.modal === 'onlineMenu') return [or(c.quickJoin)];
  if (u.modal) return [or(u.done)];
  if (u.screen === 'title') {
    if (!u.online) return ['Wait'];
    if (u.shifts < 3) return [or(c.play)];
    if (u.shifts === 3) return [or(u.chef === 1 ? c.local : u.elon)];
    return [or(c.online)];
  }
  if (u.screen === 'result') {
    if (u.mode === 'online') return [or(c.next)];
    return [or(u.shifts === 1 ? c.again : u.shifts === 2 ? c.next : c.home)];
  }
  if (u.screen !== 'play' || u.phase !== 'play') return ['Wait'];
  if (u.mode === 'solo') {
    if (u.shifts === 0) return u.t > 0.5 ? [close()] : ['Wait'];
    if (u.shifts === 1) return u.rating >= 2 ? [hurry()] : ['Wait'];
    return u.served > 0 ? [hurry()] : ['Wait'];
  }
  if (u.mode === 'local') return u.served > 0 || u.t > 25 ? [hurry()] : ['Wait'];
  if (u.mode === 'online') {
    if (u.hosted) return [unplug()];
    return u.net === 'offline' && u.shifts === 4 && u.t > 1 ? [hurry()] : ['Wait'];
  }
  return ['Wait'];
});

// Milestones are remembered in the page, so each stays true once reached.
const memo = extract(({ document: d, window: w }) => {
  const g = w as any, m = (g.__flow ||= {}), s = d.body?.dataset ?? {}, o = g.oc;
  const res = s.screen === 'result', lost = d.getElementById('result')?.classList.contains('lost');
  if (res && s.mode === 'solo' && lost && d.getElementById('next')?.hidden && s.stars === '0') m.failed = 1;
  if (res && s.mode === 'solo' && !lost && o?.run?.tries === 1 && +s.stars >= 2) m.retried = 1;
  if (s.screen === 'play' && s.mode === 'solo' && s.level === '1') m.advanced = 1;
  if (s.mode === 'local' && o?.ctrl.filter(Boolean).length === 2 && s.me === '1') m.local = 1;
  if (s.mode === 'online' && o?.net.mirror) m.live = 1;
  if (s.mode === 'online' && s.screen === 'play' && s.shifts === '5') m.again = 1;
  return { ...m };
});
const reached = (k: string, sec: number) => eventually(() => !!memo.current[k]).within(sec, 'seconds');

export const a_failed_service_offers_a_retry = reached('failed', 20);
export const retry_earns_stars = reached('retried', 45);
export const next_kitchen_opens = reached('advanced', 55);
export const local_coop_drives_two_chefs = reached('local', 80);
export const joins_the_live_kitchen = reached('live', 100);
export const online_carries_on_after_results = reached('again', 115);

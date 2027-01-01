import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?debug&seed=3. Plays the first life by hand with a hurried clock,
// re-pups, shops, joins a raid, lets the autopilot climb, then saves and continues.
const hurry = registerCustomAction('hurry', async (_d, w: any) => { w.bestie.speed = 20; });
const calm = registerCustomAction('calm', async (_d, w: any) => { w.bestie.speed = 1; });
const next = registerCustomAction('next', async (d, w: any) => { w.phase = (w.phase ?? 0) + 1; w.bestie.speed = 1; d.querySelector('#panel')!.scrollTop = 0; });
const reveal = registerCustomAction('reveal', async (d, w: any) => { d.querySelector(`#tabs [data-tab="${['train', 'gear', 'rebirth', 'shop', 'pack'][w.phase ?? 0] ?? 'train'}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); d.querySelector('#panel')!.scrollTop = 0; });
const pilot = registerCustomAction('pilot', async (_d, w: any) => { w.bestie.g.leave(); w.bestie.auto(true, 25); });

const key = (code: number) => ({ PressKey: { code } });
export const first_life = actions(() => {
  const u = ui.current, c = u.c, go = (a: any) => [a ?? 'Wait'];
  const tab = (k: string, a: any) => (u.tab === k ? [a ?? reveal()] : [u.t[k] ?? reveal()]);
  if (!u.ready) return ['Wait'];
  if (u.modal) return go(c.yes ?? c.quit ?? c.close);
  if (u.screen === 'title') return go(c.cont ?? c.start);
  if (u.screen === 'pick') return go(c.go);
  switch (u.phase) {
    case 0:
      if (u.used < 100) return tab('train', c.split);
      if (u.barks < 2) return u.foe ? [key(32)] : ['Wait'];
      if (u.best >= 2 && u.owned > 0) return [next()];
      if (!u.fast) return [hurry()];
      return u.mode !== 'boss' && u.odds > 1.3 ? go(c.fight) : ['Wait'];
    case 1: return tab('gear', next());
    case 2:
      if (u.pups >= 1) return [next()];
      if (u.best < 5) {
        if (!u.fast) return [hurry()];
        return u.mode !== 'boss' && u.odds > 1.3 ? go(c.fight) : ['Wait'];
      }
      if (u.fast) return [calm()];
      return tab('rebirth', u.canRebirth ? c.reborn : hurry());
    case 3: return u.bought ? [next()] : tab('shop', c.buy);
    case 4:
      if (u.mode === 'raid') return [next()];
      if (!u.howled) return tab('pack', c.howl);
      return tab('pack', u.raid ? c.join : c.call);
    case 5:
      if (u.best >= 9) return [next()];
      return u.piloted ? ['Wait'] : [pilot()];
    case 6: return u.piloted ? go(c.menu) : [next()]; // quitting drops the autopilot
  }
  return ['Wait'];
});

const seen = (f: (u: typeof ui.current) => boolean, s: number) => eventually(() => f(ui.current)).within(s, 'seconds');
export const starts_training = seen(u => u.used > 0, 20);
export const barks_on_command = seen(u => u.barks > 0, 30);
export const joins_the_live_pack = seen(u => u.net === 'open' || u.net === 'live', 40);
export const beats_bosses_and_finds_gear = seen(u => u.best >= 2 && u.owned > 0, 60);
export const is_reborn_stronger = seen(u => u.pups >= 1 && u.woof > 1, 90);
export const buys_an_upgrade = seen(u => u.bought > 0, 100);
export const joins_a_raid = seen(u => u.mode === 'raid', 105);
export const climbs_further_in_the_second_life = seen(u => u.pups >= 1 && u.best >= 9, 112);
export const returns_to_title_with_a_save = seen(u => u.screen === 'title' && !!u.c.cont, 116);
export const continues_the_saved_game = seen(u => u.phase >= 7 && u.screen === 'play' && u.best >= 9, 119);

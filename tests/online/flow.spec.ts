import { actions, always, eventually } from '@antithesishq/bombadil';
import { ui, key, workshopButtons, activate as keyboard } from './cells.ts';
export * from './properties.ts';

const seed = { bunyip: '17 points', esky: '75 points', ibis: '30', roo: '1 of 5', thongs: '500', ute: '1,230',
  'grind-the-rail': '17 ft', skycat: '321 points', surf: '800 points', 'toward-the-sky': '100.1 m', 'trash-panda': 'Night 5 unlocked' };
const best = { bunyip: '250 points', esky: '250 points', ibis: '250', roo: '2 of 5', thongs: '25000', ute: '2,500',
  'grind-the-rail': '120 ft best · 92 Pipe', skycat: '3500 points · 2 drops · 425 Fish Bucks · 0 catnip', surf: '2200 points',
  'toward-the-sky': '135.8 m best · 3 flights', 'trash-panda': 'Night 6 unlocked · best $52 · 4 loot · 5 caps' };
const score = { bunyip: 250, esky: 250, ibis: 250, roo: 12, thongs: 25000, ute: 2500,
  'grind-the-rail': 120, skycat: 3500, surf: 2200, 'toward-the-sky': 1358, 'trash-panda': 5 };
const lastBoard = { 'grind-the-rail': 'built-v1', skycat: 'open-v1', 'trash-panda': 'endless-night-v1' };
export const imported_before_consent = always(() => {
  const u = ui.current;
  return !u.save || u.stage !== 'setup' || u.current.includes(seed[u.game]);
});
export const different_cloud_tombstone_requires_a_choice = always(() => {
  const u = ui.current;
  return u.save !== 'conflict' || (u.remote.includes('reset') && u.local.includes(seed[u.game]));
});
export const offline_result_is_local_and_pending = always(() => {
  const u = ui.current;
  return u.stage !== 'cut' || !u.panel || u.save !== 'pending' || (u.durable === 'true' && u.current.includes(best[u.game]));
});
export const one_submission_and_no_replay_after_reset = always(() => {
  const u = ui.current;
  if (!u.save) return true;
  if (Number(u.posts) > 1 || u.stage === 'setup' && Number(u.posts)) return false;
  return u.stage !== 'done' || (u.posts === '1' && u.current.includes('reset') && u.enabled === 'true' && u.resetMenu);
});
export const actual_run_score_not_migrated_best = always(() => {
  const u = ui.current;
  return u.rows.every(r => r.mine !== 'true' || Number(r.score) === score[u.game]);
});
export const reset_survives_reload_and_rank_survives_reset = eventually(() => {
  const u = ui.current;
  return u.stage === 'done' && u.save === 'synced' && u.current.includes('reset') && u.feed === 'Live' && u.rank > 0;
}).within(45, 'seconds');
export const exercise = actions(() => {
  const u = ui.current;
  if (!u.save) return ['Wait'];
  const activate = (id: string) => workshopButtons.current[id] ? [workshopButtons.current[id]] : keyboard(id);
  if (u.stage === 'done') {
    if (!u.panel) return activate('labs-open');
    if (lastBoard[u.game] && lastBoard[u.game] !== u.category) return [key(u.focus === 'labs-category' ? 35 : 9)];
    return ['Wait'];
  }
  if (u.stage === 'setup') {
    if (['play', 'fight', 'playing', 'flight', 'ride', 'countdown'].includes(u.state)) return [key(78)];
    if (u.state === 'loading') return ['Wait'];
    if (u.game === 'surf' && u.state === 'results') return activate('again');
    if (u.game === 'toward-the-sky' && u.state === 'workshop') return activate('btn-go-pad');
    if (u.state === 'pad') return activate('btn-ignite');
    if (!u.panel) {
      if (!u.checked) return activate('labs-open');
      if (u.game === 'grind-the-rail') {
        if (u.state !== 'workshop') return activate('workshop');
        if (!u.runway) return activate('runway');
        return u.current.includes('runway') && u.save === 'synced' ? activate('start') : ['Wait'];
      }
      return activate(({ roo: 'start', thongs: 'first-song', skycat: 'btn-play', surf: 'demo', 'toward-the-sky': 'btn-play' })[u.game] ?? 'play');
    }
    if (u.board) {
      if (u.feed !== 'Live') return ['Wait'];
      if (u.period !== 'daily') return activate(u.period === 'weekly' ? 'daily' : 'weekly');
      return activate(u.checked ? 'labs-progress' : 'labs-publish');
    }
    if (u.confirm) return activate('labs-confirm');
    if (u.save === 'conflict') return activate('labs-local');
    if (u.enabled !== 'true') return activate('labs-sync');
    return u.save === 'synced' ? activate('labs-close') : ['Wait'];
  }
  if (u.stage === 'cut') {
    if (u.game === 'trash-panda' && !u.reopened) {
      if (u.state === 'shop') return activate('back');
      return u.results ? activate('shop') : ['Wait'];
    }
    if (!u.results || u.save !== 'pending' || !u.current.includes(best[u.game])) return ['Wait'];
    if (!u.panel) return activate('labs-results');
    if (u.feed !== 'Live' || !u.rank || u.receipt !== 'Run recorded') return ['Wait'];
    if (u.board) return activate('labs-progress');
    return [key(78)];
  }
  if (u.stage === 'restored' && u.save === 'synced') {
    if (u.game === 'toward-the-sky' && !u.resetPath) {
      if (u.panel) return activate('labs-close');
      return activate(u.state === 'results' ? 'btn-res-ws' : u.state === 'workshop' ? 'btn-home' : 'btn-new-save');
    }
    if (!u.current.includes('reset')) return activate(u.confirm ? 'labs-confirm' : 'labs-reset');
    if (u.progress) return activate('labs-board');
    if (u.feed === 'Live' && u.rank) return [key(78)];
  }
  return ['Wait'];
});

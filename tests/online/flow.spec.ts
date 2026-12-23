import { actions, always, eventually } from '@antithesishq/bombadil';
import { ui, key, activate } from './cells.ts';
export * from './properties.ts';

const seed = { bunyip: '17 points', esky: '75 points', ibis: '30', roo: '1 of 5', thongs: '500', ute: '1,230' };
const best = { bunyip: '250 points', esky: '250 points', ibis: '250', roo: '2 of 5', thongs: '25000', ute: '2,500' };
const score = { bunyip: 250, esky: 250, ibis: 250, roo: 12, thongs: 25000, ute: 2500 };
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
  return u.stage !== 'cut' || u.save !== 'pending' || (u.durable === 'true' && u.current.includes(best[u.game]));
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
  if (u.stage === 'done') return u.panel ? ['Wait'] : activate('labs-open');
  if (u.stage === 'setup') {
    if (u.state === 'play' || u.state === 'fight') return [key(78)];
    if (!u.panel) {
      if (!u.checked) return activate('labs-open');
      return activate(u.game === 'roo' ? 'start' : u.game === 'thongs' ? 'first-song' : 'play');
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
    if (!u.results || u.save !== 'pending') return ['Wait'];
    if (!u.panel) return activate('labs-results');
    if (u.feed !== 'Live' || !u.rank || u.receipt !== 'Run recorded') return ['Wait'];
    if (u.board) return activate('labs-progress');
    return [key(78)];
  }
  if (u.stage === 'restored' && u.save === 'synced') {
    if (!u.current.includes('reset')) return activate(u.confirm ? 'labs-confirm' : 'labs-reset');
    if (u.progress) return activate('labs-board');
    if (u.feed === 'Live' && u.rank) return [key(78)];
  }
  return ['Wait'];
});

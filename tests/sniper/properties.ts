import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const catalogue_lists_sniper_once = always(() => ui.current.listed);
export const exactly_one_view = always(() => {
  const u = ui.current;
  return !u.screen || u.view === (u.screen === 'play' ? 'hud' : u.screen);
});
export const play_is_single_and_direct = always(() => {
  const u = ui.current;
  return (
    !u.screen || (!u.legacy && u.primary === 1 && u.play === (u.busy ? 'DEPLOYING…' : 'PLAY') && (!u.inert || u.busy))
  );
});
export const no_blocked_start = always(() => {
  const u = ui.current;
  return (
    !u.screen ||
    (!/could not start|interrupted/i.test(u.notice) &&
      (u.view !== 'title' || u.busy || u.panel || u.guide || !!u.clicks.play))
  );
});
export const rendered_and_bounded = always(() => {
  const u = ui.current;
  return (
    u.view !== 'hud' ||
    (u.rendered &&
      u.hp > 0 &&
      u.hp <= 100 &&
      u.ammo >= 0 &&
      u.ammo <= 5 &&
      u.streak >= 0 &&
      u.streak <= 999 &&
      u.score >= u.streak * 100 &&
      u.scope === u.optic &&
      (!u.optic || ([4, 8, 12].includes(u.zoom) && u.range >= 0 && u.range <= 400)))
  );
});
export const comfort_setting_matches_the_display = always(() => {
  const u = ui.current;
  return !u.screen || (u.motionPressed === String(u.reduced) && u.motionLabel === (u.reduced ? 'On' : 'Off'));
});
export const bolt_reports_a_real_wait_or_a_loaded_rifle = always(() => {
  const u = ui.current;
  if (u.view !== 'hud') return true;
  if (u.bolt === 'MAS 36') return u.ammo > 0;
  const match = /^(Cycling|Reloading|Wait|Queued) · (\d\.\d) s$/.exec(u.bolt);
  if (!match) return false;
  const [, action, seconds] = match;
  return (
    Number(seconds) > 0 &&
    Number(seconds) <= (action === 'Queued' ? 0.2 : u.ammo ? 1.2 : 2.7) &&
    (action !== 'Cycling' || u.ammo > 0) &&
    (action !== 'Reloading' || u.ammo === 0)
  );
});
export const public_roster_or_local_play = always(() => {
  const u = ui.current;
  return (
    !u.screen ||
    (u.live === 'OFFLINE' && !u.online) ||
    (u.online && !['title', 'paused'].includes(u.view) && /^LIVE · (1 SNIPER|[2-8] SNIPERS)$/.test(u.live))
  );
});
export const shield_or_current_stance = always(() => {
  const u = ui.current;
  return u.view !== 'hud' || /^Shield [1-5]s$/.test(u.guard) || u.guard === (u.crouch ? 'Crouched' : '');
});
export const skippable_cinematic_and_replay_after_kill = always(() => {
  const u = ui.current;
  if (u.view === 'cinema')
    return !!u.clicks.skip && ['Kill shot', 'Replay'].includes(u.film) && (!u.impact || /· \d+ m$/.test(u.impact));
  if (u.view === 'dead') return u.deathReplay === u.replay;
  return !u.banner || (u.replay && !!u.clicks.postReplay);
});
export const touch_safe_surfaces = always(() => !ui.current.screen || (ui.current.locked && ui.current.sized));
export const all_three_metrics = always(
  () => !ui.current.panel || ui.current.boards.join(',') === 'score-v1,longest-shot-v1,streak-v1'
);

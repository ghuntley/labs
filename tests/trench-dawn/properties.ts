import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const watch = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.inWatch || f(ui.current));
const PANEL: Record<string, string> = { title: 'title', play: 'hud', paused: 'hud', ending: '', over: 'over' };
const FATES = ['none', 'calling', 'coming', 'carried', 'saved', 'left', 'shot', 'lured', 'empty', 'killedComing', 'unknown', 'never'];
const within = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const one_panel_per_screen = ok(u => u.panels === PANEL[u.screen] && u.pauseShown === (u.screen === 'play') && u.inWatch === (u.screen !== 'title'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const controls_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.modal);
export const vitals_stay_in_range = watch(u => [u.hp, u.morale, u.officer, u.water].every(v => within(v, 0, 100)));
export const kit_stays_scarce = watch(u => within(u.ammo, 0, 80) && within(u.flares, 0, 5) && within(u.loaded, 0, 5));
export const clock_runs_from_two_to_six = watch(u => within(u.min, 0, 240) && /^(0[2-5]:[0-5]\d|06:00)$/.test(u.clock));
export const facing_and_stance_agree = watch(u => ['front', 'left', 'right', 'dugout'].includes(u.face) && (!u.up || (u.face === 'front' && !u.out)));
export const voice_and_gas_are_known_states = watch(u => FATES.includes(u.voice) && ['none', 'warn', 'on', 'clear'].includes(u.gas) && within(u.known, 0, 2));
export const neighbours_are_bounded = watch(u => within(u.peers, 0, 2) && (u.mode === 'solo' ? u.net === 'solo' && u.peers === 0 : ['live', 'open', 'joining', 'offline'].includes(u.net)));
export const hud_offers_few_choices = watch(u => u.acts <= 4 && u.subs <= 2 && (u.screen !== 'play' || u.moving !== u.compass));
export const only_a_finished_watch_has_a_result = watch(u => (u.screen === 'ending' || u.screen === 'over') === !!u.result && (u.result ? within(u.score, 0, 12000) : u.score === 0 && u.hp > 0));
export const the_report_matches_the_watch = ok(u => u.screen !== 'over' || (u.final === u.score && u.paras >= 2 && u.watches >= 1 && u.best >= u.score && (u.result !== 'dawn' || u.parts >= 2)));
export const title_remembers_past_watches = ok(u => u.screen !== 'title' || (u.watches > 0) === (u.record !== ''));
export const field_book_has_eight_pages = ok(u => u.modal !== 'bookMenu' || u.fates === 8);

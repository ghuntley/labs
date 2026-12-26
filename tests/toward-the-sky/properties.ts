import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const pump_strokes_and_launch_gate_agree = always(() => {
  const u = ui.current;
  return !u.water || (u.psi >= 0 && u.psi < 100 && u.psi % 11 === 0 &&
    u.canLaunch === (u.psi >= 18) && u.green === (u.psi >= 72 && u.psi < 90));
});
export const only_one_active_pitch_at_normal_speed = always(() => {
  const u = ui.current;
  return !u.held || (u.flight && u.held === 1 && u.warp === '1×' && !['Landed', 'Chute'].includes(u.phase));
});
export const manual_flight_keeps_a_valid_forecast = always(() => {
  const u = ui.current;
  return !u.flight || (['1×', '5×', '25×'].includes(u.warp) && u.map.includes('impact') && !/NaN|Infinity/.test(u.map));
});
export const reduced_motion_blocks_flashes = always(() => !ui.current.reduced ||
  (ui.current.still && ui.current.flash === 0));
export const pad_and_pitch_fit_a_thumb = always(() => ui.current.thumbSized);

import { always } from '@antithesishq/bombadil';
import { house } from './cells.ts';

export const house_loads_without_fallback = always(() => !house.current.failed);
export const visit_has_a_room_and_consistent_light = always(() => {
  const s = house.current;
  return !s.ready || (!!s.room && !!s.level && s.label === (s.dusk ? 'Dusk' : 'Day'));
});
export const one_panel_matches_the_expanded_control = always(() => {
  const s = house.current;
  return !s.ready || (s.panels <= 1 && s.panel === s.open);
});
export const plans_match_legend_and_locate_the_visitor = always(() => {
  const s = house.current;
  return s.panel !== 'sheet' || (s.pins.length === (s.map === 'Level 1' ? 4 : 14) &&
    s.pins.join() === s.legend.join() && s.dot === (s.map === (s.level === 'Exterior' ? 'Ground floor' : s.level)));
});
export const visible_heading_is_on_the_plan = always(() => {
  const s = house.current;
  return s.panel !== 'sheet' || !s.dot || s.located;
});
export const movement_surfaces_do_not_zoom_or_select = always(() => !house.current.ready || house.current.controlsLocked);
export const every_place_has_a_preview = always(() => {
  const s = house.current;
  return s.panel !== 'picker' || (!!s.group && s.cards.length > 0 && s.cards.length === s.images);
});

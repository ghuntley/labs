import { actions, always } from '@antithesishq/bombadil';
import { house } from './cells.ts';
export * from './properties.ts';

export const visit_office_garden_and_home = actions(() => [house.current.target]);
export const tour_reaches_the_correct_floor = always(() => {
  const s = house.current;
  return !s.ready || (s.room === 'Living' && s.level === 'Ground floor') ||
    (s.room === 'Office' && s.level === 'Level 1') || (s.room === 'Garden' && s.level === 'Exterior');
});

import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const visit_event_horizon_golf = actions(() => [ui.current.entry || 'Wait']);
export const opens_in_the_clubhouse = eventually(() => ui.current.ready && ui.current.screen === 'title' && !!ui.current.clicks.playTour).within(20, 'seconds');

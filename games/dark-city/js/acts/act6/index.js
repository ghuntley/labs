// The opening of the Director's Cut. See tests/dark-city/ACTS.md.
import { scene, cut } from '../../core/dsl.js';
import opening from './opening.js';
import { play } from './reel.js';

export default {
  sets: { opening },
  dress: {},
  scenes: {
    'waking/clock': () => scene('clock', 'opening', {
      name: 'Midnight', music: 'dread', amb: 'space',
      cast: { schreber: ['schreber', 'start', { hide: true, fixed: true, mood: 'anxious', gait: 'limp' }] },
    }, [{ ...cut({ fade: 1, dur: 0 }, play), keepCam: true }]),
  },
};

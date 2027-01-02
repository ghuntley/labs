// Registers every kind of scene with the View.
import { register } from '../view.js';
import { buildSet } from '../world/sets.js';
import { WalkView } from './walkview.js';
import { DuelView } from './duelview.js';
import { ShootView } from './shootview.js';
import { SceneView } from './sceneview.js';

const stage = (S, g) => buildSet(S, g);
register('walk', WalkView, (S, g) => buildSet(S, g, g.L));
register('duel', DuelView, stage);
register('shoot', ShootView, stage);
register('scene', SceneView, stage);
export { View, createView } from '../view.js';

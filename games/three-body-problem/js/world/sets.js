import { Stage } from './stage.js';
import { INTERIORS } from './interiors.js';
import { EXTERIORS } from './exteriors.js';
import { REDCOAST } from './redcoast.js';
import { TRISOLARIS } from './trisolaris.js';
import { SPACE } from './space.js';

export const SETS = { ...INTERIORS, ...EXTERIORS, ...REDCOAST, ...TRISOLARIS, ...SPACE };
export function buildSet(scene, R = null) {
  const f = SETS[scene.set]; if (!f) throw new Error('no set ' + scene.set);
  const S = new Stage(scene.set, R); S.sceneId = scene.id; S.scene = scene;
  f(S);
  return S;
}
const cache = new Map();
export function layoutOf(scene) {
  const key = scene.key || scene.set + scene.id;
  if (!cache.has(key)) cache.set(key, buildSet(scene).L);
  return cache.get(key);
}

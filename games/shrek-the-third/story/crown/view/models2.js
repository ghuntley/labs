// Larger and chapter-specific props.
import * as THREE from '../../../vendor/three.module.min.js';
import { def, custom, glbDef, MODELS } from './models.js';
import * as A from './arch.js';
import * as Pt from './paint.js';
const PI = Math.PI;

// Galleon: deck at y = 0, bow +Z. state 0..1 fills the sails.
custom('galleon', 24, (S, d) => {
  const g = new THREE.Group();
  const mk = (only) => MODELS['c-g-' + only](S, {});
  const hull = mk('hull'), sails = mk('sails'), furled = mk('furled'); g.add(hull, sails, furled);
  const set = v => { sails.visible = v > 0.02; furled.visible = v <= 0.02; sails.scale.set(1, 0.2 + 0.8 * v, 0.3 + 0.7 * v); sails.position.y = 16 * (1 - sails.scale.y); };
  set(d.furl ? 0 : 1); g.userData.set = (v, p) => set(d.furl ? v : 1);
  g.userData.ready = Promise.all([hull, sails, furled].map(o => o.userData.ready));
  return g;
});
for (const k of ['hull', 'sails', 'furled']) glbDef('g-' + k, 24, 'galleon', null, { only: k });

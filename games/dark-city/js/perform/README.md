# perform

Body motion, contact, facial expression and speech. `js/cast/` builds the bodies; this folder moves them.

- `motion.js` and `face.js` are mixed into `Figure` (`js/cast/figure.js`). `Figure.update` calls `motion`, `apply` and `face` each frame. `face` hands its weights to `this.showFace(wOut)`.
- `anim.js` clips, `held.js` grips, `ride.js` vehicles, `moods.js` expressions, `tuning.js`.
- `createPerform(R, { cast })` in `index.js` is the per-scene driver the stage calls.
- Clips live in `assets/perform/anims.bin`, built by `tests/dark-city/perform/art/anims.py`.

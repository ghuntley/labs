# Hero heads

Each adult lead in `roster.py` has a head of their own, built from portraits of an invented adult and drawn by `js/hero.js`.

1. `sh fetch.sh fit` fetches Google GNM (Apache-2.0), the CharMorph Vitruvian donor skin (CC0) and the fitting environment into `$SL_HERO` (`/tmp/hero`).
2. Portraits go in `$SL_HERO/gen/<name>/{front,l40,r40}.jpg`. They are made with an image generator from a description of age, build, bone structure, complexion and hair. Prompts never name an actor, a character or a real person. `front.jpg` faces the camera with a relaxed closed mouth under flat light on grey; the other two turn about 40 degrees, with `front.jpg` as their only reference.
3. `sh fit.sh [name]` fits GNM to each set with GNM Head Prediction (about 3 minutes and 10 GB of memory each).
4. `python shared.py` writes the shared maps; `python build.py` writes `assets/hero/`. `python portrait.py <name>` rebakes one face and previews it in `$SL_HERO/prev`.
5. Add the person to `core/heroes.js` and run `node tests/stormlight/stamp.mjs`.

The kit's Blender output must be in `/tmp/chars` (see `../chars.py`). Close-ups: `node tests/stormlight/studio/hero.mjs OUT Kaladin,Jasnah front,tq,side,talk,blink`.

**Adults only.** Never generate portraits of children, youths or anyone of unclear age. They keep the parametric faces of the kit, and `core/heroes.js` withholds hero heads in flashbacks.

Several generic tools here (`geo.py`, `gnmhead.py`, `lids.py`, `lashes.py`, `vit.py`, `fields.py`, `portrait.py`, `fitface.py`, `sculpt.py`, `teeth.py`) are adapted from the cast build in `tests/the-matrix/cast/build`.

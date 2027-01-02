# Stage pipeline

Builds and bakes the rebuilt act sets in `games/spaceballs/assets/stage/`. Adapted from `tests/neuromancer/art/world`.

```sh
sh tests/spaceballs/stage/setup.sh            # tools into /tmp/v2
cd tests/spaceballs/stage
/tmp/v2/py/bin/python build.py vault          # -f quick bake, -n author only, temple:night for one variant
/tmp/v2/py/bin/python credits.py --prune      # refresh CREDITS.md and drop unused files
node --test stage.test.mjs
node shoot.mjs vault --q low                  # render in a browser; WEBKIT=1 for WebKit
```

- `sets/<id>.py` describes one set. `@world('id', variants=('night',))` shares geometry across lightings.
- `geo.py`, `arch.py`: modelling and set dressing. `scene.py`: lights, moving parts, live lamps (`s.real`) and runtime look (`s.look`).
- `tex.py`, `gentex*.py`, `art.py`: surfaces and pictures. Scans come from Poly Haven and ambientCG (CC0).
- `kit.py`, `lib_*.py`: shared pieces placed with `s.put`.
- `bake.cpp`, `baker.py`, `lmap.py`, `build.py`: Embree path tracing, lightmaps, export.
- `clear.mjs <set>=<chapters>` records where actors walk; the test keeps that space free.
- `sculpt.py`: distance-field sculpting for rock and worn masonry, drawn with triplanar `rock()` materials. `fur()` grows layered pelts at runtime.

# Heads

Builds the heads in `games/trainspotting/assets/cast/look/`, drawn by `games/trainspotting/js/cast/look/`.

```
bash fetch.sh                                   # Google GNM and a Python environment in /tmp/env
/tmp/env/bin/python fit.py <id>                 # only for new portraits: fits a head and keeps it in portraits/<id>/fit.npz
/tmp/env/bin/python build.py rig                # shared topology, facial movements and maps
/tmp/env/bin/python build.py renton begbie      # one person's head, and every costume that wears it
```

- `portraits/<id>/{front,left,right}.jpg` are generated photographs of invented adults under flat light.
- `people.py` says how each person is finished. `cuts.py` holds the haircuts.
- `portrait.py` projects and de-lights the photographs. `facerig.py` and `lids.py` make the facial movements.
  `groom.py` grows hair, `strands.py` brows, moustaches and stubble. `neck.py` joins a head to a body.
- Bodies are read from commit `f7932860`, so that commit must be in the clone.
- Work files go to `$LOOK_WORK` (default `/tmp/look`).

`<id>.bin` holds what every tier needs. `<id>_c.webp`, `_n.webp`, `_h.webp` and `_s.bin` are fetched on `high` and `ultra` only.

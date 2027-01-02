# Theseus interiors

```
sh tests/blindsight/core/setup.sh && sh tests/blindsight/ship/setup.sh && . /tmp/bsenv/env.sh
cd tests/blindsight/ship
python surf.py            # tiling surface layers
python atlas.py           # screens, stencils and decals
python build.py theseus -q final
```

`model.py` and `shape3.py` are the modelling kit, `parts.py`, `arch.py` and `furnish.py` the fittings and furniture, `drum.py` and the other set files the places. `world.py` writes a `bsgeo.Scene` and hands it to `tests/blindsight/light/bake.py`. Sources download from ambientCG, Poly Haven and Google Fonts into `$BS_SRC`.

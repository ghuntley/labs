# Theseus interiors

```
sh tests/blindsight/core/setup.sh && sh tests/blindsight/ship/setup.sh && . /tmp/bsenv/env.sh
cd tests/blindsight/ship
python surf.py            # tiling surface layers
python atlas.py           # screens, stencils and decals
python build.py theseus -q draft   # theseus.py sets its own sampling
python build.py tent lair pens shuttle pod -q final
node --test ship.test.mjs
```

`build.py --preview`, `-q draft`, `--only drum,fab` and `-v night` give quicker looks.

- `model.py`, `shape3.py`: modelling kit. `parts.py`, `arch.py`, `furnish.py`: fittings and furniture.
- `drum.py`, `gallery.py`, `bays.py`: the compartments. `cabins.py`: tents (`lair` is Sarasti's), pens, shuttle and pod. `marks.py`: key lights where people speak. `theseus.py`: light channels, probes and the look variants.
- `world.py` writes a `bsgeo.Scene` and hands it to `tests/blindsight/light/bake.py`.
- `photo.py` cuts the photographic layers from generated sheets `surfaces-a.jpg` … `surfaces-e.jpg` in `$SHIP_PHOTO` or `$BS_SRC/ship-photo`. Without them it reuses the shipped `surf_c.webp`.
- `shots.json`: extra inspection shots for `tests/blindsight/bench/bench.mjs --list`.

Other sources download from ambientCG, Poly Haven and Google Fonts into `$BS_SRC`.

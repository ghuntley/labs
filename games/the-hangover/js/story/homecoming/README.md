# homecoming

Chapters 18–23: `ransom`, `blackjack`, `exchange`, `found`, `race-home`, `wedding`.

This act uses the staging helpers, set builders, evidence art, snapshots and models in `../afternoon/`. See `../afternoon/README.md`.

## Places

| Place | Variants | Notes |
| --- | --- | --- |
| `casino` (shared) | `main`, `flashback` | Blackjack at the origin, craps at (-8, -4), cage to the north, entrance to the south. `flashback` leaves the craps table free and gathers a crowd around it. `g.cue('watch', true)` adds a red light over the main table. |
| `lakebed` (shared) | `dawn`, `day` | Big Rock at (-60, -90). The middle (x -12..65, z -45..45) stays clear. A fence runs along x -15 and power poles along x -27. `g.cue('headlights', pos)` flashes a pair of lamps. |
| `hom-crash` | | Night intersection. |
| `hom-garden` | `vows`, `party` | Ceremony aisle along x 0 to the floral arch at z -7.6; open-air reception around (30, 4), with a stone garden house (`LOGGIA`) west of it. `seatAt(side, row, i)` in `places.js` gives each ceremony chair. Two great drapes stand across a cross aisle at z 6.6. `g.cue('guests', 'cheer' \| [x, z] \| null)` makes the guests cheer, stare at a spot or carry on. |
| `hom-study` | | Sid's study. |
| `hom-patio` | | The terrace at blue hour, looking north over the garden to the city. |

`view/common.js` holds pieces shared by these sets: `swag`, `tiedDrape`, `greatDrape`, `festoon`, `hedge`, `frenchWindow`, `houseFront`. `view/grove.js` loads the planting, flowers, drapes and furniture shared by the garden and the patio.

The casino, lakebed, garden and patio load their own model packs and textures from `assets/homecoming/`. `*-plain.js` builds a cheap stand-in on `min`.

`g.carry.jadeDate` is set in `found`.

## Rebuilding

```
blender -b --python tests/the-hangover/homecoming/build_kit.py
python3 tests/the-hangover/homecoming/<set>_art.py [parts]   # casino, lakebed, garden
blender -b --python tests/the-hangover/homecoming/<set>_models.py
python3 tests/the-hangover/afternoon/credits.py
```

Snapshots, branch tests and staging checks run from `tests/the-hangover/afternoon/`.

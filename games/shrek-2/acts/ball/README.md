# Act 3: chapters 20–29

From the Poison Apple to the after-party. One file per chapter; dialogue in `lines/`.

| Chapter | What happens |
| --- | --- |
| `eavesdrop` | Sulk at the bar, slip out, overhear the plot, flee on horseback |
| `red-carpet` | Host the arrivals, scatter crumbs, carry Sleeping Beauty inside |
| `knights` | The friends on the couch, the televised chase and arrest, the rewind |
| `tea` | Harold prepares the laced tea and swaps the cups |
| `jailbreak` | Infiltrate the island prison and free the prisoners |
| `mongo` | Bake a giant and stomp through the city |
| `siege` | Storm the castle, intercut with the dance |
| `showdown` | Fight the Fairy Godmother for the wand |
| `midnight` | The frog king and Fiona's choice |
| `fiesta` | The dance party and Dragon's return |

## Code

- `lib/kit.js`: staging helpers (dialogue with camera angles, banter queues, crowds, ropes, the courtyard rig).
- `lib/games.js`: bespoke minigames. Each has a bot, works by touch and eventually carries an idle player through.
- `lib/tuning.js`: feel values for those minigames. `lib/ui.js` draws their cues. `lib/giant.js` drives Mongo.
- `lib/models.js`: loose props, registered as `bal_<id>`.

## Stages

Layouts are described at the top of each file in `stages/`. North is −Z.

| Stage | Props |
| --- | --- |
| `bal-court` | `rig.data`: `mood` (`ball` `show` `party` `after`), `show` 0..1, `clock` (minutes to midnight), `pulse`, `spot` (a point). `doors` 0..1 |
| `bal-moat` | `bridge` 0 raised … 1 lowered, `vat` 0..1 tipped, `winchwheel` angle, `cat0..3` 0..1 fired |
| `bal-isle` | `hatch` |
| `bal-cell` | `grate`, `chains` 0..1 dropped, `lockbox` 0..1 |
| `bal-bakery` | `door`, `dough` (level; `data.tint`, `data.swirl`), `spoon` (yaw), `tray` (0.5 dough, then gumdrops), `oven` (doors; `data.heat`, `data.pump`) |
| `bal-tower` | `door` |
| `bal-road` | `ROAD` is the riding path; `MURK` is the lighting inside the wood |

The bakery's hall is larger than its exterior. The view shows the hall once `g.light(...INSIDE)` is set and the mill outside otherwise.

## View

`view/base.js` loads the baked models and binds lamps, foliage and props. `view/props.js` serves `assets/ball/props.glb`; `view/live.js` holds crowds, ropes and procedural props.
`view/paving.js` lays out the courtyard floor per pixel; `view/wash.js` shapes a set's key light and lamp washes with one small map; `view/fire.js` draws live flames and embers.
Prop `data`: `teacup` `{ fill, laced, coffee }`, `coach` `{ gold }`, `nose` `{ len }`, `blanket` `{ pull }`, `gumdrop` `{ color, spin }`, `fireball` and `heartcloud` `{ color }`.

## Building and checking

```
sh tests/shrek-2/ball/build.sh [court moat isle cell bakery tower road props]   # needs Blender, numpy, Pillow
node --test tests/shrek-2/ball/ball.test.mjs
node tests/shrek-2/ball/look.mjs bal-court "a:0,6,14,0,9,-30,60"
node tests/shrek-2/ball/survey.mjs siege --at 3,12
```

`kit.py` batches geometry per material over the gfx Blender pipeline; `parts.py` has architecture, furniture and foliage; `dress.py` has finer trees, planting and banquet dressing; `masonry.py` lays individual hewn blocks; `craft.py` has rustic props; `paint.py` and `paint2.py` paint textures. `pack.mjs` stores UVs quantised with their range in primitive extras, so load these files through `view/base.js`.

# betrayal: act 3

Chapters `back-in`, `oracle`, `ambush`, `walls` and `unplugged` (film 4028–5488 s, 47 beats).

## Layout

| File | Contents |
| --- | --- |
| `index.js` | Registry of sets, chapters and shared models. |
| `<chapter>.js`, `lines/<chapter>.js` | Beats and dialogue. |
| `lib.js` | Staging helpers: costumes, cutscenes, exploration, the ship's deck, last-stand fights. |
| `director.js` | Camera placement that avoids walls, bystanders and shared-set clutter; reframing for narrow screens. |
| `play.js` | Bespoke mechanics built on `g.activity`. |
| `draw.js` | Their 2D overlays. Words go in the edge docks of `core/layout.js`. |
| `tuning.js` | Feel and difficulty values. |
| `sets/` | Pure set data. `plan.js` turns one description into colliders and the layout the builder reads. |
| `view/` | Browser-only rendering: one shared set view, props, the cat, the spoon, the plaster wall, per-shot character lights. |
| `clutter.js` | Generated occupancy grid of `neb-core`. |

## Sets

`btr-alley`, `btr-drive`, `btr-tenement`, `btr-oracle` (variant `dim`), `btr-stairs` (`dark`), `btr-eighth`, `btr-walls`, `btr-streets` (`chase`), `btr-tvshop`. The shared `neb-core` and `lafayette` (`day`, `bricked`) are also used. Every set view returns `cache: true`.

## Shared models

- `btr-cat`: animated black cat. `prop.state` or `data.state`: 0 idle, 1 walk, 2 shiver. Each walk starts on the same step.
- `btr-sedan`: the crew's black 1960s sedan.
- `btr-kit`: any prop in `view/models.js` `KINDS`, chosen by `data.kind` (for example `rotary`, `deskphone`, `guncase`, `arcrifle`, `cruiser`).

## Extensions read by the views

- `actor.data.torch` draws a flashlight beam; `data.sweep`, `data.pitch` and `data.alert` steer and tint it.
- `actor.data.wear = 'btr-headset'` adds an operator's headset in shared sets.
- `g.carry` keeps `btrMemories`, `btrAnswer`, `btrSpoon`, `btrHand` and `btr_<secret>` flags. Nothing later depends on them.

## Devices

Every mechanic works with keys, mouse, pad and touch. Cursors are stored in the frame of a 16:9 view and limited to what is visible, so targets stay reachable in portrait. `shot`, `drift` and `aim` accept `tall` (overrides for narrow screens) and `fit` (a width in metres or a list of subjects to keep in frame).

## Tools

```
sh tests/the-matrix/betrayal/build/build.sh [set ...]      # rebuild models and textures in Blender
node tests/the-matrix/betrayal/trace.mjs <chapter>         # autoplay with timing, unsaid lines, teleports
node tests/the-matrix/betrayal/shots.mjs list.json out/    # batch captures
node tests/the-matrix/betrayal/clutter.mjs neb-core        # regenerate clutter.js
node --test tests/the-matrix/betrayal/play.test.mjs        # touch play and overlay placement
node tests/the-matrix/betrayal/touch.mjs [--size 844x390]  # the same mechanics in a real browser
```

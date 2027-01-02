# betrayal: act 3

Chapters `back-in`, `oracle`, `ambush`, `walls` and `unplugged` (film 4028–5488 s, 47 beats).

## Layout

| File | Contents |
| --- | --- |
| `index.js` | Registry of sets, chapters and shared models. |
| `<chapter>.js`, `lines/<chapter>.js` | Beats and dialogue. |
| `lib.js` | Staging helpers: costumes, cutscenes, exploration, the ship's deck, last-stand fights, a pack running behind a leader. |
| `director.js` | Camera placement that avoids walls, bystanders and shared-set clutter; reframing for narrow screens. `cover` composes a shot from a lens, a shot size and a place in the frame. |
| `play.js` | Bespoke mechanics built on `g.activity`. |
| `draw.js` | Their 2D overlays. Words go in the edge docks of `core/layout.js`. |
| `tuning.js` | Feel and difficulty values. |
| `sets/` | Pure set data. `plan.js` turns one description into colliders and the layout the builder reads. |
| `view/` | Browser-only rendering: one shared set view, props, the skinned cat, the spoon and its live reflection, the plaster wall, hands fitted around the pipework they hold, per-shot character lights. |
| `areas/`, `view/areas/` | One module per area (`city`, `home`, `hotel`, `cavity`, `shop`): pure data, and the prop builders and staging of its sets. |
| `clutter.js` | Generated occupancy grid of `neb-core`. |

## Sets

`btr-alley`, `btr-drive`, `btr-tenement`, `btr-oracle` (variant `dim`), `btr-stairs` (`dark`), `btr-eighth`, `btr-walls`, `btr-streets` (`chase`), `btr-tvshop`. The shared `neb-core` and `lafayette` (`day`, `bricked`) are also used. Every set view returns `cache: true`. Models, materials and textures unused for a chapter or two are released (`trim` in `view/core.js`), also after the act has ended, through `assets.onTrim`. Baked occlusion travels in vertex alpha and is folded in at a strength that suits the renderer and tier.

## Surfaces and dressing

- `view/surface.js` describes each texture: its maps, its relief depth for parallax occlusion mapping (`userData.pom`) and its finish (`userData.finish`). `view/core.js` binds them. Each texture in `assets/betrayal/tex/` has `<name>.webp` (colour), `<name>_n.webp` (normal, with height in blue where `RELIEF` lists it) and `<name>_o.webp` (occlusion, roughness, metalness). Keep `RELIEF` and `FINISH2` in step with `build/textures.py`. `texCap` holds maps smaller on phones and `low`.
- `build/detail.py` runs after each set is assembled. It turns on automatic chamfers near the play area and adds weathering decals from the `marks` atlas, clutter kept clear of anchors and props, and trim. Small dressing sits in the `fine1` and `fine2` groups; phones and `low` draw only the first, `min` neither.
- An area's own surfaces carry their description in the model (`surf` in `build/mats.py`). Geometry under `<node>__hi` is drawn on desktop `high` and `ultra`, `<node>__lo` everywhere else.
- `dressing` in `areas/*.js` adjusts the shared automatic dressing (`env.dress`): areas kept clear for scripted moments and things that don't belong in a set. `mood` there is laid over shared sets.
- `view/shafts.js` draws the secondary light shafts listed in `areas/*.js` near the camera, up to a cap per tier.
- `view/damp.js` adds grime and running water to the wet wall and its climbers, dust in the cavity and the spray of a burst pipe.
- `wreck.js` collects cosmetic damage around a fight on a random stream of its own. `view/wreck.js` draws it: craters and scatters of bullet strikes seated on the drawn wall, splinters left standing, and chips that fall and stay.
- `view/batch.js` merges the signs and glows of each passing street block in `btr-drive`.

## Light

`view/rig.js` lights whoever a cinematic shot looks at with a key well off the lens axis and a rim from behind, holds the room's lamps off characters meanwhile, and gives a second face well in front of or behind the subject a key of its own. Strengths are in exposed units, so one value reads alike in every set. A beat adjusts it with `g.btr.light`, a single shot with `lit(g, {...})` after the cut, and `g.btr.rig` scales or disables it. Lights tagged `zone` in `btr-walls`, `btr-stairs` and `btr-oracle`, and the lamps of `btr-eighth`, burn only around the camera, which keeps the renderer's light grid from cutting their reach. `chars` on a layout light sets the share of it that reaches characters.

## Shared models

- `btr-cat`: animated black cat with a coat of fur shells and planted feet. `prop.state` or `data.state`: 0 idle, 1 walk, 2 shiver. Each walk starts on the same step.
- `btr-sedan`: the crew's black 1960s sedan.
- `btr-kit`: any prop in `kinds` of an area module, chosen by `data.kind` (for example `rotary`, `deskphone`, `guncase`, `arcrifle`, `cruiser`).

## Dialogue

Lines started over play are heard out: `say`, `talk` and the end of every beat wait for the current line (`heard` in `director.js`). Await `heard(g)` before a cut that follows a quick player action.

## Extensions read by the views

- `clearOf(g, ...actors)` keeps actors out of the current shot, for clean singles.
- `actor.data.torch` draws a flashlight beam; `data.sweep`, `data.pitch` and `data.alert` steer and tint it.
- `actor.data.wear = 'btr-headset'` adds an operator's headset in shared sets.
- `actor.data.grime` (0..1) soils an actor in `btr-walls`. The plaster prop's `data.spray` runs the burst pipes, `data.burst` hangs shards behind Smith, `data.hold` closes one actor's hands on another's throat, and `data.shadows` opens the lath in front of troopers standing beyond it.
- The spoon prop's `data.stage` composes it in front of the lens for one camera cut; see `view/spoon.js`.
- `g.carry` keeps `btrMemories`, `btrAnswer`, `btrSpoon`, `btrHand` and `btr_<secret>` flags. Nothing later depends on them.

## Devices

Every mechanic works with keys, mouse, pad and touch. Cursors are stored in the frame of a 16:9 view and limited to what is visible, so targets stay reachable in portrait. `shot`, `drift` and `aim` accept `tall` (overrides for narrow screens) and `fit` (a width in metres or a list of subjects to keep in frame). `mark` places an actor at a chosen point across the frame. Each mechanic names its own touch buttons through `labels`.

## Tools

```
sh tests/the-matrix/betrayal/build/build.sh [area|set ...] # rebuild models and textures in Blender
node tests/the-matrix/betrayal/lab/lab.mjs                 # a browser kept open for look development
node tests/the-matrix/betrayal/trace.mjs <chapter>         # autoplay with timing, unsaid lines, teleports
node tests/the-matrix/betrayal/shots.mjs list.json out/    # batch captures
node tests/the-matrix/betrayal/clutter.mjs neb-core        # regenerate clutter.js
node --test tests/the-matrix/betrayal/play.test.mjs        # touch play, overlays, lines heard out, fight balance
node --test tests/the-matrix/betrayal/surface.test.mjs     # maps, relief, finish, shafts and dressing limits
node tests/the-matrix/betrayal/touch.mjs [--size 844x390]  # the same mechanics in a real browser
node tests/the-matrix/betrayal/live.mjs <chapter> [--mouse] # whole chapter by keyboard and mouse
node tests/the-matrix/betrayal/cache.mjs [--webkit]        # set caches load, expire and reload
```

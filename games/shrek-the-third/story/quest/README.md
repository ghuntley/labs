# quest: the road and the finale

Twelve chapters from Worcestershire Academy to Artie's coronation, with their sets, staging and mechanics.

```
index.js        set table, lazy chapter loaders, the `q` prop factory
<chapter>.js    one file per chapter (pure simulation)
lines/          dialogue, compiled from tests/shrek-the-third/quest/dialogue/*.txt
play/           staging helpers and custom mechanics (pure simulation)
sets/           <name>.js layout and collision, <name>.view.js visuals
kit/            modelling, painting, vegetation and light effects for the views
```

## Sets

| Set | Place | Variants | Moving props (`state` 0..1) |
| --- | --- | --- | --- |
| `q-academy` | Gate, courtyard and jousting field | | `drawbridge` (1 = raised) |
| `q-school` | Locker corridor and gym | | `lockerdoor`, `gymdoor` |
| `ship` | Royal cog, shared with crown | `night dawn dusk storm harbour docked` | `wheel` (radians) |
| `q-wilds` | Cove, trail and Merlin's camp | `beach night morning` | `hutdoor` |
| `q-cave` | Inside Merlin's hill | | |
| `q-orchard` | Apple tree and lane to Far Far Away | | |
| `q-backstage` | Prop store, dressing room, under the stage | | `door` |
| `q-prison` | Princesses' cell and Shrek's cell | | `celldoor`, `wall1`, `wall2` |
| `q-gardens` | Castle grounds, zoo, roof and avenue | `dusk` | `gate`, `gate2`, `cagedoor` |
| `q-theatre` | Courtyard theatre | `rehearsal premiere` | `curtain`, `trap`, `clam`, `swampdoor`, `tower` (1 = toppled) |

`ship` keeps its published marks and deck. `wheel.data = { off, dx, dy, tilt, gone }` lifts the wheel off its post. The `night` variant lays bedrolls on the bunk marks.

Chapters drive set dressing through `ctl(g, {...})`, which lives for one beat:

- `ship`: `roll`, `heave`, `head`, `x`, `z` move the outside world; `reef` shows the sea stacks.
- `q-academy`: `yard`, `fans` (crowd anims), `empty`. `q-school`: `crowd`.
- `q-wilds`: `fire`, `fireCol`, `lamp`, `vis` (smoke shape: `waffle pram unicorn nest bird chick crown heart star spiral`…), `form`, `visAt`, `visFrom`, `visSize`, `visCol`, `vortex`, `vortexAt`.
- `q-theatre`: `crowd`, `horde`, `empty`, `spot`, `spot2`, `gallery` (actor id or point, plus `<key>Col`), `snapSpot`, `wash`, `dim`, `flares`, `shade`, `petals`.

## Staging: `play/lib.js`

```js
import * as Q from './play/lib.js';
await Q.scene(g, async () => {
  Q.arrange(g, { shrek: 'beach', artie: 'beach2' });
  await Q.talk(g, 'beach', { 1: 'close', 2: ['ots', -1], 3: { cam: 'low', anim: 'point', react: [[donkey, 'gasp', 'surprise']] } });
});
```

- `talk(g, lines, dir, o)` directs a conversation line by line. Each entry takes `cam`, `on`, `from`, `to`, `side`, `angle`, `zoom`, `front`, `shot: [pos, look, o]`, `all`, `anim`, `face`, `turn`, `react`, `pre`, `with`, `post`, `wait`. `frame()` swings round anyone in the way and stays on the face side, allowing for turns still under way.
- `shot(g, pos, look, o)` backs off in portrait (`tall`), keeps a second subject in view there (`also`) and lifts play shots above the thumbs (`lift`).
- `chat`, `over`, `drip`, `dripEvery` queue lines over play. `scene` waits for them first.
- `win(g, n)` plays an `askN`/`yesN`/`noN` round and retries after a poor answer. `persuade` chains rounds; `pick` and `gentle` cover other choices.
- `swapped(g, 'donkey', at)` and `swapHero` put Donkey's mind in the cat's body (and the reverse). The actor id stays with the mind.
- `become` hands over control. `tryQte` and `mustQte` hold control while a prompt is up.
- `thing(g, 'name' | 'file/model', at, { v, data: { s, off, rot, spin, bob } })` adds a prop. `rope`, `marker`, `smashables`, `trail`, `gatherAll`, `lob`, `carryProp`, `extra` build on it.
- `flourish` and `display` use newer effects when the effects library has them.

`play/stage.js` adds the finale's machinery: shackles, gates, curtains, spotlights, scenery flats, cherubs, the dragon and named groups.

## Mechanics: `play/games.js`, `play/show.js`

Each resolves to `{ won, score }` like `g.game` and never blocks the story. Common options: `text`, `label`, `hint`, `good`, `bad`, `sfx`, `quiet`, `onStep(g, i, ok, s)`, `onTick(g, s, dt)`. Tuning is in `play/tune.js`; overlays in `play/draw.js`.

| Call | Play |
| --- | --- |
| `timing` | Stop a sweeping marker in the zone |
| `charge` | Hold to build power, release in the zone |
| `trace` | Follow a drifting wisp |
| `hushGame` | Stop whoever is about to blab |
| `carry` | Walk on while a load wriggles |
| `crank` | Rock left and right, or tap |
| `dodge` | Sidestep telegraphed hazards across lanes |
| `scan` | Look around and pick things out |
| `swing` | Pump a rope swing and let go |
| `helm` | Steer the ship through a channel |
| `sustain` | Keep a gauge in a band by tapping |
| `rain` | Telegraphed hazards during free play (returns `stop`) |
| `spotlight` | Hold a follow spot on each target |
| `parade` | Gallop on the spot, slashing and leaping scenery |
| `hops` | Leap between swaying platforms |
| `sway` | Hold the attention of several groups |

## Kit

`Geo` (`kit/geo.js`) gathers bevelled, vertex-coloured geometry for the shared batched material `R.kit`, with edge data for silhouette carving and wear and baked occlusion. `Scene` (`kit/scene.js`) is the frame every view uses. `arch.js`, `props.js` and `things.js` hold building pieces and props, `paint.js` and `art.js` painted surfaces, `land.js` terrain and backdrops, `glow.js` flames, motes and smoke visions. `flora.js` uses the shared `world` trees and grass when present and its own otherwise; Merlin's umbrella trees are always its own.

Close-up work has its own layer on top of that:

- `kit/hero.js` loads packs of models with unique baked PBR textures (`heroes(S, pack)`, then `put`, `object` or `inst`) and high-resolution scanned surfaces (`surface`, `clad`). A prop named `file/model` or carrying `data.hero` uses the hero model of that name. Weaker devices get lighter meshes and smaller textures.
- `kit/light.js` shapes light inside one set. `rig(S, { key, body })` adds GLSL to every surface of the set that scales the key light (`qKey`) and ambient (`qAmb`) and adds light of its own (`qAdd`), at no cost in light slots.
- `kit/woods.js` builds ground from blended scans, fractured rock and trees crowned with scanned leaves. `kit/cards.js` holds painted scenery, `kit/craft.js` hewn timber and arcades, `kit/mass.js` distant crowds.

The batched material holds a limited number of textures. `kit/slots.js` lends the plainest and least used surfaces a close neighbour or an untextured finish in their own colour when a set needs more. `prepare()` in `kit/scene.js` starts a fresh round of slots for every set, using `R.kit.trim` or, until that exists, `kitTrim` from `gfx/materials.js`.

## Tools

```
node --test tests/shrek-the-third/quest/quest.test.mjs
S3_ONLY=quest S3_STRICT=1 node --test tests/shrek-the-third/contract.test.mjs
node tests/shrek-the-third/tools/play.mjs quest --diff 2
node tests/shrek-the-third/quest/live.mjs   # real keys, mouse and touch in a browser
node tests/shrek-the-third/quest/review.mjs ch pirates --lines 2 --sheet
node tests/shrek-the-third/quest/review.mjs set q-theatre --variant rehearsal --sheet
node tests/shrek-the-third/quest/review.mjs model hero/raid piano,cannon
node tests/shrek-the-third/quest/cost.mjs q-wilds --q low
node tests/shrek-the-third/quest/compile.mjs
```

Rebuild the models in `assets/quest/`:

```
npm i --prefix /tmp/tools @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
blender -b --python tests/shrek-the-third/quest/build/ship.py    # or academy, stage
```

Hero packs, surfaces and foliage in `assets/quest/hero/` download their CC0 sources to `$Q_CACHE` (`/tmp/qcache`) and keep bakes in `$Q_WORK` (`/tmp/qwork`):

```
pip install --target /tmp/py numpy scipy pillow
blender -b --python tests/shrek-the-third/quest/build/hero_wilds.py -- camp    # or hero_stage.py
PYTHONPATH=/tmp/py python3 tests/shrek-the-third/quest/build/skin.py camp      # repaint without baking again
PYTHONPATH=/tmp/py python3 tests/shrek-the-third/quest/build/surf.py
PYTHONPATH=/tmp/py python3 tests/shrek-the-third/quest/build/leaves.py
```

# cast

Every body on screen: 45 characters in 72 costumes, built from 74 bodies, and 55 things to hold.
Scenes use the usual calls on actors. View code reaches a body through `V.body(actor)`.

```js
const a = g.spawn('starr', 'starr:guard', 'door', { held: 'rifle' });
a.wear('prince');                       // change costume in place
a.set('hatless', 1);                    // state channels, below
a.tween({ visor: 1 }, 0.3);
a.effect('gold', 1);                    // body effects, below
g.item('medallion', at, { scale: 1.5 }); // a held thing lying loose in the world
```

List the cast a chapter needs in its `cast` array so bodies load before the first scene. A body that was not listed loads when first spawned.

## Costumes

| id | costumes |
|---|---|
| `starr` | leather jacket, `guard` (black armour), `prince` (white wedding uniform), `stunt` |
| `barf` | khaki jumpsuit, `guard`, `tux`, `stunt` |
| `vespa` | white gown, `jacket` (Starr's jacket over it), `night`, `stunt` |
| `dot` | gold robot, `stunt` |
| `helmet` | black armour and cape, `desert` (khaki and a pith helmet) |
| `sandurz` | uniform, `desert` (goggles and scarf) |
| `skroob` | suit, `robe`, `cap` (uniform and peaked cap) |
| `yogurt` | robe, `spirit` (golden and translucent) |
| `roland` | crown and ermine, `robe` (uncrowned dressing gown) |
| `trooper` | black armour (also `black`), `crew` (white), `desert`, `undies` |
| `trooper2` | heavy guard, `undies` |
| `officer` | officer, `corporal` |
| `dink` | copper robe, `chief` |
| `ape`, `guest`, `guestf`, `extra` | default and `b` |

- `stunt` costumes are plainly the wrong people in borrowed clothes.
- Troopers, Dinks, guests and extras vary in face, colour and height by the actor's `seed`.
- `guest` and `guestf` are courtiers. In the `diner` set they appear as road-worn customers.
- `extra` is the stunt double other live players appear as, in one of five colours.
- An unknown id falls back to `extra`.

## State (`actor.st`)

| channel | bodies | effect |
|---|---|---|
| `visor` 0..1 | helmet, gunner | 0 down, 1 up. The desert helmet has an open face. |
| `backwards` | any | Head turned round. |
| `wag` 0..1 | barf, alien | Tail wags. |
| `ears` -1..1 | barf, bear | Ears perk up or droop. |
| `flat` | any | Left foot pressed flat. Walking becomes hopping. |
| `singed` | vespa (frizz), any (scorch) | Scorched, frizzed hair. |
| `sleep`, `alarm`, `scan` | dot | Blue sleep lamp and a bowed head, red siren and strobing display, green sweeping scan. |
| `hatless` | anyone in a hat, helmet or crown | Headwear off. Barf's ears spring out. |
| `tongue` 0..1 | barf, helmet, skroob | Tongue out. A closed visor opens for it. |
| `glow` 0..1 | any | Lights a held ring, or rims the body. Green for Helmet, gold otherwise. |
| `blade` 0..1 | held `saber`, `saberGold` | Length of the blade. Defaults to 1. |
| `squash` 0..1 | any | Comic squash. |
| `carry` | any | Arms full while idle. |

## Effects (`actor.fx`)

`holo`, `ghost`, `gold` (translucent spirit), `dissolve` 0..1 (burns away from the feet up), `flash`, `soot`, `frozen` (frost and a held pose), `chrome`, `tint` (a colour).

## Held things

All of `HELD`, plus `mallet` and `spoon`. Some loops and actions supply their own when the hands are empty: `drink` a mug, `phone`, `binoculars`, `read` a book, `comb` a minicomb, `play` two dolls, `drums` mallets, `eat` a spoon, `spray` a can of foam.

- `saber` (green), `saberGold`, `torch`, `lantern` and a glowing `ring` light their surroundings.
- The alien wears a `hat` given to either hand.
- Things shrink with small bodies and with `o.scale`.

## Body API

```js
import { preload, create, heldProp } from '../cast/index.js';
await preload(['starr', 'vespa:night'], V);
const b = create(actor, V);          // null until loaded
b.root; b.height;                    // Object3D, metres
b.bone('head');                      // hips spine chest chest2 neck head, clav ua fa hand fing fing2 th sh ft toe + L/R
b.socket('muzzle').add(glow);        // handR handL head top eyes mouth chest back belt; muzzle tip grip2 fx on what is held
b.worldOf('handR', v3);
b.setFace('smile', 1);               // overwritten each frame by the animator
b.hit(1);                            // flash and flinch
b.wear('guard');                     // false when another body is needed
heldProp('mug');                     // loose Object3D, centred on its origin
```

`tail` is a socket on tailed bodies and `medal` on Starr. `g.spawn(id, cast, at, { body: 'crew2' })` picks a body file directly.

## Principal heads

Starr and Vespa wear a separate head in every costume but `stunt`: photographic skin, wet eyes, lashes, teeth, 45 facial shapes and groomed hair. `head.js` loads it with the body and leaves the body's own head out. `?heads=0` shows the old heads. On `min` the old heads stay.

For each costume a clean surface carries the neck from the head down under the clothes (`head/yoke.py`). Head and body share one way of lighting skin (`skin.js`). Hair is stored as the centre lines of about 1,300 locks (`<name>_hair.bin`); `hair.js` spreads them into ribbons and loose strands when the head loads, fewer on `medium` and `low`.

## Cost

A principal head adds two to four draw calls and about 30k to 50k triangles up close, and a third of that beyond 9 m. Each body is one or two draw calls and has a coarser mesh that takes over beyond 16 m, or 7 m for extras. Fur shells draw within 9 m. On `low` and `min`, extras drop facial shapes and normal maps. Tuning is in `tune.js`.

## Building

```sh
sh tests/spaceballs/cast/fetch_cast.sh /tmp/c                    # avatars and hair, extracted in Blender
CAST_CACHE=/tmp/c python3 tests/spaceballs/cast/build.py [name*] # bodies
python3 tests/spaceballs/cast/build_props.py
python3 tests/spaceballs/cast/weave.py
sh tests/spaceballs/cast/head/fetch.sh /tmp/c                    # GNM and Vitruvian for the principal heads
python tests/spaceballs/cast/head/build.py [kit|name]            # see fetch.sh for the environment
python tests/spaceballs/cast/head/build.py hair name             # only the hair
node --test tests/spaceballs/cast/*.test.mjs
node tests/spaceballs/cast/review.mjs turn starr,barf --out /tmp/r.jpg   # also face, line, sheet, moods, shapes, strip, loops, acts, props, jobs
```

The scripts need numpy, scipy, pillow, numba, scikit-image, xatlas and fast-simplification. `leads.py`, `costumes.py`, `folk.py` and `beasts.py` describe the characters. `garb.py` and `wardrobe.py` tailor clothes, `creature.py` builds bodies and faces from scratch. `roster.js` maps ids to bodies. `head/people.py` describes the principal heads and `headkit.js` says which bodies wear them. A head is fitted to its bodies, so rebuild it after rebuilding one of them.

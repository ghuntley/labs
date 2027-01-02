# beasts: fairy-tale friends, creatures and hand props

`createBeasts(R)` provides every `CHARACTERS` entry owned by `beasts` and every id in `HAND_PROPS`.

```js
const beasts = await createBeasts(R);
await beasts.preload(['gingy', 'dragon']);
const fig = beasts.create('pig:dieter', { seed: 3 });                  // synchronous; meshes arrive later on a miss
const wand = beasts.prop('wand', { char: 'gingy', height: 0.32, socket: 'hand_r' });
```

`beasts.has(ref)`, `beasts.looks()`, `beasts.ready()`, `beasts.trim()`, `beasts.lib.stats()`.

## Figures

The runtime is a copy of the cast runtime, so faces, visemes, gaze, effects, secondary motion and level of detail behave as described in `cast/README.md`. `fig.body` and the sockets follow the same rules. Every `BODY_FX` works; `nose` stretches the puppet's nose.

| Character | Rig | Notes |
| --- | --- | --- |
| gingy, mongo | biped | Icing faces carry the full set of expressions. `mongo:foam` wears milk froth; `mongo:armless` keeps it. Shoulder seats are near (±3.7, 15.5, 0.8). |
| pinocchio | biped | `puppet` and `real`. The nose starts near (0, 0.72, 0.12). |
| pig, mouse, wolf, treant | biped | Pigs share one body under three hats. |
| horse, puppy | quad | Horses share one body in four coats, with harness or barding. `saddle` at 1.4 m (1.5 m in barding). |
| dragon, dronkey, frog, dove, mermaid | custom | Animate themselves. |

## Custom rigs

`fig.animate(dt, actor, ctx)` in `anim/index.js` reads the actor and drives bones, face and mouth.

- Locomotion follows `actor.speed` or actual movement of the root. Riders (`actor.mount`) stay seated.
- Flight when `mode === 'fly'` or the pose is `fly` or `hover`. A flier that enters `fixed` keeps flying, so scripted slides stay airborne. Dronkeys and doves also fly whenever they are moved in `fixed`.
- Vertical movement in `fixed` (a `g.arc`) counts as a jump.
- Speech from `actor.mouth` and `actor.line.viseme`, expression from `actor.face`, gaze from `actor.gaze` or whoever is speaking nearby.
- Every name in `MOVES` maps to one of about thirty shared reactions (`anim/moves.js`). Unknown names get a small nod.
- Sockets: `mouth head hand_l hand_r back saddle`. Bones always include `hips head eye_l eye_r`.

| Creature | Behaviour |
| --- | --- |
| dragon | Eyes at (0, 4.05, 6.75) on the ground. Wings half open at rest, about 24 m span in flight. Watches the player. |
| dronkey | One of six coats chosen by `seed`. Opens its mouth for a puff of fire when `actor.data.got` turns true. |
| frog | Hops every 0.5 s, croaks now and then, dances, flips. |
| dove | Swaps folded wings for spread ones in flight. Carries props in its feet. Face is limited to beak and lids. |
| mermaid | Sits with her tail forward. Lies back and flails while moved. |

Timing lives in `MOVE` in `runtime/tuning.js`.

## Hand props

`prop(id, { char, look, height, socket })`; the second argument is optional. Origin at the grip.

- Long props (`LONG` in `props.js`) run along +Z with the edge toward −Y. `broom` and `cane` point their tips toward −Z.
- All others have +Y up and +Z forward. Handles face −Z, hanging things hang below the origin, readable faces look toward −Z.
- Scale follows the holder's height. In the `mouth` socket, and for quadrupeds, props lie crosswise. `hat`, `crown` and `glasses` sit on the `head` socket.
- Charming gets a royal sword and Harold a toy axe.
- `obj.userData`: `prop`, `scale`, `long`, `length` in metres, and `tip` (an Object3D) on wands, torches and other props with a working end.

## Rendering

The cast uber shader with added classes for cookie, icing, sugar, wood, bark, scales, wing membrane, wicker, foam, leaves, food, paint and wet skin. Baked colour, normal, roughness and occlusion maps; per-class detail; subsurface scattering and transmission; fur shells; alpha-cut hair and leaf cards. `coat` and `coat2` in a look recolour masked areas.

## Building

```
python3 tests/shrek-2/beasts/build.py [name[:look] ...]     # or `props`
node --test tests/shrek-2/beasts/beasts.test.mjs
node tests/shrek-2/beasts/soak.mjs [chapter ...]
node tests/shrek-2/beasts/shoot.mjs dragon /tmp/d.jpg --views "full:30,full:60:::fly,face:20:smile"
```

Characters are in `tests/shrek-2/beasts/chars/`, props in `props.py`.

# folk: supporting characters and crowds

`createFolk(R)` implements the Figure interface from `app/standin.js` for every `CHARACTERS` entry owned by `folk`, and `crowd()`.

```js
const folk = await createFolk(R);
await folk.preload(['guard', 'townswoman:gala']);
const fig = folk.create('townswoman:gala', { seed: 3 });   // synchronous; meshes arrive later on a miss
const crowd = folk.crowd(80, { kind: 'gala', area: [-10, -4, 10, 4], y: 0, mood: 'cheer', face: [0, 0, 8] });
```

`folk.has(ref)`, `folk.looks()`, `folk.variants(ref)`, `folk.ready()`, `folk.trim()`, `folk.lib.stats()` (draws and triangles per LOD).
An unknown look falls back to the character's default look. A look whose files fail to load shows the stand-in.

## How figures are made

Five shared bodies (`man woman stout dwarf small`) each have one skeleton and cranium. Heads, hair, hats and outfits are interchangeable parts stored in packs under `assets/folk/`. `looks.js` is generated and describes them; `recipes.js` says who wears what.

- `seed` (a number or a string) picks the combination of parts, complexion, hair, eye colour, clothing colours and resting expression. The same seed always gives the same person, and consecutive seeds differ.
- Each look keeps a handful of part combinations so assembled geometry is shared. Colours are applied per figure in the shader.
- Figures are scaled to the height in `CHARACTERS` through the skeleton, so `root.scale` stays free.
- `create(ref, { variant, dye })` forces a combination or overrides colours (`{ skin, hair, a, b, c }`). `fig.variant` and `fig.dye` report what was chosen.

To add or restyle a look, edit `recipes.js`:

| Key | Meaning |
| --- | --- |
| `base` | shared body |
| `parts` | always worn, as `pack/part` |
| `pick` | slots of alternatives; an entry may be a list of parts worn together |
| `variants` | most combinations kept (default 8) |
| `folk` | complexion palette from `PEOPLE` |
| `dye`, `pal`, `vary` | fixed colours, matching colour sets, independent colours per slot |
| `eyes`, `face`, `moods` | eye colour, resting expression, resting expressions to choose from |

## Figure

The runtime is a copy of the one in `cast/`, so figures behave the same way: `id look rig root bones rest height scale socket(n) attach(n,obj) face(w) mouth(open,viseme) effect(n,v) update(dt,ctx) reset() detail(n) dispose()`.

- `face` takes any mix of `FACES`; `mouth` takes the visemes `A E I O U M F`. Blinking is automatic. `gaze(point | null)` aims the eyes.
- `effect` covers `BODY_FX`. `flash` applies at once and respects `settings.flash`; `dizzy` rolls the eyes and slackens the face.
- `detail(n)`: 1 finest, 0.5 middle, 0 coarsest, `null` automatic.
- `fig.body` has the same fields as cast (`hipY eyeY shoulder armLen legLen armR legR girth armDown faceSize`). Hand sockets keep the standard orientation.
- Skirts, capes, braids and plumes move on helper bones driven by `fig.update`.
- `guard:visor`, `elf:hazmat` and `horseman:horseman` have no visible face.

## Crowds

`crowd(n, { kind, area, y, mood, face, seed })` returns `{ object, count, set(i, pos, yaw), mood(name), update(dt), dispose() }` at once. Nothing is downloaded.

- Kinds: `town gala elves` (hazmat suits) `workers` (elves in overalls) `mob guards tavern`. Unknown kinds use `town`.
- Moods: `idle walk cheer gasp dance panic applaud bow`. Changes blend over about half a second, staggered per member.
- Members fill `area` (`[x0, z0, x1, z1]`) on their own. `face` is a yaw in radians or a point `[x, y, z]`.
- `walk` strolls along the long side of the area and `panic` dashes around near home. A crowd whose parent group moves runs along with it.

## Cost

| | Triangles | Draws |
| --- | --- | --- |
| Figure, close-up | 6k–14k (median 10k) | 1–3 |
| Figure, middle level | 3k–7k (median 5k) | 1–3 |
| Figure, far | 1.2k–2.9k (median 2k) | 1–3 |
| Crowd member | 300–650 | 1–2 per crowd |

Full detail is kept for close-ups. Distant faces blend less often, cloth stops simulating and eyes are hidden. Low quality tiers start at a coarser level. Thresholds live in `runtime/tuning.js`.

## Rendering

One `MeshStandardMaterial` per texture atlas, extended through `onBeforeCompile`, with the same skin, cloth, hair and metal response as cast. Baked colour, normal, roughness and occlusion maps, tiled detail normals, and per-figure dye. Both eyes share one draw. Crowds are instanced and posed in the vertex shader. Rim, fill and bounce light come from the game renderer through `R.shade` and `R.extend`.

## Building and testing

```
python3 tests/shrek-2/folk/build.py [family ...]          # needs numpy scipy pillow xatlas fast_simplification, g++, meshoptimizer
node --test tests/shrek-2/folk/folk.test.mjs
node tests/shrek-2/folk/shoot.mjs doris,guard@2 /tmp/a.jpg --set lineup
node tests/shrek-2/folk/shoot.mjs crowd /tmp/c.jpg --views town:20:cheer,gala:20:dance
```

Families live in `tests/shrek-2/folk/fam/`. `lib/bases.py` defines bodies and faces, `lib/garb.py` and `lib/roles.py` hold costume recipes, and `lib/gear.py` holds hair, beards and hats.

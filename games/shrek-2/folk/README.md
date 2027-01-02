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

## Named roles

Roles seen in close-up each have a body, face and wardrobe of their own, in one pack (`own(base, outfit)` in `recipes.js`, `fig.def.own` at runtime). They carry sculpted, slightly asymmetric faces with pores and expression creases, eyes with a cornea, iris depth and a wet tear line, strand-card hair, brows, lashes and beards, hands with knuckles and nails, and tailored cloth with seams and folds.

## Figure

The runtime is a copy of the one in `cast/`, so figures behave the same way: `id look rig root bones rest height scale socket(n) attach(n,obj) face(w) mouth(open,viseme) effect(n,v) update(dt,ctx) reset() detail(n) dispose()`.

- `face` takes any mix of `FACES`; `mouth(open, viseme, weights, stress)` takes the visemes in `folk.visemes.keys` (`A E I O U M F L S C T R W`) or blended weights. Until a caller passes weights, figures read them from the actor's current line (`fig.autoLips = false` turns that off). Blinking is automatic. `gaze(point | null)` aims the eyes.
- `effect` covers `BODY_FX`. `flash` applies at once and respects `settings.flash`; `dizzy` rolls the eyes and slackens the face.
- `detail(n)`: 1 finest, 0.5 middle, 0 coarsest, `null` automatic.
- `fig.body` has the same fields as cast (`hipY eyeY shoulder armLen legLen armR legR girth armDown faceSize`). Hand sockets keep the standard orientation.
- Skirts, capes, braids and plumes move on helper bones driven by `fig.update`. Long skirts of the named roles follow the legs and drape over the lap when seated.
- `guard:visor`, `elf:hazmat` and `horseman:horseman` have no visible face.

## Crowds

`crowd(n, { kind, area, y, mood, face, seed })` returns `{ object, count, total, set(i, pos, yaw), at(i), mood(name), look(p), update(dt), dispose() }` at once. Bodies and motion stream in; `folk.ready()` waits for them and `folk.preload(['crowd:town'])` starts early.

- Kinds: `town gala elves` (hazmat suits) `workers` (elves in overalls) `mob guards tavern`. Unknown kinds use `town`.
- Moods: `idle walk cheer gasp dance panic applaud bow`. Each member picks among several clips, keeps its own timing and reacts a moment after its neighbours.
- Members fill `area` (`[x0, z0, x1, z1]`) on their own, packing toward what they watch. `face` is a yaw in radians or a point `[x, y, z]`; without it a strip of onlookers turns to the open side.
- `walk` strolls along the long side of the area and `panic` dashes around near home. A crowd whose parent group moves runs along with it.
- With the game context that `V.people.crowd` passes (`g`, `world`, `stage`), members stand clear of scenery, step aside for actors, watch whoever holds the scene and stay out of close shots. Where the film is packed, more people appear than asked for on `medium` and above; `count` stays `n` and `total` tells how many stand there.
- Children stand in the front row. Under tense music, or after a gasp, idle onlookers fidget and whisper; along a long route cheering rises as the procession nears. In the potion factory extra hands tend the vats, stills and benches (`crowd/crews.js`).
- Extra options: `tense` (force wariness on or off), `crew: false` (no extra hands), `density` (multiplier), `look` (a point to watch), `exact` (keep every `set` position and never hide members), `props: false`, `clear: false` (do not clear the line of sight).
- `set` before the first update on nearly every member inside `area` is read as a scatter and replaced by the arranged layout when game context is present. Pass `exact: true` to keep it.

## Cost

| | Triangles | Draws |
| --- | --- | --- |
| Named role, close-up | 22k–28k | 3–4, plus a soft hair pass |
| Named role, middle and far | 9k / 3.3k | 2–3 |
| Figure, close-up | 6k–14k (median 10k) | 1–3 |
| Figure, middle level | 3k–7k (median 5k) | 1–3 |
| Figure, far | 1.2k–2.9k (median 2k) | 1–3 |
| Crowd member | 2400 / 1000 / 450 by distance | 1 for all crowds of a kind, plus shadows |

Full detail is kept for close-ups. Distant faces blend less often, cloth stops simulating and eyes are hidden. Low quality tiers start at a coarser level. Thresholds live in `runtime/tuning.js`.

## Rendering

One `MeshStandardMaterial` per texture atlas, extended through `onBeforeCompile`, with the same skin, cloth, hair and metal response as cast. Baked colour, normal, roughness and occlusion maps, tiled detail normals, and per-figure dye. Both eyes share one draw. Crowds share one draw per pack: poses are evaluated on the CPU for visible members and skinned in the vertex shader. From `medium` up they add weave and strand detail, hair highlights and wet eyes. Walking, idling, fidgeting and talking come from the animator's captured motion. The `min` tier, and any failed load, uses the older instanced figures. Rim, fill and bounce light come from the game renderer through `R.shade` and `R.extend`.

## Building and testing

```
python3 tests/shrek-2/folk/build.py [family|role ...]        # needs numpy scipy pillow xatlas fast_simplification, g++, meshoptimizer
node --test tests/shrek-2/folk/folk.test.mjs
node tests/shrek-2/folk/shoot.mjs doris,guard@2 /tmp/a.jpg --set lineup
python3 tests/shrek-2/folk/headshot.py /tmp/h.jpg face:0,face:35 doris   # quick head preview
node tests/shrek-2/folk/shots.mjs /tmp/shots.json        # in-game close-ups for the visual bench
python3 tests/shrek-2/folk/crowd/build.py [pack ...]      # derives crowd packs from the built folk packs and crowd/extra.py; --motion rebakes motion
node tests/shrek-2/folk/crowd/shoot.mjs town /tmp/c.jpg --lineup --clips idle,cheer
```

Families live in `tests/shrek-2/folk/fam/`. `lib/bases.py` defines bodies and faces, `lib/garb.py` and `lib/roles.py` hold costume recipes, and `lib/gear.py` holds hair, beards and hats.

Named roles live in `tests/shrek-2/folk/heroes/`, one module each. `lib/hero.py` assembles them from `lib/faces.py` (sculpted faces and makeup), `lib/grooms.py` (hairstyles), `lib/beards.py` (facial hair) and `lib/tailor.py` (cloth).

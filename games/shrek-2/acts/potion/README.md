# Act 2: potion

Chapters 11–19 (`diary`, `ambush`, `teardrop`, `morning`, `factory`, `heist`, `potion`, `handsome`, `impostor`) and the shared stages `forest` and `palace-hall`.

## Layout

- `<chapter>.js`: scenes. `lines/<chapter>.js`: dialogue.
- `lib/`: pure simulation helpers. `kit.js` staging, `director.js` conversation coverage over `core/director.js`, `games.js` minigames, `climb.js` shelf climbing, `room.js` spots inside `fiona-room`, `tuning.js` feel values, `ui.js` and `pages.js` canvas drawing.
- `stages/`: collision, marks, props and lighting for each stage. The header of each file describes its layout.
- `view/`: browser-side assembly. `kit.js` loads models and builds stages, `mats.js` materials, `land.js` outdoor helpers, `fx.js` smoke, halos, bubbles and beams, `props.js` loose props, `dress.js` scene-scoped crowds.

## Staging

`g.talk(ids, { shots, side, keep, cheat })` covers a conversation. Speakers standing close open toward the camera (`cheat: false` stops that), and `keep` pins the camera to `side`. `cover(g, actor, kind, o)` and `twoShot(g, a, b, o)` frame one beat. `cam(g, { ...shot, on: actor | [actors] })` settles an authored shot onto drawn faces. `strike(a, move, at)` freezes a move partway through.

## Shared stages

**forest**. Variants `day dark golden storm night`. A path runs along x≈0 from z=50 to z=-50 through a clearing of radius 12. The great oak stands at (9, -9). A 7 m carriage road runs near x=34 (`roadX(z)`, marks `road_s road1..road4 road_n`).

**palace-hall**. Variants `day night storm`. Hall x -12..12, z -16..16 with a gallery at y=5. A checkered corridor runs east (x 12..52); a salon and balcony lie east of the gallery. Prop `front_doors`.

## Private stages

| Stage | Variants | Props and hooks |
| --- | --- | --- |
| `pot-garden` | | |
| `pot-works` | | `door`; hook `reveal(false)` hides the distant factory |
| `pot-reception` | | `front`, `staff`, `intercom` (1 = lit) |
| `pot-factory` | `alarm wrecked` | `staff_door study_door vault_door`, `cauldron` (0 upright, 1 tipped) |
| `pot-study` | | `door`, `curtains` (1 open), `brew` (0 pink, 1 red) |
| `pot-vault` | `alarm` | `door`, `gate` (1 closed) |
| `pot-farm` | `day storm morning` | `barn_door`, `mushroom` (1 = rose); hook `glow(1)` lights the barn |
| `pot-barn` | `morning storm` | `doors` |
| `pot-chamber` | | `door` |

Doors take state 0 (closed) to 1 (open) and step aside for anyone walking through unless `prop.data.manual` is set.

## Models

`g.addProp(id, { model: 'pot_<name>', ... })`. Names are listed in `lib/models.js`. Models are built at a fixed size.

- `potion`: `data.color`, `data.glow`, `data.label` (1 front, 2 fine print), `data.wobble`.
- `storybook`: `data.hue`. `hanging`: `data.i`. `rugroll`, `gem`: `data.color`.
- `sidetable`: `data.h` sets the height.
- `clock`: state 0..1 moves the hand, 1..2 brings out the figures. `musicbox`: state opens the lid, `data.lift`, `data.tilt`.
- `cart`: state opens the flap. `pane`: `data.cut` 0..1, state 1 drops the disc. `pail`: state 1 shows the reflection.
- `quilt`: a coverlet over someone lying down. `data.w len h top color trim`.
- `dresser armchair wardrobe lamp`: state 1 brings them to life; bump `data.hit` for a flinch.

## Rebuilding

```
npm i --prefix /tmp/gt @gltf-transform/cli
sh tests/shrek-2/potion/art/build.sh [textures] [module...]
```

Needs Blender and python3 with numpy, scipy and pillow. Each stage has a builder `<name>.py`; `kit.py`, `arch.py`, `furn.py`, `flora.py`, `palace.py` and `rural.py` hold shared pieces and `mats.py` maps materials onto the shared library. Builders read layouts from `stages/` through `layout.mjs`.

Models carry colour in vertex RGB and baked occlusion in alpha. Lights, volumes, water, decals and instances travel in the scene extras.

Review tools: `tests/shrek-2/potion/look.mjs` (stage cameras), `tour.mjs` (autoplayed scenes), `beats.mjs` (chosen moments), `gallery.mjs` (props), `audit.mjs` and `spacing.mjs` (headless framing and blocking checks).

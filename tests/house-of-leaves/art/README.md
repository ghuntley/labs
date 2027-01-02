# Art

Scripts that build `games/house-of-leaves/assets/`. The built files are committed; nothing here runs at deploy time. They need Blender and Python with `numpy scipy pillow scikit-image fast-simplification`. `HOL_CACHE` (default `/tmp/hol/src`) holds downloads.

- `fetch.py`, `tex.py`: CC0 textures, skies and models from Poly Haven, graded and packed into `assets/m/`, with the irradiance of each sky. `python tex.py surface`, `python tex.py one ash` or `python tex.py irr` redoes one part.
- `tile.py`: square glazed wall tile, drawn rather than scanned.
- `relief.py`: height maps for silhouette parallax mapping, from the displacement scans, in `assets/m/relief*.webp`.
- `wear.py`: tileable masks for smudges, scratches, chips and rain streaks, and the sixteen decals.
- `bkit.py`, `props_home.py`, `props_world.py`, `props_more.py`, `build_props.py`: props modelled in Blender. `blender -b --python build_props.py -- /tmp/hol/props`
- `kitlist.py`, `import_ph.py`: Poly Haven models, reduced in Blender. Pass their names to `fetch.py`, then `blender -b --python import_ph.py -- /tmp/hol/ph`.
- `shoot.mjs`, `pictures.py`: the photographs, paintings, camera feeds and crayon drawings that hang in the world. `shoot.mjs` photographs the cast and the country with the game's renderer; `python pictures.py /tmp/hol/shots` turns those frames into `pictures.webp`, which is committed.
- `foliage.py`, `pack_props.py`: one prop bundle and atlas in `assets/p/`, and `js/propdims.js`.
- `cast_extract.py`, `cast.py`: Microsoft Rocketbox avatars (MIT), checked out at `$RB_CACHE`, extracted with `blender -b --python cast_extract.py -- avatar.fbx $RB_EX/<name>.npz`, then rebound to the shared rig and redressed. Animation comes from the clips in `games/inception/assets`.
- `sculpt.py`, `creatures.py`: creatures sculpted from signed distance fields and bound to the rigs.
- `coats.py`: hide, fur, crust, stone, horn, cloth and sinew for the creatures, in `assets/m/coats.webp`. `js/gfx/coats.js` says which creature wears what, and reads wear from the shape of each mesh.

How deep each surface is, and how it wears, is set in `js/gfx/mats.js`. Blocks of the deeply carved materials are left sharp in `bkit.py` so that the shader can break their outline. `js/gfx/shell.js` reads edges and curvature from the meshes, and `js/gfx/dress.js` decides how worn each place is and lays out seams, decals, clutter and fittings.

Run `node ../stamp.mjs` afterwards.

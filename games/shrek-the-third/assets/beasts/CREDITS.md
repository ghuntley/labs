# Characters and animation

The lead characters are baked models adapted from the cast of the Shrek 2 game in this repository (`games/shrek-2`, branch `cursor/shrek-2-cast-da6b`). Their sculpts, faces, rigs, build toolkit and shading runtime were made there and reused with permission. New costumes, the close-up skin, eyes, teeth and strand hair, the fitting to this game's animation and the animation itself were made for Shrek the Third. The build scripts are in `tests/shrek-the-third/beasts/hero/`.

Everyone else, the crowds, their surface textures and all animation were made for this game and are generated in code. No third-party models, scans or motion capture were used.

Build tools (not shipped): NumPy, SciPy, Pillow (BSD/MIT-CMU), xatlas (MIT), fast-simplification (MIT), meshoptimizer (MIT). The meshopt decoder in `vendor/` is by Arseny Kapoulkine (MIT).

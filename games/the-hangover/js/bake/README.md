# Baked light

Path-traced bounce light, sky visibility and lamp shadows for static places, applied through `R.extend` (see `js/render/README.md`). Places without a bake, or whose geometry or lamps no longer match it, keep the renderer's live lighting.

Conventions for place builders:

- Build static geometry the same way every time. Seed any randomness.
- `env.bake = false` opts a place or variant out.
- `obj.userData.bake = false` (or `hgIgnore`) leaves an object and its children out of the bake. Moving things, crowds and effects are left out anyway.
- `R.light({ ..., bake: false })` keeps a lamp fully live. Use it for lamps that move or switch during play.

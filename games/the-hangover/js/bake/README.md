# Baked light

Light for each interior is path traced offline against its real geometry (`sh tests/the-hangover/bake/run.sh [regex]`) and applied through `R.extend`.

Each grid in `assets/bake/<place>[.<variant>].<look>.bin` stores how light travels, separately for daylight through the windows, bounced sunlight, bounced lamp light and emission, local openness, and soft visibility for every static lamp. When the place loads, `compose` in `grid.js` combines those parts with the colours and strengths of the look in use.

The overall level follows what the renderer's live solver would give where the story plays, so tuning done against live light carries over. The grid decides where that light falls, gathering it around windows and lamps. Retuning ambient, sun colour and power, lamp colour and power, or exposure needs no rebake, and later changes to ambient through `g.look()` are followed.

Places without a grid, and places whose layout, lamps or geometry have changed since baking, keep the renderer's live light. `min` skips baking. `?bake=0` turns it off and `?bakeview=irr|dir|vis` shows it.

## For place builders

- Build static geometry the same way every time. Seed any randomness.
- Daylight enters interiors through glazing and through openings near `env.windows`. Other gaps, such as doorways into nothing, let none in; `env.bake = { leak: 1 }` admits it everywhere. Glowing panels behind windows count as lamp light.
- Static lamps cast soft shadows. Keep a lamp a little clear of its fitting. A lamp shut inside geometry is left unshadowed.
- `R.light({ ..., bake: false })` keeps a lamp fully live. Use it for lamps that move or switch during play.
- `obj.userData.bake = false` leaves an object and its children out. Crowds, decals, clutter, effects, vehicles and doors are left out anyway.
- `env.probes` with a colour still add their pools of light.
- Exteriors keep live light unless `env.bake` is set.
- `env.bake = false` opts a place or variant out. `env.bake = { ... }` overrides values from `TUNE` in `grid.js`, for example `{ level: 1, spread: 0.35, sky: 0.5, shadow: 0.6, lamps: 0.8 }`, or sets `box: [x0,y0,z0,x1,y1,z1]` for the next bake.

## For other modules

`R.lightAt(pos)` also returns `baked` (irradiance), `from` (the direction most of it comes from) and `sunVis` where a grid is active. `V.bake.active` and `V.bake.name` say which. `live.js` relies on `solve` and `sample` from `render/bounce.js`.

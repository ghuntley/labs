# fx: visual effects

Every id in `FX` and `EMITTERS` of `core/vocab.js`, plus the extras in `ids.js`.

```js
g.fx('explode', { at, scale: 2 });
g.fx('zap', { at: helmet, to: guard });
const fire = g.emitter('fire', [0, 0, 3], { scale: 0.8 }); fire.k = 0.5; fire.stop();
```

`scale` runs from tabletop (0.1) to capital ships (400); big effects also play more slowly. `color` takes a hex number, a CSS string or `[r, g, b]`. In sunlight fire, sparks and smoke adjust themselves to hold their colour against a bright backdrop.

## One-shots: `g.fx(name, { at | on, to, dir, scale, color, dur, ... })`

- **Energy:** `laser muzzle impact sparks zap zapGold clang fizzle flash alarm`. A `laser` with `dur` of 0.3 or more (or `beam: true`) is a held beam; `hit: false` skips the burst where it lands. Hits and sparks from guns above scale 2 grow more slowly than the bolt, so they do not swallow a small target. Zaps fired rapidly at one target share a single pair of lights.
- **Blasts:** `explode bigExplode shockwave scorch debris`. With `to`, `explode` hurls a fireball there first. Orange colours keep natural fire; others tint it. `fringe` colours the halo of a blast in space. `shockwave` lies on the ground when near it (`flat` forces it) and stays faint around a ship.
- **Air and earth:** `smoke dust steam puff poof sand snow`. Beneath a ship or other large model, `dust` and `sand` billow out around its footprint and stay in proportion to it.
- **Liquids:** `splash splat spit oil foam`. `splat` is raspberry jam unless coloured; with a distant `to` it is lobbed there first. `lens: true` spatters the edges of the screen.
- **Loose things:** `confetti cash papers feathers crumbs glass glitter`.
- **Arrivals:** `beamIn beamOut appear warpIn warpOut`.
- **Comic accents:** `stars bonk hearts sweat zzz notes tears stink`. They follow the head of whoever stands at `at`, stay in frame in close-ups and draw in front of the head.

Extras: `anger alert question idea dizzy heartbreak greed doom gasp check`, `petals coins jam magic shimmer lightning firework`, and `skid` (twin marks from `at` to `to`, even in space).

Any one-shot takes `delay` in seconds. `hand: false` stops a shot from leaving the muzzle or hand of the one firing. `n` sets a count for `sparks debris hearts notes`. `normal` places a scorch or splat on a given surface.

## Emitters: `g.emitter(name, at | thing, { to, off, scale, color, ... })`

Emitters follow what they are attached to, ease toward `e.k` and fade out after `stop()`.

- **Fire and air:** `fire candle embers smoke steam sparks sandBlow`. `sandBlow` on something moving is a dust trail; standing still it is a gale. `smoke` on something fast lays an unbroken trail.
- **Engines:** `engine engineBlue thrust flamer`. Without `to`, engines blow backward and `flamer` forward. `flamer` burns gas blue in Yogurt's hands (`gas: true | false`).
- **Beams:** `tractor schwartz schwartzGold`. `tractor` draws toward its source (`push: true` reverses it). When a person holds something vast with the Schwartz, wisps rise around it and the glow stays light.
- **Wind:** `vortex` pulls from `at` into `to`; `blow` pushes from `at` out to `to`.
- **Around a body:** `aura shield electric holo`. `shield` ripples where shots land. `electric` on someone dissolving becomes transporter shimmer.
- **Lamps:** `alarmLight siren searchlight spot`. `siren` takes `police: true`.
- **Liquids and nuisances:** `drip fountain stink flies`.
- **Trails:** `trail glitter`.
- **Around the camera:** `warp plaid speed`. Travel runs along `dir`, toward `to`, along the ship being flown, or out through the set's window. `hue` (0..1) colours the streaks.
- **Weather:** `rain snowfall motes petals confettiFall`. `confettiFall` indoors falls around `at`, and from scale 1.5 also fills the room; `area: 'all'` or `local: true` chooses. `rain` takes `storm: true`. Rain, snow and sandstorms close in the distance.

Extras: `pour` (a stream into `to`, glowing gold by default), `mist`, `transport`, `fireflies`, `sandstorm`, `ash`, `bubbles`, and looping `zzz hearts notes stars`.

Any emitter takes `dir: [x, y, z]` and `len` in place of `to`, `light: false`, `fadeIn`, `fadeOut`, `now: true` to start at full strength, and `r` for its radius. `width` sizes beams and trails. An emitter id passed to `g.fx` runs for `dur` seconds.

Sets list standing emitters in `def.emitters: [{ fx, at, scale, color, ... }]`. Braziers from `B.fixture('brazier')` burn by themselves.

## What happens unasked

Singed and sooty heads smoke, a glowing ring sheds light, alarms flash, cigars and mugs steam, and dissolving bodies shed motes. The hyperspace tunnels that some sets carry are drawn by this module instead, following the same levels. Each of these, and lights, scars, debris and distortion, can be switched off in `FXON` in `tuning.js`, where the timings live too.

## Comfort and cost

Full-screen flashes follow the player's flash setting and never come more than three a second. Strobes settle to a steady glow as that setting drops. Distortion, aberration and speed lines follow the motion setting.

Particles of each kind share one draw call, as do all beams and trails. Counts scale with `R.q.fx`, and distant emitters thin out or stop.

## Files

`index.js` connects to the game. `particles.js` is the engine; recipes are in `bursts.js` and `emitters.js`. Drawing: `sprites.js ribbons.js volumes.js debris.js warp.js weather.js icons.js`. The baseline methods on `V.fx.fx` (`emit burst puff glowAt wave explode beam bolt decal emitter setWeather`) still work.

## Trying it

- `?fx=<name>` in the browser (`&once` for the one-shot where names overlap).
- `node --test tests/spaceballs/fx/fx.test.mjs` runs every effect headless and replays those of the whole film.
- `node tests/spaceballs/fx/shoot.mjs --only zap,e-fire --set desert --sheet` captures stills; `scenes.mjs` captures them inside the staged chapters. `WEBKIT=1` runs either in Playwright's WebKit.

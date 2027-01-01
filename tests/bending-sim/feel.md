# Fourfold · feel review

**Feeling:** Draw one stroke across a living valley and watch the land answer with a flood, a wildfire or an eruption far bigger than the stroke itself.

The five priorities are strokes that start on the press, earthworks that do what a hurried stroke meant, consequences that clearly beat raw damage, lessons shown at the moment they apply, and a readable field in the middle of the chaos. Numbers live in `games/bending-sim/js/tuning.js`: `R` for the simulation, `B` and `TECH` for bending, `G` for battle and `F` for presentation, with on/off switches in `F.on`. Paths below are relative to `games/bending-sim/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. A press up to 250 ms before chi is ready is held and fires with a little grace; pause and the end of battle clear it. Every tap lasts at least 250 ms. Quick earth strokes keep a floor of effort per cell, and a cut led out of a lake or crater bites harder. Surge finds water within 4 cells of the press. Strokes reach 0.6 cells past their ring, and touch taps snap to an invader within 3 cells. `battle.js` `press`, `stepPlayer`, `touch`; `bend.js` `holdStroke`; `main.js` `begin` |
| Movement | Present. Switching technique mid-stroke carries straight on. Very fast flicks are followed along their path. Mud, shallows, forest, snow and ice each change how invaders move. `main.js` `choose`; `bend.js` `holdStroke`; `battle.js` `stepUnits` |
| Response | Present. Chi is spent and the first heave, splash or ring happens on the press. Fixed 20 Hz simulation with interpolated bodies. Online strokes are predicted locally. Newest key wins, refusals are answered at once, and resolution drops when frames run slow. `battle.js` `press`; `mirror.js`; `input.js` `poll`; `main.js` `refuse`, `govern` |
| Impact | Present. 60 ms hit stop on broken armour and thermal shock, slow motion when a foundry falls, trauma shake, hit flash, knockback, launched bodies, cause-specific deaths. Walls, trenches, ash, basalt and obsidian stay for the rest of the battle. `main.js` `onEvent`; `view.js` `handle`, `explode` |
| Animation | Present. Invaders pop in, lean into the march, tumble in the air and sink in mud and water. Adepts hover and trail their robes. Trees sway with the simulated wind; petals, snow and embers drift. `view.js` `drawUnits`, `drawStrokes`, `emitWorld`; `shaders.js` |
| Camera | Present. The whole valley is framed in the space the HUD leaves, turned upright in portrait. Eased zoom toward the pointer, clamped pan. `view.js` `fitDist`, `updateCamera` |
| Sound | Present. A cue per technique and event with variants and pitch variation, rising pentatonic chimes for chains, beds that follow water, fire, wind and rain, three music layers that change on the beat, ducking under big moments, panning, vibration. `cues.js`, `audio.js`, `synth.js` |
| Fair fights | Present. The invaders' road is drawn before each wave and the wave's makeup is announced. Seven invaders each ask for a different answer. Foundries show their weakness, what is hurting them and what they resist. `main.js` `frame`; `hud.js`; `tuning.js` `UNITS` |
| Teaching | Present. Each valley introduces a few techniques. Suggested strokes are traced on the ground when their subject is really there, name the key or the tap for the device, and can be dismissed. An idle player gets a nudge after 25 s. New invaders are introduced once. `guide.js`, `maps.js`, `hud.js` `guide` |
| Mastery | Present. Deterministic simulation, instant retry, the invader that did most harm named on defeat, three stars per valley, half cost for bending an element where it lives, early wave calls for points, optional eruptions and thermal shock. `battle.js`; `bend.js` `costMul`; `main.js` `finish` |
| Reward | Present. Kills by consequence pay more than raw ones and refund chi. Chains of different reactions multiply points and fill Harmony. Ascension gives ten seconds of free, amplified bending. First discoveries are celebrated and kept in a codex of 23. Scores roll up and stars pop in. `battle.js` `reaction`, `hurt`; `hud.js` |
| Interface | Present. One press to play, lagging health bars, heat gauge on foundries, ward timers, dimmed techniques when chi is short, auto-pause on tab loss, double speed. `hud.js`, `main.js` |
| Everyone can play | Present. Full remapping and keyboard-only play, toggle bending, touch aim assist, sliders to zero for shake and flashes, reduced-motion defaults, captions, interface size, invader rings, shape plus colour for each ally, unranked relaxed challenge and game speed down to 50%. `menus.js` `buildSettings` |
| Making it good | Present. Timing rules tested at their edges, 30, 60 and 144 Hz compared, every breach and the first lesson proven, whole battles played by an autopilot, switches in `F.on`, live inspection through `?debug`. `tests/bending-sim/*.test.mjs` |

Skipped: jumping, platforming, grid and mercy-invincibility patterns, and hidden rubber banding. There is no avatar to steer, and the valley should behave the same way every time.

## Try by hand

- Flick a short Cleave through the first dam. `earthPerC` and `breachMul` set how much a hurried stroke cuts.
- Hold Blaze until chi runs out. `chiPerS` and `chiDelayS` set the rhythm between bursts.
- Compare fighting with raw Blaze against a flood or a wildfire. `blazeDps`, `fDirect` and the `f*` values set that gap.
- If foundries fall too fast or drag, change their `hp`, `plates` and `retemper` in `maps.js`.
- If Ascension comes too often, lower `harmonyPerRx`.
- Set shake and flashes to zero and raze a foundry.
- Check touch latency and safe areas on a real phone separately from emulation.

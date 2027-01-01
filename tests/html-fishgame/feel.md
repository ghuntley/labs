# html_fishgame feel checks

Feeling: a lazy, sunny cast that can turn into a loud, silly gunfight at any second. Numbers live in `games/html-fishgame/js/tuning.js` (`T`), with on/off switches in `F`. Paths below are relative to `games/html-fishgame/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time, 120 ms jump buffer, 200 ms buffer for dodges and trigger pulls, cleared on pause and knockdown. Hook presses 80 ms early still count, a missed bite comes back once, and the line holds 0.45 s past full tension. Short throws skip out to nearby water. 0.3 m hurtbox, 1.2× hitboxes, 0.6 s mercy. `sim.js` `stepPlayer`, `rodPress`, `preview`, `stepReel`, `rayFoe` |
| Movement | Present. 80 ms to full speed, 60 ms to stop, faster turnarounds. 1.25 m jump defined by height and time, variable height, faster fall, air control. A 0.18 s dodge carries speed out. Wading slows you. `sim.js` `stepPlayer`, `tryDash` |
| Response | Present. Fixed 60 Hz steps with interpolated drawing, newest key wins, shaped sticks, unsmoothed mouse look, refusals click, hold-to-fire option, adaptive resolution. `input.js`, `main.js` `simulate`, `adapt` |
| Impact | Present. Hit stop on knockouts, trauma shake, recoil, spaced hit flashes, knockback, directional spray, muzzle flash, tracers and brass, slow motion on final kills and perfect dodges. `gfx/view.js` `event`, `onShot`, `sim.js` `kill` |
| Animation | Present. Fish flop, twitch, stand up with overshoot, wind up, strike and topple. Squash and flinch springs, a bending rod, cranking hands, reload choreography, Mae wiping the counter, waving and ducking, gulls, crabs and leaping fish. `gfx/fishanim.js`, `gfx/viewmodel.js`, `gfx/people.js`, `gfx/life.js` |
| Camera | Present. First person with wider framing on portrait screens, a gentle zoom toward distant casts, and lens kicks on dodges and big reveals. `gfx/view.js` `updateCamera` |
| Sound | Present. A cue for every verb, variants and pitch jitter, rising coin tones, panned warnings per attack shape, music that ducks before a fish stands up and switches to combat on the beat, vibration. `cues.js`, `audio.js`, `synth.js` |
| Fair fights | Present. Every attack winds up for at least 0.4 s with a ground marker. Two attackers of a kind at once, fewer when hurt, none from off screen, the first shot misses. Eight fighting styles. Aim assist for touch and gamepad. Streaks of calm or hostile catches are capped. `foes.js`, `sim.js` `rollHostile`, `shoot` |
| Teaching | Present. You start facing the sea. The first catch is calm, the second is a gentle brawler, locals fish nearby, and each new fighting style explains itself once. Hints follow the device and return after failures. `sim.js` `rollCatch`, `hud.js` `hintFor` |
| Mastery | Present. Deterministic simulation, perfect casts, hooksets and dodges, leaning against the pull, headshots, a quick respawn that names the culprit, and dropped coins you can win back. `sim.js` `hook`, `hurt`, `respawn` |
| Reward | Present. Jobs, champion progress and the legend nest together. Coins fly to you and count up, fanfares scale with rarity, golden fish, six hidden stashes, trophies on the Hall of Fins, feeding frenzy. `sim.js` `secure`, `coins`, `startFrenzy` |
| Interface | Present. One press to play, lagging health bars, cast preview, off-screen threat markers, compass, autosave and auto-pause. `hud.js`, `main.js` |
| Everyone can play | Present. Key remapping, toggle aim and reeling, hold to fire, sliders to zero for shake, flash, camera motion and vibration, reduced-motion defaults, captions, interface size, shapes and text beside every colour, and assists. `ui.js` `buildSettings` |
| Making it good | Present. Timing rules tested at their edges, 30 and 144 Hz compared, a whole career played by an autopilot, live tuning through `?debug`. `tests/html-fishgame/sim.test.mjs` |

Skipped: wall jumps, ledge catches, grid and puzzle patterns, and rubber banding between players, which have no place in a co-op fishing shooter.

## Try by hand

- Cast and hook a few times. Change `castChargeS` for the wind-up and `hookWindowS` or `hookPerfectS` for the bite.
- Reel through a surge. `tensionSurgePerS` and `snapGraceS` set how punishing it is; `reelBaseS` sets how long it takes.
- If fights come too often or too rarely, change `hostileK`. `twitchS` sets the suspense before a fish stands up.
- Dodge a charge. `dashCooldownS` and `dashIframeS` control it; wind-ups are in `MOVES` in `foes.js`.
- On a phone, tune `touchLookRadPerPx`, `assistConeDeg` and `assistBendDeg`.
- If the climb drags, change prices in `UPGRADES` and `GUNS` in `content.js`.
- Set shake, flashes and camera motion to zero and fight again.

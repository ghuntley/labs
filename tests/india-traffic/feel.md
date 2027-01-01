# Horn OK Please · hand checks

**Feeling:** threading a cheeky auto-rickshaw through glorious, honking chaos, always one mirror's width from disaster and grinning about it.

Priorities, in order: steering that answers at once, scrapes that keep you moving, a horn that visibly parts traffic, near misses that pay, and a quick way back in after a failure. Paths are under `games/india-traffic/js/`; numbers live in `tuning.js`, with on/off switches in `T.on`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 130 ms jump buffer and 220 ms action buffer, both cleared on pause, knock-out and changing seats; 110 ms coyote time; glancing bumps keep momentum and shove traffic aside; boxed-in drivers get room; magnetised swings; generous pickup and gate radii; mercy time and a last stand. `game.js` `collide`, `stepFoot`, `attack`, `hurtPlayer` |
| Movement | Present. Jump derived from height and rise time, faster fall, short hop, apex hang; 90 ms start and 70 ms stop; dodge roll cancels swings; boost and handbrake drift. `physics.js` `driveBody`, `game.js` `stepFoot` |
| Response | Present. Actions fire on press inside a fixed 60 Hz step; swings connect in 60 ms; newest direction wins; shaped stick; refusals make a sound; resolution and quality drop before frames do. `input.js`, `gfx/view.js` `adapt` |
| Impact | Present. Trauma shake, hit-stop scaled by weight, flashes, knockback, sparks and debris, skid marks, slow motion on the last knock-out and decisive stunts. `game.js` `impact`, `gfx/view.js` `fx` |
| Animation | Present. Body roll, autos tipping and bikes leaning into turns, walk cycles, swing and wind-up poses, tumbling bystanders, chewing cows, kites and the metro. `gfx/shaders.js`, `gfx/view.js` |
| Camera | Present. Frame-rate-safe follow, look-ahead, wider lens and pull-back with speed, wider framing in fights, wall avoidance and see-through foliage. `gfx/view.js` `updateCamera` |
| Sound | Present. A voice per verb and per vehicle horn, variations and pitch jitter, rising chimes for streaks, a pursuit layer, ducking, sirens and wind-up cues by ear, vibration. `audio/sound.js` |
| Fair fights | Present. 0.5–0.85 s wind-ups with ground rings, two melee attackers at a time, landing rings for thrown tomatoes, barricades with a gap, a visible bust meter, bounded rubber-banding for computer rivals only. `folk.js`, `police.js`, `missions.js` |
| Teaching | Present. The first job starts metres away with no police; one-time hints appear when each verb matters. `story.js`, `main.js` `teach` |
| Mastery | Present. Retry on the spot, a named cause for every failure, extra time after repeated failures, best style chain. `missions.js` |
| Reward | Present. Style chains, boost earned by daring, stunt jumps, twenty kites, five upgrades, street events. `game.js` `addStyle`, `street.js` |
| Interface | Present. One press to play, context prompts, GPS chevrons, lagging health bar, rolling cash, shapes backing map colours. `hud.js`, `map.js` |
| Everyone can play | Partly present. Shake and flash go to zero, reduced motion is honoured, speed effects, subtitles, honk captions, auto-accelerate, relaxed mode, touch and gamepad. Keys are fixed, with alternates for the main verbs. `main.js` `settingsTab` |

## Try by hand
- Weave through the bazaar in the auto. If scrapes stop you too hard, raise `shoveKeepRatio` or `playerMassRatio`; if near misses feel cheap, lower `nearMissGapM`.
- Lean on the horn behind a queue and tune `hornRangeM` and `hornYieldSec`.
- Drift a corner at speed and adjust `driftGripRatio` and `driftYawRatio`.
- Brawl with the Clamp Crew. Change `goonWindupSec`, `meleeTokens` or `magnetRangeM`.
- Lose a two-star chase and tune `evadeSec` and `sightM`.
- On a phone, steer with one thumb while holding Boost with the other.

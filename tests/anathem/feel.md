# Anathem · feel review

**Feeling:** Hurry through a vast, quiet world to learn something before your rival does, then prove you understood it.

Priorities: movement that answers at once, forgiving interaction, readable goals, discoveries that feel earned, and calm while reading. Numbers live in `games/anathem/core/tuning.js` (`T`) with switches in `FEEL`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Dash and study presses are buffered for 180 ms; a source stays usable 250 ms after stepping away. Reach is 2.8 m, hazard hurt radius is 70% of the drawing, 1.2 s mercy after a hit, dashes pass through hazards. `core/move.js`, `core/chapter.js` `study` |
| Movement | Present. 120 ms to full speed, 90 ms to stop, doubled turning, excess speed bleeds off. Snow slides a little and orbit drifts. A 220 ms dash. `core/move.js` |
| Response | Present. Fixed 60 Hz step, shaped sticks, newest key wins, refusal sound and a nudge on unavailable powers, dynamic resolution that leaves a 30 fps power-saving cap alone. `js/input.js`, `js/main.js` `frame`, `core/device.js` `Governor` |
| Impact | Present. Hit stop and trauma shake in sparring and on hazards, knockback, bursts, rings and pillars of light on discoveries and powers. `js/view.js` `handle` |
| Animation | Present. Blended motion capture, spring-driven cloth, lean, blinking, talking, gaze that follows the player, wandering bystanders. `js/gfx/actors.js` |
| Camera | Present. Frame-rate-safe follow with look-ahead, wall avoidance, wider lens at a sprint, skippable opening shot, framed two-shots for conversation with gentle depth of field that eases off when distant goals matter. `js/view.js` `camera` |
| Sound | Present. A cue for every verb, surface footsteps with variants, rising pitch for streaks, warnings, ducking, generative score that changes on the bar. Every passage is voiced by a directed cast; music ducks under speech, rival remarks are spaced out and never talk over the story, and the answer clock waits while a question is spoken. `js/cues.js`, `js/music.js`, `js/voice.js`, `core/script.js` |
| Fair fights | Present. 750 ms wind-ups in sparring, 1.1 s warnings before hazards, the first hazard misses, watchers show their cone of sight and need 0.9 s to notice. Rival speed adjusts by at most 8%. `core/praxis.js` |
| Teaching | Present. Motes lead toward sources. Device-specific hints appear once, when each verb first matters, and again after 25 s without progress. `js/hud.js` `teach` |
| Mastery | Present. Perfect and good timing windows, three grades per chapter, one-press replay, three paces. `core/chapter.js` `finish` |
| Reward | Present. Motes fly to the player, rolling scores, insight, hidden lore, nine ranks, and a new set of powers at the midpoint. `core/save.js` |
| Interface | Present. One press to continue, every word along an edge with the camera framing subjects clear of docked panels, shape markers in the world with the target ahead named under the objective, click-to-walk, progress saved automatically inside each chapter, auto-pause when hidden, one key to silence or replay a voice. `js/hud.js` `arrange`, `core/chapter.js` `snapshot`, `tests/anathem/layout.mjs` |
| Everyone can play | Present. Remapping, toggle sprint, tap-to-toggle sneaking on touch, invert, sensitivity, text size, sliders to zero for shake, flash, motion and depth of field, an untimed pace, skippable praxis, subtitles, separate voice volume, and shapes alongside faction colours. `js/main.js` `buildOptions` |
| Making it good | Present. Timing edges and frame rates tested, every chapter finished by an autopilot, live tuning through `?debug`. `tests/anathem/sim.test.mjs` |

## Try by hand

- Race for the first sources. If rivals feel harsh or idle, change `rivalSpeedMps` and `rivalDwellS`.
- Spar in chapter 14. `vlorWindowMs` and `vlorWindupS` set the difficulty; `beatWindowMs` does the same for rhythm.
- If the camera drags or swings too eagerly, change `camFollow` and `camAutoFollow`.
- If powers come too often, raise `motesPerInsight` or the cooldowns.

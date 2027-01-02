# Service Model · feel review

**Feeling:** Be an impeccably polite valet crossing a collapsing world, doing small careful tasks while a full cast performs the story around you.

Priorities: walking and interacting that answer at once, performances that are never clipped or drowned out, danger that is readable for a character who cannot fight, and never being lost. Numbers live in `games/service-model/js/tuning.js` (`T`) with switches in `F`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Sidestep and interact presses are buffered for 180 ms. Reach is 2.3 m and favours what the valet faces. Hurt radius is 70% of the body. 1.2 s mercy after a hit. Coyote time and wall moves do not apply: there is no jumping. `js/sim.js` `playerStep`, `interact`, `hurt` |
| Movement | Present. 0.12 s to full speed, 0.08 s to stop, turning twice as fast. Steps up to 0.45 m and slopes are followed. The sidestep covers 3.6 m in 0.28 s and is safe throughout. Carrying slows the valet. `js/sim.js` `playerStep`, `js/collide.js` `move` |
| Response | Present. Fixed 60 Hz steps with capped catch-up; presses are held until a step takes them. Shaped sticks, newest key wins, unsmoothed drag look, a quiet refusal click. Dynamic resolution and automatic quality. `js/main.js` `frame`, `js/input.js`, `js/gfx/quality.js` |
| Impact | Present. 70 ms hit stop, trauma shake, tint, knockback, sparks, rumble. Brief slow motion on a narrow escape. Kept restrained because the valet evades rather than fights. `js/sim.js` `hurt`, `dodged`; `js/view.js` `handle` |
| Animation | Present. Motion-captured locomotion with crossfades, lean, procedural work poses, idle fidgets after 8 s, crowds that keep out of step, heads that turn to the speaker, and posture and gestures that follow the emotion of each voiced line. `js/gfx/actors.js`, `js/act.js` |
| Camera | Present. Frame-rate-safe follow camera that avoids walls and vehicles, pulls back in danger, turns toward the way out when an escape or guided walk begins, widens when hurrying, and cuts to over-the-shoulder shots in conversation. Skippable reveal shots. `js/view.js` `camera`, `js/talkcam.js` |
| Sound | Present. A cue for every verb, four footstep variants with pitch jitter, rising notes for streaks, panned warnings before blasts. Music and ambience duck under speech; fifteen orchestral cues change with the story. `js/cues.js`, `js/audio.js`, `js/synth.js` |
| Fair fights | Present. 550 ms wind-ups and 1.1 s blast markers laid over the ground, the first shot misses, two attackers at a time, pursuers in an escape take turns with an 800 ms lunge shown on the ground and at the screen edge, one last sliver of health, pressure eases up to 25% after failures. `js/sim.js` `foeStep`, `fire`, `pressure` |
| Teaching | Present. The first chapter teaches walking, interacting, carrying, timing and answering in safety. Device-specific hints appear once. A golden trail appears after a scan or 25 s; hints after 60 s or three failures. `js/hud.js` `teach`, `js/view.js` `markers` |
| Mastery | Present. Deterministic movement, retry at the start of the failed task in under a second on a press, the cause shown, 260 ms success and 90 ms perfect windows, a best grade per chapter. `js/sim.js` `choreStep`, `retry` |
| Reward | Present. Rolling score, pickups that drift in, 144 hidden records, occasional commendations for odd jobs, a shared thirty-second bonus, three sizes of fanfare. `js/sim.js` `activate`, `js/rules.js` |
| Interface | Present. Continue is the first button. Lagging health bar, edge markers, autosave at every task and every five seconds, all text docked at the edges, auto-pause, hold to skip, and a task log with recent conversation. `js/hud.js`, `js/main.js` |
| Everyone can play | Present. Key remapping, hold/toggle/always hurrying, hold instead of tapping, gentle mode, 50–100% speed in danger, skipping a task, sliders to zero for shake, flash (effect lights included) and motion with reduced-motion defaults, subtitles, sound captions, interface scale, separate voice volume. `js/ui.js` `settings` |
| Making it good | Present. Timing edges tested, 30, 60 and 144 Hz compared, all 36 chapters played by an autopilot, live tuning through `?debug`. `tests/service-model/sim.test.mjs` |

## Try by hand

- Walk and stop in the manor. `accelS` and `stopS` set the weight; `indoorMps` and `jogMps` the pace.
- Polish the shoes. `choreSweepS`, `choreWindowMs` and `chorePerfectMs` set the timing.
- Listen to a conversation. `voiceGapS` sets the pause between lines and `voiceDuck` how far the music drops.
- If escapes feel unfair, change `lungeGapS`, `lungeWindS`, `chaserMps`, `chaserWindS`, `blastWarnS` or `dodgeCooldownS`.
- If the camera drags, raise `camFollowK`; `camAutoK` sets how firmly it swings behind.

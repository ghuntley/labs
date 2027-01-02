# Shrek the Third · feel review

**Feeling:** A rowdy, big-hearted fairy-tale comedy in which the underdogs take the stage.

Numbers live in `games/shrek-the-third/play/tuning.js` (`TUNE`, with switches in `TUNE.on`), `core/tuning.js` (`T`), `play/games.js` (`GT`) and `audio/mix.js` (`MIX`). `tests/shrek-the-third/play/feel.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time, 130 ms jump buffer, 220 ms action buffer, 0.5 m ledge catch, 0.9 s mercy after a hit, hurtbox at 80%, 1.3 m pickup reach and coins that fly in from 2.6 m. `play/sim.js`, `core/game.js` |
| Movement | Present. 90 ms to full speed, 70 ms to stop, doubled turning, 75% air control, jumps derived from height and time to apex, short hops, faster falls and a hang at the apex. A 340 ms roll cancels attacks. Mud, sand and water change grip. `play/sim.js` |
| Response | Present. Fixed 60 Hz step, movement on the next step, long player wind-ups sped up, a refusal sound when the special is not charged, round dead zone with a shaped curve, newest key wins. `play/sim.js`, `app/input.js` |
| Impact | Present. Hit stop of 40, 85 and 120 ms, hit flash, knockback and launches, trauma shake, vibration, slow motion on perfect dodges and final blows, breakable props that shatter. `play/sim.js`, `play/view.js` |
| Animation | Present. Squash and stretch on jumps and landings, lean into turns, dust on landing, idle fidgets after 7 s, lip sync and expressions driven by each recorded line. `play/sim.js`, `core/actor.js`, `audio/index.js` |
| Camera | Present. Damped follow, slower on the vertical, collision with walls, drift behind a running player after 1.2 s, framing that widens to hold nearby foes, scripted coverage for dialogue. `core/camera.js` |
| Sound | Present. Every line voiced, music and ambience ducked under speech and dipped under big hits, a sound for every verb with pitch variation, pentatonic coin streaks in the key of the score, footsteps by surface and size, brawls that lift the score, rhythm games kept on the beat. `audio/index.js` |
| Fair fights | Present. 0.5–1 s telegraphs drawn on the ground, one to three attackers at a time, 0.6 s grace from off screen, 1.2 s before the first shot, a tougher last fifth of health, attack magnetism, perfect dodges that charge the special, up to 20% relief after repeated failures. `play/sim.js`, `play/tuning.js` |
| Teaching | Present. Device-specific hints, coin trails and goal markers, a repeated hint after 50 s on the same goal, minigames that let the story continue unless a scene says otherwise. `core/game.js`, `play/games.js` |
| Mastery | Present. Perfect windows inside generous ones (80 ms in 200 ms for rhythm), combo counters, three difficulties, checkpoints at every scene, named causes of failure, extra challenges outside the story. `play/games.js`, `play/modes.js` |
| Reward | Present. Rolling score, one hidden golden onion per chapter, stars and tallies after each chapter, hearts that drop more often when hurt, shared Team spirit that pays out Ogre power. `app/hud.js`, `core/session.js` |
| Interface | Present. One press to continue, autosave at every scene, a lagging health bar, all text docked at the edges, hold to skip, auto-pause when hidden, every scene selectable. `app/main.js`, `app/hud.js`, `core/layout.js` |
| Everyone can play | Present. Subtitles with size and background, sound captions, separate voice volume, shake, flash, camera motion and depth of field down to zero, rebinding, hold instead of mashing, hold to combo, toggle running, aim help, vibration toggle, touch and gamepad, Story difficulty, skip any scene. `app/main.js` |
| Skipped | Keeping text away from the edges (the project asks for edge-docked text). Wall jumps, grid movement and lock delay do not apply. Upgrades that unlock over time would fight free scene selection. |

**Try:** In a brawl, `magnetRangeM` and `actionBufferMs` set how sticky and forgiving attacks are, and `foeGapMul` with `diffTokens` set the pressure. While exploring, `jumpHeightM` and `jumpApexSec` shape the jump. `GT.rhythmGoodSec` and `GT.ease` trade generosity for challenge in the minigames.

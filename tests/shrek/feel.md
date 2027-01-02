# Shrek · feel review

**Feeling:** A rowdy, warm-hearted romp through a fairy tale that refuses to behave.

Numbers live in `games/shrek/engine/tune.js` (movement, camera, prompts), `play/tune.js` (brawls, hazards, courses), `realms/swamp/kit/tune.js` (story activities), `anim/index.js` (`FEEL`) and `audio/tune.js`. In the console, `__SHREK__.tune` and `__SHREK__.brawl` change them live. `tests/shrek/engine.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time, 130 ms jump buffer, 220 ms attack buffer, 700 ms mercy after a hit, 1.5 s after a hazard. The hero's body counts for half its width on courses. Missed prompts repeat with a wider window. `play/sim.js`, `play/games.js`, `engine/game.js` `prompt` |
| Movement | Present. Jump set by height (1.15 m) and time to apex (0.38 s), faster fall, short hop, 100 ms to speed and 80 ms to stop, step-up and slope snapping, a dodge roll. Pace scales with body size. `play/sim.js` `drive` |
| Response | Present. Fixed 60 Hz step split evenly across frames, newest direction wins, refusal sounds, optional hold to keep attacking. `app/main.js` `loop`, `app/devices.js` |
| Impact | Present. 55–140 ms hit stop, flash, knockback by weight, trauma shake, slow motion on perfect dodges and the last knockout, thrown foes bowl others over, heavy knockouts send foes sailing, and combos rotate through several strings of moves. `play/sim.js` `hurt` |
| Animation | Present. Motion capture retimed to the hit frame and authored poses solved on each measured body. Lean, bank and landing dip. Each character has resting stances; speakers gesture on the stressed word, listeners glance and nod, lips follow the recording, and hands stay on what they touch or carry. `anim/` |
| Camera | Present. Damped follow, wider lens at speed, a low brawl camera that frames the pair trading blows from the side (`engine/ring.js`), `g.cam.watch` for pursuers. Talk during play is filmed from the front, cutting between the group and the speaker; framed shots avoid walls, trunks and bystanders and keep their subjects in view. `engine/camera.js`, `engine/stroll.js` |
| Sound | Present. Footsteps by surface and size, pitch and gain variation, rising streaks, layered music that follows the action and ducks under speech, reverb per place, vibration on hits. `audio/` |
| Fair fights | Present. 0.65 s telegraphed wind-ups, one to three attackers at a time, waiting foes circle into view and jeer, attackers off screen wait, a perfect dodge empowers the next blow, attack magnetism, one blow from above 35% health never fells. Foe types include armoured brutes, chargers and archers. Blows soften up to 36% after repeated falls. Hazards mostly land beside a runner. `play/sim.js`, `play/games.js` `hazard` |
| Teaching | Present. Prompts name the control for the device in use; after 40 s on one goal a nudge points the way. `engine/game.js`, `app/hud.js` |
| Mastery | Partly. Perfect timing and dodges, combos, three stars per chapter, three challenge levels, a named cause of failure and one-press retry from the scene. Any scene can be skipped. |
| Reward | Present. Rolling score, keepsakes, optional gags, choices remembered in later chapters, a shared fellowship pot. |
| Interface | Present. Words in play stay along the edges (`tests/shrek/tools/overlay.mjs`). Lagging health bar, edge markers, autosave at each scene, auto-pause when hidden, skippable cutscenes. `app/hud.js` |
| Everyone can play | Present. Rebinding, touch and gamepad, shake, flash, camera motion and depth of field down to zero, game speed, assists, toggle run, subtitles with size, sound captions, separate voice volume, a log of recent lines. |
| Skipped | Wall jumps, ledge catches and grid rules: there is no precision platforming. |

**Try:** In *The Tournament*, chain three hits, roll through a wind-up and throw a knight into his friends. If combos drop, raise `bufferMs`; if blows feel light, raise `heavyStopMs`; if crowds overwhelm, lower `tokens`. In *Layers*, if the walking camera cuts too often, raise `strollCutSec`.

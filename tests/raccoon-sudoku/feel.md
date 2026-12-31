# Paw Pop Sudoku · feel review

A careful deduction should feel like pulling the string on a water balloon: quiet concentration, a pop, and a mischievous choice.

The five high-frequency priorities are direct selection, reversible notes, no dropped digit on a quick second tap, precise aim before release, and a clear way back to the puzzle. Paths below are relative to `games/raccoon-sudoku/`.

| Pattern | Status and evidence |
| --- | --- |
| Forgiveness | Present: drag to correct a cell, cancel a shot outside the grid, 250 ms buffer, 4 s protection. `js/main.js:297,379`, `js/battle.js:74` |
| Movement | Present for a grid: instant cursor, wrap in both axes, native key repeat. No physics or inertia. `js/main.js:416` |
| Response | Present: pointer-down pad, tentative network digit, one acknowledged action at a time, audible refusal. `js/main.js:297,385` |
| Impact | Present: coordinated sound, cell-local flash, ink, reaction and optional board kick. No hit-stop in a live race. `js/view.js:125`, `js/main.js:277` |
| Animation | Present: ear, tail and eye loops separate from reaction poses; the hit target never moves with a mascot. `js/art.js:37,78`, `style.css:72` |
| Camera | Fixed. Show both grids side by side or retain opponent progress while switching on phones. `js/view.js:68`, `style.css:164` |
| Sound | Present: pitched combo, ping, bonk, ducking, two music tempos, gesture unlock and mute. `js/audio.js:6,33,65` |
| Fair fights | Present: private, equivalent puzzles, shielded hits, clipped preview, no hidden compensation. CPU reads its own sonar and telegraphs. `js/sudoku.js:49`, `js/battle.js:74,118`, `js/solo.js:21` |
| Teaching | Present: start on a forced single, prompt two correct digits, show cost, explain sonar. `js/main.js:98`, `js/view.js:98`, `index.html:78` |
| Mastery | Present: streaks, line stacking, singles vs area attacks, instant solo replay. `js/battle.js:52`, `js/main.js:92` |
| Reward | Present: correct pop, combo pose, match fanfare/confetti and personal round recap. `js/main.js:211,243` |
| Interface | Present: one-tap solo, modal pause, separate room flow, no clock freeze online. `js/main.js:77,115,148` |
| Everyone can play | Partial: keyboard and touch, signs as well as colour, reduced motion, zero shake/flash, AI pace and note assistance. No remapping. `index.html:88`, `js/main.js:9,416` |
| Making it good | Timing boundaries, CPU at 30/60/144 Hz, two browser profiles, mobile gesture checks and complete Bombadil solves. `battle.test.mjs`, `browser.mjs`, `flow.spec.ts` here. |

## Try by hand

1. Slide a thumb from a clue to a gap, add two notes with the other thumb and erase one. Switch to digits. The cursor must not drift with release.
2. Place two digits close together, then enter the third near the combo deadline. If an old input fires too late, lower `feel.bufferMs` in `js/tuning.js`.
3. Save five charges. Hold and drag a splash into a corner; only four cells should light. Slide off to cancel. Fire on `!` after a miss.
4. When Mochi takes aim, watch the next ink splash. Verify that one solve clears the ink but not the shield. Compare with shake and flash both set to zero. Adjust `feel.aiMoveS` or `feel.aiRestS` for pressure.
5. Background during solo, resume, win and immediately replay. Repeat online: the opponent and server clocks must keep going. Emulation does not measure real iPhone latency.

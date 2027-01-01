# Atomic Bomberman · hand checks

**Feeling:** Loud, crowded cartoon chaos where one well-placed bomb sets off half the arena and everybody yells.

Priorities: instant movement, forgiving corners, bombs that land when pressed, readable blasts, and deaths worth laughing at. Paths are relative to `games/atomic-bomberman/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present: turns pressed early or late slide into the lane, held-diagonal assist, 180 ms bomb buffer. `core/sim.js:252–309,652`, `core/tuning.js` |
| Movement | Present: instant start and stop as in the original; only the ice rink glides. `core/sim.js:838–880` |
| Response | Present: fixed 60 Hz steps with interpolation, newest key wins, refusal click, local prediction online. `client/input.js:78`, `client/net.js:123`, `client/main.js:666` |
| Impact | Present: trauma shake, hit stop on your own death, slow motion on the last kill, debris, scorch marks, layered blast sound. `client/view.js:102`, `client/main.js:651–664` |
| Animation | Present: 77 baked poses, spring squash, lean, panic when trapped, fidgets, nine death styles. `client/view.js:181,561`, `tests/atomic-bomberman/art/bomber.py` |
| Camera | Not suitable: the whole arena stays in view, as in the original. `client/main.js:105` |
| Sound | Present: varied and panned effects, voice limits, rising pickup pitch, per-arena music, hurry music, ducking, prioritised announcer. `client/audio.js:60–160`, `client/director.js`, `client/synth.js` |
| Fair fights | Present: bombs pulse faster near detonation, landing marks for throws, warning on the next walls, one shared rule set. `client/view.js:310–336` |
| Teaching | Present: attract-mode demo, opening hint, first-pickup hints, idle nudge, illustrated help. `client/main.js:486` |
| Mastery | Present: deterministic rules, three bot levels that read chain reactions and set traps. `core/bots.js:36,238` |
| Reward | Present: multi-kill calls, scattered loot from the fallen, revenge revive, trophies, golden rematch bonus. `core/sim.js:773`, `client/main.js:305` |
| Interface | Present: one press to play, skippable outro, fast-forward after a knockout, keyboard and pad menus. `client/main.js` |
| Everyone can play | Present: rebinding, captions, shake and flash to zero, reduced motion, blast preview, player symbols, slower game speed. `client/main.js:518` |
| Making it good | Partly present: tuning and switches in `core/tuning.js`; cached sprites and adaptive resolution. `client/view.js:391`, `client/main.js:731` |

Skipped on purpose: acceleration curves and mercy invincibility, which fight precise grid play.

## Try by hand

- Run along the top row and press down a little early. If turns feel sticky or loose, change `cornerAssistCells` and `cornerSlideFactor`.
- Tap Bomb just before your last bomb explodes (`bombBufferSec`).
- If the opening feels cramped, compare `fuseSec` (2.2 s here, 2.0 s in 1997) with `walkCellsPerSec`.
- On a phone, roll the thumb around the stick. Tune `stickDeadZone` and `stickHysteresis`.
- Set off a long chain with shake and flash at full, then at zero.

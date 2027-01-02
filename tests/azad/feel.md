# Azad · feel review

**Feeling:** Walk among towering, weighty pieces and out-think an empire, with every consequence laid out before you commit.

Numbers live in `games/azad/js/tuning.js` (`T`), switches in `ON`. `tests/azad/feel.test.mjs` checks the timing and movement rules. In a page opened with `?debug`, `AZAD.T` and `AZAD.ON` can be changed live.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Plain moves can be taken back, and every move in a set piece. Pieces have a generous pick radius, 35% wider on touch, and a near miss over reachable ground counts as the ground. A tap or "next piece" made during an animation is held for 600 ms and dropped on pause. Ending a turn is ignored for 350 ms after the turn arrives. Optional confirmation of each move. `js/session.js`, `js/game.js`, `js/gfx/pieces.js` |
| Movement | Present. Walking reaches speed in about 0.2 s and stops sooner, eases up terraces, and covers the same ground at 30, 60 and 144 Hz. `js/rig.js` |
| Response | Present. Selection sounds and lifts on the next frame, refused orders buzz and say why, sticks are shaped, the newest key wins, resolution drops before frames do. Your own strikes wind up in 80 ms, a rival's in 300 ms. `js/input.js`, `js/gfx/renderer.js` |
| Impact | Present. 70 ms hit stop (140 ms on a kill), flash, recoil, directional sparks, trauma shake, slow motion when a premise falls, scorch marks that stay on the board. A destroyed machine breaks into chunks of its own model that fly with the blow and settle; a living piece topples and dissolves. `js/stage.js`, `js/fracture.js`, `js/gfx/wreck.js`, `js/gfx/board.js` |
| Animation | Present. Pieces lift, lean, arc and land with squash and dust; shaken pieces tremble and spent ones dim; biotechs breathe. People blend between clips, gesture with the mood of a line, look at each other and move their mouths with the voice. `js/gfx/pieces.js`, `js/gfx/actors.js`, `js/director.js` |
| Camera | Present. Over-the-shoulder view on foot and a damped high seat, blended in 0.7 s. The eye stays inside each hall's walls and roof, follows the action from the seat, and frames whoever speaks. `js/rig.js`, `js/director.js` |
| Sound | Present. A cue for each verb with slight pitch variation, a rising scale for ground claimed in succession, a second layer of score that swells as the game goes on, ambience per hall, and music ducked under voices. `js/synth.js`, `js/audio.js` |
| Fair fights | Present. Every clash shows its modifiers, damage range and odds before you strike. Threats can be shown on the board. Five AI levels and several temperaments; the top two play out your reply to each plan they consider, thinking in short slices so the picture never stalls. Repeated defeats in the story ease the table; free play and live play never do. `js/session.js`, `core/ai.js`, `js/campaign.js` |
| Teaching | Present. Twenty-one voiced lessons, each adding one idea on a safe board, with device-specific prompts, a retry on failure and advice after two misses. Advice is offered after 45 s idle. `js/tutorial.js` |
| Mastery | Present. Twelve one-turn set pieces, deterministic rules, one-press retry, three challenge levels, and standings that show where the points went. |
| Reward | Present. Rolling scores, pillars of light on taken crux-points, fanfares, advantage carried from lesser games, ticks on finished chapters and set pieces. |
| Interface | Present. All text over the board stays at the edges. Morale rings with a lagging bar and sigils sit on the board itself. One press starts play, progress saves after every order, rivals can be hurried and dialogue skipped. `js/hud.js`, `style.css` |
| Everyone can play | Present. Full touch, mouse and keyboard control, partial gamepad support. Rebinding, toggle run, subtitles, separate voice volume, interface size, shake and flash to zero, vibration and camera sway off, a high-contrast palette, sigils beside every colour. |
| Skipped | Jumping, dodging and other action-game timing. Hidden help and rubber banding, which would cheapen a game of judgement. |

**Try:** Walk onto the board and move a few pieces. If walking feels floaty raise `accelPerS` and `stopPerS`; if pieces drift, lower `moveMaxS`. `hitStopMs` and `traumaKill` set the weight of a kill, `burstMps` and `debrisS` how far wreckage flies and how long it lies, and `aiGapMs` the pace of rivals' turns.

# Spaceballs · feel review

**Feeling:** You are inside a lovingly built space epic that keeps falling apart around you, and you are the one who lands the joke.

Numbers live in `games/spaceballs/js/core/tuning.js` (`T`, `ON`, `DIFF`) and, for set pieces, `js/play/tuning.js` (`FEEL`, `SWITCH`). Bodies, faces, craft and effects have their own in `js/anim/tune.js`, `js/cast/tune.js`, `js/fleet/feel.js` and `js/fx/tuning.js`. `tests/spaceballs/core.test.mjs`, `tests/spaceballs/play/*.test.mjs` and `tests/spaceballs/anim/anim.test.mjs` check the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer on interactions and attacks. A punchline accepts presses from 450 ms early to 700 ms late and always plays. 80 ms late grace on parries, 100 ms coyote time and 150 ms buffer in chases, 300 ms grace at the edge of a tipping load, 900 ms mercy after a hit, a hurtbox smaller than the ship and rings that catch wider than they look. `core/game.js`, `play/duel.js`, `play/fly.js` |
| Movement | Present. 100 ms to full speed and 70 ms to stop on foot, 120 ms and 100 ms in flight with banking, barrel rolls and boost. Paths route around walls. `core/actor.js`, `core/world.js`, `play/fly.js` |
| Response | Present. Fixed 60 Hz step, shaped stick, refusal sounds, dynamic resolution. Attacks land within 90 ms. `app/session.js`, `app/controls.js`, `app/main.js` `adapt` |
| Impact | Present. Hit stop of 45 to 140 ms by weight, trauma shake, knockback, hit flash, sparks, pratfalls and slow motion on the finishing blow. `play/util.js`, `play/view/` |
| Animation | Present. Motion capture blended by speed, feet planted on slopes, cross-fades, a manner for each lead, gestures and expressions chosen from each line's direction, eyes that follow the speaker, lips driven by the recording 40 ms ahead of the sound, springs on ears, tails and capes. Checked at 30 and 144 Hz. `anim/`, `app/voice.js` |
| Camera | Present. Damped follow with wall collision, wider lens on boost, side-on framing that holds both duellists. Dialogue is covered automatically from one side of the line, finds a clear vantage past walls and heads, and holds each shot at least 1.6 s. `core/camera.js`, `core/game.js` |
| Sound | Present. Every line voiced and directed. Interruptions overlap by 120 ms, awkward pauses hold 850 ms and punchlines get 550 ms for the laugh. Music and ambience duck under speech. Several takes per effect, rising pitch on streaks, an intensity layer in the score, hard cuts for gags and a live band locked to rhythm games. `audio/`, `app/voice.js` |
| Fair fights | Present. 0.7 to 1 s wind-ups, two attackers at a time, a free first miss, gentler damage on the last quarter of health, aim assist widened for touch, magnetism in melee, warnings before gusts and surges. `play/fight.js`, `play/duel.js`, `play/aim.js` |
| Teaching | Present. Each set piece opens with its goal and a hint, labels the buttons for the device in hand, and repeats the hint after three misses or nine idle seconds. `?play=<id>` opens any set piece on its own. `play/util.js`, `app/hud.js` |
| Mastery | Present. Perfect, good and passable grades on every beat and set piece. The clapperboard names what went wrong and the scene restarts after 1.6 s or on a press. Each retake eases damage by 15%, up to 45%, and after three the set piece cannot fail. Any scene can be skipped. |
| Reward | Present. Spacebucks for every landed line, 10% more per step of a streak, one hidden piece of merchandise per chapter, up to three stars per chapter, and shared ovations with the live audience. |
| Interface | Present. One press to continue, dialogue paced by the voice, wordless markers over the world and at the screen edge, auto-pause and autosave when hidden. All words keep to the edges. `app/hud.js` |
| Everyone can play | Present. Subtitles with size control, separate voice, music and effects volume, shake, flash and camera motion down to zero, vibration toggle, rebinding, touch and gamepad, three difficulties, timing assist, hold instead of mashing, and the option to turn punchline timing off. |
| Skipped | Wall jumps, ledge catches, grid movement and lock delay: there is no platforming or puzzle grid. Punishing a missed punchline: the joke has to land for the film to go on. |

**Try:** Open `?ch=arrival&scene=2` and land a few punchlines. `beatLeadS` sets how long the ring takes to close and `beatPerfectS` how exact a perfect press must be. `gapS` and `holdAfterBeatS` set the pace of the comedy. Open `?play=duel` and change `FEEL.duel.parryS` or `FEEL.duel.windS` if parrying feels tight or loose. In `?play=fly`, `FEEL.fly.steerK` sets how quickly the ship crosses the screen.

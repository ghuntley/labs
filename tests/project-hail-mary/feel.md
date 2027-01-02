# Project Hail Mary · feel review

**Feeling:** Two curious strangers working out how to understand each other and save their stars, where every wrong guess teaches something.

Priorities: chords that answer at once, experiments that are cheap to try, a partner who keeps pace, and dialogue that plays like a full-cast audiobook. Numbers live in `games/project-hail-mary/core/tuning.js` (`T`) with switches in `FEEL`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. A press made during a short animation is buffered for 450 ms, and a step pressed early on a grid is kept. Picking in the scene forgives 30 px with a mouse and 46 px by touch. Timing checks accept 170 ms either side, with 50 ms more for late presses, and widen after each miss. A double click cannot count as two mistakes. A 120 ms guard stops one press skipping two lines. Words and chords can be taken back. `core/feel.js`, `js/play/view.js` `pickAt`, `js/play/path.js` `go` |
| Movement | Present for a puzzle game. Walkers ease from cell to cell and bump against walls, craft coast along eased legs, needles and dials settle smoothly. Characters walk, float and turn. Jumping and combat movement do not apply. `js/play/path.js` `frame`, `js/play/fly.js` `frame`, `js/gfx/actors.js` |
| Response | Present. Tone keys, dial steps and timing presses act on pointer down. Refused actions sound and explain. Holding a dial button repeats. Controls that have not changed are left in place, so a redraw never swallows a press. Dynamic resolution and shedding of costly effects protect frame rate. `js/play/controls.js` `bindPress`, `js/ui.js` `refill`, `js/main.js` `adapt` |
| Impact | Present, kept light. Success brings a ring, sparks and a chime; a mistake wobbles the object, tints the screen edge, adds a little trauma shake and a 60 ms freeze. Burns kick the craft. Solved things stay changed. `js/play/game.js` `handle`, `js/play/lab.js` `event` |
| Animation | Present. Rocky walks on five legs, gestures with his claws and reacts to right and wrong answers. Heads turn to the speaker, mouths follow the recorded voice, faces and gestures follow each line's emotion. Specimens drift and apparatus idles. `js/gfx/rocky.js`, `js/gfx/actors.js` `mood`, `js/gfx/scene.js` `speak` |
| Camera | Present. Frame-rate-safe follow, a short opening sweep, rotating shots of the speaker and a slow drift. Each puzzle is fitted into the space the interface leaves free and refitted when a device turns. Wide boards stand on end on upright phones. Dragging in a story scene takes over the camera. `js/play/game.js` `reframe`, `js/gfx/scene.js` `frame` |
| Sound | Present. A cue per verb with pitch jitter, rising pitch for streaks and dials, per-place ambience and score. Eridian chords have their own bus that stays audible with effects turned down. Score and effects duck under voices and release slowly. `js/audio.js`, `js/voice.js`, `js/synth.js` |
| Fair fights | Not suitable as combat. In its place: no story puzzle can be lost outright, every mistake says why, burns preview where they lead and breeding shows the odds on each tank. Live play has no hidden help. `core/play/grow.js` `odds`, `js/play/fly.js` `preview` |
| Teaching | Present. The first chords outline their keys, each kind of puzzle opens with a simple case, and each stage states its goal. The hint button nudges after 22 s idle, and repeated misses in conversation bring a hint unasked. `js/play/talk.js` `draw`, `js/play/game.js` `hint` |
| Mastery | Present. Seeded rules, restart from the pause menu, a checkpoint at every stage, three difficulties, three stars for a clean solve, and any story puzzle can be skipped. `js/play/game.js` `restart` |
| Reward | Present. Learned words fill a dictionary that can be played back, notebook pages unlock, scores roll up, and a finished shift can set a best. `js/menus.js` `codex`, `js/modes.js` `ended` |
| Interface | Present. Continue is the first button. All text docks to the edges: goal and subtitles above, prompts and controls below, or on the flanks of a phone held sideways. The scene carries only wordless marks. Progress saves on every line and every move. Skip, replay, a log of earlier lines that can be heard again, and auto-advance. `js/director.js`, `core/resume.js`, `layout.mjs` |
| Everyone can play | Present. Key remapping, gamepad, chords drawn by position as well as colour, sliders to zero for shake, flash and camera motion with reduced-motion defaults, interface scale, text speed, separate voice, music and effects volume, sound captions, vibration toggle. Relaxed play removes timing and holds. Subtitles are always shown. `js/menus.js` `settings`, `style.css` |
| Making it good | Present. Timing edges tested at 30, 60 and 144 Hz; every stage is solved by an autopilot and through real input; live tuning through `?debug`. `tests/project-hail-mary/*.test.mjs`, `hands-all.mjs` |

## Try by hand

- Listen to the first chapter. `voiceGapS` sets the pause between lines and `voiceDuck` how far the music drops.
- Trade words with Rocky. `chordGapS` sets the pace of Eridian speech and `roundGapS` the pause after a right answer.
- Time a fall or haul a line. `beatGoodS`, `beatGraceS` and `holdZone` set how forgiving it is; `longPressS` divides short from long.
- Watch the computer partner. `aiThinkS` and `aiStepS` set its pace.
- Tap a crowded microscope on a phone. `pickSlopTouchPx` and `driftUnits` trade precision for forgiveness.

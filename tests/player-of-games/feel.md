# The Player of Games · feel review

**Feeling:** Sit inside a performed novel and out-think an empire, one weighty, deliberate move at a time.

Priorities: moves that are easy to read and safe to try, captures that land, opponents that keep the pace up, and dialogue that plays like a full-cast audiobook. Numbers live in `games/player-of-games/core/tuning.js` (`T`) with switches in `FEEL`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Clicks made during an animation are buffered for 600 ms. Picking prefers legal targets and forgives 0.35 m of slop. Risky moves on touch ask for a second tap. Moves that revealed nothing can be undone. A 120 ms guard stops one press skipping two lines. Coyote time and jump rules do not apply. `core/feel.js`, `js/play/azad.js` `press`, `cellAt` |
| Movement | Present for a board game. Pieces hop hex by hex with easing, lean and a landing squash; heavy pieces move slower. Characters walk and turn smoothly. `js/gfx/board.js` `walk`, `js/gfx/actors.js` |
| Response | Present. Selection lifts the piece and sounds on the same frame. Refused actions sound. Turns end by themselves when nothing is left. Queued live events play faster. Dynamic resolution and shedding of costly effects protect frame rate. `js/play/azad.js` `command`, `js/main.js` `adapt` |
| Impact | Present. Wind-up, lunge, 70–130 ms hit stop, flash, knockback, sparks, light, shock ring, trauma shake and the two totals reported at the edge. Captures add debris; a fallen Premise adds slow motion and a pillar of light. Burnt and flooded ground stays changed. `js/gfx/board.js` `event`, `cardFx` |
| Animation | Present. Idle motion on pieces, drones and bystanders. Heads turn to the speaker, mouths follow the recorded voice, faces, gestures and drone auras follow each line's emotion. Each character has a habitual stance, and the cast spreads out so nobody hides another. `js/gfx/people.js`, `js/gfx/actors.js` `mood`, `js/gfx/scene.js` `speak`, `arrange` |
| Camera | Present. Frame-rate-safe follow, an opening sweep, gentle drift toward the action, framing of the speaker. The board is fitted into the space the interface leaves free, and refitted when a device turns. On an upright phone, encounters come closer and follow the acting character, with anything off screen marked at the edge. Any manual move takes over. `js/play/session.js` `home`, `reframe`, `follow`, `js/play/tactics.js` `watch` |
| Sound | Present. A cue per verb with pitch jitter, distinct cues for each element and for ambushes, per-place ambience and score. Voices have their own bus; score and effects duck under them and release slowly. `js/audio.js`, `js/voice.js`, `js/synth.js` |
| Fair fights | Present. Encounters mark every strike a turn ahead. Selecting an enemy shows its reach. Seven opponent styles and seven piece roles. Retries in the campaign ease the opposition. Live play has no hidden help. `core/tactics.js`, `core/ai.js`, `core/campaign.js` |
| Teaching | Present. The ship's voiced lesson introduces one rule a round. Device-specific prompts, ready markers in early rounds, a hint button that nudges after 25 s idle. `js/play/azad.js` `coach`, `hint` |
| Mastery | Present. Seeded rules, one-press retry, checkpoints before every game, three difficulties, Story mode that can skip any game. `js/director.js` `play` |
| Reward | Present. Rolling scores, studies drafted after wins, rating and ranks, renown unlocks, laurels, codex pages, choices with visible costs. `core/meta.js`, `js/panels.js` |
| Interface | Present. Continue is the first button. All text docks to the edges: scores, subtitles and announcements above, prompts, details and cards below, or on the flanks of a phone held sideways. The board carries only wordless marks, such as a gauge of the odds over each target, while exact odds are listed in the corner panel. Briefings and results stand at the side. Progress saves on every line and every move. Skip, replay, a log of earlier lines that can be heard again, auto-advance and faster play. `js/ui.js`, `js/director.js`, `core/resume.js`, `layout.mjs` |
| Everyone can play | Present. Key remapping, gamepad, team symbols, sliders to zero for shake, flash and camera motion with reduced-motion defaults, interface scale, text speed, separate voice, music and effects volume, sound captions, vibration toggle. Subtitles are always shown. Layouts for phones, tablets and desktops in both orientations, tested in Chromium and WebKit; on touch, anything explained only by hovering can be tapped to read. `js/menus.js` `settings`, `style.css` |
| Making it good | Present. Timing edges tested at 30, 60 and 144 Hz; every match, game and encounter is won by an autopilot; live tuning through `?debug`. `tests/player-of-games/*.test.mjs` |

## Try by hand

- Listen to the first chapter. `voiceGapS` sets the pause between lines and `voiceDuck` how far the music drops.
- Take a piece. `hitStopHeavyS`, `lungeS` and `shakeTake` set the weight of a capture.
- Watch an opponent's turn. `aiThinkS` and `aiGapS` set the pace; `hexStepS` sets walking speed.
- Tap a crowded board on a phone. `pickSlopM` and `dragStartPx` trade precision for forgiveness.
- Play an encounter on an upright phone. `tacHexPx` sets how large the hexes are.

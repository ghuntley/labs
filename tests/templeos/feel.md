# TempleOS: The Third Temple · feel review

**Feeling:** Wander a warm, golden temple built around one person's operating system, and dip into any of its programs for a minute of play.

Priorities: walking that answers at once, one press into any program, fair and readable fights in the action games, and a clear sense of progress. Numbers live in `games/templeos/core/tuning.js` (`T` for shared feel, `G` for each program, `LOOK` for rendering effects).

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 100 ms coyote time and 120 ms jump buffering, 250 ms attack buffering in the dungeons, corner sliding in DunGen, a 70% hurtbox and 160% pickup reach, 1 s mercy after a hit. `core/sim.js` `jumpStep`, `Buffer`, `hurt` |
| Movement | Present. 100 ms to full speed, 70 ms to stop, doubled turn rate. Jumps are defined by height and time, cut short on release and fall 1.7x faster. Walkers snap to terrain. `core/sim.js` `walk`, `jumpStep` |
| Response | Present. Fixed 60 Hz steps with capped catch-up, presses queued so none are lost, newest direction wins, round dead zone and curve on the touch stick, a refusal sound for impossible actions, dynamic resolution on Auto, which also drops the costliest light and lens passes. `js/input.js`, `js/gfx/renderer.js` `adapt` |
| Impact | Present. Trauma shake, 80 ms hit flash, 60–110 ms hit stop on kills, muzzle flashes, oversized tracers in distinct colours, burning wrecks, slow motion at the end of a run. `js/gfx/view.js` `event`, `js/main.js` `handle` |
| Animation | Present. Blended motion capture, procedural overlays for waving, cheering and shivering, idle loops, heads that turn toward the player, dust on landing, swaying foliage, flickering lamps, banking aircraft. `js/gfx/people.js`, `core/hub.js` `animate` |
| Camera | Present. Exponential smoothing, look-ahead, clamping inside the hall, framing that fits the arena and makes room for side panels, speed-widened lens, a skippable opening shot in AfterEgypt. Depth of field keeps a wide sharp band around the subject, eases focus at 5/s and blurs at most 3.5 px at 1080p in play. `js/gfx/view.js` `camera`, `js/gfx/post.js` `lens` |
| Sound | Present. About sixty synthesized cues with pitch jitter, rising pickup notes, ducking, a limit on repeats, each game's own melody arranged for its mood, and ambience per place. Voiced lines lower music by 6 dB and release slowly, fade out over 80 ms when cut, wait their turn or give way, and barks repeat at most every 6 s. Scenes in AfterEgypt stretch to fit their lines. Sung hymns start on the same audio clock as their accompaniment, whose lead drops under the singer and returns in the gaps. God's voice sits in a hall of its own, and runs of oracle words fall in groups of four with a breath between. `js/synth.js`, `js/audio.js`, `js/voice.js` |
| Fair fights | Present. 600 ms telegraphs, a grace period before the first shot, at most two attackers, touch aim assist, 6% rubber banding in Varoom. `core/games/war.js`, `roam.js`, `race.js` |
| Teaching | Present. A safe hub, golden arrows to the next tour stop, colour-coded gates, a one-line hint per program that returns after 25 idle seconds, and ten guided HolyC lessons. `core/hub.js`, `js/hud.js`, `core/shell.js` |
| Mastery | Present. Seeded deterministic simulations, one-press retry (R), a reason and tip on every loss (spoken at most once in two minutes), three stars per program, personal bests. AfterEgypt deeds are kept as they are done. `js/main.js` `finish` |
| Reward | Present. Score popups, count-up, staggered stars, seals that light lamps along the temple floor, a shared altar fire that blazes when full. `js/main.js` `seal`, `onBlaze` |
| Interface | Partly present. All text sits in docks at the screen edges; markers in the world are symbols explained in a corner legend, and long captions are paged. One press to enter, searchable launcher from anywhere (Tab), off-screen markers, move previews and undo in board games, auto-save and auto-pause, and Continue returns to the same spot, page or moment in a game (`core/resume.js`). Health bars have no trailing drain. `js/hud.js` |
| Everyone can play | Partly present. Subtitles with the speaker's name on a solid background, kept for speech-only lines when the sound is off; a voice volume slider. Sliders to zero for shake, flash and camera motion with reduced-motion defaults, and for depth of field, flashes capped below three a second, vibration toggle, assist mode, game speed down to 50%, interface scale, invert and sensitivity, touch, gamepad and alternate keys. No free remapping. `js/main.js` `settings` |
| Making it good | Present. Timing edges tested, every program won by a scripted player and fuzzed with random input, live tuning through `?debug` (`TOS.T`, `TOS.LOOK`). `tests/templeos/sim.test.mjs` |

## Try by hand

- Walk and turn in the court. `accelSec`, `stopSec` and `camFollowPerSec` set the weight.
- Fight in ZoneOut or Castle Frankenstein. `telegraphSec` and `maxAttackers` set how fair it feels.
- Listen through a game with music on. `voiceDuck` and `voiceDuckSfx` set how far the mix drops under speech.
- Play a hymn in the JukeBox. `singGain` and `singLeadDuck` set the balance of singer and instruments.
- Ask the oracle for many words. `wordGapSec` and `wordBreathSec` set the pace, `godHall` the size of the hall.
- Stand close to a wall corner in the court. `LOOK.relief`, `LOOK.weathering` and `LOOK.dofMaxPx` set how deep the stone, the dirt and the blur go.
- If a program drags or ends too soon, change its goal or par in `G`.

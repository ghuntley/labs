# Gambitfall · feel checks

**Feeling:** a heavy, carved chess piece that answers instantly and strikes with the geometry of chess at the pace of a battle arena.

Priorities, in order of how often they happen: moving and attacking, gambits, abilities. Paths are relative to `games/chess-dota/`. Feel numbers live in `js/tuning.js` (`F.on` switches individual patterns); match rules live in `core/rules.js`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Early ability and gambit presses are buffered (`bufferMs`, `R.bufferSec`) and cleared on death and pause. Gambits snap to the nearest legal square and prefer a capture near the aim. Padded picking, touch aim assist, generous capture radius, brief protection for late joiners. `core/chess.js` `chooseGambit`, `js/game.js` `use`, `pick`, `autoAim` |
| Movement | Present. Instant start and stop, smoothed A* with wall sliding and stuck recovery, creeps yield to heroes, gambits as burst moves that chain into attacks. `core/map.js`, `core/sim.js` `stepHero`, `gambit`, `separate` |
| Response | Present. Orders fire on press with a marker and knock; fixed 20 Hz simulation with interpolation; online movement and gambits are predicted locally; refusals explain themselves; shaped stick; hold to keep moving; adaptive resolution. `js/input.js`, `js/session.js` `Pilot`, `js/main.js` |
| Impact | Present. Hit flash, short visual hit stop on crits and captures, trauma shake, knock and lunge, directional sparks, scorch and cracks, toppling deaths, slow motion on checkmate. `js/scene.js` `event`, `onDeath`, `blastFx` |
| Animation | Present. Spring squash and stretch, hopping gait, lean, swing and cast poses, trailing capes, idle breathing, dust. `js/gfx.js` `ANIM`, `js/scene.js` `drawEnts` |
| Camera | Present. Frame-rate-safe follow with lookahead, eased zoom, wider portrait view, glide to the fallen King, cutaway for occluding towers. `js/game.js` `update`, `js/scene.js` `updateCamera` |
| Sound | Present. A cue for every verb and ability, pitch jitter, voice limits, rising coin pitch, ducking, music layered by battle heat on bar lines, haptics. `js/synth.js`, `js/audio.js` |
| Fair fights | Present. Mirrored board, telegraphed area attacks, tower range rings and lock beams, escalating tower fire, comeback gold, backdoor protection, time trouble. `core/map.js`, `core/sim.js` `zone`, `js/scene.js` `drawZones` |
| Teaching | Present. Seven skippable objectives with arrows, situational advice, gold squares that show where to give check, last-hit markers, tooltips, a full guide. `js/guide.js`, `js/game.js` `drawIntent` |
| Mastery | Present. Threat bonus on controlled squares, forks, captures, blocking check, talents, 19 items, four bot levels, manual skill points. `core/data.js`, `core/sim.js` `stepKing` |
| Reward | Present. Rolling gold, level-up pillars, multi-kill calls, runes, the Automaton's aegis, piece mastery and ranks, a lesson after each match, a leaderboard. `js/main.js` `finish`, `js/records.js` |
| Interface | Present. One press to play, lagging health bars, quick buy, status on the pieces, siege meter, skippable finale. `js/hud.js` |
| Everyone can play | Present. Rebinding, automatic levelling and shopping, slower speed and reinforced court, shake and flash to zero, high-contrast palette, shape-coded foes, captions, interface scale, touch and gamepad. `js/main.js` `showSettings` |
| Making it good | Present. Headless bot-versus-bot balance runs, deterministic replays, frame stepping and slow motion in `?trailer=1`. `tests/chess-dota/sim.test.mjs`, `js/trailer.js` |

## Try by hand

- Click around and pick off pawns. `pickPadPx` and `touchPickPadPx` set how forgiving clicks are.
- Chain gambits. `gambitSnap`, `captureRadius` and `gambitRechargeSec` in `core/rules.js` set how they land.
- If presses feel dropped, raise `bufferMs`. If the camera drifts, lower `camLookahead` or raise `camFollowK`.
- If big fights get noisy, lower `traumaUlt`, `hitFlashSec` or `maxVoices`.
- If checkmate comes too easily or rarely, change `mateHoldSec` and `kingHp` in `core/rules.js`. `LEVELS` in `core/bots.js` sets each difficulty.

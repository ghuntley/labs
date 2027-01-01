# Crownswell · feel checks

**Feeling:** a commander who bends the sea itself, with every order answered at once and every battle readable.

Priorities, in order of how often they happen: selecting and ordering units, training and building, casting powers. Paths are relative to `games/rts-revival/`. Feel numbers live in `js/tuning.js` (`F.on` switches individual patterns); match rules live in `core/rules.js`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Padded picking, near misses on enemies still attack, buildings nudge onto legal ground, locked units open the missing building, outposts send a scout ahead, full refunds while building. `js/game.js` `pick`, `command`, `site`, `train`, `confirmBuild` |
| Movement | Present. Smoothed A* with clearance for big units, formations with front-liners ahead, shared trunk paths, yielding crowds, stuck recovery, smart engage. `core/nav.js`, `core/sim.js` `groupMove`, `separate`, `crowded`; `js/game.js` `engages` |
| Response | Present. Orders fire on press with an instant marker and cue, queued waypoints, newest pan key wins, refusals explain themselves, adaptive resolution. `js/input.js`, `js/game.js` `refuse`, `js/main.js` |
| Impact | Present. Hit flashes, recoil, lunge and knock, debris, scorch, trauma shake scaled by distance, slow motion on the final blow. Hit stop skipped: freezing a whole army fights the flow. `js/scene.js` |
| Animation | Present. Walk cycles, attack swings, banners, idle breathing, spawn pops, buildings rising from the ground, causeways heaving up. `js/gfx.js`, `js/scene.js` `drawEnts` |
| Camera | Present. Eased panning, zoom toward the cursor, touch inertia, glides to alerts, skippable opening sweep, wider view on portrait screens. `js/game.js` `camera`, `js/scene.js` `updateCamera` |
| Sound | Present. Per-faction acknowledgements and weapons, pitch jitter, voice limits, rising salvage pitch, ducking, music layered by battle heat on bar lines. `js/synth.js`, `js/audio.js` |
| Fair fights | Present. Symmetric maps, shared doctrine drafts, telegraphed powers, ten-second tide warnings, off-screen alerts, fog-limited AI, Second Wind comeback, gentle openings on lower levels. `core/map.js`, `core/ai.js`, `js/scene.js` `drawZones` |
| Teaching | Present. Nine skippable objectives with world beacons and edge arrows, an advisor for stalled players, counter hints, tooltips, a field guide. `js/guide.js`, `js/hud.js` |
| Mastery | Present. Counters, flanking over raised land, tide timing, control groups, focus fire, doctrines, four AI levels and a six-rival Gauntlet, one-press rematch. `core/data.js`, `js/records.js` |
| Reward | Present. Rolling resources, salvage, treasure, veteran ranks, capture fanfares, an army chart and a lesson after each battle, a leaderboard. `js/main.js` `finish` |
| Interface | Present. One press to play, global production dock, lagging health bars, minimap alerts, foldable doctrine cards. `js/hud.js` |
| Everyone can play | Present. Rebinding, Steward automation, game speed and reinforced forces, shake and flash to zero, high-contrast palette, shape-coded enemy rings and bars, captions, interface scale, touch controls. `js/main.js` `showSettings` |
| Making it good | Present. Headless AI-versus-AI balance runs, counter duels, deterministic replays, frame stepping and slow motion in `?trailer=1`. `tests/rts-revival/sim.test.mjs`, `js/trailer.js` |

## Try by hand

- Box-select and order the army around. `dragThresholdPx`, `pickPadPx` and `attackSnapCells` set how forgiving clicks are.
- Pan and zoom. `camPanCellsPerSec`, `camAccelSec` and `camZoomK` set the weight of the camera.
- If units are hard to read, change `unitScale` or `camStartDist`.
- If big fights get noisy, lower `traumaSiege`, `hitFlashSec` or `maxVoices`.
- If matches drag, raise `dominionPerSpire` in `core/rules.js`. `LEVELS` in `core/ai.js` sets each difficulty.

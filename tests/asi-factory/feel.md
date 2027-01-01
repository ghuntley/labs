# Mindforge · feel review

**Feeling:** Lay one small machine on a dead rock and watch it grow, without friction, into a mind that takes the galaxy.

The five priorities are placement that lands where you meant, belts that connect on the first try, mistakes that cost nothing, a factory that explains why it stopped, and an awakening worth the climb. Numbers live in `games/asi-factory/js/tuning.js`: rules in `R`, feel in `F`, switches in `F.on`. Paths below are relative to `games/asi-factory/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Extractors snap one tile onto nearby ore and guided spots. New machines face the obvious output. Blocked drags reroute around obstacles, crossings become bridges, and feeding an idle output side turns that machine away. Pylons are added automatically. Full refunds, 40 steps of undo, and salvage plus hand mining so nobody is stranded. 400 ms grace on hub cooldowns. `control.js` `moveGhost`, `planPath`, `commitPath`, `undo`; `sim.js` `autoFace`, `stepSecond` |
| Movement | Present for the camera. Keyboard panning starts quickly and stops faster; released drags glide. Character movement does not apply. `control.js` `update` |
| Response | Present. Placement and the HUD update in the same event. Fixed 20 Hz simulation with interpolated belts and capped catch-up. Panels patch numbers in place so a press is never lost. Resolution drops on slow devices. `sim.js`, `ui.js` `patch`, `main.js` |
| Impact | Present. Trauma shake, rings, dust and sparks on placement, removal, research, captures and the lance. The Harbinger flashes when struck. Hit stop and slow motion are left out because they would stall a running factory. `view.js` `onEvent`, `addTrauma`; `overlay.js` `drawHarbinger` |
| Animation | Present. Sprung squash on placement, machines spin up and down, items arc off belts, drones wander, ships lift off, and Vela's eye follows the pointer. `view.js` `drawBody`, `drawArm`, `drawHeart`, `updateDrones` |
| Camera | Present. Frame-rate-safe smoothing, zoom toward the cursor, edge scroll while drawing, framing that keeps the next guided step clear of panels, and a pull-back reveal at awakening. `control.js` `zoomAt`; `app.js` `revealHint`, `runCine` |
| Sound | Present. A cue for every verb, varied pitch, panning, rising in-key notes along a belt, ducking, a hum that follows nearby machinery, one motif across seven adaptive pieces, silence before awakening, vibration. `synth.js`, `audio.js` |
| Fair fights | Present. The forecast runs the same combat code as the battle. Raids warn 40 s ahead and only suppress a system. Brownouts slow machines but never stop them. Each garrison asks for a different hull. `galaxy.js` `forecast`; `sim.js` `stepReprisal` |
| Teaching | Present. Ghost placements and animated drags teach mining, smelting, belts, power, side-loading and two-input recipes on the real map. Prompts match mouse or touch. A nudge returns after 50 idle seconds. Locked quartz and dormant wells come into use later. `guide.js` `suggestPair`, `lesson`; `app.js` `slow` |
| Mastery | Present. Deterministic simulation, a fastest-dominion record, optional research, three doctrines, retreat from a bad fight, and a reason on every refusal and defeat. `ui.js` `victory`; `sim.js` `check` |
| Reward | Present. Nested goals from one belt to the galaxy, first-of-a-kind toasts, rolling counters, motes flying home from uplinks, a Core that grows each era, conquests that feed the factory, spoils from Harbingers. `ui.js` `refresh`; `view.js`; `link.js` |
| Interface | Present. One press to play, status marks on machines, off-screen pointer to the next step, clickable alerts, lagging health bar, cooldowns on buttons, auto-pause on tab loss. `view.js` `drawStatus`; `ui.js` `alerts` |
| Everyone can play | Present. Remappable keys, a keyboard build cursor, shake and flash sliders to zero, reduced motion, larger interface, slower pace, optional assists, distinct icon shapes, captions for Vela's lines. `ui.js` `settings`; `control.js` `nudge` |
| Making it good | Present. Timing rules tested at their edges, the guided opening and whole runs played in code, switches in `F.on`. `tests/asi-factory/*.test.mjs` |

Skipped: platforming and character movement, hit stop, permadeath and hidden help in combat.

## Try by hand

- Place an extractor near the edge of a deposit. `snapTiles` sets how far it snaps.
- Flick the map. `glideDecayPerSec` and `touchDragStartPx` set glide and when a tap becomes a drag.
- Build a row of machines. `placePop` and `placeSpringHz` shape the landing.
- Fire the lance. `shakeLance` and `traumaDecayPerSec` set the kick.
- If shortage marks nag, raise `shortageAfterSec`.
- If battles end too fast to use the lance, lower `dps` in `FLEET` in `data.js`.
- Set shake and flashes to zero and replay the awakening with `?demo=eve`.

# Nullarbor Night Run — feel checks

The ute should feel heavy at highway speed but quick enough to dodge a roo, settle back into the left lane, and keep rolling.

## Baseline audit

References are to `games/ute/` at `5860429` (before this pass); JS filenames are under `js/`. The game is an endless Three.js highway drive with a custom controller and procedural Web Audio. The old loop used one variable step capped at 50 ms (`main.js:582–593`). There were no Ute-specific tests.

| Category | Present / partial | Missing or unsuitable |
| --- | --- | --- |
| Forgiveness | One-hit roo bar, generous servo zone (`main.js:250–273,461–484`). | Horn only sampled one instant (`main.js:184–192`). No general invulnerability; keep collisions consequential. Jump, ledge, grid and lock-delay rules don't fit. |
| Movement | Momentum, handbrake slide, distinct gravel drag/grip, Chiko boost (`main.js:301–338,486–491`). | Slow lock and slow recovery on reversals. Keep vehicle weight; no platforming moves, animation cancels or speed snaps. |
| Response | Immediate one-shots, held pedals, adaptive resolution (`main.js:60–109,569–579`). | Opposites cancel, aliases release each other, thumb is linear, no fixed clock (`main.js:297–302,582–593`). No aiming or discrete repeat needed. |
| Impact | Sound, velocity loss, debris motion, flash and shake; heavier crash on death (`main.js:250–282,408`). | Shake and full-screen flash unrestricted. Hit stop, slow motion, persistent marks and weapons would distract from the next hazard. |
| Animation | Spring pitch/roll, suspension, turning wheels, animal rigs and trailing dust (`main.js:340–347,368–374,400–408,529–534`). | Dust and debris damping depend on refresh. Squashing the chassis or adding character idles/eye tracking doesn't suit the ute. |
| Camera | Bonnet and chase views, forward aim, speed pullback (`main.js:542–559`). | Chase blend only approximately time-safe; old pose survives retry. Room zones, reveal pans, platform snap and dynamic FOV don't help a straight road. |
| Sound | Engine tracks pedals and surface; radio, warnings, varied noise, impact cues and sting (`audio.js:137–150,205–216,285–338`). | No ducking, adaptive score or haptics. Keep horn immediate, not beat-synced; no pickup streak or boss. |
| Fair fights | Distinct wildlife behaviours, warnings and road-train horn (`main.js:378–395,431–449`). | Telegraphing is partial; captions can overwrite each other. No target assist, health distortion, combat AI or hidden rubber-banding for distance scores. |
| Teaching | Safe first stretch, left lane, guide posts, roadhouse landmark and instructions (`main.js:172–176,238–245`, `world.js:213–222,575–623`, `index.html:57–66`). | Horn effect unexplained; no demonstration or escalating hints. No route puzzles or shortcuts. |
| Mastery | Quick in-place retry, personal best, near misses, denser spawns and out-of-fuel reason (`main.js:276–295,353–361,409–429`). | Refresh-dependent steering hinders repetition. No fixed rhythm, checkpoints, move-sized gaps or recoverable loss on this endless road. |
| Reward | Short near misses, medium service stops, temporary power and long distance record (`main.js:425–429,461–498,501–518`). | Instant counts, no escalating fanfare, build tree or finite ending. Random loot, magnets and permanent upgrades would change the contest. |
| Interface | One-press start, pause, gauges, lights, silhouettes and results (`index.html:22–55,71–90`, `world.js:345–436,466–507`). | Menu feedback and in-world state partial; no delayed health bar or run resume. No undo or skippable scenes needed. |
| Everyone can play | Touch and keys, text alongside audio, separate volume buses (`index.html:36–71`, `style.css:47–71`). | No reduced-motion setting, remap or hold alternatives; small secondary targets and limited lamp visibility on phones. |
| Making it good | Primitive geometry and a testable straight opening (`world.js:123–178,345–375`, `main.js:167–182`). | No shared feel values, A/B switches or timing checks. Tune the repeated dodge before ornament; human playtesting is still needed. |

## Try one change at a time

On `/games/ute/`, use `const t = (await import('./js/tuning.js')).tuning` in DevTools. Flip a group's `enabled` before the next attempt. Reload to restore defaults.

1. Hold A, overlap D, then release D. Compare `newestDirection` with the old neutral overlap.
2. Keep GAS down with one thumb. Nudge the wheel, then sweep to the edge. Lower `thumb.deadZoneRatio` if small corrections start too late.
3. Repeat a short swerve at 30/60/144 Hz. `fixedStep.stepSec` controls integration, not the display. Check that switching camera and retrying don't pan across the road.
4. Tap H just before the mob reaches the headlights. Shorten `horn.bufferSec` if animals respond too late after the tap. One honk should not flip an emu twice.
5. Release after a highway lane change, then try a handbrake skid. Decrease `steering.straightenPerSec` for more coast or `steering.countersteerSec` for faster reversals.

Run `node --test tests/ute/*.test.mjs tests/games-touch-lock.test.mjs`. With `serve-realtime` running, run `bombadil browser test --headless --no-sandbox --instrument-javascript inline --exit-on-violation --time-limit 2m --allow-url 'http://localhost:8766/games/ute/*' http://localhost:8766/games/ute/ tests/ute/spec.ts` and repeat with `tests/ute/flow.spec.ts`. `bash tests/online/run.sh ute` separately exercises the existing `metres-v1` board and best-distance sync.

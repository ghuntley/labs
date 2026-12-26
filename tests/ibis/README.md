# Ibis feel check

Ibis should feel like a cheeky grab-and-go heist where you turn on a chip, snatch it in stride, and beat the net back to the fig tree.

## Before tuning

Canvas 2D, variable rAF step capped at 50 ms. References are to the original `games/ibis/js/main.js` unless named. **+** present, **~** partial, **−** missing, **—** unsuitable for this heist.

| Area | Evidence and judgement |
| --- | --- |
| Response | **+** few verbs, immediate peck/honk (29–33). **~** held flap repeats but taps disappear (298). **−** newest direction, consistent step, refusal on cooldown (152, 194, 293, 600–605). **—** stick curves, mouse aiming. |
| Forgiveness | **+** respawn immunity (248–258). **~** large pickup box but only 2 px vertical slack for grounded scraps and one instant of contact (155–160). **−** flap/action buffers (152, 194, 298). **—** coyote time, walls, corners, ledge catches, moving platforms, grids, lock delay and gesture combos: the bird can already flap in midair. |
| Movement | **+** repeatable wingbeats, tuck dive, chaining (298–310). **~** air control and momentum. **−** decisive braking and reversal (295–297); glide is mostly preempted by auto-flap. **—** changing jump height, apex, fall gravity, adding dashes, slopes or surfaces; keep nest routes intact. |
| Impact | **+** layered crunch, loss, net and knockback (131–148, 221–228, 248). **—** hit stop, shake, hit flashes, bullets, debris, particles and slow motion would obscure the next pickup or interrupt the clock. |
| Animation | **+** readable poses, idle nod, moving scenery (`draw.js:15,99,514–665`). **~** eased peck reaches full extension after the hit test (`draw.js:622`). **—** squash, lean, trailing chains, tracking eyes and dust compete with the beak. |
| Camera | **+** stable vertical view, bounded side follow. **~** right-biased framing and dt lerp (391); no snap on relocation (258). **—** zoom, reveal shots, room zones and combat framing. |
| Sound | **+** immediate verb cues, variation, chase score, combo pitch, warnings (`audio.js:207–212,256–287`). **~** compressor rather than explicit ducking (`audio.js:77–87`). **—** quantised actions, dramatic silence, rumble. |
| Fair fights | **+** net windup, ferry warning, varied threats and risk for streak (129, 329–335, 362–371, 476–482). **~** swat warning can be short (214–219). **—** hidden health, aim, luck, attack limits or difficulty assists on a shared score board. |
| Teaching | **+** safe starting nest, labelled landmark, consistent food art (102–121, `draw.js:179–213,247`). **~** menu explains theft but not sustained climbing (`../index.html:42–52`). **—** tutorials, locks, routes and late hints in a 70 s round. |
| Mastery | **+** retry, riskier steals, best, recoverable drops and reason for loss (86, 141, 166, 261). **~** repeatable motion and timing (297–315). **—** checkpoints, gap metrics, perfect grades and scripted pacing. |
| Reward | **+** nested quotas, streaks, bank and day bonus (131, 279–288, 403–413). **~** visible growth is per run. **—** magnets, slow count-ups, loot rolls, secrets, upgrades, power modes and forced wins. |
| Interface | **+** quick start, silhouettes, beak inventory, pause and best (45–49, 86, 491, `draw.js:655`). **~** action state mostly in poses, honk cooldown invisible. **—** health trails, tactical previews, undo, skip scenes. |
| Everyone can play | **+** keyboard alternatives, touch, text plus sounds (24–59, 362). **~** hold flight, small-screen fit (`../style.css:39–44`). **−** flash reduction (`draw.js:141,373,518`), remapping, larger text. **—** speed or health assists. |
| Making it good | **−** shared tuning, comparison switches and timing tests (152, 195, 297–310, `draw.js:622`). Compare the repeated steer → flap → peck loop first. **—** new prototype level or shipping debug controls. Human playtesting still needed. |

## Try by hand

On `/games/ibis/`, get the live switches with `const { tuning } = await import('./js/tuning.js')` in the console. Change one value at a time.

- Hold A, press D, release D. Compare with `newestDirection.enabled = false`. If you overshoot the bin, shorten `steering.ground.stopSec` (0.06).
- Peck the first bin three times just ahead of the beat. Shorten `actionBuffer.bufferSec` (0.15) if a peck or honk feels stale. For a passing peck, `peckReach.activeSec` (0.125) controls how long the outward stroke can connect, not how far it reaches.
- Double-tap flap on the return, then try holding it. Adjust `flapBuffer.bufferSec` (0.1) for missed second taps, not the climb speed. Pause mid-tap and retry after a catch: no old command should fire. Repeat with two thumbs, reduced motion and sound off.

## Checks

- `node --test tests/ibis/*.test.mjs`
- Against `serve-realtime`, run `bombadil browser test --headless --no-sandbox --time-limit 2m --exit-on-violation --allow-url 'http://localhost:8766/games/ibis/*' http://localhost:8766/games/ibis/ tests/ibis/spec.ts` and repeat with `flow.spec.ts`. The focused run waits for a real 70-second quota expiry and retries.
- `node tests/ibis/touch.mjs` uses Chromium (`CHROME`, `playwright-core` on `NODE_PATH`). Set `IBIS_URL` for a different local port.
- `bash tests/online/run.sh ibis` exercises the registered `score-v1` board and `auto` save against the local fixture.

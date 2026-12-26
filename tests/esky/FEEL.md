# Defend the Esky — feel review

Esky should feel like running a backyard defence with one thumb: pick the right patch, know what it’ll cover, and call the next swarm without fighting the controls.

Baseline: `f760e61`, Canvas 2D, fixed 1/60 s simulation at 1× or 2×. Line references below are to that revision in `games/esky/js/` unless noted. The player moves a placement cursor, not a platform character. The comparable score and `auto/1` save belong to the existing Labs panel (`main.js:314–326,898–907`); no new combat assists, economy or scoring rules.

| Category | Present / partial / missing / not suitable |
| --- | --- |
| Response | **Present:** immediate pointer-down, few verbs, capped fixed step (`main.js:802–810,853–886`). **Partial:** repeated keys, hover vs selection disagree (`499–518,862–869`), quiet spray kills skip HUD refresh (`220–225,280–297`), no interpolation. **Missing:** stable effects rate (`536–548,659`). Stick curves, opposite keys, hold repeat and free aim don't suit one-shot orders. |
| Forgiveness | **Missing:** correcting a thumb near a border, buffering a wave as spawning ends (`main.js:131–146,339–349,712–718,795–809`). Jump/dash/wall/corner/platform, hurtbox, mercy, special-move, grid-turn and falling-piece rules don't fit a lawn selector (`map.js:31–46`). |
| Movement | **Present:** predictable path speed and timed slow (`map.js:8–29`, `main.js:350–366`). **Partial:** projectiles use world Y for lift even on the transposed lawn (`main.js:52,237–271,372–392,532–548`); cursor can't slide. Jump, acceleration, air/ground/surface mechanics, bursts, cancels and momentum chains would fight exact placement. |
| Impact | **Present:** recoil, arcs, bursts, scorches, distinct kills and layered sounds (`main.js:209–271,280–312,378–418`). **Partial:** random shake and whole-screen flashes (`599–611`). Hit stop, knockback and slow-mo would disrupt wave timing. |
| Animation | **Present:** bounce, key poses, idle sparkle, dust and changing light (`main.js:491–497,563–597,643–691`). **Partial:** ease and follow-through; per-draw smoke can accumulate even while paused. No avatar to lean, squash or track with eyes. |
| Camera | **Present:** all threats and goal framed by one safe-area layout (`main.js:54–83`). Panning, dead zone, platform snap, smoothing a follow camera, reveal, zones and zoom would move the grid under a finger. |
| Sound | **Present:** verb cues, small variations, rate limiting, heat-responsive songs and stings (`audio.js:205–306`). **Partial:** warnings, ducking and pitch matching; **missing:** streaks. No reason for forced silence, delayed actions or continuous rumble. |
| Fair fights | **Present:** distinct pests, readable lanes and risk/reward for sending early (`main.js:25–36,103–145,299–312`). **Partial:** boss warning coincides with arrival. No ambush shots, attack tokens, hidden luck, health, pressure, aim assists, magnetism or rubber banding on a scored yard. |
| Teaching | **Present:** safe build time, escalating first waves, path, landmarks, consistent tiles (`main.js:89–129`, `map.js:31–46,78–139`). **Partial:** demo behind menu (`main.js:889–897`); **missing:** hands-on coverage preview, late hints. Locks and shortcuts don't fit a single fixed yard. |
| Mastery | **Present:** quick retry, personal best, overlapping waves and timing reward (`main.js:89–99,103–146,314–326,832–836`). **Partial:** same input, rhythm, recovery via sell, tension/release and failure cause. Checkpoints, jumps and alternate routes don't fit the one-run board. |
| Reward | **Present:** nested cash/wave/score goals, three visible upgrade tiers, different jobs and costs, scaling fanfare (`main.js:18–24,174–198,280–297,398–409,643–660`). **Partial:** end summary. Immediate payouts beat delayed count-ups, flying pickups, random perks, secrets or power trips here. |
| Interface | **Present:** fast start, silhouettes, on-tower levels, upgrade stats and pause (`main.js:643–679,695–718,747–793,838–849`). **Partial:** preview/contrast, sale rather than undo, no in-run save, top-docked sheet inherits noninteractive HUD styling (`../style.css:30,47–50`). No long cutscenes or player health bar to animate. |
| Everyone can play | **Present:** pips, labels, mute, 2× and touch controls (`../index.html:17–54`). **Partial:** small screens, captions via banners, zoom guards. **Missing:** motion/flash off, remapping. No sustained mash or hold required. |
| Making it good | **Present:** clear core loop and cheap retry (`main.js:89–99,159–198`). **Missing:** central switches, timing tests, slow inspection and recorded hands-on comparisons. Test the repeated orders before adding art; keep early-send overlap. Watching new players and judging by touch still need people. |

## Five comparisons

Toggle one pattern at a time in `games/esky/js/tuning.js` and reload. Try the same moves at 1× and 2×:

1. Press a build option, then Upgrade, and check the proposed coverage against the path before committing. Verify the wallet on a spray kill.
2. Start just inside the sand, slide onto grass, then reverse over a seam. Adjust `edgeGraceTiles` for near misses and `dragSlopTiles` for jitter.
3. Tap and release Space or Next wave just before the last spawn. Adjust `waveBufferSec` if it remembers a tap too long. Pause before the spawn to cancel.
4. Compare moving pests and throws at 30/60/144 Hz and turn the phone sideways mid-flight. Keep simulation speed, damage and spawn spacing unchanged.
5. Compare a busy zapper yard with Reduce motion on/off. Check that the circle, prices, damage bars, lost tinnies and wave notices remain legible without shaking or flashing.

## Local checks

Run `node --test tests/esky/*.test.mjs`. With `serve-realtime` running, run the following in the dev shell (`playwright-core` on `NODE_PATH`; `WEBKIT=1` also runs mobile WebKit):

```sh
url=http://localhost:8766/games/esky/
for spec in spec flow.spec; do
  bombadil browser test --headless --no-sandbox --exit-on-violation --time-limit 2m \
    --width 390 --height 844 --device-scale-factor 2 --allow-url "$url*" "$url" "tests/esky/$spec.ts"
done
ESKY_URL=$url node tests/esky/touch.mjs
```

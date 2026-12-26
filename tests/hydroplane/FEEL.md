# Hydroplane · feel review

**Feeling:** The car should answer a thumb immediately, carry its weight across the waves, and make a well-timed launch end in a glorious ferry wreck.

Baseline: `f760e61`, browser ES modules, Three.js r170, fixed 120 Hz arcade driving. Lines below refer to `games/hydroplane/` at that revision (`js/` omitted). No changes to gaps, scoring, stock cars, collision limits or network rules.

| Second Nature | Present | Partial or missing | Not a fit here |
| --- | --- | --- | --- |
| Response | Fixed step and capped catch-up (`main.js:237–249`), immediate button feedback, four verbs (`input.js:8–24`) | All steps read the last held state; taps can disappear and opposed inputs cancel | Stick curves, aim sampling, enemy wind-ups, menu repeats |
| Forgiveness | Ramp tests allow some overhang (`physics.js:62–67`) | No action buffer: trim is ignored until the pier ends (`physics.js:165–175`) | Platform jumps, ledges, wall probes, platforms, grids, lock delays, pickups and damage immunity |
| Movement | Nitro, trim in air, different surfaces and chained skips (`physics.js:35–68,84–97,147–160`) | Steering coasts long after release; reversal uses ordinary acceleration. Boost cap can clip overspeed, rarely on stock runs | Character jump arcs, fall/hang tuning, step snap, cancelling the wreck |
| Impact | Hit stop, recoil, crumple, debris, slow motion and layered impacts (`physics.js:69–83,116–139`, `view.js:122–140`, `cars.js:277`) | Shake has no off switch | Weapon flashes, kill rewards, persistent battlefield marks |
| Animation | Roll, wheel spin, idle motion, spray, tumbling parts and harbor life (`physics.js:162`, `view.js:84–129,170–175`, `effects.js:93–111`) | Stamp eases but cannot be disabled (`style.css:98–100`) | Stretching a chassis, faces and poses |
| Camera | Velocity lead, steady horizon over skips and exponential follow (`view.js:131–154,181`) | Changing lens and crash shake are mandatory | Platform framing, room zones, reveals and combat zoom |
| Sound | Motor, wash, varied bubbles and collision layers (`audio.js:71–94`) | No dedicated skip or empty-tank cue | Music layers, ducking, streak melodies, enemy tells and rumble |
| Fair fights | Marked pier edges, ramp and pillars; risky hits pay (`harbor.js:102,122,159–167`, `garage.js:42–48`) | Trim warning only after drift (`main.js:233–235`) | Enemy AI, aim help, adaptive odds and rubber banding in scored runs |
| Teaching | Clear ferry landmark, hazard stripes, staged distances and contextual prompts (`harbor.js:150–202`, `garage.js:19`, `main.js:232–235`) | No launch trim or thumb-slide lesson; no demo, practice or late hints | Locks, shortcuts and exploration breadcrumbs |
| Mastery | Deterministic course, failure reasons, bests, quick keyboard retry and optional pillar targets (`main.js:65,144–162`, `input.js:39–42`) | Paint timing changes which taps count; touch retries wait for results | Mid-run checkpoints, rhythm levels, recovery quests |
| Reward | Skips, wrecks, wallet, upgrades, stages and a finite scorecard (`garage.js:36–60`) | Final totals are immediate, upgrades mostly numeric | Random drops, magnets, secrets, power streaks |
| Interface | Fast queued start, saved garage, pause, silhouettes, high contrast and skimmable HUD (`index.html:29–89,105–148`, `main.js:121–137,217–235`) | Gas and Nitro require separate fingers; controls can obscure the next action | Health chip, tactical preview, undo and cutscene skipping |
| Everyone can play | Keys, touch, text plus color, mute, safe areas (`index.html:37,52–65`, `style.css:3–20`, `input.js:1–27`) | No motion control, remapping, hold alternatives or text scaling | Speech captions (no speech); important events already have visual equivalents |
| Making it good | Pure controller tests (`tests/hydroplane/physics.test.mjs:6–102`) | No central feel switches or cross-refresh input checks; human playtest still needed | Shipping debug stepping or frame counters |

## Five comparisons

Use the switches in `games/hydroplane/js/tuning.js`, one at a time. Try the same line in both modes.

1. Tap Nitro between paints. `timedInput` should spend only the sampled pulse, not a whole render interval.
2. Roll A → D or Nose + → Nose − without lifting, then release the newer control. Compare `newestDirection`.
3. Tap trim just before the stripe. Shorten `bufferSec` if old orders sneak in; lower `tapDegPerSec` if the released nudge is too strong.
4. Steer, let go, then counter-steer on concrete and water. Raise the surface's `stopSec` for more slide or lower `reverseSec` for a sharper catch.
5. With `gasSlide`, hold Gas, slide onto Nitro and back, steering with the other thumb. Gas should stay on until lift-off.

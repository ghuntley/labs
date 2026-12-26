# Thongs of Thunder — feel review

Every tap, slide, and held note should feel locked to the pub band, with enough give to recover and enough precision to chase a perfect set.

## Before tuning

Evidence at `af8ade5`, paths relative to `games/thongs/` (`main` means `js/main.js`). This is a four-lane Canvas 2D game: the Web Audio clock moves the chart, not a physics integrator. The three sets have 96/146/174 heads and 18/8/8 holds. All five changes target those actions, not the intro or the results screen.

| Category | Present / partial / missing | Not suitable here |
|---|---|---|
| Forgiveness | Partial: ±110 ms around a head. Missing: release grace; any lift kills the hold, even between its end and the next paint (main:12,257–287,351–357). | Jump, ledge, wall, pickup, damage, grid and lock rules. Don't queue an off-beat tap as a future hit. |
| Movement | Partial: continuous travel but speed drops from 3.4 to 0.9 at the line. Missing: sliding between pads (main:47–52,132–152). | Character acceleration, jumps, air control, slope/terrain, dash and recovery physics. |
| Response | Present: few verbs, immediate pad response, cached backdrop. Partial: handler time and first eligible note win. Missing: rejection cue (main:55,136–166,254–267). | A fixed physics clock instead of audio, stick curves, opposing directions, repeat and aim smoothing. |
| Impact | Present: local pad pulse, particles and layered cheering/heckling (main:276–308,489–506). | Hit-stop, shake, knockback, weapon effects, slow motion and persistent debris would obscure the beat. |
| Animation | Present: beat-driven poses, idle motion and throw arcs (main:417–456,543–585). Partial: easing at the hit line. | Avatar squash, appendages, gaze and landing dust. |
| Camera | Present: fixed stage frames all threats and upcoming notes (main:25–52,458–490). | Tracking, dead zones, platform snap, camera zones, reveals and lens changes move the targets. |
| Sound | Present: synchronized lead, randomized percussion/noise, adaptive guitar and crowd. Missing: sound for a stray strike (`js/audio.js:89–99,127–143,231–249`). | Pitch ladders, ducking the timing reference, dramatic silence, haptic spam. |
| Fair fights | Present: deterministic telegraphs. Partial: 19 same-lane window overlaps in Bondi (`js/songs.js:5–17,48–64`, main:261–266). | Enemy AI, magnetism, rubber banding, mercy health, luck or hidden assistance on a live board. |
| Teaching | Present: count-in, increasing density, beat lines and consistent tails. Partial: instructions, no timing diagnosis (`index.html:32–39`, `js/songs.js:40–51`, main:478–532). | Map routes, landmarks, lock/key and detours. |
| Mastery | Present: seeded phrases, narrow perfect grade, retries and bests. Partial: failure explanations. Missing: reproducible sustain points (main:311–330,354–355). | Checkpoints, alternate paths and buybacks inside a scored set. |
| Reward | Present: combo, stars and high scores, proportional fanfare and a final chord (main:271–281,311–329, `js/songs.js:45`). | Slow tally, random drops, pickups, builds, powers and secrets. |
| Interface | Present: one-tap start, high-contrast lane shapes, pause and timing offset. Partial: on-pad state, focus and feedback (`index.html:18–56`, main:490–539). | Health trails, undo, cutscene skip. |
| Everyone can play | Present: touch, two key layouts and visual cues. Partial: captions and small text. Missing: remapping, optional holds and motion control (main:13–14,136–166,386–415, `style.css:21–54`). | Altering song speed on the same board. |
| Making it good | Present: the repeated action is the game. Missing: shared tuning, A/B switches and timing tests (main:12,47,257–287,342–380). | Shipping debug stepping or changing charts to fit an effect. New-player observation still needs human hands. |

## Hands-on A/B checks

Flip one `enabled` flag in `games/thongs/js/tuning.js` at a time and replay the same chart.

1. Try close repeats in Bondi. `timedStrikes.maxDispatchSec` bounds event delivery compensation, not the ±50/110 ms grades.
2. Lift a little before a long tail on Stomp. `holdGrace.releaseGraceSec` changes only the completion bonus. Compare a tap and a sustained press.
3. Keep one thumb down, drift over a seam, then slide decisively. Raise `slideStrum.edgeMarginLanes` if the seam is too sensitive.
4. Watch a beat line and let a head pass the pads. Tune `steadyTravel.hitSpeedRatio` for speed near the line, not the chart's BPM or note spacing.
5. Deliberately play early, late and off beat with Stage FX off. Adjust `timingCalls.callSec` for readability and `soundCooldownSec` for repeated refusals.

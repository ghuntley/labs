# Ludicrous Compute: feel checks

The feeling: a gleeful, greedy scramble where one more GPU is always worth the risk.

All numbers live in `games/ai-showdown/js/tuning.js`. `T` holds rules and movement, `FX` presentation, and `FEEL` switches individual patterns off for comparison. The simulation steps at a fixed 60 Hz.

## Try this

| Try | Expect | Tune |
| --- | --- | --- |
| Tap a direction, then reverse | Full speed almost at once, no sliding | `accelSec`, `stopSec`, `turnMul` |
| Press boost twice quickly | The second dash follows the first | `inputBufferSec`, `boostSec` |
| Boost with no charges | A soft buzz and the icon shakes | `boostRechargeSec` |
| Stand in a Safety Review, boost just before it lands | "Close call", charge refunded | `reviewLockSec`, `closeCallSec` |
| Carry ten chips | Noticeably heavier, worth ×2 | `loadSlowPerUnit`, `tiers` |
| Get caught holding chips | Some spill nearby and can be scooped back | `spillFrac`, `spillLifeSec`, `mercySec` |
| Post without facing Dario | The post finds the marked target | `postAimConeDeg`, `postRange` |
| Fill hype and go viral | Seven loud seconds, with a warning before the end | `viralSec`, `hypePerGpu` |
| Find a round too hard or easy | Change that venue only | `edge`, `skill`, `moveGap` in `rules.js` |

## Patterns

- Forgiveness: buffered boost and post, cleared on pause, mishap and round end; brief grace after a dash; pickups larger than they look; mercy time after a mishap.
- Response: actions apply on the press itself; refused presses sound and shake; newest opposite key wins; shaped stick dead zone.
- Impact: hit stop scaled by event, trauma shake, object flashes, slow motion on close calls and the finish. Shake, flash and camera motion slide to zero and follow the system reduced-motion setting.
- Fairness: every rival move has its own telegraph, colour, shape and sound and every catching move gives at least half a second to react; the first review of a cup lands beside you; a cap on simultaneous moves; mild rubber banding in solo only.
- Teaching: round one opens with a safe arc of chips, a guide trail home and one hint per idea. Later venues introduce one or two new moves each.
- Sound: rising pitch for streaks, pitch variation, three music stems that change on the beat, ducking under big moments.
- Access: remappable keys, captions, larger HUD, swapped touch sides, aim assist toggle, automatic Go Viral, slower solo speed and a Relaxed setting.

Left out on purpose: coyote time and jump arcs (there is no jumping), and hidden help in co-op.

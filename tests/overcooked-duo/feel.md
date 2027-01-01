# Overclocked Kitchen: feel checks

The feeling: a frantic, giggly kitchen where two chefs barely keep up and every save feels shared.

All numbers live in `games/overcooked-duo/core/tuning.js`. `T` holds rules and movement, `FX` presentation, and `FEEL` switches individual patterns off for comparison. Layouts, menus and star thresholds are in `core/levels.js` and `core/menu.js`. The simulation steps at a fixed 60 Hz. Open `?debug` to change `oc.T`, `oc.FEEL` and `oc.FX` from the console while playing.

## Try this

| Try | Expect | Tune |
| --- | --- | --- |
| Tap a direction, then reverse | Full speed almost at once, no sliding | `accelSec`, `stopSec`, `turnMul` |
| Press grab just before reaching a crate | The ingredient is picked up on arrival | `inputBufferSec` |
| Stand between a plate and an empty counter holding food | The plate is targeted | `intentBias`, `reachConeDeg` |
| Clip the corner of a counter | You slide around it | `cornerNudge` |
| Dash, then press dash again a little early | The second dash follows | `dashSec`, `dashCooldownSec` |
| Throw roughly toward your partner | They catch it | `throwAssistDeg`, `catchRadius` |
| Start chopping and walk away | You leave at once and progress is kept | `workCancelTilt`, `workGraceSec` |
| Forget a pot | An alarm, then plenty of time before fire | `warnAt`, `burnSec` |
| Cross the road | Headlights and a horn well before the taxi | `carWarnSec`, `stunSec` |
| Find a kitchen too hard or easy | Change that kitchen only | `stars`, `gap`, `max` in `levels.js` |

## Patterns

- Forgiveness: buffered grab, chop and dash, cleared on pause, knockdown and the end of service; brief grace on a target just left; targeting that prefers the useful tile and avoids the bin; a moment to step off a closing bridge; mercy time after a knockdown.
- Response: actions apply on the press itself and are predicted online; refused presses buzz and say why; newest opposite key wins; shaped stick dead zone; resolution drops before frame rate does.
- Impact: trauma shake, squash and stretch on chefs and items, confetti and flying coins on serving, knockback from taxis and dashes. Shake, flash and camera motion slide to zero and follow the system reduced-motion setting.
- Fairness: burning, taxis, bridges and dust storms each have their own warning and sound at least 1.3 seconds ahead. Dropped food can be picked up again, and plates and cookware always come back.
- Teaching: the first kitchen opens with a one-ingredient salad and walks through each step. Later kitchens add one idea each, and hints return only when you seem stuck.
- Sound: a sound per verb, pitch variation, rising pitch for coins and combos, a second music layer that enters on the beat, ducking under big moments.
- Reward: three stars per kitchen, personal bests, tip combos, a teamwork tip and unlockable hats.
- Access: remappable keys for both players, tap or hold to chop, captions, larger display, left-handed touch layout, slower speed, a relaxed kitchen and three autopilot strengths.

Left out on purpose: jumping patterns, hit stop and slow motion (freezing one chef would stall the other), and hidden help.

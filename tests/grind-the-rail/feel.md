# Grind the Rail — feel review

A clean pop should lead into a fast, precarious glide where a small correction takes hold immediately and lets go before you oversteer.

Baseline: `f760e61`, paths relative to `games/grind-the-rail/js/`. The two verbs are release to ollie and lean to balance. Preserve the marked perfect zone, the automatic ordinary ollie, the rail and the score rules. No automatic centering or last-second bail saves.

| Area | Present | Partial or missing | Not suitable here |
| --- | --- | --- | --- |
| Forgiveness | Automatic lip jump (`ride.js:134`) | Touch tap only, no pre-lock action buffer (`main.js:183–190`, `ride.js:63–72`) | Coyote/ground jump, walls, moving platforms, hitboxes, invincibility, combos, grid and lock delays |
| Movement | Timed arc, speed carry, chain into rail contact, wood vs steel (`ride.js:53–70,124–143`) | Start, stop and reversal share one sluggish rate (`ride.js:110`) | Variable jump, faster fall, hang, air steering, dashes or cancelling an ollie would break the committed arc |
| Response | Few verbs, immediate kick (`ride.js:40–46`), adaptive scenery (`scene.js:47–57`) | Variable substeps, missed short keys, opposing keys cancel, second thumb ignored, linear drag (`main.js:27–32,150–190,284–286`) | Enemy anticipation, aim sampling, key repeat |
| Impact | Joint impulse, star, sparks, layered clank, distinct crash (`ride.js:68–97`, `trail.js:236–255`) | No effect off switch | Hit stop, extra shake, gun effects, slow motion and lasting marks interrupt or obscure balance |
| Animation | Crouch, lean, key poses, idle and leaves (`rider.js:277–307`, `forest.js:494–516`) | Partial easing, abrupt changes in lean (`trail.js:224`) | Extra stretch, dangling parts, eye tracking and dust over contact sparks |
| Camera | Look-ahead, fixed chase framing independent of jump (`trail.js:125–137`) | Continuous spatial follow but no sway opt-out | Dead zone, zones, reveal, zoom and lens changes on a single line |
| Sound | Verb cues, varying speed/surface noise, mute (`audio.js:73–129`) | Turn warning visual only (`ui.js:174–175`) | Streaks, music layers, ducking, dramatic silence, beat sync and vibration |
| Fair fights | Risk pays on bends (`rail.js:3–6,52–62`) | Turn telegraph only 0.22 s ahead (`ui.js:174`) | Enemy, health, targeting, luck, adaptive difficulty and rubber-banding patterns |
| Teaching | Runway then straight then optional bends, consistent gauge and distance signs (`rail.js:21–28`, `trail.js:301`, `ui.js:60–67`) | No demo, practice space, late hints or explanation of the landing handoff | Keys, shortcuts, exploration breadcrumbs |
| Mastery | Perfect vs ordinary ollie, optional harder route, best, immediate R retry (`ride.js:51–69`, `ui.js:45–58`, `main.js:221–224`) | Alternating wind, regular joints but variable timing, bail shows side not cause, touch retry waits for summary (`ride.js:12,94,154`) | Mid-run checkpoints, jump gaps, planned rest rooms and loss recovery |
| Reward | Milestones, rail growth, upgrades, tradeoffs, bigger clear bonus and chime (`ride.js:77,99–102`, `rail.js:3–10,52–62`) | No count-up; instant totals suit retries | Pickups, random extras, secrets, temporary dominance |
| Interface | One press start, rider posture, silhouette, contrast, menu feedback, pause and settle once (`main.js:50–69`, `rider.js:277`, `ui.js:151–188`) | Intent and skipping partial: release prompt even when coasting, no touch skip during bail | Health drain and undo |
| Everyone can play | Alternate touch and key controls, text plus gauge, safe areas (`ui.js:162–185`, `../style.css:16–20,1150`) | No reduced effects, rebinding, toggle holds, speed assists, scaling or complete non-audio equivalents (`garage.js:55–71`, `trail.js:136,249–261`) | Hidden assistance on published runs |
| Making it good | Read-only state probe (`main.js:309–328`) | Scattered feel values, no A/B switches or isolated timing checks (`main.js:187,277`, `ride.js:110`); observe hands before further tuning | Shipping debug step controls or changing level sizes |

## Hand checks

Compare one switch at a time in `js/tuning.js`, with effects off as well as on. Try the same release at 30/60/144 Hz (`physicsStepSec`); roll A → D or thumb to thumb and lift the newer one (`newestDirectionEnabled`); flick the needle with a very brief tap (`minTapSec`); tap just before the clank (`landingBufferSec`); let go or reverse near the red band (`stopSec`, `reverseSec`). Pause mid-correction and retry after a bail: neither should replay an input.

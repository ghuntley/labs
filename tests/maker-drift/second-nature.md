# Maker Drift · feel review

A sandworm should feel massive at speed but answer a light pull immediately, so you can carve across a rival’s path, dive under a wake and surge away on purpose.

Baseline: `f760e61`, `games/maker-drift/` (JS paths relative to `js/`). Three.js chase view, 60 Hz fixed simulation, 90-second live arena. **Present** = keep, **partial** = gap, **missing** = absent, **skip** = fights the ride or doesn't apply. Numbers mark the five changes, in implementation order.

| Category | Audit before changes |
| --- | --- |
| Response | Present: next-step input, fixed clock, adaptive resolution, three verbs (`main.js:89–103`, `view.js:31–37`). Missing: **1** newest direction (opposites cancel), **2** shaped thumb travel (linear after 5.3%), **5** short Surge presses between steps (`input.js:10–34`, `main.js:94–97`). Skip key repeat and mouse aim. |
| Forgiveness | Present: generous spice reach, respawn protection (`arena.js:28,291–298`). Partial: **3** Dive taps survive one step, not the end of recharge (`input.js:18`, `arena.js:133–146`). Skip ledge, platform, grid, lock and jump assists: crests launch automatically. |
| Movement | Present: slope launch, air control, speed carry, dive → breach → surge (`arena.js:140–169`). Partial: **4** same bank damping to engage, unwind and reverse; measured ~417 ms from full to 5% on release. Skip jump cuts, gravity changes and different surfaces. |
| Impact | Present: shove, spray, lingering trenches, layered KO cues (`arena.js:95–124`, `effects.js:119–157`, `main.js:30–38`). Partial: unbounded repeat flash (`hud.js:101`). Skip hit stop, recoil and slow motion in a shared world. |
| Animation | Present: scarf, lean, hook poses, distance-following segments, turn dust and sky drift (`maker.js:133–146,169–219,253–290`, `effects.js:159–182`, `landscape.js:79–80`). Skip cartoon deformation and idle character routines. |
| Camera | Present: terrain look-ahead, exponential follow, speed lens, high view (`view.js:53–87`). Partial: unavoidable roll and shake. Skip platform snap, reveal cuts and target switching mid-carve. |
| Sound | Present: action transients, filtered wind and sand, limiter (`audio.js:12–25,48–75`). Missing: distinct denial and streak cues. Skip music timing and vibration. |
| Fair fights | Present: reaction delays, pursuit roles, local victim verdicts (`arena.js:75–88,197–257`). Partial: warning samples one spot (`hud.js:150–156`). Skip aim help, rubber banding and hidden health/odds. |
| Teaching | Present: safe opening spice trail, visible bots, rock landmarks, consistent hazards and contextual hints (`desert.js:29–46,56–59`, `arena.js:260–265`, `hud.js:150–156`). Skip gated tutorials and map unlocks. |
| Mastery | Present: deterministic movement, respawn near action, near-vs-direct breaches, cause of death, personal best (`arena.js:91–94,129–193`, `hud.js:91–99`, `main.js:48–57`). Skip checkpoints and score recovery inside a timed fight. |
| Reward | Present: spice, wake breaks, streak pay and visible growth (`arena.js:65–74,123–125,293–298`). Skip random prizes, count-up delays, builds and power-ups. |
| Interface | Present: one-tap launch/retry, gauge, silhouettes, radar, pause, score banking (`index.html:36–78`, `hud.js:14–58,127–165`, `main.js:39–79`). Partial: no queued-action indication. Skip health bars and undo. |
| Everyone can play | Present: touch/keyboard aliases, text cues, mute (`input.js:42–94`, `hud.js:140–156`). Partial: radar uses colour. Missing: remap, hold alternatives, scaling, **motion/flash opt-out** (`view.js:73–80`, `hud.js:101,129–130`). No vibration or speech. |
| Making it good | Present: repeatable solo and live simulations, real touch checks (`tests/maker-drift/arena.test.mjs:8–13`, `live.test.mjs:63–74`, `browser.mjs:9–55`). Missing: central tuning, switches and boundary tests. Human playtesting still needed. |

Compare one switch at a time in `js/tuning.js`. Roll A → D → A without lifting A, feather the stick through the first diamond, tap Dive as the cooldown ends, release a hard carve, then tap Surge after breaching. Check with motion reduced as well as full; compare the same line, not the score against different bots.

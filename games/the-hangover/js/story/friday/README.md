# friday

Chapters 1–6: `cold-open`, `fitting`, `pickup`, `road-trip`, `check-in`, `rooftop`. Dialogue is in `lines/`, layouts in `places.js`, and each place is built by `view/<place>.js`. `cams.js` sets the gameplay framing of each scene.

Staging helpers, tuning, the architecture kit and the tests are shared with `morning`; see `../morning/README.md`.

## Shared places

| Place | Notes |
| --- | --- |
| `roof` | `night` and `day`. The boulevard runs north. `roofdoor` is on the stair house. |
| `lobby` | Adds `concierge`, `gym`, `casino` and `slots` marks. |
| `driveway` | `day` and `wedding`; the latter adds flowers and guests' cars. |
| `highway` | Keep within \|x\| < 13. `g.cue('skyline', 1)` brings the city onto the northern horizon. |

Own places: `fri-garden`, `fri-study`, `fri-school`, `fri-home`, `fri-gas`, `fri-service`.

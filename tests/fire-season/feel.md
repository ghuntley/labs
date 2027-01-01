# Total Fire Ban · hand checks

**Feeling:** You're the dry-humoured captain of a country brigade, and the plan you scratched in the dirt in spring is what saves the street in January.

Priorities, in order of how often players touch them: sending trucks, calling air drops, drawing fire breaks, reading where fire will go, and the pursuit. Every number is in `games/fire-season/src/tuning.js`; `T.feel` switches individual assists off. Paths below are relative to `games/fire-season/src/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Truck orders snap to nearby flame (`snapCells`, `sim.js` `dispatch`); orders to a refilling truck or a nearly reloaded aircraft are queued (`orderBufferSec`, `callDrop`); unlimited undo while planning until a hidden outcome is revealed; cancelled touches discard strokes (`main.js` `release`); glancing wall hits slide (`chase.js` `collideWorld`). |
| Movement | Present for the pursuit: separate grip for bitumen, grass and drifting, carried boost speed, wall sliding (`chase.js` `drivePlayer`). Jumping patterns don't apply. |
| Response | Present. Fixed 10 Hz fire step with interpolated vehicles (`render.js` `draw`), 60 Hz driving, capped catch-up, press ring on pointer down, a reason and a sound for every refusal (`main.js` `refuse`), newest key wins when steering. |
| Impact | Present. Trauma shake scaled by aircraft size, directional spray and dust, lingering scorch, wet ground and retardant; hit stop, flash, squash and slow motion on the bust (`render.js`, `chase-view.js` `onEvent`). |
| Animation | Present. Flames lean and smoke drifts with the wind, flag and cloud shadows follow it, eased needles and gauges, overshooting banners and stamps. |
| Camera | Present. Frame-rate independent follow, look-ahead and threat framing in the pursuit, speed zoom (`chase-view.js` `update`); the map camera keeps the whole district in view on desktop. |
| Sound | Present. A cue per verb, rising pitch while drawing, three adaptive tunes, ducking, positional panning, engine, siren and fire beds (`synth.js`, `audio.js`). |
| Fair fights | Present. Ten-second wind warning, telegraphed embers, shown escape odds with no back-to-back escapes, bounded rubber banding, capped cross-border fire. |
| Teaching | Present. Prep checklist, one-time radio tips, a gentle first day, an idle nudge, and a warning before starting with no aircraft (`main.js` `hint`, `go`). |
| Mastery | Present. Seeded deterministic simulation, quick-knockdown bonus, PIT bonus, three difficulties, instant new summer. |
| Reward | Present. Count-up totals, three sizes of celebration, six commendations, ranks. |
| Interface | Present. Cost preview on every stroke, drop footprints, access shading, forecast outline, HR effects listed before choosing, hold and fast-forward. |
| Everyone can play | Partial. Sliders to zero for shake and flash, reduced motion honoured, game speed 50–100%, pursuit assist, dash patterns and icons beside trail colours, full keyboard cursor. No custom key rebinding. |
| Making it good | Present. Headless autoplay for balance (`bot.js`), adaptive quality on slow devices, `?trailer=1` stepping. |

## Try by hand

- Click just beside a small fire. A truck should still go. Adjust `snapCells`.
- Click for a drop about a second before an aircraft is ready. It should launch on its own. Adjust `orderBufferSec`.
- Draw a ring around Galah Ridge, then press Z. Compare the price against `breakCost`.
- In the pursuit, clip the suspect's rear quarter for a PIT. If catches come too fast or slow, change `chase.bustFillPerSec` and `chase.suspectSpeed`; if steering feels loose, `chase.grip`.
- On a phone, steer with the left thumb and hold boost with the right.
- Open a second browser profile. Both should see the same forecast, a joint fire after a few seconds on shift, and each other's aid.

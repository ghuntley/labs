# Decks, Please — desk feel review

Flipping through a founder’s paperwork should feel quick and forgiving, but bringing down the stamp should feel decisive.

## Before polish (`f760e61`)

Paths below are relative to `games/decks-please/`. The controller is event-driven DOM, the portraits are canvas stills, and the paper moves in CSS. There is no physics step. **+** present, **~** partial, **−** missing. Unlisted patterns in each group are **not suitable** for this desk: no platforming, aiming, combat, moving camera, music, timed odds or hidden help on the ranked boards.

| Category | Evidence and judgement |
| --- | --- |
| Response | `main.js:264–310`, `studio.js:1–2` **+** immediate native actions, few verbs, no continuous render cost; **~** refusals; **−** newest direction, controlled repeats. Number keys focus the first tab, not the open one. |
| Forgiveness | `main.js:171–190,200–218,234–237` **~** input leniency: evidence works either way, but a miss clears both. **−** protection when Next replaces a stamp under a thumb. Buffering an irreversible call would be unsafe. |
| Movement | `main.js:127–146,283–295`, `style.css:203` **+** early exits, chained page changes; **~** quick start/stop via tabs only; **−** direct touch travel through the stack. |
| Impact | `style.css:246–264`, `audio.js:55–66` **+** recoil, lasting ink, layered strike; **~** feedback timing: final slip hidden for up to 0.81 s. Hit stop would delay reading. |
| Animation | `studio.js:200–265,365–448`, `style.css:261–264` **+** clear poses, easing, stamp compression; **~** gaze and speaking. Idle flourishes would compete with text. |
| Camera | `studio.js:331–369`, `style.css:312–335` Fixed, responsive framing is intentional; all tracking, zoom and reveal patterns are unsuitable. |
| Sound | `audio.js:49–73`, `main.js:171–190` **~** verb cues and masking: selecting and failing sound alike, queued printer can follow Next; **−** small variations. |
| Fair fights | `rules.js:45–78,101–113`, `deals.js:27–49` **+** explicit clauses, distinct checks, bonus for extra scrutiny. No adjustment to outcomes or streaks. |
| Teaching | `deals.js:3–49`, `main.js:141–167`, `index.html:85–90` **+** placement, consistent rules, memo breadcrumb; **~** staged practice (live stakes immediately); **−** demonstration, late hints. |
| Mastery | `rules.js:101–144`, `main.js:31–40,211–256` **+** predictable calls, reason for fines, optional deeper checks, quick retry, personal records; **~** checkpoints and release at week boundaries only. |
| Reward | `main.js:72–80,147–151,234–253` **+** nested goals, visible growth, clean stop; **~** proportional fanfare. Counting up would obscure the actual balance. |
| Interface | `main.js:42–60,152–200,332–342`, `style.css:34–57,218–243` **+** instant start, contrast, distinct controls, skippable transitions; **~** menus, state near the action, undo before stamping, pause/save. Deselecting one clue loses the other. |
| Everyone can play | `index.html:44–67`, `style.css:34–38,469` **+** labelled outcomes, visual equivalents for sounds, large touch targets; **~** non-colour cues, readability, system motion preference; **−** local motion control, remapping. No mandatory holds. |
| Making it good | `main.js:61–66,171–200,313–325`, `tests/decks-please/touch.mjs:52–117` **~** repeat-path testing; **−** central tuning, pattern switches and a stated feel target. Human play observations are still needed. |

## Hands-on checks

Change one `enabled` switch at a time in `games/decks-please/tuning.js`, then reload.

1. Hold → in the deck, release on Round, then try ↑/↓ and Enter. Raise `arrows.repeatDelaySec` if a tap overshoots.
2. Double-tap Pass on a phone. The receipt should stay put; tapping the centre of Next should work immediately. Shorten `tapGuard.repeatWindowSec` if deliberate taps are caught.
3. Pin Stage, try §2, then §1 without reselecting Stage. Compare with `evidencePins.enabled` off. Interrogate still requires two valid pieces.
4. Swipe across a row, then tap it and scroll vertically. Raise `swipe.flickPx` if a thumb drift turns a page.
5. Wire the first pitch, read the fine and immediately advance. Compare `quickVerdict.quick.printSec` with the original timing, then try Reduce motion in the desk menu.

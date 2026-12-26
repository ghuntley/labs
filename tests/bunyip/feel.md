# Bunyip Below: feel checks

Every tap should give you one crisp step or blow, with the billabong waiting for your next decision as soon as danger appears.

## Review before changes

Evidence is at `f760e61`, under `games/bunyip/` (`M` = `js/main.js`, `W` = `js/world.js`, `A` = `js/audio.js`, `H` = `index.html`). The simulation advances by explicit turns; only presentation and input deadlines use elapsed seconds. The repeated decisions are step, turn, bump, wait and aim.

| Category | Present / partial | Missing / unsuitable |
| --- | --- | --- |
| Forgiveness | Partial: blocked steps cost no turn (M97–114). | Missing: action buffer and early turns during recovery (M95,254). Jump, platform, collision-box and lock-delay grace don't fit exact tiles. |
| Movement | Present: immediate grid commit, bump to attack (M97–114,148). Partial: chaining. | Missing: prompt handoff between steps (M554–557,692–694). Inertia, aerial controls, dashes and terrain drift would spend unintended turns. |
| Response | Present: few verbs, direct pad press, wall refusal (M97,466–477). Partial: map waits for lift; only OS key repeat (M447–456,486–508). | Missing: newest direction, consistent hold cadence, follow-up during recovery. No continuous physics, stick or mouselook to sample. |
| Impact | Present: bump, hit tint, sound, particles, distinct kill (M148–176). Partial: unbounded full-screen flashes, random shake (M570,666–667). | Missing: synchronized projectile contact (M217–238). Hit stop, slow motion and knockback would obscure turn order or change tiles. |
| Animation | Present: item bob, sleep and windup poses, water (M575–616). Partial: linear slides start a paint late, popups age by frames (M554,648–655,692). | Missing: eased travel. Squash, trailing limbs, gaze and dust compete with single-glyph readability. |
| Camera | Present: player-centred framing (M567–570). Partial: camera and tap use different origins in transit (M496–505,539). | Look-ahead, dead zones, room cuts and lens changes fight tapping a stable centre. |
| Sound | Present: varied steps, hit/kill cues, score follows depth, boss warning (A193–204,238–261). Partial: refusals and confirms. | Missing: ducking. Beat delay, timed streaks, forced silence and rumble don't suit thinking time. |
| Fair fights | Present: distinct enemies, Bunyip warning (M273–316,613). Partial: throws can land after enemies have moved or died (M235,254). | Missing: honest target preview. Hidden miss/health odds, magnetism, adaptive help and racing catch-up don't suit scored tile combat. |
| Teaching | Present: safe first room, glyph key and deeper enemy types (W91–128,H54–61). Partial: directions explained, aiming by prompt (M213). | Missing: demonstration, late hints. No fixed routes for landmarks, gated shortcuts or breadcrumbs. |
| Mastery | Present: exact grid, retries and personal bests (M97,356–377,411–418). Partial: timing depends on device. | Missing: clear death cause on results. Checkpoints, rhythm windows, scripted routes and item recovery conflict with a procedural permadeath run. |
| Reward | Present: pickups, growth, nested XP/score/depth goals (M117–145,160–190). Partial: kill and boss rewards. | Missing: distinct victory ending. Pickup magnetism, count-up delays, timed power and streaks would undermine deliberate steps. |
| Interface | Present: one-button play, menus and HUD (H18–44,62–91). Partial: aim dots show three tiles for a seven-tile throw (M222,626–632). | Missing: first-target intent. Undo, delayed HP and skippable scenes don't fit immediate turns. |
| Everyone can play | Present: glyphs, action log, audio controls (H20–41,62–66). Partial: alternate controls, mobile sizing (style.css:31–68). | Missing: hold alternative, reduced motion, remapping and text scaling. No speech to caption. |
| Making it good | Present: ASCII playfield and smoke hook (M559,711). | Missing: central tuning, switches and timing tests (M254,490,554,650). Real-device playtesting still matters. |

## Hand checks

Flip one `Enabled` switch at a time in `games/bunyip/js/tuning.js` and reload.

1. Tap right then left quickly, releasing both. The second press should count once. Pause mid-pair: no step on resume. Adjust `actionBufferSec` for stale taps.
2. Hold a key or pad arrow down a corridor. Release, reverse, approach loot and approach a bear. Increase `holdDelaySec` for accidental starts, `repeatIntervalSec` for slower travel.
3. Swipe without lifting, then tap slightly off-axis and tap @ mid-step. Increase `swipeThresholdPx` for accidental swipes or `diagonalRatio` for accidental diagonals.
4. Alternate diagonals and watch a hoop snake roll. Adjust `stepDurationSec` and `monsterStepDurationSec`, both capped by `turnRecoverySec`. Compare with **Reduce motion & flashes** in Smoko.
5. Chuck across water at two aligned critters. Only the first should be marked and hit. Try a wall, then cancel with Wait. Adjust `returnDurationSec` for readability; damage must never depend on it.

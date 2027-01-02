# AGENTS.md

Guidance for coding agents working in this repo. See README.md for the layout.

## Games / realtime

All games on labs.ghuntley.com MUST have live multiplayer. Use the shared
realtime server (`/realtime/v1/`) via `/sdk/labs.js`.

Before integrating multiplayer, live leaderboards or saved progress, read both
[srv/sdk/skill.md](srv/sdk/skill.md) and [srv/sdk/agent.md](srv/sdk/agent.md).
Use `serve-realtime` for the local demo and `test-realtime` for the shared gates.

## Game feel: always use `second-nature`

When building, updating, reviewing, or polishing any game in this repo
(including via Pi), ALWAYS load and follow the vendored
[`.agents/skills/second-nature/SKILL.md`](.agents/skills/second-nature/SKILL.md)
skill (`second-nature`, vendored from `threepointone/second-nature`).

- Apply its review method and starting values across Forgiveness, Movement,
  Response, Impact, Animation, Camera, Sound, Fair fights, Teaching, Mastery,
  Reward, Interface, Everyone can play, and Making it good — skipping only
  patterns that fight the game's core feeling.
- Put feel tuning values in a dedicated tuning object/file with units in the
  names (e.g. `coyoteTimeMs`), work in seconds (`dt`) not frames, and verify
  timing rules in code.
- Do not add visual effects to hide slow input response; keep shake/flash
  settings configurable down to zero.

## Mobile games: no zoom, text selection or iOS callouts

Every existing and future game under `games/`, including its menus, HUD and
shared panels, must disable touch zoom (pinch, double-tap and Safari gestures),
text selection, drag and long-press callouts outside intentional text entry.

- Set `width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover` in the viewport meta tag. Preserve extra flags such as `interactive-widget`.
- Link `../touch-lock.css` after game styles and load `../touch-lock.js` once as a module (after any import map), or import it from the existing inline bootstrap. Put `data-cfasync="false"` before `src` on **every** script, including inline scripts and import maps. Keep the shared lock independent of gameplay, the SDK and online availability.
- Use `touch-action: none; overscroll-behavior: none` on `html`, `body`, canvases and game surfaces. Mark pointer-driven pads, sticks and their button groups with `data-game-controls`. Keep `touch-action: manipulation` on UI buttons, links and scrollable overlays. Preserve native single-finger menu and leaderboard scrolling.
- Safari can ignore viewport limits. Use non-passive listeners to prevent `gesturestart`, `gesturechange`, `gestureend`, pinch on `touchstart`/`touchmove` (scale changes or multiple touches outside controls), and rapid double taps on non-interactive surfaces. Never cancel UI `touchstart` or `touchend`: Safari may drop the synthesized `click`. Preserve simultaneous pointer controls, capture and release (e.g. steer + jump/boost/dive).
- Apply `user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent` throughout. Restore `user-select: text; -webkit-user-select: text; -webkit-touch-callout: default` for `input`, `textarea` and `[contenteditable="true"]`. Keep text fields at least 16px to avoid iOS focus zoom.
- Suppress `selectstart`, `contextmenu` and `dragstart` except within those fields or `select`. Use `event.composedPath()` for all these exceptions and UI taps, not `event.target.closest()` (targets can be text nodes or nested SVG).
- Run `node --test tests/games-touch-lock.test.mjs`. Also verify real touch start/move/end, simultaneous controls, scrolling and text entry; `.click()` alone misses lost taps.

## Book and movie adaptations: MetaHuman-level realism

Every game adapted from a book or movie must aim for MetaHuman-level realism.
This is a standing rule for new adaptations and for updates to existing ones.

- Characters: photoreal faces with individual anatomy, lifelike skin with
  subsurface scattering and pore detail, wet and refractive eyes, strand-based
  hair, and believable bodies, hands and clothing.
- Performance: natural facial expression, accurate lip sync, eye movement and
  captured-quality body motion with convincing contact.
- Worlds: sets, props, materials, lighting and effects at the same photoreal
  standard, so characters and their surroundings belong in one picture.
- MetaHuman is the benchmark for quality. Use assets and tools whose licences
  allow publishing in a browser game.

## Book and movie adaptations: rendering requirements

Every game adapted from a book or movie must use the rendering techniques
below. Scale cost down on phones so they stay playable.

### Materials

- PBR materials with hyperrealistic silhouette Parallax Occlusion Mapping
- Surface imperfections
- Normal maps
- Weathering
- Edge wear
- Decals

### Lighting

- HDRI lighting
- Contact shadows
- Ambient occlusion
- Bounce light
- Rim lighting
- Subsurface scattering
- Volumetric light

### Geometry

- Micro-bevels
- Panel seams
- Silhouette detail
- Procedural clutter

### Camera & Post

- ACES tone mapping
- Depth fog
- Subtle bloom
- Depth of field

## New games: Steam Store trailers

Once each new game is deployed, make a 15-second 1080p 60fps Steam Store
trailer from real gameplay using the vendored
[`.agents/skills/steam-store-15s-game-trailer/SKILL.md`](.agents/skills/steam-store-15s-game-trailer/SKILL.md)
skill. Never commit the MP4 or frames.

## Testing: always use Bombadil for property-based testing

We use [Bombadil](https://github.com/antithesishq/bombadil) (Antithesis) for
property-based testing, and we **always** use it. Any change to a web UI
(`srv/`, `games/*`) ships with Bombadil properties covering it, and the specs
must pass before committing. Exception: `/art` pieces (`srv/art/`) do not
need tests — no Bombadil specs, unit tests, or devenv test scripts.

- Bombadil is in the devenv shell (`devenv shell`), pinned via `devenv.yaml`
  (`github:antithesishq/bombadil/v0.8.0`). `CHROME` points at the shell's
  Chromium.
- Specs live next to the thing they test, outside the published tree, e.g.
  `tests/<name>/spec.ts`. They are ES modules exporting properties and action
  generators only:

  ```ts
  import { extract, always, eventually, actions } from "@antithesishq/bombadil";
  export * from "@antithesishq/bombadil/browser/defaults";

  const score = extract((state) =>
    Number(state.document.querySelector("#score")?.textContent ?? 0),
  );
  export const score_never_negative = always(() => score.current >= 0);
  ```

  Use `extract(state => …)` for reading the page, `always` / `eventually` /
  `next` / `now` for properties, and `actions(() => [...])` for custom action
  generators (`{ Click: … }`, `{ PressKey: { code } }`, `{ TypeText: { text } }`,
  `"Wait"`, …). Give every exported property a descriptive name; it appears in
  violation reports.
- Put shared properties in a helper module (e.g. `tests/surf/properties.ts`)
  and re-export it from each spec. Cells an action generator needs go in a
  separate module (`cells.ts`) that specs import but never re-export.
- Write two kinds of spec per UI: an exploration spec that includes
  `browser/defaults` (random clicking finds odd states), and a focused spec
  without the defaults that drives long flows to completion. The defaults
  click any visible button (pause, quit), so on their own they rarely finish
  a flow, and properties about the end state then go unchecked. Always offer
  `"Wait"` in states with nothing to click, or Bombadil stops with
  "no actions available" (exit 1).
- To check a property really gets exercised, temporarily add a probe
  `always(() => state !== "the-state")` and expect exit 2.
- Run against a local server, headless, with a time limit and fail-fast
  (`test-surf` in the devenv shell does all of this for surf):

  ```
  bombadil browser test --headless --time-limit 2m --exit-on-violation \
    "http://localhost:8000/games/surf/?demo=8" tests/surf/spec.ts
  ```

  Exit codes: 0 = passed (time limit reached), 2 = property violation, 1 = other
  error. Reproduce a failure with `--output-path <trace>` then
  `bombadil browser inspect <trace>` / `--reproduce <trace>`.
- Pure logic (analysis, generators, parsers) also gets fast `node --test` unit
  tests, but those supplement Bombadil, they do not replace it.

## Art pieces (`srv/art/`)

No tests are needed for `/art` pieces. Do not add Bombadil specs, unit tests,
or devenv test scripts for `srv/art/`. Review those pieces live.

## Deploying

Pushing to `trunk` deploys automatically (see README "Auto-update"), so every
pushed commit must build: `nix build .#nixosConfigurations.labs-ghuntley-com.config.system.build.toplevel`.
Secrets live in `/var/lib/secrets` on the host, never in git.

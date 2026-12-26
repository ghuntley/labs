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

## Mobile games: no zoom

All games must disable pinch zoom and double-tap zoom, including on iPhone / iOS Safari.

- Set the viewport to `width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover`.
- Use `touch-action: none` on the canvas and gameplay controls, `touch-action: manipulation` on UI buttons, and `user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: none` on the game surface.
- Safari can ignore the viewport lock. Use non-passive JS listeners to prevent `gesturestart`, `gesturechange`, `gestureend`, multi-touch pinch and rapid double-tap zoom on game surfaces. Preserve simultaneous controls and menu scrolling.
- Scope double-tap cancellation to pointer-driven surfaces. Never cancel a UI button’s `touchstart` or `touchend` to block zoom: Safari may suppress its synthesized `click`. Prefer listeners on the surface itself; for delegation use the event path, not an assumed `event.target.closest()` (text and SVG targets). Verify with real touch start/end input, not just `.click()`.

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

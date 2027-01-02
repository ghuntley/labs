# studio

Capture fixed shots from any book game, compare them, measure them, log improvement loops and cut trailers. Nothing here ships in a game.

Needs Node 20+, ffmpeg, Chrome and `playwright-core` (installed into `/tmp/kit` on first use). Run every command from inside your checkout.

```sh
S="node tests/book-kit/tools/studio/studio.mjs"     # or: node /tmp/kit/lib/studio/studio.mjs

$S init red-rising                                   # writes tests/red-rising/v2/{adapter.mjs,shots.json}
$S probe tests/red-rising/v2/adapter.mjs --scene 2.3 # what the hook exposes, actors, scenes
$S capture tests/red-rising/v2/shots.json /tmp/before --baseline
# ... improve the game ...
$S capture tests/red-rising/v2/shots.json /tmp/after --against /tmp/before
$S compare /tmp/before /tmp/after /tmp/review-1.jpg
$S compare /tmp/before /tmp/after /tmp/red-rising-v2-comparison.jpg
```

## Adapter

`adapter.mjs` is loaded inside the game page and wraps `window.__TRAILER__`. Every member is optional. The defaults understand the common hook shapes (`scene(id, o)`, `setup({...})`, `step(dt, speed[, draw])`, `skip(s)`, `camera(fn)`, `cues()`, `mix()`), find the three.js renderer, scene and camera, and locate characters by their head bones. `studio probe <slug> --scene <id>` works with no adapter at all.

The adapter always comes from your checkout, so the same file drives the baseline and the overhauled game. Branch on `ctx.baseline` or `ctx.engine` where internals moved, and return `null`/`false` from `actors`/`camera` to fall back to the defaults.

```js
export default async ctx => {
  const { SCENES } = await ctx.import('js/campaign.js');   // path from the game root
  return {
    slug: 'my-game', title: 'My Game',
    load: shot => ctx.T.scene(shot.scene, { seed: shot.seed, ...shot.opts, hud: shot.hud }),
    actors: () => ctx.g.actors.map(a => ({ id: a.who, root: ctx.view.figs.get(a.id)?.root, hero: a === ctx.g.p })),
    scenes: () => SCENES.map(s => ({ id: s.id, label: s.title, scene: s.id, at: 2 })),
  };
};
```

| member | purpose |
| --- | --- |
| `slug title query tierParam tiers hook path gfxParam gfxValues` | Static strings read before the page opens. `query` defaults to `trailer=1`, `tierParam` to `q`. `tiers: { min: 'minimal' }` renames tiers. `--gfx` always sets `?gfx=webgl\|webgpu`; if the game has a switch of its own, add `gfxParam: 'backend', gfxValues: { webgl: 'kit', webgpu: 'kit' }`. `export const query = ({tier, gfx}) => '...'` builds it dynamically. `clock: true` replaces `performance.now` and `Date` with a stepped clock. |
| `ready(ctx)`, `init(ctx)` | Wait for the hook; run once per page. A factory may read `ctx.T` at once. If the game has no hook, add `export const waitForHook = false`. |
| `load(shot, ctx)` | Open the scene. `shot.hud` and `shot.seed` are always set. |
| `step(dt, {speed, draw}, ctx)`, `skip(sec, ctx)` | Advance. Return event names for `until`. |
| `camera(fn, ctx)` | Install `fn(dt) -> pose`, or release with `null`. `ctx.nativePose(p)` gives THREE vectors under the usual names; `ctx.applyPose(cam, p)` sets a camera. |
| `nativeCamera(spec, ctx)` | Receives `cam.native`. |
| `engine(ctx)`, `graphics(ctx)` | The kit engine, or `{host, renderer, scene, camera, canvas}`. Found automatically in most games. |
| `actors(ctx)` | `[{ id, root, figure, headBone, pos, yaw, head, forward, height, hero, speaking, foe }]`. `yaw` in radians, 0 faces +z. |
| `clampCamera(from, to, ctx)` | Pull a derived camera in front of walls. |
| `hud(on, ctx)`, `settle(ctx)`, `after(shot, ctx)` | Hooks around loading. |
| `stats(ctx)`, `state(ctx)` | Extra numbers and state saved per shot. |
| `capture({type, quality, settle}, ctx)`, `grab` | Custom readback. Pass `settle` on to the engine; it is 0 for video frames. `grab: 'canvas' \| 'page'`. |
| `settleFrames`, `redraw(ctx)` | Frames drawn before a still, and how to redraw without advancing when the kit engine does not draw the frame. |
| `audio`, `say`, `cues` | Voice, music and effects for trailers. See [Audio](#audio). |
| `scenes(ctx)` | Shot list for `survey`. |
| `actions` | `{ name(args, ctx) }` for `actions` in shots. |
| `css`, `reuse`, `rig` | Always-on CSS; shots per page; `{ forward, eyeUp, eyeFwd }` for odd rigs. |

`ctx` has `T` (the hook), `attempt` (0, then 1 on the first retry), `g` (game), `view`, `engine`, `gfx3d`, `shot`, `t`, `events`, `tier`, `gfx`, `baseline`, `generic` (the defaults), `import(path)`, `url(path)`, `actors()`, `actor(name)`, `pose()`, `step()`, `skip()`, `idle()`, `v3()`, `cam` (vector helpers).

With a kit engine, create it with `fixedStep: true` under `?trailer=1`. Studio finds `window.__KIT__`, calls `prepare()` and `cut()`, reads `stats()`, `capture()` and `readPixels()`, and feeds `setFocus` and `setSubject` from the shot camera. An embedded engine (`attachEngine`) is treated as the owner of the frame only with `post: true`; `engineCapture: true|false` and `engineFocus: false` override that. If skipped frames stub your renderer's `render`, call `engine.update(dt)` there so kit systems keep moving.

### Audio

```js
audio: {
  lines: () => [{ id, text, speaker, direction, file, offset, duration, byteOffset, byteLength }],
  voice: id => ({ file: 'assets/voice/c01.bin', byteOffset: 25632, byteLength: 48000, duration: 11.9, text: '...' }),
  music: (name, seconds) => ({ file: `assets/audio/${name}.mp3`, offset: 0.5, bpm: 120, loop: true }),
  tracks: () => [{ id: 'theme', bpm: 120, duration: 90 }],
  sfx: (cues, seconds) => ctx.T.mix(cues, seconds),   // cues: [{ t, name, gain, ...original fields }]
},
cues: () => ctx.T.cues(),                              // [{ t, name | n, gain | v }] or [{ t, voice: id }]
say: (line, { delay, env, who }) => {},                // lip sync; env holds 50 loudness values a second
```

The fields are those of the face module's manifest. `offset` and `duration` are seconds. `byteOffset` and `byteLength` select one self-contained clip inside a pack. The older `{ offset, bytes, unit: 'bytes' }` is read the same way. Paths are relative to the game folder or the repo root. Instead of a file, return an `AudioBuffer`, encoded bytes, `{ pcm: Float32Array | Int16Array, rate, channels }`, or base64 16-bit PCM.

A manifest at `tests/<slug>/v2/inventory/voices.jsonl` (also `voice.jsonl`, `lines.jsonl`, or the same names in `tests/<slug>/v2/` or `tests/<slug>/`) is found automatically, so `audio.lines` and `audio.voice` are then optional. Without `say`, studio drives `engine.services.face` when the kit's face module is installed.

## Shot list

```json
{
  "game": "red-rising", "adapter": "./adapter.mjs",
  "defaults": { "at": 1, "seed": 7 },
  "shots": [
    { "id": "lykos", "label": "Lykos", "group": "lykos", "tags": ["interior"], "scene": "2.3", "opts": { "until": "explore" }, "pick": 1 },
    { "id": "eo", "scene": "2.4", "cam": { "face": "eo", "angle": -20 }, "ref": "the-last-of-us-part-i/03" },
    { "id": "duel", "scene": "31.1", "opts": { "until": "play" }, "until": { "event": "hit", "max": 20 }, "cam": { "two": ["hero", "foe"] }, "motion": { "dur": 2, "frames": 6 } }
  ]
}
```

| field | meaning |
| --- | --- |
| `id` | Required. Letters, digits, `.`, `_`, `-`. |
| `label group tags note` | Shown on sheets; `group` and `tags` drive `--tag` and summaries. |
| `scene opts` | Passed to `load`. Generic loader also takes `call` and `args`. |
| `at` | Seconds simulated after loading. |
| `until` | `{event, count, max, soft, after, before}`, `{expr: "g.mode === 'play'"}`, or a function in `.mjs`. |
| `pre` | Seconds simulated with the shot camera already bound. |
| `hud seed size dpr tier query css hide` | Per-shot overrides. |
| `device` | `phone`, `phone-landscape`, `tablet`, `tablet-landscape`, `desktop`. |
| `settle` | Frames drawn before the still. Default 12 when the kit engine uses temporal antialiasing, otherwise 1–2. A value of 1 or 2 in a list is ignored on a temporal engine, since lists written for older renderers carry it; use `--settle` or `0` to force fewer. |
| `setup(ctx)`, `each(ctx, t, dt)` | Code hooks in `.mjs` lists. They are serialised, so use only arguments and globals. |
| `actions` | `[{ t, do, args }]`. |
| `motion` | `{ dur, frames, fps, video, cols }` writes `<id>.strip.jpg` and optionally `<id>.mp4`. |
| `speed` | Time scale during motion. |
| `look env exposure` | Kit engine look, environment and exposure offset in stops. |
| `ref` | Reference image for review sheets. |
| `pick` | `true` or an order number: include in the deliverable. |
| `expect` | Flags to tolerate: `dark fog snow mono neon space sky dof same` or flag names. |
| `weight` | Importance 0..3 when ranking weak shots (default 1). |

### Cameras
Angles are degrees, distances metres. Any number may be `[from, to]` or `{ keys: [[t, v], ...] }` to animate over the shot.

- none or `"game"`: the game's camera
- `{ pos, look | target, fov, roll, focus, dof }`, with `rel: actor` for coordinates in an actor's frame
- `{ face: actor, angle: 20, pitch: 0, frame: "eyes|face|close|bust|waist|body", dist, fov: 30, shift }`
- `{ orbit: actor | [x,y,z], angle, dist, height, lookHeight, side, lead, spin, abs, follow, track }`
- `{ two: [a, b], side, angle, dist, height }`, `{ over: [a, b], side, dist }`
- `{ game: true, push, dolly, zoom, offset, pan, tilt, follow }` (`follow: true` rides the live game camera)
- `{ path: [{ t, pos, look, fov }], ease, curve }`, `{ native: ... }`, or `(t, ctx, u) => pose`
- Common: `ease` (`smooth linear in out inout glide`), `dur`, `shake`, `free` (skip clamping), `damping`, `dof` (0..1; 0.5 is the kit engine's default strength), `aperture` (f-number).

Actors: an id, `hero`, `speaker`, `foe`, `nearest`, or an index.

## capture

`--tier high --size 1280x720 --gfx webgl|webgpu|auto --scale 0.5 --settle N --format png`
`--baseline` (commit `13086b15`), `--rev <sha>` or `--root <checkout>` choose what is rendered.
`--only a,b* --skip c --tag face --hud on|off --motion --video --jobs N --retries 2 --timeout 600 --reuse 10 --force --force-tier --strict --no-metrics --sheet --against <dir>`
`--lock <dir>` reuses the camera poses recorded in another capture. `--query k=v`, or `"query"` at the top of a list, adds URL parameters to every shot.

Kit owners can capture the harness with `"game": "kit-harness", "demo": "cast"`; see `adapters/kit-harness/`.

Output: `<id>.jpg`, `manifest.json`, `metrics.json`, `metrics.md`. Rerunning recaptures only what changed. Exit code 2 means some shots failed.

## compare and sheet

`compare <before> <after> <out.jpg>`. A file name containing `comparison` selects `--layout deliver` (4–6 pairs, 2560 px wide, under 5 MB; `--cols 2` gives 3200 px). Otherwise `--layout review` adds metrics, flags and costs.
Options: `--only --n --title --subtitle --labels A,B --ref <dir|names> --no-ref --per-sheet --sort worst|least|most --flagged --no-stats --font file.woff2 --accent #hex`. Extra pages are `review-1b.jpg`, `review-1c.jpg`.

`sheet <dir> <out.jpg> [--cols 4 --sort worst --flagged]` makes a contact sheet.

## metrics and survey

`metrics <dir|images> [--baseline dir] [--json] [--limits '{"lowDetail":0.15}']`. Images are analysed at 960 px. Luma is 0–255. `crushed` is the share below 8, `clipped` at or above 250. `subject` is the brightness of the lit tenth of the frame. `sharpness` is edge steepness in the sharpest regions (0.7 typical, under 0.56 is soft). `detail` is the share of pixels on an edge. Thresholds come from about 190 screenshots of current high-end games.

`calls` and `tris` count every pass; `mainCalls`/`mainTris` the largest scene pass. `texMB` is live GPU texture memory and includes what earlier shots in the same page left cached; use `--reuse 1` for isolated numbers.

`survey <adapter|shots> <outdir> [--tier medium --size 480x270 --max 100 --every 2]` sweeps every scene and writes worst-first sheets to `<outdir>/_sheets/`.

## refs

`refs "Cyberpunk 2077" "Alan Wake" --n 8` or `refs --genre scifi,faces` downloads Steam screenshots to `/tmp/refs/<game>/NN.jpg` with a contact sheet. Refer to them as `<game>/03`. They are for private comparison only.

## Improvement loops

One command per loop. It recaptures the chosen shots, compares each with the previous loop and the baseline, ranks the weakest shots and appends an entry to `loops.md`.

```sh
$S loop init tests/red-rising/v2/shots.json --ref "Elden Ring,For Honor"   # once; captures or adopts the baseline
$S loop try --only lykos,duel                                              # look before committing to it
$S loop --only lykos,duel --problem "Mine walls read as flat boxes" --fix "Rebuilt the Lykos set with kit rock and baked light"
$S loop rate large                                                         # or pass --gain large above
$S loop --worst 6 --problem "..." --fix "..." --gain small                 # the six weakest shots
$S loop revert                                                             # undone; no longer counted
$S loop deployed 1a2b3c4d                                                  # stamps every undeployed loop
$S loop status                                                             # count and whether stopping is allowed
$S loop review /tmp/review-1.jpg                                           # baseline vs now, from stored frames
```

After the first call the shot list may be omitted. Selectors: `--only --skip --tag --area --worst N`; default is every shot. A `try` followed by `loop` on an unchanged tree reuses the frames.

- `--area` / `--focus`: `places characters props creatures motion effects light`, inferred from tags or set with `"area"` on a shot.
- `--motion` includes motion strips (and adds them to every selected shot when a selector is given); `--video` records clips.
- `studio loop mark <id> "hands clip the rifle"` pins a shot near the top until it changes.
- A loop in which nothing visibly changed is refused (exit 3) unless `--allow-same`.
- Settings persist after first use: `--tier --size --gfx --settle --ref`. They can also live in the shot list: `"loop": { "tier": "high", "size": "1280x720", "ref": ["Elden Ring"], "dir": "...", "keep": 3, "lock": true }`.

Ranking combines distance from typical reference statistics, missing change since the baseline, loops since the shot last changed, your marks and the shot's `weight`. It is a prompt for where to look. `gap` in the log is that distance; lower is closer to typical.

Storage: `<dir>/loops.md` plus `<dir>/loops/` holding `history.json`, one compact sheet per loop (about 0.5 MB) and full frames for the baseline and the last three loops. `<dir>` defaults to the overhaul's `games/<slug>/` folder in the project store when present, else `/tmp/studio/loops-store/<slug>`; override with `--dir` or `STUDIO_LOOPS`. An existing `<dir>/baseline/` is adopted and hand-written entries in `loops.md` are counted. Working frames are under `/tmp/studio/loops/`.

### Keeping loops cheap and repeatable
Compiled shaders are cached in `/tmp/studio/profiles`, which roughly halves repeat captures. On first use studio checks whether a shot changes with what the page rendered before it. If the game leaks state between scenes, each shot gets a fresh page. Fix the leak (or reset it in `load`) and set `reuse: 10` in the adapter to get the faster path back; `--reuse N` and `--fresh` override.

## Deploying

```sh
$S deploy red-rising --plan            # show the gates derived from tests/red-rising/
$S deploy red-rising --init            # write them to tests/red-rising/v2/deploy.json for editing
$S deploy red-rising                   # run every gate, push nothing
$S deploy red-rising --push            # gates, rebase on trunk, push with retry, wait for live, smoke test
$S deploy red-rising --push --detach   # return after the push; the smoke test finishes in the background
```

Order: restamp → scope check (only `games/<slug>/` and `tests/<slug>/`) → size budget → gates → Nix build → fetch and rebase → quick gates again → `git push origin HEAD:trunk` with retry → record the commit in `loops.md` → live smoke test. Gates that passed on the same tree are skipped on rerun (`--force` reruns). `--full` adds the slower gates, `--quick` runs only fast ones, `--only`, `--skip`, `--keep-going`, `--no-nix`, `--no-smoke`, `--merge`, `--allow <prefix>`.

The local realtime server starts on demand without Nix. `CHROME`, `NODE_PATH` and each test's `*_URL` and `*_SMOKE` variables are filled in. Bombadil must be on `PATH` or in `$BOMBADIL`.

```json
{ "extra": [
    { "name": "old-save", "run": "node tests/red-rising/v2/oldsave.mjs {url}", "server": true, "quick": false },
    { "name": "bombadil:gfx", "bombadil": "tests/red-rising/v2/gfx.spec.ts", "query": "?q=low", "time": "90s" },
    { "name": "sweep", "studio": ["survey", "tests/red-rising/v2/adapter.mjs", "{out}/sweep", "--max", "40"], "full": true } ],
  "smoke": { "test": "ONLY=live node tests/red-rising/browser.mjs", "tier": "low" } }
```
Gate fields: `name run | bombadil+query+time | studio`, `server env timeout retries quick full optional off`. `gates` replaces the defaults, `extra` appends. Files named `tests/<slug>/v2/{check,test,gate,save,compat}*.mjs` and `*.spec.ts` are picked up automatically.

## smoke

`$S smoke <slug> [--rev sha | --any] [--wait 1500] [--out shot.jpg] [--tier low] [--gfx webgpu] [--query k=v] [--step "click:#play;wait:body[data-screen=play];key:Enter"] [--ready "<js expr>"] [--live] [--phone] [--test "<cmd>"] [--ignore <regex>]`

Waits until the live site serves the files changed in `--rev` (default `HEAD`), loads the game, waits for `body[data-screen]` to leave loading, checks for page errors, failed requests and a blank frame, checks realtime health and saves a screenshot with a JSON report. `--live` seats two guests in the game's public room to confirm matchmaking.

## Trailers (early)

`studio trailer help` lists every command. Work files go to `/tmp/studio/trailer/<slug>/`.

```sh
$S trailer init red-rising                          # drafts tests/red-rising/v2/trailer.json from shots.json
T=tests/red-rising/v2/trailer.json
$S trailer tracks $T ; $S trailer lines $T --max 4  # music and short voice lines
$S trailer plan $T                                  # timeline, voice placement, frames left
$S trailer preview $T                               # strips of stills per shot
$S trailer animatic $T                              # 480x270 at 12 fps with sound
$S trailer make $T /tmp/red-rising-v2-trailer.mp4   # render 1080p60, edit, mix, check
```

```json
{ "game": "red-rising", "title": "Red Rising", "tagline": "...", "bpm": 120,
  "style": { "theme": "cinematic", "accent": "#d8452f" },
  "shots": {
    "open": { "scene": "1.2", "opts": { "until": "play" }, "at": 3, "cam": { "game": true, "follow": true, "push": [0, 0.2] } },
    "eo":   { "scene": "4.3", "cam": { "face": "eo", "angle": [8, 20] }, "say": { "id": "0cad093bac", "t": 0.3 } },
    "duel": { "scene": "31.1", "until": { "event": "hit", "after": 1, "before": 0.5 }, "speed": [[0, 1], [0.5, 0.4]],
              "actions": [{ "on": "hit", "delay": 0.1, "do": "fury" }], "cam": { "two": ["hero", "foe"] } } },
  "edit": [ { "shot": "open", "beats": 8, "fadeIn": 0.4 }, { "shot": "eo", "beats": 6, "transition": "dissolve" },
            { "card": "text", "text": "Break the chains", "beats": 4 }, ["duel", 8, 0, { "transition": "dip" }],
            { "card": "end", "len": "fill", "transition": "flash" } ],
  "music": [{ "track": "war", "from": 0, "fadeOut": 1 }],
  "voice": [{ "line": "content with peace", "t": 0.3, "to": 2.6 }, { "id": "29e6a93cf0", "t": "duel+1b" }],
  "sfx": [{ "t": "end", "sound": "synth:impact" }], "accents": true }
```

- Times: seconds, `"4b"` beats, `"2bar"`, `"cut+0.5"`, `"cut.end-1b"`. The edit must total 30 s; `len: "fill"` or `fit: "last"|"scale"`.
- Cuts: `shot in beats|bars|len|until rate transition grade vf zoom flash fadeIn fadeOut text hold sfxGain mute`, or `card`, `file`, `image`, `color`.
- Transitions: `cut dissolve dip dipwhite flash whip wipe zoom blur`, as `"dissolve:0.4"`.
- Shots take every capture field plus `speed`, `say` (voice with lip sync), `from` (inherit), `blur` (sub-frames). `until.before` starts ahead of an event; actions accept `on`/`when`/`delay`.
- Cards: `title end text` with `title subtitle kicker url cta footer logo bg html draw`. Themes `cinematic modern tech literary bold minimal`; the game's fonts are borrowed.
- Mix: `music ambience voice sfx gameSfx mix:{duck,margin,levels,bus,mute}`. Built-in accents `synth:impact|hit|boom|riser|whoosh|swell|braam|tick|drone|heartbeat`. Mastered to -14 LUFS under -1 dBTP.
- Rendering is chunked and resumable. `submit --farm <dir>`, `work <dir>`, `pull --wait` share it across machines. `bench` measures savings; `render.savings` or adapter `savings` apply them.
- `check` covers container, streams, loudness, black, frozen and jumping frames, and speech recognition (installs faster-whisper into `/tmp/kit/asr`; `--no-asr` skips).

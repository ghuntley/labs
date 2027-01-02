# Audio

Original score, ambience and effects for Dark City, and the Web Audio runtime that plays them.

```js
import { createAudio } from './audio/index.js';
const audio = createAudio({ quality: R.q });
audio.attach(ctx, masterBus);                 // ctx and its unlocking belong to the host
await audio.preload({ music: ['dread'], sfx: ['phoneRing', 'glassBreak'], ambience: ['room'] });
audio.music('dread', { fade: 3 });
audio.ambience('room');
audio.sfx('phoneRing', { pos: [4, 1, 2] });
const hum = audio.loop('tuneHum', { power: 0 });
hum.set({ power: 0.7 });                      // every frame is fine
hum.stop();
audio.listener(camera);                       // or listener(pos, fwd)
audio.update(dt);
```

Every call is safe before `attach` and in Node. Music, ambience, loops and mix settings asked for early start when a
context arrives. Unknown ids are ignored. Calling `music`, `ambience` or `intensity` every frame with the same value is fine.

## Interface

`createAudio({ capture, quality, seed, onCaption })`

- `quality`: a tier name or `R.q`. `min` and `low`, and phones on `medium`, decode at lower rates, keep less in memory,
  use shorter reverb and fewer voices. `min` also skips background loading.
- `seed`: varies round robins and scattered ambience.
- `onCaption(c)`: see Captions.

| Call | Notes |
| --- | --- |
| `attach(ctx, destination)` | Builds the graph into `destination` (default `ctx.destination`). |
| `preload({ music, sfx, ambience, loops })` | Ids, one id or a list. `sfx` also takes bank names (`core tune fight world street city amb`) or `'all'`. Before `attach` it fetches the files and decodes them later. Two music cues stay decoded. |
| `sfx(id, { pos, vol, rate })` | Also `delay` (s), `dur` (cut short, s), `pan` (-1..1, without `pos`), `wet` (reverb send), `cutoff` (Hz), `variant` (index), `step` (raise by scale steps), `radio`. Returns a handle with `stop(fade)`, `playing`, `duration`. |
| `loop(id, { pos, vol, rate, power, fade })` | Handle with `set(o)` and `stop(fade)`. `power` 0..1 drives the character of the loop (see below); `level`, `intensity`, `strength`, `k`, `amount`, `charge`, `strain` and `speed` are read as `power`. `set` also takes `glide` (s) and `cutoff`. `radio` at the start. `set(number)` sets `vol`. Give `pos` at the start for a positional loop. |
| `music(id, { fade, level })` | Crossfades. `'silence'` or `null` fades out. Also `intensity`, `offset` (s), `restart`, `pos` (place it in the world) and `radio` (through a small loudspeaker). |
| `intensity(v)` | 0..1, from the cue's resting mix up to its full arrangement. The second layer moves on the next beat. It holds across cues until `stopAll()`; `null` is the same as 0. |
| `ambience(id, { fade, level, reverb })` | Crossfades and picks the matching reverb. `frozen` always cuts in fast and takes fading music and ringing bells with it. |
| `listener(pos, fwd)` | `[x,y,z]`, `{x,y,z}` or an Object3D. `fwd` is a direction or a yaw angle. A camera alone supplies both. |
| `duck(v)` | 0..1 under speech: music down 6 dB with an extra dip in the speech band, ambience 4 dB, effects 3 dB. Holds through short gaps between lines. |
| `muffle(v, seconds)` | 0..1 low-pass over everything except interface sounds. |
| `reverb(kind, { fade })` | Pins a space. `'auto'` follows the ambience again. A pin also lapses when the ambience changes more than half a second later. A set's `hall` gives way to the space of `underworld`, `space`, `frozen`, `sea`, `beach` and `memory`. |
| `volumes({ music, sfx, ambience, master })` | Linear 0..1 (up to 2). Returns the current values. |
| `pause(on)` | Fades the world out and holds music and loops where they are. Interface sounds still play. |
| `update(dt)` | Seconds. A slow fallback timer covers gaps. |
| `stopAll(fade)` | Stops everything and clears intensity, ducking, muffling and reverb. |

Additions: `step(material, o)` plays the footstep for a `MATERIALS` id. `city(city, { vol, voices, bed })` voices a core
`City` until the returned handle's `stop()` or `stopAll()`. `captions(fn)`, `has(id)`, `state()`, `dispose()`,
`clearCues()`, `listenerPos()`. Exports: `CATALOG` (`music ambience sfx loops reverbs`, `info(id)`), `TUNING`,
`mixCues`, `toWav`.

## Capture and offline mix

With `capture: true` nothing plays. Each call becomes `{ t, type, id, o }` on the clock advanced by `update(dt)`, and
`cues()` returns the list as plain JSON. `mix(cues, seconds, rate, { from, tail, normalize, seed })` renders it through
the same graph in an `OfflineAudioContext` and resolves to a stereo `AudioBuffer`. It needs a browser page.

- `from`: start this many seconds into the list. Music, ambience, loops and settings in force at that moment carry in.
  Cues with negative `t` work the same way.
- `tail`: fade out over the last seconds. `normalize`: scale the peak to this value.

Cues can also be written by hand: `{ t: 2, type: 'sfx', id: 'gunshot', o: { vol: 0.8 } }` or `{ t: 2, sfx: 'gunshot' }`.
Loops are `{ type: 'loop', id, o: { h: 1, ... } }`, then `{ type: 'set', id: 1, o }` and `{ type: 'stop', id: 1, o: fade }`.
`tests/dark-city/audio/demo.mjs` is a worked example. `toWav(buffer)` gives 16-bit WAV bytes.

## Music

Twenty seamless loops of 34 to 58 seconds, each with a base and one added layer. Four themes recur: Murdoch's search
(D minor), the same reach in D major for Shell Beach, Emma's theme, and the Strangers' wedge opening out from one note.

| id | Character | `intensity` adds |
| --- | --- | --- |
| title | Bell, ticking strings, the search theme on horn | Choir, brass, drums |
| dread | Low clusters, far bell, the wedge in the cellos | Heartbeat drums, men's voices |
| mystery | Harp and celesta, a questioning clarinet | Pulsing cellos, voices |
| noir | Muted trumpet and tenor over brushes and walking bass | Strings, brass stabs |
| sorrow | Solo violin, then cellos, over sparse piano | High strings, voices, harp |
| tension | Ticking ostinato in the low strings | Drums, brass, racing violas |
| chase | Hammering strings, the search theme in the horns | Choir, trumpets, more drums |
| wonder | Lydian harp, celesta, flute | Choir and horns |
| tuning | Clockwork pizzicato, struck iron, an endless rise | Brass, choir, heavy drums |
| underworld | Men's voices in fifths, iron in the dark | Full choir, trombones, drums |
| investigation | Walking bass, pizzicato, bassoon | Driving cellos, horns |
| romance | Emma's theme on oboe, then strings | Fuller strings, horn, harp |
| memory | Shell Beach on music box and old piano, worn like film | Strings and flute |
| revelation | Vast slow chords, choir and organ | Full choir, brass, timpani |
| battle | The search theme against the wedge, full brass | Choir, bells, more drums |
| triumph | The search theme in the major | Choir, trombones, drums |
| dawn | The Shell Beach theme, woodwinds then strings | Strings, horns, choir |
| club | Slow mambo-jazz, tenor and alto saxophone | Brass riffs, bongos, marimba |
| club2 | Smoky ballad for tenor, piano and brushes | Strings and clarinet |
| accordion | Mournful solo air in three | Doubled melody |

`club` and `club2` are instrumental. The `club` ambience is crowd only, so pair it with one of them.

## Loops

| id | `power` |
| --- | --- |
| tuneHum | Harmonic pressure: upper partials open and the pitch leans up |
| machine | Speed and weight of heavy machinery |
| engine | Idle to high revs |
| train | Speed |
| rain, fire, water, wind, steam | Amount |
| clock | Wall clock, one tick a second |
| clockBig | The great clock under the city |
| grind, strain, rumble | Masonry grinding, steel straining, sub rumble, for moving buildings |
| city | The whole city and its machines at work |
| surf | Surf and gulls |
| clash | Two wills locked together |

## Effects

Every id in `SFX`, plus: `stepSoft land cloth phoneHang phoneDial unlock shopBell cellDoor drawer suitcase cup scribble
squeak whistle match tear beads applause cameraFlash settle debris bellToll impact riser tuneHover knife breath
splashBig slosh oar trainHorn clockStart clockTickBig bucket deskBell transform beat beatAcc`. `clink typewriter siren gull dog` and common alternatives (`footstep`, `doorOpen`,
`glassShatter`, ...) are accepted as aliases; the list is in `defs.js`.

`tuneCharge` builds for 1.1 s, the length of an enemy's wind-up, and `riser` for 3 s. `clockStop` cuts off ringing
bells. `heartbeat` is four beats. Tuning and story sounds shift to the key of the playing cue. Major sounds dip the
music briefly. Repeated sounds rotate through variants with small pitch and level changes. Distant one-shots get
quieter but are never lost; interface and story cues ignore position.

A few ids adapt to the moment (`inContext` in `defs.js`, switch `TUNING.on.context`): `clockTick` under the city is
the great clock, a soft `splash` while a `water` loop runs is an oar stroke, rising `uiMove` taps in rhythm games
become notes in key, and `club` ambience straight after `radioOn` becomes `radio`, a wireless in a quiet room.

## Ambience and reverb

Each ambience is one or two beds with scattered one-off sounds. `frozen` is near silence with a faint hum.

Spaces: `none car small room office club corridor hall bath tile lab street alley open tunnel subway underworld frozen
void memory`. Every id in `LOOKS` and `AMBIENCE` maps to one of them, as do names like `bathroom`, `stairwell`,
`lobby`, `cave` and `outdoor`.

## Captions

`onCaption({ id, text, pan, dist, pos })` is called for sounds that carry information. `pan` is -1 (left) to 1 (right).
It also fires when there is no audio context.

## Levels

Levels assume the game's default sliders (music 0.6, effects 0.8) and voices near -16 LUFS. There, music sits near
-24 LUFS and about 6 dB lower under speech, ambience near -31 and held loops near -25. All levels and timings, and switches for each behaviour, are in `tuning.js` (exported as `TUNING`).

## Files

`index.js` interface and offline mix, `engine.js` graph, `store.js` loading and memory, `defs.js` per-sound behaviour,
loops and ambiences, `spaces.js` reverb, `citysound.js` city voicing, `tuning.js` values, `bank.js` generated manifest.

Credits and licences: `assets/audio/CREDITS.md`. The choir credit there is required by CC BY 4.0 and should appear
wherever the game lists credits.

## Rebuilding and testing

```
sh tests/dark-city/audio/build.sh                 # everything; or one step: setup fetch music effects encode review
node --test tests/dark-city/audio/audio.test.mjs
node tests/dark-city/audio/browser.mjs
node tests/dark-city/audio/playthrough.mjs [chapter]   # what the game asks for; OUT=dir saves cues
node tests/dark-city/tools/serve.mjs 8400         # audition at /tests/dark-city/audio/dev.html
```

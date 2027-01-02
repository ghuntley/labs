# audio

An original orchestral-comedy score, 164 sound effects, 23 held sounds and 18 ambiences. Scenes use the usual calls on `g`.

```js
g.music('chase');                              // crossfades over 1.2 s; g.music('none') fades out
g.music('wedding', { now: true });             // hard cut in; picks up where the cue was last cut
g.music('none', { now: true });                // hard cut out
g.heat(1);                                     // 0..1. Above 0.4 the intensity layer comes in, full by 0.9
g.ambience('diner');
g.sfx('boing', { at: barf, vol: 0.8, rate: 1.2 });
const hum = g.loop('engine', 0.6, 0.8);        // held sound: name, volume, rate
hum.set(1, 1.3); hum.stop();
```

## Score

Three tunes run through the score: the hero's, the villain's and the love theme. Every cue loops seamlessly.
The app raises intensity to 1 while an activity runs and drops it to 0.3 afterwards, so layers enter on their own.
A layer waits for the next bar (at most a second) before it enters.

| id | bpm | character | intensity adds |
|---|---|---|---|
| `theme` | 126 | Main title. The hero tune in full brass. | live percussion |
| `villain` | 104 | Pompous minor-key march on the villain tune. | second stem |
| `royal` | 100 | Courtly fanfare with harpsichord. | live percussion |
| `wedding` | 84 | Original processional for chapel organ. |  |
| `cruise` | 98 | Easy seventies cruising on electric piano and vibes. | live percussion |
| `funk` | 108 | Slap bass, clavinet and horn stabs. | live percussion |
| `mob` | 138 | Sour tarantella, then a smoky swagger. | live percussion |
| `chase` | 152 | Frantic orchestral chase. | second stem |
| `heroic` | 116 | The hero tune, broad and noble. | second stem |
| `desert` | 76 | Wide, dry and lonely. | live percussion |
| `romance` | 72 | The love theme on strings and harp. |  |
| `dinks` | 120 | Bouncy little procession on marimba and bassoon. | live percussion |
| `mystery` | 80 | Celesta, vibes and held breath. |  |
| `temple` | 66 | Hushed choir and bells. |  |
| `sneak` | 112 | Tiptoe pizzicato and bassoon. | second stem |
| `action` | 144 | Driving strings and brass. | second stem |
| `maid` | 92 | The villain march, colossal and faintly domestic. | live percussion |
| `duel` | 132 | Choir and hammering brass. | second stem |
| `escape` | 160 | Flat-out flight. | second stem |
| `triumph` | 108 | Victory statement of the hero tune. | live percussion |
| `diner` | 132 | Roadside boogie. | live percussion |
| `ragtime` | 184 | Vaudeville ragtime. | live percussion |
| `sad` | 64 | Slow, wistful oboe. |  |
| `tension` | 100 | Low strings and a ticking pulse. | second stem |
| `shop` | 124 | Shopping-channel bossa. | live percussion |
| `circus` | 168 | Oompah gallop with calliope. | live percussion |

## Sound effects

Every id in `core/vocab.js` has a sound. Most come in several takes dealt from a shuffle bag, with slight pitch and level
variation. Rapid repeats ease back, each sound has a voice cap and a minimum gap, and big hits duck the score briefly.

Added here: `saberSwing` `bleep` `sweep` `creep` `dink` `dinkLo` `tap` `tapHi` `cymbal` `snare` `stomp` `clap` `whistle` `coin` `blip` `lockOn` `swish` `boost` `kazoo` `crickets` `ooh` `chuckle`.

- `saberSwing`, `swish`, `boost`, `lockOn`, `coin`, `blip`: combat, flight and pickups.
- `bleep` `sweep` `creep`: single radar noises. `dink` `dinkLo`: little marching chirps.
- `tap` `tapHi` `cymbal` `snare` `stomp` `clap`: rhythm hits. `whistle`, `kazoo`.
- `chuckle`: a small laugh, also used whenever `laugh` is asked for below volume 0.45. `ooh`, `crickets`: audience reactions.

A line delivered with a "good" rating earns a chuckle when it ends, unless the line has its own reaction or studio laughter is off.
Unknown names fall back to the synthesizer in `synth.js`.

## Held sounds

`engine` `hum` `saberLock` `alarm` `siren` `klaxon` `vacuum` `blow` `warp` `sputter` `tractor` `schwartz` `strain` `wind` `fire` `static` `rumble` `heartbeat` `gears` `rewind` `gallop` `flamer` `steam`.

These names are listed in `HELD_SOUNDS` in `ids.js`, because `LOOPS` in the vocabulary means body poses.
Some emitter names work too (`saber`, `thrust`, `engineBlue`, `alarmLight`, `sandBlow`, `electric`, `vortex`, `plaid`).
Any other effect name repeats its first take. Up to six play at once; the oldest gives way.

## Ambience

`space` `bridge` `chapel` `palace` `rv` `car` `office` `control` `desert` `night` `temple` `city` `prison` `alarm` `canal` `diner` `beach` `crowd`.

## The live band

Rhythm activities get backing played live at their own tempo and locked to the game clock. The score steps back while it plays.
Grooves: `click` `organ` `radar` `dinks` `tense` `vaudeville` `march` `tender` `romp` `chant`. Choose one with `g.play('rhythm', { groove: 'romp' })` or silence it with `groove: null`.
The band freezes on rest notes and on `g.music('none', { now: true })`. Slow-building sounds such as `timpani` become an instant hit on the beat.

## Engine

`new Sound(ctx, { music, sfx, amb })` with `load(chapterId)`, `sfx(name, { vol, rate, pan, dist })`, `loop(name, { vol, rate })`,
`music(id, { fade, now, at })`, `ambience(id)`, `intensity(k)`, `event(e, g)`, `update(dt, g)`, `pause(on)`, `stop()`.
Levels, fades and limits are in `MIX` at the top of `index.js`.

Effects sit in a few packs of separately encoded clips, and each clip is decoded the first time it is needed.
Phones get fewer voices (14 instead of 24), smaller caches and lower decode rates, and load intensity stems only when needed.

### Offline rendering

`await renderOffline(cues, seconds, rate = 48000)` resolves to a stereo AudioBuffer mixed like the game. It accepts the log from `app/capture.js` as it is.

```js
[{ t: 0, music: 'action', at: 8 }, { t: 0, heat: 1 }, { t: 0, amb: 'space' },
 { t: 1.2, sfx: 'explode', vol: 0.8, pan: -0.4 },
 { t: 0, loop: 'engine', id: 1, vol: 0.5 }, { t: 4, loop: 'engine', id: 1, stop: true },
 { t: 6, music: 'triumph', fade: 0.5 }, { t: 8, groove: 'vaudeville', bpm: 132, dur: 4 }]
```

## Files

- `index.js` engine, `band.js` grooves and drive patterns, `ids.js` added names, `synth.js` fallback, `bank.js` generated manifest.
- Assets in `assets/audio/`: `music/<id>.mp3`, `music/<id>-hot.mp3`, `amb/<id>.mp3`, and the packs `fx crowd loops band`.

## Rebuilding and testing

Needs Python with numpy and scipy, `fluidsynth`, `ffmpeg` and the FluidR3 soundfont (`SF2=path`).

```sh
python3 tests/spaceballs/audio/build_music.py [cue...]   # score in cues.py
python3 tests/spaceballs/audio/build_sfx.py              # effects in sfx.py, loops and ambience in beds.py
node tests/spaceballs/audio/manifest.mjs
node --test tests/spaceballs/audio/*.test.mjs
node tests/spaceballs/audio/browser.mjs [--all]
```

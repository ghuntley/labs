# face

Lip sync, expressions, gaze and listener reactions for kit characters.

An offline tool turns each voiced line into a small performance track (about 100–130 KB per hour of speech). At runtime a `Performer` plays that track on a figure and keeps the face alive between lines. The runtime has no shading, so the same code serves WebGL and WebGPU.

## Quick start

```sh
sh tests/book-kit/tools/face/setup.sh                     # once per machine, installs under /tmp/kit/face
node tests/mygame/face-lines.mjs > /tmp/lines.json        # your extractor, see below
sh tests/book-kit/tools/face/build.sh /tmp/lines.json --out games/mygame/assets/kit/face --split group --report /tmp/face-report.json
node tests/book-kit/tools/install.mjs mygame --modules cast,anim,face
```

```js
import { install } from './kit/face/index.js';

const face = await install(engine, { packs: ['face/c01.bin'] });
const hero = face.performer(heroFigure, { seed: 'hero' });
const rival = face.performer(rivalFigure, { seed: 'rival', rest: 'cold', stance: 'hostile' });
hero.lookAt(rival); rival.lookAt(hero);

// Every frame, before figures update. `line` is whatever your audio system is playing.
function frame(dt) {
  if (line) { hero.sync(line.id, audio.currentTime); rival.hear(line.id, audio.currentTime); }
  else { hero.sync(null); rival.hear(null); }
  engine.update(dt);            // cast figures update themselves; otherwise call figure.update(dt)
}
```

`sync` follows the audio clock, so pausing, seeking and skipping need no extra handling.

When the engine falls back from WebGPU to WebGL, the service and its loaded packs move to the new engine by themselves. Performers on figures that were disposed are dropped; call `face.performer` on the replacements.

## 1. Building tracks

### Manifest

A JSON array, JSON Lines, or an object `{ lines: [...], ...options }`.

```json
{ "id": "c01_014", "file": "games/mygame/assets/voice/c01.bin", "byteOffset": 48211, "byteLength": 20344,
  "text": "You came back. [angry] After everything?", "speaker": "mara", "direction": ["surprised", "guarded, then furious"], "group": "c01" }
```

| Field | Meaning |
| --- | --- |
| `id` | Required. The id your game passes to `sync`. |
| `file` | Any audio ffmpeg reads. Relative to `--root`, the manifest's `root`, the manifest's folder, the working directory or the repo root. Leave it out for a text-only line. |
| `offset`, `duration` | Seconds into `file`, for audio sprites. |
| `byteOffset`, `byteLength` | A self-contained clip inside a concatenated pack. `offset` together with `bytes` is read the same way. |
| `text` | What is said. `[tags]`, `{cues}` and `<tags>` are not spoken. A tag at the start sets the mood, a later tag changes it there, and `{laugh}`, `{sigh}`, `{gasp}`, `{sob}` shape the matching sound. |
| `said` | The script with its cues still in place. Used instead of `text` when present. |
| `speaker` | Loudness and pitch are judged against each speaker's own average. `voice` groups several speakers that share one voice. |
| `direction` | Your emotion tag, free acting notes, both (`["fear", "shaking"]` or `"fear: shaking"`), or an object. The leading tag decides unless it only names a manner such as `whisper`. "calm, then angry" changes mood partway, and "calm, then@Now angry" changes it at that word. |
| `mood`, `k` | Force an expression and intensity (0..1). |
| `delivery` | Force flags: `whisper shout laugh sing cry soft strained`. |
| `emphasis` | Multiplier on intensity. |
| `group` | With `--split group`, one pack per value. |
| `parts` | `[{ text, mood?, k?, direction?, emphasis?, mute?, lang?, align? }]` instead of `text`. Each part can carry its own mood and language. `mute` parts (narration in the same clip) are aligned but leave the mouth still. A part with `align: "free"` takes the sounds heard between its neighbours. |
| `silent` | `true` marks an inner thought: the face shows the feeling and the mouth stays closed. |
| `mouth`, `blink` | Scales on speech and blinking for this line. `mouth: 0` equals `silent`; `blink: 0` holds a stare. |
| `lang` | Language such as `fr` or `la`. French, Spanish, Italian, German, Latin and Portuguese have their own rules, and quotations in them inside English are recognised without a hint. Other languages get an approximate reading. The aligner may correct any of these from the audio. |
| `align` | `"free"` ignores the text and follows the sounds heard. Use it for invented chants and gibberish. |

Other fields are ignored, and `--where` can filter on them.

Options beside `lines`, or in `--config file.json`:

```json
{ "moods": { "noir": "solemn", "grand": ["proud", 0.8], "hushed": { "expr": "tense", "k": 0.4, "delivery": ["whisper"] },
             "ask": { "expr": "curious", "k": 0.6, "loose": true } },
  "lexicon": { "Agea": "ah jee ah", "Eo": "/EY1 OW0/" },
  "replace": [["([bB])loodydamn", "$1loody damn"]],
  "speakers": { "sevro": { "gain": 1.1, "rest": "sly" }, "voice": { "silent": true }, "taken": { "blink": 0 } } }
```

`moods` maps your vocabulary onto expressions. Most common words already resolve. A `loose` entry is a fallback for a broad family and gives way when the note names a clearer feeling. `lexicon` takes a respelling or `/ARPAbet/`, also for hyphenated names. `replace` is a list of regular expressions; `$1` works. `"detectLang": false` turns off recognition of quotations.

### Command

`sh tests/book-kit/tools/face/build.sh MANIFEST --out DIR|FILE.bin`

| Flag | Effect |
| --- | --- |
| `--split group` | one pack per group |
| `--where visible`, `--where '!narration'`, `--where speaker=a,b`, `--where kind!=comm` | filter lines; repeatable |
| `--only id,id`, `--limit N` | build a subset |
| `--report r.json` | per-line mood, confidence and throughput |
| `--dump d.json` | decoded tracks and word timings |
| `--aligner phoneme\|char\|energy` | default is the best one installed. `phoneme` runs at about 10× real time on four cores with 15 ms mean boundary error; `char` at about 22× with 23 ms. |
| `--jobs N`, `--root DIR`, `--config F`, `--no-cache` | |

Analysis is cached per line and the acoustic pass per clip, so changing moods, text or direction later is quick. Build a whole game at once where you can, because each speaker's baseline comes from the lines in the run.

Read the report. `doubtful` lists lines whose audio disagrees with their text; those fall back to the sounds heard. `unknownTags` lists direction tags to add to `moods`. Each line also lists mid-line turns (`then`) and languages found (`lang`).

`/tmp/kit/face/venv/bin/python tests/book-kit/tools/face/check.py MANIFEST [--by speaker] [--agree]` measures alignment on your own voices without a reference.

### Writing an extractor

An extractor is a short script that walks your story data and prints the manifest. `tools/face/extract/` has working examples for red-rising (byte ranges), recursion (sidecar index), hyperion (several speakers and moods in one clip, split by time), wrinkle-in-time (thoughts, telepathy, possession, marked turns) and snow-crash (free-text directions and chanting), and `common.mjs` has helpers.

```js
// tests/mygame/face-lines.mjs
import { json, emit, walk } from '../book-kit/tools/face/extract/common.mjs';
const lines = [];
for (const ch of json('games/mygame/story.json').chapters)
  for (const n of walk(ch)) if (n.voice && n.who !== 'narrator')
    lines.push({ id: n.voice, file: `games/mygame/voice/${n.voice}.mp3`, text: n.spoken || n.text, speaker: n.who, direction: [n.mood, n.note].filter(Boolean), group: ch.id });
emit({ lines });
```

- Use the text that was actually voiced when it differs from the subtitle.
- Skip narration and off-screen voices, or mark inner thoughts `silent`.
- Give the runtime the same id. If your audio clock is an offset into a long file, subtract the line's start.

## 2. Runtime

### Service

`await install(engine, { packs, moods, lead, defaults, auto })`. `engine` may be `null`. `moods` uses the same forms as the manifest. `lead` shifts the mouth earlier in seconds. `defaults` apply to every performer.

| Call | Result |
| --- | --- |
| `load(paths)`, `add(name, pack)`, `unload(paths)`, `trim(keep)` | manage packs; paths are relative to `assets/kit/` |
| `has(id)`, `info(id)`, `track(id)` | `info` is `{ id, dur, mood, expr, k, arousal, valence, delivery, conf, silent }` |
| `prepare(ids)` | build curves ahead of the first frame |
| `performer(figure, opts)` | a `Performer`, also `figure.performer` |
| `conversation({ members, stance })` | one speaker and many listeners |
| `resolveMood(word)`, `expressions()` | `{ expr, mood, k, delivery, known }` |
| `fromText(text, o)`, `fromAudio(buffer, o)`, `liveInput(src)` | tracks made in the browser |
| `tuning`, `stats()`, `setTier(q)`, `dispose()` | |

### Performer options

`seed`, `rest` and `restK` (resting expression), `gain` (expression strength), `mouth` (speech strength), `headGain`, `life` (idle motion), `blink` (rate, 0 = never), `stance`, `mirror`, `profile`, `speech` (`auto shapes visemes`), `head` (`auto full additive off`), `calibrate` (`{ channel: gain }`), `controls: false` (leave `pupil tears flush pallor` alone), `driveLook: false`, `gestures: false` (no unprompted body gestures).

### Methods

| Method | Effect |
| --- | --- |
| `sync(id, t, opts)` | Call each frame with the current line and seconds into it. `null` stops. |
| `say(id, opts)` | Play on an internal clock or `opts.clock()`. `seek(t)`, `pause(on)`, `stop()`. |
| `hear(id, t, opts)`, `listen(id \| performer, opts)` | React to someone else. `stance`: `neutral friendly hostile mirror none`. `from`: whom to look at. |
| `setMood(mood, k, { hold, fade, snap })` | Any expression or synonym. `setMood(null)` returns to rest. |
| `lookAt(target, { weight, snap })` | `Vector3`, `[x,y,z]`, `Object3D`, figure, performer, beast or function. |
| `react(name, k)` | `nod shake shrug laugh sigh gasp wince startle smile frown browRaise squint swallow glance tilt eyeroll`. Other names go to anim as gestures. |
| `set({ blink, gain, mouth, life, headGain, rest, restK, stance, head, gestures })` | Change options while running. `setBlink(rate)` is shorthand; `0` or `false` stops blinking. |
| `think(sec)`, `blink()` | |
| `layer(name, weights, fade)` | Add shapes. `layer('chew', 1)`, `'pant'` and `'shiver'` are built-in habits. `layer(name, null)` removes. |
| `pose(weights)` | Hold fixed shapes. |
| `reset()` | After a cut. The next update, even with `dt` 0, lands in the final expression and look. |
| `on(event, fn)` | `start end beat phrase gesture mood *` |
| `state`, `out` | Read-only status and reduced outputs. |

Line options: `mood`, `k`, `to` (look target), `silent`, `mouth` (scale, 0 = silent), `blink` (scale), `gesture` (a name, or `false`), `hold` (seconds the mood lingers), `onEnd`, `clock`, `rate`.

**Lines without a track.** Pass `text`, `audio` (an `AudioBuffer` or `{ pcm, sampleRate }`), `duration` or `direction` in the options. `audio` may also be an `AnalyserNode`, any `AudioNode`, or `() => level` for live input. With nothing at all the mouth babbles until stopped.

**Thoughts and telepathy.** `sync(id, t, { silent: true })` or `{ mouth: 0 }` plays the emotion with a closed mouth and tells anim the character is not speaking.

**Conversations.**

```js
const talk = face.conversation({ members: { a: hero, b: rival, c: guard }, stance: { b: 'hostile', c: 'friendly' } });
talk.sync(line.who, line.id, t);   // each frame; talk.sync(null) when quiet
```

### Expressions

Core moods: `neutral warm joy amused smug sly cold stern angry afraid surprised awe sad grief pain tired disgust determined urgent thinking`.
Finer: `tender relieved proud wry skeptical curious confused shy worried pleading dread tense solemn contempt rage shocked deadpan trance`.
States: `focus effort asleep dead`.

`figure.intent.mood` always holds a core mood and `figure.intent.expr` the finer one. Within a line the feeling builds toward the strongest accent and releases after it (`tuning.arcDepth`).

Flirtatious, seductive and amorous words resolve to `neutral` or a mild `warm`, even when a game overrides them. Words such as "loving" or "passionate" do the same on their own; beside another feeling they leave it standing and keep any warmth restrained.

For a possessed look: `p.set({ blink: 0, life: 0.2 }); p.layer('stare', { mouthSmile: 0.6, eyeWide: 0.3 })`. Undo with `p.set({ blink: 1, life: 1 }); p.layer('stare', null)`.

### Creatures and other rigs

`face.performer(beast)` drives `beast.set('mouth')` and `beast.set('talk')`, choosing `muzzle jaw beak mandibles robot` from the body plan. For anything else read `p.out` (`open wide round close smile frown snarl browUp browDown worry blink squint wideEyes energy pulse ears head`) or map it:

```js
const brain = face.performer({}, { profile: { base: 'pulse', map: { glow: { pulse: 0.8, energy: 0.4, bias: 0.1 } } } });
brain.say(id);            // brain.figure.face.glow now follows the voice
```

Performers on objects without figure stages are stepped by the engine unless you call `p.update(dt)` yourself.

### Working with anim and cast

With an animator on the figure, anim turns the head toward `figure.look` and face adds smaller offsets on top of anim's own posture. Eyes also follow a target given only to the animator. Without an animator, face turns the head itself. `head: 'off'` leaves the pose untouched. On a cut call `anim.reset(); p.reset(); figure.update(0)`.

`figure.intent` carries `mood moodK expr energy arousal valence speaking silent thinking listening beat beatId gesture delivery breath head headDriven`.

Expressions are tuned to cast's shape calibration revision 2 (`meta.face.calRev`). Heads from another revision are compensated automatically.

### Cost and tiers

About 0.02–0.03 ms per speaking face per frame on a desktop core, and no draw calls or textures. Lower tiers update less often and `min` drops minor shapes. Tune in `face.tuning`.

## 3. Track format

A kit pack with `meta.kind = 'face-tracks'`, 100 ticks per second. `meta.silent` lists silent lines and `meta.opts` per-line `blink` and `mouth`. Per line: `ids dur expr k aro val flags conf nseg nev`. Per segment: `cls len att`. Per event: `evt evk evv`. `runtime/face/track.js` documents the classes, events and flags. Lists only grow, and readers skip what they do not know.

## 4. Reviewing

```sh
cd tests/book-kit
sh tools/face/devhead.sh m                                   # stand-in head
node tools/face/capture.mjs stills /tmp/s joy,angry,phone:AA
node tools/face/capture.mjs stills /tmp/s 'a~joy,b~mouth~phone:M/angry' --query 'cast=a,b&manifest=/lib/cast/mine/cast.bin'
node tools/face/capture.mjs stills /tmp/s all --scene ./face-talk.js   # two figures in conversation
node tools/face/trace.mjs pack.bin /tmp/t.json id1,id2 --stats && python tools/face/plot.py /tmp/t.json /tmp/t.jpg
node --test test/face*.test.mjs
/tmp/kit/face/venv/bin/python tools/face/selftest.py
```

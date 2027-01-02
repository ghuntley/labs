# Audio

Web Audio mixer for voiced dialogue, a layered score, ambience and effects. `app/view.js` forwards simulation events here, so chapters normally only call `g.say`, `g.sfx`, `g.music`, `g.intensity` and `g.ambience`.

Voices: Built with Fish Audio.

## Runtime

`createAudio({capture, assets})` returns the object below. The module imports in node and every method is safe before `attach`.

| Method | Notes |
| --- | --- |
| `attach(ctx, out)` | Builds the graph. Music, ambience and dialogue requested earlier start now. |
| `setVolumes({master, music, sfx, voice})` | Each 0..1. |
| `loadChapter(id)` / `unloadChapter(id)` | Loads that chapter's voice pack plus `barks`, which stays resident. Waits at most 12 s. |
| `voiceDur(ch, id)` | Seconds, or 0 when the line has no recording. |
| `say(ch, line)` / `stopVoice(line)` | `line.radio` routes through a telephone filter. |
| `mouth(line)` | Openness 0..1 from the recorded envelope, or `null` when unvoiced. Also writes `line.viseme`. |
| `viseme(line)` | `A E I O U M F` or `sil`. |
| `bark(line)` | Combat chatter on its own channel, placed at `line.actorRef` or `line.pos`. `say('barks', line)` does the same. |
| `sfx(name, o)` | See below. |
| `music(id, {level, fade, vol, offset})` | Crossfades. Repeating the current id only updates the level. |
| `intensity(0..1)` | Fades the upper layer of a layered cue in on the next half bar. |
| `ambience(id, {fade, vol})` | Crossfades the bed. |
| `reverb(r)` | Override the room until `reverb(null)`. |
| `update(dt, {pos, fwd}, {scale})` | Listener, slow motion, ducking, footsteps. |
| `pause(on)` / `stopAll()` | Pausing holds the current line and resumes it in place. |
| `locate(kind, id, ch)` / `mixdown(cues, length)` | Offline mixing for trailers. |
| `state` | Snapshot for debugging. |

## Effects

`g.sfx(name, {pos | at, vol, rate, delay, variant, surface, who})`.

- `step`, `step_run` and `land` pick a variant from `surface` (any SURFACES or MATERIALS id), the ground under `pos`, or the set floor.
- `impact` picks `impact_*` from `surface`. `grunt` and `hurt` follow the speaker's voice from `who` or the actor at `pos`.
- `{loop: true, id}` starts a loop. Call again with the same `id` to move it or change `vol` and `rate`, and `{stop: true, id}` to end it.
- Extra names: `lightning_rifle`, `bullets_drop`, `radio_click`, `impact`, and the loops `loop_fire loop_steam loop_rain loop_electric loop_water loop_wind loop_flies`.
- `phone_pickup` silences ringing. `minigun` is a short burst meant to be fired once every four rounds.

Handled automatically: footsteps for walking actors (from `V.anim.onStep` when present), `slow_in` and `slow_out` on sustained slow motion, `bullet_slow` for rounds passing the hero in slow motion, looping beds on fire, steam, rain, arc and waterfall emitters, and scattered spot sounds over ambience. Each can be switched off in `tuning.js`.

## Music

Most cues have two synchronised layers. The base always plays and the upper layer fades in between intensity 0.25 and 0.85. A fight without its own cue raises the intensity while foes are alive. Music, ambience and effects duck under dialogue.

## Reverb

Chosen from the ambience, look and set bounds. Set `env.reverb` on a set to override it with a preset, a 0..1 amount or `{preset, wet}`.
Presets: `dry small room office wood corridor hall tile tunnel metal cabin outdoor open cave shaft void`. Common aliases such as `street`, `alley`, `car`, `sewer`, `ship` and `elevator` work too.

## Trailers

With `capture: true` nothing is decoded. `locate('voice', id, chapter)`, `locate('sfx', name)`, `locate('music', id, level)` and `locate('ambience', id)` return `{url, path, start, dur, gain}` in seconds, with `layers` for music. `await mixdown(cues, length)` turns the list from `__TRAILER__.cues()` into clips `{t, kind, id, url, path, start, dur, gain, rate, loop, fade}`, where `loop` is the loop length.

## Files

- `index.js` runtime, `tuning.js` mix values, `catalog.js` per-sound rules, `space.js` reverb and surfaces, `codec.js` Ogg Opus with a CAF fallback for older Safari, `bank.js` generated index.
- `assets/audio/voice/<chapter>.ogg` and `.json`: `{hz, lines: {id: [start, dur, envelope, visemes]}}`. The envelope is one base-32 digit per 1/30 s and visemes run at half that rate.

## Rebuilding

Scripts live in `tests/the-matrix/audio/`. Everything is built under `$MXA_WORK` (default `/tmp/a`).

```
# voices
bash tests/the-matrix/audio/voice/setup.sh
cd tests/the-matrix/audio/voice
python director.py schedule --lines DIR --queue Q     # one good take per line, key chapters first
bash setup.sh run Q NAME                              # any number of workers; touch Q/STOP to end them
python choose.py --lines DIR --queue Q && python pack.py --lines DIR

# score, effects, ambience
cd ../sound
python sources.py && python score.py && python sfx.py && python amb.py && python bank.py
```

Lines are keyed by a hash of speaker, text and direction, so editing a line re-renders only that line. `director.py queue --salt N --ids ch/id,...` adds retakes. Tests: `node --test tests/the-matrix/audio/*.test.mjs`.

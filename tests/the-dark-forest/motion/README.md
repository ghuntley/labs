# Motion, staging and crowds

Code: `js/anim.js` (clips and poses), `js/gfx/motion.js`, `js/gfx/stage.js`, `js/gfx/crowd.js` and `js/areas/motion/`.

## Building and reviewing

```
sh tests/the-dark-forest/motion/build.sh                      # fetch sources, retarget, pack (needs Blender, numpy, scipy)
node --test tests/the-dark-forest/motion/motion.test.mjs
node tests/the-dark-forest/motion/review.mjs out.jpg talk     # frame strips; sets in sets.mjs, or clips:a,b,c
node tests/the-dark-forest/motion/coverage.mjs /tmp/cov 7.5   # the coverage chosen through a conversation
LIST=tests/the-dark-forest/motion/shots.json node tests/the-dark-forest/shots.mjs /tmp/a
```

`clips.py` lists every take and where it comes from. `assets/anims.bin` loads at start; `assets/motion/more.bin` loads with the first scene that has people.

## Poses

Use these as `pose` on a mark (`L.spot`, `L.seat`), a task (`L.goal(..., { work, pose })`) or a bystander (`L.person`).
Leave `pose` out for ordinary standing: each character then idles, listens and speaks in their own way.

| Group | Names |
| --- | --- |
| Standing | `idle`, `attention`, `atease` (hands behind), `clasp` (hands in front), `akimbo`, `pockets`, `fold`, `wait`, `think`, `fret`, `bristle`, `weary`, `slump`, `gaze` (looking around), `gazeup` (shading the eyes), `look`, `cold` |
| Talking | `chat` (speaks on their own), `listen`, `present` |
| Gestures | `salute`, `point`, `wave`, `nod`, `shake`, `shrug`, `laugh`, `cheer`, `clap`, `dance`, `open` |
| Seated (`seat` = height in metres) | `sit`, `sittalk`, `sit2` (stretched out), `sit_think`, `sit_nervous`, `sit_wait`, `sit_table`, `sit_table2`, `sit_table3`, `sit_gaze`, `ride` |
| Low | `kneel` (one knee), `mourn` (both knees), `worship`, `crouch`, `crouch_talk`, `inspect`, `lotus`, `lie` (`seat` = mattress height, head toward -z of the mark) |
| Doing | `work`, `bench`, `pickup`, `dig`, `pull`, `push`, `phone`, `texting`, `read`, `notes`, `hold`, `drink`, `lean`, `call`, `getup` |
| Weightless | `float`, `haul` |

Seated people rest their forearms on a table found in front of them. A mark may say `table: { y, z }` (height and distance of the edge) or `table: false`.

## Cameras

`L.wide` and `L.focus` work as before. `L.shots = [{ pos, at, fov, tall: { pos, at, fov }, on, line, n, chance, always, dof }]` adds suggestions:

- with no condition, the shot is used for establishing and wide views;
- `on: 'say'` offers it when that character speaks (`chance`, default 0.35, or `always`);
- `line: 'some words'` or `n: 0` ties it to one line.

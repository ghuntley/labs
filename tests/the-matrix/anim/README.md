# Animation pipeline

```
python3 fetch.py                                   # sources into $MX_SRC (/tmp/mx/src)
blender -b --python dump_fbx.py -- $MX_SRC/rbd 14 $MX_SRC/rbref/*.fbx $MX_SRC/rb/*.fbx
python3 retarget.py                                # needs numpy, scipy
node build.mjs [clip,prefix*,group]                # writes assets/anim/*.mxa and anim/clips.gen.js
node sheet.mjs /tmp/out.jpg jab,cross --view side  # contact sheets
node --test tests/the-matrix/anim/*.test.mjs
```

`lib/key.mjs` is the key-pose solver, `lib/motion.mjs` edits mocap, `clips/` defines every clip.

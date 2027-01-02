# Portraits

Each `<name>.jpg` is a generated picture of an invented adult, described to the image generator only by age, build, features and skin. No actor or character was named and no reference picture was given. `<name>.npz` holds the GNM head fitted to it.

To add a face:

1. Generate a frontal, evenly lit, neutral portrait on plain grey, hair pulled back, clean-shaven or lightly stubbled.
2. Fit it (needs about 10 GB of memory):
   ```
   git clone https://github.com/google/GNM /tmp/bl/src/gnmrepo
   uv venv --python 3.12 /tmp/bl/gnmenv && VIRTUAL_ENV=/tmp/bl/gnmenv uv pip install -e "/tmp/bl/src/gnmrepo[predict]"
   /tmp/bl/gnmenv/bin/python portraits/fit.py <name>
   ```
3. Give the head a `P_('<name>', ...)` recipe in `people.py` and an entry in `LOOKS` in `portrait.py`.
4. `python portrait.py <name> && python build.py kit`, then set `skin.tex` to `<name>` and `groom.brow` to -1 in `roster.js`.
5. For hair and a beard of their own, add a groom to `GROOMS` in `grooms.py`, set `groom=1` in `LOOKS`, run `python grooms.py <name>` and set `strands: '<name>'` in `roster.js`.

`hands.jpg` is a generated photograph of the back and palm of an adult hand, used by `hands.py`.

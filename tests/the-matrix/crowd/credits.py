"""Write assets/crowd/CREDITS.md from the roster and clip list."""
import os
from roster import ROSTER, HEADS
from clips import sources
from fetch import INDEX, SRC

OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/the-matrix/assets/crowd'))
url = f"https://github.com/{INDEX['repo']}/tree/{INDEX['commit']}"
lic = open(os.path.join(SRC, 'LICENSE.md')).read().strip()
rows = '\n'.join(f"| `{pid}` | {src} |" for pid, src, _, o in ROSTER)
heads = '\n'.join(f"| `{pid}` | {src} |" for pid, src, _, o in HEADS)
clips = f'{len(sources())} captured clips from the same library, listed in `tests/the-matrix/crowd/clips.py`.'
open(os.path.join(OUT, 'CREDITS.md'), 'w').write(f"""# Credits: crowd assets

The bodies in `p/`, the heads in `h/` and the motion in `motion.bin` are derived from the [Microsoft Rocketbox Avatar Library]({url}),
released under the MIT licence. Copyright (c) 2020 Microsoft.

Changes: meshes were reduced to a 24-bone skeleton, split at the neck so that heads and bodies combine, and
simplified into levels of detail; textures were resized, re-laid to favour faces,
segmented into garments, retouched and repacked; motion was cut into loops, resampled and in places adjusted.
The scripts that do this are in `tests/the-matrix/crowd/`. Bags, umbrellas and other carried items are original
geometry built in `crowd/props.js`.

Gonzalez-Franco et al., "The Rocketbox library and the utility of freely available rigged avatars",
Frontiers in Virtual Reality, 2020. doi:10.3389/frvir.2020.561558

## Avatars

| Body and head | Rocketbox avatar |
| --- | --- |
{rows}

| Head only | Rocketbox avatar |
| --- | --- |
{heads}

## Motion

{clips}

## Licence

```
{lic}
```
""")

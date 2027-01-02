#!/usr/bin/env python3
"""Writes assets/audio/CREDITS.md from the sources the build scripts use.   python3 credits.py [--prune]
--prune also drops recordings that nothing uses from recordings.json."""
import os, re, sys, json, glob

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/dark-city/assets/audio/CREDITS.md'))

HEAD = """# Audio credits

The score for Dark City is original music written for this game. Every effect and ambience was built for it from the
recordings below and from synthesis. No audio from the film is used. The scripts that rebuild all of it are in
`tests/dark-city/audio/`.

## Instruments

- **Choir:** Choir samples derived from VocalSet (Wilkins, Seetharaman, Wahl, Pardo 2018), CC BY 4.0,
  https://doi.org/10.5281/zenodo.1442513 — epic-choir by thepok (https://github.com/thepok/epic-choir).
  Licence: https://creativecommons.org/licenses/by/4.0/. The samples were re-pitched, shaped, mixed and reverberated
  in this score. No endorsement by the authors is implied.
- **Orchestra:** VS Chamber Orchestra: Community Edition by Versilian Studios, recorded by Sam Gossner and Simon Dalzell,
  sample cutting by Elan Hickler/Soundemote. CC0. https://github.com/sgossner/VSCO-2-CE
- **Piano, tenor saxophone, organ, percussion and more:** Versilian Community Sample Library by Versilian Studios. CC0.
  https://github.com/sgossner/VCSL
- **Double bass:** 1958 Otto Rubner double bass by D. Smolken. CC0. https://github.com/sfzinstruments/dsmolken.double-bass
- **Alto saxophone:** Weresax by Karoryfer Samples. CC0. https://github.com/sfzinstruments/karoryfer.weresax
- **Brushed drums:** Swirly Drums by Karoryfer Samples. CC0. https://github.com/sfzinstruments/karoryfer.swirly-drums
- **Accordion:** Button Accordion HN, recorded by Jeff Stauffer, prepared by michael02022 for FreePats. CC0.
  https://github.com/freepats/button-accordion-HN
- **Celesta, music box, baritone saxophone:** MuseScore_General.sf2, MIT licence (below).

## Recordings

All from Freesound, dedicated to the public domain under CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/).

"""

MIT = """
## MuseScore_General licence

FluidR3 (original version) by Frank Wen Copyright (c) 2000-02  
Mono conversion (FluidR3Mono) by Michael Cowgill Copyright (c) 2014-17  
Adaptation for MuseScore_General.sf2 by S. Christian Collins Copyright (c) 2018-19  
Temple Blocks instrument provided by Ethan Winer Copyright (c) 2002  
Drumline Cymbals provided by Michael Schorsch Copyright (c) 2016

```
Mono version:  Copyright (c) 2014-16 Michael Cowgill
Copyright (c) 2000-2002, 2008 Frank Wen <getfrank@gmail.com>

Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.
```
"""


def used(rec):
    src = ''.join(open(f).read() for f in glob.glob(os.path.join(HERE, '*.py')) if not f.endswith(('credits.py', 'scout.py', 'fetch.py')))
    words = set(re.findall(r"['\"]([A-Za-z0-9_]+)['\"]", src))
    return {k: v for k, v in rec.items() if k in words}


def clean(t): return re.sub(r'\s+', ' ', re.sub(r'[\[\]`*_<>|\\]', ' ', t)).strip()


if __name__ == '__main__':
    path = os.path.join(HERE, 'recordings.json'); rec = used(json.load(open(path)))
    if '--prune' in sys.argv: json.dump(rec, open(path, 'w'), indent=0, ensure_ascii=False); open(path, 'a').write('\n')
    seen, lines = set(), []
    for r in sorted(rec.values(), key=lambda r: (r['by'].lower(), r['title'].lower())):
        i = r['src'].split('/')[1].split('_')[0]
        if i in seen: continue
        seen.add(i); lines.append(f"- [{clean(r['title'])}](https://freesound.org/s/{i}/) by {r['by'].replace('_', chr(92) + '_')}\n")
    open(OUT, 'w').write(HEAD + ''.join(lines) + MIT)
    print(len(lines), 'recordings credited')

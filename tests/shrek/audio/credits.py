#!/usr/bin/env python3
"""Writes games/shrek/assets/audio/CREDITS.md, listing every recording used from sfx/sources.json."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import packfile

HEAD = """# Audio credits

## Voices

**Built with Fish Audio.**

Every voice is an original synthetic voice designed for this game from a written description. No actor's voice was cloned or imitated, and no audio from the film was used.

- Spoken lines performed with [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3), in the quantised build [ps-naman/drama-3-en-hi-gguf](https://huggingface.co/ps-naman/drama-3-en-hi-gguf). These Fish Audio Materials are licensed under the Fish Audio Community License, Version 1.0. Copyright © 39 AI, INC. All Rights Reserved. Fish Audio does not sponsor or endorse this game.
- Most reference voices designed with [Qwen3-TTS 1.7B VoiceDesign](https://github.com/QwenLM/Qwen3-TTS) by the Qwen team, Apache License 2.0. The rest were designed with Drama 3 itself.
- Sung lines performed with [SoulX-Singer](https://github.com/Soul-AILab/SoulX-Singer) by Soul AI Lab, Apache License 2.0.
- All run through [audio.cpp](https://github.com/0xShug0/audio.cpp).

## Music

The score and every song melody were composed for this game. They are played on these freely licensed samples:

- [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) and the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) by Versilian Studios, CC0 1.0.
- [FreePats](https://freepats.zenvoid.org) sound banks, CC0 1.0: Upright Piano KW, Finger Bass YR, Electric Guitar FSBS (clean and distorted), Spanish Classical Guitar, Ukulele, Button Accordion HN, Jaw Harp, Drawbar Organ Emulation, Tenor Saxophone and World Percussion.
- Drum kit: [MuldjordKit](https://github.com/freepats/muldjordkit) by Lars Muldjord, in the FreePats edition, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The samples were sequenced, mixed and processed into the music.

Celesta, music box, choir and pads are synthesised.

## Sound effects and ambience

Interface chimes, stings, magic, cartoon noises and some room tones are synthesised or played on the instruments above. Shrek's roars and growls layer his synthetic voice over recordings.

The recordings below come from [Freesound](https://freesound.org) and are dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). They were cut, pitched, layered and levelled.

"""


def main():
    src = json.load(open(os.path.join(HERE, 'sfx/sources.json'))); seen = {}
    for name, rs in src.items():
        for r in rs: seen.setdefault(r['id'], (r, []))[1].append(name)
    clean = lambda t: ' '.join(str(t).replace('[', '(').replace(']', ')').replace('|', '/').split())
    rows = [f"- [{clean(r['title'])}](https://freesound.org/s/{i}/) by {clean(r['user'])} ({', '.join(ns)})" for i, (r, ns) in seen.items()]
    open(os.path.join(packfile.OUT, 'CREDITS.md'), 'w').write(HEAD + '\n'.join(rows) + '\n')
    print(len(rows), 'recordings')


if __name__ == '__main__': main()

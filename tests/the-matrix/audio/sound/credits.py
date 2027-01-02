"""Write assets/audio/CREDITS.md from sources.json.   python credits.py"""
import os
import sources

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix/assets/audio/CREDITS.md'))

HEAD = """# Audio

## Voices
Built with Fish Audio.

Dialogue was performed with Fish Audio Drama 3 (drama3-small, a derivative by pentacoxian-dev), run through audio.cpp. These Fish Audio Materials are licensed under the Fish Audio Community License, Version 1.0. Copyright © 39 AI, INC. All Rights Reserved.

Every character voice is an original synthetic voice designed from a written description with Qwen3-TTS VoiceDesign (Apache-2.0). No actor or other real person was cloned.

## Music
Original score written for this game.

Orchestral samples from VSCO 2 Community Edition by Versilian Studios / Sam Gossner, with Ivy Audio / Simon Dalzell (CC0). https://github.com/sgossner/VSCO-2-CE

Choir and a few other instruments from the MuseScore_General SoundFont (MIT). FluidR3 (original version) by Frank Wen, Copyright (c) 2000-02, 2008. Mono conversion (FluidR3Mono) by Michael Cowgill, Copyright (c) 2014-17. Adaptation for MuseScore_General.sf2 by S. Christian Collins, Copyright (c) 2018-19. Temple Blocks instrument provided by Ethan Winer, Copyright (c) 2002. Drumline Cymbals provided by Michael Schorsch, Copyright (c) 2016.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
"""

TAIL = """
## Playback
Audio is decoded with libopus. Copyright 2001-2023 Xiph.Org, Skype Limited, Octasic, Jean-Marc Valin, Timothy B. Terriberry, CSIRO, Gregory Maxwell, Mark Borgerding, Erik de Castro Lopo, Mozilla, Amazon. BSD licence, in opus-LICENSE.txt.
"""


def main():
    m = sources.manifest(); C = m['clips'].values()
    kenney = sorted({c['pack'] for c in C if c.get('pack')})
    people = sorted({c['by'] for c in C if not c.get('pack')}, key=str.lower)
    s = HEAD + '\n## Sound effects and ambience\nSynthesised for this game and layered with public-domain (CC0) recordings.\n\n'
    s += f"{', '.join(kenney)} by Kenney (kenney.nl).\n"
    s += ''.join(f"{p['title']} by {p['by']} ({p['page']}).\n" for p in m.get('packs', {}).values())
    s += f"\nRecordings shared on freesound.org by {', '.join(people)}.\n"
    open(OUT, 'w').write(s + TAIL)
    print(f'{len(people)} recordists credited')


if __name__ == '__main__':
    main()

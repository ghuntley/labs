"""Writes games/shrek-2/audio/cues.js and extra.js from what the music and sound builders shipped."""
import json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '../../..'))
A = f'{ROOT}/games/shrek-2/audio'
load = lambda f, d: json.load(open(f'{HERE}/{f}')) if os.path.exists(f'{HERE}/{f}') else d
cues, snd, chapters = load('music/shipped.json', {}), load('sfx/shipped.json', {}), load('chapters.json', {})
sfx, amb = snd.get('sfx', {}), snd.get('amb', {})
ids = json.loads(subprocess.run(['node', '-e', "import('./games/shrek-2/core/ids.js').then(m=>console.log(JSON.stringify({m:m.MUSIC,s:m.SOUNDS,a:m.AMBIENCE})))"],
                                capture_output=True, text=True, check=True, cwd=ROOT).stdout)


def table(name, d):
    return f'export const {name} = {{\n' + ',\n'.join(f'{json.dumps(k)}:{json.dumps(v, separators=(",", ":"))}' for k, v in d.items()) + '\n};\n'


pre = {ch: [c for c in cs if c in cues][:4] for ch, cs in chapters.items()}
open(f'{A}/cues.js', 'w').write('// Written by tests/shrek-2/audio/manifest.py.\n// CUES: music layers in assets/audio/music. SFX: clips [start, length] in 48 kHz samples of assets/audio/sfx/<p>.ogg.\n'
                                '// AMB: loops in assets/audio/amb with occasional spots [sound, min gap, max gap, gain]. CHAPTER_CUES: what to fetch ahead.\n'
                                + table('CUES', cues) + table('SFX', sfx) + table('AMB', amb) + table('CHAPTER_CUES', pre))
extra = [n for n in sfx if n not in ids['s']]
tempo = ',\n'.join('  ' + ', '.join(f'{k}: {v["bpm"]}' for k, v in list(cues.items())[i:i + 8]) for i in range(0, len(cues), 8))
open(f'{A}/extra.js', 'w').write('// Ids added beyond core/ids.js, and the tempo of every music cue in beats per minute. Pure data.\n// Written by tests/shrek-2/audio/manifest.py.\n'
                                 f'export const MUSIC = {json.dumps([c for c in cues if c not in ids["m"]])}, AMBIENCE = {json.dumps([c for c in amb if c not in ids["a"]])};\n'
                                 f'export const SOUNDS = {json.dumps(extra)};\nexport const TEMPO = {{\n{tempo}\n}};\n')
print(len(cues), 'cues,', len(sfx), 'sounds,', len(amb), 'ambiences')

# Credits for everything shipped.
src, used = load('sfx/sources.json', {}), sorted({n for v in snd.get('used', {}).values() for n in v})
recs = sorted({(s['user'], s['title'], s['id']) for n in used for s in src.get(n, [])}, key=lambda r: (r[0].lower(), r[2]))
open(f'{ROOT}/games/shrek-2/assets/audio/CREDITS.md', 'w').write(f"""# Audio credits

## Voices

Built with Fish Audio. All dialogue is performed by Fish Audio Drama 3 (https://huggingface.co/fishaudio/drama-3) under the Fish Audio Community License, using the pruned GGUF by ps-naman (https://huggingface.co/ps-naman/drama-3-en-hi-gguf) and audio.cpp (https://github.com/0xShug0/audio.cpp).

Every voice is an original synthetic voice. Reference voices were designed from written descriptions with Qwen3-TTS VoiceDesign (Apache 2.0) and shaped with Zyphra ZONOS3-Mini (Apache 2.0).

Lip sync tracks are timed with the CMU Pronouncing Dictionary (CMUdict, Copyright (C) 1993-2015 Carnegie Mellon University, BSD licence) and the wav2vec 2.0 phoneme recogniser facebook/wav2vec2-lv-60-espeak-cv-ft by Qiantong Xu, Alexei Baevski and Michael Auli (Apache 2.0).

## Music

Original score composed for this game. Played on VSCO 2 Community Edition by Versilian Studios (Sam Gossner and Simon Dalzell; CC0) and the MuseScore General SoundFont by S. Christian Collins, after FluidR3 by Frank Wen and FluidR3Mono by Michael Cowgill (MIT licence).

## Sound effects and ambience

Synthesised for this game, performed by the synthetic cast, or cut from recordings released into the public domain (CC0) on Freesound.
""" + ('\n' + '\n'.join(f'- {t} by {u} (freesound.org/s/{i})' for u, t, i in recs) + '\n' if recs else '') + """
## Decoding

Opus audio is decoded with libopus (Xiph.Org and contributors, BSD licence) in the WebAssembly build from opus-decoder by Ethan Halsall (MIT). Licences are in audio/vendor/LICENSE.txt.
""")

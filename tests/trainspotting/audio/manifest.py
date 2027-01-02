"""Writes js/audio/tracks.js from tracks.json."""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/trainspotting'))
B = json.load(open(f'{HERE}/tracks.json'))
cues = open(f'{GAME}/js/core/cues.js').read()
names = lambda k: re.search(rf'export const {k} = L\(`([^`]*)`', cues)[1].split()


def table(d, per=6):
    items = [f'{k}: {json.dumps(v, separators=(",", ":"))}' for k, v in d.items()]
    return '{\n' + ''.join('  ' + ', '.join(items[i:i + per]) + ',\n' for i in range(0, len(items), per)) + '}'


LATE = 1105 / 32000 - 0.004  # the encoder's delay at 32 kHz, less a little lead-in
M = {k: B['music'][k] for k in names('MUSIC') if k in B.get('music', {})}
S = B.get('sfx', {}); order = [k for k in names('SFX') if k in S] + sorted(k for k in S if k not in names('SFX'))
A = {k: B['amb'][k] for k in names('AMBIENCE') if k in B.get('amb', {})}
out = f"""// Written by tests/trainspotting/audio/manifest.py.
// Loops (assets/music/<name>.mp3, assets/sfx/amb-<name>.mp3) start at 0.5 s and run for this many seconds.
export const TRACKS = {table({k: v['len'] for k, v in M.items()})};
export const TEMPO = {table({k: v['bpm'] for k, v in M.items()}, 10)};
// Gain of the extra layer in assets/music/<name>-hi.mp3, brought in at high intensity.
export const LAYERS = {table({k: v['hi'] for k, v in M.items() if 'hi' in v})};
export const LOOPS = {table(A, 10)};
// Effects in assets/sfx/<name>.mp3, and where each variant sits in its file: [start, length].
export const SAMPLES = {json.dumps(order)};
export const CUTS = {table({k: [[round(a + LATE, 3), n] for a, n in S[k]] for k in order}, 3)};
"""
open(f'{GAME}/js/audio/tracks.js', 'w').write(out)
miss = [k for k in names('MUSIC') if k not in M] + [k for k in names('SFX') if k not in S] + [k for k in names('AMBIENCE') if k not in A and k != 'quiet']
print(len(M), 'tracks,', len(order), 'effects,', len(A), 'beds', ('missing: ' + ' '.join(miss)) if miss else '')

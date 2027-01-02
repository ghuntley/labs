#!/usr/bin/env python3
"""snow-crash: headerless MP3 clips concatenated in assets/voice/NN.bin, indexed by story/voices.js.
Free-text directions come from tests/snow-crash/voice/direction.txt. Turns inside a line become parts,
and chanting is aligned from the audio alone. Runtime id: "<chapter>.<beat>.<line>".
  python3 tests/book-kit/tools/face/extract/snow-crash.py [--all] [--group 01] [--out lines.json]
"""
import os, re, sys, json, argparse
sys.dont_write_bytecode = True
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../..'))
sys.path.insert(0, os.path.join(REPO, 'tests/snow-crash/voice'))
import build as V
from moods import sentences, cues
from speak import speak

# The game's mood families. The free wording of each line is read alongside, and decides for the broad families in LOOSE.
MOODS = {
    'flat': ['deadpan', 0.8], 'rage': ['rage', 0.85], 'shout': {'expr': 'urgent', 'k': 0.85, 'delivery': ['shout']}, 'fear': ['afraid', 0.8],
    'anger': ['angry', 0.75], 'joy': ['joy', 0.75], 'show': ['joy', 0.9], 'shock': ['surprised', 0.75], 'urgent': ['urgent', 0.75],
    'sad': ['sad', 0.7], 'weary': ['tired', 0.65], 'pain': {'expr': 'pain', 'k': 0.75, 'delivery': ['strained']},
    'hush': {'expr': 'tense', 'k': 0.45, 'delivery': ['soft']}, 'tender': ['tender', 0.65], 'dream': ['trance', 0.6], 'wistful': ['sad', 0.4],
    'menace': ['cold', 0.8], 'dread': ['dread', 0.6], 'grave': ['solemn', 0.65], 'worry': ['worried', 0.65], 'annoy': ['angry', 0.5],
    'scorn': ['contempt', 0.65], 'mock': ['smug', 0.75], 'joke': ['amused', 0.7], 'wry': ['wry', 0.65], 'deadpan': ['deadpan', 0.7],
    'cocky': ['smug', 0.6], 'drama': ['determined', 0.55], 'awe': ['awe', 0.7], 'command': ['determined', 0.65], 'warm': ['warm', 0.6],
    'admire': ['warm', 0.7], 'curious': ['curious', 0.6], 'realize': ['surprised', 0.5], 'sheepish': ['shy', 0.6], 'casual': ['warm', 0.3],
    'brisk': ['focus', 0.4], 'think': ['thinking', 0.55], 'tell': ['neutral', 0.5],
}
LOOSE = {'curious', 'command', 'drama', 'warm', 'worry', 'wry', 'cocky', 'think', 'casual', 'brisk', 'dream', 'weary', 'shock', 'dread', 'hush', 'scorn', 'annoy', 'mock'}
CHANT = re.compile(r'(?:^|(?<=[.!?] ))((?:[a-z]{1,4} ){5,}[a-z]{1,4}(?:\.\.\.|\.)?)$')
RADIO = {'Handler', 'Radio', 'Dispatch', 'Interrogator'}


def clips():
    out = {}
    for ch, body in re.findall(r'(\d+):\{v:"\w+",b:(\[.*\])\}', open(os.path.join(REPO, 'games/snow-crash/story/voices.js')).read()):
        at = 0
        for b, flat in enumerate(json.loads(body)):
            for j in range(len(flat) // 2):
                n, cs = flat[2 * j], flat[2 * j + 1]
                if n: out[f'{ch}.{b}.{j}'] = (at, n, cs / 100)
                at += n
    return out


def direction(words, fam): return [f'sc_{fam}', words]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--all', action='store_true'); ap.add_argument('--group'); ap.add_argument('--out')
    a = ap.parse_args(); C = clips(); out = []
    for l in V.script():
        g = f"{l['ch']:02}"
        if l['id'] not in C or (a.group and g != a.group) or (l['role'] == 'Narrator' and not a.all): continue
        at, n, dur = C[l['id']]; d = l['d']
        line = dict(id=l['id'], file=f'games/snow-crash/assets/voice/{g}.bin', byteOffset=at, byteLength=n, speaker=V.slug(l['role']), group=g,
                    mode=l['mode'], visible=l['role'] not in RADIO and l['role'] != 'Narrator', family=l['fam'])
        m = CHANT.search(l['text'])
        S = sentences(speak(l['text'][:m.start()]) if m else l['say']) if not (m and not m.start()) else []
        if m: S.append(m.group(1))
        cue = cues(d, len(S)); cue.setdefault(0, d['parts'][0][1:])
        keys = sorted(set(cue) | ({len(S) - 1} if m else set()))
        parts, cur = [], cue[0]
        for i, k in enumerate(keys):
            cur = cue.get(k, cur)
            p = dict(text=' '.join(S[k:keys[i + 1] if i + 1 < len(keys) else len(S)]), direction=direction(*cur))
            if m and k == len(S) - 1: p['align'] = 'free'
            parts.append(p)
        if d['sound']: parts[0]['text'] = f"{{{d['sound']}}} " + parts[0]['text']
        if len(parts) > 1: line['parts'] = parts
        else: line.update(parts[0])
        out.append(line)
    man = dict(root=REPO, moods={f'sc_{k}': ({**(v if isinstance(v, dict) else {'expr': v[0], 'k': v[1]}), 'loose': True} if k in LOOSE else v) for k, v in MOODS.items()}, lexicon={'yt': '/W AY1 T IY1/'}, lines=out)
    s = json.dumps(man).replace('}, {"id"', '},\n{"id"')
    if a.out: open(a.out, 'w').write(s); print(f'{len(out)} lines -> {a.out}', file=sys.stderr)
    else: print(s)


if __name__ == '__main__': main()

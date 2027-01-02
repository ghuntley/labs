"""Queues wordless combat efforts (grunts, yelps, groans) in the cast's own voices, for the sound effects.
  python efforts.py QUEUE          queue them
  python efforts.py QUEUE OUT      write the recorded efforts out as wav files
Each job performs one effort several times; ../sfx/build.py cuts the variants out."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
import direct

VOICE = {'m': 'guard', 'f': 'fiona', 'h': 'shrek', 's': 'gingy'}
KIND = {
    'grunt': ('a short, sharp grunt of effort while throwing a punch', ['Hah!', 'Hup!', 'Hyah!', 'Ngh!'], 0.6),
    'hurt': ('a short yelp of pain on being hit, comic', ['Ow!', 'Oof!', 'Agh!', 'Ouch!'], 0.8),
    'ko': ('a long comic groan, collapsing in defeat', ['Oooohhh...', 'Uuuugh...', 'Aaaargh...'], 1.4),
}


def jobs():
    out = []
    for v, voice in VOICE.items():
        for k, (d, words, exp) in KIND.items():
            takes = [{'text': f'[{d}] {w}', 'seed': 700 + i * 13 + len(out)} for i, w in enumerate(words)]
            out.append(dict(id=f'{k}_{v}', ch='efforts', line=f'{k}_{v}', who=voice, voice=voice, mood='pain' if k != 'grunt' else 'resolve', gm='pained', k=1.0, want=words, words=1,
                            exp=exp, cap=exp * 3 + 2, takes=takes, min=len(takes), max=len(takes), keep=len(takes), dir=d, plain=words[0], desc=d, g=voice, db=0,
                            noise=True, wild=True, tol=9, slack=99, simadj=-0.5, mosadj=-3))
    return out


def export(q, out):
    """Writes each usable effort to OUT/<kind>_<voice>.<n>.wav."""
    import numpy as np, soundfile as sf, record
    os.makedirs(out, exist_ok=True)
    for j in jobs():
        f = f"{q}/out/m-00-efforts/{j['id']}.zip"
        if not os.path.exists(f): continue
        m, A, _ = record.read(f)
        for t, x in zip(m['takes'], A):
            if t['speech'] < 0.15 or t['speech'] > j['exp'] * 3: continue
            sf.write(f"{out}/{j['id']}.{t['i']}.wav", x, record.KEEP)


if __name__ == '__main__':
    if len(sys.argv) > 2: export(sys.argv[1], sys.argv[2])
    else: direct.write(f'{sys.argv[1]}/jobs/m-00-efforts.json', jobs()); print(len(jobs()), 'effort jobs queued')

"""Queues every hymn for work.py: python3 queue.py scores.json QUEUE plan.json"""
import json, sys, zlib
import score
from singers import SINGERS, PHRASES, BASE, cast

PAD = .3
# A lone word sings poorly. These words are sung before it and cut away afterwards.
BEFORE = [('en_L-IH1-S-AH0-N', 'listen', 0, .5), ('en_T-UW1', 'to', 2, .3), ('en_M-IY1', 'me', 0, .6)]


def lead_in(notes, mp):
    if notes[-1][0] + notes[-1][1] > 1.2: return notes, mp
    pre, t = [], 0.
    for ph, w, k, d in BEFORE: pre.append([t, d, notes[0][2] + k, ph, 2, w, notes[0][6]]); t += d
    t += .45
    return pre + [[q[0] + t, *q[1:]] for q in notes], [(s, e, round(d + t, 3)) for s, e, d in mp]


def plan(scores):
    who = cast(scores); jobs, P = [], {}
    for s in scores:
        P[s['name']] = {'len': s['len'], 'parts': []}
        shift = {g: score.octave([q for q in s['notes'] if q[6] == g], *SINGERS['god' if g else who[s['name']]][1:]) for g in (True, False)}
        for i, (god, notes, mp) in enumerate(score.batches(s['notes'])):
            ref = 'god' if god else who[s['name']]
            notes, mp = lead_in(notes, mp)
            seg, _ = score.meta(notes, shift[god], pad=PAD)
            jid = f"h_{s['name']}_{i}"
            jobs.append({'id': jid, 'kind': 'sing', 'ref': 's_' + ref, 'seg': seg, 'text': score.text_of(notes), 'steps': 16, 'cfg': 3,
                         'seed': zlib.crc32(jid.encode()) % 100000, 'tries': 3, 'need': .8, 'needhit': .6, 'group': s['name']})
            P[s['name']]['parts'].append({'id': jid, 'who': ref, 'shift': shift[god], 'map': mp, 'pad': PAD})
    return jobs, P


def reference(singer, stage, D, src, seed=21):
    """A job that sings one of the reference phrases. Save the take as s_<singer>.wav beside its seg as s_<singer>.json."""
    spec, beat = PHRASES[stage]; notes, t = [], 0.
    for tok in spec.split():
        w, ps, bs = tok.split(':')
        if w == '_': t += float(bs) * beat; continue
        for k, (p, b) in enumerate(zip(ps.split('+'), bs.split('+'))):
            d = float(b) * beat; notes.append([t, d, BASE[singer] + int(p), 'en_' + '-'.join(D[w][0]), 3 if k else 2, w, False]); t += d
    seg, _ = score.meta(notes, 0, pad=.2)
    return {'id': f'r_{singer}_{stage}', 'kind': 'sing', 'ref': src, 'seg': seg, 'text': score.text_of(notes), 'steps': 24, 'seed': seed}


if __name__ == '__main__':
    jobs, P = plan(json.load(open(sys.argv[1])))
    json.dump(jobs, open(sys.argv[2] + '/jobs/20hymns.json', 'w')); json.dump(P, open(sys.argv[3], 'w'))
    print(len(jobs), 'jobs')

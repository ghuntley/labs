"""Queues guided takes listed in guided.txt.  python3 guide.py [filter]
Lines: name|seconds|samples|start|end|prompt|prompt...
start and end are 'take.i@frame' (frame -1 is the last) or '-'. The take begins in the start pose and ends in the end pose."""
import json, os, re, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import soma
from enqueue import say, G, HERE

def pose(s):
    n, f = s.split('@'); r, W = soma.read(f'{G}/out/{n}.bin'); f = int(f)
    return r[f] * [0, 1, 0], W[f]

if __name__ == '__main__':
    pat = sys.argv[1] if len(sys.argv) > 1 else '.'
    for l in open(HERE + '/guided.txt'):
        l = l.strip()
        if not l or l[0] == '#': continue
        name, sec, n, a, b, *p = l.split('|')
        if not re.search(pat, name) or os.path.exists(f'{G}/out/{name}.json'): continue
        N = int(round(float(sec) * 30)); job = {'name': name, 'frames': N, 'samples': int(n), 'prompt': [say(x) for x in p], 'keys': []}
        if name.startswith('k_'): job['model'] = 'kimodo'
        A = pose(a) if a != '-' else None; B = pose(b) if b != '-' else None
        R = np.repeat((A or B)[0][None], N, 0); W = np.repeat((A or B)[1][None], N, 0)
        if A:
            if 'model' in job: job['keys'].append(0)
            else: job['hist'] = 8
        if B: R[N // 2:] = B[0]; W[N // 2:] = B[1]; job['keys'].append(N - 1)
        soma.write(f'{G}/q/{name}.bin', R, W); json.dump(job, open(f'{G}/q/{name}.json', 'w'))

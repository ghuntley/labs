"""Queues pools of generated takes.  python3 enqueue.py [filter] [--again]
Each line of pool.txt: name|seconds|samples|prompt|prompt...   'A person ' is prefixed.
Names starting k_ use Kimodo; x_ follows the text more strictly."""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
G = os.environ.get('MOCAP', '/tmp/mocap') + '/gen'


def say(p):
    p = p.strip()
    if not re.match(r'(A|An|The|Someone)\b', p): p = 'A person ' + p
    return p if p.endswith('.') else p + '.'


def pool():
    for l in open(HERE + '/pool.txt'):
        l = l.strip()
        if not l or l[0] == '#': continue
        name, sec, n, *p = l.split('|')
        job = {'name': name, 'frames': int(round(float(sec) * 30)), 'samples': int(n), 'prompt': [say(x) for x in p]}
        if name.startswith('k_'): job['model'] = 'kimodo'
        if name.startswith('x_'): job['cfg'] = [3.5, 2.0]
        yield job


if __name__ == '__main__':
    os.makedirs(G + '/q', exist_ok=True); os.makedirs(G + '/out', exist_ok=True)
    args = [a for a in sys.argv[1:] if not a.startswith('--')]; k = 0
    for j in pool():
        if args and not re.search(args[0], j['name']): continue
        f = f"{G}/out/{j['name']}.json"
        if os.path.exists(f) and '--again' not in sys.argv:
            o = json.load(open(f))
            if all(o.get(x) == j[x] for x in j): continue
        json.dump(j, open(f"{G}/q/{j['name']}.json", 'w')); k += 1
    print(k, 'queued')

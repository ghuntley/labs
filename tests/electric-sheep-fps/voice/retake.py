"""Queues calmer retakes of lines whose takes all failed or strayed from the speaker's voice.
  python retake.py QUEUE PHASE
Phases named e* and f* hold retakes; pack.py keeps whichever take ranks best."""
import copy, glob, json, os, re, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from direct import M
from pack import drift


def retake(j, t):
    k = copy.deepcopy(j); s = k['takes'][0]['seed'] + 21
    bare = re.sub(r'^\[[^\]]*\]\s*', '', k['takes'][-1]['text'])
    bare = re.sub(r'\b(\w{1,2})-(?=\1)', '', bare, flags=re.I)  # drop stutters
    plain = M[j['emo']][0]
    k['takes'] = [{'text': f'[{plain}, in a grounded natural voice] {bare}', 'seed': s, 'opt': {'temperature': .75}},
                  {'text': f"[slightly {plain}] {bare.replace('!', '.')}", 'seed': s + 1, 'opt': {'temperature': .75}},
                  {'text': f'[natural, engaged] {bare}', 'seed': s + 2, 'opt': {'temperature': .7, 'top_p': .85}}]
    k['min'] = 2; k.pop('floor', None); k['raw'] = False
    if 'length' in t['why']: k['exp'] = round((k['exp'] + t['dur']) / 2, 2); k['cap'] = round(k['exp'] * 2.2 + 3.5, 1)
    return k


def queue(q, phase):
    phases = {os.path.basename(f)[:-5]: json.load(open(f)) for f in sorted(glob.glob(f'{q}/jobs/*.json'))}
    done = {j['id'] for ph, J in phases.items() if ph[0] in 'ef' for j in J}
    out = []
    for ph, J in phases.items():
        if ph[0] in 'ef' or 'cast' in ph: continue
        for j in J:
            p = f"{q}/out/{ph}/{j['id']}.zip"
            if j['id'] in done or not os.path.exists(p): continue
            with zipfile.ZipFile(p) as z: T = json.loads(z.read('meta.json'))['takes']
            if any(t['ok'] and not drift(j, t) for t in T): continue
            out.append(retake(j, max(T, key=lambda t: (t['ok'], t['score'])))); done.add(j['id'])
    if out: json.dump(out, open(f'{q}/{phase}.tmp', 'w')); os.replace(f'{q}/{phase}.tmp', f'{q}/jobs/{phase}.json')
    print(len(out), 'retakes')


if __name__ == '__main__': queue(sys.argv[1], sys.argv[2])

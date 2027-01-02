"""Gathers the best take of every line from a studio queue into one folder for pack.py.
  python collect.py QUEUE TAKES_DIR [report.json]"""
import glob, json, os, shutil, sys


def rank(t, j):
    """The studio's own score, with a shared penalty for dropped words and rough or off-voice takes,
    so that takes from separate rounds of recording compare fairly."""
    s, hot = t['score'], j.get('hot') and j.get('mood') != 'joy'
    if t.get('lost', 0) >= 6: s -= 3
    if j.get('words', 9) > 3: s -= 10 * max(0, 0.97 - t['acc'])
    if t['len'] > 1.3: s -= 1.5 * max(0, (2.6 if hot else 3.2) - t['mos'])
    if t['len'] > 2.5: s -= 8 * max(0, (0.3 if hot else 0.38) - t['sim'])
    # a near miss on words or pitch may still beat a rougher take
    fair = t['ok'] or (t.get('why') == 'words' and t['acc'] > 0.93 and t.get('lost', 0) < 4) or (t.get('why') == 'voice' and t['sim'] > 0.4)
    return (bool(fair), s)


q, dst = sys.argv[1], sys.argv[2]; os.makedirs(dst, exist_ok=True)
best = {}
for f in sorted(glob.glob(f'{q}/jobs/*.json')):
    b = os.path.basename(f)[:-5]
    for j in json.load(open(f)):
        p = f"{q}/out/{b}/{j['id']}.json"
        if 'key' not in j or not os.path.exists(p): continue
        o = json.load(open(p))
        for t in o['takes']:
            if 'err' in t: continue
            r = rank(t, j)
            if j['key'] not in best or r > best[j['key']][0]: best[j['key']] = (r, f"{q}/out/{b}/{j['id']}.{t['i']}.flac", {**{k: t.get(k) for k in ('acc', 'sim', 'mos', 'ar', 'val', 'feel', 'len', 'why', 'heard', 'lost', 'ok')}, 'b': b})
for k, (_, src, _) in best.items():
    out = f'{dst}/{k}.flac'
    if os.path.lexists(out): os.remove(out)
    shutil.copyfile(src, out)
if len(sys.argv) > 3: json.dump({k: v[2] for k, v in best.items()}, open(sys.argv[3], 'w'))
print(len(best), 'lines collected,', sum(not v[2]['ok'] for v in best.values()), 'below the bar')

# Summarises what studio.py has recorded and lists the takes worth another try.
#   python review.py QUEUE [--voice name] [--phase p] [--all] [--ids]
import argparse, glob, json, os, statistics as st
from collections import defaultdict

def rows(queue, phase='*'):
    for pf in sorted(glob.glob(f'{queue}/jobs/{phase}.json')):
        ph = os.path.basename(pf)[:-5]
        for j in json.load(open(pf)):
            if j.get('kind') == 'design': continue
            f = f"{queue}/out/{ph}/{j['id']}.json"
            m = json.load(open(f)) if os.path.exists(f) else None
            yield ph, j, m

def parts(j, m):
    for g, s in zip(j.get('segs', [j]), (m.get('segs', [m]) if m else [])):
        b = next((t for t in s['takes'] if t['i'] == s['best']), None)
        yield {**g, 'mood': g.get('mood', j['mood'])}, s['takes'], b

def show(j, g, takes, b):
    head = f"{j['id']} {j['pack']:>6} {j['voice']:9s} {g['mood']:10s} x{len(takes)} "
    if not b: return head + 'NOTHING ' + takes[-1].get('err', '')
    top = max(b['emo'].items(), key=lambda e: e[1])[0][:5] if b['emo'] else ''
    return (head + f"miss={b['miss']:.2f} sim={b['sim']:.2f} mos={b['mos']:.1f} A={b['A']:.2f} V={b['V']:.2f} f0={b['f0']:3d} feel={b['feel']:+.2f} {b['speech']:.1f}/{g['exp']:.1f}s {top:5s} {b['why'] or 'ok'}\n"
            f"      {g['takes'][b['i']]['text'][:200]}" + (f"\n   -> {b['heard'][:200]}" if b['miss'] > 0.04 else ''))

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('queue'); ap.add_argument('--voice'); ap.add_argument('--phase', default='*')
    ap.add_argument('--all', action='store_true'); ap.add_argument('--ids', action='store_true'); ap.add_argument('--feel', type=float, default=-9)
    a = ap.parse_args()
    total = done = wall = speech = left = first = n = 0; bad = []; by = defaultdict(list); mood = defaultdict(list); why = defaultdict(int)
    for ph, j, m in rows(a.queue, a.phase):
        if a.voice and j['voice'] != a.voice: continue
        total += 1
        if not m: left += j['exp']; continue
        done += 1; fail = m['best'] is None
        for g, takes, b in parts(j, m):
            wall += sum(t.get('wall', 0) for t in takes); n += 1; first += takes[0]['ok']
            for w in takes[0].get('why', 'error').split(','):
                if w: why[w] += 1
            if b: speech += b['speech']; by[j['voice']].append(b); mood[g['mood']].append(b)
            if not b or not b['ok'] or b['feel'] < a.feel: fail = True
            if a.all or not b or not b['ok'] or b['feel'] < a.feel:
                if not a.ids: print(show(j, g, takes, b))
        if fail: bad.append(j['id'].split('-')[0])
    if a.ids: print(','.join(bad)); raise SystemExit
    med = lambda L, k: st.median(t[k] for t in L)
    print(f"\n{done}/{total} clips, {speech / 60:.1f} min recorded in {wall / 3600:.2f} h (x{wall / max(speech, 1):.1f}), about {left * wall / max(speech, 1) / 3600:.1f} h left")
    print(f"first take kept {first}/{n}; first-take faults {dict(why)}; {len(bad)} clips flagged")
    for v, L in sorted(by.items(), key=lambda e: -len(e[1])):
        print(f"  {v:10s} {len(L):4d} sim={med(L, 'sim'):.2f} mos={med(L, 'mos'):.2f} f0={med(L, 'f0'):.0f} A={med(L, 'A'):.2f} V={med(L, 'V'):.2f} feel={med(L, 'feel'):+.2f}")
    print('  ' + '  '.join(f"{k}:{len(L)}/A{med(L, 'A'):.2f}/V{med(L, 'V'):.2f}" for k, L in sorted(mood.items(), key=lambda e: -len(e[1]))[:40]))

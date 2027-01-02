"""Tends a queue while workers serve it: queues edited lines, sends weak takes back once,
and packs each chapter as soon as it is settled.

  python tend.py QUEUE
"""
import os, sys, time, traceback
import pack, record as Rec


def step(q, rate, packed):
    Rec._plan.clear(); Rec.queue(q, phase='b00new')
    B = Rec.queued(q); wait = Rec.pending(q, B); P = Rec.plan(q)
    ids = {ch: [j['id'] for _, J in L for j in J] for ch, L in P.items()}
    ready = [ch for ch, I in ids.items() if not any(i in wait for i in I)]
    if ready: Rec.again(q, ready, quiet=True)
    wait = Rec.pending(q); K = None
    for ch in ready:
        if any(i in wait for i in ids[ch]): continue
        K = K or Rec.best(q)
        mark = tuple((K[i]['batch'], K[i]['i']) if i in K else None for i in ids[ch])
        if packed.get(ch) == mark: continue
        if None in mark: print(ch, 'is missing', mark.count(None), 'takes', flush=True); continue
        n, b, t = pack.pack(ch, P[ch], K, rate); pack.manifest(); packed[ch] = mark
        print(time.strftime('%H:%M:%S'), f'{ch}: {n} lines {t:.0f}s {b / 1e6:.2f}MB', flush=True)
    return len(packed) == len(P) and not wait


if __name__ == '__main__':
    q = sys.argv[1]; rate = pack.bitrate()[1]; packed = {}
    while not os.path.exists(f'{q}/STOP'):
        try:
            if step(q, rate, packed): print('ALL PACKED'); break
        except Exception: traceback.print_exc()
        time.sleep(60)

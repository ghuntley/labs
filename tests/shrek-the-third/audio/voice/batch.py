#!/usr/bin/env python3
"""Records queued voice jobs many at a time. Same queue and output as studio.py.

  batch.py QUEUE NAME [KIT]

Needs $HV_HOME/d3srv, a build of audio.cpp (not kept in this repository) that performs a batch of takes
side by side on an AMX CPU, and the 4-bit English build of Drama 3 at $HV_HOME/m/v2.gguf.
Each round performs a batch, decodes it and then judges it in a process of its own, so only one stage
holds memory. Retakes ride along with the following batch. A take with `mix` below 1 follows its
direction only that far, blending toward the same words without direction. Heated jobs carry a ladder of
`rungs` from full force to gentle, and the worker learns for each voice where on it to start.
"""
import glob, hashlib, io, json, os, pickle, subprocess, sys, threading, time, traceback, urllib.error, urllib.request, zlib
import numpy as np, soundfile as sf
import judge, studio
from studio import H, log, put

B = f'{H}/b'; URL = 'http://127.0.0.1:8143'; FPS = 44100 / 2048
IDLE = float(os.environ.get('HV_IDLE', 2400))
CFG = {'lanes': 20, 'cap': 1280, 'refill': 4, 'temp': 1.0, 'top_p': 0.9, 'top_k': 4097, 'mixn': 0, 'batch': 500}
for d in ('refs', 'snap', 'takes'): os.makedirs(f'{B}/{d}', exist_ok=True)
srv = mode = None


def halt():
    global srv, mode
    if srv: srv.kill(); srv.wait()
    srv = mode = None
    try:
        pid = int(open(f'{B}/srv.pid').read())
        if pid > 1 and 'd3srv' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(2)
    except Exception: pass


def tail(): return open(f'{B}/srv.log', errors='replace').read()[-700:]


def start(m):
    global srv, mode
    if mode == m and srv and srv.poll() is None: return
    halt()
    opt = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 256, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.backbone_prefill_cache_mb': 0, 'fish_drama3.tower_prefill_cache_mb': 0}
    json.dump({'host': '127.0.0.1', 'port': 8143, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False,
               'models': [{'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/v2.gguf', 'task': 'tts', 'mode': 'offline', 'session_options': opt}]}, open(f'{B}/srv.json', 'w'))
    env = dict(os.environ, D3_LANES='1', GGML_AMX_Q8_ROWS='0', AUDIOCPP_AMX_STORES='drama3_backbone.weights,drama3.tower', MALLOC_ARENA_MAX='2')
    env['D3_NOCODEC' if m == 'gen' else 'D3_DECODE'] = '1'
    srv = subprocess.Popen([f'{H}/d3srv', '--config', f'{B}/srv.json', '--no-ui', '--backend-impl', 'optimized_v1'], stdout=open(f'{B}/srv.log', 'w'), stderr=subprocess.STDOUT, env=env)
    open(f'{B}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None: raise RuntimeError('engine died: ' + tail())
        try: urllib.request.urlopen(URL + '/health', timeout=2); mode = m; return
        except Exception: time.sleep(1)
    raise RuntimeError('engine did not start')


def call(m, job):
    start(m); json.dump({'log': f'{B}/gen.log', **job}, open(f'{B}/job.json', 'w'))
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', 'input': f'LANES {B}/job.json'}).encode(), {'Content-Type': 'application/json'})
    try: urllib.request.urlopen(r, timeout=30000).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode(errors='replace')[:500])
    except Exception as e: raise RuntimeError(f'{e}: {tail()}')


def hear(path):
    import ears
    E = pickle.load(open(path, 'rb'))
    for e in E['items']:
        p = e['path']
        if os.path.exists(p + '.pkl'): continue
        j = E['jobs'][e['job']]
        if os.path.exists(p + '.wav'):
            x, sr = sf.read(p + '.wav', dtype='float32')
            if x.ndim > 1: x = x.mean(1)
            a, b, _ = ears.bounds(x, sr, rel=45, floor=-68)
            cut = bool(e['limit']) and (len(x) - b) / sr < 0.8
            x = x[max(0, a - sr // 10):b + sr // 4] if b > a else x[:sr // 2]
            r, v = ears.measure(x, sr, j['want'])
            sf.write(p + '.flac', np.clip(x, -1, 1), sr, format='FLAC', subtype='PCM_16')
        else: r, v, cut = {'dur': 0.0, 'silent': True, 'err': e['err']}, np.zeros(960, np.float32), False
        r.update(i=e['i'], said=e['text'], wall=e['wall'], cut=cut)
        if e.get('mix'): r['mix'] = e['mix']
        if e.get('rung') is not None: r['rung'] = e['rung']
        judge.rate(j, r, v, E['refs'][j['voice']])
        log(j['id'], j['voice'], e['i'], f"{r['why'] or 'ok'} s{r['score']:.1f} cer{r.get('cer', 1):.2f} sim{r.get('sim', 0):.2f} mos{r.get('mos', 0):.1f} feel{r.get('feel', 0):+.2f} st{r.get('dst', 0):+.0f} "
            f"{r['dur']:.1f}/{j['exp']:.1f}s | {e['text']}" + (f" => {r.get('heard')}" if r.get('cer', 1) > 0.06 else ''))
        pickle.dump((r, v), open(p + '.tmp', 'wb')); os.replace(p + '.tmp', p + '.pkl')


def upcoming(j, takes):
    have = {t['i'] for t in takes}; left = [i for i in range(len(j['takes'])) if i not in have]
    least = min(j.get('min', 1), len(j['takes']))
    if len(takes) < least: return left[:least - len(takes)]
    if not left: return []
    good = [t for t in takes if t['ok']]
    kind = lambda i: j['takes'][i].get('if')
    if j.get('rungs'):
        if not good: return left[:2]
        if len(takes) > max(least, 2): return []
        how = [judge.lean(j, t) for t in good]
        fix = [i for i in left if j['takes'][i].get('step') == 'fix'][:1]
        if all(h == 1 for h in how) or (all(how) and 1 in how): return fix
        return fix if max(t['feel'] for t in good) < j.get('floor', -9) else []
    if not good:
        hot = any(w in t['why'] for t in takes for w in ('voice', 'quality', 'pitch'))
        rank = {'soft': 0, None: 1, 'good': 5, 'last': 3} if hot else {None: 0, 'soft': 1, 'good': 5, 'last': 3}
        return sorted((i for i in left if kind(i) != 'good'), key=lambda i: rank.get(kind(i), 2))[:2]
    if len(takes) > least: return []
    if all(judge.overdone(j, t) for t in good): return [i for i in left if kind(i) == 'soft'][:1]
    if max(t['feel'] for t in good) >= j.get('floor', -9): return []
    return [i for i in left if kind(i) in ('good', None)][:1]


def cost(j): return sum(j['exp'] * (1.8 if t.get('mix', 1) < 1 or j.get('rungs') else 1) for t in j['takes'][:j.get('min', 1)])


def rung(j, t, takes, at):
    """Which rung a take of a heated job should use."""
    top = len(j['rungs']) - 1; base = int(at + 0.5)
    if t['step'] != 'fix': return max(0, min(top, base + t['step']))
    tried = sorted((o['rung'], judge.lean(j, o) or 0) for o in takes if 'rung' in o)
    if not tried: return min(top, base)
    good = [o for o in takes if o['ok'] and 'rung' in o]
    if good and all(judge.lean(j, o) == 1 for o in good) or not good and any(h > 0 for _, h in tried): return min(top, tried[-1][0] + 1)
    if good and any(judge.lean(j, o) == 1 for o in good): return min(top, tried[0][0] + 1) if tried[-1][0] - tried[0][0] > 1 else tried[0][0]
    if good: return max(0, tried[0][0] - 1)
    return min(top, tried[-1][0] + 1) if tried[-1][0] < top else max(0, tried[0][0] - 1)


class Worker:
    def __init__(s, q, name, kit=None):
        s.q, s.name, s.kit = q, name, kit or os.path.dirname(os.path.abspath(__file__)); s.open, s.cur, s.done, s.spent = {}, {}, 0, [0, 0]
        if os.path.exists(f'{B}/state.pkl'): s.open = pickle.load(open(f'{B}/state.pkl', 'rb'))
        seen = next((f for f in (f'{B}/temper.json', f'{q}/temper.json') if os.path.exists(f)), None)
        s.seen = json.load(open(seen)) if seen else {}
        os.makedirs(f'{q}/status', exist_ok=True)

    def keep(s):
        pickle.dump(s.open, open(f'{B}/state.t', 'wb')); os.replace(f'{B}/state.t', f'{B}/state.pkl')
        json.dump(s.seen, open(f'{B}/temper.json', 'w'))
    def stamp(s):
        try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(s.kit + '/*.py')))).hexdigest()
        except OSError: return None
    def status(s):
        try: put(f'{s.q}/status/{s.name}.json', json.dumps({'t': int(time.time()), 'done': s.done, 'audio': round(s.spent[0]), 'work': round(s.spent[1]), **s.cur}).encode())
        except OSError: pass
    def say(s, step, **k): s.cur = {'phase': next(iter(s.open), ('idle',))[0], 'step': step, 'held': [f'{p}/{i}' for p, i in s.open], **k}; s.status()
    def beat(s):
        while True:
            time.sleep(40)
            try:
                t = [l for l in tail().splitlines() if l.startswith('[lanes]')] if mode == 'gen' else []
                if t: s.cur['at'] = t[-1]
                s.status()
            except Exception: pass
    def peers(s):
        out = {}
        for f in glob.glob(f'{s.q}/status/*.json'):
            try:
                o = json.load(open(f)); k = os.path.basename(f)[:-5]
                if k != s.name and time.time() - o['t'] < 300 and 'held' in o: out[k] = o
            except Exception: pass
        return out

    def claim(s, budget):
        P = s.peers(); names = sorted([*P, s.name]); me, n = names.index(s.name), len(names)
        held = {tuple(i.split('/', 1)) for p in P.values() for i in p['held']}
        got, spare = [], []
        for pf in sorted(glob.glob(f'{s.q}/jobs/*.json')):
            ph = os.path.basename(pf)[:-5]
            if ph.startswith('a'): continue
            d = f'{s.q}/out/{ph}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in json.load(open(pf)) if j['id'] + '.zip' not in have and (ph, j['id']) not in held and (ph, j['id']) not in s.open]
            mine = [j for j in todo if zlib.crc32(j.get('grp', j['id']).encode()) % n == me]
            if not mine and todo and not spare: spare = [(ph, j) for j in todo[::-1]]
            for j in mine:
                if budget <= 0: break
                got.append((ph, j)); budget -= cost(j)
            if ph.startswith('b0') and (todo or any(k[0] == ph for k in s.open)): return got   # trials stand alone
            if budget <= 0: break
        if got: return got
        for ph, j in spare:
            if budget <= 0: break
            got.append((ph, j)); budget -= cost(j)
        return got

    def encode(s, voices):
        need = {}
        for v in voices:
            raw = open(f'{s.q}/refs/{v}.flac', 'rb').read(); k = f'{v}-{hashlib.sha1(raw).hexdigest()[:8]}'; s.keys[v] = k
            c = f'{B}/refs/{k}.codes'
            if os.path.exists(c): continue
            if os.path.exists(f'{s.q}/codes/{k}.codes'): put(c, open(f'{s.q}/codes/{k}.codes', 'rb').read()); continue
            sf.write(f'{B}/refs/{k}.wav', *sf.read(io.BytesIO(raw), dtype='float32'), subtype='PCM_16')
            need[k] = {'text': 'x', 'wav': f'{B}/refs/{k}.wav', 'codes': c + '.part'}
        if need:
            s.say(f'encoding {len(need)}'); call('dec', {'refs': need})
            os.makedirs(f'{s.q}/codes', exist_ok=True)
            for k, e in need.items():
                os.replace(e['codes'], f'{B}/refs/{k}.codes'); os.remove(e['wav'])
                try: put(f'{s.q}/codes/{k}.codes', open(f'{B}/refs/{k}.codes', 'rb').read())
                except OSError: pass

    def finish(s, key):
        ph, i = key; S = s.open.pop(key); d = f'{s.q}/out/{ph}'; os.makedirs(d, exist_ok=True)
        made = sorted((t for t in S['takes'] if os.path.exists(t[2] + '.flac')), key=lambda t: (t[0]['ok'], t[0]['score']), reverse=True)[:S['job'].get('keep', 3)]
        made.sort(key=lambda t: t[0]['i'])
        if made: studio.save(f'{d}/{i}.zip', {'id': i, 'w': s.name, 'n': len(S['takes']), 'takes': [dict(t[0]) for t in made]}, [sf.read(t[2] + '.flac', dtype='float32')[0] for t in made], [t[1] for t in made])
        else: log('nothing recorded for', i); s.dead.add(key)
        for *_, p in S['takes']:
            for f in glob.glob(p + '.*'): os.remove(f)
        s.done += 1

    def settle(s):
        for key, S in list(s.open.items()):
            if not upcoming(S['job'], [t[0] for t in S['takes']]): s.finish(key)
        s.keep()

    def round(s, cfg):
        todo, jobs, rungs = [], {}, {}
        for key, S in s.open.items():
            j = S['job']; done = [t[0] for t in S['takes']]
            at = judge.temper(s.seen.get(j['voice'], [])) - 1 + j.get('start', 1) + cfg.get('cool', {}).get(j['voice'], 0) if j.get('rungs') else 0
            used = []
            for i in upcoming(j, done):
                t = j['takes'][i]; jobs[j['id']] = j
                if 'step' in t and j.get('rungs'):
                    r = rung(j, t, done + used, at); t = {**t, **j['rungs'][r]}; rungs[(key, i)] = r
                    used.append({'rung': r, 'ok': False, 'why': 'pitch', 'over': 5, 'dur': 2, 'feel': 0} if t['step'] == 'fix' else {'rung': r, 'dur': 0, 'ok': False})
                it = {'out': f'{B}/takes/{key[0]}_{key[1]}_{i}', 'text': t['text'], 'seed': t['seed']}
                for a, b in (('temperature', 'temp'), ('top_p', 'top_p'), ('top_k', 'top_k')):
                    if a in t.get('opt', {}): it[b] = t['opt'][a]
                mix = t.get('mix', 1)
                if 'mix' in t and mix < 0.93: it.update(alt=j['plain'], mix=round(max(0.35, mix), 2))
                todo.append((key, i, it))
        if not todo: return s.settle()
        R = json.load(open(f'{s.q}/refs/refs.json')); s.keys = {}
        s.encode({j['voice'] for j in jobs.values()}); use = {}
        for key, i, it in todo:
            j = jobs[key[1]]; v = j['voice']; k = s.keys[v]; c = f'{B}/refs/{k}.codes'
            use[k] = [{'text': R[v]['text'], 'codes': c}]; it['ref'] = k
            it['max'] = int(min(cfg['cap'] - 200 - os.path.getsize(c) / 20, j['cap'] * FPS))
        todo.sort(key=lambda q: (q[2]['ref'], -jobs[q[0][1]]['exp'])); items = [it for *_, it in todo]
        s.say('perform', n=len(items)); t0 = time.time()
        if os.path.exists(f'{B}/gen.log'): os.remove(f'{B}/gen.log')
        if any(not os.path.exists(it['out'] + '.codes') for it in items):
            eng = {k: cfg[k] for k in ('lanes', 'cap', 'refill', 'temp', 'top_p', 'top_k', 'mixn')}
            call('gen', {**eng, 'lanes': min(cfg['lanes'], sum(2 if 'alt' in it else 1 for it in items)), 'nowav': True, 'keepcache': True, 'cache': f'{B}/snap', 'refs': use, 'items': items})
            log(tail().strip().splitlines()[-1])
        tg = time.time() - t0; G = {}
        if os.path.exists(f'{B}/gen.log'):
            for l in open(f'{B}/gen.log'):
                g = json.loads(l)
                if 'out' in g: G[g['out']] = g
        fr = {it['out']: os.path.getsize(it['out'] + '.codes') / 20 if os.path.exists(it['out'] + '.codes') else 0 for it in items}
        if not any(fr.values()): raise RuntimeError('no audio: ' + str(list(G.values())[:2]))
        s.say('decode', n=len(items)); t0 = time.time()
        dec = [{'codes': it['out'] + '.codes', 'out': it['out'] + '.wav'} for it in items if fr[it['out']] and not os.path.exists(it['out'] + '.pkl')]
        if dec: call('dec', {'decode': dec})
        halt(); td = time.time() - t0; total = sum(fr.values())
        ev = [{'job': key[1], 'i': i, 'path': it['out'], 'text': it['text'], 'mix': it.get('mix'), 'rung': rungs.get((key, i)), 'wall': round((tg + td) * fr[it['out']] / total, 1),
               'limit': G.get(it['out'], {}).get('limit', fr[it['out']] >= it['max'] - 1), 'err': G.get(it['out'], {}).get('err', '')} for key, i, it in todo]
        s.say('judge', n=len(items)); t0 = time.time()
        pickle.dump({'items': ev, 'jobs': jobs, 'refs': {v: R[v] for v in s.keys}}, open(f'{B}/ev.pkl', 'wb'))
        subprocess.run([sys.executable, '-u', os.path.abspath(__file__), '--hear', f'{B}/ev.pkl'], check=True)
        res = []
        for key, i, it in todo:
            o, e = pickle.load(open(it['out'] + '.pkl', 'rb')); s.open[key]['takes'].append((o, e, it['out'])); res.append(o)
            j = jobs[key[1]]; how = judge.lean(j, o) if 'rung' in o else None
            if how is not None: s.seen.setdefault(j['voice'], []).append([o['rung'] - j.get('start', 1) + 1, how])
        s.keep()
        for it in items:
            for x in ('.wav', '.codes', '.pkl'):
                if os.path.exists(it['out'] + x): os.remove(it['out'] + x)
        why = {}
        for o in res:
            for w in filter(None, o['why'].split(',')): why[w] = why.get(w, 0) + 1
        tj = time.time() - t0; s.spent = [s.spent[0] + total / FPS, s.spent[1] + tg + td + tj]
        log(f"ROUND {len(items)} takes, {total / FPS:.0f}s of audio: perform {tg:.0f}s, decode {td:.0f}s, judge {tj:.0f}s; {sum(o['ok'] for o in res)} ok {why}")
        s.settle()
        for f in sorted(glob.glob(f'{B}/snap/*'), key=os.path.getmtime)[:-80]: os.remove(f)

    def run(s):
        halt(); s.dead = set(); st, idle, errs = s.stamp(), time.time(), 0
        s.say('starting'); threading.Thread(target=s.beat, daemon=True).start()
        while not os.path.exists(f'{s.q}/STOP'):
            if os.path.exists(f'{s.q}/STOP-{s.name}'):   # this worker leaves: keep what is usable, hand back the rest
                for key, S in list(s.open.items()):
                    if any(t[0]['ok'] for t in S['takes']): s.finish(key)
                s.open = {}; s.keep(); break
            now = s.stamp()
            if now and st and now != st: log('kit changed'); halt(); return 3
            try: cfg = {**CFG, **json.load(open(f'{s.q}/engine.json'))}
            except (OSError, ValueError): cfg = CFG
            if cfg.get('hold'): halt(); s.say('held'); time.sleep(10); continue
            try: new = [x for x in s.claim(cfg['batch'] - sum(S['job']['exp'] if S['takes'] else cost(S['job']) for S in s.open.values())) if (x[0], x[1]['id']) not in s.dead]
            except (OSError, ValueError): time.sleep(10); continue
            for ph, j in new: s.open[(ph, j['id'])] = {'job': j, 'takes': []}
            if new and s.peers():
                s.say('claimed'); time.sleep(8)
                taken = {h for k, p in s.peers().items() if k < s.name for h in p['held']}
                for ph, j in new:
                    if f"{ph}/{j['id']}" in taken: del s.open[(ph, j['id'])]
            if not s.open:
                halt(); s.say('idle')
                if time.time() - idle > cfg.get('idle', {}).get(s.name, IDLE): break
                time.sleep(12); continue
            s.say('claimed'); s.keep()
            try: s.round(cfg); errs = 0
            except Exception:
                traceback.print_exc(); halt(); errs += 1
                if errs > 2: s.cur = {'phase': 'error', 'err': traceback.format_exc()[-800:]}; s.status(); return 4
                time.sleep(10)
            idle = time.time()
        halt(); s.cur = {'phase': 'stopped'}; s.status()
        return 0


if __name__ == '__main__':
    if sys.argv[1] == '--hear': hear(sys.argv[2])
    else: sys.exit(Worker(*sys.argv[1:4]).run())

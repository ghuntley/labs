"""Records queued voice jobs many at a time. Same queue and output as studio.py.
  python batch.py QUEUE WORKER WORKERS

Needs $DIA_HOME/d3srv, a patched audio.cpp server (not kept in this repository) that performs a batch
of takes side by side on an AMX CPU, and the 4-bit English build of Drama 3 at $DIA_HOME/m/v2.gguf.
Each round performs a batch, decodes it and then judges it in a process of its own, so only one stage
holds memory. Retakes ride along with the following batch. For heated lines the worker learns, voice
by voice, how strongly it can direct them before they tip into shouting."""
import glob, hashlib, io, json, os, pickle, re, subprocess, sys, threading, time, traceback, urllib.error, urllib.request
import numpy as np, soundfile as sf
import judge as J

H = os.environ.get('DIA_HOME', '/tmp/dv'); B = f'{H}/b'
URL = 'http://127.0.0.1:8143'; FPS = 44100 / 2048
IDLE = float(os.environ.get('DIA_IDLE', 5400))
CFG = {'lanes': 20, 'cap': 1280, 'refill': 4, 'temp': 1.0, 'top_p': 0.9, 'top_k': 4097, 'batch': 420}
for d in ('refs', 'snap', 'takes'): os.makedirs(f'{B}/{d}', exist_ok=True)
srv = mode = None


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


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


upcoming = J.upcoming


def hear(path):
    """Judges one round and stores each take, trimmed, at 24 kHz."""
    from scipy.signal import resample_poly
    E = pickle.load(open(path, 'rb')); vp = {}
    for e in E:
        j, p = e['job'], e['path']; v = j['voice']
        if not os.path.exists(p + '.wav'):
            o = {'i': e['i'], 'ok': False, 'score': -100, 'feel': -9, 'why': 'empty', 'err': e['err']}
        else:
            if v not in vp: vp[v] = J.voiceprint(J.load(f'{B}/refs/{v}.wav'))
            a, sr = sf.read(p + '.wav', dtype='float32')
            if a.ndim > 1: a = a.mean(1)
            o = J.judge(J.to16(a, sr), j['want'], vp[v]); o['capped'] = bool(e['limit']); o.setdefault('feel', -9)
            o['score'], o['ok'], o['why'] = J.score(o, j); o.update(i=e['i'], wall=e['wall'], said=e['text'])
            if e.get('rung') is not None: o['rung'] = e['rung']
            y = a[max(0, int((o['t0'] - 0.25) * sr)):int((o['t1'] + 0.4) * sr)] if o['speech'] else a[:sr // 2]
            sf.write(p + '.flac', np.clip(resample_poly(y, 80, 147) if sr == 44100 else y, -1, 1), 24000 if sr == 44100 else sr, format='FLAC', subtype='PCM_16')
        json.dump(o, open(p + '.json', 'w'))


class Worker:
    def __init__(s, q, me, n):
        s.q, s.me, s.n = q, int(me), int(n); s.open = {}; s.cur = {}; s.done = 0
        if os.path.exists(f'{B}/state.pkl'): s.open = pickle.load(open(f'{B}/state.pkl', 'rb'))
        s.seen = json.load(open(f'{B}/temper.json')) if os.path.exists(f'{B}/temper.json') else {}

    def keep(s): pickle.dump(s.open, open(f'{B}/state.t', 'wb')); os.replace(f'{B}/state.t', f'{B}/state.pkl')

    def put(s, path, data):
        for i in range(8):
            try:
                tmp = f'{path}.{s.me}.tmp'
                with open(tmp, 'wb') as f: f.write(data)
                os.replace(tmp, path); return
            except OSError:
                if i == 7: raise
                time.sleep(4 * (i + 1))

    def say(s, step, **k):
        s.cur = {'phase': next(iter(s.open), ('idle',))[0], 'step': step, 'done': s.done, 'held': [i for _, i in s.open], **k}; s.status()

    def status(s):
        try: s.put(f'{s.q}/status/{s.me}.json', json.dumps({'t': int(time.time()), **s.cur}).encode())
        except OSError: pass

    def beat(s):
        while True:
            time.sleep(45)
            try:
                t = [l for l in tail().splitlines() if l.startswith('[lanes]')] if mode == 'gen' else []
                if t: s.cur['at'] = t[-1]
                s.status()
            except Exception: pass

    def peers(s):
        out = {}
        for f in glob.glob(f'{s.q}/status/*.json'):
            try:
                o = json.load(open(f)); k = int(os.path.basename(f)[:-5])
                if k != s.me and time.time() - o['t'] < 300 and 'held' in o: out[k] = o
            except Exception: pass
        return out

    def claim(s, budget):
        P = s.peers(); names = sorted([*P, s.me]); slot, n = names.index(s.me), len(names)
        held = {i for p in P.values() for i in p['held']}
        got, spare = [], []
        for pf in sorted(glob.glob(f'{s.q}/jobs/*.json')):
            ph = os.path.basename(pf)[:-5]; d = f'{s.q}/out/{ph}'
            have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in json.load(open(pf)) if j.get('kind') != 'cast' and j['id'] + '.json' not in have and j['id'] not in held and (ph, j['id']) not in s.open]
            mine = [j for j in todo if j['w'] % n == slot]
            if not mine and not spare: spare = [(ph, j) for j in todo[::-1]]
            got += [(ph, j) for j in mine]
            if sum(cost(j) for _, j in got) > budget: break
        out = []
        for ph, j in got or spare:
            if budget <= 0: break
            out.append((ph, j)); budget -= cost(j)
        return out

    def encode(s, clips):
        """clips: key -> source path in the queue"""
        need = {}
        for k, src in clips.items():
            c = f'{B}/refs/{k}.codes'
            if os.path.exists(c): continue
            sf.write(f'{B}/refs/{k}.wav', *sf.read(io.BytesIO(open(src, 'rb').read()), dtype='float32'), subtype='PCM_16')
            need[k] = {'text': 'x', 'wav': f'{B}/refs/{k}.wav', 'codes': c}
        if need: s.say(f'encoding {len(need)}'); call('dec', {'refs': need})

    def finish(s, key):
        ph, i = key; S = s.open.pop(key); d = f'{s.q}/out/{ph}'; os.makedirs(d, exist_ok=True)
        takes = sorted((o for o, _ in S['takes']), key=lambda o: o['i'])
        made = [(o, p) for o, p in S['takes'] if os.path.exists(p + '.flac')]
        b = max(made, key=lambda t: (t[0]['ok'], t[0]['score'])) if made else None
        for o, p in made:
            if (o, p) == b: s.put(f'{d}/{i}.flac', open(p + '.flac', 'rb').read())
            elif S['job'].get('keep') or o['ok'] or o.get('acc', 0) > 0.8: s.put(f"{d}/{i}.{o['i']}.flac", open(p + '.flac', 'rb').read())
        s.put(f'{d}/{i}.json', json.dumps({'takes': takes, 'best': b[0]['i'] if b else None, 'w': s.me}).encode())
        for _, p in S['takes']:
            for f in glob.glob(p + '.*'): os.remove(f)
        s.done += 1

    def settle(s):
        for key, S in list(s.open.items()):
            if not upcoming(S['job'], [o for o, _ in S['takes']]): s.finish(key)
        s.keep()

    def round(s, cfg):
        todo, rung = [], {}
        for key, S in s.open.items():
            j = S['job']; takes = [o for o, _ in S['takes']]
            for i in upcoming(j, takes):
                t = j['takes'][i]; o = t.get('opt', {})
                text, r = J.wording(j, i, takes, s.seen.get(j['voice'], []))
                rung[(key, i)] = r
                it = {'out': f'{B}/takes/{key[0]}_{key[1]}_{i}', 'text': text, 'seed': t['seed']}
                for a, b in (('temperature', 'temp'), ('top_p', 'top_p'), ('top_k', 'top_k')):
                    if a in o: it[b] = o[a]
                todo.append((key, i, it))
        if not todo: return s.settle()
        R = json.load(open(f'{s.q}/refs/refs.json'))
        job = lambda key: s.open[key]['job']
        extra = lambda key, i: job(key)['takes'][i].get('also')
        ck = lambda a: 'x' + re.sub(r'\W', '_', a['src'])
        s.encode({**{job(k)['voice']: f"{s.q}/refs/{job(k)['voice']}.wav" for k, _, _ in todo},
                  **{ck(extra(k, i)): f"{s.q}/out/{extra(k, i)['src']}.flac" for k, i, _ in todo if extra(k, i)}})
        use = {}
        for key, i, it in todo:
            j = job(key); v = j['voice']; a = extra(key, i)
            clips = [{'text': R[v]['text'], 'codes': f'{B}/refs/{v}.codes'}] + ([{'text': a['text'], 'codes': f'{B}/refs/{ck(a)}.codes'}] if a else [])
            it['ref'] = v + '-' + hashlib.sha1(json.dumps(clips).encode()).hexdigest()[:8]; use[it['ref']] = clips
            room = cfg['cap'] - 160 - sum(os.path.getsize(c['codes']) / 20 for c in clips)
            it['max'] = int(min(room, 800, (j['exp'] * 2.4 + 3) * FPS))
        todo.sort(key=lambda q: (q[2]['ref'], -job(q[0])['exp']))
        items = [it for _, _, it in todo]
        s.say('perform', n=len(items)); t0 = time.time()
        if os.path.exists(f'{B}/gen.log'): os.remove(f'{B}/gen.log')
        if any(not os.path.exists(it['out'] + '.codes') for it in items):
            eng = {k: cfg[k] for k in ('lanes', 'cap', 'refill', 'temp', 'top_p', 'top_k')}
            call('gen', {**eng, 'lanes': min(cfg['lanes'], len(items)), 'nowav': True, 'keepcache': True, 'cache': f'{B}/snap', 'refs': use, 'items': items})
            log(tail().strip().splitlines()[-1])
        tg = time.time() - t0; G = {}
        if os.path.exists(f'{B}/gen.log'):
            for l in open(f'{B}/gen.log'):
                g = json.loads(l)
                if 'out' in g: G[g['out']] = g
        fr = {it['out']: os.path.getsize(it['out'] + '.codes') / 20 if os.path.exists(it['out'] + '.codes') else 0 for it in items}
        if not any(fr.values()): raise RuntimeError('no audio: ' + str(list(G.values())[:2]))
        s.say('decode', n=len(items)); t0 = time.time()
        dec = [{'codes': it['out'] + '.codes', 'out': it['out'] + '.wav'} for it in items if fr[it['out']] and not os.path.exists(it['out'] + '.json')]
        if dec: call('dec', {'decode': dec})
        halt(); td = time.time() - t0; total = sum(fr.values())
        ev = [{'job': {k: v for k, v in job(key).items() if k != 'takes'}, 'i': i, 'path': it['out'], 'text': it['text'], 'wall': round((tg + td) * fr[it['out']] / total, 1), 'rung': rung[(key, i)],
               'limit': G.get(it['out'], {}).get('limit', fr[it['out']] >= it['max'] - 1), 'err': G.get(it['out'], {}).get('err', '')} for key, i, it in todo if not os.path.exists(it['out'] + '.json')]
        s.say('judge', n=len(items)); t0 = time.time()
        pickle.dump(ev, open(f'{B}/ev.pkl', 'wb'))
        if ev: subprocess.run([sys.executable, '-u', os.path.abspath(__file__), '--hear', f'{B}/ev.pkl'], check=True)
        res = []
        for key, i, it in todo:
            o = json.load(open(it['out'] + '.json')); j = job(key); s.open[key]['takes'].append((o, it['out'])); res.append(o)
            if 'rung' in o and o['speech'] >= 1.2: s.seen.setdefault(j['voice'], []).append([o['rung'] - j.get('zero', 0), J.lean(o, j)])
        s.keep(); json.dump(s.seen, open(f'{B}/temper.json', 'w'))
        for it in items:
            for x in ('.wav', '.codes', '.json'):
                if os.path.exists(it['out'] + x): os.remove(it['out'] + x)
        why = {}
        for o in res:
            for w in filter(None, o.get('why', '').split(',')): why[w] = why.get(w, 0) + 1
        log(f"{len(items)} takes, {total / FPS:.0f}s of audio: perform {tg:.0f}s, decode {td:.0f}s, judge {time.time() - t0:.0f}s; {sum(o['ok'] for o in res)} ok {why}")
        s.settle()
        for f in sorted(glob.glob(f'{B}/snap/*'), key=os.path.getmtime)[:-80]: os.remove(f)

    def run(s):
        halt(); os.makedirs(f'{s.q}/status', exist_ok=True)
        stamp = lambda: max(os.path.getmtime(f) for f in glob.glob(f'{s.q}/kit/*.py'))
        st, idle, errs = stamp(), time.time(), 0
        s.say('starting'); threading.Thread(target=s.beat, daemon=True).start()
        while not os.path.exists(f'{s.q}/STOP'):
            if stamp() != st: halt(); return 3
            try: cfg = {**CFG, **json.load(open(f'{s.q}/engine.json'))}
            except (OSError, ValueError): cfg = CFG
            try: new = s.claim(cfg['batch'] - sum(S['job']['exp'] for S in s.open.values()))
            except OSError: time.sleep(10); continue
            for ph, j in new: s.open[(ph, j['id'])] = {'job': j, 'takes': []}
            if new and s.peers():
                s.say('claimed'); time.sleep(8)
                taken = {h for k, p in s.peers().items() if k < s.me for h in p['held']}
                for ph, j in new:
                    if j['id'] in taken: del s.open[(ph, j['id'])]
            if not s.open:
                halt(); s.say('idle')
                if time.time() - idle > IDLE: break
                time.sleep(12); continue
            s.say('claimed'); s.keep()
            try: s.round(cfg); errs = 0
            except Exception:
                traceback.print_exc(); halt(); errs += 1
                if errs > 2: s.cur = {'phase': 'error', 'err': traceback.format_exc()[-800:]}; s.status(); return 4
                time.sleep(10)
            idle = time.time()
        halt(); s.cur = {'phase': 'stopped', 'done': s.done}; s.status()
        return 0


def cost(j): return j['exp'] * j.get('min', 1)


if __name__ == '__main__':
    if sys.argv[1] == '--hear': hear(sys.argv[2])
    else: sys.exit(Worker(*sys.argv[1:4]).run())

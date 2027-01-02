"""Records queued lines many at a time with Fish Audio Drama 3.

  python batch.py QUEUE WORKER

The engine, STUDIO/d3srv, is a modified build of audio.cpp, not kept here, that performs a batch
of takes side by side on an AMX CPU. studio.py records the same batches with the stock build. Each round performs, decodes and then judges in a process of its own, so that
only one stage holds memory. Retakes ride along with the following batch.

QUEUE/refs/refs.json          {voice: {text, aro, val, f0, secs, vp}}
QUEUE/refs/<voice>.wav        or refs.tar holding them; <voice>.codes is left beside it once encoded
QUEUE/batch/<phase>_<n>.json  {lines: [job], all, keep, cfg}, taken in name order
QUEUE/done/<name>.<n>.tar     log.jsonl and <id>.<take>.flac from one round; <name>.fin when finished
A job is {id, voice, want: [spellings], exp, words, feel: {a, v, emo, avoid},
          takes: [{text, seed, temp, top_p, mild, brisk, more}], min, miss, hot, soft}.
"""
import glob, hashlib, io, json, os, random, shutil, subprocess, sys, tarfile, threading, time, traceback, urllib.error, urllib.request
from judge import drawn, overdone, upcoming

Q, ME = sys.argv[1], sys.argv[2]
S = os.environ.get('STUDIO', '/tmp/s'); W = S + '/b'
HERE = os.path.dirname(os.path.abspath(__file__)); KIT = os.environ.get('KIT', f'{Q}/engine/kit')
URL = 'http://127.0.0.1:8142'; FPS = 44100 / 2048
IDLE = float(os.environ.get('STUDIO_IDLE', 5400))
CFG = {'lanes': 20, 'cap': 1152, 'refill': 4, 'temp': 1.0, 'top_p': 0.9, 'top_k': 4097}
for d in ('refs', 'snap', 'out'): os.makedirs(f'{W}/{d}', exist_ok=True)
srv = mode = None
cur = {'msg': {}}
held = {}  # batch name -> {B, takes, round, n}


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    for i in range(10):
        try:
            with open(path, 'wb') as f: f.write(data if isinstance(data, bytes) else data.encode())
            return
        except OSError:
            if i == 9: raise
            time.sleep(4 * (i + 1))


def get(path):
    for i in range(8):
        try: return open(path, 'rb').read()
        except OSError:
            if i == 7: raise
            time.sleep(3 * (i + 1))


def status(**k):
    cur['msg'] = k
    try: put(f'{Q}/status/{ME}.json', json.dumps({'t': int(time.time()), **k}))
    except OSError: pass


def beat():
    while True:
        time.sleep(45)
        try:
            for n in list(held): put(f'{Q}/done/{n}.claim', f'{ME} {time.time()}')
            tail = [l for l in open(f'{W}/srv.log', errors='replace').readlines()[-20:] if l.startswith('[lanes]')] if mode == 'gen' else []
            put(f'{Q}/status/{ME}.json', json.dumps({'t': int(time.time()), **cur['msg'], 'at': tail[-1].strip() if tail else ''}))
        except Exception: pass


def halt():
    global srv, mode
    if srv: srv.kill(); srv.wait()
    srv = mode = None
    for f in (f'{W}/srv.pid', f'{S}/w/srv.pid'):
        try:
            pid = int(open(f).read())
            if pid > 1 and any(n in open(f'/proc/{pid}/cmdline').read() for n in ('d3srv', 'audiocpp_server')): os.kill(pid, 9); time.sleep(3)
        except Exception: pass


def start(m):
    global srv, mode
    if mode == m and srv and srv.poll() is None: return
    halt()
    opt = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 256, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.backbone_prefill_cache_mb': 0, 'fish_drama3.tower_prefill_cache_mb': 0}
    json.dump({'host': '127.0.0.1', 'port': 8142, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False,
               'models': [{'id': 'm', 'family': 'fish_drama3', 'path': f'{S}/m/v2.gguf', 'task': 'tts', 'mode': 'offline', 'session_options': opt}]}, open(f'{W}/srv.json', 'w'))
    env = dict(os.environ, D3_LANES='1', GGML_AMX_Q8_ROWS='0', AUDIOCPP_AMX_STORES='drama3_backbone.weights,drama3.tower', MALLOC_ARENA_MAX='2')
    env['D3_NOCODEC' if m == 'gen' else 'D3_DECODE'] = '1'
    srv = subprocess.Popen([f'{S}/d3srv', '--config', f'{W}/srv.json', '--no-ui', '--backend-impl', 'optimized_v1'], stdout=open(f'{W}/srv.log', 'w'), stderr=subprocess.STDOUT, env=env)
    open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None: raise RuntimeError('engine died: ' + open(f'{W}/srv.log', errors='replace').read()[-800:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); mode = m; return
        except Exception: time.sleep(1)
    raise RuntimeError('engine did not start')


def call(m, job):
    start(m); json.dump({'log': f'{W}/gen.log', **job}, open(f'{W}/job.json', 'w'))
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', 'input': f'LANES {W}/job.json'}).encode(), {'Content-Type': 'application/json'})
    try: urllib.request.urlopen(r, timeout=30000).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode(errors='replace')[:500])
    except Exception as e: raise RuntimeError(f'{e}: ' + open(f'{W}/srv.log', errors='replace').read()[-800:])


def refs(voices):
    R = json.loads(get(f'{Q}/refs/refs.json'))
    for f in sorted(os.listdir(f'{Q}/refs')):
        if f.endswith('.tar') and not os.path.exists(f'{W}/refs/.{f}'):
            with tarfile.open(fileobj=io.BytesIO(get(f'{Q}/refs/{f}'))) as t: t.extractall(f'{W}/refs', filter='data')
            open(f'{W}/refs/.{f}', 'w').close()
    shared = set(os.listdir(f'{Q}/refs'))
    need = []
    for c in voices:
        if os.path.exists(f'{W}/refs/{c}.codes'): continue
        if c + '.codes' in shared: open(f'{W}/refs/{c}.codes', 'wb').write(get(f'{Q}/refs/{c}.codes'))
        else:
            need.append(c)
            if not os.path.exists(f'{W}/refs/{c}.wav'): shutil.copyfile(f'{Q}/refs/{c}.wav', f'{W}/refs/{c}.wav')
    if need:
        status(phase='encoding', n=len(need))
        call('dec', {'refs': {c: {'text': 'x', 'wav': f'{W}/refs/{c}.wav', 'codes': f'{W}/refs/{c}.codes'} for c in need}})
        for c in need: put(f'{Q}/refs/{c}.codes', open(f'{W}/refs/{c}.codes', 'rb').read())
    use = {}
    for v in voices:
        clips = [{'text': R[v]['text'], 'codes': f'{W}/refs/{v}.codes'}]
        # the engine remembers a voice by name, so the name follows the content
        use[v] = (v + '-' + hashlib.sha1(json.dumps(clips).encode()).hexdigest()[:8], clips)
    return R, use


def plan(name):
    H = held[name]; B = H['B']; out = []
    for j in B['lines']:
        for i in upcoming(j, H['takes'].get(j['id'], []), B.get('all')): out.append((name, j, i))
    return out


def work(todo):
    R, use = refs({j['voice'] for _, j, _ in todo})
    cfg = {**CFG}
    for n in {n for n, _, _ in todo}: cfg.update(held[n]['B'].get('cfg', {}))
    todo.sort(key=lambda q: (q[1]['voice'], -q[1]['exp']))
    items = []
    for n, j, i in todo:
        t = j['takes'][i]; T = held[n]['takes'].get(j['id'], [])
        text = t['text']
        if t.get('mild') and any(overdone(x, j, R[j['voice']]) for x in T): text = t['mild']
        elif t.get('brisk') and drawn(j, T): text = t['brisk']
        os.makedirs(f'{W}/out/{n}', exist_ok=True)
        cap = int(min(700, cfg['cap'] - 140 - R[j['voice']].get('secs', 12) * FPS, (j['exp'] * 2.3 + 2.5) * FPS))
        items.append({'out': f"{W}/out/{n}/{j['id']}.{i}", 'ref': use[j['voice']][0], 'max': cap, 'text': text,
                      **{k: t[k] for k in ('seed', 'temp', 'top_p', 'top_k', 'tk') if k in t}})
    names = sorted({n for n, _, _ in todo})
    status(phase=' '.join(names), step='perform', n=len(items)); t0 = time.time()
    if os.path.exists(f'{W}/gen.log'): os.remove(f'{W}/gen.log')
    call('gen', {**cfg, 'lanes': min(cfg['lanes'], len(items)), 'nowav': True, 'keepcache': True, 'cache': f'{W}/snap',
                 'refs': dict(use.values()), 'items': items})
    tg = time.time() - t0; G = {}
    for line in open(f'{W}/gen.log'):
        g = json.loads(line)
        if 'out' in g: G[g['out']] = g
    made = [it for it in items if os.path.exists(it['out'] + '.codes')]
    if not made: raise RuntimeError('no audio: ' + str(list(G.values())[:2]))
    status(phase=' '.join(names), step='decode', n=len(items)); t0 = time.time()
    call('dec', {'decode': [{'codes': it['out'] + '.codes', 'out': it['out'] + '.wav'} for it in made]})
    halt(); td = time.time() - t0
    status(phase=' '.join(names), step='judge', n=len(items)); t0 = time.time()
    secs = sum(os.path.getsize(it['out'] + '.codes') for it in made) / 20 / FPS
    ev = []
    for (n, j, i), it in zip(todo, items):
        fr = os.path.getsize(it['out'] + '.codes') / 20 if os.path.exists(it['out'] + '.codes') else 0
        ev.append({'b': n, 'i': i, 'path': it['out'], 'text': it['text'], 'wall': round((tg + td) * fr / FPS / secs, 1),
                   'line': {k: v for k, v in j.items() if k != 'takes'},
                   'limit': bool(G.get(it['out'], {}).get('limit', fr >= it['max'] - 1)), 'err': G.get(it['out'], {}).get('err', '')})
    seen = json.load(open(f'{W}/seen.json')) if os.path.exists(f'{W}/seen.json') else {}
    json.dump({'items': ev, 'refs': {v: R[v] for v in use}, 'seen': seen}, open(f'{W}/ev.json', 'w'))
    subprocess.run([sys.executable, f'{HERE}/hear.py', f'{W}/ev.json', f'{W}/ev.out'], check=True)
    out = json.load(open(f'{W}/ev.out')); json.dump(out['seen'], open(f'{W}/seen.json', 'w'))
    stats = {'n': len(items), 'gen': round(tg), 'dec': round(td), 'judge': round(time.time() - t0), 'audio': round(secs), 'by': ME}
    log(names, stats)
    got = {}
    for r in out['takes']: got.setdefault(r.pop('b'), {}).setdefault(r.pop('id'), []).append(r)
    for n, lines in got.items():
        H = held[n]; H['round'] += 1; O = f'{W}/out/{n}'; keep = []
        J = {j['id']: j for j in H['B']['lines']}
        with open(f'{O}/log.jsonl', 'w') as f:
            f.write(json.dumps({'stats': stats, 'round': H['round']}) + '\n')
            for i, T in lines.items():
                H['takes'].setdefault(i, []).extend(T)
                f.write(json.dumps({'id': i, 'takes': T}) + '\n')
                ok = sorted((t for t in T if os.path.exists(f"{O}/{i}.{t['i']}.flac")), key=lambda t: (t['ok'], t['score']), reverse=True)
                k = len(ok) if H['B'].get('all') else max(1, min(H['B'].get('keep', 2), sum(t['ok'] for t in ok)))
                keep += [f"{i}.{t['i']}.flac" for t in ok[:k]]
        with tarfile.open(f'{W}/part.tar', 'w') as t:
            for fn in ['log.jsonl'] + keep: t.add(f'{O}/{fn}', f'{n}/{fn}')
        put(f"{Q}/done/{n}.{H['n']}.tar", open(f'{W}/part.tar', 'rb').read()); H['n'] += 1
        shutil.rmtree(O, ignore_errors=True)
    for s in sorted(glob.glob(f'{W}/snap/*'), key=os.path.getmtime)[:-70]: os.remove(s)


def stamp(d):
    try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{d}/*.py')))).hexdigest()
    except OSError: return None


def fresh(p, ttl=300):
    try: who, ts = open(p).read().split(); return who != ME and time.time() - float(ts) < ttl
    except Exception: return False


def claim(fails):
    names = os.listdir(f'{Q}/done'); done = {n[:-4] for n in names if n.endswith('.fin')}; claims = {n[:-6] for n in names if n.endswith('.claim')}
    jobs = sorted(n[:-5] for n in os.listdir(f'{Q}/batch') if n.endswith('.json'))
    todo = [j for j in jobs if j not in done and j not in held and fails.get(j, 0) < 2 and not (j in claims and fresh(f'{Q}/done/{j}.claim'))]
    if not todo: return False
    ph = todo[0][0]
    if held and any(n[0] < ph for n in held): return False  # finish a phase before starting the next
    own = [j for j in todo if j in claims and open(f'{Q}/done/{j}.claim').read().split()[:1] == [ME]]
    j = own[0] if own else random.choice([j for j in todo if j[0] == ph][:8])
    cp = f'{Q}/done/{j}.claim'; put(cp, f'{ME} {time.time()}'); time.sleep(5)
    try:
        if open(cp).read().split()[0] != ME: return True
    except (OSError, IndexError): return True
    H = {'B': json.loads(get(f'{Q}/batch/{j}.json')), 'takes': {}, 'round': 0, 'n': 0}
    for f in sorted(n for n in names if n.startswith(j + '.') and n.endswith('.tar')):  # left by a worker that stopped
        with tarfile.open(fileobj=io.BytesIO(get(f'{Q}/done/{f}'))) as t: rows = [json.loads(l) for l in t.extractfile(f'{j}/log.jsonl')]
        for r in rows[1:]: H['takes'].setdefault(r['id'], []).extend(r['takes'])
        H['round'] = max(H['round'], rows[0]['round']); H['n'] = max(H['n'], int(f.split('.')[1]) + 1)
    held[j] = H
    return True


def main():
    halt(); st = stamp(HERE); idle = time.time(); fails = {}; done = 0
    for d in ('done', 'status', 'batch'): os.makedirs(f'{Q}/{d}', exist_ok=True)
    status(phase='ready'); threading.Thread(target=beat, daemon=True).start()
    while not (os.path.exists(f'{Q}/STOP') or os.path.exists(f'{Q}/STOP{ME}')):
        if stamp(KIT) not in (None, st):  # unfinished batches resume from their recorded rounds
            time.sleep(3)
            for f in glob.glob(f'{KIT}/*.py'): shutil.copyfile(f, f'{HERE}/{os.path.basename(f)}')
            halt(); os.execv(sys.executable, [sys.executable, '-u', f'{HERE}/batch.py', Q, ME])
        try: claim(fails)
        except OSError: time.sleep(10); continue
        todo = []
        for n in list(held):
            p = plan(n)
            if p: todo += p; continue
            put(f'{Q}/done/{n}.fin', ME); del held[n]; done += 1
        if not todo:
            if time.time() - idle > IDLE: break
            status(phase='idle', done=done); time.sleep(8); continue
        try: work(todo); idle = time.time()
        except Exception:
            halt(); traceback.print_exc()
            for n in list(held):
                fails[n] = fails.get(n, 0) + 1; put(f'{Q}/status/{ME}.{n}.err', traceback.format_exc()); del held[n]
                try: os.remove(f'{Q}/done/{n}.claim')
                except OSError: pass
            time.sleep(10)
    halt(); status(phase='stopped', done=done)


if __name__ == '__main__': main()

"""Performs queued lines in batches with Fish Audio Drama 3 and keeps the best take of each.

  python batch.py QUEUE WORKER

The engine is a build of audio.cpp that generates many takes side by side (STUDIO/d3srv).
A batch is generated, then decoded, then judged, so that only one stage holds memory at a time.

QUEUE/refs/refs.json      {voice: {text, aro, val, f0, vp}}; refs/codes.tar holds <voice>.codes
QUEUE/batch/<phase>_<n>.json  {lines: [job], rounds, all}
QUEUE/done/<phase>_<n>.tar    log.jsonl and <id>.<take>.flac
A job is {id, voice, want, exp, words, feel, takes: [{text, seed, temp, top_p, milder}], min, floor, hot}.
"""
import glob, hashlib, io, json, os, random, shutil, subprocess, sys, tarfile, threading, time, traceback, urllib.error, urllib.request

Q, ME = sys.argv[1], sys.argv[2]
HOME = os.environ.get('STUDIO', '/tmp/studio')
W = f'{HOME}/b'
URL = 'http://127.0.0.1:8142'
IDLE = float(os.environ.get('STUDIO_IDLE', 3600))
CFG = {'lanes': 20, 'cap': 1024, 'refill': 4, 'temp': 1.0, 'top_p': 0.9, 'top_k': 4097}
for d in ('refs', 'snap', 'out'):
    os.makedirs(f'{W}/{d}', exist_ok=True)
srv = mode = None
cur = {'claim': None, 'msg': {}}


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    for i in range(10):
        try:
            with open(path, 'wb') as f:
                f.write(data if isinstance(data, bytes) else data.encode())
            return
        except OSError:
            if i == 9:
                raise
            time.sleep(4 * (i + 1))


def get(path):
    for i in range(8):
        try:
            return open(path, 'rb').read()
        except OSError:
            if i == 7:
                raise
            time.sleep(3 * (i + 1))


def status(**k):
    cur['msg'] = k
    try:
        put(f'{Q}/status/{ME}.json', json.dumps({'t': int(time.time()), **k}))
    except OSError:
        pass


def beat():
    while True:
        time.sleep(45)
        try:
            if cur['claim']:
                put(cur['claim'], f'{ME} {time.time()}')
                tail = [l for l in open(f'{W}/srv.log', errors='replace').readlines()[-20:] if l.startswith('[lanes]')] if mode == 'gen' else []
                put(f'{Q}/status/{ME}.json', json.dumps({'t': int(time.time()), **cur['msg'], 'at': tail[-1].strip() if tail else ''}))
        except Exception:
            pass


def halt():
    global srv, mode
    if srv:
        srv.kill(); srv.wait()
    srv = mode = None
    for f in (f'{W}/srv.pid', f'{HOME}/w/srv.pid'):
        try:
            pid = int(open(f).read())
            if pid > 1 and any(n in open(f'/proc/{pid}/cmdline').read() for n in ('d3srv', 'audiocpp_server')):
                os.kill(pid, 9); time.sleep(3)
        except Exception:
            pass


def start(m):
    global srv, mode
    if mode == m and srv and srv.poll() is None:
        return
    halt()
    S = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 256, 'fish_drama3.codec_window_frames': 32,
         'fish_drama3.backbone_prefill_cache_mb': 0, 'fish_drama3.tower_prefill_cache_mb': 0}
    json.dump({'host': '127.0.0.1', 'port': 8142, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False,
               'models': [{'id': 'm', 'family': 'fish_drama3', 'path': f'{HOME}/m/drama.gguf', 'task': 'tts', 'mode': 'offline', 'session_options': S}]}, open(f'{W}/srv.json', 'w'))
    env = dict(os.environ, D3_LANES='1', GGML_AMX_Q8_ROWS='0', AUDIOCPP_AMX_STORES='drama3_backbone.weights,drama3.tower', MALLOC_ARENA_MAX='2')
    env['D3_NOCODEC' if m == 'gen' else 'D3_DECODE'] = '1'
    srv = subprocess.Popen([f'{HOME}/d3srv', '--config', f'{W}/srv.json', '--no-ui', '--backend-impl', 'optimized_v1'], stdout=open(f'{W}/srv.log', 'w'), stderr=subprocess.STDOUT, env=env)
    open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None:
            raise RuntimeError('server died: ' + open(f'{W}/srv.log', errors='replace').read()[-800:])
        try:
            urllib.request.urlopen(URL + '/health', timeout=2); mode = m; return
        except Exception:
            time.sleep(1)
    raise RuntimeError('server did not start')


def call(job):
    json.dump(job, open(f'{W}/job.json', 'w'))
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', 'input': f'LANES {W}/job.json'}).encode(), {'Content-Type': 'application/json'})
    try:
        urllib.request.urlopen(r, timeout=20000).read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode()[:500])
    except Exception as e:
        raise RuntimeError(f'{e}: ' + open(f'{W}/srv.log', errors='replace').read()[-800:])


def refs():
    R = json.loads(get(f'{Q}/refs/refs.json'))
    tar = get(f'{Q}/refs/codes.tar'); h = hashlib.sha1(tar).hexdigest()
    if not os.path.exists(f'{W}/refs/.{h}'):
        with tarfile.open(fileobj=io.BytesIO(tar)) as t:
            t.extractall(f'{W}/refs')
        open(f'{W}/refs/.{h}', 'w').close()
    return R


def work(name, B):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from judge import overdone
    O = f'{W}/out/{name}'; os.makedirs(O, exist_ok=True)
    R = refs()
    use = {v: [{'text': R[v]['text'], 'codes': f'{W}/refs/{v}.codes'}] for v in {l['voice'] for l in B['lines']}}
    stp = f'{O}/state.json'
    st = json.load(open(stp)) if os.path.exists(stp) else {'takes': {}, 'round': 0, 'stats': []}
    rounds = B.get('rounds', 4)
    for rnd in range(st['round'], rounds):
        todo = []
        for l in B['lines']:
            T = st['takes'].get(l['id'], []); have = {t['i'] for t in T}
            left = [i for i in range(len(l['takes'])) if i not in have]
            good = [t for t in T if t['ok']]
            if rnd == 0:
                idx = left[:len(left) if B.get('all') else l.get('min', 1)]
            elif B.get('all'):
                idx = []
            elif not good:
                idx = left[:2 if rnd >= 2 else 1]
            elif rnd == 1 and max(t['feel'] for t in good) < l.get('floor', -9) and l['exp'] > 1.5:
                idx = left[:1]
            else:
                idx = []
            hot = not good and any(overdone(t, l, R[l['voice']]) for t in T if 'aro' in t)
            for i in idx:
                t = l['takes'][i]
                cap = int(min(CFG['cap'] - 120 - R[l['voice']].get('sec', 12) * 21.53, (l['exp'] * 2.3 + 2.5 + l.get('extra', 0)) * 21.53))
                it = {'out': f"{O}/{l['id']}.{i}", 'ref': l['voice'], 'max': cap, 'text': t['milder'] if hot and t.get('milder') else t['text'],
                      **{k: t[k] for k in ('seed', 'temp', 'top_p', 'top_k', 'tk') if k in t}}
                todo.append((l, i, it))
        if not todo:
            if rnd:
                break
            continue
        todo.sort(key=lambda q: (q[0]['voice'], -q[0]['exp']))
        items = [it for _, _, it in todo]
        status(phase=name, round=rnd, step='perform', n=len(items))
        start('gen'); t0 = time.time()
        call({**CFG, **B.get('cfg', {}), 'lanes': min(CFG['lanes'], len(items)), 'nowav': True, 'log': f'{O}/gen.log', 'refs': use, 'items': items, 'cache': f'{W}/snap'})
        tg = time.time() - t0
        G = {}
        for line in open(f'{O}/gen.log'):
            g = json.loads(line)
            if 'out' in g:
                G[g['out']] = g
        status(phase=name, round=rnd, step='decode', n=len(items)); start('dec'); t0 = time.time()
        call({'log': f'{O}/dec.log', 'decode': [{'codes': it['out'] + '.codes', 'out': it['out'] + '.wav'} for it in items if os.path.exists(it['out'] + '.codes')]})
        halt(); td = time.time() - t0
        status(phase=name, round=rnd, step='judge', n=len(items)); t0 = time.time()
        ev = [{'i': i, 'path': it['out'], 'text': it['text'], 'line': {k: v for k, v in l.items() if k != 'takes'}, 'ref': R[l['voice']], 'g': G.get(it['out'], {})} for l, i, it in todo]
        json.dump(ev, open(f'{O}/ev.json', 'w'))
        subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hear.py'), f'{O}/ev.json', f'{O}/ev.out'], check=True)
        for r in json.load(open(f'{O}/ev.out')):
            st['takes'].setdefault(r.pop('id'), []).append(r)
        st['stats'].append({'round': rnd, 'n': len(items), 'gen': round(tg), 'dec': round(td), 'judge': round(time.time() - t0), 'audio': round(sum(G.get(it['out'], {}).get('frames', 0) for it in items) / 21.53)})
        log(name, st['stats'][-1]); st['round'] = rnd + 1
        json.dump(st, open(stp + '.t', 'w')); os.replace(stp + '.t', stp)
        for f in glob.glob(f'{O}/*.wav'):
            os.remove(f)
    halt()
    keep = []
    with open(f'{O}/log.jsonl', 'w') as f:
        f.write(json.dumps({'stats': st['stats'], 'by': ME}) + '\n')
        for l in B['lines']:
            T = st['takes'].get(l['id'], []); made = [t for t in T if os.path.exists(f"{O}/{l['id']}.{t['i']}.flac")]
            b = max(made, key=lambda t: (t['ok'], t['score'])) if made else None
            f.write(json.dumps({'id': l['id'], 'best': b['i'] if b else None, 'takes': T}) + '\n')
            # every acceptable take is kept so the choice can be revisited
            keep += [f"{l['id']}.{t['i']}.flac" for t in made if B.get('all') or t is b or t['ok']]
    with tarfile.open(f'{W}/part.tar', 'w') as t:
        for fn in ['log.jsonl'] + keep:
            t.add(f'{O}/{fn}', f'{name}/{fn}')
    put(f'{Q}/done/{name}.tar', open(f'{W}/part.tar', 'rb').read()); shutil.rmtree(O)


def stamp():
    try:
        return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{Q}/kit/*.py')))).hexdigest()
    except OSError:
        return None


def fresh(p, ttl=300):
    try:
        who, ts = open(p).read().split(); return who != ME and time.time() - float(ts) < ttl
    except Exception:
        return False


def main():
    halt(); st = stamp(); idle = time.time(); fails = {}; done_n = 0
    os.makedirs(f'{Q}/done', exist_ok=True); os.makedirs(f'{Q}/status', exist_ok=True)
    threading.Thread(target=beat, daemon=True).start()
    while not (os.path.exists(f'{Q}/STOP') or os.path.exists(f'{Q}/STOP.{ME}')):
        if stamp() not in (None, st):
            halt(); sys.exit(3)
        try:
            names = os.listdir(f'{Q}/done'); done = {n[:-4] for n in names if n.endswith('.tar')}; claims = {n[:-6] for n in names if n.endswith('.claim')}
            jobs = sorted(n[:-5] for n in os.listdir(f'{Q}/batch') if n.endswith('.json'))
        except OSError:
            time.sleep(10); continue
        todo = [j for j in jobs if j not in done and fails.get(j, 0) < 2 and not (j in claims and fresh(f'{Q}/done/{j}.claim'))]
        if not todo:
            if time.time() - idle > IDLE:
                break
            status(phase='idle', done=done_n); time.sleep(10); continue
        mine = [j for j in todo if os.path.isdir(f'{W}/out/{j}')]
        ph = todo[0].split('_')[0]
        j = mine[0] if mine else random.choice([j for j in todo if j.split('_')[0] == ph][:6])
        cp = f'{Q}/done/{j}.claim'; put(cp, f'{ME} {time.time()}'); time.sleep(5)
        try:
            if open(cp).read().split()[0] != ME:
                continue
        except (OSError, IndexError):
            continue
        cur['claim'] = cp
        try:
            t0 = time.time(); work(j, json.loads(get(f'{Q}/batch/{j}.json'))); cur['claim'] = None; done_n += 1
            status(phase=j, step='done', secs=round(time.time() - t0), done=done_n); idle = time.time()
            for s in sorted(glob.glob(f'{W}/snap/*'), key=os.path.getmtime)[:-50]:
                os.remove(s)
        except Exception:
            cur['claim'] = None; halt(); traceback.print_exc()
            fails[j] = fails.get(j, 0) + 1; put(f'{Q}/status/{ME}.{j}.err', traceback.format_exc()); time.sleep(10)
            try:
                os.remove(cp)
            except OSError:
                pass
    halt(); status(phase='stopped', done=done_n)


if __name__ == '__main__':
    main()

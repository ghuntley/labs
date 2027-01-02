"""Renders reference voices and directed lines through a local audiocpp_server.

python render.py cast <work> [voice ...]          design reference voices with Qwen3-TTS VoiceDesign
python render.py lines <work> [--only 1,2] [--part 0/8]
"""
import argparse, difflib, json, os, re, subprocess, sys, time
import numpy as np, requests, soundfile as sf
import judge

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get('PORT', 8091))
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}

def serve(work, model):
    cfg = os.path.join(work, f'server-{PORT}.json')
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': os.environ.get('BACKEND', 'cpu'), 'threads': os.cpu_count(), 'lazy_load': False, 'models': [model]}, open(cfg, 'w'))
    srv = subprocess.Popen([os.environ.get('AUDIOCPP', 'audiocpp_server'), '--config', cfg, '--no-ui', '--backend-impl', 'optimized_v1'], stdout=open(cfg + '.log', 'a'), stderr=subprocess.STDOUT)
    for _ in range(600):
        if srv.poll() is not None: sys.exit('audiocpp_server exited, see ' + cfg + '.log')
        try:
            if requests.get(f'http://127.0.0.1:{PORT}/health', timeout=2).ok: return srv
        except requests.RequestException: pass
        time.sleep(1)
    srv.kill(); sys.exit('audiocpp_server did not start')

def gen(body, out):
    r = requests.post(f'http://127.0.0.1:{PORT}/v1/audio/speech', json={'model': 'm', 'response_format': 'wav', **body}, timeout=900)
    if not r.ok: raise RuntimeError(f'{r.status_code} {r.text[:300]}')
    open(out, 'wb').write(r.content)

strip = lambda t: re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t)).strip()

def expect(t): return 0.35 + len(t) / 14.5 + 0.25 * len(re.findall(r'[.?!;:]', t))

def dropped(text, heard):
    """Longest run of letters lost or added, which a low overall error rate can hide."""
    r, h = ''.join(judge.norm(text)), ''.join(judge.norm(heard)); worst = 0
    for op, a, b, c, d in difflib.SequenceMatcher(None, r, h, autojunk=False).get_opcodes():
        if op != 'equal': worst = max(worst, abs((b - a) - (d - c)))
    return worst

def score(o, text, prompt):
    """Returns (score, acceptable)."""
    sp, w = o.get('speech', 0), len(text.split())
    if sp < 0.15: return -99, False
    hot = re.search(r'shout|scream|whisper|laugh|shriek|furious|panic|desperat|alarm|pain', prompt)
    lim = 0.45 if w <= 2 else 0.3 if w <= 4 else 0.22 if re.search(r'\[(laughs|chuckles|sighs)', prompt) else 0.15
    ratio = (sp - max(0, o['gap'] - 1.0)) / expect(text)
    tiny = sp < 1.6
    simmin = 0.3 if hot else 0.0 if tiny else 0.4 if sp < 3 else 0.5
    mosmin = 2.2 if hot else 0.0 if tiny else 2.4 if sp < 3 else 2.8
    lost = dropped(text, o.get('asr', '')) if w > 4 else 0
    ok = o['cer'] <= lim and lost < 8 and 0.45 <= ratio <= (3.0 if w <= 3 else 2.2) and o['gap'] <= 4.5 and o['sim'] >= simmin and o['mos'] >= mosmin and not o.get('capped')
    s = -6 * o['cer'] + 0.5 * o['mos'] + 2.0 * min(o['sim'], 0.8) + 0.03 * min(o['rng'], 12)
    s -= max(0, lost - 3) * 0.15 + max(0, ratio - 1.6) * 2 + max(0, 0.6 - ratio) * 4 + max(0, o['gap'] - 1.2) * 0.5 + (3 if o.get('capped') else 0)
    return round(s, 3), bool(ok)

def cast(work, only):
    C = json.load(open(os.path.join(HERE, 'cast.json'))); d = os.path.join(work, 'refs'); os.makedirs(d, exist_ok=True)
    srv = serve(work, {'id': 'm', 'family': 'qwen3_tts', 'path': os.environ['QWEN_GGUF'], 'task': 'vdes', 'mode': 'offline'})
    try:
        for v, c in C['voices'].items():
            out = f'{d}/{v}.wav'
            if (only and v not in only) or (not only and os.path.exists(out)): continue
            gen({'input': c['text'], 'instruct': c['instruct'], 'language': 'English', 'seed': c['seed'], 'max_tokens': 400}, out)
            o = judge.feats(judge.load(out)); a, sr = sf.read(out)
            a = a[max(0, int((o['t0'] - 0.1) * sr)):int((o['t1'] + 0.25) * sr)]
            a = a * min(4, 0.1 / (np.sqrt((a ** 2).mean()) + 1e-9)); a = a / max(1, np.abs(a).max() / 0.95)
            sf.write(out, a, sr, subtype='PCM_16'); print(v, o, flush=True)
    finally: srv.terminate()

def lines(work, only, part):
    C = json.load(open(os.path.join(HERE, 'cast.json')))['voices']; d = os.path.join(work, 'takes'); os.makedirs(d, exist_ok=True)
    L = [json.loads(l) for l in open(os.path.join(HERE, 'script.jsonl'))]
    k, n = map(int, part.split('/'))
    todo = sorted((p for l in L if not only or str(l['ch']) in only for p in l['parts']), key=lambda p: (p['voice'], p['id']))
    todo = [p for i, p in enumerate(todo) if (i // 12) % n == k and not os.path.exists(f"{d}/{p['id']}.json")]
    srv = serve(work, {'id': 'm', 'family': 'fish_drama3', 'path': os.environ['DRAMA_GGUF'], 'task': 'clon', 'mode': 'offline', 'session_options': SESSION})
    emb = {}
    try:
        for p in todo:
            ref = os.path.abspath(f"{work}/refs/{p['voice']}.wav"); text = strip(p['prompt'])
            if p['voice'] not in emb: emb[p['voice']] = judge.emb(judge.load(ref))
            mt = int(min(900, (expect(text) * 2.6 + 3) * 21.5)); best = None
            for i, opt in enumerate([{}, {'temperature': 0.8}, {'temperature': 0.7, 'top_p': 0.8}]):
                out = f'{work}/take-{PORT}-{i}.wav'
                try: gen({'input': p['prompt'], 'voice_ref': ref, 'reference_text': C[p['voice']]['text'], 'seed': p['seed'] + 4000 * i, 'options': {'max_tokens': mt, 'text_chunk_size': 600, **opt}}, out)
                except RuntimeError as e: print(p['id'], e, flush=True); continue
                o = judge.judge(out, [text], emb[p['voice']]); o['capped'] = o['dur'] * 21.5 > mt - 4
                o['score'], o['ok'] = score(o, text, p['prompt'])
                if not best or (o['ok'], o['score']) > (best[0]['ok'], best[0]['score']): best = (o, out)
                if o['ok']: break
            if not best: continue
            a, sr = sf.read(best[1], dtype='float32'); sf.write(f"{d}/{p['id']}.flac", a, sr)
            json.dump(best[0], open(f"{d}/{p['id']}.json", 'w'))
            print(p['id'], p['voice'], 'ok' if best[0]['ok'] else 'CHECK', best[0]['cer'], best[0]['sim'], flush=True)
    finally: srv.terminate()

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd', choices=['cast', 'lines']); ap.add_argument('work'); ap.add_argument('voices', nargs='*')
    ap.add_argument('--only', default=''); ap.add_argument('--part', default='0/1'); a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)
    if a.cmd == 'cast': cast(a.work, a.voices)
    else: lines(a.work, [c for c in a.only.split(',') if c], a.part)

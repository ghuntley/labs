# Precomputes lip sync and mood for every line a character speaks.
# Each shipped clip is force-aligned to its text (wav2vec2 CTC, torchaudio) and the aligned
# letters become a track of mouth shapes. Mood comes from the direction tags in the voice script.
#   node tests/neuromancer/voice/export.mjs > /tmp/cast/lines.json
#   python3 lips.py            (needs torch, torchaudio, cmudict, num2words, ffmpeg)
import os, sys, re, json, struct, subprocess, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import HERE, ASSETS, WORK, Pack

HZ = 25
# mouth shapes, in the order js/gfx/cast/face.js expects
VIS = ['rest', 'aa', 'ee', 'oh', 'oo', 'mm', 'ff', 'ss', 'ch', 'dd']
V = {v: i for i, v in enumerate(VIS)}
ARPA = {'AA': 'aa', 'AE': 'aa', 'AH': 'aa', 'AY': 'aa', 'AW': 'aa', 'EH': 'ee', 'EY': 'ee', 'IH': 'ee', 'IY': 'ee', 'Y': 'ee',
        'AO': 'oh', 'OW': 'oh', 'OY': 'oh', 'UH': 'oo', 'UW': 'oo', 'W': 'oo', 'ER': 'ch', 'R': 'ch',
        'M': 'mm', 'B': 'mm', 'P': 'mm', 'F': 'ff', 'V': 'ff', 'S': 'ss', 'Z': 'ss', 'SH': 'ch', 'ZH': 'ch', 'CH': 'ch', 'JH': 'ch',
        'T': 'dd', 'D': 'dd', 'N': 'dd', 'L': 'dd', 'K': 'dd', 'G': 'dd', 'NG': 'dd', 'TH': 'dd', 'DH': 'dd', 'HH': None}
LETTER = dict(a='aa', e='ee', i='ee', y='ee', o='oh', u='oo', w='oo', m='mm', b='mm', p='mm', f='ff', v='ff', s='ss', z='ss', c='ss', x='ss', j='ch', r='ch')

MOODS = ['neutral', 'warm', 'amused', 'angry', 'sad', 'afraid', 'surprised', 'cold', 'sly', 'urgent', 'tired', 'pain']
WORDS = {
    'pain': 'pain agony agony agonized wounded hurt groaning groan gasping choking dying agony strained through-teeth wincing',
    'angry': 'angry anger furious fury rage raging shouting shout shouts yelling snarling snarl snapping snaps barked barking outraged indignant exasperated irritated annoyed cranky scolding accusing resentful bitter hostile contempt contemptuous scornful defiant fierce fiery seething livid harsh cutting impatient venomous spitting',
    'afraid': 'afraid scared frightened terrified terror panic panicked panicking nervous anxious worried uneasy alarmed fearful fear desperate dread shaken trembling pleading begging horrified paranoid frantic',
    'surprised': 'surprised surprise startled astonished amazed amazed incredulous stunned shocked disbelief awestruck awe wonder wondering bewildered confused disoriented baffled taken-aback',
    'sad': 'sad sadness melancholy wistful mournful grieving grief sorrow sorrowful regret regretful aching longing hollow broken heartbroken lonely resigned defeated bleak despair forlorn somber sombre heavy',
    'amused': 'amused amusement laugh laughs laughing chuckle chuckling chuckle joking joke jokey playful playfully teasing wry gleeful delighted giddy cheerful cheerfully bubbly grin grinning smirking banter jovial booming hearty',
    'sly': 'sly smug gloating insinuating mocking mock sarcasm sarcastic sardonic conspiratorial oily silken silky seductive cunning scheming knowing cocky taunting needling coy mischievous theatrical unctuous',
    'warm': 'warm warmth gentle gently tender tenderly affectionate kind kindly reassuring fond fondly relieved hopeful encouraging friendly grateful sincere soothing loving',
    'cold': 'cold coldly icy flat flatly deadpan emotionless menacing menace lethal threatening threat grim hard steely imperious dismissive curt clipped merciless ruthless chilling',
    'urgent': 'urgent urgently pressing hurried hurry commanding order ordering demanding forceful intense insistent barking brisk warning tense rapid',
    'tired': 'tired weary wearily exhausted exhausted bored boredom sleepy drowsy drained sighs sigh sighing yawning languid listless',
}
LEX = {}
for m, ws in WORDS.items():
    for w in ws.split(): LEX.setdefault(w, m)

def mood(prompt):
    tags = ' '.join(re.findall(r'\[(.*?)\]', prompt)).lower()
    score = {}
    for i, w in enumerate(re.findall(r"[a-z]+", tags)):
        m = LEX.get(w) or LEX.get(re.sub(r'(ly|ing|ed|s)$', '', w)) or LEX.get(re.sub(r'ly$', '', w) + 'e')
        if m: score[m] = score.get(m, 0) + 1 / (1 + i * 0.15)
    if not score: return 0, 0
    m = max(score, key=score.get)
    return MOODS.index(m), min(3, 1 + int(score[m]))

def gesture(prompt):
    t = ' '.join(re.findall(r'\[(.*?)\]', prompt)).lower()
    for i, p in enumerate(['laugh|chuckl', 'shrug', 'whisper|hushed|murmur', 'shout|yell|bellow|roar']):
        if re.search(p, t): return i + 1
    return 0

def read_pack(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n])
    return {k: b[8 + n + o:8 + n + o + l] for k, (o, l, ms) in h.items()}
def pcm(b): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'quiet', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'], input=b, capture_output=True).stdout, np.float32).copy()

def words(text):
    from num2words import num2words
    text = re.sub(r'\[.*?\]', ' ', text).replace('’', "'").replace('—', ' ').replace('-', ' ')
    text = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group()[:6])) + ' ', text).replace('-', ' ')
    return [w for w in (re.sub(r"[^a-z']", '', w).strip("'") for w in text.lower().split()) if w]

_d = None
def phones(w):
    """One mouth shape per letter of the word."""
    global _d
    if _d is None:
        import cmudict; _d = cmudict.dict()
    p = _d.get(w)
    if not p:
        out = []
        for i, ch in enumerate(w):
            two = w[i:i + 2]
            out.append('ch' if two in ('sh', 'ch') else 'dd' if two == 'th' else 'oo' if two == 'oo' else LETTER.get(ch, 'dd'))
        return out
    ph = [ARPA.get(re.sub(r'\d', '', x), 'dd') for x in p[0]]
    ph = [x or (ph[i + 1] if i + 1 < len(ph) and ph[i + 1] else 'aa') for i, x in enumerate(ph)]
    # spread the phonemes over the letters, pinning lip closures to their letters where they line up
    n, m = len(w), len(ph)
    out = [ph[min(m - 1, int((i + 0.5) * m / n))] for i in range(n)]
    for i, ch in enumerate(w):
        if ch in 'mbp' and 'mm' in ph: out[i] = 'mm'
        elif ch in 'fv' and 'ff' in ph: out[i] = 'ff'
    return out

class Aligner:
    def __init__(s):
        import torch, torchaudio
        torch.set_num_threads(int(os.environ.get('TH', 4)))
        b = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H
        s.t, s.F, s.model = torch, torchaudio.functional, b.get_model().eval()
        s.lab = {c: i for i, c in enumerate(b.get_labels())}
    def __call__(s, a, ws):
        """-> [(start sec, end sec, word index, letter index)]"""
        toks, ref = [], []
        for wi, w in enumerate(ws):
            for ci, ch in enumerate(w.upper()):
                if ch in s.lab: toks.append(s.lab[ch]); ref.append((wi, ci))
            toks.append(s.lab['|']); ref.append(None)
        x = s.t.from_numpy(a / (np.abs(a).max() + 1e-6) * 0.8)[None]
        with s.t.inference_mode():
            em, _ = s.model(x); em = s.t.log_softmax(em, -1)
        if em.shape[1] < len(toks) * 1.2: return []
        al, sc = s.F.forced_align(em, s.t.tensor([toks], dtype=s.t.int32), blank=0)
        spans = s.F.merge_tokens(al[0], sc[0].exp()); r = len(a) / 16000 / em.shape[1]
        return [(sp.start * r, sp.end * r, *ref[i]) for i, sp in enumerate(spans) if ref[i]]

def envelope(a):
    n = 16000 // HZ; k = len(a) // n + 1; x = np.pad(a, (0, k * n - len(a))).reshape(k, n)
    e = np.sqrt((x ** 2).mean(1)); top = np.percentile(e, 95) + 1e-6
    return np.clip(e / top, 0, 1.2)

def track(al, a, ws, spans):
    """Per frame: mouth shape in the high nibble, openness in the low."""
    env = envelope(a); n = len(env); vis = np.zeros(n, int)
    al_ = al(a, ws) if ws else []
    P = [phones(w) for w in ws]
    own = np.ones(n, bool) if all(spans) else np.zeros(n, bool)
    vowel = lambda v: 1 <= v <= 4
    for i, (t0, t1, wi, ci) in enumerate(al_):
        nxt = al_[i + 1] if i + 1 < len(al_) else None
        end = nxt[0] if nxt and (nxt[2] == wi or nxt[0] - t1 < 0.15) else t1 + 0.08
        if not spans[wi]: continue
        f0, f1 = int(t0 * HZ), min(n, max(int(t0 * HZ) + 1, int(round(end * HZ))))
        own[max(0, f0 - 3):f1 + 5] = True
        v = V[P[wi][ci]]; nv = V[P[nxt[2]][nxt[3]]] if nxt and nxt[2] == wi else 0
        for f in range(f0, f1):
            w = v
            if not vowel(v) and f - f0 >= 2: w = nv if vowel(nv) else (vis[f0 - 1] if f0 and vowel(vis[f0 - 1]) else v)   # consonants are brief
            if vis[f] in (V['mm'], V['ff']) and f1 - f0 > 1: continue   # keep brief closures
            vis[f] = w
    # voiced sound the alignment missed, laughter for one
    miss = own & (vis == 0) & (env > 0.35)
    vis[miss] = V['aa']
    op = np.clip(env * 1.1, 0, 1)
    op = np.convolve(op, [0.25, 0.5, 0.25], 'same')
    q = np.round(op * 15).astype(int)
    q[(vis == 0)] = 0
    return ((vis << 4) | q).astype(np.uint8)

def main():
    lines = {l['key']: l for l in json.load(open(f'{WORK}/lines.json'))}
    script = [json.loads(l) for l in open(os.path.join(HERE, '../../voice/script.jsonl'))]
    cache = f'{WORK}/lips'; os.makedirs(cache, exist_ok=True)
    packs, al = {}, None; meta, blob = {}, bytearray(); stats = {}
    only = int(os.environ.get('ONLY', 0))
    for row in script:
        k = row['key']; l = lines.get(k)
        if not l or not l.get('who') or l.get('run'): continue
        parts = row['parts']; own = [p for p in parts if p['voice'] != 'narr'] or parts
        prompt = ' '.join(p['prompt'] for p in own)
        cf = f'{cache}/{k}.npy'
        if not os.path.exists(cf):
            ch = row['ch']
            if ch not in packs: packs = {ch: read_pack(f'{ASSETS}/voice/{ch:02d}.bin')}
            if k not in packs[ch]: continue
            al = al or Aligner(); a = pcm(packs[ch][k])
            ws, sp = [], []
            for p in parts:
                w = words(p['prompt']); ws += w; sp += [p in own] * len(w)
            try: t = track(al, a, ws, sp)
            except Exception as e: print('FAIL', k, e); t = np.zeros(0, np.uint8)
            np.save(cf, t); print(k, l['who'], len(t), flush=True)
            only -= 1
            if only == 0: break
        t = np.load(cf); m, s = mood(prompt); stats[MOODS[m]] = stats.get(MOODS[m], 0) + 1
        meta[k] = [len(blob), len(t), m, s, gesture(prompt)]; blob += t.tobytes()
    pk = Pack(); r = pk.add(np.frombuffer(bytes(blob), np.uint8))
    print(stats); print(len(meta), 'lines', pk.save(f'{ASSETS}/cast/lips.bin', dict(hz=HZ, vis=VIS, moods=MOODS, d=r, l=meta)) // 1024, 'K')

if __name__ == '__main__': main()

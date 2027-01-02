"""Hears the manner of a voice: qualities such as warmth, roughness, authority and
expressiveness, and how genuine the delivery sounds. LAION VoiceCLAP-commercial audio
tower with its attribute, genuineness and VoiceNet heads (CC BY 4.0). Used only to cast."""
import glob, json, math, os, struct
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F

EV = os.environ.get('STUDIO', '/tmp/dr') + '/ev'
WINDOW = int(os.environ.get('WINDOW', 12)) * 100  # mel frames; a shorter window is cheaper and nearly as faithful
_net = None


def _safetensors(path, keep):
    with open(path, 'rb') as f:
        n = struct.unpack('<Q', f.read(8))[0]; head = json.loads(f.read(n)); base = 8 + n
    mm = np.memmap(path, np.uint8, 'r'); out = {}
    for k, v in head.items():
        if k == '__metadata__' or not k.startswith(keep): continue
        a, b = v['data_offsets']; assert v['dtype'] == 'F32', v['dtype']
        out[k] = torch.from_numpy(np.array(mm[base + a:base + b]).view(np.float32).reshape(v['shape']))
    return out


class Attn(nn.Module):
    def __init__(s, d):
        super().__init__(); s.query, s.key, s.value, s.out = nn.Linear(d, d), nn.Linear(d, d, bias=False), nn.Linear(d, d), nn.Linear(d, d)
    def forward(s, x):
        b, t, d = x.shape; h = lambda y: y.view(b, t, 12, d // 12).transpose(1, 2)
        return s.out(F.scaled_dot_product_attention(h(s.query(x)), h(s.key(x)), h(s.value(x))).transpose(1, 2).reshape(b, t, d))


class Block(nn.Module):
    def __init__(s, d):
        super().__init__(); s.attn, s.attn_ln, s.mlp, s.mlp_ln = Attn(d), nn.LayerNorm(d), nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d)), nn.LayerNorm(d)
    def forward(s, x):
        x = x + s.attn(s.attn_ln(x)); return x + s.mlp(s.mlp_ln(x))


class Tower(nn.Module):
    def __init__(s, d=768):
        super().__init__(); s.conv1, s.conv2 = nn.Conv1d(80, d, 3, padding=1), nn.Conv1d(d, d, 3, stride=2, padding=1)
        s.register_buffer('positional_embedding', torch.zeros(1500, d)); s.blocks = nn.ModuleList(Block(d) for _ in range(12))
        s.ln_post, s.proj = nn.LayerNorm(d), nn.Linear(d, d)
    def forward(s, mel):
        x = F.gelu(s.conv2(F.gelu(s.conv1(mel)))).transpose(1, 2); x = x + s.positional_embedding[:x.shape[1]]
        for b in s.blocks: x = b(x)
        return s.proj(s.ln_post(F.avg_pool1d(x.transpose(1, 2), 2).transpose(1, 2))).mean(1)


class Head(nn.Module):
    def __init__(s, sd):
        super().__init__(); h, d = sd['f1.weight'].shape; s.f1 = nn.Linear(d, h); s.deep = 'f3.weight' in sd
        if s.deep:
            h2 = sd['f2.weight'].shape[0]; s.ln, s.f2, s.f3 = nn.LayerNorm(h), nn.Linear(h, h2), nn.Linear(h2, 1)
        else: s.f2 = nn.Linear(h, 1)
        s.load_state_dict(sd)
    def forward(s, x):
        return s.f3(F.gelu(s.f2(F.gelu(s.ln(s.f1(x)))))) if s.deep else s.f2(F.gelu(s.f1(x)))


class Net(nn.Module):
    def __init__(s):
        super().__init__()
        w = _safetensors(EV + '/vclap/model.safetensors', ('audio_', 'mel_filters'))
        s.audio_encoder = Tower(); s.audio_proj = nn.Sequential(nn.Linear(768, 768), nn.GELU(), nn.Linear(768, 768))
        s.register_buffer('mel_filters', torch.zeros(80, 201)); s.load_state_dict(w)
        b = torch.load(EV + '/heads/heads.pt', map_location='cpu', weights_only=False)
        s.mu, s.sd = b['emb_mu'].float(), b['emb_sd'].float(); s.names = sorted(b['heads']); s.heads = [Head(b['heads'][n]) for n in s.names]
        g = torch.load(EV + '/gen/genuineness_head.pt', map_location='cpu', weights_only=False)
        s.gmu, s.gsd = (torch.from_numpy(np.asarray(g[k], np.float32).reshape(1, -1)) for k in ('mu', 'sd')); s.gen = Head(g['state_dict'])
        T = lambda a: torch.from_numpy(np.asarray(a, np.float32).reshape(1, -1))
        s.more = []
        for p in sorted(glob.glob(EV + '/vnet/regression/*.pt')):
            c = torch.load(p, map_location='cpu', weights_only=False)
            s.more.append((os.path.basename(p)[:-3], T(c['mu']), T(c['sd']), Head(c['state_dict']).eval()))
        s.eval()

    @torch.inference_mode()
    def forward(s, x):
        x = torch.as_tensor(np.asarray(x[:480000], np.float32))[None]
        if x.shape[1] < 32000: x = F.pad(x, (0, 2400)).repeat(1, 32000 // (x.shape[1] + 2400) + 1)[:, :32000]
        n = min(3000, max(WINDOW, (x.shape[1] // 160 + 100) // 4 * 4))
        x = F.pad(x, (0, 480000 - x.shape[1]))
        p = torch.stft(x, 400, 160, window=torch.hann_window(400), return_complex=True)[..., :-1].abs() ** 2
        m = torch.clamp(s.mel_filters @ p, min=1e-10).log10(); m = (torch.maximum(m, m.amax((-2, -1), keepdim=True) - 8) + 4) / 4
        with torch.autocast('cpu', dtype=torch.bfloat16): h = s.audio_encoder(m[..., :n])
        e = F.normalize(s.audio_proj(h.float()), dim=-1); z = (e - s.mu) / s.sd
        o = {n: round(float(h(z)), 2) for n, h in zip(s.names, s.heads)}
        o['genuine'] = round(min(6.0, max(0.0, float(s.gen((e - s.gmu) / s.gsd)))), 2)
        o.update({n: round(float(h((e - mu) / sd)), 2) for n, mu, sd, h in s.more})
        return o




def manner(x):
    global _net
    if _net is None:
        torch.set_num_threads(int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4))); _net = Net()
    return _net(x)

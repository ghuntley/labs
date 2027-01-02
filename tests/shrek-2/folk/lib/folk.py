"""Shared bases and interchangeable parts for the supporting cast.

A Base is one body, skeleton and cranium. Heads, hair, hats and outfits built on it are separate
parts that the runtime combines per figure (games/shrek-2/folk/recipes.js)."""
import os, sys, json, math, glob, copy, time
import numpy as np
from costume import *
import hairdos as hd
from hairdos import Wig, Sculpt, sdir, sang, soft_line, proxy, swath, coil, tail, tie
from hair import hairline, lock, braid, curl, groom_merge, Scalp, over, hang, clear, smooth_path, hair_mat, path_t
from styles import scalp_of, A_, bun, roll, hair_do
from people import NECK_HINT

# Reference colours that dyeable parts are baked in.
SKIN = '#c89478'
HAIR, HAIR2 = '#6a4a30', '#8a6644'
# Neutral-ish mid tones for dyeable cloth; any mid-value colour works with luminance dyeing.
DA, DB, DC, DD = '#8a6a5a', '#a89a80', '#5a5a6a', '#7a8a6a'

TOPO = dict(c_ew=10, c_side=10, r_top=8, r_nk=4, r_ch=6, r_mid=10, c_m=12, r_m=8, r_e=8)
LODS = ((0.5, 0.02), (0.2, 0.08))
PARTDIR = os.path.join(WORK, 'parts'); os.makedirs(PARTDIR, exist_ok=True)
ONLY = [s for s in os.environ.get('FOLK_ONLY', '').split(',') if s]


def hx(c): return '#%02x%02x%02x' % tuple(int(round(x * 255)) for x in np.clip(rgb(c), 0, 1))
def r4(v): return [round(float(x), 4) for x in v]


# ------------------------------------------------------------------ dyeable materials
def dy(slot, ref=None, slot2=None, ref2=None):
    kw = {}
    if slot: kw['dye'] = (slot, ref) if ref else slot
    if slot2: kw['dye2'] = (slot2, ref2)
    return kw


def GB(c, col, slot='a', cls='cloth', b=None, **kw):
    """Garment fabric in dye slot `slot`; b=(slot, ref) names the second slot used by d=2 paints."""
    return garb(c, col, cls, **kw, **dy(slot, None, *(b or ())))


def FB(col, slot='a', cls='cloth', b=None, **kw):
    """Plain fabric in a dye slot."""
    return fabric(col, cls, **kw, **dy(slot, None, *(b or ())))


def SK(col, slot='a', cls='cloth', b=None, **kw):
    """Skirt and cape fabric in a dye slot."""
    return drape_mat(col, cls, **kw, **dy(slot, None, *(b or ())))


def hose(col, slot='c', cls='cloth', extra=(), **kw):
    return FB(col, slot, cls, extra=[folds(0.002, 55, (0, 1, 0.3), 3, 3, 0.08), *extra], **kw)


def all_(col, dm=2, **kw): return where(lambda t: np.ones(t.n), col, dm=dm, **kw)


def hairmat(col=HAIR, col2=None, slot='hair', **kw):
    col2 = col2 if col2 is not None else (HAIR2 if col == HAIR else np.clip(rgb(col) * 1.3 + 0.03, 0, 1))
    kw.setdefault('dens', 0.8)
    return hd.wig_mat(col, col2, **kw, **(dy(slot, col) if slot else {}))


# ------------------------------------------------------------------ base
class Base(Char):
    """A Char whose head is only the reference for the cranium and neck."""

    def __init__(self, name, body, head, fem=False, skin=SKIN, yoke=(0.78, 0.0, 0.85), hand_tris=420, res=0.6, topo=None, **kw):
        self.fem, self.res = fem, res
        self.head0 = dict(head)
        self.H0 = D(HEAD2, head); self.topo = D(TOPO, topo)
        p = D(BODY, body); b = make_body(p)
        k = p['head'] / (self.H0['crown'] - self.H0['chin']); oy = b.top - self.H0['crown'] * k
        ny = b.sy + p['slope'] + 0.03 * b.H / 1.8
        self.necky = float(min(self.H0['chin'] - 0.03, max((ny - oy) / k, self.H0['chin'] - 0.12)))
        self.ring = None
        hk = D(dict(tris=hand_tris, nails=False), kw.pop('hand_kw', None))
        Char.__init__(self, name, p, lambda sk, o, k: self._face(self.head0, sk, o, k, dict(ears=0, brows=dict(w=0.003))), (self.H0['chin'], self.H0['crown']),
                      mesh=kw.pop('mesh', 3500), hand_kw=hk, skin=skin, **kw)
        self.ring = self.fp.h.m.v[self.fp.h.bottom].copy()
        self.ref = self.fp; self.heads = {'': self.fp}
        self.dyeable = skin == SKIN
        self.skinmat, self.handmat = self.skin_mats(skin)
        b = self.b; kk = b.H / 1.8
        self.yoke_at = (b.Y(yoke[0]), b.sy - 0.05 * kk - yoke[1], b.Y(yoke[2])) if yoke else None
        self.n0 = len(self.sk.names); self.sock0 = copy.deepcopy(self.sk.sockets); self.pos0 = {n: self.sk.pos[n].copy() for n in self.sk.names}
        self.packs = {}; self.cur = name; self.built = {}
        self.occ = [to_world(self.fp, Mesh(self.fp.outer.v, self.fp.outer.f, self.fp.outer.n))]
        self.down = self.meta['body']['armDown']

    def skin_mats(self, col, dyed=None):
        dyed = self.dyeable if dyed is None else dyed; c = rgb(col); kw = dy('skin', col) if dyed else {}
        sm = M('skin', col, 0.5, [vary(0.03, 10, c * A(1.0, 0.93, 0.92), 0.25)], p1=0.12, keepdye=True, dens=0.7, **kw)
        hm = M('skin', col, 0.5, [lambda t: (t.mul(1 + 0.04 * t.noise(60, 2)), t.mix(c * A(1.0, 0.85, 0.82), t['knuck'] * 0.4), t.mix(np.clip(c * 1.08, 0, 1), t['palm'] * 0.4))], p1=0.3, keepdye=True, dens=0.7, **kw)
        return sm, hm

    def _face(self, spec, sk, o, k, opt):
        p = D(D(self.head0, spec), {}); p['topo'] = D(self.topo, spec.get('topo'))
        opt = dict(opt); col = opt.pop('col', SKIN); dyed = opt.pop('dyed', col == SKIN); fem = opt.pop('fem', self.fem)
        hcol = opt.pop('hair', HAIR); hslot = opt.pop('hslot', 'hair' if hcol == HAIR else None)
        line = opt.pop('line', 'auto')
        if isinstance(line, str): line = soft_line(40, 33, 10, -40) if fem else hairline(front=41, temple=37, side=10, back=-40, burn=8)
        skin = dict(opt.pop('skin', {}))
        mkw = {}
        if dyed: mkw['dye'] = ('skin', col)
        if hslot: mkw['dye2'] = (hslot, hcol); skin['browdye'] = (hslot, hcol)
        skin['mkw'] = mkw; skin.setdefault('socketA', 0.14); skin.setdefault('linerA', 0.8 if fem else 0.4); skin.setdefault('lidA', 0.35 if fem else 0.2); skin.setdefault('uvk', 1.5 * k); skin.setdefault('mag', 2.6)
        if fem and dyed: skin.setdefault('lip', hx(lerp(rgb(col), rgb('#b04048'), 0.45))); skin.setdefault('lipA', 0.7)
        if 'stubble' in skin and skin['stubble'] is True: skin['stubble'] = hcol
        brows = D(dict(col=hcol), opt.pop('brows', None))
        NECK_HINT.clear(); NECK_HINT['necky'] = self.necky
        if self.ring is not None:
            ring = self.ring
            def post(h, m):
                ids = h.bottom
                if len(ids) != len(ring): return
                d = ring - m.v[ids]
                # carry the correction up the neck
                g = h.remap[h.grid_idx]
                for j in range(1, 4):
                    row = g[j]; ok = row >= 0; m.v[row[ok]] += d[ok] * (1 - j / 4) ** 1.5
                m.v[ids] = ring
            NECK_HINT['post'] = post
        try:
            fp = human(p, sk, o, k, col, fem, skin=skin, brows=brows, hairline_=(line, hcol) if line is not None else None, res=opt.pop('res', self.res), **opt)
        finally: NECK_HINT.clear()
        fp.hcol, fp.hslot, fp.col = hcol, hslot, col
        return fp

    # ---- packs
    def pack(self, name, size=1024, ssize=None):
        self.cur = name; self.packs[name] = dict(size=size, ssize=ssize or max(256, size // 2), parts=[])
        return self

    def want(self, name): return not ONLY or any(name == s or (s.endswith('*') and name.startswith(s[:-1])) for s in ONLY)

    def _begin(self, name):
        self._restore()
        return Look(f'{self.name}:{name}', self.sk, self.b.H, {})

    def _restore(self):
        sk = self.sk
        for n in sk.names[self.n0:]: del sk.idx[n]; del sk.pos[n]; del sk.parent[n]; sk.helpers.pop(n, None)
        sk.names = sk.names[:self.n0]; sk.sockets = copy.deepcopy(self.sock0)
        for n, p in self.pos0.items(): sk.pos[n] = p.copy()
        self.fp = self.ref

    def _end(self, name, lk, meta, occ=(), ao=True, lods=LODS, body=True, **ex):
        sk = self.sk
        if body:
            for m in lk.meshes(): apply_helpers(self.b, m)
            dn = self.down * 0.8
            rebind(sk, [m for g, m, mo in lk.items if not mo], {'upperarm_l': (0, 0, -dn), 'upperarm_r': (0, 0, dn)}, shoulder_region(self.b), it=6, amount=0.8)
        if ao: lk.ao(extra=list(occ), rays=14)
        # unique helper names per part
        ren = {n: f'{name}.{n}' for n in sk.names[self.n0:]}
        snap = copy.copy(sk); snap.names = [ren.get(n, n) for n in sk.names]
        if ren:
            meta['bones'] = [[ren[n], ren.get(sk.parent[n], sk.parent[n]), *r4(sk.pos[n])] for n in ren]
            meta['helpers'] = {ren[n]: sk.helpers[n] for n in ren}
        so = {k: v for k, v in sk.sockets.items() if self.sock0.get(k) != v}
        if so: meta['sockets'] = so
        st = {n: r4(sk.pos[n]) for n in self.pos0 if np.abs(sk.pos[n] - self.pos0[n]).max() > 1e-4}
        if st: meta['set'] = st
        if lk.meta.get('colliders'): meta['colliders'] = lk.meta['colliders']
        meta.update({k: v for k, v in lk.meta.items() if k not in ('parts', 'colliders')})
        groups = []
        for g, _, _ in lk.items:
            if g not in groups: groups.append(g)
        main = [g for g in groups if g in ('body', 'face')]
        out = []
        if main: out.append((name, 'face' if 'face' in groups else 'body', [(m, mo) for g, m, mo in lk.items if g in main], {**getattr(lk, 'face_ex', {}).get('face', {}), **ex, 'lods': lods}))
        for g in groups:
            if g in main: continue
            kind, _, tag = g.partition(':'); e = {**getattr(lk, 'gex', {}).get(g, {}), **getattr(lk, 'ex', {}).get(g, {})}
            if kind == 'groom': e.setdefault('lods', ()); e.setdefault('maxLod', 1)
            e.setdefault('lods', lods)
            if tag: e['group'] = tag
            it = [(m, mo) for gg, m, mo in lk.items if gg == g]
            if kind == 'groom':
                for m, _ in it: m.meta['notex'] = True
                if ex.get('eyes') and any(mo for _, mo in it): e['eyes'] = ex['eyes']
            if tag.endswith('cards'): e['lods'] = (); e.setdefault('maxLod', 1)
            if kind in ('glass', 'wing'):
                for m, _ in it: m.meta['notex'] = True; m.a.setdefault('kuv', m.a.get('uv'))
            pn = f'{name}_{g.replace(":", "_")}' if main or out else name
            out.append((pn, kind, it, e))
            if pn != name: meta.setdefault('more', []).append(f'{self.cur}/{pn}')
        self.packs[self.cur]['parts'].append((name, out, snap, meta))
        self.built[name] = [m for g, m, _ in lk.items if not m.meta.get('noocc')]
        print(f'  {self.cur}/{name}: {lk.tris()} tris', flush=True)
        self._restore()
        return f'{self.cur}/{name}'

    # ---- parts
    def common(self, yoke=True, hands=True):
        """Shared neck skin and hands."""
        if yoke and self.yoke_at and self.want('yoke'):
            lk = self._begin('yoke'); m = self.yoke(self.yoke_at, rows=6)
            if self.fem:
                # tuck the lower skin inside bodices
                s = sstep(self.b.Y(0.80), self.b.Y(0.72), m.v[:, 1]) * (m.v[:, 2] > 0); m.v = m.v - m.n * (0.012 * s)[:, None]
            lk.add(m, self.skinmat, name='yoke'); self._end('yoke', lk, {}, self.occ)
        if hands and self.want('hands'):
            lk = self._begin('hands'); lk.add(self.hand.copy(), self.handmat, sym=True, name='hand'); self._end('hands', lk, {})

    def head(self, name, spec=None, eyes=None, extra=None, face=None, meta=None, **opt):
        """An interchangeable head. extra(fp, o) may add facial hair, glasses and the like."""
        if not self.want(name): return
        lk = self._begin(name)
        fp = self._face(spec or {}, self.sk, self.o, self.k, opt); fp.place(); self.fp = fp; self.heads[name] = fp
        o = Outfit(self, lk); o.fp = fp
        if extra: extra(fp, o)
        nw = neck_w(self.ref)
        for m, mo in fp.finish(nw): lk.items.append(('face', m, mo))
        E = D(dict(size=0.6, pupil=0.30, sclera='#dcd2c6', iris='#5a3a20'), eyes)
        md = dict(eyes=fp.eye_def(**E), jawRad=round(math.radians(fp.h.J.get('open', 16)), 3)); md.update(meta or {})
        if face: md['face'] = dict(rest=face)
        self.sk.sock('mouth', 'head', fp.W(fp.h.mouth_c))
        guard = [dict(c=g['c'], r=round(g['r'], 5)) for g in fp.eye_guard()]
        return self._end(name, lk, md, body=False, eyes=guard, lods=((0.5, 0.02), (0.22, 0.08)))

    def part(self, name, fn, on='', occ=(), meta=None, ao=True, body=True, lods=LODS, **ex):
        """Any other piece. fn(o) fills the Outfit; `on` names the head it is fitted to."""
        if not self.want(name): return
        lk = self._begin(name); self.fp = self.heads.get(on, self.ref)
        o = Outfit(self, lk); o.fp = self.fp; o.pname = name
        r = fn(o); r = r if isinstance(r, dict) else {}
        md = dict(meta or {}); md.update(r)
        extra = list(self.occ) + [m for n in occ for m in self.built.get(n, [])]
        return self._end(name, lk, md, extra, ao=ao, body=body, lods=lods, **ex)

    def wear(self, name, fn, **kw):
        """A head-worn piece (hair, hat)."""
        kw.setdefault('body', False); return self.part(name, fn, **kw)

    # ---- output
    def emit(self, q=80, **opt):
        self._restore()
        ex = self.sk.export()
        base = dict(height=self.b.H, bones=ex['bones'], helpers=ex['helpers'], sockets=ex['sockets'], body=self.meta['body'], **getattr(self, 'base_ex', {}))
        if PREVIEW: return
        json.dump(base, open(os.path.join(PARTDIR, f'base.{self.name}.json'), 'w'))
        for pk, P in self.packs.items():
            if not P['parts']: continue
            t = time.time(); K_ = Pack(pk, P['size'], P['ssize']); man = {}; K_.opt = opt
            for name, out, snap, meta in P['parts']:
                for pn, kind, it, e in out:
                    e = dict(e); K_.part(pn, [m for m, _ in it], snap, kind, [mo for _, mo in it], lods=e.pop('lods'), **e)
                man[f'{pk}/{name}'] = meta
            K_.build(q, debug=bool(os.environ.get('CAST_DEBUG')))
            json.dump(man, open(os.path.join(PARTDIR, f'pack.{pk}.json'), 'w'))
            sz = sum(os.path.getsize(f) for f in glob.glob(os.path.join(OUT, pk + '.*')) + glob.glob(os.path.join(OUT, pk + '_?.webp')))
            print(f'{pk}: {sz // 1024} KB in {time.time() - t:.0f}s', flush=True)


def read_manifest(path):
    out = {'BASES': {}, 'PARTS': {}}; cur = None
    if os.path.exists(path):
        for ln in open(path):
            ln = ln.strip()
            if ln.startswith('export const '): cur = ln.split()[2]; continue
            if cur and ln.startswith('"'):
                k, v = ln.rstrip(',').split('":', 1); out[cur][k[1:]] = json.loads(v)
    return out


def write_manifest():
    path = os.path.join(GAME, 'folk/looks.js'); M_ = read_manifest(path)
    for f in sorted(glob.glob(os.path.join(PARTDIR, '*.json'))):
        kind, name = os.path.basename(f)[:-5].split('.', 1); d = json.load(open(f))
        if kind == 'base': M_['BASES'][name] = d
        else:
            M_['PARTS'] = {k: v for k, v in M_['PARTS'].items() if k.split('/')[0] != name}; M_['PARTS'].update(d)
    M_['PARTS'] = {k: v for k, v in M_['PARTS'].items() if os.path.exists(os.path.join(OUT, k.split('/')[0] + '.glb'))}
    live = {k.split('/')[0] for k in M_['PARTS']}
    M_['BASES'] = {k: v for k, v in M_['BASES'].items() if v.get('pack', None) in live or 'pack' not in v}
    js = '// Generated by tests/shrek-2/folk/build.py. Shared skeletons and the metadata of every part.\n'
    for k in ('BASES', 'PARTS'):
        js += f'export const {k} = {{\n' + ''.join(f'{json.dumps(n)}:{json.dumps(v, separators=(",", ":"))},\n' for n, v in sorted(M_[k].items())) + '};\n'
    open(path, 'w').write(js)

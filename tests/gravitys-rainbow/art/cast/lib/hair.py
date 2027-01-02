"""Hair as strand cards: centre lines that js/cast/bind.js expands into ribbons."""
import numpy as np
class HairMesh:
    """Cards are kept as centre lines; js/cast/bind.js expands them into ribbons."""
    def __init__(self): self.cards = []; self.shells = []; self.lods = None; self.scalp = None

    def add(self, path, width, nrm, tile='mid', rnd=0.0, tint=0.0, fade=0.0, cols=2, bend=0.0, along0=0.0, layer=0):
        """path [K,3], width scalar or [K], nrm [K,3] outward. fade: how transparent the root is."""
        K = len(path); f = lambda v: np.broadcast_to(np.asarray(v, float), (K,)).copy()
        self.cards.append(dict(p=np.asarray(path, float), w=f(width), n=np.asarray(nrm, float), tile=tile, rnd=float(rnd), t=f(tint), fade=float(fade),
                               cols=cols, bend=bend, a0=along0, layer=layer))

    def shell(self, V, T, UV, tan, nrm, along=0.1, alpha=1.0, tint=0.0):
        m = len(V); b = lambda v: np.broadcast_to(v, (m,))
        self.shells.append((V, T, UV, tan, nrm, np.stack([b(along), np.full(m, 0.3), b(tint), b(alpha)], 1)))

    def done(self):
        import types
        sh = None
        if self.shells:
            off = np.cumsum([0] + [len(s[0]) for s in self.shells])
            sh = tuple(np.concatenate([s[i] + (off[j] if i == 1 else 0) for j, s in enumerate(self.shells)]) for i in range(6))
        return types.SimpleNamespace(cards=self.cards, shells=sh, lods=self.lods, scalp=self.scalp)



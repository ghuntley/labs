"""The adult leads who get a head of their own. Only adults belong here: children, youths and anyone of
unclear age keep the parametric faces of the kit."""
import numpy as np

# Swatches of core/looks.js
SKIN = dict(alethi='#b88a6c', tan='#a87a5c', fair='#d6aa90', pale='#e0b6a0', dark='#744e38', deep='#62402e', brown='#8e6248', herdaz='#a67658')


def _lin(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def albedo(swatch):
    """The mean skin colour the body shader gives a swatch (skinTint in js/cast.js), so head and hands agree."""
    c = _lin(SKIN.get(swatch, swatch)); l = c @ [0.2126, 0.7152, 0.0722]
    a = c * 1.16 / (1 + 0.4 * l) / _lin('#e0b090') * _lin('#cc9f8b') * 1.05 * 0.97
    s = np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)
    return '#' + ''.join(f'{int(round(v * 255)):02x}' for v in s)


# tone: mean albedo of plain skin. age: 0..1 lines borrowed from the donor. bald: the portrait shows a bare scalp.
# keep: share of the scalp's own hair left in the albedo. relief, pores: strength. gain: how far the shape stands from the mean.
def who(skin='alethi', age=0.1, fem=False, **k): return dict(tone=albedo(skin), age=age, fem=fem, body='f' if fem else 'm', **k)


CAST = {
    'kaladin': who('alethi', 0.1, marks='skin_k'),
    'dalinar': who('alethi', 0.6, tuck=0.4),
    'jasnah':  who('alethi', 0.1, True, socket=0.2),
}

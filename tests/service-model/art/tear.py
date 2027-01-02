"""Where Inspector Birdbot's rubber skin is torn: his left cheek, jaw and neck."""
import numpy as np


def centre(y):
    """The line of the gash, from the cheekbone down the side of the neck."""
    return .088 - .062 * np.clip((1.665 - y) / .14, 0, 1)


def tear(p):
    """Signed depth inside the tear, in metres; positive means skin is missing."""
    p = np.asarray(p, float)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    t = np.clip((1.668 - y) / .15, 0, 1)
    w = .004 + .026 * np.sin(np.pi * np.clip(t * 1.1 + .04, 0, 1)) ** .7
    side = np.sign(z - centre(y))
    rag = .0045 * np.sin(y * 150 + side * 2) + .0025 * np.sin(y * 330 + side * 5 + 1) + .0012 * np.sin(y * 800 + side)
    d = w + rag * np.clip(w / .02, 0, 1) - np.abs(z - centre(y))
    d = np.minimum(d, np.minimum(1.668 - y, y - 1.525))
    return np.minimum(d, x - .02)

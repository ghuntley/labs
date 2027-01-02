"""Offline lighting for book-kit: describe a scene, preview it, bake it into a set.

    import light
    from light import shapes
    s = light.Scene('room', indoor=True, bounds=[-3, 0, -3, 3, 3, 3])
    ...
    s.bake('out/')
"""
from . import util  # noqa: F401  (puts py/ on the path)
from .scene import Scene  # noqa: F401
from .util import xform, kelvin, color  # noqa: F401




def bake(scene, out, quality=None, variants=None, **settings):
    """Bake a Scene, a scene folder or a capture .bin into <out>/<id>/."""
    from .pipeline import bake as run
    return run(scene, out, quality, variants, **settings)


def preview(scene, out, **kw):
    from .pipeline import preview as run
    return run(scene, out, **kw)


def __getattr__(name):
    if name == 'Tracer':
        from .tracer import Tracer
        return Tracer
    if name in ('shapes', 'presets', 'tracer', 'sky', 'sources'):
        import importlib
        return importlib.import_module('.' + name, __name__)
    raise AttributeError(name)

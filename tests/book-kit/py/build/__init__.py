"""build: architecture generators, props and set dressing. See runtime/build/README.md."""
import importlib
__all__ = ['Scene', 'arch', 'dress', 'props', 'mat', 'geo', 'model', 'bake']
def __getattr__(n):
    if n == 'Scene': return importlib.import_module('.scene', __name__).Scene
    if n in __all__: return importlib.import_module('.' + n, __name__)
    raise AttributeError(n)

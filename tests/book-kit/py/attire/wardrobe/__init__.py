"""Wardrobe registry. Each module registers items and outfits on import."""
from .common import ITEMS, OUTFITS
from . import modern  # noqa: F401
from . import monastic  # noqa: F401

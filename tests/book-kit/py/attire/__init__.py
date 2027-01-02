"""Offline side of attire. cast calls dress(body, recipe, out_dir)."""


def dress(body, recipe, out_dir, name='look', quality='hero'):
    """Prepares the clothing of one figure. See look.py."""
    from .look import dress as _dress
    return _dress(body, recipe, out_dir, name, quality)

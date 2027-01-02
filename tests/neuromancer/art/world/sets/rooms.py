# Hotel suites, the loft in the Sprawl and Metro Holografix.
from tk import *
import sprawlsuites, sprawlloft


@world('suite')
def suite(s): sprawlsuites.build(s)


@world('loft')
def loft(s): sprawlloft.loft(s)


@world('finn', share={'construct': ''})
def finn(s): sprawlloft.finn(s)

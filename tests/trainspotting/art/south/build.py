"""Jobs registered by the t_*.py modules."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
JOBS = {}
def job(f): JOBS[f.__name__] = f; return f

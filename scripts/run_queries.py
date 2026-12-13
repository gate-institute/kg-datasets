"""Run the competency queries in queries/*.rq on kgdse.ttl and print the row count and first rows of each.

Usage: python scripts/run_queries.py [path/to/kgdse.ttl]
"""
import glob
import os
import sys

from rdflib import Graph

TOP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TTL = sys.argv[1] if len(sys.argv) > 1 else os.path.join(TOP, 'kgdse.ttl')
g = Graph().parse(TTL, format='turtle')
for path in sorted(glob.glob(os.path.join(TOP, 'queries', 'cq*.rq'))):
    rows = list(g.query(open(path, encoding='utf-8').read()))
    print(f'== {os.path.basename(path)}: {len(rows)} rows')
    for row in rows[:5]:
        print('   ' + ' | '.join('' if v is None else str(v)[:60] for v in row))

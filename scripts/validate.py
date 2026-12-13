"""Validate kgdse.ttl against the SHACL shapes in model/kgdse-shapes.ttl and print the headline counts.

Exit code 1 if the graph does not conform (used by the GitHub Actions build).
Usage: python scripts/validate.py [path/to/kgdse.ttl]
"""
import os
import sys

from pyshacl import validate
from rdflib import Graph

TOP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TTL = sys.argv[1] if len(sys.argv) > 1 else os.path.join(TOP, 'kgdse.ttl')
g = Graph().parse(TTL, format='turtle')
shapes = Graph().parse(os.path.join(TOP, 'model', 'kgdse-shapes.ttl'), format='turtle')
conforms, _, text = validate(g, shacl_graph=shapes, inference='none', allow_warnings=True)
print(f'triples: {len(g)}')
print(f'SHACL conforms: {conforms} | violations: {text.count("Constraint Violation")}')

PFX = 'PREFIX kd: <https://w3id.org/kgdse/vocab#> PREFIX dcat: <http://www.w3.org/ns/dcat#> '
COUNTS = {
    'reports assessed': 'SELECT (COUNT(?r) AS ?n) WHERE { ?r a kd:Report }',
    'included reports': 'SELECT (COUNT(?r) AS ?n) WHERE { ?r a kd:Report ; kd:decision "Include" }',
    'included studies': 'SELECT (COUNT(DISTINCT ?s) AS ?n) WHERE { ?r a kd:Report ; kd:decision "Include" ; kd:study ?s }',
    'active records': 'SELECT (COUNT(?r) AS ?n) WHERE { ?r a kd:DatasetUseRecord ; kd:recordStatus "active" }',
    'datasets in use': 'SELECT (COUNT(?d) AS ?n) WHERE { ?d a dcat:Dataset ; kd:recordCount ?c FILTER(?c > 0) }',
    'datasets with descriptors': 'SELECT (COUNT(DISTINCT ?d) AS ?n) WHERE { ?d kd:resourceKind ?k }',
}
for label, q in COUNTS.items():
    print(f'{label}: {list(g.query(PFX + q))[0][0]}')
if not conforms:
    print(text[:5000])
    sys.exit(1)

"""Export the KG-DSE graph to N-Triples and CSV for a release.

Reads kgdse.ttl (the single source) and writes dist/: kgdse.nt, records.csv, datasets.csv,
reports.csv. dist/ is not committed; its files are attached to each Zenodo release.

Usage: python scripts/export.py [path/to/kgdse.ttl]
"""
import csv
import os
import sys

from rdflib import Graph, Namespace
from rdflib.namespace import DCAT, DCTERMS, RDF, RDFS, SKOS

TOP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TTL = sys.argv[1] if len(sys.argv) > 1 else os.path.join(TOP, 'kgdse.ttl')
OUT = os.path.join(TOP, 'dist')
KD = Namespace('https://w3id.org/kgdse/vocab#')
g = Graph().parse(TTL, format='turtle')
os.makedirs(OUT, exist_ok=True)


def one(s, p):
    v = g.value(s, p)
    return '' if v is None else str(v)


def many(s, p, label=None):
    vals = [one(o, label) if label else str(o) for o in g.objects(s, p)]
    return '; '.join(sorted(vals))


def local(u):
    return '' if u is None else str(u).rsplit('/', 1)[-1]


def write(name, header, rows):
    with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)
    print(f'{name}: {len(rows)} rows')


g.serialize(os.path.join(OUT, 'kgdse.nt'), format='nt', encoding='utf-8')
print(f'kgdse.nt: {len(g)} triples')

rows = []
for r in list(g.subjects(RDF.type, KD.DatasetUseRecord)) + list(g.subjects(RDF.type, KD.PeripheralRecord)):
    kind = 'peripheral' if (r, RDF.type, KD.PeripheralRecord) in g else 'main'
    rows.append([one(r, DCTERMS.identifier), kind, one(r, KD.recordStatus), local(g.value(r, KD.fromReport)), local(g.value(r, KD.study)),
                 one(g.value(r, KD.researchCategory), SKOS.prefLabel), one(g.value(r, KD.subtask), SKOS.notation),
                 many(r, KD.usesDataset), many(r, KD.usesVariant), many(r, KD.role, SKOS.prefLabel),
                 many(r, KD.facet, SKOS.notation), many(r, KD.domain, SKOS.prefLabel), one(r, KD.taskDescription),
                 one(r, KD.datasetVersionText), one(r, KD.documentedUse), one(r, KD.evidenceLocation), one(r, KD.pageConvention),
                 one(r, KD.versionStatus), many(r, KD.metric), one(r, KD.limitationDataset), one(r, KD.scopeStudy),
                 one(r, KD.reviewerInterpretation)])
rows = [[c.rsplit('/', 1)[-1] if c.startswith('https://w3id.org/kgdse/dataset/') or c.startswith('https://w3id.org/kgdse/variant/') else c for c in row] for row in rows]
rows = [[('; '.join(v.rsplit('/', 1)[-1] for v in c.split('; ')) if 'w3id.org/kgdse/' in c else c) for c in row] for row in rows]
write('records.csv', ['record', 'kind', 'status', 'report', 'study', 'research_category', 'subtask', 'datasets', 'variants', 'roles', 'facets',
                      'domains', 'task', 'dataset_version_text', 'documented_use', 'evidence_location', 'page_convention',
                      'version_status', 'metrics', 'dataset_limitation', 'study_scope', 'reviewer_interpretation'], sorted(rows))

FIELDS = [('resource_kind', KD.resourceKind), ('introducing_source', KD.introducingSource), ('derived_from', KD.derivedFromNote),
          ('input_unit', KD.inputUnit), ('input_type', KD.inputType), ('output_unit', KD.outputUnit), ('output_type', KD.outputType),
          ('input_source', KD.inputSource), ('target_source', KD.targetSource), ('creation_method', KD.creationMethod),
          ('human_verification', KD.humanVerification), ('size', KD.size), ('access_status', KD.accessStatus), ('licence', KD.licenceText)]
rows = []
for d in g.subjects(RDF.type, DCAT.Dataset):
    variant_of = g.value(d, KD.variantOf)
    smp = g.value(d, KD.sample)
    rows.append([one(d, DCTERMS.identifier) if not one(d, DCTERMS.identifier).startswith('doi:') else local(d), one(d, RDFS.label),
                 local(variant_of), one(d, KD.variantType), many(d, SKOS.altLabel), one(d, KD.recordCount), one(d, KD.studyCount),
                 local(g.value(d, DCTERMS.isReplacedBy)), one(d, KD.descriptorStatus)]
                + [one(d, p) for _, p in FIELDS]
                + [one(smp, KD.sampleInput) if smp else '', one(smp, KD.sampleOutput) if smp else '', one(smp, DCTERMS.source) if smp else ''])
write('datasets.csv', ['id', 'name', 'variant_of', 'variant_type', 'aliases', 'records', 'studies', 'replaced_by', 'descriptor_status']
      + [f for f, _ in FIELDS] + ['sample_input', 'sample_output', 'sample_source'], sorted(rows))

rows = []
for r in g.subjects(RDF.type, KD.Report):
    rows.append([local(r), local(g.value(r, KD.study)), one(r, KD.decision), one(r, KD.reason), one(r, DCTERMS.bibliographicCitation),
                 one(r, KD.authorsShort), one(r, KD.publicationStatus), one(r, KD.reviewedVersion), one(r, KD.identificationRoute),
                 one(r, KD.accessNote), local(g.value(r, KD.duplicateOf))])
write('reports.csv', ['report', 'study', 'screening_outcome', 'reason', 'citation', 'authors', 'publication_status', 'reviewed_version',
                      'identification_route', 'access_note', 'duplicate_of'], sorted(rows))

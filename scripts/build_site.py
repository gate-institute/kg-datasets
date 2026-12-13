"""Build the KG-DSE website from the graph alone.

Reads kgdse.ttl (the single source), copies site/ (HTML, CSS, JS) into _site/, writes
_site/data/site.json, and puts the graph, vocabulary and shapes under _site/rdf/ so that
the w3id.org/kgdse redirects resolve. _site/ is not committed: GitHub Actions builds it.

Usage: python scripts/build_site.py [path/to/kgdse.ttl]
"""
import io
import collections as C
import json
import os
import re
import shutil
import sys

from rdflib import Graph, Namespace, URIRef
from rdflib.namespace import DCTERMS, OWL, RDF, RDFS, SKOS, DCAT

TOP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TTL = sys.argv[1] if len(sys.argv) > 1 else os.path.join(TOP, 'kgdse.ttl')
OUT = os.path.join(TOP, '_site')
BASE = 'https://w3id.org/kgdse/'
KD = Namespace(BASE + 'vocab#')

g = Graph().parse(TTL, format='turtle')


def s(x):
    return '' if x is None else str(x)


def one(subj, pred):
    return s(g.value(subj, pred))


def many(subj, pred):
    return sorted(str(o) for o in g.objects(subj, pred))


def local(uri):
    return str(uri).rsplit('/', 1)[-1]


# ---------------- taxonomy ----------------
cats = {c: one(c, SKOS.prefLabel) for c in g.subjects(RDF.type, KD.ResearchCategory)}
subs = {}
for c in g.subjects(RDF.type, KD.Subtask):
    note = one(c, SKOS.scopeNote)
    subs[c] = {'id': one(c, SKOS.notation), 'label': one(c, SKOS.prefLabel), 'def': one(c, SKOS.definition),
               'status': note[len('status: '):] if note.startswith('status: ') else 'active', 'cat': g.value(c, SKOS.broader)}
FACET_ORDER = ['TMP', 'MM', 'GEN', 'FS', 'LM', 'MH', 'ML', 'CONV', 'NARY', 'NS', 'INC', 'EVAL']  # display order
facets = sorted([[one(f, SKOS.notation), one(f, SKOS.prefLabel)] for f in g.subjects(RDF.type, KD.Facet)],
                key=lambda x: FACET_ORDER.index(x[0]) if x[0] in FACET_ORDER else 99)
roles = {r: (one(r, SKOS.prefLabel), one(r, SKOS.definition)) for r in g.subjects(RDF.type, KD.Role)}
ROLE_ORDER = ['Introduced', 'Source', 'Pre-training', 'Training', 'Validation', 'Testing', 'Analysis', 'Application']  # display order

# ---------------- records ----------------
records, rec_ds = [], {}
for r in g.subjects(RDF.type, KD.DatasetUseRecord):
    if one(r, KD.recordStatus) != 'active':
        continue
    ds = sorted(local(d) for d in g.objects(r, KD.usesDataset))
    sub = g.value(r, KD.subtask)
    rec = {'k': one(r, DCTERMS.identifier), 'rep': local(g.value(r, KD.fromReport)), 'study': local(g.value(r, KD.study)),
           'cat': local(g.value(r, KD.researchCategory)), 'sub': subs[sub]['id'] if sub in subs else '', 'ds': ds,
           'roles': '; '.join(sorted((roles[x][0] for x in g.objects(r, KD.role)), key=lambda v: ROLE_ORDER.index(v) if v in ROLE_ORDER else 99)),
           'loc': one(r, KD.evidenceLocation), 'pc': one(r, KD.pageConvention), 'vs': one(r, KD.versionStatus),
           'use': one(r, KD.documentedUse), 'dv': one(r, KD.datasetVersionText), 'task': one(r, KD.taskDescription),
           'dl': one(r, KD.limitationDataset), 'ss': one(r, KD.scopeStudy), 'ri': one(r, KD.reviewerInterpretation),
           'met': '; '.join(many(r, KD.metric)), 'dom': '; '.join(sorted(one(d, SKOS.prefLabel) for d in g.objects(r, KD.domain))),
           'fac': '; '.join(sorted(one(f, SKOS.notation) for f in g.objects(r, KD.facet)))}
    records.append(rec)
    rec_ds[rec['k']] = (r, ds)
records.sort(key=lambda x: x['k'])

# ---------------- categories ----------------
by_cat = C.defaultdict(list)
for rec in records:
    by_cat[rec['cat']].append(rec)
sub_count = C.Counter(rec['sub'] for rec in records)
categories = []
for c, label in sorted(cats.items(), key=lambda x: x[1]):
    rs = by_cat.get(local(c), [])
    if not rs:
        continue
    categories.append({'id': local(c), 'label': label, 'records': len(rs), 'studies': len({x['study'] for x in rs}),
                       'datasets': len({d for x in rs for d in x['ds']}),
                       'subtasks': [{'id': v['id'], 'label': v['label'], 'def': v['def'], 'records': sub_count.get(v['id'], 0), 'status': v['status']}
                                    for v in sorted(subs.values(), key=lambda v: v['id']) if v['cat'] == c]})

# ---------------- datasets ----------------
FIELDS = {'resource_kind': KD.resourceKind, 'introducing_source': KD.introducingSource, 'derived_from': KD.derivedFromNote,
          'input_unit': KD.inputUnit, 'input_type': KD.inputType, 'output_unit': KD.outputUnit, 'output_type': KD.outputType,
          'input_source': KD.inputSource, 'target_source': KD.targetSource, 'creation_method': KD.creationMethod,
          'human_verification': KD.humanVerification, 'size': KD.size, 'access_status': KD.accessStatus, 'licence': KD.licenceText}
role_by_ds, cat_by_ds = C.defaultdict(C.Counter), C.defaultdict(C.Counter)
for rec in records:
    for d in rec['ds']:
        cat_by_ds[d][rec['cat']] += 1
        for ro in filter(None, rec['roles'].split('; ')):
            role_by_ds[d][ro.lower()] += 1
cat_label = {local(c): l for c, l in cats.items()}
variants = C.defaultdict(list)
for v in g.subjects(KD.variantOf, None):
    variants[local(g.value(v, KD.variantOf))].append([one(v, DCTERMS.identifier), one(v, RDFS.label), one(v, KD.variantType)])
datasets = []
for d in g.subjects(RDF.type, DCAT.Dataset):
    if g.value(d, KD.variantOf) is not None:
        continue
    did = local(d)
    x = {'id': did, 'name': one(d, RDFS.label), 'aliases': '; '.join(many(d, SKOS.altLabel)),
         'records': int(one(d, KD.recordCount) or 0), 'studies': int(one(d, KD.studyCount) or 0),
         'categories': '; '.join(f'{cat_label[k]} ({n})' for k, n in cat_by_ds[did].most_common()),
         'roles': '; '.join(f'{k} ({n})' for k, n in role_by_ds[did].most_common()),
         'notes': one(d, KD.note), 'status': one(d, KD.descriptorStatus) or 'not checked', 'variants': sorted(variants.get(did, []))}
    if g.value(d, DCTERMS.isReplacedBy) is not None:
        x['replacedBy'] = local(g.value(d, DCTERMS.isReplacedBy))
    desc = {f: one(d, p) for f, p in FIELDS.items() if g.value(d, p) is not None}
    if desc:
        x['desc'] = desc
        ev = {}
        for e in g.objects(d, KD.descriptorEvidence):
            ev[one(e, KD.field)] = [one(e, DCTERMS.source), one(e, KD.quote)]
        x['ev'] = ev
    smp = g.value(d, KD.sample)
    if smp is not None:
        x['sample'] = {'sample_input': one(smp, KD.sampleInput), 'sample_output': one(smp, KD.sampleOutput),
                       'selection': one(smp, KD.selection), 'source_url': one(smp, DCTERMS.source), 'source_label': one(smp, RDFS.comment),
                       'licence': one(smp, KD.licenceText), 'reproduce': one(smp, KD.reproduce),
                       'official_example_url': one(smp, KD.officialExampleURL), 'status': one(smp, KD.descriptorStatus)}
    datasets.append(x)
datasets.sort(key=lambda x: x['id'])

# ---------------- reports ----------------
used = {rec['rep'] for rec in records}
reports = {}
for rep in g.subjects(RDF.type, KD.Report):
    k = local(rep)
    if k in used:
        reports[k] = {'c': one(rep, DCTERMS.bibliographicCitation), 'a': one(rep, KD.authorsShort),
                      'acc': one(rep, KD.accessNote), 'ps': one(rep, KD.publicationStatus)}
all_reports = list(g.subjects(RDF.type, KD.Report))
included = [r for r in all_reports if one(r, KD.decision) == 'Include']

meta = {'version': one(URIRef(BASE), OWL.versionInfo), 'built': one(URIRef(BASE), DCTERMS.issued),
        'reports_assessed': len(all_reports), 'included': len(included), 'excluded': len(all_reports) - len(included),
        'studies': len({local(g.value(r, KD.study)) for r in included}), 'records': len(records),
        'datasets': sum(1 for x in datasets if x['records'] > 0), 'variants': sum(len(v) for v in variants.values()),
        'described': sum(1 for x in datasets if 'desc' in x), 'categories': len(categories), 'subtasks': len({x['sub'] for x in records}), 'triples': len(g)}
site = {'meta': meta, 'categories': categories, 'facets': facets,
        'roles': [[roles[r][0], roles[r][1]] for r in sorted(roles, key=lambda r: ROLE_ORDER.index(roles[r][0]) if roles[r][0] in ROLE_ORDER else 99)],
        'datasets': datasets, 'records': records, 'reports': reports}

# ---------------- write ----------------
if os.path.isdir(OUT):
    shutil.rmtree(OUT)
shutil.copytree(os.path.join(TOP, 'site'), OUT)
open(os.path.join(OUT, '.nojekyll'), 'w').close()
# Stamp asset links with a content hash so browsers load the new files after each release.
import hashlib
_idx = os.path.join(OUT, 'index.html')
_html = io.open(_idx, encoding='utf-8').read()
for _f in ('style.css', 'app.js'):
    _h = hashlib.sha256(open(os.path.join(OUT, _f), 'rb').read()).hexdigest()[:10]
    _html = _html.replace('"' + _f + '"', '"' + _f + '?v=' + _h + '"')
io.open(_idx, 'w', encoding='utf-8', newline='\n').write(_html)
os.makedirs(os.path.join(OUT, 'data'), exist_ok=True)
json.dump(site, open(os.path.join(OUT, 'data', 'site.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
os.makedirs(os.path.join(OUT, 'rdf'), exist_ok=True)
shutil.copy2(TTL, os.path.join(OUT, 'rdf', 'kgdse.ttl'))
import gzip  # compressed copy for the Query page (GitHub Pages does not compress Turtle)
with open(TTL, 'rb') as _src, open(os.path.join(OUT, 'rdf', 'kgdse.ttl.gz'), 'wb') as _raw, gzip.GzipFile(fileobj=_raw, mode='wb', compresslevel=9, mtime=0) as _dst:
    shutil.copyfileobj(_src, _dst)
g.serialize(os.path.join(OUT, 'rdf', 'kgdse.nt'), format='nt', encoding='utf-8')
for f in ('kgdse-vocab.ttl', 'kgdse-shapes.ttl'):
    shutil.copy2(os.path.join(TOP, 'model', f), os.path.join(OUT, 'rdf', f))
shutil.copytree(os.path.join(TOP, 'queries'), os.path.join(OUT, 'queries'))  # competency queries for the Query page
print('built _site/ |', meta)

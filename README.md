# KG-DSE: A Traceable Evidence Graph of Dataset Use in Knowledge Graph Research

KG-DSE links knowledge graph (KG) research categories, tasks and subtasks to the datasets used for them, and
every link to the page of the paper that documents it. It was built through a systematic mapping study.

- Website: https://gate-institute.github.io/kg-datasets/
- Persistent identifier: https://w3id.org/kgdse
- DOI (version 0.1.0, Zenodo): https://doi.org/10.5281/zenodo.25082575
- Licence: data CC BY 4.0 (`LICENSE`), code MIT (`LICENSE-CODE`)

| | |
|---|---|
| Reports assessed in full text | 1,085 (869 included, 216 excluded) |
| Unique studies | 867 |
| Dataset-use records | 1,690 active, each with its evidence location |
| Datasets | 1,203 canonical datasets and 50 variants |
| Taxonomy | 15 research categories, 70 subtasks in use, 12 facets, 11 domains |
| Dataset descriptors | all 1,203 datasets: 14 fields each with its source, one sample item where the licence allows |
| Graph | 167,331 triples (SKOS, DCAT, PROV-O, Dublin Core), SHACL-validated |

## One source

`kgdse.ttl` is the single source of this resource. Everything else is generated from it and is not
committed: the website (built by GitHub Actions on every push) and the N-Triples and CSV exports (attached to
each release).

```
kgdse.ttl              the graph
model/                 kgdse-vocab.ttl (the kd: vocabulary), kgdse-shapes.ttl (SHACL), competency_questions.txt
queries/               cq1.rq ... cq8.rq, the competency queries
scripts/               validate.py, run_queries.py, build_site.py, export.py
provenance/            researchrabbit_reconciliation.csv: each of the 700 ResearchRabbit records with its
                       screening status and, if assessed, its report in the graph
site/                  website source (plain HTML, CSS and JavaScript; no tracking; the Query page runs SPARQL
                       in the browser with Oxigraph, vendored in site/vendor/oxigraph/, MIT OR Apache-2.0)
.github/workflows/     pages.yml: validates the graph and publishes the website on every push to main
```

The website also serves the graph for machines: `rdf/kgdse.ttl`, `rdf/kgdse.nt`, `rdf/kgdse-vocab.ttl` and
`rdf/kgdse-shapes.ttl`; `https://w3id.org/kgdse` returns them by content negotiation.

## Use

```bash
pip install rdflib pyshacl
python scripts/validate.py      # SHACL validation and headline counts
python scripts/run_queries.py   # run the competency queries
python scripts/build_site.py    # build the website into _site/
python scripts/export.py        # write dist/kgdse.nt and dist/*.csv
```

Or load `kgdse.ttl` into any SPARQL store and run the queries in `queries/`.

## Identifiers

`https://w3id.org/kgdse/record/B01-R001` (records), `.../dataset/KGD-0001` (datasets), `.../variant/KGV-001`,
`.../report/B01-S04`, `.../study/B01-S04`, `.../subtask/CMP-01`, `.../category/<slug>`. The vocabulary is
`https://w3id.org/kgdse/vocab#`.

## Maintenance

Hosted and maintained by the GATE Institute (Sofia University) for at least five years, with a yearly release.
Report errors or suggest a study or dataset through GitHub issues (two forms: Correction, Suggest a study or dataset). Details: `MAINTENANCE.md`; changes per release:
`CHANGELOG.md`.

## Licence

Data (graph, vocabulary, shapes, queries, exports): CC BY 4.0. Code (`scripts/`, `site/`): MIT, except `site/vendor/oxigraph/` (Oxigraph, MIT OR Apache-2.0). Dataset samples
quote one item per dataset under that dataset's own licence, recorded with each sample; where the terms forbid
copying, no sample is given.

## Citation

See `CITATION.cff`. Paper: Godwin and Tomov, ESWC 2027 Resources Track (submitted).

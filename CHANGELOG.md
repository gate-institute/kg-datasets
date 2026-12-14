# Changelog

## Unreleased

- Added `provenance/researchrabbit_reconciliation.csv`: the 700 ResearchRabbit records (702 rows: two records
  were assessed as two reports each) with duplicate, not-retrieved or assessed status, decision and report IRI.

## 0.1.0 (December 2026)

First release, archived on Zenodo: https://doi.org/10.5281/zenodo.25082575

- 1,085 reports assessed in full text; 869 included (867 unique studies), 216 excluded with reasons.
- 1,690 active dataset-use records, each with its evidence location, plus 42 peripheral records.
- 1,203 canonical datasets and 50 variants; descriptors (14 fields, each with its source) for all 1,203.
- Taxonomy: 15 research categories, 70 subtasks in use, 12 facets, 11 domains.
- `kgdse.ttl` is the single published source; the website, N-Triples and CSV exports are generated from it.
- Replaces the earlier repository layout (JSON inputs and a committed `docs/` site).

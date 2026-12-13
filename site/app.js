/* KG-DSE static site. Routes mirror the resource URIs (https://w3id.org/kgdse/<kind>/<id>):
   #dataset/KGD-0001  #record/B01-R001  #subtask/CMP-01  #category/<slug>  #report/<key>  #study/<key>  #variant/KGV-001
   Pages: #datasets  #compare/KGD-0001,KGD-0002  #taxonomy  #query  #data  #about */
'use strict';
const GH = 'https://github.com/gate-institute/kg-datasets';
const DOI = '10.5281/zenodo.25082575';
const W3 = 'https://w3id.org/kgdse/';
const LABEL = { resource_kind: 'Resource kind', introducing_source: 'Introducing source', derived_from: 'Derived from', input_unit: 'Input unit',
  input_type: 'Input type', output_unit: 'Output unit', output_type: 'Output type', input_source: 'Input source', target_source: 'Target source',
  creation_method: 'Creation method', human_verification: 'Human verification', size: 'Size', access_status: 'Access status', licence: 'Licence' };
const TASK_FIELDS = ['input_unit', 'input_type', 'output_unit', 'output_type', 'input_source', 'target_source'];
const ROLE_LIST = ['introduced', 'testing', 'training', 'analysis', 'source', 'application', 'pre-training', 'validation'];
let S = null, DS = {}, CAT = {}, SUB = {}, BYDS = {}, BYSUB = {}, BYCAT = {}, REC = {}, BYREP = {};
const view = document.getElementById('view');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString('en-US');
const link = (h, t) => `<a href="#${esc(h)}">${esc(t)}</a>`;
const url = u => /^https?:\/\//.test(u) ? `<a href="${esc(u)}" rel="noopener">${esc(u)}</a>` : esc(u);
const urlsIn = s => esc(s).replace(/https?:\/\/[^\s<>()]+[^\s<>().,;:]/g, m => `<a href="${m}" rel="noopener">${m}</a>`);
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;

/* ---------- derived dataset attributes used by filters, charts and compare ---------- */
function accessGroup(d) {
  const s = String(d.desc ? d.desc.access_status : '').toLowerCase();
  for (const [k, l] of [['public', 'Public'], ['restricted', 'Restricted or on request'], ['not publicly released', 'Not publicly released'],
    ['release not located', 'Release not located']]) if (s.startsWith(k)) return l;
  return 'Unknown or not reported';
}
function kindGroup(d) { return d.desc ? String(d.desc.resource_kind).split(' (')[0] : 'Not described'; }
function licenceGroup(d) {
  const s = String(d.desc ? d.desc.licence : '').toLowerCase();
  if (s.startsWith('not reported')) return 'No licence stated';
  if (s.startsWith('unknown')) return 'Unknown';
  if (s.startsWith('not applicable')) return 'Not applicable';
  return 'Licence stated';
}
const hasRole = (d, r) => new RegExp('(^|; )' + r.replace('-', '\\-') + ' \\(').test(d.roles || '');

/* ---------- theme ---------- */
const themeBtn = document.getElementById('theme');
function setThemeLabel() { themeBtn.textContent = document.documentElement.dataset.theme === 'dark' ? 'Light' : 'Dark'; }
themeBtn.addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; localStorage.setItem('kgdse-theme', t); setThemeLabel();
});
setThemeLabel();

/* ---------- load ---------- */
fetch('data/site.json').then(r => r.json()).then(d => {
  S = d;
  d.datasets.forEach(x => DS[x.id] = x);
  d.categories.forEach(c => { CAT[c.id] = c; c.subtasks.forEach(s => SUB[s.id] = Object.assign({ cat: c }, s)); });
  d.records.forEach(r => { REC[r.k] = r; (BYSUB[r.sub] = BYSUB[r.sub] || []).push(r); (BYCAT[r.cat] = BYCAT[r.cat] || []).push(r);
    (BYREP[r.rep] = BYREP[r.rep] || []).push(r); r.ds.forEach(id => (BYDS[id] = BYDS[id] || []).push(r)); });
  route();
}).catch(e => { view.innerHTML = `<p class="err">Could not load the data (${esc(e)}).</p>`; });
window.addEventListener('hashchange', route);

function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const i = h.indexOf('/'), kind = i < 0 ? h : h.slice(0, i), id = i < 0 ? '' : h.slice(i + 1);
  const pages = { '': overview, datasets: datasetList, taxonomy: taxonomy, data: dataPage, about: about, query: queryPage,
    compare: () => compare(id), dataset: () => dataset(id), record: () => record(id), subtask: () => subtask(id),
    category: () => category(id), report: () => report(id), study: () => report(id),
    variant: () => { const p = S.datasets.find(x => x.variants.some(v => v[0] === id)); return p ? dataset(p.id) : notFound('variant', id); } };
  const fn = pages[kind] || overview;
  const navKey = { dataset: 'datasets', compare: 'datasets', variant: 'datasets', category: 'taxonomy', subtask: 'taxonomy',
    record: 'datasets', report: 'datasets', study: 'datasets' }[kind] ?? (pages[kind] ? kind : '');
  document.querySelectorAll('nav.main a').forEach(a => a.dataset.nav === navKey ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  fn();
  const h1 = view.querySelector('h1');
  document.title = (h1 && kind ? h1.textContent + ' | ' : '') + 'KG-DSE';
  view.focus({ preventScroll: true }); window.scrollTo(0, 0);
}

/* ---------- small components ---------- */
function barChart(rows, opts = {}) {
  const max = Math.max(1, ...rows.map(r => r.n));
  return `<div class="chart" role="img" aria-label="${esc(opts.label || '')}">${rows.map(r => `<div class="row" data-tip="${esc(r.tip || (fmt(r.n) + ' ' + (opts.unit || '')))}">
    <div class="lab" title="${esc(r.label)}">${r.href ? link(r.href, r.label) : esc(r.label)}</div>
    <div class="track"><div class="fill" style="width:${(100 * r.n / max).toFixed(1)}%"></div></div>
    <div class="val">${fmt(r.n)}</div></div>`).join('')}</div>
    ${opts.table !== false ? `<details class="small"><summary>Show as table</summary><table><thead><tr><th>${esc(opts.col || 'Item')}</th><th class="num">${esc(opts.unit || 'Count')}</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${esc(r.label)}</td><td class="num">${fmt(r.n)}</td></tr>`).join('')}</tbody></table></details>` : ''}`;
}
function citeBox(iri, what) {
  const year = (S.meta.built || '2026').slice(0, 4);
  const text = `Godwin, B.C., Tomov, P.: KG-DSE: A Traceable Evidence Graph of Dataset Use in Knowledge Graph Research. Version ${S.meta.version} (${year}). https://doi.org/${DOI}`;
  const bib = `@dataset{kgdse${year},\n  author    = {Godwin, Boniface Chukwuemeka and Tomov, Petar},\n  title     = {{KG-DSE}: A Traceable Evidence Graph of Dataset Use in Knowledge Graph Research},\n  version   = {${S.meta.version}},\n  year      = {${year}},\n  publisher = {Zenodo},\n  doi       = {${DOI}},\n  url       = {https://w3id.org/kgdse}\n}`;
  const item = iri ? `\n\n${what}: ${iri}` : '';
  setTimeout(() => {
    const box = view.querySelector('.cite'); if (!box) return;
    const pre = box.querySelector('pre'), tabs = box.querySelectorAll('.tabs button');
    tabs.forEach(b => b.addEventListener('click', () => { tabs.forEach(x => x.setAttribute('aria-selected', x === b)); pre.textContent = b.dataset.f === 'bib' ? bib : text + item; }));
    box.querySelector('.copy').addEventListener('click', e => { navigator.clipboard.writeText(pre.textContent).then(() => { e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Copy', 1500); }); });
  });
  return `<h2>Cite</h2><div class="card cite"><div class="bar-row"><div class="tabs" role="tablist">
    <button type="button" role="tab" data-f="txt" aria-selected="true">Text</button><button type="button" role="tab" data-f="bib" aria-selected="false">BibTeX</button></div>
    <button type="button" class="btn small copy">Copy</button></div><pre>${esc(text + item)}</pre>
    <p class="small muted">Cite the resource by its DOI; the persistent link identifies this ${esc(what ? what.toLowerCase() : 'item')}.</p></div>`;
}
function downloadCSV(name, header, rows) {
  const q = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = [header, ...rows].map(r => r.map(q).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); });
}
function sortable(table, onSort) {
  table.querySelectorAll('th.sort').forEach(th => th.addEventListener('click', () => {
    const cur = th.getAttribute('aria-sort');
    const dir = cur ? (cur === 'descending' ? 'ascending' : 'descending') : (th.classList.contains('num') ? 'descending' : 'ascending');
    table.querySelectorAll('th.sort').forEach(x => x.removeAttribute('aria-sort')); th.setAttribute('aria-sort', dir);
    onSort(th.dataset.k, dir === 'ascending' ? 1 : -1);
  }));
}

/* ---------- overview ---------- */
function overview() {
  const m = S.meta, used = S.datasets.filter(d => d.records > 0);
  const top = used.slice().sort((a, b) => b.studies - a.studies || b.records - a.records).slice(0, 10);
  const cats = S.categories.slice().sort((a, b) => b.records - a.records).map(c => ({ label: c.label, n: c.records, href: 'category/' + c.id,
    tip: `${fmt(c.records)} records, ${fmt(c.studies)} studies, ${fmt(c.datasets)} datasets` }));
  const bins = [['1 study', 1, 1], ['2 studies', 2, 2], ['3 to 4', 3, 4], ['5 to 9', 5, 9], ['10 to 49', 10, 49], ['50 or more', 50, 1e9]];
  const reuse = bins.map(([l, a, b]) => ({ label: l, n: used.filter(d => d.studies >= a && d.studies <= b).length }));
  const acc = {}; used.forEach(d => { const g = accessGroup(d); acc[g] = (acc[g] || 0) + 1; });
  const accRows = ['Public', 'Restricted or on request', 'Not publicly released', 'Release not located', 'Unknown or not reported']
    .filter(k => acc[k]).map(k => ({ label: k, n: acc[k], tip: `${fmt(acc[k])} datasets (${pct(acc[k], used.length)}%)` }));
  view.innerHTML = `
  <section class="hero">
    <h1>Which datasets are used for which knowledge graph tasks?</h1>
    <p class="lead">KG-DSE links knowledge graph research categories, tasks and subtasks to the datasets used for them, and every link to the
    exact place in the published literature where the use is documented. It was built through a systematic mapping study.</p>
    <div class="actions"><a class="btn primary" href="#datasets">Browse datasets</a><a class="btn" href="#taxonomy">Explore the taxonomy</a>
      <a class="btn" href="#query">Query the graph</a><a class="btn" href="#data">Download</a></div>
  </section>
  <div class="stats">
    ${[[m.records, 'dataset-use records'], [m.studies, 'included studies'], [m.datasets, 'datasets, all described'], [m.categories, 'research categories'],
       [m.subtasks, 'subtasks'], [m.reports_assessed, 'reports assessed in full text']]
      .map(([n, l]) => `<div class="stat"><b>${fmt(n)}</b><span>${l}</span></div>`).join('')}
  </div>
  <div class="grid2">
    <div class="card"><h3>Records per research category</h3><p class="small muted">Active dataset-use records. Select a category to see its subtasks.</p>
      ${barChart(cats, { unit: 'records', col: 'Category', label: 'Records per research category' })}</div>
    <div class="card"><h3>How many studies use each dataset</h3><p class="small muted">Most datasets appear in one study only; a few are used across the field.</p>
      ${barChart(reuse, { unit: 'datasets', col: 'Studies using the dataset', label: 'Datasets by number of studies using them' })}
      <h3 style="margin-top:20px">Access to the datasets</h3><p class="small muted">From each dataset's release page or introducing paper.</p>
      ${barChart(accRows, { unit: 'datasets', col: 'Access', label: 'Datasets by access status' })}</div>
  </div>
  <h2>Most used datasets</h2>
  <div class="tablewrap"><table><thead><tr><th>Dataset</th><th class="num">Studies</th><th class="num">Records</th><th>Main categories</th></tr></thead><tbody>
  ${top.map(d => `<tr><td>${link('dataset/' + d.id, d.name)}</td><td class="num">${fmt(d.studies)}</td><td class="num">${fmt(d.records)}</td>
    <td>${esc(d.categories.split('; ').slice(0, 2).join('; '))}</td></tr>`).join('')}
  </tbody></table></div>
  <h2>How the evidence was collected</h2>
  <p>${fmt(m.reports_assessed)} reports were assessed in full text (${fmt(m.included)} included, ${fmt(m.excluded)} excluded with a reason).
  Each record gives the section, table and page of the evidence, the role of the dataset, and any limitation the authors reported, kept apart from
  the reviewer's own observations. More on the ${link('about', 'About')} page. Version ${esc(m.version)}, built ${esc(m.built)}.</p>`;
}

/* ---------- dataset list ---------- */
let listState = { q: '', cat: '', acc: '', kind: '', lic: '', role: '', key: 'studies', dir: -1, picked: [] };
function datasetList() {
  const used = S.datasets.filter(d => d.records > 0);
  const opts = (vals, all) => `<option value="">${all}</option>` + vals.map(v => `<option>${esc(v)}</option>`).join('');
  const uniq = f => [...new Set(used.map(f))].sort();
  view.innerHTML = `<h1>Datasets</h1>
  <p class="muted">${fmt(used.length)} datasets with documented use, each described from its introducing source and release (14 fields with sources, and a sample item where the licence allows).
  Select up to three to compare.</p>
  <div class="controls">
    <input type="search" id="q" placeholder="Search names, aliases and identifiers" aria-label="Search datasets">
    <select id="cat" aria-label="Category">${opts(S.categories.map(c => c.label).sort(), 'All categories')}</select>
    <select id="kind" aria-label="Resource kind">${opts(uniq(kindGroup), 'All kinds')}</select>
    <select id="acc" aria-label="Access">${opts(['Public', 'Restricted or on request', 'Not publicly released', 'Release not located', 'Unknown or not reported'], 'All access')}</select>
    <select id="lic" aria-label="Licence">${opts(['Licence stated', 'No licence stated', 'Unknown', 'Not applicable'], 'Any licence')}</select>
    <select id="role" aria-label="Role">${opts(ROLE_LIST, 'Any role')}</select>
  </div>
  <div class="bar-row"><p class="muted small" id="count" aria-live="polite"></p>
    <span><button type="button" class="btn small" id="reset">Clear filters</button> <button type="button" class="btn small" id="csv">Download list (CSV)</button></span></div>
  <div class="tablewrap"><table id="tbl"><thead><tr><th class="chk"><span class="small">Pick</span></th>
    <th class="sort" data-k="name">Dataset</th><th class="sort num" data-k="studies" aria-sort="descending">Studies</th><th class="sort num" data-k="records">Records</th>
    <th class="sort" data-k="kind">Kind</th><th class="sort" data-k="acc">Access</th></tr></thead><tbody id="rows"></tbody></table></div>
  <div class="tray" id="tray" hidden><span id="traytxt"></span><button type="button" class="btn small primary" id="cmp">Compare</button><button type="button" class="btn small" id="clr">Clear</button></div>`;
  const el = id => document.getElementById(id);
  ['q', 'cat', 'kind', 'acc', 'lic', 'role'].forEach(k => el(k).value = listState[k]);
  const th = view.querySelector(`th[data-k="${listState.key}"]`); view.querySelectorAll('th.sort').forEach(x => x.removeAttribute('aria-sort'));
  if (th) th.setAttribute('aria-sort', listState.dir === 1 ? 'ascending' : 'descending');
  let list = [];
  const val = (d, k) => k === 'name' ? d.name.toLowerCase() : k === 'kind' ? kindGroup(d) : k === 'acc' ? accessGroup(d) : d[k];
  const draw = () => {
    ['q', 'cat', 'kind', 'acc', 'lic', 'role'].forEach(k => listState[k] = el(k).value);
    const t = listState.q.trim().toLowerCase();
    list = used.filter(d => (!t || (d.name + ' ' + d.aliases + ' ' + d.id).toLowerCase().includes(t))
      && (!listState.cat || d.categories.includes(listState.cat)) && (!listState.kind || kindGroup(d) === listState.kind)
      && (!listState.acc || accessGroup(d) === listState.acc) && (!listState.lic || licenceGroup(d) === listState.lic)
      && (!listState.role || hasRole(d, listState.role)));
    list.sort((a, b) => { const x = val(a, listState.key), y = val(b, listState.key); return (x < y ? -1 : x > y ? 1 : 0) * listState.dir || b.records - a.records || a.name.localeCompare(b.name); });
    el('count').textContent = `${fmt(list.length)} of ${fmt(used.length)} datasets`;
    el('rows').innerHTML = list.slice(0, 500).map(d => `<tr><td class="chk"><input type="checkbox" aria-label="Pick ${esc(d.name)} to compare" data-id="${d.id}" ${listState.picked.includes(d.id) ? 'checked' : ''}></td>
      <td>${link('dataset/' + d.id, d.name)}</td><td class="num">${fmt(d.studies)}</td><td class="num">${fmt(d.records)}</td>
      <td>${esc(kindGroup(d))}</td><td>${esc(accessGroup(d))}</td></tr>`).join('')
      + (list.length > 500 ? `<tr><td colspan="6" class="muted">Showing the first 500. Narrow the search, or download the full list as CSV.</td></tr>` : '');
    tray();
  };
  const tray = () => {
    el('tray').hidden = !listState.picked.length;
    el('traytxt').textContent = `${listState.picked.length} picked: ` + listState.picked.map(id => DS[id].name).join(', ');
    el('cmp').disabled = listState.picked.length < 2;
  };
  el('rows').addEventListener('change', e => {
    const id = e.target.dataset.id; if (!id) return;
    if (e.target.checked) { if (listState.picked.length >= 3) { e.target.checked = false; return; } listState.picked.push(id); }
    else listState.picked = listState.picked.filter(x => x !== id);
    tray();
  });
  el('cmp').addEventListener('click', () => location.hash = 'compare/' + listState.picked.join(','));
  el('clr').addEventListener('click', () => { listState.picked = []; draw(); });
  el('reset').addEventListener('click', () => { ['q', 'cat', 'kind', 'acc', 'lic', 'role'].forEach(k => el(k).value = ''); draw(); });
  el('csv').addEventListener('click', () => downloadCSV('kgdse-datasets.csv',
    ['dataset_id', 'name', 'iri', 'studies', 'records', 'resource_kind', 'access_status', 'licence', 'size', 'introducing_source', 'categories', 'roles'],
    list.map(d => [d.id, d.name, W3 + 'dataset/' + d.id, d.studies, d.records, d.desc ? d.desc.resource_kind : '', d.desc ? d.desc.access_status : '',
      d.desc ? d.desc.licence : '', d.desc ? d.desc.size : '', d.desc ? d.desc.introducing_source : '', d.categories, d.roles])));
  ['q', 'cat', 'kind', 'acc', 'lic', 'role'].forEach(k => el(k).addEventListener('input', draw));
  sortable(el('tbl'), (k, dir) => { listState.key = k; listState.dir = dir; draw(); });
  draw();
}

/* ---------- compare ---------- */
function compare(ids) {
  const ds = String(ids).split(',').map(x => DS[x]).filter(Boolean).slice(0, 3);
  if (ds.length < 1) return notFound('dataset', ids);
  listState.picked = ds.map(d => d.id);
  const row = (label, f) => `<tr><td>${esc(label)}</td>${ds.map(d => `<td>${f(d)}</td>`).join('')}</tr>`;
  const dv = (d, f) => d.desc && d.desc[f] != null ? esc(d.desc[f]) : '<span class="muted">not described</span>';
  view.innerHTML = `<p class="crumbs">${link('datasets', 'Datasets')} / Compare</p><h1>Compare datasets</h1>
  <p class="muted">Descriptors side by side; open a dataset for the source and quote of each value.</p>
  <div class="tablewrap"><table class="compare"><thead><tr><th>Field</th>${ds.map(d => `<th>${link('dataset/' + d.id, d.name)}</th>`).join('')}</tr></thead><tbody>
  ${row('Studies', d => fmt(d.studies))}${row('Records', d => fmt(d.records))}
  ${row('Categories', d => esc(d.categories))}${row('Roles', d => esc(d.roles))}
  ${Object.keys(LABEL).map(f => row(LABEL[f], d => dv(d, f))).join('')}
  ${row('Sample', d => d.sample && d.sample.sample_input ? `<pre>${esc(String(d.sample.sample_input).slice(0, 400))}</pre>` : '<span class="muted">none</span>')}
  </tbody></table></div>
  <p style="margin-top:14px">${link('datasets', 'Back to the dataset list')}</p>`;
}

/* ---------- dataset ---------- */
function recordRows(rs) {
  return `<div class="tablewrap"><table><thead><tr><th>Record</th><th>Study</th><th>Subtask</th><th>Roles</th><th>Evidence location</th></tr></thead><tbody>
  ${rs.map(r => `<tr><td>${link('record/' + r.k, r.k)}</td><td>${link('report/' + r.rep, (S.reports[r.rep] || {}).a || r.rep)}</td>
    <td>${SUB[r.sub] ? link('subtask/' + r.sub, SUB[r.sub].label) : esc(r.sub)}</td><td>${esc(r.roles)}</td><td>${esc(r.loc)}</td></tr>`).join('')}
  </tbody></table></div>`;
}
function dataset(id) {
  const d = DS[id];
  if (!d) return notFound('dataset', id);
  const rs = BYDS[id] || [], iri = W3 + 'dataset/' + d.id;
  const pills = d.desc ? `<span class="pill">${esc(kindGroup(d))}</span><span class="pill ${accessGroup(d) === 'Public' ? 'ok' : 'warn'}">${esc(accessGroup(d))}</span>
    <span class="pill grey">${esc(licenceGroup(d))}</span>` : '';
  let h = `<p class="crumbs">${link('datasets', 'Datasets')} / ${esc(d.id)}</p><h1>${esc(d.name)}</h1>
  <p>${pills}</p><p><span class="iri">${esc(iri)}</span></p>
  ${d.aliases ? `<p class="muted">Also recorded as: ${esc(d.aliases)}</p>` : ''}
  <div class="stats"><div class="stat"><b>${fmt(d.studies)}</b><span>studies</span></div><div class="stat"><b>${fmt(d.records)}</b><span>records</span></div>
    ${d.variants.length ? `<div class="stat"><b>${d.variants.length}</b><span>variants</span></div>` : ''}</div>
  <div class="card"><dl class="kv"><dt>Categories</dt><dd>${esc(d.categories)}</dd><dt>Roles</dt><dd>${esc(d.roles)}</dd>
  ${d.variants.length ? `<dt>Variants</dt><dd>${d.variants.map(v => `<span class="pill grey">${esc(v[1])} (${esc(v[2])})</span>`).join('')}</dd>` : ''}
  ${d.notes ? `<dt>Notes</dt><dd>${esc(d.notes)}</dd>` : ''}</dl></div>
  <p><a class="btn small" href="#compare/${esc(d.id)}">Compare with other datasets</a></p>`;
  if (d.desc) {
    const isTask = TASK_FIELDS.some(f => d.desc[f] && !/^not applicable/i.test(d.desc[f]));
    const fields = Object.keys(LABEL).filter(f => d.desc[f] != null && (isTask || !TASK_FIELDS.includes(f)));
    h += `<h2>Description</h2><div class="card"><dl class="kv">${fields.map(f => `<dt>${LABEL[f]}</dt><dd>${esc(d.desc[f])}
      ${d.ev && d.ev[f] ? `<div class="quote">${d.ev[f][1] ? '<q>' + esc(d.ev[f][1]) + '</q> ' : ''}(${urlsIn(d.ev[f][0])})</div>` : ''}</dd>`).join('')}</dl>
      ${isTask ? '' : '<p class="small muted" style="margin-top:10px">Input and output fields apply to task datasets only and are not shown for this resource.</p>'}</div>`;
    const s = d.sample;
    if (s) {
      h += `<h2>Sample</h2><div class="card">` + (s.sample_input ? `<p class="small muted">Input</p><pre>${esc(s.sample_input)}</pre>
        ${s.sample_output && s.sample_output !== 'not applicable' ? `<p class="small muted">Output</p><pre>${esc(s.sample_output)}</pre>` : ''}`
        : `<p>No sample: ${s.reproduce === 'not released' ? 'the data is not released.' : s.reproduce === 'not reproduced' ? 'the licence does not allow copying.' : 'no item could be reproduced.'}${s.official_example_url ? ' Official example: ' + url(s.official_example_url) : ''}</p>`) +
        (s.sample_input ? `<p class="quote">${s.selection ? esc(s.selection) + '. ' : ''}Source: ${esc(s.source_label)}${s.source_url ? ', ' + url(s.source_url) : ''}. Licence: ${esc(s.licence)}.</p>` : '') + `</div>`;
    }
  }
  h += `<h2>Documented uses (${rs.length})</h2>` + (rs.length ? recordRows(rs) : '<p class="muted">None.</p>');
  h += citeBox(iri, 'Dataset');
  view.innerHTML = h;
}

/* ---------- record and report ---------- */
function record(id) {
  const r = REC[id];
  if (!r) return notFound('record', id);
  const rep = S.reports[r.rep] || {}, c = CAT[r.cat], iri = W3 + 'record/' + r.k;
  view.innerHTML = `<p class="crumbs">${c ? link('category/' + c.id, c.label) + ' / ' : ''}Record ${esc(r.k)}</p><h1>${esc(r.task)}</h1>
  <p><span class="iri">${esc(iri)}</span></p>
  <div class="card"><dl class="kv">
    <dt>Report</dt><dd>${link('report/' + r.rep, rep.c || r.rep)}</dd>
    <dt>Category</dt><dd>${c ? link('category/' + c.id, c.label) : ''}</dd>
    <dt>Subtask</dt><dd>${SUB[r.sub] ? link('subtask/' + r.sub, r.sub + ' ' + SUB[r.sub].label) : esc(r.sub)}</dd>
    <dt>Datasets</dt><dd>${r.ds.map(x => DS[x] ? link('dataset/' + x, DS[x].name) : esc(x)).join(', ')}</dd>
    <dt>Dataset as stated</dt><dd>${esc(r.dv)}</dd>
    <dt>Documented use</dt><dd>${esc(r.use)}</dd>
    <dt>Roles</dt><dd>${esc(r.roles)}</dd>
    ${r.met ? `<dt>Metrics named</dt><dd>${esc(r.met)}</dd>` : ''}
    <dt>Evidence location</dt><dd>${esc(r.loc)} (${esc(r.pc)}s)</dd>
    <dt>Version</dt><dd>${esc(r.vs)}</dd>
    <dt>Domains</dt><dd>${esc(r.dom)}</dd>${r.fac ? `<dt>Facets</dt><dd>${esc(r.fac)}</dd>` : ''}
    ${r.dl ? `<dt>Dataset limitation (authors)</dt><dd>${esc(r.dl)}</dd>` : ''}
    ${r.ss ? `<dt>Study scope</dt><dd>${esc(r.ss)}</dd>` : ''}
    ${r.ri ? `<dt>Reviewer interpretation</dt><dd>${esc(r.ri)}</dd>` : ''}
  </dl></div>
  ${r.ds.length > 1 ? `<p class="small muted">This record names ${r.ds.length} datasets; its role, version and limitation fields apply to the record and may concern only some of them.</p>` : ''}
  ${citeBox(iri, 'Record')}`;
}
function report(key) {
  const rep = S.reports[key];
  if (!rep) return notFound('report', key);
  const rs = BYREP[key] || [];
  view.innerHTML = `<p class="crumbs">Report ${esc(key)}</p><h1>${esc(rep.c)}</h1>
  <div class="card"><dl class="kv"><dt>Authors</dt><dd>${esc(rep.a)}</dd>${rep.ps ? `<dt>Publication status</dt><dd>${esc(rep.ps)}</dd>` : ''}
  ${rep.acc ? `<dt>Code and data</dt><dd>${urlsIn(rep.acc)}</dd>` : ''}</dl></div>
  <h2>Records (${rs.length})</h2>${rs.length ? recordRows(rs) : '<p class="muted">None.</p>'}`;
}

/* ---------- taxonomy ---------- */
function taxonomy() {
  view.innerHTML = `<h1>Taxonomy</h1><p class="muted">${S.categories.length} research categories and ${S.meta.subtasks} subtasks in use, with active records per node.</p>
  <div class="cats">${S.categories.slice().sort((a, b) => b.records - a.records).map(c => `<div class="card">
    <h3>${link('category/' + c.id, c.label)}</h3><p class="small muted">${fmt(c.records)} records &middot; ${fmt(c.studies)} studies &middot; ${fmt(c.datasets)} datasets</p>
    <ul>${c.subtasks.filter(s => s.records > 0).sort((a, b) => b.records - a.records).map(s => `<li>${link('subtask/' + s.id, s.label)} <span class="muted">(${s.records})</span></li>`).join('')}</ul>
  </div>`).join('')}</div>
  <h2>Facets</h2><p>${S.facets.map(f => `<span class="pill grey">${esc(f[0])} ${esc(f[1])}</span>`).join('')}</p>
  <h2>Roles</h2><div class="card"><dl class="kv">${S.roles.map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl></div>`;
}
function topDatasets(rs, n) {
  const c = {};
  rs.forEach(r => r.ds.forEach(id => c[id] = (c[id] || new Set()).add(r.study)));
  return Object.entries(c).map(([id, s]) => [id, s.size]).sort((a, b) => b[1] - a[1]).slice(0, n);
}
function topChart(rs, n) {
  return barChart(topDatasets(rs, n).map(([d, k]) => ({ label: DS[d] ? DS[d].name : d, n: k, href: 'dataset/' + d })), { unit: 'studies', col: 'Dataset', label: 'Most used datasets by studies' });
}
function category(id) {
  const c = CAT[id];
  if (!c) return notFound('category', id);
  const rs = BYCAT[id] || [];
  view.innerHTML = `<p class="crumbs">${link('taxonomy', 'Taxonomy')}</p><h1>${esc(c.label)}</h1>
  <div class="stats"><div class="stat"><b>${fmt(c.records)}</b><span>records</span></div><div class="stat"><b>${fmt(c.studies)}</b><span>studies</span></div>
    <div class="stat"><b>${fmt(c.datasets)}</b><span>datasets</span></div></div>
  <div class="grid2"><div class="card"><h3>Subtasks</h3><ul>${c.subtasks.filter(s => s.records > 0).sort((a, b) => b.records - a.records)
    .map(s => `<li>${link('subtask/' + s.id, s.label)} <span class="muted">(${s.records})</span><div class="small muted">${esc(s.def)}</div></li>`).join('')}</ul></div>
  <div class="card"><h3>Most used datasets</h3><p class="small muted">Number of studies in this category.</p>${topChart(rs, 15)}</div></div>`;
}
function subtask(id) {
  const s = SUB[id];
  if (!s) return notFound('subtask', id);
  const rs = BYSUB[id] || [];
  view.innerHTML = `<p class="crumbs">${link('taxonomy', 'Taxonomy')} / ${link('category/' + s.cat.id, s.cat.label)}</p><h1>${esc(s.label)} <span class="muted">${esc(id)}</span></h1>
  <p>${esc(s.def)}</p><p><span class="iri">${esc(W3 + 'subtask/' + id)}</span></p>
  <div class="card"><h3>Most used datasets</h3><p class="small muted">Number of studies for this subtask.</p>${topChart(rs, 15)}</div>
  <h2>Records (${rs.length})</h2>${recordRows(rs)}`;
}

/* ---------- data and releases ---------- */
function dataPage() {
  const m = S.meta;
  view.innerHTML = `<h1>Data</h1>
  <p>The graph <code>kgdse.ttl</code> is the single source of this resource; this website, the N-Triples file and the CSV exports are generated from it.
  It is kept in the <a href="${GH}">GitHub repository</a>. Data CC BY 4.0, code MIT.</p>
  <div class="grid2">
    <div class="card"><h3>Graph</h3><ul>
      <li><a href="rdf/kgdse.ttl">kgdse.ttl</a> (Turtle) and <a href="rdf/kgdse.nt">kgdse.nt</a> (N-Triples)${m.triples ? `, ${fmt(m.triples)} triples` : ''}</li>
      <li><a href="rdf/kgdse-vocab.ttl">Vocabulary</a> (<code>${W3}vocab#</code>)</li>
      <li><a href="rdf/kgdse-shapes.ttl">SHACL shapes</a></li>
      <li><code>${W3}</code> returns the graph to clients that ask for Turtle or N-Triples</li></ul></div>
    <div class="card"><h3>Tables and queries</h3><ul>
      <li>CSV exports (records, datasets, reports): with each <a href="${GH}/releases">release</a> and on <a href="https://doi.org/${DOI}">Zenodo</a></li>
      <li>The current dataset list, filtered as you like: ${link('datasets', 'Datasets')} page, "Download list"</li>
      <li>Eight competency queries: <a href="${GH}/tree/main/queries">queries/</a>; run them on the ${link('query', 'Query')} page</li></ul></div>
  </div>
  <h2>Releases</h2>
  <div class="tablewrap"><table><thead><tr><th>Version</th><th>Date</th><th class="num">Records</th><th class="num">Datasets</th><th class="num">Triples</th><th>Archive</th></tr></thead><tbody>
    <tr><td>${esc(m.version)}</td><td>${esc(m.built)}</td><td class="num">${fmt(m.records)}</td><td class="num">${fmt(m.datasets)}</td>
      <td class="num">${m.triples ? fmt(m.triples) : ''}</td><td><a href="https://doi.org/${DOI}">doi:${DOI}</a></td></tr>
  </tbody></table></div>
  <p class="small muted">Each release keeps all identifiers; changes are listed in <a href="${GH}/blob/main/CHANGELOG.md">CHANGELOG.md</a>.</p>
  ${citeBox('', '')}`;
}

/* ---------- about ---------- */
function about() {
  const m = S.meta;
  view.innerHTML = `<h1>About KG-DSE</h1>
  <p class="lead">KG-DSE records how datasets are used in knowledge graph research, one documented use at a time, with the place in the paper that shows it.</p>
  <div class="grid2">
    <div class="card"><h3>What is in it</h3><ul>
      <li>${fmt(m.records)} dataset-use records from ${fmt(m.studies)} studies, each with its evidence location (section, table, figure and page)</li>
      <li>${fmt(m.datasets)} datasets and ${fmt(m.variants)} variants, each described in 14 fields with the source of every value</li>
      <li>${fmt(m.categories)} research categories and ${fmt(m.subtasks)} subtasks with written coding rules</li>
      <li>The role of each dataset in the study, the version if stated, and limitations reported by the authors, kept apart from the reviewer's own observations</li></ul></div>
    <div class="card"><h3>How it was built</h3><ul>
      <li>Records were identified with ResearchRabbit (keyword searches and related-paper discovery), plus whole proceedings volumes when a record was a chapter</li>
      <li>No title or abstract screening: all ${fmt(m.reports_assessed)} retrieved reports were assessed in full text</li>
      <li>Included: a study that documents the use of a dataset and has a knowledge graph component (${fmt(m.included)} reports); ${fmt(m.excluded)} excluded with a reason</li>
      <li>Subtask codes checked by a blind recoding of 100 records</li></ul></div>
  </div>
  <h2>Limits</h2>
  <p>The corpus reflects how it was assembled: the search phrases cover some categories better than others, and screening whole proceedings volumes weights it
  towards ESWC, ISWC and CCKS. Statements describe this corpus of ${fmt(m.studies)} studies, not knowledge graph research as a whole.
  Where a record names several datasets, its role, version and limitation fields belong to the record and may concern only some of them.</p>
  <h2>Corrections and contributions</h2>
  <p>Found an error? <a href="${GH}/issues/new?template=correction.md">Report it</a> with the record or dataset identifier and the page of the paper that shows it.</p>
  <p>Know a study that uses a dataset for a knowledge graph task? <a href="${GH}/issues/new?template=suggest-study.yml">Suggest it</a>, with the datasets it uses and the pages that show the use.
  A dataset is added only through a study that uses it. Suggestions are reviewed against the same inclusion rules as the systematic search and added in the next release,
  marked as community submissions so they stay separate from the records found by the search.</p>
  <p> The GATE Institute (Sofia University) maintains KG-DSE, with a release planned each year.</p>
  <h2>People</h2>
  <p>Boniface Chukwuemeka Godwin and Petar Tomov, GATE Institute, Sofia University.</p>
  ${citeBox('', '')}`;
}

/* ---------- query (SPARQL in the browser, Oxigraph WebAssembly) ---------- */
const CQS = [['cq1', 'Datasets used for a subtask, with studies and evidence'], ['cq2', 'Categories, roles and variants of one dataset'],
  ['cq3', 'Datasets with author-reported limitations'], ['cq4', 'Dataset uses that report no version'], ['cq5', 'Datasets introduced in the corpus and reused'],
  ['cq6', 'Categories relying on few distinct datasets'], ['cq7', 'Closed or proprietary datasets'], ['cq8', 'Where to obtain a dataset']];
let STORE = null, storeLoading = null;
function queryPage() {
  view.innerHTML = `<h1>Query the graph</h1>
  <p class="muted">Run SPARQL over the whole graph in your browser. The first run downloads the compressed graph and a query engine
  (<a href="https://github.com/oxigraph/oxigraph">Oxigraph</a>), under 4 MB in all; nothing is sent to a server.</p>
  <div class="controls"><select id="ex" aria-label="Example query"><option value="">Load an example...</option>${CQS.map(([k, t]) => `<option value="${k}">${k.toUpperCase()}: ${esc(t)}</option>`).join('')}</select></div>
  <textarea id="sq" spellcheck="false" aria-label="SPARQL query">PREFIX kd: <https://w3id.org/kgdse/vocab#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?dataset (COUNT(DISTINCT ?study) AS ?studies) WHERE {
  ?r kd:recordStatus "active" ;
     kd:subtask <https://w3id.org/kgdse/subtask/CMP-01> ;
     kd:usesDataset ?d ; kd:study ?study .
  ?d rdfs:label ?dataset .
} GROUP BY ?dataset ORDER BY DESC(?studies) LIMIT 20</textarea>
  <div class="bar-row"><span><button type="button" class="btn primary" id="run">Run query</button> <button type="button" class="btn small" id="qcsv" disabled>Download results (CSV)</button></span>
    <span class="status" id="st" aria-live="polite"></span></div>
  <div id="res"></div>`;
  const el = id => document.getElementById(id);
  let last = null;
  el('ex').addEventListener('change', e => { if (!e.target.value) return;
    fetch('queries/' + e.target.value + '.rq').then(r => r.text()).then(t => el('sq').value = t).catch(() => el('st').textContent = 'Could not load the example.'); });
  el('run').addEventListener('click', async () => {
    el('run').disabled = true; el('res').innerHTML = '';
    try {
      if (!STORE) {
        el('st').textContent = 'Loading the query engine and the graph...';
        storeLoading = storeLoading || (async () => {
          const ox = await import('./vendor/oxigraph/web.js'); await ox.default();
          let ttl;
          try {  // compressed copy first (about 1 MB), plain Turtle as fallback
            const gz = await fetch('rdf/kgdse.ttl.gz');
            if (!gz.ok || typeof DecompressionStream === 'undefined') throw new Error('no gzip');
            ttl = await new Response(gz.body.pipeThrough(new DecompressionStream('gzip'))).text();
          } catch (e) { ttl = await (await fetch('rdf/kgdse.ttl')).text(); }
          const st = new ox.Store(); st.load(ttl, { format: 'text/turtle', base_iri: W3 }); return st;
        })();
        STORE = await storeLoading;
      }
      el('st').textContent = 'Running...';
      const t0 = performance.now();
      const res = STORE.query(el('sq').value);
      const ms = Math.round(performance.now() - t0);
      if (typeof res === 'boolean') { el('res').innerHTML = `<div class="card"><b>${res}</b></div>`; el('st').textContent = `ASK answered in ${ms} ms`; last = null; }
      else if (Array.isArray(res) && res.length && !(res[0] instanceof Map)) {
        el('res').innerHTML = `<pre>${esc(res.slice(0, 500).map(q => q.toString()).join('\n'))}</pre>`; el('st').textContent = `${fmt(res.length)} triples in ${ms} ms`; last = null;
      } else {
        const rows = Array.from(res), vars = rows.length ? [...rows[0].keys()] : [];
        rows.forEach(b => b.forEach((_, k) => { if (!vars.includes(k)) vars.push(k); }));
        const cell = t => { if (!t) return ''; const v = t.value; if (t.termType === 'NamedNode') {
          const m2 = v.startsWith(W3) && v.slice(W3.length).match(/^(dataset|record|subtask|category|report|study|variant)\/(.+)$/);
          return m2 ? link(m2[1] + '/' + m2[2], v.slice(W3.length)) : url(v); } return esc(v); };
        last = { vars, rows: rows.map(b => vars.map(v => b.get(v) ? b.get(v).value : '')) };
        el('res').innerHTML = `<div class="tablewrap"><table><thead><tr>${vars.map(v => `<th>${esc(v)}</th>`).join('')}</tr></thead><tbody>
          ${rows.slice(0, 1000).map(b => `<tr>${vars.map(v => `<td>${cell(b.get(v))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          ${rows.length > 1000 ? '<p class="small muted">Showing the first 1,000 rows; the CSV has all of them.</p>' : ''}`;
        el('st').textContent = `${fmt(rows.length)} rows in ${ms} ms`;
      }
      el('qcsv').disabled = !last;
    } catch (e) { el('st').innerHTML = `<span class="err">${esc(e.message || e)}</span>`; storeLoading = STORE ? storeLoading : null; }
    el('run').disabled = false;
  });
  el('qcsv').addEventListener('click', () => last && downloadCSV('kgdse-query.csv', last.vars, last.rows));
}

function notFound(kind, id) { view.innerHTML = `<h1>Not found</h1><p>No ${esc(kind)} with identifier ${esc(id)}.</p><p>${link('', 'Back to the overview')}</p>`; }

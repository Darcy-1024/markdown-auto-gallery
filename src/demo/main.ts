import './style.css';
import { projectGallery } from '../index.ts';
import type { GalleryPhoto, MarkdownGalleryDocument, ProjectionOptions } from '../index.ts';

const cdn = 'https://cdn.gallery.example/';
const presets: { name: string; docs: MarkdownGalleryDocument[] }[] = [
  { name: 'Travel notes', docs: [
    { id: 'travel', path: 'notes/travel.md', body: `---
title: Along the coast
album: Field notes
date: 2026-06-18
---
# A weekend on the coast

[grid]
![Morning tide](${cdn}coast.jpg "Morning tide")
![The headland](${cdn}headland.webp)
![Quiet water](${cdn}water.png)
[/grid]

One more look at the coast:
![Tide, again](${cdn}coast.jpg)
<Image src="${cdn}dunes.jpg" alt="Wind across the dunes" />
![An alternate copy](${cdn}mirror-coast.jpg)
` },
    { id: 'hills', path: 'notes/hills.mdx', body: `---
title: Beyond the hills
album: Field notes
date: 2026-09-12
---
![A path uphill](${cdn}hills.jpg)
![Quiet water](${cdn}water.png)
![Overlook][ridge]

[ridge]: ${cdn}ridge.webp "Overlook"` },
  ] },
  { name: 'Draft / encrypted', docs: [
    { id: 'public', body: `---\ntitle: Open journal\n---\n![Open landscape](${cdn}hills.jpg)` },
    { id: 'draft', body: `---\ntitle: Unfinished notes\ndraft: true\n---\n![Draft landscape](${cdn}dunes.jpg)` },
    { id: 'locked', body: `---\ntitle: Locked journal\nencrypted: true\n---\n![Locked landscape](${cdn}coast.jpg)` },
  ] },
  { name: 'Code & unsafe URLs', docs: [
    { id: 'stress', path: 'notes/stress.mdx', body: `---
title: Scanner stress test
---
![Allowed](${cdn}ridge.webp)

\`\`\`md
![Fenced](${cdn}hidden.jpg)
\`\`\`
<!-- ![Comment](${cdn}hidden.jpg) -->
{/* <Image src="${cdn}hidden.jpg" /> */}
\`![Inline code](${cdn}hidden.jpg)\`

![Private](/private/hidden.png)
![Query](${cdn}water.png?size=400)
![Traversal](../../../secret.jpg)
![HTTP](http://example.com/image.jpg)
![Data](data:image/png;base64,AAAA)
![Relative](./assets/chart.png)` },
  ] },
  { name: 'Multi-doc portfolio', docs: [
    { id: 'coast', body: `---\ntitle: Coastal study\nalbum: Landscapes\ndate: 2026-01-12\n---\n![Coast](${cdn}coast.jpg)\n![Dunes](${cdn}dunes.jpg)` },
    { id: 'geometry', body: `---\ntitle: Color studies\nalbum: Abstract\ndate: 2026-05-11\n---\n<Figure src="${cdn}geometry.png" alt="Color study" />\n![Shapes](${cdn}shapes.jpg)` },
    { id: 'ridge', body: `---\ntitle: Ridge study\nalbum: Landscapes\ndate: 2026-03-08\n---\n![Ridge](${cdn}ridge.webp)\n![Coast](${cdn}mirror-coast.jpg)` },
  ] },
];

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header class="topbar"><div class="brand"><span class="logo">▧</span><span>markdown<span class="accent">/</span>gallery <small>v0.1.0</small></span></div>
    <button id="theme" type="button" aria-label="Toggle color theme">◐ Theme</button></header>
  <main>
    <section class="intro"><div><p class="eyebrow">INTERACTIVE PLAYGROUND</p><h1>From Markdown to<br><em>your gallery.</em></h1><p>Edit your documents and see image extraction, filtering, and deduplication happen live.</p></div><div class="tagline"><span class="dot"></span> Live projection · runs locally</div></section>
    <nav class="presets" aria-label="Example presets" id="presets"></nav>
    <section class="workspace">
      <div class="panel editor"><div class="panel-head"><div><h2>Documents</h2><p>Markdown / MDX</p></div><button id="add" type="button">＋ Add document</button></div>
        <div class="document-tabs" id="tabs"></div>
        <label class="path-label">Document path <input id="path" spellcheck="false" placeholder="notes/post.md"></label>
        <textarea id="body" spellcheck="false" aria-label="Markdown or MDX source"></textarea>
        <div class="editor-foot"><span id="lines"></span><button id="remove" type="button">Remove document</button></div>
      </div>
      <section class="panel controls"><div class="panel-head"><div><h2>Projection settings</h2><p>Control what appears in the gallery</p></div></div>
        <label>Group by<select id="group"><option value="album">Album</option><option value="source">Source document</option><option value="none">No grouping</option></select></label>
        <label>Photo order<select id="sort"><option value="appearance">Appearance</option><option value="date-desc">Newest first</option><option value="date-asc">Oldest first</option><option value="src-asc">URL (A–Z)</option><option value="title-asc">Title (A–Z)</option></select></label>
        <div class="toggles"><label><input type="checkbox" id="draft"> Include drafts</label><label><input type="checkbox" id="encrypted"> Include encrypted / password protected</label><label><input type="checkbox" id="relative" checked> Allow relative URLs</label><label><input type="checkbox" id="query"> Allow query strings</label></div>
      </section>
    </section>
    <section class="stats" id="stats" aria-live="polite"></section>
    <section class="gallery-section"><div class="section-head"><h2>Projected gallery</h2><span id="gallery-count"></span></div><div id="gallery"></div></section>
    <section class="bottom"><div class="panel diagnostics"><div class="panel-head"><div><h2>Diagnostics</h2><p>Rejected URLs and skipped documents</p></div></div><div id="diagnostics"></div></div>
      <div class="panel inspector"><div class="panel-head"><div><h2>Gallery JSON</h2><p>Inspect the projected result</p></div><button id="copy" type="button">Copy JSON</button></div><pre id="json" tabindex="0"></pre></div></section>
    <footer>markdown-auto-gallery · MIT · TypeScript</footer>
  </main>`;

function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}
function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

// These illustrations are only used for the reserved example CDN in this demo.
const palettes = [
  ['#dce7cb', '#e0a263', '#527d83', '#24494e'],
  ['#e7d9bc', '#f4b66e', '#a78065', '#4c695f'],
  ['#adc8d3', '#e9dba1', '#6587a2', '#335b65'],
  ['#e6d8ea', '#f1af91', '#9d718b', '#5a546f'],
];
function previewUrl(src: string): string {
  if (!src.startsWith(cdn)) return src;
  const filename = src.slice(cdn.length).split(/[?#]/)[0].replace('mirror-coast', 'coast');
  const hash = [...filename].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 0);
  const [sky, sun, distant, foreground] = palettes[hash % palettes.length];
  const position = 140 + hash % 320;
  const abstract = /geometry|shapes/.test(filename);
  const shapes = abstract
    ? `<rect x="85" y="52" width="220" height="270" rx="110" fill="${distant}"/><circle cx="400" cy="178" r="135" fill="${sun}"/><path d="M210 360L420 30 610 360Z" fill="${foreground}" opacity=".84"/>`
    : `<circle cx="${position}" cy="100" r="53" fill="${sun}"/><path d="M0 238L105 143 210 220 342 119 480 229 603 145 640 191V360H0Z" fill="${distant}"/><path d="M0 274Q150 190 305 285T640 235V360H0Z" fill="${foreground}"/><path d="M0 320Q180 261 352 324T640 300V360H0Z" fill="${sky}" opacity=".48"/><g stroke="${sky}" opacity=".6" stroke-width="2"><path d="M24 305H127M182 330H280M445 289H530M510 344H620"/></g>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="${sky}"/>${shapes}</svg>`);
}

let docs: MarkdownGalleryDocument[] = [];
let activeDoc = 0;
let activePreset = 0;
let nextId = 1;
let json = '';
const editor = element<HTMLTextAreaElement>('body');
const pathInput = element<HTMLInputElement>('path');

function loadPreset(index: number): void {
  activePreset = index;
  docs = presets[index].docs.map(doc => ({ ...doc }));
  activeDoc = 0;
  element('presets').innerHTML = presets.map((preset, i) => `<button type="button" data-preset="${i}" class="${i === index ? 'active' : ''}" aria-pressed="${i === index}">${preset.name}</button>`).join('');
  syncEditor();
}

function syncEditor(): void {
  editor.value = docs[activeDoc].body;
  pathInput.value = docs[activeDoc].path ?? '';
  render();
}

function photoCard(photo: GalleryPhoto): string {
  const title = photo.titles[0] || photo.alts[0] || photo.src.split('/').at(-1) || photo.src;
  return `<article class="photo"><div class="thumbnail"><img src="${escapeHtml(previewUrl(photo.src))}" alt="${escapeHtml(photo.alts[0] ?? title)}" loading="lazy" referrerpolicy="no-referrer"><span class="image-fallback" hidden>Image unavailable</span></div>
    <div class="photo-info"><h3>${escapeHtml(title)}</h3><p class="url" title="${escapeHtml(photo.src)}">${escapeHtml(photo.src)}</p><div class="pills">${photo.sources.map(source => `<span>${escapeHtml(source)}</span>`).join('')}${photo.inGrid ? '<span class="grid-pill">[grid]</span>' : ''}${photo.deduplicatedBy ? `<span class="dedup-pill">${photo.deduplicatedBy === 'sha256' ? 'SHA-256' : 'URL'} · ×${photo.occurrences}</span>` : ''}</div></div></article>`;
}

function render(): void {
  const options: ProjectionOptions = {
    groupBy: element<HTMLSelectElement>('group').value as ProjectionOptions['groupBy'],
    sortBy: element<HTMLSelectElement>('sort').value as ProjectionOptions['sortBy'],
    includeDrafts: element<HTMLInputElement>('draft').checked,
    includeEncrypted: element<HTMLInputElement>('encrypted').checked,
    allowRelative: element<HTMLInputElement>('relative').checked,
    allowQuery: element<HTMLInputElement>('query').checked,
    sha256BySrc: { [cdn + 'coast.jpg']: 'a'.repeat(64), [cdn + 'mirror-coast.jpg']: 'a'.repeat(64) },
  };
  const result = projectGallery(docs, options);
  element('tabs').innerHTML = result.documents.map(({ document }, i) => `<button type="button" data-doc="${i}" class="${i === activeDoc ? 'active' : ''}" aria-pressed="${i === activeDoc}">${escapeHtml(document.title || document.id || 'Document ' + (i + 1))}</button>`).join('');
  element('lines').textContent = `${editor.value.split('\n').length} lines · ${editor.value.length} characters`;
  element<HTMLButtonElement>('remove').disabled = docs.length === 1;
  const stats = result.stats;
  element('stats').innerHTML = [
    ['Included docs', stats.includedDocuments], ['Skipped docs', stats.skippedDocuments],
    ['Accepted photos', stats.acceptedPhotos], ['Deduplicated', stats.deduplicated], ['Rejected', stats.rejected],
  ].map(([label, count]) => `<div class="stat"><span>${label}</span><strong>${count}</strong></div>`).join('');
  element('gallery-count').textContent = `${stats.acceptedPhotos} unique photos`;
  const gallery = element('gallery');
  gallery.innerHTML = !result.photos.length ? '<p class="empty">No public images match your settings.</p>' :
    options.groupBy === 'none' ? `<div class="photos">${result.photos.map(photoCard).join('')}</div>` :
    result.albums.map(album => `<div class="album"><h3>${escapeHtml(album.title)} <span>${album.photos.length}</span></h3><div class="photos">${album.photos.map(photoCard).join('')}</div></div>`).join('');
  for (const img of gallery.querySelectorAll('img')) {
    const fallback = () => { img.hidden = true; (img.nextElementSibling as HTMLElement).hidden = false; };
    img.addEventListener('error', fallback, { once: true });
    if (img.complete && !img.naturalWidth) fallback();
  }
  const rows = [
    ...result.rejected.map(item => [item.sourceId, item.src || '(empty URL)', item.reason]),
    ...result.documents.filter(doc => doc.skippedReason).map(doc => [doc.document.title ?? doc.document.id ?? 'Document', '—', doc.skippedReason!]),
  ];
  element('diagnostics').innerHTML = rows.length ? `<div class="table-scroll"><table><thead><tr><th>Source</th><th>URL</th><th>Reason</th></tr></thead><tbody>${rows.map(row => '<tr>' + row.map(value => `<td>${escapeHtml(value)}</td>`).join('') + '</tr>').join('')}</tbody></table></div>` : '<p class="empty">No rejected images or skipped documents.</p>';
  json = JSON.stringify(result, null, 2);
  element('json').textContent = json;
}

element('presets').addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-preset]');
  if (button) loadPreset(Number(button.dataset.preset));
});
element('tabs').addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-doc]');
  if (button) { activeDoc = Number(button.dataset.doc); syncEditor(); }
});
editor.addEventListener('input', () => { docs[activeDoc].body = editor.value; render(); });
pathInput.addEventListener('input', () => { docs[activeDoc].path = pathInput.value; render(); });
element('add').addEventListener('click', () => {
  docs.push({ id: 'new-' + nextId++, body: '# Untitled document\n\n' });
  activeDoc = docs.length - 1;
  syncEditor();
  editor.focus();
});
element('remove').addEventListener('click', () => {
  if (docs.length <= 1) return;
  docs.splice(activeDoc, 1);
  activeDoc = Math.min(activeDoc, docs.length - 1);
  syncEditor();
});
for (const id of ['group', 'sort', 'draft', 'encrypted', 'relative', 'query']) element(id).addEventListener('change', render);
element('theme').addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'light' : 'dark';
});
element('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(json);
    element('copy').textContent = 'Copied!';
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(element('json'));
    selection?.removeAllRanges();
    selection?.addRange(range);
    element('copy').textContent = 'Selected JSON';
  }
  setTimeout(() => { element('copy').textContent = 'Copy JSON'; }, 1800);
});
loadPreset(activePreset);

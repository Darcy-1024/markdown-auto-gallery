/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  collectGalleryDocuments, extractMarkdownImages, isPublicImageUrl,
  normalizeImageSrc, normalizePosixPath, parseFrontmatter, projectAlbum, projectGallery,
} from './index.ts';

const url = (name: string) => 'https://images.example/' + name + '.png';
const image = (name: string) => `![${name}](${url(name)})`;
const accepted = (markdown: string) => extractMarkdownImages(markdown).images.map(ref => ref.src);

test('frontmatter parses supported YAML fields, BOM, CRLF, quotes, comments and tags', () => {
  const parsed = parseFrontmatter('\uFEFF---\r\ntitle: "A: title #1"\r\nalbum: \'Coast\'\r\ndraft: false # public\r\nencrypted: true\r\nexclude: yes\r\npassword: "secret"\r\npubDate: 2026-01-01\r\ntags: ["a, b", coast]\r\n---\r\nbody');
  assert.deepEqual(parsed, { hasFrontmatter: true, body: 'body', data: {
    title: 'A: title #1', album: 'Coast', draft: false, encrypted: true,
    exclude: true, password: 'secret', pubDate: '2026-01-01', tags: ['a, b', 'coast'],
  } });
  assert.deepEqual(parseFrontmatter('---\ntags:\n  - sea\n  - sky\ndate: 2026-03-01\n---\n').data, { tags: ['sea', 'sky'], date: '2026-03-01' });
  assert.deepEqual(parseFrontmatter('---\ntags: [sea, "sky, clouds", coast]\n---\n').data.tags, ['sea', 'sky, clouds', 'coast']);
  assert.equal(parseFrontmatter('# Title').hasFrontmatter, false);
});

test('frontmatter images and unfinished frontmatter never enter the body scan', () => {
  assert.deepEqual(accepted(`---\ntitle: ${image('hidden')}\n---\n${image('visible')}`), [url('visible')]);
  assert.deepEqual(accepted(`---\ntitle: ${image('hidden')}`), []);
});

test('fenced code honors fence character, length, and closing whitespace', () => {
  const markdown = ['````md', image('hidden1'), '```', image('hidden2'), '~~~~', image('hidden3'), '`````', image('visible1'), '~~~', image('hidden4'), '~~~ trailing', image('hidden5'), '~~~~', image('visible2')].join('\n');
  assert.deepEqual(accepted(markdown), [url('visible1'), url('visible2')]);
});

test('indented code and inline code spans of different lengths are ignored', () => {
  const markdown = ['    ' + image('space'), '\t' + image('tab'), '`` ' + image('multi') + ' ` ``', '`' + image('inline') + '` ' + image('visible'), 'unmatched ` ' + image('also-visible')].join('\n');
  assert.deepEqual(accepted(markdown), [url('visible'), url('also-visible')]);
});

test('HTML and JSX comments, pre/code blocks, and escaped image markers are ignored', () => {
  const markdown = ['<!--', image('comment'), '-->', '{/* ' + image('jsx') + ' */}', '<pre class="example">' + image('pre') + '</pre>', '<CODE>' + image('code') + '</CODE>', '\\' + image('escaped'), image('visible')].join('\n');
  assert.deepEqual(accepted(markdown), [url('visible')]);
});

test('unclosed comments and pre blocks consume the remaining document', () => {
  for (const start of ['<!--', '{/*', '<pre>']) assert.deepEqual(accepted(image('visible') + '\n' + start + image('hidden')), [url('visible')]);
});

test('grid state tracks images and ignores marker text inside code', () => {
  const { images } = extractMarkdownImages(`[grid]\n${image('one')}\n\`[/grid]\`\n<Image src="${url('two')}" />\n[/grid]\n${image('three')}`);
  assert.deepEqual(images.map(ref => ref.inGrid), [true, true, false]);
});

test('reference and collapsed images resolve case-insensitive forward definitions', () => {
  const { images } = extractMarkdownImages(`![Sea][PHOTO]\n![Wave][]\n![missing][x]\n[photo]: <${url('sea')}> "A sea"\n[wave]: ${url('wave')} 'A wave'`);
  assert.deepEqual(images.map(ref => [ref.src, ref.title]), [[url('sea'), 'A sea'], [url('wave'), 'A wave']]);
});

test('reference definitions in fences and comments are ignored, first definition wins', () => {
  const markdown = ['![hidden][code]', '![hidden][comment]', '![yes][ok]', '```', '[code]: ' + url('code'), '```', '<!--', '[comment]: ' + url('comment'), '-->', '[ok]: ' + url('first'), '[ok]: ' + url('second')].join('\n');
  assert.deepEqual(accepted(markdown), [url('first')]);
});

test('inline images handle nested brackets, parentheses, angle destinations and titles', () => {
  const { images } = extractMarkdownImages('![Plot [1]](./chart(1).png "Chart title")\n![Other](<https://images.example/a(b).png> \'Other title\')');
  assert.deepEqual(images.map(ref => [ref.src, ref.alt, ref.title]), [
    ['./chart(1).png', 'Plot [1]', 'Chart title'], ['https://images.example/a(b).png', 'Other', 'Other title'],
  ]);
});

test('HTML images accept multiline and quoted or unquoted attributes', () => {
  const { images } = extractMarkdownImages(`<IMG\n title="a > b" alt='A &amp; B'\n src=${url('one')}>\n<img src='${url('two')}' alt=second>`);
  assert.deepEqual(images.map(ref => [ref.src, ref.alt, ref.title]), [[url('one'), 'A & B', 'a > b'], [url('two'), 'second', undefined]]);
});

test('MDX supports configured components and literal sources, ignoring expressions', () => {
  const markdown = `<Image src="${url('one')}" /> <Figure src='${url('two')}' /> <Image src={dynamic} other={ "src='fake.png'" } /> <Custom src="${url('custom')}" />`;
  assert.deepEqual(accepted(markdown), [url('one'), url('two')]);
  assert.deepEqual(extractMarkdownImages(markdown, { jsxComponents: ['Custom'] }).images.map(ref => ref.src), [url('custom')]);
});

test('draft, encrypted, password and excluded documents are skipped with explicit overrides', () => {
  const body = image('photo');
  for (const [doc, reason, override] of [
    [{ body, draft: true }, 'draft', { includeDrafts: true }],
    [{ body: '---\nencrypted: true\n---\n' + body }, 'encrypted', { includeEncrypted: true }],
    [{ body, frontmatter: { password: 'secret' } }, 'password', { includeEncrypted: true }],
    [{ body, exclude: true }, 'excluded', { includeExcluded: true }],
  ] as const) {
    assert.equal(extractMarkdownImages(doc).skippedReason, reason);
    assert.equal(extractMarkdownImages(doc, override).images.length, 1);
  }
  assert.equal(extractMarkdownImages({ body, password: '  ' }).images.length, 1);
  assert.equal(extractMarkdownImages({ body: '---\ndraft: true\n---\n' + body, draft: false }).skippedReason, 'draft');
});

test('excluded document paths and patterns are configurable', () => {
  const doc = { path: 'notes/archive.md', body: image('photo') };
  assert.equal(extractMarkdownImages(doc, { excludedPaths: [doc.path] }).skippedReason, 'excluded');
  assert.equal(extractMarkdownImages(doc, { excludedPathPatterns: [/archive/g] }).skippedReason, 'excluded');
  assert.equal(extractMarkdownImages(doc, { excludedPaths: [doc.path], includeExcluded: true }).images.length, 1);
});

test('public URL validation fails closed for protocols, credentials, controls and private segments', () => {
  for (const src of ['', '//host/a.png', 'javascript:a.png', 'data:image/png,a.png', 'blob:https://host/a.png', 'file:///a.png', 'http://host/a.png', 'https://user:pass@host/a.png', 'https://@host/a.png', 'https://host/a.PNG\u007f', '/a\\b.png', '/api/a.png', '/__managed-media/a.png', '/__admin_media/a.png', '/private/a.png', '/previews/a.png', '/PROTECTED/a.png', 'https://host/private/../a.png', '/a.svg', '/a.png?size=1', '/a.png#hash', '/a%20b.png']) assert.equal(isPublicImageUrl(src), false, src);
  for (const src of ['/a.PNG', './a.jpg', 'a.avif', 'https://HOST/a.webp', '/a.gif', '/a.jpeg']) assert.equal(isPublicImageUrl(src), true, src);
});

test('safety opt-ins remain independent and encoding cannot disguise protected paths', () => {
  assert.equal(isPublicImageUrl('http://host/a.png', { allowHttp: true }), true);
  assert.equal(isPublicImageUrl('/a.png?size=1', { allowQuery: true }), true);
  assert.equal(isPublicImageUrl('/a.png#hero', { allowHash: true }), true);
  assert.equal(isPublicImageUrl('/a%20b.png', { allowEncoded: true }), true);
  assert.equal(isPublicImageUrl('/%70rivate/a.png', { allowEncoded: true }), false);
  assert.equal(isPublicImageUrl('/%252e%252e/a.png', { allowEncoded: true }), false);
  assert.equal(isPublicImageUrl('/a.svg', { extensions: ['svg'] }), true);
  assert.equal(isPublicImageUrl('/a.png', { allowRelative: false }), false);
  assert.equal(isPublicImageUrl('/team/a.png', { excludedPathPatterns: [/\/team\//] }), false);
});

test('relative paths normalize against document directory and traversal is rejected', () => {
  assert.equal(normalizePosixPath('/notes//2026/../assets/./a.png'), '/notes/assets/a.png');
  assert.equal(normalizeImageSrc('../assets/a.png', { baseDir: 'notes/2026' }), 'notes/assets/a.png');
  assert.equal(normalizeImageSrc('../../a.png', { baseDir: 'notes' }), undefined);
  assert.equal(normalizeImageSrc('https://HOST.example/a/../b.png'), 'https://host.example/b.png');
  assert.equal(normalizeImageSrc('a/%2e%2e/b.png', { allowEncoded: true }), 'b.png');
  assert.equal(normalizeImageSrc('./javascript:photo.png'), undefined);
  assert.equal(normalizeImageSrc('a.png', { baseDir: '/%70rivate', allowEncoded: true }), undefined);
  const result = extractMarkdownImages({ path: 'notes/2026/a.md', body: '![yes](../a.png) ![no](../../../a.png)' });
  assert.equal(result.images[0].normalizedSrc, 'notes/a.png');
  assert.equal(result.rejected[0].reason, 'path-traversal');
});

test('rejections preserve source, alt and reason while accepted occurrences remain ordered', () => {
  const result = extractMarkdownImages({ id: 'post', body: `${image('a')} ![unsafe](/private/no.png) ${image('b')}` });
  assert.deepEqual(result.images.map(ref => ref.order), [0, 2]);
  assert.deepEqual(result.rejected[0], { src: '/private/no.png', reason: 'excluded-path', sourceId: 'post', alt: 'unsafe', order: 1 });
});

test('SHA-256 and URL deduplication aggregate metadata and prefer safe canonical URLs', () => {
  const digest = 'a'.repeat(64);
  const refs = [
    { src: url('one'), source: 'First', sourceId: '1', album: 'A', alt: 'One' },
    { src: url('one'), source: 'Second', sourceId: '2', album: 'B', title: 'Title', sha256: digest },
    { src: url('two'), source: 'Third', sourceId: '3', album: 'B', inGrid: true },
    { src: url('only'), source: 'First' }, { src: url('only'), source: 'Second' },
  ];
  const photos = projectAlbum(refs, { sha256BySrc: new Map([[url('two'), digest]]), canonicalUrlsBySha256: { [digest]: url('canonical') } });
  assert.deepEqual(photos[0], { src: url('canonical'), sha256: digest, sources: ['First', 'Second', 'Third'], sourceIds: ['1', '2', '3'], albums: ['A', 'B'], alts: ['One'], titles: ['Title'], occurrences: 3, inGrid: true, order: 0, deduplicatedBy: 'sha256' });
  assert.equal(photos[1].deduplicatedBy, 'url');
  assert.equal(projectAlbum(refs, { canonicalUrlsBySha256: { [digest]: '/private/canonical.png' } })[0].src, url('one'));
});

test('resolveSha256 and normalized URL identity connect equivalent references', () => {
  const photos = projectAlbum([{ src: './a.png', normalizedSrc: 'notes/a.png' }, { src: 'notes/a.png' }, { src: url('a') }], {
    resolveSha256: ref => ref.src === 'notes/a.png' || ref.src === url('a') ? 'digest' : undefined,
  });
  assert.equal(photos.length, 1);
  assert.equal(photos[0].occurrences, 3);
});

const docs = [
  { id: 'first', body: `---\ntitle: First\nalbum: B\ndate: 2026-01-01\n---\n${image('z')}\n${image('shared')}` },
  { id: 'second', body: `---\ntitle: Second\nalbum: A\npubDate: 2026-05-01\n---\n${image('a')}\n${image('shared')}\n![bad](/private/a.png)` },
  { id: 'draft', draft: true, body: image('hidden') },
];

test('gallery groups by album or source without duplicating global photos', () => {
  const result = projectGallery(docs);
  assert.deepEqual(result.albums.map(album => [album.id, album.photos.length]), [['B', 2], ['A', 2]]);
  assert.equal(result.photos.length, 3);
  assert.deepEqual(projectGallery(docs, { groupBy: 'source' }).albums.map(album => [album.id, album.title]), [['first', 'First'], ['second', 'Second']]);
  assert.deepEqual(projectGallery(docs, { groupBy: 'none' }).albums, []);
  assert.equal(projectGallery([image('a')], { defaultAlbum: 'New' }).albums[0].id, 'New');
  assert.equal(projectGallery(docs, { resolveAlbum: doc => doc.title }).albums[0].id, 'First');
});

test('sort options order photos and albums deterministically', () => {
  assert.deepEqual(projectGallery(docs, { sortBy: 'appearance' }).photos.map(photo => photo.src), [url('z'), url('shared'), url('a')]);
  assert.deepEqual(projectGallery(docs, { sortBy: 'date-desc' }).photos.map(photo => photo.src), [url('shared'), url('a'), url('z')]);
  assert.deepEqual(projectGallery(docs, { sortBy: 'date-asc' }).photos.map(photo => photo.src), [url('z'), url('shared'), url('a')]);
  assert.deepEqual(projectGallery(docs, { sortBy: 'src-asc' }).photos.map(photo => photo.src), [url('a'), url('shared'), url('z')]);
  assert.deepEqual(projectGallery(docs, { sortBy: 'title-asc' }).photos.map(photo => photo.src), [url('a'), url('shared'), url('z')]);
  assert.deepEqual(projectGallery(docs, { albumSort: 'title-asc' }).albums.map(album => album.id), ['A', 'B']);
  assert.deepEqual(projectGallery([...docs, { body: image('extra'), album: 'A' }], { albumSort: 'count-desc' }).albums.map(album => album.id), ['A', 'B']);
});

test('projection statistics count accepted occurrences, unique photos, skips and rejections', () => {
  assert.deepEqual(projectGallery(docs).stats, {
    includedDocuments: 2, skippedDocuments: 1, acceptedImages: 4, acceptedPhotos: 3, deduplicated: 1, rejected: 1,
  });
  assert.equal(collectGalleryDocuments([image('a'), image('b')])[1].document.id, 'document-2');
  assert.equal(projectGallery([]).photos.length, 0);
});

English | [简体中文](./README.zh-CN.md)

# markdown-auto-gallery

[![CI](https://github.com/Darcy-1024/markdown-auto-gallery/actions/workflows/ci.yml/badge.svg)](https://github.com/Darcy-1024/markdown-auto-gallery/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-2ea44f?logo=githubpages&logoColor=white)](https://darcy-1024.github.io/markdown-auto-gallery/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

A zero-dependency TypeScript library that extracts images from Markdown/MDX content and projects them into deduplicated, grouped, and deterministically sorted photo galleries. It is pure TypeScript and runs identically in Node.js and browsers.

## Features

- **Zero runtime dependencies** — pure TypeScript with a single package entry point (`"."` → `./dist/lib/index.js`, types `./dist/lib/index.d.ts`), working identically in Node.js and browsers.
- **Markdown/MDX extraction** — inline images, reference-style and collapsed/shortcut references, angle-bracket destinations, titles, HTML `<img>`, and JSX components (`img`, `Image`, `Picture`, `Figure` by default, plus configurable `jsxComponents`).
- **`[grid]` support** — tracks `[grid]...[/grid]` blocks and marks extracted images with `inGrid` (markers inside code are ignored).
- **Skip non-content** — ignores fenced code blocks, indented code, inline code spans, HTML/JSX comments, `<pre>`/`<code>` blocks, escaped image markers, and frontmatter content.
- **Document filtering** — skips drafts, encrypted/password-protected documents, and excluded documents/paths/patterns unless explicitly included via options.
- **Fail-closed URL safety** — validates public image URLs by default (HTTPS only, no credentials, no query/hash/percent-encoding, no control characters, no private path segments, allowed extensions only, no path traversal). Opt-in flags are available for HTTP, query strings, hashes, encoding, and relative URLs.
- **POSIX relative path normalization** — resolves relative image sources safely against the document directory or a custom `baseDir`, normalizing separators and dot segments while rejecting traversal outside the root.
- **SHA-256 and URL deduplication** — merges references via union-find by digest and normalized URL, aggregates metadata, preserves first appearance, and prefers safe canonical URLs.
- **Album/source grouping and deterministic sorting** — group photos by album, source, or none; sort photos by appearance, date, source, or title; sort albums by appearance, count, or title.
- **Interactive demo** — a Vite playground for trying extraction and gallery projection in the browser.
- **Tested and automated** — 23 `node:test` tests plus GitHub Actions CI and GitHub Pages workflows.

## Live Demo

Try the interactive playground: **https://darcy-1024.github.io/markdown-auto-gallery/**

## Quick Start

Requires Node.js `^22.12.0 || >=24.0.0`.

Install the package:

```bash
npm install markdown-auto-gallery
```

Or run the interactive demo from source:

```bash
git clone https://github.com/Darcy-1024/markdown-auto-gallery.git
cd markdown-auto-gallery
npm install
npm run dev
```

Build the library and demo output (`dist/lib/index.js`, `dist/lib/index.d.ts`, and the demo bundle in `dist/`):

```bash
npm run build
```

## Usage

```ts
import {
  extractMarkdownImages,
  projectAlbum,
  projectGallery,
} from 'markdown-auto-gallery';

const docs = [
  {
    id: 'coast',
    path: 'notes/coast.md',
    body: `---
title: Coast
album: Travel
date: 2026-01-01
---
![Harbor](https://images.example/harbor.png)
[grid]
![Dunes](./assets/dunes.jpg)
[/grid]
`,
  },
  {
    id: 'draft-post',
    draft: true,
    body: '![Hidden](https://images.example/hidden.png)',
  },
];

const extraction = extractMarkdownImages(docs[0]);
// extraction.images: 2 accepted images
// extraction.images[1].normalizedSrc: 'notes/assets/dunes.jpg'
// extraction.images[1].inGrid: true

const gallery = projectGallery(docs, {
  groupBy: 'album',
  sortBy: 'date-desc',
});
// gallery.albums: [{ id: 'Travel', title: 'Travel', photos: [...] }]
// gallery.stats: {
//   includedDocuments: 1,
//   skippedDocuments: 1,
//   acceptedImages: 2,
//   acceptedPhotos: 2,
//   deduplicated: 0,
//   rejected: 0,
// }

const photos = projectAlbum(
  [
    { src: 'https://images.example/a.png', sha256: 'same', album: 'Travel' },
    { src: 'https://images.example/b.png', sha256: 'same', album: 'Travel' },
  ],
  { canonicalUrlsBySha256: { same: 'https://images.example/a.png' } },
);
// photos.length: 1, deduplicatedBy: 'sha256'
```

## API Reference

All exports are re-exported from the package entry point `markdown-auto-gallery`.

### Functions

| Function | Description |
| --- | --- |
| `parseFrontmatter(markdown: string): ParsedFrontmatter` | Parses supported top-level frontmatter fields without evaluating YAML tags or expressions. Handles BOM, CRLF, quoted values, comments, and tag lists; returns `hasFrontmatter` and the remaining `body`. |
| `isPublicImageUrl(src: string, options?: ImageSafetyOptions): boolean` | Returns `true` when `imageUrlRejection` finds no rejection reason for `src`. |
| `imageUrlRejection(src: string, options?: ImageSafetyOptions): string \| undefined` | Validates an image URL and returns `undefined` if safe, otherwise a rejection reason: `empty-url`, `unsafe-url`, `query-not-allowed`, `hash-not-allowed`, `encoding-not-allowed`, `protocol-not-allowed`, `relative-not-allowed`, `unsafe-encoding`, `excluded-path`, `unsafe-base-path`, `path-traversal`, `unsafe-normalized-path`, `credentials-not-allowed`, `invalid-extension`, or `invalid-url`. |
| `normalizeImageSrc(src: string, options?: ImageSafetyOptions): string \| undefined` | Validates `src` first, then returns a normalized URL or POSIX path (resolved against `baseDir` when relative), or `undefined` if unsafe. |
| `normalizePosixPath(path: string): string` | Normalizes POSIX separators and `.`/`..` dot segments while retaining unresolved leading parent segments. |
| `matchesPathPattern(path: string, patterns?: readonly PathPattern[]): boolean` | Returns `true` if `path` includes any string pattern or matches any `RegExp` pattern (global/sticky flags are ignored). |
| `extractMarkdownImages(input: string \| MarkdownGalleryDocument, options?: ExtractionOptions): ExtractionResult` | Parses frontmatter, evaluates skip rules, scans the body for Markdown/MDX/HTML/JSX images, validates and normalizes them, and returns accepted images and rejections with ordering. |
| `collectGalleryDocuments(docs: readonly (string \| MarkdownGalleryDocument)[], options?: ProjectionOptions): ExtractionResult[]` | Runs `extractMarkdownImages` on each document, assigning a fallback `id` (`document-1`, `document-2`, …) and resolving each accepted image's album (`resolveAlbum` → document `album` → `defaultAlbum` → `'automatic'`). |
| `projectAlbum(refs: readonly PhotoReference[], options?: ProjectionOptions): GalleryPhoto[]` | Validates and normalizes references, deduplicates connected references by SHA-256 digest and normalized URL using union-find, aggregates metadata, and sorts the resulting photos. |
| `projectGallery(docs: readonly (string \| MarkdownGalleryDocument)[], options?: ProjectionOptions): GalleryProjection` | Full pipeline: collects documents, extracts images, projects albums/photos, groups by album/source/none, computes sorting and statistics, and returns the projection. |

### Types

| Type | Definition |
| --- | --- |
| `Frontmatter` | `{ draft?: boolean; encrypted?: boolean; password?: string; exclude?: boolean; title?: string; album?: string; date?: string; pubDate?: string; tags?: string[] }` |
| `ParsedFrontmatter` | `{ data: Frontmatter; body: string; hasFrontmatter: boolean }` |
| `PathPattern` | `string \| RegExp` |
| `ImageSafetyOptions` | `{ allowHttp?: boolean; allowQuery?: boolean; allowHash?: boolean; allowEncoded?: boolean; allowRelative?: boolean; extensions?: readonly string[]; excludedPathPatterns?: readonly PathPattern[]; rejectPathTraversal?: boolean; baseDir?: string }` |
| `MarkdownGalleryDocument` | `{ id?: string; title?: string; path?: string; album?: string; body: string; publishedAt?: string; draft?: boolean; encrypted?: boolean; password?: string; exclude?: boolean; frontmatter?: Frontmatter }` |
| `ExtractionOptions` | `ImageSafetyOptions & { includeDrafts?: boolean; includeEncrypted?: boolean; includeExcluded?: boolean; excludedPaths?: readonly string[]; jsxComponents?: readonly string[] }` |
| `PhotoReference` | `{ src: string; normalizedSrc?: string; source?: string; sourceId?: string; album?: string; alt?: string; title?: string; sha256?: string; publishedAt?: string; inGrid?: boolean; order?: number }` |
| `ExtractedImage` | `PhotoReference & { normalizedSrc: string; source: string; sourceId: string; inGrid: boolean; order: number }` |
| `RejectedImage` | `{ src: string; reason: string; sourceId: string; alt?: string; order: number }` |
| `ExtractionResult` | `{ document: MarkdownGalleryDocument; skippedReason?: 'draft' \| 'encrypted' \| 'password' \| 'excluded'; images: ExtractedImage[]; rejected: RejectedImage[] }` |
| `PhotoSort` | `'appearance' \| 'date-desc' \| 'date-asc' \| 'src-asc' \| 'title-asc'` |
| `AlbumSort` | `'appearance' \| 'count-desc' \| 'title-asc'` |
| `ProjectionOptions` | `ExtractionOptions & { groupBy?: 'album' \| 'source' \| 'none'; sortBy?: PhotoSort; albumSort?: AlbumSort; defaultAlbum?: string; resolveAlbum?: (doc: MarkdownGalleryDocument) => string \| undefined; sha256BySrc?: ReadonlyMap<string, string> \| Readonly<Record<string, string>>; resolveSha256?: (ref: PhotoReference) => string \| undefined; canonicalUrlsBySha256?: ReadonlyMap<string, string> \| Readonly<Record<string, string>> }` |
| `GalleryPhoto` | `{ src: string; sha256?: string; sources: string[]; sourceIds: string[]; albums: string[]; alts: string[]; titles: string[]; occurrences: number; inGrid: boolean; deduplicatedBy?: 'sha256' \| 'url'; publishedAt?: string; order: number }` |
| `GalleryAlbum` | `{ id: string; title: string; photos: GalleryPhoto[] }` |
| `GalleryStats` | `{ includedDocuments: number; skippedDocuments: number; acceptedImages: number; acceptedPhotos: number; deduplicated: number; rejected: number }` |
| `GalleryProjection` | `{ albums: GalleryAlbum[]; photos: GalleryPhoto[]; documents: ExtractionResult[]; rejected: RejectedImage[]; stats: GalleryStats }` |

### Options and Defaults

**`ImageSafetyOptions`**

| Option | Default | Notes |
| --- | --- | --- |
| `allowHttp` | `false` | Allow `http://` URLs in addition to `https://`. |
| `allowQuery` | `false` | Allow `?` query strings. |
| `allowHash` | `false` | Allow `#` fragments. |
| `allowEncoded` | `false` | Allow percent-encoded characters; encoded private paths and nested escapes remain rejected. |
| `allowRelative` | `true` | When `false`, reject relative image paths. |
| `extensions` | `['png', 'avif', 'gif', 'webp', 'jpg', 'jpeg']` | Allowed image file extensions (case-insensitive; a leading dot is optional). |
| `excludedPathPatterns` | `[]` | Extra string or `RegExp` path patterns to reject. |
| `rejectPathTraversal` | `true` | Reject paths that escape the root. |
| `baseDir` | none | Base directory for resolving relative image paths. In `extractMarkdownImages`, defaults to the document's directory. |

Private path segments rejected by default (case-insensitive): `api`, `__managed-media`, `__admin_media`, `private`, `previews`, `protected`.

**`ExtractionOptions`** (extends `ImageSafetyOptions`)

| Option | Default | Notes |
| --- | --- | --- |
| `includeDrafts` | `false` | Include documents marked `draft`. |
| `includeEncrypted` | `false` | Include encrypted or password-protected documents. |
| `includeExcluded` | `false` | Include documents marked `exclude` or matched by `excludedPaths` / `excludedPathPatterns`. |
| `excludedPaths` | `[]` | Document paths to skip (normalized and compared exactly). |
| `jsxComponents` | `['img', 'Image', 'Picture', 'Figure']` | Component/tag names scanned for literal `src` attributes. |

**`ProjectionOptions`** (extends `ExtractionOptions`)

| Option | Default | Notes |
| --- | --- | --- |
| `groupBy` | `'album'` | `'album'`, `'source'`, or `'none'` (no albums). |
| `sortBy` | `'appearance'` | Photo sort: `'appearance'`, `'date-desc'`, `'date-asc'`, `'src-asc'`, or `'title-asc'`. |
| `albumSort` | `'appearance'` | Album sort: `'appearance'`, `'count-desc'`, or `'title-asc'`. |
| `defaultAlbum` | `'automatic'` | Album used when no album is resolved or declared. |
| `resolveAlbum` | none | Callback `(doc) => string \| undefined` to resolve an album per document. |
| `sha256BySrc` | none | Map or record from URL to SHA-256 digest. |
| `resolveSha256` | none | Callback `(ref) => string \| undefined` to resolve a reference digest. |
| `canonicalUrlsBySha256` | none | Map or record from SHA-256 digest to preferred canonical URL (used only if the URL passes safety validation). |

## Available Scripts

| Script | Command |
| --- | --- |
| `npm run dev` | `vite --configLoader native` |
| `npm run build` | `vite build --configLoader native && tsc -p tsconfig.lib.json` |
| `npm run preview` | `vite preview --configLoader native` |
| `npm run check` | `tsc --noEmit` |
| `npm test` | `node --test src/markdown-auto-gallery.test.ts` |

## Tests

```bash
npm test
```

This runs 23 `node:test` tests via `node --test src/markdown-auto-gallery.test.ts`, covering frontmatter parsing, Markdown/MDX extraction, skipped content and documents, URL safety, path normalization, deduplication, grouping, sorting, and statistics.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) for the Issue → Branch → PR → CI → Merge workflow and local verification commands. Release history is documented in [CHANGELOG.md](./CHANGELOG.md).

## Attribution

Extracted and generalized from `Darcy-1024/dcelysion-blog` (`album-projection.ts`, `automatic-gallery.ts`, `album-reference.ts`, `remark-image-grid.js`). Licensed under the [MIT License](./LICENSE).

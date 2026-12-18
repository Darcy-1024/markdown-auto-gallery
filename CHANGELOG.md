# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-18

### Added

- Initial zero-runtime-dependency release of `markdown-auto-gallery`, a pure TypeScript library that runs identically in Node.js and browsers.
- `frontmatter.ts`: safe parser for supported top-level frontmatter fields (`draft`, `encrypted`, `password`, `exclude`, `title`, `album`, `date`, `pubDate`, `tags`) with BOM, CRLF, quotes, comments, and tag lists.
- `safety.ts`: fail-closed public image URL validation (`isPublicImageUrl`, `imageUrlRejection`), safe URL normalization (`normalizeImageSrc`), POSIX relative path normalization (`normalizePosixPath`), and path pattern matching (`matchesPathPattern`), including protection against credentials, unsafe protocols, private path segments, encoding tricks, and path traversal.
- `extractor.ts`: Markdown/MDX image extraction (`extractMarkdownImages`) for inline, reference-style, HTML/JSX components, and `[grid]` blocks; skips code fences, indented/inline code, HTML/JSX comments, `<pre>`/`<code>` blocks, escaped markers, drafts, encrypted/password-protected documents, and excluded paths unless explicitly overridden.
- `projection.ts`: SHA-256 and normalized URL deduplication via union-find (`projectAlbum`), album/source grouping, deterministic photo and album sorting, and projection statistics (`collectGalleryDocuments`, `projectGallery`).
- Interactive Vite demo/playground for exploring extraction and gallery projection in the browser.
- 23 `node:test` tests covering frontmatter, extraction, safety, normalization, deduplication, grouping, sorting, and statistics.
- GitHub Actions CI and GitHub Pages deployment workflows.

[0.1.0]: https://github.com/Darcy-1024/markdown-auto-gallery/releases/tag/v0.1.0

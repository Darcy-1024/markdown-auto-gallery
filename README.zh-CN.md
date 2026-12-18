[English](./README.md) | 简体中文

# markdown-auto-gallery

[![CI](https://github.com/Darcy-1024/markdown-auto-gallery/actions/workflows/ci.yml/badge.svg)](https://github.com/Darcy-1024/markdown-auto-gallery/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-2ea44f?logo=githubpages&logoColor=white)](https://darcy-1024.github.io/markdown-auto-gallery/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

一个零运行时依赖的 TypeScript 库：从 Markdown/MDX 内容中提取图片，并将其投影为去重、分组且排序结果确定的照片画廊。纯 TypeScript 实现，在 Node.js 与浏览器中行为一致。

## 特性

- **零运行时依赖** — 纯 TypeScript，单一包入口（`"."` → `./dist/lib/index.js`，类型 `./dist/lib/index.d.ts`），在 Node.js 与浏览器中运行一致。
- **Markdown/MDX 提取** — 支持行内图片、引用式与折叠/快捷引用、尖括号目标、标题、HTML `<img>` 以及 JSX 组件（默认 `img`、`Image`、`Picture`、`Figure`，可通过 `jsxComponents` 配置）。
- **`[grid]` 支持** — 跟踪 `[grid]...[/grid]` 区块，并为提取出的图片标记 `inGrid`（代码中的标记会被忽略）。
- **跳过非正文内容** — 忽略围栏代码块、缩进代码、行内代码、HTML/JSX 注释、`<pre>`/`<code>` 区块、转义的图片标记以及 frontmatter 内容。
- **文档过滤** — 默认跳过草稿、加密/密码保护的文档以及被排除的文档、路径或模式，可通过选项显式包含。
- **失败关闭的 URL 安全校验** — 默认校验公开图片 URL（仅 HTTPS、禁止凭据、禁止查询串/片段/百分号编码、禁止控制字符、禁止私有路径段、仅允许白名单扩展名、禁止路径穿越）。可通过选项显式允许 HTTP、查询串、片段、编码与相对 URL。
- **POSIX 相对路径规范化** — 基于文档目录或自定义 `baseDir` 安全解析相对图片路径，规范化分隔符与点段，并拒绝越出根目录的路径穿越。
- **SHA-256 与 URL 去重** — 通过并查集按摘要与规范化 URL 合并引用，聚合元数据，保留首次出现顺序，并优先采用安全的规范 URL。
- **相册/来源分组与确定性排序** — 可按相册、来源或不分组；照片可按出现顺序、日期、来源或标题排序；相册可按出现顺序、数量或标题排序。
- **交互式演示** — 提供 Vite Playground，可在浏览器中体验提取与画廊投影。
- **测试与自动化** — 包含 23 个 `node:test` 测试以及 GitHub Actions CI 与 GitHub Pages 工作流。

## 在线演示

访问交互式 Playground：**https://darcy-1024.github.io/markdown-auto-gallery/**

## 快速开始

需要 Node.js `^22.12.0 || >=24.0.0`。

安装依赖包：

```bash
npm install markdown-auto-gallery
```

或从源码运行交互式演示：

```bash
git clone https://github.com/Darcy-1024/markdown-auto-gallery.git
cd markdown-auto-gallery
npm install
npm run dev
```

构建库与演示产物（`dist/lib/index.js`、`dist/lib/index.d.ts` 以及 `dist/` 中的演示打包文件）：

```bash
npm run build
```

## 使用示例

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
// extraction.images: 2 张通过校验的图片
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

## API 参考

所有导出均从包入口 `markdown-auto-gallery` 重新导出。

### 函数

| 函数 | 说明 |
| --- | --- |
| `parseFrontmatter(markdown: string): ParsedFrontmatter` | 解析受支持的顶层 frontmatter 字段，不执行 YAML 标签或表达式。支持 BOM、CRLF、带引号的值、注释与标签列表；返回 `hasFrontmatter` 与剩余 `body`。 |
| `isPublicImageUrl(src: string, options?: ImageSafetyOptions): boolean` | 当 `imageUrlRejection` 未发现拒绝原因时返回 `true`。 |
| `imageUrlRejection(src: string, options?: ImageSafetyOptions): string \| undefined` | 校验图片 URL，安全时返回 `undefined`，否则返回拒绝原因：`empty-url`、`unsafe-url`、`query-not-allowed`、`hash-not-allowed`、`encoding-not-allowed`、`protocol-not-allowed`、`relative-not-allowed`、`unsafe-encoding`、`excluded-path`、`unsafe-base-path`、`path-traversal`、`unsafe-normalized-path`、`credentials-not-allowed`、`invalid-extension` 或 `invalid-url`。 |
| `normalizeImageSrc(src: string, options?: ImageSafetyOptions): string \| undefined` | 先校验 `src`，再返回规范化后的 URL 或 POSIX 路径（相对路径基于 `baseDir` 解析）；不安全时返回 `undefined`。 |
| `normalizePosixPath(path: string): string` | 规范化 POSIX 分隔符与 `.`/`..` 点段，同时保留无法消解的前导父级路径段。 |
| `matchesPathPattern(path: string, patterns?: readonly PathPattern[]): boolean` | 当 `path` 包含任一字符串模式或匹配任一 `RegExp` 模式时返回 `true`（忽略全局/粘滞标志）。 |
| `extractMarkdownImages(input: string \| MarkdownGalleryDocument, options?: ExtractionOptions): ExtractionResult` | 解析 frontmatter、执行跳过规则、扫描正文中的 Markdown/MDX/HTML/JSX 图片、校验并规范化图片，返回带顺序的已接受图片与被拒绝项。 |
| `collectGalleryDocuments(docs: readonly (string \| MarkdownGalleryDocument)[], options?: ProjectionOptions): ExtractionResult[]` | 对每个文档运行 `extractMarkdownImages`，分配回退 `id`（`document-1`、`document-2`……）并为每张通过校验的图片解析相册（`resolveAlbum` → 文档 `album` → `defaultAlbum` → `'automatic'`）。 |
| `projectAlbum(refs: readonly PhotoReference[], options?: ProjectionOptions): GalleryPhoto[]` | 校验并规范化引用，通过并查集按 SHA-256 摘要与规范化 URL 去重，聚合元数据并排序返回照片。 |
| `projectGallery(docs: readonly (string \| MarkdownGalleryDocument)[], options?: ProjectionOptions): GalleryProjection` | 完整流水线：收集文档、提取图片、投影相册/照片、按相册/来源/不分组进行分组、计算排序与统计并返回投影结果。 |

### 类型

| 类型 | 定义 |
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

### 选项与默认值

**`ImageSafetyOptions`**

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `allowHttp` | `false` | 除 `https://` 外允许 `http://` URL。 |
| `allowQuery` | `false` | 允许 `?` 查询串。 |
| `allowHash` | `false` | 允许 `#` 片段。 |
| `allowEncoded` | `false` | 允许百分号编码字符；编码后的私有路径与嵌套转义仍会被拒绝。 |
| `allowRelative` | `true` | 设为 `false` 时拒绝相对图片路径。 |
| `extensions` | `['png', 'avif', 'gif', 'webp', 'jpg', 'jpeg']` | 允许的图片扩展名（不区分大小写，前导点可选）。 |
| `excludedPathPatterns` | `[]` | 额外拒绝的字符串或 `RegExp` 路径模式。 |
| `rejectPathTraversal` | `true` | 拒绝越出根目录的路径。 |
| `baseDir` | 无 | 解析相对图片路径的基准目录。在 `extractMarkdownImages` 中默认为文档所在目录。 |

默认拒绝的私有路径段（不区分大小写）：`api`、`__managed-media`、`__admin_media`、`private`、`previews`、`protected`。

**`ExtractionOptions`**（继承 `ImageSafetyOptions`）

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `includeDrafts` | `false` | 包含标记为 `draft` 的文档。 |
| `includeEncrypted` | `false` | 包含加密或带密码保护的文档。 |
| `includeExcluded` | `false` | 包含标记为 `exclude` 或匹配 `excludedPaths` / `excludedPathPatterns` 的文档。 |
| `excludedPaths` | `[]` | 要跳过的文档路径（规范化后精确比较）。 |
| `jsxComponents` | `['img', 'Image', 'Picture', 'Figure']` | 扫描字面量 `src` 属性的组件/标签名。 |

**`ProjectionOptions`**（继承 `ExtractionOptions`）

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `groupBy` | `'album'` | `'album'`、`'source'` 或 `'none'`（不生成相册）。 |
| `sortBy` | `'appearance'` | 照片排序：`'appearance'`、`'date-desc'`、`'date-asc'`、`'src-asc'` 或 `'title-asc'`。 |
| `albumSort` | `'appearance'` | 相册排序：`'appearance'`、`'count-desc'` 或 `'title-asc'`。 |
| `defaultAlbum` | `'automatic'` | 未解析或未声明相册时使用的相册。 |
| `resolveAlbum` | 无 | 按文档解析相册的回调 `(doc) => string \| undefined`。 |
| `sha256BySrc` | 无 | URL 到 SHA-256 摘要的 Map 或对象。 |
| `resolveSha256` | 无 | 解析引用摘要的回调 `(ref) => string \| undefined`。 |
| `canonicalUrlsBySha256` | 无 | SHA-256 摘要到首选规范 URL 的 Map 或对象（仅在 URL 通过安全校验时使用）。 |

## 可用脚本

| 脚本 | 命令 |
| --- | --- |
| `npm run dev` | `vite --configLoader native` |
| `npm run build` | `vite build --configLoader native && tsc -p tsconfig.lib.json` |
| `npm run preview` | `vite preview --configLoader native` |
| `npm run check` | `tsc --noEmit` |
| `npm test` | `node --test src/markdown-auto-gallery.test.ts` |

## 测试

```bash
npm test
```

该命令通过 `node --test src/markdown-auto-gallery.test.ts` 运行 23 个 `node:test` 测试，覆盖 frontmatter 解析、Markdown/MDX 提取、跳过内容与文档、URL 安全、路径规范化、去重、分组、排序与统计。

## 贡献

欢迎贡献！请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md) 了解 Issue → Branch → PR → CI → Merge 工作流程与本地验证命令。版本变更记录见 [CHANGELOG.md](./CHANGELOG.md)。

## 来源说明

提取并泛化自 `Darcy-1024/dcelysion-blog`（`album-projection.ts`、`automatic-gallery.ts`、`album-reference.ts`、`remark-image-grid.js`），遵循 [MIT License](./LICENSE)。

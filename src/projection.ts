import { extractMarkdownImages } from './extractor.ts';
import type { ExtractionOptions, ExtractionResult, MarkdownGalleryDocument, PhotoReference, RejectedImage } from './extractor.ts';
import { isPublicImageUrl, normalizeImageSrc } from './safety.ts';

export type PhotoSort = 'appearance' | 'date-desc' | 'date-asc' | 'src-asc' | 'title-asc';
export type AlbumSort = 'appearance' | 'count-desc' | 'title-asc';
type Lookup = ReadonlyMap<string, string> | Readonly<Record<string, string>>;

export interface ProjectionOptions extends ExtractionOptions {
  groupBy?: 'album' | 'source' | 'none';
  sortBy?: PhotoSort;
  albumSort?: AlbumSort;
  defaultAlbum?: string;
  resolveAlbum?: (doc: MarkdownGalleryDocument) => string | undefined;
  sha256BySrc?: Lookup;
  resolveSha256?: (ref: PhotoReference) => string | undefined;
  canonicalUrlsBySha256?: Lookup;
}

export interface GalleryPhoto {
  src: string;
  sha256?: string;
  sources: string[];
  sourceIds: string[];
  albums: string[];
  alts: string[];
  titles: string[];
  occurrences: number;
  inGrid: boolean;
  deduplicatedBy?: 'sha256' | 'url';
  publishedAt?: string;
  order: number;
}

export interface GalleryAlbum { id: string; title: string; photos: GalleryPhoto[] }
export interface GalleryStats {
  includedDocuments: number;
  skippedDocuments: number;
  acceptedImages: number;
  acceptedPhotos: number;
  deduplicated: number;
  rejected: number;
}
export interface GalleryProjection {
  albums: GalleryAlbum[];
  photos: GalleryPhoto[];
  documents: ExtractionResult[];
  rejected: RejectedImage[];
  stats: GalleryStats;
}

function lookup(table: Lookup | undefined, key: string): string | undefined {
  if (!table) return;
  if ('get' in table && typeof table.get === 'function') return table.get(key);
  return Object.hasOwn(table, key) ? (table as Readonly<Record<string, string>>)[key] : undefined;
}

function appendUnique(values: string[], value?: string): void {
  if (value && !values.includes(value)) values.push(value);
}

function dateValue(date?: string): number {
  return date ? Date.parse(date) : NaN;
}

function sortPhotos(photos: GalleryPhoto[], sort: PhotoSort = 'appearance'): GalleryPhoto[] {
  return photos.sort((a, b) => {
    if (sort === 'src-asc') return a.src.localeCompare(b.src) || a.order - b.order;
    if (sort === 'title-asc') return (a.titles[0] ?? a.alts[0] ?? a.src).localeCompare(b.titles[0] ?? b.alts[0] ?? b.src) || a.order - b.order;
    if (sort === 'date-desc' || sort === 'date-asc') {
      const left = dateValue(a.publishedAt), right = dateValue(b.publishedAt);
      if (Number.isNaN(left) || Number.isNaN(right)) return Number.isNaN(left) === Number.isNaN(right) ? a.order - b.order : Number.isNaN(left) ? 1 : -1;
      return (sort === 'date-desc' ? right - left : left - right) || a.order - b.order;
    }
    return a.order - b.order;
  });
}

export function collectGalleryDocuments(docs: readonly (string | MarkdownGalleryDocument)[], options: ProjectionOptions = {}): ExtractionResult[] {
  return docs.map((input, index) => {
    const doc = typeof input === 'string' ? { body: input } : input;
    const result = extractMarkdownImages({ ...doc, id: doc.id ?? doc.path ?? 'document-' + (index + 1) }, options);
    if (!result.skippedReason) {
      const album = options.resolveAlbum?.(result.document) || result.document.album || options.defaultAlbum || 'automatic';
      result.images.forEach(image => { image.album = album; });
    }
    return result;
  });
}

/** Resolve connected references by digest and normalized URL, preserving first appearance. */
export function projectAlbum(refs: readonly PhotoReference[], options: ProjectionOptions = {}): GalleryPhoto[] {
  const valid = refs.flatMap((ref, index) => {
    if (ref.normalizedSrc && !isPublicImageUrl(ref.src, { ...options, rejectPathTraversal: false, baseDir: undefined })) return [];
    const src = normalizeImageSrc(ref.normalizedSrc ?? ref.src, { ...options, baseDir: ref.normalizedSrc ? undefined : options.baseDir });
    if (!src) return [];
    const sha256 = (ref.sha256 || lookup(options.sha256BySrc, src) || lookup(options.sha256BySrc, ref.src) || options.resolveSha256?.(ref))?.trim().toLowerCase() || undefined;
    return [{ ref, src, sha256, index }];
  });
  const parents = valid.map((_, i) => i);
  function root(i: number): number {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]];
      i = parents[i];
    }
    return i;
  }
  const byUrl = new Map<string, number>();
  const byDigest = new Map<string, number>();
  valid.forEach(({ src, sha256 }, i) => {
    const keys: [Map<string, number>, string][] = [[byUrl, src]];
    if (sha256) keys.unshift([byDigest, sha256]);
    for (const [map, key] of keys) {
      const previous = map.get(key);
      if (previous !== undefined) parents[root(i)] = root(previous);
      else map.set(key, i);
    }
  });
  const groups = new Map<number, typeof valid>();
  valid.forEach((entry, i) => {
    const key = root(i);
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  });
  const photos = [...groups.values()].map(group => {
    const first = group[0];
    const sha256 = group.find(entry => entry.sha256)?.sha256;
    const canonical = sha256 && lookup(options.canonicalUrlsBySha256, sha256);
    const photo: GalleryPhoto = {
      src: (canonical && normalizeImageSrc(canonical, options)) || first.src,
      sha256, sources: [], sourceIds: [], albums: [], alts: [], titles: [],
      occurrences: group.length, inGrid: false, order: first.ref.order ?? first.index,
    };
    const digests = group.flatMap(entry => entry.sha256 ? [entry.sha256] : []);
    if (group.length > 1) photo.deduplicatedBy = new Set(digests).size < digests.length ? 'sha256' : 'url';
    for (const { ref } of group) {
      appendUnique(photo.sources, ref.source ?? ref.sourceId);
      appendUnique(photo.sourceIds, ref.sourceId ?? ref.source);
      appendUnique(photo.albums, ref.album || options.defaultAlbum || 'automatic');
      appendUnique(photo.alts, ref.alt);
      appendUnique(photo.titles, ref.title);
      photo.inGrid ||= Boolean(ref.inGrid);
      if (ref.publishedAt && (!Number.isFinite(dateValue(photo.publishedAt)) || dateValue(ref.publishedAt) > dateValue(photo.publishedAt))) photo.publishedAt = ref.publishedAt;
    }
    return photo;
  });
  return sortPhotos(photos, options.sortBy);
}

export function projectGallery(docs: readonly (string | MarkdownGalleryDocument)[], options: ProjectionOptions = {}): GalleryProjection {
  const documents = collectGalleryDocuments(docs, options);
  const refs = documents.flatMap(doc => doc.images).map((ref, order) => ({ ...ref, order }));
  const photos = projectAlbum(refs, options);
  const groups = new Map<string, GalleryAlbum>();
  const sourceTitles = new Map(documents.map(({ document }) => [document.id, document.title ?? document.id ?? 'Document']));
  if (options.groupBy !== 'none') {
    for (const photo of [...photos].sort((a, b) => a.order - b.order)) {
      const ids = options.groupBy === 'source' ? photo.sourceIds : photo.albums;
      for (const id of ids) {
        const album = groups.get(id) ?? { id, title: options.groupBy === 'source' ? sourceTitles.get(id) ?? id : id, photos: [] };
        album.photos.push(photo);
        groups.set(id, album);
      }
    }
  }
  const albums = [...groups.values()];
  for (const album of albums) sortPhotos(album.photos, options.sortBy);
  if (options.albumSort === 'count-desc') albums.sort((a, b) => b.photos.length - a.photos.length);
  if (options.albumSort === 'title-asc') albums.sort((a, b) => a.title.localeCompare(b.title));
  const rejected = documents.flatMap(doc => doc.rejected);
  const skippedDocuments = documents.filter(doc => doc.skippedReason).length;
  return { albums, photos, documents, rejected, stats: {
    includedDocuments: documents.length - skippedDocuments, skippedDocuments,
    acceptedImages: refs.length, acceptedPhotos: photos.length,
    deduplicated: refs.length - photos.length, rejected: rejected.length,
  } };
}

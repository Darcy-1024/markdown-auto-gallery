import { parseFrontmatter } from './frontmatter.ts';
import type { Frontmatter } from './frontmatter.ts';
import { imageUrlRejection, matchesPathPattern, normalizeImageSrc, normalizePosixPath } from './safety.ts';
import type { ImageSafetyOptions } from './safety.ts';

export interface MarkdownGalleryDocument {
  id?: string;
  title?: string;
  path?: string;
  album?: string;
  body: string;
  publishedAt?: string;
  draft?: boolean;
  encrypted?: boolean;
  password?: string;
  exclude?: boolean;
  frontmatter?: Frontmatter;
}

export interface ExtractionOptions extends ImageSafetyOptions {
  includeDrafts?: boolean;
  includeEncrypted?: boolean;
  includeExcluded?: boolean;
  excludedPaths?: readonly string[];
  jsxComponents?: readonly string[];
}

export interface PhotoReference {
  src: string;
  normalizedSrc?: string;
  source?: string;
  sourceId?: string;
  album?: string;
  alt?: string;
  title?: string;
  sha256?: string;
  publishedAt?: string;
  inGrid?: boolean;
  order?: number;
}

export interface ExtractedImage extends PhotoReference {
  normalizedSrc: string;
  source: string;
  sourceId: string;
  inGrid: boolean;
  order: number;
}

export interface RejectedImage {
  src: string;
  reason: string;
  sourceId: string;
  alt?: string;
  order: number;
}

export interface ExtractionResult {
  document: MarkdownGalleryDocument;
  skippedReason?: 'draft' | 'encrypted' | 'password' | 'excluded';
  images: ExtractedImage[];
  rejected: RejectedImage[];
}

interface Candidate {
  src?: string;
  reference?: string;
  alt?: string;
  title?: string;
  inGrid: boolean;
}

function unescapeMarkdown(value: string): string {
  return value.replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\]^`_{|}~])/g, '$1');
}

function decodeEntities(value: string): string {
  const names: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', colon: ':', sol: '/', bsol: '\\', Tab: '\t', NewLine: '\n' };
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);?/gi, (entity, label: string) => {
    if (label.startsWith('#')) {
      const number = label[1]?.toLowerCase() === 'x' ? parseInt(label.slice(2), 16) : Number(label.slice(1));
      return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : '\u0000';
    }
    return names[label] ?? entity;
  });
}

function bracketEnd(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '\\') { i++; continue; }
    if (text[i] === '[') depth++;
    if (text[i] === ']' && --depth === 0) return i;
  }
  return -1;
}

function referenceKey(label: string): string {
  return unescapeMarkdown(label).trim().replace(/\s+/g, ' ').toLowerCase();
}

interface Destination { src: string; title?: string; end: number }

function destination(text: string, start: number, inline: boolean): Destination | undefined {
  let i = start;
  while (/\s/.test(text[i] ?? '') && (inline || text[i] !== '\n')) i++;
  let src = '';
  if (text[i] === '<') {
    const end = text.indexOf('>', i + 1);
    if (end < 0 || /[\r\n<]/.test(text.slice(i + 1, end))) return;
    src = text.slice(i + 1, end);
    i = end + 1;
  } else {
    const begin = i;
    let depth = 0;
    for (; i < text.length; i++) {
      const char = text[i];
      if (char === '\\' && /[()[\]\\]/.test(text[i + 1] ?? '')) { i++; continue; }
      if (/\s/.test(char)) break;
      if (char === '(') depth++;
      if (char === ')' && depth-- === 0) break;
    }
    if (depth > 0) return;
    src = text.slice(begin, i);
  }
  const beforeSpace = i;
  while (/\s/.test(text[i] ?? '') && (inline || text[i] !== '\n')) i++;
  let title: string | undefined;
  const quote = text[i];
  if (i > beforeSpace && (quote === '"' || quote === "'" || quote === '(')) {
    const closer = quote === '(' ? ')' : quote;
    const begin = ++i;
    while (i < text.length && text[i] !== closer) {
      if (text[i] === '\\') i++;
      i++;
    }
    if (i === text.length) return;
    title = decodeEntities(unescapeMarkdown(text.slice(begin, i++)));
    while (/\s/.test(text[i] ?? '') && (inline || text[i] !== '\n')) i++;
  }
  if (inline ? text[i] !== ')' : i < text.length && text[i] !== '\n' && text[i] !== '\r') return;
  return { src: decodeEntities(unescapeMarkdown(src)), title, end: inline ? i + 1 : i };
}

function tagEnd(text: string, start: number): number {
  let quote = '';
  let braces = 0;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (quote) {
      if (char === '\\' && braces) i++;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'" || (braces && char === '`')) quote = char;
    else if (char === '{') braces++;
    else if (char === '}') braces = Math.max(0, braces - 1);
    else if (char === '>' && !braces) return i + 1;
  }
  return -1;
}

function attributes(text: string, allowUnquoted: boolean): Map<string, string> {
  const attrs = new Map<string, string>();
  let i = 0;
  while (i < text.length) {
    if (/\s|\//.test(text[i])) { i++; continue; }
    if (text[i] === '{') {
      // Skip JSX expressions, including spreads, as a whole.
      const end = tagEnd(text + '>', i);
      let depth = 0;
      let quote = '';
      for (; i < end - 1; i++) {
        const char = text[i];
        if (quote) {
          if (char === '\\') i++;
          else if (char === quote) quote = '';
        } else if (/["'`]/.test(char)) quote = char;
        else if (char === '{') depth++;
        else if (char === '}' && --depth === 0) { i++; break; }
      }
      if (end < 0) break;
      continue;
    }
    const name = /^[\w:-]+/.exec(text.slice(i))?.[0];
    if (!name) { i++; continue; }
    i += name.length;
    while (/\s/.test(text[i] ?? '')) i++;
    if (text[i] !== '=') continue;
    i++;
    while (/\s/.test(text[i] ?? '')) i++;
    if (text[i] === '{') continue;
    const value = /^(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`{}]+))/.exec(text.slice(i));
    if (!value) continue;
    i += value[0].length;
    const key = name.toLowerCase();
    if (!attrs.has(key) && (allowUnquoted || value[1] !== undefined || value[2] !== undefined)) {
      attrs.set(key, decodeEntities(value[1] ?? value[2] ?? value[3]));
    }
  }
  return attrs;
}

function scan(body: string, components: readonly string[]): Candidate[] {
  const candidates: Candidate[] = [];
  const definitions = new Map<string, Destination>();
  let gridDepth = 0;
  let fence: string | undefined;
  for (let i = 0; i < body.length;) {
    if (i === 0 || body[i - 1] === '\n') {
      const newline = body.indexOf('\n', i);
      const end = newline < 0 ? body.length : newline + 1;
      const line = body.slice(i, end).replace(/\r?\n$/, '');
      const content = line.replace(/^(?: {0,3}>[ \t]?)+/, '');
      const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(content);
      if (fence) {
        if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
        i = end; continue;
      }
      if (marker && (marker[1][0] === '~' || !marker[2].includes('`'))) {
        fence = marker[1]; i = end; continue;
      }
      if (/^(?: {4}| {0,3}\t)/.test(content)) { i = end; continue; }
      const definition = /^ {0,3}\[([^\]]+)\]:[ \t]*/.exec(content);
      if (definition && content === line) {
        const value = destination(body, i + definition[0].length, false);
        if (value) {
          const key = referenceKey(definition[1]);
          if (!definitions.has(key)) definitions.set(key, value);
          i = end; continue;
        }
      }
    }
    if (body.startsWith('<!--', i) || body.startsWith('{/*', i)) {
      const closer = body.startsWith('<!--', i) ? '-->' : '*/}';
      const end = body.indexOf(closer, i + 3);
      i = end < 0 ? body.length : end + closer.length;
      continue;
    }
    if (body[i] === '\\' && /[!"#$%&'()*+,\-./:;<=>?@[\]^`_{|}~\\]/.test(body[i + 1] ?? '')) { i += 2; continue; }
    if (body[i] === '`') {
      const count = /^`+/.exec(body.slice(i))![0].length;
      let end = i + count;
      const paragraphEnd = /\r?\n[ \t]*\r?\n/.exec(body.slice(end));
      const limit = paragraphEnd ? end + paragraphEnd.index : body.length;
      let found = false;
      while (end < body.length) {
        const next = body.indexOf('`', end);
        if (next < 0 || next >= limit) break;
        const length = /^`+/.exec(body.slice(next))![0].length;
        end = next + length;
        if (count === length) { found = true; break; }
      }
      i = found ? end : i + count;
      continue;
    }
    if (body.startsWith('[grid]', i)) { gridDepth++; i += 6; continue; }
    if (body.startsWith('[/grid]', i)) { gridDepth = Math.max(0, gridDepth - 1); i += 7; continue; }
    if (body.startsWith('![', i)) {
      const end = bracketEnd(body, i + 1);
      if (end >= 0) {
        const alt = decodeEntities(unescapeMarkdown(body.slice(i + 2, end)));
        if (body[end + 1] === '(') {
          const value = destination(body, end + 2, true);
          if (value) {
            candidates.push({ ...value, alt, inGrid: gridDepth > 0 });
            i = value.end; continue;
          }
        } else if (body[end + 1] === '[') {
          const labelEnd = bracketEnd(body, end + 1);
          if (labelEnd >= 0) {
            candidates.push({ alt, reference: referenceKey(body.slice(end + 2, labelEnd) || alt), inGrid: gridDepth > 0 });
            i = labelEnd + 1; continue;
          }
        } else {
          candidates.push({ alt, reference: referenceKey(alt), inGrid: gridDepth > 0 });
          i = end + 1; continue;
        }
      }
    }
    if (body[i] === '<') {
      const tag = /^<([a-z][\w.:-]*)(?=[\s/>])/i.exec(body.slice(i));
      if (tag) {
        const end = tagEnd(body, i + tag[0].length);
        if (end < 0) break;
        const name = tag[1].toLowerCase();
        if (name === 'pre' || name === 'code') {
          if (/\/\s*>$/.test(body.slice(i, end))) { i = end; continue; }
          const closing = new RegExp('</' + name + '\\s*>', 'ig');
          closing.lastIndex = end;
          const match = closing.exec(body);
          i = match ? closing.lastIndex : body.length;
          continue;
        }
        if (components.some(component => component === tag[1] || (component === 'img' && name === 'img'))) {
          const attrs = attributes(body.slice(i + tag[0].length, end - 1).replace(/\/\s*$/, ''), name === 'img');
          const src = attrs.get('src');
          if (src !== undefined) candidates.push({ src, alt: attrs.get('alt'), title: attrs.get('title'), inGrid: gridDepth > 0 });
        }
        i = end; continue;
      }
    }
    i++;
  }
  return candidates.flatMap(candidate => {
    if (candidate.reference === undefined) return [candidate];
    const value = definitions.get(candidate.reference);
    return value ? [{ ...candidate, src: value.src, title: value.title }] : [];
  });
}

export function extractMarkdownImages(input: string | MarkdownGalleryDocument, options: ExtractionOptions = {}): ExtractionResult {
  const original = typeof input === 'string' ? { body: input } : input;
  const parsed = parseFrontmatter(original.body);
  const data = { ...parsed.data, ...original.frontmatter };
  const document: MarkdownGalleryDocument = {
    ...original,
    body: parsed.body,
    title: original.title ?? data.title,
    album: original.album ?? data.album,
    publishedAt: original.publishedAt ?? data.pubDate ?? data.date,
    draft: Boolean(original.draft || parsed.data.draft || data.draft),
    encrypted: Boolean(original.encrypted || parsed.data.encrypted || data.encrypted),
    password: original.password?.trim() ? original.password : parsed.data.password?.trim() ? parsed.data.password : data.password,
    exclude: Boolean(original.exclude || parsed.data.exclude || data.exclude),
    frontmatter: data,
  };
  const result: ExtractionResult = { document, images: [], rejected: [] };
  const path = document.path?.replaceAll('\\', '/') ?? '';
  const normalizedPath = normalizePosixPath(path);
  if (document.draft && !options.includeDrafts) result.skippedReason = 'draft';
  else if (document.encrypted && !options.includeEncrypted) result.skippedReason = 'encrypted';
  else if (document.password?.trim() && !options.includeEncrypted) result.skippedReason = 'password';
  else if (!options.includeExcluded && (document.exclude || (document.path && (
    options.excludedPaths?.some(excluded => normalizePosixPath(excluded.replaceAll('\\', '/')) === normalizedPath)
    || matchesPathPattern(document.path, options.excludedPathPatterns) || matchesPathPattern(normalizedPath, options.excludedPathPatterns)
  )))) result.skippedReason = 'excluded';
  if (result.skippedReason) return result;
  const baseDir = options.baseDir ?? (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '');
  const safety = { ...options, baseDir };
  const sourceId = document.id ?? document.path ?? document.title ?? 'document';
  const source = document.title ?? sourceId;
  scan(document.body, options.jsxComponents ?? ['img', 'Image', 'Picture', 'Figure']).forEach((candidate, order) => {
    const src = candidate.src ?? '';
    const reason = imageUrlRejection(src, safety);
    const normalizedSrc = normalizeImageSrc(src, safety);
    if (reason || normalizedSrc === undefined) {
      result.rejected.push({ src, reason: reason ?? 'invalid-url', sourceId, alt: candidate.alt, order });
    } else {
      result.images.push({ src, normalizedSrc, source, sourceId, album: document.album, alt: candidate.alt, title: candidate.title, publishedAt: document.publishedAt, inGrid: candidate.inGrid, order });
    }
  });
  return result;
}

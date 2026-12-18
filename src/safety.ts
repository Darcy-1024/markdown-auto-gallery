export type PathPattern = string | RegExp;

export interface ImageSafetyOptions {
  allowHttp?: boolean;
  allowQuery?: boolean;
  allowHash?: boolean;
  allowEncoded?: boolean;
  allowRelative?: boolean;
  extensions?: readonly string[];
  excludedPathPatterns?: readonly PathPattern[];
  rejectPathTraversal?: boolean;
  baseDir?: string;
}

const privateSegments = /(?:^|\/)(?:api|__managed-media|__admin_media|private|previews|protected)(?:\/|$)/i;
const defaultExtensions = ['png', 'avif', 'gif', 'webp', 'jpg', 'jpeg'];
const scheme = /^[a-z][a-z\d+.-]*:/i;

export function matchesPathPattern(path: string, patterns: readonly PathPattern[] = []): boolean {
  return patterns.some(pattern => typeof pattern === 'string'
    ? path.includes(pattern)
    : new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, '')).test(path));
}

/** Normalize POSIX separators and dot segments, retaining unresolved parent segments. */
export function normalizePosixPath(path: string): string {
  const absolute = path.startsWith('/');
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..' && parts.length && parts.at(-1) !== '..') parts.pop();
    else parts.push(part);
  }
  return (absolute ? '/' : '') + parts.join('/') || '.';
}

function escapesRoot(path: string): boolean {
  return /^\/?\.\.(?:\/|$)/.test(normalizePosixPath(path));
}

function decodePath(path: string): string | undefined {
  try {
    const decoded = decodeURIComponent(path);
    // Reject ambiguous nested escapes and separators encoded for later decoding.
    if (/%[\da-f]{2}|[\\\x00-\x1f\x7f]/i.test(decoded) || /%2f|%5c/i.test(path)) return undefined;
    return decoded;
  } catch { return undefined; }
}

export function imageUrlRejection(src: string, options: ImageSafetyOptions = {}): string | undefined {
  if (!src.trim()) return 'empty-url';
  if (src !== src.trim() || /[\\\x00-\x1f\x7f]/.test(src) || src.startsWith('//')) return 'unsafe-url';
  if (!options.allowQuery && src.includes('?')) return 'query-not-allowed';
  if (!options.allowHash && src.includes('#')) return 'hash-not-allowed';
  if (!options.allowEncoded && src.includes('%')) return 'encoding-not-allowed';
  const absolute = scheme.test(src);
  if (absolute && !/^https:\/\/[^/?#]/i.test(src) && !(options.allowHttp && /^http:\/\/[^/?#]/i.test(src))) return 'protocol-not-allowed';
  if (!absolute && options.allowRelative === false) return 'relative-not-allowed';
  const rawPath = (absolute ? src.replace(/^[a-z]+:\/\/[^/?#]*/i, '') : src).split(/[?#]/)[0];
  const path = decodePath(rawPath);
  if (path === undefined) return 'unsafe-encoding';
  if (privateSegments.test(path) || matchesPathPattern(path, options.excludedPathPatterns)) return 'excluded-path';
  const base = absolute || path.startsWith('/') ? '' : options.baseDir ?? '';
  if (!options.allowEncoded && base.includes('%')) return 'encoding-not-allowed';
  if (base.startsWith('//') || scheme.test(base) || /[?#]/.test(base)) return 'unsafe-base-path';
  const decodedBase = decodePath(base);
  if (decodedBase === undefined) return 'unsafe-base-path';
  const resolvedPath = [decodedBase, path].filter(Boolean).join('/');
  if (options.rejectPathTraversal !== false && escapesRoot(resolvedPath)) return 'path-traversal';
  const normalized = normalizePosixPath(resolvedPath);
  if (!absolute && scheme.test(normalized)) return 'unsafe-normalized-path';
  if (privateSegments.test(normalized) || matchesPathPattern(normalized, options.excludedPathPatterns)) return 'excluded-path';
  try {
    const url = new URL(src, 'https://local.invalid/');
    if (url.username || url.password || (absolute && /^(?:https?):\/\/[^/?#]*@/i.test(src))) return 'credentials-not-allowed';
    const extension = /\.([^./]+)$/.exec(path)?.[1].toLowerCase();
    if (!extension || !(options.extensions ?? defaultExtensions).some(item => item.replace(/^\./, '').toLowerCase() === extension)) return 'invalid-extension';
  } catch { return 'invalid-url'; }
  return undefined;
}

export function isPublicImageUrl(src: string, options: ImageSafetyOptions = {}): boolean {
  return imageUrlRejection(src, options) === undefined;
}

/** Validate before normalization so URL parsing cannot conceal unsafe path segments. */
export function normalizeImageSrc(src: string, options: ImageSafetyOptions = {}): string | undefined {
  if (!isPublicImageUrl(src, options)) return undefined;
  if (scheme.test(src)) return new URL(src).href;
  const separator = src.search(/[?#]/);
  const path = (separator < 0 ? src : src.slice(0, separator)).split('/').map(segment => {
    // URL parsers treat encoded dot segments exactly like ordinary dot segments.
    const dots = segment.replace(/%2e/gi, '.');
    return dots === '.' || dots === '..' ? dots : segment;
  }).join('/');
  const suffix = separator < 0 ? '' : src.slice(separator);
  const resolved = path.startsWith('/') ? path : [options.baseDir, path].filter(Boolean).join('/');
  return normalizePosixPath(resolved) + suffix;
}

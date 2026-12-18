export interface Frontmatter {
  draft?: boolean;
  encrypted?: boolean;
  password?: string;
  exclude?: boolean;
  title?: string;
  album?: string;
  date?: string;
  pubDate?: string;
  tags?: string[];
}

export interface ParsedFrontmatter {
  data: Frontmatter;
  body: string;
  hasFrontmatter: boolean;
}

function scalar(raw: string): string {
  const value = raw.trim();
  if (value.startsWith('"')) {
    const quoted = /^"(?:\\.|[^"\\])*"/.exec(value)?.[0];
    if (quoted) {
      try { return JSON.parse(quoted) as string; } catch { return quoted.slice(1, -1); }
    }
  }
  if (value.startsWith("'")) {
    const quoted = /^'(?:''|[^'])*'/.exec(value)?.[0];
    if (quoted) return quoted.slice(1, -1).replaceAll("''", "'");
  }
  return value.replace(/(?:^|\s+)#.*$/, '').trim();
}

/** Parse the supported top-level YAML fields without evaluating YAML tags or expressions. */
export function parseFrontmatter(markdown: string): ParsedFrontmatter {
  const source = markdown.replace(/^\uFEFF/, '');
  const opening = /^---[ \t]*\r?\n/.exec(source);
  if (!opening) return { data: {}, body: markdown, hasFrontmatter: false };
  const rest = source.slice(opening[0].length);
  const closing = /^(?:---|\.\.\.)[ \t]*\r?(?:\n|$)/m.exec(rest);
  const header = closing ? rest.slice(0, closing.index) : rest;
  const data: Frontmatter = {};
  let readingTags = false;
  for (const line of header.split(/\r?\n/)) {
    const item = /^\s*-\s+(.+)$/.exec(line);
    if (readingTags && item) {
      data.tags?.push(scalar(item[1]));
      continue;
    }
    const field = /^([\w]+):[ \t]*(.*)$/.exec(line);
    if (!field) continue;
    readingTags = field[1] === 'tags';
    const key = field[1];
    const value = scalar(field[2]);
    switch (key) {
      case 'draft': case 'encrypted': case 'exclude':
        data[key] = /^(?:true|yes|on|1)$/i.test(value);
        break;
      case 'password': case 'title': case 'album': case 'date': case 'pubDate':
        data[key] = /^(?:null|~)$/i.test(value) && !/^['"]/.test(field[2]) ? '' : value;
        break;
      case 'tags': {
        const raw = field[2].trim();
        const list = raw.startsWith('[') ? raw.match(/^\[(.*)\]/)?.[1] ?? '' : raw;
        data.tags = (list.match(/\s*(?:"(?:\\.|[^"\\])*"|'(?:''|[^'])*'|[^,]+)\s*/g) ?? [])
          .map(scalar).filter(Boolean);
        break;
      }
    }
  }
  return { data, body: closing ? rest.slice(closing.index + closing[0].length) : '', hasFrontmatter: true };
}

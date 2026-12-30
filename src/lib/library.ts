// The Library's book list, read from static/library.csv at build time so
// pages can show books without waiting for the browser's SQL engine.
import csv from '../../static/library.csv?raw';

export interface Book {
  title: string;
  author: string;
  coverUrl: string;
  amazonLink: string;
  dateRead: string;
  yearRead: string;
  genre: string;
}

// What the Library opens on: the query in the box, and the shelf that
// newestFirst() renders under it. Change one and the other has to follow.
export const DEFAULT_SQL = 'select author, title, cover_url, amazon_link from library order by date_read desc, title;';

// Quoted fields can hold commas, doubled quotes and line breaks (descriptions do)
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') field += text[++i];
      else quoted = false;
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',' || c === '\n') {
      row.push(field);
      field = '';
      if (c === '\n') {
        rows.push(row);
        row = [];
      }
    } else if (c !== '\r') {
      field += c;
    }
  }
  if (field || row.length) rows.push([...row, field]);
  const [header, ...body] = rows;
  return body.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ''])));
}

export const books: Book[] = parseCsv(csv).map((r) => ({
  title: r.title,
  author: r.author,
  coverUrl: r.cover_url,
  amazonLink: r.amazon_link,
  dateRead: r.date_read,
  yearRead: r.year_read,
  genre: r.genre,
}));

// The same order as DEFAULT_SQL: DuckDB compares strings by code point
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function newestFirst(list: Book[]): Book[] {
  return [...list].sort((a, b) => compare(b.dateRead, a.dateRead) || compare(a.title, b.title));
}

// Each value of a field with how many books have it, for the filter menus
export function countBy(list: Book[], field: 'genre' | 'yearRead'): [string, number][] {
  const counts = new Map<string, number>();
  for (const book of list) if (book[field]) counts.set(book[field], (counts.get(book[field]) ?? 0) + 1);
  return [...counts];
}

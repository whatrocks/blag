// The Library's book list, read from static/library.csv at build time so
// pages can show books without waiting for the browser's SQL engine.
import csv from '../../static/library.csv?raw';

export interface Book {
  slug: string;
  title: string;
  author: string;
  coverUrl: string;
  amazonLink: string;
  dateRead: string;
  yearRead: string;
  yearPublished: string;
  genre: string;
  topic: string;
  review: string;
  description: string;
  publisher: string;
  pages: number;
  goodreadsId: string;
  isFavorite: boolean;
  isReread: boolean;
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

// A book's page is named after its cover file, which is unique per row, so the
// cards LibraryScript.astro draws can link to it from cover_url alone.
export const books: Book[] = parseCsv(csv).map((r) => ({
  slug: r.cover_url.replace(/^.*\/|\.\w+$/g, ''),
  title: r.title,
  author: r.author,
  coverUrl: r.cover_url,
  amazonLink: r.amazon_link.startsWith('http') ? r.amazon_link : '',
  dateRead: r.date_read,
  yearRead: r.year_read,
  yearPublished: r.year_published,
  genre: r.genre,
  topic: r.topic,
  review: r.review,
  description: r.description,
  publisher: r.publisher,
  pages: Number(r.page_count) || 0,
  goodreadsId: r.goodreads_id,
  isFavorite: r.is_favorite === 'TRUE',
  isReread: r.is_reread === 'TRUE',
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

// A link to the Library with the query for one genre, topic or year. The SQL
// matches what the filters write, so opening it picks them too.
export function queryLink(column: 'genre' | 'topic' | 'year_read', value: string): string {
  const literal = column === 'year_read' ? value : `'${value.replaceAll("'", "''")}'`;
  const sql = `select author, title, cover_url, amazon_link from library where ${column} = ${literal} order by date_read desc, title;`;
  return `/library?${new URLSearchParams({ sql })}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

// Older books were logged by year alone, as its first or last day, so those
// two days read as just the year.
export function finishedOn(date: string): string {
  const [year, month, day] = date.split('-');
  if (`${month}-${day}` === '12-31' || `${month}-${day}` === '01-01') return year;
  return `${MONTHS[Number(month) - 1]} ${Number(day)}, ${year}`;
}

export interface Year {
  year: string;
  books: Book[];
  pages: number;
  favorites: number;
}

// Every year with a finished book, newest first
export function byYear(list: Book[]): Year[] {
  const years = new Map<string, Book[]>();
  for (const book of newestFirst(list)) years.set(book.yearRead, [...(years.get(book.yearRead) ?? []), book]);
  return [...years].map(([year, read]) => ({
    year,
    books: read,
    pages: read.reduce((sum, book) => sum + book.pages, 0),
    favorites: read.filter((book) => book.isFavorite).length,
  }));
}

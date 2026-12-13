#!/usr/bin/env python3
"""Keep the Library's book list: static/library.csv plus covers in static/img/covers/.

Book data comes from Goodreads' public book pages (cover, ISBNs, pages,
publisher, description, genres), with Open Library as a fallback. Only the
Python standard library is used.

  python3 scripts/library.py lookup "piranesi susanna clarke"
  python3 scripts/library.py add "piranesi susanna clarke" --date-read 2026-12-01 \\
      --genre Fantasy --topic Labyrinths --fiction --favorite --review "..."
  python3 scripts/library.py vocab           # genres and topics already in use
  python3 scripts/library.py enrich          # fill in missing data and covers
  python3 scripts/library.py import-goodreads goodreads_library_export.csv

The query for lookup and add can be a title and author, an ISBN, a Goodreads
book URL or id, or an Amazon /dp/ URL.
"""

import argparse
import csv
import datetime
import html
import json
import os
import re
import sys
import time
import unicodedata
import subprocess
import tempfile
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSV_PATH = os.path.join(ROOT, 'static', 'library.csv')
COVERS_DIR = os.path.join(ROOT, 'static', 'img', 'covers')
COVERS_URL = '/img/covers'
AMAZON_TAG = 'whatrocks09-20'
UA = 'Mozilla/5.0 (compatible; charlie-library/1.0)'
COOKIES = os.path.join(tempfile.gettempdir(), 'library-py-cookies.txt')

COLUMNS = [
    'isbn', 'cover_url', 'title', 'author', 'date_read', 'year_published',
    'review', 'amazon_link', 'is_favorite', 'is_fiction', 'is_reread',
    'genre', 'topic', 'year_read', 'years_between',
    'isbn13', 'page_count', 'publisher', 'description', 'goodreads_genres',
    'goodreads_id',
]

# Goodreads genres too vague to be worth keeping
NOISE_GENRES = {'Fiction', 'Nonfiction', 'Audiobook', 'Adult', 'Book Club',
                'Adult Fiction', 'Novels', 'Literary Fiction', 'Kindle Unlimited'}


# ---------------------------------------------------------------- utilities

def fetch(url, tries=3):
    """GET a URL with curl (Goodreads turns Python's own HTTP client away).
    Returns (body bytes, final URL after redirects)."""
    for attempt in range(tries):
        with tempfile.NamedTemporaryFile() as out:
            proc = subprocess.run(
                ['curl', '-sSL', '--fail', '--max-time', '30', '-A', UA,
                 '-c', COOKIES, '-b', COOKIES, '-o', out.name, '-w', '%{http_code} %{url_effective}', url],
                capture_output=True, text=True)
            status, _, final = proc.stdout.partition(' ')
            if proc.returncode == 0:
                return open(out.name, 'rb').read(), final
        if status == '404' or attempt == tries - 1:
            raise RuntimeError(f'{url}: HTTP {status} {proc.stderr.strip()}')
        time.sleep(2 * (attempt + 1))


def fetch_text(url):
    body, final = fetch(url)
    return body.decode('utf-8', 'replace'), final


def slugify(text):
    # é -> e, so le Carré becomes le-carre rather than le-carr
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode()
    text = text.lower().replace('&', 'and')
    text = re.sub(r"['’]", '', text)
    return re.sub(r'[^a-z0-9]+', '-', text).strip('-')[:80]


def strip_html(text):
    text = re.sub(r'<br\s*/?>', '\n', text or '')
    text = re.sub(r'<[^>]+>', '', text)
    text = html.unescape(text).replace('\r', '')
    return re.sub(r'\n{3,}', '\n\n', text).strip()


def clean_description(text):
    """Drop Goodreads librarian notes like "Alternate cover edition of ISBN ..."."""
    paras = [p for p in strip_html(text).split('\n\n')
             if not re.match(r"(alternate cover|librarian'?s note|this is an alternate)", p.strip(), re.I)]
    return '\n\n'.join(paras).strip()


def isbn10_checksum_ok(s):
    if not re.fullmatch(r'\d{9}[\dX]', s):
        return False
    total = sum((10 - i) * (10 if c == 'X' else int(c)) for i, c in enumerate(s))
    return total % 11 == 0


def clean_isbn10(raw):
    """The old sheet stored ISBNs as numbers, dropping leading zeros."""
    s = re.sub(r'[^0-9Xx]', '', str(raw or '')).upper()
    if not s or len(s) > 10:
        return ''
    s = s.zfill(10)
    return s if isbn10_checksum_ok(s) else ''


def isbn10_to_13(isbn10):
    if not isbn10:
        return ''
    core = '978' + isbn10[:9]
    check = (10 - sum((1 if i % 2 == 0 else 3) * int(c) for i, c in enumerate(core)) % 10) % 10
    return core + str(check)


def isbn13_to_10(isbn13):
    if not re.fullmatch(r'978\d{10}', isbn13 or ''):
        return ''
    core = isbn13[3:12]
    check = (11 - sum((10 - i) * int(c) for i, c in enumerate(core)) % 11) % 11
    return core + ('X' if check == 10 else str(check))


def parse_date(raw):
    """Sheet dates look like 6/1/23 or 12/31/2012; Goodreads exports use 2023/06/01."""
    raw = (raw or '').strip()
    for fmt in ('%Y-%m-%d', '%m/%d/%Y', '%m/%d/%y', '%Y/%m/%d', '%a %b %d %H:%M:%S %z %Y'):
        try:
            return datetime.datetime.strptime(raw, fmt).date().isoformat()
        except ValueError:
            pass
    return raw


def amazon_link(isbn10, asin, title, author):
    ident = isbn10 or (asin if re.fullmatch(r'[0-9A-Z]{10}', asin or '') else '')
    if ident:
        return f'https://www.amazon.com/dp/{ident}?tag={AMAZON_TAG}'
    q = urllib.parse.quote_plus(f'{title} {author}')
    return f'https://www.amazon.com/s?k={q}&i=stripbooks&tag={AMAZON_TAG}'


def bool_str(value):
    return 'TRUE' if value else 'FALSE'


# ------------------------------------------------------------------ the CSV

def read_rows():
    if not os.path.exists(CSV_PATH):
        return []
    with open(CSV_PATH, newline='', encoding='utf-8') as f:
        return [{c: row.get(c, '') or '' for c in COLUMNS} for row in csv.DictReader(f)]


def write_rows(rows):
    rows.sort(key=lambda r: (r['date_read'], r['title'].lower()))
    with open(CSV_PATH, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS, lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


def find_existing(rows, book, loose=True):
    """A row that is the same book: same Goodreads id, ISBN-13, or title and author.
    With loose, "Title: Subtitle" also matches plain "Title", which catches the
    sheet's long titles but can also pair up two books in a series."""
    def norm(s):
        return re.sub(r'[^a-z0-9]', '', (s or '').lower())
    for r in rows:
        if book.get('goodreads_id') and r['goodreads_id'] == book['goodreads_id']:
            return r
        if book.get('isbn13') and r['isbn13'] == book['isbn13']:
            return r
        if norm(r['author']) != norm(book['author']):
            continue
        a, b = r['title'], book['title']
        if norm(a) == norm(b):
            return r
        if loose and (norm(a) == norm(b.split(':')[0]) or norm(a.split(':')[0]) == norm(b)):
            return r
    return None


# ------------------------------------------------------------- Goodreads

def goodreads_search(query):
    """Candidates from Goodreads search: [{id, title, author, ratings}]."""
    text, final = fetch_text('https://www.goodreads.com/search?q=' + urllib.parse.quote_plus(query))
    m = re.search(r'/book/show/(\d+)', final)
    if m:  # an ISBN search jumps straight to the book
        return [{'id': m.group(1), 'title': '', 'author': '', 'ratings': 0}]
    out = []
    for row in re.findall(r'<tr itemscope itemtype="http://schema.org/Book">(.*?)</tr>', text, re.S):
        bid = re.search(r'/book/show/(\d+)', row)
        title = re.search(r"<span itemprop='name'[^>]*>(.*?)</span>", row, re.S)
        author = re.search(r'<span itemprop="name">(.*?)</span>', row, re.S)
        ratings = re.search(r'([\d,]+) ratings?', row)
        if bid:
            out.append({
                'id': bid.group(1),
                'title': html.unescape(title.group(1)).strip() if title else '',
                'author': html.unescape(author.group(1)).strip() if author else '',
                'ratings': int(ratings.group(1).replace(',', '')) if ratings else 0,
            })
    return out


def gr_cover_url(url):
    """Goodreads covers are served from i.gr-assets.com; ask for a 475px tall copy."""
    if not url or 'nophoto' in url:
        return ''
    url = re.sub(r'^https://[^/]+/', 'https://i.gr-assets.com/', url)
    url = re.sub(r'\._[A-Z]{2}\d+_(?=\.\w+$)', '', url)
    return re.sub(r'(\.\w+)$', r'._SY475_\1', url)


def goodreads_book(book_id):
    books, state, final = [], {}, ''
    for attempt in range(3):  # Goodreads now and then serves a page without the data
        text, final = fetch_text(f'https://www.goodreads.com/book/show/{book_id}')
        m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', text, re.S)
        if m:
            state = json.loads(m.group(1))['props']['pageProps'].get('apolloState') or {}
            books = [v for k, v in state.items() if k.startswith('Book:') and v.get('title')]
        if books:
            break
        time.sleep(5 * (attempt + 1))
    if not books:
        raise RuntimeError(f'no book data on {final}')

    def deref(ref):
        return state.get(ref['__ref'], {}) if isinstance(ref, dict) and '__ref' in ref else ref

    # Old ids redirect to the current edition, so fall back to the page's main book
    book = next((b for b in books if str(b.get('legacyId')) == str(book_id)), books[0])
    details = book.get('details') or {}
    work = deref(book.get('work')) or {}
    work_details = work.get('details') or {}
    author = ''
    primary = book.get('primaryContributorEdge') or {}
    if primary:
        author = (deref(primary.get('node')) or {}).get('name', '')
    first_pub = work_details.get('publicationTime') or details.get('publicationTime')
    year = ''
    if first_pub:
        try:
            year = str((datetime.datetime(1970, 1, 1) + datetime.timedelta(milliseconds=first_pub)).year)
        except OverflowError:  # before year 1, like Cicero
            year = str(1970 + int(first_pub // 31556952000))
    genres = [g['genre']['name'] for g in book.get('bookGenres') or []]
    is_fiction = None
    if 'Fiction' in genres:
        is_fiction = True
    elif 'Nonfiction' in genres:
        is_fiction = False
    isbn13 = details.get('isbn13') or ''
    isbn10 = clean_isbn10(details.get('isbn')) or isbn13_to_10(isbn13)
    if not (isbn13 or isbn10):  # "Alternate cover edition of ISBN 9781635575637"
        m = re.search(r'edition of ISBN\s*:?\s*([\dX-]{10,17})', strip_html(book.get('description')), re.I)
        raw = re.sub(r'[^\dX]', '', m.group(1)) if m else ''
        isbn13 = raw if len(raw) == 13 else isbn10_to_13(clean_isbn10(raw))
        isbn10 = isbn13_to_10(isbn13) if len(raw) == 13 else clean_isbn10(raw)
    # The edition's title: a work's "original title" can be in another language (L'ordine del tempo)
    title = (book.get('title') or work_details.get('originalTitle') or '').strip()
    title = re.sub(r'\s*\([^)]*#[\d.–-]+\)$', '', title)  # drop "(Series, #2)"
    return {
        'goodreads_id': str(book.get('legacyId') or book_id),
        'title': title,
        'author': author,
        'isbn': isbn10,
        'isbn13': isbn13 or isbn10_to_13(isbn10),
        'asin': details.get('asin') or '',
        'page_count': str(details.get('numPages') or ''),
        'publisher': details.get('publisher') or '',
        'year_published': year,
        'description': clean_description(book.get('description')),
        'goodreads_genres': '; '.join(g for g in genres if g not in NOISE_GENRES),
        'is_fiction': is_fiction,
        'cover_source': gr_cover_url(book.get('imageUrl')),
        'url': book.get('webUrl') or final,
    }


# ----------------------------------------------------------- Open Library

def openlibrary_book(query):
    isbn = re.sub(r'[^0-9X]', '', query.upper())
    params = {'limit': '1', 'fields': 'key,title,author_name,first_publish_year,'
              'number_of_pages_median,publisher,subject,cover_i,isbn'}
    if len(isbn) in (10, 13):
        params['isbn'] = isbn
    else:
        params['q'] = query
    data = json.loads(fetch('https://openlibrary.org/search.json?' + urllib.parse.urlencode(params))[0])
    if not data.get('docs'):
        return None
    d = data['docs'][0]
    isbns = d.get('isbn') or []
    # 978-0 and 978-1 are English-language ISBNs
    isbn13 = isbn if len(isbn) == 13 else next(
        (i for prefix in ('9780', '9781', '978') for i in isbns if len(i) == 13 and i.startswith(prefix)), '')
    isbn10 = isbn if len(isbn) == 10 else isbn13_to_10(isbn13)
    description = ''
    try:
        work = json.loads(fetch(f"https://openlibrary.org{d['key']}.json")[0])
        desc = work.get('description') or ''
        description = desc.get('value', '') if isinstance(desc, dict) else desc
    except Exception:
        pass
    return {
        'goodreads_id': '',
        'title': d.get('title', ''),
        'author': ', '.join(d.get('author_name') or []),
        'isbn': isbn10,
        'isbn13': isbn13,
        'asin': '',
        'page_count': str(d.get('number_of_pages_median') or ''),
        'publisher': (d.get('publisher') or [''])[0],
        'year_published': str(d.get('first_publish_year') or ''),
        'description': clean_description(description),
        'goodreads_genres': '; '.join((d.get('subject') or [])[:8]),
        'is_fiction': None,
        'cover_source': f"https://covers.openlibrary.org/b/id/{d['cover_i']}-L.jpg" if d.get('cover_i') else '',
        'url': f"https://openlibrary.org{d['key']}",
    }


# ----------------------------------------------------------------- lookup

def resolve(query):
    """Find a book's data. Returns (book, other candidates)."""
    q = query.strip()
    m = re.search(r'goodreads\.com/book/show/(\d+)', q) or re.fullmatch(r'(\d{1,9})', q)
    if m:
        return with_isbn(goodreads_book(m.group(1))), []
    m = re.search(r'amazon\.[a-z.]+/(?:.*/)?(?:dp|gp/product)/([0-9A-Z]{10})', q)
    if m:
        q = m.group(1)
    try:
        candidates = goodreads_search(q)
    except Exception as e:
        print(f'Goodreads search failed ({e}); trying Open Library', file=sys.stderr)
        candidates = []
    if candidates:
        # The most-rated of the first few results is nearly always the real book
        chosen = max(candidates[:5], key=lambda c: c['ratings'])
        try:
            return with_isbn(goodreads_book(chosen['id'])), [c for c in candidates if c is not chosen]
        except Exception as e:
            print(f'Goodreads book page failed ({e}); trying Open Library', file=sys.stderr)
    book = openlibrary_book(q)
    if not book:
        raise LookupError(f'Nothing found for {query!r}')
    return book, []


def with_isbn(book):
    """Ebook and alternate-cover editions on Goodreads have no ISBN; ask Open Library."""
    if book.get('isbn13'):
        return book
    try:
        ol = openlibrary_book(f"{book['title']} {book['author']}")
    except Exception:
        ol = None
    if ol and ol['isbn13']:
        book['isbn'], book['isbn13'] = ol['isbn'], ol['isbn13']
        book['description'] = book['description'] or ol['description']
        book['page_count'] = book['page_count'] or ol['page_count']
    return book


def save_cover(url, row):
    if not url:
        return False
    os.makedirs(COVERS_DIR, exist_ok=True)
    base = slugify(f"{row['title'].split(':')[0]} {row['author']}")
    name = base + '.jpg'
    if row['cover_url'] != f'{COVERS_URL}/{name}' and os.path.exists(os.path.join(COVERS_DIR, name)):
        # Another book has this name (Dog Man and Dog Man: A Tale of Two Kitties)
        name = f"{base}-{row['goodreads_id'] or slugify(row['title'])[:20]}.jpg"
    try:
        body, _ = fetch(url)
    except Exception as e:
        print(f'  cover download failed: {e}', file=sys.stderr)
        return False
    if len(body) < 1000:  # Open Library answers a missing cover with a 1x1 gif
        return False
    with open(os.path.join(COVERS_DIR, name), 'wb') as f:
        f.write(body)
    row['cover_url'] = f'{COVERS_URL}/{name}'
    return True


def has_local_cover(row):
    return row['cover_url'].startswith(COVERS_URL + '/') and \
        os.path.exists(os.path.join(ROOT, 'static', row['cover_url'].lstrip('/')))


def fill_row(row, book, overwrite=False):
    """Copy looked-up data into a row, keeping anything already set unless overwrite."""
    if book.get('author'):
        book['author'] = ' '.join(book['author'].split())  # Goodreads has "Stephen  King"
    for key in ('title', 'author', 'isbn', 'isbn13', 'page_count', 'publisher',
                'year_published', 'description', 'goodreads_genres', 'goodreads_id'):
        if book.get(key) and (overwrite or not row.get(key)):
            row[key] = book[key]
    if book.get('is_fiction') is not None and (overwrite or not row.get('is_fiction')):
        row['is_fiction'] = bool_str(book['is_fiction'])
    if not row.get('amazon_link'):
        row['amazon_link'] = amazon_link(row['isbn'], book.get('asin'), row['title'], row['author'])
    derive(row)


def derive(row):
    if row['date_read'][:4].isdigit():
        row['year_read'] = row['date_read'][:4]
    if row['year_read'].isdigit() and row['year_published'].lstrip('-').isdigit():
        row['years_between'] = str(int(row['year_read']) - int(row['year_published']))


def show(book_or_row):
    keep = {k: v for k, v in book_or_row.items() if v not in ('', None)}
    if len(keep.get('description', '')) > 300:
        keep['description'] = keep['description'][:300] + '…'
    print(json.dumps(keep, indent=2, ensure_ascii=False))


# --------------------------------------------------------------- commands

def cmd_lookup(args):
    book, others = resolve(args.query)
    show(book)
    if others:
        print('\nOther matches (pass a Goodreads id as the query to use one):')
        for c in others[:8]:
            print(f"  {c['id']:>10}  {c['title']} — {c['author']} ({c['ratings']} ratings)")
    rows = read_rows()
    existing = find_existing(rows, book)
    if existing:
        print(f"\nAlready in the library: {existing['title']} (read {existing['date_read']})")


def cmd_add(args):
    rows = read_rows()
    book, _ = resolve(args.query)
    existing = find_existing(rows, book, loose=False)
    if existing and not args.reread:
        raise SystemExit(f"Already in the library: {existing['title']} (read {existing['date_read']}). "
                         'Pass --reread to log it again.')
    similar = find_existing(rows, book)
    if similar and not existing:
        print(f"Note: similar to {similar['title']} (read {similar['date_read']})", file=sys.stderr)
    row = {c: '' for c in COLUMNS}
    row['date_read'] = parse_date(args.date_read or datetime.date.today().isoformat())
    fill_row(row, book)
    if args.title:
        row['title'] = args.title
    if args.author:
        row['author'] = args.author
    row['review'] = args.review or ''
    row['is_favorite'] = bool_str(args.favorite)
    row['is_reread'] = bool_str(args.reread)
    if args.fiction is not None:
        row['is_fiction'] = bool_str(args.fiction)
    row['is_fiction'] = row['is_fiction'] or 'FALSE'
    row['genre'] = args.genre or ''
    row['topic'] = args.topic or ''
    derive(row)
    if args.dry_run:
        show(row)
        print('\n(dry run: nothing saved)')
        return
    if not save_cover(book.get('cover_source'), row):
        print('No cover found.', file=sys.stderr)
    rows.append(row)
    write_rows(rows)
    show(row)
    print(f'\nAdded to {os.path.relpath(CSV_PATH, ROOT)}')


def cmd_vocab(_args):
    from collections import Counter
    rows = read_rows()
    for col in ('genre', 'topic'):
        counts = Counter(r[col] for r in rows if r[col])
        print(f'{col}s:', ', '.join(f'{k} ({v})' for k, v in counts.most_common()))
    print(f'{len(rows)} books')


def cmd_enrich(args):
    """Fill missing data and download covers for existing rows."""
    rows = read_rows()
    done = 0
    for row in rows:
        if args.limit and done >= args.limit:
            break
        needs_data = not row['goodreads_id'] and not row['page_count']
        needs_cover = not has_local_cover(row)
        if not (needs_data or needs_cover):
            continue
        done += 1
        print(f"- {row['title']} — {row['author']}", file=sys.stderr)
        book = None
        if needs_data:
            gid = re.search(r'/books/\d+[a-z]/(\d+)', row['cover_url'])
            try:
                if gid:
                    book = goodreads_book(gid.group(1))
                else:
                    try:
                        book, _ = resolve(row['isbn'] or f"{row['title']} {row['author']}")
                    except LookupError:
                        book, _ = resolve(f"{row['title']} {row['author']}")
            except Exception as e:
                print(f'  lookup failed: {e}', file=sys.stderr)
            if book:
                fill_row(row, book)
            time.sleep(1)
        if needs_cover:
            source = row['cover_url'] if row['cover_url'].startswith('http') else ''
            if not save_cover(source, row) and book:
                save_cover(book.get('cover_source'), row)
        if done % 20 == 0:
            write_rows(rows)
    write_rows(rows)
    print(f'Enriched {done} rows', file=sys.stderr)


def cmd_import_sheet(args):
    """One-time: turn the old Google Sheet export into static/library.csv."""
    rows = read_rows()
    with open(args.file, newline='', encoding='utf-8') as f:
        for src in csv.DictReader(f):
            if not (src.get('title') or '').strip():
                continue
            row = {c: (src.get(c) or '').strip() for c in COLUMNS}
            row['isbn'] = clean_isbn10(row['isbn'])
            row['isbn13'] = row['isbn13'] or isbn10_to_13(row['isbn'])
            row['date_read'] = parse_date(row['date_read'])
            row['genre'] = row['genre'].strip()
            for b in ('is_favorite', 'is_fiction', 'is_reread'):
                row[b] = 'TRUE' if row[b].upper() == 'TRUE' else 'FALSE'
            derive(row)
            rows.append(row)
    write_rows(rows)
    print(f'{len(rows)} books in {os.path.relpath(CSV_PATH, ROOT)}')


def cmd_import_goodreads(args):
    """Add books from a Goodreads library export (My Books > Import and export)
    that are on the read shelf and not in the library yet."""
    rows = read_rows()
    added = 0
    with open(args.file, newline='', encoding='utf-8') as f:
        for src in csv.DictReader(f):
            if src.get('Exclusive Shelf') != 'read':
                continue
            # Goodreads leaves Date Read empty when it wasn't set; Date Added is close enough
            date_read = parse_date(src.get('Date Read') or src.get('Date Added') or '')
            if args.since and (not date_read or date_read < args.since):
                continue
            isbn13 = re.sub(r'\D', '', src.get('ISBN13') or '')
            stub = {'goodreads_id': src.get('Book Id', ''), 'isbn13': isbn13,
                    'title': re.sub(r'\s*\([^)]*#[\d.–-]+\)$', '', src.get('Title', '')),
                    'author': ' '.join(src.get('Author', '').split())}
            if find_existing(rows, stub):
                continue
            print(f"- {stub['title']} — {stub['author']} ({date_read or 'no date'})", file=sys.stderr)
            row = {c: '' for c in COLUMNS}
            row['date_read'] = date_read
            row['review'] = strip_html(src.get('My Review'))
            row['is_favorite'] = 'FALSE'
            row['is_reread'] = bool_str(int(src.get('Read Count') or 1) > 1)
            try:
                book = goodreads_book(stub['goodreads_id'])
                book['title'], book['author'] = stub['title'], stub['author']
                fill_row(row, book)
                save_cover(book.get('cover_source'), row)
            except Exception as e:
                print(f'  lookup failed ({e}); keeping the export data', file=sys.stderr)
                row.update(title=stub['title'], author=stub['author'], isbn13=isbn13,
                           goodreads_id=stub['goodreads_id'],
                           isbn=isbn13_to_10(isbn13),
                           page_count=src.get('Number of Pages', ''),
                           publisher=src.get('Publisher', ''),
                           year_published=src.get('Original Publication Year') or src.get('Year Published', ''))
                row['amazon_link'] = amazon_link(row['isbn'], '', row['title'], row['author'])
            row['is_fiction'] = row['is_fiction'] or 'FALSE'
            derive(row)
            rows.append(row)
            added += 1
            time.sleep(1)
    write_rows(rows)
    print(f'Added {added} books', file=sys.stderr)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest='cmd', required=True)

    s = sub.add_parser('lookup', help='show what a query finds, without saving')
    s.add_argument('query')
    s.set_defaults(func=cmd_lookup)

    s = sub.add_parser('add', help='look a book up and add it')
    s.add_argument('query')
    s.add_argument('--date-read', help='YYYY-MM-DD, default today')
    s.add_argument('--review', help='a few sentences')
    s.add_argument('--favorite', action='store_true')
    s.add_argument('--reread', action='store_true')
    fic = s.add_mutually_exclusive_group()
    fic.add_argument('--fiction', dest='fiction', action='store_true', default=None)
    fic.add_argument('--nonfiction', dest='fiction', action='store_false')
    s.add_argument('--genre')
    s.add_argument('--topic')
    s.add_argument('--title', help='override the looked-up title')
    s.add_argument('--author', help='override the looked-up author')
    s.add_argument('--dry-run', action='store_true', help='show the row without saving')
    s.set_defaults(func=cmd_add)

    s = sub.add_parser('vocab', help='list the genres and topics in use')
    s.set_defaults(func=cmd_vocab)

    s = sub.add_parser('enrich', help='fill in missing data and covers for existing books')
    s.add_argument('--limit', type=int)
    s.set_defaults(func=cmd_enrich)

    s = sub.add_parser('import-sheet', help='one-time import of the old Google Sheet CSV')
    s.add_argument('file')
    s.set_defaults(func=cmd_import_sheet)

    s = sub.add_parser('import-goodreads', help='add read books from a Goodreads export CSV')
    s.add_argument('file')
    s.add_argument('--since', help='only books read on or after YYYY-MM-DD')
    s.set_defaults(func=cmd_import_goodreads)

    args = p.parse_args()
    try:
        args.func(args)
    except LookupError as e:
        raise SystemExit(str(e))


if __name__ == '__main__':
    main()

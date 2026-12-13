---
name: add-book
description: Add a book Charlie finished to the Library (/library), looking up its cover and details. Use whenever Charlie says they read or finished a book, sends a title, ISBN, Goodreads or Amazon link to log, or asks to fix a book already in the library.
---

# Add a book to the Library

The Library's data is `static/library.csv` (one row per finished book) with
covers in `static/img/covers/`. `scripts/library.py` does the lookups and
writing; never edit covers by hand, and only edit the CSV directly to fix a
field on an existing row.

## Steps

1. **Look it up** without saving:
   ```bash
   python3 scripts/library.py lookup "<title author | ISBN | Goodreads URL | Amazon URL>"
   ```
   Check the title, author and year are the book Charlie means. If the match is
   wrong (a summary, a box set, another edition), pick one from the "Other
   matches" list and pass its Goodreads id as the query.
   It also says if the book is already in the library.

2. **Fill in Charlie's fields.** Always settle whether it's a reread: if Charlie
   didn't say, ask (one short question, together with anything else missing).
   Ask for nothing else Charlie already gave:
   - `--date-read YYYY-MM-DD`: when Charlie finished it. "Yesterday", "last week" are fine to convert; default is today
   - `--review "..."`: Charlie's few sentences, in Charlie's words. Never write one; leave it out if none is given
   - `--favorite`: only if Charlie says so
   - `--reread`: if Charlie had read it before. Always ask when it isn't clear; a book
     already in the list is a strong hint, and logging it again needs this flag
   - `--genre` and `--topic`: choose them yourself from the existing vocabulary
     (`python3 scripts/library.py vocab`), using the Goodreads genres from the lookup as a guide.
     Reuse an existing genre wherever one fits (Science Fiction, Fantasy, Middle
     Grade, Literature, History, Memoir, How-To, Philosophy, Technical, Graphic
     Novel, Mystery, Horror, Biography, Young Adult, Essays, Humor). Topic is a short
     subject like "Ancient Rome", "Computer History", "Star Wars"; it can be left empty
   - `--fiction` / `--nonfiction`: the lookup usually knows; override if it's wrong

3. **Add it:**
   ```bash
   python3 scripts/library.py add "<same query>" --date-read 2026-12-01 --genre Fantasy --topic Labyrinths --review "..."
   ```
   Show Charlie the saved row (title, author, date, genre, topic, review, favorite, reread)
   in a short list, and mention the cover was saved. Run `make build` if the
   project's dependencies are installed.

4. **Publish:** commit `static/library.csv` and the new cover with a message like
   `Library: add Piranesi by Susanna Clarke`, and push. Pushing to `main` deploys
   the site (`.github/workflows/deploy.yml`); if the session works on another
   branch, push there and tell Charlie it goes live once merged to `main`.

## Notes

- Amazon links carry the Amazon Associates tag `whatrocks09-20`; the script builds them
  from the ISBN. Old rows keep their `amzn.to` short links.
- The lookup reads Goodreads' public book pages and falls back to Open Library.
  If both are blocked in a cloud session, the environment needs `www.goodreads.com`,
  `i.gr-assets.com`, `openlibrary.org` and `covers.openlibrary.org` allowed.
- Several books at once: run `add` once per book.
- A Goodreads export CSV (My Books → Import and export) can be merged with
  `python3 scripts/library.py import-goodreads <file> --since YYYY-MM-DD`; it
  adds read-shelf books not already present, then genre and topic need filling in.

# fake-reference-checker

Are the references in your assignment real? Drop your Word or PDF file on a web page and see which ones exist, which have wrong details, and which nobody can find.

### [Open the checker](https://anasbalochh.github.io/fake-reference-checker/)

Free, no account, no limit on files, nothing to install. Your file stays on your computer.

[![test](https://github.com/anasbalochh/fake-reference-checker/actions/workflows/test.yml/badge.svg)](https://github.com/anasbalochh/fake-reference-checker/actions/workflows/test.yml)

![The checker with four references: one found, one with the wrong authors, one not found and one retracted](screenshot.png)

## Why

ChatGPT and other AI tools invent papers that sound right: a believable title, a real journal, a DOI that leads nowhere. Often you only notice when your teacher does.

## What it finds

| | |
|---|---|
| **Not found** | In none of the databases. Maybe invented, maybe only rare |
| **Wrong authors or year** | The title exists, but somebody else wrote it, or at another time |
| **Wrong DOI** | It doesn't exist, or belongs to another paper |
| **Retracted** | The journal has withdrawn the paper |
| **Cited, but not in the list** | And the other way round: in the list, but never cited |

It reads Word files (`.docx`), PDF and `.txt` files, and pasted lists in the usual styles: APA, Harvard, IEEE, Vancouver, MLA, Chicago.

## How often is it wrong?

I tried it in December 2026 with two lists:

| | Flagged | Found | Web page |
|---|---|---|---|
| **30 fake or wrong ones**, made by me in the way AI makes them: 10 invented, 5 real authors with an invented title, 5 wrong authors, 5 wrong years, 5 wrong DOIs | **30** | 0 | 0 |
| **56 real ones**, as authors typed them in 6 subjects | **21**: 17 not found, 4 with details that differ | 29 | 6 |

So it catches fakes well, and **about a third of the real references are flagged too**. Those were mostly reports, laws, a thesis, old French papers and Indonesian journals. Two of the four differences were real mistakes of the authors: a DOI of another paper and a wrong year.

The first version let 3 of the 30 through. I repaired that and ran the same list again, so expect a bit less on yours. In the last run OpenAlex had no free searches left for me. With it, 32 of the 56 were found. [All answers](bench)

**"Not found" is not proof that somebody cheated.** Theses, reports, laws, local journals and many books in languages other than English aren't in these databases. If you grade work with this, talk to the student first. "Found" doesn't mean that the paper says what it's cited for. Only reading it tells you that.

**PDF files.** I made eight PDFs with the 56 real references, with Word, Microsoft Edge and MuPDF: hanging indents, numbers, two columns, gaps, and nothing at all between the references. In seven, all 56 came out whole (one link got a space in it). In the one with nothing between them, 52 did. I haven't tried real LaTeX files yet, only an imitation in the tests. If a reference looks cut or glued together on the page, paste the list instead.

## What happens with your file

The page reads it in your browser and never uploads it. To look for a reference, it sends the text of that reference, and nothing else from your work, to these open databases: [OpenAlex](https://openalex.org), [Crossref](https://www.crossref.org), [Open Library](https://openlibrary.org), [DataCite](https://datacite.org) and [doi.org](https://www.doi.org). The page has no tracking, and its [security policy](index.html) lets it talk to nobody else.

A reference that is easy to find takes a second or two, the others often ten or more, because Crossref is slow. Allow a few minutes for a long list. OpenAlex answers about 100 searches a day for each network. After that the page goes on with the others, finds a bit less, and says so.

## What it can't do

- Read scans, photos and locked PDF files. Copy the list and paste it, or use your Word file.
- Tell whether a text was written by AI.
- Correct your commas and italics. Your library's guide or [Zotero](https://www.zotero.org) does that.

## Run it yourself

It is a page without a build step or dependencies. Serve the folder with any web server, such as `npx serve`. The tests need Node.js 22 or newer: `npm test`.

| File | What it does |
|---|---|
| [lib/docx.mjs](lib/docx.mjs) | Reads the text of a Word file |
| [lib/pdf.mjs](lib/pdf.mjs) | Reads the text of a PDF and puts the lines of each reference together |
| [lib/references.mjs](lib/references.mjs) | Finds the list, takes each reference apart, compares it with the citations in the text |
| [lib/lookup.mjs](lib/lookup.mjs) | Asks the databases and weighs their answers |
| [bench/](bench) | The references of the test above, with all answers |

## Contributing

Did it miss a fake one, or call a real one missing? [Open an issue](https://github.com/anasbalochh/fake-reference-checker/issues) with that reference. This is the most useful thing you can do.

## License

[MIT](LICENSE)

# The test

- `real.json`: 56 references as authors typed them, from the reference lists of papers on farming, concrete, machine learning, microfinance, nursing and teaching. They come from [Crossref](https://www.crossref.org). Bare links and sentence fragments are left out.
- `invented.json`: 30 references that are invented or wrong, with the kind of mistake.
- `*-answers.json`: what the checker said on 28 December 2026.

Run it again with `node bench/run.mjs invented` or `node bench/run.mjs real`. Each takes three to five minutes and asks the public databases, so please don't run it in a loop. The answers change a little with the databases and with how many free OpenAlex searches your network has left that day.

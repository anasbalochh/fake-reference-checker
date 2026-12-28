// node bench/run.mjs real|invented : checks every reference and writes the answers next to it
import { readFileSync, writeFileSync } from 'node:fs'
import { check } from '../lib/lookup.mjs'
import { parse } from '../lib/references.mjs'

const name = process.argv[2]
const file = (end) => new URL(`./${name}${end}.json`, import.meta.url)
const out = await Promise.all(JSON.parse(readFileSync(file(''), 'utf8')).map(async (one, i) => {
  const reference = parse(one.text, i)
  const { status, match, notes } = await check(reference)
  return { ...one, title: reference.title, author: reference.author, year: reference.year, status, notes, match: match && `${match.authors?.slice(0, 2).join(', ')} (${match.years?.join('/')}) ${match.full} [${match.source}]` }
}))
writeFileSync(file('-answers'), `${JSON.stringify(out, null, 1)}\n`)
console.log(out.reduce((all, { status, kind = 'real' }) => { (all[kind] ??= {})[status] = (all[kind][status] ?? 0) + 1; return all }, {}))

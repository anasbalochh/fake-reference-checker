// Asks open databases whether a reference exists, and compares what it says with what they know.
import { normal } from './references.mjs'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
/** One question at a time for each database, as they ask. */
const turns = new Map()
const closed = new Set()
async function ask(url, gap = 1050) {
  const host = new URL(url).host
  const before = turns.get(host) ?? Promise.resolve()
  let free
  turns.set(host, new Promise((resolve) => { free = resolve }))
  await before
  const start = Date.now()
  try {
    if (closed.has(host)) throw new Error(`${host} has had enough for today`)
    for (let attempt = 0; ; attempt++) {
      let answer
      try { answer = await fetch(url, { signal: AbortSignal.timeout(30_000) }) } catch (error) { if (attempt === 2) throw error }
      if (answer?.status === 404) return null
      if (answer?.ok) return await answer.json()
      // OpenAlex answers about 100 searches a day for each network
      if (host === 'api.openalex.org' && answer?.status === 429) closed.add(host)
      if (closed.has(host)) throw new Error(`${host} has had enough for today`)
      if (attempt === 2 || (answer && answer.status !== 429 && answer.status < 500)) throw new Error(`${host} answered ${answer?.status ?? 'nothing'}`)
      await wait(Math.min(Number(answer?.headers.get('retry-after')) || 2 * (attempt + 1), 15) * 1000)
    }
  } finally { setTimeout(free, Math.max(0, gap - (Date.now() - start))) }
}

const strip = (text) => String(text ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const fromCrossref = (one) => ({
  title: strip(one.title?.[0]), full: strip([one.title?.[0], one.subtitle?.[0]].filter(Boolean).join(': ')),
  authors: (one.author ?? one.editor ?? []).map(({ family, name }) => family ?? name).filter(Boolean),
  years: [...new Set(['published-print', 'published-online', 'published', 'issued', 'posted'].map((key) => one[key]?.['date-parts']?.[0]?.[0]).filter(Boolean))],
  where: strip(one['container-title']?.[0]), doi: one.DOI, link: `https://doi.org/${one.DOI}`,
  retracted: (one['updated-by'] ?? []).some(({ type }) => /retraction|removal|withdrawal/i.test(type)) || /^\W*(retracted|withdrawn)\b/i.test(strip(one.title?.[0])),
  source: 'Crossref',
})
const fromDatacite = ({ attributes: one }) => ({ title: strip(one.titles?.[0]?.title), full: strip(one.titles?.[0]?.title), authors: (one.creators ?? []).map(({ familyName, name }) => familyName ?? name?.split(',')[0]).filter(Boolean), years: [one.publicationYear].filter(Boolean), where: strip(typeof one.publisher === 'string' ? one.publisher : one.publisher?.name), doi: one.doi, link: `https://doi.org/${one.doi}`, source: 'DataCite' })
const fromOpenalex = (one) => ({ title: strip(one.title), full: strip(one.title), authors: (one.authorships ?? []).map(({ author, raw_author_name: raw }) => (author?.display_name ?? raw ?? '').split(' ').at(-1)).filter(Boolean), years: [one.publication_year].filter(Boolean), where: strip(one.primary_location?.source?.display_name), doi: one.doi?.replace('https://doi.org/', ''), link: one.doi ?? one.id, retracted: one.is_retracted === true, source: 'OpenAlex' })
const fromOpenlibrary = (one) => ({ title: strip(one.title), full: strip([one.title, one.subtitle].filter(Boolean).join(': ')), authors: (one.author_name ?? []).map((name) => name.split(' ').at(-1)), years: one.publish_year ?? [], where: 'Book', link: `https://openlibrary.org${one.key}`, source: 'Open Library' })

function pairs(text) {
  const words = normal(text).split(' ')
  return words.length < 2 ? words : words.slice(1).map((word, i) => `${words[i]} ${word}`)
}
/** 1 for the same words in the same order, 0 for nothing in common. */
export function alike(a, b) {
  const [first, second] = [pairs(a), pairs(b)]
  const left = [...second]
  let both = 0
  for (const pair of first) { const at = left.indexOf(pair); if (at !== -1) { left.splice(at, 1); both++ } }
  return (2 * both) / (first.length + second.length || 1)
}

export function weigh(reference, work) {
  const text = ` ${normal(reference.text)} `
  const words = normal(work.title).split(' ')
  const mine = reference.title ?? ''
  // "Title" for "Title: and a subtitle" is common, in both directions
  const heads = [work.title, work.full].flatMap((title) => [title, title.split(/[:?–—]\s/)[0]])
  let title = Math.max(alike(mine, work.title), alike(mine, work.full))
  const main = mine.split(/[:?–—]\s/)[0]
  if (normal(main).split(' ').length >= 3 && heads.some((head) => normal(head) === normal(main)) && (mine === main || normal(work.title) === normal(main))) title = Math.max(title, 0.9)
  if (words.length >= 5 && text.includes(` ${words.join(' ')} `)) title = Math.max(title, 0.95)
  const names = work.authors.map(normal).filter(Boolean)
  const author = !names.length ? null : names.some((name) => text.includes(` ${name} `) || (name.includes(' ') && text.includes(` ${name.split(' ').at(-1)} `)))
  const first = !names.length ? null : text.slice(0, 260).includes(` ${names[0]} `) || text.slice(0, 260).includes(` ${names[0].split(' ').at(-1)} `)
  // One common name among many authors is no proof: the first ones have to fit
  const lead = first === null ? null : first || names.some((name) => name === normal(reference.author) || name.split(' ').at(-1) === normal(reference.author).split(' ').at(-1))
  const year = !work.years.length || !reference.year ? null : work.years.some((one) => Math.abs(one - reference.year) <= 1)
  return { title, author: author && lead, first, year, work, points: title * 3 + (author ? 1 : 0) + (first ? 0.3 : 0) + (year ? 0.7 : 0) + (work.source === 'Crossref' ? 0.05 : 0) }
}

const best = (reference, works) => works.filter(({ title }) => title).map((work) => weigh(reference, work)).sort((a, b) => b.points - a.points)[0]
const good = (one) => one && one.title >= 0.8 && one.author !== false && one.year !== false && (one.author || one.year)

async function byDoi(doi) {
  const safe = encodeURIComponent(doi).replaceAll('%2F', '/')
  const known = await ask(`https://api.crossref.org/works/${safe}`, 250)
  if (known) return fromCrossref(known.message)
  const other = await ask(`https://api.datacite.org/dois/${safe}`, 200)
  if (other) return fromDatacite(other.data)
  const handle = await ask(`https://doi.org/api/handles/${safe}`, 200)
  return handle?.responseCode === 1 ? { elsewhere: true, link: `https://doi.org/${doi}` } : null
}

/**
 * found: it exists, and author and year fit. different: something close exists, but details don't fit.
 * missing: in none of the databases. web: a web page, to open by hand. retracted. unknown: no answer.
 */
export async function check(reference) {
  const notes = []
  const result = (status, match, more) => ({ status, match: match?.work ?? match ?? null, notes: more ? [...notes, more] : notes })
  let failed = 0
  const tries = async (work) => { try { return await work() } catch { failed++; return undefined } }
  let top
  const doi = reference.doi ?? (reference.arxiv && `10.48550/arXiv.${reference.arxiv}`)
  if (doi) {
    const work = await tries(() => byDoi(doi))
    if (work === null) notes.push(reference.doi ? `The DOI ${doi} does not exist.` : `arXiv has no paper ${reference.arxiv}.`)
    else if (work?.elsewhere) return result('web', work, 'The DOI exists, but the databases here have no details. Open it and compare.')
    else if (work) {
      const one = weigh(reference, work)
      if (one.title >= 0.6 || (one.title >= 0.3 && one.first && one.year)) top = one
      else notes.push(`The DOI belongs to another work: “${work.full}”.`)
    }
  }
  const wrongDoi = notes.length > 0
  const search = async (url, list, from, gap) => {
    const data = await tries(() => ask(url, gap))
    const one = data && best(reference, list(data).map(from))
    if (one && (!top || one.points > top.points)) top = one
  }
  const title = reference.title && normal(reference.title).split(' ').length > 1 ? reference.title : reference.text
  // OpenAlex takes a second, Crossref often ten
  if (!good(top)) await search(`https://api.openalex.org/works?per-page=8&filter=title.search:${encodeURIComponent(normal(title).split(' ').slice(0, 25).join(' '))}`, (data) => data.results, fromOpenalex, 200)
  failed = 0
  const book = good(top) ? null : search(`https://openlibrary.org/search.json?limit=8&fields=key,title,subtitle,author_name,publish_year&q=${encodeURIComponent(`${normal(title.split(':')[0])} ${normal(reference.author)}`.trim())}`, (data) => data.docs, fromOpenlibrary, 400)
  if (!good(top)) await search(`https://api.crossref.org/works?rows=8&query.bibliographic=${encodeURIComponent(reference.text.replace(/https?:\/\/\S+/g, '').slice(0, 400))}`, (data) => data.message.items, fromCrossref)
  const looksLikeWeb = reference.url && !/\b\d+\s?\(\d+\)|\bpp?\.\s?\d|\bvol\b/i.test(reference.text)
  await book
  if (top?.work.retracted && top.title >= 0.8) return result('retracted', top, 'This paper was retracted. Don’t rely on it.')
  if (good(top)) return wrongDoi ? result('different', top, 'The work itself exists, with another DOI.') : result('found', top)
  // Pages of organisations often share their title with some paper
  if (looksLikeWeb && !reference.doi && !(top?.title >= 0.8 && top.author)) return result('web', null, 'A web page. Open the link and see for yourself.')
  if (top && top.title >= 0.8) {
    if (top.author === false) notes.push(`The authors don’t fit. This title is by ${top.work.authors.slice(0, 3).join(', ')}${top.work.authors.length > 3 ? ' and others' : ''}.`)
    if (top.year === false) notes.push(`The year doesn’t fit: ${[...top.work.years].sort().slice(0, 1)}, not ${reference.year}.`)
    if (!notes.length) notes.push('Title found, but neither author nor year could be compared.')
    return result('different', top)
  }
  if (top && top.title >= 0.55 && top.first && top.year) return result('different', top, 'The title is not quite the same.')
  if (failed && !wrongDoi) return result('unknown', null, 'A database did not answer. Try again later.')
  const rare = /\b(thesis|dissertation|unpublished|report|working paper|act|law|regulation|standard|ministry|government|govt|commission|department|bureau|handbook|census|statistics|manual|patent)\b/i.test(reference.text)
  return result('missing', null, `${closed.size ? 'Not in Crossref or Open Library. OpenAlex, which knows more, has no free searches left today for your network. Try this one again tomorrow.' : 'Not in OpenAlex, Crossref or Open Library.'}${rare && !wrongDoi ? ' It looks like a report, thesis, law or the like, which they often don’t have. Your library can help.' : ''}`)
}

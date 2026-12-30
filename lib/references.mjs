// Finds the list of references in a text, takes each one apart, and compares the list with the text.
export const normal = (text) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/ı/g, 'i').replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const HEADING = /^\W*(?:(?:chapter\s+)?[\dIVX]+[.:)]?\s+)?(?:list of references|references?(?: list)?|reference list|bibliography|works cited|literature cited|references and bibliography|sources|citations)\s*:?\W*$/i
const AFTER = /^\W*(?:[A-Z\d]+[.:)]?\s+)?(?:appendix|appendices|annex(?:ure)?|acknowledge?ments?|author biograph(?:y|ies)|about the authors?)\b.{0,60}$/i
const NUMBER = /^\s*(?:\[(\d{1,3})\]|\((\d{1,3})\)|(\d{1,3})[.)])\s+(?=\S)/
const YEAR = /\b(1[6-9]\d\d|20\d\d)([a-z])?\b/
// "Khan, A." / "Khan A," / "A. Khan," / "World Health Organization. (2020)" / "Khan, Ahmed."
const OPENING = /^(?:[\p{Lu}][\p{L}'’-]+(?:\s[\p{Lu}][\p{L}'’-]+)?,?\s(?:\p{Lu}\.|\p{Lu}{1,3}\b)|(?:\p{Lu}\.[\s-]?){1,3}\s?[\p{Lu}][\p{L}'’-]+|[\p{Lu}][\p{L}'’-]+,\s\p{Lu}\p{L}+|(?:[\p{L}&'’-]+\s){0,8}[\p{L}'’-]+\.?,?\s\((?:\d{4}|n\.d\.))/u

export const isHeading = (line) => HEADING.test(line)
export const isAfter = (line) => line.length < 80 && AFTER.test(line)
export const listNumber = (line) => { const hit = line.match(NUMBER); return hit ? Number(hit[1] ?? hit[2] ?? hit[3]) : null }
export const isOpening = (line) => OPENING.test(line)

export function split(lines) {
  const numbered = lines.filter((line) => NUMBER.test(line)).length
  const entries = []
  let gap = true
  const spaced = lines.filter((line, i) => line.trim() && lines[i - 1]?.trim() === '').length > lines.filter((line) => line.trim()).length * 0.3
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ').trim()
    if (!line) { gap = true; continue }
    const last = entries.at(-1)
    const fresh = !last || (numbered >= 2 && numbered * 8 >= lines.length ? NUMBER.test(line)
      : (spaced && gap && !/^(https?:|doi)/i.test(line)) || (!/^(https?:|doi|\p{Ll})/iu.test(line) || /^\p{Lu}/u.test(line)) && (OPENING.test(line) || (/[.\d/)\]]$/.test(last) && YEAR.test(last) && YEAR.test(line))))
    if (fresh) entries.push(line)
    else entries[entries.length - 1] = /[-/]$/.test(last) && /https?:|doi/i.test(last) ? last + line : `${last} ${line}`
    gap = false
  }
  return entries.filter((entry) => entry.length > 20)
}

const clean = (title) => title?.replace(/^[\s"“”'‘’*]+|[\s"“”'‘’.,:*]+$/g, '').replace(/\s*[[(](?:online|internet|doctoral|master|phd|e-?book|computer software|data ?set|preprint|\d+(?:st|nd|rd|th) ed)[^\])]*[\])].*$/i, '').trim()

/** The first sentence, without stopping at "vs." or at initials. */
function sentence(text) {
  const end = text.search(/(?<!\b(?:vs|no|vol|ed|eds|st|dr|mr|al|pp|cf|\p{Lu}))(?:[.](?=\s+[\p{Lu}\d"“'‘]|\s*$|\s+(?:in|doi|https?):?\s)|[?!](?=\s+[\p{Lu}\d]|\s*$))/u)
  return end === -1 ? text : text.slice(0, end + 1)
}

export function parse(raw, index = 0) {
  const number = raw.match(NUMBER)
  const text = raw.replace(NUMBER, '').trim()
  const joined = text.replace(/(doi\.org\/|doi:\s?)\s*(10\.)/i, '$1$2')
  const doi = joined.match(/\b10\.\d{4,9}\/[^\s"<>]+/)?.[0].replace(/[.,;:)\]]+$/, (end) => (end.startsWith(')') && /\([^)]*$/.test(joined.match(/\b10\.\d{4,9}\/[^\s"<>]+/)[0].slice(0, -end.length)) ? ')' : ''))
  const arxiv = text.match(/arxiv(?:\.org\/(?:abs|pdf)\/|[:\s]+(?:preprint\s+)?(?:arxiv:)?\s*)(\d{4}\.\d{4,5})/i)?.[1]
  const url = text.match(/https?:\/\/[^\s"<>]+/g)?.map((one) => one.replace(/[.,;)\]]+$/, '')).find((one) => !/doi\.org/.test(one))
  const bare = text.replace(/https?:\/\/\S+/g, ' ').replace(/\b(?:doi:?\s*)?10\.\d{4,9}\/\S+/gi, ' ').replace(/\s+/g, ' ')
  const inBrackets = bare.match(/\((?:[^()]*?\b)?(1[6-9]\d\d|20\d\d)([a-z])?\b[^()]*\)/)
  const years = [...bare.replace(/\b\d+\s?[-–]\s?\d+\b/g, ' ').matchAll(/\b(1[6-9]\d\d|20\d\d)([a-z])?\b/g)]
  const early = inBrackets && inBrackets.index < 250 ? inBrackets : null
  const year = early ?? (inBrackets || years.at(-1))
  const quoted = bare.match(/[“"]([^”"]{8,}?)[”"]/)?.[1] ?? bare.match(/(?:^|[\s(])[‘']([^\n]{12,}?)[,.]?[’'](?=[\s,.]|$)/)?.[1]
  let title = quoted
  if (!title && early) title = sentence(bare.slice(early.index + early[0].length).replace(/^[\s.,:]+/, ''))
  if (!title) {
    // Vancouver and others: authors. Title. Journal … or: Khan A, Ali B. Title
    const start = bare.match(/^.*?(?:\bet al\.?|[\p{L}'’-]{2,}\s\p{Lu}{1,3}|\p{L}{2,},\s(?:\p{Lu}\.[\s-]?)+|(?:\p{Lu}\.\s?)+\p{L}[\p{L}'’-]+|\p{L}{2,},\s\p{L}{2,}(?:,? and [^.]{3,60})?)[.,:]\s+(?!(?:and|&|\p{Lu}\.|[\p{L}'’-]+\s\p{Lu}{1,3}[,.]))(?=[\p{Lu}\d])/u)
    title = sentence(start ? bare.slice(start[0].length) : bare)
    if (start && normal(title).split(' ').length < 2) title = undefined
  }
  const head = bare.slice(0, early ? early.index : 200)
  const author = /^(?:\p{Lu}\.[\s-]?)+/u.test(head) ? head.replace(/^(?:\p{Lu}\.[\s-]?)+/u, '').match(/^(?:(?:de|van|von|der|den|di|da|la|le|al|el|bin|ibn|del|ten|ter)[\s-])*[\p{L}'’-]+/iu)?.[0] : head.match(/^(?:(?:de|van|von|der|den|di|da|la|le|al|el|bin|ibn|del|ten|ter)[\s-])*[\p{L}'’-]+/iu)?.[0]
  return { index, number: number ? Number(number[1] ?? number[2] ?? number[3]) : null, raw, text, doi, arxiv, url, title: clean(title), year: year ? Number(year[1]) : null, letter: year?.[2] ?? '', author: author ?? '' }
}

/** The list at the end of a document; a text without a heading counts as a list if it looks like one. */
export function read(text) {
  const lines = text.replaceAll('\r\n', '\n').replace(/\u00ad/g, '').replace(/[\u00a0\u2007\u202f]/g, ' ').split('\n')
  let start = -1
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].length < 60 && HEADING.test(lines[i]) && lines.slice(i + 1).filter((line) => line.trim().length > 20).length) { start = i; break }
  const list = start === -1 ? lines : lines.slice(start + 1)
  const stop = list.findIndex((line, i) => i > 0 && line.length < 80 && AFTER.test(line))
  const references = split(stop === -1 ? list : list.slice(0, stop)).map(parse)
  if (start === -1 && references.filter(({ year, doi }) => year || doi).length < references.length / 2) return { references: [], body: '', heading: false }
  return { references, body: start === -1 ? '' : lines.slice(0, start).join('\n'), heading: start !== -1 }
}

const NOT_NAMES = new Set('january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec in since from until during by figure fig table chapter section equation see also e g i cf the between after before spring summer autumn winter fall version accessed retrieved updated published around circa approximately and or of to for as on at n least up over about early late mid year years'.split(' '))

/** What is cited but not in the list, and what is in the list but not cited. */
export function compare({ body, references }) {
  if (body.length < 200 || !references.length) return null
  const numbers = new Set()
  for (const [, inside] of body.matchAll(/\[(\d{1,3}(?:\s*[-–—,;]\s*\d{1,3})*)\]/g)) {
    for (const part of inside.split(/[,;]/)) {
      const [from, to = from] = part.split(/[-–—]/).map(Number)
      if (from > 0 && to >= from && to - from < 100) for (let n = from; n <= to; n++) numbers.add(n)
    }
  }
  const cited = new Map()
  const add = (name, year, shown) => {
    const first = normal(name.split(/\s+(?:et\b|and\b|&)|,|&/)[0] ?? '')
    if (first && !first.split(' ').some((word) => /^\d/.test(word)) && !NOT_NAMES.has(first.split(' ')[0]) && /^\p{L}/u.test(first) && first.split(' ').length <= 8) cited.set(`${first} ${year}`, { first, year: Number(year.slice(0, 4)), letter: year.slice(4), shown: shown.replace(/\s+/g, ' ').trim() })
  }
  for (const [, inside] of body.matchAll(/\(([^()]{0,400}?\b(?:1[89]|20)\d\d[a-z]?[^()]{0,400}?)\)/g)) {
    for (const part of inside.split(';')) {
      const one = part.trim().match(/^(?:(?:see|e\.g\.|cf\.|also|as cited in|cited in|i\.e\.)[,\s]+)*((?:(?:de|van|von|der|al|el|la)[\s-])?\p{Lu}[^\d]*?),?\s+((?:1[89]|20)\d\d[a-z]?)((?:\s*,\s*(?:(?:1[89]|20)\d\d)?[a-z]?\b(?!\.))*)/iu)
      if (one && /^\p{L}/u.test(one[1]) && /\p{Lu}/u.test(one[1])) { add(one[1], one[2], `${one[1]}, ${one[2]}`); for (const [more] of one[3].matchAll(/(?:1[89]|20)\d\d[a-z]?/g)) add(one[1], more, `${one[1]}, ${more}`) }
    }
  }
  for (const [, name, year] of body.matchAll(/((?:(?:de|van|von|der|al|el)[\s-])*\p{Lu}[\p{L}'’-]+(?:,?\s(?:and|&)\s\p{Lu}[\p{L}'’-]+|\s+et\s+al\.?,?)?)(?:['’]s)?\s+\(((?:1[89]|20)\d\d[a-z]?)(?=[\s,):;])/gu)) add(name, year, `${name} (${year})`)

  const numbered = numbers.size > cited.size
  if (numbered) {
    const at = (reference) => reference.number ?? reference.index + 1
    const known = new Set(references.map(at))
    return { style: 'numbers', missing: [...numbers].filter((n) => !known.has(n)).sort((a, b) => a - b).map((n) => `[${n}]`), unused: references.filter((one) => !numbers.has(at(one))).map(({ index }) => index) }
  }
  if (!cited.size) return null
  const used = new Set()
  const missing = []
  for (const { first, year, letter, shown } of cited.values()) {
    const words = first.split(' ')
    const hits = references.filter((one) => {
      const head = ` ${normal(one.text.slice(0, 160))} `
      const same = head.startsWith(` ${first} `) || normal(one.author) === first || (words.length === 1 && head.split(' ').slice(1, 5).includes(first)) || (words.length > 1 && head.includes(` ${first} `))
        // "WHO" for "World Health Organization"
        || (/^\p{L}{2,8}$/u.test(first) && one.text.slice(0, 160).match(/^[^.(,]+/)?.[0].split(/\s+/).filter((word) => /^\p{Lu}/u.test(word)).map((word) => word[0]).join('').toLowerCase() === first)
      return same && one.year === year && (!letter || !one.letter || one.letter === letter)
    })
    if (hits.length) for (const { index } of hits) used.add(index)
    else missing.push(shown)
  }
  return { style: 'names', missing, unused: references.filter(({ index }) => !used.has(index)).map(({ index }) => index) }
}

import { docxText } from './lib/docx.mjs'
import { check } from './lib/lookup.mjs'
import { compare, read } from './lib/references.mjs'

const $ = (id) => document.getElementById(id)
const WORDS = { found: 'Found', different: 'Check', missing: 'Not found', retracted: 'Retracted', web: 'Open it', unknown: 'No answer' }
const EXAMPLE = `References
Braun, V., & Clarke, V. (2006). Using thematic analysis in psychology. Qualitative Research in Psychology, 3(2), 77–101.
Johnson, P., & Clark, D. (1989). Perceived usefulness, perceived ease of use, and user acceptance of information technology. MIS Quarterly, 13(3), 319–340.
Smith, J., & Johnson, L. (2021). The impact of social media usage on academic performance among undergraduate students in South Asia. Journal of Educational Psychology and Technology, 45(3), 234–251.
Wakefield, A. J., et al. (1998). Ileal-lymphoid-nodular hyperplasia, non-specific colitis, and pervasive developmental disorder in children. The Lancet, 351(9103), 637–641.`

function make(tag, name, text) {
  const one = document.createElement(tag)
  if (name) one.className = name
  if (text) one.textContent = text
  return one
}

let run = 0
let done = []
async function start(text) {
  const mine = ++run
  const { references, body } = read(text)
  $('message').textContent = references.length ? '' : 'I found no list of references. It should come at the end, under a heading such as “References”. You can also paste the list alone.'
  $('results').hidden = !references.length
  if (!references.length) return
  done = references.map((reference) => ({ reference }))
  $('stop').disabled = false
  $('refs').replaceChildren(...references.map(({ raw }) => {
    const row = make('li')
    const text = make('div')
    text.append(make('p', '', raw))
    row.append(make('span', 'tag waiting', 'Waiting'), text)
    return row
  }))
  const cited = compare({ body, references })
  $('citations').replaceChildren(...!cited ? [] : [
    cited.missing.length && `Cited in the text, but not in the list: ${cited.missing.join('; ')}`,
    cited.unused.length && `In the list, but I saw no citation in the text: ${cited.unused.map((i) => (cited.style === 'numbers' ? `[${references[i].number ?? i + 1}]` : `${references[i].author} (${references[i].year ?? 'no year'})`)).join('; ')}`,
  ].filter(Boolean).map((line) => make('p', '', line)))
  count()
  $('summary').focus({ preventScroll: true })
  $('results').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  const queue = [...references.entries()]
  const worker = async () => {
    const [i, reference] = queue.shift() ?? []
    if (!reference || mine !== run) return
    $('refs').children[i].firstChild.textContent = 'Looking…'
    let answer
    try { answer = await check(reference) } catch { answer = { status: 'unknown', notes: ['Something went wrong with this one.'] } }
    if (mine !== run) return
    done[i] = { reference, ...answer }
    show(i)
    count()
    return worker()
  }
  await Promise.all(Array.from({ length: 5 }, worker))
  if (mine !== run) return
  $('stop').disabled = true
}

function show(i) {
  const { status, notes, match, reference } = done[i]
  const [tag, text] = $('refs').children[i].children
  tag.className = `tag ${status}`
  tag.textContent = WORDS[status]
  for (const note of notes) text.append(make('p', 'note', note))
  if (match?.title) {
    const line = make('p', 'match', `${status === 'different' ? 'Exists: ' : ''}${match.authors.slice(0, 3).join(', ')}${match.authors.length > 3 ? ' and others' : ''} (${[...match.years].sort()[0] ?? 'no year'}). ${match.full}. ${match.where ? `${match.where}. ` : ''}`)
    line.append(link(match.link, `Open (${match.source})`))
    text.append(line)
  } else if (match?.link || reference.url) text.append(link(match?.link ?? reference.url, 'Open the link'))
  if (status === 'missing') text.append(link(`https://scholar.google.com/scholar?q=${encodeURIComponent(reference.title ?? reference.text)}`, 'Look for it on Google Scholar'))
}
function link(address, text) {
  const one = make('a', '', text)
  if (/^https?:\/\//.test(address)) one.href = address
  one.target = '_blank'
  one.rel = 'noopener noreferrer'
  return one
}
function count() {
  const ready = done.filter(({ status }) => status)
  const many = (status) => ready.filter((one) => one.status === status).length
  const parts = [['missing', 'not found'], ['different', 'to check'], ['retracted', 'retracted'], ['web', 'to open yourself'], ['unknown', 'without an answer'], ['found', 'found']].filter(([status]) => many(status)).map(([status, word]) => `${many(status)} ${word}`)
  $('summary').textContent = `${ready.length} of ${done.length} references checked${parts.length ? `: ${parts.join(', ')}` : ''}`
  $('progress').max = done.length
  $('progress').value = ready.length
}

async function open(file) {
  $('message').textContent = ''
  try {
    if (file.size > 60_000_000) throw new Error('This file is too large.')
    if (/\.pdf$/i.test(file.name)) throw new Error('PDF files don’t keep their lines well. Use your Word file, or copy the list of references from the PDF and paste it.')
    if (/\.doc$/i.test(file.name)) throw new Error('This is an old Word file. In Word, use “Save as” and choose .docx.')
    await start(/\.txt$/i.test(file.name) ? await file.text() : await docxText(await file.arrayBuffer()))
  } catch (error) {
    run++
    $('results').hidden = true
    $('message').textContent = error.message
  }
}

$('file').onchange = ({ target }) => { if (target.files[0]) open(target.files[0]); target.value = '' }
for (const name of ['dragover', 'drop', 'dragleave']) {
  document.addEventListener(name, (event) => {
    event.preventDefault()
    $('drop').classList.toggle('over', name === 'dragover')
    if (name === 'drop' && event.dataTransfer.files[0]) open(event.dataTransfer.files[0])
  })
}
$('form').onsubmit = (event) => { event.preventDefault(); if ($('list').value.trim()) start($('list').value); else $('message').textContent = 'Choose a Word file, or paste your list first.' }
$('example').onclick = () => { $('list').value = EXAMPLE; start(EXAMPLE) }
$('stop').onclick = () => { run++; $('stop').disabled = true; for (const row of $('refs').children) if (/Waiting|Looking/.test(row.firstChild.textContent)) row.firstChild.textContent = 'Stopped' }
$('copy').onclick = async () => {
  const bad = done.filter(({ status }) => status && status !== 'found')
  await navigator.clipboard.writeText(bad.map(({ reference, status, notes }) => `${WORDS[status]}: ${reference.raw}\n  ${notes.join(' ')}`).join('\n\n') || 'No problems found.')
  $('copy').textContent = 'Copied'
  setTimeout(() => { $('copy').textContent = 'Copy the problems' }, 2000)
}

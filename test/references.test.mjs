import assert from 'node:assert/strict'
import { test } from 'node:test'
import { docxText, paragraphs } from '../lib/docx.mjs'
import { weigh } from '../lib/lookup.mjs'
import { compare, parse, read } from '../lib/references.mjs'
import { makeDocx, word } from './docx.mjs'

const APA = 'Braun, V., & Clarke, V. (2006). Using thematic analysis in psychology. Qualitative Research in Psychology, 3(2), 77–101. https://doi.org/10.1191/1478088706qp063oa'

test('reads the text of a Word file', async () => {
  const text = await docxText(makeDocx({ 'word/document.xml': word(['Essay', 'References', APA]), 'word/footnotes.xml': word(['A note']) }))
  assert.equal(text.trim(), `A note\n\nEssay\nReferences\n${APA}`)
  assert.deepEqual(paragraphs('<w:p><w:r><w:t>one</w:t><w:tab/><w:t>two</w:t></w:r><w:del><w:r><w:t>gone</w:t></w:r></w:del><w:r><w:instrText>FIELD</w:instrText></w:r></w:p>')[0], 'one two')
  await assert.rejects(docxText(new TextEncoder().encode('not a word file, but long enough for one').buffer), /not a Word file/)
  await assert.rejects(docxText(makeDocx({ 'other.xml': '<a/>' })), /no text/)
})

test('takes the usual styles apart', () => {
  for (const [text, title, author, year] of [
    [APA, 'Using thematic analysis in psychology', 'Braun', 2006],
    ["Garcia, M. and Lee, H. (2020) 'Mobile banking trust and rural women', Journal of Banking, 8(1), pp. 55-73.", 'Mobile banking trust and rural women', 'Garcia', 2020],
    ['[3] K. He, X. Zhang, and J. Sun, "Deep residual learning for image recognition," in Proc. IEEE CVPR, 2016, pp. 770–778.', 'Deep residual learning for image recognition', 'He', 2016],
    ['LeCun Y, Bengio Y, Hinton G. Deep learning. Nature. 2015;521(7553):436-444.', 'Deep learning', 'LeCun', 2015],
    ["Rodriguez L, Kim S, O'Brien P. Sleep debt and grades: a cohort. J Am Coll Health. 2021;69(8):912-920.", 'Sleep debt and grades: a cohort', 'Rodriguez', 2021],
    ['Creswell, John W. "Research Design." SAGE, 2014.', 'Research Design', 'Creswell', 2014],
    ['World Health Organization. (2020). Global report on diabetes. https://www.who.int/publications/x', 'Global report on diabetes', 'World', 2020],
    ['van der Berg, S. (2008). Poverty and education. UNESCO.', 'Poverty and education', 'van der Berg', 2008],
  ]) {
    const one = parse(text)
    assert.deepEqual([one.title, one.author, one.year], [title, author, year])
  }
  assert.equal(parse(APA).doi, '10.1191/1478088706qp063oa')
  assert.equal(parse('A, B. (1998). Title of it. The Lancet. doi:10.1016/S0140-6736(97)11096-0.').doi, '10.1016/S0140-6736(97)11096-0')
  assert.equal(parse('Vaswani, A. (2017). Attention is all you need. arXiv preprint arXiv:1706.03762.').arxiv, '1706.03762')
})

test('finds the list at the end, also with broken lines', () => {
  const { references, heading } = read(`Contents\nReferences 12\nText.\n\nReferences\nBraun, V., & Clarke, V. (2006). Using thematic analysis\nin psychology. Qualitative Research in Psychology, 3(2), 77–101.\nhttps://doi.org/10.1191/1478088706qp063oa\nDavis, F. D. (1989). Perceived usefulness. MIS Quarterly, 13(3), 319–340.\nAppendix A\nQuestions, 2020`)
  assert.equal(heading, true)
  assert.deepEqual(references.map(({ author, doi }) => [author, doi]), [['Braun', '10.1191/1478088706qp063oa'], ['Davis', undefined]])
  assert.equal(read('[1] A. Khan, "One title here," J. Test, 2020.\n[2] B. Ali, "Another title\nhere," J. Test, 2021.').references.length, 2)
  assert.equal(read('Just a text.\nIt has no list at all, only some lines.').references.length, 0)
})

test('compares the citations in the text with the list', () => {
  const body = 'Filler. '.repeat(30)
  const references = [APA, 'Davis, F. D. (1989). Perceived usefulness. MIS Quarterly.', 'World Health Organization. (2020). Report on health. Geneva.'].map(parse)
  assert.deepEqual(compare({ body: `${body} (Braun & Clarke, 2006; Khan et al., 2019). In (March 2020) the WHO (2020) said`, references }), { style: 'names', missing: ['Khan et al., 2019'], unused: [1] })
  assert.deepEqual(compare({ body: `${body} as shown [1], [3-4]`, references }), { style: 'numbers', missing: ['[4]'], unused: [1] })
  assert.equal(compare({ body, references }), null)
})

test('weighs title, author and year', () => {
  const work = { title: 'Using thematic analysis in psychology', full: 'Using thematic analysis in psychology', authors: ['Braun', 'Clarke'], years: [2006], source: 'Crossref' }
  const same = weigh(parse(APA), work)
  assert.deepEqual([same.title, same.author, same.year], [1, true, true])
  const other = weigh(parse(APA.replace('Braun, V., & Clarke, V. (2006)', 'Johnson, P. (2013)')), work)
  assert.deepEqual([other.title, other.author, other.year], [1, false, false])
  const many = weigh(parse('R. Kumar and L. Zhang, "Deep residual learning for image recognition," in Proc. CVPR, 2016.'), { title: 'Deep residual learning for image recognition', full: '', authors: ['He', 'Zhang', 'Ren'], years: [2016] })
  assert.equal(many.author, false)
  assert.ok(weigh(parse('Khan, A. (2021). Deep learning for exam grading in rural schools. Journal.'), { ...work, title: 'Deep learning', full: 'Deep learning' }).title < 0.5)
})

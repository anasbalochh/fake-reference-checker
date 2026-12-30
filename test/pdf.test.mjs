import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layOut, pdfText } from '../lib/pdf.mjs'
import { read } from '../lib/references.mjs'
import { line, makePdf, stream } from './pdf.mjs'

const raws = async (pdf) => read(await pdfText(pdf)).references.map(({ raw }) => raw)

test('finds each reference by its hanging indent, over two pages, without headers and page numbers', async () => {
  const text = await pdfText(makePdf([
    line(50, 780, 'My thesis') + line(50, 700, 'Khan (2020) says so in this chapter.') + line(50, 640, 'References', 16) + line(50, 600, 'Khan, A. (2020). Reading in the first year of school. Journal of') + line(80, 585, 'Reading, 3(2), 1-9.') + line(50, 570, 'Lee, B. (2019). Short titles. Oxford.') + line(300, 20, '1'),
    line(50, 780, 'My thesis') + line(80, 740, 'Second edition of the same book.') + line(50, 725, 'Malik, C. (2018). A third title that is here. Lahore: Sang-e-Meel.') + line(300, 20, '2'),
    line(50, 780, 'My thesis') + line(50, 740, 'Appendix A') + line(50, 700, 'The questions I asked.') + line(300, 20, '3'),
  ]))
  const { references, body } = read(text)
  assert.deepEqual(references.map(({ raw }) => raw), ['Khan, A. (2020). Reading in the first year of school. Journal of Reading, 3(2), 1-9.', 'Lee, B. (2019). Short titles. Oxford. Second edition of the same book.', 'Malik, C. (2018). A third title that is here. Lahore: Sang-e-Meel.'])
  assert.equal(body, 'Khan (2020) says so in this chapter.')
})

test('goes by the numbers, and is not misled by a number at the start of a line', async () => {
  assert.deepEqual(await raws(makePdf([line(50, 700, 'References') + line(50, 680, '[1] A. Khan, "A title of some length," J. Test, vol. 15, pp. 133-') + line(70, 668, '146. June 2018.') + line(50, 656, '[2] B. Lee, "Another title of some length," J. Test, 2019. https://doi.org/10.1000/ab') + line(70, 644, 'c123.')])),
    ['[1] A. Khan, "A title of some length," J. Test, vol. 15, pp. 133-146. June 2018.', '[2] B. Lee, "Another title of some length," J. Test, 2019. https://doi.org/10.1000/abc123.'])
})

test('reads fonts with their own letters, kerning and cut words, as LaTeX makes them', async () => {
  const program = '%!PS\n/Encoding 256 array\ndup 12 /fi put\ndup 34 /quotedblright put\ndup 92 /quotedblleft put\nreadonly def\ncurrentfile eexec'
  const font = ['<< /Type /Font /Subtype /Type1 /BaseFont /ABCDEF+CMR10 /FirstChar 0 /LastChar 255 /Widths 7 0 R /FontDescriptor 6 0 R >>', '<< /Type /FontDescriptor /FontFile 8 0 R >>', `[${Array(256).fill(500).join(' ')}]`, stream(program)]
  const page = 'BT /F1 10 Tf 50 700 Td [(Refer)18(ences)]TJ 0 -20 Td [(Khan,)-333(A.)-333(\\(2020\\).)-333(Scienti\\014c)-333(edu-)]TJ 0 -12 Td [(cation)-333(and)-333(self-)]TJ T* 0 -12 Td [(e\\016cacy.)-333(T)83(est)-333(Press.)]TJ ET'
  const text = await pdfText(makePdf([line(50, 760, 'On education and self-efficacy in class') + page], font))
  assert.match(text, /References/)
  assert.match(text, /Khan, A\. \(2020\)\. Scientific education and self-/)
  assert.match(text, /Test Press\./)
})

test('reads two-byte fonts with a table of letters', async () => {
  const cmap = 'begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange 2 beginbfrange <0001> <001A> <0061> <0030> <0031> [<00660069> <0131>] endbfrange 1 beginbfchar <0040> <0020> endbfchar endcmap'
  const font = ['<< /Type /Font /Subtype /Type0 /Encoding /Identity-H /DescendantFonts [6 0 R] /ToUnicode 7 0 R >>', '<< /Type /Font /Subtype /CIDFontType2 /DW 500 /W [1 [500 500] 3 26 500] >>', stream(cmap)]
  const words = '0001000200030040003000310004'
  const text = await pdfText(makePdf([`BT /F1 10 Tf 50 700 Td <${words}> Tj 0 -20 Td <${words.repeat(3)}> Tj 0 -20 Td <${words.repeat(3)}> Tj ET`], font))
  assert.match(text, /^abc fiıd$/m)
})

test('tells references apart when only the line ends show it', () => {
  const at = (y, end, text) => ({ text, x: 50, y, end, size: 10, page: 0, middle: 300 })
  assert.equal(layOut([at(700, 500, 'Khan, A. (2020). A long title that fills the whole line of the page up'), at(688, 200, 'to the end. Oxford'), at(676, 500, 'Lee, B. (2019). Another long title that fills the line of the page and'), at(664, 220, 'then stops. Lahore')]),
    'Khan, A. (2020). A long title that fills the whole line of the page up to the end. Oxford\n\nLee, B. (2019). Another long title that fills the line of the page and then stops. Lahore')
})

test('says what is wrong with a file it cannot read', async () => {
  await assert.rejects(pdfText(makePdf(['0 0 10 10 re f'])), /no text/)
  await assert.rejects(pdfText(makePdf([line(50, 700, 'x')], undefined, '/Encrypt 9 0 R ')), /locked/)
  await assert.rejects(pdfText(new TextEncoder().encode('hello').buffer), /not a PDF/)
})

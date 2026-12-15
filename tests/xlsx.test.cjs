const test = require('node:test');
const assert = require('node:assert/strict');
const { unzipSync, strFromU8 } = require('fflate');
const { buildXlsx, columnName } = require('../lib/xlsx');

test('column names run A..Z, AA..', () => {
  assert.deepEqual([0, 25, 26, 27, 701, 702].map(columnName), ['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
});

test('a workbook keeps codes as text, numbers as numbers, and escapes text', () => {
  const files = unzipSync(buildXlsx([
    { name: 'Work/plan?', rows: [['Code', 'Title', 'Budget'], ['1.10', 'Fish & <chips>', 1500.5], ['2', null, '']] },
    { name: 'Work plan', rows: [['x']] },
  ]));
  assert.ok(files['[Content_Types].xml'] && files['xl/styles.xml'] && files['_rels/.rels']);
  const wb = strFromU8(files['xl/workbook.xml']);
  assert.match(wb, /name="Work plan"/);
  assert.match(wb, /name="Work plan 2"/);
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);
  assert.match(sheet, /<c r="A2" t="inlineStr" s="2"><is><t xml:space="preserve">1\.10<\/t>/);
  assert.match(sheet, /Fish &amp; &lt;chips&gt;/);
  assert.match(sheet, /<c r="C2"><v>1500\.5<\/v><\/c>/);
  assert.doesNotMatch(sheet, /r="B3"/);
});

test('an empty workbook is refused', () => {
  assert.throws(() => buildXlsx([]), /at least one sheet/);
});

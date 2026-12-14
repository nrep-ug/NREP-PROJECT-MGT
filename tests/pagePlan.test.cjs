const test = require('node:test');
const assert = require('node:assert/strict');
const { planPages } = require('../lib/pagePlan');

test('pages: one short page stays one page', () => {
  assert.deepEqual(planPages([{ top: 0, bottom: 300 }], 300, 1000), [{ top: 0, bottom: 300 }]);
});

test('pages: a chart that does not fit moves to the next page whole', () => {
  assert.deepEqual(planPages([{ top: 0, bottom: 600 }, { top: 620, bottom: 1200 }], 1200, 1000),
    [{ top: 0, bottom: 620 }, { top: 620, bottom: 1200 }]);
});

test('pages: side by side panels are never cut, even when one ends earlier', () => {
  const pages = planPages([{ top: 0, bottom: 500 }, { top: 500, bottom: 800 }, { top: 500, bottom: 1300 }], 1300, 1000);
  assert.deepEqual(pages, [{ top: 0, bottom: 500 }, { top: 500, bottom: 1300 }]);
});

test('pages: a section taller than a page is cut between the pieces inside it', () => {
  const pages = planPages([{ top: 0, bottom: 2000 }, { top: 50, bottom: 900 }, { top: 950, bottom: 1900 }], 2000, 1000);
  assert.deepEqual(pages, [{ top: 0, bottom: 950 }, { top: 950, bottom: 1900 }, { top: 1900, bottom: 2000 }]);
});

test('pages: nothing is lost or repeated, and an oversized piece still ends', () => {
  const pages = planPages([{ top: 0, bottom: 5000 }], 5000, 1000);
  assert.equal(pages.length, 5);
  pages.forEach((p, i) => assert.equal(p.top, i ? pages[i - 1].bottom : 0));
});

/**
 * Where to cut a long page into A4 pages without slicing through a card,
 * chart, map or table row. Pure; tested in tests/pagePlan.test.cjs.
 *
 * blocks: [{ top, bottom }] pieces that must stay whole, in page pixels.
 * Pieces taller than a page can't stay whole and are ignored here (the
 * smaller pieces inside them decide where to cut).
 * Returns [{ top, bottom }], one per page.
 */
function planPages(blocks, total, pageHeight) {
  const whole = blocks.filter((b) => b.bottom - b.top <= pageHeight);
  const clean = (y) => !whole.some((b) => b.top < y - 1 && b.bottom > y + 1);
  const cuts = [...new Set(whole.flatMap((b) => [b.top, b.bottom]))].filter(clean).sort((a, b) => a - b);
  const pages = [];
  let top = 0;
  while (total - top > 1) {
    const limit = top + pageHeight;
    if (limit >= total) { pages.push({ top, bottom: total }); break; }
    const cut = cuts.filter((y) => y > top + 1 && y <= limit).pop();
    const bottom = cut || limit;
    pages.push({ top, bottom });
    top = bottom;
  }
  return pages;
}

module.exports = { planPages };

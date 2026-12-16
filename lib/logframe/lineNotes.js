/**
 * Status and comment on each budget line of the detailed budget.
 * Pure; tested in tests/logframeLineNotes.test.cjs.
 *
 * A line is named by budgetItemKey(detail), the same short tag payments use,
 * so a note stays with its line when the logframe is re-imported unchanged.
 */
const { LIMITS, STATUSES, budgetItemKey, parseBudgetLines } = require('./logframeDomain');

/** { [itemId]: { [lineKey]: { status, comment, updatedByName, updatedAt } } } */
function lineNotesByItem(notes = []) {
  const out = {};
  for (const n of notes) {
    if (!n.itemId || !n.lineKey) continue;
    (out[n.itemId] ||= {})[n.lineKey] = {
      status: n.status || null,
      comment: n.comment || '',
      updatedByName: n.updatedByName || null,
      updatedAt: n.$updatedAt || null,
    };
  }
  return out;
}

class LineNoteError extends Error {}

/** Check a { key, status, comment } change against the activity it belongs to. */
function cleanLineNote(item, { key, status, comment } = {}) {
  if (item?.level !== 'activity') throw new LineNoteError('Only an activity has budget lines.');
  const lineKey = String(key || '');
  if (!parseBudgetLines(item).some((l) => budgetItemKey(l.detail) === lineKey)) {
    throw new LineNoteError('That is not one of this activity\'s budget lines. Reload the page and try again.');
  }
  if (status && !STATUSES.includes(status)) throw new LineNoteError('Choose a valid status.');
  return {
    lineKey,
    status: status || null,
    comment: String(comment ?? '').trim().slice(0, LIMITS.lineComment),
  };
}

module.exports = { lineNotesByItem, cleanLineNote, LineNoteError };

/**
 * Where a report is filed in project Documents, from its logframe code.
 * A report for activity 2.1.3 goes to Reports › Outcome 2 › Output 2.1 ›
 * Activity 2.1.3 (the logframe's own level names when it has them, e.g.
 * "Outcome Area"). Folder names use codes only, so editing a title never
 * moves reports or makes a second folder. Pure and CJS: used by the upload
 * form (preview) and the server (creates the folders); tested in
 * tests/reportFolders.test.cjs.
 */

const ROOT = 'Reports';
// Goal and pathway are above every report; folders start at the outcome.
const FOLDER_LEVELS = ['outcome', 'output', 'activity'];
const LEVEL_NAMES = { outcome: 'Outcome', output: 'Output', activity: 'Activity' };

class ReportFolderError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ReportFolderError';
  }
}

const cleanCode = (code) => String(code || '').trim().replace(/\.+$/, '');

/** ['Reports', 'Outcome 2', 'Output 2.1', 'Activity 2.1.3'] for a logframe code. */
function reportFolderPath(items = [], code) {
  const wanted = cleanCode(code);
  if (!wanted) throw new ReportFolderError('Choose the logframe code this report is for.');
  const byCode = new Map(items.map((item) => [item.code, item]));
  const item = byCode.get(wanted);
  if (!item) throw new ReportFolderError(`There is no ${wanted} in this project's logframe.`);
  const chain = [];
  const seen = new Set();
  for (let at = item; at && !seen.has(at.code); at = at.parentCode ? byCode.get(at.parentCode) : null) {
    seen.add(at.code);
    if (FOLDER_LEVELS.includes(at.level)) chain.unshift(at);
  }
  const name = (at) => `${(at.levelLabel || LEVEL_NAMES[at.level]).trim().slice(0, 40)} ${at.code}`;
  return [ROOT, ...chain.map(name)];
}

/** "2.1.3 – Quarterly report", without doubling a code already at the start. */
function reportTitle(code, title) {
  const wanted = cleanCode(code);
  const text = String(title || '').trim();
  if (!wanted || text === wanted || text.startsWith(`${wanted} `)) return text;
  return `${wanted} – ${text}`;
}

module.exports = { reportFolderPath, reportTitle, ReportFolderError, REPORTS_ROOT: ROOT };

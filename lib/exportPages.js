/**
 * Turn part of the screen into finished A4 pages, charts and maps included.
 * Browser only. Browsers redraw charts and maps while printing and often
 * leave them blank, so both "Download PDF" and "Print" use these pages.
 */
import { planPages } from './pagePlan';

// Page size in CSS pixels (A4 proportions); drawn at twice that for sharp print.
const PAGE = { width: 1280, height: 1810, margin: 40, header: 64, footer: 34 };
const CONTENT_WIDTH = PAGE.width - 2 * PAGE.margin;
const CONTENT_HEIGHT = PAGE.height - 2 * PAGE.margin - PAGE.header - PAGE.footer;
const SCALE = 2;
const FONT = '"Segoe UI", system-ui, sans-serif';
const WHOLE = 'section, .print-block, tr, .recharts-responsive-container, [class*="metricCard"], [class*="mapBox"]';
const BLANK_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** The icon font as CSS with the font inside; the picture can't load files itself. */
async function iconFontCss() {
  for (const sheet of document.styleSheets) {
    let rules = [];
    try { rules = [...sheet.cssRules]; } catch { /* another site's stylesheet */ }
    const rule = rules.find((r) => r instanceof CSSFontFaceRule && r.style.getPropertyValue('font-family').includes('bootstrap-icons'));
    const file = rule?.style.getPropertyValue('src').match(/url\(["']?([^"')]+)/)?.[1];
    if (file) {
      const blob = await (await fetch(new URL(file, sheet.href || window.location.href))).blob();
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      return `@font-face{font-family:"bootstrap-icons";src:url(${data})}`;
    }
  }
  return '';
}

/** Wait for the maps to appear and their pictures to load (at most 15 seconds). */
async function mapsReady(root) {
  let steady = 0;
  for (let i = 0; i < 60 && steady < 3; i += 1) {
    const ready = [...root.querySelectorAll('[class*="mapBox"]')].every((box) => {
      const tiles = [...box.querySelectorAll('img.leaflet-tile')];
      return tiles.length > 0 && tiles.every((t) => t.complete);
    });
    steady = ready ? steady + 1 : 0;
    await wait(250);
  }
}

/** Pieces that must not be cut, measured from the top of `root`. */
function measure(root) {
  const origin = root.getBoundingClientRect().top;
  const box = (a, b = a) => ({ top: a.getBoundingClientRect().top - origin, bottom: b.getBoundingClientRect().bottom - origin });
  const blocks = [...root.querySelectorAll(WHOLE)].map((el) => box(el));
  // A section's heading stays with the first thing under it.
  for (const section of root.querySelectorAll('section')) {
    const [head, body] = section.children;
    if (body?.firstElementChild) blocks.push(box(head, body.firstElementChild));
  }
  return blocks.filter((b) => b.bottom > b.top);
}

function drawPage(image, slice, { title, subtitle, page, pages }) {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE.width * SCALE;
  canvas.height = PAGE.height * SCALE;
  const c = canvas.getContext('2d');
  c.scale(SCALE, SCALE);
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, PAGE.width, PAGE.height);

  const { margin, width, height } = PAGE;
  c.textBaseline = 'top';
  c.fillStyle = '#054653';
  c.font = `700 22px ${FONT}`;
  c.fillText(title, margin, margin);
  c.font = `600 16px ${FONT}`;
  c.textAlign = 'right';
  c.fillText(subtitle, width - margin, margin + 5);
  c.fillStyle = '#14B8A6';
  c.fillRect(margin, margin + 38, width - 2 * margin, 3);

  const top = margin + PAGE.header;
  c.save();
  c.beginPath();
  c.rect(0, top, width, slice.bottom - slice.top - 3); // not the next card's top edge
  c.clip();
  c.drawImage(image, margin, top - slice.top);
  c.restore();

  c.fillStyle = '#667982';
  c.font = `400 13px ${FONT}`;
  c.textAlign = 'left';
  c.fillText(`Made on ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`, margin, height - margin - 14);
  c.textAlign = 'right';
  c.fillText(`Page ${page} of ${pages}`, width - margin, height - margin - 14);
  return canvas.toDataURL('image/jpeg', 0.9);
}

/** → one JPEG data URL per A4 page. */
export async function renderPages(root, { title, subtitle }) {
  const { toSvg } = await import('html-to-image');
  root.style.width = `${CONTENT_WIDTH}px`;
  root.classList.add('export-root');
  try {
    window.dispatchEvent(new Event('resize')); // maps and charts redraw at the page width
    await wait(700);
    await mapsReady(root);
    const width = CONTENT_WIDTH;
    const height = Math.ceil(root.scrollHeight);
    const slices = planPages(measure(root), height, CONTENT_HEIGHT);
    const fontEmbedCSS = await iconFontCss().catch(() => ''); // without it only the icons are missing
    const svg = await toSvg(root, { width, height, fontEmbedCSS, imagePlaceholder: BLANK_IMAGE });
    const image = new Image();
    image.src = svg;
    await image.decode();
    return slices.map((slice, i) => drawPage(image, slice, { title, subtitle, page: i + 1, pages: slices.length }));
  } finally {
    root.classList.remove('export-root');
    root.style.width = '';
    window.dispatchEvent(new Event('resize'));
  }
}

export async function savePdf(pages, fileName) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  pages.forEach((page, i) => {
    if (i) pdf.addPage();
    pdf.addImage(page, 'JPEG', 0, 0, 210, 297);
  });
  pdf.save(fileName);
}

/** Open the print window with the finished pages, then tidy up. */
export async function printPages(pages) {
  const holder = document.createElement('div');
  holder.id = 'print-pages';
  holder.append(...pages.map((src) => Object.assign(new Image(), { src, alt: '' })));
  document.body.append(holder);
  await Promise.all([...holder.children].map((img) => img.decode()));
  document.body.classList.add('printing-pages');
  const done = () => { holder.remove(); document.body.classList.remove('printing-pages'); };
  window.addEventListener('afterprint', done, { once: true });
  window.print();
}

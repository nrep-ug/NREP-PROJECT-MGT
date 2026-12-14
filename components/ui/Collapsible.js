'use client';

/**
 * Collapsible sections that print the way they look: a collapsed section is
 * left out of the printout (see the print rules in app/globals.css).
 *
 * "Download PDF" always contains every section, collapsed or not.
 *
 * <CollapseProvider storageKey="cc-dashboard"> remembers, per browser, which
 * sections are collapsed. Inside it, useCollapse(id) gives one section's
 * state, and <CollapseControls /> offers collapse all / expand all / print.
 * Outside a provider, useCollapse returns null and nothing is collapsible.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Spinner } from 'react-bootstrap';
import { printPages, renderPages, savePdf } from '@/lib/exportPages';

const CollapseContext = createContext(null);

function readStored(key) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

export function CollapseProvider({ storageKey, children }) {
  const [collapsed, setCollapsed] = useState({});
  const [allOpen, setAllOpen] = useState(false); // for the download only; not remembered
  const ids = useRef(new Set());
  const key = `nrep.collapsed.${storageKey}`;

  useEffect(() => { setCollapsed(readStored(key)); }, [key]);
  const save = useCallback((next) => {
    setCollapsed(next);
    try { window.localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage unavailable: still works for this visit */ }
  }, [key]);

  const value = useMemo(() => ({
    isCollapsed: (id) => !allOpen && Boolean(collapsed[id]),
    setAllOpen,
    toggle: (id) => save({ ...collapsed, [id]: !collapsed[id] }),
    setAll: (to) => save(Object.fromEntries([...ids.current].map((id) => [id, to]))),
    register: (id) => { ids.current.add(id); return () => ids.current.delete(id); },
  }), [collapsed, allOpen, save]);

  return <CollapseContext.Provider value={value}>{children}</CollapseContext.Provider>;
}

/** { collapsed, toggle } for one section, or null outside a CollapseProvider. */
export function useCollapse(id) {
  const ctx = useContext(CollapseContext);
  const register = ctx?.register;
  useEffect(() => (register && id ? register(id) : undefined), [register, id]);
  if (!ctx || !id) return null;
  return { collapsed: ctx.isCollapsed(id), toggle: () => ctx.toggle(id) };
}

/** The chevron button in a section header. */
export function CollapseToggle({ state, label }) {
  if (!state) return null;
  return (
    <button
      type="button"
      className="btn btn-sm btn-light no-print"
      onClick={state.toggle}
      aria-expanded={!state.collapsed}
      aria-label={`${state.collapsed ? 'Expand' : 'Collapse'} ${label || 'section'}`}
      title={state.collapsed ? 'Expand (included when printing)' : 'Collapse (left out when printing)'}
    >
      <i className={`bi ${state.collapsed ? 'bi-chevron-down' : 'bi-chevron-up'}`} />
    </button>
  );
}

/**
 * Collapse all / expand all / download / print. Both buttons first turn the
 * page into finished A4 pages so charts and maps always show.
 * Ctrl+P prints the page itself: it marks `rootId` as the only
 * thing to print (app chrome is hidden).
 *  - title, subtitle: page heading; fileName: name of the PDF
 *  - disabled: e.g. while figures are still loading
 */
export function CollapseControls({ rootId, title = '', subtitle = '', fileName = 'dashboard.pdf', disabled = false }) {
  const ctx = useContext(CollapseContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const make = async (finish, { everything }) => {
    setError('');
    setBusy(true);
    ctx.setAllOpen(everything);
    try {
      await new Promise((resolve) => { setTimeout(resolve, 100); }); // let collapsed sections open
      const pages = await renderPages(document.getElementById(rootId), { title, subtitle });
      ctx.setAllOpen(false);
      setBusy(false);
      await finish(pages);
    } catch (err) {
      console.error('[Export]', err);
      setError('The pages could not be made. Please try again.');
    } finally {
      ctx.setAllOpen(false);
      setBusy(false);
    }
  };
  useEffect(() => {
    const on = () => {
      if (document.body.classList.contains('printing-pages')) return;
      document.body.classList.add('print-scope');
      document.getElementById(rootId)?.classList.add('print-root');
    };
    const off = () => {
      document.body.classList.remove('print-scope');
      document.getElementById(rootId)?.classList.remove('print-root');
    };
    window.addEventListener('beforeprint', on);
    window.addEventListener('afterprint', off);
    return () => { window.removeEventListener('beforeprint', on); window.removeEventListener('afterprint', off); off(); };
  }, [rootId]);
  if (!ctx) return null;
  return (
    <div className="d-flex flex-wrap gap-2 justify-content-end ms-auto no-print">
      <span className="small text-muted align-self-center me-1">{error ? <span className="text-danger">{error}</span> : 'The PDF has every section; Print leaves out collapsed ones.'}</span>
      <Button size="sm" variant="light" onClick={() => ctx.setAll(true)}><i className="bi bi-arrows-collapse me-1" />Collapse all</Button>
      <Button size="sm" variant="light" onClick={() => ctx.setAll(false)}><i className="bi bi-arrows-expand me-1" />Expand all</Button>
      <Button size="sm" variant="light" disabled={busy || disabled} onClick={() => make(printPages, { everything: false })}><i className="bi bi-printer me-1" />Print</Button>
      <Button size="sm" variant="secondary" disabled={busy || disabled} onClick={() => make((pages) => savePdf(pages, fileName), { everything: true })}><i className="bi bi-download me-1" />Download PDF</Button>
      {busy && createPortal(
        <div role="status" style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(244, 248, 250, 0.97)', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 12 }}>
          <Spinner animation="border" />
          <div className="fw-bold">Preparing the pages…</div>
          <div className="small text-muted">Charts and maps are being drawn. This can take a few seconds.</div>
        </div>,
        document.body
      )}
    </div>
  );
}

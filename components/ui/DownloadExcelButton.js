'use client';

import { useState } from 'react';
import { Button } from 'react-bootstrap';
import { downloadXlsx } from '@/lib/xlsx';

/** "NREP BCCeC" + "logframe" → "NREP-BCCeC-logframe-2026-12-15.xlsx" */
export function excelFileName(...parts) {
  const stamp = new Date().toISOString().slice(0, 10);
  return [...parts, stamp].filter(Boolean).join(' ').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-');
}

/**
 * Download what a table shows as an Excel file. getSheets is called on click
 * and returns [{ name, rows, widths? }] (see lib/xlsx).
 */
export default function DownloadExcelButton({ fileName, getSheets, label = 'Download Excel', size = 'sm', className = '', disabled = false }) {
  const [error, setError] = useState('');
  const onClick = () => {
    setError('');
    try {
      downloadXlsx(fileName, getSheets());
    } catch (e) {
      setError('Could not prepare the file.');
      console.error('[Excel download]', e);
    }
  };
  return (
    <>
      <Button
        size={size}
        variant="outline-secondary"
        className={className}
        style={{ borderColor: '#14B8A6', color: '#054653' }}
        disabled={disabled}
        onClick={onClick}
      >
        <i className="bi bi-file-earmark-spreadsheet me-1" aria-hidden="true" />{label}
      </Button>
      {error && <span className="small text-danger ms-2" role="alert">{error}</span>}
    </>
  );
}

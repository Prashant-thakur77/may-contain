// CSV, copy and printable-page buttons shared by the register pages. Results are announced politely.
import { useState } from 'react';
import { copyText, downloadText } from '../lib/download';
import { Download } from './icons';

export function ExportBar({ csv, filename, printable, label = 'Export' }: { csv: () => string; filename: string; printable?: () => string; label?: string }) {
  const [msg, setMsg] = useState('');
  return (
    <div className="mc-row mc-noprint" role="group" aria-label={label}>
      <button type="button" className="mc-btn mc-btn--small" onClick={() => setMsg(downloadText(`${filename}.csv`, csv()) ? 'CSV downloaded.' : 'The download was blocked; use Copy CSV.')}>
        <Download /> Download CSV
      </button>
      <button type="button" className="mc-btn mc-btn--small mc-btn--subtle" onClick={async () => setMsg((await copyText(csv())) ? 'CSV copied. Paste it into a spreadsheet.' : 'Copy was blocked by the browser.')}>
        Copy CSV
      </button>
      {printable ? (
        <button type="button" className="mc-btn mc-btn--small mc-btn--subtle" onClick={() => setMsg(downloadText(`${filename}.html`, printable(), 'text/html;charset=utf-8') ? 'Printable page downloaded. Open it and print.' : 'The download was blocked.')}>
          Printable page
        </button>
      ) : null}
      <span className="mc-small mc-subtle" role="status" aria-live="polite">
        {msg}
      </span>
    </div>
  );
}

export function StatusPill({ status }: { status: 'red' | 'amber' | 'green' }) {
  const text = status === 'red' ? 'Fix the label' : status === 'amber' ? 'Check' : 'Matches recipe';
  const tone = status === 'red' ? 'danger' : status === 'amber' ? 'warning' : 'success';
  return (
    <span className={`mc-loz mc-loz--${tone} mc-status`} data-status={status}>
      <span aria-hidden="true">{status === 'red' ? '✕' : status === 'amber' ? '!' : '✓'}</span> {text}
    </span>
  );
}

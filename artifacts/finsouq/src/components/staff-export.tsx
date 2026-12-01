import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import {
  previewStaffExport, downloadStaffExport,
  type StaffExportFilter, type StaffExportPreview,
} from '@workspace/api-client-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { errorMessage } from '@/lib/content';
import { STATUS } from '@/lib/status';

export function StaffExport({ filters, disabled }: { filters: StaffExportFilter; disabled: boolean }) {
  const [selection, setSelection] = useState<StaffExportFilter | null>(null);
  const [preview, setPreview] = useState<StaffExportPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  async function open() {
    const snapshot = { ...filters };
    setSelection(snapshot);
    setPreview(null);
    setError('');
    setAcknowledged(false);
    setDownloaded(false);
    setBusy(true);
    try { setPreview(await previewStaffExport(snapshot)); }
    catch (e) { setError(errorMessage(e, 'Could not count records. Close and try again.')); }
    finally { setBusy(false); }
  }

  async function download() {
    if (!selection || !preview || !acknowledged || busy) return;
    setBusy(true);
    setError('');
    try {
      const blob = await downloadStaffExport({ ...selection, expectedCount: preview.count }, { responseType: 'blob' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `finsouq-${selection.kind}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloaded(true);
    } catch (e) {
      setError(errorMessage(e, 'Download failed. Close and preview again.'));
      // Require a fresh count/confirmation after an error, including lost access.
      setPreview(null);
      setAcknowledged(false);
    } finally { setBusy(false); }
  }

  const allowed = preview && preview.count > 0 && preview.count <= preview.maxRecords;
  return (
    <>
      <button type="button" onClick={open} disabled={disabled || busy}
        className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink px-4 py-2.5 text-[14px] font-semibold hover:bg-sun disabled:opacity-50"
        data-testid={`button-export-${filters.kind}`}>
        <Download className="h-4 w-4" />Export CSV
      </button>
      <Dialog open={selection !== null} onOpenChange={open => { if (!open && !busy) setSelection(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogTitle>Export {selection?.kind}</DialogTitle>
          <DialogDescription>Download all matching records across every page, using the filters shown below.</DialogDescription>
          <div className="space-y-4 text-[14px]">
            <div className="rounded-xl bg-sand p-4">
              <p><b>Search:</b> {selection?.search || 'No search filter'}</p>
              {selection?.kind === 'applications' && <p><b>Status:</b> {selection.status ? STATUS[selection.status].label : 'All statuses'}</p>}
              {preview && <p className="mt-2 font-bold" data-testid="export-record-count">{preview.count.toLocaleString()} matching records</p>}
              {busy && <p role="status" className="mt-2 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{preview ? 'Preparing download…' : 'Checking records…'}</p>}
            </div>
            <p>Contains personal and business information. Use only for authorized FinSOUQ work, store securely, share only with authorized recipients, and delete the file when no longer needed. This download is recorded in the activity log.</p>
            <p><b>Internal notes are never included.</b> Passwords, browser identifiers, screening answers and consent snapshots are also excluded. Spreadsheet formula prefixes are escaped as text.</p>
            {preview && <>
              <p className="text-[13px] text-stone"><b>Columns:</b> {preview.columns.join(', ')}.</p>
              <p className="text-[13px] text-stone">Maximum {preview.maxRecords.toLocaleString()} records per download. Records reflect current data when generated; if the count changes, you must preview again.</p>
              {!allowed && <p role="status">{preview.count === 0 ? 'No matching records to export.' : 'Too many matching records. Close and narrow your filters.'}</p>}
            </>}
            {allowed && !downloaded && <label className="flex items-start gap-3">
              <input type="checkbox" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} disabled={busy} className="mt-1" data-testid="checkbox-export-privacy" />
              <span>I am authorized to download and protect these records.</span>
            </label>}
            {error && <p role="alert" className="text-destructive">{error}</p>}
            {downloaded && <p role="status">Your CSV download has been requested. Keep the downloaded file secure.</p>}
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => setSelection(null)} disabled={busy} className="rounded-full border border-ink px-4 py-2 font-semibold disabled:opacity-50">{downloaded ? 'Close' : 'Cancel'}</button>
              {!downloaded && <button type="button" onClick={download} disabled={!allowed || !acknowledged || busy}
                className="rounded-full bg-ink px-4 py-2 font-semibold text-paper disabled:opacity-50" data-testid="button-confirm-export">Download CSV</button>}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

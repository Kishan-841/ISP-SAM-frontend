import { Download } from 'lucide-react';
import type { AuthUser } from '../services/auth';
import { env } from '../lib/env';
import type { StatusFilter } from '../lib/status-filter';

/**
 * "Export customers" — ADMIN only.
 *
 * Returning null for every other role is the visible half of the rule; the
 * enforced half is `requireRole('ADMIN')` on GET /accounts/export. The sheet
 * carries GST numbers, contact people, emails and IP details for the whole
 * book, so hiding the button alone would not be a control.
 *
 * A plain anchor rather than a fetch + blob: the browser's own download
 * handles the cookie (same-origin through the /api proxy), the filename
 * (Content-Disposition) and the progress UI, and it keeps working if the
 * sheet grows past what is comfortable to hold in memory as a blob.
 */
export function ExportCustomersButton({
  role,
  kittyType,
  owner,
  status,
}: {
  role: AuthUser['role'];
  kittyType?: 'BASE' | 'NEW';
  owner?: string;
  status?: StatusFilter;
}) {
  if (role !== 'ADMIN') return null;

  // Carry the page's filters so the download matches the table the admin is
  // looking at. 'all' is the absence of a filter, not a value.
  const qs = new URLSearchParams();
  if (kittyType) qs.set('kittyType', kittyType);
  if (owner && owner !== 'all') qs.set('owner', owner);
  if (status && status !== 'all') qs.set('status', status);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';

  const filtered = qs.toString().length > 0;

  return (
    <a
      href={`${env.apiBase}/accounts/export${suffix}`}
      // Server sets the filename; this just tells the browser not to navigate.
      download
      title={
        filtered
          ? 'Download the customers matching the current filters as an Excel file'
          : 'Download every customer as an Excel file'
      }
      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-sm font-medium text-gray-700 bg-white ring-1 ring-gray-200 hover:bg-gray-50 hover:text-gray-900 transition-colors"
    >
      <Download className="w-4 h-4 text-gray-400" aria-hidden="true" />
      Export
      {filtered && <span className="text-xs text-gray-400">(filtered)</span>}
    </a>
  );
}

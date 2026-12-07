import { env } from '../lib/env';

/**
 * The descriptive fields the bulk edit may write. Mirrors EDITABLE_FIELDS in
 * the backend's bulk-update.service.ts — add a field there and here together.
 */
export type BulkUpdateField =
  | 'clientName'
  | 'companyName'
  | 'customerCode'
  | 'leadId'
  | 'externalCrmId'
  | 'email'
  | 'mobileNumber'
  | 'contactPersonName'
  | 'address'
  | 'city'
  | 'circle'
  | 'industryType'
  | 'gstNumber'
  | 'currentPlan'
  | 'accountManager'
  | 'userName'
  | 'ipDetails';

export type FieldChange = {
  field: BulkUpdateField;
  from: string | null;
  to: string;
};

export type BulkUpdatePreview = {
  rowNumber: number;
  accountId: string;
  clientName: string;
  circuitId: string | null;
  changes: FieldChange[];
};

export type BulkUpdateErrorKind =
  | 'missing_field'
  | 'not_found'
  | 'ambiguous'
  | 'invalid_value'
  | 'other';

export type BulkUpdateError = {
  rowNumber: number;
  reason: string;
  kind: BulkUpdateErrorKind;
  clientName?: string | null;
  circuitId?: string | null;
};

export type BulkUpdateSummary = {
  updated: number;
  /** Matched a customer, but every value was already correct. */
  unchanged: number;
  skipped: number;
  updatedAccounts: BulkUpdatePreview[];
  errors: BulkUpdateError[];
  /**
   * Headers in the sheet this upload will not write — governed columns
   * (ARC, Status, Bandwidth, …) and ones it doesn't recognise. Surfaced so
   * a re-uploaded export can't leave the operator thinking every column
   * landed. May be absent when talking to an older backend.
   */
  ignoredColumns?: string[];
};

/** Human label for a changed field, for the result table. */
export const FIELD_LABEL: Record<BulkUpdateField, string> = {
  clientName: 'Customer Name',
  companyName: 'Company',
  customerCode: 'Customer Code',
  leadId: 'Lead ID',
  externalCrmId: 'CRM ID',
  email: 'Email',
  mobileNumber: 'Mobile',
  contactPersonName: 'Contact Person',
  address: 'Address',
  city: 'City',
  circle: 'Zone',
  industryType: 'Industry / Sector',
  gstNumber: 'GST No',
  currentPlan: 'Current Plan',
  accountManager: 'Account Manager',
  userName: 'User Name',
  ipDetails: 'IP Details',
};

/**
 * Edit existing customers from a spreadsheet. Circuit ID is the key; every
 * other recognised column is a field to set. It can only update — an
 * unknown row comes back as an error, never as a new customer.
 */
export async function bulkUpdateAccounts(file: File): Promise<BulkUpdateSummary> {
  const base = typeof window === 'undefined' ? env.internalApiBase : env.apiBase;
  const form = new FormData();
  form.append('file', file);
  // Do NOT set Content-Type — fetch sets the multipart boundary itself.
  const res = await fetch(`${base}/accounts/bulk-update`, {
    method: 'POST',
    body: form,
    cache: 'no-store',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Update failed (${res.status}): ${text}`);
  }
  return (await res.json()) as BulkUpdateSummary;
}

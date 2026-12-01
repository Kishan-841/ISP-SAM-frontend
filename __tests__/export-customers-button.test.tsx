/**
 * The Export button is ADMIN-only. That rule is the whole point of the
 * component, so it gets pinned here for every role the app has — a new role
 * added later must not quietly inherit access to a sheet of the entire
 * customer book's GST numbers, contacts and IP details.
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ExportCustomersButton } from '../components/export-customers-button';
import type { AuthUser } from '../services/auth';

const NON_ADMIN: AuthUser['role'][] = [
  'SAM',
  'SAM_HEAD',
  'ACCOUNTS',
  'SUPER_ADMIN_2',
];

describe('ExportCustomersButton', () => {
  it('renders for an ADMIN', () => {
    render(<ExportCustomersButton role="ADMIN" />);
    expect(screen.getByRole('link', { name: /export/i })).toBeInTheDocument();
  });

  it.each(NON_ADMIN)('renders nothing for %s', (role) => {
    const { container } = render(<ExportCustomersButton role={role} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('downloads the whole book when no filter is applied', () => {
    render(<ExportCustomersButton role="ADMIN" />);
    const link = screen.getByRole('link', { name: /export/i });
    expect(link).toHaveAttribute('href', '/api/accounts/export');
    expect(link).toHaveAttribute('title', expect.stringMatching(/every customer/i));
  });

  it("carries the page's filters so the sheet matches the table on screen", () => {
    render(
      <ExportCustomersButton role="ADMIN" kittyType="BASE" owner="unassigned" status="AT_RISK" />,
    );
    const href = screen.getByRole('link', { name: /export/i }).getAttribute('href')!;
    expect(href).toContain('kittyType=BASE');
    expect(href).toContain('owner=unassigned');
    expect(href).toContain('status=AT_RISK');
  });

  it("treats 'all' as no filter rather than a value", () => {
    render(<ExportCustomersButton role="ADMIN" owner="all" status="all" />);
    expect(screen.getByRole('link', { name: /export/i })).toHaveAttribute(
      'href',
      '/api/accounts/export',
    );
  });

  it('says so when the download is narrowed', () => {
    render(<ExportCustomersButton role="ADMIN" kittyType="NEW" />);
    expect(screen.getByText('(filtered)')).toBeInTheDocument();
  });
});

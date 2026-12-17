import { LifeBuoy } from 'lucide-react';
import { getCookieHeader } from '../../lib/get-cookie-header';
import { getMe } from '../../services/auth';
import { getTickets, type TicketList, type TicketStatusFilter } from '../../services/tickets';
import { PageHeader } from '../../components/page-header';
import { TicketsTable } from '../../components/tickets-table';

const FILTERS: TicketStatusFilter[] = ['open', 'closed', 'all'];

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status: raw } = await searchParams;
  const cookieHeader = await getCookieHeader();
  const me = await getMe({ cookieHeader });

  // Default to everything. Open tickets are rare in this book — most days
  // the open-only view is empty, which reads as "nothing loaded" rather than
  // "nothing is wrong". The Open chip and the sidebar badge are still there
  // when that is the question being asked.
  const status: TicketStatusFilter = (FILTERS as string[]).includes(raw ?? '')
    ? (raw as TicketStatusFilter)
    : 'all';

  let data: TicketList | null = null;
  let loadError = false;
  try {
    data = await getTickets({ status }, { cookieHeader });
  } catch {
    // Backend may not expose /tickets yet (deploy skew) — fail soft rather
    // than 500 the page.
    loadError = true;
  }

  // Every role sees tickets, scoped by the backend. Only the roles that look
  // across people need the SAM column.
  const showOwner = me.user.role !== 'SAM';

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-6 max-w-7xl flex flex-col gap-4">
      <PageHeader
        title="Support Tickets"
        subtitle="Raised on the retention platform, matched to your customers by circuit ID. Read-only — refreshed every 30 minutes."
      />

      {loadError || !data ? (
        <div className="bg-white rounded-xl ring-1 ring-gray-200 p-8 text-center">
          <LifeBuoy className="w-8 h-8 text-gray-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-gray-700">Tickets aren&apos;t available yet</p>
          <p className="text-xs text-gray-500 mt-1">
            This view needs the latest backend. If it was just deployed, refresh in a minute.
          </p>
        </div>
      ) : (
        <TicketsTable
          rows={data.rows}
          status={data.status}
          counts={data.counts}
          showOwner={showOwner}
        />
      )}
    </div>
  );
}

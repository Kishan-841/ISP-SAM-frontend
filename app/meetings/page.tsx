import { TriangleAlert } from 'lucide-react';
import { getMeetings } from '../../services/meetings';
import { getAccounts } from '../../services/accounts';
import { getMe } from '../../services/auth';
import { getCookieHeader } from '../../lib/get-cookie-header';
import { PageHeader } from '../../components/page-header';
import { MeetingsTable } from '../../components/meetings-table';
import { CalendarViewButton } from '../../components/calendar-view-button';

export default async function MeetingsPage() {
  const cookieHeader = await getCookieHeader();
  const [meetingsRes, accountsRes, meRes] = await Promise.all([
    getMeetings({ cookieHeader }),
    getAccounts({}, { cookieHeader }),
    getMe({ cookieHeader }),
  ]);

  // The real count in scope. This used to be meetings.length, so a book of
  // 628 read as "100 total" and nobody could tell the list was cut off.
  const total = meetingsRes.total ?? meetingsRes.meetings.length;
  const shown = meetingsRes.meetings.length;
  const truncated = meetingsRes.truncated ?? false;
  const subtitle =
    total === 0
      ? 'No meetings yet'
      : truncated
        ? `Showing the ${shown} most recent of ${total}`
        : `${total} total`;

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-6 max-w-7xl flex flex-col gap-6">
      <PageHeader
        title="Meetings & MoM"
        subtitle={subtitle}
        right={<CalendarViewButton meetings={meetingsRes.meetings} />}
      />
      {truncated && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
          <TriangleAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-900">
            Only the {shown} most recently scheduled meetings are loaded, so search and the
            status counts below cover those. Open a customer to see the rest of theirs.
          </p>
        </div>
      )}
      <MeetingsTable
        meetings={meetingsRes.meetings}
        accounts={accountsRes.accounts}
        currentUser={meRes.user}
      />
    </div>
  );
}

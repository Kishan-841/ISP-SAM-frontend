import { ShieldAlert } from 'lucide-react';
import { getCookieHeader } from '../../lib/get-cookie-header';
import { getMe } from '../../services/auth';
import {
  getDegradations,
  type DegradationFilter,
  type DegradationList,
} from '../../services/degradations';
import { PageHeader } from '../../components/page-header';
import { DegradationsTable } from '../../components/degradations-table';

const FILTERS: DegradationFilter[] = ['active', 'down', 'restored', 'all'];

export default async function DegradationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    state?: string;
    samId?: string;
    priority?: string;
    matched?: string;
  }>;
}) {
  const { state: raw, samId, priority, matched: matchedRaw } = await searchParams;
  const matched =
    matchedRaw === 'matched' || matchedRaw === 'unmatched' ? matchedRaw : undefined;
  const cookieHeader = await getCookieHeader();
  const me = await getMe({ cookieHeader });

  // Default to the active view. Unlike tickets, an empty active list here is
  // genuinely good news and says so in its own words, so there is no risk of
  // it reading as "nothing loaded".
  const state: DegradationFilter = (FILTERS as string[]).includes(raw ?? '')
    ? (raw as DegradationFilter)
    : 'active';

  let data: DegradationList | null = null;
  let loadError = false;
  try {
    data = await getDegradations({ state, samId, priority, matched }, { cookieHeader });
  } catch {
    // Backend may not expose /degradations yet (deploy skew) — fail soft
    // rather than 500 the page.
    loadError = true;
  }

  const showOwner = me.user.role !== 'SAM';

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-6 max-w-7xl flex flex-col gap-4">
      <PageHeader
        title="Link Degradations"
        subtitle="ILL customers running without their designed redundancy. Reported by FMS as it happens — read-only."
      />

      {loadError || !data ? (
        <div className="bg-white rounded-xl ring-1 ring-gray-200 p-8 text-center">
          <ShieldAlert className="w-8 h-8 text-gray-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-gray-700">
            Degradations aren&apos;t available yet
          </p>
          <p className="text-xs text-gray-500 mt-1">
            This view needs the latest backend. If it was just deployed, refresh in a minute.
          </p>
        </div>
      ) : (
        <DegradationsTable
          rows={data.degradations}
          state={state}
          counts={data.counts}
          facets={data.facets}
          showOwner={showOwner}
          samId={samId}
          priority={priority}
          matched={matched}
        />
      )}
    </div>
  );
}

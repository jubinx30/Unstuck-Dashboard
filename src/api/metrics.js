import { computePlatformMetrics } from '../lib/metrics';
import { listBookings } from './bookings';
import { getCounts } from './overview';
import { fetchAllPayoutsForCsv, getFinanceSummary, listPayoutOverview } from './payouts';
import { getPlatformSettings } from './settings';

async function fetchAllBookings() {
  const all = [];
  const pageSize = 200;
  let offset = 0;
  let totalCount = Infinity;

  while (offset < totalCount) {
    const rows = await listBookings({ limit: pageSize, offset });
    if (!rows || rows.length === 0) break;
    all.push(...rows);
    totalCount = Number(rows[0]?.total_count ?? all.length);
    offset += rows.length;
    if (rows.length < pageSize) break;
  }

  return all;
}

export async function getPlatformMetrics() {
  const [allBookings, allPayouts, payoutOverview, adminCounts, financeSummary, settings] =
    await Promise.all([
      fetchAllBookings(),
      fetchAllPayoutsForCsv().catch(() => []),
      listPayoutOverview({ status: 'pending', limit: 200 }).catch(() => []),
      getCounts().catch(() => null),
      getFinanceSummary().catch(() => null),
      getPlatformSettings().catch(() => null),
    ]);

  const commissionBps = Number(settings?.commission_bps ?? 1800);

  return computePlatformMetrics({
    allBookings,
    allPayouts,
    payoutOverview,
    adminCounts,
    financeSummary,
    commissionBps,
  });
}

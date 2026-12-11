import { useEffect, useState } from 'react';
import { fetchAllPayoutsForCsv } from '../api/payouts';
import {
  PAGE_SIZE,
  useBookingsList,
  useFinanceSummary,
  usePayoutLedger,
  usePayoutOverview,
  useSettleAllPayouts,
  useSettlePayout,
} from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatDateTimeIST, formatINR, formatSlotIST, paiseToRupeesNumber } from '../lib/format';
import { BOOKING_STATUS, getStatusMeta, PAYMENT_STATUS } from '../lib/labels';
import { EmptyState, ErrorState, PaginationBar, SkeletonBlock, TableSkeleton } from './SharedUI';

const STATUS_CHIPS = [
  { key: 'all', label: 'All', status: null },
  { key: 'pending', label: 'Pending', status: 'pending' },
  { key: 'settled', label: 'Settled', status: 'settled' },
];

export default function PayoutsView({ search, onNotify }) {
  const [subTab, setSubTab] = useState('overview');
  const [chip, setChip] = useState('all');
  const [offset, setOffset] = useState(0);
  const [ledgerOffset, setLedgerOffset] = useState(0);
  const [paymentsOffset, setPaymentsOffset] = useState(0);

  const [settleTarget, setSettleTarget] = useState(null);
  const [settleAllOpen, setSettleAllOpen] = useState(false);
  const [reference, setReference] = useState('');
  const [exportingCsv, setExportingCsv] = useState(false);

  useEffect(() => {
    setOffset(0);
  }, [search, chip]);

  const activeChip = STATUS_CHIPS.find((c) => c.key === chip) || STATUS_CHIPS[0];
  const summaryQuery = useFinanceSummary();
  const overviewQuery = usePayoutOverview({ status: activeChip.status, search, offset });
  const ledgerQuery = usePayoutLedger({ offset: ledgerOffset });
  const paymentsQuery = useBookingsList({ search, offset: paymentsOffset });

  const settleOne = useSettlePayout();
  const settleAll = useSettleAllPayouts();

  const summary = summaryQuery.data;
  const overviewRows = overviewQuery.data || [];
  const overviewTotal = overviewRows[0]?.total_count ?? 0;

  const ledgerRows = ledgerQuery.data || [];
  const ledgerTotal = ledgerRows[0]?.total_count ?? 0;

  const paymentRows = paymentsQuery.data || [];
  const paymentsTotal = paymentRows[0]?.total_count ?? 0;

  const handleSettleOne = async (e) => {
    e.preventDefault();
    if (!settleTarget || !reference.trim()) return;
    try {
      await settleOne.mutateAsync({
        therapistId: settleTarget.therapist_id,
        reference: reference.trim(),
      });
      onNotify?.(`Settled payout for ${settleTarget.display_name}`);
      setSettleTarget(null);
      setReference('');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleSettleAll = async (e) => {
    e.preventDefault();
    if (!reference.trim()) return;
    try {
      const res = await settleAll.mutateAsync({ reference: reference.trim() });
      const settledCount = res?.settled ?? 0;
      const skippedCount = Array.isArray(res?.skipped_no_upi) ? res.skipped_no_upi.length : 0;
      onNotify?.(
        `Batch settled: ${settledCount} clinician(s). Skipped (no UPI id): ${skippedCount}.`,
        skippedCount > 0 ? 'warning' : 'success'
      );
      setSettleAllOpen(false);
      setReference('');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const rows = await fetchAllPayoutsForCsv();
      const header =
        'Clinician,UPI ID,Sessions,Gross INR,Platform Fee INR,Net Payout INR,Reference,Settled At (IST)\n';
      const body = rows
        .map((r) => {
          const name = String(r.therapist_name || '').replace(/"/g, '""');
          const upi = String(r.upi_id || '').replace(/"/g, '""');
          const ref = String(r.reference || '').replace(/"/g, '""');
          const settledAt = formatDateTimeIST(r.settled_at).replace(/"/g, '""');
          return `"${name}","${upi}",${r.sessions_count ?? 0},${paiseToRupeesNumber(r.gross_paise)},${paiseToRupeesNumber(r.platform_fee_paise)},${paiseToRupeesNumber(r.net_paise)},"${ref}","${settledAt}"`;
        })
        .join('\n');

      const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'unstuck-payouts.csv';
      a.click();
      URL.revokeObjectURL(url);
      onNotify?.(`Exported ${rows.length} ledger row(s) to unstuck-payouts.csv`);
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Financial Summary Cards */}
      {summaryQuery.isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-28" />
          ))}
        </div>
      ) : summaryQuery.isError ? (
        <ErrorState message={getFriendlyError(summaryQuery.error)} onRetry={summaryQuery.refetch} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SummaryCard
            label="Cumulative Gross Volume"
            value={formatINR(summary?.gross_paise)}
            sub="Completed sessions"
          />
          <SummaryCard
            label="Clinician Share"
            value={formatINR(summary?.clinician_share_paise)}
            sub="Net payable to clinicians"
          />
          <SummaryCard
            label="Platform Fee"
            value={formatINR(summary?.platform_fee_paise)}
            sub="Unstuck commission"
          />
          <SummaryCard
            label="Pending UPI Settlement"
            value={formatINR(summary?.pending_paise)}
            sub={`${summary?.pending_clinicians ?? 0} clinicians awaiting payout`}
            highlight={Number(summary?.pending_paise || 0) > 0}
          />
        </div>
      )}

      {/* Sub-tabs & Toolbar */}
      <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md bg-light-surface-container-low p-1 mr-2">
            <button
              type="button"
              onClick={() => setSubTab('overview')}
              className={`px-3 py-1 rounded text-[12px] font-bold transition-colors ${
                subTab === 'overview'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant'
              }`}
            >
              Clinician Balances
            </button>
            <button
              type="button"
              onClick={() => setSubTab('ledger')}
              className={`px-3 py-1 rounded text-[12px] font-bold transition-colors ${
                subTab === 'ledger'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant'
              }`}
            >
              Ledger
            </button>
            <button
              type="button"
              onClick={() => setSubTab('payments')}
              className={`px-3 py-1 rounded text-[12px] font-bold transition-colors ${
                subTab === 'payments'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant'
              }`}
            >
              User Payments
            </button>
          </div>

          {subTab === 'overview' &&
            STATUS_CHIPS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setChip(c.key)}
                className={`px-3 py-1.5 rounded-full font-body text-[12px] font-bold transition-colors ${
                  chip === c.key
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                }`}
              >
                {c.label}
              </button>
            ))}
        </div>

        <div className="flex items-center gap-2">
          {subTab === 'overview' && Number(summary?.pending_paise || 0) > 0 && (
            <button
              type="button"
              onClick={() => {
                setReference('');
                setSettleAllOpen(true);
              }}
              className="px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold hover:bg-light-primary-container"
            >
              Settle all pending
            </button>
          )}
          <button
            type="button"
            disabled={exportingCsv}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-light-outline-variant font-body text-[12px] font-bold text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>{exportingCsv ? 'Exporting…' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {subTab === 'overview' ? (
        overviewQuery.isLoading ? (
          <TableSkeleton rows={6} />
        ) : overviewQuery.isError ? (
          <ErrorState message={getFriendlyError(overviewQuery.error)} onRetry={overviewQuery.refetch} />
        ) : overviewRows.length === 0 ? (
          <EmptyState
            icon="payments"
            title="No payout records found"
            description="Completed sessions will appear here for clinician settlement."
          />
        ) : (
          <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 shadow-[0_2px_12px_rgba(25,28,28,0.04)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant/40 bg-light-surface-container-low/60 font-body text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                    <th className="py-3 px-4">Clinician</th>
                    <th className="py-3 px-4">UPI ID</th>
                    <th className="py-3 px-4">Completed</th>
                    <th className="py-3 px-4">Gross</th>
                    <th className="py-3 px-4">Platform Fee</th>
                    <th className="py-3 px-4">Pending Payout</th>
                    <th className="py-3 px-4">Last Settled</th>
                    <th className="py-3 px-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/25 font-body text-[13px]">
                  {overviewRows.map((row) => {
                    const hasPending = Number(row.pending_net_paise || 0) > 0;
                    const missingUpi = !row.upi_id;
                    return (
                      <tr key={row.therapist_id} className="hover:bg-light-surface-container-low/40">
                        <td className="py-3 px-4 font-bold text-light-on-surface">{row.display_name}</td>
                        <td className="py-3 px-4 font-mono text-[12px] text-light-on-surface-variant">
                          {row.upi_id || <span className="text-light-error">No UPI id</span>}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">{row.completed_sessions ?? 0}</td>
                        <td className="py-3 px-4 font-mono tabular-nums">{formatINR(row.gross_paise)}</td>
                        <td className="py-3 px-4 font-mono tabular-nums">{formatINR(row.platform_fee_paise)}</td>
                        <td className="py-3 px-4">
                          {hasPending ? (
                            <div>
                              <span className="font-mono font-bold text-accent tabular-nums">
                                {formatINR(row.pending_net_paise)}
                              </span>
                              <span className="block font-body text-[11px] text-light-outline">
                                {row.pending_sessions} session(s)
                              </span>
                            </div>
                          ) : (
                            <span className="font-mono text-[12px] text-success font-bold">Settled</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-light-on-surface-variant whitespace-nowrap">
                          {row.last_settled_at ? formatDateTimeIST(row.last_settled_at) : '—'}
                        </td>
                        <td className="py-3 px-4">
                          {hasPending ? (
                            <button
                              type="button"
                              disabled={missingUpi}
                              title={missingUpi ? 'Clinician has not added a UPI id' : undefined}
                              onClick={() => {
                                setReference('');
                                setSettleTarget(row);
                              }}
                              className="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold disabled:opacity-40"
                            >
                              {missingUpi ? 'UPI missing' : 'Settle UPI'}
                            </button>
                          ) : (
                            <span className="font-mono text-[11px] text-light-outline">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              offset={offset}
              limit={PAGE_SIZE}
              count={overviewRows.length}
              totalCount={overviewTotal}
              onPageChange={setOffset}
            />
          </div>
        )
      ) : subTab === 'ledger' ? (
        ledgerQuery.isLoading ? (
          <TableSkeleton rows={6} />
        ) : ledgerQuery.isError ? (
          <ErrorState message={getFriendlyError(ledgerQuery.error)} onRetry={ledgerQuery.refetch} />
        ) : ledgerRows.length === 0 ? (
          <EmptyState
            icon="receipt_long"
            title="No settled payouts yet"
            description="Settled payout batches will appear in this ledger."
          />
        ) : (
          <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 shadow-[0_2px_12px_rgba(25,28,28,0.04)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant/40 bg-light-surface-container-low/60 font-body text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                    <th className="py-3 px-4">Clinician</th>
                    <th className="py-3 px-4">Sessions</th>
                    <th className="py-3 px-4">Gross</th>
                    <th className="py-3 px-4">Platform Fee</th>
                    <th className="py-3 px-4">Net Payout</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Settled At (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/25 font-body text-[13px]">
                  {ledgerRows.map((row) => (
                    <tr key={row.id} className="hover:bg-light-surface-container-low/40">
                      <td className="py-3 px-4 font-bold text-light-on-surface">{row.therapist_name}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{row.sessions_count}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{formatINR(row.gross_paise)}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{formatINR(row.platform_fee_paise)}</td>
                      <td className="py-3 px-4 font-mono font-bold text-success tabular-nums">
                        {formatINR(row.net_paise)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-light-on-surface">{row.reference}</td>
                      <td className="py-3 px-4 text-light-on-surface-variant whitespace-nowrap">
                        {formatDateTimeIST(row.settled_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              offset={ledgerOffset}
              limit={PAGE_SIZE}
              count={ledgerRows.length}
              totalCount={ledgerTotal}
              onPageChange={setLedgerOffset}
            />
          </div>
        )
      ) : paymentsQuery.isLoading ? (
        <TableSkeleton rows={6} />
      ) : paymentsQuery.isError ? (
        <ErrorState message={getFriendlyError(paymentsQuery.error)} onRetry={paymentsQuery.refetch} />
      ) : paymentRows.length === 0 ? (
        <EmptyState
          icon="payments"
          title="No user payments yet"
          description="User session payments (Razorpay / UPI) will appear here once booked."
        />
      ) : (
        <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 shadow-[0_2px_12px_rgba(25,28,28,0.04)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant/40 bg-light-surface-container-low/60 font-body text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Clinician</th>
                  <th className="py-3 px-4">Slot (IST)</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Booking</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/25 font-body text-[13px]">
                {paymentRows.map((row) => {
                  const pMeta = getStatusMeta(PAYMENT_STATUS, row.payment_status, '—');
                  const bMeta = getStatusMeta(BOOKING_STATUS, row.status);
                  return (
                    <tr key={row.id} className="hover:bg-light-surface-container-low/40">
                      <td className="py-3 px-4">
                        <div className="font-bold text-light-on-surface">{row.client_name || '—'}</div>
                        <div className="font-mono text-[11px] text-light-outline">{row.client_email || '—'}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-light-on-surface">{row.therapist_name || '—'}</td>
                      <td className="py-3 px-4 text-light-on-surface-variant whitespace-nowrap">
                        {formatSlotIST(row.starts_at)}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold tabular-nums">{formatINR(row.fee_paise)}</td>
                      <td className="py-3 px-4">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${pMeta.badge}`}>
                          {pMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-light-on-surface-variant">
                        {row.payment_reference || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${bMeta.badge}`}>
                          {bMeta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            offset={paymentsOffset}
            limit={PAGE_SIZE}
            count={paymentRows.length}
            totalCount={paymentsTotal}
            onPageChange={setPaymentsOffset}
          />
        </div>
      )}

      {/* Settle Single Clinician Modal */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
          <form
            onSubmit={handleSettleOne}
            className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-md p-6 shadow-xl flex flex-col gap-4"
          >
            <h3 className="font-headline text-[20px] text-light-on-surface">Settle UPI Payout</h3>
            <div className="p-3.5 rounded-md bg-light-surface-container-low font-body text-[13px] flex flex-col gap-1">
              <div>
                <strong>Clinician:</strong> {settleTarget.display_name}
              </div>
              <div>
                <strong>UPI ID:</strong> <span className="font-mono">{settleTarget.upi_id}</span>
              </div>
              <div>
                <strong>Sessions:</strong> {settleTarget.pending_sessions}
              </div>
              <div>
                <strong>Amount:</strong>{' '}
                <span className="font-mono font-bold text-light-primary">
                  {formatINR(settleTarget.pending_net_paise)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="single-utr" className="font-body text-[12px] font-bold">
                UPI/bank reference (UTR) *
              </label>
              <input
                id="single-utr"
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. UTR4120987654"
                className="px-3 py-2 rounded-md border border-light-outline-variant font-mono text-[13px]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="px-4 py-2 rounded-md border border-light-outline-variant text-[13px] font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!reference.trim() || settleOne.isPending}
                className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary text-[13px] font-bold disabled:opacity-50"
              >
                {settleOne.isPending ? 'Settling…' : 'Confirm Settlement'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Settle All Pending Modal */}
      {settleAllOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
          <form
            onSubmit={handleSettleAll}
            className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-md p-6 shadow-xl flex flex-col gap-4"
          >
            <h3 className="font-headline text-[20px] text-light-on-surface">Settle All Pending Payouts</h3>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Settle all pending payouts ({formatINR(summary?.pending_paise)} across{' '}
              {summary?.pending_clinicians ?? 0} clinicians). Clinicians without a UPI id will be skipped.
            </p>
            <div className="flex flex-col gap-1">
              <label htmlFor="batch-utr" className="font-body text-[12px] font-bold">
                Batch UPI/bank reference (UTR) *
              </label>
              <input
                id="batch-utr"
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. BATCH-2026-12-09"
                className="px-3 py-2 rounded-md border border-light-outline-variant font-mono text-[13px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettleAllOpen(false)}
                className="px-4 py-2 rounded-md border border-light-outline-variant text-[13px] font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!reference.trim() || settleAll.isPending}
                className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary text-[13px] font-bold disabled:opacity-50"
              >
                {settleAll.isPending ? 'Settling…' : 'Settle All'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ label, value, sub, highlight = false }) {
  return (
    <div
      className={`bg-light-surface-container-lowest rounded-lg border p-4 shadow-[0_2px_12px_rgba(25,28,28,0.04)] flex flex-col gap-1 ${
        highlight ? 'border-accent/60' : 'border-light-outline-variant/40'
      }`}
    >
      <span className="font-body text-[12px] font-bold text-light-on-surface-variant">{label}</span>
      <span className="font-headline text-[26px] leading-tight text-light-on-surface tabular-nums">
        {value}
      </span>
      <span className="font-body text-[12px] text-light-outline">{sub}</span>
    </div>
  );
}

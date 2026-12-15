import { Fragment, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  PAGE_SIZE,
  useMarkRefunded,
  usePayoutLedger,
  usePayoutOverview,
  usePlatformMetrics,
  useSettlePayout,
  useUpdateClinicianUpi,
} from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatDateTimeIST, formatINR, formatSlotIST, paiseToRupeesNumber } from '../lib/format';
import { EmptyState, ErrorState, PaginationBar, SkeletonBlock, TableSkeleton } from './SharedUI';

const BALANCE_CHIPS = [
  { key: 'all', label: 'All', status: null },
  { key: 'pending', label: 'Pending', status: 'pending' },
  { key: 'settled', label: 'Settled', status: 'settled' },
];

const LEDGER_TYPE_CHIPS = [
  { key: 'all', label: 'All' },
  { key: 'payment', label: 'Payment' },
  { key: 'platform_fee', label: 'Platform fee' },
  { key: 'payout', label: 'Payout' },
  { key: 'refund', label: 'Refund' },
];

const LEDGER_TYPE_BADGES = {
  payment: { label: 'Payment', cls: 'bg-light-primary/10 text-light-primary' },
  platform_fee: { label: 'Platform fee', cls: 'bg-light-secondary-container/60 text-light-on-secondary-container' },
  payout: { label: 'Payout', cls: 'bg-success/15 text-success' },
  refund: { label: 'Refund', cls: 'bg-light-error-container text-light-on-error-container' },
};

const REFUND_CHIPS = [
  { key: 'all', label: 'All' },
  { key: 'refund_pending', label: 'Refund due' },
  { key: 'refunded', label: 'Refunded' },
];

export default function PayoutsView({ search, onNotify }) {
  const [searchParams] = useSearchParams();
  const statusParam = searchParams.get('status');
  const tabParam = searchParams.get('tab');
  const initialBalanceChip = BALANCE_CHIPS.some((c) => c.key === statusParam) ? statusParam : 'all';
  const initialSubTab =
    tabParam === 'ledger' || tabParam === 'refunds' || tabParam === 'overview'
      ? tabParam
      : 'overview';

  const [subTab, setSubTab] = useState(initialSubTab);
  const [balanceChip, setBalanceChip] = useState(initialBalanceChip);
  const [ledgerType, setLedgerType] = useState('all');
  const [refundChip, setRefundChip] = useState('all');
  const [offset, setOffset] = useState(0);
  const [expandedClinicianId, setExpandedClinicianId] = useState(null);

  const [settleTarget, setSettleTarget] = useState(null);
  const [reference, setReference] = useState('');
  const [upiCopied, setUpiCopied] = useState(false);

  const [addUpiTarget, setAddUpiTarget] = useState(null);
  const [upiInput, setUpiInput] = useState('');

  const [refundTarget, setRefundTarget] = useState(null);
  const [refundRef, setRefundRef] = useState('');

  useEffect(() => {
    if (tabParam === 'ledger' || tabParam === 'refunds' || tabParam === 'overview') {
      setSubTab(tabParam);
    }
  }, [tabParam]);

  useEffect(() => {
    if (statusParam && BALANCE_CHIPS.some((c) => c.key === statusParam)) {
      setSubTab('overview');
      setBalanceChip(statusParam);
    }
  }, [statusParam]);

  useEffect(() => {
    setOffset(0);
  }, [search, balanceChip, subTab]);

  const activeBalanceChip =
    BALANCE_CHIPS.find((c) => c.key === balanceChip) || BALANCE_CHIPS[0];

  const metricsQuery = usePlatformMetrics();
  const overviewQuery = usePayoutOverview({
    status: activeBalanceChip.status,
    search,
    offset,
  });
  const ledgerQuery = usePayoutLedger({ limit: 200, offset: 0 });

  const settleOne = useSettlePayout();
  const updateUpi = useUpdateClinicianUpi();
  const markRefunded = useMarkRefunded();

  const metrics = metricsQuery.data;
  const commissionBps = metrics?.commissionBps ?? 1800;
  const overviewRows = overviewQuery.data || [];
  const overviewTotal = overviewRows[0]?.total_count ?? 0;

  // Build unified Ledger rows (Payment / Platform fee / Payout / Refund)
  const unifiedLedger = useMemo(() => {
    const items = [];
    const paidSessions = metrics?.paidSessions || [];
    const payouts = ledgerQuery.data || [];

    for (const s of paidSessions) {
      const grossPaise = Number(s.fee_paise) || 0;
      const platformFeePaise = Math.round((grossPaise * commissionBps) / 10000);

      items.push({
        id: `pay-${s.id}`,
        type: 'payment',
        party: `${s.client_name || 'User'} → ${s.therapist_name || 'Clinician'}`,
        detail: formatSlotIST(s.starts_at),
        amountPaise: grossPaise,
        reference: s.payment_reference || '—',
        at: s.created_at || s.starts_at,
      });

      if (s.status === 'completed') {
        items.push({
          id: `fee-${s.id}`,
          type: 'platform_fee',
          party: s.therapist_name || 'Clinician',
          detail: `Commission (${Math.round(commissionBps / 100)}%)`,
          amountPaise: platformFeePaise,
          reference: String(s.id).slice(0, 8),
          at: s.completed_at || s.starts_at,
        });
      }

      if (s.payment_status === 'refunded') {
        items.push({
          id: `ref-${s.id}`,
          type: 'refund',
          party: s.client_name || 'User',
          detail: `Refunded (${s.therapist_name || 'Clinician'})`,
          amountPaise: grossPaise,
          reference: s.payment_reference || '—',
          at: s.cancelled_at || s.starts_at,
        });
      }
    }

    for (const p of payouts) {
      items.push({
        id: `payout-${p.id}`,
        type: 'payout',
        party: p.therapist_name || 'Clinician',
        detail: `${p.sessions_count ?? 0} completed session(s)`,
        amountPaise: Number(p.net_paise) || 0,
        reference: p.reference || '—',
        at: p.settled_at,
      });
    }

    const q = (search || '').trim().toLowerCase();
    return items
      .filter((item) => (ledgerType === 'all' ? true : item.type === ledgerType))
      .filter((item) => {
        if (!q) return true;
        return (
          item.party.toLowerCase().includes(q) ||
          item.detail.toLowerCase().includes(q) ||
          String(item.reference).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime());
  }, [metrics?.paidSessions, ledgerQuery.data, commissionBps, ledgerType, search]);

  // Refunds list (cancelled bookings with refund_pending or refunded)
  const refundRows = useMemo(() => {
    const paidSessions = metrics?.paidSessions || [];
    const q = (search || '').trim().toLowerCase();
    return paidSessions
      .filter((s) => s.payment_status === 'refund_pending' || s.payment_status === 'refunded')
      .filter((s) => (refundChip === 'all' ? true : s.payment_status === refundChip))
      .filter((s) => {
        if (!q) return true;
        return (
          (s.client_name || '').toLowerCase().includes(q) ||
          (s.client_email || '').toLowerCase().includes(q) ||
          (s.therapist_name || '').toLowerCase().includes(q) ||
          String(s.payment_reference || '').toLowerCase().includes(q)
        );
      });
  }, [metrics?.paidSessions, refundChip, search]);

  const handleCopyUpi = async (upi) => {
    if (!upi) return;
    try {
      await navigator.clipboard.writeText(upi);
      setUpiCopied(true);
      setTimeout(() => setUpiCopied(false), 2000);
    } catch {
      setUpiCopied(true);
    }
  };

  const handleSettleOne = async (e) => {
    e.preventDefault();
    if (!settleTarget || !reference.trim()) return;
    try {
      await settleOne.mutateAsync({
        therapistId: settleTarget.therapist_id,
        reference: reference.trim(),
      });
      onNotify?.(`Marked ${formatINR(settleTarget.pending_net_paise)} paid to ${settleTarget.display_name}`);
      setSettleTarget(null);
      setReference('');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleSaveUpi = async (e) => {
    e.preventDefault();
    if (!addUpiTarget || !upiInput.trim()) return;
    try {
      await updateUpi.mutateAsync({
        therapistId: addUpiTarget.therapist_id,
        upiId: upiInput.trim(),
      });
      onNotify?.(`Saved UPI ID for ${addUpiTarget.display_name}`);
      setAddUpiTarget(null);
      setUpiInput('');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleConfirmRefund = async (e) => {
    e.preventDefault();
    if (!refundTarget || !refundRef.trim()) return;
    try {
      await markRefunded.mutateAsync({
        paymentId: refundTarget.payment_id,
        reference: refundRef.trim(),
      });
      onNotify?.(`Marked ${formatINR(refundTarget.fee_paise)} refunded to ${refundTarget.client_name}`);
      setRefundTarget(null);
      setRefundRef('');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleExportLedgerCsv = () => {
    const header = 'Type,Party,Detail,Amount INR,Reference,Timestamp (IST)\n';
    const body = unifiedLedger
      .map((r) => {
        const typeLabel = LEDGER_TYPE_BADGES[r.type]?.label || r.type;
        const party = String(r.party || '').replace(/"/g, '""');
        const detail = String(r.detail || '').replace(/"/g, '""');
        const ref = String(r.reference || '').replace(/"/g, '""');
        const at = formatDateTimeIST(r.at).replace(/"/g, '""');
        return `"${typeLabel}","${party}","${detail}",${paiseToRupeesNumber(r.amountPaise)},"${ref}","${at}"`;
      })
      .join('\n');

    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'unstuck-ledger.csv';
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(`Exported ${unifiedLedger.length} ledger row(s) to unstuck-ledger.csv`);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 4 KPI Cards Only */}
      {metricsQuery.isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-28" />
          ))}
        </div>
      ) : metricsQuery.isError ? (
        <ErrorState message={getFriendlyError(metricsQuery.error)} onRetry={metricsQuery.refetch} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SummaryCard
            label="Held in escrow"
            value={formatINR(metrics?.money?.heldInEscrowPaise)}
            sub={`${metrics?.counts?.upcoming ?? 0} paid, upcoming session(s)`}
            highlight={(metrics?.money?.heldInEscrowPaise ?? 0) > 0}
          />
          <SummaryCard
            label="Owed to clinicians"
            value={formatINR(metrics?.money?.owedToCliniciansPaise)}
            sub="Completed, not yet paid out"
            highlight={(metrics?.money?.owedToCliniciansPaise ?? 0) > 0}
          />
          <SummaryCard
            label="Paid out"
            value={formatINR(metrics?.money?.paidOutPaise)}
            sub="Clinician share already settled"
          />
          <SummaryCard
            label="Platform revenue"
            value={formatINR(metrics?.money?.platformRevenuePaise)}
            sub="Commission on completed sessions"
          />
        </div>
      )}

      {/* Sub-tabs & Tab-specific Filters */}
      <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md bg-light-surface-container-low p-1 mr-2">
            {[
              { key: 'overview', label: 'Clinician Balances' },
              { key: 'ledger', label: 'Ledger' },
              { key: 'refunds', label: 'Refunds' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSubTab(t.key)}
                className={`px-3 py-1 rounded text-[12px] font-bold transition-colors ${
                  subTab === t.key
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab === 'overview' &&
            BALANCE_CHIPS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setBalanceChip(c.key)}
                className={`px-3 py-1.5 rounded-full font-body text-[12px] font-bold transition-colors ${
                  balanceChip === c.key
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                }`}
              >
                {c.label}
              </button>
            ))}

          {subTab === 'ledger' &&
            LEDGER_TYPE_CHIPS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setLedgerType(c.key)}
                className={`px-3 py-1.5 rounded-full font-body text-[12px] font-bold transition-colors ${
                  ledgerType === c.key
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                }`}
              >
                {c.label}
              </button>
            ))}

          {subTab === 'refunds' &&
            REFUND_CHIPS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setRefundChip(c.key)}
                className={`px-3 py-1.5 rounded-full font-body text-[12px] font-bold transition-colors ${
                  refundChip === c.key
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                }`}
              >
                {c.label}
              </button>
            ))}
        </div>

        {/* Export CSV only in Ledger */}
        {subTab === 'ledger' && (
          <button
            type="button"
            disabled={unifiedLedger.length === 0}
            onClick={handleExportLedgerCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-light-outline-variant font-body text-[12px] font-bold text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>Export CSV</span>
          </button>
        )}
      </div>

      {/* Tab Content */}
      {subTab === 'overview' ? (
        overviewQuery.isLoading ? (
          <TableSkeleton rows={6} />
        ) : overviewQuery.isError ? (
          <ErrorState message={getFriendlyError(overviewQuery.error)} onRetry={overviewQuery.refetch} />
        ) : overviewRows.length === 0 ? (
          <EmptyState
            icon="payments"
            title="No clinician balances found"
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
                    <th className="py-3 px-4">Completed sessions</th>
                    <th className="py-3 px-4">Owed</th>
                    <th className="py-3 px-4">Last paid</th>
                    <th className="py-3 px-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/25 font-body text-[13px]">
                  {overviewRows.map((row) => {
                    const hasOwed = Number(row.pending_net_paise || 0) > 0;
                    const missingUpi = !row.upi_id;
                    const isExpanded = expandedClinicianId === row.therapist_id;

                    return (
                      <Fragment key={row.therapist_id}>
                        <tr
                          onClick={() =>
                            setExpandedClinicianId((prev) =>
                              prev === row.therapist_id ? null : row.therapist_id
                            )
                          }
                          className="hover:bg-light-surface-container-low/40 cursor-pointer"
                        >
                          <td className="py-3 px-4 font-bold text-light-on-surface">
                            <div className="flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[16px] text-light-outline">
                                {isExpanded ? 'expand_more' : 'chevron_right'}
                              </span>
                              <span>{row.display_name}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[12px] text-light-on-surface-variant">
                            {row.upi_id || <span className="text-light-error">No UPI ID</span>}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums">
                            {row.completed_sessions ?? 0}
                          </td>
                          <td className="py-3 px-4">
                            {hasOwed ? (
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
                          <td
                            className="py-3 px-4"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {missingUpi ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setUpiInput('');
                                  setAddUpiTarget(row);
                                }}
                                className="px-3 py-1.5 rounded-md border border-light-primary text-light-primary font-body text-[12px] font-bold hover:bg-light-primary/10"
                              >
                                Add UPI ID
                              </button>
                            ) : hasOwed ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setReference('');
                                  setUpiCopied(false);
                                  setSettleTarget(row);
                                }}
                                className="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold hover:bg-light-primary-container"
                              >
                                Mark as paid
                              </button>
                            ) : (
                              <span className="font-mono text-[11px] text-light-outline">—</span>
                            )}
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-light-surface-container-low/50">
                            <td colSpan={6} className="px-10 py-3">
                              <div className="flex flex-wrap items-center gap-6 font-body text-[12px]">
                                <div>
                                  <span className="text-light-outline mr-1.5">Gross (completed):</span>
                                  <strong className="font-mono text-light-on-surface">
                                    {formatINR(row.gross_paise)}
                                  </strong>
                                </div>
                                <div>
                                  <span className="text-light-outline mr-1.5">Platform fee:</span>
                                  <strong className="font-mono text-light-on-surface">
                                    {formatINR(row.platform_fee_paise)}
                                  </strong>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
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
        ledgerQuery.isLoading || metricsQuery.isLoading ? (
          <TableSkeleton rows={6} />
        ) : ledgerQuery.isError ? (
          <ErrorState message={getFriendlyError(ledgerQuery.error)} onRetry={ledgerQuery.refetch} />
        ) : unifiedLedger.length === 0 ? (
          <EmptyState
            icon="receipt_long"
            title="No ledger entries yet"
            description="Payments, platform fees, payouts, and refunds will appear here."
          />
        ) : (
          <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 shadow-[0_2px_12px_rgba(25,28,28,0.04)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant/40 bg-light-surface-container-low/60 font-body text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Party</th>
                    <th className="py-3 px-4">Detail</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Timestamp (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/25 font-body text-[13px]">
                  {unifiedLedger.map((row) => {
                    const badge = LEDGER_TYPE_BADGES[row.type] || LEDGER_TYPE_BADGES.payment;
                    const isRazorpay = String(row.reference || '').startsWith('pay_');
                    return (
                      <tr key={row.id} className="hover:bg-light-surface-container-low/40">
                        <td className="py-3 px-4">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-light-on-surface">{row.party}</td>
                        <td className="py-3 px-4 text-light-on-surface-variant">{row.detail}</td>
                        <td className="py-3 px-4 font-mono font-bold tabular-nums">
                          {formatINR(row.amountPaise)}
                        </td>
                        <td className="py-3 px-4 font-mono text-[12px] text-light-on-surface-variant">
                          {isRazorpay ? (
                            <a
                              href={`https://dashboard.razorpay.com/app/payments/${row.reference}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-light-primary hover:underline"
                            >
                              <span>{row.reference}</span>
                              <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                            </a>
                          ) : (
                            row.reference
                          )}
                        </td>
                        <td className="py-3 px-4 text-light-on-surface-variant whitespace-nowrap">
                          {formatDateTimeIST(row.at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : metricsQuery.isLoading ? (
        <TableSkeleton rows={6} />
      ) : refundRows.length === 0 ? (
        <EmptyState
          icon="currency_rupee"
          title="No refunds found"
          description="Cancelled sessions requiring or having completed refunds will appear here."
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
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/25 font-body text-[13px]">
                {refundRows.map((row) => {
                  const isDue = row.payment_status === 'refund_pending';
                  return (
                    <tr key={row.id} className="hover:bg-light-surface-container-low/40">
                      <td className="py-3 px-4">
                        <div className="font-bold text-light-on-surface">{row.client_name || '—'}</div>
                        <div className="font-mono text-[11px] text-light-outline">{row.client_email || '—'}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-light-on-surface">
                        {row.therapist_name || '—'}
                      </td>
                      <td className="py-3 px-4 text-light-on-surface-variant whitespace-nowrap">
                        {formatSlotIST(row.starts_at)}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold tabular-nums">
                        {formatINR(row.fee_paise)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            isDue
                              ? 'bg-light-secondary-container/70 text-light-on-secondary-container'
                              : 'bg-success/15 text-success'
                          }`}
                        >
                          {isDue ? 'Refund due' : 'Refunded'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-light-on-surface-variant">
                        {row.payment_reference || '—'}
                      </td>
                      <td className="py-3 px-4">
                        {isDue && row.payment_id ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundRef('');
                              setRefundTarget(row);
                            }}
                            className="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold hover:bg-light-primary-container"
                          >
                            Mark refunded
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
        </div>
      )}

      {/* Mark as Paid Modal */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
          <form
            onSubmit={handleSettleOne}
            className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-md shadow-xl p-6 flex flex-col gap-4"
          >
            <h3 className="font-headline text-[20px] text-light-on-surface">
              Mark paid to {settleTarget.display_name}
            </h3>
            <div className="p-3.5 rounded-md bg-light-surface-container-low flex flex-col gap-2 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] text-light-outline block">Clinician UPI ID</span>
                  <span className="font-mono font-bold text-light-on-surface">{settleTarget.upi_id}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyUpi(settleTarget.upi_id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant text-[11px] font-bold text-light-primary"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {upiCopied ? 'check' : 'content_copy'}
                  </span>
                  <span>{upiCopied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant/25">
                <span className="text-[12px] text-light-on-surface-variant">Amount to pay</span>
                <span className="font-mono text-[16px] font-bold text-accent">
                  {formatINR(settleTarget.pending_net_paise)}
                </span>
              </div>
            </div>
            <div>
              <label htmlFor="settle-ref" className="font-body text-[12px] font-bold text-light-on-surface block mb-1">
                Bank UTR / Payout Reference *
              </label>
              <input
                id="settle-ref"
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. UTR-412987654321"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[13px]"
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
                {settleOne.isPending ? 'Saving…' : 'Confirm Paid'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add UPI ID Modal */}
      {addUpiTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
          <form
            onSubmit={handleSaveUpi}
            className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-md shadow-xl p-6 flex flex-col gap-4"
          >
            <h3 className="font-headline text-[20px] text-light-on-surface">
              Add UPI ID for {addUpiTarget.display_name}
            </h3>
            <div>
              <label htmlFor="add-upi-input" className="font-body text-[12px] font-bold text-light-on-surface block mb-1">
                Clinician UPI ID *
              </label>
              <input
                id="add-upi-input"
                type="text"
                required
                value={upiInput}
                onChange={(e) => setUpiInput(e.target.value)}
                placeholder="e.g. clinician@okicici"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[13px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddUpiTarget(null)}
                className="px-4 py-2 rounded-md border border-light-outline-variant text-[13px] font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!upiInput.trim() || updateUpi.isPending}
                className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary text-[13px] font-bold disabled:opacity-50"
              >
                {updateUpi.isPending ? 'Saving…' : 'Save UPI ID'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mark Refunded Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
          <form
            onSubmit={handleConfirmRefund}
            className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-md shadow-xl p-6 flex flex-col gap-4"
          >
            <h3 className="font-headline text-[20px] text-light-on-surface">
              Refund {formatINR(refundTarget.fee_paise)} to {refundTarget.client_name}?
            </h3>
            <div>
              <label htmlFor="refund-utr" className="font-body text-[12px] font-bold text-light-on-surface block mb-1">
                Bank / UPI Refund Reference *
              </label>
              <input
                id="refund-utr"
                type="text"
                required
                value={refundRef}
                onChange={(e) => setRefundRef(e.target.value)}
                placeholder="e.g. RFD-99887766"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[13px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="px-4 py-2 rounded-md border border-light-outline-variant text-[13px] font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!refundRef.trim() || markRefunded.isPending}
                className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary text-[13px] font-bold disabled:opacity-50"
              >
                {markRefunded.isPending ? 'Saving…' : 'Confirm Refund'}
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
      className={`rounded-lg border p-4 shadow-[0_2px_12px_rgba(25,28,28,0.04)] flex flex-col gap-1 ${
        highlight
          ? 'bg-light-surface-container-lowest border-accent/60'
          : 'bg-light-surface-container-lowest border-light-outline-variant/40'
      }`}
    >
      <span className="font-body text-[12px] font-bold text-light-on-surface-variant">{label}</span>
      <span className="font-headline text-[26px] leading-tight text-light-on-surface tabular-nums">
        {value}
      </span>
      <span className="font-body text-[11px] text-light-outline">{sub}</span>
    </div>
  );
}

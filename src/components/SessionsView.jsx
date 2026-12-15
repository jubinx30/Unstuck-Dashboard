import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import {
  PAGE_SIZE,
  useBookingsList,
  useCallPresence,
  useCallSummary,
  useCancelBooking,
  useClinicianSlots,
  useCompleteBooking,
  useMarkRefunded,
  usePlatformMetrics,
  useRescheduleBooking,
  useSetBookingNote,
} from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import {
  formatDateTimeIST,
  formatDuration,
  formatINR,
  formatRelativeFuture,
  formatSlotIST,
} from '../lib/format';
import { FORMAT_LABELS } from '../lib/labels';
import { getSessionLifecycleMeta, isPaidSession } from '../lib/metrics';
import { Avatar, EmptyState, ErrorState, PaginationBar, StatusBadge, TableSkeleton } from './SharedUI';

const STATUS_CHIPS = [
  { key: 'action_default', label: 'Upcoming & Refund due', status: null, paymentStatus: null },
  { key: 'needs_review', label: 'Needs review', status: null, paymentStatus: null, needsReview: true, countField: 'needsReview' },
  { key: 'all', label: 'All', status: null, paymentStatus: null, countField: 'totalSessions' },
  { key: 'confirmed', label: 'Upcoming', status: 'confirmed', paymentStatus: null, countField: 'upcoming' },
  { key: 'completed', label: 'Completed', status: 'completed', paymentStatus: null, countField: 'completed' },
  { key: 'cancelled', label: 'Cancelled', status: 'cancelled', paymentStatus: null, countField: 'cancelled' },
  {
    key: 'refund_pending',
    label: 'Refund due',
    status: 'cancelled',
    paymentStatus: 'refund_pending',
    countField: 'refundDue',
  },
  {
    key: 'abandoned',
    label: 'Abandoned checkouts',
    status: 'expired',
    paymentStatus: null,
    countField: 'abandonedCheckouts',
  },
];

const REFUND_RULE_TEXT =
  'Refund rule: 100% refund to user for clinician-cancel or user-cancel >24h before slot; 0% if user cancels <24h before.';

function getRefundStatusLabel(booking) {
  if (booking.payment_status === 'refund_pending') {
    return { label: 'Refund due', cls: 'text-accent font-bold' };
  }
  if (booking.payment_status === 'refunded') {
    return { label: 'Refunded', cls: 'text-success font-bold' };
  }
  return { label: 'None', cls: 'text-light-outline' };
}

function toIstRangeBound(dateStr, endOfDay = false) {
  if (!dateStr) return null;
  const suffix = endOfDay ? 'T23:59:59+05:30' : 'T00:00:00+05:30';
  const d = new Date(`${dateStr}${suffix}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export default function SessionsView({ search, onNotify }) {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get('status');
  const urlSearch = searchParams.get('search') || '';
  const validStatus = STATUS_CHIPS.some((c) => c.key === initialStatus)
    ? initialStatus
    : 'action_default';
  const [activeChip, setActiveChip] = useState(validStatus);
  const [formatFilter, setFormatFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [offset, setOffset] = useState(0);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [confirmCompleteRow, setConfirmCompleteRow] = useState(null);
  const [quickCompleteReason, setQuickCompleteReason] = useState('');
  const [mountNow] = useState(() => Date.now());

  const effectiveSearch = search?.trim() ? search : urlSearch;

  useEffect(() => {
    if (initialStatus && STATUS_CHIPS.some((c) => c.key === initialStatus)) {
      setActiveChip(initialStatus);
    }
  }, [initialStatus]);

  useEffect(() => {
    setOffset(0);
  }, [effectiveSearch, activeChip, formatFilter, fromDate, toDate]);

  useEffect(() => {
    const channel = supabase
      .channel('admin-call-presence-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'call_presence' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
          queryClient.invalidateQueries({ queryKey: ['admin', 'call-presence'] });
          queryClient.invalidateQueries({ queryKey: ['admin', 'call-summary'] });
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const chipObj = STATUS_CHIPS.find((c) => c.key === activeChip) || STATUS_CHIPS[0];
  const metricsQuery = usePlatformMetrics();
  const bookingsQuery = useBookingsList({
    status: chipObj.status,
    paymentStatus: chipObj.paymentStatus,
    needsReview: Boolean(chipObj.needsReview),
    from: toIstRangeBound(fromDate, false),
    to: toIstRangeBound(toDate, true),
    search: effectiveSearch,
    offset,
  });
  const quickComplete = useCompleteBooking();

  const commissionBps = metricsQuery.data?.commissionBps ?? 1800;
  const commissionPct = metricsQuery.data?.commissionPct ?? 18;

  const rows = bookingsQuery.data || [];
  const lifecycleFilteredRows =
    activeChip === 'abandoned'
      ? rows.filter((r) => !isPaidSession(r))
      : activeChip === 'action_default'
        ? rows.filter(
            (r) =>
              isPaidSession(r) &&
              (r.status === 'confirmed' || r.payment_status === 'refund_pending')
          )
        : rows.filter(isPaidSession);

  const visibleRows =
    formatFilter === 'all'
      ? lifecycleFilteredRows
      : lifecycleFilteredRows.filter((r) => String(r.format || '').toLowerCase() === formatFilter);
  const totalCount = rows[0]?.total_count ?? 0;

  const handleConfirmQuickComplete = async (e) => {
    e?.preventDefault();
    if (!confirmCompleteRow || quickCompleteReason.trim().length < 3) return;
    try {
      await quickComplete.mutateAsync({
        bookingId: confirmCompleteRow.id,
        reason: quickCompleteReason.trim(),
      });
      onNotify?.('Session marked completed');
      setConfirmCompleteRow(null);
      setQuickCompleteReason('');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Filter Chips + Format & Date Range Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_CHIPS.map((chip) => {
              const isActive = activeChip === chip.key;
              const count =
                chip.key === 'action_default'
                  ? (metricsQuery.data?.counts?.upcoming ?? 0) +
                    (metricsQuery.data?.counts?.refundDue ?? 0)
                  : chip.countField
                    ? (metricsQuery.data?.counts?.[chip.countField] ?? 0)
                    : null;

              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setActiveChip(chip.key)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-body text-[13px] font-bold transition-colors ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant/50 text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <span>{chip.label}</span>
                  {count !== null && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full font-mono text-[11px] tabular-nums ${
                        isActive
                          ? 'bg-light-on-primary/20 text-light-on-primary'
                          : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div
            className="inline-flex rounded-full bg-light-surface-container-low p-0.5 border border-light-outline-variant/40"
            role="group"
            aria-label="Filter by session format"
          >
            {[
              { key: 'all', label: 'All' },
              { key: 'audio', label: 'Audio' },
              { key: 'video', label: 'Video' },
            ].map((fmt) => (
              <button
                key={fmt.key}
                type="button"
                onClick={() => setFormatFilter(fmt.key)}
                className={`px-3 py-1 rounded-full font-body text-[12px] font-bold transition-colors ${
                  formatFilter === fmt.key
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Date Range Filter */}
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="font-body font-bold text-light-on-surface-variant">Slot date (IST):</span>
          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[12px]"
          />
          <span className="text-light-outline">to</span>
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[12px]"
          />
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="px-2.5 py-1 rounded-md bg-light-surface-container-low text-light-on-surface-variant font-bold hover:bg-light-surface-container"
            >
              Clear dates
            </button>
          )}
          {urlSearch && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-primary/10 text-light-primary font-bold">
              <span>User filter: {urlSearch}</span>
              <button
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.delete('search');
                  setSearchParams(next);
                }}
                aria-label="Clear user filter"
                className="hover:opacity-75"
              >
                ×
              </button>
            </span>
          )}
        </div>
      </div>

      {/* Bookings Table */}
      {bookingsQuery.isLoading ? (
        <TableSkeleton rows={7} />
      ) : bookingsQuery.isError ? (
        <ErrorState message={getFriendlyError(bookingsQuery.error)} onRetry={bookingsQuery.refetch} />
      ) : visibleRows.length === 0 ? (
        <EmptyState
          icon="calendar_today"
          title="No sessions found"
          description="Try clearing filters or adjusting the slot date range."
        />
      ) : (
        <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 shadow-[0_2px_12px_rgba(25,28,28,0.04)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant/40 bg-light-surface-container-low/60 font-body text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                  <th className="py-3 px-4">Booking ID</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Clinician</th>
                  <th className="py-3 px-4">Slot (IST)</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4">Fee</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Refund status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/25 font-body text-[13px]">
                {visibleRows.map((row) => {
                  const statusMeta = getSessionLifecycleMeta(row);
                  const refundMeta = getRefundStatusLabel(row);
                  const startMs = row.starts_at ? new Date(row.starts_at).getTime() : null;
                  const endMs = startMs ? startMs + 60 * 60 * 1000 : null;
                  const isLive =
                    row.status === 'confirmed' && startMs && mountNow >= startMs && mountNow < endMs;
                  const needsCompletion =
                    row.status === 'confirmed' && endMs && mountNow >= endMs;
                  const relativeUpcoming =
                    row.status === 'confirmed' ? formatRelativeFuture(row.starts_at, mountNow) : null;

                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedBooking(row)}
                      className="hover:bg-light-surface-container-low/60 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-[12px] text-light-outline">
                        {String(row.id).slice(0, 8)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-light-on-surface">{row.client_name || '—'}</div>
                        <div className="font-mono text-[11px] text-light-outline">{row.client_email || '—'}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <Avatar portraitPath={row.portrait_path} name={row.therapist_name} size="sm" />
                          <span className="font-medium text-light-on-surface">{row.therapist_name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-body text-[13px] text-light-on-surface whitespace-nowrap">
                        <div>{formatSlotIST(row.starts_at)}</div>
                        {relativeUpcoming && (
                          <div className="font-mono text-[11px] text-light-primary">{relativeUpcoming}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-light-on-surface-variant">
                        {FORMAT_LABELS[row.format] || row.format}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-light-on-surface tabular-nums">
                        {formatINR(row.fee_paise)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {row.call_ongoing ? (
                            <span
                              title="Both client and clinician are currently connected in the call"
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-success/15 text-success"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                              Ongoing
                            </span>
                          ) : (
                            <>
                              <StatusBadge meta={statusMeta} />
                              {isLive && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-success/15 text-success">
                                  <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                                  Live
                                </span>
                              )}
                            </>
                          )}
                          {row.needs_review && (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300">
                              Needs review
                            </span>
                          )}
                          {needsCompletion && (
                            <>
                              {!row.needs_review && (
                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-light-secondary-container/60 text-light-on-secondary-container">
                                  Needs completion
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={quickComplete.isPending}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setQuickCompleteReason('');
                                  setConfirmCompleteRow(row);
                                }}
                                className="px-2 py-0.5 rounded bg-light-primary text-light-on-primary text-[10px] font-bold hover:bg-light-primary-container disabled:opacity-50"
                              >
                                Mark complete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                      <td className={`py-3 px-4 font-body text-[12px] ${refundMeta.cls}`}>
                        {refundMeta.label}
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
            count={rows.length}
            totalCount={totalCount}
            onPageChange={setOffset}
          />
        </div>
      )}

      {/* Quick Mark Complete Confirmation */}
      {confirmCompleteRow && (() => {
        const grossPaise = Number(confirmCompleteRow.fee_paise) || 0;
        const platformFeePaise = Math.round((grossPaise * commissionBps) / 10000);
        const clinicianSharePaise = grossPaise - platformFeePaise;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
            <form
              onSubmit={handleConfirmQuickComplete}
              className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-md shadow-xl p-6 flex flex-col gap-4"
            >
              <h3 className="font-headline text-[20px] text-light-on-surface">
                Mark session completed?
              </h3>
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Completing this {formatINR(grossPaise)} session for{' '}
                <strong>{confirmCompleteRow.client_name}</strong> releases{' '}
                <strong>
                  {formatINR(clinicianSharePaise)} ({100 - commissionPct}%)
                </strong>{' '}
                to <strong>{confirmCompleteRow.therapist_name}</strong>&apos;s payout balance and{' '}
                <strong>
                  {formatINR(platformFeePaise)} ({commissionPct}%)
                </strong>{' '}
                to platform revenue.
              </p>
              <input
                type="text"
                required
                minLength={3}
                value={quickCompleteReason}
                onChange={(e) => setQuickCompleteReason(e.target.value)}
                placeholder="Reason for admin completion (min 3 chars, required)"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px] text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/30"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmCompleteRow(null);
                    setQuickCompleteReason('');
                  }}
                  className="px-3.5 py-2 rounded-md border border-light-outline-variant text-[12px] font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={quickComplete.isPending || quickCompleteReason.trim().length < 3}
                  className="px-4 py-2 rounded-md bg-success text-white text-[12px] font-bold disabled:opacity-50"
                >
                  {quickComplete.isPending ? 'Updating…' : 'Confirm Complete'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {selectedBooking && (
        <SessionDetailDrawer
          booking={selectedBooking}
          commissionBps={commissionBps}
          commissionPct={commissionPct}
          onClose={() => setSelectedBooking(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function SessionDetailDrawer({ booking, commissionBps, commissionPct, onClose, onNotify }) {
  const [noteText, setNoteText] = useState(booking.admin_note || '');
  const [newSlotId, setNewSlotId] = useState('');
  const [showCompleteConfirm, setShowCompleteConfirm] = useState(false);
  const [completeReason, setCompleteReason] = useState('');
  const [showRescheduleConfirm, setShowRescheduleConfirm] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelRefund, setCancelRefund] = useState(true);
  const [cancelReason, setCancelReason] = useState('');
  const [showRefundDialog, setShowRefundDialog] = useState(false);
  const [refundReference, setRefundReference] = useState('');

  const [mountNow] = useState(() => Date.now());
  const [liveTickNow, setLiveTickNow] = useState(() => Date.now());
  const slotsQuery = useClinicianSlots(booking.therapist_id, false);
  const callPresenceQuery = useCallPresence(booking.id);
  const callSummaryQuery = useCallSummary(booking.id);

  const presenceRowsForLive = callPresenceQuery.data || [];
  const isCallOngoing = (() => {
    if (booking.status !== 'confirmed') return false;
    const nowMs = liveTickNow;
    const hasActiveClient = presenceRowsForLive.some(
      (r) => r.role === 'client' && !r.left_at && nowMs - new Date(r.last_seen_at).getTime() <= 75_000
    );
    const hasActiveTherapist = presenceRowsForLive.some(
      (r) =>
        r.role === 'therapist' && !r.left_at && nowMs - new Date(r.last_seen_at).getTime() <= 75_000
    );
    return hasActiveClient && hasActiveTherapist;
  })();

  useEffect(() => {
    if (!isCallOngoing) return undefined;
    const id = setInterval(() => setLiveTickNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isCallOngoing]);
  const openSlots = (slotsQuery.data || []).filter((s) => s.status === 'open');
  const selectedNewSlot = openSlots.find((s) => s.id === newSlotId);

  const reschedule = useRescheduleBooking();
  const cancelBooking = useCancelBooking();
  const completeBooking = useCompleteBooking();
  const setBookingNote = useSetBookingNote();
  const markRefunded = useMarkRefunded();

  const statusMeta = getSessionLifecycleMeta(booking);
  const refundMeta = getRefundStatusLabel(booking);
  const hasStarted = booking.starts_at ? new Date(booking.starts_at).getTime() <= mountNow : false;

  const grossPaise = Number(booking.fee_paise) || 0;
  const platformFeePaise = Math.round((grossPaise * commissionBps) / 10000);
  const clinicianSharePaise = grossPaise - platformFeePaise;

  const handleSaveNote = async () => {
    try {
      await setBookingNote.mutateAsync({ bookingId: booking.id, note: noteText });
      onNotify?.('Internal admin note saved');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleConfirmReschedule = async () => {
    if (!newSlotId) return;
    try {
      await reschedule.mutateAsync({ bookingId: booking.id, newSlotId });
      onNotify?.('Session rescheduled');
      setShowRescheduleConfirm(false);
      onClose();
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleConfirmComplete = async (e) => {
    e?.preventDefault();
    if (completeReason.trim().length < 3) return;
    try {
      await completeBooking.mutateAsync({
        bookingId: booking.id,
        reason: completeReason.trim(),
      });
      onNotify?.('Session marked completed');
      setShowCompleteConfirm(false);
      setCompleteReason('');
      onClose();
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    try {
      await cancelBooking.mutateAsync({
        bookingId: booking.id,
        refund: cancelRefund,
        reason: cancelReason,
      });
      onNotify?.('Booking cancelled');
      onClose();
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleConfirmRefund = async (e) => {
    e.preventDefault();
    if (!refundReference.trim()) return;
    try {
      await markRefunded.mutateAsync({
        paymentId: booking.payment_id,
        reference: refundReference.trim(),
      });
      onNotify?.('Refund recorded');
      onClose();
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-light-on-surface/40">
      <div className="w-full max-w-full sm:max-w-[582px] bg-light-surface-container-lowest h-full overflow-y-auto shadow-2xl p-4 sm:p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3 border-b border-light-outline-variant/30 pb-4">
          <div>
            <p className="font-mono text-[11px] text-light-outline">Booking #{String(booking.id).slice(0, 8)}</p>
            <h2 className="font-headline text-[22px] text-light-on-surface mt-0.5">
              {booking.client_name} · {booking.therapist_name}
            </h2>
            <div className="flex items-center gap-2 mt-2">
              {isCallOngoing ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-success/15 text-success">
                  <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                  Ongoing
                </span>
              ) : (
                <StatusBadge meta={statusMeta} />
              )}
              <span className={`font-body text-[12px] ${refundMeta.cls}`}>
                Refund: {refundMeta.label}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-8 h-8 rounded-md flex items-center justify-center text-light-outline hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Details */}
        <div className="grid grid-cols-2 gap-3 p-4 rounded-md bg-light-surface-container-low font-body text-[13px]">
          <div>
            <span className="text-[11px] text-light-outline block">Slot (IST)</span>
            <span className="font-bold text-light-on-surface">{formatDateTimeIST(booking.starts_at)}</span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">Format</span>
            <span className="font-bold text-light-on-surface">
              {FORMAT_LABELS[booking.format] || booking.format}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">User Email</span>
            <span className="font-mono text-[12px] text-light-on-surface break-all">
              {booking.client_email || '—'}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">Session Fee</span>
            <span className="font-mono font-bold text-light-on-surface">{formatINR(booking.fee_paise)}</span>
          </div>
          {booking.payment_reference && (
            <div className="col-span-2">
              <span className="text-[11px] text-light-outline block">Payment Reference</span>
              <span className="font-mono text-[12px] text-light-on-surface">{booking.payment_reference}</span>
            </div>
          )}
        </div>

        {/* Call Attendance */}
        {(() => {
          const presenceRows = callPresenceQuery.data || [];
          const summary = callSummaryQuery.data || null;
          const baseConnectedSec = Number(summary?.connected_seconds || 0);
          const liveDeltaSec =
            isCallOngoing && callSummaryQuery.dataUpdatedAt
              ? Math.max(0, Math.floor((liveTickNow - callSummaryQuery.dataUpdatedAt) / 1000))
              : 0;
          const connectedSec = baseConnectedSec + liveDeltaSec;
          const scheduledSec = Number(summary?.scheduled_seconds || 3600);
          const pctConnected =
            scheduledSec > 0 ? Math.min(100, Math.round((connectedSec / scheduledSec) * 100)) : 0;
          const reachedHalfLive = summary?.reached_half || (scheduledSec > 0 && connectedSec >= 0.5 * scheduledSec);
          const markedBy = summary?.completed_by || booking.completed_by;

          return (
            <div className="flex flex-col gap-2.5 p-4 rounded-md bg-light-surface-container-low">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-body text-[13px] font-bold text-light-on-surface">
                  Call Attendance
                </span>
                {!callPresenceQuery.isLoading && !callSummaryQuery.isLoading && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      presenceRows.length > 0
                        ? 'bg-success/15 text-success'
                        : 'bg-light-surface-container text-light-outline'
                    }`}
                  >
                    {isCallOngoing && (
                      <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                    )}
                    {presenceRows.length > 0
                      ? `Connected · ${formatDuration(connectedSec)} (${pctConnected}%)`
                      : 'No call recorded'}
                  </span>
                )}
              </div>

              {callPresenceQuery.isLoading || callSummaryQuery.isLoading ? (
                <p className="font-body text-[12px] text-light-outline">Loading call attendance…</p>
              ) : presenceRows.length === 0 ? (
                <p className="font-body text-[12px] text-light-outline">No call recorded</p>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-body">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        reachedHalfLive
                          ? 'bg-success/15 text-success'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      Reached 50%: {reachedHalfLive ? 'Yes' : 'No'}
                    </span>
                    {markedBy && (
                      <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-bold">
                        Marked by {markedBy}
                      </span>
                    )}
                    {summary?.rating != null && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono font-bold">
                        ★ {summary.rating}/5
                      </span>
                    )}
                  </div>

                  {summary?.rating_comment && (
                    <p className="font-body text-[12px] text-light-on-surface-variant italic bg-light-surface-container-lowest p-2 rounded border border-light-outline-variant/25">
                      &ldquo;{summary.rating_comment}&rdquo;
                    </p>
                  )}

                  <div className="flex flex-col gap-1.5">
                    {presenceRows.map((row, idx) => (
                      <div
                        key={`${row.user_id}-${row.joined_at}-${idx}`}
                        className="p-2.5 rounded bg-light-surface-container-lowest border border-light-outline-variant/25 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="font-mono text-light-on-surface-variant">
                          <div>Join: {formatDateTimeIST(row.joined_at)}</div>
                          <div>
                            Leave:{' '}
                            {row.left_at
                              ? formatDateTimeIST(row.left_at)
                              : row.last_seen_at
                                ? `Last seen ${formatDateTimeIST(row.last_seen_at)}`
                                : 'Active'}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-light-surface-container font-body text-[10px] font-bold uppercase text-light-on-surface shrink-0">
                          {row.role}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Internal Admin Note */}
        <div className="flex flex-col gap-2">
          <label htmlFor="drawer-admin-note" className="font-body text-[13px] font-bold text-light-on-surface">
            Internal admin note (not clinical)
          </label>
          <textarea
            id="drawer-admin-note"
            rows={3}
            maxLength={300}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Add an internal operational note (max 300 chars)..."
            className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px]"
          />
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-light-outline">{noteText.length}/300</span>
            <button
              type="button"
              disabled={setBookingNote.isPending}
              onClick={handleSaveNote}
              className="px-3 py-1.5 rounded-md bg-light-surface-container text-light-on-surface font-body text-[12px] font-bold hover:bg-light-surface-container-high disabled:opacity-50"
            >
              {setBookingNote.isPending ? 'Saving…' : 'Save note'}
            </button>
          </div>
        </div>

        {/* Reschedule */}
        {booking.status === 'confirmed' && (
          <div className="flex flex-col gap-2 pt-3 border-t border-light-outline-variant/30">
            <label htmlFor="reschedule-slot" className="font-body text-[13px] font-bold text-light-on-surface">
              Reschedule to open slot
            </label>
            <div className="flex gap-2">
              <select
                id="reschedule-slot"
                value={newSlotId}
                onChange={(e) => {
                  setNewSlotId(e.target.value);
                  setShowRescheduleConfirm(false);
                }}
                disabled={slotsQuery.isLoading}
                className="flex-1 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px]"
              >
                <option value="">
                  {slotsQuery.isLoading
                    ? 'Loading slots...'
                    : openSlots.length === 0
                      ? 'No open slots'
                      : 'Select open slot'}
                </option>
                {openSlots.map((slot) => (
                  <option key={slot.id} value={slot.id}>
                    {formatSlotIST(slot.starts_at)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!newSlotId || reschedule.isPending}
                onClick={() => setShowRescheduleConfirm(true)}
                className="px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold disabled:opacity-50"
              >
                Reschedule
              </button>
            </div>

            {showRescheduleConfirm && selectedNewSlot && (
              <div className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant/40 flex flex-col gap-2">
                <p className="font-body text-[12px] text-light-on-surface">
                  Reschedule <strong>{booking.client_name}</strong>&apos;s{' '}
                  <strong>{formatINR(grossPaise)}</strong> session to{' '}
                  <strong>{formatSlotIST(selectedNewSlot.starts_at)}</strong>? No additional charge or refund.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRescheduleConfirm(false)}
                    className="px-3 py-1 rounded border border-light-outline-variant text-[11px] font-bold"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={reschedule.isPending}
                    onClick={handleConfirmReschedule}
                    className="px-3 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-bold disabled:opacity-50"
                  >
                    {reschedule.isPending ? 'Moving…' : 'Confirm Reschedule'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons + Refund Rule */}
        <div className="flex flex-col gap-2.5 pt-3 border-t border-light-outline-variant/30">
          <div className="flex flex-wrap items-center gap-2">
            {(booking.status === 'confirmed' || booking.needs_review) && (
              <button
                type="button"
                disabled={(!hasStarted && !booking.needs_review) || completeBooking.isPending}
                title={
                  !hasStarted && !booking.needs_review
                    ? 'Only sessions that have started can be completed'
                    : undefined
                }
                onClick={() => {
                  setCompleteReason('');
                  setShowCompleteConfirm(true);
                }}
                className="px-3.5 py-2 rounded-md bg-success text-white font-body text-[13px] font-bold disabled:opacity-45"
              >
                {booking.needs_review ? 'Mark complete & pay' : 'Mark complete'}
              </button>
            )}

            {booking.status === 'confirmed' && (
              <button
                type="button"
                onClick={() => {
                  setCancelRefund(true);
                  setShowCancelDialog(true);
                }}
                className="px-3.5 py-2 rounded-md bg-light-error-container text-light-on-error-container font-body text-[13px] font-bold"
              >
                Cancel &amp; refund
              </button>
            )}

            {booking.payment_status === 'refund_pending' && booking.payment_id && (
              <button
                type="button"
                onClick={() => setShowRefundDialog(true)}
                className="px-3.5 py-2 rounded-md bg-light-secondary-container text-light-on-secondary-container font-body text-[13px] font-bold"
              >
                Mark refunded
              </button>
            )}
          </div>

          {booking.status === 'confirmed' && (
            <p className="font-body text-[11px] text-light-outline">{REFUND_RULE_TEXT}</p>
          )}
        </div>

        {/* Mark Complete Confirmation */}
        {showCompleteConfirm && (
          <form
            onSubmit={handleConfirmComplete}
            className="p-4 rounded-md border border-success/30 bg-success/10 flex flex-col gap-3"
          >
            <p className="font-body text-[13px] font-bold text-light-on-surface">
              {booking.needs_review ? 'Mark session complete & payable?' : 'Mark session completed?'}
            </p>
            <p className="font-body text-[12px] text-light-on-surface-variant">
              Releases{' '}
              <strong>
                {formatINR(clinicianSharePaise)} ({100 - commissionPct}%)
              </strong>{' '}
              to <strong>{booking.therapist_name}</strong>&apos;s payout balance and{' '}
              <strong>
                {formatINR(platformFeePaise)} ({commissionPct}%)
              </strong>{' '}
              to platform revenue.
            </p>
            <input
              type="text"
              required
              minLength={3}
              value={completeReason}
              onChange={(e) => setCompleteReason(e.target.value)}
              placeholder="Reason for admin completion (min 3 chars, required)"
              className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px] text-light-on-surface focus:outline-none focus:ring-2 focus:ring-success/30"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowCompleteConfirm(false);
                  setCompleteReason('');
                }}
                className="px-3 py-1.5 rounded-md border border-light-outline-variant text-[12px] font-bold"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={completeBooking.isPending || completeReason.trim().length < 3}
                className="px-3 py-1.5 rounded-md bg-success text-white text-[12px] font-bold disabled:opacity-50"
              >
                {completeBooking.isPending ? 'Updating…' : 'Confirm Complete'}
              </button>
            </div>
          </form>
        )}

        {/* Cancel Dialog */}
        {showCancelDialog && (
          <form
            onSubmit={handleConfirmCancel}
            className="p-4 rounded-md border border-light-error/30 bg-light-error-container/25 flex flex-col gap-3"
          >
            <p className="font-body text-[13px] font-bold text-light-on-surface">
              {cancelRefund
                ? `Refund ${formatINR(grossPaise)} to ${booking.client_name}?`
                : `Cancel ${formatINR(grossPaise)} session without refund (0% refund to ${booking.client_name})?`}
            </p>
            <p className="font-body text-[11px] text-light-on-surface-variant">{REFUND_RULE_TEXT}</p>
            <label className="flex items-center gap-2 font-body text-[13px] text-light-on-surface">
              <input
                type="checkbox"
                checked={cancelRefund}
                onChange={(e) => setCancelRefund(e.target.checked)}
                className="rounded text-light-primary"
              />
              <span>Refund {formatINR(grossPaise)} to user</span>
            </label>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Optional reason (e.g. Clinician unavailable / User cancelled >24h)..."
              className="w-full px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCancelDialog(false)}
                className="px-3 py-1.5 rounded-md border border-light-outline-variant text-[12px] font-bold"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={cancelBooking.isPending}
                className="px-3 py-1.5 rounded-md bg-light-error text-light-on-error text-[12px] font-bold disabled:opacity-50"
              >
                {cancelBooking.isPending
                  ? 'Cancelling…'
                  : cancelRefund
                    ? `Confirm Cancel & Refund ${formatINR(grossPaise)}`
                    : 'Confirm Cancel (No Refund)'}
              </button>
            </div>
          </form>
        )}

        {/* Mark Refunded Dialog */}
        {showRefundDialog && (
          <form
            onSubmit={handleConfirmRefund}
            className="p-4 rounded-md border border-light-secondary/30 bg-light-surface-container-low flex flex-col gap-3"
          >
            <p className="font-body text-[13px] font-bold text-light-on-surface">
              Record {formatINR(grossPaise)} refund to {booking.client_name}?
            </p>
            <input
              type="text"
              required
              value={refundReference}
              onChange={(e) => setRefundReference(e.target.value)}
              placeholder="Bank / UPI refund reference (required) *"
              className="w-full px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[13px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRefundDialog(false)}
                className="px-3 py-1.5 rounded-md border border-light-outline-variant text-[12px] font-bold"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={!refundReference.trim() || markRefunded.isPending}
                className="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary text-[12px] font-bold disabled:opacity-50"
              >
                {markRefunded.isPending ? 'Saving…' : `Confirm ${formatINR(grossPaise)} Refund`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

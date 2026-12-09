import { useEffect, useState } from 'react';
import {
  PAGE_SIZE,
  useAdminCounts,
  useBookingsList,
  useCancelBooking,
  useClinicianSlots,
  useCompleteBooking,
  useMarkRefunded,
  useRescheduleBooking,
  useSetBookingNote,
} from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatDateTimeIST, formatINR, formatSlotIST } from '../lib/format';
import { BOOKING_STATUS, FORMAT_LABELS, getStatusMeta, PAYMENT_STATUS } from '../lib/labels';
import { Avatar, EmptyState, ErrorState, PaginationBar, TableSkeleton } from './SharedUI';

const STATUS_CHIPS = [
  { key: 'all', label: 'All', status: null, paymentStatus: null },
  { key: 'confirmed', label: 'Upcoming', status: 'confirmed', paymentStatus: null, countKey: 'confirmed' },
  { key: 'completed', label: 'Completed', status: 'completed', paymentStatus: null, countKey: 'completed' },
  { key: 'cancelled', label: 'Cancelled', status: 'cancelled', paymentStatus: null, countKey: 'cancelled' },
  {
    key: 'pending_payment',
    label: 'Awaiting payment',
    status: 'pending_payment',
    paymentStatus: null,
    countKey: 'pending_payment',
  },
  { key: 'expired', label: 'Expired', status: 'expired', paymentStatus: null, countKey: 'expired' },
  {
    key: 'refund_pending',
    label: 'Refunds due',
    status: null,
    paymentStatus: 'refund_pending',
    isRefundChip: true,
  },
];

export default function SessionsView({ search, onNotify }) {
  const [activeChip, setActiveChip] = useState('all');
  const [offset, setOffset] = useState(0);
  const [selectedBooking, setSelectedBooking] = useState(null);

  useEffect(() => {
    setOffset(0);
  }, [search, activeChip]);

  const chipObj = STATUS_CHIPS.find((c) => c.key === activeChip) || STATUS_CHIPS[0];
  const countsQuery = useAdminCounts();
  const bookingsQuery = useBookingsList({
    status: chipObj.status,
    paymentStatus: chipObj.paymentStatus,
    search,
    offset,
  });

  const rows = bookingsQuery.data || [];
  const totalCount = rows[0]?.total_count ?? 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Filter Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_CHIPS.map((chip) => {
          const isActive = activeChip === chip.key;
          let count = null;
          if (chip.countKey) {
            count = countsQuery.data?.bookings?.[chip.countKey] ?? 0;
          } else if (chip.isRefundChip) {
            count = countsQuery.data?.refunds_pending ?? 0;
          }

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

      {/* Bookings Table */}
      {bookingsQuery.isLoading ? (
        <TableSkeleton rows={7} />
      ) : bookingsQuery.isError ? (
        <ErrorState message={getFriendlyError(bookingsQuery.error)} onRetry={bookingsQuery.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="calendar_today"
          title="No sessions found"
          description="Try clearing the search or switching status filters."
        />
      ) : (
        <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 shadow-[0_2px_12px_rgba(25,28,28,0.04)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant/40 bg-light-surface-container-low/60 font-body text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Clinician</th>
                  <th className="py-3 px-4">Slot (IST)</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4">Fee</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/25 font-body text-[13px]">
                {rows.map((row) => {
                  const statusMeta = getStatusMeta(BOOKING_STATUS, row.status);
                  const paymentMeta = getStatusMeta(PAYMENT_STATUS, row.payment_status, '—');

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
                        {formatSlotIST(row.starts_at)}
                      </td>
                      <td className="py-3 px-4 text-light-on-surface-variant">
                        {FORMAT_LABELS[row.format] || row.format}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-light-on-surface tabular-nums">
                        {formatINR(row.fee_paise)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${paymentMeta.badge}`}>
                          {paymentMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.badge}`}>
                          {statusMeta.label}
                        </span>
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

      {selectedBooking && (
        <SessionDetailDrawer
          booking={selectedBooking}
          onClose={() => setSelectedBooking(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function SessionDetailDrawer({ booking, onClose, onNotify }) {
  const [noteText, setNoteText] = useState(booking.admin_note || '');
  const [newSlotId, setNewSlotId] = useState('');
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelRefund, setCancelRefund] = useState(true);
  const [cancelReason, setCancelReason] = useState('');
  const [showRefundDialog, setShowRefundDialog] = useState(false);
  const [refundReference, setRefundReference] = useState('');

  const slotsQuery = useClinicianSlots(booking.therapist_id, false);
  const openSlots = (slotsQuery.data || []).filter((s) => s.status === 'open');

  const reschedule = useRescheduleBooking();
  const cancelBooking = useCancelBooking();
  const completeBooking = useCompleteBooking();
  const setBookingNote = useSetBookingNote();
  const markRefunded = useMarkRefunded();

  const statusMeta = getStatusMeta(BOOKING_STATUS, booking.status);
  const paymentMeta = getStatusMeta(PAYMENT_STATUS, booking.payment_status, '—');
  const hasStarted = booking.starts_at ? new Date(booking.starts_at).getTime() <= Date.now() : false;

  const handleSaveNote = async () => {
    try {
      await setBookingNote.mutateAsync({ bookingId: booking.id, note: noteText });
      onNotify?.('Internal admin note saved');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleReschedule = async () => {
    if (!newSlotId) return;
    try {
      await reschedule.mutateAsync({ bookingId: booking.id, newSlotId });
      onNotify?.('Session rescheduled');
      onClose();
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleComplete = async () => {
    try {
      await completeBooking.mutateAsync(booking.id);
      onNotify?.('Session marked completed');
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
      <div className="w-full max-w-md bg-light-surface-container-lowest h-full overflow-y-auto shadow-2xl p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3 border-b border-light-outline-variant/30 pb-4">
          <div>
            <p className="font-mono text-[11px] text-light-outline">Booking #{String(booking.id).slice(0, 8)}</p>
            <h2 className="font-headline text-[22px] text-light-on-surface mt-0.5">
              {booking.client_name} · {booking.therapist_name}
            </h2>
            <div className="flex items-center gap-2 mt-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.badge}`}>
                {statusMeta.label}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${paymentMeta.badge}`}>
                {paymentMeta.label}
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
            <span className="text-[11px] text-light-outline block">Client Email</span>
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
                onChange={(e) => setNewSlotId(e.target.value)}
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
                onClick={handleReschedule}
                className="px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold disabled:opacity-50"
              >
                {reschedule.isPending ? 'Moving…' : 'Reschedule'}
              </button>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2 pt-3 border-t border-light-outline-variant/30">
          {booking.status === 'confirmed' && (
            <button
              type="button"
              disabled={!hasStarted || completeBooking.isPending}
              title={!hasStarted ? 'Only sessions that have started can be completed' : undefined}
              onClick={handleComplete}
              className="px-3.5 py-2 rounded-md bg-success text-white font-body text-[13px] font-bold disabled:opacity-45"
            >
              {completeBooking.isPending ? 'Updating…' : 'Mark completed'}
            </button>
          )}

          {(booking.status === 'confirmed' || booking.status === 'pending_payment') && (
            <button
              type="button"
              onClick={() => setShowCancelDialog(true)}
              className="px-3.5 py-2 rounded-md bg-light-error-container text-light-on-error-container font-body text-[13px] font-bold"
            >
              Cancel booking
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

        {/* Cancel Dialog */}
        {showCancelDialog && (
          <form
            onSubmit={handleConfirmCancel}
            className="p-4 rounded-md border border-light-error/30 bg-light-error-container/25 flex flex-col gap-3"
          >
            <p className="font-body text-[13px] font-bold text-light-on-surface">Confirm cancellation</p>
            <label className="flex items-center gap-2 font-body text-[13px] text-light-on-surface">
              <input
                type="checkbox"
                checked={cancelRefund}
                onChange={(e) => setCancelRefund(e.target.checked)}
                className="rounded text-light-primary"
              />
              <span>Refund the client</span>
            </label>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Optional reason..."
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
                {cancelBooking.isPending ? 'Cancelling…' : 'Confirm Cancel'}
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
            <p className="font-body text-[13px] font-bold text-light-on-surface">Record bank refund</p>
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
                {markRefunded.isPending ? 'Saving…' : 'Confirm Refund'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

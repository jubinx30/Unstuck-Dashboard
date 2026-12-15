import { callRpc } from './rpc';

export function listBookings({
  status = null,
  paymentStatus = null,
  search = null,
  therapistId = null,
  clientId = null,
  from = null,
  to = null,
  limit = 25,
  offset = 0,
  needsReview = false,
} = {}) {
  return callRpc('admin_list_bookings', {
    p_status: status || null,
    p_payment_status: paymentStatus || null,
    p_search: search?.trim() ? search.trim() : null,
    p_therapist_id: therapistId || null,
    p_client_id: clientId || null,
    p_from: from || null,
    p_to: to || null,
    p_limit: limit,
    p_offset: offset,
    p_needs_review: Boolean(needsReview),
  });
}

export function createBooking({
  clientId,
  slotId,
  format,
  markPaid = true,
  paymentReference = null,
  adminNote = null,
}) {
  return callRpc('admin_create_booking', {
    p_client_id: clientId,
    p_slot_id: slotId,
    p_format: format,
    p_mark_paid: markPaid,
    p_payment_reference: paymentReference?.trim() ? paymentReference.trim() : null,
    p_admin_note: adminNote?.trim() ? adminNote.trim() : null,
  });
}

export function cancelBooking({ bookingId, refund = true, reason = null }) {
  return callRpc('admin_cancel_booking', {
    p_booking_id: bookingId,
    p_refund: refund,
    p_reason: reason?.trim() ? reason.trim() : null,
  });
}

export function rescheduleBooking({ bookingId, newSlotId }) {
  return callRpc('admin_reschedule_booking', {
    p_booking_id: bookingId,
    p_new_slot_id: newSlotId,
  });
}

export function completeBooking({ bookingId, reason }) {
  return callRpc('admin_complete_booking', {
    p_booking_id: bookingId,
    p_reason: reason?.trim() || '',
  });
}

export function getCallPresence(bookingId) {
  return callRpc('admin_get_call_presence', { p_booking: bookingId });
}

export function getCallSummary(bookingId) {
  return callRpc('admin_get_call_summary', { p_booking: bookingId });
}

export function setBookingNote({ bookingId, note }) {
  return callRpc('admin_set_booking_note', {
    p_booking_id: bookingId,
    p_note: note?.trim() ? note.trim() : null,
  });
}

export function markRefunded({ paymentId, reference }) {
  return callRpc('admin_mark_refunded', {
    p_payment_id: paymentId,
    p_reference: reference.trim(),
  });
}

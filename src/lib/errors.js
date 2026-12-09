const ERROR_MESSAGES = {
  admin_only: "You don't have admin access — please sign in again.",
  not_authenticated: "You don't have admin access — please sign in again.",
  slot_unavailable: 'That slot was just taken. Pick another.',
  slot_in_use: 'That slot has a booking.',
  slot_in_past: 'Choose a time in the future.',
  slot_no_overlap: 'This overlaps an existing slot.',
  format_unavailable: "That clinician doesn't offer this format.",
  therapist_unavailable: 'That clinician is not currently bookable.',
  client_suspended: 'This client is suspended.',
  client_not_found: 'Client not found.',
  booking_not_found: 'Booking not found.',
  booking_not_cancellable: 'This booking can no longer be cancelled.',
  booking_not_reschedulable: 'This booking can no longer be rescheduled.',
  booking_not_completable: 'Only sessions that have started can be completed.',
  payment_reference_required: 'Enter the bank/UPI reference.',
  refund_reference_required: 'Enter the bank/UPI reference.',
  payout_reference_required: 'Enter the bank/UPI reference.',
  refund_not_pending: 'This payment is not pending a refund.',
  license_required: "Add the clinician's licence number before approving.",
  fee_invalid: 'Enter a valid session fee.',
  upi_id_missing: "This clinician hasn't added a UPI id.",
  nothing_to_settle: 'Nothing left to settle.',
  commission_out_of_range: 'Commission must be between 5% and 30%.',
  therapist_not_found: 'Clinician not found.',
};

export function getFriendlyError(error) {
  if (!error) return 'Something went wrong. Please try again.';
  const raw = typeof error === 'string' ? error : error.message || '';
  const code = raw.trim();

  if (ERROR_MESSAGES[code]) {
    return ERROR_MESSAGES[code];
  }

  for (const [key, msg] of Object.entries(ERROR_MESSAGES)) {
    if (code.includes(key)) return msg;
  }

  if (code.toLowerCase().includes('exclusion constraint')) {
    return ERROR_MESSAGES.slot_no_overlap;
  }

  console.error('Supabase/API error:', error);
  return 'Something went wrong. Please try again.';
}

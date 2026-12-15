import { SESSION_LIFECYCLE_STATUS } from './labels';

/**
 * Returns true if a booking represents an actual paid session (excludes abandoned checkouts).
 */
export function isPaidSession(booking) {
  if (!booking) return false;
  if (booking.status === 'expired' || booking.status === 'pending_payment') return false;
  if (booking.payment_status === 'failed') return false;
  // Cancelled bookings with no payment record at all are unpaid abandoned rows
  if (booking.status === 'cancelled' && !booking.payment_status) return false;
  return true;
}

/**
 * Single lifecycle status per booking (Upcoming, Completed, Refund due, Refunded, Cancelled, or Abandoned checkout).
 */
export function getSessionLifecycleKey(booking) {
  if (!booking) return 'abandoned';
  if (!isPaidSession(booking)) return 'abandoned';
  if (booking.status === 'confirmed') return 'upcoming';
  if (booking.status === 'completed') return 'completed';
  if (booking.status === 'cancelled') {
    if (booking.payment_status === 'refund_pending') return 'refund_due';
    if (booking.payment_status === 'refunded') return 'refunded';
    return 'cancelled';
  }
  return 'abandoned';
}

export function getSessionLifecycleMeta(booking) {
  const key = getSessionLifecycleKey(booking);
  return { key, ...SESSION_LIFECYCLE_STATUS[key] };
}

const istDateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function toISTDateKey(isoOrMs) {
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '';
  return istDateKeyFormatter.format(d);
}

/**
 * Computes all platform session counts and money metrics from a single source of truth.
 */
export function computePlatformMetrics({
  allBookings = [],
  allPayouts = [],
  payoutOverview = [],
  adminCounts = null,
  financeSummary = null,
  commissionBps = 1800,
  nowMs = Date.now(),
}) {
  const paidSessions = allBookings.filter(isPaidSession);
  const abandonedCheckouts = allBookings.filter((b) => !isPaidSession(b));

  const upcomingSessions = paidSessions.filter((b) => b.status === 'confirmed');
  const completedSessions = paidSessions.filter((b) => b.status === 'completed');
  const cancelledSessions = paidSessions.filter((b) => b.status === 'cancelled');
  const refundDueSessions = cancelledSessions.filter((b) => b.payment_status === 'refund_pending');
  const refundedSessions = cancelledSessions.filter((b) => b.payment_status === 'refunded');

  const todayIST = toISTDateKey(nowMs);
  const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  const next24hMs = nowMs + 24 * 60 * 60 * 1000;

  const todaysSessionsCount = paidSessions.filter((b) => {
    if (b.status !== 'confirmed' && b.status !== 'completed') return false;
    return b.starts_at ? toISTDateKey(b.starts_at) === todayIST : false;
  }).length;

  const sessionsNext24hCount = upcomingSessions.filter((b) => {
    if (!b.starts_at) return false;
    const ms = new Date(b.starts_at).getTime();
    return ms >= nowMs && ms <= next24hMs;
  }).length;

  const thisWeekCompletedGrossPaise = completedSessions
    .filter((b) => {
      if (!b.starts_at) return false;
      const ms = new Date(b.starts_at).getTime();
      return ms >= sevenDaysAgoMs && ms <= nowMs;
    })
    .reduce((sum, b) => sum + (Number(b.fee_paise) || 0), 0);

  const thisWeeksRevenuePaise = Math.round((thisWeekCompletedGrossPaise * commissionBps) / 10000);

  const payoutsOwedRows = payoutOverview.filter((row) => Number(row.pending_net_paise || 0) > 0);
  const payoutsMissingUpiCount = payoutsOwedRows.filter((row) => !row.upi_id).length;
  const pendingApplicationsCount = Number(adminCounts?.clinicians?.pending ?? 0);

  // Exact money definitions:
  // 1. Held in escrow = paid, upcoming sessions
  const heldInEscrowPaise = upcomingSessions.reduce(
    (sum, b) => sum + (Number(b.fee_paise) || 0),
    0
  );

  // 2. Platform revenue = commission on completed sessions
  const completedGrossPaise = completedSessions.reduce(
    (sum, b) => sum + (Number(b.fee_paise) || 0),
    0
  );
  const platformRevenuePaise =
    financeSummary?.platform_fee_paise != null
      ? Number(financeSummary.platform_fee_paise)
      : Math.round((completedGrossPaise * commissionBps) / 10000);

  // 3. Paid out = clinician share already settled
  const paidOutFromLedger = allPayouts.reduce((sum, p) => sum + (Number(p.net_paise) || 0), 0);

  // 4. Owed to clinicians = completed sessions, clinician share not yet paid out
  const totalCompletedClinicianSharePaise =
    financeSummary?.clinician_share_paise != null
      ? Number(financeSummary.clinician_share_paise)
      : completedGrossPaise - platformRevenuePaise;

  const owedToCliniciansPaise =
    financeSummary?.pending_paise != null
      ? Number(financeSummary.pending_paise)
      : Math.max(0, totalCompletedClinicianSharePaise - paidOutFromLedger);

  const paidOutPaise =
    financeSummary?.settled_paise != null
      ? Number(financeSummary.settled_paise)
      : paidOutFromLedger;

  const needsReviewCount =
    adminCounts?.needs_review != null
      ? Number(adminCounts.needs_review)
      : paidSessions.filter((b) => Boolean(b.needs_review)).length;

  // 5. Pending refunds = cancelled bookings not yet refunded
  const pendingRefundsPaise = refundDueSessions.reduce(
    (sum, b) => sum + (Number(b.fee_paise) || 0),
    0
  );

  return {
    commissionBps,
    commissionPct: Math.round(commissionBps / 100),
    counts: {
      totalSessions: paidSessions.length,
      upcoming: upcomingSessions.length,
      completed: completedSessions.length,
      cancelled: cancelledSessions.length,
      refundDue: refundDueSessions.length,
      refunded: refundedSessions.length,
      abandonedCheckouts: abandonedCheckouts.length,
      todaysSessions: todaysSessionsCount,
      sessionsNext24h: sessionsNext24hCount,
      pendingApplications: pendingApplicationsCount,
      payoutsMissingUpi: payoutsMissingUpiCount,
      payoutsOwedClinicians: payoutsOwedRows.length,
      needsReview: needsReviewCount,
    },
    money: {
      heldInEscrowPaise,
      owedToCliniciansPaise,
      paidOutPaise,
      platformRevenuePaise,
      thisWeeksRevenuePaise,
      pendingRefundsPaise,
      completedGrossPaise,
    },
    paidSessions,
    abandonedCheckouts,
  };
}

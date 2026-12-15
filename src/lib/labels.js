export const BOOKING_STATUS = {
  confirmed: {
    label: 'Upcoming',
    badge: 'bg-light-primary/10 text-light-primary',
    description: 'Paid session scheduled for an upcoming time slot.',
  },
  completed: {
    label: 'Completed',
    badge: 'bg-success/15 text-success',
    description: 'Session finished and ready for clinician payout.',
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-light-error-container text-light-on-error-container',
    description: 'Session cancelled before completion.',
  },
  pending_payment: {
    label: 'Abandoned checkout',
    badge: 'bg-light-surface-container text-light-outline',
    description: 'Checkout started but payment was not completed.',
  },
  expired: {
    label: 'Abandoned checkout',
    badge: 'bg-light-surface-container text-light-outline',
    description: 'Checkout timed out before payment succeeded.',
  },
};

export const SESSION_LIFECYCLE_STATUS = {
  upcoming: {
    label: 'Upcoming',
    badge: 'bg-light-primary/10 text-light-primary',
    description: 'Paid session scheduled for an upcoming time slot.',
  },
  completed: {
    label: 'Completed',
    badge: 'bg-success/15 text-success',
    description: 'Session finished; clinician share is owed or paid out.',
  },
  refund_due: {
    label: 'Refund due',
    badge: 'bg-light-secondary-container/70 text-light-on-secondary-container',
    description: 'Cancelled paid session awaiting manual UPI refund to user.',
  },
  refunded: {
    label: 'Refunded',
    badge: 'bg-light-surface-container text-light-on-surface-variant',
    description: 'Cancelled session whose payment has been refunded to the user.',
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-light-error-container text-light-on-error-container',
    description: 'Session cancelled.',
  },
  abandoned: {
    label: 'Abandoned checkout',
    badge: 'bg-light-surface-container text-light-outline',
    description: 'Unpaid checkout that timed out; not counted as a session.',
  },
};

export const PAYMENT_STATUS = {
  verified: {
    label: 'Paid',
    badge: 'bg-success/15 text-success',
    description: 'Payment verified via Razorpay or UPI.',
  },
  refund_pending: {
    label: 'Refund due',
    badge: 'bg-light-secondary-container/70 text-light-on-secondary-container',
    description: 'Cancelled booking awaiting manual refund.',
  },
  refunded: {
    label: 'Refunded',
    badge: 'bg-light-surface-container text-light-on-surface-variant',
    description: 'Amount has been refunded to the user.',
  },
  initiated: {
    label: 'Pending',
    badge: 'bg-light-secondary-container/50 text-light-on-secondary-container',
    description: 'Payment attempt started but not yet confirmed.',
  },
  failed: {
    label: 'Failed',
    badge: 'bg-light-error-container text-light-on-error-container',
    description: 'Payment attempt failed before a booking was confirmed.',
  },
};

export const CLINICIAN_STATUS = {
  verified: {
    label: 'Verified',
    badge: 'bg-success/15 text-success',
    description: 'Approved clinician visible in the client directory.',
  },
  suspended: {
    label: 'Paused',
    badge: 'bg-light-secondary-container/60 text-light-on-secondary-container',
    description: 'Temporarily hidden from new client bookings.',
  },
  pending: {
    label: 'Pending',
    badge: 'bg-light-secondary-container/60 text-light-on-secondary-container',
    description: 'Application awaiting admin licence review.',
  },
  rejected: {
    label: 'Declined',
    badge: 'bg-light-error-container text-light-on-error-container',
    description: 'Application declined by admin.',
  },
};

export const CLIENT_STATUS = {
  active: {
    label: 'Active',
    badge: 'bg-success/15 text-success',
    description: 'User account in good standing and able to book sessions.',
  },
  flagged: {
    label: 'Flagged',
    badge: 'bg-light-secondary-container/60 text-light-on-secondary-container',
    description: 'User flagged for operational review; can still access account.',
  },
  suspended: {
    label: 'Suspended',
    badge: 'bg-light-error-container text-light-on-error-container',
    description: 'User blocked from booking new sessions.',
  },
};

export const FORMAT_LABELS = {
  audio: 'Audio',
  video: 'Video',
};

export function getStatusMeta(map, key, fallbackLabel = '—') {
  if (!key) {
    return {
      label: fallbackLabel,
      badge: 'bg-light-surface-container text-light-outline',
      description: '',
    };
  }
  return (
    map[key] || {
      label: String(key),
      badge: 'bg-light-surface-container text-light-on-surface-variant',
      description: '',
    }
  );
}

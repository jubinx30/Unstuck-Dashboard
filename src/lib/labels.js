export const BOOKING_STATUS = {
  confirmed: { label: 'Upcoming', badge: 'bg-light-primary/10 text-light-primary' },
  completed: { label: 'Completed', badge: 'bg-success/15 text-success' },
  cancelled: { label: 'Cancelled', badge: 'bg-light-error-container text-light-on-error-container' },
  pending_payment: { label: 'Awaiting payment', badge: 'bg-light-secondary-container/60 text-light-on-secondary-container' },
  expired: { label: 'Expired', badge: 'bg-light-surface-container text-light-outline' },
};

export const PAYMENT_STATUS = {
  verified: { label: 'Paid', badge: 'bg-success/15 text-success' },
  refund_pending: { label: 'Refund due', badge: 'bg-light-secondary-container/70 text-light-on-secondary-container' },
  refunded: { label: 'Refunded', badge: 'bg-light-surface-container text-light-on-surface-variant' },
  initiated: { label: 'Pending', badge: 'bg-light-secondary-container/50 text-light-on-secondary-container' },
  failed: { label: 'Failed', badge: 'bg-light-error-container text-light-on-error-container' },
};

export const CLINICIAN_STATUS = {
  verified: { label: 'Verified', badge: 'bg-success/15 text-success' },
  suspended: { label: 'Paused', badge: 'bg-light-secondary-container/60 text-light-on-secondary-container' },
  pending: { label: 'Pending', badge: 'bg-light-secondary-container/60 text-light-on-secondary-container' },
  rejected: { label: 'Declined', badge: 'bg-light-error-container text-light-on-error-container' },
};

export const CLIENT_STATUS = {
  active: { label: 'Active', badge: 'bg-success/15 text-success' },
  flagged: { label: 'Flagged', badge: 'bg-light-secondary-container/60 text-light-on-secondary-container' },
  suspended: { label: 'Suspended', badge: 'bg-light-error-container text-light-on-error-container' },
};

export const FORMAT_LABELS = {
  audio: 'Audio',
  video: 'Video',
};

export function getStatusMeta(map, key, fallbackLabel = '—') {
  if (!key) {
    return { label: fallbackLabel, badge: 'bg-light-surface-container text-light-outline' };
  }
  return map[key] || { label: String(key), badge: 'bg-light-surface-container text-light-on-surface-variant' };
}

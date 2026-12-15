export function formatINR(paise) {
  const value = Math.round((Number(paise) || 0) / 100);
  return `₹${value.toLocaleString('en-IN')}`;
}

export function paiseToRupeesNumber(paise) {
  return (Number(paise) || 0) / 100;
}

export function rupeesToPaise(rupees) {
  const num = Number(rupees);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

const istDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const istDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const istShortSlotFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

export function formatDateTimeIST(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return istDateTimeFormatter.format(d);
}

export function formatDateIST(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return istDateFormatter.format(d);
}

export function formatSlotIST(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return istShortSlotFormatter.format(d);
}

export function relativeTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const diffSec = Math.round((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return formatDateIST(iso);
}

export function istInputToIso(datetimeLocal) {
  if (!datetimeLocal) return null;
  const normalized = datetimeLocal.length === 16 ? `${datetimeLocal}:00` : datetimeLocal;
  const d = new Date(`${normalized}+05:30`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${rem}s`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
}

export function formatRelativeFuture(iso, nowMs = Date.now()) {
  if (!iso) return null;
  const targetMs = new Date(iso).getTime();
  if (Number.isNaN(targetMs)) return null;
  const diffSec = Math.round((targetMs - nowMs) / 1000);
  if (diffSec < 0) return null;
  if (diffSec < 60) return 'starting soon';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `in ${diffMin} min`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `in ${diffHr} ${diffHr === 1 ? 'hour' : 'hours'}`;
  const diffDays = Math.round(diffHr / 24);
  return `in ${diffDays} ${diffDays === 1 ? 'day' : 'days'}`;
}

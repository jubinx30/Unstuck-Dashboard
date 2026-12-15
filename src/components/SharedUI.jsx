import { getAvatarUrl, getInitials } from '../lib/supabase';

export function StatusBadge({ meta, prefix = '', className = '' }) {
  if (!meta) return null;
  return (
    <span
      title={meta.description || undefined}
      className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
        meta.description ? 'cursor-help' : ''
      } ${meta.badge} ${className}`}
    >
      {prefix ? `${prefix}${meta.label}` : meta.label}
    </span>
  );
}

export function Avatar({ portraitPath, name, size = 'md' }) {
  const url = getAvatarUrl(portraitPath);
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-[11px]'
      : size === 'lg'
        ? 'w-12 h-12 text-[15px]'
        : 'w-10 h-10 text-[12px]';

  if (url) {
    return (
      <img
        src={url}
        alt={name || 'Avatar'}
        className={`${sizeClass} rounded-full object-cover bg-light-surface-container shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-light-primary/12 text-light-primary font-body font-bold flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}

export function SkeletonBlock({ className = 'h-24 w-full' }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-light-surface-container-high/70 ${className}`}
      aria-hidden="true"
    />
  );
}

export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-4 flex flex-col gap-3">
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonBlock key={i} className="h-11 w-full rounded-md" />
      ))}
    </div>
  );
}

export function ErrorState({ message = 'Could not load data.', onRetry }) {
  return (
    <div className="bg-light-surface-container-lowest rounded-lg border border-light-error/30 p-8 text-center flex flex-col items-center gap-3">
      <div className="w-11 h-11 rounded-full bg-light-error-container text-light-on-error-container flex items-center justify-center">
        <span className="material-symbols-outlined text-[22px]">error_outline</span>
      </div>
      <div>
        <p className="font-body text-[15px] font-bold text-light-on-surface">Something went wrong</p>
        <p className="font-body text-[13px] text-light-on-surface-variant mt-0.5">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-[13px] font-bold hover:bg-light-primary-container transition-colors"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon = 'inbox', title = 'Nothing here yet', description }) {
  return (
    <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-10 text-center flex flex-col items-center gap-2.5">
      <div className="w-11 h-11 rounded-full bg-light-surface-container text-light-outline flex items-center justify-center">
        <span className="material-symbols-outlined text-[22px]">{icon}</span>
      </div>
      <p className="font-body text-[15px] font-bold text-light-on-surface">{title}</p>
      {description && (
        <p className="font-body text-[13px] text-light-on-surface-variant max-w-md">{description}</p>
      )}
    </div>
  );
}

export function PaginationBar({ offset, limit, count, totalCount, onPageChange }) {
  const total = Number(totalCount) || 0;
  if (total === 0) return null;
  const start = offset + 1;
  const end = Math.min(offset + count, total);
  const canPrev = offset > 0;
  const canNext = offset + limit < total;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-light-outline-variant/30 bg-light-surface-container-lowest rounded-b-lg">
      <p className="font-body text-[12px] text-light-on-surface-variant tabular-nums">
        Showing <span className="font-bold text-light-on-surface">{start}–{end}</span> of{' '}
        <span className="font-bold text-light-on-surface">{total}</span>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => onPageChange(Math.max(0, offset - limit))}
          className="px-3 py-1.5 rounded-md border border-light-outline-variant/60 font-body text-[12px] font-bold text-light-on-surface disabled:opacity-40 hover:bg-light-surface-container-low"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={!canNext}
          onClick={() => onPageChange(offset + limit)}
          className="px-3 py-1.5 rounded-md border border-light-outline-variant/60 font-body text-[12px] font-bold text-light-on-surface disabled:opacity-40 hover:bg-light-surface-container-low"
        >
          Next
        </button>
      </div>
    </div>
  );
}

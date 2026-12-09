export default function TopBar({
  title,
  subtitle,
  globalSearch,
  onGlobalSearchChange,
  onOpenMobileNav,
  onQuickAction,
  commissionRate,
}) {
  return (
    <header className="sticky top-0 z-30 h-16 bg-light-surface/95 backdrop-blur-sm border-b border-light-outline-variant/40 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden w-9 h-9 rounded-md inline-flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low"
        >
          <span className="material-symbols-outlined text-[22px]">menu</span>
        </button>

        <div className="min-w-0">
          <h1 className="font-headline text-[22px] sm:text-[24px] leading-tight text-light-on-surface truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden sm:block font-body text-[12px] text-light-on-surface-variant truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* Global Search */}
        <div className="relative hidden md:block w-64 lg:w-72">
          <span
            className="material-symbols-outlined text-[18px] text-light-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={globalSearch}
            onChange={(e) => onGlobalSearchChange(e.target.value)}
            placeholder="Search active list..."
            className="w-full pl-9 pr-3 py-1.5 rounded-full border border-light-outline-variant/70 bg-light-surface-container-lowest font-body text-[13px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"
          />
        </div>

        {/* Platform Fee Pill */}
        {typeof commissionRate === 'number' && (
          <span className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant/40 font-mono text-[11px] text-light-on-surface-variant">
            <span className="w-2 h-2 rounded-full bg-success" />
            Fee: {commissionRate}% · Clinician: {100 - commissionRate}%
          </span>
        )}

        {/* Primary CTA */}
        <button
          type="button"
          onClick={onQuickAction}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-[13px] font-bold hover:bg-light-primary-container transition-colors shrink-0"
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            add
          </span>
          <span className="hidden sm:inline">New Booking</span>
        </button>
      </div>
    </header>
  );
}
